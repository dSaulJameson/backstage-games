import {actionLabel,actionText} from '../input.js'
// Shared arcade renderer. The art is supplied by the host's live roster.
// A call's lookup is scoped to its own match, even with interleaved rooms.
import { TEAMS, T, COLS, TILE, PRESENTS } from './config.js';
import { aimDirection } from './game.js';
import { scenery } from './scenery.js';
import { stageImage } from '../../stages.js';
import { getPaint } from '../../paint.js';
const tables = new WeakMap(), byState = new WeakMap(), views = new WeakMap();
const powers = { dash:'soccer', blast:'golf', counter:'cookies', stun:'timeout', slam:'chord', drain:'haze' };
const powerLabels = {
  soccer:'BANK SHOT', golf:'LOB', timeout:'TIME OUT', haze:'SLOW CLOUD', stink:'STINK',
  chord:'SOUND WAVE', laser:'BEAM', cookies:'BAIT', mustard:'SLIP'
};
const cameos = { 'joe-derosa':'stink', 'ben-avery':'laser', 'crack-amico':'chord', 'tim-dillon':'mustard' };
let current;
export const character = id => current.get(id);
function table(roster) {
  if (!tables.has(roster)) tables.set(roster, new Map(roster.map(f => [f.id,{
    id:f.id, size:1, name:f.name.length<=11 ? f.name : f.name.split(' ')[0]+' '+f.name.split(' ').at(-1)[0]+'.',
    special:cameos[f.id] ?? powers[f.move?.kind] ?? 'golf'
  }])));
  return tables.get(roster);
}
function scoped(t, fn) {
  const before=current; current=t;
  try { return fn(); } finally { current=before; }
}
export function withGraphics(game) {
  return {
    ...game,
    create(options) {
      const roster=table(options.roster);
      const state=scoped(roster,()=>game.create(options));
      byState.set(state,roster);
      return state;
    },
    bot(s,i,dt) {
      return {mx:0,my:0,a:false,b:false,c:false,aHeld:false,bHeld:false,cHeld:false,
        ...scoped(byState.get(s),()=>game.bot(s,i,dt))};
    },
    step(s,inputs,dt) {return scoped(byState.get(s),()=>game.step(s,inputs,dt));},
    draw(g,s,dt) {
      g.ctx.save();
      try {scoped(byState.get(s),()=>game.draw(view(g,game.id),s,dt));}
      finally {g.ctx.restore();}
    },
    onEvents(g,events) {
      if (g?.ctx && game.onEvents) scoped(table(g.roster),()=>game.onEvents(view(g,game.id),events));
    }
  };
}

export function circle(ctx,x,y,r,fill) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
export function oval(ctx,x,y,rx,ry,fill) {
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
const ink='#100c21', gold='#ffcf39', white='#fff7e7';
export const backdrops = {
  boxing:'mothership', stack:'store', fruitcake:'stand', monster:'creek', redlight:'stand',
  cookies:'cellar', lasers:'mothership', rock:'cellar', tug:'creek', snowball:'stand', hotdogs:'store'
};
function box(c,x,y,w,h,r,fill,stroke,lw=2) {
  c.beginPath(); c.roundRect(x,y,w,h,Math.min(r,6));
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
}
function text(ctx,str,x,y,o={}) {
  const size=o.size||17;
  ctx.font=o.weight==='normal'?'700 '+(size+2)+'px Barlow, sans-serif':size+'px Anton, Impact, sans-serif';
  ctx.textAlign=o.align||'center';ctx.textBaseline=o.baseline||'middle';
  if(o.stroke){ctx.lineJoin='round'; ctx.lineWidth=o.strokeWidth||4; ctx.strokeStyle=o.stroke;ctx.strokeText(str,x,y);}
  ctx.fillStyle=o.color||ink; ctx.fillText(str,x,y,o.maxWidth||2000);
}
export function clock(g,seconds,x=640,y=39) {
  const t=Math.max(0,Math.ceil(seconds));
  const c=g.ctx;
  c.save();c.translate(x,y);c.transform(1,0,-.14,1,0,0);
  const hot=t<=10,accent=hot?'#ffa181':gold;
  const steel=c.createLinearGradient(0,-25,0,24);
  steel.addColorStop(0,hot?'#ce3054':'#272c55');
  steel.addColorStop(1,hot?'#650c28':'#090c21');
  g.box(-55,-23,110,49,4,'#0709119e');
  g.box(-55,-25,110,47,4,steel,accent,2);
  c.fillStyle=accent;
  c.fillRect(-46,16,92*Math.min(1,Math.max(0,seconds/10)),4);
  for (const sign of [-1,1]){
    for(let k=0;k<2;k++){
      c.fillStyle=k?'#ffffff88':accent;
      c.fillRect(sign*(60+k*6)-2,-14,4,25);
    }
  }
  c.restore();
  g.text(Math.floor(t/60)+':'+String(t%60).padStart(2,'0'),x,y-3,{size:27,color:white});
}
// Tall cutout for player panels; keep the score row fixed during portrait load.
function badge(g,id,team,x,y,h) {
  const c=g.ctx,w=h*1.05;
  c.save();c.beginPath();c.roundRect(x,y,w,h,4);c.clip();
  const shade=c.createLinearGradient(x,y+h,x+w,y);
  shade.addColorStop(0,team.dark);shade.addColorStop(1,team.color+'55');
  c.fillStyle=shade;c.fillRect(x,y,w,h);
  if(!g.bust?.(c,id,x+w/2,y+h*1.32,h*1.29))g.head(c,id,x+w/2,y+h*.5,h*.94);
  c.restore();
}
// A complete crouched drawing seats the rider on both bikes. Register the
// forward grip (not the image centre), so long arms do not miss the bars.
export function rider(g,id,gripX,gripY,h,lean=0,cheer=false) {
  const pose=getPaint(id,cheer?'win':'grab');
  if(!pose)return false;
  const c=g.ctx;
  const height=cheer?h*1.38:h;
  const width=height*pose.w/pose.h;
  c.save();
  c.translate(gripX,gripY);
  if(!cheer)c.rotate(lean);
  // For a celebration, stand on the footboard with both arms overhead.
  const x=cheer?-h*.37-width*.5:-width*.9;
  c.drawImage(pose.image,pose.x,pose.y,pose.w,pose.h,x,h*.70-height,width,height);
  c.restore();
  return true;
}
const poses={cheer:'win',walk1:'run',walk2:'run',throw:'punch'};
function view(g,id) {
  const c=g.ctx;
  let cache=views.get(c);
  if(!cache||cache.id!==id){cache={id,fx:[]};views.set(c,cache);}
  const fx=cache.fx;
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function body(x,y,id,team,o={}) {
    c.save(); c.translate(x,y-(reduce?0:o.bob||0));c.rotate(o.tilt||0);
    const height=84*(o.scale??1);
    const action=poses[o.pose]||o.pose||'idle';
    // Translate into the crouch without stretching the artist's face or limbs.
    if(o.squash&&!reduce)c.translate(0,height*.048*Math.max(-1,Math.min(1,o.squash)));
    // A cool edge light keeps dark wardrobes readable against club interiors.
    if(backdrops[cache.id]&&cache.id!=='snowball'){
      c.shadowColor='#93dcff99';c.shadowBlur=4;c.shadowOffsetX=-1;
    }
    const time=reduce&&action==='idle'?0:(g.time||0)+(team||0)*.137;
    g.body(c,id,0,0,height,o.flip?-1:1,action,Math.min(1,Math.max(0,o.progress??.35)),time);
    c.restore();
  }
  function snowPerson(x,y,id,team,o={}) {
    const col=TEAMS[team];
    c.save();c.translate(x,y);c.rotate(o.tilt||0);c.scale(o.scale||1,o.scale||1);
    const snow=c.createRadialGradient(-10,-39,4,0,-26,27);
    snow.addColorStop(0,white);snow.addColorStop(.65,'#dbfaff');snow.addColorStop(1,'#72b2e2');
    oval(c,0,0,29,7,'#0b19494d');
    for(const d of [-1,1]){
      c.beginPath();c.moveTo(18*d,-26);c.lineTo(36*d,-40);c.lineTo(36*d,-46);
      c.moveTo(34*d,-38);c.lineTo(41*d,-39);c.lineWidth=3;c.strokeStyle='#502a32';c.stroke();
    }
    circle(c,0,-25,28,col.dark);circle(c,0,-26,26,snow);
    circle(c,0,-59,26,white);g.head(c,id,0,-60,46);
    box(c,9,-38,10,22,3,col.color,col.dark);
    box(c,-23,-41,46,9,5,col.color,col.dark);
    circle(c,0,-21,3,ink);circle(c,0,-13,3,ink);c.restore();
  }
  function puff(x,y,count,o={}) {
    for(let i=0;i<Math.min(24,reduce?3:count);i++) {
      const a=i*2.4,speed=(o.speed||130)*(.5+(i%7)/13);
      fx.push({x,y,dx:speed*Math.cos(a),dy:speed*Math.sin(a)-(o.lift||0),grav:o.grav??135,
        color:o.colors?.[i%o.colors.length]||gold,r:o.size||4,t:0,life:o.life||.45,
        shape:o.shape,stroke:o.stroke,angle:a});
    }
  }
  function ring(x,y,r,color,o={}) {fx.push({x,y,r,color,t:0,life:o.life||.45,ring:o});}
  function callout(x,y,str,team,o={}) {fx.push({x,y,str,team,t:0,life:o.life||.9,o});}
  function effects(dt) {
    if(fx.length>360)fx.splice(0,fx.length-360);
    c.save();
    for(let i=fx.length-1;i>=0;i--) {
      const f=fx[i],t=f.t+=dt||0,u=t/f.life;
      if(u>=1){fx.splice(i,1);continue;}
      c.globalAlpha=Math.min(1,(1-u)*3);
      if(f.str){
        const size=f.o.size||23, pop=reduce?1:1+.17*Math.sin(Math.PI*Math.min(1,u*5));
        const y=f.y-(reduce?0:Math.sqrt(u)*(f.o.rise??36));
        c.save();c.translate(f.x,y);c.scale(pop,pop);
        text(c,f.str,0,3,{size,color:ink,stroke:ink,strokeWidth:8});
        text(c,f.str,0,0,{size,color:f.o.color||white,stroke:f.team?.dark||ink,strokeWidth:5});
        c.restore();
      }else if(f.ring){
        const radius=reduce?f.r:Math.max(0,(f.ring.from||0)*(1-u)**2+f.r*u*(2-u));
        c.beginPath();c.arc(f.x,f.y,radius,0,Math.PI*2);c.strokeStyle=f.color;
        c.lineWidth=(f.ring.width||4)*(1-u*.85);c.stroke();
      }else {
        const x=f.x+t*f.dx,y=f.y+t*f.dy+t*t*f.grav/2,r=f.r*(1-u*.72);
        if(f.shape==='star'||f.shape==='note'){
          c.save();c.translate(x,y);c.rotate(f.angle+t*4);
          c.beginPath();
          if(f.shape==='note'){
            c.ellipse(-r*.42,r*.56,r*.65,r*.46,-.45,0,Math.PI*2);
            c.moveTo(0,r*.6);c.lineTo(0,-r*1.4);c.lineTo(r,-r*.6);c.lineTo(r*.25,-r*.74);c.lineTo(r*.25,r*.6);
          }else for(let k=0;k<10;k++){
            const radius=(k%2?.64:1.45)*r;
            c.lineTo(radius*Math.cos(k*Math.PI/5),radius*Math.sin(k*Math.PI/5));
          }
          c.closePath();
          if(f.stroke){c.strokeStyle=f.stroke;c.lineWidth=1.7;c.stroke();}
          c.fillStyle=f.color;c.fill();c.restore();
        }else circle(c,x,y,r,f.color);
      }
    }
    c.restore();
  }
  function background(name,fallback) {
    if(scenery(c,id,reduce?0:g.time))return true;
    c.fillStyle=fallback;c.fillRect(0,0,1280,720);
    const art=backdrops[id] && stageImage(backdrops[id],g.preview);
    if(!art?.complete || !art.naturalWidth)return false;
    c.drawImage(art,0,0,1280,720);
    const fade=c.createLinearGradient(0,0,0,720);
    fade.addColorStop(0,'#0c09168d');
    fade.addColorStop(.28,'#0c09165c');
    fade.addColorStop(.74,id==='monster'?'#0c0916cc':'#0c091699');
    fade.addColorStop(1,'#0c0916e6');
    c.fillStyle=fade;c.fillRect(0,0,1280,720);
    if(id!=='snowball'){
      const wash=c.createRadialGradient(640,350,125,640,350,727);
      wash.addColorStop(0,'#09062417');wash.addColorStop(1,'#040621c9');
      c.fillStyle=wash;c.fillRect(0,0,1280,720);
      for(const sign of [-1,1]){
        const x=640+sign*480,tx=640+sign*(210+(reduce?0:130*Math.sin(g.time*.78)));
        const beam=c.createLinearGradient(x,0,tx,685);
        beam.addColorStop(0,sign<0?'#2fcfff54':'#ff5c8547');beam.addColorStop(1,'#4438ff00');
        c.beginPath();c.moveTo(x-19,0);c.lineTo(x+19,0);c.lineTo(tx+180,685);c.lineTo(tx-180,685);
        c.fillStyle=beam;c.fill();
      }
    }
    return true;
  }
  // Three-letter keycaps fit the rhythm lanes and the fishing reel.
  let icons;
  const compact={Space:'Spc',Enter:'Ent',Backspace:'Bk',PageDown:'Pg↓',PageUp:'Pg↑',Insert:'Ins',Delete:'Del',Bottom:'Bot',Right:'R',Left:'L'};
  const short=k=>compact[k]||k.replace('Num ','N').replace(' Shift','⇧').slice(0,3);
  return {...g,w:1280,h:720,teams:TEAMS,box:(...a)=>box(c,...a),
    text(str,...args){
      const prompt=typeof str==='string'&&/\b(?:mash|hold|press) [ABC]\b/i.test(str);
      text(c,prompt?actionText(str):str,...args);
    },
    character:body,badge:(...a)=>badge(g,...a),snowPerson,puff,ring,callout,effects,background,image:()=>null,
    renderer:{
      get controls(){
        const a=actionLabel('A'),b=actionLabel('B'),c=actionLabel('C');
        if(!icons||icons.a!==a||icons.b!==b||icons.c!==c){
          icons={a,b,c,rows:Array(4).fill({throw:short(a),build:short(b),special:short(c)})};
        }
        return icons.rows;
      },
      handleEvents(events) {
      for(const e of events)if(Number.isFinite(e.x)) {
        const col=TEAMS[e.player],x=Math.max(142,Math.min(1138,e.x)),y=Math.max(163,e.y-52);
        if(/hit|throw|freeze|break|special|splat|build|out|pickup|bounce/i.test(e.type))
          puff(e.x,e.y,e.type==='throw'?5:12,{colors:[white,'#7fd3ff',gold],shape:e.type==='hit'?'star':undefined,stroke:ink});
        if(e.type==='chord'||e.type==='zone')ring(e.x,e.y,e.r||90,'#981fab',{width:8});
        if(e.type==='special'||e.type==='freeze'||e.type==='out'||e.type==='pickup'){
          ring(e.x,e.y,80,col?.color||white,{width:7});
          const title=e.type==='special'?powerLabels[e.kind]:e.type==='pickup'?PRESENTS[e.kind].name.toUpperCase():e.type==='out'?'OUT!':'FROZEN!';
          callout(x,y,title,col,{size:25,color:e.type==='special'?gold:white});
        }
        if(e.type==='notReady'&&e.player===g.me)callout(x,y,'NOT READY',col,{size:18,life:.55});
      }
    }}};
}

function snowHud(g,s) {
  const c=g.ctx;
  box(c,0,0,1280,70,0,'#0b0916f5');
  clock(g,s.timeLeft,640,35);
  s.players.forEach((p,i)=>{
    const col=TEAMS[p.team],x=[8,292,712,996][s.players.length===2?i*3:i];
    const ready=p.sp>=T.specialCd&&!p.out&&p.sick<=0;
    const color=ready?gold:col.color;
    box(c,x,3,276,64,5,col.dark+'52');
    g.badge(p.comic.id,col,x,3,64);
    g.text('P'+(i+1)+'  '+p.name,x+75,20,{align:'left',size:21,color:white,maxWidth:152});
    g.text(p.out?'ELIMINATED':powerLabels[p.comic.special]+(ready?'   READY!':''),x+75,43,{align:'left',size:15,color:ready?gold:col.light});
    for(let j=0;j<2;j++)g.text('♥',x+242+20*j,21,{size:20,color:j<p.lives?col.color:'#FFFFFF40'});
    box(c,x+75,56,191,5,2,ink);
    if(!p.out && p.sp>0)box(c,x+75,56,191*p.sp/T.specialCd,5,2,color);
  });
}

function aimGuide(g,s,p) {
  if(!p||p.out||p.timeout>0||p.frozen>0||p.sick>0)return;
  const c=g.ctx,[dx,dy,distance]=aimDirection(s,p);
  const range=Math.min(distance??160,T.ballRange);
  c.save();
  for(let d=10;d<range;d+=5){
    const x=p.x+dx*d,y=p.y+dy*d;
    if(x<80||x>=1200||y<80||y>=680){c.restore();return;}
    const b=s.grid[Math.floor(y/TILE)*COLS+Math.floor(x/TILE)];
    if(b&&b.team!==p.team){
      c.translate(x,y);c.rotate(Math.PI/4);
      for(let j=0;j<2;j++){
        box(c,-10,-3,20,6,2,'#ff5151',ink,2);
        c.rotate(Math.PI/2);
      }
      c.restore();return;
    }
    if(d>=30&&d%15===0){
      circle(c,x,y,3.7,ink);
      circle(c,x,y,2.3,distance?gold:white);
    }
  }
  if(distance&&distance<=range){
    c.translate(p.x+dx*range,p.y+dy*range);
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);
      c.beginPath();c.arc(0,0,26,.2,1.37);
      c.lineWidth=6;c.strokeStyle=ink;c.stroke();
      c.lineWidth=3;c.strokeStyle=gold;c.stroke();
    }
  }
  c.restore();
}

function snowPlayer(g,p) {
  if(p.out)return;
  const c=g.ctx,col=TEAMS[p.team];
  oval(c,p.x,p.y+4,26,10,'#11244677');
  oval(c,p.x,p.y,24,9,p.invuln>0?white:col.dark);
  oval(c,p.x,p.y,21,7,col.color);
  // Keep the player's collision center fixed, even at the top rail.
  const feet=p.y+8;
  const status=p.frozen>0?'ICE '+Math.ceil(p.frozen):p.timeout>0?'STUN':p.dance>0?'DANCE':p.sick>0?'SICK':
    p.giant?'GIANT':p.skates>0?'SPEED '+Math.ceil(p.skates):p.shovel?'SHOVEL':'P'+(p.id+1);
  if(p.id!==g.me&&p.frozen<=0&&p.timeout<=0)for(let k=0;k<4;k++){
    const x=p.x+p.fx*(26+10*k),y=p.y+p.fy*(26+10*k);
    if(y<77)continue;
    circle(c,x,y,5-k*.6,white);
    circle(c,x,y,4-k*.6,col.dark);
  }
  if(p.frozen>0)g.snowPerson(p.x,feet,p.comic.id,p.team,{scale:.81});
  else {
    const pose=p.throwPose>0?(p.sp<T.throwPoseTime?'special':'throw'):
      p.hits>0&&p.hitDecay<.16?'hit':p.dance>0?'cheer':p.moving?'run':'idle';
    g.character(p.x,feet,p.comic.id,p.team,{scale:.91,flip:p.fx<0,pose,progress:1-p.throwPose/T.throwPoseTime});
  }
  const tagY=feet<117?feet+22:feet-85,w=status.length*9+15;
  box(c,p.x-w/2,tagY-10,w,20,4,p.id===g.me?gold:col.dark,p.id===g.me?ink:white,1.5);
  g.text(status,p.x,tagY,{size:15,color:p.id===g.me?ink:white});
  for(let k=0;k<T.hitsToFreeze;k++){
    circle(c,p.x-10+10*k,p.y+13,4.8,ink);
    circle(c,p.x-10+10*k,p.y+13,3.4,k<p.hits?'#ff3e56':white);
  }
}

export function drawSnowball(g,s,dt) {
  const c=g.ctx;
  g.background('snowball',ink);
  // Fit the whole playfield, including character heads, below the HUD.
  c.save();c.translate(0,58);c.scale(1,.94);
  const sky=c.createLinearGradient(0,70,0,710);
  sky.addColorStop(0,'#749de2b0');sky.addColorStop(.28,'#ddf6ffce');sky.addColorStop(1,'#83bcf1bd');
  box(c,65,59,1150,638,16,'transparent','#041329',8);
  box(c,71,66,1138,624,11,'transparent','#a0faff',5);
  for(let i=0;i<38;i++){
    box(c,78+i*30,61,16,5,2,i%4>1?'#51e6ff':'#fff');
    box(c,78+i*30,688,16,5,2,i%4>1?'#51e6ff':'#fff');
  }
  box(c,76,76,1128,608,6,sky,'#74dcff',4);
  c.save();
  c.beginPath();c.rect(80,80,1120,600);c.clip();
  c.fillStyle='#2370a50f';
  for(let i=0;i<11;i++)c.fillRect(80+110*i,80,55,600);
  c.beginPath();
  for(let i=0;i<110;i++){
    const x=80+i*751%1120,y=80+i*227%600;
    c.moveTo(x,y);c.quadraticCurveTo(x+70,y-22,x+90,y-(i%7)*10);
  }
  c.strokeStyle='#ffffff6a';c.lineWidth=1.5;c.stroke();
  for(const x of [388,892]){
    c.fillStyle='#2960b137';c.fillRect(x,80,9,600);
  }
  // Rink markings are intentionally faint so debris and projectiles stand out.
  c.strokeStyle='#3c639841';c.lineWidth=4;
  c.beginPath();c.moveTo(640,80);c.lineTo(640,680);c.stroke();
  for(const x of [258,640,1022]) {
    c.beginPath();c.arc(x,380,x===640?108:55,0,Math.PI*2);c.stroke();
  }
  for(const fort of s.forts){
    const col=TEAMS[fort.team];
    const glow=c.createRadialGradient(fort.x,fort.y,0,fort.x,fort.y,178);
    glow.addColorStop(0,col.color+'99');glow.addColorStop(1,col.color+'00');
    circle(c,fort.x,fort.y,178,glow);
  }
  c.restore();
  c.fillStyle='#506bad19';
  for(let i=0;i<820;i++)c.fillRect(80+(i*331)%1118,80+(i*159)%598,3,2);
  g.text('SNOWBALL FIGHT',640,383,{color:'#27398122',size:61});
  for(const z of s.zones){
    circle(c,z.x,z.y,z.r,({haze:'#614d8255',stink:'#56b42670',cookies:'#ff961f70',mustard:'#ffca2090'})[z.type]);
    const sweep=Math.PI*2*z.t/z.max;
    c.beginPath();c.arc(z.x,z.y,z.r,-Math.PI/2,Math.PI*1.5);
    c.strokeStyle='#14244c77';c.lineWidth=5;c.stroke();
    c.beginPath();c.arc(z.x,z.y,z.r,-Math.PI/2,sweep-Math.PI/2);
    c.strokeStyle=white;c.lineWidth=3;c.stroke();
    g.text(powerLabels[z.type],z.x,z.y,{size:16,color:white,stroke:ink});
  }
  for(const p of s.presents) {
    const y=p.y-5+Math.sin(g.time*4+p.x)*3;
    oval(c,p.x,p.y+14,20,6,'#16356456');
    box(c,p.x-14,y-13,28,28,4,'#cf174a',ink,2);
    for(const d of [-1,1])circle(c,p.x+6*d,y-16,6,gold);
    box(c,p.x-17,y-13,34,9,2,'#ff5375',ink,2);
    box(c,p.x-4,y-13,8,28,1,gold);
  }
  for(const f of s.forts)if(f.alive){
    const col=TEAMS[f.team];
    oval(c,f.x,f.y+18,32,9,'#14244c55');
    box(c,f.x-22,f.y-32,44,51,6,col.dark,ink);
    for(let i=-1;i<=1;i++){
      box(c,f.x+16*i-6,f.y-40,12,13,2,col.color,ink);
      box(c,f.x+16*i-7,f.y-42,14,6,3,white);
    }
    box(c,f.x-20,f.y-29,40,6,3,col.color);
    g.text('P'+(f.team+1),f.x,f.y-9,{size:18,color:white});
    box(c,f.x-18,f.y+7,36,9,3,ink);
    box(c,f.x-16,f.y+9,32*f.hp/f.maxHp,5,1,col.color);
  }
  s.grid.forEach((b,i)=>{
    if(!b)return;
    const x=i%COLS*TILE,y=Math.floor(i/COLS)*TILE,col=TEAMS[b.team];
    box(c,x+3,y+7,40,38,5,'#192c5e44');
    box(c,x,y+2,40,38,4,'#6d8dbe','#304874');
    box(c,x+1,y-5,38,37,4,col?.light||'#e8faff','#51679f');
    box(c,x+3,y-3,34,6,3,white);
    c.beginPath();c.moveTo(x+2,y+29);c.lineTo(x+37,y+4);c.lineTo(x+37,y+30);
    c.fillStyle='#3373a933';c.fill();
    if(b.hp<3){
      c.beginPath();c.moveTo(x+16,y-4);c.lineTo(x+11,y+8);c.lineTo(x+17,y+7);c.lineTo(x+13,y+13);
      c.strokeStyle='#42639e';c.lineWidth=2;c.stroke();
    }
    for(let n=0;n<b.hp;n++)circle(c,x+20+6*(n-(b.hp-1)/2),y+19,2.3,col?.dark||ink);
  });
  aimGuide(g,s,s.players[g.me]);
  for(const p of [...s.players].sort((a,b)=>a.y-b.y))snowPlayer(g,p);
  for (const b of s.balls) {
    const r=b.kind==='giant'?15:7,col=TEAMS[b.team];
    const trail=Math.min(b.travel,64);
    const arc=b.lob?Math.max(0,42*Math.sin(Math.PI*b.travel/b.range)):0;
    oval(c,b.x+2,b.y+6,r+3,r*.57,'#10235752');
    c.save();c.translate(0,-arc);
    for(let k=1;k<=4;k++){
      const d=trail*k/(4*b.speed);
      circle(c,b.x-d*b.vx,b.y-d*b.vy,r*(1-.16*k),col.color+'80');
    }
    circle(c,b.x,b.y,r+2,col.dark);
    circle(c,b.x,b.y,r,b.kind==='snow'||b.kind==='giant'?'#c8eaff':gold);
    circle(c,b.x-r*.2,b.y-r*.24,r*.59,'#fff');
    c.restore();
  }
  for(const b of s.beams){
    c.beginPath();c.moveTo(b.x0,b.y0);c.lineTo(b.x1,b.y1);
    for(const [size,color] of [[30,TEAMS[b.team].color+'44'],[12,TEAMS[b.team].color],[5,white]]){
      c.lineWidth=size;c.strokeStyle=color;c.stroke();
    }
  }
  g.effects(dt);
  c.restore();
  for(let k=0;k<112;k++){
    const cycle=1+k%3;
    circle(c,(89*k+Math.sin(g.time+k)*12)%1280,70+(k*127+cycle*22*g.time)%650,cycle*.65,'#ffffff99');
  }
  snowHud(g,s);
}
