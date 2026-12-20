import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

const duration = 45;
const EDGE = 120, WIDTH = 1040, START_Y = 205, CATCH_Y = 516;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const EFFECTS = {
  cookieCatch: ['#efac62', '#ffe1a6'], goldCatch: ['#f8be48', '#fff4ab'],
  badCatch: ['#9cbe67', '#e5a489'], trayDash: ['#cae7e7', '#ffffff'],
};
const TYPES = {
  fresh: { points: 1, light: '#ffdf99', dark: '#875035' },
  star: { points: 3, light: '#fff292', dark: '#ad641c' },
  burnt: { points: -2, light: '#d18463', dark: '#351e27' },
  broccoli: { points: -2, light: '#abed76', dark: '#28603b' },
};

function drop(s, kind, x, delay = 0) {
  const speed = 153 + s.t * 2 + s.rng() * 36;
  const y = START_Y - speed * delay;
  s.players.forEach((_, lane) => s.drops.push({ lane, kind, x, y, speed }));
}

function drawTreat(ctx, x, y, kind, rotation) {
  const { light, dark } = TYPES[kind];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  if (kind === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 10 : 20;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff6c8';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#f5ae3b';
    ctx.fill();
    ctx.stroke();
    circle(ctx, -1, -2, 4, '#fff2af');
  } else if (kind === 'broccoli') {
    ctx.fillStyle = '#b4df76';
    ctx.fillRect(-5, 0, 10, 17);
    for (const [a, b, r] of [[-10, -4, 10], [10, -4, 10], [0, -10, 11]]) {
      circle(ctx, a, b, r + 2, dark);
      circle(ctx, a, b, r, '#5faf59');
      circle(ctx, a - 2, b - 4, r * 0.53, light);
    }
  } else {
    circle(ctx, 0, 1, 20, kind === 'fresh' ? '#f2c67c' : '#dcc6bd');
    circle(ctx, 0, 0, 17, kind === 'fresh' ? '#c98548' : '#533137');
    circle(ctx, -2, -3, 13, kind === 'fresh' ? '#e9a85b' : '#6b4142');
    for (const [a, b, r] of [[4, 8, 3], [-8, -2, 3.5], [4, -8, 3], [10, 2, 2.5], [-7, 9, 2]]) circle(ctx, a, b, r, dark);
    if (kind === 'burnt') {
      ctx.strokeStyle = light;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-8, -9); ctx.lineTo(8, 8); ctx.moveTo(8, -9); ctx.lineTo(-8, 8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export default {
  id: 'cookies',
  name: 'Green Room Snacks',
  host: null,
  blurb: 'Catch fresh cookies and dodge the bad batch.',
  howTo: ['Slide your tray under fresh cookies. Gold stars count triple!', 'Dodge burnt cookies and broccoli. Three catches in a row earn a bonus.'],
  controls: { move: 'Slide left or right', a: 'Dash' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    return {
      t: 0, spawn: 0.3, batch: 0, rng, drops: [], events: [], finished: false, ranking: null,
      players: participants.map((p) => ({
        ...p, x: 0.5, dir: 1, moving: false, dash: 0, cooldown: 0, stun: 0,
        score: 0, caught: 0, streak: 0, flash: 0, note: '', noteT: 0, targetX: 0.5, think: 0,
      })),
    };
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.spawn -= dt;
    if (s.spawn <= 0 && s.t < duration - 1.3) {
      const x = 0.15 + s.rng() * 0.7;
      const kind = s.batch % 6 === 4 ? 'star' : 'fresh';
      drop(s, kind, x);
      if (s.batch > 1 && s.batch % 4 !== 0) {
        const hazardX = clamp(x + (x > 0.5 ? -1 : 1) * (0.22 + s.rng() * 0.29), 0.13, 0.87);
        drop(s, s.rng() < 0.52 ? 'burnt' : 'broccoli', hazardX, s.rng() * 0.22);
      }
      s.batch++;
      s.spawn = 0.83 - 0.34 * (s.t / duration) + s.rng() * 0.36;
    }
    const laneW = WIDTH / s.players.length;
    s.players.forEach((p, i) => {
      const input = inputs[i], move = Math.abs(input.mx) >= 0.16 ? clamp(input.mx, -1, 1) : 0;
      p.dash = Math.max(0, p.dash - dt);
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.noteT = Math.max(0, p.noteT - dt);
      p.flash = Math.max(0, p.flash - dt);
      if (move) p.dir = Math.sign(move);
      if (input.a && p.cooldown === 0 && p.stun === 0) {
        p.dash = 0.20;
        p.cooldown = 0.85;
        s.events.push({ type: 'trayDash', x: EDGE + (i + p.x) * laneW, y: CATCH_Y + 50 });
      }
      const speed = p.dash > 0 ? p.dir * 1.76 : move * (p.stun > 0 ? 0.34 : 0.86);
      p.moving = Math.abs(speed) > 0.1;
      p.x = clamp(p.x + dt * speed, 0.12, 0.88);
    });
    for (const d of s.drops) {
      const prev = d.y;
      d.y += d.speed * dt;
      if (prev >= CATCH_Y || d.y < CATCH_Y) continue;
      const p = s.players[d.lane], points = TYPES[d.kind].points;
      if (Math.abs(d.x - p.x) > 0.096) {
        if (points > 0) p.streak = 0;
        continue;
      }
      d.caught = true;
      if (points > 0) {
        p.caught++;
        p.streak++;
      } else {
        p.streak = 0;
        p.stun = 0.5;
      }
      const bonus = points > 0 && p.streak % 3 === 0 ? 1 : 0;
      p.score = Math.max(0, p.score + points + bonus);
      p.note = points < 0 ? (d.kind === 'burnt' ? 'Burnt! −2' : 'Broccoli! −2') : bonus ? `Streak! +${points + bonus}` : `+${points}`;
      p.noteT = 0.68;
      p.flash = 0.28;
      s.events.push({
        type: points < 0 ? 'badCatch' : points > 1 || bonus ? 'goldCatch' : 'cookieCatch',
        x: EDGE + (d.lane + p.x) * laneW, y: CATCH_Y,
      });
    }
    s.drops = s.drops.filter((d) => !d.caught && d.y < CATCH_Y + 53);
    if (s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => p.score, (p) => `${p.caught} cookies · ${p.score} points`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i];
    p.think -= dt;
    if (p.think <= 0) {
      p.think = 0.09 + (1 - p.skill) * 0.24;
      const targets = s.drops.filter((d) => d.lane === i && d.y >= START_Y && d.y < CATCH_Y);
      const fresh = targets.filter((d) => TYPES[d.kind].points > 0)
        .sort((a, b) => (CATCH_Y - a.y) / a.speed - (CATCH_Y - b.y) / b.speed)[0];
      p.targetX = fresh ? fresh.x + (s.rng() - 0.5) * (1 - p.skill) * 0.31 : 0.5;
      if (targets.some((d) => TYPES[d.kind].points < 0 && d.y > CATCH_Y - 55 && Math.abs(d.x - p.targetX) < 0.12)) {
        p.targetX += p.targetX > 0.5 ? -0.2 : 0.2;
      }
    }
    const delta = p.targetX - p.x, mx = clamp(delta * 14, -1, 1);
    return { mx, a: p.skill > 0.55 && Math.abs(delta) > 0.34 && p.cooldown === 0 };
  },

  onEvents(g, events) {
    for (const { type, x, y } of events) {
      const gold = type === 'goldCatch';
      g.puff(x, y, gold ? 22 : 11, {
        colors: EFFECTS[type], size: 4.2, speed: 150, lift: 85, grav: 185, life: 0.52,
        shape: gold ? 'star' : undefined,
      });
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, laneW = WIDTH / s.players.length;
    if (!g.background('mg_cookies_bg', '#183d36')) {
      ctx.fillStyle = '#402a22';
      ctx.fillRect(0, 550, g.w, 170);
    }
    clock(g, duration - s.t);
    g.box(24, 18, 288, 42, 12, '#251d20', '#bd9b60');
    g.text('Green Room Snacks', 42, 39, { align: 'left', size: 21, color: '#fff1ca' });

    s.players.forEach((p, i) => {
      const left = EDGE + i * laneW, middle = left + laneW / 2, x = left + p.x * laneW;
      const ch = character(p.character), team = teams[p.team];
      g.box(left + 8, 152, laneW - 16, 394, 18, i % 2 ? '#142e31a6' : '#244638a6', '#e8d1a758', 2);
      g.box(left + 17, 164, laneW - 34, 39, 12, '#13282a', team.light, 2);
      g.badge(p.character, team, left + 20, 167, 33);
      g.text(ch.name, left + 62, 184, { maxWidth: laneW - 126, color: '#fff6dc', align: 'left', size: 19 });
      g.text(String(p.score), left + laneW - 30, 184, { color: '#ffe2a0', align: 'right', size: 24 });
      ctx.fillStyle = '#fff1be30';
      ctx.fillRect(left + 17, CATCH_Y, laneW - 34, 2);
      oval(ctx, x, 565, 43, 9, '#160f10a0');
      g.character(x, 565, p.character, p.team, {
        scale: 1.40 / Math.max(ch.size, 0.90), flip: p.dir < 0, pose: p.stun > 0 ? 'hit' : p.moving ? (Math.floor(s.t * 10) % 2 ? 'walk1' : 'walk2') : 'idle',
        bob: p.moving ? Math.abs(Math.sin(s.t * 23)) * 5 : 0,
      });
      const trayHalf = laneW * 0.096;
      oval(ctx, x, CATCH_Y, trayHalf + 6, 10, team.dark);
      oval(ctx, x, CATCH_Y - 3, trayHalf + 3, 8, p.flash > 0 ? '#fff1ad' : team.light);
      oval(ctx, x, CATCH_Y - 4, trayHalf - 2, 4, team.color);
      g.box(middle - 44, 603, 88, 8, 4, '#1d2426', '#ffefce80', 1);
      g.box(middle - 43, 604, 86 * (1 - p.cooldown / 0.85), 6, 3, '#f4d388');
      g.text('DASH', middle, 625, { size: 12, color: '#fff1ca', stroke: '#252022' });
      if (p.streak >= 2) g.text(`${p.streak} in a row`, middle, 652, { size: 15, color: '#ffe4a6', stroke: '#2b211d' });
    });

    for (const d of s.drops) {
      if (d.y < START_Y + 10) continue;
      const x = EDGE + (d.lane + d.x) * laneW;
      ctx.globalAlpha = clamp((d.y - START_Y - 10) / 34, 0, 1) * clamp((CATCH_Y + 53 - d.y) / 36, 0, 1);
      drawTreat(ctx, x, d.y, d.kind, d.y * 0.008 + d.x * 4);
    }
    ctx.globalAlpha = 1;
    s.players.forEach((p, i) => {
      if (p.noteT <= 0) return;
      const x = clamp(EDGE + (i + p.x) * laneW, EDGE + i * laneW + 75, EDGE + (i + 1) * laneW - 75);
      g.text(p.note, x, 591 - (0.68 - p.noteT) * 16, {
        size: 22, color: p.stun > 0 ? '#ffd3ca' : '#fff1a1', stroke: '#2f2328', strokeWidth: 6,
      });
    });
    g.effects(dt);
  },
};
