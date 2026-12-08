// ACT I — THE RELAY RUN: a story pursuit, separate from race rules (no gates, no rivals, no friend-race attacks).
// Veyran occupation interceptors run a deterministic state machine on the track graph:
//   patrol → acquire (lock builds while they can see you) → chase → telegraph (marked strike lane) → recover → … → disengage
// They have speed/turn/brake limits and never teleport. Lock needs line of sight: the crystal caves block it outright,
// lake mist shortens it, and a branch they did not see you take loses them. A hit stuns (speed + control loss) rather
// than killing; three hits disable you and you restart from the last story checkpoint with pursuit state reset.
import * as THREE from '../vendor/three.module.js';
import { newFrame, ZONE } from './track.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const F = newFrame(), F2 = newFrame(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

// Tuning (metres, seconds). Player base/boost/overdrive top speeds are 92 / 124 / 168 m/s.
export const PURSUIT = {
  range: 300, mistRange: 135, lockRate: 0.55, lockDecay: 0.4, chaseGap: [42, -9, -38], flank: 11, vPatrol: 72, vChase: 128, accel: 34, brake: 42,
  aLat: 40, latAcc: 22, latMax: 18, telegraph: 1.35, freeze: 0.5, flight: 0.42, hitR: 4.4, stun: 1.6, recover: 2.6, hitsToFail: 3, missesToBreak: 2,
};
// Mission beats along main-equivalent distance (eq, metres). Checkpoints are safe restart points.
const CHECKPOINTS = [140, 1150, 3150, 4250, 5500];
const RELAY_EQ = 5600, LAST_EQ = 8350;

// Original interceptor: a low flat delta with a sensor slit, split tail and a searchlight that turns red on lock.
function interceptorModel() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, -4.6); shape.lineTo(2.9, 2.6); shape.lineTo(1.1, 2.1); shape.lineTo(0, 3.2); shape.lineTo(-1.1, 2.1); shape.lineTo(-2.9, 2.6); shape.closePath();
  const hullG = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, 0.3, 0);
  const hull = new THREE.Mesh(hullG, new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.38, metalness: 0.85, envMapIntensity: 1.4 }));
  hull.castShadow = true; g.add(hull);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 5.2).translate(0, 0.55, 0.2), hull.material); g.add(spine);
  for (const sd of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 1.6).translate(0, 0.6, 0), hull.material);
    fin.position.set(sd * 1.6, 0.4, 2.1); fin.rotation.z = sd * 0.45; g.add(fin);
  }
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.25, 0.15) });
  const slit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.1), red); slit.position.set(0, 0.62, -3.2); g.add(slit);
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.32, 14), red); e.position.set(sd * 0.7, 0.35, 3.25); g.add(e); }
  // searchlight cone (additive), pointing forward-down; aimed at the player once locked
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(0.7, 0.85, 1.0) }, uI: { value: 0.5 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uCol; uniform float uI; varying float vY; void main(){ gl_FragColor = vec4(uCol * uI * pow(vY, 1.6) * 0.35, 1.0); }',
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(5, 44, 20, 1, true).translate(0, -22, 0).rotateX(-Math.PI / 2), coneMat);
  const beam = new THREE.Group(); beam.position.set(0, 0.2, -3.6); beam.add(cone); g.add(beam);
  return { group: g, beam, coneMat, red };
}

export function createPursuit({ scene, camera, track, getPlayer, ui, audio, fx, feedback, onEnd }) {
  const T = track, M = T.main, L = M.length;
  let P = null;                 // active mission state, null when idle
  const units = []; const PP = new THREE.Vector3();   // player world position, computed in the sim step
  // DOM: lock ring/arrow per interceptor + status line
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;font-family:var(--mono,monospace);display:none';
  const status = document.createElement('div');
  status.style.cssText = 'position:absolute;left:50%;top:22px;transform:translateX(-50%);font-size:12px;letter-spacing:.3em;color:#ffb35c;text-shadow:0 0 8px #000';
  hud.append(status); document.body.append(hud);
  // strike lane marker (flat ring on the track)
  const markMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.15), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  const lanceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 0.4) });

  function makeUnit(id) {
    const m = interceptorModel(); m.group.visible = false; scene.add(m.group);
    const marker = new THREE.Mesh(new THREE.PlaneGeometry(PURSUIT.hitR * 2, 26).rotateX(-Math.PI / 2), markMat.clone()); marker.visible = false; scene.add(marker);
    const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2), lanceMat); lance.visible = false; scene.add(lance);
    const tag = document.createElement('div');
    tag.style.cssText = 'position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border:2px solid #ff5a3a;border-radius:50%;display:none;color:#ffd0b8;font-size:10px;letter-spacing:.1em;text-align:center;line-height:46px;box-shadow:0 0 12px #ff3a1a88';
    hud.append(tag);
    return { id, m, marker, lance, tag, active: false, path: M, s: 0, x: 0, v: 0, vx: 0, state: 'off', lock: 0, t: 0, cd: 0, seen: false, strike: null, pos: new THREE.Vector3(), voice: null };
  }
  for (let i = 0; i < 3; i++) units.push(makeUnit(i));

  // --- spatial engine voice per interceptor (through the game's SFX bus: obeys master/SFX volume, silenced on stop)
  function voice(u) {
    const c = audio.ctx; if (!c || u.voice) return;
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
    o.type = 'sawtooth'; o.frequency.value = 62; o2.type = 'square'; o2.frequency.value = 124.7; f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 3; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); if (pan) { g.connect(pan); pan.connect(audio.sfx); } else g.connect(audio.sfx);
    o.start(); o2.start(); u.voice = { o, o2, f, g, pan };
  }
  function silence(u) { const V = u.voice; if (!V) return; try { V.g.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05); V.o.stop(audio.ctx.currentTime + 0.3); V.o2.stop(audio.ctx.currentTime + 0.3); } catch (e) { /* already stopped */ } u.voice = null; }

  const radio = (who, text, dur = 5.5) => { ui.subtitle(`${who}: ${text}`, dur); audio.blip(who === 'ODA' ? 1180 : 520, 0.05, 'square', 0.04); };

  function wrapDs(a, b) { let d = a - b; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; }
  function placeUnit(u, eqBehind, x) { u.path = M; u.s = M.wrapS(eqBehind); M.point(u.s, x, 4.2, u.pos); u.x = x; u.v = PURSUIT.vPatrol; u.vx = 0; u.lock = 0; u.cd = 2.5; u.state = 'patrol'; u.misses = 0; u.strike = null; u.active = true; u.t = 0; u.m.group.visible = true; voice(u); }

  // Can this interceptor see the player? (distance, caves, lake mist, lost branch)
  function canSee(u, p) {
    if (p.wrecked > 0 || u.state === 'disengage') return false;
    if (p.zone === ZONE.cave) return false;
    u.path.frame(u.s, F); if (F.zone === ZONE.cave) return false;
    const range = p.path === T.lake ? PURSUIT.mistRange : PURSUIT.range;
    if (u.path !== p.path && u.pos.distanceTo(PP) > 120) return false;   // took a branch they did not follow
    return u.pos.distanceTo(PP) < range;
  }

  function stepUnit(u, p, dt) {
    u.t += dt; u.cd -= dt;
    const seen = canSee(u, p); u.seen = seen;
    u.lock = clamp(u.lock + (seen ? PURSUIT.lockRate : -PURSUIT.lockDecay) * dt, 0, 1);
    // follow the player onto a branch only if locked when they turned off
    if (u.path === M && p.path !== M && p.path.fork && u.lock > 0.6) {
      const f = p.path.fork; if (Math.abs(wrapDs(u.s, f.mainDecideS)) < 6 + u.v * dt * 2) { u.path = p.path; u.s = f.branchDecideS; }
    }
    if (u.path !== M && u.s >= u.path.fork.branchMergeS) { u.path.point(u.s, u.x, 0, _v); const pr = M.project(_v, Math.round(u.path.fork.mainMergeS / 2), 40); u.path = M; u.s = pr.s; u.x = pr.x; }
    const samePath = u.path === p.path, ds = samePath ? (u.path.closed ? wrapDs(p.s, u.s) : p.s - u.s) : u.pos.distanceTo(PP);
    // state machine
    let vT = PURSUIT.vPatrol, xT = u.id === 0 ? -6 : u.id === 1 ? 6 : 0;
    switch (u.state) {
      case 'patrol': if (P.detected) { vT = p.v + 22; xT = p.x * 0.5; }   // carrier vectors patrols toward the last known position
        if (u.lock > 0.05) { u.state = 'acquire'; if (!P.detected) { P.detected = true; radio('VEYRAN PATROL', 'Unregistered craft on the run. Hold your heading and power down.'); } } break;
      case 'acquire': vT = p.v + 6; if (u.lock >= 1) { u.state = 'chase'; radio('VEYRAN PATROL', `Interceptor ${'ACE'[u.id]} has lock. Closing.`, 4); } else if (!seen && u.lock <= 0) u.state = 'patrol'; break;
      case 'chase': {
        const gap = PURSUIT.chaseGap[u.id];
        xT = u.id === 1 ? p.x + (p.x > 0 ? -PURSUIT.flank : PURSUIT.flank) : p.x + (u.id === 0 ? 7 : -7) * (p.x > 0 ? -1 : 1); vT = p.v + clamp((ds - gap) * 0.9, -30, 34);
        if (ds > 0 && ds < 20) vT = Math.min(vT, p.v - 15);   // never sit on the chase camera
        if (u.lock < 0.35) { u.state = 'acquire'; break; }
        if (samePath && Math.abs(ds) > 6 && Math.abs(ds) < 110 && u.cd <= 0 && u.lock >= 1 && !P.strikeLive() && P.t - P.lastShot > 3) { P.lastShot = P.t; u.state = 'telegraph'; u.t = 0; u.strike = { s: p.s, x: p.x, frozen: false, path: p.path }; audio.blip(880, 0.12, 'sawtooth', 0.05); }
        break;
      }
      case 'telegraph': {
        xT = u.id === 1 ? p.x + (p.x > 0 ? -PURSUIT.flank : PURSUIT.flank) : p.x + (u.id === 0 ? 7 : -7) * (p.x > 0 ? -1 : 1); vT = p.v + clamp((ds - PURSUIT.chaseGap[u.id]) * 0.9, -30, 34);
        if (ds > 0 && ds < 20) vT = Math.min(vT, p.v - 15);
        const st = u.strike, lead = PURSUIT.telegraph - u.t + PURSUIT.flight;
        if (u.t < PURSUIT.telegraph - PURSUIT.freeze) { st.s = p.path.wrapS ? p.path.wrapS(p.s + p.v * lead) : p.s + p.v * lead; st.x = clamp(p.x + p.vx * Math.min(lead, 0.6), -18, 18); st.path = p.path; }
        else if (!st.frozen) { st.frozen = true; audio.blip(1400, 0.08, 'square', 0.06); }
        if (!seen || u.lock < 0.5) { u.state = 'chase'; u.strike = null; u.cd = 1.5; break; }       // broke line of sight: no shot
        if (u.t >= PURSUIT.telegraph) { u.state = 'fire'; u.t = 0; }
        break;
      }
      case 'fire': vT = p.v; if (u.t >= PURSUIT.flight) { if (resolveStrike(u, p) === 'gone') break; u.state = 'recover'; u.t = 0; u.cd = PURSUIT.recover + 2; } break;
      case 'recover': vT = p.v - 10; xT = u.id === 0 ? -9 : 9; if (u.t > PURSUIT.recover) u.state = u.lock > 0.5 ? 'chase' : 'acquire'; break;
      case 'disengage': vT = 40; xT = u.id ? 14 : -14; if (u.t > 7) { u.active = false; u.m.group.visible = false; silence(u); } break;
    }
    // lost you inside cover (crystal caves): they cannot re-find you — the cave is a guaranteed escape
    if (u.state !== 'disengage' && u.lock <= 0 && p.zone === ZONE.cave) { u.state = 'disengage'; u.t = 0; radio('VEYRAN PATROL', `${'ACE'[u.id]}-unit: contact lost in the crystal. Breaking off.`, 3.5); }
    if (u.state !== 'disengage' && u.lock <= 0 && !seen && Math.abs(ds) > 520) { u.state = 'disengage'; u.t = 0; radio('VEYRAN PATROL', `${'ACE'[u.id]}-unit: target lost. Returning to sweep.`, 3.5); }
    // kinematics: curvature + braking-distance speed limit, bounded lateral acceleration, no teleport
    let vMax = PURSUIT.vChase;
    for (let d = 0; d <= 160; d += 20) { u.path.frame(u.s + d, F2); const vc = Math.sqrt(PURSUIT.aLat / Math.max(Math.abs(F2.k), 1e-4)); vMax = Math.min(vMax, Math.sqrt(vc * vc + 2 * PURSUIT.brake * d)); }
    vT = clamp(vT, 0, vMax);
    u.v += clamp(vT - u.v, -PURSUIT.brake * dt, PURSUIT.accel * dt);
    u.path.frame(u.s, F);
    const ax = clamp((xT - u.x) * 2.2 - u.vx * 1.6, -PURSUIT.latAcc, PURSUIT.latAcc);
    u.vx = clamp(u.vx + ax * dt, -PURSUIT.latMax, PURSUIT.latMax);
    u.x = clamp(u.x + u.vx * dt, -F.hw + 4, F.hw - 4);
    u.s = u.path.closed ? u.path.wrapS(u.s + u.v * dt) : Math.min(u.path.length - 1, u.s + u.v * dt);
    u.path.frame(u.s, F); u.pos.copy(F.p).addScaledVector(F.r, u.x).addScaledVector(F.u, 4.2);
  }

  function resolveStrike(u, p) {
    const st = u.strike; u.strike = null; if (!st) return;
    st.path.point(st.s, st.x, 0.5, _v);
    fx.shock?.(_v.clone(), _w.set(0, 1, 0), 9, [3, 0.4, 0.2]); fx.sparks?.(_v, _w.set(0, 1, 0), 30, 18, [4, 1, 0.4]);
    u.lance.visible = true; u.lanceT = 0.16;
    const d = PP.distanceTo(_v);
    if (d < PURSUIT.hitR + 1.2 && p.wrecked <= 0) {
      P.hits++; P.stunT = PURSUIT.stun; p.v *= 0.62; p.heat = Math.min(1.2, (p.heat || 0) + 0.3);
      feedback?.impact({ pos: p.pos.clone(), dir: p.up.clone(), tier: 'heavy', mat: 'metal', k: 1, me: true, crackAt: [0.5, 0.55] });
      if (P.hits >= PURSUIT.hitsToFail) { finish(false, 'DISABLED — the patrol forced you down.'); return; }
      radio('ODA', P.hits === 1 ? 'You are hit! Systems are rebooting. Watch for the red lane and slide out of it.' : 'One more of those and they will have you. Break line of sight!', 5);
    } else {
      P.dodges++; u.misses = (u.misses || 0) + 1;
      if (u.misses >= PURSUIT.missesToBreak) { u.state = 'disengage'; u.t = 0; u.lock = 0; radio('VEYRAN PATROL', `${'ACE'[u.id]}-unit: capacitor drained. Breaking off.`, 4); return 'gone'; }
      if (P.dodges === 1) radio('ODA', 'Clean dodge. They telegraph every shot. Two misses and their capacitors run dry.', 5);
    }
  }

  function begin({ fromCheckpoint = 0 } = {}) {
    const p = getPlayer();
    P = { t: 0, hits: 0, dodges: 0, stunT: 0, detected: false, beats: new Set(), cp: fromCheckpoint, lake: false, cave: false, relayT: 0, done: false, spawned: 0, lastShot: -9,
      strikeLive: () => units.some((u) => u.active && (u.state === 'telegraph' || u.state === 'fire')) };
    for (const u of units) { u.active = false; u.m.group.visible = false; u.marker.visible = false; u.tag.style.display = 'none'; silence(u); }
    const eq0 = CHECKPOINTS[fromCheckpoint];
    if (fromCheckpoint > 0) { p.place(M, eq0, 0, 62); p.energy = Math.max(p.energy, 0.5); P.beats.add('depart'); }
    if (fromCheckpoint >= 1) P.beats.add('detect');
    // re-entering mid-mission: interceptors return behind you, unlocked, after a short grace
    if (fromCheckpoint >= 1 && fromCheckpoint < 4) { placeUnit(units[0], eq0 - 380, -8); placeUnit(units[1], eq0 - 450, 8); P.spawned = 2; P.detected = true; }
    hud.style.display = 'block';
    return P;
  }

  function finish(ok, why) {
    if (!P || P.done) return; P.done = true;
    for (const u of units) { u.marker.visible = false; u.tag.style.display = 'none'; if (u.active) { u.state = 'disengage'; u.t = 0; } }
    const result = { ok, why, hits: P.hits, dodges: P.dodges, route: { lake: P.lake, cave: P.cave }, checkpoint: P.cp, time: P.t };
    setTimeout(() => onEnd(result), ok ? 2600 : 1200);
  }

  function step(dt) {
    if (!P || P.done) return;
    const p = getPlayer(); P.t += dt; P.stunT = Math.max(0, P.stunT - dt);
    p.path.point(p.s, p.x, 1, PP);
    const eq = p.eq;
    if (p.path === T.lake) P.lake = true; if (p.path === T.cave) P.cave = true;
    // checkpoints
    for (let i = CHECKPOINTS.length - 1; i > P.cp; i--) if (eq >= CHECKPOINTS[i] && eq < CHECKPOINTS[i] + 400) { P.cp = i; ui.feed(`STORY CHECKPOINT ${i}`, 'up'); break; }
    // beats
    const beat = (k, cond, fn) => { if (!P.beats.has(k) && cond) { P.beats.add(k); fn(); } };
    beat('depart', P.t > 1.2, () => radio('ODA', 'Engines low, Kestrel. Patrols are sweeping the ridge. Carry the packet past the caves to the old relay.', 7));
    beat('detect', eq > 700, () => { placeUnit(units[0], eq - 260, -7); P.spawned = 1; audio.blip(300, 0.3, 'sawtooth', 0.06); });
    beat('second', eq > 1000, () => { placeUnit(units[1], eq - 330, 7); P.spawned = 2; radio('ODA', 'Two interceptors. Lake or main line — your call. Lake mist blinds their sensors; the main line is shorter.', 7); });
    beat('third', eq > 2150 && !P.lake, () => { placeUnit(units[2], eq - 360, 0); P.spawned = 3; radio('ODA', 'A third one dropped off the carrier. The crystal caves are the only place they cannot see you.', 6); });
    beat('caves', eq > 4000, () => radio('ODA', 'Cave fork ahead. Inside the crystal their lock breaks. Or outrun them on the main line.', 6));
    // relay transmission: needs ~4 s with no interceptor holding lock
    if (eq >= RELAY_EQ) {
      const held = units.some((u) => u.active && u.lock > 0.45 && u.state !== 'disengage');
      beat('relay', true, () => radio('ODA', held ? 'They still have you. Shake the lock and I can open the channel.' : 'Relay in range. Hold it clean…', 5));
      P.relayT = held ? Math.max(0, P.relayT - dt * 2) : P.relayT + dt;
      if (P.relayT >= 4) { radio('ODA', 'Packet away! Every settlement on the coast is hearing it.', 6); finish(true, 'Relay transmitted.'); return; }
      if (eq > LAST_EQ) { finish(false, 'The relay window closed.'); return; }
    }
    for (const u of units) if (u.active) stepUnit(u, p, dt);
  }
  // stun: throttle capped, steering wobbles (deterministic) — a setback, never a death sentence
  function modInput(inp) {
    if (!P || P.stunT <= 0) return;
    const k = P.stunT / PURSUIT.stun;
    inp.throttle = Math.min(inp.throttle, 0.35); inp.boost = false; inp.over = false;
    inp.steer = clamp(inp.steer * (1 - 0.5 * k) + Math.sin(P.t * 17) * 0.35 * k, -1, 1);
  }

  // per-frame visuals, lock HUD, spatial sound
  function frame(rdt, paused) {
    if (!P) return;
    const p = getPlayer(), W = innerWidth, H = innerHeight; let maxLock = 0, lockedN = 0;
    for (const u of units) {
      if (u.lanceT > 0) { u.lanceT -= rdt; if (u.lanceT <= 0) u.lance.visible = false; }
      if (!u.active) continue;
      u.path.frame(u.s, F);
      const dsP = u.path === p.path ? p.s - u.s : 99, climb = dsP > -4 && dsP < 30 ? 1 - Math.abs(dsP - 13) / 17 : 0;
      u.alt = (u.alt ?? 4.2) + ((4.2 + Math.max(0, climb) * 6) - (u.alt ?? 4.2)) * Math.min(1, rdt * 3);
      u.pos.copy(F.p).addScaledVector(F.r, u.x).addScaledVector(F.u, u.alt + Math.sin(u.t * 2.1 + u.id) * 0.3);
      const g = u.m.group; g.position.copy(u.pos);
      _m.lookAt(_w.copy(u.pos).sub(F.t), u.pos, F.u); g.quaternion.setFromRotationMatrix(_m);
      g.rotateZ(clamp(-u.vx * 0.04, -0.5, 0.5));
      // searchlight: sweeps on patrol, snaps to the player on lock (red)
      const locked = u.lock >= 1; if (locked) lockedN++; maxLock = Math.max(maxLock, u.lock);
      if (u.lock > 0.3) { u.m.beam.lookAt(p.pos); u.m.beam.rotateY(Math.PI); } else u.m.beam.rotation.set(-0.35, Math.sin(u.t * 0.8 + u.id) * 0.6, 0);
      u.m.coneMat.uniforms.uCol.value.setRGB(...(locked ? [1.6, 0.25, 0.15] : [0.7, 0.85, 1.0]));
      u.m.coneMat.uniforms.uI.value = 0.35 + u.lock * 0.9;
      // strike lane marker
      if (u.strike && u.state !== 'off') { u.strike.path.frame(u.strike.s, F2); u.strike.path.point(u.strike.s, u.strike.x, 0.3, u.marker.position); _m.lookAt(_w.copy(u.marker.position).add(F2.t), u.marker.position, F2.u); u.marker.quaternion.setFromRotationMatrix(_m); u.marker.visible = true; u.marker.material.opacity = u.strike.frozen ? 0.95 : 0.45 + 0.4 * Math.abs(Math.sin(u.t * 14)); u.marker.scale.set(1, 1, 1); }
      else u.marker.visible = false;
      if (u.lance.visible && u.strikeFrom) {} // lance drawn from unit to impact below
      // lock tag: on-screen ring, or clamped to the screen edge
      _v.copy(u.pos).project(camera); const behind = _v.z > 1;
      let sx = (_v.x * 0.5 + 0.5) * W, sy = (-_v.y * 0.5 + 0.5) * H;
      if (behind) { _w.copy(u.pos).sub(camera.position).applyQuaternion(_q.copy(camera.quaternion).invert()); sx = W / 2 + clamp(_w.x / Math.max(4, -_w.z) * W, -W / 2.4, W / 2.4) + (u.id - 1) * 70; sy = H - 40 - u.id * 8; }
      sx = clamp(sx, 30, W - 30); sy = clamp(sy, 30, H - 30);
      const show = u.lock > 0.02 && u.state !== 'disengage';
      u.tag.style.display = show ? 'block' : 'none';
      if (show) { u.tag.style.left = sx + 'px'; u.tag.style.top = sy + 'px'; u.tag.textContent = u.state === 'telegraph' ? '!!' : Math.round(u.lock * 100) + '%'; u.tag.style.borderColor = locked ? '#ff3a1a' : '#ffb35c'; u.tag.style.transform = `scale(${1.25 - u.lock * 0.4})`; }
      // engine voice: distance attenuation + stereo pan, pitch follows speed (bounded, no doppler jumps)
      const V = u.voice; if (V && audio.ctx) {
        const d = camera.position.distanceTo(u.pos), gain = paused ? 0 : 0.16 * Math.pow(clamp(1 - d / 420, 0, 1), 2);
        V.g.gain.setTargetAtTime(gain, audio.ctx.currentTime, 0.08);
        V.o.frequency.setTargetAtTime(52 + u.v * 0.35, audio.ctx.currentTime, 0.2); V.o2.frequency.setTargetAtTime(104.5 + u.v * 0.7, audio.ctx.currentTime, 0.2);
        if (V.pan) { _w.copy(u.pos).sub(camera.position).normalize(); _q.copy(camera.quaternion).invert(); _w.applyQuaternion(_q); V.pan.pan.setTargetAtTime(clamp(_w.x, -0.9, 0.9), audio.ctx.currentTime, 0.1); }
      }
    }
    // lock tone: beeps quicken as the strongest lock builds
    if (!paused && maxLock > 0.1 && !P.done) { P.toneT = (P.toneT || 0) - rdt; if (P.toneT <= 0) { audio.blip(maxLock >= 1 ? 990 : 660, 0.04, 'square', 0.03); P.toneT = maxLock >= 1 ? 0.18 : 0.6 - maxLock * 0.4; } }
    const relay = P.relayT > 0 && !P.done ? ` · RELAY ${Math.min(100, Math.round(P.relayT / 4 * 100))}%` : '';
    status.textContent = P.done ? '' : (lockedN ? `◢ LOCKED BY ${lockedN}` : maxLock > 0.05 ? '◢ BEING SCANNED' : P.detected ? '◢ HIDDEN' : '◢ RUNNING QUIET') + ` · HITS ${P.hits}/${PURSUIT.hitsToFail}` + relay;
  }

  function stop() { if (!P) return; P = null; hud.style.display = 'none'; for (const u of units) { u.active = false; u.m.group.visible = false; u.marker.visible = false; u.lance.visible = false; u.tag.style.display = 'none'; silence(u); } }
  const state = () => P && { t: +P.t.toFixed(1), hits: P.hits, dodges: P.dodges, cp: P.cp, lake: P.lake, cave: P.cave, relayT: +P.relayT.toFixed(1), done: P.done, detected: P.detected,
    units: units.filter((u) => u.active).map((u) => ({ id: u.id, state: u.state, strike: u.strike && { x: +u.strike.x.toFixed(1), frozen: u.strike.frozen, path: u.strike.path.name }, lock: +u.lock.toFixed(2), path: u.path.name, s: Math.round(u.s), x: +u.x.toFixed(1), v: Math.round(u.v), seen: u.seen })) };
  return { begin, step, modInput, frame, stop, state, active: () => !!P && !P.done, CHECKPOINTS };
}
