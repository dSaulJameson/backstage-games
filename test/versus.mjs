import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {versus} from '../versus.mjs'

function setup(){
  const host={bufferedAmount:0}, peer={bufferedAmount:0}
  const game=versus(()=> 'ABCDE',(ws,payload)=>{ws.last=structuredClone(payload)})
  game.handle(host,{type:'create',first:'luis'})
  assert.deepEqual(host.last,{type:'invite',code:'ABCDE'})
  game.handle(peer,{type:'join',code:'ABCDE'})
  assert.equal(host.last.seat,0)
  assert.equal(peer.last.seat,1)
  assert.deepEqual(host.last.state,peer.last.state)
  assert.deepEqual(peer.last.state.players.map(p=>p.id),['luis','jay'])
  return {host,peer,game}
}

test('Private duel seats reject invalid joins, isolate input, and retain quick taps',()=>{
  const {host,peer,game}=setup()
  const other={}
  for(const code of ['ZZZZZ','ABCDE']){
    game.handle(other,{type:'join',code})
    assert.equal(other.last.type,'error')
  }
  for(let i=0;i<180;i++)game.tick()
  assert.equal(peer.last.state.phase,'fight')
  game.handle(host,{type:'input',mask:128})
  game.handle(peer,{type:'input',seat:0,mask:64})
  game.handle(peer,{type:'input',mask:0})
  for(let i=0;i<24;i++)game.tick()
  assert.deepEqual(host.last,peer.last)
  const [a,b]=host.last.state.players
  assert.equal(b.action,'special')
  assert.ok(a.hp<250)
  assert.equal(b.hp,250)
  game.leave(host)
  assert.equal(peer.last.type,'left')
  game.handle(other,{type:'join',code:'ABCDE'})
  assert.equal(other.last.type,'error')
})

test('Duel waits for both rematch votes and sends the final score before stopping',()=>{
  const {host,peer,game}=setup()
  const state=host.duelRoom.state
  state.phase='over'
  state.winner=0
  state.players[0].wins=2
  for(let i=0;i<200;i++)game.tick()
  assert.ok(peer.last.state.age>=136)
  assert.equal(peer.last.state.players[0].wins,2)
  game.handle(peer,{type:'rematch'})
  assert.equal(host.last.type,'challenge')
  assert.equal(host.duelRoom.state.phase,'over')
  game.handle(host,{type:'rematch'})
  assert.equal(peer.last.type,'start')
  assert.equal(peer.last.state.phase,'intro')
  assert.equal(peer.last.state.players[0].wins,0)
})

test('Catalog guests pick their own fighter and share a live special callout through rematch',()=>{
  const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
  const host={bufferedAmount:0},peer={bufferedAmount:0}
  const game=versus(()=> 'ABCDE',(ws,payload)=>{ws.last=structuredClone(payload)},roster)
  game.handle(host,{type:'create',first:'__proto__'})
  assert.equal(host.last.type,'error')
  game.handle(host,{type:'create',first:'tom-segura',second:'luis'})
  game.handle(peer,{type:'join',code:'ABCDE',first:{id:'dan-soder'}})
  assert.equal(peer.last.type,'error')
  game.handle(peer,{type:'join',code:'ABCDE',first:'shane-gillis'})
  const pair=['tom-segura','shane-gillis']
  assert.deepEqual(peer.last.state.players.map(p=>p.id),pair)
  for(let i=0;i<180;i++)game.tick()
  game.handle(peer,{type:'input',mask:64})
  game.tick()
  assert.deepEqual(host.last,peer.last)
  assert.deepEqual(peer.last.state.cinematic,{seat:1,age:0})
  for(let i=0;i<21;i++)game.tick() // Impact at 20, plus one tick for the two-tick network cadence.
  assert.ok(host.last.state.players[1].frame>0)
  assert.equal(host.last.state.players[0].stunnedBy,'shane-gillis')
  assert.deepEqual(peer.last,host.last)
  for(let i=0;i<14;i++)game.tick()
  assert.equal(host.last.state.cinematic,null)
  host.duelRoom.state.phase='over'
  game.handle(host,{type:'rematch',first:'luis'})
  game.handle(peer,{type:'rematch'})
  assert.deepEqual(host.last.state.players.map(p=>p.id),pair)
  assert.equal(peer.last.state.cinematic,null)
})
