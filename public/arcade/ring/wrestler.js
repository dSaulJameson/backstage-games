import {costume} from '../../costumes.js'
import {litPose} from './ink.js'
import {ink,white,gold,colors,oval,shape,line,star,unit,project,pi,grad} from './art.js'

function link(c,a,b,r1,r2,color,edge=ink) {
  const x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y)
  c.save()
  c.translate(...a);c.rotate(Math.atan2(y,x))
  c.beginPath()
  // Convex muscle volume, with a narrower insertion at the wrist or heel.
  c.moveTo(0,r1)
  c.bezierCurveTo(-1.3*r1,r1,-1.3*r1,-r1,0,-r1)
  c.bezierCurveTo(d*.32,-1.28*r1,d*.57,-1.05*r2,d,-r2)
  c.bezierCurveTo(d+1.24*r2,-r2,d+1.24*r2,r2,d,r2)
  c.bezierCurveTo(d*.64,r2,d*.35,1.25*r1,0,r1)
  c.closePath()
  c.fillStyle=color;c.fill()
  c.fillStyle=grad(c,-r1,2*r1,'#9eeeff99','#fff3d829','#1914381a','#0c031c94')
  c.fill()
  c.strokeStyle=edge;c.lineWidth=2.8;c.stroke()
  shape(c,[0,r1*.62,d*.55,r2*.2,d,r2*.48,d,r2*.93,0,r1*.94],'#0d052545')
  shape(c,[0,-r1*.5,d*.21,-r1*.89,d*.89,-r2*.71,d*.4,-r1*.56],'#fff1db5c')
  line(c,[-r1*.61,-r1*.63,-r1*.07,-r1*.91,d*.39,-.9*r1],'#c9feffbe',1.5)
  shape(c,[d*.08,.24*r1,d*.27,.01*r1,d*.82,.28*r2,d*.37,.22*r2,d*.16,.52*r1],'#0e0b2477')
  for(let i=0;i<4;i++)line(c,[d*.38+i*2,r2*.89,d*.48+i*2,r2*.52],'#24133377',1)
  c.restore()
}

function arm(c,f,p,shoulder,elbow,hand,near=false){
  const b=Math.sqrt(f.build), accent=colors[p.index]
  const sleeved=['jacket','leather','hood','track'].includes(f.top)
  const fabric=f.detail==='varsity'?white:f.shirt
  const shirt=sleeved||['tee','plaid','button','overall'].includes(f.top)
  link(c,shoulder,elbow,16*b,10*b,shirt?fabric:f.skin)
  if(shirt&&!sleeved){
    const hem=shoulder.map((v,i)=>v+(elbow[i]-v)*.57)
    link(c,hem,elbow,10*b,8*b,f.skin)
  }
  link(c,elbow,hand,12.5*b,7.5*b,sleeved?fabric:f.skin)
  c.save();c.translate(...elbow)
  c.rotate(Math.atan2(hand[1]-elbow[1],hand[0]-elbow[0]))
  shape(c,[-10,-6,-6,-10,4,-10,8,-7,7,8,1,10,-7,9,-10,5],grad(c,-10,20,'#46415c','#231b31',ink),ink,1.6)
  line(c,[-6,-7,4,-7,5,-5],accent,2)
  c.restore()
  const dx=hand[0]-elbow[0],dy=hand[1]-elbow[1]
  c.save();c.translate(...hand);c.rotate(Math.atan2(dy,dx))
  const glove=f.detail==='gloves'
  if(f.detail!=='bare'){
    shape(c,[-16,-9,-5,-8,-4,8,-15,9],grad(c,-9,18,white,'#c1bcce','#92889d'),ink)
    line(c,[-12,-8,-11,8],accent,2.8)
  }
  // Near hand shows the outer knuckles. Far hand shows the folded thumb.
  if(near)c.scale(1,-1)
  c.beginPath()
  c.moveTo(-7,-6);c.quadraticCurveTo(0,-11,8,-10)
  c.quadraticCurveTo(15,-8,13,1);c.quadraticCurveTo(14,10,4,9)
  c.lineTo(-6,7);c.closePath()
  c.fillStyle=glove?grad(c,-10,20,'#494356','#201d34',ink):grad(c,-10,20,'#ffdfba',f.skin,f.skin,f.shadow)
  c.fill();c.strokeStyle=ink;c.lineWidth=2.2;c.stroke()
  for(let n=-1;n<=1;n++){
    line(c,[12,4*n,near?9:5,4*n+.5],glove?'#786476':f.shadow,1.25)
    oval(c,9,4*n-2,1.5,.8,'#ffecd37d')
  }
  if(!near)oval(c,3,5,6,3.6,glove?ink:f.skin,glove?'#635575':f.shadow,1.4)
  c.restore()
}

function leg(c,f,p,hip,knee,foot){
  const color=colors[p.index], b=Math.sqrt(f.build)
  link(c,hip,knee,18*b,12*b,f.pants)
  const skates=p.character==='luis-j-gomez'
  link(c,knee,foot,13*b,9*b,skates?f.skin:'#2a2240')
  c.save();c.translate(...knee)
  c.rotate(Math.atan2(foot[1]-knee[1],foot[0]-knee[0])-Math.PI/2)
  c.scale(b,Math.hypot(foot[0]-knee[0],foot[1]-knee[1])/46)
  if(skates){
    line(c,[-9,22,8,22],gold,3)
    line(c,[-9,25,8,25],ink,3)
  }else{
    shape(c,[-9,7,9,8,6,32,0,38,-5,34],grad(c,9,25,color,ink))
    line(c,[-8,13,1,17,9,10],white,1.6)
  }
  for(let i=0;!skates&&i<4;i++){
    line(c,[-2,16+i*4,5,19+i*4],'#eee8fdcd',1.3)
    line(c,[6,16+i*4,-2,19+i*4],'#efe5d68c',1)
  }
  c.restore()
  c.save();c.translate(...knee);c.scale(b,b)
  shape(c,[-12,-8,-6,-12,9,-12,13,-5,11,8,0,11,-11,6],grad(c,-12,22,'#706585','#282238',ink),ink,2.2)
  shape(c,[-8,-7,7,-9,12,-3,8,4,1,7,-6,2],grad(c,-7,17,color,color,'#35223c'),ink,1.5)
  line(c,[-5,-6,5,-7,9,-4],white,1.6)
  c.restore()
  c.save();c.translate(...foot)
  if(p.character==='luis-j-gomez'){
    c.translate(0,-10)
    line(c,[-9,8,20,8,25,13],white,4)
    for(const x of [-6,17]){
      oval(c,x,13,6,6,gold,ink,2)
      oval(c,x,13,2.6,2.6,ink)
    }
  }
  c.beginPath()
  c.moveTo(-10,-13);c.lineTo(7,-15)
  c.quadraticCurveTo(10,-7,20,-5);c.quadraticCurveTo(25,-3,24,5)
  c.quadraticCurveTo(7,8,-12,6);c.closePath()
  c.fillStyle=grad(c,-15,22,'#807694',f.pants,'#171329');c.fill()
  c.strokeStyle=ink;c.lineWidth=2.5;c.stroke()
  shape(c,[-10,2,14,2,23,0,22,4,14,6,-10,5],white)
  line(c,[-8,-7,-4,-2,6,-4],color,2.4)
  line(c,[5,-10,1,-8,8,-7,4,-5],white,1.2)
  c.restore()
}

export function wrestle(g,s,p){
  const [x,y]=project(p.x,p.z)
  // Centre the ink pass on the falling body during a throw, leaving room
  // for the legs to pass above the shoulders before the landing.
  const airborne=p.action==='dive'?109*Math.sin(pi*unit(p.elapsed/.64)):p.action==='thrown'?Math.sin(pi*unit(s.players[p.other].elapsed/.72))*181:0
  litPose(g.ctx,x,y-airborne,c=>{
    c.translate(-x,(p.action==='dive'?0:airborne)-y)
    pose(c,g,s,p)
  },{flash:p.action==='stun'&&p.elapsed<.055 ? .31 : 0,glint:p.hype===100?gold:'#ffbd67'})
}

function pose(c,g,s,p){
  const a=p.action,u=p.elapsed,op=s.players[p.other]
  const f=costume(p.character),color=colors[p.index]
  const [X,Y]=project(p.x,p.z),scale=(1+p.z*.00055)*f.height*1.23
  const run=(a==='ready'&&(p.vx||p.vz))||a==='rush'||a==='ropes'||a==='dive'
  const lock=a==='clutch'||a==='grabbed'
  const tired=a==='stun',strike=a==='strike'
  const walk=run?(p.character==='luis-j-gomez'?.47*Math.sin(s.t*7):Math.sin(s.t*19)):0
  const jab=strike?unit(u*10)*unit((.345-u)*6):0
  const lift=a==='toss'?Math.sin(pi*unit(u/.72)):0
  const tossing=a==='toss'
  const tumble=a==='thrown'
  const rotation=tumble?unit(op.elapsed/.72):0
  const flat=a==='down'?(p.landed?1:unit(u*5)):a==='pinned'?1:a==='stand'?unit(1-u*3):0
  const sweep=flat||rotation
  const pin=a==='pin'
  const touch=a==='pinned'&&u-p.lastTap<.12
  const hop=tumble?Math.sin(pi*rotation):0
  const h=unit(tumble?rotation*2:0)
  const turn=op?.style===1?.76:.42
  const tilt=a==='dive'?.78*Math.sin(pi*unit(u/.64)):pin?.98:flat?-pi/2*flat:tumble?-pi*rotation*.5-h*(1-rotation)*pi*turn:0
  c.save();c.translate(X,Y)
  if(run||tumble){
    const d=tumble?Math.sign(p.start-p.end)||-p.face:-p.face
    const trailY=tumble?-78-hop*169:-83
    for(let i=0;i<6;i++){
      const y=trailY-54+18*i,l=50+(i*19+s.t*196)%63
      shape(c,[d*14,y,d*l,y+2,d*18,y+6],i%2?color+'c4':'#fff5d98c')
    }
  }
  c.scale(scale*p.face,scale)
  c.translate(0,-88)
  if(sweep||touch){
    const arc=hop*(op?.style===2?168:op?.style===1?156:144)
    c.translate(0,49*sweep-arc-(touch?14:0))
    c.rotate(tilt)
  }
  if(pin){c.translate(4,25);c.rotate(tilt)}
  c.translate(0,88)
  const crouch=lock?16:tossing?29-lift*50:a==='recover'?unit(1-u*3.4)*27:0
  const ready=!(run||tossing||sweep||lock||tired||jab||pin)
  const breath=ready?Math.sin(s.t*5+p.index*2.3)+.31*Math.sin(s.t*10+p.index):0
  const hy=-80+crouch*.6+(run?-Math.abs(walk)*6:breath*2.4)
  const x=lock?-5:tired?-17:tossing?14-lift*22:run?11:jab*21+breath*5
  const y=hy-39+crouch*.38
  if(f.detail==='varsity'){
    c.save();c.translate(x,y)
    const sway=walk*5+Math.sin(s.t*4)*2
    c.beginPath();c.moveTo(-12,-57);c.quadraticCurveTo(-26,-29,-24+sway,-7)
    c.quadraticCurveTo(-25+sway,12,-34+sway,18)
    c.quadraticCurveTo(-7,-2,-3,-40);c.closePath()
    c.fillStyle=grad(c,-57,76,'#512a20','#2c1515','#6e362b');c.fill()
    c.strokeStyle=ink;c.lineWidth=1.8;c.stroke()
    c.restore()
  }
  const hooks=touch?18:tumble?15:0
  const rear=[-42-walk*34,-8-Math.max(walk*25,0)-hooks]
  const fore=[38+walk*34,-8+Math.min(walk*22,0)-hooks]
  leg(c,f,p,[-12,hy],[-28-walk*20,hy+31],rear)
  leg(c,f,p,[12,hy],[37+walk*15,hy+29-hooks],fore)
  const reach=lock||tossing?52-lift*46:(a==='rush'||a==='dive')?97:run?48-walk*19:52+jab*57
  const up=tossing?-32-lift*34:lock?-10:tired?7:run?walk*16-8:-22+jab*23+breath*5
  arm(c,f,p,[x+13,y-7],[x+34+jab*22,y+11+up*.55],[x+reach,y+up])
  c.save();c.translate(x,y);c.scale(f.build*1.18,1.1)
  shape(c,[-24,-12,-6,-23,12,-22,23,-16,28,-5,25,6,19,22,22,36,0,45,-23,36,-19,16,-26,0],f.shirt,ink,3)
  const light=c.createLinearGradient(-23,0,23,0)
  light.addColorStop(0,'#7eeaffc7');light.addColorStop(.18,'#16091b74')
  light.addColorStop(.65,'#ffefdf31');light.addColorStop(1,'#ff7d5475')
  c.fillStyle=light;c.fill()
  shape(c,[-20,-13,-9,-19,12,-17,23,-6,9,-9,1,-7,-17,-4],'#fff5d844')
  shape(c,[-23,0,-8,4,-16,7,1,10,-15,14,-12,21,-20,17],'#1412338c')
  shape(c,[15,3,24,-6,19,12,7,21,14,12,9,12],'#100e2459')
  line(c,[-21,-10,-12,-16,-4,-17],'#ddfeffba',1.8)
  // Slashes of cloth light wrap around the ribcage and gather into the belt.
  for(let j=0;j<4;j++){
    const l=-11+j*7
    shape(c,[l,12,l+5,19,l-2,22,l+1,18],j%2?'#fff2da33':'#0a072b80')
  }
  shape(c,[14,-15,23,-10,26,-2,18,-8,7,-5],'#ffdc9f5c')
  line(c,[23,-8,25,0,19,18],'#ffbd7899',1.6)
  shape(c,[-16,-14,4,-23,14,-17,4,3],f.skin,ink,2)
  if(f.detail==='varsity'){
    shape(c,[-15,-14,3,1,16,-15,7,21,-7,20],'#181a24')
    line(c,[-15,-14,1,5,16,-15],white,2)
    line(c,[2,4,3,22],'#024c32',2)
    for(let j=0;j<3;j++)oval(c,6,6+j*6,1.5,1.5,white)
  }else if(f.detail==='gloves'){
    shape(c,[-11,4,-8,0,7,0,11,5,9,12,6,13,5,17,-5,17,-6,13,-10,12],white)
    for(const d of [-1,1]){
      shape(c,[2*d,8,8*d,6,7*d,10,3*d,11],ink)
      shape(c,[11*d,12,18*d,5,16*d,12,20*d,12,10*d,17],colors[0])
    }
  }else if(f.detail==='bare'){
    line(c,[-15,-13,3,1,14,-14],gold,3)
    c.beginPath();c.moveTo(8,5);c.bezierCurveTo(-5,-4,-11,9,0,11)
    c.bezierCurveTo(15,12,4,22,-5,17);c.strokeStyle=gold;c.lineWidth=3;c.stroke()
    oval(c,7,5,4,2.6,gold)
  }else if(f.detail==='saucer'){
    oval(c,2,8,8,6,f.accent)
    oval(c,2,11,15,3,f.accent,ink,1)
    for(let i=-1;i<=1;i++)oval(c,2+i*6,11,1.5,1,white)
  }else if(f.detail==='floral'||f.detail==='dots'){
    for(let i=0;i<11;i++)star(c,(i*13%33)-16,i*7%30-10,3.2,f.accent)
  }else if(f.detail==='sport'||f.detail==='skankfest'){
    c.textAlign='center';c.textBaseline='middle';c.font='19px Anton'
    c.fillStyle=f.accent;c.fillText(f.detail==='skankfest'?'FEST':p.character==='shane-gillis'?'87':'★',3,10,31)
  }else{
    shape(c,[-21,-2,-17,-14,-9,-15,0,6,12,-16,19,-14,21,-7,16,-8,0,18,-14,-5],f.accent)
    line(c,[-13,-11,0,12,14,-9],color,3)
  }
  shape(c,[-20,3,-8,18,18,10,17,17,6,26,-15,28],'#140e2a64')
  shape(c,[-21,22,20,20,21,31,-22,33],grad(c,21,12,'#605069',ink),ink,2)
  const trim=p.hype>=100?gold:color
  for(const x of [-18,-13,17])oval(c,x,26,1.3,1.4,gold)
  shape(c,[-9,22,-5,18,10,17,15,21,14,30,4,35,-6,32],grad(c,18,16,white,trim,'#88614f'),ink,1.7)
  shape(c,[-5,22,1,19,11,21,11,29,4,32,-4,29],ink)
  star(c,3,25.4,6,p.hype>=100?gold:white)
  if(f.detail==='gloves'){
    for(let i=0;i<=12;i++){
      const u=i/12
      oval(c,-20+u*21,31+(13+2*Math.sin(s.t*6))*Math.sin(u*pi),1.5,1.9,ink,white,.9)
    }
  }
  c.restore()
  arm(c,f,p,[x-21*f.build,y-9],[x-(lock?9:27)+(tossing?lift*8:0),y+18-lift*33],
    lock?[x+32,y+8]:tossing?[x+20-lift*48,y-8-lift*39]:tumble||flat?[x-41,y+19]:[x-10-jab*29+walk*13,y-13+walk*18-breath*3],true)
  c.translate(x+(lock?-3:6),y-42)
  c.rotate((tired?-.34:lock?.18:run?.13:jab*.22)+Math.sin(s.t*5+p.index)*.025)
  g.head(c,p.character,0,-2,55+Math.min(6,(f.build-.86)*14))
  c.restore()
}
