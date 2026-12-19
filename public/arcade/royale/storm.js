import * as T from '../../combat2/vendor/three.module.min.js'
import {dice,texture} from './district.js'

const vertex=`varying vec2 v;varying vec3 wp;void main(){v=uv;wp=(modelMatrix*vec4(position,1.)).xyz;
gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`
export function sky(scene){
  const r=dice(778)
  const clouds=texture(512,512,(c,w,h)=>{
    const raw=c.createImageData(w,h)
    for(let i=0;i<raw.data.length;i+=4){
      raw.data[i]=raw.data[i+1]=raw.data[i+2]=r()*256
      raw.data[i+3]=255
    }
    c.putImageData(raw,0,0)
  })
  clouds.colorSpace=T.NoColorSpace
  const uniforms={noiseMap:{value:clouds},time:{value:0},power:{value:0}}
  function volume(geo,fragment,params={}){
    const m=new T.Mesh(geo,new T.ShaderMaterial({uniforms,vertexShader:vertex,side:T.DoubleSide,
      fragmentShader:`
        varying vec2 v;varying vec3 wp;
        uniform float time,power;
        uniform sampler2D noiseMap;
        float n(vec2 p){return texture2D(noiseMap,p/512.).r;}
        float cloud(vec2 p){return n(p)*.48+n(p*2.32)*.27+n(p*4.73)*.16+n(p*12.42)*.09;}
        void main(){`+fragment+'\n#include <colorspace_fragment>\n}',
      depthWrite:false,...params}))
    scene.add(m)
    return m
  }
  const dome=volume(new T.SphereGeometry(6800,32,18),`
    vec3 dir=normalize(wp-cameraPosition);
    float elev=max(.0,dir.y);
    vec2 p=dir.xz*6./(elev+.12);
    float storm=cloud(p+vec2(time*.04,0.));
    float light=pow(max(dot(dir,normalize(vec3(.35,.34,-.7))),0.),12.);
    float cityGlow=pow(1.-elev,4.);
    vec3 sky=mix(vec3(.012,.016,.058),vec3(.065,.145,.28),cityGlow);
    sky+=vec3(.17,.053,.09)*pow(abs(dir.x),4.)*cityGlow;
    sky*=.4+storm*1.33;
    sky+=vec3(.28,.38,.47)*light*storm;
    sky+=vec3(.04,.145,.25)*power*storm;
    gl_FragColor=vec4(sky,1.);`,{side:T.BackSide})
  dome.renderOrder=-20
  const glow={transparent:true,blending:T.AdditiveBlending,forceSinglePass:true}
  const pillar=volume(new T.PlaneGeometry(580,3200),`
    float d=abs(v.x-.5)*2.;
    float curls=cloud(vec2(v.x*26.,v.y*17.-time*1.8));
    float band=pow(max(.0,1.-d),4.);
    float core=pow(max(0.,1.-d*4.),2.);
    float jets=n(vec2(v.x*74.,v.y*3.-time*4.));
    vec3 c=vec3(.09,.53,1.)*(band*(.15+curls)*(.4+jets)+core*2.);
    gl_FragColor=vec4(c,(.4+power*.6)*(1.-v.y));`,glow)
  const rim=volume(new T.CylinderGeometry(1,1,1,128,1,true),`
    float a=cloud(vec2(v.x*84.,v.y*5.-time*.78));
    float curtain=n(vec2(v.x*586.,time*2.+v.y*21.));
    float base=1.-smoothstep(.0,.16,v.y);
    float strands=pow(curtain,4.)*.78;
    float spark=pow(abs(sin(v.x*534.+a*2.+time)),60.);
    float fade=1.-smoothstep(.0,.8,v.y);
    float t=fade*(.09+a*a*.18+strands*.53+spark*.1)+base*.18;
    gl_FragColor=vec4(1.,.033+strands*.32,.24+a*.4,t);`,glow)
  const drops=new Float32Array(840*6)
  const rainGeo=new T.BufferGeometry()
  rainGeo.setAttribute('position',new T.BufferAttribute(drops,3))
  const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0x9bd2ff,transparent:true,opacity:.19,depthWrite:false,blending:T.AdditiveBlending}))
  rain.frustumCulled=false;scene.add(rain)
  const seeds=Float32Array.from({length:drops.length},r)
  return (cam,s,t,reduced)=>{
    const z=s.zone
    uniforms.time.value=t
    uniforms.power.value=z.phase%2?.6+.23*Math.sin(t*4):.15
    dome.position.copy(cam.position)
    pillar.position.set(z.tx,1600,z.ty)
    pillar.rotation.y=Math.atan2(cam.position.x-z.tx,cam.position.z-z.ty)
    rim.position.set(z.x,695,z.y);rim.scale.set(Math.max(1,z.r),1400,Math.max(1,z.r))
    rain.visible=!reduced
    if(!reduced){
      const wrap=n=>n-Math.floor(n)
      for(let i=0;i<drops.length;i+=6){
        const x=(wrap(seeds[i]-.04*t-cam.position.x/760)-.5)*760
        const y=wrap(seeds[i+1]-t*(1.4+seeds[i+4]))*370
        const zz=(wrap(seeds[i+2]-cam.position.z/760)-.5)*760
        drops[i]=x;drops[i+1]=y;drops[i+2]=zz
        drops[i+3]=x+.67;drops[i+4]=y+4+seeds[i+3]*12;drops[i+5]=zz
      }
      rain.position.set(cam.position.x,0,cam.position.z)
      rainGeo.attributes.position.needsUpdate=true
    }
  }
}

// A short luminance pyramid gives broad halos and tight glints in one pass.
export function grade(renderer){
  const target=new T.WebGLRenderTarget(1024,576,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
  const panel=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={pic:{value:target.texture},injury:{value:0},flash:{value:0},outside:{value:0}}
  panel.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D pic;uniform float injury,flash,outside;
    varying vec2 v;
    void main(){
      vec2 q=v-.5;
      // Follow high-contrast edges to soften thin wires and distant signs.
      vec2 px=1./vec2(textureSize(pic,0));
      vec3 col=textureLod(pic,v,0.).rgb;
      vec3 lum=vec3(.299,.587,.114);
      float N=dot(textureLod(pic,v+vec2(0.,px.y),0.).rgb,lum);
      float S=dot(textureLod(pic,v-vec2(0.,px.y),0.).rgb,lum);
      float E=dot(textureLod(pic,v+vec2(px.x,0.),0.).rgb,lum);
      float W=dot(textureLod(pic,v-vec2(px.x,0.),0.).rgb,lum);
      vec2 dir=vec2(N-S,W-E);
      float edge=length(dir);
      dir*=px*.69/max(.001,edge);
      vec3 smoothColor=.5*(textureLod(pic,v+dir,0.).rgb+textureLod(pic,v-dir,0.).rgb);
      col=mix(col,smoothColor,.58*smoothstep(.07,.44,edge));
      vec3 small=textureLod(pic,v,2.2).rgb;
      vec3 large=textureLod(pic,v,4.5).rgb;
      vec3 wide=textureLod(pic,v,6.).rgb;
      col+=max(small-.24,vec3(0.))*.22+max(large-.147,vec3(0.))*.31+wide*.083;
      col*=1.035-.96*dot(q,q);
      col=max(vec3(0.),col-vec3(.011,.011,.008));
      col=col*(2.04*col+.34)/(col*(1.84*col+.72)+.22);
      col+=vec3(.55,.014,.043)*injury*smoothstep(.08,.53,length(q));
      col+=vec3(.15,.036,.008)*flash;
      col+=vec3(.21,.001,.047)*outside*smoothstep(.12,.5,length(q));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  })))
  return (scene,cam,p,out,reduced)=>{
    target.setSize(renderer.domElement.width,renderer.domElement.height)
    uniforms.injury.value=p.hurt*(reduced?.03:.095)
    uniforms.flash.value=reduced?0:Math.max(0,p.fire-4)*.19
    uniforms.outside.value=out?1:0
    renderer.setRenderTarget(target);renderer.render(scene,cam)
    renderer.setRenderTarget(null);renderer.render(panel,lens)
  }
}
