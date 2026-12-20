import * as T from './vendor/three.module.min.js'

const PI=Math.PI
const sat=n=>Math.min(1,Math.max(0,n))

// Repeated parts share geometry, material and one draw call per batch.
// Only moving elements need matrix uploads after the first frame.
function batch(parent,shape,limit,material=new T.MeshStandardMaterial()){
  const mesh=new T.InstancedMesh(shape,material,limit)
  mesh.instanceMatrix.array.fill(0)
  mesh.count=0
  mesh.frustumCulled=false
  parent.add(mesh)
  const transform=new T.Object3D(),color=new T.Color()
  function add(hex){
    const slot=mesh.count++
    mesh.setColorAt(slot,color.setHex(hex))
    return (x,y,z,w,h,d,roll=0,yaw=0,pitch=0)=>{
      transform.position.set(x,y,z)
      transform.scale.set(w,h,d)
      transform.rotation.set(pitch,yaw,roll,'YXZ')
      transform.updateMatrix()
      mesh.setMatrixAt(slot,transform.matrix)
    }
  }
  add.mesh=mesh
  return add
}

function queue(parent){
  const metal=new T.MeshStandardMaterial({roughness:.28,metalness:.64})
  const post=batch(parent,new T.CylinderGeometry(1,1,1,12),48,metal)
  const trim=batch(parent,new T.SphereGeometry(1,14,9),24,metal)
  const velvet=batch(parent,new T.CylinderGeometry(1,1,1,8),128)
  const ropes=[]
  const brass=0xe5af62,black=0x352b36,z=-2.46,span=2.15
  for(let i=-4;i<=4;i++){
    const x=i*span
    post(black)(x,.02,z,.155,.04,.155)
    trim(brass)(x,.035,z,.132,.033,.132)
    post(brass)(x,.45,z,.026,.83,.026)
    post(black)(x,.45,z,.028,.58,.028)
    post(brass)(x,.832,z,.052,.055,.052)
    trim(brass)(x,.921,z,.071,.071,.071)
    if(i===4)break
    const segments=Array.from({length:14},(_,j)=>velvet(j===0||j===13?brass:0x93142c))
    const dx=span/segments.length
    function sag(depth){
      let y=.824
      for(let j=0;j<segments.length;j++){
        const u=(j+1)/segments.length
        const v=.824-u*(1-u)*depth
        segments[j](x+(j+.5)*dx,(y+v)/2,z,
          .024,Math.hypot(dx,v-y)+.005,.024,Math.atan2(-dx,v-y))
        y=v
      }
    }
    sag(.95)
    ropes.push({sag,x:x+span*.5})
  }
  // A recoil travels along the front row after the hit. Keep the ends
  // pinned to the brass posts, then let the velvet settle under gravity.
  let moving=false
  return action=>{
    const active=!!action&&!action.guard
    if(!moving&&!active)return
    for(const rope of ropes){
      const distance=active?Math.abs(rope.x-action.x):0
      const t=active?Math.max(0,action.age-.105-distance*.064):0
      const wave=.46*Math.sin(21*t)*Math.exp(-5.2*t-.38*distance)
      rope.sag(.95-wave)
    }
    moving=active
    velvet.mesh.instanceMatrix.needsUpdate=true
  }
}

function poster(){
  const c=document.createElement('canvas')
  c.width=256;c.height=320
  const g=c.getContext('2d')
  g.fillStyle='#100f1e';g.fillRect(0,0,256,320)
  g.strokeStyle='#da9f57';g.lineWidth=3;g.strokeRect(9,9,238,302)
  g.textAlign='center'
  function line(text,y,size,color='#f4d59e'){
    g.fillStyle=color;g.font='900 '+size+'px Arial, sans-serif'
    g.fillText(text,128,y,212)
  }
  line('\u2605   \u2605   \u2605',52,25)
  line('LATE',124,72)
  line('SHOW',190,72)
  g.translate(128,240);g.rotate(-.091);g.translate(-128,-240)
  g.fillStyle='#bd1633';g.fillRect(0,211,256,58)
  line('SOLD OUT',256,43,'#fff9dc')
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshStandardMaterial({map,roughness:.57})
}

// Corner impacts tip the sidewalk placard and scatter tickets. Purely visual.
// Do not send any of this state to the authoritative combat simulation.
function boards(parent){
  const face=poster(),sign=new T.PlaneGeometry(.83,1.04)
  const paper=batch(parent,new T.BoxGeometry(),28)
  const stands=[-1,1].map(side=>{
    const root=new T.Group(),x=side*4.95
    root.position.set(x,.015,-1.87)
    parent.add(root)
    const board=new T.Mesh(sign,face)
    board.position.set(0,.664,.045)
    root.add(board)
    const frame=batch(root,new T.BoxGeometry(),6,new T.MeshStandardMaterial({metalness:.38}))
    for(const d of [-1,1]){
      frame(0x453236)(.434*d,.614,0,.053,1.225,.084)
      frame(0x191421)(.403*d,.674,-.22,.052,1.135,.06,0,0,.395)
      frame(0x644833)(0,.668+d*.54,0,.884,.052,.084)
    }
    const tickets=Array.from({length:14},(_,j)=>paper([0xffc871,0xe54453,0xffe7bf][j%3]))
    return {side,root,x,tickets,start:null}
  })
  return (time,reset,impact)=>{
    paper.mesh.visible=false
    for(const b of stands){
      if(reset)b.start=null
      if(impact&&b.start===null&&impact.x*b.side>3.8)b.start=time-impact.age/60
      const t=b.start===null?0:time-b.start
      const fall=sat(t/.47)
      b.root.rotation.set(-.18-1.32*fall*fall,-b.side*.37,b.side*fall*.22,'YXZ')
      if(!t||t>1.25)continue
      if(!paper.mesh.visible){
        paper.mesh.instanceMatrix.array.fill(0)
        paper.mesh.instanceMatrix.needsUpdate=true
        paper.mesh.visible=true
      }
      b.tickets.forEach((set,j)=>{
        const y=.86+(3.08+1.56*Math.sin(j*20))*t-5.25*t*t
        const scale=sat(y*4)
        set(b.x+Math.cos(j*13)*t*1.91,y,-1.82+Math.sin(j*19)*t,
          .137*scale,.072*scale,.004*scale,j+t*6,t*12+j,t*8)
      })
    }
  }
}

// Two near-side spectators, seen over the shoulder. Build these backlit
// silhouettes once. Articulate the arms around an elbow pivot below frame.
function frontRow(camera){
  const group=new T.Group()
  camera.add(group)
  function cutout(path,rim,recording=false){
    const canvas=document.createElement('canvas')
    canvas.width=300;canvas.height=450
    const g=canvas.getContext('2d')
    const edge=new Path2D(path)
    g.shadowColor=rim;g.shadowBlur=14
    g.strokeStyle=rim;g.lineWidth=4;g.stroke(edge)
    g.shadowBlur=0
    const fill=g.createLinearGradient(220,0,104,280)
    fill.addColorStop(0,rim);fill.addColorStop(.24,'#15132a');fill.addColorStop(.8,'#070818')
    g.fillStyle=fill;g.fill(edge)
    if(recording){
      g.translate(156,114);g.rotate(.096)
      g.fillStyle='#040715'
      g.beginPath();g.roundRect(-53,-95,106,190,11);g.fill()
      g.strokeStyle='#484d67';g.lineWidth=3;g.stroke()
      g.fillStyle='#172445';g.fillRect(-46,-80,92,159)
      const glow=g.createLinearGradient(0,-38,0,61)
      glow.addColorStop(0,'#132a54');glow.addColorStop(.34,'#f28365')
      glow.addColorStop(.44,'#1d163b');glow.addColorStop(.74,'#423660');glow.addColorStop(1,'#12132a')
      g.fillStyle=glow;g.fillRect(-46,-60,92,117)
      g.fillStyle='#170f27';g.fillRect(-31,-6,15,42);g.fillRect(12,-4,14,40)
      g.fillStyle='#f64953'
      g.beginPath();g.arc(0,68,8,0,2*Math.PI);g.fill()
      g.fillRect(-38,-75,9,9)
      g.fillStyle='#fff6db';g.fillRect(-23,-75,24,7)
      g.beginPath();g.arc(-24,-34,9,0,2*Math.PI);g.fill()
    }
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    const geometry=new T.PlaneGeometry(2/3,1)
    geometry.translate(0,.5,0)
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    mesh.renderOrder=3
    group.add(mesh)
    return mesh
  }
  const left='#537fb6',right='#b65b5f'
  const head='M0 48 Q112 14 132 103 Q143 124 138 157 Q164 144 156 181 Q152 217 131 218 L119 258 Q104 302 191 335 Q247 345 292 450 H0 Z'
  const lens=cutout('M0 450 L66 277 Q70 242 73 179 L70 125 Q61 90 82 101 Q93 113 99 151 L114 178 L122 66 L214 62 Q237 70 210 89 Q238 102 211 119 Q234 129 211 150 Q230 170 202 179 Q197 226 150 257 L98 450 Z',left,true)
  const fist=cutout('M287 450 Q270 328 203 208 L213 100 Q212 75 187 64 L115 24 Q97 20 88 41 Q64 34 58 58 Q37 55 36 74 L32 113 Q25 130 39 143 Q46 154 58 150 Q72 183 115 208 L157 450 Z',right)
  const cap=cutout(head+' M96 74 Q269 94 211 108 L92 100 Z',left)
  const hair=cutout('M300 37 Q197 0 159 58 C116 100 158 158 127 216 Q159 182 132 249 Q112 281 99 271 Q106 287 131 264 Q91 337 63 319 Q72 332 109 309 Q37 350 0 450 H300 Z',right)
  const row=[lens,fist,cap,hair]
  return (width,frame,time,roar,cx,span,cut,action)=>{
    const z=5,h=frame*z/13,half=width*h/2
    const space=sat((frame*width-span-2.32)*.51)
    group.visible=!cut&&space>0
    if(!group.visible)return
    for(const [index,mesh] of row.entries()){
      const side=index%2===0?-1:1
      const arm=index<2
      const beat=Math.sin(time*(arm?3.1:2.2)+index)
      const delay=(action&&side*action.x<0 ? .08 : 0)+(arm?0:.06)
      const age=action&&!action.guard?action.age-delay:-1
      const recoil=age<0?0:sat(age*11)*sat((.5-age)*3.5)
      const rise=arm?.14+roar*(side<0?.108:.14):.108+roar*.028
      const size=arm?.36:.29
      const shift=arm?.12:.014
      mesh.position.set(side*(half-shift*h)-cx*.009*h,((rise-recoil*(arm?.15:.043))*space-size-.5+beat*.01)*h,-z)
      mesh.scale.setScalar(h*size)
      mesh.rotation.z=side*(.114+beat*.025+roar*.06-recoil*(arm?.32:.087))
    }
  }
}

// A light crosswind carries rain through the street lamps. Footfalls and
// landings kick short arcs out of the puddles at each player's feet.
function drizzle(layer){
  const rain=340,perFoot=26,spray=284
  const capacity=rain+perFoot*4+spray
  const mesh=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(capacity*6),3)
  const colors=new T.BufferAttribute(new Float32Array(capacity*6),3)
  pos.setUsage(T.DynamicDrawUsage)
  mesh.setAttribute('position',pos);mesh.setAttribute('color',colors)
  const lines=new T.LineSegments(mesh,new T.LineBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.43}))
  lines.frustumCulled=false
  lines.renderOrder=2
  layer.add(lines)
  const drops=Array.from({length:capacity},(_,i)=>{
    const near=i>=rain
    const z=near?.08:-3.8+i*13.749%5.1
    const blue=(i*3.892%1)<.5
    const k=near?1:z>0?.23:.43
    colors.setXYZ(i*2,k*(blue?.38:1),k*.64,k*(blue?1:.39))
    colors.setXYZ(i*2+1,.016,.025,.064)
    return {x:i*7.169%15-7.5,y:i*3.127%6,z,speed:3+i*7.561%6}
  })
  return (feet,t,on,action)=>{
    lines.visible=!!on
    if(!on)return
    for(let i=0;i<rain;i++){
      const d=drops[i],y=(d.y+6-(t*d.speed)%6)%6
      const x=d.x+y*.21
      pos.setXYZ(i*2,x,y,d.z)
      pos.setXYZ(i*2+1,x+.027,y+.13,d.z)
    }
    let count=rain
    function arc(x,z,vx,vz,vy,t,tail){
      const y=t*(vy-10*t)
      if(!(y>0&&t>0))return
      const prev=Math.max(0,t-tail)
      pos.setXYZ(count*2,x+vx*t,y,z+vz*t)
      pos.setXYZ(count*2+1,x+vx*prev,prev*(vy-10*prev),z+vz*prev)
      count++
    }
    for(const f of feet){
      const dt=t-f.last
      if(!(dt>=0&&dt<.35))continue
      for(let i=0;i<perFoot;i++){
        const d=drops[rain+i]
        arc(f.x0,f.z0,(d.x*.28-f.dir*.84)*f.power,Math.sin(i*13)*1.2,d.speed*.35*f.power,dt,.022)
      }
    }
    if(action?.dt>=0&&action.dt<.76){
      for(let i=0;i<spray;i++){
        const d=drops[rain+i]
        const dt=action.dt-.085*(i*19.387%1)
        const angle=i*2.4
        const speed=2.95+Math.sin(i*7.56)*2.4
        arc(action.origin+.28*Math.cos(angle),.12,
          action.dir*(2.13+speed*Math.cos(angle)),speed*Math.sin(angle)*.83,
          d.speed*.64,dt,.006+.005*(i%3))
      }
    }
    mesh.setDrawRange(0,count*2)
    pos.needsUpdate=true
  }
}

// Use a repeatable, mipmapped height field. The fine grain should settle as
// the lens backs away rather than sparkling like fresh noise on every frame.
function asphalt(){
  const bytes=new Uint8Array(128*128*4)
  let seed=8472
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    bytes[i]=seed>>>24
  }
  const map=new T.DataTexture(bytes,128,128)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function street(scene,uniforms){
  // The mirror camera is shared with the stage. Disturb the reflected light
  // and projected fighters with the same ripples, in world space.
  const marks=()=>({value:Array.from({length:4},()=>new T.Vector4(0,0,0,0))})
  const ground=new T.Mesh(new T.PlaneGeometry(65,40),new T.ShaderMaterial({
    uniforms:{...uniforms,asphalt:{value:asphalt()},soles:marks(),steps:marks(),
      impact:{value:new T.Vector4()},sheen:{value:new T.Vector3()}},
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 world;
      void main(){vec4 pos=modelMatrix*vec4(position,1.);world=pos.xyz;gl_Position=projectionMatrix*viewMatrix*pos;}`,
    fragmentShader:`uniform vec2 size,strike;uniform sampler2D art;uniform float pan,night,flash,zoom,sweep,traffic,curb;
    uniform sampler2D reflection,asphalt;
    uniform float mirrorGain,clock;
    uniform vec4 soles[4],steps[4],impact;
    uniform vec3 sheen;
    varying vec3 world;
    float wave(float distanceToCenter,float age,float speed){
      float delta=distanceToCenter-age*speed;
      float crest=cos(48.*delta);
      return crest*exp(-abs(delta)*(delta>0.?54.:10.));
    }
    void main(){
      vec2 q=gl_FragCoord.xy/size;
      float x=(q.x-.5)*min(size.x/size.y/2.4*1.23,.97)/zoom+.5+pan;
      vec2 p=world.xz;
      vec4 micro=texture2D(asphalt,p*vec2(.48,.14));
      vec4 rake=texture2D(asphalt,p*vec2(.062,.24));
      vec4 bed=texture2D(asphalt,p*vec2(.008,.005));
      float grit=micro.r;
      float streak=rake.b;
      float puddle=smoothstep(.24,.57,bed.r*.61+bed.b*.26+.13*rake.g-.11*grit);
      float occlusion=0.,ripple=0.;
      for(int i=0;i<4;i++){
        vec2 d=(p-soles[i].xy)/max(.25,soles[i].z);
        occlusion=max(occlusion,soles[i].w*exp(-dot(d*d,vec2(13.,27.))));
        if(steps[i].w>0.)ripple+=steps[i].w*wave(length(p-steps[i].xy),steps[i].z,1.69);
      }
      // A handful of rain rings catch the marquee across the pavement.
      vec2 tile=p*vec2(.94,.63);
      vec2 seed=texture2D(asphalt,(floor(tile)+.5)/128.).rg;
      float age=fract(seed.r+clock*1.32);
      float radius=length((fract(tile)-.24-.52*seed)*vec2(1.,1.49));
      ripple+=wave(radius,age,.31)*.36*(1.-age)*puddle*step(.01,clock);
      float ring=0.;
      if(impact.w>0.){
        vec2 offset=p-vec2(impact.x,.12);
        offset.x-=impact.y*impact.z*.63;
        ring=wave(length(offset),impact.z,3.4)*impact.w;
        ripple+=ring*2.;
      }
      vec2 across=rake.xy-.5;
      vec2 dist=(across*.017+(micro.ba-.5)*.006)*mix(1.,.39,puddle);
      dist+=vec2(.002,.021)*ripple;
      float y=.19*(1.-exp(-.21*max(0.,world.z+3.4)));
      vec3 road=texture2D(art,vec2(x+world.x*.006,.195-y)+dist*.26).rgb;
      vec3 facade=texture2D(art,vec2(x,.28+y*1.7)+dist).rgb;
      vec3 color=road*(.48+.4*grit)+facade*(.07+.21*puddle)*streak+vec3(.008,.009,.017)*grit;
      color+=mix(vec3(.94,.27,.031),vec3(.15,.54,.93),sheen.z)*flash*exp(-13.*abs(strike.x-q.x))*(.08+.6*streak);
      color+=vec3(.24,.48,.92)*sweep*exp(-7.*abs(q.x-traffic+.048*(streak-.5)))*(.08+grit*.59);
      color+=vec3(.78,.023,.043)*sweep*exp(-11.*abs(q.x-traffic+.38+.09*(streak-.5)))*grit*.47;
      color*=vec3(.66,.67,.79);
      color+=vec3(.06,.17,.43)*exp(-99.*pow(abs(q.x-.18+.1*(streak-.5)),2.))*grit;
      color+=vec3(.54,.035,.079)*exp(-94.*pow(abs(q.x-.79+.1*(streak-.5)),2.))*grit;
      float gold=abs(mod(world.x+1.075,2.15)-1.075+.12*(streak-.5));
      color+=vec3(.49,.25,.06)*grit*exp(-18.*gold-2.*abs(world.z+2.19));
      vec2 uv=vec2(q.x,1.-q.y)+dist;
      vec4 mirrored=texture2D(reflection,uv);
      float gloss=(.42+.23*puddle+.2*streak)*mirrorGain;
      color=color*(1.-mirrored.a*gloss)+mirrored.rgb*gloss*vec3(.8,.86,1.);
      color*=1.-.54*occlusion;
      color*=1.-.50*night;
      color+=flash*.13;
      // Light travels beneath the links and pools behind the guard. A
      // successful parry scatters blue light back towards the attacker.
      vec3 tint=mix(vec3(1.,.54,.12),vec3(.21,.72,1.),sheen.z);
      float band=abs(p.x-sheen.x+dist.x*18.);
      float spine=exp(-.64*abs(p.y-.79));
      color+=tint*(.34+grit)*sheen.y*(exp(-2.5*band)*.55+exp(-18.*band))*spine;
      color+=tint*max(0.,ring)*(.15+.51*streak);
      color+=vec3(.31,.58,.86)*max(0.,ripple)*(.1+.38*streak);
      gl_FragColor=vec4(color,1.-smoothstep(curb-.087,curb,q.y));
      #include <colorspace_fragment>
    }`
  }))
  ground.rotation.x=-PI/2
  ground.position.y=-.014
  ground.renderOrder=-3
  scene.add(ground)
  return ground
}

// The step samples drive the same water disturbance in the pavement and
// the spray. Read the animated soles, including skates, after the pose has
// settled. A raised kick should not leave a patch of shade in mid-air.
function footprints(uniforms){
  const tracks=Array.from({length:4},()=>({x:0,y:0,last:-2}))
  const toe=new T.Vector3()
  return (rigs,state,t,motion,reset)=>{
    const steps=uniforms.steps.value,soles=uniforms.soles.value
    for(let i=0;i<4;i++){
      const seat=i>>1
      const p=state.players[seat],f=tracks[i],rig=rigs[seat]
      const sole=soles[i],step=steps[i]
      const scale=p.id==='joe-rogan'?.35:1
      const shoe=rig?.shoes?.[i%2]
      if(!shoe||!rig.root.visible){
        sole.w=step.w=0
        f.ready=false
        continue
      }
      const skate=p.id==='luis-j-gomez'||p.id==='luis'
      shoe.localToWorld(toe.set(.081,skate?-.295:-.154,0))
      sole.set(toe.x,toe.z,scale,sat(1-toe.y*3.2/scale))
      if(reset||!motion||!f.ready){
        f.last=-2
        f.ready=true
      }else{
        const plant=toe.y<.05*scale&&f.y>=.05*scale
        const dx=toe.x-f.x
        const skid=toe.y<.036*scale&&Math.abs(dx)>.016*scale&&Math.abs(dx)<.72*scale
        if(plant||skid&&t-f.last>.19){
          f.x0=toe.x
          f.z0=toe.z
          f.dir=Math.sign(dx)
          f.power=(plant?.91:skate?.56:.38)*scale
          f.last=t
        }
      }
      f.x=toe.x;f.y=toe.y
      const dt=t-f.last
      const power=dt>=0&&dt<.58?f.power*sat(1-dt/.58):0
      step.set(f.x0??0,f.z0??0,dt,power)
    }
    return tracks
  }
}

// A moving specular reflection leads up to the crack. The server sends hit
// on the attacker, block/parry on the defender. Only a real hit launches a
// sheet of water. A whiff should take the light away with the wallet.
const isJay=p=>p.id==='big-jay-oakerson'||p.id==='jay'
function whiplash(uniforms){
  const sheen=uniforms.sheen.value,impact=uniforms.impact.value
  let action=null
  return (s,t,motion,reset,serial)=>{
    sheen.set(0,0,0)
    impact.w=0
    if(reset||!motion)action=null
    if(!motion||s.phase==='intro')return null
    for(const e of s.events){
      if(e.id<=serial||e.move!=='special')continue
      const guard=e.type==='block'||e.type==='parry'
      if((guard||e.type==='hit')&&isJay(s.players[guard?e.target:e.seat])){
        const pull=!guard&&s.events.some(v=>v.type==='pull'&&v.seat===e.seat&&v.age===e.age)
        const target=s.players[guard?e.seat:e.target]
        const dir=pull?-e.dir:e.dir
        action={start:t-e.age/60,guard,x:e.x,dir,seat:target.seat,
          color:guard?1:0}
      }
    }
    const jay=s.players.find(p=>isJay(p)&&p.action==='special')
    if(jay&&jay.frame<=jay.impact){
      const u=sat((jay.frame-7)/(jay.impact-7))
      const reach=Math.min(jay.reach,Math.abs(s.players[1-jay.seat].x-jay.x))
      sheen.set(jay.x+jay.dir*(.42+(reach-.68)*u*u*(3-2*u)),.67*u,0)
    }
    if(!action)return null
    const age=action.age=t-action.start
    if(age<0||age>1.15){action=null;return null}
    const q=s.players[action.seat]
    const decay=action.guard ? .32 : .45
    const energy=action.guard?1.12:1.66
    if(age<decay)sheen.set(action.x+age*action.dir*(action.guard?3.1:1.12),
      energy*sat(1-age/decay)**2,action.color)
    if(!action.guard){
      if(action.splash==null&&q.y<.08&&age>=.09){
        action.splash=t
        action.origin=q.x-action.dir*.33
      }
      if(action.splash!=null){
        const dt=action.dt=t-action.splash
        impact.set(action.origin,action.dir,dt,sat(1-dt/.79)**2)
      }
    }
    return action
  }
}

// A sheet rises first, tears across its rim and then collapses into spray.
// The whole fan shares one draw call. Keep the film nearly transparent
// except for the backlit crest, so feet and the landing read through it.
function splash(layer,asphalt){
  const geo=new T.PlaneGeometry(1,1,168,8)
  const uniforms={age:{value:0},asphalt}
  const water=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,forceSinglePass:true,
    vertexShader:`uniform float age;varying vec2 vUv;
      void main(){
        vUv=uv;
        float a=(uv.x-.5)*4.45;
        float jet=.5+.5*sin(11.*a+.98*sin(a*5.));
        float splash=jet*jet;
        float lift=2.24+.86*splash+.52*cos(a*5.15)+.14*sin(34.*a);
        float height=max(0.,age*(lift-9.6*age));
        float curl=uv.y*uv.y;
        float radius=.12+age*(1.58+2.15*curl+1.11*cos(a*3.))+.08*curl*splash;
        vec3 p=vec3(cos(a)*radius+age*1.9,height*uv.y,sin(a)*radius*.69);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec2 vUv;uniform float age;
    uniform sampler2D asphalt;
      void main(){
        float s=vUv.x, h=vUv.y;
        vec2 uv=vec2(s+.008*h*sin(61.*s),h*.038-age*.06);
        vec3 clumps=texture2D(asphalt,uv).rgb;
        vec3 flecks=texture2D(asphalt,uv*vec2(2.8,5.2)).rgb;
        float crest=1.-smoothstep(.015,.24,1.-h);
        float sheet=smoothstep(.16,.5,clumps.x)*(.07+.21*clumps.y);
        float foam=smoothstep(.56,.89,clumps.y*.3+.7*flecks.r);
        float bubbles=smoothstep(.47,.84,flecks.b*clumps.z+.22*h);
        float spill=smoothstep(.86,1.,h+.35*clumps.y+age*.5);
        float light=sheet+.32*foam+.56*bubbles+.42*crest*clumps.r;
        float opacity=light*smoothstep(0.,.056,age)*(1.-smoothstep(.17,.36,age));
        opacity*=smoothstep(0.,.16,s)*smoothstep(0.,.16,1.-s);
        opacity*=1.-spill*smoothstep(.34,.81,flecks.x+age*.72);
        gl_FragColor=vec4(mix(vec3(.28,.55,1.),vec3(1.,.82,.52),clumps.z),opacity);
        #include <colorspace_fragment>
      }`
  }))
  water.renderOrder=1
  water.frustumCulled=false
  layer.add(water)
  return action=>{
    water.visible=action?.dt>0&&action.dt<.39
    if(!water.visible)return
    uniforms.age.value=action.dt
    water.position.set(action.origin,.01,.12)
    water.scale.x=action.dir
  }
}

export function createStreet(scene,camera,road){
  const layer=new T.Group()
  scene.add(layer,camera)
  const audience=frontRow(camera)
  const recoil=queue(layer)
  const spill=boards(layer)
  const rain=drizzle(layer),fan=splash(layer,road.material.uniforms.asphalt)
  const marks=footprints(road.material.uniforms),whip=whiplash(road.material.uniforms)
  let round=0,serial=0,reaction=-5
  return (state,time,motion,cut,frame,cx,span,rigs)=>{
    layer.visible=!cut
    const reset=state.round!==round||state.serial<serial||state.phase==='intro'
    if(state.serial<serial)serial=0
    const active=motion&&!cut
    const action=whip(state,time,active,reset,serial)
    const tracks=marks(rigs,state,time,active,reset)
    rain(tracks,time,active,action)
    fan(action)
    recoil(action)
    if(reset)reaction=-5
    const hit=motion&&state.events.findLast(e=>e.id>serial&&(
      e.type==='ko'||e.type==='parry'||e.type==='tech'||e.type==='rebound'||e.type==='hit'&&e.move!=='punch'))
    if(hit)reaction=time-hit.age/60
    round=state.round;serial=state.serial
    spill(time,reset,hit&&(hit.move==='throw'||hit.move==='special'||hit.type==='ko')?hit:null)
    const age=time-reaction
    const roar=motion?sat(age*5)*sat((1.5-age)*1.45):0
    audience(camera.aspect,frame,motion?time:0,roar,cx,span,cut,action)
    return roar
  }
}
