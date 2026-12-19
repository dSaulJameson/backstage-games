import { rankPlayers } from './session.js';
import { character, oval, circle, portrait } from './graphics.js';

// Club Cup: take turns kicking past a snowman goalie who
// gets sharper every round. Aim with the stick, hold A for power, release to kick.
const duration = 80;
const WALK = 0.75, SHOT_CLOCK = 3.6, RESULT = 1.35, FULL = 1.25;
const GL = 400, GR = 880, GT = 196, GY = 430, MID = 640;
const BALL = { x: 640, y: 662, r: 21 };
const X = (x) => MID + x * (GR - GL) / 2;
const Y = (y) => GY - y * (GY - GT);
const SNOWMAN = { id: 'snowman', size: 0.79 };
const ICE = { name: 'Snowman', color: '#4f8fa8', dark: '#28566b', light: '#d5e8f0' };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROUNDS = { 2: 5, 3: 4, 4: 3 };
const LINES = {
  goal: ['GOAL!', 'GOOOAL!', 'IN THE NET!', 'WHAT A STRIKE!'],
  corner: ['TOP CORNER!', 'RIGHT IN THE TOP BINS!', 'UNSTOPPABLE!'],
  save: ['SAVED!', 'SNOW WAY!', 'FROSTY FINGERS!', 'ICE COLD SAVE!'],
  post: ['CLANG! OFF THE POST!', 'OFF THE FRAME!', 'SO CLOSE!'],
  postIn: ['OFF THE POST AND IN!'],
  over: ['OVER THE BAR!', 'INTO THE NEIGHBOR’S YARD!', 'ON THE ROOF!'],
  wide: ['WIDE!', 'JUST WIDE!', 'SAY SORRY TO THE GNOME!'],
};
function startKick(s) {
  s.phase = 'walk';
  s.phaseT = 0;
  s.aim = { x: 0, y: 0.45 };
  s.power = 0;
  s.charging = false;
  s.armed = false;
  s.shot = null;
  s.goalie = { x: 0, y: 0.31, tx: 0, ty: 0.31, react: 0, speed: 0, reach: 0, gamble: false, pose: 'idle' };
}

function level(s) {
  const kick = s.kicks[s.k], f = s.rounds > 1 ? kick.round / (s.rounds - 1) : 1;
  return { react: 0.36 - 0.1 * f, speed: 1.9 + 0.6 * f, reach: 0.25 + 0.04 * f, gamble: 0.36 - 0.14 * f, err: 0.26 - 0.14 * f };
}

function kick(s, rushed) {
  const power = rushed && !s.charging ? 0.3 : s.power;
  const scatter = 0.035 + Math.max(0, power - 0.6) * 0.24;
  const tx = s.aim.x + (s.rng() - 0.5) * 2 * scatter;
  const ty = Math.max(0.03, s.aim.y + (s.rng() - 0.5) * 2 * scatter + Math.max(0, power - 0.82) * 2.2);
  s.shot = { tx, ty, power, T: 0.82 - 0.42 * Math.min(power, 1), outcome: null, rushed: !!rushed && !s.charging };
  const lv = level(s), gl = s.goalie;
  gl.speed = lv.speed;
  gl.reach = lv.reach;
  if (s.rng() < lv.gamble) {
    gl.gamble = true;
    const side = s.rng() < 0.5 ? -1 : 1;
    gl.tx = side * (0.5 + s.rng() * 0.25);
    gl.ty = 0.35 + s.rng() * 0.3;
    gl.react = 0.06;
  } else {
    gl.tx = tx + (s.rng() - 0.5) * lv.err;
    gl.ty = ty + (s.rng() - 0.5) * lv.err;
    gl.react = lv.react + s.rng() * 0.06;
  }
  gl.ty = clamp(gl.ty, 0.25, 0.95);
  s.phase = 'fly';
  s.phaseT = 0;
  s.charging = false;
  s.events.push({ type: 'shootout_kick', x: BALL.x, y: BALL.y });
  if (s.shot.rushed) s.events.push({ type: 'shootCall', text: 'TOO SLOW! A little dribbler…', x: 640, y: 520, size: 24 });
}

function resolve(s) {
  const shot = s.shot, gl = s.goalie, kickInfo = s.kicks[s.k], p = s.players[kickInfo.i];
  const ax = Math.abs(shot.tx), ty = shot.ty;
  let outcome;
  if (ty > 1.04) outcome = ax < 1.3 ? 'over' : 'wide';
  else if (ax > 1.05) outcome = 'wide';
  else if (ax >= 0.95 || ty >= 0.94) outcome = ax < 1.01 && ty < 1 && s.rng() < 0.3 ? 'postIn' : 'post';
  else outcome = Math.hypot(shot.tx - gl.x, (ty - gl.y) * 0.85) <= gl.reach ? 'save' : 'goal';
  shot.outcome = outcome;
  const scored = outcome === 'goal' || outcome === 'postIn';
  const corner = scored && ax > 0.6 && ty > 0.55;
  shot.corner = corner;
  p.results[kickInfo.round] = scored ? 'G' : outcome === 'save' ? 'S' : 'M';
  if (scored) {
    p.goals++;
    if (corner) p.corners++;
  }
  if (scored || outcome === 'save') p.onTarget++;
  gl.pose = scored ? (corner || shot.power > 0.85 ? 'melt' : 'hit') : outcome === 'save' ? 'throw' : 'idle';
  const list = corner ? LINES.corner : LINES[outcome];
  const text = list[(s.k + kickInfo.i) % list.length];
  const x = X(clamp(shot.tx, -1.2, 1.2)), y = Y(clamp(ty, 0, 1.15));
  s.events.push({
    type: scored ? 'shootout_goal' : outcome === 'save' ? 'shootout_save' : outcome === 'post' ? 'shootout_post' : 'badCatch',
    x, y, team: p.team, scored, corner,
  });
  s.events.push({ type: 'shootCall', text, x: 640, y: 128, size: corner ? 46 : 42, team: scored ? p.team : null });
  if (scored && (corner || s.k % 3 === 1)) {
    s.events.push({ type: 'shootCall', text: character(p.character).name + ' rocks the net!', x: 640, y: 178, size: 24, team: p.team, delay: true });
  }
  if (outcome === 'save' && gl.gamble === false && Math.abs(shot.tx) < 0.3) {
    s.events.push({ type: 'shootCall', text: 'Right down the middle…', x: 640, y: 178, size: 22 });
  } else if (scored && gl.gamble && Math.sign(gl.tx) !== Math.sign(shot.tx)) {
    s.events.push({ type: 'shootCall', text: 'The snowman went the wrong way!', x: 640, y: 178, size: 22 });
  }
  s.phase = 'result';
  s.phaseT = 0;
}

export default {
  id: 'shootout',
  name: 'Club Cup',
  host: null,
  blurb: 'Shoot past a snowman goalie who gets better each round.',
  howTo: [
    'Aim at the goal with the stick. Hold A to power up, let go to kick.',
    'Green power is perfect. Too much and it sails over the bar!',
    'Corners are hardest to save. Most goals wins.',
  ],
  controls: { move: 'Aim', a: 'Hold for power, release to kick' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const rounds = ROUNDS[participants.length] || 3, kicks = [];
    for (let round = 0; round < rounds; round++) participants.forEach((_, i) => kicks.push({ i, round }));
    const s = {
      t: 0, rng, events: [], finished: false, ranking: null, rounds, kicks, k: 0, phase: 'walk', phaseT: 0,
      players: participants.map((p) => ({
        ...p, goals: 0, corners: 0, onTarget: 0, results: Array(rounds).fill(''), plan: null,
      })),
    };
    startKick(s);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.phaseT += dt;
    const kickInfo = s.kicks[s.k], input = inputs[kickInfo.i], gl = s.goalie;
    if (s.phase === 'walk' || s.phase === 'aim') {
      gl.x = 0.13 * Math.sin(s.t * 1.9);
      gl.y = 0.31;
    }
    if (s.phase === 'walk' && s.phaseT >= WALK) {
      s.phase = 'aim';
      s.phaseT = 0;
      s.events.push({ type: 'ui' });
    } else if (s.phase === 'aim') {
      const speed = s.charging ? 0.85 : 1.75;
      const mx = Math.abs(input.mx) > 0.15 ? clamp(input.mx, -1, 1) : 0;
      const my = Math.abs(input.my) > 0.15 ? clamp(input.my, -1, 1) : 0;
      s.aim.x = clamp(s.aim.x + mx * speed * dt, -1.15, 1.15);
      s.aim.y = clamp(s.aim.y - my * speed * dt, 0.04, 1.12);
      const held = input.aHeld || input.a;
      if (!held) s.armed = true;
      if (!s.charging && s.armed && held) s.charging = true;
      if (s.charging) {
        s.power = Math.min(FULL, s.power + dt);
        if (!held || s.power >= FULL - 1e-9) kick(s, false);
      }
      if (s.phase === 'aim' && s.phaseT >= SHOT_CLOCK) kick(s, true);
    } else if (s.phase === 'fly') {
      if (s.phaseT > gl.react) {
        const dx = gl.tx - gl.x, dy = gl.ty - gl.y, d = Math.hypot(dx, dy), stepLen = gl.speed * dt;
        if (d <= stepLen) {
          gl.x = gl.tx;
          gl.y = gl.ty;
        } else {
          gl.x += dx / d * stepLen;
          gl.y += dy / d * stepLen;
        }
        gl.pose = 'throw';
      }
      if (s.phaseT >= s.shot.T) resolve(s);
    } else if (s.phase === 'result' && s.phaseT >= RESULT) {
      if (s.k + 1 < s.kicks.length) {
        s.k++;
        startKick(s);
      } else s.phase = 'done';
    }
    if (s.phase === 'done' || s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.goals, p.corners, p.onTarget],
        (p) => `${p.goals} ${p.goals === 1 ? 'goal' : 'goals'}${p.corners ? ` · ${p.corners} top corner` : ''}`);
    }
  },

  bot(s, i) {
    const kickInfo = s.kicks[s.k];
    if (s.phase !== 'aim' || kickInfo.i !== i) return {};
    const p = s.players[i], rough = 1 - p.skill;
    if (!p.plan || p.plan.k !== s.k) {
      const side = s.rng() < 0.5 ? -1 : 1, greedy = s.rng() < 0.12;
      p.plan = {
        k: s.k,
        tx: side * (greedy ? 0.93 : clamp(0.42 + p.skill * 0.38 + (s.rng() - 0.5) * (0.1 + rough * 0.36), 0.1, 1.02)),
        ty: greedy ? 0.85 : clamp(0.14 + s.rng() * (0.42 + p.skill * 0.3) + (s.rng() - 0.5) * rough * 0.2, 0.06, 1),
        power: clamp(0.6 + p.skill * 0.17 + (s.rng() - 0.5) * rough * 0.75, 0.3, 1.15),
        wait: 0.3 + s.rng() * 0.5 + rough * 0.4,
      };
    }
    const plan = p.plan;
    if (s.phaseT < plan.wait) return {};
    const dx = plan.tx - s.aim.x, dy = plan.ty - s.aim.y;
    const out = { mx: clamp(dx * 6, -1, 1), my: clamp(-dy * 6, -1, 1) };
    if (s.charging) out.aHeld = s.power < plan.power;
    else out.aHeld = Math.hypot(dx, dy) < 0.08 || s.phaseT > SHOT_CLOCK - 1.2;
    return out;
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'shootout_kick') {
        g.puff(e.x, e.y + 10, 12, { colors: ['#ffffff', '#dbe8f6'], speed: 140, size: 4, grav: 220, life: 0.5 });
        g.ring(e.x, e.y, 40, '#ffffff', { from: 10, width: 5, life: 0.25 });
      } else if (e.type === 'shootout_goal') {
        const team = g.teams[e.team];
        g.puff(e.x, e.y, e.corner ? 46 : 30, {
          colors: [team.color, team.light, '#ffd348', '#ffffff'], shape: 'star', size: 6, speed: 330, grav: 260, life: 1.1, stroke: team.dark,
        });
        g.ring(e.x, e.y, 90, team.light, { from: 14, width: 8, life: 0.5 });
      } else if (e.type === 'shootout_save') {
        g.puff(e.x, e.y, 16, { colors: ['#ffffff', '#cde9f7'], speed: 200, size: 5, grav: 240, life: 0.6 });
        g.ring(e.x, e.y, 56, '#d5e8f0', { from: 10, width: 6, life: 0.35 });
      } else if (e.type === 'shootout_post') {
        g.puff(e.x, e.y, 14, { colors: ['#ffd348', '#ffffff'], shape: 'star', speed: 220, size: 4.5, grav: 200, life: 0.5, stroke: '#a5562a' });
      } else if (e.type === 'badCatch') {
        g.puff(e.x, Math.max(120, e.y), 10, { colors: ['#ffffff', '#d7e6f4'], speed: 120, size: 3.5, grav: 200, life: 0.5 });
      } else if (e.type === 'shootCall') {
        const look = e.team != null ? g.teams[e.team] : { dark: '#17324d', light: '#ffffff' };
        g.callout(e.x, e.y, e.text, look, { size: e.size || 30, life: e.delay ? 1.6 : 1.3, color: e.team != null ? '#fff6c8' : '#ffffff', rise: 10 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, n = s.players.length, kickInfo = s.kicks[Math.min(s.k, s.kicks.length - 1)];
    const shooter = s.players[kickInfo.i], team = teams[shooter.team], ch = character(shooter.character);
    if (!g.background('mg_shootout_bg', '#b9c8e8')) drawFallbackYard(g);

    drawGoal(g, s);
    drawGoalieAndBall(g, s);

    // Header
    g.box(24, 18, 330, 42, 12, '#1d2a44e8', '#ffd780');
    g.text('Club Cup', 42, 39, { align: 'left', size: 21, color: '#fff1d9' });
    g.box(568, 16, 144, 46, 14, '#1d2a44e8', '#ffd780');
    g.text(`ROUND ${kickInfo.round + 1} / ${s.rounds}`, 640, 39, { size: 21, color: '#fff1d9' });

    // Scorecards down the left side
    const cardH = 62;
    s.players.forEach((p, i) => {
      const y = 86 + i * (cardH + 10), t = teams[p.team], active = i === kickInfo.i && s.phase !== 'done';
      g.box(16, y, 336, cardH, 16, active ? t.dark : '#1d2a44d8', active ? '#ffd348' : t.light, active ? 4 : 2);
      portrait(ctx, 48, y + cardH / 2, p.character, t, 22);
      g.text(character(p.character).name, 80, y + 20, { align: 'left', size: 18, color: '#ffffff' });
      for (let r = 0; r < s.rounds; r++) {
        const px = 88 + r * 30, py = y + 44, res = p.results[r];
        if (res === 'G') {
          circle(ctx, px, py, 11, '#2fb36a');
          g.text('✓', px, py + 1, { size: 15, color: '#ffffff' });
        } else if (res) {
          circle(ctx, px, py, 11, '#c2414f');
          g.text('✕', px, py + 1, { size: 13, color: '#ffffff' });
        } else {
          ctx.strokeStyle = '#ffffff70';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      g.text(String(p.goals), 324, y + cardH / 2, { align: 'right', size: 36, color: '#ffe9a6', stroke: '#142035', strokeWidth: 5 });
    });

    // Spectators: everyone who is not kicking, over by the house.
    const watchers = s.players.filter((_, i) => i !== kickInfo.i);
    const outcome = s.phase === 'result' ? s.shot.outcome : null;
    const scored = outcome === 'goal' || outcome === 'postIn';
    watchers.forEach((p, j) => {
      const x = 1010 + j * 92 - (watchers.length - 1) * 8, y = 520 + (j % 2) * 26;
      oval(ctx, x, y, 30, 7, '#3c4a7040');
      const pose = outcome ? (scored ? 'cheer' : 'hit') : 'idle';
      g.character(x, y, p.character, p.team, { scale: 1.05 / Math.max(character(p.character).size, 0.88), pose, flip: true,
        bob: scored ? Math.abs(Math.sin(s.phaseT * 14 + j)) * 6 : 0 });
    });

    // The kicker, ball and power meter.
    const walkIn = s.phase === 'walk' ? clamp(s.phaseT / WALK, 0, 1) : 1;
    const kx = 420 + 150 * (1 - Math.pow(1 - walkIn, 2)), feet = 706;
    const kicked = s.phase === 'fly' || s.phase === 'result';
    oval(ctx, kx, feet, 52, 11, '#33416a55');
    const kickPose = kicked ? (s.phase === 'fly' || s.phaseT < 0.25 ? 'kick' : scored ? 'cheer' : outcome ? 'hit' : 'idle')
      : s.phase === 'walk' ? (Math.floor(s.phaseT * 9) % 2 ? 'walk1' : 'walk2') : 'idle';
    g.character(kx, feet, shooter.character, shooter.team, {
      scale: 1.85 / Math.max(ch.size, 0.88), pose: kickPose, progress: s.phase === 'fly' ? 0.25 + 0.4 * s.phaseT / s.shot.T : 0.74,
      bob: scored && s.phaseT > 0.25 ? Math.abs(Math.sin(s.phaseT * 12)) * 10 : s.charging ? Math.sin(s.t * 40) * 1.2 : 0,
    });
    if (!kicked) drawBall(ctx, BALL.x, BALL.y, BALL.r, s.t * 0);
    if (s.phase === 'aim' || (s.phase === 'fly' && s.phaseT < 0.3)) drawPowerMeter(g, s, team);

    // Aim cursor and shot clock
    if (s.phase === 'aim') {
      const cx = X(s.aim.x), cy = Y(s.aim.y), left = 1 - s.phaseT / SHOT_CLOCK;
      const pulse = 1 + Math.sin(s.t * 9) * 0.08;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#142035aa';
      ctx.beginPath();
      ctx.arc(cx, cy, 24 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = team.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 24 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = left < 0.3 ? '#ff6b6b' : '#ffd348';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 33, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      ctx.stroke();
      ctx.fillStyle = team.light;
      ctx.fillRect(cx - 2, cy - 14, 4, 28);
      ctx.fillRect(cx - 14, cy - 2, 28, 4);
      g.text(character(shooter.character).name, cx, cy - 46, { size: 16, color: '#ffffff', stroke: team.dark, strokeWidth: 5 });
    }
    if (s.phase === 'walk') {
      const k = clamp(s.phaseT / 0.2, 0, 1);
      g.box(440, 470, 400, 64, 20, team.dark + 'ee', team.light, 3);
      g.text(`${ch.name} steps up!`, 640, 502, { size: 34 * (0.8 + 0.2 * k), color: '#ffffff' });
    }
    if (s.phase === 'aim' && s.phaseT < 1.2 && !shooter.isBot && kickInfo.round === 0) {
      g.text('Aim · hold A · let go!', 640, 470, { size: 26, color: '#ffffff', stroke: '#142035', strokeWidth: 6 });
    }
    g.effects(dt);
  },
};

function drawBall(ctx, x, y, r, spin) {
  circle(ctx, x, y + r * 0.9, r * 0.9, '#2a3a6030');
  circle(ctx, x, y, r + 1.5, '#2d3346');
  circle(ctx, x, y, r, '#fbfcff');
  ctx.fillStyle = '#2d3346';
  for (let i = 0; i < 5; i++) {
    const a = spin + i * Math.PI * 2 / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, x - r * 0.35, y - r * 0.4, r * 0.22, '#ffffffcc');
}

function drawPowerMeter(g, s, team) {
  const { ctx } = g, x = 700, top = 552, h = 140, w = 26;
  const toY = (p) => top + h - (p / FULL) * h;
  g.box(x - 6, top - 8, w + 12, h + 16, 12, '#142035dd', '#ffffff', 2);
  const zones = [[0, 0.55, '#5a7ab8'], [0.55, 0.82, '#36c26f'], [0.82, 1, '#f0a81c'], [1, FULL, '#e5484d']];
  for (const [a, b, c] of zones) {
    ctx.fillStyle = c + '66';
    ctx.fillRect(x, toY(b), w, toY(a) - toY(b));
  }
  const pw = s.phase === 'aim' ? s.power : s.shot?.power || 0;
  for (const [a, b, c] of zones) {
    if (pw <= a) continue;
    ctx.fillStyle = c;
    ctx.fillRect(x, toY(Math.min(pw, b)), w, toY(a) - toY(Math.min(pw, b)));
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 6, toY(pw) - 2, w + 12, 4);
  g.text('POWER', x + w / 2, top + h + 22, { size: 14, color: '#ffffff', stroke: '#142035', strokeWidth: 4 });
  if (pw > 1) g.text('TOO HIGH!', x + w / 2 + 64, toY(pw), { size: 16, color: '#ffd0d0', stroke: '#6b1420', strokeWidth: 5 });
  else if (pw >= 0.55 && pw <= 0.82 && s.charging) g.text('PERFECT', x + w / 2 + 58, toY(pw), { size: 16, color: '#d4ffe2', stroke: '#14502e', strokeWidth: 5 });
  void team;
}

function candyBar(ctx, x0, y0, x1, y1, width) {
  const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(ang);
  ctx.fillStyle = '#00000030';
  ctx.fillRect(3, -width / 2 + 4, len, width);
  ctx.beginPath();
  ctx.roundRect(-width / 2, -width / 2, len + width, width, width / 2);
  ctx.fillStyle = '#fdfdfd';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#d6303f';
  for (let d = -width; d < len + width; d += width * 1.6) {
    ctx.beginPath();
    ctx.moveTo(d, -width / 2);
    ctx.lineTo(d + width * 0.7, -width / 2);
    ctx.lineTo(d + width * 0.7 + width * 0.6, width / 2);
    ctx.lineTo(d + width * 0.6, width / 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff55';
  ctx.fillRect(-width / 2, -width / 2 + 2, len + width, width * 0.25);
  ctx.restore();
}

function drawGoal(g, s) {
  const { ctx } = g;
  // Back of the net, a little further away.
  const BL = 432, BR = 848, BT = 214, BB = 414;
  let bx = 0, by = 0, bulge = 0;
  if (s.phase === 'result' && (s.shot.outcome === 'goal' || s.shot.outcome === 'postIn')) {
    bx = X(s.shot.tx);
    by = Y(s.shot.ty);
    bulge = Math.max(0, 1 - s.phaseT / 0.8) * Math.sin(Math.min(1, s.phaseT / 0.15) * Math.PI / 2);
  }
  const warp = (x, y) => {
    if (!bulge) return [x, y];
    const dx = x - bx, dy = y - by, d = Math.hypot(dx, dy) || 1, push = bulge * 22 * Math.exp(-((d / 70) ** 2));
    return [x - dx / d * push, y - dy / d * push];
  };
  oval(ctx, MID, GY + 6, 270, 16, '#5a6c9c30');
  ctx.fillStyle = '#ffffff1a';
  ctx.beginPath();
  ctx.moveTo(GL, GT);
  ctx.lineTo(BL, BT);
  ctx.lineTo(BR, BT);
  ctx.lineTo(GR, GT);
  ctx.lineTo(GR, GY);
  ctx.lineTo(GL, GY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffffa0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = BL; x <= BR + 0.1; x += (BR - BL) / 18) {
    for (let y = BT; y <= BB + 0.1; y += 10) {
      const [px, py] = warp(x, y);
      if (y === BT) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  for (let y = BT; y <= BB + 0.1; y += (BB - BT) / 10) {
    for (let x = BL; x <= BR + 0.1; x += 12) {
      const [px, py] = warp(x, y);
      if (x === BL) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  // Side and roof panels
  for (let k = 0; k <= 6; k++) {
    const f = k / 6;
    ctx.moveTo(GL + (BL - GL) * 0, GT + (GY - GT) * f);
    ctx.lineTo(BL, BT + (BB - BT) * f);
    ctx.moveTo(GR, GT + (GY - GT) * f);
    ctx.lineTo(BR, BT + (BB - BT) * f);
  }
  for (let k = 0; k <= 16; k++) {
    const f = k / 16;
    ctx.moveTo(GL + (GR - GL) * f, GT);
    ctx.lineTo(BL + (BR - BL) * f, BT);
  }
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(BL, BB);
  ctx.lineTo(BL, BT);
  ctx.lineTo(BR, BT);
  ctx.lineTo(BR, BB);
  ctx.stroke();
  // Candy-cane frame
  const wobble = s.phase === 'result' && s.shot.outcome && s.shot.outcome.startsWith('post') ? Math.sin(s.phaseT * 60) * 3 * Math.max(0, 1 - s.phaseT * 2) : 0;
  candyBar(ctx, GL, GY + 4, GL + wobble, GT, 16);
  candyBar(ctx, GR, GY + 4, GR + wobble, GT, 16);
  candyBar(ctx, GL + wobble, GT, GR + wobble, GT, 16);
  oval(ctx, GL, GY + 4, 14, 5, '#ffffff');
  oval(ctx, GR, GY + 4, 14, 5, '#ffffff');
}

function goalieLook(s) {
  const gl = s.goalie;
  const tilt = clamp(gl.x * 1.35, -1.3, 1.3) * (s.phase === 'walk' || s.phase === 'aim' ? 0.6 : 1);
  return { cx: X(gl.x), cy: Y(gl.y), tilt };
}

function drawGoalieAndBall(g, s) {
  const { ctx } = g, gl = s.goalie, shot = s.shot;
  const look = goalieLook(s), melted = s.phase === 'result' && gl.pose === 'melt';
  // A melted goalie slumps into a puddle on the ground where he landed.
  const cx = look.cx, cy = melted ? GY - 74 : look.cy, tilt = melted ? 0 : look.tilt;
  const upx = Math.sin(tilt), upy = -Math.cos(tilt), half = 74;
  const fx = cx - upx * half, fy = cy - upy * half;
  oval(ctx, cx, GY + 4, 52 + Math.abs(tilt) * 30, 9, '#34446e40');
  // Ball position during and after the kick.
  let ball = null;
  if (shot && (s.phase === 'fly' || s.phase === 'result')) {
    const tx = X(shot.tx), ty = Y(shot.ty);
    if (s.phase === 'fly') {
      const u = clamp(s.phaseT / shot.T, 0, 1), e = 1 - Math.pow(1 - u, 1.6);
      ball = {
        x: BALL.x + (tx - BALL.x) * e, y: BALL.y + (ty - BALL.y) * e - Math.sin(Math.PI * u) * (70 - shot.power * 40),
        r: BALL.r + (10 - BALL.r) * e, spin: s.phaseT * 14,
      };
    } else {
      const u = s.phaseT, o = shot.outcome;
      let x = tx, y = ty, r = 10;
      if (o === 'goal' || o === 'postIn') {
        x += Math.sign(shot.tx) * Math.min(u, 0.3) * 20;
        y = Math.min(GY - 6, ty + u * u * 260);
        r = 10 - Math.min(u, 0.3) * 6;
      } else if (o === 'save') {
        const dir = shot.tx >= gl.x ? 1 : -1;
        x += dir * u * 420;
        y += -u * 250 + u * u * 520;
        r = 10 + u * 6;
      } else if (o === 'post') {
        x -= Math.sign(shot.tx || 1) * u * 300;
        y += u * 160 + u * u * 300;
        r = 10 + u * 8;
      } else if (o === 'over') {
        y -= u * 300;
        r = Math.max(3, 10 - u * 6);
      } else {
        x += Math.sign(shot.tx || 1) * u * 180;
        r = Math.max(3, 10 - u * 5);
      }
      if (y < 760 && u < 1.1) ball = { x, y, r, spin: u * 10 };
    }
  }
  const behind = ball && s.phase === 'result' && (shot.outcome === 'goal' || shot.outcome === 'postIn' || shot.outcome === 'over');
  if (ball && behind) drawBall(ctx, ball.x, ball.y, ball.r, ball.spin);
  // The snowman goalie.
  const pose = s.phase === 'result' ? gl.pose : s.phase === 'fly' ? gl.pose : 'idle';
  drawSnowman(ctx, fx, fy, tilt, pose);
  // Big red goalie mittens.
  const px = Math.cos(tilt), py = Math.sin(tilt);
  for (const side of [-1, 1]) {
    if (melted) {
      oval(ctx, cx + side * 62, GY, 15, 8, '#d8303f');
      continue;
    }
    const reachOut = s.phase === 'fly' || (s.phase === 'result' && gl.pose === 'throw') ? 58 : 44;
    const mx = cx + upx * 28 + px * side * reachOut, my = cy + upy * 28 + py * side * reachOut;
    circle(ctx, mx, my, 15, '#7d1b28');
    circle(ctx, mx, my, 12.5, '#d8303f');
    circle(ctx, mx - 4, my - 4, 4, '#ff8f99');
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(tilt);
    g.box(-11, 8, 22, 8, 3, '#ffffff');
    ctx.restore();
  }
  if (s.phase === 'result' && gl.pose === 'melt' && s.phaseT > 0.4) {
    g.text('(melting with shame)', cx, Math.min(GY + 26, cy + 100), { size: 15, color: '#ffffff', stroke: '#28566b', strokeWidth: 4, weight: 'normal' });
  }
  if (ball && !behind) drawBall(ctx, ball.x, ball.y, ball.r, ball.spin);
}

function drawSnowman(ctx, fx, fy, tilt, pose) {
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(tilt);
  const squash = pose === 'melt' ? 0.55 : pose === 'hit' ? 0.85 : 1;
  ctx.scale(1 + (1 - squash) * 0.6, squash);
  const balls = [[0, -36, 38], [0, -94, 29], [0, -138, 22]];
  for (const [x, y, r] of balls) {
    circle(ctx, x + 3, y + 3, r, '#9db8d266');
    circle(ctx, x, y, r, '#f7fbff');
    circle(ctx, x - r * 0.3, y - r * 0.3, r * 0.45, '#ffffff');
  }
  // Scarf, hat, face
  ctx.fillStyle = '#c63542';
  ctx.beginPath();
  ctx.roundRect(-26, -122, 52, 12, 6);
  ctx.fill();
  ctx.fillRect(10, -114, 12, 30);
  ctx.fillStyle = '#22252e';
  ctx.fillRect(-20, -164, 40, 8);
  ctx.fillRect(-14, -194, 28, 32);
  ctx.fillStyle = '#c63542';
  ctx.fillRect(-14, -172, 28, 6);
  circle(ctx, -8, -142, 3.2, '#22252e');
  circle(ctx, 8, -142, 3.2, '#22252e');
  ctx.fillStyle = '#f08a24';
  ctx.beginPath();
  ctx.moveTo(-2, -136);
  ctx.lineTo(18, -132);
  ctx.lineTo(-2, -130);
  ctx.fill();
  for (const y of [-100, -86, -50, -30]) circle(ctx, 0, y, 3.4, '#22252e');
  if (pose === 'hit' || pose === 'melt') {
    ctx.strokeStyle = '#22252e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -124, 6, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

let yardCache = null;
function drawFallbackYard(g) {
  const { ctx } = g;
  if (!yardCache && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 280);
    sky.addColorStop(0, '#7f86d8');
    sky.addColorStop(0.6, '#f3a1a4');
    sky.addColorStop(1, '#ffd08f');
    x.fillStyle = sky;
    x.fillRect(0, 0, 1280, 280);
    const snow = x.createLinearGradient(0, 260, 0, 720);
    snow.addColorStop(0, '#e4e9fb');
    snow.addColorStop(1, '#c4cdee');
    x.fillStyle = snow;
    x.fillRect(0, 258, 1280, 462);
    x.fillStyle = '#8b5a33';
    for (let px = 20; px < 1280; px += 170) x.fillRect(px, 190, 22, 74);
    x.fillRect(0, 210, 1280, 12);
    x.fillRect(0, 236, 1280, 12);
    x.fillStyle = '#ffffff';
    x.fillRect(0, 204, 1280, 6);
    yardCache = c;
  }
  if (yardCache) ctx.drawImage(yardCache, 0, 0);
}
