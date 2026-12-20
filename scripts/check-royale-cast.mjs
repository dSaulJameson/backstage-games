// Headless contact sheets of the real field rig. Inspect the sheets for
// collar fit, faces, grips and proportion changes before shipping art.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createGameServer} from '../server.mjs'
import assert from 'node:assert/strict'

const roster=JSON.parse(readFileSync('roster.json'))
const {http}=createGameServer(roster,{revision:'c'.repeat(40)})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
  await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve))
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto('http://127.0.0.1:'+http.address().port+'/')
  const sheets=await page.evaluate(async roster=>{
    const base=document.querySelector('script[src$="/arcade/app.js"]').src
    const load=path=>import(new URL(path,base))
    const T=await load('../combat2/vendor/three.module.min.js')
    const {cast}=await load('royale/cast.js')
    const {graphics,preloadFaces}=await load('presentation.js')
    const {loadFieldPaint}=await load('../paint.js')
    const painted=!!document.querySelector('meta[name="paint-art"]')
    if(!painted)await preloadFaces(roster)
    const sheet=document.createElement('canvas'),g=graphics(sheet,roster),c=g.ctx
    const renderer=new T.WebGLRenderer({antialias:true})
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.1,1000)
    const people=cast(scene),focus={x:0,y:0,index:0,team:0}
    scene.add(new T.HemisphereLight(0xb9d7ff,0xdd91db,1.53))
    for(const [color,k,x,z] of [[0xffdbad,2.05,-5,4],[0x59baff,1.9,1,-3],[0xff547a,1.21,4,1]]){
      const light=new T.DirectionalLight(color,k)
      light.position.set(x,4,z)
      scene.add(light)
    }
    const shots=[],dim=164,cols=3,rows=6
    renderer.setSize(dim,dim)
    sheet.width=cols*dim*3;sheet.height=rows*(dim+21)
    for(const [i,f] of roster.entries()){
      if(painted&&!await loadFieldPaint(f.id))throw Error('Missing field art for '+f.id)
      const p={character:f.id,x:0,y:0,team:1,index:1,alive:true,aim:0,fire:0,load:0,
        vx:0,vy:0,walk:0,weapon:['smg','rifle','scatter','pistol'][i%4]}
      const s={players:[p],map:{blocks:[]},loot:[],fx:[],bullets:[],tick:130}
      const x=i%cols*dim*3,y=(Math.floor(i/cols)%rows)*(dim+21)
      if(x===0&&y===0){c.fillStyle='#0f1122';c.fillRect(0,0,sheet.width,sheet.height)}
      const angles=painted?[0,Math.PI/2,Math.PI]:[0,-.76,1.24]
      for(const [k,yaw] of angles.entries()){
        const d=painted?117:k===2?119:101
        focus.x=d*Math.cos(yaw);focus.y=d*Math.sin(yaw)
        if(painted&&k){
          s.tick+=6
          p.vx=200;p.x+=20;p.walk+=20
          focus.x+=p.x
        }
        if(!painted&&k===2){s.tick+=12;p.vx=295;p.vy=45;p.walk=i*11+16}
        camera.position.set(focus.x,k===2?77:73,focus.y)
        camera.fov=painted||k===2?54:33
        camera.updateProjectionMatrix()
        camera.lookAt(p.x,painted||k===2?44:71,0)
        people.update(s,focus,s.tick/60,camera,g.portrait)
        const actor=people.roster.get(1)
        if(!actor||!actor.handle.visible)throw Error('Missing actor or weapon for '+f.id)
        scene.background=new T.Color(k===1?0x322334:0x19253c)
        renderer.render(scene,camera)
        if(painted){
          if(!actor.art.root.visible||actor.rig?.root.visible)throw Error('Missing painted view '+k+' for '+f.id)
          c.drawImage(renderer.domElement,x+k*dim,y)
          continue
        }
        const {rig}=actor
        let face
        rig.root.traverse(o=>{if(o.material?.emissiveMap)face=o})
        const center=face?.getWorldPosition(new T.Vector3())
        if(!face?.visible||!(center.y>57&&center.y<96))throw Error('Check head for '+f.id)
        for(const hand of [rig.triggerHand,rig.foregripHand]){
          const point=rig.mount.worldToLocal(hand.getWorldPosition(new T.Vector3()))
          if(!(Math.hypot(point.y,point.z)<.09))throw Error('Grip off barrel for '+f.id)
        }
        c.drawImage(renderer.domElement,x+k*dim,y)
      }
      // Exercise the real interpolation and release poses at full speed.
      const {rig,art}=people.roster.get(1)
      let face
      rig?.root.traverse(o=>{if(o.material?.emissiveMap)face=o})
      for(let j=0;j<(painted?120:32);j++){
        s.tick+=3
        p.walk+=15
        p.aim=j*.19
        p.vx=Math.cos(p.aim)*300;p.vy=Math.sin(p.aim)*300
        p.throwCd=Math.max(0,45-j*3)
        p.fire=j===17?5:0
        p.load=j>18&&j<32?32-j:0
        if(painted){
          p.x+=p.vx/20;p.y+=p.vy/20
          focus.x=p.x-117;focus.y=p.y
          if(p.fire)p.lastShot=s.tick
          p.sprint=j>=55?32:0
          p.hurt=j===70?8:0
          if(j===17||j===70||j===106){
            p.impact={tick:s.tick,dx:Math.cos(p.aim),dy:Math.sin(p.aim),height:57,
              x:-7,y:3,power:j===17?19:41,armor:j===70?22:0}
          }
          if(j===106){p.alive=false;p.out=s.tick}
        }
        people.update(s,focus,s.tick/60,camera,g.portrait)
        if(painted){
          if(!art.root.visible||rig?.root.visible||!Number.isFinite(art.flash.getWorldPosition(new T.Vector3()).length()))
            throw Error('Invalid painted pose or muzzle for '+f.id+' at '+j)
          if(j>35&&j<68&&(!art.steps||art.steps.length!==2||
            art.steps.some(foot=>!Number.isFinite(foot.x+foot.z+foot.lift))))
            throw Error('Invalid moving foot for '+f.id+' at '+j)
          continue
        }
        rig.root.updateMatrixWorld(true)
        const h=face.getWorldPosition(new T.Vector3())
        if(!(h.y>55&&h.y<96&&Math.hypot(h.x,h.z)<35))throw Error('Head out of bounds for '+f.id+' at '+j)
        for(const hand of [rig.triggerHand,rig.foregripHand]){
          const v=hand.getWorldPosition(new T.Vector3())
          if(!Number.isFinite(v.length()))throw Error('Invalid grip for '+f.id)
        }
      }
      c.fillStyle='#fef4d9';c.font='bold 14px sans-serif';c.textAlign='center'
      c.fillText(f.name,x+1.5*dim,y+dim+16)
      if(i%(cols*rows)===cols*rows-1||i===roster.length-1)
        shots.push(sheet.toDataURL('image/jpeg',.95).split(',')[1])
    }
    people.dispose()
    renderer.dispose()
    return shots
  },roster)
  assert.deepEqual(errors,[])
  mkdirSync('.cache/arcade',{recursive:true})
  sheets.forEach((s,i)=>writeFileSync('.cache/arcade/royale-cast-'+(i+1)+'.jpg',Buffer.from(s,'base64')))
  console.log(roster.length+' comics checked in three views and in motion. Review .cache/arcade/royale-cast-*.jpg')
}finally{
  await browser.close()
  http.close()
}
