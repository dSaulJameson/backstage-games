import { rankPlayers } from './session.js';
import { backdrop, box, cut, glow, noise, ramp, fir, reducedMotion } from './fairground.js';
import { character, clock, oval, circle } from './graphics.js';

// Punchline Putt: everyone plays the same hole at once on one felt course.
const duration = 77;
const FELT = { x0: 130, y0: 110, x1: 1150, y1: 650 };
const BALL_R = 9, CUP_R = 15, PAR = 3;
const HOLE_TIME = 20, INTRO = 1.6, OUTRO = 2.0;
const CHARGE_TIME = 1.05, MIN_SPEED = 90, MAX_SPEED = 960;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const SCORE_NAMES = ['', 'HOLE IN ONE!', 'BIRDIE!', 'PAR!', 'Bogey!', 'In the cup!'];

const border = [
  { x1: FELT.x0, y1: FELT.y0, x2: FELT.x1, y2: FELT.y0, r: 0, kind: 'edge' },
  { x1: FELT.x1, y1: FELT.y0, x2: FELT.x1, y2: FELT.y1, r: 0, kind: 'edge' },
  { x1: FELT.x1, y1: FELT.y1, x2: FELT.x0, y2: FELT.y1, r: 0, kind: 'edge' },
  { x1: FELT.x0, y1: FELT.y1, x2: FELT.x0, y2: FELT.y0, r: 0, kind: 'edge' },
];
const cane = (x1, y1, x2, y2, extra = {}) => ({ x1, y1, x2, y2, r: 8, kind: 'cane', vx: 0, vy: 0, ...extra });

// Each hole returns its colliders for a given hole time, so moving parts are pure functions of time.
const HOLES = [
  {
    name: 'Snowman Alley', tip: 'Bank it past the waddling snowman!',
    tee: [250, 380], cup: [1035, 380], zones: [],
    geo(t) {
      return {
        walls: [cane(865, 215, 865, 328), cane(865, 432, 865, 545)],
        bumpers: [
          { x: 520, y: 268, r: 30, vx: 0, vy: 0 },
          { x: 520, y: 492, r: 30, vx: 0, vy: 0 },
          { x: 705, y: 380 + 105 * Math.sin(t * 0.95), r: 32, vx: 0, vy: 105 * 0.95 * Math.cos(t * 0.95), waddle: true },
        ],
      };
    },
  },
  {
    name: 'Peppermint Spinner', tip: 'Time it with the spinner!',
    tee: [240, 548], cup: [1035, 212],
    zones: [{ x0: 500, y0: 566, x1: 790, y1: 650, kind: 'drift' }],
    geo(t) {
      const a = t * 1.1, c = Math.cos(a) * 158, sn = Math.sin(a) * 158;
      return {
        walls: [
          cane(405, 110, 405, 300), cane(880, 650, 880, 455),
          { x1: 640 - c, y1: 380 - sn, x2: 640 + c, y2: 380 + sn, r: 9, kind: 'spinner', vx: 0, vy: 0, omega: 1.1, cx: 640, cy: 380 },
        ],
        bumpers: [{ x: 1012, y: 420, r: 28, vx: 0, vy: 0 }, { x: 270, y: 250, r: 28, vx: 0, vy: 0 }],
      };
    },
  },
  {
    name: 'Sliding Gate', tip: 'Slide through the gap, then skate the ice!',
    tee: [245, 205], cup: [1040, 548],
    zones: [{ x0: 712, y0: 120, x1: 1138, y1: 318, kind: 'ice' }, { x0: 140, y0: 500, x1: 400, y1: 640, kind: 'drift' }],
    geo(t) {
      const gy = 380 + 150 * Math.sin(t * 1.05), vy = 150 * 1.05 * Math.cos(t * 1.05);
      return {
        walls: [cane(660, 110, 660, gy - 78, { vy }), cane(660, gy + 78, 660, 650, { vy })],
        bumpers: [{ x: 880, y: 565, r: 30, vx: 0, vy: 0 }, { x: 1005, y: 425, r: 28, vx: 0, vy: 0 }],
      };
    },
  },
];

function zoneAt(hole, x, y) {
  for (const z of hole.zones) if (x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1) return z.kind;
  return null;
}

function hitWall(b, w, emit) {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len2 = dx * dx + dy * dy;
  const k = len2 ? clamp(((b.x - w.x1) * dx + (b.y - w.y1) * dy) / len2, 0, 1) : 0;
  const qx = w.x1 + dx * k, qy = w.y1 + dy * k;
  let nx = b.x - qx, ny = b.y - qy;
  const reach = w.r + BALL_R, d2 = nx * nx + ny * ny;
  if (d2 >= reach * reach) return;
  const d = Math.sqrt(d2) || 1e-6;
  if (d2 < 1e-12) { nx = -dy; ny = dx; } // Rare exact overlap: push out sideways.
  const n = Math.hypot(nx, ny) || 1;
  nx /= n; ny /= n;
  b.x = qx + nx * (reach + 0.01);
  b.y = qy + ny * (reach + 0.01);
  const wvx = (w.vx || 0) - (w.omega || 0) * (qy - (w.cy || 0)), wvy = (w.vy || 0) + (w.omega || 0) * (qx - (w.cx || 0));
  const rvx = b.vx - wvx, rvy = b.vy - wvy, vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;
  const e = w.kind === 'edge' ? 0.7 : 0.8;
  b.vx = rvx - (1 + e) * vn * nx + wvx;
  b.vy = rvy - (1 + e) * vn * ny + wvy;
  if (emit && -vn > 70) emit(w.kind === 'spinner' ? 'putt_spin' : 'putt_wall', qx, qy, d);
}

function hitBumper(b, c, emit, index) {
  let nx = b.x - c.x, ny = b.y - c.y;
  const reach = c.r + BALL_R, d = Math.hypot(nx, ny);
  if (d >= reach) return;
  nx /= d || 1; ny /= d || 1;
  b.x = c.x + nx * (reach + 0.01);
  b.y = c.y + ny * (reach + 0.01);
  const rvx = b.vx - c.vx, rvy = b.vy - c.vy, vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;
  b.vx = rvx - 2 * vn * nx + c.vx + nx * 120;
  b.vy = rvy - 2 * vn * ny + c.vy + ny * 120;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 1050) { b.vx *= 1050 / sp; b.vy *= 1050 / sp; }
  if (emit) emit('putt_bump', c.x + nx * c.r, c.y + ny * c.r, index);
}

// Moves one ball for dt. Shared by the real game and the computer's shot planner.
function moveBall(b, hole, t, dt, emit) {
  const geo = hole.geo(t);
  const sp0 = Math.hypot(b.vx, b.vy);
  const steps = Math.max(1, Math.ceil(sp0 * dt / 6));
  const h = dt / steps;
  const [cx, cy] = hole.cup;
  for (let n = 0; n < steps; n++) {
    b.x += b.vx * h;
    b.y += b.vy * h;
    for (const w of border) hitWall(b, w, emit);
    for (const w of geo.walls) hitWall(b, w, emit);
    geo.bumpers.forEach((c, i) => hitBumper(b, c, emit, i));
    const dx = cx - b.x, dy = cy - b.y, d = Math.hypot(dx, dy), sp = Math.hypot(b.vx, b.vy);
    if (d < CUP_R - 3) {
      if (sp < 540) {
        b.sunk = true;
        b.x = cx; b.y = cy; b.vx = b.vy = 0;
        return;
      }
      if (!b.lipped) {
        b.lipped = true;
        const turn = (b.vx * dy - b.vy * dx) > 0 ? -0.55 : 0.55, c = Math.cos(turn), s = Math.sin(turn);
        const vx = b.vx * c - b.vy * s, vy = b.vx * s + b.vy * c;
        b.vx = vx * 0.72; b.vy = vy * 0.72;
        if (emit) emit('putt_lip', cx, cy);
      }
    } else if (d > CUP_R + 6) b.lipped = false;
    if (d < 36 && sp < 430) {
      b.vx += dx / d * 330 * h;
      b.vy += dy / d * 330 * h;
    }
  }
  const zone = zoneAt(hole, b.x, b.y);
  const [c, k] = zone === 'ice' ? [22, 0.1] : zone === 'drift' ? [430, 2.4] : [140, 0.62];
  const sp = Math.hypot(b.vx, b.vy), next = sp - (c + k * sp) * dt;
  if (next < 7) {
    // Keep a ball near the cup creeping in rather than stopping on the lip.
    const d = Math.hypot(cx - b.x, cy - b.y);
    if (d < 24 && d > 0.5) { b.vx = (cx - b.x) / d * 40; b.vy = (cy - b.y) / d * 40; }
    else b.vx = b.vy = 0;
  } else {
    b.vx *= next / sp;
    b.vy *= next / sp;
  }
}

const atRest = (b) => !b.sunk && b.vx === 0 && b.vy === 0;
const powerSpeed = (power) => MIN_SPEED + power * (MAX_SPEED - MIN_SPEED);

function predict(hole, from, angle, power, t0) {
  const b = { x: from.x, y: from.y, vx: Math.cos(angle) * powerSpeed(power), vy: Math.sin(angle) * powerSpeed(power), sunk: false };
  const dt = 1 / 30;
  let t = 0;
  for (; t < 2.6; t += dt) {
    moveBall(b, hole, t0 + t, dt, null);
    if (b.sunk || (b.vx === 0 && b.vy === 0)) break;
  }
  const [cx, cy] = hole.cup;
  return { sunk: b.sunk, dist: Math.hypot(cx - b.x, cy - b.y), time: t, x: b.x, y: b.y };
}

function gauss(rng) {
  return (rng() + rng() + rng() + rng() - 2) * 1.73;
}

function planShot(s, i) {
  const p = s.players[i], hole = HOLES[s.hole], [cx, cy] = hole.cup, b = p.ball;
  const base = Math.atan2(cy - b.y, cx - b.x);
  const wide = 0.35 + p.skill * 1.05, step = p.skill > 0.6 ? 0.08 : 0.12;
  const powers = p.skill > 0.4 ? [0.22, 0.36, 0.5, 0.64, 0.78, 0.92] : [0.3, 0.5, 0.7, 0.9];
  let best = null;
  for (let a = -wide; a <= wide + 1e-6; a += step) {
    for (const pw of powers) {
      const r = predict(hole, b, base + a, pw, s.ht + pw * CHARGE_TIME + 0.5);
      const score = r.sunk ? -500 + Math.abs(a) * 10 : r.dist + (zoneAt(hole, r.x, r.y) === 'drift' ? 40 : 0);
      if (!best || score < best.score) best = { score, angle: base + a, power: pw };
    }
  }
  if (!best.score || best.score > 0) {
    // Nothing goes in: refine power along the best line a little.
    for (const d of [-0.07, 0.07]) {
      const pw = clamp(best.power + d, 0.12, 1);
      const r = predict(hole, b, best.angle, pw, s.ht + pw * CHARGE_TIME + 0.5);
      const score = r.sunk ? -500 : r.dist;
      if (score < best.score) best = { score, angle: best.angle, power: pw };
    }
  }
  const wobble = 1 - p.skill;
  return {
    angle: best.angle + gauss(s.rng) * (0.012 + wobble * 0.085),
    power: clamp(best.power * (1 + gauss(s.rng) * (0.025 + wobble * 0.13)), 0.08, 1),
  };
}

function scoreHole(p, hole, holeT) {
  const [cx, cy] = hole.cup;
  const dist = p.ball.sunk ? 0 : Math.hypot(cx - p.ball.x, cy - p.ball.y);
  const score = p.ball.sunk ? p.strokes : Math.max(p.strokes, 4) + 2;
  p.cards.push({ score, sunk: p.ball.sunk, strokes: p.strokes });
  p.total += score;
  p.time += p.ball.sunk ? p.sinkT : holeT;
  p.dist += dist;
  if (!p.ball.sunk) p.misses++;
}

function startHole(s, n) {
  s.hole = n;
  s.phase = 'intro';
  s.phaseT = 0;
  s.ht = 0;
  const hole = HOLES[n], count = s.players.length;
  const [tx, ty] = hole.tee, [cx, cy] = hole.cup;
  const aim = Math.atan2(cy - ty, cx - tx);
  s.players.forEach((p, i) => {
    const off = (i - (count - 1) / 2) * 32;
    const x = tx - Math.sin(aim) * off, y = ty + Math.cos(aim) * off;
    p.ball = { x, y, vx: 0, vy: 0, sunk: false, lipped: false };
    p.strokes = 0;
    p.aim = aim;
    p.charging = false;
    p.power = 0;
    p.rising = true;
    p.sinkT = 0;
    p.plan = null;
    p.think = 0.55 + (1 - p.skill) * 0.9 + s.rng() * 0.7;
    p.cx = x - 26; p.cy = y - 18;
  });
  s.events.push({ type: 'putt_hole', hole: n });
}

export default {
  id: 'putt',
  name: 'Punchline Putt',
  host: null,
  blurb: 'Hold for power and sink your ball in the fewest strokes.',
  howTo: [
    'Steer to aim. Hold A to charge, let go to putt!',
    'Three holes, everyone at once. Fewest strokes wins.',
    'Snowmen bounce, rails block, and some things move…',
  ],
  controls: { move: 'Turn your aim', a: 'Hold to charge, release to putt' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const s = {
      t: 0, rng, hole: 0, phase: 'intro', phaseT: 0, ht: 0, bumpT: [-9, -9, -9], events: [], finished: false, ranking: null,
      players: participants.map((p) => ({
        ...p, ball: null, strokes: 0, total: 0, time: 0, dist: 0, misses: 0, cards: [],
        aim: 0, charging: false, power: 0, rising: true, swingT: 0, cheerT: 0, sinkT: 0,
        cx: 0, cy: 0, walking: false, flip: false, soundT: 0, plan: null, think: 0,
      })),
    };
    startHole(s, 0);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.phaseT += dt;
    s.ht += dt;
    const hole = HOLES[s.hole];
    if (s.phase === 'intro' && s.phaseT >= INTRO) { s.phase = 'play'; s.phaseT = 0; }

    s.players.forEach((p, i) => {
      const input = inputs[i], b = p.ball;
      p.swingT = Math.max(0, p.swingT - dt);
      p.cheerT = Math.max(0, p.cheerT - dt);
      p.soundT = Math.max(0, p.soundT - dt);
      if (s.phase === 'play' && !b.sunk) {
        const mag = Math.hypot(input.mx, input.my);
        if (mag > 0.25) {
          const want = Math.atan2(input.my, input.mx), diff = wrap(want - p.aim);
          const rate = (p.charging ? 1.3 : 2.5) * clamp(mag, 0.4, 1);
          p.aim = wrap(p.aim + clamp(diff, -rate * dt, rate * dt));
        }
        if (atRest(b) && input.aHeld) {
          if (!p.charging) { p.charging = true; p.power = 0; p.rising = true; }
          p.power += (p.rising ? 1 : -1) * dt / CHARGE_TIME;
          if (p.power >= 1) { p.power = 1; p.rising = false; }
          if (p.power <= 0) { p.power = 0; p.rising = true; }
        } else if (p.charging) {
          p.charging = false;
          if (p.power > 0.02 && atRest(b)) {
            const speed = powerSpeed(p.power);
            b.vx = Math.cos(p.aim) * speed;
            b.vy = Math.sin(p.aim) * speed;
            p.strokes++;
            p.swingT = 0.32;
            p.plan = null;
            s.events.push({ type: 'putt_hit', x: b.x, y: b.y, power: p.power, team: p.team });
          }
          p.power = 0;
        }
      } else p.charging = false;

      if (!b.sunk && (b.vx || b.vy)) {
        moveBall(b, hole, s.ht, dt, (type, x, y, extra) => {
          if (type === 'putt_bump') {
            s.bumpT[extra] = s.ht;
            s.events.push({ type, x, y });
          } else if (p.soundT === 0) {
            p.soundT = 0.09;
            s.events.push({ type, x, y });
          }
        });
        if (b.sunk) {
          p.sinkT = s.phase === 'play' ? s.phaseT : HOLE_TIME;
          p.cheerT = 1.6;
          s.events.push({ type: p.strokes === 1 ? 'putt_ace' : 'putt_sink', x: b.x, y: b.y, strokes: p.strokes, team: p.team });
        }
      } else if (!b.sunk) {
        // Resting balls still get shoved by moving parts.
        const geo = hole.geo(s.ht);
        for (const w of geo.walls) if (w.kind === 'spinner' || w.vy) hitWall(b, w, null);
        geo.bumpers.forEach((c) => { if (c.vy) hitBumper(b, c, null, 0); });
        for (const w of border) hitWall(b, w, null);
        if (b.vx || b.vy) { b.vx *= 0.6; b.vy *= 0.6; }
      }

      // The golfer strolls after the ball and stands beside it.
      const [cx, cy] = hole.cup;
      let tx, ty;
      if (b.sunk) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.55;
        tx = cx + Math.cos(a) * 48; ty = cy + Math.sin(a) * 30 - 8;
      } else if (p.strokes === 0) {
        // On the crowded tee, wait behind the ball in two staggered columns.
        const back = Math.cos(p.aim) >= 0 ? -1 : 1;
        tx = b.x + back * (34 + (i % 2) * 36);
        ty = b.y + 4;
      } else {
        // Stand beside the ball on the side away from the camera, so the ball stays visible.
        const side = Math.cos(p.aim) >= 0 ? 1 : -1;
        tx = b.x + Math.sin(p.aim) * side * 26 - Math.cos(p.aim) * 8;
        ty = Math.min(b.y - 10, b.y - Math.cos(p.aim) * side * 26 - 6);
      }
      const dx = tx - p.cx, dy = ty - p.cy, d = Math.hypot(dx, dy), move = Math.min(d, 430 * dt);
      p.walking = d > 3;
      if (d > 0.01) {
        p.cx += dx / d * move;
        p.cy += dy / d * move;
        if (Math.abs(dx) > 2) p.flip = dx < 0;
      }
      if (!p.walking && !b.sunk) p.flip = Math.cos(p.aim) < 0;
    });

    const everyoneIn = s.players.every((p) => p.ball.sunk);
    if (s.phase === 'play' && (everyoneIn || s.phaseT >= HOLE_TIME - 1e-8)) {
      s.players.forEach((p) => scoreHole(p, hole, HOLE_TIME));
      s.phase = 'done';
      s.phaseT = 0;
      s.events.push({ type: everyoneIn ? 'putt_allin' : 'putt_timeup' });
    } else if (s.phase === 'done' && s.phaseT >= OUTRO) {
      if (s.hole < HOLES.length - 1) startHole(s, s.hole + 1);
      else s.finished = true;
    }
    if (!s.finished && s.t >= duration - 1e-8) {
      if (s.phase !== 'done') s.players.forEach((p) => scoreHole(p, hole, HOLE_TIME));
      s.finished = true;
    }
    if (s.finished) {
      s.ranking = rankPlayers(s.players, (p) => [-p.total, -p.misses, -p.time, -p.dist], (p) => {
        const over = p.total - PAR * p.cards.length;
        return `${p.total} strokes (${over === 0 ? 'even par' : over > 0 ? '+' + over : over})`;
      });
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], b = p.ball;
    if (s.phase !== 'play' || !atRest(b)) {
      if (!p.charging) p.plan = null;
      return {};
    }
    if (!p.plan) {
      p.think -= dt;
      if (p.think > 0) return {};
      p.plan = planShot(s, i);
      p.think = 0.45 + (1 - p.skill) * 0.9 + s.rng() * 0.7;
    }
    const plan = p.plan, diff = wrap(plan.angle - p.aim);
    if (!p.charging && Math.abs(diff) > 0.012) return { mx: Math.cos(plan.angle), my: Math.sin(plan.angle) };
    if (!p.charging) return { aHeld: true };
    return { aHeld: p.power < plan.power || !p.rising };
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team] || g.teams[0];
      if (e.type === 'putt_hit') {
        g.puff(e.x, e.y, 6 + Math.round(e.power * 8), { colors: ['#ffffff', '#d8f5e5'], size: 2.6, speed: 90 + e.power * 120, life: 0.35, grav: 120 });
        if (e.power > 0.93) g.callout(e.x, e.y - 40, 'FORE!', { dark: '#6b2a1d' }, { size: 24, color: '#ffe7a3', life: 0.9 });
      } else if (e.type === 'putt_wall' || e.type === 'putt_spin') {
        g.puff(e.x, e.y, 5, { colors: ['#ffffff', '#ff6f7a'], size: 2.4, speed: 80, life: 0.3, grav: 60 });
      } else if (e.type === 'putt_bump') {
        g.ring(e.x, e.y, 34, '#ffffff', { from: 8, width: 5, life: 0.3 });
        g.puff(e.x, e.y, 9, { colors: ['#ffffff', '#cfefff'], size: 3.2, speed: 140, life: 0.45 });
        g.callout(e.x, e.y - 30, 'BOING!', { dark: '#2c5c86' }, { size: 20, life: 0.7, rise: 20 });
      } else if (e.type === 'putt_lip') {
        g.callout(e.x, e.y - 34, 'Lipped out!', { dark: '#5c3020' }, { size: 18, life: 0.8 });
      } else if (e.type === 'putt_sink' || e.type === 'putt_ace') {
        const ace = e.type === 'putt_ace';
        g.ring(e.x, e.y, ace ? 90 : 52, team.color, { from: 10, width: 7, life: 0.5 });
        g.puff(e.x, e.y - 6, ace ? 34 : 16, { colors: [team.light, '#ffd780', '#ffffff'], shape: 'star', size: ace ? 6 : 4.5, speed: ace ? 260 : 170, life: 0.8, grav: 140, lift: 90 });
        g.callout(e.x, e.y - 58, SCORE_NAMES[Math.min(5, e.strokes)], { dark: team.dark }, { size: ace ? 36 : 26, color: ace ? '#ffd348' : '#ffffff', life: ace ? 1.8 : 1.2 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, hole = HOLES[s.hole], geo = hole.geo(s.ht);
    drawCourse(g, s);
    drawZones(ctx, hole, s.t);
    drawCup(g, hole, s);
    for (const w of geo.walls) drawWall(ctx, w);
    geo.bumpers.forEach((c, i) => drawSnowman(ctx, c, s.ht - s.bumpT[i], s.t));
    const spinner = geo.walls.find((w) => w.kind === 'spinner');
    if (spinner) drawHub(ctx, spinner, s.ht);

    // Aim guides under the golfers.
    s.players.forEach((p) => {
      if (s.phase !== 'play' || !atRest(p.ball)) return;
      const team = teams[p.team], b = p.ball, reach = 46 + (p.charging ? p.power : 0.35) * 200;
      const ux = Math.cos(p.aim), uy = Math.sin(p.aim);
      ctx.fillStyle = p.charging ? team.light : team.light + 'b0';
      for (let d = 20; d < reach; d += 13) {
        ctx.beginPath();
        ctx.arc(b.x + ux * d, b.y + uy * d, p.charging ? 3.6 : 2.8, 0, TAU);
        ctx.fill();
      }
      const hx = b.x + ux * (reach + 8), hy = b.y + uy * (reach + 8);
      ctx.beginPath();
      ctx.moveTo(hx + ux * 12, hy + uy * 12);
      ctx.lineTo(hx - uy * 9, hy + ux * 9);
      ctx.lineTo(hx + uy * 9, hy - ux * 9);
      ctx.closePath();
      ctx.fillStyle = team.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    });

    const things = [];
    s.players.forEach((p, i) => {
      things.push({ y: p.cy, draw: () => drawGolfer(g, s, p) });
      if (!p.ball.sunk) things.push({ y: p.ball.y + 4, draw: () => drawBall(g, s, p, i) });
    });
    things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());
    g.effects(dt);
    drawHud(g, s);
  },
};

function winterLinks(c, hole) {
  const tint=['#63ffbb','#ff7696','#5de0ff'][hole];
  c.fillStyle=ramp(c,0,720,'#071637','#39598a','#17284c');
  c.fillRect(0,0,1280,720);
  for(let i=0;i<3;i++){
    for(const side of [0,1])for(let j=0;j<7;j++){
      const x=side?1270-44*i:10+44*i, y=j*115+noise(j+side)*70;
      fir(c,x,y,100+noise(i*7+j)*100);
    }
  }
  for(let j=0;j<54;j++){
    fir(c,j*25,115,45+noise(j)*60);
    fir(c,j*25,755,65+noise(j+31)*55);
  }
  for(let i=0;i<640;i++){
    const x=noise(i)*1280,y=noise(i+877)*720;
    if(x<110||x>1170||y<90||y>660)circle(c,x,y,.5+noise(i+71)*1.8,'#edfcffcb');
  }
  box(c,101,85,1078,599,25,'#050d29cc');
  box(c,105,83,1070,590,20,ramp(c,83,590,'#fff2b6','#bd6d31','#6b2930','#ffd978'));
  box(c,108,86,1064,584,18,'#121933');
  box(c,121,100,1038,559,11,ramp(c,99,555,'#ffefae','#b4753d','#edc47c'));
  const grass=[['#094136','#198065','#237f5c','#093537'],['#082f47','#197575','#218c7a','#0e3843'],['#122e4a','#196383','#287f89','#0e364f']][hole];
  c.fillStyle=ramp(c,110,540,...grass);
  c.fillRect(130,110,1020,540);
  c.save();
  c.beginPath();c.rect(130,110,1020,540);c.clip();
  c.fillStyle='#ceffe510';
  for(const angle of [-.71,.71]){
    c.save();c.translate(640,360);c.rotate(angle);
    for(let x=-840;x<840;x+=142)c.fillRect(x,-820,71,1640);
    c.restore();
  }
  for(let i=0;i<22500;i++){
    c.fillStyle=i%2?'#ffffff17':'#08181d30';
    c.fillRect(noise(i)*1020+130,noise(i+511)*540+110,1.2,2);
  }
  glow(c,600,380,440,'#beffac26');
  c.strokeStyle='#deffcc50';c.lineWidth=2;
  for(const r of [15,22]){c.beginPath();c.roundRect(130+r,110+r,1020-2*r,540-2*r,30);c.stroke()}
  for (const x of [194,1086])for(const y of [174,586]){
    c.save();c.translate(x,y);c.lineWidth=4;
    for(let i=0;i<6;i++){
      c.rotate(TAU/6);c.beginPath();c.moveTo(0,0);c.lineTo(30,0);
      c.moveTo(25,-8);c.lineTo(16,0);c.lineTo(25,8);c.stroke();
    }
    c.restore();
  }
  c.restore();
  for(let i=0;i<=40;i++)for(const y of [94,664]){
    const x=120+26*i;
    glow(c,x,y,17,i%3?tint+'77':'#ffb548a0');
    circle(c,x,y,3,i%3?tint:'#ffedc1');
  }
  for(const x of [115,1165])for(let j=0;j<14;j++){
    const y=119+40*j;
    glow(c,x,y,21,tint+'88');circle(c,x,y,4,'#ffedc1');
  }
  for(const x of [53,1227])for(let j=0;j<4;j++){
    const y=148+j*155;
    box(c,x-4,y-6,8,67,3,'#071124');
    glow(c,x,y,79,'#ffad48a6');
    box(c,x-14,y-20,28,43,5,'#121932');
    box(c,x-10,y-15,20,33,4,ramp(c,y-15,33,'#ffb542','#fffacf','#ff9139'));
    cut(c,'#1d2949',x-22,y-17,x,y-39,x+22,y-17);
    cut(c,'#dcf5ff',x-20,y-20,x,y-42,x+16,y-26,x,y-34);
    glow(c,x,y,36,'#ffc3509a');
  }
}

function drawCourse(g,s) {
  backdrop(g.ctx,winterLinks,s.hole);
  if(reducedMotion?.matches)return;
  for(let i=0;i<48;i++){
    const x=(i%2?1178:0)+((i*61+Math.sin(i+s.t)*9+12)%100);
    circle(g.ctx,x,(i*59+s.t*(28+i%9))%720,i%3+1,'#e8fcffe0');
  }
}

function drawZones(ctx, hole, t) {
  for (const z of hole.zones) {
    const w = z.x1 - z.x0, h = z.y1 - z.y0;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(z.x0, z.y0, w, h, 26);
    if (z.kind === 'ice') {
      const grad = ctx.createLinearGradient(z.x0, z.y0, z.x1, z.y1);
      grad.addColorStop(0, '#d9f4ffd8');
      grad.addColorStop(1, '#9fd7f0d8');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#ffffffc0';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.clip();
      ctx.strokeStyle = '#ffffff70';
      ctx.lineWidth = 6;
      const off = (t * 40) % 120;
      for (let x = z.x0 - h + off; x < z.x1; x += 120) {
        ctx.beginPath();
        ctx.moveTo(x, z.y1);
        ctx.lineTo(x + h * 0.7, z.y0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = '#3f7fa0';
      ctx.textAlign = 'center';
      ctx.fillText('SLIPPERY ICE', z.x0 + w / 2, z.y1 - 16);
    } else {
      ctx.clip();
      ctx.fillStyle = '#f4fbff';
      ctx.fill();
      for (let i = 0; i < 14; i++) {
        const x = z.x0 + ((i * 97) % w), y = z.y0 + ((i * 53) % h);
        circle(ctx, x, y, 22 + (i % 3) * 8, i % 2 ? '#ffffff' : '#e3f1fb');
      }
      ctx.restore();
      ctx.font = 'bold 15px sans-serif';
      ctx.fillStyle = '#6d8aa3';
      ctx.textAlign = 'center';
      ctx.fillText('DEEP SNOW', z.x0 + w / 2, z.y0 + 22);
    }
  }
}

function drawCup(g, hole, s) {
  const { ctx } = g, [x, y] = hole.cup, [tx, ty] = hole.tee;
  // Tee mat.
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(Math.atan2(y - ty, x - tx));
  const half = 16 * s.players.length + 14;
  g.box(-30, -half, 60, half * 2, 14, '#3f9a72', '#ffffff60', 2);
  ctx.restore();
  circle(ctx, x, y, CUP_R + 12, '#ffffff22');
  oval(ctx, x, y + 1, CUP_R + 3, CUP_R + 2, '#e9fff4');
  oval(ctx, x, y + 1, CUP_R, CUP_R - 1, '#15211c');
  oval(ctx, x, y - 3, CUP_R - 3, CUP_R - 6, '#0a120f');
  // Flag on a pole leaning out of the cup.
  const wave = Math.sin(s.t * 5) * 4;
  ctx.strokeStyle = '#f5f0e6';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + 4, y);
  ctx.lineTo(x + 4, y - 84);
  ctx.stroke();
  ctx.fillStyle = '#e5484d';
  ctx.strokeStyle = '#8f2227';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 6, y - 84);
  ctx.quadraticCurveTo(x + 30, y - 80 + wave, x + 52, y - 72 + wave);
  ctx.quadraticCurveTo(x + 30, y - 64 - wave, x + 6, y - 58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  g.text(String(s.hole + 1), x + 25, y - 71, { size: 15, color: '#ffffff' });
}

function drawWall(ctx, w) {
  if (w.kind === 'edge') return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = w.r * 2 + 2;
  ctx.strokeStyle = '#00000038';
  ctx.beginPath();
  ctx.moveTo(w.x1 + 3, w.y1 + 6);
  ctx.lineTo(w.x2 + 3, w.y2 + 6);
  ctx.stroke();
  ctx.strokeStyle = '#a2333f';
  ctx.beginPath();
  ctx.moveTo(w.x1, w.y1);
  ctx.lineTo(w.x2, w.y2);
  ctx.stroke();
  ctx.lineWidth = w.r * 2 - 3;
  ctx.strokeStyle = '#fff8f2';
  ctx.stroke();
  ctx.setLineDash([11, 11]);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#e23b48';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff90';
  ctx.beginPath();
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, nx = -(w.y2 - w.y1) / len * 3, ny = (w.x2 - w.x1) / len * 3;
  ctx.moveTo(w.x1 - nx, w.y1 - Math.abs(ny) - 2);
  ctx.lineTo(w.x2 - nx, w.y2 - Math.abs(ny) - 2);
  ctx.stroke();
  ctx.restore();
}

function drawHub(ctx, w, t) {
  circle(ctx, w.cx + 3, w.cy + 6, 27, '#00000040');
  circle(ctx, w.cx, w.cy, 27, '#b52a37');
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = k % 2 ? '#ffffff' : '#e8404d';
    ctx.beginPath();
    ctx.moveTo(w.cx, w.cy);
    ctx.arc(w.cx, w.cy, 24, t * 1.1 + k * TAU / 8, t * 1.1 + (k + 1) * TAU / 8);
    ctx.closePath();
    ctx.fill();
  }
  circle(ctx, w.cx, w.cy, 8, '#ffffff');
  circle(ctx, w.cx - 8, w.cy - 9, 5, '#ffffff90');
}

function drawSnowman(ctx, c, since, t) {
  const pop = since < 0.3 ? 1 + Math.sin(since / 0.3 * Math.PI) * 0.16 : 1;
  const waddle = c.waddle ? Math.sin(t * 7) * 0.08 : 0;
  oval(ctx, c.x + 4, c.y + c.r * 0.55, c.r * 1.05, c.r * 0.45, '#00000035');
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(waddle);
  ctx.scale(pop, 2 - pop);
  const body = ctx.createRadialGradient(-c.r * 0.35, -c.r * 0.4, 3, 0, 0, c.r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(1, '#cfe3f2');
  circle(ctx, 0, 0, c.r, body);
  ctx.strokeStyle = '#9fbcd4';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const by of [-0.1, 0.25, 0.6]) circle(ctx, 0, c.r * by, 3, '#2d3540');
  // Scarf and head, a little above for a three-quarter view.
  g2box(ctx, -c.r * 0.62, -c.r * 0.55, c.r * 1.24, 9, '#e5484d');
  const hr = c.r * 0.64, hy = -c.r * 0.95;
  const head = ctx.createRadialGradient(-hr * 0.35, hy - hr * 0.4, 2, 0, hy, hr);
  head.addColorStop(0, '#ffffff');
  head.addColorStop(1, '#d6e7f4');
  circle(ctx, 0, hy, hr, head);
  ctx.stroke();
  // A velvet band identifies the moving bumper.
  box(ctx,-hr*.78,hy-hr*1.53,hr*1.55,hr,3,'#142139');
  box(ctx,-hr*.78,hy-hr*.98,hr*1.55,6,1,c.waddle?'#ffbc3a':'#cf3347');
  box(ctx,-hr*1.13,hy-hr*.76,hr*2.26,6,3,'#0b1321');
  box(ctx,-hr*.73,hy-hr*1.57,hr*1.4,3,2,'#e8faff');
  circle(ctx, -hr * 0.36, hy - hr * 0.12, 2.6, '#22272e');
  circle(ctx, hr * 0.36, hy - hr * 0.12, 2.6, '#22272e');
  ctx.fillStyle = '#f08a24';
  ctx.beginPath();
  ctx.moveTo(-2, hy + 2);
  ctx.lineTo(hr * 0.95, hy + 6);
  ctx.lineTo(-2, hy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function g2box(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
}

function drawBall(g, s, p) {
  const { ctx } = g, team = g.teams[p.team], b = p.ball;
  oval(ctx, b.x + 3, b.y + 6, 11, 5, '#00000045');
  const grad = ctx.createRadialGradient(b.x - 4, b.y - 5, 1, b.x, b.y, 12);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, team.light);
  grad.addColorStop(1, team.color);
  circle(ctx, b.x, b.y, 11, grad);
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (s.phase === 'play' && p.charging) {
    // Power ring around the ball.
    const col = p.power < 0.5 ? '#7ee081' : p.power < 0.8 ? '#ffd45c' : '#ff6b5c';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#00000055';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 22, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.02, p.power));
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
}

function drawGolfer(g, s, p) {
  const { ctx } = g, team = g.teams[p.team];
  const pose = p.cheerT > 0 || (p.ball.sunk && Math.sin(s.t * 4 + p.index) > 0.6) ? 'cheer' : p.swingT > 0 ? 'throw' :
    p.walking ? (Math.floor(s.t * 9) % 2 ? 'walk1' : 'walk2') : p.charging ? 'throw' : 'idle';
  oval(ctx, p.cx, p.cy + 2, 20, 6, '#00000030');
  g.character(p.cx, p.cy, p.character, p.team, { scale: 0.68, pose, progress: p.swingT ? 1 - p.swingT / 0.32 : 0.13, flip: p.flip, bob: p.walking ? Math.abs(Math.sin(s.t * 18)) * 3 : 0 });
  const name = character(p.character).name;
  const w = Math.max(56, name.length * 9 + 18), top = p.cy - 82;
  if (p.ball.sunk) {
    // The whole party gathers at the cup. Full names would obscure the flag.
    circle(ctx,p.cx,top,12,team.color);
    circle(ctx,p.cx,top,9,team.dark);
    g.text('✓',p.cx,top,{size:15,color:'#ffffff'});
    return;
  }
  g.box(p.cx - w / 2, top - 11, w, 22, 10, team.dark + 'e0', team.light, 1.5);
  g.text(name, p.cx, top, { size: 14, color: '#ffffff' });
}

function drawHud(g, s) {
  const { ctx, teams } = g, hole = HOLES[s.hole];
  g.box(24, 18, 270, 44, 13, '#1d2a22', '#e9c77f', 2);
  g.text('Punchline Putt', 44, 40, { align: 'left', size: 22, color: '#fff1ca' });
  const left = s.phase === 'play' ? HOLE_TIME - s.phaseT : s.phase === 'intro' ? HOLE_TIME : 0;
  clock(g, Math.max(0, left), 640, 40);
  g.box(842, 18, 414, 44, 13, '#1d2a22', '#e9c77f', 2);
  g.text(`Hole ${s.hole + 1} of ${HOLES.length}`, 862, 40, { align: 'left', size: 20, color: '#ffd780' });
  g.text(hole.name, 1000, 40, { align: 'left', size: 18, color: '#fff6e0' });
  g.text(`Par ${PAR}`, 1240, 40, { align: 'right', size: 16, color: '#c9e8d6' });

  const n = s.players.length, gap = 10, w = (1010 - gap * (n - 1)) / n;
  s.players.forEach((p, i) => {
    const x = 135 + i * (w + gap), y = 662, team = teams[p.team];
    g.box(x, y, w, 48, 13, '#10241bf0', team.color, 2.5);

    g.badge(p.character, team, x + 3, y + 3, 42);
    g.text(character(p.character).name, x + 57, y + 16, { maxWidth: w - 146, align: 'left', size: 18, color: team.light });
    const now = p.ball.sunk ? `In with ${p.strokes}` : `Strokes ${p.strokes}`;
    g.text(now, x + 57, y + 36, { align: 'left', size: 14, color: p.ball.sunk ? '#9af3b7' : '#e7f3ec', weight: 'normal' });
    g.text(String(p.total), x + w - 14, y + 24, { align: 'right', size: 28, color: '#ffe095' });
    g.text('total', x + w - 52, y + 31, { align: 'right', size: 12, color: '#b9cfc3', weight: 'normal' });
  });

  if (s.phase === 'intro') {
    const k = Math.min(1, s.phaseT / 0.25), fade = Math.min(1, (INTRO - s.phaseT) / 0.3);
    ctx.globalAlpha = fade;
    g.box(390, 250 - (1 - k) * 30, 500, 132, 26, '#13261ef2', '#e9c77f', 3);
    g.text(`HOLE ${s.hole + 1}`, 640, 292 - (1 - k) * 30, { size: 46, color: '#ffd780', stroke: '#0b1711', strokeWidth: 6 });
    g.text(hole.name, 640, 334 - (1 - k) * 30, { size: 26, color: '#ffffff' });
    g.text(hole.tip, 640, 362 - (1 - k) * 30, { size: 16, color: '#bfe6cf', weight: 'normal' });
    ctx.globalAlpha = 1;
  } else if (s.phase === 'done') {
    const allIn = s.players.every((p) => p.ball.sunk);
    g.box(400, 268, 480, 92, 24, '#13261ef2', '#e9c77f', 3);
    g.text(allIn ? 'Everyone’s in!' : 'Time! Clear the course.', 640, 300, { size: 30, color: '#ffffff' });
    g.text(s.hole < HOLES.length - 1 ? 'Next hole coming up…' : 'Adding up the scorecards…', 640, 336, { size: 18, color: '#ffd780' });
  } else if (s.phase === 'play' && HOLE_TIME - s.phaseT < 5) {
    g.text('Hurry! Unfinished holes cost extra strokes', 640, 86, { size: 18, color: '#ffe7a3', stroke: '#1d2a22', strokeWidth: 5 });
  }
}
