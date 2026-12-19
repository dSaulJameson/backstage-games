// Share duel rigs with the server's two-to-four-seat match. Keep its pixel
// coordinates, camera shake, stage, power effects and HUD in the 2D compositor.
import * as T from './vendor/three.module.min.js'
import { createFighter } from './rig.js'

const unit=74
export function makeCast(players){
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
    for(const p of players){
      const rig=createFighter(p.fighter)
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
