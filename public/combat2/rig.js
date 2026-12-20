import {art} from '../art.js'
import {costume} from '../costumes.js'
import {grapplePose} from './grapple.js'
import {performanceFor,whipPose,catchPose} from './motion.js'
import {fitShirt,strikeTrack} from './wardrobe.js'
import {features} from './sculpt-features.js'
import {anatomy} from './anatomy.js'
import {fist as fistSculpt} from './hand.js'
import * as THREE from './vendor/three.module.min.js'

// Body coordinates are in arena units. The two opponents are built facing +X,
// then mirrored as a whole so that the lead shoulder always faces the opponent.
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
const {sin,cos,PI}=Math, tau=2*PI, up=V(0,1,0)
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=(x,a,b)=>{const u=clamp((x-a)/(b-a)); return u*u*(3-2*u)}
const ink=0x141423,black=0x252433,steel=0xbac9da,white=0xfff5dc,gold=0xffbd23,amber=0xba5d0f
const denim=0x3c5270

// Broad paint planes with a tighter highlight and a warm/cool contour.
// Use the underlying pigment for the shadow so blacks stay saturated.
function stageMaterial(options){
  const mat=new THREE.MeshStandardMaterial(options)
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float facing = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float sun = dot(normal,vec3(.40,.77,.49));
      float aa = clamp(fwidth(sun)*.55,.022,.108);
      float shade = .145 + .265*smoothstep(-.18-aa,-.18+aa,sun)
        + .41*smoothstep(.32-aa,.32+aa,sun) + .30*smoothstep(.72-aa,.72+aa,sun);
      vec3 pigment = diffuseColor.rgb * mix(vec3(.83,.64,.81),vec3(1.12,.97,.84),smoothstep(-.3,.45,sun));
      vec3 paint = pigment*shade + vec3(.098,.063,.038)*smoothstep(.80-aa,.88+aa,sun);
      outgoingLight = mix(paint,outgoingLight,.25);
      vec3 rim = mix(vec3(.035,.46,1.),vec3(1.,.48,.065),smoothstep(-.2,.35,normal.x));
      float edge = (1.-smoothstep(.32,.51,facing))*smoothstep(.05,.30,facing);
      float fabric=1.-smoothstep(.025,.24,dot(diffuseColor.rgb,vec3(.33)));
      outgoingLight += rim*edge*(.68+.31*normal.y);
      // A narrow reflected strip from the opposite side and an inked
      // half-tone under the planes. Broad highlights preserve the drawing.
      float sheen=pow(max(0.,dot(normal,normalize(vec3(-.48,.72,.48)))),16.);
      outgoingLight+=vec3(.19,.38,.69)*sheen*(.42+.25*fabric);
      vec2 halftone=gl_FragCoord.xy*mat2(.866,.5,-.5,.866)*.31;
      float dots=1.-smoothstep(.15,.36,length(fract(halftone)-.5));
      outgoingLight*=1.-.22*dots*(1.-smoothstep(-.30,.15,sun));
      outgoingLight = mix(vec3(.005,.002,.011),outgoingLight,smoothstep(.135,.22,facing));
      #include <opaque_fragment>
    `)
  }
  return mat
}

// Draw the far side of the same animated surface just outside its contour.
// Moving it slightly back keeps trim and intersecting folds free of ink.
function inkContour(rig){
  const outline=new THREE.ShaderMaterial({
    side:THREE.BackSide,
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 v=modelViewMatrix*vec4(transformed,1.);
        vec3 n=normalize(normalMatrix*objectNormal);
        float width=.0105*length(modelMatrix[0].xyz);
        v.xy+=n.xy*width;
        v.z-=width*2.8;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      void main(){
        gl_FragColor=vec4(.004,.002,.009,1.);
        #include <colorspace_fragment>
      }`
  })
  rig.traverse(mesh=>{
    if(!mesh.isMesh||mesh.material.emissiveMap||mesh.userData.noOutline)return
    const geo=mesh.geometry
    geo.addGroup(0,geo.index.count,0)
    geo.addGroup(0,geo.index.count,1)
    mesh.material=[mesh.material,outline]
  })
}

// Muscle relief sculpted in Blender. Each ring keeps the radius the costume
// asks for and takes its outline from the fused muscle groups, so biceps,
// calves and kneecaps read in silhouette under skin and, more softly, cloth.
function relief(part,side=1,gain=1,from=0,to=1,taper=0){
  const rows=anatomy[part],n=rows[0].length
  return (y,a)=>{
    const t=clamp((y-from)/(to-from))*(rows.length-1),j=Math.min(rows.length-2,Math.floor(t))
    const u=((side<0?PI-a:a)/tau%1+1)%1*n,i=Math.floor(u)%n,k=(i+1)%n,f=u-Math.floor(u)
    const low=rows[j][i]+(rows[j][k]-rows[j][i])*f,high=rows[j+1][i]+(rows[j+1][k]-rows[j+1][i])*f
    return 1+gain*(1-taper*ease(y,to-.14,to))*((low+(high-low)*(t-j))*.001-1)
  }
}
// The hinge mesh continues the upper relief into the lower one across a joint.
// Bias the cloth folds toward the outside of a bent joint, lifting the
// front and gathering the inside. Each crease has a shadow and lit lip.
function drape(base,side,folds){
  const fabric=(y,a)=>{
    let lift=0,shade=1
    for(const [center,width,tilt,depth] of folds){
      const u=(y-center)/width
      if(Math.abs(u)>=1)continue
      const taper=1-u*u
      const bias=sin(a+.3)*side
      lift+=tilt*taper*(bias+.22*cos(2*a))
      shade*=1+depth*taper*(u<0?-.95:.52)*(.73+.27*cos(a)*side)
    }
    return [lift,shade]
  }
  return Object.assign(base,{fabric})
}
function hinge(above,below,side,gain){
  const a=relief(above,side,gain),b=relief(below,side,gain)
  return (d,angle)=>{
    const m=clamp(.5+d/.128)
    return a(Math.min(1,1+d),angle)*(1-m)+b(Math.max(0,d),angle)*m
  }
}

// Stitch sculpted cross sections together. Trim, seams and laces bake into the
// same indexed buffer as the garment, so each moving bone takes one draw call.
function sculpt(parent,material,build) {
  const pos=[],colors=[],idx=[]
  const color=new THREE.Color()
  function rings(n,rows,paint,point){
    const start=pos.length/3
    for(let j=0;j<rows;j++){
      for(let i=0;i<n;i++){
        const [x,y,z,c=paint,shade=1]=point(j,tau*i/n,i)
        pos.push(x,y,z)
        color.set(c).multiplyScalar(shade)
        colors.push(color.r,color.g,color.b)
        if(j){
          const a=start+(j-1)*n+i,b=start+(j-1)*n+(i+1)%n
          idx.push(a,b,a+n,b,b+n,a+n)
        }
      }
    }
  }
  // y, lateral and sagittal radii, color, lateral and sagittal center offsets.
  function shape(c,sections,n=16,form) {
    if(form){
      // Extra rings between like-coloured sections carry the relief along the bone.
      const full=sections.map(([y,x,z=x,col=c,dx=0,dz=0])=>[y,x,z,col,dx,dz])
      sections=full.flatMap((s,j)=>{
        const next=full[j+1]
        if(!next||s[3]!==next[3]||next[0]-s[0]<.08)return [s]
        return [s,...[1/3,2/3].map(t=>s.map((v,k)=>k===3?v:v+(next[k]-v)*t))]
      })
    }
    rings(n,sections.length,c,(j,a)=>{
      const [y,x,z=x,col=c,dx=0,dz=0]=sections[j]
      const f=form?form(y,a):1
      const [lift,crease]=form?.fabric?.(y,a)||[0,1]
      return [dx+x*f*sin(a),y+lift,dz+z*f*cos(a),col,crease]
    })
  }
  function oval(c,x,y,z,w,h=w,d=w,n=12,m=7) {
    rings(n,m+1,c,(j,a)=>{
      const b=PI*(j/m-.5)
      return [x+w*sin(a)*cos(b),y+h*sin(b),z+d*cos(a)*cos(b),c,.76+.24*sin(b)]
    })
  }
  function cord(c,r,points,n=6){
    const path=points.map(p=>V(...p))
    let left,front
    rings(n,path.length,c,(j,a,i)=>{
      if(!i){
        const dir=path[Math.min(j+1,path.length-1)].clone().sub(path[Math.max(0,j-1)]).normalize()
        const ref=front||(Math.abs(dir.z)>.92?up:V(0,0,1))
        left=dir.clone().cross(ref).normalize()
        front=left.clone().cross(dir)
      }
      const p=path[j].clone().addScaledVector(left,r*sin(a)).addScaledVector(front,r*cos(a))
      return [p.x,p.y,p.z]
    })
  }
  // A welded Blender sculpt. `point` places and paints each baked vertex.
  // Mirrored copies reverse their winding so the surface keeps facing out.
  function solid(model,mirror,point){
    const start=pos.length/3,p=model.positions,t=model.triangles
    for(let i=0;i<p.length;i+=3){
      const [x,y,z,c,shade=1]=point(p[i]*1e-4,p[i+1]*1e-4,p[i+2]*1e-4,i/3)
      pos.push(x,y,z)
      color.set(c).multiplyScalar(shade)
      colors.push(color.r,color.g,color.b)
    }
    for(let i=0;i<t.length;i+=3)idx.push(start+t[i],start+t[i+(mirror?2:1)],start+t[i+(mirror?1:2)])
  }
  build(shape,oval,cord,rings,solid)
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh=new THREE.Mesh(geo,material)
  mesh.castShadow=true
  parent.add(mesh)
  return mesh
}

// Cut the shared stage outfits to each fighter's proportions. Dimensions affect
// only the visible meshes; the simulation owns reach and collision distances.
function tailoring(id,natural=false,field=false){
  const jay=id==='big-jay-oakerson',luis=id==='luis-j-gomez'
  const design=costume(id)
  const {top,build,height,detail}=design
  const fitted=build<=.91 && !['ari-shaffir','joe-list','tony-hinchcliffe'].includes(id)
  const size=jay?1.065:luis?1.035:fitted?.85:.93+(build-1)*.5
  const long=['leather','track','hood','jacket'].includes(top)
  const tank=['tank','singlet'].includes(top)||luis
  const shirt=detail==='varsity'?'#087349':design.shirt,accent=design.accent
  const sleeve=detail==='varsity'?white:top==='vest'?ink:shirt
  const hips=build*.92+(fitted?.22:.08)
  const seed=[...id].reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,0)
  // The arena has exaggerated proportions for the side camera. A free
  // camera needs a longer leg, a continuous shoulder slope and a shorter
  // distance from collar to jaw. Fit these once, outside the pose loop.
  const stock=clamp((build-.86)/.46)
  const leg=natural?.26-.104*stock:0
  const neck=natural?1.045-.026*stock:1.119
  return {...design,id,jay,luis,fitted,size,long,tank,sleeve,hips,seed,shirt,accent,natural,field,stock,leg,neck,
    skin:jay?0xd38360:luis?0xc87848:design.skin==='#ffc59c'?0xe79369:design.skin,
    pants:jay?denim:design.pants,
    height:jay||luis?1:height,width:jay?1:luis?1.085:1.01+(build-1)*.61}
}

// Prints wrap around the complete chest. Lapels, seams, badges, buttons and
// fabric patterns share a single material, even on the more elaborate outfits.
function screenPrint(c,k){
  const {top,accent,detail,shirt,id,seed}=k
  const block=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  const emblem=(color,path)=>{c.fillStyle=color;c.fill(new Path2D(path))}
  const dot=(color,x,y,r)=>{
    c.beginPath();c.arc(x,y,r,0,2*PI);c.fillStyle=color;c.fill()
  }
  const lettering=(label,px,y,maxWidth,color=accent,x=0)=>{
    c.textAlign='center';c.font='900 italic '+px+'px Impact, Arial Black, sans-serif';c.fillStyle=color
    c.fillText(label,x,y,maxWidth)
  }
  const cream='#ffefd9', dark='#151529'
  if(top==='plaid'){
    for(let i=-260;i<260;i+=102){
      block('#12183266',i,-256,50,512);block('#0d123574',-256,i,512,50)
      block(accent,i+8,-256,3,512);block(accent,-256,i+8,512,3)
      block('#f8f8ff99',i+63,-256,4,512);block('#f8f8ff99',-256,i+63,512,4)
    }
  }
  if(detail==='floral'||detail==='dots'){
    for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
      const x=i*94+(j%2)*46,y=j*81
      if(detail==='floral'){
        for(let p=0;p<6;p++){
          const a=p*PI/3+i+j
          dot(accent,x+cos(a)*16,y+sin(a)*16,11)
        }
        dot('#f5a14a',x,y,9)
      }else dot(accent,x,y,6)
    }
  }
  if(top==='jacket'||top==='leather'||top==='vest'){
    if(detail==='varsity'){
      emblem('#131120','M-116 -256 H116 L72 -151 L34 -76 L0 54 L-34 -76 L-72 -151 Z')
      for(const side of [-1,1]){
        c.save();c.scale(side,1)
        emblem('#073a29','M95 -256 H124 L38 -90 L0 65 L0 23 Z')
        emblem(cream,'M102 -256 H112 L27 -71 L0 53 L0 34 Z')
        emblem('#062f22','M93 141L203 83L209 101L94 157Z')
        emblem(cream,'M93 137L203 79L206 88L94 148Z')
        c.restore()
      }
      block('#042d21',-256,197,512,59);block(cream,-256,205,512,13);block(shirt,-256,228,512,10)
    }else{
      emblem(id==='steve-rannazzisi'||id==='mark-normand'?cream:dark,'M-108 -256H108L65 256H-65Z')
      for(const side of [-1,1]){
        c.save();c.scale(side,1)
        emblem('#08071c99','M85 -256H164L115 -166L165 -145L54 203L78 -20Z')
        emblem(top==='vest'?shirt:'#ffffff45','M86 -256H165L112 -177L156 -159L62 104Z')
        block(accent,108,73,104,13)
        block('#11112888',108,86,104,6)
        if(top==='leather')dot(cream,138,-149,9)
        c.restore()
      }
    }
  }
  if(top==='button'||top==='plaid'||detail==='varsity'){
    const opening=detail==='varsity'?36:-256
    block('#17132166',-8,opening,16,256-opening)
    for(let y=detail==='varsity'?54:-170;y<250;y+=detail==='varsity'?52:75)dot(cream,0,y,7)
    if(detail==='bow'){
      emblem(accent,'M-69 -218L0 -190L69 -218V-127L0 -158L-69 -127Z')
      dot('#ab122f',0,-173,18)
    }
  }else if(top==='track'){
    block(accent,-6,-256,12,512)
    for(let i=0;i<2;i++)block(accent,-256,-80+i*28,512,17)
  }else if(top==='overall'||detail==='straps'){
    for(const x of [-170,129]){
      block(accent,x,-256,41,409);block('#ac7d2c',x-6,-112,53,44);block(shirt,x+3,-103,35,27)
    }
    if(top==='overall'){
      block('#3e405e',-185,-82,370,355);block('#66688c',-129,-56,258,129)
      block(accent,-129,-56,258,6)
    }
  }else if(top==='hood'){
    emblem('#00001648','M-111 77H111L184 174V207H-184V174Z')
    if(detail==='stripe'){
      block(accent,-256,-75,512,69);block(cream,-256,2,512,11)
    }else if(detail==='letter')lettering('K',118,0,138)
    else lettering(id.split('-').map(s=>s[0]).join('').toUpperCase(),84,15,195)
  }else if(detail==='skankfest'){
    lettering('SKANK',95,-31,315,cream);lettering('FEST',94,49,260)
    block(accent,-136,68,272,8)
  }else if(detail==='cassette'){
    block(cream,-145,-112,290,190);block(dark,-133,-101,266,167)
    block(accent,-120,-84,240,43)
    for(const x of [-70,70]){dot(cream,x,-2,28);dot(dark,x,-2,14)}
    block(cream,-71,38,142,14)
  }else if(detail==='pocket'){
    emblem('#08051747','M-168 -116H-42V-9L-105 28L-168 -9Z')
    block(accent,-170,-116,130,8)
  }else if(detail==='sport'){
    lettering(id==='shane-gillis'?'PHILLY':id==='devan-costa'?'COSTA':'JERSEY',66,-82,322)
    lettering(id==='shane-gillis'?'87':String(seed%90+10),169,72,210,cream)
  }else if(detail==='stripe'||detail==='party'){
    for(let i=0;i<3;i++)block(i%2?cream:accent,-256,-95+i*44,512,27)
  }else if(top==='singlet'){
    emblem(accent,'M-237 -250L-32 4L-78 8L-10 172L-148 -18L-89 -13Z M237 -250L32 4L78 8L10 172L148 -18L89 -13Z')
    lettering('AMICO',100,-85,270,cream)
  }else if(detail==='saucer'){
    c.save()
    c.rotate(-.15)
    dot(accent,0,-44,58)
    for(const [w,h,y,color] of [[139,38,-18,accent],[117,26,-15,dark],[74,21,5,accent]]){
      c.beginPath();c.ellipse(0,y,w,h,0,0,PI*2);c.fillStyle=color;c.fill()
    }
    for(const [x,y] of [[78,-98],[52,-126],[-84,31],[-61,62]])dot('#ffdf79',x,y,7)
    c.restore()
  }else if(top==='tee'&&detail!=='straps'){
    const monogram=id.split('-').map(word=>word[0]).join('').toUpperCase()
    if(detail==='badge'||detail==='ink'){
      dot(accent,0,-49,121);dot(dark,0,-49,108);dot(shirt,0,-49,97)
      lettering(monogram,91,-17,156,cream)
    }else if(detail==='chain')lettering('LP',95,21,181)
  }
}

function jersey(parent,kit) {
  const {jay,luis}=kit
  // Original stage-kit screen prints. The fabric follows the changing radius
  // of the ribcage and abdomen instead of sitting on a flat badge.
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  const paint=(color,path)=>{c.fillStyle=color;c.fill(new Path2D(path))}
  c.fillStyle=jay?'#282633':luis?'#17182a':kit.shirt
  c.fillRect(0,0,512,512)
  c.translate(256,256)
  if(jay){
    for(let s of [-1,1]){
      c.save();c.scale(s,1)
      paint('#b1323e','M54 18L170 -118 124 -18 197 -70 73 78 120 -12Z')
      paint('#e33940','M61 68L163 39 104 79 146 77 56 110Z')
      c.restore()
    }
    paint('#f8e3c9','M-79 -32 Q-78 -96 0 -98 Q80 -96 81 -37 L65 -4 L73 19 L41 34 L28 75 L-34 75 L-43 34 L-74 19 L-66 -2Z')
    paint('#191725','M-63 -25L-12 -10Q-18 21 -48 10Z M62 -25L13 -10Q22 23 49 9Z M0 -5L16 23L-13 23Z M-24 79L-21 45L-16 77L-3 78L1 40L5 78L15 80L21 46L22 79Z')
    paint('#ee3740','M16 -97L-26 -56L-5 -56L-11 -30L27 -69L8 -69Z')
    c.fillStyle='#efe2cc'
    c.font='italic 900 96px Impact,Arial Black,sans-serif'
    c.textAlign='center'
    c.fillText('OAKERSON',0,-101,389)
    c.font='900 42px Arial Black,sans-serif'
    c.fillText('★  NYC  ★',0,132,193)
  }else if(luis){
    for(const s of [-1,1]){
      c.save();c.scale(s,1)
      paint('#fdb91e','M114 -256H150L256 -8V170Z M244 180L135 256H99Z')
      paint('#faf2c4','M160 -256H174L256 -74V-52Z')
      paint('#ffb51a','M0 -149L97 -256H117L0 -129Z M139 -256L170 -265L258 -35L246 -20Z')
      paint('#fff2be','M0 -135L107 -256H114L0 -127Z')
      paint('#0a0814','M0 -146L99 -256H81L0 -167Z')
      c.restore()
    }
    c.save()
    c.translate(-4,17)
    c.scale(1.05,1.05)
    // Coiled gold snake from the black jersey, readable at match distance.
    const coil='M69 -39C9 -124 -131 -87 -104 -24C-80 30 70 -12 78 47C86 93 3 91 -38 93Q-95 96 -120 145Q-72 115 -4 124C144 144 174 26 70 -4C11 -21 -72 -14 -56 -45Q-37 -72 21 -39Z'
    paint('#c8750a',coil)
    paint('#ffd046','M49 -65C-53 -122 -164 -49 -83 0C-50 21 37 3 72 36C46 -8 -96 19 -81 -47Q-61 -85 49 -65Z M-111 136Q-81 98 -16 100C119 106 100 49 84 28C146 68 74 121 -3 113Q-74 106 -111 136Z')
    c.save()
    c.clip(new Path2D(coil))
    c.strokeStyle='#55230e';c.lineWidth=3.6
    for(let j=0;j<12;j++)for(let i=0;i<10;i++){
      const x=-128+i*30+(j%2)*15,y=-92+j*21
      c.beginPath();c.moveTo(x-15,y);c.quadraticCurveTo(x,y+26,x+15,y);c.stroke()
    }
    c.restore()
    c.strokeStyle='#ffdf70';c.lineWidth=4;c.stroke(new Path2D(coil))
    c.translate(-12,-10)
    c.scale(1.42,1.32)
    paint('#ffc338','M-9 -73L56 -78L115 -44L73 -35L56 -18L13 -41Z')
    paint('#411829','M18 -54L53 -76L123 -46L92 -46L49 -57L13 -43Z M51 -38L116 -44L97 -27L59 -17Z')
    paint('#ffb00e','M15 -58L61 -73L121 -46L79 -43L48 -55L28 -43Z')
    paint('#321e15','M33 -64L61 -56L53 -48Z M62 -33L116 -44L86 -32Z')
    paint('#fff1a5','M59 -37L71 -36L65 -18Z M50 -68L83 -59L105 -48Z')
    paint('#ef4238','M83 -34L132 -25L153 -31L138 -22L152 -10L128 -20Z')
    c.restore()
  }else screenPrint(c,kit)
  // Drape shading: creases from each armpit, gathers above the hem and the
  // shadow under the neckband. Baked into the print, so they cost nothing.
  c.lineCap='round'
  const crease=(x0,y0,cx,cy,x1,y1,width)=>{
    for(const [dy,ink,wide] of [[0,'#00001a2e',width],[width*.7,'#fff8e81c',width*.55]]){
      c.strokeStyle=ink;c.lineWidth=wide
      c.beginPath();c.moveTo(x0,y0+dy);c.quadraticCurveTo(cx,cy+dy,x1,y1+dy);c.stroke()
    }
  }
  for(const s of [-1,1]){
    crease(s*222,-150,s*170,-118,s*118,-128,9)
    crease(s*226,-112,s*176,-70,s*132,-64,11)
    crease(s*230,-70,s*196,-14,s*158,6,8)
    if(!luis){
      crease(s*84,150,s*72,205,s*82,252,10)
      crease(s*176,120,s*158,190,s*170,252,12)
      crease(s*-8+20,176,s*6+14,214,s*-4+18,252,7)
    }
    // Cut the dark and bright planes of folds into the garment texture.
    c.save();c.scale(s,1)
    paint('#04062152','M240 -160L130 -91L187 -105L82 -43L222 -94Z M229 45L112 96L187 72L65 146L242 78Z')
    paint('#fff5cb2b','M218 -101L101 -46L179 -74Z M213 92L74 143L156 121Z')
    paint('#09061766','M215 150Q68 215 14 178L84 191L135 165L107 188Z')
    c.restore()
  }
  const shade=c.createLinearGradient(0,-256,0,-204)
  shade.addColorStop(0,'#00001466');shade.addColorStop(1,'#00001400')
  c.fillStyle=shade;c.fillRect(-256,-256,512,52)
  // Screen print and knitted fabric share a fine diagonal grain. Mipmapping
  // averages it away at gameplay distance and reveals it during the intro.
  c.save()
  for(let j=-512;j<512;j+=3){
    c.strokeStyle=j%2?'#fff9eb0a':'#00001424'
    c.beginPath();c.moveTo(-256,j-168);c.lineTo(256,j+168);c.stroke()
  }
  c.restore()
  const tex=new THREE.CanvasTexture(canvas)
  tex.colorSpace=THREE.SRGBColorSpace
  tex.wrapS=tex.wrapT=THREE.ClampToEdgeWrapping
  const mat=stageMaterial({map:tex,roughness:.85})
  return {print:tex,fit:fitShirt(parent,mat,kit)}
}

// Reserve a strip beside the untouched portrait for the temples, ears and
// the back of the head. A single sampled hair pixel would smear under yaw.
// This is one atlas, material and draw at any camera angle.
function scalpAtlas(image,kit,pixels,border){
  const {id,seed}=kit
  const bare=['joe-rogan','bobby-kelly','tom-segura','mike-finoia','aaron-berg','jamar-neighbors'].includes(id)
  const buzz=['jim-norton','brad-williams','mike-rainey','colum-tyrrell','dru-montana'].includes(id)
  const hat=['luis-j-gomez','naim-ali','mike-harrington','tim-dillon','bert-kreischer','shawn-gardini','chris-faga',
    'crack-amico','michael-ridley','jace-avery','dave-attell','krystyna-hutchinson','brendan-schaub'].includes(id)
  const long=kit.fitted||['rebecca-trent','josh-adam-meyers','felipe-esparza','tj-miller','zac-amico'].includes(id)
  const scarf=id==='nina-kharoufeh'
  const w=248,pad=6,left=(image.naturalWidth||image.width)+pad
  const atlas=document.createElement('canvas')
  atlas.width=left+w;atlas.height=image.naturalHeight||image.height
  const c=atlas.getContext('2d')
  c.drawImage(image,0,0)
  c.translate(left,0);c.scale(w/256,atlas.height/256)
  c.beginPath();c.rect(0,0,256,256);c.clip()
  const skin=new THREE.Color(kit.skin)
  const hair=new THREE.Color(0,0,0),swatch=new THREE.Color()
  let count=0
  for(let r=4;r<=12;r++){
    const [a,b]=border[r]
    for(let i=2;i<=8;i++){
      const at=(r*128+Math.floor(128*(a+(b-a)*i/10)))*4
      if(pixels[at+3]<208)continue
      hair.add(swatch.setRGB(pixels[at]/255,pixels[at+1]/255,pixels[at+2]/255,THREE.SRGBColorSpace))
      count++
    }
  }
  if(count)hair.multiplyScalar((hat?.78:.51)/count)
  if(scarf)hair.set(0xe4a1c7)
  if(bare&&id!=='jamar-neighbors')skin.lerp(hair,.63)
  let rng=seed
  const rand=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)
  const pigment=(color,k)=>swatch.copy(color).multiplyScalar(k).getStyle()
  const fill=(color,k=1)=>{c.fillStyle=pigment(color,k);c.fillRect(0,0,256,256)}
  fill(skin,.83)
  const shade=c.createLinearGradient(0,0,0,256)
  shade.addColorStop(0,'#fff28959');shade.addColorStop(.48,'#ffae761c');shade.addColorStop(.9,'#3407198a')
  c.fillStyle=shade;c.fillRect(0,0,256,256)
  c.save()
  c.beginPath();c.moveTo(0,0);c.lineTo(256,0)
  if(long){c.lineTo(256,256);c.lineTo(0,256)}
  else{
    c.lineTo(256,177);c.lineTo(224,169);c.quadraticCurveTo(192,199,144,192)
    c.quadraticCurveTo(91,191,75,138);c.lineTo(57,118);c.lineTo(46,126)
    c.lineTo(39,74);c.lineTo(0,49)
  }
  c.closePath();c.clip()
  if(!bare){
    if(buzz)c.globalAlpha=.58
    fill(hat?new THREE.Color(0x21181b):hair)
    c.globalAlpha=1
    for(let i=0;i<540;i++){
      const x=rand()*272-8,y=rand()*300-44,l=15+rand()*(long?99:35)
      const d=5+12*sin(x*.2+y*.021)
      c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+d,y+l*.4,x-d,y+l*.72,x,y+l)
      c.lineWidth=rand()*2.5+.3;c.strokeStyle=i%4?'#110a0e44':'#ffdfb52b';c.stroke()
    }
  }
  c.restore()
  if(hat){
    c.save()
    c.beginPath();c.moveTo(0,0);c.lineTo(256,0);c.lineTo(256,129);c.quadraticCurveTo(150,100,0,87);c.closePath();c.clip()
    fill(hair)
    for(const color of ['#030309aa','#fffde924']){
      c.strokeStyle=color;c.lineWidth=color==='#030309aa'?5:2
      for(let x=12;x<=300;x+=54){
        c.beginPath();c.moveTo(129,1);c.quadraticCurveTo(x,26,x,130);c.stroke()
      }
      c.beginPath();c.moveTo(0,83);c.quadraticCurveTo(150,96,256,124);c.stroke()
    }
    c.restore()
  }
  if(id==='jamar-neighbors'){
    c.fillStyle='#811c22'
    c.beginPath();c.moveTo(111,0);c.lineTo(166,0);c.quadraticCurveTo(161,91,130,147)
    c.quadraticCurveTo(110,80,111,0);c.fill()
  }
  if(!long){
    c.save();c.translate(67,142);c.rotate(.18)
    for(const [x,y,a,b,k] of [[0,0,14,26,.31],[1,-1,12,25,.98],[1,-3,9,18,.46],[-3,2,6,12,.98],[2,6,4,8,.54]]){
      c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fillStyle=pigment(skin,k);c.fill()
    }
    c.restore()
  }
  return {atlas,front:(left-pad)/atlas.width,back:left/atlas.width,span:w/atlas.width,long}
}

// Back panels of Luis's fitted cap. The short front edge sits inside the
// portrait, leaving its embroidery and brim untouched from the front.
function capBack(head,mat){
  return sculpt(head,mat,(shape,oval,cord)=>{
    const navy=0x18192a,stitch=0x46435c
    const panels=[[.055,.20,.14],[.069,.202,.143],[.124,.193,.14],
      [.176,.18,.123],[.221,.147,.106],[.257,.104,.075],[.281,.054,.045],[.287,.009,.01]]
    shape(navy,panels.map(([y,x,z])=>[y,x,z,navy,-.034,-.04]),32)
    for(const a of [0,-.94,.94]){
      cord(stitch,.003,panels.map(([y,x,z])=>[-.034+x*sin(a),y,-.04-z*cos(a)]),6)
    }
    oval(navy,-.034,.29,-.04,.02,.009,.02)
    const band=y=>Array.from({length:25},(_,i)=>{
      const a=-1.56+3.12*i/24
      return [-.034+.202*sin(a),y,-.04-.145*cos(a)]
    })
    cord(0x070711,.01,band(.056))
    cord(stitch,.003,band(.077))
    // Adjustable strap and brass slide.
    oval(0x080818,-.034,.087,-.182,.086,.049,.01,24,10)
    oval(stitch,-.034,.066,-.193,.087,.016,.007)
    for(let i=-3;i<=3;i++)oval(i===2?gold:navy,-.034+.018*i,.066,-.201,i===2?.009:.004,i===2?.014:.004,.004,7,4)
  })
}

function face(parent,kit,portrait) {
  const {id,jay,luis,seed}=kit
  const anchors=features[id]
  const [ex,ey,fx,fy,nx,ny,mx,my,glasses]=anchors||[47,47,71,47,61,61,61,73]
  let loaded
  const ready=new Promise(resolve=>{loaded=resolve})
  const map=portrait?new THREE.Texture(portrait):
    new THREE.TextureLoader().load(art('/fighters/'+id+'.webp'),build,undefined,()=>loaded(false))
  map.colorSpace=THREE.SRGBColorSpace
  const mat=new THREE.MeshStandardMaterial({map,emissiveMap:map,color:0xc7c7c7,emissive:0xa9a9a9,
    alphaTest:.4,roughness:.82})
  // Keep the painted features clear while the side light traces the skull.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float a=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      vec3 edge=mix(vec3(.04,.38,1.),vec3(1.,.36,.057),smoothstep(-.2,.25,normal.x));
      outgoingLight+=edge*(1.-smoothstep(.21,.48,a))*.32;
      #include <opaque_fragment>
    `)
  }
  const geo=new THREE.BufferGeometry()
  const head=new THREE.Mesh(geo,mat)
  const portraitSize=kit.fitted?1.15:1.105
  head.scale.set(portraitSize,portraitSize/Math.sqrt(kit.height),portraitSize)
  head.visible=false
  parent.add(head)
  function build({image}){
    const height=.569,width=jay?.45:luis?.473:height*(image.naturalWidth||image.width)/(image.naturalHeight||image.height)
    // Follow each portrait's silhouette from the jaw to the crown. Keep the
    // projected UVs fixed on the front and wrap the temples around the skull.
    const rings=60,front=52,back=22,stride=front+back+2
    const canvas=document.createElement('canvas')
    canvas.width=128;canvas.height=rings+1
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0,128,rings+1)
    const pixels=ctx.getImageData(0,0,128,rings+1).data
    const border=Array.from({length:rings+1},(_,r)=>{
      let l=0,h=127
      while(l<127&&pixels[(128*r+l)*4+3]<80)l++
      while(h>l&&pixels[(128*r+h)*4+3]<80)h--
      return h>l?[l/128,(h+1)/128]:[.5,.5]
    })
    // Each illustration has its own three-quarter angle. Rotate the
    // sculpt around the nasal bridge rather than the crop rectangle.
    head.userData.yaw=Math.min(.366,Math.atan2(width*((ex+fx)/200-.5),.282))
    if(kit.natural){
      // Maintain the temple span when rotating the three-quarter art to
      // the barrel. The original images have very different hair margins.
      head.scale.x*=luis?1.063:Math.max(.93,Math.min(1.24,.461/width))
      head.scale.z*=1.055
    }
    const wrap=scalpAtlas(image,kit,pixels,border)
    map.image=wrap.atlas
    map.needsUpdate=true
    const positions=[],uv=[],indices=[],tense=[],drop=[],grin=[],lid=[]
    // A three-quarter portrait peaks at the nose, not the middle of the cutout:
    // lean the skull toward it so the near temple and ear fall away in profile.
    const lean=anchors?Math.max(-.05,Math.min(.05,.42*width*(nx/100-.5))):0
    for(let r=0;r<=rings;r++){
      const v=r/rings,y=height*(.5-v),b=100*v
      const inset=Math.min(.005,(border[r][1]-border[r][0])*.23)
      const left=border[r][0]+inset,right=border[r][1]-inset
      const round=Math.sqrt(4*v*(1-v))
      for(let i=0;i<stride;i++){
        const rear=i>front
        const arc=(i-front-1)/back,theta=PI*arc
        const t=rear?.5+.5*cos(theta):i/front
        const u=left+(right-left)*t,a=u*100
        let x=width*(u-.5)
        let z=.211-1.82*(x-lean)*(x-lean)+1.82*lean*lean-1.49*y*y
        if(rear){
          // From the painted temples, curve around the occiput and taper
          // towards the nape. Give the unseen ear its own relief in profile.
          const q=sin(theta)
          const occiput=.082-(wrap.long?.223:.205)*round+.088*ease(v,.55,.97)
          const ear=wrap.long?0:Math.exp(-(((arc-.26)/.064)**2+((v-.55)/.104)**2))
          const half=Math.min(.235,width*.431)*round*(1-.31*ease(v,.61,.95))
          const surface=Math.min(half*cos(theta)-.013*round,width*(right-.5)-.055*round)
          x+=(surface-x)*Math.min(1,q*2.9)+.014*ear-.027*round*ease(1-arc,.37,.83)*q
          z+=(occiput-z)*q
          uv.push(wrap.back+(.01+.98*arc)*wrap.span,1-v)
        }else uv.push(u*wrap.front,1-v)
        const bell=(cx,cy,w,h)=>Math.exp(-(((a-cx)/w)**2+((b-cy)/h)**2))
        const f=rear?0:Math.min(1,16*t*(1-t))
        const orbit=bell(ex,ey,9,5)+bell(fx,fy,7,5)
        const brow=bell(ex,ey-6,14,5)+bell(fx,fy-6,10,5)
        const cheek=bell(ex-3,ey+10,15,9)+bell(fx,fy+10,10,9)
        const lip=bell(mx,my,11,4),corner=bell(mx-11,my,6,7)+bell(mx+10,my,5,7)
        const jaw=bell(mx-3,my+10,23,12)
        if(anchors&&!rear){
          const bridge=bell((nx*2+ex+fx)/4,(ey+fy+2*ny)/4,5,12)
          const nose=bell(nx,ny,6,5)+.3*bell(nx-5,ny+1,8,3)
          const temple=bell(ex-15,ey-1,7,15),inner=bell((ex+nx)/2,ey+1,3.5,4)
          const crease=bell(mx,my+5,9,2.2),chin=bell(mx,my+10,8,4.5)
          const wing=bell(nx-7,ny+1,3,3)
          z+=f*(.014*brow-(glasses?-.008:.009)*orbit+.019*cheek+.027*bridge+
            .031*nose+.012*lip-.006*corner+.025*jaw-
            .013*temple-(glasses?0:.005)*inner-.005*crease+.009*chin-.004*wing)
        }
        if(kit.natural){
          const lower=ease(v,.57,.99)
          // Bring the jaw under the ears instead of extruding a flat chin.
          x+=.006-.018*lower-.042*ease(v,.21,.48)*Math.max(0,(ex+fx-120)/26)
          z+=rear?-.045*round*sin(theta):-.033*lower
        }
        // Zac's raised side tufts frame a bare crown. Keep the rear cap
        // below the hairline so it cannot form a floating strip on a pin.
        const crown=rear&&kit.headline?.09*(1-ease(v,0,.29)):0
        positions.push(x,y-crown,z)
        // Relative shape keys, with a fixed eye line for rigid frames.
        const squint=glasses?0:f
        tense.push(.002*squint*brow,-.009*squint*brow+.0038*squint*orbit+.002*f*cheek,
          .004*f*cheek+.007*squint*brow)
        const hinge=ease(b,my-3,my+6)*bell(mx,my+12,32,27)*f
        drop.push(-.003*hinge,-.016*hinge+.003*squint*brow,-.008*hinge+.004*f*lip)
        grin.push(.003*Math.sign(a-mx)*corner*f,.009*f*corner+.004*f*cheek+.003*squint*brow,
          .005*f*cheek)
        // Upper lids slide over the painted eye: skin above the lash line
        // travels to the lower lid while brow and cheek stay put.
        const shut=(cx,cy,w)=>{
          const d=b-cy
          return Math.exp(-(((a-cx)/w)**2))*(d<-1.7?clamp((d+6.5)/4.8):clamp((1.5-d)/3.2))
        }
        const lash=squint*(shut(ex,ey,5.5)+shut(fx,fy,4.5))
        lid.push(0,-.0182*lash,-.002*lash)
        if(r&&i<stride-1&&i!==front){
          const j=r*stride+i,k=j+1
          indices.push(j-stride,j,k-stride,k-stride,j,k)
        }
      }
    }
    geo.setIndex(indices)
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geo.computeVertexNormals()
    if(anchors){
      geo.morphTargetsRelative=true
      geo.morphAttributes.position=[tense,drop,grin,lid].map(d=>new THREE.Float32BufferAttribute(d,3))
    }
    head.updateMorphTargets()
    head.visible=true
    loaded(true)
  }
  function express({action,progress=0},time){
    const weights=head.morphTargetInfluences
    if(!weights)return
    const u=clamp(progress)
    const hit=action==='hit'?1-ease(u,.17,.94):action==='ko'?1:0
    const strike=action==='special'||action==='kick'||action==='punch'?
      ease(u,0,.23)*(1-ease(u,.43,.94)):0
    const smile=action==='win'?ease(u,0,.4):action==='intro'?sin(PI*u):0
    weights[0]=hit+.76*strike+(action==='block'?.52:0)
    weights[1]=.53*hit+strike*(action==='special'?1:.5)+smile*(.4+.19*sin(time*11+seed))
    weights[2]=smile
    // Eyes: a wince when struck, narrowed under effort, creased by a grin,
    // shut when out cold, and an occasional blink the rest of the time.
    const beat=(time*.31+seed*.137)%1
    const blink=beat>.955&&action!=='win'?sin(PI*(beat-.955)/.045):0
    weights[3]=action==='ko'?1:Math.max(blink,.66*hit,.3*strike,.24*smile,action==='block'?.22:0)
  }
  if(portrait)build({image:portrait})
  return {head,ready,express}
}

// Skin between the collar and the base of the skull. The lower rings are
// sewn to the shirt, the upper rings move with the nape. A visible throat
// beneath the chin keeps the jaw clear of the crew neck when looking up.
function cervical(parent,mat,kit){
  const width=kit.jay?.18:.164*kit.width,shade=new THREE.Color(kit.skin)
  const rows=[
    // Offset above collar, width, depth, weight on skull, ambient occlusion.
    [-.042,1.035,.83,0,.57],[-.013,.976,.79,0,.89],
    [.004,.914,.748,0,.94],[.026,.822,.709,.1,.89],
    [.057,.752,.673,.25,.78],[.087,.745,.68,.4,.64],
    [.116,.753,.69,.55,.53],[.15,.754,.68,.74,.41],
    [.185,.714,.63,.9,.32],[.222,.648,.57,1,.24],[.267,.413,.43,1,.19]
  ]
  const n=28,sculpted=relief('neck',1,.22,.87,1.12)
  const mesh=sculpt(parent,mat,(_shape,_oval,_cord,rings)=>{
    rings(n,rows.length,shade,(j,a)=>{
      const [dy,rx,rz,t,occlusion]=rows[j]
      const y=.93+dy*(kit.natural?.65:1),side=sin(a),front=cos(a)
      // Paired tendons run from behind the ears towards the breastbone.
      const tendon=Math.exp(-((front-.86+t*.93)**2)/.037)*sin(PI*t)
      const throat=Math.max(0,front)**12*Math.exp(-((t-.35)**2)/.036)
      const radius=width*(kit.natural?.94-.11*t:1)*sculpted(y,a)*(1+.093*tendon+.069*throat)
      return [rx*radius*side,y,rz*radius*front,shade,
        occlusion*(1+.42*tendon+.15*throat-.26*front)*(kit.natural?.64:1)]
    })
  })
  const geom=mesh.geometry,p=geom.attributes.position,rest=p.array.slice()
  p.setUsage(THREE.DynamicDrawUsage)
  const pt=V(),relative=new THREE.Quaternion(),offset=V(),center=V()
  return (torso,head)=>{
    relative.copy(torso.quaternion).invert()
    offset.copy(head.position).sub(torso.position).applyQuaternion(relative)
    relative.multiply(head.quaternion)
    // Match the axis under the skull without twisting the throat shut
    // when the shooter turns to either shoulder.
    if(kit.natural)center.set(-.008*Math.sign(head.scale.x),-.101,.018)
    else center.set(-.032*Math.sign(head.scale.x),-.133,.016)
    center.applyQuaternion(relative).add(offset)
    relative.setFromUnitVectors(up,pt.copy(up).applyQuaternion(relative))
    for(let j=3;j<rows.length;j++){
      const t=rows[j][3]
      for(let i=j*n;i<(j+1)*n;i++){
        const k=i*3,x=rest[k],y=rest[k+1],z=rest[k+2]
        pt.set(x,y-kit.neck,z).applyQuaternion(relative).add(center)
        p.setXYZ(i,x+(pt.x-x)*t,y+(pt.y-y)*t,z+(pt.z-z)*t)
      }
    }
    p.needsUpdate=true
    geom.computeVertexNormals()
  }
}

function buildTorso(parent,mat,kit){
  const {jay,luis,top,shirt,accent,detail,width}=kit
  const print=jersey(parent,kit)
  sculpt(parent,mat,(shape,oval,cord)=>{
    const w=jay?.18:.164*width
    // The field harness supplies its own neckline. Avoid stacking two collars.
    if(!kit.field)shape(jay?ink:luis?gold:shirt,[[.89,w*1.58,w*1.22],[.926,w*1.18,w*.95],[.935,w*.95,w*.86]])
    if(luis){
      for(const s of [-1,1]){
        const binding=[[s*.218,.895,-.106],[s*.268,.892,.054],[s*.267,.857,.123],[s*.288,.78,.16],[s*.292,.682,.17],[s*.301,.593,.144]]
        cord(ink,.027,binding,9)
        cord(gold,.014,binding.map(([x,y,z])=>[x,y+.01,z+.017]),8)
      }
    }
    if(!kit.field&&detail!=='varsity'&&top!=='hood'&&detail!=='hood'){
      // Ribbed neckband seated on the collar cone, dipping at the throat, with
      // a stitched inner edge where the cloth meets the neck.
      const coat=top==='jacket'||top==='leather'||top==='vest'
      const rib=new THREE.Color(jay?0x3b3a4d:luis?amber:shirt).multiplyScalar(jay||luis?1:.7)
      const band=(drop,lift,out)=>Array.from({length:25},(_,i)=>{
        const a=tau*i/24,y=.937+lift-drop*(.5+.5*cos(a)),t=clamp((.935-y)/.045)
        return [(.95+.63*t+out)*w*sin(a)+.006,y,(.86+.36*t+out)*w*cos(a)+.005]
      })
      cord(rib,coat?.019:.013,band(coat?.04:.03,0,.03),7)
      cord(luis?ink:new THREE.Color(rib).multiplyScalar(.6),.006,band(.026,.012,-.035),5)
    }
    if(!jay){
      // Sloped shoulder yoke between the neck, sleeve cap and chest.
      for(const side of [-1,1]){
        const cloth=luis?ink:shirt
        oval(cloth,side*(luis?.169:.204)*width,.80,luis?.014:-.012,(luis?.133:.171)*width,.106,(luis?.124:.158)*width,18,9)
        if(luis)cord(gold,.014,[[side*.231,.872,-.097],[side*.25,.89,.013],[side*.265,.859,.094],[side*.273,.801,.142]])
      }
    }
    if(detail==='varsity'){
      const emerald=0x075239
      for(const sign of [-1,1]){
        const lapel=[[.109*sign,.88,.156],[.124*sign,.791,.24],[.118*sign,.69,.294],[.068*sign,.586,.3],[.012*sign,.436,.254]]
        cord(emerald,.021,lapel,9)
        cord(white,.007,lapel.map(([x,y,z])=>[x,y,z+.019]),6)
      }
      shape(emerald,[[.862,.219,.168],[.923,.191,.149],[.946,.172,.142,white],[.963,.159,.132,emerald]])
    }
    if(top==='hood'||detail==='hood'){
      oval(shirt,0,.861,-.127,.323,.156,.206)
      for(const side of [-1,1]){
        cord(shirt,.069,[[side*.221,.853,-.057],[side*.201,.923,.065],[side*.125,.861,.188],[side*.039,.795,.24]])
        cord(white,.009,[[side*.08,.825,.214],[side*.082,.701,.307],[side*.089,.565,.309]])
        oval(accent,side*.089,.548,.309,.013,.03,.012)
      }
    }
    if(jay||detail==='chain'||detail==='lanyard'){
      const end=detail==='lanyard'?.508:jay?.713:.672
      const z=jay?.337:.31*width
      const collar=Array.from({length:21},(_,i)=>{
        const x=i/10-1
        return [.235*x*width,end+(.913-end)*Math.abs(x),z-(z-.104)*x*x]
      })
      cord(detail==='lanyard'?accent:steel,detail==='lanyard'?.016:.008,collar)
      if(detail==='lanyard'){
        shape(white,[[.323,.068,.014,white,0,z],[.5,.068,.014,white,0,z]])
        shape(accent,[[.451,.07,.016,accent,0,z],[.502,.07,.016,accent,0,z]])
      }else{
        for(let k=1;k<20;k+=2)oval(white,...collar[k],.012,.012,.011,6,4)
        oval(steel,0,end-.02,z+.021,.028,.045,.012)
      }
    }
  })
  if(detail==='varsity'){
    // Keep the roots under the painted hair, let the free ends catch up
    // with the body when she turns, takes a hit or rolls into a punch.
    const locks=sculpt(parent,mat,(shape,oval,cord)=>{
      // Long hair falls behind the collar and comes forward over the jacket.
      for(const s of [-1,1]){
        const shade=s<0?0x331917:0x281419
        shape(shade,[[.56,.003,.002,shade,.17*s,-.017],
          [.674,.061,.074,shade,.187*s,-.022],[.87,.091,.083,shade,.158*s,.01],
          [1.057,.094,.079,shade,.126*s+.045,.05],[1.208,.072,.063,shade,.11*s+.073,.065],
          [1.266,.026,.031,shade,.106*s+.08,.075]])
        for(let j=0;j<4;j++){
          const a=j*.012
          cord(j===2?0x522e21:0x351d1a,.011,[
            [.068+s*(.127+a),1.18,.076],[.05+s*(.18+a),1.051,.058],
            [s*(.209+a),.928,.038],[s*(.215+a),.82-.015*j,.056]])
        }
      }
      // A shorter inner layer covers the nape between the two outer locks.
      for(let i=-2;i<=2;i++){
        const sections=[],c=i%2?0x341918:0x43241e
        for(let j=0;j<=9;j++){
          const u=j/9,r=.059*sin(PI*u)**.7+.003
          sections.unshift([1.205-u*(.54+.059*cos(i*4)),r,r*.53,c,
            .029*(1-u)+.049*i+.013*sin(i+u*6),-.155-.127*ease(u,.01,.57)])
        }
        shape(c,sections,8)
      }
      // The layers sweep around the collar, over the raised chest and
      // taper into separate ends instead of vanishing inside the jacket.
      for(const s of [-1,1])for(let i=0;i<5;i++){
        const layers=[],glint=[]
        for(let j=0;j<=18;j++){
          const u=j/18
          const y=1.213-u*((s<0?.91:.83)-.065*i+.071*sin(i*3.7))
          const front=ease(u,0,.52)
          const sweep=ease(u,0,.31)
          const x=.059*(1-front)+s*(.12+sweep*(.032+i*.025+.038*sin(u*10+i*.49)))
          const z=.109+front*(.238-.02*i)-.049*ease(u,.69,1)
          const r=(.066-.007*i)*(.06+.94*sweep)*(1-.94*ease(u,.55,1))
          layers.unshift([y,r,r*.61,i%2?0x321b19:0x46221a,x,z])
          if(j>1&&j<17)glint.push([x+s*r*.26,y,z+r*.55])
        }
        shape(0x361b16,layers,10)
        cord(i%2===0?0xab5735:0x7d3922,.0045,glint)
      }
    })
    const position=locks.geometry.attributes.position,rest=position.array.slice()
    position.setUsage(THREE.DynamicDrawUsage)
    const drag=new Float32Array(position.count)
    for(let i=0;i<drag.length;i++)drag[i]=ease(1.05-position.getY(i),0,.79)
    const offset=V(),relative=new THREE.Quaternion(),strand=V()
    let behind=false
    print.sway=(time,side,tilt,head,armed)=>{
      relative.copy(parent.quaternion).invert()
      offset.copy(head.position).sub(parent.position).applyQuaternion(relative)
      relative.multiply(head.quaternion)
      if(armed)relative.setFromUnitVectors(up,strand.copy(up).applyQuaternion(relative))
      for(let i=0;i<drag.length;i++){
        // The nape layer is already on the back side of the collar.
        const moveBack=armed&&rest[i*3+2]>-.118
        const x=moveBack?-.98*rest[i*3]:rest[i*3],u=drag[i],wave=sin(time*5.8+x*10+u*1.3)
        // Once both hands hold a rifle, the hair falls behind the shoulders.
        const y=rest[i*3+1],z=moveBack?-.066-.83*rest[i*3+2]:rest[i*3+2],root=ease(y,.68,1.14)
        strand.set(x+(armed?.042:-.047),y-1.252,z+(armed?.049:-.037)).applyQuaternion(relative).add(offset)
        position.setXYZ(i,x+u*(side+.021*wave)+root*(strand.x-x),
          y+u*(.016*wave+.08*Math.abs(side))+root*(strand.y-y),
          z+u*(.012*wave+tilt)+root*(strand.z-z))
      }
      position.needsUpdate=true
      if(behind!==!!armed){
        behind=!!armed
        locks.geometry.computeVertexNormals()
      }
    }
  }
  return print
}

function buildHips(parent,mat,kit){
  const {jay,luis,pants,hips}=kit
  return sculpt(parent,mat,(shape,oval,cord)=>{
    if(jay){
      shape(denim,[[-.056,.346,.205],[.038,.338,.215],[.078,.301,.188]])
      shape(ink,[[-.095,.362,.274],[.007,.354,.264]])
      oval(steel,0,-.047,.269,.081,.052,.018)
      // The live wallet chain runs between the two fasteners below.
      if(kit.natural){
        // Rivet the clip to the belt when the wallet is stowed.
        oval(ink,-.274,-.044,.164,.054,.048,.033)
        oval(steel,-.284,-.043,.191,.022,.022,.012)
      }else{
        oval(ink,-.365,-.023,.193,.067,.065,.032)
        oval(steel,-.397,-.018,.215,.029,.031,.019)
      }
    }else if(!luis){
      shape(pants,[[-.006,.311*hips,.196*hips],[.053,.312*hips,.218*hips],[.098,.27*hips,.18*hips]])
    }else{
      shape(ink,[[.007,.315,.222],[.036,.317,.23,gold],[.051,.319,.238,ink],[.127,.318,.243],[.14,.313,.24,gold],[.159,.308,.234,ink],[.17,.279,.196,ink]])
    }
  })
}

// Denim and sleeves drape over the muscle; bare skin shows all of it.
const legRelief=kit=>kit.luis?.9:.5
const armRelief=kit=>kit.jay?.45:kit.long?.37:kit.tank?.59:.72
// The leg openings and waistband are one moving garment. Two halves
// share the same inseam from fly to seat. Their outer loops meet the
// rigged thighs exactly, even when the legs scissor across one another.
function trouserYoke(rig,mat,kit,pelvis,limbs){
  const {jay,luis,hips,pants}=kit
  const wide=jay?.33:luis?.297:.294*hips,depth=jay?.25:luis?.211:.211*hips
  const n=16,rows=6,geo=new THREE.BufferGeometry(),indices=[],colors=[]
  const position=new THREE.BufferAttribute(new Float32Array(n*rows*6),3)
  position.setUsage(THREE.DynamicDrawUsage)
  const cloth=new THREE.Color(luis?black:pants)
  const shadeByRow=[.69,.82,.87,.93,.98,1]
  const strips=limbs.map(({side},index)=>{
    const base=index*n*rows
    const form=relief('thigh',side,legRelief(kit))
    return Array.from({length:n},(_,i)=>{
      const a=i*tau/n,across=sin(a)*side,z=cos(a),inside=across<-.001
      const seat=V(-wide*sin(a),jay?-.045:.037,depth*z)
      if(inside)seat.set(0,-.204+.216*(1+across),depth*z)
      else seat.y-=.025*across
      const end=.25, r=(luis?.168:.181)*form(end,a)
      const lower=V(r*sin(a),end,r*z)
      for(let j=0;j<rows;j++){
        const k=base+j*n+i,l=base+j*n+(i+1)%n
        if(j<rows-1)indices.push(k,l,k+n,l,l+n,k+n)
        const shade=shadeByRow[j]*(inside?.55+.4*j/(rows-1):1)
        colors.push(cloth.r*shade,cloth.g*shade,cloth.b*shade)
      }
      return {seat,lower,inside,base:base+i}
    })
  })
  geo.setAttribute('position',position)
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  const mesh=new THREE.Mesh(geo,mat)
  mesh.frustumCulled=false
  mesh.castShadow=true
  rig.add(mesh)
  const point=V(),from=V(),to=V(),radial=V()
  return ()=>{
    pelvis.updateMatrix()
    for(let k=0;k<2;k++){
      const {thigh}=limbs[k]
      thigh.updateMatrix()
      for(const {seat,lower,inside,base} of strips[k]){
        from.copy(seat).applyMatrix4(pelvis.matrix)
        to.copy(lower).applyMatrix4(thigh.matrix)
        radial.copy(seat).setY(0).applyQuaternion(pelvis.quaternion)
        for(let j=0;j<rows;j++){
          const u=j/(rows-1)
          point.lerpVectors(from,to,u)
          if(!inside)point.addScaledVector(radial,.026*sin(PI*u))
          position.setXYZ(base+j*n,point.x,point.y,point.z)
        }
      }
    }
    position.needsUpdate=true
    geo.computeVertexNormals()
  }
}
function buildLeg(parent,mat,kit,side){
  const {jay,luis,skin,pants,hips,accent,top}=kit
  const seam=new THREE.Color(pants).multiplyScalar(.45)
  const thread=new THREE.Color(pants).multiplyScalar(1.22)
  // Outer seams ride the sculpted surface instead of a straight cylinder.
  const quad=relief('thigh',side,legRelief(kit)),calf=relief('shin',side,legRelief(kit))
  if(!luis){
    drape(quad,side,[[.415,.13,.054,.31],[.564,.096,-.051,.53],[.7,.09,.048,.49]])
    drape(calf,side,[[.36,.105,-.048,.35],[.692,.093,.047,.5],[.831,.108,-.053,.58],[.933,.06,.026,.38]])
  }else drape(quad,side,[[.418,.15,.062,.39],[.585,.09,-.033,.34]])
  const outer=(form,points)=>points.map(([x,y,z])=>[x,y,z*form(y,side>0?0:PI)])
  const thigh=sculpt(parent,mat,(shape,oval,cord)=>{
    if(kit.field&&!luis){
      // The holster band wraps the thigh and moves with the leg.
      const band=0x1b1b29
      shape(band,[[.375,.178],[.392,.186],[.459,.186],[.47,.175]],16,quad)
      if(side===1){
        shape(band,[[.275,.046,.036,band,0,.16],[.301,.095,.06,band,0,.169],
          [.511,.097,.064,band,0,.167],[.553,.083,.06,steel,0,.163],
          [.572,.081,.062,band,0,.163],[.598,.026,.046,band,0,.16]],10)
        cord(0x545665,.012,[[-.084,.409,.193],[0,.415,.239],[.084,.409,.193]])
      }
    }
    if(!luis){
      shape(pants,[[.25,.181],[.363,.181],[.405,.168],[.426,.18],[.514,.168],[.55,.149],[.571,.162],[.64,.152],[.691,.141],[.71,.15],[.755,.142],[.78,.139],[.811,.132]],16,quad)
      cord(top==="track"?accent:seam,.009,outer(quad,[[0,.25,side*.18],[0,.64,side*.164],[.012,.773,side*.145]]))
    }else{
      shape(skin,[[.472,.137],[.625,.139],[.761,.121],[.808,.115]],16,quad)
      shape(black,[[.25,.168],[.353,.168],[.40,.157],[.435,.169],[.512,.165],[.572,.166],[.603,.172],[.642,.175,.175,gold],[.69,.175,.175,gold],[.69,.133,.133,ink]],16,quad)
      for(let i=0;i<2;i++)cord(i?white:gold,i?.008:.019,outer(quad,[[i*.044,.24,side*.166],[i*.044,.35,side*.163],[i*.044,.416,side*.157],[i*.044,.51,side*.165],[i*.044,.663,side*.174]]))
    }
  })
  const shin=sculpt(parent,mat,(shape,oval,cord)=>{
    if(!luis){
      shape(pants,[[.186,.127],[.22,.14],[.242,.144],[.33,.142],[.356,.133],[.391,.142],[.52,.124],[.672,.104],[.707,.119],[.78,.114],[.817,.101],[.844,.127],[.922,.108],[.945,.115],[.985,.117,.109,seam],[1.002,.117,.108],[1.012,.109,.105,seam]],16,calf)
      cord(top==="track"?accent:thread,.005,outer(calf,[[0,.206,side*.136],[0,.357,side*.13],[0,.88,side*.119]]))
    }else{
      shape(skin,[[.19,.096],[.23,.105],[.39,.114],[.56,.102],[.75,.066],[1,.064]],16,calf)
      shape(black,[[.525,.11],[.558,.115,.115,gold],[.597,.108,.108,gold],[.63,.104,.104,ink],[.663,.105,.105,gold],[.688,.096,.096,gold],[.75,.092],[1,.084]],16,calf)
    }
  })
  const shoe=sculpt(parent,mat,(shape,oval,cord)=>{
    const trim=luis?gold:kit.headline?accent:white
    const shoeColor=jay||luis?black:kit.top==='track'?white:kit.seed%2?black:kit.shirt
    shape(shoeColor,[[-.154,.211,.099,ink,.084],[-.144,.237,.107,ink,.085],[-.126,.243,.11,trim,.085],[-.095,.243,.11,trim,.085],[-.083,.236,.109,shoeColor,.085],[-.027,.218,.103,shoeColor,.079],[.015,.142,.10,shoeColor,.025],[.075,.112,.097,shoeColor,-.02],[.126,.115,.092,shoeColor,-.02],[.133,.098,.084,trim,-.02]])
    for(let j=0;j<5;j++)cord(jay?steel:accent,.007,[[.081+.023*j,.071-.021*j,-.066],[.104+.023*j,.085-.021*j,0],[.112+.023*j,.062-.021*j,.072]])
    cord(trim,.012,[[-.135,.061,.059],[-.064,-.053,.101],[.145,-.039,.111]])
    cord(jay?steel:luis?amber:accent,.008,[[-.135,.104,.03],[-.062,.008,.104],[.043,.015,.101]])
    oval(trim,-.038,.057,.094,.028,.028,.006)
    oval(ink,-.038,.057,.10,.018,.018,.004)
    if(jay)oval(white,.252,-.078,0,.068,.044,.074)
  })
  if(!jay&&!luis){
    thigh.scale.set(hips*.909,1,hips*.909)
    shin.scale.set(hips*.909,1,hips*.909)
    shoe.scale.setScalar(kit.fitted?.86:1)
  }
  if(kit.wrestling){
    if(luis){
      thigh.scale.x=thigh.scale.z=1.112
      shin.scale.x=shin.scale.z=1.104
    }
    // A padded tongue closes the top of each boot as the ankle flexes.
    sculpt(shoe,mat,(shape,oval,cord)=>{
      oval(luis?ink:pants,-.023,.083,0,.098,.07,.088)
      if(kit.headline){
        shape(black,[[-.154,.243,.115,ink,.119],[-.121,.252,.122,accent,.119],[-.096,.251,.12,accent,.119],[-.072,.24,.119,black,.116],[-.016,.23,.118,black,.097],[.043,.174,.115,black,.02],[.107,.142,.117],[.159,.131,.106]])
        for(let j=0;j<4;j++)cord(white,.008,[[.114+.023*j,.096-.034*j,-.076],[.161+.036*j,.073-.026*j,0],[.142+.024*j,.075-.029*j,.08]])
      }
    })
    if(kit.headline){
      sculpt(shin,mat,(shape,oval,cord)=>{
        shape(ink,[[.194,.139],[.22,.16],[.34,.153],[.36,.158,.158,accent],[.38,.146],
          [.45,.139],[.68,.12],[.77,.121],[.93,.122],[1,.111]],22)
        for(let j=0;j<5;j++)cord(white,.008,[[.09,.53+j*.082,.078],[.128,.495+j*.082,0],[.09,.46+j*.082,-.078]])
      })
      sculpt(thigh,mat,(shape,oval,cord)=>{
        cord(accent,.014,[[.01,.30,side*.179],[.05,.53,side*.168],[-.026,.49,side*.166],[.003,.71,side*.151]])
        shape(ink,[[.714,.155],[.742,.166],[.769,.167,.167,accent],[.796,.161],[.837,.148]])
      })
    }
  }
  const wheels=[]
  if(luis){
    // The trucks sit under the sole. Each axle spins in the local boot frame
    // so the whole assembly stays together through crossovers and kicks.
    sculpt(shoe,mat,(shape,oval,cord)=>{
      shape(steel,[[-.183,.209,.081,steel,.077],[-.145,.225,.089,steel,.077]])
      cord(steel,.022,[[.229,-.153,0],[.322,-.224,0]],10)
      oval(gold,.325,-.224,0,.043,.035,.067,12,8)
    })
    for(const x of [-.079,.222]){
      const axle=sculpt(shoe,mat,(shape,oval,cord,rings)=>{
        for(const s of [-1,1]){
          const edge=[[-.043,.004,ink],[-.042,.065,amber],[-.034,.083,gold],
            [.024,.083,gold],[.039,.076,amber],[.041,.063,gold],[.042,.051,black],
            [.042,.033,ink],[.047,.025,steel],[.048,.001,steel]]
          rings(24,edge.length,ink,(j,a)=>{
            const [z,r,c]=edge[j]
            return [s*cos(a)*r,sin(a)*r,s*(.093+z),c]
          })
          for(let j=0;j<3;j++){
            const a=j*tau/3
            oval(white,.041*cos(a),.041*sin(a),s*.137,.008,.008,.004,6,4)
          }
        }
        cord(steel,.025,[[0,0,-.104],[0,0,.104]],10)
      })
      axle.position.set(x,-.211,0)
      wheels.push(axle)
    }
  }
  return {thigh,shin,shoe,wheels}
}

// A cupped hand for collar ties. Local Y runs wrist to fingertips. The
// mirrored fingers close inward around the shoulder, thumb on the top edge.
function holdHand(parent,mat,kit,side){
  const {skin,jay}=kit,base=jay?ink:skin
  const hand=sculpt(parent,mat,(shape,oval,cord)=>{
    shape(base,[[-.082,.061,.054],[-.028,.077,.058],[.028,.097,.053],
      [.091,.094,.048],[.123,.081,.043],[.142,.057,.021]],18)
    for(let j=0;j<4;j++){
      const x=.066-.044*j,r=.025-j*.001,reach=[.217,.229,.218,.197][j]
      const u=x*1.23
      const path=[[x,.096,0],[x*1.08,.145,side*.011],[u,reach-.027,side*.027],[u,reach,side*.062],[u*.97,reach-.006,side*.089]]
      cord(skin,r,path,9)
      oval(skin,...path.at(-1),r,r,r,8,5)
      oval(base,x,.117,-side*.019,r*1.08,r*1.24,r)
    }
    const end=[.099,.119,side*.103]
    cord(skin,.034,[[.052,-.003,0],[.096,.048,side*.048],[.107,.084,side*.068],end],10)
    oval(skin,...end,.032,.032,.03)
  })
  hand.visible=false
  hand.userData.noOutline=true
  return hand
}

function buildArm(parent,mat,kit,side){
  const {jay,skin,tank,sleeve,long,size,accent,detail,top}=kit
  const nail=new THREE.Color(skin).lerp(new THREE.Color(0xffdfce),.23)
  const brawn=relief('upper',side,armRelief(kit)*.82),grip=relief('lower',side,armRelief(kit),0,1,1)
  if(long){
    drape(brawn,side,[[.461,.171,.073,.28],[.598,.071,-.034,.57],[.704,.077,.046,.52]])
    drape(grip,side,[[.29,.105,-.048,.36],[.405,.1,.05,.40],[.632,.14,-.06,.51],[.766,.083,.035,.35]])
  }else if(!tank)drape(brawn,side,[[.234,.16,.064,.33],[.431,.094,-.034,.31]])
  // Paint along the deltoid, biceps and wrist tendons in limb space.
  // The same contour travels with a thrown punch and a bent guard.
  if(!long){
    const brush=(v,length)=>Math.max(0,1-Math.abs(v)/length)
    brawn.fabric=(y,a)=>{
      const x=side*sin(a),z=cos(a)
      const edge=brush(y-.35+.19*x,.14)*Math.abs(z)
      const split=brush(x-.19+.56*(y-.46),.29)*brush(y-.51,.33)
      const cap=brush(y-.095+.11*x,.22)*brush(x+.19,.58)
      return [0,1+.39*cap-.44*edge-.42*split+.24*brush(x+.53,.36)*brush(y-.48,.29)]
    }
    grip.fabric=(y,a)=>{
      const t=side*sin(a)+.42*(y-.49)
      const fade=brush(y-.51,.34)
      return [0,1+(.19*brush(t-.35,.31)-.29*brush(t+.08,.18))*fade]
    }
  }
  // Turned hems: a stitch line, a rolled lip and a shadowed opening.
  const hem=new THREE.Color(sleeve).multiplyScalar(.66)
  const upper=sculpt(parent,mat,(shape,oval,cord)=>{
    const biceps=[[.416,.149],[.48,.151],[.54,.149],[.60,.141],[.68,.13],[.742,.12],[.803,.110]]
    if(!jay&&!tank){
      if(!long)shape(skin,biceps,16,brawn)
      shape(sleeve,[[-.30,.019],[-.25,.098],[-.16,.14],[.02,.169],[.25,.166],[.42,.155],[.474,.156],
        ...(long?[[.58,.147],[.62,.157],[.66,.142],[.69,.151],[.721,.133],[.762,.137],[.8,.121]]:[[.498,.157],[.511,.166,.166,hem],[.528,.167],[.54,.164],[.543,.137,.137,ink]])],16,brawn)
      if(detail==='sport'||top==='track'||detail==='stripe'){
        for(let i=0;i<2;i++)shape(i?accent:white,[[.311+i*.079,.164],[.351+i*.079,.164]],16,brawn)
      }
    }else shape(skin,jay?biceps:[[-.29,.018],[-.253,.077],[-.185,.122],[-.071,.149],[.03,.16],[.11,.163],[.18,.161],[.26,.157],[.34,.151],...biceps],24,brawn)
    if(jay){
      shape(black,[[-.30,.014],[-.24,.093],[-.16,.141],[.02,.164],[.26,.169],[.41,.158],[.49,.163],[.508,.171,.171,0x3b3a4d],[.526,.172,.172,ink],[.54,.168,.168,ink],[.543,.137,.137,ink]],16,brawn)
      for(let j=0;j<3;j++)cord(j===0?white:0xae2439,.016,[[-.094,.215+.075*j,side*.136],[0,.258+.075*j,side*.172],[.085,.184+.075*j,side*.138]])
      shape(ink,[[.611,.144],[.651,.138]],24,brawn)
    }
  })
  const lower=sculpt(parent,mat,(shape,oval,cord)=>{
    if(kit.field&&!long&&!jay){
      shape(ink,[[.765,.084],[.79,.092],[.835,.091],[.849,.079]],16,grip)
      if(side===1)oval(steel,0,.805,.084,.043,.049,.012)
    }
    if(long){
      shape(sleeve,[[.17,.113],[.21,.134],[.266,.129],[.302,.143],[.379,.13],[.393,.124],[.428,.14],[.502,.128],[.585,.132],[.608,.117],[.648,.128],[.741,.106],[.767,.112],[.796,.095],[.873,.099],[.89,.088],[1.02,.084],[1.034,.084,.084,hem],[1.048,.09],[1.08,.089],[1.088,.062,.062,ink]],16,grip)
      if(detail==='varsity'){
        const trim=0x063b2c
        shape(trim,[[.79,.103],[.83,.106],[.859,.104,.104,white],[.888,.102,.102,trim],
          [.932,.098,.098,white],[.956,.097,.097,trim],[1.052,.09],[1.063,.078]],16,grip)
      }else if(top==='track')shape(accent,[[.915,.092],[.955,.089]],16,grip)
    }else shape(skin,[[.185,.109],[.215,.116],[.32,.123],[.43,.118],[.51,.108],[.704,.087],[.957,.073],[1,.07],[1.016,.064],[1.02,.051]],16,grip)
    if(jay||detail==='ink'){
      // Blackwork band and recessed diamond tattoo.
      shape(0x30202b,[[.436,.122],[.477,.118],[.485,.117,.117,skin],[.512,.112,.112,skin],[.521,.111],[.557,.108]],16,grip)
      cord(0x312231,.009,[[0,.24,side*.134],[-.057,.345,side*.113],[0,.45,side*.124],[.057,.345,side*.113],[0,.24,side*.134]])
      oval(0x312231,0,.345,side*.128,.018,.043,.008,8,5)
    }
    if(jay)shape(ink,[[.65,.096],[.676,.1,.1,steel],[.712,.1,.1,steel],[.721,.1],[.928,.094],[.97,.093,.093,steel],[1,.094],[1.01,.079]],16,grip)
  })
  if(kit.headline){
    // Ring gear. An inked web around the shoulder, wrapped elbows and wrists.
    sculpt(upper,mat,(shape,oval,cord)=>{
      const inkLine=0x412533
      for(let j=0;j<7;j++){
        const a=j*PI*2/7
        cord(inkLine,.006,[[0,.207,side*.175],[.116*cos(a),.207+.208*sin(a),side*.148]])
      }
      for(const r of [.50,.82]){
        cord(inkLine,.006,Array.from({length:22},(_,j)=>{
          const a=j*PI*2/21,x=.126*r*cos(a)
          return [x,.207+.21*r*sin(a),side*(.177-x*x*2.76)]
        }))
      }
      shape(ink,[[.612,.153],[.65,.162],[.685,.167,.167,0x3d3350],[.72,.172],[.82,.165],[.88,.139]])
    })
    sculpt(lower,mat,(shape,oval,cord)=>{
      shape(ink,[[.092,.141],[.15,.156],[.18,.159],[.265,.15],[.30,.147,.147,0x372848],[.334,.122]])
      shape(white,[[.717,.09],[.74,.096],[.81,.092],[.85,.093,.093,0xccb8b1],[.90,.089],[1,.086]])
    })
  }
  // +X is the inside of either grip. The index and the thumb are on the
  // same side, toward the fighter in guard and underneath a straight punch.
  const scale=jay?1.07:.9+size*.27
  const fist=sculpt(parent,mat,(shape,oval,cord,rings,solid)=>{
    const wrist=(jay?1:size)/scale
    // The fused fist from tools/blender/hand.py. Its wrist takes the forearm's
    // girth inside the cuff, so the join stays flush at every build.
    const paint=jay?[black,ink,skin,black,skin]:[skin,skin,skin,skin,skin]
    solid(fistSculpt,side<0,(x,y,z,i)=>{
      const cuff=ease(-y,.03,.085),girth=1+(wrist-1)*cuff
      return [x*girth,y*(1+(1/scale-1)*cuff),side*z*girth,paint[fistSculpt.regions[i]],fistSculpt.shade[i]*.01]
    })
    if(jay)for(let k=0;k<4;k++)oval(steel,-.062,.092+[-.004,0,-.01,-.022][k],side*[-.0675,-.0225,.0225,.0635][k],.008,.011,.011,8,5)
    const [tx,ty,tz]=fistSculpt.thumbnail
    oval(nail,tx+.0185,ty+.001,side*(tz-.004),.0036,.0125,.015,12,7)
    if(jay)shape(ink,[[-.105,.075],[-.079,.085],[-.069,.085],[-.047,.072]])
  })
  if(!jay){
    upper.scale.set(size,1,size)
    lower.scale.set(size,1,size)
  }
  fist.userData.noOutline=kit.wrestling
  fist.scale.setScalar(scale)
  return {upper,lower,fist,open:kit.wrestling?holdHand(parent,mat,kit,side):null}
}

// A two-bone chain bends toward the pole vector. Its endpoints stay fixed
// through weight transfer, with the segment lengths driving the joint bend.
function joint(a,b,pole,upper,lower){
  const axis=b.clone().sub(a)
  const d=Math.max(.001,axis.length())
  axis.multiplyScalar(1/d)
  const span=Math.min(upper+lower,d)
  const projection=(upper*upper-lower*lower+span*span)/(2*span)
  const bend=Math.sqrt(Math.max(0,upper*upper-projection*projection))
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  return a.clone().addScaledVector(axis,d*projection/span).addScaledVector(pole,bend)
}
function bone(mesh,a,b){
  const dir=b.clone().sub(a)
  mesh.position.copy(a)
  mesh.scale.y=dir.length()
  // Keep the intended fabric seam on the outside as the knee turns.
  const right=V().crossVectors(dir,V(0,0,1)).normalize()
  const normal=V().crossVectors(right,dir).normalize()
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,dir.normalize(),normal))
}

// Bend a continuous section of fabric or skin around each hinge. The rings
// between the bones follow the angle of the joint rather than stretching a
// straight cylinder from thigh to shin. There is no floating knee/elbow cap.
function flex(parent,material,c,radii,form){
  const n=16,geo=new THREE.BufferGeometry(),segments=radii.length
  const position=new THREE.BufferAttribute(new Float32Array(n*segments*3),3)
  const normal=new THREE.BufferAttribute(new Float32Array(n*segments*3),3)
  position.setUsage(THREE.DynamicDrawUsage)
  normal.setUsage(THREE.DynamicDrawUsage)
  const color=new THREE.Color(c)
  const cols=[],indices=[]
  for(let j=0;j<segments;j++)for(let i=0;i<n;i++){
    const k=j*n+i,other=j*n+(i+1)%n
    const fade=c===denim&&j===2?.81:1
    cols.push(color.r*fade,color.g*fade,color.b*fade)
    if(j+1<segments)indices.push(k,other,k+n,other,other+n,k+n)
  }
  geo.setAttribute('position',position)
  geo.setAttribute('normal',normal)
  geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3))
  geo.setIndex(indices)
  const mesh=new THREE.Mesh(geo,material)
  mesh.castShadow=true;mesh.frustumCulled=false
  parent.add(mesh)
  const first=V(),last=V(),left=V(),front=V(),center=V(),q=new THREE.Quaternion()
  const circle=Array.from({length:n},(_,i)=>[sin(tau*i/n),cos(tau*i/n)])
  const distances=[-.26,-.22,-.14,-.064,-.019,0,.019,.064,.14,.22,.26]
  return (a,b)=>{
    first.copy(up).applyQuaternion(a.quaternion)
    last.copy(up).applyQuaternion(b.quaternion)
    for(let j=0;j<segments;j++){
      const d=distances[j],base=radii[j]
      center.copy(b.position).addScaledVector(d<0?first:last,d*(d<0?a.scale.y:b.scale.y))
      q.slerpQuaternions(a.quaternion,b.quaternion,ease(j,1,9))
      left.set(1,0,0).applyQuaternion(q)
      front.set(0,0,1).applyQuaternion(q)
      for(let i=0;i<n;i++){
        const [s,t]=circle[i],r=base*(form?form(d,tau*i/n):1)
        const x=left.x*s+front.x*t,y=left.y*s+front.y*t,z=left.z*s+front.z*t
        position.setXYZ(j*n+i,center.x+r*x,center.y+r*y,center.z+r*z)
        normal.setXYZ(j*n+i,x,y,z)
      }
    }
    position.needsUpdate=true
    normal.needsUpdate=true
  }
}

// The street has its own light rig. Preserve the portrait pigment under
// neon, and carry the same cool shadow and warm edge over the costume.
function streetFinish(rig){
  const materials=new Set()
  rig.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial)materials.add(o.material)})
  for(const m of materials){
    const face=!!m.emissiveMap
    if(face){m.emissiveIntensity=.42;m.color.setScalar(.79)}
    m.customProgramCacheKey=()=>face?'street-face':'street-cloth'
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float view=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float light=dot(normal,normalize(vec3(-.51,.82,.61)));
        float wrap=smoothstep(-.58,.72,light);
        vec3 base=diffuseColor.rgb;
        vec3 paint=base*mix(vec3(.19,.14,.29),vec3(1.15,.92,.74),wrap);
        vec3 strip=mix(vec3(.018,.35,.96),vec3(1.,.33,.067),smoothstep(-.16,.27,normal.x));
        float edge=pow(1.-view,2.8)*smoothstep(-.8,.23,normal.y);
        outgoingLight=mix(paint,outgoingLight,${face?'.56':'.395'});
        outgoingLight+=strip*edge*${face?'.32':'.67'};
        float plane=smoothstep(.1,.23,light);
        ${face?'':'outgoingLight*=.69+.31*plane;'}
        outgoingLight+=strip*${face?'.012':'.095'}*pow(max(0.,dot(normal,normalize(vec3(-.61,.71,.34)))),14.);
        outgoingLight*=.38+.62*smoothstep(.04,.31,view);
        #include <opaque_fragment>
      `)
    }
  }
}

// A compact radio pack with webbing, reflective tabs and a coiled lead.
// Fixed to the shoulder yoke so it follows the torso during turns.
function fieldGear(torso,mat,kit){
  const w=kit.jay?1.14:kit.width,z=kit.jay?-.252:-.21*w
  sculpt(torso,mat,(shape,oval,cord)=>{
    const web=0x202335,trim=0x50556b
    // A padded yoke carries the straps over the traps. The inner rim is
    // lower at the throat and rises under the nape, following the collar.
    const band=(rx,rz,y,dip)=>Array.from({length:29},(_,i)=>{
      const a=i*tau/28
      return [w*rx*sin(a),y-dip*cos(a),w*rz*cos(a)-.019]
    })
    const piping=kit.luis?gold:kit.detail==='varsity'?0x0f7542:trim
    // Anchor the yoke to the shoulders and taper into the neck.
    const cloth=kit.luis?ink:kit.detail==='varsity'?0x087349:kit.shirt
    shape(cloth,[[.795,.294*w,.183*w,cloth,0,-.016],
      [.863,.271*w,.17*w,cloth,0,-.019],[.908,.207*w,.147*w,cloth,0,-.023],
      [.946,.156*w,.133*w,web,0,-.024],[.957,.13*w,.111*w,ink,0,-.019]],28)
    cord(web,.016,band(.152,.133,.94,.024),10)
    cord(piping,.006,band(.165,.145,.951,.024),7)
    for(const side of [-1,1]){
      const x=side*.21*w
      const path=[[x,.5,z],[x,.77,-.156*w],[x,.895,-.076*w],[x,.903,.026],
        [x,.845,.13*w],[x,.686,.192*w],[x*1.26,.475,.145*w],[x*1.38,.32,0],[x,.37,z]]
      cord(web,.037,path,8)
      cord(trim,.008,path.map(([a,b,c])=>[a+side*.026,b+.014,c+.022]))
      cord(kit.accent,.038,[[x,.722,.183*w],[x,.758,.167*w]])
      cord(trim,.041,[[x,.655,.19*w],[x,.69,.19*w]])
    }
    shape(web,[[.29,0,0,ink,0,z],[.33,.188,.09,web,0,z],[.4,.214,.108,web,0,z],
      [.73,.218,.127,web,0,z],[.808,.166,.088,trim,0,z],[.818,0,0,ink,0,z]],12)
    for(const y of [.415,.51,.605,.704]){
      cord(y===.704?kit.accent:trim,.017,[[-.18,y,z-.056],[-.1,y,z-.106],[0,y,z-.125],[.1,y,z-.106],[.18,y,z-.056]])
    }
    cord(ink,.013,[[.144,.665,z],[.164,.86,z],[.205,1.046,z-.03]])
    oval(0x41e9ff,.139,.74,z-.094,.022,.017,.014)
  })
}

export function createFighter(id,portrait,{field=false,natural=field,miniature=false,wrestling=false}={}) {
  const kit=tailoring(id==='jay'?'big-jay-oakerson':id==='luis'?'luis-j-gomez':id,natural,field)
  kit.wrestling=wrestling
  const zac=wrestling&&id==='zac-amico'
  if(wrestling&&kit.luis)Object.assign(kit,{neck:1.074,skin:0xe49361})
  if(zac)Object.assign(kit,{build:1.44,width:1.195,hips:1.39,size:1.25,neck:1.045,headline:true})
  const {jay,luis,skin,size,width,height,hips,long,sleeve,seed}=kit
  const root=new THREE.Group(), rig=new THREE.Group(), torso=new THREE.Group()
  root.add(rig)
  rig.add(torso)
  const pocket=id==='joe-rogan'
  if(pocket)root.scale.setScalar(.35)
  else root.scale.y=height
  const mat=stageMaterial({vertexColors:true,roughness:.68})
  const {print,fit,sway}=buildTorso(torso,mat,kit)
  const pelvis=buildHips(rig,mat,kit)
  const {head,ready,express}=face(rig,kit,portrait)
  const mount=field?new THREE.Group():null
  if(field){
    rig.add(mount)
    fieldGear(torso,mat,kit)
  }
  if(natural){
    // Preserve the existing playable height and hit volume, including
    // the different lens scales used by each game.
    const {stock,leg}=kit
    root.scale.set(.908+.016*stock,Math.max(.932,height)*2.59/(2.48+leg),.854+.039*stock)
    if(pocket&&miniature)root.scale.multiplyScalar(.35)
    head.scale.multiplyScalar(wrestling?(zac?.94:luis?.838:.795+.029*stock):.703+.04*stock)
  }
  const cap=luis?capBack(head,mat):null
  if(cap){cap.position.set(.007,-.01,.036);cap.scale.x=.927}
  const joinNeck=cervical(torso,mat,kit)
  const nape=natural?V(-.008,-.101,.018):V(-.032,-.133,.016),pivotOffset=V()
  const knee=luis?[.111,.121,.115,.103,.101,.098,.095,.096,.101,.106,.096]:
    [.13,.142,.144,.135,.133,.13,.129,.131,.136,.141,.132].map(r=>r*(jay?1:hips*.909))
  const elbow=long?[.124,.129,.128,.117,.115,.113,.114,.117,.12,.125,.119]:
    [.108,.112,.109,.105,.104,.103,.105,.109,.113,.117,.116]
  const armFit=zac?1.138:wrestling&&luis?.958:natural?(kit.tank?.79:jay?.877:.826+.036*kit.stock):1
  const limbs=[-1,1].map(side=>({
    side,...buildLeg(rig,mat,kit,side),...buildArm(rig,mat,kit,side),
    bendKnee:flex(rig,mat,luis?skin:kit.pants,wrestling&&luis?knee.map(v=>v*1.10):knee,hinge('thigh','shin',side,legRelief(kit))),
    bendElbow:flex(rig,mat,zac?ink:long?sleeve:skin,elbow.map(r=>r*size*armFit*(zac?1.15:1)),hinge('upper','lower',side,armRelief(kit)))
  }))
  if(natural)for(const {upper,lower,fist} of limbs){
    for(const part of [upper,lower]){
      part.scale.x*=armFit
      part.scale.z*=armFit
    }
    fist.scale.multiplyScalar(.846)
  }
  const settleTrousers=trouserYoke(rig,mat,kit,pelvis,limbs)
  const mounts={}
  if(jay){
    for(const [name,parent,x,y,z] of [
      ['walletGrip',limbs[1].fist,.028,.074,.072],
      ['walletClip',pelvis,-.412,-.019,.228],
      ['walletBuckle',pelvis,.006,-.019,.304]
    ]){
      const mount=new THREE.Object3D()
      mount.position.set(x,y,z)
      parent.add(mount)
      mounts[name]=mount
    }
  }
  // Character-specific neutral guards and footwork settle into the shared
  // contact pose as the strike connects, preserving the same attack reach.
  const style=jay||luis?0:seed%5+1
  const lead=[0,.11,.058,.071,.083,.039][style]
  const rear=[0,.18,.095,.138,.021,.072][style]
  const stance=[0,.059,-.057,-.038,.062,.014][style]
  const perform=performanceFor(kit)
  function update(p,time=0,opponent,events){
    express?.(p,time)
    const a=p.action,u=clamp(p.progress||0)
    const arc=(start,peak,hold,end)=>ease(u,start,peak)*(1-ease(u,hold,end))
    const walking=a==='walk', run=a==='dash'
    const air=clamp(Math.max(0,p.y||0)*6)
    const guard=+(a==='block')
    const track=strikeTrack(a,u)
    const punch=a==='punch'?.73*(track?.extension||0)+.27*arc(.117,.318,.39,.87):0
    const kind=jay||luis?null:p.kind
    const impact=kind&&p.duration&&p.impact?p.impact/p.duration:.38
    const roundhouse=pocket&&a==='special'
    const gap=opponent?Math.abs(p.x-opponent.x):4
    const vsJay=opponent?.id==='big-jay-oakerson'||opponent?.id==='jay'
    const whip=jay&&a==='special'?whipPose(u,gap):null
    const caught=vsJay&&a==='hit'&&p.duration===38?catchPose(u):null
    // Use the confirmed impact. A crouch outside chain range is not a block.
    const blocked=vsJay&&guard&&events?.findLast(e=>e.type==='block'&&e.move==='special'&&e.seat===p.seat&&e.age<16)
    const deflect=blocked?(.68+.32*ease(blocked.age,0,3))*(1-ease(blocked.age,3,16)):0
    const cast=a==='special'&&!roundhouse&&!whip?arc(impact*.5,impact,Math.min(.88,impact+.30),.995):0
    const scoop=kind==='slam'?cast:0,brace=kind==='counter'?cast:0
    const leap=kind==='dash'?cast:0,draw=kind==='drain'?cast:0
    const wave=kind==='stun'?cast:0
    const reach=cast+punch
    const wind=a==='punch'?arc(0,.105,.11,.25):a==='special'&&!whip?arc(0,impact*.37,impact*.5,impact*.91):0
    const chamber=roundhouse?arc(.03,.28,.52,.89):a==='kick'?arc(.01,.24,.54,.89):0
    const kick=roundhouse?arc(.26,impact,.45,.75):a==='kick'?arc(.23,.4,.46,.73):0
    const pivot=roundhouse?ease(u,.18,.55)*PI*2:0
    const hit=caught?.snap??(a==='hit'?arc(-.042,.13,.27,1):0)
    const launched=hit*air
    const dizzy=p.stunnedBy?sin(u*PI)*sin(u*PI*5):0
    const fall=a==='ko'?(p.slammed?1:ease(u,0,.73)):0
    const win=a==='win'?ease(u,0,.45):0
    const entering=a==='intro'?1-ease(u,.68,.95):0
    const salute=entering*arc(0,.24,.52,.74)
    const taunt=salute*(jay?1:.56)
    const stride=p.stridePhase??(time*(luis?(run?10:6.5):run?21:11)+(jay?.5:luis?2.4:seed%6))
    const motion=(walking||run)&&air<.1 ? (field?ease(Math.hypot(p.vx,p.sidestep),3,110):1) : 0
    const bob=time*(jay?4.4:luis?6.45:4.4+seed%17*.13)+(jay?1.2:0)
    const breath=sin(bob)*(jay?.025:.045)*(1-fall)
    const loose=clamp(1-reach-guard-hit-wind-win-fall-run-chamber-salute)
    const grip=p.ringPose??grapplePose(p)
    const free=loose*(1-air)*(1-motion)*(1-(grip?.weight||whip?.weight||caught?.weight||0))
    const stepSwing=motion*sin(stride)*Math.sign(p.vx*p.dir||1)
    const act=perform(time,free,stepSwing,hit,u,win,salute)
    let shift=.105*leap-.08*brace+.14*reach-.092*wind-.15*hit-.12*chamber+.11*run
    let h=(jay?1.115:luis?1.23:1.14)-.146*leap-.12*scoop+.058*wave+breath-.16*guard-.077*wind-.113*run-.085*air-.033*reach+
      .046*win+.038*motion*Math.abs(cos(stride))
    shift+=act.shift-.108*deflect
    h-=act.dip+.073*deflect
    if(grip){
      shift+=(grip.shift-shift)*grip.weight
      h+=(grip.h-h)*grip.weight
    }
    if(track)h+=track.lift
    if(whip){
      shift+=(whip.shift-shift)*whip.weight
      h+=(whip.h-.085*air-h)*whip.weight
    }
    if(caught){
      shift+=.035*caught.drag+.092*caught.brake-.026*caught.settle
      h+=.044*hit+.052*caught.drag-.196*caught.brake+.018*caught.settle
    }
    // Street-space firing pose. Keep the barrel and both wrists in one
    // frame of reference while the legs can move independently of aim.
    const armed=field&&(p.armed||a==='ko')
    const speed=armed?Math.max(1,Math.hypot(p.vx||0,p.sidestep||0)):1
    const reload=armed?sin(PI*(p.loading||0)):0
    const recoil=armed?((p.fire||0)/6)**2:0
    const dash=armed&&p.dash?1:0
    const toss=armed?sin(PI*clamp((45-(p.throwCd||0))/18)):0
    const sprint=armed?ease(speed,225,300):0
    const glide=armed&&luis?motion*sin(stride):0
    if(armed){
      shift=.05+.06*motion-.115*hit-.036*recoil
      h=(luis?1.331:1.202)-.066*kit.stock+kit.leg+breath*.35-.10*dash-.048*sprint-.062*hit
        +motion*(luis?.022*cos(2*stride)-.095:.042*cos(2*stride)-.044)
      const close=p.proximity||0,reach=p.support<.1?.728:.464
      mount.position.set(shift+reach-.124*close-.079*recoil-.135*reload,
        h+.668-.094*close+.012*sin(bob)-.07*motion-.102*hit-.118*reload-.13*dash-.095*sprint-.145*toss,
        -.14-.083*close-.104*glide+.03*motion*sin(stride)+.08*reload)
      mount.rotation.set(-.3*reload,-.065+.22*reload,
        (p.pitch||0)+.17*recoil+.58*reload-.28*hit-.37*dash-.12*motion-.18*sprint,'ZYX')
    }
    if(natural&&!armed)h+=kit.leg*(1-fall)*(1-(p.ringPose?.weight||0))
    const hip=V(shift,h,-.111*glide)
    rig.scale.x=print.repeat.x=p.dir||1
    print.offset.x=p.dir<0?1:0
    // Rotate the collapsing body about a point near the hips. Keep the root
    // on the server coordinate so hits and special effects share an origin.
    rig.rotation.z=(p.dir||1)*fall*1.56
    const floorGap=jay?.428:.397
    const rebound=a==='ko'?arc(.71,.79,.79,.93)*.059:0
    rig.position.set((p.dir||1)*(fall*.93+(roundhouse?.4*kick:0)),floorGap*fall+.13*sin(fall*PI)+rebound,0)
    torso.position.copy(hip)
    let tilt=-.119-.245*leap+.15*wave+.12*draw-.12*reach+.115*wind+.38*hit+.26*chamber+.27*kick-.13*guard-.30*run+.096*taunt+.095*win-.074*air+.25*fall
    let turn=(jay?.58:.68)-loose*(jay?.14:.26+rear*.4)+.24*draw+.45*wave-.41*reach+.27*wind-.13*chamber+.25*guard-.3*win-.17*salute+.51*fall
    tilt+=act.tilt-.095*loose+.162*deflect
    turn+=act.turn+.11*deflect
    if(grip){
      tilt+=(grip.tilt-tilt)*grip.weight
      turn+=(grip.turn-turn)*grip.weight
      const {roll,depth}=grip, dir=p.dir||1
      rig.rotation.z+=dir*roll
      rig.position.x+=dir*(shift*(1-cos(roll))+h*sin(roll))
      rig.position.y+=h*(1-cos(roll))-shift*sin(roll)
      rig.position.z+=depth
    }
    if(track)turn+=.38*(.358*punch-track.swivel)
    if(whip){
      tilt+=(whip.tilt-tilt)*whip.weight
      turn+=(whip.turn-turn)*whip.weight
    }
    if(caught){
      tilt+=.20*caught.drag-.24*caught.brake+.085*caught.settle
      turn+=.17*hit-.21*caught.drag+.18*caught.brake
    }
    if(armed){
      tilt=-.202+.042*kit.stock-.082*motion-.119*dash-.105*sprint+.151*hit+.038*recoil+.021*reload
      turn=2.03-.114*kit.stock-1.37*fall+.084*motion*sin(stride)+.17*reload-.14*hit
    }
    torso.rotation.set(.023-.115*glide,turn+(roundhouse?.57*sin(pivot):0)+dizzy*.31,tilt+launched*.42+dizzy*.21,'ZXY')
    const local=(x,y,z)=>V(x,y,z).applyQuaternion(torso.quaternion).add(hip)
    pelvis.position.copy(hip)
    pelvis.rotation.set(0,.5-.21*reach+act.hipTurn+(roundhouse?.92*sin(pivot):0),.06*chamber-.055*reach)
    if(whip)pelvis.rotation.y+=(whip.hipTurn-pelvis.rotation.y)*whip.weight
    if(p.ringPose)pelvis.rotation.y+=(.98-pelvis.rotation.y)*grip.weight
    if(armed)pelvis.rotation.y=1.54-.16*motion*sin(stride)
    fit(pelvis)
    head.rotation.order='XYZ'
    head.rotation.set(-.038+.07*guard,.05+sin(bob*.6)*.03-.082*wind+act.yaw,
      -.076+tilt*.54+.126*hit-.12*guard+.07*taunt-.064*wind+.017*sin(bob)+fall*.19+dizzy*.34+launched*.42+act.chin)
    if(whip){
      head.rotation.z+=(whip.chin-head.rotation.z)*whip.weight
      head.rotation.y+=.08*whip.crack-.08*whip.load
    }
    if(caught)head.rotation.z+=.156*caught.drag-.15*caught.brake
    head.rotation.z-=.095*deflect
    if(wrestling){
      const focus=grip?.focus??.22
      head.rotation.order='ZXY'
      head.rotation.y+=focus
      if(grip?.chin!=null)head.rotation.z=grip.chin
    }
    // The street camera can orbit a shooter. Turn the gaze down the
    // barrel, mirroring the three-quarter likeness on the far shoulder.
    const angle=armed?Math.atan2(p.viewSide??1,p.viewForward||0):0
    // Hold the previous shoulder in a narrow cone to avoid flipping
    // back and forth as a stationary shooter tracks a moving target.
    const faceSide=!armed?1:Math.abs(Math.sin(angle))<.19?Math.sign(head.scale.x):Math.sign(angle)
    head.scale.x=faceSide*Math.abs(head.scale.x)
    if(cap)cap.visible=armed
    if(armed){
      const profile=Math.min(.96,Math.abs(angle)*.42+(head.userData.yaw??.35))-.415*ease(Math.abs(angle),2.35,3.11)
      head.rotation.set(-.021-.16*reload,(.5*PI+faceSide*(-profile+.023*sin(bob)))*(1-fall),
        .33*tilt+.13*hit+.42*(p.pitch||0)-.13*reload,'ZXY')
    }
    // Rotate around the joint behind the ear rather than the portrait centre.
    head.position.copy(local(.009+.016*guard,kit.neck-.018*guard+.012*salute,armed?.071:.042))
      .sub(pivotOffset.set(nape.x*faceSide,nape.y,nape.z).applyQuaternion(head.quaternion))
    joinNeck(torso,head)
    sway?.(time,-.103*reach+.13*hit-.096*run+.09*kick-.065*air,.04*hit+.035*reach+.018*air,head,armed)
    for(const limb of limbs){
      const {side,thigh,shin,shoe,upper,lower,fist}=limb
      const near=side===1
      const legBase=V(shift-side*(jay?.138:.11*hips),h-.046,side*(jay?.135:.106*hips))
      const step=stepSwing*side
      const lift=motion*Math.max(0,cos(stride)*side)
      const ankle=V(
        -side*(jay?.49:.445+loose*(stance+.095)+.102*brace+.075*leap)+step*(run?.55:.377)+air*(near?.13:-.1),
        .155+lift*(run?.35:.188)+air*(near?.17:.44),
        side*(jay?.253:.231)
      )
      if(armed){
        legBase.set(shift+.02*side,h-.046,side*.144*hips)
        const swing=side*motion*sin(stride)
        const travel=swing*(.492+.083*sin(stride)**2+.071*sprint)
        ankle.set(side*(.21+.058*kit.stock)*(1-.55*motion)+travel*p.vx/speed,
          .155+.20*lift,side*(.216+.071*kit.stock)+.233*swing*p.sidestep/speed)
        if(luis){
          const push=.5*motion*(1+side*sin(stride))
          // Coast on one skate while extending the other out and back.
          legBase.z+=hip.z
          ankle.set(.21*side*(1-motion)+.28*motion-.63*push,
            .295+.046*lift,side*(.207+.28*push)+.107*swing*p.sidestep/speed)
        }
      }
      if(luis&&!armed){
        ankle.x-=step*(run?.28:.17)
        ankle.y+=.14-lift*(run?.296:.148)
        ankle.z+=side*.16*lift
        for(const axle of limb.wheels)axle.rotation.z=-((p.x||0)*p.dir-step*.21)/.083
      }
      // Pivot around the rear toe. The front sole stays fixed.
      if(whip&&near){
        ankle.x+=.028*whip.crack
        ankle.y+=.058*whip.crack
      }
      if(caught&&!luis){
        // Unweight the feet as the chain pulls, land on the forward
        // heel and pivot the trailing foot down a few frames later.
        ankle.x+=near?-.12*caught.drag+.083*caught.brake:.087*caught.drag
        ankle.y+=near?.22*caught.drag+.089*caught.brake:.134*caught.drag
      }
      if(!near){
        ankle.x+=.154*chamber+1.02*kick
        ankle.y+=.716*chamber+.723*kick
        ankle.z+=.21*kick
        if(a==='kick'&&track)ankle.lerp(V(track.x,track.y+(luis?.14:0),track.z),track.weight)
        if(p.spike)ankle.lerp(V(1.46,.49,-.04),kick)
        if(roundhouse){
          ankle.x-=.36*chamber*(1-kick)
          ankle.y-=.51*kick
          ankle.z+=.8*chamber*sin(pivot+.7)
        }
      }
      if(grip){
        const target=V(...grip.ankles[+near])
        if(luis)target.y+=.14
        ankle.lerp(target,grip.weight)
      }
      if(launched)ankle.lerp(V(near?.69:1.18,near?.24:.8,.28*side),launched)
      if(fall)ankle.lerp(V(.18-floorGap,near?.044:.26,.34*side),fall)
      // The knee folds upward as the shin chambers, then straightens into
      // the strike. The support leg stays grounded below the rotating pelvis.
      // In a side-on guard the back knee opens toward the camera. Bending
      // both knees straight forward leaves the back shin nearly horizontal.
      const open=grip?.guard&&near?.42:near&&!armed?(1-air)*(1-fall)*(1-(grip?.weight||0)):0
      const knee=joint(legBase,ankle,V(1-.61*open,!near?chamber*.92:0,side*(.31+.62*open)),.592+kit.leg*.51,.558+kit.leg*.49)
      bone(thigh,legBase,knee)
      bone(shin,knee,ankle)
      limb.bendKnee(thigh,shin)
      shoe.position.copy(ankle)
      shoe.rotation.set(0,near?-.43-.34*kick:.22,(near?0:chamber*.75-kick*.94)-lift*.58-air*.46-.6*fall,'ZXY')
      if(wrestling&&grip?.guard)shoe.rotation.y+=near?.176:-.14
      if(zac)shoe.rotation.y+=near?.43:-.13
      if(armed)shoe.rotation.y=near?-.097:.344
      if(luis&&armed){
        shoe.rotation.set(.15*glide,-side*(.135+.205*motion*(1+side*sin(stride))),-.055*lift)
        for(const axle of limb.wheels)axle.rotation.z=-p.x/.083
      }else if(luis){shoe.rotation.z+=lift*.49;shoe.rotation.y+=side*(.21-.46*lift)}
      if(roundhouse)shoe.rotation.y+=near?-1.68*chamber:sin(pivot+.7)
      if(whip&&near){
        shoe.rotation.z-=.21*whip.crack
        shoe.rotation.y+=.26*whip.crack
      }
      if(caught&&!luis)shoe.rotation.z+=near?-.51*caught.drag-.30*caught.brake:.37*caught.drag

      const shoulder=local(-side*(zac?.39:jay?(natural?.314:.365):.283*width),.754+(armed?.027:0)+(!near?.047*reach:0),.022)
      const bounce=sin(bob+.9*side)*.027
      const wrist=near ?
        local(.06+guard*.16-reach*.21-wind*.13-chamber*.29-.11*run-step*.10,
          (jay?.755:.85)+bounce+guard*.24-reach*.18-chamber*.26-.067*run,
          jay?.515:.431*width) :
        local(.504+.029*sin(bob)-.17*guard-.26*wind+.076*air-step*.105,
          (jay?.895:1.014)+bounce+.19*guard-.117*wind-.21*run,.357)
      if(!near){
        wrist.lerp(V(cast?1.255:1.336,cast?1.815:2.015,-.048),reach)
        if(a==='punch'&&track){
          wrist.y+=track.y
          wrist.z+=track.z
        }
        wrist.lerp(local(.501,.79,.387),chamber)
      }
      if(loose){
        wrist.x+=loose*(near?-.149-lead*.56:.102+lead*.6)+(near?act.rearX:act.leadX)
        wrist.y+=(near?act.rearY:act.leadY)+loose*(near?.058-rear*.45:-.032-lead*.5)
        if(!near&&jay)wrist.x-=.136*loose*(1-ease(gap,2.08,2.55))
      }
      if(cast){
        const handY=1.37+1.05*ease(u,impact,impact+.26)
        if(scoop)wrist.lerp(V(.99,handY,side*.255),scoop)
        if(brace)wrist.lerp(V(.495,near?2.085:1.884,side*.184),brace)
        if(draw)wrist.lerp(V(1.198-.644*ease(u,impact,impact+.26),1.884,side*.247),draw)
        if(leap&&near)wrist.lerp(V(-.328,1.12,.46),leap)
        if(wave)wrist.lerp(V(near?-.518:.89,2.353,side*.292),wave)
        // Compose signatures around the actual impact frame. Point low to
        // cue a charge, toss high, shoulder a mic, or blow a kiss forward.
        const follow=ease(u,impact,impact+.28)
        switch(kit.id){
          case 'dave-smith':case 'dan-soder':case 'tom-segura':case 'dru-montana':
            if(!near)wrist.lerp(V(1.10,1.31+.35*follow,-.14),cast)
            break
          case 'naim-ali':
            wrist.lerp(V(near?1.048:1.177,1.94+.11*sin(follow*PI),side*.054),cast)
            break
          case 'tim-dillon':case 'steve-rannazzisi':case 'devan-costa':
            if(!near)wrist.lerp(V(.486+.488*follow,2.83-.756*follow,-.1),cast)
            break
          case 'josh-adam-meyers':case 'crack-amico':case 'tony-hinchcliffe':
            if(near)wrist.lerp(V(.413,2.088,.248),cast)
            break
          case 'shane-gillis':
            wrist.lerp(near?V(-.51,1.499,.33):V(.552+.649*follow,2.414-.537*follow,-.085),cast)
            break
          case 'michael-ridley':
            if(!near)wrist.lerp(V(.54+.592*follow,2.134,-.061),cast)
            break
          case 'bobby-kelly':case 'h-foley':
            wrist.lerp(V(.43+.485*follow,2.721-1.34*follow,side*.24),cast)
            break
        }
      }
      wrist.lerp(local(near?-.647:.69,.584,.28),hit)
      if(deflect)wrist.lerp(near?V(.57,1.90,.33):V(.77,1.75,-.05),deflect)
      if(whip){
        const gripPoint=near?V(...whip.wrist):V(.64+.11*whip.load-.23*whip.crack,1.94+.13*whip.load-.46*whip.crack,-.14)
        wrist.lerp(gripPoint,whip.weight)
      }
      if(caught){
        wrist.lerp(local(near?-.53:.573,near?.39:.59,near?.42:.24),caught.drag)
        wrist.lerp(local(near?-.318:.35,near?.54:.6,near?.45:.29),caught.brake)
      }
      if(launched)wrist.lerp(local(near?-.72:.926,near?1.36:.49,.21),launched)
      if(dizzy)wrist.y-=Math.abs(dizzy)*.42
      if(fall)wrist.lerp(V(.19-floorGap,near?1.08:1.31,.64*side),fall)
      wrist.lerp(local(near?-.587:.602,1.535+.074*sin(bob)-act.pump*(near?.28:.065),.027),win)
      if(jay) wrist.lerp(local(near?-.595:.614,1.117+.09*cos(u*PI*8),.31),taunt)
      else if(!luis&&seed%3!==0){
        if(seed%3===1)wrist.lerp(local(near?-.548:.617,near?.116:1.268,.23),salute)
        else wrist.lerp(local(near?-.64:.624,1.105+.105*sin(u*PI*4+side),.166),salute)
      }else {
        // Tap the knuckles together just below his chin during the close-up.
        const tap=.087*(1+cos(u*PI*16))
        wrist.lerp(local(near?.065-tap:.335+tap,.913+.038*cos(u*PI*16),near?.492:.36),salute)
      }
      if(grip)wrist.lerp(V(...grip.wrists[+near]),grip.weight)
      // Both grips stay fixed on the same weapon as the shoulders move.
      if(armed)wrist.lerp(V(near?p.support*(1-.58*reload):0,near?.024-.154*reload:.006,near?.027:-.013)
        .applyQuaternion(mount.quaternion).add(mount.position),1-fall)
      const pole=V(near?-.57-.42*loose:-.57+.54*loose,-1,side*.35)
      if(near&&toss)wrist.lerp(V(shift+1.03,h+.99,.16),toss)
      if(grip?.tie)pole.set(-.20,-.80,side*.72)
      if(armed)pole.set(-.415,-1,side*.62)
      if(whip&&near)pole.lerp(V(-.96,-.61,.82),whip.weight)
      const elbow=joint(shoulder,wrist,pole,.476,.481)
      if(grip?.guard){
        const hold=near?V(zac?.14:.083,h+.414,zac?.599:.473):V(.547,h+.408,-.385)
        elbow.lerp(hold,grip.weight*.94)
      }
      if(grip?.scoop&&near)elbow.lerp(V(.43,2.122,.425),grip.scoop)
      if(grip?.tie&&near&&grip.lifter!=null){
        const target=grip.lifter?V(.46,1.49,.503):V(.51,1.875,.589)
        elbow.lerp(target,grip.weight*(grip.gripMix??1))
      }
      if(fall)elbow.lerp(V(.153-floorGap,near?1.49:1.62,.55*side),fall)
      if(!near&&!p.armed)elbow.lerp(shoulder.clone().lerp(wrist,.52),.95*reach)
      const aim=wrist.clone().sub(elbow).normalize()
      const cuff=wrist.clone().addScaledVector(aim,-.08)
      bone(upper,shoulder,elbow)
      bone(lower,elbow,cuff)
      limb.bendElbow(upper,lower)
      fist.position.copy(wrist)
      if(limb.open){
        const hold=!!grip?.tie
        fist.visible=!hold
        limb.open.visible=hold
        if(hold){
          const forward=aim.clone().lerp(V(1,-.11,0),.72).normalize()
          const palm=V(0,0,-1).addScaledVector(forward,forward.z).normalize()
          const thumb=forward.clone().cross(palm)
          limb.open.position.copy(wrist)
          limb.open.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(thumb,forward,palm))
        }
      }
      fist.quaternion.setFromUnitVectors(up,aim)
      fist.rotateY(side*(jay?.32:near?.83:1.01)*(near?1:1-.93*reach))
      if(whip&&near)fist.rotateY(whip.roll*whip.weight)
    }
    settleTrousers()
  }
  if(natural&&!wrestling)streetFinish(rig)
  else inkContour(rig)
  update({dir:1,action:'idle',progress:0,y:0},0)
  function dispose(){
    const materials=new Set()
    root.traverse(node=>{
      if(node.geometry)node.geometry.dispose()
      node.skeleton?.dispose()
      if(node.material)for(const m of [node.material].flat())materials.add(m)
    })
    for(const material of materials){
      material.map?.dispose()
      material.dispose()
    }
    root.removeFromParent()
  }
  return {root,mount,head,pelvis,hand:limbs[0].fist,triggerHand:limbs[1].fist,foregripHand:limbs[0].fist,
    foot:limbs[0].shoe,shoes:limbs.map(l=>l.shoe),...mounts,update,ready,dispose}
}
