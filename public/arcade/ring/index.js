import {draw as canvasRing} from './view.js'
import {loadStands} from './venue.js'
import {strideLength} from './footwork.js'

let stage,loading
export async function loadRing(lineup){
  loading??=Promise.all([loadStands(),import('./ringside.js')]).then(([,mod])=>{stage=mod})
    .catch(()=>{loading=null})
  await loading
  await stage?.warmCels(lineup)
}
export function ringSound(ac){return stage?.createRingAudio(ac)}
export function releaseRing(){stage?.releaseRing()}
function draw(g,s){
  if(!stage?.drawShow(g,s))canvasRing(g,s)
}

const duration=100, edge=445, depth=155
// Standing guards span about 150 mat units. Leave a little extra reach for
// a moving target during the jab's wind-up and a narrower window for a tie-up.
const stance=154, grabRange=173, pinRange=187, punchRange=192, rushRange=173
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
// Keep state math identical in V8, WebKit and Firefox. Trigonometry lives in the renderer.
const length=(x,y)=>Math.sqrt(x*x+y*y)
const distance=(a,b)=>length(a.x-b.x,1.35*(a.z-b.z))
const direction=(a,b)=>Math.sign(b.x-a.x)||a.face
const attached=p=>p.other!==null
const free=p=>p.action==='ready'
const trio=['Belly to belly','Snap suplex','Powerbomb']
const countTime=2.16
// Briefly opening the escape window before the referee's hand lands rewards
// rhythm. Read the coverer's clock, shared with the visible countdown.
export const countBeat=p=>clamp(p.elapsed/(countTime/3)-p.count,0,1)

function enter(p,action,other=null) {
  p.action=action
  p.elapsed=0
  p.other=other?.index??null
  p.vx=0
  p.vz=0
}
function mark(s,p,word,style='hit',where=p) {
  s.effects.push({x:where.x,z:where.z,index:p.index,style,word,life:0})
  const type=({save:'escape',throw:'jump',rebound:'jump',count:word==='3'?'ko':'pin'})[style]||
    (style==='hit'&&word?'slam':style)
  s.events.push({type,style,word,index:p.index,x:640+where.x})
}
function closest(s,p,test) {
  let best,score=Infinity
  for(const q of s.players) {
    if(q===p||!test(q))continue
    const cost=distance(p,q)
    if(cost<score){score=cost;best=q}
  }
  return best
}
function vulnerable(q){
  return !['down','pinned','thrown','toss','grabbed','clutch','stand'].includes(q.action)
}
function fall(q,speed) {
  if(q.action!=='pinned')q.proneFace=q.action==='thrown'?-q.face:q.face
  q.landed=q.action==='thrown'||q.action==='pinned'
  enter(q,'down')
  q.vx=speed
  q.downFor=2.35+(100-q.hp)*.013
}
function damage(p,q,n) {
  p.damage+=n
  q.hp=Math.max(0,q.hp-n)
  p.hype=Math.min(100,p.hype+n*1.5)
  q.hype=Math.min(100,q.hype+n*.55)
}
function hit(s,p,q,charge,dive=false) {
  const d=direction(p,q)
  if(q.action==='pin'){
    const saved=s.players[q.other]
    fall(saved,-saved.face*335)
    saved.downFor=2.85
    mark(s,p,'SAVE!','save',saved)
  }
  damage(p,q,dive?18:charge?12:5)
  q.face=-d
  if(charge||q.hp<=12||Math.abs(q.x)>edge-32) fall(q,d*(charge?540:190))
  else {enter(q,'stun');q.vx=d*245}
  mark(s,p,dive?'FLYING ELBOW!':charge?'CLOTHESLINE!':'','hit',q)
}
function grapple(s,p,q){
  p.face=direction(p,q)
  q.face=-p.face
  p.z=q.z=(q.z+p.z)/2
  // Join the hands at the centre, keeping both heads and torsos apart.
  const shift=p.face*58
  const cx=clamp((q.x+p.x)/2,-edge+58,edge-58)
  p.x=cx-shift
  q.x=cx+shift
  enter(p,'clutch',q)
  enter(q,'grabbed',p)
  p.finisher=p.hype>=100
  const zac=p.character==='zac-amico'
  p.midnight=zac&&(p.finisher||p.throws%2===0)
  p.style=zac?Number(p.midnight):p.finisher?2:(p.throws+p.styleSeed)%2
  if(p.finisher)p.hype=0
}
function throwOver(s,p,q){
  enter(p,'toss',q)
  enter(q,'thrown',p)
  q.start=q.x
  const landing=p.finisher?stance:stance+12
  if(Math.abs(p.x-p.face*landing)>edge){
    p.face*=-1
    q.face=-p.face
  }
  q.end=p.x-p.face*landing
  mark(s,p,p.finisher||p.midnight?p.signature:trio[p.style],'throw')
}
function cover(s,p,q){
  p.coverFromX=p.x;p.coverFromZ=p.z
  p.face=direction(p,q)
  p.x=clamp(q.x-22*p.face,-edge,edge)
  p.z=q.z
  enter(p,'pin',q)
  enter(q,'pinned',p)
  q.taps=0
  q.needed=3+Math.floor((100-q.hp)*.11)
  q.lastTap=-1
  q.timedAt=-1
  p.count=0
  mark(s,p,'COVER!','pin')
}
function finish(s,p=null){
  s.finished=true
  s.winner=p?.index??null
  const rank=q=>q.damage+q.hp+q.throws*3+(q===p?100000:0)
  const rows=[...s.players].sort((a,b)=>rank(b)-rank(a))
  let place=1
  s.ranking=rows.map((q,i)=>{
    if(i&&rank(q)!==rank(rows[i-1]))place=i+1
    return {index:q.index,place,stat:q===p?'Won by pinfall':(q.damage+' damage · '+q.throws+' slams')}
  })
}
function control(s,p,input,dt){
  const mx=clamp(input.mx||0,-1,1),my=clamp(input.my||0,-1,1)
  const len=Math.max(1,length(mx,my))
  p.vx=mx*288/len;p.vz=my*205/len
  p.x+=p.vx*dt;p.z+=p.vz*dt
  const q=closest(s,p,q=>vulnerable(q)||q.action==='down')
  if(q)p.face=direction(p,q)
  else if(mx)p.face=Math.sign(mx)
  if(input.b) {
    const victim=closest(s,p,q=>q.action==='down'&&q.elapsed>.18)
    const other=closest(s,p,q=>vulnerable(q)&&q.action!=='pin')
    if(victim&&distance(p,victim)<pinRange)cover(s,p,victim)
    else if(other&&distance(p,other)<grabRange)grapple(s,p,other)
    else enter(p,'miss')
  } else if(input.a){
    enter(p,'strike')
    p.landed=false
  } else if(input.c&&p.cool<=0){
    p.cool=4.4
    p.launch=false
    enter(p,'ropes')
    p.face=Math.abs(mx)>.25?Math.sign(mx):p.x>=0?1:-1
    // A crowd can block the lane short of the ropes. Turn back if the
    // expected arrival time passes instead of sprinting in place.
    p.runUntil=(edge-p.x*p.face)/680+.15
  }
}
function update(s,p,input,dt){
  const q=s.players[p.other], t=p.elapsed
  switch(p.action){
    case 'ready': control(s,p,input,dt); break
    case 'miss': if(t>.32)enter(p,'ready');break
    case 'strike':
      if(!p.landed&&t>=.105) {
        p.landed=true
        const victim=closest(s,p,vulnerable)
        if(victim&&distance(p,victim)<punchRange) {
          p.face=direction(p,victim)
          hit(s,p,victim,false)
        }
      }
      if(t>=.395)enter(p,'ready')
      break
    case 'ropes':
      if(input.a)p.launch=true
      p.x+=p.face*680*dt
      p.z+=(input.my||0)*196*dt
      if(p.x*p.face>=edge||t>=p.runUntil){
        p.face*=-1
        enter(p,'rush')
        p.runUntil=(edge-p.x*p.face)/780+.15
        mark(s,p,'','rebound')
      }
      break
    case 'rush':{
      if(p.launch||input.a){
        enter(p,'dive')
        mark(s,p,'OFF THE ROPES','throw')
        break
      }
      p.x+=p.face*780*dt
      p.z+=(input.my||0)*230*dt
      const victim=closest(s,p,q=>vulnerable(q)&&(q.x-p.x)*p.face>=-12)
      if(victim&&distance(victim,p)<rushRange){
        hit(s,p,victim,true)
        enter(p,'miss')
      }else if(p.x*p.face>=edge||t>=p.runUntil)enter(p,'ready')
      break
    }
    case 'dive':{
      p.x+=p.face*735*dt
      p.z+=(input.my||0)*120*dt
      const victim=closest(s,p,q=>vulnerable(q)&&(q.x-p.x)*p.face>0)
      if(t>=.25&&victim&&distance(victim,p)<192){
        hit(s,p,victim,true,true)
        p.impactTime=t
        enter(p,'brace')
      }else if(t>=.64){
        fall(p,p.face*174)
        p.downFor=1.13
        mark(s,p,'MISSED!','hit')
      }
      break
    }
    case 'brace':if(t>=.29)enter(p,'ready');break
    case 'clutch':if(t>=.55)throwOver(s,p,q);break
    case 'grabbed':
      if(t>=.065&&input.c&&p.counter<=0){
        p.counter=4.5
        damage(p,q,4)
        enter(q,'stun');q.vx=direction(p,q)*420
        enter(p,'ready')
        mark(s,p,'REVERSED!','save')
      }
      break
    case 'toss':{
      const u=Math.min(1,t/.72)
      q.x=q.start+(q.end-q.start)*u*u*(3-2*u)
      if(u>=1){
        q.face=direction(q,p)
        p.face=-q.face
        damage(p,q,p.finisher?24:14)
        p.throws++
        p.recoverFrom=q.index
        fall(q,p.face*50)
        enter(p,'recover')
        mark(s,p,p.finisher?'FINISHER!':'SLAM!','hit',q)
      }
      break
    }
    case 'stun':
    case 'down':
      p.x+=p.vx*dt
      p.vx*=1/(1+dt*(6+18*dt))
      if(p.action==='stun'&&t>=.25)enter(p,'ready')
      if(p.action==='down'&&t>=p.downFor)enter(p,'stand')
      break
    case 'stand': if(t>=.34)enter(p,'ready');break
    case 'recover':if(t>=.29)enter(p,'ready');break
    case 'pin':
      if(t+1e-8>=(p.count+1)*countTime/3){
        p.count++
        mark(s,p,String(p.count),'count')
        if(p.count===3)finish(s,p)
      }
      break
    case 'pinned':
      if(input.a&&t-p.lastTap>=.085){
        p.lastTap=t
        const timed=countBeat(q)>=.77&&p.timedAt!==q.count
        if(timed){
          p.timedAt=q.count
          p.hype=Math.min(100,p.hype+8)
          s.events.push({type:'bonus',index:p.index,x:640+p.x})
        }
        p.taps=Math.min(p.needed,p.taps+(timed?2:1))
        if(p.taps>=p.needed){
          mark(s,p,'KICK OUT!','save')
          enter(q,'stun')
          q.vx=-q.face*460
          enter(p,'stand')
        }
      }
      break
  }
}

// A lock is one movable body to anyone outside it. Keep both participants
// together, including the start and end of a throw currently in flight.
function displace(s,p,x,z) {
  const q=s.players[p.other]
  if(q){
    x=clamp(x,-edge-Math.min(p.x,q.x),edge-Math.max(p.x,q.x))
    q.x+=x
    const tossed=p.action==='thrown'?p:q.action==='thrown'?q:null
    if(tossed){
      tossed.start+=x
      tossed.end=clamp(tossed.end+x,-edge,edge)
    }
  }
  p.x=clamp(p.x+x,-edge,edge)
  p.z=clamp(p.z+z,-depth,depth)
  if(q)q.z=p.z
}

function separate(s){
  // Resolve in the same elliptical coordinates as attacks. A purely
  // horizontal shove cannot separate opponents lined up along the ropes.
  // Multiple passes transfer pressure through crowds and into a free lane.
  for(let pass=0;pass<24;pass++){
    let moved=false
    for(const p of s.players)for(const q of s.players){
      if(p.index>=q.index||p.other===q.index)continue
      const d=distance(p,q)
      if(d>=stance-.01)continue
      const dx=d?(q.x-p.x)/d:1, dz=d?(q.z-p.z)/d:0
      const weight=attached(p)===attached(q)?.5:attached(p)?.25:.75
      const push=stance-d
      displace(s,p,-dx*push*weight,-dz*push*weight)
      displace(s,q,dx*push*(1-weight),dz*push*(1-weight))
      moved=true
    }
    if(!moved)break
  }
}

function step(s,inputs,dt) {
  if(s.finished)return
  s.t+=dt
  s.tick++
  s.effects=s.effects.filter(e=>(e.life+=dt)<.75)
  for(const p of s.players){
    p.lastX=p.x;p.lastZ=p.z
    p.elapsed+=dt
    p.trail=Math.max(p.hp,(p.trail??p.hp)-dt*35)
    p.cool=Math.max(0,p.cool-dt)
    p.counter=Math.max(0,p.counter-dt)
  }
  // Rotating priority for simultaneous actions.
  for(let k=0;k<s.players.length;k++) {
    const p=s.players[(s.tick+k)%s.players.length]
    update(s,p,inputs[p.index]||{},dt)
    p.x=clamp(p.x,-edge,edge);p.z=clamp(p.z,-depth,depth)
    if(s.finished)break
  }
  separate(s)
  // Phase follows actual travel after collisions. Replays and spectators see
  // the same planted foot, even when the stick is held against a turnbuckle.
  for(const p of s.players){
    const running=p.action==='ropes'||p.action==='rush'
    const dx=(p.x-p.lastX)*.0096,dz=(p.z-p.lastZ)*.014
    const dist=running||free(p)&&(p.vx||p.vz)?length(dx,dz):0
    const speed=dist/dt,weight=Math.min(1,dt*15)
    p.drive+=(Math.min(1,speed/2.6)-p.drive)*weight
    if(dist>.0001){
      const mix=p.drive<.3?1:weight
      p.travelX+=(dx/dist-p.travelX)*mix
      p.travelZ+=(dz/dist-p.travelZ)*mix
      p.stride+=dist/strideLength(p)
    }
  }
  if(!s.finished&&s.t>=duration-1e-8)finish(s)
}

function bot(s,index,dt){
  const p=s.players[index], ai=p.ai, level=p.skill??.55
  const chance=()=>s.rng()
  ai.delay-=dt
  if(p.action==='rush'&&p.elapsed===0){
    const q=closest(s,p,q=>vulnerable(q)&&Math.abs(q.z-p.z)<64)
    if(q&&distance(p,q)<584&&chance()<level*.56)return {a:true}
  }
  if(p.action==='pinned'){
    if(ai.delay<=0) {
      ai.delay=.33-.15*level+chance()*.035
      return {a:true}
    }
    return {}
  }
  if(p.action==='grabbed'){
    if(p.elapsed>.425-.24*level&&ai.checked!==s.tick-Math.round(p.elapsed*60)){
      ai.checked=s.tick-Math.round(p.elapsed*60)
      return {c:chance()<level*.64}
    }
    return {}
  }
  const rival=closest(s,p,q=>q.action==='pin')
  const down=closest(s,p,q=>q.action==='down')
  const victim=rival||down||closest(s,p,vulnerable)
  if(!victim)return {}
  const x=victim.x-p.x, z=victim.z-p.z
  const d=distance(p,victim)
  const walk={mx:clamp(x/37,-1,1),my:clamp(z/28,-1,1)}
  if(!free(p))return walk
  if(ai.delay>0)return d>stance+5?walk:{}
  ai.delay=.19+chance()*.12-level*.135
  if(down&&!rival&&d<pinRange-6&&down.elapsed>.2)return {b:true}
  if(rival&&d<punchRange&&chance()<.35+level*.56)return {a:true}
  if(d<grabRange-4&&chance()<.61+level*.35)return chance()<.68?{b:true}:{a:true}
  if(d<punchRange-5&&chance()<level*.4)return {a:true}
  if(d>punchRange+94&&Math.abs(z)<82&&p.cool<=0&&chance()<.37)return {c:true}
  return walk
}

function create({participants,rng,roster}){
  const lineup=participants.length===2?[[-255,0],[255,0]]:
    participants.length===3?[[-265,-54],[265,-54],[0,116]]:[[-283,-95],[283,-95],[-249,102],[249,102]]
  const players=participants.map((p,i)=>{
    const f=roster.find(f=>f.id===p.character)
    const [x,z]=lineup[i]
    const styleSeed=[...f.id].reduce((a,b)=>a+b.charCodeAt(0),0)%2
    return {...p,index:i,x,z,vx:0,vz:0,face:x>0?-1:1,action:'ready',elapsed:0,other:null,
      stride:0,drive:0,travelX:0,travelZ:0,
      cool:0,counter:0,hp:100,hype:0,damage:0,throws:0,styleSeed,name:f.name,
      signature:f.move?.name||'Showstopper',ai:{delay:rng()*.48}}
  })
  return {players,t:0,tick:0,rng,effects:[],events:[],finished:false,ranking:null}
}
export const games=[{
  id:'wrestling',name:'The Last Laugh',host:null,
  blurb:'A ringside seat under the lights. Throw a rival over your shoulder, break up a pin or turn the tables with a last-second reversal.',
  howTo:[
    'B grabs a rival. C reverses a grab or runs the ropes. Tap A on the run for a flying elbow. Miss and you can be pinned.',
    'B pins a fallen rival. Tap A to escape. Hit the gold beat for a double tap and extra hype.',
    'First pin wins! At the bell, damage, slams and remaining health decide.'
  ],
  controls:{move:'Move',a:'Strike / tap to escape',b:'Grapple / pin',c:'Run ropes / reverse'},
  layout:'ffa',minPlayers:2,maxPlayers:4,duration,create,step,bot,draw
}]
