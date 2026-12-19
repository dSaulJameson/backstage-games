import {catalog} from './catalog.js'
import {Session,supports} from './session.js'
import {graphics,draw,still,preload,preloadPoses,previewFighters,audioToggle,music,playEvents} from './presentation.js'
import {backdrops} from './minis/graphics.js'
import {controls} from './input.js'
import {keyboard,keyLabel} from '../keyboard.js'
import {pending} from './home.js'
import {features,label} from './covers.js'
const $=id=>document.getElementById(id)
const roster=await (await fetch('/roster.json')).json()
const byId=new Map(roster.map(f=>[f.id,f]))
const gfx=graphics($('field'),roster)
let pick=byId.get(localStorage.getItem('comicPick'))||roster[0]
let socket,room,game,run,editing,notification,busy=false
const send=packet=>{if(socket?.readyState===1)socket.send(JSON.stringify(packet))}
const clearInput=controls(()=>!!run&&!run.done,value=>send({type:'input',value}))
function element(tag,text){
  const node=document.createElement(tag)
  if(text!=null)node.textContent=text
  return node
}
function photo(f){
  const im=new Image()
  im.decoding='async'
  im.src=f.card;im.alt=''
  return im
}
function notify(text){
  clearTimeout(notification)
  $('notice').textContent=text;$('notice').hidden=false
  notification=setTimeout(()=>$('notice').hidden=true,4200)
}
function screen(name){
  for(const id of ['library','setup','play'])$(id).hidden=id!==name
  $('exit').hidden=!room
  $('back').hidden=!!room
  window.scrollTo(0,0)
}
function choose(seat=null){
  editing=seat
  $('search').value=''
  showRoster()
  $('picker').showModal()
  $('search').focus()
}
function showRoster(){
  const q=$('search').value.trim().toLowerCase()
  const matches=roster.filter(f=>f.name.toLowerCase().includes(q))
  $('faces').replaceChildren(...matches.map(f=>{
    const btn=element('button',f.name)
    btn.prepend(photo(f))
    btn.firstChild.loading='lazy'
    btn.onclick=()=>{
      if(editing===null||editing===room?.me){
        pick=f
        localStorage.setItem('comicPick',f.id)
        showMyCard()
      }
      if(room)send({type:'pick',seat:editing,character:f.id})
      $('picker').close()
    }
    return btn
  }))
  if(!matches.length)$('faces').append('No matches')
}
function showMyCard(){
  const btn=element('button',pick.name)
  btn.prepend(photo(pick))
  btn.onclick=()=>choose()
  $('myCard').replaceChildren(btn)
}
$('search').oninput=showRoster
$('close').onclick=()=>$('picker').close()
// Canvas stills are drawn on demand once portraits are ready. The library
// itself shows home.js's pregenerated thumbnails, so nothing waits on them.
const covers=new Map(),indexOf=new Map([...catalog.keys()].map((id,i)=>[id,i]))
function ready(item,index=indexOf.get(item.id)){
  const stage=item.id==='hecklers'?'cellar':backdrops[item.id]
  return preload(previewFighters(item,roster,index),stage?[stage]:[])
}
function cover(item){
  if(!covers.has(item.id))covers.set(item.id,still(item,roster,indexOf.get(item.id)))
  return covers.get(item.id)
}
function library(){
  if(!$('features').childElementCount){
    const link=element('a')
    link.href='/combat';link.className='poster duel'
    const image=new Image()
    image.src='/previews/combat2.webp';image.alt=''
    link.append(image,element('b','Comedy Combat'),element('small','1–4 PLAYERS'))
    $('features').append(link)
  }
  for(const button of document.querySelectorAll('.poster[data-game]'))if(!catalog.has(button.dataset.game))button.remove()
  for(const item of catalog.values()){
    let button=document.querySelector('.poster[data-game="'+item.id+'"]')
    if(!button){
      // A game newer than the generated thumbnails: paint its still when ready.
      button=element('button')
      button.className='poster'
      const frame=element('canvas');frame.width=16;frame.height=9
      button.append(frame,element('b',item.name),element('small',label(item)))
      ready(item).then(()=>frame.replaceWith(cover(item)))
      const look=features[item.id]
      if(look){
        const img=photo(byId.get(look[1])??roster[0])
        img.className='cover'
        button.style.setProperty('--tone',look[2])
        button.append(img)
      }
      button.dataset.game=item.id
      $(look?'features':'minis').append(button)
    }
    button.onclick=()=>configure(item)
  }
}
function howTo(item){
  return item.howTo.map(line=>matchMedia('(pointer:coarse)').matches?line:
    line.replace(/\b[ABC]\b(?= (?:to |for |when |beside |grabs |releases |while |on |at |reverses |repeatedly |super |fast!|= )|[).!,:])/g,
      key=>keyLabel(keyboard.arcade[4+'ABC'.indexOf(key)])))
}
function guide(item){
  const [left,right,up,down,a,b,c]=keyboard.arcade.map(keyLabel)
  const move=[left,right,up,down].join(' ')
  const keys={move:move==='← → ↑ ↓'?'Arrows':move,a,b,c}
  return Object.entries(item.controls).map(([key,value])=>{
    const label=element('span')
    const pad={move:'D-pad',a:'A',b:'B',c:'C'}
    const hint=matchMedia('(pointer:coarse)').matches?pad[key]:keys[key]
    label.append(element('kbd',hint),' '+value)
    return label
  })
}
const coursePicker=element('select')
const courseLabel=element('label','Track ')
coursePicker.id='course'
courseLabel.append(coursePicker)
courseLabel.id='courseLabel'
// Keep the poster on small screens where the live setup still is hidden.
const wide=matchMedia('(min-width:831px)')
wide.onchange=()=>{
  if(!wide.matches||$('setup').hidden||!game)return
  if(game.courses)previewTrack()
  else previewGame(game)
}
function previewTrack(){
  const id=coursePicker.value
  const key=game.id+'/'+id
  const show=()=>{
    if(game?.id!==key.split('/')[0]||coursePicker.value!==id)return
    if(!covers.has(key))covers.set(key,still(game,roster,1,id))
    $('shot').replaceChildren(covers.get(key))
  }
  if(covers.has(key))show()
  else{
    const preview=new Image()
    preview.src='/previews/kart.webp';preview.alt=''
    $('shot').replaceChildren(preview)
    if(wide.matches)ready(game,1).then(show)
  }
}
coursePicker.onchange=()=>{
  if(room)send({type:'course',course:coursePicker.value})
  else previewTrack()
}
$('countLabel').before(courseLabel)
function updateGuide(){
  if(!game)return
  $('description').replaceChildren(...[game.blurb,...howTo(game)].map(t=>element('span',t+' ')))
  $('instructions').replaceChildren(...guide(game))
  if(run)showGameKeys()
}
window.addEventListener('keymapchange',updateGuide)
function previewGame(item){
  const show=()=>{
    if(game!==item)return
    const still=cover(item),shot=still.cloneNode()
    shot.getContext('2d').drawImage(still,0,0)
    $('shot').replaceChildren(shot)
  }
  if(covers.has(item.id))show()
  else{
    const preview=new Image()
    preview.src='/previews/'+item.id+'.webp';preview.alt=''
    $('shot').replaceChildren(preview)
    if(wide.matches)ready(item).then(show)
  }
}
function configure(item){
  game=item
  courseLabel.hidden=!game.courses
  if(game.courses){
    coursePicker.replaceChildren(...Object.entries(game.courses).map(([id,t])=>new Option(t.name,id)))
    if(room)coursePicker.value=room.course
    coursePicker.disabled=!!room&&!room.host
    previewTrack()
  }else previewGame(item)
  $('title').textContent=game.name
  updateGuide()
  const seats=[1,2,3,4].filter(n=>supports(game,n))
  $('count').replaceChildren(...seats.map(n=>new Option(n===1?'Solo':n+' players',n)))
  $('count').value=game.id==='hecklers'?1:game.id==='wrestling'?2:seats.at(-1)
  $('countLabel').hidden=$('myCard').hidden=!!room
  $('room').hidden=!room
  $('lineup').textContent=room?'The lineup':'Pick your comic'
  $('seats').replaceChildren()
  showMyCard()
  $('hint').textContent='Start solo against CPUs or invite friends before the game.'
  if(item.id==='hecklers')$('hint').textContent='Go solo or choose more seats for friends and CPU teammates.'
  if(item.id==='kart')$('hint').textContent='Choose Solo for a time trial or add seats for rivals. Friends can replace CPUs.'
  $('action').textContent='Create room'
  $('action').disabled=false
  screen('setup')
}
function lobby(info){
  if($('picker').open&&!info.seats[editing]?.isBot&&editing!==info.me)$('picker').close()
  room=info
  if(!['kart','wrestling','hecklers'].includes(info.id))preloadPoses(info.seats.map(s=>byId.get(s.character)))
  preload(info.seats.map(s=>byId.get(s.character)),[]).then(ok=>{
    if(!ok&&room===info)notify('Some portraits could not load.')
  })
  run=null;music(null)
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  configure(catalog.get(info.id))
  $('roomCode').textContent=info.code
  $('action').disabled=!info.host
  $('action').textContent=info.host?'Start game':'Waiting for host'
  $('hint').textContent=info.host?'Friends replace CPUs when they join. Pick a name to change a comic.':'Pick your name to switch comics.'
  info.seats.forEach(({character,isBot,skill},i)=>{
    const row=element('div');row.className='slot'
    const f=byId.get(character),btn=element('button'),name=element('div')
    name.append(element('span','P'+(i+1)+(isBot?' · CPU':info.me===i?' · You':'')),f.name)
    if(info.id==='hecklers')name.append(element('span',f.move.name))
    btn.append(photo(f),name)
    btn.disabled=i!==info.me&&!(info.host&&isBot)
    btn.onclick=()=>choose(i)
    row.append(btn)
    if(isBot){
      const select=element('select')
      select.setAttribute('aria-label','P'+(i+1)+' CPU difficulty')
      select.append(new Option('Easy',.25),new Option('Normal',.62),new Option('Hard',.92))
      select.value=skill
      select.disabled=!info.host
      select.onchange=()=>send({type:'pick',seat:i,skill:+select.value})
      row.append(select)
    }
    $('seats').append(row)
  })
}
function connect(command){
  if(busy||room)return
  busy=true
  const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arcade-ws')
  ws.onopen=()=>send({...command,character:pick.id})
  ws.onmessage=event=>{
    if(socket!==ws)return
    busy=false
    const m=JSON.parse(event.data)
    if(Array.isArray(m)){
      if(!run||run.done)return
      const old=run.game
      const events=run.advance(m)
      if(old!==run.game)gameChanged()
      if(events.length){
        run.game.onEvents?.(gfx,events)
        playEvents(events)
      }
      if(run.intro===1)playEvents([{type:'bell'}])
      return
    }
    switch(m.type){
      case 'lobby':lobby(m);break
      case 'start':
        $('picker').close()
        run=new Session(catalog,roster,m.config)
        gfx.me=room.me
        screen('play')
        clearInput()
        gameChanged()
        break
      case 'finish':
        run.done=true
        run.state.ranking=m.ranking
        music(run)
        playEvents([{type:'win'}])
        overlay()
        break
      case 'handover':
        room.host=m.host===room.me
        $('reset').hidden=!room.host
        notify('A CPU took the open seat.')
        lastOverlay=''
        break
      case 'error':
        notify(m.message)
        if(!room){socket=null;ws.close()}
        break
    }
  }
  ws.onclose=()=>{
    if(ws!==socket)return
    leave()
    notify('Connection lost. Create or join another room.')
  }
}
function leave(){
  const old=socket
  run=room=socket=null;busy=false
  old?.close()
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  music(null)
  screen('library')
  history.replaceState(null,'','/arcade/')
}
let lastOverlay='',lastDraw=0
function showGameKeys(){
  $('keys').replaceChildren(element('strong','P'+(room.me+1)+' · '+byId.get(room.seats[room.me].character).name),...guide(run.game))
}
function gameChanged(){
  lastOverlay=''
  $('monitor').dataset.gameplay=run.game.id
  showGameKeys()
  $('reset').hidden=!room.host
  $('reset').textContent='End game'
  music(run)
  overlay()
}
function overlay(){
  const panel=$('overlay')
  const mode=run.done?'done':run.rest?'rest':run.intro?'intro':'live'
  const key=mode
  const clock=()=> 'Starting in '+Math.ceil(run.intro/60)
  if(key===lastOverlay&&mode==='intro')panel.lastChild.textContent=clock()
  if(key===lastOverlay)return
  lastOverlay=key
  panel.hidden=mode==='live'
  if(panel.hidden)return
  panel.replaceChildren()
  panel.dataset.scene=mode
  const lineup=element('div')
  lineup.className='billing'
  const seats=mode==='intro'?run.participants:run.state.ranking.filter(r=>r.place===1)
  for(const seat of seats){
    const f=byId.get(room.seats[seat.index].character)
    const entry=element('div')
    entry.style.setProperty('--seat',['#39cbff','#ff4358','#ffba28','#35d598'][seat.index])
    entry.append(photo(f),element('span','P'+(seat.index+1)+' / '+(f.shortName||f.name)))
    lineup.append(entry)
  }
  if(lineup.childElementCount)panel.append(lineup)
  if(mode==='intro'){
    panel.append(element('h2',run.game.courses?run.state.track.name:run.game.name))
    const who=run.participants[room.me]
    const team=run.game.layout==='coop'?' · '+byId.get(who.character).move.name:run.game.layout==='ffa'?'':run.game.layout==='2v2'?' · Team '+(who.team+1):who.team?' · Trio':' · Solo'
    panel.append(element('strong','P'+(room.me+1)+' · '+byId.get(who.character).name+team))
    panel.append(...howTo(run.game).map(h=>element('p',h)))
    panel.append(element('strong',clock()))
  }else{
    const coop=run.game.layout==='coop'
    panel.append(element('h2',coop?(run.state.win?'Showtime!':'Show cancelled'):mode==='done'?'Final results':'Back to the tour'))
    if(coop)panel.append(element('strong','Club '+(run.state.stop+1)+' of 5 · '+run.state.ranking.reduce((n,r)=>n+run.state.players[r.index].points,0)+' team points'))
    for(const r of run.state.ranking){
      const seat=room.seats[r.index]
      const name=byId.get(seat.character).name
      panel.append(element('p',(coop?'':r.place+'.  ')+'P'+(r.index+1)+'  '+name+(r.stat?' · '+r.stat:'')))
    }
    if(mode==='done'){
      $('reset').textContent='Back to room'
      if(room.host){
        const btn=element('button','Back to room');btn.className='primary'
        btn.onclick=()=>$('reset').click()
        panel.append(btn)
      }else panel.append(element('p','Waiting for host'))
    }
  }
}
function paint(now){
  if(run){
    overlay()
    draw(gfx,run,Math.min(.05,(now-lastDraw)/1000))
  }
  lastDraw=now
  requestAnimationFrame(paint)
}
$('action').onclick=()=>room?send({type:'start'}):connect({type:'create',id:game.id,count:Number($('count').value),course:game.courses?coursePicker.value:undefined})
$('reset').onclick=()=>send({type:'reset'})
$('exit').onclick=leave
$('join').onsubmit=e=>{e.preventDefault();connect({type:'join',code:$('code').value.trim()})}
$('back').onclick=()=>screen('library')
$('surprise').onclick=()=>{
  const minis=[...catalog.values()].filter(g=>g.mini)
  configure(minis[Math.floor(Math.random()*minis.length)])
}
$('invite').onclick=async()=>{
  const url=new URL('/arcade/',location.origin)
  url.searchParams.set('room',room.code)
  try{await navigator.clipboard.writeText(url.href);notify('Invite copied')}
  catch{notify('Share room code '+room.code)}
}
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await $('monitor').requestFullscreen()
  }catch{notify('Fullscreen unavailable on this device.')}
}
$('sound').onclick=()=>{
  const on=audioToggle(run)
  $('sound').textContent=on?'Sound on':'Sound off'
  $('sound').setAttribute('aria-pressed',on)
}
library()
requestAnimationFrame(paint)
document.body.style.cursor=''
const query=new URL(location.href).searchParams
const code=query.get('room')||pending.join
if(!code&&catalog.has(query.get('game')??pending.game))configure(catalog.get(query.get('game')??pending.game))
if(code){$('code').value=code;connect({type:'join',code})}
