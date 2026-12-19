import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// Crowd Builder: roll a ball over fresh snow to grow it, three times, then stack and measure.
const F = { x0: 92, y0: 124, x1: 1188, y1: 648 };
const CELL = 20, GW = Math.ceil((F.x1 - F.x0) / CELL), GH = Math.ceil((F.y1 - F.y0) / CELL);
const INTRO = 1.6, ROLL = 15, LIFT = 1.8, REVEAL = 7.2;
const duration = Math.ceil(3 * (INTRO + ROLL + LIFT) + REVEAL + 1);
const START_R = 16, MAX_R = 110, GAIN = 0.13, BASE_SPEED = 250, DASH_TIME = 0.28, DASH_CD = 1.6;
const PARTS = ['BASE', 'MIDDLE', 'HEAD'];
const TAU = Math.PI * 2;
const CM_PER_PX = 0.55;
// Heights are shown the way the club measures them: feet and inches.
const feetInches = (px) => {
  const inches = Math.round(px * CM_PER_PX / 2.54);
  return `${Math.floor(inches / 12)} ft ${inches % 12} in`;
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const radiusOf = (area) => Math.sqrt(area / Math.PI);
const STARTS = [[0.12, 0.18], [0.88, 0.82], [0.88, 0.18], [0.12, 0.82]];

function resetField(s) {
  s.snow = new Array(GW * GH).fill(1);
  s.players.forEach((p, i) => {
    const [fx, fy] = STARTS[i];
    p.x = F.x0 + fx * (F.x1 - F.x0);
    p.y = F.y0 + fy * (F.y1 - F.y0);
    p.vx = p.vy = 0;
    p.area = Math.PI * START_R * START_R;
    p.r = START_R;
    p.face = Math.atan2(F.y0 + (F.y1 - F.y0) / 2 - p.y, 640 - p.x);
    p.dash = 0;
    p.dashCd = 0.5;
    p.roll = 0;
  });
  s.drifts = [];
}

function heightOf(p) {
  return p.balls.reduce((h, r) => h + r * 2 * 0.92, 0);
}

function depthAt(s, x, y) {
  const cx = Math.floor((x - F.x0) / CELL), cy = Math.floor((y - F.y0) / CELL);
  if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return 0;
  return s.snow[cx + cy * GW];
}

// Rolling picks up snow under the ball and leaves a bare trail.
function gather(s, p, dist) {
  if (dist <= 0) return;
  const f = 1 - Math.exp(-1.3 * dist / CELL), rr = p.r * 0.85;
  const c0 = Math.max(0, Math.floor((p.x - rr - F.x0) / CELL)), c1 = Math.min(GW - 1, Math.floor((p.x + rr - F.x0) / CELL));
  const r0 = Math.max(0, Math.floor((p.y - rr - F.y0) / CELL)), r1 = Math.min(GH - 1, Math.floor((p.y + rr - F.y0) / CELL));
  let got = 0;
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      const x = F.x0 + (cx + 0.5) * CELL, y = F.y0 + (cy + 0.5) * CELL;
      if ((x - p.x) ** 2 + (y - p.y) ** 2 > rr * rr) continue;
      const k = cx + cy * GW, take = s.snow[k] * f;
      s.snow[k] -= take;
      got += take;
    }
  }
  // Fewer players share the same yard, so each scoop counts for a little less.
  const share = [1, 1, 0.68, 0.84, 1][s.players.length];
  p.area = Math.min(Math.PI * MAX_R * MAX_R, p.area + got * CELL * CELL * GAIN * share);
  p.r = radiusOf(p.area);
}

function sprinkle(s, x, y, radius, depth) {
  const c0 = Math.max(0, Math.floor((x - radius - F.x0) / CELL)), c1 = Math.min(GW - 1, Math.floor((x + radius - F.x0) / CELL));
  const r0 = Math.max(0, Math.floor((y - radius - F.y0) / CELL)), r1 = Math.min(GH - 1, Math.floor((y + radius - F.y0) / CELL));
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      const px = F.x0 + (cx + 0.5) * CELL, py = F.y0 + (cy + 0.5) * CELL;
      const d = Math.hypot(px - x, py - y);
      if (d > radius) continue;
      const k = cx + cy * GW;
      s.snow[k] = Math.min(1.8, Math.max(s.snow[k], depth * (1 - d / radius * 0.4)));
    }
  }
}

export default {
  id: 'snowman',
  name: 'Crowd Builder',
  host: null,
  blurb: 'Roll and stack snowballs to build the tallest snowman.',
  howTo: [
    'Roll your ball over fresh snow to make it grow. Dark tracks add nothing!',
    'Bump other balls to chip them. A = shove. Grab the sparkly fresh powder!',
    'Three rounds: base, middle and head. The tallest snowman wins.',
  ],
  controls: { move: 'Roll your snowball', a: 'Shove' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const s = {
      t: 0, rng, events: [], finished: false, ranking: null, round: 0, phase: 'intro', phaseT: 0, snow: [], drifts: [], driftAt: [5, 10],
      players: participants.map((p) => ({
        ...p, x: 0, y: 0, vx: 0, vy: 0, area: 0, r: START_R, face: 0, dash: 0, dashCd: 0, roll: 0, chipCd: 0, balls: [],
        chips: 0, moving: false, bot: { t: 0, mx: 0, my: 0, ax: 0, ay: 0 },
      })),
    };
    resetField(s);
    s.events.push({ type: 'snowman_round', round: 0 });
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.phaseT += dt;
    if (s.phase === 'intro' && s.phaseT >= INTRO) { s.phase = 'roll'; s.phaseT = 0; s.driftAt = [4.5 + s.rng() * 1.5, 9.5 + s.rng() * 1.5]; }
    else if (s.phase === 'roll' && s.phaseT >= ROLL - 1e-8) {
      s.phase = 'lift';
      s.phaseT = 0;
      for (const p of s.players) p.balls.push(p.r);
      s.events.push({ type: 'snowman_lift' });
    } else if (s.phase === 'lift' && s.phaseT >= LIFT) {
      if (s.round < 2) {
        s.round++;
        s.phase = 'intro';
        s.phaseT = 0;
        resetField(s);
        s.events.push({ type: 'snowman_round', round: s.round });
      } else {
        s.phase = 'reveal';
        s.phaseT = 0;
        s.events.push({ type: 'snowman_reveal' });
      }
    } else if (s.phase === 'reveal' && s.phaseT >= REVEAL) s.finished = true;

    if (s.phase === 'roll') {
      if (s.driftAt.length && s.phaseT >= s.driftAt[0]) {
        s.driftAt.shift();
        const x = F.x0 + 140 + s.rng() * (F.x1 - F.x0 - 280), y = F.y0 + 110 + s.rng() * (F.y1 - F.y0 - 220);
        sprinkle(s, x, y, 95, 1.7);
        s.drifts.push({ x, y, t: s.t });
        s.events.push({ type: 'snowman_drift', x, y });
      }
      s.players.forEach((p, i) => {
        const input = inputs[i];
        p.dash = Math.max(0, p.dash - dt);
        p.dashCd = Math.max(0, p.dashCd - dt);
        p.chipCd = Math.max(0, p.chipCd - dt);
        let mx = clamp(input.mx, -1, 1), my = clamp(input.my, -1, 1);
        const mag = Math.hypot(mx, my);
        if (mag > 1) { mx /= mag; my /= mag; }
        if (mag < 0.15) mx = my = 0;
        if (mag >= 0.15) p.face = Math.atan2(my, mx);
        if (input.a && p.dashCd === 0) {
          p.dash = DASH_TIME;
          p.dashCd = DASH_CD;
          s.events.push({ type: 'snowman_dash', x: p.x, y: p.y });
        }
        // Bigger balls are heavier to push.
        const speed = BASE_SPEED * clamp(1.12 - p.r / 170, 0.6, 1) * (p.dash > 0 ? 1.9 : 1);
        if (p.dash > 0) { mx = Math.cos(p.face); my = Math.sin(p.face); }
        const blend = Math.min(1, dt * (p.dash > 0 ? 14 : 5.5));
        p.vx += (mx * speed - p.vx) * blend;
        p.vy += (my * speed - p.vy) * blend;
        const ox = p.x, oy = p.y;
        p.x = clamp(p.x + p.vx * dt, F.x0 + p.r, F.x1 - p.r);
        p.y = clamp(p.y + p.vy * dt, F.y0 + p.r * 0.7, F.y1 - p.r * 0.3);
        const dist = Math.hypot(p.x - ox, p.y - oy);
        p.roll += dist / Math.max(8, p.r);
        p.moving = dist > 0.5;
        gather(s, p, dist);
      });
      // Balls bump: the one that got hit loses a chunk.
      for (let a = 0; a < s.players.length; a++) {
        for (let b = a + 1; b < s.players.length; b++) {
          const p = s.players[a], q = s.players[b];
          const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = p.r + q.r;
          if (d >= min || d < 1e-6) continue;
          const nx = dx / d, ny = dy / d, overlap = min - d;
          const wp = q.area / (p.area + q.area), wq = 1 - wp;
          p.x -= nx * overlap * wp; p.y -= ny * overlap * wp;
          q.x += nx * overlap * wq; q.y += ny * overlap * wq;
          const pin = p.vx * nx + p.vy * ny, qin = -(q.vx * nx + q.vy * ny), rel = pin + qin;
          if (rel > 110 && p.chipCd === 0 && q.chipCd === 0) {
            const [hitter, victim] = pin >= qin ? [p, q] : [q, p];
            const loss = victim.area * clamp((rel - 80) / 1700, 0.02, 0.12) * (hitter.dash > 0 ? 1.7 : 1);
            victim.area = Math.max(Math.PI * START_R * START_R, victim.area - loss);
            victim.r = radiusOf(victim.area);
            hitter.area = Math.max(Math.PI * START_R * START_R, hitter.area - loss * 0.15);
            hitter.r = radiusOf(hitter.area);
            hitter.chips++;
            p.chipCd = q.chipCd = 0.45;
            const ix = p.x + nx * p.r, iy = p.y + ny * p.r;
            // The chipped snow lands nearby as loose snow anyone can scoop up.
            sprinkle(s, ix + nx * 30 * (victim === q ? 1 : -1), iy + ny * 30 * (victim === q ? 1 : -1), 26 + Math.sqrt(loss) * 0.25, 1.4);
            s.events.push({ type: 'snowman_chip', x: ix, y: iy, team: victim.team, big: hitter.dash > 0 });
            // Bounce apart.
            p.vx -= nx * rel * 0.5; p.vy -= ny * rel * 0.5;
            q.vx += nx * rel * 0.5; q.vy += ny * rel * 0.5;
          }
        }
      }
    }

    if (s.finished || s.t >= duration - 1e-8) {
      while (s.players[0].balls.length < 3) for (const p of s.players) p.balls.push(p.balls.length === s.round ? p.r : START_R);
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [Math.round(heightOf(p) * CM_PER_PX), p.balls[0]],
        (p) => `${feetInches(heightOf(p))} tall snowman`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.bot, skill = p.skill;
    if (s.phase !== 'roll') return {};
    m.t -= dt;
    if (m.t <= 0) {
      m.t = 0.14 + (1 - skill) * 0.35 + s.rng() * 0.1;
      let best = null;
      const dirs = skill > 0.5 ? 16 : 10;
      for (let k = 0; k < dirs; k++) {
        const a = k / dirs * TAU + (s.rng() - 0.5) * 0.2;
        const ux = Math.cos(a), uy = Math.sin(a);
        let score = 0;
        for (let d = 30; d <= 70 + skill * 180; d += 30) {
          const x = p.x + ux * d, y = p.y + uy * d;
          if (x < F.x0 + p.r || x > F.x1 - p.r || y < F.y0 + p.r * 0.7 || y > F.y1 - p.r * 0.3) { score -= 1.5; break; }
          const side = p.r * 0.6;
          const snow = depthAt(s, x, y) + 0.5 * (depthAt(s, x - uy * side, y + ux * side) + depthAt(s, x + uy * side, y - ux * side));
          score += snow / (1 + d / 120);
        }
        // Keep going roughly the same way rather than wobbling.
        score += (Math.cos(a - Math.atan2(m.my, m.mx)) + 1) * 0.15;
        for (const q of s.players) {
          if (q === p) continue;
          const qd = Math.hypot(q.x + ux * 0 - p.x, q.y - p.y);
          const toward = (q.x - p.x) * ux + (q.y - p.y) * uy;
          if (toward > 0 && qd < 220) {
            // Skilled bots ram smaller balls; everyone avoids bigger ones.
            score += q.r < p.r * 0.95 ? skill * 0.9 * (1 - qd / 220) : -0.8 * (1 - qd / 220);
          }
        }
        score += s.rng() * (1 - skill) * 1.2;
        if (!best || score > best.score) best = { score, ux, uy };
      }
      m.ax = best.ux;
      m.ay = best.uy;
    }
    m.mx += (m.ax - m.mx) * Math.min(1, dt * (4 + skill * 6));
    m.my += (m.ay - m.my) * Math.min(1, dt * (4 + skill * 6));
    let shove = false;
    if (p.dashCd === 0) {
      for (const q of s.players) {
        if (q === p) continue;
        const qd = Math.hypot(q.x - p.x, q.y - p.y) - p.r - q.r;
        const toward = ((q.x - p.x) * Math.cos(p.face) + (q.y - p.y) * Math.sin(p.face)) / (Math.hypot(q.x - p.x, q.y - p.y) || 1);
        if (qd < 50 && toward > 0.8 && s.rng() < skill * 0.2) shove = true;
      }
    }
    return { mx: m.mx, my: m.my, a: shove };
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team] || g.teams[0];
      if (e.type === 'snowman_chip') {
        g.puff(e.x, e.y, e.big ? 20 : 12, { colors: ['#ffffff', '#e4f2ff', '#cfe3f2'], size: e.big ? 6 : 4.5, speed: e.big ? 240 : 170, life: 0.6, grav: 300, lift: 120 });
        g.callout(e.x, Math.max(98, e.y - 126), e.big ? 'SMASH!' : 'CHIP!', { dark: team.dark }, { size: e.big ? 28 : 22, life: 0.8, rise: 20 });
      } else if (e.type === 'snowman_drift') {
        g.puff(e.x, e.y, 26, { colors: ['#ffffff', '#fff6c8', '#d8f0ff'], shape: 'star', size: 4.5, speed: 160, life: 0.9, grav: 40 });
        g.ring(e.x, e.y, 110, '#ffffff', { from: 20, width: 6, life: 0.6 });
        g.callout(e.x, e.y - 70, 'Fresh powder!', { dark: '#2c5c86' }, { size: 26, color: '#ffffff', life: 1.4 });
      } else if (e.type === 'snowman_dash') {
        g.puff(e.x, e.y, 8, { colors: ['#ffffff', '#e4f2ff'], size: 3, speed: 110, life: 0.35 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g;
    g.background('yard', '#dfeaf5');
    if (s.phase === 'reveal') {
      drawReveal(g, s);
      g.effects(dt);
      drawHud(g, s);
      return;
    }
    drawSnowLayer(g, s);
    // Powder drift sparkles.
    for (const d of s.drifts) {
      if (depthAt(s, d.x, d.y) < 1.05) continue;
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9 + s.t * 0.7, rr = 30 + (k * 23) % 60;
        const tw = 0.5 + 0.5 * Math.sin(s.t * 6 + k * 2);
        g.text('✦', d.x + Math.cos(a) * rr, d.y + Math.sin(a) * rr * 0.7, { size: 10 + tw * 10, color: `rgba(255,248,200,${0.4 + tw * 0.6})` });
      }
    }
    const things = [];
    for (const p of s.players) {
      const bx = p.x - Math.cos(p.face) * (p.r + 14), by = p.y - Math.sin(p.face) * (p.r + 10);
      things.push({ y: by, draw: () => drawPusher(g, s, p, bx, by) });
      things.push({ y: p.y + p.r * 0.3, draw: () => drawBall(g, s, p) });
    }
    things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());
    drawTags(g, s.players);
    g.effects(dt);
    drawHud(g, s);
    if (s.phase === 'intro' || s.phase === 'lift') drawBanner(g, s);
  },
};

// The trail layer: one pixel per snow cell, scaled up smoothly. Cached outside the state.
const layers = new WeakMap();
function drawSnowLayer(g, s) {
  const { ctx } = g;
  let layer = layers.get(s);
  if (!layer) {
    const canvas = document.createElement('canvas');
    canvas.width = GW;
    canvas.height = GH;
    // A second, 4x canvas smooths the blocky cells before the final upscale.
    const soft = document.createElement('canvas');
    soft.width = GW * 4;
    soft.height = GH * 4;
    layer = { canvas, ctx: canvas.getContext('2d'), soft, softCtx: soft.getContext('2d'), seen: new Array(GW * GH).fill(1), dirty: true };
    layers.set(s, layer);
  }
  const lc = layer.ctx;
  for (let k = 0; k < s.snow.length; k++) {
    const v = s.snow[k];
    if (Math.abs(v - layer.seen[k]) < 0.03) continue;
    layer.seen[k] = v;
    layer.dirty = true;
    const x = k % GW, y = (k - x) / GW;
    lc.clearRect(x, y, 1, 1);
    if (v < 1) {
      lc.fillStyle = `rgba(58,101,161,${((1 - v) * 0.78).toFixed(3)})`;
      lc.fillRect(x, y, 1, 1);
    } else if (v > 1.02) {
      lc.fillStyle = `rgba(255,255,255,${Math.min(1, (v - 1) * 1.4).toFixed(3)})`;
      lc.fillRect(x, y, 1, 1);
    }
  }
  if (layer.dirty) {
    layer.dirty = false;
    const sc = layer.softCtx;
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = 'high';
    sc.clearRect(0, 0, GW * 4, GH * 4);
    sc.drawImage(layer.canvas, 0, 0, GW * 4, GH * 4);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(layer.soft, F.x0, F.y0, GW * CELL, GH * CELL);
  ctx.restore();
}

function snowBall(ctx, x, y, r, roll = 0, team = null) {
  oval(ctx, x + r * 0.15, y + r * 0.78, r * 1.02, r * 0.32, '#3a4f6a40');
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.7, '#eef5fc');
  grad.addColorStop(1, '#c4d6e8');
  circle(ctx, x, y, r, grad);
  // Rolling lumps so the ball visibly turns.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = '#c9dbeb80';
  for (let k = 0; k < 5; k++) {
    const a = roll + k * 1.3;
    const lx = x + Math.cos(a) * r * 0.55, ly = y + Math.sin(a * 0.7 + k) * r * 0.5;
    ctx.beginPath();
    ctx.ellipse(lx, ly, r * 0.16, r * 0.1, a, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = team ? team.color : '#a9c3dc';
  ctx.lineWidth = team ? 3 : 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

function drawBall(g, s, p) {
  snowBall(g.ctx, p.x, p.y, p.r, p.roll, g.teams[p.team]);
}

function drawPusher(g, s, p, x, y) {
  const pose = p.dash > 0 ? 'throw' : p.moving ? (Math.floor(s.t * 9) % 2 ? 'walk1' : 'walk2') : 'idle';
  oval(g.ctx, x, y + 2, 18, 6, '#3a4f6a40');
  g.character(x, y, p.character, p.team, { scale: 0.92, pose, progress: 1 - p.dash / DASH_TIME, flip: Math.cos(p.face) < 0, bob: p.moving ? Math.abs(Math.sin(s.t * 18)) * 3 : 0 });
}

function drawTags(g, players) {
  // Place labels clear of other pushers when several balls collide.
  const anchors = players.map(p => ({
    x: p.x - Math.cos(p.face) * (p.r + 14),
    y: p.y - Math.sin(p.face) * (p.r + 10),
  }));
  const occupied = anchors.map(a => ({ x: a.x, y: a.y - 42, half: 34, height: 49 }));
  for (const p of players) occupied.push({ x: p.x, y: p.y, half: p.r, height: p.r });
  players.forEach((p, i) => {
    const team = g.teams[p.team], name = character(p.character).name, a = anchors[i];
    const half = Math.max(30, name.length * 4.75 + 11);
    const top = Math.min(a.y - 108, p.y - p.r - 23);
    const bottom = Math.max(a.y, p.y + p.r) + 23;
    const x = Math.max(half + 9, Math.min(1271 - half, a.x));
    const options = [top, bottom, top - 30, bottom + 30, top - 60, bottom + 60];
    const y = options.find(y => y >= 88 && y < 633 && occupied.every(o =>
      Math.abs(o.x - x) > o.half + half + 2 || Math.abs(o.y - y) > o.height + 13));
    // In a tight pileup the colored ball and scoreboard already identify the player.
    if (y == null) return;
    occupied.push({ x, y, half, height: 12 });
    g.box(x - half, y - 12, half * 2, 24, 8, team.dark + 'ef', team.light, 1.5);
    g.text(name, x, y, { size: 15, color: '#ffffff' });
  });
}

function drawBanner(g, s) {
  const { ctx } = g, part = PARTS[s.round];
  const k = Math.min(1, s.phaseT / 0.25);
  g.box(380, 250 - (1 - k) * 30, 520, 120, 26, '#173348f2', '#ffd780', 3);
  if (s.phase === 'intro') {
    g.text(`Round ${s.round + 1}: roll the ${part}!`, 640, 292 - (1 - k) * 30, { size: 36, color: '#ffffff', stroke: '#0b1a26', strokeWidth: 6 });
    g.text(s.round === 0 ? 'Fresh snow grows your ball. Dark tracks do not!' : 'Fresh snow fell overnight!', 640, 336 - (1 - k) * 30, { size: 20, color: '#ffd780' });
  } else {
    g.text(`${part.charAt(0) + part.slice(1).toLowerCase()} done!`, 640, 292 - (1 - k) * 30, { size: 36, color: '#ffffff', stroke: '#0b1a26', strokeWidth: 6 });
    g.text(s.round < 2 ? 'Lifting the balls into place…' : 'Time to stack them up…', 640, 336 - (1 - k) * 30, { size: 20, color: '#ffd780' });
  }
  ctx.globalAlpha = 1;
}

function drawHud(g, s) {
  const { teams } = g;
  g.box(24, 16, 266, 44, 13, '#173348', '#ffd780', 2);
  g.text('Crowd Builder', 44, 38, { align: 'left', size: 23, color: '#fff1d9' });
  const left = s.phase === 'roll' ? ROLL - s.phaseT : s.phase === 'intro' ? ROLL : 0;
  if (s.phase !== 'reveal') clock(g, Math.max(0, left), 640, 38);
  g.box(944, 16, 312, 44, 13, '#173348', '#ffd780', 2);
  if (s.phase === 'reveal') g.text('The big reveal!', 964, 38, { align: 'left', size: 20, color: '#ffd780' });
  else {
    g.text(`Round ${s.round + 1} of 3`, 964, 38, { align: 'left', size: 18, color: '#ffd780' });
    g.text(PARTS[s.round], 1086, 38, { align: 'left', size: 20, color: '#ffffff' });
    for (let k = 0; k < 3; k++) {
      circle(g.ctx, 1196 + k * 20, 38, 7, k < s.round ? '#9fc3e0' : k === s.round ? '#ffffff' : '#ffffff35');
    }
  }
  if (s.phase === 'reveal') return;
  const n = s.players.length, gap = 10, w = Math.min(250, (1010 - gap * (n - 1)) / n);
  const x0 = 640 - (n * w + (n - 1) * gap) / 2;
  s.players.forEach((p, i) => {
    const x = x0 + i * (w + gap), y = 660, team = teams[p.team];
    g.box(x, y, w, 50, 14, '#173348f0', team.color, 2.5);
    g.badge(p.character, team, x + 3, y + 3, 44);
    g.text(character(p.character).name, x + 57, y + 16, { maxWidth: w - 146, align: 'left', size: 18, color: team.light });
    // Finished balls so far, then the one being rolled.
    let bx = x + 57;
    const sizes = s.phase === 'roll' || s.phase === 'intro' ? [...p.balls, p.r] : p.balls;
    sizes.forEach((r, k) => {
      const rr = 4 + r / MAX_R * 8;
      circle(g.ctx, bx + rr, y + 36, rr, k === p.balls.length ? '#ffffff' : '#dce9f5');
      g.ctx.strokeStyle = team.color;
      g.ctx.lineWidth = 1.5;
      g.ctx.stroke();
      bx += rr * 2 + 4;
    });
    g.text(`${Math.round(p.r * 2 * CM_PER_PX / 2.54)} in`, x + w - 14, y + 25, { align: 'right', size: 22, color: '#ffe095' });
  });
}

// Stack each snowman, measure it, and crown the tallest.
function drawReveal(g, s) {
  const { ctx } = g, t = s.phaseT, n = s.players.length;
  ctx.fillStyle = '#10223a88';
  ctx.fillRect(0, 0, g.w, g.h);
  const heights = s.players.map(heightOf), tallest = Math.max(...heights);
  const scale = Math.min(1, 380 / tallest), ground = 622, spacing = 1040 / n;
  const best = s.players.filter((p, i) => heights[i] === tallest);
  oval(ctx, 640, ground + 8, 560, 26, '#ffffff40');
  s.players.forEach((p, i) => {
    const x = 120 + spacing * (i + 0.5), team = g.teams[p.team];
    let y = ground;
    const centers = [];
    p.balls.forEach((r0, k) => {
      const r = r0 * scale, at = 0.35 + k * 0.7 + i * 0.12;
      const drop = clamp((t - at) / 0.35, 0, 1);
      const cy = y - r;
      centers.push({ x, y: cy, r });
      y -= r * 2 * 0.92;
      if (drop <= 0) return;
      const fall = (1 - drop) ** 2 * 260, squash = drop < 1 ? 0 : Math.max(0, 0.12 - (t - at - 0.35) * 0.5);
      ctx.save();
      ctx.translate(x, cy - fall + r);
      ctx.scale(1 + squash, 1 - squash);
      snowBall(ctx, 0, -r, r, k * 2);
      ctx.restore();
    });
    const [base, mid, head] = centers;
    const built = t > 0.35 + 2 * 0.7 + i * 0.12 + 0.35;
    if (t > 0.35 + 1 * 0.7 + i * 0.12 + 0.35) {
      // Twig arms and coal buttons on the middle.
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - mid.r * 0.8, mid.y - mid.r * 0.1); ctx.lineTo(x - mid.r * 1.7, mid.y - mid.r * 0.7);
      ctx.moveTo(x + mid.r * 0.8, mid.y - mid.r * 0.1); ctx.lineTo(x + mid.r * 1.7, mid.y - mid.r * 0.75);
      ctx.moveTo(x + mid.r * 1.45, mid.y - mid.r * 0.6); ctx.lineTo(x + mid.r * 1.6, mid.y - mid.r * 1.0);
      ctx.stroke();
      ctx.lineCap = 'butt';
      for (const by of [-0.4, 0, 0.4]) circle(ctx, x, mid.y + mid.r * by, Math.max(2.5, mid.r * 0.08), '#2a2f38');
      for (const by of [-0.3, 0.2]) circle(ctx, x, base.y + base.r * by, Math.max(3, base.r * 0.08), '#2a2f38');
    }
    if (built) {
      // Scarf, then the owner's face on the head.
      g.box(x - head.r * 0.95, head.y + head.r * 0.72, head.r * 1.9, Math.max(8, head.r * 0.28), 6, team.color, team.dark, 2);
      g.box(x + head.r * 0.35, head.y + head.r * 0.85, Math.max(8, head.r * 0.3), head.r * 0.7, 5, team.color, team.dark, 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, head.y, head.r * 0.86, 0, TAU);
      ctx.clip();
      g.head(ctx, p.character, x, head.y, head.r * 1.7);
      ctx.restore();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, head.y, head.r * 0.86, 0, TAU);
      ctx.stroke();
    }
    // Measuring tape and height.
    const topY = ground - heights[i] * scale;
    const tape = clamp((t - 2.9 - i * 0.12) / 1.1, 0, 1);
    if (tape > 0) {
      const tx = x + Math.max(...p.balls) * scale + 20, ty = ground - (ground - topY) * tape;
      g.box(tx - 5, ty, 10, ground - ty, 3, '#ffd23f', '#8f5a00', 1.5);
      for (let yy = ground - 20; yy > ty; yy -= 20) {
        ctx.fillStyle = '#8f5a00';
        ctx.fillRect(tx - 5, yy, 6, 2);
      }
      if (tape >= 1) {
        g.box(x - 62, topY - 74, 124, 34, 12, team.dark, team.light, 2);
        g.text(feetInches(heights[i]), x, topY - 57, { size: 22, color: '#ffffff' });
      }
    }
    g.text(character(p.character).name, x, ground + 34, { size: 22, color: team.light, stroke: '#10223a', strokeWidth: 5 });
    if (t > 4.6 && best.includes(p)) {
      const bob = Math.sin(t * 5) * 4;
      drawCrown(ctx, x, topY - 104 + bob);
      g.text('TALLEST!', x, topY - 146 + bob, { size: 24, color: '#ffd780', stroke: '#10223a', strokeWidth: 5 });
    }
  });
}

function drawCrown(ctx, x, y) {
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#8f5a00';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 14);
  ctx.lineTo(x - 30, y - 12);
  ctx.lineTo(x - 14, y + 2);
  ctx.lineTo(x, y - 18);
  ctx.lineTo(x + 14, y + 2);
  ctx.lineTo(x + 30, y - 12);
  ctx.lineTo(x + 26, y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (const [cx, cy, c] of [[-30, -12, '#e5484d'], [0, -18, '#3b82f6'], [30, -12, '#30a46c']]) circle(ctx, x + cx, y + cy, 5, c);
}
