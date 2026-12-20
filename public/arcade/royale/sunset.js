// Sunset Boulevard. The lip of the patio follows the two adjoining walls.
// Keep it inside the footprint so the sidewalk and the shooting lanes stay clear.
export function storePaint({c,rect,gradient,circle,write,glow,tile,seeded}){
  function autographs(w,h){
    const pen=seeded(291)
    gradient(0,0,w,h,'#362225','#0e0d14','#1c151d','#372325')
    const bills=['B. Jay','Luis Gomez','Dan Soder','J. List','Dave Smith','Josie','Ari Shaffir','Mark Normand','Tim Dillon','S. Gillis','J. DeRosa','Dru','M. Rainey','Tim B.',
      'Joe Rogan','Mike Cannon','C. Faga','Nate','Bobby K.','Lemaire','Zac Amico','Tom Segura',
      'K. Ryan','Annie','Kim C.','S. Gardini','Kerryn','N. Ali','H. Foley','Bert K.','S. Rannazzisi','Jim Norton']
    for(let j=0;j<4;j++)for(let i=0;i<8;i++){
      const name=bills[(j*8+i)*13%bills.length]
      c.save()
      c.translate(64+i*125+pen()*21-10,19+j*37+pen()*7)
      c.rotate(-.3+pen()*.48)
      c.scale(.85+pen()*.25,.8+pen()*.3)
      const color=pen()<.2?'#ae978c':'#e0d6c8'
      write(name,0,0,15+pen()*3,color,104,'italic','"Segoe Script","Brush Script MT",cursive')
      c.strokeStyle=color+'8a';c.lineWidth=.84
      c.beginPath();c.moveTo(-48,6);c.bezierCurveTo(-55,-21,-23,-10,-35,2)
      for(let x=-35;x<36;x+=8)c.bezierCurveTo(x,7,x+4,-14*pen(),x+9,1)
      c.moveTo(-42,9);c.lineTo(44,5);c.stroke()
      c.restore()
    }
  }
  tile('autographs',0,0,1024,152,autographs)
  tile('lineup',0,1792,128,256,(w,h)=>{
    gradient(0,0,w,h,'#cfe4ec','#fffdda','#c6dafe')
    for(let j=0;j<10;j++)rect(0,j*25,w,1,'#63586266')
    for(const [i,s] of ['TONIGHT','IN THE','ORIGINAL','ROOM','','BIG JAY','LUIS J.','JOSIE','LATE SHOW'].entries())
      write(s,64,17+i*26,17,i===0?'#892e21':'#131122',108,'900','Arial,sans-serif')
  })
  tile('roundel',1920,1920,128,128,()=>{
    c.clearRect(0,0,128,128)
    circle(64,64,61,'#090912');circle(64,64,58,'#76cbef');circle(64,64,56,'#c8f6ff')
    glow(60,61,57,'#ffffff')
    for(const [i,s] of ['THE','COMEDY','STORE'].entries()){
      const size=i===1?20:21
      c.strokeStyle='#100f19';c.lineWidth=.95
      const y=39+i*25
      write(s,64,y,size,'#100f19',104,'900','Georgia,serif')
      c.strokeText(s,64,y,104)
    }
  })
  tile('counter',1920,1792,128,128,(w,h)=>{
    gradient(0,0,w,h,'#130d18','#532025','#100a14')
    for(const y of [40,80,120]){
      glow(64,y-6,78,'#eb431a89')
      for(let i=0;i<10;i++){
        const x=i*12+7
        rect(x,y-24,8,23,['#811619','#4e2227','#cf7515','#14252e'][i%4])
        rect(x+2,y-31,4,12,'#7a3c2d');rect(x+1,y-17,6,10,'#e6bd8e')
        rect(x+1,y-24,1,21,'#fffdbb')
      }
      rect(0,y,w,5,'#140f18');rect(0,y-2,w,2,'#ffa052')
    }
  })
}

export function sunset({side,width,depth,box,panel,quad,P,spill,diagonal}){
  const half=width/2,ink='#141019',gold='#f69448',cream='#fff1bc',white='#ffffff'
  const west=side===3,front=side===0
  if(front){
    quad(P(-half,179,0),P(half,179,0),P(half,179,-depth),P(-half,179,-depth),ink)
    // Stepped roof line, dark upstairs wall and high windows.
    box(59,175,-213,289,60,120,'#231b29','white',1,true)
    for(let j=0;j<7;j++){
      const x=-56+j*37
      panel(x,191,-92.5,30,26,'#080913')
      panel(x,193,-92,26,22,white,'window'+(j%3),.32)
    }
    box(58,235,-218,298,4,129,'#473043','white',1,true)
  }
  if(!west&&!front){
    box(0,0,-4,width,179,4,ink)
    for(let i=0;i<3;i++)panel(0,i*59,.5,width,59,white,'autographs',.58)
    box(12,0,1,70,106,5,'#221825')
    panel(12,1,6.2,62,100,white,'steel',.63)
    panel(12,104,6.5,66,3,'#ff302b','white',1.8)
    spill(12,99,7,105,64,'#ff2019',.35)
    return
  }
  // The inside walls are recessed behind the open patio.
  const bays=front?5:3
  const outer=front?half:-half
  const cut=front?44:-44
  const inner=width-44
  const behind=48
  panel(cut/2,0,-behind,inner+2,126,'#381220')
  panel(cut/2,45,-behind+1,inner,64,white,'autographs',.95)
  box(0,0,-behind,width,4,behind,'#372431')
  box(0,117,-behind,width,5,behind+2,'#4f231f')
  const step=width/bays
  for(let i=0;i<bays;i++){
    const x=-half+(i+.5)*step
    const door=front&&i===3||west&&i===0
    if(door){
      box(x,0,-38,step,118,11,ink)
      panel(x,3,-26,step-6,107,white,'door1',1.05)
      for(const s of [-1,1])box(x+s*(step/2-3),0,-26,3,116,25,'#5f1821')
      box(x,110,-26,step,6,26,'#ffd788','white',1.9)
      spill(x,87,1,step*1.6,131,'#ff8124',.31)
    }else{
      // Open red-lit room with back bar, brass counter edge and stools.
      panel(x,43,-46,step-2,48,white,'counter',1.05)
      box(x,0,-40,step,44,9,'#220e17')
      box(x,43,-40,step,3,11,'#cc5e22')
      box(x,44,-30,step,1,2,cream)
      for(const d of [-22,12]){
        box(x+d,2,-21,3,29,4,'#52404b')
        box(x+d,30,-26,17,5,14,'#8c1b2f')
        box(x+d,34,-12,16,16,3,'#50142b')
      }
      box(x,0,-6,step+.25,41,6,ink)
      panel(x,1,.35,step,39,white,'autographs',.53)
      box(x,40,-9,step,2,10,'#eaba89')
      if(i%2===0){
        box(x,64,-42,55,33,6,ink)
        panel(x,66,-35.6,51,29,white,'poster1',1.5)
        spill(x,80,-34,94,53,'#44acff',.27)
      }
      // Pendant lamps picked out against the black ceiling.
      box(x,102,-21,1.3,15,1.3,'#a8613d')
      for(let j=-3;j<=3;j++){
        const h=12-Math.abs(j)*2
        box(x+j*2.3,103-h,-21,1.85,h,2,j%2?gold:cream,'white',1.8,true)
      }
      spill(x,98,-15,67,64,'#ff5729',.87)
      spill(x,65,-4,step*1.5,91,'#ef0c25',.26)
    }
  }
  for(let i=0;i<=bays;i++){
    const x=-half+i*step
    if(x!==outer||west){
      box(x,0,-6,6,119,8,'#471826')
      // Pull the drapes in at the tie, then let them open over the low wall.
      for(const [y,Y,a,b] of [[41,62,9,4],[62,118,4,14]]){
        quad(P(x-a,y,2.3),P(x+a,y,2.3),P(x+b,Y,2.3),P(x-b,Y,2.3),white,'drape',1.15,1.5)
      }
      box(x,60,2.4,10,2,1,gold)
    }
  }
  box(0,119,-1,width,60,3,ink)
  panel(0,120,2.4,width,58,white,'autographs',.69)
  for(const y of [119,177]){
    box(0,y-1,-3,width,2.1,6,'#986348')
    const n=Math.round(width/9)
    for(let i=0;i<n;i++){
      const x=-half+(i+.5)*width/n
      panel(x,y-1.1,3.3,2.7,2.6,cream,'white',2.7)
      spill(x,y,4,14,14,'#ffac53',.7)
    }
  }
  if(!front)return
  // The round sign is angled toward traffic. Give it a back, a metal rim
  // and a steel bracket so it reads from the side street too.
  const sign=-85
  for(const s of [-1,1])box(sign+s*11,177,-31,3,27,4,'#12121b','white',1,true)
  diagonal(sign-10,180,-29,sign+10,200,-29,2,'#453c3f')
  const point=(x,y,z)=>P(sign+x*.819-z*.574,222+y,-13+x*.574+z*.819)
  const disk=(r,z,flip=1)=>[point(-r*flip,-r,z),point(r*flip,-r,z),point(r*flip,r,z),point(-r*flip,r,z)]
  for(const dir of [1,-1])quad(...disk(44,dir*3,dir),white,'roundel',1.21)
  for(let i=0;i<40;i++){
    const at=(j,z)=>point(41*Math.cos(j*Math.PI/20),41*Math.sin(j*Math.PI/20),z)
    quad(at(i,-3),at(i+1,-3),at(i+1,3),at(i,3),ink)
  }
  spill(sign,222,18,165,165,'#74caff',.16)
  // A smaller changeable white light box projects out over the sidewalk.
  const x=48
  box(x,103,1,8,63,38,ink,'white',1,true)
  for(const dir of [-1,1]){
    const pt=(z,y)=>P(x+dir*4.25,y,20+z*dir)
    quad(pt(18,105),pt(-18,105),pt(-18,164),pt(18,164),white,'lineup',1.24)
    for(let y=107;y<164;y+=5)for(const z of [-18,18])
      quad(pt(z+.8,y),pt(z-.8,y),pt(z-.8,y+1.7),pt(z+.8,y+1.7),cream,'white',2)
  }
  spill(x,134,40,80,110,'#ffbd69',.16)
}
