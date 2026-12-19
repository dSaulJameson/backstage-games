// Street furniture, outlying towers and road. One city unit is about two cm.
import * as T from '../../combat2/vendor/three.module.min.js'
import {addCar} from './cars.js'
const PI=Math.PI,TAU=2*PI
export function dice(seed=8842){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
export function texture(w,h,paint){
  const el=document.createElement('canvas');el.width=w;el.height=h
  paint(el.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(el)
  tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=4
  return tex
}
export function halo(){
  return texture(128,128,c=>{
    const f=c.createRadialGradient(64,64,0,64,64,64)
    for(const [p,a] of [[0,1],[.08,.72],[.29,.28],[.7,.06],[1,0]])f.addColorStop(p,'rgba(255,255,255,'+a+')')
    c.fillStyle=f;c.fillRect(0,0,128,128)
  })
}
function noise(){
  const rng=dice(),n=512
  const tex=texture(n,n,c=>{
    const d=c.createImageData(n,n),pix=d.data
    const grid=Float32Array.from({length:n*n},rng)
    function field(x,y,k){
      const u=x/k,v=y/k,i=u|0,j=v|0,f=u-i,h=v-j,m=n/k-1
      const a=grid[(i&m)+(j&m)*n],b=grid[(i+1&m)+(j&m)*n],l=grid[(i&m)+(j+1&m)*n],r=grid[(i+1&m)+(j+1&m)*n]
      return (a+(b-a)*f)*(1-h)+(l+(r-l)*f)*h
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=4*(x+y*n)
      pix[i]=255*rng()
      pix[i+1]=255*(.46*field(x,y,64)+.27*field(x,y,32)+.18*field(x,y,16)+.09*field(x,y,4))
      pix[i+2]=255*(.6*field(x,y,8)+.25*field(x,y,2)+.15*rng())
      pix[i+3]=255
    }
    c.putImageData(d,0,0)
  })
  tex.colorSpace=T.NoColorSpace
  return tex
}

export function road(scene,mirror,map){
  const uniforms={wet:{value:mirror.texture},noiseTex:{value:noise()},vp:{value:new T.Matrix4()},
    city:{value:new T.Vector2(map.w,map.h)},time:{value:0}}
  const mat=new T.ShaderMaterial({uniforms,
    vertexShader:`varying vec3 wp;
      void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`
      varying vec3 wp;
      uniform sampler2D wet,noiseTex;
      uniform mat4 vp;
      uniform float time;
      uniform vec2 city;
      void main(){
        vec2 p=wp.xz;
        vec3 tex=texture2D(noiseTex,p/384.).rgb;
        vec3 grit=texture2D(noiseTex,p/105.).rgb;
        float dist=length(wp-cameraPosition);
        vec2 block=abs(mod(p-vec2(80.),vec2(690.,620.))-vec2(345.,310.));
        vec2 gap=vec2(345.,310.)-block;
        bool along=gap.y<gap.x;
        float d=min(gap.x,gap.y),u=along?p.x:p.y;
        float paint=1.-smoothstep(1.6,2.3,abs(d-4.));
        paint*=smoothstep(78.,87.,max(gap.x,gap.y));
        float crossroad=step(73.,max(gap.x,gap.y))*step(max(gap.x,gap.y),117.)*step(d,63.);
        float bars=crossroad*step(mod(d+4.,17.),10.);
        bars+=step(abs(d-77.),1.5)*step(mod(u,64.),35.)*step(125.,max(gap.x,gap.y));
        float wear=smoothstep(.2,.62,tex.r*.48+grit.b*.31+tex.g*.21);
        vec3 albedo=mix(vec3(.019,.026,.049),vec3(.072,.081,.112),tex.g);
        albedo=mix(albedo,vec3(.77,.34,.048),paint*wear);
        albedo=mix(albedo,vec3(.38,.44,.53),min(1.,bars)*wear);
        float puddle=smoothstep(.48,.63,tex.g*.76+grit.g*.24);
        float rough=mix(.95,.19,puddle);
        vec4 proj=vp*vec4(wp,1.);
        vec2 uv=proj.xy/proj.w*.5+.5;
        vec2 ripple=(vec2(tex.b,grit.b)-.5)*rough*vec2(.053,.23);
        ripple+=vec2(.0006,.0027)*sin(p.y*1.2+p.x*.18+time*5.+tex.b*12.);
        uv=clamp(uv+ripple,.005,.995);
        vec2 blur=vec2(0.,.008*rough);
        vec3 reflectance=texture2D(wet,uv).rgb*.38+
          (texture2D(wet,uv+blur).rgb+texture2D(wet,uv-blur).rgb)*.22+
          (texture2D(wet,uv+blur*3.).rgb+texture2D(wet,uv-blur*3.).rgb)*.09;
        float fresnel=pow(1.-abs(cameraPosition.y)/dist,3.);
        float rim=1.-smoothstep(0.,1.,abs(d-38.)*.05);
        vec3 col=albedo*(.59+grit.r*.65+tex.b*.31-rim*.21)+reflectance*(.21+.42*puddle+.25*fresnel)*(grit.r*.38+.81);
        float edge=min(min(p.x,p.y),min(city.x-p.x,city.y-p.y));
        if(edge<0.)col*=.15;
        if(edge<8.)col=mix(col,vec3(1.,.116,.026),step(0.,edge)*step(mod(p.x+p.y,24.),16.)*.85);
        gl_FragColor=vec4(mix(col,vec3(.048,.085,.163),smoothstep(410.,2260.,dist)),1.);
        #include <colorspace_fragment>
      }`})
  const floor=new T.Mesh(new T.PlaneGeometry(map.w+4000,map.h+4000),mat)
  floor.rotation.x=-PI/2;floor.position.set(map.w/2,0,map.h/2);scene.add(floor)
  return {floor,uniforms}
}

function windows(random){
  const tex=texture(512,1024,(g,w,h)=>{
    g.fillStyle='#18213a';g.fillRect(0,0,w,h)
    for(let j=0;j<32;j++){
      const bright=random()
      g.fillStyle='#090e20';g.fillRect(0,j*32,w,6)
      for(let i=0;i<16;i++){
        const x=i*32,y=j*32
        g.fillStyle='#10182a';g.fillRect(x,y,3,32)
        g.fillStyle=['#253654','#18213d','#1b2e44','#0b1630'][i%4]
        g.fillRect(x+4,y+8,25,19)
        if(random()<.27+bright*.3){
          g.fillStyle=bright>.9?'#a3dcff':random()<.6?'#ffc781':'#70cbff'
          g.globalAlpha=random()*.88+.12;g.fillRect(x+5,y+9,23,17)
          g.fillStyle='#ffffff';g.fillRect(x+5,y+9,23,2);g.globalAlpha=1
          g.fillStyle='#111c34aa';g.fillRect(x+6+random()*15,y+16,5,11)
        }
        g.fillStyle='#0a1020';g.fillRect(x+15,y+8,2,20)
      }
    }
  })
  return tex
}

export function streets(scene,map){
  const r=dice(),w=map.w,h=map.h
  const lit=new T.MeshStandardMaterial({roughness:.4,metalness:.23})
  const lamp=new T.MeshBasicMaterial(),concrete=new T.MeshLambertMaterial()
  const tower=new T.MeshBasicMaterial({map:windows(r)})
  const geom=new T.BoxGeometry(),pipe=new T.CylinderGeometry(1,1,1,10)
  const alpha=halo(),glare=new T.MeshBasicMaterial({map:alpha,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
  const shade=new T.MeshBasicMaterial({map:alpha,transparent:true,depthWrite:false,color:0x000006})
  const plane=new T.PlaneGeometry(),m=new T.Matrix4(),q=new T.Quaternion(),color=new T.Color()
  const buckets=new Map()
  let batch='edge'
  function add(shape,mat,x,y,z,sx,sy,sz,col,ax=0,ay=0,az=0){
    const key=batch+'_'+shape.id+'_'+mat.id
    if(!buckets.has(key))buckets.set(key,{shape,mat,pieces:[]})
    q.setFromEuler(new T.Euler(ax,ay,az,'YXZ'))
    m.compose(new T.Vector3(x,y,z),q,new T.Vector3(sx,sy,sz))
    buckets.get(key).pieces.push([m.clone(),color.set(col).clone()])
  }
  const box=(x,y,z,a,b,c,col,mat=lit,rot=0,tilt=0)=>add(geom,mat,x,y,z,a,b,c,col,tilt,rot)
  const disc=(x,z,a,b,col)=>add(plane,glare,x,1.1,z,a,b,1,col,-PI/2)
  const shadow=(x,z,a,b)=>add(plane,shade,x,.27,z,a,b,1,0xffffff,-PI/2)
  // Break up the silhouette with rooftop penthouses, red strobes and radio masts.
  for(let i=0;i<176;i++){
    const side=i%4,d=185+r()*1580
    const x=side<2?(side?w+d:-d):r()*(w+1440)-720
    const z=side>1?(side===2?h+d:-d):r()*(h+1440)-720
    const a=145+r()*250,b=180+r()**2*1370
    box(x,b/2,z,a,b,a,0xfffaff,tower)
    box(x,b+18,z,a*.7,37,a*.7,0x18243b,concrete)
    if(i%3===0){
      box(x,b+81,z,4,124,4,0x0e1329)
      box(x,b+145,z,6,6,6,0xff1547,lamp)
      box(x+a*.5,b*.59,z,2,b*.8,4,i%2?0x5487ff:0xff3a81,lamp)
    }
  }
  for(const axis of [0,1])for(const side of [0,1]){
    const a=axis?h:w,edge=side?(axis?w:h)+6:-6
    for(let v=0;v<a;v+=82){
      const x=axis?edge:v+41,z=axis?v+41:edge
      box(x,20,z,axis?12:80,40,axis?80:12,0x4d5063,concrete)
      box(x,38,z,axis?13:66,4,axis?66:13,0xff4e39,lamp)
      box(x,63,z,3,76,3,0x303243)
      for(let j=0;j<4;j++)box(x,54+j*15,z,axis?1:82,.84,axis?82:1,0x444967)
    }
  }
  for(const [index,b] of map.blocks.entries()){
    const x=b.x+b.w/2,z=b.y+b.h/2
    batch=(x/1380|0)+'/'+(z/1240|0)
    if(b.kind==='club'||b.kind==='shop'){
      const depth=b.h/2+19,wide=b.w/2+20
      box(x,1.5,z,2*wide,3,depth*2,0x48516b,concrete)
      for(const dir of [-1,1]){
        for(let i=-wide;i<wide;i+=50)box(x+i+24,2,z+dir*depth,47,4,5,0x8691a2,concrete)
        for(let i=-depth;i<depth;i+=50)box(x+dir*wide,2,z+i+24,5,4,47,0x748097,concrete)
        if(b.club==='store')continue
        const sx=x+dir*(wide-16),sz=z+depth-11
        add(pipe,lit,sx,83,sz,2,162,2,0x242337)
        add(pipe,lit,sx,15,sz,5,24,5,0x252736)
        box(sx,163,sz+18,3,3,42,0x252634)
        box(sx,161,sz+40,13,6,22,0x1a2131)
        const warm=(index%4===1||dir===1)
        box(sx,157,sz+40,11,2,20,warm?0xffedc6:0xc2e6ff,lamp)
        disc(sx,sz+44,174,189,warm?0xb68152:0x4b73a2)
        add(plane,glare,sx,153,sz+44,114,82,1,warm?0xffc174:0x9bcfff)
        if(dir===1){
          box(sx,101,sz,5,32,31,0x30303d)
          for(let j=0;j<3;j++)add(pipe,j===index%3?lamp:lit,sx,91+9*j,sz+16,3,3,3,j===index%3?[0x22ffbc,0xffbc22,0xff1630][j]:0x141523,PI/2)
        }
      }
      const light=b.club?({store:0xf62542,cave:0x15de90,stand:0xffb86a,cellar:0xf96124,mothership:0x4f76ff})[b.club]:0x513e71
      disc(x,z+depth+18,b.w*1.6,190,light)
      for(let i=0;i<4;i++){
        const dx=x+(r()-.5)*b.w
        box(dx,3.5,z+depth+9,4+r()*6,.4,7,i%2?0xc4b097:0xc8ced5,concrete,r()*PI)
      }
    }else if(b.kind==='car'){
      const rot=b.w>b.h?PI/2:0
      addCar(add,x,z,rot,index)
      shadow(x,z,b.w*2.3,b.h*2.3)
      shadow(x,z,b.w*1.64,b.h*1.52)
      disc(x+Math.sin(rot)*93,z+Math.cos(rot)*93,rot?177:86,rot?86:177,0xb5a580)
      disc(x-Math.sin(rot)*74,z-Math.cos(rot)*74,96,85,0xda1522)
      for(const dir of [-1,1]){
        for(const axle of [-37,37]){
          shadow(x+(rot?axle:dir*27),z+(rot?dir*27:axle),rot?49:36,rot?36:49)
        }
        const px=x+Math.sin(rot)*59+Math.cos(rot)*dir*20
        const pz=z+Math.cos(rot)*59-Math.sin(rot)*dir*20
        add(plane,glare,px,24,pz,61,31,1,0xffecb7,0,rot)
        add(plane,glare,px-118*Math.sin(rot),26,pz-118*Math.cos(rot),54,28,1,0xff163b,0,rot)
      }
    }else{
      const crate=b.kind==='crate',a=b.w,d=b.h,y=crate?64:43
      shadow(x,z,a*2.5,d*2.5)
      // Share the two painted panels for the lifetime of this street batch.
      // Use a separate seed so the placement of other street props stays stable.
      const key=crate?'casePanel':'roadPanel'
      const panel=add[key]??=new T.MeshBasicMaterial({map:texture(512,crate?512:128,(c,w,h)=>{
        const rand=dice(342)
        function fill(col,u,v,l,j){c.fillStyle=col;c.fillRect(u,v,l,j)}
        const paint=c.createLinearGradient(0,0,0,h)
        paint.addColorStop(0,'#101326');paint.addColorStop(.35,'#3b4d69');paint.addColorStop(1,'#192334')
        fill(paint,0,0,w,h)
        if(crate){
          fill('#131c2c',20,20,472,472);fill('#516079',25,25,462,460);fill(paint,28,30,456,456)
          for(let j=0;j<5;j++){
            const u=54+j*88
            fill('#536888',u,55,52,165);fill('#121d30',u,51,52,165);fill('#273951',u+5,66,42,149)
          }
          fill('#df8b25',0,246,w,48)
          for(let j=0;j<13;j++){
            c.save();c.translate(86+j*29,264);c.rotate(.49);fill('#292134',-7,-28,15,58);c.restore()
          }
          c.fillStyle='#bdc9d7';c.font='900 84px Arial';c.fillText('B-07',52,396)
          c.font='bold 23px Arial';c.fillText('BACKSTAGE   /   TOUR',56,439)
          fill('#a0a3a0',344,335,109,77)
          for(let u=351;u<446;u+=3+rand()*5)fill('#141d2c',u,342,1+rand()*4,53)
        }else{
          fill('#b8babd',0,5,w,118)
          for(let u=-128;u<550;u+=112){
            c.save();c.translate(u,64);c.rotate(.62);fill('#db4117',0,-115,53,230);c.restore()
          }
          fill('#121826',0,0,w,7);fill('#263044',0,h-7,w,7)
        }
        for(const u of [12,w-12])for(const v of [16,h-16]){
          fill('#06162c',u-5,v-4,10,11);fill('#8396a8',u-4,v-4,8,7)
        }
        for(let j=0;j<10500;j++)fill(rand()<.6?'#02082037':'#eadabd2a',rand()*w,rand()*h,rand()*4,rand()*3)
      })})
      if(crate){
        // A touring flight case with reinforced corners and a recessed lid.
        box(x,31,z,a-3,60,d-3,0x1c273f)
        for(const j of [-1,1]){
          box(x,32+j*26,z,a,5,d,0x637285)
          box(x+j*(a/2-4),61,z,5,5,d-5,0x141d2b)
          for(const k of [-1,1]){
            const u=x+j*(a/2-3),v=z+k*(d/2-3)
            box(u,32,v,5,y-2,5,0x435069)
            for(const h of [5,59])box(u,h,v,7,10,7,0x192336)
          }
          add(plane,panel,x,31,z+j*(d/2-1.3),a-10,45,1,0xffffff,0,j<0?PI:0)
          add(plane,panel,x+j*(a/2-1.3),31,z, d-10,45,1,0xffffff,0,j*PI/2)
          box(x,54,z+j*(d/2-.8),10,11,3,0x0d1525)
          box(x,54,z+j*(d/2+1),6,6,1,0x9f9fa3)
          box(x+j*13,61.3,z,3,1,d-11,0xf18623)
        }
        box(x,61.2,z,16,1,6,0x0c1322)
        box(x,62,z,12,1,2,0x697790)
      }else{
        // Jersey barrier with flared concrete skirts and amber warning lamps.
        const len=Math.max(a,d),span=Math.min(a,d),rot=d>a?PI/2:0
        const part=(u,v,f,l,h,w,col,mat=concrete,tilt=0,shape=geom)=>
          add(shape,mat,x+(rot?f:u),v,z+(rot?-u:f),l,h,w,col,tilt,rot)
        part(0,6,0,len,10,span,0x6a717b)
        part(0,24,0,len-1,37,span*.53,0x8a8790)
        part(0,42,0,len-2,2,span*.56,0x323746)
        for(const j of [-1,1]){
          part(0,14,j*span*.32,len-1,15,5,0x969397,concrete,-j*.43)
          part(j*len*.26,3,0,15,5,span+.3,0x191d2a)
          add(plane,panel,x+(rot?j*span*.27:0),31,z+(rot?0:j*span*.27),len-5,19,1,0xffffff,0,rot+(j<0?PI:0))
          const u=j*(len*.5-10)
          part(u,44,0,5,3,5,0x121a29,lit,0,pipe)
          part(u,48,0,3.2,6,3.2,0xff7314,lamp,0,pipe)
          part(u,51,0,2.7,1,2.7,0xffdd77,lamp,0,pipe)
          for(const angle of [0,PI/2])add(plane,glare,x+(rot?0:u),48,z+(rot?-u:0),33,33,1,0xff4f09,0,angle)
        }
      }
    }
  }
  for(const {shape,mat,pieces} of buckets.values()){
    const mesh=new T.InstancedMesh(shape,mat,pieces.length)
    pieces.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
    scene.add(mesh)
  }
}
