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
