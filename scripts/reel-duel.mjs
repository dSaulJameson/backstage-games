// Record the normal WebGL renderer at fixed timestep, including hitstop,
// without depending on the machine's real-time playback speed.
import {chromium} from 'playwright-core'
import {readFileSync,mkdirSync} from 'node:fs'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createGameServer} from '../server.mjs'

const roster=JSON.parse(readFileSync('roster.json','utf8'))
const {http}=createGameServer(roster)
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
let browser,encoder
try{
  const base='http://127.0.0.1:'+http.address().port
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1152,height:648}})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto(base+'/combat')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.evaluate(async roster=>{
    const {setupArena}=await import('/combat2/arena.js')
    const {createDuel,stepDuel}=await import('/combat2/duel.js')
    const canvas=document.createElement('canvas')
    canvas.style.cssText='width:1152px;height:648px;position:fixed;inset:0'
    document.body.append(canvas)
    const draw=await setupArena(canvas)
    let s
    window.take=async(first,second,gap)=>{
      s=createDuel({roster,first,second,cpu:false})
      while(s.phase==='intro')stepDuel(s)
      s.players[0].x=-gap/2
      s.players[1].x=gap/2
      await draw.prepare(s.players)
      // Settle the camera on the new stage marks before the cut.
      for(let i=0;i<9;i++)draw(s,i/12)
    }
    window.frame=(tick,keys)=>{
      for(const mask of keys)stepDuel(s,mask)
      draw(s,1+tick/60)
      return canvas.toDataURL('image/jpeg',.94).split(',')[1]
    }
  },roster)
  mkdirSync('showcase',{recursive:true})
  encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-',
    '-an','-pix_fmt','yuv420p','-c:v','libx264','-threads','3','-crf','17','-movflags','+faststart',
    'showcase/Combat-II-training.mp4'],{stdio:['pipe','ignore','inherit']})
  const done=once(encoder,'close')
  const acts=[
    ['luis-j-gomez','josie-marcellino',3.8,144,t=>[t>=16&&t<36?2:t===38?48:0,t>=16&&t<36?1:8]],
    ['big-jay-oakerson','shane-gillis',1.28,114,t=>[t<14?0:t<22?16:t<39?36:t<49?0:t<57?16:t<74?40:0,0]],
    ['josie-marcellino','luis-j-gomez',3.7,122,t=>[0,t===13?64:0]],
    ['big-jay-oakerson','tim-dillon',4.1,132,t=>[t===12?64:0,0]],
    ['joe-rogan','big-jay-oakerson',.99,130,t=>[t===13?64:0,0]]
  ]
  for(const [first,second,gap,duration,keys] of acts){
    await page.evaluate(args=>window.take(...args),[first,second,gap])
    for(let t=0;t<duration;t+=2){
      const data=await page.evaluate(args=>window.frame(...args),[t,[keys(t),keys(t+1)]])
      if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain')
    }
    console.log(first,second)
  }
  encoder.stdin.end()
  if((await done)[0]!==0)throw Error('Video encoder failed')
}finally{
  if(encoder?.exitCode===null)encoder.kill()
  await browser?.close()
  http.close()
}
