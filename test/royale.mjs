import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createArcade} from '../arcade.mjs'
import {catalog} from '../public/arcade/catalog.js'
import {CPU,Session} from '../public/arcade/session.js'
import {arcadeTrack} from '../public/arcade/soundtrack.js'
import {cityMap,clubs,courses,inside,radius,ray,walk} from '../public/arcade/royale/map.js'
import {isLook,lookWord,stickWord} from '../public/arcade/royale/look.js'
import {guns} from '../public/arcade/royale/simulation.js'

const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
function make(course='city',n=4,seed=9621){
  const seats=roster.slice(0,n).map(f=>({character:f.id,skill:.62,isBot:false}))
  const run=new Session(catalog,roster,{id:'royale',course,seats,seed})
  run.intro=0
  return run
}
const shot=angle=>((angle+1)<<8)|16

test('every district has the five clubs and clear spawns, storm centers and pickups',()=>{
  for(const [course,track] of Object.entries(courses)){
    for(let seed=1;seed<=8;seed++){
      const {state:s,seats}=make(course,1+seed%4,seed)
      assert.equal(s.map,cityMap(track.count===24?'metro':track.count===8))
      assert.deepEqual(new Set(s.map.clubs.map(b=>b.club)),new Set(Object.keys(clubs)))
      assert.equal(s.players.length,track.count)
      assert.equal(new Set(s.players.map(p=>p.character)).size,track.count)
      assert.ok(s.loot.length>0)
      for(const p of s.players){
        if(p.index<seats.length)assert.equal(p.character,seats[p.index].character)
        assert.equal(p.team,track.duos?Math.floor(p.index/2):p.index)
      }
      for(const p of [...s.players,...s.loot,{x:s.zone.tx,y:s.zone.ty}]){
        assert.ok(p.x>=radius&&p.y>=radius&&p.x<=s.map.w-radius&&p.y<=s.map.h-radius)
        assert.ok(!s.map.blocks.some(b=>inside(p.x,p.y,b,radius)),course+' obstructed spawn')
      }
    }
  }
})

// Keep a short, empty lane and silence background combat so we can inspect
// individual shots using real Session inputs. Never mutate the cached map.
function lane(course='strip'){
  const run=make(course)
  const s=run.state
  s.map={...s.map,blocks:[]}
  s.loot=[]
  for(const p of s.players){
    p.x=200+p.index*100
    p.y=280
    if(p.index>=4){p.alive=false;p.out=0}
  }
  return run
}

test('swept shots stop at the nearest wall, including on the first frame, and dash slides along cover',()=>{
  const run=lane(),s=run.state,[p,q]=s.players
  const wall={x:228,y:222,w:8,h:130}
  s.map.blocks=[{...wall,x:500},wall]
  assert.equal(ray(s.map,200,280,400,0),28/400)
  assert.equal(ray(s.map,300,280,-100,0),64/100)
  assert.equal(ray(s.map,200,120,400,0),1)
  assert.equal(ray(s.map,220,120,0,200,10),92/200)
  const events=run.advance([shot(0),0,0,0])
  assert.ok(events.some(e=>e.type==='wall'&&e.x===wall.x))
  assert.equal(s.bullets.length,0)
  assert.equal(q.hp,q.maxHp)
  run.advance([2|32,0,0,0])
  assert.equal(p.x,wall.x-radius)
  const before=p.y
  walk(s.map,p,9,8)
  assert.equal(p.x,wall.x-radius)
  assert.equal(p.y,before+8)
})

test('automatic aim ignores obstructed threats and a manual east shot overrides it',()=>{
  const run=lane(),s=run.state,[p,hidden,visible]=s.players
  s.map.blocks=[{x:246,y:237,w:5,h:85}]
  Object.assign(visible,{x:p.x,y:p.y+149})
  run.advance([16,0,0,0])
  assert.equal(p.aim,Math.PI/2)
  for(let i=0;i<guns.pistol.delay;i++)run.advance([0,0,0,0])
  assert.equal(visible.hp,visible.maxHp-guns.pistol.damage)
  const events=run.advance([shot(0),0,0,0])
  assert.equal(p.aim,0)
  assert.ok(events.some(e=>e.type==='wall'))
  assert.equal(hidden.hp,hidden.maxHp)
})

test('duos ignore teammates, hit the first enemy and absorb damage with armor before health',()=>{
  const run=lane('pairs'),[p,partner,far,near]=run.state.players
  near.x=385 // The nearer target is last in the player array.
  far.x=444
  near.shield=11
  run.advance([shot(0),0,0,0])
  for(let i=0;i<10;i++)run.advance([0,0,0,0])
  assert.equal(partner.hp,partner.maxHp)
  assert.equal(far.hp,far.maxHp)
  assert.equal(near.shield,0)
  assert.equal(near.hp,near.maxHp+11-guns.pistol.damage)
  assert.equal(p.damage,guns.pistol.damage)
  p.charge=100
  const events=run.advance([64,0,0,0])
  assert.ok(events.some(e=>e.type==='pulse'))
  assert.deepEqual(events.filter(e=>e.type==='hit').map(e=>e.target),[near.index])
  assert.equal(partner.hp,partner.maxHp)
  assert.equal(far.hp,far.maxHp)
})

test('loot is consumed once, healing is capped, and swapping weapons interrupts reload',()=>{
  const run=lane(),s=run.state,[p]=s.players
  const input=[0,0,0,0]
  const add=type=>s.loot.push({type,x:p.x,y:p.y})
  add('med')
  run.advance(input)
  assert.equal(s.loot.length,1)
  p.hp-=12
  assert.equal(run.advance(input).filter(e=>e.type==='pickup').length,1)
  assert.equal(p.hp,p.maxHp)
  assert.equal(s.loot.length,0)
  add('shield')
  run.advance(input)
  assert.equal(p.shield,50)
  p.ammo=1
  run.advance([shot(128),0,0,0])
  assert.equal(p.load,guns.pistol.load)
  add('scatter')
  run.advance(input)
  assert.equal(p.load,0)
  assert.equal(p.ammo,guns.scatter.mag)
  assert.equal(p.weapon,'scatter')
  for(let i=0;i<guns.pistol.delay;i++)run.advance(input)
  p.ammo=1
  run.advance([shot(128),0,0,0])
  assert.equal(s.bullets.filter(b=>b.gun===guns.scatter).length,5)
  for(let i=0;i<guns.scatter.load;i++)run.advance(input)
  assert.equal(p.ammo,guns.scatter.mag)
})

test('a duo can win with a fallen partner and an unseated bot can win solo',()=>{
  const duo=lane('pairs')
  const [a,b,c,d]=duo.state.players
  a.alive=c.alive=false;a.out=c.out=0
  b.charge=100
  d.hp=20
  duo.advance([0,64,0,0])
  assert.ok(duo.done)
  assert.deepEqual(duo.state.winners,[1,0])
  assert.equal(duo.state.champion,b.character)
  assert.equal(arcadeTrack(duo),'team')
  assert.deepEqual(duo.state.ranking.map(r=>r.place),[1,1,2,2])
  assert.equal(b.kills,1)
  assert.equal(d.killer,b.index)
  assert.equal(duo.state.feed[0].target,d.index)
  const solo=make('strip',1)
  const winner=solo.state.players.at(-1)
  for(const p of solo.state.players)if(p!==winner){p.alive=false;p.out=10-p.index}
  solo.advance([0])
  assert.ok(solo.done)
  assert.equal(arcadeTrack(solo),winner.character)
  assert.deepEqual(solo.state.winners,[winner.index])
  assert.equal(solo.state.ranking.length,1)
  assert.equal(solo.state.ranking[0].overall,2)
})

test('the closing zone bypasses armor and dash, warns once per phase and ends play by the advertised limit',()=>{
  const run=lane(),s=run.state,[p]=s.players
  p.shield=50
  s.tick=s.limit-21
  const events=run.advance([32,0,0,0])
  assert.equal(events.filter(e=>e.type==='zone').length,1)
  assert.ok(p.dash>0&&p.hp<p.maxHp)
  assert.equal(p.shield,50)
  const r=s.zone.r
  for(let i=0;i<20;i++)assert.ok(!run.advance([0,0,0,0]).some(e=>e.type==='zone'))
  assert.ok(s.zone.r<r&&s.zone.r>=0)
  assert.ok(run.done)
  assert.equal(s.tick,s.limit)
})

function room(id,course='city'){
  const server=createArcade(roster,()=> 'ARENA',(client,msg)=>{
    client.msg=structuredClone(msg)
    if(Array.isArray(msg))client.frame=client.msg
  })
  const a={bufferedAmount:0},b={bufferedAmount:0}
  server.handle(a,{type:'create',id,course,count:2,character:roster[0].id})
  server.handle(b,{type:'join',code:'ARENA',character:roster[1].id})
  server.handle(a,{type:'start'})
  const run=a.arcadeRoom.session
  const input=value=>server.handle(a,{type:'input',value})
  return {a,b,server,run,input}
}

test('first person turns independently of the trigger and strafes relative to the camera',()=>{
  const run=lane(),p=run.state.players[0]
  const right=lookWord(Math.PI/2,0)
  run.advance([right|4,0,0,0])
  assert.equal(p.aim,Math.PI/2)
  assert.equal(p.x,200)
  assert.ok(p.y>280)
  run.advance([right|2,0,0,0])
  assert.ok(p.x<200)
  assert.equal(p.ammo,12)
  assert.ok(!isLook(right|CPU)&&!isLook(2**30)&&!isLook(-1))
})

test('mobile thumbstick scales movement independently of yaw and action buttons',()=>{
  for(const speed of [.2,.49,.68,.96]){
    const run=lane(),p=run.state.players[0]
    run.advance([stickWord(0,0,false,0,-speed)|16,0,0,0])
    assert.equal(p.ammo,11)
    assert.equal(p.y,280)
    assert.equal(p.vx,182*(Math.floor(speed*4)+1)/4)
    run.advance([lookWord(0,0),0,0,0])
    assert.equal(p.vx,0)
  }
})

test('aim height decides whether a bullet hits a player or clears low cover',()=>{
  for(const [pitch,hit] of [[0,true],[1,false],[-1,false]]){
    const run=lane(),q=run.state.players[1]
    run.state.map.blocks.push({kind:'crate',x:233,y:260,w:24,h:40})
    for(let i=0;i<7;i++)run.advance([lookWord(0,pitch)|(i?0:16),0,0,0])
    assert.equal(q.hp<q.maxHp,hit)
    assert.equal(ray(run.state.map,200,280,100,0,0,77,-26),.5)
  }
})

test('a tap between ticks keeps the direction at the moment of fire',()=>{
  const {a,server,input}=room('royale')
  const shot=lookWord(1,.2)|16,turned=lookWord(2,-.3)
  input(shot);input(turned);server.tick()
  assert.equal(a.msg[0],shot)
  server.tick()
  assert.equal(a.msg[0],turned)
})

test('server validates the aim field, preserves short taps, and keeps aim out of other games',()=>{
  const {a,b,server,run,input}=room('royale')
  const intro=run.intro
  for(let i=0;i<intro;i++)server.tick()
  for(const mask of [CPU,CPU+1,-1,255,256,257,shot(0)|CPU,shot(256),'272',272.5,null]){
    input(mask)
    server.tick()
    assert.deepEqual(b.msg,[0,0],String(mask))
  }
  for(const angle of [0,64,128,255]){
    input(shot(angle)|2)
    input(2)
    server.tick()
    assert.deepEqual(a.msg,[shot(angle)|2,0])
    assert.equal(run.state.players[0].aim,angle*Math.PI/128)
    server.tick()
    assert.deepEqual(a.msg,[2,0])
  }
  const other=room('wrestling')
  other.input(shot(64))
  other.server.tick()
  assert.deepEqual(other.b.msg,[0,0])
})

test('a remote peer replays accepted inputs and CPU handover through the server result',()=>{
  const {a,b,server,run,input}=room('royale','stripPairs')
  const copy=new Session(catalog,roster,b.msg.config)
  assert.equal(copy.state.track,courses.stripPairs)
  for(let i=0;i<8000&&!run.done;i++){
    if(i===190){
      server.leave(a)
      assert.deepEqual(b.msg,{type:'handover',host:1})
    }else if(i<190)input(i<156?0:shot(i%256)|2)
    if(i%23===0)server.handle(b,{type:'input',value:i%46===0?16:8})
    server.tick()
    assert.deepEqual(b.frame,run.previous)
    const masks=b.frame
    if(i>=190)assert.equal(masks[0],CPU)
    copy.advance(masks)
    b.frame=null
    if(i%200===0){
      const snapshot=s=>s.players.map(({x,y,hp,kills,aim,weapon})=>[x,y,hp,kills,aim,weapon])
      assert.deepEqual(snapshot(copy.state),snapshot(run.state))
    }
  }
  assert.ok(copy.done&&run.done)
  assert.deepEqual(copy.state.winners,run.state.winners)
  assert.equal(copy.state.champion,run.state.champion)
  assert.deepEqual(b.msg,{type:'finish',ranking:copy.state.ranking})
  server.leave(b)
  assert.equal(server.rooms.size,0)
})
