// One input word per frame. Keep the arcade's action bits untouched.
// Send look independently of the trigger for strafing and tap shots.
// Royale uses the unsigned high bit for a throw. Strip it before
// parsing either a legacy overhead shot or a first-person look.
export const THROW=0x80000000
const circle=2*Math.PI
const ANALOG=1<<30,FPS=1<<29,ASSIST=1<<28
export const isLook=m=>Number.isInteger(m)&&m>=FPS&&m<2*ANALOG&&!!(m&FPS)&&!(m&128)
export function lookWord(yaw,pitch,assist=false){
  const az=Math.round(yaw*4096/circle)&4095
  const el=128+Math.round(Math.max(-1,Math.min(1,pitch))*127)
  return FPS|(assist?ASSIST:0)|(el<<20)|(az<<8)
}
// Trade two bits of yaw for four stick speeds. The direction nibble now
// encodes sixteen points on the circle, independent of look and actions.
export function stickWord(yaw,pitch,assist,x,y){
  if(!x&&!y)return lookWord(yaw,pitch,assist)
  const speed=Math.min(3,Math.floor(Math.hypot(x,y)*4))
  const dir=Math.round(Math.atan2(y,x)*16/circle)&15
  return ANALOG|(lookWord(yaw,pitch,assist)&~768)|(speed<<8)|dir
}
export function steer(m,buttons){
  if(!isLook(m))return {...buttons,aim:m>=256?((m>>8)-1)*Math.PI/128:undefined}
  if(m&ANALOG){
    const speed=(((m>>8)&3)+1)/4,angle=(m&15)*circle/16
    buttons={...buttons,mx:Math.cos(angle)*speed,my:Math.sin(angle)*speed}
    m&=~768
  }
  const aim=((m>>8)&4095)*circle/4096,pitch=(((m>>20)&255)-128)/127
  const x=Math.cos(aim),y=Math.sin(aim)
  return {...buttons,aim,pitch,assist:!!(m&ASSIST),
    mx:-buttons.my*x-buttons.mx*y,my:-buttons.my*y+buttons.mx*x}
}
