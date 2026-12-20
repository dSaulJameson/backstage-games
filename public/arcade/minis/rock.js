import { rankPlayers } from './session.js';
import { character, clock, oval, circle } from './graphics.js';

// Original call-and-response riffs for three buttons.
const duration = 72;
const TOP = 196, HIT_Y = 470, PERFECT = 0.06, GOOD = 0.135;
const KEYS = ['a', 'b', 'c'];
const ACTS = ['throw', 'build', 'special'];
const GEMS = [
  { color: '#ffc83d', dark: '#8a5a08', light: '#fff0b8' },
  { color: '#ff6b8b', dark: '#8f2338', light: '#ffd0da' },
  { color: '#5ec8ff', dark: '#1d5590', light: '#cdeeff' },
];
const SEMI = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const semi = (name) => {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  return SEMI[m[1]] + Number(m[2]) * 12;
};
const hz = (n) => 440 * 2 ** ((n - 57) / 12);
const SONGS = [
  {
    name: 'Soundcheck', bpm: 112, approach: 1.6, aMax: 'D4', cMin: 'G4', gap: 0,
    lead: `C4 C4 E4 G4 A4:2 G4 E4 D4 D4 F4 A4 G4:2 E4 D4
      C4 E4 G4 A4 C5:2 A4 G4 F4 D4 E4 G4 C4:4
      C4 C4 E4 G4 A4:2 G4 E4 D4 D4 F4 A4 G4:2 E4 D4
      C4 E4 G4 A4 C5:2 A4 G4 F4 D4 E4 G4 C4:4`,
  },
  {
    name: 'Last Call', bpm: 132, approach: 1.3, aMax: 'D4', cMin: 'G4', gap: 1.2,
    lead: `E4 E4:.5 G4:.5 A4 C5 A4 G4 E4 D4 C4 C4:.5 D4:.5 E4 G4 F4 E4 D4:2
      A3 C4 E4 A4 C5:2 A4 G4 E4:.5 D4:.5 E4 G4 A4 E4 C4 D4:2
      E4 E4:.5 G4:.5 A4 C5 A4 G4 E4 D4 C4 C4:.5 D4:.5 E4 G4 F4 E4 D4:2
      A3 C4 E4 A4 C5:2 A4 G4 E4:.5 D4:.5 E4 G4 A4 E4 C4 A3:2`,
  },
];
const ENCORE_BEATS = 16;
const START = 2.3;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const CHEERS = ['ROCK ON!', 'SHREDDING!', 'Sold out!', 'Air guitar hero!', 'Bring it home!', 'LEGEND!'];
const OOPS = ['Clunk!', 'Wrong fret!', 'Ouch, my ears!', 'Out of tune!'];

function buildChart() {
  const notes = [], sections = [], beats = [];
  let t = START;
  SONGS.forEach((song, k) => {
    t += song.gap;
    const beat = 60 / song.bpm, start = t, aMax = semi(song.aMax), cMin = semi(song.cMin);
    const parsed = song.lead.trim().split(/\s+/).map((tok) => {
      const [n, b] = tok.split(':');
      return [semi(n), b ? Number(b) : 1];
    });
    const total = parsed.reduce((sum, [, b]) => sum + b, 0);
    let pos = 0;
    for (const [n, b] of parsed) {
      notes.push({
        t: start + pos * beat, lane: n <= aMax ? 0 : n >= cMin ? 2 : 1, f: hz(n), ap: song.approach,
        sec: k, encore: k === SONGS.length - 1 && pos >= total - ENCORE_BEATS,
      });
      pos += b;
    }
    for (let b = 0; b < total; b++) beats.push({ t: start + b * beat, ap: song.approach, bar: b % 4 === 0 });
    sections.push({ name: song.name, start, end: start + total * beat, bpm: song.bpm, encoreAt: start + (total - ENCORE_BEATS) * beat });
    t = start + total * beat;
  });
  return { notes, sections, beats, end: notes[notes.length - 1].t + 1.5 };
}
const CHART = buildChart();

function geo(i, n) {
  const slot = 1040 / n, cx = 120 + slot * (i + 0.5), w = Math.min(slot - 34, 300);
  return { cx, left: cx - w / 2, w, sub: w / 3 };
}
const gemX = (gm, lane) => gm.left + gm.sub * (lane + 0.5);
const noteY = (note, t) => HIT_Y - (note.t - t) / note.ap * (HIT_Y - TOP);

function keyLabel(g, i, lane) {
  const c = g.renderer?.controls?.[i];
  if (!c) return 'ABC'[lane];
  const short = c.short?.[ACTS[lane]];
  const label = short ? short.replace(/^btn\s*/, '') : c[ACTS[lane]];
  return label && label.length <= 3 ? label : 'ABC'[lane];
}

function sectionAt(t) {
  let k = 0;
  CHART.sections.forEach((sec, i) => { if (t >= sec.start - 1.4) k = i; });
  return k;
}

function judge(s, p, i, j, quality) {
  const note = CHART.notes[j], gm = geo(i, s.players.length);
  p.res[j] = quality;
  p.combo++;
  p.best = Math.max(p.best, p.combo);
  p.mult = Math.min(4, 1 + Math.floor(p.combo / 8));
  const base = quality === 1 ? 100 : 60;
  p.score += base * p.mult * (note.encore ? 2 : 1);
  if (quality === 1) p.perfects++;
  p.fb = quality === 1 ? 'PERFECT' : 'GOOD';
  p.fbT = 0.42;
  p.strum = 0.14;
  p.flash[note.lane] = 0.16;
  const x = gemX(gm, note.lane);
  // The first player to land a note sounds it, so the room hears the riff once.
  s.events.push({ type: s.sounded[j] ? 'rockHit' : 'note', frequency: note.f, x, y: HIT_Y, lane: note.lane, perfect: quality === 1 });
  s.sounded[j] = 1;
  if (p.combo > 0 && p.combo % 16 === 0) {
    s.events.push({ type: 'rockCall', x: gm.cx, y: HIT_Y - 120, team: p.team, text: `${p.combo} STREAK! ${CHEERS[(p.combo / 16 + i) % CHEERS.length]}` });
  }
}

function breakCombo(s, p, i, label) {
  const gm = geo(i, s.players.length);
  if (p.combo >= 12) s.events.push({ type: 'rockCall', x: gm.cx, y: HIT_Y - 120, team: p.team, text: OOPS[(p.misses + i) % OOPS.length] });
  p.combo = 0;
  p.mult = 1;
  p.fb = label;
  p.fbT = 0.42;
  p.oops = 0.3;
}

export default {
  id: 'rock',
  name: 'House Band',
  host: null,
  blurb: 'Hit three buttons in time with the band.',
  howTo: [
    'Press the matching button as each note crosses your line.',
    'Every hit plays the tune. Streaks raise your multiplier!',
    'The last verse is the Encore: double points.',
  ],
  controls: { a: 'Left note', b: 'Middle note', c: 'Right note' },
  layout: 'ffa',
  music: null, // the players are the band: no riff underneath
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    return {
      t: 0, rng, events: [], finished: false, ranking: null, called: 0,
      sounded: CHART.notes.map(() => 0),
      players: participants.map((p) => ({
        ...p, score: 0, combo: 0, best: 0, mult: 1, perfects: 0, misses: 0, cursor: 0,
        res: CHART.notes.map(() => 0), fb: '', fbT: 0, strum: 0, oops: 0, flash: [0, 0, 0], plan: null,
      })),
    };
  },

  step(s, inputs, dt) {
    s.t += dt;
    const { notes, sections } = CHART;
    // Section banners: the second riff, then the encore.
    const calls = [[sections[1].start - 1.6, 'TEMPO UP! Deck the Halls'], [sections[1].encoreAt - 0.9, 'ENCORE! Double points!']];
    while (s.called < calls.length && s.t >= calls[s.called][0]) {
      s.events.push({ type: s.called ? 'present' : 'pickup' });
      s.events.push({ type: 'rockBanner', text: calls[s.called][1] });
      s.called++;
    }
    let missSound = false;
    s.players.forEach((p, i) => {
      const input = inputs[i];
      p.fbT = Math.max(0, p.fbT - dt);
      p.strum = Math.max(0, p.strum - dt);
      p.oops = Math.max(0, p.oops - dt);
      for (let k = 0; k < 3; k++) p.flash[k] = Math.max(0, p.flash[k] - dt);
      KEYS.forEach((key, lane) => {
        if (!input[key]) return;
        let found = -1;
        for (let j = p.cursor; j < notes.length && notes[j].t <= s.t + GOOD; j++) {
          if (!p.res[j] && notes[j].lane === lane && Math.abs(notes[j].t - s.t) <= GOOD) {
            found = j;
            break;
          }
        }
        if (found >= 0) judge(s, p, i, found, Math.abs(notes[found].t - s.t) <= PERFECT ? 1 : 2);
        else {
          p.flash[lane] = 0.1;
          breakCombo(s, p, i, 'OOPS');
          s.events.push({ type: 'empty' });
        }
      });
      while (p.cursor < notes.length && (p.res[p.cursor] || notes[p.cursor].t < s.t - GOOD)) {
        if (!p.res[p.cursor]) {
          p.res[p.cursor] = 3;
          p.misses++;
          breakCombo(s, p, i, 'MISS');
          const gm = geo(i, s.players.length);
          s.events.push({ type: missSound ? 'rockMiss' : 'rock_miss', x: gemX(gm, notes[p.cursor].lane), y: HIT_Y });
          missSound = true;
        }
        p.cursor++;
      }
    });
    if (s.t >= CHART.end - 1e-8 || s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.score, p.perfects, p.best],
        (p) => `${p.score.toLocaleString('en-US')} pts · ${Math.round(100 * (notes.length - p.misses) / notes.length)}% hit`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], notes = CHART.notes;
    let plan = p.plan;
    if (!plan || plan.done) {
      let j = Math.max(p.cursor, plan ? plan.j + 1 : 0);
      while (j < notes.length && (p.res[j] || notes[j].t < s.t - 0.03)) j++;
      if (j >= notes.length) return {};
      const note = notes[j], gap = j > 0 ? note.t - notes[j - 1].t : 1;
      const rough = 1 - p.skill, dense = gap < 0.3 ? 1 : 0;
      const sigma = 0.014 + rough * 0.078;
      const offset = (s.rng() + s.rng() + s.rng() - 1.5) * 2 * sigma;
      const skip = s.rng() < 0.015 + rough * 0.2 + dense * rough * 0.18;
      const lane = s.rng() < rough * 0.05 ? (note.lane + 1) % 3 : note.lane;
      plan = p.plan = { j, at: note.t + offset, skip, lane, done: false };
    }
    if (plan.skip) {
      if (s.t >= notes[plan.j].t) plan.done = true;
      return {};
    }
    if (s.t + dt >= plan.at) {
      plan.done = true;
      return { [KEYS[plan.lane]]: true };
    }
    return {};
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'note' || e.type === 'rockHit') {
        const gem = GEMS[e.lane];
        g.ring(e.x, e.y, e.perfect ? 48 : 36, gem.light, { from: 12, width: e.perfect ? 7 : 4, life: 0.32 });
        g.puff(e.x, e.y, e.perfect ? 10 : 5, {
          colors: [gem.color, gem.light, '#ffffff'], shape: e.perfect ? 'note' : undefined,
          size: e.perfect ? 7 : 3.5, speed: 170, lift: 120, grav: 120, life: 0.6, stroke: gem.dark,
        });
      } else if (e.type === 'rock_miss' || e.type === 'rockMiss') {
        g.puff(e.x, e.y, 5, { colors: ['#6e6380', '#3a3346'], size: 3.4, speed: 80, grav: 260, life: 0.4, stroke: null });
      } else if (e.type === 'rockCall') {
        const team = g.teams[e.team];
        g.callout(e.x, e.y, e.text, team, { size: 22, life: 1.2, color: team.light });
      } else if (e.type === 'rockBanner') {
        g.callout(640, 136, e.text, { dark: '#4a1030' }, { size: 38, life: 2.1, color: '#ffd348', rise: 8 });
        g.puff(640, 136, 26, { colors: ['#ffd348', '#ff6b8b', '#5ec8ff'], shape: 'star', size: 6, speed: 260, grav: 140, life: 0.9, stroke: '#4a1030' });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g, n = s.players.length, t = s.t;
    const k = sectionAt(t), sec = CHART.sections[k];
    if (!g.background('mg_rock_bg', '#1b0d1e')) drawFallbackStage(g, t);
    // A soft spotlight wash that pulses on the beat.
    const beatLen = 60 / sec.bpm, phase = ((t - sec.start) / beatLen % 1 + 1) % 1;
    const pulse = t > sec.start - 0.1 && t < sec.end ? Math.pow(1 - phase, 3) : 0;

    g.box(24, 18, 270, 42, 12, '#24101fe8', '#e7a85b');
    g.text('House Band', 42, 39, { align: 'left', size: 21, color: '#fff1d6' });
    clock(g, Math.min(duration, CHART.end) - t);
    const encore = t >= CHART.sections[1].encoreAt - 0.05 && t < CHART.end;
    g.box(940, 18, 316, 42, 12, encore ? '#6b1438ee' : '#24101fe8', encore ? '#ffd348' : '#e7a85b');
    g.text(encore ? '★ ENCORE ×2 ★' : `♪ ${sec.name}`, 1098, 39, { size: 21, color: encore ? '#ffd348' : '#fff1d6' });
    // Song progress under the title.
    const prog = clamp((t - START) / (CHART.end - 1.5 - START), 0, 1);
    g.box(24, 66, 270, 8, 4, '#00000066');
    g.box(24, 66, Math.max(8, 270 * prog), 8, 4, '#e7a85b');

    s.players.forEach((p, i) => {
      const gm = geo(i, n), team = teams[p.team], ch = character(p.character);
      // Highway
      ctx.save();
      ctx.shadowColor = '#000000aa';
      ctx.shadowBlur = 18;
      g.box(gm.left - 6, TOP - 46, gm.w + 12, HIT_Y - TOP + 98, 16, '#0d0716d9');
      ctx.restore();
      const glow = ctx.createLinearGradient(0, TOP - 40, 0, HIT_Y + 40);
      glow.addColorStop(0, team.color + '00');
      glow.addColorStop(1, team.color + (p.combo >= 8 ? '55' : '2a'));
      ctx.fillStyle = glow;
      ctx.fillRect(gm.left, TOP - 40, gm.w, HIT_Y - TOP + 80);
      for (let lane = 1; lane < 3; lane++) {
        ctx.fillStyle = '#ffffff1c';
        ctx.fillRect(gm.left + gm.sub * lane - 1, TOP - 40, 2, HIT_Y - TOP + 80);
      }
      // Beat lines scroll with the notes.
      for (const b of CHART.beats) {
        const y = noteY(b, t);
        if (y < TOP - 36 || y > HIT_Y + 36) continue;
        ctx.fillStyle = b.bar ? '#ffffff30' : '#ffffff14';
        ctx.fillRect(gm.left + 4, y - (b.bar ? 1.5 : 0.5), gm.w - 8, b.bar ? 3 : 1);
      }
      g.box(gm.left - 6, TOP - 46, gm.w + 12, HIT_Y - TOP + 98, 16, null, team.color, p.combo >= 8 ? 4 : 2.5);
      // Header: name, score, multiplier.
      g.box(gm.left - 6, TOP - 98, gm.w + 12, 46, 14, team.dark, team.light, 2);
      g.badge(p.character, team, gm.left - 3, TOP - 95, 40);
      g.text(ch.name, gm.left + 46, TOP - 75, { maxWidth: gm.w - 126, align: 'left', size: n === 4 ? 19 : 22, color: '#ffffff' });
      g.text(p.score.toLocaleString('en-US'), gm.left + gm.w - 6, TOP - 75, { align: 'right', size: n === 4 ? 22 : 26, color: '#ffe9a6' });
      // Hit line and targets
      ctx.fillStyle = '#ffffff55';
      ctx.fillRect(gm.left, HIT_Y - 1.5, gm.w, 3);
      for (let lane = 0; lane < 3; lane++) {
        const gem = GEMS[lane], x = gemX(gm, lane), r = Math.min(26, gm.sub * 0.36);
        const lit = p.flash[lane] > 0;
        circle(ctx, x, HIT_Y, r + 6 + (lit ? 4 : pulse * 2), lit ? gem.light : gem.dark + 'cc');
        circle(ctx, x, HIT_Y, r + 1, '#120a18');
        ctx.strokeStyle = gem.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, HIT_Y, r - 3, 0, Math.PI * 2);
        ctx.stroke();
        g.text(keyLabel(g, p.isBot ? -1 : i, lane), x, HIT_Y + 1, { size: r * 0.8, color: gem.light });
      }
      // Notes
      ctx.save();
      ctx.beginPath();
      ctx.rect(gm.left - 4, TOP - 44, gm.w + 8, HIT_Y - TOP + 94);
      ctx.clip();
      for (let j = Math.max(0, p.cursor - 4); j < CHART.notes.length; j++) {
        const note = CHART.notes[j];
        if (note.t - t > note.ap * 1.08) break;
        const res = p.res[j];
        if (res === 1 || res === 2) continue;
        const y = noteY(note, t);
        if (y > HIT_Y + 60) continue;
        drawGem(g, gemX(gm, note.lane), y, Math.min(22, gm.sub * 0.3), note.lane, res === 3, note.encore);
      }
      ctx.restore();
      // Feedback word
      if (p.fbT > 0) {
        const pop = 1 + Math.max(0, p.fbT - 0.3) * 3;
        const col = p.fb === 'PERFECT' ? '#ffd348' : p.fb === 'GOOD' ? '#bdf5d0' : '#ffb3b3';
        ctx.globalAlpha = clamp(p.fbT / 0.2, 0, 1);
        g.text(p.fb, gm.cx, HIT_Y - 58 - (0.42 - p.fbT) * 40, { size: 26 * pop, color: col, stroke: '#1a0b18', strokeWidth: 6 });
        ctx.globalAlpha = 1;
      }
      // Combo and multiplier under the highway
      if (p.combo >= 4) g.text(`${p.combo} combo`, gm.left + 6, HIT_Y + 40, { align: 'left', size: 17, color: '#fff1d6', stroke: '#1a0b18' });
      if (p.mult > 1) {
        g.box(gm.left + gm.w - 50, HIT_Y + 28, 50, 26, 10, GEMS[(p.mult - 2) % 3].color, '#ffffff', 2);
        g.text(`×${p.mult}`, gm.left + gm.w - 25, HIT_Y + 41, { size: 19, color: '#1a0b18' });
      }
      // The player on the stage, strumming along.
      const feet = 678, scale = (n === 4 ? 1.48 : 1.68) / Math.max(ch.size, 0.88);
      const spot = ctx.createRadialGradient(gm.cx, feet, 4, gm.cx, feet, 92);
      spot.addColorStop(0, team.color + (p.combo >= 8 ? '90' : '55'));
      spot.addColorStop(1, team.color + '00');
      ctx.fillStyle = spot;
      ctx.beginPath();
      ctx.ellipse(gm.cx, feet, 92, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      oval(ctx, gm.cx, feet, 46, 10, '#00000070');
      const pose = p.oops > 0 ? 'hit' : p.strum > 0 ? 'throw' : p.combo >= 24 && phase < 0.5 ? 'cheer' : 'idle';
      g.character(gm.cx, feet, p.character, p.team, {
        scale, pose, progress: 1 - p.strum / 0.14, bob: p.combo >= 4 ? pulse * 7 : pulse * 2, flip: i >= n / 2,
      });
    });
    g.effects(dt);
    if (t > 0.55 && t < START - 0.3) {
      const k2 = clamp(Math.min((START - 0.3 - t) / 0.4, (t - 0.55) / 0.2), 0, 1);
      ctx.globalAlpha = k2;
      g.text('Get ready to rock!', 640, 330, { size: 52, color: '#ffd348', stroke: '#24101f', strokeWidth: 10 });
      ctx.globalAlpha = 1;
    }
  },
};

function drawGem(g, x, y, r, lane, missed, encore) {
  const { ctx } = g, gem = GEMS[lane];
  if (missed) {
    circle(ctx, x, y, r, '#4b4256aa');
    circle(ctx, x, y, r * 0.55, '#2b2433aa');
    return;
  }
  circle(ctx, x, y + 3, r + 3, '#00000066');
  circle(ctx, x, y, r + 3, encore ? '#fff4c0' : gem.dark);
  circle(ctx, x, y, r, gem.color);
  oval(ctx, x - r * 0.25, y - r * 0.35, r * 0.5, r * 0.28, '#ffffffb0');
  // A little music note on every gem.
  ctx.fillStyle = gem.dark;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.12, y + r * 0.28, r * 0.24, r * 0.18, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x + r * 0.06, y - r * 0.42, r * 0.1, r * 0.72);
}

let stageCache = null;
function drawFallbackStage(g, t) {
  const { ctx } = g;
  if (!stageCache && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, '#2a0f24');
    sky.addColorStop(1, '#12070f');
    x.fillStyle = sky;
    x.fillRect(0, 0, 1280, 720);
    // Velvet curtain folds
    for (let i = 0; i < 32; i++) {
      const gx = i * 40, grad = x.createLinearGradient(gx, 0, gx + 40, 0);
      grad.addColorStop(0, '#4d0f1f');
      grad.addColorStop(0.5, '#8a1d33');
      grad.addColorStop(1, '#4d0f1f');
      x.fillStyle = grad;
      x.fillRect(gx, 70, 40, 490);
    }
    const shade = x.createLinearGradient(0, 70, 0, 560);
    shade.addColorStop(0, '#00000000');
    shade.addColorStop(1, '#000000aa');
    x.fillStyle = shade;
    x.fillRect(0, 70, 1280, 490);
    // Valance with scallops
    x.fillStyle = '#6e1427';
    x.fillRect(0, 60, 1280, 46);
    for (let i = 0; i < 17; i++) {
      x.beginPath();
      x.arc(40 + i * 80, 106, 40, 0, Math.PI);
      x.fill();
    }
    x.fillStyle = '#e7b75b';
    x.fillRect(0, 100, 1280, 4);
    // Wooden stage
    const floor = x.createLinearGradient(0, 556, 0, 720);
    floor.addColorStop(0, '#8a5530');
    floor.addColorStop(1, '#3e2213');
    x.fillStyle = floor;
    x.fillRect(0, 556, 1280, 164);
    x.fillStyle = '#2c180c';
    for (let y = 580; y < 720; y += 26) x.fillRect(0, y, 1280, 2);
    x.fillStyle = '#d99a54';
    x.fillRect(0, 554, 1280, 5);
    // The light truss, used when the club backdrop is still loading.
    x.fillStyle='#15102d';
    x.fillRect(0,68,1280,17);
    stageCache = c;
  }
  if (stageCache) ctx.drawImage(stageCache, 0, 0);
  // Twinkling bulbs on the light truss.
  const colors = ['#ff5a5a', '#ffd84a', '#62d26f', '#5ec8ff'];
  for (let i = 0; i < 32; i++) {
    const x = 20 + i * 40, seg = (x % 160) / 160, y = 73;
    const on = Math.sin(t * 3 + i * 1.7) > -0.3;
    circle(ctx, x, y + 6, on ? 6 : 4.5, on ? colors[i % 4] : '#553344');
  }
}
