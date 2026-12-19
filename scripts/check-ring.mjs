// node scripts/check-ring.mjs — sample every wrestler in the actual 3D ring,
// check the matched two-client simulation separately in check-arcade.mjs.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createGameServer} from '../server.mjs'
const roster=JSON.parse(readFileSync('roster.json'))
const {http}=createGameServer(roster,{revision:'d'.repeat(40)})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
  await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('Switching to the canvas ring'))errors.push(m.text())})
  await page.goto('http://127.0.0.1:'+http.address().port+'/')
  const views=await page.evaluate(async roster=>{
    const entry=document.querySelector('script[src$="/arcade/app.js"]').src
    const load=path=>import(new URL(path,entry))
    const {catalog}=await load('catalog.js')
    const {Session}=await load('session.js')
    const {preload,graphics,preloadPoses}=await load('presentation.js')
    const {drawShow,releaseRing}=await load('ring/ringside.js')
    const {loadRing}=await load('ring/index.js')
    await Promise.all([preload(roster,[]),loadRing()])
    const can=document.createElement('canvas')
    can.width=640;can.height=360
    const g=graphics(can,roster),images=[]
    g.me=0;g.capture=true
    const sheet=document.createElement('canvas'),c=sheet.getContext('2d')
    sheet.width=4*320;sheet.height=5*180
    function paint(s,save=false){
      if(!drawShow(g,s))throw Error('Expected 3D for '+s.players[0].character)
      if(save)images.push(can.toDataURL('image/jpeg',.92).split(',')[1])
    }
    const match=(i,n)=>new Session(catalog,roster,{id:'wrestling',seed:114,
      seats:Array.from({length:n},(_,j)=>({character:roster[(i+j)%roster.length].id,skill:.69}))})
    for(let i=0;i<roster.length;i+=4){
      const run=match(i,4),s=run.state
      run.intro=0
      await preloadPoses(s.players.map(p=>roster.find(f=>f.id===p.character)))
      paint(s)
      const tile=i/4%20
      c.drawImage(can,tile%4*320,Math.floor(tile/4)*180,320,180)
      if(tile===19||i+4>=roster.length){
        images.push(sheet.toDataURL('image/jpeg',.94).split(',')[1])
        c.clearRect(0,0,sheet.width,sheet.height)
      }
      // Drive two concurrent throws in opposite styles and a pair of covers.
      for(const [j,p] of s.players.entries()){
        p.x=j%2?78:-78
        p.z=j<2?-85:85
        p.styleSeed=j<2?0:1
        if(i%8===0&&j===0)p.hype=100
      }
      for(let tick=0;tick<130;tick++){
        run.advance([tick===0||tick===101?32:0,0,tick===0||tick===101?32:0,0])
        if([20,55,78,122].includes(tick))paint(s,i===0)
      }
      if(s.players[0].action!=='pin'||s.players[2].action!=='pin')throw Error('Lost simultaneous pin')
    }
    await preloadPoses(roster.slice(0,4))
    const bout=match(0,2)
    g.intro=128;paint(bout.state,true)
    g.intro=67;paint(bout.state,true)
    g.intro=0;bout.intro=0
    for(let i=0;i<320;i++){
      const a=i<39?2:i===40?16:i===73||i===173?32:0
      const b=i<39||i>=62&&i<73?1:0
      bout.advance([a,b])
      if([50,128,152,228].includes(i))paint(bout.state,true)
    }
    if(!bout.done||bout.state.winner!==0)throw Error('Expected a pinfall')
    g.resultTime=1.3;paint(bout.state,true)
    for(const n of [3,4]){
      const group=match(0,n)
      for(g.intro of [154,99,96,41,37])paint(group.state,true)
    }
    releaseRing()
    window.testRingFallback=()=>{
      // Recreate a studio after leaving a room, then simulate a device
      // that has no WebGL2. Both paths must produce a playable frame.
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)throw Error('Missing motion preference')
      const run=match(0,2),ctx=g.ctx
      run.intro=0;g.resultTime=0;g.intro=120
      paint(run.state,true)
      releaseRing()
      const get=HTMLCanvasElement.prototype.getContext
      let requested=false
      HTMLCanvasElement.prototype.getContext=function(kind,...options){
        if(kind==='webgl2'){requested=true;return null}
        return get.call(this,kind,...options)
      }
      try{
        g.intro=0
        ctx.clearRect(0,0,1280,720)
        run.game.draw(g,run.state,1/60)
        const rgba=ctx.getImageData(0,0,640,360).data
        const colors=new Set()
        for(let i=0;i<rgba.length;i+=128)if(rgba[i+3])colors.add(rgba[i])
        if(!requested||colors.size<40)throw Error('Missing canvas ring')
        return can.toDataURL('image/jpeg',.92).split(',')[1]
      }finally{HTMLCanvasElement.prototype.getContext=get}
    }
    return images
  },roster)
  await page.emulateMedia({reducedMotion:'reduce'})
  views.push(await page.evaluate(()=>window.testRingFallback()))
  // Feed a fixed bout through the guest UI. The guest can seek independently
  // and the host starting another round must always take precedence.
  const {promise:connected,resolve:connectedGuest}=Promise.withResolvers()
  await page.routeWebSocket('**/arcade-ws',connectedGuest)
  await page.goto('http://127.0.0.1:'+http.address().port+'/arcade/?room=RINGS')
  await page.waitForFunction(()=>document.body.style.cursor==='')
  const config={id:'wrestling',seed:114,seats:roster.slice(0,2).map(f=>({character:f.id,skill:.62,isBot:false}))}
  const lobby={type:'lobby',...config,code:'RINGS',me:1,host:false}
  const send=m=>socket.send(JSON.stringify(m))
  const socket=await Promise.race([connected,new Promise((_,fail)=>{
    setTimeout(()=>fail(Error('Guest did not join the ring')),10000).unref()
  })])
  send(lobby)
  await page.waitForSelector('#room')
  send({type:'start',config})
  await page.waitForSelector('#play')
  for(let t=-156;t<320;t++){
    send(t<0?[0,0]:[t<39?2:t===40?16:t===73||t===173?32:0,t<39||t>=62&&t<73?1:0])
  }
  await page.click('#watchFinish')
  await page.click('#finishPause')
  await page.locator('#finishSeek').evaluate(el=>{
    el.value=120
    el.dispatchEvent(new Event('input'))
  })
  await page.waitForFunction(()=>document.querySelector('#finishPause').innerText==='Resume')
  await page.waitForTimeout(180)
  mkdirSync('.cache/arcade',{recursive:true})
  await page.screenshot({path:'.cache/arcade/replay.jpg'})
  assert.equal(await page.inputValue('#finishSeek'),'120')
  await page.click('#finishPause')
  await page.waitForFunction(()=>Number(document.querySelector('#finishSeek').value)>121)
  await page.click('#finishClose')
  await page.click('#watchFinish')
  send(lobby)
  send({type:'start',config})
  await page.waitForSelector('#overlay[data-scene="intro"]')
  assert(await page.isHidden('#finishControls'))
  assert.equal(await page.locator('#watchFinish').count(),0)
  await page.click('#exit')
  await page.waitForSelector('#library')
  assert.deepEqual(errors,[])
  mkdirSync('.cache/arcade',{recursive:true})
  views.forEach((str,i)=>writeFileSync('.cache/arcade/ring-'+i+'.jpg',Buffer.from(str,'base64')))
  console.log(roster.length+' wrestlers rendered, paired throws, simultaneous pins, entrances, pinfall, reduced motion, canvas fallback and replay controls verified.')
}finally{
  await browser.close();http.close()
}
