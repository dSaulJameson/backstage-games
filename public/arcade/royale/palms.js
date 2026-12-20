// Washingtonia fans on the Sunset Strip. Bark, leaf ribs and split blades
// share one opaque draw, including in the wet street's reflection pass.
export function palms(T,scene,b){
  const points=[],colors=[],indices=[]
  let seed=246781
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const {sin,cos,PI}=Math
  const origin=b.x+b.w/2,south=b.y+b.h
  function vert(x,y,z,r,g,b){
    points.push(x,y,z);colors.push(r,g,b)
    return points.length/3-1
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}

  function tree(x,z,height,lean,sweep,size){
    const count=Math.round(height/5.6)
    const curve=t=>[x+lean*t*t*t-sweep*sin(t*PI)*.11,height*t,z+sweep*t*t]
    const sides=10
    let prev
    // A raised lip and dark undercut at each old leaf scar. Light from the
    // marquee warms one side, with cooler light from the sky on the other.
    for(let i=0;i<count;i++){
      const tilt=roll()*PI*2
      for(const [f,delta,brightness] of [[0,0,.34],[.27,.62,1.12]]){
        const t=(i+f)/count,[cx,cy,cz]=curve(t)
        const radius=(7.1-2.6*t+3.55*Math.exp(-18*t)+3.7*t**18+delta)*size
        const row=[]
        for(let j=0;j<sides;j++){
          const a=j*2*PI/sides,dx=cos(a),dz=sin(a)
          const r=radius*(1+.04*sin(a*5+.9)+.023*roll())
          const y=cy+.74*sin(a+tilt)+.33*roll()+((i+j)%2?-1.02:.96)
          const neon=Math.max(0,-dz-dx*Math.sign(x)*.58)*Math.exp(-((y-130)**2)/8500)
          const blue=Math.max(0,dz*.65-dx*.49)
          const value=(.37+roll()*.9)*brightness
          row.push(vert(cx+r*dx,y,cz+r*dz,
            value*(.071+.38*neon+.055*blue),
            value*(.036+.093*neon+.09*blue),
            value*(.033+.037*neon+.14*blue)))
        }
        if(prev)for(let j=0;j<sides;j++){
          const k=(j+1)%sides
          quad(prev[j],prev[k],row[k],row[j])
        }
        prev=row
      }
    }

    const [cx,cy,cz]=curve(1)
    // All petioles emerge from the same dark crownshaft, even from below.
    const hub=vert(cx,cy+15,cz,.028,.075,.023)
    const collar=prev.map((_,j)=>{
      const a=j*2*PI/sides
      return vert(cx+9*size*cos(a),cy+4,cz+9*size*sin(a),.052,.066,.018)
    })
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides
      quad(prev[j],prev[k],collar[k],collar[j])
      indices.push(collar[j],collar[k],hub)
    }
    function frond(yaw,elevation,reach,length,drop,old){
      const dx=cos(yaw),dz=sin(yaw)
      const warm=Math.max(0,-dz*.75-dx*Math.sign(x)*.42+.13)
      const base=old?new T.Color(0x804729):new T.Color().setHSL(.34+.09*roll(),.64,.137+.118*roll(),T.SRGBColorSpace)
      const glow=old?.21:.071
      const brightness=(.39+.77*roll())*(old?.52:1)
      const r=(base.r+warm*glow)*brightness
      const g=(base.g+warm*.068)*brightness
      const blue=(base.b+.054*Math.max(0,dz))*brightness
      const rise=sin(elevation),run=cos(elevation),twist=(roll()-.5)*.68
      const spread=.85+roll()*.41
      const baseY=cy+(old?-6:rise*5)
      function point(rad,h,side,value){
        return vert(cx+dx*rad-dz*side,baseY+h,cz+dz*rad+dx*side,r*value,g*value,blue*value)
      }
      // Arching petiole, followed by a pleated, palmate fan. The outer
      // segments separate about halfway out and fall under their own weight.
      const rx=reach*run,ry=reach*rise
      const a=point(0,0,-1.5,.54),b=point(0,0,1.5,.87)
      const c=point(rx*.51,ry*.51+4,.93,1.83),d=point(rx*.51,ry*.51+4,-.93,.79)
      const root=point(rx,ry,0,.44)
      quad(a,b,c,d)
      indices.push(d,c,root)
      const rays=old?8:14
      const blade=(fraction,extent,fold,value)=>{
        const angle=fraction*spread
        const side=sin(angle)*extent
        const forward=cos(angle)*extent
        const sag=drop*(extent/length)**2
        return point(rx+forward*run-fold*rise,ry+forward*rise+fold*run+side*twist-sag,side,value)
      }
      let left=blade(-1,length*.42,0,.54)
      for(let i=0;i<rays;i++){
        const u=(i+.5)*2/rays-1
        const len=length*(1-.24*u*u)*(.79+.27*roll())
        const scar=roll()<.11
        const right=blade(u+1/rays,length*(scar?.26:.43+.16*roll()),0,.45+roll()*.22)
        const ridge=blade(u,len*.49,1.59,1.21+roll()*.95)
        const tip=blade(u+(roll()-.5)*.073,len*(scar?.68:1),-.9,.63+roll()*1.13)
        quad(root,left,ridge,right)
        quad(ridge,left,tip,right)
        left=right
      }
    }
    // Drooping amber skirt, open mature fans and a tightly upright crown.
    let yaw=roll()*PI
    for(const [count,angle,stem,fan,fall,old] of [
      [11,-1.15,14,25,6,true],[6,-.81,19,30,12,false],[10,-.44,24,39,18,false],
      [11,.26,29,44,22,false],[9,.8,26,42,18,false],[5,1.28,17,35,8,false]
    ]){
      for(let j=0;j<count;j++){
        yaw+=2*PI/count+.13*(roll()-.5)
        const k=size*(.85+.32*roll())
        frond(yaw,angle+(roll()-.5)*.32,stem*k,fan*k,fall*k,old)
      }
      yaw+=2.4
    }
  }

  tree(-214,4,338,-24,14,1.02)
  tree(187,3,288,44,21,1.09)
  tree(-b.w/2-4,-b.h*.59,302,-33,-15,.92)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.name='Sunset Boulevard palms'
  mesh.position.set(origin,0,south)
  scene.add(mesh)
}
