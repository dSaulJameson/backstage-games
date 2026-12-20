import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createArcade} from '../arcade.mjs'
import {catalog} from '../public/arcade/catalog.js'
import {CPU,Session} from '../public/arcade/session.js'
import {arcadeTrack} from '../public/arcade/soundtrack.js'
import {cityMap,clubs,courses,inside,radius,ray,walk} from '../public/arcade/royale/map.js'
import {isLook,lookWord,stickWord,THROW} from '../public/arcade/royale/look.js'
import {firstPersonPad,learn} from '../public/arcade/royale/controller.js'
import {guns,grenadeFuse,grenadeRefill} from '../public/arcade/royale/simulation.js'
import {hud} from '../public/arcade/royale/view.js'
import {reaction,hinge,landingTick} from '../public/arcade/royale/reaction.js'
import {locomotion,lowReady,stepPose} from '../public/arcade/royale/stride.js'

test('Royale plants a shoe against the street and settles when movement is blocked',()=>{
  const p={x:0,y:0,walk:0,vx:150,vy:0,character:'zac-amico',alive:true}
  const start=locomotion(p,10)
  const first=stepPose(start,0,1,0)
  p.x=p.walk=5
  const next=locomotion(p,12,start)
  const plant=stepPose(next,0,1,0)
  assert.ok(first.planted&&plant.planted)
  assert.ok(Math.abs(first.x-(p.x+plant.x))<.001)
  assert.ok(stepPose(next,1,1,0).lift>0)
  assert.equal(locomotion(p,12,next),next)
  const wall=locomotion(p,19,next)
  assert.equal(wall.amount,0)
  assert.equal(wall.phase,next.phase)
  const wheels=locomotion({...p,character:'luis-j-gomez'},12)
  assert.ok(wheels.skate&&wheels.stride>next.stride)
  assert.ok(stepPose(wheels,0,0,1).x<0)
})

test('Royale raises a carried weapon immediately, holds between shots and eases down',()=>{
  const p={vx:175,vy:0,fire:0}
  assert.equal(lowReady(p,1),1)
  p.fire=6
  assert.equal(lowReady(p,10),0)
  p.lastShot=10
  p.fire=0
  assert.equal(lowReady(p,42),0)
  assert.ok(lowReady(p,50)>0&&lowReady(p,50)<1)
  assert.equal(lowReady(p,59),1)
  p.vx=0
  assert.ok(lowReady(p,60)>.8)
})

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

test('a carried pistol fires on the input tick, including after a full reset',()=>{
  const run=lane(),s=run.state,p=s.players[0]
  for(let i=0;i<2;i++){
    assert.ok(lowReady(p,s.tick)>.8)
    const before=p.ammo
    run.advance([shot(0),0,0,0])
    assert.equal(p.ammo,before-1)
    assert.equal(p.lastShot,s.tick)
    assert.equal(lowReady(p,s.tick),0)
    for(let j=0;j<55;j++)run.advance([0,0,0,0])
  }
})

// Record visible words and portraits without requiring a canvas in Node.
function readHud(s,me,focus=me){
  const words=[],heads=[]
  const ctx=new Proxy({globalAlpha:1,fillText:text=>words.push(text)},{
    get:(obj,key)=>obj[key]??(()=>{})
  })
  hud({ctx,roster,head:(_,id)=>heads.push(id),aimOrigin:{x:640,y:360}},s,focus,me)
  return {words,heads}
}

test('a double pulse KO announces both victims only to the credited player, independently of global feed traffic',()=>{
  const run=lane(),s=run.state,[observer,a,b,killer]=s.players
  a.hp=b.hp=25
  killer.charge=100
  const downs=run.advance([0,0,0,64]).filter(e=>e.type==='down')
  assert.deepEqual(downs.map(e=>[e.by,e.index,e.character]),
    [a,b].map(q=>[killer.index,q.index,q.character]))
  assert.equal(killer.kills,2)
  assert.deepEqual(s.feed.map(e=>[e.from,e.to]),[[killer.name,b.name],[killer.name,a.name]])
  s.feed=[]
  const {words,heads}=readHud(s,killer)
  assert.ok(words.includes('YOU ELIMINATED'))
  for(const q of [a,b])assert.ok(words.includes(roster[q.index].name.toUpperCase()))
  assert.ok(heads.includes(a.character))
  assert.ok(!readHud(s,observer).words.includes('YOU ELIMINATED'))
  assert.ok(!readHud(s,a,killer).words.includes('YOU ELIMINATED'))
  s.tick+=150
  assert.ok(!readHud(s,killer).words.includes('YOU ELIMINATED'))
})

test('simultaneous gun KOs keep the victim and shooter paired, including seat zero',()=>{
  const run=lane(),s=run.state,[a,b,c,d]=s.players
  b.hp=c.hp=1
  const events=run.advance([shot(0),0,0,shot(128)])
  for(let i=0;i<6;i++)events.push(...run.advance([0,0,0,0]))
  const downs=events.filter(e=>e.type==='down')
  assert.equal(downs.length,2)
  for(const [killer,victim,other] of [[a,b,c],[d,c,b]]){
    const down=downs.find(e=>e.by===killer.index)
    assert.equal(down.character,victim.character)
    const {heads}=readHud(s,killer)
    assert.ok(heads.includes(victim.character))
    assert.ok(!heads.includes(other.character))
  }
})

test('storm deaths are uncredited even after a player hit',()=>{
  const run=lane(),s=run.state,[p,q]=s.players
  q.hp=guns.pistol.damage+1
  run.advance([shot(0),0,0,0])
  for(let i=0;i<6;i++)run.advance([0,0,0,0])
  assert.equal(q.hp,1)
  s.tick=s.limit-21
  const down=run.advance([0,0,0,0]).find(e=>e.type==='down')
  assert.equal(down.by,-1)
  assert.equal(down.character,q.character)
  assert.equal(q.killer,-1)
  assert.equal(p.kills,0)
  assert.equal(s.feed[0].from,'The storm')
  assert.ok(!readHud(s,p).words.includes('YOU ELIMINATED'))
})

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

test('shot reaction follows the projectile, keeps feet planted and releases at 16 ticks',()=>{
  const run=lane(),[p,q]=run.state.players
  run.advance([shot(0),0,0,0])
  for(let i=0;i<6;i++)run.advance([0,0,0,0])
  const {tick,dx,power}=q.impact
  assert.ok(dx>.99)
  assert.equal(power,guns.pistol.damage)
  p.aim=Math.PI
  const r=reaction(q,tick+2,0,1)
  assert.ok(r.roll>0)
  assert.ok(reaction(q,tick+2,0,-1).roll<0)
  assert.ok(reaction(q,tick+2,1,0).pitch>0)
  const foot={x:12,y:0,z:0}
  assert.deepEqual(hinge(foot,r),{x:12,y:0,z:0})
  assert.equal(reaction(q,tick+16,0,1),null)
  const shielded=reaction({...q,impact:{...q.impact,armor:power}},tick+2,0,1)
  assert.ok(shielded.shield&&shielded.roll<r.roll)
})

test('scatter pellets share an impulse and only a knockout starts the tumble',()=>{
  const run=lane(),[p,q]=run.state.players
  p.weapon='scatter'
  q.x=p.x+78
  run.advance([shot(0),0,0,0])
  const first=q.impact
  for(let i=0;i<6;i++)run.advance([0,0,0,0])
  assert.equal(first.tick,q.impact.tick)
  assert.ok(first.power<q.impact.power)
  assert.equal(q.impact.power,5*guns.scatter.damage)
  assert.equal(q.hp,q.maxHp-q.impact.power)
  const tick=q.impact.tick
  assert.equal(reaction(q,tick+9,0,1).angle,0)
  const victim={...q,alive:false,out:tick}
  const falling=reaction(victim,tick+10,0,1)
  assert.ok(falling.slide>0&&falling.angle<0&&!falling.landed)
  const air=reaction(victim,tick+landingTick-3,0,1)
  assert.ok(air.airborne&&air.lift>0&&!air.landed)
  assert.equal(reaction(victim,tick+landingTick,0,1).landed,true)
  assert.equal(reaction(victim,tick+landingTick+10,0,1).lift,0)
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
  const finalKO=duo.advance([0,64,0,0]).find(e=>e.type==='down')
  assert.ok(duo.done)
  assert.equal(finalKO.by,b.index)
  assert.equal(finalKO.character,d.character)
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

test('controller drift stays neutral and neither stick pulls the triggers',()=>{
  const pad={mapping:'standard',axes:[0,-1,.09,-.1],buttons:Array.from({length:16},()=>({value:0,pressed:false}))}
  const rest=firstPersonPad(pad)
  assert.ok(!rest.rx&&!rest.ry&&!rest.fire&&!rest.pulse)
  pad.axes=[-1,0,1,1]
  const turn=firstPersonPad(pad)
  assert.equal(turn.x,-1)
  assert.ok(turn.rx>0&&turn.ry>0&&!turn.fire&&!turn.pulse)
  pad.buttons[7].value=.55
  assert.ok(firstPersonPad(pad).fire&&!firstPersonPad(pad).pulse)
  pad.buttons[7].value=0
  pad.buttons[6].pressed=true
  assert.ok(firstPersonPad(pad).pulse&&!firstPersonPad(pad).fire)
})

test('generic USB calibration recognizes opposite halves of a shared trigger axis',()=>{
  const rest=[0,0,0,0,0],pad={axes:[...rest],buttons:[]},bindings=[]
  for(const [axis,sign] of [[1,-1],[0,1],[3,1],[4,-1],[2,1],[2,-1]]){
    pad.axes[axis]=sign
    const b=learn(pad,rest,bindings)
    assert.deepEqual(b,{axis,sign,rest:0})
    bindings.push(b)
    assert.equal(learn(pad,rest,bindings),undefined)
    pad.axes[axis]=0
  }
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

test('full speed ramps up equally on foot and skates, and shooting cancels sprint',()=>{
  const run=lane(),[jay,luis]=run.state.players
  for(let i=0;i<36;i++)run.advance([8,8,0,0])
  assert.equal(jay.vy,300)
  assert.equal(luis.vy,jay.vy)
  run.advance([8|16,0,0,0])
  assert.equal(jay.vy,182)
  assert.equal(luis.vy,0)
  run.advance([8,8,0,0])
  assert.equal(luis.vy,225)
})

test('grenades fuse once, reward a direct hit and spare teammates and throwers',()=>{
  const run=lane('pairs'),s=run.state,[p,mate,target,far]=s.players
  mate.x=460
  target.x=520
  target.hp=50
  far.x=850
  const press=THROW+lookWord(0,0)
  const step=()=>run.advance([press,0,0,0])
  assert.equal(step().filter(e=>e.type==='throw').length,1)
  for(let i=1;i<grenadeFuse-1;i++)step()
  assert.equal(target.hp,50)
  assert.equal(s.grenades.length,1)
  assert.equal(p.frags,1)
  const events=step()
  assert.equal(events.filter(e=>e.type==='blast').length,1)
  assert.equal(s.grenades.length,0)
  assert.equal(target.killer,p.index)
  assert.equal(p.kills,1)
  assert.equal(mate.hp,200)
  assert.equal(p.hp,200)
  assert.equal(far.hp,200)
  for(let i=grenadeFuse;i<=grenadeRefill;i++)step()
  assert.equal(p.frags,2)
})

test('a building stops a throw and shields the player behind it, low cover can be cleared',()=>{
  for(const kind of ['shop','barrier']){
    const run=lane(),s=run.state,[p,behind,far,near]=s.players
    s.map.blocks=[{x:349,y:125,w:56,h:300,kind}]
    behind.x=kind==='shop'?431:490
    near.x=303
    far.x=800
    for(let t=0;t<grenadeFuse;t++)run.advance([t?0:THROW+lookWord(0,0),0,0,0])
    assert.equal(p.hp,200)
    assert.equal(behind.hp<200,kind==='barrier')
    assert.equal(near.hp<200,kind==='shop')
  }
})

test('throw tap with analogue movement survives release and never overlaps CPU or board selection',()=>{
  const {a,server,run,input}=room('royale')
  while(run.intro)server.tick()
  const tap=THROW+stickWord(1,.15,false,.2,-.95)
  input(tap);input(lookWord(2,0));server.tick()
  assert.equal(a.frame[0],tap)
  assert.equal(run.state.players[0].frags,1)
  assert.equal(run.state.grenades.filter(g=>g.owner===0).length,1)
  for(const invalid of [THROW+CPU,2**32,THROW+129,-1]){
    input(0);input(invalid);server.tick()
    assert.equal(a.frame[0],0)
  }
  const other=room('wrestling')
  other.input(tap);other.server.tick()
  assert.equal(other.a.frame[0],0)
})

test('a short toss can settle on a crate, and a timed dash evades a blast',()=>{
  const run=lane(),s=run.state,[p,dodging,hit]=s.players
  s.map.blocks=[{x:257,y:234,w:114,h:92,kind:'crate'}]
  dodging.x=396;hit.x=324;hit.y=365
  run.advance([THROW+lookWord(0,-1),0,0,0])
  while(s.tick<grenadeFuse-1)run.advance([0,0,0,0])
  const [bomb]=s.grenades
  assert.equal(bomb.height,68)
  assert.ok(bomb.resting&&bomb.x>257&&bomb.x<371)
  run.advance([0,32,0,0])
  assert.equal(p.hp,200)
  assert.equal(dodging.hp,200)
  assert.ok(hit.hp<200)
})

test('two throws respect the cooldown and restore one charge at a time',()=>{
  const run=lane(),p=run.state.players[0]
  const press=()=>run.advance([THROW+lookWord(0,0),0,0,0])
  const until=t=>{while(run.state.tick<t&&!run.done)run.advance([0,0,0,0])}
  press();until(10);press()
  assert.equal(p.frags,1)
  until(45);press()
  assert.equal(p.frags,0)
  until(105);press()
  assert.equal(p.frags,0)
  until(grenadeRefill+1)
  assert.equal(p.frags,1)
  until(grenadeRefill*2+1)
  assert.equal(p.frags,2)
})
