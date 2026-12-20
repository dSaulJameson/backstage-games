import {lookWord,stickWord,THROW} from './royale/look.js'
import {connectedPad,firstPersonPad} from './royale/controller.js'
import {keyboard,keyLabel} from '../keyboard.js'

// Only the local display knows the player's device and saved bindings.
// Keep action IDs in the simulation and resolve them at paint time.
let device = globalThis.matchMedia?.('(pointer:coarse)').matches ? 'touch' : 'keyboard'
export const usingPad=()=>device==='pad'
export function directionLabel(keys,analog=false){
  return device==='pad'?'Stick':device==='touch'?analog?'Stick':'D-pad':keys
}
const throwKey=()=>['KeyG','KeyF','KeyR','KeyT','KeyX','KeyZ','KeyH','KeyJ','KeyK','KeyL','KeyN','KeyM'].find(code=>!keyboard.arcade.includes(code))
export function actionLabel(action,mode=device,bindings=keyboard.arcade){
  if(action==='D')return mode==='pad'?'Top':mode==='touch'?'D':keyLabel(throwKey())
  const index='ABC'.indexOf(action)
  if(index<0||action.length!==1)throw new Error('Unknown arcade action '+action)
  if(mode==='touch')return action
  if(mode==='pad')return ['Bottom','Right','Left'][index]
  return keyLabel(bindings[4+index])
}
export function actionText(line){
  return line.replace(/\b[ABC]\b(?= (?:to |for |when |beside |grabs |pins |releases |while |on |at |reverses |repeatedly |super |fast!|= |in the |·)|[).!,:]|$)/g,
    action=>actionLabel(action))
}
function using(mode){
  if(device===mode)return
  device=mode
  window.dispatchEvent(new Event('arcadeinputchange'))
}
// Royale compresses ground depth on screen. Zero is reserved for automatic aim,
// so even a shot due east has a nonzero angle field.
function aimedShot(dx,dy){
  const angle=Math.round(Math.atan2(dy/.74,dx)*256/(2*Math.PI))&255
  return 16|((angle+1)<<8)
}
function fieldPoint(field,clientX,clientY){
  const r=field.getBoundingClientRect()
  const scale=Math.min(r.width/1280,r.height/720)
  if(!scale)return
  return {x:(clientX-r.left-r.width/2)/scale+640,y:(clientY-r.top-r.height/2)/scale+360}
}
// Arcade actions A/B/C map to the bottom/right/left buttons on standard pads.
export function controls(active,send,royale=()=>null){
  const held=new Map()
  const field=document.getElementById('field')
  let pad=0,prev=0,pointer=null,stick=0,lastAim=-Infinity
  let blurred=false,waitForNeutral=false,previousPoll=0
  const turning=new Set()
  let padX=0,padY=0
  // Capture each thumb separately. Releasing a stick never cancels the other.
  function bindStick(id){
    const el=document.getElementById(id)
    const state={x:0,y:0,id:null,rest(){
      state.id=null;state.x=state.y=0
      if(!el)return
      el.firstElementChild.style.transform=''
      el.classList.remove('firing')
    }}
    if(!el)return state
    const move=e=>{
      if(e.pointerId!==state.id||!active())return
      const box=el.getBoundingClientRect(),reach=box.width*.36
      const x=e.clientX-box.left-box.width*.5,y=e.clientY-box.top-box.height*.5
      const len=Math.hypot(x,y),limit=Math.max(len,reach)
      state.x=len>reach*.15?x/limit:0
      state.y=len>reach*.15?y/limit:0
      el.firstElementChild.style.transform='translate('+state.x*reach+'px,'+state.y*reach+'px)'
      el.classList.toggle('firing',id==='aimStick'&&len>reach*.74)
      publish()
    }
    el.onpointerdown=e=>{
      if(!active()||blurred||state.id!==null)return
      e.preventDefault()
      state.id=e.pointerId
      el.setPointerCapture(state.id)
      using('touch')
      move(e)
    }
    el.onpointermove=move
    el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{
      if(e.pointerId!==state.id)return
      state.rest();publish()
    }
    return state
  }
  const movement=bindStick('joystick'),look=bindStick('aimStick')
  function rotate(x,y){
    const view=royale()?.eye
    if(!view)return
    view.yaw+=x
    view.pitch=Math.max(-1,Math.min(1,view.pitch-y))
  }
  function releasePointer(){
    const id=pointer?.id
    pointer=null
    if(id!=null&&field.hasPointerCapture(id))field.releasePointerCapture(id)
  }
  function publish(){
    if(!active()||blurred)return
    let next=pad
    for(const button of held.values())next|=button
    const origin=royale()?.aimOrigin,eye=royale()?.eye
    let {x:mx,y:my}=movement
    if(eye&&!mx&&!my&&!(next&15)){mx=padX;my=padY}
    if(!eye&&(mx||my)){
      const threshold=Math.hypot(mx,my)*.38
      if(Math.abs(mx)>threshold)next|=mx>0?2:1
      if(Math.abs(my)>threshold)next|=my>0?8:4
    }
    if(eye){
      if(Math.hypot(look.x,look.y)>.74)next|=16
      const assist=!!(next&16)&&!pointer
      if(mx||my)next=(next&(112|THROW))|stickWord(eye.yaw,eye.pitch,assist,mx,my)
      else next|=lookWord(eye.yaw,eye.pitch,assist)
      if(pointer)next|=16
    }else if(origin&&pointer){
      const aim=fieldPoint(field,pointer.x,pointer.y)
      if(aim)next|=aimedShot(aim.x-origin.x,aim.y-origin.y)
    }else if(origin)next|=stick
    next>>>=0
    if(next!==prev){
      // Always send presses, releases and movement changes immediately.
      // The next poll publishes the latest pending angle even if the mouse
      // stops moving. A fixed cursor tracks a walking fighter the same way.
      if((next&~THROW)>>8){
        const now=performance.now()
        if((prev&~THROW)>>8&&!((next^prev)&(THROW|(1<<30)|127))&&now-lastAim<1000/30)return
        lastAim=now
      }
      for(const b of document.querySelectorAll('[data-mask]'))b.classList.toggle('held',!!(next&+b.dataset.mask))
      prev=next;send(next)
    }
  }
  field.addEventListener('pointerdown',e=>{
    if(!active()||blurred||pointer||e.button!==0||!royale()?.aimOrigin)return
    const at=fieldPoint(field,e.clientX,e.clientY)
    if(!at||at.x<0||at.x>1280||at.y<0||at.y>720)return
    e.preventDefault()
    if(document.pointerLockElement!==field)field.setPointerCapture(e.pointerId)
    if(royale()?.eye&&e.pointerType==='mouse'&&document.pointerLockElement!==field){
      // Click to capture. Drag-to-turn still works if capture is unavailable.
      try{field.requestPointerLock?.()?.catch(()=>{})}catch{}
    }
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY}
    using(e.pointerType==='touch'?'touch':'keyboard')
    publish()
  })
  field.addEventListener('pointermove',e=>{
    if(document.pointerLockElement===field)return
    if(pointer?.id!==e.pointerId)return
    if(royale()?.eye){
      const gain=(e.pointerType==='touch'?4.6:3.1)/Math.max(200,field.getBoundingClientRect().width)
      rotate((e.clientX-pointer.x)*gain,(e.clientY-pointer.y)*gain)
    }
    pointer.x=e.clientX
    pointer.y=e.clientY
  })
  document.addEventListener('mousemove',e=>{
    if(active()&&document.pointerLockElement===field)rotate(e.movementX*.0026,e.movementY*.0026)
  })
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement!==field&&pointer){releasePointer();publish()}
  })
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(kind,e=>{
    if(kind==='lostpointercapture'&&document.pointerLockElement===field)return
    if(pointer?.id!==e.pointerId)return
    releasePointer()
    publish()
  })
  for(const kind of ['keydown','keyup'])window.addEventListener(kind,e=>{
    if(kind==='keydown'&&e.code==='Escape'&&document.pointerLockElement===field){
      document.exitPointerLock()
      return
    }
    const index=keyboard.arcade.indexOf(e.code)
    if(!active())return
    const grenade=index<0&&royale()&&e.code===throwKey()
    if(index<0&&!grenade){
      if(royale()?.eye&&['KeyQ','KeyE'].includes(e.code)){
        if(kind==='keydown')turning.add(e.code)
        else turning.delete(e.code)
      }
      return
    }
    if(kind==='keydown'&&(e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]')))return
    if(kind==='keydown')using('keyboard')
    e.preventDefault()
    if(kind==='keydown')held.set(e.code,grenade?THROW:1<<(index%7))
    else held.delete(e.code)
    publish()
  })
  const reset=()=>{
    releasePointer()
    turning.clear()
    movement.rest();look.rest()
    if(document.pointerLockElement===field)document.exitPointerLock()
    waitForNeutral=waitForNeutral||!!stick
    padX=padY=0
    stick=0;lastAim=-Infinity
    held.clear();pad=0;prev=0
    for(const b of document.querySelectorAll('[data-mask].held'))b.classList.remove('held')
    if(active())send(0)
  }
  window.addEventListener('blur',()=>{blurred=true;reset()})
  window.addEventListener('focus',()=>{blurred=false})
  window.addEventListener('keymapchange',reset)
  window.addEventListener('orientationchange',reset)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})
  for(const b of document.querySelectorAll('[data-mask]')){
    b.onpointerdown=e=>{
      if(!active())return
      e.preventDefault()
      using('touch')
      b.setPointerCapture(e.pointerId)
      held.set(e.pointerId,+b.dataset.mask)
      publish()
    }
    // Keep the other thumb free to attack while sliding between directions.
    if(b.closest('.pad'))b.onpointermove=e=>{
      if(!held.has(e.pointerId)||!active())return
      const r=b.parentElement.getBoundingClientRect()
      const dx=(e.clientX-r.left-r.width/2)/(r.width/3)
      const dy=(e.clientY-r.top-r.height/2)/(r.height/3)
      const threshold=Math.max(.36,Math.hypot(dx,dy)*.43)
      const x=Math.abs(dx)>threshold?(dx>0?2:1):0
      const y=Math.abs(dy)>threshold?(dy>0?8:4):0
      held.set(e.pointerId,x|y)
      publish()
    }
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
      held.delete(e.pointerId)
      publish()
    }
  }
  function poll(){
    const now=performance.now(),dt=Math.min(.08,(now-previousPoll)/1000)
    previousPoll=now
    if(active()&&!blurred&&!document.hidden&&!document.getElementById('padSetup')?.open){
      const p=connectedPad()
      const eye=royale()?.eye
      const fps=p&&eye?firstPersonPad(p):null
      const hit=i=>i!==fps?.rtButton&&i!==fps?.ltButton&&p?.buttons[i]?.pressed
      const x=fps?.x??p?.axes[0]??0,y=fps?.y??p?.axes[1]??0
      const previous=pad
      pad=+(x<-.4||!!hit(14))|((x>.4||hit(15))?2:0)|((y<-.4||hit(12))?4:0)|
        ((y>.4||hit(13))?8:0)|(hit(0)?16:0)|(hit(1)?32:0)|(hit(2)?64:0)
      const rx=fps?.rx??p?.axes[2]??0,ry=fps?.ry??p?.axes[3]??0
      const previousStick=stick
      const aiming=eye?!!(rx||ry):Math.hypot(rx,ry)>(stick?.25:.36)
      if(!aiming)waitForNeutral=false
      if(royale()&&hit(3))pad|=THROW
      if(eye){
        // Keep the D-pad digital, but let a partial stick walk without sprinting.
        const analog=Math.hypot(x,y)>.19
        padX=analog?x:0;padY=analog?y:0
        pad=(pad&~15)|(+!!hit(14))|(hit(15)?2:0)|(hit(12)?4:0)|(hit(13)?8:0)
        const turn=Number(turning.has('KeyE'))-Number(turning.has('KeyQ'))
        rotate(turn*dt*2.7+look.x*Math.abs(look.x)*dt*3.2,look.y*Math.abs(look.y)*dt*1.9)
        if(aiming&&!waitForNeutral)rotate(rx*dt*3.5,ry*dt*2.4)
        if(fps?.fire)pad|=16
        if(fps?.pulse)pad|=64
        stick=aiming&&!waitForNeutral?1:0
      }else stick=aiming&&!waitForNeutral&&royale()?.aimOrigin?aimedShot(rx,ry):0
      if(!pointer&&((pad&&pad!==previous)||(stick&&!previousStick)||(royale()?.eye&&(padX||padY)&&device!=='pad')))using('pad')
      publish()
    }else if(pointer||stick)reset()
    requestAnimationFrame(poll)
  }
  poll()
  return reset
}
