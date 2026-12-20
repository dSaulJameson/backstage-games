// Units are ground pixels. Projection belongs exclusively to the renderer.
export const clubs={
  cellar:'Comedy Cellar',stand:'The Stand',store:'The Comedy Store',
  cave:'Creek and the Cave',mothership:'Comedy Mothership'
}
export const courses={
  city:{name:'Neon City · 12 comics · Solo',count:12,duos:false},
  pairs:{name:'Neon City · 6 duos',count:12,duos:true},
  strip:{name:'Club Row · 8 comics · Solo',count:8,duos:false},
  metro:{name:'Midnight Metro · 24 comics · Solo',count:24,duos:false},
  metroPairs:{name:'Midnight Metro · 12 duos',count:24,duos:true},
  stripPairs:{name:'Club Row · 4 duos',count:8,duos:true}
}
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export const radius=21
export const coverHeight=b=>b.kind==='crate'?64:b.kind==='barrier'?43:b.kind==='car'?53:Infinity
export function inside(x,y,b,r=0){
  return x>b.x-r&&x<b.x+b.w+r&&y>b.y-r&&y<b.y+b.h+r
}

// Slab intersection also handles grazing, parallel, and very fast projectiles.
// Return the fraction of the segment that is clear.
export function ray(map,x,y,dx,dy,pad=0,height=0,rise=0){
  let nearest=1
  const x0=Math.min(x,x+dx)-pad,x1=Math.max(x,x+dx)+pad
  const y0=Math.min(y,y+dy)-pad,y1=Math.max(y,y+dy)+pad
  for(const b of map.blocks){
    if(b.x>x1||b.y>y1||b.x+b.w<x0||b.y+b.h<y0)continue
    const ax=dx?(b.x-x-pad)/dx:-Infinity,bx=dx?(b.x+b.w-x+pad)/dx:Infinity
    const ay=dy?(b.y-y-pad)/dy:-Infinity,by=dy?(b.y+b.h-y+pad)/dy:Infinity
    let lo=Math.max(Math.min(ax,bx),Math.min(ay,by),0)
    const hi=Math.min(Math.max(ax,bx),Math.max(ay,by))
    if(lo>=nearest||lo>hi)continue
    // Intersect the roof as well as the side when a shot angles down into cover.
    const top=coverHeight(b)
    if(height+rise*lo>top){
      if(rise>=0)continue
      lo=(top-height)/rise
    }
    if(lo<nearest&&lo<=hi)nearest=lo
  }
  return nearest
}
export function clear(map,a,b,pad=0,height=0,rise=0){
  return ray(map,a.x,a.y,b.x-a.x,b.y-a.y,pad,height,rise)===1
}
export function walk(map,p,dx,dy){
  const r=radius
  let x=clamp(p.x+dx,r,map.w-r)
  let y=clamp(p.y+dy,r,map.h-r)
  for(const b of map.blocks)if(inside(x,p.y,b,r))x=dx>0?b.x-r:b.x+b.w+r
  for(const b of map.blocks)if(inside(x,y,b,r))y=dy>0?b.y-r:b.y+b.h+r
  p.walk+=Math.hypot(x-p.x,y-p.y)
  p.x=x;p.y=y
}

const maps=new Map()
export function cityMap(small){
  if(maps.has(small))return maps.get(small)
  const metro=small==='metro',cols=metro?9:small?3:5,rows=metro?7:small?3:4
  const map={w:cols*690+160,h:rows*620+160,blocks:[],lots:[],nodes:[],clubs:[]}
  const venues=metro?{10:'cellar',16:'stand',31:'mothership',46:'store',52:'cave'}:small?{0:'store',2:'stand',4:'mothership',6:'cellar',8:'cave'}:
    {0:'cellar',4:'stand',7:'mothership',15:'store',19:'cave'}
  const add=(kind,x,y,w,h,club)=>map.blocks.push({kind,x,y,w,h,club})
  for(let i=0;i<cols*rows;i++){
    const col=i%cols,row=Math.floor(i/cols)
    const x=col*690+425,y=row*620+390
    const club=venues[i]
    const w=club?436:metro&&i%4===0?268:336+i*133%92,h=club?268:206+i*67%78
    add(club?'club':'shop',x-w/2,y-h/2,w,h,club)
    if(club)map.clubs.push(map.blocks.at(-1))
    const k=i%2?1:-1
    add('car',x+123*k-60,y+205,120,61)
    if(i%3===1)add('car',x+230,y-102,61,120)
    else add('barrier',x-289,y-42,25,110)
    if(i%4!==1)add('crate',x-150*k-27,y-240,55,55)
    if(club!=='store')add('crate',x+210*k-27,y+163,55,55)
    map.lots.push({x,y:y+207,club},{x:x+78*k,y:y-220},{x:x+300*k,y:y+125})
  }
  // Visibility graph around the pavement corners. Precompute the shortest
  // paths once per map so bots can route around a block without a per-frame search.
  const nodes=map.nodes
  for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++)nodes.push({x:80+i*690,y:80+j*620})
  for(const b of map.blocks){
    if(!['shop','club'].includes(b.kind))continue
    for(const x of [b.x-39,b.x+b.w+39])for(const y of [b.y-37,b.y+b.h+37]){
      if(!map.blocks.some(r=>inside(x,y,r,25)))nodes.push({x,y})
    }
  }
  const n=nodes.length,dist=new Float64Array(n*n).fill(Infinity)
  const next=new Int16Array(n*n).fill(-1)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const d=distance(nodes[i],nodes[j])
    if(d<950&&clear(map,nodes[i],nodes[j],radius+.1)){
      next[i*n+j]=j
      dist[i*n+j]=d
    }
  }
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)if(dist[i*n+k]!==Infinity)for(let j=0;j<n;j++){
    const alt=dist[i*n+k]+dist[k*n+j]
    if(alt<dist[i*n+j]){dist[i*n+j]=alt;next[i*n+j]=next[i*n+k]}
  }
  map.next=next
  maps.set(small,map)
  return map
}
export function route(map,p,goal){
  if(clear(map,p,goal,radius-.01))return goal
  const nodes=map.nodes
  function nearest(a){
    let best=-1,limit=Infinity
    for(let i=0;i<nodes.length;i++){
      const d=distance(a,nodes[i])
      if(d<limit&&clear(map,a,nodes[i],radius-.1)){best=i;limit=d}
    }
    return best
  }
  const i=nearest(p),j=nearest(goal)
  if(i<0||j<0)return goal
  const node=nodes[map.next[i*nodes.length+j]]
  return node&&clear(map,p,node,radius-.01)?node:nodes[i]
}
