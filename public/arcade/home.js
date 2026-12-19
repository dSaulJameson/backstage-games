// First paint for the arcade library. It draws the posters from small
// pregenerated thumbnails (scripts/check-home.mjs --build) so the homepage is
// visible and clickable before the game engine, roster and portraits arrive.
// app.js imports this same module, takes over the buttons and replays any
// choice made while it was still loading.
import {posters} from './posters.js'

export const pending={game:null,join:null}
const $=id=>document.getElementById(id)
function element(tag,text){
  const node=document.createElement(tag)
  if(text!=null)node.textContent=text
  return node
}
function picture(src,eager){
  const im=new Image()
  im.alt='';im.decoding='async'
  if(!eager){im.loading='lazy';im.fetchPriority='low'}
  im.src=src
  return im
}
function render(){
  if($('features').childElementCount)return
  const link=element('a')
  link.href='/combat';link.className='poster duel'
  link.append(picture('/previews/combat2.webp',true),element('b','Comedy Combat'),element('small','1–4 PLAYERS'))
  $('features').append(link)
  posters.forEach(item=>{
    const button=element('button')
    button.className='poster'
    button.dataset.game=item.id
    button.append(picture('/previews/'+item.id+'.webp',item.feature),element('b',item.name),element('small',item.label))
    if(item.feature){
      const img=picture(item.card,true)
      img.className='cover'
      button.style.setProperty('--tone',item.tone)
      button.append(img)
    }
    button.onclick=()=>{pending.game=item.id;document.body.style.cursor='progress'}
    $(item.feature?'features':'minis').append(button)
  })
  $('join').onsubmit=e=>{
    e.preventDefault()
    pending.join=$('code').value.trim()
    document.body.style.cursor='progress'
  }
}
render()
