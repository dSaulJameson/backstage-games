import {actionLabel} from '../input.js'
import {here,lanes,laps,colors} from './courses.js'
import {costume} from '../../costumes.js'
const ink='#100e22',gold='#ffcf32',white='#fff9dc'
const tau=Math.PI*2
function rect(g,color,x,y,w,h){g.fillStyle=color;g.fillRect(x,y,w,h)}
function box(g,color,x,y,w,h,r=9){g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function disc(g,color,x,y,r,a=r){g.fillStyle=color;g.beginPath();g.ellipse(x,y,r,a,0,0,tau);g.fill()}
function poly(g,color,...a){
  g.fillStyle=color;g.beginPath();g.moveTo(a[0],a[1])
  for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
  g.closePath();g.fill()
}
function label(g,txt,x,y,size,color=white,align='center',stroke=0){
  g.font=size+'px Anton';g.textAlign=align;g.textBaseline='middle'
  if(stroke){g.lineWidth=stroke;g.strokeStyle=ink;g.strokeText(txt,x,y)}
  g.fillStyle=color;g.fillText(txt,x,y)
}
function grad(g,y,h,...colors){
  const v=g.createLinearGradient(0,y,0,y+h)
  colors.forEach((c,i)=>v.addColorStop(i/(colors.length-1),c))
  return v
}
const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
function halo(g,x,y,w,h,tint){
  g.save()
  g.translate(x,y);g.scale(w,h)
  const glow=g.createRadialGradient(0,0,0,0,0,1)
  glow.addColorStop(0,tint);glow.addColorStop(1,tint.slice(0,7)+'00')
  rect(g,glow,-1,-1,2,2)
  g.restore()
}
// Paint the skyline and its broken reflections once per course. Only the
// visible portion is scrolled each frame. No external textures or requests.
const ports=new WeakMap()
function harbor(t){
  if(ports.has(t))return ports.get(t)
  const n=t.night,c=document.createElement('canvas')
  c.width=2560;c.height=440
  const g=c.getContext('2d')
  let seed=n?120:287
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let j=0;j<3;j++){
    const line=n?['#6141aa','#382977','#15163c']:['#ef9270','#b45873','#502455']
    for(let x=0;x<2560;){
      const w=13+Math.floor(random()*47),h=12+Math.floor(random()*(n?137:95)*(1-j*.27)),y=256-h
      const glass=n?(random()>.45?'#67d7ff':'#ff77d7'):(random()>.3?'#ffbb74':'#ff8461')
      rect(g,line[j],x,y,w,h+6)
      rect(g,'#070e384a',x,y,w*.25,h+4)
      rect(g,glass,x+w*.25,y,w*.75,1)
      if(w>28&&h>43){
        rect(g,line[j],x+w*.24,y-7,w*.51,7)
        rect(g,line[j],x+w*.41,y-19,2,15)
        disc(g,glass,x+w*.41,y-19,1.7)
      }
      if(j)for(let v=7;v<h-3;v+=8){
        for(let u=3;u<w-5;u+=7)if(random()>.42)rect(g,random()>.4?glass:'#fffbdf40',x+u,y+v,4,3)
      }
      if(n&&j===2&&random()>.53){
        rect(g,glass,x+2,y,2,h)
        halo(g,x+3,y+h*.5,23,h,glass+'60')
      }
      x+=w+Math.floor(random()*6)
    }
  }
  for(const x of [385,1780]){
    g.save()
    g.translate(x,169)
    if(n){
      // Observation deck, two antenna levels and crossed searchlights.
      for(const d of [-1,1]){
        poly(g,'#9febff21',0,-69,177*d,-169,119*d,-169)
        poly(g,'#14113c',d*5,-63,d*24,91,d*8,91,0,-56)
        poly(g,'#ff45b1',d*4,-72,d*16,84,d*12,84,0,-70)
      }
      rect(g,'#532d7e',-3,-139,6,77)
      rect(g,'#a4edff',-1,-143,2,62)
      for(const y of [-105,-71]){
        const r=y===-71?44:16
        disc(g,'#140e37',0,y,r,11)
        disc(g,'#94edff',0,y-3,r,5)
        disc(g,'#0e1348',0,y-5,r*.81,4)
        halo(g,0,y,r+29,25,'#05dcff91')
      }
      disc(g,'#fff',0,-143,3)
      halo(g,0,-143,35,32,'#fa2479df')
    }else{
      // Boardwalk Ferris wheel with open trusses and individual gondolas.
      for(let j=0;j<20;j++){
        g.rotate(tau/20)
        rect(g,'#521947',-.8,-75,1.6,74)
        poly(g,'#872f54',0,-76,24,-72,24,-70,0,-74)
        poly(g,'#682545',0,-65,21,-62,21,-60,0,-63)
        disc(g,'#fff8b5',0,-70,2)
        disc(g,'#58214d',0,-79,6,5)
        disc(g,j%2?'#f7684c':'#f4b439',0,-80,4,3)
      }
      for(const d of [-1,1])poly(g,'#572450',-3,0,3,0,d*42,92,d*29,92)
      disc(g,'#401742',0,0,14)
      disc(g,'#ffb250',0,0,8)
      halo(g,0,0,101,101,'#ff922950')
    }
    g.restore()
  }
  rect(g,n?'#151336':'#512152',0,255,2560,7)
  for(let i=0;i<2560;i+=11)rect(g,n?'#66edff':'#ffdc7d',i,257,6,2)
  rect(g,n?grad(g,262,178,'#302067','#0b0e34'):grad(g,262,178,'#fd9a68','#632756'),0,262,2560,178)
  g.globalAlpha=.48
  for(let y=262;y<440;y+=2){
    const x=Math.round((random()-.5)*(y-249)*.23)
    g.drawImage(c,0,259-Math.floor((y-262)*.75),2560,2,x,y,2560,2)
  }
  for(let j=0;j<1100;j++){
    const y=262+random()*177
    rect(g,random()>.42?'#fefabc66':'#0d1c4d99',random()*2560,y,random()*(y-251)*.48+3,1+random()*1.8)
  }
  ports.set(t,c)
  return c
}
function sky(g,t,yaw,horizon){
  const n=t.night
  rect(g,n?grad(g,0,265,'#11083e','#3724a4','#e340af'):grad(g,0,275,'#5e399f','#ec5072','#ffbd55','#ffea91'),0,0,1280,300)
  const x=((827-yaw/tau*1512)%1512+1512)%1512-118
  halo(g,x,154,410,221,n?'#6889ff9e':'#ffde71cf')
  if(!n)for(let i=0;i<16;i++){
    const left=(i*191+1980-yaw*71)%1710-220,y=40+(i*211)%158
    poly(g,'#ffc0a23d',left,y,left+67,y-4,left+111,y-14,left+153,y-5,left+278,y+2)
  }
  disc(g,n?'#87eeff22':'#ffeb762d',x,154,123)
  disc(g,n?'#aff7ff':'#fff7ac',x,154,79)
  if(n){
    disc(g,'#402084',x-26,132,68)
    for(let i=0;i<86;i++)rect(g,'#abdfff',i*87%1280,i*47%168,2,2)
  }else for(let i=0;i<5;i++)rect(g,'#ffa555',x-82,161+i*14,164,2+i)
  const city=harbor(t),scroll=(yaw/tau+1)*city.width%city.width
  const shore=horizon-255
  rect(g,n?'#0b0e34':'#632756',0,shore+439,1280,320)
  g.drawImage(city,-scroll,shore)
  if(scroll>1280)g.drawImage(city,city.width-scroll,shore)
  halo(g,x,214,360,128,n?'#d849fb40':'#ffc65290')
  if(!n){
    halo(g,x,162,326,8,'#fffec8b3')
    for(let i=1;i<4;i++)disc(g,'#ffdeb31c',x+(640-x)*i*.55,161+i*69,7+i*10)
  }
}
function strip(g,a,b,left,right,color){
  poly(g,color,a.x+a.s*left,a.y+.7,a.x+a.s*right,a.y+.7,b.x+b.s*right,b.y-.7,b.x+b.s*left,b.y-.7)
}
function road(g,t,rows){
  const n=t.night
  // Paint from verge to centre. Each layer covers the joins of the layer
  // below instead of letting antialiased red kerb lines leak across the road.
  for(let layer=0;layer<4;layer++){
    const w=[8.25,7.48,7,6.65][layer]
    for(let i=rows.length-2;i>=0;i--){
      const a=rows[i],b=rows[i+1],alt=a.i%8<4
      const tint=layer===0?(n?'#181738':'#954856')
        :layer===1?(alt?white:n?'#f425aa':'#fa2940')
        :layer===2?(n?'#34315b':'#564969')
        :n?(alt?'#242044':'#29254d'):(alt?'#3a3655':'#413956')
      strip(g,a,b,-w,w,tint)
    }
  }
  for(let i=rows.length-2;i>=0;i--){
    const a=rows[i],b=rows[i+1],z=a.i
    const alt=z%8<4
    // Narrow specular ribbons reflect the track lights on the racing line.
    // The road already makes one projection per metre, so the reflections
    // follow its bends without resampling the world or a full-screen blur.
    if(i<47){
      const gleam=(1+Math.cos(z*.52))*.5,next=(1+Math.cos(b.i*.52))*.5
      for(const d of [-1,1]){
        const edge=d*6.54
        poly(g,n?(d<0?'#22d9fc29':'#ef47f22d'):'#ff985b22',
          a.x+a.s*edge,a.y,a.x+a.s*(edge-d*(1+gleam)),a.y,
          b.x+b.s*(edge-d*(1+next)),b.y,b.x+b.s*edge,b.y)
        strip(g,a,b,edge,edge-d*.19,n?'#66ebff3a':'#ffdf7c30')
        strip(g,a,b,d*3.67,d*4.06,'#0a04261c')
        const fleck=3.5+2.6*Math.sin(z*137)
        strip(g,a,b,d*fleck,d*(fleck+.022),'#f2e4ff23')
      }
    }
    if(z<=2){
      for(let j=-7;j<7;j++)strip(g,a,b,j,j+1,(z+j)%2?white:ink)
    }else if(z%10<4){
      for(const x of [-2.25,2.25])strip(g,a,b,x-.06,x+.06,'#fff7df95')
    }
    for(const x of [-6.58,6.58])strip(g,a,b,x-.055,x+.055,n?'#56f7ff':'#ffc955')
    for(const dir of [-1,1]){
      const x=dir*8.2,u=a.x+a.s*x,v=b.x+b.s*x
      poly(g,alt?'#221c3e':'#342842',u,a.y+1,v,b.y+1,v,b.y-b.s*.8,u,a.y-a.s*.8)
      poly(g,alt?(n?'#f843c7':gold):white,u,a.y-a.s*.66,v,b.y-b.s*.66,v,b.y-b.s*.8,u,a.y-a.s*.8)
      if(z%4===0&&i<65){
        const mark=n?'#78ecff':'#ffe190'
        rect(g,mark,u-a.s*.046,a.y-a.s*.57,.09*a.s,a.s*.31)
        if(i<29)halo(g,u,a.y-a.s*.4,.44*a.s,.48*a.s,mark+'69')
      }
    }
  }
}
function prop(g,t,z,dir){
  const bend=here(t,z).bend
  const side=Math.floor(z/24)
  if(Math.abs(bend)>.009&&dir*bend<0){
    box(g,ink,-1.65,-2.8,3.3,2.2,.14)
    for(let i=-1;i<=1;i++){
      const x=i*.89
      poly(g,gold,x+.35,-2.55,x-.35,-2.55,x-.85,-1.68,x-.35,-.85,x+.35,-.85,x-.15,-1.68)
    }
  }else if((side+dir)%4===0){
    box(g,ink,-.12,-4,.24,4,.02)
    box(g,t.night?'#60ecf9':'#fcbd29',-2.7,-4,5.4,2,.14)
    box(g,ink,-2.59,-3.89,5.18,1.78,.1)
    label(g,['ENCORE','ON AIR','LIVE!','ON TOUR'][Math.floor(side/3)%4],0,-3,1.18,t.night?'#f965d0':gold)
    for(const edge of [-3.91,-2.09])for(let i=0;i<13;i++){
      disc(g,'#ffffda',-2.4+i*.4,edge,.044)
    }
  }else if(t.night){
    rect(g,'#130f2c',-.25,-7,.5,7)
    rect(g,'#523b89',-.14,-7,.1,7)
    poly(g,ink,-.24,-7,-2.3,-7,-2.9,-6.6,-.24,-6.6)
    box(g,'#7cf9ff',-2.87,-6.65,1.8,.21,.1)
    rect(g,'#e242b9',-.22,-5,.18,3.7)
    poly(g,'#6ceaff13',-2.83,-6.56,-1.1,-6.56,.6,-.4,-5,-.4)
  }else{
    poly(g,'#512345',-.39,0,.34,0,.07,-4.8,-.34,-7,-.56,-7,-.35,-4.7)
    g.translate(-.45,-6.7)
    for(let j=0;j<9;j++){
      g.save();g.rotate((j-4)*.55)
      poly(g,j%2?'#281945':'#40204d',0,0,.7,-1.68,2.8,-2.36,1.29,-1.39,1.75,-1.37,.94,-.84,1.15,-.74)
      g.restore()
    }
  }
}
function arch(g,t){
  const n=t.night,edge=n?'#28eeff':'#ffb028',beam=n?'#ff3dbb':'#ff514f'
  for(const side of [-1,1]){
    g.save();g.scale(side,1)
    poly(g,ink,7.48,0,7.48,-4.95,5.12,-7.31,-.05,-7.31,-.05,-8.09,5.55,-8.09,8.28,-5.36,8.28,0)
    poly(g,edge,7.58,0,7.58,-5,5.19,-7.4,-.05,-7.4,-.05,-7.55,5.25,-7.55,7.73,-5.07,7.73,0)
    poly(g,beam,8,0,8,-5.18,5.4,-7.78,-.05,-7.78,-.05,-7.95,5.48,-7.95,8.15,-5.26,8.15,0)
    for(let i=0;i<4;i++){
      const x=5.65+.45*i,y=-7.13+.45*i
      poly(g,white,x,y,x+.23,y+.23,x+.53,y-.07,x+.3,y-.3)
    }
    rect(g,'#1c122e',3.16,-7.52,1.55,.43)
    rect(g,white,3.21,-7.2,1.41,.16)
    halo(g,3.92,-7.1,3,1.1,edge+'b9')
    poly(g,edge+'19',3.2,-7,4.6,-7,8,0,-.5,0)
    g.restore()
  }
}
function gate(g,t){
  for(const i of [-1,1]){
    rect(g,ink,i*7.75-.21,-7.7,.42,7.7)
    rect(g,gold,i*7.75-.1,-7.5,.2,7.35)
  }
  box(g,ink,-8.6,-8.8,17.2,3,.3)
  rect(g,gold,-8.25,-6.12,16.5,.13)
  label(g,'PUNCHLINE CIRCUIT',0,-7.3,1.85,white)
  for(const i of [-1,1])for(let y=0;y<4;y++)for(let x=0;x<3;x++)
    if((x+y)%2)rect(g,gold,i*6.82+x*.54-.81,-8.55+y*.54,.54,.54)
}
function ticket(g,tick){
  disc(g,'#0f0d2666',0,0,.78,.16)
  g.translate(0,-1.12+Math.sin(tick*.08)*.12)
  g.rotate(-.16+.12*Math.cos(tick*.08))
  halo(g,0,0,1.68,1.3,'#ffb9427c')
  g.scale(1,.95)
  box(g,ink,-.94,-.69,1.88,1.38,.16)
  box(g,'#f7529e',-.86,-.61,1.72,1.22,.12)
  box(g,grad(g,-.64,1.09,'#fff2a3',gold,'#ff9437'),-.83,-.64,1.59,1.09,.12)
  rect(g,'#ffffdeaa',-.67,-.58,1.27,.048)
  for(const dir of [-1,1])disc(g,ink,dir*.86,-.075,.18)
  poly(g,ink,.17,-.59,-.37,.05,-.06,.05,-.18,.42,.36,-.21,.06,-.21)
}
function pad(g){
  poly(g,ink,-1.8,0,1.8,0,1.27,-1.18,-1.27,-1.18)
  for(let i=0;i<3;i++){
    const y=-.02-i*.37,w=1.58-i*.17
    poly(g,i===1?'#fffbbb':gold,-w,y,0,y-.18,w,y,w-.05,y-.19,0,y-.37,-w+.05,y-.19)
  }
}

// The wheel and both wrists share a steering axis. Shoulders stay fixed
// to the seat while elbows follow the grips and the head leans into turns.
function driver(g,p,f,head,shine,color){
  const sleeve=f.detail==='varsity'?'#fbeccc':f.shirt
  const bare=f.top==='tank'||f.top==='singlet'
  const tilt=p.turn*.26
  const jacket=grad(g,-152,61,shine,sleeve,sleeve,'#181228')
  const skin=grad(g,-143,46,shine,f.skin,f.shadow)
  const shoulder=33*Math.sqrt(f.build)
  // High seat bolsters and reflective piping.
  box(g,ink,-64,-148,128,62,26)
  box(g,color,-60,-144,120,56,23)
  box(g,'#261c38',-57,-141,114,54,22)
  box(g,ink,-48,-152,96,62,21)
  box(g,grad(g,-149,65,f.accent,f.shirt,f.shirt,'#130d24'),-45,-149,90,60,20)
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    poly(g,ink,14,-149,30,-147,22,-97,8,-97)
    poly(g,f.accent,18,-146,26,-144,19,-99,12,-99)
    rect(g,ink,13,-118,11,7);rect(g,shine,15,-116,7,2)
    poly(g,ink,64,-89,89,-83,108,-73,109,-55,66,-53)
    poly(g,color,69,-84,87,-80,104,-70,105,-60,68,-59)
    poly(g,shine,74,-81,87,-77,99,-70,88,-73)
    const hx=57*Math.cos(tilt),hy=-122+d*57*Math.sin(tilt)
    const ex=shoulder+14,ey=-102+d*p.turn*5
    g.lineCap='round';g.lineJoin='round'
    for(const [w,tint] of [[29,ink],[23,bare?skin:jacket]]){
      g.strokeStyle=tint;g.lineWidth=w
      g.beginPath();g.moveTo(shoulder,-134);g.quadraticCurveTo(shoulder+11,-130,ex,ey)
      g.lineTo(hx,hy);g.stroke()
    }
    poly(g,'#ffffff70',shoulder-3,-144,shoulder+7,-142,shoulder+15,-128,shoulder+5,-135)
    poly(g,'#0e0a2c66',shoulder-6,-131,ex-6,ey-5,ex+10,ey,ex-9,ey+7)
    g.restore()
  }
  g.save();g.translate(p.turn*10,-174)
  g.rotate(p.turn*.13)
  disc(g,'#160f2277',0,39,34,12)
  head(g,p.character,0,0,107,p.turn<-.12?-1:1)
  g.restore()
  g.save();g.translate(0,-122);g.rotate(tilt)
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    g.beginPath();g.moveTo(36,25);g.quadraticCurveTo(70,-2,51,-21)
    g.strokeStyle=ink;g.lineWidth=13;g.stroke()
    g.strokeStyle='#66637b';g.lineWidth=6;g.stroke()
    rect(g,shine,48,-21,7,3)
    const glove=f.detail==='gloves'
    box(g,ink,43,-12,28,24,9)
    box(g,glove?'#393546':f.shadow,46,-10,22,19,7)
    for(let i=0;i<4;i++){
      const y=-9+Math.abs(i-1.5)*1.3,x=46.5+i*5.3
      box(g,glove?'#484257':f.skin,x,y,4.9,12,2.4)
      box(g,glove?'#ada6bc':'#fff3cfaa',x+.5,y+1,3,3,1.5)
    }
    disc(g,ink,48,3,6,7)
    disc(g,glove?'#3e354b':f.skin,48,3,4.2,5.2)
    g.restore()
  }
  g.restore()
}

function kart({ctx:g,head},p,tick,me,night){
  const color=colors[p.index]
  const f=costume(p.character)
  const speed=Math.min(1,p.speed/50)
  const shine=night?'#88eaff':'#fff2c4'
  const body=grad(g,-114,103,shine,color,color,'#351945')
  const rubber=grad(g,-63,65,'#807894','#392c4f','#18142a','#0d0b1a')
  halo(g,0,-7,164,37,'#080312ee')
  halo(g,0,2,144,39,p.boost?'#43e9ffff':color+'b0')
  disc(g,'#0d082981',0,0,116,19)
  // The tail steps out in a drift, so the tyres keep moving sideways even
  // while the driver countersteers. Draw the fading lines in track space.
  const yaw=reduce?.matches?0:p.yaw
  if((Math.abs(yaw)>.15||p.braking)&&p.speed>18){
    const length=me?112:71
    const marks=grad(g,0,length,'#100b22aa','#100b2200')
    for(const d of [-1,1]){
      const x=d*86,k=d*22-yaw*99
      poly(g,marks,x-14,0,x+14,0,x+19+k,length,x-19+k,length)
    }
  }
  if(p.drift||p.boost||p.draft){
    for(const d of [-1,1]){
      const x=d*86
      halo(g,x,1,45,26,p.boost?'#18cfffac':p.drift>=46?'#ff4dacee':p.draft?'#85f9ffbb':'#ffdf58b7')
      for(let i=0;i<5;i++){
        const u=((tick+i*7)%32)/32
        if(p.draft&&!p.drift)poly(g,'#76f5ffad',x,-13,x+4,-13,x+u*d*55,u*64)
        else disc(g,p.boost?'#80ecff26':'#e3cce032',x+u*(d*19-p.turn*70),u*33,4+u*17,6+u*9)
      }
    }
  }
  if(p.shield){
    disc(g,'#83ebff44',0,-80,124)
    g.strokeStyle='#9efaff';g.lineWidth=4;g.stroke()
  }
  if(p.crash&&!reduce?.matches)g.rotate(Math.sin(p.crash*.4)*.32)
  g.translate(0,reduce?.matches?0:Math.sin(tick*.39)*1.3)
  g.transform(1,yaw*.055,-p.turn*.11-yaw*.13,1,0,0)
  for(const d of [-1,1]){
    const x=d*86
    box(g,ink,x-23,-63,46,66,10)
    box(g,rubber,x-19,-59,38,56,8)
    rect(g,'#817b97',x+d*16,-47,2,34)
    for(let j=0;j<6;j++){
      const y=-57+(j*8+p.z*6.6)%47
      poly(g,'#171426',x-18,y,x,y+4,x+18,y,x+18,y+4,x,y+8,x-18,y+4)
    }
    if(p.drift)for(let i=0;i<7;i++){
      const k=(tick+i*23)%18
      poly(g,p.drift>=46?'#ff51af':p.drift>=22?'#fff19e':'#47efff',x+d*k*2,k*2,x+d*k*2+4,k*2,x+d*k*3,k*3.3)
    }
  }
  box(g,ink,-70,-89,140,80,18)
  box(g,body,-66,-86,132,70,16)
  box(g,ink,-58,-119,116,67,32)
  box(g,body,-54,-115,108,64,29)
  box(g,ink,-32,-134,64,54,15)
  box(g,'#352d44',-28,-130,56,45,11)
  driver(g,p,f,head,shine,color)
  for(const d of [-1,1]){
    poly(g,ink,d*30,-84,d*56,-84,d*65,-47,d*45,-47)
    rect(g,'#dbd9da',d*53-3,-82,6,27)
    box(g,ink,d*56-20,-60,40,28,6)
    box(g,grad(g,-56,18,'#fff4c6','#ff3445','#871541'),d*56-17,-56,34,18,5)
    for(let i=-1;i<=1;i++)rect(g,'#ffd3a6',d*56+i*9-3,-53,6,6)
    halo(g,d*56,-47,58,26,p.braking?'#ff4235fd':p.crash?'#fff4bacd':'#ff244b82')
    if(p.braking)rect(g,'#fffdd9',d*56-12,-54,24,6)
    halo(g,d*56,5,32,21+speed*18,'#ff305052')
  }
  box(g,ink,-101,-99,202,26,6)
  box(g,grad(g,-95,15,shine,color,color,'#611e53'),-97,-95,194,15,3)
  const glint=reduce?.matches?0:Math.sin(p.z*.14)*81
  poly(g,'#ffffff69',glint-15,-95,glint+9,-95,glint,-80,glint-20,-80)
  rect(g,'#ffffffab',-95,-95,190,4)
  for(const d of [-1,1])for(let i=0;i<3;i++)
    poly(g,ink,d*(62+i*9),-95,d*(67+i*9),-95,d*(60+i*9),-80,d*(55+i*9),-80)
  box(g,ink,-36,-64,72,45,8)
  box(g,gold,-29,-58,58,32,5)
  label(g,'P'+(p.index+1),0,-41,23,ink)
  box(g,ink,-76,-24,152,18,7)
  rect(g,'#535571',-69,-20,138,4)
  for(const d of [-1,1]){
    const x=49*d
    disc(g,grad(g,-36,28,'#fffdf2','#4b475e','#d5d2d9'),x,-22,14)
    disc(g,ink,x,-22,10)
    if(p.boost){
      const h=50+(tick*9%36)
      halo(g,x,2,56,95,'#26ddffe9')
      poly(g,'#18cfff',x-12,-22,x+12,-22,x+d*19,h)
      poly(g,'#d7ffff',x-7,-22,x+7,-22,x+d*13,h*.7)
    }
  }
  if(!me){
    poly(g,ink,-34,-267,41,-267,33,-234,8,-234,0,-225,-8,-234,-41,-234)
    label(g,'P'+(p.index+1),0,-250,29,color)
  }
}
function hud({ctx:g,bust,head},s,p){
  const t=s.track,accent=colors[p.index],cyan='#49e9ff',pink='#ff5fae'
  const raceTime=(ticks)=>{
    const cs=Math.round(ticks*100/60)
    return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')
  }
  const panel=(x,y,w,h,edge)=>{
    poly(g,'#0c0924ed',x+12,y,x+w,y,x+w-12,y+h,x,y+h)
    poly(g,edge,x+12,y,x+17,y,x+5,y+h,x,y+h)
  }
  const pos=s.players.length===1?'TT':p.place+['','ST','ND','RD','TH'][p.place]
  panel(17,20,288,86,gold)
  poly(g,'#402e41',149,29,152,29,141,97,138,97)
  label(g,pos,86,65,55,gold)
  label(g,'LAP  '+p.lap+' / '+laps,163,47,26,white,'left')
  label(g,raceTime(p.finished||s.tick),163,81,24,'#b9b4da','left')
  panel(992,20,268,183,t.night?cyan:gold)
  label(g,t.name.toUpperCase(),1127,47,25,white)
  g.save();g.translate(1127,132)
  g.lineJoin='round';g.lineCap='round'
  g.beginPath()
  for(let i=0;i<t.size;i+=4)g.lineTo(t.path[i].mx,t.path[i].my)
  g.closePath();g.strokeStyle='#060818';g.lineWidth=13;g.stroke()
  g.strokeStyle='#746c96';g.lineWidth=7;g.stroke()
  g.beginPath()
  for(let i=0;i<(p.finished?t.size:Math.max(0,p.z)%t.size);i+=4)g.lineTo(t.path[i].mx,t.path[i].my)
  g.strokeStyle=accent;g.lineWidth=6;g.stroke()
  const start=t.path[0]
  rect(g,white,start.mx-3,start.my-7,6,14)
  for(const m of t.marks)if(m.type==='pad'){
    const pt=here(t,m.z)
    disc(g,ink,pt.mx,pt.my,5)
    disc(g,gold,pt.mx,pt.my,3.5)
  }
  for(const q of [...s.players].sort((a,b)=>b.place-a.place)){
    const pt=here(t,q.z)
    disc(g,q===p?white:ink,pt.mx,pt.my,q===p?11:8)
    disc(g,colors[q.index],pt.mx,pt.my,q===p?8:6)
  }
  g.restore()
  panel(17,114,276,72,accent)
  g.save()
  poly(g,grad(g,114,72,accent,'#221738'),34,114,118,114,106,186,22,186)
  g.clip()
  if(!bust?.(g,p.character,69,213,97))head(g,p.character,69,150,65)
  g.restore()
  label(g,'P'+(p.index+1),128,136,20,accent,'left')
  label(g,p.item?actionLabel('B')+'   USE ITEM':p.shield?'PROTECTED':'ITEM',165,136,17,'#c4c2dc','left')
  label(g,p.item?p.item.toUpperCase():p.shield?'VIP SHIELD':'GET TICKETS',125,165,25,p.item?gold:p.shield?cyan:white,'left')
  if(p.shield)rect(g,cyan,23,184,p.shield/380*257,3)
  const perfect=p.drift>=46,charged=p.drift>=22
  const mode=p.crash?'SPIN OUT':p.braking?'BRAKE':p.drift?(perfect?'SUPER DRIFT':charged?'DRIFT READY':'DRIFT'):p.boost?'TURBO':p.draft?'DRAFT':'SPEED'
  const tone=p.crash||p.braking?'#ff615c':perfect?pink:p.drift?gold:p.draft||p.boost?cyan:white
  const amount=p.drift?p.drift/46:p.boost?p.boost/65:p.draft?p.draft/42:p.speed/52
  panel(471,634,338,69,tone)
  label(g,String(Math.round(p.speed*3.6)),560,669,42,white,'right')
  label(g,'KM/H',570,680,17,'#cfcfe8','left')
  label(g,mode,627,655,20,tone,'left')
  for(let i=0;i<12;i++){
    const x=623+i*13
    poly(g,i>=amount*12?'#47415d':p.drift&&i>=6?pink:tone,x,685,x+9,685,x+13,672,x+4,672)
  }
  if(p.finished){
    panel(418,47,444,121,gold)
    label(g,'FINISH   '+raceTime(p.finished),640,88,46,gold)
    label(g,'BEST LAP   '+raceTime(p.best),640,139,27)
    return
  }
  if(p.splitTTL){
    panel(17,194,276,49,cyan)
    label(g,(p.best===p.split?'BEST  ':'LAP  ')+raceTime(p.split),151,218,26,cyan)
  }
  const call=charged?(perfect?'RELEASE FOR SUPER!':'RELEASE FOR BOOST')
    :p.ttl?p.notice:s.until<180*60?Math.ceil((s.until-s.tick)/60)+' s LEFT':''
  if(call){
    const pop=reduce?.matches||charged?0:Math.max(0,p.ttl-43)*.012
    g.save();g.translate(640,82);g.scale(1+pop,1+pop)
    label(g,call,0,0,43,perfect?pink:gold,'center',10)
    g.restore()
  }
}
export function draw(kit,s){
  const {ctx:g}=kit,t=s.track,p=s.players[kit.me??0]
  // Widen the shot as actual speed climbs, without a discontinuity on pickup.
  const rush=reduce?.matches?0:Math.max(0,Math.min(1,(p.speed-38)/14))
  const back=8.7+rush*.65
  const camera=p.z-back
  const rows=[],objects=[]
  const horizon=253+Math.sin(camera/t.size*tau*3)*11
  const base=here(t,camera)
  g.save()
  if(!reduce?.matches){
    const lean=(p.turn*.012+p.yaw*.019)*Math.min(1,p.speed/32)
    const zoom=1+Math.abs(lean)*1.96+(p.crash?.026:0)
    g.translate(640,360);g.rotate(lean);g.scale(zoom,zoom);g.translate(-640,-360)
  }
  const delta=here(t,camera+1).yaw-base.yaw
  sky(g,t,base.yaw+(delta-tau*Math.round(delta/tau))*(camera-Math.floor(camera)),horizon)
  let lateral=0,slope=0
  for(let z=Math.floor(camera);z<=camera+170;z++){
    const dist=z-camera
    const i=(z%t.size+t.size)%t.size
    const curve=t.path[i].bend
    if(dist>4){
      const scale=775/dist
      const row={x:640+(lateral-p.x*.72)*scale,s:scale,y:horizon+3.98*scale,i}
      rows.push(row)
      if(i%24===0){
        if(!i)objects.push({z,fn:()=>gate(g,t),x:0})
        else for(const dir of [-1,1])objects.push({z,x:dir*9.8,dir,fn:()=>prop(g,t,i,dir)})
      }
      if(i%384>=180&&i%384<=252&&i%18===0)objects.push({z,x:0,fn:()=>arch(g,t)})
    }
    slope+=curve*(dist<0?1+dist:1)
    lateral+=slope
  }
  road(g,t,rows)
  halo(g,640,horizon,828,107,t.night?'#db54fa57':'#ffcb7785')
  rect(g,grad(g,460,260,'#16102500','#0e05294e'),0,460,1280,260)
  if(!reduce?.matches&&(p.boost||p.draft||p.speed>34)){
    for(let i=0;i<28;i++){
      const d=i%2?1:-1,k=(s.tick*17+i*131)%360
      const x=640+d*(385+k),y=290+(i*79%610-190)*(385+k)/690
      poly(g,p.boost?'#fcf1cd77':p.draft?'#78e7ff84':'#fcf1cd1f',x,y,x+95*d,y+(y-290)*.18,x+95*d,y+(y-290)*.18+4)
    }
  }
  for(const m of [...t.marks,...s.spills]){
    const z=camera+4+((m.z-camera-4)%t.size+t.size)%t.size
    if(z>camera+168)continue
    if(m.type==='ticket'){
      for(const x of lanes)objects.push({z,x,fn:()=>ticket(g,s.tick)})
    }else if(m.type==='pad')objects.push({z,x:m.x,fn:()=>pad(g)})
    else objects.push({z,x:m.x,fn:()=>{
      disc(g,ink,0,0,1.68,.42)
      disc(g,'#d33164',0,-.04,1.54,.32)
      disc(g,'#ffadab',-.56,-.17,.48,.06)
      box(g,ink,-.29,-.72,.58,.73,.07)
      rect(g,'#ff446a',-.24,-.62,.48,.53)
      rect(g,white,-.24,-.43,.48,.12)
    }})
  }
  for(const q of s.players){
    const z=q.z
    if(z<camera+4||z>camera+165)continue
    objects.push({z,x:q.x,fn:()=>{
      if(q!==p&&z<p.z)g.globalAlpha=Math.max(0,1-(p.z-z)*.35)
      g.scale(.01,.01);kart(kit,q,s.tick,q===p,t.night)
    }})
  }
  objects.sort((u,v)=>v.z-u.z)
  for(const o of objects){
    const index=Math.floor(o.z)-Math.floor(camera)-5
    const a=rows[index],b=rows[index+1]
    if(!a||!b)continue
    const f=o.z-Math.floor(o.z)
    // Project exact sub-metre depth. Interpolating the two screen-space
    // endpoints directly makes the chase kart bounce once per metre.
    const scale=775/(o.z-camera)
    const x=640+((a.x-640)/a.s*(1-f)+(b.x-640)/b.s*f+o.x)*scale
    if(x<-scale*10||x>1280+scale*10)continue
    g.save();g.translate(x,horizon+3.98*scale);g.scale(scale,scale)
    if(o.dir===-1&&Math.abs(here(t,o.z).bend)>.009)g.scale(-1,1)
    o.fn()
    g.restore()
  }
  g.restore()
  if(p.boost||p.crash){
    const tint=p.crash?'#ff365e':'#1decff'
    const rim=g.createLinearGradient(0,0,1280,0)
    for(const [at,a] of [[0,'84'],[.14,'00'],[.86,'00'],[1,'84']])rim.addColorStop(at,tint+a)
    rect(g,rim,0,0,1280,720)
  }
  hud(kit,s,p)
}
