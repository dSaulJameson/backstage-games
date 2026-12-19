import * as T from './vendor/three.module.min.js'
import {createWallet,createWalletLinks} from './wallet.js'
import {paintEffect,paintFighter} from '../arena.js'
import {createProp,pocketRoundhouse,roundhouseImpact} from './props.js'

const {sin,cos,PI,hypot} = Math
const TAU = 2*PI
const clamp = x => Math.max(0,Math.min(1,x))
const mix = (a,b,t) => a+(b-a)*t
function ramp(a,b,t) {
  const v=clamp((t-a)/(b-a))
  return v*v*(3-2*v)
}
const gold = [1,.29,.035], lime = [.35,1,.08], ice = [.03,.54,1], ivory = [1,.93,.65]

// Bake the details on each moving part into a single vertex-coloured mesh.
function model(metalness=.16,roughness=.52) {
  const pos=[], norm=[], color=[]
  function add(g,hex,x,y,z,rz=0,ry=0) {
    g.rotateY(ry).rotateZ(rz).translate(x,y,z)
    const {position:p,normal:n}=g.attributes
    const c=new T.Color(hex)
    for(let i=0;i<(g.index?.count??p.count);i++){
      const j=g.index?g.index.getX(i):i
      pos.push(p.getX(j),p.getY(j),p.getZ(j))
      norm.push(n.getX(j),n.getY(j),n.getZ(j))
      color.push(c.r,c.g,c.b)
    }
    g.dispose()
  }
  function oval(col,x,y,z,w,h,d,rz,ry) {
    add(new T.SphereGeometry(1,16,10).scale(w,h,d),col,x,y,z,rz,ry)
  }
  function finish() {
    const g=new T.BufferGeometry()
    for(const [name,values] of Object.entries({position:pos,normal:norm,color}))
      g.setAttribute(name,new T.Float32BufferAttribute(values,3))
    return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness,roughness}))
  }
  return {add,oval,finish}
}

// Dynamic strips, shards and speed lines share one transparent pass per frame.
function strokes(scene) {
  const geometry=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array(15000*3),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(15000*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',positions)
  geometry.setAttribute('color',colors)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
    blending:T.AdditiveBlending,forceSinglePass:true
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=4
  scene.add(mesh)
  let count=0
  function vertex(x,y,z,c,a){
    positions.setXYZ(count,x,y,z)
    colors.setXYZW(count++,c[0],c[1],c[2],a)
  }
  function line(x,y,ex,ey,z,w,w2,c,a,a2=a){
    const len=hypot(ex-x,ey-y)
    if(len<.0001||count+6>positions.count)return
    const nx=(ey-y)/len,ny=(x-ex)/len
    vertex(x+w*nx,y+w*ny,z,c,a)
    vertex(x-w*nx,y-w*ny,z,c,a)
    vertex(ex+w2*nx,ey+w2*ny,z,c,a2)
    vertex(ex+w2*nx,ey+w2*ny,z,c,a2)
    vertex(x-w*nx,y-w*ny,z,c,a)
    vertex(ex-w2*nx,ey-w2*ny,z,c,a2)
  }
  // Shared vertical edges keep the foreground/background transition solid
  // as a ribbon circles the fighter and crosses the camera's near side.
  function ribbon(x,y,z,ex,ey,ez,w,w2,c,a){
    if(count+6>positions.count)return
    vertex(x,y+w,z,c,a)
    vertex(x,y-w,z,c,a)
    vertex(ex,ey+w2,ez,c,a)
    vertex(ex,ey+w2,ez,c,a)
    vertex(x,y-w,z,c,a)
    vertex(ex,ey-w2,ez,c,a)
  }
  function ring(x,y,z,rx,ry,w,c,a,angle=0,span=TAU) {
    if(count+32*6>positions.count)return
    let ca=cos(angle),sa=sin(angle)
    for(let i=1;i<=32;i++){
      const theta=angle+span*i/32
      const cb=cos(theta),sb=sin(theta)
      vertex(x+(rx+w)*ca,y+(ry+w)*sa,z,c,a)
      vertex(x+(rx-w)*ca,y+(ry-w)*sa,z,c,a)
      vertex(x+(rx+w)*cb,y+(ry+w)*sb,z,c,a)
      vertex(x+(rx+w)*cb,y+(ry+w)*sb,z,c,a)
      vertex(x+(rx-w)*ca,y+(ry-w)*sa,z,c,a)
      vertex(x+(rx-w)*cb,y+(ry-w)*sb,z,c,a)
      ca=cb;sa=sb
    }
  }
  function burst(x,y,z,r,c,a){
    for(let i=0;i<18;i++){
      const th=TAU*i/18
      line(x,y,x+r*cos(th),y+r*sin(th),z,.14*r,0,c,a*.46,0)
    }
  }
  function halo(from,to,normal,next,r,c,a){
    if(count+12>positions.count)return
    const z=.015
    for(const s of [-r,r]){
      const l=from.x+normal.x*s,b=from.y+normal.y*s
      const x=to.x+next.x*s,y=to.y+next.y*s
      vertex(from.x,from.y,z,c,a)
      vertex(l,b,z,c,0)
      vertex(to.x,to.y,z,c,a)
      vertex(l,b,z,c,0)
      vertex(x,y,z,c,0)
      vertex(to.x,to.y,z,c,a)
    }
  }
  function flush(){
    geometry.setDrawRange(0,count)
    mesh.visible=!!count
    if(count)for(const attr of [positions,colors]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,count*attr.itemSize)
      attr.needsUpdate=true
    }
    count=0
  }
  return {line,ring,burst,halo,ribbon,flush}
}

function chain(scene,fx){
  const links=createWalletLinks(64),wallet=createWallet()
  scene.add(links,wallet)
  const temp=new T.Object3D(),tangent=new T.Vector3(),axis=new T.Vector3(1,0,0)
  const grip=new T.Vector3(),clip=new T.Vector3(),tip=new T.Vector3(),end=new T.Vector3()
  const previous=new T.Vector3(),trail=new T.Vector3(),point=new T.Vector3()
  const curve=Array.from({length:41},()=>new T.Vector3())
  const lengths=new Float32Array(41)
  // Fit the links by arc length rather than parameter. Even on tight bends
  // at the belt or during wind-up, every steel link meets its neighbours.
  function layChain(sag,depth,pitch,twist,flash){
    let total=0
    for(let i=0;i<curve.length;i++){
      const a=i/40,s=sin(a*PI)
      point.lerpVectors(grip,tip,a)
      point.y+=s*sag
      point.z+=s*depth
      curve[i].copy(point)
      if(i)total+=point.distanceTo(curve[i-1])
      lengths[i]=total
    }
    const count=Math.min(64,Math.max(1,Math.round(total/pitch)))
    links.count=count
    const scale=total/count/.128
    let j=1
    for(let i=0;i<count;i++){
      const u=(i+.5)/count,d=u*total
      while(j<40&&lengths[j]<d)j++
      const a=curve[j-1],b=curve[j]
      const dist=lengths[j]-lengths[j-1]
      temp.position.lerpVectors(a,b,(d-lengths[j-1])/Math.max(dist,.00001))
      tangent.subVectors(b,a).normalize()
      temp.quaternion.setFromUnitVectors(axis,tangent)
      temp.rotateX((i%2?1.19:-.38)+.18*sin(PI*u*2+twist))
      temp.scale.setScalar(scale)
      temp.updateMatrix()
      links.setMatrixAt(i,temp.matrix)
      if(flash>=0&&Math.abs(u-flash)<.14){
        const b=1-Math.abs(u-flash)/.14
        const {x,y,z}=temp.position
        fx.line(x-.024,y-.025,x+.024,y+.025,z+.07,.069,.069,ivory,b*.9)
      }
    }
    links.instanceMatrix.needsUpdate=true
  }
  // Follow the arm's 52-tick performance. The free end lags the wrist on
  // lift, rolls overhead, and finally straightens at the simulation hit.
  function path(p,f,to,out){
    const up=ramp(5,12,f),cast=ramp(12,20,f)**1.45
    out.copy(clip)
    out.x-=p.dir*.51*up
    out.y=mix(out.y,p.y+2.05,up)
    out.z=mix(out.z,.61,up)
    out.lerp(to,cast)
    out.y+=sin(PI*cast)*1.18
    out.z+=sin(PI*cast)*.16
  }
  return (p,q,rig,t,events)=>{
    const d=p.dir,active=p.action==='special',frame=active?p.progress*52:0
    wallet.name='wallet-'+p.seat
    links.name='links-'+p.seat
    const lift=ramp(4,9,frame),home=ramp(34,43,frame)
    const deployed=lift*(1-home)
    if(rig.walletClip)rig.walletClip.getWorldPosition(clip)
    else clip.set(p.x-.32*d,p.y+1.09,.36)
    clip.z+=.135
    if(rig.walletBuckle)rig.walletBuckle.getWorldPosition(grip)
    else grip.set(p.x+.09*d,p.y+1.09,.35)
    grip.z+=.085
    if(active){
      (rig.walletGrip||rig.hand).getWorldPosition(point)
      grip.lerp(point,ramp(3,5,frame)*(1-ramp(39,44,frame)))
    }
    const reach=p.reach??4.6
    const distance=(q.x-p.x)*d
    const low=q.id==='joe-rogan'
    const linedUp=distance>0&&distance<=reach&&Math.abs(q.y-p.y)<=1.12
    const impact=active&&frame>=20&&events.findLast(e=>e.move==='special'&&
      (e.type==='hit'&&e.seat===p.seat||e.type==='block'&&e.seat===q.seat))
    const block=impact?.type==='block'
    const caught=impact&&!block&&p.landed
    const connect=frame<20?linedUp:caught||block
    // Follow a confirmed reel-in. Glancing strikes and guards bounce away.
    const contact=connect?Math.max(.62,distance-(block?.86:.59)):reach-.93
    const height=connect?(p.y+q.y)*.5+(low?.57:1.55):p.y+1.46
    end.set(p.x+d*contact,height,.47)
    if(block)end.x-=d*.45*ramp(20,23,frame)
    const pull=ramp(block?20:caught?25:21,38,frame)
    path(p,frame,end,tip)
    tip.lerp(clip,pull)
    tip.y=Math.max(.39,tip.y-sin(PI*pull)*(block?.26:low?.24:.59))
    tip.z+=sin(PI*pull)*.19
    const crack=ramp(14,20,frame)*(1-ramp(22,33,frame))
    const loose=.08*sin(t*7)*Math.min(1,Math.abs(p.vx||0))
    const arc=mix(-.28+loose,-.28+.64*sin(PI*ramp(9,21,frame))+.26*crack,deployed)
    const flash=impact?(block?1-impact.age/6:impact.age/8):frame>=15&&frame<20?(frame-15)/5:-1
    layChain(arc,.108+.13*deployed,mix(.061,.128,deployed),active?frame*.18:t,flash)
    const spin=-1.31+loose-4.91*ramp(6,18,frame)-1.37*pull+.25*sin(pull*TAU)
    wallet.position.copy(tip)
    const size=.53+.47*ramp(9,16,frame)*(1-ramp(30,39,frame))
    wallet.scale.set(d*size,size,size)
    wallet.rotation.set(.14+.32*sin(frame*.31)*deployed,-d*.28*sin(frame*.42),spin*d,'ZXY')
    // A fine double wake follows the leading edge, without a false impact
    // burst on a miss. The guard's cooler rebound contrasts a successful hit.
    if(frame>11&&frame<26){
      const fire=ramp(11,18,frame)*(1-ramp(20,26,frame))
      path(p,frame,end,previous)
      for(let i=1;i<=22;i++){
        const v=i/22,w=(1-v)*fire
        path(p,frame-v*5.2,end,trail)
        fx.line(previous.x,previous.y,trail.x,trail.y,.36,.126*w,.12*w,block?ice:gold,w*.42)
        fx.line(previous.x,previous.y+.10,trail.x,trail.y+.10,.37,.021*w,.018*w,ivory,w*.88)
        previous.copy(trail)
      }
    }
  }
}

function viperHead(){
  const skull=model(),jaw=model(),rattle=model(.25,.43)
  skull.oval(0x536321,.015,.096,0,.34,.171,.221)
  skull.oval(0xaabd3e,.22,.080,0,.204,.138,.153)
  skull.oval(0xf2dc84,.133,.016,0,.294,.063,.184)
  skull.oval(0xa02838,.148,-.018,0,.26,.035,.145)
  jaw.oval(0xdbc369,.177,-.03,0,.265,.061,.134)
  jaw.oval(0xba3547,.165,.007,0,.244,.043,.116)
  jaw.oval(0xf36b64,.203,.025,0,.16,.033,.087)
  for(const side of [-1,1]){
    skull.oval(0x5b7822,-.051,.104,side*.112,.201,.135,.142)
    skull.oval(0x1b210f,.139,.126,side*.166,.095,.079,.038)
    skull.oval(0xffd52d,.141,.126,side*.182,.07,.055,.031)
    skull.oval(0x0a1010,.145,.126,side*.21,.014,.051,.008,-.17)
    skull.oval(0xffffff,.167,.149,side*.211,.011,.011,.008)
    skull.oval(0x8ba739,.093,.193,side*.153,.15,.036,.066,-.30)
    skull.oval(0x232915,.356,.11,side*.098,.033,.019,.019,.31)
    // A wide root and a narrow curved needle on each side of the bite.
    skull.add(new T.CylinderGeometry(.044,.026,.109,9),0xfffae7,.325,-.069,side*.113,.094)
    skull.add(new T.CylinderGeometry(.026,.001,.132,9),0xfffae7,.305,-.18,side*.113,-.25)
    jaw.add(new T.ConeGeometry(.023,.079,7),0xffffff,.315,.069,side*.072,-.20)
  }
  for(let i=0;i<7;i++){
    const w=.089-.007*i
    rattle.oval(i%2?0xf4d577:0xa58242,i*.057,0,0,.052,w,w)
  }
  const head=new T.Group(),upper=skull.finish(),lower=jaw.finish()
  head.add(upper,lower)
  return {head,upper,lower,tail:rattle.finish()}
}

function rattlesnake(scene,fx){
  const group=new T.Group()
  scene.add(group)
  const {head,upper,lower,tail}=viperHead()
  // A tapered tube around a moving spine. The dorsal diamonds follow the
  // same vertices through both bites, so the scales never slide on the body.
  const length=72,sides=18,total=(length+1)*sides
  const positions=new T.BufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage)
  const normals=new T.BufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(total*3),3)
  const indices=[],rings=[]
  const spine=Array.from({length:length+1},()=>new T.Vector3())
  for(let j=0;j<sides;j++){
    const angle=TAU*j/sides
    rings.push([cos(angle),sin(angle)])
  }
  for(let i=0;i<=length;i++)for(let j=0;j<sides;j++){
    const v=i*sides+j,next=i*sides+(j+1)%sides
    if(i<length)indices.push(v,next,v+sides,next,next+sides,v+sides)
    const diamond=Math.abs((i+6)%12-6)/6+Math.min(j,sides-j)/7
    const tint=j>6&&j<12?0xefd781:diamond<.81?0x15251a:diamond<1.13?0xffda54:
      (i+j)%2?0x72912a:0x9aae43
    const c=new T.Color(tint)
    colors.setXYZ(v,c.r,c.g,c.b)
  }
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',positions)
  g.setAttribute('normal',normals)
  g.setAttribute('color',colors)
  const body=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.42}))
  body.frustumCulled=false
  group.add(body,head,tail)
  const tangent=new T.Vector3(),side=new T.Vector3(),front=new T.Vector3(),prevSide=new T.Vector3()
  const first=16/42,last=24/42
  return (p,u,hand,reach,y,t) => {
    group.visible=p?.action==='special'
    if(!group.visible)return
    const dir=p.dir,size=ramp(.01,.12,u)*(1-ramp(.75,.92,u))
    const bite1=ramp(.198,first,u)*(1-ramp(first+.024,.487,u))
    const bite2=p.landed?ramp(.487,last,u)*(1-ramp(.625,.85,u)):0
    const thrust=Math.max(bite1,bite2)
    const loaded=ramp(.055,.195,u)*(1-ramp(.68,.85,u))
    const coil=loaded*(1-thrust)
    const retract=sin(PI*ramp(.404,.559,u))
    const x=mix(hand.x+dir*(.26+.24*loaded+.30*retract),p.x+dir*(reach-.33),thrust)
    const h=mix(hand.y+coil*(.73+.19*sin(t*26))-.36*retract,y,thrust)
    const z=.42+.12*thrust
    // A coiled neck unfolds into the first lunge then springs back to strike again.
    for(let i=0;i<=length;i++){
      const a=i/length,envelope=sin(a*PI)
      const wave=TAU*a+.52*sin(t*17)
      spine[i].set(
        mix(hand.x,x,a)+dir*envelope*(.43*coil*sin(wave)+.09*thrust),
        mix(hand.y,h,a)+envelope*((.22+.15*coil)*sin(wave+.6)-.17-.16*retract),
        mix(hand.z,z,a)+envelope*(.19+.14*cos(wave)*coil))
    }
    for(let i=0;i<=length;i++) {
      const a=i/length,k=spine[i]
      const radius=(.076+.041*sin(a*PI)+.022*a)*size
      tangent.subVectors(spine[Math.min(i+1,length)],spine[Math.max(i-1,0)]).normalize()
      side.set(-tangent.y,tangent.x,0).normalize().multiplyScalar(dir)
      front.crossVectors(tangent,side)
      for(let j=0;j<sides;j++){
        const [c,s]=rings[j]
        const nx=side.x*c+front.x*s,ny=side.y*c+front.y*s,nz=front.z*s
        positions.setXYZ(i*sides+j,k.x+nx*radius,k.y+ny*radius,k.z+nz*radius)
        normals.setXYZ(i*sides+j,nx,ny,nz)
      }
      if(i)fx.halo(spine[i-1],k,prevSide,side,.37,lime,.37*size*(.25+thrust)*ramp(0,.14,a))
      prevSide.copy(side)
    }
    positions.needsUpdate=normals.needsUpdate=true
    head.position.set(x,h,z)
    head.scale.set(dir*size,size,size)
    head.rotation.set(0,-.29*dir,dir*(.15+.18*coil-.24*thrust),'ZYX')
    const gape=loaded*(1-ramp(.32,first,u)+(p.landed?ramp(.412,.485,u)-ramp(.527,last,u):0))
    upper.rotation.z=.11+.19*gape
    lower.rotation.z=-.40-.60*gape
    tail.position.copy(hand)
    tail.position.z+=.12
    tail.scale.set(dir*size,size,size)
    tail.rotation.z=dir*(-1.69+.30*sin(t*67))
    fx.burst(x,h,.18,.56,lime,size*(.47+.49*thrust))
    if(thrust>.23)for(let i=0;i<9;i++){
      const phase=(t*3.2+i*.277)%1, dy=i%2?1:-1
      const px=x-dir*phase*1.26,py=h+dy*(.19+.50*phase)*(i%3+2)/4
      fx.line(px,py,px-dir*.53,py+dy*.06,z,.021,0,lime,(1-phase)*thrust)
    }
  }
}

function effects(fx,e,players){
  const {x,y,age,type}=e
  const z=.79
  const id=players[e.seat]?.id
  if(id==='joe-rogan'){
    if(type==='special')return // the shoe supplies its own charge animation
    if(type==='hit'&&e.move==='special')return roundhouseImpact(fx,e)
  }
  if(type==='drain'||type==='reverse'){
    const u=clamp(age/29)
    if(u>=1)return
    const p=players[e.seat],q=players[e.target]
    if(type==='drain'){
      if(e.damage<=0)return
      for(let i=0;i<9;i++){
        const phase=ramp(i*.04,.61+i*.04,u)
        const w=sin(PI*phase),a=tint(p)
        const tx=mix(x,p.x,phase),ty=mix(y,p.y+1.52,phase)+.55*w*sin(i*12+u*9)
        fx.line(tx-.092*w,ty,tx+.092*w,ty,.88,.031,.031,a,w)
        fx.line(tx,ty-.092*w,tx,ty+.092*w,.88,.031,.031,a,w)
      }
    }else{
      const f=ramp(0,.55,u),v=sin(u*PI)
      for(const sign of [-1,1]){
        const dx=mix(p.x,q.x,f),dy=mix(p.y,q.y,f)+1.55
        fx.line(p.x,p.y+1.55,dx,dy+v*.62*sign,.33,.014,.057*v,tint(p),v*.5,v)
        fx.line(dx,dy+v*.62*sign,q.x,q.y+1.55,.33,.057*v,0,ice,v)
      }
    }
    return
  }
  if(type==='pull'){
    // Move the loop with the snared opponent during Jay's sixteen-tick reel-in.
    const q=players[e.target]
    const u=clamp((age-7)/18)
    if(!q||u>=1)return
    const h=q.y+(q.id==='joe-rogan'?.56:1.37)
    const blink=1-ramp(.71,1,u)
    for(const sign of [-1,1]){
      fx.ring(q.x,h+sign*.104,.65,(q.id==='joe-rogan'?.19:.465)+.12*(1-u),.13,.012*blink,gold,.7*blink,sign*(u*TAU),PI*1.36)
      for(let i=0;i<3;i++){
        const a=q.x+e.dir*(.26+.14*i+.15*sin(u*15+i))
        const b=h+sign*(.21+i*.13)
        fx.line(a,b,a+e.dir*(.98-.18*i),b,z,.032,0,ivory,.86*blink*u,0)
      }
    }
    return
  }
  if(type==='fang'){
    // Two slanted, interrupted cuts mark the second bite.
    const u=age/22
    if(u>=1)return
    for(const side of [-1,1]){
      const a=x+.18*side+e.dir*.61,b=y+.67
      const swipe=ramp(0,.26,u),end=ramp(.24,.92,u)
      const mid=mix(end,swipe,.58)
      for(const tip of [end,swipe]){
        fx.line(a-e.dir*mid,b-mid*1.41,a-e.dir*tip,b-tip*1.41,z,.092,0,lime,1-end,.24)
        fx.line(a-e.dir*mid,b-mid*1.41,a-e.dir*tip,b-tip*1.41,z,.04,0,ivory,1-end)
      }
    }
    return
  }
  if(type==='jump'||type==='dash'){
    const u=age/17
    if(u>=1)return
    fx.ring(x,y+.045,.4,.19+u*.86,.04+.085*u,.018*(1-u),ivory,.47*(1-u))
    for(let i=0;i<7;i++){
      const v=(i+1)/7, d=type==='dash'?-e.dir:i%2?-1:1
      const a=x+d*(.10+u*v*.89),b=y+.03+u*(1-u)*(.1+.96*v)
      fx.line(a,b,a+d*v*.45,b+.07,.49,.04*(1-u),0,ivory,.53*(1-u))
    }
    return
  }
  if(type==='special'){
    const u=age/20
    if(u>=1)return
    const tint=palette[shortId(id)]||colors[players[e.seat]?.kind]||gold
    for(let i=0;i<15;i++){
      const a=i*TAU/15+.28
      const dist=(1-u)**1.4*1.7+.21
      fx.line(x+cos(a)*dist,y+sin(a)*dist,.01+x+cos(a)*(dist+.56),y+sin(a)*(dist+.56),
        -.31,.052*(1-u),0,tint,1-u)
    }
    fx.ring(x,y,-.46,.72+u,.72+u,.05*(1-u),tint,1-u,u*3,PI*1.54)
    return
  }
  if(type==='spike'){
    const u=clamp(age/16),d=e.dir
    for(let i=-1;i<=1;i++){
      const px=x+d*(u*.44+i*.19),py=y-u*2.1
      fx.line(px,py,px-d*.46,py+1.36,z,.052*(1-u),0,i?gold:ivory,1-u,0)
    }
    return
  }
  if(type==='burst'){
    if(age>=22)return
    const u=age/22,fade=(1-u)**2,r=.26+Math.sqrt(u)*1.95
    for(const d of [-1,1]){
      fx.ring(x,y,z,r,.95*r,.10*fade,ice,fade,d*PI*.5+u*2.1,PI*.94)
      fx.ring(x,y,z+.01,r*.84,r*.62,.041*fade,ivory,fade,d*PI*.5-u*1.9,PI*.88)
    }
    for(let i=0;i<18;i++){
      const a=i*PI/9+.23,dx=r*cos(a),dy=r*sin(a),k=1.19+.27*sin(i*73)
      fx.line(x+dx*.75,y+dy*.75,x+dx*k,y+dy*k,z,.075*fade,0,i%3?ice:ivory,fade)
    }
    return
  }
  if(type==='grab'||type==='tech'||type==='rebound'||type==='hit'&&e.move==='throw'){
    const slam=type==='hit',catching=type==='grab',escape=type==='tech'
    const u=age/(catching?12:slam?27:19)
    if(u>=1)return
    const fade=(1-u)**2, radius=catching?.48-.26*u:.26+Math.sqrt(u)*(slam?1.84:.83)
    const c=escape?ice:gold
    for(const side of [-1,1]){
      const origin=slam?.105:y
      fx.ring(x,origin,z,radius,slam?.14*radius:radius,.047*fade,c,fade,side*PI*.5+u*3,PI*.87)
      if(!catching)for(let i=0;i<8;i++){
        const t=i*.13+u*2.3, dx=side*t*(slam?.89:.42)
        const h=origin+sin(PI*u)*(.24+.5*sin(i*3.7)**2)
        fx.line(x+dx,h,x+dx*1.25,h+.18*cos(i),z,.032*fade,0,ivory,fade)
      }
    }
    if(!slam)return
  }
  const guard=type==='block'||type==='parry'
  if(!guard&&type!=='hit'&&type!=='ko')return
  const power=e.move==='special',fatal=type==='ko'
  const c=guard?ice:power?tint(players[e.seat]):gold
  const mag=fatal?1.8:guard?type==='parry'?1.03:.59:power?1.18:e.move==='kick'?.91:.73
  const u=age/(fatal?36:power?23:17)
  if(u>=1)return
  const fade=(1-u)**1.6
  if(guard){
    fx.ring(x,y,z,.28+u*.51,.56+u*.74,.04*fade,c,fade)
    fx.ring(x,y,z,.24+u*.41,.48+u*.66,.023*fade,[.71,.98,1],fade)
  }
  const burst=clamp(1-u*2.35)
  if(burst){
    fx.burst(x,y,z,.91*mag,c,burst)
    fx.burst(x,y,z,.53*mag,ivory,burst)
    fx.line(x-mag*1.43,y-.048,x,y,z,.001,.042,c,0,burst)
    fx.line(x+mag*1.43,y+.048,x,y,z,.001,.042,c,0,burst)
    if(!guard)fx.ring(x,y,z,.17+.87*u,.17+.87*u,.026,c,burst)
  }
  const n=fatal?29:power?19:13
  for(let i=0;i<n;i++){
    // Event id seeds direction and speed, never the local display frame rate.
    const a=TAU*i/n+.17*sin(i*25+e.id)+e.id*.37
    const speed=(.74+.45*sin(i*7.12+e.id))*mag
    const vx=cos(a)*speed,vy=sin(a)*speed
    const dist=.15+1.42*u
    const px=x+vx*dist,py=y+vy*dist-u*u*.48
    const len=(.24+.47*(i%3===0))*fade
    const w=.073*mag*fade
    fx.line(px,py,px+vx*len,py+vy*len,z,w,0,c,fade)
    fx.line(px,py,px+vx*len*.75,py+vy*len*.75,z,.37*w,0,ivory,fade)
  }
}

// A separate kit per seat makes mirror matches possible. Keep the kit warm
// between rounds, and release GPU allocations whenever the player changes.
function reset(group){
  const disposed=new Set()
  function free(resource){
    if(resource&&!disposed.has(resource)){
      resource.dispose()
      disposed.add(resource)
    }
  }
  group.traverse(node=>{
    if(node.isInstancedMesh)free(node)
    free(node.geometry)
    free(node.material?.map)
    free(node.material)
  })
  group.clear()
}
const shortId=id=>id==='luis-j-gomez'?'luis':id==='big-jay-oakerson'?'jay':id
const palette={
  jay:gold,luis:lime,'steve-rannazzisi':[.39,.66,1],'dave-smith':gold,'ari-shaffir':[.96,.11,.61],
  'dan-soder':[1,.51,.047],'bobby-kelly':[1,.82,.11],'zac-amico':[.32,.47,1],
  'tim-dillon':[.14,1,.18],'tim-butterly':[1,.03,.19],'shane-gillis':[1,.45,.017],
  'tom-segura':[.02,1,.77],'joe-derosa':lime,'colum-tyrrell':lime,'dru-montana':lime,
  'ben-avery':[.07,1,.19],'christine-evans':[1,.18,.02],'michael-ridley':[1,.14,.49],
  'jace-avery':[.32,.94,1],'devan-costa':[1,.25,.019],'jamar-neighbors':ice
}
const colors={counter:ice,stun:[.68,.14,1],drain:[.23,1,.64],slam:gold,blast:[1,.34,.11],dash:[1,.11,.23]}
const tint=p=>palette[shortId(p?.id)]||colors[p?.kind]||gold
const hex=rgb=>'#'+rgb.map(n=>Math.round(255*n**.55).toString(16).padStart(2,'0')).join('')

// Reuse the original hand-drawn moves as animated decals in world space.
// Mipmaps stay off because only active effects repaint, at most 30 times/s.
function artPlane(parent){
  const canvas=document.createElement('canvas')
  const density=matchMedia('(min-width:900px)').matches?2:1
  canvas.width=640*density;canvas.height=400*density
  const c=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.generateMipmaps=false
  map.minFilter=T.LinearFilter
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(6.4,4),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }))
  mesh.frustumCulled=false
  mesh.renderOrder=2
  parent.add(mesh)
  let last
  return (frame,x,y,z,size,paint)=>{
    mesh.position.set(x,y,z)
    mesh.rotation.x=-.13
    mesh.scale.setScalar(size)
    if(frame===last)return
    last=frame
    c.setTransform(density,0,0,density,0,0)
    c.clearRect(0,0,640,400)
    c.save()
    c.translate(320,200)
    c.lineCap=c.lineJoin='round'
    paint(c)
    c.restore()
    map.needsUpdate=true
  }
}
function inkMove(id,group){
  const draw=artPlane(group)
  const arc={'mike-cannon':.93,'jace-avery':.16,'joe-derosa':-.48,'brendan-schaub':.77,
    'michael-ridley':.28,'dave-attell':.61,'crack-amico':.13,'tony-hinchcliffe':.32}[id]||0
  return ({p,t,d,scale,f,r,x,y,X,Y,fxColor,wind})=>{
    const kind=p.kind
    let u=.11+.37*f+.34*r, size=1.25,offset=0
    const phase=sin(PI*f)
    y+=arc*phase
    if(kind==='counter'){
      x=p.x+.068*d;y=p.y+1.43
      size=1.16
      u=.04+.49*wind+.41*r
    }else if(kind==='slam'){
      x=p.x;y=p.y+.04;size=p.reach/2.03
      u=.082+.149*f+.769*r
      offset=75
    }else if(kind==='dash'){
      x=p.x;y=p.y+1.34;u=.09+.55*wind+.36*r;size=1.13
    }else if(kind==='drain'){
      u=.05+.15*f+.8*r
      x=mix(x,p.x+d*1.53,r);y=mix(y,p.y+1.48,r)
    }else{
      if(r>0){x=X+d*r*.54;y=Y+.31*sin(PI*r)}
      size*=1+.28*phase
      if(id==='tony-hinchcliffe')u=.05+f*.56+.22*r
    }
    const color=hex(fxColor)
    draw(Math.floor(t*30),x,y+offset*size/100,.644,scale*size,c=>{
      paintEffect(c,{kind,dir:d,x:0,y:offset,progress:u},{id,kind,color},t)
    })
  }
}
function transformation(group){
  const draw=artPlane(group)
  return (p,t)=>{
    draw(Math.floor(t*30),p.x,p.y+1.34,.25,1.4,c=>{
      paintFighter(c,{...p,x:0,y:95},{color:'#ff4a98'},t)
    })
  }
}
function makeSeat(scene,fx){
  const props=new T.Group(),change=new T.Group(),grip=new T.Vector3()
  scene.add(props,change)
  let last,custom,draw,transform
  return (p,q,rig,t,cinematic,events)=>{
    const id=shortId(p.id)
    if(last!==id){
      reset(props)
      last=id
      custom=id==='luis'
      draw=id==='joe-rogan'?pocketRoundhouse(fx):
        id==='jay'?chain(props,fx):id==='luis'?rattlesnake(props,fx):
        createProp(id,props,fx,model)||inkMove(id,props)
    }
    const stunned=p.action==='hit'&&p.stunnedBy
    change.visible=stunned==='michael-ridley'||stunned==='jace-avery'
    rig.root.visible=!change.visible
    if(change.visible){
      transform??=transformation(change)
      transform(p,t)
    }else if(stunned){
      const color=palette[stunned]||[.93,.54,1]
      const size=Math.min(1,(1-p.progress)*5)
      const py=p.y+2.715
      // Orbital paths, with the front and back half passing either side of the head.
      for(let i=0;i<5;i++){
        const angle=i*TAU/5+t*7
        const x=p.x+.47*cos(angle),y=py+.115*sin(angle),z=.48*sin(angle)
        if(stunned==='joe-derosa'||stunned==='shane-gillis'){
          const u=(t*2.4+i/5)%1
          const bubble=stunned==='shane-gillis'?ivory:lime
          fx.ring(x,p.y+1.85+.99*u,.609,.062*size,.07*size,.014,bubble,size*(1-u))
        }
        fx.line(x-.076*size,y,x+.076*size,y,z,.022,.022,color,size)
        fx.line(x,y-.077*size,x,y+.077*size,z,.022,.022,color,size)
      }
    }
    if(id==='jay'){
      rig.walletProps=props
      props.visible=rig.root.visible
      draw(p,q,rig,t,events)
      return
    }
    props.visible=p.action==='special'&&(!cinematic||custom||id==='joe-rogan')
    if(!props.visible)return
    if(id==='joe-rogan')return draw(p,rig,cinematic)
    const d=p.dir
    const intro=cinematic?.seat===p.seat?cinematic.age/32:1
    const charge=ramp(0,.25,intro)
    const u=p.progress
    const reach=id==='luis'&&u>.487?4.85:p.reach??4.35
    const distance=(q.x-p.x)*d
    const linedUp=distance>=-.05&&distance<=reach&&Math.abs(q.y-p.y)<=1.12
    const end=linedUp?Math.max(.55,distance-.18):reach
    const height=1.55+(linedUp?(q.y+p.y)/2:p.y)
    rig.hand.getWorldPosition(grip)
    if(custom){
      // Maintain the wind-up pose between the close-up and the live swing.
      draw(p,Math.max(u,.064*charge),grip,end,height,t)
      return
    }
    const strike=p.impact/p.duration
    const wind=clamp(u/strike)
    const f=ramp(.15,1,wind)
    const r=clamp((u-strike)/(1-strike))
    const after=events.findLast(e=>e.seat===p.seat&&e.move==='special'&&e.type==='hit')
    const X=after?.x??(p.x+d*end),Y=after?.y??height
    const gx=grip.x,gy=grip.y
    // During the close-up, hold the prop in the space between the fighter's
    // face and the title, then let the wrist take over through the release.
    const posed=1-ramp(.07,.41,wind)
    const startX=gx+d*(.327-.17*posed),startY=gy+.159-.36*posed
    const x=mix(startX,X,f),y=mix(startY,Y,f)
    const scale=charge*(1-ramp(.58,.94,r))*(1-.26*posed)
    const fxColor=tint(p)
    draw({p,q,x,y,d,X,Y,gx,gy,startX,startY,scale,f,r,wind,t,fxColor,hit:!!after,ground:p.y,release:ramp(0,.29,r),posed})
    if(p.kind==='blast'||p.kind==='stun'){
      const arc=sin(f*PI)*.44
      for(let i=0;i<7;i++){
        const h=.29*sin(i*17+f*PI)
        const w=(.94-i*.11)*arc
        fx.line(x,y+h,x-d*(.24+.21*i),y+h-.196*arc,.33,.073*w,0,fxColor,w,0)
      }
      if(f===0)fx.ring(x,y,.18,.49,.49,.019,fxColor,.42*scale,t*6,PI*1.61)
    }else if(p.kind==='slam'){
      const v=ramp(0,.51,r),a=scale*(1-v)
      for(let i=0;i<2;i++){
        fx.ring(p.x,p.y+.04,.57,(.31+v*p.reach)*(i?1:.58),.11+v*.41,.045*a,fxColor,a)
      }
    }else if(p.kind==='dash'){
      for(let i=0;i<9;i++){
        const h=p.y+.49+.204*i
        fx.line(p.x,h,p.x-d*(1.46+sin(i*7+t*31)*.53),h-.13,.26,.046,0,fxColor,scale*sin(PI*wind),0)
      }
    }else if(p.kind==='counter'){
      for(let i=0;i<3;i++)fx.ring(p.x+.26*d,p.y+1.41,.44,.84,1.056,.026,fxColor,scale,t*6+i*TAU/3,1.43)
    }
  }
}
export function createSpecials(scene){
  const fx=strokes(scene)
  const seats=[makeSeat(scene,fx),makeSeat(scene,fx)]
  return function update(state,fighters,time){
    for(const [i,p] of state.players.entries()){
      seats[i](p,state.players[1-i],fighters[i],time,state.cinematic,state.events)
    }
    for(const e of state.events)effects(fx,e,state.players)
    fx.flush()
  }
}
