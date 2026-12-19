import {pace,lowReady} from './stride.js'
import {guns} from './simulation.js'
import {costume} from '../../costumes.js'

// Camera-space, centimetre-scale stage props. All the fasteners, bevels and
// inset panels on each articulated part share one draw call.
const {sin,cos,PI,min,max}=Math
const palettes={
  pistol: ['MONO',   '#dfdbbf','#e74218','#51fbff',32,1],
  smg:    ['STEREO', '#149695','#f9bf39','#aaffa6',43,.48],
  rifle:  ['ECHO',   '#5c4bc9','#fed888','#78e5ff',67,1.23],
  scatter:['ENCORE', '#dc204e','#20c2d2','#ffc651',55,1.6]
}
const steel='#768392',ink='#101421',gunmetal='#343849',brass='#dd9247',rubber='#212434',glove='#313347'
function finish(T){
  // A tile of machined grain and hairline scuffs, in local coordinates so it
  // stays put during recoil. R is grit, G is wear, B is the woven glove.
  const n=256,bytes=new Uint8Array(n*n*4)
  let seed=73
  function rand(){return (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296}
  for(let y=0,i=0;y<n;y++){
    const row=rand()
    for(let x=0;x<n;x++){
      bytes[i++]=175*rand()+80*row
      bytes[i++]=0
      bytes[i++]=135+75*sin((x+y)*PI/2)+44*sin((x-y)*PI/2)
      bytes[i++]=255
    }
  }
  for(let i=0;i<106;i++){
    const x=rand()*n,y=rand()*n,a=rand()*PI*2,d=3+rand()**2*39
    for(let j=0;j<d;j++)
      bytes[4*((Math.floor(y+sin(a)*j)&255)*n+(Math.floor(x+cos(a)*j)&255))+1]=50+155*rand()
  }
  const grain=new T.DataTexture(bytes,n,n)
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter
  grain.generateMipmaps=true;grain.needsUpdate=true
  return new T.ShaderMaterial({
    uniforms:{grain:{value:grain},heat:{value:0},fabric:{value:new T.Color()},thread:{value:new T.Color()},neon:{value:0}},
    vertexShader:`
      attribute vec4 finish;
      varying vec4 pigment;
      varying vec3 n,v,local;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        n=normalize(normalMatrix*normal);
        local=position;
        v=-eye.xyz;
        pigment=finish;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float heat,neon;
      uniform vec3 fabric,thread;
      varying vec3 n,v,local;
      varying vec4 pigment;
      void main(){
        vec3 N=normalize(n),V=normalize(v),R=reflect(-V,N);
        float f=pow(1.-max(.0,dot(N,V)),3.);
        float k=pigment.a;
        vec3 c=pigment.rgb;
        if(k>1.1){
          c*=1.35+heat*.4;
        }else{
          if(k < -2.5)c=thread;
          else if(k < -1.5)c=fabric;
          vec3 tex=texture2D(grain,(local.xz+local.y*vec2(.65,-.9))*.075).rgb;
          float m=max(k,.01);
          float g=k<.0?tex.b:tex.r;
          vec3 key=normalize(vec3(-.47,.84,.54));
          float sky=max(0.,dot(N,key));
          float blue=max(0.,dot(N,normalize(vec3(-1.,.4,-.65))));
          float pink=max(0.,dot(N,normalize(vec3(.86,.35,-.85))));
          vec3 left=vec3(.06,.56,1.)*(.76+.35*neon),right=vec3(1.,.1,.26)*(.86-.33*neon);
          vec3 light=vec3(.13,.16,.29)+vec3(1.2,1.1,1.)*sky;
          light+=left*(blue+.15)+right*(pink+.13);
          c*=light*(k<.0?.56+.64*g:.69+.46*g);
          c+=vec3(.9,.83,.72)*pow(max(.0,dot(R,key)),18.+m*48.)*(.08+m);
          c+=left*(pow(blue,3.)*.45+f)*(.12+m);
          c+=right*pow(pink,3.)*(.22+m);
          c+=vec3(.42,.045,.08)*pow(max(0.,dot(N,vec3(.86,.48,.17))),5.)*(.1+m);
          // Broken reflections of a strip light on the slide and bevels.
          float strip=abs(R.y-.43+.15*R.x+.012*(g-.5)+.07*neon);
          float bar=1.-smoothstep(.016,.12,strip);
          c+=vec3(.81,.88,1.)*(bar+.4*f)*(.035+m*.8);
          float edge=abs(R.x-.06*R.z-.29*neon);
          c+=mix(right,left,.5+.5*neon)*(.036+.35*m)*(1.-smoothstep(.015,.093,edge));
          c+=vec3(.56,.68,.86)*tex.g*(.05+m*.68);
          c+=heat*(vec3(.92,.43,.08)+c)*(.01+max(0.,-N.z)*.8+.26*sky);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
}

function toolkit(T,material,field=false){
  const cube=field?new T.BoxGeometry():new T.BoxGeometry(1,1,1,3,3,3),sphere=new T.SphereGeometry(1,14,10)
  const unit=new T.Vector3(),point=new T.Vector3(),norm=new T.Vector3(),tint=new T.Color(),up=new T.Vector3(0,1,0)
  const q=new T.Quaternion(),euler=new T.Euler()
  const cylinders=new Map()
  let xyz=[],normal=[],pigment=[],indices=[]
  function geometry(g,x,y,z,w,h,d,color,finish,bevel=0){
    const start=xyz.length/3
    const {position:p,normal:n}=g.attributes
    tint.set(color)
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i)
      if(bevel&&!field){
        norm.set(Math.abs(point.x)>.49?Math.sign(point.x):0,
          Math.abs(point.y)>.49?Math.sign(point.y):0,
          Math.abs(point.z)>.49?Math.sign(point.z):0).normalize()
        point.set(Math.sign(point.x)*(w*.5-bevel),Math.sign(point.y)*(h*.5-bevel),Math.sign(point.z)*(d*.5-bevel)).addScaledVector(norm,bevel)
      }else{
        point.x*=w;point.y*=h;point.z*=d
        norm.fromBufferAttribute(n,i)
        norm.set(norm.x/w,norm.y/h,norm.z/d).normalize()
      }
      point.applyQuaternion(q);norm.applyQuaternion(q)
      xyz.push(x+point.x,y+point.y,z+point.z)
      normal.push(norm.x,norm.y,norm.z)
      pigment.push(tint.r,tint.g,tint.b,finish)
    }
    for(const idx of g.index.array)indices.push(start+idx)
  }
  function box(x,y,z,w,h,d,col,f=.38,r=.3,rx=0,ry=0,rz=0){
    q.setFromEuler(euler.set(rx,ry,rz))
    geometry(cube,x,y,z,w,h,d,col,f,min(r,min(w,h,d)*.46))
  }
  function ball(x,y,z,w,h,d,col,f=-1,rx=0,ry=0,rz=0){
    q.setFromEuler(euler.set(rx,ry,rz))
    geometry(sphere,x,y,z,w,h,d,col,f)
  }
  function tube(a,b,r,col,f=.61,end=r,steps=16){
    if(field)steps=Math.min(steps,8)
    unit.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const h=unit.length(),id=end/r+':'+steps
    q.setFromUnitVectors(up,unit.normalize())
    if(!cylinders.has(id))cylinders.set(id,new T.CylinderGeometry(end/r,1,1,steps))
    geometry(cylinders.get(id),a[0]+unit.x*h/2,a[1]+unit.y*h/2,a[2]+unit.z*h/2,r,h,r,col,f)
  }
  function part(group){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
    geo.setAttribute('finish',new T.Float32BufferAttribute(pigment,4))
    geo.setIndex(indices)
    const mesh=new T.Mesh(geo,material)
    group.add(mesh)
    xyz=[];normal=[];pigment=[];indices=[]
    return mesh
  }
  return {box,ball,tube,part}
}

function canvas(T,w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return {tex,ctx:c.getContext('2d')}
}
function digitalReadout(T,group,config,z,y,w){
  const {tex,ctx:c}=canvas(T,256,128)
  const screen=new T.Mesh(new T.PlaneGeometry(w,w*.5),new T.MeshBasicMaterial({map:tex,fog:false}))
  screen.position.set(0,y,z);group.add(screen)
  const [brand,,,led]=config
  let previous
  return (rounds,size)=>{
    if(rounds===previous)return
    previous=rounds
    c.fillStyle='#070919';c.fillRect(0,0,256,128)
    c.fillStyle=rounds<=2?'#ff4723':led
    c.font='900 88px monospace';c.textAlign='left';c.fillText(String(rounds).padStart(2,'0'),13,86)
    c.font='bold 25px sans-serif';c.fillText(brand,128,51,114)
    c.font='bold 18px monospace';c.fillStyle='#9da8c7';c.fillText('B / S   0'+size,130,78,110)
    for(let i=0;i<12;i++){
      c.fillStyle=i*size<rounds*12?rounds<=2?'#ff4c10':led:'#321f3f'
      c.fillRect(15+i*19,99,15,14)
    }
    tex.needsUpdate=true
  }
}

// The left hand cups the fore-end. Flexed phalanges wrap under the grip,
// while the thumb runs forward along the visible side of the receiver.
function hand(kit,left,z0){
  const {box,tube,ball}=kit
  const x=left?-3.3:3.35,y=left?-6.85:-8.7
  const wrist=[x,y,z0+3.2]
  const elbow=left?[-25,-31,z0+19]:[25,-25,17]
  const at=u=>elbow.map((a,i)=>wrist[i]+u*(a-wrist[i]))
  // Creased fabric over the elbow taper and a ribbed wrist protector.
  const folds=[[.24,4.85],[.36,5.44],[.405,5.94],[.438,5.25],[.5,6.21],[.535,5.57],[.68,6.66],[.704,6.02],[.76,6.63],[1,7.1]]
  for(let i=1;i<folds.length;i++){
    const [from,r]=folds[i-1],[to,r1]=folds[i]
    tube(at(from),at(to),r,glove,-2,r1,20)
  }
  for(const [a,b,r,c,f] of [[.22,.32,5.3,ink,-1],[.29,.315,5.4,steel,-3],[.33,.355,5.35,rubber,-1],[.18,.23,5,gunmetal,.4],[.08,.185,4.65,ink,-1],[.045,.08,4.2,glove,-1]]){
    tube(at(a),at(b),r,c,f,r+.2)
  }
  for(let i=0;i<6;i++){
    const u=.09+i*.014
    tube(at(u),at(u+.008),4.77+i*.025,gunmetal,-1,4.84+i*.025)
  }
  tube(at(.232),at(.25),5.51,gunmetal,.38)
  tube(at(.252),at(.259),5.49,glove,-3)
  ball(...wrist,4.1,3.9,4.4,glove)
  ball(x,y,z0,3.45,4.35,5.6,rubber,-1,0,left?.15:-.14,.25)
  if(left){
    for(let i=0;i<4;i++){
      const z=z0-3.7+i*1.95
      tube([-4.8,y+1,z],[-2.25,y-2,z],1,glove,-1)
      tube([-2.25,y-2,z],[3.65,y-1.7,z],1,rubber,-1)
      ball(-5.4,y,z,1.3,1.65,.94,gunmetal,.13)
      box(-5.95,y+1,z,.58,.8,1.4,ink,.3)
    }
    tube([-5,y+.7,z0+2],[-5.65,-3.6,z0-2.4],1.4,glove,-1,1.17)
    ball(-5.65,-3.6,z0-2.4,1.27,1.29,1.24,glove)
    tube([-5.65,-3.6,z0-2.4],[-5.2,-2.5,z0-6],1.27,glove,-1,.94)
    ball(-5.2,-2.5,z0-6,.96,.93,1.13,ink)
    box(-5.7,-2.85,z0-5.2,.6,1.2,2.8,gunmetal,.15,.3,.3)
    box(-5.83,-2.83,z0-5.16,.58,.9,.52,steel,-3,.24,.3)
  }else{
    for(let i=0;i<4;i++){
      const h=y+2.4-i*1.94
      tube([x+1,h,z0],[2.75,h,z0-4],1.08,glove,-1)
      tube([2.75,h,z0-4],[-2.44,h,z0-3.1],1.03,rubber,-1)
      ball(4.88,h,z0-2.6,1.48,1,2,gunmetal,.13)
    }
    tube([2.8,y+.6,z0+3],[-3.65,y+2,z0+3.1],1.7,glove,-1,1.4)
    ball(-3.65,y+2,z0+3.1,1.45,1.46,1.44,glove)
    tube([-3.65,y+2,z0+3.1],[-3.88,y+3,z0-2.75],1.43,glove,-1,1.1)
    ball(-3.88,y+3,z0-2.75,1.1,1.1,1.1,rubber)
    box(-2.13,y+1.82,z0+4.49,2.67,1.73,.58,ink,.1,.25,.03,.22,-.19)
    box(-2.13,y+1.82,z0+4.7,1.71,.5,.34,gunmetal,-3,.17,.03,.22,-.19)
    box(4,y+2,z0+4.75,4,4.4,1.4,ink,.14,.48,-.24,.4)
    for(let i=0;i<3;i++)box(4.23,y+.8+i*1.25,z0+5.47-i*.29,3.9,.7,1.17,gunmetal,.28,.28,-.24,.4)
  }
}

function buildWeapon(T,parent,key,kit,field=false){
  const {box,tube,part}=kit
  const config=palettes[key],group=new T.Group()
  parent.add(group)
  const [,paint,trim,led,length]=config
  const pistol=key==='pistol',smg=key==='smg',rifle=key==='rifle',scatter=key==='scatter'
  const r=pistol?3.2:scatter?4.75:4
  const rear=pistol?4.8:7.5
  const grip=pistol?-11:smg?-21:rifle?-28:-29
  const pipe=(z,d,r,col,f=.7,x=0,y=0,n=20)=>tube([x,y,z],[x,y,z-d],r,col,f,r,n)
  const screw=(x,y,z,s=.32)=>{
    pipe(z,.27,s,steel,.8,x,y,8);pipe(z+.015,.09,s*.58,ink,.2,x,y,6)
  }
  // Central chassis, safety catch, cheek plates and the trigger hand.
  box(0,-8,1,4.9,12,6.2,ink,.19,.9,-.19)
  box(0,-3,-7,r*2+.15,3,rear+17,gunmetal,.56,.62)
  box(0,-1,-5,r*2,5.8,18,ink,.34,.64)
  box(0,-3.6,2,r*2+.64,1.8,6.8,trim,.47)
  for(const side of [-1,1]){
    box(side*r,-2.5,-5,.58,1.7,10.5,steel,.7)
    box(side*(r+.22),-2.48,-5,.44,.75,6.1,ink)
    box(side*(r+.49),-2.48,-2.6,.56,.6,2.25,trim)
    box(side*(r+.52),-2.32,-6.11,.37,.31,2,led,2)
  }
  if(!field){hand(kit,false,1.1);part(group)}
  // The slide moves independently of the operator's grip.
  const breech=rear-1.45
  box(0,.56,(breech-19)/2,r*2,5.7,breech+19,gunmetal,.49,.74)
  box(0,.84,(breech-19)/2,r*2+.2,5.1,breech+17.8,paint,.33,.67)
  box(0,3.01,-8,2*r-1.25,1,18,ink,.47)
  box(0,3.46,-8,2*r-1.64,.44,17,steel,.79)
  for(let i=0;i<6;i++)box(0,3.74,-i*1.16-.55,2*r-1.12,.56,.89,gunmetal,.64,.18)
  if(!pistol){
    box(0,3.3,2.55,2*r-1.12,.69,4.7,ink,.63,.35)
    box(0,3.64,2.55,2*r-1.86,.27,4.36,paint,.35,.1)
    for(let i=0;i<4;i++)box(0,3.8,1.2+i*.84,2.7,.16,.39,ink,.45,.07)
    for(const side of [-1,1])box(side*(r-1.63),3.85,2.55,.41,.29,2.92,trim,.52,.07)
  }
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      const z=1.5-i*1.16
      box(side*(r+.1),.88,z,.39,4.2,.62,ink,.18,.21,-.29)
      box(side*(r+.23),1.14,z-.1,.31,3.34,.24,steel,.68,.09,-.29)
    }
    box(side*(r+.15),.67,-12.1,.39,3.1,9.9,ink,.42)
    box(side*(r+.32),.66,-12.1,.22,2.58,9.3,gunmetal,.46)
    for(let i=0;i<3;i++)box(side*(r+.42),.55,-15+i*1.45,.26,2.4,.7,trim,.34,.12,.52)
    box(side*(r+.41),.6,-9.7,.25,.51,3.36,led,2)
    box(side*(r-.47),.75,breech-1.6,1.57,4.9,1.12,ink,.36,.38)
  }
  box(0,.87,breech-.12,2*r+.21,5.5,1.62,gunmetal,.58,.57)
  box(0,.66,breech+.55,2*r-.48,4.8,.96,ink,.61)
  box(0,.7,breech+1,2*r-1.5,3.65,.54,steel,.59)
  box(0,.7,breech+1.25,2*r-1.87,3.19,.52,ink,.33)
  for(const side of [-1,1])for(const y of [-.89,2.21])
    screw(side*(r-.61),y,breech+1.13,.26)
  box(0,3.59,-12,3.7,.35,7.98,ink,.43)
  pipe(-8,7.5,.83,brass,.69,0,3.22)
  for(const side of [-1,1]){
    box(side*1.73,3.8,-12,.34,.35,7.98,gunmetal,.6)
    box(side*(r-1.05),3.51,-12,.44,.44,7.45,trim,.58)
  }
  const slide=field?null:part(group)
  const digits=field?null:digitalReadout(T,slide,config,breech+1.52,.68,min(5.75,r*2-2.13))

  // Each pickup has a different upper silhouette and unique optic.
  if(pistol){
    pipe(-15,17,2.13,steel)
    box(0,0,-23,6.64,6.47,9.8,paint,.28,.9)
    box(0,.56,-19.13,6.92,5.77,1.2,trim,.44)
    for(let i=0;i<5;i++)box(0,2.97,-21-i*1.29,3.9,.67,.86,ink,.61,.23)
    for(const side of [-1,1]){
      box(side*2,4.39,.72,1.69,1.76,2.36,ink,.46)
      box(side*1.89,4.53,1.93,.54,.71,.22,led,2)
      box(side*3.23,-.21,-24,.44,.68,5,ink,.24)
      box(side*3.4,-.21,-24,.19,.36,4.7,led,2)
    }
    box(0,3.86,-26,.88,1.67,1.26,ink)
    box(0,4.21,-25.22,.54,.68,.33,led,2)
    pipe(-27,2.8,2.83,gunmetal);pipe(-29.75,.44,2.71,trim)
    pipe(-30,2,2.41,ink)
  }else if(rifle){
    pipe(-13,54,2.37,steel)
    for(let i=0;i<3;i++)pipe(-53-i*3,1.8,2.89,ink)
    pipe(-61,6,3.32,gunmetal);pipe(-62,.51,3.43,trim)
    box(0,-.27,-31,8.3,7.92,28,paint,.38,1.12)
    box(0,.01,-46,7.36,6.92,5,gunmetal,.69)
    for(let i=0;i<14;i++)box(0,3.82,-22-i*1.52,5.8,.77,.98,gunmetal,.49)
    for(const s of [-1,1]){
      box(s*4.14,-.4,-31,.63,2.27,26,ink)
      box(s*4.42,-.4,-31,.36,.62,24,led,2)
    }
    box(0,4.13,-14,4.41,2.14,16,ink)
    pipe(-4,22,2.3,steel,.4,0,7)
    for(const [z,d,r0,col] of [[-20,8,3.75,gunmetal],[-20,1,3.89,paint],[-10,1.48,2.78,ink],[-3,4.8,3.24,paint],[-2,1,3.1,brass],[-1.32,1.7,3.45,ink],[-1,1,2.64,gunmetal],[-.92,.18,2.33,'#0b434e'],[-.89,.11,1.93,'#152039']])pipe(z,d,r0,col,.63,0,7,32)
    tube([0,8.6,-13],[0,10.71,-13],1.85,ink)
    tube([0,10.42,-13],[0,10.62,-13],1.88,trim)
    tube([0,7,-13],[-3.12,7,-13],1.46,ink)
    box(0,7,-.78,2.34,.08,.1,led,2)
    box(0,7,-.76,.1,2.36,.1,led,2)
    box(-.78,8.24,-.64,1.64,.24,.12,'#7ecdee',1.3,0,0,0,.61)
  }else{
    if(smg){
      pipe(-16,27,2.4,gunmetal)
      for(let i=0;i<4;i++)pipe(-35-i*2,1.45,2.95,i===1?trim:ink)
      box(0,.24,-26,8.21,7.64,17,paint,.38,.89)
      for(let i=0;i<7;i++)box(0,3.78,-20-i*2,4.97,1,1.2,gunmetal,.46)
      for(const s of [-1,1]){
        box(s*4.1,1,-26,.58,3.36,15,ink)
        for(let i=0;i<7;i++)box(s*4.36,1,-20-i*2,.43,2.48,.83,led,2,.15,-.29)
      }
      box(0,4.35,-9,6.1,1.56,3.77,ink)
      for(const side of [-1,1]){
        box(side*2.79,6.43,-9,.6,4.24,1.84,gunmetal,.6)
        box(side*2.76,5.54,-8,.51,1.1,.24,led,2)
      }
      box(0,8.56,-9,6.13,.65,1.88,ink)
      box(0,6,-8.9,.46,.46,.28,'#ff503b',1.6)
    }else{
      for(const s of [-1,1]){
        pipe(-16,39,2.77,gunmetal,.64,2.78*s)
        for(let i=0;i<6;i++)pipe(-44-1.89*i,1.1,3.03,i===3?trim:ink,.69,2.78*s)
        box(s*3.47,.07,-24,4.88,6.87,14,paint,.46,.95)
        for(let i=0;i<6;i++)box(3.4*s,3.45,-18.86-2*i,3.1,.55,.98,ink)
        pipe(-31,9,2.95,steel,.8,s*2.78)
        pipe(-39.5,3,3.3,trim,.47,s*2.78)
        box(s*3.33,4.1,.39,1.38,1.42,1.7,ink)
        box(s*3.33,4.16,1.31,.88,.71,.24,led,2)
      }
      box(0,3.1,-30,2.3,1.53,26,gunmetal)
      box(0,4.31,-41,.61,.99,.58,led,2)
      for(let i=0;i<5;i++){
        const z=-1-2.32*i
        tube([-5.34,-1.74,z],[-5.34,2.17,z],.99,paint,.31)
        tube([-5.34,2.1,z],[-5.34,3.44,z],1.05,brass)
        tube([-5.34,3.47,z],[-5.34,3.5,z],.49,gunmetal)
      }
    }
  }
  if(field){
    // Shoulder stock and magazine are hidden behind the first-person camera.
    if(!pistol){
      box(0,-1,12,5,5,16,gunmetal)
      box(0,-2,18,6,8,11,paint)
      box(0,-2,23,6.6,10,2,rubber)
      box(0,-10,-11,4.4,13,6.5,ink,.32,.3,.16)
      box(0,-15,-12,5,2,7,trim)
    }
    const mesh=part(group),geo=mesh.geometry
    const data=geo.attributes.finish.array,colors=[]
    for(let i=0;i<data.length;i+=4){
      const gain=data[i+3]>1.1?3:1
      colors.push(data[i]*gain,data[i+1]*gain,data[i+2]*gain)
    }
    geo.deleteAttribute('finish')
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const scale=pistol?.0115:.0133
    geo.rotateY(-PI/2).scale(scale,scale,scale).translate(0,.099,0)
    mesh.userData={muzzle:length*scale,support:pistol?.075:-grip*scale}
    return mesh
  }
  part(group)
  hand(kit,true,grip)
  if(!pistol)for(let i=0;i<7;i++)box(0,-3.4,grip+7-i*2,r*2+.49,3.2,1.32,ink,.37)
  const handguard=part(group)
  pipe(0,2.9,.69,scatter?paint:brass)
  pipe(0,.37,.75,brass)
  const shell=part(group)
  return {group,slide,handguard,shell,digits,length}
}

// The large flash is additive with a sharp core, leaving the target visible.
export function flare(T,root){
  const {ctx:c,tex}=canvas(T,256,256)
  c.translate(128,128)
  const grad=c.createRadialGradient(0,0,0,0,0,127)
  for(const [a,b] of [[0,'white'],[.1,'#ffffcb'],[.24,'#ffa414da'],[.51,'#ff541442'],[1,'#fa2f0000']])grad.addColorStop(a,b)
  c.fillStyle=grad;c.fillRect(-128,-128,256,256)
  for(let i=0;i<17;i++){
    c.rotate(2.4)
    c.beginPath();c.moveTo(0,-5);c.lineTo(50+72*cos(i*4)**2,0);c.lineTo(0,7)
    c.fillStyle=i%3?'#fffaccdf':'#ffa522dc';c.fill()
  }
  const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,depthWrite:false,fog:false,blending:T.AdditiveBlending}))
  root.add(sprite)
  return sprite
}

function vapor(T,root){
  const {ctx:c,tex}=canvas(T,128,128)
  for(let i=0;i<112;i++){
    const a=i*2.4,r=35*(i/112)**.61
    const x=64+cos(a)*r,y=64+sin(a)*r,size=20+7*cos(11*i)
    const f=c.createRadialGradient(x,y,0,x,y,size)
    f.addColorStop(0,'#bddff61f');f.addColorStop(1,'#696bfd00')
    c.fillStyle=f;c.fillRect(0,0,128,128)
  }
  const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,depthWrite:false,fog:false,blending:T.AdditiveBlending}))
  root.add(sprite)
  return sprite
}

export function createArsenal(T,camera){
  const root=new T.Group(),material=finish(T),kit=toolkit(T,material)
  root.name='royale-arsenal';root.scale.setScalar(.01)
  camera.add(root)
  const flash=flare(T,root),smoke=vapor(T,root),cache=new Map()
  const heading=new T.Vector3()
  let current,swap=0,previous=-1,lastShot=-1
  return function updateWeapon(p,t,reduced=false){
    root.visible=!!p&&p.alive!==false
    if(!root.visible)return
    const key=p.weapon||'pistol',gun=guns[key]
    if(previous>t){swap=0;lastShot=-1}
    previous=t
    if(!cache.has(key))cache.set(key,buildWeapon(T,root,key,kit))
    const model=cache.get(key)
    if(current!==model){
      if(current){current.group.visible=false;swap=t;lastShot=-1}
      current=model;model.group.visible=true
    }
    const suit=costume(p.character),u=material.uniforms
    u.fabric.value.set(suit.shirt);u.thread.value.set(suit.accent)
    const load=p.load?1-p.load/gun.load:0,turn=sin(load*PI)**2
    const reload=sin(PI*min(1,load/.64))**2,seat=sin(PI*max(0,(load-.58)/.42))**2
    // A pickup can inherit a much longer cooldown from the previous weapon.
    const age=p.cool&&p.cool<=gun.delay?gun.delay-p.cool:100,shot=p.fire?6-p.fire:age
    const power=palettes[key][5]
    const rise=power*max(0,1-shot/11)**2*(shot<2?.62+.19*shot:1)
    const step=(p.walk||0)*2*PI/pace(p),speed=min(1,Math.hypot(p.vx||0,p.vy||0)/200)
    const toss=reduced?0:sin(PI*min(1,(45-(p.throwCd||0))/18))
    const sprint=reduced?0:max(0,((p.sprint||0)-18)/18)
    const bob=reduced?0:sin(step)*speed,drop=reduced?0:max(0,1-(t-swap)*4)*(swap?1:0)+(p.dash||0)/11+toss*1.24+.44*sprint
    const kick=reduced?.17*rise:rise
    const breath=reduced?0:sin(t*2.52)
    const low=reduced?0:lowReady(p,Math.round(t*60))*(1-turn)
    const small=key==='pistol'
    root.position.set(.184-.033*low+.009*bob-.065*turn,-.159-.034*low+.003*breath+.005*bob*bob-.069*drop+.026*turn+.012*kick,-.472+.032*kick-.049*turn-(small?0:.022))
    root.rotation.set(.094-.21*low+.002*breath+.078*kick+.16*turn-.11*drop,.21+.17*low-.24*turn+.09*drop+.012*bob,-.039-.21*low+.022*bob+.54*turn-.18*drop-.026*kick,'YXZ')
    model.slide.position.z=rise*(small?2.3:1.47)+seat*2.4
    model.handguard.position.set(.5*reload-19*toss,-10*reload+15*toss,8*reload-8*toss+seat*2.5+(key==='scatter'?sin(min(1,age/23)*PI)**2*4:0))
    model.digits(p.ammo??gun.mag,gun.mag)
    const shell=model.shell
    shell.visible=!reduced&&age>0&&age<13
    if(shell.visible){
      shell.position.set(3+age*2.5,3+age*2.62-.21*age*age,-10+age*1.9)
      shell.rotation.set(age*.83,age*2.1,age*.45)
    }
    // The strip light walks across each bevel when turning. The warm and
    // cool rim lights travel with the performer as they cross intersections.
    heading.set(0,0,-1).applyQuaternion(camera.quaternion)
    u.neon.value=reduced?0:.48*heading.x+.34*sin(camera.position.x*.018)+.18*cos(camera.position.z*.021)
    u.heat.value=max(0,1-shot/5)*(reduced?.12:1)
    flash.visible=!!p.fire&&shot<4
    if(flash.visible){
      lastShot=t-shot/60
      const size=(reduced?15:37)*power**.49*(1-shot*.14)
      flash.position.set(0,0,-model.length-4)
      flash.material.rotation=.17*(p.ammo||0)+shot*.31
      flash.material.opacity=u.heat.value
      flash.scale.set(size,size,1)
    }
    const dt=t-lastShot
    smoke.visible=!reduced&&dt>.032&&dt<.36
    if(smoke.visible){
      const s=11+dt*51
      smoke.scale.set(s,s*1.38,1)
      smoke.material.rotation=dt+.1*(p.ammo||0)
      smoke.position.set(-dt*13,dt*31,-model.length-dt*41)
      smoke.material.opacity=.37*(1-dt/.36)*min(1,power)
    }
  }
}

// One shared mesh per model for every pickup and opponent, without the
// camera hands, animated readout or separate draw calls for the slide.
export function fieldWeapon(T,key){
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.44})
  return buildWeapon(T,new T.Group(),key,toolkit(T,material,true),true)
}
