import {courses} from './map.js'
import {create,step,bot} from './simulation.js'

// The city art stays out of both the simulation server and the arcade's first paint.
let paint,ready
export function loadCity(){
  return ready??=import('./view.js').then(mod=>{paint=mod.draw}).catch(e=>{ready=null;throw e})
}
export const royale={
  id:'royale',name:'Afterparty Royale',layout:'ffa',minPlayers:1,maxPlayers:4,duration:120,courses,
  blurb:'Last comic standing wins. Run the club district solo or in duos. Raid the sidewalks for weapons, armor and health before the storm closes.',
  howTo:['Hold A for auto-aim or drag on the street to aim and fire.',
    'B to dash through danger. C for a shockwave at full charge. Guns reload automatically.'],
  controls:{move:'Run',a:'Fire / auto-aim',b:'Dash',c:'Shockwave'},
  create,step,bot,draw(g,s){
    if(paint)return paint(g,s)
    const c=g.ctx
    c.fillStyle='#090922';c.fillRect(0,0,1280,720)
    c.font='36px Anton,sans-serif';c.textAlign='center';c.fillStyle='#4fffff'
    c.fillText('LOADING THE DISTRICT',640,360)
  }
}
