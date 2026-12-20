import { rankPlayers } from './session.js';
import { character, clock, oval, circle, rider } from './graphics.js';

const duration = 58;
const HOUSES = 20, NEAR_Y = 446, FAR_Y = 384, NEAR_BASE = 458, FAR_BASE = 398, FORWARD = 80;
const T_NEAR = 0.55, T_FAR = 0.72, BAG = 30, COOLDOWN = 0.4;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
const speedAt = (t) => 235 + t * 1.5;
const laneY = (i, n) => n === 2 ? [600, 680][i] : n === 3 ? [590, 640, 690][i] : [578, 616, 654, 692][i];
const riderX = (i, n) => 150 + i * (n === 2 ? 110 : 80);
const HOUSE_SIZE = { 1: [384, 374], 2: [382, 384], 3: [384, 384] };
const NEAR_W = 300, FAR_W = 236;
const MISS_LINES = ['Missed!', 'In the snow!', 'Whoosh… nope', 'So close!'];

function houseBox(h) {
  const [aw, ah] = HOUSE_SIZE[h.art], w = h.far ? FAR_W : NEAR_W;
  return { w, h: w * ah / aw, base: h.far ? FAR_BASE : NEAR_BASE };
}

function buildStreet(rng) {
  const houses = [];
  let x = 1100;
  let lastFar = true;
  for (let k = 0; k < HOUSES; k++) {
    const far = k === 0 ? false : rng() < (lastFar ? 0.35 : 0.65);
    lastFar = far;
    houses.push({
      x, art: 1 + Math.floor(rng() * 3), far, gold: k >= HOUSES - 7 && k % 3 === 1,
      snowman: far && rng() < 0.7 ? (rng() < 0.5 ? -1 : 1) * (64 + rng() * 22) : null, frosty: false,
    });
    x += 640 + rng() * 170;
  }
  return houses;
}

// Where a paper thrown now from (worldX) at this depth will come down, in world coordinates.
const landingX = (worldX, speed, far) => worldX + (speed + FORWARD) * (far ? T_FAR : T_NEAR);

function resolve(s, paper) {
  const p = s.players[paper.owner];
  const x = paper.landX, far = paper.far;
  let result = { kind: 'miss', points: 0, y: far ? FAR_Y : NEAR_Y };
  for (let k = 0; k < s.houses.length; k++) {
    const h = s.houses[k], { w, h: hh, base } = houseBox(h), dx = x - h.x;
    if (Math.abs(dx) > w / 2 + 10) {
      if (!far && h.far && h.snowman !== null && Math.abs(x - (h.x + h.snowman)) < 28) {
        result = { kind: 'frosty', points: -5, house: k, y: NEAR_Y - 30 };
      }
      continue;
    }
    if (far === h.far) {
      if (Math.abs(dx) <= w * 0.19) {
        if (p.delivered.includes(k)) result = { kind: 'again', points: 0, house: k, y: base - 8 };
        else {
          const mat = Math.abs(dx) <= w * 0.065;
          result = { kind: mat ? 'mat' : 'porch', points: (mat ? 20 : 10) * (h.gold ? 2 : 1), house: k, y: base - 8 };
        }
      } else result = { kind: 'lawn', points: 0, house: k, y: base - 4 };
    } else if (!far && h.far) {
      if (h.snowman !== null && Math.abs(x - (h.x + h.snowman)) < 28) result = { kind: 'frosty', points: -5, house: k, y: NEAR_Y - 30 };
      else result = { kind: 'lawn', points: 0, house: k, y: NEAR_Y };
    } else {
      const win = Math.abs(dx) > w * 0.2 && Math.abs(dx) < w * 0.42;
      result = win ? { kind: 'window', points: -5, house: k, y: base - hh * 0.36 } : { kind: 'wall', points: 0, house: k, y: base - hh * 0.3 };
    }
    break;
  }
  return result;
}

export default {
  id: 'papers',
  name: 'Flyer Run',
  host: null,
  blurb: 'Toss newspapers onto porches as you ride by.',
  howTo: [
    'Press A to toss a paper when a porch reaches your arrow. Doormats score big!',
    'Hold UP for a long throw to houses set further back. Watch out for windows and snowmen!',
  ],
  controls: { move: 'Hold up for a long throw', a: 'Toss a paper' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    return {
      t: 0, rng, events: [], finished: false, ranking: null, camX: 0, papers: [], landed: [], cracks: [],
      houses: buildStreet(rng),
      players: participants.map((p) => ({
        ...p, score: 0, streak: 0, bestStreak: 0, deliveries: 0, mats: 0, oops: 0, bag: BAG, cd: 0, toss: 0,
        far: false, delivered: [], note: '', noteT: 0,
        ai: { house: -1, err: 0, far: false, skip: false, idle: 0 },
      })),
    };
  },

  step(s, inputs, dt) {
    s.t += dt;
    const n = s.players.length, speed = speedAt(s.t);
    s.camX += speed * dt;
    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.cd = Math.max(0, p.cd - dt);
      p.toss = Math.max(0, p.toss - dt);
      p.noteT = Math.max(0, p.noteT - dt);
      p.far = (input.my || 0) < -0.4;
      if (!input.a || p.cd > 0) return;
      if (p.bag === 0) {
        p.cd = COOLDOWN;
        p.note = 'Bag empty!';
        p.noteT = 0.8;
        s.events.push({ type: 'empty' });
        return;
      }
      p.bag--;
      p.cd = COOLDOWN;
      p.toss = 0.25;
      const wx = s.camX + riderX(i, n);
      s.papers.push({
        owner: i, far: p.far, t0: s.t, dur: p.far ? T_FAR : T_NEAR, x0: wx, y0: laneY(i, n) - 78,
        landX: landingX(wx, speed, p.far),
      });
      s.events.push({ type: 'papers_toss', x: riderX(i, n), y: laneY(i, n) - 78 });
    });
    for (const paper of s.papers) {
      if (s.t - paper.t0 < paper.dur - 1e-9) continue;
      paper.done = true;
      const p = s.players[paper.owner], r = resolve(s, paper);
      const sx = paper.landX - s.camX, team = p.team;
      let label = '';
      if (r.kind === 'porch' || r.kind === 'mat') {
        p.delivered.push(r.house);
        p.deliveries++;
        p.streak++;
        p.bestStreak = Math.max(p.bestStreak, p.streak);
        if (r.kind === 'mat') p.mats++;
        const bonus = p.streak >= 3 ? 5 : 0;
        p.score += r.points + bonus;
        label = (r.kind === 'mat' ? 'DOORMAT! +' : 'Porch! +') + (r.points + bonus);
        s.events.push({ type: r.kind === 'mat' ? 'papers_mat' : 'papers_porch', x: sx, y: r.y, team, label, streak: p.streak, gold: s.houses[r.house].gold });
        s.landed.push({ x: Math.round(paper.landX), y: r.y, owner: paper.owner });
      } else if (r.kind === 'window' || r.kind === 'frosty') {
        p.score = Math.max(0, p.score + r.points);
        p.streak = 0;
        p.oops++;
        label = r.kind === 'window' ? 'Oops! Window −5' : 'Sorry, Frosty! −5';
        if (r.kind === 'window') s.cracks.push({ x: Math.round(paper.landX), y: Math.round(r.y) });
        else s.houses[r.house].frosty = true;
        s.events.push({ type: 'papers_oops', x: sx, y: r.y, team, label });
        s.landed.push({ x: Math.round(paper.landX), y: r.kind === 'window' ? NEAR_Y + 8 : NEAR_Y + 4, owner: paper.owner });
      } else {
        if (r.kind !== 'again') p.streak = 0;
        label = r.kind === 'again' ? 'Already delivered' : r.kind === 'wall' ? 'Bonk! Wrong house' : MISS_LINES[(s.landed.length + paper.owner) % MISS_LINES.length];
        s.events.push({ type: 'papers_miss', x: sx, y: r.y, team, label });
        s.landed.push({ x: Math.round(paper.landX), y: r.kind === 'wall' ? NEAR_Y + 6 : r.y, owner: paper.owner });
      }
      p.note = label;
      p.noteT = 1;
    }
    s.papers = s.papers.filter((q) => !q.done);
    if (s.landed.length > 80) s.landed.splice(0, s.landed.length - 80);
    const last = s.houses[s.houses.length - 1];
    if (s.t >= duration - 1e-8 || (s.papers.length === 0 && last.x + 300 < s.camX)) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.score, p.deliveries, -p.oops],
        (p) => `${p.deliveries} papers delivered · ${p.score} pts`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.ai, n = s.players.length, speed = speedAt(s.t);
    const wx = s.camX + riderX(i, n);
    // The next house whose porch has not yet passed this rider's aim point.
    let k = s.houses.findIndex((h, k2) => !p.delivered.includes(k2) && h.x - landingX(wx, speed, h.far) > -houseBox(h).w * 0.15);
    if (k < 0) return {};
    const h = s.houses[k];
    if (m.house !== k) {
      m.house = k;
      m.far = s.rng() < 0.72 + p.skill * 0.26 ? h.far : !h.far;
      m.err = (s.rng() + s.rng() - 1) * (24 + (1 - p.skill) * 66);
      m.skip = s.rng() < (1 - p.skill) * 0.12;
    }
    if (m.skip) return {};
    const aim = landingX(wx, speed, m.far), target = h.x + m.err;
    const fire = p.cd === 0 && aim >= target - 4 && aim < target + speed * dt * 2 + 6;
    // Easy computers sometimes throw at nothing.
    m.idle -= dt;
    let wild = false;
    if (m.idle <= 0) {
      m.idle = 1.5 + s.rng() * 2;
      wild = p.skill < 0.35 && s.rng() < 0.25;
    }
    return { my: m.far ? -1 : 0, a: fire || (wild && p.cd === 0) };
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team ?? 0];
      if (e.type === 'papers_porch' || e.type === 'papers_mat') {
        const mat = e.type === 'papers_mat';
        g.puff(e.x, e.y - 10, mat ? 22 : 12, { colors: mat || e.gold ? ['#ffd780', '#ffffff', team.light] : ['#ffffff', team.light], shape: mat || e.gold ? 'star' : undefined, stroke: mat ? '#9c6a06' : undefined, speed: 160, size: mat ? 5 : 4, life: 0.6 });
        if (mat) g.ring(e.x, e.y - 8, 54, '#ffd780', { from: 8, width: 6 });
        g.callout(e.x, e.y - 52, e.label, team, { size: mat ? 26 : 21 });
        if (e.streak >= 3) g.callout(e.x, e.y - 90, e.streak >= 5 ? `EXTRA! EXTRA! ×${e.streak}` : `Streak ×${e.streak}`, team, { size: 18, color: '#ffd348', life: 1.4 });
      } else if (e.type === 'papers_oops') {
        g.puff(e.x, e.y, 16, { colors: ['#dff4ff', '#ffffff', '#9fd3ff'], shape: 'star', stroke: '#4b7aa8', speed: 170, size: 3.5, life: 0.6 });
        g.callout(e.x, e.y - 48, e.label, team, { size: 22, color: '#ffd3ca' });
      } else if (e.type === 'papers_miss') {
        g.puff(e.x, e.y, 8, { colors: ['#ffffff', '#e1e6ff'], speed: 90, size: 3.5, grav: 260, lift: 80, life: 0.5 });
        g.callout(e.x, e.y - 40, e.label, team, { size: 17, color: '#e6ecff' });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g, n = s.players.length, speed = speedAt(s.t);
    drawStreet(g, s);
    // Houses: set-back houses first.
    for (const far of [true, false]) {
      for (const h of s.houses) {
        if (h.far !== far) continue;
        const x = h.x - s.camX;
        if (x < -220 || x > g.w + 220) continue;
        drawHouse(g, s, h, x);
      }
    }
    for (const c of s.cracks) {
      const x = c.x - s.camX;
      if (x < -40 || x > g.w + 40) continue;
      drawCrack(ctx, x, c.y);
    }
    for (const h of s.houses) {
      if (h.snowman === null) continue;
      const x = h.x + h.snowman - s.camX;
      if (x > -60 && x < g.w + 60) drawSnowman(g, x, NEAR_Y - 2, h.frosty);
    }
    for (const q of s.landed) {
      const x = q.x - s.camX;
      if (x < -30 || x > g.w + 30) continue;
      drawPaper(ctx, x, q.y, 0.15, g.teams[s.players[q.owner].team]);
    }
    // Aim arrows.
    s.players.forEach((p, i) => {
      const team = g.teams[p.team], wx = s.camX + riderX(i, n);
      const ax = landingX(wx, speed, p.far) - s.camX, y = p.far ? FAR_Y : NEAR_Y;
      const bob = Math.sin(s.t * 6 + i) * 3;
      ctx.globalAlpha = p.cd > 0 ? 0.45 : 0.95;
      oval(ctx, ax, y + 2, 20, 6, team.color + '70');
      ctx.fillStyle = team.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ax, y - 6 + bob);
      ctx.lineTo(ax - 13, y - 26 + bob);
      ctx.lineTo(ax + 13, y - 26 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (p.far) g.text('LONG', ax, y - 38 + bob, { size: 12, color: '#fff', stroke: team.dark, strokeWidth: 4 });
    });
    // Riders.
    s.players.forEach((p, i) => drawRider(g, s, p, i));
    // Papers in flight.
    for (const q of s.papers) {
      const u = clamp((s.t - q.t0) / q.dur, 0, 1), team = g.teams[s.players[q.owner].team];
      const x = q.x0 + (q.landX - q.x0) * u - s.camX;
      const y1 = q.far ? FAR_Y : NEAR_Y, y = q.y0 + (y1 - q.y0) * u - (q.far ? 120 : 95) * 4 * u * (1 - u);
      drawPaper(ctx, x, y, s.t * 14 + q.owner, team);
    }
    // Notes.
    s.players.forEach((p, i) => {
      if (p.noteT <= 0) return;
      ctx.globalAlpha = clamp(p.noteT * 3, 0, 1);
      g.text(p.note, riderX(i, n) + 80, laneY(i, n) - 50, { size: 15, color: '#fff1d9', stroke: '#1a2238', strokeWidth: 4, align: 'left' });
      ctx.globalAlpha = 1;
    });
    drawHud(g, s);
    g.effects(dt);
  },
};

// ---------------------------------------------------------------------------
// Drawing

function drawStreet(g, s) {
  const { ctx } = g;
  if (!g.background('mg_papers_bg', '#f2b3a6')) {
    const sky = ctx.createLinearGradient(0, 0, 0, 330);
    sky.addColorStop(0, '#a98fe0');
    sky.addColorStop(1, '#ffc1a1');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, g.w, 330);
    ctx.fillStyle = '#b7b2d8';
    ctx.fillRect(0, 280, g.w, 54);
    ctx.fillStyle = '#e9e8fb';
    ctx.fillRect(0, 330, g.w, 194);
    ctx.fillStyle = '#3b3c46';
    ctx.fillRect(0, 524, g.w, 196);
  }
  // Curb and lane dashes scroll with the road.
  ctx.fillStyle = '#d8d6ee';
  ctx.fillRect(0, 520, g.w, 10);
  ctx.fillStyle = '#9b97c2';
  ctx.fillRect(0, 530, g.w, 3);
  const off = -(s.camX % 120);
  ctx.fillStyle = '#f2e6b8b0';
  for (let x = off; x < g.w + 120; x += 120) ctx.fillRect(x, 560, 56, 5);
  // Sidewalk slabs and lamp posts.
  ctx.strokeStyle = '#c9c6e6';
  ctx.lineWidth = 2;
  const slab = -(s.camX % 90);
  for (let x = slab; x < g.w + 90; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, 482);
    ctx.lineTo(x - 12, 518);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 482);
  ctx.lineTo(g.w, 482);
  ctx.stroke();
  const lamp = -(s.camX % 700) + 360;
  for (let x = lamp - 700; x < g.w + 100; x += 700) {
    g.box(x - 4, 352, 8, 150, 3, '#2f3242');
    g.box(x - 14, 340, 28, 18, 6, '#2f3242');
    circle(ctx, x, 352, 9, '#ffe9a8');
    ctx.globalAlpha = 0.25;
    circle(ctx, x, 356, 26, '#ffe9a8');
    ctx.globalAlpha = 1;
    for (let k = 0; k < 5; k++) g.box(x - 3, 380 + k * 22, 6, 11, 2, k % 2 ? '#ffffff' : '#e5484d');
  }
}

function drawHouse(g, s, h, x) {
  const { ctx } = g, { w, h: hh, base } = houseBox(h), art = g.image('mg_papers_house' + h.art);
  if (h.far) {
    // A snowy front yard with a little path.
    ctx.fillStyle = '#f6f4ff';
    ctx.beginPath();
    ctx.ellipse(x, base + 30, w * 0.62, 46, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#d9d5ef';
    ctx.beginPath();
    ctx.moveTo(x - 22, base);
    ctx.lineTo(x + 22, base);
    ctx.lineTo(x + 36, 478);
    ctx.lineTo(x - 36, 478);
    ctx.closePath();
    ctx.fill();
  }
  oval(ctx, x, base + 2, w * 0.52, 10, '#5b4f8a30');
  if (h.gold) {
    ctx.globalAlpha = 0.35 + 0.2 * Math.sin(s.t * 6);
    circle(ctx, x, base - hh * 0.5, w * 0.62, '#ffd348');
    ctx.globalAlpha = 1;
  }
  if (art) ctx.drawImage(art, x - w / 2, base - hh, w, hh);
  else {
    const body = ['#c0392b', '#2e6b5e', '#d98e2b'][h.art - 1];
    g.box(x - w * 0.44, base - hh * 0.62, w * 0.88, hh * 0.62, 6, body, '#5a2a1c', 2);
    ctx.fillStyle='#48182d48';
    for(let dy=14;dy<hh*.57;dy+=14)ctx.fillRect(x-w*.44,base-dy,w*.88,3);
    ctx.fillRect(x-w*.44,base-hh*.6,w*.88,16);
    g.box(x+w*.19,base-hh*.9,w*.09,hh*.27,2,body,'#421831',3);
    g.box(x+w*.18,base-hh*.93,w*.11,9,2,'#fff');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.52, base - hh * 0.58);
    ctx.lineTo(x, base - hh);
    ctx.lineTo(x + w * 0.52, base - hh * 0.58);
    ctx.closePath();
    ctx.fill();
    for (const side of [-1, 1]) g.box(x + side * w * 0.3 - w * 0.08, base - hh * 0.46, w * 0.16, hh * 0.16, 4, '#ffe7a3', '#5a2a1c', 2);
    for(const side of [-1,1]){
      const wx=x+side*w*.3;
      ctx.fillStyle='#5a2a1c';
      ctx.fillRect(wx-2,base-hh*.46,4,hh*.16);
      ctx.fillRect(wx-w*.08,base-hh*.39,w*.16,4);
      g.box(wx-w*.09,base-hh*.30,w*.18,6,3,'#fff');
    }
    for(let j=-6;j<=6;j++)circle(ctx,x+j*w*.067,base-hh*.55,4,['#ffef99','#54f6cd','#ff9da9'][(j+6)%3]);
    g.box(x - w * 0.09, base - hh * 0.36, w * 0.18, hh * 0.34, 6, '#7a4a2a', '#4a2a16', 2);
    g.box(x - w * 0.22, base - 12, w * 0.44, 12, 3, '#e8e4f8', '#a9a2cf', 1.5);
  }
  // Doormat glints so players know where the big points are.
  g.box(x - w * 0.065, base - 9, w * 0.13, 7, 3, '#c0392b', '#ffd780', 1.5);
  if (h.gold) {
    g.box(x - 58, base - hh - 30, 116, 26, 10, '#ffd780', '#9c6a06', 2);
    g.text('DOUBLE!', x, base - hh - 17, { size: 15, color: '#6b4b12' });
  }
  const delivered = s.players.filter((p) => p.delivered.includes(s.houses.indexOf(h)));
  delivered.forEach((p, k) => {
    const team = g.teams[p.team];
    circle(ctx, x - (delivered.length - 1) * 9 + k * 18, base - hh - 2 + (h.gold ? -36 : 0), 7, team.color);
    g.text('✓', x - (delivered.length - 1) * 9 + k * 18, base - hh - 2 + (h.gold ? -36 : 0), { size: 10, color: '#fff' });
  });
}

function drawCrack(ctx, x, y) {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (let k = 0; k < 6; k++) {
    const a = k * TAU / 6 + 0.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14);
    ctx.stroke();
  }
  circle(ctx, x, y, 3, '#ffffff');
}

function drawSnowman(g, x, y, knocked) {
  const { ctx } = g;
  oval(ctx, x, y + 2, 22, 6, '#5b4f8a30');
  circle(ctx, x, y - 16, 19, '#ffffff');
  circle(ctx, x, y - 44, 14, '#ffffff');
  ctx.strokeStyle = '#b9b4dc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y - 16, 19, 0, TAU);
  ctx.moveTo(x + 14, y - 44);
  ctx.arc(x, y - 44, 14, 0, TAU);
  ctx.stroke();
  g.box(x - 13, y - 33, 26, 6, 3, '#3b82f6');
  circle(ctx, x - 4, y - 47, 1.8, '#2b2b2b');
  circle(ctx, x + 4, y - 47, 1.8, '#2b2b2b');
  ctx.fillStyle = '#f08a24';
  ctx.beginPath();
  ctx.moveTo(x, y - 43);
  ctx.lineTo(x + 12, y - 41);
  ctx.lineTo(x, y - 39);
  ctx.fill();
  if (knocked) {
    g.box(x + 16, y - 10, 20, 8, 2, '#2b2b33');
    g.box(x + 19, y - 22, 14, 13, 2, '#2b2b33');
    ctx.strokeStyle = '#2b2b2b';
    ctx.beginPath();
    ctx.arc(x, y - 38, 4, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    g.box(x - 10, y - 60, 20, 6, 2, '#2b2b33');
    g.box(x - 7, y - 72, 14, 13, 2, '#2b2b33');
  }
}

function drawPaper(ctx, x, y, spin, team) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#f4f1e6';
  ctx.strokeStyle = '#8c8673';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-11, -5, 22, 10, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = team.color;
  ctx.fillRect(-2.5, -5, 5, 10);
  ctx.strokeStyle = '#b5af9a';
  ctx.beginPath();
  ctx.moveTo(-8, -1);
  ctx.lineTo(-4, -1);
  ctx.moveTo(4, 1);
  ctx.lineTo(8, 1);
  ctx.stroke();
  ctx.restore();
}

function drawBike(ctx, x, y, team, spin) {
  for (const wx of [-26, 26]) {
    circle(ctx, x + wx, y - 15, 15, '#1f232b');
    circle(ctx, x + wx, y - 15, 12, '#c9d0da');
    circle(ctx, x + wx, y - 15, 10.5, '#2a2f3a');
    ctx.strokeStyle = '#c9d0da';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) {
      const a = spin + k * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(x + wx + Math.cos(a) * 10, y - 15 + Math.sin(a) * 10);
      ctx.lineTo(x + wx - Math.cos(a) * 10, y - 15 - Math.sin(a) * 10);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 26, y - 15);
  ctx.lineTo(x - 4, y - 15);
  ctx.lineTo(x + 18, y - 38);
  ctx.lineTo(x - 10, y - 38);
  ctx.lineTo(x - 4, y - 15);
  ctx.moveTo(x + 26, y - 15);
  ctx.lineTo(x + 18, y - 38);
  ctx.lineTo(x + 16, y - 46);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#2b2f37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 47);
  ctx.lineTo(x + 22, y - 47);
  ctx.stroke();
  // Basket of rolled papers.
  g2box(ctx, x + 18, y - 52, 26, 16, '#a8683c');
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = '#f4f1e6';
    ctx.fillRect(x + 20 + k * 7, y - 58, 6, 8);
  }
}

function g2box(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = '#6d4021';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawRider(g, s, p, i) {
  const { ctx } = g, n = s.players.length, team = g.teams[p.team], ch = character(p.character);
  const x = riderX(i, n), y = laneY(i, n), pedal = s.t * 9 + i;
  oval(ctx, x, y + 2, 44, 7, '#14161f60');
  drawBike(ctx, x, y, team, pedal);
  const release=p.toss>0?Math.sin(Math.PI*clamp(p.toss/.25,0,1)):0;
  if(rider(g,p.character,x+13,y-47,52,.026*Math.sin(pedal)-release*.12)){
    // The nearest handlebar stays visible under the hand.
    circle(ctx,x+13,y-47,2.7,'#171427');
    circle(ctx,x+13,y-47,1.2,team.light);
    return;
  }
  g.character(x - 4, y - 22, p.character, p.team, {
    scale: 0.86 / Math.max(0.9, ch.size), pose: p.toss > 0 ? 'throw' : 'idle', progress: 1 - p.toss / 0.25, bob: Math.abs(Math.sin(pedal)) * 3,
  });
}

function drawHud(g, s) {
  const { ctx } = g, n = s.players.length;
  g.box(24, 18, 280, 42, 12, '#2a2350', '#ffd780');
  g.text('Flyer Run', 42, 39, { align: 'left', size: 21, color: '#fff1d9' });
  clock(g, duration - s.t);
  const left = s.houses.filter((h) => h.x > s.camX + 200).length;
  g.box(1030, 18, 226, 42, 12, '#2a2350', '#ffd780');
  g.text(`${left} house${left === 1 ? '' : 's'} to go`, 1143, 39, { size: 20, color: '#fff1d9' });
  const w = Math.min(300, (1232 - 14 * (n - 1)) / n), total = w * n + 14 * (n - 1), x0 = 640 - total / 2;
  s.players.forEach((p, i) => {
    const x = x0 + i * (w + 14), team = g.teams[p.team], name = character(p.character).name;
    g.box(x, 70, w, 46, 14, '#2a2350e0', team.light, 2);
    g.badge(p.character, team, x + 3, 73, 40);
    circle(ctx, x + 44, 103, 10, team.dark);
    g.text(String(i + 1), x + 44, 103, { size: 12, color: '#fff' });
    g.text(name, x + 59, 84, { maxWidth: w - 124, align: 'left', size: 17, color: '#fff' });
    g.text(`${p.bag} papers${p.streak >= 2 ? ` · streak ×${p.streak}` : ''}`, x + 59, 104, { maxWidth: w - 115, align: 'left', size: 12, color: p.streak >= 2 ? '#ffd348' : '#cfc9f2' });
    g.text(String(p.score), x + w - 16, 93, { align: 'right', size: 26, color: '#ffd348' });
  });
  if (s.t < 4) {
    ctx.globalAlpha = clamp(4 - s.t, 0, 1);
    g.box(370, 128, 540, 40, 14, '#2a2350d8', '#ffd780', 2);
    g.text('Toss when a porch reaches your arrow!', 640, 148, { size: 20, color: '#fff1d9' });
    ctx.globalAlpha = 1;
  }
}
