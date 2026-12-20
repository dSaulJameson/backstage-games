import {canvasCels} from './cels.js'
import {actionLabel} from '../input.js'
import {ink,white,red,colors,gold,project,shape,oval,star,rect,glow,unit,text,pi,grad} from './art.js'
import {backdrop,front} from './venue.js'
import {wrestle} from './wrestler.js'
import {countBeat} from './index.js'

const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
function spotlight(c,x,y,w,h,color){
  c.save()
  c.translate(x,y);c.scale(w,h)
  glow(c,0,0,1,color)
  c.restore()
}

function showtime(c,t,thrower,slam){
  const vignette=c.createRadialGradient(640,444,146,640,444,703)
  vignette.addColorStop(0,'#30125100');vignette.addColorStop(1,'#10082779')
  rect(c,-10,95,1300,639,vignette)
  for(const d of [-1,1]){
    const x=640+d*393
    const pool=640+d*(170+Math.sin(t*.85+d)*177)
    const tint=d<0?'#fc396b':'#36d9ff'
    shape(c,[x-12,107,x+12,107,pool+205,566,pool-205,566],grad(c,107,459,tint+'6a',tint+'19',tint+'08'))
    spotlight(c,pool,545,294,105,tint+'71')
    c.save();c.globalCompositeOperation='lighter'
    spotlight(c,x,112,288,115,tint+'c9')
    spotlight(c,x,112,186,11,'#fffceadb')
    for(let i=-1;i<=1;i++)oval(c,x+i*21,113,8,6,white)
    c.restore()
  }
  if(!thrower&&!slam)return
  const [x,y]=project(thrower?.x??slam.x,thrower?.z??slam.z)
  const energy=thrower?Math.sin(unit(thrower.elapsed/.72)*pi):unit(1-slam.life/.48)
  const tint=thrower?.finisher||slam?.word==='FINISHER!'?gold:colors[thrower?.index??slam.index]
  c.save()
  c.globalAlpha=energy
  rect(c,0,100,1280,620,'#14062052')
  shape(c,[x-28,82,x+28,82,x+190,y,x-190,y],grad(c,82,y-82,tint+'e0',tint+'49',tint+'13'))
  spotlight(c,x,y,281,82,tint+'e6')
  spotlight(c,x,y-168,276,288,tint+'73')
  if(!reduced?.matches){
    for(let i=0;i<25;i++){
      const a=i*2.39996,r=118+(i*97+t*260)%262
      const u=Math.cos(a),v=Math.sin(a)
      shape(c,[x+u*r,y-157+v*r,x+u*(r+154),y-157+v*(r+154),x+u*r+v*4,y-157+v*r-u*4],i%3?tint+'95':'#ffe0c7bd')
    }
    if(slam){
      const k=slam.life/.48
      oval(c,x,y,81+284*k,15+k*58,'#fffadb29',white,6*energy)
      for(let i=0;i<17;i++){
        star(c,x+Math.cos(i*3)*k*267,y-(71+(i*137)%104)*Math.sin(k*pi),3+i%4,i%3?tint:white)
      }
    }
  }
  c.restore()
}

function hud(g,s) {
  const c=g.ctx
  rect(c,0,0,1280,100,'#0b071be6')
  const slots=Math.ceil(s.players.length/2),span=551/slots
  for (const p of s.players){
    const color=colors[p.index],right=p.index>=slots
    const x=(right?715:14)+p.index%slots*span,w=span-9
    shape(c,[x+9,9,x+w,9,x+w-9,91,x,91],ink,color,2)
    c.save()
    shape(c,[x+9,9,x+70,9,x+59,90,x,90],grad(c,9,81,color,ink))
    c.clip()
    if(!g.bust?.(c,p.character,x+35,111,101,right?-1:1))
      g.head(c,p.character,x+36,49,58,right?-1:1)
    c.restore()
    text(c,'P'+(p.index+1)+'   '+p.name.toUpperCase(),x+72,30,23,w-86,white,0,'left')
    rect(c,x+71,47,w-91,15,'#3c3546')
    if(p.trail>p.hp)rect(c,x+71,47,(w-91)*p.trail/100,15,white)
    rect(c,x+71,47,(w-91)*p.hp/100,15,color)
    for(let i=1;i<5;i++)rect(c,x+71+(w-91)*i/5,47,2,15,ink)
    rect(c,x+71,70,w-156,6,'#3c3546')
    rect(c,x+71,70,(w-156)*p.hype/100,6,gold)
    if(p.hype===100&&!reduced?.matches){
      const u=x+72+(w-166)*(s.t%1)
      shape(c,[u-2,76,u+2,70,u+8,70,u+4,76],white)
    }
    text(c,p.hype===100?'FINISHER':'HYPE',x+w-52,74,15,59,p.hype===100?gold:white)
  }
  shape(c,[578,6,702,6,687,88,640,103,593,88],ink,gold,3)
  const left=Math.max(0,Math.ceil(100-s.t))
  text(c,Math.floor(left/60)+':'+String(left%60).padStart(2,'0'),640,48,43,89,left<=10?red:white)
}
function impact(c,e){
  const [x,y]=project(e.x,e.z)
  const age=e.life
  c.save();c.translate(x,y-76)
  c.globalAlpha=unit(3-age*4)
  if(e.style==='hit'&&age<.26){
    c.save();c.globalAlpha=1-age/.26
    const r=(e.word?142:72)*(1+age)
    const burst=[]
    for(let i=0;i<26;i++){
      const a=pi*2*i/26
      const rad=r*(i%2===0?.22:i%3===1?.7:1)
      burst.push(Math.sin(a)*rad,Math.cos(a)*rad)
    }
    shape(c,burst,colors[e.index],ink,3)
    c.scale(.73,.73);shape(c,burst,gold)
    star(c,0,0,r*.58,white);c.restore()
  }
  if(e.word&&e.style!=='hit'&&e.style!=='count'&&e.style!=='throw'&&e.style!=='pin'){
    // Reversals often happen just as the next grapple starts. Put that
    // callout by the mat, away from the next prompt and both faces.
    c.translate(0,e.style==='save'?106-age*28:-104-age*57);c.rotate(-.084)
    text(c,e.word.toUpperCase(),0,0,(e.style==='save'?33:40)+12*unit(1-age*9),280,e.style==='save'?white:gold,8)
  }
  c.restore()
}
function badge(c,p){
  const [x,y]=project(p.x,p.z)
  const held=p.action==='grabbed'
  const cover=p.action==='down'&&p.elapsed>.17
  if(p.action==='thrown'||p.action==='toss'||p.action==='pin'||p.action==='pinned')return
  const top=Math.max(134,y-(cover?107:269*(1+p.z*.00055)))
  const label=cover?actionLabel('B')+'  PIN P'+(p.index+1):held?(p.counter>0?'GRABBED':actionLabel('C')+'  REVERSE'):'P'+(p.index+1)
  const w=cover||held?Math.min(94,Math.max(55,label.length*5)):24
  // Leave room for the reversal prompt while both fighters share a grapple.
  const shift=held?-p.face*31:p.action==='clutch'?-p.face*18:0
  c.save();c.translate(x+shift,top)
  shape(c,[-w,-16,w,-16,w-4,12,8,12,0,19,-8,12,-w-3,12],held?gold:colors[p.index],ink,3)
  text(c,label,0,-1,19,w*2-8,ink)
  if(p.cool>0&&!held&&!cover){
    rect(c,-22,-23,44,6,ink)
    rect(c,-21,-22,42*(1-p.cool/4.4),4,gold)
  }
  c.restore()
}
function count(c,p,s){
  const q=s.players[p.other],thrower=s.players.find(r=>r.action==='toss')
  const x=thrower?(thrower.x<0?948:332):s.players.filter(r=>r.action==='pin').length===1?640:p.index<s.players.find(r=>r!==p&&r.action==='pin').index?373:907
  const beat=countBeat(p),timed=q.timedAt===p.count
  shape(c,[x-160,117,x+168,117,x+156,213,x-172,213],ink,colors[p.index],3)
  text(c,'P'+(p.index+1)+' PIN',x-95,144,23,93,colors[p.index])
  for(let i=0;i<3;i++)star(c,x-128+i*33,180,14,i<p.count?gold:'#534a66')
  text(c,timed?'ON BEAT!   +2':beat>=.77?'P'+(q.index+1)+'   '+actionLabel('A')+' NOW!':'P'+(q.index+1)+'   TAP '+actionLabel('A')+' TO ESCAPE',x+53,148,20,180,timed||beat>=.77?gold:white)
  rect(c,x-35,172,177,13,'#3c384b')
  rect(c,x-35,172,177*q.taps/q.needed,13,colors[q.index])
  for(let j=1;j<q.needed;j++)rect(c,x-35+j*177/q.needed,172,1,13,ink)
  rect(c,x-146,197,286,7,'#49445e')
  rect(c,x+74,197,66,7,timed?colors[q.index]:gold)
  rect(c,x-146,197,286*beat,7,'#ffffff75')
  rect(c,x-149+286*beat,193,6,15,white)
  if(p.count>0){
    const k=reduced?.matches?0:unit(1-beat*3)
    text(c,String(p.count)+'!',x,250,56+k*20,109,gold,8)
  }
}
// Keep both pairs readable in a four-way bout. With a single opponent,
// dolly in as the wrestlers close, leaving room for lifts and the referee.
function ringside(c,players){
  if(players.length!==2||reduced?.matches)return
  const [[ax,ay],[bx,by]]=players.map(p=>project(p.x,p.z))
  const spread=Math.max(Math.abs(ax-bx),Math.abs(ay-by)*2)
  const amount=unit(1-spread/1040)
  const zoom=1.07+.27*amount
  const midX=(ax+bx)*.5,midY=(ay+by)*.5
  const x=Math.min(1140,Math.max(140,640+(midX-640)*2.4))
  const y=Math.min(575,Math.max(156,225+(midY-453)*1.84))
  c.translate(x,y);c.scale(zoom,zoom);c.translate(-x,-y)
}

function throwPanel(c,g,s,e,paired) {
  const color=colors[e.index]
  const actor=s.players[e.index]
  const left=paired?paired===1:e.x>=0
  const u=reduced?.matches?1:unit(e.life*9)*unit((.71-e.life)*7)
  c.save()
  c.translate(left?-50:1330,paired?608:111)
  if(paired)c.scale(.81,.81)
  if(!left)c.scale(-1,1)
  c.translate((1-u)*-480,0)
  c.transform(1,-.056,0,1,0,15)
  const edge=[0,0,457,0,410,18,483,12,422,60,464,56,383,132,0,132]
  shape(c,edge,ink,color,5)
  c.clip()
  rect(c,0,0,454,132,grad(c,0,132,ink,color+'87',ink))
  for(let j=0;j<30;j++){
    const x=158+(117*j)%280,y=3+(j*97)%128
    shape(c,[x,y,x-175,y+7,x-85,y-2],j%3?color+'a0':white)
  }
  if(!g.bust?.(c,actor.character,143,260,266,1))g.head(c,actor.character,143,74,124,1)
  shape(c,[190,26,490,26,449,100,167,100,191,89,166,92],ink)
  c.translate(302,0)
  if(!left)c.scale(-1,1)
  text(c,'P'+(e.index+1)+'   /   '+(actor.finisher?'FINISHER':'GRAPPLE'),0,42,16,176,color,2)
  text(c,e.word.toUpperCase(),0,74,31,212,white,3)
  c.restore()
}
export function draw(g,s){
  const c=g.ctx,t=s.t
  c.save()
  const thump=s.effects.find(e=>e.style==='hit'&&e.life<.18)
  const thrower=s.players.find(p=>p.action==='toss')
  const pin=s.players.find(p=>p.action==='pin')
  const slam=s.effects.find(e=>e.style==='hit'&&e.word&&e.life<.48)
  // Move the ring under the broadcast overlay. Keep the outer ropes and
  // bystanders in shot when a second pair of wrestlers is still playing.
  ringside(c,s.players)
  const focus=thrower||pin
  if(focus&&!reduced?.matches){
    const [x,y]=project(focus.x,focus.z)
    const amount=thrower?Math.sin(unit(thrower.elapsed/.72)*pi)**2:unit(pin.elapsed*3)
    const zoom=1+amount*(s.players.length===2 ? (thrower ? .055 : .11) : .05)
    const pivotX=Math.min(1090,Math.max(190,x)),pivotY=thrower?Math.max(180,y-260):Math.min(622,y+48)
    c.translate(pivotX,pivotY);c.scale(zoom,zoom);c.translate(-pivotX,-pivotY)
    // Track upward launches while keeping the raised boots under the clock.
    if(thrower)c.translate(0,amount*Math.max(4,530-y)*.86)
  }
  if(thump&&!reduced?.matches){
    const k=unit(1-thump.life/.18)*(thump.word?7:3)
    c.translate(k*Math.sin(t*90),k*Math.cos(t*107))
  }
  const clock=reduced?.matches?0:t
  backdrop(c,g,s,clock)
  showtime(c,clock,thrower,slam)
  if(pin&&!thrower){
    const [x,y]=project(pin.x,pin.z)
    const level=unit(pin.elapsed*4)
    c.save();c.globalAlpha=level
    rect(c,-8,0,1296,728,'#0a052730')
    spotlight(c,x,y-48,264,172,'#ffe5acb5')
    if(pin.count&&!reduced?.matches){
      const k=countBeat(pin)
      oval(c,x,y,86+k*210,24+k*56,'#fffaff14',gold,6*(1-k))
    }
    c.restore()
  }
  for(const p of s.players){
    const [x,y]=project(p.x,p.z)
    const d=x<640?1:-1
    shape(c,[x-63,y-2,x+62,y-3,x+118*d+30,y+32,x+118*d-34,y+34],'#14204438')
    spotlight(c,x,y,125,33,'#100920e3')
    spotlight(c,x,y,85,31,colors[p.index]+'66')
    oval(c,x,y,78,19,'#13092188',colors[p.index],3)
    if(p.hype===100)glow(c,x,y-88,139,'#ffe15d73')
  }
  const layer=p=>p.z+(p.action==='pin'?1:p.action==='pinned'?-1:0)
  for(const p of [...s.players].sort((a,b)=>layer(a)-layer(b)))if(!canvasCels(g,s,p))wrestle(g,s,p)
  front(c)
  for (const e of s.effects)impact(c,e)
  for (const p of s.players)badge(c,p)
  c.restore()
  hud(g,s)
  // Replace floating hit text over faces with a broadcast cutaway out of the action.
  const moves=s.effects.filter(e=>e.style==='throw'&&e.life<.69)
  if(!pin){
    if(moves.length>1)moves.sort((a,b)=>a.x-b.x)
    moves.forEach((e,i)=>throwPanel(c,g,s,e,moves.length>1?i+1:0))
  }
  if(slam&&!pin&&!moves.length){
    const x=slam.x>0?188:1092
    c.save()
    c.translate(x,174);c.rotate(-.082)
    const burst=unit(1-slam.life/.48)
    c.globalAlpha=unit(burst*4)
    shape(c,[-161,-19,165,-34,118,-11,161,-10,138,31,-137,37,-112,15,-151,21],ink,colors[slam.index],4)
    text(c,slam.word.toUpperCase(),0,0,44+burst*7,246,gold,5)
    c.restore()
  }
  for(const p of s.players)if(p.action==='pin')count(c,p,s)
}
