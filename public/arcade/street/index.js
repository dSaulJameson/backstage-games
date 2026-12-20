import {CAST_FRAMES,RELEASE_FRAME,SPECIAL_COST,projectileStats,POCKET,matchScale} from '../../powers.js'
import {draw} from './view.js'
import {BLOCK,chapters,clearClub,intermission,crossing,hazards,initiate,spotlight} from './campaign.js'

export const stops=[
  ['cellar','Comedy Cellar','heckler','heckler'],
  ['stand','The Stand','filmer','heckler'],
  ['creek','Creek & The Cave','stag','filmer'],
  ['store','The Comedy Store','critic','stag'],
  ['mothership','Comedy Mothership','critic','booker']
]
export const stats={
  heckler:{hp:36,speed:2.5,reach:113,tell:29,cost:11},
  filmer:{hp:28,speed:2.9,reach:285,tell:44,cost:10},
  stag:{hp:53,speed:2,reach:340,tell:39,cost:18},
  critic:{hp:36,speed:2.3,reach:510,tell:47,cost:13},
  booker:{hp:218,speed:2.75,reach:190,tell:30,cost:24}
}
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
const distance=(a,b)=>Math.hypot(a.x-b.x,1.75*(a.y-b.y))
const alive=p=>p.hp>0
const closest=(p,group)=>group.filter(alive).sort((a,b)=>distance(a,p)-distance(b,p))[0]
const inLine=(p,q,d,row=55)=>alive(q)&&Math.abs(p.y-q.y)<row&&
  (q.x-p.x)*p.dir>=-16&&Math.abs(p.x-q.x)<d
function actor(x,y,dir,max){
  return {x,y,dir,hp:max,max,z:0,vz:0,vx:0,action:'idle',age:0,lock:0,
    length:1,inv:0,combo:0,stunnedBy:null}
}
function pose(p,action,length){
  Object.assign(p,{age:0,action,length,lock:length,stunnedBy:null})
}
function event(s,type,x){s.events.push({type,x:x-s.camera})}
function fx(s,p,kind,x,y,life,extra={}){
  s.effects.push({kind,x,y,age:0,life,dir:p.dir,owner:p,...extra})
}
function spawn(s){
  const count=s.players.length, lineup=chapters[s.stop].waves[s.wave]
  const showdown=s.wave===1&&(s.stop===4||s.stop===2)
  const total=showdown?count:Math.min(7,1+count+Math.floor((s.stop+s.wave)/3))
  if(!s.wave)for(const p of s.players)p.entry=p.points
  s.sceneTick=0
  for(let i=0;i<total;i++){
    const type=lineup[i%lineup.length]
    const left=(i%3===2||s.wave&&i%2===1)
    const x=s.stop*BLOCK+(left?110+(i-1)*55:1085-(i%4)*114)
    const y=476+(i*71+36*s.wave)%173
    const elite=i===0&&showdown
    const hp=elite?(type==='booker'?252+94*(count-1):126+42*(count-1)):stats[type].hp+s.stop*3
    const q={...actor(x,y,left?1:-1,hp),type,cooldown:40+i*6,wind:0,charge:0,elite,phase:1,guard:0}
    s.enemies.push(q)
    if(elite){
      s.leader=q
      s.cutin=86
      s.events.push({type:'bell',x:640})
    }
  }
  s.banner=85
  s.gap=0
}
function create({participants,roster,rng}){
  const players=participants.map(({index,character,skill})=>({
    ...actor(233+95*index,513+(index%2)*119,1,150),index,skill,
    comic:roster.find(f=>f.id===character),energy:65,points:0,kos:0,
    revive:0,chain:0,buffer:0
  }))
  const s={players,rng,enemies:[],events:[],effects:[],drops:[],camera:0,stop:0,
    wave:0,tick:0,shake:0,go:false,finished:false,ranking:null,
    streak:0,streakTime:0,best:0,multiplier:1,breakTime:0,cutin:0,leader:null,
    traps:[],accents:[],tickets:[],cases:[],totalPasses:0,passes:0}
  spawn(s)
  return s
}
function physics(p){
  p.age++
  if(p.lock>0)p.lock--
  if(p.inv>0)p.inv--
  p.x+=p.vx;p.vx*=.87
  if(p.z||p.vz){p.z=Math.max(0,p.z+p.vz);p.vz=p.z?p.vz-.61:0}
}
function hit(s,p,q,damage,kind,force=0,lift=0){
  if(!alive(q)||q.guard)return
  const dir=Math.sign(q.x-p.x)||p.dir
  const isBoss=q.type==='booker'
  q.hp=Math.max(0,q.hp-damage)
  if(isBoss&&q.phase<3&&q.hp<=Math.floor(q.max*(3-q.phase)/3)){
    q.hp=Math.floor(q.max*(3-q.phase)/3)
    q.phase++
    q.guard=52
    // Vault out of a corner before the next phase. The landing marker
    // stays fixed for the whole warning, even if the crew changes lanes.
    q.landing=s.camera+(q.x>s.camera+640?367:913)
    q.runup=q.x
    q.vx=q.vz=q.z=0
    initiate(s,q,'wave',q.landing,q.y,51)
    if(q.phase===3)initiate(s,q,'wave',q.landing,q.y,106)
    s.events.push({type:'bell',x:q.x-s.camera})
  }
  q.vx=q.guard?0:dir*force*(isBoss?.42:1)
  q.vz=q.guard?0:lift*(isBoss?.48:1)
  q.wind=q.charge=0
  q.cooldown=18
  // A crew shares a two-second combo window. The player who lands the
  // hit gets the points, but even an assist can push the whole team up a tier.
  s.streakTime=120
  s.best=Math.max(s.best,++s.streak)
  const tier=Math.min(4,1+Math.floor(s.streak/5))
  if(tier>s.multiplier){
    for(const ally of s.players)if(alive(ally))ally.energy=Math.min(100,ally.energy+5)
    event(s,'bonus',q.x)
  }
  s.multiplier=tier
  p.points+=damage*5*tier
  if(kind==='drain')p.hp=Math.min(p.max,p.hp+12)
  if(kind==='punch'||kind==='kick')p.energy=Math.min(100,p.energy+9)
  s.shake=kind==='punch'?3:6
  fx(s,p,'hit',q.x,q.y-(kind==='roundhouse'?24:91)-q.z,12,{strike:kind,hitDir:dir})
  if(q.hp){
    pose(q,'hit',kind==='stun'?51:isBoss?8:15)
    if(kind==='stun')q.stunnedBy=p.comic.id
  }else{
    pose(q,'ko',24)
    p.kos++
    p.points+=200*tier
    if(isBoss){
      for(const ally of s.players)ally.points+=2000
      spotlight(s,'payout',q.x,q.y-101,2000)
    }
    fx(s,p,'ko',q.x,q.y-86,23)
    if(s.rng()<.19)s.drops.push({x:q.x,y:q.y,life:630})
  }
  event(s,q.hp?'hit':'ko',q.x)
}
function hurt(s,q,p){
  if(!alive(p)||p.inv||p.z>66)return
  if(p.action==='special'&&p.age<32&&p.comic.move.kind==='counter'){
    fx(s,p,'perfect',p.x,p.y-92,18)
    if(alive(q))hit(s,p,q,32,'counter',13,6)
    return
  }
  if(p.action==='special'&&p.age<=17)return
  p.hp=Math.max(0,p.hp-stats[q.type].cost)
  p.vx=q.dir*6
  p.energy=Math.min(100,p.energy+8)
  p.inv=50
  p.combo=0
  pose(p,p.hp?'hit':'ko',p.hp?15:28)
  fx(s,p,'hit',p.x,p.y-100*matchScale(p.comic.id),12,{strike:'punch',hitDir:q.dir})
  s.shake=5
  event(s,'hit',p.x)
}
function cast(s,p){
  const {kind,ground}=p.comic.move
  if(p.age===RELEASE_FRAME){
    if(kind==='stun'||kind==='blast'){
      const shot=projectileStats(kind,ground)
      fx(s,p,kind,p.x+p.dir*60,p.y-(ground?50:100),shot.life,{...shot,lane:p.y,ground})
    }
    if(kind==='slam'){
      fx(s,p,kind,p.x,p.y-8,23)
      if(p.comic.id===POCKET.id){
        for(const q of s.enemies)if(!q.z&&inLine(p,q,POCKET.reach,48))hit(s,p,q,42,'roundhouse',13,13)
      }else for(const q of s.enemies)if(distance(p,q)<=205)hit(s,p,q,23,kind,8,10.25)
    }
    if(kind==='drain'){
      const q=s.enemies.find(q=>inLine(p,q,174,73))
      if(q){fx(s,p,kind,q.x,q.y-100,23);hit(s,p,q,23,kind,6)}
    }
    if(kind==='dash')fx(s,p,kind,p.x,p.y-92,14)
  }
  if(kind==='dash'&&p.age>=10&&p.age<24){
    p.x+=p.dir*17
    for(const q of s.enemies)if(inLine(p,q,106,68)&&!p.struck.has(q)){
      p.struck.add(q);hit(s,p,q,25,kind,14,5)
    }
  }
}
function player(s,p,i){
  physics(p)
  if(!alive(p)){
    const help=s.players.find(q=>alive(q)&&distance(q,p)<95)
    p.revive=help?p.revive+1:Math.max(0,p.revive-1)
    if(p.revive>=78){p.hp=58;p.inv=95;p.revive=0;pose(p,'idle',1);event(s,'bonus',p.x)}
    return
  }
  p.energy=Math.min(100,p.energy+.062)
  if(p.chain>0)p.chain--
  if(i.c)p.buffer=10
  else if(p.buffer)p.buffer--
  if(i.b&&!p.z&&(!p.lock||p.action==='attack')){
    p.vz=13.4;p.z=.01;event(s,'jump',p.x)
  }
  const foe=closest(p,s.enemies)
  if(!p.lock){
    const near=foe&&distance(p,foe)<192
    p.dir=near||(!i.mx&&foe)?Math.sign(foe.x-p.x)||p.dir:Math.sign(i.mx)||p.dir
    if(p.buffer&&p.energy>=SPECIAL_COST&&(p.comic.id!==POCKET.id||!p.z)){
      const {kind}=p.comic.move
      p.buffer=0;p.energy-=SPECIAL_COST
      p.struck=new Set()
      pose(p,'special',CAST_FRAMES)
      if(kind==='counter')fx(s,p,kind,p.x,p.y-92,32)
      event(s,'special',p.x)
      s.events.at(-1).comic=p.comic.id
    }else if(i.a||i.aHeld){
      p.combo=p.chain?(p.combo+1)%3:0;p.chain=51
      const kick=p.combo===2||p.z>0
      pose(p,kick?'kick':'attack',kick?30:18)
    }else{
      p.action=i.mx||i.my?'run':'idle'
    }
  }
  const mobile=(!p.lock||p.z>0) ? .98 : p.action==='attack' ? .33 : p.action==='kick' ? .25 : 0
  p.x+=i.mx*5.9*mobile
  p.y=clamp(p.y+i.my*3.95*mobile,466,657)
  if(p.action==='special')cast(s,p)
  if((p.action==='attack'&&p.age===6)||(p.action==='kick'&&p.age===11)){
    const kick=p.action==='kick'
    // A well-timed jab sends a one-star review back through its own lane.
    for(const e of s.effects)if(e.kind==='review'&&Math.abs(e.lane-p.y)<66&&Math.abs(e.x-p.x)<188){
      Object.assign(e,{kind:'reply',dir:-e.dir,owner:p,speed:745,damage:31,knock:500,age:0,life:95})
      p.energy=Math.min(100,p.energy+16)
      spotlight(s,'reply',e.x,e.y)
      event(s,'bonus',p.x)
    }
    for(const q of s.enemies)if(inLine(p,q,kick?166:133,kick?65:52)){
      hit(s,p,q,kick?19:11,kick?'kick':'punch',kick?10:2,kick?4:0)
    }
  }
}
function enemy(s,q){
  physics(q)
  if(q.guard&&alive(q)){
    q.guard--;q.action='block'
    if(q.type==='booker'){
      const u=Math.min(1,(52-q.guard)/39)
      q.x=q.runup+(q.landing-q.runup)*u
      q.z=342*u*(1-u)
      q.dir=q.x>s.camera+640?-1:1
      if(q.guard===13){s.shake=5;spotlight(s,'smash',q.x,q.y-28)}
    }
    return
  }
  if(!alive(q)||q.lock)return
  const p=closest(q,s.players)
  if(!p)return
  const spec=stats[q.type]
  if(q.charge){
    q.charge--;q.x+=q.dir*(q.elite?17:10);q.action='run'
    for(const a of s.players)if(inLine(q,a,84))hurt(s,q,a)
    if(q.elite&&(!q.charge||q.x<=s.camera+122||q.x>=s.camera+1158)){
      pose(q,'hit',44);q.charge=0;s.shake=6;q.cooldown=42
      spotlight(s,'smash',q.x,q.y-70)
    }
    return
  }
  if(q.elite&&q.type==='stag'&&(s.sceneTick===2||s.sceneTick%212===0)){
    q.y=p.y;q.dir=Math.sign(p.x-q.x)||1;q.guard=52;q.wind=q.vx=q.vz=q.z=0
    initiate(s,q,'rush',q.x,q.y,52)
    return
  }
  if(q.wind){
    if(--q.wind)return
    const type=q.type
    pose(q,type==='stag'?'run':'attack',type==='stag'?1:23)
    q.cooldown=48+Math.floor(25*s.rng())
    if(type==='critic')fx(s,q,'review',q.x,q.y-95,112,{speed:334,lane:q.y})
    else if(type==='stag')q.charge=29
    else{
      if(type==='filmer')fx(s,q,'flash',q.x,q.y-100,12)
      if(type==='booker')fx(s,q,'fee',q.x,q.y,24)
      for(const a of s.players)if(type==='booker'?distance(q,a)<216:inLine(q,a,spec.reach+17,56))hurt(s,q,a)
    }
    return
  }
  if(q.cooldown>0)q.cooldown--
  q.dir=Math.sign(p.x-q.x)||q.dir
  const dx=Math.abs(p.x-q.x),dy=p.y-q.y
  if(dx<spec.reach&&Math.abs(dy)<34&&q.cooldown===0){
    q.wind=spec.tell;q.action='block';return
  }
  q.action='idle'
  if(Math.abs(dy)>12){q.y+=Math.sign(dy)*spec.speed*.78;q.action='run'}
  if(dx>spec.reach*.82){q.x+=q.dir*spec.speed;q.action='run'}
  else if(dx<67){q.x-=q.dir*1.8;q.action='run'}
}
function projectiles(s){
  const old=s.effects
  s.effects=[]
  for(const e of old){
    if(++e.age>=e.life)continue
    const p=e.owner
    if(e.speed){
      e.x+=e.dir*e.speed/60
      if(e.x<s.camera-90||e.x>s.camera+1380)continue
      const review=e.kind==='review'
      const q=(review?s.players:s.enemies).find(a=>alive(a)&&Math.abs(a.x-e.x)<54&&Math.abs(a.y-e.lane)<60)
      if(q){
        if(review)hurt(s,p,q)
        else hit(s,p,q,e.damage+4,e.kind,e.knock/60)
        if(e.ground)fx(s,p,'tackle',q.x,q.y-50,22)
        continue
      }
    }
    if(e.kind==='counter'||e.kind==='dash'){e.x=p.x;e.y=p.y-92}
    s.effects.push(e)
  }
}
function finish(s,win){
  s.finished=true;s.win=win
  s.ranking=s.players.map((p,index)=>({index,place:1,stat:p.kos+' KOs · '+p.points+' pts · '+s.best+' hit streak · '+s.totalPasses+'/12 tickets'}))
}
function step(s,inputs){
  if(s.finished)return
  s.tick++
  if(s.tick>=60*599)return finish(s,false)
  if(s.breakTime){intermission(s,inputs);return}
  if(s.cutin){s.cutin--;return}
  s.sceneTick++
  s.accents=s.accents.filter(a=>++a.age<36)
  if(s.streakTime>0&&--s.streakTime===0){s.streak=0;s.multiplier=1}
  if(s.shake)s.shake--
  if(s.banner)s.banner--
  s.players.forEach((p,i)=>player(s,p,inputs[i]))
  for(const p of s.players)p.trail=Math.max(p.hp,(p.trail??p.hp)-.7)
  const base=s.stop*BLOCK
  // The leading player pulls the shared camera. Keep slower allies in frame.
  const lead=Math.max(...s.players.filter(alive).map(p=>p.x))
  if(s.go)s.camera=clamp(lead-585,s.camera,base+BLOCK)
  // Ease overlapping allies apart along the lane. Don't displace a revive,
  // launch, or a signature during its active frames.
  for(const p of s.players)for(const q of s.players){
    if(p.index>=q.index||!alive(p)||!alive(q)||p.z||q.z||p.lock||q.lock)continue
    const dx=q.x-p.x
    if(Math.abs(dx)>=79||Math.abs(p.y-q.y)>=39)continue
    const shift=Math.min(2,(79-Math.abs(dx))*.5)*(Math.sign(dx)||1)
    p.x-=shift;q.x+=shift
  }
  for(const p of s.players)p.x=clamp(p.x,s.camera+62,s.camera+1218)
  for(const q of s.enemies){
    enemy(s,q)
    if(alive(q))q.x=clamp(q.x,s.camera+(q.elite?122:72),s.camera+(q.elite?1158:1208))
    for(const other of s.enemies){
      if(other===q||!alive(other)||!alive(q)||q.wind||q.lock)continue
      if(Math.abs(q.y-other.y)<31&&Math.abs(q.x-other.x)<69)q.y=clamp(q.y+(q.y>=other.y?1:-1),466,657)
    }
  }
  projectiles(s)
  if(s.go)crossing(s,hurt)
  else hazards(s,hurt,pose)
  s.drops=s.drops.filter(d=>{
    const p=s.players.find(a=>alive(a)&&distance(a,d)<66)
    if(p){p.hp=Math.min(p.max,p.hp+21);p.energy=Math.min(100,p.energy+15);event(s,'pickup',p.x)}
    return !p&&--d.life>0&&d.x>s.camera
  })
  s.enemies=s.enemies.filter(q=>alive(q)||q.lock)
  if(!s.players.some(alive))return finish(s,false)
  if(!s.enemies.length&&!s.go&&++s.gap>=38){
    if(!s.wave){s.wave=1;spawn(s)}
    else if(s.stop===stops.length-1)return finish(s,true)
    else{clearClub(s);s.leader=null}
  }
  if(s.go&&s.camera>=base+BLOCK){
    s.go=false;s.stop++;s.wave=0;s.drops=[];s.tickets=[];s.cases=[];spawn(s)
  }
}
function bot(s,i){
  const p=s.players[i],enemy=closest(p,s.enemies)
  if(s.breakTime||s.cutin)return {}
  if(s.go&&!s.players.some(q=>q.hp===0)){
    const humans=s.players.filter(q=>q.human&&alive(q))
    const front=humans.length?Math.max(...humans.map(q=>q.x)):s.players[0].x
    const wait=p.x>front-p.index*151+6
    // Only one runner needs to take the ticket line. Keep partner lanes
    // staggered so a single flight case is a decision, not a team wipe.
    const ticket=!i&&s.tickets.find(o=>o.x>=p.x-16)
    const lane=ticket?.y??[540,635,488,610][i]
    const danger=s.cases.some(o=>Math.abs(o.y-p.y)<60&&o.x-p.x>76&&o.x-p.x<145)
    return {mx:wait?0:1,my:Math.abs(lane-p.y)>12?Math.sign(lane-p.y):0,b:danger}
  }
  const target=s.players.find(q=>q.hp===0)||enemy
  if(!target)return {mx:0,my:0}
  const dx=target.x-p.x,dy=target.y-p.y,range=Math.abs(dx)
  const aligned=Math.abs(dy)<36
  const special=p.comic.move.kind
  const reach=p.comic.id===POCKET.id?range<POCKET.reach&&!target.z&&!p.z:
    special==='counter'?target.wind>0&&target.wind<25:
    range<(['blast','stun'].includes(special)?510:special==='dash'?290:148)
  return {mx:range>(target===enemy?86:45)?Math.sign(dx):0,my:Math.abs(dy)>15?Math.sign(dy):0,
    aHeld:aligned&&range<130,c:aligned&&p.energy>=SPECIAL_COST&&reach&&s.tick%7===0,
    b:target.wind===13&&p.skill>.75||s.traps.some(a=>a.delay-a.age===16&&p.skill>.45)}
}
export const street={
  id:'hecklers',name:'Heckler Havoc',layout:'coop',minPlayers:1,maxPlayers:4,duration:600,
  blurb:'Fight through five comedy clubs. Chase backstage tickets, crash a wedding and take down the crooked booker.',
  howTo:['Move across the street and line up with your rivals. Hold A to string hits together.',
    'Jump over danger. Spend 40 hype on a special. Chain team hits within 2 seconds for up to 4× points.',
    'Stand by a fallen teammate to revive them. Choose a perk between shows, then chase all three tickets.'],
  controls:{move:'Move',a:'Combo',b:'Jump',c:'Special'},
  create,step,bot,draw
}
