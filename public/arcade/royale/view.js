import {drawGround,drawBlock} from './city.js'
import {ambience,weather} from './atmosphere.js'
import {drawActor} from './actor.js'
import {guns,blastRadius,grenadeFuse,grenadeRefill} from './simulation.js'
import {distance,clamp,clubs} from './map.js'
import {actionLabel} from '../input.js'

const {PI,cos,sin}=Math
const Y=.74,TAU=2*PI,ink='#070c1a',white='#fff7e6',pink='#ff3866',blue='#42fafa',mint='#4bffc0',gold='#ffcd48'
const colors=['#1ee4ff','#ff5269','#ffbe20','#77ffc1','#df80ff','#ff853a','#b4f55f','#ff6fcf','#979cff','#ffe991','#ff5876','#8efaff']
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const compact=globalThis.matchMedia?.('(pointer:coarse) and (orientation:landscape)')
const cameras=new WeakMap()
function text(c,str,x,y,size,color=white,max=310,align='left',outline=0){
  c.textAlign=align;c.textBaseline='middle'
  c.font=size+'px Anton,Impact,sans-serif'
  if(outline){c.strokeStyle=ink;c.lineWidth=outline;c.strokeText(str,x,y,max)}
  c.fillStyle=color;c.fillText(str,x,y,max)
}
function rect(c,x,y,w,h,color){
  c.fillStyle=color;c.fillRect(x,y,w,h)
}
function bar(c,x,y,w,h,color){
  c.beginPath()
  c.moveTo(x+5,y);c.lineTo(x+w,y);c.lineTo(x+w-5,y+h);c.lineTo(x,y+h)
  c.closePath();c.fillStyle=color;c.fill()
}
function circle(c,x,y,r,fill,stroke,width=2){
  c.beginPath();c.arc(x,y,r,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function line(c,x,y,X,Y,color,width=2){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function glow(c,x,y,r,color){
  const grad=c.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,color);grad.addColorStop(1,color.slice(0,7)+'00')
  rect(c,x-r,y-r,2*r,2*r,grad)
}
const lootColor={med:mint,shield:blue,smg:gold,scatter:'#fc679e',rifle:'#c391ff',pistol:white}
const lootText={med:'HEALTH +55',shield:'SHIELD +50',smg:'RAPID SMG',scatter:'SCATTERGUN',rifle:'LONGSHOT'}
function glyph(c,id,x,y,k,color){
  c.save();c.translate(x,y);c.scale(k,k)
  if(id==='med'){
    rect(c,-3,-9,6,18,color);rect(c,-9,-3,18,6,color)
  }else if(id==='shield'){
    c.beginPath();c.moveTo(0,-10);c.lineTo(9,-6);c.lineTo(7,4);c.lineTo(0,11);c.lineTo(-7,4);c.lineTo(-9,-6);c.closePath()
    c.fillStyle=color;c.fill();rect(c,-1,-6,2,11,ink)
  }else{
    const long=id==='rifle'||id==='scatter'
    c.rotate(-.18)
    rect(c,-10,-4,20,6,color)
    c.transform(1,0,-.32,1,0,0)
    rect(c,-7,1,5,8,color)
    if(id!=='pistol'){
      rect(c,-16,-3,8,3,color);rect(c,-17,-3,4,7,color)
      rect(c,2,0,4,id==='smg'?9:6,color)
      rect(c,9,-3,long?10:4,3,color)
    }
    if(id==='rifle'){rect(c,-6,-8,10,3,color);rect(c,-1,-6,2,3,color)}
    if(id==='scatter')rect(c,6,1,10,3,color)
  }
  c.restore()
}

// The painted barrel belongs to the character. Keep the actual pickup
// readable on the nameplate, using the same silhouette and colour as loot.
export function nameplate(c,p,x,y,friend){
  const tint=friend?mint:pink
  bar(c,x-74,y-30,148,30,ink+'ed')
  bar(c,x-75,y-30,36,30,'#283451')
  glyph(c,p.weapon,x-57,y-16,.74,lootColor[p.weapon])
  text(c,p.name.toUpperCase(),x+14,y-17,16,white,101,'center')
  rect(c,x-43,y-5,110*p.hp/p.maxHp,4,tint)
  if(p.shield)rect(c,x-43,y,110*p.shield/50,2,blue)
}
function pickup(c,l,t){
  const color=lootColor[l.type],x=l.x,y=l.y*Y,bob=sin(l.x+t*3)*2
  c.save();c.translate(x,y)
  c.scale(1,Y*.54)
  glow(c,0,0,48,color+'88')
  circle(c,0,0,23,null,color+'ab',2)
  c.restore()
  const beam=c.createLinearGradient(x,y-65,x,y)
  beam.addColorStop(0,color+'00');beam.addColorStop(1,color+'67')
  rect(c,x-10,y-65,20,65,beam)
  circle(c,x,y-24+bob,19,ink,color,2.5)
  glyph(c,l.type,x,y-24+bob,l.type==='med'||l.type==='shield'?1.21:.88,color)
}
function zone(c,s,v,t){
  const z=s.zone,rx=z.r,ry=rx*Y
  const x=z.x,y=z.y*Y
  c.save()
  c.beginPath();c.rect(v.x-5,v.y*Y-5,v.w+10,v.h*Y+10)
  c.moveTo(x+rx,y);c.ellipse(x,y,rx,ry,0,0,TAU)
  c.fillStyle='#bc116656';c.fill('evenodd')
  c.clip('evenodd')
  const step=54
  for(let i=Math.floor(v.x/step);i<(v.x+v.w+240)/step;i++){
    const at=i*step+(t*41)%step
    line(c,at,v.y*Y,at-220,(v.y+v.h)*Y,'#ff7ada25',8)
  }
  c.restore()
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU)
  for(const [w,col] of [[42,'#fe1a7533'],[16,'#ff38cfaa'],[4,'#fff0fa']]){
    c.lineWidth=w;c.strokeStyle=col;c.stroke()
  }
  if(rx>0)for(let i=0;i<80;i++){
    const a=i*TAU/80+t*.058,xx=x+rx*cos(a),yy=y+ry*sin(a)
    if(xx<v.x||xx>v.x+v.w||yy<v.y*Y-30||yy>(v.y+v.h)*Y+150)continue
    const h=48+33*sin(i*241+t*4)
    line(c,xx,yy,xx+7,yy-h,'#fd68e06e',3)
  }
}
function fx(c,s,still,focus){
  for(const g of s.grenades){
    const color=s.players[g.owner].team===focus.team?blue:pink
    const y=g.y*Y-g.height
    c.save();c.translate(g.x,g.y*Y);c.scale(1,Y)
    circle(c,0,0,blastRadius,color+'16',color+'99',2)
    circle(c,0,0,blastRadius*(1-g.age/grenadeFuse),null,color,3)
    c.restore()
    line(c,g.x,g.y*Y,g.x,y,color+'85',2)
    circle(c,g.x,y,10,ink,color,3)
    circle(c,g.x,y,4,white)
  }
  for(const b of s.bullets){
    const x=b.x,y=b.y*Y-38
    const color=lootColor[b.type]||gold
    const dx=b.dx*29,dy=b.dy*29*Y
    line(c,x-dx,y-dy,x,y,color+'80',6)
    line(c,x-dx*.76,y-dy*.76,x,y,'#fffedd',2.5)
    circle(c,x,y,3,white)
  }
  for(const e of s.fx){
    const f=e.age/e.life,x=e.x,y=e.y*Y
    c.save();c.globalAlpha=1-f*f
    if(e.type==='blast'){
      const r=blastRadius*Math.min(1,f*4+.05)
      c.translate(x,y);c.scale(1,Y)
      glow(c,0,0,r*1.32,'#ff6020c0')
      circle(c,0,0,r,'#ff982e33',gold,6)
      if(!still)for(let i=0;i<21;i++){
        const a=2.4*i,r1=r*(.56+.23*sin(i*31))
        line(c,r1*cos(a),r1*sin(a),r*cos(a),r*sin(a),i%2?gold:white,4)
      }
    }else if(e.type==='pulse'){
      const r=218*(1-(1-f)**3)
      c.translate(x,y-9);c.scale(1,Y)
      circle(c,0,0,r,'#44fff527',blue,8)
      circle(c,0,0,r*.91,null,white,3)
      if(!still)for(let i=0;i<23;i++)line(c,cos(i*2.4)*r,sin(i*2.4)*r,cos(i*2.4)*(r+12),sin(i*2.4)*(r+12),blue,3)
    }else if(['down','wall','hit'].includes(e.type)){
      const dead=e.type==='down',r=(dead?99:39)*Math.sqrt(f)
      const color=dead?pink:e.armor?blue:gold
      glow(c,x,y-36,(dead?105:43)*(1-f),color+'99')
      if(!still)for(let i=0;i<(dead?26:8);i++){
        const a=i*2.399+e.x,d=r*(.66+.38*cos(i*93))
        line(c,x+d*cos(a),y-38+d*sin(a),x+(d+12)*cos(a),y-38+(d+12)*sin(a),i%3?color:white,dead?4:2)
      }
      if(e.type==='hit')text(c,e.damage,x+22,y-103-44*f,24,color,65,'center',5)
      if(dead)text(c,'OUT!',x,y-61-42*f,32,white,124,'center',7)
    }
    c.restore()
  }
}
function actor(g,s,p,me,t){
  const c=g.ctx,local=p===me,friend=p.team===me.team
  const color=local?blue:friend?mint:colors[(p.index%11)+1]
  c.save();c.translate(p.x,p.y*Y)
  if(!p.alive)c.globalAlpha=clamp(1-(s.tick-p.out)/120,.1,.8)
  if(p.alive){
    c.save();c.scale(1,.4);circle(c,0,0,33,color+'16',color,local?4:2);c.restore()
    if(local&&p.fire){
      const a=p.aim
      line(c,50*cos(a),-38+50*sin(a)*Y,96*cos(a),-38+96*sin(a)*Y,'#ffeeb774',1.6)
    }
  }
  drawActor(g,p,t,color,local,s.tick)
  c.restore()
}
// Draw names after all scenery so a teammate or parapet cannot cover YOU.
// Give teammates compact markers and raise crowded plates above each other.
function labels(c,actors,me){
  const boxes=[]
  for(const p of actors.filter(p=>p.alive).sort((a,b)=>(a===me?-1:b===me?1:a.index-b.index))){
    const local=p===me,friend=p.team===me.team
    const name=local?'YOU':friend?'DUO':p.name.toUpperCase()
    const w=friend?55:Math.min(142,21+name.length*8.1)
    const x=p.x,base=p.y*Y-124
    let y=base
    for(let step=0;step<3&&boxes.some(b=>Math.abs(x-b.x)<(w+b.w)/2+4&&Math.abs(y-b.y)<34);step++)y-=34
    boxes.push({x,y,w})
    if(y<base)line(c,x,y+28,x,base+26,white+'88',1)
    bar(c,x-w/2,y,w,20,friend?local?blue:mint:ink+'ed')
    text(c,name,x,y+11,15,friend?ink:white,w-9,'center')
    rect(c,x-27,y+22,54,6,ink)
    rect(c,x-26,y+23,52*p.hp/p.maxHp,4,friend?mint:pink)
    if(p.shield)rect(c,x-26,y+28,52*p.shield/50,2,blue)
  }
}
function radar(c,s,focus,me,angle){
  const {w,h,blocks}=s.map,z=s.zone,k=178/w
  c.save();c.translate(1085,18)
  rect(c,-3,-3,184,h*k+6,ink)
  c.beginPath();c.rect(0,0,178,h*k);c.clip()
  rect(c,0,0,178,h*k,'#172344ea')
  for(const b of blocks)if(b.w>230)rect(c,b.x*k,b.y*k,b.w*k,b.h*k,b.club?'#756b94':'#334264')
  c.beginPath();c.rect(0,0,178,h*k);c.moveTo((z.x+z.r)*k,z.y*k);c.arc(z.x*k,z.y*k,z.r*k,0,TAU)
  c.fillStyle='#fa267766';c.fill('evenodd')
  circle(c,z.x*k,z.y*k,z.r*k,null,'#ffa0ca',1.5)
  circle(c,z.tx*k,z.ty*k,2.2,gold)
  for(const p of s.players)if(p.alive&&p!==focus&&(p.team===me.team||p.fire||distance(focus,p)<375))
    circle(c,p.x*k,p.y*k,p.team===me.team?4:2.7,p.team===me.team?mint:pink,ink,1)
  c.translate(focus.x*k,focus.y*k);c.rotate(angle??focus.aim)
  c.beginPath();c.moveTo(8,0);c.lineTo(-5,5);c.lineTo(-3,0);c.lineTo(-5,-5);c.closePath()
  c.strokeStyle=ink;c.lineWidth=3;c.stroke();c.fillStyle=white;c.fill()
  c.restore()
}
// Read actual knockout records, not the four-entry global feed. Other
// fights across the map must not push a local elimination off the screen.
function elimination(g,s,me){
  const recent=s.players.filter(q=>q.killer===me.index&&s.tick-q.out<150)
  if(!recent.length)return
  recent.sort((a,b)=>b.out-a.out)
  const victim=recent[0],age=s.tick-victim.out,c=g.ctx
  const name=q=>(g.roster.find(f=>f.id===q.character)?.name||q.name).toUpperCase()
  const multi=recent.length>1,still=reduced?.matches
  const rise=still?0:Math.max(0,1-age/10)**3
  c.save()
  c.globalAlpha*=Math.min(1,(150-age)/21)
  // Leave the reticle and the ground beneath the victim clear through landing.
  const storm=distance(me,s.zone)>s.zone.r
  c.translate(640,(!me.alive?192:storm?146:102)-7*rise)
  if(!compact?.matches)c.scale(.9,.9)
  bar(c,-183,-38,366,76,ink+'f4')
  bar(c,-184,-38,7,76,gold)
  bar(c,-175,-38,79,76,'#452438')
  g.head(c,victim.character,-136,0,68,1)
  text(c,'YOU ELIMINATED',-85,-19,16,gold,155)
  text(c,name(victim),-85,11,30,white,251)
  if(multi){
    text(c,recent.length+'×',160,-18,20,gold,60,'right')
    bar(c,-166,39,332,29,ink+'e8')
    text(c,recent.slice(1,3).map(name).join('   /   '),0,54,16,white,310,'center')
  }
  bar(c,-183,36,Math.max(6,366*(1-age/150)),3,gold)
  c.restore()
}
export function hud(g,s,p,me){
  const c=g.ctx,z=s.zone
  const alive=s.players.filter(q=>q.alive).length
  const out=distance(p,z)>z.r
  const club=s.map.clubs.reduce((a,b)=>distance(p,{x:a.x+a.w/2,y:a.y+a.h})<distance(p,{x:b.x+b.w/2,y:b.y+b.h})?a:b)
  const near=distance(p,{x:club.x+club.w/2,y:club.y+club.h})<462
  const name=near?clubs[club.club]:s.track.name.split(' · ')[0]
  bar(c,17,17,280,64,ink+'ea')
  bar(c,17,17,7,64,blue)
  text(c,name.toUpperCase(),36,39,24,white,236)
  text(c,z.phase%2?'STORM CLOSING':'STORM IN',36,66,15,pink)
  text(c,Math.max(0,z.remaining)+'s',159,66,16,white)
  bar(c,514,14,252,43,ink+'ed')
  text(c,alive+' LEFT',570,36,23,white,96,'center')
  bar(c,634,14,132,43,gold)
  text(c,me.kills+(me.kills===1?' KO':' KOs'),700,36,23,ink,101,'center')
  radar(c,s,p,me,g.eye?.yaw)
  for(const [i,f] of s.feed.filter(f=>s.tick-f.tick<232).slice(0,3).entries()){
    const y=178+28*i
    bar(c,962,y,303,25,ink+'dd')
    text(c,f.from,1091,y+13,15,f.by===me.index?blue:white,114,'right')
    text(c,'KO',1111,y+13,15,gold,32,'center')
    text(c,f.to,1132,y+13,15,f.target===me.index?pink:white,112)
  }
  if(out){
    const a=g.eye?Math.atan2(z.y-p.y,z.x-p.x)-g.eye.yaw-Math.PI/2:Math.atan2((z.y-p.y)*Y,z.x-p.x)
    c.save();c.translate(g.aimOrigin.x,g.aimOrigin.y);c.rotate(a)
    c.beginPath();c.moveTo(98,-12);c.lineTo(121,0);c.lineTo(98,12);c.closePath()
    c.strokeStyle=ink;c.lineWidth=5;c.stroke();c.fillStyle=gold;c.fill()
    c.restore()
    text(c,'GET INSIDE THE RING',640,89,24,gold,316,'center',6)
  }
  const gun=guns[p.weapon]
  c.save()
  if(compact?.matches){c.translate(323,48);c.scale(.84,.84)}
  bar(c,19,631,352,72,ink+'f5')
  g.head(c,p.character,65,658,82,1)
  text(c,p.name.toUpperCase(),114,652,22,white,179)
  text(c,Math.ceil(p.hp),350,652,22,mint,52,'right')
  rect(c,112,671,236,15,'#34304a')
  rect(c,112,671,236*p.hp/p.maxHp,15,p.hp<=40?pink:mint)
  rect(c,112,688,236*p.shield/50,6,blue)
  const mate=s.players.find(q=>q!==me&&q.team===me.team)
  if(mate){
    bar(c,29,586,293,32,ink+'ed')
    text(c,'DUO   '+mate.name.toUpperCase(),44,603,17,mint,176)
    text(c,mate.alive?mate.hp+' HP':'OUT',307,603,17,white,75,'right')
  }
  if(compact?.matches)c.translate(-525,0)
  bar(c,937,626,326,77,ink+'f5')
  glyph(c,p.weapon,990,663,2,lootColor[p.weapon])
  text(c,p.load?'RELOADING':gun.name.toUpperCase(),1046,650,22,white,136)
  text(c,p.ammo,1240,651,33,gold,56,'right')
  const ammo=p.load?1-p.load/gun.load:p.ammo/gun.mag
  rect(c,1045,675,190,10,'#39354c')
  rect(c,1045,675,190*ammo,10,p.load?white:gold)
  c.restore()
  if(p.sprint>18){
    const skating=p.character==='luis-j-gomez'
    text(c,skating?'SKATING':'SPRINT',270,66,15,mint,73,'right')
  }
  // Show the closest immediate threat, including one behind the camera.
  let threat
  for(const bomb of s.grenades)if(s.players[bomb.owner].team!==p.team&&
    distance(bomb,p)<blastRadius+32&&(!threat||bomb.age>threat.age))threat=bomb
  if(threat&&me.alive){
    const a=Math.atan2(threat.y-p.y,threat.x-p.x)-(g.eye?g.eye.yaw+PI/2:0)
    c.save();c.translate(640+cos(a)*148,360+sin(a)*108)
    circle(c,0,0,23,ink,pink,3)
    text(c,((grenadeFuse-threat.age)/60).toFixed(1),0,0,17,white,35,'center')
    c.rotate(a);c.beginPath();c.moveTo(26,-9);c.lineTo(40,0);c.lineTo(26,9);c.fillStyle=pink;c.fill()
    c.restore()
  }
  const recharge=p.frags===2?1:1-p.refill/grenadeRefill
  const abilities=[[1-p.dashCd/126,'DASH','B'],[p.charge/100,'PULSE','C'],
    [recharge,p.frags?'FRAG ×'+p.frags:Math.ceil(p.refill/60)+'s','D']]
  for(const [i,[amount,title,key]] of abilities.entries()){
    const x=405+160*i
    bar(c,x,658,151,44,ink+'ea')
    text(c,actionLabel(key),x+16,677,16,gold,46)
    text(c,title,x+135,677,19,(key==='D'?p.frags&&!p.throwCd:amount>=1)?white:'#b1b8d4',75,'right')
    rect(c,x+8,694,133*amount,4,amount>=1?blue:gold)
  }
  elimination(g,s,me)
  if(p.boost)text(c,lootText[p.bonus],640,compact?.matches?558:584,26,lootColor[p.bonus],270,'center',6)
  if(!me.alive){
    bar(c,394,103,492,44,ink+'ec')
    text(c,'OUT   /   WATCHING  '+p.name.toUpperCase(),640,125,24,gold,460,'center')
  }
}

export function draw(g,s){
  const c=g.ctx,map=s.map,t=s.tick/60,still=!!reduced?.matches
  const me=s.players[g.me??0]
  const focus=me.alive?me:s.players.find(p=>p.alive&&p.team===me.team)||
    (s.players[me.killer]?.alive?s.players[me.killer]:s.players.find(p=>p.alive))||me
  const preview=g.preview||g.me==null
  const zoom=preview?1.23:1.07+(still?0:Math.min(.12,Math.max(0,.32-s.zone.r/1600)))
  const w=1280/zoom,h=720/(zoom*Y)
  let cam=cameras.get(c)
  if(!cam||cam.state!==s) {cam={state:s,x:focus.x,y:focus.y};cameras.set(c,cam)}
  const x=focus.x+focus.vx*.27,y=focus.y+focus.vy*.24
  const step=still||cam.follow!==focus||distance(cam,focus)>750?1:.16
  cam.follow=focus
  cam.x+=(x-cam.x)*step;cam.y+=(y-cam.y)*step
  const shake=still?0:focus.hurt*.36
  // Pan past the curb only enough to keep the player and aiming point clear of the HUD.
  const left=clamp(cam.x-w/2,0,map.w-w),top=clamp(cam.y-h*.57,0,map.h-h)
  const v={w,h,x:clamp(left,focus.x+69-w,focus.x-69)+shake*sin(t*138),
    y:clamp(top,focus.y+(compact?.matches?214:s.track.duos?177:141)-h,focus.y-282-103*clamp(((focus.x-left)/w-.73)*10,0,1))+shake*cos(t*155)}
  const visible=(x,y,r=150)=>x>v.x-r&&x<v.x+w+r&&y>v.y-r&&y<v.y+h+r
  g.aimOrigin={x:(focus.x-v.x)*zoom,y:((focus.y-v.y)*Y-38)*zoom}
  c.save()
  c.scale(zoom,zoom);c.translate(-v.x,-v.y*Y)
  const time=still?0:t
  drawGround(c,map,time)
  ambience(c,map,time,v,still)
  const blocks=map.blocks.filter(b=>visible(b.x+b.w/2,b.y+b.h/2,Math.max(b.w,b.h)/2+240))
  const actors=s.players.filter(p=>(p.alive||s.tick-p.out<120)&&visible(p.x,p.y,204))
  const layer=blocks.map(b=>({y:b.y+b.h,b}))
  for(const p of actors)layer.push({y:p.y,p})
  for(const l of s.loot)if(visible(l.x,l.y))layer.push({y:l.y,l})
  layer.sort((a,b)=>a.y-b.y)
  for(const {p,b,l} of layer){
    if(p)actor(g,s,p,me,time)
    else if(l)pickup(c,l,time)
    else{
      const fade=actors.some(q=>q.alive&&q.x>b.x-28&&q.x<b.x+b.w+28&&q.y<b.y&&q.y>b.y-(b.w>200?198:66))
      drawBlock(c,b,time,fade)
    }
  }
  labels(c,actors,me)
  fx(c,s,still,focus)
  weather(c,map,time,v,still)
  zone(c,s,v,time)
  c.restore()
  if(!preview)hud(g,s,focus,me)
}
