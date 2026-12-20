// Share duel rigs with the server's two-to-four-seat match. Keep its pixel
// coordinates, camera shake, stage, power effects and HUD in the 2D compositor.
import * as T from './vendor/three.module.min.js'
import {combatant,drawCast,readyPaint} from './painted.js'
import {paintFighter} from '../arena.js'
import {matchScale} from '../powers.js'

const unit=74
function fallback(ctx,p,f,time){
  const scale=matchScale(f.id)
  ctx.save()
  ctx.translate(p.x,p.y);ctx.scale(scale,scale);ctx.translate(-p.x,-p.y)
  paintFighter(ctx,p,f,time)
  ctx.restore()
}
export function makeCast(players){
  // Illustrated lineups can draw directly, including on phones without
  // WebGL or browsers using software rasterization.
  let active,disposed=false
  Promise.all(players.map(p=>readyPaint(p.fighter))).then(async results=>{
    if(disposed)return
    if(results.some(Boolean))active={draw:(ctx,order,time)=>drawCast(ctx,order,time,unit,fallback)}
    if(results.every(Boolean))return
    const cast=await makeMixedCast(players)
    if(disposed)cast?.dispose()
    else if(cast)active=cast
  }).catch(error=>console.warn('Returning to canvas fighters',error))
  return {
    draw:(...args)=>active?.draw(...args)||false,
    dispose(){disposed=true;active?.dispose?.()}
  }
}
async function makeMixedCast(players){
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,failIfMajorPerformanceCaveat:true})
  if(!gl)return null
  // Some platforms accept failIfMajorPerformanceCaveat even with software
  // rasterization. A full-frame readback there can stall touch input.
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  if(debug && /SwiftShader|llvmpipe|software rasterizer|Microsoft Basic Render/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))){
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.setSize(1280,720,false)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(0,1280,720,0,.1,1600)
  camera.position.z=1000
  scene.add(new T.HemisphereLight(0xfff3e0,0x7760af,1.65))
  for(const [color,power,x,y,z] of [[0xffebd6,2.2,3,6,5],[0x38baff,2.8,-5,3,-4],[0xff693b,2.6,5,3,-4]]){
    const light=new T.DirectionalLight(color,power)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const rigs=new Map()
  let ready=false,failed=false
  function dispose(){
    failed=true
    for(const rig of rigs.values())rig.dispose()
    rigs.clear()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  try{
    const cast=await Promise.all(players.map(p=>combatant(p.fighter)))
    for(const [i,p] of players.entries()){
      const rig=cast[i]
      rig.root.scale.multiplyScalar(unit)
      scene.add(rig.root)
      rigs.set(p.id,rig)
    }
    Promise.all([...rigs.values()].map(r=>r.ready)).then(results=>{
      ready=results.every(Boolean)
    }).catch(()=>{failed=true})
  }catch(error){dispose();throw error}
  function draw(ctx,order,time,floor){
    if(!ready||failed||gl.isContextLost())return false
    try{
      for(const [layer,{p,f}] of order.entries()){
        const rig=rigs.get(p.id)
        const transformed=p.action==='hit'&&['jace-avery','michael-ridley'].includes(p.stunnedBy)
        rig.root.visible=!transformed
        rig.root.position.set(p.x,720-p.y,layer*190)
        rig.update({...p,id:f.id,kind:f.kind,x:p.x/unit,y:(floor-p.y)/unit,
          action:p.action==='attack'?'punch':p.action==='run'?'walk':p.action,impact:10,duration:40},time)
      }
      renderer.render(scene,camera)
      ctx.drawImage(canvas,0,0)
      return true
    }catch(error){
      failed=true
      console.warn('Returning to canvas fighters',error)
      return false
    }
  }
  return {draw,dispose}
}
