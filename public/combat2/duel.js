// Shared by the server and the instant local match. One step is 1/60 second.
// Keep all state (including buffered inputs and the CPU's RNG) JSON-safe.
import {GRIP,positionThrow} from './grapple.js'

const LEFT=1, RIGHT=2, JUMP=4, GUARD=8, PUNCH=16, KICK=32, SPECIAL=64
const THROW=PUNCH|KICK
const BURST=GUARD|SPECIAL, BREAK_COST=60
const INTRO=180, BETWEEN=165, ROUND=90*60, LIMIT=5
// Roots sit under the pelvis. The planted lead foot and raised fist each
// reach almost one unit toward the opponent in a normal standing guard.
export function stanceGap(a,b){
  const small=Number(a.id==='joe-rogan')+Number(b.id==='joe-rogan')
  return small===2?.91:small===1?1.22:1.98
}
const grabReach=(a,b)=>Math.max(GRIP.reach,stanceGap(a,b)+.14)
const moves={
  punch:{duration:22, impact:7, reach:2.2, damage:10, stun:14, push:1.9, stop:4},
  kick:{duration:30, impact:12, reach:2.43, damage:15, stun:22, push:4.8, stop:6},
  jay:{duration:52, impact:20, reach:4.6, damage:29, stun:23, push:8.5, stop:9},
  luis:{duration:42, impact:16, reach:4.35, damage:14, stun:13, push:1.2, stop:5},
  fang:{impact:24, reach:4.85, damage:17, stun:22, push:7, stop:8}
}
// Distances are measured along the street in arena units. A rush's reach is
// measured from the end of its travel, so the defender can jump the approach.
const styles={
  blast:  {duration:46,impact:18,reach:5.8,damage:27,stun:19,push:7,stop:7},
  dash:   {duration:45,impact:18,reach:2.18,damage:30,stun:21,push:7,stop:8,travel:2.9},
  slam:   {duration:54,impact:23,reach:3,damage:34,stun:26,push:4,stop:10,lift:6.3,height:1.05},
  stun:   {duration:45,impact:19,reach:4.6,damage:20,stun:44,push:1.3,stop:7},
  drain:  {duration:45,impact:17,reach:2.7,damage:21,stun:19,push:3.2,stop:7,heal:13},
  counter:{duration:44,impact:24,reach:2.4,damage:35,stun:24,push:7,stop:10}
}
// Tune the wind-up, jump clearance, displacement and recovery to the prop.
// A new entry in the catalog is playable even before it has a custom tuning.
const tuning={
  'joe-rogan':{duration:58,impact:23,reach:1.02,height:.39,damage:60,stun:32,push:11,stop:13,lift:9.4},
  'steve-rannazzisi':{impact:24,reach:6.5,height:1.68,damage:29,lift:3.8},
  'dave-smith':{reach:6.3,height:.56,damage:30,lift:5.7},
  'dan-soder':{impact:14,reach:6.1,height:.76,push:10},
  'anthony-cumia':{reach:5.7,height:1.48,stun:23},
  'mike-cannon':{impact:19,height:1.9,damage:25,reach:5.2},
  'naim-ali':{impact:9,duration:39,reach:8,damage:22,push:4.5,height:.88},
  'dru-montana':{reach:5.5,lift:3.9,damage:28},
  'josh-adam-meyers':{reach:5.1,push:12,height:1.55},
  'tim-dillon':{impact:21,damage:31,reach:5.4,lift:4.2},
  'tom-segura':{impact:16,height:.74,reach:6.8,lift:3},
  'christina-pazsitzky':{reach:5,push:11,height:1.85},
  'crack-amico':{reach:5.9,height:1.3,impact:15,damage:25},
  'ian-fidance':{reach:6.4,push:10,impact:20},
  'felipe-esparza':{reach:5.6,stun:25,impact:19,height:1.44},
  'dave-attell':{duration:37,impact:13,damage:24,reach:5.7},
  'mike-finoia':{impact:22,reach:6.9,stun:24},
  'brendan-schaub':{duration:56,impact:25,damage:33,push:11,lift:3.6,reach:6.3},
  'josie-marcellino':{impact:17,reach:5.6,damage:28,lift:2.7},
  'joe-list':{impact:26,push:11,damage:33},
  'kerryn-feehan':{duration:36,impact:19,stun:29,push:3},
  'alex-scarlato':{duration:48,impact:28,lift:5.5},
  'mike-harrington':{impact:22,stun:31,push:2},
  'tim-butterly':{impact:21,damage:39,lift:6.4,push:3},
  'ben-avery':{impact:27,stun:32,damage:32},
  'sam-tripoli':{impact:24,push:12,lift:3},
  'kevin-ryan':{duration:40,impact:23,lift:4.8,push:8},
  'sienna-hubert-ross':{impact:25,damage:36,stun:27},
  'nina-kharoufeh':{duration:36,impact:18,damage:38,push:9},
  'mark-normand':{duration:39,impact:15,travel:3.2,damage:27},
  'annie-lederman':{reach:2.28,travel:2.6,height:1.6,lift:4},
  'bert-kreischer':{duration:52,impact:22,travel:3.6,damage:32,push:10},
  'katherine-blanford':{travel:2.5,reach:2.4,stun:27,push:2},
  'james-donald-forbes-mccann':{impact:21,travel:3.5,lift:4},
  'aaron-berg':{duration:38,impact:14,travel:3,stun:18,damage:28},
  'rebecca-trent':{impact:19,travel:2.8,push:13},
  'brendan-sagalow':{reach:3.1,damage:22,heal:11},
  'nate-marshall':{reach:2.25,damage:20,heal:17,impact:15},
  'krystyna-hutchinson':{reach:3.6,damage:18,heal:14,impact:20},
  'bobby-kelly':{reach:3.25,lift:6.7,push:6},
  'zac-amico':{reach:2.25,lift:7.7,damage:39,impact:20},
  'shawn-gardini':{duration:48,impact:19,reach:2.8,lift:5.2},
  'chris-faga':{impact:25,damage:36,push:7.6},
  'devan-costa':{reach:3.2,lift:7.5,damage:31},
  'brad-williams':{reach:3.35,impact:24,height:1.55,damage:31},
  'h-foley':{duration:58,impact:27,reach:3.45,damage:37,push:6},
  'tj-miller':{reach:3.55,lift:5,damage:31},
  'vinny-guadagnino':{impact:18,reach:2.7,push:9,damage:32},
  'jamar-neighbors':{reach:3.85,impact:26,height:1.72,damage:30},
  'christine-evans':{reach:2.85,height:1.78,impact:22,lift:6.9},
  'ari-shaffir':{reach:5.3,impact:21,stun:43},
  'jim-norton':{duration:41,impact:12,reach:3.8,height:1.64},
  'kim-congdon':{reach:4.2,height:1.6,impact:16,stun:45},
  'tony-hinchcliffe':{reach:4.8,impact:22,stun:42,push:3.6},
  'shane-gillis':{reach:4.4,impact:20,stun:50,damage:19,push:1},
  'mike-rainey':{reach:4.3,impact:21,stun:48},
  'lemaire-lee':{duration:40,impact:14,reach:3.9,stun:42},
  'colum-tyrrell':{reach:4.8,stun:46,height:1.45},
  'joe-derosa':{reach:3.6,impact:16,height:1.5,stun:49},
  'michael-ridley':{reach:4.1,damage:18,stun:53},
  'jace-avery':{reach:5.2,impact:17,stun:42},
  'jared-freid':{reach:5.7,impact:24,damage:19,stun:43},
  'chloe-labranche':{reach:4.7,impact:16,stun:43,height:.84},
  'matt-mccusker':{reach:4.9,impact:23,height:1.68,stun:47}
}
const signatures=new Map()
function signature(p){
  if(p.id==='jay'||p.id==='big-jay-oakerson')return moves.jay
  if(p.id==='luis'||p.id==='luis-j-gomez')return moves.luis
  if(!Object.hasOwn(tuning,p.id))return styles[p.kind]
  if(signatures.get(p.id)?.kind!==p.kind){
    signatures.set(p.id,{kind:p.kind,...styles[p.kind],...tuning[p.id]})
  }
  return signatures.get(p.id)
}
const skills={
  easy:{wait:24, guard:.15, focus:.56, special:.24},
  normal:{wait:11, guard:.53, focus:.79, special:.41},
  hard:{wait:7, guard:.68, focus:.95, special:.57}
}
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
const attacking=p=>p.action==='punch'||p.action==='kick'||p.action==='special'
const technique=p=>p.action==='special'?signature(p):moves[p.action]
function reachOf(p,q,move){
  if(p.id==='joe-rogan'||q.id==='joe-rogan'){
    if(move===moves.punch)return 1.45
    if(move===moves.kick)return 1.8
    if(p.id==='joe-rogan')return p.reach
  }
  return move.reach
}
const meter=(p,n)=>{p.energy=clamp(p.energy+n,0,100)}

const preview=[
  {id:'jay',move:{kind:'dash',name:'Wallet Whiplash'}},
  {id:'luis',move:{kind:'blast',name:'Rattlesnake Express'}}
]
export function duelPick(roster,id){
  if(id==='jay'||id==='big-jay-oakerson')id=roster?.length?'big-jay-oakerson':'jay'
  if(id==='luis'||id==='luis-j-gomez')id=roster?.length?'luis-j-gomez':'luis'
  return (roster?.length?roster:preview).find(f=>f.id===id)
}
function player({id,kind,moveName},seat,opponent,wins=0){
  const move=signature({id,kind})
  // Tiny mirror matches have a different footprint. In either matchup the
  // Pocket Roundhouse must start within .11 units of a point-blank stance.
  const reach=id==='joe-rogan'?stanceGap({id},opponent)+.11:move.reach
  return {
    id,kind,moveName,impact:move.impact,reach,seat,wins,x:seat?2:-2,y:0,dir:seat?-1:1,vx:0,vy:0,hp:250,energy:50,
    action:'intro',progress:0,frame:0,duration:INTRO,combo:0,comboTime:0,
    jumps:0,boost:0,immune:0,perfect:0,guardCooldown:0,dashCooldown:0,
    held:0,pending:0,buffer:0,jumpBuffer:0,lastTap:0,tapWindow:0,dash:0,chord:0,button:0,
    landed:false,link:false,pull:0,stunnedBy:null,rebound:false,spike:false,
    breakable:false,burstQueued:false
  }
}

export function createDuel({roster,first='jay',second,cpu=true,difficulty='normal',seed=1}={}){
  const cast=roster?.length?roster:preview
  const left=duelPick(roster,first)??cast[0]
  const right=duelPick(roster,second)??cast.find(f=>f.id!==left.id)??left
  return {
    players:[left,right].map(({id,move},seat)=>player({id,kind:move.kind,moveName:move.name},seat,seat?left:right)),
    cinematic:null,cinematics:!!roster?.length,
    phase:'intro',age:0,round:1,seconds:90,winner:-1,events:[],serial:0,freeze:0,
    clock:ROUND,seed:seed>>>0,cpu:!!cpu,difficulty:Object.hasOwn(skills,difficulty)?difficulty:'normal',
    think:0,plan:0
  }
}

function emit(s,type,p,x=p.x,y=p.y,move=p.action,damage=0,dir=p.dir){
  s.events.push({id:++s.serial,type,age:0,x,y,seat:p.seat,target:1-p.seat,dir,
    move,damage,combo:p.combo})
}

function pose(p,action,duration=0){
  p.action=action
  p.frame=p.progress=0
  p.duration=duration
  p.landed=p.link=false
  p.breakable=p.burstQueued=false
  p.rebound=false
  p.spike=false
  p.stunnedBy=null
}

function random(s){
  s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0
  return s.seed/4294967296
}

// The HUD can use the same predicate on a network snapshot. Only a real
// second (or later) strike opens a window, never a parry, throw or trade.
export function canBreakCombo(s,p){
  const q=s.players[1-p.seat]
  return s.phase==='fight'&&p.action==='hit'&&p.breakable&&p.energy>=BREAK_COST&&
    q.action!=='hit'&&Math.abs(p.x-q.x)<=2.5&&Math.abs(p.y-q.y)<=1.55
}

function breakCombo(s,p){
  const q=s.players[1-p.seat]
  const dir=Math.sign(q.x-p.x)||p.dir
  meter(p,-BREAK_COST)
  for(const target of [p,q]){
    // Equal recovery, no damage, and no free jumps or cooldown resets.
    pose(target,'hit',16)
    target.dir=target===p?dir:-dir
    target.vx=-target.dir*11.5
    target.vy=Math.min(1.7,target.vy)
    target.combo=target.comboTime=target.pull=target.boost=target.perfect=0
    target.pending=target.buffer=target.jumpBuffer=target.dash=target.chord=target.tapWindow=0
  }
  s.freeze=6
  const low=p.id==='joe-rogan'||q.id==='joe-rogan'
  emit(s,'burst',p,(p.x+q.x)/2,(p.y+q.y)/2+(low?.53:1.3),'burst')
}

// The AI commits to an input for its reaction period, seeing only visible poses.
function bot(s){
  if(s.think>0){s.think--;return s.plan}
  const [q,p]=s.players, skill=skills[s.difficulty]
  s.think=skill.wait+Math.floor(random(s)*skill.wait*.6)
  const d=Math.abs(q.x-p.x), toward=p.x<q.x?RIGHT:LEFT
  const canSpecial=p.energy>=40&&p.kind!=='counter'
  if(canBreakCombo(s,p)&&!(p.held&SPECIAL)&&random(s)<skill.guard*.55)return s.plan=BURST
  if(p.action==='thrown')return s.plan=p.frame<GRIP.escape&&random(s)<skill.guard?THROW:0
  if(p.action==='throw'||p.action==='grab')return s.plan=0
  if(q.action==='grab'&&q.frame<GRIP.catch&&d<=grabReach(p,q)&&random(s)<skill.guard)return s.plan=JUMP
  if(!p.duration&&!p.y&&!q.y&&q.action==='block'&&random(s)<skill.focus){
    return s.plan=d<=grabReach(p,q)?THROW:toward
  }
  if(p.landed&&random(s)<skill.focus){
    if(p.action==='punch')return s.plan=KICK
    if(p.action==='kick'&&canSpecial&&d<=p.reach+.5)return s.plan=SPECIAL
  }
  if(attacking(q)&&q.frame<=technique(q).impact){
    if(q.action==='special'&&q.kind==='counter'&&random(s)<skill.focus)return s.plan=0
    const attack=technique(q)
    if(d<reachOf(q,p,attack)+(attack.travel||0)+.22){
      if(p.kind==='counter'&&p.energy>=40&&!p.duration&&random(s)<skill.focus)return s.plan=SPECIAL
      if(random(s)<skill.guard)return s.plan=q.action==='special'&&random(s)<.26?JUMP|toward:GUARD
    }
  }
  const kickReach=reachOf(p,q,moves.kick)
  if(p.y===0&&Math.abs(p.x)>4&&d<kickReach&&random(s)<.33)return s.plan=JUMP|toward
  if(canSpecial&&d<p.reach+(signature(p).travel||0)-.08&&random(s)<skill.special)return s.plan=SPECIAL
  if(canSpecial&&p.id==='joe-rogan'&&d>=p.reach-.08&&d<1.6)return s.plan=toward
  if(d>kickReach-.16)return s.plan=toward|(p.y===0&&random(s)<.12?JUMP:0)
  if(random(s)<skill.focus)return s.plan=d>reachOf(p,q,moves.punch)-.08||random(s)<.31?KICK:PUNCH
  return s.plan=random(s)<.5?0:toward===LEFT?RIGHT:LEFT
}

// Read edges even in hitstop so a quick tap during the impact isn't lost.
function read(s,p,mask){
  const down=mask&~p.held
  p.held=mask
  // Capture a deliberate tap during hitstop. Holding the buttons in
  // advance must never spend energy when the next hit connects.
  if((down&SPECIAL)&&(mask&GUARD)&&canBreakCombo(s,p)){
    p.burstQueued=true
    return
  }
  const buttons=down&THROW
  const paired=(buttons|(p.chord?p.button:0))===THROW
  if(p.chord)p.chord--
  if(down&JUMP)p.jumpBuffer=7
  if(down&(PUNCH|KICK|SPECIAL)){
    // Immediate normals. The opposite edge within three ticks converts only
    // the opening frames into a grab, never a confirmed punch -> kick link.
    p.pending=down&SPECIAL?SPECIAL:paired?THROW:buttons
    p.chord=paired||down&SPECIAL?0:3
    p.button=buttons
    p.buffer=8
  }
  if(down&GUARD&&p.guardCooldown===0&&p.y===0&&p.duration===0){
    p.perfect=6
    p.guardCooldown=21
  }
  if(down&(LEFT|RIGHT)){
    const dir=down&LEFT?-1:1
    if(p.lastTap===dir&&p.tapWindow&&p.dashCooldown===0&&p.y===0&&!p.duration){
      p.dash=dir
      p.tapWindow=0
    }else{
      p.lastTap=dir
      p.tapWindow=12
    }
  }
}

function startAttack(s,p,button,link){
  const move=button===SPECIAL?'special':button===KICK?'kick':'punch'
  pose(p,move,move==='special'?signature(p).duration:moves[move].duration)
  p.link=link
  p.spike=link&&move==='kick'&&p.y>.25&&(p.held&GUARD)!==0
  p.buffer=p.pending=0
  if(move==='special'){
    meter(p,-40)
    if(s.cinematics&&!s.cinematic)s.cinematic={seat:p.seat,age:0}
  }
  emit(s,move,p,p.x,p.y+(p.id==='joe-rogan'?.51:1.55))
}

function startGrab(p){
  pose(p,'grab',GRIP.miss)
  p.buffer=p.pending=p.perfect=0
}

function advance(s,p,opponentX,opponentCombo,gap){
  if(p.comboTime&&!--p.comboTime)p.combo=0
  if(p.duration&&++p.frame>=p.duration){
    if(p.action==='hit'&&opponentCombo>=3)p.immune=10
    pose(p,'idle')
  }
  const axis=Number(!!(p.held&RIGHT))-Number(!!(p.held&LEFT))
  if(!p.duration&&opponentX!==p.x)p.dir=Math.sign(opponentX-p.x)
  const canJump=!p.duration||p.y>0&&attacking(p)
  if(p.jumpBuffer&&canJump&&p.jumps<2&&!(p.held&GUARD)){
    p.jumps++
    p.vy=p.jumps===1?8.9:7.6
    p.jumpBuffer=0
    if(p.jumps===2)p.boost=12
    emit(s,'jump',p)
  }
  const air=p.y>0||p.vy>0
  const queued=p.buffer?p.pending:0
  if(queued===THROW&&!air&&!p.link&&p.frame<=3&&(p.action==='punch'||p.action==='kick'))startGrab(p)
  const cancel=p.landed&&!p.spike&&p.frame<=technique(p).impact+9&&
    ((p.action==='punch'&&queued===KICK)||(p.action==='kick'&&queued===SPECIAL&&p.energy>=40))
  if(cancel)startAttack(s,p,queued,true)
  if(!p.duration){
    const held=p.held&THROW
    const button=queued===THROW?KICK:queued||(held===THROW?0:held)
    if(queued===THROW&&!air)startGrab(p)
    else if((p.held&GUARD)&&!air)pose(p,'block')
    else if(button&&(button!==SPECIAL||p.energy>=40))startAttack(s,p,button,false)
    else if(p.dash&&!air){
      pose(p,'dash',10)
      p.dashCooldown=29
      p.vx=p.dash*9.7
      emit(s,'dash',p)
    }else pose(p,air?'jump':axis?'walk':'idle')
  }
  p.dash=0
  p.progress=p.duration?p.frame/p.duration:(s.age%48)/48
  const speed=signature(p)===moves.jay?3.55:p.kind==='slam'?3.65:p.kind==='dash'?4.4:4.18
  if(p.action==='hit'){
    if(p.pull){
      p.vx=Math.sign(opponentX-p.x)*Math.min(14,Math.max(0,Math.abs(opponentX-p.x)-gap-.08)*60/p.pull)
    }else p.vx*=.89
  }else if(p.action==='dash'){
    if(p.frame>=7)p.vx*=.7
  }else if(attacking(p)){
    const follow=p.link&&p.frame<10&&(opponentX-p.x)*p.dir>gap+.08
    p.vx=follow?p.dir*3.65:air?axis*speed*.8:0
    const move=technique(p)
    if(move.travel&&p.frame>=4&&p.frame<move.impact){
      const remaining=Math.max(0,(opponentX-p.x)*p.dir-gap)
      p.vx=p.dir*Math.min(remaining,move.travel/(move.impact-4))*60
    }
    if(p.action==='special'&&p.kind==='slam'&&air&&p.frame>=move.impact-8)p.vy=Math.min(p.vy,-13)
  }else p.vx=p.action==='block'||p.action==='grab'?0:axis*(p.boost?6:speed)
  p.x=clamp(p.x+p.vx/60,-LIMIT,LIMIT)
  // Tension ends at the catch. Do not coast through Jay during hit recovery.
  if(p.action==='hit'&&p.pull&&!--p.pull)p.vx=0
  // A heavy special can bounce a rival back off the end of the sidewalk.
  // Do this only once, with no bonus damage or extension of hit stun.
  if(p.rebound&&Math.abs(p.x)===LIMIT&&p.x*p.vx>0){
    p.rebound=false
    p.vx=-Math.sign(p.x)*4.6
    p.vy=Math.max(p.vy,3.45)
    emit(s,'rebound',p,p.x,p.y+(p.id==='joe-rogan'?.53:1.32),'special')
  }
  if(air){
    p.vy-=24/60
    p.y=Math.max(0,p.y+p.vy/60)
    if(p.y===0){
      p.vy=p.jumps=p.boost=0
      if(p.action==='jump')pose(p,'idle')
    }
  }
  if(s.clock%20===1)meter(p,1)
  for(const key of ['tapWindow','dashCooldown','guardCooldown','jumpBuffer','boost','buffer','immune']){
    if(p[key])p[key]--
  }
}

function separate(a,b){
  // Narrow the pushboxes on the jump arc. A cross-up can pass overhead
  // and open back out on landing without a one-frame horizontal teleport.
  const dy=Math.abs(a.y-b.y)
  const gap=stanceGap(a,b)*clamp((1.05-dy)/.8,0,1)
  if(Math.abs(a.x-b.x)>=gap)return
  const [left,right]=a.x<b.x?[a,b]:[b,a]
  const mid=clamp((a.x+b.x)/2,-LIMIT+gap/2,LIMIT-gap/2)
  left.x=mid-gap/2
  right.x=mid+gap/2
}

function release(p){
  p.pending=p.buffer=p.jumpBuffer=p.dash=p.tapWindow=p.perfect=p.chord=0
  p.vx=p.vy=p.boost=p.pull=p.jumps=p.combo=p.comboTime=0
  p.guardCooldown=p.dashCooldown=0
  delete p.gripX
  delete p.gripGap
  delete p.smallTarget
}

function breakGrip(s,p,q){
  for(const target of [p,q]){
    release(target)
    pose(target,'hit',13)
    target.vx=-target.dir*5.2
    target.immune=14
  }
  separate(p,q)
  s.freeze=5
  emit(s,'tech',q,(p.x+q.x)/2,1.34,'throw')
}

// Resolve strikes first. A jab can stuff the reach, a jump clears it,
// and neither a side switch nor a fresh grab can extend hitstun.
function catchOpponent(s,p,q){
  if(p.action!=='grab'||p.frame!==GRIP.catch||q.y||q.immune||q.action==='hit')return
  const distance=(q.x-p.x)*p.dir
  if(distance<=0||distance>grabReach(p,q))return
  if(q.action==='special'&&q.kind==='counter'&&q.frame<q.impact){
    return resolve(s,{p,q,action:'grab'})
  }
  q.dir=-p.dir
  if(q.action==='grab'&&q.frame<=GRIP.catch)return breakGrip(s,p,q)
  const {chord,button}=q
  release(p)
  release(q)
  // A defender's first button may have arrived just before the catch.
  q.chord=chord
  q.button=button
  pose(p,'throw',GRIP.end)
  pose(q,'thrown',GRIP.end)
  p.gripX=p.x
  p.gripGap=distance
  p.smallTarget=q.id==='joe-rogan'
  emit(s,'grab',p,(p.x+q.x)/2,p.smallTarget||p.id==='joe-rogan'?.67:1.56,'throw')
}

function tickThrow(s,p,q){
  if(p.frame<GRIP.escape&&q.pending===THROW)return breakGrip(s,p,q)
  q.frame=++p.frame
  p.progress=q.progress=p.frame/GRIP.end
  positionThrow(p,q,LIMIT)
  if(p.frame===GRIP.slam){
    const damage=Math.min(q.hp,24)
    q.hp-=damage
    q.slammed=!q.hp
    p.combo=1
    meter(p,14)
    meter(q,7)
    emit(s,'hit',p,q.x,.32,'throw',damage,-p.dir)
    s.freeze=9
  }
  if(p.frame===GRIP.end){
    for(const target of [p,q]){
      release(target)
      pose(target,'idle')
      target.dir*=-1
    }
    separate(p,q)
  }
}

function contact(p,q){
  if(!attacking(p)||q.immune)return
  const special=p.action==='special'
  if(special&&p.kind==='counter')return
  const second=special&&signature(p)===moves.luis&&p.frame===moves.fang.impact
  if(second&&!p.landed)return
  const move=second?moves.fang:technique(p)
  if(p.frame!==move.impact)return
  const distance=special&&p.kind==='slam'&&p.id!=='joe-rogan'?Math.abs(q.x-p.x):(q.x-p.x)*p.dir
  if(distance<-.05||distance>reachOf(p,q,move)||Math.abs(p.y-q.y)>(move.height??1.12))return
  return {p,q,move,action:p.action,second,pull:move===moves.jay&&distance>=2.85}
}

// Collect contacts before applying damage so simultaneous strikes can trade.
function resolve(s,{p,q,move,action,second,pull}){
  if(q.action==='special'&&q.kind==='counter'&&q.frame<q.impact){
    // Intercept one real contact (including a projectile). A whiff never
    // damages a passive rival, and the end of the stance is punishable.
    q.frame=q.impact
    q.progress=q.frame/q.duration
    q.dir=Math.sign(p.x-q.x)||q.dir
    emit(s,'reverse',q,q.x,q.y+1.55)
    return resolve(s,{p:q,q:p,move:signature(q),action:'special'})
  }
  if(action==='special'&&p.kind==='slam')p.dir=Math.sign(q.x-p.x)||p.dir
  const low=p.id==='joe-rogan'||q.id==='joe-rogan'
  const shin=action==='special'&&p.id==='joe-rogan'
  const x=q.x-p.dir*(low?.2:.28),y=(q.y+p.y)*.5+(shin?.39:low?.57:1.55)
  if(q.action==='block'){
    if(q.perfect){
      meter(q,14)
      q.perfect=0
      pose(p,'hit',19)
      p.vx=-p.dir*3
      p.pull=0
      s.freeze=Math.max(s.freeze,7)
      emit(s,'parry',q,x,y,action)
    }else{
      const damage=Math.min(q.hp-1,action==='special'?4:1)
      q.hp-=damage
      q.x=clamp(q.x+p.dir*.16,-LIMIT,LIMIT)
      meter(q,4)
      s.freeze=Math.max(s.freeze,3)
      emit(s,'block',q,x,y,action,damage)
    }
    return
  }
  if(p.action===action)p.landed=true
  p.combo++
  p.comboTime=37
  const damage=Math.min(q.hp,Math.round(move.damage*Math.max(.62,1-.13*(p.combo-1))))
  q.hp-=damage
  if(action!=='special')meter(p,action==='kick'?12:9)
  meter(q,5)
  // The sweet spot earns a short advantage for a follow-up after the reel-in.
  pose(q,'hit',pull?38:move.stun)
  q.breakable=p.combo>=2
  if(action==='special'&&p.kind==='stun')q.stunnedBy=p.id
  q.pull=pull?16:0
  q.rebound=action==='special'&&!pull&&move.push>=6&&q.hp>0
  q.vx=p.dir*move.push
  if(second||move===moves.jay&&!pull||action==='kick'&&q.y>0)q.vy=3.6
  if(move.lift)q.vy=move.lift
  // Hold down while linking the air kick to trade a special cancel for a
  // hard knockdown. No ground bounce to restart the same launcher.
  if(action==='kick'&&p.spike&&q.y>0){
    q.vy=-12
    q.vx=p.dir*6.2
    emit(s,'spike',p,x,y,action)
  }
  // A confirmed punch -> kick link can launch both players. A miss, block,
  // unlinked kick or aerial hit cannot restart the launch.
  if(action==='kick'&&p.link&&p.action===action&&(p.held&JUMP)&&p.y===0&&q.y===0&&q.hp){
    p.duration=p.frame+3
    p.vy=8.4
    p.jumps=1
    p.jumpBuffer=0
    q.vy=9
    q.vx=p.dir*1.2
    q.duration=28
    emit(s,'launch',p,x,y,action)
  }
  q.perfect=0
  s.freeze=Math.max(s.freeze,move.stop)
  emit(s,'hit',p,x,y,action,damage)
  if(move.heal&&p.hp>0){
    const healed=Math.min(move.heal,damage,250-p.hp)
    p.hp+=healed
    emit(s,'drain',p,x,y,action,healed)
  }
  if(pull||second)emit(s,pull?'pull':'fang',p,x,y,action)
}

function finish(s){
  const [a,b]=s.players
  s.winner=a.hp===b.hp?-1:a.hp>b.hp?0:1
  const winner=s.players[s.winner]
  if(winner)winner.wins++
  s.age=0
  s.phase=winner?.wins===2?'over':'between'
  s.freeze=0
  s.cinematic=null
  for(const p of s.players){
    pose(p,p===winner?'win':p.hp===0?'ko':'idle',p.hp===0?68:45)
    p.vx=p.vy=0
  }
  // A decisive slam skips the throw's normal release frame.
  separate(a,b)
  const loser=s.players[1-s.winner]||a
  emit(s,a.hp&&b.hp?'timeout':'ko',winner||b,loser.x,loser.y+1.55)
}

export function stepDuel(s,inputs=[]){
  // Both clients see the same close-up, even over the network. Preserve
  // short taps but pause the match clock, AI, movement and all attack frames.
  if(s.cinematic){
    if(s.cinematic.age<32){
      s.cinematic.age++
      read(s,s.players[0],inputs[0]&127)
      if(!s.cpu)read(s,s.players[1],inputs[1]&127)
      return
    }
    s.cinematic=null
  }
  s.age++
  if(s.events.length)s.events=s.events.filter(e=>++e.age<45)
  const [a,b]=s.players
  if(s.phase==='intro'){
    for(const p of s.players)p.progress=s.age/INTRO
    if(s.age===INTRO){
      s.phase='fight'
      s.age=0
      for(const p of s.players)pose(p,'idle')
      emit(s,'fight',a,0,1.5)
    }
    return
  }
  if(s.phase!=='fight'){
    for(const p of s.players){
      p.progress=Math.min(1,s.age/p.duration)
      p.y=Math.max(0,p.y-.11)
    }
    separate(a,b)
    if(s.phase==='between'&&s.age>=BETWEEN){
      s.round++
      s.age=s.think=s.plan=0
      s.phase='intro'
      s.winner=-1
      s.seconds=90
      s.clock=ROUND
      s.players=s.players.map(p=>player(p,p.seat,s.players[1-p.seat],p.wins))
    }
    return
  }
  read(s,a,inputs[0]&127)
  read(s,b,s.cpu?(s.freeze?s.plan:bot(s)):inputs[1]&127)
  if(s.freeze){s.freeze--;return}
  if(a.burstQueued)breakCombo(s,a)
  else if(b.burstQueued)breakCombo(s,b)
  // Keep one clock for the paired animation. A catch earned on the final
  // live tick still reaches its impact, even when the defender breaks late.
  const owner=a.action==='throw'?a:b.action==='throw'?b:null
  if(owner){
    tickThrow(s,owner,owner===a?b:a)
    if(!a.hp||!b.hp)finish(s)
    return
  }
  // Read the pre-step positions for both fighters, especially on a cross-up.
  const ax=a.x,combo=a.combo,gap=stanceGap(a,b)
  advance(s,a,b.x,b.combo,gap)
  advance(s,b,ax,combo,gap)
  separate(a,b)
  const first=contact(a,b),second=contact(b,a)
  if(first)resolve(s,first)
  if(second)resolve(s,second)
  if(first&&second)a.breakable=b.breakable=false
  catchOpponent(s,a,b)
  catchOpponent(s,b,a)
  // A hit on the first wind-up frame can interrupt the cast before the cut.
  if(s.cinematic&&s.players[s.cinematic.seat].action!=='special')s.cinematic=null
  if(a.perfect)a.perfect--
  if(b.perfect)b.perfect--
  if(a.action==='throw'||b.action==='throw')return
  s.seconds=Math.ceil(--s.clock/60)
  if(!a.hp||!b.hp||!s.clock)finish(s)
}
