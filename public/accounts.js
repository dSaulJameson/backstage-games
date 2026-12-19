import { applyKeys, keyboard, defaults, keyLabel, allowedKey, sameKeys } from './keyboard.js'

const $ = selector => document.querySelector(selector)
const panel = $('#accountPanel')
const form = $('#credentials')
const board = $('#leaderboard')
const alias = $('#alias')
const combatPage = !!alias || !!document.getElementById('strip')
const playerTag = $('#playerTag')
const password = $('#playerPassword')
const passwordSetup = $('#passwordSetup')
const passwordSaved = $('#passwordSaved')
const error = $('#accountError')
const email = $('#playerEmail')
const defaultHint = $('#accountHint').textContent
let player = null, guestName = '', busy = false, authMode = 'login'
let sessionRequest = 0, boardRequest = 0

// Better Auth manages the session cookie. Never store credentials or tokens here.
async function api(path, body) {
  const response = await fetch('/api/' + path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    ...(body ? { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body) } : {})
  })
  if (!response.ok) throw new Error('Request failed', {cause: response.status})
  return response.status === 204 ? null : response.json()
}

function reflectSession(user) {
  if (player?.id !== user?.id || user?.canSetPassword) passwordSaved.hidden = true
  if (player?.id !== user?.id || !user?.canSetPassword) passwordSetup.reset()
  passwordSetup.hidden = user?.canSetPassword !== true
  if (alias && user && !player) guestName = alias.value
  if (alias && (user || player)) alias.value = user ? user.name : guestName
  player = user
  if (keyPanel.open && player?.id !== editorId) keyPanel.close()
  applyKeys(player?.keyboard)
  if ($('#customize')) $('#customize').textContent = player ? 'Customize keys' : 'Sign in to customize keys'
  if (alias) alias.readOnly = !!player
  $('#account span').textContent = player?.name || 'Sign in'
  $('#account').title = player ? 'Account for ' + player.name : 'Sign in'
  if (alias) $('#playerStatus').textContent = player ? 'Ranked · Account' : 'Guest · Sign in to rank'
  $('#publicName').textContent = player?.name || ''
  $('#rankLogin').hidden = form.hidden = !!player
  $('#myAccount').hidden = !player
}

async function refreshSession() {
  if (busy || saving || $('#select')?.hidden) return
  const request = ++sessionRequest
  try {
    const session = await api('auth/get-session')
    if (request === sessionRequest) reflectSession(session?.user || null)
  } catch {
    // A local server with accounts disabled must still allow guest play.
    if (request === sessionRequest && !player) reflectSession(null)
  }
}

function selectOption(buttons, selected) {
  for (const button of buttons) {
    button.classList.toggle('active', button === selected)
    button.setAttribute('aria-pressed', String(button === selected))
  }
}

const actions = form.querySelectorAll('[data-auth]')
const keyPanel = $('#keyPanel'), keyGrid = $('#keyGrid'), keyStatus = $('#keyStatus')
const layouts = keyPanel.querySelectorAll('[data-layout]')
const saveKeys = $('#saveKeys')
let draft, layout, editorId, listening = null, saving = false

function showKeys(message = '') {
  listening = null
  const combat = layout === 'combat'
  const names = combat ? ['Left','Right','Jump','Block','Punch','Kick','Special']
    : ['Left','Right','Up','Down','Action A','Action B','Action C']
  const columns = combat ? ['Player 1','Local 2'] : ['Primary','Alternate']
  const keys = draft[layout]
  selectOption(layouts, keyPanel.querySelector('[data-layout="'+layout+'"]'))
  keyGrid.replaceChildren()
  for (const name of ['Action', ...columns]) {
    const heading = document.createElement('strong')
    heading.textContent = name
    keyGrid.append(heading)
  }
  names.forEach((name, i) => {
    const label = document.createElement('span')
    label.textContent = name
    keyGrid.append(label)
    columns.forEach((column, j) => {
      const index = i + j * 7
      if (!keys[index]) {
        const empty = document.createElement('span')
        empty.textContent = '—'
        empty.className = 'unused'
        keyGrid.append(empty)
        return
      }
      const button = document.createElement('button')
      button.dataset.slot = index
      button.classList.toggle('changed', keys[index] !== defaults[layout][index])
      button.textContent = keyLabel(keys[index])
      button.setAttribute('aria-label', column+' '+name+', '+button.textContent)
      button.setAttribute('aria-pressed','false')
      button.onblur = () => {
        if (listening !== index) return
        listening = null
        button.textContent = keyLabel(keys[index])
        button.setAttribute('aria-pressed','false')
        keyStatus.textContent = ''
      }
      button.onclick = () => {
        button.focus()
        listening = index
        button.textContent = 'Press key'
        button.setAttribute('aria-pressed','true')
        keyStatus.textContent = column+' · '+name+' — Press a key or Esc to cancel.'
      }
      keyGrid.append(button)
    })
  })
  saveKeys.disabled = sameKeys(draft, keyboard)
  keyStatus.textContent = message || (combat ? 'Local 2 is for a second player sharing your keyboard.'
    : 'These keys apply to all games except Comedy Combat.')
}
function editKeys() {
  if (!player) return openAccount()
  editorId = player.id
  draft = structuredClone(keyboard)
  layout = combatPage ? 'combat' : 'arcade'
  showKeys()
  keyPanel.showModal()
}
$('#editKeys').onclick = editKeys
if ($('#customize')) $('#customize').onclick = editKeys
keyPanel.querySelector('.close').onclick = () => keyPanel.close()
keyPanel.oncancel = e => { if (saving) e.preventDefault() }
for (const tab of layouts) tab.onclick = () => { layout = tab.dataset.layout; showKeys() }
keyPanel.onkeydown = e => {
  if (listening === null || saving) return
  const index = listening
  if (e.code === 'Tab') return
  e.preventDefault()
  e.stopPropagation()
  if (e.repeat) return
  if (e.code === 'Escape') showKeys()
  else {
    if (e.metaKey || e.ctrlKey || e.altKey || !allowedKey(e.code)) {
      keyStatus.textContent = 'Use a single letter, number, arrow, punctuation key, Shift, Enter or Space. Esc cancels.'
      return
    }
    const row = draft[layout], other = row.indexOf(e.code)
    const previous = row[index]
    if (other >= 0) row[other] = previous
    row[index] = e.code
    showKeys(other >= 0 && other !== index ? 'Swapped '+keyLabel(previous)+' and '+keyLabel(e.code)+'.' : '')
  }
  keyGrid.querySelector('[data-slot="'+index+'"]').focus()
}
$('#resetKeys').onclick = () => {
  draft[layout] = [...defaults[layout]]
  showKeys('Defaults restored for this layout. Save to keep them.')
}
saveKeys.onclick = async () => {
  if (saving || player?.id !== editorId) return
  saving = true
  sessionRequest++
  const value = sameKeys(draft, defaults) ? null : draft
  for (const button of keyPanel.querySelectorAll('button')) button.disabled = true
  keyStatus.textContent = 'Saving…'
  try {
    await api('auth/keyboard', { userId: editorId, keyboard: value })
    player.keyboard = value
    applyKeys(value)
    showKeys('Saved to your account. Your keys are ready to use.')
  } catch (e) {
    keyStatus.textContent = e.cause === 401 ? 'Account changed or session expired. Sign in again.' : 'Could not save. Please try again.'
  } finally {
    saving = false
    for (const button of keyPanel.querySelectorAll('button')) button.disabled = false
    saveKeys.disabled = sameKeys(draft, keyboard)
  }
}
function selectAction(button) {
  selectOption(actions, button)
  authMode = button.dataset.auth
  const registering = authMode === 'register', magic = authMode === 'magic'
  $('#linkSent').hidden = true
  $('#accountFields').hidden = false
  $('#accountHint').textContent = magic
    ? 'Get a sign-in link by email. New players can choose a name or leave it blank for an automatic one.'
    : defaultHint
  playerTag.disabled = playerTag.parentElement.hidden = authMode === 'login'
  playerTag.required = registering
  $('#optionalTag').hidden = !magic
  password.disabled = password.parentElement.hidden = magic
  password.autocomplete = registering ? 'new-password' : 'current-password'
  password.placeholder = registering ? 'At least 8 characters' : ''
  password.value = ''
  $('#authenticate').textContent = magic ? 'Email me a link' : button.textContent
  error.textContent = ''
}
for (const button of actions) button.onclick = () => selectAction(button)
$('#newLink').onclick = () => {
  selectAction($('[data-auth="magic"]'))
  email.focus()
}

function openAccount() {
  selectAction(actions[0])
  if (!player) playerTag.value = alias?.value.trim() || ''
  panel.showModal()
  if (!player) email.focus()
}
$('#account').onclick = openAccount
if (alias) $('#playerStatus').onclick = openAccount
for (const dialog of [panel, board, $('#contactPanel')]) {
  dialog.querySelector('.close').onclick = () => dialog.close()
}
$('#guestPlay').onclick = () => panel.close()
panel.onclose = () => {
  form.reset()
  passwordSetup.reset()
  passwordSaved.hidden = true
  $('#linkAddress').textContent = ''
}
panel.oncancel = event => { if (busy) event.preventDefault() }

async function authenticate(action, payload) {
  if (busy) return
  busy = true
  sessionRequest++
  error.textContent = ''
  const buttons = panel.querySelectorAll('button')
  const submit = action === 'sign-out' ? $('#signOut') : action === 'set-password' ? $('#setPassword') : $('#authenticate')
  const label = submit.textContent
  submit.textContent = 'Please wait…'
  for (const button of buttons) button.disabled = true
  try {
    const result = await api('auth/' + action, payload)
    if (action === 'set-password') {
      if (result?.status !== true) throw new Error('Password not saved')
      passwordSetup.reset()
      passwordSetup.hidden = true
      passwordSaved.hidden = false
      return
    }
    if (action === 'sign-in/magic-link') {
      if (result?.status === false || result?.success === false) throw new Error('Email unavailable')
      $('#linkAddress').textContent = payload.email
      $('#accountFields').hidden = true
      $('#linkSent').hidden = false
      return
    }
    const session = action === 'sign-out' ? null : await api('auth/get-session')
    if (action !== 'sign-out' && !session?.user) {
      error.textContent = 'Could not confirm your sign-in. Allow cookies and try again.'
      return
    }
    reflectSession(session?.user || null)
    panel.close()
  } catch (e) {
    if (e.cause === 429) error.textContent = 'Too many attempts. Please wait a minute before trying again.'
    else if (action === 'set-password') {
      error.textContent = [401, 403].includes(e.cause)
        ? 'Sign in with a fresh magic link before setting a password.'
        : 'Could not save your password. Use 8–128 characters and try again.'
    } else if (action === 'sign-in/magic-link') {
      if ([400, 422].includes(e.cause)) error.textContent = 'Check your email address and player name and try again.'
      else if ([404, 503].includes(e.cause)) error.textContent = 'Email links are unavailable right now. Use a password or play as a guest.'
      else if (e.name === 'TimeoutError') error.textContent = 'Delivery could not be confirmed. Check your inbox before requesting a new link.'
      else error.textContent = 'Could not send your sign-in link. Try again later or use a password.'
    } else if ([400, 401, 422].includes(e.cause) && action !== 'sign-out') {
      error.textContent = authMode === 'register'
        ? 'Could not create your account. Check your details or sign in if you already have one.'
        : 'Check your email and password and try again.'
    } else error.textContent = 'The account service is unavailable. Please try again later.'
  } finally {
    busy = false
    submit.textContent = label
    for (const button of buttons) button.disabled = false
    if (action === 'set-password' && !passwordSaved.hidden) refreshSession()
  }
}

form.onsubmit = event => {
  event.preventDefault()
  if (busy || !$('#linkSent').hidden) return
  const payload = {email: email.value.trim()}
  if (authMode === 'magic' && !combatPage) payload.arcade = true
  if (authMode !== 'magic') payload.password = password.value
  if (authMode === 'register' || (authMode === 'magic' && playerTag.value.trim())) {
    payload.name = playerTag.value.trim()
    if (!payload.name || /[<>\p{C}]/u.test(payload.name)) {
      error.textContent = 'Choose a public name without control characters or angle brackets.'
      playerTag.focus()
      return
    }
  }
  const paths = {login: 'sign-in/email', register: 'sign-up/email', magic: 'sign-in/magic-link'}
  authenticate(paths[authMode], payload)
}
$('#signOut').onclick = () => authenticate('sign-out', {})
passwordSetup.onsubmit = event => {
  event.preventDefault()
  if (busy || passwordSetup.hidden || !player?.canSetPassword) return
  const newPassword = $('#newPassword').value
  if (newPassword.length < 8 || newPassword.length > 128) {
    error.textContent = 'Use 8–128 characters for your password.'
    return
  }
  authenticate('set-password', {newPassword})
}

const periods = board.querySelectorAll('[data-period]')
const resetTime = {
  daily: 'Resets at midnight Eastern time.',
  weekly: 'Resets at midnight Eastern time every Monday.',
  monthly: 'Resets at midnight Eastern time on the first of each month.'
}
const easternDay = new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York'})
let rolloverTimer
// An open leaderboard should roll over too, even if the tab slept through midnight.
function watchRollover(button, day) {
  clearTimeout(rolloverTimer)
  rolloverTimer = setTimeout(() => {
    if (!board.open) return
    if (day !== easternDay.format(Date.now())) loadBoard(button)
    else watchRollover(button, day)
  }, 60_000 - Date.now() % 60_000 + 250)
}
board.addEventListener('close', () => clearTimeout(rolloverTimer))
async function loadBoard(button) {
  watchRollover(button, easternDay.format(Date.now()))
  const request = ++boardRequest
  selectOption(periods, button)
  const {period} = button.dataset
  $('#rankTime').textContent = resetTime[period]
  const message = $('#rankMessage')
  message.textContent = 'Loading wins…'
  const table = board.querySelector('table')
  table.hidden = true
  try {
    const {entries} = await api('leaderboard?period=' + period)
    if (request !== boardRequest) return
    table.tBodies[0].replaceChildren()
    let rank = 0
    entries.forEach(({name, wins}, index) => {
      if (wins !== entries[index - 1]?.wins) rank = index + 1
      const row = table.tBodies[0].insertRow()
      row.dataset.rank = rank
      row.insertCell().textContent = rank
      const cell = row.insertCell()
      cell.dir = 'auto'
      cell.textContent = name
      row.insertCell().textContent = wins
    })
    table.hidden = !entries.length
    message.textContent = entries.length ? '' : 'No wins yet. Take the first spot!'
  } catch {
    if (request === boardRequest) message.textContent = 'Leaderboard unavailable. Try again later.'
  }
}
for (const button of periods) button.onclick = () => loadBoard(button)
$('#rankings').onclick = () => {
  board.showModal()
  loadBoard(periods[0])
}
$('#rankLogin').onclick = () => {
  board.close()
  openAccount()
}

const landing = new URL(location.href)
const contact = $('#contactPanel')
const feedback = $('#contactForm')
const status = $('#contactStatus')
const fields = feedback.elements
const send = feedback.querySelector('button')
function chooseTopic() {
  fields.comic.disabled = fields.comic.parentElement.hidden = fields.topic.value !== 'move'
  fields.comic.required = !fields.comic.disabled
}
function openContact(comic = '') {
  feedback.reset()
  feedback.hidden = false
  status.textContent = ''
  fields.topic.value = comic ? 'move' : 'idea'
  fields.comic.value = comic
  fields.email.value = player?.email || ''
  chooseTopic()
  contact.showModal()
  contact.scrollTop = 0
}
fields.topic.onchange = chooseTopic
$('#contactOpen').onclick = () => openContact()
if ($('#contactNav')) $('#contactNav').onclick = () => openContact()
if ($('#suggestMove')) $('#suggestMove').onclick = () => openContact($('#showcase h2').textContent)
contact.oncancel = event => { if (send.disabled) event.preventDefault() }
feedback.onsubmit = async event => {
  event.preventDefault()
  if (send.disabled) return
  const data = Object.fromEntries(new FormData(feedback))
  send.disabled = contact.querySelector('.close').disabled = true
  status.textContent = 'Sending…'
  try {
    if (!(await api('contact', data))?.status) throw new Error()
    feedback.reset()
    feedback.hidden = true
    status.textContent = 'Thanks! Your message is on its way to Saul.'
  } catch (e) {
    status.textContent = e.cause === 429 ? 'Please wait a minute before sending another message.'
      : e.cause === 400 ? 'Check your email and fill in all the fields.'
      : 'Delivery couldn’t be confirmed. You can email Saul directly below.'
  } finally {
    send.disabled = contact.querySelector('.close').disabled = false
    status.focus()
  }
}

if (landing.searchParams.get('magic') === 'invalid') {
  landing.searchParams.delete('magic')
  history.replaceState(history.state, '', landing)
  openAccount()
  selectAction($('[data-auth="magic"]'))
  error.textContent = 'That link expired, was already used or is invalid. Request a new link to sign in.'
}
refreshSession()
window.addEventListener('focus', refreshSession)
window.addEventListener('pageshow', event => { if (event.persisted) refreshSession() })
new MutationObserver(refreshSession).observe($('#select') || $('#library'), {attributeFilter: ['hidden']})
