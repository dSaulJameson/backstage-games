import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog} from '../public/arcade/catalog.js'
import {CPU,Session,supports} from '../public/arcade/session.js'
import {createArcade} from '../arcade.mjs'
import {here,laps} from '../public/arcade/kart/courses.js'

const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
const kart=catalog.get('kart')
function race(n,course='sunset',offset=0){
  const seats=Array.from({length:n},(_,i)=>({character:roster[(offset+i)%roster.length].id,skill:.62,isBot:true}))
  const run=new Session(catalog,roster,{id:'kart',seats,course,seed:123})
  run.intro=0
  return run
}

test('Punchline Circuit offers the full roster in time trials and four-player races on both tracks',()=>{
  for(const n of [1,2,3,4])assert(supports(kart,n))
  assert(!kart.mini)
  assert.notEqual(kart.courses.sunset.size,kart.courses.neon.size)
  for(const [index,f] of roster.entries()){
    const run=race(1,'neon',index)
    run.advance([0])
    assert.equal(run.state.players[0].character,f.id)
  }
  for(const course of Object.keys(kart.courses))for(const n of [1,4]){
    const run=race(n,course)
    const masks=run.seats.map(()=>CPU)
    const seen=new Set()
    while(!run.done)for(const e of run.advance(masks))seen.add(e.type)
    const {players,track,ranking}=run.state
    assert(seen.has('pickup')&&seen.has('boost')&&seen.has('finish'))
    assert(players.every(p=>p.finished&&p.z>=track.size*laps))
    assert.deepEqual(ranking.map(r=>players[r.index].finished),players.map(p=>p.finished).sort((a,b)=>a-b))
    assert.deepEqual(ranking.map(r=>r.place),players.map((_,i)=>i+1))
  }
})

test('A charged turn boosts on release, tickets grant items and a shield blocks a heckle',()=>{
  const run=race(2)
  const {track,players:[p,q]}=run.state
  p.z=track.path.findIndex(pt=>pt.bend>.012)
  p.x=-3;p.speed=34
  for(let i=0;i<25;i++){
    assert(here(track,p.z).bend>.003)
    run.advance([2|16,0])
  }
  assert(p.drift>=22)
  run.advance([0,0])
  assert(p.boost>0&&!p.drift)
  p.z=47.9;p.x=0;p.vx=0
  run.advance([0,0])
  assert(p.item)
  p.item='VIP';q.item='Heckle'
  run.advance([32,32])
  assert(!p.item&&!q.item&&!p.shield&&!p.crash)
  assert.equal(p.notice,'BLOCKED!')
  run.advance([0,0])
  q.item='Heckle'
  run.advance([0,32])
  assert(p.crash>0)
})

test('The host picks the course in the room and all devices simulate the same race',()=>{
  const arcade=createArcade(roster,()=> 'RACES',(ws,m)=>{ws.msg=m})
  const sockets=Array.from({length:4},()=>({bufferedAmount:0}))
  const [host,other]=sockets
  const join={type:'join',character:roster[0].id,code:'RACES'}
  arcade.handle(host,{...join,type:'create',id:'kart',course:'neon',count:4})
  for(const ws of sockets.slice(1))arcade.handle(ws,join)
  assert.equal(other.msg.course,'neon')
  arcade.handle(other,{type:'course',course:'sunset'})
  assert.equal(other.msg.type,'error')
  arcade.handle(host,{type:'course',course:'constructor'})
  assert.equal(host.msg.type,'error')
  arcade.handle(host,{type:'course',course:'sunset'})
  assert(sockets.every(ws=>ws.msg.course==='sunset'))
  arcade.handle(host,{type:'start'})
  const copy=new Session(catalog,roster,other.msg.config)
  arcade.handle(host,{type:'course',course:'neon'})
  assert.equal(host.msg.type,'error')
  arcade.leave(sockets[2])
  arcade.handle(other,{type:'input',value:17})
  for(let i=0;i<500;i++){
    arcade.tick()
    assert.deepEqual(other.msg,[0,17,CPU,0])
    copy.advance(other.msg)
  }
  assert.equal(copy.state.track.name,'Sunset Strip')
  assert.deepEqual(copy.state.players,host.arcadeRoom.session.state.players)
})

test('Following a moving rival grants a slipstream pass, not on braking or outside the wake',()=>{
  const run=race(2)
  const [p,q]=run.state.players
  Object.assign(p,{x:0,z:0,speed:36})
  Object.assign(q,{x:0,z:9,speed:36})
  for(let i=0;i<20;i++)run.advance([0,0])
  assert.equal(p.draft,20)
  assert.equal(q.draft,0)
  run.advance([8,0])
  assert.equal(p.draft,0)
  p.x=4
  run.advance([0,0])
  assert.equal(p.draft,0)
  p.x=q.x
  for(let i=0;i<41;i++)run.advance([0,0])
  assert.equal(p.draft,41)
  assert.equal(p.boost,0)
  const events=run.advance([0,0])
  assert(events.some(e=>e.type==='boost'&&e.index===0))
  assert.equal(p.notice,'SLIPSTREAM!')
  assert.equal(p.draft,0)
  assert(p.boost>0)
  assert.equal(q.boost,0)
})

test('A longer controlled drift earns a second tier and braking abandons the charge',()=>{
  const run=race(1,'neon')
  const {track,players:[p]}=run.state
  const start=track.path.findIndex((pt,i)=>pt.bend>.012&&track.path.slice(i,i+34).every(q=>q.bend>.006))
  assert(start>=0)
  Object.assign(p,{x:-4.8,z:start,speed:34})
  for(let i=0;i<46;i++)run.advance([2|16])
  assert.equal(p.drift,46)
  run.advance([0])
  assert.equal(p.notice,'SUPER DRIFT')
  assert.equal(p.boost,105)
  Object.assign(p,{drift:47,boost:0})
  run.advance([8])
  assert.equal(p.drift,0)
  assert.equal(p.boost,0)
})

test('Lap splits use the finish interpolation and stop when a driver is done',()=>{
  const run=race(2)
  const {track,players:[p]}=run.state
  Object.assign(p,{speed:38,x:0,lap:1})
  let crossed=0
  for(let i=1;i<=laps;i++){
    run.state.tick+=i*1000
    p.z=track.size*i-.2
    run.advance([0,0])
    assert(p.lapStart<run.state.tick&&p.lapStart>run.state.tick-1)
    assert.equal(p.lapStart-crossed,p.split)
    if(i===1)assert.equal(p.split,p.best)
    else assert(p.best<p.split)
    crossed=p.lapStart
  }
  run.advance([0,0])
  assert.equal(p.lapStart,p.finished)
})
