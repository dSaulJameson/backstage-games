import { rankPlayers } from './session.js';
import { character, clock, oval, circle, rider } from './graphics.js';

const duration = 75;
const SEG = 16, START_X = 260, FINISH = 22400, END = FINISH + 2400;
const G = 1000, ACCEL = 470, MAX_V = 550, BOOST_V = 770, HOP_V = 380, ROT = 5.6;
const CLEAN = 0.9, PERFECT = 0.22, GROUND_Y = 540, LEAD_X = 760;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => (((a + Math.PI) % TAU) + TAU) % TAU - Math.PI;
const ORD = ['1st', '2nd', '3rd', '4th'];
const CRASH_LINES = ['WIPEOUT!', 'SNOW FACE!', 'OOF!', 'FACE PLANT!', 'TIMBER!'];
const LAND_LINES = { perfect: 'PERFECT!', backflip: 'BACKFLIP!', frontflip: 'FRONT FLIP!', clean: 'Nice landing', wobbly: 'Wobbly…' };

function groundAt(s, x) {
  const f = clamp(x, 0, END) / SEG, i = Math.min(s.ground.length - 2, Math.floor(f)), t = f - i;
  return s.ground[i] + (s.ground[i + 1] - s.ground[i]) * t;
}
const slopeAt = (s, x) => Math.atan2(groundAt(s, x + 10) - groundAt(s, x - 10), 20);
// Project each lane diagonally across the same physical track. Use the
// same origin for riders, particles, ramps, hazards and the finish line.
const laneOff = (i,n) => (i/(n-1)-.5)*Math.min(132,(n-1)*57);
const laneX = (i,n) => -laneOff(i,n)*1.67;

function buildTrack(rng) {
  const n = Math.ceil(END / SEG) + 2;
  const ground = new Array(n).fill(0);
  const ramps = [], obstacles = [], pads = [], signs = [];
  let x = 0, y = 0;
  const fill = (len, f) => {
    const i0 = Math.ceil(x / SEG), i1 = Math.min(n - 1, Math.floor((x + len) / SEG));
    for (let i = i0; i <= i1; i++) ground[i] = Math.round(f((i * SEG - x) / len) * 2) / 2;
    x += len;
  };
  const flat = (len) => { const y0 = y; fill(len, () => y0); };
  const rollers = () => {
    const k = 2 + Math.floor(rng() * 3), wl = 380 + rng() * 80, amp = 14 + rng() * 10, y0 = y;
    fill(k * wl, (t) => y0 - amp * (1 - Math.cos(t * k * TAU)) / 2);
  };
  const hill = () => {
    const len = 1000 + rng() * 500, h = 90 + rng() * 90, y0 = y;
    const y1 = clamp(y0 - y0 * 0.85 + (rng() - 0.5) * 120 - 40, -200, 200);
    fill(len, (t) => y0 + (y1 - y0) * t * t * (3 - 2 * t) - h * Math.sin(Math.PI * t));
    y = y1;
  };
  const obstacle = () => {
    flat(260 + rng() * 80);
    obstacles.push({ x: x + 120, kind: rng() < 0.5 ? 'hay' : 'snowman' });
    flat(560);
  };
  const pad = () => {
    flat(200);
    pads.push({ x0: x, x1: x + 120 });
    flat(420);
  };
  const ramp = (big) => {
    if (big) {
      flat(140);
      pads.push({ x0: x, x1: x + 120 });
      flat(260);
    } else flat(170 + rng() * 60);
    const rise = big ? 190 : 100 + rng() * 22, run = big ? 220 : 165, y0 = y;
    signs.push({ x: x - 110, big });
    ramps.push({ x0: x, x1: x + run, big });
    fill(run, (t) => y0 - rise * t);
    const top = y0 - rise, after = top + rise * (big ? 0.6 : 0.45), land = big ? 1100 : 680;
    const y1 = y0 + (big ? 150 : 45);
    fill(SEG, (t) => top + (after - top) * t);
    fill(land, (t) => after + (y1 - after) * (1 - (1 - t) * (1 - t)));
    y = y1;
    flat(140);
  };
  const table = () => {
    flat(170);
    const rise = 85, y0 = y;
    signs.push({ x: x - 110, big: false });
    ramps.push({ x0: x, x1: x + 150, big: false });
    fill(150, (t) => y0 - rise * t);
    flat(300);
    const top = y;
    fill(420, (t) => top + (rise + 30) * t * t * (3 - 2 * t));
    y = y0 + 30;
    flat(160);
  };

  flat(START_X + 640);
  const air = [() => ramp(false), table, () => ramp(true), () => ramp(false), table, () => ramp(true)];
  const ground2 = [rollers, hill, obstacle, pad, rollers, hill, obstacle];
  let k = 0;
  while (x < FINISH - 1700) {
    if (k === 0) rollers();
    else if (k === 1) ramp(false);
    else if (k % 2) air[Math.floor(rng() * air.length)]();
    else {
      const pick = y > 120 ? hill : ground2[Math.floor(rng() * ground2.length)];
      pick();
    }
    k++;
  }
  // Ease back to a flat finishing straight with one last boost.
  const yEnd = y;
  fill(500, (t) => yEnd * (1 - t * t * (3 - 2 * t)));
  y = 0;
  flat(120);
  pads.push({ x0: x, x1: x + 120 });
  flat(Math.max(200, END - x + SEG * 2));
  return { ground, ramps, obstacles, pads, signs };
}

function predictLanding(s, p) {
  let x = p.x, y = p.y, vx = p.vx, vy = p.vy, t = 0;
  for (let n = 0; n < 200; n++) {
    vy += G / 60;
    x += vx / 60;
    y += vy / 60;
    t += 1 / 60;
    if (y >= groundAt(s, x)) break;
  }
  return { x, slope: slopeAt(s, x), t };
}

export default {
  id: 'bike',
  name: 'Tour Bike Rally',
  host: null,
  blurb: 'Race a motorbike over snowy jumps.',
  howTo: [
    'Hold A for gas. In the air, lean with the stick so your wheels match the ground.',
    'Land flat for a boost, crash and you wipe out. Tap B to hop over hay and snowmen!',
  ],
  controls: { move: 'Lean in the air', a: 'Hold for gas', b: 'Hop' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const track = buildTrack(rng);
    const players = participants.map((p) => ({
      ...p, x: START_X, y: 0, v: 0, vx: 0, vy: 0, air: false, angle: 0, angVel: 0, spin: 0, airT: 0,
      crash: 0, wobble: 0, boost: 0, zip: 0, hopCd: 0, cheer: 0, dist: 0, gas: false,
      finishTime: null, place: 0, flips: 0, perfects: 0, crashes: 0, nextObs: 0, hitObs: -1, nextPad: 0,
      ai: { think: 0, lift: 0, mx: 0, hopFor: -1, willHop: false, hopAt: 0.25, plan: false, err: 0, flip: false },
    }));
    const s = {
      t: 0, rng, events: [], finished: false, ranking: null, finishers: 0, firstFinish: null,
      camX: START_X - 380, offY: GROUND_Y, zoom: 1, ...track, players,
    };
    s.offY = GROUND_Y - groundAt(s, START_X + 400);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    const n = s.players.length;
    const lead = Math.max(...s.players.map((p) => Math.min(p.x, FINISH + 600)));
    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.crash = Math.max(0, p.crash - dt);
      p.wobble = Math.max(0, p.wobble - dt);
      p.boost = Math.max(0, p.boost - dt);
      p.zip = Math.max(0, p.zip - dt);
      p.hopCd = Math.max(0, p.hopCd - dt);
      p.cheer = Math.max(0, p.cheer - dt);
      const done = p.finishTime !== null;
      const sx = () => (p.x - s.camX + laneX(i,n)) * s.zoom, sy = () => GROUND_Y + (p.y + s.offY + laneOff(i, n) - GROUND_Y) * s.zoom;
      p.gas = !done && p.crash === 0 && !!(input.aHeld || input.a);

      if (!p.air && input.b && p.hopCd === 0 && p.crash === 0 && !done) {
        const sa = slopeAt(s, p.x);
        p.air = true;
        p.vx = p.v * Math.cos(sa);
        p.vy = p.v * Math.sin(sa) - HOP_V;
        p.angVel = -1.4;
        p.spin = 0;
        p.airT = 0;
        p.hopCd = 0.75;
        s.events.push({ type: 'bike_hop', x: sx(), y: sy() });
      }

      if (!p.air) {
        const sa = slopeAt(s, p.x);
        const catchUp = clamp((lead - p.x) / 2400, 0, 1) * 0.09;
        const cap = (p.boost > 0 ? BOOST_V : MAX_V) * (1 + catchUp);
        let a = G * Math.sin(sa) * 0.36;
        if (p.crash > 0) a -= 520;
        else if (p.gas) a += p.v < cap ? ACCEL * (0.4 + 0.6 * (1 - p.v / cap)) : 0;
        else a -= done ? 260 : 150;
        if (p.v > cap) a -= 300;
        if (p.wobble > 0) a -= 260;
        p.v = clamp(p.v + a * dt, 0, 980);
        if (done && p.x > END - 900) p.v = Math.min(p.v, Math.max(0, (END - 300 - p.x) * 1.5));
        const vx = p.v * Math.cos(sa), vy = p.v * Math.sin(sa);
        const nx = p.x + vx * dt, gy = groundAt(s, nx);
        if (p.crash === 0 && p.v > 140 && gy > p.y + vy * dt + G * dt * dt + 0.6) {
          p.air = true;
          p.vx = vx;
          p.vy = vy;
          p.angVel = 0;
          p.spin = 0;
          p.airT = 0;
        } else {
          p.x = nx;
          p.y = gy;
          p.dist += p.v * dt;
          p.angle += wrap(slopeAt(s, nx) - p.angle) * Math.min(1, dt * 18);
        }
      }

      if (p.air) {
        p.airT += dt;
        p.vy += G * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.dist += Math.abs(p.vx) * dt;
        const mx = done ? 0 : clamp(input.mx || 0, -1, 1);
        const target = Math.abs(mx) > 0.2 ? mx * ROT : 0.5;
        p.angVel += (target - p.angVel) * Math.min(1, dt * 8);
        p.angle += p.angVel * dt;
        p.spin += p.angVel * dt;
        const gy = groundAt(s, p.x);
        if (p.y >= gy) {
          const sa = slopeAt(s, p.x), diff = wrap(p.angle - sa);
          const flips = Math.floor((Math.abs(p.spin) + 0.9) / TAU);
          const along = p.vx * Math.cos(sa) + p.vy * Math.sin(sa);
          p.air = false;
          p.y = gy;
          if (Math.abs(diff) > CLEAN) {
            p.crash = 1.15;
            p.crashes++;
            p.v = Math.max(0, along) * 0.25;
            p.angle = sa;
            s.events.push({ type: 'bike_crash', x: sx(), y: sy(), team: p.team });
          } else {
            p.v = clamp(along * (1 - Math.abs(diff) * 0.5), 0, 980);
            let kind = null;
            if (flips > 0) {
              p.flips += flips;
              p.boost = 1.9;
              p.v += 130;
              p.cheer = 0.9;
              kind = p.spin < 0 ? 'backflip' : 'frontflip';
            } else if (Math.abs(diff) < PERFECT && p.airT > 0.36) {
              p.perfects++;
              p.boost = Math.max(p.boost, 1.05);
              p.v += 70;
              p.cheer = 0.6;
              kind = 'perfect';
            } else if (p.airT > 0.36) kind = Math.abs(diff) < 0.5 ? 'clean' : 'wobbly';
            p.angle = sa + diff * 0.4;
            if (kind) s.events.push({ type: 'bike_land', kind, x: sx(), y: sy(), team: p.team, flips });
          }
          p.spin = 0;
        }
      }

      while (p.nextObs < s.obstacles.length && s.obstacles[p.nextObs].x < p.x - 26) p.nextObs++;
      const o = s.obstacles[p.nextObs];
      if (o && p.hitObs !== p.nextObs && Math.abs(o.x - p.x) < 26 && (!p.air || p.y > groundAt(s, o.x) - 40)) {
        p.hitObs = p.nextObs;
        p.v *= 0.45;
        p.vx *= 0.45;
        p.wobble = 0.55;
        s.events.push({ type: 'bike_bonk', x: (o.x - s.camX) * s.zoom, y: GROUND_Y + (groundAt(s, o.x) + s.offY + 4 - GROUND_Y) * s.zoom, kind: o.kind, team: p.team });
      }
      while (p.nextPad < s.pads.length && s.pads[p.nextPad].x1 < p.x) p.nextPad++;
      const pad = s.pads[p.nextPad];
      if (pad && !p.air && p.x >= pad.x0 && p.crash === 0) {
        p.nextPad++;
        p.boost = Math.max(p.boost, 1.2);
        p.v += 90;
        s.events.push({ type: 'bike_boost', x: sx(), y: sy(), team: p.team });
      }

      if (!done && p.x >= FINISH) {
        p.finishTime = s.t;
        p.place = ++s.finishers;
        p.cheer = 3;
        if (s.firstFinish === null) s.firstFinish = s.t;
        s.events.push({ type: 'bike_finish', x: sx(), y: sy(), team: p.team, place: p.place });
      }
    });

    // The camera chases the leader; anyone who falls off the back is zipped forward.
    const front = Math.max(...s.players.map((p) => Math.min(p.x, FINISH + 500)));
    const racing = s.players.filter((p) => p.finishTime === null);
    const back = racing.length ? Math.min(...racing.map((p) => p.x)) : front;
    const zoom = clamp((LEAD_X - 90) / Math.max(1, front - back), 0.68, 1);
    s.zoom += (zoom - s.zoom) * Math.min(1, dt * (zoom < s.zoom ? 2.5 : 0.8));
    const target = Math.max(START_X - 380, front - (LEAD_X-55) / s.zoom);
    s.camX += (target - s.camX) * Math.min(1, dt * 3.2);
    let sum = 0;
    for (let k = 0; k <= 8; k++) sum += groundAt(s, s.camX + (260 + k * 110) / s.zoom);
    s.offY += (GROUND_Y - sum / 9 - s.offY) * Math.min(1, dt * 2.4);
    s.players.forEach((p, i) => {
      if (p.finishTime !== null || (p.x - s.camX) * s.zoom > 148) return;
      p.x = s.camX + 190 / s.zoom;
      p.y = groundAt(s, p.x);
      p.air = false;
      p.crash = 0;
      p.angle = slopeAt(s, p.x);
      p.v = Math.max(p.v, 330);
      p.zip = 0.9;
      p.wobble = 0.35;
      s.events.push({ type: 'bike_zip', x: 190 + laneX(i,n)*s.zoom, y: GROUND_Y + (p.y + s.offY + laneOff(i, n) - GROUND_Y) * s.zoom, team: p.team });
    });

    const allDone = s.players.every((p) => p.finishTime !== null);
    if (allDone || s.t >= duration - 1e-8 || (s.firstFinish !== null && s.t >= s.firstFinish + 12 - 1e-8)) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => p.finishTime === null ? [0, p.x] : [1, -p.finishTime], (p) => {
        const tricks = p.flips ? ` · ${p.flips} flip${p.flips > 1 ? 's' : ''}` : p.perfects ? ` · ${p.perfects} perfect` : '';
        return p.finishTime === null ? `${Math.floor(clamp((p.x - START_X) / (FINISH - START_X), 0, 0.99) * 100)}% of the track${tricks}`
          : `Finished in ${p.finishTime.toFixed(2)}s${tricks}`;
      });
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], m = p.ai;
    if (p.finishTime !== null || p.crash > 0) return {};
    m.think -= dt;
    if (m.lift > 0) m.lift -= dt;
    else if (!p.air && s.rng() < dt * (1 - p.skill) * 0.4) m.lift = 0.2 + s.rng() * 0.35;
    const out = { aHeld: m.lift <= 0 };
    if (!p.air) {
      m.plan = false;
      const o = s.obstacles[p.nextObs];
      if (o && p.hitObs !== p.nextObs) {
        if (m.hopFor !== p.nextObs) {
          m.hopFor = p.nextObs;
          m.willHop = s.rng() < 0.3 + p.skill * 0.68;
          m.hopAt = 0.27 + (s.rng() - 0.5) * (1 - p.skill) * 0.26;
        }
        const t = (o.x - p.x) / Math.max(80, p.v);
        if (m.willHop && t < m.hopAt && t > 0.02 && p.hopCd === 0) out.b = true;
      }
      return out;
    }
    if (!m.plan) {
      m.plan = true;
      const land = predictLanding(s, p);
      m.err = (s.rng() - 0.5) * (1 - p.skill) * (1 - p.skill) * 2.2;
      m.flip = land.t > 1.3 && p.skill > 0.6 && s.rng() < (p.skill - 0.45) * 1.1;
      m.think = 0.05 + s.rng() * (1 - p.skill) * 0.25;
    }
    if (m.flip && p.spin > -TAU + 1.3) return { ...out, mx: -1 };
    if (m.think <= 0) {
      m.think = 0.05 + (1 - p.skill) * 0.15;
      const land = predictLanding(s, p);
      const error = wrap(land.slope + m.err - p.angle);
      m.mx = clamp(error * 2.6 / Math.max(0.25, land.t) * 0.5 - p.angVel * 0.12, -1, 1);
      if (Math.abs(error) < 0.08) m.mx = 0;
    }
    out.mx = m.mx;
    return out;
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team ?? 0];
      if (e.type === 'bike_land') {
        const big = e.kind === 'backflip' || e.kind === 'frontflip';
        if (e.kind === 'perfect' || big) {
          g.puff(e.x, e.y - 10, big ? 26 : 14, { colors: ['#ffd348', '#ffffff', team.light], shape: 'star', stroke: '#9c6a06', size: big ? 5.5 : 4.5, speed: 190, life: 0.7 });
          g.ring(e.x, e.y - 30, big ? 90 : 60, team.color, { from: 12, width: 7 });
        }
        g.puff(e.x - 20, e.y, 10, { colors: ['#ffffff', '#dbe9f6'], speed: 120, size: 4, grav: 260, lift: 90, life: 0.5 });
        if(g.me==null||g.me===e.team)g.callout(e.x, e.y - 184, LAND_LINES[e.kind], team, { size: big ? 34 : e.kind === 'perfect' ? 28 : 20, life: big ? 1.4 : 1 });
      } else if (e.type === 'bike_crash') {
        g.puff(e.x, e.y - 12, 26, { colors: ['#ffffff', '#e4f0fb', '#b9d3ea'], speed: 230, size: 5.5, grav: 380, lift: 160, life: 0.8 });
        g.callout(e.x, e.y - 110, CRASH_LINES[Math.abs(Math.floor(e.x)) % CRASH_LINES.length], team, { size: 28 });
      } else if (e.type === 'bike_bonk') {
        const hay = e.kind === 'hay';
        g.puff(e.x, e.y - 20, 18, { colors: hay ? ['#e9c46a', '#c99a3b', '#fff1b8'] : ['#ffffff', '#e5f1fb', '#f08a24'], speed: 200, size: 4, grav: 420, lift: 160, life: 0.7 });
        g.callout(e.x, e.y - 90, 'BONK!', team, { size: 26 });
      } else if (e.type === 'bike_boost') {
        g.puff(e.x - 30, e.y - 20, 12, { colors: ['#ff6b6b', '#ffffff', '#ffd166'], shape: 'star', stroke: null, speed: 160, size: 3.5, grav: 0, life: 0.45 });
        if(g.me==null||g.me===e.team)g.callout(e.x, e.y - 138, 'BOOST!', team, { size: 22, life: 0.8 });
      } else if (e.type === 'bike_hop') {
        g.puff(e.x - 10, e.y, 6, { colors: ['#ffffff', '#dbe9f6'], speed: 80, size: 3.5, grav: 200, lift: 60, life: 0.4 });
      } else if (e.type === 'bike_zip') {
        g.ring(e.x, e.y - 40, 70, team.color, { from: 8, width: 6, life: 0.5 });
        g.callout(e.x + 20, e.y - 120, 'ZOOM! Catch up!', team, { size: 20 });
      } else if (e.type === 'bike_finish') {
        g.puff(e.x, e.y - 50, 34, { colors: ['#ffd780', '#ffffff', team.light], shape: 'star', stroke: '#9c6a06', speed: 240, size: 5.5, life: 0.9 });
        g.callout(e.x, e.y - 130, `${ORD[e.place - 1]} PLACE!`, team, { size: 32, life: 1.6 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx } = g, n = s.players.length;
    drawScenery(g, s);
    drawTrack(g, s);

    const order = s.players.map((p,i)=>i).sort((a,b)=>Number(a===g.me)-Number(b===g.me));
    const standings = [...s.players].sort((a, b) => (b.finishTime !== null) - (a.finishTime !== null) ||
      (a.finishTime ?? 0) - (b.finishTime ?? 0) || b.x - a.x);
    const tags = [], z = s.zoom;
    ctx.save();
    ctx.translate(0, GROUND_Y * (1 - z));
    ctx.scale(z, z);
    for (const i of order) {
      const p = s.players[i];
      const x = p.x - s.camX + laneX(i,n), y = p.y + s.offY + laneOff(i, n);
      if (x < -120 || x > g.w / z + 120) continue;
      drawRider(g, s, p, x, y);
      tags.push({ p, x: x * z, y: GROUND_Y + (y - 104 * RS - GROUND_Y) * z - 12 });
    }
    ctx.restore();
    // A fixed leaderboard stays readable when all four riders are tied.
    for(const [place,p] of standings.entries()){
      const team=g.teams[p.team], mine=s.players[g.me]===p
      const w=237,y=92+place*43
      g.box(24,y-19,w,39,7,mine?'#ffe687':'#11162bf0',team.color,2)
      g.box(27,y-16,43,33,5,team.dark)
      g.text(ORD[place],48,y,{size:16,color:team.light})
      g.badge(p.character,team,74,y-17,34)
      g.text(character(p.character).name,117,y,{size:17,align:'left',color:mine?'#14142a':'#fff'})
      if(p.finishTime!==null)g.text('✓',245,y,{size:15,color:team.color})
    }
    for(const t of tags) {
      const mine=t.p===s.players[g.me]
      if(!mine)continue
      const w=72
      const x=clamp(t.x,46,g.w-64),y=clamp(t.y-6,102,670)
      g.box(x-w/2,y-14,w,28,6,'#151728','#ffcd3a',2)
      g.text('P'+(g.me+1)+'  YOU',x,y,{size:16,color:'#ffda59'})
      if (t.p.air && t.p.finishTime === null && t.p.crash === 0 && t.p.airT > 0.12) {
        // A traffic light for the landing: green is level with the ground below.
        const land = predictLanding(s, t.p), ok = Math.abs(wrap(t.p.angle - land.slope));
        const good = ok < PERFECT ? '#3ccf6e' : ok < 0.5 ? '#f2c94c' : '#e5484d';
        circle(ctx, x + w / 2 + 12, y, 13, '#132a3d');
        circle(ctx, x + w / 2 + 12, y, 10, good);
        g.text(ok < PERFECT ? '✓' : ok < CLEAN ? '~' : '!', x + w / 2 + 12, y + 1, { size: 14, color: '#132a3d' });
      }
    }

    // HUD.
    g.box(24, 18, 300, 42, 12, '#1d2a3c', '#f2d49b');
    g.text('Tour Bike Rally', 42, 39, { align: 'left', size: 21, color: '#fff1d6' });
    clock(g, duration - s.t);
    const mx0 = 790, mx1 = 1238;
    g.box(mx0 - 18, 18, mx1 - mx0 + 36, 42, 12, '#1d2a3cd8', '#f2d49b');
    ctx.fillStyle = '#8aa4bd';
    ctx.fillRect(mx0, 38, mx1 - mx0, 4);
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = k % 2 ? '#1d2a3c' : '#ffffff';
      ctx.fillRect(mx1 - 2, 28 + k * 4, 6, 4);
      ctx.fillStyle = k % 2 ? '#ffffff' : '#1d2a3c';
      ctx.fillRect(mx1 + 4, 28 + k * 4, 6, 4);
    }
    s.players.forEach((p, i) => {
      const f = clamp((p.x - START_X) / (FINISH - START_X), 0, 1), x = mx0 + f * (mx1 - mx0);
      const team = g.teams[p.team];
      circle(ctx, x, 40 + (i - (n - 1) / 2) * 3, 9, team.dark);
      circle(ctx, x, 40 + (i - (n - 1) / 2) * 3, 7, team.color);
    });
    if (s.firstFinish !== null && s.players.some((p) => p.finishTime === null)) {
      const left = Math.max(0, s.firstFinish + 12 - s.t);
      g.box(490, 72, 300, 40, 14, '#8e394bdd', '#ffd780', 2);
      g.text(`Finish within ${Math.ceil(left)}s!`, 640, 92, { size: 22, color: '#fff1d9' });
    }
    if (s.t < 3.5) {
      ctx.globalAlpha = clamp(3.5 - s.t, 0, 1);
      g.box(410, 76, 460, 44, 16, '#1d2a3cd0', '#f2d49b', 2);
      g.text('Hold gas! Lean to land flat!', 640, 98, { size: 22, color: '#fff1d6' });
      ctx.globalAlpha = 1;
    }
    g.effects(dt);
  },
};

// ---------------------------------------------------------------------------
// Drawing

const caches = new WeakMap();
function cache(ctx) {
  let c = caches.get(ctx);
  if (!c) {
    c = {};
    caches.set(ctx, c);
  }
  return c;
}

function fallbackSky(g) {
  const c = cache(g.ctx);
  if (!c.sky) {
    const cv = document.createElement('canvas');
    cv.width = g.w;
    cv.height = g.h;
    const x = cv.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 400);
    sky.addColorStop(0, '#5f86b8');
    sky.addColorStop(1, '#d9e8f5');
    x.fillStyle = sky;
    x.fillRect(0, 0, g.w, g.h);
    x.fillStyle = '#9fb6d2';
    x.beginPath();
    x.moveTo(0, 360);
    for (let px = 0; px <= g.w; px += 40) x.lineTo(px, 300 - Math.abs(Math.sin(px * 0.006) * 120) - Math.sin(px * 0.017) * 30);
    x.lineTo(g.w, 400);
    x.lineTo(0, 400);
    x.fill();
    x.fillStyle = '#ffffff';
    x.fillRect(0, 396, g.w, g.h - 396);
    c.sky = cv;
  }
  g.ctx.drawImage(c.sky, 0, 0);
}

const hash = (k) => {
  const v = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function pine(ctx, x, y, h, dark, light) {
  ctx.fillStyle = '#5b4030';
  ctx.fillRect(x - h * 0.05, y - h * 0.18, h * 0.1, h * 0.18);
  for (let k = 0; k < 3; k++) {
    const top = y - h * (0.35 + k * 0.25) - h * 0.15, w = h * (0.42 - k * 0.1), base = y - h * (0.12 + k * 0.24);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + w, base);
    ctx.lineTo(x - w, base);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + w * 0.45, top + (base - top) * 0.45);
    ctx.lineTo(x - w * 0.45, top + (base - top) * 0.45);
    ctx.closePath();
    ctx.fill();
  }
}

function drawScenery(g, s) {
  const { ctx } = g;
  if (!g.background('mg_bike_bg', '#9fbbd6')) fallbackSky(g);
  // Two parallax ridges of snowy hills with pines.
  const layers = [
    { k: 0.22, base: 418, amp: 26, fill: '#e2dcf7', tree: ['#8a83bd', '#f1eefc'], gap: 150, size: 46 },
    { k: 0.45, base: 448, amp: 34, fill: '#eeeafc', tree: ['#4f6b78', '#f7f5ff'], gap: 230, size: 70 },
  ];
  for (const L of layers) {
    const shift = s.camX * L.k, lift = (s.offY - GROUND_Y) * L.k * 0.5;
    const yAt = (px) => L.base + lift + Math.sin((px + shift) / 260) * L.amp + Math.sin((px + shift) / 97) * L.amp * 0.35;
    ctx.fillStyle = L.fill;
    ctx.beginPath();
    ctx.moveTo(0, g.h);
    for (let px = 0; px <= g.w + 20; px += 20) ctx.lineTo(px, yAt(px));
    ctx.lineTo(g.w, g.h);
    ctx.closePath();
    ctx.fill();
    const first = Math.floor(shift / L.gap) - 1;
    for (let k = first; k < first + g.w / L.gap + 3; k++) {
      if (hash(k + L.k * 100) < 0.35) continue;
      const px = k * L.gap - shift + hash(k * 3.1) * L.gap * 0.6;
      pine(ctx, px, yAt(px) + 6, L.size * (0.7 + hash(k * 7.7) * 0.6), L.tree[0], L.tree[1]);
    }
  }
}

function drawTrack(g, s) {
  const { ctx } = g, n = s.players.length, z = s.zoom;
  const vw = g.w / z, vh = (g.h - GROUND_Y * (1 - z)) / z + 4;
  const c = cache(ctx);
  ctx.save();
  ctx.translate(0, GROUND_Y * (1 - z));
  ctx.scale(z, z);
  const pts = [];
  for (let sx = -144; sx <= vw + 144; sx += 16) pts.push([sx, groundAt(s, s.camX + sx) + s.offY]);
  // Back snow bank and fence.
  ctx.fillStyle = '#ebe6fb';
  ctx.beginPath();
  ctx.moveTo(-32, vh);
  for (const [x, y] of pts) ctx.lineTo(x, y - 96);
  ctx.lineTo(vw + 32, vh);
  ctx.fill();
  const postGap = 150, firstPost = Math.floor((s.camX - 40) / postGap);
  ctx.strokeStyle = '#a05a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let k = firstPost; k < firstPost + vw / postGap + 3; k++) {
    const wx = k * postGap, x = wx - s.camX, y = groundAt(s, wx) + s.offY - 100;
    if (k === firstPost) ctx.moveTo(x, y - 14);
    else ctx.lineTo(x, y - 14);
  }
  ctx.stroke();
  for (let k = firstPost; k < firstPost + vw / postGap + 3; k++) {
    const wx = k * postGap, x = wx - s.camX, y = groundAt(s, wx) + s.offY - 96;
    g.box(x - 3, y - 26, 6, 28, 2, '#8a4b2f');
    circle(g.ctx, x, y - 27, 4, '#ffffff');
  }
  // Ramp signs.
  for (const sign of s.signs) {
    const x = sign.x - s.camX;
    if (x < -80 || x > vw + 80) continue;
    const y = groundAt(s, sign.x) + s.offY - 96;
    g.box(x - 3, y - 54, 6, 54, 2, '#6d4a33');
    g.box(x - 30, y - 82, 60, 32, 8, sign.big ? '#e5484d' : '#f0a81c', '#ffffff', 2);
    g.text(sign.big ? 'BIG AIR' : 'JUMP', x, y - 66, { size: sign.big ? 12 : 14, color: '#fff' });
  }
  // Riding surface.
  ctx.fillStyle = '#dcd5f3';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1] - 86);
  for (const [x, y] of pts) ctx.lineTo(x, y - 86);
  for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(pts[k][0], pts[k][1] + 86);
  ctx.closePath();
  ctx.fill();
  // Draw each lane on the same incline, including the start/finish markings.
  for (let lane=0;lane<n;lane++){
    ctx.save()
    ctx.translate(laneX(lane,n),laneOff(lane,n)-6)
    // Wooden ramps.
    for (const r of s.ramps) {
      const x0 = r.x0 - s.camX, x1 = r.x1 - s.camX;
      if (x1 < -150 || x0 > vw + 150) continue;
      const y0 = groundAt(s, r.x0) + s.offY, y1 = groundAt(s, r.x1) + s.offY;
      ctx.fillStyle = '#a8683c';
      ctx.beginPath();
      ctx.moveTo(x0, y0 - 22);
      ctx.lineTo(x1, y1 - 22);
      ctx.lineTo(x1, y1 + 36);
      ctx.lineTo(x1, y0 + 36);
      ctx.lineTo(x0, y0 + 36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7d4826';
      ctx.fillRect(x1 - 8, y1 - 22, 8, y0 - y1 + 58);
      ctx.strokeStyle = '#c98a55';
      ctx.lineWidth = 2;
      for (let k = 1; k < 6; k++) {
        ctx.beginPath();
        ctx.moveTo(x0, y0 - 22 + k * 10);
        ctx.lineTo(x1 - 8, y1 - 22 + k * 10 + (y0 - y1) * (k * 10 / 58) * 0);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffe9c9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, y0 - 22);
      ctx.lineTo(x1, y1 - 22);
      ctx.stroke();
    }
    // Tyre ruts for each lane.
    ctx.lineWidth = 2;
    {
      ctx.strokeStyle = '#bfb5e0';
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y + 7) : ctx.moveTo(x, y + 7)));
      ctx.stroke();
    }
    // Boost pads.
    for (const pad of s.pads) {
      const x0 = pad.x0 - s.camX;
      if (x0 > vw + 116 || x0 + 130 < -116) continue;
      for (let k = 0; k < 3; k++) {
        const x = x0 + 18 + k * 38, y = groundAt(s, pad.x0 + 18 + k * 38) + s.offY + 7;
        const pulse = 0.65 + 0.35 * Math.sin(s.t * 10 - k);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = k % 2 ? '#ffffff' : '#e5484d';
        ctx.beginPath();
        ctx.moveTo(x - 12, y - 18);
        ctx.lineTo(x + 8, y);
        ctx.lineTo(x - 12, y + 18);
        ctx.lineTo(x - 4, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Start and finish lines.
    for (const [wx, label] of [[START_X + 30, 'START'], [FINISH, 'FINISH']]) {
      const x = wx - s.camX;
      if (x < -160 || x > vw + 160) continue;
      const y = groundAt(s, wx) + s.offY;
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = k % 2 ? '#1d2a3c' : '#ffffff';
        ctx.fillRect(x - 6, y - 22 + k * 9.6, 6, 9.6);
        ctx.fillStyle = k % 2 ? '#ffffff' : '#1d2a3c';
        ctx.fillRect(x, y - 22 + k * 9.6, 6, 9.6);
      }
      if (label === 'FINISH' && lane===0) {
        g.box(x - 70, y - 220, 12, 200, 4, '#c0392b', '#7a1f17', 2);
        g.box(x + 58, y - 214, 12, 250, 4, '#c0392b', '#7a1f17', 2);
        g.box(x - 82, y - 250, 164, 46, 12, '#1d2a3c', '#ffd780', 3);
        g.text('FINISH', x, y - 227, { size: 28, color: '#ffd780' });
      }
    }
    // Obstacles.
    for (const o of s.obstacles) {
      const x = o.x - s.camX;
      if (x < -170 || x > vw + 170) continue;
      ctx.save();
      ctx.translate(x, groundAt(s, o.x) + s.offY + 4);
      ctx.scale(.93, .93);
      drawObstacle(g, o.kind);
      ctx.restore();
    }
    ctx.restore()
  }
  // Front snow bank with a soft lip.
  if (!c.front) {
    c.front = ctx.createLinearGradient(0, 380, 0, 720);
    c.front.addColorStop(0, '#fbf9ff');
    c.front.addColorStop(1, '#d6cdf2');
  }
  ctx.fillStyle = c.front;
  ctx.beginPath();
  ctx.moveTo(-32, vh);
  for (const [x, y] of pts) ctx.lineTo(x, y + 85);
  ctx.lineTo(vw + 32, vh);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y + 85) : ctx.moveTo(x, y + 85)));
  ctx.stroke();
  ctx.strokeStyle = '#c4b9e6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y + 89) : ctx.moveTo(x, y + 89)));
  ctx.stroke();
  ctx.restore();
}

function drawObstacle(g, kind) {
  const { ctx } = g, x = 0, y = 0;
  {
    oval(ctx, x, y + 8, 30, 7, '#9fb3c855');
    if (kind === 'hay') {
      g.box(x - 24, y - 30, 48, 36, 9, '#e0b453', '#9c7124', 2);
      ctx.strokeStyle = '#b98a2e';
      ctx.lineWidth = 2;
      for (const k of [-10, 0, 10]) {
        ctx.beginPath();
        ctx.moveTo(x + k, y - 28);
        ctx.lineTo(x + k, y + 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(x, y - 30, 24, 6, 0, Math.PI, 0);
      ctx.fill();
    } else {
      circle(ctx, x, y - 14, 18, '#ffffff');
      circle(ctx, x, y - 40, 13, '#ffffff');
      ctx.strokeStyle = '#a9c3dc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y - 14, 18, 0, TAU);
      ctx.moveTo(x + 13, y - 40);
      ctx.arc(x, y - 40, 13, 0, TAU);
      ctx.stroke();
      g.box(x - 13, y - 31, 26, 6, 3, '#e5484d');
      circle(ctx, x - 4, y - 43, 1.8, '#2b2b2b');
      circle(ctx, x + 4, y - 43, 1.8, '#2b2b2b');
      ctx.fillStyle = '#f08a24';
      ctx.beginPath();
      ctx.moveTo(x - 2, y - 39);
      ctx.lineTo(x - 13, y - 37);
      ctx.lineTo(x - 2, y - 36);
      ctx.fill();
      g.box(x - 10, y - 60, 20, 8, 2, '#2b2b33');
      g.box(x - 7, y - 72, 14, 14, 2, '#2b2b33');
    }
  }
}

function wheel(ctx, x, y, r, spin) {
  circle(ctx, x, y, r, '#1f232b');
  ctx.strokeStyle = '#3a404c';
  ctx.lineWidth = 2;
  for (let k = 0; k < 10; k++) {
    const a = spin + k * TAU / 10;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1));
    ctx.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  circle(ctx, x, y, r - 5, '#aeb9c6');
  circle(ctx, x, y, r - 7, '#3a404c');
  ctx.strokeStyle = '#d7dee7';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 6; k++) {
    const a = spin + k * TAU / 6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    ctx.stroke();
  }
  circle(ctx, x, y, 3.5, '#e8edf3');
}

function pennant(ctx, x, y, team, t) {
  ctx.strokeStyle = '#2b2f37';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 6, y - 52);
  ctx.stroke();
  const wave = Math.sin(t * 14) * 4;
  ctx.fillStyle = team.color;
  ctx.strokeStyle = team.dark;
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 52);
  ctx.quadraticCurveTo(x - 20, y - 50 + wave, x - 34, y - 44 + wave);
  ctx.lineTo(x - 5, y - 36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawMoto(g, team, spin, boost, t) {
  const ctx = g.ctx, art = g.image('mg_bike_moto');
  if (boost) {
    for (let k = 0; k < 3; k++) {
      const len = 26 + 12 * Math.sin(t * 40 + k * 2);
      ctx.fillStyle = k === 0 ? '#ffd166' : k === 1 ? '#ff8c42' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-46, -27 + k * 3);
      ctx.lineTo(-46 - len * (1 - k * 0.25), -24 + k * 2);
      ctx.lineTo(-46, -20);
      ctx.fill();
    }
  }
  if (art) {
    const w = 124, h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, -w / 2, -h + 2, w, h);
    pennant(ctx, -50, -52, team, t);
    return;
  }
  pennant(ctx, -46, -50, team, t);
  wheel(ctx, -36, -17, 17, spin);
  wheel(ctx, 38, -17, 17, spin);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3b4250';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-36, -17);
  ctx.lineTo(-6, -28);
  ctx.stroke();
  ctx.strokeStyle = '#cfd8e2';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(38, -17);
  ctx.lineTo(23, -54);
  ctx.stroke();
  ctx.strokeStyle = '#dfe6ee';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-6, -22);
  ctx.quadraticCurveTo(-30, -18, -48, -30);
  ctx.stroke();
  ctx.lineCap = 'butt';
  g.box(-16, -38, 30, 22, 6, '#5d6573', '#2c313a', 2);
  ctx.strokeStyle = '#8b94a3';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(-12, -32 + k * 5);
    ctx.lineTo(10, -32 + k * 5);
    ctx.stroke();
  }
  // Tank and frame in team colours.
  ctx.fillStyle = team.color;
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-26, -40);
  ctx.quadraticCurveTo(-6, -50, 20, -54);
  ctx.quadraticCurveTo(30, -50, 26, -40);
  ctx.quadraticCurveTo(6, -34, -20, -33);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff70';
  ctx.beginPath();
  ctx.ellipse(4, -47, 10, 3, -0.2, 0, TAU);
  ctx.fill();
  g.box(-44, -48, 34, 9, 4, '#23262e');
  // Fenders.
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-36, -17, 21, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(38, -17, 21, Math.PI * 1.25, Math.PI * 1.75);
  ctx.stroke();
  // Handlebar and headlight.
  ctx.strokeStyle = '#2b2f37';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(23, -54);
  ctx.lineTo(16, -64);
  ctx.stroke();
  circle(ctx, 31, -46, 6, '#2b2f37');
  circle(ctx, 32, -46, 4.5, '#fff6c0');
  g.box(18, -38, 16, 13, 3, '#ffffff', team.dark, 1.5);
}

const RS = 1.08;
function drawRider(g, s, p, x, y) {
  const { ctx } = g;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(RS, RS);
  drawRiderAt(g, s, p, 0, 0);
  ctx.restore();
}

function drawRiderAt(g, s, p, x, y) {
  const { ctx } = g, team = g.teams[p.team], ch = character(p.character);
  const spin = p.dist / 17;
  oval(ctx, x, Math.min(2, (groundAt(s, p.x) - p.y) / RS + 2), 46, 7, '#5e5a9f40');
  // Snow spray behind the back wheel while on the gas.
  if (!p.air && p.gas && p.v > 80) {
    for (let k = 0; k < 7; k++) {
      const ph = (s.t * 3.2 + k / 7) % 1, r = 3 + ph * 7;
      ctx.globalAlpha = (1 - ph) * 0.8;
      circle(ctx, x - 50 - ph * 50 - (k % 3) * 6, y - 4 - ph * 26 - (k % 2) * 8, r, '#ffffff');
    }
    ctx.globalAlpha = 1;
  }
  if (p.boost > 0 || p.zip > 0) {
    ctx.strokeStyle = p.zip > 0 ? '#ffffffb0' : team.light + 'c0';
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      const yy = y - 20 - k * 16, len = 40 + ((s.t * 400 + k * 37) % 60);
      ctx.beginPath();
      ctx.moveTo(x - 60, yy);
      ctx.lineTo(x - 60 - len, yy);
      ctx.stroke();
    }
  }
  if (p.crash > 0) {
    const t = 1.15 - p.crash;
    ctx.save();
    ctx.translate(x + t * 30, y);
    ctx.rotate(p.angle - 0.5 - t * 0.2);
    drawMoto(g, team, spin, false, s.t);
    ctx.restore();
    const rx = x + 40 + t * 90, ry = y - Math.sin(Math.min(1, t / 0.9) * Math.PI) * 70;
    g.character(rx, ry, p.character, p.team, { scale: 0.72 / Math.max(0.9, ch.size), pose: 'hit', tilt: t * 9 });
    for (let k = 0; k < 3; k++) {
      const a = s.t * 6 + k * TAU / 3;
      g.text('★', rx + Math.cos(a) * 26, ry - 70 + Math.sin(a) * 8, { size: 16, color: '#ffd348', stroke: '#6b4b12', strokeWidth: 3 });
    }
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  if (p.wobble > 0) ctx.rotate(Math.sin(s.t * 40) * 0.08);
  drawMoto(g, team, spin, p.boost > 0, s.t);
  // The seat, foot peg and handlebar stay fixed to the bike. Let the
  // shoulders and elbows absorb bumps as the rider leans and lands.
  const crouch=(p.gas?1:0)+(p.boost>0?.5:0)
  const pitch=.044*crouch+(p.air?clamp(p.angVel*.015,-.07,.07):.018*Math.sin(p.dist*.056))
  if(rider(g,p.character,17,-64,72,pitch,p.cheer>0)){
    // The footboard and near grip sit in front of the rider.
    g.box(-36,-13,54,5,2,team.dark,'#161128',1)
    g.box(-34,-13,50,2,1,team.light)
    circle(ctx,16,-64,3.2,'#121427')
    circle(ctx,16,-64,1.7,team.light)
    ctx.restore()
    return
  }
  const lean=(p.air?clamp(p.angVel*1.4,-7,7):0)+crouch*7
  const sx=-15+lean,sy=-75+crouch*5+(p.air?0:2*Math.sin(p.dist*.056))
  ctx.lineCap=ctx.lineJoin='round'
  function seam(color,width,...points){
    ctx.strokeStyle=color;ctx.lineWidth=width
    ctx.beginPath();ctx.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1])
    ctx.stroke()
  }
  const ink='#171528'
  seam(ink,27,-23,-51,sx,sy)
  seam(team.dark,23,-23,-51,sx,sy)
  seam(team.color,15,-26,-55,sx-4,sy-1)
  seam(team.light,3,-32,-57,sx-9,sy-3)
  seam(ink,16,-22,-48,6,-39,-4,-16)
  seam('#3a3f58',12,-22,-49,6,-40,-4,-17)
  seam(team.light,3,-23,-53,5,-44)
  seam(ink,11,-5,-16,6,-12)
  seam('#fcf3db',3,-9,-12,8,-9)
  circle(ctx,5,-39,5,team.color)
  const elbow=sx+5,ey=sy+14,grip=p.cheer>0?[sx+10,sy-31]:[16,-64]
  const arm=[sx-3,sy,elbow,p.cheer>0?sy-19:ey,...grip]
  seam(ink,14,...arm);seam(team.color,10,...arm);seam(team.light,3,...arm)
  circle(ctx,...grip,6,ink);circle(ctx,grip[0],grip[1]-1,4,team.dark)
  g.head(ctx,p.character,sx+5,sy-17,37)
  ctx.restore()
}
