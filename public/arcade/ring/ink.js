// Two reusable surfaces for the whole cast. Paint the actual moving pose once,
// then use its alpha for side light, a keyline and the reflection on the ground.
// No readbacks, per-character buffers, or CSS filters on the game canvas.
let art,mask
function surface(){
  const canvas=document.createElement('canvas')
  canvas.width=672;canvas.height=624
  const ctx=canvas.getContext('2d')
  ctx.scale(1.5,1.5)
  ctx.lineJoin=ctx.lineCap='round'
  return ctx
}
export function litPose(c,x,y,paint,{flash=0,reflection=false,glint='#ffbe58'}={}){
  art??=surface()
  mask??=surface()
  const ox=224,oy=350
  art.clearRect(0,0,448,416)
  art.save()
  art.translate(ox,oy)
  paint(art)
  art.restore()
  mask.clearRect(0,0,448,416)
  mask.drawImage(art.canvas,0,0,448,416)
  mask.save()
  mask.globalCompositeOperation='source-in'
  mask.fillStyle='#10091b'
  mask.fillRect(0,0,448,416)
  c.save();c.translate(x,y)
  if(reflection){
    c.save()
    c.scale(1,-.5)
    c.globalAlpha*=.16
    c.drawImage(art.canvas,-ox,-oy,448,416)
    c.restore()
  }
  // Outer pen and two-tone reflected light. Keep the warm key above the eyes.
  c.drawImage(mask.canvas,-ox-3,-oy-1,448,416)
  c.drawImage(mask.canvas,-ox+3,-oy-1,448,416)
  c.drawImage(mask.canvas,-ox,-oy+3,448,416)
  const edge=mask.createLinearGradient(ox-80,oy-176,ox+68,oy-138)
  edge.addColorStop(0,'#36d5ff')
  edge.addColorStop(.44,'#a1eaff')
  edge.addColorStop(.57,'#ffecbe')
  edge.addColorStop(1,glint)
  mask.fillStyle=edge
  mask.fillRect(0,0,448,416)
  mask.restore()
  c.drawImage(mask.canvas,-ox-1.5,-oy-1.7,448,416)
  c.drawImage(mask.canvas,-ox+1.5,-oy-1.7,448,416)
  art.save()
  art.globalCompositeOperation='source-atop'
  const light=art.createLinearGradient(ox-85,oy-206,ox+58,oy-124)
  light.addColorStop(0,'#35ccff29')
  light.addColorStop(.49,'#29caff00')
  light.addColorStop(.61,'#fff00000')
  light.addColorStop(1,'#ff99391d')
  art.fillStyle=light;art.fillRect(0,0,448,416)
  if(flash>0){
    art.fillStyle='rgba(255,240,209,'+flash+')'
    art.fillRect(0,0,448,416)
  }
  art.restore()
  c.drawImage(art.canvas,-ox,-oy,448,416)
  c.restore()
}
