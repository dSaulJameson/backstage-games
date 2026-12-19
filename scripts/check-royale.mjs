// node scripts/check-royale.mjs [--frames] — exercise the real server and two independent browsers.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {createGameServer} from '../server.mjs'
import {catalog} from '../public/arcade/catalog.js'
import {CPU,Session} from '../public/arcade/session.js'

const roster=JSON.parse(readFileSync('roster.json'))
const {http,sockets}=createGameServer(roster,{revision:'c'.repeat(40)})
const errors=[]
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+http.address().port+'/'
let browser
async function open(phone=false){
  const page=await browser.newPage(phone?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1320,height:890}})
  const peer={page,frames:[]}
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())})
  // Inspect what the server accepted, including very short taps between ticks.
  page.on('websocket',ws=>{
    if(new URL(ws.url()).pathname!=='/arcade-ws')return
    ws.on('framereceived',({payload})=>{
      const msg=JSON.parse(payload)
      if(msg.type==='start'){peer.config=msg.config;peer.frames=[]}
      else if(msg.type==='error')errors.push(msg.message)
      else if(Array.isArray(msg))peer.frames.push(msg)
    })
  })
  await page.goto(base)
  await page.waitForSelector('[data-game=tug]',{state:'attached'})
  assert.equal(await page.locator('[data-game]').count(),catalog.size)
  return peer
}
async function playing({page},name){
  await page.waitForSelector('#monitor[data-gameplay=royale]')
  await page.waitForSelector('#overlay',{state:'hidden'})
  await page.waitForFunction(()=>{
    const pixels=document.querySelector('#field').getContext('2d').getImageData(320,180,640,360).data
    const colors=new Set()
    for(let i=0;i<pixels.length;i+=128)colors.add(pixels[i])
    return colors.size>30
  })
  if(process.argv.includes('--frames')){
    mkdirSync('.cache/arcade',{recursive:true})
    await page.screenshot({path:'.cache/arcade/royale-'+name+'.jpg',quality:92})
  }
}
async function frame(peer,from,seat,match,label){
  const end=Date.now()+5000
  while(Date.now()<end){
    for(;from<peer.frames.length;from++)if(match(peer.frames[from][seat]))return from
    await delay(20)
  }
  assert.fail('No '+label+' from P'+(seat+1)+' in server ticks. Last masks '+JSON.stringify(peer.frames.slice(-3))+' '+errors.join('\n'))
}
const aimed=m=>(m&255)===16&&(m>>8)>0&&(m>>8)<=256
try{
  browser=await chromium.launch({headless:true})
  const host=await open(),p=host.page
  await p.click('[data-game=royale]')
  await p.waitForSelector('#setup[data-gameplay=royale]')
  const modes=await p.locator('#course option').evaluateAll(nodes=>nodes.map(n=>[n.value,n.textContent]))
  assert.deepEqual(modes.map(([key])=>key),['city','pairs','strip','stripPairs'])
  for(const [key,label] of modes)assert.match(label,/pairs/i.test(key)?/duos/i:/solo/i)
  await p.selectOption('#course','strip')
  await p.selectOption('#count','1')
  await p.click('#quick')
  await playing(host,'solo')
  assert.equal(host.config.id,'royale')
  assert.equal(host.config.course,'strip')
  assert.equal(host.config.seats.length,1)
  const start=host.frames.length
  await p.keyboard.down('Space')
  const auto=await frame(host,start,0,m=>m===16,'auto fire')
  await p.keyboard.up('Space')
  await frame(host,auto+1,0,m=>m===0,'release')
  await p.click('#exit')
  await p.waitForSelector('#library')

  const guest=await open(true),phone=guest.page
  await p.click('[data-game=royale]')
  await p.selectOption('#count','2')
  await p.selectOption('#course','stripPairs')
  await p.click('#action')
  await p.waitForSelector('#roomCode')
  await phone.fill('#code',await p.textContent('#roomCode'))
  await phone.tap('#join button')
  await phone.waitForSelector('#roomCode')
  await p.waitForSelector('.slot select',{state:'detached'})
  assert.equal(await phone.inputValue('#course'),'stripPairs')
  assert(await phone.isDisabled('#course'))
  await p.selectOption('#course','pairs')
  await phone.waitForFunction(()=>document.querySelector('#course').value==='pairs')
  assert.equal(await phone.locator('.slot').filter({hasText:'Duo 1'}).count(),2)
  await p.click('#action')
  await Promise.all([playing(host,'desktop'),playing(guest,'touch')])
  assert.deepEqual(host.config,guest.config)
  assert.equal(host.config.course,'pairs')
  assert.deepEqual(host.config.seats.map(s=>s.isBot),[false,false])

  const box=await p.locator('#field').boundingBox()
  await p.mouse.move(box.x+box.width*.85,box.y+box.height*.4)
  await p.mouse.down()
  const first=await frame(host,0,0,aimed,'pointer fire')
  await p.mouse.move(box.x+box.width*.15,box.y+box.height*.65)
  const drag=await frame(host,first+1,0,m=>aimed(m)&&m!==host.frames[first][0],'drag aim')
  await p.mouse.up()
  await frame(host,drag+1,0,m=>m===0,'pointer release')
  await phone.tap('#field')
  const tap=await frame(guest,0,1,aimed,'tap fire')
  const up=await frame(guest,tap+1,1,m=>m===0,'tap release')
  await phone.tap('#touch [data-mask="16"]')
  const button=await frame(guest,up+1,1,m=>m===16,'touch auto fire')
  const last=await frame(host,button+1,1,m=>m===0,'touch release')
  await frame(guest,last,1,m=>m===0,'peer sync')
  assert.deepEqual(host.frames.slice(0,last+1),guest.frames.slice(0,last+1))

  // Check that both manual shots actually fired in the agreed direction.
  const run=new Session(catalog,roster,host.config)
  assert.equal(run.state.players.length,12)
  assert.equal(run.state.players[0].team,run.state.players[1].team)
  for(let i=0;i<=tap;i++){
    const events=run.advance(host.frames[i])
    if(i!==first&&i!==tap)continue
    const seat=i===first?0:1
    assert(events.some(e=>e.type==='gun'&&e.index===seat))
    assert.equal(run.state.players[seat].aim,((host.frames[i][seat]>>8)-1)*Math.PI/128)
  }
  await phone.tap('#exit')
  await phone.waitForSelector('#library')
  await frame(host,last+1,1,m=>m===CPU,'CPU takeover')
  await p.click('#exit')
  await p.waitForSelector('#library')
  assert.deepEqual(errors,[])
  console.log('Royale OK: quick solo, private duos, synced pointer drag, tap and auto fire, CPU handover and exits')
}finally{
  await browser?.close()
  for(const client of sockets.clients)client.terminate()
  http.close()
}
