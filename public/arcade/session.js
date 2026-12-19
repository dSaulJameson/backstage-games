import {steer,THROW} from './royale/look.js'
// The same fixed-step simulation runs on the server and each client. The server
// owns the seed, seats, tick order, accepted inputs, game changes and outcome.
export const DT=1/60
export const CPU=128
function random(seed) {
  let n=seed>>>0
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
}
export function decode(mask,previous=0){
  const tap=mask&~previous
  return {mx:+!!(mask&2)-!!(mask&1),my:+!!(mask&8)-!!(mask&4),
    a:!!(tap&16),b:!!(tap&32),c:!!(tap&64),aHeld:!!(mask&16),bHeld:!!(mask&32),cHeld:!!(mask&64)}
}
export function supports(game,n){
  return Number.isInteger(n)&&n>=game.minPlayers&&n<=game.maxPlayers&&
    (game.layout==='ffa'||game.layout==='coop'||n===4)
}
export function lineup(game,seats,seed){
  const solo=seed%seats.length
  return seats.map(({character,skill,isBot},index)=>({index,character,isBot,skill,
    team:game.layout==='coop'?0:game.layout==='2v2'?index%2:game.layout==='1v3'?+(index!==solo):index}))
}
export class Session {
  constructor(catalog,roster,config){
    this.catalog=catalog
    this.roster=roster
    this.seats=config.seats
    this.course=config.course
    this.root=catalog.get(config.id)
    this.random=random(config.seed)
    this.cycle=[]
    this.start(this.root,config.seed)
  }
  start(game,seed){
    this.game=game
    this.participants=lineup(game,this.seats,seed)
    this.state=game.create({participants:this.participants,rng:random(seed),seed,roster:this.roster,course:this.course})
    this.ticks=0
    this.intro=this.tour?300:156
    this.previous=[]
  }
  advance(masks){
    if(this.done)return []
    if(this.rest>0){
      if(--this.rest===0){
        const results=this.summary
        Object.assign(this,this.tour)
        this.tour=this.summary=null
        this.game.afterMini(this.state,results)
        this.previous=masks
      }
      return []
    }
    if(this.intro>0){this.intro--;this.previous=masks;return []}
    const {game,state}=this
    if(game.layout==='coop')state.players.forEach((p,i)=>{p.human=masks[i]!==CPU})
    // Values above the CPU sentinel are one-shot board menu selections.
    const inputs=masks.map((m,i)=>m===CPU ? game.bot(state,i,DT) :
      game.id==='royale'?steer(m&~THROW,{...decode(m&127,this.previous[i]&127),throw:!!(m&~this.previous[i]&THROW)}):
      m>CPU&&state.board ? {choice:m-CPU-1} : decode(m,this.previous[i]>CPU?0:this.previous[i]))
    this.previous=masks
    game.step(state,inputs,DT)
    this.ticks++
    const events=state.events?.splice(0)??[]
    if(state.needsMini&&!this.tour){
      if(!this.cycle.length){
        this.cycle=[...this.catalog.values()].filter(g=>g.mini&&supports(g,this.seats.length))
      }
      const [mini]=this.cycle.splice(Math.floor(this.random()*this.cycle.length),1)
      if(!mini)throw Error('No suitable intermission game')
      this.tour={game,state,ticks:this.ticks,participants:this.participants}
      this.start(mini,Math.floor(this.random()*2**32))
      return []
    }
    if(!state.finished&&this.ticks>=game.duration*60){
      state.finished=true
      state.ranking=this.seats.map((_,index)=>({index,place:1,stat:'Time limit'}))
    }
    if(state.finished){
      if(!this.tour)this.done=true
      else{
        this.summary={name:game.name,results:this.seats.map((_,index)=>{
          const row=state.ranking.find(r=>r.index===index)
          return {...row,cookies:[10,7,4,2][row.place-1]}
        })}
        this.rest=180
      }
    }
    return events
  }
}
