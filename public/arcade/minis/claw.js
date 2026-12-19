import { rankPlayers } from './session.js';
import { backdrop, box, cut, glow, noise, ramp, reducedMotion } from './fairground.js';
import { character, clock, oval, circle } from './graphics.js';
// Comic Claw: everyone shares one big prize cabinet. Steer your claw along
// the rail, drop it on a prize and hope it holds all the way to your chute.
// The plush dolls wear the comics’ faces; your own face scores double.
const duration = 70;
const FINAL = duration - 10;

// Screen positions of the cabinet in mg_claw_bg (1920×1080 art drawn at
// 1280×720): the glass front spans x 96–1188, y 150–560, the gold rail runs
// along y 188 from x 175 to 1105, the snow floor sits at y 505–555 and the
// four chute doors are centred under it.
const GLASS = { x0: 96, x1: 1188, y0: 150, y1: 560 };
const WALL_L = 172, WALL_R = 1108, FLOOR = 532;
const RAIL_Y = 188, HOME_Y = 212;
// Claw geometry, from the top of the claw (where the cable meets it).
const CLAW_H = 118, TIP = 113, SPREAD = 50, CLAW_K = TIP / 100;
const MOVE = 330, DROP = 300, LIFT = 230, CARRY = 400, CLOSE_T = 0.34, RELEASE_T = 0.4;
const CLAW_MIN = WALL_L + 24, CLAW_MAX = WALL_R - 24;
const SOOT_T = 1.6;
// The four chute doors along the cabinet front, one per seat.
const CHUTES = [227, 503, 780, 1057];
const DOOR_Y = 590, DOOR_W = 196, DOOR_H = 86;
const DOORS = { 2: [1, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
// Each chute is a hole in the front edge of the snow, above its door.
const MOUTH_Y = 548, MOUTH_HALF = 56;
// Each chute's neighbourhood of the pile, split halfway between chutes.
const ZONES = CHUTES.map((x, k) => [k ? (CHUTES[k - 1] + x) / 2 : WALL_L, k < 3 ? (CHUTES[k + 1] + x) / 2 : WALL_R]);
const G = 1500;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const KINDS = {
  doll: { r: 50, value: 3, grip: 1, mass: 1 },
  gift: { r: 33, value: 1, grip: 0.85, mass: 0.6 },
  capsule: { r: 30, value: 0, grip: 1.2, mass: 0.5 },
  coal: { r: 29, value: -2, grip: 0.8, mass: 1.2 },
  star: { r: 38, value: 10, grip: 1.25, mass: 0.6 },
};
const GIFT_COLORS = [['#d8303f', '#ffd348'], ['#2f8f5b', '#ffffff'], ['#3b6fd6', '#ffd75a'], ['#8e5bd6', '#bdebd3']];
const nameOf = (id) => character(id).name;

// The blank face on each doll picture (mg_claw_plush1-4, as trimmed by the
// sprite build), measured: centre x and y as a fraction of the picture's
// width and height, then the radii across and down as a fraction of its width.
const DOLL_FACE = [[0.4347, 0.3733, 0.2888, 0.2663], [0.4435, 0.3570, 0.2683, 0.2435],
  [0.4848, 0.4118, 0.2459, 0.2277], [0.4799, 0.3799, 0.2564, 0.2198]];

// ---------------------------------------------------------------- simulation

function makePrize(s, kind, x, y, extra = {}) {
  const k = KINDS[kind];
  const p = {
    id: s.nextId++, kind, x, y, vx: 0, vy: 0, r: k.r, rot: 0, sleep: false, still: 0, contact: false,
    held: -1, air: false, body: 0, face: null, value: k.value, tint: 0, ...extra,
  };
  if (kind === 'doll') p.body = Math.floor(s.rng() * 4);
  if (kind === 'gift') p.tint = Math.floor(s.rng() * GIFT_COLORS.length);
  if (kind === 'capsule') {
    p.tint = Math.floor(s.rng() * 4);
    p.value = 1 + Math.floor(s.rng() * 5);
  }
  s.prizes.push(p);
  return p;
}

function wake(s, p) {
  if (!p.sleep) return;
  p.sleep = false;
  p.still = 0;
  wakeAbove(s, p);
}

// Anything resting on p has to re-settle when p moves or leaves.
function wakeAbove(s, p) {
  for (const q of s.prizes) {
    if (q === p || !q.sleep || q.held >= 0 || q.y > p.y + 4) continue;
    const reach = p.r + q.r + 8;
    if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < reach * reach) wake(s, q);
  }
}

const overChute = (s, p) => s.active.some((c) => Math.abs(p.x - CHUTES[c]) < MOUTH_HALF);

function physics(s, dt) {
  const P = s.prizes;
  for (const p of P) {
    if (p.held >= 0 || p.sleep) continue;
    p.vy += G * dt;
    p.vx *= 1 - 0.4 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.contact = false;
  }
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j];
        if ((a.sleep && b.sleep) || (a.held >= 0 && b.held >= 0)) continue;
        // A prize dropped over a chute passes in front of the pile.
        if ((a.air && overChute(s, a)) || (b.air && overChute(s, b))) continue;
        const min = (a.r + b.r) * 0.93;
        let dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-6) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const nx = dx / d, ny = dy / d, overlap = min - d;
        // Who gets pushed: the claw's prize pushes everyone, sleepers stay put
        // unless something hits them hard.
        const relN = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        const fast = (q) => q.held < 0 && !q.sleep && Math.abs(q.vx) + Math.abs(q.vy) > 30;
        if (a.sleep && (b.held >= 0 || relN < -160 || fast(b))) wake(s, a);
        if (b.sleep && (a.held >= 0 || relN < -160 || fast(a))) wake(s, b);
        let wa, wb;
        if (a.held >= 0) [wa, wb] = [0, 1];
        else if (b.held >= 0) [wa, wb] = [1, 0];
        else if (a.sleep) [wa, wb] = [0, 1];
        else if (b.sleep) [wa, wb] = [1, 0];
        else {
          const ma = KINDS[a.kind].mass * a.r * a.r, mb = KINDS[b.kind].mass * b.r * b.r;
          wa = mb / (ma + mb);
          wb = ma / (ma + mb);
        }
        a.x -= nx * overlap * wa;
        a.y -= ny * overlap * wa;
        b.x += nx * overlap * wb;
        b.y += ny * overlap * wb;
        if (relN < 0) {
          const jn = -relN * 1.1;
          a.vx -= nx * jn * wa;
          a.vy -= ny * jn * wa;
          b.vx += nx * jn * wb;
          b.vy += ny * jn * wb;
        }
        // Plush is grippy: damp sliding along the contact.
        const tx = -ny, ty = nx, relT = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
        a.vx += tx * relT * 0.22 * wa;
        a.vy += ty * relT * 0.22 * wa;
        b.vx -= tx * relT * 0.22 * wb;
        b.vy -= ty * relT * 0.22 * wb;
        if (ny > 0.35 && b.held < 0) a.contact = true;
        if (ny < -0.35 && a.held < 0) b.contact = true;
        if (a.air && !a.sleep && a.held < 0) a.air = false;
        if (b.air && !b.sleep && b.held < 0) b.air = false;
      }
    }
    for (const p of P) {
      if (p.held >= 0 || p.sleep) continue;
      if (p.x - p.r < WALL_L) {
        p.x = WALL_L + p.r;
        if (p.vx < 0) p.vx *= -0.25;
      } else if (p.x + p.r > WALL_R) {
        p.x = WALL_R - p.r;
        if (p.vx > 0) p.vx *= -0.25;
      }
      if (p.y + p.r * 0.94 > FLOOR && !(p.air && overChute(s, p))) {
        p.y = FLOOR - p.r * 0.94;
        if (p.vy > 0) p.vy = p.vy > 220 ? -p.vy * 0.22 : 0;
        p.contact = true;
        if (!overChute(s, p)) p.air = false;
      }
    }
  }
  for (const p of P) {
    if (p.held >= 0 || p.sleep) continue;
    if (p.contact) p.vx *= Math.max(0, 1 - 5 * dt);
    p.rot += p.vx * dt / p.r * (p.kind === 'doll' ? 0.35 : 0.7);
    const limit = p.kind === 'doll' ? 0.45 : p.kind === 'star' ? 0.6 : 0.9;
    p.rot = clamp(p.rot, -limit, limit) * (p.contact ? 1 - 1.5 * dt : 1);
    const speed = Math.abs(p.vx) + Math.abs(p.vy);
    if (p.contact && speed < 18) {
      p.still += dt;
      if (p.still > 0.3) {
        p.sleep = true;
        p.vx = p.vy = 0;
      }
    } else p.still = 0;
  }
}

function pickFace(s) {
  const ids = s.comics;
  const count = (id) => s.prizes.filter((p) => p.kind === 'doll' && p.face === id).length;
  const missing = s.players.map((p) => p.character).filter((id) => !count(id));
  if (missing.length && s.rng() < 0.45) return missing[Math.floor(s.rng() * missing.length)];
  const least = Math.min(...ids.map(count));
  const pool = ids.filter((id) => count(id) === least);
  return pool[Math.floor(s.rng() * pool.length)];
}

function zoneOf(x) {
  return ZONES.findIndex(([lo, hi], k) => x < hi || k === 3);
}

function refill(s, kind, zones = null) {
  // Top up the active zone with the fewest prizes so every chute has a
  // neighbourhood worth grabbing from.
  if (!zones) {
    const counts = s.active.map((z) => s.prizes.filter((p) => p.held < 0 && zoneOf(p.x) === z).length);
    const least = Math.min(...counts);
    zones = s.active.filter((_, k) => counts[k] === least);
  }
  const z = zones[Math.floor(s.rng() * zones.length)];
  const [lo, hi] = ZONES[z], r = KINDS[kind].r;
  const x = clamp(lo + (hi - lo) * (0.15 + s.rng() * 0.7), WALL_L + r, WALL_R - r);
  // New prizes tumble in from just under the rail.
  const p = makePrize(s, kind, x, RAIL_Y + 40 + r * 1.5, kind === 'doll' ? { face: pickFace(s) } : {});
  p.vy = 60;
  s.events.push({ type: 'clawDropIn', x, y: p.y - r, kind });
  return p;
}

function refillKind(s) {
  const r = s.rng();
  if (!s.starOut && s.t > 18 && s.t < FINAL - 8 && r < 0.035) {
    s.starOut = true;
    return 'star';
  }
  // Dolls are the favourites, so the rest would pile up: cap them.
  const kind = r < 0.5 ? 'doll' : r < 0.74 ? 'gift' : r < 0.86 ? 'capsule' : 'coal';
  const caps = { doll: 99, gift: 5, capsule: 3, coal: s.players.length >= 4 ? 3 : 2 };
  return s.prizes.filter((p) => p.kind === kind).length >= caps[kind] ? 'doll' : kind;
}

// The prize a claw dropped at x would close on first, and how high that is.
function contactAt(s, x, settled = false) {
  let best = null, top = Infinity;
  for (const p of s.prizes) {
    if (p.held >= 0 || p.air || (settled && p.vy > 150)) continue;
    const dx = Math.abs(p.x - x);
    if (dx > p.r * 0.92 + 16) continue;
    const y = p.y - p.r * (0.55 - 0.3 * dx / (p.r + 16));
    if (y < top - 0.5 || (Math.abs(y - top) <= 0.5 && dx < Math.abs(best.x - x))) {
      best = p;
      top = y;
    }
  }
  return best ? { prize: best, y: top } : null;
}

// How badly the claw holds: 0 is dead centre, above 1 it barely touches.
function looseness(s, p, x) {
  const buried = s.prizes.filter((q) => q !== p && q.held < 0 && q.y < p.y - p.r * 0.3 &&
    Math.abs(q.x - p.x) < (p.r + q.r) * 0.85).length;
  return Math.abs(p.x - x) / p.r * KINDS[p.kind].grip + buried * 0.18;
}

// Even a dead-centre grab slips now and then; that's claw machines.
function holdChance(e) {
  if (e > 0.85) return -1;
  if (e < 0.22) return 0.9;
  return 0.9 - (e - 0.22) / 0.63 * 0.85;
}

function points(s, prize, owner) {
  if (prize.kind === 'doll') return prize.face === owner.character ? prize.value * 2 : prize.value;
  return prize.value;
}

function score(s, prize, ci) {
  const owner = s.players.find((p) => p.chute === ci);
  s.prizes.splice(s.prizes.indexOf(prize), 1);
  const x = CHUTES[ci];
  if (!owner) return;
  const by = prize.by >= 0 ? s.players[prize.by] : owner, gift = by !== owner;
  const pts = points(s, prize, owner);
  owner.score = Math.max(0, owner.score + pts);
  owner.flash = 0.6;
  const who = nameOf(owner.character), call = { type: 'clawCall', x, y: MOUTH_Y - 120, team: owner.team, size: 22 };
  if (prize.kind === 'coal') {
    owner.soot = SOOT_T;
    owner.coal++;
    s.events.push({ type: 'claw_coal', x, y: MOUTH_Y });
    s.events.push({ ...call, text: gift ? `Coal for ${who}! −2` : 'COAL! −2 · sooty claw' });
    return;
  }
  owner.prizes++;
  owner.shelf.push({ kind: prize.kind, face: prize.face, tint: prize.tint, body: prize.body });
  let text = '', big = false;
  const label = prize.kind === 'doll' ? nameOf(prize.face) + ' doll' : prize.kind === 'star' ? 'a golden star' : prize.kind === 'capsule' ? 'a capsule' : 'a present';
  if (gift) {
    text = `Lucky ${who}! Got ${label} +${pts}`;
    big = prize.kind === 'star' || (prize.kind === 'doll' && prize.face === owner.character);
    if (prize.kind === 'doll' && prize.face === owner.character) owner.selfies++;
  } else if (prize.kind === 'doll') {
    const face = nameOf(prize.face);
    if (prize.face === owner.character) {
      owner.selfies++;
      text = `${who} grabbed ${who}! DOUBLE +${pts}`;
      big = true;
    } else if (s.players.some((q) => q.character === prize.face)) text = `${who} grabbed ${face}! +${pts}`;
    else text = `${who} won ${face}! +${pts}`;
  } else if (prize.kind === 'star') {
    text = `GOLDEN STAR! +${pts}`;
    big = true;
  } else if (prize.kind === 'capsule') text = `Mystery capsule: +${pts}`;
  else text = `A present! +${pts}`;
  s.events.push({ type: big ? 'claw_jackpot' : 'claw_chute', x, y: MOUTH_Y });
  s.events.push({ type: 'clawScore', x, y: MOUTH_Y - 10, team: owner.team, kind: prize.kind, big });
  s.events.push({ ...call, text, size: big ? 26 : 22 });
}

// Where a held prize hangs below the top of its claw: a doll's head sits
// between the prongs, smaller prizes in the prong tips.
const holdY = (p) => p.kind === 'doll' ? TIP - 4 : TIP - p.r * 0.2;

function release(s, c, air, swing = 0.6) {
  const prize = s.prizes.find((q) => q.held === c.index);
  c.holding = false;
  if (!prize) return null;
  prize.held = -1;
  prize.air = air;
  prize.sleep = false;
  prize.still = 0;
  prize.vx = c.vx * swing;
  prize.vy = c.state === 'lift' ? -LIFT * 0.2 : 0;
  return prize;
}

function stepClaw(s, c, input, dt) {
  c.flash = Math.max(0, c.flash - dt);
  c.soot = Math.max(0, c.soot - dt);
  c.st += dt;
  const ox = c.x;
  if (c.state === 'idle') {
    c.open = Math.min(1, c.open + dt * 4);
    const mx = Math.abs(input.mx) >= 0.12 ? clamp(input.mx, -1, 1) : 0;
    if (c.soot <= 0) {
      c.x = clamp(c.x + mx * MOVE * dt, CLAW_MIN, CLAW_MAX);
      if (input.a) {
        c.state = 'drop';
        c.st = 0;
        c.drops++;
        s.events.push({ type: 'claw_drop', x: c.x, y: c.y });
      }
    }
  } else if (c.state === 'drop') {
    c.y += DROP * dt;
    const hit = contactAt(s, c.x);
    if ((hit && c.y + TIP >= hit.y) || c.y + TIP >= FLOOR - 4) {
      if (hit && c.y + TIP > hit.y) c.y = Math.max(HOME_Y, hit.y - TIP);
      c.closeTo = hit && hit.y <= c.y + TIP + 6 ? clamp(hit.prize.r / SPREAD * 0.55, 0.25, 0.6) : 0;
      c.state = 'close';
      c.st = 0;
    }
  } else if (c.state === 'close') {
    c.open = c.closeTo + (1 - c.closeTo) * Math.max(0, 1 - c.st / CLOSE_T);
    if (c.st >= CLOSE_T) grab(s, c);
  } else if (c.state === 'lift') {
    c.y = Math.max(HOME_Y, c.y - LIFT * dt);
    if (c.holding && c.slip === 'lift' && c.y <= c.slipY) {
      const prize = release(s, c, false);
      s.events.push({ type: 'claw_miss', x: c.x, y: c.y + TIP });
      s.events.push({ type: 'clawCall', x: c.x, y: c.y + 40, team: c.team, size: 20, text: prize?.kind === 'coal' ? 'Phew, dropped the coal' : 'Slipped! So close…' });
    }
    if (c.y <= HOME_Y) {
      c.state = c.holding ? 'carry' : 'idle';
      c.st = 0;
      if (c.holding) s.events.push({ type: 'claw_motor', x: c.x, y: c.y });
    }
  } else if (c.state === 'carry') {
    const goal = CHUTES[c.chute], dir = Math.sign(goal - c.x);
    c.x = Math.abs(goal - c.x) <= CARRY * dt ? goal : c.x + dir * CARRY * dt;
    if (c.holding && c.slip === 'carry' && Math.abs(c.x - c.slipX) <= CARRY * dt) {
      const prize = release(s, c, true);
      s.events.push({ type: 'claw_miss', x: c.x, y: c.y + TIP });
      if (prize) {
        const into = s.active.find((k) => Math.abs(prize.x - CHUTES[k]) < MOUTH_HALF);
        const text = into != null && into !== c.chute ? 'Oops! Wrong chute!' : 'Slipped out!';
        s.events.push({ type: 'clawCall', x: c.x, y: c.y + 40, team: c.team, size: 20, text });
      }
    }
    if (c.x === goal) {
      c.state = 'release';
      c.st = 0;
      if (c.holding) release(s, c, true, 0);
    }
  } else if (c.state === 'release') {
    c.open = Math.min(1, c.st / 0.2);
    if (c.st >= RELEASE_T) {
      c.state = 'idle';
      c.st = 0;
    }
  }
  c.vx = dt > 0 ? (c.x - ox) / dt : 0;
}

function grab(s, c) {
  c.state = 'lift';
  c.st = 0;
  c.slip = null;
  const hit = contactAt(s, c.x);
  const prize = hit && hit.y <= c.y + TIP + 6 ? hit.prize : null;
  if (!prize) {
    c.open = 0;
    s.events.push({ type: 'claw_miss', x: c.x, y: c.y + TIP });
    s.events.push({ type: 'clawCall', x: c.x, y: c.y + 30, team: c.team, size: 18, text: 'Nothing there!' });
    return;
  }
  const e = looseness(s, prize, c.x), chance = holdChance(e);
  if (chance < 0) {
    // A graze: the prong knocks the prize sideways.
    wake(s, prize);
    prize.vx += Math.sign(prize.x - c.x || 1) * 120;
    prize.vy -= 90;
    c.open = 0;
    c.whiffs++;
    s.events.push({ type: 'claw_miss', x: c.x, y: c.y + TIP });
    s.events.push({ type: 'clawCall', x: c.x, y: c.y + 30, team: c.team, size: 20, text: 'Whiff! Aim for the middle' });
    return;
  }
  const keep = s.rng() < chance;
  wakeAbove(s, prize);
  prize.held = c.index;
  prize.by = c.index;
  prize.sleep = false;
  prize.air = false;
  prize.vx = prize.vy = 0;
  c.holding = true;
  c.holdDx = clamp(prize.x - c.x, -prize.r * 0.5, prize.r * 0.5);
  c.holdDy = prize.y - (c.y + holdY(prize));
  c.open = clamp(prize.r / SPREAD * 0.55, 0.25, 0.6);
  c.grabs++;
  if (!keep) {
    const liftLen = Math.max(0, c.y - HOME_Y), carryLen = Math.abs(CHUTES[c.chute] - c.x);
    if (carryLen > 40 && s.rng() < 0.45) {
      c.slip = 'carry';
      c.slipX = c.x + (CHUTES[c.chute] - c.x) * (0.15 + s.rng() * 0.7);
    } else {
      c.slip = 'lift';
      c.slipY = HOME_Y + liftLen * (0.15 + s.rng() * 0.75);
    }
  }
  s.events.push({ type: 'claw_grab', x: c.x, y: c.y + TIP, kind: prize.kind });
}

// ---------------------------------------------------------------- bots

function botValue(s, c, p) {
  if (p.kind === 'coal') return -4;
  if (p.kind === 'doll') return p.face === c.character ? 6 : 3;
  if (p.kind === 'capsule') return 3;
  return p.value;
}

function chooseTarget(s, c) {
  const skill = c.skill, spread = 0.56 + (1 - skill) * 0.2;
  const options = [];
  for (const p of s.prizes) {
    if (p.held >= 0 || p.air || (!p.sleep && Math.abs(p.vx) + Math.abs(p.vy) > 60)) continue;
    const hit = contactAt(s, p.x, true);
    if (!hit || hit.prize !== p) continue;
    let value = botValue(s, c, p);
    // Easy players don't always notice the coal or the doubles.
    if (s.rng() < 0.25 + (1 - skill) * 0.25) value = p.kind === 'coal' ? 2 : 3;
    if (value <= 0) continue;
    const e = looseness(s, p, p.x) + spread * 0.35;
    const odds = Math.max(0.05, Math.min(1, holdChance(e) < 0 ? 0.05 : holdChance(e) + 0.05));
    const time = Math.abs(c.x - p.x) / MOVE + Math.abs(p.x - CHUTES[c.chute]) / CARRY + 2.6;
    // Hard players also avoid prizes another claw is already diving for.
    const contested = s.players.some((q) => q !== c && q.state !== 'idle' && Math.abs(q.x - p.x) < p.r);
    options.push({ p, rate: value * odds / time * (contested ? 1 - skill * 0.8 : 1) });
  }
  if (!options.length) return null;
  options.sort((a, b) => b.rate - a.rate || a.p.id - b.p.id);
  const pick = Math.min(options.length - 1, Math.floor(s.rng() ** (1 + skill * 4) * Math.min(options.length, 1 + Math.round((1 - skill) * 3.5))));
  return options[pick].p;
}

// ---------------------------------------------------------------- module

export default {
  id: 'claw',
  name: 'Comic Claw',
  host: null,
  blurb: 'Grab the comic dolls and drop them down your chute.',
  howTo: [
    'Move your claw over a prize and press A. It drops, grabs and carries it home.',
    'Aim for the middle: off-centre grabs slip! Dolls 3, presents 1, gold star 10.',
    'The doll with YOUR face scores double. Leave the coal alone!',
  ],
  controls: { move: 'Slide the claw', a: 'Drop the claw' },
  layout: 'ffa',
  minPlayers: 2,
  maxPlayers: 4,
  duration,

  create({ participants, rng, roster }) {
    const doors = DOORS[participants.length];
    const comics = roster.map(ch => ch.id);
    const pile = [...new Set(participants.map(p => p.character))];
    const rest = comics.filter(id => !pile.includes(id));
    while (pile.length < 9 && rest.length) pile.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
    const s = {
      t: 0, rng, comics, events: [], finished: false, ranking: null, prizes: [], nextId: 1,
      refillT: 2.5, starOut: false, finalStar: false, active: doors,
      players: participants.map((p, i) => ({
        ...p, chute: doors[i], x: CHUTES[doors[i]], y: HOME_Y, vx: 0, state: 'idle', st: 0, open: 1,
        holding: false, holdDx: 0, holdDy: 0, closeTo: 0, slip: null, slipX: 0, slipY: 0, soot: 0, flash: 0,
        score: 0, prizes: 0, selfies: 0, coal: 0, drops: 0, grabs: 0, whiffs: 0, shelf: [], bot: null,
      })),
    };
    // Starting pile: a doll for each player, some presents and a little coal.
    const kinds = [...pile.map((id) => ['doll', id]), ['gift'], ['gift'], ['gift'], ['gift'], ['gift'], ['capsule'], ['capsule'], ['coal'], ['coal']];
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    kinds.forEach(([kind, face], i) => {
      const col = i % 9, row = Math.floor(i / 9);
      const x = WALL_L + 55 + col * ((WALL_R - WALL_L - 110) / 8) + (row ? 50 : 0) + (rng() - 0.5) * 16;
      makePrize(s, kind, clamp(x, WALL_L + 45, WALL_R - 45), FLOOR - 60 - row * 110 - rng() * 30, face ? { face } : {});
    });
    for (let k = 0; k < 300; k++) physics(s, 1 / 60);
    s.events.length = 0;
    return s;
  },

  step(s, inputs, dt) {
    s.t += dt;
    for (const c of s.players) stepClaw(s, c, inputs[c.index], dt);
    // Held prizes ride along under their claw.
    for (const p of s.prizes) {
      if (p.held < 0) continue;
      const c = s.players[p.held];
      const sway = c.state === 'carry' ? -c.vx / CARRY * 0.12 : 0;
      c.holdDy *= Math.max(0, 1 - dt * 7);
      p.x = c.x + c.holdDx;
      p.y = c.y + holdY(p) + c.holdDy;
      p.rot += (sway - p.rot) * Math.min(1, dt * 6);
    }
    physics(s, dt);
    // Prizes dropped over a chute go down it.
    for (const p of [...s.prizes]) {
      if (!p.air || p.held >= 0) continue;
      const ci = s.active.find((k) => Math.abs(p.x - CHUTES[k]) < MOUTH_HALF);
      if (ci != null && p.y - p.r * 0.3 >= MOUTH_Y) score(s, p, ci);
    }
    // Keep the pile topped up, and drop the golden star for the last ten seconds.
    s.refillT -= dt;
    const want = s.players.length >= 4 ? 21 : 18;
    if (s.refillT <= 0 && s.t < duration - 2.5) {
      const loose = s.prizes.filter((p) => p.held < 0).length;
      if (loose < want) refill(s, refillKind(s));
      s.refillT = loose < want - 3 ? 0.6 : 1.6;
    }
    if (!s.finalStar && s.t >= FINAL) {
      s.finalStar = true;
      // It drops in over whoever is last, to give them a shot.
      const low = Math.min(...s.players.map((p) => p.score));
      refill(s, 'star', s.players.filter((p) => p.score === low).map((p) => p.chute));
      s.events.push({ type: 'clawBanner', text: 'FINAL 10 SECONDS! A GOLDEN STAR DROPS IN!' });
    }
    if (s.t >= duration - 1e-8) {
      s.finished = true;
      s.ranking = rankPlayers(s.players, (p) => [p.score, p.prizes, p.selfies],
        (p) => `${p.score} points · ${p.prizes} ${p.prizes === 1 ? 'prize' : 'prizes'}`);
    }
  },

  bot(s, i, dt) {
    const c = s.players[i], skill = c.skill;
    if (!c.bot) c.bot = { target: -1, aim: 0, wait: 0, think: 0, wander: null, dithered: false };
    const b = c.bot;
    if (c.state !== 'idle' || c.soot > 0) {
      b.target = -1;
      b.wait = 0;
      return {};
    }
    b.think -= dt;
    let target = s.prizes.find((p) => p.id === b.target && p.held < 0);
    if (target) {
      const hit = contactAt(s, target.x, true);
      // Something landed on top: go for that instead, unless it's coal.
      if (hit && hit.prize !== target && hit.prize.kind !== 'coal' && Math.abs(hit.prize.x - target.x) < 30) {
        target = hit.prize;
        b.target = target.id;
      } else if (!hit || hit.prize !== target || Math.abs(target.vx) + Math.abs(target.vy) > 80) target = null;
    }
    // Easy players dither and change their minds.
    if (target && b.think <= 0 && !b.dithered) {
      b.think = 0.5;
      if (s.rng() < (1 - skill) * 0.06) {
        target = null;
        b.dithered = true;
      }
    }
    if (!target) {
      target = chooseTarget(s, c);
      if (!target) return { mx: Math.sign(640 - c.x) * 0.4 };
      if (b.target < 0) b.dithered = false;
      b.target = target.id;
      const spread = 0.56 + (1 - skill) * 0.2;
      b.aim = (s.rng() - s.rng()) * target.r * spread;
      b.wait = 0.55 + (1 - skill) * 0.05 + s.rng() * (0.35 + (1 - skill) * 0.2);
      b.wander = s.rng() < (1 - skill) * 0.12 ? clamp(target.x + (s.rng() < 0.5 ? -1 : 1) * (60 + s.rng() * 90), CLAW_MIN, CLAW_MAX) : null;
      b.think = 0.5;
    }
    let goal = clamp(target.x + b.aim, CLAW_MIN, CLAW_MAX);
    if (b.wander != null) {
      goal = b.wander;
      if (Math.abs(c.x - goal) < 4) b.wander = null;
    }
    const delta = goal - c.x;
    if (b.wander == null && Math.abs(delta) < 14) b.wait -= dt;
    if (Math.abs(delta) > 3 || b.wander != null) {
      const mx = clamp(delta / 40, -1, 1);
      return { mx: Math.abs(mx) < 0.2 ? Math.sign(mx) * 0.2 : mx };
    }
    return b.wait <= 0 ? { a: true } : {};
  },

  onEvents(g, events) {
    for (const e of events) {
      if (e.type === 'clawCall') {
        g.callout(e.x, e.y, e.text, g.teams[e.team], { size: e.size || 20, color: '#ffffff', life: 1.7, rise: 18 });
      } else if (e.type === 'clawScore') {
        const team = g.teams[e.team], gold = e.big;
        g.puff(e.x, e.y, gold ? 44 : 18, {
          colors: gold ? ['#ffd75a', '#fff4ab', '#ffffff'] : [team.light, '#ffffff', team.color], shape: 'star',
          size: gold ? 7 : 5, speed: gold ? 330 : 200, lift: 160, grav: 260, life: gold ? 1.2 : 0.8, stroke: gold ? '#9c6a06' : team.dark,
        });
        g.ring(e.x, e.y, gold ? 120 : 70, gold ? '#ffd75a' : team.light, { from: 10, width: 7, life: 0.5 });
      } else if (e.type === 'claw_coal') {
        g.puff(e.x, e.y - 10, 26, { colors: ['#2b2b30', '#55555c', '#888890'], size: 6, speed: 160, lift: 120, grav: -40, life: 0.9, stroke: null });
      } else if (e.type === 'claw_grab') {
        g.ring(e.x, e.y - 10, 40, '#ffffff', { from: 6, width: 4, life: 0.3 });
      } else if (e.type === 'clawDropIn') {
        g.puff(e.x, e.y, 10, { colors: ['#fff4ab', '#ffffff'], shape: 'star', size: 3.5, speed: 120, lift: 40, grav: 120, life: 0.5, stroke: null });
      } else if (e.type === 'clawBanner') {
        g.callout(640, 300, e.text, { dark: '#7a1d2a' }, { size: 34, color: '#ffd348', life: 2.6, rise: 10 });
        g.puff(640, 300, 36, { colors: ['#ffd348', '#fff4ab', '#ffffff'], shape: 'star', size: 6, speed: 300, grav: 140, life: 1.1, stroke: '#9c6a06' });
      }
    }
  },

  draw(g, s, dt) {
    const { ctx, teams } = g;
    const art = g.background('mg_claw_bg', '#3a1420');
    if (!art) drawFallbackTent(g, s);
    const final = s.t >= FINAL;
    if (final) drawFinalGlow(g, s);

    // The pile, back to front.
    const pile = s.prizes.filter((p) => p.held < 0 && !(p.air && overChute(s, p))).sort((a, b) => b.y - a.y || a.id - b.id);
    for (const p of pile) drawPrize(g, s, p);
    // Aim guides for idle claws.
    for (const c of s.players) if (c.state === 'idle' && c.soot <= 0) drawGuide(g, s, c, teams[c.team]);
    if (!art) drawRail(g);
    for (const c of s.players) if (!c.holding) drawClaw(g, s, c, teams[c.team]);
    // Prizes in the claws and dropping down a chute go in front, and a claw
    // holding a prize goes in front of it so the prongs wrap around it.
    for (const k of [0, 1, 2, 3]) drawChute(g, s, k);
    for (const p of s.prizes) if (p.held >= 0) drawPrize(g, s, p);
    for (const c of s.players) if (c.holding) drawClaw(g, s, c, teams[c.team]);
    // A prize going down a chute disappears into the hole.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, g.w, MOUTH_Y + 2);
    ctx.clip();
    for (const p of s.prizes) if (p.held < 0 && p.air && overChute(s, p)) drawPrize(g, s, p);
    ctx.restore();
    if (!art) drawGlassShine(ctx);

    // HUD
    g.box(16, 12, 214, 44, 12, '#3a1420ee', '#ffd780');
    g.text('Comic Claw', 123, 34, { size: 23, color: '#fff1d9' });
    clock(g, duration - s.t, 640, 34);
    if (final) {
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 8);
      g.box(760, 12, 504, 44, 12, '#7a1d2aee', '#ffd348', 2 + pulse * 3);
      g.text('★ FINAL 10 SECONDS · GRAB THE STAR! ★', 1012, 34, { size: 21, color: '#ffd348' });
    } else drawLegend(g, s);
    const top = Math.max(...s.players.map((c) => c.score));
    s.players.forEach((c) => drawDoor(g, s, c, teams[c.team], top > 0 && c.score === top));
    for (const k of [0, 1, 2, 3]) if (!s.active.includes(k)) drawClosedDoor(g, k);
    g.effects(dt);
  },
};

// ---------------------------------------------------------------- drawing

function drawFace(g, id, x, y, rx, ry = rx) {
  const ctx = g.ctx, r = Math.max(rx, ry);
  circle(ctx, x, y, r, '#171229');
  if (g.head(ctx, id, x, y, r * 1.87) === false) {
    const initials = nameOf(id).split(' ').map(s => s[0]).join('').slice(0, 2);
    g.text(initials, x, y, { size: r * 0.85, color: '#ffe6a8' });
  }
  // Seam and stitches
  ctx.save();
  ctx.strokeStyle = '#b48c62';
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (r > 14) {
    ctx.strokeStyle = '#fff4e0cc';
    ctx.lineWidth = Math.max(1, r * 0.045);
    ctx.setLineDash([r * 0.12, r * 0.1]);
    ctx.beginPath();
    ctx.ellipse(x, y, rx - r * 0.08, ry - r * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

const BODY = [
  { fill: '#c8303c', trim: '#ffffff' },
  { fill: '#2f8f5b', trim: '#ffd75a' },
  { fill: '#3466c2', trim: '#c5dcff' },
  { fill: '#8e5bd6', trim: '#ffe6a8' },
];

function drawPrize(g, s, p) {
  const { ctx } = g;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  if (p.kind === 'doll') drawDoll(g, s, p);
  else if (p.kind === 'gift') drawGift(g, p.r, p.tint);
  else if (p.kind === 'capsule') drawCapsule(g, p.r, p.tint);
  else if (p.kind === 'coal') drawCoal(g, p.r, p.id);
  else drawStar(g, p.r, s.t);
  ctx.restore();
}

function drawDoll(g, s, p) {
  const { ctx } = g, r = p.r, owner = s.players.find((q) => q.character === p.face);
  const art = g.image('mg_claw_plush' + (p.body + 1));
  let fy, frx, fry;
  if (art) {
    // Sized by height and placed so the blank face sits over the doll's centre.
    const [cx, cy, rx, ry] = DOLL_FACE[p.body];
    const h = r * 2.5, w = h * art.naturalWidth / art.naturalHeight, top = r * 1.02 - h;
    ctx.drawImage(art, -cx * w, top, w, h);
    // A round patch a little bigger than the blank, so the whole head shows: hat to chin.
    fy = top + cy * h;
    frx = fry = Math.max(rx, ry) * w * 1.12;
  } else {
    const b = BODY[p.body];
    // Feet, arms, body
    oval(ctx, -r * 0.34, r * 0.9, r * 0.26, r * 0.16, b.trim);
    oval(ctx, r * 0.34, r * 0.9, r * 0.26, r * 0.16, b.trim);
    oval(ctx, -r * 0.62, r * 0.32, r * 0.22, r * 0.34, b.fill);
    oval(ctx, r * 0.62, r * 0.32, r * 0.22, r * 0.34, b.fill);
    circle(ctx, -r * 0.66, r * 0.58, r * 0.15, b.trim);
    circle(ctx, r * 0.66, r * 0.58, r * 0.15, b.trim);
    ctx.fillStyle = ramp(ctx,-r*.1,r,b.fill,'#311235',b.fill,b.fill,'#311235');
    ctx.beginPath();
    ctx.ellipse(0, r * 0.45, r * 0.56, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    oval(ctx, 0, r * 0.52, r * 0.3, r * 0.3, b.trim + 'aa');
    ctx.save();
    ctx.setLineDash([3,3]);
    ctx.lineWidth=1.4;ctx.strokeStyle='#fff8e7aa';ctx.stroke();
    ctx.restore();
    // Plush head with little ears
    circle(ctx, -r * 0.6, -r * 0.72, r * 0.2, b.fill);
    circle(ctx, r * 0.6, -r * 0.72, r * 0.2, b.fill);
    for(const sign of [-1,1])circle(ctx,sign*r*.6,-r*.72,r*.12,b.trim);
    circle(ctx, 0, -r * 0.3, r * 0.68, ramp(ctx,-r,r*1.4,b.trim,b.fill,b.fill,'#241331'));
    fy = -r * 0.3;
    frx = fry = r * 0.56;
  }
  drawFace(g, p.face, 0, fy, frx, fry);
  // Players' own dolls wear a bow in their colour.
  if (owner) {
    const team = g.teams[owner.team], by = fy + fry + r * 0.2;
    ctx.fillStyle = team.color;
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 1.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, by);
      ctx.lineTo(side * r * 0.3, by - r * 0.14);
      ctx.lineTo(side * r * 0.3, by + r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    circle(ctx, 0, by, r * 0.09, team.dark);
  }
}

function drawGift(g, r, tint) {
  const { ctx } = g, art = g.image('mg_claw_gift');
  if (art) {
    const w = r * 2.1, h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, -w / 2, r * 0.98 - h, w, h);
    return;
  }
  const [fill, ribbon] = GIFT_COLORS[tint], s = r * 0.82;
  g.box(-s, -s * 0.72, s * 2, s * 1.72, 5, fill, '#00000040', 1.5);
  g.box(-s * 1.08, -s * 0.9, s * 2.16, s * 0.42, 5, fill, '#00000040', 1.5);
  ctx.fillStyle = ribbon;
  ctx.fillRect(-s * 0.16, -s * 0.9, s * 0.32, s * 1.9);
  ctx.fillRect(-s, s * 0.08, s * 2, s * 0.26);
  oval(ctx, -s * 0.3, -s * 1.02, s * 0.3, s * 0.18, ribbon);
  oval(ctx, s * 0.3, -s * 1.02, s * 0.3, s * 0.18, ribbon);
}

function drawCapsule(g, r, tint) {
  const { ctx } = g, art = g.image('mg_claw_capsule');
  if (art) {
    const w = r * 2.1, h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, -w / 2, -h / 2, w, h);
    return;
  }
  const colors = ['#e5484d', '#3b82f6', '#30a46c', '#f0a81c'];
  circle(ctx, 0, 0, r, '#ffffffcc');
  ctx.fillStyle = colors[tint];
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#00000030';
  ctx.fillRect(-r, -2, r * 2, 4);
  oval(ctx, -r * 0.35, -r * 0.45, r * 0.3, r * 0.16, '#ffffffcc');
  g.text('?', 0, -r * 0.28, { size: r * 0.8, color: colors[tint], stroke: '#ffffff', strokeWidth: 3 });
}

function drawCoal(g, r, seed) {
  const { ctx } = g, art = g.image('mg_claw_coal');
  if (art) {
    const w = r * 2.2, h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, -w / 2, r - h, w, h);
    return;
  }
  ctx.fillStyle = '#26262b';
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, k = 0.78 + 0.22 * Math.abs(Math.sin(seed * 7.3 + i * 2.1));
    ctx.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a4a52';
  ctx.beginPath();
  ctx.ellipse(-r * 0.25, -r * 0.3, r * 0.3, r * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fill();
  circle(ctx, r * 0.25, -r * 0.05, r * 0.08, '#8a8a92');
}

function starPath(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * 0.48 : r;
    ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  ctx.closePath();
}

function drawStar(g, r, t) {
  const { ctx } = g, art = g.image('mg_claw_star');
  const glow = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.9);
  glow.addColorStop(0, '#fff4ab88');
  glow.addColorStop(1, '#fff4ab00');
  ctx.fillStyle = glow;
  ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  if (art) {
    const w = r * 2.3, h = w * art.naturalHeight / art.naturalWidth;
    ctx.drawImage(art, -w / 2, -h / 2, w, h);
  } else {
    starPath(ctx, r * 1.1);
    ctx.fillStyle = '#f5ae3b';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#9c6a06';
    ctx.lineWidth = 3;
    ctx.stroke();
    starPath(ctx, r * 0.72);
    ctx.fillStyle = '#ffd75a';
    ctx.fill();
    circle(ctx, -r * 0.2, -r * 0.25, r * 0.14, '#fff8d8');
  }
  const tw = 0.5 + 0.5 * Math.sin(t * 9);
  ctx.fillStyle = `rgba(255,255,255,${0.4 + tw * 0.6})`;
  starPath(ctx, r * 0.22 * (0.6 + tw * 0.6));
  ctx.save();
  ctx.translate(r * 0.7, -r * 0.7);
  starPath(ctx, r * 0.2 * (0.5 + tw));
  ctx.fill();
  ctx.restore();
}

function drawGuide(g, s, c, team) {
  const { ctx } = g, hit = contactAt(s, c.x), y0 = c.y + TIP + 4, y1 = hit ? hit.y : FLOOR - 4;
  if (y1 <= y0) return;
  ctx.save();
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 8]);
  ctx.lineDashOffset = -s.t * 30;
  ctx.beginPath();
  ctx.moveTo(c.x, y0);
  ctx.lineTo(c.x, y1 - 6);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = team.color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.x - 9, y1 - 16);
  ctx.lineTo(c.x + 9, y1 - 16);
  ctx.lineTo(c.x, y1 - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // What the claw is over, for people (computers just go).
  if (!c.isBot && hit) {
    const p = hit.prize, pts = points(s, p, c);
    const label = p.kind === 'doll' ? (p.face === c.character ? 'YOU! ×2' : nameOf(p.face)) :
      p.kind === 'coal' ? 'Coal!' : p.kind === 'star' ? 'STAR' : p.kind === 'capsule' ? '?' : 'Present';
    const str = p.kind === 'capsule' ? 'Mystery' : `${label} ${pts > 0 ? '+' + pts : pts}`;
    g.ctx.font = 'bold 15px sans-serif';
    const w = Math.max(64, g.ctx.measureText(str).width + 20), ly = Math.max(c.y + TIP + 26, y1 - 38);
    g.box(c.x - w / 2, ly - 13, w, 26, 10, team.dark + 'ee', p.kind === 'coal' ? '#ff8a8a' : team.light, 2);
    g.text(str, c.x, ly, { size: 15, color: '#ffffff' });
  }
}

function drawRail(g) {
  const { ctx } = g;
  const grad = ctx.createLinearGradient(0, RAIL_Y - 8, 0, RAIL_Y + 8);
  grad.addColorStop(0, '#f2f4f7');
  grad.addColorStop(0.5, '#9aa4b0');
  grad.addColorStop(1, '#5c6672');
  ctx.fillStyle = grad;
  ctx.fillRect(WALL_L - 10, RAIL_Y - 7, WALL_R - WALL_L + 20, 14);
  ctx.fillStyle = '#3c444e';
  ctx.fillRect(WALL_L - 10, RAIL_Y + 6, WALL_R - WALL_L + 20, 3);
}

function drawClaw(g, s, c, team) {
  const { ctx } = g, x = c.x, top = c.y;
  // Carriage on the rail, with the player's name.
  const name = nameOf(c.character);
  ctx.font = 'bold 14px sans-serif';
  const w = Math.max(70, ctx.measureText(name).width + 22);
  g.box(x - w / 2, RAIL_Y - 15, w, 30, 9, team.color, team.dark, 2.5);
  g.text(name, x, RAIL_Y, { size: 14, color: '#ffffff', stroke: team.dark, strokeWidth: 3 });
  // Cable
  ctx.strokeStyle = '#2a2f36';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, RAIL_Y + 15);
  ctx.lineTo(x, top + 4);
  ctx.stroke();
  ctx.strokeStyle = '#c3cad3';
  ctx.lineWidth = 1;
  ctx.stroke();
  const open = c.open, soot = c.soot > 0;
  const shut = open <= 0.5 && !c.holding;
  const art = g.image(shut ? 'mg_claw_closed' : 'mg_claw_open'), openArt = g.image('mg_claw_open');
  if (soot) ctx.filter = 'brightness(0.35)';
  if (art && openArt) {
    // Both pictures share one scale and hang from the cable at top centre.
    // The open claw squeezes in as it closes, then the closed picture takes over.
    const k = CLAW_H / openArt.naturalHeight, squeeze = shut ? 1 : 0.12 + 0.88 * Math.max(open, 0.5);
    const aw = art.naturalWidth * k * squeeze, ah = art.naturalHeight * k;
    ctx.drawImage(art, x - aw / 2, top, aw, ah);
    ctx.filter = 'none';
    // A band in the player's colour around the hub.
    g.box(x - 22, top + 36, 44, 7, 3.5, team.color, team.dark, 1.5);
  } else {
    ctx.filter = 'none';
    drawFallbackClaw(ctx, x, top, open, team, soot);
  }
  if (soot) {
    for (let k = 0; k < 3; k++) {
      const a = s.t * 2 + k * 2.1;
      circle(ctx, x + Math.sin(a) * 26, top - 6 - ((s.t * 30 + k * 14) % 40), 6 + k * 2, '#3a3a40aa');
    }
    g.text('SOOTY!', x, top + CLAW_H + 18, { size: 16, color: '#ffffff', stroke: '#26262b', strokeWidth: 5 });
  }
}

function drawFallbackClaw(ctx, cx, ctop, open, team, soot) {
  const metal = soot ? '#3a3a40' : '#c9d1db', dark = soot ? '#1f1f22' : '#5c6672';
  // Drawn at 100 px to the tips, then scaled to the claw's size.
  const x = 0, top = 0, TIP = 100;
  ctx.save();
  ctx.translate(cx, ctop);
  ctx.scale(CLAW_K, CLAW_K);
  const chrome = soot ? metal : ramp(ctx,0,100,'#eefcff','#7991ba','#ecfaff','#98a9c4','#ffffff');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The back prong, then the two front prongs.
  for (const side of [0, -1, 1]) {
    const pts = side === 0 ?
      [[x, top + 30], [x, top + 62], [x, top + TIP - 14]] :
      [[x + side * 12, top + 30], [x + side * (20 + open * 22), top + 60], [x + side * (6 + open * 38), top + TIP]];
    const [tx, ty] = pts[2];
    for (const [color, width] of [[dark, side ? 11 : 7], [chrome, side ? 6 : 3]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(...pts[0]);
      ctx.lineTo(...pts[1]);
      ctx.lineTo(tx, ty);
      if (side) ctx.lineTo(tx - side * 9, ty - 5);
      ctx.stroke();
    }
    if(side){
      circle(ctx,...pts[1],7,dark);
      circle(ctx,...pts[1],4,soot?metal:team.light);
    }
  }
  // Hub
  g2box(ctx, x - 26, top, 52, 36, 12, soot ? '#2b2b30' : ramp(ctx,0,36,'#e8efff','#657f9e','#101d3b'), dark);
  ctx.fillStyle = soot ? '#2b2b30' : '#e8edf3';
  ctx.fillRect(x - 20, top + 4, 40, 6);
  g2box(ctx, x - 24, top + 16, 48, 10, 5, team.color, team.dark);
  circle(ctx, x, top + 32, 7, dark);
  ctx.restore();
}

function g2box(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// A gold-rimmed hole in the front of the snow, over the player's door.
function drawChute(g, s, k) {
  const { ctx } = g, x = CHUTES[k], owner = s.players.find((p) => p.chute === k);
  if (!owner) return;
  const team = g.teams[owner.team], hw = MOUTH_HALF;
  ctx.save();
  const hole = ctx.createRadialGradient(x, MOUTH_Y + 2, 4, x, MOUTH_Y, hw);
  hole.addColorStop(0, '#120806');
  hole.addColorStop(1, '#3a1d12');
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.ellipse(x, MOUTH_Y, hw, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a14';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#f0c868';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, MOUTH_Y + 1, hw + 5, 13, 0, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawGlassShine(ctx) {
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (const [x, w] of [[260, 70], [360, 24], [760, 90], [880, 30]]) {
    ctx.beginPath();
    ctx.moveTo(x, GLASS.y0 + 4);
    ctx.lineTo(x + w, GLASS.y0 + 4);
    ctx.lineTo(x + w - 160, GLASS.y1 - 4);
    ctx.lineTo(x - 160, GLASS.y1 - 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFinalGlow(g, s) {
  const { ctx } = g, pulse = 0.5 + 0.5 * Math.sin(s.t * 8);
  ctx.save();
  ctx.strokeStyle = `rgba(255,215,90,${0.35 + pulse * 0.5})`;
  ctx.lineWidth = 6 + pulse * 6;
  ctx.shadowColor = '#ffd75a';
  ctx.shadowBlur = 24;
  ctx.strokeRect(GLASS.x0 + 4, GLASS.y0 + 2, GLASS.x1 - GLASS.x0 - 8, GLASS.y1 - GLASS.y0 - 4);
  ctx.restore();
}

function drawMiniPrize(g, item, x, y, r) {
  const { ctx } = g;
  ctx.save();
  ctx.translate(x, y);
  if (item.kind === 'doll') drawFace(g, item.face, 0, 0, r);
  else if (item.kind === 'gift') drawGift(g, r * 1.05, item.tint);
  else if (item.kind === 'capsule') drawCapsule(g, r, item.tint);
  else if (item.kind === 'star') {
    starPath(ctx, r * 1.25);
    ctx.fillStyle = '#ffd75a';
    ctx.fill();
    ctx.strokeStyle = '#9c6a06';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else drawCoal(g, r, 3);
  ctx.restore();
}

function drawDoor(g, s, c, team, leader) {
  const { ctx } = g, x = CHUTES[c.chute], w = DOOR_W, h = DOOR_H, left = x - w / 2, top = DOOR_Y;
  const flash = c.flash > 0 ? Math.sin(c.flash * 30) * 0.5 + 0.5 : 0;
  g.box(left, top, w, h, 12, team.dark + 'f0', flash ? '#ffffff' : team.light, 2.5 + flash * 2);
  circle(ctx, left + 27, top + 25, 21, team.light);
  drawFace(g, c.character, left + 27, top + 25, 19);
  if (leader) drawCrown(ctx, left + 27, top + 1, 22);
  g.text(nameOf(c.character), left + 54, top + 16, { align: 'left', size: 16, color: '#ffffff' });
  g.text(c.soot > 0 ? 'Sooty claw!' : c.state !== 'idle' ? 'Claw busy…' : c.isBot ? 'Aiming…' : 'Aim, then press A', left + 54, top + 35, {
    align: 'left', size: 12, color: c.soot > 0 ? '#ffb0b0' : team.light, weight: 'normal',
  });
  g.text(String(c.score), left + w - 12, top + 26, { align: 'right', size: 30 + flash * 6, color: '#ffe9a6', stroke: '#00000060', strokeWidth: 3 });
  // The prize shelf fills up as prizes come down the chute.
  const shelfY = top + 66;
  ctx.fillStyle = '#9a6a34';
  ctx.fillRect(left + 8, shelfY + 9, w - 16, 5);
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(left + 8, shelfY + 13, w - 16, 2);
  const max = 8, items = c.shelf.slice(-max);
  items.forEach((item, k) => drawMiniPrize(g, item, left + 19 + k * 21, shelfY, 9));
  if (c.shelf.length > max) g.text(`+${c.shelf.length - max}`, left + w - 16, shelfY, { size: 13, color: '#ffffff' });
  if (!c.shelf.length) g.text('Prize shelf: empty', x, shelfY + 2, { size: 12, color: team.light, weight: 'normal' });
}

function drawClosedDoor(g, k) {
  const x = CHUTES[k];
  g.box(x - 70, DOOR_Y + 26, 140, 34, 10, '#2a0a12dd', '#c9a052', 2);
  g.text('OUT OF ORDER', x, DOOR_Y + 43, { size: 14, color: '#e8d1a7' });
}

function drawCrown(ctx, x, y, w) {
  ctx.fillStyle = '#ffd75a';
  ctx.strokeStyle = '#9c6a06';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y + 4);
  ctx.lineTo(x - w / 2, y - w * 0.4);
  ctx.lineTo(x - w / 4, y - w * 0.12);
  ctx.lineTo(x, y - w * 0.55);
  ctx.lineTo(x + w / 4, y - w * 0.12);
  ctx.lineTo(x + w / 2, y - w * 0.4);
  ctx.lineTo(x + w / 2, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawLegend(g, s) {
  const { ctx } = g, rows = [
    [{ kind: 'doll', face: s.comics.find((id) => !s.players.some((p) => p.character === id)) || s.comics[0] }, 'Doll', '3'],
    [{ kind: 'doll', face: s.players[0].character }, 'Own face', '×2'],
    [{ kind: 'star' }, '', '10'],
    [{ kind: 'capsule', tint: 1 }, '', '1–5'],
    [{ kind: 'gift', tint: 0 }, '', '1'],
    [{ kind: 'coal' }, '', '−2'],
  ];
  ctx.font = 'bold 16px sans-serif';
  const widths = rows.map(([, label, pts]) => 30 + ctx.measureText(label ? label + ' ' + pts : pts).width);
  const total = widths.reduce((a, b) => a + b, 0) + (rows.length - 1) * 14 + 28;
  let x = 1264 - total;
  g.box(x, 12, total, 44, 12, '#3a1420ee', '#ffd780');
  x += 14;
  rows.forEach(([item, label, pts], k) => {
    drawMiniPrize(g, item, x + 12, 34, 12);
    if (label) g.text(label, x + 30, 34, { align: 'left', size: 16, color: '#fff1d9', weight: 'normal' });
    ctx.font = '16px sans-serif';
    const lw = label ? ctx.measureText(label + ' ').width : 0;
    g.text(pts, x + 30 + lw, 34, { align: 'left', size: 16, color: item.kind === 'coal' ? '#ff9a9a' : '#ffe9a6' });
    x += widths[k] + 14;
  });
}

// ---------------------------------------------------------------- fallback art

function prizePalace(c) {
  c.fillStyle=ramp(c,0,720,'#140726','#39134e','#0b1227');
  c.fillRect(0,0,1280,720);
  for(let i=0;i<40;i++) {
    const x=i*33;
    box(c,x,0,22,720,6,i%2?'#170e2870':'#650c3c40');
  }
  const brass=ramp(c,90,610,'#fff3aa','#eb9f42','#fff2a0','#a45422','#ffeea5');
  for(const x of [30,1250]){
    glow(c,x,325,310,'#ff376e7e');
    box(c,x-8,104,16,560,7,'#110627');
    box(c,x-3,110,6,549,3,'#fe5c91');
    box(c,x-1,110,2,549,1,'#ffe5b8');
    for(let i=0;i<14;i++){
      const y=i*43+82;
      glow(c,x,y,28,'#ff4aaacd');
      circle(c,x,y,7,'#fff3c2');
    }
  }
  box(c,56,88,1168,614,44,brass);
  box(c,62,94,1156,602,39,ramp(c,94,602,'#fe4467','#a50c40','#40164b','#651946','#260f33'));
  box(c,76,127,1130,451,36,'#390e31');
  box(c,83,135,1116,437,29,brass);
  box(c,89,142,1104,424,25,'#0b091e');
  box(c,96,150,1092,410,17,ramp(c,150,410,'#090e2c','#27235a','#693574','#df5988'));
  c.save();c.clip();
  // Backlit sunburst with a glassy stepped plinth.
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20;
    cut(c,'#fff0e910',640,461,640+Math.cos(a)*740,461+Math.sin(a)*740,
      640+Math.cos(a+.08)*740,461+Math.sin(a+.08)*740);
  }
  for(let j=0;j<170;j++){
    const x=noise(j)*1090+96,y=noise(j+340)*327+169;
    const r=noise(j+246)*4;
    cut(c,'#fffaed80',x-r,y,x-r/5,y-r/3,x,y-2*r,x+r/4,y-r/5,x+r,y,x+r/5,y+r/3,x,y+2*r,x-r/4,y+r/5);
  }
  for(let j=0;j<6;j++){
    const x=184+j*182;
    const tint=j%2?'#59eeff':'#ff91cd';
    glow(c,x,152,155,tint+'a0');
    cut(c,ramp(c,150,290,tint+'42',tint+'00'),x-41,150,x+41,150,x+132,440,x-132,440);
    box(c,x-58,150,116,5,2,'#fff6f8');
  }
  for(const x of [97,1116]){
    box(c,x,150,72,408,1,'#1109354d');
    box(c,x+34,152,3,364,1,'#fcbded8a');
    for(let j=0;j<7;j++){
      const y=211+j*43;
      glow(c,x+35,y,27,'#d387f5b0');
      cut(c,'#fff8c2',x+25,y,x+35,y-14,x+45,y,x+35,y+14);
    }
  }
  c.fillStyle=ramp(c,495,65,'#ffdecd','#de7eb6','#7142a1');
  c.fillRect(96,495,1092,66);
  for(let j=0;j<17;j++){
    const x=106+j*67;
    cut(c,'#fff5ff45',x,495,x+4,495,x+4+(x-640)*.18,561,x+(x-640)*.18,561);
  }
  box(c,96,534,1092,7,3,'#ffd6da');
  c.restore();
  for(const x of CHUTES)box(c,x-115,577,230,111,15,brass);
  box(c,404,70,472,68,29,brass);
  box(c,409,75,462,58,25,ramp(c,73,60,'#5b163d','#260e35'));
  c.font='italic 38px Anton, sans-serif';c.textAlign='center';
  c.shadowColor='#ff456b';c.shadowBlur=12;c.fillStyle='#fff7bb';
  c.fillText('★   PRIZE PALACE   ★',640,118);
}

function drawFallbackTent(g,s){
  const {ctx}=g;
  backdrop(ctx,prizePalace);
  const pace=reducedMotion?.matches?0:s.t>=FINAL?11:5;
  for(let i=0;i<20;i++){
    const x=103+i%10*31+(i>=10?796:0);
    const lit=(Math.floor(s.t*pace)+i)%4!==0;
    circle(ctx,x,110,9,'#711536');
    if(lit) glow(ctx,x,110,22,'#ffa347dd');
    circle(ctx,x,110,lit?6:5,lit?'#fffcc1':'#c66253');
  }
}
