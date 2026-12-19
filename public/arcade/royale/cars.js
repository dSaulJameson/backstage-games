import * as T from '../../combat2/vendor/three.module.min.js'

// Shared coachwork. The body is a stack of rounded sections with different
// front and rear overhangs. +Z is the nose, and the street is y = 0.
function sedan(){
  const pos=[],surface=[],uv=[],tri=[]
  function vertex(x,y,z,type,u=0,v=0){
    pos.push(x,y,z);surface.push(type);uv.push(u,v)
    return surface.length-1
  }
  function quad(a,b,c,d){tri.push(a,b,c,a,c,d)}
  function loft(type,rings){
    let prev
    for(const [y,w,rear,nose,r] of rings){
      const row=[]
      for(let corner=0;corner<4;corner++){
        const dx=corner===0||corner===3?1:-1
        const dz=corner<2?1:-1
        for(let i=0;i<=3;i++){
          const a=(corner+i/3)*Math.PI/2
          row.push(vertex(dx*(w-r)+r*Math.cos(a),y,(dz>0?nose:rear)-dz*r+r*Math.sin(a),type))
        }
        if(corner%2===0)row.push(vertex(0,y+.38,dz>0?nose+.38:rear-.38,type))
      }
      if(prev)for(let i=0;i<row.length;i++){
        const j=(i+1)%row.length
        quad(prev[i],row[i],row[j],prev[j])
      }
      else for(let j=2;j<row.length;j++)tri.push(row[0],row[j-1],row[j])
      prev=row
    }
    for(let j=2;j<prev.length;j++)tri.push(prev[0],prev[j],prev[j-1])
  }
  function panel(a,b,c,d,type){
    quad(vertex(...a,type,0,0),vertex(...b,type,1,0),vertex(...c,type,1,1),vertex(...d,type,0,1))
  }
  function box(x,y,z,w,h,d,k){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,a=z-d/2
    panel([l,b,f],[r,b,f],[r,t,f],[l,t,f],k)
    panel([r,b,a],[l,b,a],[l,t,a],[r,t,a],k)
    panel([l,b,a],[l,b,f],[l,t,f],[l,t,a],k)
    panel([r,b,f],[r,b,a],[r,t,a],[r,t,f],k)
    panel([l,t,f],[r,t,f],[r,t,a],[l,t,a],k)
    panel([l,b,a],[r,b,a],[r,b,f],[l,b,f],k)
  }
  function wheel(s,z){
    // Concentric sidewall, alloy rim, tire shoulder and wheel well lip.
    const steps=18
    let prev
    for(const [x,r] of [[25.6,9.7],[28.8,10.9],[30.1,10.2],[30.5,9.3],[30.75,6.5]]){
      const row=[]
      for(let i=0;i<steps;i++){
        const a=i*2*Math.PI/steps,dy=Math.cos(a),dz=Math.sin(a)*s
        row.push(vertex(s*x,10.92+r*dy,z+r*dz,2,.5+.5*dz,.5+.5*dy))
      }
      if(prev)for(let i=0;i<steps;i++){
        const j=(i+1)%steps
        quad(prev[i],prev[j],row[j],row[i])
      }
      prev=row
    }
    prev=prev.map(i=>vertex(...pos.slice(i*3,i*3+3),9,uv[2*i],uv[2*i+1]))
    const center=vertex(s*30.76,10.92,z,9,.5,.5)
    for(let i=0;i<steps;i++)tri.push(center,prev[i],prev[(i+1)%steps])
    let outer,inner
    for(let i=0;i<=11;i++){
      const a=i*Math.PI/11,dy=Math.sin(a),dz=Math.cos(a)*s
      const o=vertex(s*29.96,10.9+dy*12.6,z+dz*12.6,0)
      const n=vertex(s*30.18,10.9+dy*11.5,z+dz*11.5,0)
      if(i)quad(outer,inner,n,o)
      outer=o;inner=n
    }
  }
  loft(2,[[6,26.6,-56.5,56.5,7],[8,29,-59.7,59.5,6],[10,29,-59.6,59.6,6]])
  loft(0,[[8,27.1,-58,58,6],[11,28.7,-60,59.6,7],[16,29.4,-59.1,58.7,8],
    [24.8,29.68,-58.3,57.3,9],[27.2,29.42,-57.9,56.4,10],[29.3,27.76,-56.6,52.3,11],
    [30.3,25.9,-54,45,11],[31.2,22,-47.5,31.6,9]])
  loft(3,[[30.4,27,-43,31,5],[31.3,27.1,-43,31,5],[31.77,26.9,-42.4,30.44,5]])
  loft(1,[[31.5,26.95,-42.5,30.8,5],[36.4,25.8,-37.9,25,5],[43.9,23.3,-30.3,14.9,5],
    [46.4,22.1,-26,10.9,5.8]])
  loft(0,[[45.1,22.9,-28.3,13.7,6],[46.63,22.78,-26.9,12,6],[47.8,21.45,-24.5,10,6],
    [48.56,18,-22.5,7,5],[48.85,11,-19,4.5,4]])
  for(const s of [-1,1]){
    wheel(s,37);wheel(s,-37)
    box(s*29.37,9.3,0,1.4,2.8,51,2)
    box(s*29.67,10.66,0,1.15,.64,49.4,3)
    for(const z of [-24.8,-3.9]){
      box(s*29.55,26.51,z,.84,1.91,6.71,4)
      box(s*30,26.81,z,.77,.74,5.94,3)
    }
    box(s*27.5,33.6,22.1,4.65,1.54,2.75,4)
    box(s*29.6,34.8,21.2,4.8,2.98,6.71,0)
    box(s*29.6,34.75,17.79,4.11,2.31,.34,3)
    box(s*29.7,34.5,24.58,4.22,.63,.23,5)
    box(s*19.65,23.5,57.13,13.63,5.54,2.25,4)
    box(s*19.81,23.8,58.25,12.58,4.26,.36,5)
    box(s*19.03,14.6,58.74,12.3,4.86,1.42,2)
    box(s*19.03,14.6,59.47,9.33,.88,.28,5)
    box(s*18.6,25.7,-57.54,16.1,5.46,2.27,4)
    box(s*18.6,26.04,-58.74,14.93,4.14,.47,6)
    box(s*20,12.5,-59.65,9.3,1.18,.74,6)
    box(s*20,7.64,-58.43,7,3.08,4.11,3)
    box(s*20,7.64,-60.54,6,2.28,.21,4)
  }
  box(0,22.4,57.7,25.1,8.85,2.74,3)
  box(0,22.4,59.1,23.8,7.6,.46,4)
  for(let i=-2;i<=2;i++)box(0,22.4+i*1.3,59.38,23.75,.36,.3,3)
  box(0,22.4,59.74,4.48,4.26,.52,3)
  box(0,22.4,60.05,3.52,3.46,.19,4)
  box(0,13.3,59.54,24,5.8,1.12,4)
  box(0,25.93,-58.5,22,1.06,.56,6)
  box(0,17,-59.36,18,7.73,1.86,4)
  box(0,20.92,-60.35,19.34,.74,.44,3)
  for(const s of [-1,1]){
    const h=s>0?14:17
    panel([-7*s,h-2.84,s*60.52],[7*s,h-2.84,s*60.52],[7*s,h+2.84,s*60.52],[-7*s,h+2.84,s*60.52],8)
  }
  // Lightbox is collapsed by the non-cab instances.
  box(0,49.3,-7,30,2.6,12,10)
  box(0,53.45,-7,27,8.05,9.21,10)
  for(const s of [-1,1]){
    const z=-7+s*4.71
    panel([-12.9*s,50,z],[12.9*s,50,z],[12.9*s,56.98,z],[-12.9*s,56.98,z],7)
  }
  const model=new T.BufferGeometry()
  model.setIndex(tri)
  model.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  model.setAttribute('surface',new T.Float32BufferAttribute(surface,1))
  model.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  model.computeVertexNormals()
  return model
}

// Reflections use a cylindrical strip of colored windows and neon. The
// bottom row of the same atlas carries the taxi sign, wheel and plates.
function atlas(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=512
  const c=canvas.getContext('2d')
  let state=2873
  const rnd=()=>((state=(1664525*state+1013904223)>>>0)/4294967296)
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  const disc=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  const sky=c.createLinearGradient(0,0,0,384)
  for(const [t,col] of [[0,'#495478'],[.38,'#8d9aca'],[.58,'#464265'],[.76,'#26273c'],[1,'#0c1729']])sky.addColorStop(t,col)
  rect(0,0,1024,384,sky)
  for(let i=0;i<32;i++){
    const x=i*32,h=48+149*rnd()
    rect(x,h,32,279-h,'#121731')
    for(let y=h+3;y<270;y+=9)for(let j=0;j<4;j++)if(rnd()<.46)
      rect(x+j*8+1,y,5,5,rnd()>.78?'#e3b791':'#8ab3e5')
  }
  for(const [x,w,col] of [[18,175,'#e62e4f'],[233,103,'#26caff'],[441,200,'#ff5321'],[753,146,'#7761ff'],[920,96,'#ffda8c']]){
    c.shadowColor=col;c.shadowBlur=26
    for(let j=0;j<4;j++)rect(x,207+12*j,w,4,col)
    for(let j=0;j<6;j++)rect(x+7+j*11,202,3,77,col)
    c.shadowBlur=0
  }
  c.textAlign='center'
  rect(0,384,512,128,'#ffbb17')
  for(let i=0;i<2;i++)for(let j=0;j<7;j++)for(const dx of [0,459])
    rect(dx+5+i*22,390+17*j,22,17,(i+j)%2?'#131727':'#ffcd32')
  disc(114,448,52,'#080919')
  c.fillStyle='#ffcb39';c.font='900 49px Arial,sans-serif';c.fillText('BG',114,465,82)
  c.fillStyle='#080919';c.font='900 105px Arial,sans-serif';c.fillText('TAXI',310,486,262)
  rect(512,384,256,128,'#f8de9a')
  rect(512,384,256,34,'#2a3c60')
  c.fillStyle='white';c.font='bold 25px sans-serif';c.fillText('BACKSTAGE',640,413)
  c.fillStyle='#111d37';c.font='900 80px monospace';c.fillText('BG 404',640,490,221)
  rect(768,384,256,128,'#0c0f1d')
  c.save();c.translate(832,448)
  disc(0,0,63,'#7a8393');disc(0,0,58,'#e8f1fa');disc(0,0,55,'#34384b');disc(0,0,49,'#0c1021')
  for(let j=0;j<10;j++){
    c.rotate(Math.PI/5)
    rect(-6,0,10,54,'#687489')
    rect(-6,0,3.7,54,'#e4f1ff')
  }
  disc(0,0,24,'#9da9bc');disc(0,0,14,'#202437');disc(0,0,8,'#c3d2df')
  for(let j=0;j<5;j++){c.rotate(Math.PI*.4);disc(0,18,3.6,'#202537')}
  c.restore()
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=2
  return tex
}

function finish(){
  return new T.ShaderMaterial({
    uniforms:{detail:{value:atlas()}},side:T.DoubleSide,
    vertexShader:`
      attribute float surface;
      varying vec3 point,n,body,local;
      varying vec2 coord;
      varying float kind,cab;
      void main(){
        body=instanceColor;
        cab=body.r>.92 && body.b<.08?1.:0.;
        local=position;
        kind=surface;
        coord=uv;
        if(cab<.5&&(kind>9.5||abs(kind-7.)<.1))local=vec3(0.,45.,-7.);
        point=(instanceMatrix*vec4(local,1.)).xyz;
        n=mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      varying vec3 point,n,body,local;
      varying vec2 coord;
      varying float kind,cab;
      uniform sampler2D detail;
      void main(){
        vec3 v=cameraPosition-point;
        float dist=length(v);
        vec3 V=normalize(v),N=normalize(n);
        if(dot(V,N)<0.)N=-N;
        vec3 R=reflect(-V,N);
        float f=pow(clamp(1.-dot(V,N),0.,1.),3.);
        float x=abs(local.x),y=local.y,z=local.z;
        vec3 col=body;
        if(kind<1.5||abs(kind-3.)<.1){
          vec2 lookup=vec2(fract(.5+.159155*atan(R.z,R.x)+point.x*.00033),.25+.75*(.34+.44*R.y));
          lookup.y=clamp(lookup.y,.28,.98);
          vec3 env=texture2D(detail,lookup).rgb;
          float sky=max(0.,N.y);
          float strip=1.-smoothstep(.015,.11,abs(R.y-.54));
          vec3 shine=env*(.28+f*.75)+vec3(.18,.23,.31)*strip;
          if(kind>2.5){
            col=vec3(.16,.18,.24)+env*.97+strip*.52;
          }else if(kind>.5){
            float dx=x-(26.95-.285*(y-31.5));
            bool frame=dx<-.53&&((z>4.&&z<29.-(y-31.5)*1.1)||(z<0.&&z>(y-31.5)*1.1-41.));
            float corner=max(z-30.8+(y-31.5)*1.22,-42.5-z+(y-31.5)*1.05);
            bool pillar=dx>-.65&&(abs(z+7.)<1.21||abs(z+23.)<.44);
            col=vec3(.007,.021,.052)+env*(.19+.46*f)+vec3(.085,.11,.19)*sky+strip*.074;
            if(pillar||y<32.6||y>44.7||frame&&corner<-.6&&x>19.)col*=.15;
            if(corner>-.8&&x>20.-.22*(y-32.))col=body*.54+shine*.45;
          }else{
            vec3 light=vec3(.31,.35,.52)+vec3(1.,.96,.87)*sky*.48;
            light+=vec3(.34,.1,.12)*max(0.,dot(N,vec3(.83,.3,.47)));
            light+=vec3(.08,.23,.34)*max(0.,dot(N,vec3(-.57,.25,-.78)));
            col=body*light+shine*(.29+.55*f+sky*.43);
            if(x>28.&&y<29.6){
              float a=abs(abs(z)-37.);
              if(length(vec2(a,y-10.92))<11.7)col=vec3(.005,.006,.01);
              if(abs(z)<30.&&y>11.){
                float seam=min(abs(z+6.6),min(abs(z-23.9-.06*y),abs(z+22.+.23*y)));
                col*=.23+.77*smoothstep(.075,.37,seam);
                if(cab>.5&&y>19.4&&y<23.7){
                  float chk=mod(floor((y-19.4)/2.15)+floor((z+30.)/2.15),2.);
                  col=mix(vec3(.008),col,mix(chk,.6,smoothstep(350.,850.,dist)));
                }
              }
              col*=.47+.53*smoothstep(10.6,16.5,y);
              col+=vec3(.065,.061,.054)*(1.-smoothstep(.04,.49,abs(y-15.5)));
            }
          }
        }else if(kind<2.5){
          col=vec3(.006,.008,.015)+.034*max(0.,N.y)+.027*f;
        }else if(kind<4.5||kind>9.5){
          col=vec3(.008,.011,.022)+.024*max(.0,N.y);
        }else if(kind<5.5){
          col=vec3(2.,1.62,1.02);
          if(coord.x<.11||coord.x>.89)col=vec3(1.3,.36,.04);
        }else if(kind<6.5){
          col=vec3(1.49,.013,.026);
          if(abs(coord.y-.48)<.09)col*=.13;
        }else if(kind<7.5){
          col=texture2D(detail,vec2(.005,.009)+coord*vec2(.49,.231)).rgb*1.24;
        }else if(kind<8.5){
          col=texture2D(detail,vec2(.503,.005)+coord*vec2(.244,.24)).rgb*.71;
        }else{
          col=texture2D(detail,vec2(.75,0.)+coord*vec2(.125,.25)).rgb*.66;
        }
        float fog=1.-exp(-.0000004356*dist*dist);
        gl_FragColor=vec4(mix(col,vec3(.055,.091,.208),fog),1.);
        #include <colorspace_fragment>
      }`
  })
}

const fleet=new WeakMap()
const colors=[0xffb51b,0xac2143,0x3085a6,0x776cab,0x1b555a,0xd6e2eb]
export function addCar(add,x,z,rot,index){
  if(!fleet.has(add))fleet.set(add,{geometry:sedan(),material:finish()})
  const {geometry,material}=fleet.get(add)
  const tint=index%3===0?colors[0]:colors[1+index%5]
  add(geometry,material,x,0,z,1,1,1,tint,0,rot)
}
