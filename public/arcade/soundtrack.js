// The rhythm game supplies its own note chart. Never layer a second beat on it.
export function arcadeTrack(run){
  if(!run)return null
  const {game,state,seats}=run
  if(game.id==='royale'){
    if(!run.done)return 'arcade-hecklers'
    if(!state.champion)return 'draw'
    return state.track.duos?'team':state.champion
  }
  if(!run.done){
    if(game.id==='rock')return null
    return 'arcade-'+(game.mini&&game.id!=='snowball'?'minis':game.id)
  }
  if(game.layout==='coop'){
    if(!state.win)return null
    return seats.length===1?seats[0].character:'team'
  }
  const winners=state.ranking.filter(r=>r.place===1)
  if(!winners.length||winners.length===seats.length)return 'draw'
  if(winners.length>1)return game.layout==='ffa'?'draw':'team'
  return seats[winners[0].index].character
}
