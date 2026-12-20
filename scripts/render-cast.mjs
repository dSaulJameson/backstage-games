// Bake transparent WebGL poses for lightweight Canvas games.
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createGameServer } from '../server.mjs'
const roster=JSON.parse(readFileSync('roster.json','utf8'))
const {http}=createGameServer(roster)
await new Promise(r=>http.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
mkdirSync('public/poses',{recursive:true})
try{
  const p=await browser.newPage()
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.goto('http://127.0.0.1:'+http.address().port+'/combat')
  await p.evaluate(async()=>{
    const T=await import('/combat2/vendor/three.module.min.js')
    const {createFighter}=await import('/combat2/rig.js')
    const render=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,30)
    scene.add(new T.HemisphereLight(0xfff3e0,0x7760af,1.65))
    function light(color,intensity,x,y,z){
      const l=new T.DirectionalLight(color,intensity)
      l.position.set(x,y,z);scene.add(l)
    }
    light(0xffebd6,2.2,3,6,5)
    light(0x38baff,2.8,-5,3,-4)
    light(0xff693b,2.6,5,3,-4)
    window.bake=async f=>{
      const rig=createFighter(f.id,undefined,{natural:true})
      if(!await rig.ready)throw Error(f.id)
      // Portraits and board tokens occupy a consistent cell at every fight height.
      if(f.id==='joe-rogan')rig.root.scale.y=1
      scene.add(rig.root)
      const view=(w,h,x,y,scale)=>{
        camera.position.set(x,y,10)
        camera.left=-scale*w/h/2;camera.right=-camera.left
        camera.top=scale/2;camera.bottom=-scale/2
        camera.updateProjectionMatrix()
        render.setSize(w,h)
      }
      const pose=([action,progress,t=.1,y=0])=>{
        // Sample one complete stride even for skaters with a slower cadence.
        const stridePhase=action==='walk'?progress*2*Math.PI:undefined
        rig.update({action,progress,dir:1,y,kind:f.move.kind,duration:40,impact:10,stridePhase},t)
        // A misplaced color in a cross-section can project geometry across the stage.
        const bounds=new T.Box3().setFromObject(rig.root,true)
        const extent=bounds.getSize(new T.Vector3())
        if(!(extent.x<5 && extent.y<5 && extent.z<3))throw Error(`Invalid mesh bounds for ${f.id} (${action}): ${extent.toArray()}`)
        render.render(scene,camera)
      }
      const sheet=document.createElement('canvas')
      const g=sheet.getContext('2d')
      const dim=352
      sheet.width=dim*4;sheet.height=dim*6
      view(dim,dim,.185,1.52,3.93)
      const frames=[['idle',0],['idle',0,.64],['punch',.34],['win',1],
        ...[0,1,2,3].map(i=>['walk',i/4,.143*i]),['hit',.22],['idle',.5,.1,1],['kick',.4],['block',.5],
        ['punch',.13],['punch',.23],['punch',.64],['kick',.18],
        ['kick',.57],['kick',.75],['special',.13],['special',.25],
        ['special',.47],['special',.68],['ko',.28],['ko',.95]]
      // Retain the first twelve tiles for the community sample sheets.
      frames.forEach((frame,i)=>{
        // Leave space for the full horizontal reach of kicks and knockdowns.
        if(i===16)view(dim,dim,.185,1.52,4.65)
        pose(frame)
        g.drawImage(render.domElement,i%4*dim,Math.floor(i/4)*dim)
      })
      // Reject a clipped frame before it can overwrite a working sheet.
      const pixels=g.getImageData(0,0,sheet.width,sheet.height).data
      for(let i=0;i<frames.length;i++){
        const x=i%4*dim,y=Math.floor(i/4)*dim
        const solid=(dx,dy)=>pixels[4*((y+dy)*sheet.width+x+dx)+3]>100
        for(let n=0;n<dim;n++){
          if(solid(n,1)||solid(1,n)||solid(n,dim-2)||solid(dim-2,n))
            throw Error('Clipped pose '+f.id+' at tile '+i)
        }
      }
      scene.remove(rig.root);rig.dispose?.()
      return sheet.toDataURL('image/webp',.88)
    }
  })
  const filter=process.argv.slice(2)
  for(const f of roster){
    if(filter.length&&!filter.includes(f.id))continue
    const sheet=await p.evaluate(f=>window.bake(f),f)
    const write=(path,url)=>writeFileSync('public'+path,Buffer.from(url.split(',')[1],'base64'))
    write('/poses/'+f.id+'.webp',sheet)
    console.log(f.id)
  }
}finally{
  await browser.close()
  http.close()
}
