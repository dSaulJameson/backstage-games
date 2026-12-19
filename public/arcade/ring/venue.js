import { ink, white, gold, red, cyan, rect, oval, shape, text, line, star, grad, glow } from './art.js'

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

export function backdrop(c,t){
  rect(c,-12,-12,1304,744,grad(c,0,490,'#08071a','#32205d','#0e102c','#061222'))
  for(let i=0;i<7;i++){
    const x=45+i*196, pt=x+280*Math.sin(i*3.5+t*.64)
    shape(c,[x-17,103,x+17,103,pt+140,330,pt-140,330],i%2?'#2ccfff1d':'#fa3f7b21')
  }
  crowd(c,t,1,0,1320,212,24,.72)
  line(c,[0,237,1280,237],'#090921',26)
  line(c,[0,233,1280,233],'#ad67c7',4)
  crowd(c,t,2,0,1320,279,30,.9)
  for (const x of [0,1080]){
    for(let i=0;i<5;i++)crowd(c,t,3+i,x,200+x,335+i*54,40,1.07)
  }
  for(let i=0;i<22;i++){
    const x=10+i*60
    const bright=.5+.5*Math.sin(t*3+i*.75)
    glow(c,x,113,34+bright*16,i%2?'#37d0ffa8':'#ee518aaa')
    oval(c,x,113,9,5,bright>.7?white:'#beb5ea')
  }
  const blink=640+560*Math.sin(Math.floor(t*4)*875)
  glow(c,blink,260,42,'#d5ffffbb')
  star(c,blink,260,13,white)
  // Ring apron, beveled canvas and hand-painted centre seal.
  shape(c,[60,654,1220,654,1220,760,60,760],ink)
  for(let i=0;i<26;i++){
    const x=i*50
    shape(c,[x,673,x+16,673,x-38,727,x-54,727],i<13?'#9f1534':'#174d7f')
  }
  rect(c,411,667,458,53,ink)
  text(c,'BACKSTAGE GAMES',640,696,30,345,gold)
  for(const x of [446,486,794,834])star(c,x,695,12,white)
  shape(c,[185,301,1095,301,1220,656,60,656],grad(c,301,354,'#416188','#91afd0','#6487ab'),ink,6)
  shape(c,[205,313,1075,313,1195,644,85,644],null,'#e4f4ff95',3)
  for(let i=0;i<36;i++){
    const x=640+Math.sin(i*409)*400,y=344+Math.sin(i*67)*9+i*8
    line(c,[x,y,x+2,y-1,x+20,y+1],'#192c5b22',1.2)
  }
  c.save()
  c.translate(640,478);c.scale(1,.52);c.rotate(-.06)
  oval(c,0,0,240,240,'#2c5071','#c3d5dc',5)
  oval(c,0,0,216,216,'#3c6082','#859fc2',3)
  for(let i=-2;i<=2;i++)star(c,i*52,-109+Math.abs(i)*9,19,'#9cb9cc')
  c.transform(1,0,-.12,1,0,0)
  text(c,'THE LAST',0,-27,95,355,'#f6efdb')
  text(c,'LAUGH',0,62,91,360,'#f9bb42')
  c.restore()
  for (let i=0;i<3;i++){
    const pts=[60,654-126+i*42,185,301-126+i*42,1095,301-126+i*42,1220,654-126+i*42]
    line(c,pts,ink,9)
    line(c,pts,[red,white,cyan][i],5)
  }
  post(c,185,301);post(c,1095,301)
}
export function front(c){
  for(let i=0;i<3;i++){
    const y=654-126+42*i
    c.save()
    c.globalAlpha=.54
    const coords=[60,y,354,y+15,640,y+20,927,y+15,1220,y]
    line(c,coords,ink,8);line(c,coords,[red,white,cyan][i],4)
    c.restore()
  }
  post(c,60,654);post(c,1220,654)
}
