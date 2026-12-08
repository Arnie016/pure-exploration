import { Score } from './score.js';
import { makeReleaseSounds } from './release-sound.js';
import { assetUrl } from './embedded-assets.js';
// WebAudio: synthesized engine (pitch = speed), wind, boost whine, zone ambience beds,
// one-shot samples from the user's sound folder, music, UI blips.
const FILES = {
  amb_jungle: 'amb_jungle.mp3', amb_cave: 'amb_cave.mp3', amb_lake: 'amb_lake.mp3', amb_storm: 'amb_storm.mp3', amb_rain: 'amb_rain.mp3',
  music_menu: 'music_menu.mp3',
  impact_big: 'impact_big.mp3', braam: 'braam.mp3', portal: 'portal.mp3', superboost: 'superboost.mp3', engine_start: 'engine_start.mp3',
  crack_0: 'crack_0.mp3', crack_1: 'crack_1.mp3', rock_hit: 'rock_hit.mp3', wood_0: 'wood_0.mp3', wood_1: 'wood_1.mp3', splash_0: 'splash_0.mp3',
  whoosh_0: 'whoosh_0.mp3', whoosh_1: 'whoosh_1.mp3', grind: 'grind.mp3', thunder_0: 'thunder_0.mp3', thunder_1: 'thunder_1.mp3',
  smash_0: 'smash_0.mp3', smash_1: 'smash_1.mp3', clang_0: 'clang_0.mp3', clang_1: 'clang_1.mp3', debris_0: 'debris_0.mp3', debris_1: 'debris_1.mp3', impact_0: 'impact_0.mp3', sting_dark_0: 'sting_dark_0.mp3',
};

export class Audio {
  constructor() { this.ctx = null; this.buf = {}; this.ready = false; this.vol = { master: 0.9, music: 0.55, sfx: 0.7, ambience: 0.25 }; this.beds = {}; this.musicSrc = null; this.musicName = null; this.releaseMode = new URLSearchParams(location.search).has('release') || !!document.querySelector('meta[name="emberwake-release"]'); }
  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol.master;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.gain.value = this.vol.ambience; this.ambBus.connect(this.master);
    // engine synth
    this.eng = c.createGain(); this.eng.gain.value = 0; this.eng.connect(this.sfx);
    this.engLP = c.createBiquadFilter(); this.engLP.type = 'lowpass'; this.engLP.frequency.value = 600; this.engLP.Q.value = 0.8; this.engLP.connect(this.eng);
    const mk = (type, f, g) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const gg = c.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(this.engLP); o.start(); return o; };
    this.o1 = mk('sawtooth', 50, 0.35); this.o2 = mk('triangle', 75, 0.14); this.o3 = mk('sawtooth', 101, 0.2);
    this.whine = c.createOscillator(); this.whine.type = 'sine'; this.whineG = c.createGain(); this.whineG.gain.value = 0; this.whine.connect(this.whineG); this.whineG.connect(this.sfx); this.whine.start();
    // noise source for wind / rumble
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    const ns = c.createBufferSource(); ns.buffer = nb; ns.loop = true;
    this.windBP = c.createBiquadFilter(); this.windBP.type = 'bandpass'; this.windBP.Q.value = 0.7; this.windG = c.createGain(); this.windG.gain.value = 0;
    ns.connect(this.windBP); this.windBP.connect(this.windG); this.windG.connect(this.sfx);
    const ns2 = c.createBufferSource(); ns2.buffer = nb; ns2.loop = true; this.rumbleLP = c.createBiquadFilter(); this.rumbleLP.type = 'lowpass'; this.rumbleLP.frequency.value = 120; this.rumbleG = c.createGain(); this.rumbleG.gain.value = 0;
    ns2.connect(this.rumbleLP); this.rumbleLP.connect(this.rumbleG); this.rumbleG.connect(this.sfx); ns.start(); ns2.start();
    this.musicLP = c.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 18000; this.musicLP.connect(this.musicBus);
    this.score = new Score(c, this.musicLP, nb);
    this.biome = new BiomeMusic(c, this.musicLP);
    // engine pulse: LFO tremolo on the engine bus + growl on the second oscillator
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 8; this.lfoG = c.createGain(); this.lfoG.gain.value = 0;
    this.lfo.connect(this.lfoG); this.lfoG.connect(this.eng.gain); this.lfo.start();
    this.lfo2 = c.createOscillator(); this.lfo2.type = 'triangle'; this.lfo2.frequency.value = 23; this.lfo2G = c.createGain(); this.lfo2G.gain.value = 4;
    this.lfo2.connect(this.lfo2G); this.lfo2G.connect(this.o2.frequency); this.lfo2.start();
    const ns3 = c.createBufferSource(); ns3.buffer = nb; ns3.loop = true; this.gritBP = c.createBiquadFilter(); this.gritBP.type = 'bandpass'; this.gritBP.Q.value = 2.5; this.gritG = c.createGain(); this.gritG.gain.value = 0;
    ns3.connect(this.gritBP); this.gritBP.connect(this.gritG); this.gritG.connect(this.eng); ns3.start(0.37);
    this.prevThr = 0;
    this.ready = true;
    this.loading = this.load(); // never block the title on 10+ MB of audio
  }
  async load() {
    if (this.releaseMode) {
      this.buf = makeReleaseSounds(this.ctx);
      for (const k of ['amb_jungle','amb_cave','amb_lake','amb_storm','amb_rain','grind']) {
        const s=this.ctx.createBufferSource(),g=this.ctx.createGain();s.buffer=this.buf[k];s.loop=true;g.gain.value=0;
        s.connect(g);g.connect(k==='grind'?this.sfx:this.ambBus);s.start();this.beds[k]=g;
      }
      this.loadEl(); return;
    }
    this.loadEl();
    const order = Object.entries(FILES).sort((a, b) => (a[0].startsWith('music') || a[0].startsWith('amb')) - (b[0].startsWith('music') || b[0].startsWith('amb')));
    const one = async ([k, f]) => {
      try { const r = await fetch('audio/' + f); const ab = await r.arrayBuffer(); this.buf[k] = await this.ctx.decodeAudioData(ab); } catch (e) { console.warn('audio', k, e); return; }
      if (['amb_jungle', 'amb_cave', 'amb_lake', 'amb_storm', 'amb_rain', 'grind'].includes(k)) {
        const s = this.ctx.createBufferSource(); s.buffer = this.buf[k]; s.loop = true; const g = this.ctx.createGain(); g.gain.value = 0;
        s.connect(g); g.connect(k === 'grind' ? this.sfx : this.ambBus); s.start(0, Math.random() * Math.max(0, this.buf[k].duration - 1)); this.beds[k] = g;
      }
      if (k === this.wantMusic) { this.musicName = null; this.music(k); }
    };
    // SFX in parallel first, then the heavy beds/music
    await Promise.all(order.filter(([k]) => !k.startsWith('music') && !k.startsWith('amb')).map(one));
    for (const e of order.filter(([k]) => k.startsWith('music') || k.startsWith('amb'))) await one(e);
  }
  // ElevenLabs layer (audio/el): recorded engine + zone beds + one-shots. Each file is optional; the synth stays underneath.
  async loadEl() {
    const LOOPS = ['engine_skimmer', 'amb_jungle', 'amb_cave', 'amb_lake', 'amb_coast', 'amb_highland', 'amb_woods', 'hangar_hum'];
    const ONE = ['overdrive_surge', 'wing_turn', 'energy_full', 'hit_heavy', 'hit_rock', 'hit_wood', 'hit_crystal', 'bank_0', 'bank_1', 'splash'];
    await Promise.all([...LOOPS, ...ONE].map(async (k) => {
      try { const r = await fetch(assetUrl('audio/el/' + k + '.mp3')); if (!r.ok) return; this.buf['el_' + k] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { return; }
      if (!LOOPS.includes(k)) return;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = this.buf['el_' + k]; src.loop = true; g.gain.value = 0;
      src.connect(g); g.connect(k === 'engine_skimmer' || k === 'hangar_hum' ? this.sfx : this.ambBus);
      src.start(0, Math.random() * Math.max(0, src.buffer.duration - 1)); this.beds['el_' + k] = g; if (k === 'engine_skimmer') this.elEngine = src;
    }));
  }
  hangarHum(on) { const g = this.beds.el_hangar_hum; if (g) g.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.6); }
  play(name, vol = 1, rate = 1, delay = 0, pan = 0, flyby = false) {
    if (!this.ready || !this.buf[name]) return;
    this.lastCue ||= {}; this.voices ||= 0;
    const now=this.ctx.currentTime;
    if (now-(this.lastCue[name]??-Infinity)<0.12 || this.voices>=20)return;
    this.lastCue[name]=now; this.voices++;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.buf[name]; s.playbackRate.value = rate;
    const g = c.createGain(), stereo = c.createStereoPanner(); g.gain.value = vol; stereo.pan.value = Math.max(-1, Math.min(1, pan));
    if (flyby) { s.playbackRate.setValueAtTime(rate, now + delay); s.playbackRate.exponentialRampToValueAtTime(1 / rate, now + delay + Math.min(0.4, s.buffer.duration * 0.7)); }
    s.connect(g); g.connect(stereo); stereo.connect(this.sfx);
    s.onended=()=>{this.voices--;s.disconnect();g.disconnect();stereo.disconnect();}; s.start(c.currentTime + delay);
  }
  mechanism(kind = 'setup') {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    if (t - (this.lastMechanism ?? -Infinity) < 0.25) return;
    this.lastMechanism = t;
    // One quiet geared actuator, then a dry latch. No continuous workshop noise.
    const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(kind === 'brake' ? 190 : 270, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.16);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.012); g.gain.linearRampToValueAtTime(0, t + 0.19);
    o.connect(g); g.connect(this.sfx); o.onended = () => { o.disconnect(); g.disconnect(); }; o.start(t); o.stop(t + 0.2);
    this.play('clang_0', 0.06, 1.4, 0.16);
  }
  pick(prefix, n, vol, rate) { this.play(prefix + '_' + Math.floor(Math.random() * n), vol, rate); }
  music(name, fade = 2) {
    if ((name === 'zones' || name === 'music_menu') && this.releaseMode) name = name === 'zones' ? 'score:racing' : 'score:menu';
    if (!this.ready || this.musicName === name) return;
    this.wantMusic = name;
    const c = this.ctx, now = c.currentTime;
    if (name === 'zones') {
      if (this.musicSrc) { const old = this.musicSrc; old.g.gain.cancelScheduledValues(now); old.g.gain.setValueAtTime(old.g.gain.value, now); old.g.gain.linearRampToValueAtTime(0, now + fade); old.s.stop(now + fade + 0.1); this.musicSrc = null; }
      this.musicName = name; this.score.stop(); this.biome.start(); return;
    }
    this.biome.stop();
    if (name && name.startsWith('score')) {
      if (this.musicSrc) { const old = this.musicSrc; old.g.gain.cancelScheduledValues(now); old.g.gain.setValueAtTime(old.g.gain.value, now); old.g.gain.linearRampToValueAtTime(0, now + fade); old.s.stop(now + fade + 0.1); this.musicSrc = null; }
      this.musicName = name; this.score.start(name.split(':')[1] || 'dusk'); return;
    }
    this.score.stop();
    if (this.musicSrc) { const old = this.musicSrc; old.g.gain.cancelScheduledValues(now); old.g.gain.setValueAtTime(old.g.gain.value, now); old.g.gain.linearRampToValueAtTime(0, now + fade); old.s.stop(now + fade + 0.1); }
    this.musicName = name; this.musicSrc = null;
    if (!name || !this.buf[name]) return;
    const s = c.createBufferSource(); s.buffer = this.buf[name]; s.loop = true; const g = c.createGain(); g.gain.value = 0; s.connect(g); g.connect(this.musicBus);
    s.start(); g.gain.linearRampToValueAtTime(name === 'music_race' ? 0.45 : 0.8, now + fade); this.musicSrc = { s, g };
  }
  crackle(n) {
    const c = this.ctx;
    for (let i = 0; i < n; i++) {
      const at = c.currentTime + 0.04 + Math.random() * 0.55, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2500; f.Q.value = 1.5;
      s.connect(f); f.connect(g); g.connect(this.sfx); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.07 + Math.random() * 0.05, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + Math.random() * 0.04);
      s.start(at, Math.random()); s.stop(at + 0.1);
    }
  }
  blip(f = 880, d = 0.05, type = 'square', v = 0.06) {
    if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v;
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d); o.connect(g); g.connect(this.sfx); o.start(); o.stop(c.currentTime + d + 0.02);
  }
  // Dry, shaped contact followed by a soft tonal resolve. Quiet navigation is
  // deliberately different from a committed action; all cues obey the SFX mix.
  ui(kind = 'select') {
    if (!this.ready) return;
    const c=this.ctx,t=c.currentTime;
    if(t-(this.lastUI??-Infinity)<(kind==='select'?0.09:0.06))return;
    this.lastUI=t;
    const commit=kind!=='select',error=kind==='error',mix=this.uiVolume??1;
    if(mix<=0)return;
    const contact=c.createBufferSource(),filter=c.createBiquadFilter(),edge=c.createGain();contact.buffer=this.noiseBuf;filter.type='bandpass';filter.frequency.value=commit?2100:3200;filter.Q.value=.65;edge.gain.setValueAtTime(0,t);edge.gain.linearRampToValueAtTime((commit?.023:.011)*mix,t+.002);edge.gain.exponentialRampToValueAtTime(.0001,t+.035);contact.connect(filter);filter.connect(edge);edge.connect(this.sfx);contact.onended=()=>{contact.disconnect();filter.disconnect();edge.disconnect();};contact.start(t,.2);contact.stop(t+.04);
    const pulse=(freq,at,dur,level)=>{const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(freq,at);o.frequency.exponentialRampToValueAtTime(freq*0.76,at+dur);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(level,at+0.004);g.gain.exponentialRampToValueAtTime(0.0001,at+dur);o.connect(g);g.connect(this.sfx);o.onended=()=>{o.disconnect();g.disconnect();};o.start(at);o.stop(at+dur+0.01);};
    pulse(error?160:commit?340:520,t,commit?0.11:0.045,(commit?0.055:0.025)*mix);
    if(commit)pulse(error?130:kind==='back'?440:880,t+0.025,0.13,0.022*mix);
  }
  setVolumes() { if (!this.ctx) return; for(const [bus,value] of [[this.master,this.vol.master],[this.musicBus,this.vol.music],[this.sfx,this.vol.sfx],[this.ambBus,this.vol.ambience]]){bus.gain.cancelScheduledValues(this.ctx.currentTime);bus.gain.setTargetAtTime(value,this.ctx.currentTime,0.025);} }
  // per-frame mix: p = player racer (or null), env weights
  update(p, env, paused, dt, timeScale = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, k = 0.08;
    const on = p && !paused && p.wrecked <= 0 ? 1 : 0;
    const v = p ? p.v : 0, sp = Math.min(1, v / 172), boost = p && p.boosting ? 1 : 0, over = p && p.overT > 0 ? 1 : 0;
    const charge = p ? (p.overCharge || 0) : 0, pow = over ? (p.overPow ?? 1) : 0;
    const base = 42 + v * 0.95 + over * 30 * pow + charge * 26;   // charge whine climbs while Space is held
    this.o1.frequency.setTargetAtTime(base, t, k); this.o2.frequency.setTargetAtTime(base * 1.5 + 3, t, k); this.o3.frequency.setTargetAtTime(base * 2.02, t, k);
    this.engLP.frequency.setTargetAtTime(380 + v * 22 + boost * 900 + over * 2000, t, k);
    this.eng.gain.setTargetAtTime(on * (0.07 + (p ? p.input.throttle : 0) * 0.06 + boost * 0.03), t, 0.1);
    this.whine.frequency.setTargetAtTime(500 + v * 11 + over * 600, t, k);
    // pulse: tremolo rate climbs with speed, deeper on boost; noisy grit rides the throttle
    const thr = p ? p.input.throttle : 0;
    this.lfo.frequency.setTargetAtTime(5 + v * 0.11 + boost * 6 + over * 10, t, 0.2);
    this.lfoG.gain.setTargetAtTime(on * (0.008 + boost * 0.012 + over * 0.018), t, 0.1);
    this.gritBP.frequency.setTargetAtTime(220 + v * 9, t, k);
    this.gritG.gain.setTargetAtTime(on * thr * (0.18 + sp * 0.35 + boost * 0.3), t, 0.08);
    // decel crackle when lifting off at speed
    if (on && this.prevThr > 0.5 && thr < 0.2 && v > 55) this.crackle(2);
    this.prevThr = thr;
    this.whineG.gain.setTargetAtTime(on * (0.002 + boost * 0.008 + over * 0.012), t, 0.1);
    this.windBP.frequency.setTargetAtTime(300 + v * 18, t, k); this.windG.gain.setTargetAtTime(on * sp * sp * 0.22 + (paused ? 0 : 0.01), t, 0.15);
    this.rumbleG.gain.setTargetAtTime(on * (0.15 + over * 0.5 + (p && p.h < 2.4 ? 0.1 : 0)), t, 0.1);
    if (this.elEngine) {   // recorded skimmer: pitch rides speed + overdrive, level rides throttle
      this.elEngine.playbackRate.setTargetAtTime(0.62 + sp * 0.85 + over * 0.18 * pow + charge * 0.12, t, 0.12);
      this.beds.el_engine_skimmer.gain.setTargetAtTime(on * (0.1 + thr * 0.22 + boost * 0.1 + over * 0.12), t, 0.1);
    }
    if (p && on) {   // banking: a wing-air swish when you snap into a hard turn at speed
      const st = p.input.steer; this.bankT = Math.max(0, (this.bankT || 0) - dt);
      if (Math.abs(st) > 0.7 && Math.abs(this.prevSteer || 0) < 0.45 && v > 60 && this.bankT <= 0) { this.bankT = 0.9; this.play(Math.random() < 0.5 ? 'el_bank_0' : 'el_bank_1', 0.25 + sp * 0.3, 0.95 + sp * 0.2, 0, Math.sign(st) * 0.4); }
      this.prevSteer = st;
    }
    const scrape = p && p.scrape > 0 && !paused ? 0.5 : 0;
    if (this.beds.grind) this.beds.grind.gain.setTargetAtTime(scrape, t, 0.05);
    const cave = env.zoneCave, lake = env.zoneLake, rain = env.rainAmt, pz = paused ? 0.25 : 1;
    if (this.biome.on) {
      const wreck = p && p.wrecked > 0;
      const rate = paused ? 1 : wreck ? 0.82 : timeScale < 0.9 ? 0.55 + timeScale * 0.45 : over ? 1.035 : 1;
      this.biome.update(p ? p.zone : 3, rate, paused, dt);
      if (this.biome.failed && !this.score.on) this.score.start(env.presetName || 'dusk');
      this.musicLP.frequency.setTargetAtTime(paused ? 700 : wreck || timeScale < 0.9 ? 900 : 18000 - cave * 15500, t, 0.25);
    } else if (this.score.on) {
      const wreck = p && p.wrecked > 0;
      this.score.intensity = paused ? 0 : !p ? 0.8 : wreck ? 0.7 : over ? 3.5 : boost ? 3 : (lake > 0.6 && sp < 0.5) ? 1.1 : sp > 0.25 ? 2.2 : 1;
      this.musicLP.frequency.setTargetAtTime(paused ? 700 : wreck ? 500 : 14000 - cave * 8500, t, 0.3);
    } else this.musicLP.frequency.setTargetAtTime(18000, t, 0.3);
    const set = (k2, val) => this.beds[k2] && this.beds[k2].gain.setTargetAtTime(val * pz, t, 0.4);
    const bed = (k2, val) => { if (this.beds['el_' + k2]) { set('el_' + k2, val * 1.1); set(k2, val * 0.25); } else set(k2, val); };
    bed('amb_jungle', (1 - cave) * (1 - lake * 0.6) * 0.5); bed('amb_cave', cave * 0.9); bed('amb_lake', lake * 0.7);
    set('el_amb_woods', (1 - cave) * (1 - lake) * 0.18);
    set('amb_rain', rain * 0.6); set('amb_storm', rain * env.preset.lightning * 0.5);
  }
}

// ---------- biome music: streamed tracks that crossfade with the zone you're in ----------
// zone ids: start, ridge, lake, jungle, wreck, cave, storm, river
const ZONE_TRACK = ['jungle', 'ridge', 'lake', 'jungle', 'wreck', 'cave', 'storm', 'jungle'];
class BiomeMusic {
  constructor(ctx, out) { this.c = ctx; this.out = out; this.tracks = {}; this.on = false; this.want = 'jungle'; this.hold = 0; this.failed = false; }
  ensure(name) {
    if (this.tracks[name]) return this.tracks[name];
    const el = new window.Audio(`audio/music/${name}.mp3`);
    el.loop = true; el.preload = 'auto'; el.preservesPitch = false; el.mozPreservesPitch = false; el.webkitPreservesPitch = false;
    const src = this.c.createMediaElementSource(el), g = this.c.createGain(); g.gain.value = 0; src.connect(g); g.connect(this.out);
    el.addEventListener('error', () => { if (name === 'jungle') this.failed = true; });
    return (this.tracks[name] = { el, g, level: 0, playing: false, rate: 1 });
  }
  start() { this.on = true; for (const n of ['jungle', 'ridge', 'lake', 'cave', 'storm', 'wreck']) this.ensure(n); }
  stop() { this.on = false; }
  update(zone, rate, paused, dt) {
    const target = ZONE_TRACK[zone] ?? 'jungle';
    if (target !== this.want) { this.hold += dt; if (this.hold > (target === 'cave' || this.want === 'cave' ? 0.4 : 1.4)) { this.want = target; this.hold = 0; } } else this.hold = 0;
    for (const [n, t] of Object.entries(this.tracks)) {
      const goal = this.on && n === this.want ? 1 : 0;
      t.level += (goal - t.level) * Math.min(1, dt * (goal ? 0.8 : 0.6));
      if (goal && !t.playing) { t.el.play().catch(() => {}); t.playing = true; }
      if (!goal && t.playing && t.level < 0.01) { t.el.pause(); t.playing = false; }
      t.g.gain.setTargetAtTime(t.level * (paused ? 0.35 : 0.9), this.c.currentTime, 0.05);
      if (t.playing && Math.abs(t.rate - rate) > 0.01) { t.rate += (rate - t.rate) * Math.min(1, dt * 6); t.el.playbackRate = t.rate; }
    }
  }
}
