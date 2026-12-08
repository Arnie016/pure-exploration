// Shared shader uniforms, a material patcher (height fog w/ sun scatter, bioluminescence,
// cave-mouth discard, wind sway, rain wetness) and procedural canvas textures.
import * as THREE from '../vendor/three.module.js';
import { noise2, fbm2, rng, clamp } from './util.js';

export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.25, -0.8).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.7, 0.45) },
  uFogColor: { value: new THREE.Color(0.35, 0.42, 0.45) },
  uFogSun: { value: new THREE.Color(1.0, 0.65, 0.4) },
  uFogDensity: { value: 0.0016 },
  uFogHeight: { value: 10 },
  uFogFall: { value: 0.018 },
  uHaze: { value: 0.00012 },
  uBio: { value: 0.3 },
  uBioCol: { value: new THREE.Color(0.2, 0.9, 1.0) },
  uBioCol2: { value: new THREE.Color(0.9, 0.25, 1.0) },
  uWet: { value: 0 },
  uCaveMask: { value: null },
  uExtent: { value: 1800 },
  uLight: { value: 1 },
  uNoiseTex: { value: null },
  uShips: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 0)) }, // xyz + speed, for foliage that reacts to passing craft
};

const FOG_FRAG = /* glsl */`
{
  vec3 fv = vWPos - cameraPosition; float fd = max(length(fv), 1e-3); vec3 fdir = fv / fd;
  float y0 = cameraPosition.y - uFogHeight; float dy = fv.y;
  float e0 = exp(-uFogFall * clamp(y0, -60.0, 400.0));
  float e1 = exp(-uFogFall * clamp(y0 + dy, -60.0, 400.0));
  float integ = abs(dy) > 0.05 ? (e0 - e1) / (uFogFall * dy) : e0;
  float fogA = 1.0 - exp(-uFogDensity * fd * integ - fd * uHaze);
  float sunA = pow(max(dot(fdir, uSunDir), 0.0), 7.0);
  vec3 fcol = mix(uFogColor, uFogSun, sunA * 0.85) * uLight;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fcol, clamp(fogA, 0.0, 1.0));
}`;

// opts: { glow, cave, wind, wet, bioAttr }
export function patch(mat, opts = {}) {
  const key = 'ew' + ['glow', 'cave', 'wind', 'wet'].map((k) => (opts[k] ? 1 : 0)).join('') + (opts.react || '');
  mat.onBeforeCompile = (sh) => {
    if (opts.react) sh.uniforms.uShips = G.uShips;
    for (const k of ['uTime', 'uSunDir', 'uFogColor', 'uFogSun', 'uFogDensity', 'uFogHeight', 'uFogFall', 'uHaze', 'uBio', 'uBioCol', 'uBioCol2', 'uWet', 'uCaveMask', 'uExtent', 'uLight', 'uNoiseTex']) sh.uniforms[k] = G[k];
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = v.replace('#include <common>', `#include <common>
      varying vec3 vWPos; uniform float uTime;
      ${opts.react ? 'uniform vec4 uShips[6];' : ''}
      ${opts.glow ? 'attribute float glow; varying float vGlow;' : ''}`);
    let windCode = '';
    if (opts.wind) windCode = `
      { vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        float hgt = max(transformed.y, 0.0);
        float ph = uTime * 1.6 + ip.x * 0.11 + ip.z * 0.07;
        transformed.x += sin(ph) * hgt * 0.035 + sin(ph * 2.7 + transformed.y) * 0.04 * hgt * 0.1;
        transformed.z += cos(ph * 0.8) * hgt * 0.025; }`;
    let reactCode = '';
    if (opts.react) reactCode = `
      #ifdef USE_INSTANCING
      { vec3 wp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        float tip = ${opts.react === 'down' ? 'clamp(-transformed.y, 0.0, 1.0)' : 'clamp(transformed.y / 2.0, 0.0, 1.0)'};
        vec3 push = vec3(0.0);
        for (int i = 0; i < 6; i++) { vec4 sp = uShips[i]; vec3 d = wp - sp.xyz; d.y = 0.0; float dl = length(d);
          float near = smoothstep(14.0, 2.0, dl) * smoothstep(9.0, 3.0, abs(wp.y - sp.y)) * clamp(sp.w / 90.0, 0.0, 1.6);
          push += normalize(d + vec3(0.001)) * near * 2.4 + vec3(0.0, -near * 0.6, 0.0); }
        mat3 im = mat3(instanceMatrix); float sc2 = dot(im[0], im[0]);
        transformed += transpose(im) * push * tip / max(sc2, 1e-3); }
      #endif`;
    v = v.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${windCode}
      ${reactCode}
      ${opts.glow ? 'vGlow = glow;' : ''}`);
    v = v.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp_ = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
        #endif
        vWPos = (modelMatrix * wp_).xyz; }`);
    f = f.replace('#include <common>', `#include <common>
      varying vec3 vWPos; uniform float uTime, uFogDensity, uFogHeight, uFogFall, uHaze, uBio, uWet, uExtent, uLight;
      uniform vec3 uSunDir, uFogColor, uFogSun, uBioCol, uBioCol2; uniform sampler2D uCaveMask, uNoiseTex;
      ${opts.glow ? 'varying float vGlow;' : ''}`);
    if (opts.cave) f = f.replace('void main() {', `void main() {
      { vec2 muv = (vWPos.xz + uExtent) / (2.0 * uExtent); vec4 m = texture2D(uCaveMask, muv);
        if (m.g > 0.5 && vWPos.y > m.r - 3.0 && vWPos.y < m.b) discard; }`);
    if (opts.wet) {
      f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor *= mix(1.0, 0.3, uWet);`);
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(1.0, 0.62, uWet);`);
    }
    if (opts.glow) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float pulse = 0.65 + 0.35 * sin(uTime * 1.7 + vWPos.x * 0.07 + vWPos.z * 0.05);
        vec2 nq = vWPos.xz + vWPos.y * vec2(0.7, -0.4);
        float n1 = texture2D(uNoiseTex, nq * 0.03).r, n2 = texture2D(uNoiseTex, nq * 0.11).g;
        float speck = 0.15 + smoothstep(0.48, 0.8, n1 * 0.65 + n2 * 0.5) * (0.5 + n2);
        vec3 bc = mix(uBioCol, uBioCol2, smoothstep(0.3, 0.9, fract(vWPos.x * 0.0021 + vWPos.z * 0.0013)) * smoothstep(0.4, 0.9, uBio));
        totalEmissiveRadiance += bc * vGlow * speck * uBio * uBio * pulse * 3.4; }`);
    f = f.replace('#include <fog_fragment>', FOG_FRAG);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
export const std = (params, opts) => patch(new THREE.MeshStandardMaterial(params), opts);

// ---------- canvas texture helpers ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.needsUpdate = true; return t;
}
// Seamless fbm into an ImageData channel set
function seamless(W, H, scale, oct, seed) {
  const out = new Float32Array(W * H);
  const f = (x, y) => fbm2(x * scale + seed * 17.3, y * scale - seed * 9.1, oct);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = f(x, y), b = f(x - W, y), c = f(x, y - H), d = f(x - W, y - H);
    out[y * W + x] = (a * (W - x) * (H - y) + b * x * (H - y) + c * (W - x) * y + d * x * y) / (W * H);
  }
  return out;
}

export const TEX = {};
export function buildTextures() {
  // generic detail noise (linear data)
  {
    const W = 256, [c, g] = canvas(W, W), img = g.createImageData(W, W);
    const n1 = seamless(W, W, 0.03, 5, 1), n2 = seamless(W, W, 0.09, 4, 2), n3 = seamless(W, W, 0.012, 3, 3);
    for (let i = 0; i < W * W; i++) {
      img.data[i * 4] = clamp(128 + n1[i] * 200, 0, 255); img.data[i * 4 + 1] = clamp(128 + n2[i] * 200, 0, 255);
      img.data[i * 4 + 2] = clamp(128 + n3[i] * 220, 0, 255); img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0); TEX.noise = tex(c, { srgb: false }); G.uNoiseTex.value = TEX.noise;
  }
  // ground detail (sRGB albedo multiplier, mossy speckle)
  {
    const W = 512, [c, g] = canvas(W, W), img = g.createImageData(W, W);
    const n1 = seamless(W, W, 0.05, 5, 4), n2 = seamless(W, W, 0.18, 3, 5);
    for (let i = 0; i < W * W; i++) {
      const v = clamp(0.78 + n1[i] * 0.5 + n2[i] * 0.25, 0.35, 1.2);
      img.data[i * 4] = clamp(v * 215, 0, 255); img.data[i * 4 + 1] = clamp(v * 222, 0, 255); img.data[i * 4 + 2] = clamp(v * 205, 0, 255); img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0); TEX.ground = tex(c);
  }
  // rock (strata + cracks)
  {
    const W = 512, [c, g] = canvas(W, W), img = g.createImageData(W, W);
    const n1 = seamless(W, W, 0.02, 6, 6), n2 = seamless(W, W, 0.11, 3, 7);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; const strata = 0.5 + 0.5 * Math.sin((y + n1[i] * 90) * 0.12);
      const v = clamp(0.55 + n1[i] * 0.6 + n2[i] * 0.25 + strata * 0.12 - (Math.abs(n2[i]) < 0.02 ? 0.3 : 0), 0.15, 1.1);
      img.data[i * 4] = v * 190; img.data[i * 4 + 1] = v * 182; img.data[i * 4 + 2] = v * 172; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0); TEX.rock = tex(c);
  }
  // fern / broad-leaf card (alpha)
  {
    const [c, g] = canvas(256, 512);
    g.clearRect(0, 0, 256, 512);
    const r = rng(9);
    for (let fr = 0; fr < 3; fr++) {
      const ox = 128 + (fr - 1) * 40, curve = (fr - 1) * 0.35;
      g.strokeStyle = '#2e5a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 512);
      g.quadraticCurveTo(ox + curve * 100, 260, ox + curve * 160, 30); g.stroke();
      for (let k = 0; k < 26; k++) {
        const t = k / 26, y = 500 - t * 460, x = 128 + (ox - 128) * t + curve * 160 * t * t;
        const len = 70 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)) + 8;
        for (const s of [-1, 1]) {
          const grd = g.createLinearGradient(x, y, x + s * len, y - len * 0.4);
          grd.addColorStop(0, `hsl(${100 + r() * 30},55%,${18 + r() * 8}%)`); grd.addColorStop(1, `hsl(${85 + r() * 25},60%,${34 + r() * 10}%)`);
          g.fillStyle = grd; g.beginPath(); g.moveTo(x, y);
          g.quadraticCurveTo(x + s * len * 0.5, y - len * 0.45, x + s * len, y - len * 0.35);
          g.quadraticCurveTo(x + s * len * 0.5, y - len * 0.05, x, y + 4); g.fill();
        }
      }
    }
    TEX.fern = tex(c, { repeat: false });
  }
  // canopy leaf clump (alpha, used on blob cards / crowns)
  {
    const [c, g] = canvas(512, 512); const r = rng(11);
    for (let k = 0; k < 420; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 220, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); const L = 26 + r() * 30;
      g.fillStyle = `hsl(${95 + r() * 50},${45 + r() * 25}%,${14 + r() * 22}%)`;
      g.beginPath(); g.ellipse(0, 0, L, L * 0.38, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    TEX.leaf = tex(c, { repeat: false });
  }
  // weeping-strand gradient (vertical: dark top → glowing tip)
  {
    const [c, g] = canvas(32, 256);
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, 'rgba(40,80,60,0)'); grd.addColorStop(0.15, 'rgba(60,120,90,0.9)');
    grd.addColorStop(0.85, 'rgba(120,230,255,0.9)'); grd.addColorStop(1, 'rgba(220,255,255,1)');
    g.fillStyle = grd; g.fillRect(12, 0, 8, 256);
    TEX.strand = tex(c, { repeat: false });
  }
  // ruin glyph emissive (faux script, original)
  {
    const [c, g] = canvas(512, 512); const r = rng(21);
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
    for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
      if (r() < 0.25) continue;
      const x = 30 + col * 66, y = 30 + row * 60;
      g.beginPath(); g.arc(x + 20, y + 20, 10 + r() * 8, r() * 6, r() * 6 + 3); g.stroke();
      g.beginPath(); g.moveTo(x + r() * 40, y); g.lineTo(x + r() * 40, y + 40); g.stroke();
      if (r() < 0.5) { g.beginPath(); g.moveTo(x, y + 20 + r() * 10); g.lineTo(x + 40, y + 20); g.stroke(); }
    }
    TEX.glyph = tex(c);
  }
}

// Ship hull livery: panels, grime, stripes, faux script. Returns {map, rough}.
export function hullTexture(seed, base, stripe, accent) {
  const r = rng(seed); const W = 1024;
  const [c, g] = canvas(W, W);
  g.fillStyle = base; g.fillRect(0, 0, W, W);
  // tonal noise (computed at 1/4 res, overlaid — keeps boot fast)
  { const n = 256, [cn, gn] = canvas(n, n), im = gn.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 128 + (noise2(x * 0.04 + seed, y * 0.04) * 0.08 + noise2(x * 0.24, y * 0.24 + seed) * 0.04) * 255, i = (y * n + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
    }
    gn.putImageData(im, 0, 0); g.globalCompositeOperation = 'overlay'; g.drawImage(cn, 0, 0, W, W); g.globalCompositeOperation = 'source-over'; }
  // stripes
  g.fillStyle = stripe; g.globalAlpha = 0.95;
  g.fillRect(0, W * 0.44, W, W * 0.05); g.fillRect(0, W * 0.52, W, W * 0.015);
  g.fillStyle = accent; g.fillRect(W * 0.08, 0, W * 0.03, W);
  g.globalAlpha = 1;
  // panel lines
  g.strokeStyle = 'rgba(10,10,12,0.55)'; g.lineWidth = 2;
  for (let k = 0; k < 70; k++) {
    const x = r() * W, y = r() * W, w = 40 + r() * 220, h = 30 + r() * 160;
    g.strokeRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  g.fillStyle = 'rgba(12,12,14,0.6)';
  for (let k = 0; k < 600; k++) { const x = r() * W, y = r() * W; g.fillRect(x, y, 3, 3); }
  // faux script id
  g.fillStyle = 'rgba(240,235,220,0.85)'; g.font = 'bold 64px Menlo, monospace';
  g.fillText(['ᚱ-7', 'K∆-2', 'VX-9', 'Ω-41', 'TR-3', 'ΞN-8'][seed % 6], W * 0.6, W * 0.42);
  // grime + scratches
  for (let k = 0; k < 260; k++) {
    g.strokeStyle = `rgba(${r() < 0.5 ? '255,250,240' : '20,16,12'},${0.05 + r() * 0.12})`; g.lineWidth = 1 + r() * 1.5;
    const x = r() * W, y = r() * W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 120, y + (r() - 0.5) * 30); g.stroke();
  }
  const gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,28,15,0.45)');
  g.fillStyle = gr; g.fillRect(0, 0, W, W);
  const map = tex(c);
  // roughness: panels rougher where grimy
  const [c2, g2] = canvas(256, 256); g2.drawImage(c, 0, 0, 256, 256);
  const im2 = g2.getImageData(0, 0, 256, 256);
  for (let i = 0; i < 256 * 256; i++) { const l = (im2.data[i * 4] + im2.data[i * 4 + 1] + im2.data[i * 4 + 2]) / 765; const v = clamp(255 * (0.75 - l * 0.4 + noise2(i % 256 * 0.05, (i / 256) * 0.05) * 0.15), 30, 255); im2.data[i * 4] = im2.data[i * 4 + 1] = im2.data[i * 4 + 2] = v; }
  g2.putImageData(im2, 0, 0);
  const rough = tex(c2, { srgb: false });
  return { map, rough };
}

// Additive colour that leaves destination alpha untouched (alpha = sky mask for god rays).
export function addBlend(mat) {
  mat.blending = THREE.CustomBlending; mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
  mat.transparent = true; mat.depthWrite = false;
  return mat;
}
