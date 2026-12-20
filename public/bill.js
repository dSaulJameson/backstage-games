// Walk the roster two seats at a time. The odd final seat pairs with the
// opener, so the next pass also gives everyone a new opponent and side.
export function rotateBill(roster, preview) {
  const bill = document.querySelector('#bill')
  const poster = bill.closest('.poster')
  const pause = document.querySelector('#billPause')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let index = 0, timer, visible = true, paused = motion.matches
  function schedule() {
    clearTimeout(timer)
    pause.textContent = paused ? '▶' : 'Ⅱ'
    pause.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' featured fighters')
    if (!paused && visible && !document.hidden) timer = setTimeout(next, 6200)
  }
  function side(fighter, right) {
    const button = document.createElement('button')
    button.className = right ? 'challenger right' : 'challenger'
    button.dataset.id = fighter.id
    button.setAttribute('aria-label', 'Watch ' + fighter.name + ' special')
    button.setAttribute('aria-haspopup','dialog')
    button.onclick = () => preview(fighter)
    const image = new Image()
    image.alt = ''
    image.src = fighter.card || fighter.portrait
    button.append(image)
    const name = document.createElement('span')
    name.textContent = fighter.shortName || fighter.name
    button.append(name)
    return button
  }
  function show() {
    const pair = [roster[index], roster[(index + 1) % roster.length]]
    bill.classList.add('illustrated')
    bill.replaceChildren(...pair.map((f, i) => side(f, i)))
    schedule()
  }
  function next() {
    index = (index + 2) % roster.length
    show()
  }
  pause.onclick = () => { paused = !paused; schedule() }
  document.querySelector('#billNext').onclick = next
  motion.onchange = () => { paused = motion.matches; schedule() }
  document.addEventListener('visibilitychange', schedule)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    schedule()
  }).observe(poster)
  show()
}
