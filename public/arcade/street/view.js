import {enemyLook} from './enemies.js'
import {specialTitles} from '../../special-titles.js'
import {matchScale} from '../../powers.js'
import {stops} from './index.js'
import {ink,white,gold,red,cyan,colors,oval,rect,text,shape,line,grad,glow,star} from '../ring/art.js'

const tags={
  heckler:['HECKLER','YOU SUCK!'],filmer:['PHONE FILMER','GOING LIVE!'],
  stag:['BACHELOR','IT’S MY PARTY!'],critic:['THE CRITIC','ONE STAR!'],booker:['THE BOOKER','NO PAY!']
}
const look=(g,p)=>p.comic?g.fighterLook(p.comic,p.index):{
  ...enemyLook(p.type),color:red,style:1,seat:2,id:p.type}
const beam=(c,x,y,w,h,color)=>shape(c,[x+6,y,x+w,y,x+w-6,y+h,x,y+h],color)
function road(g,s,t){
  const c=g.ctx
  for(let j=s.stop;j<=Math.min(stops.length-1,s.stop+1);j++){
    const x=j*1280-s.camera
    if(x>=1280||x<=-1280)continue
    c.save();c.translate(x,0)
    c.beginPath();c.rect(-.5,0,1281,720);c.clip()
    // Give the crowd its own plane above the three playable depth lanes.
    c.scale(1,.88);g.drawStage(c,stops[j][0],t,g.preview)
    c.restore()
  }
  rect(c,0,444,1280,276,grad(c,444,276,'#25193552','#382743ec','#110e23'))
  rect(c,0,454,1280,4,'#efcbcf6b')
  for(let i=-1;i<13;i++){
    const x=i*121-s.camera%121
    line(c,[x,459,x+(x-640)*.26,720],'#120e204e',3)
    rect(c,x,652,71,5,'#ffcb584e')
  }
  for(const y of [495,577,680])line(c,[0,y,1280,y],'#d9bbff18',2)
  for(let j=1;j<stops.length;j++){
    const x=j*1280-s.camera
    if(x< -120||x>1390)continue
    rect(c,x-22,0,44,461,ink)
    rect(c,x-7,0,5,449,'#54435d')
    rect(c,x-50,172,100,129,ink)
    beam(c,x-44,178,88,116,red)
    text(c,'LIVE',x,212,40,77,white,4)
    text(c,'TONIGHT',x,260,22,77,white,4)
    oval(c,x,458,38,8,ink)
    glow(c,x,188,112,'#ff2c6936')
  }
  for(let i=0;i<16;i++){
    const x=((i*277-s.camera*1.3)%1490+1490)%1490-90
    const y=691+(i*59)%37
    rect(c,x,y,18+i%8,2,'#b37dd03e')
  }
}
function actor(g,p,t){
  const c=g.ctx, hero=!!p.comic, color=hero?colors[p.index]:red
  const size=p.type==='booker'?1.28:hero?matchScale(p.comic.id):.91, f=look(g,p)
  const progress=Math.min(1,p.age/p.length)
  const floor=p.y-p.z
  oval(c,p.x,p.y,54*size,11*size,'#02000889',hero?color+'bb':'#0a071650',2)
  if(p.wind){
    const space={critic:540,filmer:307,stag:364,heckler:125}[p.type]
    if(space)oval(c,p.x+p.dir*space/2,p.y,space/2,30,'#fa255737','#ff345a94')
    else oval(c,p.x,p.y,215,105,'#fa25572e',red)
  }
  c.save()
  if(p.inv&&p.hp&&p.inv%7<2)c.globalAlpha=.65
  c.translate(p.x,floor)
  c.scale(size,size)
  const action=p.z&&(p.action==='idle'||p.action==='run')?'jump':p.action
  if(!hero||!g.body(c,p.comic.id,0,0,199,p.dir,action,progress,t)){
    c.translate(0,-600)
    g.paintFighter(c,{x:0,y:600-p.z*.001,vx:p.dir,dir:p.dir,action:p.action,progress,
      stunnedBy:p.stunnedBy},f,t)
  }else if((action==='attack'||action==='kick')&&progress>.23&&progress<.55){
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
  const y=floor-204*size-(hero&&size<1?8:0)
  if(hero){
    shape(c,[p.x-23,y-28,p.x+23,y-28,p.x+18,y-5,p.x+5,y-5,p.x,y+2,p.x-5,y-5,p.x-23,y-5],color,ink,3)
    text(c,'P'+(p.index+1),p.x,y-16,17,37,ink)
  }else{
    const x=p.x, boss=p.type==='booker'
    if(p.type==='filmer'&&p.action!=='hit'){
      c.save();c.translate(x+49*p.dir,floor-132);c.rotate(.07*p.dir)
      rect(c,-10,-20,24,40,ink);rect(c,-7,-17,18,34,cyan);oval(c,0,-11,4,4,red)
      c.restore()
    }
    if(p.wind){
      const w=146
      const z=y-32+Math.sin(t*27)*1.7
      beam(c,x-w/2,z-18,w,34,white)
      text(c,tags[p.type][1],x,z,21,w-19,ink)
    }else if(!p.stunnedBy)text(c,tags[p.type][0],x,y-19,17,120,boss?gold:white,4)
    rect(c,x-41,y-6,82,9,ink);rect(c,x-39,y-4,78*p.hp/p.max,5,boss?gold:red)
  }
}
function effect(g,e,t){
  const c=g.ctx,u=e.age/e.life
  if(e.kind==='review'){
    c.save();c.translate(e.x,e.y);c.rotate(Math.sin(t*8)*.16)
    rect(c,-47,-18,94,36,white)
    for(let i=0;i<5;i++)star(c,i*17-34,0,9,i?'#a89baa':red)
    c.restore()
  }else if(e.kind==='flash'){
    shape(c,[e.x,e.y-28,e.x+335*e.dir,e.y-145,e.x+335*e.dir,e.y+84],'#d2fcff88')
    glow(c,e.x,e.y,97,white)
  }else if(e.kind==='fee'){
    oval(c,e.x,e.y,u*227,u*98,'#ff325448',red,6)
    for(let i=0;i<8;i++)text(c,'$',e.x+Math.cos(i*.785)*190*u,e.y-180*u+Math.sin(i*.785)*66,31,30,gold,4)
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
    rect(c,x+82,51,(w-104)*p.hp/p.max,14,color)
    rect(c,x+82,71,w-104,8,'#38304e')
    rect(c,x+82,71,(w-104)*p.energy/100,8,p.energy>=40?gold:cyan)
    rect(c,x+82+(w-104)*.4,68,2,14,white)
    if(p.energy>=40)text(c,'SPECIAL',x+w-47,77,14,64,white,4)
  }
  if(s.go){
    const x=1117+11*Math.sin(t*7)
    shape(c,[x-35,214,x+45,214,x+45,195,x+105,245,x+45,295,x+45,276,x-35,276],gold,ink,5)
    text(c,'GO!',x+9,246,44,76,ink)
  }
  if(s.banner>0&&!titles){
    const line=s.wave===0?stops[s.stop][1].toUpperCase():s.stop===4?'THE BOOKER':'LAST CALL!'
    c.save();c.translate(640,168);c.rotate(-.043)
    c.globalAlpha=Math.min(1,s.banner/15)
    beam(c,-225,-33,450,78,red);beam(c,-230,-40,450,78,ink)
    text(c,line,0,0,49,410,gold)
    c.restore()
  }
  rect(c,0,682,1280,38,'#0b0919ed')
  text(c,(s.stop+1)+' / 5   '+stops[s.stop][1].toUpperCase(),19,701,21,319,white,0,'left')
  for(let i=0;i<5;i++)beam(c,446+i*79,696,72,11,i<=s.stop?gold:'#595070')
  text(c,'SCORE   '+s.players.reduce((n,p)=>n+p.points,0),1254,701,24,260,gold,0,'right')
}
export function draw(g,s){
  const c=g.ctx,t=s.tick/60
  road(g,s,t)
  c.save()
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  if(s.shake&&!still)c.translate(Math.sin(t*140)*s.shake,Math.cos(t*130)*s.shake)
  const casts=s.players.filter(p=>p.action==='special')
  const active=casts.filter(p=>p.age<23)
  if(active.length){
    const [cast]=active,solo=active.length===1
    g.speedLines(c,solo?cast.x-s.camera:640,solo?cast.y-94*matchScale(cast.comic.id):420,solo?colors[cast.index]:gold,
      Math.min(1,(23-Math.min(...active.map(p=>p.age)))/12))
  }
  // Work in screen coordinates before translating to the scrolling street.
  // Enemy wind-ups, player tags and the revive meter stay in front.
  const titles=specialTitles(c,s,t,casts.map(p=>({f:look(g,p),move:p.comic.move.name,
    progress:p.age/p.length})),g.paintEffect,still,107)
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
  for(const p of [...s.players,...s.enemies].sort((a,b)=>a.y-b.y))actor(g,p,t)
  for(const e of s.effects)effect(g,e,t)
  c.restore()
  hud(g,s,t,titles)
}
