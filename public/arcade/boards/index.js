// Server and clients only need the roster, seed, and sequenced player inputs.
import * as tour from './tour/rules.js'
import { botAction as tourBot } from './tour/bot.js'
import * as empire from './empire/rules.js'
import { botAction as empireBot } from './empire/bot.js'
import { ITEMS, BONUS_STARS } from './tour/content.js'
import { DEEDS, cardOf } from './empire/content.js'
import { choices, venueNames } from './choices.js'
import { draw } from './view.js'

const controls={move:'Select',a:'Confirm',b:'Roll / pass',c:'Auto-pick'}
const titles={
  tour:{name:'Headliner Tour', blurb:'Race to the next headline spot. Play a mini game after every round.',
    howTo:['Collect cash and book stars on a five-round tour.','Win the mini games and earn two bonus awards.','Most stars wins. Cash breaks ties.']},
  empire:{name:'Club Empire', blurb:'Buy clubs, trade venues and collect fees across the comedy circuit.',
    howTo:['Buy clubs. Rivals pay you when they visit.','Own every venue in a color group to unlock upgrades.','Highest net worth after 12 rounds wins.']}
}
function finish(s){
  const b=s.board
  const places=(s.tour?tour:empire).standings(b)
  s.finished=true
  s.ranking=b.players.map((p,i)=>({
    index:i, place:places[i], stat:s.tour?p.stars+(p.stars===1?' star':' stars')+' / $'+p.cookies:'$'+empire.worth(b,i)+' net worth'
  })).sort((a,b)=>a.place-b.place)
}
function make(id,{participants,roster,seed}){
  const line=participants.map(p=>{
    const c=roster.find(r=>r.id===p.character)
    return {id:p.character,name:c?.name||p.character,isBot:p.isBot,skill:p.skill}
  })
  const isTour=id==='tour'
  const board=isTour ? tour.createBoard(line,{seed,rounds:5}) : empire.createTown(line,{seed,rounds:12})
  board.events.length=0
  return {tour:isTour,board,events:[],finished:false,ranking:null,needsMini:false,
    cursor:0,options:choices(board),dir:0,repeat:0,delay:0,age:0,time:0,
    promptId:seed>>>0,rollTime:-10,dice:[],trails:[],headline:isTour?'Your first headline awaits':'Build a circuit of your own'}
}
const wildCards={
  snowday:'Sponsor bonus', sledrace:'Express ride', ambush:'Heckler attack', mitten:'Lost your mic',
  cocoa:'Guest spot', roofsnow:'Pay it forward', carolers:'Tip the opener', sweater:'Underdog fund',
  gift:'Green room perk', wind:'Venue change', snowman:'Tour bonus', exchange:'Swap perks'
}

// Store only the most recent movement and recap. No presentation state is
// needed to replay the underlying turn, and no player can send a cash amount.
function answer(s,action) {
  const b=s.board
  const old=b.players.map(p=>({pos:p.pos,cash:p.cookies}))
  const actor=b.prompt.player
  if (!(s.tour?tour:empire).act(b,action)) throw Error('Unexpected board choice '+action.type)
  s.trails=old.map(p=>[p.pos])
  let tag=''
  const roll=b.events.find(e=>e.type==='roll')
  if(roll) {
    s.rollTime=s.time
    s.dice=roll.dice
    s.rolledBy=actor
  }
  else if (actor!==b.prompt?.player) s.dice=[]
  for(const e of b.events) {
    if(e.type==='step')s.trails[e.player].push(e.to)
    if(e.type==='land'&&!tag)tag=s.tour?'On tour':'On the road'
    if(e.type==='card')tag=cardOf(e.deck,e.id).title
    if(e.type==='venue')tag=venueNames[e.key]
    if(e.type==='globe')tag=wildCards[e.card]
    if(e.type==='starBuy')tag='Headline booked!'
    if(e.type==='starTooPoor')tag='Short of cash'
    if(e.type==='buy')tag='Bought '+DEEDS[e.deed].name
    if(e.type==='visit')tag='Paid '+b.players[e.owner].name
    if(e.type==='trade')tag=e.accepted?'Deal closed':'Offer turned down'
    if(e.type==='minigameResult')tag=e.name+' payouts'
    if(e.type==='itemGet'||e.type==='itemUse')tag=(e.type==='itemUse'?'Used ':'Got ')+ITEMS[e.item].name
    if(e.type==='timeout')tag='Benched'
    if(e.type==='bonusStar'&&e.players.length)tag=BONUS_STARS[e.id].title
    if(e.type==='roll')s.events.push({type:'roll'})
    if(['buy','starBuy','jarWin','build','itemGet'].includes(e.type))s.events.push({type:'coin'})
    if(e.type==='gameOver')s.events.push({type:'win'})
  }
  for(const p of b.players) if(s.trails[p.id].at(-1)!==p.pos)s.trails[p.id].push(p.pos)
  const delta=actor===undefined?0:b.players[actor].cookies-old[actor].cash
  const headline=[actor===undefined?'':'P'+(actor+1),tag||'Next up',delta?(delta>0?'+$':'-$')+Math.abs(delta):''].filter(Boolean)
  s.headline=headline.join('    ')
  s.changes=b.players.map((p,i)=>p.cookies-old[i].cash)
  s.changedAt=s.time
  s.promptId++
  b.events.length=0
  s.options=choices(b)
  s.cursor=0
  s.dir=0
  s.repeat=0
  s.age=0
  s.delay=Math.min(82,Math.max(...s.trails.map(t=>t.length-1))*5+14)+(roll?18:0)
  if (b.over) finish(s)
}

function bot(s,index) {
  return {mx:0,my:0,a:false,b:false,c:index===s.board.prompt?.player&&s.age>=31}
}
function step(s,inputs,dt) {
  if(s.finished||s.needsMini)return
  s.time+=dt
  if (s.time>=899) return finish(s)
  const q=s.board.prompt
  if (s.delay>0){s.delay--;return}
  if(q.kind==='minigame'){s.needsMini=true;return}
  s.age++
  const i=inputs[q.player]||{}
  const dir=Math.sign(i.my||i.mx||0)
  if (dir && (dir!==s.dir||--s.repeat<=0)) {
    s.cursor=(s.cursor+dir+s.options.length)%s.options.length
    s.repeat=dir!==s.dir?19:7
  }
  s.dir=dir
  if(Number.isInteger(i.choice)&&s.options[i.choice])s.cursor=i.choice
  if(i.c||s.age>=1200) {
    answer(s,(s.tour?tourBot:empireBot)(s.board))
  } else if (i.a||i.b||i.choice===s.cursor) {
    let opt=s.options[s.cursor]
    if (i.b) opt=s.options.find(o=>o.action.yes===false||o.action.type==='cancel')||s.options[0]
    const action={...opt.action}
    if(action.type==='goal') action.scored=Math.abs((s.age%90)-45)<17
    answer(s,action)
  }
}
function afterMini(s,{name,results}) {
  if(!s.needsMini)throw Error('No tour intermission')
  s.needsMini=false
  answer(s,{type:'minigame',result:{name,results}})
}
export const games=Object.keys(titles).map(id=>({
  id,...titles[id],controls,layout:'ffa',minPlayers:2,maxPlayers:4,duration:900,
  create:args=>make(id,args),bot,step,draw,...(id==='tour'?{afterMini}:{})
}))
