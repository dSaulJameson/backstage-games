import {test} from 'node:test'
import {actionLabel,actionText} from '../public/arcade/input.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog} from '../public/arcade/catalog.js'
import {CPU,Session} from '../public/arcade/session.js'
import {createArcade} from '../arcade.mjs'

const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
for(const id of ['empire','tour'])test(id+' accepts one tap per prompt from its owner and replays on both clients',()=>{
  const arcade=createArcade(roster,()=> 'BOARD',(ws,msg)=>{ws.msg=msg})
  const seats=[{bufferedAmount:0},{bufferedAmount:0}]
  const [a,b]=seats
  arcade.handle(a,{type:'create',id,count:2,character:roster[0].id})
  arcade.handle(b,{type:'join',code:'BOARD',character:roster[1].id})
  arcade.handle(a,{type:'start'})
  const server=a.arcadeRoom.session
  const copies=seats.map(ws=>new Session(catalog,roster,ws.msg.config))
  const tick=()=>{
    arcade.tick()
    seats.forEach((ws,i)=>copies[i].advance(ws.msg))
  }
  const s=server.state,player=s.board.prompt.player
  const owner=seats[player],rival=seats[1-player]
  const msg={type:'choice',promptId:s.promptId,index:0}
  arcade.handle(owner,msg)
  while(server.intro){tick();assert.equal(a.msg[player],0)}
  arcade.handle(rival,msg)
  for(const index of [null,'0',-1,0.5,s.options.length])arcade.handle(owner,{...msg,index})
  arcade.handle(owner,{...msg,promptId:s.promptId-1})
  tick()
  assert.deepEqual(a.msg,[0,0])
  arcade.handle(owner,msg)
  arcade.handle(owner,{...msg,index:s.options.length-1})
  tick()
  assert.equal(a.msg[player],CPU+1)
  assert.equal(s.promptId,msg.promptId+1)
  assert.ok(s.delay>0)
  while(s.delay){
    arcade.handle(seats[s.board.prompt.player],{...msg,promptId:s.promptId})
    tick()
    assert.deepEqual(b.msg,[0,0])
  }
  arcade.handle(seats[s.board.prompt.player],msg)
  tick()
  assert.deepEqual(a.msg,[0,0])
  const next=s.board.prompt.player
  arcade.handle(seats[next],{type:'choice',promptId:s.promptId,index:'auto'})
  tick()
  assert.equal(a.msg[next],64)
  for(const copy of copies){
    assert.deepEqual(JSON.stringify(copy.state.board),JSON.stringify(s.board))
    assert.deepEqual(copy.state.options,s.options)
  }
})

test('arcade prompts follow the active control scheme without changing articles',()=>{
  assert.equal(actionText('A merch box. Hold A for a combo. B pins a fallen rival. Tap C when grabbed.'),'A merch box. Hold Space for a combo. V pins a fallen rival. Tap B when grabbed.')
  assert.equal(actionLabel('B','keyboard',[null,null,null,null,'KeyQ','KeyR','KeyT']),'R')
  assert.equal(actionLabel('C','touch'),'C')
  assert.equal(actionLabel('C','pad'),'Left')
})
