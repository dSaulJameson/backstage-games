import * as T from '../../combat2/vendor/three.module.min.js'
import {createFighter} from '../../combat2/rig.js'
import {distance,clear} from './map.js'
import {fieldWeapon,flare} from './arsenal.js'
import {guns} from './simulation.js'
import {halo} from './district.js'
import {ordnance} from './ordnance.js'
import {streetArt} from './painted.js'
import {lowReady} from './stride.js'

const tone={smg:0xffb332,rifle:0xca82ff,pistol:0xd3edff,scatter:0xff4572,shield:0x28f6ff,med:0x36ff97}
export function cast(scene){
  const haloMap=halo(),cube=new T.BoxGeometry(),pieces=new Map(),roster=new Map(),kits=new Map()
  const grenades=ordnance(scene,haloMap)
  function mat(color,shine=false){
    const key=color+'-'+shine
    if(!pieces.has(key))pieces.set(key,shine?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,metalness:.28,roughness:.46}))
    return pieces.get(key)
  }
  function part(root,x,y,z,w,h,d,color,bright=false){
    const box=new T.Mesh(cube,mat(color,bright))
    box.position.set(x,y,z);box.scale.set(w,h,d);root.add(box)
    return box
  }
  function weapon(kind){
    if(!kits.has(kind)){
      const obj=new T.Group()
      if(kind==='med'){
        part(obj,0,0,0,.61,.44,.25,0xc2d2de)
        part(obj,0,0,0,.57,.33,.26,0xa11b34)
        part(obj,0,0,0,.28,.078,.27,0xffffff,true)
        part(obj,0,0,0,.08,.27,.28,0xffffff,true)
      }else if(kind==='shield'){
        obj.add(new T.Mesh(new T.OctahedronGeometry(.31),mat(tone[kind])))
        part(obj,0,0,0,.47,.12,.45,0x00edff,true)
      }else obj.add(fieldWeapon(T,kind))
      kits.set(kind,obj)
    }
    return kits.get(kind).clone()
  }
  function sprite(color,size,y){
    const obj=new T.Sprite(new T.SpriteMaterial({color,map:haloMap,depthWrite:false,blending:T.AdditiveBlending}))
    obj.scale.setScalar(size);obj.position.y=y
    return obj
  }
  const ring=new T.TorusGeometry(1,.048,6,36)
  // A wide soft penumbra and a much denser contact under each sole.
  const shadows=new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 v;
      void main(){ gl_FragColor=vec4(.002,.003,.012,.89*(1.-smoothstep(.05,1.,dot(v,v)))); }`
  })
  const plane=new T.PlaneGeometry()
  const barrelLight=flare(T,new T.Group())
  const loot=new Map(),shots=[],pulses=[],muzzles=new WeakMap()
  function body(){
    const unit=new T.Group()
    const floor=new T.Mesh(plane,shadows)
    floor.rotation.x=-Math.PI/2;floor.scale.set(90,48,1);floor.position.set(9,.8,2)
    const contacts=Array.from({length:2},()=>{
      const shade=floor.clone();shade.scale.set(36,16,1);unit.add(shade);return shade
    })
    const flash=sprite(0xffb643,1.75,0)
    const pad=new T.Mesh(ring,mat(0x43ffef,true))
    pad.rotation.x=Math.PI/2;pad.scale.setScalar(24);pad.position.y=1
    const handle=new T.Group()
    unit.add(floor,pad)
    scene.add(unit)
    return {unit,handle,flash,pad,contacts,floor,art:streetArt(T,unit,plane,barrelLight,weapon)}
  }
  function remove({unit,rig,handle,flash,art}){
    scene.remove(unit);handle.removeFromParent();rig?.dispose();flash.material.dispose();art.dispose()
  }
  let run,curbs
  function update(s,focus,t,cam,portrait,fetchArt=true){
    if(run!==s){
      run=s
      curbs=s.map.blocks.filter(b=>b.kind==='club'||b.kind==='shop')
      for(const actor of roster.values())remove(actor)
      roster.clear()
    }
    for(const p of s.players){
      const d=distance(p,focus)
      const shown=p!==focus&&d<1300&&(p.alive||s.tick-p.out<48)
      let actor=roster.get(p.index)
      if(!actor&&shown&&clear(s.map,p,focus,0,77)){
        actor=body();roster.set(p.index,actor)
      }
      if(!actor)continue
      const {unit,handle,flash,pad,contacts,floor}=actor
      unit.visible=shown
      if(!shown)continue
      const delta=(focus.x-p.x)*(-Math.sin(p.aim))+(focus.y-p.y)*Math.cos(p.aim)
      // Ease into stops and changes of direction in simulation time.
      // These filtered velocities affect the pose only, never hit detection.
      const dt=Math.min(12,Math.max(0,s.tick-(actor.at??s.tick-12)))
      const catchUp=1-Math.exp(-dt*.37)
      actor.at=s.tick
      actor.dx=(actor.dx??p.vx)*(1-catchUp)+p.vx*catchUp
      actor.dy=(actor.dy??p.vy)*(1-catchUp)+p.vy*catchUp
      const speed=Math.hypot(actor.dx,actor.dy),moving=speed>3
      const progress=p.alive?p.hurt?1-p.hurt/10:0:Math.min(1,(s.tick-p.out)/28)
      const onCurb=curbs.some(b=>p.x>=b.x-23&&p.x<=b.x+b.w+23&&p.y>=b.y-22&&p.y<=b.y+b.h+22)
      unit.position.set(p.x,onCurb?3.37:0,p.y);unit.rotation.y=-p.aim
      pad.visible=p.team===focus.team
      handle.visible=p.alive
      const painted=actor.art.update(p,focus.x-p.x,focus.y-p.y,d,delta,t,progress,speed,contacts,fetchArt,s.tick)
      if(actor.rig)actor.rig.root.visible=!painted
      if(painted){
        const yaw=actor.art.root.rotation.y,shift=actor.art.slide
        floor.position.set(Math.cos(yaw)*shift,.8,-Math.sin(yaw)*shift)
        floor.rotation.z=yaw
        floor.scale.set((p.alive?82:110)*actor.art.fade,32*actor.art.fade,1)
        continue
      }
      floor.position.set(9,.8,2)
      floor.rotation.z=0
      floor.scale.set(90,48,1)
      // Keep the original articulated actor available for the sample
      // edition and for comics without a page, without building two bodies.
      if(!actor.rig){
        const image=portrait?.(p.character)
        if(!image){unit.visible=false;continue}
        const rig=actor.rig=createFighter(p.character,image,{field:true})
        rig.root.scale.multiplyScalar(34)
        rig.mount.add(handle)
        unit.add(rig.root)
      }
      const {rig}=actor
      if(actor.kind!==p.weapon){
        actor.kind=p.weapon
        const gun=weapon(p.weapon),{muzzle,support}=gun.children[0].userData
        actor.support=support
        handle.clear();handle.add(gun,flash)
        flash.position.set(muzzle,.099,0)
      }
      rig.update({dir:1,id:p.character,x:p.walk/34,y:0,vx:actor.dx*Math.cos(p.aim)+actor.dy*Math.sin(p.aim),
        sidestep:-actor.dx*Math.sin(p.aim)+actor.dy*Math.cos(p.aim),dash:p.dash,
        proximity:Math.max(0,Math.min(1,(95-d)/45)),pitch:(p.pitch||0)-.48*lowReady(p,s.tick),fire:p.fire,throwCd:p.throwCd,
        support:actor.support,loading:p.load/guns[p.weapon].load,
        stridePhase:p.walk*(p.character==='luis-j-gomez'?.031:.068),action:!p.alive?'ko':p.hurt?'hit':moving?'walk':'idle',
        progress,armed:p.alive,viewSide:delta,viewForward:(focus.x-p.x)*Math.cos(p.aim)+(focus.y-p.y)*Math.sin(p.aim)},t)
      for(let i=0;i<contacts.length;i++){
        const foot=rig.shoes[i].position
        contacts[i].position.set((foot.x+.068)*rig.root.scale.x,.87,foot.z*rig.root.scale.z)
        contacts[i].rotation.z=0
        const lift=Math.max(0,foot.y-(p.character==='luis-j-gomez'?.295:.155))
        contacts[i].scale.set(36-27*lift,16-17*lift,1)
        contacts[i].visible=p.alive
      }
      flash.visible=p.fire>3
    }
    for(const [l,o] of loot)if(!s.loot.includes(l)||distance(l,focus)>850){
      scene.remove(o);o.glow.material.dispose();loot.delete(l)
    }
    for(const l of s.loot){
      if(distance(l,focus)>780)continue
      let o=loot.get(l)
      if(!o){
        o=new T.Group()
        o.glow=sprite(tone[l.type],62,21)
        o.item=weapon(l.type)
        o.item.scale.setScalar(26)
        const pad=new T.Mesh(ring,mat(tone[l.type],true))
        pad.rotation.x=Math.PI/2;pad.scale.setScalar(15);pad.position.y=1
        o.add(o.item,pad,o.glow);o.position.set(l.x,0,l.y);loot.set(l,o);scene.add(o)
      }
      // Keep the pickup location visible immediately. Lift the prize clear
      // of the falling silhouette, then settle it as the comic fades out.
      const age=l.dropped==null?Infinity:s.tick-l.dropped
      const rise=t?Math.min(1,Math.max(0,(age-16)/9)):1
      const hover=Math.min(1,Math.max(0,(51-age)/16))
      o.item.scale.setScalar(26*rise)
      o.item.rotation.y=l.x+t*1.32
      o.item.position.y=21+2.6*Math.sin(t*3+l.x)+hover*22*rise
      o.glow.position.y=o.item.position.y
      o.glow.material.opacity=rise*(1-.52*hover)
    }
    for(let i=0;i<Math.max(shots.length,s.bullets.length);i++){
      const b=s.bullets[i],beam=shots[i]??(shots[i]=part(scene,0,0,0,33,1,1,0xffef94,true))
      beam.visible=!!b
      if(!b)continue
      // Blend the first tracer from the visible barrel into the authoritative
      // trajectory. Keep a fixed origin even if its owner turns after firing.
      const owner=roster.get(b.owner)
      if(b.age<=3&&owner?.unit.visible&&owner.handle.visible){
        if(!muzzles.has(b)){
          const flash=owner.art.root.visible?owner.art.flash:owner.flash
          muzzles.set(b,flash.getWorldPosition(new T.Vector3()))
        }
        const origin=muzzles.get(b)
        const dx=b.x-origin.x,dz=b.y-origin.z,dy=b.height-origin.y
        const length=Math.max(.001,Math.hypot(dx,dy,dz))
        beam.scale.x=Math.min(33,length)
        const back=.5*beam.scale.x/length
        beam.position.set(b.x-back*dx,b.height-back*dy,b.y-back*dz)
        beam.rotation.set(0,-Math.atan2(dz,dx),Math.atan2(dy,Math.hypot(dx,dz)),'YXZ')
      }else{
        beam.scale.x=33
        beam.position.set(b.x-b.dx*12,b.height-b.slope*12,b.y-b.dy*12)
        beam.rotation.set(0,-Math.atan2(b.dy,b.dx),Math.atan(b.slope),'YXZ')
      }
    }
    let n=0
    for(const e of s.fx){
      if(e.type!=='pulse'&&e.type!=='wall'&&e.type!=='down')continue
      if(e.type==='down'&&roster.get(e.index)?.art.root.visible)continue
      let o=pulses[n++]
      if(!o){
        o=new T.Mesh(ring,new T.MeshBasicMaterial({color:0x20eaff,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
        scene.add(o);pulses.push(o)
      }
      const f=e.age/e.life,isPulse=e.type==='pulse'
      o.visible=true;o.material.opacity=1-f
      o.material.color.set(isPulse?0x20eeff:e.type==='wall'?0xffc46d:0xff2b57)
      o.position.set(e.x,isPulse?17:e.height??50,e.y)
      if(isPulse)o.rotation.set(Math.PI/2,0,0)
      else o.quaternion.copy(cam.quaternion)
      o.scale.setScalar(1+(isPulse?218:e.type==='wall'?7:56)*(1-(1-f)**3))
    }
    for(;n<pulses.length;n++)pulses[n].visible=false
    grenades.update(s,focus,cam)
  }
  return {update,roster,dispose:()=>{
    grenades.dispose()
    for(const actor of roster.values())remove(actor)
    roster.clear();plane.dispose();shadows.dispose();ring.dispose();cube.dispose()
    for(const o of kits.values())o.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
    for(const m of pieces.values())m.dispose()
    barrelLight.material.map.dispose();barrelLight.material.dispose()
    haloMap.dispose()
  }}
}
