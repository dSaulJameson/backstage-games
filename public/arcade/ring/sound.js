// All voices are synthesized locally. The ropes, canvas and steel bell each
// have their own resonant modes. Reuse the samples across a whole match.
const rate=24000,tau=Math.PI*2
function randomSequence(){
  let seed=1973
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

// A section of the stands. Feed a noisy glottal source into three broad
// vowel resonances, then scatter individual calls and handclaps across it.
// Play two sections at different offsets and speeds for stereo separation.
function stands(ac){
  const random=randomSequence()
  const hz=12000,n=hz*4,buffer=ac.createBuffer(1,n,hz),data=buffer.getChannelData(0)
  function voice(pitch,width,gain){
    const r=Math.exp(-Math.PI*width/hz),a=2*r*Math.cos(tau*pitch/hz),b=r*r
    let x=0,y=0
    const scale=gain*Math.sqrt(1-r)*Math.sin(tau*pitch/hz)
    for(let i=0;i<n;i++){
      const next=a*x-b*y+scale*(random()*2-1)
      y=x;x=next
      data[i]+=next
    }
  }
  voice(409,180,.31)
  voice(763,210,.23)
  voice(1290,355,.12)
  for(let k=0;k<19;k++){
    const offset=Math.floor(random()*n),size=Math.floor(hz*(.28+.76*random()))
    const pitch=248+random()*330,sweep=60+random()*220
    let phase=0
    for(let j=0;j<size;j++){
      const shape=4*j*(size-j)/(size*size)
      phase+=tau/hz*(pitch+shape*sweep+random()*34)
      data[(offset+j)%n]+=.041*shape*(Math.sin(phase)+.39*Math.sin(2*phase))
    }
  }
  for(let i=0;i<148;i++){
    const start=Math.floor(random()*n),level=.05+.16*random()
    let lp=0
    for(let j=0;j<460;j++){
      lp+=.72*(random()*2-1-lp)
      const drop=1-j/460
      data[(start+j)%n]+=level*lp*drop*drop*drop
    }
  }
  for(let i=0;i<n;i++)data[i]*=Math.min(1,i/170,(n-1-i)/170)
  return buffer
}

function sample(ac,id){
  // The crowd's formants are below 2 kHz. A lower rate keeps the initial
  // chorus synthesis small even on a phone.
  const hz=id==='roar'?8000:rate
  const length={bell:1.8,slam:.79,hit:.28,swish:.53,rope:.33,slap:.47,
    cover:.32,bonus:.23,escape:.54,whistle:.79,roar:1.23}[id]
  const buffer=ac.createBuffer(1,Math.ceil(hz*length),hz)
  const data=buffer.getChannelData(0),random=randomSequence()
  function layer(delay,duration,from,to,level,attack,air){
    const start=Math.round(delay*hz),end=Math.min(data.length-start,Math.ceil(duration*hz))
    const step=(to/from)**(1/end)
    let f=from,t=0,lp=0,body=0
    for(let j=0;j<end;j++,f*=step){
      const env=Math.min(1,j/(attack*hz))*(1-j/end)**2
      if(air){
        lp+=Math.min(.92,f*5/hz)*(random()*2-1-lp)
        body+=Math.min(.26,f/hz)*(lp-body)
        data[start+j]+=env*level*(lp-body)
      }else{
        t+=tau*f/hz
        data[start+j]+=env*level*Math.sin(t)
      }
    }
  }
  const tone=(start,duration,from,to,level,attack=.001)=>layer(start,duration,from,to,level,attack,false)
  const air=(start,duration,from,to,level,attack=.001)=>layer(start,duration,from,to,level,attack,true)
  if(id==='bell'){
    // Pairs of nearly coincident partials beat together as the bell decays.
    air(0,.054,8100,1200,.44)
    for(const [f,amp,time] of [[712,.32,1.8],[719,.19,1.72],[1159,.13,1.23],
      [1597,.16,1.47],[1605,.08,.91],[2380,.086,.77],[3481,.058,.34]]){
      tone(0,time,f,f*.999,amp,.002)
    }
  }else if(id==='hit'){
    air(0,.073,6600,1100,.76)
    air(.009,.152,2100,480,.98)
    tone(.001,.158,233,58,.56)
    tone(.011,.23,124,55,.31)
  }else if(id==='slam'||id==='slap'||id==='cover'){
    // A referee's palm, the soft landing of a cover, and two bodies hitting
    // the ring share a wooden platform but excite it at different scales.
    const heavy=id==='slam',slap=id==='slap'
    air(0,.071,slap?8500:4900,920,slap?1.21:.65)
    air(.006,.135,2410,512,.91)
    tone(0,.099,slap?610:225,slap?347:83,slap?.19:.32)
    tone(.004,.23,158,87,slap?.14:.59)
    tone(.022,.28,91,69,slap?.13:.22)
    if(heavy){
      air(.025,.42,1230,210,1.29,.009)
      tone(.021,.68,78,39,.71,.018)
      tone(.048,.47,119,68,.29,.026)
      for(const d of [.07,.107,.181,.247]){
        air(d,.13,4600,920,.36)
        tone(d,.23,381,292,.06)
      }
    }else if(slap){
      air(.012,.095,6040,710,.96)
      tone(.016,.32,277,177,.14)
    }
  }else if(id==='rope'){
    tone(0,.24,171,69,.38)
    tone(.021,.3,432,192,.11)
    air(.008,.29,1740,466,.9,.009)
  }else if(id==='swish'||id==='escape'){
    air(0,.49,320,3750,.92,.19)
    air(.11,.39,4100,310,.84,.073)
    tone(.02,.42,72,217,.17,.16)
    if(id==='escape')tone(0,.28,238,61,.71)
  }else if(id==='bonus'){
    tone(0,.14,740,738,.33,.006)
    tone(.045,.182,1109,1107,.25,.006)
  }else if(id==='roar'){
    // A staggered mass exclamation for the count and the instant of impact.
    // The upper partials crest together, then individual voices fall away.
    for(let i=0;i<24;i++){
      const f=150+random()*199
      const start=random()*.16,span=.38+.66*random()
      const end=f*(1+random()*.83)
      tone(start,span,f,end,.066,.14)
      tone(start,span,f*2,end*2,.077,.13)
      tone(start,span,f*3,end*3,.05,.125)
    }
  }else if(id==='whistle'){
    tone(0,.29,1350,1910,.21,.13)
    tone(.106,.62,1850,1672,.12,.083)
    air(0,.73,3300,1620,.18,.12)
  }
  for(let i=0;i<data.length;i++)data[i]=Math.tanh(1.24*data[i])
  return buffer
}

// Keep one small sample bank per live AudioContext across rematches.
const banks=new WeakMap()
export function createRingAudio(ac){
  const bank=banks.get(ac)??new Map(),active=new Set(),crowd=[]
  banks.set(ac,bank)
  const bus=ac.createGain(),ceiling=ac.createWaveShaper(),output=ac.createGain()
  // Bound even two simultaneous slams, a crowd swell and a final bell.
  // Leave headroom for the independent music track.
  ceiling.curve=Float32Array.from({length:2049},(_,i)=>Math.tanh((i-1024)/595))
  bus.gain.value=.77
  output.gain.value=.7
  bus.connect(ceiling).connect(output).connect(ac.destination)
  const hall=ac.createGain(),wood=ac.createBiquadFilter()
  wood.frequency.value=2900
  hall.connect(wood)
  for(const [seconds,level] of [[.048,.19],[.094,.137],[.157,.088],[.232,.045]]){
    const delay=ac.createDelay(.3),wet=ac.createGain()
    delay.delayTime.value=seconds
    wet.gain.value=level
    wood.connect(delay).connect(wet).connect(bus)
  }
  let serial=0,stopped=false,lastCheer=-Infinity,lastCount=0
  function cue(id,when,level,pan=0,speed=1,offset=0){
    if(!bank.has(id))bank.set(id,id==='stands'?stands(ac):sample(ac,id))
    const source=ac.createBufferSource(),gain=ac.createGain()
    source.buffer=bank.get(id)
    source.loop=id==='stands'
    source.playbackRate.value=speed
    gain.gain.value=level
    let output=source.connect(gain)
    if(pan&&ac.createStereoPanner){
      const panner=ac.createStereoPanner()
      panner.pan.value=pan
      output=output.connect(panner)
    }
    output.connect(bus)
    if(!source.loop)output.connect(hall)
    active.add(source)
    source.onended=()=>{source.disconnect();output.disconnect();active.delete(source)}
    source.start(when,offset)
    return {source,volume:gain.gain}
  }
  function cheer(t,strength,duration){
    if(t-lastCheer<.09&&strength<.57)return
    lastCheer=t
    for(const {volume} of crowd){
      // The same timeline is used by a live AudioContext or an offline
      // trailer. Future events must not rely on JS timers or source counts.
      volume.cancelScheduledValues(t)
      volume.setTargetAtTime(strength,t,.098)
      volume.setTargetAtTime(.103,t+.23,duration*.32)
    }
    if(strength>.28)cue('roar',t+.038,.65*strength,serial%2?.23:-.23,.98+.16*Math.sin(serial))
    if(strength>.54)cue('whistle',t+.21,.18,serial%2?.79:-.8,.94+.12*Math.sin(serial))
  }
  function play(events,when=ac.currentTime){
    if(stopped||!events.length)return
    const t=Math.max(when,ac.currentTime)
    if(!crowd.length){
      for(const side of [-1,1]){
        const section=cue('stands',t,0,side*.92,1+side*.029,side<0?0:1.8)
        section.volume.setTargetAtTime(.103,t,.07)
        crowd.push(section)
      }
      lastCount=0
    }
    for(const e of events){
      const pan=Number.isFinite(e.x)?Math.max(-.68,Math.min(.68,(e.x-640)/744)):0
      const speed=1+.055*Math.sin(++serial*2.39)
      switch(e.type){
        case 'bell':
          cue('bell',t,.48)
          cheer(t+.03,.39,1.84)
          break
        case 'hit':
          cue('hit',t,.64,pan,speed)
          break
        case 'jump':
          cue(e.style==='rebound'?'rope':'swish',t,.67,pan,speed)
          if(e.style!=='rebound')cheer(t,.29,.72)
          break
        case 'slam':
          cue('slam',t,.87,pan,speed)
          cheer(t+.024,e.word==='FINISHER!'?.8:.61,1.48)
          break
        case 'escape':
          cue('escape',t,.65,pan,speed)
          cheer(t,.58,1.41)
          break
        case 'bonus':
          cue('bonus',t,.34,pan)
          break
        case 'pin':case 'ko':{
          if(e.style==='pin'||e.word==='COVER!'){
            cue('cover',t,.54,pan)
            lastCount=0
            break
          }
          const count=e.type==='ko'?3:Number(e.word)||lastCount+1
          lastCount=count
          cue('slap',t,.68,pan,1.08-count*.051)
          cheer(t,.19+.12*count,.72)
          break
        }
        case 'win':
          for(const i of [0,1,2])cue('bell',t+.09+i*.183,.46,0,1-.006*i)
          cheer(t,.82,3)
          for(const {source,volume} of crowd){
            volume.setTargetAtTime(0,t+2,.32)
            source.stop(t+4)
          }
          crowd.length=0
          break
      }
    }
  }
  function stop(){
    if(stopped)return
    stopped=true
    for(const source of active)source.stop()
    active.clear()
    crowd.length=0
    bus.disconnect()
    output.disconnect()
  }
  return {play,stop}
}
