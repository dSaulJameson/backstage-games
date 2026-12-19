import { drawStage } from './stages.js'
import { specialTitles } from './special-titles.js'
import { POCKET, matchScale } from './powers.js'
import { costume } from './costumes.js'
import { guestA } from './guest-a.js'
import { guestB } from './guest-b.js'
import { guestC } from './guest-c.js'
import { drawBall, drawCodeCounter, drawDunk, drawPencil, drawSketch } from './lemon.js'

// Logical coordinates match the server. Only presentation state lives here.
const FLOOR = 600, TAU = Math.PI * 2
const ink = '#110d20', cream = '#fff3cf', gold = '#ffcf4a'
const colors = ['#ff4b58', '#47caff', '#ffcf38', '#58e79a']
const paths = new Map()
const heads = new Map()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const highlights = new WeakMap()

function portrait(url) {
  if (!url || typeof Image==='undefined') return null
  if (!heads.has(url)) {
    const img = new Image()
    img.src = url
    heads.set(url,img)
  }
  const img=heads.get(url)
  return img.complete && img.naturalWidth ? img : null
}

const clamp = n => Math.max(0, Math.min(1, n))
const mix = (a, b, t) => a + (b - a) * t

function paint(c, path, fill, edge, width) {
  if (fill) {
    c.fillStyle = fill
    path ? c.fill(path) : c.fill()
  }
  if (edge) {
    c.lineWidth = width
    c.strokeStyle = edge
    path ? c.stroke(path) : c.stroke()
  }
}

// Cache the fixed illustration paths only. Animated geometry uses points().
function art(c, d, fill, edge, width = 3) {
  if (!paths.has(d)) paths.set(d, new Path2D(d))
  paint(c, paths.get(d), fill, edge, width)
}

function points(c, pts, fill, edge, width = 3) {
  c.beginPath()
  c.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
  if (fill) c.closePath()
  paint(c, null, fill, edge, width)
}

function oval(c, x, y, rx, ry, fill, edge, width = 3) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, TAU)
  paint(c, null, fill, edge, width)
}

function box(c, x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

function stops(g, palette) {
  palette.forEach((s, i) => g.addColorStop(i / (palette.length - 1), s))
  return g
}

function glow(c, x, y, w, h, color) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  box(c, -1, -1, 2, 2, g)
  c.restore()
}

function label(c, value, x, y, size, color, maxWidth, align = 'center') {
  c.font = size + 'px Anton, Impact, "Arial Black", sans-serif'
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(value, x, y, maxWidth)
}

// Draw tapered links aligned to the current joint locations.
function link(c, a, b, r, s, color, shade) {
  const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy)
  c.save()
  c.translate(...a)
  c.rotate(Math.atan2(dy,dx))
  c.beginPath()
  c.arc(0,0,r,Math.PI/2,3*Math.PI/2)
  c.arc(len,0,s,-Math.PI/2,Math.PI/2)
  c.closePath()
  paint(c,null,color,ink,3.4)
  points(c,[-r*.7,0,len*.6,s*.46,len,s*.32,len,s*.93,0,r*.87],shade)
  points(c,[-r*.34,-r*.54,len*.26,-r*.87,len*.74,-s*.66,len*.36,-s*.57,0,-r*.18],'#ffeed632')
  points(c,[len*.8,-s*.8,len*.65,-s*.19,len*.9,-s*.45,len*.68,s*.27],null,'#0a0a241e',1.3)
  c.restore()
}

function head(c,f,size) {
  if (f.portrait) {
    const ratio=f.portrait.naturalWidth/f.portrait.naturalHeight
    const h=Math.min(size,size*1.12/ratio), w=h*ratio
    // Anchor the jaw rather than the ends of the locks on the varsity portrait.
    c.drawImage(f.portrait,-w*.5,f.detail==='varsity'?-h*.82:-h*.94,w,h)
    return
  }
  // Loading silhouette for slow connections or a new entry without artwork.
  c.save()
  c.scale(size/66,size/66)
  art(c,'M-25 -25 Q-32 -63 0 -63 Q27 -63 23 -32 L29 -21 L23 -19 Q23 4 6 0 Q-16 -4 -25 -25 Z',f.skin,ink)
  art(c,'M-22 -17 L-30 -44 Q-30 -62 -14 -61 Q2 -74 26 -56 L21 -43 L-9 -45 L-13 -24 Z',ink)
  art(c,'M0 -34 L19 -31 L7 -28 Z M7 -13 L20 -15 L12 -11 Z',ink)
  c.restore()
}

function leg(c,f,hip,knee,foot,near,pitch,spin=0) {
  const {pants,accent,build,detail}=f
  const r=11*build, shade='#10091c6b'
  link(c,hip,knee,r+3,r,pants,shade)
  link(c,knee,foot,r+1,9*build,pants,shade)
  const seamX=mix(knee[0],foot[0],.6)
  const seamY=mix(knee[1],foot[1],.6)
  points(c,[knee[0]-5,knee[1]+3,seamX-6,seamY,foot[0]-4,foot[1]-3],null,'#ffecd030',1.4)
  c.save()
  c.translate(...knee)
  c.scale(build,1)
  art(c,'M-10 -4 Q-6 -11 6 -9 L10 -6 L11 2 L4 8 L-10 4 Z',pants)
  art(c,'M-8 0 L7 -6 L2 -1 L10 1 L-4 4 Z','#fff3')
  art(c,'M-11 -6 L5 -10 L-3 -6 L3 -6 L-8 -2 M-12 1 L-3 6 L-9 5 Z','#0a0a243a')
  if(detail==='boxing'||detail==='ring') {
    art(c,'M-13 -3 L14 -12 L14 1 L-12 9 Z',accent,ink,2)
  }
  c.restore()
  c.save()
  c.translate(...foot)
  c.rotate(pitch)
  if(f.id==='luis-j-gomez'){
    c.translate(0,-10)
    art(c,'M-11 7 L23 7 L28 13 L23 14 L19 10 L-11 11 Z','#bbbcd1',ink,2)
    oval(c,27,13,3,2.5,accent,ink,1)
    for(const x of [-6,17]){
      oval(c,x,13,6,6,accent,ink,1.5)
      oval(c,x,13,3.5,3.5,ink)
      oval(c,x,13,1.5,1.5,cream)
      oval(c,x+Math.cos(spin)*4,13+Math.sin(spin)*4,1,1,cream)
    }
  }
  const sneaker=detail==='boxing'||detail==='ring'?ink:near?pants:'#272637'
  art(c,'M-11 -12 L6 -14 Q10 -7 21 -4 Q28 -3 25 8 L-13 8 Z',sneaker,ink,3)
  art(c,'M-11 -9 L6 -10 L8 -7 L1 -5 L-9 -6 Z',accent)
  art(c,'M-11 2 Q0 4 25 2 L24 7 L-11 7 Z M16 1 L20 -4 Q25 -3 25 1 Z',cream)
  art(c,'M-10 4 L12 5 M7 -4 L-2 1 L-9 -2',null,'#0e0b265e',1.3)
  art(c,'M7 -7 L4 -4 M10 -5 L7 -2 M13 -4 L11 -2',null,cream,1.6)
  c.restore()
}

// In a right-facing guard the camera sees the back of the right hand
// and the palm of the left. Both thumbs tuck on the face side of the
// index knuckle. The fighter transform mirrors both arms together.
function guardFist(c,f,near) {
  const {skin,shadow}=f
  const line='#481c26b5', light='#fff3d782', shade='#5c1c2f43'
  if(near) {
    // Dorsal view. The index and middle knuckles lead the arc, then the
    // ring finger and little finger recede toward the outside of the wrist.
    art(c,'M-7.3 10.6 C-7.6 7 -11.3 5.7 -12 2 Q-12.9 -.4 -10.1 -3 L-10.4 -9 Q-10.2 -13.4 -6 -13.5 L-3.9 -13.2 Q.1 -15.4 3 -12.1 Q7 -12.5 9 -8.6 Q12.6 -7.5 12.4 -4.1 L11 -.2 Q10 3.4 7.3 7 L6.7 10.5 Q.6 12 -7.3 10.6Z',skin,ink,2.25)
    art(c,'M-10.3 -1.6 Q-7.1 -4 -6.1 -6.3 L-6.5 -.1 Q-5.3 5.1 .8 6.5 L4 5.9 Q8.2 2.7 11.1 -4 L10.1 .4 L6.6 6.5 L6 10 Q0 11 -6.7 10 L-8.2 6.1 Q-12 2 -10.3 -1.6Z',shadow)
    art(c,'M-9.8 -3.2 Q-10 1.6 -7.8 3 L-6.8 6 M-4 -12.4 L-4.7 -10.2 M3.3 -11.3 L2.1 -9 M8.8 -8.1 L7.3 -6.6',null,line,1.25)
    art(c,'M-8.7 -8.3 L-6.2 -10.1 L-5.2 -9 L-6.8 -6.9 L-7.5 -2 Z M-2 -9.5 L.7 -10.3 L1.8 -8.4 L.2 -6.8 L-2.1 2 L-2.3 -6.8 Z M4.3 -6 L6.4 -7.3 L7 -5.1 L5.8 -3.7 L1 3.1 L3.6 -3.3 Z M9.2 -4.5 L10.6 -4.7 L9.8 -2.3 L7.4 -.6Z',shade)
    art(c,'M-9 -9 Q-8.8 -12.7 -5.7 -12 L-5 -10.9 L-7 -10.8Z M-3.2 -10.5 L-2.4 -12.6 Q.6 -13.3 2 -11.3 L.8 -10 L-1.1 -10.7Z M3.6 -9.1 Q6 -11 7.7 -8.7 L6 -8.2 L4.9 -8.6 L3.2 -7.2Z M8.5 -5.7 L9.7 -6.9 L11 -5.5 L9.5 -5.5 L8 -3.8Z M-5.1 -7.8 L-3.5 -8.8 L-4.1 -.3 L-5 1Z M.4 -4.6 L2.5 -7.1 L.5 -.4 L-1 1.4Z M-10.8 .1 L-10.3 -1 L-10 2.7Z',light)
    if(f.detail==='gloves') {
      art(c,'M-10.4 -4.9 Q-7.8 -3.2 -5.3 -6.3 Q-2 -4.2 .7 -6.1 Q4 -3.4 6.1 -4.1 L11.6 -2.6 L10.1 2.2 L7.1 7.8 L6.9 10.7 L-7.4 10.7 L-8.6 6 L-11 3.8Z','#252431',ink,1.6)
      art(c,'M-9.5 -3.3 L-6.4 -4.4 L-3 -1.4 L.8 -4.6 L4 -.9 L6.8 -2.7 L10.2 -2.1 L7.8 1.2 L3.2 2.4 L-4.4 .6Z','#59586b')
      art(c,'M-6.4 5.7 Q.3 7.2 6.5 5.6 M-7 -2 L-5.1 -1.3 M-1.8 -1.2 L-.1 -1.2 M3.2 -.3 L4.6 -.6',null,'#b3acbf',.9)
    }
    return
  }

  // Palm side. Compress the distal joints into the palm and lay the thumb
  // over the index and middle fingers, with its last joint bent inwards.
  art(c,'M-7 10 Q-7.6 7.9 -10.9 3.1 Q-13.2 -.2 -11.4 -4 L-11.7 -8.9 Q-12 -13.5 -7.1 -13.6 L-5 -13.1 Q-1.6 -15.6 1.8 -12.6 Q6.1 -13 7.7 -9.9 Q11.8 -9.3 12.3 -5.8 L11.6 -1.2 Q10.8 2.6 8.1 5.6 L7.1 10.4 Q1 11.4 -7 10Z',skin,ink,2.25)
  art(c,'M-10.8 -6 L-6.1 -6.8 L-2.9 -4.7 L-.3 -6 L3.7 -3.6 L5.4 -4.8 L9.4 -2.1 L11 -3.2 L10.5 .7 Q8.8 6.6 6.8 7.8 L6 9.6 L-6 9.2 L-9.8 3.3 L-3.2 4.2 L-1.8 .8Z',shadow)
  art(c,'M-6.3 -5.4 Q-4.6 -5.9 -2 -4 Q-.1 -5.7 2.7 -3.2 Q4.4 -4.6 7.2 -2.3 L10.9 -2.3 L10 -.6 Q8.6 .9 6.3 .1 Q4.6 2.1 1.9 1.7 L-.4 3.5 L-5.2 2.3Z',line)
  art(c,'M-5.2 -12.9 Q-6 -10.7 -5.4 -8.8 M1.6 -12.3 Q1 -9.6 .1 -6.8 M7.5 -9.6 Q6.8 -7.4 5.1 -5.2 M-.3 -6.5 Q1.2 -3.1 4.4 -3.1 L5.3 -4.4 Q6.7 -.8 9.4 -.8 L11.3 -2.2',null,ink,1.25)
  art(c,'M-10.4 -8.6 Q-10.6 -12.7 -6.7 -12 L-6.8 -10.4Z M-4.2 -9 L-3.7 -12 Q-1.3 -13.6 .4 -11.8 L-.7 -10.2 L-2.5 -10.4Z M1.4 -7 L3 -10.8 L5 -10.6 L6 -9.3 L4.8 -8.9 L3.1 -9.1Z M7 -5.3 L8.6 -8.3 L10.6 -6.6 L9.9 -5.5 L8.8 -6.2Z M2.2 4 Q6 1 8.7 1.6 L6 4.6 L3.4 5.5Z',light)
  if(f.detail==='gloves'){
    art(c,'M-11 -3 L-3 -2 Q0 1 3 -.8 Q6 1.4 8 -.6 L11.2 .2 L7 10 L-7 10 L-11 3Z','#34303f',ink,1.35)
    art(c,'M-5 5.5 Q.6 8 6.7 4.4',null,'#848296',1.1)
  }
  art(c,'M-10.7 2.5 Q-12.9 -.7 -11 -5.7 Q-10.1 -8.8 -6.5 -8.3 L-2.4 -6.8 L2 -3.5 Q4.1 -1.8 2.5 .2 Q1.4 1.6 -1.1 .4 L-5.1 -1.7 Q-3.2 1.3 -5 3.3',skin,ink,1.5)
  art(c,'M-10.8 1.3 Q-10.1 -4.2 -7.9 -4.4 L-2.8 -2.7 L.8 -.1 L-5.8 -2.8 L-6.3 1.6 L-8.5 4.4Z',shadow)
  art(c,'M-10.7 -3.1 Q-10 -7.4 -7.4 -7.3 L-4.2 -6.2 L-6.9 -5.8Z M-2.1 -3.4 L-.8 -4.3 L1.7 -2.7 Q2.7 -1.8 1.8 -.7 L.4 -.5 L-2.4 -2Z',light)
  art(c,'M-3.4 -3.7 L-2.9 -5.1 M-4.7 6.3 Q-1.2 7.3 .5 5.5',null,line,.92)
}

// Viewed along the edge of the turning fist. The long axis now runs
// horizontally from wrist to knuckles, with the thumb folded underneath.
function strikingFist(c,f) {
  const {skin,shadow}=f
  art(c,'M-10 -6.7 Q-5.7 -6.6 -.8 -10 L7 -11.2 Q12.6 -11 13 -7.4 Q15 -5.1 13.7 -1.7 Q14 1.9 11.4 3.8 Q11 7.4 6.3 8.4 Q3.4 11.7 -2.3 9.4 L-7.4 7 L-10.5 7Z',skin,ink,2.25)
  art(c,'M-9.5 3 Q-5.6 4.1 -.2 .2 L5 -2.3 L8 .2 L12.6 -1.5 Q12.3 1 10.1 3.4 Q10.1 6.3 5.1 7.4 L1.2 9.5 L-9.7 6Z',shadow)
  art(c,'M-8.7 -5.3 L1.8 -9 L8.8 -9.7 L10.8 -8.1 L6.5 -8.2 L4.1 -7.1 L1.3 -7.3Z M-3.4 -3.5 L4.7 -6.2 L7 -5 L5.4 -4.4 L3.5 -4.8Z M10.2 -6.4 L12.7 -5.6 L12.3 -3 L10.2 -3.8 Z','#fff2d79e')
  art(c,'M11.7 -7.4 L9.3 -7.6 M13 -2.7 L10.3 -3.1 L7.3 -2 M11 2.3 L8.6 1.7 L6.2 2.4 M-5.5 -1.5 L1.8 -3.2 M-1.8 2.1 L4.2 -.6',null,'#562434b0',1.04)
  art(c,'M-4.6 7.8 Q-1.1 8.4 1.3 5 L5.1 3.2 Q8.7 2 9 5.1 Q8.6 8.8 3.8 9.9 Q.9 10.7 -2 9.3',shadow,ink,1.45)
  art(c,'M2.5 6.2 Q6 3.2 7.5 4.5 L6.8 6.4 L4 7.4Z',skin)
  if(f.detail==='gloves'){
    art(c,'M-10 -6.8 L.6 -10 L7 -10.9 L7 -7.6 L4 -4.1 L6 -.9 L3.5 2.2 L-.2 4.1 L-3 8.9 L-10.3 7Z','#2c2b38',ink,1.65)
    art(c,'M-8 -4 L2.9 -7 L.2 -4 L-6 -2 Z M-5.6 3 L-.1 1 L-2.1 4Z','#868499')
  }
}

function paddedFist(c,f,near) {
  art(c,'M-8.5 10 Q-9 7 -12 4 C-16 -1 -16 -13 -9 -16 Q-5 -18 2 -16.8 Q13 -15 14 -7 Q15 1.1 10.7 6 L8 11 Q1 13 -8.5 10Z',f.accent,ink,2.45)
  art(c,'M-12.7 -8 Q-8.9 1 2.4 .2 Q10.2 -.5 12.4 -6 Q12.6 2 7.4 7 L7.6 10 Q-1 11 -7.9 9 L-9 5 Q-13.9 2 -12.7 -8Z','#76232689')
  art(c,'M-11.9 -8 C-10 -16 -.2 -17 7.7 -11.2 Q.5 -14.6 -7.1 -10.6Z M-9 -8 L-6 -9 L-7.8 -6Z','#fff8cbbf')
  if(near) {
    art(c,'M-12 -4 Q-8 -4 -8 2 L-6 5 M-5 7 Q1 9 7 6',null,'#602126d9',1.45)
  } else {
    art(c,'M-7 -4 Q4 3 12 -5 L10 .8 Q4 6 -7 4Z','#3e1f2bb8')
    art(c,'M-11 5 Q-17 2 -14 -5 Q-12 -9 -8 -7 L.5 -3.3 Q4 -.9 .7 2 Q-1 4 -6 2 L-7 6',f.accent,ink,1.95)
    art(c,'M-13 -.1 Q-9 -3 -6 0 L-1 2 L-6 1.3 L-7 4.5 L-10 4Z','#64203380')
    art(c,'M-12 -3 Q-11 -7 -6 -4.7 L-3 -2.7 L-8 -3.8Z','#fff9d1ba')
  }
}

function openPalm(c,f) {
  // Fan out from a curved metacarpal arch, with the little finger set
  // lower and the thumb foreshortened across the heel of the palm.
  const {skin,shadow}=f
  art(c,'M-7 10 Q-11 4 -12 -.6 L-15 -4 L-18 -7 Q-18.8 -10.3 -15.2 -9.8 L-11.4 -7.8 L-8.2 -4.9 L-8.2 -9.4 L-11.3 -17.6 Q-11.5 -20.2 -9.2 -20.4 Q-7.6 -20.4 -6.7 -18.6 L-2.9 -10.3 L-2.4 -22.1 Q-2 -24.6 .2 -24.1 Q2 -24 2.3 -21.4 L2.9 -10.2 L6.1 -18.6 Q7 -20.7 9 -20.2 Q10.9 -19.4 10.3 -16.6 L8 -5.9 L12.4 -11 Q14.5 -13.4 16 -11.6 Q17.2 -10.6 16.1 -8.2 L12 -1.4 Q11 4 7 9.9 L1.7 10.7Z',skin,ink,2.05)
  art(c,'M-6.6 9.3 L-10 2.6 Q-7.1 4.8 -4.1 3 L-3.1 -1 Q-.5 .5 -2.7 4.7 L.4 6 L6.5 2.2 L10 -2 L14 -7.2 L10.7 -.8 L6.4 9.2Z M-7 -10 L-8 -15 L-3.6 -8.1Z M-2 -9 L.3 -16 L2.2 -9.3Z M4 -7 L8.1 -15 L6.5 -6.7Z M-16.8 -7.8 L-11 -4 L-9.2 -1.2Z',shadow)
  art(c,'M-8 -4.6 Q-3 -3.3 -3.6 2.5 M-3.7 -5.3 Q2 -6.6 7.2 -3.1 M-1.7 -1.1 L2.8 .1 L6 -.9 M-7 -13.4 L-5.9 -13.8 M-.7 -15.3 L1 -15.2 M5.9 -12 L7.2 -11.6 M10 -5.2 L11 -4.9',null,'#572831a6',1.06)
  art(c,'M-7.9 -3.5 L-5 -.6 L-6.8 2 L-9.3 -1.1Z M-2 -4.6 L4.2 -4.1 L1.8 -2.6Z M-9.9 -18.6 L-8.8 -19.2 L-7.3 -15.5Z M-.8 -22.3 L.5 -22.6 L-.1 -17.9Z M7.2 -17.3 L8.5 -18.8 L7.9 -15.2Z','#fff1cfa6')
}

function fist(c,f,near,open,turn) {
  if(f.detail==='boxing') {
    if(turn>.55) c.scale(-1,1)
    paddedFist(c,f,near)
  } else if(open) openPalm(c,f)
  else if(turn>.55) {
    c.rotate(-Math.PI/2)
    strikingFist(c,f)
  } else guardFist(c,f,near)
}

// Arm segments share a local 40-unit axis. Fabric and muscle contours then
// follow the animated elbow, including the foreshortening of a raised guard.
function arm(c,f,shoulder,elbow,hand,near,open,turn=0) {
  const {skin,shadow,shirt,accent,top,detail,build}=f
  const mass=Math.sqrt(build)
  const bare=['tank','overall','singlet','bare'].includes(top)
  const short=bare || top==='tee'
  const sleeve=detail==='varsity'?'#f9f8ff':top==='vest'?accent:shirt
  const fabricShade='#0c0a2270'
  const upper=Math.atan2(elbow[1]-shoulder[1],elbow[0]-shoulder[0])
  const angle=Math.atan2(hand[1]-elbow[1],hand[0]-elbow[0])
  const length=Math.hypot(hand[0]-elbow[0],hand[1]-elbow[1])
  const size=(near ? .94 : .9)*Math.pow(build,.32)
  const wrist=Math.max(6,length-8*size)
  c.save()
  c.translate(...shoulder)
  c.rotate(upper)
  c.scale(Math.hypot(elbow[0]-shoulder[0],elbow[1]-shoulder[1])/40,mass)
  art(c,'M-9 -8 Q-3 -15 10 -13 L17 -10 Q27 -12 38 -9 Q48 -8 48 0 Q48 10 39 10 L17 12 Q-1 16 -10 8 Q-16 0 -9 -8 Z',short?skin:sleeve,ink,3.2)
  art(c,'M-11 0 Q-2 8 10 5 L18 1 L16 6 Q28 8 38 1 L44 6 L38 9 L14 11 Q-6 14 -11 0 Z',short?shadow:fabricShade)
  art(c,'M-9 -4 Q-4 -12 7 -11 L13 -8 L4 -8 Z M19 -8 Q26 -10 33 -7 L21 -5 Z','#fff3')
  if(!bare) {
    if(top==='tee') {
      art(c,'M-10 -8 Q-3 -16 11 -13 L21 -11 Q16 -2 21 13 L12 13 Q-6 16 -12 6 Q-15 0 -10 -8 Z',sleeve,ink,2.8)
      art(c,'M-11 1 Q-3 8 9 4 L5 9 L18 6 L19 12 L6 12 Q-7 11 -11 1 Z',fabricShade)
      art(c,'M17 -10 Q13 -4 17 12',null,'#0007',1.8)
    }
    art(c,'M-10 -5 Q-4 -13 6 -11 L11 -9 L0 -8 Z M-5 -3 L10 -8 L4 -4 Z','#fff4')
    if(top==='track' || detail==='sport') art(c,'M-5 -7 L14 -8 M-6 -3 L12 -4',null,accent,1.7)
    if(top==='plaid') art(c,'M0 -11 V11 M13 -10 V11 M26 -9 V9 M-9 -5 H36 M-8 5 H36',null,accent,1.5)
    if(detail==='ink') art(c,'M23 8 L23 -3 L32 -7 L27 5 L33 -4',null,ink,1.7)
  }
  c.restore()
  c.save()
  c.translate(...elbow)
  c.rotate(angle)
  // Keep the elbow radius round even when the forearm is foreshortened.
  c.scale(1,mass)
  c.beginPath()
  c.moveTo(-8,6)
  c.quadraticCurveTo(-13,-3,-5,-9)
  c.quadraticCurveTo(wrist*.25,-13,wrist*.53,-9)
  c.lineTo(wrist,-6.5)
  c.lineTo(wrist+3,6.5)
  c.quadraticCurveTo(wrist*.64,7,wrist*.34,10)
  c.quadraticCurveTo(0,13,-8,6)
  c.closePath()
  paint(c,null,short?skin:sleeve,ink,3)
  // As a punch extends, the elbow unfolds into one continuous contour.
  // Blend out the interior edge only, keeping the silhouette unbroken.
  const straight=clamp((Math.cos(upper-angle)-.44)/.48)
  if(straight>0) {
    c.save()
    c.globalAlpha*=straight
    c.rotate(Math.atan2(Math.sin(upper-angle),Math.cos(upper-angle))/2)
    art(c,'M-14 -6 Q-6 -10 0 -8 L6 -4 L4 6 L-3 8 L-14 6 Z',short?skin:sleeve)
    art(c,'M-13 4 L-5 6 L3 5 L4 8 L-8 8 Z',short?shadow:fabricShade)
    art(c,'M-7 -6 Q-4 -2 -5 1 L-2 -2',null,short?'#602823aa':fabricShade,1.25)
    c.restore()
  }
  c.scale(wrist/40,1)
  art(c,'M-3 3 Q8 6 17 3 L27 -1 L22 3 L40 1 L40 5 L25 6 L10 9 L1 9 Z',short?shadow:fabricShade)
  art(c,'M0 -7 Q8 -11 20 -8 L31 -6 L15 -5 L3 -2 Z M17 -3 L33 -5 L21 -2 Z',short?'#fff3d761':'#ffffff32')
  if(short) art(c,'M2 6 L12 4 L22 -1 M28 3 L36 0',null,'#5f241c66',1.05)
  else {
    art(c,'M1 6 L9 -3 L6 4 L19 -2 L12 5 Z M24 5 L33 -5 L30 4 Z',fabricShade)
    if(top==='track') art(c,'M1 -6 L34 -4 M1 -2 L34 -1',null,accent,1.8)
    if(top==='plaid') art(c,'M9 -9 V9 M23 -8 V7 M1 -4 L35 -3 M1 4 L35 3',null,accent,1.45)
  }
  c.restore()
  c.save()
  c.translate(...hand)
  // A small radial bend keeps a relaxed guard from becoming a rigid rod.
  const bend=(near ? .33 : .14)*(1-turn)
  c.rotate(angle+Math.PI/2-bend)
  c.scale(size,size)
  if(near || detail==='boxing' || !short) {
    const cuff=detail==='varsity'?shirt:near||detail==='boxing'?f.color:sleeve
    art(c,'M-9 7 L9 7 L9 15 Q0 17 -9 15 Z',cuff,ink,2.1)
    art(c,'M-7 9 H7 V12 L-4 12 Z','#0e041e55')
    art(c,'M-7 13 H1',null,'#fff8',1.25)
    if(detail==='varsity')art(c,'M-8 10 H8 M-8 13 H8',null,sleeve,1.3)
  }
  c.save()
  fist(c,f,near,open,turn)
  c.restore()
  if(!near && short && detail!=='boxing' && detail!=='gloves') {
    // Carry bare skin across the wrist instead of drawing a dark joint.
    c.transform(1,0,-bend,1,0,0)
    art(c,'M-4.8 7 L5.7 7 L4.8 13 L-4.8 15 Z',skin)
    art(c,'M-4.8 7 L5.7 7 L4.8 14 L2.2 11 L-1.8 10 L-4.8 12Z',shadow)
    art(c,'M-2 8.8 Q.6 10 3.8 8.8',null,'#6028238c',.88)
  }
  c.restore()
}

function torso(c,f) {
  const {shirt,skin,shadow,accent,build,top,detail}=f
  c.save()
  c.scale(build,1)
  const suit=['jacket','plaid','leather'].includes(top) && detail!=='varsity'
  const fitted=['tank','overall'].includes(top) || detail==='lapel' || detail==='varsity'
  const outline=fitted
    ? 'M-23 -24 Q-1 -35 19 -25 L28 -6 L22 7 L26 29 Q1 37 -26 28 L-21 8 L-26 -5 Z'
    : 'M-31 -9 Q-29 -35 5 -30 Q29 -32 30 -9 L33 13 L29 17 L31 27 Q11 36 -27 30 L-25 18 L-29 12 Z'
  if (top==='bare') {
    art(c,outline,skin,ink,4)
    art(c,'M-26 -12 Q-12 4 2 -2 Q13 1 27 -7 L23 -1 L9 3 L-9 2 L-17 9 L-11 23 L23 26 Q2 34 -24 25 Z',shadow)
    art(c,'M-9 -38 L11 -37 L17 -23 L4 -13 L-12 -23 Z',skin,ink)
    art(c,'M-11 -26 Q2 -15 19 -25 L8 -10 Z',shadow)
    art(c,'M-23 -17 Q4 6 18 -19 M3 18 L6 17',null,'#81422d',2)
    c.restore()
    return
  }
  art(c,outline,shirt,ink,4)
  art(c,'M-19 -13 L-10 12 L23 7 L5 17 L26 23 L-21 27 Z','#0e091f5c')
  art(c,'M-12 -14 Q2 -23 20 -16 L25 -5 L5 -12 L-9 -7 Z','#fff2')
  art(c,'M-9 -38 L11 -37 L17 -23 Q13 -12 4 -13 L-12 -23 Z',skin,ink)
  art(c,'M-9 -34 L12 -29 L16 -24 L7 -21 L-7 -25 Z',shadow)
  if (suit) {
    art(c,'M-8 -22 Q6 -10 16 -23 L24 28 L-6 31 Z',top==='plaid'?ink:accent,ink,2)
    art(c,'M-4 -3 L14 -8 L3 -4 L15 -1 L-3 2 Z M-5 13 L21 16 L1 17 L14 21 L-2 19 L4 24 L-4 25 Z','#140c293e')
    art(c,'M-25 -19 L-12 -29 L2 -9 L-12 -15 L-7 -6 L-10 18 Z M16 -26 L25 -20 L22 -15 L26 -13 L22 2 Z',shirt,ink,2)
    art(c,'M-7 -17 L-8 27 M19 -19 L24 25',null,'#fff5',1.5)
  }
  art(c,'M-19 17 L0 23 L-20 20 Z M6 27 L28 21 L22 25 Z M15 -9 L25 -16 L22 -10 Z','#fdfbde33')
  art(c,'M7 1 L26 -2 L21 3 L19 2 L12 4 Z M20 18 L29 11 L23 20 Z M-20 26 Q4 29 18 26 L5 30 L-12 30 Z','#0a041d42')
  if (top==='plaid') art(c,'M-20 0 H-8 M-22 12 H-10 M-21 23 H-9 M-16 -10 V26 M25 -4 V24',null,accent,2)
  if (top==='hood' || detail==='hood') {
    art(c,'M-17 -16 Q-36 -19 -28 -32 Q-24 -39 -11 -33 L-4 -20 L1 -13 Z',detail==='hood'?accent:shirt,ink)
    art(c,'M-7 -18 L-4 2 M17 -18 L18 -2',null,cream,2)
    if(top==='hood') art(c,'M-13 20 L-7 10 L19 10 L24 19 L17 24 L-10 24 Z',null,'#0907208c',2)
  }
  if (top==='track'||top==='button'||top==='vest') {
    art(c,'M-10 -27 L6 -12 L15 -25 L21 -21 L18 -9 L8 -13 L8 29 M6 -13 L-9 -9 Z',shirt,ink,2)
    if(top==='vest') art(c,'M-20 0 H30 M-21 11 H30 M-21 22 H26',null,'#0a101992',3)
    if(top==='track') art(c,'M-22 -21 L-14 -26 M-19 -16 L-11 -21 M9 -9 V25',null,accent,2)
    if(top==='button') for(let j=0;j<4;j++) oval(c,10,j*8-5,1.5,1.5,accent)
  }
  if (top==='overall'||top==='singlet') {
    art(c,'M-16 -21 L-9 4 L20 3 L24 -23 M-12 3 L-10 23 L22 21 L23 2',null,accent,4)
    art(c,'M-5 9 L16 8 L12 18 L1 17 Z',ink)
  }
  switch(detail) {
    case 'skankfest':
      art(c,'M-13 -25 Q-6 -20 -7 -14 Q5 3 17 -16 L16 -24Z',skin)
      art(c,'M-12 -23 Q3 8 19 -21',null,'#625972',2)
      art(c,'M-14 21 L-6 12 L-8 18 L19 14 L13 22Z','#342e41')
      c.save()
      c.rotate(-.08)
      lettering(c,'SKANK',9,6,10,'#fff5df',29)
      lettering(c,'FEST',9,16,11,accent,24)
      c.restore()
      art(c,'M-20 30 Q0 33 22 28',null,ink,3)
      break
    case 'varsity':
      art(c,'M-11 -26 Q3 -11 15 -27 L5 -9 L5 29 H-5 L-4 -6Z',accent,ink,1.4)
      art(c,'M-18 9 L-10 14 M-18 12 L-11 17 M15 17 L21 12',null,'#06492e',2)
      art(c,'M-8 24 L-7 -6 M11 23 L10 -6',null,'#b8efbd',1.1)
      art(c,'M-17 -25 Q-13 -31 -7 -28 L-2 -14 L-9 -17 Z M12 -26 L17 -30 L21 -25 L17 -13 Z',shirt,ink,2)
      art(c,'M-14 -26 L-7 -18 M18 -26 L16 -19 M-20 25 L-5 27 M-21 28 L-5 30 M19 26 H24',null,cream,1.6)
      for(let i=0;i<4;i++)oval(c,-6+i*.7,-7+i*9,1.4,1.4,cream,ink,.65)
      art(c,'M13 -8 H24 V-4 H22 V5 L19 8 H13 L10 5 V1 H15 V3 H17 V-4 H13Z',cream,ink,1.5)
      break
    case 'bow':
      art(c,'M7 -16 L-5 -22 L-4 -10 L7 -13 L18 -10 L20 -22 Z',accent,ink,2)
      oval(c,7,-15,3,4,accent,ink,1.5)
      break
    case 'lanyard':
      art(c,'M-12 -24 L4 14 L21 -20',null,accent,2.5)
      art(c,'M-3 10 H12 V26 H-3Z',cream,ink,1.5)
      art(c,'M-2 11 H11 V16 H-2Z',accent)
      art(c,'M0 19 H9 M0 22 H6',null,ink,1.1)
      break
    case 'straps':
      art(c,'M-18 -23 L-10 23 M24 -20 L21 23',null,ink,9)
      art(c,'M-18 -23 L-10 23 M24 -20 L21 23',null,'#566b63',6)
      for(let i=0;i<5;i++) {
        points(c,[-20+i*1.6,-17+8*i,-16+i*1.6,-14+8*i],null,accent,2)
        points(c,[22-i*.6,-17+8*i,26-i*.6,-14+8*i],null,accent,2)
      }
      break
    case 'stripe':
      art(c,'M-19 -7 L28 -9 L28 3 L-17 6 Z',accent)
      art(c,'M-12 -4 H16 M-11 0 H23',null,ink,2)
      break
    case 'gloves':
      oval(c,9,1,12,12,null,accent,1.7)
      art(c,'M1 -4 L6 -1 M16 -4 L11 -1 M4 6 L13 5 M7 10 L9 19 M15 9 L15 14',null,accent,2)
      break
    case 'party': case 'floral': case 'dots':
      for (let i=0;i<4;i++) for(let j=0;j<4;j++) {
        const x=-13+i*10+(j%2)*4,y=-6+j*9
        oval(c,x,y,detail==='dots'?1.3:3,detail==='dots'?1.3:3,accent)
        if(detail!=='dots') oval(c,x,y,1.3,1.3,'#ac3728')
      }
      break
    case 'badge': case 'pocket':
      art(c,'M9 -7 L22 -7 L22 3 L16 7 L10 4 Z',detail==='badge'?accent:shirt,ink,2)
      break
    case 'chain':
      art(c,'M-6 -19 Q8 12 19 -20',null,gold,3)
      oval(c,7,1,5,5,gold,ink,1.5)
      break
    case 'letter':
      art(c,'M2 6 V-9 H14 V-1 H4',null,accent,4)
      break
    case 'cassette':
      box(c,-7,-7,29,19,ink)
      box(c,-5,-5,25,11,accent)
      box(c,-5,-3,25,2,cream)
      for (const x of [1,13]) oval(c,x,2,2.6,2.6,cream,ink,1)
      art(c,'M-2 11 L0 8 L14 8 L16 11 Z',cream)
      break
  }
  c.restore()
}

function pint(c,t) {
  c.save()
  c.rotate(.22+.22*Math.sin(t*15))
  art(c,'M12 -8 Q38 -10 28 11 Q25 16 12 16 L12 10 Q25 9 23 -1 L12 -2Z',cream,ink,2.5)
  art(c,'M-17 -11 L16 -11 L13 21 L-13 21Z',cream,ink)
  art(c,'M-14 -10 L13 -10 L10 17 L-10 17Z','#ff951b')
  art(c,'M-12 -8 L10 -8 L8 10 L-10 13Z',gold)
  box(c,-9,-4,3,17,cream)
  for(let i=0;i<4;i++)oval(c,2+Math.sin(i*7)*5,15-(t*31+i*5)%21,1.3,1.3,cream)
  art(c,'M-17 -6 Q-26 -18 -12 -19 Q-3 -31 6 -20 Q21 -23 16 -7 Q11 -10 10 -2 Q7 6 5 -2 Q6 -9 -1 -10 Q-8 -6 -17 -6Z',cream,ink,2)
  c.restore()
}

function dazed(c,id,t) {
  if(id==='shane-gillis'){
    const spin=reducedMotion.matches?0:t
    for(let i=0;i<3;i++){
      const a=spin*5+TAU*i/3
      c.save()
      c.translate(Math.cos(a)*39,-70+Math.sin(a)*10)
      c.scale(.51,.51)
      pint(c,spin+i)
      c.restore()
    }
    return
  }
  if (id==='mike-rainey') {
    art(c,'M-20 -18 C-34 -72 18 -81 25 -41',null,ink,7)
    art(c,'M-20 -18 C-34 -72 18 -81 25 -41',null,gold,3)
    oval(c,-19,-25,9,13,ink,gold,3)
    oval(c,-19,-25,4,7,'#f8c13e')
    art(c,'M-10 0 Q2 51 22 0',null,ink,7)
    art(c,'M-10 0 Q2 51 22 0',null,gold,4)
    oval(c,5,25,9,9,gold,ink,2)
    lettering(c,'?',5,25,12,ink,8)
    note(c,38,-24+Math.sin(9*t)*9,1)
  }
  if(id==='joe-derosa') {
    for(let i=0;i<3;i++) puff(c,32+6*i,-9-i*22,6+i+Math.sin(t*9+i), '#68a535','#beee6a')
  }
  for(let i=0;i<3;i++) {
    const angle=7*t+TAU*i/3
    c.save()
    c.translate(Math.cos(angle)*36,-68+Math.sin(angle)*10)
    c.rotate(angle)
    art(c,'M0 -10 L3 -3 L10 -2 L5 2 L6 10 L0 6 L-6 10 L-5 2 L-10 -2 L-3 -3 Z',gold,ink,1.6)
    c.restore()
  }
}

function nineMil(c,hand,u){
  c.save()
  c.translate(...hand)
  const flash=clamp(1-(u-.25)/.15)
  c.rotate(u<.25 ? .85*clamp(1-u*5) : -.18*Math.sin(Math.PI*flash)+.8*clamp((u-.7)/.24))
  art(c,'M-10 -19 L34 -19 L34 -5 L18 -5 L14 2 L6 2 L3 14 L-10 14 L-6 -5 L-10 -6Z','#30323c',ink,3)
  art(c,'M-8 -17 H32 V-13 H-8Z','#818899')
  art(c,'M-7 -9 H33 M8 -4 H15 L12 0 H7Z',null,ink,2)
  if(u>=.25 && flash>0){
    c.translate(34,-12)
    c.scale(flash,flash)
    glow(c,10,0,47,44,'#ffac29dd')
    art(c,'M0 0 L8 -21 L16 -8 L47 -13 L29 -1 L56 8 L18 7 L13 19Z','#ffb431',ink,2)
    art(c,'M0 0 L10 -8 L12 -3 L29 1 L11 5Z','#ffffde')
  }
  c.restore()
}

function fighter(c,p,f,t) {
  if(p.action==='hit' && p.stunnedBy==='jace-avery'){
    c.save()
    c.translate(p.x,p.y)
    drawSketch(c,f.color,p.progress,t)
    c.restore()
    return
  }
  if(p.action==='hit' && p.stunnedBy==='michael-ridley'){
    enchantedFrog(c,p,f.color,t)
    return
  }
  const a=p.action, u=p.progress, cycle=t*6+f.seat*2
  const run=a==='run', jump=p.y<FLOOR, hit=a==='hit', ko=a==='ko'
  const kind=a==='special' ? f.kind : ''
  const pocket=kind==='slam'&&f.id===POCKET.id
  const guard=a==='block' || kind==='counter'||pocket
  // Attack reaches full extension on frame 7/22. Special activates at 10/40.
  const swing=(a==='attack'||(kind&&!guard)) ? u/(kind ? .25 : 7/22) : 0
  const wind=Math.sin(Math.PI*clamp(swing/.74))
  const strike=clamp((swing-.55)/.45)*clamp(((kind?3.4:2.6)-swing)/1.35)
  const slam=kind==='slam'?strike:0
  const dunk=kind && f.id==='devan-costa'
  const dodge=kind && f.id==='ben-avery' ? clamp(u*7)*clamp((1-u)*4) : 0
  // Chamber the knee before extending the lower leg on the kick's 12th tick.
  const chamber=pocket?clamp(u*8)*clamp((.32-u)*8):a==='kick'?clamp(u*5)*clamp((.92-u)*4):0
  const extension=pocket?clamp((u-.12)/.13)*clamp((.47-u)/.14):a==='kick'?clamp((u*34-6)/6)*clamp((23-u*34)/8):0
  const kick=kind && f.id==='annie-lederman'?strike:0
  const elbowDrop=kind && f.id==='shawn-gardini'?strike:0
  if(kind && f.id==='bert-kreischer') f={...f,top:'bare'}
  const stunned=hit && p.stunnedBy
  const tipsy=stunned==='shane-gillis'&&!reducedMotion.matches
  const recoil=tipsy?.24+Math.sin(u*15)*.68:stunned?.3+Math.sin(u*10)*.26:hit?Math.sin((1-u)*2.1):0
  const skating=f.id==='luis-j-gomez'
  const spin=skating?p.x*p.dir/6:0
  const step=run?Math.sin(t*(skating?7:18))*Math.sign(p.vx*p.dir)*(skating?.43:1):0
  const lift=run?Math.cos(t*(skating?7:18))*(skating?.15:1):0
  const bob=run ? Math.abs(step)*-7 : Math.sin(cycle)*2
  const stance=(f.style%3)-1
  const x=2+stance*2+strike*21-wind*13-recoil*23+(run?11:0)-dodge*40+extension*16
  const y=-111*f.height+bob+(guard?12:0)+slam*28+wind*6+recoil*6+stance*2
  const fall=ko ? 1-(1-u)**2 : 0
  c.save()
  c.translate(p.x,p.y)
  c.scale(p.dir,1)
  if(kick) c.translate(0,-27*kick)
  if(kind && f.id==='alex-scarlato') {
    const sitUp=clamp((.68-u)*5)
    c.translate(58*sitUp,-29*sitUp)
    c.rotate(-1.46*sitUp)
  }
  if (ko) {
    c.translate(70*fall,-34*fall)
    c.rotate(-Math.PI*.5*fall)
  }
  if (kind) glow(c,0,-95,110,128,f.color+'78')
  const hipY=y+27, hipX=x*.55
  const back=[(run&&!skating?-2:-34-stance*5)+step*42,-10-(jump?30:Math.max(0,lift)*27)-strike*6]
  const front=[(run&&!skating?2:32+stance*3)-step*42+kick*75+chamber*9+extension*78,
    -10-(jump?13:Math.max(0,-lift)*27)-kick*82-chamber*39-extension*(pocket?12:42)]
  leg(c,f,[hipX-13,hipY],[hipX-18+step*26,hipY+33],back,false,jump ? .6 : Math.max(0,lift)*.55+strike*.28,spin)
  leg(c,f,[hipX+12,hipY],[hipX+37-step*20+kick*20+chamber*23,hipY+(jump?4:27)-kick*36-chamber*38],front,true,
    (jump ? -.27 : Math.max(0,-lift)*.48-.89*kick)-extension*(pocket?.21:.88),spin)
  if(extension>.55&&!pocket) art(c,'M65 -37 Q105 -43 132 -78 Q114 -42 65 -37 Z M91 -27 Q112 -33 122 -45 Q116 -33 91 -27 Z',cream)
  const kiss=kind && f.id==='michael-ridley'
  const shot=kind && f.id==='naim-ali'
  const hand=kiss ? [x+32+strike*54,y-38+strike*10] :
    [mix(x+58-wind*18+step*9,kind?86:119,strike),mix(y-27-wind*23+stance*4+step*9,-112+slam*76,strike)]
  if(dunk && u<.25){
    const drop=clamp((u-.15)/.10)
    hand[0]=mix(51,76,drop)
    hand[1]=mix(-145-38*wind,-47,drop)
    c.save()
    c.translate(hand[0],hand[1]+(drop*2-1)*17)
    drawBall(c,u,t)
    c.restore()
  }
  const elbow=[mix(x+39,kind?59:78,strike),mix(y+13,-110+slam*59,strike)]
  if(shot){
    const pose=clamp(u*5)*clamp((1-u)*4)
    hand[0]=mix(30,67,pose)
    hand[1]=mix(-72,-88,pose)
    elbow[0]=mix(24,45,pose)
    elbow[1]=mix(-70,-87,pose)
    nineMil(c,hand,u)
  }
  const palm=!!kind && !shot && !['dash','slam'].includes(kind) && strike>.4
  arm(c,f,[x+17*f.build,y-10],guard?[x+38,y+6]:elbow,
    guard?[x+46,y-40] : hit?[x+69,y-1] : hand,false,palm,a==='attack'||kind==='dash'?strike:0)
  c.save()
  c.translate(x,y)
  const lean=.06+strike*.18-recoil*.31+(run ? .16 : 0)+elbowDrop*.67-kick*.6-dodge*.85-chamber*.16-extension*.26
  c.rotate(lean)
  if(f.detail==='varsity'){
    c.save()
    c.translate(-10,-49)
    c.rotate(.07+.05*Math.sin(cycle)+strike*.22+(run ? .35 : 0)-recoil*.25)
    art(c,'M-7 1 Q-17 9 -16 36 Q-16 56 -26 70 Q-11 65 -9 55 L-12 69 Q4 60 7 34 L8 7Z','#321b19',ink,2)
    art(c,'M-10 15 Q-17 49 -17 57 Q-8 43 -10 15 M-4 20 Q-6 56 -10 60 Q0 51 -4 20','#784127')
    c.restore()
  }
  torso(c,f)
  if(kind && f.id==='lemaire-lee') lettering(c,'COP',9,3,18,cream,28)
  c.translate(6,-24)
  c.rotate(-lean*.52-recoil*.37-wind*.14+bob*.01)
  head(c,f,f.detail==='varsity' ? 74 : 64+Math.min(8,(f.build-.85)*15))
  if(kind && f.id==='chris-faga') helmet(c)
  if(stunned) dazed(c,p.stunnedBy,t)
  c.restore()
  const nearHand=guard?[x+12,y-27] : hit||ko ? [x-55,y+34] : [x+4-strike*29-step*17,y-17+bob-stance*4-step*6]
  const nearElbow=guard?[x-7,y+14]:hit||ko?[x-25,y+12]:[x-28*f.build-strike*8+elbowDrop*74,y+21+elbowDrop*25]
  arm(c,f,[x-20*f.build,y-13],nearElbow,elbowDrop?[x+8,y+18]:nearHand,true,false)
  if (f.id==='big-jay-oakerson') {
    if (a==='attack' || kind==='dash') {
      const sweep=Math.sin((u-.28)*6)
      const reach=kind ? 58 : 31
      wallet(c,hand[0],hand[1],hand[0]+reach*Math.cos(sweep),hand[1]+reach*sweep,9,sweep)
    } else wallet(c,x+18,y+25,x-25,y+23,23,.25)
  }
  if (guard) art(c,'M44 -159 Q80 -114 46 -65 Q93 -115 44 -159 Z',f.accent,'#fff8',1)
  if (a==='attack' && strike>.55) art(c,'M58 -123 Q80 -135 117 -127 Q85 -130 58 -123 Z M62 -90 L113 -86 L94 -90 Z',cream)
  c.restore()
}

function burst(c,r,color,phase) {
  c.save()
  c.rotate(phase)
  for (let i=0; i<11; i++) {
    c.rotate(TAU/11)
    points(c,[0,-7,r*(i%3===0 ? 1:.66),0,0,7],color)
    points(c,[0,-4,r*.59,0,0,4],cream)
  }
  oval(c,0,0,r*.19,r*.19,'#fff')
  c.restore()
}

function puff(c,x,y,r,shade,light) {
  oval(c,x,y,r,r,shade,ink,2)
  oval(c,x-r*.18,y-r*.31,r*.63,r*.52,light)
}

// Letters stay readable when the server flips a player to face left.
function lettering(c,text,x,y,size,fill,max) {
  c.save()
  c.translate(x,y)
  if (c.getTransform().a<0) c.scale(-1,1)
  label(c,text,0,0,size,fill,max)
  c.restore()
}

function note(c,x,y,scale) {
  c.save()
  c.translate(x,y)
  c.scale(scale,scale)
  art(c,'M0 0 L0 -21 L16 -26 L16 -5 L12 -5 L12 -19 L4 -16 L4 0 Z',gold,ink,2)
  oval(c,-2,1,6,4,gold,ink,2)
  oval(c,11,-4,6,4,gold,ink,2)
  c.restore()
}

function helmet(c) {
  art(c,'M-28 -21 Q-39 -63 1 -65 Q35 -64 30 -18 L21 -1 L-14 -5 Z','#8a93af',ink)
  art(c,'M-24 -42 L33 -42 L31 -26 L23 -6 L-18 -10 Z','#becde2',ink)
  box(c,-19,-38,47,8,ink)
  art(c,'M-1 -62 L1 -41 L-12 -44 Z M-14 -27 L-12 -13 L-6 -9 Z','#5e688c')
  for(let i=0;i<5;i++) box(c,-7+i*7,-26,3,11,ink)
}

function bubble(c,text,color){
  c.save()
  c.rotate(-.1)
  art(c,'M-25 10 L-42 8 L-32 -4 L-43 -24 L-15 -20 L-4 -35 L8 -22 L36 -28 L31 -13 L48 -5 L34 8 L42 23 L12 19 L2 29 L-8 18 L-34 22 Z',color,ink,3)
  lettering(c,text,0,-1,22,ink,60)
  c.restore()
}

function heart(c,x,y,size){
  c.save()
  c.translate(x,y)
  c.scale(size,size)
  art(c,'M0 10 C-22 -4 -8 -15 0 -6 C8 -15 22 -4 0 10Z','#ff4373',ink,2)
  oval(c,-5,-4,2,1.6,cream)
  c.restore()
}

function enchantedFrog(c,p,color,t){
  const hop=Math.abs(Math.sin(p.progress*TAU))
  c.save()
  c.translate(p.x,p.y-32-hop*28)
  c.scale(p.dir,1)
  for(const side of [-1,1]){
    oval(c,side*32,11,19,15,'#3baf5a',ink)
    oval(c,side*32,24+hop*4,20,6,'#92e652',ink)
  }
  oval(c,0,0,36,31,'#51c753',ink)
  oval(c,3,7,24,21,'#fbef99')
  oval(c,1,-19,45,26,'#8bea4f',ink)
  for(const side of [-1,1]){
    const x=side*23
    oval(c,x,-40,17,18,'#8bea4f',ink)
    oval(c,x,-40,12,13,cream)
    oval(c,x+4,-39,7,10,ink)
    oval(c,x+6,-44,3,3,'white')
    oval(c,x*1.4,-16,6,3,'#ff9480')
    oval(c,x*.8,25,10,5,'#a4f658',ink,2)
  }
  art(c,'M-18 -16 Q2 -5 22 -18 M-5 -27 L-4 -25 M7 -27 L6 -25',null,ink,2.5)
  art(c,'M-14 -53 L-20 -75 L-5 -65 L2 -80 L9 -65 L21 -73 L15 -53 Z',gold,ink)
  oval(c,1,-60,4,4,color,ink,1.5)
  for(let i=0;i<3;i++)heart(c,54*Math.sin(5*t+2*i),-90-15*Math.cos(5*t+2*i),.7)
  if(p.progress<.16 || p.progress>.84){
    const r=1-Math.min(p.progress,1-p.progress)/.16
    for(let i=0;i<6;i++)puff(c,Math.cos(i*TAU/6)*42,Math.sin(i*TAU/6)*35-15,r*30,'#e75198','#ffd2df')
  }
  c.restore()
}

function retriever(c,t,landing=0){
  const stride=t*23
  const leap=Math.sin(landing*Math.PI)
  const coat='#f6ac37', honey='#c77121', light='#ffe7a2'
  c.save()
  c.translate(landing*48,50)
  oval(c,-7,0,52-12*leap,7,'#110d2077')
  c.translate(-6,-49-7*Math.cos(stride*2)-44*leap)
  c.rotate(-.24*leap)
  // Each pair of paws gathers under the body, then extends in a gallop.
  function paws(far){
    for(const side of [-1,1]){
      const phase=stride+(far?1.05:0)
      c.save()
      c.translate(side*28,5)
      c.rotate(-side*(.81*Math.cos(phase)+.39+.52*leap))
      art(c,'M-10 -3 Q-14 10 -5 19 L-6 32 Q-6 41 11 38 Q15 32 5 29 L7 15 Q13 1 9 -4Z',far?honey:coat,ink,3)
      if(!far)art(c,'M-4 30 Q7 28 9 36 L-3 36Z',light)
      c.restore()
    }
  }
  paws(true)
  c.save()
  c.translate(-40,-9)
  c.rotate(.22+.36*Math.sin(stride))
  art(c,'M7 10 Q-11 -18 -30 -9 Q-52 -3 -60 -21 Q-59 -1 -46 6 L-52 8 Q-39 16 -21 8 L-23 13 Q-10 7 1 18Z',coat,ink)
  art(c,'M-56 -12 Q-44 5 -29 -3 Q-13 -11 -4 2 Q-15 -4 -29 4 Q-50 12 -56 -12Z',light)
  c.restore()
  art(c,'M-45 6 Q-52 -24 -21 -20 Q12 -15 30 -31 L47 -14 Q52 13 29 26 L30 20 Q12 27 -1 18 L-1 22 Q-16 11 -34 16Z',coat,ink)
  art(c,'M-40 -7 Q-34 -22 -8 -15 L17 -19 Q6 -9 -13 -11Z M-23 8 Q6 16 30 -13 L41 6 L32 18 L31 13 L21 21 L21 15 Q0 19 -23 8Z',light)
  paws(false)
  art(c,'M15 -24 L2 -29 L-12 -26 L4 -20 L-4 -16 L19 -16 L39 4 L48 -16Z','#e92941',ink,2)
  c.translate(37,-26+Math.sin(stride)*3)
  art(c,'M-19 2 Q-21 -23 3 -22 Q17 -23 23 -8 L37 -4 Q40 10 25 13 Q14 28 -5 17Z',coat,ink)
  art(c,'M-10 -18 Q7 -27 18 -10 Q7 -15 -10 -12Z M1 5 L19 -5 L36 0 Q31 16 6 17Z',light)
  oval(c,35,-3,7,5,ink)
  oval(c,31,-5,2,1,cream)
  oval(c,11,-7,4,5,ink)
  oval(c,12,-9,1.6,1.6,'white')
  art(c,'M6 5 Q16 14 29 7 Q17 28 6 5Z',ink,ink,2)
  art(c,'M12 13 Q20 14 21 21 Q15 29 12 13Z','#ff7694',ink,1.6)
  c.rotate(.32*Math.sin(stride-.5))
  art(c,'M-9 -14 Q-24 -18 -41 2 L-35 1 Q-35 12 -23 16 Q-9 21 -6 -6Z',honey,ink)
  art(c,'M-32 0 Q-25 -10 -13 -11 L-24 6 L-23 0Z',coat)
  c.restore()
  if(landing)heart(c,25+landing*46,-94-landing*48,1.3)
}

function projectile(c,id,color,t,stun,u) {
  if(id==='naim-ali'){
    if(u<.04)return
    glow(c,0,0,27,10,'#ffbd38ed')
    art(c,'M-46 0 L1 -4 Q10 0 1 4Z','#ffe370',ink,1.5)
    oval(c,0,0,4,2,cream)
    return
  }
  if(id==='jace-avery') return drawPencil(c,u,t)
  if(id==='dan-soder') return retriever(c,t)
  if(id==='michael-ridley'){
    glow(c,0,0,66,45,'#ff478bce')
    for(let i=0;i<3;i++)heart(c,-35-i*20,12*Math.sin(t*14+i*3),.85-i*.2)
    c.rotate(.15*Math.sin(t*16))
    art(c,'M-30 0 Q-8 -23 0 -13 Q10 -23 30 0 Q1 35 -30 0Z','#ff3357',ink)
    art(c,'M-26 0 Q-7 -6 0 -2 Q7 -6 26 0 Q-1 7 -26 0Z','#830b39')
    art(c,'M-12 8 Q-4 14 5 10',null,cream,3)
    return
  }
  const wave=Math.sin(t*15)
  glow(c,0,0,76,56,color+'c4')
  if(id==='dave-smith') {
    const span=65+Math.min(175,u*900)
    points(c,[-span,-18,8,-18,31,0,5,21,-span,21],'#20212c',ink,4)
    box(c,-span,-15,span+7,3,cream)
    box(c,-span,15,span+7,3,cream)
    for(let x=4;x>-span+22;x-=37) box(c,x-20,-3,20,6,gold)
    for(let i=0;i<3;i++) puff(c,18+8*i,-13+wave*9+i*6,7-i,'#797782','#b3b2ae')
    return
  }
  if (id==='joe-derosa') {
    for(let i=5;i>=0;i--) {
      const r=6+(5-i)*3, x=-i*15
      puff(c,x,Math.sin(t*14+i*2)*11,r,'#649535','#c2ef56')
    }
    art(c,'M-44 -20 Q-57 -32 -44 -39 M-20 -25 Q-7 -34 -18 -47 M1 -26 Q16 -38 4 -42',null,'#b2f447',4)
    return
  }
  if(id==='steve-rannazzisi') {
    const dive=clamp(u/.26)
    c.translate(0,-38*(1-dive)+Math.sin(20*u)*6)
    c.rotate(.15+Math.sin(Math.PI*dive)*.4)
    c.setLineDash([8,6])
    art(c,'M-116 -38 Q-89 4 -26 0',null,cream,3)
    c.setLineDash([])
    art(c,'M-29 -5 L-37 -25 L-25 -25 L-15 -10 L6 -11 Q29 -11 35 3 Q31 13 -22 8 Z',cream,ink)
    art(c,'M-24 0 L28 1 L26 5 L-22 4 Z M-35 -23 L-25 -23 L-18 -13 L-30 -13 Z','#ee3641')
    art(c,'M2 1 L-21 24 L-7 22 L14 3 Z','#a1d4ed',ink,2)
    art(c,'M12 -8 L21 -7 L28 -2 L16 -2 Z',ink)
    for(let i=0;i<4;i++) oval(c,-15+i*7,-5,2,2,ink)
    if(u>.87) puff(c,12,0,(u-.87)*215,'#89879a','#ecebfa')
    return
  }
  art(c,'M-5 -16 L-80 -9 L-31 -6 L-110 8 L-35 8 L-61 15 L-4 15 Z',color)
  art(c,'M-23 -5 L-94 0 L-13 5 Z',cream)
  switch (id) {
    case 'ari-shaffir':
      c.rotate(t*6)
      art(c,'M-11 -3 L-14 18 Q0 29 13 19 L10 -5 Z',cream,ink)
      art(c,'M-30 0 Q-23 -34 2 -30 Q25 -29 30 0 Q2 7 -30 0 Z','#f14661',ink)
      for (const x of [-17,0,17]) oval(c,x,x?-9:-19,5,5,cream)
      break
    case 'mike-cannon':
      c.translate(0,-Math.max(0,1-u*6)*50)
      oval(c,-7,0,24,11,ink)
      art(c,'M-6 -1 L-50 -29 L-35 -28 L-41 -39 L-26 -31 L-27 -39 L6 -14 Z','#3b405c',ink)
      oval(c,11,-6,13,13,ink)
      oval(c,15,-9,3,3,'#ffe63f')
      art(c,'M20 -6 L37 -2 L20 1 Z','#947b4d',ink,2)
      break
    case 'lemaire-lee':
      art(c,'M-36 -24 L-15 -32 L0 -23 L18 -32 L37 -22 L29 0 L22 -6 L22 26 L-23 26 L-23 -4 L-32 0 Z','#304269',ink)
      lettering(c,'COP',0,1,24,cream,40)
      break
    case 'tony-hinchcliffe':
      if (u<.12) bubble(c,'meow',cream)
      else {
        for(const x of [-18,18]) oval(c,x,-18,10,10,'#804226',ink)
        oval(c,0,1,25,25,'#8a4e38',ink)
        art(c,'M-18 -12 L-4 -6 L-12 -3 Z M18 -12 L4 -6 L12 -3 Z',ink)
        oval(c,0,9,14,15,'#edc394')
        oval(c,0,11,10,11,ink)
        art(c,'M-8 5 L-5 13 L-2 5 M8 5 L5 13 L2 5',cream)
      }
      break
    case 'kim-congdon':
      c.rotate(.12*wave)
      box(c,-24,-31,48,64,cream)
      box(c,-20,-26,40,48,'#64b6c8')
      art(c,'M-18 -2 L-10 14 L10 14 L18 -2 L11 3 L-13 2 Z','#ffbc90',ink)
      art(c,'M-14 1 L-11 -10 L12 -22 L15 0 Z','#36ac52',ink)
      oval(c,12,-22,4,4,gold)
      oval(c,-5,7,2,2,ink)
      oval(c,5,7,2,2,ink)
      break
    case 'jim-norton':
      box(c,-24,-13,48,32,ink)
      oval(c,2,2,12,12,'#6572aa',cream,3)
      c.translate(-14,-17)
      burst(c,27+wave*8,gold,.3)
      break
    case 'josh-adam-meyers':
      oval(c,-9,4,22,22,'#fa423e',ink)
      oval(c,-1,0,10,10,ink)
      art(c,'M-8 -1 L30 -34 L38 -26 L-1 7 Z','#c28749',ink)
      note(c,-29,-11+wave*9,.85)
      note(c,22,18+wave*10,1.1)
      break
    case 'anthony-cumia':
      art(c,'M-60 -20 L-34 -12 L-52 5 L-18 -4 L-33 16 L44 -3 L15 -12 L39 -25 L8 -16 Z',gold,ink)
      note(c,19,-17+wave*5,.8)
      break
    case 'tom-segura':
      c.rotate(wave*.15)
      for(const x of [-31,31]) {
        oval(c,x,9,20,20,'#ffffff55',ink,6)
        oval(c,x,9,15,15,null,cream,2)
      }
      art(c,'M-31 9 L-11 -14 L1 8 L-31 9 M-11 -14 L20 -19 L1 8 M31 9 L16 -31 L24 -32',null,'#4effe8',5)
      art(c,'M-25 -18 L-7 -18 M9 -31 H26',null,ink,5)
      break
    case 'christina-pazsitzky':
      art(c,'M-87 9 L-85 -8 L-58 -6 L-50 -23 L-45 -21 L-45 22 L-55 23 L-58 10 Z','#98a4c2',ink)
      for(let i=-3;i<=3;i++) points(c,[-44,i*5,-4,i*8+wave*4,22,i*10],null,i%2?'#49ccff':'#eafaff',4)
      break
    case 'tim-dillon':
      for (let i=2; i>=0; i--) {
        c.save()
        c.translate(-i*21,i===1?-22:wave*11)
        c.rotate(wave*.5+i*.4)
        box(c,-23,-13,46,26,'#0f382a')
        box(c,-20,-10,40,20,'#93fd92')
        oval(c,0,0,8,9,'#226447')
        lettering(c,'$',0,0,14,cream,12)
        c.restore()
      }
      break
    case 'colum-tyrrell':
    case 'luis-j-gomez': {
      const scales=id==='colum-tyrrell' ? '#4eff92' : '#ffd660'
      const tail=[-82,0,-63,wave*14,-43,0,-23,-wave*13,-9,0]
      points(c,tail,null,ink,17)
      points(c,tail,null,scales,11)
      art(c,'M-14 7 L-15 -9 L-5 -20 L13 -14 L29 -5 L23 1 L10 0 L22 7 L17 14 L-1 14 Z',scales,ink)
      art(c,'M-4 -14 L10 -9 L2 -6 Z',ink)
      art(c,'M15 0 L21 0 L16 6 Z',cream)
      art(c,'M20 5 L38 8 L45 5 L40 10 L43 14 Z','#ff3866')
      if(id==='colum-tyrrell') note(c,-42,-20+wave*6,1)
      else for(let i=0;i<3;i++) oval(c,-80-7*i,i*2,5,6,gold,ink,2)
      break
    }
    case 'dru-montana':
      c.translate(0,wave*9)
      art(c,'M-14 -6 L-39 -19 L-31 2 L-45 11 L-14 7 M3 5 L-7 21 L-23 22 L0 10 Z','#85f445',ink)
      oval(c,0,0,24,16,'#74e441',ink)
      for (const x of [-7,11]) {
        oval(c,x,-13,9,10,cream,ink)
        oval(c,x+3,-13,4,5,ink)
      }
      art(c,'M-10 4 Q-6 11 18 3',null,ink)
      art(c,'M8 6 Q25 13 38 2',null,'#ff527d',4)
      break
    case 'shane-gillis':
      for(let i=0;i<7;i++){
        const age=((reducedMotion.matches?0:t)*2.5+i/7)%1
        oval(c,-8-77*age,-17-Math.sin(age*3.8)*12+i*2,5-age*3,5-age*3,i%3?cream:gold,ink,1.2)
      }
      pint(c,reducedMotion.matches?0:t)
      break
    case 'mike-rainey':
      c.rotate(wave*.4)
      box(c,-24,-16,48,32,ink)
      box(c,-20,-12,40,18,'#ff64ac')
      for (const x of [-10,10]) oval(c,x,-2,5,5,cream,ink)
      box(c,-11,9,22,4,cream)
      break
    case 'crack-amico':
      art(c,'M-44 12 L-12 -10 L-5 3 L-38 20 Z','#8485ab',ink)
      oval(c,1,-6,16,16,cream,ink)
      art(c,'M-9 -17 L10 4 M-14 -11 L5 8 M-9 3 L10 -15',null,ink,2)
      for(let i=0;i<3;i++) {
        c.beginPath()
        c.arc(1,-6,23+i*10+wave*4,-.7,.7)
        paint(c,null,null,cream,4)
      }
      break
    default:
      if (stun) {
        c.rotate(t*6)
        art(c,'M0 -27 L8 -8 L29 -7 L11 5 L18 25 L0 12 L-18 25 L-10 5 L-29 -7 L-8 -8 Z',gold,ink)
      } else {
        oval(c,0,0,25,20,color,ink)
        oval(c,4,0,17,13,cream)
        oval(c,9,0,8,6,'white')
      }
  }
}

function counter(c,id,u){
  c.save()
  c.translate(72,-28-u*26)
  switch(id) {
    case 'tim-butterly':
      for (let i=0;i<3;i++) {
        c.save()
        c.translate(22*i,12-i*30-u*28)
        c.rotate(.3*i)
        art(c,'M0 14 Q-24 -1 -14 -9 Q-7 -16 0 -6 Q7 -16 14 -9 Q24 -1 0 14 Z','#ff598b',cream,2)
        c.restore()
      }
      break
    case 'joe-list':
      box(c,-37,-20,74,40,ink)
      art(c,'M-32 -9 L-7 0 L-13 14 L-35 5 Z M9 -3 L31 -12 L35 2 L13 11 Z',gold)
      art(c,'M-11 -4 L-1 -2 L-6 15 L-17 12 Z M4 -3 L15 -7 L20 11 L10 13 Z',cream,ink,2)
      break
    case 'alex-scarlato':
      art(c,'M-24 -19 L-10 -32 L10 -32 L24 -19 L14 32 L-14 32 Z','#673624',ink)
      art(c,'M0 -19 V19 M-12 -7 H12',null,gold,4)
      break
    case 'kerryn-feehan':
      oval(c,0,10,25,21,'#ecd1ac',ink)
      for(let i=-1;i<=1;i++) {
        oval(c,i*17,-12+Math.abs(i)*6,11,14,'#ecd1ac',ink,2)
        oval(c,i*17,-12+Math.abs(i)*6,6,8,'#a35352')
      }
      oval(c,0,15,14,10,'#a35352')
      break
    case 'mike-harrington':
      c.rotate(-.2)
      box(c,-52,-15,104,30,'#ee334c')
      lettering(c,'REJECTED',0,0,21,cream,97)
      break
  }
  c.restore()
}

function slam(c,id,r,u) {
  switch(id) {
    case 'zac-amico':
      for (const k of [-1,1]) {
        box(c,k*r-6,-78,12,78,ink)
        for (let i=0;i<3;i++) {
          const h=-72+i*21
          points(c,[k*r,h,k*r*.73,h+6,k*r*.46,h],null,[cream,'#f54b56','#57b8ff'][i],4)
          box(c,k*r-8,h-5,16,10,gold)
        }
      }
      break
    case 'bobby-kelly':
      // A butter splash follows the shockwave in both directions.
      for(const side of [-1,1]){
        c.save()
        c.scale(side,1)
        const a=reducedMotion.matches?.3:u
        for(let i=0;i<7;i++){
          const x=(45+22*i)*Math.sqrt(a)
          const y=-Math.sin(Math.PI*a)*(48+(i*67)%95)
          oval(c,x,y,4+i%4,9+i%3,'#ffea6d',ink,2)
          oval(c,x-1,y-3,2,3,cream)
        }
        c.restore()
      }
      c.translate(78,-30)
      if(!reducedMotion.matches)c.rotate(-.28*Math.sin(u*Math.PI))
      art(c,'M-60 -17 L-49 -30 H48 L60 -17 L55 19 H-54 Z','#ffdd4a',ink)
      art(c,'M-58 -17 L-48 -28 H47 L58 -17Z','#fff4a3')
      art(c,'M-46 -17 H44 L41 19 H-42 Z',cream,ink,2)
      lettering(c,'BUTTER',0,2,23,ink,77)
      break
    case 'shawn-gardini':
      for(let j=-8;j<=8;j++){
        const x=r*j/8
        points(c,[x-10,5,x-20,-32,x,-13,x+11,-44,x+7,4],'#71b95f',ink,2)
      }
      break
    case 'chris-faga':
      for (const side of [-1,1]) {
        c.save()
        c.translate(r*.74*side,-u*83)
        c.rotate(u*side*2)
        art(c,'M-24 -24 L0 -30 L24 -24 Q24 14 0 28 Q-24 14 -24 -24 Z','#96a5c5',ink)
        art(c,'M0 -26 L20 -22 Q20 9 0 23 Z','#536078')
        c.restore()
      }
      break
  }
}

function wallet(c,x0,y0,x1,y1,slack,angle) {
  const count=Math.max(5,Math.ceil((Math.hypot(x1-x0,y1-y0)+slack)/6))
  for(let i=0;i<=count;i++) {
    const u=i/count
    const x=mix(x0,x1,u),y=mix(y0,y1,u)+slack*Math.sin(u*Math.PI)
    c.save()
    c.translate(x,y)
    c.rotate(Math.atan2(y1-y0+slack*Math.PI*Math.cos(u*Math.PI),x1-x0))
    oval(c,0,0,5,i%2?1.4:3,null,ink,4.5)
    oval(c,0,0,5,i%2?1.4:3,null,i%2?'#99a9bc':cream,2)
    c.restore()
  }
  c.save()
  c.translate(x1,y1)
  c.rotate(angle)
  art(c,'M-4 -11 L24 -11 L24 13 L-4 13 Z','#6f3e2e',ink)
  art(c,'M-1 -8 L20 -8 L20 9 L-1 9 Z',null,'#d99e68',1.4)
  box(c,12,-3,12,8,ink)
  oval(c,15,1,2,2,gold)
  c.restore()
}

function dash(c,id,u) {
  c.translate(71,-15)
  switch (id) {
    case 'mark-normand':
      box(c,-49,-25,98,48,'#ff433e')
      box(c,-46,-11,92,31,cream)
      lettering(c,'HELLO',0,-18,12,cream,78)
      lettering(c,'???',0,4,25,ink,59)
      break
    case 'annie-lederman':
      c.translate(43,-7)
      burst(c,50,gold,u)
      break
    case 'bert-kreischer':
      c.rotate(-.26)
      art(c,'M-41 -21 H41 V-8 Q26 0 41 8 V21 H-41 V8 Q-28 0 -41 -8 Z',gold,ink)
      lettering(c,'EXPRESS',0,0,17,ink,62)
  }
}

// Body-space trails stay behind the lead hand or foot. They are intentionally
// separate from the exported poses, the fighter's collision box and specials.
function motionTrail(c,p,f) {
  const kick=p.action==='kick'
  if(!p.dash && !kick && p.action!=='attack') return
  c.save()
  c.translate(p.x,p.y)
  c.scale(p.dash||p.dir,1)
  if(p.dash) {
    const short=reducedMotion.matches
    c.scale(short?.55:1,1)
    for(let i=0;i<9;i++) {
      const y=-159+i*18, reach=94+(i*67)%97
      const length=short?reach:reach+Math.sin(p.progress*37+i)*17
      points(c,[-14,y-8,-length,y+6,-23,y+4],f.color+'a1')
      if(i%2) points(c,[-28,y-2,-length-6,y+6,-38,y+2],cream)
    }
    art(c,'M14 -7 Q-59 1 -169 -9 Q-140 0 -82 3 L-128 5 L-2 4 Z',f.color)
    art(c,'M-29 -5 Q-86 -6 -113 -27 L-92 -10 L-146 -14 Q-112 -5 -29 -5',cream)
  } else {
    const age=kick?p.progress*34-12:p.progress*22-7
    const power=clamp((age+4)/4)*clamp((7-age)/6)
    if(power>0) {
      c.globalAlpha=power*(reducedMotion.matches?.4:.88)
      c.scale(.48+power*.52,1)
      if(kick) {
        art(c,'M15 -18 Q116 -24 139 -102 Q144 -23 15 -18 Z',f.color)
        art(c,'M72 -27 Q134 -52 146 -94 Q144 -46 72 -27 Z M87 -20 Q126 -28 143 -67 Q132 -26 87 -20 Z',cream)
      } else {
        art(c,'M24 -151 L121 -126 L116 -102 L30 -82 L63 -108 L-2 -133 L51 -126 Z',f.color+'b3')
        art(c,'M27 -147 L101 -136 L115 -127 Z M59 -101 L116 -103 L50 -92 Z',cream)
      }
    }
  }
  c.restore()
}

function specialImpact(c,strike,u){
  const r=34+Math.sqrt(u)*93
  switch(strike){
    case 'roundhouse':
      for(let i=-2;i<=2;i++){
        const x=i*11,y=-r*(1.1-.14*Math.abs(i))
        points(c,[x-7,8,x*1.8+12,y,x+7,5],i%2?'#ff7b21':gold,ink,1.4)
      }
      oval(c,0,17,r*.8,r*.12,null,cream,4*(1-u))
      break
    case 'dash':
      for(let i=-2;i<=2;i++){
        const y=i*18
        points(c,[-r*1.45,y-4,38,y+5,21,y-3],i%2?gold:cream)
      }
      break
    case 'slam':
      for(let i=-2;i<=2;i++){
        const x=i*29
        points(c,[x-11,42,x*1.6,-r,x+7,29],i%2?'#ff945d':cream)
      }
      break
    case 'drain':
      for(let i=0;i<6;i++){
        const x=Math.cos(i*TAU/6)*r,y=Math.sin(i*TAU/6)*r
        box(c,x-8,y-3,16,6,'#79ffba')
        box(c,x-3,y-8,6,16,'#79ffba')
      }
      break
    case 'counter':
      points(c,[-r,-22,0,-5,r,-22,0,7],cream)
      points(c,[-r,22,0,-7,r,22,0,5],'#6cf6ff')
      break
    case 'stun':
      for(let i=0;i<6;i++){
        const a=i*TAU/6+u,x=r*Math.cos(a),y=r*Math.sin(a)
        points(c,[x,y-18,x+4,y-3,x+12,y,x+4,y+3,x,y+18,x-4,y+3,x-12,y,x-4,y-3],cream,ink,1)
      }
      break
    case 'blast':
      oval(c,12,0,r*.61,r,null,cream,5*(1-u))
      oval(c,33,0,r*.49,r*.84,null,gold,4*(1-u))
  }
}

function contact(c,e) {
  const kick=e.strike==='kick'
  const u=reducedMotion.matches?.24:e.progress
  const spread=Math.sqrt(u)
  c.save()
  c.translate(-22,kick?9:-10)
  c.rotate(kick?-.46:-.12)
  const size=e.strike==='roundhouse'?.68:kick?.95:e.strike==='punch'?.75:.88
  c.scale(size,size)
  glow(c,0,0,103,85,'#ff6833cc')
  specialImpact(c,e.strike,u)
  // Slow the core at contact, then throw angled sparks in the knockback direction.
  for(let i=0;i<12;i++) {
    const a=i*2.4
    const d=22+spread*(46+(i*73)%57)
    const x=d*(Math.cos(a)+.42),y=d*Math.sin(a)+u*u*33
    const h=(1-u)*6
    points(c,[x,y,x*.65-h,y*.65,x*.61,y*.65+h],i%3?gold:cream)
  }
  const r=1.18-clamp((u-.18)*1.4)
  c.scale(r,r)
  art(c,'M-46 -6 L-15 -17 L-28 -48 L-3 -24 L13 -65 L15 -23 L67 -42 L31 -9 L87 4 L20 11 L49 54 L10 27 L-12 59 L-15 18 L-49 35 L-30 8 Z','#f34318',ink,3)
  art(c,'M-32 -6 L-10 -10 L-16 -30 L0 -16 L9 -44 L12 -15 L46 -31 L19 -6 L60 3 L12 8 L32 34 L4 17 L-9 39 L-9 10 L-33 25 L-20 4 Z',gold)
  art(c,'M-22 -3 L-3 -9 L7 -27 L7 -7 L29 -18 L12 -2 L36 1 L7 6 L16 20 L-1 9 L-5 20 L-6 5 L-23 12 L-12 0 Z','#fffef2')
  c.restore()
}

function perfectBlock(c,progress) {
  const u=reducedMotion.matches?.23:progress
  c.translate(49,-4)
  glow(c,0,0,99,142,'#2affeece')
  for(const dir of [-1,1]) {
    c.save()
    c.scale(1,dir)
    const x=u*36
    points(c,[-27,-80,x+21,-47,x+32,0,x+18,0,x+10,-41],'#2cddffb8','#edfffd',2)
    points(c,[x+14,-29,x+47,-73,x+23,-20],'#b4ffff')
    points(c,[x+28,-12,x+82,-22,x+30,-4],cream)
    c.restore()
  }
  oval(c,13,0,19+u*32,64+u*51,null,'#66fff2',5*(1-u))
}

function effect(c,e,f,t) {
  const u=e.progress, color=f.color
  c.save()
  c.translate(e.x,e.y)
  c.scale(e.hitDir||e.dir,1)
  if (e.kind!=='stun' && e.kind!=='blast') c.globalAlpha*=clamp((1-u)*2)
  // Only replace the cast itself. Hits, parries and knockouts keep their own cues.
  if(e.kind===f.kind && (guestA(c,f.id,u,t) || guestB(c,f.id,u,t) || guestC(c,f.id,u,t))){
    c.restore()
    return
  }
  switch (e.kind) {
    case 'airJump': {
      const r=22+Math.sqrt(u)*51
      oval(c,0,8*u,r,r*.18,color+'44',cream,3*(1-u))
      oval(c,0,17*u,r*.72,r*.12,null,color,4*(1-u))
      for(let i=-3;i<=3;i++){
        const x=i*r*.29,y=u*(42-2*i*i)
        points(c,[x-4,y,x+4,y,x*1.48,y+28*(1-u)],i%2?color:cream)
      }
      break
    }
    case 'tackle':
      retriever(c,t,u)
      break
    case 'hit': case 'ko':
      if(e.kind==='hit') contact(c,e)
      else burst(c,160*(.55+u),color,u*.4)
      if (f.id==='steve-rannazzisi') {
        for(let i=0;i<5;i++) puff(c,(i-2)*u*27,-u*(40+i%2*40),11+u*9,'#89879a','#ecebfa')
      }
      break
    case 'blast': case 'stun':
      projectile(c,f.id,color,t,e.kind==='stun',u)
      break
    case 'perfect':
      perfectBlock(c,u)
      break
    case 'counter': case 'block': {
      if(e.kind==='counter' && f.id==='ben-avery'){
        drawCodeCounter(c,u,t)
        break
      }
      const r=e.kind==='counter' ? 93 : 55
      if (e.kind==='counter') counter(c,f.id,u)
      oval(c,17,0,r*.73,r,color+'26',color,5)
      c.rotate(t*4)
      for (let i=0;i<3;i++) {
        c.rotate(TAU/3)
        c.beginPath()
        c.arc(0,0,r*.9,0,.95)
        paint(c,null,null,cream,4)
      }
      break
    }
    case 'slam': {
      if(f.id===POCKET.id){
        const arc=reducedMotion.matches?.23:u
        if(e.showcase){
          c.save()
          c.translate(-37,0)
          c.scale(.64,.64)
          c.translate(0,-FLOOR)
          fighter(c,{x:0,y:FLOOR,dir:1,vx:0,action:'special',progress:.19+arc*.28},f,t)
          c.restore()
        }
        c.translate(31,-3)
        c.scale(.81+arc*.07,1-arc*.52)
        art(c,'M0 -24 Q47 4 95 -34 Q72 11 8 -8Z','#ff8018',ink,2)
        art(c,'M5 -18 Q50 0 89 -27 Q61 2 21 -9Z',cream)
        art(c,'M-9 -8 Q42 15 74 -3 Q36 20 -9 -8Z',gold)
        for(let i=0;i<6;i++){
          const x=54+(i%3)*15,y=-9-3*i-arc*(27+i*4)
          points(c,[x,y,x+4,y+8,x-3,y+5],i%2?cream:gold)
        }
        break
      }
      const r=205*Math.sqrt(u)
      if(f.id==='devan-costa'){
        drawDunk(c,u,t,r)
        break
      }
      oval(c,0,0,r,r*.21,color+'6a',cream,5)
      for (let i=-4;i<=4;i++) {
        const x=i*r/4
        points(c,[x-23,0,x*1.25,-(i%2?112:62)*(1-u),x+14,-3],color,cream,2)
      }
      slam(c,f.id,r,u)
      break
    }
    case 'drain':
      for (let i=0;i<9;i++) {
        const v=i*TAU/9+u*4, d=(1-u)*55
        const x=Math.sin(v)*d-u*115,y=Math.cos(v)*d
        box(c,x-9,y-3,18,6,'#83ff95')
        box(c,x-3,y-9,6,18,'#83ff95')
      }
      c.translate(-115*u,-23)
      if(f.id==='brendan-sagalow') {
        box(c,-31,-31,62,62,cream)
        lettering(c,'INVOICE',0,-17,13,ink,54)
        lettering(c,'$$$',0,7,25,'#bb1942',54)
      } else {
        art(c,'M0 -10 Q-13 -27 -42 -22 Q-33 -16 -35 1 Q-17 -8 -17 10 Q-9 5 0 21 Q9 5 17 10 Q17 -8 35 1 Q33 -16 42 -22 Q13 -27 0 -10 Z',ink,'#d73562',2)
        oval(c,-4,0,2,3,'#fd444b')
        oval(c,4,0,2,3,'#fd444b')
      }
      break
    case 'dash':
      if(e.showcase&&f.id==='big-jay-oakerson'){
        wallet(c,-51,-16,-7,0,11,.3*Math.sin(t*8))
        break
      }
      for(let i=0;i<7;i++) {
        const y=i*18-56
        points(c,[-32,y-4,-210+Math.sin(i+t*32)*54,y+2,-38,y+4],i%2 ? color : cream)
      }
      dash(c,f.id,u)
  }
  c.restore()
}

// Match the simulation's windup and release without pausing the match clock.
// The blades converge, then the shock ring breaks out on the contact frame.
function powerUp(c,x,y,color,u,simultaneous=1,size=1) {
  const charge=clamp(u*4), release=clamp((u-.25)*2.1)
  const strength=(1-release)*(.6+charge*.4)
  c.save()
  c.translate(x,y-95*size)
  c.scale(size,size)
  if(simultaneous>1) c.scale(.84,.84)
  c.globalAlpha=strength
  glow(c,0,0,275,244,color)
  if(!reducedMotion.matches) {
    c.rotate(.16*charge-.1*release)
    const r=152-100*charge+190*Math.sqrt(release)
    for(let i=0;i<22;i++) {
      c.rotate(TAU/22)
      const length=(64+(i*37)%122)/Math.sqrt(simultaneous)
      const reach=r+length*(.56+release)
      const inside=r*(i%2?.55:.71)
      points(c,[inside,-3,r,-10,reach,0,r,8],color)
      points(c,[inside,0,r,-4,reach-17,0,r,3],cream)
    }
    if(release>0) {
      oval(c,0,0,r,r,null,cream,6*(1-release))
      oval(c,0,0,r+11,r+11,null,color,3)
    }
  }
  c.restore()
}

function speedLines(c,x,y,color,power) {
  c.save()
  c.globalAlpha=power
  box(c,0,0,1280,720,'#07051b80')
  if(!reducedMotion.matches) {
    for(let i=0;i<78;i++) {
      const horizontal=i%2
      const side=i%4<2
      const sx=horizontal ? (side?0:1280) : (i*179)%1280
      const sy=horizontal ? (i*103)%720 : (side?0:720)
      const length=(.06+(i*17%27)*.01)*power
      const w=i%5===0?8:3
      points(c,[sx-w,sy+w,mix(sx,x,length),mix(sy,y,length),sx+w,sy-w],i%3?color+'ad':cream+'a6')
    }
  }
  c.restore()
}

// Shared lettering for the opening bell and finish. Keep the type on a
// separate transform so the painted underline can sweep past it.
function stamp(c,text,y,size,age) {
  const still=reducedMotion.matches
  const impact=still?0:(1-clamp(age/.15))**3
  const sweep=still?1:1-(1-clamp(age/.16))**3
  c.save()
  c.translate(640,y)
  c.transform(1,-.065,-.17,1,0,0)
  c.scale(size/100,size/100)
  c.font='100px Anton, Impact, "Arial Black", sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  const w=c.measureText(text).width*.5
  c.save()
  c.scale(sweep,1)
  points(c,[-w-103,-30,w+58,-44,w+24,-34,w+89,-30,w+35,-15,w+60,-10,
    w+20,7,w+124,10,w+24,26,w+46,40,-w-71,48,-w-31,33,-w-92,31,-w-38,12,
    -w-69,8,-w-23,-8,-w-42,-24],ink)
  points(c,[-w-107,32,w+80,19,w-55,41,-w-23,49], '#ef2943')
  points(c,[-w-64,46,w+107,28,-w+15,49],gold)
  points(c,[-w-85,-38,w+49,-52,w+14,-42,-w+6,-34],cream)
  c.restore()
  c.scale(1+.42*impact,1+.42*impact)
  c.lineWidth=14
  c.strokeStyle='#0b0814'
  c.strokeText(text,0,9)
  c.strokeText(text,0,0)
  c.lineWidth=4
  c.strokeStyle='#ce202f'
  c.strokeText(text,0,7)
  c.fillStyle='#ce202f'
  c.fillText(text,0,7)
  c.strokeStyle='#251528'
  c.strokeText(text,0,2)
  c.lineWidth=1.6
  c.strokeStyle=cream
  c.strokeText(text,0,0)
  c.fillStyle=stops(c.createLinearGradient(0,-40,0,43),['#ffffec','#ffde58','#f98218'])
  c.fillText(text,0,0)
  c.restore()
}

function versus(c,state,players,age) {
  const still=reducedMotion.matches
  const teams=state.mode==='teams'
  const order=teams ? [...players].sort((a,b)=>a.p.team-b.p.team) : players
  const lane=1280/order.length
  const slide=still?0:(1-clamp(age/.23))**3-clamp((age-1.5)/.3)**3
  const drift=still?0:clamp(age/1.8)
  c.save()
  c.translate(0,155)
  box(c,0,-8,1280,313,ink)
  box(c,0,-4,1280,3,gold)
  box(c,0,299,1280,3,gold)
  order.forEach(({p,f},i)=>{
    const dir=i<order.length/2?1:-1
    const left=i===0?-48:0, right=i===order.length-1?lane+48:lane
    c.save()
    c.translate(lane*i,0)
    points(c,[left+36,0,right+36,0,right-36,297,left-36,297],f.color)
    c.clip()
    box(c,-40,0,lane+80,297,stops(c.createLinearGradient(0,0,0,297),['#07031486','#251c3500','#070314bb']))
    for(let j=0;j<21;j++) {
      const y=(j*71)%312
      const dx=dir*(lane*.6+(j*83)%193-drift*44)
      points(c,[lane*.5-dx,y,lane*.5-dx*.24,y-36,lane*.5-dx,y+12],j%3?'#17082261':'#fff5d557')
    }
    // Anchor just under the chin so every body type fills the close-up.
    c.save()
    c.translate(lane/2-dir*(slide*lane+21)+dir*drift*10,207)
    const scale=2.96+drift*.16
    c.scale(scale,scale)
    fighter(c,{...p,x:0,y:111*f.height+24,dir,action:'idle',progress:0},f,drift*.32)
    c.restore()
    box(c,-40,193,lane+80,108,stops(c.createLinearGradient(0,193,0,285),['#09061700','#090617db','#090617']))
    const tag='P'+(f.seat+1)+(teams?'  /  TEAM '+(p.team+1):'')
    const x=lane/2-19, w=teams?104:42
    c.save()
    c.translate(x,230)
    c.transform(1,0,-.17,1,0,0)
    box(c,-w/2,-12,w,24,f.color)
    label(c,tag,0,1,17,ink,w-7)
    label(c,f.name.toUpperCase(),0,39,order.length===2?43:37,cream,lane-65)
    c.restore()
    c.restore()
  })
  for(let i=1;i<order.length;i++) {
    c.save()
    c.translate(lane*i,147)
    points(c,[28,-149,43,-149,-27,150,-44,150],ink)
    if(!teams || order[i-1].p.team!==order[i].p.team) {
      art(c,'M-4 -50 L11 -31 L44 -41 L32 -11 L59 4 L28 17 L35 43 L8 30 L-13 50 L-19 26 L-58 31 L-38 5 L-55 -16 L-21 -17 L-20 -42Z','#dc233b',ink,6)
      c.transform(1,-.08,-.17,1,0,0)
      label(c,'VS',0,5,49,ink,69)
      label(c,'VS',0,0,49,cream,69)
    }
    c.restore()
  }
  c.restore()
  if(age>=.12) {
    const goal = Math.ceil(state.bestOf/2)
    const point = players.some(({p}) => p.wins === goal-1)
    stamp(c,state.bestOf===1?'READY':'ROUND '+state.round,550,109,age-.12)
    if(goal>1) {
      points(c,[492,622,798,622,788,663,482,663],ink,gold,2)
      label(c,point?'MATCH POINT':'FIRST TO '+goal+' WINS',640,643,25,gold,270)
    }
  }
}

function roundBanner(c,state,players) {
  const opening=state.phase==='fight' && state.intro>0
  const between=state.phase==='between'
  const hold=between?2:1.3
  const ending=(between || state.phase==='over') && state.finishAge>=0 && state.finishAge<hold
  if(!opening && !ending) return
  const ready=opening && state.intro>.4
  const age=ending ? state.finishAge : (ready?2.2:.4)-state.intro
  const fade=ending ? clamp((hold-age)/.2) : ready ? clamp((1.8-age)/.18) : clamp(state.intro/.14)
  const winner=players.find(({p})=>p.id===state.winningSide)
  const color=winner ? winner.f.color : gold
  c.save()
  if(ready) {
    c.globalAlpha=clamp(age/.12)*fade
    box(c,0,111,1280,609,'#0907179d')
    versus(c,state,players,age)
  } else {
    const initial=reducedMotion.matches?0:(1-clamp(age/.46))**2
    speedLines(c,640,340,color,fade*(.65+.35*initial))
    c.globalAlpha=fade
    glow(c,640,335,490,218,color+'91')
    const word=opening?'FIGHT!':state.draw?'DRAW':state.time===0?'TIME!':'K.O.'
    stamp(c,word,opening?349:310,word==='K.O.'?202:167,age)
    if(ending && (between || !state.draw)) {
      const name=winner?.p.bot ? winner.f.name : state.winner
      const title=state.draw ? 'NO POINT · NEXT ROUND' :
        name.toUpperCase()+(between?' WINS ROUND '+state.round:' WINS!')
      c.globalAlpha*=clamp((age-.1)/.11)
      c.translate(640,475+initial*23)
      c.transform(1,-.04,-.17,1,0,0)
      c.font='46px Anton, Impact, "Arial Black", sans-serif'
      const w=Math.min(410,c.measureText(title).width/2+45)
      points(c,[-w-17,-33,w+26,-35,w,38,-w-33,41],color,ink,5)
      points(c,[-w,-32,w+10,-32,w-9,32,-w-16,32],ink)
      label(c,title,0,1,46,cream,w*2-36)
    }
  }
  c.restore()
}

// Retain only presentation timestamps and the fading depleted-health strip.
// Score, damage and the chain window always come from the server.
function trackHighlights(c,state,t) {
  let history=highlights.get(c)
  if(!history || history.code!==state.code || history.time<state.time || t<history.t) {
    history={code:state.code,byId:new Map()}
    highlights.set(c,history)
  }
  history.time=state.time
  history.t=t
  const entries=history.byId
  if(state.phase!=='fight' || state.intro>0) {
    entries.clear()
    return entries
  }
  for(const p of state.players) {
    let hint=entries.get(p.id)
    if(!hint) {
      hint={hp:p.hp,trail:p.hp,combo:0,blocked:-Infinity,changed:t}
      entries.set(p.id,hint)
    }
    if(hint.hp!==p.hp) {
      hint.trail=Math.max(p.hp,hint.visible??hint.hp)
      hint.hp=p.hp
      hint.changed=t
    }
    hint.visible=mix(hint.trail,p.hp,clamp((t-hint.changed-.13)/.34))
    if(hint.combo!==p.combo || hint.damage!==p.comboDamage) {
      hint.combo=p.combo
      hint.damage=p.comboDamage
      hint.struck=t
    }
    const guard=state.effects.find(e=>e.kind==='perfect' && e.owner===p.id)
    if(guard && (!hint.guarding || guard.progress<hint.guardAge)) hint.blocked=t
    hint.guarding=!!guard
    hint.guardAge=guard?.progress
  }
  return entries
}

function highlight(c,hint,f,x,y,t) {
  const perfect=t-hint.blocked<.85
  if(!perfect && !(hint.combo>=2)) return
  const age=t-(perfect?hint.blocked:hint.struck)
  const scale=reducedMotion.matches?1:1+.18*(1-clamp(age/.13))**2
  const color=perfect?'#70fff9':hint.combo>=3?'#ff8532':gold
  c.save()
  c.translate(x,y)
  c.transform(scale,-.055,-.18,scale,0,0)
  if(perfect) c.globalAlpha=clamp((.85-age)/.17)
  art(c,'M-88 -20 L94 -25 L75 -12 L114 -16 L85 12 L98 13 L-79 25 L-116 12 L-91 7 L-108 -5 Z',ink,ink,4)
  art(c,'M-103 14 L94 12 L73 19 L91 19 L-78 25 Z',f.color)
  art(c,'M-107 -14 L79 -23 L43 -18 L-86 -8 Z',color)
  box(c,-94,-11,28,22,f.color)
  label(c,'P'+(f.seat+1),-80,1,16,ink,24)
  if(perfect) label(c,'PERFECT BLOCK',10,0,23,color,138)
  else {
    c.strokeStyle=ink
    c.lineWidth=8
    c.font='58px Anton, Impact, "Arial Black", sans-serif'
    c.textAlign='center'
    c.textBaseline='middle'
    c.strokeText(hint.combo,-42,1,36)
    label(c,hint.combo,-42,2,58,color,36)
    label(c,'HITS',-1,-1,26,cream,46)
    label(c,hint.damage+' DMG',56,-1,17,color,59)
  }
  c.restore()
}

function hud(c,state,players,t,titles) {
  const hints=trackHighlights(c,state,t)
  const teams=state.mode==='teams'
  const ordered=teams ? [...players].sort((a,b)=>a.p.team-b.p.team) : players
  const half=Math.ceil(players.length/2)
  box(c,0,0,1280,134,stops(c.createLinearGradient(0,0,0,134),['#090b18eb','#090b1855','#090b1800']))
  ordered.forEach(({p,f},i)=>{
    const right=i>=half
    const size=right ? players.length-half : half
    const w=558/size-10
    const x=(right?704:28)+(right?i-half:i)*(w+10)
    const hint=hints.get(p.id)
    if(hint && p.hp) highlight(c,hint,f,x+(right?w-134:134),titles?268:162,t)
    c.save()
    c.translate(x,21)
    if (!p.hp) c.globalAlpha=.58
    points(c,[8,0,w,0,w-8,68,0,68],ink,'#090919',3)
    points(c,[9,1,66,1,58,65,3,65],f.color)
    c.save()
    c.translate(34,61)
    if(right) c.scale(-1,1)
    head(c,f,62)
    c.restore()
    const prefix='P'+(f.seat+1)+(teams?' / T'+(p.team+1):'')
    label(c,f.name.toUpperCase(),71,14,22,cream,w-119,'left')
    label(c,p.hp ? String(p.hp) : 'KO',w-12,16,21,f.color,37,'right')
    const goal=state.bestOf>1 ? Math.ceil(state.bestOf/2) : 0
    label(c,prefix+'   '+(p.bot?'CPU · '+p.difficulty.toUpperCase():p.name.toUpperCase()),70,35,14,f.color,w-92-goal*16,'left')
    for(let j=0;j<goal;j++) {
      const dx=w-18-(goal-1-j)*16
      points(c,[dx,28,dx+6,35,dx,42,dx-6,35],j<p.wins?gold:'#322e41',j<p.wins?cream:'#827e93',1.5)
    }
    c.transform(1,0,-.13,1,68,46)
    box(c,0,0,w-80,17,'#373343')
    const health=(w-80)*p.hp/state.maxHp
    if(hint?.visible>p.hp && !reducedMotion.matches) {
      box(c,health,0,(w-80)*(hint.visible-p.hp)/state.maxHp,17,cream)
    }
    box(c,0,0,health,17,f.color)
    box(c,0,0,health,4,'#ffffff60')
    for(let j=1;j<10;j++) box(c,(w-80)*j/10,0,2,17,'#140d2954')
    c.translate(-59,-2)
    const meter=w-84
    box(c,0,26,meter+3,12,ink)
    box(c,2,28,meter*p.energy/100,8,p.energy>=40 ? gold : '#ccc9e0')
    for(let j=1;j<=2;j++) box(c,meter*j*.4,28,3,8,ink)
    box(c,meter,26,69,19,p.energy>=40?gold:ink)
    label(c,p.energy>=40?'SPECIAL':'SP '+p.energy,meter+35,35,14,p.energy>=40?ink:cream,60)
    c.restore()
  })
  c.save()
  c.translate(640,60)
  art(c,'M-52 -40 L52 -40 L45 23 L0 43 L-45 23 Z',ink,gold,4)
  label(c,String(state.time).padStart(2,'0'),0,-3,51,state.time<=10?'#ff4b58':cream,77)
  if(state.bestOf>1) {
    points(c,[-52,30,54,30,49,56,-57,56],gold,ink,2)
    label(c,'ROUND '+state.round,0,44,19,ink,91)
  }
  c.restore()
}

function look(info,seat) {
  return {...costume(info.id),seat,color:colors[seat],id:info.id,name:info.name,style:info.style??0,
    kind:info.move.kind,portrait:portrait(info.portrait)}
}

// Share the original character rig and special effects with other arcade games.
export { fighter as paintFighter, effect as paintEffect, look as fighterLook, powerUp, speedLines }

export async function loadPortrait(info) {
  portrait(info.portrait)
  await heads.get(info.portrait).decode()
  return heads.get(info.portrait)
}

export function drawFighterPreview(ctx,info,action='idle',progress=0,t=performance.now()/1000) {
  ctx.save()
  ctx.translate(0,-FLOOR)
  ctx.lineJoin=ctx.lineCap='round'
  const feet=action==='jump' ? FLOOR-1 : FLOOR
  fighter(ctx,{action,progress,dir:1,x:0,y:feet,vx:345},look(info,0),t)
  ctx.restore()
}

// Run the actual attack animation and effect on a short demonstration loop.
export function demonstrate(ctx,info,seconds,opponent=info) {
  const elapsed=seconds % 3.2 - .7
  const kind=info.move.kind
  const pocket=info.id===POCKET.id
  const size=matchScale(info.id)
  const offset=kind==='dash'?160*clamp((elapsed-.167)*4):0
  const reset=elapsed>1.2?clamp((elapsed-1.2)*1.6):0
  const origin={slam:230,counter:240,drain:238,dash:140}[kind]??175
  const x=origin+offset*(1-reset)
  const attack=elapsed>=0 && elapsed<40/60
  ctx.save()
  ctx.lineJoin=ctx.lineCap='round'
  if(attack && elapsed<.48) {
    ctx.save()
    ctx.scale(.5,.5)
    speedLines(ctx,x*2,450,colors[0],clamp((.48-elapsed)*4))
    ctx.restore()
    powerUp(ctx,x,320,colors[0],elapsed*1.5,1,size)
  }
  ctx.translate(x,320)
  ctx.save()
  ctx.scale(size,size)
  oval(ctx,0,0,66,10,'#09071299')
  drawFighterPreview(ctx,info,attack?'special':reset>0&&reset<1?'run':'idle',attack?elapsed*1.5:0,seconds)
  ctx.restore()
  const age=elapsed-(kind==='counter'?0:10/60)
  const duration={blast:75,stun:75,slam:23,drain:23,counter:32,dash:14}[kind]/60
  const transform=info.id==='michael-ridley'||info.id==='jace-avery'
  const shot=info.id==='naim-ali'
  const ranged=kind==='blast'||kind==='stun'
  const distance=pocket?90:{slam:164,counter:120,drain:120,dash:240}[kind]??310
  const impact=age-(ranged ? (shot?.27:.46) : kind==='counter'?.2:kind==='dash'?.23:.04)
  const stunned=transform && impact>=0 && impact<.85
  const knocked=!transform && impact>=0 && impact<.32
  const countering=kind==='counter' && impact>=-.16 && impact<0
  const shift=transform?0:clamp(impact*5)*67*(1-reset)
  const lift=kind==='slam'?Math.max(0,impact*((pocket?760:615)-1095*impact)):0
  const target={x:origin+distance-x+shift,y:FLOOR-lift,dir:-1,
    action:stunned||knocked||lift?'hit':countering?'attack':reset>0&&reset<1?'run':'idle',
    stunnedBy:stunned?info.id:null,progress:stunned?impact/.85:countering?(impact+.16)*3:clamp(impact*4)}
  oval(ctx,target.x,0,66,10,'#09071299')
  ctx.save()
  ctx.translate(0,-FLOOR)
  fighter(ctx,target,look(opponent,1),seconds)
  ctx.restore()
  if(info.move.ground && impact>=0 && impact<22/60)
    effect(ctx,{kind:'tackle',x:276,y:-50,dir:1,progress:impact*60/22},look(info,0),seconds)
  if(knocked && impact<.2)
    effect(ctx,{kind:'hit',x:origin+distance-x,y:pocket?-24:-100,dir:1,progress:impact*5,
      strike:pocket?'roundhouse':undefined},look(info,0),seconds)
  if(age>=0 && age<duration && !(ranged && impact>=0)){
    const dx=shot?60+age*780:kind==='blast'||kind==='stun'?60+age*470:kind==='drain'?120:0
    effect(ctx,{kind,x:dx,y:kind==='slam'?-8:info.move.ground?-50:-100,progress:age/duration,dir:1},look(info,0),seconds)
  }
  ctx.restore()
}

// Scale around the planted foot. The reusable portraits and the fighter
// picker stay full-sized, even for the pint-sized fighter.
function matchPose(ctx,p,f,t,draw){
  const size=matchScale(f.id)
  if(size===1)return draw(ctx,p,f,t)
  ctx.save()
  ctx.translate(p.x,p.y)
  ctx.scale(size,size)
  ctx.translate(-p.x,-p.y)
  draw(ctx,p,f,t)
  ctx.restore()
}

export function render(ctx,state,roster,t=performance.now()/1000,cast) {
  ctx.save()
  ctx.lineJoin=ctx.lineCap='round'
  const players=state.players.map((p,seat)=>{
    const info=roster.find(entry=>entry.id===p.fighter) || roster[0]
    return {p,f:look(info,seat),move:info.move.name}
  })
  const casting=state.phase==='fight' ? players.filter(({p})=>p.action==='special' && p.progress<.73) : []
  // Share a single camera and backdrop even for four concurrent specials.
  const power=Math.max(0,...casting.map(({p})=>clamp((.73-p.progress)*2.7)))
  const impact=Math.max(0,...casting.map(({p})=>clamp(1-Math.abs(p.progress-.25)*5)))
  let hit=0
  if(state.phase==='fight') for(const e of state.effects) {
    if(e.kind==='hit' || e.kind==='perfect') {
      const force=e.kind==='perfect'?.55:e.strike==='punch'?.72:1
      hit=Math.max(hit,force*clamp(1-e.progress*1.8)**2)
    }
  }
  ctx.save()
  if((power || hit) && !reducedMotion.matches) {
    const zoom=1+Math.max(.018*power+.021*impact,.03*hit)
    const shake=Math.max(impact,hit)
    ctx.translate(640+Math.sin(84*t)*shake*6,360+Math.sin(99*t)*shake*3.5)
    ctx.scale(zoom,zoom)
    ctx.translate(-640,-360)
  }
  drawStage(ctx,state.stage,t)
  if(hit && !reducedMotion.matches) {
    ctx.globalAlpha=hit
    box(ctx,0,0,1280,720,'#10052536')
    ctx.globalAlpha=1
  }
  if(power) {
    const {p,f}=casting[0]
    speedLines(ctx,casting.length>1?640:p.x,p.y-95*matchScale(f.id),casting.length>1?gold:f.color,power)
    for(const {p,f} of casting) powerUp(ctx,p.x,p.y,f.color,p.progress,casting.length,matchScale(f.id))
  }
  // The cut-in sits behind the fighters so a jumping rival stays visible.
  const titles=state.phase==='fight'&&specialTitles(ctx,state.code+'/'+state.round,t,
    casting.map(({p,f,move})=>({f,move,progress:p.progress})),effect,reducedMotion.matches,134)
  for (const {p,f} of players) {
    const r=(1-clamp((FLOOR-p.y)/350))*matchScale(f.id)
    oval(ctx,p.x,FLOOR,66*r,10*r,'#10091a92')
    if(state.phase==='fight') matchPose(ctx,p,f,t,motionTrail)
  }
  const order=[...players].sort((a,b)=>Number(!!a.p.hp)-Number(!!b.p.hp) || b.p.y-a.p.y)
  const rendered=cast?.draw(ctx,order,t,FLOOR)
  for(const {p,f} of order){
    if(!rendered || (p.action==='hit'&&['jace-avery','michael-ridley'].includes(p.stunnedBy))){
      matchPose(ctx,p,f,t,fighter)
    }else if(p.action==='hit'&&p.stunnedBy){
      ctx.save()
      ctx.translate(p.x,p.y-180*matchScale(f.id))
      dazed(ctx,p.stunnedBy,t)
      ctx.restore()
    }
  }
  for (const e of state.effects) {
    const owner=players.find(({p})=>p.id===e.owner)
    if(!owner) continue
    if((state.phase==='over' || state.phase==='between') && state.finishAge>0) {
      // The server's final snapshot is static. Let the last sparks dissipate.
      const progress=e.progress+state.finishAge*(e.kind==='hit'?5:2.4)
      if(progress<1) effect(ctx,{...e,progress},owner.f,t)
    } else effect(ctx,e,owner.f,t)
  }
  for (const {p,f} of players) {
    if(!p.hp) continue
    ctx.save()
    const tagY=p.stunnedBy==='michael-ridley'?175:236
    ctx.translate(p.x,p.y-tagY*matchScale(f.id)-(f.id===POCKET.id?8:0))
    art(ctx,'M-22 -14 L22 -14 L19 10 L6 10 L0 17 L-6 10 L-22 10 Z',f.color,ink)
    label(ctx,'P'+(f.seat+1),0,-2,17,ink,34)
    ctx.restore()
  }
  ctx.restore()
  hud(ctx,state,players,t,titles)
  roundBanner(ctx,state,players)
  ctx.restore()
}

