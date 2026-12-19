// Street art lives behind the fighters. Lights, weather and front-row fans
// move in their own layers so the ground and contact points always stay fixed.
const art = new Map()
const locations = {
  cellar:     { tint:'#ff8929', marquee:[657,354], flash:[[145,355],[1090,369],[352,365]] },
  store:      { tint:'#ff6037', marquee:[382,175], flash:[[734,408],[256,410],[1018,395]] },
  stand:      { tint:'#ffc561', marquee:[620,184], flash:[[240,355],[822,366],[1160,360]] },
  creek:      { tint:'#ff9556', marquee:[374,199], flash:[[522,364],[1100,355],[127,364]] },
  mothership: { tint:'#57ff8a', marquee:[674,270], flash:[[315,369],[940,360],[114,346]] }
}
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? {matches:false}
const tau = 2*Math.PI
function glow(c,x,y,r,color,amount){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,color+'00')
  c.globalAlpha=amount
  c.fillStyle=g
  c.fillRect(x-r,y-r,r*2,r*2)
  c.globalAlpha=1
}

function streetLights(c,site,t){
  c.save()
  c.globalCompositeOperation='screen'
  const [x,y]=site.marquee
  glow(c,x,y,125,site.tint,.09+.055*Math.sin(t*2.3))
  for(let i=0;i<3;i++){
    const [fx,fy]=site.flash[i]
    const exposure=(t+i*2.73) % 8.2
    if(exposure>.32)continue
    const k=(1-exposure/.32)**3
    glow(c,fx,fy,62,'#b5dfff',k)
    glow(c,fx,fy,12,'#ffffff',k)
  }
  // Irregular ripples on the reflections of the signs.
  for(let i=0;i<26;i++){
    const row=537+i*6
    const light=.06+.05*Math.sin(t*(1.2+i%4)+i*4)
    c.globalAlpha=light
    c.fillStyle=site.tint
    c.fillRect(x+Math.sin(i*53)*133+Math.cos(t+i)*7,row,9+(i*41)%57,1.5)
  }
  c.restore()
}
function snow(c,t){
  c.save()
  for(let i=0;i<90;i++){
    const z=(i%7)/7
    const x=(i*313+t*(9+14*z)+Math.sin(i+t)*10)%1280
    const y=(i*113+t*(30+44*z))%720
    c.fillStyle='rgba(245,249,255,'+(.25+.55*z)+')'
    c.beginPath()
    c.arc(x,y,.5+z*1.8,0,tau)
    c.fill()
  }
  c.restore()
}
function spectator(c,x,y,dir,t,color,phone){
  c.save()
  c.translate(x,y)
  c.scale(dir,1)
  const sway=Math.sin(t*2.3+x)
  c.translate(sway*4,2*sway)
  c.fillStyle='#0a0915'
  c.strokeStyle=color+'9a'
  c.lineWidth=2
  const silhouette=new Path2D('M-60 130 L-57 65 Q-53 41 -23 34 L-20 25 Q-32 14 -30 -12 Q-30 -39 -9 -42 Q22 -48 27 -22 L23 10 Q20 27 14 29 L15 36 Q54 38 60 82 L64 140Z')
  c.stroke(silhouette)
  c.fill(silhouette)
  c.translate(42,59)
  c.rotate(.27+.14*sway)
  c.beginPath()
  c.moveTo(-10,8)
  c.lineTo(-10,-50)
  c.lineTo(-15,-66)
  c.lineTo(-9,-82)
  c.lineTo(10,-82)
  c.lineTo(14,-64)
  c.lineTo(9,-49)
  c.lineTo(13,10)
  c.stroke()
  c.fill()
  if(phone){
    c.translate(0,-74)
    c.rotate(-.3)
    c.fillStyle='#070a12'
    c.fillRect(-12,-31,24,41)
    c.strokeRect(-12,-31,24,41)
    c.fillStyle=color+'91'
    c.fillRect(-10,-28,20,32)
    c.fillStyle='#f6ddcf'
    c.fillRect(-8,-12,16,1)
    c.fillStyle='#ff3040'
    c.fillRect(-7,-25,4,4)
  }
  c.restore()
}
export function stageImage(id,preview=false){
  const site=locations[id]||locations.cellar
  const key=preview?id:site
  if(!art.has(key)){
    const img=new Image()
    img.src=(preview?'/previews/stage-':'/stages/')+(locations[id]?id:'cellar')+'.webp'
    art.set(key,img)
  }
  return art.get(key)
}
export function drawStage(c,id,seconds,preview=false){
  const site=locations[id]||locations.cellar
  const t=reducedMotion.matches ? 1 : seconds
  const img=stageImage(id,preview)
  c.save()
  if(img.complete && img.naturalWidth){
    if(id==='store'){
      // Keep the projecting circle below the HUD, with extra sky behind it.
      c.drawImage(img,0,0,img.naturalWidth,1,0,0,1280,81)
      c.drawImage(img,0,80,1280,640)
    } else c.drawImage(img,0,0,1280,720)
  }
  else {
    c.fillStyle='#23142b'
    c.fillRect(0,0,1280,720)
  }
  const shade=c.createLinearGradient(0,0,0,720)
  for(const [offset,color] of [[0,'#090613ae'],[.25,'#09061312'],[.63,'#08061359'],[.83,'#09061328'],[1,'#090613b3']])shade.addColorStop(offset,color)
  c.fillStyle=shade
  c.fillRect(0,0,1280,720)
  streetLights(c,site,t)
  if(id==='stand')snow(c,t)
  spectator(c,15,704,1,t,site.tint,true)
  spectator(c,1260,690,-1,t*1.3,site.tint,false)
  c.restore()
}
