import {courses,here,laps,lanes} from './courses.js'
import {draw} from './view.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const duration=180
function create({participants,rng,course}){
  const track=courses[course]??courses.sunset
  const players=participants.map(({index,character,skill})=>({
    index,character,skill,x:(index%2?1:-1)*2.25,z:Math.floor(index/2)*4-4,
    speed:0,vx:0,boost:0,drift:0,turn:0,crash:0,shield:0,notice:'',ttl:0,
    item:null,place:1,finished:0,pad:-1,delay:0,lap:1,
    draft:0,braking:false,lapStart:0,best:0,split:0,splitTTL:0,
    yaw:0
  }))
  return {track,players,rng,tick:0,events:[],spills:[],until:duration*60}
}
function note(s,p,text,type){
  p.notice=text
  p.ttl=52
  s.events.push({type,index:p.index})
}
function boost(s,p,label,frames){
  p.boost=Math.max(p.boost,frames)
  p.draft=0
  note(s,p,label,'boost')
}
function stun(s,p,message){
  if(p.shield){p.shield=0;note(s,p,'BLOCKED!','coin');return}
  p.speed*=.52
  p.boost=p.drift=p.draft=0
  p.crash=32
  note(s,p,message,'splat')
}
function use(s,p){
  switch(p.item){
    case 'Encore': boost(s,p,'ENCORE!',100);break
    case 'VIP': p.shield=380;note(s,p,'VIP SHIELD','bonus');break
    case 'Soda':
      s.spills.push({z:p.z-2.5,x:p.x,ttl:540})
      note(s,p,'SODA SPILL','throw')
      break
    case 'Heckle': {
      const target=s.players.filter(q=>q!==p&&!q.finished&&q.z>=p.z).sort((a,b)=>a.z-b.z)[0]
      if(target){stun(s,target,'BOOO!');note(s,p,'HECKLED P'+(target.index+1),'hit')}
      else boost(s,p,'ENCORE!',52)
    }
  }
  p.item=null
}
function drive(s,p,input,dt){
  const {track}=s
  if(p.finished)return
  for(const key of ['boost','shield','crash','ttl','delay','splitTTL'])if(p[key])p[key]--
  const bend=here(track,p.z).bend
  const edge=Math.abs(p.x)>6.1
  const mx=p.crash?0:input.mx
  if(input.b&&p.item&&!p.crash)use(s,p)
  p.braking=input.my>0
  const slide=input.aHeld&&!p.crash&&!edge&&!p.braking&&p.speed>16
  if(slide&&mx*bend>.003)p.drift=Math.min(65,p.drift+1)
  if(!slide&&p.drift){
    if(p.drift>=22&&!edge&&!p.braking){
      const perfect=p.drift>=46
      boost(s,p,perfect?'SUPER DRIFT':'DRIFT BOOST',perfect?105:48+p.drift-22)
    }
    p.drift=0
  }
  const target=p.braking?12:edge?22:p.boost?52:slide?35:38
  const speed=target*(input.pace??1)
  p.speed+=clamp(speed-p.speed,-(edge?44:32)*dt,(p.boost?48:15)*dt)
  p.turn+=(mx-p.turn)*.17
  p.yaw+=((slide?Math.sign(bend):0)-p.yaw)*.12
  const centrifugal=clamp(bend*p.speed*p.speed*.17,-8,8)
  p.vx+=((mx*(slide?12:10.4)-centrifugal)-p.vx)*(slide?.085:.17)
  p.x+=p.vx*dt
  if(Math.abs(p.x)>6.65){p.x=Math.sign(p.x)*6.65;p.vx=0}
  const before=p.z
  // Drivers on the inside of a bend travel less distance per metre of track.
  p.z+=p.speed*dt/clamp(1-bend*p.x,.91,1.09)
  const lap=Math.floor(p.z/track.size)
  const progress=p.z-lap*track.size
  if(lap>=p.lap){
    const cross=s.tick-progress/(p.z-before)
    p.split=cross-p.lapStart
    p.lapStart=cross
    if(!p.best||p.split<p.best)p.best=p.split
    p.splitTTL=116
  }
  for(const m of track.marks){
    if(m.type==='ticket'&&before<lap*track.size+m.z&&progress>=m.z&&!p.item&&lanes.some(x=>Math.abs(p.x-x)<1.32)){
      const pool=s.players.length===1?['Encore']:p.place===1?['Soda','VIP','Encore']:['Encore','Heckle','Heckle','VIP']
      p.item=pool[Math.floor(s.rng()*pool.length)]
      note(s,p,p.item.toUpperCase(),'pickup')
    }
    if(m.type==='pad'&&progress>=m.z&&progress<m.z+6&&Math.abs(p.x-m.x)<1.55&&p.pad!==lap*track.size+m.z){
      p.pad=lap*track.size+m.z
      boost(s,p,'TURBO!',65)
    }
  }
  for(const spill of s.spills){
    if(!spill.ttl||p.crash)continue
    const gap=spill.z-p.z-Math.round((spill.z-p.z)/track.size)*track.size
    if(Math.abs(gap)<1.5&&Math.abs(spill.x-p.x)<1.65){spill.ttl=0;stun(s,p,'SLIPPED!')}
  }
  if(lap>=laps){
    p.finished=s.tick-(p.z-laps*track.size)/(p.z-before)
    s.until=Math.min(s.until,s.tick+12*60)
    note(s,p,'FINISH!','finish')
  }else if(lap>=p.lap){
    p.lap=lap+1
    note(s,p,p.lap===laps?'FINAL LAP':'LAP '+p.lap,'bell')
  }
}
function step(s,inputs,dt){
  s.tick++
  s.spills=s.spills.filter(m=>--m.ttl>0)
  // Check the wake against one snapshot before any kart moves. A short
  // correction costs charge without losing the whole overtaking window.
  for(const p of s.players){
    if(p.finished||p.crash||p.boost||p.speed<24||inputs[p.index].my>0||Math.abs(p.x)>6.1){
      p.draft=0
      continue
    }
    const following=s.players.some(q=>!q.finished&&!q.crash&&q.speed>20&&
      q.z-p.z>2.4&&q.z-p.z<14&&Math.abs(p.x-q.x)<1.45)
    p.draft=following?p.draft+1:Math.max(0,p.draft-2)
    if(p.draft===42)boost(s,p,'SLIPSTREAM!',54)
  }
  for(const p of s.players)drive(s,p,inputs[p.index],dt)
  for(const p of s.players)for(const q of s.players){
    if(q.index<=p.index||p.finished||q.finished||Math.abs(p.z-q.z)>2.4||Math.abs(p.x-q.x)>1.87)continue
    const dir=Math.sign(q.x-p.x)||1
    const push=(1.88-Math.abs(p.x-q.x))/2
    p.x=clamp(p.x-dir*push,-6.65,6.65)
    q.x=clamp(q.x+dir*push,-6.65,6.65)
    if(!p.delay&&!q.delay){
      p.vx-=dir*4;q.vx+=dir*4
      p.delay=q.delay=22
      s.events.push({type:'bump'})
    }
  }
  const order=[...s.players].sort((p,q)=>(p.finished||Infinity)-(q.finished||Infinity)||q.z-p.z||p.index-q.index)
  order.forEach((p,i)=>p.place=i+1)
  if(s.tick>=s.until||order.at(-1).finished){
    s.finished=true
    s.ranking=order.map(({index,place,z,finished})=>({index,place,
      stat:finished?(finished/60).toFixed(2)+' s':Math.floor(z/(s.track.size*laps)*100)+'%'}))
  }
}
function bot(s,i){
  const p=s.players[i],skill=p.skill??.62
  const t=s.track
  const bend=here(t,p.z+4).bend
  const m=t.marks.find(m=>m.z>p.z%t.size)
  let aim=(i%2?1:-1)*(1+i*.43)
  if(m&&m.z-p.z%t.size<18+skill*27){
    if(m.type==='pad'&&skill>.35)aim=m.x
    else if(m.type==='ticket'&&!p.item)aim=lanes[(i+p.lap)%3]
  }
  const gap=aim-p.x-.07*p.vx+bend*140*skill
  return {mx:Math.abs(gap)<.26?0:Math.sign(gap),my:0,
    aHeld:skill>.5&&Math.abs(bend)>.006&&p.drift<(skill>.78?46:32)&&!p.boost,
    b:!!p.item&&s.tick%Math.round(104-skill*87)===0,pace:.79+.225*skill}
}

export const kart={id:'kart',name:'Punchline Circuit',layout:'ffa',minPlayers:1,maxPlayers:4,duration,courses,
  blurb:'Three laps on Sunset Strip or Neon Narrows. Encore boosts your speed, VIP blocks a hit, Soda leaves a slick and Heckle rattles the rival ahead.',
  howTo:['Steer left or right. Down brakes. Hold A while turning and release on gold for boost or pink for super drift.',
    'Follow close behind for a slipstream. Hit arrows for turbo. Collect tickets and press B to use the item.'],
  controls:{move:'Steer / brake',a:'Drift',b:'Item'},create,step,bot,draw}
