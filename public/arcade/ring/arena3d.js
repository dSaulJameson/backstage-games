// World-space wrestling bowl. The renderer owns the camera, fighters and key lights.
// All painted surfaces and the hardware batches are built once per arena.
import {star,rect,shape,oval,grad,glow,white,gold} from './art.js'

const pi=Math.PI,tau=2*pi,cos=Math.cos,sin=Math.sin
const red='#ff234e',blue='#18cfff',night='#080c21'
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
function generator(){
  let state=839
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
}
function surface(w,h){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  return canvas.getContext('2d')
}
function title(c,label,x,y,w,h,fill,outline=0){
  c.save()
  c.textAlign='center';c.textBaseline='middle'
  c.translate(x,y);c.transform(1,0,-.14,1,0,0)
  c.font=h+'px Anton, Impact, sans-serif'
  if(outline){
    c.lineWidth=outline;c.strokeStyle=night;c.lineJoin='round'
    c.strokeText(label,0,0,w)
  }
  c.fillStyle=fill;c.fillText(label,0,0,w)
  c.restore()
}
function canvasMat(){
  const c=surface(1536,1536),rand=generator()
  const light=c.createRadialGradient(750,640,100,768,768,1040)
  for(const [at,color] of [[0,'#d1dbed'],[.55,'#9aafcd'],[.79,'#7085aa'],[1,'#272949']])light.addColorStop(at,color)
  rect(c,0,0,1536,1536,light)
  for(const d of [-1,1]){
    c.save();c.translate(768,768);c.scale(d,1)
    const shade=d<0?red:blue
    glow(c,767,70,705,shade+'8c')
    shape(c,[765,-761,612,-761,697,-38,611,108,714,760,768,760],shade+'80')
    for(let k=0;k<11;k++){
      const i=k*13
      shape(c,[767,-700+i,576,231+i,697,-90+i,767,-488+i],shade+'22')
      shape(c,[767,738-i,538,39-i,684,371-i,767,543-i],'#18284338')
    }
    for(const z of [-607,607])glow(c,608,z,383,'#1118339c')
    c.restore()
  }
  // Painted championship seal with cut metal lettering and a distressed print.
  c.save();c.translate(768,765);c.scale(.95,1.13)
  oval(c,0,0,362,362,'#182342','#e1e6eb',8)
  oval(c,0,0,327,327,'#203354','#92a3be',4)
  for(let i=0;i<84;i++){
    const a=i*tau/84
    c.save();c.rotate(a)
    rect(c,-9,336,17,15,i<42?blue:red)
    shape(c,[-11,317,10,317,0,75],'#18264480')
    c.restore()
  }
  for(let i=-2;i<=2;i++)star(c,86*i,-217+13*i*i,i===0?39:26,gold)
  for(const d of [-1,1])for(let i=0;i<3;i++){
    const x=416-i*32,y=-89+73*i
    shape(c,[d*257,y,d*x,y-25,d*(x-24),y+26,d*248,y+37],d<0?'#e23459':'#37bcf6',night,5)
  }
  title(c,'THE LAST',12,-72,627,154,grad(c,-150,142,'#fffdf3','#bed0e8'),19)
  title(c,'LAUGH',-5,78,643,198,grad(c,0,160,'#ffe891','#f4951b'),19)
  title(c,'BACKSTAGE  GAMES',0,217,334,45,'#c7d7ec',5)
  c.restore()
  rect(c,0,0,1536,1536,'#8599c42e')
  // Long panels of woven canvas, edge tension and chalk scuffs.
  for(let i=0;i<1800;i++){
    const x=rand()*1536,y=rand()*1536
    rect(c,x,y,1+rand()*13,rand()*3,rand()>.44?'#0c15391a':'#ffffff21')
  }
  for(let i=1;i<4;i++){
    rect(c,384*i,0,2,1536,'#10113438')
    rect(c,384*i+2,0,2,1536,'#ffffff48')
  }
  for(let n=0;n<4;n++){
    c.translate(1536,0);c.rotate(pi/2)
    rect(c,0,0,1536,133,grad(c,0,133,'#0b133881','#18244900'))
    rect(c,14,14,1508,5,'#dae5ff9e')
    for(let x=22;x<1515;x+=11)rect(c,x,23,7,1,'#f1f0f0be')
    for(let x=0;x<1536;x+=17)shape(c,[x,0,x+rand()*76-38,rand()*100,x+8,0],'#16154018')
  }
  return c.canvas
}
function ribbon(){
  const c=surface(1024,128)
  rect(c,0,0,1024,128,night)
  for(const d of [-1,1]){
    c.save();c.translate(512,64);c.scale(d,1)
    glow(c,430,0,352,(d<0?red:blue)+'ae')
    for(let k=0;k<6;k++){
      const x=295+k*39
      shape(c,[x,-47,x-33,0,x,47,x+20,47,x-13,0,x+20,-47],d<0?red:blue)
    }
    rect(c,0,-62,512,5,d<0?red:blue)
    rect(c,0,57,512,5,d<0?red:blue)
    c.restore()
  }
  title(c,'THE LAST',387,67,249,75,white)
  title(c,'LAUGH',628,67,209,75,gold)
  for(let y=0;y<128;y+=4)rect(c,0,y,1024,1,'#0205195f')
  return c.canvas
}
function bleachers(img){
  const c=surface(2048,1024)
  // Wrap the centre seats across the hard camera and mirror the wings at
  // the side aisles. The same bowl remains visible during corner shots.
  if(img?.naturalWidth){
    c.drawImage(img,0,0,2048,1024)
    rect(c,0,0,2048,1024,grad(c,0,1024,'#04002217','#05091f6b','#0e123095'))
  }else{
    const rand=generator()
    rect(c,0,0,2048,1024,'#0c1027')
    const tones=['#ba7950','#935946','#dfa783','#703e2e','#b6664d']
    const tees=['#2e385d','#562c5c','#516687','#681f3d','#213559','#171937']
    const pick=a=>a[Math.floor(rand()*a.length)]
    c.lineCap='round'
    for(let y=165;y<920;y+=y*.064){
      const size=y*.016
      for(let x=0;x<2070;x+=size*3.4){
        const tint=x<1024?'#f74175':'#50d5f5'
        const skin=pick(tones),shirt=pick(tees),arm=rand()
        c.save()
        c.translate(x+size*rand(),y+size*1.25*(rand()-.5))
        c.scale(size,size)
        c.rotate((rand()-.5)*.43)
        oval(c,0,2.47,1.79,1.87,shirt)
        if(arm<.47)for(const d of [-1,1]){
          if(arm>.19&&d===1)continue
          const hand=d*(1.13+rand()*1.35),top=-1.1-rand()*1.66
          c.beginPath();c.moveTo(1.21*d,1.67)
          c.lineTo(2.04*d,.18);c.lineTo(hand,top)
          c.lineWidth=.48;c.strokeStyle=skin;c.stroke()
          oval(c,hand,top,.4,.45,skin)
        }
        oval(c,0,.51,.55,.81,skin)
        oval(c,0,-.13,.84,1.12,skin)
        oval(c,0,-.75,.93,.58,'#171127')
        if(rand()<.27)rect(c,-1,-.67,2,.34,shirt)
        rect(c,-.68,-.22,1.36,.22,'#24162f')
        oval(c,0,.37,.27,.12+rand()*.22,'#180c24')
        shape(c,[-.53,-1.19,-.94,-.85,-.8,.1,-.62,-.69],tint)
        if(rand()<.31)star(c,0,2.04,.49,'#a69eb9')
        c.restore()
      }
    }
    rect(c,0,0,2048,1024,'#070a26a1')
    for(const side of [0,2048])glow(c,side,300,930,side?'#159ad864':'#e911455c')
  }
  return c.canvas
}

function marquee(c,pair,g){
  rect(c,0,0,768,256,'#131530')
  for(const side of [-1,1]){
    c.save();c.translate(384,0);c.scale(-side,1)
    const hue=side<0?red:blue
    glow(c,-228,185,330,hue)
    for(let i=0;i<8;i++){
      const x=-435+i*54
      shape(c,[x,256,x+135,0,x+165,0,x+30,256],hue+'4d')
    }
    const id=pair?.[side<0?0:1]?.character
    if(id&&!g.bust?.(c,id,-193,330,320,1)){
      c.restore()
      // A release without portrait cards still has a complete marquee.
      return marquee(c)
    }
    c.restore()
  }
  if(pair)title(c,'VS',384,139,127,102,gold,14)
  else title(c,'THE LAST LAUGH',384,140,631,101,white,14)
  for(let y=0;y<256;y+=4)rect(c,0,y,768,1.5,'#03062088')
}

// A few instanced primitive batches keep the trusses, fittings and rails
// independent of object count in the renderer.
function hardware(T,root){
  const unit=new T.Object3D(),up=new T.Vector3(0,1,0),v=new T.Vector3()
  const parts=new Map(),color=new T.Color()
  function add(type,material,tint){
    if(!parts.has(material))parts.set(material,{})
    const set=parts.get(material)
    unit.updateMatrix()
    ;(set[type]??=[]).push([unit.matrix.clone(),tint])
  }
  function box(m,tint,x,y,z,w,h,d,angle=0){
    unit.position.set(x,y,z);unit.rotation.set(0,angle,0);unit.scale.set(w,h,d)
    add('box',m,tint)
  }
  function bar(m,tint,a,b,r){
    unit.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
    v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    unit.scale.set(r,v.length(),r)
    unit.quaternion.setFromUnitVectors(up,v.normalize())
    add('tube',m,tint)
  }
  function finish(){
    const base={tube:new T.CylinderGeometry(1,1,1,12),box:new T.BoxGeometry()}
    for(const [m,set] of parts)for(const [type,group] of Object.entries(set)){
      const batch=new T.InstancedMesh(base[type],m,group.length)
      for(const [k,[matrix,tint]] of group.entries()){
        batch.setMatrixAt(k,matrix)
        batch.setColorAt(k,color.set(tint))
      }
      root.add(batch)
    }
    parts.clear()
  }
  return {box,bar,finish}
}

// Radius measured from the ring centre, with a zero azimuth on the ramp.
function bowl(T,radius,y,height,halfAngle,material){
  const coords=[],uv=[],faces=[],steps=96
  for(let i=0;i<=steps;i++){
    const a=halfAngle*(2*i/steps-1)
    for(const k of [0,1]){
      coords.push(radius*sin(a),y+height*k,-radius*cos(a))
      uv.push(i/steps,k)
    }
    const j=2*i
    if(i)faces.push(j-2,j,j-1,j-1,j,j+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(faces)
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return new T.Mesh(geometry,material)
}
function lightMap(type){
  const c=surface(256,256)
  if(type==='beam'){
    for(let y=0;y<256;y++){
      const r=13+.45*y,g=c.createLinearGradient(128-r,0,128+r,0)
      for(const [i,color] of [[0,'#ffffff00'],[.21,'#ffffffb5'],[.5,'#ffffffff'],[.79,'#ffffffb5'],[1,'#ffffff00']])g.addColorStop(i,color)
      c.globalAlpha=(1-y/256)**1.9
      rect(c,0,y,256,1,g)
    }
  }else{
    const g=c.createRadialGradient(128,128,1,128,128,128)
    for(const [at,color] of [[0,'#ffffff'],[.06,'#ffffffed'],[.18,'#ffffff8d'],[.44,'#ffffff37'],[1,'#ffffff00']])g.addColorStop(at,color)
    rect(c,0,0,256,256,g)
    c.translate(128,128)
    for(let i=0;i<2;i++){
      c.scale(1,.029);glow(c,0,0,128,'#ffffff');c.scale(1,1/.029)
      c.rotate(pi/2)
    }
  }
  return c.canvas
}
function flashes(T,texture){
  const rand=generator(),p=[],phases=[]
  for(let i=0;i<250;i++){
    const a=rand()*4.64-2.32,r=11.65
    p.push(r*sin(a),rand()*6+.25,-r*cos(a))
    phases.push(rand()*20)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('phase',new T.Float32BufferAttribute(phases,1))
  const material=new T.ShaderMaterial({
    uniforms:{clock:{value:0},energy:{value:0},map:{value:texture}},
    vertexShader:`
      uniform float clock,energy;
      attribute float phase;
      varying float alpha;
      void main(){
        vec4 center=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*center;
        float flicker=sin(phase*17.+clock*(2.2+fract(phase)*1.8));
        alpha=.05+.83*smoothstep(.986,1.,flicker)
          +energy*smoothstep(.64,1.,flicker);
        gl_PointSize=clamp((110.+alpha*620.)/max(1.,-center.z),2.,64.);
      }`,
    fragmentShader:`
      varying float alpha;
      uniform sampler2D map;
      void main(){gl_FragColor=vec4(.79,.9,1.,alpha*texture2D(map,gl_PointCoord).a);}`,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false
  })
  return new T.Points(geo,material)
}

// The two side banks store their own segment matrices. Pull the cable
// towards a runner, let the displacement travel away from contact, then
// damp it at the two immovable turnbuckles. Do no buffer work at rest.
function sideRopes(T,root,material){
  const count=12,span=8.72
  const ropes=new T.InstancedMesh(new T.CylinderGeometry(.033,.033,1,10),material,6*count)
  const unit=new T.Object3D(),up=new T.Vector3(0,1,0),dir=new T.Vector3()
  const prev=new T.Vector3(),point=new T.Vector3()
  const colors=[blue,white,red].map(c=>new T.Color(c))
  for(let i=0;i<ropes.count;i++)ropes.setColorAt(i,colors[Math.floor(i/count)%3])
  root.add(ropes)
  ropes.frustumCulled=false
  let active=true
  return state=>{
    const hits=reduced?.matches?[]:(state?.effects||[]).filter(e=>
      e.style==='rebound'&&Math.abs(e.x)>402||e.style==='hit'&&e.word)
    const winding=!reduced?.matches&&state?.players?.find(p=>p.action==='ropes'&&Math.abs(p.x)>392)
    if(!active&&!winding&&!hits.length)return
    active=!!(hits.length||winding)
    let index=0
    for(const sign of [-1,1])for(let i=0;i<3;i++){
      for(let j=0;j<=count;j++){
        const u=j/count,z=(u-.5)*span,pin=sin(pi*u)
        let dx=0,dy=0
        if(winding&&winding.x*sign>0){
          const pull=(Math.abs(winding.x)-392)/53
          dx=.37*pull*pull*Math.exp(-.54*Math.abs(z-winding.z*.014))
        }
        for(const e of hits){
          if(e.style==='rebound'){
            if(e.x*sign<0)continue
            const d=Math.abs(z-e.z*.014)
            const t=e.life
            dx+=.39*cos((21+i*2)*t)*Math.exp(-5.9*t-.62*Math.abs(d-t*8))
            dy+=.068*sin(36*t-d)*Math.exp(-3.6*t)
          }else{
            dy+=.054*sin(43*e.life-z*1.45+i)*Math.exp(-4.7*e.life)
          }
        }
        point.set(sign*(5+pin*dx),.54+i*.59+pin*(dy-.062),z)
        if(j){
          dir.subVectors(point,prev)
          unit.position.addVectors(point,prev).multiplyScalar(.5)
          unit.scale.y=dir.length()+.004
          unit.quaternion.setFromUnitVectors(up,dir.normalize())
          unit.updateMatrix()
          ropes.setMatrixAt(index++,unit.matrix)
        }
        prev.copy(point)
      }
    }
    ropes.instanceMatrix.needsUpdate=true
  }
}

// Project the moving banks onto the canvas in world space. A separate
// receiver just above this layer darkens both the print and the light.
function wash(T,root){
  const material=new T.ShaderMaterial({
    uniforms:{phase:{value:0},energy:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 p;
      uniform float phase,energy;
      void main(){
        vec2 h=vec2(abs(p.x),p.y);
        float x=h.x-.74-.18*h.y-.08*sin(phase+p.x);
        float banks=exp(-19.*x*x-1.7*h.y*h.y);
        float rim=smoothstep(.55,1.,h.x);
        float pool=banks*.12+rim*.18;
        vec3 hue=mix(vec3(1.,.07,.23),vec3(.03,.62,1.),smoothstep(-.12,.12,p.x));
        float gobo=smoothstep(.77,1.,sin(x*34.+phase*4.-h.y*7.));
        float white=.16*energy*exp(-2.*dot(p,p));
        gl_FragColor=vec4(hue*pool*(1.+.36*gobo+.7*energy)+white,1.);
      }`
  })
  const surface=new T.Mesh(new T.PlaneGeometry(10,10),material)
  surface.position.y=.006
  surface.rotation.x=-pi/2
  surface.renderOrder=-1
  root.add(surface)
  return (t,energy)=>{
    material.uniforms.phase.value=t*.83
    material.uniforms.energy.value=energy
  }
}

export function createArena(T,scene,standsImage){
  const root=new T.Group()
  root.name='The Last Laugh / house'
  scene.add(root)
  const {box,bar,finish}=hardware(T,root)
  const flat=options=>new T.MeshBasicMaterial({toneMapped:false,...options})
  const map=(canvas,repeat=1)=>{
    const t=new T.CanvasTexture(canvas)
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
    if(repeat!==1){t.wrapS=T.RepeatWrapping;t.repeat.x=repeat}
    return t
  }
  function panel(material,x,y,z,w,h,angle=0,tilt=0){
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),material)
    plane.position.set(x,y,z)
    plane.rotation.set(tilt,angle,0,'YXZ')
    root.add(plane)
    return plane
  }
  const solid=new T.MeshStandardMaterial({roughness:.56,metalness:.34})
  const lit=flat({fog:false}),black='#131326',steel='#8893b6'
  const skirt=map(ribbon())
  const cloth=map(canvasMat())
  const mat=panel(flat({map:cloth}),0,0,0,10.08,10.08,0,-pi/2)
  mat.receiveShadow=true
  box(solid,black,0,-.625,0,10.11,1.24,10.11)
  box(solid,'#151831',0,-1.42,0,38,.2,38)
  const skirtMat=flat({map:skirt})
  for(let i=0;i<4;i++){
    const a=i*pi/2
    panel(skirtMat,sin(a)*5.06,-.64,cos(a)*5.06,10.08,1.12,a)
  }
  const front=flat({transparent:true,opacity:.18,depthWrite:false})
  const badge=surface(128,128)
  star(badge,64,64,57,white)
  const badgeMat=flat({map:map(badge.canvas),alphaTest:.5})
  for(const x of [-5,5])for(const z of [-5,5]){
    const sx=x/5,sz=z/5
    const corner=sx===sz?blue:red
    bar(solid,black,[x,-1.24,z],[x,2.01,z],.151)
    bar(solid,steel,[x,1.93,z],[x,2.06,z],.153)
    bar(lit,corner,[x,1.958,z],[x,2.01,z],.156)
    // Narrow chrome lips edge the top of each padded steel upright.
    bar(solid,steel,[x,1.9,z],[x,1.932,z],.161)
    bar(solid,steel,[x,2.037,z],[x,2.068,z],.158)
    for(let i=0;i<3;i++){
      const h=.54+i*.59,yaw=Math.atan2(-sx,-sz)
      const u=x-sx*.197,v=z-sz*.197
      box(solid,black,u,h,v,.54,.401,.339,yaw)
      for(const dh of [-.127,.127]){
        bar(solid,steel,[x,h+dh-.016,z],[x,h+dh+.016,z],.16)
        box(solid,'#37415a',u,h+dh,v,.548,.026,.345,yaw)
      }
      box(solid,corner,u-sx*.057,h,v-sz*.057,.474,.361,.282,yaw)
      for(const d of [-1,1])box(lit,corner,u-sx*.15,h+d*.151,v-sz*.15,.439,.014,.047,yaw)
      panel(badgeMat,u-sx*.164,h,v-sz*.164,.22,.22,yaw)
      for(const axis of [0,2]){
        const start=[x,h,z],end=start.slice(),d=axis===0?sx:sz
        start[axis]-=d*.19;end[axis]-=d*.57
        bar(solid,black,start,end,.063)
        start[axis]=end[axis];end[axis]-=d*.09
        bar(solid,steel,start,end,.045)
        // Ferrules and white lock bands at the ends of the vinyl jacket.
        start[axis]=end[axis];end[axis]-=d*.082
        bar(solid,black,start,end,.051)
        start[axis]=end[axis];end[axis]-=d*.018
        bar(lit,white,start,end,.043)
      }
    }
  }
  for(const i of [0,1,2]){
    const h=.54+i*.59,tint=[blue,white,red][i]
    for(const d of [-5,5]){
      const m=d>0?front:solid
      // Rope tension drops slightly at midspan. The near set stays translucent.
      const point=k=>[-4.36+k*1.09,h-.062*sin(k*pi/8),d]
      for(let k=0;k<8;k++){
        const a=point(k),b=point(k+1)
        bar(m,tint,a,b,d>0?.021:.033)
      }
    }
  }

  // The gallery, illuminated guardrail and suspended video wall each have
  // their own depth, so camera movement reveals several layers of parallax.
  const fans=map(bleachers(standsImage),2.22)
  fans.wrapS=T.MirroredRepeatWrapping;fans.offset.x=-.61
  root.add(bowl(T,12,-5.49,14.5,2.55,flat({map:fans})))
  const rail=skirt.clone()
  rail.wrapS=T.RepeatWrapping;rail.repeat.x=7;rail.offset.x=.01
  root.add(bowl(T,9.13,-1.32,1.37,2.41,flat({map:rail,color:0xa7aad5})))
  const fascia=skirt.clone()
  fascia.wrapS=T.RepeatWrapping;fascia.repeat.x=10
  root.add(bowl(T,11.6,6.17,.64,2.51,flat({map:fascia})))
  const board=surface(768,256)
  marquee(board)
  const display=map(board.canvas)
  // Lower the screen for the steeper multiplayer camera. It remains
  // physically attached to the rig instead of following every camera pan.
  const screen=new T.Group()
  root.add(screen)
  {
    const {box,bar,finish}=hardware(T,screen)
    const screenY=2.03
    box(solid,black,0,screenY,-9.93,4.9,1.79,.39)
    box(lit,'#efb848',0,screenY,-9.71,4.78,1.67,.04)
    screen.add(panel(flat({map:display,color:0xededff}),0,screenY,-9.67,4.7,1.57))
    for(const d of [-1,1]){
      const tint=d<0?red:blue
      for(let i=0;i<6;i++){
        const x=d*(2.57+i*.146),h=1.48-i*.182
        box(solid,black,x,screenY,-9.81,.146,h,.243)
        box(lit,tint,x,screenY,-9.659,.073,h-.1,.04)
      }
      for(const x of [1.65,1.95])bar(solid,steel,[x*d,screenY+.88,-9.91],[x*d,10.3,-9.91],.043)
    }
    finish()
  }

  // A box truss with alternating webbing, banks of lamps, and drifting
  // hazers. Keep the shafts behind the performers rather than on the HUD.
  for(const y of [6.21,6.69])for(const z of [-7.55,-7.92])
    bar(solid,steel,[-9,y,z],[9,y,z],.041)
  for(let i=0;i<36;i++){
    const x=-9+i*.5,y=i%2?6.21:6.69
    bar(solid,steel,[x,y,-7.55],[x+.5,12.9-y,-7.55],.022)
    bar(solid,black,[x,y,-7.55],[x,y,-7.92],.028)
  }
  const flare=map(lightMap('flare')),beam=map(lightMap('beam'))
  const haze=flat({map:beam,fog:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  haze.forceSinglePass=true
  const bloom=flat({map:flare,fog:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  bloom.forceSinglePass=true
  const cones=new T.InstancedMesh(new T.PlaneGeometry(1,1).translate(0,-.5,0),haze,8)
  const halos=new T.InstancedMesh(new T.PlaneGeometry(1,1),bloom,8)
  const lens=new T.Object3D(),sources=[]
  cones.frustumCulled=halos.frustumCulled=false
  for(const d of [-1,1])for(let k=0;k<4;k++){
    const tint=d<0?'#ff2853':'#30bfff'
    const x=d*[1.58,4.52,7.76,8.5][k],y=[5.86,2.25,2.06,3.9][k],z=[-7.51,-8.47,-5.95,-2][k]
    const i=sources.length
    sources.push({x,y,z,d,k})
    box(solid,black,x,y,z,1.44,.32,.42)
    for(let j=-2;j<=2;j++){
      const u=x+j*.265
      bar(solid,steel,[u,y,z+.18],[u,y-.05,z+.28],.122)
      bar(lit,k===0?white:tint,[u,y-.05,z+.28],[u,y-.07,z+.31],.11)
      bar(lit,white,[u,y-.07,z+.31],[u,y-.09,z+.34],.082)
    }
    lens.position.set(x,y-.08,z+.37)
    lens.scale.set(5.3,2.32,1);lens.updateMatrix()
    halos.setMatrixAt(i,lens.matrix)
    halos.setColorAt(i,new T.Color(k===0?'#dbc7ff':tint))
    cones.setColorAt(i,new T.Color(k===0?'#a5b2ff':tint))
  }
  const react=sideRopes(T,root,solid),lightCanvas=wash(T,root)
  const crowd=flashes(T,flare)
  root.add(halos,cones,crowd)
  finish()
  let pairing=''
  function update(t,energy=0,state,graphic){
    if(reduced?.matches){t=0;energy=0}
    if(state?.players?.length>1&&graphic){
      const players=state.players
      screen.position.y=players.length>2?-1.25:0
      // Keep the far display behind the action and away from close-ups.
      screen.scale.setScalar(.82)
      const lead=players.length===2?players[0]:
        players.find(p=>p.action==='pin'||p.action==='toss'||p.action==='clutch')||
        players[Math.floor(Math.abs(t)/6)%players.length]
      const rival=players[lead.other??(lead.index+1)%players.length]
      const key=lead.character+'|'+rival.character
      if(key!==pairing){
        marquee(board,[lead,rival],graphic)
        display.needsUpdate=true;pairing=key
      }
    }
    react(state);lightCanvas(t,energy)
    crowd.material.uniforms.clock.value=t
    crowd.material.uniforms.energy.value=energy
    haze.opacity=.47+.37*energy
    bloom.opacity=1+.34*energy
    for(let i=0;i<sources.length;i++){
      const {x,y,z,d,k}=sources[i]
      lens.position.set(x,y-.1,z+.29)
      lens.rotation.z=-d*(.18+.29*sin(t*.93+k*1.75))+.08*sin(t*1.2)
      lens.scale.set(4.9+energy,4.8,1)
      lens.updateMatrix();cones.setMatrixAt(i,lens.matrix)
    }
    cones.instanceMatrix.needsUpdate=true
  }
  update(0)
  function dispose(){
    root.removeFromParent()
    const owned=new Set([flare])
    root.traverse(o=>{
      if(!o.material)return
      if(o.isInstancedMesh)o.dispose()
      owned.add(o.geometry);owned.add(o.material)
      if(o.material.map)owned.add(o.material.map)
    })
    for(const item of owned)item.dispose()
    root.clear()
  }
  return {update,dispose}
}
