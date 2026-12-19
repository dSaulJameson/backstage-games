import {keyboard,keyLabel} from '../keyboard.js'

// Only the local display knows the player's device and saved bindings.
// Keep action IDs in the simulation and resolve them at paint time.
let device = globalThis.matchMedia?.('(pointer:coarse)').matches ? 'touch' : 'keyboard'
export function directionLabel(keys){
  return device==='pad'?'Stick':device==='touch'?'D-pad':keys
}
export function actionLabel(action,mode=device,bindings=keyboard.arcade){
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
  let blurred=false,waitForNeutral=false
  function releasePointer(){
    const id=pointer?.id
    pointer=null
    if(id!=null&&field.hasPointerCapture(id))field.releasePointerCapture(id)
  }
  function publish(){
    if(!active()||blurred)return
    let next=pad
    for(const button of held.values())next|=button
    const origin=royale()?.aimOrigin
    if(origin&&pointer){
      const aim=fieldPoint(field,pointer.x,pointer.y)
      if(aim)next|=aimedShot(aim.x-origin.x,aim.y-origin.y)
    }else if(origin)next|=stick
    if(next!==prev){
      // Always send presses, releases and movement changes immediately.
      // The next poll publishes the latest pending angle even if the mouse
      // stops moving. A fixed cursor tracks a walking fighter the same way.
      if(next>>8){
        const now=performance.now()
        if(prev>>8&&!((next^prev)&127)&&now-lastAim<1000/30)return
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
    field.setPointerCapture(e.pointerId)
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY}
    using(e.pointerType==='touch'?'touch':'keyboard')
    publish()
  })
  field.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId)return
    pointer.x=e.clientX
    pointer.y=e.clientY
  })
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(kind,e=>{
    if(pointer?.id!==e.pointerId)return
    releasePointer()
    publish()
  })
  for(const kind of ['keydown','keyup'])window.addEventListener(kind,e=>{
    const index=keyboard.arcade.indexOf(e.code)
    if(index<0||!active())return
    if(kind==='keydown'&&(e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]')))return
    if(kind==='keydown')using('keyboard')
    e.preventDefault()
    if(kind==='keydown')held.set(e.code,1<<(index%7))
    else held.delete(e.code)
    publish()
  })
  const reset=()=>{
    releasePointer()
    waitForNeutral=waitForNeutral||!!stick
    stick=0;lastAim=-Infinity
    held.clear();pad=0;prev=0
    for(const b of document.querySelectorAll('[data-mask].held'))b.classList.remove('held')
    if(active())send(0)
  }
  window.addEventListener('blur',()=>{blurred=true;reset()})
  window.addEventListener('focus',()=>{blurred=false})
  window.addEventListener('keymapchange',reset)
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
    if(active()&&!blurred){
      const p=navigator.getGamepads&&Array.from(navigator.getGamepads()).find(Boolean)
      const hit=i=>p?.buttons[i]?.pressed
      const x=p?.axes[0]||0,y=p?.axes[1]||0
      const previous=pad
      pad=+(x<-.4||!!hit(14))|((x>.4||hit(15))?2:0)|((y<-.4||hit(12))?4:0)|
        ((y>.4||hit(13))?8:0)|(hit(0)?16:0)|(hit(1)?32:0)|(hit(2)?64:0)
      const rx=p?.axes[2]||0,ry=p?.axes[3]||0
      const previousStick=stick
      const aiming=Math.hypot(rx,ry)>(stick?.25:.36)
      if(!aiming)waitForNeutral=false
      stick=aiming&&!waitForNeutral&&royale()?.aimOrigin?aimedShot(rx,ry):0
      if(!pointer&&((pad&&pad!==previous)||(stick&&!previousStick)))using('pad')
      publish()
    }else if(pointer||stick)reset()
    requestAnimationFrame(poll)
  }
  poll()
  return reset
}
