import {actionText} from '../input.js'
import {enemyLook} from './enemies.js'
import {litPose} from '../ring/ink.js'
import {uniform,accessories} from './kit.js'
import {specialTitles} from '../../special-titles.js'
import {matchScale} from '../../powers.js'
import {stops,stats} from './index.js'
import {BLOCK,chapters} from './campaign.js'
import {loadAlley,alley,danger,streetProps,interval,bossCard,leaderName,accents} from './setpieces.js'
import {stageImage} from '../../stages.js'
import {ink,white,gold,red,cyan,colors,oval,rect,text,shape,line,grad,glow,star} from '../ring/art.js'

const tags={
  heckler:['HECKLER','YOU SUCK!'],filmer:['PHONE FILMER','GOING LIVE!'],
  stag:['BACHELOR','IT’S MY PARTY!'],critic:['THE CRITIC','ONE STAR!'],booker:['THE BOOKER','NO PAY!']
}
const look=(g,p)=>p.comic?g.fighterLook(p.comic,p.index):{
  ...enemyLook(p.type),color:red,style:1,seat:2,id:p.type}
const beam=(c,x,y,w,h,color)=>shape(c,[x+6,y,x+w,y,x+w-6,y+h,x,y+h],color)
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const lights=['#ff8929','#ffb146','#40d5dc','#f12f57','#50ffbe']
const sizeOf=p=>p.comic?1.26*matchScale(p.comic.id):p.elite?1.42:1.11
function night(c,t,neon){
  // The two pools of light face each other across the sidewalk. The back
  // row stays readable while the foreground catches a stronger rim.
  c.save()
  c.globalCompositeOperation='lighter'
  for(const d of [-1,1]){
    const x=640+d*506,foot=x-d*214
    const color=d<0?'#1c93ff':neon
    shape(c,[x-42,64,x+35,64,foot+191,539,foot-208,539],grad(c,64,475,color+'45',color+'1b',color+'00'))
    glow(c,x,129,213,color+'60')
    c.save();c.translate(foot,526);c.scale(1,.17)
    glow(c,0,0,353,color+'4e');c.restore()
    for(let i=0;i<18;i++){
      const h=(i*159+t*(i%3+1)*16)%406
      const px=foot+(i*89)%226-113+d*h*.42+9*Math.sin(t+i)
      rect(c,px,530-h,1+i%3,2,'#ffeebe8e')
    }
  }
  c.restore()
}
function vent(c,x,t){
  c.save();c.translate(x,613)
  oval(c,0,0,94,21,'#110f28b8','#ebbb938c',2)
  oval(c,0,0,84,18,'#43345291','#080715bb',3)
  for(let i=-6;i<=6;i++){
    const h=Math.sqrt(49-i*i)*1.65
    line(c,[i*11-2,-h,i*11+2,h],'#080918e8',5)
    line(c,[i*11+1,-h,i*11+5,h],'#f1b5a77d',1)
  }
  for(let i=0;i<7;i++){
    const u=(t*.46+i*.143)%1
    c.globalAlpha=.48*(1-u)
    glow(c,Math.sin(i*4+u*2)*41+u*30,-u*142,35+55*u,'#cdbdff6b')
  }
  c.restore()
}
function road(g,s,t){
  const c=g.ctx
  if(s.wave||s.go)loadAlley()
  const backlot=s.stop*BLOCK+1280-s.camera
  if(s.go&&backlot<1280&&backlot>-1280){
    c.save();c.translate(backlot,0)
    c.beginPath();c.rect(-.5,0,1281,720);c.clip()
    alley(c,t,s.stop)
    c.restore()
  }
  for(let j=s.stop;j<=Math.min(stops.length-1,s.stop+1);j++){
    const x=j*BLOCK-s.camera
    if(x>=1280||x<=-1280)continue
    c.save();c.translate(x,0)
    c.beginPath();c.rect(-.5,0,1281,720);c.clip()
    // Give the crowd its own plane above the three playable depth lanes.
    const id=stops[j][0]
    c.save()
    c.scale(1,.88);g.drawStage(c,id,t,g.preview)
    c.restore()
    // Keep the wet reflections from each venue below the playable lanes.
    const street=stageImage(id,g.preview)
    if(street.naturalWidth){
      const h=street.naturalHeight
      c.drawImage(street,0,h*.785,street.naturalWidth,h*.215,0,457,1280,263)
    }
    for(let i=0;i<3;i++){
      const x=164+i*456
      c.save();c.translate(x,515);c.scale(1,1.7)
      glow(c,0,0,153,lights[j]+'34')
      c.restore()
    }
    c.restore()
  }
  rect(c,0,444,1280,276,grad(c,444,276,'#10062244','#100c216b','#110e23ba'))
  rect(c,0,454,1280,4,'#efcbcf6b')
  for(let i=-1;i<13;i++){
    const x=i*121-s.camera%121
    line(c,[x,459,x+(x-640)*.26,720],'#120e204e',3)
    shape(c,[x,654,x+74,654,x+76,660,x-1,660],'#ffc44478')
    for(let j=0;j<8;j++)rect(c,x+(31*j)%64,654+j%6,4+j,1,'#1d0a20a1')
  }
  for(const y of [495,577,680])line(c,[0,y,1280,y],'#d9bbff18',2)
  night(c,t,lights[s.stop])
  for(const x of [268,1540,3348,4057,6130,7102,8111,9480,11103])if(Math.abs(x-s.camera-640)<790)vent(c,x-s.camera,t)
  for(let j=1;j<2*stops.length-1;j++){
    const x=j*1280-s.camera
    if(x< -120||x>1390)continue
    rect(c,x-22,0,44,461,ink)
    rect(c,x-7,0,5,449,'#54435d')
    rect(c,x-50,172,100,129,ink)
    beam(c,x-44,178,88,116,red)
    text(c,j%2?'EXIT':'LIVE',x,212,40,77,white,4)
    text(c,j%2?'ALLEY':'TONIGHT',x,260,22,77,white,4)
    oval(c,x,458,38,8,ink)
    glow(c,x,188,112,'#ff2c6936')
  }
  for(let i=0;i<16;i++){
    const x=((i*277-s.camera*1.3)%1490+1490)%1490-90
    const y=691+(i*59)%37
    rect(c,x,y,18+i%8,2,'#b37dd03e')
  }
}
// Ground markers are drawn below the full cast so they never tint nearby faces.
function floorMark(c,p){
  const hero=!!p.comic, size=sizeOf(p)
  const r=54*size
  c.save();c.translate(p.x,p.y)
  c.save();c.scale(1,.23);glow(c,0,0,r*1.66,'#070012e0');c.restore()
  oval(c,0,0,r,11*size,'#02000889',hero?colors[p.index]:'#0a071650',hero?3:1)
  if(hero){
    c.scale(p.dir,1)
    shape(c,[r-4,-7,r+15,0,r-4,7],colors[p.index],ink,1.5)
  }else if(p.wind){
    const spec=stats[p.type],u=1-p.wind/spec.tell
    const color=u>.72?'#ff3946':'#ff873d'
    c.scale(p.dir,1)
    if(p.type==='booker'){
      oval(c,0,0,216,123,color+'33',color,2)
      oval(c,0,0,216*u,123*u,color+'38',color,3)
    }else{
      // The review travels for 111 ticks and can strike within 54px.
      const reach=p.type==='stag'?374:p.type==='critic'?334*111/60+54:spec.reach+17
      const lane=p.type==='critic'?60:56
      shape(c,[0,-lane,reach-18,-lane,reach,0,reach-18,lane,0,lane],color+'29',color+'a8',2)
      c.save();c.clip()
      rect(c,0,-lane,reach*u,lane*2,color+'38')
      for(let k=-44;k<reach;k+=45){
        const x=k+(reduced?.matches?0:45*u)
        line(c,[x,-lane,x+22,0,x,lane],color+'92',6)
      }
      c.restore()
    }
  }
  c.restore()
}
function actor(g,p,t){
  const c=g.ctx, hero=!!p.comic, color=hero?colors[p.index]:red
  const size=sizeOf(p), f=look(g,p)
  const progress=Math.min(1,p.age/p.length)
  const floor=p.y-p.z
  c.save()
  if(p.inv&&p.hp&&p.inv%7<2)c.globalAlpha=.65
  const action=p.z&&(p.action==='idle'||p.action==='run')?'jump':p.action
  litPose(c,p.x,floor,layer=>{
    layer.scale(size,size)
    // The complete player drawing already includes clothing, hands, skates
    // and accessories. A loaded portrait is also needed by the HUD.
    if(hero&&g.body?.(layer,p.comic.id,0,0,199,p.dir,action,progress,t))return
    layer.save();layer.translate(0,-600)
    g.paintFighter(layer,{x:0,y:600-p.z*.001,vx:p.dir,dir:p.dir,action:p.action,progress,
      stunnedBy:p.stunnedBy},uniform(layer,f,p.dir),t)
    layer.restore()
    if(hero)accessories(layer,p,f,t,progress)
  },{reflection:!p.z,flash:!reduced?.matches&&action==='hit'&&p.age<4 ? .48 : 0})
  c.translate(p.x,floor);c.scale(size,size)
  if((action==='attack'||action==='kick')&&progress>.23&&progress<.55){
    const kick=action==='kick',u=(progress-.23)/.32
    c.scale(p.dir,1)
    c.globalAlpha*=Math.sin(u*Math.PI)
    c.beginPath()
    c.arc(kick?40:61,kick?-77:-96,kick?102:71,-1.33,-.97+u*1.3)
    c.strokeStyle=color;c.lineWidth=7;c.stroke()
    c.strokeStyle=white;c.lineWidth=3;c.stroke()
  }
  c.restore()
  if(!p.hp){
    if(hero){
      beam(c,p.x-51,p.y-83,102,31,ink)
      text(c,'REVIVE +',p.x,p.y-67,19,94,white)
      rect(c,p.x-45,p.y-52,p.revive*90/78,5,cyan)
    }
    return
  }
  if(!hero&&p.type==='filmer'&&p.action!=='hit'){
    c.save();c.translate(p.x+49*size*p.dir,floor-132*size);c.rotate(.07*p.dir)
    rect(c,-10,-20,24,40,ink);rect(c,-7,-17,18,34,cyan);oval(c,0,-11,4,4,red)
    c.restore()
  }
}
function label(c,p,t,placed,camera,ceiling){
  if(!p.hp||p.elite)return
  const hero=!!p.comic,color=hero?colors[p.index]:red
  const size=sizeOf(p)
  const span=hero?25:p.wind?75:62
  const h=p.wind?51:32
  const base=p.y-p.z-204*size-(hero&&size<1?8:0)
  // Start above the actor, then try adjacent gaps when the signature strip
  // leaves no headroom. Never clamp two different tags into the same slot.
  let center,y
  const anchor=Math.max(camera+span+8,Math.min(camera+1272-span,p.x))
  const row=Math.max(ceiling+h,base)
  outer:for(const dy of [0,-39,-78,39,78,117]){
    const bottom=row+dy
    if(bottom-h<ceiling||bottom>620)continue
    for(const dx of [0,-56,56,-112,112,-168,168,-224,224,-280,280,-336,336]){
      if(Math.abs(dx)>112&&hero&&dy<=0)continue
      const x=anchor+dx
      if(x-span<camera+6||x+span>camera+1274)continue
      if(placed.some(r=>Math.abs(x-r.x)<span+r.span+3&&bottom+5>r.top&&bottom-h<r.bottom+5))continue
      center=x;y=bottom;break outer
    }
  }
  if(y===undefined)return
  placed.push({x:center,top:y-h,bottom:y+3,span})
  if(Math.abs(p.x-center)>35||base-y>24){
    const edge=Math.max(ceiling,base)
    const length=Math.hypot(p.x-center,edge-y)
    const reach=Math.min(1,34/length)
    line(c,[center+(p.x-center)*reach,y+(edge-y)*reach,center,y],hero?color+'ac':'#ffefe27d',2)
  }
  c.save();c.translate(center-p.x,0)
  if(hero){
    shape(c,[p.x-23,y-28,p.x+23,y-28,p.x+18,y-5,p.x+5,y-5,p.x,y+2,p.x-5,y-5,p.x-23,y-5],color,ink,3)
    text(c,'P'+(p.index+1),p.x,y-16,17,37,ink)
  }else{
    const x=p.x, boss=p.type==='booker'
    if(p.wind){
      const w=146
      const z=y-29+(reduced?.matches?0:Math.sin(t*27)*1.7)
      beam(c,x-w/2,z-18,w,34,white)
      text(c,tags[p.type][1],x,z,21,w-19,ink)
    }else if(!p.stunnedBy)text(c,tags[p.type][0],x,y-19,17,120,boss?gold:white,4)
    rect(c,x-41,y-6,82,9,ink);rect(c,x-39,y-4,78*p.hp/p.max,5,boss?gold:red)
  }
  c.restore()
}
function effect(g,e,t){
  const c=g.ctx,u=e.age/e.life
  if(e.kind==='review'||e.kind==='reply'){
    c.save();c.translate(e.x,e.y);c.rotate(Math.sin(t*8)*.16)
    rect(c,-47,-18,94,36,white)
    for(let i=0;i<5;i++)star(c,i*17-34,0,9,e.kind==='reply'?gold:i?'#a89baa':red)
    c.restore()
  }else if(e.kind==='flash'){
    shape(c,[e.x,e.y-28,e.x+335*e.dir,e.y-145,e.x+335*e.dir,e.y+84],'#d2fcff88')
    glow(c,e.x,e.y,97,white)
  }else if(e.kind==='fee'){
    oval(c,e.x,e.y,u*227,u*98,'#ff325448',red,6)
    for(let i=0;i<8;i++)text(c,'$',e.x+Math.cos(i*.785)*190*u,e.y-180*u+Math.sin(i*.785)*66,31,30,gold,4)
  }else if(e.kind==='hit'&&!reduced?.matches){
    // Point the hot core and shrapnel along the impulse, away from the striker.
    const tone=colors[e.owner.index]||gold
    c.save();c.translate(e.x,e.y);c.scale(e.hitDir||1,1)
    c.globalAlpha=1-u*u
    glow(c,0,0,109,tone+'96')
    for(let i=0;i<12;i++){
      const a=(i*3.73%3.5)-1.75
      const r=(i*53%84+71)*(.22+u)
      const x=Math.cos(a),y=Math.sin(a),n=5*(1-u)+1
      shape(c,[x*r*.48+y*n,y*r*.48-x*n,x*r,y*r+21*u*u,x*r*.74-y*n,y*r*.74+x*n],i%3?gold:tone)
    }
    const h=(1-u)*72
    shape(c,[-h*.64,0,-14,-11,-25,-h,4,-18,h*.8,-h*.71,25,-8,h*1.5,1,13,15,43,h,-6,21,-22,h*.47,-18,10],tone,ink,3)
    star(c,1,0,h*.7+3,gold)
    star(c,-3,1,h*.54,white)
    c.restore()
  }else g.paintEffect(c,{...e,progress:u},look(g,e.owner),t)
}
function hud(g,s,t,titles){
  const c=g.ctx
  const w=Math.min(400,1248/s.players.length)
  for(const p of s.players){
    const x=14+w*p.index,color=colors[p.index]
    beam(c,x,12,w-5,82,'#0e091cf2')
    beam(c,x+7,17,69,72,color)
    if(!g.bust?.(c,p.comic.id,x+41,89,71))g.head(c,p.comic.id,x+41,53,67)
    text(c,'P'+(p.index+1)+'   '+p.comic.name.toUpperCase(),x+82,34,24,w-99,white,0,'left')
    rect(c,x+82,51,w-104,14,'#563143')
    if(p.trail>p.hp)rect(c,x+82,51,(w-104)*p.trail/p.max,14,white)
    rect(c,x+82,51,(w-104)*p.hp/p.max,14,color)
    rect(c,x+82,71,w-104,8,'#38304e')
    rect(c,x+82,71,(w-104)*p.energy/100,8,p.energy>=40?gold:cyan)
    rect(c,x+82+(w-104)*.4,68,2,14,white)
    if(p.energy>=40)text(c,'SPECIAL',x+w-47,77,14,64,white,4)
  }
  if(s.go&&!titles){
    const x=1117+11*Math.sin(t*7)
    shape(c,[x-35,214,x+45,214,x+45,195,x+105,245,x+45,295,x+45,276,x-35,276],gold,ink,5)
    text(c,'GO!',x+9,246,44,76,ink)
    beam(c,727,113,493,84,ink)
    text(c,'BACKSTAGE RUN',756,139,29,267,gold,0,'left')
    text(c,'Jump the cases. Grab all three tickets for full hype.',754,175,20,438,white,0,'left')
    for(let i=0;i<3;i++)star(c,1080+i*41,141,16,i<s.passes?gold:'#6f657c')
  }
  if(s.banner>0&&!titles&&!s.leader){
    const chapter=chapters[s.stop]
    const line=s.wave===0?chapter.title:'LAST CALL!'
    c.save();c.translate(640,168);c.rotate(-.043)
    c.globalAlpha=Math.min(1,s.banner/15)
    beam(c,-268,-43,547,97,red);beam(c,-276,-51,547,97,ink)
    text(c,line,0,-16,44,475,gold)
    text(c,actionText(chapter.objective),0,23,21,499,white)
    c.restore()
  }
  if(s.leader?.hp){
    const boss=s.leader
    const incoming=s.traps.some(a=>a.age<a.delay)
    const call=incoming?'JUMP!':s.stop===2?'BOSS':'PHASE 0'+boss.phase
    c.save()
    if(titles){c.translate(0,505)}
    beam(c,366,104,553,67,ink)
    text(c,leaderName(s),396,126,25,280,white,0,'left')
    text(c,call,886,126,23,150,incoming?gold:cyan,0,'right')
    rect(c,394,145,488,13,'#493247')
    rect(c,394,145,488*boss.hp/boss.max,13,incoming?gold:red)
    if(s.stop===4)for(let i=1;i<3;i++)rect(c,394+488*i/3,145,4,13,ink)
    c.restore()
  }
  rect(c,0,678,1280,42,'#0b0919ed')
  rect(c,0,678,1280,2,lights[s.stop]+'b0')
  text(c,s.go?'NEXT   /   '+stops[s.stop+1][1].toUpperCase():(s.stop+1)+' / 5   '+stops[s.stop][1].toUpperCase(),19,701,21,351,white,0,'left')
  if(s.streak>=2){
    const tint=s.multiplier===4?gold:cyan
    beam(c,406,681,468,39,'#292039')
    text(c,(s.players.length===1?'':'TEAM  ')+s.streak+'  HITS',432,700,25,176,white,0,'left')
    rect(c,614,693,152,12,ink)
    rect(c,614,693,152*s.streakTime/120,12,tint)
    for(let i=1;i<4;i++)rect(c,614+38*i,693,2,12,ink)
    text(c,'×'+s.multiplier,818,701,29,68,tint)
  }else{
    for(let i=0;i<5;i++)beam(c,446+i*79,696,72,11,i<=s.stop?gold:'#595070')
  }
  text(c,'SCORE   '+s.players.reduce((n,p)=>n+p.points,0).toLocaleString('en-US'),1254,701,24,260,gold,0,'right')
}
export function draw(g,s){
  const c=g.ctx,t=s.tick/60
  road(g,s,reduced?.matches?0:t)
  if(s.breakTime){interval(g,s,stops,reduced?.matches);return}
  if(s.cutin){bossCard(c,s,reduced?.matches);return}
  c.save()
  const still=reduced?.matches
  if(s.shake&&!still)c.translate(Math.sin(t*140)*s.shake,Math.cos(t*130)*s.shake)
  const casts=s.players.filter(p=>p.action==='special')
  const active=casts.filter(p=>p.age<23)
  if(active.length){
    const [cast]=active,solo=active.length===1
    g.speedLines(c,solo?cast.x-s.camera:640,solo?cast.y-94*matchScale(cast.comic.id):420,solo?colors[cast.index]:gold,
      Math.min(1,(23-Math.min(...active.map(p=>p.age)))/12))
  }
  c.save()
  c.translate(-s.camera,0)
  for(const p of casts){
    const progress=p.age/p.length
    if(progress<.72)g.powerUp(c,p.x,p.y-p.z,colors[p.index],progress,casts.length,matchScale(p.comic.id))
  }
  for(const d of s.drops){
    glow(c,d.x,d.y-24,54,'#34e096be')
    oval(c,d.x,d.y-24+Math.sin(t*6)*4,19,19,'#12ce88',ink,3)
    text(c,'+',d.x,d.y-23+Math.sin(t*6)*4,33,33,white)
  }
  const cast=[...s.players,...s.enemies].sort((a,b)=>a.y-b.y)
  danger(c,s,still?0:t)
  for(const p of cast)floorMark(c,p)
  let from=-Infinity
  for(const p of cast){
    if(s.go)streetProps(c,s,still?0:t,from,p.y)
    actor(g,p,t)
    from=p.y
  }
  if(s.go)streetProps(c,s,still?0:t,from,Infinity)
  for(const e of s.effects)effect(g,e,t)
  accents(c,s,still)
  c.restore()
  // Keep projectiles and status icons behind the title strip. The menu
  // stays in screen space even while the street scrolls between clubs.
  // Leave space above a jump kick. Compress the strip toward the HUD as
  // a player climbs, restoring its full height on the way back down.
  const rise=Math.max(0,...s.players.map(p=>p.z))
  c.save()
  c.translate(0,107)
  c.scale(1,1-Math.min(.48,rise/260))
  const titles=specialTitles(c,s,t,casts.map(p=>({f:look(g,p),move:p.comic.move.name,
    progress:p.age/p.length})),g.paintEffect,still,0)
  c.restore()
  c.translate(-s.camera,0)
  const placed=cast.filter(p=>p.hp).map(p=>({
    x:p.x,top:p.y-p.z-198*sizeOf(p),bottom:p.y-p.z-130*sizeOf(p),span:33*sizeOf(p)
  }))
  // A signature can persist a few frames after its caster is hit, so reserve
  // the tallest panel until the shared title renderer has cleared the strip.
  if(s.go)placed.push({x:s.camera+977,span:253,top:106,bottom:200})
  const ceiling=titles?231-Math.min(.48,rise/260)*116:s.banner?231:s.leader?177:106
  for(const p of s.players)label(c,p,t,placed,s.camera,ceiling)
  for(const p of s.enemies)if(p.wind)label(c,p,t,placed,s.camera,ceiling)
  for(const p of s.enemies)if(!p.wind)label(c,p,t,placed,s.camera,ceiling)
  c.restore()
  hud(g,s,t,titles)
}
