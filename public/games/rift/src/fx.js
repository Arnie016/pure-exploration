// Particles (additive + alpha pools, velocity-stretched billboards), debris chunks,
// shockwaves, and the screen-crack canvas.
import * as THREE from '../vendor/three.module.js';
import { clamp, rng } from './util.js';
import { addBlend, std, TEX } from './materials.js';

const VS = /* glsl */`
attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec2 iSize;
varying vec4 vCol; varying vec2 vUv;
void main(){
  vCol = iCol; vUv = position.xy + 0.5;
  vec4 c = viewMatrix * vec4(iPos, 1.0);
  vec3 vv = (viewMatrix * vec4(iVel, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 ax = sp > 1e-3 ? vv.xy / sp : vec2(0.0, 1.0);
  vec2 px = vec2(-ax.y, ax.x);
  float len = iSize.x + sp * iSize.y;
  c.xy += px * position.x * iSize.x + ax * position.y * len;
  gl_Position = projectionMatrix * c;
}`;
const FS_ADD = `varying vec4 vCol; varying vec2 vUv; void main(){ vec2 q = vUv - 0.5; float d = length(q * vec2(2.0, 2.0)); float a = smoothstep(1.0, 0.0, d); a *= a; gl_FragColor = vec4(vCol.rgb * vCol.a * a, 1.0); }`;
const FS_ALPHA = `uniform sampler2D uNoise; varying vec4 vCol; varying vec2 vUv; void main(){ vec2 q = vUv - 0.5; float d = length(q) * 2.0; float n = texture2D(uNoise, vUv * 0.6 + vCol.rg * 3.0).r; float a = smoothstep(1.0, 0.2, d) * (0.5 + n * 0.8); gl_FragColor = vec4(vCol.rgb, a * vCol.a); }`;

class Pool {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max * 2);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(this.vel, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.InstancedBufferAttribute(this.size, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iVel', this.aVel); g.setAttribute('iCol', this.aCol); g.setAttribute('iSize', this.aSize);
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: additive ? FS_ADD : FS_ALPHA, uniforms: { uNoise: { value: TEX.noise } }, transparent: true, depthWrite: false });
    if (additive) addBlend(mat);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 12 : 11;
    this.geo = g;
  }
  spawn(p, v, rgb, a, life, size, stretch = 0, grav = 0, drag = 0, grow = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.col[i * 4] = rgb[0]; this.col[i * 4 + 1] = rgb[1]; this.col[i * 4 + 2] = rgb[2]; this.col[i * 4 + 3] = a;
    this.size[i * 2] = size; this.size[i * 2 + 1] = stretch;
    this.life[i] = this.maxLife[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.a0[i] = a;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.kill(i); continue; }
      const k = i * 3, dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k] *= dr; this.vel[k + 1] = this.vel[k + 1] * dr - this.grav[i] * dt; this.vel[k + 2] *= dr;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.col[i * 4 + 3] = this.a0[i] * (t < 0.7 ? t / 0.7 : 1) * (t > 0.9 && this.grow[i] > 0 ? (1 - t) * 10 : 1);
      this.size[i * 2] += this.grow[i] * dt;
      i++;
    }
    this.geo.instanceCount = this.n;
    this.aPos.needsUpdate = this.aVel.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
    for (const a of [this.aPos, this.aVel, this.aCol, this.aSize]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, this.n * a.itemSize); }
  }
  kill(i) {
    const j = --this.n; if (i === j) return;
    for (let c = 0; c < 3; c++) { this.pos[i * 3 + c] = this.pos[j * 3 + c]; this.vel[i * 3 + c] = this.vel[j * 3 + c]; }
    for (let c = 0; c < 4; c++) this.col[i * 4 + c] = this.col[j * 4 + c];
    this.size[i * 2] = this.size[j * 2]; this.size[i * 2 + 1] = this.size[j * 2 + 1];
    this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.grow[i] = this.grow[j]; this.a0[i] = this.a0[j];
  }
  clear() { this.n = 0; this.geo.instanceCount = 0; }
}

const _v = new THREE.Vector3(), _p = new THREE.Vector3();
export class FX {
  constructor(scene, quality) {
    const q = quality === 'low' ? 0.5 : 1;
    this.add = new Pool(Math.floor(5000 * q), true); this.alpha = new Pool(Math.floor(2200 * q), false);
    scene.add(this.add.mesh, this.alpha.mesh);
    // debris chunks
    const dg = new THREE.DodecahedronGeometry(0.5, 0);
    this.debris = new THREE.InstancedMesh(dg, std({ color: 0x4a4440, roughness: 0.6, metalness: 0.5 }, {}), 160); this.debris.count = 160; this.debris.castShadow = true;
    this.deb = Array.from({ length: 160 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1 }));
    this.debI = 0; this.debris.frustumCulled = false; scene.add(this.debris);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 160; i++) this.debris.setMatrixAt(i, zero);
    // shockwave rings
    this.rings = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), addBlend(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })));
      m.visible = false; scene.add(m); this.rings.push({ m, t: 0 });
    }
    this.r = rng(5);
  }
  sparks(p, dir, n, speed = 30, col = [3.5, 1.6, 0.5]) {
    for (let i = 0; i < n; i++) {
      _v.set(dir.x + (this.r() - 0.5) * 1.3, dir.y + this.r() * 0.9, dir.z + (this.r() - 0.5) * 1.3).normalize().multiplyScalar(speed * (0.3 + this.r()));
      this.add.spawn(p, _v, col, 1, 0.25 + this.r() * 0.5, 0.06 + this.r() * 0.05, 0.035, 18, 1.5);
    }
  }
  glow(p, col, size, life) { this.add.spawn(p, _v.set(0, 0, 0), col, 1, life, size, 0, 0, 0, size * 0.5); }
  burst(p, col, n, speed, life = 0.8, size = 0.25) {
    for (let i = 0; i < n; i++) { _v.set(this.r() - 0.5, this.r() - 0.3, this.r() - 0.5).normalize().multiplyScalar(speed * (0.4 + this.r())); this.add.spawn(p, _v, col, 1, life * (0.5 + this.r()), size, 0.02, 6, 2.5); }
  }
  smoke(p, n, col = [0.12, 0.11, 0.1], size = 2.5, up = 4, a = 0.5) {
    for (let i = 0; i < n; i++) { _v.set((this.r() - 0.5) * 3, up * (0.5 + this.r()), (this.r() - 0.5) * 3); _p.copy(p).add(_v.clone().multiplyScalar(0.3)); this.alpha.spawn(_p, _v, col, a, 1.8 + this.r() * 2, size * (0.6 + this.r() * 0.6), 0, -0.5, 0.6, size * 1.2); }
  }
  spray(p, vel, n, col = [0.75, 0.82, 0.86]) {
    for (let i = 0; i < n; i++) { _v.copy(vel).add(new THREE.Vector3((this.r() - 0.5) * 8, 4 + this.r() * 10, (this.r() - 0.5) * 8)); this.alpha.spawn(p, _v, col, 0.35, 0.7 + this.r() * 0.7, 0.8 + this.r() * 1.2, 0.02, 18, 1.2, 2.5); }
  }
  chunk(p, v, s = 1) {
    const d = this.deb[this.debI]; this.debI = (this.debI + 1) % this.deb.length;
    d.life = 3 + this.r() * 2; d.p.copy(p); d.v.copy(v); d.r.set(this.r() * 6, this.r() * 6, this.r() * 6); d.w.set((this.r() - 0.5) * 14, (this.r() - 0.5) * 14, (this.r() - 0.5) * 14); d.s = s * (0.5 + this.r());
  }
  shock(p, normal, size, col) {
    const r = this.rings.find((x) => x.t <= 0) || this.rings[0];
    r.t = 0.6; r.size = size; r.m.position.copy(p); r.m.lookAt(p.clone().add(normal)); r.m.material.color.setRGB(...col); r.m.visible = true;
  }
  explosion(p, scale = 1) {
    this.glow(p, [6, 2.5, 0.8], 9 * scale, 0.35);
    for (let i = 0; i < 70 * scale; i++) { _v.set(this.r() - 0.5, this.r() - 0.2, this.r() - 0.5).normalize().multiplyScalar(12 + this.r() * 30); this.add.spawn(p, _v, [4, 1.4 + this.r(), 0.3], 1, 0.4 + this.r() * 0.6, 1.2 + this.r() * 2, 0.01, -2, 3, 3); }
    this.sparks(p, new THREE.Vector3(0, 1, 0), 90 * scale, 45);
    this.smoke(p, 26 * scale, [0.09, 0.08, 0.075], 4, 7, 0.65);
    for (let i = 0; i < 14 * scale; i++) this.chunk(p, new THREE.Vector3((this.r() - 0.5) * 40, 10 + this.r() * 25, (this.r() - 0.5) * 40), 0.9);
    this.shock(p, new THREE.Vector3(0, 1, 0), 30 * scale, [2.5, 1.2, 0.5]);
  }
  update(dt, heightAt) {
    this.add.update(dt); this.alpha.update(dt);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < this.deb.length; i++) {
      const d = this.deb[i];
      if (d.life <= 0) continue;
      d.life -= dt; d.v.y -= 26 * dt; d.p.addScaledVector(d.v, dt);
      const g = heightAt ? heightAt(d.p.x, d.p.z) : -1e9;
      if (d.p.y < g + 0.3) { d.p.y = g + 0.3; d.v.y = Math.abs(d.v.y) * 0.35; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.6); }
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      q.setFromEuler(d.r); s.setScalar(d.life > 0 ? d.s * Math.min(1, d.life) : 0); m.compose(d.p, q, s); this.debris.setMatrixAt(i, m);
    }
    this.debris.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      if (r.t <= 0) { r.m.visible = false; continue; }
      r.t -= dt; const k = 1 - r.t / 0.6; r.m.scale.setScalar(1 + k * r.size); r.m.material.opacity = 1;
      r.m.material.color.multiplyScalar(0.9);
    }
  }
  clear() { this.add.clear(); this.alpha.clear(); for (const d of this.deb) d.life = 0; }
}

// Screen cracks: R = sharp line, G = soft glow used for refraction gradient.
export class Cracks {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 1024; this.c.height = 576; this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false;
    this.r = rng(17); this.energy = 0; this.fadeT = 0; this.count = 0;
  }
  hit(nx, ny, power) {
    const g = this.g, r = this.r, W = 1024, H = 576, cx = nx * W, cy = ny * H;
    const rays = 4 + Math.floor(power * 5), maxL = 60 + power * 230;
    const tips = [];
    const ray = (x, y, ang, L, w, depth) => {
      const pts = [[x, y]]; let a = ang, d = 0;
      while (d < L) { const seg = 6 + r() * 22; a += (r() - 0.5) * 0.5; x += Math.cos(a) * seg; y += Math.sin(a) * seg; d += seg; pts.push([x, y]);
        if (depth < 1 && r() < 0.12) ray(x, y, a + (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.6), (L - d) * 0.6, w * 0.7, depth + 1); }
      for (const pass of [0, 1]) {
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = pass ? 'rgba(0,255,0,0.28)' : `rgba(255,0,0,${0.55 * w + 0.2})`; g.lineWidth = pass ? 6 * w : 0.8 * w;
        if (pass) { g.filter = 'blur(4px)'; } else g.filter = 'none';
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke();
      }
      g.filter = 'none';
      return pts;
    };
    for (let i = 0; i < rays; i++) { const pts = ray(cx, cy, (i / rays) * Math.PI * 2 + r() * 0.5, maxL * (0.4 + r() * 0.6), 1, 0); tips.push(pts); }
    // spiderweb rings
    for (const frac of power > 0.8 ? [0.22] : []) {
      g.strokeStyle = 'rgba(255,0,0,0.45)'; g.lineWidth = 0.7; g.beginPath();
      tips.forEach((pts, i) => { const p = pts[Math.min(pts.length - 1, Math.floor(pts.length * frac))]; i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); });
      g.closePath(); g.stroke();
    }
    g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(160,255,0,0.6)'; g.beginPath(); g.arc(cx, cy, 2 + power * 3, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-over';
    this.tex.needsUpdate = true; this.energy = Math.min(1.5, this.energy + power); this.count++;
  }
  update(dt, heal = 0.35) {
    this.fadeT += dt;
    if (this.energy > 0.001 && this.fadeT > 0.12) {
      const g = this.g; g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${clamp(heal * this.fadeT, 0.005, 0.3)})`;
      g.fillRect(0, 0, 1024, 576); g.globalCompositeOperation = 'source-over';
      this.energy *= Math.exp(-heal * this.fadeT * 2); this.fadeT = 0; this.tex.needsUpdate = true;
      if (this.energy < 0.01) { g.clearRect(0, 0, 1024, 576); this.energy = 0; }
    }
  }
  clear() { this.g.clearRect(0, 0, 1024, 576); this.energy = 0; this.count = 0; this.tex.needsUpdate = true; }
}
