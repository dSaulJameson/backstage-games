// node scripts/check-royale.mjs [--frames] — exercise the real server and two independent browsers.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {createGameServer} from '../server.mjs'
import {catalog} from '../public/arcade/catalog.js'
import {isLook,THROW} from '../public/arcade/royale/look.js'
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
  // Keep hardware attached to the test machine out of simulated plug/unplug.
  await page.addInitScript(()=>Object.defineProperty(Navigator.prototype,'getGamepads',{configurable:true,value:()=>[]}))
  page.setDefaultTimeout(24000)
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
}
async function capture({page},name){
  if(process.argv.includes('--frames')){
    mkdirSync('.cache/arcade',{recursive:true})
    await page.screenshot({path:'.cache/arcade/royale-'+name+'.jpg',quality:92})
  }
}
async function frame(peer,from,seat,match,label){
  const end=Date.now()+10000
  while(Date.now()<end){
    for(;from<peer.frames.length;from++)if(match(peer.frames[from][seat]))return from
    await delay(20)
  }
  assert.fail('No '+label+' from P'+(seat+1)+' in server ticks. Last masks '+JSON.stringify(peer.frames.slice(-3))+' '+errors.join('\n'))
}
const aimed=m=>isLook(m)&&(m&127)===16&&!(m&(1<<28))
const assisted=m=>isLook(m)&&(m&127)===16&&!!(m&(1<<28))
const released=m=>isLook(m)&&(m&127)===0
async function rawPad(page){
  await page.evaluate(()=>{
    const pad={mapping:'',id:'USB arcade test',axes:[0,0,-1,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]})
    window.dispatchEvent(new Event('gamepadconnected'))
  })
}
async function calibrate(page){
  await rawPad(page)
  await page.click('#padConfigure')
  await page.click('#padStart')
  // Reordered sticks, inverted pitch, an axis trigger and a digital trigger
  // on what a standard controller would call D-pad up.
  for(const [index,target] of [[1,1],[0,1],[5,1],[3,-1],[2,1],[12,true]]){
    await page.waitForFunction(()=>/Push|Squeeze/.test(document.querySelector('#padPrompt').textContent))
    await page.evaluate(([i,v])=>{
      const p=navigator.getGamepads()[0]
      if(v===true)p.buttons[i].pressed=true
      else p.axes[i]=v
    },[index,target])
    await page.waitForFunction(()=>document.querySelector('#padPrompt').textContent==='Release the control')
    await page.evaluate(()=>{
      const p=navigator.getGamepads()[0]
      p.axes=[0,0,-1,0,0,0];p.buttons[12].pressed=false
    })
  }
  await page.waitForSelector('#padSetup',{state:'hidden'})
  await page.goto(base+'?game=royale')
  await page.waitForSelector('#setup[data-gameplay=royale]')
  await rawPad(page)
  assert.match(await page.innerText('#padConfigure'),/Remap/)
}
try{
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']})
  const host=await open(),p=host.page
  await p.click('[data-game=royale]')
  await p.waitForSelector('#setup[data-gameplay=royale]')
  const modes=await p.locator('#course option').evaluateAll(nodes=>nodes.map(n=>[n.value,n.textContent]))
  await calibrate(p)
  assert.deepEqual(modes.map(([key])=>key),['city','pairs','strip','metro','metroPairs','stripPairs'])
  for(const [key,label] of modes)assert.match(label,/pairs/i.test(key)?/duos/i:/solo/i)
  await p.selectOption('#course','strip')
  await p.selectOption('#count','1')
  await p.click('#quick')
  await playing(host,'solo')
  await capture(host,'solo')
  assert.equal(host.config.id,'royale')
  assert.equal(host.config.course,'strip')
  assert.equal(host.config.seats.length,1)
  const rawStart=host.frames.length
  await p.evaluate(()=>{
    const p=navigator.getGamepads()[0]
    p.axes[0]=-1;p.axes[2]=1;p.axes[3]=1;p.axes[5]=1
    p.buttons[12].pressed=true
  })
  const rawFire=await frame(host,rawStart,0,m=>(m&(1<<30))&&(m&127)===92&&((m>>20)&255)>128,'saved USB sticks and both triggers')
  await p.evaluate(()=>{delete navigator.getGamepads})
  await frame(host,rawFire+1,0,m=>released(m)&&!(m&(1<<30)),'controller unplugged')
  const start=host.frames.length
  await p.keyboard.down('Space')
  const auto=await frame(host,start,0,assisted,'auto fire')
  await p.keyboard.up('Space')
  await frame(host,auto+1,0,released,'release')
  const beforeThrow=host.frames.length
  await p.keyboard.press('KeyG')
  const keyboardThrow=await frame(host,beforeThrow,0,m=>!!(m&THROW),'grenade key')
  await frame(host,keyboardThrow+1,0,released,'throw release')
  const beforePad=host.frames.length
  await p.evaluate(()=>{
    const controller={mapping:'standard',axes:[.42,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[controller]})
  })
  const analog=(m,speed)=>!!(m&(1<<30))&&((m>>8)&3)===speed
  const walk=await frame(host,beforePad,0,m=>analog(m,1),'partial controller tilt')
  const yaw=m=>(m>>10)&1023,pitch=m=>(m>>20)&255
  const initial=host.frames[walk][0]
  await p.evaluate(()=>{
    const pad=navigator.getGamepads()[0]
    pad.axes=[1,0,1,1]
  })
  const turn=await frame(host,walk+1,0,m=>analog(m,3)&&(m&127)===0&&yaw(m)!==yaw(initial)&&pitch(m)<pitch(initial),'strafe and look without firing')
  await p.evaluate(()=>{
    const pad=navigator.getGamepads()[0]
    pad.axes=[0,-1,-1,-1]
    pad.buttons[7].value=.7
    pad.buttons[6].pressed=true
  })
  const triggers=await frame(host,turn+1,0,m=>analog(m,3)&&(m&127)===92,'standard RT fire and LT pulse while moving and looking')
  await p.evaluate(()=>{
    const pad=navigator.getGamepads()[0]
    pad.axes.fill(0);pad.buttons[7].value=0;pad.buttons[6].pressed=false
  })
  const neutral=await frame(host,triggers+1,0,m=>released(m)&&!(m&(1<<30)),'trigger release')
  await p.evaluate(()=>{
    const pad=navigator.getGamepads()[0]
    for(const i of [0,1,2])pad.buttons[i].pressed=true
  })
  const faces=await frame(host,neutral+1,0,m=>isLook(m)&&(m&127)===112,'face button fire, dash and pulse')
  await p.evaluate(()=>{
    const pad=navigator.getGamepads()[0]
    for(const i of [0,1,2])pad.buttons[i].pressed=false
    pad.axes[0]=1
    pad.buttons[3].pressed=true
  })
  const runThrow=await frame(host,faces+1,0,m=>analog(m,3)&&!!(m&THROW),'controller sprint and throw')
  await p.evaluate(()=>{delete navigator.getGamepads})
  await frame(host,runThrow+1,0,m=>released(m)&&!(m&(1<<30)),'controller neutral')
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
  await p.selectOption('#course','metroPairs')
  await phone.waitForFunction(()=>document.querySelector('#course').value==='metroPairs')
  assert.equal(await phone.locator('.slot').filter({hasText:'Duo 1'}).count(),2)
  await p.click('#action')
  await Promise.all([playing(host,'desktop'),playing(guest,'touch')])
  assert.deepEqual(host.config,guest.config)
  assert.equal(host.config.course,'metroPairs')
  assert.deepEqual(host.config.seats.map(s=>s.isBot),[false,false])

  const box=await p.locator('#field').boundingBox()
  await p.mouse.move(box.x+box.width*.85,box.y+box.height*.4)
  await Promise.all([p.mouse.down(),phone.tap('#field')])
  const first=await frame(host,0,0,aimed,'pointer fire')
  await p.mouse.move(box.x+box.width*.15,box.y+box.height*.65)
  const drag=await frame(host,first+1,0,m=>aimed(m)&&m!==host.frames[first][0],'drag aim')
  await p.mouse.up()
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>!document.pointerLockElement)
  await frame(host,drag+1,0,released,'pointer release')
  const tap=await frame(guest,0,1,aimed,'tap fire')
  const up=await frame(guest,tap+1,1,released,'tap release')
  await phone.tap('#touch [data-mask="16"]')
  const button=await frame(guest,up+1,1,assisted,'touch auto fire')
  const last=await frame(host,button+1,1,released,'touch release')
  await frame(guest,last,1,released,'peer sync')
  assert.deepEqual(host.frames.slice(0,last+1),guest.frames.slice(0,last+1))

  // Use the opening spawn to check the exact shots received from each
  // browser. In software rendering a spectator can already be watching
  // a surviving teammate by the time the second client finishes painting.
  const run=new Session(catalog,roster,host.config)
  assert.equal(run.state.players.length,24)
  assert.equal(run.state.players[0].team,run.state.players[1].team)
  run.intro=0
  const shots=[host.frames[first][0],guest.frames[tap][1]]
  const events=run.advance(shots)
  for(const seat of [0,1]){
    assert(events.some(e=>e.type==='gun'&&e.index===seat))
    assert.equal(run.state.players[seat].aim,((shots[seat]>>8)&4095)*Math.PI/2048)
  }
  // Exercise actual simultaneous fingers on a touch device.
  const cdp=await phone.context().newCDPSession(phone)
  for(const viewport of [{width:390,height:844},{width:844,height:390}]){
    await phone.setViewportSize(viewport)
    await phone.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    await phone.locator('#joystick').scrollIntoViewIfNeeded()
    const joy=phone.locator('#joystick')
    await joy.waitFor()
    const stick=await joy.boundingBox(),look=await phone.locator('#aimStick').boundingBox()
    const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    const left={id:1,x:stick.x+stick.width*.5,y:stick.y+stick.height*.21}
    const right={id:2,x:look.x+look.width*.8,y:look.y+look.height*.5}
    const since=guest.frames.length
    assert.equal(await phone.evaluate(([a,b])=>[a,b].map(pt=>document.elementFromPoint(pt.x,pt.y)?.closest('.thumbstick')?.id).join(','),[left,right]),'joystick,aimStick',JSON.stringify({viewport,stick,look,since}))
    await send('touchStart',left)
    await send('touchStart',left,right)
    const moving=m=>isLook(m)&&!!(m&(1<<30))&&!!(m&16)
    const down=await frame(guest,since,1,moving,'joystick and fire')
    await send('touchMove',{...left,x:left.x+29},{...right,y:right.y-23})
    const turn=await frame(guest,down+1,1,m=>moving(m)&&(m>>10)!==(guest.frames[down][1]>>10),'simultaneous move and aim')
    await send('touchEnd')
    await frame(guest,turn+1,1,m=>released(m)&&!(m&(1<<30)),'stick recenter')
    await capture(guest,viewport.width>500?'landscape':'touch')
  }
  await capture(host,'desktop')
  // Two software renderers taking screenshots can outlast a round. Test
  // grenades and handover in a fresh match, while the server still emits ticks.
  await p.click('#reset')
  await Promise.all([p,phone].map(page=>page.waitForSelector('#roomCode')))
  const prior=host.config
  await p.click('#action')
  await Promise.all([p,phone].map(page=>page.waitForSelector('#monitor[data-gameplay=royale]')))
  assert.notEqual(host.config,prior)
  assert.equal(host.config.seats[1].isBot,false)
  const connected=await frame(host,0,1,m=>m!==CPU,'connected guest')
  await phone.waitForSelector('#overlay',{state:'hidden'})
  const beforeTap=guest.frames.length
  await phone.tap('#touch [data-mask="2147483648"]')
  const thrown=await frame(guest,beforeTap,1,m=>!!(m&THROW),'touch grenade')
  await frame(host,thrown,1,m=>!!(m&THROW),'peer grenade')
  await phone.tap('#exit')
  await phone.waitForSelector('#library')
  await frame(host,connected+1,1,m=>m===CPU,'CPU takeover')
  await p.click('#exit')
  await p.waitForSelector('#library')
  assert.deepEqual(errors,[])
  console.log('Royale OK: standard and calibrated USB sticks, triggers, saved mappings, face buttons, quick solo, duos, mouse, touch, keyboard, CPU handover and exits')
}finally{
  await browser?.close()
  for(const client of sockets.clients)client.terminate()
  http.close()
}
