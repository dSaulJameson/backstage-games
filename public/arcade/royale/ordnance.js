import * as T from '../../combat2/vendor/three.module.min.js'
import {blastRadius,grenadeFuse} from './simulation.js'

const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
const vertexShader=`
  varying vec2 p;
  void main(){
    p=uv*2.-1.;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`

// The edge stays fixed at the damage radius. The gold band fills around
// the perimeter, with inward ticks that remain visible from street level.
const ground=`
  varying vec2 p;
  uniform float age,burst,still,safe;
  void main(){
    float r=length(p);
    if(r>1.)discard;
    float a=atan(p.x,p.y)/6.2831853+.5;
    float pulse=mix(.5+.5*sin(16.*age+14.*age*age),.45,still);
    float band=smoothstep(.962,.977,r);
    float teeth=step(.27,fract(a*48.))*smoothstep(.9,.937,r);
    float spokes=(1.-smoothstep(0.,.078,abs(fract(a*12.)-.5)))*smoothstep(.78,.917,r);
    float timer=step(a,age)*teeth;
    float crosshair=1.-smoothstep(.02,.036,abs(r-.126));
    vec3 tint=mix(vec3(1.,.014,.032),vec3(.016,.34,1.),safe);
    vec3 fill=mix(vec3(1.,.41,.044),vec3(.05,.95,1.),safe);
    vec3 c=tint*(.12+.14*pulse+.44*band+.25*teeth+.45*spokes+.22*crosshair)
        +fill*timer+.7*tint*pow(1.-r,5.);
    float edge=mix(1.-pow(1.-min(1.,age*1.75),3.),.98,still);
    float wave=1.-smoothstep(.015,.075,abs(r-edge));
    vec3 shock=vec3(1.,.32,.036)*(wave+.61*(1.-r))*(1.-age);
    gl_FragColor=vec4(mix(c,shock,burst),mix(.5+.27*age,1.,burst));
  }`

// Billboard in world space. Billows grow and darken into translucent
// charcoal smoke. Decrease opacity inside the blast to preserve sight.
const cloud=`
  varying vec2 p;
  uniform float age,still,opacity;
  float hash(vec2 x){
    vec3 v=fract(vec3(x.xyx)*vec3(.1031,.103,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float noise(vec2 x){
    vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
      mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  void main(){
    vec2 v=p*vec2(1.,1.12);
    float r=length(v);
    if(r>1.)discard;
    vec2 q=v*4.2-vec2(0.,age*(1.-still)*2.7);
    float n=noise(q)*.57+noise(q*2.7)*.28+noise(q*5.8)*.15;
    float mass=1.-smoothstep(.4,.88,r+.63*(n-.5));
    float temp=1.19-1.42*age-.41*r+.79*(n-.5);
    vec3 color=mix(vec3(.022,.023,.049),vec3(.17,.135,.145),n);
    color=mix(color,vec3(1.,.112,.008),smoothstep(.2,.53,temp));
    color=mix(color,vec3(1.,.66,.055),smoothstep(.56,.82,temp));
    color=mix(color,vec3(1.,.96,.79),smoothstep(.82,1.06,temp));
    gl_FragColor=vec4(color,mass*(1.-smoothstep(.49,1.,age))*opacity);
  }`

function shell(){
  // Machined casing, two reflective bands and a brass fuse cap.
  const profile=[[0,-5],[3,-5],[4,-4],[4,-2.9],[4,-2],[4,1.2],[4,2.3],[3.7,3.2],[2,4],[2,5.6],[0,5.6]]
  const geo=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),16)
  const colors=[]
  for(let i=0;i<=16;i++)for(let j=0;j<profile.length;j++){
    const c=j>=9?[1,.54,.08]:j===3||j===6?[1,.035,.008]:i%2?[.08,.106,.142]:[.018,.023,.047]
    colors.push(...c)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
}

// Streaks fly out along a hemisphere, falling with gravity. One instanced
// draw per explosion. Directions are deterministic, independent of sim RNG.
const sparks=Array.from({length:45},(_,i)=>{
  const a=i*2.39996,v=53+97*((i*17)%43)/43
  return new T.Vector3(Math.cos(a)*v,24+(i*11)%117,Math.sin(a)*v)
})
const up=new T.Vector3(0,1,0)
export function ordnance(scene,halo){
  const plane=new T.PlaneGeometry(),body=shell(),fleck=new T.OctahedronGeometry(1)
  const casing=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.32})
  const hot=new T.MeshBasicMaterial({color:0xffcb57})
  const cool=new T.MeshBasicMaterial({color:0x36ffff})
  const root=new T.Group(),axis=new T.Vector3(),transform=new T.Object3D()
  scene.add(root)
  const pool=[]
  function create(){
    const group=new T.Group()
    const uniforms={age:{value:0},burst:{value:0},still:{value:0},safe:{value:0},opacity:{value:1}}
    const material=(fragmentShader,blending)=>new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader,blending,transparent:true,depthWrite:false
    })
    const ring=new T.Mesh(plane,material(ground,T.AdditiveBlending))
    ring.rotation.x=-Math.PI/2
    ring.scale.setScalar(blastRadius*2)
    const shell=new T.Mesh(body,casing)
    const glow=new T.Sprite(new T.SpriteMaterial({map:halo,color:0xff400a,blending:T.AdditiveBlending,depthWrite:false}))
    const fire=new T.Mesh(plane,material(cloud,T.NormalBlending))
    const embers=new T.InstancedMesh(fleck,hot,sparks.length)
    embers.frustumCulled=false
    embers.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const trail=new T.InstancedMesh(fleck,hot,8)
    trail.frustumCulled=false
    trail.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(ring,shell,glow,fire,embers,trail)
    root.add(group)
    return {group,uniforms,ring,shell,glow,fire,embers,trail}
  }
  const trails=new WeakMap()
  function drawTrail(trail,g){
    let path=trails.get(g)
    if(!path){path=[];trails.set(g,path)}
    if(path[0]?.age!==g.age)path.unshift({x:g.x,y:g.height,z:g.y,age:g.age})
    if(path.length>9)path.pop()
    let n=0
    for(let i=1;i<path.length;i++){
      const p=path[i-1],q=path[i],life=1-(g.age-q.age)/15
      if(life<=0)break
      axis.set(q.x-p.x,q.y-p.y,q.z-p.z)
      const length=axis.length()
      if(length<.12)continue
      transform.quaternion.setFromUnitVectors(up,axis.normalize())
      transform.scale.set(1.15*life,length*.72,1.15*life)
      transform.position.set((p.x+q.x)*.5,(p.y+q.y)*.5,(p.z+q.z)*.5)
      transform.updateMatrix()
      trail.setMatrixAt(n++,transform.matrix)
    }
    trail.count=n
    trail.instanceMatrix.needsUpdate=true
  }
  function update(s,focus,cam){
    const still=!!motion?.matches
    let count=0
    function show(e,burst){
      const d=Math.hypot(focus.x-e.x,focus.y-e.y)
      if(d>980)return
      const fx=pool[count]??(pool[count]=create())
      count++
      const {group,uniforms,ring,shell,glow,fire,embers,trail}=fx
      const age=Math.min(1,e.age/(burst?e.life:grenadeFuse)),height=e.height??5
      const safe=!burst&&s.players[e.owner]?.team===focus.team
      group.visible=true
      uniforms.safe.value=+safe
      uniforms.age.value=age
      uniforms.burst.value=+burst
      uniforms.still.value=+still
      ring.position.set(e.x,4.3,e.y)
      shell.visible=!burst
      fire.visible=burst
      embers.visible=burst&&!still
      trail.visible=!burst&&!still
      glow.visible=!still
      if(!burst){
        shell.position.set(e.x,height,e.y)
        if(still)shell.rotation.set(0,0,0)
        else if(height<=4&&!e.vz)shell.rotation.set(0,0,Math.PI/2)
        else shell.rotation.set(e.age*.31,0,e.age*.143)
        glow.position.set(e.x,height+4,e.y)
        glow.scale.setScalar(33+21*age)
        glow.material.color.setHex(safe?0x18ccff:0xff2a04)
        glow.material.opacity=.6+.34*Math.sin(age*(16+14*age))
        trail.material=safe?cool:hot
        if(!still)drawTrail(trail,e)
        return
      }
      const fade=Math.min(1,d/110),travel=1-(1-age)**3
      const altitude=Math.max(12,height)+(still?18:18*travel+42*age)
      fire.position.set(e.x,altitude,e.y)
      fire.quaternion.copy(cam.quaternion)
      fire.scale.setScalar(still?99:64+travel*114)
      uniforms.opacity.value=still?.38:.24+.67*fade
      glow.position.copy(fire.position)
      glow.material.color.setHex(0xff7615)
      glow.scale.setScalar(330)
      glow.material.opacity=fade*Math.max(0,1-2*age)
      if(still)return
      embers.position.set(e.x,height,e.y)
      for(const [i,v] of sparks.entries()){
        axis.set(v.x,v.y-155*age,v.z)
        transform.quaternion.setFromUnitVectors(up,axis.normalize())
        const width=.94*(1-age)
        transform.scale.set(width,12*width+.25,width)
        transform.position.set(v.x*age,v.y*age-77.5*age*age,v.z*age)
        transform.updateMatrix()
        embers.setMatrixAt(i,transform.matrix)
      }
      embers.instanceMatrix.needsUpdate=true
    }
    for(const g of s.grenades??[])show(g,false)
    for(const e of s.fx)if(e.type==='blast')show(e,true)
    for(;count<pool.length;count++)pool[count].group.visible=false
  }
  function dispose(){
    root.removeFromParent()
    for(const {ring,glow,fire,embers,trail} of pool){
      ring.material.dispose();glow.material.dispose();fire.material.dispose()
      embers.dispose();trail.dispose()
    }
    for(const resource of [plane,body,fleck,casing,hot,cool])resource.dispose()
  }
  return {update,dispose}
}
