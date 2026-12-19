import {cityMap,courses,clear,walk,route,ray,clamp,distance,inside,radius,coverHeight} from './map.js'

const TAU=Math.PI*2
export const grenadeFuse=84,blastRadius=156,grenadeRefill=720
export const guns={
  pistol:{name:'Sidearm',mag:12,delay:17,damage:19,speed:900,range:630,spread:.012,load:61},
  smg:{name:'Rapid SMG',mag:30,delay:6,damage:10,speed:1010,range:510,spread:.076,load:82},
  rifle:{name:'Longshot',mag:6,delay:28,damage:41,speed:1370,range:880,spread:.004,load:93},
  scatter:{name:'Scattergun',mag:5,delay:36,damage:16,speed:810,range:325,spread:.115,load:99}
}
const shuffle=(arr,rng)=>{
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1))
    ;[arr[i],arr[j]]=[arr[j],arr[i]]
  }
  return arr
}
const open=(map,x,y)=>x>32&&y>32&&x<map.w-32&&y<map.h-32&&!map.blocks.some(b=>inside(x,y,b,radius+1))
const stats=p=>({x:p.x,y:p.y,index:p.index})
function cue(s,p,type,fields={}){
  const e={...stats(p),type,...fields}
  s.events.push(e)
  s.fx.push({...e,age:0,life:type==='blast'?32:type==='down'?45:type==='pulse'?27:18})
}
export function create({participants,rng,roster,course}){
  const track=Object.hasOwn(courses,course)?courses[course]:courses.city
  const map=cityMap(track.count===24?'metro':track.count===8)
  const used=new Set(participants.map(p=>p.character))
  const pool=shuffle(roster.filter(f=>!used.has(f.id)),rng)
  const names=new Map(roster.map(f=>[f.id,f.shortName||f.name]))
  const rosterSpots=shuffle(map.lots.filter((_,i)=>i%3===0),rng)
  // Keep duos on the same sidewalk. For solo games, start on separate blocks.
  const club=rosterSpots.findIndex(p=>p.club)
  if(club>0)[rosterSpots[0],rosterSpots[club]]=[rosterSpots[club],rosterSpots[0]]
  const players=Array.from({length:track.count},(_,index)=>{
    const member=participants[index],team=track.duos?index>>1:index
    const spawn=rosterSpots[team]
    const side=spawn.x>map.w/2?1:-1
    const character=member?.character??(pool.pop()||roster[index%roster.length]).id
    return {index,team,character,name:names.get(character),skill:member?.skill??.44+.32*rng(),
      x:spawn.x+side*251+(track.duos?(index%2?37:-37):0),y:spawn.y+117,aim:side>0?Math.PI+.53:-.53,
      frags:2,refill:0,throwCd:0,sprint:0,pitch:0,vx:0,vy:0,walk:0,hp:200,maxHp:200,shield:0,kills:0,damage:0,alive:true,
      fire:0,hurt:0,dash:0,dashCd:0,boost:0,charge:52,weapon:'pistol',ammo:12,load:0,cool:0,ai:{wait:0}}
  })
  const center={x:map.w/2,y:map.h/2}
  const ends=map.lots.filter(p=>distance(p,center)<map.h*.42)
  const finish=ends[Math.floor(rng()*ends.length)]
  const loot=[]
  for(const [i,spot] of map.lots.entries()){
    const x=spot.x+(i%3===0?-75:0),y=spot.y+(i%3===0?60:0)
    if(!open(map,x,y))continue
    const type=i%3===0?['scatter','smg','rifle'][Math.floor(rng()*3)]:
      ['med','shield','smg','rifle','med','shield','scatter'][Math.floor(rng()*7)]
    loot.push({x,y,type})
  }
  const limit=track.count===24?170*60:track.count===8?84*60:115*60
  const zone={...center,r:Math.hypot(center.x,center.y),start:Math.hypot(center.x,center.y),
    tx:finish.x,ty:finish.y,phase:0,remaining:Math.ceil(.12*limit/60)}
  return {track,map,players,loot,zone,rng,tick:0,events:[],bullets:[],grenades:[],fx:[],feed:[],seats:participants.length,
    finished:false,ranking:[],champion:null,limit}
}
function enemy(s,p){
  let target=null,best=Infinity
  for(const q of s.players){
    if(!q.alive||q.team===p.team)continue
    const d=distance(p,q)
    if(d<best&&d<890&&clear(s.map,p,q)){best=d;target=q}
  }
  return target
}
function aimAt(p,q,lead){
  const dt=distance(p,q)/guns[p.weapon].speed*lead
  return Math.atan2(q.y-p.y+q.vy*dt,q.x-p.x+q.vx*dt)
}
export function bot(s,i){
  const p=s.players[i],ai=p.ai
  if(!p.alive)return {}
  const z=s.zone
  if(--ai.wait<=0||ai.target&&!ai.target.alive){
    ai.wait=12+Math.floor((1-p.skill)*18)
    ai.target=enemy(s,p)
    const urgent=distance(p,z)>z.r-125
    let goal=urgent?{x:z.tx,y:z.ty}:null
    let best=Infinity
    if(!goal){
      for(const l of s.loot){
        const d=distance(p,l)
        const helpful=l.type==='med'?p.hp<100:l.type==='shield'?p.shield<22:p.weapon==='pistol'
        if(helpful&&d<460&&d<best&&clear(s.map,p,l,radius)){best=d;goal=l}
      }
    }
    if(!goal&&ai.target){
      const a=ai.target,d=distance(p,a)
      const desired=p.weapon==='scatter'?116:p.weapon==='rifle'?397:247
      const k=(i+s.tick/108|0)%2?1:-1
      const angle=Math.atan2(a.y-p.y,a.x-p.x)+k*(d>desired+90?.24:d<desired-50?2.28:1.55)
      goal={x:p.x+140*Math.cos(angle),y:p.y+140*Math.sin(angle)}
      if(!open(s.map,goal.x,goal.y))goal=a
    }
    if(!goal){
      const ally=s.players.find(q=>q!==p&&q.alive&&q.team===p.team)
      if(ally&&distance(p,ally)>405)goal=ally
      else if(s.tick<s.limit*.38){
        // Explore the sidewalks until a contact or the storm redirects us.
        if(!ai.patrol||distance(p,ai.patrol)<95||s.tick>ai.expire){
          ai.patrol=s.map.lots[Math.floor(s.rng()*s.map.lots.length)]
          ai.expire=s.tick+360
        }
        goal=ai.patrol
      }else for(const q of s.players)if(q.alive&&q.team!==p.team){
        const d=distance(q,p)
        if(d<best){best=d;goal=q}
      }
    }
    const waypoint=route(s.map,p,goal||{x:z.tx,y:z.ty})
    const angle=waypoint===goal||distance(p,waypoint)>6?Math.atan2(waypoint.y-p.y,waypoint.x-p.x):s.rng()*TAU
    ai.mx=Math.cos(angle);ai.my=Math.sin(angle)
    ai.error=(s.rng()-.5)*(.59-.49*p.skill)
    ai.fire=s.rng()<.34+.5*p.skill
    ai.evade=(urgent||p.hurt>0)&&s.rng()<p.skill
  }
  const q=ai.target
  const risk=s.grenades.find(g=>g.age>28&&s.players[g.owner].team!==p.team&&distance(g,p)<blastRadius+28)
  if(risk){
    const away=Math.atan2(p.y-risk.y,p.x-risk.x)
    return {mx:Math.cos(away),my:Math.sin(away),aim:p.aim,b:risk.age>57&&p.skill>.6}
  }
  const toss=q&&p.frags&&!p.throwCd&&(s.tick+i*47)%181===0&&distance(p,q)>210&&distance(p,q)<370
  return {mx:ai.mx,my:ai.my,throw:toss,aHeld:q&&ai.fire&&distance(p,q)<guns[p.weapon].range*.94,
    aim:q?aimAt(p,q,.42+p.skill*.44)+ai.error:undefined,b:ai.evade,c:q&&p.charge>=100&&distance(p,q)<202}
}
function damage(s,p,q,amount,kind,source=p){
  if(!q.alive||q.dash>4&&kind!=='zone')return
  const armor=kind==='zone'?0:Math.min(q.shield,amount)
  q.shield-=armor
  const dealt=Math.min(q.hp,amount-armor)
  q.hp-=dealt
  if(p){
    p.damage+=dealt+armor
    p.charge=Math.min(100,p.charge+amount*.33)
    cue(s,p,'hit',{x:q.x,y:q.y,damage:dealt+armor,armor,target:q.index})
  }
  // Preserve the actual incoming trajectory even when the firer moves or
  // changes weapons. Pellets from a single blast
  // can arrive on adjacent ticks. Accumulate without restarting the flinch.
  if(source){
    const bullet=kind==='bullet',d=Math.hypot(q.x-source.x,q.y-source.y)||1
    const fired=bullet?s.tick-source.age:null
    const prior=bullet&&q.impact?.fired===fired&&q.impact.owner===p.index?q.impact:null
    q.impact={tick:prior?.tick??s.tick,owner:p.index,fired,kind,power:amount+(prior?.power||0),armor:armor+(prior?.armor||0),
      dx:bullet?source.dx:(q.x-source.x)/d,dy:bullet?source.dy:(q.y-source.y)/d,
      x:bullet?source.x-q.x:0,y:bullet?source.y-q.y:0,height:bullet?source.height:kind==='blast'?30:54}
  }else q.impact=null
  q.hurt=10
  if(q.hp>0)return
  q.alive=false;q.out=s.tick;q.killer=p?.index??-1
  if(p)p.kills++
  s.feed.unshift({from:p?.name||'The storm',to:q.name,tick:s.tick,by:p?.index,target:q.index})
  s.feed.length=Math.min(s.feed.length,4)
  cue(s,q,'down',{by:q.killer,character:q.character})
  if(kind!=='zone')s.loot.push({x:q.x,y:q.y,dropped:s.tick,type:q.weapon==='pistol'?'med':q.weapon})
}
function fire(s,p,input){
  const gun=guns[p.weapon]
  p.cool=gun.delay;p.fire=6;p.lastShot=s.tick
  if(!--p.ammo)p.load=gun.load
  let yaw=p.aim,pitch=input.pitch??0
  if(input.assist){
    let best=.4
    for(const q of s.players){
      if(q.team===p.team||!q.alive)continue
      const a=aimAt(p,q,.88),diff=Math.abs(Math.atan2(Math.sin(a-p.aim),Math.cos(a-p.aim)))
      if(diff<best&&clear(s.map,p,q,0,77,-18)){best=diff;yaw=a;pitch=Math.atan2(-18,distance(p,q))}
    }
  }
  const n=p.weapon==='scatter'?2:0
  cue(s,p,'gun',{weapon:p.weapon})
  for(let i=-n;i<=n;i++){
    const angle=yaw+gun.spread*(i+(s.rng()-.5)*(n?.28:1))
    const dx=Math.cos(angle),dy=Math.sin(angle)
    s.bullets.push({type:p.weapon,x:p.x,y:p.y,dx,dy,height:input.pitch==null?55:77,slope:Math.tan(pitch),age:0,gun,owner:p.index,left:gun.range})
  }
}
// The same short lob runs at 60 Hz on the server and every peer.
// Trace the arc against cover, then let the grenade settle before detonation.
function toss(s,p){
  p.frags--
  p.refill||=grenadeRefill
  p.throwCd=45
  const range=clamp(301+230*p.pitch,98,455)
  const g={x:p.x,y:p.y,height:62,vx:Math.cos(p.aim)*range/52,vy:Math.sin(p.aim)*range/52,
    vz:3.9,owner:p.index,age:0}
  s.grenades.push(g)
  cue(s,p,'throw')
}
function advanceGrenade(s,g){
  const owner=s.players[g.owner]
  g.age++
  if(!g.resting){
    g.vz-=.25
    const f=ray(s.map,g.x,g.y,g.vx,g.vy,3,g.height)
    if(f<1){
      // Stop just outside a vertical surface. Avoid
      // tunnelling into the wall when a player throws at point blank.
      const travel=Math.max(0,f-.04)
      g.x+=travel*g.vx;g.y+=travel*g.vy
      g.vx*=-.27;g.vy*=-.27
      g.vz=Math.min(0,g.vz)
    }else{
      g.x+=g.vx;g.y+=g.vy
    }
    g.x=clamp(g.x,4,s.map.w-4);g.y=clamp(g.y,4,s.map.h-4)
    // A descending grenade can bounce off a roof and fall over its edge.
    let floor=4
    if(g.vz<0)for(const b of s.map.blocks){
      if(inside(g.x,g.y,b,3))floor=Math.max(floor,coverHeight(b)+4)
    }
    g.height+=g.vz
    if(g.height<=floor){
      g.height=floor
      g.vz=g.vz< -3?-g.vz*.31:0
      g.vx*=.47;g.vy*=.47
      g.resting=g.vz===0
    }
  }
  if(g.age===44||g.age===64||g.age===76)cue(s,owner,'fuse',{x:g.x,y:g.y})
  if(g.age<grenadeFuse)return true
  cue(s,owner,'blast',{x:g.x,y:g.y,height:g.height+5})
  for(const q of s.players){
    if(!q.alive||q.team===owner.team)continue
    const d=distance(g,q)
    // Trace at detonation height so the supporting roof cannot shield everyone.
    if(d<blastRadius&&clear(s.map,g,q,0,g.height+5))
      damage(s,owner,q,Math.round(118-96*d/blastRadius),'blast',g)
  }
  return false
}
function updatePlayer(s,p,input){
  if(p.refill&&!--p.refill){
    if(++p.frags<2)p.refill=grenadeRefill
  }
  for(const k of ['throwCd','cool','fire','hurt','dash','dashCd','boost'])if(p[k])p[k]--
  if(p.load&&!--p.load)p.ammo=guns[p.weapon].mag
  p.charge=Math.min(100,p.charge+.055)
  if(input.pitch!==undefined)p.pitch=input.pitch
  const l=Math.max(1,Math.hypot(input.mx||0,input.my||0))
  const mx=(input.mx||0)/l,my=(input.my||0)/l
  if(input.b&&!p.dashCd){
    p.dash=10;p.dashCd=126
    p.vx=(mx||my?mx:Math.cos(input.aim??p.aim))*666
    p.vy=(mx||my?my:Math.sin(input.aim??p.aim))*666
    cue(s,p,'dash')
  }
  if(!p.dash){
    // Full stick or sustained keys trigger a sprint after a short run-up.
    p.sprint=!input.aHeld&&!input.a&&!input.throw&&Math.hypot(mx,my)>.95?
      Math.min(36,p.sprint+1):0
    const speed=input.aHeld?182:225+75*Math.max(0,(p.sprint-18)/18)
    p.vx=mx*speed;p.vy=my*speed
  }
  walk(s.map,p,p.vx/60,p.vy/60)
  if(input.aim!==undefined)p.aim=input.aim
  else if(input.aHeld||input.a){
    const q=enemy(s,p)
    if(q)p.aim=aimAt(p,q,.86)
    else if(mx||my)p.aim=Math.atan2(my,mx)
  }else if(mx||my)p.aim=Math.atan2(my,mx)
  if(input.throw&&p.frags&&!p.throwCd&&!p.dash)toss(s,p)
  if(input.c&&p.charge>=100){
    p.charge=0
    cue(s,p,'pulse')
    for(const q of s.players)if(q.alive&&q.team!==p.team&&distance(p,q)<218&&clear(s.map,p,q)){
      damage(s,p,q,50,'pulse')
      const a=Math.atan2(q.y-p.y,q.x-p.x)
      for(let i=0;i<6;i++)walk(s.map,q,Math.cos(a)*11,Math.sin(a)*11)
    }
  }
  if((input.aHeld||input.a)&&p.throwCd<=31&&!p.cool&&!p.load&&!p.dash)fire(s,p,input)
  for(let i=s.loot.length-1;i>=0;i--){
    const l=s.loot[i]
    if(Math.abs(p.x-l.x)>39||distance(p,l)>39||!clear(s.map,p,l))continue
    if(l.type==='med'){
      if(p.hp===p.maxHp)continue
      p.hp=Math.min(p.maxHp,p.hp+55)
    }else if(l.type==='shield'){
      if(p.shield>=50)continue
      p.shield=50
    }else{
      p.weapon=l.type;p.ammo=guns[p.weapon].mag;p.load=0
    }
    p.bonus=l.type;p.boost=72
    cue(s,p,'pickup')
    s.loot.splice(i,1)
    break
  }
}
function advanceBullet(s,b){
  const p=s.players[b.owner]
  // Sweep the first shot from the grip, so firing into nearby cover cannot
  // teleport a round through it. Always test the nearest intersection first.
  const len=Math.min(b.left,b.gun.speed/60+(b.age===0?48:0))
  let reach=ray(s.map,b.x,b.y,b.dx*len,b.dy*len,0,b.height,b.slope*len)*len
  if(b.slope<0)reach=Math.min(reach,-b.height/b.slope)
  let target
  for(const q of s.players){
    if(!q.alive||q.team===p.team||q.dash>4)continue
    const dx=q.x-b.x,dy=q.y-b.y
    const along=dx*b.dx+dy*b.dy,across=dx*b.dy-dy*b.dx
    if(Math.abs(across)>23||along<0)continue
    const hit=Math.max(0,along-Math.sqrt(Math.max(0,529-across*across)))
    const h=b.height+b.slope*hit
    if(h>=0&&h<=94&&hit<reach){target=q;reach=hit}
  }
  b.x+=reach*b.dx;b.y+=reach*b.dy;b.height+=reach*b.slope;b.left-=reach;b.age++
  if(target)damage(s,p,target,b.gun.damage,'bullet',b)
  else if(reach<len)cue(s,p,'wall',{x:b.x,y:b.y,height:b.height})
  return reach===len&&b.left>0
}
function finish(s){
  s.finished=true
  const order=[...s.players].sort((a,b)=>Number(b.alive)-Number(a.alive)||(b.out||0)-(a.out||0)||b.kills-a.kills||b.hp-a.hp||b.damage-a.damage||a.index-b.index)
  const teams=[...new Set(order.map(p=>p.team))]
  for(const p of order)p.place=teams.indexOf(p.team)+1
  s.champion=order[0].character
  s.winners=order.filter(p=>p.place===1).map(p=>p.index)
  const seats=order.filter(p=>p.index<s.seats).sort((a,b)=>a.place-b.place)
  const placed=[...new Set(seats.map(p=>p.place))]
  s.ranking=seats.map(p=>({index:p.index,place:placed.indexOf(p.place)+1,stat:p.kills+(p.kills===1?' KO · ':' KOs · ')+p.damage+' damage',overall:p.place}))
}
export function step(s,inputs){
  if(s.finished)return
  s.tick++
  for(const f of s.fx)f.age++
  s.fx=s.fx.filter(f=>f.age<f.life)
  const z=s.zone,progress=s.tick/s.limit
  const phase=progress<.12?0:progress<.39?1:progress<.50?2:progress<.76?3:progress<.82?4:5
  if(phase!==z.phase){z.phase=phase;cue(s,{...z,index:-1},'zone')}
  const t=clamp((progress-.12)/.27,0,1)*.49+clamp((progress-.5)/.26,0,1)*.33+clamp((progress-.82)/.18,0,1)*.18
  z.x=s.map.w*.5*(1-t)+z.tx*t;z.y=s.map.h*.5*(1-t)+z.ty*t
  z.r=z.start*(1-t)
  z.remaining=Math.ceil((([.12,.39,.5,.76,.82,1][phase])*s.limit-s.tick)/60)
  const live=s.players.filter(p=>p.alive)
  for(const p of live){
    if(!p.alive)continue
    updatePlayer(s,p,inputs[p.index]??bot(s,p.index))
    if(distance(p,z)>z.r&&s.tick%20===0)damage(s,null,p,phase===5?13:6,'zone')
  }
  for(const p of live)for(const q of live){
    if(!p.alive||!q.alive||p.index>=q.index)continue
    const d=distance(p,q)
    if(d>=48)continue
    const k=(48-d)*.5,dx=d?(q.x-p.x)*k/d:k,dy=d?(q.y-p.y)*k/d:0
    walk(s.map,p,-dx,-dy);walk(s.map,q,dx,dy)
  }
  s.grenades=s.grenades.filter(g=>advanceGrenade(s,g))
  s.bullets=s.bullets.filter(b=>advanceBullet(s,b))
  const teams=new Set(s.players.filter(p=>p.alive).map(p=>p.team))
  if(teams.size<=1||s.tick>=s.limit)finish(s)
}
