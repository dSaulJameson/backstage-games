import { rankPlayers } from './session.js';
import { character, clock, circle } from './graphics.js';

// Dig for Material: dig down through a cutaway of the backyard for gems. Deeper
// gems are worth more, stone is slow, boom crates go off a moment after you
// poke them, and golden gifts appear deep down partway through.

const duration = 60;
const COLS = 32, ROWS = 14, CELL = 40, Y0 = 117;
const EMPTY = 0, DIRT = 1, STONE = 2, CRATE = 3;
const DIG = { [DIRT]: 0.24, [STONE]: 0.72 };
const WALK = 0.13, CLIMB = 0.17, FUSE = 1.25, STUN = 1.6, GIFT = 10;
const GIFT_TIMES = [24, 44];
const VALUE_BY_ROW = (r) => r <= 3 ? 1 : r <= 7 ? 2 : r <= 10 ? 3 : 5;
const GEM_LOOK = {
  1: { a: '#7ff0a8', b: '#1f9a55', name: 'Mint gem' },
  2: { a: '#8fd0ff', b: '#2563c4', name: 'Ice gem' },
  3: { a: '#ff8c9c', b: '#b0203a', name: 'Ruby' },
  5: { a: '#fff4a8', b: '#d49a12', name: 'Star gem' },
  10: { a: '#ffd348', b: '#b07812', name: 'Golden gift' },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const idx = (c, r) => r * COLS + c;
const inGrid = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
const cellX = (c) => c * CELL;
const cellY = (r) => Y0 + r * CELL;

function cell(s, c, r) {
  if (r === -1) return c >= 0 && c < COLS ? EMPTY : -1;
  if (!inGrid(c, r)) return -1;
  return s.cells[idx(c, r)];
}

function startMove(p, dc, dr, dur) {
  p.c += dc;
  p.r += dr;
  p.move = { dc, dr, t: 0, dur };
  if (dc) p.face = dc;
}

function collect(s, p, val, x, y, gift) {
  p.score += val;
  p.gems++;
  p.bag.push(val);
  p.best = Math.max(p.best, val);
  p.note = gift ? 'GOLDEN GIFT! +10' : `+${val}`;
  p.noteT = gift ? 1.4 : 0.8;
  s.events.push({ type: gift ? 'miners_giftget' : 'miners_gem', x, y, val, team: p.team, who: p.index });
}

function breakBlock(s, c, r, by) {
  const k = idx(c, r), type = s.cells[k], gem = s.gems[k];
  s.cells[k] = EMPTY;
  s.crack[k] = 0;
  const x = cellX(c) + CELL / 2, y = cellY(r) + CELL / 2;
  s.events.push({ type: 'miners_dig', x, y, stone: type === STONE });
  if (!gem) return;
  s.gems[k] = 0;
  const gift = s.giftCells.includes(k);
  if (gift) s.giftCells = s.giftCells.filter((g) => g !== k);
  if (by) collect(s, by, gem, x, y, gift);
  else s.items.push({ c, y: r, vy: 0, val: gem, age: 0, gift });
}

function explode(s, crate) {
  const { c, r } = crate;
  s.cells[idx(c, r)] = EMPTY;
  s.crack[idx(c, r)] = 0;
  s.booms.push({ x: cellX(c) + CELL / 2, y: cellY(r) + CELL / 2, t: 0 });
  s.shakeT = 0;
  const blast = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) blast.push([c + dc, r + dr]);
  blast.push([c - 2, r], [c + 2, r], [c, r - 2], [c, r + 2]);
  for (const [bc, br] of blast) {
    if (!inGrid(bc, br)) continue;
    const t = s.cells[idx(bc, br)];
    if (t === DIRT || t === STONE) breakBlock(s, bc, br, null);
    else if (t === CRATE) {
      const other = s.crates.find((q) => q.c === bc && q.r === br);
      if (other && (other.fuse < 0 || other.fuse > 0.22)) other.fuse = 0.22;
    }
  }
  s.events.push({ type: 'miners_boom', x: cellX(c) + CELL / 2, y: cellY(r) + CELL / 2 });
  for (const p of s.players) {
    const d = Math.hypot(p.c - c, p.r - r);
    if (d > 2.35) continue;
    p.stun = STUN;
    p.move = null;
    p.dig = -1;
    // Knock a few gems loose: they scatter into nearby open cells.
    const drop = Math.min(p.bag.length, p.bag.length >= 8 ? 3 : 2);
    const spots = [];
    for (const [dc, dr] of [[-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1], [0, 0]]) {
      if (cell(s, p.c + dc, p.r + dr) === EMPTY) spots.push([p.c + dc, p.r + dr]);
    }
    for (let k = 0; k < drop; k++) {
      const j = Math.floor(s.rng() * p.bag.length), val = p.bag.splice(j, 1)[0];
      p.score -= val;
      p.gems--;
      const [sc, sr] = spots[k % spots.length] || [p.c, p.r];
      s.items.push({ c: sc, y: sr, vy: -4, val, age: 0, gift: false, owner: p.index });
    }
    p.note = drop ? `Dropped ${drop} gem${drop > 1 ? 's' : ''}!` : 'Dizzy!';
    p.noteT = 1.3;
    s.events.push({ type: 'miners_stun', x: cellX(p.c) + CELL / 2, y: cellY(p.r), team: p.team, drop });
  }
}

function placeGift(s) {
  // Deep down and far from whoever is winning, so everyone has a shot.
  const leader = s.players.slice().sort((a, b) => b.score - a.score)[0];
  let best = -1, bestScore = -1;
  for (let tries = 0; tries < 40; tries++) {
    const c = 1 + Math.floor(s.rng() * (COLS - 2)), r = ROWS - 1 - Math.floor(s.rng() * 2);
    const k = idx(c, r);
    if (s.cells[k] === CRATE || s.cells[k] === EMPTY || s.giftCells.includes(k)) continue;
    const near = Math.min(...s.players.map((p) => Math.abs(p.c - c) + Math.abs(p.r - r)));
    const score = Math.abs(leader.c - c) * 2 + Math.min(near, 6) + s.rng() * 4;
    if (score > bestScore) { bestScore = score; best = k; }
  }
  if (best < 0) return;
  s.gems[best] = GIFT;
  s.crack[best] = 0;
  s.giftCells.push(best);
  s.events.push({ type: 'miners_gift', x: cellX(best % COLS) + CELL / 2, y: cellY(Math.floor(best / COLS)) });
}

export default {
  id: 'miners',
  name: 'Dig for Material',
  host: null,
  blurb: 'Dig for gems and dodge boom crates.',
  howTo: [
    'Push the stick to dig that way. Dirt is quick, stone is slow.',
    'Deeper gems are worth more. Boom crates go off a moment after you poke them!',
    'Golden gifts appear deep down. Most gem value wins.',
  ],
  controls: { move: 'Dig, walk and climb' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng }) {
    const n = participants.length;
    const cells = new Array(COLS * ROWS).fill(DIRT), gems = new Array(COLS * ROWS).fill(0);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = idx(c, r);
        // Stone grows in patches with depth.
        const stoneP = r === 0 ? 0 : 0.05 + r * 0.042;
        const nb = (c > 0 && cells[idx(c - 1, r)] === STONE) || (r > 0 && cells[idx(c, r - 1)] === STONE);
        if (rng() < stoneP + (nb ? 0.14 : 0)) cells[k] = STONE;
        if (r >= 1 && rng() < 0.1 + r * 0.007) gems[k] = VALUE_BY_ROW(r);
      }
    }
    // Boom crates: spread out across the middle layers.
    const crates = [];
    const want = 8 + n;
    for (let tries = 0; crates.length < want && tries < 400; tries++) {
      const c = 1 + Math.floor(rng() * (COLS - 2)), r = 2 + Math.floor(rng() * (ROWS - 3));
      if (crates.some((q) => Math.abs(q.c - c) + Math.abs(q.r - r) < 5)) continue;
      cells[idx(c, r)] = CRATE;
      gems[idx(c, r)] = 0;
      crates.push({ c, r, fuse: -1, by: -1 });
    }
    const s = {
      t: 0, rng, cells, gems, crack: new Array(COLS * ROWS).fill(0), crates, items: [], booms: [], giftCells: [], giftsPlaced: 0,
      shakeT: 9, events: [], finished: false, ranking: null,
      players: participants.map((p, i) => {
        const c = Math.round((i + 0.5) * COLS / n - 0.5);
        return {
          ...p, c, r: -1, face: i < n / 2 ? 1 : -1, move: null, dig: -1, digT: 0, stun: 0, score: 0, gems: 0, bag: [], best: 0,
          deepest: -1, note: '', noteT: 0, botTarget: -1, botThink: 0, botIdle: 0, botStuck: 0, botLast: -1, botFlee: 0, botDir: 0,
        };
      }),
    };
    // Clear a little landing pad of dirt under each starting spot.
    for (const p of s.players) {
      const k = idx(p.c, 0);
      if (s.cells[k] !== CRATE) s.cells[k] = DIRT;
    }
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    s.shakeT += dt;
    if (s.giftsPlaced < GIFT_TIMES.length && s.t >= GIFT_TIMES[s.giftsPlaced]) {
      s.giftsPlaced++;
      placeGift(s);
    }

    s.players.forEach((p, i) => {
      p.noteT = Math.max(0, p.noteT - dt);
      p.digT = p.dig >= 0 ? p.digT + dt : 0;
      if (p.stun > 0) {
        p.stun = Math.max(0, p.stun - dt);
        return;
      }
      if (p.move) {
        p.move.t += dt;
        if (p.move.t < p.move.dur) return;
        p.move = null;
      }
      const { mx, my } = inputs[i];
      let dx = 0, dy = 0;
      if (Math.max(Math.abs(mx), Math.abs(my)) > 0.4) {
        if (Math.abs(mx) >= Math.abs(my)) dx = Math.sign(mx);
        else dy = Math.sign(my);
      }
      const prevDig = p.dig;
      p.dig = -1;
      // Miners crawl freely through their own tunnels (no falling), so
      // getting back up is as easy as getting down.
      if (dx || dy) {
        if (dx) p.face = dx;
        const tc = p.c + dx, tr = p.r + dy, t = cell(s, tc, tr);
        if (t === EMPTY) startMove(p, dx, dy, dy < 0 ? CLIMB : WALK);
        else if (t === DIRT || t === STONE) {
          const k = idx(tc, tr);
          p.dig = k;
          const slow = t === STONE ? DIG[STONE] + tr * 0.012 : DIG[DIRT];
          s.crack[k] += dt / slow;
          if (prevDig !== k) s.events.push({ type: 'miners_chip', x: cellX(tc) + CELL / 2, y: cellY(tr) + CELL / 2 });
          if (s.crack[k] >= 1) breakBlock(s, tc, tr, p);
        } else if (t === CRATE) {
          const crate = s.crates.find((q) => q.c === tc && q.r === tr);
          if (crate && crate.fuse < 0) {
            crate.fuse = FUSE;
            crate.by = i;
            p.note = 'Uh-oh…';
            p.noteT = 1;
            s.events.push({ type: 'miners_fuse', x: cellX(tc) + CELL / 2, y: cellY(tr) + CELL / 2 });
          }
        } else if (tr >= ROWS) {
          if (p.noteT <= 0) { p.note = 'Bedrock!'; p.noteT = 0.7; }
        }
      }
      p.deepest = Math.max(p.deepest, p.r);
    });

    // Fuses and explosions.
    for (const crate of s.crates) {
      if (crate.fuse < 0 || crate.done) continue;
      crate.fuse -= dt;
      if (crate.fuse <= 0) {
        crate.done = true;
        explode(s, crate);
      }
    }
    s.crates = s.crates.filter((q) => !q.done);
    for (const b of s.booms) b.t += dt;
    s.booms = s.booms.filter((b) => b.t < 0.6);

    // Loose gems fall through open space and can be grabbed by anyone.
    for (const it of s.items) {
      it.age += dt;
      const below = Math.floor(it.y + 1e-6) + 1;
      const free = below < ROWS && cell(s, it.c, below) === EMPTY;
      if (free || it.y !== Math.floor(it.y) || it.vy < 0) {
        it.vy += 40 * dt;
        it.y += it.vy * dt;
        const floorRow = Math.floor(it.y);
        if (it.vy > 0 && (floorRow + 1 >= ROWS || cell(s, it.c, floorRow + 1) !== EMPTY) && it.y >= floorRow) {
          it.y = floorRow;
          it.vy = 0;
        }
      }
      if (it.y < -1) it.y = -1;
    }
    s.items = s.items.filter((it) => {
      if (it.age < 0.35) return true;
      const who = s.players.find((p) => p.stun === 0 && p.c === it.c && p.r === Math.round(it.y));
      if (!who) return true;
      collect(s, who, it.val, cellX(it.c) + CELL / 2, cellY(Math.round(it.y)) + CELL / 2, it.gift);
      if (it.owner === who.index) who.note = 'Got it back!';
      return false;
    });

    if (s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.score, p.gems],
        (p) => `${p.score} gem points · ${p.gems} gems`);
    }
  },

  bot(s, i, dt) {
    const p = s.players[i], skill = p.skill;
    if (p.stun > 0) return {};
    p.botThink -= dt;
    p.botIdle = Math.max(0, p.botIdle - dt);
    p.botFlee = Math.max(0, p.botFlee - dt);

    // Run from lit crates (sharp miners notice sooner).
    const lit = s.crates.find((q) => q.fuse >= 0 && Math.abs(q.c - p.c) <= 3 && Math.abs(q.r - p.r) <= 3);
    if (lit && s.rng() < 0.08 + skill * 0.5) {
      p.botFlee = 0.9;
      p.botDir = p.c <= lit.c ? -1 : 1;
      if (cell(s, p.c + p.botDir, p.r) === CRATE || p.c + p.botDir < 0 || p.c + p.botDir >= COLS) p.botDir = -p.botDir;
    }
    if (p.botFlee > 0) {
      if (cell(s, p.c, p.r - 1) === EMPTY && p.r > lit?.r) return { my: -1 };
      return { mx: p.botDir };
    }
    if (p.botIdle > 0) return {};

    if (p.botThink <= 0) {
      p.botThink = 0.3 + (1 - skill) * 0.5 + s.rng() * 0.2;
      if (s.rng() < (1 - skill) * 0.24) {
        p.botIdle = 0.4 + s.rng() * 0.6;
        return {};
      }
      // Stuck? pick something else.
      const here = idx(clamp(p.c, 0, COLS - 1), Math.max(0, p.r)) + (p.r < 0 ? 9999 : 0);
      if (here === p.botLast && p.dig < 0) p.botStuck += 1;
      else p.botStuck = 0;
      p.botLast = here;
      let best = -1, bestScore = -1e9;
      const consider = (k, val, isItem) => {
        const c = k % COLS, r = Math.floor(k / COLS);
        let cost = 0.15;
        // Rough L-shaped path cost: down/up the current column, then across.
        const step = (cc, rr) => {
          const t = cell(s, cc, rr);
          if (t === EMPTY) return WALK;
          if (t === DIRT) return DIG[DIRT] + WALK;
          if (t === STONE) return DIG[STONE] + rr * 0.012 + WALK;
          return 4;
        };
        const dr = Math.sign(r - p.r), dc = Math.sign(c - p.c);
        let cc = p.c, rr = p.r;
        while (rr !== r) { rr += dr; cost += step(cc, rr) * (dr < 0 ? 1.4 : 1); }
        while (cc !== c) { cc += dc; cost += step(cc, rr); }
        if (isItem) cost *= 0.8;
        const v = s.giftCells.includes(k) ? GIFT : val;
        const score = Math.pow(v, 0.4 + skill * 0.8) / (cost + 0.4) + s.rng() * (1 - skill) * 0.6
          + (k === p.botTarget ? 0.15 : 0) - (k === p.botTarget && p.botStuck > 2 ? 9 : 0);
        if (score > bestScore) { bestScore = score; best = k; }
      };
      for (let k = 0; k < s.gems.length; k++) if (s.gems[k]) consider(k, s.gems[k], false);
      for (const it of s.items) if (it.y >= 0) consider(idx(it.c, Math.round(it.y)), it.val, true);
      p.botTarget = best;
    }
    if (p.botTarget < 0) return { my: 1 };
    const tc = p.botTarget % COLS, tr = Math.floor(p.botTarget / COLS);
    let mx = 0, my = 0;
    if (p.r < tr && (p.c === tc || cell(s, p.c, p.r + 1) !== CRATE)) my = 1;
    else if (p.c !== tc) mx = Math.sign(tc - p.c);
    else if (p.r > tr) my = -1;
    else my = 1;
    // Avoid poking crates unless clumsy.
    const nc = p.c + mx, nr = p.r + my;
    if (cell(s, nc, nr) === CRATE && s.rng() < 0.4 + skill * 0.6) {
      if (my) { my = 0; mx = tc >= p.c ? 1 : -1; } else { mx = 0; my = p.r < tr ? 1 : -1; }
    }
    return { mx, my };
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'miners_dig') {
        g.puff(e.x, e.y, e.stone ? 9 : 6, { colors: e.stone ? ['#9aa3b5', '#6a7285', '#cfd5e0'] : ['#8a5a36', '#6a4026', '#b07a4c'], size: 3.4, speed: 120, grav: 380, life: 0.5, stroke: null });
      } else if (e.type === 'miners_gem') {
        const L = GEM_LOOK[e.val] || GEM_LOOK[1];
        g.puff(e.x, e.y, 8 + e.val * 2, { colors: [L.a, '#ffffff'], shape: 'star', size: 3.6, speed: 140, grav: 80, life: 0.55, stroke: L.b });
        if (e.val >= 3) g.callout(e.x, e.y - 30, `+${e.val}`, { dark: L.b }, { size: 22 + e.val * 2, life: 0.9, color: L.a });
      } else if (e.type === 'miners_giftget') {
        g.puff(e.x, e.y, 30, { colors: ['#ffd348', '#ffffff', '#ff8c9c'], shape: 'star', size: 5, speed: 220, grav: 60, life: 0.9, stroke: '#b07812' });
        g.ring(e.x, e.y, 120, '#ffd348', { from: 10, width: 8, life: 0.5 });
        g.callout(e.x, e.y - 40, 'GOLDEN GIFT +10!', { dark: '#7a4a08' }, { size: 30, life: 1.5, color: '#ffd348' });
      } else if (e.type === 'miners_boom') {
        g.puff(e.x, e.y, 36, { colors: ['#ffd348', '#f08a24', '#e8343c', '#5a4030', '#ffffff'], size: 6, speed: 330, grav: 200, life: 0.8, stroke: null });
        g.ring(e.x, e.y, 130, '#ffb040', { from: 20, width: 12, life: 0.45 });
        g.callout(e.x, e.y - 50, 'BOOM!', { dark: '#7a1a10' }, { size: 44, life: 1, color: '#ffd348' });
      } else if (e.type === 'miners_fuse') {
        g.puff(e.x, e.y - 22, 8, { colors: ['#ffd348', '#ffffff'], shape: 'star', size: 2.6, speed: 90, grav: 40, life: 0.4, stroke: null });
      } else if (e.type === 'miners_gift') {
        g.ring(e.x, e.y + 20, 90, '#ffd348', { from: 10, width: 8, life: 0.7 });
        g.callout(640, 150, 'A GOLDEN GIFT appeared deep down!', { dark: '#7a4a08' }, { size: 30, life: 2.4, color: '#ffd348', rise: 6 });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g;
    const art = g.background('mg_miners_bg', '#2a201b');
    if (!art) drawSurfaceFallback(ctx);

    const shake = s.shakeT < 0.35 ? (1 - s.shakeT / 0.35) * 7 : 0;
    const ox = shake ? Math.sin(s.t * 83) * shake : 0, oy = shake ? Math.cos(s.t * 71) * shake : 0;
    ctx.save();
    ctx.translate(ox, oy);

    // Tunnels first, then the blocks over them.
    ctx.fillStyle = '#0f0906a8';
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (s.cells[idx(c, r)] === EMPTY) ctx.fillRect(cellX(c), cellY(r), CELL, CELL);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = idx(c, r), t = s.cells[k];
        if (t === EMPTY) continue;
        const x = cellX(c), y = cellY(r);
        if (t === CRATE) continue;
        const tile = blockArt(t, r, (c * 7 + r * 13) % 3);
        if (tile) ctx.drawImage(tile, x, y, CELL, CELL);
        else {
          ctx.fillStyle = t === STONE ? '#6a7285' : '#7a4c2c';
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
        }
        if (s.gems[k]) drawGem(ctx, x + CELL / 2, y + CELL / 2, s.gems[k], s.t + k * 0.37, true);
        if (s.crack[k] > 0.02) drawCrack(ctx, x, y, s.crack[k]);
      }
    }
    // Depth shading so the bottom feels deep.
    const deep = depthShade();
    if (deep) ctx.drawImage(deep, 0, Y0, 1280, ROWS * CELL);
    // bedrock strip
    const bed = bedrockArt();
    if (bed) ctx.drawImage(bed, 0, Y0 + ROWS * CELL, 1280, 720 - Y0 - ROWS * CELL);

    for (const crate of s.crates) drawCrate(ctx, cellX(crate.c), cellY(crate.r), crate, s.t);
    for (const k of s.giftCells) drawGiftBeam(ctx, k, s.t);
    for (const it of s.items) {
      const x = cellX(it.c) + CELL / 2, y = cellY(0) + it.y * CELL + CELL / 2;
      drawGem(ctx, x, y + Math.sin(s.t * 6 + it.c) * 2, it.val, s.t, false);
    }

    // Miners.
    for (const p of s.players) drawMiner(g, s, p, teams[p.team]);
    ctx.restore();

    g.effects(dt);
    drawHud(g, s);
  },
};

// ---- drawing ----

const SC = 2;
const tileCache = {};
function blockArt(type, r, variant) {
  const band = Math.min(3, Math.floor(r / 4));
  const key = `${type}:${band}:${variant}:${r === 0 ? 1 : 0}`;
  if (tileCache[key] !== undefined) return tileCache[key];
  if (typeof document === 'undefined') return (tileCache[key] = null);
  const c = document.createElement('canvas');
  c.width = c.height = CELL * SC;
  const x = c.getContext('2d');
  if (!x) return (tileCache[key] = null);
  x.scale(SC, SC);
  const dirt = [['#9a6438', '#7a4a28', '#b98250'], ['#8a5632', '#6a3e22', '#a87446'], ['#7a4a30', '#5a3420', '#956442'], ['#6a4030', '#4a2a1e', '#845440']][band];
  const stone = [['#8c95a8', '#646c80', '#b4bccb'], ['#7e889c', '#586074', '#a6aec0'], ['#727c92', '#4e566a', '#98a2b6'], ['#68708a', '#454c62', '#8e96b0']][band];
  const [base, dark, light] = type === STONE ? stone : dirt;
  // chunky rounded slab with a bevel
  x.fillStyle = dark;
  x.beginPath();
  x.roundRect(1, 1, CELL - 2, CELL - 2, 8);
  x.fill();
  const g = x.createLinearGradient(0, 0, CELL, CELL);
  g.addColorStop(0, light);
  g.addColorStop(0.45, base);
  g.addColorStop(1, base);
  x.fillStyle = g;
  x.beginPath();
  x.roundRect(2, 2, CELL - 5, CELL - 6, 7);
  x.fill();
  const rnd = (n) => ((Math.sin((band * 31 + variant * 17 + n) * 91.7) * 4317.3) % 1 + 1) % 1;
  if (type === STONE) {
    x.strokeStyle = dark;
    x.lineWidth = 1.6;
    x.beginPath();
    x.moveTo(6 + rnd(1) * 8, 8 + rnd(2) * 6);
    x.lineTo(18 + rnd(3) * 6, 16 + rnd(4) * 6);
    x.lineTo(30, 12 + rnd(5) * 10);
    x.moveTo(18 + rnd(3) * 6, 16 + rnd(4) * 6);
    x.lineTo(14 + rnd(6) * 8, 30);
    x.stroke();
    x.fillStyle = '#ffffff30';
    x.beginPath();
    x.roundRect(6, 5, 12, 5, 3);
    x.fill();
  } else {
    for (let n = 0; n < 5; n++) {
      x.fillStyle = n % 2 ? dark : light + '90';
      x.beginPath();
      x.ellipse(6 + rnd(n * 3) * 26, 8 + rnd(n * 3 + 1) * 24, 2 + rnd(n * 3 + 2) * 2.5, 1.6 + rnd(n) * 1.5, 0, 0, Math.PI * 2);
      x.fill();
    }
  }
  if (r === 0) {
    // snow cap on the top row
    x.fillStyle = '#f4f8ff';
    x.beginPath();
    x.roundRect(1, 0, CELL - 2, 11, [8, 8, 5, 5]);
    x.fill();
    x.fillStyle = '#c9d8ee';
    x.fillRect(3, 9, CELL - 6, 2);
  }
  return (tileCache[key] = c);
}

let deepCache;
function depthShade() {
  if (deepCache !== undefined) return deepCache;
  if (typeof document === 'undefined') return (deepCache = null);
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = ROWS * CELL;
  const x = c.getContext('2d');
  if (!x) return (deepCache = null);
  const g = x.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, '#00000000');
  g.addColorStop(1, '#1a0a2a55');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, c.height);
  return (deepCache = c);
}

let bedCache;
function bedrockArt() {
  if (bedCache !== undefined) return bedCache;
  if (typeof document === 'undefined') return (bedCache = null);
  const h = 720 - Y0 - ROWS * CELL, c = document.createElement('canvas');
  c.width = 1280;
  c.height = h;
  const x = c.getContext('2d');
  if (!x) return (bedCache = null);
  x.fillStyle = '#1c1422';
  x.fillRect(0, 0, 1280, h);
  for (let i = 0; i < 70; i++) {
    const px = (i * 97.3) % 1280, py = (i * 37.1) % h;
    x.fillStyle = i % 3 ? '#2c2236' : '#3a2e48';
    x.beginPath();
    x.ellipse(px, py, 14 + (i % 5) * 4, 6 + (i % 3) * 2, 0, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#00000060';
  x.fillRect(0, 0, 1280, 3);
  return (bedCache = c);
}

function drawSurfaceFallback(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, Y0);
  sky.addColorStop(0, '#0c1640');
  sky.addColorStop(1, '#27357a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, Y0);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 40; i++) ctx.fillRect((i * 131) % 1280, (i * 47) % 90, 2, 2);
  ctx.fillStyle = '#f4f8ff';
  ctx.fillRect(0, Y0 - 8, 1280, 8);
  // little cabin
  ctx.fillStyle = '#9a3426';
  ctx.fillRect(590, 70, 100, 40);
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath();
  ctx.moveTo(578, 74);
  ctx.lineTo(640, 42);
  ctx.lineTo(702, 74);
  ctx.fill();
  ctx.fillStyle = '#ffd66b';
  ctx.fillRect(604, 82, 18, 16);
  ctx.fillRect(658, 82, 18, 16);
  ctx.fillStyle = '#2a201b';
  ctx.fillRect(0, Y0, 1280, 720 - Y0);
}

function gemPath(ctx, x, y, r, val) {
  ctx.beginPath();
  if (val === 5) {
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.5 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  } else if (val === 3) {
    ctx.moveTo(x - r, y - r * 0.3);
    ctx.lineTo(x - r * 0.5, y - r * 0.85);
    ctx.lineTo(x + r * 0.5, y - r * 0.85);
    ctx.lineTo(x + r, y - r * 0.3);
    ctx.lineTo(x, y + r);
  } else if (val === 2) {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.8, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.8, y);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + Math.PI / 6;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85);
    }
  }
  ctx.closePath();
}

function drawGem(ctx, x, y, val, t, embedded) {
  if (val === GIFT) return drawGift(ctx, x, y, t);
  const L = GEM_LOOK[val] || GEM_LOOK[1], r = 9 + Math.min(val, 5) * 0.9;
  if (embedded) {
    ctx.fillStyle = '#00000045';
    ctx.beginPath();
    ctx.arc(x, y + 1, r + 4, 0, Math.PI * 2);
    ctx.fill();
  }
  gemPath(ctx, x, y, r + 1.5, val);
  ctx.fillStyle = L.b;
  ctx.fill();
  gemPath(ctx, x, y - 1, r, val);
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, L.a);
  g.addColorStop(1, L.b);
  ctx.fillStyle = g;
  ctx.fill();
  // twinkle
  const tw = (Math.sin(t * 3.1) + 1) / 2;
  if (tw > 0.75) {
    const k = (tw - 0.75) * 4, sx = x + r * 0.35, sy = y - r * 0.5;
    ctx.fillStyle = `rgba(255,255,255,${k})`;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6 * k);
    ctx.lineTo(sx + 1.5, sy - 1.5);
    ctx.lineTo(sx + 6 * k, sy);
    ctx.lineTo(sx + 1.5, sy + 1.5);
    ctx.lineTo(sx, sy + 6 * k);
    ctx.lineTo(sx - 1.5, sy + 1.5);
    ctx.lineTo(sx - 6 * k, sy);
    ctx.lineTo(sx - 1.5, sy - 1.5);
    ctx.fill();
  }
}

function drawGift(ctx, x, y, t) {
  const pulse = 1 + Math.sin(t * 6) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
  glow.addColorStop(0, '#fff3a0c0');
  glow.addColorStop(1, '#ffd24a00');
  ctx.fillStyle = glow;
  ctx.fillRect(-30, -30, 60, 60);
  ctx.fillStyle = '#f0b020';
  ctx.beginPath();
  ctx.roundRect(-14, -10, 28, 24, 4);
  ctx.fill();
  ctx.fillStyle = '#d8394a';
  ctx.fillRect(-3, -10, 6, 24);
  ctx.fillRect(-14, -1, 28, 5);
  circle(ctx, -6, -13, 5, '#d8394a');
  circle(ctx, 6, -13, 5, '#d8394a');
  ctx.restore();
}

function drawGiftBeam(ctx, k, t) {
  const c = k % COLS, r = Math.floor(k / COLS), x = cellX(c) + CELL / 2;
  const top = Y0 - 30, bottom = cellY(r);
  const a = 0.32 + 0.12 * Math.sin(t * 5);
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, `rgba(255,226,122,0)`);
  g.addColorStop(1, `rgba(255,226,122,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(x - 14, top, 28, bottom - top);
  ctx.fillStyle = `rgba(255,246,200,${a * 0.8})`;
  ctx.fillRect(x - 4, top, 8, bottom - top);
  // bouncing marker at the surface
  const bob = Math.abs(Math.sin(t * 5)) * 7;
  ctx.fillStyle = '#ffd348';
  ctx.strokeStyle = '#7a4a08';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x - 17, Y0 - 42 - bob);
  ctx.lineTo(x + 17, Y0 - 42 - bob);
  ctx.lineTo(x, Y0 - 18 - bob);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  const tx = x + (x > 1200 ? -38 : 38);
  ctx.strokeText('+10', tx, Y0 - 32 - bob);
  ctx.fillStyle = '#fff6c0';
  ctx.fillText('+10', tx, Y0 - 32 - bob);
}

function drawCrack(ctx, x, y, k) {
  ctx.strokeStyle = '#1a0e08c0';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  const cx = x + CELL / 2, cy = y + CELL / 2;
  const arms = [[-14, -12], [13, -9], [12, 13], [-11, 14], [2, -16]];
  const n = Math.ceil(k * arms.length);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = arms[i];
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ax * 0.5, cy + ay * 0.6);
    ctx.lineTo(cx + ax * Math.min(1, k * 1.3), cy + ay * Math.min(1, k * 1.3));
  }
  ctx.stroke();
}

function drawCrate(ctx, x, y, crate, t) {
  const lit = crate.fuse >= 0;
  const swell = lit ? 1 + (1 - crate.fuse / FUSE) * 0.14 + Math.sin(t * 40) * 0.03 : 1;
  const flash = lit && Math.sin(t * (10 + (1 - crate.fuse / FUSE) * 30)) > 0;
  ctx.save();
  ctx.translate(x + CELL / 2, y + CELL / 2);
  ctx.scale(swell, swell);
  ctx.fillStyle = '#5a3418';
  ctx.beginPath();
  ctx.roundRect(-19, -19, 38, 38, 6);
  ctx.fill();
  ctx.fillStyle = flash ? '#ff6a5a' : '#c07a3a';
  ctx.beginPath();
  ctx.roundRect(-16, -16, 32, 32, 4);
  ctx.fill();
  // candy-stripe band
  ctx.save();
  ctx.beginPath();
  ctx.rect(-16, -6, 32, 12);
  ctx.clip();
  ctx.fillStyle = '#fff4e8';
  ctx.fillRect(-16, -6, 32, 12);
  ctx.fillStyle = '#d8343c';
  for (let k = -24; k < 20; k += 8) {
    ctx.beginPath();
    ctx.moveTo(k, 6);
    ctx.lineTo(k + 4, 6);
    ctx.lineTo(k + 16, -6);
    ctx.lineTo(k + 12, -6);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#5a3418';
  ctx.lineWidth = 2;
  ctx.strokeRect(-16, -16, 32, 32);
  // fuse
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, -18);
  ctx.quadraticCurveTo(12, -26, 8, -30);
  ctx.stroke();
  ctx.restore();
  if (lit) {
    const sx = x + CELL / 2 + 8, sy = y + CELL / 2 - 30;
    for (let i = 0; i < 5; i++) {
      const a = t * 20 + i * 1.3;
      circle(ctx, sx + Math.cos(a) * 5, sy + Math.sin(a) * 5, 2.2, i % 2 ? '#ffd348' : '#ffffff');
    }
    circle(ctx, sx, sy, 3.5, '#fff6c0');
  }
}

const haloCache = {};
function halo(color) {
  if (haloCache[color] !== undefined) return haloCache[color];
  if (typeof document === 'undefined') return (haloCache[color] = null);
  const c = document.createElement('canvas');
  c.width = c.height = 120;
  const x = c.getContext('2d');
  if (!x) return (haloCache[color] = null);
  const g = x.createRadialGradient(60, 60, 4, 60, 60, 60);
  g.addColorStop(0, color + '90');
  g.addColorStop(0.5, color + '35');
  g.addColorStop(1, color + '00');
  x.fillStyle = g;
  x.fillRect(0, 0, 120, 120);
  return (haloCache[color] = c);
}

function minerPos(p) {
  let x = cellX(p.c) + CELL / 2, y = cellY(p.r) + CELL;
  if (p.move) {
    const k = clamp(p.move.t / p.move.dur, 0, 1);
    x -= p.move.dc * CELL * (1 - k);
    y -= p.move.dr * CELL * (1 - k);
  }
  return { x, y };
}

function drawMiner(g, s, p, team) {
  const { ctx } = g, ch = character(p.character), { x, y } = minerPos(p);
  const h = halo(team.color);
  if (h) ctx.drawImage(h, x - 40, y - 62, 80, 80);
  const digging = p.dig >= 0;
  const swing = digging ? Math.sin(p.digT * 22) : 0;
  const pose = p.stun > 0 ? 'hit' : digging ? (swing > 0 ? 'throw' : 'idle') : p.move ? (Math.floor(s.t * 10) % 2 ? 'walk1' : 'walk2') : 'idle';
  g.character(x, y, p.character, p.team, { scale: 0.6 / Math.max(ch.size, 0.85), pose, flip: p.face < 0, squash: digging ? Math.max(0, swing) * 0.6 : 0 });
  // pickaxe in team colours
  if (p.stun === 0) {
    let ang;
    const dk = p.dig;
    if (digging) {
      const tc = dk % COLS, tr = Math.floor(dk / COLS);
      const base = tr > p.r ? Math.PI / 2 : tr < p.r ? -Math.PI / 2 : (tc > p.c ? 0 : Math.PI);
      ang = base + (tc === p.c ? (p.face > 0 ? -1 : 1) : (tc > p.c ? -1 : 1)) * (0.9 - swing * 0.9);
    } else ang = p.face > 0 ? -0.9 : Math.PI + 0.9;
    const hx = x + p.face * 6, hy = y - 22;
    const ex = hx + Math.cos(ang) * 20, ey = hy + Math.sin(ang) * 20;
    ctx.strokeStyle = '#7a4a24';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const px = -Math.sin(ang), py = Math.cos(ang);
    ctx.strokeStyle = team.light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(ex - px * 10 - Math.cos(ang) * 3, ey - py * 10 - Math.sin(ang) * 3);
    ctx.quadraticCurveTo(ex + Math.cos(ang) * 3, ey + Math.sin(ang) * 3, ex + px * 10 - Math.cos(ang) * 3, ey + py * 10 - Math.sin(ang) * 3);
    ctx.stroke();
    ctx.lineCap = 'butt';
  } else {
    for (let i = 0; i < 3; i++) {
      const a = s.t * 7 + i * 2.1;
      ctx.fillStyle = '#ffd348';
      ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', x + Math.cos(a) * 16, y - 52 + Math.sin(a) * 5);
    }
  }
  // name tag
  const name = ch.name.replace('Uncle ', '');
  const w = name.length * 8.5 + 16, ty = y - 62;
  g.box(x - w / 2, ty - 10, w, 20, 7, team.dark + 'e8', team.light, 1.5);
  g.text(name, x, ty + 0.5, { size: 13, color: '#fff' });
  if (p.noteT > 0) {
    ctx.globalAlpha = clamp(p.noteT / 0.25, 0, 1);
    g.text(p.note, x, ty - 22 - (1 - p.noteT) * 10, { size: 17, color: p.stun > 0 ? '#ffc0b0' : '#ffd348', stroke: '#1a0e08', strokeWidth: 5 });
    ctx.globalAlpha = 1;
  }
}

function drawHud(g, s) {
  const { ctx, teams } = g, n = s.players.length;
  clock(g, duration - s.t);
  const leftCount = Math.ceil(n / 2), W = 236;
  s.players.forEach((p, i) => {
    const left = i < leftCount;
    const slot = left ? i : i - leftCount;
    const x = left ? 24 + slot * (W + 14) : 1256 - W - (n - leftCount - 1 - slot) * (W + 14);
    const team = teams[p.team], ch = character(p.character);
    g.box(x, 14, W, 48, 14, '#140c08e0', team.color, 3);
    g.badge(p.character, team, x + 4, 18, 40);
    g.text(ch.name, x + 54, 38, { maxWidth: W - 148, align: 'left', size: 20, color: team.light });
    drawGem(ctx, x + W - 74, 38, 3, s.t + i, false);
    g.text(String(p.score), x + W - 16, 39, { align: 'right', size: 26, color: '#fff6dc' });
  });
}
