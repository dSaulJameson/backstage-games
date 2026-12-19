import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

const duration = 80;
const ATTEMPTS = 3, LAUNCH_X = 180, PX_M = 18, G = 430, ANGLE = 1.05;
const INTRO = 1.5, EAT = 5.5, AIM = 3.6, FLY_MAX = 7.5, RESULT = 2.8, PERIOD = 1.7;
const GREEN = [0.74, 0.9], RED = 0.95, TOOTS = 3;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
const needleAt = (t) => {
  const f = ((t / PERIOD) % 1 + 1) % 1;
  return f < 0.5 ? f * 2 : 2 - f * 2;
};
const laneY = (i, n) => n === 2 ? [530, 650][i] : n === 3 ? [500, 590, 680][i] : [470, 540, 610, 680][i];
const laneScale = (i, n) => 0.86 + 0.14 * (n === 1 ? 1 : i / (n - 1));
const meters = (x) => Math.max(0, (x - LAUNCH_X) / PX_M);
const TOOT_WORDS = ['PFFT!', 'TOOT!', 'BRAAP!', 'FWOOMP!', 'PBBBT!'];
const LAUNCH_WORDS = ['BEANS AWAY!', 'FULL OF BEANS!', 'GAS-TASTIC!', 'BEAN THERE!', 'KA-TOOT!'];

function rate(n) {
  if (n >= RED) return { mult: 0, label: 'FIZZLE…', color: '#ff9a9a' };
  if (n >= GREEN[1]) return { mult: 0.97, label: 'RISKY!', color: '#ffd348' };
  if (n >= GREEN[0]) return { mult: 1 + (n - GREEN[0]) * 0.5, label: 'PERFECT!', color: '#8af5a8' };
  return { mult: 0.3 + n * 0.9, label: n > 0.5 ? 'GOOD' : 'WEAK', color: '#ffffff' };
}

function resetAttempt(s) {
  s.camX = s.camX || 0;
  for (const p of s.players) {
    Object.assign(p, {
      taps: 0, belly: 0, chew: 0, lock: null, quality: '', fizzled: false, x: LAUNCH_X, h: 0, vx: 0, vh: 0,
      state: 'ground', bounced: false, dist: 0, tootCd: 0, trail: [], trailT: 0, landT: 0,
      toots: TOOTS + (p.bonus ? 1 : 0), tootsUsed: 0,
    });
    p.ai.tapT = 0.2 + s.rng() * 0.3;
    p.ai.pressAt = null;
    p.ai.tootT = 0;
  }
}

function setPhase(s, phase) {
  s.phase = phase;
  s.phaseT = 0;
}

export default {
  id: 'beans',
  name: 'Gas Money',
  host: null,
  blurb: 'Charge a bean-powered blast and fly the farthest.',
  howTo: [
    'Tap A super fast to eat beans and fill your belly.',
    'Press A to stop the needle in the GREEN. Too far and you fizzle!',
    'In the air, tap A for up to three booster toots. Best of three blasts wins.',
  ],
  controls: { a: 'Eat · stop needle · toot' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const s = {
      t: 0, rng, events: [], finished: false, ranking: null, phase: 'intro', phaseT: 0, attempt: 0, camX: 0,
      players: participants.map((p) => ({
        ...p, best: 0, scores: [], bonus: false, ai: { tapT: 0, pressAt: null, tootT: 0 },
      })),
    };
    resetAttempt(s);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.phaseT += dt;
    const n = s.players.length;

    if (s.phase === 'intro' && s.phaseT >= INTRO) setPhase(s, 'eat');
    else if (s.phase === 'eat') {
      s.players.forEach((p, i) => {
        p.chew = Math.max(0, p.chew - dt);
        if (!inputs[i].a) return;
        p.taps++;
        p.belly = 1 - Math.exp(-p.taps / 16);
        p.chew = 0.12;
        if (p.taps % 3 === 1) s.events.push({ type: 'beans_eat', x: LAUNCH_X - s.camX + 34, y: laneY(i, n) - 60, team: p.team });
      });
      if (s.phaseT >= EAT) {
        setPhase(s, 'aim');
        s.events.push({ type: 'beans_aim' });
      }
    } else if (s.phase === 'aim') {
      const needle = needleAt(s.phaseT);
      s.players.forEach((p, i) => {
        if (p.lock !== null || !(inputs[i].a && s.phaseT > 0.15)) return;
        p.lock = needle;
        p.quality = rate(needle).label;
        s.events.push({ type: 'beans_lock', x: 0, y: 0, good: needle >= GREEN[0] && needle < RED });
      });
      const all = s.players.every((p) => p.lock !== null);
      if ((all && s.phaseT > 0.5) || s.phaseT >= AIM) {
        for (const p of s.players) {
          if (p.lock === null) {
            p.lock = needle;
            p.quality = rate(needle).label;
          }
        }
        // Launch everyone together.
        let fizzles = 0;
        s.players.forEach((p, i) => {
          const r = rate(p.lock);
          if (r.mult === 0) {
            p.fizzled = true;
            fizzles++;
            p.vx = 75;
            p.vh = 150;
            s.events.push({ type: 'beans_fizzle', x: LAUNCH_X - s.camX, y: laneY(i, n) - 40, team: p.team });
          } else {
            const v = 307 + 259 * p.belly * r.mult;
            p.vx = v * Math.cos(ANGLE);
            p.vh = v * Math.sin(ANGLE);
            s.events.push({ type: 'beans_blast', x: LAUNCH_X - s.camX - 10, y: laneY(i, n) - 30, team: p.team, perfect: r.label === 'PERFECT!' });
          }
          p.state = 'air';
        });
        if (fizzles < n) s.events.push({ type: 'beans_launch' });
        setPhase(s, 'fly');
      }
    } else if (s.phase === 'fly') {
      s.players.forEach((p, i) => {
        p.tootCd = Math.max(0, p.tootCd - dt);
        if (p.state === 'air') {
          if (inputs[i].a && p.toots > 0 && p.tootCd === 0 && !p.fizzled) {
            const falling = p.vh < 0;
            p.toots--;
            p.tootsUsed++;
            p.tootCd = 0.3;
            p.vh = Math.min(140, p.vh + (falling ? 125 : 55));
            p.vx += falling ? 12 : 6;
            p.trail.push({ x: p.x - 10, h: p.h, t: s.t, big: 1 });
            s.events.push({ type: 'beans_toot', x: p.x - s.camX - 24, y: laneY(i, n) - p.h - 30, team: p.team, perfect: falling, pitch: i });
          }
          p.vh -= G * dt;
          p.x += p.vx * dt;
          p.h += p.vh * dt;
          p.trailT -= dt;
          if (p.trailT <= 0 && !p.fizzled && p.trail.length < 60) {
            p.trailT = 0.05;
            p.trail.push({ x: p.x - 18, h: p.h + 10, t: s.t, big: 0 });
          }
          if (p.h <= 0) {
            p.h = 0;
            if (p.vh < -230 && !p.bounced) {
              p.bounced = true;
              p.vh = -p.vh * 0.28;
              p.vx *= 0.62;
              s.events.push({ type: 'beans_land', x: p.x - s.camX, y: laneY(i, n), team: p.team });
            } else {
              p.state = 'slide';
              p.vh = 0;
              if (!p.bounced) s.events.push({ type: 'beans_land', x: p.x - s.camX, y: laneY(i, n), team: p.team });
            }
          }
        } else if (p.state === 'slide') {
          p.vx = Math.max(0, p.vx - 1000 * dt);
          p.x += p.vx * dt;
          if (p.vx === 0) {
            p.state = 'done';
            p.landT = s.t;
          }
        }
        p.dist = meters(p.x);
      });
      const maxX = Math.max(...s.players.map((p) => p.x));
      s.camX += (clamp(maxX - 1090, 0, 900) - s.camX) * Math.min(1, dt * 3);
      if ((s.players.every((p) => p.state === 'done') && s.phaseT > 1) || s.phaseT >= FLY_MAX) {
        s.players.forEach((p, i) => {
          p.state = 'done';
          p.dist = meters(p.x);
          p.scores.push(Math.round(p.dist * 10) / 10);
          const newBest = p.dist > p.best + 1e-9;
          if (newBest) p.best = Math.round(p.dist * 10) / 10;
          s.events.push({ type: newBest && p.dist > 3 ? 'beans_best' : 'beans_score', x: p.x - s.camX, y: laneY(i, n) - 90, team: p.team, dist: p.dist });
        });
        setPhase(s, 'result');
      }
    } else if (s.phase === 'result') {
      if (s.phaseT >= RESULT) {
        s.attempt++;
        if (s.attempt >= ATTEMPTS) {
          s.finished = true;
          s.ranking = rankPlayers(s.players, (p) => {
            const sorted = [...p.scores].sort((a, b) => b - a);
            return [p.best, sorted[1] || 0];
          }, (p) => `Best blast ${p.best.toFixed(1)} ft`);
          return;
        }
        // A bonus bean for whoever is in last place.
        const low = Math.min(...s.players.map((p) => p.best)), high = Math.max(...s.players.map((p) => p.best));
        for (const p of s.players) p.bonus = high - low > 0.5 && p.best === low;
        resetAttempt(s);
        setPhase(s, 'intro');
      }
    }
    if (s.phase !== 'fly') s.camX += (0 - s.camX) * Math.min(1, dt * (s.phase === 'result' ? 0 : 3));
    if (!s.finished && s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.best, meters(p.x)], (p) => `Best blast ${p.best.toFixed(1)} ft`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.ai;
    if (s.phase === 'eat') {
      m.tapT -= dt;
      if (m.tapT > 0) return {};
      const hz = 3 + p.skill * 5 + (s.rng() - 0.5) * 1.2;
      m.tapT += 1 / hz;
      return { a: true };
    }
    if (s.phase === 'aim') {
      if (p.lock !== null) return {};
      if (m.pressAt === null) {
        const target = 0.82 - (1 - p.skill) * 0.12 + (s.rng() - 0.5) * 0.06;
        const pass = s.rng() < 0.5 ? 0 : 1;
        const noise = (s.rng() + s.rng() - 1) * (0.02 + (1 - p.skill) * 0.16);
        m.pressAt = Math.max(0.25, pass * PERIOD + target * PERIOD / 2 + noise + 0.05 * (1 - p.skill));
      }
      return { a: s.phaseT >= m.pressAt };
    }
    if (s.phase === 'fly' && p.state === 'air' && p.toots > 0 && !p.fizzled) {
      m.tootT -= dt;
      if (m.tootT > 0) return {};
      const smart = s.rng() < p.skill;
      if (smart ? p.vh < -40 && p.tootCd === 0 : s.rng() < dt * 3) {
        m.tootT = smart ? 0.38 + s.rng() * 0.2 : 0.2;
        return { a: true };
      }
      m.tootT = 0.05;
    }
    return {};
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team ?? 0];
      if (e.type === 'beans_eat') {
        g.puff(e.x, e.y, 3, { colors: ['#d9772b', '#a64b1b', '#f2b36b'], size: 3, speed: 90, grav: 300, lift: 80, life: 0.4, stroke: null });
      } else if (e.type === 'beans_blast') {
        g.puff(e.x, e.y, e.perfect ? 30 : 20, { colors: ['#d8f5c4', '#fff3c4', '#c2e8a9', '#ffffff'], size: 9, speed: 170, grav: -20, lift: 10, life: 1.1, stroke: '#9cc48a' });
        g.ring(e.x, e.y, 70, '#b7e39d', { from: 12, width: 9, life: 0.5 });
        g.callout(e.x + 70, e.y - 70, LAUNCH_WORDS[Math.abs(Math.floor(e.x)) % LAUNCH_WORDS.length], team, { size: e.perfect ? 26 : 21 });
      } else if (e.type === 'beans_toot') {
        g.puff(e.x, e.y, 14, { colors: ['#d8f5c4', '#fff3c4', '#ffffff'], size: 8, speed: 110, grav: -30, lift: 0, life: 0.9, stroke: '#9cc48a' });
        g.callout(e.x - 20, e.y + 10, TOOT_WORDS[Math.abs(Math.floor(e.y)) % TOOT_WORDS.length], team, { size: e.perfect ? 24 : 18, life: 0.8 });
      } else if (e.type === 'beans_fizzle') {
        g.puff(e.x, e.y, 6, { colors: ['#e3efd8', '#ffffff'], size: 5, speed: 40, grav: -40, lift: 0, life: 0.9 });
        g.callout(e.x + 40, e.y - 40, 'pfft… fizzle', team, { size: 20 });
      } else if (e.type === 'beans_land') {
        g.puff(e.x, e.y, 14, { colors: ['#ffffff', '#dfe6ff'], size: 4.5, speed: 150, grav: 380, lift: 140, life: 0.6 });
      } else if (e.type === 'beans_best') {
        g.puff(e.x, e.y + 30, 18, { colors: ['#ffd348', '#ffffff', team.light], shape: 'star', stroke: '#9c6a06', size: 5, speed: 170, life: 0.8 });
        g.callout(e.x, e.y - 20, `${e.dist.toFixed(1)} ft · BEST!`, team, { size: 24, life: 2 });
      } else if (e.type === 'beans_score') {
        g.callout(e.x, e.y - 20, `${e.dist.toFixed(1)} ft`, team, { size: 20, life: 1.8 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g, n = s.players.length;
    drawYard(g, s);
    // Best markers and landing flags.
    s.players.forEach((p, i) => {
      const team = g.teams[p.team], y = laneY(i, n);
      if (p.best > 0) {
        const bx = LAUNCH_X + p.best * PX_M - s.camX;
        ctx.fillStyle = team.dark;
        ctx.fillRect(bx - 1.5, y - 44, 3, 44);
        ctx.fillStyle = team.color;
        ctx.beginPath();
        ctx.moveTo(bx + 1.5, y - 44);
        ctx.lineTo(bx + 26, y - 37);
        ctx.lineTo(bx + 1.5, y - 30);
        ctx.fill();
        g.text('BEST', bx + 12, y - 52, { size: 11, color: '#fff', stroke: team.dark, strokeWidth: 3 });
      }
    });
    // Toot clouds.
    for (const p of s.players) {
      const i = s.players.indexOf(p), base = laneY(i, n);
      for (const q of p.trail) {
        const age = s.t - q.t, life = q.big ? 2.2 : 1.4;
        if (age > life) continue;
        const r = (q.big ? 18 : 7) + age * (q.big ? 26 : 16);
        ctx.globalAlpha = (1 - age / life) * 0.85;
        circle(ctx, q.x - s.camX, base - q.h - 30, r + 2, '#b6d9a0');
        circle(ctx, q.x - s.camX, base - q.h - 30, r, q.big ? '#f3fbe9' : '#e4f6d6');
        circle(ctx, q.x - s.camX - r * 0.3, base - q.h - 30 - r * 0.3, r * 0.45, '#ffffff');
      }
      ctx.globalAlpha = 1;
    }
    // Players, back lane first.
    s.players.forEach((p, i) => drawPlayer(g, s, p, i));
    drawPanels(g, s);
    clock(g, duration - s.t);
    g.box(24, 18, 270, 42, 12, '#1b2650', '#ffd780');
    g.text('Gas Money', 42, 39, { align: 'left', size: 21, color: '#fff1d9' });
    g.box(1040, 18, 216, 42, 12, '#1b2650', '#ffd780');
    g.text(`Blast ${Math.min(ATTEMPTS, s.attempt + 1)} of ${ATTEMPTS}`, 1148, 39, { size: 21, color: '#fff1d9' });
    if (s.phase === 'intro') {
      const k = clamp(s.phaseT / 0.25, 0, 1) * clamp((INTRO - s.phaseT) / 0.2, 0, 1);
      ctx.globalAlpha = k;
      g.box(390, 300, 500, 110, 26, '#1b2650ee', '#ffd780', 4);
      g.text(`BLAST ${s.attempt + 1}!`, 640, 338, { size: 46, color: '#ffd780', stroke: '#0e1433', strokeWidth: 7 });
      g.text(s.attempt === ATTEMPTS - 1 ? 'Last chance — eat up!' : 'Get ready to mash A!', 640, 384, { size: 22, color: '#fff1d9' });
      ctx.globalAlpha = 1;
    }
    g.effects(dt);
  },
};

// ---------------------------------------------------------------------------
// Drawing

function drawYard(g, s) {
  const { ctx } = g, n = s.players.length;
  const art = g.image('mg_beans_bg');
  if (art) ctx.drawImage(art, -s.camX * 0.18, 0, g.w * 1.14, g.h);
  else {
    const sky = ctx.createLinearGradient(0, 0, 0, 390);
    sky.addColorStop(0, '#1d4fb8');
    sky.addColorStop(1, '#9aa8f0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, g.w, 390);
    ctx.fillStyle = '#c9d2fb';
    ctx.fillRect(0, 384, g.w, g.h - 384);
    const off = -(s.camX * 0.18) % 160;
    for (let x = off - 160; x < g.w + 160; x += 160) {
      g.box(x - 8, 318, 16, 60, 5, '#8a5530');
      circle(ctx, x, 318, 10, '#ffffff');
    }
    ctx.fillStyle = '#9a6034';
    ctx.fillRect(0, 336, g.w, 9);
    ctx.fillRect(0, 358, g.w, 9);
    for (let x = off; x < g.w + 40; x += 26) circle(ctx, x, 352, 3.5, '#ffd27a');
  }
  // Lanes and measuring lines.
  s.players.forEach((p, i) => {
    const y = laneY(i, n), team = g.teams[p.team];
    ctx.fillStyle = i % 2 ? '#ffffff2a' : '#b8c4f52e';
    ctx.fillRect(0, y - 26, g.w, 34);
    ctx.fillStyle = '#9aa7e655';
    ctx.fillRect(0, y + 6, g.w, 2);
    const px = LAUNCH_X - s.camX;
    oval(ctx, px - 6, y + 2, 44, 10, team.dark);
    oval(ctx, px - 6, y, 40, 8, team.color);
  });
  const top = laneY(0, n) - 34, bottom = 712;
  for (let m = 5; m <= 70; m += 5) {
    const x = LAUNCH_X + m * PX_M - s.camX;
    if (x < 20 || x > g.w + 20) continue;
    const major = m % 10 === 0;
    ctx.fillStyle = major ? '#6f7fc888' : '#6f7fc844';
    ctx.fillRect(x - (major ? 1.5 : 1), top, major ? 3 : 2, bottom - top);
    if (major) {
      g.box(x - 26, top - 30, 52, 24, 9, '#1b2650d8', '#ffd780', 1.5);
      g.text(`${m} ft`, x, top - 18, { size: 15, color: '#fff1d9' });
    }
  }
}

function drawCan(g, x, y, scale) {
  const { ctx } = g;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  oval(ctx, 0, 0, 20, 6, '#2b2f4a55');
  g.box(-17, -40, 34, 40, 5, '#c9ced8', '#7d8594', 2);
  g.box(-17, -32, 34, 22, 3, '#e86a2c');
  g.text('BEANS', 0, -21, { size: 9, color: '#fff1d9' });
  oval(ctx, 0, -40, 17, 5, '#e3e7ee');
  oval(ctx, 0, -40, 13, 3.5, '#b34a1b');
  for (const [a, b] of [[-6, -41], [3, -40], [7, -42], [-1, -39]]) oval(ctx, a, b, 2.6, 1.8, '#e0863f');
  ctx.restore();
}

function drawPlayer(g, s, p, i) {
  const { ctx } = g, n = s.players.length, ch = character(p.character), team = g.teams[p.team];
  const base = laneY(i, n), k = laneScale(i, n), x = p.x - s.camX, y = base - p.h;
  const sc = 1.18 * k / Math.max(0.9, ch.size);
  if (p.state === 'ground' && x > -60) drawCan(g, x + 46 * k, base, k);
  oval(ctx, x, base + 2, 30 * k * clamp(1 - p.h / 400, 0.4, 1), 7 * k, '#2b2f4a40');
  let pose = 'idle', tilt = 0, squash = 0, bob = 0;
  if (s.phase === 'eat' || s.phase === 'aim' || s.phase === 'intro') {
    squash = p.belly * 1.4;
    if (p.chew > 0) { pose = 'throw'; bob = 3; }
    if (s.phase === 'aim' && p.lock === null) bob = Math.sin(s.t * 30) * 1.5;
  } else if (p.state === 'air') {
    pose = p.fizzled ? 'hit' : 'jump';
    tilt = clamp(Math.atan2(-p.vh, p.vx) * 0.55, -0.7, 0.7);
    squash = -0.6;
  } else if (p.state === 'slide') {
    pose = 'hit';
    tilt = 0.5;
  } else if (p.state === 'done') {
    const best = p.best > 0 && Math.abs(p.dist - p.best) < 0.05 && s.phase === 'result';
    pose = p.fizzled ? 'hit' : best || s.t - p.landT > 0.6 ? 'cheer' : 'idle';
    bob = pose === 'cheer' ? Math.abs(Math.sin(s.t * 8 + i)) * 4 : 0;
  }
  g.character(x, y, p.character, p.team, { scale: sc, pose, progress: 1 - p.chew / 0.12, tilt, squash, bob });
  // Lane label at the left, and a tag over the flyer.
  const name = ch.name;
  g.box(8, base - 30, 112, 26, 10, team.dark, team.light, 1.5);
  g.text(name, 64, base - 17, { size: name.length > 8 ? 13 : 15, color: '#fff' });
  if (p.state === 'ground') return;
  const label = p.state === 'air' ? name : `${p.dist.toFixed(1)} ft`;
  const w = 24 + label.length * 9.5, tx = clamp(x, w / 2 + 4, g.w - w / 2 - 4), ty = Math.max(130, y - 104 * k - 8);
  g.box(tx - w / 2, ty - 12, w, 24, 10, p.state === 'air' ? team.dark : '#1b2650', team.light, 2);
  g.text(label, tx, ty, { size: 15, color: p.state === 'air' ? '#fff' : '#ffd348' });
  if (s.phase === 'fly' && p.state === 'air' && !p.fizzled) {
    for (let k2 = 0; k2 < p.toots; k2++) oval(ctx, tx - (p.toots - 1) * 7 + k2 * 14, ty + 19, 5, 3.5, '#e0863f');
  }
}

function dial(g, cx, cy, r, value, locked) {
  const { ctx } = g;
  const zones = [[0, GREEN[0], '#55607e'], [GREEN[0], GREEN[1], '#3ccf6e'], [GREEN[1], RED, '#f2c94c'], [RED, 1, '#e5484d']];
  ctx.lineWidth = r * 0.34;
  for (const [a, b, col] of zones) {
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI + a * Math.PI, Math.PI + b * Math.PI);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0e1433';
  ctx.beginPath();
  ctx.arc(cx, cy, r + r * 0.17, Math.PI, TAU);
  ctx.stroke();
  const a = Math.PI + value * Math.PI;
  ctx.strokeStyle = locked ? '#ffffff' : '#ffd348';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 1.12, cy + Math.sin(a) * r * 1.12);
  ctx.stroke();
  ctx.lineCap = 'butt';
  circle(ctx, cx, cy, 7, '#ffd348');
  circle(ctx, cx, cy, 3.5, '#0e1433');
}

function drawPanels(g, s) {
  const { ctx } = g, n = s.players.length;
  const big = s.phase === 'eat' || s.phase === 'aim' || s.phase === 'intro';
  const gap = 14, w = (1200 - gap * (n - 1)) / n, top = 72;
  s.players.forEach((p, i) => {
    const x = 40 + i * (w + gap), team = g.teams[p.team], name = character(p.character).name;
    if (!big) {
      g.box(x, top, w, 40, 12, '#1b2650d8', team.light, 2);
      circle(ctx, x + 20, top + 20, 9, team.color);
      g.text(name, x + 36, top + 20, { align: 'left', size: 18, color: '#fff' });
      const live = s.phase === 'fly' ? `${p.dist.toFixed(1)} ft` : '';
      g.text(live, x + w - 110, top + 20, { align: 'right', size: 18, color: '#ffd348' });
      g.text(`Best ${p.best.toFixed(1)}`, x + w - 14, top + 20, { align: 'right', size: 16, color: '#d8defc' });
      return;
    }
    g.box(x, top, w, 236, 18, '#1b2650e6', team.light, 3);
    g.box(x + 10, top + 10, w - 20, 34, 11, team.dark);
    g.text(name, x + 22, top + 27, { align: 'left', size: 21, color: '#fff' });
    g.text(`Best ${p.best.toFixed(1)} ft`, x + w - 22, top + 27, { align: 'right', size: 16, color: team.light });
    // Belly meter.
    const bx = x + 18, bw = w - 36, by = top + 58;
    g.text('BELLY', bx, by + 9, { align: 'left', size: 14, color: '#d8defc' });
    g.box(bx + 56, by, bw - 56, 20, 9, '#0e1433', '#ffffff40', 1.5);
    if (p.belly > 0) g.box(bx + 58, by + 2, Math.max(14, (bw - 60) * p.belly), 16, 7, p.belly > 0.8 ? '#ff8c42' : '#e0863f');
    for (let k = 0; k < 6; k++) {
      const filled = p.belly * 6 > k + 0.5;
      oval(ctx, bx + 70 + k * (bw - 80) / 6, by + 10, 5, 3.5, filled ? '#ffe2b8' : '#ffffff18');
    }
    const cy = top + 182, r = Math.min(56, w * 0.2);
    if (s.phase === 'aim' || p.lock !== null) {
      const value = p.lock !== null ? p.lock : needleAt(s.phaseT);
      dial(g, x + w / 2, cy, r, value, p.lock !== null);
      if (p.lock !== null) {
        const q = rate(p.lock);
        g.box(x + w / 2 - 70, cy + 6, 140, 30, 11, '#0e1433', q.color, 2);
        g.text(q.label, x + w / 2, cy + 21, { size: 18, color: q.color });
      } else {
        const blink = Math.sin(s.t * 12) > -0.3;
        g.text('Press A in the GREEN!', x + w / 2, cy + 22, { size: 16, color: blink ? '#8af5a8' : '#d8defc' });
      }
    } else {
      const pulse = 1 + Math.abs(Math.sin(s.t * 14)) * 0.12 * (s.phase === 'eat' ? 1 : 0);
      g.text(s.phase === 'eat' ? 'MASH A!' : 'Get ready…', x + w / 2, cy - 30, { size: 34 * pulse, color: '#ffd348', stroke: '#0e1433', strokeWidth: 6 });
      g.text(`${p.taps} spoonfuls`, x + w / 2, cy + 12, { size: 18, color: '#fff1d9' });
      if (s.phase === 'eat') {
        const left = Math.max(0, EAT - s.phaseT);
        g.box(x + 30, cy + 34, w - 60, 8, 4, '#0e1433');
        g.box(x + 30, cy + 34, (w - 60) * left / EAT, 8, 4, '#8af5a8');
      }
    }
    if (p.bonus) {
      g.box(x + w - 112, top + 210, 100, 22, 9, '#ffd780');
      g.text('+1 bonus bean', x + w - 62, top + 221, { size: 12, color: '#1b2650' });
    }
  });
}
