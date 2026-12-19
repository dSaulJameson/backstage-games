import {sunset,storePaint} from './sunset.js'
import {palms} from './palms.js'
// One shared atlas for the district. Everything is drawn locally so a new match
// needs no storefront downloads, external font service or per-window materials.
const PI=Math.PI
const venues={
  store:['The Comedy Store','#ff293b','#ffbf69','LATE SHOW   •   SUNSET BLVD'],
  cellar:['COMEDY CELLAR','#ff6b22','#ffc33e','LIVE • MACDOUGAL ST'],
  stand:['THE STAND','#ffd68c','#fff3d9','COMEDY   •   DINING'],
  mothership:['MOTHERSHIP','#ae46ff','#2dfbff','COMEDY   •   AUSTIN'],
  cave:['THE CREEK & THE CAVE','#31f895','#ff6a87','LIVE   •   AUSTIN TX']
}
const shops=[
  ['MIDNIGHT SLICE','#ff334a','#ffb738','PIZZA   /   BY THE SLICE'],
  ['SIDE B','#43d3ff','#ffc6e9','VINYL   &   TAPES'],
  ['DELI & GROCERY','#24ff9b','#ffbe44','GROCERIES   •   BEER'],
  ['HOTEL REX','#ff4067','#ffc64c','ROOMS   /   VACANCY'],
  ['THE 24/7','#ff47c5','#8adfff','OPEN ALL NIGHT'],
  ['LATE CHECKOUT','#ff5e33','#fcbb6c','COCKTAILS'],
  ['NEW WAVE','#56e5ff','#afbaff','COIN LAUNDRY'],
  ['EAST SIDE INK','#ff577c','#fed6aa','TATTOO   &   PIERCING'],
  ['ARCADE','#9d51ff','#47eaff','PINBALL   •   VIDEO'],
  ['BOX OFFICE','#ff9a32','#fcf1bb','TICKETS HERE']
]
function seeded(n){return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)}
function districtAtlas(T){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2048
  const c=canvas.getContext('2d'),rand=seeded(1184),regions={}
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const circle=(x,y,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*PI);c.fill()
  }
  function glow(x,y,r,color){
    const fill=c.createRadialGradient(x,y,0,x,y,r)
    fill.addColorStop(0,color);fill.addColorStop(1,color.slice(0,7)+'00')
    rect(x-r,y-r,r*2,r*2,fill)
  }
  function gradient(x,y,w,h,...stops){
    const fill=c.createLinearGradient(x,y,x,y+h)
    stops.forEach((color,i)=>fill.addColorStop(i/(stops.length-1),color))
    rect(x,y,w,h,fill)
  }
  function tile(id,x,y,w,h,draw){
    regions[id]=[(x+3)/2048,1-(y+h-3)/2048,(x+w-3)/2048,1-(y+3)/2048]
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
    rect(0,0,w,h,'#080914')
    c.textAlign='center';c.textBaseline='middle'
    draw(w,h);c.restore()
  }
  function write(s,x,y,size,color,w,style='bold',face='Arial,sans-serif'){
    c.font=style+' '+size+'px '+face;c.fillStyle=color
    c.fillText(s,x,y,w)
  }
  function tube(text,x,y,size,color,width,style='bold',face='Arial,sans-serif',outline=false){
    c.save();c.shadowColor=color;c.lineJoin='round'
    c.font=style+' '+size+'px '+face
    c.translate(x,y);c.scale(width/c.measureText(text).width,1)
    for(const [blur,weight,shade] of [[32,10,color],[14,6,color],[3,2.6,'#fffbe9']]){
      c.strokeStyle=shade;c.shadowBlur=blur;c.lineWidth=weight
      c.strokeText(text,0,0)
      if(!outline){c.fillStyle=shade;c.fillText(text,0,0)}
    }
    c.restore()
  }
  function band(y,w,shade){
    rect(0,y-2,w,5,shade)
    rect(0,y-1,w,2,'#fff9e9')
    gradient(0,y+2,w,15,shade+'61',shade+'00')
    gradient(0,y-17,w,15,shade+'00',shade+'61')
  }
  function nameplate(id,info,idx){
    const [name,a,b,by]=info
    const club=typeof id==='string'
    const x=club?0:1024+(idx%2)*512,y=(club?idx:idx>>1)*152
    tile('sign'+id,x,y,club?1024:512,152,(w,h)=>{
      gradient(0,0,w,h,'#070810','#23172b','#0a090f')
      for(let j=0;j<h;j+=5)rect(0,j,w,2,'#00000055')
      for(let j=7;j<w;j+=46)for(const k of [7,h-7])circle(j,k,2,'#9292aa')
      glow(w*.25,h*.5,h*.92,a+'32');glow(w*.75,h*.5,h*.92,a+'32')
      if(id==='cellar'){
        for(let k=23;k<w-16;k+=22)for(const y of [12,h-12]){
          glow(k,y,19,'#ff7615');circle(k,y,4.8,'#ffffd6')
        }
        tube(name,w/2,81,102,a,w*.90,'900','Impact,"Arial Black",sans-serif',true)
      }else if(id==='stand'){
        gradient(0,0,w,h,'#31251e','#0e1017','#060507')
        for(let j=0;j<w;j+=12)rect(j,0,4,h,'#04050991')
        c.save();c.shadowBlur=22;c.shadowColor=a
        write('T H E    S T A N D',w/2,83,90,b,w*.90,'bold','Georgia,serif');c.restore()
        for(const y of [8,h-8])band(y,w,'#987854')
      }else if(id==='mothership'){
        for(const y of [13,h-13])band(y,w,b)
        tube(name,w/2,82,88,a,w*.83,'bold','"Century Gothic",sans-serif',true)
        for(const u of [.044,.956]){glow(u*w,76,75,b);circle(u*w,76,14,'#ffffff')}
      }else{
        for(const y of [10,h-10])band(y,w,b)
        tube(name,w/2,81,84,a,w*.89,'900','Impact,Arial,sans-serif',id==='cave'||idx%2===1)
      }
    })
    tile('blade'+id,128*idx+(club?0:640),1792,128,256,(w,h)=>{
      gradient(0,0,w,h,'#23131f','#0d121c','#150812')
      const word=club?['STORE','CELLAR','STAND','COMEDY','CAVE'][idx]:
        ['PIZZA','VINYL','DELI','HOTEL','OPEN','BAR','WASH','INK','GAME','TIX'][idx]
      for(const x of [9,w-10]){
        rect(x,0,4,h,a);rect(x+1,0,1.5,h,'#fffadf')
      }
      for(let j=0;j<word.length;j++){
        const fs=230/word.length
        c.shadowColor=a;c.shadowBlur=10
        write(word[j],w*.5,15+(j+.5)*fs,fs*1.03,'#fff4d8',75,'900','Arial')
      }
      c.shadowBlur=0
    })
    if(club)tile('ticket'+id,idx*400,1536,400,64,(w,h)=>{
      gradient(0,0,w,h,'#a06d46','#fbebc3','#fff5ce','#e9bf8d')
      for(let j=0;j<h;j+=16)rect(0,j,w,1,'#67402558')
      write(by,w/2,h/2+2,27,'#30202a',w*.91,'900','Impact,Arial,sans-serif')
    })
  }
  Object.entries(venues).forEach(([key,info],i)=>nameplate(key,info,i))
  shops.forEach((info,i)=>nameplate(i,info,i))
  tile('brick',0,768,512,512,()=>{
    rect(0,0,512,512,'#7d7681')
    for(let j=0;j<32;j++)for(let i=-1;i<16;i++){
      const x=i*32+(j%2)*16,y=j*16
      const k=Math.floor(106+rand()*78)
      rect(x,y,31,15,'rgb('+k+','+(k-4)+','+(k-3)+')')
      rect(x,y,31,1,'#ffffff3a');rect(x,y+14,31,2,'#0403114a')
      rect(x+29,y,2,14,'#350f0a2b')
    }
    for(let i=0;i<15500;i++){
      rect(rand()*512,rand()*512,rand()*3+1,rand()*2+1,rand()>.5?'#fffce91d':'#19000f30')
    }
    for(let i=0;i<55;i++)gradient(rand()*512,-2,rand()*11,rand()*512,'#130d2760','#24152000')
    // Mortar dust, staining just below a projecting ledge.
    gradient(0,0,512,66,'#0d0b1c99','#190f1500')
  })
  tile('shutter',512,768,256,256,(w,h)=>{
    for(let y=0;y<h;y+=10)gradient(0,y,w,10,'#222335','#696a7f','#535774','#191827')
    for(let j=0;j<30;j++)gradient(rand()*w,0,rand()*4,rand()*h,'#050b1a88','#08000100')
    for(const x of [10,241])rect(x,0,3,h,'#161724')
    gradient(0,0,w,38,'#000210c2','#02041200')
    gradient(0,190,w,66,'#09092200','#08080bae')
  })
  tile('steel',768,768,256,256,(w,h)=>{
    gradient(0,0,w,h,'#080812','#453d50','#242230','#0f1018')
    for(let j=0;j<12;j++){
      rect(19,25+j*12,218,10,'#070610')
      rect(19,25+j*12,218,2,'#747493')
    }
    write('SERVICE',128,207,29,'#b9b4a1',196)
    write('EMPLOYEES ONLY',128,232,14,'#867676',177)
  })
  tile('tile',512,1024,256,256,()=>{
    rect(0,0,256,256,'#464854')
    for(let x=0;x<256;x+=32)for(let y=0;y<256;y+=16){
      const a=rand()*55+145
      rect(x,y,31,15,'rgb('+a+','+a+','+a+')')
      rect(x,y,31,1,'#ffffff61')
    }
    gradient(0,0,256,256,'#0808206e','#ffffff00','#0b091449')
  })
  tile('graffiti',768,1024,256,256,(w,h)=>{
    rect(0,0,w,h,'#151420')
    for(let y=8;y<h;y+=14)for(let x=(y%28?-16:0);x<w;x+=32)rect(x,y,30,12,'#282034')
    c.translate(113,119);c.rotate(-.22)
    for(let j=0;j<55;j++)circle(rand()*186-93,rand()*126-56,rand()*5,rand()<.5?'#ff434c':'#76e7f1')
    write('HECK',0,-24,79,'#a73960',202,'italic 900')
    write('LERS',9,27,81,'#5ebbc7',191,'italic 900')
    write('HECK',-3,-29,79,'#d7b2c3',202,'italic 900')
    write('LERS',5,23,81,'#cdede1',191,'italic 900')
  })
  // Multi-layer shop windows. All railings, reveals and door frames in front
  // of these plates are real geometry, keeping perspective at grazing angles.
  for(let j=0;j<8;j++)tile('pane'+j,1024+(j%4)*256,768+256*(j>>2),256,256,(w,h)=>{
    const col=['#ffb03b','#e94053','#30cbff','#ffc677','#bf51ff','#f88648','#71fdef','#fb515a'][j]
    gradient(0,0,w,h,'#090711','#4e2623','#260f18','#050815')
    for(let x=5;x<w;x+=69)glow(x,95,115,col+'8e')
    for(let k=0;k<4;k++){
      const y=69+k*33
      rect(0,y,w,6,'#110816');rect(0,y+5,w,2,col)
      for(let x=-12+rand()*22;x<w;x+=7+rand()*7){
        const height=rand()*17+7
        const color=['#1d0b18','#8c3322','#31121c','#192613','#5b2d1d','#100b17'][k+Math.floor(rand()*3)]
        rect(x,y-height,7,height,color)
        rect(x+2,y-height-6,3,8,color)
        rect(x+1,y-height*.7,5,3,col+'9b')
        rect(x+1,y-height,1,height-1,'#ffcea859')
      }
    }
    for(let x=9;x<w;x+=61){
      rect(x,0,1.7,32,'#0a0915');rect(x-8,27,16,5,'#0a0711')
      glow(x,35,37,col);circle(x,34,4,'#fff3b1')
    }
    if(j%2===0)for(let x=12;x<w;x+=30+rand()*38){
      const y=119+rand()*30
      circle(x,y,11,'#160d19')
      c.beginPath();c.ellipse(x,y+44,24,36,0,0,PI*2);c.fill()
    }
    rect(0,179,w,10,'#0d0a19');rect(0,189,w,2,col)
    rect(0,194,w,63,'#100b1b')
    if(j===0||j===3||j===5)tube(j===0?'OPEN':j===3?'LIVE':'BAR',w/2,92,45,col,121,'bold','Arial',true)
    // Skylight and passing reflected windows
    gradient(0,0,w,h,'#5fd2ff39','#20294c09','#0806187f')
    c.transform(1,0,-.28,1,0,0)
    rect(81,0,38,h,'#ccf1ff12');rect(126,0,8,h,'#ccf1ff16')
    rect(211,0,79,h,'#99eaff16')
  })
  for(let j=0;j<4;j++)tile('window'+j,j*144,1280,144,256,(w,h)=>{
    const light=['#726177','#fdc77b','#9c9ab0','#464664'][j]
    rect(0,0,w,h,'#080a14')
    gradient(11,10,w-22,h-20,'#100e16',light,'#201829','#10111f')
    for(let k=0;k<11;k++)rect(11,13+k*7,w-22,4,'#110e1f96')
    if(j===1){
      glow(79,144,88,'#ffd07e')
      rect(77,57,3,71,'#352024');rect(59,125,39,14,'#442a26')
      rect(61,139,35,4,'#fffceb')
    }
    for(let x=0;x<3;x++)rect(15+x*10,9,7,225,'#100e17a0')
    for(let x of [7,68,132]){rect(x,7,7,h-12,'#100d19');rect(x,7,2,h-12,'#5d5968')}
    for(let y of [7,95,147,236]){rect(4,y,w-8,7,'#100d19');rect(4,y,w-8,2,'#6b6474')}
    gradient(0,0,w,256,'#080c286d','#0b0e2900','#04041943')
  })
  for(let j=0;j<4;j++)tile('poster'+j,576+j*156,1280,156,256,(w,h)=>{
    const col=['#ffb544','#e84966','#48d2e6','#e5692d'][j]
    rect(5,5,w-10,h-10,col);rect(11,11,w-22,h-22,'#0c0819')
    write('BACKSTAGE',78,27,15,col,120,'900')
    circle(78,99,53,col)
    c.save();c.translate(80,96);c.rotate(-.42)
    rect(-6,4,12,43,'#150919');circle(0,-12,21,'#150919')
    for(let y=-24;y<=-3;y+=5)rect(-11,y,22,1.5,col)
    c.restore()
    write(['SOLD OUT','OPEN MIC','HEADLINER','LATE SHOW'][j],78,177,32,'#fef6e1',115,'900','Impact,sans-serif')
    write('DOORS   •   8 PM',78,204,14,col,119,'bold')
    for(let i=0;i<24;i++)rect(25+4*i,218,rand()*3+1,15,'#ddd8c4')
  })
  for(let j=0;j<4;j++)tile('door'+j,1200+j*208,1280,208,256,(w,h)=>{
    const base=['#870e29','#241b36','#104f50','#744635'][j]
    gradient(0,0,w,h,'#080710',base,'#190a13')
    for(const x of [13,112]){
      rect(x,11,83,143,'#090910')
      gradient(x+6,17,71,129,'#130b14','#7d4335','#241325')
      glow(x+41,57,37,'#ffc472c9')
      for(let k=0;k<5;k++)rect(x+7,22+k*23,71,3,'#090718')
      rect(x+39,12,4,139,'#090719')
      rect(x+3,166,77,77,'#070610');rect(x+6,168,71,73,base)
    }
    rect(101,0,5,h,'#090812')
    for(const x of [54,153]){
      rect(x-34,92,68,26,'#100a13')
      write('PULL',x,106,15,'#ffe6b7',57)
    }
  })
  tile('vent',0,1600,256,192,(w,h)=>{
    gradient(0,0,w,h,'#867f82','#544e58','#2b2634')
    circle(91,93,77,'#100d18')
    for(let i=0;i<5;i++){
      const a=i*PI*.4
      c.beginPath();c.ellipse(91+34*Math.cos(a),93+34*Math.sin(a),36,14,a+.37,0,PI*2)
      c.fillStyle='#413d43';c.fill()
    }
    for(let i=15;i<173;i+=7)rect(14,i,156,3,'#221d28')
    for(let i=22;i<163;i+=8)rect(191,i,53,4,'#161525')
    circle(90,93,16,'#0d101f')
  })
  tile('white',256,1600,128,192,(w,h)=>rect(0,0,w,h,'#ffffff'))
  tile('spill',384,1600,192,192,(w,h)=>{
    rect(0,0,w,h,'#000000');glow(96,96,96,'#ffffff99');glow(96,96,42,'#ffffffb8')
  })
  tile('bulbs',576,1600,512,192,(w,h)=>{
    rect(0,0,w,h,'#412026')
    for(let j=24;j<h;j+=48)for(let i=24;i<w;i+=48){
      glow(i,j,33,'#ff9427');circle(i,j,10,'#ffffdb')
    }
  })
  tile('awning',1088,1600,576,192,(w,h)=>{
    for(let i=0;i<16;i++){
      const x=i*44
      gradient(x,0,44,h,...(i%2?['#541638','#ca2845','#8d1726']:['#625b67','#eee0c6','#766453']))
      rect(x,0,2,h,'#0d051c32')
    }
  })
  tile('drape',1664,1600,128,192,(w,h)=>{
    gradient(0,0,w,h,'#441124','#e92a39','#4b0419')
    for(let i=0;i<w;i+=20){
      const silk=c.createLinearGradient(i,0,i+20,0)
      silk.addColorStop(0,'#31051d');silk.addColorStop(.48,'#f9676e27');silk.addColorStop(.84,'#280011ca')
      rect(i,0,20,h,silk)
    }
    gradient(0,0,w,h,'#15001fbf','#90001311','#0d021273')
  })
  tile('portal',1792,1600,128,192,(w,h)=>{
    gradient(0,0,w,h,'#292538','#312446','#070415')
    glow(64,79,81,'#57cffe')
    for(const [r,k] of [[57,'#220d40'],[51,'#36deff'],[48,'#556dba'],[45,'#0c1833'],[34,'#e4effe'],[31,'#06072b']]){
      circle(64,79,r,k)
    }
    for(let j=0;j<10;j++){
      const a=j*PI*.2
      circle(64+40*Math.cos(a),79+40*Math.sin(a),2,'#77faff')
    }
    glow(61,73,24,'#ff00bf')
    circle(64,79,5,'#f2fbff')
    write('STAND CLEAR',64,162,12,'#5ffbff',106)
  })
  tile('vinyl',1920,1600,128,192,()=>{
    gradient(0,0,128,192,'#2d2640','#4fc5ff','#423376')
    for(let j=0;j<3;j++)for(let k=0;k<2;k++){
      const x=34+k*60,y=35+j*61
      rect(x-29,y-29,58,58,k?'#252836':'#2f1b3a')
      circle(x,y,26,'#100b1a');circle(x,y,11,['#55ccff','#fa4563','#d67028'][j])
      circle(x,y,3,'#1d1733')
    }
  })
  storePaint({c,rect,gradient,circle,write,glow,tile,seeded})
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return {tex,regions}
}

// Batch by building to cull blocks outside the frustum. The geometry stores low
// frequency lighting per vertex; windows, bulbs and sign tubing remain emissive.
function chunk(T,scene,regions,material){
  const positions=[],colors=[],uv=[],near=[],mid=[],far=[]
  const table=new Map()
  function color(s){
    if(!table.has(s))table.set(s,new T.Color(s))
    return table.get(s)
  }
  function quad(a,b,c,d,tint,texture='white',lo=1,hi=lo){
    const offset=positions.length/3
    const col=color(tint)
    for(const p of [a,b,c,d]){
      const k=(p===a||p===b)?lo:hi
      positions.push(p[0],p[1],p[2])
      colors.push(col.r*k,col.g*k,col.b*k)
    }
    const [x,y,r,t]=regions[texture]
    uv.push(x,y,r,y,r,t,x,t)
    // Keep distant walls, lights and silhouettes. Put trim last so changing
    // detail is one draw-range update and doesn't rebuild the vertex buffers.
    const area=(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]))*
      (Math.abs(c[0]-b[0])+Math.abs(c[1]-b[1])+Math.abs(c[2]-b[2]))
    const indices=area>950||texture!=='white'?far:area>115?mid:near
    indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  function finish(){
    const indices=far.concat(mid,near)
    if(!indices.length)return
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    const mesh=new T.Mesh(geo,material)
    mesh.name='District • '+(material.transparent?'Neon spill':'Masonry & windows')
    scene.add(mesh)
    return d=>{
      mesh.visible=d<(material.transparent?1340:2760)
      geo.setDrawRange(0,d<840?indices.length:d<1530?far.length+mid.length:far.length)
    }
  }
  return {quad,finish}
}

export function buildFacades(T,scene,map){
  const {tex,regions}=districtAtlas(T)
  const wall=new T.MeshBasicMaterial({map:tex,vertexColors:true,alphaTest:.49})
  const halo=new T.MeshBasicMaterial({map:tex,vertexColors:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,fog:false})
  const cream='#fff3cf',white='#ffffff',ink='#0c0c18',iron='#232431',steel='#454859',brass='#875537'
  const visibility=[]
  let shopIndex=0
  for(const b of map.blocks){
    if(b.kind!=='shop'&&b.kind!=='club')continue
    const id=b.club??shopIndex++%shops.length
    const club=!!b.club,key=club?Object.keys(venues).indexOf(id):id
    const [,neon,trim]=club?venues[id]:shops[id]
    const rand=seeded((b.x*23+b.y*17)|0)
    const cx=b.x+b.w/2,cz=b.y+b.h/2,base=178,story=126
    const levels=club?[0,4,3,0,1][key]:[2,4,3,6,2,1,3,5,1,2][key]
    const top=base+levels*story
    const brick=club?['#4a3946','#a56258','#856657','#443e64','#586276'][key]:
      ['#a45e4f','#645871','#975958','#80655d','#6d6972','#784444','#675358','#764856','#574b78','#9a6d5e'][key]
    const batch=chunk(T,scene,regions,wall),lights=chunk(T,scene,regions,halo)
    const {quad}=batch
    if(id==='store')palms(T,scene,b)
    // Every orientation uses a common local frame. x runs along the storefront,
    // y points upwards, z projects out from the building towards the street.
    for(let side=0;side<4;side++){
      const front=side===0,back=side===2
      const width=side%2?b.h:b.w,depth=side%2?b.w:b.h,half=width/2
      const sx=[1,0,-1,0][side],sz=[0,1,0,-1][side]
      const P=(x,y,z)=>[cx+x*sx+(z+depth*.5)*sz,y,cz-x*sz+(z+depth*.5)*sx]
      const panel=(x,y,z,w,h,tint,texture='white',lo=1,hi=lo)=>{
        quad(P(x-w/2,y,z),P(x+w/2,y,z),P(x+w/2,y+h,z),P(x-w/2,y+h,z),tint,texture,lo,hi)
      }
      const spill=(x,y,z,w,h,color,energy=1)=>{
        lights.quad(P(x-w/2,y-h/2,z),P(x+w/2,y-h/2,z),P(x+w/2,y+h/2,z),P(x-w/2,y+h/2,z),color,'spill',energy)
      }
      // y,z refer to base and inner face. Bevel shading is baked onto rails,
      // marquee fascias and cast-iron columns without individual scene lights.
      function box(x,y,z,w,h,d,tint,tex='white',strength=1,closed=false){
        const l=x-w/2,r=x+w/2,t=y+h,f=z+d
        const A=P(l,y,f),B=P(r,y,f),C=P(r,t,f),D=P(l,t,f)
        const E=P(l,y,z),F=P(r,y,z),G=P(r,t,z),H=P(l,t,z)
        quad(A,B,C,D,tint,tex,strength*.8,strength*1.13)
        quad(E,A,D,H,tint,'white',.39,.6)
        quad(B,F,G,C,tint,'white',.47,.65)
        quad(D,C,G,H,tint,'white',1.42)
        quad(E,F,B,A,tint,'white',.25)
        if(closed)quad(F,E,H,G,tint,tex,strength*.8,strength)
      }
      function diagonal(x,y,z,X,Y,Z,thickness,tint){
        const k=thickness*.5/Math.max(.001,Math.hypot(y-Y,x-X))
        const dx=(Y-y)*k,dy=(x-X)*k
        quad(P(x+dx,y+dy,z),P(X+dx,Y+dy,Z),P(X-dx,Y-dy,Z),P(x-dx,y-dy,z),tint)
        quad(P(x-dx,y-dy,z),P(X-dx,Y-dy,Z),P(X+dx,Y+dy,Z),P(x+dx,y+dy,z),tint,'white',.6)
      }
      function rail(x,y,z,w,n){
        box(x,y+35,z,w,3,3,steel,'white',1,true)
        for(let j=0;j<=n;j++)box(x-w/2+j*w/n,y,z,1.55,36,1.5,iron,'white',1,true)
      }
      function stripe(x,y,z,w,h,color){
        panel(x,y,z,w,h,color,'white',1.95)
        if(w>h)panel(x,y+h*.34,z+.12,w,h*.34,cream,'white',1.4)
        else panel(x,y,z+.12,w*.34,h,cream,'white',1.4)
      }
      if(id==='store'){
        sunset({side,width,depth,box,panel,quad,P,spill,diagonal})
        continue
      }
      const strength=front?1:back?.53:.74
      const lower=id==='mothership'||id==='stand'?'tile':'brick'
      for(let j=0;j<2;j++)panel((j-.5)*half,0,0,half,base,brick,lower,strength*.34,strength)
      box(0,0,0,width,12,4,iron)
      box(0,11,0,width,2,3.2,steel)
      box(0,base-12,0,width,10,6,iron)
      box(0,base-4,0,width,5,9,steel)
      for(let f=0;f<levels;f++){
        const bottom=base+f*story
        const n=Math.floor(width/78),step=width/n
        for(let j=0;j<n;j++){
          const x=-half+(j+.5)*step
          panel(x,bottom,-.1,step+.02,story,brick,'brick',strength*.62,strength)
          const win=rand()<.17?1:rand()<.5?0:rand()<.7?2:3
          const ww=step*.54
          panel(x,bottom+16,.4,ww+8,84,ink)
          panel(x,bottom+18,.8,ww,78,white,'window'+win,.9,1.25)
          box(x,bottom+14,0,ww+10,5,6,steel)
          box(x,bottom+99,0,ww+10,7,4,f%2?steel:iron)
          if(win===1)spill(x,bottom+52,2.1,ww*2.4,132,'#ff9637',.085)
          if(rand()<.15)box(x,bottom+18,1,36,18,15,'#c1c6df','vent')
        }
        if(f%2)box(0,bottom-5,0,width,6,3,iron)
      }
      // Crown, downspouts and shadow lines.
      for(const sign of [-1,1]){
        const x=sign*(half-6)
        box(x,0,0,12,top,3,iron)
        box(x,2,3,4,top-2,3,steel)
        box(x+1,3,6,1,top-4,1,'#777589')
        for(let i=37;i<top;i+=114)box(x,i,4,7,4,5,iron)
      }
      if(levels){
        box(0,top-11,0,width,9,6,iron)
        box(0,top-3,0,width,8,9,steel)
        for(let x=15;x<width-10;x+=26)box(x-half,top-15,0,7,10,7,iron)
      }
      if((side===1&&levels>1)||(back&&levels>2)||(front&&id==='cellar')){
        // A switchback fire escape, with grating and projecting landings.
        const span=width*.58
        for(let f=0;f<levels;f++){
          const y=base+9+story*f
          box(0,y,0,span,4,29,'#171822')
          box(0,y+3,29,span,1,1,steel)
          rail(0,y+4,28,span,Math.round(span/9))
          for(const sign of [-1,1]){
            const x=sign*(span*.5-1)
            box(x,y+39,0,3,3,30,steel)
            diagonal(x,y-20,0,x+2,y,27,3,iron)
          }
          if(f<levels-1){
            const dir=f%2?1:-1
            for(const dz of [6,20]){
              diagonal(-dir*span*.39,y+5,dz,dir*span*.39,y+story,dz,6,ink)
              diagonal(-dir*span*.39,y+35,dz,dir*span*.39,y+story+30,dz,2,steel)
            }
            for(let m=0;m<13;m++)box(dir*(m/13-.5)*span*.78,y+4+story*m/13,6,span*.07,2,14,iron,'white',1,true)
          }
        }
      }
      if(front){
        const height=club?112:108,canopy=club?(id==='stand'?33:id==='cellar'?44:38):20
        // At street level a solid divider frames each recessed bay. The centre
        // door has a working scale, with separate metal kick plate and handles.
        const windows=(width-144)/2
        for(const sign of [-1,1]){
          const x=sign*(53+windows*.5)
          box(x,13,0,windows+5,91,4,ink)
          const pane=!club&&key===1?'vinyl':'pane'+((side+key+(sign>0?1:3))%8)
          panel(x,16,4.5,windows,85,white,pane)
          if(!club&&key%3===1&&key!==1)panel(x,14,5.1,windows,71,white,'shutter')
          for(let i=0;i<=3;i++)box(x+windows*(i/3-.5),12,4,4,91,4,iron)
          for(const y of [13,77,101])box(x,y,4,windows+6,3,5,iron)
          box(x,11,4,windows+9,4,9,steel)
          const px=sign*(half-43)
          if(club&&id!=='mothership'&&id!=='stand'){
            box(px,21,9,37,68,5,iron)
            panel(px,23,14.3,33,64,white,'poster'+((key+(sign>0?1:3))%4),.72,1.44)
            box(px,88,9,39,4,8,brass)
            spill(px,84,15,60,37,'#ffcd6f',.26)
          }
          box(sign*50,0,0,12,112,9,iron)
          box(sign*50,3,9,3,105,1,steel)
          for(const x of [sign*50,sign*(half-11)]){
            stripe(x,16,10.5,2.4,76,neon);spill(x,58,11,45,146,neon,.21)
          }
        }
        panel(0,0,2,90,108,ink)
        panel(0,1,3,84,101,white,id==='mothership'?'portal':'door'+(key%4))
        box(0,0,0,89,5,7,steel)
        box(0,4,3,2,99,2,brass)
        for(const sign of [-1,1]){
          box(sign*6,34,3,2,20,4,brass)
          box(sign*6,35,7,1,18,1,'#ffd997')
          box(sign*41,4,3,4,99,4,iron)
        }
        // Projecting marquees are built on three sides, with bulb soffits.
        if(club){
          box(0,height-10,0,width-14,10,canopy,iron)
          quad(P(-half+10,height-10.1,1),P(half-10,height-10.1,1),P(half-10,height-10.1,canopy-1),P(-half+10,height-10.1,canopy-1),trim,'bulbs',1.6)
          for(const y of [height-9,height-4])stripe(0,y,canopy+.35,width-14,2,trim)
          box(0,height-15,canopy+.6,137,15,3,iron)
          panel(0,height-14,canopy+4,134,13,white,'ticket'+id,1.18)
          // Exterior neon and tubing around the marquee. Face LEDs use the
          // same color as the light reflected on the street below.
          const frontDepth=id==='mothership'?14:canopy-2
          box(0,height,0,width-18,55,frontDepth,iron)
          panel(0,height+1,frontDepth+.5,width-22,53,white,'sign'+id,1.2)
          for(const y of [height,height+54])stripe(0,y,frontDepth+.75,width-18,1,neon)
          for(const sign of [-1,1]){
            const x=sign*(half-9.1)
            for(const y of [height+2,height+48]){
              box(x,y,0,2.4,2.4,frontDepth,neon,'white',1.8)
            }
          }
          for(let i=0;i<12;i++){
            const x=(i-5.5)*(width-33)/12
            if(Math.abs(x)>70){
              panel(x,height-6,canopy+.6,3.5,3.5,cream,'white',2.1)
              spill(x,height-5,canopy+1,28,28,trim,.86)
            }
          }
          spill(0,height+31,frontDepth+1,width*1.45,185,neon,.19)
          for(const x of [-110,0,110])spill(x,height-17,canopy+1,160,117,trim,.13)
          if(id==='mothership'){
            for(let step=0;step<3;step++){
              const w=width-34-46*step
              box(0,165+8*step,0,w,9,13,iron)
              stripe(0,172+8*step,13.4,w,1.5,trim)
            }
            for(const sign of [-1,1])for(let j=0;j<3;j++){
              const x=sign*(half-29-j*7)
              box(x,3,9,5,98,6,steel)
              stripe(x,5,15.3,2.7,92,j===1?neon:trim)
            }
          }
          if(id==='cave'){
            // Lanterns and trailing ivy below the venue's wood beam.
            const leaf=seeded(906)
            box(0,97,4,width-18,6,16,'#5b3b2e')
            for(let i=0;i<45;i++){
              const x=(i-22)*9
              if(Math.abs(x)<51)continue
              for(let j=0,n=2+leaf()*5;j<n;j++){
                const px=x+(leaf()-.5)*8,py=99-j*4
                quad(P(px-4,py,21),P(px,py-7,21),P(px+5,py+2,21),P(px,py+5,21),leaf()>.45?'#254735':'#397747')
              }
            }
            for(const sign of [-1,1]){
              const X=i=>sign*(60+14*i),Y=i=>92-12*Math.sin(i*.1*PI)
              for(let i=0;i<10;i++){
                diagonal(X(i),Y(i),24,X(i+1),Y(i+1),24,1,ink)
                panel(X(i),Y(i)-5,24.5,3,5,cream,'white',1.9)
                spill(X(i),Y(i)-4,25,30,29,'#ffb642',.95)
              }
            }
          }
          if(id==='cellar'){
            // Striped canvas pitched above the steps.
            for(const sign of [-1,1]){
              const x=sign*128
              quad(P(x-73,85,32),P(x+73,85,32),P(x+73,103,5),P(x-73,103,5),white,'awning')
              panel(x,78,32,146,7,white,'awning')
              box(sign*54,0,5,11,100,8,brass)
              stripe(sign*54,11,13.4,2,77,trim)
            }
          }
          if(id==='stand'){
            for(let i=-2;i<=2;i++){
              const x=i*71
              if(i===0)continue
              box(x,5,5,6,98,7,'#744132')
              for(const j of [-1,1])panel(x+1.7*j,7,12.2,1.3,94,'#c2a270')
            }
            for(let j=0;j<27;j++){
              const x=(j-13)*14
              box(x,166,9,3,14,2,brass)
            }
            box(0,179,9,width-50,3,3,brass)
          }
        }else{
          const striped=key%3===0
          if(striped){
            quad(P(-half+9,99,26),P(half-9,99,26),P(half-9,115,1),P(-half+9,115,1),white,'awning')
            panel(0,93,26,width-18,6,white,'awning')
          }else box(0,102,1,width-11,8,15,iron)
          box(0,115,0,width-24,46,8,ink)
          panel(0,116,8.4,width-26,44,white,'sign'+key,1.1)
          spill(0,135,9,width,134,neon,.17)
          stripe(0,104,17,width-16,2,trim)
        }
        // Perpendicular blade faces are readable from both street approaches.
        const px=half-24
        for(const y of [148,208])box(px,y,3,4,3,61,steel)
        box(px,126,18,9,103,48,iron,'white',1,true)
        for(const dir of [1,-1]){
          const x=px+dir*4.9
          const a=dir===1?65:19,z=dir===1?19:65
          quad(P(x,127,a),P(x,127,z),P(x,228,z),P(x,228,a),white,'blade'+id,1.32)
        }
        stripe(px,127,66.5,4,100,trim)
        spill(px,177,67,44,132,neon,.23)

      }else{
        const doorX=width*.275
        box(doorX,0,0,62,103,4,ink)
        panel(doorX,0,5.6,55,98,white,'steel')
        box(doorX,102,0,38,6,9,iron)
        stripe(doorX,102,9.3,31,3,back?'#ff5439':trim)
        spill(doorX,96,10,98,125,back?'#ff5439':trim,.38)
        const mid=-half*.31,w=width*.46
        box(mid,0,0,w+8,112,4,iron)
        panel(mid,1,4.5,w,105,white,side===3&&key%2?'graffiti':'shutter',.6,.85)
        box(mid,105,1,w+9,8,6,steel)
        box(mid,6,4,w+1,4,2,iron)
        for(const sign of [-1,1]){
          box(mid+sign*(w/2+3),0,0,4,111,8,iron)
        }
        if(back||side===1){
          box(doorX,121,0,61,37,16,iron)
          panel(doorX,123,16.3,58,34,white,'vent',.64)
        }
        if(club){
          const signY=back?125:122
          box(mid,signY-2,1,w+6,33,3,ink)
          panel(mid,signY,4.5,w+2,30,white,'sign'+id)
          spill(mid,signY+16,5,w*1.55,75,neon,.13)
        }else{
          for(let j=-1;j<=1;j++)panel(mid+j*27,47,5,24,39,white,'poster'+((key+j+4)%4),.73)
        }
        const pipe=-half+20
        box(pipe,0,0,5,161,5,steel)
        box(pipe+12,151,0,24,4,5,steel)
        box(pipe+24,97,0,4,58,6,steel)
        box(pipe+24,118,3,18,26,5,iron)
      }
      if(!front)continue
      // Cap the roof, add air handlers and an aerial against the skyline.
      quad(P(-half,top,0),P(half,top,0),P(half,top,-depth),P(-half,top,-depth),iron)
      for(const s of [-1,1]){
        const x=s*(half-70),offset=-depth*(s===-1?.32:.54)
        box(x,top,offset,77,34,47,steel,'white',1,true)
        panel(x,top+1,offset+47.3,75,32,white,'vent',.66)
      }
      box(half-57,top,-77,2,89,2,iron,'white',1,true)
      box(half-57,top+88,-78,4,4,4,'#ff2332','white',1.9,true)
      spill(half-57,top+90,-73,30,30,'#ff2929')
      if(id==='mothership'){
        // Saucer with a stepped dome and alternating portholes.
        for(const [r,r2,y,y2,col] of [[22,77,0,13,iron],[77,79,13,17,trim],[79,60,17,25,steel],[60,33,25,30,iron],[33,30,30,34,neon],[30,21,34,44,steel],[21,1,44,48,'#526077']]){
          const point=(a,r,h)=>P(Math.sin(a)*r,top+19+h,Math.cos(a)*r-53)
          for(let i=0;i<36;i++){
            const a=i*PI/18,e=a+PI/18
            quad(point(a,r,y),point(e,r,y),point(e,r2,y2),point(a,r2,y2),col,'white',.29+.44*(1+Math.cos(a)),1.16)
          }
        }
        spill(0,top+39,31,255,85,trim,.29)
      }else if(levels>=3){
        const x=-half+84,z=-depth*.44
        for(const d of [-33,33])box(x+d,top,z,4,45,4,steel,'white',1,true)
        for(let i=0;i<14;i++){
          const a=i*PI/7,q=a+PI/7
          const at=(u,y,r=46)=>P(x+Math.sin(u)*r,top+y,z+Math.cos(u)*r)
          quad(at(a,32),at(q,32),at(q,114),at(a,114),i%2?'#50343b':'#402f36','white',.27,.52+.44*Math.cos(a))
          for(const k of [38,64,93,112])quad(at(a,k,47),at(q,k,47),at(q,k+3,47),at(a,k+3,47),iron)
          quad(at(a,114,51),at(q,114,51),at(q,134,1),at(a,134,1),steel,'white',.53,.87)
        }
      }
    }
    visibility.push({cx,cz,opaque:batch.finish(),neon:lights.finish()})
  }
  return (t,camera)=>{
    halo.opacity=.89+.065*Math.sin(t*3.1)+.038*Math.sin(t*18.3)
    if(!camera)return
    for(const block of visibility){
      const d=Math.hypot(block.cx-camera.position.x,block.cz-camera.position.z)
      block.opaque(d);block.neon(d)
    }
  }
}
