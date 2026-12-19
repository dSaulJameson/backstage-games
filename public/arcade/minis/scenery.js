import {art} from '../../art.js'

const paintings=new Map()
const backgrounds={bike:'summit',beans:'summit',shootout:'summit',fishing:'aurora',snowman:'aurora',snowball:'aurora'}
export function loadLandscape(id){
  const key=backgrounds[id]
  if(!key||!globalThis.document?.querySelector('meta[name="winter-art"]'))return
  if(!paintings.has(key)){
    const image=new Image()
    image.src=art('/stages/'+key+'.webp')
    paintings.set(key,{image,ready:image.decode().catch(()=>{})})
  }
  return paintings.get(key).ready
}

// Original backplates, painted once per live view. The same game canvas can
// change games during a tour, so keep only its most recent landscape.
const plates=new WeakMap()
const horizons={bike:400,fishing:220,shootout:266,papers:330,beans:380}
const tau=2*Math.PI
function rect(c,x,y,w,h,fill){
  c.fillStyle=fill;c.fillRect(x,y,w,h)
}
function gradient(c,y,h,...colors){
  const g=c.createLinearGradient(0,y,0,y+h)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}
function poly(c,fill,...xy){
  c.beginPath();c.moveTo(xy[0],xy[1])
  for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
  c.closePath();c.fillStyle=fill;c.fill()
}
function glow(c,x,y,r,color){
  const halo=c.createRadialGradient(x,y,0,x,y,r)
  halo.addColorStop(0,color+'cc');halo.addColorStop(1,color+'00')
  rect(c,x-r,y-r,r*2,r*2,halo)
}
function disc(c,x,y,r,fill){
  c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
}
function line(c,x,y,x1,y1,color,width=2){
  c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function pine(c,x,y,h,far=false){
  const base=far?'#354679':'#16305a'
  rect(c,x-h*.04,y-h*.24,h*.08,h*.24,base)
  for(let i=0;i<4;i++){
    const top=y-h*(.53+i*.155),r=h*(.31-i*.05),b=top+h*(.41-.035*i)
    poly(c,base,x,top,x+r,b,x+.2*r,b-h*.036,x-r,b)
    poly(c,far?'#687fb4':'#396299',x,top,x+r,b,x+r*.19,b-.085*h,x-r*.15,b-.1*h)
    poly(c,far?'#a5c7ec':'#d4f5ff',x,top,x+.73*r,b-h*.084,x+.04*r,b-h*.149,x-.76*r,b-h*.07)
  }
}
function windows(c,x,y,w,h,rng){
  for(let i=x+5;i<x+w-6;i+=10){
    for(let j=y+5;j<y+h-7;j+=13){
      const lit=rng()
      if(lit>.35)rect(c,i,j,5,7,lit>.82?'#ffcc83':'#7981bd')
    }
  }
}
function ice(c,y,rng){
  rect(c,0,y,1280,720-y,gradient(c,y,720-y,'#8baada','#e4fbff','#b1d6f4','#829ad2'))
  for(let i=0;i<600;i++){
    const x=rng()*1280,py=y+rng()*(720-y),r=rng()*110
    poly(c,i%2?'#ffffff27':'#568ec814',x,py,x+r,py+1,x+r*.8,py+1+rng()*4)
  }
  for(const x of [5,258,834,1242]){
    let ax=x,ay=720
    for(let i=0;i<8;i++){
      const bx=ax+rng()*100-39,by=ay-10-rng()*39
      line(c,ax,ay,bx,by,'#4562a739',2)
      line(c,ax,ay-2,bx,by-2,'#ffffffb0',1)
      if(i%2===1)line(c,ax,ay,ax-45*rng(),ay-27,'#4562a734',1)
      ax=bx;ay=by
    }
  }
}
function stadium(c,y,rng){
  for(const side of [0,1]){
    c.save();c.translate(side*1280,y);c.scale(side?-1:1,1)
    poly(c,'#22355f',0,-160,650,-47,650,0,0,0)
    for(let i=0;i<6;i++){
      for(let x=0;x<640;x+=7){
        const py=-(148-i*22)*(1-x*.0011)
        disc(c,x,py,2+rng()*2,['#f3c586','#d25171','#516fd7','#202341'][i%2+Math.floor(rng()*3)])
      }
    }
    line(c,0,-160,650,-47,'#68effc',4)
    rect(c,0,-26,640,26,'#081d43')
    for(let i=0;i<10;i++)poly(c,'#36d9fe',i*60,-24,i*60+15,-24,i*60+7,-7,i*60-8,-7)
    c.save();c.translate(216,-y+88);c.rotate(.18)
    rect(c,-59,-30,118,60,'#142446')
    for(let r=0;r<3;r++)for(let j=0;j<7;j++)disc(c,j*16-48,r*16-16,5,'#fffdf3')
    c.restore()
    glow(c,216,-y+88,117,'#bdedff')
    poly(c,'#ffffff21',158,-y+67,266,-y+99,640,0,49,0)
    c.restore()
  }
}
function landscape(c,id,rng){
  const y=horizons[id],polar=id==='fishing',city=id==='papers'
  const sky=polar?['#0d1443','#14618b','#f2acd9']:city?['#3f255f','#d15984','#ffcf78']:
    id==='bike'?['#26378d','#3f99d4','#ffefd4']:['#0c193f','#5241aa','#fe977e']
  rect(c,0,0,1280,y,gradient(c,0,y,...sky))
  for(let i=0;i<135;i++)disc(c,rng()*1280,rng()*y,rng()*1.6,'#fff9f5af')
  if(polar){
    for(let i=0;i<705;i++){
      const x=2*i,py=74+Math.sin(x*.007)*40+Math.sin(x*.011)*25
      rect(c,x,py-100,2,100,gradient(c,py-100,100,'#57ffd400','#54ffbf53','#99ffecc9'))
    }
  }
  const px=city?893:polar?780:1030
  glow(c,px,y*.52,150,polar?'#a4f7ff':'#ffb77f')
  disc(c,px,y*.52,polar?33:61,polar?'#dbf8ff':'#ffebad')
  for(let i=0;i<55;i++)rect(c,rng()*1280,y*(.35+rng()*.52),rng()*159,1+rng()*3,'#ffffff34')
  if(city){
    for(let j=0;j<2;j++){
      for(let x=-8;x<1280;){
        const w=34+rng()*78,h=49+rng()*(j?100:175)
        const color=j?'#252552':'#684774'
        rect(c,x,y-h,w,h,color);rect(c,x+w*.18,y-h-11,w*.46,11,color)
        rect(c,x+w*.49,y-h-30,2,26,color)
        windows(c,x,y-h,w,h,rng);x+=w+1
      }
    }
    rect(c,0,y,1280,194,gradient(c,y,194,'#9798cb','#e9ecff','#a0a2d0'))
    rect(c,0,524,1280,196,gradient(c,524,196,'#232040','#443d67','#181c38'))
    for(let i=0;i<340;i++)rect(c,rng()*1280,540+rng()*180,rng()*64,2,'#c0caff10')
    return
  }
  for(let j=0;j<2;j++){
    let x=-50
    while(x<1280){
      const w=176+rng()*237,h=y*(.32+.47*rng())*(1-j*.36),cx=x+w*.49
      const ridge=j?'#303e79':'#6969a2'
      poly(c,ridge,x-w*.3,y,cx-w*.18,y-h*.56,cx,y-h,cx+w*.16,y-h*.64,x+w*1.3,y)
      poly(c,j?'#5272a2':'#98a8d1',cx,y-h,cx+w*.16,y-h*.64,x+w*1.3,y,cx+w*.14,y-.29*h,cx+w*.16,y-.34*h)
      poly(c,j?'#b1d6ea':'#fdf3f5',cx-w*.18,y-h*.56,cx,y-h,cx+w*.2,y-h*.615,cx+.09*w,y-h*.72,cx+.06*w,y-h*.56,cx-.04*w,y-h*.78)
      x+=w*.83
    }
  }
  for(let i=0;i<110;i++)pine(c,i*12,y,24+rng()*60,true)
  ice(c,y,rng)
  if(id==='shootout'||id==='beans')stadium(c,y,rng)
  else for(let i=0;i<12;i++)pine(c,i%2?1278-rng()*158:rng()*154,y+rng()*22,45+rng()*106)
  if(id==='shootout'){
    line(c,360,266,136,720,'#ffffffcc',6);line(c,934,266,1160,720,'#ffffffcc',6)
    line(c,246,510,1048,510,'#ffffffbf',6)
    c.beginPath();c.ellipse(650,510,168,64,0,0,Math.PI);c.stroke()
  }
}
function rink(c,rng){
  rect(c,0,0,1280,720,gradient(c,0,720,'#111941','#395398','#131441'))
  for(let x=0;x<1280;x+=38)pine(c,x,124,60+rng()*80,true)
  ice(c,124,rng)
  for(const x of [0,1192]){
    rect(c,x,123,88,525,'#284677')
    for(let i=0;i<11;i++)pine(c,x+rng()*62,155+i*50,60+rng()*95)
  }
  for(const y of [121,651]){
    rect(c,78,y-6,1124,14,'#424b85')
    rect(c,78,y-6,1124,4,'#e4faff')
    for(let x=85;x<1190;x+=24)disc(c,x,y+2,3,x%48===13?'#ffdd88':'#73e2ff')
  }
}
function painted(c,id,im,rng){
  if(id==='bike'){
    c.drawImage(im,0,0,1280,527)
    rect(c,0,460,1280,260,gradient(c,460,260,'#c4cbff00','#f0eaff','#b3b6f1'))
  }else if(id==='snowball'||id==='snowman'){
    // Keep a strip of the far bank visible between the score panel and ice.
    const shore = Math.round(im.height*.61)
    c.drawImage(im,0,0,im.width,shore,0,-77,1280,191)
    c.drawImage(im,0,shore,im.width,im.height-shore,0,114,1280,606)
    if(id==='snowman'){
      c.save()
      c.beginPath()
      c.rect(78,124,1124,525)
      c.clip()
      c.globalAlpha=.81
      ice(c,124,rng)
      c.restore()
      for(const y of [121,651]){
        rect(c,78,y-6,1124,14,'#424b85')
        rect(c,78,y-6,1124,4,'#e4faff')
        for(let x=85;x<1190;x+=24)disc(c,x,y+2,3,x%48===13?'#ffdd88':'#73e2ff')
      }
    }
    for(const x of [0,1218])for(let i=0;i<12;i++){
      const y=130+i*53
      pine(c,x+12+rng()*42,y,56+rng()*63,i%2===0)
      glow(c,x+24,y-25,16,i%2?'#ffad52':'#28d2ff')
      disc(c,x+24,y-25,2.6,'#fffadc')
    }
  }else if(id==='fishing'){
    // Place the far shoreline just behind the fishers, with open ice below.
    const line=Math.round(im.height*.61)
    c.drawImage(im,0,0,im.width,line,0,0,1280,253)
    c.drawImage(im,0,line,im.width,im.height-line,0,253,1280,467)
    rect(c,0,240,1280,480,gradient(c,240,480,'#12306d00','#12266661','#0716418a'))
  }else{
    const y=horizons[id]
    c.drawImage(im,0,0,im.width,im.height*.73,0,0,1280,y+12)
    ice(c,y,rng)
    stadium(c,y,rng)
    if(id==='shootout'){
      line(c,360,266,136,720,'#ffffffcc',6);line(c,934,266,1160,720,'#ffffffcc',6)
      line(c,246,510,1048,510,'#ffffffbf',6)
      c.beginPath();c.ellipse(650,510,168,64,0,0,Math.PI);c.stroke()
    }
  }
}
export function scenery(c,id,t=0){
  const key=backgrounds[id]
  if(key&&!paintings.has(key))loadLandscape(id)
  const im=paintings.get(key)?.image
  const lit=!!im?.naturalWidth

  if(!Object.hasOwn(horizons,id)&&id!=='snowman'&&!lit)return false
  let plate=plates.get(c)
  if(!plate||plate.id!==id||lit!==plate.lit){
    const image=document.createElement('canvas')
    image.width=1280;image.height=720
    let seed=391
    const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const ctx=image.getContext('2d')
    if(lit)painted(ctx,id,im,rng)
    else if(id==='snowman')rink(ctx,rng)
    else landscape(ctx,id,rng)
    plate={id,image,lit};plates.set(c,plate)
  }
  c.drawImage(plate.image,0,0)
  if(lit&&t)for(let i=0;i<68;i++){
    const x=(i*763+Math.sin(i+t*.72)*20+t*11+1280)%1280
    const y=(i*311+t*(13+i%35))%720
    disc(c,x,y,.6+i%4*.47,'#ffffffe0')
  }
  return true
}
