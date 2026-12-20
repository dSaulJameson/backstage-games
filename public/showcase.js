import { demonstrate } from './arena.js'
import { drawStage } from './stages.js'

const demo = document.querySelector('#showcase')
const ctx = demo.querySelector('canvas').getContext('2d')
let start, viewed, opponent, lastCue

export function inspect(f,roster,select){
  viewed=f
  opponent=roster.find(entry=>entry.id!==f.id)
  start=performance.now()
  lastCue=-1
  demo.querySelector('h2').textContent=f.name
  demo.querySelector('strong').textContent='★ '+f.move.name
  demo.querySelector('p').textContent=f.move.description
  const notes=demo.querySelector('.hook')
  notes.replaceChildren()
  if(f.move.hook){
    notes.append(f.move.hook+' ')
    const source=document.createElement('a')
    source.textContent='Source ↗'
    source.href=f.move.inspiration
    source.target='_blank'
    source.rel='noopener noreferrer'
    notes.append(source)
  }
  demo.querySelectorAll('.moveRow button').forEach((b,i)=>b.onclick=()=>{
    inspect(roster[(roster.indexOf(viewed)+(i?1:-1)+roster.length)%roster.length],roster,select)
  })
  const pick=demo.querySelector('#pickThis')
  pick.textContent=select?'Choose '+f.name:'Back to lobby'
  pick.onclick=()=>{demo.close();select?.(viewed)}
  if(!demo.open) demo.showModal()
}
export function animatePreview(now,stage,effects){
  if(demo.open){
    drawStage(ctx,stage,now/1000)
    ctx.save()
    ctx.fillStyle='#08041847'
    ctx.fillRect(0,0,1280,720)
    ctx.scale(2,2)
    const elapsed=(now-start)/1000
    const cycle=Math.floor(elapsed/3.2)
    if(cycle!==lastCue && elapsed%3.2>=.7 && elapsed%3.2<.95){
      effects?.preview(viewed)
      lastCue=cycle
    }
    demonstrate(ctx,viewed,elapsed,opponent)
    ctx.restore()
  }
}
