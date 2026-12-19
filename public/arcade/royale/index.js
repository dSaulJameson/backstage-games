import {courses} from './map.js'
import {create,step,bot} from './simulation.js'

// The city art stays out of both the simulation server and the arcade's first paint.
let paint,ready
export function loadCity(){
  return ready??=import('./first.js').then(mod=>{paint=mod.draw}).catch(e=>{ready=null;throw e})
}
// Warm the opening sight lines during countdown. No need to download and
// decode everyone on the far side of a 24-player district.
export async function preloadThreats(players,me=0,preview=false){
  const p=players[me]
  if(!p)return
  const dx=Math.cos(p.aim),dy=Math.sin(p.aim)
  const nearby=players.filter(q=>q!==p).map(q=>{
    const x=q.x-p.x,y=q.y-p.y,d=Math.hypot(x,y)
    return {id:q.character,d,facing:(dx*x+dy*y)/(d||1)}
  }).filter(q=>q.d<1300&&(!preview||q.facing>.57))
  nearby.sort((a,b)=>a.d-b.d+240*(b.facing-a.facing))
  if(!nearby.length)return
  try{
    const {loadFieldPaint}=await import('../../paint.js')
    await Promise.all(nearby.slice(0,4).map(q=>loadFieldPaint(q.id)))
  }catch{/* The procedural cast remains available if the optional pack failed. */}
}
export const royale={
  id:'royale',name:'Afterparty Royale',layout:'ffa',minPlayers:1,maxPlayers:4,duration:175,courses,
  blurb:'First-person street shootout. Take on up to 23 rivals solo or fight in duos. Raid the sidewalks for weapons, armor and health before the storm closes.',
  howTo:['Move with arrows or WASD. Click or drag to aim and fire. Esc frees the mouse. Q/E turn. Hold A for aim assist.',
    'Keep moving to sprint. B to dash. C for a charged pulse. {throw} to throw a grenade. Aim higher for distance.'],
  controls:{move:'Run',a:'Fire / auto-aim',b:'Dash',c:'Shockwave',d:'Grenade'},
  create,step,bot,draw(g,s){
    if(paint)return paint(g,s)
    const c=g.ctx
    c.fillStyle='#090922';c.fillRect(0,0,1280,720)
    c.font='36px Anton,sans-serif';c.textAlign='center';c.fillStyle='#4fffff'
    c.fillText('LOADING THE DISTRICT',640,360)
  }
}
