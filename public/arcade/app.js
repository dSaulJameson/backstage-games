import {loadCity,preloadThreats} from './royale/index.js'
import {FinishReplay} from './ring/replay.js'
import {loadRing,releaseRing} from './ring/index.js'
import {loadLandscape} from './minis/scenery.js'
import {art,loadRoster} from '../art.js'
import {catalog} from './catalog.js'
import {Session,supports} from './session.js'
import {graphics,draw,still,preload,preloadFaces,preloadPoses,previewCast,previewRoyale,previewFighters,audioToggle,music,playEvents} from './presentation.js'
import {backdrops} from './minis/graphics.js'
import {controls,directionLabel,actionLabel,actionText,usingPad} from './input.js'
import {connectedPad,layout,setupPad} from './royale/controller.js'
import {keyboard,keyLabel} from '../keyboard.js'
import {pending} from './home.js'
import {features,label} from './covers.js'
const $=id=>document.getElementById(id)
const roster=await loadRoster()
const byId=new Map(roster.map(f=>[f.id,f]))
const gfx=graphics($('field'),roster)
let saved
try{saved=localStorage.getItem('comicPick')}catch{}
let pick=byId.get(saved)||roster[0]
let socket,room,game,run,editing,notification,busy=false
const send=packet=>{if(socket?.readyState===1)socket.send(JSON.stringify(packet))}
const clearInput=controls(()=>!!run&&!run.done,value=>send({type:'input',value}),()=>run?.game.id==='royale'?gfx:null)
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
// A chosen comic stays pinned. Otherwise feature the whole roster in pairs.
const pair=$('pair'), playLink=pair.closest('a')
const motion=matchMedia('(prefers-reduced-motion: reduce)')
let pairIndex=0, pairVersion=0, rotator, visible=false
let paused=motion.matches||!!navigator.connection?.saveData
const featured=['josie-marcellino','luis-j-gomez','big-jay-oakerson','joe-rogan']
const lineup=[...featured.map(id=>byId.get(id)).filter(Boolean),...roster.filter(f=>!featured.includes(f.id))]
function schedule(){
  clearTimeout(rotator)
  $('pairPlay').textContent=paused?'▶':'Ⅱ'
  $('pairPlay').setAttribute('aria-label',(paused?'Play':'Pause')+' matchups')
  if(visible&&!paused&&!document.hidden&&!$('picker').open)
    rotator=setTimeout(()=>rotate(2),10000)
}
async function displayPair(first,second,link){
  const version=++pairVersion
  const entries=[first,second].map(f=>{
    const tile=element('figure')
    tile.append(photo(f),element('figcaption',f.name))
    return tile
  })
  try{await Promise.all(entries.map(tile=>tile.firstChild.decode()))}
  catch{return}
  if(version!==pairVersion)return
  pair.replaceChildren(entries[0],element('i','VS'),entries[1])
  playLink.href=link
}
function rotate(step){
  pairIndex=(pairIndex+step+lineup.length)%lineup.length
  const a=lineup[pairIndex],b=lineup[(pairIndex+1)%lineup.length]
  displayPair(a,b,'/combat?fighter='+a.id+'&opponent='+b.id)
  schedule()
}
function setHeadliner(f){
  paused=true
  pairIndex=lineup.indexOf(f)
  $('pickCast').replaceChildren(photo(f),element('span',f.shortName||f.name))
  $('pickCast').setAttribute('aria-label','Change comic, '+f.name)
  const second=byId.get(f.id==='luis-j-gomez'?'josie-marcellino':'luis-j-gomez')||lineup[(pairIndex+1)%lineup.length]
  displayPair(f,second,'/combat?fighter='+f.id+'&opponent='+second.id)
  schedule()
}
$('pairControls').hidden=false
$('pairPlay').onclick=()=>{paused=!paused;schedule()}
$('pairPrev').onclick=()=>rotate(-2)
$('pairNext').onclick=()=>rotate(2)
$('picker').addEventListener('close',schedule)
document.addEventListener('visibilitychange',schedule)
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(pair)
function notify(text){
  clearTimeout(notification)
  $('notice').textContent=text;$('notice').hidden=false
  notification=setTimeout(()=>$('notice').hidden=true,4200)
}
let finishReplay
function screen(name){
  if(name==='library'&&$('padSetup').open)$('padSetup').close()
  $('finishControls').hidden=true
  finishReplay=name==='play'&&run?.game.id==='wrestling'?new FinishReplay():null
  if(name==='library'||game?.id!=='wrestling')releaseRing()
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
  $('faces').scrollTop=0
  schedule()
  if(!matchMedia('(pointer:coarse)').matches)$('search').focus()
}
function showRoster(){
  const normalize=text=>text.toLowerCase().replace(/[^a-z0-9]/g,'')
  const q=normalize($('search').value)
  const matches=roster.filter(f=>normalize(f.name+' '+f.move.name).includes(q))
  $('matches').textContent=matches.length+' / '+roster.length
  const current=byId.get(room?.seats[editing]?.character)||pick
  function describe(f){
    $('pickDetail').replaceChildren(photo(f),element('strong',f.move.name),element('span',f.move.description))
  }
  if(matches.length)describe(matches.includes(current)?current:matches[0])
  else $('pickDetail').replaceChildren()
  $('faces').replaceChildren(...matches.map(f=>{
    const btn=element('button',f.name)
    btn.prepend(photo(f))
    btn.setAttribute('aria-pressed',String(f.id===current.id))
    btn.onfocus=btn.onpointerenter=()=>describe(f)
    btn.firstChild.loading='lazy'
    btn.onclick=()=>{
      if(editing===null||editing===room?.me){
        pick=f
        saved=f.id
        try{localStorage.setItem('comicPick',f.id)}catch{}
        setHeadliner(f)
        showMyCard()
        if(!room&&!$('setup').hidden)previewGame(game)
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
function ready(item,index=indexOf.get(item.id),seats,course){
  if(item.id==='royale'){
    const players=previewRoyale(roster,index,seats,course)
    return Promise.all([loadCity(),preloadFaces(players.map(p=>byId.get(p.character))),
      seats&&preloadThreats(players,0,true)])
  }
  const stage=item.id==='hecklers'?'cellar':item.id==='tour'?'store':item.id==='empire'?'stand':backdrops[item.id]
  const cast=previewCast(item,roster,index,seats,course)
  return Promise.all([item.id==='wrestling'&&loadRing(cast),loadLandscape(item.id),preload(cast,stage?[stage]:[],true),poses(item.id,cast)])
}
function poses(id,cast){
  if(!['claw','royale'].includes(id))return preloadPoses(cast)
}
function cover(item){
  if(!covers.has(item.id))covers.set(item.id,still(item,roster,indexOf.get(item.id),undefined,undefined,true))
  return covers.get(item.id)
}
function library(){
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
function padGuide(item){
  if(item.id!=='royale')return false
  const p=connectedPad()
  return p&&(usingPad()||!run&&layout(p))
}
function howTo(item){
  if(padGuide(item))return [
    'Left stick moves. Full tilt sprints. Right stick turns and looks up or down.',
    'RT fires. LT uses a charged Shockwave. The right face button dashes and the top throws a grenade.']
  if(item.id==='royale'&&matchMedia('(pointer: coarse)').matches)return ['Left stick moves. Right stick aims. Push to the edge to fire.','Full tilt sprints. B dashes, C pulses and D throws a grenade. Drag to aim.']
  return item.howTo.map(line=>actionText(line).replace('{throw}',actionLabel('D')))
}
const hasStick=id=>['royale','hecklers','wrestling','kart','snowball'].includes(id)
function guide(item){
  if(padGuide(item)){
    return [['Left stick','Run'],['Right stick','Look'],['RT','Fire'],['LT','Shockwave'],['Right','Dash'],['Top','Grenade']].map(([key,action])=>{
      const label=element('span')
      label.append(element('kbd',key),' '+action)
      return label
    })
  }
  if(['tour','empire'].includes(item.id)&&matchMedia('(pointer:coarse)').matches)
    return [element('span','Tap a choice or let Auto-pick take this turn.')]
  const [left,right,up,down]=keyboard.arcade.map(keyLabel)
  const move=[left,right,up,down].join(' ')
  const directions=directionLabel(move==='← → ↑ ↓'?'Arrows':move,hasStick(item.id))
  return Object.entries(item.controls).map(([key,value])=>{
    const label=element('span')
    const hint=key==='move'?directions:actionLabel(key.toUpperCase())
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
  previewGame(game)
}
coursePicker.onchange=()=>{
  if(room)send({type:'course',course:coursePicker.value})
  else previewGame(game)
}
$('countLabel').before(courseLabel)
function updateGuide(){
  if(!game)return
  const pad=game.id==='royale'&&connectedPad()
  for(const id of ['padConfigure','padInGame']){
    $(id).hidden=pad?.mapping!==''
    if(!$(id).hidden)$(id).textContent=layout(pad)?'Remap controller':'Set up controller sticks and triggers'
  }
  $('description').replaceChildren(...[game.blurb,...howTo(game)].map(t=>element('span',t+' ')))
  $('instructions').replaceChildren(...guide(game))
  if(run)showGameKeys()
}
window.addEventListener('keymapchange',updateGuide)
window.addEventListener('arcadeinputchange',updateGuide)
for(const event of ['gamepadconnected','gamepaddisconnected'])window.addEventListener(event,updateGuide)
async function configurePad(){
  clearInput()
  await setupPad()
  clearInput()
  updateGuide()
}
$('padConfigure').onclick=$('padInGame').onclick=configurePad
let previewVersion=0,lastShot
function previewGame(item){
  const version=++previewVersion
  const index=indexOf.get(item.id)
  const course=item.courses?coursePicker.value:undefined
  const cast=room?room.seats.map(s=>byId.get(s.character)):previewFighters(item,roster,index)
  if(!room){
    const other=cast.indexOf(pick)
    if(other>0)cast[other]=cast[0]
    cast[0]=pick
    const rival=byId.get(pick.id==='zac-amico'?'luis-j-gomez':'zac-amico')
    if(item.id==='wrestling'&&rival){
      const slot=cast.indexOf(rival)
      if(slot>1)cast[slot]=cast[1]
      cast[1]=rival
    }
  }
  const key=[item.id,course,...cast.map(f=>f.id)].join('/')
  if(lastShot?.key===key){
    $('shot').replaceChildren(lastShot.canvas)
    return
  }
  const preview=new Image()
  preview.src=art('/previews/'+item.id+'.webp')
  preview.alt=''
  $('shot').replaceChildren(preview)
  if(item.id==='wrestling'&&!wide.matches)loadRing(cast)
  if(item.id==='royale'&&!wide.matches)loadCity().catch(()=>notify('Could not load the city. Check your connection.'))
  if(!wide.matches)return
  ready(item,index,cast,course).then(()=>{
    if(version!==previewVersion||$('setup').hidden)return
    const canvas=still(item,roster,index,course,cast,true)
    lastShot={key,canvas}
    $('shot').replaceChildren(canvas)
  }).catch(()=>{if(version===previewVersion)notify('Could not load the preview. Try again in a moment.')})
}
function configure(item){
  game=item
  if(!room&&!byId.has(saved))pick=(item.id==='wrestling'&&byId.get('zac-amico'))||roster[0]
  $('setup').dataset.gameplay=item.id
  courseLabel.firstChild.nodeValue=item.id==='royale'?'Map & mode ':'Track '
  courseLabel.hidden=!game.courses
  if(game.courses){
    coursePicker.replaceChildren(...Object.entries(game.courses).map(([id,t])=>new Option(t.name,id)))
    if(room)coursePicker.value=room.course
    coursePicker.disabled=!!room&&!room.host
  }
  previewGame(item)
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
  if(item.id==='royale')$('hint').textContent='Bring up to four players. CPUs fill the city. In duos, P1 and P2 face P3 and P4 plus rival crews.'
  if(item.id==='kart')$('hint').textContent='Choose Solo for a time trial or add seats for rivals. Friends can replace CPUs.'
  $('action').textContent='Create room'
  $('quick').hidden=!!room
  $('action').classList.toggle('primary',!!room)
  $('action').disabled=false
  screen('setup')
}
function lobby(info){
  if($('picker').open&&!info.seats[editing]?.isBot&&editing!==info.me)$('picker').close()
  room=info
  const cast=info.seats.map(s=>byId.get(s.character))
  if(info.id==='hotdogs'&&!cast.includes(roster[0]))cast.push(roster[0])
  if(info.id==='wrestling')loadRing(cast)
  if(info.id==='royale')loadCity().catch(()=>notify('City art could not load. Reopen the game to retry.'))
  loadLandscape(info.id)
  poses(info.id,cast)
  const stages=info.id==='hecklers'?['cellar','stand']:info.id==='tour'?['store']:info.id==='empire'?['stand']:backdrops[info.id]?[backdrops[info.id]]:[]
  preload(cast,stages).then(ok=>{
    if(!ok&&room===info)notify('Some portraits could not load.')
  })
  if(run)clearInput()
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
    if(info.id==='royale'&&game.courses[info.course]?.duos)name.append(element('span','Duo '+(1+(i>>1))))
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
function connect(command,instant=false){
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
      if(finishReplay&&!run.intro)finishReplay.record(run.state,events)
      if(old!==run.game)gameChanged()
      if(events.length){
        run.game.onEvents?.(gfx,events)
        playEvents(events,run,gfx.me)
      }
      if(run.intro===1)playEvents([{type:'bell'}],run.game.id==='wrestling'?run:null,gfx.me)
      return
    }
    switch(m.type){
      case 'lobby':
        lobby(m)
        if(instant&&m.host){instant=false;send({type:'start'})}
        break
      case 'start':
        gfx.aimOrigin=null;gfx.eye=null;gfx.resultTime=0
        $('picker').close()
        run=new Session(catalog,roster,m.config)
        if(run.game.id==='royale'){
          preloadFaces(run.state.players.map(p=>byId.get(p.character)))
          preloadThreats(run.state.players,room.me)
        }
        if(run.game.id==='claw'){
          const guests=new Set(run.state.prizes.map(p=>p.face))
          preloadFaces(roster.filter(f=>guests.has(f.id)))
        }
        gfx.me=room.me
        screen('play')
        clearInput()
        gameChanged()
        break
      case 'finish':
        run.done=true
        clearInput()
        run.state.ranking=m.ranking
        music(run)
        playEvents([{type:'win'}],run.game.id==='wrestling'?run:null,gfx.me)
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
  clearInput()
  const old=socket
  run=room=socket=null;busy=false
  old?.close()
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  music(null)
  screen('library')
  history.replaceState(null,'','/arcade/')
}
let lastOverlay='',lastDraw=0,lastStaticFrame=null
function showGameKeys(){
  $('keys').replaceChildren(element('strong','P'+(room.me+1)+' · '+byId.get(room.seats[room.me].character).name),...guide(run.game))
  const {id,controls}=run.game
  if(id==='royale'&&!usingPad())$('keys').append(element('span',matchMedia('(pointer:coarse)').matches?'Right stick aims · Push to edge to fire':'Click to aim · Esc releases mouse · Q/E turn'))
  const labels={
    royale:['Fire','Dash','Pulse','Frag'],wrestling:['Strike','Grapple','Ropes'],putt:['Putt'],bike:['Gas'],boxing:['Jab','Block'],beans:['Eat'],
    redlight:['Sprint'],rock:['Left','Center','Right'],shootout:['Kick'],hotdogs:['Mustard','Ketchup'],
    lasers:['Hop'],sled:['Tuck'],fruitcake:['Toss'],stack:['Drop'],fishing:['Reel'],claw:['Drop'],
    tug:['Pull','Pull'],monster:[run.participants[room.me].team?'Dash':'Stomp']
  }
  $('aimStick').hidden=id!=='royale'
  $('joystick').hidden=!controls.move||!hasStick(id)
  $('touch').querySelector('.pad').hidden=!controls.move||hasStick(id)
  $('touch').querySelectorAll('.keys button').forEach((btn,i)=>{
    const action=controls['abcd'[i]]
    btn.hidden=!action
    if(!action)return
    btn.setAttribute('aria-label','ABCD'[i]+' · '+action)
    btn.dataset.action=labels[id]?.[i]||action.split(' ')[0]
  })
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
function victoryShot(){
  return run.game.id==='wrestling'&&run.done&&run.state.winner!=null&&!motion.matches&&gfx.resultTime<2.15
}
function overlay(){
  if(finishReplay?.playing||victoryShot())return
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
  const royal=run.game.id==='royale'
  let seats=run.participants
  if(mode!=='intro')seats=royal?run.state.winners.map(i=>run.state.players[i]):run.state.ranking.filter(r=>r.place===1)
  for(const seat of seats){
    const f=byId.get(seat.character??room.seats[seat.index].character)
    const entry=element('div')
    entry.style.setProperty('--seat',['#39cbff','#ff4358','#ffba28','#35d598'][seat.index%4])
    const cpu=royal&&(!room.seats[seat.index]||room.seats[seat.index].isBot)
    entry.append(photo(f),element('span',(cpu?'CPU':'P'+(seat.index+1))+' / '+(f.shortName||f.name)))
    lineup.append(entry)
  }
  if(lineup.childElementCount)panel.append(lineup)
  if(mode==='intro'&&run.game.id==='wrestling'){
    panel.replaceChildren(element('h2',run.game.name),element('strong',clock()))
  }else if(mode==='intro'){
    panel.append(element('h2',run.game.courses?run.state.track.name:run.game.name))
    const who=run.participants[room.me]
    const team=royal&&run.state.track.duos?' · Duo '+(1+(who.index>>1)):run.game.layout==='coop'?' · '+byId.get(who.character).move.name:run.game.layout==='ffa'?'':run.game.layout==='2v2'?' · Team '+(who.team+1):who.team?' · Trio':' · Solo'
    panel.append(element('strong','P'+(room.me+1)+' · '+byId.get(who.character).name+team))
    panel.append(...howTo(run.game).map(h=>element('p',h)))
    panel.append(element('strong',clock()))
  }else{
    const coop=run.game.layout==='coop'
    panel.append(element('h2',royal?(run.state.winners.includes(room.me)?'Victory!':run.state.track.duos?'Winning duo':'Last comic standing'):coop?(run.state.win?'Showtime!':'Show cancelled'):mode==='done'?'Final results':'Back to the tour'))
    if(royal){
      const last=run.state.players.filter(q=>q.killer===room.me&&q.out===run.state.tick)
      if(last.length)panel.append(element('strong','You eliminated '+last.map(q=>byId.get(q.character).name).join(' & ')))
    }
    if(coop)panel.append(element('strong','Club '+(run.state.stop+1)+' of 5 · '+run.state.ranking.reduce((n,r)=>n+run.state.players[r.index].points,0)+' team points'))
    for(const r of run.state.ranking){
      const seat=room.seats[r.index]
      const name=byId.get(seat.character).name
      panel.append(element('p',(coop?'':(r.overall??r.place)+'.  ')+'P'+(r.index+1)+'  '+name+(r.stat?' · '+r.stat:'')))
    }
    if(mode==='done'){
      if(finishReplay?.tape.length){
        const watch=element('button','Watch finish')
        watch.id='watchFinish'
        watch.onclick=()=>{
          finishReplay.start()
          $('finishSeek').max=finishReplay.tape.length-1
          $('finishSeek').value=0
          $('finishPause').textContent='Pause'
          panel.hidden=true
          $('finishControls').hidden=false
          $('finishPause').focus({preventScroll:true})
        }
        panel.append(watch)
      }
      $('reset').textContent='Back to room'
      if(room.host){
        const btn=element('button','Back to room')
        btn.onclick=()=>$('reset').click()
        const replay=element('button','Play again')
        replay.className='primary'
        replay.onclick=()=>{
          replay.disabled=true
          send({type:'reset'})
          send({type:'start'})
        }
        const row=element('div');row.className='again'
        row.append(replay,btn)
        panel.append(row)
      }else panel.append(element('p','Waiting for host'))
    }
  }
}
// Translate taps through the actual letterboxed canvas. The server still
// owns the menu and rejects clicks from previous turns or other players.
let menuOptions
function myTurn(){
  const s=run?.state
  return s?.board?.prompt&&s.options&&!run.intro&&!run.done&&!run.rest&&!s.delay&&s.board.prompt?.player===room.me
}
function boardMenu(){
  const box=$('boardMenu'),s=run.state
  const options=myTurn()?s.options:null
  if(menuOptions===options)return
  menuOptions=options
  box.hidden=!options
  box.replaceChildren()
  if(!options)return
  const promptId=s.promptId
  const player=s.board.players[room.me]
  const status=element('strong','Your turn  ·  $'+player.cookies+(s.tour?'  /  '+player.stars+' ★':''))
  options.forEach(({label,note},index)=>{
    const b=element('button',label)
    if(note)b.append(element('small',note))
    b.onclick=()=>send({type:'choice',promptId,index})
    box.append(b)
  })
  const auto=element('button','Auto-pick')
  auto.className='auto'
  auto.onclick=()=>send({type:'choice',promptId,index:'auto'})
  box.append(auto,status)
  box.scrollTop=0
}
$('field').addEventListener('click',event=>{
  if(!myTurn())return
  const r=event.currentTarget.getBoundingClientRect()
  const scale=Math.min(r.width/1280,r.height/720)
  const x=(event.clientX-r.left-r.width/2)/scale+640
  const y=(event.clientY-r.top-r.height/2)/scale+360
  const s=run.state
  if(x<900||x>1250||y<310||y>=472)return
  const first=Math.max(0,Math.min(s.options.length-3,s.cursor-1))
  const index=first+Math.floor((y-310)/54)
  if(s.options[index])send({type:'choice',promptId:s.promptId,index})
})
function closeReplay(){
  finishReplay.playing=false
  $('finishControls').hidden=true
  lastOverlay=''
  lastStaticFrame=null
  overlay()
  $('watchFinish')?.focus({preventScroll:true})
}
$('finishClose').onclick=closeReplay
$('finishPause').onclick=()=>{
  finishReplay.paused=!finishReplay.paused
  $('finishPause').textContent=finishReplay.paused?'Resume':'Pause'
}
$('finishSeek').oninput=e=>{
  finishReplay.seek(e.currentTarget.valueAsNumber)
  $('finishPause').textContent='Resume'
}
function paint(now){
  if(finishReplay?.playing){
    const state=finishReplay.advance((now-lastDraw)/1000,events=>playEvents(events,run,gfx.me),motion.matches)
    if(state){
      $('finishSeek').value=finishReplay.previous
      if(!finishReplay.paused||lastStaticFrame!==state){
        draw(gfx,{game:run.game,state,intro:0,ticks:state.tick},0)
        lastStaticFrame=state
      }
    }else closeReplay()
  }else if(run){
    if(victoryShot())gfx.resultTime+=Math.min(.10,(now-lastDraw)/1000)
    overlay()
    boardMenu()
    const frozen=run.game.id==='royale'&&(run.intro||run.done)||run.game.id==='wrestling'&&run.done&&!victoryShot()
    if(!frozen||lastStaticFrame!==run.state){
      const state=finishReplay&&!run.done&&!run.intro&&finishReplay.live(now)
      draw(gfx,state?{state,game:run.game,intro:0,ticks:run.ticks}:run,Math.min(.05,(now-lastDraw)/1000))
    }
    lastStaticFrame=frozen?run.state:null
  }
  lastDraw=now
  requestAnimationFrame(paint)
}
async function create(instant){
  if(game.id==='wrestling'){
    const rival=byId.get(pick.id==='zac-amico'?'luis-j-gomez':'zac-amico')
    await loadRing([pick,rival].filter(Boolean))
    if(game.id!=='wrestling'||$('setup').hidden)return
  }
  if(game.id==='royale'){
    try{await loadCity()}catch{return notify('Could not load the city. Check your connection and try again.')}
    if(game.id!=='royale'||$('setup').hidden)return
  }
  connect({type:'create',id:game.id,count:Number($('count').value),course:game.courses?coursePicker.value:undefined},instant)
}
$('quick').onclick=()=>create(true)
$('action').onclick=()=>room?send({type:'start'}):create(false)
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
$('pickCast').onclick=()=>choose()
if(saved&&byId.has(saved))setHeadliner(pick)
if(pending.pick)choose()
requestAnimationFrame(paint)
document.body.style.cursor=''
const query=new URL(location.href).searchParams
const code=query.get('room')||pending.join
if(!code&&catalog.has(query.get('game')??pending.game))configure(catalog.get(query.get('game')??pending.game))
if(code){$('code').value=code;connect({type:'join',code})}
