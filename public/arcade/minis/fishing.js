import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// Hook a Heckler: watch your bobber, strike the instant it really dips (the
// faster, the bigger the fish), then tap to reel it in before it escapes.
const duration = 60;
const HOLE_Y = 492, FEET_Y = 430, FRENZY = 45;
const CAST = 0.7, NIBBLE = 0.34, WINDOW = 1.2, SHOW = 1.6, SCARED = 1.3, LOST = 1.2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const CATCHES = {
  perch: { name: 'Perch', min: 0.3, max: 0.6, taps: 6, pull: 0.08, size: 0.55, tint: null },
  trout: { name: 'Trout', min: 0.9, max: 1.6, taps: 10, pull: 0.1, size: 0.78, tint: null },
  pike: { name: 'Big Pike', min: 1.8, max: 3, taps: 14, pull: 0.14, size: 1.02, tint: null },
  whopper: { name: 'THE LEGENDARY WHOPPER', min: 5.5, max: 6.5, taps: 20, pull: 0.1, size: 1.6, tint: '#ffd75a' },
  boot: { name: 'An old boot', min: 1, max: 1, taps: 7, pull: 0, size: 0.7 },
  cake: { name: 'A brownie from 1987', min: 2, max: 2, taps: 9, pull: 0, size: 0.7 },
};
const HOOK_LINES = { pike: 'LIGHTNING! Big one!', trout: 'Good hook!', perch: 'Slowpoke… little one', whopper: 'WHOA! Something HUGE!' };

function slots(n) {
  const w = 1200 / n;
  return Array.from({ length: n }, (_, i) => 40 + w * (i + 0.5));
}
const holeX = (cx) => cx + 34;

function recast(p, s) {
  p.phase = 'cast';
  p.pt = 0;
  p.cast++;
  const frenzy = s.t >= FRENZY ? 0.6 : 1;
  p.biteAt = (1.4 + s.rng() * 3) * frenzy;
  p.nibbles = [];
  const count = Math.floor(s.rng() * 3);
  for (let k = 0; k < count; k++) p.nibbles.push(0.4 + s.rng() * Math.max(0.1, p.biteAt - 0.9));
  p.nibbles.sort((a, b) => a - b);
  p.catch = null;
  p.plan = null;
}

function inNibble(p) {
  return p.phase === 'wait' && p.nibbles.some((t) => p.pt >= t && p.pt < t + NIBBLE);
}

function hook(s, p, i) {
  const rt = p.pt, sorted = [...s.players].sort((a, b) => a.total - b.total);
  const last = sorted[0] === p && sorted[1].total > p.total;
  let kind = rt < 0.42 ? 'pike' : rt < 0.75 ? 'trout' : 'perch';
  const r = s.rng();
  const whopperChance = s.t > 12 && s.t < 50 && !s.whopper ? 0.03 + (last && s.t > 20 ? 0.12 : 0) : 0;
  if (r < whopperChance) {
    kind = 'whopper';
    s.whopper = true;
  } else if (r < whopperChance + 0.05) kind = 'boot';
  else if (r < whopperChance + 0.09) kind = 'cake';
  const c = CATCHES[kind];
  p.catch = { kind, weight: Math.round((c.min + s.rng() * (c.max - c.min)) * 10) / 10, progress: 0.3, wob: s.rng() * 6, rt };
  p.phase = 'reel';
  p.pt = 0;
  const x = holeX(slots(s.players.length)[i]);
  s.events.push({ type: 'fishing_hook', x, y: HOLE_Y });
  const text = kind === 'boot' || kind === 'cake' ? 'Heavy… and not wiggling?' : HOOK_LINES[kind];
  s.events.push({ type: 'fishCall', x, y: 300, text, team: p.team, size: kind === 'whopper' ? 26 : 20 });
}

export default {
  id: 'fishing',
  name: 'Hook a Heckler',
  host: null,
  blurb: 'Strike when the bobber dips to land a big fish.',
  howTo: [
    'Little wiggles are fake-outs. When the bobber plunges under, press A fast!',
    'The quicker you strike, the bigger the fish. Then tap A to reel it in.',
    'Strike too early and you scare the fish. Heaviest catch wins.',
  ],
  controls: { a: 'Strike, then tap to reel' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const s = {
      t: 0, rng, events: [], finished: false, ranking: null, whopper: false, frenzyCalled: false,
      players: participants.map((p) => ({
        ...p, phase: 'cast', pt: 0, cast: 0, biteAt: 2, nibbles: [], catch: null, total: 0, count: 0,
        best: null, haul: [], note: '', plan: null, splash: 0,
      })),
    };
    s.players.forEach((p) => recast(p, s));
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    const xs = slots(s.players.length);
    if (!s.frenzyCalled && s.t >= FRENZY) {
      s.frenzyCalled = true;
      s.events.push({ type: 'present' });
      s.events.push({ type: 'fishBanner', text: 'FEEDING FRENZY! Bites come faster!' });
    }
    s.players.forEach((p, i) => {
      const press = inputs[i].a, x = holeX(xs[i]);
      p.pt += dt;
      p.splash = Math.max(0, p.splash - dt);
      if (p.phase === 'cast') {
        if (p.pt >= CAST) {
          p.phase = 'wait';
          p.pt = 0;
          s.events.push({ type: 'fishPlop', x, y: HOLE_Y });
        }
      } else if (p.phase === 'wait') {
        if (press) {
          p.phase = 'scared';
          p.pt = 0;
          p.splash = 0.5;
          s.events.push({ type: 'empty' });
          s.events.push({ type: 'fishCall', x, y: 330, text: 'Too early! Fish scared off', team: p.team, size: 18 });
        } else if (p.pt >= p.biteAt) {
          p.phase = 'bite';
          p.pt = 0;
          p.splash = 0.6;
          s.events.push({ type: 'fishing_bite', x, y: HOLE_Y });
        }
      } else if (p.phase === 'bite') {
        if (press) hook(s, p, i);
        else if (p.pt >= WINDOW) {
          p.phase = 'lost';
          p.pt = 0;
          s.events.push({ type: 'fishCall', x, y: 330, text: 'Too slow! It stole the worm', team: p.team, size: 18 });
        }
      } else if (p.phase === 'reel') {
        const c = p.catch, info = CATCHES[c.kind];
        if (press) {
          c.progress += 1 / info.taps;
          s.events.push({ type: 'fishing_reel', x, y: HOLE_Y });
        }
        c.progress -= info.pull * (1 + 0.75 * Math.sin(p.pt * 6.3 + c.wob)) * dt;
        if (c.progress >= 1) {
          p.total += c.weight;
          p.count++;
          p.haul.push(c.kind);
          if (!p.best || c.weight > p.best.weight) p.best = { kind: c.kind, weight: c.weight };
          p.phase = 'show';
          p.pt = 0;
          const big = c.kind === 'whopper' || c.kind === 'pike';
          s.events.push({ type: big ? 'raceFinish' : 'pickup', x, y: HOLE_Y - 60 });
          s.events.push({ type: 'fishCatch', x, y: HOLE_Y - 150, kind: c.kind, team: p.team });
          const label = c.kind === 'boot' ? 'It counts! 1.0 lb' : c.kind === 'cake' ? 'Still fresh! 2.0 lb' : `${info.name} · ${c.weight.toFixed(1)} lb`;
          s.events.push({ type: 'fishCall', x, y: 260, text: label, team: p.team, size: c.kind === 'whopper' ? 26 : 20 });
        } else if (c.progress <= 0) {
          p.phase = 'lost';
          p.pt = 0;
          p.splash = 0.5;
          s.events.push({ type: 'caught', x, y: HOLE_Y });
          s.events.push({ type: 'fishCall', x, y: 330, text: c.kind === 'whopper' ? 'NOOO! The Whopper escaped!' : 'It got away!', team: p.team, size: 20 });
        }
      } else if (p.phase === 'show' && p.pt >= SHOW) recast(p, s);
      else if (p.phase === 'scared' && p.pt >= SCARED) recast(p, s);
      else if (p.phase === 'lost' && p.pt >= LOST) recast(p, s);
    });
    if (s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [Math.round(p.total * 10), p.count, p.best ? p.best.weight : 0],
        (p) => `${p.total.toFixed(1)} lb · ${p.count} ${p.count === 1 ? 'catch' : 'catches'}`);
    }
  },

  bot(s, i) {
    const p = s.players[i], rough = 1 - p.skill;
    if (!p.plan || p.plan.cast !== p.cast) p.plan = { cast: p.cast, nib: -1, fake: false, rt: 0, next: 0, phase: '' };
    const plan = p.plan;
    if (p.phase === 'wait') {
      const k = p.nibbles.findIndex((t) => p.pt >= t && p.pt < t + NIBBLE);
      if (k >= 0 && plan.nib !== k) {
        plan.nib = k;
        plan.fake = s.rng() < rough * 0.22;
        plan.fakeAt = p.nibbles[k] + 0.15 + s.rng() * 0.15;
      }
      if (k >= 0 && plan.fake && p.pt >= plan.fakeAt) {
        plan.fake = false;
        return { a: true };
      }
      return {};
    }
    if (p.phase === 'bite') {
      if (plan.phase !== 'bite') {
        plan.phase = 'bite';
        plan.rt = 0.25 + rough * 0.4 + s.rng() * (0.1 + rough * 0.25);
      }
      return p.pt >= plan.rt ? { a: true } : {};
    }
    if (p.phase === 'reel') {
      if (plan.phase !== 'reel') {
        plan.phase = 'reel';
        plan.next = 0.12 + s.rng() * 0.1;
      }
      if (p.pt >= plan.next) {
        plan.next = p.pt + (0.75 + s.rng() * 0.5) / (3.6 + p.skill * 3.6);
        return { a: true };
      }
    }
    return {};
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'fishPlop') {
        g.ring(e.x, e.y, 30, '#ffffff', { from: 4, width: 3, life: 0.4 });
      } else if (e.type === 'fishing_bite') {
        g.ring(e.x, e.y, 70, '#ffffff', { from: 8, width: 7, life: 0.45 });
        g.puff(e.x, e.y, 16, { colors: ['#ffffff', '#bfe6ff'], size: 4.5, speed: 220, lift: 160, grav: 520, life: 0.55 });
      } else if (e.type === 'fishing_hook') {
        g.puff(e.x, e.y, 12, { colors: ['#ffffff', '#9fd8ff'], size: 4, speed: 180, lift: 140, grav: 460, life: 0.5 });
      } else if (e.type === 'fishing_reel') {
        g.puff(e.x, e.y, 2, { colors: ['#e8f6ff'], size: 2.5, speed: 80, lift: 60, grav: 300, life: 0.3, stroke: null });
      } else if (e.type === 'fishCatch') {
        const team = g.teams[e.team], gold = e.kind === 'whopper';
        g.puff(e.x, e.y, gold ? 50 : 22, {
          colors: gold ? ['#ffd75a', '#fff4ab', '#ffffff'] : [team.light, '#ffffff', '#9fd8ff'], shape: 'star',
          size: gold ? 7 : 5, speed: gold ? 340 : 220, grav: 200, life: gold ? 1.3 : 0.8, stroke: gold ? '#9c6a06' : team.dark,
        });
        g.ring(e.x, e.y, gold ? 140 : 80, gold ? '#ffd75a' : team.light, { from: 10, width: 8, life: 0.5 });
      } else if (e.type === 'fishCall') {
        g.callout(e.x, e.y, e.text, g.teams[e.team], { size: e.size, color: '#ffffff', life: 1.35, rise: 16 });
      } else if (e.type === 'fishBanner') {
        g.callout(640, 140, e.text, { dark: '#1d4f7a' }, { size: 36, color: '#ffd348', life: 2.2, rise: 8 });
        g.puff(640, 140, 24, { colors: ['#ffd348', '#9fd8ff', '#ffffff'], shape: 'star', size: 6, speed: 250, grav: 120, life: 0.9, stroke: '#1d4f7a' });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, n = s.players.length, xs = slots(n);
    if (!g.background('mg_fishing_bg', '#dfe8f8')) drawFallbackLake(g);
    g.box(24, 18, 200, 42, 12, '#16324ce8', '#bfe6ff');
    g.text('Hook a Heckler', 42, 39, { align: 'left', size: 22, color: '#f2fbff' });
    clock(g, duration - s.t);
    if (s.t >= FRENZY) {
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 7);
      g.box(980, 18, 276, 42, 12, '#1d4f7aee', '#ffd348', 2 + pulse * 2);
      g.text('FEEDING FRENZY', 1118, 39, { size: 21, color: '#ffd348' });
    }

    s.players.forEach((p, i) => {
      const cx = xs[i], hx = holeX(cx), team = teams[p.team], ch = character(p.character);
      // Fish shadows cruising under the ice.
      for (let k = 0; k < 2; k++) {
        const a = s.t * (0.5 + k * 0.23) + i * 1.9 + k * 2.6;
        const fx = hx + Math.cos(a) * (70 + k * 25), fy = HOLE_Y + 46 + Math.sin(a) * 22;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.scale(Math.sin(a) > 0 ? -1 : 1, 1);
        oval(ctx, 0, 0, 26, 9, '#2d557a22');
        ctx.fillStyle = '#2d557a22';
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(36, -9);
        ctx.lineTo(36, 9);
        ctx.fill();
        ctx.restore();
      }
      // The angler and their rod.
      const scale = (n === 4 ? 1.45 : 1.6) / Math.max(ch.size, 0.88), px = cx - 62;
      const pose = p.phase === 'show' ? 'cheer' : p.phase === 'lost' || p.phase === 'scared' ? 'hit' : p.phase === 'cast' && p.pt < 0.35 ? 'throw' : 'idle';
      const stance = {
        scale, pose, progress: p.pt / 0.35, bob: p.phase === 'reel' ? Math.abs(Math.sin(p.pt * 18)) * 3 : p.phase === 'show' ? Math.abs(Math.sin(p.pt * 10)) * 6 : 0,
      };
      ctx.save();
      ctx.translate(0, FEET_Y);
      ctx.scale(1, -.53);
      ctx.globalAlpha *= .26;
      g.character(px, 0, p.character, p.team, stance);
      ctx.restore();
      const pool = ctx.createRadialGradient(px, FEET_Y, 8, px, FEET_Y, 83);
      pool.addColorStop(0, '#041232dc');
      pool.addColorStop(.56, '#071b4c85');
      pool.addColorStop(1, '#243fa200');
      oval(ctx, px, FEET_Y, 84, 13, pool);
      for(let j=0;j<18;j++){
        const x=px+Math.sin(137*j)*64, y=FEET_Y+Math.sin(41*j)*10;
        oval(ctx, x, y, 2+j%7, .75, '#d8faff58');
      }
      g.character(px, FEET_Y, p.character, p.team, stance);
      drawHole(g, s, p, hx);
      drawRodAndLine(g, s, p, px, hx, scale);
      // Bucket of catches.
      drawBucket(g, cx + 118, HOLE_Y + 14, p.count);
      // Status above the hole.
      if (p.phase === 'bite') {
        const pop = 1 + Math.sin(p.pt * 30) * 0.08;
        g.text('!', hx, HOLE_Y - 96, { size: 70 * pop, color: '#ffd348', stroke: '#7a1d2a', strokeWidth: 9 });
        g.text('STRIKE!', hx, HOLE_Y - 50, { size: 24, color: '#ffffff', stroke: '#7a1d2a', strokeWidth: 6 });
      } else if (p.phase === 'reel') drawReelMeter(g, s, p, hx, team, keyLabel(g, p.isBot ? -1 : i));
      else if (p.phase === 'show') drawCatch(g, p, hx);
      // Name plate and total.
      const plateW = Math.min(260, 1200 / n - 20);
      g.box(cx - plateW / 2, 574, plateW, 64, 16, team.dark + 'ee', team.light, 2);
      g.badge(p.character, team, cx - plateW / 2 + 4, 578, 56);
      g.text(ch.name, cx - plateW / 2 + 70, 594, { maxWidth: plateW - 164, align: 'left', size: 20, color: '#ffffff' });
      g.text(`${p.total.toFixed(1)} lb`, cx + plateW / 2 - 14, 594, { align: 'right', size: 24, color: '#ffe9a6' });
      const bestText = p.best ? `Best: ${CATCHES[p.best.kind].name.replace('THE LEGENDARY ', '')} ${p.best.weight.toFixed(1)}` : 'No bites yet…';
      g.text(bestText, cx - plateW / 2 + 70, 620, { maxWidth: plateW - 83, align: 'left', size: 14, color: '#e8f2ff', weight: 'normal' });
    });
    g.effects(dt);
  },
};

function drawHole(g, s, p, hx) {
  const { ctx } = g;
  oval(ctx, hx, HOLE_Y + 4, 78, 32, '#ffffff');
  oval(ctx, hx, HOLE_Y + 2, 72, 28, '#a8cbe6');
  const water = ctx.createRadialGradient(hx, HOLE_Y + 6, 4, hx, HOLE_Y, 64);
  water.addColorStop(0, '#3a7bb0');
  water.addColorStop(1, '#14385e');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(hx, HOLE_Y + 4, 64, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff30';
  ctx.beginPath();
  ctx.ellipse(hx - 18, HOLE_Y - 4, 30, 6, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // Ripples
  const rip = p.phase === 'reel' ? 1 : p.phase === 'bite' ? 1 : inNibble(p) ? 0.6 : 0.25;
  ctx.strokeStyle = `rgba(255,255,255,${0.35 * rip})`;
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    const ph = (s.t * (0.8 + rip) + k * 0.5) % 1;
    ctx.beginPath();
    ctx.ellipse(hx, HOLE_Y + 4, 10 + ph * 46, 3 + ph * 16, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 1 - ph;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (p.splash > 0) {
    const k = p.splash;
    for (let j = 0; j < 7; j++) {
      const a = Math.PI + j / 6 * Math.PI;
      circle(ctx, hx + Math.cos(a) * 34 * (1.4 - k), HOLE_Y + Math.sin(a) * 22 * (1.4 - k) - 4, 5 * k + 1, '#e8f6ff');
    }
  }
}

function bobberY(s, p) {
  const idle = Math.sin(s.t * 2.4 + p.index) * 1.6;
  if (p.phase === 'cast' || p.phase === 'show') return null;
  if (p.phase === 'wait') {
    const k = p.nibbles.find((t) => p.pt >= t && p.pt < t + NIBBLE);
    if (k !== undefined) return HOLE_Y + 2 + Math.sin((p.pt - k) / NIBBLE * Math.PI) * 7;
    return HOLE_Y + idle;
  }
  if (p.phase === 'bite') return HOLE_Y + 16;
  if (p.phase === 'reel') return HOLE_Y + 12 + Math.sin(p.pt * 14) * 4;
  return HOLE_Y + idle;
}

function drawRodAndLine(g, s, p, px, hx, scale) {
  const { ctx } = g;
  const handX = px + 16 * scale, handY = FEET_Y - 48 * scale;
  let tipX = hx - 4, tipY = FEET_Y - 70 * scale;
  let bend = 0;
  if (p.phase === 'reel') bend = 22 + Math.sin(p.pt * 16) * 6;
  if (p.phase === 'bite') bend = 14;
  if (p.phase === 'cast') {
    const k = clamp(p.pt / CAST, 0, 1);
    tipX = handX + (tipX - handX) * k - 20 * (1 - k);
    tipY = tipY - 60 * Math.sin(k * Math.PI) * (1 - k);
  }
  tipY += bend;
  ctx.strokeStyle = '#5a3418';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.quadraticCurveTo((handX + tipX) / 2, Math.min(handY, tipY) - 26 + bend * 0.4, tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = '#c8873e';
  ctx.lineWidth = 2;
  ctx.stroke();
  circle(ctx, handX + 6, handY + 4, 6, '#3a3f47');
  const by = bobberY(s, p);
  if (by === null) return;
  ctx.strokeStyle = '#ffffffcc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  if (p.phase === 'reel' || p.phase === 'bite') ctx.lineTo(hx, by);
  else ctx.quadraticCurveTo(tipX + 6, (tipY + by) / 2 + 10, hx, by);
  ctx.stroke();
  if (p.phase === 'bite' || p.phase === 'reel') {
    oval(ctx, hx, by - 8, 10, 3, '#ffffff80');
    return;
  }
  circle(ctx, hx, by + 1, 9, '#ffffff');
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.arc(hx, by + 1, 9, Math.PI, 0);
  ctx.fill();
  circle(ctx, hx - 3, by - 3, 2.5, '#ffffffcc');
  ctx.fillStyle = '#3a3f47';
  ctx.fillRect(hx - 1, by - 14, 2, 6);
}

function keyLabel(g, i) {
  const c = g.renderer?.controls?.[i];
  if (!c) return 'A';
  const label = c.short?.throw ? c.short.throw.replace(/^btn\s*/, '') : c.throw;
  return label && label.length <= 3 ? label : 'A';
}

function drawReelMeter(g, s, p, hx, team, key) {
  const { ctx } = g, c = p.catch, x = hx + 92, top = 300, h = 170;
  g.box(x - 15, top - 10, 30, h + 20, 12, '#14385edd', '#ffffff', 2);
  const fill = clamp(c.progress, 0, 1);
  const grad = ctx.createLinearGradient(0, top + h, 0, top);
  grad.addColorStop(0, '#e5484d');
  grad.addColorStop(0.35, '#f0a81c');
  grad.addColorStop(1, '#30a46c');
  ctx.fillStyle = grad;
  ctx.fillRect(x - 9, top + h * (1 - fill), 18, h * fill);
  // Little fish icon riding the meter
  const fy = top + h * (1 - fill);
  oval(ctx, x, fy, 13, 7, c.kind === 'whopper' ? '#ffd75a' : '#7fd0c4');
  ctx.fillStyle = c.kind === 'whopper' ? '#ffd75a' : '#7fd0c4';
  ctx.beginPath();
  ctx.moveTo(x + 10, fy);
  ctx.lineTo(x + 19, fy - 7);
  ctx.lineTo(x + 19, fy + 7);
  ctx.fill();
  const pulse = 1 + Math.sin(s.t * 20) * 0.08;
  g.text(`TAP ${key}!`, hx, HOLE_Y - 74, { size: 30 * pulse, color: '#ffffff', stroke: team.dark, strokeWidth: 7 });
  if (c.kind === 'whopper') g.text('IT’S HUGE!', hx, HOLE_Y - 110, { size: 22, color: '#ffd348', stroke: '#7a4a06', strokeWidth: 6 });
}

function drawCatch(g, p, hx) {
  const { ctx } = g, c = p.catch, info = CATCHES[c.kind];
  const k = clamp(p.pt / 0.35, 0, 1), y = HOLE_Y - 30 - 130 * Math.sin(k * Math.PI / 2) + Math.sin(p.pt * 6) * 3;
  const w = 130 * info.size;
  ctx.save();
  ctx.translate(hx, y);
  ctx.rotate(Math.sin(p.pt * 5) * 0.12 - 0.15 * (1 - k));
  if (c.kind === 'whopper') {
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, w * 0.75);
    glow.addColorStop(0, '#fff4ab99');
    glow.addColorStop(1, '#fff4ab00');
    ctx.fillStyle = glow;
    ctx.fillRect(-w, -w, w * 2, w * 2);
  }
  if (c.kind === 'boot') drawBoot(ctx, w);
  else if (c.kind === 'cake') drawCake(ctx, w);
  else drawFish(g, w, info.tint);
  ctx.restore();
  // Line to the catch
  ctx.strokeStyle = '#ffffffaa';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hx, y - 40 * info.size);
  ctx.lineTo(hx - 4, FEET_Y - 120);
  ctx.stroke();
  g.box(hx - 64, y + 34 * info.size + 6, 128, 28, 10, '#fff8e6', '#7a4a06', 2);
  g.text(`${c.weight.toFixed(1)} lb`, hx, y + 34 * info.size + 20, { size: 18, color: '#4a2a06' });
}

function drawFish(g, w, tint) {
  const { ctx } = g, art = g.image('mg_fishing_fish');
  if (art) {
    const h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, -w / 2, -h / 2, w, h);
    if (tint) drawCrown(ctx, w * 0.12, -h * 0.42, w * 0.2);
    return;
  }
  const h = w * 0.55, body = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  body.addColorStop(0, tint || '#2fb3a5');
  body.addColorStop(1, '#f4e6a3');
  ctx.fillStyle = tint || '#e6b33c';
  ctx.beginPath();
  ctx.moveTo(-w * 0.32, 0);
  ctx.lineTo(-w * 0.5, -h * 0.4);
  ctx.lineTo(-w * 0.5, h * 0.4);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(w * 0.04, 0, w * 0.4, h * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, w * 0.27, -h * 0.1, w * 0.06, '#ffffff');
  circle(ctx, w * 0.28, -h * 0.1, w * 0.035, '#222');
  if (tint) drawCrown(ctx, w * 0.12, -h * 0.42, w * 0.2);
}

function drawCrown(ctx, x, y, w) {
  ctx.fillStyle = '#ffd75a';
  ctx.strokeStyle = '#9c6a06';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w / 2, y - w * 0.55);
  ctx.lineTo(x - w / 4, y - w * 0.25);
  ctx.lineTo(x, y - w * 0.7);
  ctx.lineTo(x + w / 4, y - w * 0.25);
  ctx.lineTo(x + w / 2, y - w * 0.55);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  circle(ctx, x, y - w * 0.18, w * 0.08, '#e5484d');
}

function drawBoot(ctx, w) {
  ctx.fillStyle = '#6b4226';
  ctx.beginPath();
  ctx.roundRect(-w * 0.22, -w * 0.4, w * 0.3, w * 0.62, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-w * 0.22, w * 0.02, w * 0.6, w * 0.22, 10);
  ctx.fill();
  ctx.fillStyle = '#3e2414';
  ctx.fillRect(-w * 0.24, w * 0.2, w * 0.64, w * 0.07);
  ctx.strokeStyle = '#e8d3a8';
  ctx.lineWidth = 2;
  for (let j = 0; j < 3; j++) {
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, -w * 0.3 + j * w * 0.1);
    ctx.lineTo(w * 0.04, -w * 0.26 + j * w * 0.1);
    ctx.stroke();
  }
  circle(ctx, w * 0.3, -w * 0.05, 4, '#9fd8ff');
}

function drawCake(ctx, w) {
  ctx.fillStyle = '#5a2e14';
  ctx.beginPath();
  ctx.roundRect(-w * 0.42, -w * 0.2, w * 0.84, w * 0.4, 10);
  ctx.fill();
  ctx.fillStyle = '#7a4420';
  ctx.beginPath();
  ctx.roundRect(-w * 0.42, -w * 0.2, w * 0.84, w * 0.12, 8);
  ctx.fill();
  for (const [x, y, c] of [[-0.25, 0, '#d8303f'], [0.05, 0.06, '#30a46c'], [0.28, -0.02, '#d8303f'], [-0.08, -0.08, '#f0a81c'], [0.18, 0.1, '#30a46c']]) {
    circle(ctx, x * w, y * w, w * 0.045, c);
  }
  ctx.fillStyle = '#c63542';
  ctx.fillRect(-w * 0.05, -w * 0.21, w * 0.1, w * 0.42);
}

function drawBucket(g, x, y, count) {
  const { ctx } = g;
  oval(ctx, x, y + 26, 30, 7, '#2d4f7a30');
  for (let j = 0; j < Math.min(count, 4); j++) {
    ctx.fillStyle = j % 2 ? '#7fd0c4' : '#e6b33c';
    const tx = x - 12 + j * 8;
    ctx.beginPath();
    ctx.moveTo(tx, y - 10);
    ctx.lineTo(tx - 7, y - 26);
    ctx.lineTo(tx + 7, y - 26);
    ctx.fill();
  }
  const grad = ctx.createLinearGradient(x - 24, 0, x + 24, 0);
  grad.addColorStop(0, '#5f6d7c');
  grad.addColorStop(0.4, '#c4ced8');
  grad.addColorStop(1, '#5f6d7c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 10);
  ctx.lineTo(x + 24, y - 10);
  ctx.lineTo(x + 19, y + 26);
  ctx.lineTo(x - 19, y + 26);
  ctx.closePath();
  ctx.fill();
  oval(ctx, x, y - 10, 24, 6, '#3a4552');
  if (count) g.text(String(count), x, y + 9, { size: 16, color: '#ffffff', stroke: '#2a3542', strokeWidth: 4 });
}

let lakeCache = null;
function drawFallbackLake(g) {
  const { ctx } = g;
  if (!lakeCache && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 200);
    sky.addColorStop(0, '#c99be0');
    sky.addColorStop(1, '#ffc8a0');
    x.fillStyle = sky;
    x.fillRect(0, 0, 1280, 200);
    const ice = x.createLinearGradient(0, 200, 0, 720);
    ice.addColorStop(0, '#e6eefc');
    ice.addColorStop(1, '#c9d6f2');
    x.fillStyle = ice;
    x.fillRect(0, 196, 1280, 524);
    x.fillStyle = '#2f6b4a';
    for (let px = 0; px < 1280; px += 46) {
      x.beginPath();
      x.moveTo(px, 200);
      x.lineTo(px + 23, 120 + (px * 37) % 40);
      x.lineTo(px + 46, 200);
      x.fill();
    }
    lakeCache = c;
  }
  if (lakeCache) ctx.drawImage(lakeCache, 0, 0);
}
