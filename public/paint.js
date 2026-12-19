// One page per performer, fetched only for active seats. A page holds whole
// drawings rather than interchangeable heads or limbs. Coordinates are from
// the actual ink bounds, since the artists' poses extend beyond even cells.
import {pages} from './paint-pages.js'
export const fieldFrames=[2,3,8,9,10,12,13,14]
export const fieldCell=352
const fullPages=new Map(),fieldPages=new Map()
const cycle=(seq,time)=>seq[Math.floor(Math.abs(time)*seq.length)%seq.length]
export function loadPaint(id){return load(id,fullPages,'')}
export function loadFieldPaint(id){
  if(fullPages.has(id)||!globalThis.document?.querySelector('meta[name="field-art"]'))return loadPaint(id)
  return load(id,fieldPages,'field/').then(ok=>ok||loadPaint(id))
}
function load(id,images,folder){
  if(!Object.hasOwn(pages,id)||!globalThis.document?.querySelector('meta[name="paint-art"]'))return Promise.resolve(false)
  const cached=images.get(id)
  if(cached){
    images.delete(id);images.set(id,cached)
    return cached.ready
  }
  // The largest district seats 24. Keep a little headroom for changing
  // players, but avoid retaining every high-resolution sheet between rooms.
  const image=new Image()
  image.src=new URL('./paint/'+folder+id+'.webp',import.meta.url)
  const record={image}
  record.ready=image.decode().then(()=>{
    record.loaded=true
    while(images.size>30)images.delete(images.keys().next().value)
    if(!folder)fieldPages.delete(id)
    return true
  },()=>{
    if(images.get(id)===record)images.delete(id)
    return false
  })
  images.set(id,record)
  return record.ready
}
export function getPaint(id,action='idle',progress=0,time=0){
  const page=fullPages.get(id)
  return resolve(page,id,action,progress,time,false)
}
export function getFieldPaint(id,action,progress=0,time=0){
  return getPaint(id,action,progress,time)||resolve(fieldPages.get(id),id,action,progress,time,true)
}
function resolve(page,id,action,progress,time,field){
  if(!page?.loaded)return null
  const u=Math.max(0,Math.min(1,progress||0))
  let i=0
  switch(action){
    case 'aim':i=12;break
    case 'aimSide':i=13;break
    case 'aimBack':i=14;break
    case 'grab':i=10;break
    case 'pin':i=15;break
    case 'sprint':i=cycle([2,3],time*2);break
    case 'run':case 'walk':i=cycle([2,0,3,0],time*(action==='run'?2.45:1.7));break
    case 'punch':case 'attack':case 'throw':i=u<.19?4:u<.59?5:u<.8?4:0;break
    case 'kick':i=u<.19?1:u<.68?6:u<.825?1:0;break
    case 'jump':i=7;break
    case 'hit':i=8;break
    case 'ko':i=u<.22?8:9;break
    case 'block':i=1;break
    case 'win':i=11;break
    case 'special':i=u<.22?4:u<.68?5:u<.85?4:0;break
    default:i=0
  }
  const rect=pages[id][i]
  if(!rect)return null
  const [x,y,w,h,customScale,customAnchor]=rect
  const scale=customScale??[1,.92,.972,.93,.95,.93,.97,.8,.97,h/w,.76,1.15,.99,.97,1,.95*h/w][i]
  const anchor=customAnchor??[.5,.5,.5,.5,.47,.36,.33,.5,.51,.5,.38,.5,.5,.39,.5,.5][i]
  if(field){
    const n=fieldFrames.indexOf(i)
    if(n<0)return null
    return {image:page.image,x:n%4*fieldCell,y:Math.floor(n/4)*fieldCell,w,h,scale,anchor}
  }
  return {image:page.image,x,y,w,h,scale,anchor}
}
