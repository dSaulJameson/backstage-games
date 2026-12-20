import { rankPlayers } from './session.js';
import { setPiece } from './sets.js';
import { character, oval, circle } from './graphics.js';

// Hot Mic: whoever holds the hot mic when the hidden set timer
// dings gets splatted. Point at someone and press A to toss it to them.

const duration = 100;
const RUG = { x: 640, y: 400, rx: 310, ry: 200 };
const SPLAT_TIME = 3.1, CATCH_LOCK = 0.3, BUFFER = 0.4;
const SEATS = {
  2: [180, 0],
  3: [-90, 30, 150],
  4: [-135, -45, 45, 135],
};
const HEARTS = { 2: 3, 3: 2, 4: 1 };
const TOSS_LINES = ['Not it!', 'Yours!', 'No thanks!', 'Catch!', 'Next up!', 'Hot hot hot!', 'Too loud!', 'Here you go!'];
const SPLAT_LINES = ['SPLAT!', 'FEEDBACK!', 'BUZZ!', 'CUT!'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function seat(i, n) {
  const a = SEATS[n][i] * Math.PI / 180;
  return { x: Math.round(RUG.x + Math.cos(a) * RUG.rx * 0.95), y: Math.round(RUG.y + Math.sin(a) * RUG.ry * 0.95) };
}

const alive = (s) => s.players.filter((p) => p.alive);
const owner = (c) => c.holder ?? c.to;
const twistRound = (s) => s.round >= (s.players.length === 4 ? 2 : 3);

function nextAlive(s, i) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const j = (i + k) % n;
    if (s.players[j].alive && j !== i) return j;
  }
  return i;
}

// The other living player whose direction best matches the stick.
function pickTarget(s, i, mx, my) {
  const me = s.players[i];
  let best = -1, score = -2;
  for (const q of s.players) {
    if (!q.alive || q.index === i) continue;
    const dx = q.seat.x - me.seat.x, dy = (q.seat.y - me.seat.y) * 1.4, len = Math.hypot(dx, dy) || 1;
    const d = (dx * mx + dy * my) / (len * Math.hypot(mx, my));
    if (d > score) { score = d; best = q.index; }
  }
  return best;
}

function startRound(s) {
  s.round++;
  s.phase = 'play';
  s.phaseT = 0;
  s.cakes = [];
  const living = alive(s).map((p) => p.index);
  const twist = twistRound(s) && living.length >= 2;
  const [lo, hi] = s.players.length === 4 ? [9, 15] : [7, 12];
  let first = s.lastSplat != null ? nextAlive(s, s.lastSplat) : living[Math.floor(s.rng() * living.length)];
  if (!s.players[first].alive) first = living[0];
  const holders = [first];
  if (twist) {
    // The second cake starts across the rug from the first.
    let far = -1, dist = -1;
    for (const j of living) {
      if (j === first) continue;
      const d = Math.hypot(s.players[j].seat.x - s.players[first].seat.x, s.players[j].seat.y - s.players[first].seat.y);
      if (d > dist) { dist = d; far = j; }
    }
    holders.push(far);
  }
  for (const h of holders) {
    const total = lo + (twist ? 2 : 0) + s.rng() * (hi - lo);
    s.cakes.push({ id: ++s.serial, holder: h, from: h, to: h, t: 0, dur: 0, timer: total, total, lock: 0.6, heldT: 0 });
    const p = s.players[h];
    if (!s.players[p.aim]?.alive || p.aim === h) p.aim = nextAlive(s, h);
  }
  for (const p of s.players) {
    p.buffer = 0;
    p.autoToss = false;
    if (p.alive && (!s.players[p.aim]?.alive || p.aim === p.index)) p.aim = nextAlive(s, p.index);
  }
  s.tickT = 0.3;
  s.events.push({ type: 'fruitcake_round', round: s.round, twist });
}

function toss(s, i, c) {
  const p = s.players[i];
  let to = p.aim;
  if (!s.players[to]?.alive || to === i) to = nextAlive(s, i);
  if (to === i) return;
  const q = s.players[to], dist = Math.hypot(q.seat.x - p.seat.x, q.seat.y - p.seat.y);
  c.holder = null;
  c.from = i;
  c.to = to;
  c.t = 0;
  c.dur = 0.22 + dist / 1050;
  c.heldT = 0;
  p.tosses++;
  p.tossT = 0.35;
  p.autoToss = false;
  q.lastFrom = i;
  s.events.push({ type: 'fruitcake_toss', x: p.seat.x, y: p.seat.y - 110, team: p.team, line: p.tosses + i * 3 });
}

function splat(s, c) {
  const who = owner(c), p = s.players[who];
  p.hearts = Math.max(0, p.hearts - 1);
  p.splats++;
  p.splatT = 0;
  if (p.hearts === 0) {
    p.alive = false;
    p.outAt = ++s.outs;
    p.outRound = s.round;
  }
  s.lastSplat = who;
  s.splat = { who, out: !p.alive, round: s.round };
  s.phase = 'splat';
  s.phaseT = 0;
  s.cakes = [];
  s.events.push({ type: 'fruitcake_ding', x: RUG.x, y: RUG.y - 40 });
  s.events.push({ type: 'fruitcake_splat', x: p.seat.x, y: p.seat.y - 50, team: p.team, out: !p.alive, line: s.serial + who });
}

export default {
  id: 'fruitcake',
  name: 'Hot Mic',
  host: null,
  blurb: 'Pass the hot mic before the set timer dings.',
  howTo: [
    'Point at someone and press A to toss them the hot mic.',
    'The set timer ticks faster and faster. Holding it at the DING? Feedback!',
    'Last one standing wins. Watch out for a second mic later on!',
  ],
  controls: { move: 'Point at a player', a: 'Toss the hot mic' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const n = participants.length;
    const s = {
      t: 0, rng, round: 0, phase: 'play', phaseT: 0, cakes: [], outs: 0, serial: 0, tickT: 0.3, lastSplat: null, splat: null,
      events: [], finished: false, ranking: null,
      players: participants.map((p, i) => ({
        ...p, seat: seat(i, n), alive: true, hearts: HEARTS[n], outAt: 0, outRound: 0, aim: (i + 1) % n, held: 0,
        tosses: 0, splats: 0, buffer: 0, autoToss: false, tossT: 0, splatT: 9, lastFrom: -1,
        botCake: 0, botHold: 0, botTarget: -1, botBuffered: 0,
      })),
    };
    startRound(s);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.phaseT += dt;
    for (const p of s.players) {
      p.tossT = Math.max(0, p.tossT - dt);
      p.splatT += dt;
      p.buffer = Math.max(0, p.buffer - dt);
    }
    if (s.phase === 'splat') {
      if (s.phaseT >= SPLAT_TIME) {
        if (alive(s).length <= 1) s.phase = 'over';
        else startRound(s);
      }
    } else if (s.phase === 'play') {
      s.players.forEach((p, i) => {
        if (!p.alive) return;
        const { mx, my, a } = inputs[i];
        if (Math.hypot(mx, my) > 0.4) {
          const t = pickTarget(s, i, mx, my);
          if (t >= 0) p.aim = t;
        }
        if (!a) return;
        const ready = s.cakes.find((c) => c.holder === i && c.lock <= 0);
        if (ready) toss(s, i, ready);
        else if (s.cakes.some((c) => owner(c) === i)) p.buffer = BUFFER;
      });
      for (const c of s.cakes) {
        if (c.holder === null) {
          c.t += dt;
          if (c.t >= c.dur) {
            const q = s.players[c.to];
            c.holder = c.to;
            c.heldT = 0;
            c.lock = q.buffer > 0 ? 0.1 : CATCH_LOCK;
            q.autoToss = q.buffer > 0;
            q.buffer = 0;
            if (!s.players[q.aim]?.alive || q.aim === q.index) q.aim = nextAlive(s, q.index);
            s.events.push({ type: 'fruitcake_catch', x: q.seat.x, y: q.seat.y - 95, quick: q.autoToss });
          }
        } else {
          c.lock -= dt;
          c.heldT += dt;
          s.players[c.holder].held += dt;
          const h = s.players[c.holder];
          if (c.lock <= 0 && h.autoToss) toss(s, c.holder, c);
        }
      }
      // The set timer: hidden length, ticking faster as it runs down.
      let urgent = 0;
      for (const c of s.cakes) {
        c.timer -= dt;
        urgent = Math.max(urgent, 1 - c.timer / c.total);
      }
      s.tickT -= dt;
      if (s.tickT <= 0) {
        s.tickT = 0.52 - 0.4 * Math.pow(clamp(urgent, 0, 1), 1.3);
        s.events.push({ type: 'fruitcake_tick', urgent });
      }
      const ding = s.cakes.filter((c) => c.timer <= 0).sort((a, b) => a.timer - b.timer)[0];
      if (ding) splat(s, ding);
    }

    if (s.phase === 'over' || s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.alive ? 1 : 0, p.alive ? 0 : p.outAt, p.hearts, -Math.round(p.held * 10)],
        (p) => p.alive ? (p.splats ? `Last one standing · ${p.hearts} ♥ left` : 'Never got splatted!') : `Splatted in round ${p.outRound}`);
    }
  },

  bot(s, i) {
    const p = s.players[i];
    if (s.phase !== 'play' || !p.alive) return {};
    const skill = p.skill;
    const mine = s.cakes.find((c) => c.holder === i);
    if (mine) {
      const urgent = 1 - mine.timer / mine.total;
      {
        if (p.botCake !== mine.id) {
          p.botCake = mine.id;
          let hold = 0.16 + (1 - skill) * 0.7 + s.rng() * (0.12 + (1 - skill) * 0.55);
          if (urgent > 0.55) hold *= 1 - skill * 0.55;
          if (s.rng() < (1 - skill) * 0.14) hold += 1.1; // "Ooh, is that a cherry?"
          p.botHold = hold;
          // Pick a target: strong players lob it far and avoid someone who already has a cake.
          const options = s.players.filter((q) => q.alive && q.index !== i);
          let best = options[0], bestScore = -1e9;
          for (const q of options) {
            const dist = Math.hypot(q.seat.x - p.seat.x, q.seat.y - p.seat.y);
            const busy = s.cakes.some((c) => owner(c) === q.index) ? 1 : 0;
            const score = skill * (dist / 300 - busy * 1.5) + (q.index === p.lastFrom ? 0.5 : 0) + s.rng() * 1.6;
            if (score > bestScore) { bestScore = score; best = q; }
          }
          p.botTarget = best.index;
        }
      }
      const q = s.players[p.botTarget]?.alive ? s.players[p.botTarget] : s.players[nextAlive(s, i)];
      const dx = q.seat.x - p.seat.x, dy = (q.seat.y - p.seat.y) * 1.4, len = Math.hypot(dx, dy) || 1;
      // Swing the aim toward the victim a moment before throwing, like a person would.
      if (mine.heldT < p.botHold * 0.45) return {};
      return { mx: dx / len, my: dy / len, a: mine.lock <= 0 && mine.heldT >= p.botHold };
    }
    // Quick hands: sharp players get ready to toss it straight back.
    const incoming = s.cakes.find((c) => c.holder === null && c.to === i);
    if (incoming && p.botBuffered !== incoming.id && incoming.dur - incoming.t < 0.25 && skill > 0.55) {
      p.botBuffered = incoming.id;
      if (s.rng() < (skill - 0.45) * (0.5 + (1 - incoming.timer / incoming.total))) return { a: true };
    }
    return {};
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'fruitcake_toss') {
        g.puff(e.x, e.y + 30, 6, { colors: ['#7a4422', '#c0392b', '#2f9e5f'], size: 2.8, speed: 90, life: 0.4 });
        g.callout(e.x, e.y, TOSS_LINES[e.line % TOSS_LINES.length], g.teams[e.team], { size: 20, life: 0.9 });
      } else if (e.type === 'fruitcake_catch') {
        g.puff(e.x, e.y, e.quick ? 12 : 6, { colors: e.quick ? ['#ffd348', '#ffffff'] : ['#7a4422', '#a8642e'], shape: e.quick ? 'star' : undefined, size: 3, speed: 100, life: 0.4 });
        if (e.quick) g.callout(e.x, e.y - 30, 'QUICK HANDS!', { dark: '#7a4422' }, { size: 18, life: 0.8 });
      } else if (e.type === 'fruitcake_ding') {
        g.ring(e.x, e.y, 150, '#ffd348', { from: 20, width: 10, life: 0.5 });
      } else if (e.type === 'fruitcake_splat') {
        g.puff(e.x, e.y, 34, { colors: ['#5a2e14', '#7a4422', '#a8642e', '#d0402f', '#2f9e5f', '#f0a030'], size: 6, speed: 330, lift: 120, grav: 520, life: 0.9, stroke: '#2a160a' });
        g.ring(e.x, e.y, 110, '#7a4422', { from: 10, width: 9, life: 0.45 });
        g.callout(e.x, e.y - 70, SPLAT_LINES[e.line % SPLAT_LINES.length], g.teams[e.team], { size: 38, life: 1.5 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g;
    setPiece(g,'fruitcake',s.t);
    const urgent = s.cakes.reduce((m, c) => Math.max(m, clamp(1 - c.timer / c.total, 0, 1)), 0);

    // Follow the hot mic. Keep its target arrow in front of the lighting.
    for(const mic of s.cakes){
      const p=s.players[owner(mic)]
      if(!p)continue
      const {x,y}=p.seat
      const light=ctx.createLinearGradient(640,65,x,y)
      light.addColorStop(0,'#ffecd000');light.addColorStop(.75,'#fff3c349');light.addColorStop(1,'#ffb94924')
      ctx.fillStyle=light;ctx.beginPath();ctx.moveTo(625,67);ctx.lineTo(655,67)
      ctx.lineTo(x+96,y);ctx.lineTo(x-96,y);ctx.closePath();ctx.fill()
      oval(ctx,x,y,96,23,'#ffc57866')
    }
    drawTimer(g, s, urgent);

    // Aim arrows for whoever holds a cake.
    for (const c of s.cakes) {
      if (c.holder === null) continue;
      const p = s.players[c.holder], q = s.players[p.aim];
      if (!q || !q.alive || q.index === p.index) continue;
      drawAim(ctx, p, q, teams[p.team], s.t);
    }

    const order = s.players.slice().sort((a, b) => a.seat.y - b.seat.y);
    for (const p of order) drawPlayer(g, s, p, urgent);

    for (const c of s.cakes) drawCake(g, s, c, urgent);

    g.effects(dt);

    // HUD
    g.box(24, 18, 300, 42, 12, '#2a1610e6', '#e8c27a');
    g.text('Hot Mic', 42, 39, { align: 'left', size: 22, color: '#fff1ca' });
    const left = alive(s).length;
    g.box(1046, 18, 210, 42, 12, '#2a1610e6', '#e8c27a');
    g.text(`Round ${s.round} · ${left} left`, 1151, 39, { size: 21, color: '#fff1ca' });

    if (s.phase === 'play' && s.phaseT < 1.7) {
      const k = Math.min(1, s.phaseT / 0.18), fade = clamp((1.7 - s.phaseT) / 0.3, 0, 1);
      ctx.globalAlpha = fade;
      const twist = s.cakes.length > 1, by = s.players.length === 3 ? 630 : 120; // keep clear of a top seat
      g.text(twist ? 'DOUBLE MIC!' : `Round ${s.round}`, 640, by, { size: 46 * (0.6 + 0.4 * k), color: twist ? '#ffd348' : '#fff6dc', stroke: '#3a1a0c', strokeWidth: 9 });
      if (twist) g.text('Two mics, two timers!', 640, by + 42, { size: 22, color: '#fff6dc', stroke: '#3a1a0c', strokeWidth: 6 });
      ctx.globalAlpha = 1;
    }
    if (s.round === 1 && s.phase === 'play' && s.phaseT < 6) {
      ctx.globalAlpha = clamp((6 - s.phaseT) / 0.6, 0, 1);
      g.box(390, 650, 500, 40, 14, '#2a1610d0');
      g.text('Point the stick at someone · press A to toss!', 640, 670, { size: 19, color: '#fff1ca' });
      ctx.globalAlpha = 1;
    }
    if (s.phase === 'splat' || s.phase === 'over') {
      const sp = s.splat, p = s.players[sp.who], name = character(p.character).name;
      if (s.phaseT < 0.9) {
        const k = 1 + Math.max(0, 0.25 - s.phaseT) * 2;
        g.text('DING!', 640, 300, { size: 92 * k, color: '#ffd348', stroke: '#5a2010', strokeWidth: 12 });
      } else {
        const msg = sp.out ? `${name} is out!` : `${name} loses a heart!`;
        const w = Math.max(360, msg.length * 21 + 60);
        g.box(640 - w / 2, 92, w, 62, 18, teams[p.team].dark + 'f2', '#ffd348', 3);
        g.text(msg, 640, 123, { size: 34, color: '#fff' });
      }
    }
  },
};

// ---- drawing ----


function drawTimer(g, s, urgent) {
  const { ctx } = g;
  const ding = s.phase !== 'play' && s.phaseT < 0.9;
  const shake = s.phase === 'play' ? urgent * urgent * 5 * Math.sin(s.t * 70) : ding ? Math.sin(s.t * 90) * 6 : 0;
  const x = 640 + shake, y = 392;
  oval(ctx, 640, y + 44, 70, 16, '#00000040');
  // body: a chunky cream-and-red kitchen timer
  const body = ctx.createRadialGradient(x - 18, y - 22, 6, x, y, 66);
  body.addColorStop(0, ding ? '#fff6c0' : '#fff2dc');
  body.addColorStop(1, ding ? '#ffd24a' : '#e7cfa6');
  ctx.fillStyle = '#b8323a';
  ctx.beginPath();
  ctx.arc(x, y, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, 52, 0, Math.PI * 2);
  ctx.fill();
  // bell on top
  ctx.fillStyle = '#d9a43a';
  ctx.beginPath();
  ctx.ellipse(x, y - 64, 18, 10, 0, Math.PI, 0);
  ctx.fill();
  circle(ctx, x, y - 76, 5, '#d9a43a');
  // tick marks with no numbers: nobody knows how long it is set for
  ctx.strokeStyle = '#7a4a2a';
  ctx.lineWidth = 3;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40);
    ctx.lineTo(x + Math.cos(a) * 47, y + Math.sin(a) * 47);
    ctx.stroke();
  }
  g.text('?', x, y + 18, { size: 22, color: '#b8323a' });
  // The needle jitters faster as the timer runs down.
  const a = s.t * (2 + urgent * 14) + Math.sin(s.t * 9) * 0.3;
  ctx.strokeStyle = '#3a1a0c';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * 36, y + Math.sin(a) * 36);
  ctx.stroke();
  ctx.lineCap = 'butt';
  circle(ctx, x, y, 7, '#b8323a');
  if (s.phase === 'play' && urgent > 0.5) {
    ctx.globalAlpha = (urgent - 0.5) * 1.4 * (0.5 + 0.5 * Math.sin(s.t * (8 + urgent * 20)));
    ctx.strokeStyle = '#ffdf6b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawAim(ctx, p, q, team, t) {
  const x0 = p.seat.x, y0 = p.seat.y - 60, x1 = q.seat.x, y1 = q.seat.y - 60;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - 50 - Math.hypot(x1 - x0, y1 - y0) * 0.12;
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.lineDashOffset = -t * 60;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#00000050';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + 3);
  ctx.quadraticCurveTo(mx, my + 3, x1, y1 + 3);
  ctx.stroke();
  ctx.strokeStyle = team.light;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx, my, x1, y1);
  ctx.stroke();
  ctx.restore();
  // pulsing target ring at the receiver's feet
  const r = 46 + Math.sin(t * 10) * 4;
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(q.seat.x, q.seat.y, r, r * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPlayer(g, s, p, urgent) {
  const { ctx, teams } = g, team = teams[p.team], ch = character(p.character);
  const persp = 0.9 + 0.16 * (p.seat.y - 200) / 340;
  const scale = 1.51 * persp / Math.max(ch.size, 0.9);
  const holding = s.cakes.some((c) => c.holder === p.index);
  const incoming = s.cakes.some((c) => c.holder === null && c.to === p.index);
  const splatNow = s.splat && s.splat.who === p.index && s.phase !== 'play';
  oval(ctx, p.seat.x, p.seat.y + 2, 38 * persp, 11 * persp, '#00000055');
  oval(ctx, p.seat.x, p.seat.y + 2, 30 * persp, 8 * persp, team.color + '70');
  const pose = !p.alive || splatNow ? 'hit' : p.tossT > 0 ? 'throw' : holding ? (urgent > 0.6 ? 'hit' : 'idle')
    : incoming ? 'hit' : s.phase !== 'play' ? 'cheer' : 'idle';
  const jitter = holding && urgent > 0.6 ? Math.sin(s.t * 60 + p.index) * urgent * 2.5 : 0;
  const squash = p.splatT < 0.3 ? 1 - p.splatT / 0.3 : 0;
  ctx.save();
  if (!p.alive) ctx.globalAlpha = 0.85;
  g.character(p.seat.x + jitter, p.seat.y, p.character, p.team, {
    scale, pose, progress: 1 - p.tossT / 0.35, flip: p.seat.x > 640, squash, bob: pose === 'cheer' ? Math.abs(Math.sin(s.t * 12 + p.index)) * 5 : 0,
  });
  ctx.restore();
  if (p.splats > 0 && (p.splatT > 0.08)) drawGoo(ctx, p.seat.x, p.seat.y - 50 * scale, scale, p.index, !p.alive ? 1 : 0.55);

  // Name plate with hearts.
  const y = p.seat.y + 26, name = ch.name;
  const w = Math.max(116, name.length * 11 + 36 + (p.hearts > 0 ? 0 : 0));
  g.box(p.seat.x - w / 2, y - 15, w, 30, 11, p.alive ? team.dark + 'f0' : '#3a3030e8', p.alive ? team.light : '#8a7a70', 2);
  g.text(name, p.seat.x, y, { size: 18, color: p.alive ? '#fff' : '#c8bcb0' });
  if (HEARTS[s.players.length] > 1) {
    const hearts = HEARTS[s.players.length];
    g.box(p.seat.x - hearts * 12 - 6, y + 16, hearts * 24 + 12, 22, 9, '#1a0c08c8');
    for (let k = 0; k < hearts; k++) {
      heart(ctx, p.seat.x - (hearts - 1) * 12 + k * 24, y + 27, 8, k < p.hearts ? '#ff5a6e' : '#00000060');
    }
  }
  if (!p.alive) {
    g.box(p.seat.x + w / 2 - 8, y - 13, 48, 26, 9, '#7a2410', '#ffb0a0', 2);
    g.text('OUT', p.seat.x + w / 2 + 16, y, { size: 15, color: '#fff' });
  }
}

function drawGoo(ctx, x, y, scale, seed, amount) {
  // Fruitcake goo: a few brown blobs with candied cherries, fixed per player.
  const r = (k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  ctx.save();
  ctx.globalAlpha = amount;
  for (let k = 0; k < 5; k++) {
    const bx = x + (r(k) - 0.5) * 40 * scale, by = y + (r(k + 9) - 0.7) * 50 * scale, br = (5 + r(k + 3) * 6) * scale;
    circle(ctx, bx, by, br, '#5e3218');
    circle(ctx, bx - br * 0.3, by - br * 0.3, br * 0.45, '#8a5228');
  }
  for (let k = 0; k < 4; k++) {
    const bx = x + (r(k + 20) - 0.5) * 36 * scale, by = y + (r(k + 30) - 0.7) * 44 * scale;
    circle(ctx, bx, by, 3.2 * scale, k % 2 ? '#d0302f' : '#3a9a50');
  }
  // a candied cherry sits proudly on top of the mess
  circle(ctx, x + 2 * scale, y - 34 * scale, 6 * scale, '#d0302f');
  circle(ctx, x, y - 36 * scale, 2 * scale, '#ffb0a8');
  ctx.restore();
}

function heart(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.4, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.fill();
}

// Hold the microphone alongside the face, clear of the names and top marquee.
const handY = p => 75 * (0.9 + 0.16 * (p.seat.y - 200) / 340)
const handX = p => p.seat.x+(p.seat.x>640?-62:62)

function cakePos(s, c) {
  if (c.holder !== null) {
    const p = s.players[c.holder];
    return { x: handX(p), y: p.seat.y - handY(p), rot: 0 };
  }
  const p = s.players[c.from], q = s.players[c.to], k = clamp(c.t / c.dur, 0, 1);
  const x0 = handX(p), y0 = p.seat.y - handY(p), x1 = handX(q), y1 = q.seat.y - handY(q);
  const h = Math.min(60 + Math.hypot(x1-x0,y1-y0)*.18,(y0+y1)*.5-104);
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k - 4 * h * k * (1 - k), rot: k * Math.PI * 2 * (x1 > x0 ? 1 : -1) };
}

function drawCake(g, s, c, urgent) {
  const { ctx } = g, pos = cakePos(s, c), u = clamp(1 - c.timer / c.total, 0, 1);
  const shake = u > 0.55 ? Math.sin(s.t * 55 + c.id) * (u - 0.55) * 8 : 0;
  const x = pos.x + shake, y = pos.y;
  // heat glow grows as the timer runs down
  if (u > 0.3) {
    const glow = ctx.createRadialGradient(x, y, 8, x, y, 70);
    glow.addColorStop(0, `rgba(255,140,40,${(u - 0.3) * 0.75})`);
    glow.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 70, 0, Math.PI * 2);
    ctx.fill();
  }
  // steam wisps
  ctx.strokeStyle = `rgba(255,255,255,${0.25 + u * 0.5})`;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const sx = x - 16 + k * 16, ph = s.t * (3 + u * 6) + k * 2;
    ctx.beginPath();
    for (let j = 0; j <= 6; j++) {
      const yy = y - 30 - j * (5 + u * 3);
      ctx.lineTo(sx + Math.sin(ph + j * 0.9) * 5, yy);
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pos.rot);
  ctx.rotate(.65);
  ctx.lineWidth=4;
  ctx.strokeStyle='#0d0919';
  ctx.fillStyle='#ffc832';
  ctx.beginPath();
  ctx.roundRect(-9,-8,18,47,5);
  ctx.fill();ctx.stroke();
  ctx.fillStyle='#16132c';
  ctx.fillRect(-7,10,14,6);
  circle(ctx,0,-17,23,'#0d0919');
  circle(ctx,0,-17,19,'#dff8ff');
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++) {
    if(i*i+j*j<8)circle(ctx,i*6,j*6-17,2.35,'#698aaf');
  }
  ctx.fillRect(-20,-19,40,4);
  ctx.restore();
}
