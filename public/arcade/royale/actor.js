// Royale actor: a hand-built Canvas2D comic figure for the top down 3/4 battle
// royale. The caller translates g.ctx to the projected feet. Heads are the
// supplied portraits through g.head, and costume colours come from costumes.js.
import {costume} from '../../costumes.js'
import {shootingPose} from './painted.js'
import {reaction} from './reaction.js'
import {locomotion,lowReady,measureLegs,stepPose} from './stride.js'
import {grip} from './grips.js'

const TAU=Math.PI*2,PI=Math.PI
const ink='#0b0814',metal='#262a38',steel='#4b5370',shine='#aeb9e6'
const cyan='#7ff4ff',brass='#f2c45a'

// --- colour helpers (cached; alpha and mix rounded to keep caches small) ---
const rgbCache=new Map(),strCache=new Map()
function rgb(hex){
  let v=rgbCache.get(hex)
  if(!v){
    let h=String(hex).replace('#','')
    if(h.length===3)h=h.split('').map(x=>x+x).join('')
    const n=parseInt(h.slice(0,6),16)||0
    v=[n>>16,n>>8&255,n&255]
    rgbCache.set(hex,v)
  }
  return v
}
function rgba(hex,a){
  a=Math.round(Math.max(0,Math.min(1,a))*50)/50
  const k=hex+'|'+a
  let s=strCache.get(k)
  if(!s){const [r,g,b]=rgb(hex);s=`rgba(${r},${g},${b},${a})`;strCache.set(k,s)}
  return s
}
// k<0 darkens toward ink, k>0 lightens toward white
function tone(hex,k){
  k=Math.round(k*20)/20
  const key=hex+'~'+k
  let s=strCache.get(key)
  if(!s){
    const [r,g,b]=rgb(hex),T=k<0?[11,8,20]:[255,255,255],u=Math.abs(k)
    s=`rgb(${r+(T[0]-r)*u|0},${g+(T[1]-g)*u|0},${b+(T[2]-b)*u|0})`
    strCache.set(key,s)
  }
  return s
}

// --- drawing primitives ---
function poly(c,pts,fill,stroke,w){
  c.beginPath();c.moveTo(pts[0],pts[1])
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  c.closePath()
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w||1.6;c.stroke()}
}
function rect(c,x0,y0,x1,y1,fill,stroke,w){poly(c,[x0,y0,x1,y0,x1,y1,x0,y1],fill,stroke,w)}
function ell(c,x,y,rx,ry,fill,stroke,w,rot=0){
  c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),rot,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w||1.4;c.stroke()}
}
function seg(c,x0,y0,x1,y1,col,w){
  c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.strokeStyle=col;c.lineWidth=w;c.stroke()
}
function limb(c,a,b,d,col,w,outline=true){
  c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(d[0],d[1])
  if(outline){c.strokeStyle=ink;c.lineWidth=w+3.2;c.stroke()}
  c.strokeStyle=col;c.lineWidth=w;c.stroke()
}
// Two-bone solve; the joint bends toward side (dx,dy).
function joint(a,b,l1,l2,sx,sy){
  let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1
  const max=(l1+l2)*.995
  if(d>max){b=[a[0]+dx/d*max,a[1]+dy/d*max];dx=b[0]-a[0];dy=b[1]-a[1];d=max}
  const along=(d*d+l1*l1-l2*l2)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-along*along))
  let px=-dy/d,py=dx/d
  if(px*sx+py*sy<0){px=-px;py=-py}
  return [[a[0]+dx/d*along+px*h,a[1]+dy/d*along+py*h],b]
}

// --- wardrobe ---
const sleeveOf={tee:'short',tank:'none',singlet:'none',vest:'accent',overall:'accent',
  jacket:'long',leather:'long',hood:'long',plaid:'long',button:'long',track:'long'}

// Weapons: x runs from the chest origin to the muzzle at 48 along the aim.
const W={
  pistol:{kick:.75,rear:19,front:24,glow:'#ffd34d',flash:12},
  smg:{kick:.45,rear:17,front:33,glow:cyan,flash:11},
  scatter:{kick:1.35,rear:15,front:37,glow:'#ff8a3d',flash:18},
  rifle:{kick:.9,rear:15,front:36,glow:'#b6ff5c',flash:15}
}

function gun(c,kind,color){
  const s=1.5
  if(kind==='pistol'){
    poly(c,[16,3,26,3,24,13,14,13],'#1a1c26',ink,s)
    seg(c,17,7,23,7,'#3b4058',1.2)
    c.beginPath();c.arc(27,5,3.4,0,PI);c.strokeStyle=ink;c.lineWidth=1.6;c.stroke()
    rect(c,13,-1,40,4,metal,ink,s)
    rect(c,12,-8,48,-1,steel,ink,s)
    seg(c,14,-6.2,46,-6.2,shine,1.2)
    for(let x=15;x<22;x+=2.2)seg(c,x,-7,x,-2.5,ink,.8)
    seg(c,24,-3.6,45,-3.6,color,1.6)
    rect(c,44,-9.5,47,-8,'#ffd34d')
  }else if(kind==='smg'){
    poly(c,[2,-5,12,-6,12,-2,5,0,2,3],null,ink,2.4)
    poly(c,[2,-5,12,-6,12,-2,5,0,2,3],null,'#3d4460',1.2)
    poly(c,[21,2,29,2,31,16,24,17],'#1c1e29',ink,s)
    rect(c,31,2,36,11,'#1c1e29',ink,s)
    rect(c,10,-9,38,3,metal,ink,s)
    rect(c,37,-7,48,-1,steel,ink,s)
    for(let x=39;x<46;x+=3)ell(c,x,-4,.9,.9,ink)
    seg(c,12,-7.4,36,-7.4,shine,1.2)
    rect(c,15,-12,30,-9,'#191b25',ink,1.2)
    ell(c,18,-12.5,1.8,1.6,cyan)
    seg(c,13,-2,35,-2,color,1.8)
  }else if(kind==='scatter'){
    poly(c,[-1,-4,14,-8,15,3,0,6],'#7c3f22',ink,s)
    seg(c,2,-2,12,-5,'#b8683b',1.4)
    rect(c,13,-9,31,4,metal,ink,s)
    seg(c,15,-7.4,29,-7.4,shine,1.2)
    rect(c,30,-8,47,-2,steel,ink,s)
    rect(c,30,-2,44,3,'#30354a',ink,1.3)
    rect(c,32,-4,42,6,'#ff8a3d',ink,s)
    for(let x=34;x<41;x+=2.3)seg(c,x,-3,x,5,'#9b4216',1)
    rect(c,45,-10,50,0,'#1d1f2b',ink,s)
    seg(c,17,-1,29,-1,color,2)
    ell(c,22,2,2,2,'#ff8a3d')
  }else{
    poly(c,[-3,-4,11,-6,12,4,-1,6,-3,3],'#232634',ink,s)
    seg(c,0,-2,9,-4,'#4b5370',1.2)
    poly(c,[21,2,28,2,31,13,24,15],'#1c1e29',ink,s)
    rect(c,10,-8,35,3,metal,ink,s)
    rect(c,33,-6,46,0,'#30354a',ink,1.3)
    seg(c,35,-3,46,-3,ink,.8)
    rect(c,44,-5,48,-1,steel,ink,1.2)
    rect(c,47,-6.5,50,.5,'#1d1f2b',ink,1.2)
    rect(c,15,-15,31,-10,'#191b25',ink,s)
    rect(c,20,-10,23,-8,'#191b25')
    ell(c,31,-12.5,1.6,2.6,'#b6ff5c',ink,1)
    seg(c,17,-13.6,29,-13.6,shine,1)
    seg(c,12,-6.4,33,-6.4,shine,1.1)
    seg(c,13,-1.5,32,-1.5,color,1.8)
  }
}

function hand(c,x,y,col){
  ell(c,x,y,3.6,3.3,'#1b1a24',ink,1.6)
  seg(c,x-2,y-1.4,x+2,y-1.4,col,1.1)
}

// Legs: hip origin y,  feet positions from the run cycle.
function leg(c,hip,foot,f,flash,back){
  const [knee,toe]=joint(hip,foot,20,20,1,0)
  const pants=back?tone(f.pants,-.25):f.pants
  limb(c,hip,knee,toe,flash?tone(f.pants,flash):pants,8.8)
  // shin rim + crease
  seg(c,knee[0]+1.5,knee[1]+2,toe[0]+1.8,toe[1]-6,rgba('#ffffff',.18),1.2)
  // boot
  const x=toe[0],y=toe[1]
  c.save();c.translate(x,y)
  c.rotate(Math.max(-.5,Math.min(.25,(toe[1]-foot[1])*.02-(hip[1]+40-y)*0)))
  poly(c,[-4.5,-6,3,-6,8.5,-2.8,9.5,1.3,-5.5,1.3],back?'#1e1d29':'#2b2a39',ink,1.6)
  rect(c,-5.5,-.2,9.5,2.2,f.accent,ink,1.1)
  seg(c,-1,-5,4,-4.4,rgba('#ffffff',.3),1)
  c.restore()
}

function torsoPath(c,b){
  c.beginPath()
  c.moveTo(-9*b,2)
  c.lineTo(9*b,2)
  c.quadraticCurveTo(10.5*b,-8,13*b,-17)
  c.quadraticCurveTo(13.5*b,-23,6*b,-24.5)
  c.lineTo(-6*b,-24.5)
  c.quadraticCurveTo(-13.5*b,-23,-13*b,-17)
  c.quadraticCurveTo(-10.5*b,-8,-9*b,2)
  c.closePath()
}

function torso(c,f,b,color,flash,local,t,p){
  const shirt=flash?tone(f.shirt,flash):f.shirt
  const top=f.top
  torsoPath(c,b)
  c.fillStyle=top==='overall'?f.accent:shirt;c.fill()
  c.save();c.clip()
  const W2=14*b
  if(top==='tank'||top==='singlet'){
    // bare shoulders and a scooped neckline
    poly(c,[-W2,-26,-4*b,-26,-5*b,-15,-W2,-12],f.skin)
    poly(c,[W2,-26,4*b,-26,5*b,-15,W2,-12],f.skin)
    c.beginPath();c.ellipse(0,-24,4.5*b,6,0,0,PI);c.fillStyle=f.skin;c.fill()
    if(top==='singlet')seg(c,-W2,-6,W2,-9,f.accent,2.2)
  }else if(top==='overall'){
    poly(c,[-8*b,-15,8*b,-15,9*b,3,-9*b,3],shirt)
    seg(c,-8*b,-15,-11*b,-24,shirt,3)
    seg(c,8*b,-15,11*b,-24,shirt,3)
    ell(c,-6.5*b,-14,1.3,1.3,brass);ell(c,6.5*b,-14,1.3,1.3,brass)
    rect(c,-4*b,-11,4*b,-5,tone(f.shirt,-.25))
  }else if(top==='jacket'||top==='leather'||top==='vest'||top==='track'){
    // open front over an accent shirt
    const inner=top==='track'?shirt:f.accent
    if(top!=='track')poly(c,[-4.5*b,-25,4.5*b,-25,3*b,3,-3*b,3],inner)
    poly(c,[-6*b,-24.5,-3.5*b,-24,-1*b,-12,-5*b,-14],tone(f.shirt,-.3))
    poly(c,[6*b,-24.5,3.5*b,-24,1*b,-12,5*b,-14],tone(f.shirt,.12))
    if(top==='track'){
      seg(c,0,-24,0,3,f.accent,1.4)
      seg(c,-11.5*b,-18,-8.5*b,2,f.accent,2.2)
      seg(c,11.5*b,-18,8.5*b,2,f.accent,2.2)
    }else{
      seg(c,-3.2*b,-10,-3*b,2,ink,1.2);seg(c,3.2*b,-10,3*b,2,ink,1.2)
    }
    if(top==='leather'){
      seg(c,7*b,-20,9*b,-6,rgba('#ffffff',.45),1.4)
      seg(c,-10*b,-18,-9*b,-12,rgba('#ffffff',.25),1)
    }
  }else if(top==='hood'){
    rect(c,-7*b,-7,7*b,1,tone(f.shirt,-.22))
    seg(c,-7*b,-7,7*b,-7,rgba('#ffffff',.18),1)
    seg(c,-2.4,-23,-2.8,-14,f.accent,1.2);seg(c,2.4,-23,2.8,-14,f.accent,1.2)
    ell(c,-2.8,-13.5,1,1.2,f.accent);ell(c,2.8,-13.5,1,1.2,f.accent)
  }else if(top==='plaid'){
    for(let x=-14;x<=14;x+=4.5)seg(c,x*b,-26,x*b,3,rgba(f.accent,.33),1.4)
    for(let y=-24;y<=3;y+=4.5)seg(c,-W2,y,W2,y,rgba('#0b0814',.28),1.6)
    seg(c,0,-24,0,3,tone(f.shirt,-.35),1)
  }else if(top==='button'){
    seg(c,0,-24,0,3,tone(f.shirt,-.3),1.2)
    for(let y=-19;y<2;y+=5)ell(c,1.4,y,.9,.9,f.accent)
    poly(c,[-5*b,-25,0,-21,-2*b,-18],f.accent==='#f1f7fe'?f.accent:tone(f.shirt,.4))
    poly(c,[5*b,-25,0,-21,2*b,-18],f.accent==='#f1f7fe'?f.accent:tone(f.shirt,.4))
  }else{
    // tee: crew collar and chest print
    c.beginPath();c.ellipse(0,-24.5,5*b,3.2,0,0,PI);c.strokeStyle=tone(f.shirt,-.35);c.lineWidth=2;c.stroke()
  }
  // costume detail
  const d=f.detail
  if(d==='chain'||d==='bare'){c.beginPath();c.ellipse(0,-22,5*b,7,0,.15,PI-.15);c.strokeStyle=brass;c.lineWidth=1.5;c.stroke();ell(c,0,-15,1.6,1.8,brass)}
  else if(d==='stripe'||d==='sport')rect(c,-W2,-13,W2,-9,f.accent)
  else if(d==='badge'||d==='letter'||d==='ring')ell(c,-6*b,-16,2.6,2.6,f.accent,ink,1)
  else if(d==='pocket'||d==='cassette')rect(c,-8*b,-18,-3.5*b,-13,tone(f.shirt,-.2),rgba(f.accent,.8),1)
  else if(d==='floral'||d==='dots'||d==='party'){for(let i=0;i<9;i++)ell(c,(i*7.3%22-11)*b,-21+(i*5.7%22),1.1,1.1,i%3?f.accent:color)}
  else if(d==='bow'){poly(c,[-4,-24,0,-22,4,-24,4,-20,0,-22,-4,-20],f.accent,ink,1)}
  else if(d==='lanyard'){c.beginPath();c.moveTo(-4*b,-24);c.lineTo(0,-12);c.lineTo(4*b,-24);c.strokeStyle=f.accent;c.lineWidth=1.2;c.stroke();rect(c,-2,-12,2,-7,'#f4f4f8',ink,.8)}
  else if(d==='saucer'){ell(c,2,-13,5,1.8,f.accent);ell(c,2,-14.5,2.4,1.6,f.accent)}
  else if(d==='lapel'||d==='varsity'){rect(c,-W2,-26,-9*b,3,rgba('#ffffff',.18))}
  // light: neon key from the front, cool fill from behind
  poly(c,[-W2-1,-27,-8*b,-27,-6*b,4,-W2-1,4],rgba('#0b0814',.32))
  poly(c,[7*b,-26,W2+1,-26,W2+1,4,9*b,4],rgba('#ffffff',.1))
  // tactical harness: bandolier in the player tone
  c.beginPath();c.moveTo(-11*b,-22);c.lineTo(10*b,1);c.strokeStyle='#17161f';c.lineWidth=4;c.stroke()
  c.beginPath();c.moveTo(-11*b,-22);c.lineTo(10*b,1);c.strokeStyle=color;c.lineWidth=1.1;c.stroke()
  for(let i=1;i<4;i++){const u=i/4.2;rect(c,(-11+21*u)*b-1.5,-22+23*u-2,(-11+21*u)*b+1.5,-22+23*u+2,'#2c2a36',ink,.7)}
  if(flash){torsoPath(c,b);c.fillStyle=rgba('#ffffff',flash*.6);c.fill()}
  c.restore()
  torsoPath(c,b)
  c.strokeStyle=ink;c.lineWidth=2.1;c.stroke()
  // rim lights along the silhouette
  c.beginPath();c.moveTo(-9.4*b,0);c.quadraticCurveTo(-11*b,-8,-13*b,-17);c.quadraticCurveTo(-13.4*b,-22,-8*b,-24)
  c.strokeStyle=rgba(color,local?1:.85);c.lineWidth=local?1.9:1.5;c.stroke()
  c.beginPath();c.moveTo(9.4*b,-1);c.quadraticCurveTo(11*b,-8,13*b,-17)
  c.strokeStyle=rgba(cyan,.7);c.lineWidth=1.1;c.stroke()
  // belt
  rect(c,-9.6*b,-1,9.6*b,3,'#1b1a24',ink,1.3)
  rect(c,-2,-1.5,2.5,3.5,color,ink,1)
  rect(c,5*b,-.5,9*b,6,'#2b2a37',ink,1)
}

function sleeveCols(f,flash){
  const kind=sleeveOf[f.top]||'short'
  const shirt=flash?tone(f.shirt,flash):f.shirt
  if(kind==='none')return [f.skin,f.skin]
  if(kind==='accent')return [f.accent,f.skin]
  if(kind==='long')return [shirt,f.top==='track'?shirt:tone(f.shirt,-.12)]
  return [shirt,f.skin]
}

function arm(c,sh,hd,f,flash,back,color){
  const [el]=joint(sh,hd,15,16,back?-.4:-1,back?1:.35)
  const [up,lo]=sleeveCols(f,flash)
  const k=back?-.28:0
  const u=k?tone(up.startsWith('#')?up:f.shirt,k):up
  const l=k?tone(lo.startsWith('#')?lo:f.shirt,k):lo
  c.beginPath();c.moveTo(sh[0],sh[1]);c.lineTo(el[0],el[1]);c.lineTo(hd[0],hd[1])
  c.strokeStyle=ink;c.lineWidth=9.6;c.stroke()
  seg(c,sh[0],sh[1],el[0],el[1],u,6.6)
  seg(c,el[0],el[1],hd[0],hd[1],l,5.6)
  if(f.detail==='ink'&&l===f.skin){
    const mx=(el[0]+hd[0])/2,my=(el[1]+hd[1])/2
    seg(c,mx-1.5,my-1,mx+1.5,my+1,'#2c3b6b',1.3)
  }
  if(!back)seg(c,sh[0]+1,sh[1]+1,el[0]+1,el[1]-1,rgba('#ffffff',.22),1.2)
  hand(c,hd[0],hd[1],color)
}

function headAt(g,c,p,f,x,y,size,color,local,rot){
  c.save();c.translate(x,y);c.rotate(rot)
  // halo rim: player tone behind, cyan from the front
  ell(c,-1.6,0,size*.4,size*.5,rgba(color,local?.95:.8))
  ell(c,1.4,.5,size*.38,size*.48,rgba(cyan,.55))
  let ok=false
  try{ok=g.head?.(c,p.character,0,0,size,1)}catch{ok=false}
  if(!ok){
    ell(c,0,1,size*.34,size*.44,f.skin,ink,2)
    ell(c,-1,-size*.3,size*.32,size*.16,'#2a1c18')
  }
  c.restore()
}

function ground(c,p,f,color,face,m,feet,dash,fire,t,mz){
  // cast shadow from the overhead neon, long and soft toward lower right
  c.save()
  c.fillStyle=rgba('#05030c',.42)
  c.beginPath();c.ellipse(0,1,17,5.5,0,0,TAU);c.fill()
  c.fillStyle=rgba('#05030c',.2)
  c.beginPath();c.ellipse(12,6,26,6,.35,0,TAU);c.fill()
  // wet-floor reflection: legs and coat streaks mirrored under the feet
  c.globalAlpha=.22
  c.lineCap='round'
  for(const [fx,fy] of feet){
    seg(c,fx*face,2,fx*face*.8,2+16,f.pants,6)
  }
  const sh=f.top==='overall'?f.accent:f.shirt
  c.globalAlpha=.12;c.fillStyle=sh;c.fillRect(-9,14,18,16)
  c.globalAlpha=1
  const gr=c.createLinearGradient(0,2,0,40)
  gr.addColorStop(0,rgba(color,.45));gr.addColorStop(1,rgba(color,0))
  c.fillStyle=gr
  c.fillRect(-13,2,3,36);c.fillRect(10,2,2,30)
  c.fillStyle=rgba(cyan,.18);c.fillRect(-2,3,1.5,22)
  // footfall ripples in the rain sheen
  if(m>.15){
    for(let i=0;i<2;i++){
      const ph=((p.walk/50*TAU+i*PI-PI/2)%TAU+TAU)%TAU/TAU
      if(ph<.45){
        const a=(1-ph/.45)*.4*m,dt=ph*50/205
        const x=(feet[i][0]*face)-p.vx*dt,y=1-p.vy*.74*dt
        c.strokeStyle=rgba('#dff6ff',a);c.lineWidth=1
        c.beginPath();c.ellipse(x,y,3+ph*26,1.2+ph*8,0,0,TAU);c.stroke()
      }
    }
  }
  // muzzle light on the wet floor
  if(fire>.5){
    c.globalCompositeOperation='lighter'
    const r=c.createRadialGradient(mz[0],0,0,mz[0],0,40)
    r.addColorStop(0,rgba('#ffd98a',.45*fire));r.addColorStop(1,rgba(color,0))
    c.fillStyle=r;c.beginPath();c.ellipse(mz[0],2,40,13,0,0,TAU);c.fill()
  }
  c.restore()
}

function flashAt(c,kind,color,fire,t){
  const w=W[kind]||W.pistol,n=w.flash*(.55+fire*.6)
  const flick=.85+.3*Math.sin(t*173)
  c.save();c.translate(49,-4.5)
  c.globalCompositeOperation='lighter'
  const r=c.createRadialGradient(4,0,0,4,0,n*1.5)
  r.addColorStop(0,rgba('#fff6d8',.9));r.addColorStop(.4,rgba('#ffbe45',.55));r.addColorStop(1,rgba(color,0))
  c.fillStyle=r;c.beginPath();c.arc(4,0,n*1.5,0,TAU);c.fill()
  const L=n*flick
  poly(c,[0,-4,L*.55,-n*.55,L*.5,-2,L*1.35,0,L*.5,2,L*.55,n*.55,0,4],rgba('#ffcf4d',.95))
  if(kind==='scatter')poly(c,[2,-3,L*.9,-n*.85,L*.4,0,L*.9,n*.85,2,3],rgba('#ff8a3d',.9))
  poly(c,[0,-2.4,L*.45,-1.2,L*.9,0,L*.45,1.2,0,2.4],'#fffdf2')
  c.restore()
}

function afterimages(c,p,f,color,dash,speed){
  const ux=speed?p.vx/speed:0,uy=speed?p.vy*.74/speed:0
  c.save();c.globalCompositeOperation='lighter'
  for(let i=1;i<=3;i++){
    const o=i*11*dash,a=.32*dash/i
    c.fillStyle=rgba(color,a)
    c.beginPath();c.ellipse(-ux*o,-uy*o-48,12*f.build,22,0,0,TAU);c.fill()
    c.beginPath();c.ellipse(-ux*o,-uy*o-74,11,14,0,0,TAU);c.fill()
  }
  c.lineCap='round'
  for(let i=0;i<5;i++){
    const y=-78+i*16+(i*7%5),l=18+(i*13%17)*dash*1.4
    seg(c,-ux*14-uy*(i-2)*3,y-uy*14,-ux*(14+l),y-uy*(14+l),rgba(i%2?'#ffffff':color,.55*dash),1.6)
  }
  c.restore()
}

function downed(g,c,p,f,color,t){
  c.save()
  c.fillStyle=rgba('#05030c',.45);c.beginPath();c.ellipse(-4,1,44,9,0,0,TAU);c.fill()
  c.globalAlpha=.78
  const face=Math.cos(p.aim)<0?-1:1
  c.scale(face,1);c.translate(36,-6);c.rotate(-PI/2)
  c.scale(1,.9)
  // lying figure: legs, torso, slack arm and head
  leg(c,[-4,-40],[-8,0],f,0,true)
  leg(c,[4,-40],[9,-1],f,0,false)
  c.save();c.translate(0,-40);torso(c,f,.55+.45*f.build,'#6a6a78',0,false,t,p)
  arm(c,[-11,-20],[-17,0],f,0,true,'#6a6a78')
  arm(c,[11,-20],[19,-2],f,0,false,'#6a6a78')
  headAt(g,c,p,f,1,-35,33,'#5a5a66',false,.25)
  c.restore()
  c.restore()
  // slow knocked-out stars
  c.save()
  for(let i=0;i<3;i++){
    const a=t*2.4+i*TAU/3
    ell(c,Math.cos(a)*12-face*4,-14+Math.sin(a)*4,1.7,1.7,i?'#ffe066':color)
  }
  c.restore()
}

// The overhead renderer runs without WebGL. Reuse the street's footfall
// clock and measured inseam, drawing each leg in joined canvas strips.
const motions=new WeakMap(),profiles=new WeakMap()
function profileFor(frame){
  const {image,x,y,w,h}=frame
  if(!profiles.has(image))profiles.set(image,new Map())
  const pages=profiles.get(image),key=x+','+y
  if(!pages.has(key)){
    const page=document.createElement('canvas')
    page.width=w;page.height=h
    const ctx=page.getContext('2d')
    ctx.drawImage(image,x,y,w,h,0,0,w,h)
    pages.set(key,measureLegs(ctx.getImageData(0,0,w,h).data,w,h))
  }
  return pages.get(key)
}
function carryFigure(c,pose,p,tick,color){
  const {frame,dir,view}=pose
  const {image,x,y,w,h,scale,anchor}=frame
  const height=94*scale,width=height*w/h
  const m=locomotion(p,tick,motions.get(p))
  motions.set(p,m)
  const {cut,split,feet}=profileFor(frame),seam=1-cut
  const bob=m.amount*(2.2+1.7*Math.cos(m.phase*TAU*2))
  const low=lowReady(p,tick)
  for(let i=0;i<2;i++){
    const u=i?split:0,dw=i?1-split:split
    const foot=stepPose(m,dir<0?1-i:i,m.ux,m.uy)
    // Pull the wide resting stance in underneath the moving pelvis.
    const spread=view==='aimSide'?(m.skate?11:7):10
    const base=(split-feet[i].ankle)*width+(i?spread:-spread)
    const dx=m.amount*(.8*base+foot.x*dir),dy=m.amount*(.74*foot.z-foot.lift)
    const bend=view==='aimSide'?foot.lift*.42*m.amount:0
    function segment(a,b,x1,y1,x2,y2){
      const length=(b-a)*height
      c.save()
      c.translate(x1,(a-1)*height+y1)
      c.transform(1,0,(x2-x1)/length,1+(y2-y1)/length,0,0)
      c.drawImage(image,x+u*w,y+a*h,dw*w,(b-a)*h,(u-anchor)*width,0,dw*width,length+.25)
      c.restore()
    }
    // Ease through the knee, then leave the foot rigid.
    const offset=u=>dx*u+4*u*(1-u)*bend
    const level=u=>bob+(dy-bob)*u
    const joint=u=>seam+cut*.85*u
    for(let j=0;j<5;j++){
      const a=j/5,b=(j+1)/5
      segment(joint(a),joint(b),offset(a),level(a),offset(b),level(b))
    }
    segment(joint(1),1,dx,dy,dx,dy)
  }
  c.translate(0,bob)
  const bend=view==='aimSide' ? .32*low : 0
  // Pivot at the back of the belt so the waist overlaps both thighs.
  const pivot=(split-anchor)*width-15
  c.translate(pivot,-height*cut);c.rotate(bend);c.translate(-pivot,height*cut)
  c.drawImage(image,x,y,w,h*seam,-width*anchor,-height,width,height*seam+.3)
  if(view==='aim'&&low>.08){
    const [u,v]=grip(p.character)
    c.translate((u-anchor)*width,(v-1)*height)
    c.rotate(1.78);c.scale(.46*low,.5)
    gun(c,W[p.weapon]?p.weapon:'pistol',color)
  }
}

function paintFigure(c,pose,r,p,tick,color){
  const {image,x,y,w,h,scale,anchor}=pose.frame
  const height=94*scale,width=height*w/h
  c.save()
  if(r){
    c.translate(r.slide,-r.lift)
    if(pose.action==='hit'){
      c.translate(0,-height*.45*Math.cos(r.angle))
      c.rotate(-r.angle)
      c.translate(0,height*.45)
    }else if(r.airborne)c.rotate(-r.angle)
    else if(!r.landed)c.rotate(r.roll*.46)
  }
  c.scale(pose.dir,1)
  if(p?.alive&&pose.action===pose.view)carryFigure(c,pose,p,tick,color)
  else c.drawImage(image,x,y,w,h,-width*anchor,-height,width,height)
  c.restore()
}

export function drawActor(g,p,t,color='#ff3d7f',local=false,tick=Math.round(t*60)){
  const c=g.ctx,f=costume(p.character)
  c.save()
  c.lineJoin='round';c.lineCap='round'
  const cos=Math.cos(p.aim),ay=Math.sin(p.aim)
  const r=t?reaction(p,tick,0,1):null
  const pose=shootingPose(p,ay,cos,t,p.alive?1-p.hurt/10:1,null,!g.preview&&g.me!=null,r)
  if(!p.alive){
    if(pose)paintFigure(c,pose,r)
    else downed(g,c,p,f,color,t)
    c.restore();return
  }

  const face=cos<0?-1:1,ax=Math.abs(cos)
  const speed=Math.hypot(p.vx||0,p.vy||0),m=Math.min(1,speed/205)
  const dash=Math.max(0,Math.min(1,(p.dash||0)/10))
  const hurt=Math.max(0,Math.min(1,(p.hurt||0)/10))
  const fire=Math.max(0,Math.min(1,(p.fire||0)/6))
  const kind=W[p.weapon]?p.weapon:'pistol',wp=W[kind]
  const b=.74+.36*f.build

  // gait in the mirrored frame (+x = facing)
  const fx=speed?(p.vx*face)/speed:0,fy=speed?p.vy/speed:0
  const dirx=fx<-.2?-1:1
  const phi=(p.walk||0)/50*TAU
  const stride=(6+8*m)*(.35+.65*Math.abs(fx))
  const bob=-Math.abs(Math.sin(phi))*3.4*m+(1-m)*Math.sin(t*3.1+p.index)*.8
  const lean=(fx*m*.13+dash*.18*(fx>=0?1:-1))-hurt*.12
  const feet=[]
  for(let i=0;i<2;i++){
    const ph=phi+i*PI,base=i?7:-6
    const swing=Math.sin(ph)*stride*dirx
    const lift=Math.max(0,Math.cos(ph))*9*m
    feet.push([base*.9+swing,(i?0:-1.5)+Math.sin(ph)*fy*4*m-lift])
  }

  // weapon frame
  const L=Math.hypot(ax*48,ay*35)||1,th=Math.atan2(ay*35,ax*48),k=L/48
  const kick=fire*fire*wp.kick
  const thr=th-kick*.22+lowReady(p,tick)*ax*.44
  const ox=-Math.cos(th)*kick*6,oy=-38-Math.sin(th)*kick*6
  const ct=Math.cos(thr),st=Math.sin(thr)
  const gp=(x,y)=>[ox+ct*x*k-st*y,oy+st*x*k+ct*y]
  const mz=gp(48,0)

  ground(c,p,f,color,face,m,feet,dash,fire,t,[mz[0]*face,mz[1]])
  if(dash>.05)afterimages(c,p,f,color,dash,speed)

  // shield bubble behind
  const sh=Math.min(1,(p.shield||0)/50)
  if(sh>0){
    c.save();c.globalCompositeOperation='lighter'
    c.strokeStyle=rgba(cyan,.06+.08*sh);c.lineWidth=4
    c.beginPath();c.ellipse(0,-46,27,50,0,PI*1.1,PI*1.9);c.stroke()
    c.restore()
  }

  if(!pose&&hurt>0)c.translate(Math.sin(t*95)*2.2*hurt,0)
  const flash=hurt>.35&&((t*30|0)%2===0)?.55*hurt:0
  if(pose){
    paintFigure(c,pose,r,p,tick,color)
    c.scale(face,1)
    if(fire>.55&&pose.action===pose.view){
      const frame=pose.frame,h=94*frame.scale,w=h*frame.w/frame.h
      const [u,v]=frame.muzzle||(pose.view==='aim'?grip(p.character):[.975,.19])
      c.save();c.translate((u-frame.anchor)*w*face*pose.dir,(v-1)*h);c.rotate(thr);c.translate(-49,4.5)
      flashAt(c,kind,color,fire,t)
      c.restore()
    }
  }else{
    c.scale(face,1)

    // body frame helpers
    const hipY=-40+bob,cl=Math.cos(lean),sl=Math.sin(lean)
    const bp=(x,y)=>[x*cl-y*sl,hipY+x*sl+y*cl]
    const backSh=bp(-11*b,-19.5),frontSh=bp(11.5*b,-19)
    const rearH=gp(wp.rear,6),frontH=gp(wp.front,kind==='pistol'?7:6)
    const up=ay<-.3

    // legs (back first)
    leg(c,bp(-5,0),feet[0],f,flash,true)
    // pelvis
    c.save();c.translate(0,hipY);c.rotate(lean)
    poly(c,[-9.5*b,0,9.5*b,0,10*b,8,1,9,-10*b,8],flash?tone(f.pants,flash):f.pants,ink,1.8)
    c.restore()
    leg(c,bp(5,0),feet[1],f,flash,false)

    const drawGun=()=>{
      c.save();c.translate(ox,oy);c.rotate(thr);c.scale(k,1);c.translate(0,4)
      gun(c,kind,color)
      // glowing accent rim on the receiver
      seg(c,14,4.5,34,4.5,rgba(wp.glow,.55),1)
      if(fire>.55)flashAt(c,kind,color,fire,t)
      c.restore()
    }
    const drawBody=()=>{
      c.save();c.translate(0,hipY);c.rotate(lean)
      // hood bunched behind the neck
      if(f.top==='hood')ell(c,0,-25,11*b,5.5,tone(f.shirt,-.2),ink,1.6)
      torso(c,f,b,color,flash,local,t,p)
      rect(c,-3,-29,3,-23,f.skin,ink,1.4)
      c.restore()
    }
    const drawHead=()=>{
      const hp=bp(1+ax*1.2,-36)
      headAt(g,c,p,f,hp[0],hp[1]+(fire>.6?-.6:0),38,color,local,lean*.6+ay*.1-hurt*.2)
    }

    // the trigger hand is the near arm; the far arm reaches the foregrip
    arm(c,backSh,frontH,f,flash,true,color)
    if(up){
      drawGun()
      drawBody()
      arm(c,frontSh,rearH,f,flash,false,color)
      drawHead()
    }else{
      drawBody()
      drawHead()
      drawGun()
      arm(c,frontSh,rearH,f,flash,false,color)
    }
  }

  // ejected casing
  if(fire>.05&&fire<.95){
    const u=1-fire,e=gp(22,-4)
    const x=e[0]-6*u-4,y=e[1]-16*u+30*u*u
    c.save();c.translate(x,y);c.rotate(u*9)
    rect(c,-1.6,-.8,1.6,.8,kind==='scatter'?'#e2453a':brass)
    c.restore()
  }

  // shield front arc
  if(sh>0){
    c.save();c.globalCompositeOperation='lighter'
    const s=.5+.5*Math.sin(t*6+p.index)
    c.strokeStyle=rgba(cyan,.25+.3*sh*s);c.lineWidth=1.4
    c.beginPath();c.ellipse(0,-46,27,50,0,-.2,PI*.95);c.stroke()
    for(let i=0;i<4;i++){
      const a=t*1.7+i*TAU/4,yy=-44+Math.sin(a)*50
      if(Math.cos(a)>0)seg(c,-25*Math.cos(Math.asin(Math.max(-1,Math.min(1,(yy+46)/50)))),yy,-19,yy,rgba('#ffffff',.25*sh),1)
    }
    c.restore()
  }

  // impact sparks
  if(hurt>.2&&t){
    c.save();c.globalCompositeOperation='lighter'
    if(r)c.translate(r.x,50-r.height)
    for(let i=0;i<5;i++){
      const a=i*1.26+p.index,r=8+(1-hurt)*18
      seg(c,Math.cos(a)*r*.5,-50+Math.sin(a)*r*.5,Math.cos(a)*r,-50+Math.sin(a)*r,rgba(i%2?'#ffffff':r?.shield?'#64efff':'#ffaf43',hurt),1.8)
    }
    c.restore()
  }
  c.restore()
}
