// The same full-body drawings serve the perspective street and the four-seat
// compositor. Only rendering lives here. A pose never moves a contact box.
import * as T from './vendor/three.module.min.js'
import {costume} from '../costumes.js'
import {loadPaint,getPaint} from '../paint.js'
import {frames} from '../arcade/ring/frames.js'
import {GRIP,grapplePose} from './grapple.js'

const ease=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x))
const heightOf=id=>id==='joe-rogan'?.94:id==='luis-j-gomez'?2.81:2.69*costume(id).height
const pair=(p,q)=>p.id==='zac-amico'&&q?.id==='luis-j-gomez'
const tiny=p=>p.id==='joe-rogan'
const quiet=matchMedia('(prefers-reduced-motion: reduce)')
const cuts=new Map()
export async function warmCut(players){
  if(!document.querySelector('meta[name="ring-cels"]')||
    !players.some((p,i)=>pair(p,players[1-i])))return
  await Promise.all(['suplex','landing'].map(async key=>{
    if(cuts.has(key))return
    const image=new Image()
    image.src=new URL('../arcade/ring/'+key+'.webp',import.meta.url)
    try{await image.decode();cuts.set(key,image)}catch{/* Single-performer poses still work. */}
  }))
}

// The hold, release and bounce must follow the attacking player's clock.
// Use a paired drawing for this match so the forearms lock around Luis.
function suplex(p){
  const f=p.frame
  const i=f<7?0:f<14?1:f<19?2:f<26?3:f<31?4:f<GRIP.slam?5:f<41?6:7
  const key=i<4?'suplex':'landing'
  const [x,y,w,h]=frames[key][i%4]
  const size=[2.5,2.17,2.79,4.24,3.78,2.6,-4.88,-4.88][i]
  const height=size<0?-size*h/w:size
  const dx=i<4?.66-.62*ease(f/23):-.38-.55*ease((f-26)/9)
  return {image:cuts.get(key),x,y,w,h,scale:height/heightOf(p.id),anchor:.5-dx*h/(height*w)}
}

// Resolve action names once for the room game and the duel. Re-time the
// release to the actual impact tick, including special moves with a wind-up.
function pose(p,t){
  const {id,frame,impact,duration}=p
  let action=p.action,u=p.progress||0
  if(action==='intro')action='idle'
  if(action==='dash')action='run'
  if(action==='attack')action='punch'
  if(action==='special'&&id==='joe-rogan')action='kick'
  if(action==='throw')action=frame<19?'grab':frame<30?'win':frame<40?'grab':frame<45?'block':'idle'
  if(action==='thrown'){
    action=frame<12?'grab':frame<43?'ko':'block'
    if(action==='ko')u=1
  }
  if(action==='special'){
    const strike=impact&&duration>impact?impact/duration:.4
    const cast=u<strike?u/strike:1-(u-strike)/(1-strike)
    if(p.kind==='slam'&&cast>.72)action='grab'
    else if(p.kind==='counter'&&cast<.7)action='block'
    else{
      action='punch'
      u=cast<.26?0:cast<.74?.12:.35
    }
  }
  return getPaint(id,action,u,t)||getPaint(id,'idle',0,t)
}

// Step into the strike on the damage tick. Limit travel to the move's
// physical reach and leave clear air on a miss. The solver still owns X.
function stride(p,q,reach){
  if(!q)return 0
  const roundhouse=tiny(p)&&p.action==='special'
  const kick=p.action==='kick'
  if(!kick&&!roundhouse&&p.action!=='punch')return 0
  const short=tiny(p)||tiny(q)
  const range=roundhouse?p.reach:kick?(short?1.8:2.43):(short?1.45:2.2)
  const target=Math.min(range,(q.x-p.x)*p.dir)-(tiny(q)?.18:.35)
  const distance=Math.min(tiny(p)?.78:.40,Math.max(0,target-reach))
  const impact=kick||roundhouse?.4:.32
  return distance*ease((p.progress-.08)/(impact-.08))*(1-ease((p.progress-impact)/.34))
}

// A small cached silhouette read gives the actual stance width and raised
// foot. It keeps the rain splashes under boots and the snake at the fist.
const silhouettes=new WeakMap()
let reader
function contacts(frame){
  const {image,x,y,w,h}=frame
  let cache=silhouettes.get(image)
  if(!cache)silhouettes.set(image,cache=new Map())
  const key=x+','+y
  if(cache.has(key))return cache.get(key)
  const n=64
  if(!reader){
    const c=document.createElement('canvas')
    c.width=c.height=n
    reader=c.getContext('2d',{willReadFrequently:true})
  }
  reader.clearRect(0,0,n,n)
  reader.drawImage(image,x,y,w,h,0,0,n,n)
  const alpha=reader.getImageData(0,0,n,n).data
  const solid=(col,row)=>alpha[4*(col+row*n)+3]>125
  const sole=(left,right)=>{
    for(let row=n-1;row>n*.48;row--){
      let count=0,sum=0
      for(let col=left;col<right;col++){
        if(solid(col,row)){count++;sum+=col+.5}
      }
      if(count>=2)return [sum/count/n,(n-1-row)/n]
    }
    return [.5,.5]
  }
  let hand=[.75,.73]
  for(let col=n-1;col>=n/2;col--){
    let count=0,sum=0
    for(let row=9;row<31;row++)if(solid(col,row)){count++;sum+=row}
    if(count>=3){hand=[(col-2)/n,1-sum/count/n];break}
  }
  const shape={hand,shoes:[sole(n/2,n),sole(0,n/2)]}
  cache.set(key,shape)
  return shape
}

export async function readyPaint(id){
  try{return await loadPaint(id)&&!!getPaint(id,'idle',0,0)}catch{return false}
}

// A downloaded sheet can fail independently of its opponent. Keep a
// fallback model on the drawn lifter's palms during that mixed match.
const hoist=f=>ease((f-14)/5)*(1-ease((f-29)/6))
export function carryFallback(root,p,q){
  if(tiny(q)||tiny(p))return
  const lift=hoist(p.frame)
  root.position.x+=(q.x-p.x)*.64*lift
  root.position.y+=(heightOf(q.id)*1.075-1.08-p.y)*lift
}

export async function combatant(id){
  if(!await readyPaint(id)){
    const {createFighter}=await import('./rig.js')
    return createFighter(id,undefined,{natural:true,miniature:true})
  }
  const root=new T.Group(),textures=new Map(),standing=heightOf(id)
  const mat=new T.MeshBasicMaterial({alphaTest:.43,alphaToCoverage:true,toneMapped:false})
  const art=new T.Mesh(new T.PlaneGeometry(),mat)
  art.name='painted-'+id
  const hand=new T.Object3D(),shoes=[new T.Object3D(),new T.Object3D()]
  root.add(art,hand,...shoes)
  const fighter={root,hand,shoes,update,dispose,ready:true,painted:true,paired:false}
  let last=getPaint(id,'idle',0,0)
  function update(p,time,q){
    const joined=fighter.paintedOpponent&&cuts.size===2&&p.frame<45&&
      (p.action==='throw'&&pair(p,q)||p.action==='thrown'&&pair(q,p))
    fighter.paired=joined
    art.visible=!(joined&&p.action==='thrown')
    if(!art.visible)return
    const frame=joined?suplex(p):pose(p,time)||last
    last=frame
    const {image,x,y,w,h,anchor,scale}=frame
    const turn=!joined&&((p.action==='throw'&&p.frame>=30)||(p.action==='thrown'&&p.frame>=43))
    const d=turn?-p.dir:p.dir
    let map=textures.get(image)
    if(!map){
      map=new T.Texture(image)
      map.colorSpace=T.SRGBColorSpace
      map.needsUpdate=true
      textures.set(image,map)
    }
    // Mirror UVs only. Preserve the same pixel scale on both axes.
    mat.map=map
    map.offset.set((x+(d<0?w:0))/image.width,1-(y+h)/image.height)
    map.repeat.set(d*w/image.width,h/image.height)
    const height=standing*scale,width=height*w/h
    art.scale.set(width,height,1)
    const forward=p.action==='punch'||p.action==='kick'
    const thrown=!joined&&p.action==='thrown'
    const guard=p.action==='idle'||p.action==='intro'
    const sway=guard&&!quiet.matches?Math.sin(5*time+(p.seat||0)*2.7):0
    const step=stride(p,q,(1-anchor)*width)
    const dx=((.5-anchor)*width+.014*sway*standing+step)*d
    const front=thrown?.19:forward?.10:p.action==='hit'?-.065:0
    // Break coplanar ties in mirror matches even when both players attack.
    const z=front+(p.seat||0)*.018
    // A flat, painted knockdown doubles as a press over the attacker's
    // hands. Keep the victim's centre on the throw arc while the players
    // cross, with the back touching down on the simulation's slam tick.
    const held=thrown&&p.frame>=GRIP.escape&&p.frame<GRIP.slam
    const roll=held?1-ease((p.frame-GRIP.escape)/7):0
    const lift=held?hoist(p.frame):0
    const wrists=held&&!fighter.paintedOpponent&&grapplePose(q)?.wrists
    const handsY=wrists?(wrists[0][1]+wrists[1][1])*.5*(tiny(q)?.35:1):held?heightOf(q.id)*1.075:0
    const handsX=wrists?(wrists[0][0]+wrists[1][0])*.5*q.dir:0
    const support=(handsY-p.y)*lift
    const carry=held?(q.x+handsX-p.x)*.86*lift+q.dir*.32*roll:0
    art.rotation.z=-d*(roll*1.04+sway*.013)
    art.position.set(dx+carry,height*.5+.008+support+width*.34*roll,z)
    const anchors=contacts(frame)
    hand.position.set(((anchors.hand[0]-anchor)*width+step)*d,anchors.hand[1]*height,z+.06)
    const footScale=tiny(p)?.35:1
    for(let i=0;i<2;i++){
      const [sx,sy]=anchors.shoes[i]
      shoes[i].scale.setScalar(footScale)
      shoes[i].position.set(((sx-anchor)*width+step)*d-.081*footScale,
        (joined||held?1:sy*height)+footScale*(id==='luis-j-gomez'?.295:.154),z)
    }
  }
  function dispose(){
    for(const texture of textures.values())texture.dispose()
    mat.dispose();art.geometry.dispose();root.removeFromParent()
  }
  return fighter
}

// In rooms the surrounding scene is already composited at 1280x720.
// Preserve the painter's order and let the room handle transformations.
export function drawCast(ctx,order,time,unit,fallback){
  for(const {p,f} of order){
    if(p.action==='hit'&&['jace-avery','michael-ridley'].includes(p.stunnedBy))continue
    const cel=pose({...p,id:f.id,kind:f.kind,impact:10,duration:40},time)
    if(!cel){
      fallback(ctx,p,f,time)
      continue
    }
    const height=unit*heightOf(f.id)*cel.scale
    const {image,x,y,w,h,anchor}=cel,width=height*w/h
    ctx.save()
    ctx.translate(p.x,p.y);ctx.scale(p.dir,1)
    if(p.action==='idle'&&!quiet.matches)ctx.rotate(-.013*Math.sin(5*time+(f.seat||0)*2.7))
    ctx.drawImage(image,x,y,w,h,-anchor*width,-height,width,height)
    ctx.restore()
  }
  return true
}
