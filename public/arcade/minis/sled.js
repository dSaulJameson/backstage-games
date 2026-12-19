import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

const duration = 64;
const START_Y = 200, FINISH = 19800, END = FINISH + 1400;
const LEFT = 160, RIGHT = 1120, CRUISE = 345, TUCK = 460, BOOST = 180, LEAD_Y = 360, R = 18;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ORD = ['1st', '2nd', '3rd', '4th'];
const CRASH_LINES = ['TIMBER!', 'OOF!', 'SNOW FACE!', 'WHOOPS!', 'BONK!'];
const OB = { tree: 24, rock: 28 };

function buildCourse(rng) {
  const obstacles = [], gates = [], ramps = [];
  let y = 900, row = 0;
  const free = (x, yy, d = 80) => obstacles.every((o) => Math.hypot(o.x - x, o.y - yy) > d) &&
    ramps.every((r) => Math.hypot(r.x - x, r.y - yy) > d + 30) && gates.every((g) => Math.hypot(g.x - x, g.y - yy) > d + 40);
  while (y < FINISH - 500) {
    const progress = y / FINISH, kind = rng();
    const gap = 260 + rng() * 760;
    const count = 2 + Math.floor(rng() * (1.5 + progress * 2.5));
    if (row > 1 && kind < 0.22) {
      gates.push({ x: clamp(gap, LEFT + 110, RIGHT - 110), y });
    } else if (row > 2 && kind < 0.4) {
      const x = clamp(gap, LEFT + 120, RIGHT - 120);
      ramps.push({ x, y });
      obstacles.push({ x, y: y + 150, kind: 'rock' });
    }
    for (let k = 0, tries = 0; k < count && tries < 40; tries++) {
      const x = LEFT + 30 + rng() * (RIGHT - LEFT - 60), yy = y + (rng() - 0.5) * 120;
      if (Math.abs(x - gap) < 120 || !free(x, yy)) continue;
      obstacles.push({ x, y: yy, kind: rng() < 0.62 ? 'tree' : 'rock' });
      k++;
    }
    y += 250 + rng() * 110 - progress * 50;
    row++;
  }
  obstacles.sort((a, b) => a.y - b.y);
  return { obstacles, gates, ramps };
}

function look(team) {
  return { color: team.color, dark: team.dark };
}

export default {
  id: 'sled',
  name: 'Downhill Tour',
  host: null,
  blurb: 'Race downhill, dodge trees and grab boosts.',
  howTo: [
    'Steer left and right to dodge trees and rocks. Crashing spins you out!',
    'Hold A to tuck for speed (harder to steer). Zoom through gold flags and over jumps.',
  ],
  controls: { move: 'Steer', a: 'Hold to tuck' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const n = participants.length;
    return {
      t: 0, rng, events: [], finished: false, ranking: null, camY: START_Y - LEAD_Y, zoom: 1,
      finishers: 0, firstFinish: null, bumpCd: 0, ...buildCourse(rng),
      players: participants.map((p, i) => ({
        ...p, x: 640 + (i - (n - 1) / 2) * 170, y: START_Y, vx: 0, vy: 60, tuck: false, crash: 0, inv: 0,
        air: 0, boost: 0, zip: 0, slip: false, finishTime: null, place: 0, crashes: 0, flags: 0, jumps: 0,
        trail: [], trailT: 0, nextOb: 0, gate: 0, ramp: 0, steer: 0, lastZip: -9,
        ai: { think: 0, target: 640 + (i - (n - 1) / 2) * 170, tuck: false },
      })),
    };
  },

  step(s, inputs, dt) {
    s.t += dt;
    const lead = Math.max(...s.players.map((p) => Math.min(p.y, FINISH + 400)));
    const toScreen = (x, y) => ({ x: 640 + (x - 640) * s.zoom, y: (y - s.camY) * s.zoom });
    s.players.forEach((p, i) => {
      const input = inputs[i], done = p.finishTime !== null;
      p.crash = Math.max(0, p.crash - dt);
      p.inv = Math.max(0, p.inv - dt);
      p.boost = Math.max(0, p.boost - dt);
      p.zip = Math.max(0, p.zip - dt);
      const wasAir = p.air > 0;
      p.air = Math.max(0, p.air - dt);
      if (wasAir && p.air === 0) {
        p.vy += 60;
        const at = toScreen(p.x, p.y);
        s.events.push({ type: 'sled_land', x: at.x, y: at.y, team: p.team });
      }
      const mx = done || p.crash > 0 ? 0 : clamp(input.mx || 0, -1, 1);
      p.tuck = !done && p.crash === 0 && !!input.aHeld;
      // Slipstream: tucked in close behind someone.
      p.slip = !done && s.players.some((q) => q !== p && q.y > p.y + 30 && q.y < p.y + 260 && Math.abs(q.x - p.x) < 70);
      const catchUp = clamp((lead - p.y) / 2400, 0, 1) * 0.03;
      let target = (p.tuck ? TUCK : CRUISE) * (1 + catchUp + (p.slip ? 0.08 : 0)) + (p.boost > 0 ? BOOST : 0);
      if (done) target = Math.max(0, (END - 200 - p.y) * 0.8);
      if (p.crash > 0) target = 60;
      p.vy += clamp(target - p.vy, -320 * dt, (p.boost > 0 ? 500 : 230) * dt);
      const steer = p.air > 0 ? 120 : p.tuck ? 210 : 390;
      p.vx += (mx * steer - p.vx) * Math.min(1, dt * (p.air > 0 ? 1.5 : 7));
      if (p.crash > 0) p.vx *= Math.max(0, 1 - dt * 4);
      p.steer += (mx - p.steer) * Math.min(1, dt * 8);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < LEFT || p.x > RIGHT) {
        p.x = clamp(p.x, LEFT, RIGHT);
        p.vx = -p.vx * 0.3;
        p.vy *= 1 - dt * 3;
      }
      // Trees and rocks.
      while (p.nextOb < s.obstacles.length && s.obstacles[p.nextOb].y < p.y - 60) p.nextOb++;
      if (p.crash === 0 && p.inv === 0 && p.zip === 0) {
        for (let k = p.nextOb; k < s.obstacles.length && s.obstacles[k].y < p.y + 60; k++) {
          const o = s.obstacles[k];
          if (p.air > 0 && o.kind === 'rock') continue;
          const dx = p.x - o.x, dy = (p.y - o.y) * 1.4;
          if (Math.hypot(dx, dy) > OB[o.kind] + R) continue;
          p.crash = 0.95;
          p.inv = 1.6;
          p.crashes++;
          p.vy *= 0.3;
          p.vx = (dx >= 0 ? 1 : -1) * 160;
          p.air = 0;
          const at = toScreen(p.x, p.y);
          s.events.push({ type: 'sled_crash', x: at.x, y: at.y, team: p.team, kind: o.kind });
          break;
        }
      }
      // Boost flags and jumps.
      while (p.gate < s.gates.length && s.gates[p.gate].y < p.y - 20) {
        const gt = s.gates[p.gate++];
        if (Math.abs(gt.x - p.x) < 62 && p.crash === 0) {
          p.boost = 1.3;
          p.flags++;
          const at = toScreen(p.x, p.y);
          s.events.push({ type: 'sled_boost', x: at.x, y: at.y, team: p.team });
        }
      }
      while (p.ramp < s.ramps.length && s.ramps[p.ramp].y < p.y - 10) {
        const r = s.ramps[p.ramp++];
        if (Math.abs(r.x - p.x) < 58 && p.crash === 0 && p.air === 0) {
          p.air = 0.75;
          p.jumps++;
          const at = toScreen(p.x, p.y);
          s.events.push({ type: 'sled_jump', x: at.x, y: at.y, team: p.team });
        }
      }
      p.trailT -= dt;
      if (p.trailT <= 0) {
        p.trailT = 0.06;
        p.trail.push({ x: Math.round(p.x), y: Math.round(p.y), a: p.air > 0 ? 1 : 0 });
        if (p.trail.length > 16) p.trail.shift();
      }
      if (!done && p.y >= FINISH) {
        p.finishTime = s.t;
        p.place = ++s.finishers;
        if (s.firstFinish === null) s.firstFinish = s.t;
        const at = toScreen(p.x, p.y);
        s.events.push({ type: 'sled_finish', x: at.x, y: at.y, team: p.team, place: p.place });
      }
    });
    // Friendly bumps between sleds.
    s.bumpCd = Math.max(0, s.bumpCd - dt);
    for (let a = 0; a < s.players.length; a++) {
      for (let b = a + 1; b < s.players.length; b++) {
        const p = s.players[a], q = s.players[b];
        if (p.air > 0 || q.air > 0) continue;
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d >= 40 || d === 0) continue;
        const push = (40 - d) / 2, ux = dx / d, uy = dy / d;
        p.x -= ux * push;
        q.x += ux * push;
        p.y -= uy * push * 0.5;
        q.y += uy * push * 0.5;
        if (Math.abs(p.vx - q.vx) > 120 && s.bumpCd === 0) {
          s.bumpCd = 0.35;
          const at = toScreen((p.x + q.x) / 2, (p.y + q.y) / 2);
          s.events.push({ type: 'sled_bump', x: at.x, y: at.y });
        }
        const avg = (p.vx + q.vx) / 2;
        p.vx = avg - ux * 120;
        q.vx = avg + ux * 120;
      }
    }

    // Camera: chase the leader, zoom out when the pack spreads, zip anyone left behind.
    const front = Math.max(...s.players.map((p) => Math.min(p.y, FINISH + 300)));
    const racing = s.players.filter((p) => p.finishTime === null);
    const back = racing.length ? Math.min(...racing.map((p) => p.y)) : front;
    const zoom = clamp((LEAD_Y - 120) / Math.max(1, front - back + 20), 0.7, 1);
    s.zoom += (zoom - s.zoom) * Math.min(1, dt * (zoom < s.zoom ? 2.5 : 0.8));
    const camTarget = front - LEAD_Y / s.zoom;
    s.camY += (camTarget - s.camY) * Math.min(1, dt * 4);
    s.players.forEach((p) => {
      if (p.finishTime !== null || (p.y - s.camY) * s.zoom > 66) return;
      p.y = s.camY + 175 / s.zoom;
      p.vy = Math.max(p.vy, CRUISE * 0.8);
      p.crash = 0;
      p.air = 0;
      p.zip = 0.9;
      p.inv = 1.2;
      while (p.gate < s.gates.length && s.gates[p.gate].y < p.y) p.gate++;
      while (p.ramp < s.ramps.length && s.ramps[p.ramp].y < p.y) p.ramp++;
      if (s.t - p.lastZip > 4) {
        const at = toScreen(p.x, p.y);
        s.events.push({ type: 'sled_zip', x: at.x, y: at.y, team: p.team });
      }
      p.lastZip = s.t;
    });

    const allDone = s.players.every((p) => p.finishTime !== null);
    if (allDone || s.t >= duration - 1e-8 || (s.firstFinish !== null && s.t >= s.firstFinish + 9 - 1e-8)) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => p.finishTime === null ? [0, p.y] : [1, -p.finishTime], (p) =>
        p.finishTime === null ? `${Math.floor(clamp((p.y - START_Y) / (FINISH - START_Y), 0, 0.99) * 100)}% down the hill`
          : `Finished in ${p.finishTime.toFixed(2)}s${p.crashes === 0 ? ' · no crashes!' : ''}`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.ai;
    if (p.finishTime !== null) return {};
    m.think -= dt;
    const reach = 120 + Math.max(250, p.vy) * (0.35 + p.skill * 0.7);
    if (m.think <= 0) {
      m.think = 0.07 + (1 - p.skill) * 0.22;
      let best = p.x, bestCost = Infinity;
      for (let x = LEFT + 20; x <= RIGHT - 20; x += 24) {
        let cost = Math.abs(x - p.x) * 0.006 + Math.abs(x - 640) * 0.0008 - (Math.abs(x - m.target) < 40 ? 0.8 : 0);
        for (let k = p.nextOb; k < s.obstacles.length && s.obstacles[k].y < p.y + reach; k++) {
          const o = s.obstacles[k];
          if (o.y < p.y + 10) continue;
          const near = 1 - (o.y - p.y) / reach, d = Math.abs(o.x - x);
          // How far sideways the sled can get before it reaches this obstacle.
          const lat = 320 * (o.y - p.y) / Math.max(220, p.vy), px = p.x + clamp(x - p.x, -lat, lat);
          const dd = Math.min(d, Math.abs(o.x - px));
          if (dd < OB[o.kind] + R + 18 + p.skill * 16) cost += 3 + near * 4;
        }
        for (const q of s.players) {
          if (q !== p && q.y > p.y - 90 && q.y < p.y + 200 && Math.abs(q.x - x) < 56) cost += 1.4 * p.skill + 0.3;
        }
        for (const gt of s.gates) {
          if (gt.y > p.y + 30 && gt.y < p.y + reach && Math.abs(gt.x - x) < 40) cost -= 1.5 * p.skill;
        }
        for (const r of s.ramps) {
          if (r.y > p.y + 30 && r.y < p.y + reach && Math.abs(r.x - x) < 36) cost -= 1.2 * p.skill;
        }
        if (cost < bestCost) {
          bestCost = cost;
          best = x;
        }
      }
      m.target = best + (s.rng() - 0.5) * (1 - p.skill) * 90;
      const clear = s.obstacles.slice(p.nextOb, p.nextOb + 12).every((o) => o.y < p.y || o.y > p.y + reach * 0.9 || Math.abs(o.x - p.x) > 80);
      m.tuck = clear && Math.abs(m.target - p.x) < 40 && s.rng() < 0.35 + p.skill * 0.6;
    }
    return { mx: clamp((m.target - p.x) / 55, -1, 1), aHeld: m.tuck };
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team ?? 0];
      if (e.type === 'sled_crash') {
        g.puff(e.x, e.y - 10, 24, { colors: e.kind === 'tree' ? ['#ffffff', '#e3eefa', '#3e8a4f'] : ['#ffffff', '#e3eefa', '#7f8fa6'], speed: 220, size: 5, grav: 300, lift: 120, life: 0.7 });
        g.callout(e.x, e.y - 90, CRASH_LINES[Math.abs(Math.floor(e.x)) % CRASH_LINES.length], look(team), { size: 26 });
      } else if (e.type === 'sled_boost') {
        g.puff(e.x, e.y - 20, 18, { colors: ['#ffd780', '#ffffff', '#ff6b6b'], shape: 'star', stroke: '#9c6a06', speed: 170, size: 4.5, grav: 40, life: 0.6 });
        g.ring(e.x, e.y - 20, 60, '#ffd780', { from: 10, width: 6 });
        g.callout(e.x, e.y - 100, 'BOOST!', look(team), { size: 24, life: 0.9 });
      } else if (e.type === 'sled_jump') {
        g.puff(e.x, e.y, 10, { colors: ['#ffffff', '#dbe9f6'], speed: 120, size: 4, grav: 200, lift: 60, life: 0.5 });
        g.callout(e.x, e.y - 110, 'AIR TIME!', look(team), { size: 22, life: 0.9 });
      } else if (e.type === 'sled_land') {
        g.puff(e.x, e.y, 12, { colors: ['#ffffff', '#dbe9f6'], speed: 150, size: 4.5, grav: 300, lift: 90, life: 0.5 });
      } else if (e.type === 'sled_bump') {
        g.puff(e.x, e.y - 10, 8, { colors: ['#ffffff', '#ffd348'], shape: 'star', stroke: '#9c6a06', speed: 120, size: 3.5, life: 0.4 });
      } else if (e.type === 'sled_zip') {
        g.ring(e.x, e.y - 20, 60, team.color, { from: 8, width: 6, life: 0.5 });
        g.callout(e.x, e.y - 100, 'ZOOM! Catch up!', look(team), { size: 20 });
      } else if (e.type === 'sled_finish') {
        g.puff(e.x, e.y - 40, 30, { colors: ['#ffd780', '#ffffff', team.light], shape: 'star', stroke: '#9c6a06', speed: 230, size: 5.5, life: 0.9 });
        g.callout(e.x, e.y - 120, `${ORD[e.place - 1]} PLACE!`, look(team), { size: 32, life: 1.6 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g, z = s.zoom;
    ctx.save();
    ctx.translate(640 * (1 - z), 0);
    ctx.scale(z, z);
    ctx.translate(0, -s.camY);
    const top = s.camY - 20, bottom = s.camY + g.h / z + 40;
    const left = 640 - 660 / z, right = 640 + 660 / z;
    drawSlope(g, s, top, bottom, left, right);
    // Trails under everything.
    for (const p of s.players) {
      const team = g.teams[p.team];
      ctx.strokeStyle = team.color + '55';
      ctx.lineWidth = 4;
      for (const off of [-9, 9]) {
        ctx.beginPath();
        let pen = false;
        for (const q of p.trail) {
          if (q.a) { pen = false; continue; }
          if (pen) ctx.lineTo(q.x + off, q.y - 4);
          else ctx.moveTo(q.x + off, q.y - 4);
          pen = true;
        }
        if (pen && p.air === 0) ctx.lineTo(p.x + off, p.y - 4);
        ctx.stroke();
      }
    }
    // Finish line.
    if (FINISH > top - 200 && FINISH < bottom + 200) {
      for (let x = LEFT - 20, k = 0; x < RIGHT + 20; x += 20, k++) {
        ctx.fillStyle = k % 2 ? '#1d2a3c' : '#ffffff';
        ctx.fillRect(x, FINISH - 10, 20, 10);
        ctx.fillStyle = k % 2 ? '#ffffff' : '#1d2a3c';
        ctx.fillRect(x, FINISH, 20, 10);
      }
    }
    for (const r of s.ramps) if (r.y > top - 80 && r.y < bottom + 40) drawRamp(g, r, s.t);
    for (const gt of s.gates) if (gt.y > top - 80 && gt.y < bottom + 120) drawGateBase(g, gt, s.t);
    // Depth-sorted sprites.
    const items = [];
    for (const o of s.obstacles) if (o.y > top - 20 && o.y < bottom + 160) items.push({ y: o.y, o });
    for (const gt of s.gates) if (gt.y > top - 80 && gt.y < bottom + 120) items.push({ y: gt.y, gt });
    s.players.forEach((p, i) => items.push({ y: p.y, p, i }));
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.o) drawObstacle(g, it.o);
      else if (it.gt) drawGatePoles(g, it.gt, s.t);
      else drawSledder(g, s, it.p);
    }
    drawEdges(g, s, top, bottom);
    if (FINISH > top - 300 && FINISH < bottom + 300) {
      g.box(LEFT - 30, FINISH - 250, 16, 250, 4, '#c0392b', '#7a1f17', 2);
      g.box(RIGHT + 14, FINISH - 250, 16, 250, 4, '#c0392b', '#7a1f17', 2);
      g.box(500, FINISH - 300, 280, 60, 16, '#1d2a3c', '#ffd780', 4);
      g.text('FINISH', 640, FINISH - 270, { size: 40, color: '#ffd780' });
    }
    ctx.restore();

    // Name tags in screen space.
    const standings = [...s.players].sort((a, b) => (b.finishTime !== null) - (a.finishTime !== null) ||
      (a.finishTime ?? 0) - (b.finishTime ?? 0) || b.y - a.y);
    const tags = s.players.map((p) => {
      const name = character(p.character).name, w = 50 + name.length * 10;
      const x = 640 + (p.x - 640) * z, y = (p.y - s.camY) * z - (p.air > 0 ? 40 : 0) * z - 116 * z;
      return { p, name, w, tx: clamp(x, w / 2 + 4, g.w - w / 2 - 4), ty: clamp(y, 90, g.h - 30) };
    }).sort((a, b) => b.ty - a.ty);
    // Stack touching tags upwards so every name stays readable when sleds bunch up.
    for (let k = 1; k < tags.length; k++) {
      for (let j = 0; j < k; j++) {
        const a = tags[k], b = tags[j];
        if (Math.abs(a.tx - b.tx) < (a.w + b.w) / 2 + 4 && Math.abs(a.ty - b.ty) < 30) a.ty = b.ty - 32;
      }
    }
    for (const { p, name, w, tx, ty } of tags) {
      const team = g.teams[p.team];
      g.box(tx - w / 2, ty - 14, w, 28, 12, team.dark, team.light, 2);
      g.box(tx - w / 2 + 3, ty - 11, 34, 22, 9, team.light);
      g.text(ORD[standings.indexOf(p)], tx - w / 2 + 20, ty + 1, { size: 13, color: team.dark });
      g.text(name, tx + 17, ty + 1, { size: 16, color: '#fff' });
      if (p.slip && p.crash === 0) g.text('SLIPSTREAM', tx, ty - 24, { size: 13, color: '#bfe6ff', stroke: '#17324d', strokeWidth: 4 });
    }

    // HUD.
    g.box(24, 18, 200, 42, 12, '#1d2a3c', '#bfe6ff');
    g.text('Downhill Tour', 42, 39, { align: 'left', size: 22, color: '#eaf6ff' });
    clock(g, duration - s.t);
    const mapTop = 92, mapBottom = 560, mx = 1240;
    g.box(mx - 16, mapTop - 16, 32, mapBottom - mapTop + 32, 14, '#1d2a3cc8', '#bfe6ff', 2);
    ctx.fillStyle = '#8aa4bd';
    ctx.fillRect(mx - 2, mapTop, 4, mapBottom - mapTop);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k % 2 ? '#1d2a3c' : '#ffffff';
      ctx.fillRect(mx - 8 + k * 4, mapBottom - 2, 4, 6);
    }
    s.players.forEach((p) => {
      const f = clamp((p.y - START_Y) / (FINISH - START_Y), 0, 1), team = g.teams[p.team];
      circle(ctx, mx, mapTop + f * (mapBottom - mapTop), 10, team.dark);
      circle(ctx, mx, mapTop + f * (mapBottom - mapTop), 8, team.color);
    });
    if (s.firstFinish !== null && s.players.some((p) => p.finishTime === null)) {
      const left = Math.max(0, s.firstFinish + 9 - s.t);
      g.box(490, 72, 300, 40, 14, '#8e394bdd', '#ffd780', 2);
      g.text(`Finish within ${Math.ceil(left)}s!`, 640, 92, { size: 22, color: '#fff1d9' });
    }
    if (s.t < 3.5) {
      ctx.globalAlpha = clamp(3.5 - s.t, 0, 1);
      g.box(400, 76, 480, 44, 16, '#1d2a3cd0', '#bfe6ff', 2);
      g.text('Steer around trees · hold A to tuck', 640, 98, { size: 22, color: '#eaf6ff' });
      ctx.globalAlpha = 1;
    }
    g.effects(dt);
  },
};

// ---------------------------------------------------------------------------
// Drawing

const caches = new WeakMap();
function texture(g) {
  let c = caches.get(g.ctx);
  if (!c) {
    const cv = document.createElement('canvas');
    cv.width = 640;
    cv.height = 360;
    const x = cv.getContext('2d');
    x.fillStyle = '#eef5fc';
    x.fillRect(0, 0, 640, 360);
    for (let k = 0; k < 90; k++) {
      const a = Math.sin(k * 91.7) * 0.5 + 0.5, b = Math.sin(k * 37.3 + 2) * 0.5 + 0.5;
      x.fillStyle = k % 3 ? '#dfe9f5' : '#ffffff';
      x.beginPath();
      x.ellipse(a * 640, b * 360, 20 + (k % 7) * 9, 4 + (k % 4) * 2, 0, 0, Math.PI * 2);
      x.fill();
    }
    c = { tex: cv };
    caches.set(g.ctx, c);
  }
  return c.tex;
}

function drawSlope(g, s, top, bottom, left, right) {
  const { ctx } = g;
  const art = g.image('mg_sled_bg') || texture(g);
  const tw = 1280, th = 720;
  const r0 = Math.floor(top / th), r1 = Math.floor(bottom / th);
  const c0 = Math.floor(left / tw), c1 = Math.floor(right / tw);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      ctx.save();
      ctx.translate(c * tw + (c % 2 ? tw : 0), r * th + (r % 2 ? th : 0));
      ctx.scale(c % 2 ? -1 : 1, r % 2 ? -1 : 1);
      ctx.drawImage(art, 0, 0, tw + 1, th + 1);
      ctx.restore();
    }
  }
  // Deep snow outside the course.
  ctx.fillStyle = '#ffffff70';
  ctx.fillRect(left, top, LEFT - 34 - left, bottom - top);
  ctx.fillRect(RIGHT + 34, top, right - RIGHT - 34, bottom - top);
  ctx.fillStyle = '#9fb8d23a';
  ctx.fillRect(LEFT - 34, top, 6, bottom - top);
  ctx.fillRect(RIGHT + 28, top, 6, bottom - top);
}

const hash = (k) => {
  const v = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function drawEdges(g, s, top, bottom) {
  const gap = 110, first = Math.floor((top - 160) / gap);
  for (let k = first; k < first + (bottom - top) / gap + 4; k++) {
    for (const side of [0, 1]) {
      const h = hash(k * 2 + side);
      const y = k * gap + h * 40;
      const x = side ? RIGHT + 70 + h * 60 : LEFT - 70 - h * 60;
      drawObstacle(g, { x, y, kind: hash(k * 5 + side) < 0.8 ? 'tree' : 'rock' }, 0.9 + h * 0.4);
    }
    // Orange course markers.
    const y = k * gap + 30;
    for (const x of [LEFT - 24, RIGHT + 24]) {
      g.box(x - 2.5, y - 26, 5, 28, 2, '#f08a24');
      g.ctx.fillStyle = '#ffffff';
      g.ctx.fillRect(x - 2.5, y - 18, 5, 5);
    }
  }
}

function drawObstacle(g, o, scale = 1) {
  const { ctx } = g;
  const tree = o.kind === 'tree';
  const art = g.image(tree ? 'mg_sled_tree' : 'mg_sled_rock');
  oval(ctx, o.x + 6 * scale, o.y + 4, (tree ? 34 : 38) * scale, 11 * scale, '#6f86a840');
  if (art) {
    const h = (tree ? 128 : 66) * scale, w = h * art.naturalWidth / art.naturalHeight;
    ctx.drawImage(art, o.x - w / 2, o.y + 8 * scale - h, w, h);
    return;
  }
  if (tree) {
    g.box(o.x - 7 * scale, o.y - 22 * scale, 14 * scale, 24 * scale, 3, '#7a4a2a');
    for (let k = 0; k < 4; k++) {
      const w = (44 - k * 9) * scale, yb = o.y - (14 + k * 24) * scale, yt = yb - 38 * scale;
      ctx.fillStyle = '#2f7a45';
      ctx.beginPath();
      ctx.moveTo(o.x, yt);
      ctx.lineTo(o.x + w, yb);
      ctx.lineTo(o.x - w, yb);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(o.x, yt);
      ctx.lineTo(o.x + w * 0.4, yt + 15 * scale);
      ctx.lineTo(o.x - w * 0.4, yt + 15 * scale);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#7c8ba3';
    ctx.beginPath();
    ctx.ellipse(o.x, o.y - 18 * scale, 34 * scale, 26 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(o.x, o.y - 32 * scale, 30 * scale, 14 * scale, 0, Math.PI, 0);
    ctx.fill();
  }
}

function drawRamp(g, r, t) {
  const { ctx } = g;
  // A packed-snow kicker: the slope rises towards the lip on the downhill side.
  oval(ctx, r.x + 4, r.y + 16, 74, 16, '#5d7ba455');
  ctx.fillStyle = '#c9dcf0';
  ctx.beginPath();
  ctx.moveTo(r.x - 40, r.y - 78);
  ctx.quadraticCurveTo(r.x, r.y - 86, r.x + 40, r.y - 78);
  ctx.lineTo(r.x + 64, r.y);
  ctx.quadraticCurveTo(r.x, r.y + 8, r.x - 64, r.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(r.x - 34, r.y - 74);
  ctx.quadraticCurveTo(r.x, r.y - 80, r.x + 34, r.y - 74);
  ctx.lineTo(r.x + 52, r.y - 16);
  ctx.quadraticCurveTo(r.x, r.y - 8, r.x - 52, r.y - 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8fb3d9';
  ctx.beginPath();
  ctx.moveTo(r.x - 64, r.y);
  ctx.quadraticCurveTo(r.x, r.y + 8, r.x + 64, r.y);
  ctx.lineTo(r.x + 60, r.y + 12);
  ctx.quadraticCurveTo(r.x, r.y + 20, r.x - 60, r.y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 8);
  ctx.fillStyle = '#3b82f6';
  for (let k = 0; k < 2; k++) {
    const y = r.y - 66 + k * 24;
    ctx.beginPath();
    ctx.moveTo(r.x - 18, y);
    ctx.lineTo(r.x + 18, y);
    ctx.lineTo(r.x, y + 15);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const side of [-1, 1]) {
    const x = r.x + side * 60;
    g.box(x - 2, r.y - 34, 4, 34, 2, '#2f3242');
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(x, r.y - 34);
    ctx.lineTo(x + side * 18, r.y - 28);
    ctx.lineTo(x, r.y - 22);
    ctx.fill();
  }
}

function drawGateBase(g, gt, t) {
  const { ctx } = g;
  ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 6);
  ctx.fillStyle = '#ffd780';
  for (let x = gt.x - 52; x < gt.x + 52; x += 16) ctx.fillRect(x, gt.y - 3, 9, 6);
  ctx.globalAlpha = 1;
}

function drawGatePoles(g, gt, t) {
  const { ctx } = g;
  for (const side of [-1, 1]) {
    const x = gt.x + side * 62;
    oval(ctx, x + 4, gt.y + 2, 12, 4, '#6f86a850');
    for (let k = 0; k < 6; k++) g.box(x - 3.5, gt.y - 70 + k * 12, 7, 12, 1, k % 2 ? '#ffffff' : '#e5484d');
    const wave = Math.sin(t * 9 + side) * 5;
    ctx.fillStyle = '#ffc93c';
    ctx.strokeStyle = '#9c6a06';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, gt.y - 70);
    ctx.lineTo(x - side * 34, gt.y - 60 + wave);
    ctx.lineTo(x, gt.y - 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawSledder(g, s, p) {
  const { ctx } = g, team = g.teams[p.team], ch = character(p.character);
  const lift = p.air > 0 ? Math.sin((1 - p.air / 0.75) * Math.PI) * 34 : 0;
  const scale = (1 + lift / 140) * 1.28;
  oval(ctx, p.x, p.y + 6, 38 - lift * 0.25, 11 - lift * 0.1, '#43577a50');
  if (p.zip > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(s.t * 20));
  // Snow spray when carving or braking.
  if (p.air === 0 && Math.abs(p.vx) > 180 && p.crash === 0) {
    for (let k = 0; k < 6; k++) {
      const ph = (s.t * 3 + k / 6) % 1;
      ctx.globalAlpha = (1 - ph) * 0.8;
      circle(ctx, p.x - Math.sign(p.vx) * (16 + ph * 26), p.y - 4 - ph * 24 - (k % 2) * 6, 3 + ph * 5, '#ffffff');
    }
    ctx.globalAlpha = p.zip > 0 ? 0.7 : 1;
  }
  if (p.slip || p.boost > 0) {
    ctx.strokeStyle = p.boost > 0 ? '#ffd780c0' : '#bfe6ffb0';
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      const x = p.x - 24 + k * 16, len = 30 + ((s.t * 500 + k * 23) % 40);
      ctx.beginPath();
      ctx.moveTo(x, p.y - 70 - lift);
      ctx.lineTo(x, p.y - 70 - lift - len);
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(p.x, p.y - lift);
  ctx.scale(scale, scale);
  if (p.crash > 0) ctx.rotate((0.95 - p.crash) * 11);
  else ctx.rotate(p.steer * 0.22);
  // Toboggan seen from above and behind: the curl faces downhill (towards us).
  g.box(-24, -30, 48, 40, 12, '#a8683c', '#6d4021', 2);
  g.box(-18, -26, 36, 26, 9, team.color, team.dark, 1.5);
  ctx.strokeStyle = '#d9a46c';
  ctx.lineWidth = 2;
  for (const yy of [-22, -14, -6]) {
    ctx.beginPath();
    ctx.moveTo(-20, yy);
    ctx.lineTo(20, yy);
    ctx.stroke();
  }
  const pose = p.crash > 0 ? 'hit' : p.finishTime !== null ? 'cheer' : p.air > 0 ? 'jump' : p.tuck ? 'grab' : 'block';
  g.character(0, 0, p.character, p.team, {
    scale: 0.82 / Math.max(0.9, ch.size), pose, flip:p.steer<-.1, bob: p.air > 0 ? 0 : Math.abs(Math.sin(s.t * 14)) * 1.2,
  });
  // Front curl and rope cover the legs.
  g.box(-26, -6, 52, 16, 8, '#b5763f', '#6d4021', 2);
  ctx.fillStyle = '#c98a55';
  ctx.beginPath();
  ctx.ellipse(0, 4, 24, 5, 0, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = team.light;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.quadraticCurveTo(0, 12, 18, 0);
  ctx.stroke();
  if (p.crash > 0) {
    for (let k = 0; k < 3; k++) {
      const a = s.t * 7 + k * 2.1;
      g.text('★', Math.cos(a) * 26, -86 + Math.sin(a) * 8, { size: 16, color: '#ffd348', stroke: '#6b4b12', strokeWidth: 3 });
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
