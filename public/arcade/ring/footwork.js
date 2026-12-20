// A stride is two footfalls, measured in the same units as the ring camera.
export const strideLength=p=>{
  const fast=p.action==='ropes'||p.action==='rush'
  if(p.character==='luis-j-gomez')return fast?3.55:2.32
  const size=p.character==='joe-rogan'?.62:p.character==='brad-williams'?.8:1
  return size*(fast?2.22:1.48)
}
const {sin,cos,PI,min,max,abs}=Math
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*t
const rows=40
const cache=new WeakMap()

// Trace the negative space between the boots up to the inseam. The seam is
// curved on wide stances. Above it both halves share the same hip transform.
function bind([image,x,y,w,h]){
  let poses=cache.get(image)
  if(!poses)cache.set(image,poses=new Map())
  const key=x+','+y
  if(poses.has(key))return poses.get(key)
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')
  c.drawImage(image,x,y,w,h,0,0,w,h)
  const {data}=c.getImageData(0,0,w,h)
  const ink=(i,j)=>data[4*(j*w+i)+3]>125
  let split=.48,top=0
  const seam=[]
  for(let j=0;j<=rows*.45;j++){
    const row=Math.floor((h-1)*(1-max(.065,j/rows)))
    let best=.018*w,prev=-1,center=split
    for(let i=0;i<w;i++)if(ink(i,row)){
      const middle=(prev+i)*.5/w
      if(prev>=0&&abs(middle-split)<.17&&i-prev>best){
        best=i-prev;center=middle
      }
      prev=i
    }
    if(best===.018*w&&j>5)break
    split=center;seam.push(split);top=j
  }
  const ankles=[0,1].map(i=>{
    const row=Math.floor(h*.927),start=i?Math.round(seam[3]*w):0,end=i?w:Math.round(seam[3]*w)
    let sum=0,n=0
    for(let u=start;u<end;u++)if(ink(u,row)){sum+=u;n++}
    return n?sum/n/w:i?.77:.23
  })
  const profile={seam,cut:top/rows,ankles}
  poses.set(key,profile)
  return profile
}

// During support the foot goes backwards exactly as fast as the body moves.
// The free leg folds at the knee, clears the mat and eases into the next plant.
export function foot(p,i){
  const skate=p.character==='luis-j-gomez',fast=p.action!=='ready'
  const u=(p.stride+i*.5)%1
  const support=skate?.62:fast?.34:.45
  const swing=max(0,(u-support)/(1-support))
  const lift=sin(PI*swing)**2
  const offset=skate?.17*cos(2*PI*u):strideLength(p)*(support*.5-u+smooth(swing))
  return {offset,lift,planted:u<support}
}

// Offsets are relative to a complete guard illustration. Keep the face and
// boots rigid, and move the hips, knees and ankles on separate tracks.
export function stance(p,t,quiet,source,height){
  const {seam,cut,ankles}=bind(source)
  const width=height*source[3]/source[4]
  const fast=p.action!=='ready',skate=p.character==='luis-j-gomez'
  const m=p.drive,phase=2*PI*p.stride,dir=p.face
  const breath=quiet?0:sin(t*4.6+p.index*2.3)*(1-m)
  const side=p.travelX*dir
  const sway=.018*breath+m*(sin(phase)*(skate?.04:.018)+side*(fast?.055:.019))
  const lean=.014*breath+m*side*(fast?.15:.071)
  const bob=.009*breath+m*((skate?.01:fast?.023:.015)*sin(phase*2-.88)-(fast?.048:.021))
  const legs=ankles.map((base,i)=>{
    const {offset,lift}=foot(p,i)
    // Bring the wide guard in under the hips before shuffling. Without
    // this the painted stance width is added to the length of every step.
    const narrow=(.5-base)*(skate?.21:fast?.45:.32)
    const push=skate?(i?1:-1)*.035*(1-cos(phase+i*PI)):0
    const dx=m*(side*offset/width+narrow+push)
    const dy=m*lift*(skate?.046:fast?.089:.064)
    const dz=m*p.travelZ*offset
    return {dx,dy,dz,x:(base-.5+dx)*dir*width}
  })
  const bands=[]
  for(let j=0;j<=rows;j++){
    const y=j/rows,split=seam[j]??seam.at(-1)
    const hip=min(1,max(0,(y-.085)/max(.075,cut-.085)))
    const shoulder=smooth((y-.39)/.43)
    const bend=4*hip*(1-hip)
    const upper=sway+lean*shoulder
    const reach=m*.026*sin(phase+.7)*smooth((y-.49)/.16)*(1-smooth((y-.71)/.12))
    for(let i=0;i<2;i++){
      const {dx,dy,dz}=legs[i]
      const x=mix(dx,upper,hip)+bend*dy*1.23
      const v=y+mix(dy,bob,hip)
      const z=dz*(1-hip)
      const a=i?split:0,b=i?1:split
      bands.push({a,b,x:x+a-.5+reach*a,w:(b-a)*(1+reach),v,z})
    }
  }
  return {bands,legs}
}

// Anchor the soles through the wind-up, contact and follow-through. The two
// people on a paired page share one pivot so their grips cannot separate.
export function weightShift(p,key){
  const t=p.elapsed
  let lean=0,drop=0
  switch(p.action){
    case 'strike':case 'miss':{
      const load=sin(PI*min(1,t/.09))
      const reach=smooth((t-.042)/.075)*(1-smooth((t-.15)/.18))
      lean=.082*reach-.045*load
      drop=.029*load+.017*reach
      break
    }
    case 'stun':lean=-.105*sin(PI*min(1,t/.25));drop=.044*smooth(t/.18);break
    case 'clutch':case 'grabbed':{
      const load=smooth((t-.12)/.405)
      lean=.033*sin(t*11)+.024*load
      drop=.041*load+.022*sin(PI*min(1,t/.29))
      break
    }
    case 'toss':{
      const paired=key==='suplex'||key==='landing'
      if(paired&&t>=.68)return
      const lift=smooth(t/.24)
      const release=smooth((t-.29)/.38)
      lean=.047*(1-lift)-(paired?.14:.235)*release
      drop=.055*(1-lift)+.074*release
      break
    }
    case 'pin':drop=.035*sin(PI*t/.72)**2;lean=.024*sin(2*PI*t/.72);break
    case 'stand':case 'recover':{
      const load=1-smooth(t/(p.action==='stand'?.34:.29))
      drop=.09*load;lean=.06*load
      break
    }
    default:return
  }
  const bands=[]
  for(let j=0;j<=rows;j++){
    const y=j/rows,x=lean*smooth((y-.08)/.81)
    const v=y-drop*smooth((y-.1)/.58)
    for(const a of [0,.5])bands.push({a,b:a+.5,x:x+a-.5,w:.5,v,z:0})
  }
  return {bands}
}

export function makeStanceMesh(T){
  const geometry=new T.BufferGeometry(),n=4*(rows+1)
  const pos=new T.BufferAttribute(new Float32Array(n*3),3)
  const uv=new T.BufferAttribute(new Float32Array(n*2),2)
  pos.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('uv',uv)
  const indices=[]
  for(let i=0;i<n-4;i+=2)indices.push(i,i+1,i+4,i+1,i+5,i+4)
  geometry.setIndex(indices)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),1.6)
  return geometry
}

export function poseStance(geometry,{bands}){
  const {position,uv}=geometry.attributes
  for(let i=0;i<bands.length;i++){
    const {a,b,x,w,v,z}=bands[i],y=Math.floor(i/2)/rows
    position.setXYZ(2*i,x,v-.5,z)
    position.setXYZ(2*i+1,x+w,v-.5,z)
    uv.setXY(2*i,a,y)
    uv.setXY(2*i+1,b,y)
  }
  position.needsUpdate=uv.needsUpdate=true
}

// The non-WebGL fallback reads the same ankle and hip motion in narrow strips.
export function canvasStance(c,[im,u,v,w,h],{bands},scale){
  for(let i=0;i<bands.length-2;i++){
    const a=bands[i],b=bands[i+2],y=Math.floor(i/2)/rows
    const left=(a.a+b.a)*.5,right=(a.b+b.b)*.5
    c.drawImage(im,u+w*left,v+h*(1-y-1/rows),w*(right-left),h/rows,
      (a.x+b.x)*.5*w*scale,-b.v*h*scale,(a.w+b.w)*.5*w*scale+.55,(b.v-a.v)*h*scale+.65)
  }
}
