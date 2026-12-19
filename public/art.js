// Match the release directory of this module, including on a warm browser
// cache. In an unversioned local build this simply returns the original path.
export function art(path) {
  return new URL('.' + path, import.meta.url).pathname
}

export async function loadRoster() {
  const response = await fetch('/roster.json', {cache:'no-cache'})
  if (!response.ok) throw new Error('Roster unavailable')
  const roster = await response.json()
  for (const fighter of roster) {
    if (fighter.card) fighter.card = art(fighter.card)
    if (fighter.portrait) fighter.portrait = art(fighter.portrait)
  }
  return roster
}
