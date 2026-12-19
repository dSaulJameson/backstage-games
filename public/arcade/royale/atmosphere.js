// Neon spill and weather for the city. All positions are in ground units,
// except for the final projection into the same space as the buildings.
const Y=.74, TAU=Math.PI*2
const ice='#63daff', rose='#ff396a', honey='#ffc05a'
const signs={
  cellar:['COMEDY CELLAR',honey,rose],
  stand:['THE STAND',rose,ice],
  store:['THE COMEDY STORE',rose,honey],
  cave:['CREEK AND THE CAVE','#62ffd3',honey],
  mothership:['COMEDY MOTHERSHIP','#aa72ff',ice]
}

// Small, reusable stamps only. Generating a light never allocates a map-sized
// layer, and weather does not consume the match's random-number stream.
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
}
const stamps=new Map()
function stamp(key,w,h,paint){
  if(!stamps.has(key)){
    const surface=document.createElement('canvas')
    surface.width=w;surface.height=h
    paint(surface.getContext('2d'),random(391))
    stamps.set(key,surface)
  }
  return stamps.get(key)
}
function glow(c,x,y,w,h,tint,alpha){
  c.save()
  c.translate(x,y);c.scale(w,h)
  const glow=c.createRadialGradient(0,0,0,0,0,1)
  glow.addColorStop(0,tint)
  glow.addColorStop(.38,tint+'8b')
  glow.addColorStop(1,tint+'00')
  c.globalAlpha*=alpha
  c.fillStyle=glow
  c.fillRect(-1,-1,2,2)
  c.restore()
}

// Bake horizontal, wind-broken slices of the reversed sign into the wet
// band below each club. Preserve the concrete and lane paint underneath.
function marquee(id){
  const [name,hue,trim]=signs[id]
  return stamp('sign-'+id,560,230,(g,rng)=>{
    const bulbs=stamp('bulbs-'+id,400,68,b=>{
      b.translate(200,68);b.scale(1,-1)
      b.textAlign='center'
      b.font='bold 37px Arial, sans-serif'
      b.strokeStyle=hue;b.fillStyle='#fff1ce'
      b.lineWidth=1.2;b.shadowBlur=2;b.shadowColor=hue
      b.strokeText(name,0,48,366)
      b.globalAlpha=.69;b.shadowBlur=0;b.fillText(name,0,48,366)
      b.fillStyle=trim
      b.fillRect(-188,2,376,2)
      for(let i=-182;i<=182;i+=12)b.fillRect(i,59,4,5)
    })
    glow(g,280,71,264,112,hue,.24)
    glow(g,280,33,207,42,trim,.13)
    for(let i=0;i<13;i++){
      const x=55+i*37
      const tint=i%4===0?trim:hue
      glow(g,x,52,12+rng()*29,82+rng()*87,tint,.22)
      for(let j=0;j<45;j++){
        const v=rng()
        g.globalAlpha=(1-v)*(.06+rng()*.45)
        g.fillStyle=rng()<.15?'#ffedcd':tint
        g.fillRect(x+rng()*26-15,v*207,1+rng()*13,rng()*1.75)
      }
    }
    // Break the ripple phase across the word, avoiding a uniform barcode.
    for(let j=0;j<10;j++)for(let i=0;i<68;i++){
      const y=80+i*1.14
      const w=36+i*.037,phase=i*.51+j*1.33
      const dx=(rng()-.5)*3.5+Math.sin(phase)*1.58
      const dy=2*Math.sin(j*.78)+rng()*.6
      g.globalAlpha=(rng()>.12 ? .19+rng()*.30 : .065)*(1-i*.005)
      g.drawImage(bulbs,j*40,i,40,1,280+w*(j-5)+dx,y+dy,w,1.54)
    }
    g.globalAlpha=1
    // Drainage leaves meandering gaps between strips of standing water.
    g.globalCompositeOperation='destination-out'
    for(let i=0;i<190;i++)glow(g,20+rng()*518,rng()*191,8+rng()*69,rng()*9,'#000000',rng()*.96)
    const grain=g.createLinearGradient(0,0,0,230)
    grain.addColorStop(0,'#000');grain.addColorStop(.16,'#0000')
    grain.addColorStop(.6,'#0000');grain.addColorStop(1,'#000')
    g.fillStyle=grain;g.fillRect(0,0,560,230)
  })
}

function pool(hue){
  return stamp('pool-'+hue,288,201,(g,rng)=>{
    glow(g,144,81,141,81,hue,.31)
    glow(g,144,96,61,96,hue,.36)
    glow(g,144,78,17,68,'#ffeaba',.20)
    for(let k=0;k<5;k++)glow(g,80+rng()*121,78,5+rng()*18,48+rng()*60,hue,.15)
    for(let i=0;i<340;i++){
      const v=rng()
      const x=144+(rng()+rng()-1)*(47+v*24)
      g.fillStyle=i%8===0?'#fffbd4':hue
      g.globalAlpha=(1-v)*rng()*.66
      g.fillRect(x-7,v*194+3,2+rng()*15,.34+rng()*.85)
    }
  })
}

function puddle(tint){
  return stamp('spill-'+tint,216,96,g=>{
    const rng=random(parseInt(tint.slice(1),16))
    const phase=rng()*TAU
    // An irregular rim with a darker core and a few bright meniscus arcs.
    g.beginPath()
    for(let i=0;i<78;i++){
      const a=i*TAU/78
      const r=.72+.11*Math.cos(a*8+phase)+.11*Math.sin(a*3+phase)+.08*Math.sin(a*11)+rng()*.074
      g.lineTo(108+105*r*Math.cos(a),47+41*r*Math.sin(a))
    }
    g.closePath()
    const rim=g.createLinearGradient(0,0,0,93)
    rim.addColorStop(0,tint+'05');rim.addColorStop(.3,tint+'b2')
    rim.addColorStop(.53,tint+'08');rim.addColorStop(1,tint+'89')
    g.strokeStyle=rim;g.lineWidth=1.2;g.stroke()
    g.clip()
    g.fillStyle='#0409258d';g.fillRect(0,0,216,96)
    glow(g,99,53,75,76,tint,.43)
    glow(g,85,31,11,68,tint,.73)
    for(let i=0;i<270;i++){
      g.globalAlpha=rng()*.71
      g.fillStyle=i%4===0?'#fef3d7':tint
      g.fillRect(75+(rng()+rng()-1)*52,rng()*93,rng()*18,.27+rng())
    }
  })
}

function vent(){
  return stamp('vent',78,34,g=>{
    g.fillStyle='#090c1d'
    g.strokeStyle='#738ead';g.lineWidth=1
    g.beginPath();g.roundRect(5,5,66,24,3);g.fill();g.stroke()
    g.fillStyle='#29334d';g.fillRect(7,8,62,20)
    for(let i=0;i<10;i++){
      g.fillStyle='#05081b'
      g.fillRect(10+i*6,9,4,17)
      g.fillStyle='#7594b7'
      g.fillRect(14+i*6,9,1,16)
    }
    g.fillStyle='#9ebcce';g.fillRect(7,27,62,1)
    glow(g,37,16,38,14,ice,.28)
  })
}
function steam(){
  return stamp('steam',134,108,(g,rng)=>{
    for(let i=0;i<64;i++){
      const angle=i*2.39
      const r=6+rng()*28
      const x=67+r*Math.cos(angle)*1.24,y=55+r*Math.sin(angle)
      glow(g,x,y,11+rng()*19,12+rng()*12,i%4?'#bddefd':'#dcc4ff',.10)
    }
  })
}

// Draw small curls of backlit steam in the gap beside the buildings.
// The actor pass can then occlude every wisp, even at the top of a jump.
function grate(c,x,y,t){
  c.drawImage(vent(),x-31,y-13,62,26)
  const puff=steam()
  c.globalCompositeOperation='lighter'
  for(let i=0;i<5;i++){
    const v=(t*.32+i*.2)%1,w=42+v*97
    const dx=v*(33+17*Math.sin(v*6+i))
    c.globalAlpha=Math.sin(v*Math.PI)*.34
    c.drawImage(puff,x+dx-w*.5,y-v*71-w*.33,w,w*.67)
  }
  c.globalAlpha=1
}
function inside(view,x,y,dx,dy){
  return x+dx>view.x&&x-dx<view.x+view.w&&y+dy>view.y&&y-dy<view.y+view.h
}

// Fit the weather to local tiles. As the camera moves through an
// intersection, a streak hits the same patch of pavement as its ring.
const rain=(()=>{
  const list=[],rng=random(17)
  for(let i=0;i<132;i++)list.push({
    x:rng()*1080,y:rng()*970,speed:.89+rng()*.71,
    age:rng(),length:6+rng()*18
  })
  return list
})()
function shower(c,t,view,drops){
  const x0=Math.floor((view.x-12)/1080)*1080
  const y0=Math.floor((view.y-22)/970)*970
  const x1=view.x+view.w+66,y1=view.y+view.h+449
  const stride=view.w>2100?3:1
  c.lineWidth=drops ? .88 : .96
  c.beginPath()
  for(let y=y0;y<y1;y+=970)for(let x=x0;x<x1;x+=1080){
    for(let j=0;j<rain.length;j+=stride){
      const d=rain[j]
      const raw=t*d.speed+d.age+x*.0013+y*.004
      const age=raw-Math.floor(raw)
      const h=311*(1-age/.71)
      if(drops){
        if(age<.71||!inside(view,d.x+x,d.y+y,11,8))continue
        const radius=1.2+(age-.71)*34
        const px=x+d.x,py=(y+d.y)*Y
        const end=TAU*Math.min(1,(1-age)*8)
        c.moveTo(px+radius,py)
        c.ellipse(px,py,radius,radius*.43,0,0,end)
      }else{
        if(age>=.71)continue
        const px=x+d.x-h*.185,py=(y+d.y)*Y-h
        if(px<view.x-8||px>x1||py<view.y*Y-26||py>(view.y+view.h)*Y)continue
        const len=Math.min(h,d.length)
        c.moveTo(px,py);c.lineTo(px+len*.185,py+len)
      }
    }
  }
  c.strokeStyle=drops?'#92c9ff40':'#cae6ff28'
  c.stroke()
}

export function ambience(c,map,t,view,still){
  c.save()
  if(still)t=0
  for(let i=0;i<map.blocks.length;i++){
    const b=map.blocks[i]
    if(b.kind!=='club'&&b.kind!=='shop')continue
    const x=b.x+b.w*.5,y=b.y+b.h
    if(!inside(view,x,y,437,337))continue
    const foot=y*Y,phase=t+i*1.57
    const hues=signs[b.club]
    const hue=hues?hues[1]:i%3?ice:rose
    const lamp=hues?hues[2]:i%3?honey:ice
    const side=i%2?1:-1
    const edge=x+side*(b.w*.5+48)
    c.globalCompositeOperation='source-over'
    c.globalAlpha=.76
    const n=(i*13)%17
    c.drawImage(puddle(hue),x-side*(88+n*6)-124,foot+113+n,221-n,61+n)
    c.drawImage(puddle(lamp),edge-55,foot-72-n*3,88+4*n,51+n)
    c.globalCompositeOperation='lighter'
    c.globalAlpha=.73+.046*Math.sin(phase*1.4)
    c.drawImage(pool(lamp),edge-145,foot-48,290,214)
    c.globalAlpha=.69
    c.drawImage(pool(hue),2*x-edge-107,foot-155,214,308)
    if(hues){
      c.globalAlpha=.94+.05*Math.sin(phase*2)
      const reflection=marquee(b.club)
      c.drawImage(reflection,x-280,foot-6)
    }else{
      c.globalAlpha=.52
      c.drawImage(pool(hue),x-188,foot-47,376,227)
    }
    c.globalCompositeOperation='source-over'
    c.globalAlpha=1
    if(hues||i%3===0)grate(c,x+side*(270+n),foot+46+n,phase)
  }
  if(!still){
    c.globalCompositeOperation='lighter'
    c.globalAlpha=1
    shower(c,t,view,true)
  }
  c.restore()
}
export function weather(c,map,t,view,still){
  if(still)return
  c.save()
  c.globalCompositeOperation='lighter'
  shower(c,t,view,false)
  c.restore()
}
