// Headless smoke test of the versioned arcade entry, WebGL arena and private rooms.
import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGameServer} from '../server.mjs'

const game=createGameServer(JSON.parse(readFileSync('roster.json')),{revision:'a'.repeat(40)})
await new Promise(resolve=>game.http.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+game.http.address().port
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']})
const errors=[]
async function client(){
  const page=await browser.newPage({viewport:{width:960,height:540}})
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error' && msg.text().includes('Shader Error'))errors.push(msg.text())})
  return page
}
async function fighting(p){
  await p.waitForSelector('#world')
  await p.waitForFunction(()=>document.querySelector('#big').textContent==='')
}
const lifeBelowFull=(p,i)=>p.waitForFunction(i=>{
  const life=document.querySelectorAll('.health')[i]?.style.getPropertyValue('--life')
  return life && Number(life)<1
},i)
try{
  const p=await client()
  await p.goto(base+'/')
  await p.waitForSelector('#features .duel')
  assert.equal(await p.locator('#features a[href^="/combat"]').count(),1)
  const extra=await p.evaluate(()=>performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname)
    .filter(s=>/^\/(?:build\/[0-9a-f]{40}\/)?(fighters|stages|combat2)\//.test(s)))
  assert.deepEqual(extra,[],'Library should not load arenas or match assets')
  await p.click('#features .duel')
  await p.waitForSelector('#choices')
  assert.equal(new URL(p.url()).pathname,'/combat')
  await p.setViewportSize({width:390,height:844})
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
  const checkPortrait=async id=>{
    const hero=p.locator('.rival[data-id="'+id+'"] .cutout img')
    await hero.waitFor()
    await hero.evaluate(im=>im.decode())
    assert.equal(await hero.getAttribute('src'),'/build/'+'a'.repeat(40)+'/cards/'+id+'.webp')
    assert.equal(await hero.getAttribute('src'),await p.locator('#strip [data-id="'+id+'"] img').getAttribute('src'))
  }
  await checkPortrait('josie-marcellino')
  await checkPortrait('luis-j-gomez')
  for(const id of ['josie-marcellino','joe-rogan','big-jay-oakerson']){
    await p.click('#p1')
    await p.click('[data-fighter="'+id+'"]')
    await checkPortrait(id)
  }
  await p.click('#allFighters')
  assert.equal(await p.locator('#roster button').count(),JSON.parse(readFileSync('roster.json')).length)
  assert(await p.evaluate(async()=>{
    const cards=[...document.querySelectorAll('#roster button')]
    await Promise.all(cards.map(b=>{const img=b.querySelector('img');img.loading='eager';return img.decode()}))
    return cards.every((b,i)=>b.offsetHeight>95&&b.querySelector('img').naturalWidth>0&&
      (!i||b.offsetTop===cards[i-1].offsetTop||b.offsetTop>=cards[i-1].offsetTop+cards[i-1].offsetHeight))
  }))
  await p.fill('#search','nai m')
  assert(await p.locator('#roster [data-fighter=naim-ali]').isVisible())
  await p.click('#cancelPick')
  await p.click('#account')
  await p.waitForSelector('#accountPanel[open]')
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:960,height:540})
  await p.click('[data-mode=local]')
  assert(await p.locator('.rival .cutout').first().evaluate(el=>getComputedStyle(el).animationName==='guard'))
  assert(!await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>/\/(rig|tailoring|three\.module\.min)\.js/.test(r.name))))
  await p.click('#help')
  assert.match(await p.textContent('#manual tbody'),/Throw \/ Escape/)
  await p.click('#close')
  await p.click('#start')
  await p.waitForSelector('#bill:not([hidden])')
  assert.deepEqual(await p.locator('#bill span').allTextContents(),['Big Jay Oakerson','Luis J. Gomez'])
  await fighting(p)
  for(const id of ['big-jay-oakerson','versus','luis-j-gomez']){
    assert(await p.evaluate(id=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/announcer/'+id+'.mp3')),id))
  }
  // Check mid-cast, even when a slow renderer only presents a few frames.
  await p.evaluate(()=>{
    const cue=document.querySelector('#signature')
    const observer=new MutationObserver(()=>{
      if(cue.hidden)return
      window.specialHud=[...document.querySelectorAll('#hud,#bottom')].map(el=>getComputedStyle(el).opacity)
      observer.disconnect()
    })
    observer.observe(cue,{attributes:true})
  })
  await p.keyboard.press('b')
  await lifeBelowFull(p,1)
  assert.deepEqual(await p.evaluate(()=>window.specialHud),['1','1'])
  await p.waitForSelector('#signature',{state:'hidden'})
  await p.waitForTimeout(700)
  await p.keyboard.press('h')
  await lifeBelowFull(p,0)
  await p.keyboard.press('Escape')
  await p.click('#actions button:last-child')
  console.log('Passed mobile layout, local fight, and both specials')
  await p.click('#p2')
  await p.fill('#search','butter knuckles')
  await p.click('[data-fighter=bobby-kelly]')
  await checkPortrait('bobby-kelly')
  assert.equal(await p.textContent('.rival.right p'),'Butter Knuckles')
  await p.click('.rival.right .watch')
  await p.waitForSelector('#signature:not([hidden])')
  assert.equal(await p.textContent('#signature strong'),'Butter Knuckles')
  await lifeBelowFull(p,0)
  await p.click('#leave')
  await p.waitForSelector('#select')
  await p.click('[data-mode=online]')
  await p.waitForSelector('.rival.right[data-open=true]')
  await p.click('#p1')
  await p.click('[data-fighter=shane-gillis]')
  await p.click('#start')
  await p.waitForFunction(()=>document.querySelector('#headline').textContent.startsWith('Room '))
  const code=(await p.textContent('#headline')).split(' ')[1]
  const q=await client()
  await q.goto(base+'/combat2?room='+code)
  // The entry module awaits the roster before it applies an invite.
  await q.waitForSelector('#join:not([hidden])')
  await q.waitForFunction(expected=>document.querySelector('#code').value===expected,code)
  assert.equal(await q.inputValue('#code'),code)
  await q.click('#p1')
  await q.click('[data-fighter=dave-smith]')
  await q.click('#join button')
  await Promise.all([fighting(p),fighting(q)])
  assert.equal(await q.textContent('.side[data-id=dave-smith] small'),'YOU')
  assert.equal(await p.textContent('.side[data-id=shane-gillis] small'),'YOU')
  await q.keyboard.press('b')
  await p.waitForFunction(()=>document.querySelector('#signature strong').textContent.includes('Roads'))
  await Promise.all([lifeBelowFull(p,0),lifeBelowFull(q,0)])
  await q.close()
  await p.waitForSelector('#select')
  await p.goto(base+'/combat2?fighter=joe-rogan&opponent=josie-marcellino')
  await p.click('.rival:not(.right) .watch')
  await p.waitForSelector('#signature:not([hidden])')
  assert.equal(await p.textContent('#signature strong'),'Pocket Roundhouse')
  await p.waitForSelector('#combo:not([hidden])')
  assert.equal(await p.textContent('#combo strong'),'60 DMG')
  await p.click('#leave')
  assert.deepEqual(errors,[])
  console.log('Passed private invites, seat assignment, synced damage and disconnect')
}finally{
  await browser.close()
  for(const ws of game.sockets.clients)ws.terminate()
  game.http.close()
}
