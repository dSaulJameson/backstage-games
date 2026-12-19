import { music, mixEffects } from './music.js'
import { createEffects } from './sfx.js'
import { render } from './arena.js'
import { keyboard, keyLabel } from './keyboard.js'
import { rotateBill } from './bill.js'
import { animatePreview, inspect } from './showcase.js'

const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const canvas = $('#game')
const ctx = canvas.getContext('2d')
const stages = [
  ['cellar', 'Comedy Cellar'], ['store', 'The Comedy Store'], ['stand', 'The Stand'],
  ['mothership', 'Comedy Mothership'], ['creek', 'The Creek & The Cave']
]
const shades = ['#f67b3d', '#14bcbc', '#8164de', '#568bea', '#d45174', '#27ad89', '#daa738', '#a469cb']
const playerColors = ['#ff4b58', '#47caff', '#ffcf38', '#58e79a']
const sessionKey = 'comic-games.room'
const inviteCode = new URLSearchParams(location.search).get('room')?.toUpperCase()
let roster = [], selected, stage = 'cellar', tab = 'create'
let socket, session, room, previous, receivedAt, retryTimer, retryUntil, retryCount
let toastTimer, context, effects
const byId = id => roster.find(f => f.id === id)
const host = () => room && session && room.host === session.id
const owned = () => room.players.filter(p => p.owner === session.id)
  .sort((a, b) => Number(b.id === session.id) - Number(a.id === session.id))

function element(tag, text, className) {
  const el = document.createElement(tag)
  if (text !== undefined) el.textContent = text
  if (className) el.className = className
  return el
}

function button(label, click, title) {
  const b = element('button', label)
  b.type = 'button'
  if (title) b.setAttribute('aria-label', title)
  b.addEventListener('click', click)
  return b
}

function toast(message, duration = 3300) {
  clearTimeout(toastTimer)
  $('#toast').textContent = message
  $('#toast').hidden = !message
  if (duration) toastTimer = setTimeout(() => { $('#toast').hidden = true }, duration)
}

function saveSession(value) {
  session = value
  try {
    if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value))
    else sessionStorage.removeItem(sessionKey)
  } catch { /* Storage may be disabled in private browsing. */ }
}

function unlockAudio(event) {
  if (!window.AudioContext) return
  if (!context) {
    context = new AudioContext()
    effects = createEffects(context)
    mixEffects.onchange = () => effects.setVolume(music.muted ? 0 : mixEffects.volume)
    mixEffects.onchange()
    music.unlock(context, !!event?.target.closest?.('#soundtrack, #sound, #jukebox'))
  }
  if (context.state !== 'running' && !document.hidden) context.resume().catch(() => {})
}

function cue(from, to, duration = .08, type = 'triangle', volume = .055) {
  if (music.muted || !mixEffects.volume || context?.state !== 'running') return
  const oscillator = context.createOscillator(), gain = context.createGain()
  const t = context.currentTime
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, t)
  oscillator.frequency.exponentialRampToValueAtTime(to, t + duration)
  gain.gain.setValueAtTime(.001, t)
  gain.gain.linearRampToValueAtTime(volume * mixEffects.volume, t + .005)
  gain.gain.exponentialRampToValueAtTime(.001, t + duration)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(t)
  oscillator.stop(t + duration)
}

document.addEventListener('pointerdown', unlockAudio)
document.addEventListener('keydown', unlockAudio)
document.addEventListener('visibilitychange', () => {
  if (!context) return
  if (document.hidden) context.suspend().catch(() => {})
  else unlockAudio()
})
function showMute() {
  $('#sound').classList.toggle('muted', music.muted)
  $('#sound').setAttribute('aria-pressed', String(music.muted))
}
showMute()
$('#sound').onclick = () => {
  unlockAudio()
  music.setMuted(!music.muted)
  mixEffects.onchange?.()
  showMute()
  cue(470, 780)
}
$('#help').onclick = () => {
  releaseInputs()
  $('#customize').hidden = $('#select').hidden && $('#credentials').hidden === false
  $('#instructions').showModal()
}
for (const close of $$('.close')) close.onclick = () => close.closest('dialog').close()

function portrait(f, holder) {
  const img = new Image()
  holder.style.setProperty('--accent', shades[roster.indexOf(f) % shades.length])
  img.alt = ''
  img.draggable = false
  img.src = holder.classList.contains('card') && f.card ? f.card : f.portrait || f.image || '/mic.svg'
  img.onerror = () => {
    img.onerror = null
    img.src = f.portrait || f.image || '/mic.svg'
  }
  holder.append(img)
}

// Fold accents and punctuation so "naim" finds "Nai’m" and "j gomez" finds "J. Gomez".
const searchKey = value => value.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '')
const moveTypes = { blast: 'Ranged', dash: 'Rush', slam: 'Slam', drain: 'Drain', counter: 'Counter', stun: 'Stun' }
function fillGrid(container, fighterId, choose) {
  const home = container.id === 'cards'
  const search = $(home ? '#search' : '#pickerSearch')
  const cards = roster.map(f => {
    const tile = element('div', undefined, 'fighterTile')
    const card = button('', () => inspect(f,roster,choose), 'Watch ' + f.name + ' special')
    card.setAttribute('aria-haspopup','dialog')
    card.className = 'card'
    card.dataset.fighter = f.id
    card.dataset.match = [f.name, f.move.name, f.move.kind, moveTypes[f.move.kind]].map(searchKey).join(' ')
    card.title = 'Watch ' + f.move.name
    card.classList.toggle('active', f.id === fighterId)
    card.setAttribute('aria-pressed', String(f.id === fighterId))
    portrait(f, card)
    const name = button('', () => choose(f), 'Choose ' + f.name)
    name.className = 'chooseName'
    name.title = 'Choose ' + f.name
    name.tabIndex = -1
    const words = (f.shortName || f.name).split(' '), last = words.pop()
    if (words.length) name.append(words.join(' '), element('br'))
    name.append(last)
    card.append(element('i','▶','moveIcon'))
    tile.append(card,name)
    return card
  })
  container.replaceChildren(...cards.map(card => card.parentElement))
  let visible
  function filter() {
    const term = searchKey(search.value)
    visible = cards.filter(card => {
      card.hidden = !card.dataset.match.includes(term)
      card.parentElement.hidden = card.hidden
      return !card.hidden
    })
    const current = visible.find(card => card.classList.contains('active')) || visible[0]
    for (const card of visible) card.tabIndex = card === current ? 0 : -1
    $(home ? '#noResults' : '#pickerEmpty').hidden = !!visible.length
    if (home) {
      $('#count').textContent = term ? visible.length + ' / ' + roster.length : roster.length + ' fighters'
      $('#random').disabled = !visible.length
    }
  }
  search.value = ''
  search.oninput = filter
  search.onkeydown = e => {
    if (e.isComposing || !visible.length || !['ArrowDown', 'Enter'].includes(e.key)) return
    e.preventDefault()
    visible[0].focus()
    if (e.key === 'Enter') visible[0].click()
    else if (home) choose(byId(visible[0].dataset.fighter))
  }
  container.onkeydown = e => {
    const index = visible.indexOf(e.target)
    if (index < 0 || e.metaKey || e.ctrlKey || e.altKey) return
    const columns = getComputedStyle(container).gridTemplateColumns.split(' ').length
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - columns,
      ArrowDown: index + columns, Home: 0, End: visible.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const card = visible[Math.max(0, Math.min(visible.length - 1, next))]
    if (card === e.target) return
    e.target.tabIndex = -1
    card.tabIndex = 0
    card.focus()
    if (home) choose(byId(card.dataset.fighter))
  }
  filter()
}

window.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input,select,textarea')) return
  const modal = $('dialog[open]')
  if (modal ? modal.id !== 'picker' : $('#select').hidden) return
  e.preventDefault()
  const input = $(modal ? '#pickerSearch' : '#search')
  input.focus()
  input.select()
})
$('#noResults button').onclick = () => {
  $('#search').value = ''
  $('#search').oninput()
  $('#search').focus()
}

const mobileNext = $('#mobileNext')
mobileNext.onclick = () => $('#config').scrollIntoView({ block: 'start' })
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if(entry.target.id==='config') $('#mobileActions').classList.toggle('atSetup',entry.isIntersecting)
      else $('#mobileActions').hidden = !entry.isIntersecting
    }
  }, { rootMargin: '0px 0px -96px 0px' })
  observer.observe($('#cards'))
  observer.observe($('#config'))
}

function selectFighter(f, play = true) {
  selected = f
  if (play) cue(360, 600)
  if ($('#cards [data-fighter="' + f.id + '"]').hidden) {
    $('#search').value = ''
    $('#search').oninput()
  }
  for (const card of $$('#cards .card')) {
    const picked = card.dataset.fighter === f.id
    card.classList.toggle('active', picked)
    card.setAttribute('aria-pressed', String(picked))
    card.tabIndex = picked ? 0 : -1
  }
  const open = () => inspect(f,roster,selectFighter)
  const face = button('', open, 'Preview '+f.name)
  face.className='portrait'
  face.style.setProperty('--accent', shades[roster.indexOf(f) % shades.length])
  const art = new Image()
  art.src = f.card || f.portrait
  art.alt = ''
  face.append(art)
  const bio = element('div', undefined, 'bio')
  bio.append(element('small', 'P1  /  ' + moveTypes[f.move.kind]), element('h3', f.name),
    element('strong', '★ ' + f.move.name), element('p', f.move.description))
  bio.append(button('See move ▶',open))
  $('#profile').style.setProperty('--accent', face.style.getPropertyValue('--accent'))
  $('#profile').replaceChildren(face, bio)
  mobileNext.replaceChildren(element('span', f.name), element('strong', 'Set up ›'))
}

$('#random').onclick = () => {
  const matches = $$('#cards .card:not([hidden])').map(card => byId(card.dataset.fighter))
  const pool = matches.length > 1 ? matches.filter(f => f !== selected) : matches
  if (!pool.length) return
  selectFighter(pool[Math.floor(Math.random() * pool.length)])
  $('#cards .active').scrollIntoView({ block: 'nearest' })
}

function stagePicker(container, id, change) {
  const i = Math.max(0, stages.findIndex(s => s[0] === id))
  const frame = element('div', undefined, 'stage')
  const figure = element('figure')
  const img = new Image()
  img.alt = ''
  img.src = '/stages/' + stages[i][0] + '.webp'
  figure.append(img, element('figcaption', stages[i][1]))
  function arrow(delta) {
    const b = button(delta < 0 ? '‹' : '›', () => {
      const next = stages[(i + delta + stages.length) % stages.length][0]
      cue(310, 520)
      change(next)
    }, delta < 0 ? 'Previous stage' : 'Next stage')
    b.hidden = !change
    return b
  }
  frame.append(arrow(-1), figure, arrow(1))
  container.replaceChildren(frame)
}

function preview(id) {
  stage = id
  stagePicker($('#preview'), id, preview)
}

function formatOptions(select, mode, seats, current) {
  const freeForAll = mode === 'ffa' && seats > 2
  const options = [1,3,5,7].map(n => {
    const goal = 'First to ' + Math.ceil(n/2)
    const text = n === 1 ? 'Single round' : freeForAll ? goal + ' wins' : 'Best of ' + n + ' · ' + goal
    return new Option(text, n)
  })
  select.replaceChildren(...options)
  select.value = current
}
function updateFormat() {
  formatOptions($('#bestOf'), $('#mode').value, Number($('#slots').value), $('#bestOf').value || 3)
}
$('#mode').onchange = $('#slots').onchange = updateFormat
updateFormat()
$('#lobbyBestOf').onchange = e => send({ type: 'format', bestOf: Number(e.target.value) })

function setTab(action) {
  tab = action
  const join = action === 'join'
  for (const item of $$('[data-tab]')) {
    item.classList.toggle('active', item.dataset.tab === tab)
    item.setAttribute('aria-pressed', String(item.dataset.tab === tab))
  }
  $('#hostOptions').hidden = join
  $('#joinOptions').hidden = !join
  $('#quick').hidden = $('#mobileQuick').hidden = join
  $('#code').required = join
  $('#code').disabled = !join
  $('#submit').textContent = join ? 'Join room' : 'Create room'
  $('#hint').textContent = join ? 'Enter the five-character code from your host.' : 'Invite friends or choose CPU fighters and difficulty.'
}
for (const item of $$('[data-tab]')) item.onclick = () => setTab(item.dataset.tab)
$('#code').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') }
$('#setup').onsubmit = event => {
  event.preventDefault()
  if (!selected || $('#submit').disabled) return
  const name = $('#alias').value.trim()
  const options = tab === 'join' ? { code: $('#code').value.trim().toUpperCase() } :
    { mode: $('#mode').value, slots: Number($('#slots').value), stage, bestOf: Number($('#bestOf').value) }
  connect({ type: tab, name, fighter: selected.id, ...options })
}

let quickSocket
$('#quick').onclick = $('#mobileQuick').onclick = () => {
  if (!selected || $('#submit').disabled) return
  cue(240, 790, .18)
  connect({ type: 'create', name: $('#alias').value.trim(), fighter: selected.id, mode: 'ffa', slots: 2, stage, bestOf: Number($('#bestOf').value) })
  quickSocket = socket
}

function picker(p) {
  const dialog = $('#picker')
  $('#picker h2').textContent = 'Choose a fighter for ' + p.name
  fillGrid($('#picker .grid'), p.fighter, f => {
    send({ type: p.bot ? 'bot' : 'pick', id: p.id, fighter: f.id })
    cue(360, 600)
    dialog.close()
  })
  dialog.showModal()
  $('#picker .active').focus()
}

function drawLobby() {
  if (quickSocket && socket === quickSocket && host()) {
    quickSocket = null
    const cpu = room.players.find(p => p.bot)
    if (cpu) {
      if (cpu.fighter === room.players[0].fighter) {
        const opponents = roster.filter(f => f.id !== cpu.fighter)
        if (opponents.length) send({ type: 'bot', id: cpu.id, fighter: opponents[Math.floor(Math.random() * opponents.length)].id })
      }
      send({ type: 'start' })
      return
    }
  }
  const teams = room.mode === 'teams'
  $('#roomMode').textContent = (teams ? 'Teams' : 'Free-for-all') + ' • ' + room.players.length + ' seats'
  $('#invite b').textContent = room.code
  formatOptions($('#lobbyBestOf'), room.mode, room.players.length, room.bestOf)
  $('#lobbyBestOf').disabled = !host()
  if (host()) $('#bestOf').value = room.bestOf
  const mine = owned()
  const seats = room.players.map((p, index) => {
    const localIndex = mine.indexOf(p)
    const own = localIndex >= 0, f = byId(p.fighter)
    const row = element('article', undefined, own ? 'seat mine' : 'seat')
    row.style.setProperty('--player', playerColors[index])
    const face = button('', () => inspect(f,roster), 'Watch ' + f.name + ' special')
    face.className = 'portrait'
    face.title = 'Watch ' + f.move.name
    face.setAttribute('aria-haspopup','dialog')
    portrait(f, face)
    face.append(element('i','▶','moveIcon'))
    const info = element('div', undefined, 'seatInfo')
    const tag = p.bot ? 'CPU' : !p.connected ? 'Reconnecting' :
      own ? localIndex ? 'Local ' + (localIndex + 1) : 'You' : 'Online'
    const label = ['P' + (index + 1), tag]
    if (p.id === room.host) label.push('Host')
    if (teams && !own) label.push('Team ' + (p.team + 1))
    info.append(element('small', label.join(' • ')), element('h3', p.bot ? f.name : p.name),
      element('p', p.bot ? f.move.name : f.name))
    const actions = element('div', undefined, 'seatActions')
    if (own || (host() && p.bot)) {
      actions.append(button('Change', () => picker(p), 'Change fighter for ' + p.name))
    }
    if (p.bot) {
      const level = element('select')
      level.setAttribute('aria-label', 'Difficulty for ' + p.name)
      for (const name of ['Easy', 'Normal', 'Hard']) level.add(new Option(name, name.toLowerCase()))
      level.value = p.difficulty
      level.disabled = !host()
      level.onchange = () => send({ type: 'bot', id: p.id, difficulty: level.value })
      actions.append(level)
    }
    if (own) {
      if (teams) actions.append(button('Team ' + (p.team + 1), () => {
        send({ type: 'pick', id: p.id, team: 1 - p.team })
      }, 'Switch ' + p.name + ' to Team ' + (2 - p.team)))
      if (localIndex) actions.append(button('Remove', () => send({ type: 'removeLocal', id: p.id })))
    }
    row.append(face, info, actions)
    return row
  })
  $('#seats').replaceChildren(...seats)
  stagePicker($('#venue'), room.stage, host() ? next => send({ type: 'stage', stage: next }) : null)
  $('#local').hidden = !room.players.some(p => p.bot)
  $('#start').disabled = !host()
  $('#start').textContent = host() ? 'Start fight' : 'Waiting for host'
  $('#lobbyHint').textContent = mine.length > 2 ? 'Use gamepads for local players 3 and 4.' :
    teams ? 'Tap your team number to switch sides. CPUs fill open seats.' :
      'Share the invite with friends. CPUs fill open seats.'
}

$('#local').onclick = () => send({ type: 'local', name: 'Local ' + (owned().length + 1) })
$('#start').onclick = $('#again').onclick = () => send({ type: 'start' })
$('#back').onclick = () => send({ type: 'lobby' })
$('#invite').onclick = async () => {
  const url = new URL(location.pathname, location.origin)
  url.searchParams.set('room', room.code)
  try {
    await navigator.clipboard.writeText(url.href)
    toast('Invite copied • ' + room.code)
  } catch {
    window.prompt('Copy this invite link', url.href)
  }
}
$('.exit').onclick = () => {
  send({ type: 'leave' })
  leave()
}

function showScreen(phase) {
  const fight = phase === 'fight' || phase === 'between' || phase === 'over'
  $('#select').hidden = phase !== 'select'
  $('#lobby').hidden = phase !== 'lobby'
  $('#fight').hidden = !fight
  $('.exit').hidden = phase === 'select'
  $('#result').hidden = true
  $('#touch').hidden = phase !== 'fight'
  document.body.classList.toggle('playing', fight)
  for (const dialog of $$('dialog[open]')) dialog.close()
  window.scrollTo(0, 0)
}

function scoreLine() {
  if (room.mode === 'teams') return [0,1].map(i => 'Team ' + (i+1) + ' · ' + room.players.find(p => p.team === i).wins).join('   /   ')
  return room.players.map((p,i) => 'P' + (i+1) + ' · ' + p.wins).join('   /   ')
}

function matchResult() {
  const team = room.mode === 'teams'
  let winner = room.winner
  const cpu = room.players.find(p => p.bot && p.id === room.winningSide)
  if (cpu && !team) winner = byId(cpu.fighter).name
  $('#result h2').textContent = room.draw ? 'Draw!' : winner + ' wins!'
  $('#result small').textContent = room.bestOf === 1 ? 'Match result' : scoreLine()
  room.winner = winner
  $('#again').hidden = $('#back').hidden = !host()
  $('#result p').textContent = host() ? '' : 'Waiting for the host to choose the next match.'
}

function drawKeys() {
  const [left,right,jump,block,punch,kick,special,...guest] = keyboard.combat.map(keyLabel)
  const bindings = [[left+' '+right, 'Move'], [jump, 'Jump ×2'], [block, 'Block'], [punch, 'Punch'], [kick, 'Kick'], [special, 'Special']]
  if (owned().length > 1) bindings.push([guest.join(' '), 'Local 2'])
  $('#keyGuide').replaceChildren(...bindings.map(([keys, description]) => {
    const el = element('span')
    el.append(element('b', keys), ' ' + description)
    return el
  }))
}

let matchCast, lineUp = ''
function updateCast(players) {
  const next = players.map(p=>p.id+'/'+p.fighter).join(',')
  if (next===lineUp) return
  lineUp = next
  matchCast?.dispose()
  matchCast = null
  if (!next) return
  import('./combat2/party.js').then(({makeCast})=>{
    if (lineUp===next && !matchCast) matchCast = makeCast(players)
  }).catch(error=>console.warn('Using canvas fighters',error))
}

let finishStarted = 0
function receive(state) {
  const changed = state.phase !== room?.phase
  previous = changed ? null : room
  room = state
  updateCast(state.phase==='lobby'?[]:state.players)
  receivedAt = performance.now()
  if (changed) {
    releaseInputs()
    showScreen(state.phase)
    music.scene(state)
    if (state.phase !== 'lobby') $('#roundStatus').textContent = 'Round ' + state.round + '. ' + scoreLine()
    if (state.phase === 'fight') drawKeys()
    if (state.phase === 'over' || state.phase === 'between') finishStarted = receivedAt
  }
  if (state.phase === 'lobby') drawLobby()
  if (state.phase === 'over') matchResult()
  effects?.update(state, previous, byId)
}

function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}

function leave(message = '') {
  clearTimeout(retryTimer)
  retryUntil = 0
  const old = socket
  socket = null
  old?.close()
  saveSession(null)
  updateCast([])
  room = previous = null
  releaseInputs()
  showScreen('select')
  music.scene(null)
  $('#submit').disabled = !selected
  toast(message)
}

function recover() {
  if (!session) return leave('Cannot connect to the game server. Try again.')
  if (!retryUntil) {
    retryUntil = Date.now() + 42000
    retryCount = 0
  }
  if (Date.now() >= retryUntil) return leave('Connection lost. Join a new room to play again.')
  toast('Reconnecting to room ' + session.code + '…', 0)
  retryTimer = setTimeout(() => connect({ type: 'resume', code: session.code, token: session.token }),
    Math.min(450 * 2 ** retryCount++, 3500))
}

function connect(request) {
  $('#submit').disabled = true
  const url = new URL('/ws', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = socket = new WebSocket(url)
  const timeout = setTimeout(() => ws.close(), 6000)
  let accepted = false
  ws.onopen = () => {
    if (socket === ws) send(request)
  }
  ws.onmessage = e => {
    if (socket !== ws) return
    const m = JSON.parse(e.data)
    if (m.type === 'error') {
      if (!accepted) leave(m.message)
      else toast(m.message)
    } else if (m.type === 'welcome') {
      clearTimeout(timeout)
      accepted = true
      retryUntil = 0
      saveSession({ code: m.code, id: m.id, token: m.token })
      if (location.search) history.replaceState(null, '', '/combat?mode=party')
      toast('')
      releaseInputs()
    } else if (m.type === 'state' && accepted) receive(m)
  }
  ws.onclose = e => {
    clearTimeout(timeout)
    if (socket !== ws) return
    socket = null
    releaseInputs()
    if (e.code === 4001) return leave('Your seat is active on another connection.')
    recover()
  }
}

// Inputs are complete snapshots. Send only changes, including short taps between frames.
const controls = ['left', 'right', 'jump', 'block', 'attack', 'kick', 'special']
const held = new Set(), pointers = new Map(), lastInput = new Map()
const padButtons = [14, 15, 0, 1, 2, 5, 3]
let focused = true

function showBindings() {
  const rows = $$('#instructions tbody tr')
  for (const seat of [0, 1]) {
    const first = seat * controls.length
    const [left, right, ...actions] = keyboard.combat.slice(first, first+controls.length).map(keyLabel)
    const labels = [left+' / '+right, ...actions]
    rows.forEach((row, i) => { row.cells[seat+1].textContent = labels[i] })
  }
  $('.moveKeys kbd').textContent = keyLabel(keyboard.combat[6])
  if (room?.phase === 'fight') drawKeys()
}
showBindings()
window.addEventListener('keymapchange', () => { releaseInputs(); showBindings() })

function releaseInputs() {
  for (const [id, active] of lastInput) if (active) send({ type: 'input', id })
  lastInput.clear()
  held.clear()
  pointers.clear()
  for (const button of $$('[data-input]')) button.classList.remove('active')
}

function playing() {
  return room?.phase === 'fight' && socket?.readyState === WebSocket.OPEN &&
    !$('#instructions').open && !document.hidden && focused
}

function input() {
  if (!playing()) return
  let pads = []
  try { pads = Array.from(navigator.getGamepads?.() || []).filter(Boolean) } catch { /* blocked by browser */ }
  owned().forEach((p, seat) => {
    const pad = pads[seat]
    const message = { type: 'input', id: p.id }
    let mask = 0
    for (const [index, action] of controls.entries()) {
      const axis = pad?.axes[0] ?? 0
      const stick = action === 'left' && axis < -.42 || action === 'right' && axis > .42
      const pressed = held.has(keyboard.combat[seat * controls.length + index]) || stick ||
        (seat === 0 && [...pointers.values()].includes(action)) || pad?.buttons[padButtons[index]]?.pressed
      if (pressed) {
        message[action] = true
        mask |= 1 << index
      }
    }
    if (mask === (lastInput.get(p.id) ?? 0)) return
    lastInput.set(p.id, mask)
    send(message)
  })
}

function key(event) {
  if (!playing() || !keyboard.combat.includes(event.code)) return
  if (event.type === 'keydown' && (event.altKey || event.metaKey || event.ctrlKey)) return
  event.preventDefault()
  if (event.repeat) return
  if (event.type === 'keydown') held.add(event.code)
  else held.delete(event.code)
  input()
}
window.addEventListener('keydown', key)
window.addEventListener('keyup', key)
window.addEventListener('blur', () => {
  focused = false
  releaseInputs()
})
window.addEventListener('focus', () => { focused = true })
document.addEventListener('visibilitychange', releaseInputs)
window.addEventListener('pagehide', () => {
  releaseInputs()
  socket?.close()
})
window.addEventListener('pageshow', e => {
  if (e.persisted && session && !socket) {
    clearTimeout(retryTimer)
    recover()
  }
})

function touch(id, action) {
  if (action) pointers.set(id, action)
  else pointers.delete(id)
  for (const button of $$('[data-input]')) {
    button.classList.toggle('active', [...pointers.values()].includes(button.dataset.input))
  }
  input()
}
for (const button of $$('[data-input]')) {
  button.onpointerdown = e => {
    if (!playing()) return
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    touch(e.pointerId, button.dataset.input)
  }
  button.onpointermove = e => {
    if (!button.hasPointerCapture(e.pointerId)) return
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-input]')
    if (target?.dataset.input !== pointers.get(e.pointerId)) touch(e.pointerId, target?.dataset.input)
  }
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = e => touch(e.pointerId)
  button.oncontextmenu = e => e.preventDefault()
}

// The server owns gameplay. Interpolate only between its last two 20 Hz snapshots.
function visualFrame(now) {
  if (room.phase === 'over' || room.phase === 'between') {
    const finishAge = (now - finishStarted) / 1000
    if (room.phase === 'over' && finishAge >= 1.3) $('#result').hidden = false
    return { ...room, finishAge, players: room.players.map(p =>
      p.action === 'ko' ? {...p, progress: Math.min(1, p.progress + finishAge * 2.5)} : p) }
  }
  if (!previous || room.phase !== 'fight') return room
  const t = Math.min(1, Math.max(0, (now - receivedAt) / 50))
  const mix = (a, b) => a + t * (b - a)
  return {
    ...room,
    intro: mix(previous.intro, room.intro),
    players: room.players.map((p, i) => {
      const old = previous.players[i]
      if (p.id !== old?.id) return p
      return {
        ...p, x: mix(old.x, p.x), y: mix(old.y, p.y),
        progress: p.action === old.action && p.progress >= old.progress ? mix(old.progress, p.progress) : p.progress
      }
    }),
    effects: room.effects.map(e => {
      const old = previous.effects.find(o => o.owner === e.owner && o.kind === e.kind && o.progress < e.progress)
      if (!old) return e
      return { ...e, x: mix(old.x, e.x), y: mix(old.y, e.y), progress: mix(old.progress, e.progress) }
    })
  }
}

function frame(now) {
  requestAnimationFrame(frame)
  if(!room || room.phase==='lobby') animatePreview(now,room?.stage || stage,effects)
  if (!room || room.phase === 'lobby') return
  input()
  render(ctx, visualFrame(now), roster, now/1000, matchCast)
}

async function boot() {
  const response = await fetch('/roster.json')
  if (!response.ok) throw new Error('Roster unavailable')
  roster = await response.json()
  rotateBill(roster, f=>inspect(f,roster,selectFighter))
  const choice = byId(new URLSearchParams(location.search).get('fighter')) || roster[0]
  fillGrid($('#cards'), choice.id, selectFighter)
  selectFighter(choice, false)
  $('#backToDuel').onclick = () => location.assign('/combat?fighter=' + encodeURIComponent(selected.id))
  preview(stage)
  setTab(inviteCode ? 'join' : 'create')
  if (inviteCode) $('#code').value = inviteCode
  $('#submit').disabled = false
  requestAnimationFrame(frame)
  let saved
  try { saved = JSON.parse(sessionStorage.getItem(sessionKey)) } catch { /* no stored room */ }
  if (!inviteCode && saved?.code && saved?.token) {
    session = saved
    connect({ type: 'resume', code: session.code, token: session.token })
  }
}

boot().catch(error => {
  console.error(error)
  toast('Could not load the game. Reload to try again.', 0)
})
