import * as T from './vendor/three.module.min.js'
import {blanks} from './wallet-bake.js'

// Coordinates relative to the chain eye. The artwork faces the ringside camera (+Z).
function blank(id){
  const [n,b64]=blanks[id]
  const raw=Uint8Array.from(atob(b64),s=>s.charCodeAt(0))
  const p=Float32Array.from(new Int16Array(raw.buffer,0,n*3),x=>x/32767)
  const geometry=new T.BufferGeometry()
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(raw.buffer,n*6),1))
  geometry.setAttribute('position',new T.BufferAttribute(p,3))
  if(id==='hide'){
    const uv=new Float32Array(n*2)
    for(let i=0;i<n;i++){
      uv[2*i]=.5+(p[i*3]-.337)/.54
      uv[2*i+1]=.5+p[i*3+1]/.392
    }
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  }
  geometry.computeVertexNormals()
  return geometry
}

// A row of marquee bulbs, two strip lights, and the cooler sidewalk reflected
// in polished hardware. Using world directions keeps glints moving as the
// prop and camera turn, without requiring a second scene render or an HDRI.
function metal(name,color){
  const m=new T.MeshStandardMaterial({name,color,metalness:.66,roughness:.26})
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float a = r.y + .24*r.x;
      float row = smoothstep(.18,.29,a) * (1.-smoothstep(.36,.48,a));
      float bulb = smoothstep(.2,.92,cos(46.*r.x))*row;
      float strip = pow(max(1.-abs(a+.37),0.),19.);
      float edge = pow(1. - abs(dot(normal,normalize(vViewPosition))),2.);
      vec3 street = vec3(.21,.27,.45)*(.6+.5*r.y);
      street += vec3(1.,.68,.27)*(row*1.1+bulb*3.6);
      street += vec3(.41,.7,1.)*(strip*1.9+edge);
      street += vec3(1.,.33,.13)*smoothstep(.65,1.,r.x);
      // Fine directional abrasions break up the reflection on the bevel.
      vec2 metalUV = vViewPosition.xy * vec2(530., 1400.);
      float scratch = fract(sin(dot(floor(metalUV),vec2(32.17,11.37))) * 4375.);
      outgoingLight += diffuseColor.rgb * street * (.88 + .18*scratch);
      #include <opaque_fragment>`)
  }
  return m
}

export function createWalletLinks(count){
  const links=new T.InstancedMesh(blank('link'),metal('steel',0xd7e4f0),count)
  links.instanceMatrix.setUsage(T.DynamicDrawUsage)
  links.frustumCulled=false
  return links
}

function hide(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=768
  const c=canvas.getContext('2d')
  let seed=1982
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const gradient=c.createRadialGradient(399,238,65,425,373,580)
  gradient.addColorStop(0,'#592c2a')
  gradient.addColorStop(.86,'#261521')
  gradient.addColorStop(1,'#120f17')
  c.fillStyle=gradient;c.fillRect(0,0,1024,768)
  // Beeswax polished edge, pressed seam and scuffs at the two folded corners.
  for(const [pad,tone,w] of [[22,'#975539',27],[31,'#391e20',12],[54,'#0f0810',21],[75,'#8e4c31',4],[82,'#1b0e1b',4]]){
    c.beginPath();c.roundRect(pad,pad,1024-pad*2,768-pad*2,Math.max(25,94-pad))
    c.strokeStyle=tone;c.lineWidth=w;c.stroke()
  }
  for(let i=0;i<490;i++){
    const x=random()*1024,y=random()*768
    if(x>90&&x<950&&y>90&&y<680&&random()<.88)continue
    c.strokeStyle='rgba(232,141,83,'+(.08+random()*.32)+')'
    c.lineWidth=random()*3;c.beginPath();c.moveTo(x,y);c.lineTo(x+random()*35,y+random()*13-11);c.stroke()
  }
  // Original foil stamp echoes Jay's stage shirt. Its symmetry keeps both sides legible.
  c.save()
  c.translate(469,377)
  const foil=c.createLinearGradient(-80,-200,60,184)
  for(const [t,v] of [[0,'#8f5026'],[.26,'#ffea9c'],[.43,'#db8d36'],[.78,'#ffbf62'],[1,'#854523']])foil.addColorStop(t,v)
  function emboss(path,fill=foil){
    const p=new Path2D(path)
    c.lineJoin='round';c.strokeStyle='#1a0e17';c.lineWidth=15
    c.shadowColor='#100809';c.shadowOffsetY=6;c.shadowBlur=4;c.stroke(p);c.shadowBlur=0;c.shadowOffsetY=0
    c.fillStyle=fill;c.fill(p)
  }
  for(const side of [-1,1]){
    c.save();c.scale(side,1)
    emboss('M 165 -65 L 344 -160 L 284 -43 L 347 -69 L 167 116 L 224 17 L 170 38 Z','#e34e1c')
    emboss('M 118 145 L 191 124 L 149 185 L 72 208 Z')
    c.restore()
  }
  emboss('M -104 36 Q -168 14 -153 -77 C -137 -202 137 -202 153 -77 Q 168 14 104 36 L 106 83 L 59 91 L 51 146 L 24 152 L 20 117 L 13 117 L 10 155 L -10 155 L -13 117 L -20 117 L -24 152 L -51 146 L -59 91 L -106 83 Z')
  c.fillStyle='#21121b'
  for(const side of [-1,1]){
    c.save();c.scale(side,1)
    c.fill(new Path2D('M 19 -20 L 122 -65 Q 125 14 69 21 Q 35 25 19 -20 M 2 20 L 27 67 L 5 58 Z'))
    c.restore()
  }
  for(let i=-2;i<=2;i++){
    c.save();c.rotate(i*.37);c.translate(0,-225)
    emboss('M 0 -23 L 7 -6 L 24 0 L 7 6 L 0 23 L -7 6 L -24 0 L -7 -6 Z')
    c.restore()
  }
  c.restore()
  // Hide pores and grain double as a relief map. The baked colour variation
  // remains readable on devices where texture filtering attenuates the bumps.
  const bitmap=c.getImageData(0,0,1024,768),d=bitmap.data
  for(let j=0;j<d.length;j+=4){
    const noise=(random()+random()-1)*19+(random()>.975?-24:0)
    for(let i=0;i<3;i++)d[j+i]+=noise
  }
  c.putImageData(bitmap,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const surface=new T.MeshStandardMaterial({name:'leather',map,bumpMap:map,bumpScale:.0006,roughness:.59})
  surface.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // Only warm foil takes the focused moving glint. The hide stays matte.
      vec3 v = normalize(vViewPosition);
      float foil = smoothstep(.08,.32,diffuseColor.g) * smoothstep(.14,.24,diffuseColor.r);
      float angle = inverseTransformDirection(reflect(-v,normal),viewMatrix).x;
      float sheen = pow(max(0.,1. - abs(angle-.11)),9.);
      outgoingLight += foil * (.24 + .62*sheen) * vec3(1.,.71,.28);
      #include <opaque_fragment>`)
  }
  return surface
}

// Consolidate the rigid hardware into one indexed draw per finish.
// The link and thread instances remain independent to avoid expanding them.
function batch(wallet,material){
  const xyz=[],normals=[],faces=[],v=new T.Vector3(),normalMatrix=new T.Matrix3()
  const source=new Set()
  for(const part of [...wallet.children]){
    if(part.material!==material)continue
    const geo=part.geometry,base=xyz.length/3
    source.add(geo)
    part.updateMatrix()
    normalMatrix.getNormalMatrix(part.matrix)
    const {position,normal}=geo.attributes
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(part.matrix)
      xyz.push(v.x,v.y,v.z)
      v.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix)
      normals.push(v.x,v.y,v.z)
    }
    for(const id of geo.index.array)faces.push(base+id)
    wallet.remove(part)
  }
  for(const geometry of source)geometry.dispose()
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  mesh.setIndex(faces)
  wallet.add(new T.Mesh(mesh,material))
}

export function createWallet(){
  const wallet=new T.Group()
  function mount(geometry,material,x=0,y=0,z=0){
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(x,y,z)
    wallet.add(mesh)
    return mesh
  }
  const leather=hide()
  const fold=new T.MeshStandardMaterial({name:'fold',color:0x3b1c1c,roughness:.63})
  const liner=new T.MeshStandardMaterial({name:'lining',color:0xb88258,roughness:.75})
  const strap=new T.MeshStandardMaterial({name:'strap',color:0x51211c,roughness:.5})
  const brass=metal('brass',0xffb650),steel=metal('steel',0xcbd5eb)
  mount(blank('hide'),leather,0,0,.041)
  mount(blank('hide'),leather,0,0,-.041)
  mount(blank('liner'),liner)
  mount(blank('loop'),fold)
  mount(blank('flap'),strap)
  // Brass snap with a raised lip, concentric grooves and domed centre.
  const snap=new T.SphereGeometry(1,24,10)
  const stud=new T.SphereGeometry(1,8,5)
  function cap(x,y,z,s,r,material){
    mount(r<.014?stud:snap,material,x,y,z).scale.set(r,r,r*s)
  }
  cap(.536,0,.088,.29,.035,brass)
  mount(new T.TorusGeometry(.023,.0035,6,24),fold,.536,0,.0955)
  cap(.536,0,.098,.3,.018,brass)
  cap(.116,0,.062,.42,.019,brass)
  mount(new T.TorusGeometry(.049,.013,10,32),steel,0,0,0)
  mount(new T.TorusGeometry(.035,.009,8,24),brass,.053,0,0).rotation.y=Math.PI/2
  const tuck=new T.CylinderGeometry(.023,.023,.078,16)
  mount(tuck,brass,.082,0,0).rotation.z=Math.PI/2
  // Rolled metal collars and a double row of strap stitches at the snap.
  for(const x of [.064,.083,.102])mount(new T.TorusGeometry(.024,.004,8,24),steel,x,0,0).rotation.y=Math.PI/2
  for(const sign of [-1,1]){
    for(let i=0;i<6;i++)cap(.507+i*.016,sign*.044,.089,.6,.0035,brass)
    cap(.556,sign*.133,.063,.52,.012,brass)
  }
  // Rolled leather spine closes the inside of the fold.
  mount(new T.CylinderGeometry(.032,.032,.31,16),fold,.078,0,0).scale.z=1.85
  // Continuous saddle stitch with separate raised lengths of waxed thread.
  const thread=new T.MeshStandardMaterial({name:'thread',color:0xffce88,roughness:.71})
  const seams=new T.InstancedMesh(new T.CapsuleGeometry(.0021,.010,2,5),thread,74)
  const stitch=new T.Object3D()
  let count=0
  for(const sign of [-1,1]){
    for(let i=0;i<22;i++){
      stitch.position.set(.116+i*.021,sign*.168,.063)
      stitch.rotation.z=1.46
      stitch.updateMatrix();seams.setMatrixAt(count++,stitch.matrix)
    }
    for(let i=0;i<15;i++){
      const y=-.147+i*.021
      if(Math.abs(y)<(sign>0?.069:.027))continue
      stitch.position.set(.337+sign*.241,y,.063)
      stitch.rotation.z=-.09
      stitch.updateMatrix();seams.setMatrixAt(count++,stitch.matrix)
    }
  }
  seams.count=count;wallet.add(seams)
  for(const material of [steel,brass,fold])batch(wallet,material)
  return wallet
}
