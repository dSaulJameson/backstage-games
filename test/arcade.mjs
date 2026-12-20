import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog} from '../public/arcade/catalog.js'
import {CPU,Session,supports} from '../public/arcade/session.js'
import {FinishReplay} from '../public/arcade/ring/replay.js'
import {foot,strideLength} from '../public/arcade/ring/footwork.js'
import {createArcade} from '../arcade.mjs'
import {aimDirection} from '../public/arcade/minis/game.js'

const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
function make(id,count,offset=0,seed=62){
  const seats=Array.from({length:count},(_,i)=>({character:roster[(i+offset)%roster.length].id,skill:.62,isBot:true}))
  return new Session(catalog,roster,{id,seats,seed})
}
test('Snowball Fight keeps taps responsive, repeats held throws, and ignores shielded targets',()=>{
  const seats=roster.slice(0,2).map(f=>({character:f.id,isBot:false,skill:.5}))
  const run=new Session(catalog,roster,{id:'snowball',seats,seed:19})
  run.intro=0
  const round=run.state.round
  const [a,b]=round.players
  Object.assign(a,{x:460,y:360,fx:1,fy:0})
  Object.assign(b,{x:740,y:395,invuln:1})
  assert.deepEqual(aimDirection(round,a),[1,0,null])
  b.invuln=0
  assert.ok(aimDirection(round,a)[1]>0)
  for(let i=0;i<60;i++)run.advance([16,0])
  assert.equal(a.stats.thrown,3)
  run.advance([0,0])
  run.advance([16,0])
  assert.equal(a.stats.thrown,4)
})
test('Every arcade simulation finishes and ranks every seat. Tours return from five real minigames.',()=>{
  for(const [id,game] of catalog){
    assert(supports(game,game.maxPlayers),id)
    const run=make(id,game.maxPlayers)
    const inputs=run.seats.map(()=>CPU)
    let breaks=0
    for(let tick=0;tick<60*2000&&!run.done;tick++){
      const last=run.game
      run.advance(inputs)
      if(run.game!==last&&run.tour)breaks++
    }
    assert(run.done,id)
    if(id==='tour')assert.equal(breaks,5)
    const rows=run.state.ranking
    assert.equal(rows.length,run.seats.length,id)
    assert.equal(new Set(rows.map(r=>r.index)).size,rows.length,id)
    assert(rows.every(r=>r.place>=1&&r.place<=rows.length),id)
  }
})
test('Heckler Havoc accepts solo through four players and uses each original special',()=>{
  const game=catalog.get('hecklers')
  for(const n of [1,2,3,4])assert(supports(game,n))
  for(const n of [0,5])assert(!supports(game,n))
  for(const [i,f] of roster.entries()){
    const run=make('hecklers',1,i)
    run.intro=0
    const events=run.advance([64])
    const p=run.state.players[0]
    assert.equal(p.comic.move.name,f.move.name)
    assert.equal(events.find(e=>e.type==='special').comic,f.id)
    assert(p.energy<26)
    for(let t=0;t<10;t++)run.advance([0])
    assert.equal(p.action,'special')
    if(f.move.kind!=='drain')assert(run.state.effects.some(e=>e.kind===f.move.kind),f.name)
  }
})
test('Heckler Havoc roundhouse only hits grounded enemies in the short forward arc',()=>{
  const run=make('hecklers',1,roster.findIndex(f=>f.id==='joe-rogan'))
  run.intro=0
  const [p]=run.state.players
  const base=run.state.enemies[0]
  const targets=[{dx:83},{dx:112},{dx:-96},{dx:91,z:90},{dx:93,dy:60}]
  run.state.enemies=targets.map(({dx,dy=0,z=0})=>({
    ...base,x:p.x+dx,y:p.y+dy,z,lock:60,hp:100,max:100
  }))
  run.advance([64])
  for(let t=0;t<10;t++)run.advance([0])
  assert.deepEqual(run.state.enemies.map(q=>q.hp),[58,100,100,100,100])
  assert.ok(run.state.enemies[0].vz>0)
  assert.ok(run.state.effects.some(e=>e.strike==='roundhouse'&&e.y===p.y-24))
})

test('Co-op supports reviving, no friendly fire, and losing without a surviving player',()=>{
  const run=make('hecklers',2)
  run.intro=0
  const [p,q]=run.state.players
  q.x=p.x+40;q.y=p.y
  for(let i=0;i<9;i++)run.advance([16,0])
  assert.equal(q.hp,q.max)
  q.hp=0
  for(let t=0;t<80;t++)run.advance([0,0])
  assert(q.hp>0)
  p.hp=q.hp=0
  run.advance([0,0])
  assert(run.done&&!run.state.win)
})
test('A full solo run visits each venue, beats the boss and scrolls forward',()=>{
  const run=make('hecklers',1)
  const stops=new Set()
  let boss=false,x=0
  while(!run.done){
    run.advance([CPU])
    const s=run.state
    assert(s.camera>=x)
    x=s.camera
    stops.add(s.stop)
    if(s.enemies.some(e=>e.type==='booker'))boss=true
  }
  assert.equal(stops.size,5)
  assert(boss&&run.state.win)
})
test('A teammate can extend a hit streak for double points, then the window expires',()=>{
  const run=make('hecklers',2)
  run.intro=0
  const s=run.state,[a,b]=s.players
  const target=p=>({...s.enemies[0],x:p.x+75,y:p.y,lock:240,hp:99,max:99})
  s.enemies=[target(a),target(a),target(a),target(a),target(b)]
  run.advance([16,0])
  for(let t=0;t<6;t++)run.advance([0,0])
  assert.equal(s.streak,4)
  assert.equal(a.points,220)
  run.advance([0,16])
  for(let t=0;t<6;t++)run.advance([0,0])
  assert.equal(s.multiplier,2)
  assert.equal(b.points,110)
  for(let t=0;t<120;t++)run.advance([0,0])
  assert.equal(s.streak,0)
  assert.equal(s.multiplier,1)
  assert.equal(s.best,5)
})
test('Wrestlers separate along either axis, grapple at guard distance and release after a reversal',()=>{
  const run=make('wrestling',4)
  run.intro=0
  const [a,b,c,d]=run.state.players
  Object.assign(a,{x:-445,z:0})
  Object.assign(b,{x:-405,z:0})
  Object.assign(c,{x:360,z:115})
  Object.assign(d,{x:360,z:155})
  run.advance([0,0,0,0])
  assert.equal(a.x,-445)
  assert.ok(b.x-a.x>=153)
  assert.equal(d.z,155)
  assert.ok(d.z-c.z>=113)
  run.advance([32,0,0,0])
  assert.deepEqual([a.action,b.action],['clutch','grabbed'])
  assert.equal(b.x-a.x,116)
  for(let i=0;i<4;i++)run.advance([0,0,0,0])
  run.advance([0,64,0,0])
  assert.deepEqual([a.action,b.action],['stun','ready'])
  assert.ok(b.x-a.x>=153)
})
test('A blocked rope run turns back and still connects with an opponent on the return',()=>{
  const run=make('wrestling',3)
  run.intro=0
  const [a,b,c]=run.state.players
  Object.assign(a,{x:291,z:0})
  Object.assign(b,{x:445,z:0})
  Object.assign(c,{x:-200,z:0})
  run.advance([64,0,0])
  for(let i=0;i<85;i++)run.advance([0,0,0])
  assert.equal(a.action,'ready')
  assert.equal(c.hp,88)
  assert.equal(c.action,'down')
})
test('A third wrestler stays clear of both bodies but can still break up a pin',()=>{
  const run=make('wrestling',3)
  run.intro=0
  const [p,q,r]=run.state.players
  Object.assign(p,{x:-154,z:0})
  Object.assign(q,{x:0,z:0,action:'down',elapsed:1,downFor:3})
  Object.assign(r,{x:154,z:0})
  run.advance([32,0,0])
  for(let i=0;i<6;i++){
    run.advance([0,0,1])
    assert.equal(p.action,'pin')
    assert.equal(q.action,'pinned')
    assert.equal(q.x-p.x,22)
    assert.ok(r.x-q.x>153)
  }
  run.advance([0,0,16])
  for(let i=0;i<7;i++)run.advance([0,0,0])
  assert.equal(p.action,'stun')
  assert.equal(q.action,'down')
  assert.ok(run.state.effects.some(e=>e.word==='SAVE!'))
})
test('Four CPU wrestlers can slam and pin without unlinked bodies piling up',()=>{
  const seen=new Set()
  for(const seed of [153,154,155,156]){
    const run=make('wrestling',4,0,seed)
    run.intro=0
    for(let i=0;i<=6000&&!run.done;i++){
      run.advance([CPU,CPU,CPU,CPU])
      const {players}=run.state
      for(const p of players){
        seen.add(p.action)
        assert.ok(Math.abs(p.x)<=445.001&&Math.abs(p.z)<=155.001)
        if(p.other!==null)assert.equal(players[p.other].other,p.index)
        if(p.action==='ropes'||p.action==='rush')assert.ok(p.elapsed<1.5)
        for(const q of players)if(p.index<q.index&&q.index!==p.other){
          assert.ok(Math.hypot(q.x-p.x,(q.z-p.z)*1.35)>150)
        }
      }
    }
    assert.ok(run.done)
  }
  for(const action of ['strike','toss','pin','pinned','rush'])assert.ok(seen.has(action),action)
})
test('A timed kickout tap grants a double escape and hype only once per count',()=>{
  const run=make('wrestling',2)
  run.intro=0
  const [a,b]=run.state.players
  Object.assign(a,{x:-50,z:0})
  Object.assign(b,{x:0,z:0,action:'down',elapsed:1,downFor:3,hp:70})
  run.advance([32,0])
  assert.equal(a.action,'pin')
  assert.equal(b.needed,6)
  run.advance([0,16])
  assert.equal(b.taps,1)
  for(let t=0;t<33;t++)run.advance([0,0])
  run.advance([0,16])
  assert.equal(b.taps,3)
  assert.equal(b.hype,8)
  for(let t=0;t<5;t++)run.advance([0,0])
  run.advance([0,16])
  assert.equal(b.taps,4)
  assert.equal(b.hype,8)
  for(let t=0;t<38;t++)run.advance([0,0])
  run.advance([0,16])
  assert.equal(b.action,'stand')
  assert.equal(b.hype,16)
})
test('The server controls the room, seats and finish, including CPU replacement',()=>{
  const arcade=createArcade(roster,()=> 'TESTS',(ws,m)=>{ws.msg=m})
  const sockets=Array.from({length:5},()=>({bufferedAmount:0}))
  const [host,friend,,,extra]=sockets
  const request={character:roster[0].id,type:'join',code:'TESTS'}
  arcade.handle(host,{...request,type:'create',id:'hecklers',count:4})
  for(const ws of sockets.slice(1))arcade.handle(ws,request)
  assert.equal(extra.msg.type,'error')
  assert.equal(new Set(host.msg.seats.map(p=>p.character)).size,4)
  arcade.handle(friend,{type:'start'})
  assert.equal(friend.msg.type,'error')
  arcade.handle(host,{type:'start'})
  assert.equal(friend.msg.type,'start')
  const copy=new Session(catalog,roster,friend.msg.config)
  arcade.leave(host)
  assert.equal(friend.msg.host,1)
  arcade.handle(friend,{type:'input',value:CPU})
  for(let i=0;i<200;i++){
    arcade.tick()
    assert.deepEqual(friend.msg,[CPU,0,0,0])
    copy.advance(friend.msg)
  }
  assert.equal(copy.state.tick,friend.arcadeRoom.session.state.tick)
  assert.deepEqual(copy.state.players,friend.arcadeRoom.session.state.players)
  arcade.handle(friend,{type:'reset'})
  assert.equal(friend.msg.type,'lobby')
  for(const ws of sockets.slice(1,4))arcade.leave(ws)
  assert.equal(arcade.rooms.size,0)
})

test('A queued rope dive hits an opponent in its lane or leaves a pin window on a miss',()=>{
  for(const dodge of [false,true]){
    const run=make('wrestling',2)
    run.intro=0
    const [a,b]=run.state.players
    Object.assign(a,{x:-290,z:-100})
    Object.assign(b,{x:95,z:dodge?146:-100})
    run.advance([64,0])
    run.advance([16,0])
    const states=new Set()
    for(let i=0;i<59;i++){
      run.advance([0,0])
      states.add(a.action)
    }
    assert.ok(states.has('dive'))
    assert.equal(b.hp,dodge?100:82)
    assert.equal((dodge?a:b).action,'down')
    assert.ok(run.state.effects.some(e=>e.word===(dodge?'MISSED!':'FLYING ELBOW!')))
  }
})

test('Ring footwork follows actual mat distance and stops against the ropes',()=>{
  const run=make('wrestling',2)
  run.intro=0
  const p=run.state.players[0]
  const start=p.x
  const sole=()=>p.x*.0096+foot(p,0).offset
  const planted=sole()
  for(let i=0;i<10;i++){
    run.advance([2,0])
    assert.ok(foot(p,0).planted)
    assert.ok(Math.abs(sole()-planted)<1e-8)
  }
  assert.ok(Math.abs(p.stride*strideLength(p)-(p.x-start)*.0096)<1e-8)
  for(let i=0;i<70;i++)run.advance([1,0])
  assert.equal(p.x,-445)
  const stopped=p.stride
  for(let i=0;i<25;i++)run.advance([1,0])
  assert.equal(p.stride,stopped)
  assert.ok(p.drive<.001)
})

test('The ring draws between confirmed ticks and recovers from a paused tab',()=>{
  const run=make('wrestling',2),replay=new FinishReplay()
  run.intro=0
  function ticks(n){
    for(let i=0;i<n;i++)replay.record(run.state,run.advance([2,0]))
  }
  ticks(10)
  const position=()=>run.state.players[0].x
  const serverX=position()
  const view=replay.live(0)
  assert.equal(view.replay,false)
  assert.ok(Math.abs(view.players[0].x-(serverX-4.8*1.5))<1e-6)
  let x=view.players[0].x
  for(let i=1;i<=48;i++){
    if(i%4===0)ticks(2)
    const next=replay.live(i*1000/120)
    assert.equal(next,view)
    assert.ok(next.players[0].x>x&&next.players[0].x<=position())
    assert.ok(next.players[0].x-x<3)
    x=next.players[0].x
  }
  const end=position()
  for(let i=0;i<10;i++)replay.live(410+i*20)
  assert.equal(view.players[0].x,end)
  ticks(20)
  replay.live(7100)
  assert.ok(Math.abs(view.players[0].x-(position()-7.2))<1e-6)
  view.players[0].x=0
  assert.equal(replay.at(replay.tape.length-1).players[0].x,position())
})

test('Slow-motion replay samples fractional ticks without double playing events',()=>{
  const replay=new FinishReplay(),run=make('wrestling',2)
  run.intro=0
  run.state.players[0].action='dive'
  for(let i=0;i<3;i++){
    run.advance([0,0])
    replay.record(run.state,[{tick:i}])
  }
  replay.start()
  const heard=[]
  const play=()=>replay.advance(1/60,events=>heard.push(events[0].tick),false).players[0].x
  const x=play()
  assert.ok(Math.abs(play()-x-.43*735/60)<1e-8)
  play();play()
  assert.deepEqual(heard,[0,1])
})

test('Wrestling replays wrap at six seconds, seek silently and never mutate the live match',()=>{
  const replay=new FinishReplay(),run=make('wrestling',2)
  run.intro=0
  for(let i=1;i<=450;i++){
    run.advance([0,0])
    replay.record(run.state,[{tick:i}])
  }
  assert.equal(replay.tape.length,360)
  replay.start()
  const heard=[]
  const play=()=>replay.advance(1/60,events=>heard.push(...events.map(e=>e.tick)),false)
  assert.equal(play().tick,91)
  assert.equal(play().tick,92)
  assert.deepEqual(heard,[91,92])
  const final=run.state.players[0].hp
  replay.seek(359)
  assert.equal(play().tick,450)
  play().players[0].hp=0
  assert.equal(run.state.players[0].hp,final)
  replay.seek(6)
  assert.equal(play().tick,97)
  assert.deepEqual(heard,[91,92])
  replay.paused=false
  for(let i=0;i<360&&replay.playing;i++)play()
  assert.equal(replay.playing,false)
  assert.equal(heard.at(-1),450)
  replay.start()
  assert.equal(play().tick,91)
})

test('Zac headlines the open corner and performs his Midnight Suplex without duplicate bookings',()=>{
  for(const lead of ['zac-amico','luis-j-gomez']){
    const arcade=createArcade(roster,()=> 'NIGHT',(ws,m)=>{ws.msg=m})
    const host={bufferedAmount:0}
    arcade.handle(host,{type:'create',id:'wrestling',count:4,character:lead})
    assert.equal(host.msg.seats[0].character,lead)
    assert.equal(host.msg.seats[0].character,lead)
    assert.equal(host.msg.seats[1].character,lead==='zac-amico'?'luis-j-gomez':'zac-amico')
    assert.equal(new Set(host.msg.seats.map(p=>p.character)).size,4)
    arcade.leave(host)
  }
  for(const hype of [0,100]){
    const run=make('wrestling',2,roster.findIndex(p=>p.id==='zac-amico'))
    run.intro=0
    const [zac,rival]=run.state.players
    Object.assign(zac,{x:-80,hype})
    rival.x=80
    const events=[]
    for(let i=0;i<89;i++)events.push(...run.advance([i===0?32:0,0]))
    assert(events.some(e=>e.word==='Midnight Suplex'))
    assert.equal(zac.throws,1)
    assert.equal(rival.hp,hype?76:86)
  }
})
