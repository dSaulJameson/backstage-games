import { createServer } from 'node:http';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { createArcade } from './arcade.mjs';
import { versus } from './versus.mjs';
import { DIFFICULTIES, FORMATS, HZ, balanceBots, makeRoom, nextRound, reset, setInput, snapshot, step } from './engine.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
// The public sample edition can run with the procedural winter stages.
const winterArt = ['summit','aurora'].every(id=>existsSync(join(ROOT,'public','stages',id+'.webp')));
const stageFlags = [['backlot-art','street/backlot.webp'],['stands-art','ring/stands.webp'],['champion-art','ring/zac-amico-title.webp'],['ring-cels','ring/zac-guard.webp'],['paint-art','../paint/big-jay-oakerson.webp'],['field-art','../paint/field/big-jay-oakerson.webp']]
  .filter(([,file])=>existsSync(join(ROOT,'public/arcade',file)))
  .map(([name])=>'<meta name="'+name+'" content="available">').join('');
const STAGES = new Set(['store', 'cellar', 'stand', 'mothership', 'creek']);
const TYPES = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg'
}));

const compress = promisify(gzip);
const compressedScripts = new Map();
async function serve(req, res, assetPrefix) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-cache');
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  try {
    const url = new URL(req.url, 'http://localhost');
    // Keep both generations of invite links. Duel and party codes use
    // separate namespaces, so preserve which server should receive them.
    if (['/combat2','/combat2/','/combat2/index.html','/index.html'].includes(url.pathname)) {
      if (url.pathname === '/index.html') url.searchParams.set('mode','party');
      else if (url.searchParams.has('room')) {
        url.searchParams.set('duel',url.searchParams.get('room'));
        url.searchParams.delete('room');
      }
      return res.writeHead(307,{Location:'/combat'+url.search}).end();
    }
    const combat = ['/combat', '/combat/'].includes(url.pathname);
    const party = (combat || url.pathname === '/') && url.searchParams.has('room') ||
      combat && url.searchParams.get('mode') === 'party';
    let path = party ? 'index.html' : combat ? 'combat2/index.html' : ['/', '/arcade', '/arcade/'].includes(url.pathname)
      ? 'arcade/index.html' : decodeURIComponent(url.pathname).slice(1);
    // A release-specific directory also versions every relative ES module import.
    const versioned = assetPrefix && path.startsWith(assetPrefix);
    if (versioned) {
      path = path.slice(assetPrefix.length);
      if (!/\.(?:js|css|webp|ttf)$/.test(path)) return res.writeHead(404).end();
    }
    const mime = TYPES.get(extname(path));
    if (!mime || !path.split('/').every(part => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part))) {
      return res.writeHead(404).end();
    }
    const base = join(ROOT, 'public');
    const file = path === 'roster.json' ? join(ROOT, path) : join(base, path);
    const canonical = await realpath(file);
    if (path === 'roster.json' ? canonical !== file : !canonical.startsWith(base + sep)) {
      return res.writeHead(404).end();
    }
    let data = await readFile(canonical);
    if (path.endsWith('.html')) {
      let html = data.toString('utf8');
      if (path === 'combat2/index.html' || path === 'index.html') html = html.replace('<head>', '<head>'+stageFlags);
      if (path === 'arcade/index.html') html = html.replace('<head>', '<head>'+stageFlags+(winterArt?'<meta name="winter-art" content="available">':''));
      if (html.includes('<!-- shared dialogs -->')) {
        const dialogs = await readFile(join(base, 'account-dialogs.html'), 'utf8');
        html = html.replace('<!-- shared dialogs -->', () => dialogs);
      }
      if (assetPrefix) {
        html = html.replace(/\b(src|href)="\/([\w./-]+\.(?:js|css|webp))"/g, '$1="/' + assetPrefix + '$2"');
      }
      data = Buffer.from(html);
    }
    const script = versioned && /\.(js|css)$/.test(path);
    if (versioned || /^music\/[a-z0-9-]+\.[a-f0-9]{12}\.mp3$/.test(path)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    if (data.length > 1024 && /\.(html|css|js|svg|json)$/.test(path)) {
      res.setHeader('Vary', 'Accept-Encoding');
      if (/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '')) {
        let packed = script && compressedScripts.get(canonical);
        if (!packed) {
          packed = compress(data, {level: 5});
          if (script) compressedScripts.set(canonical, packed);
        }
        data = await packed;
        res.setHeader('Content-Encoding', 'gzip');
      }
    }
    res.writeHead(200, { 'Content-Type': mime, 'Content-Length': data.length });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404).end();
  }
}

function roomCode(rooms) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function cleanName(name, fallback) {
  if (typeof name !== 'string') return fallback;
  return [...name.normalize().replace(/[\p{C}<>]/gu, '').trim()].slice(0, 22).join('') || fallback;
}

function send(socket, value) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
}

function broadcast(room) {
  const payload = JSON.stringify({ ...snapshot(room), stage: room.stage });
  for (const { socket } of room.sessions.values()) {
    if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 96 * 1024) socket.send(payload);
  }
}

function transferHost(room) {
  if (room.sessions.get(room.host)?.socket) return;
  room.host = [...room.sessions.values()].find(s => s.socket)?.id ?? null;
}

function releaseSeat(room, p) {
  if (room.phase === 'lobby') p.id = randomUUID();
  Object.assign(p, {
    bot: true, connected: false, owner: null, name: 'CPU ' + (room.players.indexOf(p) + 1)
  });
  setInput(p, {});
  p.sim.taps = {};
}

function claimSeat(room, p, message, owner) {
  p.id = randomUUID();
  Object.assign(p, {
    name: cleanName(message.name, 'Player ' + (room.players.indexOf(p) + 1)),
    fighter: message.fighter ?? p.fighter, bot: false, connected: true, owner: owner ?? p.id
  });
  balanceBots(room);
  reset(room);
}

export function createGameServer(roster, { reconnectMs = 45_000, accounts = null, introSeconds = 2.2, breakSeconds = 2, publicOrigin = process.env.BETTER_AUTH_URL, revision = process.env.SOURCE_REVISION || 'local' } = {}) {
  const assetPrefix = /^[a-f0-9]{40}$/.test(revision) ? 'build/' + revision + '/' : '';
  if (!Array.isArray(roster) || !roster.length) throw new Error('Expected a nonempty roster.json array.');
  const fighters = new Set(roster.map(f => f.id));
  const rooms = new Map();
  const arcade = createArcade(roster, roomCode, send);
  const duels = versus(roomCode, send, roster);
  const http = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    if (req.url === '/__release') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ game: 'Comedy Combat', revision, accounts: !!accounts }));
    }
    const host = req.headers.host?.toLowerCase().replace(/:443$/, '');
    if (['https://backstage.games', 'https://games.storywarz.win'].includes(publicOrigin) &&
        ['games.storywarz.win', 'www.backstage.games', 'backstage.games'].includes(host) &&
        'https://' + host !== publicOrigin && ['GET', 'HEAD'].includes(req.method) && req.url.startsWith('/')) {
      return res.writeHead(307, { Location: publicOrigin + req.url, 'Cache-Control': 'no-store' }).end();
    }
    if (req.url.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json');
      if (!accounts && req.url === '/api/auth/get-session') return res.end('null');
      try {
        if (accounts && await accounts.handle(req, res)) return;
        res.writeHead(accounts ? 404 : 503).end('{}');
      } catch {
        if (!res.headersSent) res.writeHead(503);
        res.end('{}');
      }
      return;
    }
    return serve(req, res, assetPrefix);
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  http.on('upgrade', async (req, socket, head) => {
    const { origin, host } = req.headers;
    try {
      if (!['/ws','/arcade-ws','/duel-ws'].includes(req.url) || (origin && new URL(origin).host !== host) ||
          (accounts && req.headers.cookie && !origin) || sockets.clients.size >= 256) {
        socket.destroy();
        return;
      }
      socket.on('error', () => socket.destroy());
      const user = accounts ? await accounts.session(req) : null;
      if (socket.destroyed || sockets.clients.size >= 256) return socket.destroy();
      sockets.handleUpgrade(req, socket, head, ws => {
        ws.user = user;
        ws.arcade = req.url === '/arcade-ws';
        ws.duel = req.url === '/duel-ws';
        sockets.emit('connection', ws);
      });
    } catch {
      socket.destroy();
    }
  });

  function evict(room, session) {
    for (const p of room.players) if (p.owner === session.id) releaseSeat(room, p);
    room.sessions.delete(session.id);
    if (!room.sessions.size) return rooms.delete(room.code);
    transferHost(room);
    if (room.phase === 'lobby') {
      balanceBots(room);
      reset(room);
    }
    broadcast(room);
  }

  function attach(room, session, socket) {
    const previous = session.socket;
    if (previous) {
      previous.session = null;
      previous.close(4001, 'Resumed on another connection');
    }
    socket.room = room;
    socket.session = session;
    session.socket = socket;
    for (const p of room.players) if (p.owner === session.id) {
      p.connected = true;
      setInput(p, {});
      p.sim.taps = {};
    }
    transferHost(room);
    send(socket, { type: 'welcome', id: session.id, code: room.code, token: session.token });
    broadcast(room);
  }

  function handle(socket, m) {
    const fail = message => send(socket, { type: 'error', message });
    if (!m || typeof m !== 'object') return fail('Expected a JSON message.');
    if (m.fighter !== undefined && !fighters.has(m.fighter)) return fail('Unknown fighter.');
    let { room, session } = socket;
    if (!session) {
      if (m.type === 'create') {
        if (!['ffa', 'teams'].includes(m.mode) || ![2, 3, 4].includes(m.slots)) {
          return fail('Choose a mode and two to four seats.');
        }
        if (rooms.size >= 128) return fail('Room limit reached. Try again later.');
        if (m.bestOf !== undefined && !FORMATS.includes(m.bestOf)) return fail('Invalid match length.');
        room = makeRoom(roomCode(rooms), roster, m.mode, m.slots, m.bestOf);
        room.sessions = new Map();
        room.stage = STAGES.has(m.stage) ? m.stage : 'cellar';
        rooms.set(room.code, room);
      } else if (m.type === 'join' || m.type === 'resume') {
        const code = typeof m.code === 'string' ? m.code.trim().toUpperCase() : '';
        room = rooms.get(code);
        if (!room) return fail('Room not found.');
        if (m.type === 'resume') {
          session = [...room.sessions.values()].find(s => s.token === m.token);
          if (!session || (session.userId && session.userId !== socket.user?.id) ||
              (!session.socket && session.deadline <= Date.now())) return fail('Seat expired.');
          return attach(room, session, socket);
        }
        if (room.phase !== 'lobby') return fail('This match is in progress. Wait for the lobby.');
      } else {
        return fail('Create or join a room first.');
      }
      const seat = room.players.find(p => p.bot);
      if (!seat) return fail('Room is full.');
      claimSeat(room, seat, { ...m, name: socket.user?.name ?? m.name });
      session = { id: seat.id, userId: socket.user?.id, token: randomBytes(24).toString('base64url') };
      room.sessions.set(seat.id, session);
      return attach(room, session, socket);
    }
    if (m.type === 'leave') {
      socket.room = socket.session = null;
      return evict(room, session);
    }
    if (m.type === 'input' || m.type === 'pick' || m.type === 'removeLocal') {
      const seat = room.players.find(p => p.id === (m.id ?? session.id) && p.owner === session.id);
      if (!seat) return fail('That seat belongs to another player.');
      if (m.type === 'input') {
        if (room.phase === 'fight') {
          setInput(seat, m);
          if (room.introTicks > 0) seat.sim.taps = {};
        }
        return;
      }
      if (room.phase !== 'lobby') return fail('Return to the lobby first.');
      if (m.type === 'removeLocal') {
        if (seat.id === session.id) return fail('Use leave for your primary seat.');
        releaseSeat(room, seat);
      } else {
        if (m.team !== undefined && m.team !== 0 && m.team !== 1) return fail('Unknown team.');
        if (m.fighter !== undefined) seat.fighter = m.fighter;
        if (m.team !== undefined) seat.team = m.team;
      }
      balanceBots(room);
      reset(room);
    } else if (m.type === 'local') {
      if (room.phase !== 'lobby') return fail('Return to the lobby first.');
      const seat = room.players.find(p => p.bot);
      if (!seat) return fail('Room is full.');
      claimSeat(room, seat, m, session.id);
    } else {
      if (room.host !== session.id) return fail('Only the host can do that.');
      if (m.type === 'bot' && room.phase === 'lobby') {
        const cpu = room.players.find(p => p.id === m.id && p.bot);
        if (!cpu) return fail('That seat is no longer a CPU.');
        if (m.difficulty !== undefined && !DIFFICULTIES.includes(m.difficulty)) {
          return fail('Unknown CPU difficulty.');
        }
        if (m.difficulty !== undefined) cpu.difficulty = m.difficulty;
        if (m.fighter !== undefined) cpu.fighter = m.fighter;
      } else if (m.type === 'stage' && room.phase === 'lobby' && STAGES.has(m.stage)) {
        room.stage = m.stage;
      } else if (m.type === 'format' && room.phase === 'lobby') {
        if (!FORMATS.includes(m.bestOf)) return fail('Invalid match length.');
        room.bestOf = m.bestOf;
      } else if (m.type === 'start' && (room.phase === 'lobby' || room.phase === 'over')) {
        if (room.mode === 'teams' && new Set(room.players.map(p => p.team)).size < 2) {
          return fail('Each team needs at least one fighter.');
        }
        reset(room, 'fight');
        room.matchId = randomUUID();
        room.introTicks = Math.round(introSeconds * HZ);
      } else if (m.type === 'lobby' && room.phase === 'over') {
        balanceBots(room);
        reset(room);
      } else return fail('That action is unavailable right now.');
    }
    broadcast(room);
  }

  sockets.on('connection', ws => {
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => ws.terminate());
    let allowance = 240;
    let last = performance.now();
    ws.on('message', (raw, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const now = performance.now();
      allowance = Math.min(240, allowance + (now - last) * .12) - 1;
      last = now;
      if (binary || allowance < 0) return ws.close(1008, 'Invalid traffic');
      let message;
      try { message = JSON.parse(raw.toString()); }
      catch { return send(ws, { type: 'error', message: 'Invalid JSON.' }); }
      if (ws.duel) return duels.handle(ws, message);
      if (ws.arcade) {
        try { arcade.handle(ws, message); }
        catch (error) { console.error('Arcade request failed', error); send(ws, {type:'error', message:'Arcade request failed.'}); }
      } else handle(ws, message);
    });
    ws.on('close', () => {
      if (ws.duel) return duels.leave(ws);
      if (ws.arcade) return arcade.leave(ws);
      const { room, session } = ws;
      if (!session || session.socket !== ws) return;
      session.socket = null;
      session.deadline = Date.now() + reconnectMs;
      for (const p of room.players) if (p.owner === session.id) {
        p.connected = false;
        setInput(p, {});
        p.sim.taps = {};
      }
      transferHost(room);
      broadcast(room);
    });
  });

  let last = performance.now(), ahead = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    ahead += Math.min(100, now - last);
    last = now;
    while (ahead >= 1000 / HZ) {
      ahead -= 1000 / HZ;
      arcade.tick();
      duels.tick();
      for (const room of rooms.values()) {
        if (!room.host) continue;
        if (room.phase === 'between') {
          if (--room.breakTicks <= 0) {
            nextRound(room);
            room.introTicks = Math.round(introSeconds * HZ);
            broadcast(room);
          }
          continue;
        }
        if (room.phase !== 'fight') continue;
        if (room.introTicks > 0) {
          if (--room.introTicks % 3 === 0) broadcast(room);
          continue;
        }
        step(room);
        if (room.phase === 'between') room.breakTicks = Math.round(breakSeconds * HZ);
        if (accounts && room.phase === 'over' && room.winningSide !== null) {
          // Rank the authenticated primary seat only. Display names can collide.
          for (const p of room.players) {
            const session = room.sessions.get(p.id);
            if (!session?.userId || !p.connected ||
                (room.mode === 'teams' ? p.team : p.id) !== room.winningSide) continue;
            accounts.record({ id: room.matchId, userId: session.userId, fighter: p.fighter })
              .catch(() => console.error('Could not save leaderboard win for match', room.matchId));
          }
        }
        if (room.tick % 3 === 0 || room.phase !== 'fight') broadcast(room);
      }
    }
  }, 1000 / HZ);
  const expiry = setInterval(() => {
    for (const room of rooms.values()) {
      for (const session of room.sessions.values()) {
        if (!session.socket && session.deadline <= Date.now()) evict(room, session);
      }
    }
  }, Math.min(1000, reconnectMs));
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate();
      else {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 15_000);
  http.once('close', () => {
    for (const timer of [loop, expiry, heartbeat]) clearInterval(timer);
    sockets.close();
  });
  return { http, rooms, sockets };
}

// Resolve the project junction before comparing the CLI entry to the module.
if (process.argv[1] && import.meta.url === pathToFileURL(await realpath(process.argv[1])).href) {
  const roster = JSON.parse(await readFile(join(ROOT, 'roster.json'), 'utf8'));
  const { createAccounts } = await import('./accounts.mjs');
  const accounts = await createAccounts();
  const { http } = createGameServer(roster, { accounts });
  http.once('close', () => accounts?.close());
  const port = Number(process.env.PORT ?? 3100);
  http.listen(port, process.env.GAME_HOST || '127.0.0.1', () => console.log('Comedy Combat listening on port ' + http.address().port));
}
