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
function sky(g,t,yaw){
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
  for(let j=0;j<2;j++){
    const shift=yaw/tau*(j?3200:1600)
    for(let i=0;i<40;i++){
      const u=((i*40-shift)%1600+1600)%1600-80
      const h=36+((i*53+23*j)%89)*(n?1.45:.77)-j*21
      const color=n?(j?'#1c174a':'#6753be'):(j?'#65285d':'#c35575')
      rect(g,color,u,255-h,41,h+13)
      poly(g,'#16103e59',u,255-h,u+8,251-h,u+8,259,u,259)
      rect(g,n?'#b454d8':'#ffac73',u+10,255-h,31,1.5)
      if(i%4===2){rect(g,color,u+9,247-h,20,9);rect(g,color,u+19,228-h,2,21)}
      if(j)for(let k=0;k<h-10;k+=13){
        rect(g,n?'#7495ea':'#e67770',u+6,262-h+k,8,4)
        rect(g,n?'#ef64bf':'#fea75e',u+21,262-h+k,13,4)
      }
    }
  }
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
  for(let i=rows.length-2;i>=0;i--){
    const a=rows[i],b=rows[i+1],z=a.i
    const alt=z%8<4
    const ground=n?(alt?'#1c1841':'#21194d'):(alt?'#d77855':'#e28354')
    const left=Math.min(a.x-a.s*7.2,b.x-b.s*7.2)
    const right=Math.max(a.x+a.s*7.2,b.x+b.s*7.2)
    rect(g,ground,0,b.y-1,left,a.y-b.y+2)
    rect(g,ground,right,b.y-1,1280-right,a.y-b.y+2)
    strip(g,a,b,-7.48,7.48,alt?white:n?'#f425aa':'#fa2940')
    strip(g,a,b,-7,7,n?(alt?'#34315b':'#39345f'):(alt?'#564969':'#5f506e'))
    strip(g,a,b,-6.65,6.65,n?(alt?'#262346':'#29264b'):(alt?'#413956':'#453d5e'))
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
    label(g,['ENCORE','ON AIR','LIVE!','ON TOUR'][side%4],0,-3,1.18,t.night?'#f965d0':gold)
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
  if(p.drift||p.boost){
    for(const d of [-1,1]){
      const x=d*86
      halo(g,x,1,45,26,p.boost?'#18cfffac':'#ffdf58b7')
      for(let i=0;i<5;i++){
        const u=((tick+i*7)%32)/32
        disc(g,p.boost?'#80ecff26':'#e3cce032',x+u*(d*19-p.turn*70),u*33,4+u*17,6+u*9)
      }
    }
  }
  if(p.shield){
    disc(g,'#83ebff44',0,-80,124)
    g.strokeStyle='#9efaff';g.lineWidth=4;g.stroke()
  }
  if(p.crash)g.rotate(Math.sin(p.crash*.4)*.32)
  g.translate(0,Math.sin(tick*.39)*1.3)
  g.transform(1,0,-p.turn*.12,1,0,0)
  for(const d of [-1,1]){
    const x=d*86
    box(g,ink,x-23,-63,46,66,10)
    box(g,rubber,x-19,-59,38,56,8)
    rect(g,'#817b97',x+d*16,-47,2,34)
    for(let j=0;j<6;j++){
      const y=-57+(j*8+tick*p.speed*.11)%47
      poly(g,'#171426',x-18,y,x,y+4,x+18,y,x+18,y+4,x,y+8,x-18,y+4)
    }
    if(p.drift)for(let i=0;i<7;i++){
      const k=(tick+i*23)%18
      poly(g,p.drift>=22?'#fff19e':'#47efff',x+d*k*2,k*2,x+d*k*2+4,k*2,x+d*k*3,k*3.3)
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
    halo(g,d*56,-47,58,26,p.crash?'#fff4bacd':'#ff244b82')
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
  if(!me)label(g,'P'+(p.index+1),0,-237,36,color,'center',8)
}
function hud({ctx:g,bust,head},s,p){
  const t=s.track
  box(g,'#100d24e8',26,22,278,86,14)
  label(g,s.players.length===1?'TT':p.place+['','ST','ND','RD','TH'][p.place],43,68,55,gold,'left')
  label(g,'LAP '+p.lap+' / '+laps,162,50,27,white,'left')
  label(g,(s.tick/60).toFixed(2)+' s',162,83,24,'#b9b4da','left')
  box(g,'#100d24d9',1014,22,240,186,14)
  label(g,t.name.toUpperCase(),1134,48,23,white)
  g.save();g.translate(1134,131)
  g.beginPath()
  for(let i=0;i<t.size;i+=5)g.lineTo(t.path[i].mx,t.path[i].my)
  g.closePath();g.strokeStyle='#9185bb';g.lineWidth=6;g.stroke()
  const start=t.path[0]
  rect(g,white,start.mx-3,start.my-7,6,14)
  for(const q of [...s.players].sort((a,b)=>b.place-a.place)){
    const pt=here(t,q.z)
    disc(g,q===p?white:ink,pt.mx,pt.my,q===p?11:8)
    disc(g,colors[q.index],pt.mx,pt.my,q===p?8:6)
  }
  g.restore()
  const accent=colors[p.index]
  box(g,'#100d24ed',26,116,278,74,12)
  g.save()
  g.beginPath();g.roundRect(26,116,78,74,11);g.clip()
  rect(g,grad(g,116,74,accent,'#221738'),26,116,78,74)
  if(!bust?.(g,p.character,65,214,97))head(g,p.character,65,154,65)
  g.restore()
  label(g,'P'+(p.index+1),116,154,29,accent,'left')
  label(g,p.item?p.item.toUpperCase():'GET TICKETS',160,154,23,p.item?gold:'#d7cdeb','left')
  if(p.item)rect(g,gold,161,175,122,3)
  box(g,'#100d24eb',502,641,276,61,14)
  label(g,Math.round(p.speed*3.6)+' KM/H',517,673,28,white,'left')
  for(let i=0;i<8;i++){
    const amount=p.boost?8:p.drift/22*8
    rect(g,i>=amount?'#464361':p.boost?'#3bdfff':gold,645+i*15,660,11,22)
  }
  if(p.finished)label(g,'FINISH!  '+(p.finished/60).toFixed(2)+' s',640,166,57,gold,'center',11)
  else if(p.ttl||p.drift>=22)label(g,p.drift>=22?'RELEASE!':p.notice,640,93,44,gold,'center',9)
  else if(s.until<180*60)label(g,Math.ceil((s.until-s.tick)/60)+' s LEFT',640,93,39,gold,'center',8)
}
export function draw(kit,s){
  const {ctx:g}=kit,t=s.track,p=s.players[kit.me??0]
  const back=8.7+(p.boost?Math.min(1,p.boost/12)*.55:0)
  const camera=p.z-back
  const rows=[],objects=[]
  const horizon=253+Math.sin(camera/t.size*tau*3)*11
  const base=here(t,camera)
  g.save()
  if(!reduce?.matches){
    const lean=p.turn*Math.min(1,p.speed/32)*(p.drift?.027:.012)
    const zoom=1+Math.abs(lean)*1.96+(p.crash?.026:0)
    g.translate(640,360);g.rotate(lean);g.scale(zoom,zoom);g.translate(-640,-360)
  }
  const delta=here(t,camera+1).yaw-base.yaw
  sky(g,t,base.yaw+(delta-tau*Math.round(delta/tau))*(camera-Math.floor(camera)))
  rect(g,t.night?'#1c1841':'#d77855',0,horizon+16,1280,540)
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
    }
    slope+=curve*(dist<0?1+dist:1)
    lateral+=slope
  }
  road(g,t,rows)
  halo(g,640,horizon,828,107,t.night?'#db54fa57':'#ffcb7785')
  rect(g,grad(g,460,260,'#16102500','#0e05294e'),0,460,1280,260)
  if(p.boost){
    for(let i=0;i<28;i++){
      const d=i%2?1:-1,k=(s.tick*17+i*131)%360
      const x=640+d*(385+k),y=290+(i*79%610-190)*(385+k)/690
      poly(g,'#fcf1cd77',x,y,x+95*d,y+(y-290)*.18,x+95*d,y+(y-290)*.18+4)
    }
  }
  for(const m of [...t.marks,...s.spills]){
    const z=camera+4+((m.z-camera-4)%t.size+t.size)%t.size
    if(z>camera+168)continue
    if(m.type==='ticket'){
      for(const x of lanes)objects.push({z,x,fn:()=>ticket(g,s.tick)})
    }else if(m.type==='pad')objects.push({z:z+6,x:m.x,fn:()=>pad(g)})
    else objects.push({z,x:m.x,fn:()=>disc(g,'#d33164',0,0,1.6,.29)})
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
    const scale=a.s+(b.s-a.s)*f
    const x=a.x+(b.x-a.x)*f+o.x*scale
    if(x<-scale*10||x>1280+scale*10)continue
    g.save();g.translate(x,a.y+(b.y-a.y)*f);g.scale(scale,scale)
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
