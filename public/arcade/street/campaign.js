// Campaign state runs at 60 Hz in both the room and browser. Keep choice
// deadlines, hazard lanes and pickups here, separate from visual animation.
export const BLOCK=2560
export const BREAK=210
export const chapters=[
  {title:'OPEN MIC',city:'GREENWICH VILLAGE',objective:'Clear the sidewalk. Hold A for a combo.',waves:[['heckler','heckler','filmer'],['heckler','stag','heckler']]},
  {title:'NO PHONES',city:'GRAMERCY PARK',objective:'Dodge red camera zones or jump the flash.',waves:[['filmer','heckler'],['filmer','filmer','heckler']]},
  {title:'WEDDING CRASHERS',city:'EAST AUSTIN',objective:'Jump the groom’s charge, then hit him as he recovers.',waves:[['stag','heckler','stag'],['stag','heckler','filmer']]},
  {title:'ONE STAR',city:'SUNSET STRIP',objective:'Strike incoming reviews to send them back.',waves:[['critic','heckler'],['critic','critic','stag']]},
  {title:'THE PAYBACK',city:'SIXTH STREET',objective:'Jump the shockwaves. Collect your missing pay.',waves:[['critic','stag','filmer','heckler'],['booker','filmer','heckler','critic']]}
]
export const perks=[
  {key:'A',label:'RECOVER',note:'+45 health',color:'#62efaf'},
  {key:'B',label:'ENCORE',note:'Full special meter',color:'#4fd7ff'},
  {key:'C',label:'BOX OFFICE',note:'+1,500 points',color:'#ffce49'}
]
export function spotlight(s,kind,x,y,gain=0){
  s.accents.push({kind,x,y,gain,age:0})
}
export function clearClub(s){
  s.breakTime=BREAK
  s.effects=[];s.traps=[];s.accents=[];s.drops=[];s.banner=0
  s.stageScore=s.players.reduce((n,p)=>n+p.points-p.entry,0)
  s.star=s.players.reduce((a,b)=>a.points-a.entry>=b.points-b.entry?a:b)
  s.streak=s.streakTime=0;s.multiplier=1
  for(const p of s.players)p.perk=p.hp<p.max*.64?0:1
  s.events.push({type:'win',x:640})
}
export function intermission(s,inputs){
  for(const p of s.players){
    const i=inputs[p.index]
    if(s.breakTime<BREAK-12&&(i.a||i.b||i.c)){
      p.perk=i.a?0:i.b?1:2
      s.events.push({type:'pickup',x:p.x-s.camera})
    }
  }
  if(--s.breakTime)return
  s.go=true
  for(const p of s.players){
    // Cut from the reward card to an open formation. Keep enough room
    // behind the lead runner for a fourth seat at the camera's left edge.
    p.x=s.camera+581-p.index*151
    p.y=[540,635,488,610][p.index]
    p.dir=1
    p.hp=Math.min(p.max,Math.max(38,p.hp+16)+(p.perk===0?45:0))
    p.energy=p.perk===1?100:Math.min(100,p.energy+15)
    if(p.perk===2)p.points+=1500
    Object.assign(p,{revive:0,lock:0,age:0,length:1,buffer:0,combo:0,chain:0,z:0,vz:0,vx:0,action:'idle',inv:45,stunnedBy:null})
  }
  // Each crossing has its own line through the hazards. Players can still
  // bypass tickets, or split up and collect them together for a full set.
  const lanes=[[0,1,2],[2,0,1],[1,2,0],[0,2,1]][s.stop]
  s.passes=0
  s.tickets=lanes.map((lane,i)=>({x:s.camera+1350+i*578,y:491+lane*71}))
  s.cases=lanes.slice(1).map((lane,i)=>({x:s.camera+1680+i*580,y:491+lane*71,dir:-1,type:'stag'}))
  s.crossing=0
  s.events.push({type:'bell',x:640})
}
export function crossing(s,hurt){
  s.crossing++
  for(const o of s.cases){
    if(o.x-s.camera>1260||o.x<s.camera-90)continue
    o.x-=3+s.stop*.5
    for(const p of s.players){
      if(!p.hp||Math.abs(p.y-o.y)>45||p.z>54)continue
      const dx=(o.x-p.x)*p.dir
      if(dx>=-15&&dx<150&&['kick','special','attack'].includes(p.action)&&p.age>=4){
        o.broken=true
        spotlight(s,'smash',o.x,o.y-42,200)
        p.points+=200
        s.events.push({type:'hit',x:o.x-s.camera})
        break
      }
      if(Math.abs(dx)<50&&!p.inv){
        hurt(s,o,p)
        o.broken=true
        spotlight(s,'smash',o.x,o.y-42)
        break
      }
    }
  }
  s.cases=s.cases.filter(o=>!o.broken&&o.x>s.camera-90)
  s.tickets=s.tickets.filter(o=>{
    const p=s.players.find(p=>p.hp&&Math.abs(p.y-o.y)<54&&Math.abs(p.x-o.x)<57)
    if(!p)return o.x>s.camera-60
    s.passes++;s.totalPasses++
    const full=s.passes===3
    p.points+=500
    if(full)for(const ally of s.players){
      ally.points+=1000
      ally.energy=100
    }
    spotlight(s,'ticket',o.x,o.y-92,full?1500:500)
    s.events.push({type:full?'bonus':'pickup',x:o.x-s.camera})
    return false
  })
}
export function initiate(s,q,kind,x,y,delay){
  s.traps.push({kind,x,y,owner:q,dir:q.dir,age:0,delay})
}
export function hazards(s,hurt,pose){
  // One shared shutter tracks a lane, visibly locks, then fires once.
  const film=s.enemies.find(q=>q.hp&&q.type==='filmer')
  const living=s.players.filter(p=>p.hp)
  if(s.stop===1&&film&&living.length&&s.sceneTick%159===23){
    const p=living[Math.floor(s.sceneTick/159)%living.length]
    initiate(s,film,'shutter',p.x,p.y,60)
  }
  s.traps=s.traps.filter(a=>{
    if(!a.owner.hp)return false
    a.age++
    const {kind,owner:q,delay}=a
    if(a.age<delay)return true
    if(kind==='rush'){
      q.wind=0;q.charge=54;q.dir=a.dir
      pose(q,'run',1)
      s.events.push({type:'jump',x:q.x-s.camera})
      return false
    }
    const r=(a.age-delay)*15
    if(a.age===delay){
      s.shake=6
      s.events.push({type:kind==='shutter'?'hit':'slam',x:a.x-s.camera})
      if(kind==='shutter')spotlight(s,'flash',a.x,a.y)
    }
    for(const p of living){
      const d=Math.hypot(p.x-a.x,1.75*(p.y-a.y))
      if(kind==='shutter'?d<141:Math.abs(d-r)<20)hurt(s,q,p)
    }
    return kind==='wave'&&r<1350
  })
}
