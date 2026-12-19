import * as T from './vendor/three.module.min.js'
import {createFighter} from './rig.js'
import {createSpecials} from './specials.js'
import {createStreet} from './street.js'

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const PI=Math.PI

// Camera-relative club facade. The curb meets a real perspective ground plane.
// Keep the horizon steady while the camera tracks the fight along the Strip.
function club(scene,map){
  const uniforms={reflection:{value:null},mirrorGain:{value:0},art:{value:map},size:{value:new T.Vector2()},pan:{value:0},
    curb:{value:.29},roar:{value:0},feet:{value:new T.Vector4()},traffic:{value:0},
    zoom:{value:1},clock:{value:0},flash:{value:0},night:{value:0},crash:{value:0},strike:{value:new T.Vector2()},sweep:{value:0}}
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 screen;
      void main(){screen=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader:`varying vec2 screen;
      uniform sampler2D art; uniform float pan,zoom,clock,flash,night,crash;
      uniform vec2 size,strike;
      uniform float sweep,traffic,roar,curb;
      void main(){
        vec2 p=screen;
        p.x=(p.x-.5)*min(size.x/size.y/2.4*1.23,.97)/zoom+.5+pan;
        // Match the curb to the 3D street. Ease into the sky at the top
        // of the shot so the marquee clears the players' health bars.
        float wall=(p.y-curb)/(1.-curb);
        p.y=.20+wall*1.08-.24*max(0.,wall-.44);
        float extra=max(0.,p.y-1.);
        p.y=min(p.y,1.);
        vec2 d=p-.5;
        vec3 rgb=texture2D(art,p).rgb;
        // A little optical softness behind the playing plane keeps the broken
        // white lettering and crowd detail from competing with silhouettes.
        vec2 texel=vec2(.00045,.001);
        vec3 wrap=(texture2D(art,p+texel).rgb+texture2D(art,p-texel).rgb+
          texture2D(art,p+texel*vec2(-1.,1.)).rgb+texture2D(art,p+texel*vec2(1.,-1.)).rgb)*.25;
        rgb=mix(rgb,wrap,.21+.49*night);
        rgb=mix(rgb,vec3(.012,.018,.095),smoothstep(.982,1.009,p.y+extra));
        float pulse=sin(clock*4.)*.04+.93;
        float edge=dot(d,d);
        float bulb=step(.46,rgb.r);
        rgb*=mix(.59,pulse,bulb)*(.96-.82*edge);
        float glow=sin(6.28*fract(clock*.16+p.x))*0.5+.5;
        rgb+=vec3(.012,.046,.096)*pow(glow,3.)*(1.-smoothstep(0.,.54,abs(p.y-.38)));
        // Light sources stay locked to the facade and spectators through pans.
        vec2 lens=(p-vec2(.417,.485))*vec2(2.4,1.);
        vec2 phone=(p-vec2(.719,.53))*vec2(2.4,1.);
        float pop=exp(-55.*length(lens))*pow(max(0.,cos(clock*1.24-2.)),160.);
        pop+=exp(-65.*length(phone))*pow(max(0.,cos(clock*1.71-4.)),160.);
        pop+=roar*(exp(-46.*length(lens))*pow(max(0.,sin(clock*21.)),6.)
          +exp(-40.*length(phone))*pow(max(0.,cos(clock*29.)),6.));
        rgb+=vec3(.56,.78,1.)*pop;
        vec2 neon=(p-vec2(.923,.59))*vec2(2.4,1.);
        vec2 sign=(p-vec2(.50,.86))*vec2(2.4,1.);
        rgb+=vec3(1.,.015,.14)*.27*exp(-14.*length(neon))*(.96+.04*sin(15.*clock));
        rgb+=vec3(1.,.49,.11)*.19*exp(-9.*length(sign));
        float beam=exp(-5.*abs(screen.x-traffic)-22.*abs(p.y-.27));
        rgb+=vec3(.28,.59,1.)*beam*sweep;
        float tail=exp(-6.*abs(screen.x-traffic+.38)-70.*abs(p.y-.295));
        rgb+=vec3(1.,.014,.028)*tail*sweep;
        rgb*=1.-.63*smoothstep(.88,1.,screen.y);
        // Cool haze in the audience, pools of tungsten under the signage.
        float mist=exp(-38.*pow(abs(screen.y-curb-.11),2.));
        float ray=(screen.x-.19+.37*(screen.y-.74));
        float key=exp(-48.*ray*ray);
        float fill=exp(-56.*pow(abs(screen.x-.85-.35*(screen.y-.75)),2.));
        rgb*=vec3(.64,.62,.77)*(.93-.48*mist);
        rgb+=vec3(.037,.105,.242)*(key*.48+mist*.12);
        rgb+=vec3(.24,.033,.083)*fill*(.44+.58*mist);
        rgb+=vec3(.32,.14,.054)*wrap*wrap;
        rgb*=1.-night*.77;
        vec2 contact=(screen-strike)*vec2(size.x/size.y,1.);
        rgb+=flash*vec3(.92,.38,.09)*exp(-5.*length(contact));
        // A single etched impact frame dissolves with the hit stop.
        if(crash>.001){
          float angle=atan(contact.y,contact.x+.00001);
          float radius=length(contact);
          float fan=sin(25.*angle+1.3*sin(8.*angle))+sin(64.*angle)*.54;
          float shard=smoothstep(.56,1.28,fan-.31*radius);
          float ink=smoothstep(.1,.53,radius)*smoothstep(.16,1.,sin(angle*91.));
          float core=1.-smoothstep(.13,.24,radius-.13*max(0.,fan));
          vec3 plate=mix(rgb*.17,vec3(.024,.06,.18),ink);
          plate+=vec3(1.,.33,.044)*shard*exp(-1.8*radius);
          plate+=vec3(1.,.76,.23)*core;
          rgb=mix(rgb,plate,crash);
        }
        rgb*=1.-.26*smoothstep(.35,.70,length(screen-.5));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`
  }))
  plane.frustumCulled=false
  plane.renderOrder=-10
  scene.add(plane)
  return uniforms
}

function shadow(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d')
  const grad=c.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#03010b')
  grad.addColorStop(.48,'#03010bcb')
  grad.addColorStop(1,'#03010b00')
  c.fillStyle=grad
  c.fillRect(0,0,128,128)
  const mesh=new T.Mesh(new T.PlaneGeometry(2.8,1.55), new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas), transparent:true,depthWrite:false
  }))
  mesh.rotation.x=-PI/2
  mesh.renderOrder=-1
  return mesh
}
function street(scene,uniforms){
  // Wet tarmac, with the crowd and marquee reflected between puddles.
  const ground=new T.Mesh(new T.PlaneGeometry(65,40),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 world;
      void main(){vec4 pos=modelMatrix*vec4(position,1.);world=pos.xyz;gl_Position=projectionMatrix*viewMatrix*pos;}`,
    fragmentShader:`uniform vec2 size,strike;uniform sampler2D art;uniform float pan,night,flash,zoom,sweep,traffic,curb;
    uniform sampler2D reflection;
    uniform float mirrorGain;
    uniform vec4 feet; varying vec3 world;
    float hash(vec2 p){return fract(sin(dot(p,vec2(37.32,45.17)))*4297.52);}
    float shade(vec2 pos,float ripple){
      float z=world.z-pos.y*2.;
      float x=abs(world.x-pos.x+ripple*.18);
      float legs=1.-smoothstep(.12,.39,abs(x-.41));
      return mix(legs,1.-smoothstep(.27,.77,x),smoothstep(.05,2.,z))
        *smoothstep(-.26,.42,z)*(1.-smoothstep(1.8,5.,z));
    }
    void main(){
      vec2 q=gl_FragCoord.xy/size;
      float x=(q.x-.5)*min(size.x/size.y/2.4*1.23,.97)/zoom+.5+pan;
      float grit=hash(floor(world.xz*65.));
      float streak=hash(floor(world.xz*vec2(7.,84.)));
      float y=.19*(1.-exp(-.21*max(0.,world.z+3.4)));
      vec3 road=texture2D(art,vec2(x+world.x*.006, .195-y)).rgb;
      vec3 facade=texture2D(art,vec2(x+.014*(streak-.5),.28+y*1.7)).rgb;
      vec3 color=road*.67+facade*(.05+.16*grit)*streak+vec3(.008,.009,.017)*grit;
      color+=vec3(.94,.27,.031)*flash*exp(-13.*abs(strike.x-q.x))*(.08+.6*streak);
      color+=vec3(.24,.48,.92)*sweep*exp(-7.*abs(q.x-traffic+.048*(streak-.5)))*(.08+grit*.59);
      color+=vec3(.78,.023,.043)*sweep*exp(-11.*abs(q.x-traffic+.38+.09*(streak-.5)))*grit*.47;
      vec2 uv=vec2(q.x+.003*(grit-.5)+.009*(streak-.5),1.-q.y+(grit-.5)*.009);
      vec4 mirrored=texture2D(reflection,uv);
      float brushed=mix(.23,.77,grit)*(.65+.5*streak)*mirrorGain;
      color*=vec3(.66,.67,.79);
      color+=vec3(.06,.17,.43)*exp(-99.*pow(abs(q.x-.18+.1*(streak-.5)),2.))*grit;
      color+=vec3(.54,.035,.079)*exp(-94.*pow(abs(q.x-.79+.1*(streak-.5)),2.))*grit;
      color=color*(1.-mirrored.a*brushed)+mirrored.rgb*brushed;
      color*=1.-.79*max(shade(feet.xy,streak-.5),shade(feet.zw,grit-.5));
      float gold=abs(mod(world.x+1.075,2.15)-1.075+.12*(streak-.5));
      color+=vec3(.49,.25,.06)*grit*exp(-18.*gold-2.*abs(world.z+2.19));
      gl_FragColor=vec4(color*(1.-.55*night)+flash*.2,1.-smoothstep(curb-.087,curb,q.y));
      #include <colorspace_fragment>
    }`
  }))
  ground.rotation.x=-PI/2
  ground.position.y=-.014
  ground.renderOrder=-3
  scene.add(ground)
  return ground
}

export async function setupArena(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(20,16/9,.1,60)
  const texture=await new T.TextureLoader().loadAsync(new URL('./store.webp',import.meta.url).href)
  let rigs=[],pair='',generation=0
  texture.colorSpace=T.SRGBColorSpace
  const uniforms=club(scene,texture)
  const road=street(scene,uniforms)
  // Mirror just the two moving fighters into a small texture. Reuse the
  // main skeletons and exclude the road and facade to avoid feedback.
  const mirror=new T.PerspectiveCamera()
  const puddles=new T.WebGLRenderTarget(416,224,{depthBuffer:true})
  uniforms.reflection.value=puddles.texture
  const streetView=createStreet(scene,camera)
  scene.add(new T.HemisphereLight(0xfff3e0,0x7760af,1.55))
  function light(color,intensity,x,y,z){
    const l=new T.DirectionalLight(color,intensity)
    l.position.set(x,y,z)
    scene.add(l)
    return l
  }
  const key=light(0xffe4ca,1.86,3,6,5)
  const blue=light(0x38baff,3,-5,3,-4)
  const red=light(0xff4f35,3,5,3,-4)
  const point=new T.Vector3()
  const spark=new T.PointLight(0xffc458,0,6,1.7)
  scene.add(spark)
  scene.traverse(o=>{if(o.isLight)o.layers.enable(1)})
  const shadows=[shadow(),shadow()]
  scene.add(...shadows)
  const specials=createSpecials(scene)
  const dust=new T.BufferGeometry()
  const motes=Array.from({length:74},()=>[(Math.random()-.5)*17,Math.random()*6,Math.random()*3-1])
  dust.setAttribute('position',new T.Float32BufferAttribute(motes.flat(),3))
  const specks=new T.Points(dust,new T.PointsMaterial({color:0xffc888,opacity:.54,transparent:true,depthWrite:false,size:.041}))
  scene.add(specks)
  let cx=0, cy=1.56, height=4.8, last=0, w=0, h=0, orbit=0, cut=false
  function draw(state,time){
    const width=canvas.clientWidth, view=canvas.clientHeight
    if(!width||!view)return
    if(w!==width||h!==view){
      w=width;h=view
      const dpr=Math.min(devicePixelRatio,1.6,Math.sqrt(2160000/(w*h)))
      renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false)
      renderer.getDrawingBufferSize(uniforms.size.value)
      camera.aspect=w/h
    }
    const [a,b]=state.players
    rigs.forEach((f,i)=>{
      const p=state.players[i],s=shadows[i]
      f.root.position.set(p.x,p.y,0)
      f.update(p,time)
      s.position.set(p.x,.014,0)
      s.material.opacity=1/(1+p.y*.7)
      s.scale.setScalar((p.id==='joe-rogan'?.42:1)*(1+p.y*.16))
    })
    specials(state,rigs,time)
    const motion=!reduced.matches
    const dt=clamp(time-last,0,.08)
    last=time
    const hit=state.events.findLast(e=>['hit','ko','parry','tech','burst'].includes(e.type)&&e.age<14)
    const force=hit?Math.pow(1-hit.age/14,2)*(hit.move==='punch'?.58:1):0
    const superMove=state.players.find(p=>p.action==='special')
    const charge=superMove?Math.sin(Math.min(1,superMove.progress*1.65)*PI):0
    const distance=Math.abs(a.x-b.x)
    const rise=Math.max(a.y,b.y)
    let focus=(a.x+b.x)/2
    let framing=Math.max(3.97+rise*1.38,(distance+2.94)/camera.aspect)
    let targetY=1.56+rise*.60
    const tiny=p=>p.id==='joe-rogan'
    if(tiny(a)&&tiny(b)){
      framing=Math.max(2.21+rise,(distance+1.64)/camera.aspect)
      targetY=.84+rise*.57
    }
    if(motion&&state.phase==='intro'&&state.round===1&&state.age<146){
      const u=state.age
      focus=u<64?a.x:b.x
      const slide=Math.min(1,(u%64)/54)
      framing=2.77+.57*slide
      targetY=1.78-.21*slide
      if(u<120)focus+=(u<64?1:-1)*framing*camera.aspect*.22
      if(tiny(u<64?a:b)){framing=1.65;targetY=.63}
      if(u>=120){const t=(u-120)/26;focus=b.x*(1-t)+(a.x+b.x)/2*t;framing+=(4.34-framing)*t;targetY+=(1.52-targetY)*t}
    }else if(motion&&['over','between'].includes(state.phase)&&state.winner>=0&&state.age>30){
      focus=state.players[state.winner].x
      framing=3.83
      if(tiny(state.players[state.winner])){framing=1.85;targetY=.61}
    }
    const grapple=motion&&state.players.find(p=>p.action==='throw')
    const spin=grapple?Math.sin(PI*grapple.progress):0
    if(grapple){
      framing=Math.max(3.85+rise*1.02,(distance+2.72)/camera.aspect)
      targetY=1.39+rise*.55
    }
    const star=motion&&state.cinematic&&state.players[state.cinematic.seat]
    road.visible=!star
    const beat=star?state.cinematic.age/32:0
    if(star){
      // A cut to the performer's side of the street leaves space for the title.
      framing=2.52-.37*beat
      focus=star.x+star.dir*Math.min(1.15,framing*camera.aspect*.22)
      if(tiny(star)){framing=1.12-.14*beat;focus=star.x+star.dir*Math.min(.46,framing*camera.aspect*.24)}
    }
    // Isolate the performer in the cut-in. A nearby rival would otherwise
    // cover their face. Cut straight back to the full stage on the release.
    rigs.forEach((rig,i)=>{
      const solo=motion&&state.phase==='intro'&&state.round===1&&state.age<120
      const onCamera=(!star||star.seat===i)&&(!solo||i===(state.age<64?0:1))
      rig.root.visible=onCamera&&rig.root.visible
      shadows[i].visible=onCamera
    })
    const jumpCut=star||cut||state.phase==='intro'&&(state.age<6||state.age>=64&&state.age<69)
    cut=!!star
    const follow=jumpCut?1:1-Math.exp(-dt*11)
    cx+=(focus-cx)*follow
    height+=(framing-height)*(framing>height?Math.max(follow,.45):follow)
    cy+=(targetY-cy)*Math.max(.35,follow)
    if(star)cy=(tiny(star)?.58:1.83)+star.y
    const shake=motion?force*.052:0
    const heavy=hit?.move==='special'||hit?.move==='throw'||hit?.type==='ko'
    const frame=height*(hit?.type==='burst'&&motion?1+.115*force:motion?1-(heavy?.112:.035)*force-.048*charge:1)
    camera.fov=2*Math.atan(frame/26)*180/PI
    const arc=grapple?grapple.dir*spin*(2.3-5.1*grapple.progress):charge*(superMove?.dir||0)*1.23
    orbit=motion?orbit+(arc-orbit)*follow:0
    const track=star?star.dir*(2.1-1.79*beat):orbit
    camera.position.set(cx+shake*Math.sin(time*136)+track,cy+(star?-.62:1.65-spin*1.08)+shake*Math.cos(time*112),13)
    camera.lookAt(cx,cy,0)
    if(motion&&heavy)camera.rotateZ(force*.021*(hit.dir||1))
    if(star)camera.rotateZ(.044*star.dir*(1-beat))
    if(grapple)camera.rotateZ(.038*spin*grapple.dir)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    uniforms.curb.value=star?.22:clamp(.5+.5*point.set(cx,0,-3.63).project(camera).y,.14,.39)
    uniforms.feet.value.set(a.x,a.y,b.x,b.y)
    uniforms.roar.value=streetView(state,time,motion,star,frame,cx,distance)
    if(hit){
      point.set(hit.x,hit.y,0).project(camera)
      uniforms.strike.value.set(.5+.5*point.x,.5+.5*point.y)
    }
    uniforms.pan.value=clamp(cx*.014-track*.029,-.079,.079)
    uniforms.zoom.value=Math.max(1.16,1.18-(frame-4.4)*.04)
    const traffic=(time%8)*.68-.48
    const sweep=motion?clamp(2.5-2.2*Math.abs(traffic-.69),0,1):0
    uniforms.traffic.value=traffic
    uniforms.sweep.value=sweep
    uniforms.night.value=star?1.17:charge*.64+spin*.42
    uniforms.crash.value=motion&&(heavy||hit?.type==='burst')?force:0
    uniforms.flash.value=motion?force*(heavy?.86:.45):0
    key.intensity=star?1.36:1.86
    blue.intensity=3+1.46*sweep+charge*2
    red.intensity=3+charge*2+force
    uniforms.clock.value=motion?time:0
    if(hit)spark.position.set(hit.x,hit.y,.9)
    spark.intensity=motion?force*6:0
    if(motion){
      const v=dust.attributes.position
      motes.forEach(([x,y,z],i)=>v.setXYZ(i,x+.27*Math.sin(time*.6+i),(y+time*(.15+.02*(i%7)))%6,z))
      v.needsUpdate=true
    }
    const reflect=!!rigs.length&&!star&&camera.aspect>1.1
    uniforms.mirrorGain.value=reflect?1:0
    if(reflect){
      mirror.copy(camera);mirror.layers.set(1)
      mirror.position.y=-camera.position.y
      mirror.lookAt(cx,-cy,0)
      renderer.setRenderTarget(puddles)
      renderer.setClearAlpha(0)
      renderer.render(scene,mirror)
      renderer.setRenderTarget(null)
    }
    renderer.render(scene,camera)
  }
  draw.prepare=async players=>{
    const request=++generation,key=players.map(p=>p.id).join('/')
    if(key===pair)return
    const next=players.map(p=>createFighter(p.id))
    const ready=await Promise.all(next.map(f=>f.ready))
    if(request!==generation||!ready.every(Boolean)){
      next.forEach(f=>f.dispose())
      if(request===generation)throw Error('Fighter art unavailable')
      return
    }
    for(const f of rigs){scene.remove(f.root);f.dispose()}
    rigs=next
    pair=key
    for(const f of rigs){f.root.traverse(o=>o.layers.enable(1));scene.add(f.root)}
  }
  return draw
}
