import { SPACES, DIST } from './tour/map.js'
import { DEEDS, SPACE_LIST, STREETS } from './empire/content.js'
import { worth, feeOf } from './empire/rules.js'
import { titleFor } from './choices.js'

const black='#0b0919', blue='#201c3c', cyan='#5bdcff', pink='#ff4b6d'
const white='#fff1cf', gold='#ffca3d', lilac='#b2b2d5'
const seat=[pink,cyan,gold,'#77f6b5']
const stops=SPACES.map(sp=>[66+(sp.x-296)*.38,177+(sp.y-205)*.438])
const blocks=SPACE_LIST.map((sp,i)=>i<10?[816-i*76,607]:
  i<20?[56,607-(i-10)*45]:i<30?[56+(i-20)*76,157]:[816,157+(i-30)*45])
const tourColor={S:gold,M:gold,G:'#b18aff',C:cyan,P:'#6cecb6',X:pink}
const tourIcon={S:'IN',M:'$',G:'?',C:'+',P:'P',X:'−'}
const labels={menu:'Take your turn',target:'Choose a rival',fork:'Pick a route',buyStar:'Headline slot',shop:'Merch table',
  itemFull:'Drop a perk',goal:'Win the crowd',buy:'On the market',pickStop:'Next stop',freeHouse:'On the house',raise:'Raise cash',tradeReply:'Trade offer'}

// A single coordinate system lets the two boards share pieces, movement and menus.
export function draw(g,s) {
  const c=g.ctx, b=s.board, q=b.prompt, t=s.time
  const turn=q?.player, player=b.players[turn], points=s.tour?stops:blocks
  const selected=s.options[s.cursor]
  const tint=seat[turn]||gold
  c.save()
  c.lineJoin='round'
  function rect(x,y,w,h,color) {c.fillStyle=color;c.fillRect(x,y,w,h)}
  function disc(x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
  }
  function poly(color,...a){
    c.beginPath();c.moveTo(a[0],a[1])
    for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1])
    c.closePath();c.fillStyle=color;c.fill()
  }
  function plate(x,y,w,h,color,shift=9) {
    poly(color,x+shift,y,x+w,y,x+w-shift,y+h,x,y+h)
  }
  function text(value,x,y,size,color=white,width=999,align='center',body=false) {
    c.textAlign=align;c.textBaseline='middle'
    c.font=body?'bold '+size+'px Arial, sans-serif':size+'px Anton, Impact, sans-serif'
    c.fillStyle=color;c.fillText(String(value),x,y,width)
  }
  function line(ax,ay,bx,by,w,color){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);c.stroke()
  }
  function star(x,y,r,color) {
    const path=[]
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5, radius=i%2?r*.46:r
      path.push(x+radius*Math.sin(a),y-radius*Math.cos(a))
    }
    poly(color,...path)
  }
  function face(p,x,y,r){
    disc(x,y,r+4,black);disc(x,y,r+2,seat[p.id]);disc(x,y,r,blue)
    g.head(c,p.char,x,y-2,r*2.03)
  }
  function portrait(p,x,y,w,h,active){
    // The same portrait is used on the player's turn, score strip and picker.
    c.save()
    c.beginPath();c.rect(x,y,w,h);c.clip()
    const tint=seat[p.id], back=c.createLinearGradient(x,y+h,x+w,y)
    back.addColorStop(0,black);back.addColorStop(.45,tint+(active?'bb':'61'));back.addColorStop(1,black)
    plate(x,y,w,h,back)
    for(let n=0;n<4;n++)line(x+n*11,y+h,x+h*.56+n*11,y,2,tint+'66')
    if(!g.bust?.(c,p.char,x+w*.5,y+h*1.22,h*1.19))face(p,x+w/2,y+h*.5,h*.37)
    c.restore()
  }
  function headliner(x,y,h){
    // Leave the score strip and map tokens as tight portraits. The performer
    // on stage follows the active turn and celebrates when the dice settle.
    const rollingNow=turn===s.rolledBy&&s.dice.length&&!frozen&&rollAge<30
    const action=rollingNow?(rolling?'run':'win'):'idle'
    const dir=s.tour?-1:1
    c.save()
    c.translate(x,y)
    c.beginPath();c.ellipse(0,0,h*.31,h*.044,0,0,Math.PI*2)
    c.fillStyle='#100c24dc';c.fill()
    c.strokeStyle=tint;c.lineWidth=2;c.stroke()
    c.shadowColor=tint+'ad';c.shadowBlur=8
    // Leave room above the crown for both raised fists on a winning roll.
    const height=action==='win'?h*.89:h
    if(!g.body?.(c,player.char,0,0,height,dir,action,.5,frozen?0:t))g.bust?.(c,player.char,0,0,h*.91,dir)
    c.restore()
  }
  function die(x,y,n,h=42){
    const r=h*.5
    rect(x-r+2,y-r+3,h,h,black)
    rect(x-r,y-r,h,h,white)
    const start=1-n%2
    for(const [i,j] of [[0,0],[-1,-1],[1,1],[-1,1],[1,-1],[-1,0],[1,0]].slice(start,n+start)) {
      disc(x+i*h*.27,y+j*h*.27,h*.077,black)
    }
    if(n>6) {rect(x-r,y-r,h,h,white);text(n,x,y,h*.69,black,h-3)}
  }

  function gradient(y,h,top,bottom){
    const mix=c.createLinearGradient(0,y,0,y+h)
    mix.addColorStop(0,top);mix.addColorStop(1,bottom)
    return mix
  }
  function glow(x,y,r,color){
    const light=c.createRadialGradient(x,y,0,x,y,r)
    light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+'00')
    disc(x,y,r,light)
  }
  function marquee(x,y,w,h,hue){
    const r=w/2
    c.save();c.translate(x,y)
    rect(-r-6,-h/2+5,w+12,h+9,'#040413d9')
    rect(-r,-h/2,w,h,hue)
    rect(8-r,8-h/2,w-16,h-16,gradient(8-h/2,h-16,'#271441','#0c0e26'))
    const count=Math.round(w/18)
    for(let k=0;k<count;k++){
      const x=(k+.5)*w/count-r
      const bulb=(k+Math.floor(t*5))%4===0
      for(const dy of [-1,1]){
        const y=dy*(h/2-4)
        if(bulb)glow(x,y,11,'#fff692bb')
        disc(x,y,bulb?3.6:2.4,bulb?'#ffffed':'#ffcf8d')
      }
    }
    c.restore()
  }
  const frozen=globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches
  const rollAge=(s.time-s.rollTime)*60
  const rolling=rollAge<18 && !frozen
  const main=s.tour?'#593def':'#b31e4d'
  rect(0,0,1280,720,black)
  c.save()
  c.beginPath();c.rect(12,130,849,519);c.clip()
  c.translate(12,64);c.scale(849/1280,585/720)
  g.drawStage(c,s.tour?'store':'stand',t,g.preview)
  rect(0,0,1280,720,gradient(0,720,s.tour?'#130a45a6':'#35052288','#07082099'))
  for(let i=0;i<3;i++){
    const x=145+i*465,d=225*Math.sin(i*3+(frozen?0:t*.68))
    poly(i%2?'#ffbd3720':'#598fff27',x,660,x+d-136,0,x+d+132,0)
  }
  c.restore()
  const title=s.tour?'HEADLINER TOUR':'CLUB EMPIRE'
  rect(0,90,880,40,black)
  text(title,21,111,25,white,238,'left')
  text(s.tour?'MOST STARS WINS':'HIGHEST NET WORTH WINS',435,112,18,lilac,310)
  text((s.tour?'NIGHT  ':'ROUND  ')+Math.min(b.round,b.rounds)+' / '+b.rounds,850,111,22,gold,160,'right')

  if (s.tour) {
    // Mirror the directed path the rules use. At a fork preview the
    // highlighted branch even if it isn't the shortest way to the star.
    const path=new Set()
    let pos=player?.pos,goal=b.star.space
    for(let n=0;pos!=null&&pos!==goal&&n<SPACES.length;n++){
      const next=n===0&&q?.kind==='fork'?selected?.action.to:
        SPACES[pos].next.find(id=>DIST[id][goal]+1===DIST[pos][goal])
      if(next==null)break
      path.add(pos+'-'+next);pos=next
    }
    for(const [w,color] of [[22,'#09071d'],[16,'#9654db'],[12,'#1b1337']]){
      c.beginPath()
      for(const sp of SPACES)for(const to of sp.next){
        c.moveTo(...points[sp.id]);c.lineTo(...points[to])
      }
      c.lineWidth=w;c.strokeStyle=color;c.stroke()
    }
    for(const sp of SPACES)for(const to of sp.next)if(path.has(sp.id+'-'+to)){
      line(...points[sp.id],...points[to],11,'#ed7918')
      line(...points[sp.id],...points[to],6,gold)
    }
    for(const sp of SPACES){
      const [x,y]=points[sp.id]
      for(const to of sp.next){
        const [xx,yy]=points[to]
        c.save();c.translate((x+xx)/2,(y+yy)/2);c.rotate(Math.atan2(yy-y,xx-x))
        poly(path.has(sp.id+'-'+to)?black:'#f9f0ff',-3,-4,4,0,-3,4);c.restore()
      }
      disc(x,y+2,14,black);disc(x,y,13,black);disc(x,y,11.7,tourColor[sp.type]||white)
      line(x-4,y-8,x+3,y-8,1.6,'#ffffffa8')
      if (sp.type==='C'||sp.type==='X') {
        rect(x-5,y-1.5,10,3,black)
        if (sp.type==='C')rect(x-1.5,y-5,3,10,black)
      } else text(tourIcon[sp.type]||'!',x,y+1,14,black,19)
    }
    const [sx,sy]=points[b.star.space]
    glow(sx,sy,45,'#ffaf12df')
    disc(sx,sy,22,black);disc(sx,sy,20,'#a4440b')
    star(sx,sy,19+(frozen?0:2*Math.sin(t*5)),gold)
    if (player) {
      const via=q.kind==='fork'?selected?.action.to:null
      const d=via!=null?1+DIST[via][goal]:DIST[player.pos][goal]
      marquee(215,382,167,113,'#bd4d2a')
      text('HEADLINE',215,351,16,white)
      star(179,383,17,gold)
      text('$'+b.star.price,229,382,34,gold,80)
      text(d+(d===1?' STOP AWAY':' STOPS AWAY'),215,414,17,white,130)
      glow(624,368,110,'#8850ffae')
      c.save();c.beginPath();c.rect(548,247,155,197);c.clip()
      headliner(625,422,164)
      c.restore()
      plate(556,435,137,32,black)
      text(b.finalStretch?'DOUBLE CASH':'P'+(turn+1)+'   ON STAGE',625,452,18,gold)
    }
  } else {
    for(const [i,{deed}] of SPACE_LIST.entries()){
      const [x,y]=points[i], d=DEEDS[deed],owner=b.owner[deed]
      const tone=!d?gold:d.street>=0?STREETS[d.street].color:d.kind==='stop'?lilac:'#70deb1'
      rect(x-37,y-21,74,43,black)
      rect(x-35,y-20,70,40,b.tucked[deed]?'#342d38':owner>=0?seat[owner]+'36':'#262441')
      rect(x-35,y-20,70,5,tone)
      for(let n=0;n<b.built[deed];n++)rect(x-32+n*12,y-21,9,6,gold)
      text(titleFor(i),x,y-4,14,!d?gold:white,65)
      const tag=d ? owner>=0?'P'+(owner+1)+(b.tucked[deed]?' OFF':'  $'+feeOf(b,deed)):'$'+d.price:i===0?'+$50':i===20?'$'+b.jar:'•'
      text(tag,x,y+11,13,seat[owner]||lilac,62)
    }
    const d=DEEDS[q?.deed??selected?.action.deed??selected?.action.offer?.get]
    const tone=d?.street>=0?STREETS[d.street].color:pink
    if(player){
      c.save();c.beginPath();c.rect(94,180,682,403);c.clip()
      glow(257,349,216,seat[turn]+'a9')
      rect(95,433,681,146,gradient(433,146,'#0b091900','#0b0919fa'))
      headliner(225,481,276)
      c.restore()
    }
    c.save();c.translate(536,351);c.rotate(-.048)
    marquee(0,0,386,157,tone)
    text(d?(d.street>=0?STREETS[d.street].name.toUpperCase():'TOUR SERVICES'):'THE COMEDY CIRCUIT',0,-46,21,cyan)
    text(d?d.name.toUpperCase():'CLUB EMPIRE',0,0,47,white,340)
    text(d?'PRICE  $'+d.price+'    /    '+(d.kind==='place'?'BASE FEE  $'+d.fee:'TRANSIT & UTILITIES'):'TIP JAR    $'+b.jar,0,45,19,gold,335)
    c.restore()
    if (player) {
      plate(140,500,590,47,black)
      text('P'+(turn+1)+'    CASH  $'+player.cookies+'       /       NET  $'+worth(b,turn)+'       /       '+b.owner.filter(id=>id===turn).length+' OWNED',433,525,22,white,542)
      text(player.inTimeout?'BENCHED':player.cards.map(card=>card.id==='pass'?'BACKSTAGE PASS':'HALF OFF').join('    +    '),436,564,17,gold,525)
    }
  }
  // Trace each step of a roll, then fan out pieces occupying the same stop.
  const highlight=selected?.tile
  if(highlight!=null) {
    const [x,y]=points[highlight]
    c.strokeStyle=gold;c.lineWidth=4;c.beginPath();c.arc(x,y,24+3*Math.sin(t*7),0,Math.PI*2);c.stroke()
  }
  for (const p of b.players) {
    const trail=s.trails[p.id]||[p.pos]
    const phase=frozen?trail.length-1:Math.max(0,trail.length-1-Math.max(0,s.delay-14)/5)
    const a=points[trail[Math.floor(phase)]],z=points[trail[Math.ceil(phase)]],fract=phase%1
    const together=b.players.filter(o=>o.pos===p.pos)
    // Keep stacked players distinct at the outermost stops too.
    const half=(together.length-1)*18
    const shift=together.indexOf(p)*36-half
    const x=Math.min(850-half,Math.max(23+half,a[0]+(z[0]-a[0])*fract))+shift
    const y=a[1]+(z[1]-a[1])*fract-13-9*Math.sin(Math.PI*fract)
    if (turn===p.id){glow(x,y,41,seat[p.id]+'cc');disc(x,y,25+2*Math.cos(6*t),gold)}
    face(p,x,y,18)
    disc(x,y+19,10,seat[p.id]);text(p.id+1,x,y+20,13,black,16)
  }
  if(s.dice.length&&rollAge<30){
    const spin=rolling?Math.sin(rollAge*Math.PI/18):0
    const w=86*s.dice.length
    plate(436-w/2-18,287,w+36,135,black)
    text('P'+(s.rolledBy+1)+'   /   '+(rolling?'ROLLING':'ROLLED '+s.dice.reduce((a,v)=>a+v,0)),436,397,20,gold,w+4)
    for(const [i,n] of s.dice.entries()){
      c.save()
      c.translate(436+(i-(s.dice.length-1)/2)*86,338-spin*42)
      c.rotate(spin*(i?-.42:.42))
      die(0,0,rolling?1+Math.floor(rollAge*.53+i)%6:n,66)
      c.restore()
    }
  }
  // Fixed player strip. Numbers and color cues match the pieces below.
  const w=1260/b.players.length
  for(const p of b.players){
    const x=10+p.id*w, hot=turn===p.id
    plate(x,10,w-5,74,hot?seat[p.id]:blue)
    portrait(p,x+3,10,83,74,hot)
    text('P'+(p.id+1)+'  '+p.name.toUpperCase(),x+90,34,25,hot?black:white,w-115,'left')
    text((s.tour?p.stars+(p.stars===1?' STAR':' STARS')+'   /   $'+p.cookies:'$'+p.cookies+'   /   $'+worth(b,p.id)+' NET'),x+90,63,19,hot?black:seat[p.id],w-115,'left')
  }
  const age=s.time-s.changedAt
  if(age<1)for(const p of b.players){
    const delta=s.changes[p.id]
    if(!delta)continue
    const x=10+(p.id+.5)*w,y=103+(frozen?0:age*27)
    plate(x-52,y-20,104,39,black)
    text((delta>0?'+$':'−$')+Math.abs(delta),x,y,24,delta>0?'#74ffaf':pink,92)
  }
  rect(0,647,880,73,black)
  text(s.headline,32,672,23,gold,792,'left')
  text(s.tour?'+  CASH      −  FEE      ?  WILD CARD      P  PERK      !  CLUB      $  MERCH':'COLORED STRIPS GROUP CLUBS     /     P1–P4 SHOW OWNERS     /     $ SHOWS PRICE OR FEE',32,702,16,lilac,808,'left')
  // The action rail displays exactly the actions sent by the simulation.
  rect(880,94,389,616,gradient(94,616,'#282542','#121024'))
  rect(880,94,389,161,gradient(94,161,main+'68','#121024'))
  rect(880,94,389,5,tint)
  if(player){
    portrait(player,882,99,154,151,true)
    text('PLAYER '+(turn+1)+(player.isBot?'  /  CPU':''),1044,131,17,tint,198,'left')
    text(player.name.toUpperCase(),1044,171,31,white,201,'left')
    s.dice.forEach((n,i)=>die(1067+i*47,219,n,36))
    text(s.delay?'WAIT':Math.max(0,20-Math.floor(s.age/60))+'s',1242,220,20,lilac,93,'right')
    rect(898,250,350,2,'#4e4569')
    if(!s.delay)rect(898,250,350*Math.max(0,1-s.age/1200),3,s.age>900?pink:tint)
    text((s.delay?'Next up':turn===g.me&&q.kind==='menu'?'Your turn':labels[q.kind]||'Choose').toUpperCase(),904,282,28,tint,288,'left')
    if(s.options.length>3)text((s.cursor+1)+'/'+s.options.length,1248,284,17,lilac,60,'right')
    const first=Math.max(0,Math.min(s.options.length-3,s.cursor-1))
    s.options.slice(first,first+3).forEach((o,j)=>{
      const y=310+54*j,active=!s.delay&&j+first===s.cursor
      plate(900,y,350,47,active?gold:'#34304f')
      text((active?'›  ':'')+o.label,921,y+25,23,active?black:white,309,'left')
    })
    if(q.kind==='goal'){
      rect(912,390,314,12,black)
      rect(1010,390,118,12,gold)
      rect(912+314*(s.age%90)/90-4,382,8,28,white)
    }
    const note=selected?.note||''
    let row='',lineY=506
    for(const word of note.split(' ')){
      if(row.length+word.length>27){
        text(row,904,lineY,19,white,336,'left',true)
        lineY+=25;row=''
      }
      row+=(row?' ':'')+word
    }
    text(row,904,lineY,19,white,336,'left',true)
    text(s.tour?'BOOK A STAR   /   $'+b.star.price:'PAYDAY   /   +$50',904,606,17,tint,341,'left')
  }else{
    text(s.finished?'FINAL SCORES':'MINI GAME',1074,380,43,gold)
  }
  rect(904,633,340,2,'#453c5e')
  if(globalThis.matchMedia?.('(pointer:coarse)').matches){
    text('TAP AN OPTION TO PLAY',904,659,18,gold,338,'left')
    text('AUTO-PICK LETS THE CPU CHOOSE',904,690,18,white,338,'left')
  }else{
    text('SELECT WITH MOVEMENT KEYS',904,659,18,gold,338,'left')
    text('CLICK A CHOICE OR PRESS CONFIRM',904,690,18,white,338,'left')
  }
  c.restore()
}
