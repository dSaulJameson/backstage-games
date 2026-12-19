import { ink, white, gold, red, cyan, rect, oval, shape, text, line, star, grad, glow } from './art.js'
import {art} from '../../art.js'
import {stageImage} from '../../stages.js'

let house
export const standsImage=()=>house?.im
export function loadStands(){
  if(!globalThis.document?.querySelector('meta[name="stands-art"]'))return
  if(!house){
    const im=new Image()
    im.src=art('/arcade/ring/stands.webp')
    house={im,ready:im.decode().catch(()=>{})}
  }
  return house.ready
}

// The house screens cut to the pair fighting for a fall. Reuse preloaded
// cast portraits, including the same artwork as the character selector.
function screens(c,g,s,t){
  const lead=s.players.find(p=>p.action==='pin')||s.players.find(p=>p.action==='toss')
  const seat=lead?.index??Math.floor(t/5)%s.players.length
  for(const d of [-1,1]){
    const p=d<0?s.players[seat]:s.players[lead?.other??((seat+1)%s.players.length)]
    const x=d<0?452:645,tint=[red,cyan,gold,'#69ed9c'][p.index]
    c.save()
    rect(c,x-6,107,195,128,ink)
    rect(c,x,112,183,119,tint)
    c.beginPath();c.rect(x+3,115,177,113);c.clip()
    rect(c,x,115,183,113,grad(c,115,113,ink,tint))
    for(let j=0;j<8;j++)shape(c,[x+92,180,x+j*45-130,111,x+j*45-106,111],tint+'68')
    if(!g.bust?.(c,p.character,x+92,279,165,-d))g.head(c,p.character,x+92,159,104,-d)
    for(let i=0;i<112;i+=4)rect(c,x,115+i,183,1.2,'#05031377')
    c.restore()
  }
  text(c,lead?.action==='pin'?'PIN':'VS',640,160,36,55,gold,8)
}

function grandstand(c,g,s,t){
  if(!house)loadStands()
  if(house?.im.naturalWidth){
    const im=house.im
    c.drawImage(im,-16,17,1312,315)
    // The close bleacher sections flank the ramp. Lower rows in shadow.
    for(const i of [0,1]){
      c.save()
      c.beginPath()
      c.rect(i?1060:0,287,220,398)
      c.clip()
      const x=i?1050:0
      c.drawImage(im,(im.width-332)*i,im.height*.35,332,im.height*.65,x,288,230,408)
      rect(c,x,288,230,408,grad(c,288,408,'#05031a70','#0c0929ac','#040211cf'))
      c.restore()
    }
    rect(c,0,89,1280,245,grad(c,89,245,'#05041617','#0c093370','#07051d77'))
    if(s.players.length>2)screens(c,g,s,t)
    return
  }
  // Sample only the audience band. The ring itself covers the lower rows.
  for(const [i,id,y,h] of [[0,'store',.494,.134],[1,'mothership',.582,.14]]){
    const image=stageImage(id,g.preview)
    if(!image.naturalWidth){crowd(c,t,i,0,1320,174+i*85,29,.9);continue}
    for(let x=i?-90:0;x<1280;x+=742)
      c.drawImage(image,0,y*image.naturalHeight,image.naturalWidth,h*image.naturalHeight,x,114+i*80,742,99)
    rect(c,0,114+i*80,1280,99,grad(c,114+i*80,99,'#100831c0','#23144521','#0a06287b'))
  }
  rect(c,0,181,1280,18,ink)
  for(let x=-60;x<1280;x+=62){
    const light=x<640?red:cyan
    const dx=x+(t*76)%62
    for(let i=0;i<3;i++)shape(c,[dx+i*9,184,dx+8+i*9,190,dx+i*9,196,dx+4+i*9,190],light)
  }
  for(const x of [0,1080]){
    const side=x?cyan:red
    for(let i=0;i<5;i++)crowd(c,t,3+i,x,200+x,335+i*54,40,1.07)
    glow(c,x+93,398,248,side+'68')
  }
  screens(c,g,s,t)
}

// The overhead lights, ringside audience and raised ring are drawn in depth order.
function crowd(c,t,row,x0,x1,y,step,scale){
  const tones=['#24294a','#272343','#2d2444','#41294e','#2a3251','#493257','#201c3e']
  for(let i=0,x=x0;x<x1;i++,x+=step) {
    c.save()
    c.translate(x,y+Math.sin(i*63+row)*8*scale+4*Math.sin(i*31+t*5+row))
    c.scale(scale,scale)
    const tone=tones[(i*3+row)%tones.length],rim=i%3===0?'#865175':'#576a93'
    if((i+row)%3===1){
      const tip=-65+14*Math.sin(t*8+i)
      const arm=[6,-12,23,-24,26,tip]
      line(c,arm,rim,13);line(c,arm,tone,10)
      oval(c,26,tip,7,7,tone,rim)
    }
    oval(c,0,-25,13,16,tone,rim)
    shape(c,[-25,34,-20,-8,-8,-14,9,-14,21,-4,25,34],tone,rim)
    if(i%7===4) {
      line(c,[-19,-35,12,-36],gold,3)
      rect(c,-10,-28,7,5,ink);rect(c,1,-28,7,5,ink)
    }
    if((i+row*3)%12===7) {
      rect(c,-22,-67,44,30,white)
      text(c,['BOO!','10','KO','YES!','OMG'][row%5],0,-51,22,41,ink)
    }
    c.restore()
  }
}
function post(c,x,y){
  const d=x<640?1:-1
  rect(c,x-11,y-148,22,160,ink)
  rect(c,x-7,y-145,6,153,'#9899b7')
  oval(c,x,y-145,11,5,'#fdf2e2',ink)
  for(let i=0;i<3;i++){
    const h=y-126+i*42
    rect(c,x-17+d*5,h-18,34,36,ink)
    rect(c,x-15+d*5,h-16,30,30,d>0?'#99243e':'#16456d')
    line(c,[x-12+d*5,h-13,x+11+d*5,h-13],d>0?red:cyan,3)
    star(c,x+d*5,h-2,10,white)
  }
}

export function backdrop(c,g,s,t){
  rect(c,-12,-12,1304,744,grad(c,0,490,'#08071a','#32205d','#0e102c','#061222'))
  grandstand(c,g,s,t)
  if(!house?.im.naturalWidth)for(const d of [-1,1]){
    const x=640+d*344,tint=d===-1?red:cyan
    rect(c,x-149,165,298,44,ink)
    rect(c,x-149,166,298,41,grad(c,166,41,tint,tint+'7b',ink))
    text(c,'THE LAST LAUGH',x,188,32,238,white,4)
    for(let y=168;y<207;y+=4)rect(c,x-149,y,298,1,'#18093270')
    for(let dx=-1;dx<=1;dx+=2)star(c,x+dx*132,187,11,gold)
  }
  for(let i=0;i<7;i++){
    const x=45+i*196, pt=x+280*Math.sin(i*3.5+t*.64)
    shape(c,[x-17,103,x+17,103,pt+140,330,pt-140,330],i%2?'#2ccfff1d':'#fa3f7b21')
  }
  rect(c,0,102,1280,18,'#090921')
  for(let i=0;i<42;i++)line(c,[i*32,103,i*32+16,118,i*32+32,103],'#534865',3)
  for(let i=0;i<22;i++){
    const x=10+i*60
    const bright=.5+.5*Math.sin(t*3+i*.75)
    glow(c,x,113,34+bright*16,i%2?'#37d0ffa8':'#ee518aaa')
    for(const dx of [-13,0,13])oval(c,x+dx,113,5,4,bright>.65?white:'#beb5ea')
  }
  c.save();c.globalCompositeOperation='lighter'
  for(let i=0;i<8;i++){
    const time=t*.91+i*.367,level=1-time%1
    const blink=640+588*Math.sin((Math.floor(time)+i*132)*875)
    const y=230+i%4*15
    c.globalAlpha=level**4
    glow(c,blink,y,116,'#afd8ffcf')
    shape(c,[blink-121,y,blink,y-4,blink+121,y,blink,y+3],cyan)
    star(c,blink,y,22,white)
  }
  c.restore()
  // Ring apron, beveled canvas and hand-painted centre seal.
  shape(c,[60,654,1220,654,1220,760,60,760],ink)
  for(let i=0;i<26;i++){
    const x=i*50
    shape(c,[x,673,x+16,673,x-38,727,x-54,727],i<13?'#9f1534':'#174d7f')
  }
  rect(c,411,667,458,53,ink)
  text(c,'BACKSTAGE GAMES',640,696,30,345,gold)
  for(const x of [446,486,794,834])star(c,x,695,12,white)
  shape(c,[185,301,1095,301,1220,656,60,656],grad(c,301,354,'#384982','#93b7e7','#bdddeb','#6c99c3'),ink,6)
  c.save();c.clip()
  // Overhead light banks feather into a colder pool across the broadcast mat.
  for(const x of [220,1040]){
    c.save();c.translate(x,421);c.scale(1,.52)
    glow(c,0,0,433,'#fffcf2a9')
    c.restore()
  }
  for(let i=0;i<4;i++){
    const x=238+i*267
    line(c,[x,303,x+(x-640)*.19,651],'#0b244336',2)
    line(c,[x+2,303,x+2+(x-640)*.19,651],'#ffffff68',1)
  }
  for(const d of [-1,1]){
    const color=d<0?'#ef2551':'#08d7fc'
    const x=640+d*475
    shape(c,[x-d*60,290,x+d*128,290,x+232*d,661,x-124*d,661,x-21*d,520,x-89*d,510,x+48*d,371,x-93*d,411],color+'55')
    for(let i=0;i<5;i++)line(c,[x-d*(50+i*21),293,x+d*(30-i*21),661],color+'36',4)
  }
  for(let i=0;i<200;i++)rect(c,60,301+i*1.8,1160,.75,'#e2eaff13')
  c.restore()
  shape(c,[205,313,1075,313,1195,644,85,644],null,'#e4f4ff95',3)
  for(let i=0;i<36;i++){
    const x=640+Math.sin(i*409)*400,y=344+Math.sin(i*67)*9+i*8
    line(c,[x,y,x+2,y-1,x+20,y+1],'#192c5b22',1.2)
  }
  c.save()
  c.translate(640,478);c.scale(1,.52);c.rotate(-.06)
  oval(c,0,0,240,240,'#132247','#c3d5dc',5)
  oval(c,0,0,216,216,'#243e69','#859fc2',3)
  for(let j=0;j<60;j++){
    const a=j*Math.PI/30
    line(c,[Math.cos(a)*218,Math.sin(a)*218,Math.cos(a)*236,Math.sin(a)*236],j<30?red:cyan,5)
  }
  for(let i=-2;i<=2;i++)star(c,i*52,-109+Math.abs(i)*9,19,'#9cb9cc')
  c.transform(1,0,-.12,1,0,0)
  text(c,'THE LAST',0,-27,95,355,'#f6efdb')
  text(c,'LAUGH',0,62,91,360,'#f9bb42')
  c.restore()
  for (let i=0;i<3;i++){
    const pts=[60,654-126+i*42,185,301-126+i*42,1095,301-126+i*42,1220,654-126+i*42]
    line(c,pts,ink,11)
    line(c,pts,[red,white,cyan][i],7)
    line(c,pts.map((n,j)=>j%2?n-2:n),'#fff6d994',1.8)
  }
  post(c,185,301);post(c,1095,301)
}
export function front(c){
  for(let i=0;i<3;i++){
    const y=654-126+42*i
    c.save()
    c.globalAlpha=.48
    const coords=[60,y,354,y+15,640,y+20,927,y+15,1220,y]
    line(c,coords,ink,8);line(c,coords,[red,white,cyan][i],4)
    c.restore()
  }
  post(c,60,654);post(c,1220,654)
}
