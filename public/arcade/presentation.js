import {loadPaint,getPaint} from '../paint.js'
import {art} from '../art.js'
import {drawFighterPreview,loadPortrait,paintFighter,paintEffect,fighterLook,powerUp,speedLines} from '../arena.js'
import {drawStage,stageImage} from '../stages.js'
import {tracks} from '../tracks.js'
import {arcadeTrack} from './soundtrack.js'
import {createRoyaleAudio} from './royale/audio.js'
import {ringSound} from './ring/index.js'
import {createMotor} from './kart/motor.js'
import {createEffects} from '../sfx.js'
import {Session,CPU} from './session.js'
import {catalog} from './catalog.js'

const faces=new Map()
const loading=new Map()
const sheets=new Map()
const cards=new Map()
function loadCard(f){
  if(!f.card || cards.has(f.id))return cards.get(f.id)?.decoded
  const im=new Image()
  im.src=f.card
  const decoded=im.decode().catch(()=>{cards.delete(f.id)})
  cards.set(f.id,{im,decoded})
  return decoded
}
function bust(ctx,id,x,y,h,dir=1){
  const im=cards.get(id)?.im
  if(!im?.naturalWidth)return false
  const w=h*im.naturalWidth/im.naturalHeight
  ctx.save()
  ctx.translate(x,y);ctx.scale(dir<0?-1:1,1)
  ctx.drawImage(im,-w/2,-h,w,h)
  ctx.restore()
  return true
}
export function preloadPoses(roster){
  // Include cameos (e.g. the fifth comic in Afterhours Dogs). Repeated
  // requests for a lineup should not evict it while loading a guest.
  const wanted=new Set(roster.map(f=>f.id))
  let capacity=Math.max(0,6-wanted.size)
  for(const id of [...sheets.keys()].reverse()){
    if(!wanted.has(id)&&capacity--<=0)sheets.delete(id)
  }
  return Promise.all(roster.map(async f=>{
    if(await loadPaint(f.id)){sheets.set(f.id,null);return}
    if(!sheets.get(f.id)){
      const image=new Image()
      image.src=art('/poses/'+f.id+'.webp')
      sheets.set(f.id,image)
    }
    return sheets.get(f.id).decode().catch(()=>{})
  }))
}
function ensureFace(f){
  if(!loading.has(f.id))loading.set(f.id,loadPortrait(f).then(image=>faces.set(f.id,{image,f})))
  return loading.get(f.id)
}
export function preloadFaces(roster){
  return Promise.allSettled(roster.map(ensureFace)).then(results=>results.every(r=>r.status==='fulfilled'))
}
export async function preload(roster,stages=['cellar','stand','creek','store','mothership'],preview=false){
  const decoded=await Promise.allSettled([...roster.map(ensureFace),...roster.map(loadCard),...stages.map(id=>stageImage(id,preview).decode())])
  await Promise.all([document.fonts.load('20px Anton'),document.fonts.load('700 20px Barlow')])
  return decoded.every(row=>row.status==='fulfilled')
}
function head(ctx,id,x,y,h,dir=1){
  const sprite=faces.get(id)
  if(!sprite)return false
  const {image}=sprite
  const w=h*image.width/image.height
  ctx.save()
  ctx.translate(x,y);ctx.scale(dir<0?-1:1,1)
  ctx.drawImage(image,-w/2,-h/2,w,h)
  ctx.restore()
  return true
}
function body(ctx,id,x,y,h,dir=1,action='idle',progress=0,time=0){
  const pose=getPaint(id,action,progress,time)
  if(pose){
    const height=h*pose.scale,width=height*pose.w/pose.h
    ctx.save()
    ctx.translate(x,y);ctx.scale(dir<0?-1:1,1)
    ctx.drawImage(pose.image,pose.x,pose.y,pose.w,pose.h,-width*pose.anchor,-height,width,height)
    ctx.restore()
    return true
  }
  const sheet=sheets.get(id)
  if(sheet?.complete&&sheet.naturalWidth){
    const d=sheet.naturalWidth/4
    const extended=sheet.naturalHeight>=6*d
    const u=Math.min(1,Math.max(0,progress))
    let animation
    switch(action){
      case 'walk':case 'run':animation=4+Math.floor(time*11)%4;break
      case 'attack':case 'punch':case 'throw':
        animation=!extended?2:u<.16?12:u<.26?13:u<.53?2:u<.79?14:0;break
      case 'kick':animation=!extended?10:u<.25?15:u<.5?10:u<.62?16:u<.82?17:0;break
      case 'special':animation=!extended?2:u<.2?18:u<.36?19:u<.59?20:u<.82?21:0;break
      case 'ko':animation=!extended?8:u<.34?22:23;break
      case 'block':animation=11;break
      case 'hit':animation=8;break
      case 'jump':animation=9;break
      case 'win':animation=3;break
      default:animation=Math.floor(time*2)%2
    }
    ctx.save()
    ctx.translate(x,y);ctx.scale((dir<0?-1:1)*h/2.55,h/2.55)
    // The last two rows of extended sheets include the full roundhouse and fall.
    const extent=animation>=16?4.65:3.93
    ctx.drawImage(sheet,animation%4*d+1,Math.floor(animation/4)*d+1,d-2,d-2,.185-extent/2,-1.52-extent/2,extent,extent)
    ctx.restore()
    return true
  }
  const sprite=faces.get(id)
  if(!sprite)return false
  ctx.save();ctx.translate(x,y);ctx.scale(h/205*(dir<0?-1:1),h/205)
  drawFighterPreview(ctx,sprite.f,action,progress,time)
  ctx.restore()
  return true
}
export function graphics(canvas,roster){
  const ctx=canvas.getContext('2d')
  ctx.setTransform(canvas.width/1280,0,0,canvas.height/720,0,0)
  ctx.lineJoin=ctx.lineCap='round'
  // A claw prize or a cameo can be any comic, including a non-player.
  const byId=new Map(roster.map(f=>[f.id,f]))
  function requestFace(id){
    if(!loading.has(id)&&byId.has(id))ensureFace(byId.get(id)).catch(()=>{})
  }
  function cameo(c,id,...args){
    requestFace(id)
    return head(c,id,...args)
  }
  function performer(c,id,...args){
    requestFace(id)
    if(!sheets.get(id)&&!getPaint(id)&&byId.has(id))preloadPoses([byId.get(id)])
    return body(c,id,...args)
  }
  return {ctx,roster,portrait:id=>faces.get(id)?.image,head:cameo,body:performer,bust,time:0,paintFighter,paintEffect,fighterLook,powerUp,speedLines,drawStage}
}
export function draw(g,run,dt){
  g.ctx.save()
  try{
    g.intro=run.intro
    g.time=run.ticks/60
    if(motor&&run.game.id==='kart'&&g.me!=null)motor.update(run.state.players[g.me])
    run.game.draw(g,run.state,dt)
  }finally{g.ctx.restore()}
}
export function previewFighters(game,roster,index){
  if(game.id==='wrestling'){
    const main=['zac-amico','luis-j-gomez'].map(id=>roster.find(f=>f.id===id))
    if(main.every(Boolean))return main
  }
  return Array.from({length:game.maxPlayers},(_,i)=>roster[(index*7+i*5)%roster.length])
}
export function previewRoyale(roster,index,cast=previewFighters(catalog.get('royale'),roster,index),course){
  const seats=cast.map(f=>({character:f.id,skill:.62,isBot:true}))
  return new Session(catalog,roster,{id:'royale',seed:index+112,seats,course}).state.players
}
export function previewCast(game,roster,index,cast=previewFighters(game,roster,index),course){
  if(game.id==='royale'){
    const players=new Set(previewRoyale(roster,index,cast,course).map(p=>p.character))
    return roster.filter(f=>players.has(f.id))
  }
  if(game.id==='hotdogs')return [...new Set([...cast,roster[0]])]
  if(game.id!=='claw')return cast
  const seats=cast.map(f=>({character:f.id,skill:.62,isBot:true}))
  const run=new Session(catalog,roster,{id:game.id,seed:index+112,seats})
  const ids=new Set(run.state.prizes.map(p=>p.face))
  ids.add(roster.find(f=>!cast.includes(f))?.id)
  return roster.filter(f=>ids.has(f.id)||cast.includes(f))
}
export function still(game,roster,index,course,cast=previewFighters(game,roster,index),preview=false){
  const canvas=document.createElement('canvas')
  const featured=!game.mini||game.id==='snowball'
  canvas.width=featured?1024:480
  canvas.height=canvas.width*9/16
  const seats=cast.map(f=>({
    character:f.id,skill:.62,isBot:true
  }))
  const run=new Session(catalog,roster,{id:game.id,seed:index+112,seats,course})
  run.intro=0
  const input=seats.map(()=>CPU)
  for(let i=0;i<(game.id==='royale'?0:game.id==='wrestling'?32:featured?92:41)&&!run.done;i++)run.advance(input)
  const g=graphics(canvas,roster)
  g.preview=preview
  draw(g,run,0)
  return canvas
}
let ac,effects,motor,royaleAudio,arenaAudio,enabled=false
const bed=new Audio()
let currentTrack
// Use the measured audio boundaries so encoder padding and quiet tails don't
// create a long pause on a 30-second loop.
bed.onloadedmetadata=()=>{if(currentTrack)bed.currentTime=currentTrack.start}
bed.ontimeupdate=()=>{
  if(bed.loop && currentTrack && !bed.paused && bed.currentTime>=currentTrack.end)
    bed.currentTime=currentTrack.start
}
export function audioToggle(run){
  ac??=new AudioContext()
  effects??=createEffects(ac)
  ac.resume()
  enabled=!enabled
  music(run)
  if(enabled)tone(512,.13)
  return enabled
}
// Only fetch voices for KOs credited to this player. Decode on the
// unlocked game context so mobile playback needs no additional gesture.
let voiceRun,voice,queue=Promise.resolve(),controller
function clearVoices(){
  controller?.abort()
  voice?.stop()
  controller=voiceRun=voice=null
  queue=Promise.resolve()
}
function announce(run,character){
  if(voiceRun!==run){
    clearVoices()
    controller=new AbortController()
    voiceRun=run
  }
  const {signal}=controller
  // Royale uses complete elimination reports, separate from the upbeat
  // fighter introductions. Leave time for a double KO without overlapping.
  const deadline=ac.currentTime+4
  queue=queue.then(async()=>{
    if(signal.aborted||ac.currentTime>deadline)return
    const response=await fetch('/announcer/royale/'+encodeURIComponent(character)+'.mp3',{signal})
    if(!response.ok)return
    const buffer=await ac.decodeAudioData(await response.arrayBuffer())
    if(signal.aborted||ac.currentTime>deadline)return
    const source=voice=ac.createBufferSource()
    source.buffer=buffer
    const level=ac.createGain()
    level.gain.value=.85
    source.connect(level).connect(ac.destination)
    return new Promise(resolve=>{
      source.onended=()=>{if(voice===source)voice=null;resolve()}
      source.start()
    })
  }).catch(()=>{}) // A missing recording still has its on-screen callout.
}
export function music(run){
  if(!enabled||voiceRun!==run)clearVoices()
  const id=enabled && arcadeTrack(run)
  if(arenaAudio&&(!enabled||run?.game.id!=='wrestling')){arenaAudio.stop();arenaAudio=null}
  if(royaleAudio&&(!enabled||run?.game.id!=='royale'||run.done)){
    royaleAudio.stop();royaleAudio=null
  }
  if(id==='arcade-kart')motor??=createMotor(ac)
  else if(motor){motor.stop();motor=null}
  const track=id && tracks.find(t=>t.id===id)
  if(!track){bed.pause();return}
  bed.loop=!run.done
  bed.volume=run.done ? .4 : .23
  if(currentTrack!==track){
    currentTrack=track
    bed.src=track.file
  }
  bed.play().catch(()=>{})
}
function tone(freq,duration,slide=1,kind='sine',vol=.1){
  if(!enabled||!ac||!Number.isFinite(freq)||freq<=0)return
  const t=ac.currentTime,osc=ac.createOscillator(),v=ac.createGain()
  osc.type=kind
  osc.frequency.setValueAtTime(freq,t)
  osc.frequency.exponentialRampToValueAtTime(freq*slide,t+duration)
  v.gain.setValueAtTime(.0001,t)
  v.gain.exponentialRampToValueAtTime(vol,t+.007)
  v.gain.exponentialRampToValueAtTime(.0001,t+duration)
  osc.connect(v).connect(ac.destination);osc.start(t);osc.stop(t+duration+.01)
}
export function playEvents(events,run,me){
  if(!enabled)return
  if(run?.game.id==='wrestling'&&events.length){
    arenaAudio??=ringSound(ac)
    if(arenaAudio){arenaAudio.play(events);return}
  }
  if(run?.game.id==='royale'&&events.length){
    for(const e of events)if(e.type==='down'&&e.by===me&&me>=0)announce(run,e.character)
    if(run.done)return
    royaleAudio??=createRoyaleAudio(ac)
    royaleAudio.play(events,run.state.players[me],me)
    return
  }
  for(const e of events.slice(0,6)){
    if(e.type==='special'&&enabled&&faces.has(e.comic))effects.preview(faces.get(e.comic).f)
    else if(e.type==='bump')tone(126,.12,.24,'triangle',.18)
    else if(e.frequency)tone(e.frequency,.36,1,'triangle',.22)
    else if(/slam|hit|punch|splat|jab|crash|boom|throw/i.test(e.type))tone(189,.23,.17,'triangle',.29)
    else if(/note|pin|goal|score|bell|win|pickup|finish|ko|coin|bonus/i.test(e.type))tone(890,.34,1.4)
    else if(/jump|dash|boost|roll|bounce|escape/i.test(e.type))tone(233,.16,2,'triangle')
  }
}
