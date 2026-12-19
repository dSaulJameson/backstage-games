// Three views of the whole comic with the weapon painted into the pose.
// Use the same facing logic for the wet street, its reflection and the map.
import {getFieldPaint as getPaint,loadFieldPaint as loadPaint} from '../../paint.js'
import {reaction,hinge,clearance,impactFan} from './reaction.js'
import {grip} from './grips.js'
import {locomotion,lowReady,makeSkin,measureLegs,poseSkin} from './stride.js'

const requested=new WeakSet()
export function shootingPose(p,forward,side,t,progress,previous,fetchArt=true,r=null){
  // Hysteresis keeps a target flanking the viewer from swapping poses
  // every tick. Don't flip the face as the sights cross the viewer.
  const threshold=previous?.view==='aimSide' ? .82 : .71
  const view=forward>threshold?'aim':forward< -threshold?'aimBack':'aimSide'
  const crossing=view==='aimBack'&&Math.abs(side)<.12
  const facing=view==='aim'?1:crossing?previous?.dir||1:side<0?-1:1
  const f=getPaint(p.character,view,0,t)
  if(!f){
    if(fetchArt&&!requested.has(p)){
      requested.add(p)
      loadPaint(p.character).catch(()=>{})
    }
    return
  }
  requested.delete(p)
  if(!p.alive){
    if(r&&r.fall<3)return {frame:f,view,dir:facing,action:view}
    const action=r&&!r.landed&&!r.airborne?'hit':'ko'
    const frame=getPaint(p.character,action,1,t)
    if(frame)return {frame,view,dir:r?.dir??facing,action}
  }else if(view==='aimSide'&&p.throwCd>35){
    const frame=getPaint(p.character,'grab',0,t)
    if(frame)return {frame,view,dir:facing,action:'throw'}
  }
  return {frame:f,view,dir:facing,action:view}
}

// Find each sole in its half of the image. Wide stances, skate wheels,
// and lifted feet need different centres for their contact shadows.
function soles(data,w,h){
  return [0,1].map(i=>{
    let sum=0,n=0,end=h*.935
    for(let y=h-1;y>end;y--){
      for(let x=Math.floor(w*i/2);x<Math.floor(w*(i+1)/2);x++){
        if(data[(y*w+x)*4+3]<140)continue
        if(!n)end=y-h*.038
        sum+=x;n++
      }
    }
    return n?sum/n/w:null
  })
}

// Side views have a long silhouette at the barrel. Take the centre of
// the muzzle's leading edge, so the flash follows each comic's grip.
function tip(data,w,h,view){
  if(view!=='aimSide'&&view!=='aimBack')return [.5,.45]
  for(let x=w-1;x>.59*w;x--){
    let total=0,n=0
    for(let y=Math.floor(h*.1);y<h*.405;y++){
      if(data[(y*w+x)*4+3]<160)continue
      total+=y;n++
    }
    if(n>=3)return [x/w,total/n/h]
  }
  return [.94,.215]
}

// Upload just the active rectangles, never 24 full character sheets to
// the GPU. A character may reappear after the viewer changes streets.
function cell(T,frame,action,id){
  const {image,x,y,w,h}=frame
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.drawImage(image,x,y,w,h,0,0,w,h)
  const {data}=ctx.getImageData(0,0,w,h)
  const muzzle=action==='aim'?grip(id):tip(data,w,h,action)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return {map,muzzle,profile:action.startsWith("aim")?measureLegs(data,w,h):null,feet:soles(data,w,h),support:action==='hit'?clearance(data,w,h):null}
}

// Two water rings alternating under boots, or a wake under each pair
// of wheels. The rings stay on the street when the player moves on.
function footwork(T,root,plane){
  const soles=[0,1].map(()=>{
    const material=new T.ShaderMaterial({
      uniforms:{skate:{value:false},opacity:{value:0}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`varying vec2 v;
        void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v;
        uniform bool skate;
        uniform float opacity;
        void main(){
          vec2 p=v*2.-1.;
          float d=abs(length(p)-.83);
          float ring=1.-smoothstep(.015,.085,d);
          float wake=(1.-smoothstep(.0,.6,abs(p.y)))*v.x*v.x;
          vec3 color=skate?vec3(.08,.81,1.):vec3(.55,.82,1.);
          gl_FragColor=vec4(color,opacity*(skate?wake:ring));
        }`
    })
    const water=new T.Mesh(plane,material)
    water.rotation.x=-Math.PI/2
    root.add(water)
    return water
  })
  return soles
}

// Faces keep their painted highlights under the neon. A smaller diffuse
// contribution lets street lighting and the player's muzzle light reach
// the whole silhouette. Alpha testing writes depth only on the comic.
export function streetArt(T,unit,plane,flare,weapon){
  const root=new T.Group()
  const material=new T.MeshLambertMaterial({alphaTest:.42,color:0x8f8695,emissive:0xffffff,emissiveIntensity:.72})
  const figure=new T.Mesh(plane,material),flash=new T.Sprite(flare.material.clone())
  root.add(figure,flash)
  root.visible=false
  unit.add(root)
  const pages=new Map()
  const joint=new T.Vector3()
  let previous,water,rig,skin,motion,steps,fan,carry,slide=0,fade=1
  function update(p,dx,dz,d,delta,t,progress,speed,contacts,fetchArt,tick){
    const forward=(dx*Math.cos(p.aim)+dz*Math.sin(p.aim))/(d||1)
    const side=delta/(d||1)
    const r=t?reaction(p,tick,dx/(d||1),dz/(d||1)):null
    if(r&&!p.alive&&previous?.fallDir){
      // Crossing behind a downed player should never flip the fall halfway.
      r.slide*=previous.fallDir*r.dir
      r.angle*=previous.fallDir*r.dir
      r.dir=previous.fallDir
    }
    const pose=shootingPose(p,forward,side,t,progress,previous,fetchArt,r)
    root.visible=!!pose
    if(!pose)return false
    previous={view:pose.view,dir:pose.dir,fallDir:p.alive?null:r?.dir}
    const {frame,dir,action,view}=pose
    const key=action+'/'+frame.x+'/'+frame.y
    if(!pages.has(key))pages.set(key,cell(T,frame,action,p.character))
    const {map,muzzle,feet,support,profile}=pages.get(key)
    material.map=material.emissiveMap=map
    // Face the viewer horizontally. The top stays vertical as they aim up
    // or down, and cover still hides the parts below a car roof or crate.
    root.rotation.y=Math.PI/2+p.aim-Math.atan2(dz,dx)
    motion=locomotion(p,tick,motion)
    const movement=motion.amount*Math.min(1,motion.speed/200)
    const kick=(p.fire||0)/6
    const recoil=t?kick*kick:0
    steps=null
    const h=94*frame.scale,w=h*frame.w/frame.h
    const left=-frame.anchor*w
    const y=profile&&p.alive?0:.14
    figure.position.set(dir*(left+w/2),h/2+y,0)
    figure.scale.set(w,h,1)
    map.repeat.x=dir;map.offset.x=dir<0?1:0
    flash.position.set(dir*(left+muzzle[0]*w),y+(1-muzzle[1])*h,view==='aimBack'?-2:1)
    figure.geometry=plane
    figure.rotation.z=0
    slide=r?.slide||0
    fade=r?.landed?Math.min(1,Math.max(0,(48-r.fall)/12)):1
    if(fade<1&&!material.transparent){
      material.transparent=true
      material.needsUpdate=true
    }
    material.opacity=fade
    material.alphaTest=.42*fade
    const hot=r?Math.max(0,1-r.age/6):0
    material.emissive.setRGB(1+(r?.shield ? .06 : .56)*hot+.35*recoil,1+.18*hot,1+(r?.shield ? .88 : -.1)*hot)
    if(r&&(r.age<12||r.landed))fan??=impactFan(T,root)
    fan?.update(r)
    if(carry)carry.visible=false
    if(profile&&p.alive){
      skin??=makeSkin(T)
      const low=lowReady(p,tick)
      steps=poseSkin(T,skin,{profile,dir,h,w,left,view,recoil,low},motion,dx/(d||1),dz/(d||1),r,hinge,flash.position)
      if(view==='aim'&&low>.08){
        // From the front only the bore was painted. Extend the current
        // field model down from the palms as it rotates into view.
        if(!carry){
          carry=new T.Group()
          root.add(carry)
        }
        if(carry.name!==p.weapon){
          const gun=weapon(p.weapon)
          gun.position.y=-.099
          carry.clear();carry.add(gun);carry.name=p.weapon
        }
        carry.visible=true
        carry.position.copy(flash.position)
        carry.position.z+=1
        carry.rotation.set(0,-Math.PI/2-.39*low,-.81*low,'YXZ')
        const size=p.weapon==='pistol'?66:41
        carry.scale.set(size*low*.85,size,size)
      }
      figure.geometry=skin
      figure.position.set(0,0,0)
      figure.scale.set(1,1,1)
    }else if(r&&action==='hit'){
      const a=r.angle
      figure.rotation.z=a
      figure.position.set(r.slide,h*(.5*Math.cos(a)-support(a))+.15,0)
    }else if(r&&action==='ko'){
      figure.rotation.z=r.angle
      figure.position.set(r.slide,h/2+r.lift+.15,0)
    }else if(r&&r.age<16){
      rig??=new T.PlaneGeometry(1,1,2,16)
      const {position,uv}=rig.attributes
      for(let i=0;i<position.count;i++){
        joint.set(dir*left+(uv.getX(i)-(dir<0?1:0))*w,y+uv.getY(i)*h,0)
        hinge(joint,r)
        position.setXYZ(i,joint.x,joint.y,joint.z)
      }
      position.needsUpdate=true
      rig.computeBoundingSphere()
      figure.geometry=rig
      figure.position.set(0,0,0)
      figure.scale.set(1,1,1)
      hinge(flash.position,r)
    }
    flash.visible=p.alive&&p.fire>3&&action===view
    flash.material.rotation=(p.ammo||0)*.73
    flash.material.opacity=t ? .95 : .43
    flash.scale.setScalar(({scatter:36,smg:23,rifle:30,pistol:19}[p.weapon]||24)*(.68+.32*kick))
    const skating=p.character==='luis-j-gomez'
    const wet=t&&d<435&&p.alive&&motion.speed>20&&steps
    if(wet)water??=footwork(T,root,plane)
    for(const [i,shade] of contacts.entries()){
      const contact=steps?.[i]
      const foot=contact?.x??dir*(left+w*feet[i]),z=contact?.z||0
      const cs=Math.cos(root.rotation.y),sn=Math.sin(root.rotation.y)
      const weight=Math.max(0,1-(contact?.lift||0)/7)
      shade.position.set(foot*cs+z*sn,.44,z*cs-foot*sn)
      shade.visible=p.alive&&weight>0&&(!!contact||feet[i]!=null)
      shade.rotation.z=root.rotation.y
      shade.scale.set(24*weight,13*weight,1)
      if(!water)continue
      const trail=water[i]
      trail.visible=!!wet&&(!skating||contact.planted)
      if(!trail.visible)continue
      // Horizontal basis of the camera-facing figure in street coordinates.
      const rightX=dz/(d||1),rightZ=-dx/(d||1)
      const uniforms=trail.material.uniforms
      uniforms.skate.value=skating
      if(skating){
        const length=Math.min(54,motion.speed*.14)
        const angle=-Math.atan2(p.vx*dx+p.vy*dz,p.vx*dz-p.vy*dx)
        trail.rotation.z=angle
        trail.scale.set(length,6,1)
        trail.position.set(foot-length*.5*Math.cos(angle),.97,z+length*.5*Math.sin(angle))
        uniforms.opacity.value=.63*movement
      }else{
        const mark=trail.userData,step=contact.step
        if(mark.step!==step&&contact.planted){
          mark.step=step;mark.time=t
          mark.x=p.x+foot*rightX-z*rightZ;mark.z=p.y+foot*rightZ+z*rightX
        }
        if(mark.time==null){trail.visible=false;continue}
        const age=Math.min(1,Math.max(0,(t-mark.time)/.26))
        const mx=mark.x-p.x,mz=mark.z-p.y
        trail.position.set(mx*rightX+mz*rightZ,.95,mz*rightX-mx*rightZ)
        trail.scale.setScalar(10+age*28)
        uniforms.opacity.value=.31*(1-age)*movement
        trail.visible=age<1
      }
    }
    return true
  }
  return {update,flash,root,get steps(){return steps},get slide(){return slide},get fade(){return fade},dispose(){
    if(water)for(const trail of water)trail.material.dispose()
    for(const page of pages.values())page.map.dispose()
    pages.clear()
    fan?.dispose();rig?.dispose();skin?.dispose()
    carry?.clear()
    material.dispose();flash.material.dispose()
    root.removeFromParent()
  }}
}
