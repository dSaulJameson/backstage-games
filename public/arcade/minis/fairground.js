// Static art is rasterized once per set. Keep only the current backdrop:
// the arcade cycles through games and each full-size layer costs 3.5 MiB.
let cached, last, variant
export const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
export function backdrop(ctx, paint, index = 0) {
  if (typeof document === 'undefined') return
  if (!cached) {
    cached = document.createElement('canvas')
    cached.width = 1280
    cached.height = 720
  }
  if (last !== paint || variant !== index) {
    const c = cached.getContext('2d')
    if (!c) return
    c.clearRect(0,0,1280,720)
    c.save()
    paint(c,index)
    c.restore()
    last = paint
    variant = index
  }
  ctx.drawImage(cached,0,0)
}

export function ramp(c,y,h,...colors) {
  const g=c.createLinearGradient(0,y,0,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}

export function glow(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g
  c.fillRect(x-r,y-r,2*r,2*r)
}

export function cut(c,color,...points) {
  c.fillStyle=color
  c.beginPath()
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.closePath()
  c.fill()
}

export function box(c,x,y,w,h,r,color) {
  c.fillStyle=color
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  c.fill()
}

export function noise(i) {
  const x=Math.sin(i*127.13+31.7)*4317.3
  return x-Math.floor(x)
}

export function fir(c,x,y,h) {
  c.save()
  c.translate(x,y)
  c.scale(h/100,h/100)
  c.fillStyle='#251e39'
  c.fillRect(-4,-24,8,25)
  for(let i=0;i<4;i++){
    const w=33-i*5, b=-7-i*19
    cut(c,'#092036',0,b-44,w,b-2,8,b-6,0,b,-w,b-2)
    cut(c,'#246179',0,b-45,0,b-8,-w,b-2)
    cut(c,'#6aa2c3',0,b-46,w,b-8,7,b-15,-7,b-10,-w,b-9)
    cut(c,'#dff7ff',0,b-46,9,b-27,0,b-30,-w,b-9)
  }
  c.restore()
}
