// Build a compact Royale-only page per performer. Preserve source pixels,
// registration and proportions. Blank space compresses away in the WebP.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs'
import {pages} from '../public/paint-pages.js'
import {fieldCell,fieldFrames} from '../public/paint.js'
const browser=await chromium.launch()
const base='public/paint'
let original=0,packed=0,processed=0
try{
  const page=await browser.newPage()
  mkdirSync(base+'/field',{recursive:true})
  for(const [id,rects] of Object.entries(pages)){
    const src=base+'/'+id+'.webp',dest=base+'/field/'+id+'.webp'
    if(!existsSync(src))continue
    if(!process.argv.includes('--incremental')||!existsSync(dest)||statSync(dest).mtimeMs<statSync(src).mtimeMs){
      const data=await page.evaluate(async({url,rects,cell,indices})=>{
        const image=new Image()
        image.src=url
        await image.decode()
        const canvas=document.createElement('canvas')
        canvas.width=cell*4
        canvas.height=cell*2
        const c=canvas.getContext('2d')
        for(const [i,n] of indices.entries()){
          const [x,y,w,h]=rects[n]
          if(w>cell||h>cell)throw Error('Pose exceeds the field cell size')
          c.drawImage(image,x,y,w,h,i%4*cell,Math.floor(i/4)*cell,w,h)
        }
        return canvas.toDataURL('image/webp',.91).split(',')[1]
      },{url:'data:image/webp;base64,'+readFileSync(src).toString('base64'),rects,cell:fieldCell,indices:fieldFrames})
      writeFileSync(dest,Buffer.from(data,'base64'))
    }
    original+=statSync(src).size
    packed+=statSync(dest).size
    processed++
  }
  console.log({processed,original,packed})
}finally{await browser.close()}
