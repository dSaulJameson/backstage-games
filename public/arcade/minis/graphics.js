// Shared arcade renderer. The art is supplied by the host's live roster.
// A call's lookup is scoped to its own match, even with interleaved rooms.
import { TEAMS, T, COLS, TILE } from './config.js';
import { stageImage } from '../../stages.js';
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
  g.box(-55,-23,110,49,4,'#0709119e');
  g.box(-55,-25,110,47,4,t<=10?'#b61532':'#11112b',t<=10?'#ff9077':gold,2);
  c.fillStyle=t<=10?'#ff9d83':gold;
  c.fillRect(-46,17,92*Math.min(1,Math.max(0,seconds/10)),3);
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
export function portrait(ctx,x,y,id,team,r=38) {
  circle(ctx,x,y,r+3,team.light);
  circle(ctx,x,y,r,team.dark);
  views.get(ctx).g.head(ctx,id,x,y,r*1.96);
}
const poses={cheer:'win',walk1:'run',walk2:'run'};
function view(g,id) {
  const c=g.ctx;
  let cache=views.get(c);
  if(!cache||cache.id!==id){cache={id,fx:[]};views.set(c,cache);}
  cache.g=g;
  const fx=cache.fx;
  function body(x,y,id,team,o={}) {
    c.save(); c.translate(x,y-(o.bob||0));c.rotate(o.tilt||0);
    const height=84*(o.scale??1);
    const action=poses[o.pose]||o.pose||'idle';
    if(o.squash){
      const amount=Math.max(-1,Math.min(1,o.squash));
      c.scale(1+.12*amount,1-.09*amount);
    }
    // A cool edge light keeps dark wardrobes readable against club interiors.
    if(backdrops[cache.id]&&cache.id!=='snowball'){
      c.shadowColor='#93dcff99';c.shadowBlur=4;c.shadowOffsetX=-1;
    }
    g.body(c,id,0,0,height,o.flip?-1:1,action,o.progress??.35,g.time||0);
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
    for(let i=0;i<Math.min(24,count);i++) {
      const a=i*2.4,speed=(o.speed||130)*(.5+(i%7)/13);
      fx.push({x,y,dx:speed*Math.cos(a),dy:speed*Math.sin(a)-(o.lift||0),grav:o.grav??135,
        color:o.colors?.[i%o.colors.length]||gold,r:o.size||4,t:0,life:o.life||.45});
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
      if(f.str)text(c,f.str,f.x,f.y-u*(f.o.rise||36),{size:f.o.size||23,color:f.o.color||white,stroke:f.team?.dark||ink,strokeWidth:5});
      else if(f.ring){c.beginPath();c.arc(f.x,f.y,(f.ring.from||0)*(1-u)+f.r*u,0,Math.PI*2);c.strokeStyle=f.color;c.lineWidth=f.ring.width||4;c.stroke();}
      else circle(c,f.x+t*f.dx,f.y+t*f.dy+t*t*f.grav/2,f.r*(1-u),f.color);
    }
    c.restore();
  }
  function background(name,fallback) {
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
    return true;
  }
  return {...g,w:1280,h:720,teams:TEAMS,box:(...a)=>box(c,...a),text:(...a)=>text(c,...a),
    character:body,badge:(...a)=>badge(g,...a),snowPerson,puff,ring,callout,effects,background,image:()=>null,
    renderer:{handleEvents(events) {
      for(const e of events)if(/hit|throw|freeze|break|special|splat|build/i.test(e.type)&&Number.isFinite(e.x)) {
        puff(e.x,e.y,11,{colors:[white,'#7fd3ff',gold]});
        if(e.type==='freeze')callout(e.x,e.y-50,'FROZEN!',null);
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

function snowPlayer(g,p) {
  if(p.out)return;
  const c=g.ctx,col=TEAMS[p.team];
  oval(c,p.x,p.y+4,26,10,'#11244677');
  oval(c,p.x,p.y,24,9,p.invuln>0?white:col.dark);
  oval(c,p.x,p.y,21,7,col.color);
  // Keep the player's collision center fixed, even at the top rail.
  const feet=p.y+8;
  const status=p.frozen>0?'ICE '+Math.ceil(p.frozen):p.timeout>0?'STUN':p.dance>0?'DANCE':p.sick>0?'SICK':p.giant?'GIANT':'P'+(p.id+1);
  if(p.frozen<=0&&p.timeout<=0)for(let k=0;k<4;k++){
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
  box(c,p.x-w/2,tagY-10,w,20,4,col.dark,white,1.5);
  g.text(status,p.x,tagY,{size:15,color:white});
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
  sky.addColorStop(0,'#84afdaed');sky.addColorStop(.28,'#e2f6fff2');sky.addColorStop(1,'#8dbceafa');
  box(c,76,76,1128,608,6,sky,'#74dcff',4);
  c.save();
  c.beginPath();c.rect(80,80,1120,600);c.clip();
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
    g.text(z.type.toUpperCase(),z.x,z.y,{size:16,color:white,stroke:ink});
  }
  for(const p of s.presents) {
    box(c,p.x-13,p.y-13,26,26,5,gold,ink);
    g.text('+',p.x,p.y,{size:22});
  }
  for(const f of s.forts)if(f.alive){
    const col=TEAMS[f.team];box(c,f.x-19,f.y-30,38,48,6,col.dark,ink);
    g.text('P'+(f.team+1),f.x,f.y-9,{size:18,color:white});
    box(c,f.x-16,f.y+9,32*f.hp/f.maxHp,5,1,col.color);
  }
  s.grid.forEach((b,i)=>{
    if(!b)return;
    const x=i%COLS*TILE,y=Math.floor(i/COLS)*TILE,col=TEAMS[b.team];
    box(c,x,y+2,40,38,4,'#6d8dbe','#304874');
    box(c,x+1,y-5,38,37,4,col?.light||'#e8faff','#51679f');
    box(c,x+3,y-3,34,6,3,white);
    for(let n=0;n<b.hp;n++)circle(c,x+20+6*(n-(b.hp-1)/2),y+19,2.3,col?.dark||ink);
  });
  for(const p of [...s.players].sort((a,b)=>a.y-b.y))snowPlayer(g,p);
  for (const b of s.balls) {
    const r=b.kind==='giant'?15:7,col=TEAMS[b.team];
    const trail=Math.min(b.travel,38);
    for(let k=1;k<=4;k++){
      const d=trail*k/(4*b.speed);
      circle(c,b.x-d*b.vx,b.y-d*b.vy,r*(1-.16*k),col.color+'80');
    }
    oval(c,b.x+2,b.y+6,r+3,r*.57,'#10235752');
    circle(c,b.x,b.y,r+2,col.dark);
    circle(c,b.x,b.y,r,b.kind==='snow'||b.kind==='giant'?'#c8eaff':gold);
    circle(c,b.x-r*.2,b.y-r*.24,r*.59,'#fff');
  }
  for(const b of s.beams){c.beginPath();c.moveTo(b.x0,b.y0);c.lineTo(b.x1,b.y1);c.lineWidth=6;c.strokeStyle=TEAMS[b.team].color;c.stroke();}
  g.effects(dt);
  c.restore();
  for(let k=0;k<112;k++){
    const cycle=1+k%3;
    circle(c,(89*k+Math.sin(g.time+k)*12)%1280,70+(k*127+cycle*22*g.time)%650,cycle*.65,'#ffffff99');
  }
  snowHud(g,s);
}
