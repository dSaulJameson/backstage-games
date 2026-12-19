import * as T from './vendor/three.module.min.js'
import {createFighter} from './rig.js'

// One transparent canvas and a shared light rig for both halves. Only load
// the two chosen fighters. The illustrated bill remains until both are ready.
export function makeBill(canvas,fail){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,20)
  renderer.autoClear=false
  scene.add(new T.HemisphereLight(0xffeee3,0x7a71c1,1.45))
  function spot(color,power,x,y,z){
    const light=new T.DirectionalLight(color,power)
    light.position.set(x,y,z)
    scene.add(light)
    return light
  }
  const key=spot(0xffdfbc,2.05,3,5,6)
  const rim=spot(0x33adff,4,-4,3,-3)
  let players=[],version=0,tick,last=-Infinity
  function clear(){
    version++
    cancelAnimationFrame(tick)
    canvas.parentElement.classList.remove('live')
    for(const f of players)if(f){
      scene.remove(f.root)
      f.ready.then(()=>f.dispose())
    }
    players=[]
  }
  canvas.addEventListener('webglcontextlost',()=>{clear();fail()})
  function draw(now){
    if(!players.length)return
    tick=requestAnimationFrame(draw)
    if(document.hidden||now-last<1000/30-1||document.querySelector('dialog[open]'))return
    last=now
    const dpr=Math.min(1.6,devicePixelRatio,1440/canvas.clientWidth)
    const w=2*Math.round(canvas.clientWidth*dpr/2),h=Math.round(canvas.clientHeight*dpr)
    if(!w||!h)return
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
    renderer.clear()
    players.forEach((f,i)=>{
      if(!f)return
      const dir=i?-1:1,t=now*.001+i*1.7
      f.update({action:'idle',dir,y:0},t)
      const base=f.root.scale.y
      const aspect=w/(2*h), tall=aspect<.83
      const span=Math.max(1.81,1.32/aspect)*base
      const x=dir*base*(.19-.035*Math.sin(2*t))
      const y=base*2.78-span*(tall?.36:.5)
      camera.position.set(x,y,6)
      camera.left=-span*.5*aspect;camera.right=-camera.left
      camera.top=span*.5;camera.bottom=-camera.top
      camera.updateProjectionMatrix()
      key.position.x=dir*3
      rim.position.x=-dir*4
      rim.color.setHex(i?0xff4332:0x29baff)
      rim.intensity=4.2+1.1*Math.sin(t*1.8)
      f.root.rotation.y=-dir*(.13+.047*Math.sin(t*1.62))
      f.root.visible=true
      renderer.setViewport(w/2*i,0,w/2,h)
      renderer.render(scene,camera)
      f.root.visible=false
    })
    if(!canvas.parentElement.classList.contains('live')){
      canvas.dataset.fighters=players.map(f=>f?.id||'').join('/')
      canvas.parentElement.classList.add('live')
    }
  }
  async function show(ids){
    if(players.length&&players.every((p,i)=>(p?.id??null)===ids[i]))return
    clear()
    const job=version
    players=ids.map(id=>{
      if(!id)return null
      const f=createFighter(id)
      f.id=id
      f.root.visible=false
      scene.add(f.root)
      return f
    })
    const ready=await Promise.all(players.map(f=>f?f.ready:true))
    if(version!==job)return
    if(!ready.every(Boolean)){clear();fail();return}
    last=-Infinity
    draw(performance.now())
  }
  return {show,clear}
}
