import * as T from '../../combat2/vendor/three.module.min.js'
import {road,streets} from './district.js'
import {sky,grade} from './storm.js'
import {buildFacades} from './facades.js'
import {createArsenal} from './arsenal.js'
import {cast} from './cast.js'
import {clear,distance} from './map.js'
import {draw as overhead,hud} from './view.js'

const motion=matchMedia('(prefers-reduced-motion: reduce)')
const mobile=matchMedia('(pointer: coarse)')
const P=Math.PI,pt=new T.Vector3()
let game,unsupported=false
function release(scene){
  const materials=new Set(),textures=new Set(),geometry=new Set()
  scene.traverse(obj=>{
    if(obj.geometry)geometry.add(obj.geometry)
    if(obj.material)for(const m of [obj.material].flat())materials.add(m)
    if(obj.isInstancedMesh)obj.dispose()
  })
  for(const m of materials){
    if(m.map)textures.add(m.map)
    for(const u of Object.values(m.uniforms||{}))if(u.value?.isTexture&&!u.value.isRenderTargetTexture)textures.add(u.value)
    m.dispose()
  }
  for(const t of textures)t.dispose()
  for(const g of geometry)g.dispose()
}
function city(map,mirror){
  const scene=new T.Scene()
  scene.fog=new T.FogExp2(0x42557e,.00066)
  scene.background=new T.Color(0x17203d)
  scene.add(new T.HemisphereLight(0xb9d7ff,0xdd91db,1.53))
  for(const [color,strength,x,z] of [[0xffdbad,2.05,-5,4],[0x59baff,1.9,1,-3],[0xff547a,1.21,4,1]]){
    const light=new T.DirectionalLight(color,strength);light.position.set(x,4,z);scene.add(light)
  }
  const flash=new T.PointLight(0xff8d33,0,205,1.38);scene.add(flash)
  const {floor,uniforms}=road(scene,mirror,map)
  streets(scene,map)
  const tick=buildFacades(T,scene,map),weather=sky(scene),people=cast(scene)
  return {scene,map,floor,uniforms,tick,weather,people,flash}
}
function renderer(){
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'})
  if(!gl)return null
  const r=new T.WebGLRenderer({canvas,context:gl,alpha:false})
  const software=/SwiftShader|llvmpipe/i.test(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER))
  const small=mobile.matches||software
  const camera=new T.PerspectiveCamera(64,16/9,.14,7800)
  const reflected=new T.PerspectiveCamera(64,16/9,2,7800)
  const mirror=new T.WebGLRenderTarget(small?320:576,small?180:324)
  const display=grade(r),weapon=createArsenal(T,camera)
  let world,step=0,lastYaw=0,shownAt=0,mean=16,slow=0
  let quality=software?.5:small?.75:1
  return function render(g,s,focus,preview){
    const target=g.ctx.canvas,t=s.tick/60,reduced=motion.matches,view=g.eye
    if(world?.map!==s.map){
      if(world){
        world.scene.remove(camera)
        world.people.dispose()
        release(world.scene)
      }
      world=city(s.map,mirror)
      world.scene.add(camera);step=0
    }
    const now=performance.now(),dt=now-shownAt
    shownAt=now
    if(!preview&&!software&&dt<500&&dt>2){
      mean=mean*.94+dt*.06
      if(++slow>45){
        if(mean>31)quality=Math.max(.55,quality-.125)
        if(mean<18)quality=Math.min(1,quality+.125)
        slow=0
      }
    }
    const scale=preview||g.capture?1:quality
    const width=Math.round(target.width*scale),height=Math.round(target.height*scale)
    if(width!==canvas.width||height!==canvas.height)r.setSize(width,height,false)
    const {scene,floor,uniforms,tick,weather,people,flash}=world
    const yaw=view.yaw,pitch=view.pitch
    const stepHeight=reduced?0:Math.sin(focus.walk*.104)*1.02
    const kick=reduced?0:Math.max(0,focus.fire-2)*.0026
    camera.position.set(focus.x,77+stepHeight,focus.y)
    camera.rotation.set(pitch+kick,-P/2-yaw,reduced?0:Math.sin(focus.walk*.052)*.003,'YXZ')
    camera.fov=64+(reduced?0:focus.dash*.78)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const tt=reduced?0:t
    tick(tt,camera);weather(camera,s,tt,reduced)
    people.update(s,focus,tt,camera,g.portrait)
    flash.intensity=reduced?0:Math.max(0,focus.fire-3)*116
    flash.position.set(focus.x+23*Math.cos(yaw),59,focus.y+23*Math.sin(yaw))
    weapon(focus,t,reduced)
    if(!small||step%(software?5:2)===0||Math.abs(yaw-lastYaw)>.08||preview||g.capture){
      reflected.position.copy(camera.position);reflected.position.y*=-1
      reflected.rotation.set(-pitch-kick,-P/2-yaw,0,'YXZ')
      reflected.fov=camera.fov;reflected.updateProjectionMatrix();reflected.updateMatrixWorld()
      uniforms.vp.value.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
      floor.visible=camera.visible=false
      // Skip the second skinning pass on devices that render in software.
      const actors=software&&!g.capture?[...people.roster.values()].filter(a=>a.unit.visible):[]
      for(const actor of actors)actor.unit.visible=false
      r.setRenderTarget(mirror);r.render(scene,reflected)
      floor.visible=camera.visible=true
      for(const actor of actors)actor.unit.visible=true
      lastYaw=yaw
    }
    step++
    display(scene,camera,focus,distance(focus,s.zone)>s.zone.r,reduced)
    g.ctx.drawImage(canvas,0,0,1280,720)
    return camera
  }
}

function overlay(g,s,p,me,camera){
  const c=g.ctx
  const hit=s.fx.some(e=>e.type==='hit'&&e.index===me.index&&e.age<10)
  c.save()
  const labels=[]
  for(const q of s.players){
    if(q===p||!q.alive||distance(p,q)>975||!clear(s.map,p,q,0,77))continue
    pt.set(q.x,105,q.y).project(camera)
    if(Math.abs(pt.x)>1||Math.abs(pt.y)>1||pt.z>1||pt.z<0)continue
    const x=640*(pt.x+1)
    let y=360*(1-pt.y)
    while(labels.some(l=>Math.abs(l.x-x)<115&&Math.abs(l.y-y)<32))y-=33
    if(y<72||x<50||x>1230)continue
    labels.push({x,y})
    const friend=q.team===me.team,color=friend?'#48ffef':'#ff445b'
    c.fillStyle='#080c1edc';c.fillRect(x-56,y-26,112,26)
    c.textAlign='center';c.textBaseline='middle';c.font='15px Anton,sans-serif'
    c.fillStyle='white';c.fillText(q.name.toUpperCase(),x,y-14,102)
    c.fillStyle=color;c.fillRect(x-55,y-4,110*q.hp/q.maxHp,4)
    if(q.shield){c.fillStyle='#78dbff';c.fillRect(x-55,y,110*q.shield/50,2)}
    const dmg=s.fx.filter(e=>e.type==='hit'&&e.target===q.index&&e.index===me.index).reduce((v,e)=>v+e.damage,0)
    if(dmg){c.fillStyle='#ffdc45';c.font='26px Anton,sans-serif';c.fillText(dmg,x,y-46)}
  }
  // A directional arc points back to incoming fire even when the source is off screen.
  for(const e of s.fx)if(e.type==='hit'&&e.target===me.index){
    const source=s.players[e.index],a=Math.atan2(source.y-p.y,source.x-p.x)-g.eye.yaw-P/2
    c.strokeStyle='rgba(255,48,62,'+(1-e.age/e.life)+')';c.lineWidth=8
    c.beginPath();c.arc(640,360,111,a-.44,a+.44);c.stroke()
  }
  c.translate(640,360)
  c.rotate(hit?P/4:0)
  for(let k=0;k<4;k++){
    c.rotate(P/2)
    c.fillStyle='#070913af';c.fillRect(-2,5,4,11)
    c.fillStyle=hit?'#ffdb3c':'#ffffff';c.fillRect(-1,6,2,9)
  }
  c.fillRect(-1,-1,2,2);c.restore()
  hud(g,s,p,me)
}
export function draw(g,s){
  const preview=g.preview||g.me==null,me=s.players[g.me??0]
  const p=me.alive?me:s.players.find(q=>q.alive&&q.team===me.team)||
    (s.players[me.killer]?.alive?s.players[me.killer]:s.players.find(q=>q.alive))||me
  if(!game&&!unsupported){game=renderer();unsupported=!game}
  if(unsupported){
    g.eye=null
    if(!preview){const aim=document.getElementById('aimStick');if(aim)aim.hidden=true}
    return overhead(g,s)
  }
  if(!g.eye||g.eye.follow!==p||me!==p)g.eye={yaw:p.aim,pitch:p.pitch||0,follow:p}
  g.aimOrigin={x:640,y:360}
  const camera=game(g,s,p,preview)
  if(!preview)overlay(g,s,p,me,camera)
}
