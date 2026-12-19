import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// Spotlight Dodge: telegraphed beams sweep the workshop floor; hop over them or step aside.
const duration = 60;
const F = { x0: 150, y0: 128, x1: 1130, y1: 640 };
const FOOT = 15, HEARTS = 3, SPEED = 265, HOP_TIME = 0.52, HOP_CD = 0.95, INVULN = 1.4;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const QUIPS = [
  'Oops, that was the turbo button!',
  'Who wired this thing?!',
  'It’s fine. Probably.',
  'Don’t touch the red ones!',
];

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
  const k = len2 ? clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - x1 - dx * k, py - y1 - dy * k);
}

// Where a beam is at time t, and whether it burns.
function beamAt(b, t) {
  const fireAt = b.t0 + b.warn, end = fireAt + b.fire;
  const phase = t < fireAt ? 'warn' : t < end ? 'fire' : 'done';
  const k = clamp((t - fireAt) / b.fire, 0, 1);
  let x1, y1, x2, y2;
  if (b.kind === 'sweepH') {
    const y = b.from + (b.to - b.from) * k;
    x1 = F.x0; x2 = F.x1; y1 = y2 = y;
  } else if (b.kind === 'sweepV') {
    const x = b.from + (b.to - b.from) * k;
    y1 = F.y0; y2 = F.y1; x1 = x2 = x;
  } else if (b.kind === 'spin') {
    const a = b.a0 + b.omega * b.fire * k;
    x1 = b.cx - Math.cos(a) * b.len; y1 = b.cy - Math.sin(a) * b.len;
    x2 = b.cx + Math.cos(a) * b.len; y2 = b.cy + Math.sin(a) * b.len;
  } else {
    ({ x1, y1, x2, y2 } = b);
  }
  return { phase, x1, y1, x2, y2, k };
}

function addBeam(s, beam) {
  s.beams.push({ id: s.nextId++, warned: false, fired: false, ...beam });
}

// Picks the next pattern. Difficulty d runs 0 → 1 over the round.
function spawnPattern(s) {
  const d = clamp(s.t / 46, 0, 1.3), r = s.rng();
  const warn = 1.1 - 0.5 * d, speed = 215 + 260 * d;
  const t0 = s.t;
  // Never stack two moving sweeps: they could need two hops at once.
  const sweeping = s.beams.some((b) => b.kind === 'sweepH' || b.kind === 'sweepV');
  let pick = r < 0.28 ? 'sweep' : r < 0.43 ? 'spin' : r < 0.6 ? 'grid' : r < 0.78 ? 'tracker' : r < 0.86 ? 'cross' : 'double';
  if (sweeping && (pick === 'sweep' || pick === 'double')) pick = s.rng() < 0.5 ? 'grid' : 'tracker';
  if (pick === 'sweep' || (pick === 'double' && d < 0.3)) {
    const horiz = s.rng() < 0.5, fwd = s.rng() < 0.5;
    const [a, b] = horiz ? [F.y0 + 6, F.y1 - 6] : [F.x0 + 6, F.x1 - 6];
    // Early sweeps only cover part of the floor, so you can run behind them.
    const part = d < 0.35 ? 0.55 + s.rng() * 0.15 : 1;
    const from = fwd ? a : b, to = from + (fwd ? 1 : -1) * (b - a) * part;
    addBeam(s, { kind: horiz ? 'sweepH' : 'sweepV', t0, warn, fire: Math.abs(to - from) / speed, from, to });
  } else if (pick === 'double') {
    // A train of two sweeps the same way, far enough apart to hop each one.
    const horiz = s.rng() < 0.5, fwd = s.rng() < 0.5, [a, b] = horiz ? [F.y0 + 6, F.y1 - 6] : [F.x0 + 6, F.x1 - 6];
    const from = fwd ? a : b, to = fwd ? b : a, fire = (b - a) / speed;
    addBeam(s, { kind: horiz ? 'sweepH' : 'sweepV', t0, warn, fire, from, to });
    addBeam(s, { kind: horiz ? 'sweepH' : 'sweepV', t0, warn: warn + HOP_CD + 0.55, fire, from, to });
  } else if (pick === 'spin') {
    const omega = (s.rng() < 0.5 ? -1 : 1) * (1.0 + 1.3 * d);
    const cx = 640 + (s.rng() - 0.5) * 360, cy = 384 + (s.rng() - 0.5) * 160;
    addBeam(s, { kind: 'spin', t0, warn: warn + 0.2, fire: Math.PI / Math.abs(omega), cx, cy, len: 700, a0: s.rng() * Math.PI, omega });
  } else if (pick === 'grid') {
    const horiz = s.rng() < 0.5, n = d < 0.3 ? 3 : d < 0.7 ? 4 : 5;
    const [a, b] = horiz ? [F.y0, F.y1] : [F.x0, F.x1], gap = (b - a) / n, off = gap * (0.3 + s.rng() * 0.4);
    for (let k = 0; k < n; k++) {
      const v = a + off + k * gap;
      addBeam(s, horiz ? { kind: 'line', t0, warn, fire: 0.75, x1: F.x0, y1: v, x2: F.x1, y2: v } : { kind: 'line', t0, warn, fire: 0.75, x1: v, y1: F.y0, x2: v, y2: F.y1 });
    }
  } else if (pick === 'tracker') {
    const alive = s.players.filter((p) => p.hearts > 0);
    const n = Math.min(alive.length, d > 0.7 ? 3 : d > 0.35 ? 2 : 1);
    for (let k = 0; k < n; k++) {
      const p = alive[Math.floor(s.rng() * alive.length)];
      const side = Math.floor(s.rng() * 4);
      const ex = side === 0 ? F.x0 : side === 1 ? F.x1 : F.x0 + s.rng() * (F.x1 - F.x0);
      const ey = side === 2 ? F.y0 : side === 3 ? F.y1 : F.y0 + s.rng() * (F.y1 - F.y0);
      const dx = p.x - ex, dy = p.y - ey, len = Math.hypot(dx, dy) || 1;
      addBeam(s, { kind: 'line', tracker: p.index, t0, warn: warn + 0.15, fire: 0.6, x1: ex, y1: ey, x2: ex + dx / len * 1500, y2: ey + dy / len * 1500 });
    }
  } else {
    addBeam(s, { kind: 'line', t0, warn, fire: 0.75, x1: F.x0, y1: F.y0, x2: F.x1, y2: F.y1 });
    addBeam(s, { kind: 'line', t0, warn, fire: 0.75, x1: F.x0, y1: F.y1, x2: F.x1, y2: F.y0 });
  }
  const gap = Math.max(0.8, 2.7 - 1.55 * d + s.rng() * 0.45);
  s.nextAt = s.t + gap;
  // Later on, a second pattern sometimes overlaps the first.
  if (d > 0.3 && s.rng() < 0.25 + d * 0.45) s.nextAt = s.t + Math.min(gap, 0.75 + s.rng() * 0.4);
}

// How dangerous a floor point will be over the next moments (used by computer players).
function danger(s, x, y, horizon, react) {
  let worst = 0;
  for (const b of s.beams) {
    if (s.t - b.t0 < react) continue; // Not noticed yet.
    for (const tau of horizon) {
      const g = beamAt(b, s.t + tau);
      if (g.phase !== 'fire') continue;
      const d = segDist(x, y, g.x1, g.y1, g.x2, g.y2);
      if (d < 42) worst = Math.max(worst, (42 - d) / 42 * (1.4 - tau));
    }
  }
  return worst;
}

export default {
  id: 'lasers',
  name: 'Spotlight Dodge',
  host: null,
  blurb: 'Dodge sweeping beams that get faster and faster.',
  howTo: [
    'A thin line warns you where a laser will fire. Get out of the way!',
    'Press A to hop clean over a beam. Three hearts each.',
    'The last one standing, or whoever has most hearts at the end, wins.',
  ],
  controls: { move: 'Run', a: 'Hop over a beam' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const n = participants.length;
    return {
      t: 0, rng, events: [], finished: false, ranking: null, beams: [], nextId: 0, nextAt: 2.2, level: 0,
      battery: null, batteryAt: [21, 41],
      players: participants.map((p, i) => {
        const a = -Math.PI / 2 + (i + 0.5) / n * TAU;
        return {
          ...p, x: 640 + Math.cos(a) * 190, y: 384 + Math.sin(a) * 120, vx: 0, vy: 0, dir: 1, moving: false,
          hearts: HEARTS, outT: null, hits: 0, lastHitT: 0, hop: 0, hopCd: 0, invuln: 0, hurt: 0,
          bot: { t: 0, tx: 0, ty: 0, hopLag: 0 },
        };
      }),
    };
  },

  step(s, inputs, dt) {
    s.t += dt;
    if (s.t >= s.nextAt && s.t < duration - 2.2) spawnPattern(s);
    const level = Math.min(4, Math.floor(s.t / 12));
    if (level > s.level) {
      s.level = level;
      s.events.push({ type: 'lasers_level', x: 640, y: 150, label: QUIPS[(level - 1) % QUIPS.length] });
    }
    for (const b of s.beams) {
      const g = beamAt(b, s.t);
      if (!b.warned) { b.warned = true; s.events.push({ type: 'lasers_warn', x: (g.x1 + g.x2) / 2, y: (g.y1 + g.y2) / 2 }); }
      if (!b.fired && g.phase === 'fire') { b.fired = true; s.events.push({ type: 'lasers_fire', x: clamp((g.x1 + g.x2) / 2, F.x0, F.x1), y: clamp((g.y1 + g.y2) / 2, F.y0, F.y1) }); }
    }
    s.beams = s.beams.filter((b) => s.t < b.t0 + b.warn + b.fire);

    // Spare battery: lands near whoever has the fewest hearts.
    if (s.batteryAt.length && s.t >= s.batteryAt[0]) {
      s.batteryAt.shift();
      const alive = s.players.filter((p) => p.hearts > 0);
      if (alive.length) {
        const low = alive.reduce((a, b) => (b.hearts < a.hearts ? b : a));
        const x = clamp((low.x + 640) / 2 + (s.rng() - 0.5) * 200, F.x0 + 50, F.x1 - 50);
        const y = clamp((low.y + 384) / 2 + (s.rng() - 0.5) * 140, F.y0 + 50, F.y1 - 30);
        s.battery = { x, y, t: s.t };
        s.events.push({ type: 'lasers_drop', x, y });
      }
    }

    s.players.forEach((p, i) => {
      if (p.hearts <= 0) return;
      const input = inputs[i];
      p.hopCd = Math.max(0, p.hopCd - dt);
      p.invuln = Math.max(0, p.invuln - dt);
      p.hurt = Math.max(0, p.hurt - dt);
      if (p.hop > 0) p.hop = Math.max(0, p.hop - dt);
      if (input.a && p.hop === 0 && p.hopCd === 0) {
        p.hop = HOP_TIME;
        p.hopCd = HOP_CD;
        s.events.push({ type: 'lasers_hop', x: p.x, y: p.y });
      }
      let mx = clamp(input.mx, -1, 1), my = clamp(input.my, -1, 1);
      const mag = Math.hypot(mx, my);
      if (mag > 1) { mx /= mag; my /= mag; }
      if (mag < 0.15) mx = my = 0;
      const sp = SPEED * (p.hurt > 0 ? 0.55 : 1);
      const blend = Math.min(1, dt * 14);
      p.vx += (mx * sp - p.vx) * blend;
      p.vy += (my * sp - p.vy) * blend;
      p.x = clamp(p.x + p.vx * dt, F.x0 + FOOT, F.x1 - FOOT);
      p.y = clamp(p.y + p.vy * dt, F.y0 + FOOT + 10, F.y1 - 4);
      p.moving = Math.hypot(p.vx, p.vy) > 30;
      if (Math.abs(p.vx) > 20) p.dir = Math.sign(p.vx);

      if (s.battery && Math.hypot(p.x - s.battery.x, p.y - s.battery.y) < 38) {
        s.events.push({ type: 'lasers_heart', x: s.battery.x, y: s.battery.y - 30, team: p.team, full: p.hearts >= HEARTS });
        p.hearts = Math.min(HEARTS, p.hearts + 1);
        s.battery = null;
      }

      if (p.hop > 0 || p.invuln > 0) return;
      for (const b of s.beams) {
        const g = beamAt(b, s.t);
        if (g.phase !== 'fire') continue;
        if (segDist(p.x, p.y, g.x1, g.y1, g.x2, g.y2) >= FOOT + 7) continue;
        p.hearts--;
        p.hits++;
        p.lastHitT = s.t;
        p.invuln = INVULN;
        p.hurt = 0.35;
        if (p.hearts <= 0) {
          p.outT = s.t;
          s.events.push({ type: 'lasers_out', x: p.x, y: p.y - 40, team: p.team });
        } else s.events.push({ type: 'lasers_hit', x: p.x, y: p.y - 40, team: p.team, hearts: p.hearts });
        break;
      }
    });

    const alive = s.players.filter((p) => p.hearts > 0);
    if (alive.length <= 1 || s.t >= duration - 1e-8) {
      s.finished = true;
      // Survivors: most hearts, then whoever has gone longest without a zap.
      s.ranking = rankPlayers(s.players, (p) => p.hearts > 0 ? [1, p.hearts, -p.lastHitT] : [0, p.outT, 0],
        (p) => p.hearts > 0 ? (p.hits ? `Survived with ${p.hearts} ${p.hearts === 1 ? 'heart' : 'hearts'}` : 'Never zapped!') : `Zapped at ${p.outT.toFixed(1)}s`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.bot, skill = p.skill;
    if (p.hearts <= 0) return {};
    m.t -= dt;
    const react = (1 - skill) * 0.55;
    const horizon = skill > 0.6 ? [0.1, 0.25, 0.4, 0.6, 0.85] : skill > 0.3 ? [0.15, 0.35, 0.6] : [0.2, 0.45];
    if (m.t <= 0) {
      m.t = 0.08 + (1 - skill) * 0.24 + s.rng() * 0.06;
      let best = null;
      const cands = [[p.x, p.y]];
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * TAU;
        for (const r of [70, 150, 240]) cands.push([p.x + Math.cos(a) * r, p.y + Math.sin(a) * r]);
      }
      if (s.battery) cands.push([s.battery.x, s.battery.y]);
      for (const [cx0, cy0] of cands) {
        const cx = clamp(cx0, F.x0 + 30, F.x1 - 30), cy = clamp(cy0, F.y0 + 40, F.y1 - 20);
        const dist = Math.hypot(cx - p.x, cy - p.y);
        let risk = 0;
        for (const tau of horizon) {
          const k = Math.min(1, tau * SPEED / Math.max(1, dist));
          risk += danger(s, p.x + (cx - p.x) * k, p.y + (cy - p.y) * k, [tau], react);
        }
        // Prefer the middle-ish, a little distance from others, and short trips.
        let score = risk * 10 + dist * 0.0015 + Math.hypot(cx - 640, cy - 384) * 0.0008;
        for (const q of s.players) if (q !== p && q.hearts > 0) score += Math.max(0, 130 - Math.hypot(q.x - cx, q.y - cy)) * 0.004;
        if (s.battery && Math.hypot(cx - s.battery.x, cy - s.battery.y) < 10) score -= 0.25 + (HEARTS - p.hearts) * 0.2;
        score += s.rng() * 0.25 * (1 - skill);
        if (!best || score < best.score) best = { score, cx, cy };
      }
      m.tx = best.cx;
      m.ty = best.cy;
      m.hopLag = (1 - skill) * (s.rng() - 0.3) * 0.25;
    }
    // Hop when a burning beam is about to cross where we stand.
    let hop = false;
    if (p.hopCd === 0 && p.hop === 0) {
      const look = 0.12 + Math.max(0, m.hopLag);
      for (const b of s.beams) {
        const g = beamAt(b, s.t + look);
        if (g.phase !== 'fire') continue;
        const nx = p.x + p.vx * look, ny = p.y + p.vy * look;
        if (segDist(nx, ny, g.x1, g.y1, g.x2, g.y2) < FOOT + 12 && s.rng() < 0.35 + skill * 0.6) hop = true;
      }
    }
    const dx = m.tx - p.x, dy = m.ty - p.y, d = Math.hypot(dx, dy);
    const k = d > 6 ? Math.min(1, d / 40) / d : 0;
    return { mx: dx * k, my: dy * k, a: hop };
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team] || g.teams[0];
      if (e.type === 'lasers_hit') {
        g.puff(e.x, e.y, 16, { colors: ['#ffd348', '#ff5d6c', '#ffffff'], shape: 'star', size: 4, speed: 200, life: 0.5 });
        g.callout(e.x, e.y - 40, e.hearts === 1 ? 'Last heart!' : 'ZAP!', { dark: '#7a1020' }, { size: 24, color: '#ffd0d6', life: 0.9 });
      } else if (e.type === 'lasers_out') {
        g.puff(e.x, e.y, 30, { colors: ['#59606e', '#8a93a3', '#ffd348'], size: 7, speed: 160, life: 1.0, grav: -60, lift: 60 });
        g.ring(e.x, e.y + 30, 80, '#ff5d6c', { from: 10, width: 8, life: 0.45 });
        g.callout(e.x, e.y - 40, 'ZAPPED!', { dark: team.dark }, { size: 32, color: '#ffffff', life: 1.5 });
      } else if (e.type === 'lasers_hop') {
        g.puff(e.x, e.y, 6, { colors: ['#c8d6ff', '#ffffff'], size: 2.6, speed: 80, life: 0.3, lift: 0, grav: 0 });
      } else if (e.type === 'lasers_fire') {
        g.puff(e.x, e.y, 8, { colors: ['#ff8a96', '#ffffff'], size: 2.5, speed: 160, life: 0.3, grav: 0 });
      } else if (e.type === 'lasers_heart') {
        g.puff(e.x, e.y, 18, { colors: ['#ff6d84', '#ffd0d6', '#ffffff'], shape: 'star', size: 4.5, speed: 170, life: 0.7 });
        g.callout(e.x, e.y - 20, e.full ? 'Spare battery!' : '+1 ♥', { dark: team.dark }, { size: 26, color: '#ffd0d6', life: 1.1 });
      } else if (e.type === 'lasers_drop') {
        g.ring(e.x, e.y, 60, '#7dffb0', { from: 6, width: 5, life: 0.5 });
      } else if (e.type === 'lasers_level') {
        g.callout(e.x, e.y, e.label, { dark: '#40121a' }, { size: 26, color: '#ffd348', life: 2.4, rise: 8 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g;
    if (!g.background('mg_lasers_bg', '#1d2433')) drawFallbackRoom(g);
    g.box(F.x0-4,F.y0-4,F.x1-F.x0+8,F.y1-F.y0+8,7,'#151533a8','#6dfaff88',3);
    drawFloorGrid(ctx, s.t);

    // Beams are clipped to the floor.
    ctx.save();
    ctx.beginPath();
    ctx.rect(F.x0 - 12, F.y0 - 12, F.x1 - F.x0 + 24, F.y1 - F.y0 + 24);
    ctx.clip();
    for (const b of s.beams) {
      const geo = beamAt(b, s.t);
      if (geo.phase === 'warn') drawWarning(g, s, b, geo);
    }
    ctx.restore();

    if (s.battery) drawBattery(g, s.battery, s.t);
    const order = s.players.filter((p) => p.hearts > 0).sort((a, b) => a.y - b.y);
    // Shadows first so beams pass over them but under the bodies' tops.
    for (const p of order) {
      const lift = p.hop > 0 ? Math.sin((1 - p.hop / HOP_TIME) * Math.PI) : 0;
      oval(ctx, p.x, p.y + 2, 24 - lift * 8, 8 - lift * 3, '#00000066');
      ctx.strokeStyle = g.teams[p.team].color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 2, 24, 8, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(F.x0 - 12, F.y0 - 12, F.x1 - F.x0 + 24, F.y1 - F.y0 + 24);
    ctx.clip();
    for (const b of s.beams) {
      const geo = beamAt(b, s.t);
      if (geo.phase === 'fire') drawBeam(ctx, geo, s.t + b.id);
    }
    ctx.restore();
    for (const b of s.beams) drawEmitters(g, b, beamAt(b, s.t), s.t);
    for (const p of order) drawRunner(g, s, p);
    g.effects(dt);
    drawHud(g, s);
  },
};

function drawFallbackRoom(g) {
  const { ctx } = g;
  ctx.fillStyle = '#3a2a22';
  ctx.fillRect(0, 0, g.w, 110);
  ctx.fillStyle = '#2a2f3a';
  ctx.fillRect(0, 110, g.w, g.h - 110);
  g.box(F.x0 - 14, F.y0 - 14, F.x1 - F.x0 + 28, F.y1 - F.y0 + 28, 10, '#253a5c', '#3c4f70', 3);
}

function drawFloorGrid(ctx, t) {
  ctx.strokeStyle = '#8fb6ff14';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = F.x0; x <= F.x1; x += 70) { ctx.moveTo(x, F.y0); ctx.lineTo(x, F.y1); }
  for (let y = F.y0; y <= F.y1; y += 64) { ctx.moveTo(F.x0, y); ctx.lineTo(F.x1, y); }
  ctx.stroke();
  ctx.strokeStyle = '#ffcf5a55';
  ctx.setLineDash([22, 14]);
  ctx.lineDashOffset = -t * 10;
  ctx.lineWidth = 4;
  ctx.strokeRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
  ctx.setLineDash([]);
}

function drawWarning(g, s, b, geo) {
  const { ctx } = g, left = b.t0 + b.warn - s.t, pulse = 0.45 + 0.45 * Math.abs(Math.sin(s.t * (left < 0.4 ? 22 : 10)));
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = '#ff4d5e';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -s.t * 60;
  ctx.beginPath();
  ctx.moveTo(geo.x1, geo.y1);
  ctx.lineTo(geo.x2, geo.y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Direction arrows for moving beams.
  const arrow = (x, y, dx, dy) => {
    ctx.fillStyle = '#ffb3bb';
    ctx.beginPath();
    ctx.moveTo(x + dx * 18, y + dy * 18);
    ctx.lineTo(x - dy * 11, y + dx * 11);
    ctx.lineTo(x + dy * 11, y - dx * 11);
    ctx.closePath();
    ctx.fill();
  };
  if (b.kind === 'sweepH' || b.kind === 'sweepV') {
    const dirn = Math.sign(b.to - b.from);
    for (let k = 1; k <= 3; k++) {
      if (b.kind === 'sweepH') arrow(F.x0 + k * (F.x1 - F.x0) / 4, geo.y1 + dirn * 22, 0, dirn);
      else arrow(geo.x1 + dirn * 22, F.y0 + k * (F.y1 - F.y0) / 4, dirn, 0);
    }
  } else if (b.kind === 'spin') {
    ctx.strokeStyle = '#ffb3bb';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const a = b.a0, dirn = Math.sign(b.omega);
    ctx.arc(b.cx, b.cy, 70, a, a + dirn * 1.2, dirn < 0);
    ctx.stroke();
    circle(ctx, b.cx, b.cy, 14, '#ff4d5e');
  } else if (b.tracker != null) {
    const p = s.players[b.tracker];
    if (p && p.hearts > 0) g.text('LOCKED ON!', p.x, p.y - 108, { size: 15, color: '#ffd0d6', stroke: '#40121a', strokeWidth: 4 });
  }
}

function drawBeam(ctx, geo, seed) {
  const flicker = 0.85 + 0.15 * Math.sin(seed * 40);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const [w, c] of [[30, '#ff1e3c22'], [18, '#ff2e4a55'], [9, '#ff6a7acc'], [3.5, '#ffffff']]) {
    ctx.globalAlpha = flicker;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(geo.x1, geo.y1);
    ctx.lineTo(geo.x2, geo.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEmitters(g, b, geo, t) {
  const { ctx } = g, hot = geo.phase === 'fire';
  const node = (x, y) => {
    const cx = clamp(x, F.x0 - 4, F.x1 + 4), cy = clamp(y, F.y0 - 4, F.y1 + 4);
    g.box(cx - 13, cy - 13, 26, 26, 7, '#2b3140', '#8a93a3', 2);
    circle(ctx, cx, cy, 7, hot ? '#ffffff' : Math.sin(t * 20) > 0 ? '#ff4d5e' : '#6b1a24');
  };
  if (b.kind === 'spin') {
    circle(ctx, b.cx, b.cy + 4, 24, '#00000055');
    circle(ctx, b.cx, b.cy, 22, '#3b4254');
    circle(ctx, b.cx, b.cy, 15, '#596276');
    circle(ctx, b.cx, b.cy, 8, hot ? '#ffffff' : '#ff4d5e');
    return;
  }
  if (b.kind === 'line' && b.tracker == null) { node(geo.x1, geo.y1); node(geo.x2, geo.y2); return; }
  node(geo.x1, geo.y1);
  if (b.kind !== 'line') node(geo.x2, geo.y2);
}

function drawBattery(g, b, t) {
  const { ctx } = g, bob = Math.sin(t * 4) * 4;
  oval(ctx, b.x, b.y + 4, 22, 7, '#00000060');
  ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 6);
  circle(ctx, b.x, b.y - 22 + bob, 34, '#7dffb0');
  ctx.globalAlpha = 1;
  g.box(b.x - 16, b.y - 46 + bob, 32, 46, 7, '#2f8f5f', '#d9ffe9', 3);
  g.box(b.x - 6, b.y - 52 + bob, 12, 7, 2, '#d9ffe9');
  g.text('♥', b.x, b.y - 22 + bob, { size: 24, color: '#ff6d84', stroke: '#ffffff', strokeWidth: 3 });
}

function drawRunner(g, s, p) {
  const { ctx } = g, team = g.teams[p.team];
  const lift = p.hop > 0 ? Math.sin((1 - p.hop / HOP_TIME) * Math.PI) * 46 : 0;
  const blink = p.invuln > 0 && Math.floor(s.t * 14) % 2 === 0;
  const pose = p.hurt > 0 ? 'hit' : p.hop > 0 ? 'jump' : p.moving ? (Math.floor(s.t * 10) % 2 ? 'walk1' : 'walk2') : 'idle';
  ctx.globalAlpha = blink ? 0.35 : 1;
  g.character(p.x, p.y, p.character, p.team, { scale: 0.92, pose, flip: p.dir < 0, bob: lift + (p.moving && !p.hop ? Math.abs(Math.sin(s.t * 20)) * 3 : 0) });
  ctx.globalAlpha = 1;
  const name = character(p.character).name, w = Math.max(60, name.length * 9.5 + 22), y = p.y - 98 - lift;
  g.box(p.x - w / 2, y - 12, w, 24, 11, team.dark + 'e6', team.light, 1.5);
  g.text(name, p.x, y, { size: 15, color: '#ffffff' });
  let hx = p.x - (HEARTS - 1) * 9;
  for (let k = 0; k < HEARTS; k++, hx += 18) g.text('♥', hx, y + 21, { size: 16, color: k < p.hearts ? '#ff5d73' : '#3a4152', stroke: '#141820', strokeWidth: 3 });
}

function drawHud(g, s) {
  const { teams } = g;
  g.box(24, 16, 304, 44, 13, '#1b1f2b', '#ff9aa5', 2);
  g.text('Spotlight Dodge', 44, 38, { align: 'left', size: 22, color: '#fff1ca' });
  clock(g, Math.max(0, duration - s.t), 640, 38);
  g.box(952, 16, 300, 44, 13, '#1b1f2b', '#ff9aa5', 2);
  g.text('Security level', 972, 38, { align: 'left', size: 17, color: '#ffd0d6' });
  for (let k = 0; k < 5; k++) g.box(1118 + k * 24, 28, 18, 20, 4, k <= s.level ? '#ff4d5e' : '#3a4152');
  const n = s.players.length, gap = 10, w = Math.min(250, (1010 - gap * (n - 1)) / n);
  const x0 = 640 - (n * w + (n - 1) * gap) / 2;
  s.players.forEach((p, i) => {
    const x = x0 + i * (w + gap), y = 660, team = teams[p.team], out = p.hearts <= 0;
    g.box(x, y, w, 50, 14, out ? '#1b1f2bb0' : '#141824f0', team.color, 2.5);
    g.badge(p.character, team, x + 3, y + 3, 44);
    g.text(character(p.character).name, x + 57, y + 16, { maxWidth: w - 146, align: 'left', size: 18, color: out ? '#8a93a3' : team.light });
    if (out) g.text('ZAPPED', x + w - 14, y + 25, { align: 'right', size: 20, color: '#ff8a96' });
    else {
      for (let k = 0; k < HEARTS; k++) g.text('♥', x + 65 + k * 22, y + 36, { size: 20, color: k < p.hearts ? '#ff5d73' : '#3a4152' });
      const ready = p.hopCd === 0;
      g.box(x + w - 86, y + 14, 72, 22, 11, ready ? '#2f8f5f' : '#2b3140', ready ? '#9af3b7' : '#59606e', 1.5);
      g.text(ready ? 'HOP ✓' : 'HOP…', x + w - 50, y + 25, { size: 13, color: ready ? '#ffffff' : '#8a93a3' });
    }
  });
}
