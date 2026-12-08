// HANGAR — ship showroom under neutral studio light. Six fixed angles + race distance, drag to orbit,
// live control surfaces (steer / brake / boost) and a paint picker that carries into races.
// Doubles as the asset-review stage: SIM.hangar(view) frames the same shots every time.
import * as THREE from '../vendor/three.module.js';
import { clamp, damp } from './util.js';
import { buildWorkshop } from './workshop.js';

// views: camera position + look target (game axes, nose toward −z); 'race' matches the chase-cam framing
export const VIEWS = {
  three: { pos: [7.8, 4.2, -8.6], look: [0, 0.55, 0], fov: 38 },
  front: { pos: [0, 1.3, -13], look: [0, 0.55, 0], fov: 34 },
  back: { pos: [0, 1.7, 13], look: [0, 0.55, 0], fov: 34 },
  left: { pos: [-13, 1.1, 0], look: [0, 0.55, 0], fov: 34 },
  right: { pos: [13, 1.1, 0], look: [0, 0.55, 0], fov: 34 },
  top: { pos: [0, 15, 0.01], look: [0, 0, 0], fov: 38 },
  race: { pos: [0, 3.3, 11.5], look: [0, 1.0, -6], fov: 74 },
};
export const VIEW_KEYS = ['three', 'front', 'back', 'left', 'right', 'top', 'race'];

function softboxEnv(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(40, 20, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.036, 0.04), side: THREE.BackSide })));
  const box = (w, h, x, y, z, ry, rx, i, col = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m);
  };
  box(14, 5, 0, 9.5, 0, 0, Math.PI / 2, 2.2);                 // overhead strip
  box(6, 9, 15, 4, -6, -Math.PI / 2, 0, 3.4, [1, 0.97, 0.92]); // key softbox
  box(5, 7, -15, 3, 4, Math.PI / 2, 0, 1.1, [0.85, 0.92, 1]);  // fill
  box(10, 2.2, 0, 2, 19, Math.PI, 0, 2.6, [0.9, 0.95, 1]);     // rim strip behind
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.035);
  pm.dispose();
  return rt.texture;
}

export class Hangar {
  constructor(renderer, buildModel, liveries) {
    this.buildModel = buildModel; this.liveries = liveries; this.paint = 0;
    const sc = this.scene = new THREE.Scene();
    sc.environment = softboxEnv(renderer);
    // backdrop: soft vertical gradient so the craft separates from the floor
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.05,0.052,0.058), vec3(0.012,0.013,0.016), smoothstep(-0.05, 0.6, h)); gl_FragColor = vec4(c, 1.0); }',
    })));
    // pad: matte disc with a faint ring grid, catches the shadow
    const pad = new THREE.Mesh(new THREE.CircleGeometry(16, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.82, metalness: 0.1 }));
    pad.receiveShadow = true; pad.position.y = -0.95; sc.add(pad);
    const rings = new THREE.Mesh(new THREE.RingGeometry(6.8, 6.86, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.55, 0.25).multiplyScalar(0.6) }));
    rings.position.y = -0.94; sc.add(rings);
    this.padGlow = new THREE.PointLight(0xff8a40, 6, 7, 1.6); this.padGlow.position.set(0, -0.6, 0); sc.add(this.padGlow);
    sc.add(new THREE.HemisphereLight(0xb8c4d6, 0x16120e, 0.35));
    const key = this.key = new THREE.DirectionalLight(0xfff2e4, 2.4); key.position.set(9, 12, -7); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
    sc.add(key);
    const rim = new THREE.DirectionalLight(0xbfd6ff, 1.6); rim.position.set(-6, 5, 12); sc.add(rim);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    this.view = 'three'; this.orbit = { yaw: 0, pitch: 0, dist: 1, auto: true }; this.t = 0;
    this.ctl = { steer: 0, brake: 0, boost: 0 }; this.anim = { steer: 0, flap: 0, petal: 0, len: 1 };
    this.setPaint(0);
    this.setView('three', true);
    this.workshop = buildWorkshop(sc); this.serviceT = 0; this.motion = true;
  }
  setPaint(i) {
    this.paint = (i + this.liveries.length) % this.liveries.length;
    if (this.model) { this.scene.remove(this.model.group); }
    this.model = this.buildModel(this.liveries[this.paint]);
    this.model.group.traverse((o) => { if (o.isMesh && o.castShadow !== false && !o.material.isShaderMaterial) o.castShadow = true; });
    this.scene.add(this.model.group);
    this.padGlow.color.setRGB(...this.liveries[this.paint].glow);
    this.onBuild?.(this.model, this.liveries[this.paint]);
    return this.liveries[this.paint];
  }
  setView(name, snap = false) {
    if (!VIEWS[name]) return;
    this.view = name; const v = VIEWS[name];
    const p = new THREE.Vector3(...v.pos), l = new THREE.Vector3(...v.look), d = p.clone().sub(l);
    this.target = { look: l, yaw: Math.atan2(d.x, d.z), pitch: Math.asin(clamp(d.y / d.length(), -1, 1)), dist: d.length(), fov: v.fov };
    this.orbit.auto = name === 'three'; if (this.mark) this.mark.visible = false;
    if (snap) { Object.assign(this.orbit, { yaw: this.target.yaw, pitch: this.target.pitch, dist: this.target.dist }); this.look = l.clone(); this.camera.fov = v.fov; }
  }
  // inspect a part: swing the camera in on a point of the craft and pulse a marker ring there
  focus(where, dist = 6) {
    // keep the whole craft in frame: aim between the hull centre and the part, swing toward the part's side
    const l = new THREE.Vector3(...where).lerp(new THREE.Vector3(0, 0.4, 0), 0.55), side = where[0] < -0.5 ? -1 : 1;
    this.target = { look: l, yaw: where[2] > 2 ? 0.55 * side : where[2] < -2 ? Math.PI - 0.7 : 1.15 * side, pitch: 0.38, dist: dist * 1.75, fov: 32 };
    this.orbit.auto = false; this.view = 'part'; this.serviceT = Math.max(this.serviceT, 0.8);

  }
  drag(dx, dy) { this.orbit.auto = false; this.target.yaw -= dx * 0.006; this.target.pitch = clamp(this.target.pitch + dy * 0.005, -0.15, 1.45); }
  zoom(d) { this.target.dist = clamp(this.target.dist * (1 + d * 0.001), 6, 30); }
  update(dt, aspect) {
    this.serviceT = Math.max(0, this.serviceT - dt);
    this.workshop.update(this.t, this.serviceT, this.motion, this.job);
    if (!this.motion) dt = 0;
    this.t += dt; const o = this.orbit, T = this.target;
    if (this.mark && this.view === 'part') { this.markT += dt; this.mark.visible = true; this.mark.lookAt(this.camera.position); const k = 1 + 0.25 * Math.sin(this.markT * 5); this.mark.scale.setScalar(k); this.mark.material.opacity = 0.5 + 0.4 * Math.sin(this.markT * 5); }
    if (o.auto) T.yaw += dt * 0.18;
    o.yaw = damp(o.yaw, T.yaw, 5, dt); o.pitch = damp(o.pitch, T.pitch, 5, dt); o.dist = damp(o.dist, T.dist, 5, dt);
    this.look = this.look || T.look.clone(); this.look.lerp(T.look, 1 - Math.exp(-5 * dt));
    const cp = Math.cos(o.pitch), framing = Math.max(1, 1.35 / aspect);
    this.camera.position.set(this.look.x + Math.sin(o.yaw) * cp * o.dist * framing, this.look.y + Math.sin(o.pitch) * o.dist * framing, this.look.z + Math.cos(o.yaw) * cp * o.dist * framing);
    this.camera.lookAt(this.look); this.camera.fov = damp(this.camera.fov, T.fov, 5, dt); this.camera.aspect = aspect;
    // optional screen-space shift so the craft centres in the space left of the side panel
    this.shiftNow = damp(this.shiftNow || 0, innerWidth >= 760 ? (this.shiftX || 0) : 0, 6, dt || 0.016);
    if (Math.abs(this.shiftNow) > 0.5) this.camera.setViewOffset(innerWidth, innerHeight, this.shiftNow, 0, innerWidth, innerHeight); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    // craft: gentle hover bob + live control surfaces
    const m = this.model, g = m.group, A = this.anim, C = this.ctl;
    g.position.y = Math.sin(this.t * 1.6) * 0.06; g.rotation.z = Math.sin(this.t * 0.9) * 0.012;
    const idle = this.orbit.auto ? Math.sin(this.t * 0.7) * 0.6 : 0;
    A.steer = damp(A.steer, C.steer || idle, 8, dt); A.flap = damp(A.flap, C.brake, 9, dt); A.petal = damp(A.petal, C.boost ? 0.7 : 0.05, 7, dt);
    for (const f of m.fins) f.rotation.y = -A.steer * 0.42;
    for (const c of m.canards) c.rotation.y = -A.steer * 0.3;
    for (const f of m.flaps) f.rotation.x = -A.flap * 0.9;
    for (const pv of m.petals) pv.rotation.set(0, A.petal * 0.55, pv.userData.a, 'ZYX');
    if (m.syncPetals) m.syncPetals();
    const pulse = 0.85 + 0.15 * Math.sin(this.t * 23) * Math.sin(this.t * 7.3), boost = C.boost ? 1 : 0;
    A.len = damp(A.len, 0.9 + boost * 3.2, 6, dt);
    const outer = boost ? [0.25, 0.6, 1.4] : m.glowCol.toArray();
    for (const ex of m.exhaust) {
      ex.scale.set(1, 1, A.len); const u = ex.material.uniforms;
      u.uCore.value.setRGB(1.2, 0.9, 0.6).multiplyScalar(1.3); u.uOuter.value.setRGB(...outer).multiplyScalar(1.4); u.uPow.value = (0.5 + boost * 0.6) * pulse; u.uOver.value = boost * 0.45;
    }
    m.nozzleMat.color.setRGB(...outer).multiplyScalar(2.6 * pulse);
    m.padMat.color.copy(m.glowCol).multiplyScalar(1.6 * pulse);
    m.ventMat.color.setRGB(0.06 + boost * 1.2, 0.05 + boost * 0.4, 0.04);
    if (m.brakeMat) m.brakeMat.color.setRGB(0.9 + A.flap * 7, 0.04 + A.flap * 0.3, 0.02);
    for (let k = 0; k < 8; k++) m.cells.instanceColor.setXYZ(k, 0.55 * pulse, 1.6 * pulse, 2.4 * pulse);
    m.cells.instanceColor.needsUpdate = true;
    m.ugMat.uniforms.uI.value = 0.7 * pulse;
  }
}
