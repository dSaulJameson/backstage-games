import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// The Heckler: one giant snowman chases three runners round the night yard.
const duration = 50;
const A = { x0: 92, y0: 150, x1: 1188, y1: 652 };
const RUN_R = 14, MON_R = 30, RUN_SPEED = 235, MON_SPEED = 262, MON_GRIP = 6;
const DASH_TIME = 0.22, DASH_CD = 2.2, STOMP_WIND = 0.42, STOMP_R = 105, STOMP_CD = 4.5;
const THAW_RANGE = 52, THAW_TIME = 1.4, SELF_THAW = 20, SAFE = 1.6, RAGE_AT = 25;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Snow blocks. Pairs leave gaps a runner fits through but the monster does not.
const BLOCKS = [
  { x: 360, y: 268, r: 40 }, { x: 360, y: 394, r: 40 },
  { x: 920, y: 268, r: 40 }, { x: 920, y: 394, r: 40 },
  { x: 577, y: 540, r: 40 }, { x: 703, y: 540, r: 40 },
  { x: 640, y: 276, r: 44 }, { x: 222, y: 570, r: 38 }, { x: 1058, y: 570, r: 38 },
];
// The monster also bumps into the gaps between paired blocks, so it never wedges in one.
const GAPS = [[0, 1], [2, 3], [4, 5]].map(([a, b]) => ({ x: (BLOCKS[a].x + BLOCKS[b].x) / 2, y: (BLOCKS[a].y + BLOCKS[b].y) / 2, r: 36 }));
const MON_BLOCKS = [...BLOCKS, ...GAPS];
const RUNNER_SPOTS = [[180, 200], [1100, 200], [640, 620]];

function pushOut(p, r) {
  for (const b of p.monster ? MON_BLOCKS : BLOCKS) {
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy), min = b.r + r;
    if (d < min && d > 1e-6) { p.x = b.x + dx / d * min; p.y = b.y + dy / d * min; }
  }
  p.x = clamp(p.x, A.x0 + r, A.x1 - r);
  p.y = clamp(p.y, A.y0 + r, A.y1 - r);
}

const free = (p) => !p.monster && !p.frozen;

function freeze(s, p, how) {
  p.frozen = true;
  p.thaw = 0;
  p.freezes++;
  s.monsterRef.tags++;
  s.events.push({ type: 'monster_freeze', x: p.x, y: p.y - 40, how });
}

// Steering that slides round snow blocks rather than into them.
function steer(x, y, dx, dy, r, blocks = BLOCKS) {
  let len = Math.hypot(dx, dy);
  if (len < 1e-6) return [0, 0];
  dx /= len; dy /= len;
  let ax = 0, ay = 0;
  for (const b of blocks) {
    const ox = b.x - x, oy = b.y - y, along = ox * dx + oy * dy;
    if (along < 0 || along > 150) continue;
    const side = ox * -dy + oy * dx, clear = b.r + r + 10;
    if (Math.abs(side) > clear) continue;
    const push = (clear - Math.abs(side)) / clear * (1 - along / 170);
    const sgn = side > 0 ? 1 : -1;
    ax += dy * sgn * push * 1.6;
    ay += -dx * sgn * push * 1.6;
  }
  dx += ax; dy += ay;
  len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

// A coarse grid path for the monster bot, so it walks round blocks instead of pushing into them.
const CELL = 32, GW = Math.ceil((A.x1 - A.x0) / CELL), GH = Math.ceil((A.y1 - A.y0) / CELL);
const WALK = new Uint8Array(GW * GH).map((_, k) => {
  const x = A.x0 + (k % GW + 0.5) * CELL, y = A.y0 + (Math.floor(k / GW) + 0.5) * CELL;
  if (x < A.x0 + MON_R || x > A.x1 - MON_R || y < A.y0 + MON_R || y > A.y1 - MON_R) return 0;
  return MON_BLOCKS.every((b) => Math.hypot(x - b.x, y - b.y) > b.r + MON_R + 4) ? 1 : 0;
});
const cellOf = (x, y) => clamp(Math.floor((x - A.x0) / CELL), 0, GW - 1) + clamp(Math.floor((y - A.y0) / CELL), 0, GH - 1) * GW;

function clearLine(x1, y1, x2, y2) {
  for (const b of MON_BLOCKS) {
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
    const k = clamp(((b.x - x1) * dx + (b.y - y1) * dy) / len2, 0, 1);
    if (Math.hypot(x1 + dx * k - b.x, y1 + dy * k - b.y) < b.r + MON_R + 2) return false;
  }
  return true;
}

function waypoint(x, y, tx, ty) {
  if (clearLine(x, y, tx, ty)) return [tx, ty];
  const goal = cellOf(tx, ty), start = cellOf(x, y);
  const prev = new Int16Array(GW * GH).fill(-1), queue = [goal];
  prev[goal] = goal;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    if (c === start) break;
    const cx = c % GW, cy = (c - cx) / GW;
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = nx + ny * GW;
      if (prev[n] !== -1 || (!WALK[n] && n !== start)) continue;
      prev[n] = c;
      queue.push(n);
    }
  }
  if (prev[start] === -1) return [tx, ty];
  // Walk a few cells along the path and aim for the farthest one in plain view.
  let c = start, aim = [tx, ty];
  for (let k = 0; k < 6 && c !== goal; k++) {
    c = prev[c];
    const px = A.x0 + (c % GW + 0.5) * CELL, py = A.y0 + (Math.floor(c / GW) + 0.5) * CELL;
    if (k === 0 || clearLine(x, y, px, py)) aim = [px, py];
    else break;
  }
  return aim;
}

export default {
  id: 'monster',
  name: 'The Heckler',
  host: null,
  blurb: 'One giant snowman chases three runners.',
  howTo: [
    'Monster: tag runners to freeze them. Freeze all three at once to win! A = STOMP.',
    'Runners: stay free until time runs out. Stand by a frozen friend to thaw them fast.',
    'Runners fit through gaps between snow blocks. The monster is too big!',
  ],
  controls: { move: 'Run', a: 'Monster: stomp · Runner: dash' },
  layout: '1v3',
  minPlayers: 4,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    let spot = 0;
    const players = participants.map((p) => {
      const monster = p.team === 0;
      const [x, y] = monster ? [640, 400] : RUNNER_SPOTS[spot++];
      return {
        ...p, monster, x, y, vx: 0, vy: 0, dir: 1, moving: false, frozen: false, thaw: 0, safe: 1.5,
        dash: 0, dashCd: 0, stomp: 0, stompCd: 2.5, freeT: 0, rescues: 0, freezes: 0, tags: 0,
        bot: { t: 0, tx: x, ty: y, target: -1, mx: 0, my: 0 },
      };
    });
    const monsterRef = players.find((p) => p.monster);
    return { t: 0, rng, events: [], finished: false, ranking: null, players, monsterRef, rageCalled: false, winner: null };
  },

  step(s, inputs, dt) {
    s.t += dt;
    const mon = s.monsterRef;
    if (!s.rageCalled && s.t >= RAGE_AT) {
      s.rageCalled = true;
      s.events.push({ type: 'monster_rage', x: 640, y: 140 });
    }
    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.dashCd = Math.max(0, p.dashCd - dt);
      p.stompCd = Math.max(0, p.stompCd - dt);
      p.safe = Math.max(0, p.safe - dt);
      if (free(p)) p.freeT += dt;
      if (p.frozen) { p.moving = false; return; }
      let speed;
      if (p.monster) {
        if (p.stomp > 0) {
          p.stomp -= dt;
          p.moving = false;
          if (p.stomp <= 0) {
            s.events.push({ type: 'monster_stomp', x: p.x, y: p.y });
            for (const q of s.players) {
              if (free(q) && q.safe === 0 && Math.hypot(q.x - p.x, q.y - p.y) < STOMP_R) freeze(s, q, 'stomp');
            }
          }
          return;
        }
        if (input.a && p.stompCd === 0) {
          p.stomp = STOMP_WIND;
          p.stompCd = STOMP_CD;
          s.events.push({ type: 'monster_jump', x: p.x, y: p.y });
          return;
        }
        speed = MON_SPEED * (1 + 0.12 * clamp((s.t - RAGE_AT) / 15, 0, 1));
      } else {
        p.dash = Math.max(0, p.dash - dt);
        if (input.a && p.dashCd === 0) {
          p.dash = DASH_TIME;
          p.dashCd = DASH_CD;
          s.events.push({ type: 'monster_dash', x: p.x, y: p.y });
        }
        speed = RUN_SPEED * (p.dash > 0 ? 2.1 : 1);
      }
      let mx = clamp(input.mx, -1, 1), my = clamp(input.my, -1, 1);
      const mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; }
      if (mag < 0.15) mx = my = 0;
      if (p.dash > 0 && mag < 0.15) { mx = Math.cos(p.dashA || 0); my = Math.sin(p.dashA || 0); }
      if (mag >= 0.15) p.dashA = Math.atan2(my, mx);
      const blend = Math.min(1, dt * (p.monster ? MON_GRIP : 13));
      p.vx += (mx * speed - p.vx) * blend;
      p.vy += (my * speed - p.vy) * blend;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      pushOut(p, p.monster ? MON_R : RUN_R);
      p.moving = Math.hypot(p.vx, p.vy) > 30;
      if (Math.abs(p.vx) > 15) p.dir = Math.sign(p.vx);
    });

    // Tags.
    if (mon.stomp <= 0) {
      for (const q of s.players) {
        if (free(q) && q.safe === 0 && Math.hypot(q.x - mon.x, q.y - mon.y) < MON_R + RUN_R + 2) freeze(s, q, 'tag');
      }
    }
    // Thawing.
    for (const q of s.players) {
      if (!q.frozen) continue;
      const helper = s.players.find((h) => free(h) && Math.hypot(h.x - q.x, h.y - q.y) < THAW_RANGE);
      if (helper) {
        q.thaw += dt / THAW_TIME;
        if (q.thaw >= 1) {
          q.frozen = false;
          q.thaw = 0;
          q.safe = SAFE;
          helper.rescues++;
          s.events.push({ type: 'monster_thaw', x: q.x, y: q.y - 40, team: q.team });
        }
      } else q.thaw += dt / SELF_THAW; // Slowly melts free on its own.
      if (q.frozen && q.thaw >= 1) {
        q.frozen = false;
        q.thaw = 0;
        q.safe = SAFE;
        s.events.push({ type: 'monster_thaw', x: q.x, y: q.y - 40, team: q.team, self: true });
      }
    }

    const runners = s.players.filter((p) => !p.monster);
    const monsterWins = runners.every((p) => p.frozen);
    if (monsterWins || s.t >= duration - 1e-8) {
      s.finished = true;
      s.winner = monsterWins ? 'monster' : 'runners';
      if (monsterWins) s.events.push({ type: 'monster_win', x: mon.x, y: mon.y - 120 });
      s.ranking = rankPlayers(s.players, (p) => {
        const side = p.monster === monsterWins ? 1 : 0;
        return p.monster ? [side, 0, 0] : [side, Math.round(p.freeT * 10), p.rescues];
      }, (p) => {
        if (p.monster) return monsterWins ? `Froze everyone at ${Math.floor(s.t)}s!` : `${p.tags} ${p.tags === 1 ? 'freeze' : 'freezes'}`;
        return `Free for ${p.freeT.toFixed(1)}s · ${p.rescues} ${p.rescues === 1 ? 'rescue' : 'rescues'}`;
      });
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.bot, skill = p.skill, mon = s.monsterRef;
    if (p.frozen) return {};
    m.t -= dt;
    if (p.monster) {
      if (p.stomp > 0) return {};
      const runners = s.players.filter(free);
      if (m.t <= 0 || !free(s.players[m.target] || {})) {
        m.t = 0.2 + (1 - skill) * 0.5 + s.rng() * 0.2;
        let best = null;
        for (const q of runners) {
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          // Rescuers standing still beside a frozen friend are juicy targets.
          const rescuing = s.players.some((f) => f.frozen && Math.hypot(f.x - q.x, f.y - q.y) < THAW_RANGE + 20);
          const score = d - (rescuing ? 90 * skill : 0) - (q.index === m.target ? 60 + 120 * skill : 0) + s.rng() * 220 * (1 - skill);
          if (!best || score < best.score) best = { q, score };
        }
        m.target = best ? best.q.index : -1;
      }
      const q = s.players[m.target];
      if (!q || !free(q)) return { mx: 0, my: 0 };
      const d = Math.hypot(q.x - p.x, q.y - p.y), lead = d < 220 ? skill * Math.min(0.2, d / 700) : 0;
      const tx = q.x + q.vx * lead, ty = q.y + q.vy * lead;
      const [wx, wy] = waypoint(p.x, p.y, tx, ty);
      const [dx, dy] = steer(p.x, p.y, wx - p.x, wy - p.y, MON_R, MON_BLOCKS);
      m.mx += (dx - m.mx) * Math.min(1, dt * (5 + skill * 8));
      m.my += (dy - m.my) * Math.min(1, dt * (5 + skill * 8));
      // Stomp when someone will still be in reach after the wind-up.
      let stomp = false;
      if (p.stompCd === 0) {
        let inReach = 0;
        for (const r of runners) {
          if (r.safe > 0) continue;
          const fx = r.x + r.vx * STOMP_WIND * skill, fy = r.y + r.vy * STOMP_WIND * skill;
          if (Math.hypot(fx - p.x, fy - p.y) < STOMP_R * 0.62 && Math.hypot(r.x - p.x, r.y - p.y) > MON_R + RUN_R + 10) inReach++;
        }
        stomp = inReach > 0 && s.rng() < 0.05 + skill * 0.1 + (inReach > 1 ? 0.2 : 0);
      }
      return { mx: m.mx, my: m.my, a: stomp };
    }

    // Runner.
    const md = Math.hypot(mon.x - p.x, mon.y - p.y);
    if (m.t <= 0) {
      m.t = 0.1 + (1 - skill) * 0.3 + s.rng() * 0.1;
      const friends = s.players.filter((q) => q.frozen);
      const brave = 150 + skill * 60;
      let goal = null;
      for (const f of friends) {
        const fm = Math.hypot(mon.x - f.x, mon.y - f.y), fd = Math.hypot(f.x - p.x, f.y - p.y);
        // Go for a rescue when the monster is far enough from the frozen friend.
        const urgent = friends.length === 2 ? 70 : 0;
        const first = skill < 0.35 ? fm > fd * 0.6 + 20 : fm > fd * 0.9 + 60; // Can I get there before the monster? (Easy runners guess loosely.)
        if (first && fm > brave - urgent - (fd < 60 ? 60 : 0) && (!goal || fd < goal.d)) goal = { x: f.x, y: f.y, d: fd };
      }
      if (goal && (skill > 0.35 || s.rng() < 0.6)) {
        m.tx = goal.x; m.ty = goal.y;
      } else {
        // Run to the safest nearby spot: far from the monster's next position, away from walls.
        const px = mon.x + mon.vx * 0.4, py = mon.y + mon.vy * 0.4;
        let best = null;
        for (let k = 0; k < 16; k++) {
          const a = k / 16 * TAU, r = 110 + skill * 40;
          const cx = clamp(p.x + Math.cos(a) * r, A.x0 + 30, A.x1 - 30), cy = clamp(p.y + Math.sin(a) * r, A.y0 + 30, A.y1 - 30);
          // Distance from the monster matters up to a point; corners are traps.
          let score = Math.min(Math.hypot(cx - px, cy - py), 330 + skill * 60);
          // Moving towards the monster is bad even if the end point is far away.
          const toward = ((cx - p.x) * (px - p.x) + (cy - p.y) * (py - p.y)) / (r * (md || 1));
          score -= Math.max(0, toward) * 160;
          const wall = Math.min(cx - A.x0, A.x1 - cx, cy - A.y0, A.y1 - cy);
          score -= Math.max(0, 130 - wall) * (0.8 + skill * 1.0);
          // Corners are dead ends.
          const corner = Math.min(Math.hypot(cx - A.x0, cy - A.y0), Math.hypot(cx - A.x1, cy - A.y0), Math.hypot(cx - A.x0, cy - A.y1), Math.hypot(cx - A.x1, cy - A.y1));
          score -= Math.max(0, 230 - corner) * (0.5 + skill * 1.5);
          // Do not run past the monster to get there.
          const seg = Math.hypot(cx - p.x, cy - p.y) || 1, along = clamp(((px - p.x) * (cx - p.x) + (py - p.y) * (cy - p.y)) / (seg * seg), 0, 1);
          score -= Math.max(0, 110 - Math.hypot(p.x + (cx - p.x) * along - px, p.y + (cy - p.y) * along - py)) * 2 * skill;
          for (const b of BLOCKS) if (Math.hypot(cx - b.x, cy - b.y) < b.r + 24) score -= 60;
          score += s.rng() * 70 * (1 - skill);
          if (!best || score > best.score) best = { cx, cy, score };
        }
        m.tx = best.cx; m.ty = best.cy;
      }
    }
    if (mon.stomp > 0 && md < STOMP_R + 50 && s.rng() < 0.3 + skill * 0.7) {
      // The monster is jumping: get out of the landing zone.
      m.tx = p.x + (p.x - mon.x) / (md || 1) * 120;
      m.ty = p.y + (p.y - mon.y) / (md || 1) * 120;
    }
    const [dx, dy] = steer(p.x, p.y, m.tx - p.x, m.ty - p.y, RUN_R);
    const near = Math.hypot(m.tx - p.x, m.ty - p.y) < 14;
    m.mx += ((near ? 0 : dx) - m.mx) * Math.min(1, dt * (6 + skill * 8));
    m.my += ((near ? 0 : dy) - m.my) * Math.min(1, dt * (6 + skill * 8));
    const closing = (mon.vx * (p.x - mon.x) + mon.vy * (p.y - mon.y)) > 0;
    const dash = p.dashCd === 0 && ((md < 70 + skill * 40 && closing) || (mon.stomp > 0 && md < STOMP_R + 20)) && s.rng() < 0.15 + skill * 0.5;
    return { mx: m.mx, my: m.my, a: dash };
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'monster_freeze') {
        g.puff(e.x, e.y, 22, { colors: ['#ffffff', '#cfeeff', '#9fd4f2'], size: 4.5, speed: 180, life: 0.7 });
        g.callout(e.x, e.y - 30, e.how === 'stomp' ? 'STOMPED!' : 'FROZEN!', { dark: '#1e4f86' }, { size: 26, color: '#e8f6ff' });
      } else if (e.type === 'monster_thaw') {
        g.puff(e.x, e.y, 16, { colors: ['#ffd780', '#ffffff'], shape: 'star', size: 4.5, speed: 150, life: 0.6 });
        g.callout(e.x, e.y - 30, e.self ? 'Melted free!' : 'RESCUED!', { dark: '#18685b' }, { size: 24, color: '#d6ffe9' });
      } else if (e.type === 'monster_stomp') {
        g.ring(e.x, e.y, STOMP_R, '#bfe6ff', { from: 20, width: 10, life: 0.45 });
        g.ring(e.x, e.y, STOMP_R * 0.7, '#ffffff', { from: 10, width: 6, life: 0.35 });
        g.puff(e.x, e.y, 30, { colors: ['#ffffff', '#d8efff'], size: 5, speed: 260, life: 0.6, lift: 40 });
        g.callout(e.x, e.y - 150, 'STOMP!', { dark: '#20356b' }, { size: 30, color: '#ffffff', life: 0.8 });
      } else if (e.type === 'monster_dash') {
        g.puff(e.x, e.y, 7, { colors: ['#ffffff', '#dfefff'], size: 3, speed: 90, life: 0.3, lift: 10 });
      } else if (e.type === 'monster_rage') {
        g.callout(e.x, e.y, 'The monster is getting faster!', { dark: '#6b1d2a' }, { size: 28, color: '#ffe0e4', life: 2.2, rise: 8 });
      } else if (e.type === 'monster_win') {
        g.puff(e.x, e.y, 40, { colors: ['#ffffff', '#bfe6ff'], shape: 'star', size: 6, speed: 260, life: 1 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g, mon = s.monsterRef;
    g.background('yard_night', '#1c2d4a');
    // A cold glow in the play area.
    ctx.fillStyle = '#0b1b3a30';
    ctx.fillRect(0, 0, g.w, g.h);

    const things = [];
    for (const b of BLOCKS) things.push({ y: b.y + b.r * 0.4, draw: () => drawBlock(g, b) });
    for (const p of s.players) things.push({ y: p.y, draw: () => (p.monster ? drawMonster(g, s, p) : drawRunner(g, s, p)) });
    // Stomp warning ring sits on the ground under everyone.
    if (mon.stomp > 0) {
      const k = 1 - mon.stomp / STOMP_WIND;
      ctx.fillStyle = `rgba(190,230,255,${0.12 + k * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(mon.x, mon.y, STOMP_R, STOMP_R * 0.62, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#e6f6ff';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const p of s.players) {
      if (p.frozen || p.monster) continue;
      oval(ctx, p.x, p.y + 2, 20, 7, '#00000055');
    }
    oval(ctx, mon.x, mon.y + 4, 46, 15, '#00000066');
    things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());
    g.effects(dt);
    drawHud(g, s);
  },
};

function drawBlock(g, b) {
  const { ctx } = g, art = g.image('block3');
  oval(ctx, b.x, b.y + b.r * 0.55, b.r * 1.15, b.r * 0.45, '#00000050');
  if (art) {
    const w = b.r * 2.3, h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, b.x - w / 2, b.y + b.r * 0.6 - h, w, h);
  } else {
    const ice=ctx.createLinearGradient(b.x-b.r,b.y-b.r,b.x+b.r,b.y+b.r);
    ice.addColorStop(0,'#f4feff'); ice.addColorStop(.5,'#96dfff');
    ice.addColorStop(.51,'#6fb0eb'); ice.addColorStop(1,'#3755a0');
    g.box(b.x - b.r, b.y - b.r * 1.3, b.r * 2, b.r * 1.9, 14, ice, '#e8f7ff', 2);
    g.text('❄',b.x,b.y-b.r*.13,{size:b.r*.92,color:'#edfaff'});
    g.box(b.x - b.r + 6, b.y - b.r * 1.3 + 5, b.r * 2 - 12, 14, 7, '#ffffff');
  }
}

function drawRunner(g, s, p) {
  const { ctx } = g, team = g.teams[p.team];
  if (p.frozen) {
    g.snowPerson(p.x, p.y, p.character, p.team, { progress: p.thaw, scale: 0.95 });
    nameTag(g, p, p.x, p.y - 104, 'Help!');
    return;
  }
  const blink = p.safe > 0 && Math.floor(s.t * 12) % 2 === 0;
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, 20, 7, 0, 0, TAU);
  ctx.stroke();
  const pose = p.dash > 0 ? 'walk2' : p.moving ? (Math.floor(s.t * 11) % 2 ? 'walk1' : 'walk2') : 'idle';
  g.character(p.x, p.y, p.character, p.team, { scale: 0.92, pose, flip: p.dir < 0, bob: p.moving ? Math.abs(Math.sin(s.t * 22)) * 4 : 0, tilt: p.dash > 0 ? p.dir * 0.2 : 0 });
  ctx.globalAlpha = 1;
  nameTag(g, p, p.x, p.y - 98, null);
}

function drawMonster(g, s, p) {
  const { ctx } = g;
  const hop = p.stomp > 0 ? Math.sin((1 - p.stomp / STOMP_WIND) * Math.PI) * 40 : 0;
  const waddle = p.moving ? Math.sin(s.t * 9) * 0.1 : 0;
  // Icy aura.
  ctx.globalAlpha = 0.25 + 0.1 * Math.sin(s.t * 4);
  circle(ctx, p.x, p.y - 70 - hop, 70, '#9fd4f2');
  ctx.globalAlpha = 1;
  g.snowPerson(p.x, p.y - hop, p.character, p.team, { scale: 1.95, tilt: waddle });
  // Frosty breath puffs drift from the monster.
  for (let k = 0; k < 3; k++) {
    const age = (s.t * 0.9 + k / 3) % 1;
    ctx.globalAlpha = 0.5 * (1 - age);
    circle(ctx, p.x + p.dir * (30 + age * 40), p.y - hop - 120 - age * 20, 6 + age * 10, '#e8f6ff');
  }
  ctx.globalAlpha = 1;
  nameTag(g, p, p.x, p.y - 196 - hop, 'SNOW MONSTER');
}

function nameTag(g, p, x, y, extra) {
  const team = g.teams[p.team], name = character(p.character).name;
  const w = Math.max(64, name.length * 9.5 + 22);
  g.box(x - w / 2, y - 12, w, 24, 11, team.dark + 'e6', team.light, 1.5);
  g.text(name, x, y, { size: 15, color: '#ffffff' });
  if (extra) g.text(extra, x, y - 24, { size: 14, color: p.monster ? '#ffd0d6' : '#e8f6ff', stroke: '#0e1a3a', strokeWidth: 4 });
}

function drawHud(g, s) {
  const { teams } = g, mon = s.monsterRef;
  g.box(24, 16, 236, 44, 13, '#0f1c36', '#bfe6ff', 2);
  g.text('The Heckler', 44, 38, { align: 'left', size: 23, color: '#eaf6ff' });
  clock(g, Math.max(0, duration - s.t), 640, 38);
  const runners = s.players.filter((p) => !p.monster), freeCount = runners.filter((p) => !p.frozen).length;
  g.box(990, 16, 266, 44, 13, '#0f1c36', '#bfe6ff', 2);
  g.text('Runners free', 1010, 38, { align: 'left', size: 18, color: '#eaf6ff' });
  for (let k = 0; k < 3; k++) {
    g.box(1150 + k * 32, 26, 26, 24, 7, k < freeCount ? teams[1].color : '#cfe3f2', k < freeCount ? teams[1].light : '#ffffff', 2);
    if (k >= freeCount) g.text('❄', 1163 + k * 32, 38, { size: 16, color: '#3c6c95' });
  }
  if (freeCount === 1 && !s.finished) g.text('Last runner! Hang on!', 640, 88, { size: 22, color: '#ffd348', stroke: '#0f1c36', strokeWidth: 5 });

  const cards = [mon, ...runners], gap = 10, w = 240, x0 = 640 - (4 * w + 3 * gap) / 2;
  cards.forEach((p, i) => {
    const x = x0 + i * (w + gap), y = 662, team = teams[p.team];
    g.box(x, y, w, 48, 14, '#0f1c36f0', team.color, 2.5);
    g.badge(p.character, team, x + 3, y + 3, 42);
    g.text(character(p.character).name, x + 57, y + 16, { maxWidth: w - 146, align: 'left', size: 18, color: team.light });
    if (p.monster) {
      g.text(`Monster · ${p.tags} frozen`, x + 57, y + 36, { maxWidth: w - 146, align: 'left', size: 13, color: '#eaf6ff', weight: 'normal' });
      const ready = p.stompCd === 0;
      g.box(x + w - 86, y + 13, 72, 22, 11, ready ? '#2f6f9f' : '#2b3140', ready ? '#bfe6ff' : '#59606e', 1.5);
      g.text(ready ? 'STOMP ✓' : 'STOMP…', x + w - 50, y + 24, { size: 12, color: ready ? '#ffffff' : '#8a93a3' });
    } else {
      g.text(p.frozen ? 'FROZEN' : `Free ${p.freeT.toFixed(0)}s`, x + 57, y + 36, { align: 'left', size: 13, color: p.frozen ? '#9fd4f2' : '#eaf6ff', weight: 'normal' });
      if (p.rescues) g.text(`${p.rescues} rescue${p.rescues === 1 ? '' : 's'}`, x + w - 14, y + 24, { align: 'right', size: 14, color: '#ffd780' });
    }
  });
}
