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

  // Neon strip and the club rooftops behind both routes.
  const grad=c.createLinearGradient(0,80,0,650)
  grad.addColorStop(0,'#15122f');grad.addColorStop(.49,'#422059');grad.addColorStop(.88,'#b02e59');grad.addColorStop(1,black)
  rect(0,0,1280,720,black);rect(0,91,880,570,grad)
  c.save();c.beginPath();c.rect(0,91,880,566);c.clip()
  for(let i=0;i<4;i++){
    const x=110+i*190,y=470+Math.sin(i)*84,d=110*Math.sin(i*3+t*.6)
    poly(i%2?'#ffbd3720':'#598fff25',x,y,x+d-90,92,x+d+110,92)
  }
  for(let i=0;i<29;i++) {
    const x=i*31,y=314+(i*67%19)*11
    rect(x,y,32,650-y,'#211832');rect(x+5,y-8,20,9,'#211832')
    if(i%3===1)line(x+14,y-7,x+14,y-26,2,black)
    for(let j=0;j<20;j++) if((i+j*37)%5>1)
      rect(x+4+8*(j%3),y+5+Math.floor(j/3)*13,5,6,(i+j)%7?'#ffe25052':'#7eceff92')
  }
  for(let i=0;i<19;i++){
    const y=421+(i*71%129)
    rect(i*47,y,48,660-y,'#130f29')
    rect(i*47+2,y,44,3,i%2?'#773656':'#39425f')
  }
  for(let i=0;i<25;i++)line(i*42,617,i*42-115,720,2,'#33203f')
  c.restore()
  const title=s.tour?'HEADLINER TOUR':'CLUB EMPIRE'
  rect(0,90,880,40,black)
  text(title,21,111,25,white,238,'left')
  text(s.tour?'MOST STARS WINS':'HIGHEST NET WORTH WINS',435,112,18,lilac,310)
  text((s.tour?'NIGHT  ':'ROUND  ')+Math.min(b.round,b.rounds)+' / '+b.rounds,850,111,22,gold,160,'right')

  if (s.tour) {
    for(const [w,color] of [[22,'#09071d'],[16,'#464360'],[12,'#221f38']]){
      for(const sp of SPACES)for(const to of sp.next)line(...points[sp.id],...points[to],w,color)
    }
    for(const sp of SPACES){
      const [x,y]=points[sp.id]
      for(const to of sp.next){
        const [xx,yy]=points[to]
        c.save();c.translate((x+xx)/2,(y+yy)/2);c.rotate(Math.atan2(yy-y,xx-x))
        poly('#b8adcd',-3,-3,3,0,-3,3);c.restore()
      }
      disc(x,y,13,black);disc(x,y,11.5,tourColor[sp.type]||white)
      if (sp.type==='C'||sp.type==='X') {
        rect(x-5,y-1.5,10,3,black)
        if (sp.type==='C')rect(x-1.5,y-5,3,10,black)
      } else text(tourIcon[sp.type]||'!',x,y+1,14,black,19)
    }
    const [sx,sy]=points[b.star.space]
    disc(sx,sy,20,black);star(sx,sy,19+2*Math.sin(t*5),gold)
    if (player) {
      const d=DIST[player.pos][b.star.space]
      plate(130,324,165,85,black)
      text('STAR  $'+b.star.price,212,350,27,gold,134)
      text(d+(d===1?' STOP AWAY':' STOPS AWAY'),212,386,18,white,130)
      plate(560,349,146,65,black)
      text(b.finalStretch?'FINAL LEGS':'ON TOUR',633,369,21,white)
      text(b.finalStretch?'DOUBLE CASH':'ROLL  1 – 10',633,395,17,cyan)
    }
  } else {
    for(const [i,{deed}] of SPACE_LIST.entries()){
      const [x,y]=points[i], d=DEEDS[deed],owner=b.owner[deed]
      const tone=!d?gold:d.street>=0?STREETS[d.street].color:d.kind==='stop'?lilac:'#70deb1'
      rect(x-37,y-21,74,43,black)
      rect(x-35,y-20,70,40,b.tucked[deed]?'#342d38':owner>=0?seat[owner]+'36':'#262441')
      rect(x-35,y-20,70,5,tone)
      text(titleFor(i),x,y-4,14,!d?gold:white,65)
      const tag=d ? owner>=0?'P'+(owner+1)+(b.tucked[deed]?' OFF':'  $'+feeOf(b,deed)):'$'+d.price:i===0?'+$50':i===20?'$'+b.jar:'•'
      text(tag,x,y+11,13,seat[owner]||lilac,62)
    }
    c.save();c.translate(436,356);c.rotate(-.064)
    plate(-234,-70,468,155,black,20)
    plate(-222,-61,444,137,pink,20)
    plate(-216,-55,432,125,blue,20)
    for(let i=0;i<20;i++)for(const y of [-59,74])disc(-195+i*20+(y<0?20:0),y,2.9,white)
    const d=DEEDS[q?.deed??selected?.action.deed??selected?.action.offer?.get]
    text(d?'ON THE CIRCUIT':'THE COMEDY CIRCUIT',0,-29,18,cyan)
    text(d?d.name.toUpperCase():'CLUB EMPIRE',0,13,50,white,369)
    text(d?d.street>=0?STREETS[d.street].name.toUpperCase():'TOUR SERVICES':'TIP JAR    $'+b.jar,0,52,18,gold)
    c.restore()
    if (player) {
      text('P'+(turn+1)+'   /   CASH $'+player.cookies+'      •      NET WORTH $'+worth(b,turn),436,485,22,white,532)
      text(player.inTimeout?'BENCHED':player.cards.map(card=>card.id==='pass'?'BACKSTAGE PASS':'HALF OFF').join('    +    '),436,520,17,gold,525)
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
    const phase=Math.max(0,trail.length-1-Math.max(0,s.delay-14)/5)
    const a=points[trail[Math.floor(phase)]],z=points[trail[Math.ceil(phase)]],fract=phase%1
    const together=b.players.filter(o=>o.pos===p.pos)
    // Keep stacked players distinct at the outermost stops too.
    const half=(together.length-1)*18
    const shift=together.indexOf(p)*36-half
    const x=Math.min(850-half,Math.max(23+half,a[0]+(z[0]-a[0])*fract))+shift
    const y=a[1]+(z[1]-a[1])*fract-13-9*Math.sin(Math.PI*fract)
    if (turn===p.id)disc(x,y,25+2*Math.cos(6*t),gold)
    face(p,x,y,18)
    disc(x,y+19,10,seat[p.id]);text(p.id+1,x,y+20,13,black,16)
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
  rect(0,647,880,73,black)
  text(s.headline,32,672,23,gold,792,'left')
  text(s.tour?'+  CASH      −  FEE      ?  WILD CARD      P  PERK      !  CLUB      $  MERCH':'COLORED STRIPS GROUP CLUBS     /     P1–P4 SHOW OWNERS     /     $ SHOWS PRICE OR FEE',32,702,16,lilac,808,'left')
  // The action rail displays exactly the actions sent by the simulation.
  rect(880,94,389,616,'#17152b')
  rect(880,94,389,5,tint)
  if(player){
    portrait(player,882,99,154,151,true)
    text('PLAYER '+(turn+1)+(player.isBot?'  /  CPU':''),1044,131,17,tint,198,'left')
    text(player.name.toUpperCase(),1044,171,31,white,201,'left')
    s.dice.forEach((n,i)=>die(1067+i*47,219,n,36))
    text(s.delay?'WAIT':Math.max(0,20-Math.floor(s.age/60))+'s',1242,220,20,lilac,93,'right')
    rect(898,250,350,2,'#4e4569')
    text((labels[q.kind]||'Choose').toUpperCase(),904,282,28,tint,288,'left')
    if(s.options.length>3)text((s.cursor+1)+'/'+s.options.length,1248,284,17,lilac,60,'right')
    const first=Math.max(0,Math.min(s.options.length-3,s.cursor-1))
    s.options.slice(first,first+3).forEach((o,j)=>{
      const y=310+54*j,active=j+first===s.cursor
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
  text('MOVE  SELECT       A  CONFIRM',904,659,18,gold,338,'left')
  text('B  ROLL OR PASS      C  AUTO-PICK',904,690,18,white,338,'left')
  c.restore()
}
