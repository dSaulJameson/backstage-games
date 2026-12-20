import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// Mic Cable Tug: two teams of two, best of three. Each pull is a press of A or B,
// alternating hands, timed to the beat. On-beat pulls are strongest, extra
// presses inside one beat do nothing, and teammates who both nail a HEAVE beat
// get a team bonus. The losing side slides into the mud-and-mustard pit.

const duration = 70;
const FEET = 612, ROPE_Y = FEET - 92, PIT = { x: 640, y: FEET + 6, rx: 150, ry: 40 };
const SCALE = 1.8;
const LIMIT = 110, MAX_PULL = 15, SPLASH = 2.9, C = 24;
const BEATS = [0.6, 0.55, 0.5];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dirOf = (team) => team === 0 ? -1 : 1;

function slotX(s, p) {
  const sign = p.team === 0 ? -1 : 1;
  return 640 + sign * (p.slot === 0 ? 252 : 392) + s.off;
}

function startRound(s) {
  s.round++;
  s.P = BEATS[Math.min(s.round - 1, BEATS.length - 1)];
  s.phase = 'ready';
  s.phaseT = 0;
  s.beat0 = s.t + 1.6 + s.P * 2;
  s.off = 0;
  s.v = 0;
  s.lastBeat = -99;
  s.heave = [{ beat: -1, n: 0, ok: 0 }, { beat: -1, n: 0, ok: 0 }];
  s.roundPower = [0, 0];
  for (const p of s.players) {
    p.last = null;
    p.lastBeat = -99;
    p.botBeat = 0;
    p.botAt = null;
    p.botBtn = null;
    p.pullT = 0;
    p.noteT = 0;
  }
  s.events.push({ type: 'tug_round', round: s.round });
}

function endRound(s, winner) {
  s.phase = 'splash';
  s.phaseT = 0;
  s.roundWinner = winner;
  s.wins[winner]++;
  s.splashed = false;
  for (const p of s.players) if (p.team !== winner) p.dunks++;
}

export default {
  id: 'tug',
  name: 'Mic Cable Tug',
  host: null,
  blurb: 'Pull in rhythm and drag the other team into the mustard pit.',
  howTo: [
    'Press your two pull buttons in turn, right on the beat. Steady beats wild mashing!',
    'Both teammates pulling on "HEAVE!" earns a big team bonus.',
    'Drag the other team into the pit. Best of three rounds.',
  ],
  controls: { a: 'Pull on the beat', b: 'Pull on the next beat' },
  layout: '2v2',
  minPlayers: 4,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const seen = [0, 0];
    const s = {
      t: 0, rng, round: 0, phase: 'ready', phaseT: 0, P: BEATS[0], beat0: 0, off: 0, v: 0, wins: [0, 0],
      roundWinner: -1, lastBeat: -99, heave: null, roundPower: [0, 0], splashed: false, heaveT: [9, 9],
      events: [], finished: false, ranking: null,
      players: participants.map((p) => ({
        ...p, slot: seen[p.team]++, last: null, lastBeat: -99, pullT: 0, lastQ: 0, note: '', noteT: 0, pulls: 0, great: 0,
        dunks: 0, botBeat: 0, botAt: null, botBtn: null,
      })),
    };
    startRound(s);
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.phaseT += dt;
    s.heaveT[0] += dt;
    s.heaveT[1] += dt;
    for (const p of s.players) {
      p.pullT = Math.max(0, p.pullT - dt);
      p.noteT = Math.max(0, p.noteT - dt);
    }
    const beatNow = Math.floor((s.t - s.beat0) / s.P + 1e-9);
    if (s.phase === 'ready' || s.phase === 'pull') {
      if (beatNow > s.lastBeat && beatNow >= -2) {
        s.lastBeat = beatNow;
        s.events.push({ type: 'tug_beat', beat: beatNow, heave: beatNow >= 0 && beatNow % 2 === 0 });
      }
    }
    if (s.phase === 'ready' && s.t >= s.beat0 - s.P / 2) {
      s.phase = 'pull';
      s.phaseT = 0;
    }
    if (s.phase === 'pull') {
      s.players.forEach((p, i) => {
        const input = inputs[i];
        const pressed = input.a ? 'a' : input.b ? 'b' : null;
        if (!pressed) return;
        if (pressed === p.last) {
          p.note = 'Switch hands!';
          p.noteT = 0.6;
          return;
        }
        p.last = pressed;
        const b = Math.round((s.t - s.beat0) / s.P);
        if (b < 0) return;
        if (p.lastBeat === b) {
          p.note = 'Too fast!';
          p.noteT = 0.5;
          return;
        }
        p.lastBeat = b;
        const q = clamp(1 - Math.abs(s.t - (s.beat0 + b * s.P)) / (s.P / 2), 0, 1);
        let power = 0.3 + 0.7 * Math.pow(q, 1.5);
        const losing = p.team === 0 ? s.off > 50 : s.off < -50;
        if (losing) power *= 1.15; // dig in!
        power *= 1 + s.phaseT / 9; // arms get stronger as the crowd cheers louder
        s.v += dirOf(p.team) * power * C;
        s.roundPower[p.team] += power;
        p.pulls++;
        p.pullT = 0.28;
        p.lastQ = q;
        if (q > 0.6) p.great++;
        p.note = q > 0.82 ? 'PERFECT!' : q > 0.6 ? 'Great!' : q > 0.35 ? 'OK' : (s.t < s.beat0 + b * s.P ? 'Early!' : 'Late!');
        p.noteT = 0.55;
        s.events.push({ type: 'tug_pull', x: slotX(s, p), y: ROPE_Y, q, team: p.team });
        // Team HEAVE: both teammates land a good pull on the same HEAVE beat.
        if (b % 2 === 0) {
          const h = s.heave[p.team];
          if (h.beat !== b) { h.beat = b; h.n = 0; h.ok = 0; }
          h.n++;
          if (q >= 0.45) h.ok++;
          if (h.n === 2 && h.ok === 2) {
            s.v += dirOf(p.team) * C * 1.1;
            s.heaveT[p.team] = 0;
            s.events.push({ type: 'tug_heave', x: p.team === 0 ? 385 : 895, y: ROPE_Y - 120, team: p.team });
          }
        }
      });
      s.off += s.v * dt;
      s.v *= Math.exp(-2.6 * dt);
      if (s.off >= LIMIT) endRound(s, 1);
      else if (s.off <= -LIMIT) endRound(s, 0);
      else if (s.phaseT >= MAX_PULL) {
        const lead = s.off < -1 ? 0 : s.off > 1 ? 1 : s.roundPower[0] > s.roundPower[1] ? 0 : s.roundPower[1] > s.roundPower[0] ? 1 : (s.rng() < 0.5 ? 0 : 1);
        endRound(s, lead);
      }
    } else if (s.phase === 'splash') {
      if (!s.splashed && s.phaseT >= 0.5) {
        s.splashed = true;
        s.events.push({ type: 'tug_splash', x: PIT.x, y: PIT.y - 10, team: 1 - s.roundWinner });
      }
      if (s.phaseT >= SPLASH) {
        if (s.wins[0] >= 2 || s.wins[1] >= 2) s.phase = 'over';
        else startRound(s);
      }
    }

    if (s.phase === 'over' || s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [s.wins[p.team], p.team === 0 ? -s.off : s.off],
        (p) => {
          const w = s.wins[p.team], l = s.wins[1 - p.team];
          return `${w > l ? 'Won' : w < l ? 'Lost' : 'Tied'} ${w}–${l} · ${p.great} great pulls`;
        });
    }
  },

  bot(s, i) {
    const p = s.players[i];
    if (s.phase !== 'pull' && s.phase !== 'ready') return {};
    const skill = p.skill, P = s.P;
    const current = Math.round((s.t - s.beat0) / P);
    if (p.botBeat < current - 0) p.botBeat = Math.max(p.botBeat, current);
    if (p.botAt === null) {
      const gauss = (s.rng() + s.rng() + s.rng() - 1.5) * 2;
      p.botAt = s.beat0 + p.botBeat * P + gauss * (0.025 + (1 - skill) * 0.15) + 0.01;
      p.botSkip = s.rng() < 0.02 + (1 - skill) * 0.26;
      p.botMash = s.rng() < (1 - skill) * 0.12;
    }
    if (s.t < p.botAt) return {};
    p.botBeat++;
    p.botAt = null;
    if (p.botSkip || s.phase !== 'pull') return {};
    if (p.botMash) return { a: p.botBtn !== 'a', b: p.botBtn === 'a' }; // a stray extra press
    const btn = p.botBtn === 'a' ? 'b' : 'a';
    p.botBtn = btn;
    return btn === 'a' ? { a: true } : { b: true };
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'tug_pull') {
        if (e.q > 0.82) g.puff(e.x, e.y, 5, { colors: ['#ffd348', '#ffffff'], shape: 'star', size: 3.4, speed: 90, life: 0.4, stroke: '#a8730c' });
        g.puff(e.x - dirOf(e.team) * 20, FEET, 4, { colors: ['#ffffff', '#dfe9f5'], size: 3, speed: 70, lift: 40, life: 0.4 });
      } else if (e.type === 'tug_heave') {
        const team = g.teams[e.team];
        g.callout(e.x, e.y, 'TEAM HEAVE!', team, { size: 30, life: 1 });
        g.ring(e.x, e.y + 60, 80, team.color, { from: 10, width: 7, life: 0.4 });
      } else if (e.type === 'tug_splash') {
        g.puff(e.x, e.y, 40, { colors: ['#5e3a1a', '#7a4a24', '#e8b820', '#f4cf3a', '#3e2410'], size: 6, speed: 360, lift: 200, grav: 600, life: 1, stroke: '#2a160a' });
        g.ring(e.x, e.y, 150, '#e8b820', { from: 20, width: 9, life: 0.5 });
        g.callout(e.x, e.y - 150, 'SPLOOSH!', { dark: '#5e3a1a' }, { size: 46, life: 1.6, color: '#f4cf3a' });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g;
    if (!g.background('mg_tug_bg', '#cfdcec')) drawYard(ctx);

    drawPit(ctx, s.t, false);
    drawSign(g);

    // Characters: losers slide into the pit during the splash.
    const order = s.players.slice().sort((a, b) => b.slot - a.slot);
    const pos = (p) => {
      let x = slotX(s, p), y = FEET, sunk = 0;
      if (s.phase === 'splash' || (s.phase === 'over' && s.roundWinner >= 0)) {
        const k = clamp(s.phaseT / 0.5, 0, 1), loser = p.team !== s.roundWinner;
        if (loser) {
          const tx = PIT.x + (p.team === 0 ? -1 : 1) * (p.slot === 0 ? 40 : 100);
          x += (tx - x) * k * k;
          y += 52 * k;
          sunk = k;
        }
      }
      return { x, y, sunk };
    };
    // The cable runs under the hands. Drawing it last also covered the
    // faces of the smaller crouched players on the outside of each team.
    drawRope(ctx, s, pos);
    for (const p of order) {
      const { x, y, sunk } = pos(p), ch = character(p.character), team = teams[p.team];
      const scale = SCALE / Math.max(ch.size, 0.88);
      const pulling = s.phase === 'pull';
      const lean = pulling ? 0.1 + (p.pullT > 0 ? 0.1 * p.pullT / 0.28 : 0) : 0.04;
      const won = (s.phase === 'splash' || s.phase === 'over') && p.team === s.roundWinner;
      const pose = sunk > 0 ? 'hit' : won ? 'cheer' : 'grab';
      oval(ctx, x, FEET + 3, 46, 12, '#4a5a7a40');
      oval(ctx, x, FEET + 3, 36, 8, team.color + '50');
      g.character(x, y, p.character, p.team, {
        scale, pose, progress: (0.28 - p.pullT) / 0.18, flip: p.team === 1, tilt: won || sunk ? 0 : dirOf(p.team) * lean,
        bob: won ? Math.abs(Math.sin(s.t * 12 + p.index)) * 6 : 0,
      });
      if (p.dunks > 0 && (!sunk || s.phaseT > 0.5)) drawMud(ctx, x, y - 40 * scale, scale, p.index, p.dunks);
    }
    if (s.phase === 'splash' || s.phase === 'over') drawPit(ctx, s.t, true);

    // Rhythm cues above each player.
    for (const p of s.players) {
      const { x, sunk } = pos(p);
      if (sunk > 0) continue;
      drawCue(g, s, p, x);
    }

    // Centre: HEAVE / HO beat word.
    if (s.phase === 'pull' || s.phase === 'ready') {
      const f = (s.t - s.beat0) / s.P, b = Math.round(f), since = (f - Math.floor(f)) * s.P;
      const near = Math.floor(f);
      if (s.phase === 'ready' && near < 0) {
        const word = near <= -3 ? `Round ${s.round}` : near === -2 ? 'Ready…' : 'Set…';
        g.text(word, 640, 150, { size: 46, color: '#fff6dc', stroke: '#2a3a5a', strokeWidth: 9 });
        if (near <= -3 && s.round === 3) g.text('FINAL ROUND!', 640, 196, { size: 26, color: '#ffd348', stroke: '#2a3a5a', strokeWidth: 6 });
      } else {
        const heave = near % 2 === 0, k = Math.max(0, 1 - since / 0.18);
        g.text(heave ? 'HEAVE!' : 'HO!', 640, 150, {
          size: (heave ? 54 : 40) * (1 + 0.18 * k), color: heave ? '#ffd348' : '#fff6dc', stroke: '#2a3a5a', strokeWidth: 9,
        });
        // beat dots
        for (let d = -2; d <= 2; d++) {
          const bb = near + d, x = 640 + d * 34, on = d === 0;
          circle(ctx, x, 196, on ? 9 : 6, bb % 2 === 0 ? (on ? '#ffd348' : '#ffd34880') : (on ? '#ffffff' : '#ffffff70'));
        }
        void b;
      }
    }

    // Team panels.
    for (const team of [0, 1]) {
      const left = team === 0, x = left ? 24 : 1256 - 330, T = teams[team];
      const mates = s.players.filter((p) => p.team === team);
      g.box(x, 18, 330, 50, 14, T.dark + 'f0', T.light, 2.5);
      g.text(mates.map((p) => character(p.character).name).join(' & '), x + (left ? 18 : 312), 43, { align: left ? 'left' : 'right', size: 20, color: '#fff' });
      for (let k = 0; k < 2; k++) {
        const px = left ? x + 330 + 22 + k * 30 : x - 22 - k * 30;
        circle(ctx, px, 43, 12, '#00000050');
        circle(ctx, px, 43, 10, k < s.wins[team] ? '#ffd348' : '#ffffff30');
        if (k < s.wins[team]) g.text('★', px, 44, { size: 13, color: '#a8730c' });
      }
      if (s.heaveT[team] < 0.6) {
        ctx.globalAlpha = 1 - s.heaveT[team] / 0.6;
        g.box(x - 3, 15, 336, 56, 16, null, '#ffd348', 5);
        ctx.globalAlpha = 1;
      }
    }
    clock(g, s.phase === 'pull' ? MAX_PULL - s.phaseT : MAX_PULL, 640, 80);

    if (s.phase === 'splash' && s.phaseT > 0.9) {
      const T = teams[s.roundWinner], names = s.players.filter((p) => p.team === s.roundWinner).map((p) => character(p.character).name).join(' & ');
      const done = s.wins[s.roundWinner] >= 2;
      g.box(340, 214, 600, 64, 18, T.dark + 'f0', '#ffd348', 3);
      g.text(done ? `${names} win the tug!` : `${names} take round ${s.round}!`, 640, 246, { size: 30, color: '#fff' });
    }
    g.effects(dt);
  },
};

// ---- drawing ----

function drawYard(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, 340);
  sky.addColorStop(0, '#8fa6e0');
  sky.addColorStop(1, '#f2c0b0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 340);
  ctx.fillStyle = '#eef3fb';
  ctx.fillRect(0, 330, 1280, 390);
  ctx.fillStyle = '#7a5434';
  for (let x = 40; x < 1280; x += 130) ctx.fillRect(x, 260, 16, 80);
  ctx.fillRect(0, 285, 1280, 10);
  ctx.fillRect(0, 312, 1280, 10);
}

let pitCache = null;
function pitArt() {
  if (pitCache || typeof document === 'undefined') return pitCache;
  const c = document.createElement('canvas'), SC = 2, w = PIT.rx * 2 + 40, h = PIT.ry * 2 + 40;
  c.width = w * SC;
  c.height = h * SC;
  const x = c.getContext('2d');
  if (!x) return null;
  x.scale(SC, SC);
  x.translate(w / 2, h / 2);
  // snowy rim with a soft shadow
  x.fillStyle = '#9aaccc';
  x.beginPath();
  x.ellipse(0, 4, PIT.rx + 14, PIT.ry + 10, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#f6f9ff';
  x.beginPath();
  x.ellipse(0, 0, PIT.rx + 12, PIT.ry + 9, 0, 0, Math.PI * 2);
  x.fill();
  const mud = x.createRadialGradient(0, 6, 8, 0, 0, PIT.rx);
  mud.addColorStop(0, '#7a4e26');
  mud.addColorStop(1, '#3e2410');
  x.fillStyle = mud;
  x.beginPath();
  x.ellipse(0, 2, PIT.rx, PIT.ry, 0, 0, Math.PI * 2);
  x.fill();
  // mustard swirls
  x.save();
  x.beginPath();
  x.ellipse(0, 2, PIT.rx - 4, PIT.ry - 3, 0, 0, Math.PI * 2);
  x.clip();
  x.strokeStyle = '#e8b820';
  x.lineWidth = 6;
  x.lineCap = 'round';
  for (const [cx, cy, r, a0] of [[-55, 4, 20, 0.3], [30, -6, 26, 2], [70, 10, 14, 4], [-10, 14, 16, 5.2]]) {
    x.beginPath();
    for (let k = 0; k < 26; k++) {
      const a = a0 + k * 0.32, rr = r * (1 - k / 32);
      x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.42);
    }
    x.stroke();
  }
  x.restore();
  pitCache = c;
  return c;
}

function drawPit(ctx, t, frontLip) {
  if (frontLip) {
    // The front half of the mud, drawn over anyone who has fallen in.
    ctx.save();
    ctx.beginPath();
    ctx.rect(PIT.x - PIT.rx - 20, PIT.y + 2, PIT.rx * 2 + 40, PIT.ry + 30);
    ctx.clip();
    const art = pitArt();
    if (art) ctx.drawImage(art, PIT.x - PIT.rx - 20, PIT.y - PIT.ry - 20, PIT.rx * 2 + 40, PIT.ry * 2 + 40);
    ctx.restore();
    return;
  }
  const art = pitArt();
  if (art) ctx.drawImage(art, PIT.x - PIT.rx - 20, PIT.y - PIT.ry - 20, PIT.rx * 2 + 40, PIT.ry * 2 + 40);
  else oval(ctx, PIT.x, PIT.y, PIT.rx, PIT.ry, '#5e3a1a');
  // bubbles pop slowly
  for (let k = 0; k < 4; k++) {
    const ph = (t * 0.6 + k * 0.27) % 1, bx = PIT.x - 70 + k * 46, by = PIT.y + 4 - (k % 2) * 10;
    ctx.globalAlpha = 1 - ph;
    circle(ctx, bx, by, 2 + ph * 6, k % 2 ? '#f4cf3a' : '#8a5a30');
  }
  ctx.globalAlpha = 1;
}

function drawSign(g) {
  const { ctx } = g, x = 640, y = 440;
  ctx.fillStyle = '#6a4424';
  ctx.fillRect(x - 4, y, 8, 120);
  g.box(x - 92, y - 26, 184, 50, 9, '#8a5a30', '#4a2c14', 3);
  g.text('MUSTARD PIT', x, y - 6, { size: 19, color: '#f4cf3a', stroke: '#3a2010', strokeWidth: 4 });
  g.text('no swimming', x, y + 14, { size: 12, color: '#fff1d0', weight: 'normal' });
}

function drawRope(ctx, s, pos) {
  const xs = s.players.map((p) => pos(p).x);
  const l = Math.min(...xs) - 70, r = Math.max(...xs) + 70;
  const mid = 640 + s.off;
  const sag = s.phase === 'pull' ? 4 + Math.max(0, 10 - Math.abs(s.v) * 0.08) : 18;
  const yAt = (x) => ROPE_Y + sag * (1 - Math.pow((x - mid) / ((r - l) / 2), 2));
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#00000030';
  ctx.lineWidth = 12;
  ctx.beginPath();
  for (let x = l; x <= r; x += 20) ctx.lineTo(x, yAt(x) + 5);
  ctx.stroke();
  ctx.strokeStyle = '#c89a5a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  for (let x = l; x <= r; x += 20) ctx.lineTo(x, yAt(x));
  ctx.stroke();
  // twisted strands
  ctx.strokeStyle = '#8a6430';
  ctx.lineWidth = 2.5;
  for (let x = l + ((s.off * 1) % 14 + 14) % 14; x < r; x += 14) {
    const y = yAt(x);
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 4);
    ctx.lineTo(x + 4, y + 4);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  // centre ribbon: the marker everyone watches
  const y = yAt(mid);
  ctx.fillStyle = '#e8343c';
  ctx.beginPath();
  ctx.moveTo(mid - 6, y);
  ctx.lineTo(mid + 6, y);
  ctx.lineTo(mid + 12, y + 34);
  ctx.lineTo(mid, y + 26);
  ctx.lineTo(mid - 12, y + 34);
  ctx.closePath();
  ctx.fill();
  circle(ctx, mid, y, 9, '#ff5a60');
  circle(ctx, mid - 2, y - 2, 3, '#ffc0c0');
}

function drawCue(g, s, p, x) {
  const { ctx, teams } = g, team = teams[p.team], ch = character(p.character);
  const top = FEET - 84 * SCALE * ch.size / Math.max(ch.size, 0.88) - 26;
  // name tag
  const w = ch.name.length * 11 + 28;
  g.box(x - w / 2, top - 15, w, 30, 10, team.dark + 'ee', team.light, 2);
  g.text(ch.name, x, top, { size: 18, color: '#fff' });
  if (s.phase !== 'pull' && s.phase !== 'ready') return;
  // The next button to press, with a ring that closes on the beat.
  const ctl = g.renderer?.controls?.[p.index];
  const nextA = p.last !== 'a';
  const label = nextA ? (ctl?.short?.throw || ctl?.throw || 'A') : (ctl?.short?.build || ctl?.build || 'B');
  const f = (s.t - s.beat0) / s.P, toNext = (Math.ceil(f) - f) * s.P, since = (f - Math.floor(f)) * s.P;
  const cy = top - 46;
  if (!p.isBot) {
    const r = 18 + 26 * clamp(toNext / s.P, 0, 1);
    ctx.strokeStyle = team.light;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const flash = since < 0.1;
    circle(ctx, x, cy, 18, flash ? '#ffd348' : nextA ? '#2f9e62' : '#d8394a');
    g.text(label.length > 3 ? label.slice(0, 3) : label, x, cy + 1, { size: label.length > 1 ? 13 : 20, color: '#fff', stroke: '#00000060', strokeWidth: 3 });
  } else if (p.pullT > 0) {
    circle(ctx, x, cy, 10 + 8 * (p.pullT / 0.28), team.color + 'aa');
  }
  if (p.noteT > 0) {
    ctx.globalAlpha = clamp(p.noteT / 0.2, 0, 1);
    const good = p.note === 'PERFECT!' || p.note === 'Great!';
    g.text(p.note, x, cy - 34 - (0.55 - p.noteT) * 20, {
      size: p.note === 'PERFECT!' ? 22 : 18, color: good ? '#ffd348' : p.note === 'OK' ? '#ffffff' : '#ffc0b0', stroke: '#2a3a5a', strokeWidth: 5,
    });
    ctx.globalAlpha = 1;
  }
}

function drawMud(ctx, x, y, scale, seed, dunks) {
  const r = (k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const n = Math.min(8, 3 + dunks * 2);
  for (let k = 0; k < n; k++) {
    const bx = x + (r(k) - 0.5) * 34 * scale, by = y + (r(k + 9) - 0.2) * 40 * scale;
    circle(ctx, bx, by, (3 + r(k + 4) * 4) * scale, k % 3 === 0 ? '#e8b820' : '#5e3a1a');
  }
}
