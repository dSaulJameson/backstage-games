import {actionLabel,actionText} from '../input.js'
import {art} from '../../art.js'
import {chapters,perks,BREAK} from './campaign.js'
import {enemyLook} from './enemies.js'
import {ink,white,gold,red,cyan,colors,oval,rect,text,shape,line,grad,glow,star} from '../ring/art.js'

let plate
const beam=(c,x,y,w,h,color)=>shape(c,[x+12,y,x+w,y,x+w-12,y+h,x,y+h],color)
export function loadAlley(){
  if(!plate&&document.querySelector('meta[name="backlot-art"][content="available"]')){
    plate=new Image()
    plate.src=art('/arcade/street/backlot.webp')
  }
}
export function alley(c,t,stage){
  loadAlley()
  if(plate?.naturalWidth){
    c.drawImage(plate,0,-28,1280,748)
  }else{
    rect(c,0,0,1280,720,grad(c,0,720,'#071340','#513084','#f65076','#3e2063','#150e35'))
    for(let i=0;i<21;i++){
      const x=62*i,y=169+i*67%163
      rect(c,x,y,64,454-y,'#161838')
      for(let j=0;j<45;j++)if(j*41%13>4)rect(c,x+7+j%5*10,y+8+Math.floor(j/5)*13,4,8,((i+j)%2?cyan:gold)+'ae')
    }
    for(const x of [0,957]){
      rect(c,x,0,325,455,'#211536')
      for(let i=0;i<109;i++)rect(c,x+i%7*46,109+Math.floor(i/7)*21,44,20,i%2?'#542641':'#40223c')
      rect(c,x+69,191,174,262,ink)
      rect(c,x+83,209,144,241,grad(c,209,241,'#ad3b33','#ffaf26'))
      shape(c,[x+85,211,x+175,245,x+175,450,x+85,450],'#561830')
      glow(c,x+183,204,113,'#ffb82dc5')
      text(c,'STAGE DOOR',x+155,165,33,194,white,4)
    }
  }
  c.save()
  c.globalCompositeOperation='lighter'
  for(const [x,y] of [[292,119],[698,239],[1184,189]])glow(c,x,y,94,'#ff80316b')
  const tint=['#1667ba','#da3b41','#cf2587','#16845a'][stage]
  rect(c,0,0,1280,720,grad(c,0,720,tint+'44',tint+'18',tint+'41'))
  for(let i=0;i<63;i++){
    const x=(i*883+64*t)%1280,y=(i*373+516*t)%720
    line(c,[x,y,x-3,y+13+i%13],'#b9e9ff55',1.4)
  }
  c.restore()
}

function ticket(c,x,y,t){
  oval(c,x,y,45,10,'#10071692',gold,2)
  c.save();c.translate(x,y-66+Math.sin(t*4+x)*7);c.rotate(-.2)
  glow(c,0,0,90,'#ffbb15ef')
  shape(c,[-43,-23,43,-23,43,-8,36,-4,36,4,43,8,43,23,-43,23,-43,8,-36,4,-36,-4,-43,-8],grad(c,-23,46,'#fffbca','#ffd239','#f78625'),ink,3)
  rect(c,-31,-17,47,34,ink)
  star(c,-8,0,17,gold)
  for(let i=0;i<6;i++)rect(c,22,-18+7*i,2,4,ink)
  star(c,35,-22,10+4*Math.sin(6*t),white)
  c.restore()
}
function flightCase(c,x,y,t){
  c.save();c.translate(x,y)
  oval(c,0,0,69,12,'#0a081b99')
  for(let i=0;i<5;i++){
    const dx=-75-i*26+t*93%26
    line(c,[dx,-20,dx-10,-12,dx,-4],red,4)
    rect(c,50,-16-i*10,25+i*10,2,'#ff9b66aa')
  }
  for(const dx of [-36,36]){
    oval(c,dx,-8,9,9,ink,'#bfb6db',2)
    oval(c,dx+4*Math.sin(t*12),-8+4*Math.cos(t*12),2,2,white)
  }
  c.rotate(.017*Math.sin(t*19))
  const chrome=grad(c,-91,80,white,'#7d8297','#d2dfff','#6c6983')
  rect(c,-52,-95,104,82,ink)
  rect(c,-49,-92,98,76,chrome)
  rect(c,-44,-87,88,66,grad(c,-87,66,'#565073','#1f1733'))
  rect(c,-46,-73,92,6,chrome)
  for(let i=-2;i<3;i++)shape(c,[i*16-7,-35,i*16,-35,i*16+7,-23,i*16,-23],gold)
  text(c,'SOUND',0,-51,21,66,white,3)
  for(const d of [-1,1]){
    rect(c,d*33-5,-80,10,20,chrome)
    rect(c,d*33-3,-70,6,6,ink)
    oval(c,d*45,-19,4,4,white)
  }
  c.restore()
}
export function streetProps(c,s,t,from,to){
  for(const item of s.tickets)if(item.y>=from&&item.y<to&&item.x-s.camera<1370)ticket(c,item.x,item.y,t)
  for(const item of s.cases)if(item.y>=from&&item.y<to&&item.x-s.camera<1430)flightCase(c,item.x,item.y,t)
}
export function danger(c,s,t){
  for(const a of s.traps){
    const {x,y,age,delay}=a
    if(age<delay-62)continue
    const u=Math.max(0,1-(delay-age)/60)
    c.save();c.translate(x,y)
    if(a.kind==='rush'){
      c.scale(a.dir,1)
      const width=a.dir>0?1280-x+s.camera:x-s.camera
      rect(c,0,-55,width,110,'#ff2a5d42')
      for(const h of [-55,55])rect(c,0,h,width,4,'#ffbe39e5')
      for(let i=0;i<width-44;i+=76){
        const x=i+t*201%76
        shape(c,[x,-45,x+11,-45,x+39,0,x+11,45,x,45,x+27,0],u>.72?white:'#ff9423cb')
      }
    }else if(a.kind==='shutter'){
      oval(c,0,0,141,81,'#ff12485d',red,4)
      oval(c,0,0,141*u,81*u,'#ffa22b42',gold,3)
      for(let i=0;i<4;i++){
        const dx=i%2?1:-1,dy=i<2?1:-1
        line(c,[dx*104,dy*74,dx*141,dy*74,dx*141,dy*43],white,4)
      }
      for(let i=0;i<5;i++)rect(c,-45+i*19,82,16,7,u>i/5?gold:ink)
    }else{
      const r=age<delay?144-75*u:(age-delay)*15
      oval(c,0,0,r,r/1.75,'#ff431521',gold,11)
      oval(c,0,0,r+12,(r+12)/1.75,'#ffcf2318',white,4)
      oval(c,0,0,r+22,(r+22)/1.75,'#ff801222',red,4)
      for(let i=0;i<28;i++){
        const angle=i*Math.PI/14
        const x=Math.cos(angle)*r,y=Math.sin(angle)*r/1.75
        shape(c,[x-9,y,x,y-18-i*37%27,x+9,y],i%2?gold:white)
      }
    }
    c.restore()
  }
}
export function accents(c,s,still){
  for(const a of s.accents){
    const u=a.age/36
    c.save();c.translate(a.x,a.y);c.globalAlpha=Math.min(1,2-2*u)
    if(a.kind==='flash'){
      glow(c,0,-96,217,'#fffaf5dc')
      shape(c,[-133,0,-43,-347,45,-347,133,0],grad(c,-347,347,'#fff4ad00','#fad8ff88','#fff5c932'))
    }
    if(!still)for(let i=0;i<15;i++){
      const x=(i*137%267-125)*u,y=-Math.sin(u*Math.PI)*(i*113%90+86)
      star(c,x,y,4+i%6,i%2?white:gold)
    }
    const label=a.kind==='payout'?'PAID! +2,000':a.gain?'+'+a.gain:a.kind==='reply'?'RETURNED!':''
    if(label)text(c,label,0,still?-20:-24-u*76,39,212,gold,7)
    c.restore()
  }
}

export function leaderName(s){
  return s.stop===2?'THE GROOM':'THE BOOKER'
}
export function bossCard(c,s,still){
  const q=s.leader,u=still?1:Math.min(1,(86-s.cutin)/12,s.cutin/10)
  const color=s.stop===2?'#f82b7e':'#11d196'
  c.save();c.globalAlpha=u
  rect(c,0,0,1280,720,'#09051abb')
  c.translate(0,38*(1-u))
  shape(c,[0,231,1280,114,1280,496,0,604],ink)
  shape(c,[0,252,1280,126,1280,474,0,588],color)
  shape(c,[0,267,808,178,697,502,0,573],ink)
  for(let i=0;i<22;i++){
    const y=184+i*15
    shape(c,[863,y,1280,y-74,1280,y-54],i%2?'#fff7c63b':'#25153042')
  }
  c.save()
  c.translate(1017+125*(1-u),311)
  c.scale(-1,1);c.rotate(.09)
  c.drawImage(enemyLook(q.type).portrait,-207,-237,401,468)
  c.restore()
  c.translate(108,238);c.transform(1,-.092,-.14,1,0,0)
  text(c,'BOSS   /   0'+(s.stop+1),0,62,34,420,color,0,'left')
  text(c,leaderName(s),0,168,115,609,white,0,'left')
  text(c,chapters[s.stop].objective,0,269,29,603,gold,0,'left')
  c.restore()
}
export function interval(g,s,stops,still){
  const c=g.ctx,f=s.star,stage=chapters[s.stop],next=chapters[s.stop+1]
  const u=still?1:Math.min(1,(BREAK-s.breakTime)/13,s.breakTime/11)
  c.save()
  c.globalAlpha=u
  rect(c,0,0,1280,720,'#11091bf5')
  shape(c,[0,0,577,0,398,720,0,720],grad(c,0,720,'#ff313d','#811233','#150f2d'))
  for(let j=0;j<20;j++){
    const a=j*Math.PI/10
    shape(c,[182,355,182+880*Math.cos(a),355+880*Math.sin(a),182+880*Math.cos(a+.085),355+880*Math.sin(a+.085)],'#fffab51f')
  }
  c.save()
  shape(c,[0,0,577,0,398,720,0,720],ink+'08');c.clip()
  glow(c,217,363,353,'#ffb128bb')
  if(!g.bust?.(c,f.comic.id,214-(1-u)*104,644,558))g.head(c,f.comic.id,201,343,311)
  rect(c,0,404,583,316,grad(c,404,316,'#18081d00',ink))
  c.restore()
  line(c,[575,0,397,720],gold,8)
  for(let i=0;i<5;i++)star(c,72+i*63,63,26,i<=s.stop?gold:'#330c29')
  beam(c,29,506,291,48,gold)
  text(c,'P'+(f.index+1)+'   HEADLINER',173,530,28,242,ink)
  text(c,f.comic.name.toUpperCase(),46,596,49,343,white,5,'left')
  text(c,s.stageScore.toLocaleString('en-US')+' TEAM PTS',46,655,30,346,gold,4,'left')
  c.translate((1-u)*144,0)
  text(c,'SHOW 0'+(s.stop+1)+'     /     '+stage.city,623,64,26,478,gold,0,'left')
  c.save();c.transform(1,0,-.14,1,0,0)
  text(c,'STAGE CLEAR',621,142,92,608,white,0,'left')
  c.restore()
  text(c,'NEXT   /   '+stops[s.stop+1][1].toUpperCase(),577,226,33,608,cyan,0,'left')
  text(c,actionText(next.objective),562,271,26,642,white,0,'left')
  line(c,[552,315,1218,315],'#645573',2)
  text(c,'CHOOSE YOUR BONUS',543,362,35,530,gold,0,'left')
  text(c,Math.ceil(s.breakTime/60)+'s',1195,361,32,94,white)
  for(let i=0;i<3;i++){
    const {key,label,note,color}=perks[i],y=414+i*83,x=518-i*20
    const picked=s.players.filter(p=>p.perk===i)
    beam(c,x,y-31,1236-x,69,picked.length?color:'#30283f')
    const tone=picked.length?ink:white
    const button=actionLabel(key)
    text(c,button,x+42,y+4,button.length>2?23:39,73,tone)
    text(c,label,x+87,y+4,29,181,tone,0,'left')
    text(c,note,x+281,y+5,23,187,tone,0,'left')
    for(const [j,p] of picked.entries()){
      rect(c,1015+48*j,y-15,42,42,ink)
      text(c,'P'+(p.index+1),1036+48*j,y+5,21,36,colors[p.index])
    }
  }
  rect(c,464,664,733*s.breakTime/BREAK,7,gold)
  c.restore()
}
