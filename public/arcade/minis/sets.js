// The detailed architecture is drawn once per active set. Each renderer owns
// one backing canvas and only redraws the moving lights on subsequent frames.
const plates=new WeakMap()
const tau=Math.PI*2
function tools(c){
  let seed=2735
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  function rect(x,y,w,h,f){
    c.fillStyle=f;c.fillRect(x,y,w,h)
  }
  function box(x,y,w,h,r,f){
    c.fillStyle=f;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  function oval(x,y,w,h,f){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=f;c.fill()
  }
  function poly(f,...points){
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath();c.fillStyle=f;c.fill()
  }
  function line(x,y,a,b,w,f){
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=f;c.lineWidth=w;c.stroke()
  }
  function grad(x,y,a,b,...colors){
    const g=c.createLinearGradient(x,y,a,b)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function flare(x,y,r,color,alpha=1){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(.33,color+'83');g.addColorStop(1,color+'00')
    c.save();c.globalAlpha=alpha;rect(x-r,y-r,r*2,r*2,g);c.restore()
  }
  function type(x,y,size,label,fill,glow){
    c.save();c.textAlign='center';c.textBaseline='middle'
    c.font=size+'px Anton, Impact, sans-serif';c.fillStyle=fill
    if(glow){c.shadowColor=glow;c.shadowBlur=14;c.fillText(label,x,y)}
    c.fillText(label,x,y);c.restore()
  }
  function bulb(x,y,r=4,color='#ff8722'){
    flare(x,y,r*5,color,.7);oval(x,y,r,r,'#fff5c4')
  }
  function truss(x,y,w,h){
    rect(x,y,w,h,'#152041')
    for(let i=0;i<w-h;i+=h){
      const up=(i/h)%2
      line(x+i,y+up*h,x+i+h,y+(1-up)*h,4,'#50689a')
      line(x+i,y+up*h+2,x+i+h,y+(1-up)*h+2,2,'#b3bcd8')
    }
    for(const top of [y,y+h-5])rect(x,top,w,6,grad(0,top,0,top+6,'#bec6d7','#41466c','#171636'))
  }
  function cabinet(x,y,w,h,color){
    box(x,y,w,h,6,'#121125')
    rect(x+4,y+6,w-8,h-13,grad(x,y,x+w,y+h,'#343052','#171428','#474365'))
    for(let i=0;i<2;i++){
      const cx=x+w/2,cy=y+h*(.266+i*.47)
      const r=Math.min(w*.42,h*.205)
      oval(cx,cy,r+3,r+3,'#080921')
      oval(cx,cy,r,r,grad(cx-r,cy-r,cx+r,cy+r,'#878aaf','#10112a','#3f4461'))
      oval(cx,cy,r*.9,r*.9,'#161427')
      oval(cx,cy,r*.76,r*.76,grad(cx,cy-r,cx,cy+r,'#121323','#494965'))
      oval(cx,cy,r*.36,r*.36,'#0d0e1e')
      oval(cx-3,cy-4,r*.25,r*.18,'#22263e')
    }
    rect(x+w*.29,y+h-8,w*.42,3,color)
  }
  return {c,rand,rect,box,oval,poly,line,grad,flare,type,bulb,truss,cabinet}
}

function cabaret({c,rand,rect,box,oval,poly,line,grad,flare,type,bulb,cabinet}){
  rect(0,0,1280,720,grad(0,0,0,720,'#210822','#591323','#1d1035','#090920'))
  // Velvet folds and scalloped proscenium.
  for(let x=0;x<1280;){
    const w=22+rand()*31
    rect(x,0,w,340,grad(x,0,x+w,0,'#3b0719','#a20e39','#da2643','#570929','#320923'))
    x+=w-.5
  }
  rect(0,0,1280,340,grad(0,0,0,340,'#1a061edc','#3d0a0c22','#0d0925'))
  for(const x of [160,480,800,1120]){
    oval(x,-42,229,129,'#eda24c')
    oval(x,-48,228,129,grad(0,0,0,88,'#48072d','#a91a3b','#480b24'))
    for(let i=-7;i<=7;i++)bulb(x+21*i,92-32*(i/7)**2,2.3)
  }
  for(const x of [104,1176]){
    for(const d of [-1,1]){
      const left=x+d*53
      rect(left-9,0,18,410,grad(left-9,0,left+9,0,'#5c3020','#fcd477','#5d2826'))
      for(let i=0;i<13;i++)bulb(left,100+i*21,3.8)
    }
    cabinet(x-49,147,98,203,'#ffe493')
  }
  // Inlaid circular stage, footlights and radial floorboards.
  oval(640,423,498,259,'#08041c')
  oval(640,408,492,255,'#6b2540')
  for(let i=0;i<=48;i++){
    const a=i*Math.PI/48
    bulb(640+484*Math.cos(a),402+249*Math.sin(a),4.5)
  }
  oval(640,385,492,253,grad(0,130,0,641,'#b3554d','#fecb7a','#ff9756'))
  oval(640,385,482,244,grad(0,130,0,630,'#421a36','#995039','#773336'))
  c.save();c.beginPath();c.ellipse(640,385,482,244,0,0,tau);c.clip()
  for(let i=-13;i<=13;i++){
    line(640+i*23,120,640+i*50,650,2,'#24092477')
    line(642+i*23,120,642+i*50,650,1.6,'#ffa35d73')
  }
  for(let i=0;i<1700;i++)rect(rand()*1000+140,rand()*510+125,1,2+rand()*25,'#ffd9a01e')
  c.restore()
  for(const [r,f] of [[399,'#2c102d'],[390,'#e5a761'],[383,'#441435'],[357,'#ecac68'],[352,grad(0,190,0,580,'#501932','#952237','#451632')]])
    oval(640,389,r,r*.56,f)
  for(let i=0;i<120;i++){
    const a=i*tau/120
    line(640+91*Math.cos(a),389+62*Math.sin(a),640+345*Math.cos(a),389+191*Math.sin(a),1.7,'#ffe99d12')
  }
  for(let i=0;i<64;i++){
    const a=i*tau/64
    oval(640+370*Math.cos(a),389+207*Math.sin(a),7,4,'#f6cd87')
  }
  for(const sign of [-1,1]){
    const x=640+sign*451
    poly(grad(0,90,0,460,'#fff8ce76','#ffdda844','#ffe48000'),x-10,70,x+10,70,640+sign*130,520,640+sign*440,520)
    bulb(x,84,9)
  }
  // Table lamps and the audience frame the stage without obscuring seats.
  for(let row=0;row<4;row++)for(const d of [-1,1]){
    const Y=392+102*row
    for(let i=0;i<5+row*2;i++){
      const x=640+d*(620-i*32+rand()*19),y=Y+rand()*36
      const f=['#27122b','#120d27','#261737'][i%3]
      oval(x,y+40,34,38,f);oval(x,y,19,23,f)
      c.strokeStyle='#e356574e';c.lineWidth=3;c.beginPath();c.arc(x,y,20,3.3,5.2);c.stroke()
    }
    const x=640+d*(585-row*43),y=Y+43
    oval(x,y,76,16,'#671638');oval(x,y-5,74,13,'#a43d45')
    line(x,y-34,x,y,4,'#ffc34e')
    poly('#ffdc89',x-11,y-47,x+11,y-47,x+19,y-25,x-19,y-25)
    flare(x,y-31,63,'#ff8b19',.72)
  }
  box(527,3,226,69,18,'#f6bb76');box(531,7,218,61,15,'#270921')
  type(640,38,41,'ON  AIR','#ffddbb','#ff2d46')
  for(const x of [557,723])bulb(x,38,6,'#ff3930')
}

function club({c,rand,rect,box,oval,poly,line,grad,flare,type,bulb,truss,cabinet}){
  rect(0,0,1280,720,grad(0,0,0,720,'#10092c','#2a2160','#151334'))
  truss(0,59,1280,29)
  for(const x of [12,1156]){
    for(let y=145;y<621;y+=240)cabinet(x,y,112,224,'#56f5ff')
    for(const edge of [x+2,x+108]){
      rect(edge,126,3,503,'#66edff')
      for(let y=134;y<630;y+=62)flare(edge,y,40,'#11bdfa',.36)
    }
    for(const y of [136,371,614])rect(x,y,112,4,'#fd83ed')
  }
  box(134,111,1012,547,11,'#8782d5')
  box(139,115,1002,539,9,'#21194d')
  rect(150,128,980,512,grad(150,128,1130,640,'#3b6187','#4b437e','#303b71','#65528e'))
  for(let i=0;i<14;i++)for(let j=0;j<8;j++){
    const x=151+i*70,y=129+j*64
    rect(x,y,68,62,rand()>.45?'#a4faf416':'#28144b34')
    rect(x+2,y+2,8,2,'#93dcff52');rect(x+2,y+2,2,8,'#93dcff52')
  }
  for(const x of [186,1094]){
    flare(x,315,245,'#229aff',.43)
    flare(x,589,147,'#dc57ff',.4)
  }
  c.save();c.translate(640,384);c.scale(1,.87)
  for(const r of [116,141]){
    c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=4;c.strokeStyle='#d8ebff30';c.stroke()
  }
  for(let i=0;i<60;i++){
    c.rotate(tau/60);rect(123,-2,i%5?10:15,4,'#d1eeff52')
  }
  poly('#d0e4ff38',-12,-91,52,-91,8,-14,68,-14,-52,98,-11,15,-68,15)
  c.restore()
  for(let i=0;i<16;i++){
    const x=195+i*59
    box(x-20,94,40,17,4,'#171b42')
    box(x-16,98,32,8,4,i%2?'#6ef9ff':'#e581ff')
    flare(x,102,55,i%2?'#00caff':'#ce4aff',.6)
  }
  for(const x of [365,915])for(let i=0;i<20;i++){
    const h=7+rand()*32
    rect(x+i*8-80,50-h,6,h,grad(0,12,0,50,'#ffc872','#ed63d6','#7bb3ff'))
  }
}

function depot({c,rand,rect,box,oval,poly,line,grad,flare,type,bulb,truss,cabinet}){
  rect(0,0,1280,720,grad(0,0,0,600,'#121347','#413777','#b35e86','#fb9861','#1c2642'))
  for(let i=0;i<280;i++)rect(rand()*1280,rand()*285,2,2,'#c3f0ffa6')
  flare(838,305,247,'#ffaf74',.56);oval(838,305,69,69,'#ffd797')
  for(let i=0;i<26;i++){
    const x=rand()*1280,y=130+rand()*238
    for(let j=0;j<6;j++)rect(x+rand()*94,y+rand()*11,20+rand()*96,2,'#ffdb9547')
  }
  // Stagger the buildings and keep the upper skyline in silhouette.
  for(let layer=0;layer<3;layer++){
    const shade=['#77466a','#393361','#20234a'][layer]
    for(let x=-48;x<1280;){
      const w=45+rand()*60,y=235+93*layer+rand()*133
      rect(x,y,w,620-y,shade)
      rect(x+7,y-15,w*.38,15,shade)
      if(rand()<.47){
        line(x+18,y,x+18,y-56,3,shade)
        bulb(x+18,y-56,1.8,'#ff5a48')
      }
      for(let a=x+6;a<x+w-8;a+=12)for(let b=y+10;b<600;b+=14){
        if(rand()<.36)rect(a,b,5,7,rand()<.5?'#ffe49392':'#ffae6e8a')
      }
      x+=w-1
    }
  }
  rect(0,120,1280,470,grad(0,120,0,590,'#39246011','#211b4645','#100b29a1'))
  truss(0,55,1280,45)
  for(const x of [25,1255]){
    c.save();c.translate(x+31,100);c.rotate(Math.PI/2);truss(0,0,510,62);c.restore()
    for(let i=0;i<8;i++)rect(x-6,111+i*63,11,8,'#ffb947')
  }
  for(let x=191;x<1260;x+=245){
    line(x,70,x,106,5,'#090f23')
    poly('#10122a',x-22,104,x+22,104,x+34,127,x-34,127)
    rect(x-30,127,60,6,'#ffffef')
    poly(grad(0,130,0,540,'#fffbd552','#ffdfa100'),x-30,133,x+30,133,x+183,540,x-183,540)
    flare(x,130,84,'#fff9b4',.44)
  }
  for(let i=0;i<1280;i+=80)rect(i,514,5,76,'#161932')
  rect(0,512,1280,8,'#111631');rect(0,513,1280,2,'#b49abb')
  rect(0,557,1280,5,'#0d1431')
  rect(0,580,1280,140,grad(0,580,0,720,'#445679','#1c234b','#141b33'))
  for(let i=-11;i<=11;i++)line(640+i*57,580,640+i*81,720,2,'#1015299a')
  for(const y of [593,629,687])rect(0,y,1280,2,'#141734')
  for(let x=0;x<1280;x+=40)poly('#ffc547',x,584,x+22,584,x+12,594,x-10,594)
  for(const x of [33,1154]){
    for(let i=0;i<3;i++){
      const y=528+i*59
      box(x,y,96,57,5,'#14142b');box(x+6,y+5,84,46,3,'#50456d')
      for(const dx of [6,82])rect(x+dx,y+4,6,47,'#9b9bb0')
      for(const col of [x+36,x+59]){
        rect(col-3,y+22,6,17,'#b7b3c7')
        poly('#b7b3c7',col-9,y+25,col,y+14,col+9,y+25)
      }
    }
  }
  type(1116,32,24,'LOADING  DOCK    /    03','#fceac4','#ee7137')
}

function diner({c,rand,rect,box,oval,poly,line,grad,flare,type,bulb}){
  // A chrome soda counter under a scalloped awning and a neon menu.
  rect(0,0,1280,720,grad(0,0,0,720,'#221438','#9a2840','#4b152c'))
  rect(0,55,1280,175,grad(0,55,0,230,'#191627','#153250','#603651'))
  for(let i=0;i<1280;i+=6)rect(i,55,2,165,'#03001a30')
  for(let x=0;x<1280;x+=80){
    const f=x%160?'#d0283d':'#fff3c2'
    box(x,0,81,90,21,f)
    rect(x,0,81,64,f)
    rect(x+4,70,74,5,'#5b232137')
  }
  for(const y of [101,198]){
    rect(0,y,1280,5,'#7cfaff')
    rect(0,y+9,1280,2,'#4395af')
  }
  for(const x of [88,184,1096,1192]){
    line(x,87,x,137,5,'#221423')
    poly('#bd2545',x-13,125,x+13,125,x+41,157,x-41,157)
    oval(x,157,42,8,'#6e1831')
    oval(x,157,36,6,'#ffe194')
    poly(grad(0,157,0,300,'#ffb62d8a','#ff9f1e00'),x-32,157,x+32,157,x+90,300,x-90,300)
    flare(x,162,63,'#ff9f32',.62)
  }
  for(const x of [326,954]){
    box(x-92,111,184,80,10,'#fceab4')
    box(x-87,116,174,70,7,'#1d223a')
    type(x,136,22,x<640?'ALL BEEF':'FRESH CUT','#fff5b6','#ffa458')
    type(x,165,19,x<640?'DOGS    $3.50':'FRIES    $2.00','#74efee','#007ffa')
  }
  box(435,97,410,111,48,'#ffcf65')
  box(440,102,400,101,43,'#551127')
  box(445,107,390,91,38,'#e82249')
  box(450,112,380,81,33,'#291024')
  type(640,153,46,'AFTERSHOW DOGS','#ffe69b','#ff482e')
  for(const x of [472,808])bulb(x,152,6)
  const chrome=(y,h)=>grad(0,y,0,y+h,'#ffffff','#acc2c9','#58748a','#24344a','#dbd8cf')
  rect(0,215,1280,340,grad(0,222,0,550,'#468184','#1d535c','#153749'))
  for(let y=220;y<550;y+=25)for(let x=-70;x<1280;x+=70)
    box(x+((y/25)%2<1?35:0),y,67,23,3,rand()>.45?'#091f3591':'#15264185')
  rect(0,213,1280,14,chrome(213,14))
  rect(0,550,1280,110,grad(0,550,0,660,'#ffc98b','#cb6644','#a03638'))
  for(let x=-640;x<1920;x+=57)line(x*.68+210,550,x,662,2,'#91293297')
  rect(0,549,1280,7,chrome(549,7))
  rect(0,653,1280,20,chrome(653,20))
  for(let y=675;y<=720;y+=24)for(let x=0;x<=1280;x+=24)
    rect(x,y,24,24,((x+y-675)/24)%2?'#512538':'#ffe6b5')
  // Cups, a caddy, napkins and squeeze bottles on the counter.
  box(26,592,208,55,6,'#361230')
  for(let i=0;i<5;i++){
    const x=48+41*i,f=['#f7bf26','#ec2f35','#ffedc1'][i%3]
    box(x-18,576,36,61,9,f);rect(x-10,568,20,10,'#461930')
    poly(f,x-7,568,x-2,551,x+2,551,x+7,568)
    rect(x-14,588,4,30,'#ffffff55')
  }
  box(24,618,210,31,6,chrome(618,31))
  for(const x of [277,1154,1210]){
    poly('#fff8d2',x-27,582,x+27,582,x+19,644,x-19,644)
    for(let i=-1;i<=1;i++)poly('#d43836',x-4+i*17,582,x+4+i*17,582,x+4+i*13,644,x-4+i*13,644)
    line(x+3,580,x+11,554,6,'#dd122e')
    box(x-28,579,56,8,4,'#f8f0cb')
  }
}

const painters={fruitcake:cabaret,hotdogs:diner,lasers:club,stack:depot}

export function setPiece(g,id,t){
  const c=g.ctx
  let plate=plates.get(c)
  // Gameplay stretches from 1280x720 logical pixels. Small previews never
  // allocate a full-size scene. A tour can only keep one of these per canvas.
  const width=Math.min(1280,c.canvas.width)
  const ready=document.fonts.check('24px Anton')
  if(!plate||plate.id!==id||plate.image.width!==width||plate.ready!==ready){
    const image=plate?.image||document.createElement('canvas')
    image.width=width
    image.height=Math.round(width*9/16)
    const ctx=image.getContext('2d')
    ctx.scale(width/1280,image.height/720)
    painters[id](tools(ctx))
    plate={id,image,ready,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches}
    plates.set(c,plate)
  }
  c.drawImage(plate.image,0,0,1280,720)
  if(plate.reduce)return
  c.save()
  if(id==='lasers'){
    for(let i=0;i<2;i++){
      const x=230+i*820
      const y=346+105*Math.sin(t*1.5+i)
      const tx=x+(1-i*2)*(160+124*Math.cos(t*1.4))
      const g=c.createLinearGradient(x,115,tx,y)
      g.addColorStop(0,'#84f6ff38');g.addColorStop(1,'#659eff00')
      c.fillStyle=g;c.beginPath();c.moveTo(x-12,110);c.lineTo(x+12,110)
      c.lineTo(tx+105,y);c.lineTo(tx-105,y);c.closePath();c.fill()
    }
  }else if(id==='fruitcake'||id==='stack'){
    c.fillStyle='#ffe6a77a'
    for(let i=0;i<40;i++){
      const x=165+(i*113)%952+Math.sin(t+i)*7
      c.fillRect(x,115+(i*101+t*13)%416,2,2)
    }
  }else{
    c.strokeStyle='#ffffff66';c.lineWidth=2.5
    for(let i=0;i<6;i++){
      const x=117+199*i,y=213
      const dx=Math.sin(t*2+i)*11
      c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+dx,y-7,x-dx,y-16,x+dx,y-25);c.stroke()
    }
  }
  c.restore()
}
