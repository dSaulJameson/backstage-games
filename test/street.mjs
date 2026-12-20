import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Session,CPU} from '../public/arcade/session.js'
import {street} from '../public/arcade/street/index.js'
import {BREAK,BLOCK} from '../public/arcade/street/campaign.js'

const roster=JSON.parse(readFileSync(new URL('../roster.json',import.meta.url)))
function campaign(count){
  const seats=Array.from({length:count},(_,i)=>({character:roster[i].id,isBot:true,skill:.62}))
  const run=new Session(new Map([[street.id,street]]),roster,{id:street.id,seats,seed:62})
  run.intro=0
  return run
}

test('All campaign sizes visit four bonus alleys and both bosses before the final payout',()=>{
  for(const count of [1,2,3,4]){
    const run=campaign(count),masks=run.seats.map(()=>CPU),s=run.state
    const breaks=[],bosses=new Set(),phases=new Set(),hazards=new Set()
    for(let tick=0;!run.done&&tick<15000;tick++){
      run.advance(masks)
      if(s.breakTime===BREAK)breaks.push(s.stop)
      if(s.cutin)bosses.add(s.leader.type)
      if(s.leader?.type==='booker')phases.add(s.leader.phase)
      for(const a of s.traps)hazards.add(a.kind)
    }
    assert.ok(run.done&&s.win)
    assert.deepEqual(breaks,[0,1,2,3])
    assert.deepEqual([...bosses],['stag','booker'])
    assert.deepEqual([...phases],[1,2,3])
    assert.deepEqual([...hazards],['shutter','rush','wave'])
    assert.equal(s.camera,BLOCK*4)
    assert.equal(s.totalPasses,12)
  }
})

test('The intermission freezes combat, lets seats change perks and pays each seat once',()=>{
  const run=campaign(3),s=run.state
  s.enemies=[];s.gap=37;s.wave=1
  run.advance([0,0,0])
  assert.equal(s.breakTime,BREAK)
  for(const p of s.players)Object.assign(p,{hp:40,energy:10})
  for(let i=0;i<20;i++)run.advance([0,0,0])
  run.advance([64,64,16])
  run.advance([16,32,64])
  assert.deepEqual(s.players.map(p=>p.perk),[0,1,2])
  assert.equal(s.sceneTick,1)
  while(s.breakTime)run.advance([0,0,0])
  assert.equal(s.players[0].hp,101)
  assert.equal(s.players[1].energy,100)
  assert.equal(s.players[2].points,1500)
  assert.equal(s.tickets.length,3)
  assert.equal(s.cases.length,2)
  run.advance([0,0,0])
  assert.equal(s.players[2].points,1500)
})

test('Timed melee reflects hostile reviews and changes the projectile owner',()=>{
  const run=campaign(1),s=run.state,p=s.players[0],q=s.enemies[0]
  s.enemies=[q]
  Object.assign(q,{x:p.x+198,y:p.y,hp:100,max:100,lock:90})
  s.effects.push({owner:q,kind:'review',lane:p.y,x:p.x+148,y:p.y-95,age:0,life:112,dir:-1,speed:334})
  run.advance([16])
  for(let i=0;i<6;i++)run.advance([0])
  const reply=s.effects.find(e=>e.kind==='reply')
  assert.equal(reply.owner,p)
  assert.equal(reply.dir,1)
  for(let i=0;i<8;i++)run.advance([0])
  assert.equal(q.hp,65)
  assert.equal(p.hp,p.max)
})

test('Jumping clears a locked shutter, while a grounded partner takes the flash',()=>{
  const run=campaign(2),s=run.state,[a,b]=s.players
  b.x=a.x+50;b.y=a.y;b.z=115
  s.traps.push({kind:'shutter',x:a.x,y:a.y,owner:s.enemies[0],age:59,delay:60})
  run.advance([0,0])
  assert.ok(a.hp<a.max)
  assert.equal(b.hp,b.max)
  assert.equal(s.traps.length,0)
})
