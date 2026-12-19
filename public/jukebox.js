import {art} from './art.js'
import { music, mixEffects } from './music.js'

const $ = selector => document.querySelector(selector)
const dialog = $('#jukebox')
const list = $('#songList')
const search = $('#songSearch')
const seek = $('#songSeek')
const volume = $('#musicVolume')
const play = $('#songPlay')
const filters = [...dialog.querySelectorAll('[data-songs]')]
const kinds = { win: 'Victory song', fight: 'Stage theme', arcade: 'Arcade theme', menu: 'Menu theme', result: 'Match result' }
let selected, visible = [], filter = 'all', timer

function cover(track) {
  if (track.kind === 'win') return art('/cards/' + track.id + '.webp')
  if (track.id.startsWith('fight-')) return '/stages/' + track.id.slice(6) + '.webp'
  return '/mic.svg'
}

function updateSkip() {
  const available = visible.length > 1 || (visible.length === 1 && visible[0] !== selected)
  $('#songPrev').disabled = $('#songNext').disabled = !available
}

function select(track) {
  selected = track
  updateSkip()
  $('#songCover').src = cover(track)
  $('#songCover').classList.toggle('portraitArt', track.kind === 'win')
  $('#songKind').textContent = kinds[track.kind] + (track.lyrics ? '' : ' · Instrumental')
  $('#songTitle').textContent = track.title
  $('#songArtist').textContent = track.artist
  $('#lyrics').hidden = !track.lyrics
  $('#lyrics p').textContent = track.lyrics
  $('#lyrics p').scrollTop = 0
  for (const row of list.children) row.setAttribute('aria-current', String(row.dataset.id === selected.id))
  const current = list.querySelector('[aria-current=true]')
  if (current && (current.offsetTop < list.scrollTop ||
    current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight)) {
    list.scrollTop = current.offsetTop - list.clientHeight / 2
  }
}

const normalize = text => text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '')
function library() {
  const term = normalize(search.value)
  visible = music.tracks.filter(t => (filter === 'all' || t.kind === filter) &&
    normalize(t.artist + t.title).includes(term))
  updateSkip()
  $('#songEmpty').hidden = !!visible.length
  list.replaceChildren(...visible.map((track, index) => {
    const row = document.createElement('button')
    row.dataset.id = track.id
    row.setAttribute('aria-current', String(track.id === selected?.id))
    const number = document.createElement('b')
    number.textContent = String(index + 1).padStart(2, '0')
    number.setAttribute('aria-hidden', 'true')
    const title = document.createElement('strong')
    title.textContent = track.title
    const artist = document.createElement('span')
    artist.textContent = track.artist
    row.append(number, title, artist)
    row.onclick = () => start(track)
    return row
  }))
  list.scrollTop = 0
}

function changeFilter(button) {
  filter = button.dataset.songs
  for (const item of filters) {
    item.classList.toggle('active', item === button)
    item.setAttribute('aria-pressed', String(item === button))
  }
  library()
}
for (const item of filters) item.onclick = () => changeFilter(item)
search.oninput = library

function time(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}
function sync() {
  const state = music.previewState()
  const active = state.id === selected.id
  const playing = active && state.playing
  const duration = selected.end
  const position = active && Number.isFinite(state.position) ? state.position : 0
  if (play.title !== (playing ? 'Pause' : 'Play')) {
    dialog.classList.toggle('previewing', playing)
    play.title = playing ? 'Pause' : 'Play'
    play.setAttribute('aria-label', play.title)
  }
  $('#musicMuted').hidden = !$('#sound').classList.contains('muted')
  $('#songPosition').textContent = time(position)
  $('#songDuration').textContent = time(duration)
  seek.disabled = !active || !state.loaded
  seek.max = duration || 1
  if (!seek.matches(':active')) seek.value = position
  seek.setAttribute('aria-valuetext', time(position) + ' of ' + time(duration))
}

async function start(track) {
  const state = music.previewState()
  $('#musicNotice').textContent = ''
  if (track !== selected) select(track)
  try {
    if (state.id === track.id && !(state.duration && state.position >= state.duration)) await music.togglePreview()
    else await music.preview(track.id)
  } catch {
    if (dialog.open && selected === track) $('#musicNotice').textContent = 'Could not play this track. Press play to retry.'
  }
  sync()
}
function skip(step) {
  const index = visible.indexOf(selected)
  const next = index === -1 && step === -1 ? visible.length - 1 : (index + step + visible.length) % visible.length
  start(visible[next])
}
play.onclick = () => start(selected)
$('#songPrev').onclick = () => skip(-1)
$('#songNext').onclick = () => skip(1)
seek.oninput = () => music.seek(Number(seek.value))
function updateVolume() {
  volume.value = Math.round(music.volume * 100)
  $('#volumeReadout').textContent = volume.value + '%'
  volume.setAttribute('aria-valuetext', volume.value + '%')
  const fx = $('#effectsVolume')
  fx.value = Math.round(mixEffects.volume * 100)
  $('#effectsReadout').textContent = fx.value + '%'
  fx.setAttribute('aria-valuetext', fx.value + '%')
}
$('#effectsVolume').oninput = e => {
  mixEffects.setVolume(Number(e.target.value) / 100)
  updateVolume()
}
volume.oninput = () => {
  music.setVolume(Number(volume.value) / 100)
  updateVolume()
}
$('#musicMuted').onclick = () => {
  $('#sound').click()
  sync()
}

$('#soundtrack').onclick = () => {
  const fighter = $('#cards .active')?.dataset.fighter
  const track = music.tracks.find(t => t.id === fighter) || music.tracks[0]
  if (!track) return
  music.openPreview()
  search.value = ''
  $('#lyrics').open = matchMedia('(min-width: 690px)').matches
  $('#musicNotice').textContent = ''
  changeFilter(filters[0])
  dialog.showModal()
  select(track)
  updateVolume()
  sync()
  timer = setInterval(sync, 250)
}
dialog.onclose = () => {
  clearInterval(timer)
  music.endPreview()
}
