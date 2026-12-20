import { chromium } from 'playwright-core'
import { readFileSync,writeFileSync,mkdirSync,existsSync } from 'node:fs'
import { createGameServer } from '../server.mjs'
import { PNG } from 'pngjs'
import { costume } from '../public/costumes.js'

const roster=JSON.parse(readFileSync('roster.json','utf8'))
const out='assets/full-body'
const append=process.argv.includes('--append')
const refresh=new Set(process.argv.slice(2).filter(s=>!s.startsWith('--')))
mkdirSync(out,{recursive:true})
mkdirSync('public/cards',{recursive:true})
const {http}=createGameServer(roster)
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
let browser
const frames=[
  ['idle',0,.22],['idle',.5,.79],['run',0,.08],['run',.25,.17],
  ['run',.5,.26],['run',.75,.35],['jump',.5],['block',.5],
  ['attack',.11],['attack',.32],['attack',.72],['hit',.14],
  ['special',.1],['special',.33],['ko',.34],['ko',1],
  ['kick',.18],['kick',12/34],['kick',.61],['kick',.82]
]
const grid={width:384,height:344,columns:4,rows:frames.length/4,anchor:[152,250],facing:'right',frames:frames.map(([action,progress])=>({action,progress})),fighters:[]}
const bytes=url=>Buffer.from(url.split(',')[1],'base64')
try {
  browser=await chromium.launch({headless:true})
  const p=await browser.newPage()
  await p.goto('http://127.0.0.1:'+http.address().port+'/combat')
  await p.evaluate(async roster=>{
    window.art=await import('/arena.js')
    await Promise.all(roster.map(f=>window.art.loadPortrait(f)))
    const c=document.createElement('canvas').getContext('2d')
    for(const f of roster)window.art.drawFighterPreview(c,f)
    await document.fonts.ready
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  },roster)
  for(const f of roster){
    if(append && !refresh.has(f.id) && existsSync(out+'/'+f.id+'.png') && existsSync('public'+f.card)){
      grid.fighters.push({id:f.id,name:f.name,sheet:f.id+'.png'})
      continue
    }
    const [sheet,card]=await p.evaluate(({f,frames,grid,costumeHeight})=>{
      const canvas=document.createElement('canvas')
      const c=canvas.getContext('2d')
      canvas.width=grid.width*grid.columns
      canvas.height=grid.height*grid.rows
      frames.forEach(([a,u,t=.5],i)=>{
        c.setTransform(1,0,0,1,(i%grid.columns)*grid.width+grid.anchor[0],Math.floor(i/grid.columns)*grid.height+grid.anchor[1])
        window.art.drawFighterPreview(c,f,a,u,t)
      })
      const sheet=canvas.toDataURL('image/png')
      canvas.width=320;canvas.height=368
      // Leave room for the entire lead fist, including the widest glove.
      const cropOffset = Math.min(0, costumeHeight-0.95)*111
      c.setTransform(2.58,0,0,2.58,112,548+2.58*cropOffset)
      window.art.drawFighterPreview(c,f,'idle',.5,.45)
      return [sheet,canvas.toDataURL('image/webp',.94)]
    },{f,frames,grid,costumeHeight:costume(f.id).height})
    const png=bytes(sheet)
    const {data,width,height}=PNG.sync.read(png)
    const counts=Array(frames.length).fill(0)
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(data[(y*width+x)*4+3]<25)continue
      counts[Math.floor(y/grid.height)*grid.columns+Math.floor(x/grid.width)]++
      if(x%grid.width===0 || y%grid.height===0)throw Error(f.id+' sprite overflow at '+x+','+y)
    }
    if(Math.min(...counts)<3500)throw Error('Missing frame '+f.id)
    writeFileSync(out+'/'+f.id+'.png',png)
    // Only supply a fallback for new fighters without an illustration.
    if(!existsSync('public'+f.card))writeFileSync('public'+f.card,bytes(card))
    grid.fighters.push({id:f.id,name:f.name,sheet:f.id+'.png'})
  }
  writeFileSync(out+'/manifest.json',JSON.stringify(grid,null,2)+'\n')
  console.log('Catalogued',roster.length*frames.length,'frames for',roster.length,'fighters')
} finally {
  await browser?.close()
  http.close()
}
