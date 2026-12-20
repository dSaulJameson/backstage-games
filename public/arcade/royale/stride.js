const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const mix=(a,b,u)=>a+(b-a)*u
const smooth=x=>x*x*(3-2*x)

// The shot itself is never delayed by the draw. Stay shouldered between
// rounds, then ease to low ready instead of pumping the barrel every shot.
export function lowReady(p,tick){
  if(p.fire)return 0
  const rest=smooth(clamp((tick-(p.lastShot??-100)-32)/17,0,1))
  const travel=clamp(Math.hypot(p.vx||0,p.vy||0)/165,0,1)
  return rest*(.84+.16*travel)
}

// Distances are street units. Use the same footfalls for the camera, weapon
// and other players. No steps accumulate while pushing against a wall.
export const pace=p=>p.character==='luis-j-gomez'?155:89
export function locomotion(p,tick,last){
  if(last?.tick===tick)return last
  const dt=last?tick-last.tick:0
  const fresh=dt<=0||dt>12
  const dx=fresh?p.vx:p.x-last.x,dy=fresh?p.vy:p.y-last.y
  const length=Math.hypot(dx,dy)
  const moving=p.alive&&length>.001&&(fresh||p.walk>last.walk)
  const speed=moving?Math.min(310,length*(fresh?1:60/dt)):0
  const skate=p.character==='luis-j-gomez'
  const previous=fresh?null:last
  const amount=fresh?Number(moving):clamp(previous.amount+(moving?1:-1)*dt/6,0,1)
  const stride=pace(p)
  return {x:p.x,y:p.y,tick,walk:p.walk,amount,skate,
    ux:moving?dx/length:previous?.ux||0,uy:moving?dy/length:previous?.uy||0,
    speed:moving?speed:previous?.speed||0,phase:p.walk/stride,stride}
}

// Find the clear space between the legs and follow it up to the crotch.
// This accounts for off-centre stances and barrels projecting past a toe.
export function measureLegs(data,w,h){
  const ink=(x,y)=>data[(y*w+x)*4+3]>155
  function gap(y){
    let left=-1,best=0,center=0
    for(let x=0;x<w;x++)if(ink(x,y)){
      if(left>=0&&x-left>best){best=x-left;center=(x+left)/2}
      left=x
    }
    return {center,width:best}
  }
  let split=w*.46,crotch=h*.66
  for(let y=Math.floor(.81*h);y>.46*h;y--){
    const g=gap(y)
    if(g.width<.022*w||Math.abs(g.center-split)>.2*w)break
    split=g.center;crotch=y
  }
  const cut=clamp(1-crotch/h,.29,.43)
  const feet=[0,1].map(i=>{
    const lo=i?Math.round(split):0,hi=i?w:Math.round(split)
    const mid=(f,size=false)=>{
      const y=Math.round(h*f)
      let l=lo,r=hi-1
      while(l<r&&!ink(l,y))l++
      while(r>l&&!ink(r,y))r--
      return size?(r-l+1)/w:(l+r)*.5/w
    }
    let bottom=h-1
    for(;bottom>.82*h;bottom--){
      let count=0
      for(let x=lo;x<hi;x++)if(ink(x,bottom))count++
      if(count>.025*w)break
    }
    const rows=Array.from({length:lower+1},(_,j)=>mid(Math.min(.95,1-cut*j/lower)))
    const sizes=rows.map((_,j)=>mid(Math.min(.95,1-cut*j/lower),true))
    return {rows,sizes,sole:(h-1-bottom)/h,ankle:mid(bottom/h-.087),
      knee:mid(1-cut*.68),hip:mid(1-cut+.013)}
  })
  return {split:split/w,cut,feet}
}

// The support foot travels backwards relative to the pelvis at precisely
// street speed. On release it rolls up, swings forward and decelerates into
// the next plant. A skate instead pushes out and recovers under the hip.
export function stepPose(m,i,right,toward){
  const cycle=m.phase+i*.5,u=cycle-Math.floor(cycle)
  const run=clamp((m.speed-80)/190,0,1)
  const support=m.skate ? .61 : .414-.076*run
  const f=clamp((u-support)/(1-support),0,1)
  const swing=Math.sin(Math.PI*f)**2
  const forward=m.skate?9*Math.cos(2*Math.PI*u):m.stride*(support*.5-u+smooth(f))
  const push=m.skate?(.5-.5*Math.cos(Math.PI*(u<support?u/support:1+f)))*11:0
  return {x:right*forward+(i?1:-1)*push*(1-.7*Math.abs(right)),
    z:toward*forward, lift:swing*(m.skate?6:6.4+run*3.2),
    planted:u<support,step:Math.floor(cycle)}
}

// Solve two rigid segment lengths in the plane of the hip, ankle and
// forward knee pole. The pole keeps a backpedalling knee facing the gun.
export function knee(T,hip,ankle,pole,a,b){
  const axis=new T.Vector3().subVectors(ankle,hip)
  const d=Math.max(.001,axis.length())
  axis.multiplyScalar(1/d)
  const x=clamp((a*a-b*b+d*d)/(2*d),0,d)
  const bend=Math.sqrt(Math.max(0,a*a-x*x))
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  return hip.clone().addScaledVector(axis,x).addScaledVector(pole,bend)
}

// Two indexed skins share a seam down the torso and separate at the
// costume's inseam. The boots ride rigidly with their respective ankles.
// Each leg has its own depth, so it can pass behind its partner in profile.
const cols=11,lower=18,upper=24
export function makeSkin(T){
  const geo=new T.BufferGeometry(),count=2*(cols+1)*(upper+lower+1)
  for(const [name,size] of [['position',3],['uv',2],['normal',3]]){
    const attr=new T.BufferAttribute(new Float32Array(count*size),size)
    if(name==='normal')for(let i=0;i<count;i++)attr.setZ(i,1)
    geo.setAttribute(name,attr)
  }
  const indices=[]
  for(let i=0;i<count;i++){
    if(i%(cols+1)===cols||Math.floor(i/(cols+1))%(upper+lower+1)===upper+lower)continue
    indices.push(i,i+1,i+cols+1,i+cols+1,i+1,i+cols+2)
  }
  geo.setIndex(indices)
  return geo
}

export function poseSkin(T,geo,body,m,nx,ny,reaction,hinge,flash){
  const {profile,dir,h,w,left,view,recoil}=body
  const {position,uv}=geo.attributes
  const {amount,phase}=m
  const low=body.low
  const right=m.ux*ny-m.uy*nx,toward=m.ux*nx+m.uy*ny
  const side=view==='aimSide',back=view==='aimBack'
  const split=dir===1?profile.split:1-profile.split
  const origin=dir*left-(dir===1?0:w)
  const cut=h*profile.cut
  const swaying=Math.sin((phase+.06)*Math.PI*2)
  const dx=amount*(m.skate?3:1.65)*swaying
  const dy=amount*(m.skate?3:3.7-1.8*Math.sin(phase*4*Math.PI-.75))
  const lean=amount*(m.skate?5:2.6)
  const px0=origin+w*split
  function torso(v){
    const u=clamp((v.y-cut)/(h-cut),0,1)
    if(low){
      const horizontal=(v.x-px0)*dir
      const weight=smooth(clamp((v.y/h-.44)/.23,0,1))
      if(side||back){
        const wrist=smooth(clamp((horizontal/w-.125)/.102,0,1))
        const arm=wrist+(1-wrist)*smooth(clamp((horizontal/w+.108)/.26,0,1))*smooth(clamp((.81-v.y/h)/.082,0,1))
        const a=low*weight*arm*(side ? .66 : .44)
        const ry=v.y-h*.74
        v.y=h*.74+ry*Math.cos(a)-horizontal*Math.sin(a)
        v.x=px0+dir*(horizontal*Math.cos(a)+ry*Math.sin(a))
      }else{
        const a=low*weight*smooth(clamp((.784-v.y/h)/.14,0,1))
        v.y-=a*(2.5-1.2*Math.min(1,Math.abs(horizontal)/20))
        v.z+=a*2
      }
    }
    v.x+=dx+u*(lean*right-dir*recoil*(side?2.4:.15))
    v.y+=dy+.15
    v.z+=u*lean*toward
    if(reaction)hinge(v,reaction)
    return v
  }
  torso(flash)
  const steps=[]
  const v=new T.Vector3()
  let index=0
  for(let i=0;i<2;i++){
    const sign=i?1:-1
    const f=profile.feet[dir>0?i:1-i]
    const px=u=>origin+w*(dir>0?u:1-u)
    const sx=px(f.ankle),sy=f.sole*h,ax=px(f.hip),kx=px(f.knee)
    const ankleY=sy+8,kneeY=cut*.68
    const foot=stepPose(m,i,right,toward)
    const shift=(side?-.26:0)*(ax-px0)*amount
    const hip=new T.Vector3(ax+dx+shift,cut+dy+.15,0)
    const ankle=new T.Vector3(
      mix(sx,px((profile.feet[0].hip+profile.feet[1].hip)/2)+sign*(side?(m.skate?9:1.5):m.skate?9:9+Math.abs(right)*10)+foot.x,amount),
      8.15+foot.lift*amount,amount*(foot.z+(side?-dir*sign*6:sign*right*3)))
    const pole=new T.Vector3(side?dir:sign*.54,0,side?-sign*dir*.26:back?-1:1)
    const a=Math.max(10,Math.hypot(kx-ax,kneeY-cut))
    const b=Math.max(10,Math.hypot(sx-kx,kneeY-ankleY))
    const joint=knee(T,hip,ankle,pole,a,b)
    const u=clamp((joint.y-ankle.y)/(hip.y-ankle.y),.35,.66)
    joint.y=mix(ankle.y,hip.y,u)
    const x=mix(ankle.x,hip.x,u),z=mix(ankle.z,hip.z,u)
    joint.x=side?x+dir*(4.3+foot.lift*.24):clamp(joint.x,x-3,x+3)
    joint.z=clamp(joint.z,z-7,z+7)
    // Blend back to the exact painted rest pose when the player stops.
    joint.lerp(v.set(kx,kneeY-sy*.5+.15,0),1-amount)
    steps.push({...foot,x:ankle.x,z:ankle.z,lift:foot.lift*amount})
    const band=Math.max(5,Math.round(ankleY*lower/cut))
    const footW=f.sizes[band]*w,kneeW=f.sizes[Math.round(.68*lower)]*w
    const hipW=f.sizes[lower]*w
    const widthHip=(side ? .74 : 1)*hipW
    const widthKnee=clamp(kneeW*.88,footW*.77,widthHip*.91)
    const u0=i?split:0,u1=i?1:split
    for(let j=0;j<=lower+upper;j++){
      const y=j<lower?cut*j/lower:cut+(h-cut)*(j-lower)/upper
      const thigh=y>kneeY
      const t=thigh?(y-kneeY)/(cut-kneeY):clamp((y-ankleY)/(kneeY-ankleY),0,1)
      const from=thigh?joint:ankle,to=thigh?hip:joint
      const center=mix(thigh?kx:sx,thigh?ax:kx,t)
      const cy=mix(from.y,to.y,t)+Math.min(0,y-ankleY),cz=mix(from.z,to.z,t)
      const uLeg=clamp((y-ankleY)/(cut-ankleY),0,1)
      const bend=4*uLeg*(1-uLeg)
      const curve=mix(ankle.x,hip.x,uLeg)+(joint.x-(ankle.x+hip.x)*.5)*bend
      const cx=mix(mix(from.x,to.x,t),curve,amount)
      const bind=mix(center,px(f.rows[j]),amount*clamp((y-ankleY)/2,0,1))
      const target=thigh?mix(widthKnee,widthHip,t):mix(footW,widthKnee,t)
      const ratio=clamp(target/Math.max(1,f.sizes[j]*w),.45,1.52)
      const falloff=clamp((y-ankleY)/3,0,1)
      const width=mix(1,ratio,amount*falloff)
      for(let k=0;k<=cols;k++){
        const u=mix(u0,u1,k/cols),x=origin+w*u
        if(j>=lower)torso(v.set(x-(side ? .26 : 0)*(x-px0)*amount*clamp(1-(y-cut)/12,0,1),y,0))
        else {
          const dist=x-bind
          const bulge=clamp(1-(dist*2/Math.max(1,w*f.sizes[j]))**2,0,1)
          v.set(cx+dist*width,cy,cz+bulge*amount*bend*1.8)
        }
        position.setXYZ(index,v.x,v.y,v.z)
        uv.setXY(index++,u,y/h)
      }
    }
  }
  position.needsUpdate=uv.needsUpdate=true
  geo.computeBoundingSphere()
  return steps
}
