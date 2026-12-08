// Original 32-bar adaptive composition: one tonal centre, recurring motif, planned breathing room.
const hz = n => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[50,57,61,66],[47,54,57,62],[43,50,57,59],[45,52,59,61]];
const BASS = [38,35,31,33];
const MOTIF = [74,null,78,81,null,78,76,null,74,null,73,76,null,73,69,null];
export class Score {
  constructor(c, out, noise) {
    this.c=c; this.noise=noise; this.on=false; this.intensity=1; this.energy=1; this.step=0;
    this.bus=c.createGain(); this.bus.gain.value=0; this.bus.connect(out);
    this.delay=c.createDelay(1); this.fb=c.createGain(); this.wet=c.createGain();
    this.fb.gain.value=0.22; this.wet.gain.value=0.16;
    this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.wet); this.wet.connect(this.bus);
  }
  start(style='dusk') {
    this.style=style; this.bpm=style==='menu'?112:style==='storm'?134:132;
    this.delay.delayTime.value=60/this.bpm*0.75;
    const t=this.c.currentTime;
    clearTimeout(this.stopTimer);
    this.bus.gain.cancelScheduledValues(t); this.bus.gain.setValueAtTime(this.bus.gain.value,t);
    this.bus.gain.linearRampToValueAtTime(0.72,t+1.5);
    if(this.on)return;
    this.on=true; this.step=0; this.next=t+0.08;
    this.iv=setInterval(()=>this.tick(),25);
  }
  stop(fade=1) {
    if(!this.on)return;
    clearInterval(this.iv); this.on=false;
    const t=this.c.currentTime; this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value,t); this.bus.gain.linearRampToValueAtTime(0,t+fade);
  }
  tick() {
    const t=this.c.currentTime;
    if(this.c.state!=='running'){this.next=t+0.08;return;}
    // Backgrounded tabs skip stale events rather than dumping a backlog of notes.
    if(this.next<t-0.25)this.next=t+0.04;
    while(this.next<t+0.12){this.play(this.step++,this.next);this.next+=60/this.bpm/4;}
  }
  tone(note,t,dur,level,type='triangle',bright=1800,echo=false) {
    const c=this.c,o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();
    o.type=type; o.frequency.value=hz(note); f.type='lowpass';f.frequency.value=bright;f.Q.value=0.65;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+(dur>1?0.22:0.012));
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(f);f.connect(g);g.connect(this.bus);
    // Echo receives the shaped, attenuated note, never the full raw oscillator.
    if(echo)g.connect(this.delay);
    o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};
    o.start(t);o.stop(t+dur+0.02);
  }
  kick(t,level) {
    const c=this.c,o=c.createOscillator(),g=c.createGain();
    o.frequency.setValueAtTime(112,t);o.frequency.exponentialRampToValueAtTime(43,t+0.13);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+0.35);
    o.connect(g);g.connect(this.bus);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+0.38);
  }
  noiseHit(t,dur,level,freq,type='highpass') {
    const c=this.c,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    s.buffer=this.noise;f.type=type;f.frequency.value=freq;f.Q.value=0.6;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+0.003);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    s.connect(f);f.connect(g);g.connect(this.bus);
    s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};s.start(t,0.31);s.stop(t+dur+0.02);
  }
  play(step,t) {
    const s=step%16,bar=Math.floor(step/16)%32,ci=Math.floor(bar/2)%4,chord=CHORDS[ci],beat=60/this.bpm;
    this.energy+=(this.intensity-this.energy)*0.12;
    const racing=this.style!=='menu'&&this.energy>=1.5, peak=this.energy>=2.8;
    // Eight-bar statement, eight-bar build, four-bar vista, twelve-bar return.
    const vista=bar>=16&&bar<20;
    const drums=racing&&!vista, returnSection=bar>=20;
    this.section=vista?'vista':bar<8?'departure':bar<16?'pursuit':'return';
    if(s===0)chord.forEach((n,i)=>this.tone(n,t,beat*4.3,0.016,'triangle',1100+i*180,true));
    if(!racing||vista){
      if(s===0)this.tone(BASS[ci],t,beat*3.8,0.035,'sine',500);
      if(s===0||s===6||s===10)this.tone(chord[(bar+s/2)%4]+12,t,beat*1.5,0.027,'triangle',1800,true);
      if(this.style==='menu'&&bar%8<6){if(s===0||s===8)this.kick(t,0.085);if(s===4||s===12)this.noiseHit(t,0.07,0.035,2100,'bandpass');if(s%4===2)this.noiseHit(t,0.035,0.012,6800);}
      if(vista&&peak&&s===0)this.kick(t,0.16);
    }
    if(drums){
      if(s%4===0)this.kick(t,0.38);
      if(s===4||s===12){this.noiseHit(t,0.15,0.13,1700,'bandpass');this.tone(50,t,0.08,0.08,'triangle',1000);}
      if(s%4===2)this.noiseHit(t,0.05,0.035,6800);
      if(peak&&s%4===3)this.noiseHit(t,0.025,0.018,7400);
      if([0,3,6,8,11,14].includes(s))this.tone(BASS[ci]+(s===14?12:0),t,beat*0.48,0.115,'triangle',650);
      if((bar>=4||returnSection)&&s%2===0){
        const n=MOTIF[(s/2+(bar%2)*8)%16];
        if(n!==null)this.tone(n,t,beat*0.85,0.04,'triangle',peak?3200:1900,true);
      }
      if(peak&&returnSection&&s%2===1)this.tone(chord[(s>>1)%4]+12,t,beat*0.28,0.022,'triangle',2300,true);
      if(bar%8===7&&s===14)this.noiseHit(t,0.18,0.065,2600,'bandpass');
    }
  }
}
