// Runs against the real, versioned assets in the private game. In the
// community edition every page is optional and the base artwork is used.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {createGameServer} from '../server.mjs'
import {pages} from '../public/paint-pages.js'

const roster=JSON.parse(readFileSync('roster.json'))
const ids=roster.map(f=>f.id)
const installed=existsSync('public/paint/big-jay-oakerson.webp')
const allowPartial=process.argv.includes('--partial')
if(installed&&!allowPartial)assert.deepEqual(Object.keys(pages).sort(),ids.slice().sort())
const {http}=createGameServer(roster,{revision:'e'.repeat(40)})
await new Promise(r=>http.listen(0,'127.0.0.1',r))
const browser=await chromium.launch()
try{
  const page=await browser.newPage()
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{
    if(r.url().includes('/paint/'))requests.push(r.url())
    if(r.status()>=400)errors.push(r.url())
  })
  await page.goto('http://127.0.0.1:'+http.address().port+'/')
  await page.waitForSelector('.poster[data-game]')
  assert.equal(requests.length,0,'Home should never download individual sprite sheets')
  const selected=installed?ids.filter(id=>pages[id]):ids
  const show=process.argv.includes('--sheets')
  if(show)mkdirSync('.cache/paint',{recursive:true})
  for(let offset=0;offset<selected.length;offset+=11){
    const result=await page.evaluate(async({ids,installed,show})=>{
      const entry=document.querySelector('script[src$="/arcade/app.js"]').src
      const {loadPaint,getPaint}=await import(new URL('../paint.js',entry))
      const {pages}=await import(new URL('../paint-pages.js',entry))
      const qc=document.createElement('canvas'),ctx=qc.getContext('2d',{willReadFrequently:true})
      qc.width=400;qc.height=400
      const sheet=document.createElement('canvas'),ink=sheet.getContext('2d')
      sheet.width=16*86;sheet.height=ids.length*88
      const poses=[['idle'],['block'],['sprint',0,0],['sprint',0,.33],['punch',.1],['punch',.4],['kick',.43],['jump'],['hit'],['ko',.68],['grab'],['win'],['aim'],['aimSide'],['aimBack'],['pin']]
      if(await loadPaint('../bogus'))throw Error('Unknown actor loaded')
      for(const [row,id] of ids.entries()){
        const ok=await loadPaint(id)
        if(!installed){
          if(ok||getPaint(id))throw Error('Expected fallback without art')
          continue
        }
        if(!ok||pages[id].length!==16)throw Error(id+' missing sheet')
        for(const [i,args] of poses.entries()){
          const frame=getPaint(id,...args)
          if(!frame)throw Error(id+' missing '+args)
          const {image,x,y,w,h,scale,anchor}=frame
          const [sx,sy]=pages[id][i]
          if(sx!==x||sy!==y||x<0||y<0||w<40||h<40||x+w>image.naturalWidth||y+h>image.naturalHeight||
            !(scale>0&&scale<1.5&&anchor>=0&&anchor<=1))throw Error(id+' invalid '+i)
          ctx.clearRect(0,0,w,h);ctx.drawImage(image,x,y,w,h,0,0,w,h)
          const data=ctx.getImageData(0,0,w,h).data
          let solid=0
          for(let j=3;j<data.length;j+=4)if(data[j]>128)solid++
          if(solid/(w*h)<.13||solid/(w*h)>.94)throw Error(id+' invalid silhouette '+i)
          if(!show)continue
          ink.fillStyle=(row+i)%2?'#242337':'#171927';ink.fillRect(i*86,row*88,86,88)
          const ratio=Math.min(82/w,84/h)
          ink.drawImage(image,x,y,w,h,i*86+(86-w*ratio)/2,row*88+86-h*ratio,w*ratio,h*ratio)
        }
      }
      return show?sheet.toDataURL('image/jpeg',.93).split(',')[1]:null
    },{ids:selected.slice(offset,offset+11),installed,show})
    if(result)writeFileSync('.cache/paint/roster-'+offset+'.jpg',Buffer.from(result,'base64'))
  }
  assert.equal(requests.length,installed?selected.length:0)
  if(installed&&existsSync('public/paint/field/big-jay-oakerson.webp')){
    await page.reload()
    const count=await page.evaluate(async ids=>{
      const entry=document.querySelector('script[src$="/arcade/app.js"]').src
      const {loadFieldPaint,getFieldPaint,fieldFrames,fieldCell}=await import(new URL('../paint.js',entry))
      const poses=[['sprint',0,0],['sprint',0,.33],['hit'],['ko',1],['grab'],['aim'],['aimSide'],['aimBack']]
      for(const id of ids){
        if(!await loadFieldPaint(id))throw Error('No field sheet '+id)
        for(const [i,args] of poses.entries()){
          const pose=getFieldPaint(id,...args)
          if(!pose||!pose.image.src.includes('/paint/field/')||
            pose.x!==i%4*fieldCell||pose.y!==Math.floor(i/4)*fieldCell||
            pose.w>fieldCell||pose.h>fieldCell)throw Error('Field pose '+fieldFrames[i]+' invalid for '+id)
        }
      }
      return ids.length*poses.length
    },selected)
    console.log(count,'Royale poses verified')
  }
  if(installed&&!allowPartial&&process.argv.includes('--arcade')){
    const coverage=await page.evaluate(async roster=>{
      const entry=document.querySelector('script[src$="/arcade/app.js"]').src
      const load=f=>import(new URL(f,entry))
      const {graphics,preload,preloadPoses,draw}=await load('presentation.js')
      const {loadLandscape}=await load('minis/scenery.js')
      const {catalog}=await load('catalog.js')
      const {Session,CPU}=await load('session.js')
      const {getPaint}=await load('../paint.js')
      const tested=new Set()
      // Wrestling and the shooter each have their own arena smoke test.
      const games=[...catalog.values()].filter(game=>!['wrestling','royale'].includes(game.id))
      for(let start=0;start<roster.length;start+=4){
        const cast=Array.from({length:4},(_,j)=>roster[(start+j)%roster.length])
        await Promise.all([preload(cast),preloadPoses(cast)])
        if(cast.some(f=>!getPaint(f.id)))throw Error('Missing sheet for batch '+start)
        const canvas=document.createElement('canvas')
        canvas.width=640;canvas.height=360
        const g=graphics(canvas,roster)
        g.me=0;g.capture=true
        for(const game of games){
          await loadLandscape(game.id)
          const seats=cast.slice(0,game.maxPlayers).map(f=>({character:f.id,skill:.6,isBot:true}))
          const run=new Session(catalog,roster,{id:game.id,seats,seed:112})
          run.intro=0
          const inputs=seats.map(()=>CPU)
          for(let i=0;i<72&&!run.done;i++){
            run.advance(inputs)
            if(i===10||i===62)draw(g,run,1/30)
          }
          for(const seat of seats)tested.add(game.id+'/'+seat.character)
        }
      }
      return {games:games.length,combinations:tested.size}
    },roster)
    assert.equal(coverage.combinations,coverage.games*roster.length)
    console.log(coverage.combinations,'arcade game and comic combinations rendered')
  }
  assert.deepEqual(errors,[])
  console.log(installed?selected.length+' pages, '+selected.length*16+' poses, no initial sheet requests':'Unillustrated edition fallback passed')
}finally{
  await browser.close()
  http.close()
}
