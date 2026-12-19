import * as T from './vendor/three.module.min.js'

const sat=n=>Math.min(1,Math.max(0,n))

// Repeated parts share geometry, material and one draw call per batch.
// Static street furniture needs no uploads after the first frame.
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
    const height=u=>.824-u*(1-u)*.95
    const dx=span/14
    for(let j=0;j<14;j++){
      const y=height(j/14),v=height((j+1)/14)
      velvet(j===0||j===13?brass:0x93142c)(x+(j+.5)*dx,(y+v)/2,z,
        .024,Math.hypot(dx,v-y)+.005,.024,Math.atan2(-dx,v-y))
    }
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
  return (width,frame,time,roar,cx,span,cut)=>{
    const z=5,h=frame*z/13,half=width*h/2
    const space=sat((frame*width-span-2.32)*.51)
    group.visible=!cut&&space>0
    if(!group.visible)return
    for(const [index,mesh] of row.entries()){
      const side=index%2===0?-1:1
      const arm=index<2
      const beat=Math.sin(time*(arm?3.1:2.2)+index)
      const rise=arm?.14+roar*(side<0?.108:.14):.108+roar*.028
      const size=arm?.36:.29
      const shift=arm?.12:.014
      mesh.position.set(side*(half-shift*h)-cx*.009*h,(rise*space-size-.5+beat*.01)*h,-z)
      mesh.scale.setScalar(h*size)
      mesh.rotation.z=side*(.114+beat*.025+roar*.06)
    }
  }
}

// A light crosswind carries rain through the street lamps. Footfalls and
// landings kick short arcs out of the puddles at each player's feet.
function drizzle(layer){
  const rain=340, perFoot=36
  const capacity=rain+perFoot*2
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
  const feet=[{},{ }]
  return (players,t,on)=>{
    lines.visible=!!on
    if(!on)return
    for(let i=0;i<rain;i++){
      const d=drops[i],y=(d.y+6-(t*d.speed)%6)%6
      const x=d.x+y*.21
      pos.setXYZ(i*2,x,y,d.z)
      pos.setXYZ(i*2+1,x+.027,y+.13,d.z)
    }
    let count=rain
    players.forEach((p,id)=>{
      const foot=feet[id],land=foot.y>0&&p.y<=0
      const skid=Math.abs((foot.x??p.x)-p.x)
      foot.y=p.y;foot.x=p.x
      if(land||(p.y===0&&skid>.012&&skid<.65&&t-(foot.time??-1)>.16)){
        foot.time=t;foot.origin=p.x;foot.scale=land?1:.5
      }
      const dt=t-foot.time
      if(!(dt>=0&&dt<.34))return
      for(let i=0;i<perFoot;i++){
        const d=drops[rain+id*perFoot+i]
        const x=foot.origin+(i%2?1:-1)*(p.id==='joe-rogan'?.17:.43)
        const dx=d.x*.39*foot.scale,v=d.speed*.37*foot.scale
        const h=dt*(v-10*dt)
        if(h<=0)continue
        const tail=Math.max(dt-.029,0)
        pos.setXYZ(count*2,x+dx*dt,h,d.z)
        pos.setXYZ(count*2+1,x+dx*tail,tail*(v-10*tail),d.z)
        count++
      }
    })
    mesh.setDrawRange(0,count*2)
    pos.needsUpdate=true
  }
}

export function createStreet(scene,camera){
  const layer=new T.Group()
  scene.add(layer,camera)
  const audience=frontRow(camera)
  queue(layer)
  const spill=boards(layer)
  const rain=drizzle(layer)
  let round=0,serial=0,reaction=-5
  return (state,time,motion,cut,frame,cx,span)=>{
    layer.visible=!cut
    rain(state.players,time,motion&&!cut)
    const reset=state.round!==round||state.serial<serial||state.phase==='intro'
    if(reset)reaction=-5
    const hit=motion&&state.events.findLast(e=>e.id>serial&&(
      e.type==='ko'||e.type==='parry'||e.type==='tech'||e.type==='rebound'||e.type==='hit'&&e.move!=='punch'))
    if(hit)reaction=time-hit.age/60
    round=state.round;serial=state.serial
    spill(time,reset,hit&&(hit.move==='throw'||hit.move==='special'||hit.type==='ko')?hit:null)
    const age=time-reaction
    const roar=motion?sat(age*5)*sat((1.5-age)*1.45):0
    audience(camera.aspect,frame,motion?time:0,roar,cx,span,cut)
    return roar
  }
}
