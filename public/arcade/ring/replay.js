// Keep the last six seconds of ring poses on this client. No video buffer,
// network rewind or second simulation. Renderers only read these snapshots.
const frames=360
export class FinishReplay {
  constructor(){
    this.tape=[]
    this.write=0
    this.playing=false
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
    if(!this.paused){
      // Hold the apex and impact, return to full speed for the referee's count.
      const slow=!reduce&&(frame.players.some(p=>p.action==='toss'||p.action==='dive')||
        frame.effects.some(e=>e.style==='hit'&&e.word&&e.life<.19))
      this.position+=Math.min(.1,seconds)*60*(slow?.43:1)
    }
    return Object.assign(this.state,frame)
  }
}
