// View-space components of a world-space strike. All timing is in server
// ticks so a dropped frame, spectator switch or reflection can't retrigger it.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const landingTick=22
const releaseTick=16
export function reaction(p,tick,nx,ny){
  const hit=p.impact
  const age=hit?tick-hit.tick:Infinity
  if(p.alive&&(age<0||age>=16))return null
  const side=hit?hit.dx*ny-hit.dy*nx:0
  const depth=hit?hit.dx*nx+hit.dy*ny:0
  const x=hit?clamp(hit.x*ny-hit.y*nx,-14,14):0
  const height=clamp(hit?.height??52,7,86)
  const power=clamp((hit?.power||0)/42,.2,1.5)
  const shield=!!hit?.armor
  // An off-centre impact twists the shoulders even when fired straight on.
  const bias=x*.034||((p.index+(hit?.tick??0))%2?-.23:.23)
  const lateral=clamp(side-bias,-1,1)
  const force=(.105+.215*power)*(shield ? .55 : 1)*(height<35 ? .66 : 1)
  const impulse=age<16?Math.sin((age+1)*.302)*Math.exp(-age*.167)*1.72*(age>12?(16-age)/4:1):0
  const fall=p.alive?0:Math.max(0,tick-p.out)
  const dir=Math.abs(side)>.24?-Math.sign(side):Math.cos(p.aim)*ny-Math.sin(p.aim)*nx<0?-1:1
  const phase=clamp((fall-3)/(releaseTick-3),0,1)
  const airborne=fall>=releaseTick&&fall<landingTick
  const flight=clamp((fall-releaseTick)/(landingTick-releaseTick),0,1)
  const landed=fall>=landingTick
  const settle=clamp((fall-landingTick)/9,0,1)
  return {age,shield,power,height,x,dir,fall,landed,airborne,
    roll:lateral*force*impulse,pitch:depth*force*impulse,
    // Rotation accelerates once the centre of mass passes the support foot.
    angle:airborne?-dir*.145*(1-flight):landed||!phase?0:dir*(.19*phase+.63*phase*phase),
    slide:!phase?0:-dir*(phase*12+flight*5+5*settle*(2-settle)),
    lift:airborne?25*(1-flight)*(.96+.58*flight):landed?2.6*Math.sin(settle*Math.PI)*(1-settle):0}
}

// Articulated plane in world units. A hip hinge carries the upper body and
// weapon together into depth. Both boot contacts stay fixed on the pavement.
// Use the same joint transform for the muzzle and tracer attachment.
export function hinge(point,r){
  const y=point.y-39
  if(y<=0)return point
  const weight=Math.min(1,y/15)
  const a=r.pitch*weight,b=r.roll*weight
  const up=y*Math.cos(a),x=point.x
  point.set(x*Math.cos(b)+up*Math.sin(b),39+up*Math.cos(b)-x*Math.sin(b),point.z+y*Math.sin(a))
  return point
}

// Project the bottom contour onto the floor at each angle of the tumble.
// Empty corners of a drawing must never lift a falling performer off the road.
export function clearance(data,w,h){
  const bottom=[]
  for(let x=0;x<w;x+=2){
    for(let y=h-1;y>=0;y--){
      if(data[(y*w+x)*4+3]<150)continue
      bottom.push([x-w/2,h-1-y])
      break
    }
  }
  const samples=Array.from({length:25},(_,i)=>{
    const a=i/24*1.06,s=Math.sin(a),c=Math.cos(a)
    let low=Infinity
    for(const [x,y] of bottom)low=Math.min(low,x*s+y*c)
    return Number.isFinite(low)?low/h:0
  })
  return angle=>{
    const u=clamp(Math.abs(angle)*24/1.06,0,24),i=Math.min(23,Math.floor(u))
    return samples[i]+(samples[i+1]-samples[i])*(u-i)
  }
}

// One reusable draw call per active impact. Thin hot cores give way to
// fragments following ballistic paths, with a distinct low spray on landing.
export function impactFan(T,root){
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(12*6*3),3)
  const color=new T.BufferAttribute(new Float32Array(position.array.length),3)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  root.add(mesh)
  function update(r){
    const floor=r?.landed,age=floor?r.fall-landingTick:r?.age
    mesh.visible=!!r&&age>=0&&age<12
    if(!mesh.visible)return
    const u=age/12
    mesh.position.set(floor?r.slide:r.x,floor?1:r.height,5)
    material.opacity=(1-u)**1.35
    const cool=floor||r.shield
    for(let i=0;i<12;i++){
      const a=i*2.4+.38,dx=Math.cos(a),dy=Math.sin(a)
      const l=(.75+(i*7%13)*.045)*(floor?1.45:.65+.28*r.power)
      const start=(floor?3:1)+u*24*l
      const length=(i%3===0?19:11)*l*(1-.42*u)
      const width=(i%3===0?2.7:1.35)*(1-u*.6)
      const vx=dx,vy=floor?Math.abs(dy)*.44:dy
      for(let k=0;k<6;k++){
        const j=i*6+k,tip=k===2||k===4,tail=k===0||k===3
        const travel=start+length*(tip?1:tail?0:.28)
        const offset=tip||tail?0:k===1?width:-width
        const y=travel*vy+offset*vx-10*u*u
        position.setXYZ(j,travel*vx-offset*vy,floor?Math.max(0,y):y,(i%3)*u*3)
        if(tip||tail)color.setXYZ(j,cool ? .08 : 1,cool ? .57 : .19,cool?1:.01)
        else color.setXYZ(j,cool ? .58 : 2.1,1.5,cool?2:.55)
      }
    }
    position.needsUpdate=color.needsUpdate=true
  }
  return {update,dispose(){geometry.dispose();material.dispose()}}
}
