// A pure sample of the network clock. Skipped frames never advance a move
// independently of its victim. All offsets are in ring units.
import {grapplePose} from '../../combat2/grapple.js'
const {sin,cos,PI}=Math
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
const mix=(a,b,k)=>a+(b-a)*k
const side=x=>x*.0096
const depth=z=>z*.014
const crouch=(h,tilt,wrists,ankles,turn=.98)=>({
  weight:1,shift:0,h,tilt,turn,roll:0,depth:0,wrists,ankles
})
// The back hits the mat before the boots. Fold the arms across the torso
// during the rotation, then let the legs recoil on the first bounce.
function supine(p,t,cover){
  const shock=Math.exp(-7*t)*Math.abs(sin(t*16))
  const struggle=cover?.5+.5*sin(22*t):0
  const legs=.42*shock+.21*struggle
  return crouch(1.24,-.08-.21*legs,
    [[.035,1.66,-.56],[.068+.17*struggle,1.59,.59]],
    [[-.135+legs,-.083+.35*legs,-.29],[-.154+legs*.3,-.061+.21*legs,.27]],1.5)
}
// Both wrestlers sample the same contact curve. The wrists cradle the hips
// until release, with clearance for the lifter's crown at the apex.
function arc(actor,rival,u){
  const arch=sin(PI*u)
  const progress=actor.midnight?ease((u-.258)/.67):ease((u-.10)/.84)
  const height=actor.midnight?2.07:actor.finisher?2.18:actor.style?1.87:1.73
  return {x:side(mix(rival.start,rival.end,progress)),z:.09-.16*arch,
    y:mix(1.14,.34,ease(u))+height*arch+.655*arch*arch}
}
// The top hand catches a shoulder. The lower arm scoops the far hip.
// Keep the two pairs of boots on separate tracks throughout the tie-up.
function tieUp(p,k,m,t,lifter){
  const load=ease((t-.1)/.42)
  const take=ease(t/.09)
  const lift=lifter?1:0
  m.x-=p.face*(.142-.06*load)
  const h=(p.character==='luis-j-gomez'?1.405:1.296)-load*(lifter?.14:.034)
  const wrists=lifter
    ?[[1.04,1.93-.32*load,-.20],[.995,1.851-.153*load,.299]]
    :[[1.07,2.09-.12*load,-.31],[1.026,2.135-.105*load,.412]]
  const grip=crouch(h,lifter?-.24-.058*load:-.213,wrists,
    lifter?[[.235,.16,-.27],[-.57,.16,.38]]:[[-.36,.16,-.28],[.116,.16,.33]],lifter?1.13:1.25)
  grip.tie=t>.04;grip.lifter=lifter;grip.weight=take;grip.focus=.4+.12*lift
  grip.chin=lifter?-.02:-.22-.07*load
  k.ringPose=grip
}
function guard(p,k){
  const zac=p.character==='zac-amico',skates=p.character==='luis-j-gomez'
  const sway=sin(p.elapsed*(zac?4.3:5.9)+p.index*2.23)
  const rise=.025*cos(p.elapsed*(zac?4.3:5.9))
  const h=(zac?1.274:skates?1.496:1.39)+rise
  // A wrestler leads with the hands, keeps the elbows inside the knees
  // and loads the back foot. Rollers stand a boot-height higher.
  const base=skates?.56:zac?.55:.50,spread=zac?.36:.255
  const wrist=zac?.53:.51,chin=zac?.91:.92
  const pose=crouch(h,-.202+.026*sway,
    [[wrist+.22+.038*sway,h+chin+.015,-.21],[wrist+.035*sway,h+chin-.105,.435]],
    [[base,.157,-spread],[-base,.157,spread]],zac?.635:.84)
  pose.shift=.048*sway
  pose.focus=.28
  pose.chin=-.12+.025*sway
  pose.guard=true
  pose.weight=ease(p.elapsed/.12)
  k.ringPose=pose
}
function wrestler(p,q,intro){
  const a=p.action,t=p.elapsed,dir=p.face
  const k={id:p.character,x:p.x*.01,action:'idle',progress:0,dir,vx:p.vx,y:0}
  const m={x:side(p.x),y:0,z:depth(p.z),rotation:0,pivot:0,k}
  if(intro>0){
    guard(p,k)
    k.ringPose.weight=1
    return m
  }
  if(a==='ready'&&!p.vx&&!p.vz){
    guard(p,k)
  }else if(a==='strike'||a==='miss'){
    k.action='punch';k.progress=clamp(t/(a==='miss'?.32:.395))
  }else if(a==='stun'){
    k.action='hit';k.progress=clamp(t/.25)
  }else if(a==='ready'&&(p.vx||p.vz)||a==='ropes'||a==='rush'){
    const sprint=a!=='ready'
    k.action=sprint?'dash':'walk'
    k.stridePhase=t*(sprint?21:12)+p.index*.66
    k.vx=sprint?dir*5:p.vx||dir
    if(a==='rush'){
      // Arm extended across the lane for the clothesline.
      const swing=sin(k.stridePhase)
      k.ringPose=crouch(1.32+.044*cos(2*k.stridePhase),-.32,
        [[1.04,2.06,-.35],[.91,2.04,.52]],
        [[.56*swing,.16+.32*Math.max(0,cos(k.stridePhase)),-.18],
         [-.56*swing,.16+.32*Math.max(0,-cos(k.stridePhase)),.18]],1.02)
    }
  }else if(a==='dive'||a==='brace'){
    const u=clamp(t/.64),brace=a==='brace',drive=brace?1-ease(t/.29):sin(PI*u)
    m.y=brace?.51*drive:1.17*drive
    m.pivot=0
    k.ringPose=crouch(1.04+.23*drive,-.24-.59*drive,
      [[1.08,1.85,-.25],[.65,2.06,.36]],
      [[-.32, .17+.22*drive,-.19],[-.65,.18+.49*drive,.28]],1.14)
    k.ringPose.weight=brace?drive:1
  }else if(a==='clutch'||a==='grabbed'){
    tieUp(p,k,m,t,a==='clutch')
  }else if(a==='toss'||a==='recover'){
    const u=clamp(t/.72),frame=a==='toss'?12+23*u:35+13*clamp(t/.29)
    const grip=grapplePose({action:'throw',frame})
    if(a==='recover')k.dir=-dir
    grip.h+=.18
    grip.focus=.36;grip.chin=.08;grip.tie=a==='toss'&&u<.62
    if(a==='toss'){
      const lift=sin(PI*u)
      grip.h+=(p.finisher?.32:.15)*lift
      const carry=arc(p,q,u)
      const contact=ease(u/.17)*(1-ease((u-.57)/.23))
      const reach=(carry.x-m.x)*dir/.924
      grip.wrists.forEach((w,i)=>{
        w[0]=mix(w[0],reach+(i?.145:-.164),contact)
        w[1]=mix(w[1],Math.min(3.20,carry.y-.095),contact)
        w[2]=mix(w[2],carry.z+(i?.24:-.20)-grip.depth,contact)
        if(p.midnight&&i){
          const brace=ease((u-.17)/.22)*(1-ease((u-.54)/.18))
          w[0]-=.09*brace
          w[1]-=.22*brace
          grip.scoop=brace
        }
      })
      grip.tilt+=p.midnight?.48*lift:p.style===1?.24*lift:0
    }
    k.ringPose=grip
  }else if(a==='thrown'){
    const u=clamp(q.elapsed/.72),carry=arc(q,p,u)
    const r=q.midnight?.64*ease(u/.53)+.36*ease((u-.56)/.39):ease((u-.02)/(q.style===1?.91:.79))
    // Rise vertically from the tie-up before crossing the shoulders.
    // Different holds travel along different axes and land on the back.
    m.x=carry.x
    m.z+=carry.z
    m.rotation=dir*(q.style===1?-1.5*PI*r:PI*.5*r)
    m.y=carry.y
    m.pivot=1
    const tuck=sin(PI*r)
    const knees=ease((u-.09)/.20)*(1-ease((u-.55)/.28))
    k.ringPose=crouch(1.24,-.12-.34*tuck,
      [[.053+.58*(1-r),1.67,-.36],[.1+.51*(1-r),1.57,.43]],
      [[.43*(1-r)+.44*tuck+.47*knees,.16+.45*tuck+.45*knees,-.24],
       [-.44*(1-r)+.2*tuck+.78*knees,.17+.3*tuck+.66*knees,.25]],.8+.65*r)
    if(q.midnight){
      // Stack the legs over the hips during Zac's delayed vertical suplex,
      // then release into the last quarter-turn just before the landing.
      k.ringPose.tilt=.28*sin(PI*u)
      const extend=ease((u-.19)/.22)*(1-ease((u-.57)/.26))
      k.ringPose.ankles.forEach((foot,i)=>{
        foot[0]=mix(foot[0],i?.05:-.31,extend)
        foot[1]=mix(foot[1],i?-.226:-.175,extend)
      })
    }
    if(u>.925)k.ringPose=supine(p,0,false)
  }else if(a==='down'||a==='pinned'||a==='stand'){
    const pinned=a==='pinned'
    const amount=a==='stand'?1-ease(t/.34):p.landed||pinned?1:ease(t/.31)
    k.dir=p.proneFace??dir
    const elapsed=a==='down'?Math.max(0,t-(p.landed?0:.31)):pinned?t:2
    const bounce=Math.abs(sin(elapsed*14))*Math.exp(-7*elapsed)
    m.rotation=k.dir*amount*PI*.5
    m.pivot=amount
    m.y=.34+.19*bounce+(pinned?.046*sin(22*t):0)
    const grip=supine(p,elapsed,pinned)
    grip.weight=amount
    k.ringPose=grip
    if(pinned)m.z-=.04
  }else if(a==='pin'){
    // Knees beside the far hip, weight across the chest, forearms on
    // opposite sides of the opponent. Keep the shoulders visible.
    const hold=ease(t/.26)
    k.dir=-(q.proneFace??-dir)
    m.x=mix(side(p.coverFromX??p.x),side(q.x)-k.dir*.02,hold)
    m.z=mix(depth(p.coverFromZ??p.z),m.z-.52,hold)
    k.ringPose=crouch(.66+.026*cos(t*10),-1.18,
      [[.98,.35,.21],[.69,.384,.858]],
      [[-.94,.17,-.24],[-.87,.16,.12]],.45)
    k.ringPose.weight=hold
    k.ringPose.tie=hold>.4
    k.ringPose.chin=-.37
    k.ringPose.focus=.36
  }
  // Blend from the *same* two-handed tie into the lift, including the
  // leading boot. No snap from a standing grab to an unrelated squat.
  if((a==='toss'||a==='thrown')&&t<.145){
    const mixIn=ease(t/.145),start={x:side(p.x)},before={}
    tieUp(p,before,start,.55,a==='toss')
    const target=k.ringPose,src=before.ringPose
    for(const key of ['h','shift','tilt','turn','depth','focus','chin']){
      target[key]=mix(src[key],target[key]||0,mixIn)
    }
    m.x=mix(start.x,m.x,mixIn)
    for(const key of ['wrists','ankles'])target[key].forEach((w,i)=>{
      for(let j=0;j<3;j++)w[j]=mix(src[key][i][j],w[j],mixIn)
    })
    target.gripMix=1-mixIn
    target.lifter=a==='toss'
    if(mixIn<.55)target.tie=true
    if(a==='thrown')m.y=mix(src.h,m.y,mixIn)
  }
  return m
}
export function sampleWrestler(s,p,rig,unit,time,intro){
  const pose=wrestler(p,s.players[p.other],intro)
  if(pose.k.ringPose?.guard&&s.t<.15)pose.k.ringPose.weight=1
  const {x,y,z,rotation,pivot,k}=pose
  rig.update(k,time)
  unit.rotation.set(0,0,rotation)
  unit.position.set(x,pivot?0:y,z)
  // Rotate about the actual pelvis, including height and body type.
  if(pivot){
    const h=rig.pelvis.position.y*rig.root.scale.y
    unit.position.x+=h*sin(rotation)
    unit.position.y+=h*(1-cos(rotation))+(y-h)*pivot
  }
}
