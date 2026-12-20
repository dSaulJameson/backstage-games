// Chrome exposes an empty mapping for raw USB pads. A trigger can be a
// button, a separate axis, or one half of an axis shared by both triggers.
let selected
export function connectedPad(){
  try{
    const pads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p&&p.connected!==false)
    const pad=pads.find(p=>p.buttons.some(pressed))||
      pads.find(p=>p.index===selected)||pads.find(p=>p.mapping==='standard')||pads[0]
    selected=pad?.index
    return pad
  }catch{return null}
}
const key=p=>'royale.pad.v1:'+JSON.stringify([p.id,p.axes.length,p.buttons.length])
const memory=new Map()
const pressed=b=>!!b?.pressed||b?.value>.25
const standard=[0,1,2,3].map(axis=>({axis,rest:0,sign:1})).concat([{button:7},{button:6}])
export function layout(p){
  if(!p||p.mapping!=='')return standard
  const id=key(p)
  if(!memory.has(id)){
    let bindings=null
    try{
      const saved=JSON.parse(localStorage.getItem(id))
      if(Array.isArray(saved)&&saved.length===6&&saved.every((b,i)=>
        b&&(i>=4&&Number.isInteger(b.button)&&!!p.buttons[b.button]||
        Number.isFinite(p.axes[b.axis])&&Number.isFinite(b.rest)&&Math.abs(b.sign)===1&&b.sign*b.rest<1)))bindings=saved
    }catch{}
    memory.set(id,bindings)
  }
  return memory.get(id)
}
const value=(p,b)=>b.button!=null?Number(pressed(p.buttons[b.button])):
  Math.max(-1,Math.min(1,((p.axes[b.axis]??b.rest)-b.rest)*b.sign/(1-b.sign*b.rest)))

export function firstPersonPad(p){
  const bindings=layout(p)
  if(!bindings)return {x:p.axes[0]||0,y:p.axes[1]||0,rx:0,ry:0,fire:false,pulse:false}
  const [x,y,rx,ry,rt,lt]=bindings.map(b=>value(p,b))
  // A radial dead zone leaves diagonal turns round and small corrections slow.
  const r=Math.hypot(rx,ry),gain=r>.16?((Math.min(1,r)-.16)/.84)**1.35/r:0
  return {x,y,rx:rx*gain,ry:ry*gain,fire:rt>.25,pulse:lt>.25,
    rtButton:bindings[4].button,ltButton:bindings[5].button}
}

const steps=['Push the left stick right','Push the left stick down',
  'Push the right stick right','Push the right stick down',
  'Squeeze the right trigger','Squeeze the left trigger']
export function learn(p,rest,bindings){
  const trigger=bindings.length>=4
  if(trigger){
    const button=p.buttons.findIndex((b,i)=>pressed(b)&&!bindings.some(m=>m.button===i))
    if(button>=0)return {button}
  }
  let best=.56,result
  for(const [axis,current] of p.axes.entries()){
    const delta=current-rest[axis],sign=Math.sign(delta)
    if(Math.abs(delta)<=best||bindings.some((m,i)=>m.axis===axis&&(i<4||m.sign===sign)))continue
    best=Math.abs(delta)
    result={axis,sign,rest:rest[axis]}
  }
  return result
}

// Sample the neutral position explicitly. Resting triggers can report -1 or
// +1, so treating all nonzero axes as movement would shoot or turn on its own.
export function setupPad(){
  const dialog=document.getElementById('padSetup')
  const start=document.getElementById('padStart')
  const prompt=document.getElementById('padPrompt')
  const status=document.getElementById('padStatus')
  return new Promise(resolve=>{
    let id,rest,release=false,raf
    const bindings=[]
    function next(){
      prompt.textContent=steps[bindings.length]
      status.textContent='Step '+(bindings.length+1)+' of 6 · Move one control at a time.'
    }
    function poll(){
      if(!dialog.open)return
      const p=connectedPad()
      if(!p||key(p)!==id){
        status.textContent='Controller disconnected. Reconnect it and start again.'
        start.hidden=false
        return
      }
      if(release){
        if(!p.buttons.some(pressed)&&p.axes.every((v,i)=>Math.abs(v-rest[i])<.24)){
          if(bindings.length===6){
            memory.set(id,bindings)
            try{localStorage.setItem(id,JSON.stringify(bindings))}catch{}
            dialog.close()
            return
          }
          release=false
          next()
        }
      }else{
        const binding=learn(p,rest,bindings)
        if(binding){
          bindings.push(binding)
          prompt.textContent='Release the control'
          release=true
        }
      }
      raf=requestAnimationFrame(poll)
    }
    start.hidden=false
    prompt.textContent='Let both sticks and triggers rest'
    status.textContent='Press a controller button to connect, then release it before starting.'
    start.onclick=()=>{
      const p=connectedPad()
      if(!p){status.textContent='No controller detected. Press a controller button and try again.';return}
      if(p.mapping!==''){
        prompt.textContent='Standard controller ready'
        status.textContent='Left stick moves, right stick looks, RT fires and LT uses Shockwave.'
        start.hidden=true
        return
      }
      if(p.buttons.some(pressed)){status.textContent='Release the buttons and try again.';return}
      id=key(p);rest=Array.from(p.axes);bindings.length=0;release=false
      start.hidden=true
      next()
      raf=requestAnimationFrame(poll)
    }
    dialog.onclose=()=>{
      cancelAnimationFrame(raf)
      resolve()
    }
    dialog.showModal()
  })
}
