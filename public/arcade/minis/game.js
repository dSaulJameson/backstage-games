// The simulation. Pure logic: no DOM, no drawing, no audio. Things worth a
// sound or a particle are pushed to `s.events` for the caller to consume.

import { TILE, COLS, ROWS, PLAY, PLAY_RECT as R, T, POND, INVADERS, PRESENTS, starterWallMeltAt } from './config.js';

// Castle positions by number of teams. (fx, fy) points toward the middle.
const LAYOUTS = {
  2: [{ tx: 4, ty: 9, fx: 1, fy: 0 }, { tx: 27, ty: 9, fx: -1, fy: 0 }],
  3: [{ tx: 16, ty: 4, fx: 0, fy: 1 }, { tx: 4, ty: 14, fx: 1, fy: -1 }, { tx: 27, ty: 14, fx: -1, fy: -1 }],
  4: [{ tx: 4, ty: 4, fx: 1, fy: 1 }, { tx: 27, ty: 4, fx: -1, fy: 1 }, { tx: 4, ty: 14, fx: 1, fy: -1 }, { tx: 27, ty: 14, fx: -1, fy: -1 }],
};
const COOP_LAYOUT = [{ tx: 15, ty: 9, fx: 0, fy: 0 }]; // one castle in the middle
const COOP_GATES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const NEUTRAL = [[15, 6], [16, 6], [15, 12], [16, 12], [11, 9], [20, 9]];
const POND_COVER = [[7, 4], [24, 4], [7, 14], [24, 14], [15, 3], [16, 15]]; // cover stays off the ice
const PRESENT_TYPES = Object.keys(PRESENTS);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const idx = (tx, ty) => ty * COLS + tx;
export const inBounds = (tx, ty) => tx >= PLAY.c0 && tx <= PLAY.c1 && ty >= PLAY.r0 && ty <= PLAY.r1;

export function isBlocked(s, tx, ty) {
  if (!inBounds(tx, ty)) return true;
  if (s.grid[idx(tx, ty)]) return true;
  for (const f of s.forts) if (f.alive && f.tx === tx && f.ty === ty) return true;
  return false;
}

function ev(s, type, x, y, extra) {
  s.events.push({ type, x, y, ...extra });
}

const onIce = (s, x, y) => !!s.ice && ((x - s.ice.x) / s.ice.rx) ** 2 + ((y - s.ice.y) / s.ice.ry) ** 2 < 1;

function newPlayer(base) {
  return {
    mateIndex: 0, mateCount: 1, minion: false, skill: 0.5,
    x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0, fx: 1, fy: 0,
    hits: 0, hitDecay: 0,
    lives: 1, out: false, frozen: 0, frozenMax: T.freezeTime, thawing: false, invuln: 0,
    throwPose: 0, moving: false, shovel: false,
    sp: T.specialStart, sick: 0, dance: 0, timeout: 0, aimDist: 0,
    zSlow: 1, zReverse: false, slip: 0, pullX: 0, pullY: 0,
    giant: false, skates: 0,
    stats: {
      thrown: 0, throwHits: 0, hits: 0, freezes: 0, flagDamage: 0, built: 0, specials: 0,
      hitsTaken: 0, frozen: 0, rescues: 0, presents: 0, cookies: 0, timeouts: 0, dances: 0, walked: 0, minions: 0,
    },
    ...base,
  };
}

// playerCfgs: [{ team, comic, isBot }]
// opts: { lives, time (0 = no limit), yard, mode: classic | siege | coop, skill (computer players, 0..1) }
export function createRound(playerCfgs, opts) {
  const mode = opts.mode || 'classic';
  if (mode === 'coop') playerCfgs = playerCfgs.map((c) => ({ ...c, team: 0 })); // everyone on one side
  const teamIds = [...new Set(playerCfgs.map((p) => p.team))].sort((a, b) => a - b);
  const layout = mode === 'coop' ? COOP_LAYOUT : LAYOUTS[clamp(teamIds.length, 2, 4)];
  const yard = mode === 'coop' && opts.yard === 'pond' ? 'day' : opts.yard || 'day';
  const fortHp = mode === 'coop' ? T.coopFortHp : mode === 'siege' ? T.siegeFortHp : T.fortHp;
  const s = {
    t: 0,
    rng: opts.rng,
    mode,
    skill: opts.skill ?? 0.5,
    yard,
    ice: yard === 'pond' ? POND : null,
    timeLeft: opts.time > 0 ? opts.time : Infinity,
    wallMeltAt: starterWallMeltAt(opts.time), // time remaining when starter cover melts
    phase: 'countdown', // countdown -> play -> over
    countdown: 3,
    playT: 0,
    overT: 0,
    winner: null, // team id, -1 for a draw, INVADERS if the snowmen win
    reason: '',
    grid: new Array(COLS * ROWS).fill(null),
    forts: [],
    players: [],
    balls: [],
    zones: [], // clouds, puddles and cookie plates left by specials
    beams: [], // laser flashes, for drawing only
    presents: [],
    presentT: T.presentFirst,
    wave: 0, // Snowman Invasion
    waveT: 2,
    events: [],
  };

  teamIds.forEach((team, i) => {
    const L = layout[i];
    const fort = {
      team, tx: L.tx, ty: L.ty, x: (L.tx + 0.5) * TILE, y: (L.ty + 0.5) * TILE,
      fx: L.fx, fy: L.fy, hp: fortHp, maxHp: fortHp, alive: true, flash: 0, home: [],
    };
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
        if (L.fx || L.fy) {
          if (dx * L.fx + dy * L.fy < 0) continue; // open at the back
        } else if (dx === 0 || dy === 0) continue; // the shared castle has a gate on each side
        const tx = L.tx + dx, ty = L.ty + dy;
        if (!inBounds(tx, ty)) continue;
        s.grid[idx(tx, ty)] = { hp: T.blockHp, team, starter: true };
        fort.home.push([tx, ty]);
      }
    }
    s.forts.push(fort);
  });

  for (const [tx, ty] of s.ice ? POND_COVER : NEUTRAL) {
    if (s.grid[idx(tx, ty)]) continue;
    if (s.forts.some((f) => Math.max(Math.abs(f.tx - tx), Math.abs(f.ty - ty)) <= 3)) continue;
    s.grid[idx(tx, ty)] = { hp: T.blockHp, team: -1, starter: true };
  }

  playerCfgs.forEach((cfg, i) => {
    const ch = cfg.comic;
    const mates = playerCfgs.filter((c) => c.team === cfg.team);
    const fort = s.forts.find((f) => f.team === cfg.team);
    const fl = Math.hypot(fort.fx, fort.fy);
    const p = newPlayer({
      id: i, team: cfg.team, comic: ch, name: ch.name, isBot: !!cfg.isBot,
      skill: cfg.skill ?? s.skill,
      mateIndex: mates.indexOf(cfg), mateCount: mates.length,
      fx: fl ? fort.fx / fl : 1, fy: fl ? fort.fy / fl : 0,
      lives: mode === 'classic' ? opts.lives : 1, // the other modes have no lives to lose
    });
    const spot = spawnPoint(s, p);
    p.x = spot.x;
    p.y = spot.y;
    if (mode === 'coop') {
      p.fx = (p.x - fort.x) / TILE;
      p.fy = (p.y - fort.y) / TILE;
    }
    s.players.push(p);
  });
  return s;
}

function spawnPoint(s, p) {
  if (p.minion) return { x: p.homeX, y: p.homeY };
  const fort = s.forts.find((f) => f.team === p.team);
  const fl = Math.hypot(fort.fx, fort.fy);
  if (!fl) {
    const [dx, dy] = COOP_GATES[Math.floor(p.mateIndex * COOP_GATES.length / p.mateCount)];
    return findFreeSpot(s, fort.x + dx * TILE, fort.y + dy * TILE);
  }
  // Start on the yard side of the castle walls, spaced across the approach.
  const off = (p.mateIndex - Math.floor(p.mateCount / 2)) * TILE;
  return findFreeSpot(s, fort.x + fort.fx * TILE * 3 - fort.fy * off, fort.y + fort.fy * TILE * 3 + fort.fx * off);
}

function findFreeSpot(s, x, y) {
  const r = T.playerRadius;
  x = clamp(x, R.x0 + r, R.x1 - r);
  y = clamp(y, R.y0 + r, R.y1 - r);
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (!isBlocked(s, tx, ty)) return { x, y };
  for (let ring = 1; ring < 8; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        if (!isBlocked(s, tx + dx, ty + dy)) return { x: (tx + dx + 0.5) * TILE, y: (ty + dy + 0.5) * TILE };
      }
    }
  }
  return { x, y };
}

export function step(s, inputs, dt) {
  s.t += dt;
  for (const f of s.forts) if (f.flash > 0) f.flash -= dt;

  if (s.phase === 'countdown') {
    const before = Math.ceil(s.countdown);
    s.countdown -= dt;
    if (s.countdown <= 0) {
      s.phase = 'play';
      ev(s, 'go');
    } else if (Math.ceil(s.countdown) !== before) {
      ev(s, 'count');
    }
    return;
  }
  if (s.phase === 'over') {
    s.overT += dt;
    return;
  }

  s.playT += dt;
  const previousTime = s.timeLeft;
  s.timeLeft -= dt;
  if (s.wallMeltAt !== null && previousTime > s.wallMeltAt && s.timeLeft <= s.wallMeltAt) {
    s.grid.forEach((block, i) => {
      if (!block?.starter) return;
      s.grid[i] = null;
      ev(s, 'wallMelt', (i % COLS + 0.5) * TILE, (Math.floor(i / COLS) + 0.5) * TILE);
    });
  }
  updateZones(s, dt);
  updatePresents(s, dt);
  if (s.mode === 'coop') updateWaves(s, dt);
  for (const p of s.players) updatePlayer(s, p, inputs[p.id] || NONE, dt);
  updateBalls(s, dt);
  for (let i = s.beams.length - 1; i >= 0; i--) if ((s.beams[i].t -= dt) <= 0) s.beams.splice(i, 1);
  checkEnd(s);
}

const NONE = {};

function updatePlayer(s, p, raw, dt) {
  if (p.out) return;
  if (p.invuln > 0) p.invuln -= dt;
  p.throwPose = Math.max(0, p.throwPose - dt);
  if (p.frozen > 0) {
    updateSnowman(s, p, raw, dt);
    return;
  }
  if (p.skates > 0) p.skates -= dt;
  if (p.minion) p.sp = 0; // invaders have no specials
  else   if (p.sp < T.specialCd) p.sp = Math.min(T.specialCd, p.sp + dt);
  if (p.sick > 0) p.sick -= dt;
  if (p.hits > 0) {
    p.hitDecay += dt;
    if (p.hitDecay >= T.hitDecayTime) {
      p.hits--;
      p.hitDecay = 0;
    }
  }

  // Specials can take the controls away for a moment.
  let inp = raw;
  if (p.timeout > 0) {
    p.timeout -= dt;
    inp = NONE;
    if (p.timeout <= 0) {
      p.timeout = 0;
      p.invuln = Math.max(p.invuln, 1);
    }
  } else if (p.dance > 0) {
    p.dance -= dt;
    inp = { mx: Math.sin(s.t * 7 + p.id) > 0 ? 0.5 : -0.5, my: Math.sin(s.t * 11 + p.id) * 0.25 };
  } else if (p.zReverse) {
    inp = { ...raw, mx: -(raw.mx || 0), my: -(raw.my || 0), aimX: 0, aimY: 0 };
  }

  let mx = inp.mx || 0, my = inp.my || 0;
  const m = Math.hypot(mx, my);
  if (m > 1) {
    mx /= m;
    my /= m;
  }
  const moving = m > 0.2;
  if (inp.aimX || inp.aimY) {
    const a = Math.hypot(inp.aimX, inp.aimY);
    p.fx = inp.aimX / a;
    p.fy = inp.aimY / a;
    p.aimDist = inp.aimDist || 0;
  } else if (moving) {
    p.fx = (inp.mx || 0) / m;
    p.fy = (inp.my || 0) / m;
  }

  const decay = Math.exp(-8 * dt);
  p.kx *= decay;
  p.ky *= decay;
  const speed = (p.minion ? T.minionSpeed : T.playerSpeed) * p.zSlow * (p.sick > 0 ? 0.5 : 1) * (p.skates > 0 ? T.skateMul : 1);
  const tvx = moving ? mx * speed : 0, tvy = moving ? my * speed : 0;
  const ice = onIce(s, p.x, p.y);
  if (ice || p.slip > 0) {
    // Grip returns gradually after leaving the puddle.
    const grip = ice ? T.iceGrip : T.mustardGrip + 12 * (1 - p.slip / T.mustardRecovery);
    const k = 1 - Math.exp(-grip * dt);
    p.vx += (tvx - p.vx) * k;
    p.vy += (tvy - p.vy) * k;
  } else {
    p.vx = tvx;
    p.vy = tvy;
  }
  const bx = p.x, by = p.y;
  p.x += (p.vx + p.kx + p.pullX) * dt;
  p.y += (p.vy + p.ky + p.pullY) * dt;
  p.moving = moving;
  resolve(s, p);
  p.stats.walked += Math.hypot(p.x - bx, p.y - by);

  const queasy = p.sick > 0; // too many cookies: no throwing, building or specials
  if (inp.throw) {
    if (!queasy) throwBall(s, p);
    else ev(s, 'empty', p.x, p.y);
  }
  if (inp.build) {
    if (queasy) ev(s, 'empty', p.x, p.y);
    else tryBuild(s, p);
  }
  if (inp.special) trySpecial(s, p);
}

// Frozen players. In Snowball Fight they stand where they were hit and come
// back at their castle. In the other modes they can waddle slowly, and thaw on
// the spot. A teammate standing beside a snowman always speeds things up.
function updateSnowman(s, p, raw, dt) {
  let helper = null;
  for (const q of s.players) {
    if (q === p || q.team !== p.team || q.frozen > 0 || q.out) continue;
    if (Math.hypot(q.x - p.x, q.y - p.y) < T.mateRange) {
      helper = q;
      break;
    }
  }
  p.thawing = !!helper;
  p.frozen -= dt * (helper ? T.mateThaw : 1);
  let how = helper ? 'mate' : 'wait';
  p.moving = false;
  if (s.mode !== 'classic') {
    let mx = raw.mx || 0, my = raw.my || 0;
    const m = Math.hypot(mx, my);
    if (m > 0.2) {
      p.fx = mx / m;
      p.fy = my / m;
      p.x += (mx / Math.max(1, m)) * T.snowmanSpeed * dt;
      p.y += (my / Math.max(1, m)) * T.snowmanSpeed * dt;
      p.moving = true;
      resolve(s, p);
    }
    const fort = s.forts.find((f) => f.team === p.team);
    if (fort && fort.alive && Math.hypot(p.x - fort.x, p.y - fort.y) < T.playerRadius + T.fortRadius + 8) {
      p.frozen = 0;
      how = 'tag';
    }
  }
  if (p.frozen > 0) return;
  if (s.mode === 'classic') {
    const spot = spawnPoint(s, p);
    p.x = spot.x;
    p.y = spot.y;
  }
  p.frozen = 0;
  p.thawing = false;
  p.invuln = T.invulnTime;
  if (how === 'mate') helper.stats.rescues++;
  ev(s, 'thaw', p.x, p.y, { player: p.id, how });
}

function resolve(s, p) {
  const r = T.playerRadius;
  for (let pass = 0; pass < 2; pass++) {
    p.x = clamp(p.x, R.x0 + r, R.x1 - r);
    p.y = clamp(p.y, R.y0 + r, R.y1 - r);
    const x0 = Math.floor((p.x - r) / TILE), x1 = Math.floor((p.x + r) / TILE);
    const y0 = Math.floor((p.y - r) / TILE), y1 = Math.floor((p.y + r) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!inBounds(tx, ty) || !s.grid[idx(tx, ty)]) continue;
        const left = tx * TILE, top = ty * TILE;
        const nx = clamp(p.x, left, left + TILE), ny = clamp(p.y, top, top + TILE);
        const dx = p.x - nx, dy = p.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          p.x += (dx / d) * (r - d);
          p.y += (dy / d) * (r - d);
        } else {
          // Centre is inside the block: leave by the nearest side.
          const dl = p.x - left, dr = left + TILE - p.x, dtop = p.y - top, db = top + TILE - p.y;
          const least = Math.min(dl, dr, dtop, db);
          if (least === dl) p.x = left - r;
          else if (least === dr) p.x = left + TILE + r;
          else if (least === dtop) p.y = top - r;
          else p.y = top + TILE + r;
        }
      }
    }
    for (const f of s.forts) {
      if (!f.alive) continue;
      const dx = p.x - f.x, dy = p.y - f.y;
      const d = Math.hypot(dx, dy), min = r + T.fortRadius;
      if (d >= min) continue;
      if (d < 1e-3) p.x += min;
      else {
        p.x += (dx / d) * (min - d);
        p.y += (dy / d) * (min - d);
      }
    }
  }
  p.x = clamp(p.x, R.x0 + r, R.x1 - r);
  p.y = clamp(p.y, R.y0 + r, R.y1 - r);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Humans throw the way they face, nudged toward the nearest thing worth
// hitting. Returns [dx, dy, distance to that thing or null].
export function aimDirection(s, p, range = T.ballRange) {
  if (p.isBot) return [p.fx, p.fy, p.aimDist || null];
  const base = Math.atan2(p.fy, p.fx);
  const maxA = (T.aimAssistDeg * Math.PI) / 180;
  let best = null, bestScore = Infinity, bestD = null;
  const consider = (x, y) => {
    const dx = x - p.x, dy = y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 1 || d > range * 1.05) return;
    const a = Math.atan2(dy, dx);
    const da = Math.abs(angleDiff(a, base));
    if (da > maxA) return;
    const score = da + d / 2000;
    if (score < bestScore) {
      bestScore = score;
      best = a;
      bestD = d;
    }
  };
  for (const q of s.players) if (q.team !== p.team && !q.out && q.invuln <= 0 && q.frozen <= 0 && q.timeout <= 0) consider(q.x, q.y);
  for (const f of s.forts) if (f.team !== p.team && f.alive) consider(f.x, f.y);
  return best === null ? [p.fx, p.fy, null] : [Math.cos(best), Math.sin(best), bestD];
}

function launch(s, p, dx, dy, o = {}) {
  const speed = o.speed || T.ballSpeed;
  s.balls.push({
    x: p.x + dx * 10, y: p.y + dy * 10, vx: dx * speed, vy: dy * speed, speed,
    travel: 0, range: o.range || T.ballRange, team: p.team, owner: p.id,
    kind: o.kind || 'snow', lob: !!o.lob, bounces: o.bounces || 0, struck: [],
  });
}

function throwBall(s, p) {
  const [dx, dy] = aimDirection(s, p);
  const giant = p.giant;
  p.giant = false;
  p.throwPose = T.throwPoseTime;
  p.stats.thrown++;
  launch(s, p, dx, dy, giant ? { kind: 'giant', speed: 480, range: 600 } : {});
  ev(s, 'throw', p.x, p.y, { giant });
}

// ---- specials -------------------------------------------------------------

const BOMBS = { haze: { r: 105, life: 6 }, stink: { r: 100, life: 5.5 }, mustard: { r: 70, life: 6 } };
const AIM_RANGE = { golf: 950, laser: 620, soccer: 700, timeout: 600 };

function trySpecial(s, p) {
  if (p.sp < T.specialCd || p.sick > 0) return ev(s, 'notReady', p.x, p.y, { player: p.id });
  const kind = p.comic.special;
  const [dx, dy, dist] = aimDirection(s, p, AIM_RANGE[kind] || 420);
  p.sp = 0;
  p.throwPose = T.throwPoseTime;
  p.stats.specials++;
  ev(s, 'special', p.x, p.y, { player: p.id, kind, comic: p.comic.id });

  if (kind === 'golf') launch(s, p, dx, dy, { kind, speed: 860, range: 1000, lob: true });
  else if (kind === 'timeout') launch(s, p, dx, dy, { kind, speed: 540, range: 600 });
  else if (kind === 'soccer') launch(s, p, dx, dy, { kind, speed: 720, range: 1700, bounces: 6 });
  else if (BOMBS[kind]) launch(s, p, dx, dy, { kind, speed: 430, range: clamp(dist || 290, 130, 400), lob: true });
  else if (kind === 'cookies') {
    const spot = findFreeSpot(s, p.x + dx * 58, p.y + dy * 58);
    s.zones.push({ type: 'cookies', x: spot.x, y: spot.y, r: 135, t: 9, max: 9, team: p.team, owner: p.id, cookies: 3 });
  } else if (kind === 'chord') powerChord(s, p);
  else if (kind === 'laser') fireLaser(s, p, dx, dy);
}

function powerChord(s, p) {
  const r = 185;
  for (const q of s.players) {
    if (q.team === p.team || q.frozen > 0 || q.invuln > 0 || q.timeout > 0) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d > r) continue;
    q.dance = T.danceTime;
    q.stats.dances++;
    q.kx += (dx / (d || 1)) * 200;
    q.ky += (dy / (d || 1)) * 200;
    ev(s, 'dance', q.x, q.y, { player: q.id });
  }
  ev(s, 'chord', p.x, p.y, { r });
}

function distToSegment(px, py, x0, y0, x1, y1) {
  const vx = x1 - x0, vy = y1 - y0, len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? clamp(((px - x0) * vx + (py - y0) * vy) / len2, 0, 1) : 0;
  return Math.hypot(px - (x0 + vx * t), py - (y0 + vy * t));
}

function fireLaser(s, p, dx, dy) {
  let ex = p.x, ey = p.y;
  const cut = new Set();
  for (let d = 12; d <= 620; d += 6) {
    const x = p.x + dx * d, y = p.y + dy * d;
    if (x < R.x0 || x >= R.x1 || y < R.y0 || y >= R.y1) break;
    ex = x;
    ey = y;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), k = idx(tx, ty);
    if (cut.has(k)) continue;
    cut.add(k);
    damageBlock(s, tx, ty, 2, p.team, x, y);
  }
  for (const q of s.players) {
    if (q.team === p.team || q.frozen > 0 || q.invuln > 0 || q.timeout > 0) continue;
    if (distToSegment(q.x, q.y, p.x, p.y, ex, ey) < T.playerRadius + 7) hitPlayer(s, q, p, 1, dx * 260, dy * 260, q.x, q.y);
  }
  for (const f of s.forts) {
    if (!f.alive || f.team === p.team) continue;
    if (distToSegment(f.x, f.y, p.x, p.y, ex, ey) < T.fortRadius + 4) damageFort(s, f, 3, p, f.x, f.y);
  }
  s.beams.push({ x0: p.x, y0: p.y, x1: ex, y1: ey, t: 0.45, max: 0.45, team: p.team });
  ev(s, 'laser', p.x, p.y);
}

// Wears down a wall block unless it belongs to `team`. True if there was one.
function damageBlock(s, tx, ty, dmg, team, x, y) {
  if (!inBounds(tx, ty)) return false;
  const blk = s.grid[idx(tx, ty)];
  if (!blk || blk.team === team) return false;
  blk.hp -= dmg;
  if (blk.hp <= 0) {
    s.grid[idx(tx, ty)] = null;
    ev(s, 'blockBreak', (tx + 0.5) * TILE, (ty + 0.5) * TILE);
  } else {
    ev(s, 'blockHit', x, y);
  }
  return true;
}

function damageFort(s, f, dmg, owner, x, y) {
  f.hp -= dmg;
  f.flash = 0.18;
  owner.stats.flagDamage += dmg;
  if (f.hp <= 0) {
    f.hp = 0;
    f.alive = false;
    ev(s, 'fortDown', f.x, f.y, { team: f.team });
    for (const q of s.players) {
      if (q.team !== f.team || q.out) continue;
      if (s.mode === 'classic') freezePlayer(s, q); // losing the castle flag costs everyone a life
      else if (s.mode === 'siege') eliminate(s, q); // no castle, no team
    }
  } else {
    ev(s, 'fortHit', x, y);
  }
}

function hitPlayer(s, q, owner, n, kx, ky, x, y) {
  q.hits += n;
  q.hitDecay = 0;
  q.kx += kx;
  q.ky += ky;
  q.stats.hitsTaken += n;
  owner.stats.hits++;
  owner.sp = Math.min(T.specialCd, owner.sp + 1); // landing hits charges your special
  ev(s, 'hit', x, y);
  if (q.hits >= (q.minion ? T.minionHits : T.hitsToFreeze)) {
    if (q.minion) owner.stats.minions++;
    else owner.stats.freezes++;
    freezePlayer(s, q);
  }
}

function sendToTimeout(s, q, owner) {
  ev(s, 'timeout', q.x, q.y, { player: q.id });
  const spot = spawnPoint(s, q);
  q.x = spot.x;
  q.y = spot.y;
  q.kx = q.ky = q.vx = q.vy = 0;
  q.dance = 0;
  q.timeout = T.timeoutTime;
  q.stats.timeouts++;
  owner.stats.hits++;
  ev(s, 'timeoutLand', q.x, q.y, { player: q.id });
}

function updateZones(s, dt) {
  for (const p of s.players) {
    p.zSlow = 1;
    p.zReverse = false;
    p.slip = p.out || p.frozen > 0 || p.timeout > 0 ? 0 : Math.max(0, p.slip - dt);
    p.pullX = p.pullY = 0;
  }
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    z.t -= dt;
    if (z.t <= 0 || (z.type === 'cookies' && z.cookies <= 0)) {
      s.zones.splice(i, 1);
      continue;
    }
    if (z.type === 'mustard') {
      z.melt += dt;
      if (z.melt >= 1) {
        z.melt -= 1;
        const t0x = Math.floor((z.x - z.r) / TILE), t1x = Math.floor((z.x + z.r) / TILE);
        const t0y = Math.floor((z.y - z.r) / TILE), t1y = Math.floor((z.y + z.r) / TILE);
        for (let ty = t0y; ty <= t1y; ty++) {
          for (let tx = t0x; tx <= t1x; tx++) {
            const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
            if (Math.hypot(cx - z.x, cy - z.y) <= z.r + 8) damageBlock(s, tx, ty, 1, z.team, cx, cy);
          }
        }
      }
    }
    for (const p of s.players) {
      if (p.team === z.team || p.frozen > 0 || p.timeout > 0) continue;
      const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy);
      if (d > z.r) continue;
      if (z.type === 'haze') p.zSlow = Math.min(p.zSlow, 0.4);
      else if (z.type === 'mustard') p.slip = T.mustardRecovery;
      else if (z.type === 'stink') p.zReverse = true;
      else if (z.type === 'cookies' && p.sick <= 0 && p.invuln <= 0 && z.cookies > 0) {
        if (d < 24) {
          z.cookies--;
          p.sick = T.sickTime;
          p.stats.cookies++;
          ev(s, 'eat', p.x, p.y, { player: p.id });
        } else {
          p.pullX += (dx / d) * 120;
          p.pullY += (dy / d) * 120;
        }
      }
    }
  }
}

function tryBuild(s, p) {
  const dx = Math.abs(p.fx) > 0.38 ? Math.sign(p.fx) : 0;
  const dy = Math.abs(p.fy) > 0.38 ? Math.sign(p.fy) : 0;
  const tx = Math.floor(p.x / TILE) + dx, ty = Math.floor(p.y / TILE) + dy;
  const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
  if (!inBounds(tx, ty) || (dx === 0 && dy === 0)) return ev(s, 'empty', p.x, p.y);

  const existing = s.grid[idx(tx, ty)];
  if (existing) {
    const maxHp = p.shovel || existing.reinforced ? T.reinforcedBlockHp : T.blockHp;
    if (existing.team === p.team && existing.hp < maxHp) {
      existing.hp = maxHp;
      if (p.shovel) existing.reinforced = true;
      p.shovel = false;
      p.stats.built++;
      return ev(s, 'build', cx, cy);
    }
    return ev(s, 'empty', p.x, p.y);
  }
  if (s.forts.some((f) => f.alive && f.tx === tx && f.ty === ty)) return ev(s, 'empty', p.x, p.y);
  for (const q of s.players) {
    if (q === p || q.frozen > 0) continue;
    if (Math.floor(q.x / TILE) === tx && Math.floor(q.y / TILE) === ty) return ev(s, 'empty', p.x, p.y);
  }
  s.grid[idx(tx, ty)] = {
    hp: p.shovel ? T.reinforcedBlockHp : T.blockHp, team: p.team, starter: false, reinforced: p.shovel,
  };
  p.shovel = false;
  p.stats.built++;
  for (const q of s.players) if (q.frozen <= 0) resolve(s, q);
  ev(s, 'build', cx, cy);
}

function freezePlayer(s, p) {
  p.hits = 0;
  p.hitDecay = 0;
  p.kx = p.ky = p.vx = p.vy = 0;
  p.sick = p.dance = p.timeout = p.skates = 0;
  p.giant = false;
  p.moving = p.shovel = false;
  p.throwPose = 0;
  p.stats.frozen++;
  if (p.minion) {
    // Invaders just melt.
    p.lives = 0;
    p.out = true;
    p.frozen = Infinity;
    p.meltT = s.t;
    return ev(s, 'melt', p.x, p.y, { player: p.id });
  }
  if (s.mode !== 'classic') {
    p.frozen = p.frozenMax = T.siegeFreeze;
    return ev(s, 'freeze', p.x, p.y, { player: p.id });
  }
  p.lives--;
  if (p.lives <= 0) return eliminate(s, p);
  p.frozen = p.frozenMax = T.freezeTime;
  ev(s, 'freeze', p.x, p.y, { player: p.id });
}

// A snowman for the rest of the game.
function eliminate(s, p) {
  p.lives = 0;
  p.out = true;
  p.frozen = Infinity;
  p.hits = 0;
  p.sick = p.dance = p.timeout = p.skates = 0;
  p.kx = p.ky = p.vx = p.vy = 0;
  p.moving = false;
  ev(s, 'out', p.x, p.y, { player: p.id });
}

// ---- presents ---------------------------------------------------------------

function updatePresents(s, dt) {
  s.presentT -= dt;
  if (s.presentT <= 0) {
    s.presentT = T.presentEvery * (0.8 + s.rng() * 0.4);
    if (s.presents.length < T.presentMax) dropPresent(s);
  }
  for (let i = s.presents.length - 1; i >= 0; i--) {
    const g = s.presents[i];
    g.t -= dt;
    g.age += dt;
    if (g.t <= 0) {
      s.presents.splice(i, 1);
      continue;
    }
    if (g.age < 0.6) continue; // still landing
    for (const p of s.players) {
      if (p.minion || p.frozen > 0 || p.timeout > 0) continue;
      if (Math.hypot(p.x - g.x, p.y - g.y) > 26) continue;
      if (g.type === 'cocoa') {
        p.hits = 0;
        p.sick = 0;
        p.invuln = Math.max(p.invuln, 3);
      } else if (g.type === 'shovel') p.shovel = true;
      else if (g.type === 'giant') p.giant = true;
      else if (g.type === 'skates') p.skates = T.skateTime;
      p.stats.presents++;
      ev(s, 'pickup', g.x, g.y, { player: p.id, kind: g.type });
      s.presents.splice(i, 1);
      break;
    }
  }
}

function dropPresent(s) {
  for (let tries = 0; tries < 30; tries++) {
    const tx = PLAY.c0 + Math.floor(s.rng() * (PLAY.c1 - PLAY.c0 + 1));
    const ty = PLAY.r0 + Math.floor(s.rng() * (PLAY.r1 - PLAY.r0 + 1));
    if (isBlocked(s, tx, ty)) continue;
    if (s.forts.some((f) => Math.max(Math.abs(f.tx - tx), Math.abs(f.ty - ty)) < 4)) continue;
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE;
    if (s.players.some((p) => !p.out && Math.hypot(p.x - x, p.y - y) < 70)) continue;
    const type = PRESENT_TYPES[Math.floor(s.rng() * PRESENT_TYPES.length)];
    s.presents.push({ x, y, type, t: T.presentLife, age: 0 });
    return ev(s, 'present', x, y);
  }
}

// ---- Snowman Invasion ---------------------------------------------------------

function updateWaves(s, dt) {
  let alive = 0;
  for (const p of s.players) if (p.minion && !p.out) alive++;
  s.waveT -= dt;
  if (alive === 0 && s.wave > 0) s.waveT = Math.min(s.waveT, T.waveGap);
  if (s.waveT > 0) return;
  s.wave++;
  s.waveT = T.waveEvery;
  const crew = s.players.reduce((n, p) => n + (p.minion ? 0 : 1), 0);
  const n = Math.min(T.minionMax - alive, 1 + Math.ceil(crew / 2) + Math.floor(s.wave * 0.6));
  for (let i = 0; i < n; i++) spawnMinion(s);
  ev(s, 'wave', 0, 0, { wave: s.wave });
}

function spawnMinion(s) {
  const side = Math.floor(s.rng() * 4), u = s.rng(), m = 24;
  const x = side === 0 ? R.x0 + m : side === 1 ? R.x1 - m : R.x0 + m + u * (R.x1 - R.x0 - m * 2);
  const y = side === 2 ? R.y0 + m : side === 3 ? R.y1 - m : R.y0 + m + u * (R.y1 - R.y0 - m * 2);
  const spot = findFreeSpot(s, x, y);
  // Reuse the slot of a snowman that melted a while ago, so the list stays short.
  let id = s.players.findIndex((p) => p.minion && p.out && s.t - p.meltT > 2);
  if (id < 0) id = s.players.length;
  const cx = (R.x0 + R.x1) / 2 - spot.x, cy = (R.y0 + R.y1) / 2 - spot.y, cl = Math.hypot(cx, cy) || 1;
  s.players[id] = newPlayer({
    id, team: INVADERS, name: 'Snowman', isBot: true, minion: true,
    skill: clamp(Math.min(0.5, 0.08 + s.wave * 0.03) + (s.skill - 0.5) * 0.65, 0, 1),
    x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y, fx: cx / cl, fy: cy / cl,
    sp: 0, invuln: 0.6, wave: s.wave,
  });
  ev(s, 'minion', spot.x, spot.y, { player: id });
}

function updateBalls(s, dt) {
  const hitR = T.playerRadius + T.ballRadius + 2;
  const fortR = T.fortRadius + T.ballRadius;
  const solid = (b, x, y) => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!inBounds(tx, ty)) return true;
    const blk = s.grid[idx(tx, ty)];
    return !!blk && blk.team !== b.team;
  };
  for (let i = s.balls.length - 1; i >= 0; i--) {
    const b = s.balls[i];
    const ox = b.x, oy = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.travel += b.speed * dt;
    const owner = s.players[b.owner];
    const bomb = BOMBS[b.kind];
    const big = b.kind === 'giant' ? 10 : 0;
    let dead = false;

    if (b.kind === 'soccer') {
      // Bounces off the fence and off walls, chipping each wall it hits.
      if (solid(b, b.x, b.y)) {
        const hx = solid(b, b.x, oy), hy = solid(b, ox, b.y);
        damageBlock(s, Math.floor(b.x / TILE), Math.floor(b.y / TILE), 1, b.team, b.x, b.y);
        if (hx || !hy) b.vx = -b.vx;
        if (hy || !hx) b.vy = -b.vy;
        b.x = ox;
        b.y = oy;
        ev(s, 'bounce', b.x, b.y);
        if (--b.bounces < 0) dead = true;
      }
    } else if (b.x < R.x0 || b.x >= R.x1 || b.y < R.y0 || b.y >= R.y1) {
      dead = true;
      b.x = clamp(b.x, R.x0 + 1, R.x1 - 1);
      b.y = clamp(b.y, R.y0 + 1, R.y1 - 1);
      if (!bomb) ev(s, 'splat', b.x, b.y);
    } else if (!b.lob) {
      // Your own team's walls don't stop your snowballs; everything else does.
      if (damageBlock(s, Math.floor(b.x / TILE), Math.floor(b.y / TILE), big ? 3 : 1, b.team, b.x, b.y)) dead = true;
    }

    if (!dead && !bomb) {
      for (const f of s.forts) {
        if (!f.alive || f.team === b.team) continue;
        const dx = b.x - f.x, dy = b.y - f.y;
        if (dx * dx + dy * dy > (fortR + big) ** 2) continue;
        dead = true;
        damageFort(s, f, b.kind === 'golf' ? 4 : big ? 3 : b.kind === 'soccer' ? 2 : 1, owner, b.x, b.y);
        break;
      }
    }

    if (!dead && !bomb) {
      for (const q of s.players) {
        if (q.team === b.team || q.frozen > 0 || q.invuln > 0 || q.timeout > 0) continue;
        if (b.struck.includes(q.id)) continue;
        const dx = b.x - q.x, dy = b.y - q.y;
        if (dx * dx + dy * dy > (hitR + big) ** 2) continue;
        const ux = b.vx / b.speed, uy = b.vy / b.speed;
        if (b.kind === 'timeout') {
          dead = true;
          sendToTimeout(s, q, owner);
        } else if (b.kind === 'soccer') {
          b.struck.push(q.id); // keeps rolling
          hitPlayer(s, q, owner, 1, ux * 520, uy * 520, b.x, b.y);
        } else {
          dead = true;
          const heavy = b.kind === 'golf' || big;
          if (b.kind === 'snow' || b.kind === 'giant') owner.stats.throwHits++;
          hitPlayer(s, q, owner, heavy ? 2 : 1, ux * (heavy ? 440 : 220), uy * (heavy ? 440 : 220), b.x, b.y);
        }
        if (dead) break;
      }
    }

    if (!dead && b.travel >= b.range) {
      dead = true;
      if (!bomb) ev(s, 'splat', b.x, b.y);
    }
    if (dead) {
      if (bomb) {
        s.zones.push({ type: b.kind, x: b.x, y: b.y, r: bomb.r, t: bomb.life, max: bomb.life, team: b.team, owner: b.owner, melt: 0 });
        ev(s, 'zone', b.x, b.y, { kind: b.kind });
      }
      s.balls.splice(i, 1);
    }
  }
}

export function teamLives(s, team) {
  let n = 0;
  for (const p of s.players) if (p.team === team) n += p.lives;
  return n;
}

function checkEnd(s) {
  if (s.mode === 'coop') {
    if (!s.forts[0].alive) return finish(s, INVADERS, `the snowmen took the castle in wave ${s.wave}`);
    if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      finish(s, s.forts[0].team, `the castle survived ${s.wave} ${s.wave === 1 ? 'wave' : 'waves'}!`);
    }
    return;
  }
  if (s.mode === 'siege') {
    const up = s.forts.filter((f) => f.alive);
    if (up.length <= 1) return finish(s, up.length ? up[0].team : -1, 'last castle standing');
    if (s.timeLeft > 0) return;
    s.timeLeft = 0;
    up.sort((a, b) => b.hp - a.hp);
    return up[0].hp === up[1].hp ? finish(s, -1, 'time up') : finish(s, up[0].team, 'time up: healthiest castle');
  }
  const standing = s.forts.filter((f) => s.players.some((p) => p.team === f.team && !p.out));
  if (standing.length <= 1) {
    return finish(s, standing.length ? standing[0].team : -1, 'last team standing');
  }
  if (s.timeLeft > 0) return;
  s.timeLeft = 0;
  // Time is up: most lives left wins, then the healthiest castle flag.
  const scored = standing
    .map((f) => ({ team: f.team, lives: teamLives(s, f.team), flag: f.alive ? f.hp : 0 }))
    .sort((a, b) => b.lives - a.lives || b.flag - a.flag);
  const [a, b] = scored;
  if (a.lives === b.lives && a.flag === b.flag) return finish(s, -1, 'time up');
  finish(s, a.team, a.lives === b.lives ? 'time up: healthiest castle' : 'time up: most lives left');
}

function finish(s, winner, reason) {
  s.phase = 'over';
  s.winner = winner;
  s.reason = reason;
  s.overT = 0;
  ev(s, 'over');
}
