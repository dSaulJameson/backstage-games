// Original synthesized fight audio. No downloaded samples or audio timers.
export function createEffects(context) {
  const bus=context.createGain(), compressor=context.createDynamicsCompressor()
  const output=context.createGain(), echo=context.createDelay(.2)
  const room=context.createBiquadFilter(), wet=context.createGain()
  compressor.threshold.value=-15
  compressor.knee.value=10
  compressor.ratio.value=5
  compressor.attack.value=.003
  compressor.release.value=.12
  bus.connect(compressor).connect(output).connect(context.destination)
  echo.delayTime.value=.083
  room.type='bandpass'
  room.frequency.value=1080
  room.Q.value=.5
  wet.gain.value=.15
  bus.connect(echo).connect(room).connect(wet).connect(compressor)
  const air=context.createBuffer(1,Math.ceil(context.sampleRate*2),context.sampleRate)
  const samples=air.getChannelData(0)
  for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1
  let volume=1, voices=0, previousState=null

  function setVolume(level) {
    volume=Number.isFinite(level)?Math.max(0,Math.min(1,level)):0
    output.gain.setTargetAtTime(volume,context.currentTime,.008)
  }

  // A layer is either a pitched oscillator or noise through a moving band.
  // Layers share the event clock and pan so rapid exchanges stay localized.
  function sound(x,when) {
    const pan=Math.max(-.62,Math.min(.62,(x-640)/960))
    const pitch=.96+Math.random()*.08
    function layer(type,from,to,length,level,delay=0,attack=.003,q=.8) {
      if(voices>=64) return
      const start=when+delay, end=start+length
      const gain=context.createGain(), position=context.createStereoPanner()
      position.pan.value=pan
      gain.connect(position).connect(bus)
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(level,start+attack)
      gain.gain.exponentialRampToValueAtTime(.0001,end)
      let source, frequency
      if(type==='noise') {
        source=context.createBufferSource()
        source.buffer=air
        const filter=context.createBiquadFilter()
        filter.type='bandpass'
        filter.Q.value=q
        source.connect(filter).connect(gain)
        frequency=filter.frequency
      } else {
        source=context.createOscillator()
        source.type=type
        source.connect(gain)
        frequency=source.frequency
      }
      frequency.setValueAtTime(from*pitch,start)
      frequency.exponentialRampToValueAtTime(to*pitch,start+length*.71)
      voices++
      source.onended=()=>{ voices--; position.disconnect() }
      if(type==='noise') source.start(start,Math.random()*(2-length))
      else source.start(start)
      source.stop(end)
    }
    const noise=(...a)=>layer('noise',...a)
    const tone=(...a)=>layer('sine',...a)
    const reed=(...a)=>layer('triangle',...a)
    function thump(amount,delay=0) {
      tone(156,41,.27,amount,delay)
      noise(390,95,.19,amount*.85,delay)
    }
    function bell(base,delay=0) {
      for(const multiplier of [1,1.49,2.71,4.16])
        tone(base*multiplier,base*multiplier*.99,1.05/multiplier,.12/multiplier,delay)
      noise(5400,1300,.08,.21,delay)
    }
    function crowd(strength) {
      // A swelling bed of voices, two distant calls and scattered claps.
      noise(390,615,1.92,.38*strength,.025,.26,.55)
      noise(990,1540,1.62,.26*strength,.025,.22,1.9)
      noise(2800,1440,1.71,.13*strength,.12,.32)
      reed(551,1030,.63,.037*strength,.09,.14)
      tone(1100,1650,.68,.021*strength,.28,.2)
      for(let i=0;i<7;i++) noise(1950,810,.092,.16*strength,.16+i*.11+Math.random()*.07)
    }
    function impact(strike) {
      const punch=strike==='punch', kick=strike==='kick'
      thump(punch?.3:kick?.43:.47)
      noise(punch?4800:3100,680,punch?.092:.15,.48,0,.001)
      reed(punch?382:241,57,punch?.084:.14,.19)
      noise(1610,430,.14,punch?.23:.35,.017)
      if(!punch) tone(83,35,.37,.19,.014)
      if(!punch && !kick) noise(6800,250,.34,.33,.012)
    }
    function special(fighter,kind) {
      const release=.125
      noise(320,4600,.24,.27,0,.107,1.4)
      reed(130,625,.175,.085,0,.11)
      thump(.24,release)
      switch(kind) {
        case 'slam':
          tone(98,29,.63,.32,release)
          noise(2440,120,.61,.55,release)
          noise(1030,220,.34,.29,.24)
          break
        case 'dash':
          noise(4100,145,.47,.49,release,.035)
          reed(410,64,.31,.1,release)
          break
        case 'counter':
          bell(659,.035)
          noise(770,225,.4,.2)
          break
        case 'stun':
          for(let i=0;i<3;i++) reed(810-i*130,190+i*100,.25,.065,release+i*.063)
          break
        case 'drain':
          for(let i=0;i<3;i++) noise(170,1050+i*340,.37,.22,release+i*.059,.128,3)
          reed(75,318,.4,.08,release,.17)
          break
        default:
          noise(5100,190,.32,.32,release)
          tone(525,62,.21,.107,release)
      }
      switch(fighter) {
        case 'matt-mccusker':
          for(const [i,hz] of [432,648,864].entries()) {
            tone(hz*.97,hz,.28,.108,.13+i*.093,.028)
            noise(1700,2550,.12,.046,.13+i*.093,.02)
          }
          break
        case 'jared-freid': case 'krystyna-hutchinson':
          bell(988,.16)
          bell(1319,.245)
          break
        case 'ian-fidance': case 'mike-finoia':
          for(const hz of [293,370,440]) {
            reed(hz,hz*1.07,.16,.062,.12,.02)
            reed(hz*1.5,hz*1.45,.26,.068,.28,.02)
          }
          break
        case 'james-donald-forbes-mccann': case 'jamar-neighbors':
          noise(950,5100,.65,.26,.14,.095)
          reed(162,141,.43,.09,.16,.06)
          break
        case 'brendan-schaub':
          reed(57,183,.31,.19,.08,.03)
          noise(560,86,.27,.33,.36)
          break
        case 'kevin-ryan': case 'sam-tripoli': case 'nina-kharoufeh':
          bell(fighter==='nina-kharoufeh'?880:584,.12)
          noise(4700,1000,.15,.27,.12)
          break
        case 'christine-evans': case 'josie-marcellino':
          for(let i=0;i<8;i++)noise(480+i*220,6000,.16,.14,.1+i*.04)
          break
        case 'big-jay-oakerson':
          for(let i=0;i<7;i++) {
            const f=1430+Math.random()*2250
            tone(f,f*.94,.156,.064,.04+i*.039)
            noise(f,6100,.066,.15,.04+i*.039)
          }
          break
        case 'dan-soder':
          for(const d of [.14,.33]) {
            reed(442,141,.177,.109,d,.021)
            noise(1080,520,.167,.36,d,.02,3.5)
            reed(810,265,.145,.076,d,.022)
          }
          break
        case 'dru-montana': case 'michael-ridley':
          for(const d of [.14,.245]) {
            reed(233,72,.235,.14,d,.018)
            noise(835,252,.18,.26,d,.018,4.7)
          }
          break
        case 'luis-j-gomez':
          for(let i=0;i<9;i++) noise(7300,4400,.065,.25,.106+i*.031,.002,1.7)
          break
        case 'tim-dillon': case 'brendan-sagalow':
          bell(1090,.125)
          bell(1445,.22)
          break
        case 'devan-costa':
          for(let i=0;i<3;i++) tone(236,67,.18,.31-i*.065,.13+i*.147)
          noise(3200,1810,.29,.22,.12,.02,7)
          break
        case 'mike-rainey': case 'crack-amico': case 'josh-adam-meyers':
          for(const d of [.13,.255,.37]) {
            tone(109,45,.22,.24,d)
            noise(370,3900,.11,.23,d+.04,.025,2)
          }
          break
        case 'shane-gillis':
          for(let i=0;i<5;i++) tone(195+i*31,487+i*49,.13,.09,.11+i*.06,.026)
          break
        case 'ben-avery':
          noise(190,4700,.4,.19,.05,.14,6)
          tone(180,49,.47,.14,.075)
          break
        case 'naim-ali':
          noise(5900,1250,.109,.61,.136,.001)
          noise(1900,650,.185,.25,.16)
          break
      }
    }
    return {noise,tone,reed,thump,bell,crowd,impact,special}
  }

  function update(state,previous,byId) {
    const last=previousState && previousState.code===state.code ? previousState : previous
    previousState=state
    if(!volume || context.state==='closed' || context.state==='suspended') return
    const now=context.currentTime+.003
    const fresh=!last || last.code!==state.code || last.phase!==state.phase ||
      (state.phase==='fight' && state.intro>last.intro+.1)
    if(state.phase==='over' || state.phase==='between') {
      if(!fresh) return
      const fx=sound(640,now)
      if(state.time>0) {
        fx.impact('ko')
        fx.tone(92,28,.81,.35,.03)
        fx.noise(4200,175,.73,.37,.035)
      }
      fx.bell(state.draw?394:576,.121)
      fx.crowd(state.draw?.63:1)
      return
    }
    if(state.phase!=='fight') return
    if(fresh && state.intro>0) {
      const fx=sound(640,now)
      fx.thump(.34)
      fx.noise(1300,195,.44,.44,.012,.065)
      fx.bell(458,.085)
      fx.crowd(.48)
    }
    if(state.intro<=.4 && (fresh || last.intro>.4)) {
      const fx=sound(640,now)
      fx.thump(.42)
      fx.noise(3140,240,.4,.47)
      fx.bell(761)
      fx.bell(761,.126)
    }
    if(state.intro>0) return
    const prior=fresh?[]:last.effects
    for(const e of state.effects) {
      if(!['hit','ko','perfect','block','airJump'].includes(e.kind)) continue
      if(prior.some(old=>old.owner===e.owner && old.kind===e.kind && old.progress<=e.progress)) continue
      const fx=sound(e.x,now)
      if(e.kind==='hit') fx.impact(e.strike)
      else if(e.kind==='airJump') {
        fx.noise(780,4650,.19,.18,0,.026)
        fx.tone(280,670,.15,.066)
      }
      else if(e.kind==='block') {
        fx.noise(2230,560,.103,.38)
        fx.reed(213,128,.091,.16)
      } else if(e.kind==='perfect') {
        fx.bell(895)
        fx.tone(1380,1980,.21,.064,.044)
        fx.noise(3600,740,.25,.33)
      } else if(e.kind==='ko') {
        fx.thump(.36)
        fx.crowd(.65)
      }
    }
    for(const p of state.players) {
      const before=fresh?null:last.players.find(q=>q.id===p.id)
      const onset=p.action!==before?.action || p.progress<before.progress
      // Jay's cinematic suspends the move clock. Trigger the loose links,
      // crack and catch on crossed pose frames, even during network skips.
      if(p.fighter==='big-jay-oakerson'&&p.action==='special'&&p.duration===52){
        const from=onset?-1:before.frame
        const crosses=frame=>from<frame&&p.frame>=frame
        if(crosses(5)||crosses(31)){
          const grip=sound(p.x,now)
          for(const [i,f] of [2036,3977,2541].entries()){
            grip.tone(f,f*.98,.076,.049,i*.027)
            grip.noise(f,7900,.052,.132,i*.027,.002,2)
          }
        }
        if(crosses(13)){
          const swing=sound(p.x+p.dir*85,now)
          swing.noise(340,5210,.169,.58,0,.094,1.1)
          swing.noise(8400,475,.151,.26,.092,.004)
        }
        if(crosses(20)){
          const tip=sound(p.x+p.dir*240,now)
          const blocked=state.effects.some(e=>e.kind==='block'&&e.strike==='special'&&e.progress<.2)
          if(blocked||p.landed){
            tip.tone(blocked?1840:1098,855,.25,.104)
            tip.noise(4900,1370,.132,.36)
            if(p.landed)tip.thump(.4)
          }else tip.noise(2400,320,.23,.205,.004,.03)
        }
        if(crosses(39)){
          const catchFx=sound(p.x,now)
          catchFx.thump(.121)
          catchFx.tone(2436,2149,.092,.049,.014)
          catchFx.noise(3821,1207,.064,.125,.014)
        }
      }
      if(!onset && p.dash===before.dash && p.y===before.y && p.combo===before.combo) continue
      const fx=sound(p.x,now)
      if(onset && p.action==='special') fx.special(p.fighter,byId(p.fighter)?.move.kind)
      if(onset && p.action==='attack') fx.noise(2610,540,.133,.205,0,.041)
      if(onset && p.action==='kick') {
        fx.noise(3700,350,.244,.264,.022,.078)
        fx.reed(202,63,.157,.053,.045,.038)
      }
      if(p.dash && !before?.dash) {
        fx.noise(3200,340,.23,.32,0,.039)
        fx.noise(780,128,.14,.2,.021)
      }
      if(before?.y===600 && p.y<600 && p.vy<0 && p.action!=='hit') {
        fx.noise(447,2340,.229,.145,0,.038)
        fx.tone(116,268,.154,.058)
      }
      if(p.y===600 && before?.y<600) {
        fx.thump(.128)
        fx.noise(1330,395,.16,.118,.02)
      }
      if(p.combo>=3 && before?.combo!==p.combo) fx.crowd(.44)
    }
  }
  function preview(fighter) {
    if (volume && context.state === 'running')
      sound(580,context.currentTime+.003).special(fighter.id,fighter.move.kind)
  }
  return {update,setVolume,preview}
}
