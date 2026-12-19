// Neon comedy district: the hand-inked night city for the top-down shooter.
//
// Everything is painted with Canvas2D, no image assets. The caller hands us a
// context that is already translated and zoomed; world (x,y) lands on screen
// at (x, y*K). Buildings rise WALL px above their footprint with the front
// face on the south edge.
//
// Static paint is cached: the ground as lazily painted tiles covering only the
// view, each building and obstacle as one sprite. Flicker, chase bulbs, fans,
// steam and wet reflections are drawn live on top so the cache never churns.

const K=.74,WALL=130,TAU=Math.PI*2,INK='#0b0912'
const DISPLAY='900 $px Impact,"Arial Black","Helvetica Neue",sans-serif'
const SCRIPT='italic 700 $px "Segoe Script","Brush Script MT","Snell Roundhand",cursive'
const DECO='700 $px "Century Gothic",Futura,"Trebuchet MS",sans-serif'
const SMALL='800 $px "Arial Narrow","Helvetica Neue",Arial,sans-serif'

// ---------------------------------------------------------------- utilities
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hash(x,y){let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);h=Math.imul(h^h>>>13,1274126177);return(h^h>>>16)>>>0}
const hex=c=>{const n=parseInt(c.slice(1),16);return[n>>16,n>>8&255,n&255]}
const rgba=(c,a)=>{const[r,g,b]=hex(c);return`rgba(${r},${g},${b},${a})`}
const mix=(a,b,t)=>{const A=hex(a),B=hex(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')}
const dark=(c,t)=>mix(c,'#05040a',t),lite=(c,t)=>mix(c,'#ffffff',t)

let S=1          // pixel scale of the sprite being painted (for shadowBlur)
let R=Math.random // seeded generator of the sprite being painted
function make(w,h,scale,paint){
  const cv=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(1,1)
  cv.width=Math.max(1,Math.ceil(w*scale));cv.height=Math.max(1,Math.ceil(h*scale))
  const g=cv.getContext('2d');g.scale(scale,scale)
  const prev=S;S=scale;paint(g);S=prev
  return cv
}
function lin(g,x0,y0,x1,y1,stops){const l=g.createLinearGradient(x0,y0,x1,y1);for(let i=0;i<stops.length;i+=2)l.addColorStop(stops[i],stops[i+1]);return l}
function rad(g,x,y,r,stops){const l=g.createRadialGradient(x,y,0,x,y,r);for(let i=0;i<stops.length;i+=2)l.addColorStop(stops[i],stops[i+1]);return l}
function rr(g,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r)}
function poly(g,...p){g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath()}
function dot(g,x,y,rx,ry=rx){g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU)}
function line(g,x0,y0,x1,y1){g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke()}

// A slightly unsteady pen line, so outlines read as drawn rather than plotted.
function ink(g,pts,width=2,close=true,color=INK){
  const n=pts.length/2;g.beginPath()
  for(let i=0;i<(close?n:n-1);i++){
    const x0=pts[i*2],y0=pts[i*2+1],x1=pts[(i+1)%n*2],y1=pts[(i+1)%n*2+1]
    const k=Math.max(1,Math.round(Math.hypot(x1-x0,y1-y0)/26))
    if(!i)g.moveTo(x0,y0)
    for(let j=1;j<=k;j++){const f=j/k,e=j<k?.9:0;g.lineTo(x0+(x1-x0)*f+(R()-.5)*e,y0+(y1-y0)*f+(R()-.5)*e)}
  }
  if(close)g.closePath()
  g.strokeStyle=color;g.lineWidth=width;g.lineJoin=g.lineCap='round';g.stroke()
}
const inkRect=(g,x,y,w,h,width)=>ink(g,[x,y,x+w,y,x+w,y+h,x,y+h],width)

// Soft round light, shared by every glow in the scene.
const glows=new Map()
function glow(color){
  let s=glows.get(color)
  if(!s){s=make(64,64,1,g=>{g.fillStyle=rad(g,32,32,32,[0,rgba(color,.95),.3,rgba(color,.42),.65,rgba(color,.1),1,rgba(color,0)]);g.fillRect(0,0,64,64)});glows.set(color,s)}
  return s
}
function light(c,color,x,y,rx,ry,a){if(a<=0)return;c.globalAlpha=Math.min(1,a);c.drawImage(glow(color),x-rx,y-ry,rx*2,ry*2)}
function wash(g,color,x,y,rx,ry,a){g.save();g.globalCompositeOperation='lighter';light(g,color,x,y,rx,ry,a);g.restore()}

// Neon tubing: backing shadow, bloom, saturated tube, hot core.
function tube(g,color,width,draw){
  g.save();g.lineJoin=g.lineCap='round'
  g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=width+1.4;g.translate(1.4,2);draw();g.translate(-1.4,-2)
  g.shadowColor=color;g.shadowBlur=16*S;g.strokeStyle=color;g.lineWidth=width;draw()
  g.shadowBlur=6*S;draw()
  g.shadowBlur=0;g.strokeStyle=lite(color,.78);g.lineWidth=Math.max(.7,width*.42);draw()
  g.restore()
}
function neonText(g,text,x,y,size,font,color,maxW,width=2.2){
  g.save();g.textAlign='center';g.textBaseline='middle'
  let s=size;g.font=font.replace('$',s)
  while(maxW&&g.measureText(text).width>maxW&&s>8)g.font=font.replace('$',--s)
  g.fillStyle=rgba(color,.14);g.fillText(text,x,y)
  tube(g,color,width,()=>g.strokeText(text,x,y))
  g.restore();return s
}
function neonPath(g,color,width,path){tube(g,color,width,()=>{g.beginPath();path(g);g.stroke()})}
function label(g,text,x,y,size,color,font=SMALL,maxW){
  g.save();g.textAlign='center';g.textBaseline='middle';let s=size;g.font=font.replace('$',s)
  while(maxW&&g.measureText(text).width>maxW&&s>5)g.font=font.replace('$',--s)
  g.fillStyle=color;g.fillText(text,x,y);g.restore()
}

// ---------------------------------------------------------------- materials
function brick(g,x,y,w,h,base){
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip()
  g.fillStyle=dark(base,.5);g.fillRect(x,y,w,h)
  const lo=dark(base,.3),hi=lite(base,.12)
  for(let r=0,yy=y;yy<y+h;yy+=7,r++)for(let xx=x-(r&1?8.5:0);xx<x+w;xx+=17){
    g.fillStyle=mix(lo,hi,R());g.fillRect(xx+.6,yy+.6,15.8,5.8)
    if(R()<.3){g.fillStyle='rgba(255,255,255,.07)';g.fillRect(xx+.6,yy+.6,15.8,1)}
  }
  g.restore()
}
function stucco(g,x,y,w,h,base){
  g.fillStyle=lin(g,x,y,x+w,y,[0,dark(base,.08),.5,base,1,dark(base,.12)]);g.fillRect(x,y,w,h)
  for(let i=0;i<w*h/45;i++){g.fillStyle=R()<.5?'rgba(255,255,255,.05)':'rgba(0,0,0,.1)';g.fillRect(x+R()*w,y+R()*h,1+R()*2.6,1+R()*1.4)}
}
function tiled(g,x,y,w,h,base){
  g.fillStyle=dark(base,.45);g.fillRect(x,y,w,h)
  for(let yy=y;yy<y+h;yy+=13)for(let xx=x;xx<x+w;xx+=13){
    g.fillStyle=mix(dark(base,.2),lite(base,.14),R());g.fillRect(xx+.7,yy+.7,11.6,11.6)
    g.fillStyle='rgba(255,255,255,.1)';g.fillRect(xx+1.4,yy+1.4,7,1.2)
  }
}
function steel(g,x,y,w,h,base){
  for(let yy=y;yy<y+h;yy+=16){g.fillStyle=lin(g,0,yy,0,yy+16,[0,lite(base,.25),.35,base,1,dark(base,.4)]);g.fillRect(x,yy,w,16)}
  g.fillStyle='rgba(0,0,0,.3)';for(let xx=x+26;xx<x+w;xx+=52)g.fillRect(xx,y,1.2,h)
  g.fillStyle='rgba(255,255,255,.3)';for(let yy=y+8;yy<y+h;yy+=16)for(let xx=x+6;xx<x+w;xx+=52){dot(g,xx,yy,1);g.fill()}
}
function stone(g,x,y,w,h,base){
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle=dark(base,.62);g.fillRect(x,y,w,h)
  for(let yy=y;yy<y+h;){
    const rh=13+R()*10
    for(let xx=x-R()*18;xx<x+w;){
      const bw=18+R()*30,c=mix(dark(base,.3),lite(base,.1),R())
      g.fillStyle=c;rr(g,xx+1,yy+1,bw-2,rh-2,3+R()*4);g.fill()
      g.fillStyle='rgba(255,255,255,.08)';rr(g,xx+2.5,yy+2,bw-7,2,1);g.fill()
      if(R()<.25){g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=.8;line(g,xx+bw*.3,yy+2,xx+bw*(.3+R()*.3),yy+rh-2)}
      xx+=bw
    }
    yy+=rh
  }
  g.restore()
}
function deco(g,x,y,w,h,base){
  g.fillStyle=lin(g,0,y,0,y+h,[0,lite(base,.1),1,dark(base,.25)]);g.fillRect(x,y,w,h)
  const n=Math.max(4,Math.round(w/58)),step=w/n
  for(let i=0;i<=n;i++){
    const xx=x+i*step-6
    g.fillStyle=lin(g,xx,0,xx+12,0,[0,dark(base,.3),.3,lite(base,.3),.5,lite(base,.14),1,dark(base,.4)]);g.fillRect(xx,y,12,h)
  }
}
function slat(g,x,y,w,h,base){
  g.fillStyle='#1c1e27';g.fillRect(x,y,w,h)
  for(let xx=x+1;xx<x+w;xx+=7){g.fillStyle=mix(dark(base,.25),lite(base,.08),R());g.fillRect(xx,y,5,h)}
}
const MATERIAL={brick,stucco,tile:tiled,steel,stone,deco,slat}
// Rain streaks under the cornice and splash-back grime along the pavement.
function weather(g,x,y,w,h){
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip()
  for(let i=0;i<w/26;i++){const xx=x+R()*w,len=18+R()*70,ww=2+R()*7;g.fillStyle=lin(g,0,y,0,y+len,[0,'rgba(0,0,0,.34)',1,'rgba(0,0,0,0)']);g.fillRect(xx,y,ww,len)}
  g.fillStyle=lin(g,0,y+h-22,0,y+h,[0,'rgba(0,0,0,0)',1,'rgba(0,0,0,.45)']);g.fillRect(x,y+h-22,w,22)
  g.fillStyle=lin(g,0,y,0,y+h,[0,'rgba(6,5,20,.56)',.5,'rgba(6,5,20,.3)',1,'rgba(6,5,20,.44)']);g.fillRect(x,y,w,h)
  g.restore()
}

// ---------------------------------------------------------------- fittings
function pane(g,x,y,w,h,warm,inside){
  g.fillStyle=INK;g.fillRect(x-3,y-3,w+6,h+6)
  g.fillStyle=lin(g,0,y,0,y+h,[0,lite(warm,.3),.55,warm,1,dark(warm,.5)]);g.fillRect(x,y,w,h)
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip()
  if(inside)inside()
  g.fillStyle='rgba(255,255,255,.1)';poly(g,x+w*.12,y,x+w*.3,y,x+w*.12,y+h,x-w*.06,y+h);g.fill()
  poly(g,x+w*.36,y,x+w*.42,y,x+w*.24,y+h,x+w*.18,y+h);g.fill()
  g.restore()
  g.strokeStyle='rgba(10,8,16,.85)';g.lineWidth=1.6
  for(let xx=x+Math.min(46,w/2);xx<x+w-8;xx+=46)line(g,xx,y,xx,y+h)
  wash(g,warm,x+w/2,y+h/2,w*.75,h*1.1,.22)
}
function door(g,x,y,w,h,color,warm,twin){
  g.fillStyle=INK;g.fillRect(x-3,y-3,w+6,h+3)
  g.fillStyle=lin(g,x,0,x+w,0,[0,dark(color,.2),.5,lite(color,.1),1,dark(color,.3)]);g.fillRect(x,y,w,h)
  const n=twin?2:1,dw=w/n
  for(let i=0;i<n;i++){
    const dx=x+i*dw
    g.fillStyle=lin(g,0,y,0,y+h,[0,lite(warm,.35),1,dark(warm,.35)]);rr(g,dx+4,y+5,dw-8,h*.55,2);g.fill()
    g.fillStyle='rgba(255,255,255,.14)';poly(g,dx+5,y+6,dx+dw*.45,y+6,dx+5,y+h*.4);g.fill()
    g.fillStyle='#e9c46a';g.fillRect(i||!twin?dx+5:dx+dw-8,y+h*.52,3,h*.16)
    g.strokeStyle=INK;g.lineWidth=1.4;g.strokeRect(dx,y,dw,h)
  }
  g.fillStyle='#3d4050';g.fillRect(x-6,y+h,w+12,4);g.fillStyle='rgba(255,255,255,.2)';g.fillRect(x-6,y+h,w+12,1)
  wash(g,warm,x+w/2,y+h*.45,w,h*.8,.3)
}
function awning(g,x,y,w,d,c1,c2,text){
  g.fillStyle=lin(g,0,y+d,0,y+d+16,[0,'rgba(0,0,0,.5)',1,'rgba(0,0,0,0)']);g.fillRect(x-4,y+d,w+8,16)
  g.save();poly(g,x,y,x+w,y,x+w+6,y+d,x-6,y+d);g.clip()
  for(let i=0,xx=x-8;xx<x+w+8;xx+=13,i++){g.fillStyle=i&1?c1:c2;poly(g,xx,y,xx+13,y,xx+13+(xx+13-x-w/2)*.05,y+d,xx+(xx-x-w/2)*.05,y+d);g.fill()}
  g.fillStyle=lin(g,0,y,0,y+d,[0,'rgba(0,0,0,.35)',.4,'rgba(0,0,0,0)',1,'rgba(255,255,255,.12)']);g.fillRect(x-8,y,w+16,d)
  g.restore()
  g.fillStyle=dark(c1,.2);g.beginPath();g.moveTo(x-6,y+d)
  for(let xx=x-6;xx<x+w+6;xx+=9)g.quadraticCurveTo(xx+4.5,y+d+11,Math.min(xx+9,x+w+6),y+d)
  g.closePath();g.fill();g.strokeStyle=INK;g.lineWidth=1.3;g.stroke()
  if(text)label(g,text,x+w/2,y+d-5.5,8,'#fff6dc',SMALL,w-14)
  ink(g,[x,y,x+w,y,x+w+6,y+d,x-6,y+d],1.8)
}
function poster(g,x,y,w,h,c,head=true){
  g.fillStyle='#caa65a';g.fillRect(x-2,y-2,w+4,h+4);g.fillStyle=lin(g,0,y,0,y+h,[0,lite(c,.35),1,dark(c,.35)]);g.fillRect(x,y,w,h)
  g.fillStyle='rgba(8,6,14,.82)'
  if(head){dot(g,x+w/2,y+h*.38,w*.2);g.fill();dot(g,x+w/2,y+h*.8,w*.36,h*.26);g.fill()}
  g.fillStyle='rgba(255,246,220,.85)';g.fillRect(x+3,y+h-8,w-6,2);g.fillRect(x+5,y+h-4.5,w-10,1.4)
  g.strokeStyle=INK;g.lineWidth=1.2;g.strokeRect(x-2,y-2,w+4,h+4)
  g.fillStyle='#22232c';g.fillRect(x+w/2-4,y-7,8,4);wash(g,'#ffe2a6',x+w/2,y+2,w*.9,h*.55,.4)
}
function sconce(g,x,y,color){
  g.fillStyle='#1a1a22';rr(g,x-3,y-6,6,12,2);g.fill();g.fillStyle=lite(color,.6);rr(g,x-2,y-4,4,8,1.5);g.fill()
  wash(g,color,x,y,26,34,.6)
}
function crowd(g,x,y,w,h){
  g.fillStyle='rgba(10,7,14,.86)'
  for(let xx=x+6+R()*6;xx<x+w-4;xx+=11+R()*8){const hh=h*(.34+R()*.2);dot(g,xx,y+h-hh,4.2);g.fill();rr(g,xx-6.5,y+h-hh+3,13,hh,[6,6,0,0]);g.fill()}
}
function mic(g,x,y,s,color){
  g.strokeStyle=color;g.lineWidth=1.6*s;g.lineCap='round';line(g,x,y,x,y-30*s);line(g,x-7*s,y,x+7*s,y)
  g.fillStyle=color;rr(g,x-3*s,y-39*s,6*s,10*s,3*s);g.fill()
}
// What each shop keeps behind its glass.
function display(g,kind,x,y,w,h,st){
  const b=y+h
  if(kind==='SLICE'){
    g.fillStyle='#2b1a12';g.fillRect(x,b-16,w,16)
    for(let xx=x+14;xx<x+w-10;xx+=30){g.fillStyle='#e9b44c';dot(g,xx,b-17,11,3.6);g.fill();g.fillStyle='#c0392b';dot(g,xx,b-17.6,8.5,2.5);g.fill();g.fillStyle='#f6e3a1';for(let k=0;k<3;k++){dot(g,xx-5+k*5,b-17.8,1.2,.7);g.fill()}}
    g.fillStyle='#16161c';g.fillRect(x+w*.1,y+6,w*.5,15);label(g,'SLICE 1.50  ·  PIE 14  ·  KNOTS 3',x+w*.35,y+13.5,6,'#ffe9a8',SMALL,w*.46)
  }else if(kind==='PAWN'){
    for(let i=0,xx=x+16;xx<x+w-12;xx+=27,i++){
      g.save();g.translate(xx,b-4);g.rotate(-.12+R()*.24);g.fillStyle=['#b5462f','#2f6db5','#d9a441','#7b4bb0'][i%4]
      dot(g,0,-10,7.5,9);g.fill();dot(g,0,-21,5,5.5);g.fill();g.fillStyle='#3a2a1c';g.fillRect(-1.5,-48,3,26);g.fillRect(-3,-53,6,6);g.fillStyle='#111';dot(g,0,-12,2.4);g.fill();g.restore()
    }
    g.fillStyle='#1b1b22';g.fillRect(x,y+h*.36,w,2)
  }else if(kind==='LIQUOR'){
    for(let r=0;r<3;r++){const yy=y+10+r*(h-14)/3+(h-14)/3;g.fillStyle='#2a1d14';g.fillRect(x,yy,w,2.4)
      for(let xx=x+5;xx<x+w-4;xx+=7.5){const bh=10+R()*8;g.fillStyle=['#3fae6b','#c98a2b','#b23a48','#d8d2c0','#4a8fd0'][R()*5|0];rr(g,xx,yy-bh,4.6,bh,[2,2,0,0]);g.fill();g.fillStyle='rgba(255,255,255,.4)';g.fillRect(xx+.8,yy-bh+2,1,bh-4)}}
  }else if(kind==='WASH-O-MAT'){
    g.fillStyle='#cfd6e2';g.fillRect(x,b-40,w,40)
    for(let xx=x+20;xx<x+w-14;xx+=36){g.fillStyle='#8792a6';dot(g,xx,b-20,13.5);g.fill();g.fillStyle=rad(g,xx-3,b-23,13,[0,'#bfe9ff',.6,'#3a73a8',1,'#16263c']);dot(g,xx,b-20,10.5);g.fill();g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=1;g.beginPath();g.arc(xx,b-20,7,3.6,5);g.stroke();g.fillStyle='#e94f64';g.fillRect(xx-11,b-38,5,3)}
  }else if(kind==='DINER'){
    g.fillStyle='#7a1f2b';g.fillRect(x,b-18,w,18);g.fillStyle='#e8e2d4';g.fillRect(x,b-21,w,3.5)
    for(let xx=x+14;xx<x+w-8;xx+=24){g.fillStyle='#b8bfcc';g.fillRect(xx-1,b-12,2,12);g.fillStyle='#c0303f';dot(g,xx,b-13,7,3);g.fill()}
    for(let xx=x+26;xx<x+w-14;xx+=58){g.strokeStyle='#15131a';g.lineWidth=1;line(g,xx,y,xx,y+15);g.fillStyle='#ffe9b0';poly(g,xx-7,y+22,xx+7,y+22,xx+4,y+14,xx-4,y+14);g.fill();wash(g,'#ffdc8a',xx,y+26,20,20,.5)}
    crowd(g,x+w*.5,y+10,w*.4,h-30)
  }else if(kind==='INK'){
    for(let r=0;r<2;r++)for(let xx=x+8;xx<x+w-20;xx+=25){const yy=y+8+r*(h/2-4);g.fillStyle='#efe6d2';g.fillRect(xx,yy,19,h/2-14);g.strokeStyle=['#b23a48','#1d3557','#111','#2a7f62'][R()*4|0];g.lineWidth=1.3;g.beginPath();const cx=xx+9.5,cy=yy+(h/2-14)/2;for(let k=0;k<7;k++){const a=k*1.9+R(),rr2=2+R()*6;g.lineTo(cx+Math.cos(a)*rr2,cy+Math.sin(a)*rr2)}g.stroke()}
  }else if(kind==='VINYL'){
    for(let r=0;r<2;r++)for(let xx=x+7;xx<x+w-22;xx+=29){const yy=y+7+r*(h/2-2),s=h/2-12;g.fillStyle=['#e76f51','#2a9d8f','#e9c46a','#8d5fd3','#f1faee'][R()*5|0];g.fillRect(xx,yy,s,s);g.fillStyle='#0d0d12';dot(g,xx+s*.72,yy+s/2,s*.44);g.fill();g.fillStyle='#d62839';dot(g,xx+s*.72,yy+s/2,s*.13);g.fill()}
  }else{
    for(let k=0,xx=x+4;xx<x+w-20;xx+=25,k++){g.fillStyle='#6b4a2a';poly(g,xx,b-3,xx+22,b-3,xx+19,b-17,xx+3,b-17);g.fill();const col=['#f4a261','#e63946','#a7c957','#ffd166'][k%4];g.fillStyle=col;for(let j=0;j<6;j++){dot(g,xx+5+j%3*6,b-19-(j/3|0)*4.5,3.2);g.fill()}}
    for(let r=0;r<2;r++){const yy=y+14+r*16;g.fillStyle='#22202a';g.fillRect(x,yy,w,2);for(let xx=x+4;xx<x+w-4;xx+=6.5){g.fillStyle=['#e63946','#f1c453','#4ea8de','#80ed99','#f8f9fa'][R()*5|0];g.fillRect(xx,yy-8,5,8)}}
    // the bodega cat
    g.fillStyle='#15131a';dot(g,x+w-17,b-9,8,5.5);g.fill();dot(g,x+w-24,b-15,4);g.fill();poly(g,x+w-27.5,b-17,x+w-26.5,b-22,x+w-24,b-18);g.fill();poly(g,x+w-24,b-18,x+w-21.5,b-22,x+w-20.5,b-17);g.fill()
    g.fillStyle='#b8ff6a';dot(g,x+w-25.5,b-15.5,.9);g.fill();dot(g,x+w-22.5,b-15.5,.9);g.fill()
  }
}

// ---------------------------------------------------------------- rooftops
function unitShadow(g,x,y,w,d){g.fillStyle='rgba(0,0,0,.42)';rr(g,x+5,y+3,w+3,d+3,4);g.fill()}
function hvac(g,x,y,w,d,h,meta){
  unitShadow(g,x,y,w,d)
  g.fillStyle=lin(g,0,y+d-h,0,y+d,[0,'#6b7488',1,'#343a4b']);g.fillRect(x,y+d-h,w,h)
  g.strokeStyle='rgba(0,0,0,.5)';g.lineWidth=1;for(let i=4;i<h-1;i+=3.6)line(g,x+3,y+d-h+i,x+w-3,y+d-h+i)
  g.fillStyle=lin(g,x,y-h,x+w,y+d-h,[0,'#8e98ad',1,'#586176']);g.fillRect(x,y-h,w,d)
  g.fillStyle='rgba(255,255,255,.22)';g.fillRect(x,y-h,w,1.4)
  const fr=Math.min(w*.36,d*.5),fx=x+w/2,fy=y-h+d/2
  g.fillStyle='#0d0f16';dot(g,fx,fy,fr,fr*K);g.fill();g.strokeStyle='#a9b2c6';g.lineWidth=1.4;dot(g,fx,fy,fr,fr*K);g.stroke()
  g.strokeStyle='rgba(170,180,200,.4)';g.lineWidth=.8;dot(g,fx,fy,fr*.6,fr*.6*K);g.stroke()
  meta.fans.push({x:fx,y:fy,r:fr*.9,p:R()*6})
  g.fillStyle='#e9c46a';g.fillRect(x+3,y+d-h+2,7,3)
  inkRect(g,x,y-h,w,d+h,1.8);g.strokeStyle=INK;g.lineWidth=1.2;line(g,x,y+d-h,x+w,y+d-h)
}
function ductRun(g,x0,y0,x1,y1){
  g.lineCap='butt';g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=10;line(g,x0+4,y0+4,x1+4,y1+4)
  g.strokeStyle=INK;g.lineWidth=11;line(g,x0,y0,x1,y1);g.strokeStyle='#7c869a';g.lineWidth=8;line(g,x0,y0,x1,y1)
  g.strokeStyle='#b4bdcf';g.lineWidth=2;line(g,x0,y0-2,x1,y1-2)
  const n=Math.hypot(x1-x0,y1-y0)/14|0;g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=1
  for(let i=1;i<n;i++){const f=i/n,px=x0+(x1-x0)*f,py=y0+(y1-y0)*f;if(Math.abs(x1-x0)>Math.abs(y1-y0))line(g,px,py-4,px,py+4);else line(g,px-4,py,px+4,py)}
}
function stack(g,x,y,h,meta,steam){
  g.fillStyle='rgba(0,0,0,.4)';dot(g,x+5,y+2,6,3);g.fill()
  g.fillStyle=lin(g,x-4,0,x+4,0,[0,'#4a5163',.4,'#9aa4b8',1,'#3a4052']);g.fillRect(x-4,y-h,8,h)
  g.fillStyle='#2a2e3a';dot(g,x,y-h-2,7.5,3.4);g.fill();g.fillStyle='#8892a6';dot(g,x,y-h-4,7.5,3.2);g.fill()
  g.strokeStyle=INK;g.lineWidth=1.3;g.strokeRect(x-4,y-h,8,h);dot(g,x,y-h-4,7.5,3.2);g.stroke()
  if(steam)meta.steam.push({x,y:y-h-8,p:R()*9})
}
function skylight(g,x,y,w,d,color){
  g.fillStyle=INK;g.fillRect(x-3,y-6,w+6,d+8);g.fillStyle='#5d6678';g.fillRect(x-2,y-5,w+4,d+4)
  g.fillStyle=lin(g,x,y-3,x+w,y+d,[0,lite(color,.55),1,dark(color,.25)]);g.fillRect(x,y-3,w,d)
  g.strokeStyle='rgba(20,20,30,.8)';g.lineWidth=1.5;for(let xx=x+w/3;xx<x+w-2;xx+=w/3)line(g,xx,y-3,xx,y+d-3);line(g,x,y-3+d/2,x+w,y-3+d/2)
  g.fillStyle='rgba(255,255,255,.25)';poly(g,x+2,y-3,x+w*.3,y-3,x+2,y+d*.5);g.fill()
  wash(g,color,x+w/2,y+d/2-3,w*.95,d*1.3,.45)
}
function hut(g,x,y,w,d,h,color){
  unitShadow(g,x,y,w,d)
  g.fillStyle=lin(g,0,y+d-h,0,y+d,[0,'#4b4350',1,'#262230']);g.fillRect(x,y+d-h,w,h)
  g.fillStyle=lin(g,x,y-h,x+w,y+d-h,[0,'#5b5564',1,'#3a3542']);g.fillRect(x,y-h,w,d)
  g.fillStyle='#16141c';g.fillRect(x+w*.55,y+d-h+7,w*.3,h-7);g.fillStyle='#6b3b2a';g.fillRect(x+w*.55+1.5,y+d-h+8.5,w*.3-3,h-8.5)
  g.fillStyle=lite(color,.6);dot(g,x+w*.36,y+d-h+9,2.6);g.fill();wash(g,color,x+w*.36,y+d-h+16,22,24,.6)
  inkRect(g,x,y-h,w,d+h,1.8);g.strokeStyle=INK;g.lineWidth=1.2;line(g,x,y+d-h,x+w,y+d-h)
}
function waterTower(g,x,y){
  g.fillStyle='rgba(0,0,0,.42)';dot(g,x+10,y+3,30,10);g.fill()
  g.strokeStyle=INK;g.lineWidth=3.4;g.lineCap='round'
  for(const dx of[-19,19]){line(g,x+dx,y,x+dx*.8,y-32);line(g,x+dx*.5,y-8,x+dx*.42,y-36)}
  g.strokeStyle='#343846';g.lineWidth=1.6;for(const dx of[-19,19]){line(g,x+dx,y,x+dx*.8,y-32);line(g,x+dx*.5,y-8,x+dx*.42,y-36)}
  line(g,x-18,y-6,x+16,y-26);line(g,x+18,y-6,x-16,y-26)
  g.fillStyle=lin(g,x-23,0,x+23,0,[0,'#3a2418',.35,'#8a5a36',.6,'#6b4428',1,'#2c1a12']);g.beginPath();g.moveTo(x-23,y-70);g.lineTo(x-23,y-32);g.ellipse(x,y-32,23,7,0,Math.PI,0,true);g.lineTo(x+23,y-70);g.closePath();g.fill();g.strokeStyle=INK;g.lineWidth=1.8;g.stroke()
  g.strokeStyle='rgba(0,0,0,.32)';g.lineWidth=.9;for(let dx=-18;dx<=18;dx+=5.2)line(g,x+dx,y-70,x+dx,y-27)
  g.strokeStyle='#1b1c24';g.lineWidth=1.8;for(const yy of[-60,-46,-36]){g.beginPath();g.ellipse(x,y+yy,23,7,0,0,Math.PI);g.stroke()}
  g.fillStyle=lin(g,x-26,0,x+26,0,[0,'#2a2c38',.4,'#6a7086',1,'#22232e']);poly(g,x-26,y-70,x,y-94,x+26,y-70);g.fill()
  g.beginPath();g.ellipse(x,y-70,26,7.5,0,0,Math.PI);g.fill()
  g.strokeStyle=INK;g.lineWidth=1.8;g.beginPath();g.moveTo(x-26,y-70);g.lineTo(x,y-94);g.lineTo(x+26,y-70);g.ellipse(x,y-70,26,7.5,0,0,Math.PI);g.stroke()
}
function dish(g,x,y){
  g.fillStyle='rgba(0,0,0,.4)';dot(g,x+5,y+2,9,3.5);g.fill();g.strokeStyle=INK;g.lineWidth=3;line(g,x,y,x,y-13)
  g.fillStyle=lin(g,x-11,y-24,x+11,y-8,[0,'#d5dbe6',1,'#6c7488']);g.save();g.translate(x,y-17);g.rotate(-.5);dot(g,0,0,11.5,7.5);g.fill();g.strokeStyle=INK;g.lineWidth=1.5;g.stroke();g.fillStyle='rgba(0,0,0,.2)';dot(g,1,1,8,4.6);g.fill();g.restore()
  g.strokeStyle='#22232c';g.lineWidth=1.2;line(g,x-1,y-17,x+8,y-27);g.fillStyle='#22232c';dot(g,x+8,y-27,1.8);g.fill()
}
function billboard(g,x,y,w,h,st,head,sub){
  g.fillStyle='rgba(0,0,0,.42)';g.fillRect(x+6,y-1,w,8)
  g.strokeStyle=INK;g.lineWidth=3;for(let xx=x+10;xx<x+w;xx+=(w-20)/2)line(g,xx,y,xx,y-18)
  g.strokeStyle='#3a3e4c';g.lineWidth=1.4;for(let xx=x+10;xx<x+w-12;xx+=(w-20)/2){line(g,xx,y,xx+(w-20)/2,y-16);line(g,xx+(w-20)/2,y,xx,y-16)}
  const py=y-16-h
  g.fillStyle=INK;g.fillRect(x-3,py-3,w+6,h+6)
  g.fillStyle=lin(g,0,py,0,py+h,[0,dark(st.neon2,.5),1,dark(st.neon2,.15)]);g.fillRect(x,py,w,h)
  g.fillStyle=rgba(st.neon,.85);poly(g,x,py+h,x+w*.34,py+h,x+w*.2,py,x,py);g.fill()
  g.fillStyle='rgba(8,6,14,.9)';dot(g,x+w*.14,py+h*.42,h*.2);g.fill();dot(g,x+w*.14,py+h*.95,h*.33,h*.32);g.fill()
  g.save();g.beginPath();g.rect(x,py,w,h);g.clip();mic(g,x+w*.27,py+h+2,.9,'#0a0810');g.restore()
  label(g,head,x+w*.66,py+h*.4,h*.44,'#fff6dc',DISPLAY,w*.6);label(g,sub,x+w*.66,py+h*.78,h*.2,lite(st.neon2,.6),SMALL,w*.6)
  for(let xx=x+w*.2;xx<x+w;xx+=w*.3){g.fillStyle='#16161c';g.fillRect(xx-3,py+h+2,6,4);wash(g,'#fff1c4',xx,py+h-6,w*.2,h*.75,.42)}
  inkRect(g,x-3,py-3,w+6,h+6,1.6)
}
function stringLights(g,x0,y0,x1,y1,sag){
  const cols=['#ffd166','#ff6b9d','#5ff0e0','#fff3c4']
  g.strokeStyle='rgba(10,8,14,.9)';g.lineWidth=1;g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo((x0+x1)/2,(y0+y1)/2+sag*2,x1,y1);g.stroke()
  const n=Math.hypot(x1-x0,y1-y0)/13|0
  for(let i=1;i<n;i++){const f=i/n,x=x0+(x1-x0)*f,y=y0+(y1-y0)*f+sag*4*f*(1-f),c=cols[i%4];wash(g,c,x,y+2,9,9,.75);g.fillStyle=lite(c,.5);dot(g,x,y+2,1.6);g.fill()}
}
function umbrella(g,x,y,c){
  g.fillStyle='rgba(0,0,0,.4)';dot(g,x+5,y+2,17,6);g.fill();g.strokeStyle=INK;g.lineWidth=2;line(g,x,y,x,y-24)
  g.fillStyle='#3b2a20';dot(g,x,y,9,3.6);g.fill()
  for(let i=0;i<8;i++){g.fillStyle=i&1?c:'#f4ecd8';g.beginPath();g.moveTo(x,y-29);g.ellipse(x,y-22,19,8,0,i*TAU/8,(i+1)*TAU/8);g.closePath();g.fill()}
  g.strokeStyle=INK;g.lineWidth=1.4;dot(g,x,y-22,19,8);g.stroke()
}
// The saucer that parked on the Mothership and never left.
function saucer(g,x,y,meta){
  g.fillStyle='rgba(0,0,0,.45)';dot(g,x,y,54,17);g.fill()
  g.strokeStyle=rgba('#b56bff',.55);g.lineWidth=2;dot(g,x,y,62,20);g.stroke();g.setLineDash([5,6]);dot(g,x,y,48,15);g.stroke();g.setLineDash([])
  const top=y-58
  g.save();g.globalCompositeOperation='lighter';g.fillStyle=lin(g,0,top,0,y,[0,'rgba(120,240,255,.42)',1,'rgba(120,240,255,.05)']);poly(g,x-22,top+6,x+22,top+6,x+48,y+4,x-48,y+4);g.fill();g.restore()
  g.fillStyle=rad(g,x-10,top-22,26,[0,'#e6fdff',.5,'#5fd6ee',1,'#1d5d85']);g.beginPath();g.ellipse(x,top-8,25,21,0,Math.PI,0);g.fill();g.strokeStyle=INK;g.lineWidth=1.6;g.stroke()
  g.fillStyle='rgba(8,10,20,.8)';dot(g,x,top-15,6.5,7.5);g.fill();rr(g,x-8,top-10,16,6,3);g.fill()
  g.fillStyle='#b8ff6a';dot(g,x-2.6,top-16,1.5,2.2);g.fill();dot(g,x+2.6,top-16,1.5,2.2);g.fill()
  g.fillStyle=lin(g,0,top-12,0,top+12,[0,'#dfe5f2',.45,'#8e97ad',.55,'#474e62',1,'#1d2130']);dot(g,x,top,66,13.5);g.fill();g.strokeStyle=INK;g.lineWidth=2;g.stroke()
  g.fillStyle='rgba(255,255,255,.5)';dot(g,x-18,top-6,30,2.4);g.fill()
  g.fillStyle='#12131c';dot(g,x,top+6,30,5);g.fill();wash(g,'#7df3ff',x,top+8,40,14,.8)
  meta.ufo={x,y:top,rx:57,ry:8.5,gy:y}
}

// ---------------------------------------------------------------- the clubs
const CLUBS={
  store:{name:'The Store',neon:'#ff2d55',neon2:'#ffd23f',wall:'stucco',base:'#17161c',trim:'#7d0f22',face:storeFace,
    top(g,w,hk,items,meta,st){items.push({y:hk*.5,draw:()=>billboard(g,w*.5-80,hk*.5,160,46,st,'TONIGHT','POTLUCK · NO REFUNDS')})}},
  cellar:{name:'CELLAR',neon:'#ffb52e',neon2:'#ff4d3a',wall:'brick',base:'#7a3a2c',trim:'#3a2a26',face:cellarFace,
    top(g,w,hk,items,meta){items.push({y:hk*.34,draw:()=>waterTower(g,w*.76,hk*.34)});items.push({y:hk*.5,draw:()=>{stack(g,w*.16,hk*.5,26,meta,true);stack(g,w*.16+17,hk*.5+5,18,meta)}})}},
  stand:{name:'THE STAND',neon:'#27e0d0',neon2:'#ff5fa8',wall:'slat',base:'#6b4a33',trim:'#22242e',face:standFace,
    top(g,w,hk,items,meta){
      items.push({y:hk-34,draw:()=>{g.fillStyle='rgba(120,86,56,.55)';g.fillRect(w*.42,hk*.5,w*.52,hk*.5-10);g.strokeStyle='rgba(0,0,0,.3)';g.lineWidth=1;for(let yy=hk*.5+7;yy<hk-10;yy+=7)line(g,w*.42,yy,w*.94,yy)
        umbrella(g,w*.55,hk-26,'#27e0d0');umbrella(g,w*.8,hk-22,'#ff5fa8');stringLights(g,w*.42,hk*.5-22,w*.94,hk*.5-22,5);stringLights(g,w*.42,hk*.5-22,w*.7,hk-40,6);stringLights(g,w*.94,hk*.5-22,w*.7,hk-40,6)}})
      items.push({y:hk*.3,draw:()=>stack(g,w*.14,hk*.3,30,meta,true)})}},
  cave:{name:'THE CAVE',neon:'#6dff5a',neon2:'#35c8ff',wall:'stone',base:'#4a505e',trim:'#2c3038',face:caveFace,
    top(g,w,hk,items,meta){items.push({y:0,draw:()=>{for(let i=0;i<w*hk/2600;i++){g.fillStyle=`rgba(${50+R()*40|0},${110+R()*60|0},${50+R()*30|0},${.14+R()*.2})`;dot(g,10+R()*(w-20),10+R()*(hk-20),6+R()*22,4+R()*10);g.fill()}}});items.push({y:hk*.4,draw:()=>dish(g,w*.8,hk*.4)})}},
  mothership:{name:'MOTHERSHIP',neon:'#b56bff',neon2:'#39f0ff',wall:'deco',base:'#231f48',trim:'#8f9ab8',face:mothershipFace,
    top(g,w,hk,items,meta){items.push({y:hk*.56,draw:()=>saucer(g,w*.5,hk*.56,meta)});items.push({y:hk*.3,draw:()=>dish(g,w*.12,hk*.3)})}}
}
const SHOPS=[
  {name:'SLICE',sub:'HOT PIES',neon:'#ff7a2e',neon2:'#5dff8a',wall:'brick',base:'#6b2f2a',trim:'#d9c7a3',glass:'#f0b65a',aw:['#c1272d','#f4ecd8']},
  {name:'PAWN',sub:'WE BUY GOLD',neon:'#ffe14a',neon2:'#ff3d6e',wall:'stucco',base:'#3c4a5c',trim:'#8a93a3',glass:'#d6b46a'},
  {name:'LIQUOR',sub:'COLD BEER',neon:'#ff3d6e',neon2:'#4ad8ff',wall:'tile',base:'#2d6a62',trim:'#e8e2d4',glass:'#e7c98a'},
  {name:'WASH-O-MAT',sub:'OPEN 24H',neon:'#4ad8ff',neon2:'#fff3b0',wall:'stucco',base:'#5a4a6e',trim:'#c9c0dd',glass:'#bfe6f5'},
  {name:'DINER',sub:'PIE · COFFEE',neon:'#ff5fa8',neon2:'#5ff0e0',wall:'steel',base:'#8a97a8',trim:'#c0303f',glass:'#f2c979',aw:['#c0303f','#f4ecd8']},
  {name:'INK',sub:'TATTOO',neon:'#c56bff',neon2:'#ff4d3a',wall:'brick',base:'#34343e',trim:'#16161c',glass:'#d9c7b0'},
  {name:'VINYL',sub:'RECORDS',neon:'#5dff8a',neon2:'#ffd23f',wall:'stucco',base:'#6e3d5a',trim:'#f0c05a',glass:'#e8b98a',aw:['#2a9d8f','#f4ecd8']},
  {name:'BODEGA',sub:'DELI · ATM',neon:'#ffd23f',neon2:'#ff4d3a',wall:'brick',base:'#7a4a2c',trim:'#2f6b3a',glass:'#f4d58a',aw:['#2f6b3a','#f1c453']}
]
for(const s of SHOPS)s.face=shopFace
const styleOf=b=>b.kind==='club'?CLUBS[b.club]||CLUBS.store:SHOPS[hash(b.x,b.y)%SHOPS.length]

function faceWash(g,w,hk,H,color,x,y,rx,ry,a){g.save();g.beginPath();g.rect(0,hk,w,H);g.clip();wash(g,color,x,y,rx,ry,a);g.restore()}

function shopFace(g,w,hk,H,st,meta){
  const gy=hk+H,cx=w/2
  g.fillStyle=dark(st.trim,.35);g.fillRect(-3,hk-2,w+6,12);g.fillStyle=st.trim;g.fillRect(-3,hk-2,w+6,3.5)
  g.fillStyle='rgba(0,0,0,.4)';for(let x=3;x<w-5;x+=9)g.fillRect(x,hk+10,5,4)
  ink(g,[-3,hk-2,w+3,hk-2,w+3,hk+10,-3,hk+10],1.6)
  const sy=hk+18,sh=34,sw=Math.min(w*.84,330),sx=cx-sw/2
  faceWash(g,w,hk,H,st.neon,cx,sy+sh/2,sw*.7,80,.5)
  g.fillStyle='#0c0b12';rr(g,sx,sy,sw,sh,4);g.fill();g.strokeStyle=dark(st.trim,.25);g.lineWidth=2.4;g.stroke();g.strokeStyle=INK;g.lineWidth=1;rr(g,sx-1.5,sy-1.5,sw+3,sh+3,5);g.stroke()
  neonText(g,st.name,cx,sy+sh/2+1.5,28,DISPLAY,st.neon,sw-26)
  meta.sign={x:cx,y:sy+sh/2,rx:sw*.62,ry:54}
  const top=hk+62,bot=gy-9,wh=bot-top,dw=38,dx=w*(.32+R()*.36)-dw/2
  g.fillStyle=dark(st.trim,.5);g.fillRect(0,bot,w,9);g.fillStyle='rgba(255,255,255,.1)';g.fillRect(0,bot,w,1.2)
  const panes=[[w*.05,dx-13],[dx+dw+13,w*.95]]
  for(const[x0,x1]of panes)if(x1-x0>34)pane(g,x0,top,x1-x0,wh,st.glass,()=>display(g,st.name,x0,top,x1-x0,wh,st))
  const big=panes[0][1]-panes[0][0]>panes[1][1]-panes[1][0]?panes[0]:panes[1]
  {const bx=(big[0]+big[1])/2,bw=Math.min(big[1]-big[0]-10,st.sub.length*9.5+18);g.fillStyle='rgba(8,7,14,.86)';rr(g,bx-bw/2,top+wh*.36-10,bw,20,4);g.fill();g.strokeStyle=INK;g.lineWidth=1.2;g.stroke();neonText(g,st.sub,bx,top+wh*.36+.5,13,DECO,st.neon2,bw-12,1.5)}
  door(g,dx,top-4,dw,bot-top+9,dark(st.base,.3),st.glass)
  neonText(g,'OPEN',dx+dw/2,top+8,8,SMALL,st.neon2,dw-8,1.1)
  if(st.aw)awning(g,w*.03,top-12,w*.94,13,st.aw[0],st.aw[1])
  // gooseneck lamps over the sign
  for(let x=sx+24;x<sx+sw-10;x+=(sw-48)/2){g.strokeStyle=INK;g.lineWidth=1.6;g.beginPath();g.moveTo(x,hk+10);g.quadraticCurveTo(x+7,hk+11,x+6,sy-1);g.stroke();g.fillStyle='#2a2c38';poly(g,x+1,sy+2,x+11,sy+2,x+8,sy-3,x+4,sy-3);g.fill()}
  // street furniture pinned to the wall
  const side=dx>w/2?w*.05+8:w*.95-16
  g.fillStyle='#b23a2e';rr(g,side,gy-25,9,17,2);g.fill();g.fillStyle='#e8d9b8';g.fillRect(side+1.5,gy-22,6,5);ink(g,[side,gy-25,side+9,gy-25,side+9,gy-8,side,gy-8],1.2)
}

function storeFace(g,w,hk,H,st,meta){
  const gy=hk+H,cx=w/2
  // every comic who passed through signed the wall
  g.save();g.beginPath();g.rect(0,hk,w,H);g.clip();g.lineCap='round'
  for(let i=0;i<w/3.4;i++){
    const x=R()*w,y=hk+7+R()*(H-16),n=3+R()*5|0;g.strokeStyle=`rgba(238,232,218,${.14+R()*.36})`;g.lineWidth=.6+R()*.7;g.beginPath();g.moveTo(x,y);let px=x
    for(let j=0;j<n;j++){const nx=px+3+R()*7;g.quadraticCurveTo(px+1+R()*3,y+(R()-.5)*11,nx,y+(R()-.5)*6);px=nx}
    g.stroke()
  }
  g.restore()
  faceWash(g,w,hk,H,st.neon,cx,hk+32,w*.5,84,.6)
  neonText(g,st.name,cx,hk+31,50,SCRIPT,st.neon,w*.6,2.5)
  neonPath(g,st.neon2,2,p=>{p.moveTo(cx-w*.27,hk+56);p.quadraticCurveTo(cx,hk+47,cx+w*.28,hk+53);p.lineTo(cx+w*.24,hk+58)})
  for(const sx of[cx-w*.38,cx+w*.38])neonPath(g,st.neon2,1.6,p=>{for(let i=0;i<5;i++){const a=-Math.PI/2+i*TAU*2/5;p[i?'lineTo':'moveTo'](sx+Math.cos(a)*11,hk+30+Math.sin(a)*11)}p.closePath()})
  meta.sign={x:cx,y:hk+34,rx:w*.46,ry:60}
  // the long canopy
  const cy=hk+66,cw=w*.72,x0=cx-cw/2
  g.fillStyle=lin(g,0,cy,0,cy+12,[0,'#4a0a16','1','#8f1429']);poly(g,x0,cy,x0+cw,cy,x0+cw+9,cy+12,x0-9,cy+12);g.fill()
  g.fillStyle='#a3162e';g.fillRect(x0-9,cy+12,cw+18,11);g.fillStyle='#e9c46a';g.fillRect(x0-9,cy+12,cw+18,1.4);g.fillRect(x0-9,cy+21.6,cw+18,1.4)
  label(g,'★  LIVE COMEDY NIGHTLY  ★  TWO DRINK MINIMUM  ★',cx,cy+17.5,7,'#ffe9a8',SMALL,cw)
  ink(g,[x0,cy,x0+cw,cy,x0+cw+9,cy+12,x0+cw+9,cy+23,x0-9,cy+23,x0-9,cy+12],1.8)
  g.fillStyle=lin(g,0,cy+23,0,cy+40,[0,'rgba(0,0,0,.55)',1,'rgba(0,0,0,0)']);g.fillRect(x0-6,cy+23,cw+12,17)
  meta.bulbs.push({x0:x0-5,x1:x0+cw+5,y:cy+26,n:Math.round(cw/9)})
  const top=cy+30,dh=gy-top-4
  faceWash(g,w,hk,H,'#ffcf8a',cx,gy-14,cw*.6,46,.5)
  door(g,cx-27,top,54,dh,'#5a0d1a','#ffcf8a',true)
  for(const dx of[-13.5,13.5]){g.fillStyle=INK;dot(g,cx+dx,top+16,8);g.fill();g.fillStyle='#ffdf9e';dot(g,cx+dx,top+16,6);g.fill()}
  const cols=['#e76f51','#2a9d8f','#8d5fd3','#e9c46a','#d62839','#4ea8de']
  for(let i=0,x=x0+4;x<cx-58;x+=30,i++){poster(g,x,top+5,20,dh-16,cols[i%6]);poster(g,w-x-20,top+5,20,dh-16,cols[(i+3)%6])}
  // velvet rope
  for(const s of[-1,1]){
    const a=cx+s*40,b=cx+s*82
    g.strokeStyle='#8f1429';g.lineWidth=3;g.beginPath();g.moveTo(a,gy-13);g.quadraticCurveTo((a+b)/2,gy-3,b,gy-13);g.stroke()
    for(const x of[a,b]){g.fillStyle=lin(g,x-2,0,x+2,0,[0,'#8a6a1c',.5,'#ffe08a',1,'#6b4f12']);g.fillRect(x-1.6,gy-15,3.2,17);dot(g,x,gy-16,3);g.fill();dot(g,x,gy+2,5,2);g.fill()}
  }
  for(const x of[w*.06,w*.94])sconce(g,x,hk+92,st.neon)
}

function cellarFace(g,w,hk,H,st,meta){
  const gy=hk+H,cx=w/2
  g.fillStyle='#2b201c';g.fillRect(-2,hk-2,w+4,8);g.fillStyle='#57433a';g.fillRect(-2,hk-2,w+4,2.5)
  // walk-up windows over the club
  const n=Math.max(3,Math.round(w/92))
  for(let i=0;i<n;i++){
    const x=w*(i+.5)/n-15,y=hk+9,lit=R()<.55,c=lit?['#f2c46a','#e8a25a','#9fd0e8'][R()*3|0]:'#141a2a'
    g.fillStyle='#b7a58c';g.fillRect(x-5,y-5,40,4);g.fillRect(x-5,y+25,40,4)
    g.fillStyle=INK;g.fillRect(x-2,y-2,34,29);g.fillStyle=lin(g,0,y,0,y+25,[0,lite(c,.2),1,dark(c,.4)]);g.fillRect(x,y,30,25)
    if(lit){g.fillStyle='rgba(120,40,40,.5)';poly(g,x,y,x+9,y,x+3,y+25,x,y+25);g.fill();poly(g,x+30,y,x+21,y,x+27,y+25,x+30,y+25);g.fill();wash(g,c,x+15,y+13,28,26,.3)}
    else{g.fillStyle='rgba(120,150,220,.18)';poly(g,x,y,x+14,y,x,y+22);g.fill()}
    g.strokeStyle=INK;g.lineWidth=1.3;line(g,x,y+12.5,x+30,y+12.5);line(g,x+15,y,x+15,y+25)
    if(i===1){g.fillStyle='#8a92a2';g.fillRect(x+3,y+14,24,13);g.strokeStyle='rgba(0,0,0,.5)';g.lineWidth=.8;for(let yy=y+17;yy<y+26;yy+=3)line(g,x+5,yy,x+25,yy);inkRect(g,x+3,y+14,24,13,1.2)}
  }
  // neon and the arrow that sends you downstairs
  faceWash(g,w,hk,H,st.neon,cx,hk+54,w*.4,70,.6)
  g.fillStyle='rgba(8,6,10,.72)';rr(g,cx-w*.27,hk+40,w*.54,28,4);g.fill()
  neonText(g,st.name,cx-10,hk+55,27,DISPLAY,st.neon,w*.42,2.2)
  const ax=cx+w*.22
  neonPath(g,st.neon2,2,p=>{p.moveTo(ax,hk+44);p.lineTo(ax,hk+64);p.moveTo(ax-6,hk+58);p.lineTo(ax,hk+65);p.lineTo(ax+6,hk+58)})
  meta.sign={x:cx,y:hk+54,rx:w*.34,ry:48};meta.blink.push({x:ax,y:hk+56,r:22,c:st.neon2,rate:5})
  // the stairwell
  const sw=70,sx=cx-sw/2,sy=gy-42
  awning(g,sx-8,sy-17,sw+16,13,'#c8892a','#f4ecd8','COMEDY')
  g.fillStyle=INK;g.fillRect(sx-3,sy,sw+6,46)
  g.fillStyle=lin(g,0,sy,0,gy,[0,'#f0b65a',.5,'#7a3d1c',1,'#1a0d0a']);g.fillRect(sx,sy,sw,44)
  g.fillStyle='#7a1f1f';g.fillRect(cx-12,sy+2,24,24);g.fillStyle='#ffd98a';dot(g,cx,sy+10,4.5);g.fill();g.strokeStyle=INK;g.lineWidth=1.2;g.strokeRect(cx-12,sy+2,24,24)
  for(let i=0;i<5;i++){const yy=sy+25+i*4,ins=(4-i)*4;g.fillStyle=mix('#6a5a52','#17110f',i/5);g.fillRect(sx+ins,yy,sw-ins*2,4);g.fillStyle='rgba(255,220,160,.25)';g.fillRect(sx+ins,yy,sw-ins*2,.9)}
  wash(g,'#ffc470',cx,sy+14,50,40,.55)
  g.strokeStyle=INK;g.lineWidth=2.2;g.lineCap='round'
  for(const s of[-1,1]){const rx=cx+s*(sw/2+6);line(g,rx,gy+2,rx,gy-26);line(g,rx,gy-26,rx-s*14,gy-40);for(let k=0;k<3;k++)line(g,rx-s*k*4.5,gy-26-k*4.6,rx-s*k*4.5,gy+2-k*2)}
  // sidewalk-level windows onto the room
  for(const s of[-1,1]){
    const x=cx+s*(sw/2+24)+(s<0?-w*.2:0),ww=w*.2
    if(ww<40)continue
    g.fillStyle=INK;g.fillRect(x-3,gy-34,ww+6,25);g.fillStyle=lin(g,0,gy-31,0,gy-12,[0,'#ffcf7a',1,'#8a3d1e']);g.fillRect(x,gy-31,ww,19)
    g.save();g.beginPath();g.rect(x,gy-31,ww,19);g.clip();crowd(g,x,gy-34,ww,24);if(s<0)mic(g,x+ww*.7,gy-10,.55,'#0a0810');g.restore()
    g.strokeStyle=INK;g.lineWidth=1.3;for(let xx=x+ww/3;xx<x+ww-3;xx+=ww/3)line(g,xx,gy-31,xx,gy-12)
    wash(g,'#ffb85a',x+ww/2,gy-18,ww*.7,26,.4)
  }
  // fire escape on the right bay
  const fx=w*.72,fw=w*.22
  g.strokeStyle='#0d0c12';g.lineWidth=2;line(g,fx,hk+47,fx+fw,hk+47);line(g,fx,hk+36,fx+fw,hk+36);g.lineWidth=1.1
  for(let x=fx;x<=fx+fw+.5;x+=fw/9)line(g,x,hk+36,x,hk+47)
  g.lineWidth=1.6;line(g,fx+6,hk+47,fx+18,hk+88);line(g,fx+15,hk+47,fx+27,hk+88);g.lineWidth=1;for(let k=1;k<7;k++)line(g,fx+6+k*1.75,hk+47+k*6,fx+15+k*1.75,hk+47+k*6)
  // sandwich board
  const bx=w*.1;g.fillStyle='#15141a';poly(g,bx,gy+3,bx+20,gy+3,bx+17,gy-26,bx+3,gy-26);g.fill();ink(g,[bx,gy+3,bx+20,gy+3,bx+17,gy-26,bx+3,gy-26],1.4)
  label(g,'TONIGHT',bx+10,gy-20,5.5,'#f4ecd8');label(g,'8 · 10',bx+10,gy-12,6.5,'#ffd23f');label(g,'LATE',bx+10,gy-5,5.5,'#ff8a7a')
}

function standFace(g,w,hk,H,st,meta){
  const gy=hk+H,cx=w/2
  g.fillStyle='#16171e';g.fillRect(0,hk+78,w,H-78);g.fillStyle='#2b2d38';g.fillRect(-2,hk-2,w+4,7)
  faceWash(g,w,hk,H,st.neon,w*.36,hk+26,w*.4,70,.6)
  neonText(g,st.name,w*.36,hk+26,34,DECO,st.neon,w*.46,2.4)
  const mx=w*.72
  neonPath(g,st.neon2,2,p=>{p.moveTo(mx,hk+22);p.lineTo(mx,hk+41);p.moveTo(mx-9,hk+44);p.lineTo(mx,hk+38);p.lineTo(mx+9,hk+44);p.roundRect(mx-4.5,hk+7,9,15,4.5)})
  neonPath(g,st.neon,1.4,p=>{p.arc(mx,hk+15,10,-.7,.7);p.moveTo(mx+13*Math.cos(.8),hk+15-13*Math.sin(.8));p.arc(mx,hk+15,13,-.8,.8)})
  meta.sign={x:cx,y:hk+26,rx:w*.48,ry:52}
  // lightbox marquee
  const my=hk+50,mw=w*.56,m0=cx-mw/2
  g.fillStyle='#101117';poly(g,m0,my,m0+mw,my,m0+mw+10,my+26,m0-10,my+26);g.fill()
  g.fillStyle=lin(g,0,my+3,0,my+23,[0,'#fff8e2',1,'#e8d3a2']);poly(g,m0+3,my+3,m0+mw-3,my+3,m0+mw+5,my+23,m0-5,my+23);g.fill()
  g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=.8;line(g,m0-1,my+13,m0+mw+1,my+13)
  label(g,'LIVE COMEDY TONIGHT',cx,my+8.5,8.5,'#15131a',DISPLAY,mw-18);label(g,'KITCHEN OPEN LATE · NO HECKLING THE CHEF',cx,my+18.5,7,'#a3162e',SMALL,mw-14)
  ink(g,[m0,my,m0+mw,my,m0+mw+10,my+26,m0-10,my+26],1.8)
  wash(g,'#fff1c4',cx,my+14,mw*.6,30,.3)
  meta.bulbs.push({x0:m0-7,x1:m0+mw+7,y:my+29,n:Math.round(mw/9)})
  g.fillStyle=lin(g,0,my+31,0,my+46,[0,'rgba(0,0,0,.5)',1,'rgba(0,0,0,0)']);g.fillRect(m0-8,my+31,mw+16,15)
  // the dining room behind glass
  const top=hk+84,bot=gy-8,wh=bot-top,x0=w*.05,x1=w*.62
  pane(g,x0,top,x1-x0,wh,'#f2b866',()=>{
    g.fillStyle='#3a2416';g.fillRect(x0,top+5,x1-x0,11)
    for(let x=x0+4;x<x1-3;x+=5){g.fillStyle=['#7bd389','#e9c46a','#e76f51','#cfe8ff','#b388eb'][R()*5|0];g.fillRect(x,top+7+R()*3,3,8)}
    for(let x=x0+24;x<x1-12;x+=44){g.strokeStyle='#15131a';g.lineWidth=1;line(g,x,top,x,top+20);g.fillStyle='#fff3c4';dot(g,x,top+22,4);g.fill();wash(g,'#ffe6a8',x,top+24,18,16,.6)}
    crowd(g,x0,top+8,x1-x0,wh-8)
    g.fillStyle='rgba(10,7,14,.86)';for(let x=x0+30;x<x1-20;x+=52){g.fillRect(x-11,bot-10,22,2.4);g.fillRect(x-1,bot-9,2,9)}
  })
  door(g,w*.67,top-2,w*.17>62?62:w*.17,bot-top+10,'#20222b','#f2b866',true)
  // menu case and planters
  const px=w*.88;g.fillStyle=INK;g.fillRect(px-2,top+4,20,26);g.fillStyle='#fff3d6';g.fillRect(px,top+6,16,22);g.fillStyle='rgba(20,18,26,.7)';for(let yy=top+10;yy<top+26;yy+=3.4)g.fillRect(px+2.5,yy,11-(yy%3)*2,1.1);wash(g,'#fff1c4',px+8,top+16,18,22,.5)
  for(const bx of[w*.02,w*.9]){g.fillStyle='#2a2c36';rr(g,bx,gy-11,w*.08,13,2);g.fill();g.strokeStyle=INK;g.lineWidth=1.3;g.stroke();for(let k=0;k<7;k++){g.fillStyle=mix('#1d5c3a','#4fae6a',R());dot(g,bx+3+R()*(w*.08-6),gy-13-R()*9,4+R()*3);g.fill()}}
}

function caveFace(g,w,hk,H,st,meta){
  const gy=hk+H,cx=w/2
  faceWash(g,w,hk,H,st.neon,cx,hk+28,w*.42,72,.55)
  neonText(g,st.name,cx,hk+28,36,DISPLAY,st.neon,w*.52,2.4)
  // neon drips off the lettering
  for(let i=0;i<7;i++){const x=cx-w*.2+w*.4*(i+R()*.6)/7,len=5+R()*13;neonPath(g,st.neon,1.5,p=>{p.moveTo(x,hk+46);p.lineTo(x,hk+46+len)})}
  for(const s of[-1,1]){const bx=cx+s*w*.36,by=hk+26;neonPath(g,st.neon2,1.6,p=>{p.moveTo(bx-17,by-3);p.quadraticCurveTo(bx-10,by-9,bx-4,by-2);p.lineTo(bx-2,by-6);p.lineTo(bx,by-2);p.lineTo(bx+2,by-6);p.lineTo(bx+4,by-2);p.quadraticCurveTo(bx+10,by-9,bx+17,by-3);p.quadraticCurveTo(bx+11,by-1,bx+9,by+4);p.quadraticCurveTo(bx+5,by,bx,by+6);p.quadraticCurveTo(bx-5,by,bx-9,by+4);p.quadraticCurveTo(bx-11,by-1,bx-17,by-3)})}
  meta.sign={x:cx,y:hk+30,rx:w*.46,ry:54}
  // the mouth
  const mw=Math.min(62,w*.19),top=gy-78
  const mouth=()=>{g.beginPath();g.moveTo(cx-mw,gy+2);g.bezierCurveTo(cx-mw-7,gy-34,cx-mw+6,top+16,cx-mw*.45,top+6);g.bezierCurveTo(cx-mw*.2,top-5,cx+mw*.25,top-4,cx+mw*.5,top+7);g.bezierCurveTo(cx+mw-4,top+18,cx+mw+8,gy-30,cx+mw,gy+2);g.closePath()}
  g.fillStyle=INK;g.save();g.translate(cx,gy);g.scale(1.07,1.06);g.translate(-cx,-gy);mouth();g.fill();g.restore()
  g.save();mouth();g.clip()
  g.fillStyle=rad(g,cx,gy-26,mw*1.3,[0,'#eaffd8',.25,'#7dffa6',.6,'#1c7a5a',1,'#05140f']);g.fillRect(cx-mw-10,top-8,mw*2+20,90)
  g.fillStyle='rgba(4,16,12,.55)';g.beginPath();g.moveTo(cx-mw-8,gy+2);g.quadraticCurveTo(cx-mw*.5,gy-28,cx-mw*.3,gy+2);g.fill();g.beginPath();g.moveTo(cx+mw+8,gy+2);g.quadraticCurveTo(cx+mw*.55,gy-34,cx+mw*.35,gy+2);g.fill()
  mic(g,cx-3,gy-1,.95,'#06120e');g.fillStyle='#06120e';g.fillRect(cx+10,gy-17,13,2.6);g.fillRect(cx+11.5,gy-15,2,15);g.fillRect(cx+19.5,gy-15,2,15)
  g.fillStyle='#141a1f';for(let i=0;i<9;i++){const x=cx-mw+6+i*(mw*2-12)/8,len=8+R()*16-Math.abs(i-4)*1.2;poly(g,x-5,top-10+Math.abs(i-4)*4.4,x+5,top-10+Math.abs(i-4)*4.4,x+(R()-.5)*3,top+len+Math.abs(i-4)*4.4);g.fill()}
  g.restore()
  wash(g,'#7dffa6',cx,gy-24,mw*1.6,56,.42)
  for(const s of[-1,1])sconce(g,cx+s*(mw+20),gy-52,'#ffb347')
  // portholes
  for(const s of[-1,1]){const px=cx+s*w*.34,py=gy-38;g.fillStyle=INK;dot(g,px,py,19);g.fill();g.fillStyle='#5a616e';dot(g,px,py,17);g.fill();g.fillStyle=rad(g,px-3,py-4,15,[0,'#d8fff0',.6,'#35c8a0',1,'#0c3a34']);dot(g,px,py,12.5);g.fill();g.strokeStyle=INK;g.lineWidth=1.4;line(g,px-12.5,py,px+12.5,py);line(g,px,py-12.5,px,py+12.5);wash(g,st.neon2,px,py,30,30,.35)}
  // vines off the parapet and glow-caps by the door
  for(let x=4;x<w-2;x+=7+R()*16){if(Math.abs(x-cx)<w*.3&&R()<.75)continue;const len=12+R()*38;g.strokeStyle=mix('#173d24','#2f7a45',R());g.lineWidth=1.6;g.beginPath();g.moveTo(x,hk-3);g.quadraticCurveTo(x+(R()-.5)*10,hk+len*.5,x+(R()-.5)*8,hk+len);g.stroke();for(let k=0;k<len/6;k++){g.fillStyle=mix('#1f5a33','#59b06a',R());dot(g,x+(R()-.5)*7,hk+k*6+R()*4,2.8,1.8);g.fill()}}
  for(let i=0;i<6;i++){const x=cx+(i<3?-1:1)*(mw+30+R()*w*.16),h2=5+R()*6;g.fillStyle='#d8e6e0';g.fillRect(x-1,gy-h2,2,h2);g.fillStyle='#39f0ff';g.beginPath();g.ellipse(x,gy-h2,5,3.6,0,Math.PI,0);g.fill();wash(g,'#39f0ff',x,gy-h2,11,11,.6)}
}

function mothershipFace(g,w,hk,H,st,meta){
  const gy=hk+H,cx=w/2
  for(const y of[hk+6,hk+78]){g.fillStyle=lin(g,0,y,0,y+5,[0,'#e6ebf7',.5,'#8f9ab8',1,'#3a4058']);g.fillRect(0,y,w,5)}
  // stepped crown and spire
  for(let i=0;i<3;i++){const sw=w*(.36-i*.1),y=hk-11*(i+1);g.fillStyle=lin(g,cx-sw/2,0,cx+sw/2,0,[0,'#16132e',.5,'#3a3470',1,'#110f26']);g.fillRect(cx-sw/2,y,sw,12);ink(g,[cx-sw/2,y,cx+sw/2,y,cx+sw/2,y+12,cx-sw/2,y+12],1.6);neonPath(g,i&1?st.neon2:st.neon,1.3,p=>{p.moveTo(cx-sw/2+5,y+6);p.lineTo(cx+sw/2-5,y+6)})}
  g.strokeStyle=INK;g.lineWidth=3;line(g,cx,hk-33,cx,hk-66);g.strokeStyle='#aab4cc';g.lineWidth=1.3;line(g,cx,hk-33,cx,hk-66)
  for(let k=0;k<3;k++){g.strokeStyle='#aab4cc';g.lineWidth=1.2;dot(g,cx,hk-40-k*7,7-k*2,2.2-k*.4);g.stroke()}
  meta.blink.push({x:cx,y:hk-68,r:13,c:'#ff3b5c',rate:2.4,dot:2.4})
  // marquee
  const my=hk+20,mh=42,mw=w*.8,m0=cx-mw/2
  faceWash(g,w,hk,H,st.neon,cx,my+mh/2,mw*.62,80,.6)
  g.fillStyle=INK;rr(g,m0-3,my-3,mw+6,mh+6,[8,8,22,22]);g.fill()
  g.fillStyle=lin(g,0,my,0,my+mh,[0,'#1a1638',1,'#0b0a1c']);rr(g,m0,my,mw,mh,[6,6,20,20]);g.fill()
  g.strokeStyle='#8f9ab8';g.lineWidth=1.6;rr(g,m0+3,my+3,mw-6,mh-6,[4,4,17,17]);g.stroke()
  neonText(g,st.name,cx,my+mh/2+1,31,DECO,st.neon,mw-40,2.4)
  for(const s of[-1,1])neonPath(g,st.neon2,1.5,p=>{const x=cx+s*(mw/2-13),y=my+mh/2;p.ellipse(x,y,7,3,0,0,TAU);p.moveTo(x-3.5,y-2.5);p.arc(x,y-2.5,3.5,Math.PI,0)})
  meta.sign={x:cx,y:my+mh/2,rx:mw*.6,ry:58};meta.bulbs.push({x0:m0+14,x1:m0+mw-14,y:my+mh+6,n:Math.round(mw/10)})
  // iris door
  const py=gy-27,pr=27
  g.fillStyle=lin(g,0,gy-4,0,gy+4,[0,'#aab4cc',1,'#3a4058']);poly(g,cx-pr-4,gy-4,cx+pr+4,gy-4,cx+pr+22,gy+4,cx-pr-22,gy+4);g.fill();ink(g,[cx-pr-4,gy-4,cx+pr+4,gy-4,cx+pr+22,gy+4,cx-pr-22,gy+4],1.4)
  g.fillStyle=INK;dot(g,cx,py,pr+4);g.fill();g.fillStyle=lin(g,cx-pr,py-pr,cx+pr,py+pr,[0,'#c9d2e6',1,'#4a5270']);dot(g,cx,py,pr+1.5);g.fill()
  g.fillStyle=rad(g,cx,py,pr,[0,'#f2ffff',.3,'#8df4ff',.7,'#3a6fd8',1,'#1b1650']);dot(g,cx,py,pr-3);g.fill()
  g.strokeStyle='rgba(16,14,40,.75)';g.lineWidth=1.4;for(let i=0;i<8;i++){const a=i*TAU/8;g.beginPath();g.moveTo(cx+Math.cos(a)*7,py+Math.sin(a)*7);g.lineTo(cx+Math.cos(a+.8)*(pr-3),py+Math.sin(a+.8)*(pr-3));g.stroke()}
  neonPath(g,st.neon2,1.8,p=>p.arc(cx,py,pr+7,Math.PI*.92,Math.PI*2.08));neonPath(g,st.neon,1.5,p=>p.arc(cx,py,pr+12,Math.PI*.98,Math.PI*2.02))
  wash(g,'#8df4ff',cx,py,pr*2,pr*1.8,.45)
  // portholes, one with a regular in it
  for(const[s,k]of[[-1,1],[-1,2],[1,1],[1,2]]){
    const x=cx+s*(pr+16+k*w*.105),y=gy-33
    if(x<14||x>w-14)continue
    g.fillStyle=INK;dot(g,x,y,13.5);g.fill();g.fillStyle='#8f9ab8';dot(g,x,y,12);g.fill();g.fillStyle=rad(g,x-2,y-3,11,[0,'#e6fdff',.6,'#39c8e8',1,'#123a66']);dot(g,x,y,9.3);g.fill()
    if(s===1&&k===1){g.fillStyle='rgba(8,10,24,.85)';dot(g,x,y+1,4.6,5.6);g.fill();dot(g,x,y+10,7,5);g.fill();g.fillStyle='#b8ff6a';dot(g,x-1.9,y,1.1,1.8);g.fill();dot(g,x+1.9,y,1.1,1.8);g.fill()}
    g.fillStyle='rgba(255,255,255,.35)';dot(g,x-3,y-4,3,1.6);g.fill();wash(g,st.neon2,x,y,22,22,.35)
  }
  for(let i=0;i<w/16;i++){const x=R()*w,y=hk+86+R()*14;if(Math.abs(x-cx)<pr+10)continue;g.fillStyle=`rgba(230,235,255,${.3+R()*.5})`;dot(g,x,y,.5+R()*.9);g.fill()}
}

// ---------------------------------------------------------------- buildings
const BM=46,BT=104,BB=28
function roof(g,w,hk,st,meta){
  const base=mix('#232532',st.base,.14)
  g.save();g.beginPath();g.rect(0,0,w,hk);g.clip()
  g.fillStyle=lin(g,0,0,w,hk,[0,lite(base,.09),1,dark(base,.32)]);g.fillRect(0,0,w,hk)
  for(let i=0;i<w*hk/8000;i++){const pw=30+R()*90,ph=16+R()*46,x=R()*(w-pw),y=R()*(hk-ph);g.fillStyle=R()<.6?'rgba(0,0,0,.13)':'rgba(255,255,255,.035)';g.fillRect(x,y,pw,ph);g.strokeStyle='rgba(0,0,0,.22)';g.lineWidth=1;g.strokeRect(x,y,pw,ph)}
  for(let x=36+R()*30;x<w-10;x+=64+R()*44){g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=1.2;line(g,x,0,x+(R()-.5)*4,hk)}
  for(let i=0;i<w*hk/260;i++){g.fillStyle=R()<.5?'rgba(255,255,255,.05)':'rgba(0,0,0,.13)';g.fillRect(R()*w,R()*hk,1.4,1)}
  for(let i=0;i<3;i++){const x=20+R()*(w-40),y=16+R()*(hk-32),rx=14+R()*26;g.fillStyle='rgba(70,90,150,.2)';dot(g,x,y,rx,rx*.4);g.fill();g.strokeStyle='rgba(160,185,255,.2)';g.lineWidth=1;g.beginPath();g.ellipse(x,y,rx,rx*.4,0,.3,2.4);g.stroke()}
  for(let i=0;i<3;i++){g.strokeStyle='rgba(6,6,10,.7)';g.lineWidth=1.1;g.beginPath();const x=R()*w;g.moveTo(x,6);g.bezierCurveTo(x+(R()-.5)*120,hk*.4,x+(R()-.5)*160,hk*.6,R()*w,hk-6);g.stroke()}
  g.fillStyle='rgba(0,0,0,.42)';g.fillRect(0,0,w,10);g.fillRect(0,0,8,hk)
  g.globalCompositeOperation='lighter';g.fillStyle=lin(g,0,hk-52,0,hk,[0,rgba(st.neon,0),1,rgba(st.neon,.3)]);g.fillRect(0,hk-52,w,52);g.globalCompositeOperation='source-over'
  g.restore()
  g.strokeStyle=lite(base,.24);g.lineWidth=5;g.strokeRect(2.5,2.5,w-5,hk-5);g.strokeStyle='rgba(0,0,0,.55)';g.lineWidth=1;g.strokeRect(5.5,5.5,w-11,hk-11)
  g.fillStyle=rgba(st.neon,.5);g.fillRect(3,hk-5,w-6,2)
  const items=[],n=Math.max(2,Math.round(w/125)),cw=(w-28)/n,taken=st.top?new Set([n>>1]):new Set()
  if(st.top)st.top(g,w,hk,items,meta,st)
  for(let i=0;i<n;i++){
    if(taken.has(i)&&n>2)continue
    const x=14+i*cw+R()*(cw-64),pick=R()
    if(pick<.45){const uw=40+R()*20,d=24+R()*10,h=15+R()*8,y=28+R()*(hk-d-48);items.push({y:y+d,draw:()=>{if(R()<.6)ductRun(g,x+uw/2,y-h+2,x+uw/2,14);hvac(g,x,y,uw,d,h,meta)}})}
    else if(pick<.62){const y=22+R()*(hk-70);items.push({y:y+26,draw:()=>skylight(g,x,y,50,26,st.glass||'#f2c46a')})}
    else if(pick<.78){const y=40+R()*(hk-84);items.push({y:y+24,draw:()=>hut(g,x,y,44,24,30,st.neon2)})}
    else if(pick<.9){const y=34+R()*(hk-60);items.push({y,draw:()=>{stack(g,x+10,y,16+R()*12,meta,R()<.5);stack(g,x+28,y+7,12+R()*8,meta);stack(g,x+44,y-3,10,meta)}})}
    else{const y=36+R()*(hk-56);items.push({y,draw:()=>dish(g,x+20,y)})}
  }
  if(!st.top&&w>380&&R()<.6)items.push({y:hk*.55,draw:()=>billboard(g,w*.5-66,hk*.55,132,40,st,st.name,st.sub)})
  items.sort((a,b)=>a.y-b.y);for(const it of items)it.draw()
}
function paintBuilding(g,b,st,meta){
  const w=b.w,hk=b.h*K,H=WALL,gy=hk+H
  g.translate(BM,BT)
  g.fillStyle=lin(g,0,gy-2,0,gy+20,[0,'rgba(0,0,0,.62)',1,'rgba(0,0,0,0)']);g.fillRect(-10,gy-2,w+20,22)
  ;(MATERIAL[st.wall]||stucco)(g,0,hk,w,H,st.base)
  weather(g,0,hk,w,H)
  roof(g,w,hk,st,meta)
  st.face(g,w,hk,H,st,meta)
  g.fillStyle=lin(g,0,hk,0,hk+9,[0,'rgba(0,0,0,.5)',1,'rgba(0,0,0,0)']);g.fillRect(0,hk,w,9)
  inkRect(g,0,hk,w,H,2.8);inkRect(g,0,0,w,hk,2.6)
}

// ---------------------------------------------------------------- vehicles
const CARS=[
  {c:'#f2b90f',taxi:true},{c:'#b3202e'},{c:'#1f7f86'},{c:'#5a2d91',stripe:true},{c:'#d9dde6',van:true},{c:'#23262f'}
]
const GLASS=g=>lin(g,0,-34,0,26,[0,'#3e6a94',.5,'#16253c',1,'#0a1220'])
function paintCarH(g,P,dir,lit){
  const bh=20,lift=P.van?19:11,r0=P.van?10:30,r1=P.van?90:86
  if(dir<0){g.translate(120,0);g.scale(-1,1)}
  g.fillStyle='rgba(0,0,0,.52)';rr(g,-5,7,131,46,15);g.fill()
  g.fillStyle=lin(g,0,25,0,45,[0,dark(P.c,.22),1,dark(P.c,.62)]);rr(g,1,24,118,19,[3,5,8,8]);g.fill()
  g.fillStyle='#101116';g.fillRect(2,39,116,4)
  for(const x of[24,95]){g.fillStyle='#050508';g.beginPath();g.arc(x,43,12.5,Math.PI,0);g.fill();g.fillStyle='#14151b';dot(g,x,44.5,9.6,9);g.fill();g.fillStyle='#9aa2b4';dot(g,x,44.5,4.6,4.3);g.fill();g.fillStyle='#2a2d38';dot(g,x,44.5,1.8);g.fill()}
  if(P.taxi){for(let x=6,i=0;x<114;x+=4.5,i++){g.fillStyle=i&1?'#111':'#f4f4f4';g.fillRect(x,31,4.5,3.6)}}
  if(P.van)label(g,'LAFF VAN',60,32,7,'#b3202e',DISPLAY)
  g.strokeStyle='rgba(0,0,0,.45)';g.lineWidth=1;line(g,58,26,58,40);line(g,84,26,86,40);g.fillStyle='rgba(255,255,255,.5)';g.fillRect(63,29,5,1.4)
  g.fillStyle=lin(g,0,-bh,0,25,[0,lite(P.c,.16),.55,P.c,1,dark(P.c,.18)]);rr(g,0,-bh,120,45,[11,17,17,11]);g.fill()
  g.fillStyle='rgba(255,255,255,.16)';rr(g,r1+12,-14,18,7,3);g.fill();g.fillStyle=rgba('#ff5fa8',.22);rr(g,4,-13,r0-14>4?r0-14:4,4,2);g.fill()
  if(P.stripe){g.fillStyle='rgba(255,255,255,.85)';g.fillRect(2,-2,116,3.4);g.fillRect(2,4,116,3.4)}
  const rt=-bh-lift
  g.fillStyle=GLASS(g);poly(g,r1-3,rt+3,r1+9,-17,r1+9,22,r1-3,22-lift);g.fill();poly(g,r0+2,rt+3,r0-7,-17,r0-7,22,r0+2,22-lift);g.fill();poly(g,r0+2,22-lift,r1-3,22-lift,r1+9,22,r0-7,22);g.fill()
  g.fillStyle='rgba(160,220,255,.28)';poly(g,r1-1,rt+8,r1+7,-12,r1+7,-2,r1-1,rt+16);g.fill();poly(g,r0+10,23-lift,r0+24,23-lift,r0+16,21,r0+2,21);g.fill()
  g.strokeStyle=dark(P.c,.3);g.lineWidth=2.2;line(g,58,22-lift,58,22)
  g.fillStyle=lin(g,0,rt,0,22-lift,[0,lite(P.c,.3),1,dark(P.c,.05)]);rr(g,r0+2,rt+3,r1-r0-5,19+bh,7);g.fill()
  g.fillStyle='rgba(255,255,255,.22)';rr(g,r0+8,rt+7,r1-r0-20,4,2);g.fill();g.fillStyle=rgba('#39f0ff',.16);rr(g,r0+8,rt+22,r1-r0-24,3,1.5);g.fill()
  if(P.stripe){g.fillStyle='rgba(255,255,255,.85)';g.fillRect(r0+3,rt+18,r1-r0-7,3.4);g.fillRect(r0+3,rt+24,r1-r0-7,3.4)}
  g.strokeStyle=INK;g.lineWidth=1.8;g.lineJoin='round';rr(g,r0+2,rt+3,r1-r0-5,19+bh,7);g.stroke();rr(g,0,-bh,120,45,[11,17,17,11]);g.stroke();rr(g,1,24,118,19,[3,5,8,8]);g.stroke()
  poly(g,r1-3,22-lift,r1+9,22,r0-7,22,r0+2,22-lift);g.stroke()
  if(P.taxi){g.fillStyle=INK;rr(g,50,rt+10,18,9,2);g.fill();g.fillStyle=lit?'#fff3a6':'#b89a3a';rr(g,51.5,rt+11.5,15,6,1.5);g.fill();g.save();if(dir<0){g.translate(59,0);g.scale(-1,1);g.translate(-59,0)}label(g,'TAXI',59,rt+14.8,5,'#111',DISPLAY);g.restore();if(lit)wash(g,'#ffe680',59,rt+14,16,12,.7)}
  g.fillStyle=lit?'#fff6cf':'#c9c2a6';dot(g,116.5,29,2.6,4);g.fill();g.fillStyle=lit?'#ff2a3a':'#8a1c26';dot(g,3,29,2.2,4);g.fill()
  if(lit){wash(g,'#fff1c4',118,29,15,12,.9);wash(g,'#ff2a3a',2,29,13,11,.8)}
}
function paintCarV(g,P,dir,lit){
  const bh=20,lift=P.van?19:11,c0=P.van?10:26,c1=P.van?80:70
  g.fillStyle='rgba(0,0,0,.52)';rr(g,-5,5,71,94,14);g.fill()
  for(const x of[6,55]){g.fillStyle='#0b0b10';dot(g,x,87,5.5,9);g.fill()}
  g.fillStyle=lin(g,0,69,0,89,[0,dark(P.c,.25),1,dark(P.c,.62)]);rr(g,1,68,59,19,[2,2,7,7]);g.fill()
  g.fillStyle='#101116';g.fillRect(2,81,57,5);g.fillStyle='#8f97a9';g.fillRect(4,82.5,53,1.2)
  if(dir>0){g.fillStyle='#0d0e14';rr(g,17,71,27,8,2);g.fill();g.strokeStyle='#7d8597';g.lineWidth=.9;for(let y=73;y<79;y+=2)line(g,19,y,42,y)
    for(const x of[9,52]){g.fillStyle=lit?'#fff6cf':'#c9c2a6';dot(g,x,75,5,3.6);g.fill();g.strokeStyle=INK;g.lineWidth=1;g.stroke();if(lit)wash(g,'#fff1c4',x,76,16,13,.9)}}
  else{for(const x of[4,45]){g.fillStyle=lit?'#ff2a3a':'#8a1c26';rr(g,x,71,12,5.5,2);g.fill();if(lit)wash(g,'#ff2a3a',x+6,74,15,11,.75)}
    g.fillStyle='#f1ecd8';g.fillRect(23,72,15,7);label(g,'HA-HA',30.5,75.8,4.4,'#1d3557',DISPLAY)}
  g.fillStyle=lin(g,0,0,61,0,[0,dark(P.c,.12),.3,lite(P.c,.16),.7,P.c,1,dark(P.c,.22)]);rr(g,0,-bh,61,89,[13,13,9,9]);g.fill()
  g.fillStyle='rgba(255,255,255,.15)';rr(g,8,54,18,10,4);g.fill();g.fillStyle=rgba('#ff5fa8',.2);rr(g,36,52,16,5,2);g.fill()
  if(P.stripe){g.fillStyle='rgba(255,255,255,.85)';g.fillRect(23,-18,5,86);g.fillRect(33,-18,5,86)}
  const top=-bh+c0-lift+4,bot=-bh+c1-lift-(dir>0?12:6),base=-bh+c1
  g.fillStyle=GLASS(g);poly(g,6,bot,55,bot,58,base,3,base);g.fill();g.fillRect(7,top-4,47,5)
  g.fillStyle='rgba(160,220,255,.3)';poly(g,9,bot+2,26,bot+2,18,base-2,6,base-2);g.fill()
  g.fillStyle=lin(g,0,top,0,bot,[0,lite(P.c,.3),1,lite(P.c,.02)]);rr(g,5,top,51,bot-top,7);g.fill()
  g.fillStyle='rgba(255,255,255,.2)';rr(g,10,top+4,12,bot-top-10,3);g.fill()
  if(P.stripe){g.fillStyle='rgba(255,255,255,.85)';g.fillRect(23,top+1,5,bot-top-2);g.fillRect(33,top+1,5,bot-top-2)}
  g.strokeStyle=INK;g.lineWidth=1.8;g.lineJoin='round';rr(g,0,-bh,61,89,[13,13,9,9]);g.stroke();rr(g,1,68,59,19,[2,2,7,7]);g.stroke();rr(g,5,top,51,bot-top,7);g.stroke();poly(g,6,bot,55,bot,58,base,3,base);g.stroke()
  for(const x of[-3,58]){g.fillStyle=dark(P.c,.3);rr(g,x,base-5,6,4,1.5);g.fill();g.stroke()}
  if(P.taxi){g.fillStyle=INK;rr(g,21,top+bot>>1,19,8,2);g.fill();g.fillStyle=lit?'#fff3a6':'#b89a3a';rr(g,22.5,(top+bot>>1)+1.5,16,5,1.5);g.fill();label(g,'TAXI',30.5,(top+bot>>1)+4.3,4.6,'#111',DISPLAY);if(lit)wash(g,'#ffe680',30.5,(top+bot>>1)+4,16,11,.7)}
  if(P.van)label(g,'LAFF',30.5,top+(bot-top)/2,9,'#b3202e',DISPLAY)
}

// ---------------------------------------------------------------- clutter
function paintCrate(g,v){
  const w=55,d=41,h=36,fy=d-h
  g.fillStyle='rgba(0,0,0,.5)';rr(g,-4,6,w+10,d,6);g.fill()
  if(v===0){ // shipping crate
    g.fillStyle='#8a5c33';g.fillRect(0,fy,w,h)
    for(let i=0;i<4;i++){g.fillStyle=mix('#7a4f2a','#a87442',R());g.fillRect(0,fy+i*9,w,8.4)}
    g.fillStyle='#b98850';g.fillRect(0,fy,w,5);g.fillRect(0,d-5,w,5);g.fillRect(0,fy,5,h);g.fillRect(w-5,fy,5,h)
    g.strokeStyle='#b98850';g.lineWidth=5;line(g,4,fy+4,w-4,d-4);g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=1;line(g,4,fy+7,w-7,d-4)
    g.save();g.translate(w/2,fy+h/2);g.rotate(-.08);label(g,'JOKES',0,0,11,'rgba(120,20,20,.85)',DISPLAY);label(g,'THIS SIDE UP ↑',0,10,4.6,'rgba(30,20,12,.8)');g.restore()
    g.fillStyle='#a87a48';g.fillRect(0,-h,w,d);for(let x=0;x<w;x+=11){g.fillStyle=mix('#96693a','#c08f58',R());g.fillRect(x,-h,10.2,d)}
    g.fillStyle='#c79a62';g.fillRect(0,-h,w,4.5);g.fillRect(0,fy-4.5,w,4.5)
    g.fillStyle='#2a1c10';for(const[x,y]of[[3,fy+2.5],[w-3,fy+2.5],[3,d-2.5],[w-3,d-2.5],[3,-h+2],[w-3,-h+2]]){dot(g,x,y,.9);g.fill()}
  }else if(v===1){ // touring road case
    g.fillStyle=lin(g,0,fy,0,d,[0,'#22242d',1,'#0f1016']);g.fillRect(0,fy,w,h);g.fillStyle=lin(g,0,-h,w,fy,[0,'#343744',1,'#1d1f28']);g.fillRect(0,-h,w,d)
    g.strokeStyle='#aab3c6';g.lineWidth=2.6;g.strokeRect(1.3,fy+1.3,w-2.6,h-2.6);g.strokeRect(1.3,-h+1.3,w-2.6,d-2.6);g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=.7;line(g,1,fy+.6,w-1,fy+.6)
    for(const[x,y]of[[2,fy+2],[w-2,fy+2],[2,d-2],[w-2,d-2]]){g.fillStyle='#dfe5f2';dot(g,x,y,3.2);g.fill();g.strokeStyle=INK;g.lineWidth=.9;g.stroke()}
    for(const x of[14,41]){g.fillStyle='#c9d0de';rr(g,x-4,fy+13,8,9,1.5);g.fill();g.fillStyle='#22242d';g.fillRect(x-2,fy+15,4,2)}
    g.fillStyle='#ff5fa8';rr(g,21,fy+5,13,7,2);g.fill();g.fillStyle='#ffd23f';dot(g,13,d-9,5);g.fill();g.fillStyle='#39f0ff';g.save();g.translate(40,d-9);g.rotate(.2);g.fillRect(-7,-4,14,8);g.restore()
    label(g,'MIC 3',27.5,fy+22,7,'rgba(240,240,240,.8)',DISPLAY);label(g,'HA',13,d-8.6,5,'#111',DISPLAY)
    g.fillStyle='#0c0d12';rr(g,18,-h+d/2-5,19,10,2);g.fill();g.strokeStyle='#aab3c6';g.lineWidth=1.4;line(g,21,-h+d/2,34,-h+d/2)
  }else if(v===2){ // combo amp
    g.fillStyle='#17161a';g.fillRect(0,fy,w,h);g.fillStyle='#211d18';g.fillRect(3,fy+9,w-6,h-12)
    g.strokeStyle='rgba(190,160,110,.2)';g.lineWidth=.6;for(let i=-h;i<w;i+=3){line(g,3+Math.max(0,i),fy+9+Math.max(0,-i),Math.min(w-3,i+h-12+3),fy+9+Math.min(h-12,w-6-i));}
    for(const x of[16,39]){g.strokeStyle='rgba(0,0,0,.55)';g.lineWidth=1.4;dot(g,x,fy+22,9.5);g.stroke();g.fillStyle='rgba(0,0,0,.3)';dot(g,x,fy+22,4);g.fill()}
    g.fillStyle=lin(g,0,fy+1,0,fy+8,[0,'#d8cfae',1,'#8f8566']);g.fillRect(3,fy+2,w-6,6)
    for(let x=9;x<w-12;x+=6){g.fillStyle='#16151a';dot(g,x,fy+5,1.7);g.fill()}
    g.fillStyle='#ff2a3a';dot(g,w-8,fy+5,1.8);g.fill();wash(g,'#ff2a3a',w-8,fy+5,8,8,.8)
    g.fillStyle='#e9c46a';g.fillRect(6,fy+11,13,3.4)
    g.fillStyle=lin(g,0,-h,w,fy,[0,'#2e2c33',1,'#19181d']);g.fillRect(0,-h,w,d);g.fillStyle='#0b0b0e';rr(g,17,-h+d/2-3,21,6,3);g.fill();g.fillStyle='#b9bfcc';dot(g,17,-h+d/2,2);g.fill();dot(g,38,-h+d/2,2);g.fill()
    for(const[x,y]of[[2,fy+2],[w-2,fy+2],[2,d-2],[w-2,d-2]]){g.fillStyle='#aab3c6';poly(g,x-2.5,y,x,y-2.5,x+2.5,y,x,y+2.5);g.fill()}
  }else{ // alley trash
    g.fillStyle=lin(g,6,0,36,0,[0,'#3d4350',.4,'#8b94a6',1,'#2c313c']);g.fillRect(6,fy+2,30,h-3);dot(g,21,d-1,15,4.5);g.fill()
    g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=1;for(let x=10;x<36;x+=4.4)line(g,x,fy+5,x,d);g.strokeStyle=INK;g.lineWidth=1.5;g.strokeRect(6,fy+2,30,h-4)
    g.fillStyle='#5d6576';dot(g,21,fy+2,17,5.6);g.fill();g.stroke();g.fillStyle='#7f8899';dot(g,22,fy-1,13,4);g.fill();g.stroke();g.fillStyle='#2a2e3a';rr(g,17,fy-4.5,9,3,1.5);g.fill()
    for(const[x,y,r]of[[42,d-8,12],[33,d-3,9],[47,d-20,8]]){g.fillStyle='#0f1016';dot(g,x,y,r,r*.82);g.fill();g.strokeStyle=INK;g.lineWidth=1.3;g.stroke();g.strokeStyle='rgba(190,205,255,.35)';g.lineWidth=1.2;g.beginPath();g.arc(x-1,y-1,r*.6,3.6,4.9);g.stroke();g.fillStyle='#0f1016';poly(g,x-2,y-r*.8,x+2,y-r*.8,x+3,y-r-3,x-3,y-r-3);g.fill()}
    g.fillStyle='#e8dcc0';g.save();g.translate(20,-h+d*.55);g.rotate(-.18);g.fillRect(-13,-8,26,16);g.strokeStyle=INK;g.lineWidth=1.2;g.strokeRect(-13,-8,26,16);label(g,'PIZZA',0,0,6,'#b3202e',DISPLAY);g.restore()
    return
  }
  inkRect(g,0,-h,w,d+h,2);g.strokeStyle=INK;g.lineWidth=1.3;line(g,0,fy,w,fy)
  g.fillStyle='rgba(255,255,255,.16)';g.fillRect(1,fy-1.4,w-2,1.4)
}
function hazard(g,x,y,w,h,a='#f2b90f',b='#15141a'){
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle=a;g.fillRect(x,y,w,h);g.fillStyle=b
  for(let i=x-h;i<x+w+h;i+=13){poly(g,i,y+h,i+6.5,y+h,i+6.5+h,y,i+h,y);g.fill()}
  g.restore()
}
function paintBarrierH(g,v,w,d){
  const h=30
  g.fillStyle='rgba(0,0,0,.5)';rr(g,-3,d-8,w+9,13,5);g.fill()
  if(v===0){
    const t0=-h+d*.3,t1=-h+d*.7
    g.fillStyle=lin(g,0,t1,0,d,[0,'#6f7480',.68,'#8d929e',.72,'#b0b5c0',1,'#6a6f7b']);poly(g,3,t1,w-3,t1,w-2,d-9,w,d,0,d,2,d-9);g.fill()
    hazard(g,6,t1+4,w-12,9)
    for(let i=0;i<70;i++){g.fillStyle=R()<.5?'rgba(0,0,0,.14)':'rgba(255,255,255,.1)';g.fillRect(R()*w,t1+R()*(d-t1),1.6,1.2)}
    g.strokeStyle='rgba(20,20,30,.55)';g.lineWidth=1;line(g,2,d-9,w-2,d-9);line(g,w/2,t1,w/2,d)
    g.strokeStyle='rgba(255,95,168,.6)';g.lineWidth=1.3;g.beginPath();g.moveTo(w*.6,d-13);g.bezierCurveTo(w*.66,d-24,w*.7,d-4,w*.76,d-15);g.bezierCurveTo(w*.8,d-22,w*.84,d-8,w*.9,d-14);g.stroke()
    for(const x of[12,w-12]){g.fillStyle='#ff8a1e';dot(g,x,d-4.5,2.2);g.fill()}
    g.fillStyle=lin(g,0,t0,0,t1,[0,'#c5cad4',1,'#a0a5b0']);g.fillRect(3,t0,w-6,t1-t0)
    ink(g,[3,t0,w-3,t0,w-3,t1,w-2,d-9,w,d,0,d,2,d-9,3,t1],2);g.strokeStyle=INK;g.lineWidth=1.1;line(g,3,t1,w-3,t1)
  }else{
    const py=-h+d/2
    g.strokeStyle=INK;g.lineWidth=4.6;g.lineCap='round';for(const x of[13,w-13]){line(g,x,py+4,x-3,d);line(g,x,py+4,x+3,1)}
    g.strokeStyle='#e8a33a';g.lineWidth=2.4;for(const x of[13,w-13]){line(g,x,py+4,x-3,d);line(g,x,py+4,x+3,1)}
    hazard(g,1,py,w-2,11,'#f4f6fa','#1f4fa8');label(g,'COMEDY LINE · DO NOT CROSS',w/2,py+5.8,5.4,'#0b1c40',DISPLAY,w-16)
    g.fillStyle='rgba(244,246,250,.0)';inkRect(g,1,py,w-2,11,1.8)
    hazard(g,7,py+17,w-14,5,'#f4f6fa','#1f4fa8');inkRect(g,7,py+17,w-14,5,1.3)
    g.fillStyle='#22232c';g.fillRect(w-17,py-5,8,5);g.fillStyle='#ffb52e';g.beginPath();g.ellipse(w-13,py-5,5,6,0,Math.PI,0);g.fill();g.strokeStyle=INK;g.lineWidth=1.2;g.stroke()
  }
}
function paintBarrierV(g,v,w,d){
  const h=30
  g.fillStyle='rgba(0,0,0,.5)';rr(g,-2,2,w+8,d+2,5);g.fill()
  if(v===0){
    g.fillStyle=lin(g,0,0,w,0,[0,'#5f6470',.3,'#8d929e',.7,'#858a96',1,'#4d525e']);g.fillRect(0,-h+6,w,d-6)
    g.fillStyle=lin(g,0,-h,0,d-h,[0,'#a7acb7',1,'#c9ced8']);g.fillRect(w*.3,-h,w*.4,d)
    g.strokeStyle='rgba(20,20,30,.5)';g.lineWidth=1;line(g,0,-h+d/2,w,-h+d/2)
    g.fillStyle=lin(g,0,d-h,0,d,[0,'#8d929e',1,'#666b77']);poly(g,w*.3,d-h,w*.7,d-h,w*.78,d-9,w,d,0,d,w*.22,d-9);g.fill()
    hazard(g,w*.32,d-h+4,w*.36,9)
    ink(g,[w*.3,-h,w*.7,-h,w*.7,d-h,w*.78,d-9,w,d,0,d,w*.22,d-9,w*.3,d-h],2)
    g.strokeStyle=INK;g.lineWidth=1.1;line(g,w*.3,d-h,w*.7,d-h)
  }else{
    const a=(y)=>{g.strokeStyle=INK;g.lineWidth=4.4;g.lineCap='round';line(g,w/2,y-h+2,2,y);line(g,w/2,y-h+2,w-2,y);g.strokeStyle='#e8a33a';g.lineWidth=2.2;line(g,w/2,y-h+2,2,y);line(g,w/2,y-h+2,w-2,y)}
    a(7)
    g.save();g.translate(w/2-4,-h+8);g.fillStyle='#f4f6fa';g.fillRect(0,0,8,d-10);g.fillStyle='#1f4fa8';for(let y=0;y<d-10;y+=13)g.fillRect(0,y,8,6.5);g.restore()
    inkRect(g,w/2-4,-h+8,8,d-10,1.6)
    a(d-1)
    g.fillStyle='#ffb52e';g.beginPath();g.ellipse(w/2,d-h-1,4.6,5.6,0,Math.PI,0);g.fill();g.strokeStyle=INK;g.lineWidth=1.2;g.stroke()
  }
}

// ---------------------------------------------------------------- caches
let tileMap,scale=1,maxScale=1.5,frame=0
const sprites=new Map(),tiles=new Map(),infos=new WeakMap()
let view={x0:-1e9,y0:-1e9,x1:1e9,y1:1e9}
/** Cap sprite and ground resolution (device pixels per world pixel, 1–2). */
export function setDetail(max){maxScale=Math.min(2,Math.max(1,max))}

function infoOf(b){
  let i=infos.get(b)
  if(i&&i.x===b.x&&i.y===b.y&&i.w===b.w&&i.h===b.h)return i
  const h=hash(b.x*7+b.w,b.y*13+b.h),building=b.kind==='club'||b.kind==='shop'
  i={x:b.x,y:b.y,w:b.w,h:b.h,building,seed:h,t:-1e9,a:1,ph:(h%628)/100}
  if(building){i.st=styleOf(b);i.key=`b|${b.kind}|${b.club}|${b.x}|${b.y}|${b.w}|${b.h}`}
  else if(b.kind==='car'){i.v=h%CARS.length;i.dir=h>>4&1?1:-1;i.lit=(h>>6)%5<3;i.hz=b.w>=b.h;i.key=`car|${i.v}|${i.dir}|${i.lit}|${b.w}|${b.h}`}
  else if(b.kind==='crate'){i.v=h%4;i.key=`crate|${i.v}|${b.w}|${b.h}`}
  else if(b.kind==='barrier'){i.v=(h>>3)%2;i.hz=b.w>=b.h;i.key=`bar|${i.v}|${b.w}|${b.h}`}
  else i.key=`box|${b.w}|${b.h}`
  infos.set(b,i);return i
}
function spriteOf(b,i){
  let s=sprites.get(i.key)
  if(s){s.f=frame;return s}
  const hk=b.h*K
  if(i.building){
    const meta={fans:[],bulbs:[],blink:[],steam:[],sign:null,ufo:null}
    R=rng(i.seed^0x51ed)
    s={mx:BM,my:BT+WALL,w:b.w+BM*2,h:BT+hk+WALL+BB,meta,big:true}
    s.cv=make(s.w,s.h,scale,g=>paintBuilding(g,b,i.st,meta))
  }else{
    R=rng(hash(i.v+3,b.w*31+b.h)^0x77)
    const mx=18,my=b.kind==='car'?48:44
    s={mx,my,w:b.w+mx*2,h:hk+my+16}
    s.cv=make(s.w,s.h,scale,g=>{
      g.translate(mx,my)
      if(b.kind==='car'){if(i.hz){g.scale(b.w/120,hk/45);paintCarH(g,CARS[i.v],i.dir,i.lit)}else{g.scale(b.w/61,hk/89);paintCarV(g,CARS[i.v],i.dir,i.lit)}}
      else if(b.kind==='crate'){g.scale(b.w/55,hk/41);paintCrate(g,i.v)}
      else if(b.kind==='barrier'){if(i.hz)paintBarrierH(g,i.v,b.w,hk);else paintBarrierV(g,i.v,b.w,hk)}
      else{g.fillStyle='#3a3d4a';g.fillRect(0,hk-30,b.w,30);g.fillStyle='#5a5e6e';g.fillRect(0,-30,b.w,hk);inkRect(g,0,-30,b.w,hk+30,2)}
    })
  }
  s.f=frame;sprites.set(i.key,s)
  // Drop building sprites that have scrolled away once there are plenty.
  let big=0;for(const v of sprites.values())if(v.big)big++
  if(big>12)for(const[k,v]of sprites)if(v.big&&v.f<frame-1&&big>10){sprites.delete(k);big--}
  return s
}

// ---------------------------------------------------------------- ground
const PAD=30,CELL=40,TILE=512
const layouts=new WeakMap()
function layoutOf(map){
  let L=layouts.get(map)
  if(L&&L.n===map.blocks.length)return L
  const builds=map.blocks.filter(b=>b.kind==='club'||b.kind==='shop')
  const r=rng(hash(map.w,map.h)^builds.length*977)
  const gw=Math.ceil(map.w/CELL),gh=Math.ceil(map.h/CELL),occ=new Uint8Array(gw*gh)
  for(const b of builds){
    const x0=Math.max(0,Math.floor((b.x-PAD-4)/CELL)),x1=Math.min(gw-1,Math.floor((b.x+b.w+PAD+3)/CELL))
    const y0=Math.max(0,Math.floor((b.y-PAD-4)/CELL)),y1=Math.min(gh-1,Math.floor((b.y+b.h+PAD+3)/CELL))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)occ[y*gw+x]=1
  }
  const free=(x,y)=>x>=0&&y>=0&&x<map.w&&y<map.h&&!occ[(y/CELL|0)*gw+(x/CELL|0)]
  // Streets are the corridors left between footprints: wherever the free run
  // across a corridor keeps the same extent for a stretch, that is a road.
  const roads=[]
  const scan=(n,m,at,h)=>{
    const runs=new Map()
    for(let i=0;i<n;i++)for(let j=0;j<m;){
      if(at(i,j)){j++;continue}
      let k=j;while(k<m&&!at(i,k))k++
      if(k-j>=3&&k-j<=13){const key=j*1000+k;let a=runs.get(key);if(!a)runs.set(key,a=[]);a.push(i)}
      j=k
    }
    for(const[key,list]of runs){
      const j=key/1000|0,k=key%1000
      for(let s=0,q=1;q<=list.length;q++)if(q===list.length||list[q]!==list[q-1]+1){
        if(q-s>=5)roads.push({h,a0:list[s]*CELL,a1:(list[q-1]+1)*CELL,mid:(j+k)/2*CELL,width:(k-j)*CELL,edge:j===0||k===m})
        s=q
      }
    }
  }
  scan(gw,gh,(i,j)=>occ[j*gw+i],true);scan(gh,gw,(i,j)=>occ[i*gw+j],false)
  const near=(x,y,d)=>{let best=null,bd=d;for(const b of builds){const dx=Math.max(b.x-x,0,x-b.x-b.w),dy=Math.max(b.y-y,0,y-b.y-b.h),dd=Math.hypot(dx,dy);if(dd<bd){bd=dd;best=b}}return best}
  const puddles=[],decals=[],blotches=[]
  const area=map.w*map.h
  for(let i=0;i<area/60000;i++){
    const x=r()*map.w,y=r()*map.h,rad0=24+r()*46
    if(!free(x,y)||!free(x-rad0,y)||!free(x+rad0,y))continue
    const blobs=[];for(let k=0,n=3+r()*3|0;k<n;k++)blobs.push({dx:(r()-.5)*rad0*1.5,dy:(r()-.5)*rad0*.9,rx:rad0*(.45+r()*.5),ry:rad0*(.36+r()*.36)})
    const nb=near(x,y,460),st=nb&&styleOf(nb)
    puddles.push({x,y,r:rad0*1.7,blobs,c:st?(r()<.7?st.neon:st.neon2):null,p:r()*9,s:[r(),r(),r()]})
  }
  const kinds=['crack','crack','stain','stain','manhole','grate','litter','litter','litter','tyre','patch','patch']
  for(let i=0;i<area/26000;i++){
    const x=r()*map.w,y=r()*map.h,kind=kinds[r()*kinds.length|0]
    if(kind!=='litter'&&!free(x,y))continue
    decals.push({x,y,kind,s:r()*1e9|0,r:90,steam:kind==='manhole'&&r()<.6})
  }
  for(const rd of roads)if(rd.a1-rd.a0>420&&!rd.edge&&rd.width>=160)for(let a=rd.a0+210;a<rd.a1-160;a+=520)decals.push({x:rd.h?a:rd.mid+rd.width/4,y:rd.h?rd.mid+rd.width/4:a,kind:'arrow',h:rd.h,s:1,r:70})
  for(let i=0;i<area/150000;i++)blotches.push({x:r()*map.w,y:r()*map.h,r:160+r()*300,d:r()<.55})
  L={n:map.blocks.length,builds,roads,puddles,decals,blotches,free,manholes:decals.filter(d=>d.steam)}
  layouts.set(map,L);tiles.clear();return L
}

function paintPuddle(g,p){
  g.save();g.beginPath()
  for(const b of p.blobs){g.moveTo(p.x+b.dx+b.rx,p.y+b.dy);g.ellipse(p.x+b.dx,p.y+b.dy,b.rx,b.ry,0,0,TAU)}
  g.strokeStyle='rgba(2,3,8,.3)';g.lineWidth=5;g.stroke()
  g.fillStyle='#06070f';g.fill();g.clip()
  g.fillStyle=lin(g,0,p.y-p.r*.6,0,p.y+p.r*.6,[0,'rgba(74,88,150,.5)',.6,'rgba(30,36,74,.35)',1,'rgba(10,12,30,.1)']);g.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2)
  if(p.c)for(let k=0;k<3;k++){const x=p.x+(p.s[k]-.5)*p.r*1.3,w=5+p.s[k]*13;g.fillStyle=lin(g,x-w,0,x+w,0,[0,rgba(p.c,0),.5,rgba(p.c,.5-k*.1),1,rgba(p.c,0)]);g.fillRect(x-w,p.y-p.r,w*2,p.r*2)}
  g.fillStyle='rgba(235,240,255,.16)';g.fillRect(p.x+(p.s[1]-.5)*p.r,p.y-p.r,2.4,p.r*2)
  g.restore()
  g.strokeStyle='rgba(170,190,255,.26)';g.lineWidth=1.3
  for(const b of p.blobs){g.beginPath();g.ellipse(p.x+b.dx,p.y+b.dy,b.rx-1.5,b.ry-1.5,0,.5,2.3);g.stroke()}
}
function paintDecal(g,d){
  const q=rng(d.s),{x,y}=d
  if(d.kind==='crack'){
    for(let pass=0;pass<2;pass++){const q2=rng(d.s);g.strokeStyle=pass?'rgba(2,2,6,.7)':'rgba(120,125,150,.16)';g.lineWidth=pass?1.5:1;g.beginPath();let px=x+pass*0+(!pass?1.4:0),py=y+(!pass?1.6:0),a=q2()*TAU;g.moveTo(px,py)
      for(let i=0;i<9;i++){a+=(q2()-.5)*1.3;px+=Math.cos(a)*(9+q2()*13);py+=Math.sin(a)*(9+q2()*13);g.lineTo(px,py);if(i===4){const bx=px+Math.cos(a+1.1)*22,by=py+Math.sin(a+1.1)*22;g.lineTo(bx,by);g.moveTo(px,py)}}
      g.stroke()}
  }else if(d.kind==='stain'){
    const rr0=22+q()*36;g.fillStyle=rad(g,x,y,rr0,[0,'rgba(2,2,6,.5)',.7,'rgba(2,2,6,.22)',1,'rgba(2,2,6,0)']);dot(g,x,y,rr0,rr0*(.6+q()*.4));g.fill()
    if(q()<.5){g.strokeStyle='rgba(150,90,230,.16)';g.lineWidth=3;dot(g,x,y,rr0*.5,rr0*.36);g.stroke();g.strokeStyle='rgba(70,220,190,.13)';g.lineWidth=2;dot(g,x,y,rr0*.36,rr0*.25);g.stroke()}
  }else if(d.kind==='manhole'){
    g.fillStyle='rgba(0,0,0,.45)';dot(g,x,y,22);g.fill();g.fillStyle=rad(g,x-5,y-6,22,[0,'#4d5262',1,'#22242f']);dot(g,x,y,19);g.fill()
    g.strokeStyle='#0c0d14';g.lineWidth=2;dot(g,x,y,19);g.stroke();dot(g,x,y,13.5);g.stroke();g.lineWidth=1.3
    for(let i=0;i<8;i++){const a=i*TAU/8;line(g,x+Math.cos(a)*5,y+Math.sin(a)*5,x+Math.cos(a)*13,y+Math.sin(a)*13)}
    g.strokeStyle='rgba(190,200,230,.3)';g.lineWidth=1.2;g.beginPath();g.arc(x,y,18,3.5,4.9);g.stroke()
  }else if(d.kind==='grate'){
    g.fillStyle='#07080d';rr(g,x-24,y-11,48,22,3);g.fill();g.strokeStyle='#4a4f60';g.lineWidth=2.4;g.stroke()
    g.strokeStyle='#3c4050';g.lineWidth=2.6;for(let i=-18;i<=18;i+=7.2)line(g,x+i,y-9,x+i,y+9)
    g.fillStyle='rgba(60,80,140,.25)';g.fillRect(x-22,y+3,44,6)
  }else if(d.kind==='litter'){
    for(let i=0;i<3;i++){const lx=x+(q()-.5)*46,ly=y+(q()-.5)*46;g.save();g.translate(lx,ly);g.rotate(q()*TAU);g.fillStyle=['rgba(232,224,204,.6)','rgba(255,95,168,.5)','rgba(255,210,63,.5)','rgba(95,240,224,.42)'][q()*4|0];g.fillRect(-5,-7,10,14);g.fillStyle='rgba(10,8,14,.5)';g.fillRect(-3.4,-4.6,6.8,1.6);g.fillRect(-3.4,-1.4,4.6,1.1);g.restore()}
  }else if(d.kind==='tyre'){
    const a=q()*TAU,len=90+q()*120,bend=(q()-.5)*.8
    for(const off of[-9,9]){g.strokeStyle='rgba(0,0,0,.34)';g.lineWidth=5;g.lineCap='round';g.beginPath();const ox=Math.cos(a+1.57)*off,oy=Math.sin(a+1.57)*off;g.moveTo(x+ox,y+oy);g.quadraticCurveTo(x+ox+Math.cos(a+bend)*len*.5,y+oy+Math.sin(a+bend)*len*.5,x+ox+Math.cos(a)*len,y+oy+Math.sin(a)*len);g.stroke()}
  }else if(d.kind==='patch'){
    const w=50+q()*110,h=36+q()*80;g.fillStyle=q()<.5?'rgba(0,0,0,.2)':'rgba(140,146,170,.05)';g.fillRect(x,y,w,h);g.strokeStyle='rgba(0,0,0,.34)';g.lineWidth=1.6;g.strokeRect(x,y,w,h)
  }else if(d.kind==='arrow'){
    g.save();g.translate(x,y);if(!d.h)g.rotate(Math.PI/2);g.fillStyle='rgba(214,218,232,.3)';poly(g,-34,-5,6,-5,6,-15,36,0,6,15,6,5,-34,5);g.fill()
    g.fillStyle='rgba(18,19,27,.6)';for(let i=0;i<9;i++)g.fillRect(-30+q()*60,-12+q()*24,3+q()*9,1.4+q()*2);g.restore()
  }
}
function paintTile(g,map,L,x0,y0,x1,y1){
  const hit=(x,y,r)=>x+r>x0&&x-r<x1&&y+r>y0&&y-r<y1
  g.fillStyle='#191b27';g.fillRect(x0,y0,x1-x0,y1-y0)
  for(const b of L.blotches)if(hit(b.x,b.y,b.r)){g.fillStyle=rad(g,b.x,b.y,b.r,b.d?[0,'rgba(4,4,10,.42)',1,'rgba(4,4,10,0)']:[0,'rgba(70,74,104,.2)',1,'rgba(70,74,104,0)']);g.fillRect(b.x-b.r,b.y-b.r,b.r*2,b.r*2)}
  // lanes polished by traffic, then the aggregate
  for(const rd of L.roads){
    const[ax0,ay0,ax1,ay1]=rd.h?[rd.a0,rd.mid-rd.width/2,rd.a1,rd.mid+rd.width/2]:[rd.mid-rd.width/2,rd.a0,rd.mid+rd.width/2,rd.a1]
    if(ax1<x0||ax0>x1||ay1<y0||ay0>y1)continue
    for(const o of[-.25,.25]){const m=rd.mid+rd.width*o,hw=rd.width*.13
      g.fillStyle=rd.h?lin(g,0,m-hw,0,m+hw,[0,'rgba(90,98,140,0)',.5,'rgba(90,98,140,.13)',1,'rgba(90,98,140,0)']):lin(g,m-hw,0,m+hw,0,[0,'rgba(90,98,140,0)',.5,'rgba(90,98,140,.13)',1,'rgba(90,98,140,0)'])
      if(rd.h)g.fillRect(ax0,m-hw,ax1-ax0,hw*2);else g.fillRect(m-hw,ay0,hw*2,ay1-ay0)}
  }
  const q=rng(hash(x0,y0)^0xa5)
  for(const[col,share,big]of[['rgba(0,0,0,.24)',.5,1],['rgba(138,144,178,.12)',.42,1],['rgba(215,225,255,.34)',.08,0]]){g.fillStyle=col;g.beginPath();for(let i=0,n=(x1-x0)*(y1-y0)/70*share;i<n;i++)g.rect(x0+q()*(x1-x0),y0+q()*(y1-y0),big?1+q()*2.2:1.2,big?1+q()*1.6:1.2);g.fill()}
  for(const d of L.decals)if(d.kind==='patch'&&hit(d.x,d.y,200))paintDecal(g,d)
  // paint: centre lines and crossings
  for(const rd of L.roads){
    const[ax0,ay0,ax1,ay1]=rd.h?[rd.a0,rd.mid-rd.width/2,rd.a1,rd.mid+rd.width/2]:[rd.mid-rd.width/2,rd.a0,rd.mid+rd.width/2,rd.a1]
    if(ax1<x0-60||ax0>x1+60||ay1<y0-60||ay0>y1+60||rd.edge)continue
    const wr=rng(hash(rd.a0,rd.mid)),wide=rd.width>=240
    g.save();if(!rd.h){g.transform(0,1,1,0,0,0)}
    // (drawn as if horizontal: along = x, across = y)
    if(rd.width>=160){
      if(wide){g.fillStyle='rgba(226,176,48,.62)';g.fillRect(rd.a0+50,rd.mid-5,rd.a1-rd.a0-100,3);g.fillRect(rd.a0+50,rd.mid+2,rd.a1-rd.a0-100,3)}
      else{g.fillStyle='rgba(214,218,232,.5)';for(let a=rd.a0+56;a<rd.a1-76;a+=66)g.fillRect(a,rd.mid-2,34,4)}
      g.fillStyle='rgba(20,21,30,.75)';for(let a=rd.a0+50;a<rd.a1-50;a+=5+wr()*22)g.fillRect(a,rd.mid-6+wr()*10,2+wr()*9,1+wr()*2.4)
      for(const end of[rd.a0,rd.a1]){
        if(end<=0||end>=(rd.h?map.w:map.h))continue
        const ex=end===rd.a0?end+8:end-38
        g.fillStyle='rgba(214,218,232,.46)';for(let c2=rd.mid-rd.width/2+12;c2<rd.mid+rd.width/2-18;c2+=22)g.fillRect(ex,c2,30,11)
        g.fillStyle='rgba(20,21,30,.7)';for(let i=0;i<rd.width/5;i++)g.fillRect(ex+wr()*30,rd.mid-rd.width/2+wr()*rd.width,2+wr()*8,1+wr()*2)
      }
    }
    g.restore()
  }
  for(const d of L.decals)if(d.kind!=='patch'&&d.kind!=='litter'&&hit(d.x,d.y,d.r+160))paintDecal(g,d)
  // pavements: kerb, slab, joints
  const side=L.builds.filter(b=>b.x-PAD-8<x1&&b.x+b.w+PAD+8>x0&&b.y-PAD-8<y1&&b.y+b.h+PAD+16>y0)
  for(const b of side){g.fillStyle='#090a10';rr(g,b.x-PAD-3,b.y-PAD-3,b.w+PAD*2+6,b.h+PAD*2+15,9);g.fill()}
  for(const b of side){g.fillStyle='#565b70';rr(g,b.x-PAD-1.5,b.y-PAD-1.5,b.w+PAD*2+3,b.h+PAD*2+3,8);g.fill();g.fillStyle='#2c2f3d';rr(g,b.x-PAD,b.y+b.h+PAD-4,b.w+PAD*2,11,[0,0,7,7]);g.fill()}
  for(const b of side){g.fillStyle='#353949';rr(g,b.x-PAD,b.y-PAD,b.w+PAD*2,b.h+PAD*2,7);g.fill()}
  if(side.length){
    g.save();g.beginPath();for(const b of side)g.roundRect(b.x-PAD,b.y-PAD,b.w+PAD*2,b.h+PAD*2,7);g.clip()
    const sq=rng(hash(x0,y0)^0x33)
    const gx0=Math.floor(x0/46)*46,gy0=Math.floor(y0/46)*46
    for(let yy=gy0;yy<y1;yy+=46)for(let xx=gx0;xx<x1;xx+=46){const v=hash(xx,yy)%100;if(v<26){g.fillStyle=v<13?'rgba(0,0,0,.14)':'rgba(170,176,210,.06)';g.fillRect(xx,yy,46,46)}}
    g.strokeStyle='rgba(12,13,20,.62)';g.lineWidth=1.5;g.beginPath()
    for(let xx=gx0;xx<x1;xx+=46){g.moveTo(xx,y0);g.lineTo(xx,y1)}for(let yy=gy0;yy<y1;yy+=46){g.moveTo(x0,yy);g.lineTo(x1,yy)}g.stroke()
    g.strokeStyle='rgba(150,158,196,.1)';g.lineWidth=1;g.beginPath();for(let xx=gx0;xx<x1;xx+=46){g.moveTo(xx+1.5,y0);g.lineTo(xx+1.5,y1)}g.stroke()
    for(const col of['rgba(0,0,0,.26)','rgba(200,205,235,.1)']){g.fillStyle=col;g.beginPath();for(let i=0,n=(x1-x0)*(y1-y0)/320;i<n;i++){const px=x0+sq()*(x1-x0),py=y0+sq()*(y1-y0),pr=.8+sq()*1.8;g.moveTo(px+pr,py);g.arc(px,py,pr,0,TAU)}g.fill()}
    // shade thrown by the walls, deepest behind them
    for(const b of side){g.fillStyle=lin(g,0,b.y-PAD,0,b.y,[0,'rgba(4,4,10,.1)',1,'rgba(4,4,10,.5)']);g.fillRect(b.x-PAD,b.y-PAD,b.w+PAD*2,PAD)}
    g.restore()
  }
  // red carpet for the clubs, doormats for the shops
  for(const b of side)if(b.kind==='club'){
    const st=styleOf(b),cx=b.x+b.w/2,y=b.y+b.h
    g.fillStyle=dark(st.neon,.5);g.fillRect(cx-30,y,60,PAD+2);g.fillStyle=rgba('#e9c46a',.8);g.fillRect(cx-30,y,2.4,PAD+2);g.fillRect(cx+27.6,y,2.4,PAD+2)
    g.fillStyle='rgba(0,0,0,.22)';for(let yy=y+5;yy<y+PAD;yy+=6)g.fillRect(cx-27,yy,54,1.4)
  }
  for(const d of L.decals)if(d.kind==='litter'&&hit(d.x,d.y,60))paintDecal(g,d)
  for(const p of L.puddles)if(hit(p.x,p.y,p.r+8))paintPuddle(g,p)
  // edge of the district
  g.fillStyle='rgba(3,5,15,.78)';if(x0<0)g.fillRect(x0,y0,-x0,y1-y0);if(y0<0)g.fillRect(x0,y0,x1-x0,-y0);if(x1>map.w)g.fillRect(map.w,y0,x1-map.w,y1-y0);if(y1>map.h)g.fillRect(x0,map.h,x1-x0,y1-map.h)
  g.save();g.beginPath();g.rect(-14,-14,map.w+28,map.h+28);g.rect(0,0,map.w,map.h);g.clip('evenodd');hazard(g,-14,-14,map.w+28,map.h+28,'#8a6a10','#0c0c12');g.restore()
  g.strokeStyle=INK;g.lineWidth=3;g.strokeRect(0,0,map.w,map.h)
}

/** Paint the street under everything: asphalt, pavements, puddles and light. */
export function drawGround(c,map,t){
  frame++
  const m=c.getTransform(),zx=Math.hypot(m.a,m.b)||1,zy=Math.hypot(m.c,m.d)||1
  const want=Math.min(maxScale,Math.max(1,Math.ceil(zx*2-.02)/2))
  if(want!==scale){scale=want;tiles.clear();sprites.clear()}
  if(tileMap!==map){tiles.clear();tileMap=map}
  const L=layoutOf(map)
  const vx0=-m.e/zx-48,vy0=-m.f/zy-48,vx1=vx0+c.canvas.width/zx+96,vy1=vy0+c.canvas.height/zy+96
  view={x0:vx0,y0:vy0,x1:vx1,y1:vy1}
  const P=TILE/scale,i0=Math.floor((vx0-90)/P),i1=Math.floor((vx1+90)/P),j0=Math.floor((vy0-90)/P),j1=Math.floor((vy1+90)/P)
  const prevAlpha=c.globalAlpha,prevOp=c.globalCompositeOperation
  // Budget the margin while scrolling. A new viewpoint (spectating a distant
  // player) must have its visible streets in the very first frame.
  let budget=tiles.size?2:1e9
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const key=i+','+j;let tile=tiles.get(key)
    if(!tile){
      if(budget--<=0&&((i+1)*P<vx0||i*P>vx1||(j+1)*P<vy0||j*P>vy1))continue
      const cv=make(P,P,scale,g=>{g.translate(-i*P,-j*P);g.scale(1,K);paintTile(g,map,L,i*P-2,j*P/K-2,(i+1)*P+2,(j+1)*P/K+2)})
      tiles.set(key,tile={cv,f:frame})
    }
    tile.f=frame;c.drawImage(tile.cv,i*P,j*P,P+.5/zx,P+.5/zy)
  }
  const cap=(i1-i0+2)*(j1-j0+2)+6
  if(tiles.size>cap)for(const[k,v]of tiles)if(v.f<frame&&tiles.size>cap-4)tiles.delete(k)

  // Live light on the wet street.
  c.globalCompositeOperation='lighter'
  for(const b of L.builds){
    const fy=(b.y+b.h)*K
    if(b.x+b.w<vx0-80||b.x>vx1+80||fy<vy0-150||fy>vy1+40)continue
    const st=styleOf(b),ph=(hash(b.x,b.y)%628)/100,cx=b.x+b.w/2
    const buzz=Math.sin(t*31+ph*7)>.985?.6:1
    light(c,st.neon,cx,fy+34,b.w*.72,96,(.5+.06*Math.sin(t*1.7+ph))*buzz)
    light(c,'#ffd9a0',cx,fy+12,b.w*.3,26,.2)
    for(let k=0;k<6;k++){
      const sx=b.x+b.w*(.1+.16*k)+Math.sin(t*.8+k*2.1+ph)*3
      c.globalAlpha=(.17+.07*Math.sin(t*2.3+k*1.7+ph))*buzz
      c.drawImage(glow(k%3===1?st.neon2:st.neon),sx-11,fy+2,22,120+26*Math.sin(k*2.4+ph))
    }
  }
  for(const b of map.blocks)if(b.kind==='car'){
    const i=infoOf(b);if(!i.lit)continue
    const cy=(b.y+b.h/2)*K
    if(b.x>vx1+200||b.x+b.w<vx0-200||cy<vy0-200||cy>vy1+200)continue
    if(i.hz){const fx=i.dir>0?b.x+b.w:b.x;light(c,'#fff1c4',fx+i.dir*78,cy+6,104,34,.3);light(c,'#fff1c4',fx+i.dir*26,cy+6,40,20,.3);light(c,'#ff2a3a',(i.dir>0?b.x:b.x+b.w)-i.dir*20,cy+6,34,18,.32)}
    else if(i.dir>0){light(c,'#fff1c4',b.x+b.w/2,(b.y+b.h)*K+56,50,74,.3);light(c,'#fff1c4',b.x+b.w/2,(b.y+b.h)*K+16,40,24,.3)}
    else light(c,'#ff2a3a',b.x+b.w/2,(b.y+b.h)*K+16,44,26,.34)
  }
  c.globalCompositeOperation='source-over'
  // Drizzle rings on the puddles.
  c.lineWidth=1.1
  for(const p of L.puddles){
    const py=p.y*K
    if(p.x<vx0||p.x>vx1||py<vy0||py>vy1)continue
    for(let k=0;k<2;k++){
      const f=(t*.55+p.p+k*.47)%1,n=Math.floor(t*.55+p.p+k*.47),hx=hash(n,k+(p.p*100|0))
      const b=p.blobs[hx%p.blobs.length],x=p.x+b.dx+((hx>>4)%100/100-.5)*b.rx,y=(p.y+b.dy+((hx>>11)%100/100-.5)*b.ry*.8)*K
      c.globalAlpha=(1-f)*.34;c.strokeStyle='#c9d6ff';c.beginPath();c.ellipse(x,y,2+f*13,(2+f*13)*K*.8,0,0,TAU);c.stroke()
    }
  }
  // Steam off the manholes.
  for(const d of L.manholes){
    const y=d.y*K
    if(d.x<vx0-40||d.x>vx1+40||y<vy0-20||y>vy1+90)continue
    for(let k=0;k<4;k++){const f=(t*.22+k/4+d.s%7/7)%1;light(c,'#c8d0e8',d.x+Math.sin(f*5+k*2)*9+f*12,y-f*62,10+f*24,8+f*20,(1-f)*f*.75)}
  }
  c.globalAlpha=prevAlpha;c.globalCompositeOperation=prevOp
}

// ---------------------------------------------------------------- blocks
function animate(c,s,i,ox,oy,t,a){
  const meta=s.meta,st=i.st,ph=i.ph
  const buzz=Math.sin(t*31+ph*7)>.985?.45:1
  c.globalCompositeOperation='lighter'
  if(meta.sign)light(c,st.neon,ox+meta.sign.x,oy+meta.sign.y,meta.sign.rx,meta.sign.ry,a*(.2+.07*Math.sin(t*2.2+ph))*buzz)
  for(const b of meta.blink){
    const on=.5+.5*Math.sin(t*b.rate+ph)
    light(c,b.c,ox+b.x,oy+b.y,b.r,b.r,a*on*.8)
    if(b.dot){c.globalAlpha=a*on;c.fillStyle=b.c;c.beginPath();c.arc(ox+b.x,oy+b.y,b.dot,0,TAU);c.fill()}
  }
  const step=Math.floor(t*7)
  for(const b of meta.bulbs){
    const sp=glow('#ffe9a8')
    for(let k=0;k<b.n;k++){
      const x=ox+b.x0+(b.x1-b.x0)*(k+.5)/b.n,on=(k+step)%3===0
      c.globalAlpha=a*(on?1:.28);c.drawImage(sp,x-(on?5:3),oy+b.y-(on?5:3),on?10:6,on?10:6)
    }
  }
  if(meta.ufo){
    const u=meta.ufo,bob=Math.sin(t*1.6+ph)*1.5
    light(c,'#7df3ff',ox+u.x,oy+u.gy-4,56,20,a*(.3+.14*Math.sin(t*3+ph)))
    for(let k=0;k<10;k++){
      const ang=k*TAU/10+t*.9,z=Math.sin(ang)
      if(z<-.25)continue
      const on=(k+step)%5===0
      light(c,on?'#ffffff':k&1?'#b56bff':'#39f0ff',ox+u.x+Math.cos(ang)*u.rx,oy+u.y+3+z*u.ry+bob*.3,on?8:5,on?8:5,a*(.55+.45*z))
    }
  }
  c.globalCompositeOperation='source-over'
  c.strokeStyle='rgba(196,206,226,.55)';c.lineWidth=1.6;c.lineCap='round';c.globalAlpha=a
  for(const f of meta.fans){
    const sp=t*9+f.p
    c.beginPath()
    for(let k=0;k<3;k++){const ang=sp+k*TAU/3;c.moveTo(ox+f.x,oy+f.y);c.lineTo(ox+f.x+Math.cos(ang)*f.r,oy+f.y+Math.sin(ang)*f.r*K)}
    c.stroke()
  }
  for(const v of meta.steam)for(let k=0;k<4;k++){
    const f=(t*.3+k/4+v.p)%1
    light(c,'#c8d0e8',ox+v.x+Math.sin(f*4+k*2+v.p)*6+f*14,oy+v.y-f*44,7+f*18,6+f*15,a*(1-f)*Math.min(1,f*5)*.5)
  }
}

/**
 * Draw one building or obstacle. `fade` thins it out so actors standing
 * behind it stay readable; the change is eased over a few frames.
 */
export function drawBlock(c,b,t,fade){
  const i=infoOf(b),s=spriteOf(b,i)
  const target=fade?(i.building?.26:.42):1,dt=t-i.t
  i.a=t===0||dt<0||dt>.5?target:i.a+(target-i.a)*Math.min(1,dt*10)
  i.t=t
  const prevAlpha=c.globalAlpha,prevOp=c.globalCompositeOperation,a=i.a*prevAlpha
  const ox=b.x,oy=b.y*K-(i.building?WALL:0)
  c.globalAlpha=a
  if(i.building){
    c.drawImage(s.cv,ox-s.mx,b.y*K-s.my,s.w,s.h)
    animate(c,s,i,ox,oy,t,a)
    if(i.a<.97){
      // while faded, keep the footprint legible as a neon ghost
      c.globalAlpha=(1-i.a)*.9*prevAlpha;c.strokeStyle=i.st.neon;c.lineWidth=2;c.setLineDash([12,9]);c.lineDashOffset=-t*22
      c.strokeRect(b.x+2,b.y*K+2,b.w-4,b.h*K-4);c.setLineDash([])
      c.globalAlpha=(1-i.a)*.1*prevAlpha;c.fillStyle=i.st.neon;c.fillRect(b.x,b.y*K,b.w,b.h*K)
    }
  }else{
    c.drawImage(s.cv,ox-s.mx,b.y*K-s.my,s.w,s.h)
    if(b.kind==='barrier'&&i.v===1){
      const on=Math.sin(t*6+i.ph)>0
      if(on){c.globalCompositeOperation='lighter';const hk=b.h*K;if(i.hz)light(c,'#ffb52e',b.x+b.w-13,b.y*K-30+hk/2-8,20,20,a);else light(c,'#ffb52e',b.x+b.w/2,b.y*K+hk-34,20,20,a)}
    }
  }
  c.globalAlpha=prevAlpha;c.globalCompositeOperation=prevOp
}
