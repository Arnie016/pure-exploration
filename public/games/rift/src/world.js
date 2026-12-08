// World: carved terrain (tiled heightfield), sky dome, far silhouette layers, lake,
// lights, chapter presets, zone blending and GPU weather.
import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, smoothstep, fbm2, ridged2, noise2, rng, damp } from './util.js';
import { STEP, ZONE } from './track.js';
import { G, std, TEX, addBlend } from './materials.js';
import { terrainSplat } from './terrain-tex.js';
import { NOISE, SKY_UNIFORMS, SKY_FN, FOG_FN } from './shaders.js';
import { LAKE_WAVE_GLSL } from './lake-waves.js';

export const EXT = 1800;
const col = (r, g, b) => new THREE.Color(r, g, b);
const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export const PRESETS = {
  dusk: {
    name: 'GOLDEN HOUR', lightDir: dir(-0.42, 0.2, -0.89), skySunDir: dir(-0.42, 0.17, -0.89), sunCol: col(1.0, 0.6, 0.34), sunI: 4.2,
    hemiSky: col(0.42, 0.52, 0.72), hemiGnd: col(0.11, 0.1, 0.08), hemiI: 0.7,
    zen: col(0.06, 0.13, 0.28), hor: col(0.74, 0.56, 0.45), gnd: col(0.08, 0.075, 0.07),
    fog: col(0.29, 0.32, 0.35), fogSun: col(0.95, 0.6, 0.36), fogD: 0.0010, fogH: 2, fogFall: 0.016, haze: 0.00003,
    planet: dir(0.55, 0.38, -0.72), ringN: dir(0.25, 1, 0.35), sunSize: 0.0009,
    night: 0, storm: 0.08, rain: 0, lightning: 0, bio: 0.3, wet: 0, motes: 0.4, exposure: 1.0,
    grade: { shadow: col(0.0, 0.025, 0.05), high: col(1.04, 0.99, 0.93), sat: 1.06, contrast: 1.1 },
  },
  storm: {
    name: 'THE DROWNING SKY', lightDir: dir(0.25, 0.55, -0.8), skySunDir: dir(0.25, 0.55, -0.8), sunCol: col(0.55, 0.64, 0.75), sunI: 0.9,
    hemiSky: col(0.36, 0.44, 0.52), hemiGnd: col(0.06, 0.07, 0.07), hemiI: 0.7,
    zen: col(0.06, 0.08, 0.1), hor: col(0.2, 0.24, 0.28), gnd: col(0.05, 0.05, 0.05),
    fog: col(0.17, 0.21, 0.24), fogSun: col(0.3, 0.36, 0.42), fogD: 0.0042, fogH: 6, fogFall: 0.01, haze: 0.00018,
    planet: dir(0.55, 0.38, -0.72), ringN: dir(0.25, 1, 0.35), sunSize: 0.0009,
    night: 0.2, storm: 1, rain: 1, lightning: 1, bio: 0.55, wet: 1, motes: 0, exposure: 1.25,
    grade: { shadow: col(0.0, 0.03, 0.05), high: col(0.95, 1.0, 1.05), sat: 0.85, contrast: 1.1 },
  },
  night: {
    name: 'BLOOMFALL', lightDir: dir(0.45, 0.6, -0.55), skySunDir: dir(-0.2, -0.22, -0.95), sunCol: col(0.42, 0.58, 1.0), sunI: 0.55,
    hemiSky: col(0.12, 0.2, 0.42), hemiGnd: col(0.03, 0.04, 0.06), hemiI: 0.45,
    zen: col(0.004, 0.008, 0.028), hor: col(0.03, 0.06, 0.14), gnd: col(0.01, 0.015, 0.02),
    fog: col(0.025, 0.045, 0.08), fogSun: col(0.09, 0.14, 0.3), fogD: 0.0026, fogH: 2, fogFall: 0.016, haze: 0.00008,
    planet: dir(0.5, 0.42, -0.75), ringN: dir(0.25, 1, 0.35), sunSize: 0.0009,
    night: 1, storm: 0, rain: 0, lightning: 0, bio: 1.0, wet: 0.2, motes: 1, exposure: 1.4,
    grade: { shadow: col(0.0, 0.02, 0.07), high: col(0.95, 1.0, 1.08), sat: 1.15, contrast: 1.06 },
  },
};

// Two additional race atmospheres on the existing circuit, not new map geometry.
PRESETS.dawn = { ...PRESETS.dusk, name: 'FIRST LIGHT',
  lightDir: dir(0.65, 0.23, -0.55), skySunDir: dir(0.65, 0.2, -0.55),
  sunCol: col(1, 0.82, 0.62), sunI: 3.3, zen: col(0.12, 0.24, 0.4), hor: col(0.75, 0.72, 0.64),
  fog: col(0.38, 0.47, 0.5), fogSun: col(0.95, 0.8, 0.64), fogD: 0.0015,
  bio: 0.16, motes: 0.2, wet: 0.3, exposure: 1.05,
  grade: { shadow: col(0, 0.015, 0.035), high: col(1, 1, 0.98), sat: 0.98, contrast: 1.07 } };
PRESETS.afterstorm = { ...PRESETS.storm, name: 'AFTER THE RAIN',
  sunI: 2.4, sunCol: col(0.92, 0.92, 0.84), zen: col(0.1, 0.19, 0.26), hor: col(0.49, 0.6, 0.62),
  fog: col(0.28, 0.38, 0.4), fogSun: col(0.72, 0.79, 0.72), fogD: 0.002,
  night: 0, storm: 0.32, rain: 0.15, lightning: 0, bio: 0.38, motes: 0.35, exposure: 1.1,
  grade: { shadow: col(0, 0.025, 0.025), high: col(1.01, 1.02, 0.97), sat: 0.95, contrast: 1.08 } };

// More race conditions (same circuits, different light, air and colour).
PRESETS.mist = { ...PRESETS.dawn, name: 'MISTFALL',
  sunI: 1.9, sunCol: col(0.95, 0.9, 0.82), zen: col(0.2, 0.27, 0.33), hor: col(0.62, 0.66, 0.66),
  fog: col(0.5, 0.55, 0.56), fogSun: col(0.85, 0.82, 0.74), fogD: 0.0046, fogH: 12, fogFall: 0.01, haze: 0.00012,
  bio: 0.28, motes: 0.7, wet: 0.5, exposure: 1.12,
  grade: { shadow: col(0.01, 0.025, 0.035), high: col(1.0, 1.0, 0.98), sat: 0.86, contrast: 1.04 } };
PRESETS.ember = { ...PRESETS.dusk, name: 'EMBERFALL',
  lightDir: dir(-0.5, 0.14, -0.85), skySunDir: dir(-0.5, 0.11, -0.85), sunCol: col(1.0, 0.42, 0.2), sunI: 3.6,
  zen: col(0.09, 0.06, 0.12), hor: col(0.82, 0.36, 0.2), fog: col(0.32, 0.2, 0.16), fogSun: col(1.0, 0.46, 0.24), fogD: 0.0017,
  bio: 0.55, motes: 1, exposure: 1.04,
  grade: { shadow: col(0.03, 0.01, 0.03), high: col(1.08, 0.95, 0.86), sat: 1.14, contrast: 1.12 } };
PRESETS.eclipse = { ...PRESETS.night, name: 'RINGSHADOW',
  sunCol: col(0.72, 0.56, 1.0), sunI: 0.95, zen: col(0.02, 0.012, 0.05), hor: col(0.2, 0.09, 0.24),
  fog: col(0.07, 0.045, 0.11), fogSun: col(0.32, 0.16, 0.42), fogD: 0.0022,
  night: 0.75, bio: 0.95, motes: 0.85, exposure: 1.32,
  grade: { shadow: col(0.02, 0.0, 0.06), high: col(1.0, 0.95, 1.08), sat: 1.22, contrast: 1.08 } };

// ---------------- terrain ----------------
function natural(x, z) {
  let h = 26 + fbm2(x * 0.0011, z * 0.0011, 5) * 75;
  const m = ridged2(x * 0.0019 + 3.1, z * 0.0019 - 1.7, 5); h += m * m * 190;
  const e = Math.max(Math.abs(x), Math.abs(z));
  h += smoothstep(1250, 1780, e) * 330 * (0.6 + 0.4 * fbm2(x * 0.004, z * 0.004, 3));
  const ex = (x + 960) / 215, ez = (z + 170) / 450, t = Math.sqrt(ex * ex + ez * ez);
  h = lerp(-18, h, smoothstep(0.72, 1.35, t));
  const dc = Math.hypot(x - 860, z + 1380); h += 220 * Math.exp(-((dc / 300) ** 2));
  return h;
}

export function buildTerrain(track, quality) {
  const N = 641, cell = (2 * EXT) / (N - 1);
  const H = new Float32Array(N * N), dmin = new Float32Array(N * N).fill(1e9);
  const sY = new Float32Array(N * N), lat = new Float32Array(N * N), bnk = new Float32Array(N * N), shw = new Float32Array(N * N);
  const szone = new Uint8Array(N * N).fill(255);
  // stamp every 2nd sample of every path
  for (const path of track.paths) {
    for (let i = 0; i < path.n; i += 2) {
      const k = i * 3, px = path.p[k], py = path.p[k + 1], pz = path.p[k + 2];
      const hw = path.hw[i], zone = path.zone[i], R = hw + (zone === ZONE.ridge ? 80 : 60);
      const cx = Math.round((px + EXT) / cell), cz = Math.round((pz + EXT) / cell), rc = Math.ceil(R / cell);
      const rx = path.r[k], rz = path.r[k + 2], rl = Math.hypot(rx, rz) || 1;
      for (let gz = Math.max(0, cz - rc); gz <= Math.min(N - 1, cz + rc); gz++) {
        const wz = gz * cell - EXT;
        for (let gx = Math.max(0, cx - rc); gx <= Math.min(N - 1, cx + rc); gx++) {
          const wx = gx * cell - EXT, d = Math.hypot(wx - px, wz - pz);
          const q = gz * N + gx;
          // prefer carved (non-cave) samples near mouths: cave only wins when clearly nearer
          const dd = zone === ZONE.cave ? d + 3 : d;
          if (dd < dmin[q]) { dmin[q] = dd; sY[q] = py; lat[q] = ((wx - px) * rx + (wz - pz) * rz) / rl; bnk[q] = path.bank[i]; shw[q] = hw; szone[q] = zone; }
        }
      }
    }
  }
  const caveMask = new Float32Array(512 * 512 * 4);
  for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
    const q = gz * N + gx, x = gx * cell - EXT, z = gz * cell - EXT;
    let h = natural(x, z);
    if (track.open) h = track.circuit === 'coast' ? h * 0.27 : h * 0.65;
    if (szone[q] !== 255) {
      const d = dmin[q], hw = shw[q], zone = szone[q];
      if (zone === ZONE.cave) {
        if (d < hw + 70) h = Math.max(h, sY[q] + 62 + 30 * smoothstep(hw, hw + 70, d) + fbm2(x * 0.02, z * 0.02, 3) * 10);
      } else {
        const floorY = zone === ZONE.lake ? -7 : sY[q] - lat[q] * Math.sin(bnk[q]) - 0.7 + noise2(x * 0.05, z * 0.05) * 0.25;
        const ramp = track.open ? 135 : zone === ZONE.ridge ? 70 : zone === ZONE.lake ? 45 : 36;
        const t = smoothstep(hw + 1.5, hw + ramp, d);
        let outside = h;
        if (!track.open && zone !== ZONE.ridge && zone !== ZONE.lake) outside = Math.max(h, floorY + 8 + 22 * (0.5 + 0.5 * fbm2(x * 0.01, z * 0.01, 3)));
        if (!track.open && zone === ZONE.ridge) outside = d < hw + 12 ? Math.max(h, floorY - 1) : h; // lip then drop-off
        h = lerp(floorY, outside, t);
      }
    }
    H[q] = h;
  }
  // cave discard mask (512² over extent): R floor, G flag, B ceiling
  const cave = track.cave;
  for (let i = 0; i < cave.n; i++) {
    if (cave.zone[i] !== ZONE.cave) continue;
    const k = i * 3, px = cave.p[k], py = cave.p[k + 1], pz = cave.p[k + 2], hw = cave.hw[i] + 5;
    const m = 512, c = (2 * EXT) / m, cx = Math.round((px + EXT) / c), cz = Math.round((pz + EXT) / c), rc = Math.ceil(hw / c) + 1;
    for (let gz = cz - rc; gz <= cz + rc; gz++) for (let gx = cx - rc; gx <= cx + rc; gx++) {
      if (gx < 0 || gz < 0 || gx >= m || gz >= m) continue;
      if (Math.hypot(gx * c - EXT - px, gz * c - EXT - pz) > hw + 2) continue;
      const o = (gz * m + gx) * 4; caveMask[o] = py - 3; caveMask[o + 1] = 1; caveMask[o + 2] = py + 34; caveMask[o + 3] = 1;
    }
  }
  const maskTex = new THREE.DataTexture(caveMask, 512, 512, THREE.RGBAFormat, THREE.FloatType);
  maskTex.magFilter = maskTex.minFilter = THREE.NearestFilter; maskTex.needsUpdate = true;
  G.uCaveMask.value = maskTex;

  const heightAt = (x, z) => {
    const fx = clamp((x + EXT) / cell, 0, N - 1.001), fz = clamp((z + EXT) / cell, 0, N - 1.001);
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, q = iz * N + ix;
    return lerp(lerp(H[q], H[q + 1], tx), lerp(H[q + N], H[q + N + 1], tx), tz);
  };
  const trackDist = (x, z) => { const ix = clamp(Math.round((x + EXT) / cell), 0, N - 1), iz = clamp(Math.round((z + EXT) / cell), 0, N - 1); const q = iz * N + ix; return [dmin[q], shw[q], szone[q]]; };

  // colours + glow per vertex
  const colors = new Float32Array(N * N * 3), glow = new Float32Array(N * N), normals = new Float32Array(N * N * 3);
  const splat = new Float32Array(N * N * 4);   // PBR layer weights: forest ground · rock · track mud · wet shore (terrain-tex.js)
  const c = new THREE.Color();
  for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
    const q = gz * N + gx, x = gx * cell - EXT, z = gz * cell - EXT;
    const hl = H[gz * N + Math.max(0, gx - 1)], hr = H[gz * N + Math.min(N - 1, gx + 1)];
    const hd = H[Math.max(0, gz - 1) * N + gx], hu = H[Math.min(N - 1, gz + 1) * N + gx];
    let nx = hl - hr, ny = 2 * cell, nz = hd - hu; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    normals[q * 3] = nx; normals[q * 3 + 1] = ny; normals[q * 3 + 2] = nz;
    const h = H[q], slope = 1 - ny, n1 = fbm2(x * 0.02, z * 0.02, 3), n2 = noise2(x * 0.11, z * 0.11);
    // jungle moss
    c.setRGB(0.045 + n1 * 0.02, 0.095 + n1 * 0.05 + n2 * 0.012, 0.035);
    if (n1 > 0.15) c.lerp(new THREE.Color(0.07, 0.15, 0.06), 0.5);
    // rock on slopes
    const rk = smoothstep(0.32, 0.55, slope + n2 * 0.08);
    c.lerp(new THREE.Color(0.13 + n1 * 0.04, 0.12 + n1 * 0.03, 0.11), rk);
    // high peaks paler
    c.lerp(new THREE.Color(0.24, 0.23, 0.22), smoothstep(160, 320, h) * rk);
    // track floor: packed earth + flagstone tint
    const d = dmin[q], hw = shw[q], zone = szone[q];
    if (zone !== 255 && zone !== ZONE.cave) {
      const f = 1 - smoothstep(hw - 2, hw + 4, d);
      c.lerp(new THREE.Color(0.16 + n2 * 0.03, 0.135, 0.105), f * 0.85);
    }
    // lake bed + wet shoreline
    if (h < 1.5) c.lerp(new THREE.Color(0.06, 0.07, 0.05), smoothstep(1.5, -2, h));
    colors[q * 3] = c.r; colors[q * 3 + 1] = c.g; colors[q * 3 + 2] = c.b;
    {
      const trackF = zone !== 255 && zone !== ZONE.cave ? 1 - smoothstep(hw - 2, hw + 6, d) : 0;
      const wet = smoothstep(2.5, -1.5, h), rock = rk * (1 - wet);
      const mud = trackF * (1 - rock) * (1 - wet), ground = Math.max(0, 1 - rock - mud - wet);
      const sum = ground + rock + mud + wet || 1;
      splat[q * 4] = ground / sum; splat[q * 4 + 1] = rock / sum; splat[q * 4 + 2] = mud / sum; splat[q * 4 + 3] = wet / sum;
    }
    // bioluminescent moss: flat ground just off the corridor + random patches
    let gl = 0;
    if (slope < 0.25 && h > 0.5) {
      const off = zone !== 255 ? smoothstep(hw + 2, hw + 8, d) * (1 - smoothstep(hw + 30, hw + 60, d)) : 0;
      gl = clamp((noise2(x * 0.045, z * 0.045) - 0.25) * 2.2, 0, 1) * (0.3 + off);
    }
    glow[q] = gl;
  }

  // tiles
  const T = 10, per = (N - 1) / T, group = new THREE.Group();
  // PBR splat replaces the procedural ground map; until the arrays stream in (uTOn = 0) the vertex palette shows alone
  const mat = terrainSplat(std({ vertexColors: true, roughness: 0.93, metalness: 0, emissive: 0x000000 }, { glow: true, cave: true, wet: true }), quality !== 'low');
  for (let tz = 0; tz < T; tz++) for (let tx = 0; tx < T; tx++) {
    const V = per + 1, pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3), colA = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), gA = new Float32Array(V * V), spA = new Float32Array(V * V * 4);
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const gx = tx * per + i, gz = tz * per + j, q = gz * N + gx, o = j * V + i;
      const x = gx * cell - EXT, z = gz * cell - EXT;
      pos[o * 3] = x; pos[o * 3 + 1] = H[q]; pos[o * 3 + 2] = z;
      for (let k = 0; k < 3; k++) { nor[o * 3 + k] = normals[q * 3 + k]; colA[o * 3 + k] = colors[q * 3 + k]; }
      uv[o * 2] = x / 16; uv[o * 2 + 1] = z / 16; gA[o] = glow[q];
      for (let k = 0; k < 4; k++) spA[o * 4 + k] = splat[q * 4 + k];
    }
    const idx = [];
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
      const a = j * V + i, b = a + 1, cc = a + V, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colA, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('glow', new THREE.BufferAttribute(gA, 1)); g.setAttribute('splat', new THREE.BufferAttribute(spA, 4)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; group.add(m);
  }
  group.name = 'terrain';
  // depth texture for water shading (0 = surface, 1 = deep)
  const D = 256, dd = new Uint8Array(D * D * 4);
  for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
    const x = (i / (D - 1)) * 2 * EXT - EXT, z = (j / (D - 1)) * 2 * EXT - EXT, h = heightAt(x, z), o = (j * D + i) * 4;
    dd[o] = clamp(-h / 14, 0, 1) * 255; dd[o + 1] = clamp((h + 2) / 4, 0, 1) * 255; dd[o + 2] = 0; dd[o + 3] = 255;
  }
  const depthTex = new THREE.DataTexture(dd, D, D); depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter; depthTex.needsUpdate = true;
  return { group, heightAt, trackDist, depthTex, mat };
}

// ---------------- sky ----------------
export const SKY = {
  uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uGnd: { value: new THREE.Color() }, uPlanetDir: { value: new THREE.Vector3() }, uRingN: { value: new THREE.Vector3() },
  uNight: { value: 0 }, uStorm: { value: 0 }, uFlash: { value: 0 }, uSunSize: { value: 0.001 },
};
function skyUniforms() { return { ...SKY, uTime: G.uTime, uFogColor: G.uFogColor }; }

export function buildSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: skyUniforms(), side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `${SKY_UNIFORMS}\n${NOISE}\n${SKY_FN}\nvarying vec3 vDir; void main(){ gl_FragColor = vec4(skyColor(normalize(vDir), 1.0), 0.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat);
  m.renderOrder = -10; m.frustumCulled = false; m.name = 'sky';
  return m;
}

// far silhouette rings: painted depth layers
export function buildLayers() {
  const group = new THREE.Group();
  const specs = [
    { r: 2500, base: 60, amp: 260, freq: 9, col: col(0.05, 0.07, 0.06), haze: 0.35, seed: 1, spiky: 0.4 },
    { r: 3400, base: 140, amp: 460, freq: 6, col: col(0.07, 0.09, 0.1), haze: 0.6, seed: 2, spiky: 0.8 },
    { r: 4600, base: 260, amp: 700, freq: 4, col: col(0.1, 0.12, 0.15), haze: 0.82, seed: 3, spiky: 1.0 },
  ];
  for (const s of specs) {
    const segs = 360, pos = [], top = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2, x = Math.cos(a) * s.r, z = Math.sin(a) * s.r;
      const u = i / segs;
      let h = s.base + s.amp * (0.5 + 0.5 * fbm2(Math.cos(a) * s.freq * 0.3 + s.seed * 10, Math.sin(a) * s.freq * 0.3, 5));
      h += s.spiky * s.amp * 0.6 * Math.pow(Math.max(0, ridged2(u * s.freq * 3 + s.seed, s.seed * 3.3, 4) - 0.35), 2);
      pos.push(x, -80, z, x, h, z); top.push(0, 1);
      if (i < segs) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('top', new THREE.Float32BufferAttribute(top, 1)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms(), uCol: { value: s.col }, uHazeAmt: { value: s.haze }, uBio: G.uBio, uLightL: G.uLight },
      side: THREE.DoubleSide, fog: false,
      vertexShader: `attribute float top; varying float vTop; varying vec3 vW; void main(){ vTop = top; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${SKY_UNIFORMS}\n${NOISE}\nuniform vec3 uCol; uniform float uHazeAmt, uBio, uLightL; varying float vTop; varying vec3 vW;
        void main(){
          vec3 d = normalize(vW - cameraPosition);
          vec3 sky = mix(uHor, uZen, pow(clamp(d.y,0.0,1.0),0.42));
          float sd = max(dot(normalize(vec3(d.x,0.0,d.z)), normalize(vec3(uSunDir.x,0.0,uSunDir.z))), 0.0);
          vec3 c = uCol * (0.6 + 0.4 * vTop);
          float rim = smoothstep(0.92, 1.0, vTop) * pow(sd, 3.0) * (1.0 - uStorm);
          c += uSunCol * rim * 0.6;
          // night glimmer of distant bioluminescent forests
          float gl = step(0.985, hash12(floor(vW.xz * 0.05 + vW.y * 0.1))) * uBio * (1.0 - vTop) * 1.5;
          c += vec3(0.2, 0.8, 1.0) * gl * (1.0 - uHazeAmt);
          vec3 haze = mix(uFogColor, uHor, 0.4) + uSunCol * pow(sd, 6.0) * 0.4 * (1.0 - uStorm);
          c = mix(c, haze, clamp(uHazeAmt * (1.0 - vTop * 0.35) + (1.0 - vTop) * 0.25, 0.0, 1.0));
          gl_FragColor = vec4(c * mix(1.0, uLightL, 0.5), 1.0);
        }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -5; group.add(m);
  }
  return group;
}

// ---------------- water ----------------
export const WAKE = Array.from({ length: 12 }, () => new THREE.Vector3(0, 0, 0));
export function buildWater(depthTex, quality = 'medium') {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...skyUniforms(), uFogSun: G.uFogSun, uFogDensity: G.uFogDensity, uFogHeight: G.uFogHeight, uFogFall: G.uFogFall, uHaze: G.uHaze, uLight: G.uLight,
      uDepth: { value: depthTex }, uNoise: { value: TEX.noise }, uBio: G.uBio, uExt: { value: EXT }, uWake: { value: WAKE },
      uLakeTime: { value: 0 },
    },
    vertexShader: `uniform sampler2D uDepth; uniform float uExt, uLakeTime, uStorm;
      varying vec3 vW; varying float vSwell;
      ${LAKE_WAVE_GLSL}
      void main(){
        vec4 w = modelMatrix * vec4(position,1.0);
        float depth = texture2D(uDepth, (w.xz + uExt) / (2.0 * uExt)).r;
        float shoreMask = smoothstep(0.015, 0.22, depth);
        vSwell = lakeWave(w.xz, uLakeTime, uStorm).x * shoreMask;
        w.y += vSwell; vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${SKY_UNIFORMS}\n${NOISE}\n${SKY_FN}\n${FOG_FN}
      uniform sampler2D uDepth, uNoise; uniform float uBio, uExt, uLakeTime; uniform vec3 uWake[12]; varying vec3 vW; varying float vSwell;
      ${LAKE_WAVE_GLSL}
      void main(){
        vec2 p = vW.xz;
        float t = uLakeTime;
        vec2 n1 = texture2D(uNoise, p * 0.012 + vec2(t * 0.012, t * 0.007)).rg - 0.5;
        vec2 n2 = texture2D(uNoise, p * 0.041 - vec2(t * 0.02, -t * 0.015)).rg - 0.5;
        vec2 n3 = texture2D(uNoise, p * 0.13 + vec2(t * 0.05, t * 0.04)).gb - 0.5;
        vec2 slope = (n1 * 0.5 + n2 * 0.3 + n3 * 0.15 * (1.0 + uStorm)) * 0.6;
        float localDepth = texture2D(uDepth, (p + uExt) / (2.0 * uExt)).r;
        slope += lakeWave(p, t, uStorm).yz * smoothstep(0.015, 0.22, localDepth);
        float wakeF = 0.0, wakeG = 0.0;
        for (int i = 0; i < 12; i++) { vec3 w = uWake[i]; if (w.z <= 0.0) continue; float d = distance(p, w.xy);
          float ring = sin(d * 1.3 - t * 9.0) * exp(-d * 0.12);
          slope += normalize(p - w.xy + 1e-3) * ring * 0.35 * w.z; wakeF += exp(-d * d / 30.0) * w.z; wakeG += exp(-d * d / 90.0) * w.z; }
        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 refl = skyColor(R, 0.0);
        vec2 duv = (p + uExt) / (2.0 * uExt);
        vec4 dt = texture2D(uDepth, duv);
        float depth = dt.r;
        vec3 shallow = vec3(0.03, 0.13, 0.12), deep = vec3(0.003, 0.02, 0.03);
        vec3 body = mix(shallow, deep, smoothstep(0.0, 0.8, depth)) * (0.4 + 0.6 * max(uSunDir.y, 0.15));
        vec3 c = mix(body, refl * 0.62, fres * 0.9);
        float spec = pow(max(dot(R, uSunDir), 0.0), 600.0) * 30.0 + pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.6;
        c += uSunCol * spec * (1.0 - uStorm * 0.85);
        // shoreline + wake foam
        float foamN = texture2D(uNoise, p * 0.08 + t * 0.03).b;
        float shore = (1.0 - smoothstep(0.0, 0.12, depth)) * smoothstep(0.35, 0.65, foamN + sin(t * 1.5 + depth * 30.0) * 0.15);
        float crest = smoothstep(0.24, 0.56, vSwell) * smoothstep(0.38, 0.68, foamN) * (0.15 + 0.55 * uStorm);
        float foam = clamp(shore + crest + wakeF * smoothstep(0.4, 0.7, foamN) * 1.5, 0.0, 1.0);
        c = mix(c, vec3(0.75, 0.8, 0.82) * (0.3 + 0.7 * max(uSunDir.y + 0.3, 0.2)), foam * 0.8);
        // bioluminescent plankton: speckles everywhere at night, blazing in wakes
        float plank = step(0.78, texture2D(uNoise, p * 0.35 + t * 0.01).r) * 0.25 + wakeG * 1.8;
        c += vec3(0.1, 0.75, 1.0) * plank * uBio * (0.6 + 0.4 * sin(t * 2.0 + p.x));
        c = applyFog(c, vW);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const grid = quality === 'low' ? [40, 64] : quality === 'high' ? [128, 208] : [80, 128];
  const geometry = new THREE.PlaneGeometry(700, 1150, ...grid);
  geometry.computeBoundingSphere(); geometry.boundingSphere.radius += 0.8;
  const m = new THREE.Mesh(geometry, mat);
  m.rotation.x = -Math.PI / 2; m.position.set(-960, 0, -170); m.name = 'lake';
  m.userData.waveModel = 'directional-swell';
  m.userData.update = (dt, motion) => { if (motion) mat.uniforms.uLakeTime.value += Math.max(0, dt); };
  return m;
}

// ---------------- GPU weather around camera ----------------
export function buildRain() {
  const COUNT = 7000, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = rng(77), seeds = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) { seeds[i * 4] = r(); seeds[i * 4 + 1] = r(); seeds[i * 4 + 2] = r(); seeds[i * 4 + 3] = r(); }
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = COUNT;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uFlash: SKY.uFlash, uLight: G.uLight },
    transparent: true, depthWrite: false, 
    vertexShader: `attribute vec4 seed; uniform float uTime, uAmt; uniform vec3 uCam, uVel; varying float vA; varying float vX;
      void main(){
        float B = 70.0; vec3 o = (seed.xyz - 0.5) * vec3(B * 2.0, 60.0, B * 2.0);
        float fall = 38.0 + seed.w * 14.0;
        vec3 p = o; p.y -= uTime * fall;
        p.xz -= uVel.xz * 0.0;
        p = mod(p - uCam + vec3(B, 30.0, B), vec3(2.0 * B, 60.0, 2.0 * B)) + uCam - vec3(B, 30.0, B);
        vec3 streak = normalize(vec3(0.0, -fall, 0.0) - uVel * 0.9);
        float len = 1.2 + length(uVel) * 0.03;
        vec3 side = normalize(cross(streak, normalize(uCam - p))) * 0.025;
        vec3 wp = p + side * position.x * 2.0 + streak * position.y * len;
        vA = step(seed.w, uAmt) * (0.25 + 0.4 * seed.x); vX = position.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `uniform float uFlash, uLight; varying float vA; varying float vX; void main(){ float e = 1.0 - abs(vX) * 2.0; gl_FragColor = vec4(vec3(0.55, 0.62, 0.7) * (0.35 + uFlash * 2.0) * uLight * e * vA, 1.0); }`,
  });
  addBlend(mat);
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

export function buildMotes() {
  const COUNT = 2500, g = new THREE.BufferGeometry(), r = rng(31), p = new Float32Array(COUNT * 3), s = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) { p[i * 3] = r(); p[i * 3 + 1] = r(); p[i * 3 + 2] = r(); s[i] = r(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uBio: G.uBio, uPix: { value: 1 }, uCol: G.uBioCol, uCol2: G.uBioCol2 },
    transparent: true, depthWrite: false, 
    vertexShader: `attribute float seed; uniform float uTime, uAmt, uPix; uniform vec3 uCam; varying float vA; varying float vS;
      void main(){
        vec3 B = vec3(160.0, 40.0, 160.0);
        vec3 p = position * B * 2.0;
        p += vec3(sin(uTime * 0.3 + seed * 30.0) * 4.0, sin(uTime * 0.5 + seed * 17.0) * 2.0, cos(uTime * 0.25 + seed * 9.0) * 4.0);
        p = mod(p - uCam + B, B * 2.0) + uCam - B;
        p.y = uCam.y - 14.0 + position.y * 34.0 + sin(uTime + seed * 20.0) * 1.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float blink = 0.5 + 0.5 * sin(uTime * (1.0 + seed * 3.0) + seed * 60.0);
        vA = step(seed, uAmt) * blink; vS = seed;
        gl_PointSize = clamp((2.0 + seed * 3.0) * uPix * 160.0 / -mv.z, 1.0, 14.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uCol, uCol2; uniform float uBio; varying float vA; varying float vS; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(mix(uCol, uCol2 * 0.8 + vec3(0.3,0.2,0.0), step(0.7, vS)) * a * vA * (0.6 + uBio * 1.6), 1.0); }`,
  });
  addBlend(mat);
  const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 6;
  return m;
}

// ---------------- lights + environment state ----------------
export function buildLights(scene, quality) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 0.5);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  const sz = quality === 'low' ? 1024 : quality === 'high' ? 4096 : 2048;
  sun.shadow.mapSize.set(sz, sz);
  const sc = sun.shadow.camera; sc.left = -130; sc.right = 130; sc.top = 130; sc.bottom = -130; sc.near = 10; sc.far = 1600;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  const fill = new THREE.DirectionalLight(0x6688aa, 0.25);
  scene.add(hemi, sun, sun.target, fill, fill.target);
  return { hemi, sun, fill };
}

export function makeEnvState() {
  return {
    preset: PRESETS.dusk, zoneCave: 0, zoneLake: 0, zoneStorm: 0, zoneWreck: 0, flash: 0, nextBolt: 6, rainAmt: 0, wet: 0,
    exposure: 1, bolt: null,
  };
}

const _c = new THREE.Color();
// Apply preset + zone blend to every shared uniform and light. Called per frame.
export function applyEnv(env, lights, dt) {
  const P = env.preset, cave = env.zoneCave, stormZ = env.zoneStorm;
  const stormAmt = clamp(P.storm + stormZ * 0.45 * (1 - P.storm), 0, 1);
  const light = lerp(1, 0.16, cave);
  G.uLight.value = light;
  G.uSunDir.value.copy(P.lightDir);
  SKY.uSunDir.value.copy(P.skySunDir);
  SKY.uSunCol.value.copy(P.sunCol);
  SKY.uZen.value.copy(P.zen); SKY.uHor.value.copy(P.hor); SKY.uGnd.value.copy(P.gnd);
  if (stormZ > 0) { SKY.uHor.value.lerp(_c.setRGB(0.25, 0.28, 0.3), stormZ * 0.5 * (1 - P.storm)); }
  SKY.uPlanetDir.value.copy(P.planet); SKY.uRingN.value.copy(P.ringN); SKY.uSunSize.value = P.sunSize;
  SKY.uNight.value = P.night; SKY.uStorm.value = stormAmt;
  env.flash = Math.max(0, env.flash - dt * 4);
  SKY.uFlash.value = env.flash;
  // fog: denser + darker teal in cave, misty over lake
  G.uFogColor.value.copy(P.fog).lerp(_c.setRGB(0.01, 0.03, 0.04), cave * 0.8);
  if (stormZ > 0) G.uFogColor.value.lerp(_c.setRGB(0.2, 0.23, 0.25).multiplyScalar(P.night ? 0.2 : 1), stormZ * 0.4 * (1 - P.storm));
  G.uFogSun.value.copy(P.fogSun).multiplyScalar(1 - cave * 0.9);
  G.uFogDensity.value = P.fogD * (1 + cave * 2.5 + env.zoneLake * 0.8 + stormZ * 0.8 * (1 - P.storm));
  G.uFogHeight.value = P.fogH + env.zoneLake * 4; G.uFogFall.value = P.fogFall; G.uHaze.value = P.haze;
  G.uBio.value = clamp(P.bio + cave * 0.6, 0, 1.3);
  env.rainAmt = clamp(P.rain + stormZ * 0.75, 0, 1) * (1 - cave);
  env.wet = damp(env.wet, Math.max(P.wet, env.rainAmt), 0.5, dt);
  G.uWet.value = env.wet;
  lights.sun.color.copy(P.sunCol); lights.sun.intensity = P.sunI * (1 - stormZ * 0.6 * (1 - P.storm)) * (1 - cave * 0.85) + env.flash * 1.6;
  lights.hemi.color.copy(P.hemiSky); lights.hemi.groundColor.copy(P.hemiGnd);
  lights.hemi.intensity = P.hemiI * lerp(1, 0.3, cave) + env.flash * 0.8;
  lights.fill.intensity = 0.25 * (1 - cave);
  env.exposure = P.exposure * lerp(1, 1.25, cave);
}
