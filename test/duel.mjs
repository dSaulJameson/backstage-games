import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {canBreakCombo,createDuel,stepDuel} from '../public/combat2/duel.js'
import {grapplePose,GRIP} from '../public/combat2/grapple.js'
import {performanceFor} from '../public/combat2/motion.js'

const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
const LEFT=1, RIGHT=2, JUMP=4, BLOCK=8, PUNCH=16, KICK=32, SPECIAL=64
const THROW=PUNCH|KICK
test('guard motion varies by fighter and leaves contact poses locked',()=>{
  const poses=new Set()
  for(const [seed,f] of roster.entries()){
    const sample=performanceFor({id:f.id,seed})
    const idle=sample(.2,1,0,0,0,0,0)
    assert.ok(Object.values(idle).every(Number.isFinite))
    poses.add(JSON.stringify(idle))
    assert.notDeepEqual(sample(.58,1,0,0,0,0,0),idle)
    assert.deepEqual(sample(.2,1,0,0,0,0,0),idle)
    for(const t of [0,.21,3.5])assert.ok(Object.values(sample(t,0,0,0,.4,0,0)).every(v=>v===0))
  }
  assert.equal(poses.size,roster.length)
})
function advance(s,ticks,a=0,b=0){
  for(let n=0;n<ticks;n++)stepDuel(s,[a,b])
}
function ready(distance=1.3,first='jay'){
  const s=createDuel({first,cpu:false})
  assert.equal(s.phase,'intro')
  advance(s,180)
  assert.equal(s.phase,'fight')
  s.players[0].x=-distance/2
  s.players[1].x=distance/2
  return s
}

function fight(first,second,distance=1.3){
  const s=createDuel({roster,first,second,cpu:false})
  advance(s,180)
  s.players[0].x=-distance/2
  s.players[1].x=distance/2
  return s
}

test('Every catalog pick survives a mirror match, executes its signature and carries into round two',()=>{
  for(const f of roster){
    const s=fight(f.id,f.id,f.id==='joe-rogan'?.96:1.3)
    const [a,b]=s.players
    assert.equal(a.id,f.id)
    assert.equal(b.id,f.id)
    assert.equal(a.kind,f.move.kind)
    assert.equal(a.moveName,f.move.name)
    stepDuel(s,[SPECIAL,a.kind==='counter'?PUNCH:0])
    assert.equal(a.action,'special',f.id)
    assert.ok(a.impact>0&&a.impact<a.duration&&a.reach>0,f.id)
    advance(s,32+a.impact)
    assert.ok(b.hp<250&&a.hp===250,f.id)
    assert.ok(s.events.some(e=>e.type==='hit'&&e.move==='special'&&e.seat===0),f.id)
    assert.equal(a.landed,true,f.id)
    assert.equal(b.stunnedBy,a.kind==='stun'?a.id:null)
    if(a.kind==='slam')assert.ok(b.vy>0,f.id)
    if(a.kind==='counter')assert.ok(s.events.some(e=>e.type==='reverse'),f.id)
    advance(s,80)
    assert.equal(b.stunnedBy,null)
    s.clock=1
    stepDuel(s)
    advance(s,165)
    assert.equal(s.round,2)
    assert.deepEqual(s.players.map(p=>[p.id,p.kind,p.moveName]),[a,b].map(p=>[p.id,p.kind,p.moveName]))
  }
})

test('A linked kick can be jump cancelled into an air combo only on contact',()=>{
  const s=fight('jay','luis',1.28)
  const [a,b]=s.players
  advance(s,8,PUNCH)
  assert.equal(a.combo,1)
  advance(s,17,KICK|JUMP)
  assert.equal(a.combo,2)
  assert.ok(s.events.some(e=>e.type==='launch'))
  assert.ok(a.vy>8&&b.vy>8)
  advance(s,10)
  advance(s,8,PUNCH)
  assert.ok(a.y>0&&b.y>0)
  assert.equal(a.combo,3)
  const block=fight('jay','luis',1.28)
  advance(block,8,PUNCH)
  advance(block,7,0,BLOCK) // opponent recovers from punch stun before the late link
  advance(block,13,KICK|JUMP,BLOCK)
  assert.equal(block.events.at(-1).type,'block')
  assert.equal(block.players[0].vy,0)
  assert.equal(block.players[1].vy,0)
})

test('A down-kick after the air punch spikes instead of relaunching or cancelling',()=>{
  const s=fight('jay','luis',1.28)
  advance(s,8,PUNCH)
  advance(s,17,KICK|JUMP)
  advance(s,10)
  advance(s,8,PUNCH)
  advance(s,17,BLOCK|KICK)
  const [a,b]=s.players
  assert.equal(a.combo,4)
  assert.equal(b.vy,-12)
  assert.ok(s.events.some(e=>e.type==='spike'))
  advance(s,14,SPECIAL)
  assert.equal(a.action,'kick')
  assert.equal(b.y,0)
})

test('A heavy corner hit rebounds once without extra damage or stun on either side',()=>{
  for(const dir of [1,-1]){
    const s=ready()
    const [a,b]=s.players
    a.x=3.55*dir
    b.x=4.95*dir
    advance(s,21,SPECIAL)
    const {hp,duration}=b
    assert.equal(hp,221)
    const replay=structuredClone(s)
    advance(s,15)
    advance(replay,15)
    assert.deepEqual(s,replay)
    assert.ok(b.x*dir<4.9&&b.vx*dir<0)
    assert.equal(b.hp,hp)
    assert.equal(b.duration,duration)
    assert.equal(s.events.filter(e=>e.type==='rebound').length,1)
  }
})

test('Pocket Roundhouse is a low, point-blank launcher that can be stepped out of or jumped',()=>{
  for(const [opponent,gap] of [['luis',1.22],['joe-rogan',.91]]){
    for(const [extra,mask,damage] of [[.09,0,60],[.12,0,0],[.04,JUMP,0],[.04,RIGHT,0],[.04,BLOCK,4]]){
      const s=fight('joe-rogan',opponent,gap+extra)
      stepDuel(s,[SPECIAL,mask])
      advance(s,32+23,0,mask)
      const [a,b]=s.players
      assert.equal(250-b.hp,damage)
      if(damage===60){
        assert.ok(b.vy>9)
        assert.ok(s.events.at(-1).y<.5)
      }else if(!damage){
        assert.equal(a.landed,false)
        assert.ok(a.duration-a.frame>=30)
      }
    }
  }
})

test('Special close-up pauses movement, timer, events and CPU thinking and preserves a quick jump',()=>{
  const s=fight('jay','luis',4)
  const [a,b]=s.players
  assert.deepEqual([a.id,b.id],['big-jay-oakerson','luis-j-gomez'])
  stepDuel(s,[SPECIAL])
  assert.deepEqual(s.cinematic,{seat:0,age:0})
  const {clock,age}=s
  stepDuel(s,[0,JUMP])
  advance(s,31)
  assert.deepEqual(s.cinematic,{seat:0,age:32})
  assert.equal(s.clock,clock)
  assert.equal(s.age,age)
  assert.equal(a.frame,0)
  assert.equal(b.y,0)
  assert.equal(s.events.at(-1).age,0)
  const copy=JSON.parse(JSON.stringify(s))
  stepDuel(s)
  assert.equal(s.cinematic,null)
  assert.equal(s.clock,clock-1)
  assert.ok(b.y>0)
  stepDuel(copy)
  assert.deepEqual(s,copy)
  copy.cpu=true
  copy.think=7
  copy.cinematic={seat:0,age:0}
  advance(copy,32)
  assert.equal(copy.think,7)
})

test('Launchers, low rushes, knockback, held counters and actual health transfer differ by comic',()=>{
  const road=fight('dave-smith','luis',5)
  stepDuel(road,[SPECIAL])
  advance(road,32+road.players[0].impact)
  assert.ok(road.players[1].vy>5)
  const dog=fight('dan-soder','luis',5)
  stepDuel(dog,[SPECIAL,JUMP])
  advance(dog,32+dog.players[0].impact)
  assert.equal(dog.players[1].hp,250)
  const rush=fight('bert-kreischer','luis',4)
  stepDuel(rush,[SPECIAL])
  advance(rush,32+rush.players[0].impact)
  assert.ok(rush.players[0].x>0)
  assert.ok(rush.players[1].vx>=10)
  const counter=fight('tim-butterly','luis')
  stepDuel(counter,[SPECIAL])
  advance(counter,90)
  assert.equal(counter.players[1].hp,250)
  const drain=fight('nate-marshall','luis')
  drain.players[0].hp=245
  stepDuel(drain,[SPECIAL])
  advance(drain,32+drain.players[0].impact)
  assert.equal(drain.players[0].hp,250)
  assert.equal(drain.events.at(-1).type,'drain')
  assert.equal(drain.events.at(-1).damage,5)
  const stun=fight('shane-gillis','luis',4)
  stepDuel(stun,[SPECIAL])
  advance(stun,32+stun.players[0].impact)
  assert.equal(stun.players[1].stunnedBy,'shane-gillis')
  assert.ok(stun.players[1].duration>=45)
})

test('Duel swaps corners and resolves a timed counter, late guard and chip damage',()=>{
  const s=ready(1.3,'luis')
  const [a,b]=s.players
  assert.deepEqual([a.id,b.id],['luis','jay'])
  stepDuel(s,[PUNCH])
  advance(s,6)
  stepDuel(s,[0,BLOCK])
  assert.equal(s.events.at(-1).type,'parry')
  assert.equal(a.action,'hit')
  assert.equal(b.hp,250)
  assert.equal(b.energy,64)
  advance(s,30,0,BLOCK)
  stepDuel(s,[KICK,BLOCK])
  advance(s,12,0,BLOCK)
  assert.equal(s.events.at(-1).type,'block')
  assert.equal(b.hp,249)
})

test('Duel hitstop captures short presses for a punch, kick and signature cancel',()=>{
  for(const first of ['jay','luis']){
    const s=ready(1.3,first)
    const [a,b]=s.players
    stepDuel(s,[PUNCH])
    advance(s,7)
    assert.equal(a.progress,7/22)
    assert.equal(s.freeze,4)
    stepDuel(s,[KICK])
    advance(s,3)
    assert.equal(a.progress,7/22)
    advance(s,13)
    assert.equal(a.action,'kick')
    assert.equal(a.progress,.4)
    assert.equal(a.combo,2)
    stepDuel(s,[SPECIAL])
    advance(s,6)
    assert.equal(a.action,'special')
    assert.equal(a.energy,32)
    advance(s,32)
    assert.equal(a.combo,first==='jay'?3:4)
    assert.ok(b.hp<215)
  }
})

test('A one-tick combo break in hitstop beats the special cancel, spending 60 with no bonus damage',()=>{
  for(const side of [0,1]){
    const s=ready()
    const p=s.players[side],q=s.players[1-side]
    p.x=side?5:-5
    q.x=p.x*.75
    advance(s,8,side?PUNCH:0,side?0:PUNCH)
    assert.equal(canBreakCombo(s,p),false)
    advance(s,17,side?KICK:0,side?0:KICK)
    assert.equal(q.combo,2)
    assert.ok(canBreakCombo(s,p))
    const health=s.players.map(f=>f.hp)
    p.energy=60
    stepDuel(s,side?[SPECIAL,BLOCK|SPECIAL]:[BLOCK|SPECIAL,SPECIAL])
    assert.ok(p.burstQueued)
    const replay=JSON.parse(JSON.stringify(s))
    for(const duel of [s,replay])advance(duel,duel.freeze+1)
    assert.deepEqual(replay,s)
    const event=s.events.at(-1)
    assert.deepEqual([event.type,event.seat,event.dir,event.damage],['burst',side,side?-1:1,0])
    assert.equal(p.energy,0)
    assert.equal(q.combo,0)
    assert.equal(canBreakCombo(s,p),false)
    assert.equal(p.duration,q.duration)
    advance(s,24)
    assert.deepEqual(s.players.map(f=>f.hp),health)
    assert.ok(Math.abs(q.x-p.x)>2&&Math.abs(p.x)<=5)
    assert.deepEqual(s.players.map(f=>f.action),['idle','idle'])
    assert.equal(s.events.filter(e=>e.type==='burst').length,1)
  }
})

test('Aerial breaks preserve used jumps and require a fresh special tap during a close combo',()=>{
  const s=fight('jay','luis')
  const [a,b]=s.players
  advance(s,8,PUNCH)
  advance(s,17,KICK|JUMP,BLOCK|SPECIAL)
  advance(s,11,0,BLOCK|SPECIAL)
  assert.ok(a.y>0&&b.y>0&&canBreakCombo(s,b))
  assert.equal(a.combo,2)
  b.energy=59
  stepDuel(s,[0,BLOCK])
  stepDuel(s,[0,BLOCK|SPECIAL])
  assert.equal(canBreakCombo(s,b),false)
  assert.equal(a.combo,2)
  b.energy=60
  stepDuel(s,[0,BLOCK])
  stepDuel(s,[0,BLOCK|SPECIAL])
  assert.equal(s.events.at(-1).type,'burst')
  assert.equal(a.jumps,1)
  assert.ok(a.y>0&&b.y>0)
  const far=ready(4.3,'luis')
  advance(far,30,SPECIAL)
  assert.equal(far.players[0].combo,2)
  assert.equal(canBreakCombo(far,far.players[1]),false)
})

test('A trade cannot open a late break for the fighter with longer hitstun',()=>{
  for(const side of [0,1]){
    const s=ready()
    const p=s.players[side],q=s.players[1-side]
    q.combo=1
    q.comboTime=37
    p.energy=70
    advance(s,5,side?KICK:0,side?0:KICK)
    advance(s,8,side?0:PUNCH,side?PUNCH:0)
    assert.equal(q.combo,2)
    advance(s,s.freeze+15)
    assert.equal(q.action,'idle')
    assert.equal(p.action,'hit')
    assert.equal(canBreakCombo(s,p),false)
  }
})

test('The CPU can break only on its reaction tick, with the same cost and replayable roll',()=>{
  const s=ready()
  advance(s,8,PUNCH)
  advance(s,17,KICK)
  s.cpu=true
  s.difficulty='hard'
  s.think=3
  const b=s.players[1]
  advance(s,s.freeze+3)
  assert.equal(s.think,0)
  assert.ok(canBreakCombo(s,b))
  const replay=JSON.parse(JSON.stringify(s))
  const energy=b.energy
  stepDuel(s)
  stepDuel(replay,[0,PUNCH])
  assert.deepEqual(s,replay)
  assert.equal(s.events.at(-1).type,'burst')
  assert.equal(b.energy,energy-60)
})

test('Duel chain tip draws the target in, close impacts launch, misses recover and insufficient energy rejects',()=>{
  const s=ready(4.5)
  const [a,b]=s.players
  stepDuel(s,[SPECIAL])
  assert.equal(a.energy,10)
  advance(s,19)
  assert.equal(b.hp,250)
  stepDuel(s)
  assert.equal(s.events.at(-1).type,'pull')
  assert.equal(a.progress,20/52)
  advance(s,25)
  assert.ok(Math.abs(b.x-a.x-2.06)<1e-6)
  assert.equal(b.vx,0)
  advance(s,44)
  stepDuel(s,[SPECIAL])
  assert.equal(a.action,'idle')
  const close=ready()
  stepDuel(close,[SPECIAL])
  advance(close,31)
  assert.ok(close.players[1].y>0)
  assert.ok(close.players[1].x>.65)
  const far=ready(4.7)
  stepDuel(far,[SPECIAL])
  advance(far,54)
  assert.equal(far.players[1].hp,250)
  assert.equal(far.players[0].action,'idle')
})

test('Wallet Whiplash stops before the guards overlap and keeps Jay planted through recovery',()=>{
  for(const side of [0,1]){
    const s=fight(side?'steve-rannazzisi':'jay',side?'jay':'steve-rannazzisi',3.6)
    const jay=s.players[side],steve=s.players[1-side],origin=jay.x
    let pulled=false
    for(let n=0;n<150;n++){
      stepDuel(s,n?[]:side?[0,SPECIAL]:[SPECIAL])
      if(steve.pull)pulled=true
      assert.equal(jay.x,origin)
      assert.ok((steve.x-origin)*jay.dir>=2.0599)
    }
    assert.ok(pulled)
    assert.ok(Math.abs(Math.abs(steve.x-origin)-2.06)<1e-6)
    assert.equal(steve.action,'idle')
    advance(s,8,side?0:PUNCH,side?PUNCH:0)
    assert.equal(s.events.at(-1).type,'hit')
  }
})

test('Grounded guards keep space through walking, blocking, corner pressure, landing and throw recovery',()=>{
  for(const dir of [1,-1]){
    const s=fight('luis','josie-marcellino',4)
    const [a,b]=s.players
    a.x*=dir;b.x*=dir
    const toward=dir>0?RIGHT:LEFT
    const check=()=>{
      assert.ok((b.x-a.x)*dir>=1.9799)
      assert.ok(Math.abs(a.x)<=5&&Math.abs(b.x)<=5)
    }
    for(let n=0;n<170;n++){
      stepDuel(s,[toward,BLOCK])
      check()
    }
    assert.equal(b.x,dir*5)
    Object.assign(a,{x:b.x-dir*.05,y:1.1,vy:-4})
    advance(s,30)
    assert.equal(a.y,0)
    check()
    advance(s,GRIP.catch+1,THROW)
    assert.equal(a.action,'throw')
    advance(s,GRIP.end+9)
    assert.equal(a.action,'idle')
    assert.ok((a.x-b.x)*dir>=1.9799)
  }
})

test('Duel fang connects twice with one charge and only on a confirmed opener',()=>{
  const s=ready(4.3,'luis')
  stepDuel(s,[SPECIAL])
  advance(s,16)
  assert.equal(s.players[1].hp,236)
  assert.equal(s.players[0].progress,16/42)
  advance(s,13)
  assert.equal(s.events.at(-1).type,'fang')
  assert.equal(s.players[0].progress,24/42)
  assert.equal(s.players[0].combo,2)
  assert.equal(s.players[1].hp,221)
  const miss=ready(4.4,'luis')
  stepDuel(miss,[SPECIAL])
  advance(miss,30)
  assert.equal(miss.players[1].hp,250)
})

test('Duel dashes, jumps over a corner trap, attacks midair and permits exactly two jumps',()=>{
  const s=ready()
  const [a,b]=s.players
  a.x=-5;b.x=-4
  stepDuel(s,[RIGHT])
  stepDuel(s)
  stepDuel(s,[RIGHT])
  assert.equal(a.action,'dash')
  advance(s,12)
  advance(s,14,RIGHT|JUMP)
  assert.ok(a.y>1)
  stepDuel(s,[RIGHT|PUNCH])
  assert.equal(a.action,'punch')
  stepDuel(s,[RIGHT|JUMP])
  assert.equal(a.jumps,2)
  stepDuel(s,[RIGHT])
  const vy=a.vy
  stepDuel(s,[RIGHT|JUMP])
  assert.ok(a.vy<vy)
  assert.equal(a.jumps,2)
  assert.equal(a.action,'punch')
  advance(s,68,RIGHT)
  assert.ok(a.x>b.x)
  assert.equal(a.dir,-1)
  assert.equal(a.y,0)
  assert.equal(a.jumps,0)
})

test('Duel double KO trades fairly, a tied round awards no point, first to two wins',()=>{
  const s=ready()
  for(const p of s.players)p.hp=10
  advance(s,8,PUNCH,PUNCH)
  assert.equal(s.phase,'between')
  assert.equal(s.winner,-1)
  assert.deepEqual(s.players.map(p=>[p.hp,p.wins]),[[0,0],[0,0]])
  advance(s,165+180)
  assert.equal(s.round,2)
  assert.equal(s.players[1].hp,250)
  s.players[1].hp=1
  s.clock=1
  stepDuel(s)
  assert.equal(s.winner,0)
  assert.equal(s.events.at(-1).type,'timeout')
  advance(s,165+180)
  s.players[1].hp=10
  advance(s,21,SPECIAL)
  assert.equal(s.phase,'over')
  assert.equal(s.winner,0)
  assert.equal(s.players[0].wins,2)
  assert.equal(s.players[1].action,'ko')
  advance(s,45)
  assert.equal(s.players[0].progress,1)
  assert.ok(s.players[1].progress>0&&s.players[1].progress<1)
  advance(s,23)
  assert.equal(s.players[1].progress,1)
  assert.equal(s.events.length,0)
})

test('Punch + kick accepts either order within three ticks, passes through guard and hits once on landing',()=>{
  for(const first of [KICK,PUNCH,THROW]){
    const s=ready()
    const [p,q]=s.players
    if(first!==THROW){
      stepDuel(s,[first])
      advance(s,2)
    }
    stepDuel(s,[first===THROW?THROW:THROW^first])
    assert.equal(p.action,'grab')
    advance(s,GRIP.catch-1,THROW)
    stepDuel(s,[THROW,BLOCK])
    assert.deepEqual([p.action,q.action],['throw','thrown'])
    assert.equal(s.events.at(-1).type,'grab')
    advance(s,GRIP.slam-1,THROW,BLOCK)
    assert.equal(q.hp,250)
    stepDuel(s,[THROW,BLOCK])
    const hit=s.events.at(-1)
    assert.deepEqual([hit.type,hit.move,hit.damage,hit.target,hit.dir],['hit','throw',24,1,-1])
    assert.equal(q.y,0)
    assert.ok(s.freeze>0)
    advance(s,GRIP.end-GRIP.slam+s.freeze+1,THROW,BLOCK)
    assert.deepEqual([p.action,q.action,p.dir,q.dir,q.hp],['idle','block',-1,1,226])
    assert.ok(p.x>q.x)
  }
  const late=ready()
  advance(late,4,PUNCH)
  stepDuel(late,[KICK])
  assert.equal(late.players[0].action,'punch')
})

test('Clashing grabs or a defender chord through tick 12 break cleanly, tick 13 is too late',()=>{
  for(const delay of [-8,-1,0,1,12,13]){
    const s=ready(1)
    const [p,q]=s.players
    advance(s,GRIP.catch+delay,THROW)
    stepDuel(s,[THROW,BLOCK|THROW])
    advance(s,Math.max(0,-delay),THROW,BLOCK|THROW)
    if(delay<=12){
      assert.equal(s.events.at(-1).type,'tech',String(delay))
      assert.deepEqual([p.action,q.action],['hit','hit'])
      advance(s,25,THROW,THROW)
      assert.deepEqual([p.action,q.action,p.hp,q.hp],['idle','idle',250,250])
      assert.ok(q.x-p.x>1.8)
    }else{
      assert.equal(q.action,'thrown')
      advance(s,GRIP.slam)
      assert.equal(q.hp,226)
    }
  }
  const split=ready()
  advance(split,GRIP.catch,THROW)
  stepDuel(split,[0,PUNCH])
  stepDuel(split,[0,KICK])
  assert.equal(split.events.at(-1).type,'tech')
})

test('A grab whiffs against distance, jump or hitstun and loses to a jab or timed counter',()=>{
  for(const [distance,defense] of [[2.13,0],[1.98,JUMP],[1.98,RIGHT]]){
    const s=ready(distance)
    advance(s,GRIP.catch+1,THROW,defense)
    assert.equal(s.players[0].action,'grab')
    advance(s,GRIP.miss-GRIP.catch)
    assert.equal(s.players[0].action,'idle')
    assert.equal(s.players[1].hp,250)
  }
  for(const seat of [0,1]){
    const s=ready(1)
    stepDuel(s,seat?[0,THROW]:[THROW])
    advance(s,GRIP.catch,seat?PUNCH:0,seat?0:PUNCH)
    assert.equal(s.players[seat].action,'hit')
    assert.equal(s.players[seat].hp,240)
    assert.equal(s.players[1-seat].hp,250)
  }
  const stun=ready()
  Object.assign(stun.players[1],{action:'hit',duration:16})
  advance(stun,GRIP.catch+1,THROW)
  assert.equal(stun.players[1].action,'hit')
  const reverse=fight('jay','tim-butterly')
  advance(reverse,GRIP.catch+1+32,THROW,SPECIAL)
  assert.ok(reverse.events.some(e=>e.type==='reverse'))
  assert.equal(reverse.players[0].action,'hit')
  assert.equal(reverse.players[1].hp,250)
})

test('Paired poses and corner escapes stay mirrored, bounded and replayable through hitstop',()=>{
  for(const id of ['joe-rogan','luis-j-gomez','josie-marcellino']){
    for(const seat of [0,1]){
      const s=fight(id,'big-jay-oakerson')
      const p=s.players[seat],q=s.players[1-seat],dir=p.dir
      p.x=-5*dir
      q.x=-4*dir
      advance(s,GRIP.catch+1,seat?0:THROW,seat?THROW:0)
      const clone=JSON.parse(JSON.stringify(s))
      let ticks=0
      do{
        assert.equal(p.frame,q.frame)
        for(const fighter of [p,q]){
          const pose=grapplePose(fighter)
          assert.ok(Math.abs(fighter.x)<=5&&fighter.y>=0&&fighter.y<3)
          assert.ok(pose.weight>=0&&pose.weight<=1)
          assert.ok(Object.values(pose).flat(2).every(Number.isFinite))
        }
        if(p.frame===GRIP.apex)assert.ok(q.y>.6)
        stepDuel(s)
        stepDuel(clone)
        assert.ok(++ticks<65)
      }while(p.action==='throw')
      assert.ok((p.x-q.x)*dir>1)
      assert.equal(grapplePose(q),null)
      assert.deepEqual(s,clone)
    }
  }
})

test('A last-tick grab can finish a round and the next intro clears both poses',()=>{
  const s=ready(1)
  s.players[1].hp=9
  s.clock=GRIP.catch+1
  advance(s,GRIP.catch+1+GRIP.slam,THROW)
  assert.equal(s.phase,'between')
  assert.equal(s.players[1].slammed,true)
  assert.ok(Math.abs(s.players[0].x-s.players[1].x)>=1.9799)
  assert.equal(s.players[1].hp,0)
  assert.equal(s.events.at(-2).damage,9)
  assert.equal(s.events.at(-1).type,'ko')
  advance(s,165)
  assert.equal(s.players[1].slammed,undefined)
  assert.deepEqual(s.players.map(p=>p.action),['intro','intro'])
})

test('CPU uses a throw against a stationary guard and reacts to a catch on its own schedule',()=>{
  for(const difficulty of ['easy','normal','hard']){
    const s=createDuel({cpu:true,difficulty,seed:1})
    advance(s,180)
    let threw=false
    for(let i=0;i<800;i++){
      stepDuel(s,[BLOCK])
      if(s.events.some(e=>e.type==='hit'&&e.move==='throw'&&e.seat===1)){threw=true;break}
    }
    assert.ok(threw,difficulty)
  }
  const s=ready()
  s.cpu=true
  s.difficulty='hard'
  s.think=GRIP.catch+4
  advance(s,GRIP.catch+4,THROW)
  assert.equal(s.players[1].action,'thrown')
  stepDuel(s)
  assert.equal(s.events.at(-1).type,'tech')
})

test('Duel AI and inputs replay deterministically across a JSON checkpoint at each difficulty',()=>{
  for(const difficulty of ['easy','normal','hard']){
    const s=createDuel({seed:287,cpu:true,difficulty})
    advance(s,245,LEFT)
    const copy=JSON.parse(JSON.stringify(s))
    const keys=[LEFT,RIGHT,BLOCK,JUMP,0,PUNCH,KICK,SPECIAL,THROW]
    for(let tick=0;tick<2700;tick++){
      const mask=keys[Math.floor(tick/13)%keys.length]
      stepDuel(s,[mask,SPECIAL])
      stepDuel(copy,[mask,0])
      for(const p of s.players){
        assert.ok(Math.abs(p.x)<=5&&p.y>=0&&p.y<3)
        assert.ok(p.hp>=0&&p.hp<=250&&p.energy>=0&&p.energy<=100)
        assert.ok(p.progress>=0&&p.progress<=1)
      }
    }
    assert.ok(s.players[1].wins>0||s.players[0].hp<250)
    assert.deepEqual(s,copy)
  }
})
