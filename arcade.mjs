import {isLook,THROW} from './public/arcade/royale/look.js'
import {randomInt} from 'node:crypto'
import {catalog} from './public/arcade/catalog.js'
import {CPU,Session,supports} from './public/arcade/session.js'

export function createArcade(roster,codeFor,send){
  const rooms=new Map()
  const ids=new Set(roster.map(f=>f.id))
  function all(r,msg){
    for(const seat of r.seats)if(seat.socket){
      if(seat.socket.bufferedAmount>262144)seat.socket.terminate()
      else send(seat.socket,msg)
    }
  }
  function settings(r){
    return {id:r.game.id,course:r.course,seats:r.seats.map(p=>({character:p.character,isBot:!p.socket,skill:p.skill}))}
  }
  function lobby(r){
    const message={type:'lobby',code:r.code,...settings(r)}
    r.seats.forEach((seat,me)=>{
      if(seat.socket)send(seat.socket,{...message,me,host:seat.socket===r.host})
    })
  }
  function attach(ws,r,seat,character){
    ws.arcadeRoom=r
    ws.player=seat
    Object.assign(seat,{socket:ws,character,mask:0,taps:0})
    r.host??=ws
    lobby(r)
  }
  function leave(ws){
    const r=ws.arcadeRoom
    if(!r)return
    ws.player.socket=null
    ws.player=ws.arcadeRoom=null
    if(r.host===ws)r.host=r.seats.find(p=>p.socket)?.socket
    if(!r.host)return rooms.delete(r.code)
    if(!r.session)lobby(r)
    else all(r,{type:'handover',host:r.seats.findIndex(s=>s.socket===r.host)})
  }
  function handle(ws,m){
    const fail=message=>send(ws,{type:'error',message})
    if(!m||typeof m!=='object')return fail('Invalid request.')
    let r=ws.arcadeRoom
    if(!r){
      if(!ids.has(m.character))return fail('Pick a comic.')
      if(m.type==='create'){
        const game=catalog.get(m.id)
        if(!game||!supports(game,m.count))return fail('Invalid game or seat count.')
        if(rooms.size>=64)return fail('Arcade is full. Try later.')
        const seats=[]
        for(let i=0;i<m.count;i++){
          const available=roster.filter(f=>f.id!==m.character&&!seats.some(s=>s.character===f.id))
          const pool=available.length?available:roster
          seats.push({character:pool[randomInt(pool.length)].id,skill:.62,socket:null})
        }
        // The host takes seat zero. Give the featured opponent an editable CPU seat.
        const rival=m.character==='zac-amico'?'luis-j-gomez':'zac-amico'
        if(game.id==='wrestling'&&ids.has(rival)){
          const slot=seats.findIndex(p=>p.character===rival)
          if(slot>1)seats[slot].character=seats[1].character
          seats[1].character=rival
        }
        const course=game.courses?Object.keys(game.courses)[0]:undefined
        r={game,code:codeFor(rooms),seats,course}
        if(game.courses&&typeof m.course==='string'&&Object.hasOwn(game.courses,m.course))r.course=m.course
        rooms.set(r.code,r)
      }else if(m.type==='join'){
        r=rooms.get(String(m.code).toUpperCase())
        if(!r)return fail('No arcade room with that code.')
        if(r.session)return fail('That game has already started.')
      }else return fail('Create or join a room first.')
      const seat=r.seats.find(p=>!p.socket)
      if(!seat)return fail('Room full.')
      const taken=r.seats.some(p=>p.socket&&p.character===m.character)
      const character=taken?roster.find(f=>!r.seats.some(p=>p.character===f.id))?.id:null
      return attach(ws,r,seat,character??m.character)
    }
    if(m.type==='leave')return leave(ws)
    if(m.type==='choice'){
      // The client only sends an index into the server's pending menu. Never
      // accept client-supplied trades, die rolls or amounts.
      const run=r.session,s=run?.state
      if(!run||run.intro||run.rest||run.done||!s.board?.prompt||!s.options||s.delay||s.promptId!==m.promptId)return
      if(r.seats[s.board.prompt.player]!==ws.player)return
      if(m.index!=='auto'&&(!Number.isInteger(m.index)||!s.options[m.index]))return
      ws.player.choice??=m.index
      return
    }
    if(m.type==='input'){
      // Royale alone carries a quantized direction above the seven controls.
      // Never accept a CPU sentinel or a board choice from the wire.
      const royale=r.game.id==='royale',value=m.value
      if(!r.session||!Number.isInteger(value)||value<0||value>0xffffffff)return
      const mask=royale?value&~THROW:value
      const aimed=royale&&(isLook(mask)||mask>=256&&mask<257*256&&!(mask&128)&&!!(mask&16))
      if(mask<CPU||aimed){
        const actions=royale?112|THROW:112
        const taps=value&~ws.player.mask&actions
        if(aimed&&(taps&(16|THROW)))ws.player.aim=mask&~112
        ws.player.taps|=taps
        ws.player.mask=value
      }
      return
    }
    if(ws===r.host&&m.type==='reset'&&r.session){
      r.session=null
      return lobby(r)
    }
    if(r.session)return fail('Already playing.')
    if(m.type==='pick'){
      const seat=r.seats[m.seat]
      if(!Number.isInteger(m.seat)||!seat||(seat!==ws.player&&(ws!==r.host||seat.socket)))return fail('Pick your own seat.')
      if(ids.has(m.character))seat.character=m.character
      if(!seat.socket&&[.25,.62,.92].includes(m.skill))seat.skill=m.skill
      return lobby(r)
    }
    if(ws!==r.host)return fail('Host only.')
    if(m.type==='course'){
      if(!r.game.courses||typeof m.course!=='string'||!Object.hasOwn(r.game.courses,m.course))return fail('Invalid course.')
      r.course=m.course
      return lobby(r)
    }
    if(m.type==='start'){
      const config={...settings(r),seed:randomInt(2**32)}
      for(const p of r.seats){p.mask=p.taps=p.aim=0;p.choice=null}
      r.session=new Session(catalog,roster,config)
      all(r,{type:'start',config})
    }
  }
  function tick(){
    for(const r of rooms.values()){
      const run=r.session
      if(!run||run.done)continue
      try{
        const masks=r.seats.map(p=>{
          // Auto-pick is identical to the C button for all peers.
          const m=!p.socket?CPU:p.choice==='auto'?64:p.choice!=null?CPU+1+p.choice:((p.taps&~p.mask&(16|THROW))&&p.aim?(p.mask&(112|THROW))|p.aim:p.mask)|p.taps
          p.aim=p.taps=0;p.choice=null
          return m>>>0
        })
        run.advance(masks)
        all(r,masks)
        if(run.done)all(r,{type:'finish',ranking:run.state.ranking})
      }catch(error){
        console.error('Arcade round aborted',r.game.id,error)
        r.session=null
        lobby(r)
        all(r,{type:'error',message:'Round interrupted. Try again.'})
      }
    }
  }
  return {rooms,handle,leave,tick}
}
