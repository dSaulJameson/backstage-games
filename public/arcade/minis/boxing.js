import { rankPlayers } from './session.js';
import { backdrop, box, cut, glow, noise, ramp, reducedMotion } from './fairground.js';
import { character, clock, oval, circle } from './graphics.js';

// Glove Riot: a sumo brawl on a snow ring. Floor space is a circle; the screen squashes it into the ring ellipse.
const duration = 62;
const CX = 640, CY = 390, R0 = 290, R_MIN = 180, K = 200 / 290;
const SHRINK_AT = 30, SHRINK_END = 47;
const BODY = 28, LIVES = 3;
const JAB_REACH = 96, HAY_REACH = 112, JAB_CD = 0.3, WIND_DELAY = 0.2, WIND_FULL = 0.85;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const sx = (u) => CX + u;
const sy = (v) => CY + v * K;
const ringR = (t) => t < SHRINK_AT ? R0 : R0 - (R0 - R_MIN) * Math.min(1, (t - SHRINK_AT) / (SHRINK_END - SHRINK_AT));
const SPOTS = [[118, 300], [1162, 300], [130, 560], [1150, 560]];
const BIG_WORDS = ['POW!', 'WHAM!', 'KA-BOOF!', 'BIFF!'];
const FALL_WORDS = ['Into the snowbank!', 'Timber!', 'Brrr!', 'Out of here!', 'Snow-KO!'];

const fighting = (p) => p.state !== 'out' && p.state !== 'fall';
const canAct = (p) => p.state === 'fight' && p.stun <= 0 && p.recover <= 0;

function spawnPoint(s, p) {
  let best = null;
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * TAU + s.rng() * 0.3, r = ringR(s.t) * 0.38;
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    let near = Infinity;
    for (const q of s.players) if (q !== p && fighting(q)) near = Math.min(near, Math.hypot(q.u - u, q.v - v));
    if (!best || near > best.near) best = { u, v, near };
  }
  return best;
}

function hit(s, from, to, kind, power) {
  const du = to.u - from.u, dv = to.v - from.v, d = Math.hypot(du, dv) || 1, nu = du / d, nv = dv / d;
  const x = sx((from.u + to.u) / 2), y = sy((from.v + to.v) / 2) - 46;
  let kb, wob, stun, label = null;
  if (kind === 'jab') { kb = 165; wob = 6; stun = 0.16; }
  else if (kind === 'snow') { kb = 150; wob = 4; stun = 0.12; }
  else { kb = 300 + 330 * power; wob = 12 + 16 * power; stun = 0.42; }
  if (to.blocking && kind !== 'snow') {
    if (kind === 'jab') {
      kb *= 0.2; wob = 1; stun = 0;
      from.stun = 0.16; // Bounced off the guard.
      s.events.push({ type: 'boxing_block', x, y, team: to.team });
    } else {
      kb *= 0.55; wob = 8; stun = 0.7;
      to.blocking = false;
      label = 'GUARD BREAK!';
      s.events.push({ type: 'boxing_break', x, y, team: to.team, label });
    }
  } else {
    s.events.push({ type: kind === 'hay' ? 'boxing_hay' : kind === 'snow' ? 'boxing_splat' : 'boxing_jab', x, y, team: from.team, power });
  }
  if (to.wind > 0 && stun > 0) {
    to.wind = 0;
    to.holdT = 0;
    to.windCancel = true;
    s.events.push({ type: 'boxing_note', x: sx(to.u), y: sy(to.v) - 100, label: 'Interrupted!', team: to.team });
  }
  kb *= 1 + to.wobble / 100;
  to.ku += nu * kb;
  to.kv += nv * kb;
  to.wobble = Math.min(250, to.wobble + wob);
  to.stun = Math.max(to.stun, stun);
  to.flash = 0.18;
  if (stun > 0 || kind === 'snow') { to.lastHit = from.index; to.lastHitT = s.t; }
}

function frontTarget(s, p, reach, cone) {
  let best = null;
  for (const q of s.players) {
    if (q === p || !fighting(q) || q.state === 'drop') continue;
    const du = q.u - p.u, dv = q.v - p.v, d = Math.hypot(du, dv);
    if (d > reach) continue;
    const off = Math.abs(wrap(Math.atan2(dv, du) - p.face));
    if (off <= cone && (!best || d < best.d)) best = { q, d };
  }
  return best?.q || null;
}

function assistFace(s, p, reach) {
  const q = frontTarget(s, p, reach + 30, 1.25);
  if (q) p.face = Math.atan2(q.v - p.v, q.u - p.u);
}

export default {
  id: 'boxing',
  name: 'Glove Riot',
  host: null,
  blurb: 'Knock the others out of the ring with giant mittens.',
  howTo: [
    'Tap A to jab. Keep holding A to wind up a giant haymaker!',
    'Hold B to block jabs, but a haymaker smashes through a block.',
    'Three lives each. Late in the round the ring shrinks!',
  ],
  controls: { move: 'Move', a: 'Jab · hold for haymaker', b: 'Hold to block' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const n = participants.length;
    return {
      t: 0, rng, events: [], finished: false, ranking: null, shrinkCalled: false, balls: [],
      players: participants.map((p, i) => {
        const a = Math.PI + i / n * TAU;
        return {
          ...p, u: Math.cos(a) * 150, v: Math.sin(a) * 150, cu: 0, cv: 0, ku: 0, kv: 0, face: a + Math.PI,
          state: 'fight', stateT: 0, lives: LIVES, wobble: 0, kos: 0, falls: 0, outT: null,
          stun: 0, recover: 0, jabCd: 0, jabT: 0, holdT: 0, wind: 0, windCancel: false, lunge: 0, lungePower: 0, lungeHit: false,
          blocking: false, flash: 0, invuln: 1.2, lastHit: -1, lastHitT: -9, throwCd: 1, moving: false,
          spin: 0, fallU: 0, fallV: 0, bot: { t: 0, target: -1, threat: -1, mu: 0, mv: 0, block: 0, want: 0, react: 0, inRange: false },
        };
      }),
    };
  },

  step(s, inputs, dt) {
    s.t += dt;
    const R = ringR(s.t);
    if (!s.shrinkCalled && s.t >= SHRINK_AT) {
      s.shrinkCalled = true;
      s.events.push({ type: 'boxing_bell', x: CX, y: 150, label: 'The ring is shrinking!' });
    }

    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.stateT += dt;
      p.flash = Math.max(0, p.flash - dt);
      p.invuln = Math.max(0, p.invuln - dt);
      p.jabT = Math.max(0, p.jabT - dt);
      p.jabCd = Math.max(0, p.jabCd - dt);
      p.throwCd = Math.max(0, p.throwCd - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.recover = Math.max(0, p.recover - dt);
      p.wobble = Math.max(0, p.wobble - dt * 1.2);
      if (p.state === 'out') {
        // Knocked-out players heckle from the snowbank with snowballs.
        if (input.a && p.throwCd === 0) {
          const [x, y] = SPOTS[i];
          let target = null, best = -Infinity;
          const mag = Math.hypot(input.mx, input.my);
          for (const q of s.players) {
            if (!fighting(q) || q.state === 'drop') continue;
            const dx = sx(q.u) - x, dy = sy(q.v) - 40 - y, d = Math.hypot(dx, dy);
            const score = mag > 0.3 ? (dx * input.mx + dy * input.my) / (d * mag) : -d / 1000;
            if (score > best) { best = score; target = { dx, dy, d }; }
          }
          if (target) {
            p.throwCd = 1.7;
            p.jabT = 0.25;
            s.balls.push({ x, y: y - 50, vx: target.dx / target.d * 620, vy: target.dy / target.d * 620, from: i, life: 1.6 });
            s.events.push({ type: 'boxing_throw', x, y: y - 50 });
          }
        }
        return;
      }
      if (p.state === 'fall') {
        p.u += p.fallU * dt;
        p.v += p.fallV * dt;
        p.spin += dt * 9;
        if (p.stateT >= 1.3) {
          if (p.lives > 0) {
            const at = spawnPoint(s, p);
            Object.assign(p, { state: 'drop', stateT: 0, u: at.u, v: at.v, ku: 0, kv: 0, cu: 0, cv: 0, wobble: 0, invuln: 1.6, spin: 0 });
            p.face = Math.atan2(-p.v, -p.u);
          } else {
            p.state = 'out';
            p.outT = s.t;
          }
        }
        return;
      }
      if (p.state === 'drop') {
        if (p.stateT >= 0.55) {
          p.state = 'fight';
          s.events.push({ type: 'boxing_land', x: sx(p.u), y: sy(p.v) });
        }
        return;
      }

      // Facing follows the stick.
      const mag = Math.min(1, Math.hypot(input.mx, input.my));
      if (mag > 0.3 && p.stun <= 0) {
        const want = Math.atan2(input.my, input.mx);
        p.face = wrap(p.face + clamp(wrap(want - p.face), -14 * dt, 14 * dt));
      }

      // Block.
      p.blocking = !!input.bHeld && canAct(p) && p.wind === 0 && p.lunge <= 0;

      // Jab on press, haymaker when held.
      if (input.a && canAct(p) && !p.blocking && p.jabCd === 0) {
        assistFace(s, p, JAB_REACH);
        p.jabCd = JAB_CD;
        p.jabT = 0.17;
        p.holdT = 0;
        p.windCancel = false;
        const q = frontTarget(s, p, JAB_REACH, 0.95);
        if (q && q.invuln <= 0) hit(s, p, q, 'jab', 0);
        else s.events.push({ type: 'boxing_whiff', x: sx(p.u), y: sy(p.v) - 40 });
      }
      if (input.aHeld && canAct(p) && !p.blocking && !p.windCancel) {
        p.holdT += dt;
        if (p.holdT > WIND_DELAY) {
          if (p.wind === 0) s.events.push({ type: 'boxing_wind', x: sx(p.u), y: sy(p.v) - 50 });
          p.wind = Math.min(1, p.wind + dt / WIND_FULL);
        }
      } else {
        if (p.wind >= 0.12 && canAct(p)) {
          assistFace(s, p, HAY_REACH);
          p.lunge = 0.16;
          p.lungePower = p.wind;
          p.lungeHit = false;
          p.ku += Math.cos(p.face) * (170 + 80 * p.wind);
          p.kv += Math.sin(p.face) * (170 + 80 * p.wind);
          s.events.push({ type: 'boxing_swing', x: sx(p.u), y: sy(p.v) - 50 });
        }
        p.wind = 0;
        p.holdT = 0;
        if (!input.aHeld) p.windCancel = false;
      }
      if (p.lunge > 0) {
        p.lunge -= dt;
        if (!p.lungeHit) {
          const q = frontTarget(s, p, HAY_REACH, 1.0);
          if (q && q.invuln <= 0) {
            p.lungeHit = true;
            hit(s, p, q, 'hay', p.lungePower);
          }
        }
        if (p.lunge <= 0) p.recover = p.lungeHit ? 0.3 : 0.55;
      }

      // Movement: controlled velocity plus sliding knockback.
      const speed = 215 * (p.blocking ? 0.35 : p.wind > 0 ? 0.45 : p.recover > 0 ? 0.4 : 1);
      const ctrl = p.stun > 0 ? 0 : 1;
      const wu = input.mx * speed * ctrl, wv = input.my * speed * ctrl;
      const blend = Math.min(1, dt * 9);
      p.cu += (wu - p.cu) * blend;
      p.cv += (wv - p.cv) * blend;
      const grip = p.blocking ? 6 : 2.8;
      const decay = Math.exp(-grip * dt);
      p.ku *= decay;
      p.kv *= decay;
      p.u += (p.cu + p.ku) * dt;
      p.v += (p.cv + p.kv) * dt;
      p.moving = Math.hypot(p.cu, p.cv) > 40;
    });

    // Bodies shove each other.
    const live = s.players.filter((p) => p.state === 'fight');
    for (let a = 0; a < live.length; a++) {
      for (let b = a + 1; b < live.length; b++) {
        const p = live[a], q = live[b], du = q.u - p.u, dv = q.v - p.v, d = Math.hypot(du, dv);
        if (d >= BODY * 2 || d === 0) continue;
        const push = (BODY * 2 - d) / 2, nu = du / d, nv = dv / d;
        p.u -= nu * push; p.v -= nv * push;
        q.u += nu * push; q.v += nv * push;
      }
    }

    // Heckle snowballs.
    for (const b of s.balls) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const q of s.players) {
        if (q.state !== 'fight' || q.invuln > 0 || b.life <= 0) continue;
        if (Math.hypot(sx(q.u) - b.x, sy(q.v) - 40 - b.y) < 30) {
          b.life = 0;
          hit(s, { u: q.u - b.vx, v: q.v - b.vy / K, team: s.players[b.from].team, index: b.from }, q, 'snow', 0);
        }
      }
    }
    s.balls = s.balls.filter((b) => b.life > 0 && b.x > -40 && b.x < 1320 && b.y > -40 && b.y < 760);

    // Ring-outs.
    for (const p of s.players) {
      if (p.state !== 'fight' || Math.hypot(p.u, p.v) <= R + 4) continue;
      const d = Math.hypot(p.u, p.v);
      p.state = 'fall';
      p.stateT = 0;
      p.lives--;
      p.falls++;
      p.wind = 0;
      p.lunge = 0;
      p.blocking = false;
      const out = Math.max(160, Math.hypot(p.ku + p.cu, p.kv + p.cv) * 0.6);
      p.fallU = p.u / d * out;
      p.fallV = p.v / d * out;
      const by = p.lastHit >= 0 && s.t - p.lastHitT < 3.5 && p.lastHit !== p.index ? s.players[p.lastHit] : null;
      if (by) by.kos++;
      s.events.push({
        type: 'boxing_ko', x: sx(p.u), y: sy(p.v) - 60, team: p.team, by: by ? by.index : -1, lives: p.lives,
        word: FALL_WORDS[(p.falls + p.index) % FALL_WORDS.length],
      });
    }

    const standing = s.players.filter((p) => p.state !== 'out' && (p.lives > 0 || p.state !== 'fall'));
    if (standing.length <= 1 || s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => {
        const alive = p.state !== 'out' && (p.lives > 0 || p.state !== 'fall');
        return [alive ? 1 : 0, alive ? p.lives : p.outT ?? s.t, p.kos, alive ? -p.wobble : 0];
      }, (p) => {
        const alive = p.state !== 'out' && (p.lives > 0 || p.state !== 'fall');
        const kos = `${p.kos} KO${p.kos === 1 ? '' : 's'}`;
        return alive ? `${p.lives} ${p.lives === 1 ? 'life' : 'lives'} left · ${kos}` : `Out at ${Math.floor(p.outT ?? s.t)}s · ${kos}`;
      });
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.bot, R = ringR(s.t);
    if (p.state === 'out') {
      m.t -= dt;
      if (m.t > 0 || p.throwCd > 0) return {};
      m.t = 1.2 + s.rng() * 2.2 - p.skill * 0.6;
      // Hecklers aim at whoever has the most lives left.
      const fighters = s.players.filter((q) => q.state === 'fight');
      if (!fighters.length) return {};
      const top = fighters.reduce((a, b) => (b.lives > a.lives ? b : a));
      const [x, y] = SPOTS[i];
      const dx = sx(top.u) - x, dy = sy(top.v) - 40 - y, d = Math.hypot(dx, dy) || 1;
      return { a: true, mx: dx / d, my: dy / d };
    }
    if (p.state !== 'fight') return {};
    const skill = p.skill, me = Math.hypot(p.u, p.v) || 1;
    m.t -= dt;
    m.block = Math.max(0, m.block - dt);
    m.react = Math.max(0, (m.react || 0) - dt);

    if (m.t <= 0) {
      m.t = 0.12 + (1 - skill) * 0.3 + s.rng() * 0.12;
      let best = null;
      for (const q of s.players) {
        if (q === p || q.state !== 'fight') continue;
        const d = Math.hypot(q.u - p.u, q.v - p.v), edge = Math.hypot(q.u, q.v) / R;
        const score = d - skill * (edge * 140 + q.wobble * 0.8) + (q.index === m.target ? -40 : 0) + s.rng() * 80 * (1 - skill);
        if (!best || score < best.score) best = { q, score };
      }
      m.target = best ? best.q.index : -1;
      m.threat = -1;
      for (const q of s.players) {
        if (q === p || q.state !== 'fight') continue;
        const d = Math.hypot(q.u - p.u, q.v - p.v);
        const aimed = Math.abs(wrap(Math.atan2(p.v - q.v, p.u - q.u) - q.face)) < 0.9;
        if (!aimed || d > 170) continue;
        if (q.wind > 0.15 && s.rng() < 0.25 + skill * 0.7) m.threat = q.index;
        else if (d < JAB_REACH + 15 && s.rng() < skill * 0.3) m.block = 0.2 + s.rng() * 0.3;
      }
      const q = s.players[m.target];
      if (q && m.want === 0 && p.wind === 0) {
        const edge = Math.hypot(q.u, q.v) / R;
        const chance = 0.04 + skill * 0.12 + (edge > 0.6 ? skill * 0.3 : 0) + (q.recover > 0 || q.stun > 0.2 ? 0.25 : 0);
        if (s.rng() < chance) m.want = 0.45 + s.rng() * 0.55;
      }
    }

    let mu = 0, mv = 0, a = false, aHeld = false;
    const threat = s.players[m.threat];
    const q = threat && threat.state === 'fight' && threat.wind > 0 ? threat : s.players[m.target];
    if (q && q.state === 'fight') {
      const du = q.u - p.u, dv = q.v - p.v, d = Math.hypot(du, dv) || 1;
      const facing = Math.abs(wrap(Math.atan2(dv, du) - p.face)) < 0.7;
      mu = du; mv = dv;
      if (q === threat) {
        // A haymaker is coming: jab to interrupt it if close, otherwise sidestep.
        m.want = 0;
        if (d < JAB_REACH - 4) {
          if (facing && p.jabCd === 0) a = true;
        } else { mu = -dv - du * 0.4; mv = du - dv * 0.4; }
      } else {
        if (d > 120 && skill > 0.4) {
          // Circle round to the middle side of the target, so hits push them outward.
          const qr = Math.hypot(q.u, q.v) || 1;
          mu = q.u - q.u / qr * 80 - p.u;
          mv = q.v - q.v / qr * 80 - p.v;
        }
        if (skill < 0.4) {
          const wob = Math.sin(s.t * 1.7 + i * 2) * 0.8;
          mu += -dv / d * 60 * wob; mv += du / d * 60 * wob;
        }
        if (m.want > 0) {
          aHeld = true;
          if (p.wind >= m.want && d < HAY_REACH + 10 && facing) { aHeld = false; m.want = 0; }
          if (p.wind >= 1 && d > 220) { aHeld = false; m.want = 0; }
        } else if (d < JAB_REACH - 6 && facing && p.jabCd === 0) {
          if (!m.inRange) { m.inRange = true; m.react = 0.06 + (1 - skill) * 0.4 + s.rng() * 0.15; }
          if (m.react === 0 && s.rng() < 0.1 + skill * 0.25) a = true;
        } else if (d >= JAB_REACH) m.inRange = false;
      }
      // Near the edge with the opponent on the inside: slide round them rather than into them.
      const edge = me / R;
      if (edge > 0.6) {
        const tu = -p.v / me, tv = p.u / me, side = (tu * du + tv * dv) > 0 ? -1 : 1;
        const k = clamp((edge - 0.6) / 0.3, 0, 1) * (0.3 + skill * 0.7);
        const len = Math.hypot(mu, mv) || 1;
        mu = mu / len * (1 - k) + (tu * side * 0.7 - p.u / me * 0.7) * k;
        mv = mv / len * (1 - k) + (tv * side * 0.7 - p.v / me * 0.7) * k;
      }
    } else {
      mu = -p.u; mv = -p.v;
    }
    // Give other fighters a little room, so it is not one big pile.
    for (const o of s.players) {
      if (o === p || o === q || o.state !== 'fight') continue;
      const ou = p.u - o.u, ov = p.v - o.v, od = Math.hypot(ou, ov) || 1;
      if (od < 110) { const len = Math.hypot(mu, mv) || 1; mu += ou / od * len * (110 - od) / 110; mv += ov / od * len * (110 - od) / 110; }
    }
    const len = Math.hypot(mu, mv);
    const scale = len > 1e-6 ? 1 / len : 0;
    m.mu += (mu * scale - m.mu) * Math.min(1, dt * (4 + skill * 6));
    m.mv += (mv * scale - m.mv) * Math.min(1, dt * (4 + skill * 6));
    return { mx: m.mu, my: m.mv, a, aHeld: aHeld || a, bHeld: m.block > 0 && !aHeld && !a };
  },
  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team] || g.teams[0];
      if (e.type === 'boxing_jab') {
        g.puff(e.x, e.y, 8, { colors: ['#ffffff', team.light], size: 3.2, speed: 140, life: 0.35 });
        g.ring(e.x, e.y, 26, '#ffffff', { from: 6, width: 4, life: 0.2 });
      } else if (e.type === 'boxing_hay') {
        g.puff(e.x, e.y, 22, { colors: ['#ffffff', '#ffd780', team.light], shape: 'star', size: 5, speed: 260, life: 0.6 });
        g.ring(e.x, e.y, 70, '#ffd780', { from: 10, width: 8, life: 0.35 });
        g.callout(e.x, e.y - 30, BIG_WORDS[Math.floor(e.x + e.y) % BIG_WORDS.length], { dark: '#7a2410' }, { size: 26 + e.power * 14, color: '#ffd348', life: 0.9 });
      } else if (e.type === 'boxing_block') {
        g.ring(e.x, e.y, 34, team.light, { from: 20, width: 5, life: 0.25 });
        g.callout(e.x, e.y - 24, 'BLOCKED!', { dark: '#1e3f6e' }, { size: 18, life: 0.6, rise: 16 });
      } else if (e.type === 'boxing_break') {
        g.puff(e.x, e.y, 14, { colors: ['#ffffff', '#ffb2c4'], size: 4, speed: 200, life: 0.5 });
        g.callout(e.x, e.y - 30, e.label, { dark: '#7a1f33' }, { size: 24, color: '#ffd0d8', life: 1 });
      } else if (e.type === 'boxing_splat') {
        g.puff(e.x, e.y, 10, { colors: ['#ffffff', '#dff2ff'], size: 3.5, speed: 120, life: 0.4 });
      } else if (e.type === 'boxing_ko') {
        g.puff(e.x, e.y + 40, 26, { colors: ['#ffffff', '#e3f3ff'], size: 5, speed: 220, life: 0.8, lift: 80 });
        g.callout(e.x, e.y - 20, e.word, { dark: team.dark }, { size: 24, life: 1.4 });
      } else if (e.type === 'boxing_bell') {
        g.callout(e.x, e.y, e.label, { dark: '#7a2410' }, { size: 34, color: '#ffd348', life: 2.2, rise: 10 });
      } else if (e.type === 'boxing_note') {
        g.callout(e.x, e.y, e.label, { dark: team.dark }, { size: 17, life: 0.8, rise: 14 });
      } else if (e.type === 'boxing_land') {
        g.puff(e.x, e.y, 14, { colors: ['#ffffff', '#d8ecff'], size: 4, speed: 150, life: 0.45, lift: 10 });
        g.ring(e.x, e.y, 46, '#ffffff', { from: 12, width: 5, life: 0.3 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g, R = ringR(s.t);
    drawArena(g,s.t);
    if (R < R0 - 0.5) {
      // Slush outside the shrinking ring.
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(CX, CY, R0 + 2, (R0 + 2) * K, 0, 0, TAU);
      ctx.ellipse(CX, CY, R, R * K, 0, 0, TAU);
      ctx.fillStyle = '#3f5f9a8c';
      ctx.fill('evenodd');
      ctx.restore();
      drawRope(ctx, R, s.t);
    }
    // Shadows and team rings on the floor.
    for (const p of s.players) {
      if (p.state === 'out') continue;
      const team = g.teams[p.team], x = sx(p.u), y = sy(p.v);
      const lift = p.state === 'drop' ? 1 - p.stateT / 0.55 : 0, shrink = p.state === 'fall' ? Math.max(0, 1 - p.stateT) : 1;
      oval(ctx, x, y, 30 * (1 - lift * 0.5) * shrink, 11 * (1 - lift * 0.5) * shrink, '#0a12304d');
      if (p.state === 'fight') {
        ctx.strokeStyle = team.color;
        ctx.lineWidth = 4;
        ctx.globalAlpha = p.invuln > 0 ? 0.4 + 0.4 * Math.sin(s.t * 30) : 0.9;
        ctx.beginPath();
        ctx.ellipse(x, y, 30, 11, 0, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        // Facing pointer.
        const fx = Math.cos(p.face), fy = Math.sin(p.face) * K;
        ctx.fillStyle = team.color;
        ctx.beginPath();
        ctx.moveTo(x + fx * 44, y + fy * 44);
        ctx.lineTo(x + fx * 32 - fy * 8, y + fy * 32 + fx * 8 * K);
        ctx.lineTo(x + fx * 32 + fy * 8, y + fy * 32 - fx * 8 * K);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Spectators who are out.
    s.players.forEach((p, i) => {
      if (p.state !== 'out') return;
      const [x, y] = SPOTS[i];
      oval(ctx, x, y, 24, 8, '#0a123055');
      g.character(x, y, p.character, p.team, { scale: 0.85, pose: p.jabT > 0 ? 'throw' : 'idle', flip: x > CX });
      nameTag(g, p, x, y - 84, 'heckling!');
    });
    const order = s.players.filter((p) => p.state !== 'out').sort((a, b) => a.v - b.v);
    const labels=[];
    for (const p of order) drawFighter(g, s, p, labels);
    // Keep close fighters identifiable even when they share a horizontal lane.
    for(const label of labels)nameTag(g,label.p,label.x,label.y,null);
    for (const b of s.balls) {
      circle(ctx, b.x, b.y, 9, '#ffffff');
      circle(ctx, b.x - 3, b.y - 3, 3, '#e8f6ff');
    }
    g.effects(dt);
    drawHud(g, s);
  },
};

function arenaDeck(c) {
  // Two banks of spectators behind the apron. Their edge light mirrors
  // the warm and cool sides of the televised bout.
  c.fillStyle=ramp(c,0,720,'#030417','#1d1438','#080a22','#06071a');
  c.fillRect(0,0,1280,720);
  for(const side of [-1,1]){
    c.save();c.translate(CX,0);c.scale(side,1);
    const color=side<0?'#32c3ff':'#ff4a6e';
    glow(c,463,218,450,color+'55');
    for(let row=0;row<9;row++){
      const y=115+row*49;
      c.fillStyle='#080c2297';c.fillRect(0,y+9,640,19);
      c.fillStyle=color+'78';c.fillRect(0,y+22,640,2);
      for(let i=0;i<21;i++){
        const n=i+row*21+side*87;
        const x=i*32+(row%2?14:0);
        const h=y-noise(n)*27;
        const shirt=noise(n+417)>.74?color+'54':'#0d0d28';
        box(c,x-15,h+11,30,y+13-h,10,shirt);
        circle(c,x,h+2,10,color+'5a');circle(c,x+2,h+4,10,'#101029');
        if(noise(n+139)>.63){
          cut(c,'#0b0b26',x-10,h+21,x-19,h-12,x-15,h-14,x-5,h+11);
          circle(c,x-17,h-13,4,'#0c0a24');
        }
        if(noise(n+17)>.89){
          glow(c,x+10,h+15,16,color+'b0');
          box(c,x+9,h+13,4,6,1,'#ffffed');
        }
      }
    }
    c.fillStyle=ramp(c,532,133,'#343261','#161632','#080818');
    c.fillRect(0,532,640,132);
    for(let j=0;j<3;j++){
      box(c,7,535+j*20,630,4,1,color+'a6');
    }
    for(let i=0;i<10;i++){
      const x=i*69;
      cut(c,'#090c21',x,578,x+2,578,x*1.6,699,x*1.6-5,699);
    }
    glow(c,366,586,198,color+'45');
    // Truss-mounted lights and reflected streaks across the apron.
    c.translate(412,62);
    c.rotate(-.17);
    cut(c,ramp(c,0,400,color+'52',color+'00'),-120,5,120,5,-30,402,-532,402);
    box(c,-132,-27,264,75,10,'#070918');
    box(c,-127,-22,254,65,8,color+'70');
    for(let i=-3;i<=3;i++)for(const y of [-7,24]){
      const x=i*36;
      circle(c,x,y,15,'#0b102c');
      glow(c,x,y,52,color+'a0');
      circle(c,x,y,11,'#fffaf3');
    }
    c.restore();
  }
  for(let i=0;i<90;i++){
    const a=TAU*i/90,x=CX+Math.cos(a)*317,y=CY+Math.sin(a)*219;
    box(c,x-10,y+26,20,29,2,'#151329');
    box(c,x-4,y+28,4,25,1,i%5?'#36365c':'#ffca78');
  }
  for(const [dy,r,color] of [[23,36,'#080b1e'],[14,35,'#4c63bf'],[12,33,'#161337'],[4,30,'#e7c270'],[0,28,'#153052']]){
    oval(c,CX,CY+dy,R0+r,(R0+r)*K,color);
  }
  c.save();c.translate(CX,CY);c.scale(1,K);
  for(let i=0;i<72;i++){
    const a=TAU*i/72,x=Math.cos(a)*(R0+16),y=Math.sin(a)*(R0+16);
    const color=i%6<3?'#ffd486':'#7be3ff';
    glow(c,x,y,18,color+'ac');circle(c,x,y,5,'#fffaee');
  }
  const floor=c.createRadialGradient(0,-28,55,0,0,R0);
  floor.addColorStop(0,'#b8e4f3');
  floor.addColorStop(.61,'#74afd8');
  floor.addColorStop(1,'#385793');
  circle(c,0,0,R0,floor);
  c.clip();
  for(let j=0;j<24;j++){
    c.rotate(TAU/24);
    cut(c,'#c3f2ff20',0,0,300,0,300,40);
  }
  for(let i=0;i<1800;i++){
    const x=noise(i)*590-295,y=noise(i+419)*590-295;
    cut(c,'#ffffff21',x,y,x+8,y+13,x+2,y+5);
  }
  glow(c,255,50,300,'#ff6c9a66');glow(c,-255,-50,293,'#00f7ff66');
  for(const r of [148,155,R0-29,R0-23]){
    c.beginPath();c.arc(0,0,r,0,TAU);
    c.lineWidth=r===155?5:2;c.strokeStyle='#e4fbff83';c.stroke();
  }
  c.rotate(-.13);
  circle(c,0,0,144,'#2d46813d');
  c.font='italic 51px Anton, sans-serif';c.textAlign='center';
  c.fillStyle='#172e6685';c.fillText('GLOVE RIOT',0,21);
  c.font='26px sans-serif';
  for(const sign of [-1,1])c.fillText('★  ★  ★',0,sign*70+8);
  c.restore();
  drawRope(c,R0,0);
}

function drawArena(g,t){
  const c=g.ctx;
  backdrop(c,arenaDeck);
  if(reducedMotion?.matches)return;
  // Photographers in the stands and chase bulbs at the outside edge.
  for(let i=0;i<8;i++){
    const phase=t*.6+i/8, n=Math.floor(phase)*13+i;
    const x=28+noise(n)*261+(i%2?957:0),y=130+noise(n+39)*337;
    const flash=Math.max(0,1-(phase%1)*9);
    if(flash>0){
      c.save();c.globalAlpha=flash;
      glow(c,x,y,55,'#bcf5ff');
      cut(c,'#ffffff',x-31,y,x-3,y-3,x,y-22,x+3,y-3,x+31,y,x+3,y+3,x,y+22,x-3,y+3);
      c.restore();
    }
  }
  for(let j=0;j<6;j++){
    const a=TAU*(Math.floor(t*21)/72+j/6);
    const x=CX+Math.cos(a)*(R0+16),y=CY+Math.sin(a)*(R0+16)*K;
    glow(c,x,y,31,'#fff5b3be');
  }
}

function drawRope(ctx, R, t) {
  ctx.save();
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(CX, CY, R, R * K, 0, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([16, 16]);
  ctx.lineDashOffset = -t * 30;
  ctx.strokeStyle = '#e23b48';
  ctx.stroke();
  ctx.restore();
}

function nameTag(g, p, x, y, extra) {
  const team = g.teams[p.team], name = character(p.character).name;
  const w = Math.max(64, name.length * 9.5 + 20);
  g.box(x - w / 2, y - 12, w, 24, 11, team.dark + 'e6', team.light, 1.5);
  g.text(name, x, y, { size: 15, color: '#ffffff' });
  if (extra) g.text(extra, x, y + 22, { size: 13, color: team.light, stroke: '#0e1a3a', strokeWidth: 4 });
}

function drawMitten(g, x, y, angle, scale, team, glow = 0) {
  const { ctx } = g, art = g.image('mg_boxing_mitten');
  const left = Math.cos(angle) < 0, screen = Math.atan2(Math.sin(angle) * K, Math.cos(angle));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(left ? -1 : 1, 1);
  ctx.rotate(clamp(wrap(left ? Math.PI - screen : screen), -0.9, 0.9));
  if (glow > 0) {
    ctx.globalAlpha = 0.35 + glow * 0.4;
    circle(ctx, 2, 0, 14 * scale + glow * 10, '#ffd780');
    ctx.globalAlpha = 1;
  }
  const w = 38 * scale, h = 30 * scale;
  if (art) ctx.drawImage(art, -w / 2, -h / 2, w, h);
  else {
    g.box(-w / 2, -h * 0.32, w * 0.3, h * 0.64, 6 * scale, '#f4e6c8', '#c9b48c', 1.5);
    const leather=ramp(ctx,-h/2,h,'#ffb48b','#ff4b39','#ca2132','#71132e');
    g.box(-w * 0.24, -h / 2, w * 0.72, h * 0.95, 16 * scale, leather, '#67122b', 2);
    circle(ctx, w*.05, h*.3, h*.21, '#7a182b');
    circle(ctx, w*.05, h*.27, h*.18, '#ec3242');
    oval(ctx, w*.13, -h*.27, w*.12, h*.055, '#ffcfac');
  }
  // Team wristband on the cuff.
  ctx.fillStyle = team.color;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(-w * 0.27, -h * 0.3, w * 0.07, h * 0.6);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawFighter(g, s, p, labels) {
  const { ctx } = g, team = g.teams[p.team];
  let x = sx(p.u), y = sy(p.v), alpha = 1, scale = 1.2, tilt = 0;
  if (p.state === 'drop') y -= 340 * (1 - p.stateT / 0.55) ** 2;
  if (p.state === 'fall') {
    const k = Math.min(1, p.stateT / 1.0);
    y += k * k * 70;
    scale = 1.2 - k * 0.55;
    alpha = 1 - k;
    tilt = p.spin;
  }
  const fx = Math.cos(p.face), fy = Math.sin(p.face) * K, flip = fx < 0;
  const wob = p.wobble > 60 ? Math.sin(s.t * 10) * Math.min(0.12, p.wobble / 900) : 0;
  const pose = p.state === 'fall' || p.stun > 0.05 ? 'hit' : p.blocking ? 'block' : p.jabT > 0 || p.lunge > 0 || p.wind > 0 ? 'punch' : p.moving ? 'run' : 'idle';
  ctx.globalAlpha = alpha;
  if (p.flash > 0) {
    ctx.globalAlpha = alpha * 0.5;
    circle(ctx, x, y - 42, 46, '#ffffff');
    ctx.globalAlpha = alpha;
  }
  const behind = fy < -0.3;
  const progress = p.wind > 0 ? .11 : 1 - Math.max(p.jabT / .17, p.lunge / .16);
  const hand = y - 57 * scale;
  // Only project the power glove during a strike. An extra pair drawn
  // constantly on top of the painted hands used to float outside the guard.
  const power = () => {
    if (p.state !== 'fight' || pose === 'hit') return;
    if (p.blocking) {
      ctx.save();
      ctx.translate(x,hand+fy*22);
      ctx.scale(flip?-1:1,1);
      ctx.strokeStyle = team.light;
      ctx.fillStyle=team.color+'65';
      ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(3,4,34,-1.08,1.08);ctx.fill();ctx.stroke();
      ctx.restore();
      return;
    }
    if(p.wind>0){
      glow(ctx,x-fx*25,hand+4,16+p.wind*25,'#ffb932ca');
      return;
    }
    if (pose!=='punch'||progress>.76) return;
    const thrust=Math.sin(Math.max(0,progress)*Math.PI/.76);
    const reach=21+(p.lunge>0?48:32)*thrust;
    const dx=fx*reach,dy=fy*reach;
    ctx.save();
    ctx.lineCap='round';
    ctx.lineWidth=10;ctx.strokeStyle=team.light+'99';
    ctx.beginPath();ctx.moveTo(x+dx*.42,hand+dy*.42);ctx.lineTo(x+dx,hand+dy);ctx.stroke();
    drawMitten(g,x+dx,hand+dy,p.face,.58+thrust*(p.lunge>0?.84:.49),team,p.lunge>0?p.lungePower:0);
    ctx.restore();
  };
  if (behind) power();
  g.character(x, y, p.character, p.team, { scale, pose, flip, progress, tilt: tilt + wob });
  if (!behind) power();
  ctx.globalAlpha = 1;
  if (p.state === 'fight' || p.state === 'drop') {
    let tagY = y - 128;
    const half = Math.max(32,character(p.character).name.length * 4.75+10);
    while(labels.some(l=>Math.abs(l.x-x)<half+l.half&&Math.abs(l.y-tagY)<25))tagY-=26;
    labels.push({p,x,y:tagY,half});
    if (p.wobble > 70) {
      for (let k = 0; k < 3; k++) {
        const a = s.t * 4 + k * TAU / 3;
        g.text('★', x + Math.cos(a) * 28, y - 108 + Math.sin(a) * 7, { size: 16, color: '#ffd348', stroke: '#6b4a00', strokeWidth: 3 });
      }
    }
  }
}

function drawHud(g, s) {
  const { teams } = g;
  g.box(24, 18, 250, 44, 13, '#1a2148', '#f0c987', 2);
  g.text('Glove Riot', 44, 40, { align: 'left', size: 23, color: '#fff1ca' });
  clock(g, Math.max(0, duration - s.t), 640, 40);
  if (s.t < SHRINK_AT && s.t > SHRINK_AT - 5) {
    g.text(`Ring shrinks in ${Math.ceil(SHRINK_AT - s.t)}`, 640, 88, { size: 20, color: '#ffd348', stroke: '#1a2148', strokeWidth: 5 });
  }
  const n = s.players.length, gap = 10, w = Math.min(250, (1010 - gap * (n - 1)) / n);
  const x0 = 640 - (n * w + (n - 1) * gap) / 2;
  s.players.forEach((p, i) => {
    const x = x0 + i * (w + gap), y = 654, team = teams[p.team], out = p.state === 'out';
    g.box(x, y, w, 54, 14, out ? '#1a2148b0' : '#121a3cf0', team.color, 2.5);
    g.badge(p.character, team, x + 3, y + 3, 48);
    g.text(character(p.character).name, x + 57, y + 17, { maxWidth: w - 146, align: 'left', size: 18, color: out ? '#9aa6c8' : team.light });
    for (let k = 0; k < LIVES; k++) {
      g.text('♥', x + 65 + k * 22, y + 39, { size: 20, color: k < p.lives ? '#ff5d73' : '#3b4570' });
    }
    if (out) g.text('OUT', x + w - 14, y + 27, { align: 'right', size: 22, color: '#9aa6c8' });
    else {
      const hot = p.wobble > 80 ? '#ff8a7a' : p.wobble > 40 ? '#ffd780' : '#ffffff';
      g.text(`${Math.round(p.wobble)}%`, x + w - 14, y + 22, { align: 'right', size: 24, color: hot });
      g.text('wobble', x + w - 14, y + 42, { align: 'right', size: 12, color: '#aab6dd', weight: 'normal' });
    }
    if (p.kos) g.text(`${p.kos} KO`, x + 134, y + 39, { align: 'left', size: 14, color: '#ffd780' });
  });
}
