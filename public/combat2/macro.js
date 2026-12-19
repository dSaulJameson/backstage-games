import * as T from './vendor/three.module.min.js'
import {createWallet,createWalletLinks} from './wallet.js'

const {sin,cos,PI}=Math
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b)

// A separate short-lens insert during the existing announcer and super beats.
// The clock here is the serialized duel clock, including for remote spectators.
export function insertCue(state,rematch,reduce){
  if(reduce)return
  if(state.cinematic){
    const {seat,age}=state.cinematic
    if(state.players[seat].id==='big-jay-oakerson')return {special:true,u:age/32}
  }else if(!rematch&&state.phase==='intro'&&state.round===1){
    const seat=state.age<64?0:1
    const age=state.age-64*seat
    if(age<36&&state.players[seat].id==='big-jay-oakerson'&&
       (!seat||state.players[0].id!==state.players[1].id))return {special:false,u:age/36}
  }
}

// Throw the marquee out of focus optically, before adding foreground rain.
// Painted bulbs are sampled from the actual club and move less than the links.
function marquee(scene,map){
  const clock={value:0}
  const bg=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{art:{value:map},clock},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`uniform sampler2D art; uniform float clock; varying vec2 v;
    void main(){
      vec2 p=vec2(.21,.26)+v*vec2(.57,.52)+vec2(clock*.055,.036*sin(clock*3.)+v.x*.048);
      vec3 c=texture2D(art,p,5.).rgb;
      vec3 mist=vec3(.02,.088,.24)*exp(-6.*length(v-vec2(.06,.78)));
      mist+=vec3(.88,.085,.02)*exp(-6.*length(v-vec2(.86,.45)));
      c=c*vec3(.66,.54,.7)+mist;
      gl_FragColor=vec4(c,1.);
    }`
  }))
  bg.frustumCulled=false
  bg.renderOrder=-10
  scene.add(bg)
  return clock
}

// One bounded offscreen target, with a depth-dependent circle of confusion.
// The focus plane follows the swivel. Near links bloom without washing out
// the leather grain in the plane of focus.
function lens(){
  const plate=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:0})
  const scene=new T.Scene(),camera=new T.Camera()
  const uniforms={art:{value:plate.texture},zbuf:{value:plate.depthTexture},focal:{value:1},aspect:{value:1},fade:{value:0},kick:{value:0}}
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:`varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`uniform sampler2D art,zbuf;
    varying vec2 p;
    uniform float aspect,focal,fade,kick;
    void main(){
      float z=texture2D(zbuf,p).r;
      float dist=.8/(8.-7.9*z);
      vec2 delta=(p-.5)*vec2(aspect,1.);
      float radius=min(.008,max(0.,abs(dist-focal)-.058)*.046);
      float blur=radius+kick*.003;
      vec3 c=texture2D(art,p).rgb;
      vec3 halo=vec3(0.);
      float w=1.;
      vec2 offset=vec2(0.,1.);
      for(int k=0;k<12;k++){
        offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
        vec2 stepDir=offset*vec2(1./aspect,1.)*sqrt((float(k)+.5)/12.);
        vec3 t=texture2D(art,p+stepDir*blur).rgb;
        float weight=1.+dot(t,t)*.8;
        c+=t*weight;
        w+=weight;
        vec3 hot=texture2D(art,p+stepDir*vec2(.038,.012)).rgb;
        halo+=hot*hot*hot;
      }
      c=c/w+halo*.032;
      c*=1.-.55*smoothstep(.20,1.12,length(delta));
      c*=1.-fade*.98;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }))
  quad.frustumCulled=false
  scene.add(quad)
  return {plate,uniforms,show:renderer=>renderer.render(scene,camera)}
}
export function createInsert(renderer,map){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.1,8)
  const clock=marquee(scene,map)
  const wallet=createWallet()
  const links=createWalletLinks(22)
  links.frustumCulled=false
  scene.add(wallet,links,new T.HemisphereLight(0xffedde,0x7655af,1.24))
  const chain=new T.Object3D(),v=new T.Vector3(),w=new T.Vector3()
  const tangent=new T.Vector3(1,0,0)
  const pass=lens()
  function light(color,x,y,z,power){
    const l=new T.DirectionalLight(color,power)
    l.position.set(x,y,z)
    scene.add(l)
    return l
  }
  const moon=light(0x60ccff,-2,1.3,-1,5)
  const amber=light(0xff7b36,1,.35,-.6,4)
  light(0xffe2b8,-.7,1.6,.65,2)
  const bar=new T.PointLight(0xffdbad,1,2,1.4)
  scene.add(bar)
  const dots=new T.BufferGeometry()
  const points=[],tints=[]
  for(let i=0;i<164;i++){
    const lamp=i<81
    points.push(lamp?(i%27-13)*.144:sin(i*75)*1.6,
      lamp?.36-(i/27|0)*.35+sin(i%27*.32)*.065:sin(i*474),
      lamp?-1.55:cos(i*74)*.69)
    tints.push(...(lamp?(i%27<9?[.19,.68,1]:[1,.45,.094]):i%2?[1,.76,.41]:[.54,.83,1]))
  }
  dots.setAttribute('position',new T.Float32BufferAttribute(points,3))
  dots.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  const sparks=new T.Points(dots,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    uniforms:{clock,scale:{value:1}},
    vertexShader:`varying vec3 rgb;varying float lamp;uniform float clock,scale;
      void main(){
        vec3 pt=position;
        lamp=step(pt.z,-1.);
        if(lamp<.5){
          pt.y=mod(pt.y-clock*.56,2.)-1.;
          pt.x+=clock*.17;
        }
        vec4 q=modelViewMatrix*vec4(pt,1.);
        gl_Position=projectionMatrix*q;
        gl_PointSize=scale*mix(3.+abs(pt.z)*10.,37.,lamp)/max(.6,-q.z*.42);
        rgb=color;
      }`,
    fragmentShader:`varying vec3 rgb;varying float lamp;
      void main(){
        vec2 v=2.*gl_PointCoord-1.;
        if(lamp<.5)v.x=(v.x-v.y*.23)*3.6;
        float d=length(v);
        float edge=1.-smoothstep(.73,1.,d);
        gl_FragColor=vec4(rgb,edge*(.64+.23*smoothstep(.42,.82,d)));
      }`
  }))
  scene.add(sparks)
  const size=new T.Vector2()
  return function draw({special,u}){
    renderer.getDrawingBufferSize(size)
    const ratio=Math.min(1,1512/size.x,900/size.y)
    const height=Math.round(size.y*ratio)
    pass.plate.setSize(Math.round(size.x*ratio),height)
    sparks.material.uniforms.scale.value=height/720
    camera.aspect=pass.uniforms.aspect.value=size.x/size.y
    const glide=smooth(0,.93,u)
    const snap=special?smooth(.81,1,u):0
    const pulse=sin(PI*u)
    clock.value=glide+Number(special)*.92
    const tilt=special?-.34+glide*.60+snap*.19:-1.18+.74*glide
    wallet.rotation.set(.28-.39*glide,.68-.97*glide,tilt,'ZXY')
    wallet.position.set(0,0,0)
    wallet.updateMatrixWorld()
    // Stagger alternate links by a quarter-turn and let the free end
    // travel toward the lens. The hanging line straightens on the snap.
    v.set(0,0,0)
    for(let i=0;i<links.count;i++){
      const bend=(special?1.14+glide*.55:1.03+.33*glide)+
        (1-snap)*(.56*Math.sin(i*.19+u*2.4)+.27*sin(i*.64+u*6))
      const depth=(.28+.25*sin(i*.38))*(1-snap)
      w.set(-sin(bend),-cos(bend),depth).normalize()
      chain.position.copy(v).addScaledVector(w,.064)
      chain.quaternion.setFromUnitVectors(tangent,w)
      chain.rotateX(.92+i*PI*.5+u*.45)
      chain.updateMatrix()
      links.setMatrixAt(i,chain.matrix)
      v.addScaledVector(w,.128)
    }
    links.instanceMatrix.needsUpdate=true
    const center=wallet.localToWorld(w.set(.31,0,.045))
    // Leave room at camera right for the move title.
    const span=special?.72+.08*glide+.14*snap:.24+.55*glide
    const width=span*camera.aspect
    const x=special?center.x+width*.248+snap*.20:center.x*glide-.055*(1-glide)
    const y=special?center.y:center.y*glide-.055*(1-glide)
    const z=span*.5/Math.tan(14*PI/180)
    camera.position.set(x,y,z)
    camera.rotation.set(0,0,.079*sin(u*4.3))
    camera.updateProjectionMatrix()
    moon.intensity=3+pulse*5
    amber.intensity=3+glide*4
    bar.position.set(-.49+1.38*u,.19-pulse*.12,.32)
    bar.intensity=.13+.32*pulse
    pass.uniforms.focal.value=z-center.z*(special?1:glide)
    pass.uniforms.fade.value=special?0:smooth(.90,1,u)
    pass.uniforms.kick.value=snap
    renderer.setRenderTarget(pass.plate)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    pass.show(renderer)
  }
}
