// The pelvis moves first, followed by ribs, chin and hands. All offsets
// are local to the fighter. No integrator, so seeking to a replay frame or
// baking a single atlas cell produces the same pose as playing through it.
const {sin,cos,PI}=Math
const styles={
  // tempo, travel, shoulder rotation, glove lift, guard height, head movement
  'big-jay-oakerson':[3.45,.041,.08,.036,-.04,.03],
  'luis-j-gomez':[4.1,.105,.115,.062,.022,.055],
  'josie-marcellino':[5.15,.064,.145,.071,.064,.064],
  'joe-rogan':[5.9,.051,.075,.038,.088,.035]
}
export function performanceFor({id,seed}){
  const [tempo,travel,twist,lift,guard,nod]=styles[id]||
    [3.5+seed%16*.14,.042+seed%7*.006,.07+seed%11*.006,.036+seed%6*.006,(seed%9-3)*.014,.045]
  const phase=(seed%83)*.075
  return (time,free,step,hit,u,win,salute)=>{
    const rhythm=time*tempo+phase
    const roll=sin(rhythm)*free
    const ribs=sin(rhythm-.48)*free
    const shift=travel*roll
    const turn=twist*ribs-.135*step
    // Duck on the transfer. The chin follows the shoulders a beat late.
    const dip=free*(1-cos(2*rhythm-.65))*.015
    const sway=free*sin(rhythm-.95)
    const slip=sin(PI*u)*hit
    const recoil=hit*sin(2*PI*u)
    const pump=win*(.5-.5*cos(4*PI*u))
    return {
      shift,dip,turn,
      hipTurn:-.05*roll+.10*step,
      tilt:-.047*ribs+.10*recoil-.032*pump,
      yaw:nod*sway-.085*slip-.08*salute-.095*win,
      chin:-nod*free*sin(2*rhythm-.9)+.105*recoil+.09*salute+.12*win-.08*pump,
      leadX:lift*free*sin(rhythm-.74),rearX:-lift*.6*ribs,
      leadY:free*(guard+lift*cos(rhythm-1.12)),rearY:free*(guard*.54-lift*cos(rhythm-.6)),
      pump
    }
  }
}

// Keys are authored on the duel clock. Catmull-Rom carries velocity across
// the wind-up and release instead of stopping the fist at every key.
function sample(keys,t){
  let j=1
  while(j<keys.length-1&&t>keys[j][0])j++
  const a=keys[j-2]||keys[0],b=keys[j-1],c=keys[j],d=keys[j+1]||c
  const span=c[0]-b[0],u=Math.max(0,Math.min(1,(t-b[0])/span))
  const v=1-u
  return b.slice(1).map((start,k)=>{
    const i=k+1
    const m0=(c[i]-a[i])*span/(c[0]-a[0]),m1=(d[i]-b[i])*span/(d[0]-b[0])
    return start*v*v*(1+2*u)+c[i]*u*u*(1+2*v)+u*v*(v*m0-u*m1)
  })
}
const ramp=(t,start,end)=>{
  const u=Math.max(0,Math.min(1,(t-start)/(end-start)))
  return u*u*(3-2*u)
}

// Jay casts with the arm nearest the camera. His legs drive the turn
// before his shoulders unwind. The wallet travels through the follow-through
// while his gripping hand comes back to his belt.
// frame, hip X/Y, hip yaw, torso roll/yaw, chin, wrist X/Y/Z, wrist roll
const whip=[
  [ 0, .00,1.10,.50,-.20,.44, .00, .31,1.89,.49, .00],
  [ 5,-.07,1.04,.53,-.23,.49,-.05,-.27,1.17,.55, .32],
  [ 8,-.14, .99,.47,-.16,.30,-.08,-.68,1.37,.63, .50],
  [11,-.21, .96,.29, .04,.18,-.14,-.89,1.94,.54, .71],
  [13,-.10,1.00,.39, .01,.22,-.13,-.81,2.28,.53, .57],
  [15, .04,1.09,.64,-.12,.40,-.09,-.33,2.57,.55, .26],
  [17, .13,1.13,.78,-.24,.66,-.03, .47,2.52,.47,-.16],
  [20, .19,1.03,.77,-.39,.92,-.08,1.16,1.72,.39,-.54],
  [23, .18, .99,.72,-.37,.91,-.06,1.06,1.53,.41,-.69],
  [26, .11, .98,.63,-.31,.80,-.06, .85,1.55,.54,-.58],
  [31,-.16,1.04,.38, .02,.32,-.13, .04,1.49,.62, .07],
  [35,-.18,1.07,.34, .08,.31,-.09,-.33,1.37,.60, .28],
  [39,-.09,1.02,.45,-.11,.43,-.04,-.39,1.20,.52, .35],
  [44, .03,1.06,.54,-.24,.52,-.03, .02,1.47,.62, .11],
  [48, .01,1.11,.51,-.19,.48, .00, .33,1.89,.51, .00],
  [52, .00,1.11,.50,-.20,.44, .00, .31,1.89,.49, .00]
]
export function whipPose(u,range){
  const t=u*52
  const [shift,h,hipTurn,tilt,turn,chin,x,y,z,roll]=sample(whip,t)
  const load=ramp(t,1,10)*(1-ramp(t,12,18))
  const crack=ramp(t,13,20)*(1-ramp(t,23,32))
  const close=1-ramp(range,1.35,2.35)
  return {shift:shift-.08*close*crack,h,hipTurn,tilt:tilt+.12*close*crack,turn,chin,
    wrist:[x-.34*close*crack,y,z],roll,load,crack,weight:ramp(t,0,5)*(1-ramp(t,44,52))}
}

// A long-range pull runs for 16 ticks. The upper body lags the initial
// tug, then folds over the planted lead leg. The trailing foot comes home
// before the opponent can input a follow-up.
export function catchPose(u){
  const t=u*38
  return {
    snap:(.47+.53*ramp(t,0,3))*(1-ramp(t,4,12)),
    drag:ramp(t,0,8)*(1-ramp(t,12,19)),
    brake:ramp(t,10,17)*(1-ramp(t,18,31)),
    settle:ramp(t,20,27)*(1-ramp(t,28,38)),
    weight:1-ramp(t,28,38)
  }
}
