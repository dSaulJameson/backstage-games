import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// Aftershow Dogs: every player has a conveyor belt carrying the same
// orders. Squirt mustard (A) or ketchup (B) as each hot dog passes your bottle,
// and leave the "plain" ones alone.
const duration = 55;
const TOP = 236, BOTTOM = 548, BELT_L = 300, BELT_R = 1200, NOZ = 560, SPAWN_X = 1240;
const RUSH = 40, JAM = 0.4, COOLDOWN = 0.16;
const ORDERS = {
  a: { name: 'MUSTARD', sauce: '#ffd21f', dark: '#9a6b00', plate: '#ffe37a', act: 'throw' },
  b: { name: 'KETCHUP', sauce: '#e3242b', dark: '#7d1015', plate: '#ff7a80', act: 'build' },
  plain: { name: 'PLAIN', sauce: null, dark: '#4a5a6a', plate: '#f2f4f7' },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SPLATS = [
  'Splat! Right on the belt!', 'Mustard on the ceiling!', 'Got the headliner!', 'Squirted the cat!',
  'That’s a sauce puddle now', 'Oops! On the window!', 'Ketchup art!', 'Splat on the cash register!',
];
const PRAISE = ['Delicious!', 'Chef’s kiss!', 'Sold out!', 'Mustard master!', 'Saucy!'];

const speedAt = (t) => 170 + 3 * Math.min(t, duration);
const gapAt = (t) => Math.max(0.56, 1.12 - t * 0.011);
function lanes(n) {
  const pitch = (BOTTOM - TOP) / n, k = Math.min(1.45, pitch / 78);
  return { pitch, k };
}
function laneGeo(i, n) {
  const { pitch, k } = lanes(n), y0 = TOP + pitch * i;
  const beltTop = y0 + pitch - 4 * k - 44 * k, beltH = 44 * k;
  return { y0, pitch, k, beltTop, beltH, mid: beltTop + beltH / 2 };
}
const windows = (v) => ({ perfect: 10 + v * 0.02, okay: 26 + v * 0.05 });

function chooseOrder(s, arrive) {
  const r = s.rng();
  let order = 'a';
  if (arrive >= 9) order = r < 0.3 ? 'b' : 'a';
  if (arrive >= 20) order = r < 0.16 ? 'plain' : r < 0.47 ? 'b' : 'a';
  if (order === 'plain' && s.lastPlain) order = 'a';
  s.lastPlain = order === 'plain';
  return order;
}

function spawn(s, x) {
  const arrive = s.t + (x - NOZ) / speedAt(s.t);
  s.dogs.push({ id: s.nextId++, x, order: chooseOrder(s, arrive), rush: arrive >= RUSH });
}

function note(s, p, i, text, color, size = 18) {
  const geo = laneGeo(i, s.players.length);
  s.events.push({ type: 'dogCall', x: NOZ + 30, y: geo.beltTop - 6, text, color, team: p.team, size });
}

function scoreDog(s, p, i, dog, key, dx) {
  const geo = laneGeo(i, s.players.length), v = speedAt(s.t), win = windows(v);
  const quality = Math.abs(dx) <= win.perfect ? 'perfect' : 'okay';
  p.res[dog.id] = { key, off: dx, q: quality };
  const rushMul = dog.rush ? 2 : 1;
  const x = NOZ, y = geo.mid;
  if (dog.order === 'plain') {
    p.score = Math.max(0, p.score - 2);
    p.combo = 0;
    p.oops = 0.5;
    s.events.push({ type: 'badCatch', x, y });
    note(s, p, i, 'NOOO! It was PLAIN! −2', '#ffd0d0', 19);
    return;
  }
  if (dog.order !== key) {
    p.combo = 0;
    p.oops = 0.4;
    s.events.push({ type: 'badCatch', x, y });
    note(s, p, i, `Wrong sauce! They wanted ${ORDERS[dog.order].name.toLowerCase()}`, '#ffd0d0', 16);
    return;
  }
  p.combo++;
  p.best = Math.max(p.best, p.combo);
  p.mult = Math.min(3, 1 + Math.floor(p.combo / 5));
  const pts = (quality === 'perfect' ? 3 : 1) * p.mult * rushMul;
  p.score += pts;
  p.served++;
  if (quality === 'perfect') p.perfects++;
  s.events.push({ type: quality === 'perfect' ? 'hotdogs_ding' : 'dogOkay', x: NOZ + dx * 0.2, y: geo.mid, key, k: geo.k });
  note(s, p, i, quality === 'perfect' ? `PERFECT +${pts}` : `+${pts}`, quality === 'perfect' ? '#fff3a6' : '#ffffff', quality === 'perfect' ? 20 : 17);
  if (p.combo % 10 === 0) note(s, p, i, `${p.combo} in a row! ${PRAISE[(p.combo / 10 + i) % PRAISE.length]}`, '#c6ffd8', 20);
}

export default {
  id: 'hotdogs',
  name: 'Aftershow Dogs',
  host: null,
  blurb: 'Squirt mustard on hot dogs as they roll by.',
  howTo: [
    'Each hot dog’s tray shows its order. Squirt as it passes under your bottles.',
    'Yellow tray: mustard (A). Red tray: ketchup (B). White tray: PLAIN, leave it alone!',
    'Streaks multiply your points. Rush hour at the end is double!',
  ],
  controls: { a: 'Squirt mustard', b: 'Squirt ketchup' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const s = {
      t: 0, rng, events: [], finished: false, ranking: null, dogs: [], nextId: 1, beltPos: 0, spawnIn: 0,
      lastPlain: false, splats: [], rushCalled: false,
      players: participants.map((p) => ({
        ...p, score: 0, combo: 0, best: 0, mult: 1, served: 0, perfects: 0, res: {}, cool: 0, jam: 0,
        squirt: 0, squirtKey: 'a', oops: 0, happy: 0, plan: null,
      })),
    };
    for (let x = NOZ + 190; x < SPAWN_X; x += 190) spawn(s, x);
    s.spawnIn = gapAt(0) - (SPAWN_X - (NOZ + 190 * Math.floor((SPAWN_X - NOZ - 1) / 190))) / speedAt(0);
    s.spawnIn = Math.max(0.2, s.spawnIn);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    const v = speedAt(s.t), win = windows(v), n = s.players.length;
    s.beltPos += v * dt;
    for (const d of s.dogs) d.x -= v * dt;
    s.spawnIn -= dt;
    if (s.spawnIn <= 0 && s.t < duration - 2.5) {
      spawn(s, SPAWN_X);
      s.spawnIn += gapAt(s.t);
    }
    if (!s.rushCalled && s.t >= RUSH - 0.6) {
      s.rushCalled = true;
      s.events.push({ type: 'present' });
      s.events.push({ type: 'dogBanner', text: 'RUSH HOUR! Double points!' });
    }
    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.cool = Math.max(0, p.cool - dt);
      p.jam = Math.max(0, p.jam - dt);
      p.squirt = Math.max(0, p.squirt - dt);
      p.oops = Math.max(0, p.oops - dt);
      p.happy = Math.max(0, p.happy - dt);
      const key = input.a ? 'a' : input.b ? 'b' : null;
      if (key && p.cool === 0 && p.jam === 0) {
        p.cool = COOLDOWN;
        p.squirt = 0.16;
        p.squirtKey = key;
        const geo = laneGeo(i, n);
        s.events.push({ type: 'hotdogs_squirt', x: NOZ, y: geo.beltTop, key });
        let best = null;
        for (const d of s.dogs) {
          if (p.res[d.id]) continue;
          const dx = d.x - NOZ;
          if (Math.abs(dx) <= win.okay && (!best || Math.abs(dx) < Math.abs(best.x - NOZ))) best = d;
        }
        if (best) {
          scoreDog(s, p, i, best, key, best.x - NOZ);
          if (p.combo > 0) p.happy = 0.3;
        } else {
          p.score = Math.max(0, p.score - 1);
          p.combo = 0;
          p.jam = JAM;
          p.oops = 0.35;
          s.splats.push({ lane: i, pos: s.beltPos, key, wob: s.rng() });
          if (s.splats.length > 40) s.splats.shift();
          s.events.push({ type: 'hotdogs_splat', x: NOZ, y: geo.mid, key, k: geo.k });
          note(s, p, i, SPLATS[Math.floor(s.rng() * SPLATS.length)], '#ffe0b0', 17);
        }
      }
      // Dogs that slipped past the bottles.
      for (const d of s.dogs) {
        if (p.res[d.id] || d.x > NOZ - win.okay) continue;
        if (d.order === 'plain') {
          p.res[d.id] = { key: null, off: 0, q: 'plain' };
          p.combo++;
          p.best = Math.max(p.best, p.combo);
          p.mult = Math.min(3, 1 + Math.floor(p.combo / 5));
          p.score += 2 * (d.rush ? 2 : 1);
          p.served++;
          note(s, p, i, 'Plain, perfect! +2', '#d8f3ff', 17);
          s.events.push({ type: 'dogPlain', x: NOZ - 40, y: laneGeo(i, n).mid });
        } else {
          p.res[d.id] = { key: null, off: 0, q: 'naked' };
          if (p.combo >= 5) note(s, p, i, 'Naked hot dog!', '#ffd0d0', 17);
          p.combo = 0;
          p.mult = 1;
        }
      }
    });
    // Off the end of the belt.
    while (s.dogs.length && s.dogs[0].x < BELT_L - 20) {
      const gone = s.dogs.shift();
      for (const p of s.players) delete p.res[gone.id];
    }
    while (s.splats.length && NOZ - (s.beltPos - s.splats[0].pos) < BELT_L) s.splats.shift();
    if (s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.score, p.perfects, p.best],
        (p) => `${p.score} points · ${p.served} served`);
    }
  },

  bot(s, i) {
    const p = s.players[i], rough = 1 - p.skill, v = speedAt(s.t);
    let target = null;
    for (const d of s.dogs) {
      if (p.res[d.id] || d.x < NOZ - windows(v).okay) continue;
      if (!target || d.x < target.x) target = d;
    }
    if (!target) return {};
    if (!p.plan || p.plan.id !== target.id) {
      const sigma = 0.016 + rough * 0.07;
      const offT = (s.rng() + s.rng() + s.rng() - 1.5) * 2 * sigma;
      let key = target.order === 'plain' ? (s.rng() < rough * 0.16 ? 'a' : null) : target.order;
      if (key && target.order !== 'plain' && s.rng() < rough * 0.1) key = key === 'a' ? 'b' : 'a';
      if (key && s.rng() < 0.01 + rough * 0.1) key = null;
      p.plan = { id: target.id, key, offT, done: false };
    }
    const plan = p.plan;
    if (plan.done || !plan.key || p.jam > 0 || p.cool > 0) return {};
    // Press when the dog is (offT seconds) from the nozzle.
    if ((target.x - NOZ) / v <= -plan.offT) {
      plan.done = true;
      return { [plan.key]: true };
    }
    return {};
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'hotdogs_ding' || e.type === 'dogOkay') {
        const o = ORDERS[e.key];
        g.puff(e.x, e.y, e.type === 'hotdogs_ding' ? 12 : 6, {
          colors: [o.sauce, '#ffffff', o.plate], size: 4 * e.k, speed: 150, lift: 90, grav: 240, life: 0.5, stroke: o.dark,
          shape: e.type === 'hotdogs_ding' ? 'star' : undefined,
        });
        if (e.type === 'hotdogs_ding') g.ring(e.x, e.y, 46 * e.k, '#fff3a6', { from: 8, width: 5, life: 0.3 });
      } else if (e.type === 'hotdogs_splat') {
        const o = ORDERS[e.key];
        g.puff(e.x, e.y, 16, { colors: [o.sauce, o.plate], size: 5 * e.k, speed: 240, lift: 60, grav: 420, life: 0.55, stroke: o.dark });
      } else if (e.type === 'dogPlain') {
        g.puff(e.x, e.y, 8, { colors: ['#d8f3ff', '#ffffff'], shape: 'star', size: 4, speed: 110, grav: 60, life: 0.5, stroke: '#4a7a9a' });
      } else if (e.type === 'badCatch') {
        g.ring(e.x, e.y, 40, '#ff7b7b', { from: 6, width: 5, life: 0.3 });
      } else if (e.type === 'dogCall') {
        g.callout(e.x, e.y, e.text, g.teams[e.team], { size: e.size, color: e.color, life: 0.95, rise: 18 });
      } else if (e.type === 'dogBanner') {
        g.callout(640, 136, e.text, { dark: '#7d1015' }, { size: 40, color: '#ffd348', life: 2.2, rise: 8 });
        g.puff(640, 140, 26, { colors: ['#ffd21f', '#e3242b', '#ffffff'], shape: 'star', size: 6, speed: 260, grav: 140, life: 0.9, stroke: '#7d1015' });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, n = s.players.length, v = speedAt(s.t);
    if (!g.background('mg_hotdogs_bg', '#1f4a33')) drawFallbackStand(g);
    g.box(24, 18, 300, 42, 12, '#3a1a12e8', '#ffcf6a');
    g.text('Aftershow Dogs', 42, 39, { align: 'left', size: 21, color: '#fff1d6' });
    clock(g, duration - s.t);
    const rush = s.t >= RUSH - 0.05;
    if (rush) {
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 8);
      g.box(944, 18, 312, 42, 12, '#7d1015ee', '#ffd348', 2 + pulse * 2);
      g.text('RUSH HOUR · ×2', 1100, 39, { size: 22, color: '#ffd348' });
    } else {
      g.box(944, 18, 312, 42, 12, '#3a1a12e8', '#ffcf6a');
      g.text(`Belt speed ${Math.round(v / 170 * 100)}%`, 1100, 39, { size: 20, color: '#fff1d6' });
    }

    s.players.forEach((p, i) => drawLane(g, s, p, i, n));
    // Bottles go on top so the stream reads clearly.
    s.players.forEach((p, i) => drawBottles(g, s, p, i, n));

    // Legend on the counter: the three orders, with this room's buttons.
    const ly = 598;
    g.box(352, ly - 34, 576, 68, 18, '#2a120cdd', '#ffcf6a', 2);
    const items = [['a', 'MUSTARD', 'A'], ['b', 'KETCHUP', 'B'], ['plain', 'PLAIN', 'leave it!']];
    items.forEach(([key, label, hint], j) => {
      const x = 380 + j * 186;
      drawPlate(ctx, x + 26, ly, 44, 30, key, 1);
      g.text(label, x + 58, ly - 9, { align: 'left', size: 18, color: '#ffffff' });
      g.text(key === 'plain' ? hint : `press ${hint}`, x + 58, ly + 13, { align: 'left', size: 15, color: '#ffe2a6', weight: 'normal' });
    });
    // A guest runs the stand when he isn't playing.
    if (!s.players.some((p) => p.character === g.roster[0].id)) {
      oval(ctx, 1040, 690, 40, 9, '#00000055');
      g.character(1040, 690, g.roster[0].id, 3, { scale: 1.45, pose: s.players.some((p) => p.happy > 0) ? 'cheer' : 'idle' });
      g.box(960, 560, 160, 34, 14, '#fff6dc', '#7d1015', 2);
      g.text(rush ? 'FASTER!!' : 'More mustard!', 1040, 577, { size: 17, color: '#7d1015' });
    }
    g.effects(dt);
  },
};

function keyLabel(g, i, key) {
  const c = g.renderer?.controls?.[i], act = ORDERS[key].act, fallback = key.toUpperCase();
  if (!c) return fallback;
  const short = c.short?.[act];
  const label = short ? short.replace(/^btn\s*/, '') : c[act];
  return label && label.length <= 3 ? label : fallback;
}

function drawPlate(ctx, x, y, w, h, order, k) {
  const o = ORDERS[order];
  ctx.fillStyle = '#00000040';
  ctx.beginPath();
  ctx.roundRect(x - w / 2 + 2, y - h / 2 + 3, w, h, h * 0.35);
  ctx.fill();
  ctx.fillStyle = o.plate;
  ctx.strokeStyle = o.dark;
  ctx.lineWidth = 2.5 * k;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h * 0.35);
  ctx.fill();
  ctx.stroke();
  if (order === 'plain') {
    ctx.strokeStyle = '#c2414f';
    ctx.lineWidth = 3 * k;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.3, y - h * 0.3);
    ctx.lineTo(x + w * 0.3, y + h * 0.3);
    ctx.moveTo(x + w * 0.3, y - h * 0.3);
    ctx.lineTo(x - w * 0.3, y + h * 0.3);
    ctx.stroke();
  } else {
    zigzag(ctx, x - w * 0.32, x + w * 0.32, y, h * 0.2, 3.5 * k, o.sauce, o.dark);
  }
}

function zigzag(ctx, x0, x1, y, amp, width, color, dark) {
  const steps = 7;
  for (const [col, wd] of [[dark, width + 2.5], [color, width]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = wd;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let j = 0; j <= steps; j++) {
      const x = x0 + (x1 - x0) * j / steps, yy = y + (j % 2 ? amp : -amp);
      if (!j) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
}

function drawDog(g, x, y, k) {
  const { ctx } = g, L = 66 * k, T = 40 * k;
  const art = g.image('mg_hotdogs_dog');
  oval(ctx, x + 3, y + T * 0.42, L * 0.46, T * 0.16, '#00000040');
  if (art) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(art, -T / 2, -L / 2, T, L);
    ctx.restore();
    return;
  }
  const bun = ctx.createLinearGradient(0, y - T / 2, 0, y + T / 2);
  bun.addColorStop(0, '#f6c272');
  bun.addColorStop(1, '#c97b2e');
  ctx.fillStyle = bun;
  ctx.beginPath();
  ctx.roundRect(x - L / 2, y - T / 2, L, T, T / 2);
  ctx.fill();
  ctx.fillStyle = '#f7dfae';
  ctx.beginPath();
  ctx.roundRect(x - L * 0.44, y - T * 0.24, L * 0.88, T * 0.48, T * 0.24);
  ctx.fill();
  ctx.fillStyle = '#c4442e';
  ctx.beginPath();
  ctx.roundRect(x - L * 0.47, y - T * 0.17, L * 0.94, T * 0.34, T * 0.17);
  ctx.fill();
  ctx.fillStyle = '#ff9c7a';
  ctx.fillRect(x - L * 0.35, y - T * 0.1, L * 0.5, T * 0.06);
}

function drawLane(g, s, p, i, n) {
  const { ctx, teams } = g, team = teams[p.team], geo = laneGeo(i, n), { k, beltTop, beltH, mid } = geo;
  const ch = character(p.character);
  // Belt: chrome rails and a dark rubber surface with moving slats.
  g.box(BELT_L - 6, beltTop - 6, BELT_R - BELT_L + 12, beltH + 12, 10 * k, '#9aa3ad', '#5b636d', 2);
  const rubber = ctx.createLinearGradient(0, beltTop, 0, beltTop + beltH);
  rubber.addColorStop(0, '#3a3f47');
  rubber.addColorStop(0.5, '#2a2e35');
  rubber.addColorStop(1, '#1d2026');
  ctx.fillStyle = rubber;
  ctx.fillRect(BELT_L, beltTop, BELT_R - BELT_L, beltH);
  ctx.fillStyle = '#ffffff12';
  const slat = 34 * k, off = s.beltPos % slat;
  for (let x = BELT_R - (slat - off); x > BELT_L; x -= slat) ctx.fillRect(x, beltTop + 2, 3, beltH - 4);
  ctx.fillStyle = team.color;
  ctx.fillRect(BELT_L, beltTop + beltH - 3 * k, BELT_R - BELT_L, 3 * k);
  // Target zone under the bottles.
  const win = windows(speedAt(s.t));
  ctx.fillStyle = '#ffffff16';
  ctx.fillRect(NOZ - win.okay, beltTop, win.okay * 2, beltH);
  ctx.fillStyle = '#fff3a630';
  ctx.fillRect(NOZ - win.perfect, beltTop, win.perfect * 2, beltH);
  // Splats ride along with the belt.
  for (const sp of s.splats) {
    if (sp.lane !== i) continue;
    const x = NOZ - (s.beltPos - sp.pos), o = ORDERS[sp.key];
    if (x < BELT_L + 8) continue;
    circle(ctx, x, mid + (sp.wob - 0.5) * 10 * k, 9 * k, o.dark);
    circle(ctx, x - 1, mid + (sp.wob - 0.5) * 10 * k - 1, 7.5 * k, o.sauce);
    circle(ctx, x + 10 * k, mid + 6 * k, 3.5 * k, o.sauce);
    circle(ctx, x - 9 * k, mid - 7 * k, 2.6 * k, o.sauce);
  }
  // Hot dogs
  ctx.save();
  ctx.beginPath();
  ctx.rect(BELT_L, beltTop - 30 * k, BELT_R - BELT_L, beltH + 40 * k);
  ctx.clip();
  for (const d of s.dogs) {
    if (d.x > BELT_R + 60 || d.x < BELT_L - 60) continue;
    const res = p.res[d.id];
    drawPlate(ctx, d.x, mid, 78 * k, beltH - 6 * k, d.order, k);
    drawDog(g, d.x, mid, k);
    if (res && res.key) {
      const o = ORDERS[res.key], sx = d.x + res.off * 0.6;
      zigzag(ctx, sx - 22 * k, sx + 22 * k, mid, 5 * k, 3.6 * k, o.sauce, o.dark);
    }
    if (res && res.q === 'plain') g.text('✓', d.x, mid - 22 * k, { size: 18 * k, color: '#d8f3ff', stroke: '#2a5a7a', strokeWidth: 4 });
    if (!res) {
      // The order ticket: a badge with this player's own button.
      const o = ORDERS[d.order], bx = d.x - 27 * k, by = beltTop + 3 * k, r = 11.5 * k;
      circle(ctx, bx, by + 2, r + 2, '#00000055');
      circle(ctx, bx, by, r + 2, o.dark);
      circle(ctx, bx, by, r, d.order === 'plain' ? '#ffffff' : o.sauce);
      const label = d.order === 'plain' ? '✕' : keyLabel(g, p.isBot ? -1 : i, d.order);
      g.text(label, bx, by + 1, { size: 14 * k, color: d.order === 'plain' ? '#c2414f' : d.order === 'a' ? '#3a2600' : '#ffffff' });
      if (d.rush) circle(ctx, d.x + 30 * k, mid - 16 * k, 5 * k, '#ffd348');
    }
  }
  ctx.restore();
  // Player tag at the start of the belt.
  const tagX = 134, tagW = BELT_L - 140, tagY = geo.y0 + Math.max(2, geo.pitch - 4 * k - beltH - 14 * k), tagH = beltH + 14 * k;
  g.box(tagX, tagY, tagW, tagH, 12, team.dark + 'ee', team.light, 2);
  g.text(ch.name, tagX + 10, tagY + tagH * 0.3, { align: 'left', size: Math.min(20, 15 * k + 2), color: '#ffffff' });
  g.text(String(p.score), tagX + tagW - 10, tagY + tagH * 0.3, { align: 'right', size: Math.min(28, 20 * k + 2), color: '#ffe9a6' });
  if (p.combo >= 3) g.text(`${p.combo} in a row`, tagX + 10, tagY + tagH * 0.74, { align: 'left', size: Math.min(16, 12 * k + 2), color: '#fff1d6', weight: 'normal' });
  if (p.mult > 1) {
    g.box(tagX + tagW - 44, tagY + tagH * 0.56, 36, tagH * 0.36, 8, '#ffd348');
    g.text(`×${p.mult}`, tagX + tagW - 26, tagY + tagH * 0.74, { size: Math.min(18, 13 * k + 2), color: '#3a1a12' });
  }
  // The player, at the end of their line.
  const feet = geo.y0 + geo.pitch - 2, scale = clamp(geo.pitch / 96, 0.8, 1.5) / Math.max(ch.size, 0.88);
  oval(ctx, 70, feet, 30 * scale, 6 * scale, '#00000050');
  g.character(70, feet, p.character, p.team, {
    scale, progress: 1 - p.squirt / 0.16, pose: p.oops > 0 ? 'hit' : p.squirt > 0 ? 'throw' : p.happy > 0 && p.combo >= 10 ? 'cheer' : 'idle',
  });
}

function drawBottles(g, s, p, i, n) {
  const { ctx } = g, geo = laneGeo(i, n), { k, beltTop } = geo;
  const squirting = p.squirt > 0, jammed = p.jam > 0;
  for (const key of ['a', 'b']) {
    const o = ORDERS[key], side = key === 'a' ? -1 : 1, active = squirting && p.squirtKey === key;
    const tipX = NOZ + side * 4 * k, tipY = beltTop + 2;
    const squeeze = active ? 0.82 : 1;
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(side * 0.45);
    // Nozzle
    ctx.fillStyle = key === 'a' ? '#d9a400' : '#b0181f';
    ctx.beginPath();
    ctx.moveTo(-2.5 * k, 0);
    ctx.lineTo(2.5 * k, 0);
    ctx.lineTo(5 * k, -9 * k);
    ctx.lineTo(-5 * k, -9 * k);
    ctx.fill();
    // Body
    const bw = 18 * k / squeeze * 0.95, bh = 22 * k * squeeze;
    const grad = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    grad.addColorStop(0, o.dark);
    grad.addColorStop(0.35, o.sauce);
    grad.addColorStop(1, o.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -9 * k - bh, bw, bh, 5 * k);
    ctx.fill();
    ctx.fillStyle = '#ffffff70';
    ctx.fillRect(-bw / 2 + 3 * k, -9 * k - bh + 3 * k, 3 * k, bh - 6 * k);
    ctx.restore();
    if (active) {
      ctx.strokeStyle = o.sauce;
      ctx.lineWidth = 5 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(NOZ + Math.sin(s.t * 60) * 2, geo.mid);
      ctx.stroke();
    }
  }
  if (jammed) g.text('wipe!', NOZ + 44 * k, beltTop - 8 * k, { size: 14 * Math.min(k, 1.2), color: '#ffe0b0', stroke: '#3a1a12', strokeWidth: 4 });
}

let standCache = null;
function drawFallbackStand(g) {
  const { ctx } = g;
  if (!standCache && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const x = c.getContext('2d');
    x.fillStyle = '#1f4a33';
    x.fillRect(0, 0, 1280, 720);
    const steel = x.createLinearGradient(0, 240, 0, 512);
    steel.addColorStop(0, '#8d949c');
    steel.addColorStop(1, '#6c737b');
    x.fillStyle = steel;
    x.fillRect(130, 240, 1020, 272);
    x.fillStyle = '#6b3a1c';
    x.fillRect(0, 160, 1280, 24);
    const wood = x.createLinearGradient(0, 512, 0, 720);
    wood.addColorStop(0, '#a45a26');
    wood.addColorStop(1, '#6b3213');
    x.fillStyle = wood;
    x.fillRect(0, 512, 1280, 208);
    x.fillStyle = '#00000022';
    for (let y = 540; y < 720; y += 28) x.fillRect(0, y, 1280, 2);
    standCache = c;
  }
  if (standCache) ctx.drawImage(standCache, 0, 0);
}
