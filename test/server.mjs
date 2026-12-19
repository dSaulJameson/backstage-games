import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get } from 'node:http';
import { WebSocket } from 'ws';
import { MAX_HP } from '../engine.mjs';
import { createGameServer } from '../server.mjs';

const roster = ['dash', 'stun', 'drain', 'blast'].map(kind => ({ id: kind, move: { kind } }));
const create = { type: 'create', name: 'Ada', fighter: 'dash', mode: 'teams', slots: 4 };

async function setup(t, options) {
  const { http, sockets, rooms } = createGameServer(roster, { introSeconds: 0, ...options });
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(async () => {
    for (const ws of sockets.clients) ws.terminate();
    await new Promise(resolve => http.close(resolve));
  });
  const host = '127.0.0.1:' + http.address().port;
  async function connect(cookie) {
    const socket = new WebSocket('ws://' + host + '/ws', cookie ? {headers:{cookie,origin:'http://'+host}} : {});
    const messages = [];
    let check;
    socket.on('message', raw => {
      messages.push(JSON.parse(raw.toString()));
      check?.();
    });
    await once(socket, 'open');
    return {
      socket,
      send(message) { socket.send(JSON.stringify(message)); },
      wait(type, accept = () => true) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Missing ' + type + ' message')), 2000);
          check = () => {
            const index = messages.findIndex(m => m.type === type && accept(m));
            if (index < 0) return;
            clearTimeout(timer);
            check = null;
            resolve(messages.splice(0, index + 1).at(-1));
          };
          check();
        });
      }
    };
  }
  return { connect, rooms, url: 'http://' + host };
}

test('the arcade is home and existing Combat invites survive the domain switch', async t => {
  const {url} = await setup(t, {publicOrigin:'https://backstage.games'});
  const home = await (await fetch(url)).text();
  assert.match(home, /Backstage Games/);
  assert.match(home, /href="https:\/\/storywarz\.win\/"/);
  const combat = await (await fetch(url + '/combat')).text();
  assert.match(combat, /Comedy Combat/);
  for (const page of [home, combat]) {
    assert.match(page, /id="accountPanel"/);
    assert.match(page, /id="contactForm"/);
    assert.match(page, /href="mailto:Saul@execution.associates"/);
    assert.match(page, /href="https:\/\/github.com\/dSaulJameson\/backstage-games"/);
    assert.match(page, /href="\/contribute.html"/);
  }
  const guide = await (await fetch(url + '/contribute.html')).text();
  const duel = await (await fetch(url + '/combat2')).text();
  assert.ok(duel.includes('href="/contribute.html"'));
  const repo = 'https://github.com/dSaulJameson/backstage-games';
  for (const kind of ['character','move','game','improvement','bug']) {
    assert.ok(guide.includes('href="' + repo + '/issues/new?template=' + kind + '.yml"'),kind);
  }
  assert.ok(guide.includes('href="' + repo + '/blob/main/CONTRIBUTING.md"'));
  assert.match(home, /\(mini games from Headliner Tour\)/);
  const party = await (await fetch(url + '/combat?mode=party')).text();
  assert.equal(await (await fetch(url + '/?room=ABCDE')).text(), party);
  assert.equal(await (await fetch(url + '/combat?room=ABCDE')).text(), party);
  assert.equal(duel,combat);
  assert.match(combat,/id="strip"/);
  const oldLink = await fetch(url + '/combat2?room=ABCDE&fighter=joe-rogan',{redirect:'manual'});
  assert.equal(oldLink.status,307);
  assert.equal(oldLink.headers.get('location'),'/combat?fighter=joe-rogan&duel=ABCDE');
  assert.equal(await (await fetch(url + '/arcade/?room=ABCDE')).text(), home);
  for (const host of ['games.storywarz.win','www.backstage.games']) {
    const [response] = await once(get(url + '/?room=ABCDE',{headers:{host}}),'response');
    response.resume();
    assert.equal(response.statusCode,307);
    assert.equal(response.headers.location,'https://backstage.games/?room=ABCDE');
  }
});

test('one release serves matching account, magic link and game modules even with older assets cached', async t => {
  const revision = 'a'.repeat(40);
  const {url} = await setup(t,{revision});
  const prefix = '/build/' + revision + '/';
  for (const path of ['/', '/arcade/?game=kart', '/combat', '/?room=ABCDE', '/magic.html']) {
    const html = await (await fetch(url + path)).text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:css|js|webp))"/g)].map(m => m[1]);
    assert.ok(assets.includes(prefix + (path === '/magic.html' ? 'magic.js' : 'accounts.js')));
    for (const asset of assets) {
      assert.ok(asset.startsWith(prefix),asset);
      const response = await fetch(url + asset, {method:'HEAD'});
      assert.equal(response.status,200,asset);
      assert.match(response.headers.get('cache-control'), /immutable/);
    }
  }
  const catalog = new URL('./catalog.js', url + prefix + 'arcade/app.js');
  assert.match(await (await fetch(catalog)).text(), /kart\/index.js/);
  for (const file of ['index.html','roster.json','../server.mjs','%2e%2e%2fapp.js']) {
    assert.equal((await fetch(url + prefix + file)).status,404);
  }
});

test('only the signed-in primary winner ranks, even when a guest copies their name', async t => {
  const wins = [];
  const accounts = {
    async session(req) { return req.headers.cookie === 'test=valid' ? {id:'account-A', name:'Champion'} : null; },
    async record(win) { wins.push(win); }
  };
  const {connect, rooms} = await setup(t, {accounts, introSeconds:.15, breakSeconds:.1});
  const host = await connect('test=valid'), guest = await connect();
  host.send({...create, mode:'ffa', slots:2, name:'Spoof', userId:'fake'});
  const {code} = await host.wait('welcome');
  guest.send({type:'join',code,name:'Champion',userId:'fake'});
  await guest.wait('welcome');
  for (const winnerIndex of [1,0]) {
    host.send({type:'start'});
    const intro = await host.wait('state', s=>s.phase==='fight');
    assert.equal(intro.players[0].name,'Champion');
    assert.ok(intro.intro>0 && !JSON.stringify(intro).includes('account-A'));
    await host.wait('state',s=>s.intro===0);
    const room = rooms.get(code);
    assert.equal(intro.bestOf,3);
    assert.equal(intro.round,1);
    assert.ok(intro.players.every(p=>!p.wins));
    const matchId = room.matchId;
    room.players[1-winnerIndex].hp=0;
    const round = await host.wait('state', s=>s.phase==='between');
    assert.equal(round.players[winnerIndex].wins,1);
    assert.equal(wins.length,0);
    await host.wait('state',s=>s.round===2 && s.intro===0);
    assert.equal(room.matchId,matchId);
    room.players[1-winnerIndex].hp=0;
    await host.wait('state', s=>s.phase==='over');
    assert.equal(wins.length, 1-winnerIndex);
  }
  assert.deepEqual(wins, [{id:rooms.get(code).matchId,userId:'account-A',fighter:'dash'}]);
});

test('only the host can customize CPU seats, only in the lobby, and settings persist', async t => {
  const { connect, rooms } = await setup(t);
  const host = await connect(), guest = await connect();
  host.send({...create,bestOf:1});
  const {code, players} = await host.wait('state');
  const id = players[2].id;
  const edit = {type: 'bot', id, fighter: 'blast', difficulty: 'hard'};
  guest.send({type:'join', code, fighter:'stun'});
  const joined = await guest.wait('state');
  guest.send(edit);
  assert.match((await guest.wait('error')).message, /host/);
  for (const invalid of [{difficulty:'bogus'}, {fighter:'unknown'}, {id:players[1].id}, {id:joined.players[1].id}]) {
    host.send({...edit, ...invalid});
    await host.wait('error');
  }
  host.send(edit);
  host.send({type:'bot', id:players[3].id, difficulty:'easy'});
  const updated = await guest.wait('state', s => s.players[3].difficulty === 'easy');
  assert.equal(updated.players[2].fighter, 'blast');
  assert.equal(updated.players[2].difficulty, 'hard');
  assert.equal(updated.players[1].fighter, 'stun');
  host.send({type:'start'});
  await host.wait('state', s => s.phase === 'fight');
  host.send({...edit, difficulty:'easy'});
  await host.wait('error');
  rooms.get(code).tick = 5399;
  await host.wait('state', s => s.phase === 'over');
  host.send({type:'start'});
  const rematch = await host.wait('state', s => s.phase === 'fight');
  assert.equal(rematch.players[2].fighter, 'blast');
  assert.equal(rematch.players[2].difficulty, 'hard');
  assert.equal(rematch.players[3].difficulty, 'easy');
});

test('four independent clients share one simulation, with private tokens and host controls', async t => {
  const { connect, rooms } = await setup(t, {breakSeconds:.35});
  const [host, b, c, d, extra] = await Promise.all(Array.from({ length: 5 }, connect));
  host.send({ ...create, stage: 'stand' });
  const welcome = await host.wait('welcome');
  const { code } = welcome;
  const initial = await host.wait('state');
  assert.equal(initial.stage, 'stand');
  assert.equal(initial.host, welcome.id);
  assert.equal(initial.players.filter(p => p.bot).length, 3);
  assert.ok(!JSON.stringify(initial).includes(welcome.token));
  host.send({ type: 'stage', stage: 'store' });
  await host.wait('state', s => s.stage === 'store');
  for (const [i, client] of [b, c, d].entries()) {
    client.send({ type: 'join', code: code.toLowerCase(), fighter: 'stun', name: 'Guest ' + i });
    await client.wait('welcome');
  }
  const full = await host.wait('state', s => s.players.every(p => !p.bot));
  assert.equal(new Set(full.players.map(p => p.id)).size, 4);
  extra.send({ type: 'join', code });
  assert.match((await extra.wait('error')).message, /full/);
  b.send({ type: 'start' });
  assert.match((await b.wait('error')).message, /host/);
  host.send({ type: 'start' });
  for (const client of [host, b, c, d]) await client.wait('state', s => s.phase === 'fight');
  b.send({ type: 'input', id: welcome.id, right: true });
  await b.wait('error');
  host.send({ type: 'input', jump: true, right: true, hp: 0, team: 1 });
  for (const client of [host, b, c, d]) {
    const state = await client.wait('state', s => s.players[0].y < 600);
    assert.equal(state.players[0].hp, MAX_HP);
    assert.equal(state.players[0].team, 0);
  }
  const room = rooms.get(code);
  for (const p of room.players) if (p.team === 1) p.hp = 0;
  for (const client of [host,b,c,d]) {
    const state = await client.wait('state',s=>s.phase==='between');
    assert.ok(state.players.every(p=>p.wins===1-p.team));
  }
  host.send({type:'start'});
  await host.wait('error');
  await host.wait('state',s=>s.phase==='fight' && s.round===2);
  for (const p of room.players) if (p.team === 1) p.hp = 0;
  const end = await d.wait('state', s => s.phase === 'over');
  assert.equal(end.winner, 'Team 1');
  host.send({ type: 'start' });
  const next = await d.wait('state', s => s.phase === 'fight');
  assert.ok(next.players.every(p => p.hp === MAX_HP));
  assert.ok(next.players.every(p => !p.wins));
  for (const p of room.players) if (p.team === 0) p.hp = 0;
  await d.wait('state',s=>s.phase==='fight' && s.round===2);
  for (const p of room.players) if (p.team === 0) p.hp = 0;
  await d.wait('state', s => s.phase === 'over');
  host.send({ type: 'lobby' });
  await d.wait('state', s => s.phase === 'lobby');
});

test('match format is validated, host-controlled and locked during play', async t => {
  const {connect} = await setup(t);
  const host = await connect(), guest = await connect();
  for (const bestOf of [0,2,9,null,'3']) {
    host.send({...create,bestOf});
    assert.match((await host.wait('error')).message,/length/);
  }
  host.send({...create,bestOf:5});
  const {code} = await host.wait('state',s=>s.bestOf===5);
  guest.send({type:'join',code});
  await guest.wait('welcome');
  const edit={type:'format',bestOf:7};
  guest.send(edit);
  assert.match((await guest.wait('error')).message,/host/);
  host.send({...edit,bestOf:4});
  await host.wait('error');
  host.send(edit);
  await guest.wait('state',s=>s.bestOf===7);
  host.send({type:'start'});
  await host.wait('state',s=>s.phase==='fight' && s.bestOf===7);
  host.send({...edit,bestOf:1});
  await host.wait('error');
});

test('same-device seats have scoped controls, can be removed, and leave together', async t => {
  const { connect, rooms } = await setup(t);
  const a = await connect(), b = await connect();
  a.send(create);
  const { code, id } = await a.wait('welcome');
  a.send({ type: 'local', name: 'Pad two', fighter: 'drain' });
  const state = await a.wait('state', s => s.players[1].owner === id);
  const local = state.players[1];
  assert.notEqual(local.id, id);
  b.send({ type: 'join', code });
  const guest = await b.wait('welcome');
  b.send({ type: 'pick', id: local.id, fighter: 'blast' });
  await b.wait('error');
  a.send({ type: 'pick', id: local.id, team: 0, fighter: 'blast' });
  await b.wait('state', s => s.players[1].fighter === 'blast' && s.players[1].team === 0);
  a.send({ type: 'removeLocal', id: local.id });
  await b.wait('state', s => s.players[1].bot);
  a.send({ type: 'local', fighter: 'dash' });
  await b.wait('state', s => s.players[1].owner === id);
  a.send({ type: 'leave' });
  const after = await b.wait('state', s => s.host === guest.id);
  assert.equal(after.players.filter(p => p.bot).length, 3);
  b.send({ type: 'leave' });
  b.send({ type: 'join', code });
  await b.wait('error');
  assert.equal(rooms.size, 0);
});

test('disconnect hands off host, authenticates resume and expires unclaimed seats', async t => {
  const { connect } = await setup(t, { reconnectMs: 250 });
  const a = await connect(), b = await connect(), c = await connect();
  a.send({ ...create, slots: 2 });
  const { id, code, token } = await a.wait('welcome');
  b.send({ type: 'join', code });
  const guest = await b.wait('welcome');
  a.socket.terminate();
  await b.wait('state', s => s.host === guest.id && !s.players[0].connected);
  c.send({ type: 'resume', code, token: 'wrong' });
  await c.wait('error');
  c.send({ type: 'resume', code, token });
  assert.equal((await c.wait('welcome')).id, id);
  await b.wait('state', s => s.players[0].connected);
  c.socket.terminate();
  await b.wait('state', s => s.players[0].bot);
  const late = await connect();
  late.send({ type: 'resume', code, token });
  await late.wait('error');
});

test('input validation, restricted file serving, and malformed messages', async t => {
  const { connect, url } = await setup(t);
  const a = await connect();
  for (const message of [null, { ...create, slots: 5 }, { ...create, fighter: 'bogus' }, { ...create, mode: 'bad' }]) {
    a.send(message);
    await a.wait('error');
  }
  a.socket.send('[');
  await a.wait('error');
  a.send({ ...create, stage: 'unlisted' });
  assert.equal((await a.wait('state')).stage, 'cellar');
  for (const path of ['/server.mjs', '/package.json', '/node_modules/ws/package.json',
    '/assets/references/first.json','/assets/references/joe-derosa.png',
    '/assets/references/%2e%2e%2f%2e%2e%2fpackage.json', '/%5c..%5cpackage.json', '/%zz']) {
    assert.equal((await fetch(url + path)).status, 404, path);
  }
  assert.equal((await fetch(url + '/', { method: 'POST' })).status, 405);
});
