import * as THREE from './vendor/three.module.min.js'
import {surface,jab,frontKick} from './tailoring.js'

const smooth=(v,a,b)=>{
  const x=Math.max(0,Math.min(1,(v-a)/(b-a)))
  return x*x*(3-2*x)
}

// Retime the two halves separately. The sim owns hit frames. The animation
// supplies the path between guard, contact and recovery, including weight shift.
export function strikeTrack(action,progress){
  const hand=action==='punch'
  if(!hand&&action!=='kick')return null
  const clip=hand?jab:frontKick, contact=hand?7/22:12/30
  const u=progress<contact?progress/contact:1+(progress-contact)/((hand?.86:.91)-contact)
  if(u>=2||u<=0)return null
  const frame=12*u, i=Math.floor(frame)
  const read=k=>(clip[i][k]+(clip[i+1][k]-clip[i][k])*(frame-i))*.001
  const fade=smooth(u,0,.49)*(1-smooth(u,1.56,2))
  const lift=read(4)*fade
  const swivel=(read(3)-clip[0][3]*.001)*fade
  if(hand)return {lift,swivel,extension:Math.max(0,(read(0)-.118)/.927)*fade,
    y:(read(1)-.915)*fade,z:(read(2)+.302)*fade}
  return {lift,swivel,weight:.72*fade,x:read(0)*1.39,y:read(1)+1.105,z:read(2)+.039}
}

// Ring-specific cut for the loose shirt and the tucked skating jersey.
// Keep the third dimension of each fold through the fitting pass.
const looseX=[1.07,1.08,1.11,1.10,1.26,1.42,1.51,1.64,1.59,1.64,1.42,1.26,1.18,1.2,1.26,1.2,1.19]
const looseZ=[1.15,1.14,1.15,1.11,1.39,1.67,1.72,1.86,1.85,1.98,1.62,1.52,1.21,1.29,1.11,1.29,1.33]
// Zac's wrestling singlet has its own section profiles. The stomach sits
// forward and hangs below the waistband, with extra fabric above the hips.
// Each row describes height, half-width, depth, and forward offset.
function ringTop(luis){
  const contour=luis?[
    [.116,.292,.206,0],[.13,.309,.219,.001],[.15,.304,.218,0],
    [.188,.326,.227,.005],[.20,.305,.217,.012],[.24,.31,.214,.012],
    [.30,.302,.219,.01],[.397,.309,.215,.011],[.502,.342,.227,.017],
    [.577,.356,.246,.017],[.616,.361,.267,.014],[.678,.359,.276,.008],
    [.735,.348,.268,.002],[.8,.321,.238,.004],[.84,.292,.211,0],
    [.882,.232,.176,0],[.91,.181,.151,0],[.924,.15,.127,0]
  ]:[
    [-.125,.348,.261,.05],[-.115,.429,.367,.069],[-.074,.464,.399,.083],
    [-.045,.46,.4,.086],[-.017,.475,.424,.091],[.039,.49,.441,.095],
    [.133,.513,.449,.094],[.245,.521,.445,.089],[.335,.514,.436,.079],
    [.433,.494,.406,.066],[.49,.48,.39,.059],[.511,.472,.372,.055],
    [.532,.475,.38,.052],[.62,.47,.365,.047],[.719,.438,.326,.027],
    [.786,.403,.278,.016],[.84,.362,.241,.007],[.88,.279,.204,.002],
    [.911,.197,.171,0],[.924,.155,.121,0]]
  return contour.map(([y,w,d,offset])=>{
    const waist=(1-smooth(y,-.1,.34))*.76
    const chest=smooth(y,.14,.74)
    const pts=[]
    for(let i=0;i<48;i++){
      const a=Math.PI*2*(i/48-.5),f=Math.cos(a),x=Math.sin(a)
      const crease=.012*Math.sin(25*y+7*x)*x*x
      const drape=luis?.015*Math.sin(a*2+y*11)*(1-smooth(y,.14,.36)):(1-smooth(y,.14,.76))*(.055*f+.025*x*x)
      pts.push(x*(w+crease)*1000,(y-drape)*1000,
        (offset+(d+crease)*f)*1000,1000*waist,(1-waist-chest)*1000)
    }
    return pts
  })
}
export function fitShirt(parent,material,kit){
  const {jay,luis,build,fitted,width}=kit
  // Keep extra ease in a loose tee without exaggerating the chest
  // and belly from a head-on camera.
  const ease=kit.natural?.39:1
  const positions=[],uv=[],indices=[],joints=[],weights=[]
  const custom=kit.headline||kit.wrestling&&luis
  const rows=custom?ringTop(luis):surface
  const n=rows[0].length/5
  rows.forEach((row,j)=>{
    for(let i=0;i<=n;i++){
      const k=(i%n)*5, a=Math.PI*2*(i/n-.5)
      const rawY=row[k+1]*.001
      const highHem=luis&&!custom||kit.detail==='varsity'
      const y=highHem&&j<5?.092+rawY*.39:jay&&j<3?rawY*.57:rawY
      const waist=1-smooth(Math.abs(y-.315),.045,.29)
      const bulk=jay||luis||kit.headline?0:(build-1)*.17+.025
      const tuck=highHem&&j<5?(luis?.81:.94):1
      const w=(fitted?-.033:bulk)*waist+(fitted?.034*(1-smooth(y,.01,.19)):0)
      const d=(fitted?-.015:bulk)*waist+(fitted?.046*smooth(y,.46,.64)*(1-smooth(y,.71,.83)):0)
      positions.push(row[k]*.001*(custom?1:width)*tuck*(jay?1+(looseX[j]-1)*ease:1)+w*Math.sin(a),y,
        (jay?.034:.012)+row[k+2]*.001*(custom?1:width)*tuck*(jay?1+(looseZ[j]-1)*ease:1)+d*Math.cos(a))
      const hem=custom&&luis?.129:highHem?.071:.032
      uv.push(.5+a/(jay||luis?2.96:3.69),Math.max(0,Math.min(1,(y-hem)/(.893-hem))))
      joints.push(0,1,2,0)
      weights.push(row[k+3]*.001,row[k+4]*.001,(1000-row[k+3]-row[k+4])*.001,0)
      if(i&&j){
        const v=j*(n+1)+i
        indices.push(v-n-2,v-n-1,v-1,v-n-1,v,v-1)
      }
    }
  })
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4))
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const shirt=new THREE.SkinnedMesh(geo,material)
  const bones=['waist','spine','chest'].map((name,i)=>{
    const bone=new THREE.Bone()
    bone.name=name
    bone.position.y=[0,.24,.53][i]
    shirt.add(bone)
    return bone
  })
  shirt.bind(new THREE.Skeleton(bones))
  shirt.castShadow=true
  parent.add(shirt)
  const neutral=new THREE.Quaternion()
  // Chest is attached to the aiming transform. Distribute the difference
  // between that and the hip transform over the lower two deform groups.
  return pelvis=>{
    bones[0].quaternion.copy(parent.quaternion).invert().multiply(pelvis.quaternion).slerp(neutral,.22)
    bones[1].quaternion.copy(bones[0].quaternion).slerp(neutral,.58)
  }
}
