import * as T from '../../combat2/vendor/three.module.min.js'
import {createFighter} from '../../combat2/rig.js'
import {distance,clear} from './map.js'
import {halo} from './district.js'

const tone={smg:0xffb332,rifle:0xca82ff,pistol:0xd3edff,scatter:0xff4572,shield:0x28f6ff,med:0x36ff97}
export function cast(scene){
  const haloMap=halo(),cube=new T.BoxGeometry(),pieces=new Map(),roster=new Map(),kits=new Map()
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
      const obj=new T.Group(),ink=0x111827,grey=0x5f6679
      if(kind==='med'){
        part(obj,0,0,0,.61,.44,.25,0xc2d2de)
        part(obj,0,0,0,.57,.33,.26,0xa11b34)
        part(obj,0,0,0,.28,.078,.27,0xffffff,true)
        part(obj,0,0,0,.08,.27,.28,0xffffff,true)
      }else if(kind==='shield'){
        obj.add(new T.Mesh(new T.OctahedronGeometry(.31),mat(tone[kind])))
        part(obj,0,0,0,.47,.12,.45,0x00edff,true)
      }else{
        part(obj,.15,.133,0,.97,.19,.18,ink)
        part(obj,.26,.174,0,.61,.147,.195,grey)
        part(obj,.21,.175,0,.51,.039,.201,tone[kind],true)
        part(obj,.22,.025,0,.15,.34,.115,ink).rotation.z=.16
        part(obj,-.04,.035,0,.097,.22,.1,ink)
        part(obj,-.26,.10,0,.14,.27,.14,grey)
        part(obj,.58,.17,0,.33,.11,.12,ink)
        if(kind==='rifle'){
          part(obj,.78,.165,0,.48,.06,.08,grey)
          part(obj,.09,.293,0,.36,.106,.12,ink)
          part(obj,.28,.29,0,.02,.08,.083,tone[kind],true)
        }
      }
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
  const shadows=new T.MeshBasicMaterial({map:haloMap,transparent:true,depthWrite:false,color:0x010315})
  const plane=new T.PlaneGeometry()
  const loot=new Map(),shots=[],pulses=[]
  function body(p,image){
    const rig=createFighter(p.character,image),unit=new T.Group()
    const size=31
    rig.root.scale.set(size,Math.max(.92,rig.root.scale.y)*size,size)
    const floor=new T.Mesh(plane,shadows)
    floor.rotation.x=-Math.PI/2;floor.scale.set(113,71,1);floor.position.y=.68
    const flash=sprite(0xffb643,1.75,0)
    const pad=new T.Mesh(ring,mat(0x43ffef,true))
    pad.rotation.x=Math.PI/2;pad.scale.setScalar(24);pad.position.y=1
    const handle=new T.Group()
    rig.triggerHand.parent.add(handle)
    unit.add(rig.root,floor,pad)
    scene.add(unit)
    return {unit,rig,handle,flash,pad}
  }
  let run
  function update(s,focus,t,cam,portrait){
    if(run!==s){
      run=s
      for(const {rig,unit,flash} of roster.values()){scene.remove(unit);rig.dispose();flash.material.dispose()}
      roster.clear()
    }
    for(const p of s.players){
      const d=distance(p,focus)
      const shown=p!==focus&&d<1300&&(p.alive||s.tick-p.out<48)
      let actor=roster.get(p.index)
      if(!actor&&shown&&clear(s.map,p,focus,0,77)){
        const image=portrait?.(p.character)
        if(!image)continue
        actor=body(p,image);roster.set(p.index,actor)
      }
      if(!actor)continue
      const {unit,rig,handle,flash,pad}=actor
      unit.visible=shown
      if(!shown)continue
      const delta=(focus.x-p.x)*(-Math.sin(p.aim))+(focus.y-p.y)*Math.cos(p.aim)
      const moving=Math.hypot(p.vx,p.vy)>10
      const progress=p.alive?p.hurt?1-p.hurt/10:0:Math.min(1,(s.tick-p.out)/28)
      rig.update({dir:1,id:p.character,x:0,y:0,vx:p.vx*Math.cos(p.aim)+p.vy*Math.sin(p.aim),
        stridePhase:p.walk*.061,action:!p.alive?'ko':p.hurt?'hit':moving?'walk':'idle',
        progress,armed:p.alive,viewSide:delta,viewForward:(focus.x-p.x)*Math.cos(p.aim)+(focus.y-p.y)*Math.sin(p.aim)},t)
      unit.position.set(p.x,0,p.y);unit.rotation.y=-p.aim
      pad.visible=p.team===focus.team
      handle.visible=p.alive
      if(actor.kind!==p.weapon){
        actor.kind=p.weapon;handle.clear();handle.add(weapon(p.weapon),flash)
        flash.position.set(p.weapon==='rifle'?1.02:.76,.18,0)
      }
      handle.position.copy(rig.triggerHand.position);handle.rotation.z=(p.fire||0)*.022+(p.pitch||0)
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
      o.item.rotation.y=l.x+t*1.32;o.item.position.y=21+2.6*Math.sin(t*3+l.x)
    }
    for(let i=0;i<Math.max(shots.length,s.bullets.length);i++){
      const b=s.bullets[i],beam=shots[i]??(shots[i]=part(scene,0,0,0,33,1,1,0xffef94,true))
      beam.visible=!!b
      if(!b)continue
      beam.position.set(b.x-b.dx*12,b.height-b.slope*12,b.y-b.dy*12)
      beam.rotation.set(0,-Math.atan2(b.dy,b.dx),Math.atan(b.slope),'YXZ')
    }
    let n=0
    for(const e of s.fx){
      if(e.type!=='pulse'&&e.type!=='wall'&&e.type!=='down')continue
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
  }
  return {update,roster,dispose:()=>{
    for(const {rig} of roster.values())rig.dispose()
    for(const o of kits.values())o.traverse(m=>m.material?.dispose())
    for(const m of pieces.values())m.dispose()
    haloMap.dispose()
  }}
}
