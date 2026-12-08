// Unified feedback: one impact → matching particles, sound, camera, screen and rumble.
// Every collision goes through impact(): a TIER recipe (how hard) × a MATERIAL profile (what it hit), scaled by the
// event's own intensity. Tune the feel here; main.js only reports what happened.
import * as THREE from '../vendor/three.module.js';
import { clamp } from './util.js';

// what the craft hit: spark colour/amount, debris + dust, sound bank [name, variants (0 = single file), pitch]
export const MATERIAL = {
  rock:    { sparks: [3.2, 1.5, 0.45], sparkK: 1.0, debris: 0.9, dust: [0.16, 0.15, 0.14], sfx: ['rock_hit', 0, 1] },
  stone:   { sparks: [3.0, 1.4, 0.4], sparkK: 0.9, debris: 1.1, dust: [0.2, 0.19, 0.17], sfx: ['rock_hit', 0, 0.8] },
  tree:    { sparks: [2.0, 1.1, 0.4], sparkK: 0.25, debris: 0.6, dust: [0.12, 0.1, 0.06], sfx: ['wood', 2, 1] },
  metal:   { sparks: [3.8, 2.1, 0.8], sparkK: 1.5, debris: 0.8, dust: [0.1, 0.1, 0.1], sfx: ['clang', 2, 1] },
  crystal: { sparks: [1.2, 3.0, 3.5], sparkK: 0.8, debris: 0.4, dust: [0.3, 0.6, 0.7], sfx: ['crack', 2, 1.3] },
  wall:    { sparks: [3.5, 1.6, 0.5], sparkK: 1.0, debris: 0, dust: [0.14, 0.13, 0.12], sfx: ['clang', 2, 0.95] },
  ship:    { sparks: [3.0, 2.2, 1.0], sparkK: 1.0, debris: 0, dust: null, sfx: ['clang', 2, 0.95] },
  ground:  { sparks: null, debris: 0, dust: [0.2, 0.19, 0.16], sfx: ['rock_hit', 0, 0.7] },
  water:   { sparks: null, debris: 0, dust: null, spray: true, sfx: ['splash', 2, 1] },
};
const KIND = { rock: 'rock', monolith: 'stone', arch: 'stone', pillar: 'stone', tree: 'tree', log: 'tree', debris: 'metal', pylon: 'metal', wreck: 'metal', crystal: 'crystal', pod: 'crystal' };
export const materialOf = (kind) => KIND[kind] || 'rock';

// how hard: particle scale, sound level, camera trauma, FOV kick, hitstop (real s), rumble [strong, weak, ms], screen crack
export const TIER = {
  brush: { n: 0.3, vol: 0.4, trauma: 0.07, kick: 1.5, stop: 0, rumble: [0.08, 0.3, 80], crack: 0 },
  shunt: { n: 0.65, vol: 0.75, trauma: 0.26, kick: 3, stop: 0.03, rumble: [0.4, 0.55, 150], crack: 0 },
  heavy: { n: 1.0, vol: 1.0, trauma: 0.62, kick: 5, stop: 0.065, rumble: [0.85, 0.75, 260], crack: 0.55 },
  wreck: { n: 1.4, vol: 1.0, trauma: 1.2, kick: 8, stop: 0.11, rumble: [1, 1, 520], crack: 1.3 },
};

const _r = new THREE.Vector3();
export class Feedback {
  // hooks: { fx, audio, cracks, trauma(a), kick(a), hitstop(s), distVol(p), settings }
  constructor(hooks) { this.h = hooks; this.log = []; this.lastRumble = 0; }
  // pos/dir: world; tier: brush|shunt|heavy|wreck; mat: MATERIAL key; k: 0..1.5 intensity within the tier; me: player-facing
  impact({ pos, dir, tier = 'shunt', mat = 'rock', k = 1, me = false, crackAt = null, stop = true }) {
    const T = TIER[tier] || TIER.shunt, M = MATERIAL[mat] || MATERIAL.rock, h = this.h, s = clamp(k, 0.25, 1.5);
    const vol = (me ? 1 : h.distVol(pos)) * T.vol * (0.7 + 0.3 * s);
    if (!me && vol < 0.03) return;
    // particles
    if (M.sparks) h.fx.sparks(pos, dir, Math.round(40 * T.n * M.sparkK * s), 14 + 12 * s, M.sparks);
    if (M.debris && tier !== 'brush') {
      const n = Math.round((tier === 'shunt' ? 2 : tier === 'heavy' ? 5 : 8) * s);
      for (let i = 0; i < n; i++) h.fx.chunk(pos, _r.set((Math.random() - 0.5) * 16, 6 + Math.random() * 8, (Math.random() - 0.5) * 16).addScaledVector(dir, 6), M.debris);
    }
    if (M.dust && tier !== 'brush') h.fx.smoke(pos, Math.round((tier === 'shunt' ? 2 : 6) * s), M.dust, 2, 3, 0.35);
    if (M.spray) h.fx.spray(pos, _r.copy(dir).multiplyScalar(8).add(new THREE.Vector3(0, 10, 0)), Math.round(30 * T.n * s));
    // sound: one body per hit, pitch drops with weight
    const [name, variants, pitch] = M.sfx, rate = pitch * (tier === 'heavy' || tier === 'wreck' ? 0.85 : 1) * (0.92 + Math.random() * 0.16);
    if (variants) h.audio.pick(name, variants, vol, rate); else h.audio.play(name, vol, rate);
    if (tier === 'heavy' && mat !== 'ship') h.audio.play('rock_hit', vol * 0.35, 0.7);
    // recorded body layer: material-true impact under the synth/bank hit, heavier hits drop pitch further
    const EL = { rock: 'hit_rock', stone: 'hit_rock', ground: 'hit_rock', wall: 'hit_heavy', metal: 'hit_heavy', ship: 'hit_heavy', tree: 'hit_wood', crystal: 'hit_crystal', water: 'splash' }[mat];
    if (EL && tier !== 'brush') h.audio.play('el_' + EL, vol * (tier === 'shunt' ? 0.55 : 0.85), (tier === 'shunt' ? 1.1 : 0.9) * (0.94 + Math.random() * 0.12), 0, clamp((h.pan ? h.pan(pos) : 0), -0.8, 0.8));
    if (!me) return;
    // player-facing: camera, time, hands, glass
    h.trauma(T.trauma * s);
    h.kick(T.kick * s);
    if (T.stop && stop) h.hitstop(T.stop * Math.min(1, s));
    this.rumble(T.rumble, s);
    if (T.crack && crackAt) { h.cracks.hit(crackAt[0], crackAt[1], clamp(T.crack * s, 0.2, 1.3)); h.audio.pick('crack', 2, 0.3 + 0.3 * T.crack); }
    this.log.push({ t: performance.now(), tier, mat, k: +s.toFixed(2) }); if (this.log.length > 40) this.log.shift();
  }
  rumble([strong, weak, ms], s = 1) {
    if (!this.h.settings().rumble) return;
    const now = performance.now(); if (now - this.lastRumble < 40) return; this.lastRumble = now;
    for (const gp of (navigator.getGamepads ? navigator.getGamepads() : [])) {
      const act = gp && gp.vibrationActuator;
      if (act && act.playEffect) act.playEffect('dual-rumble', { duration: ms * Math.min(1.2, s), strongMagnitude: clamp(strong * s, 0, 1), weakMagnitude: clamp(weak * s, 0, 1) }).catch(() => {});
    }
  }
}
