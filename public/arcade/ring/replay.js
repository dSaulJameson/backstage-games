// Keep the last six seconds of ring poses on this client. No video buffer,
// network rewind or second simulation. Renderers only read these snapshots.
const frames=360
// Keep one object per camera. Copy into it rather than advancing the simulation
// from requestAnimationFrame. The live view and slow motion share the sampler.
const continuous=['x','z','elapsed','stride','travelX','travelZ','drive','trail','cool','counter']
function sample(view,a,b,u){
  view.t=a.t
  view.tick=a.tick
  view.replay=a.replay
  view.players??=a.players.map(()=>({}))
  view.effects=a.effects
  if(b&&u){
    view.t+=(b.t-a.t)*u
    view.effects=a.effects.map(e=>({...e,life:e.life+view.t-a.t}))
  }
  for(const p of a.players){
    const out=view.players[p.index],next=b?.players[p.index]
    // Clear fields that might be absent again after a backwards seek.
    for(const key of Object.keys(out))if(!(key in p))delete out[key]
    Object.assign(out,p)
    if(!next||!u)continue
    if(next.action===p.action){
      for(const key of continuous)out[key]+=u*(next[key]-p[key])
    }else{
      // Don't mix contact states (a cover or lift relocates both players).
      out.elapsed+=view.t-a.t
    }
  }
  return view
}
export class FinishReplay {
  constructor(){
    this.tape=[]
    this.write=0
    this.playing=false
    this.liveView={}
  }
  record(s,events){
    this.tape[this.write]={
      t:s.t,tick:s.tick,players:s.players.map(p=>({...p,ai:undefined})),
      effects:s.effects.map(e=>({...e})),events:events.slice(),replay:true
    }
    this.write=(this.write+1)%frames
  }
  at(i){
    const oldest=this.tape.length===frames?this.write:0
    return this.tape[(oldest+i)%frames]
  }
  live(now){
    const n=this.tape.length
    if(!n)return
    const end=this.at(n-1).tick
    const wanted=end-1.5
    // Follow the display clock across bunched WebSocket packets. Gradually
    // restore a small cushion after jitter, never predict an unconfirmed hit.
    const dt=(now-this.stamp)*.06
    this.stamp=now
    if(!(dt>=0)||dt>6||end-this.cursor>7)this.cursor=wanted
    else{
      const error=wanted-(this.cursor+dt)
      this.cursor+=dt*Math.max(.8,Math.min(1.25,1+error*.085))
    }
    this.cursor=Math.max(end-n+1,Math.min(end,this.cursor))
    const pos=n-1-(end-this.cursor),i=Math.floor(pos)
    const view=sample(this.liveView,this.at(i),i<n-1?this.at(i+1):null,pos-i)
    view.replay=false
    return view
  }
  start(){
    this.playing=true
    this.position=0
    this.previous=-1
    this.state={}
    this.paused=false
  }
  seek(i){
    this.paused=true
    this.position=Math.max(0,Math.min(i,this.tape.length-1))
    this.previous=this.position
    this.state={}
  }
  advance(seconds,sound,reduce){
    const i=Math.floor(this.position)
    if(i>=this.tape.length){this.playing=false;return}
    const frame=this.at(i)
    for(let j=this.previous+1;j<=i;j++){
      const events=this.at(j).events
      if(events.length)sound(events)
    }
    this.previous=i
    const fraction=this.position-i
    if(!this.paused){
      // Hold the apex and impact, return to full speed for the referee's count.
      const slow=!reduce&&(frame.players.some(p=>p.action==='toss'||p.action==='dive')||
        frame.effects.some(e=>e.style==='hit'&&e.word&&e.life<.19))
      this.position+=Math.min(.1,seconds)*60*(slow?.43:1)
    }
    return sample(this.state,frame,i+1<this.tape.length?this.at(i+1):null,fraction)
  }
}
