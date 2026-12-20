import {getPaint} from '../../paint.js'
import {createCels} from './cels.js'
export {warmCels} from './cels.js'
import * as T from '../../combat2/vendor/three.module.min.js'
import {createFighter} from '../../combat2/rig.js'
import {createArena} from './arena3d.js'
import {standsImage} from './venue.js'
import {sampleWrestler} from './choreography.js'
import {broadcast,entrance,celebration,warmChampion} from './broadcast.js'
export {createRingAudio} from './sound.js'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const {sin,cos,PI,abs,min,max}=Math
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
const point=new T.Vector3()
function screen(camera,v){
  point.copy(v).project(camera)
  return {x:640*(1+point.x),y:360*(1-point.y)}
}
function cameraTrack(camera){
  const target=new T.Vector3(),forward=new T.Vector3(),off=new T.Vector3()
  const right=new T.Vector3(),up=new T.Vector3(),delta=new T.Vector3()
  let last,clock=0,range=10,az=0,elevation=.29
  return (s,cast,t,intro,impact)=>{
    const quiet=reduced.matches,multi=cast.length>2,opening=intro/156
    let left=10,rightmost=-10,front=-10,back=10,high=0
    const samples=[]
    for(const a of cast){
      for(const v of a.bounds){
        left=min(left,v.x);rightmost=max(rightmost,v.x)
        front=max(front,v.z);back=min(back,v.z);high=max(high,v.y)
        samples.push(v)
      }
    }
    // Aim for the centre of all live action, never the last person to attack.
    // Also frame the mat under airborne players and the tips of raised boots.
    const pin=s.players.some(p=>p.action==='pin')
    const lifter=s.players.find(p=>p.action==='toss')
    const lift=lifter?sin(PI*clamp(lifter.elapsed/.72)):0
    const dt=last===s?clamp(t-clock,0,.2):1
    const mix=dt===1?1:1-Math.exp(-dt*10)
    last=s;clock=t
    const span=rightmost-left,deep=front-back
    const crossing=smooth((2.4-span)/1.8)*smooth((deep-1.1)/1.2)
    const pull=quiet||multi?0:lift
    const base=multi?.445:.19
    const pitch=base+crossing*.34+(pin?.35:0)-.128*pull+(quiet?0:opening*.17)
    const sweep=(lifter?.midnight?.49:.53)*pull*(lifter?.face||1)
    const yaw=quiet?0:s.replay?.34+.12*sin(t*.91)-sweep:multi?.036*sin(t*.32):
      .19*sin(t*.58+.36)-sweep+.28*opening+(pin?.24:0)
    az+=(yaw-az)*mix;elevation+=(pitch-elevation)*mix
    target.lerp(off.set((left+rightmost)/2,max(.92,high*.51)+.11,(front+back)/2),mix)
    forward.set(sin(az)*cos(elevation),sin(elevation),cos(az)*cos(elevation))
    right.set(cos(az),0,-sin(az))
    up.crossVectors(forward,right)
    let fit=0
    const tan=Math.tan(camera.fov*PI/360)
    for(const v of samples){
      delta.copy(v).sub(target)
      const y=delta.dot(up),x=abs(delta.dot(right)),z=delta.dot(forward)
      fit=max(fit,z+(x+.47)/(tan*1.56),z+(abs(y)+.315)/(tan*(y>0?.705:.77)))
    }
    const wanted=max(multi?9.55:pin?6.3:7.04,fit+.23)+(quiet?0:opening*2.65)
    range=max(fit,range+(wanted-range)*mix)
    camera.position.copy(target).addScaledVector(forward,range)
    if(!quiet){
      camera.position.y+=impact*.075*sin(t*124)
      camera.position.x+=impact*.064*cos(t*103)
    }
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
}
function makeStudio(){
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'})
  if(!gl)return
  const software=/SwiftShader|llvmpipe/i.test(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER))
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,16/9,.12,90)
  const track=cameraTrack(camera)
  scene.background=new T.Color(0x09091c)
  scene.fog=new T.FogExp2(0x18132d,.033)
  const arena=createArena(T,scene,standsImage())
  scene.add(new T.HemisphereLight(0xffedd9,0x968aff,1.37))
  const spot=(tint,power,x,y,z)=>{
    const l=new T.DirectionalLight(tint,power)
    l.position.set(x,y,z);scene.add(l);return l
  }
  const key=spot(0xffebd2,2.18,-4,8,5)
  spot(0x50bcff,2.45,-6,3,-5)
  const rim=spot(0xff8548,2.2,5,3,-5)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:24})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024,1024)
  key.shadow.bias=-.0005
  key.shadow.normalBias=.023
  renderer.shadowMap.type=T.PCFShadowMap
  const plane=new T.PlaneGeometry(1,1)
  const catcher=new T.Mesh(plane,new T.ShadowMaterial({opacity:.29,color:0x160f39,depthWrite:false}))
  catcher.scale.set(10,10,1);catcher.rotation.x=-PI/2;catcher.position.y=.018
  catcher.receiveShadow=true;scene.add(catcher)
  const contact=new T.ShaderMaterial({depthWrite:false,transparent:true,
    vertexShader:'varying vec2 v;void main(){v=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.026,.012,.091,.6*pow(max(0.,1.-dot(v,v)),2.));}'})
  const cast=[]
  function body(id,face){
    const unit=new T.Group()
    const cels=createCels(T,scene,id)
    const rig=cels?null:createFighter(id,face,{natural:true,wrestling:true})
    if(rig){
      rig.root.traverse(node=>{if(node.isMesh)node.castShadow=true})
      unit.add(rig.root);scene.add(unit)
    }
    const nodes=rig&&[rig.head,rig.pelvis,...rig.shoes,rig.hand,rig.triggerHand]
    const shadows=Array.from({length:3},()=>{
      const m=new T.Mesh(plane,contact);m.rotation.x=-PI/2;scene.add(m);return m
    })
    const bounds=Array.from({length:6},()=>new T.Vector3())
    return {id,unit,rig,cels,shadows,bounds,hideShadows(){for(const m of shadows)m.visible=false},update(s,p,t,intro){
      if(cels)return cels.measure(s,p,t,intro,reduced.matches,bounds)
      sampleWrestler(s,p,rig,unit,t,intro)
      unit.updateMatrixWorld(true)
      nodes.forEach((node,i)=>bounds[i].setFromMatrixPosition(node.matrixWorld))
      const lying=abs(unit.rotation.z)>1
      shadows.forEach((m,i)=>{
        const v=bounds[i+1]
        m.visible=v.y<(i?.42:1.7)
        m.position.set(v.x,.023,v.z)
        if(i)m.scale.set(.82,.54,1)
        else m.scale.set(lying?3.6:2.05,lying?1.63:1.1,1)
      })
    },dispose(){
      for(const m of shadows)m.removeFromParent()
      cels?.dispose()
      unit.removeFromParent();rig?.dispose()
    }}
  }
  let prev=0,scale=software?.5:matchMedia('(pointer:coarse)').matches?.8:1
  let slow=0
  return {paint(g,s){
    const c=g.ctx,intro=g.intro||0,result=s.replay?0:g.resultTime||0,t=s.t-intro/60+result
    const winner=s.finished&&!reduced.matches&&result>.32?s.players[s.winner]:null
    const stamp=performance.now(),ms=stamp-prev
    prev=stamp
    if(!g.capture&&!g.preview&&!software&&ms<240&&ms>4){
      slow=clamp(slow+(ms>32?1:-.4),0,16)
      if(slow>=16&&scale>.58){scale=max(.58,scale-.12);slow=0}
    }
    const quality=g.capture||g.preview?1:scale
    const width=Math.round(c.canvas.width*quality/16)*16
    if(canvas.width!==width)renderer.setSize(width,width*9/16,false)
    if(gl.isContextLost())return false
    renderer.shadowMap.enabled=catcher.visible=quality>.72
    if(!g.preview)warmChampion(s.players)
    while(cast.length>s.players.length)cast.pop().dispose()
    for(const p of s.players){
      const i=p.index
      if(cast[i]?.id!==p.character||(!cast[i].cels&&getPaint(p.character))){
        cast[i]?.dispose()
        cast[i]=body(p.character,g.portrait(p.character))
      }
      const actor=cast[i]
      actor.unit.visible=!winner&&!(intro>39&&!reduced.matches)
      actor.update(s,p,t,intro)
      if(!actor.unit.visible)actor.hideShadows()
    }
    const impact=s.effects.reduce((m,e)=>max(m,e.style==='hit'?(e.word?1:.33)*clamp(1-e.life/.26):0),0)
    if(winner){
      camera.position.set(.46*sin(result*1.71),1.33,4.7+.39*result)
      camera.lookAt(0,1.75,0)
      camera.updateMatrixWorld()
    }else track(s,cast,t,intro,impact)
    const energy=reduced.matches?0:winner?.85:max(impact,...s.players.map(p=>p.action==='toss'?.65*sin(PI*p.elapsed/.72):p.action==='pin'?.37:0))
    rim.intensity=2.2+energy*2.3
    arena.update(reduced.matches?0:t+3,energy,s,g)
    for(const p of s.players){
      const actor=cast[p.index]
      actor.cels?.show(actor.unit.visible,camera,actor.shadows)
    }
    renderer.render(scene,camera)
    c.drawImage(canvas,0,0,1280,720)
    const points=cast.map(a=>{
      const [head,hip]=a.bounds
      const foot=screen(camera,point.set(hip.x,0,hip.z))
      foot.y=max(foot.y,...a.bounds.slice(2,4).map(v=>screen(camera,v).y+24))
      foot.headY=screen(camera,point.copy(head).setY(head.y+(a.cels?.29:.253))).y
      return foot
    })
    if(winner){celebration(g,winner,result-.32);return true}
    finish(c,camera,s,impact)
    if(intro>39&&!reduced.matches)entrance(g,s,intro)
    if(!intro&&!g.preview&&!s.replay)broadcast(g,s,points)
    return true
  },dispose(){
    for(const a of cast)a.dispose()
    arena.dispose();contact.dispose();plane.dispose();catcher.material.dispose()
    key.shadow.dispose();renderer.dispose();renderer.forceContextLoss()
  }}
}
function finish(c,camera,s,impact){
  c.save()
  const vignette=c.createRadialGradient(640,339,205,640,339,733)
  vignette.addColorStop(0,'#09062d00');vignette.addColorStop(1,'#03042577')
  c.fillStyle=vignette;c.fillRect(0,0,1280,720)
  if(!reduced.matches){
    c.globalCompositeOperation='lighter'
    if(impact>.65){
      c.fillStyle='rgba(255,218,165,'+(.2*(impact-.65))+')';c.fillRect(0,0,1280,720)
    }
    for(const e of s.effects){
      if(!['hit','count','rebound','save'].includes(e.style))continue
      const big=e.style==='hit'&&!!e.word
      const u=e.life/(big?.53:.26)
      if(u>=1)continue
      const floor=big||e.style==='count'
      const {x,y}=screen(camera,point.set(e.x*.0096,floor?.14:1.87,e.z*.014))
      c.globalAlpha=(1-u)**2
      if(floor){
        c.strokeStyle='#ffbb6c';c.lineWidth=4*(1-u)+1;c.beginPath()
        c.ellipse(x,y,36+300*u,12+69*u,0,0,2*PI);c.stroke()
      }
      if(e.style==='count')continue
      for(let i=0;i<(big?43:14);i++){
        const a=i*2.4,step=(big?276:109)*(.42+.58*sin(i*79)**2)
        const px=x+cos(a)*step*(.065+u),py=y+(floor?-abs(sin(a)):sin(a))*step*u+u*u*(floor?161:46)
        c.strokeStyle=i%3?'#ffad47':'#fffbd9';c.lineWidth=1+i%3
        c.beginPath();c.moveTo(px,py);c.lineTo(px-12*cos(a),py-(py-y)*.11);c.stroke()
      }
    }
  }
  c.restore()
}
let studio,failed=false
export function releaseRing(){studio?.dispose();studio=null}
export function drawShow(g,s){
  if(failed||!s.players.every(p=>g.portrait?.(p.character)))return false
  try{
    studio??=makeStudio()
    if(studio)return studio.paint(g,s)
  }catch(error){console.warn('Switching to the canvas ring',error);releaseRing()}
  failed=true
  return false
}
