// Draw in the game's 1280 x 720 broadcast space, after the arena has been
// projected. Resolve bindings here so each viewer gets their own prompts.
import {art} from '../../art.js'
import {actionLabel} from '../input.js'
import {countBeat} from './index.js'
import {grad,line,rect,shape,star,unit} from './art.js'

const midnight='#08091a',paper='#fff9e7',gold='#ffcf69'
const corners=['#ff5568','#52d9ff','#ffbd54','#5ff3ae']
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const number=p=>'P'+(p.index+1)

function label(c,word,x,y,size,max,fill=paper,align='center',condensed=false){
  c.font=condensed?'700 '+size+'px Barlow, sans-serif':size+'px Anton, Impact, sans-serif'
  c.fillStyle=fill
  c.textAlign=align
  c.textBaseline='middle'
  c.fillText(word,x,y,max)
}
function cut(c,x,y,w,h,angle,fill){
  shape(c,[x+angle,y,x+w,y,x+w-angle,y+h,x,y+h],fill)
}
function finish(c,y,h){
  return grad(c,y,h,'#fff6ca','#ecb959','#a86726')
}

function corner(g,p,x,width,right,t){
  const c=g.ctx,color=corners[p.index],full=p.hype>=100
  const compact=width<400,portrait=compact?61:83,start=portrait+8,end=width-23
  const length=end-start
  c.save()
  c.translate(x,15)
  if(right)c.scale(-1,1)
  // The mirror changes the plate, the fill direction and the fighter's
  // stance. Counter it only for the type.
  function print(word,x,y,size,max,fill=paper,condensed=false,center=false){
    c.save()
    c.translate(x,y)
    if(right)c.scale(-1,1)
    label(c,word,0,0,size,max,fill,center?'center':right?'right':'left',condensed)
    c.restore()
  }
  const shell=[0,0,width,0,width-18,62,width-50,77,0,77]
  shape(c,shell,grad(c,0,77,'#23223af7','#090a1bf7','#131326f7'),'#030311cc',3)
  line(c,[0,0,width,0,width-18,62,width-50,77],finish(c,0,77),1.4)
  rect(c,0,0,portrait,2,color)
  c.save()
  shape(c,[0,0,portrait,0,portrait-13,77,0,77],grad(c,0,77,color+'da',midnight))
  c.clip()
  for(let i=-30;i<portrait;i+=10)cut(c,i,0,41,77,37,'#ffffff17')
  if(!g.bust?.(c,p.character,portrait*.45,106,104,1))
    g.head(c,p.character,portrait*.45,41,76,1)
  c.restore()
  line(c,[portrait,0,portrait-13,77],color,2)
  // Narrow sash under the portrait, preserving the player's silhouette.
  cut(c,-3,54,39,23,6,color)
  print(number(p),16,66,18,26,midnight,false,true)
  const name=p.name.toUpperCase()
  print(name,start,19,compact?21:27,length-36)
  print(String(p.hp),end-14,20,compact?18:22,31,color,true,true)
  c.save()
  c.beginPath()
  c.moveTo(start,38);c.lineTo(end,38);c.lineTo(end-4,51);c.lineTo(start-4,51)
  c.closePath()
  c.clip()
  rect(c,start-4,38,length+4,13,'#39344d')
  if(p.trail>p.hp)rect(c,start-4,38,4+length*unit(p.trail/100),13,paper)
  if(p.hp>0){
    const span=length*unit(p.hp/100)
    rect(c,start-4,38,4+span,13,grad(c,38,13,paper,color,color,color+'8d'))
    rect(c,start-2+span,38,2,13,paper)
  }
  for(let i=1;i<5;i++)cut(c,start+i*length/5-4,38,6,13,4,'#111225ae')
  c.restore()
  const bar=length-(compact?61:74)
  const tag=full?'FINISHER':'HYPE'
  print(tag,start-5,64,compact?14:16,compact?39:57,full?gold:'#e4deda',true)
  const bx=end-18-bar
  rect(c,bx,61,bar,6,'#3c364a')
  rect(c,bx,61,bar*unit(p.hype/100),6,finish(c,61,6))
  if(full&&!reduced?.matches){
    const q=bx+(bar-12)*((t*.87)%1)
    cut(c,q,60,12,8,4,paper)
  }
  c.restore()
}

function scoreboard(g,s){
  const c=g.ctx
  rect(c,0,0,1280,125,grad(c,0,125,'#050319ad','#0503194a','#05031900'))
  const count=s.players.length,split=Math.ceil(count/2)
  for(const p of s.players){
    const right=p.index>=split
    const slots=right?count-split:split
    const index=right?count-1-p.index:p.index
    const span=549/slots
    corner(g,p,right?1261-index*span:19+index*span,span-5,right,s.t)
  }
  const left=Math.max(0,Math.ceil(100-s.t))
  c.save()
  c.translate(640,13)
  shape(c,[-72,0,72,0,52,74,0,87,-52,74],grad(c,0,86,'#2c2442',midnight),midnight,5)
  line(c,[-72,0,-52,74,0,87,52,74,72,0],finish(c,0,86),2)
  shape(c,[-72,0,72,0,66,21,-66,21],finish(c,0,21))
  label(c,'THE LAST LAUGH',0,11,16,112,midnight,'center',true)
  label(c,Math.floor(left/60)+':'+String(left%60).padStart(2,'0'),0,48,40,89,left<=10?corners[0]:paper)
  for(let i=-1;i<2;i++)star(c,14*i,75-Math.abs(i)*2,i?3:5,gold)
  c.restore()
}

function markers(g,s,points){
  const c=g.ctx,used=[]
  for(const p of s.players){
    const pt=points[p.index]
    if(!pt||['pin','pinned','toss','thrown'].includes(p.action))continue
    const grab=p.action==='grabbed',down=p.action==='down'&&p.elapsed>.18
    const local=p.index===g.me
    const viewer=s.players[g.me]
    const inReach=viewer?.action==='ready'&&Math.hypot(p.x-viewer.x,(p.z-viewer.z)*1.35)<187
    const help=!g.preview&&(grab&&local&&p.counter<=0||down&&!local&&inReach)
    const diving=local&&!g.preview&&(p.action==='ropes'||p.action==='rush')
    const status=diving?(p.launch?'ELBOW':actionLabel('A')+'  DIVE'):grab?help?actionLabel('C')+'  REVERSE':'GRABBED':down?help?actionLabel('B')+'  PIN '+number(p):'DOWN':number(p)
    const width=down||grab||diving?Math.min(184,Math.max(86,status.length*11+20)):44
    const x=clamp(pt.x+(grab?-p.face*24:0),width/2+10,1270-width/2)
    let y=Math.min(643,pt.headY-33)
    // Separate badges when two fighters line up in depth. If a head is
    // against the score strip, put the marker under the boots instead.
    if(y<124||grab||p.action==='clutch')y=pt.y+48
    for(let j=0;j<used.length;j++){
      if(used.some(b=>Math.abs(b.x-x)<(b.width+width)/2+5&&Math.abs(b.y-y)<40))y-=41
    }
    if(y<124||y>687)continue
    used.push({x,y,width})
    c.save()
    c.translate(x,y)
    const tone=help?gold:corners[p.index]
    const w=width/2
    shape(c,[-w+4,-14,w+4,-14,w-4,13,-w-4,13],midnight,tone,1.7)
    const dir=y<pt.headY?1:-1
    shape(c,[-7,dir*13,7,dir*13,0,dir*20],tone)
    label(c,status,0,0,19,width-6,tone)
    if(grab||p.cool>0&&!down){
      rect(c,-w+4,-20,width-2,4,midnight)
      rect(c,-w+4,-20,(width-2)*unit(grab?1-p.elapsed/.55:1-p.cool/4.4),4,gold)
    }
    c.restore()
  }
}

// Pin clock and escape taps are independent. The moving pip and gold sector
// follow the exact simulation beat, including its double-tap scoring window.
function pinCard(g,s,p,x){
  const c=g.ctx,victim=s.players[p.other],beat=countBeat(p)
  const timed=victim.timedAt===p.count,open=!timed&&beat>=.77
  const color=corners[p.index],defender=corners[victim.index]
  c.save()
  c.translate(x,657)
  cut(c,-265,-42,530,85,22,midnight)
  cut(c,-265,-42,95,85,22,finish(c,-42,85))
  label(c,String(p.count),-217,-4,49,60,midnight)
  label(c,'COUNT',-217,27,15,46,midnight,'center',true)
  label(c,number(p)+' PIN',-168,-18,23,82,color,'left')
  const instruction=g.preview||g.me!==victim.index?'PINNED':timed?'ON BEAT  +2':
    'TAP '+actionLabel('A')+(open?' NOW!':' TO ESCAPE')
  label(c,number(victim)+'   '+instruction,226,-18,23,288,timed||open?gold:paper,'right')
  const w=396,start=-177
  rect(c,start,4,w,11,'#3a344e')
  rect(c,start,4,w*unit(victim.taps/victim.needed),11,defender)
  for(let i=1;i<victim.needed;i++)rect(c,start+w*i/victim.needed-1,4,2,11,midnight)
  rect(c,start,25,w,6,'#6d657b')
  rect(c,start+w*.77,25,w*.23,6,timed?defender:gold)
  const hand=start+beat*w
  rect(c,hand-2,20,4,15,paper)
  c.restore()
}

function callouts(g,s,points){
  const c=g.ctx,pins=s.players.filter(p=>p.action==='pin')
  if(pins.length){
    pins.sort((a,b)=>(points[a.index]?.x??a.x)-(points[b.index]?.x??b.x))
    pins.forEach((p,i)=>pinCard(g,s,p,pins.length>1?331+618*i:640))
    return
  }
  // Two grapple pairs may be in motion at once. Keep the latest call for
  // each side in the lower third, away from heads and raised feet.
  const seen=new Set()
  for(let i=s.effects.length-1;i>=0;i--){
    const e=s.effects[i]
    if(!e.word||e.life>.68||!['hit','throw','save'].includes(e.style))continue
    // Anchor to the event, so a camera move across centre never flips the graphic.
    const p=s.players[e.index],right=e.x<0
    if(seen.has(right))continue
    seen.add(right)
    c.save()
    const m=unit((.68-e.life)*11)
    c.globalAlpha=m
    const slide=reduced?.matches?0:36*(1-unit(e.life*10))**2
    c.translate(right?1035+slide:245-slide,662)
    const color=corners[p.index]
    cut(c,-221,-32,442,68,18,grad(c,-32,68,'#28243cfa','#070717f0'))
    cut(c,-221,-32,27,68,18,color)
    label(c,number(p)+'  /  '+p.name.toUpperCase(),-173,-16,18,349,color,'left',true)
    label(c,e.word.toUpperCase(),-178,13,32,362,gold,'left')
    c.restore()
  }
}

export function broadcast(g,s,points){
  const c=g.ctx
  c.save()
  c.lineJoin='round'
  scoreboard(g,s)
  markers(g,s,points)
  callouts(g,s,points)
  c.restore()
}

// The match poster uses each comic's painted key art at its native aspect.
// The stadium and moving beams continue behind it until the bell.
export function entrance(g,s,intro){
  const c=g.ctx,all=s.players
  const t=(156-intro)/117
  const change=all.length===4&&t>=.5
  const cast=all.length===3?all:all.slice(change?2:0,change?4:2)
  const n=cast.length,w=1280/n,k=n===3?.8:1
  const progress=all.length===4?t*2%1:t
  c.save()
  rect(c,0,0,1280,720,'#09061890')
  for(const [i,p] of cast.entries()){
    const x=w*(i+.5),color=corners[p.index],dir=i? -1:1
    const beam=c.createRadialGradient(x,248,12,x,248,488)
    beam.addColorStop(0,color+'c9');beam.addColorStop(.64,color+'35');beam.addColorStop(1,color+'00')
    rect(c,x-520,0,1040,720,beam)
    c.save()
    c.translate(x,0);c.scale(dir,1)
    for(let j=0;j<34;j++){
      const y=(j*419+progress*68)%670
      const l=(j*173)%290
      line(c,[-w/2,y,-w/2+l,y-l*.23],color+(j%2?'44':'29'),j%4+1)
    }
    c.restore()
    const h=(n===3?517:588)+progress*21
    const at=x-dir*(1-unit(progress*6))**3*68
    if(!g.bust(c,p.character,at,627,h,dir))g.head(c,p.character,at,320,310,dir)
  }
  rect(c,0,384,1280,336,grad(c,384,336,'#08081800','#060716dd','#060614'))
  if(n===2){
    c.save()
    c.translate(640,306);c.transform(1,-.10,-.21,1,0,0)
    c.shadowColor='#090311';c.shadowBlur=20
    for(let i=0;i<2;i++)label(c,'VS',0,i?0:10,148,177,i?grad(c,-78,151,'#fff9cc','#ffcf49','#fb7816'):'#8b2e13')
    c.restore()
  }
  for(const [i,v] of cast.entries()){
    const x=(i+.5)*w,color=corners[v.index]
    const tag=number(v)+'   /   '+(v.index===g.me?'YOUR CORNER':v.isBot?'CPU':'CONTENDER')
    cut(c,x-116,436,232,39,11,color)
    label(c,tag,x,456,23,196,midnight,'center',true)
    c.save()
    c.translate(x,520);c.transform(1,0,-.12,1,0,0)
    label(c,v.name.toUpperCase(),0,4,64*k,w-42,'#390919')
    label(c,v.name.toUpperCase(),0,0,64*k,w-42)
    c.restore()
    label(c,v.signature.toUpperCase(),x,584,25,w-50,gold,'center',true)
  }
  c.restore()
}

let champion
export function warmChampion(players){
  if(champion||!players.some(p=>p.character==='zac-amico')||!document.querySelector('meta[name="champion-art"]'))return
  champion=new Image()
  champion.fetchPriority='low'
  champion.src=art('/arcade/ring/zac-amico-title.webp')
  champion.decode().catch(()=>{})
}

export function celebration(g,winner,t){
  const c=g.ctx
  const color=corners[winner.index]
  c.save()
  const light=c.createRadialGradient(640,295,40,640,295,730)
  light.addColorStop(0,color+'80');light.addColorStop(1,'#050317bb')
  rect(c,0,0,1280,720,light)
  const h=676+17*unit(t/1.6)
  if(winner.character==='zac-amico'&&champion?.naturalWidth){
    const w=h*champion.naturalWidth/champion.naturalHeight
    c.drawImage(champion,640-w/2,24,w,h)
  }else if(!g.bust(c,winner.character,640,708,h,1)){
    g.head(c,winner.character,640,280,350,1)
  }
  for(let i=0;i<116;i++){
    const h=i*7.713,cycle=(i*.362+t*(.44+.15*Math.sin(h)))%1
    const x=(89.15*i+63*Math.sin(i+4*t))%1390
    const y=cycle*948-180
    if(y>t*810||x>345&&x<935&&y<460)continue
    c.save()
    c.translate(x,y);c.rotate(t*4+h)
    c.scale(1,Math.sin(h+t*8))
    rect(c,0,0,5,15,[gold,color,paper,'#e5a245'][i%4])
    c.restore()
  }
  rect(c,0,410,1280,310,grad(c,410,310,'#03041900','#080718ee'))
  c.translate(640,568+80*(1-unit(t*5))**3)
  cut(c,-214,-51,428,50,16,finish(c,-51,50))
  label(c,'WINNER BY PINFALL',0,-26,29,360,midnight)
  label(c,winner.name.toUpperCase(),0,64,84,1060,paper)
  c.restore()
}
