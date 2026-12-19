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
// Arcade actions A/B/C map to the bottom/right/left buttons on standard pads.
export function controls(active,send){
  const held=new Map()
  let pad=0,prev=0
  function publish(){
    if(!active())return
    let next=pad
    for(const button of held.values())next|=button
    if(next!==prev){
      for(const b of document.querySelectorAll('[data-mask]'))b.classList.toggle('held',!!(next&+b.dataset.mask))
      prev=next;send(next)
    }
  }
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
    held.clear();pad=0;prev=0
    for(const b of document.querySelectorAll('[data-mask].held'))b.classList.remove('held')
    if(active())send(0)
  }
  window.addEventListener('blur',reset)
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
    if(active()&&navigator.getGamepads){
      const p=Array.from(navigator.getGamepads()).find(Boolean)
      const hit=i=>p?.buttons[i]?.pressed
      const x=p?.axes[0]||0,y=p?.axes[1]||0
      const previous=pad
      pad=+(x<-.4||!!hit(14))|((x>.4||hit(15))?2:0)|((y<-.4||hit(12))?4:0)|
        ((y>.4||hit(13))?8:0)|(hit(0)?16:0)|(hit(1)?32:0)|(hit(2)?64:0)
      if(pad&&pad!==previous)using('pad')
      publish()
    }
    requestAnimationFrame(poll)
  }
  poll()
  return reset
}
