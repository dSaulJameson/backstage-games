import {loadRoster} from '../art.js'
import { keyboard, keyLabel } from '../keyboard.js'
import { createDuel, stepDuel, canBreakCombo, stanceGap } from './duel.js'
import { createEffects } from '../sfx.js'
import { music, mixEffects } from '../music.js'

const $=id=>document.getElementById(id)
const $$=q=>Array.from(document.querySelectorAll(q))
const roster=await loadRoster()
const cast=new Map(roster.map(f=>[f.id,f]))
const names=Object.fromEntries(roster.map(f=>[f.id,f.name]))
const moves=Object.fromEntries(roster.map(f=>[f.id,f.move.name]))
const jay=roster[0].id,luis=roster[1].id
const rivals=$$('.rival')
const modes=['cpu','local','online']
const sides=$$('.side')
const url=new URL(location.href)
const choice=(key,fallback)=>cast.has(url.searchParams.get(key))?url.searchParams.get(key):fallback
let first=choice('fighter',jay),second=choice('opponent',luis),editing=0
let mode=url.searchParams.has('duel')?'online':'cpu', state=null, demo=null
let socket, seat=0, lastSent=0, loading=false, run=0, renderer, loadPromise
let clock=0, prevTime=0, audio, effects, lastPhase='', notice
const buttons=['Left','Right','Jump','Block','Punch','Kick','Special']
const pads=['←','→','A','B','X','RB','Y']
const held=new Set(),touches=new Map(),taps=[0,0]
const dynamicClass=(el,name,v)=>el.classList.toggle(name,!!v)
function txt(el,text){if(el.textContent!==String(text))el.textContent=text}
function showToast(text){
  clearTimeout(notice)
  $('toast').textContent=text
  $('toast').hidden=false
  notice=setTimeout(()=>$('toast').hidden=true,3200)
}
const accents=['#2079cf','#ba393e','#6571cf','#b55390','#02847e','#bb6a26','#7544ba','#257191']
const types={dash:'Rush',blast:'Ranged',slam:'Slam',stun:'Stun',counter:'Counter',drain:'Drain'}
function artFor(f,holder,eager=false){
  const im=new Image()
  im.alt='';im.draggable=false
  im.loading=eager?'eager':'lazy'
  im.decoding='async'
  im.onerror=()=>{im.onerror=null;im.src=f.portrait}
  im.src=f.card||f.portrait
  holder.style.setProperty('--tint',accents[roster.indexOf(f)%accents.length])
  return im
}
let target=0
function mark(side){
  target=mode==='online'?0:side
  $('side1').setAttribute('aria-pressed',String(!target))
  $('side2').setAttribute('aria-pressed',String(!!target))
  $('side2').textContent=mode==='cpu'?'CPU':'P2'
  $('side2').disabled=mode==='online'
  for(const b of $('strip').children){
    const left=b.dataset.id===first,right=b.dataset.id===second&&mode!=='online'
    b.dataset.badge=left&&right?'VS':left?'P1':right?$('side2').textContent:''
    b.classList.toggle('one',left)
    b.classList.toggle('two',right)
    b.setAttribute('aria-pressed',String(target?right:left))
  }
}
function reveal(side){
  const tile=$('strip').querySelector('[data-id="'+(side?second:first)+'"]')
  if(tile)tile.scrollIntoView({block:'nearest',inline:'center'})
}
for(const [i,f] of roster.entries()){
  const b=document.createElement('button'), name=document.createElement('span')
  b.type='button';b.dataset.id=f.id;b.title=f.name+' · '+f.move.name
  b.setAttribute('aria-label',f.name)
  name.textContent=f.name.split(' ').at(-1)
  b.append(artFor(f,b,i<10),name)
  b.onclick=()=>{editing=target;selectFighter(f)}
  $('strip').append(b)
}
for(const side of [0,1])$('side'+(side+1)).onclick=()=>{mark(side);reveal(target)}
new ResizeObserver(()=>{if(!$('select').hidden)reveal(target)}).observe($('strip'))
for(const [id,dir] of [['prior',-1],['next',1]])$(id).onclick=()=>{
  const strip=$('strip')
  strip.scrollBy({left:strip.clientWidth*.83*dir,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
$('allFighters').onclick=()=>choose(target)
function pick(){
  mark(target)
  $('party').href='/combat?mode=party&fighter='+encodeURIComponent(first)
  for(const el of $$('[data-mode]'))el.setAttribute('aria-pressed',String(mode===el.dataset.mode))
  rivals.forEach((el,i)=>{
    const id=i?second:first, f=cast.get(id)
    const label=i?(mode==='cpu'?'CPU':mode==='local'?'P2':'Rival'):'P1'
    const button=$(i?'p2':'p1')
    button.disabled=!!i&&mode==='online'
    const open=i&&mode==='online'
    const short=f.shortName||f.name.split(' ')[0]
    const variation=[id,label].join('/')
    if(el.dataset.variation===variation)return
    el.dataset.variation=variation
    button.textContent=open?'Opponent joins':label+'  /  '+(id===jay?'Big Jay':short)
    button.setAttribute('aria-label',open?'Opponent joins':'Choose '+label+' fighter, '+f.name)
    el.querySelector('small').textContent=label
    const move=el.querySelector('p')
    move.textContent=open?'Private online match':f.move.name
    if(!open){
      const watch=document.createElement('button')
      watch.textContent=f.move.name
      watch.className='watch'
      watch.setAttribute('aria-label','Preview '+f.move.name)
      watch.onclick=e=>{e.stopPropagation();play('',i)}
      move.replaceChildren(watch)
    }
    const title=el.querySelector('h2')
    const words=f.name.split(' ')
    const start=words.splice(0,id===jay?2:1).join(' ')
    const end=document.createElement('span')
    end.textContent=open?'':words.join(' ')
    title.replaceChildren(open?'Open seat':start+' ',end)
    title.style.fontSize=f.name.length>21?'.62em':f.name.length>16?'.78em':''
    const art=el.querySelector('.cutout')
    el.dataset.id=id;el.dataset.label=label;el.dataset.open=!!open
    art.hidden=!!open
    if(!open){
      art.replaceChildren(artFor(f,art,true))
      const im=new Image()
      im.src=f.portrait;im.alt=''
      button.prepend(im)
      if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
        art.animate([{opacity:.3,translate:(i?-36:-64)+'% 0'},{opacity:1,translate:'-50% 0'}],{duration:240})
    }
  })
  $('level').hidden=mode!=='cpu'
  $('join').hidden=mode!=='online'
  $('local').hidden=mode!=='local'
  $('start').firstChild.nodeValue=mode==='online'?'Host room ':'Fight '
}
function unlock(){
  try {
    if(!audio){
      audio=new AudioContext()
      effects=createEffects(audio)
      music.unlock(audio,true)
    }
    effects.setVolume(music.muted?0:mixEffects.volume)
    if(audio.state==='suspended')audio.resume()
  } catch {/* silent play is supported */}
}
function soundIcon(){
  dynamicClass($('audio'),'off',music.muted)
  $('audio').setAttribute('aria-label',music.muted?'Enable audio':'Mute audio')
}
// Fetch just these two voices and the separator, only after a fight is requested.
const voices=new Map()
let callout
function voice(id){
  if(!audio||music.muted||!mixEffects.volume)return
  if(!voices.has(id)){
    voices.set(id,fetch('/announcer/'+id+'.mp3').then(r=>{
      if(!r.ok)throw Error(id)
      return r.arrayBuffer()
    }).then(bytes=>audio.decodeAudioData(bytes)).catch(()=>{voices.delete(id)}))
  }
  return voices.get(id)
}
function stopNames(){
  callout?.disconnect()
  callout=null
}
async function announce(players){
  stopNames()
  if(!audio||music.muted||!mixEffects.volume)return
  const bus=callout=audio.createGain()
  const clips=await Promise.all([voice(players[0].id),voice('versus'),voice(players[1].id)])
  if(callout!==bus||clips.some(c=>!c)||music.muted||state?.phase!=='intro'||state.age>32)return
  bus.gain.value=Math.min(1,mixEffects.volume*1.28)
  bus.connect(audio.destination)
  const rate=Math.max(1,clips.reduce((sum,c)=>sum+c.duration,0)/((174-state.age)/60))
  let at=audio.currentTime+.025
  for(const buffer of clips){
    const cue=audio.createBufferSource()
    cue.buffer=buffer
    cue.playbackRate.value=rate
    cue.connect(bus)
    cue.start(at)
    at+=buffer.duration/rate
  }
}
$('audio').onclick=()=>{unlock();music.setMuted(!music.muted);soundIcon();unlock()}
soundIcon()
function sound(s){
  if(!audio)return
  if(s.phase!==lastPhase){
    lastPhase=s.phase
    music.scene({phase:s.phase==='over'?'over':'fight',stage:'store',players:s.players.map(p=>({id:p.seat,fighter:p.id})),winningSide:s.winner})
  }
  const intro=s.phase==='intro'
  effects.update({code:run,phase:intro?'fight':s.phase,intro:intro?(180-s.age)/60:0,time:s.seconds,
    draw:s.winner===-1,players:s.players.map(p=>({...p,x:640+p.x*95,y:600-p.y*100,fighter:p.id,action:p.action==='punch'?'attack':p.action})),
    effects:s.events.map(e=>({kind:e.type==='parry'||e.type==='tech'||e.type==='burst'?'perfect':e.type==='grab'?'block':e.type,owner:e.id,x:640+e.x*95,progress:e.age/45,strike:e.move}))},
    null,id=>cast.get(id))
}

function bindings(){
  const tbody=$('manual').querySelector('tbody')
  tbody.replaceChildren()
  const keys=keyboard.combat.map(keyLabel)
  const guide=[]
  buttons.forEach((action,i)=>{
    const row=tbody.insertRow()
    for(const cell of [action,keys[i],keys[i+7],pads[i]])row.insertCell().textContent=cell
    const label=document.createElement('span')
    const k=document.createElement('b')
    k.textContent=keys[i]
    label.append(k,' '+action)
    guide.push(label)
  })
  const row=tbody.insertRow()
  for(const value of ['Throw / Escape',keys[4]+' + '+keys[5],keys[11]+' + '+keys[12],'X + RB'])row.insertCell().textContent=value
  const escape=tbody.insertRow()
  for(const value of ['Break combo',keys[3]+' + '+keys[6],keys[10]+' + '+keys[13],'↓ + Y'])escape.insertCell().textContent=value
  $('guide').replaceChildren(...guide)
}
bindings()
window.addEventListener('keymapchange',bindings)
function selectFighter(f){
  if(editing)second=f.id
  else first=f.id
  const inGallery=$('cast').open
  if(inGallery)$('cast').close()
  target=editing
  pick()
  if(inGallery)reveal(editing)
}
let highlighted
function describe(f){
  highlighted=f
  $('featured').onerror=()=>{$('featured').onerror=null;$('featured').src=f.portrait}
  $('featured').src=f.card||f.portrait
  $('featured').parentElement.style.setProperty('--tint',accents[roster.indexOf(f)%accents.length])
  $('stageName').textContent=f.name
  $('role').textContent=types[f.move.kind]||'Special'
  $('confirmPick').textContent='Select '+(f.shortName||f.name)
  $('bio').firstElementChild.textContent=f.move.name
  $('bio').lastElementChild.textContent=f.move.description
}
$('confirmPick').onclick=()=>{if(highlighted)selectFighter(highlighted)}
const fold=value=>value.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')
function filter(){
  const q=fold($('search').value)
  const list=roster.filter(f=>fold(f.name+' '+f.move.name+' '+types[f.move.kind]).includes(q))
  $('showing').textContent=list.length+' / '+roster.length
  $('shuffle').disabled=$('confirmPick').disabled=!list.length
  $('cast').classList.toggle('empty',!list.length)
  $('shuffle').onclick=()=>{if(list.length)selectFighter(list[Math.floor(Math.random()*list.length)])}
  $('roster').replaceChildren(...list.map(f=>{
    const b=document.createElement('button'),name=document.createElement('span')
    b.type='button';b.dataset.fighter=f.id
    b.setAttribute('aria-pressed',String(f.id===(editing?second:first)))
    name.textContent=f.name
    b.append(artFor(f,b),name)
    b.onfocus=b.onpointerenter=()=>describe(f)
    b.onclick=()=>selectFighter(f)
    return b
  }))
  $('roster').scrollTop=0
  if(list.length)describe(list.find(f=>f.id===(editing?second:first))||list[0])
  else{highlighted=null;$('bio').firstElementChild.textContent='No matches';$('bio').lastElementChild.textContent='Try a name, special or fighting style.'}
}
function choose(i){
  if(i&&mode==='online')return
  editing=i
  $('pickTitle').textContent=i?mode==='cpu'?'CPU fighter':'Player 2':'Player 1'
  $('search').value=''
  filter()
  $('cast').showModal()
  $('roster').querySelector('[aria-pressed=true]')?.focus()
}
for(const [i,rival] of rivals.entries()){
  rival.onclick=$(i?'p2':'p1').onclick=()=>choose(i)
}
$('cast').onkeydown=e=>{
  const nodes=$$('#roster button')
  if(!nodes.length)return
  if(e.target===$('search')&&e.key==='Enter'){nodes[0].click();e.preventDefault();return}
  if(e.key.startsWith('Arrow')&&(e.target!==$('search')||e.key==='ArrowDown')){
    e.preventDefault()
    moveFocus(nodes,e.key.slice(5))
  }
}
function moveFocus(nodes,key){
  const cols=getComputedStyle($('roster')).gridTemplateColumns.split(' ').length
  const i=nodes.indexOf(document.activeElement)
  const delta={Left:-1,Right:1,Up:-cols,Down:cols}[key]
  nodes[i<0?0:(i+delta+nodes.length)%nodes.length]?.focus()
}
$('cancelPick').onclick=()=>$('cast').close()
$('search').oninput=filter
for(const el of $$('[data-mode]'))el.onclick=()=>{mode=el.dataset.mode;pick()}
$('help').onclick=()=>$('manual').showModal()
$('close').onclick=()=>$('manual').close()
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await $('arena').requestFullscreen()
  }catch{showToast('Fullscreen unavailable on this browser.')}
}
pick()

function dialog(title,message,choices){
  txt($('headline'),title)
  txt($('message'),message)
  $('actions').replaceChildren(...choices.map(([label,fn],i)=>{
    const btn=document.createElement('button')
    if(!i)btn.className='primary'
    btn.textContent=label
    btn.onclick=fn
    return btn
  }))
  if(!$('prompt').open)$('prompt').showModal()
  $('actions').firstChild?.focus()
}
function menu(){
  encore=false
  stopNames()
  run++
  const watching=demo!==null
  demo=null
  state=pendingState=null
  lastPhase=''
  held.clear();touches.clear();taps.fill(0)
  socket?.close()
  socket=null
  loading=false
  $('prompt').close()
  $('select').hidden=false
  $('arena').hidden=true
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  if(audio)music.scene(null)
  if(!watching)history.replaceState(null,'','/combat')
  $('start').focus({preventScroll:true})
}
$('leave').onclick=()=>{
  if(demo!==null)return menu()
  clearInput()
  if(!socket)paused=true
  dialog('Leave fight?',socket?'Leaving ends this match for both players.':'You’ll lose this match’s progress.',[
    ['Resume',resume],['Exit to menu',menu]])
}
function resume(){paused=false;prevTime=performance.now();$('prompt').close()}
$('prompt').oncancel=e=>{
  e.preventDefault()
  if(state&&state.phase!=='over')resume()
  else menu()
}
let paused=false
function assets(){
  if(!loadPromise)loadPromise=import('./arena.js').then(m=>m.setupArena($('world')))
  return loadPromise
}
async function play(code='',preview=null){
  if(loading)return
  unlock()
  if(preview===null){voice(first);voice('versus');if(mode!=='online')voice(second)}
  loading=true
  const attempt=++run
  dialog('The Comedy Store','Loading the stage and both fighters…',[['Cancel',menu]])
  try {
    renderer=await assets()
    if(attempt!==run)return
    demo=preview
    if(demo!==null)await begin(rehearsal(),demo)
    else if(mode==='online')connect(code)
    else await begin(createDuel({roster,first,second,cpu:mode==='cpu',difficulty:$('difficulty').value,seed:Math.floor(Math.random()*1e9)}),0)
  } catch(e) {
    if(attempt!==run)return
    console.error(e)
    loadPromise=null
    dialog('Stage unavailable','This match needs WebGL 2. Room matches also support devices without 3D acceleration.',[
      ['Try again',()=>{loading=false;play(code,preview)}],['Room setup',()=>$('party').click()],['Back',menu]])
  }
}
// Run the actual simulation, arranging the rival inside the move's range.
// Counter moves need a timed punch from the opponent.
function rehearsal(){
  const s=createDuel({roster,first,second,cpu:false})
  while(s.phase==='intro')stepDuel(s)
  const actor=s.players[demo]
  const gap=Math.max(stanceGap(...s.players),actor.kind==='counter'?1.24:actor.kind==='dash'?3.6:Math.min(4,actor.reach*.86))
  s.players[0].x=-gap/2;s.players[1].x=gap/2
  s.age=30
  return s
}
function demoInput(){
  const masks=[0,0]
  if(state.age===46&&!state.cinematic){
    masks[demo]=64
    if(state.players[demo].kind==='counter')masks[1-demo]=16
  }
  return masks
}
let encore=false
let pendingState
async function begin(next,player){
  const attempt=run
  if(next.phase==='intro')next.players.forEach(p=>voice(p.id))
  pendingState=next
  await renderer.prepare(next.players)
  if(attempt!==run)return
  next=pendingState
  pendingState=null
  $('prompt').close()
  loading=paused=false
  seat=player
  state=next
  if(state.phase==='intro')announce(next.players)
  const panel=$('signature').querySelector('aside')
  panel.replaceChildren(...next.players.map(p=>artFor(cast.get(p.id),panel,true)))
  const ink=$('rivalInk')
  ink.replaceChildren(...next.players.map(p=>artFor(cast.get(p.id),ink,true)))
  const spans=$$('#bill span')
  next.players.forEach((p,i)=>{
    spans[i].textContent=names[p.id]
    spans[i].style.fontSize=names[p.id].length>17?'.69em':''
  })
  $('arena').classList.toggle('demo',demo!==null)
  txt($('leave'),demo!==null?'Back to fighters':'Menu')
  txt($('demoLabel'),demo===null?'':moves[next.players[demo].id])
  lastPhase=''
  prevTime=performance.now()
  clock=lastSent=0
  taps.fill(0);held.clear();touches.clear()
  $('select').hidden=true
  $('arena').hidden=false
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
  sides.forEach((el,i)=>{
    const p=next.players[i]
    const who=socket?(i===seat?'YOU':'RIVAL'):i===0?'P1':mode==='cpu'?'CPU':'P2'
    el.dataset.id=p.id
    el.innerHTML='<div class="name"><strong>'+names[p.id]+'</strong><small>'+who+'</small><i></i><i></i></div><div class="health"><div></div><b></b></div><div class="power"><b></b></div><div class="tag"></div>'
    const badge=document.createElement('div')
    badge.className='mug'
    badge.append(artFor(cast.get(p.id),badge,true))
    el.prepend(badge)
  })
  render()
}
function connect(code){
  const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/duel-ws')
  const send=msg=>ws.send(JSON.stringify(msg))
  const timeout=setTimeout(()=>{if(!state&&socket===ws){menu();showToast('Could not reach the match server.')}},12000)
  ws.onopen=()=>{if(socket===ws)send(code?{type:'join',code,first}:{type:'create',first})}
  ws.onmessage=e=>{
    if(socket!==ws)return
    clearTimeout(timeout)
    const m=JSON.parse(e.data)
    if(m.type==='invite'){
      const link=location.origin+'/combat?duel='+m.code
      dialog('Room '+m.code,'Share the code or send a link. Your opponent picks their own fighter.',[
        ['Copy invite',async()=>{
          try{await navigator.clipboard.writeText(link);txt($('actions').firstChild,'Copied!')}
          catch{txt($('message'),link)}
        }],['Cancel',menu]])
    }else if(m.type==='start'){
      dialog('The Comedy Store','Loading both fighters…',[['Cancel',menu]])
      begin(m.state,m.seat).catch(()=>{if(socket===ws){menu();showToast('Could not load fighter art.')}})
    }
    else if(m.type==='frame'){if(pendingState)pendingState=m.state;else state=m.state}
    else if(m.type==='challenge')txt($('message'),'Your opponent wants a rematch.')
    else if(m.type==='left'||m.type==='error'){menu();showToast(m.message||'Your opponent left the room.')}
  }
  ws.onclose=()=>{clearTimeout(timeout);if(socket===ws){menu();showToast('Connection lost. Open a new room to play again.')}}
}
$('start').onclick=()=>play()
$('join').onsubmit=e=>{e.preventDefault();play($('code').value.trim().toUpperCase())}
if(mode==='online'){
  $('code').value=(url.searchParams.get('duel')||'').toUpperCase().slice(0,5)
  $('join').querySelector('button').focus()
}
function rematch(){
  encore=true
  if(socket?.readyState===1){
    socket.send(JSON.stringify({type:'rematch'}))
    dialog('Rematch','Waiting for the other player…',[['Menu',menu]])
  }else play()
}
function render(){
  const s=state
  const insert=renderer(s,performance.now()/1000,encore)
  dynamicClass($('arena'),'macro',!!insert)
  sound(s)
  txt($('round'),'R '+s.round)
  txt($('seconds'),s.seconds)
  for(const [i,p] of s.players.entries()){
    const side=sides[i]
    const health=side.querySelector('.health')
    health.style.setProperty('--life',p.hp/250)
    dynamicClass(side,'critical',p.hp<=50)
    side.querySelectorAll('i').forEach((v,n)=>dynamicClass(v,'lit',n<p.wins))
    const power=side.querySelector('.power')
    power.style.setProperty('--energy',p.energy/100)
    dynamicClass(power,'ready',p.energy>=40)
    const guard=s.events.find(e=>e.type==='parry'&&e.seat===i&&e.age<30)
    const available=canBreakCombo(s,p)
    dynamicClass(side,'escape',available)
    txt(side.querySelector('.tag'),available?'Break • Block + Special':guard?'Perfect parry':p.combo>1?p.combo+' hit combo':p.energy>=40?'Special ready':'')
  }
  const scene=s.cinematic
  const panel=$('signature')
  panel.hidden=!scene
  if(scene){
    const p=s.players[scene.seat]
    panel.dataset.seat=scene.seat
    panel.dataset.direction=p.dir>0?'right':'left'
    panel.dataset.kind=p.kind
    panel.style.setProperty('--u',scene.age/32)
    txt(panel.querySelector('small'),names[p.id])
    txt(panel.querySelector('strong'),moves[p.id])
  }
  const cast=!scene&&s.players.find(p=>p.action==='special'&&p.progress<.68)
  txt($('shout'),cast?moves[cast.id]:'')
  $('shout').dataset.id=cast?.id||''
  let banner=''
  const bill=$('bill')
  bill.hidden=s.phase!=='intro'||s.round!==1||s.age>=146
  if(!bill.hidden)bill.dataset.focus=s.age<64?'left':s.age<120?'right':'both'
  const ink=$('rivalInk')
  ink.hidden=!!insert||bill.hidden||s.age>=120
  if(!ink.hidden){
    ink.dataset.focus=bill.dataset.focus
    ink.style.setProperty('--beat',Math.min(1,(s.age%64)/55))
  }
  const strike=s.events.findLast(e=>e.type==='hit'&&e.age<32&&(e.combo>1||e.move==='special'||e.move==='throw'))
  const combo=$('combo')
  const burst=s.events.findLast(e=>e.type==='burst'&&e.age<28)
  combo.hidden=!strike||!!scene||!!burst||s.phase!=='fight'
  if(!combo.hidden){
    combo.dataset.side=strike.seat
    txt(combo.firstElementChild,strike.combo>1?strike.combo+' HITS':strike.damage+' DMG')
    txt(combo.lastElementChild,strike.combo>1?strike.damage+' DAMAGE':strike.move==='throw'?'SLAM':strike.damage>=35?'HEAVY HIT':'SPECIAL')
    if(combo.dataset.event!==String(strike.id)){
      combo.dataset.event=strike.id
      if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
        combo.animate([{scale:'1.42',opacity:.4},{scale:'1',opacity:1}],{duration:164})
    }
  }
  if(s.phase==='intro'){
    if(s.age<62)banner=names[s.players[0].id]
    else if(s.age<120)banner=names[s.players[1].id]
    else banner='Round '+s.round
  }else if(s.phase==='fight'&&s.age<29)banner='Fight!'
  else if(s.phase==='over'||s.phase==='between'){
    banner=s.age<63?(s.seconds?'K.O.':'Time!'):s.winner<0?'Draw':names[s.players[s.winner].id]+' wins'
    if(s.phase==='over'&&s.age>=136&&!$('prompt').open){
      const score=s.players.map(p=>p.wins).join(' – ')
      dialog(names[s.players[s.winner].id]+' wins','Final score  '+score+'   •   The Comedy Store',[
        ['Rematch',rematch],['Fighter select',menu]])
    }
  }
  if(s.phase==='fight'&&s.events.some(e=>e.type==='tech'&&e.age<22))banner='Escape!'
  if(burst&&s.phase==='fight')banner='Combo break!'
  dynamicClass($('big'),'break',burst)
  if(!bill.hidden)banner=names[s.players[0].id]+' versus '+names[s.players[1].id]
  $('big').hidden=!bill.hidden
  if(scene)banner=''
  const big=$('big')
  dynamicClass(big,'intro',s.phase==='intro'&&s.age<120||s.phase==='between'&&s.age>=63)
  if(big.textContent!==banner){
    txt(big,banner)
    if(banner&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
      big.animate([{scale:'1.5',opacity:0},{scale:'1',opacity:1}],{duration:165,easing:'ease-out'})
  }
}

const keys=()=>keyboard.combat
function keyboardEvent(e){
  const down=e.type==='keydown'
  if(down&&e.code==='Escape'&&state&&!$('prompt').open){
    e.preventDefault();$('leave').click();return
  }
  if(!state||$('prompt').open||e.metaKey||e.ctrlKey||e.altKey)return
  const i=keys().indexOf(e.code)
  if(i<0||i>=7&&mode!=='local')return
  e.preventDefault()
  if(down){
    if(!e.repeat)taps[Math.floor(i/7)]|=1<<(i%7)
    held.add(e.code)
  }else held.delete(e.code)
  if(socket)publish(inputs())
}
window.addEventListener('keydown',keyboardEvent)
window.addEventListener('keyup',keyboardEvent)
function clearInput(){
  held.clear();touches.clear();taps.fill(0)
  if(socket)publish([0,0])
}
window.addEventListener('blur',clearInput)
document.addEventListener('visibilitychange',clearInput)
for(const btn of $$('[data-bit]')){
  btn.onpointerdown=e=>{
    e.preventDefault();btn.setPointerCapture(e.pointerId)
    taps[0]|=+btn.dataset.bit
    touches.set(e.pointerId,+btn.dataset.bit)
  }
  btn.onlostpointercapture=btn.onpointercancel=btn.onpointerup=e=>touches.delete(e.pointerId)
}
function controllers(){
  try{return Array.from(navigator.getGamepads?.()||[]).filter(Boolean)}
  catch{return []}
}
function inputs(){
  const result=taps.slice()
  taps.fill(0)
  for(const code of held){
    const i=keys().indexOf(code)
    if(i>=0)result[Math.floor(i/7)]|=1<<(i%7)
  }
  for(const bit of touches.values())result[0]|=bit
  controllers().slice(0,2).forEach((pad,i)=>{
    for(const [j,b] of [14,15,0,1,2,5,3].entries())if(pad.buttons[b]?.pressed)result[i]|=1<<j
    if(pad.axes[0]<-.45)result[i]|=1
    if(pad.axes[0]>.45)result[i]|=2
  })
  return result
}
function publish(masks){
  const mask=masks[0]
  if(socket?.readyState===1&&state&&mask!==lastSent){
    lastSent=mask
    socket.send(JSON.stringify({type:'input',mask}))
  }
}
let previousButtons=[]
function navigate(){
  const p=controllers()[0]
  if(!p)return
  const current=p.buttons.map(b=>b.pressed)
  current[14]||=p.axes[0]<-.55
  current[15]||=p.axes[0]>.55
  const tapped=n=>current[n]&&!previousButtons[n]
  const dialogOpen=document.querySelector('dialog[open]')
  if(dialogOpen===$('cast')){
    const buttons=$$('#roster button')
    for(const [i,key] of ['Up','Down','Left','Right'].entries())if(tapped(12+i))moveFocus(buttons,key)
    if(tapped(0)&&buttons.includes(document.activeElement))document.activeElement.click()
    if(tapped(1))dialogOpen.close()
    if(tapped(3))$('shuffle').click()
  }else if(dialogOpen){
    const list=Array.from(dialogOpen.querySelectorAll('button'))
    const idx=list.indexOf(document.activeElement)
    if(tapped(14)||tapped(15))list[(idx+(tapped(14)?-1:1)+list.length)%list.length]?.focus()
    if(tapped(0)&&list.includes(document.activeElement))document.activeElement.click()
    if(tapped(1))dialogOpen.id==='manual'?dialogOpen.close():menu()
  }else if(!state){
    if(tapped(14)||tapped(15))first=roster[(roster.indexOf(cast.get(first))+(tapped(14)?-1:1)+roster.length)%roster.length].id
    if(tapped(2))choose(0)
    if(tapped(1))choose(1)
    if(tapped(4)||tapped(5))mode=modes[(modes.indexOf(mode)+(tapped(4)?2:1))%3]
    if(tapped(12)||tapped(13))$('difficulty').selectedIndex=($('difficulty').selectedIndex+(tapped(12)?2:1))%3
    if(tapped(0)||tapped(9)){
      if(mode==='online'&&$('code').value.trim())$('join').requestSubmit()
      else $('start').click()
    }
    if(tapped(3))$('help').click()
    if(current.some((_,n)=>tapped(n)))pick()
  }else if(tapped(9))$('leave').click()
  previousButtons=current
}
function tick(now){
  requestAnimationFrame(tick)
  navigate()
  if(!state||paused||state.phase==='over'&&$('prompt').open)return
  if(socket){
    publish($('prompt').open?[0,0]:inputs())
  }else{
    clock+=Math.min(100,now-prevTime)*(demo!==null?.66:1)
    while(clock>=1000/60){
      if(demo!==null&&state.age>155)state=rehearsal()
      stepDuel(state,demo!==null?demoInput():inputs())
      clock-=1000/60
    }
  }
  prevTime=now
  render()
}
requestAnimationFrame(tick)
window.addEventListener('pagehide',()=>{stopNames();socket?.close()})
