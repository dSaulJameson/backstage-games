import { rankPlayers } from './session.js';
import { setPiece } from './sets.js';
import { character, clock, oval, circle } from './graphics.js';

// Present Stack: each player drops merch boxes onto their own tower. Towers sway
// like an upside-down spring; an off-centre drop sets them rocking, and when
// the weight above any present hangs past its support, the top part topples.

const duration = 50;
const FLOOR = 606, HOVER = 118, GRAV = 1500, APPEAR = 0.7;
const FT = 56; // world pixels per "foot" for the height read-out
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const SIZES = [
  { w: 96, h: 44 }, { w: 78, h: 38 }, { w: 118, h: 40 }, { w: 70, h: 56 }, { w: 108, h: 50 }, { w: 86, h: 46 },
];
const PAPERS = [
  { paper: '#d8394a', dark: '#8d1f2e', ribbon: '#ffd66b', rdark: '#b4831d' },
  { paper: '#2f9e62', dark: '#17603a', ribbon: '#fff3df', rdark: '#c9b89a' },
  { paper: '#3d7ee0', dark: '#1f4da0', ribbon: '#dfe9f5', rdark: '#9fb2c8' },
  { paper: '#8d55cf', dark: '#55298d', ribbon: '#ffd66b', rdark: '#b4831d' },
  { paper: '#f2b62f', dark: '#a8730c', ribbon: '#d8394a', rdark: '#8d1f2e' },
  { paper: '#f4f1ea', dark: '#b9b0a2', ribbon: '#d8394a', rdark: '#8d1f2e' },
  { paper: '#26a3a0', dark: '#11615f', ribbon: '#ff8fb4', rdark: '#b84f74' },
];
const PATTERNS = ['stripe', 'dots', 'plain', 'stars', 'zig'];
const TOSS_LINES = ['Whoops!', 'Butterfingers!', 'Not even close!', 'Gift for the floor!'];

const colX = (i, n) => 150 + (i + 0.5) * 980 / n;
const topOf = (p) => p.blocks.length ? p.blocks[p.blocks.length - 1].y + p.blocks[p.blocks.length - 1].h : 0;

function newPresent(s, p) {
  const spec = s.seq[p.next % s.seq.length];
  p.next++;
  p.slider = { x: 0, dir: spec.dir, w: spec.w, h: spec.h, look: spec.look, pat: spec.pat };
  const center = p.blocks.length ? p.blocks[p.blocks.length - 1].x : 0;
  p.slider.x = center + spec.start * sliderRange(s, p);
  p.phase = 'aim';
  p.aimAge = 0;
  p.botAim = null;
}

function sliderRange(s, p) {
  return Math.min(118, s.colW * 0.44);
}

// Mass-weighted centre of everything from block `from` upwards.
function comAbove(blocks, from) {
  let m = 0, x = 0, y = 0;
  for (let j = from; j < blocks.length; j++) {
    const b = blocks[j], mass = b.w * b.h;
    m += mass;
    x += mass * b.x;
    y += mass * (b.y + b.h / 2);
  }
  return m ? { x: x / m, y: y / m, m } : null;
}

// Returns the support level whose load hangs past its edge, or null.
// Level -1 means the whole tower tips off the floor.
function unstableLevel(p) {
  const b = p.blocks;
  // Check from the top down so only the part that really slides falls off.
  for (let k = b.length - 2; k >= -1; k--) {
    const com = comAbove(b, k + 1);
    const base = k < 0 ? 0 : b[k].y + b[k].h;
    let lo, hi;
    if (k < 0) {
      lo = b[0].x - b[0].w / 2 - 6;
      hi = b[0].x + b[0].w / 2 + 6;
    } else {
      lo = Math.max(b[k].x - b[k].w / 2, b[k + 1].x - b[k + 1].w / 2);
      hi = Math.min(b[k].x + b[k].w / 2, b[k + 1].x + b[k + 1].w / 2);
    }
    const eff = com.x + p.theta * (com.y - base);
    if (eff < lo || eff > hi) return { k, side: eff < lo ? -1 : 1 };
  }
  return null;
}

function topple(s, p, i, level) {
  const fall = p.blocks.splice(level.k + 1);
  if (!fall.length) return;
  const cx = colX(i, s.players.length);
  for (const b of fall) {
    const x = b.x + p.theta * (b.y + b.h / 2), y = b.y;
    p.debris.push({
      x, y, w: b.w, h: b.h, look: b.look, pat: b.pat, rot: p.theta,
      vx: level.side * (70 + s.rng() * 90) + (s.rng() - 0.5) * 50, vy: 40 + s.rng() * 120,
      vr: level.side * (1.5 + s.rng() * 2.5), life: 2.2, bounced: false,
    });
  }
  p.toppled += fall.length;
  p.omega *= 0.4;
  p.theta *= 0.5;
  p.note = '';
  p.noteT = 0;
  s.events.push({ type: 'stack_topple', x: cx, y: FLOOR - topOf(p) * s.zoom - 40, count: fall.length, team: p.team });
}

export default {
  id: 'stack',
  name: 'Merch Tower',
  host: null,
  blurb: 'Drop merch boxes onto a wobbling tower.',
  howTo: [
    'A merch box slides above your tower. Press A to drop it.',
    'Off-centre drops make the tower sway. Too far and the top falls off!',
    'Tallest tower standing when time runs out wins.',
  ],
  controls: { a: 'Drop the box' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const seq = [];
    for (let n = 0; n < 60; n++) {
      const size = n === 0 ? SIZES[0] : SIZES[Math.floor(rng() * SIZES.length)];
      seq.push({
        w: size.w, h: size.h, look: Math.floor(rng() * PAPERS.length), pat: Math.floor(rng() * PATTERNS.length),
        dir: rng() < 0.5 ? -1 : 1, start: rng() * 1.6 - 0.8,
      });
    }
    const s = {
      t: 0, rng, seq, zoom: 1, colW: 980 / participants.length, events: [], finished: false, ranking: null,
      players: participants.map((p) => ({
        ...p, blocks: [], debris: [], phase: 'wait', waitT: 0.35 + rng() * 0.2, next: 0, slider: null, drop: null,
        theta: 0, omega: 0, dropped: 0, missed: 0, toppled: 0, perfect: 0, streak: 0, note: '', noteT: 0, landT: 9,
        aimAge: 0, botAim: null, botWait: 0, best: 0,
      })),
    };
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    const n = s.players.length;
    let tallest = 0;
    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.noteT = Math.max(0, p.noteT - dt);
      p.landT += dt;

      // Sway: a damped spring around a slight lean toward the heavy side.
      const H = topOf(p);
      if (p.blocks.length >= 2) {
        const w0 = 9 / Math.sqrt(1 + H / 60), com = comAbove(p.blocks, 0);
        const lean = clamp((com.x - p.blocks[0].x) / Math.max(60, H) * 0.35, -0.05, 0.05);
        p.omega += (-w0 * w0 * (p.theta - lean) - 2 * 0.06 * w0 * p.omega) * dt;
        p.theta += p.omega * dt;
        const bad = unstableLevel(p);
        if (bad) topple(s, p, i, bad);
      } else {
        p.theta *= Math.exp(-6 * dt);
        p.omega = 0;
      }

      if (p.phase === 'wait') {
        p.waitT -= dt;
        if (p.waitT <= 0 && s.t < duration - 0.6) newPresent(s, p);
      } else if (p.phase === 'aim') {
        p.aimAge += dt;
        const sl = p.slider, range = sliderRange(s, p);
        const center = p.blocks.length ? p.blocks[p.blocks.length - 1].x : 0;
        const speed = Math.min(360, 180 + 12 * p.blocks.length);
        sl.x += sl.dir * speed * dt;
        if (sl.x > center + range) { sl.x = center + range; sl.dir = -1; }
        if (sl.x < center - range) { sl.x = center - range; sl.dir = 1; }
        if (input.a && p.aimAge > 0.12) {
          p.drop = { x: sl.x, y: H + HOVER, vy: 0, w: sl.w, h: sl.h, look: sl.look, pat: sl.pat };
          p.slider = null;
          p.phase = 'drop';
          p.dropped++;
          s.events.push({ type: 'stack_drop', x: colX(i, n), y: 0 });
        }
      } else if (p.phase === 'drop') {
        const d = p.drop;
        d.vy += GRAV * dt;
        d.y -= d.vy * dt;
        const top = p.blocks[p.blocks.length - 1];
        if (top) {
          const topX = top.x + p.theta * (top.y + top.h);
          const rel = d.x - topX;
          if (d.y <= H && d.y > H - 30 && Math.abs(rel) < top.w / 2 + d.w / 2 - 10) {
            // Land on the tower. Store the block in the tower's own (unswayed) frame.
            const block = { x: d.x - p.theta * H, y: H, w: d.w, h: d.h, look: d.look, pat: d.pat };
            p.blocks.push(block);
            const relN = clamp(rel / (top.w / 2), -1.4, 1.4);
            const w0 = 9 / Math.sqrt(1 + (H + d.h) / 60);
            const perfect = Math.abs(rel) < 5;
            if (perfect) {
              p.omega *= 0.45;
              p.perfect++;
              p.streak++;
              p.note = p.streak >= 3 ? `PERFECT ×${p.streak}!` : 'PERFECT!';
            } else {
              p.omega += relN * 0.11 * w0 + (s.rng() - 0.5) * 0.01 * w0;
              p.streak = 0;
              p.note = Math.abs(relN) > 0.75 ? 'Uh-oh…' : Math.abs(relN) > 0.4 ? 'Wobbly!' : 'Nice!';
            }
            p.noteT = 0.9;
            p.landT = 0;
            p.drop = null;
            p.phase = 'wait';
            p.waitT = APPEAR;
            s.events.push({
              type: perfect ? 'stack_perfect' : 'stack_land', x: colX(i, n) + (topX + rel) * s.zoom,
              y: FLOOR - (H + d.h) * s.zoom, team: p.team,
            });
            const bad = unstableLevel(p);
            if (bad) topple(s, p, i, bad);
          }
        } else if (d.y <= 0) {
          p.blocks.push({ x: clamp(d.x, -s.colW * 0.3, s.colW * 0.3), y: 0, w: d.w, h: d.h, look: d.look, pat: d.pat });
          p.drop = null;
          p.phase = 'wait';
          p.waitT = APPEAR;
          p.landT = 0;
          p.note = 'Good start!';
          p.noteT = 0.8;
          s.events.push({ type: 'stack_land', x: colX(i, n) + d.x * s.zoom, y: FLOOR - d.h * s.zoom, team: p.team });
        }
        if (p.drop && d.y <= 0) {
          // Missed the tower completely: it bounces away as debris.
          p.debris.push({ x: d.x, y: 0, w: d.w, h: d.h, look: d.look, pat: d.pat, rot: 0, vx: (d.x > 0 ? 1 : -1) * 90, vy: -260, vr: (d.x > 0 ? 1 : -1) * 3, life: 1.6, bounced: true });
          p.drop = null;
          p.phase = 'wait';
          p.waitT = APPEAR;
          p.missed++;
          p.streak = 0;
          p.note = TOSS_LINES[p.missed % TOSS_LINES.length];
          p.noteT = 1;
          s.events.push({ type: 'stack_miss', x: colX(i, n) + d.x * s.zoom, y: FLOOR - 20 });
        }
      }

      for (const b of p.debris) {
        b.vy += GRAV * 0.8 * dt;
        b.x += b.vx * dt;
        b.y -= b.vy * dt;
        b.rot += b.vr * dt;
        b.life -= dt;
        if (b.y < 0) {
          b.y = 0;
          if (!b.bounced) {
            b.bounced = true;
            b.vy = -b.vy * 0.32;
            b.vx *= 0.6;
            b.vr *= 0.5;
          } else {
            b.vy = 0;
            b.vx *= Math.exp(-6 * dt);
            b.vr *= Math.exp(-6 * dt);
          }
        }
      }
      p.debris = p.debris.filter((b) => b.life > 0);
      p.best = Math.max(p.best, topOf(p));
      tallest = Math.max(tallest, topOf(p) + (p.phase === 'aim' || p.phase === 'drop' ? HOVER + 50 : 30));
    });

    const target = Math.min(1, 452 / Math.max(1, tallest));
    s.zoom += (target - s.zoom) * Math.min(1, dt * 2.5);

    if (s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [Math.round(topOf(p)), p.blocks.length],
        (p) => `${p.blocks.length} merch boxes · ${(topOf(p) / FT).toFixed(1)} ft tall`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i];
    if (p.phase !== 'aim') return {};
    const sl = p.slider, H = topOf(p), skill = p.skill;
    if (p.botAim === null) {
      const top = p.blocks[p.blocks.length - 1];
      let aim = top ? top.x : 0;
      if (top && p.blocks.length >= 2) {
        // Good builders lean the next present back over the tower's middle.
        const com = comAbove(p.blocks, 0);
        aim -= (com.x - p.blocks[0].x) * 0.55 * skill;
      }
      const g = (s.rng() + s.rng() + s.rng() - 1.5) * 1.6;
      p.botAim = aim + g * (5 + (1 - skill) * 28);
      p.botWait = 0.25 + s.rng() * (0.3 + (1 - skill) * 1.1);
      p.botPatience = 3 + skill * 4;
    }
    if (p.aimAge < p.botWait) return {};
    const sway = Math.abs(p.theta * H), calm = 3 + (1 - skill) * 22;
    const hurry = duration - s.t < 4 || p.aimAge > p.botPatience;
    if (!hurry && sway > calm && Math.abs(p.omega) > 0.02) return {};
    const landing = sl.x - p.theta * H * skill;
    const tol = 3.5 + (1 - skill) * 5;
    return { a: Math.abs(landing - p.botAim) < tol };
  },

  onEvents(g, events) {
    for (const e of events) {
      const team = g.teams[e.team ?? 0];
      if (e.type === 'stack_land') g.puff(e.x, e.y, 8, { colors: ['#fff6dc', '#ffe3a1'], size: 3.2, speed: 90, lift: 20, life: 0.4 });
      else if (e.type === 'stack_perfect') {
        g.puff(e.x, e.y, 16, { colors: ['#ffd348', '#ffffff', team.light], shape: 'star', size: 4.6, speed: 160, grav: 60, life: 0.6, stroke: '#a8730c' });
        g.ring(e.x, e.y, 70, '#ffd348', { from: 12, width: 6, life: 0.4 });
      } else if (e.type === 'stack_topple') {
        g.puff(e.x, e.y, 24, { colors: ['#fff6dc', '#ffd66b', '#d8394a', '#2f9e62'], size: 4.5, speed: 220, life: 0.8 });
        g.callout(e.x, e.y - 30, e.count >= 3 ? 'TIMBER!' : 'CRASH!', team, { size: 30, life: 1.2 });
      } else if (e.type === 'stack_miss') g.puff(e.x, e.y, 10, { colors: ['#e6c9a0', '#fff6dc'], size: 3.5, speed: 120, life: 0.5 });
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, n = s.players.length, z = s.zoom;
    setPiece(g,'stack',s.t);

    // Leader line: a gold dashed line at the tallest standing tower.
    let lead = 0;
    for (const p of s.players) lead = Math.max(lead, topOf(p));
    if (lead > 60) {
      const y = FLOOR - lead * z;
      ctx.save();
      ctx.setLineDash([14, 10]);
      ctx.strokeStyle = '#ffd348c0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(160, y);
      ctx.lineTo(1120, y);
      ctx.stroke();
      ctx.restore();
    }

    s.players.forEach((p, i) => {
      const cx = colX(i, n), team = teams[p.team], ch = character(p.character);
      // Team mat on the floor.
      const padW=Math.min(100, s.colW * 0.38)
      oval(ctx,cx,FLOOR+13,padW+9,17,'#0b1024')
      oval(ctx,cx,FLOOR+8,padW+7,16,team.dark)
      oval(ctx,cx,FLOOR+4,padW+6,15,team.light)
      oval(ctx,cx,FLOOR+4,padW+4,13,team.color)
      oval(ctx,cx,FLOOR+4,padW-6,9,'#18172f7f')

      ctx.save();
      ctx.translate(cx, FLOOR);
      ctx.scale(z, z);
      ctx.save();
      ctx.rotate(p.theta);
      p.blocks.forEach((b, k) => {
        const fresh = k === p.blocks.length - 1 ? Math.max(0, 1 - p.landT / 0.22) : 0;
        drawPresent(ctx, b.x, -b.y, b.w, b.h, b.look, b.pat, fresh);
      });
      ctx.restore();
      const H = topOf(p);
      if (p.slider) {
        const sl = p.slider, y = -(H + HOVER);
        drawRail(ctx, p, H, sliderRange(s, p), team, s.t);
        drawClaw(ctx, sl.x, y - sl.h, team);
        drawPresent(ctx, sl.x, y, sl.w, sl.h, sl.look, sl.pat, 0);
        // Use the same swaying support center and tolerance as contact physics.
        const supporting=p.blocks.at(-1)
        const target=supporting?supporting.x+p.theta*H:0
        const centered=Math.abs(sl.x-target)<5
        ctx.fillStyle=centered?'#ffda7040':'#c2efff16'
        ctx.fillRect(sl.x-sl.w/2,y,sl.w,HOVER)
        ctx.fillStyle=centered?'#ffe470':team.light
        ctx.fillRect(target-5,-H-6,10,6)
        for(let j=0;j<6;j++)ctx.fillRect(sl.x-1.7,y+18*j+2,3.4,9)
        ctx.beginPath();ctx.moveTo(sl.x-7,-H-17);ctx.lineTo(sl.x+7,-H-17)
        ctx.lineTo(sl.x,-H-8);ctx.fill()
      } else if (p.drop) {
        drawRail(ctx, p, H, sliderRange(s, p), team, s.t);
        drawPresent(ctx, p.drop.x, -p.drop.y, p.drop.w, p.drop.h, p.drop.look, p.drop.pat, 0);
      }
      for (const b of p.debris) {
        ctx.save();
        ctx.globalAlpha = clamp(b.life / 0.5, 0, 1);
        ctx.translate(b.x, -b.y - b.h / 2);
        ctx.rotate(b.rot);
        drawPresent(ctx, 0, b.h / 2, b.w, b.h, b.look, b.pat, 0);
        ctx.restore();
      }
      ctx.restore();

      // Height tag beside the top of the tower.
      if (p.blocks.length) {
        const top = p.blocks[p.blocks.length - 1];
        const tx = cx + (top.x + p.theta * H + top.w / 2) * z + 10, ty = FLOOR - (H - top.h / 2) * z;
        g.box(tx, ty - 13, 62, 26, 9, '#1b2a3ae0', team.light, 1.5);
        g.text((H / FT).toFixed(1) + ' ft', tx + 31, ty, { size: 15, color: '#fff6dc' });
      }

      // The builder stands to the left of the mat, looking up at the tower.
      const sway = Math.abs(p.theta * H);
      const worried = sway > 16 || (p.debris.length && p.noteT > 0);
      const pose = p.noteT > 0 && p.note.startsWith('PERFECT') ? 'cheer' : worried ? 'hit' : p.phase === 'drop' ? 'throw' : 'idle';
      const chx = cx - Math.min(92, s.colW * 0.36);
      oval(ctx, chx, 668, 30, 7, '#1a0f0a70');
      g.character(chx, 668, p.character, p.team, { scale: 1.1 / Math.max(ch.size, 0.9), pose, bob: pose === 'cheer' ? Math.abs(Math.sin(s.t * 14)) * 5 : 0 });

      // Name plate on the floor.
      const plateW = Math.min(210, s.colW - 20);
      g.box(cx - plateW / 2 + 20, 676, plateW - 20, 34, 12, team.dark + 'f0', team.light, 2);
      g.text(ch.name, cx - plateW / 2 + 34, 693, { align: 'left', size: 18, color: '#fff' });
      g.text(String(p.blocks.length), cx + plateW / 2 - 14, 693, { align: 'right', size: 20, color: '#ffd348' });
      drawMiniPresent(ctx, cx + plateW / 2 - (p.blocks.length >= 10 ? 50 : 40), 693);

      if (p.noteT > 0) {
        const up = (1 - p.noteT) * 18, y = Math.max(126, FLOOR - (H + HOVER + 70) * z) - up;
        ctx.globalAlpha = clamp(p.noteT / 0.25, 0, 1);
        g.text(p.note, cx, y, { size: 24, color: p.note.startsWith('PERFECT') ? '#ffd348' : '#ffffff', stroke: '#2b1a14', strokeWidth: 6 });
        ctx.globalAlpha = 1;
      }
    });

    g.box(24, 18, 292, 42, 12, '#2a1a14e6', '#e8c27a');
    g.text('Merch Tower', 42, 39, { align: 'left', size: 22, color: '#fff1ca' });
    clock(g, duration - s.t);
    const left = duration - s.t;
    if (left < 5.5 && left > 0) {
      g.text(left < 1 ? 'Hold steady…' : String(Math.ceil(left)), 640, 106, { size: 34, color: '#ffd348', stroke: '#2b1a14', strokeWidth: 7 });
    }
    g.effects(dt);
  },
};

// ---- drawing helpers ----

const presentCache = new Map();
const SC = 2;

function presentArt(w, h, look, pat) {
  const key = `${w}x${h}:${look}:${pat}`;
  let c = presentCache.get(key);
  if (c) return c;
  if (typeof document === 'undefined') return null;
  c = document.createElement('canvas');
  c.width = (w + 8) * SC;
  c.height = (h + 26) * SC;
  const x = c.getContext('2d');
  if (!x) return null;
  x.scale(SC, SC);
  x.translate(4, 22);
  const P = PAPERS[look], kind = PATTERNS[pat];
  // body
  const grad = x.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, shade(P.paper, 18));
  grad.addColorStop(1, P.paper);
  x.fillStyle = grad;
  x.beginPath();
  x.roundRect(0, 0, w, h, 7);
  x.fill();
  x.save();
  x.beginPath();
  x.roundRect(0, 0, w, h, 7);
  x.clip();
  x.fillStyle = P.dark + '55';
  if (kind === 'stripe') for (let k = -h; k < w; k += 16) { x.beginPath(); x.moveTo(k, h); x.lineTo(k + 8, h); x.lineTo(k + 8 + h, 0); x.lineTo(k + h, 0); x.fill(); }
  else if (kind === 'dots') for (let yy = 7; yy < h; yy += 13) for (let xx = (yy % 26 ? 6 : 12); xx < w; xx += 13) { x.beginPath(); x.arc(xx, yy, 3, 0, Math.PI * 2); x.fillStyle = '#ffffff66'; x.fill(); }
  else if (kind === 'stars') for (let yy = 9; yy < h; yy += 16) for (let xx = (yy % 32 ? 9 : 17); xx < w; xx += 18) starPath(x, xx, yy, 4.5, '#fff6c0aa');
  else if (kind === 'zig') {
    x.strokeStyle = '#ffffff55';
    x.lineWidth = 3;
    for (let yy = 8; yy < h; yy += 14) {
      x.beginPath();
      for (let xx = 0; xx <= w; xx += 8) x.lineTo(xx, yy + ((xx / 8) % 2 ? 4 : -4));
      x.stroke();
    }
  }
  // shading: light top edge, dark bottom
  const sh = x.createLinearGradient(0, 0, 0, h);
  sh.addColorStop(0, '#ffffff40');
  sh.addColorStop(0.25, '#ffffff00');
  sh.addColorStop(1, '#00000038');
  x.fillStyle = sh;
  x.fillRect(0, 0, w, h);
  x.restore();
  // Screen-printed merch crate with contrasting edge guards.
  x.fillStyle = '#1a1424';
  x.fillRect(0, h * .22, w, h * .56);
  x.fillStyle = '#ffe69f';
  x.font = Math.round(h * .38) + 'px Anton, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(['TOUR','VINYL','TEES','CAPS'][pat%4], w/2, h/2, w-20);
  for(const left of [2,w-8]) {
    x.fillStyle = '#261931';
    x.fillRect(left,0,6,h);
    x.fillStyle = '#b5cadf';
    x.fillRect(left,3,6,4);
    x.fillRect(left,h-7,6,4);
  }
  presentCache.set(key, c);
  return c;
}

function drawPresent(ctx, cx, bottom, w, h, look, pat, squash) {
  const art = presentArt(w, h, look, pat);
  const sx = 1 + squash * 0.12, sy = 1 - squash * 0.14;
  // soft contact shadow under each present
  ctx.fillStyle = '#00000022';
  ctx.fillRect(cx - w / 2 * sx + 3, bottom - 4, w * sx - 6, 4);
  if (art) {
    ctx.drawImage(art, cx - (w / 2 + 4) * sx, bottom - (h + 22) * sy, (w + 8) * sx, (h + 26) * sy);
  } else {
    const P = PAPERS[look];
    ctx.fillStyle = P.paper;
    ctx.fillRect(cx - w / 2, bottom - h, w, h);
    ctx.fillStyle = P.ribbon;
    ctx.fillRect(cx - 5, bottom - h, 10, h);
  }
}

function drawMiniPresent(ctx, x, y) {
  ctx.fillStyle = '#d8394a';
  ctx.beginPath();
  ctx.roundRect(x - 9, y - 7, 18, 15, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd66b';
  ctx.fillRect(x - 2, y - 7, 4, 15);
  circle(ctx, x - 4, y - 9, 3.5, '#ffd66b');
  circle(ctx, x + 4, y - 9, 3.5, '#ffd66b');
}

function drawRail(ctx, p, H, range, team, t) {
  const y = -(H + HOVER) - 58, center = p.blocks.length ? p.blocks[p.blocks.length - 1].x : 0;
  const l = center - range - 40, r = center + range + 40;
  ctx.fillStyle = '#00000030';
  ctx.beginPath();
  ctx.roundRect(l, y + 3, r - l, 10, 5);
  ctx.fill();
  // candy-cane rail
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(l, y - 4, r - l, 10, 5);
  ctx.clip();
  ctx.fillStyle = '#191429';
  ctx.fillRect(l, y - 4, r - l, 10);
  ctx.fillStyle = team.color;
  for (let x = l - 12 + ((t * 30) % 16); x < r; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x + 7, y + 6);
    ctx.lineTo(x + 15, y - 4);
    ctx.lineTo(x + 8, y - 4);
    ctx.fill();
  }
  ctx.restore();
  circle(ctx, l, y + 1, 7, team.dark);
  circle(ctx, r, y + 1, 7, team.dark);
}

function drawClaw(ctx, x, y, team) {
  const top = y - 40;
  ctx.fillStyle = '#5d6572';
  ctx.fillRect(x - 2, top - 18, 4, 26);
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.roundRect(x - 13, top + 4, 26, 12, 5);
  ctx.fill();
  ctx.strokeStyle = '#8a93a0';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 9, top + 15);
  ctx.quadraticCurveTo(x - 20, top + 26, x - 12, top + 36);
  ctx.moveTo(x + 9, top + 15);
  ctx.quadraticCurveTo(x + 20, top + 26, x + 12, top + 36);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function starPath(x, cx, cy, r, fill) {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  x.closePath();
  x.fillStyle = fill;
  x.fill();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => clamp(v + amt, 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
