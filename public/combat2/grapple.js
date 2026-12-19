// The server moves the roots. The renderer samples these same beats for the
// limbs and the victim's rotation, including on a late network snapshot.
export const GRIP={catch:8,miss:27,reach:1.3,escape:12,apex:25,slam:35,end:48}
const ease=(f,a,b)=>{
  const t=Math.max(0,Math.min(1,(f-a)/(b-a)))
  return t*t*(3-2*t)
}
const mix=(a,b,t)=>a+(b-a)*t
const tiny=p=>p.id==='joe-rogan'

export function positionThrow(p,q,limit){
  const f=p.frame,side=p.dir
  const load=ease(f,0,GRIP.escape), arc=ease(f,GRIP.escape,GRIP.slam)
  const grip=Math.min(limit-p.gripX*side,tiny(p)?.46:tiny(q)?.86:1.12)
  const gap=mix(p.gripGap,grip,load)
  // Make space behind a cornered thrower so the two bodies still cross.
  const landing=tiny(q)?1.24:1.85
  const step=Math.max(0,landing-limit-p.gripX*side)
  p.x=p.gripX+side*step*arc
  q.x=p.x+side*mix(gap,-landing,arc)
  const rise=f<=GRIP.apex?ease(f,GRIP.escape,GRIP.apex):1-ease(f,GRIP.apex,GRIP.slam)
  const hoist=tiny(q)&&!tiny(p)?1.14*ease(f,GRIP.escape,21)*(1-ease(f,GRIP.apex,GRIP.slam)):0
  q.y=rise*(tiny(p)?.64:1.26)+hoist
}

// Timed pose keys, in local rig units. The first hand and foot are the
// far limbs, the second pair nearest camera. Roll pivots about the hips.
function sample(keys,f,weight){
  const i=keys.findIndex(k=>k[0]>=f)
  const a=keys[i<0?keys.length-1:Math.max(0,i-1)], b=i>0?keys[i]:a
  const t=a===b?0:ease(f,a[0],b[0])
  const [,shift,h,tilt,turn,roll,depth,fx,fy,nx,ny,ax,ay,bx,by]=a.map((v,j)=>mix(v,b[j],t))
  return {weight,shift,h,tilt,turn,roll:roll*weight,depth:depth*weight,
    wrists:[[fx,fy,-.23],[nx,ny,.34]],ankles:[[ax,ay,-.25],[bx,by,.25]]}
}

// Frame, hip X/Y, lean, twist, roll, depth, wrists X/Y, ankles X/Y.
const lift=[
  [0,.09,1.04,-.14,.71,0,0, 1.04,1.67,.78,1.54, .56,.155,-.46,.155],
  [12,.09,.85,-.2,.9,0,-.07, 1.02,1.46,.88,1.2, .58,.155,-.43,.155],
  [18,.12,.84,-.17,1.37,0,-.14, .73,1.78,.64,1.66, .56,.155,-.45,.155],
  [25,0,1.12,.28,1.57,0,-.19, -.43,2.39,.09,2.34, .52,.155,-.46,.155],
  [31,-.13,.9,.51,1.34,0,-.09, -1.12,1.8,-.86,1.39, .46,.155,-.57,.155],
  [35,-.18,.73,.67,1.21,0,0, -1.18,.83,-1.05,.62, .48,.155,-.59,.155],
  [42,-.12,.92,.36,.89,0,0, -.65,1.6,-.75,1.3, .45,.155,-.56,.155]
]
const fall=[
  [0,0,1.08,.06,.72,0,0, .6,1.98,.33,1.7, .41,.155,-.44,.155],
  [12,.02,1,.08,.73,0,.12, .66,1.85,.59,1.61, .42,.155,-.46,.155],
  [19,.07,1.12,-.39,.82,-.49,.35, .88,1.67,.41,1.51, .22,.29,-.64,.38],
  [25,0,1.14,-.19,1.12,-1.95,.47, .83,1.5,.59,1.27, -.11,.15,-.58,.51],
  [29,0,1.04,-.16,.9,-3.11,.38, .64,1.98,.4,1.34, .42,.17,-.44,.29],
  [35,0,.4,.11,.91,-4.71,.04, .22,1.54,.03,1.23, .27,.18,-.09,.12],
  [38,0,.46,.04,.83,-4.8,.02, .34,1.46,.15,1.15, .39,.34,.1,.23],
  [43,0,.73,-.43,.65,-5.65,0, .6,1.31,.28,.91, .5,.41,-.04,.31],
  [48,0,1.1,-.14,.62,-Math.PI*2,0, .64,2,.39,1.8, .43,.155,-.46,.155]
]

export function grapplePose(p){
  const f=p.frame
  if(p.action==='grab')return sample(lift,0,ease(f,0,GRIP.catch)*(1-ease(f,12,GRIP.miss)))
  if(p.action==='throw'){
    const pose=sample(lift,f,1-ease(f,40,GRIP.end))
    if(p.smallTarget&&!tiny(p)){
      const scoop=ease(f,0,6)*(1-ease(f,12,23))
      pose.h-=.26*scoop
      pose.tilt-=.37*scoop
      for(const wrist of pose.wrists)wrist[1]-=.75*scoop
    }
    return pose
  }
  if(p.action==='thrown'){
    const pose=sample(fall,f,ease(f,0,5))
    if(tiny(p))pose.depth+=1.04*pose.weight*(1-ease(f,26,35))
    // -2π is the neutral orientation. Blend limbs out independently so
    // the getting-up tween never rewinds the spin.
    pose.weight*=1-ease(f,44,GRIP.end)
    return pose
  }
  return null
}
