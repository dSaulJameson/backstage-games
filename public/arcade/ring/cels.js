import {getPaint} from '../../paint.js'
import {frames} from './frames.js'
import {project} from './art.js'

const readyPack=name=>name&&['guard','moves','grip'].every(s=>pages.has(name+'-'+s))
function solo(p,q,clock,intro){
  const id=p.character,h=id==='joe-rogan'?1.48:id==='brad-williams'?2.08:2.93
  const a=intro?'ready':p.action,t=p.elapsed,d=p.face,x=side(p.x),z=depth(p.z)
  const actor=(action,u=0,at=x,y=0,dir=d,tilt=0,offset=0,scale=1)=>{
    const cel=getPaint(id,action,u,t)
    if(!cel)return
    const height=cel.scale*h*scale,width=height*cel.w/cel.h
    return [id,0,at+(0.5-cel.anchor)*width*dir,y,z+offset,dir,height,tilt,cel]
  }
  switch(a){
    case 'ready':return !intro&&(p.vx||p.vz)?actor('sprint',0,x,.052*Math.abs(Math.sin(t*13))):actor('guard')
    case 'strike':case 'miss':{
      const u=t/(a==='strike'?.395:.32)
      return actor('punch',u,x+d*.18*ease(u/.2)*(1-ease((u-.5)/.4)),0,d,0,.08)
    }
    case 'stun':return actor(t<.19?'hit':'guard')
    case 'ropes':case 'rush':return actor('sprint',0,x,.075*Math.abs(Math.sin(t*21)))
    case 'dive':case 'brace':return actor('jump',0,x,a==='dive'?Math.max(0,Math.sin(Math.PI*t/.64))*1.25:.37*(1-ease(t/.29)),d,-.23*d)
    case 'clutch':case 'grabbed':return actor('grab',0,x-.28*d,0,d,0,a==='clutch'?.045:0)
    case 'toss':return t<.15?actor('grab'):actor('win',0,x,0,d,.32*d*ease((t-.32)/.21))
    case 'thrown':{
      const u=t/.72,v=ease((u-.13)/.76)
      if(u<.184)return actor('grab',0,side(p.start)-d*.28,.44*ease(u/.18),d,0,.08)
      return actor('ko',1,side(lerp(p.start,p.end,v)),Math.max(0,Math.sin(Math.PI*u))*3.07,-d,d*.32*Math.sin(2*Math.PI*u),.08)
    }
    case 'recover':return actor(t<.19?'block':'guard')
    case 'down':case 'pinned':return actor('ko',!p.landed&&t<.17?0:1,x,0,p.proneFace??d)
    case 'stand':return actor(t<.12?'pin':'block')
    case 'pin':return actor('pin',0,side(q.x)+.2*(q.proneFace??-d),.19,-(q.proneFace??-d),0,.16)
    default:return actor('guard')
  }
}
function poseFor(s,p,t,intro,quiet){
  const q=s.players[p.other]
  if(!readyPack(cast[p.character]))return solo(p,q,t,intro)
  if(q&&cast[q.character]&&!readyPack(cast[q.character]))return solo(p,q,t,intro)
  return sample(p,q,t,intro,quiet)
}
function source([key,i,,,,,,,cel]){
  if(cel)return [cel.image,cel.x,cel.y,cel.w,cel.h]
  return [pages.get(key),...frames[key][i]]
}
export function canvasCels(g,s,p){
  const pose=poseFor(s,p,s.t,g.intro,false)
  if(pose===false)return true
  if(!pose)return false
  const [,,x,y,z,dir,size,tilt=0]=pose
  const [im,u,v,w,h]=source(pose),c=g.ctx
  const [px,py]=project(x/.0096,z/.014)
  const factor=91+z*3,scale=factor*Math.abs(size)/(size<0?w:h)
  c.save()
  c.translate(px,py-y*factor);c.rotate(-tilt);c.scale(dir,1)
  c.drawImage(im,u,v,w,h,-w*scale*.5,-h*scale,w*scale,h*scale)
  c.restore()
  return true
}
// Whole-body, hand registered cels. All times come from the same simulation as
// the referee and hit detection, including when seeking a replay backwards.
const cast={'zac-amico':'zac','luis-j-gomez':'luis'}
const pages=new Map(),pending=new Map()
export async function warmCels(lineup){
  if(!document.querySelector('meta[name="ring-cels"]'))return
  const names=new Set(lineup?lineup.map(f=>cast[f.id]).filter(Boolean):Object.values(cast))
  const needed=key=>key.includes('-')?names.has(key.split('-')[0]):names.size===2
  await Promise.all(Object.keys(frames).filter(needed).map(key=>{
    if(pages.has(key))return
    if(pending.has(key))return pending.get(key)
    const page=new Image()
    page.src=new URL(key+'.webp',import.meta.url)
    const ready=page.decode().then(()=>pages.set(key,page),()=>{}).finally(()=>pending.delete(key))
    pending.set(key,ready)
    return ready
  }))
}
const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u)
const lerp=(a,b,u)=>a+(b-a)*u
const cycle=(steps,t)=>steps[Math.floor(t*steps.length)%steps.length]
const side=x=>.0096*x
const depth=z=>.014*z
function feature(p,q){
  if(!q||!pages.has('suplex')||!pages.has('pin')||!pages.has('landing'))return
  const player=p.character==='zac-amico'?p:q
  const opponent=player===p?q:p
  if(player.character!=='zac-amico'||opponent.character!=='luis-j-gomez')return
  const {action,elapsed:t,face:d}=player
  const z=depth(player.z)
  if(action==='pin'){
    if(p!==player)return false
    const beat=(t%.72)/.72
    const f=t<.13?0:t<.29?1:beat>.67||beat<.12?3:2
    return ['pin',f,side(opponent.x)+d*.08,0,z,opponent.proneFace||-d,-3.39]
  }
  if(action==='clutch'){
    if(p!==player)return false
    return ['suplex',t<.32?0:1,side(player.x)+d*(.56-.08*ease(t/.5)),0,z,d,t<.32?2.74:2.35]
  }
  if(action==='toss'&&t>=.425){
    if(p!==player)return false
    const f=t<.549?0:t<.68?1:2
    const dx=lerp(.51,.955,ease((t-.425)/.285))
    return ['landing',f,side(player.x)-d*dx,0,z,d,[4.08,2.77,-5.24][f]]
  }
  if(action==='toss'){
    if(p!==player)return false
    const f=t<.08?1:t<.23?2:3
    return ['suplex',f,side(player.x)+d*lerp(.48,.07,ease(t/.31)),0,z,d,[0,2.35,3.01,4.58][f]]
  }
}
function sample(p,q,clock,intro,quiet){
  const name=cast[p.character]
  if(!name)return
  const paired=feature(p,q)
  if(paired!==undefined)return paired
  const a=intro?'ready':p.action,t=p.elapsed,d=p.face,x=side(p.x),z=depth(p.z)
  const h=name==='zac'?2.95:3.08
  const frame=(sheet,i,height=h,dx=0,y=0,dir=d,r=0,dz=0)=>
    [name+'-'+sheet,i,x+d*dx,y,z+dz,dir,height,r]
  const move=(...args)=>frame('moves',...args)
  const grip=(...args)=>frame('grip',...args)
  switch(a){
    case 'ready':{
      if(!intro&&(p.vx||p.vz)){
        const skate=name==='luis'
        const f=cycle([0,1,2,1],t*(skate?1.48:1.92))
        return move(f,h*(skate?.915:.979),skate&&f!==1?-.24:f===1?.05:0)
      }
      const i=quiet?0:cycle([0,0,1,2,1,3,0,3],(clock+20)*.69+p.index*.36)
      return frame('guard',i,h*[1,.966,name==='zac'?.94:.924,.993][i])
    }
    case 'strike': case 'miss':{
      const punch=a==='strike'&&t>.077&&t<.225
      const reach=ease((t-.03)/.08)*(1-ease((t-.15)/.19))
      if(t>.285)return frame('guard',1,h*.966)
      return move(punch?4:3,h*(punch?.95:.962),-.08+.56*reach,0,d,0,.055)
    }
    case 'stun':return t<.195?move(5,h*.965,-.115):frame('guard',2,h*.934)
    case 'ropes':case 'rush':return move(cycle([6,1,2,1],t*2.75),h*.92)
    case 'dive':case 'brace':{
      const lift=a==='dive'?Math.sin(Math.PI*t/.64):.42*(1-ease(t/.29))
      return move(7,h*.87,.12,Math.max(0,lift)*1.08,d,-d*.26*lift)
    }
    case 'clutch':case 'grabbed':return grip(a==='clutch'&&t>.32?1:0,h*(t>.32&&a==='clutch'?.76:.89),-.245,0,d,0,a==='clutch'?.06:0)
    case 'toss':return t<.12?grip(2,h*.78):t<.42?grip(3,h*1.14):grip(4,h*1.055,-.21)
    case 'thrown':{
      const u=t/.72
      const v=ease((u-.18)/.82)
      const height=.08+2.84*Math.sin(Math.PI*u)
      return [name+'-grip',u<.16?0:5,lerp(side(p.start),side(p.end),v),height,z+.1,-d,h*(u<.16?.86:.71),d*(1-v)*1.43*u]
    }
    case 'recover':return t<.09?grip(6,-h,0,0,-d):t<.207?grip(7,h*.62,0,0,-d):grip(2,h*.78)
    case 'down':case 'pinned':case 'stand':{
      const dir=p.proneFace??d
      if(a==='stand')return t<.15?grip(7,h*.62,0,0,dir):grip(2,h*.78)
      if(!p.landed&&a==='down'&&t<.29)return t<.087?move(5,h*.94):grip(5,h*.69,0,.25,dir)
      const bounce=a==='down'?Math.abs(Math.sin(16*t))*.17*Math.exp(-6*t):0
      return grip(6,-h,0,bounce,dir)
    }
    case 'pin':return grip(8,-h*.86,(side(q.x)-x)*d,.14,-(q.proneFace??-d),0,.16)
    default:return frame('guard',0)
  }
}
// One mesh per wrestler. UVs select a complete drawing. The uniform pixel
// scale preserves the illustrator's proportions at every camera distance.
export function createCels(T,scene,id){
  const name=cast[id]
  if(!readyPack(name)&&!getPaint(id))return
  const geom=new T.PlaneGeometry(1,1)
  const material=new T.MeshBasicMaterial({alphaTest:.48,fog:false,toneMapped:false,side:T.DoubleSide})
  const mesh=new T.Mesh(geom,material)
  mesh.castShadow=true
  const textures=new Map()
  mesh.visible=false
  scene.add(mesh)
  let pose
  return {
    measure(s,p,t,intro,quiet,bounds){
      pose=poseFor(s,p,t,intro,quiet)
      // A double pose is drawn by the lifter. The other wrestler still
      // needs a stable, separate anchor for the reversal indicator.
      const at=side(p.x),lane=depth(p.z)
      const [,,x,y,z,,,tilt=0]=pose||[0,0,at,0,lane]
      let height=2.61,width=1.18
      if(pose){
        const [,,,w,h]=source(pose)
        const scale=Math.abs(pose[6])/(pose[6]<0?w:h)
        height=h*scale
        width=w*scale
      }
      const high=y+height
      const tip=x-height*Math.sin(tilt)
      const left=Math.min(x,tip)-width*.46,right=Math.max(x,tip)+width*.46
      // Keep the camera high enough during a hold for boots to clear the HUD,
      // and anticipate the crest instead of snapping in one animation frame.
      const toss=p.action==='toss'||p.action==='thrown'
      const arch=toss?Math.sin(Math.PI*Math.min(1,p.elapsed/.72)):0
      const pin=p.action==='pin'||p.action==='pinned'
      const top=pin?Math.max(pose?high:0,2.04):Math.max(high,2.68+arch*2.1)
      bounds[0].set(tip,top-.27,z)
      bounds[1].set(at,Math.max(.22,y+height*.46),lane)
      bounds[2].set(left,0,z)
      bounds[3].set(right,0,z)
      bounds[4].set(left,top-.24,z)
      bounds[5].set(right,top-.24,z)
    },
    show(visible,camera,shadows){
      mesh.visible=!!(visible&&pose)
      for(const shadow of shadows)shadow.visible=false
      if(!mesh.visible)return
      const [key,i,x,y,z,dir,size,tilt=0]=pose
      const [page,u,v,w,h]=source(pose)
      let tex=textures.get(key)
      if(!tex){
        tex=new T.Texture(page)
        tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
        textures.set(key,tex)
      }
      material.map=tex
      tex.offset.set((u-2+(dir<0?w+4:0))/page.width,1-(v+h+2)/page.height)
      tex.repeat.set(dir*(w+4)/page.width,(h+4)/page.height)
      const scale=Math.abs(size)/(size<0?w:h)
      mesh.scale.set((w+4)*scale,(h+4)*scale,1)
      mesh.quaternion.copy(camera.quaternion)
      mesh.rotateZ(tilt)
      mesh.position.set(x,y+.015,z)
      mesh.translateY(h*scale*.5)
      const grounded=y<.16
      const wide=['pin','suplex','landing'].includes(key)||size<0||w>h*1.2
      const width=w*scale,spread=key.endsWith('-guard')?.31:.34
      const bias=key.endsWith('-moves')&&name==='luis'&&[0,2].includes(i)?.23:0
      for(let j=0;j<3;j++){
        const shadow=shadows[j]
        shadow.visible=!j||grounded&&!wide
        if(!shadow.visible)continue
        const offset=width*(j===0?0:(j===1?-spread:spread)+bias*dir)
        shadow.position.set(x+camera.matrixWorld.elements[0]*offset,.023,z+camera.matrixWorld.elements[2]*offset)
        shadow.rotation.z=Math.atan2(-camera.matrixWorld.elements[2],camera.matrixWorld.elements[0])
        shadow.scale.set(j?.76:width*1.28,j?.46:wide?1.47:1,1)
      }
    },
    dispose(){
      mesh.removeFromParent();geom.dispose();material.dispose()
      for(const tex of textures.values())tex.dispose()
    }
  }
}
