import {chromium} from 'playwright-core'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGameServer} from '../server.mjs'
import {catalog} from '../public/arcade/catalog.js'
const roster=JSON.parse(readFileSync('roster.json'))
const {http,sockets}=createGameServer(roster,{revision:'c'.repeat(40)})
const errors=[]
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+http.address().port+'/'
let browser
try{
  browser=await chromium.launch({headless:true})
  const open=async (width=1320,extra='')=>{
    const p=await browser.newPage({viewport:{width,height:890}})
    p.setDefaultTimeout(9000)
    p.on('pageerror',e=>{console.error('page error:',e);errors.push(e.message)})
    p.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())})
    await p.goto(base+extra)
    await p.waitForSelector('[data-game="tug"]',{state:'attached'})
    assert.equal(await p.locator('[data-game]').count(),catalog.size)
    return p
  }
  const save=async(p,name)=>{
    if(!process.argv.includes('--frames'))return
    mkdirSync('.cache/arcade',{recursive:true})
    await p.screenshot({path:'.cache/arcade/'+name+'.jpg',quality:91,fullPage:true})
  }
  const p=await open()
  // Desktop returning from an older release with Combat-only sign-in cached.
  await p.route('**/accounts.js',route=>new URL(route.request().url()).pathname==='/accounts.js'
    ? route.fulfill({contentType:'text/javascript',body:'throw Error("Stale account module")'})
    : route.continue())
  await p.reload()
  await p.click('#account')
  await p.waitForSelector('#accountPanel[open]')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'playerEmail')
  await p.click('[data-auth=magic]')
  await p.click('#guestPlay')
  await p.waitForSelector('[data-game=kart]')
  await save(p,'index')
  await p.setViewportSize({width:390,height:844})
  await p.click('#pairNext')
  await p.waitForFunction(()=>document.querySelector('#pair img').src.includes('big-jay-oakerson'))
  await p.click('#pickCast')
  assert.equal(await p.locator('#faces button').count(),roster.length)
  const release='/build/'+'c'.repeat(40)
  // Unversioned URLs can return several different generations of cached art.
  const cards=await p.locator('#faces img').evaluateAll(images=>images.map(im=>new URL(im.src).pathname))
  assert.deepEqual(cards,roster.map(f=>release+f.card))
  assert((await p.locator('#pickDetail img').getAttribute('src')).startsWith(release+'/cards/'))
  assert(await p.locator('#faces button').first().evaluate(el=>el.clientHeight>92&&el.scrollHeight<=el.clientHeight+1))
  await p.fill('#search','butter knuckles')
  await p.click('#faces button')
  await p.waitForFunction(()=>document.querySelector('#features .duel').href.includes('fighter=bobby-kelly'))
  await p.click('[data-game=hecklers]')
  assert.match(await p.textContent('#myCard'),/Bobby Kelly/)
  await p.click('#back')
  await p.setViewportSize({width:1320,height:890})
  for(const id of catalog.keys()){
    await p.click('[data-game="'+id+'"]')
    await p.waitForSelector('#shot canvas')
    assert.match(await p.textContent('#myCard'),/Bobby Kelly/)
    await p.click('#back')
  }
  await p.click('#pickCast')
  await p.fill('#search',roster[0].name)
  await p.click('#faces button')
  // Exercise every special on a real canvas and walk a whole tour, including
  // transitions and the final boss. UI room tests below use the real server.
  const painted=await p.evaluate(async roster=>{
    const entry=document.querySelector('script[src$="/arcade/app.js"]').src
    const {Session,CPU}=await import(new URL('./session.js',entry))
    const {catalog}=await import(new URL('./catalog.js',entry))
    const {graphics,draw}=await import(new URL('./presentation.js',entry))
    const canvas=document.createElement('canvas')
    canvas.width=640;canvas.height=360
    const gfx=graphics(canvas,roster)
    const session=character=>new Session(catalog,roster,{id:'hecklers',seed:62,
      seats:[{character,skill:.62,isBot:false}]})
    for(const f of roster){
      const run=session(f.id)
      run.intro=0
      Object.assign(run.state.enemies[0],{x:355,y:512})
      for(let n=0;n<47;n++){
        run.advance([n?0:64])
        if([3,10,15,24,33,45].includes(n))draw(gfx,run,1/60)
      }
    }
    const run=session(roster[0].id)
    let boss=false
    while(!run.done){
      run.advance([CPU])
      if(run.ticks%24===0){
        draw(gfx,run,1/60)
        boss||=run.state.enemies.some(q=>q.type==='booker')
      }
    }
    return boss&&run.state.win
  },roster)
  assert(painted)
  const create=async(id,n)=>{
    await p.click('[data-game="'+id+'"]')
    await p.selectOption('#count',String(n))
    await p.click('#action')
    await p.waitForSelector('#roomCode')
    await p.waitForFunction(n=>document.querySelectorAll('.slot').length===n,n)
  }
  const sounds=[]
  p.on('request',r=>{if(r.url().includes('/music/'))sounds.push(new URL(r.url()).pathname)})
  await p.click('#sound')
  await create('hecklers',1)
  await p.click('#action')
  await p.waitForSelector('#overlay')
  await p.waitForSelector('#overlay',{state:'hidden'})
  await save(p,'solo')
  assert(sounds.some(s=>s.startsWith('/music/arcade-hecklers.')))
  await p.keyboard.down('ArrowRight')
  await p.waitForTimeout(700)
  await p.keyboard.press('KeyB')
  await p.waitForTimeout(230)
  await save(p,'chain')
  await p.keyboard.up('ArrowRight')
  await p.click('#exit')
  await create('hecklers',4)
  await p.selectOption('#seats select:first-of-type >> nth=0','0.92')
  await p.locator('.slot button').nth(1).click()
  await p.fill('#search',roster.at(-1).name)
  await p.click('#faces button')
  await p.waitForFunction(name=>document.querySelectorAll('.slot')[1].innerText.includes(name),roster.at(-1).name)
  await save(p,'seats')
  const code=await p.textContent('#roomCode')
  const others=await Promise.all([402,900,980].map(n=>open(n,'arcade/?room='+code)))
  await p.waitForFunction(()=>document.querySelectorAll('.slot select').length===0)
  // Arm all four observers before the host starts the timed intro.
  await Promise.all([...[p,...others].map(client=>client.waitForSelector('#overlay')),p.click('#action')])
  await p.waitForSelector('#overlay',{state:'hidden'})
  await p.keyboard.down('ArrowRight')
  await p.keyboard.press('Space')
  await p.waitForTimeout(300)
  await p.keyboard.up('ArrowRight')
  await save(p,'coop')
  await others[0].close()
  await p.click('#reset')
  await p.waitForSelector('#room')
  await p.click('#exit')
  for(const o of others.slice(1))await o.close()
  await p.setViewportSize({width:390,height:844})
  await save(p,'phone')
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await p.setViewportSize({width:1320,height:890})
  for(const id of ['kart','wrestling','snowball','tour','empire','rock']){
    const before=sounds.length
    await create(id,4)
    if(id==='kart'){
      await p.selectOption('#course','neon')
      await p.waitForFunction(()=>document.querySelector('#course').value==='neon')
    }
    await p.click('#action')
    await p.waitForSelector('#overlay')
    if(id==='kart')assert.equal(await p.textContent('#overlay h2'),'Neon Narrows')
    await p.waitForSelector('#overlay',{state:'hidden'})
    await p.keyboard.press('Space')
    await p.waitForTimeout(310)
    await save(p,id)
    if(id==='rock')assert.equal(sounds.length,before)
    else assert(sounds.at(-1)?.startsWith('/music/arcade-'+id+'.'),id)
    await p.click('#exit')
  }
  assert.deepEqual(errors,[])
  console.log('Arcade selection, CPU settings, four independent clients, phone layout, wrestling, boards and minis passed.')
}finally{
  await browser?.close()
  for(const client of sockets.clients)client.terminate()
  http.close()
}
