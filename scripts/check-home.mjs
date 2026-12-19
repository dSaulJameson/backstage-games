// Arcade homepage speed check and poster thumbnail builder.
//   node scripts/check-home.mjs --build   regenerate public/previews/*.webp and public/arcade/posters.js
//   node scripts/check-home.mjs           cold-load timings for the current tree (throttled, headless)
//   node scripts/check-home.mjs --baseline   the same timings for the committed HEAD homepage
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createGameServer} from '../server.mjs'
const roster=JSON.parse(readFileSync('roster.json'))
const {http}=createGameServer(roster,{revision:'c'.repeat(40)})
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+http.address().port+'/'
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']})
try{
  if(process.argv.includes('--build'))await build()
  else await measure(process.argv.includes('--baseline'))
}finally{
  await browser.close()
  http.close()
}
process.exit(0)

async function build(){
  const p=await browser.newPage()
  await p.goto(base+'arcade/')
  const art=existsSync('assets/royale-keyart.webp')?'data:image/webp;base64,'+readFileSync('assets/royale-keyart.webp').toString('base64'):null
  const out=await p.evaluate(async ({roster,art})=>{
    const entry=document.querySelector('script[src$="/arcade/app.js"]').src
    const {loadRing}=await import(new URL('./ring/index.js',entry))
    await loadRing()
    const {loadLandscape}=await import(new URL('./minis/scenery.js',entry))
    const {catalog}=await import(new URL('./catalog.js',entry))
    const {preload,preloadPoses,previewFighters,still}=await import(new URL('./presentation.js',entry))
    const {features,label}=await import(new URL('./covers.js',entry))
    await (await import(new URL('./royale/index.js',entry))).loadCity()
    await preload(roster)
    const byId=new Map(roster.map(f=>[f.id,f]))
    const shrink=(source,width)=>{
      const c=document.createElement('canvas')
      c.width=width;c.height=Math.round(width*9/16)
      const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high'
      ctx.drawImage(source,0,0,c.width,c.height)
      return c.toDataURL('image/webp',.76)
    }
    const banner=new Image();banner.src='/banner.webp';await banner.decode()
    const faceoff=document.createElement('canvas')
    faceoff.width=800;faceoff.height=450
    const g=faceoff.getContext('2d')
    const bg=g.createLinearGradient(0,120,800,320)
    for(const [at,color] of [[0,'#006ea4'],[.49,'#061634'],[.5,'#2d0b1b'],[1,'#dc4325']])bg.addColorStop(at,color)
    g.fillStyle=bg;g.fillRect(0,0,800,450)
    for(const [i,f] of roster.slice(0,2).entries()){
      const img=new Image()
      img.src=f.card||f.portrait;await img.decode()
      g.save()
      if(i){g.translate(800,0);g.scale(-1,1)}
      g.drawImage(img,0,8,410,410*img.height/img.width)
      g.restore()
    }
    const files={banner:shrink(banner,640),combat2:shrink(faceoff,560)},posters=[]
    for(const id of ['creek','cellar','stand','store','mothership']){
      const im=new Image()
      im.src='/stages/'+id+'.webp';await im.decode()
      files['stage-'+id]=shrink(im,704)
    }
    for(const [i,item] of [...catalog.values()].entries()){
      await loadLandscape(item.id)
      await preloadPoses(previewFighters(item,roster,i))
      const look=features[item.id]
      if(look&&item.id!=='royale'){
        const im=new Image()
        im.src=(byId.get(look[1])??roster[0]).card
        await im.decode()
        const c=document.createElement('canvas')
        c.height=210;c.width=Math.round(c.height*im.width/im.height)
        c.getContext('2d').drawImage(im,0,0,c.width,c.height)
        files['cover-'+item.id]=c.toDataURL('image/webp',.78)
      }
      files[item.id]=shrink(still(item,roster,i,undefined,undefined,item.id==='wrestling'),item.id==='wrestling'?768:look?496:360)
      if(item.id==='royale'&&art){
        const img=new Image();img.src=art;await img.decode()
        const c=document.createElement('canvas');c.width=1080;c.height=Math.round(c.width*img.height/img.width)
        c.getContext('2d').drawImage(img,0,0,c.width,c.height)
        files.royale=c.toDataURL('image/webp',.81)
      }
      posters.push({id:item.id,name:item.name,label:label(item),feature:!!look,
        ...look&&{card:(byId.get(look[1])??roster[0]).card,tone:look[2]}})
    }
    return {files,posters}
  },{roster,art})
  mkdirSync('public/previews',{recursive:true})
  let total=0,count=0
  for(const [id,url] of Object.entries(out.files)){
    if(process.argv.includes('--royale')&&id!=='royale')continue
    count++
    const data=Buffer.from(url.split(',')[1],'base64')
    assert(url.startsWith('data:image/webp'),'WebP encoding unavailable')
    writeFileSync('public/previews/'+id+'.webp',data);total+=data.length
  }
  writeFileSync('public/arcade/posters.js','// Generated by scripts/check-home.mjs --build. Do not edit.\nexport const posters='+
    JSON.stringify(out.posters).replaceAll('},{','},\n{')+'\n')
  console.log('wrote',count,'thumbnails,',Math.round(total/1024),'KiB')
}

async function measure(baseline){
  const head=path=>execFileSync('git',['show','HEAD:public/'+path])
  const results=[]
  for(let run=0;run<3;run++){
    const context=await browser.newContext({viewport:{width:1320,height:890}})
    const p=await context.newPage()
    p.setDefaultTimeout(60000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    if(baseline)await p.route(/\/(arcade\/?|arcade\/(index\.html|app\.js|style\.css))(\?.*)?$/,async route=>{
      const path=new URL(route.request().url()).pathname
      if(/\.(js|css)$/.test(path))return route.fulfill({body:head(path.slice(1)),contentType:path.endsWith('.js')?'text/javascript':'text/css'})
      const html=head('arcade/index.html').toString().replace('<!-- shared dialogs -->',readFileSync('public/account-dialogs.html','utf8'))
      route.fulfill({body:html,contentType:'text/html'})
    })
    // A slow phone connection: 1.6 Mbps down, 150 ms round trips, cold cache.
    const cdp=await context.newCDPSession(p)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6e6/8,uploadThroughput:7.5e5/8})
    const t0=Date.now()
    await p.goto(base+'arcade/',{waitUntil:'commit'})
    // First usable posters: every featured poster image painted.
    await p.waitForFunction(()=>{
      const art=[...document.querySelectorAll('#features .poster')].map(n=>n.querySelector('img,canvas'))
      return art.length>=7&&art.every(a=>a.tagName==='CANVAS'||a.complete&&a.naturalWidth)
    },null,{polling:50})
    const posters=Date.now()-t0
    await p.click('[data-game="tug"]')
    await p.waitForSelector('#setup:not([hidden])')
    const setup=Date.now()-t0
    await p.waitForFunction(()=>document.querySelector('#shot canvas'),null,{polling:50})
    const still=Date.now()-t0
    await p.waitForLoadState('networkidle')
    const idle=Date.now()-t0
    const kb=await p.evaluate(()=>Math.round(performance.getEntriesByType('resource').reduce((n,r)=>n+r.encodedBodySize,0)/1024))
    assert.deepEqual(errors,[])
    results.push({posters,setup,still,idle,kb})
    await context.close()
  }
  const median=key=>results.map(r=>r[key]).sort((a,b)=>a-b)[1]
  console.log((baseline?'HEAD':'current')+' (median of 3, ms): featured posters',median('posters'),
    '· setup from navigation',median('setup'),'· setup still',median('still'),'· network idle',median('idle'),'· KiB',median('kb'))
}
