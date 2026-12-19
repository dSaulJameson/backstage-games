import {ink,gold,white,oval,line,shape,star,text,grad} from '../ring/art.js'

// A fabric repeat lives in the rig's local coordinates, so prints follow its
// actual shoulder rotation, body width, recoil and direction without sliding.
const material=new Map()
const patterns=['luis-j-gomez','joe-rogan','shane-gillis','heckler','stag','booker','critic','filmer']
export function uniform(c,f,dir){
  if(!patterns.includes(f.id))return f
  const key=f.id+dir
  if(!material.has(key)){
    const swatch=document.createElement('canvas')
    swatch.width=swatch.height=256
    const pen=swatch.getContext('2d')
    pen.scale(2,2);pen.translate(64,64)
    pen.lineCap=pen.lineJoin='round'
    pen.fillStyle=f.shirt
    pen.fillRect(-64,-64,128,128)
    const x=7
    if(f.id==='luis-j-gomez'){
      line(pen,[-22,-26,-3,-13,6,-9,18,-23,26,-27],gold,3)
      for(const d of [-1,1])line(pen,[24*d,-19,20*d,8,24*d,31],gold,3)
      pen.beginPath()
      pen.moveTo(13,-4);pen.bezierCurveTo(-10,-8,-10,8,10,9)
      pen.bezierCurveTo(25,11,13,26,-4,17)
      pen.lineWidth=5;pen.strokeStyle=gold;pen.stroke()
      pen.lineWidth=1.3;pen.strokeStyle='#96601b';pen.stroke()
      shape(pen,[7,-6,15,-8,22,-3,19,0,11,0],gold,ink,1.2)
      oval(pen,16,-5,1.3,1.2,ink)
      line(pen,[20,-2,23,1,25,1],'#ff5142',1)
    }else if(f.id==='joe-rogan'){
      oval(pen,x,5,9,7,f.accent)
      oval(pen,x,7,17,3,ink,f.accent,2)
      for(const i of [-1,0,1])oval(pen,x+i*6,7,1.3,1,white)
      star(pen,-4,-5,3,white)
      star(pen,16,15,3,gold)
    }else if(f.id==='shane-gillis'){
      pen.translate(x,6);pen.scale(dir,1)
      text(pen,'87',0,0,23,27,f.accent,3)
    }else if(f.id==='heckler'){
      shape(pen,[-7,-5,21,-7,15,4,7,6,14,8,0,21,2,11,-5,8],gold,ink,2)
      line(pen,[-4,-3,15,-4],white,2)
    }else if(f.id==='stag'){
      line(pen,[-24,-23,21,29],'#f7edd4',11)
      if(dir<0)pen.scale(-1,1)
      pen.rotate(.83*dir);text(pen,'GROOM',5*dir,0,9,31,ink)
    }else{
      for(let i=-7;i<8;i++)line(pen,[i*8-4,-37,i*8+3,35],f.accent+'4b',1)
      if(f.id!=='filmer')star(pen,20,-9,4,gold)
    }
    const pattern=c.createPattern(swatch,'repeat')
    pattern.setTransform(new DOMMatrix([.5,0,0,.5,-64,-64]))
    material.set(key,pattern)
  }
  return {...f,shirt:material.get(key)}
}
const clamp=n=>Math.max(0,Math.min(1,n))
export function accessories(c,p,f,t,u){
  const id=f.id
  if(id!=='big-jay-oakerson'&&id!=='luis-j-gomez')return
  if(p.action==='ko')return
  const run=p.action==='run',kick=p.action==='kick'
  const swing=p.action==='attack'?u*22/7:p.action==='special'?u*4:0
  const wind=Math.sin(Math.PI*clamp(swing/.74))
  const strike=clamp((swing-.55)/.45)*clamp(((p.action==='special'?3.4:2.6)-swing)/1.35)
  const recoil=p.action==='hit'?Math.sin((1-u)*2.1):0
  const step=run?Math.sin(t*7)*.43:0
  const extend=kick?clamp((u*34-6)/6)*clamp((23-u*34)/8):0
  const chamber=kick?clamp(u*5)*clamp((.92-u)*4):0
  const stance=(f.style%3)-1
  const x=(2+stance*2+strike*21-wind*13-recoil*23+(run?11:0)+extend*16)*.55
  const y=-111*f.height+27+wind*6+recoil*6+stance*2
  c.save();c.scale(p.dir,1)
  if(id==='big-jay-oakerson'){
    c.translate(x,y)
    for(let i=0;i<17;i++){
      const h=i/16
      oval(c,-31+h*38,4+Math.sin(Math.PI*h)*(18+Math.sin(t*8)*2),i%2?2.6:1.8,2,ink,white,1.1)
    }
    shape(c,[-34,0,-23,1,-24,13,-36,11],'#633528',ink,1.6)
    oval(c,-29,4,1.5,1.5,gold)
  }else{
    for(const side of [-1,1]){
      const near=side===1
      const kx=near?x+37-step*20+chamber*23:x-18+step*26
      const ky=y+(p.z?4:27)-(near?chamber*38:0)
      const dx=(near?32+stance*3-step*42+extend*78:-34-stance*5+step*42)-kx
      const dy=-10-(p.z?(near?13:30):0)-(near?extend*42:strike*6)-ky
      const len=Math.max(0,Math.hypot(dx,dy)-16)
      c.save();c.translate(kx,ky);c.rotate(Math.atan2(dy,dx)-Math.PI/2)
      shape(c,[-10,-4,-7,len,7,len,11,0,10,-6],grad(c,-5,len+6,f.skin,f.skin,f.shadow),ink,1.5)
      shape(c,[-10,0,-6,len,2,len,-4,6],f.shadow)
      line(c,[-8,len-2,7,len-2],gold,3)
      c.restore()
      c.save();c.translate(kx,ky)
      c.rotate(Math.atan2(ky-y,kx-x-13*side)-Math.PI/2)
      shape(c,[-13,-12,11,-12,13,0,-12,0],f.pants)
      line(c,[-13,-2,13,-2],gold,3)
      line(c,[side*10,-14,side*10,-3],gold,2)
      c.restore()
    }
  }
  c.restore()
}
