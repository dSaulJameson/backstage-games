// Original one-shots, rendered lazily into a small bank of mono samples.
// Layering happens once per cue, never once per pellet or simulation tick.
const hz=24000,tau=2*Math.PI
const kit={
  // decay, low sweep, noise cutoff, slide release, level
  pistol: [.17,245,4400,.076,.56],
  rifle:  [.24,176,7500,.062,.66],
  smg:    [.098,292,5900,.039,.43],
  scatter:[.39,142,3100,.215,.76]
}
function render(ac,id){
  const gun=Object.hasOwn(kit,id)?kit[id]:null
  const length=gun?gun[0]+.14:({dash:.23,wall:.19,hit:.15,pickup:.32,down:.61,pulse:.63,zone:.58,throw:.32,fuse:.115,blast:1.07})[id]
  const buffer=ac.createBuffer(1,Math.ceil(hz*length),hz)
  const data=buffer.getChannelData(0)
  let seed=73
  function layer(start,duration,from,to,peak,attack=.001,noise=false){
    const offset=Math.round(start*hz),end=Math.min(data.length-offset,Math.ceil(duration*hz))
    let phase=0,lp=0
    const slide=Math.log(to/from)
    for(let i=0;i<end;i++){
      const t=i/hz,u=i/end,f=from*Math.exp(slide*u)
      const env=Math.min(1,t/attack)*(1-u)**3
      let value
      if(noise){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        lp+=(seed/2147483648-1-lp)*Math.min(1,5*f/hz)
        value=lp
      }else{
        phase+=tau*f/hz
        value=Math.sin(phase)+.21*Math.sin(phase*2)+.09*Math.sin(phase*3)
      }
      data[i+offset]+=peak*env*value
    }
  }
  const air=(start,length,from,to,level,attack)=>layer(start,length,from,to,level,attack,true)
  if(gun){
    const [duration,bass,cut,release]=gun
    // A short snap, pitched body and low report in the same envelope,
    // followed by the mechanical return and a quieter slap off the facades.
    air(0,.043,9400,1700,1.14)
    air(.002,duration,cut,300,.94)
    layer(.001,.063,bass*1.9,bass*.43,.66)
    layer(.009,duration,bass*.69,43,.57,.004)
    if(id==='scatter')for(const d of [.009,.021,.032])air(d,.16,6700,700,.67)
    air(release,.038,5900,2400,.37)
    layer(release,.034,1175,674,.1)
    air(.072,duration,1940,360,.34,.009)
    air(.126,duration*.68,1170,190,.19,.01)
  }else if(id==='wall'){
    air(0,.047,7100,1300,.69)
    layer(.003,.15,2450,610,.29)
    layer(.012,.176,3060,920,.14)
  }else if(id==='hit'){
    air(0,.076,3900,270,.91)
    layer(0,.14,205,47,.88)
    layer(0,.043,1150,630,.21)
  }else if(id==='dash'){
    air(0,.23,460,6300,.83,.061)
    layer(.012,.17,101,342,.36,.032)
    air(.063,.16,3400,360,.57)
  }else if(id==='pickup'){
    for(const [i,f] of [784,1175,1568].entries())layer(i*.053,.21,f,f*1.006,.42,.004)
  }else if(id==='down'){
    air(0,.44,5700,240,.76)
    layer(0,.56,181,31,.92)
    for(const [i,f] of [880,660,440].entries())layer(i*.084,.36,f,f*.977,.39,.004)
  }else if(id==='pulse'){
    layer(0,.28,82,650,.69,.045)
    layer(.062,.53,220,32,1)
    air(.073,.54,7100,180,.89,.012)
    for(const [i,f] of [440,660,880,1320].entries())layer(.064+i*.023,.46,f,f*1.41,.22)
  }else if(id==='throw'){
    air(0,.082,8800,1400,.67)
    layer(.018,.083,1530,960,.29)
    air(.04,.28,2300,270,.75,.062)
  }else if(id==='fuse'){
    layer(0,.11,1150,1440,.62,.003)
    layer(0,.08,2300,2880,.21,.002)
  }else if(id==='blast'){
    air(0,.13,10900,280,.98)
    layer(.006,.46,154,26,1.25)
    air(.018,.91,3100,68,1.29)
    layer(.056,.81,69,23,.58,.04)
    for(let i=0;i<6;i++)air(.12+.047*i,.26,5200-i*470,180,.24)
  }else if(id==='zone'){
    // Two descending minor seconds identify the closing zone over the music.
    for(const delay of [0,.27]){
      layer(delay,.28,740,698,.47,.007)
      layer(delay,.28,370,349,.33,.007)
    }
  }
  for(let i=0;i<data.length;i++)data[i]=Math.tanh(data[i]*1.28)
  return buffer
}

const levels={throw:.45,fuse:.43,blast:.94,gun:1,wall:.32,hit:.46,down:.65,dash:.39,pulse:.59,pickup:.39,zone:.37}
const delay={throw:.18,fuse:.095,blast:.075,gun:.036,wall:.055,hit:.044,down:.12,dash:.085,pulse:.12,pickup:.068,zone:1.2}
export function createRoyaleAudio(ac){
  const bank=new Map(),active=new Set(),last=new Map()
  const bus=ac.createGain(),limit=ac.createDynamicsCompressor()
  bus.gain.value=.71
  limit.threshold.value=-8
  limit.knee.value=7
  limit.ratio.value=7
  limit.attack.value=.002
  limit.release.value=.1
  bus.connect(limit).connect(ac.destination)
  let serial=0
  function play(events,listener,me){
    const now=ac.currentTime
    // Reserve headroom for personal cues and alarms when many actors fire
    // at once. Zone warnings are always audible, regardless of world position.
    let admitted=0
    for(const e of events){
      const kind=e.type
      if(!Object.hasOwn(levels,kind))continue
      const alarm=kind==='zone',own=e.index===me&&me!=null
      const dx=alarm||!listener||!Number.isFinite(e.x)?0:e.x-listener.x
      const dy=alarm||!listener||!Number.isFinite(e.y)?0:e.y-listener.y
      const range=Math.hypot(dx,dy)/650
      if(!Number.isFinite(range)||range>1.22&&!own)continue
      const important=alarm||own||kind==='down'||kind==='pulse'||kind==='blast'||kind==='fuse'
      if(active.size>=(important?22:15)||admitted>=(important?9:5))continue
      const key=kind+(alarm||kind==='wall'?'':e.index)
      if(now-(last.get(key)??-Infinity)<delay[kind])continue
      last.set(key,now)
      admitted++
      const id=kind==='gun'?(Object.hasOwn(kit,e.weapon)?e.weapon:'pistol'):kind
      if(!bank.has(id))bank.set(id,render(ac,id))
      const source=ac.createBufferSource(),level=ac.createGain()
      source.buffer=bank.get(id)
      if(kind==='gun'||kind==='wall'||kind==='hit'){
        source.playbackRate.value=1+.053*Math.sin(++serial*2.39)
      }
      const depth=Math.min(1,range)
      level.gain.value=(kit[id]?.[4]??levels[kind])*(own?1:.91)/(1+4.4*range*range)
      source.connect(level)
      let output=level
      if(depth>.24){
        const filter=ac.createBiquadFilter()
        filter.frequency.value=8700-7180*depth
        filter.Q.value=.55
        output=output.connect(filter)
      }
      if(ac.createStereoPanner&&dx){
        const pan=ac.createStereoPanner()
        pan.pan.value=Math.max(-.93,Math.min(.93,dx/445))
        output=output.connect(pan)
      }
      output.connect(bus)
      active.add(source)
      source.onended=()=>{active.delete(source);source.disconnect();output.disconnect()}
      source.start(now+depth*.022)
    }
  }
  function stop(){
    for(const source of active)source.stop()
    active.clear()
    last.clear()
    bus.disconnect()
    limit.disconnect()
  }
  return {play,stop}
}
