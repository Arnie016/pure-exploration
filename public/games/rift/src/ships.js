// Hover-racers: procedural model, exhaust + trails, path-space physics, AI, contact.
import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, smoothstep, damp, rng, noise2 } from './util.js';
import { STEP, ZONE, newFrame } from './track.js';
import { std, patch, hullTexture, addBlend, G } from './materials.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { assetUrl } from './embedded-assets.js';

export const LIVERIES = [
  { name: 'KESTREL', base: '#c9c1b2', stripe: '#c8541f', accent: '#2c3a46', glow: [1.0, 0.55, 0.2] },
  { name: 'VOSSK', base: '#3d1212', stripe: '#d9b65a', accent: '#0e0e0e', glow: [1.0, 0.25, 0.15] },
  { name: 'IRIDE', base: '#1f4f55', stripe: '#e8e2d0', accent: '#b8332a', glow: [0.3, 0.9, 1.0] },
  { name: 'MAKO', base: '#4b5233', stripe: '#d9d0b0', accent: '#a05a20', glow: [0.7, 1.0, 0.35] },
  { name: 'SABLE', base: '#2e2340', stripe: '#e0a030', accent: '#151515', glow: [0.85, 0.4, 1.0] },
  { name: 'TORREN', base: '#55636e', stripe: '#f0c040', accent: '#222222', glow: [1.0, 0.85, 0.4] },
];

// ---------- model ----------
function loft(sections, ring = 28, n = 2.6) {
  const pos = [], uv = [], idx = [];
  sections.forEach(([z, w, h, y], si) => {
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * w, yy = Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * h * (s < 0 ? 0.7 : 1);
      pos.push(x, y + yy, z); uv.push(j / ring, si / (sections.length - 1));
    }
  });
  for (let si = 0; si < sections.length - 1; si++) for (let j = 0; j < ring; j++) {
    const a = si * (ring + 1) + j, b = a + 1, c = a + ring + 1, d = c + 1; idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

const EXH_VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const EXH_FS = `uniform vec3 uCore, uOuter; uniform float uT, uPow, uOver; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){ float f = pow(abs(dot(vN, vV)), 1.6); float a = vUv.y;
    float fl = 0.92 + 0.08 * sin(uT * 12.0 + a * 25.0) * sin(uT * 7.0);
    float diamonds = 1.0 + uOver * 0.8 * smoothstep(0.3, 1.0, sin(a * 34.0 - sin(uT * 5.0) * 0.5));
    vec3 c = mix(uCore, uOuter, smoothstep(0.0, 0.7, a)) * pow(1.0 - a, 1.6) * f * fl * uPow * diamonds;
    gl_FragColor = vec4(c, 1.0); }`;
const TRAIL_VS = `attribute float age; varying float vAge; varying float vSide; varying float vNear; void main(){ vAge = age; vSide = uv.x; vNear = smoothstep(5.0, 16.0, distance(position, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }`;
const TRAIL_FS = `uniform vec3 uCol; uniform float uI; varying float vAge; varying float vSide; varying float vNear; void main(){ float e = 1.0 - abs(vSide * 2.0 - 1.0); gl_FragColor = vec4(uCol * pow(1.0 - vAge, 2.0) * e * e * uI * vNear, 1.0); }`;

// Fresnel rim + faint self-light so a ship reads as a silhouette even in canopy shadow.
function rim(mat, glow) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uRim = { value: new THREE.Color(...glow).lerp(new THREE.Color(1, 0.9, 0.8), 0.5) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uRim * fr * 0.32 + diffuseColor.rgb * 0.025; }`);
  };
  mat.customProgramCacheKey = () => key + 'rim';
  return mat;
}

// merge static parts (already transformed) that share a material → one draw call
function mergeParts(parts) {
  const geos = parts.map(({ geo, pos, rot, scl }) => {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    const m = new THREE.Matrix4().compose(pos || new THREE.Vector3(), new THREE.Quaternion().setFromEuler(rot || new THREE.Euler()), scl || new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  });
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
  for (const g of geos) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.computeBoundingSphere(); return out;
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), EU = (x, y, z) => new THREE.Euler(x, y, z);

// Hero craft: weathered twin-nacelle racer. Static plates/structure are merged per material;
// moving parts (vanes, canards, airbrake flaps, exhaust petals) stay separate so they can animate.
export function buildShipModel(livery, seed) {
  const g = new THREE.Group();
  const { map, rough } = hullTexture(seed + 3, livery.base, livery.stripe, livery.accent);
  const hull = rim(std({ map, roughnessMap: rough, roughness: 1, metalness: 0.35, envMapIntensity: 1.6 }, {}), livery.glow);
  const dark = rim(std({ color: 0x2a2b30, roughness: 0.42, metalness: 0.8, envMapIntensity: 1.6 }, {}), livery.glow);
  const bare = rim(std({ color: 0x6d655c, roughness: 0.55, metalness: 0.9, envMapIntensity: 1.4 }, {}), livery.glow); // worn bare metal
  const glass = std({ color: 0x0a1014, roughness: 0.04, metalness: 1, envMapIntensity: 2.0 }, {});
  const glowCol = new THREE.Color(...livery.glow);
  const hullP = [], darkP = [], bareP = [];
  // fuselage: boxier superellipse loft reads as bevelled plates
  hullP.push({ geo: loft([
    [-5.1, 0.06, 0.05, 0.05], [-4.6, 0.42, 0.18, 0.04], [-3.9, 0.82, 0.32, 0.06], [-2.8, 1.12, 0.46, 0.1], [-1.4, 1.38, 0.6, 0.14], [0.2, 1.48, 0.68, 0.15],
    [1.6, 1.42, 0.66, 0.14], [2.7, 1.25, 0.58, 0.12], [3.5, 1.0, 0.44, 0.1], [3.95, 0.72, 0.3, 0.1],
  ], 32, 3.2) });
  // dorsal spine + flank strakes (layered panels)
  hullP.push({ geo: loft([[-2.2, 0.05, 0.05, 0.62], [-1.6, 0.16, 0.2, 0.66], [1.2, 0.2, 0.26, 0.7], [3.3, 0.14, 0.2, 0.62], [3.8, 0.05, 0.05, 0.55]], 12, 2.4) });
  for (const sd of [-1, 1]) {
    darkP.push({ geo: new THREE.BoxGeometry(0.07, 0.2, 4.4), pos: V3(sd * 1.42, 0.12, -0.2), rot: EU(0, sd * 0.04, sd * -0.12) });
    bareP.push({ geo: new THREE.BoxGeometry(0.05, 0.08, 3.2), pos: V3(sd * 1.36, 0.36, 0.2), rot: EU(0, sd * 0.03, sd * -0.3) });
  }
  // chin intake + antenna
  darkP.push({ geo: new THREE.BoxGeometry(0.9, 0.22, 1.1), pos: V3(0, -0.28, -3.2) });
  bareP.push({ geo: new THREE.CylinderGeometry(0.015, 0.025, 0.9, 5), pos: V3(0.35, 1.05, 2.4), rot: EU(-0.35, 0, 0) });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(0.6, 0.4, 1.5); canopy.position.set(0, 0.62, -1.3); g.add(canopy);
  darkP.push({ geo: new THREE.TorusGeometry(0.6, 0.045, 6, 24, Math.PI), pos: V3(0, 0.62, -0.15), scl: V3(1, 0.66, 1) });
  for (const sd of [-1, 1]) darkP.push({ geo: new THREE.BoxGeometry(0.05, 0.06, 2.6), pos: V3(sd * 0.56, 0.72, -1.3) });
  // nacelles: lathe shell, structural bands, inlet cone + grille, shroud
  const prof = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18; prof.push(new THREE.Vector2(0.5 + Math.sin(t * Math.PI) * 0.24 - t * 0.1, (t - 0.5) * 6.4)); }
  const nacG = new THREE.LatheGeometry(prof, 28).rotateX(Math.PI / 2);
  const petals = [], fins = [], canards = [], flaps = [], exhaust = [];
  const nozzleMat = new THREE.MeshBasicMaterial({ color: glowCol.clone().multiplyScalar(3) });
  const ventMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.05, 0.05) });
  const padMat = new THREE.MeshBasicMaterial({ color: glowCol.clone().multiplyScalar(2) });
  for (const sd of [-1, 1]) {
    const nx = sd * 2.35;
    hullP.push({ geo: nacG, pos: V3(nx, 0.05, 0.6) });
    for (const z of [-1.6, 0.4, 2.6]) darkP.push({ geo: new THREE.TorusGeometry(0.71, 0.06, 6, 28), pos: V3(nx, 0.05, z) });
    darkP.push({ geo: new THREE.TorusGeometry(0.5, 0.08, 8, 24), pos: V3(nx, 0.05, -2.6) });
    darkP.push({ geo: new THREE.CircleGeometry(0.5, 20), pos: V3(nx, 0.05, -2.45), rot: EU(0, Math.PI, 0) });
    bareP.push({ geo: new THREE.ConeGeometry(0.22, 0.7, 14), pos: V3(nx, 0.05, -2.7), rot: EU(-Math.PI / 2, 0, 0) }); // inlet cone
    for (let k = -2; k <= 2; k++) darkP.push({ geo: new THREE.BoxGeometry(0.03, 0.9, 0.04), pos: V3(nx + k * 0.17, 0.05, -2.55) });  // grille
    darkP.push({ geo: new THREE.CylinderGeometry(0.44, 0.52, 0.7, 24, 1, true).rotateX(Math.PI / 2), pos: V3(nx, 0.05, 3.9) });
    // exhaust petals (animated: open on boost)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, piv = new THREE.Group();
      piv.position.set(nx + Math.cos(a) * 0.46, 0.05 + Math.sin(a) * 0.46, 4.2); piv.rotation.order = 'ZYX'; piv.rotation.z = a; piv.userData.a = a;
      const pet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.42).translate(0, 0, 0.18), bare); piv.add(pet); g.add(piv); petals.push(piv);
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), nozzleMat); disc.position.set(nx, 0.05, 3.78); g.add(disc);
    const exMat = addBlend(new THREE.ShaderMaterial({ uniforms: { uCore: { value: new THREE.Color(1, 0.9, 0.7) }, uOuter: { value: glowCol.clone() }, uT: G.uTime, uPow: { value: 1 }, uOver: { value: 0 } }, vertexShader: EXH_VS, fragmentShader: EXH_FS, side: THREE.DoubleSide }));
    const ex = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), exMat);
    ex.position.set(nx, 0.05, 4.05); ex.renderOrder = 8; g.add(ex); exhaust.push(ex);
    // pylon wing (tapered) + heat vents on the nacelle crown
    const wingG = new THREE.BoxGeometry(1.5, 0.15, 2.4, 2, 1, 2); const wp = wingG.attributes.position;
    for (let i = 0; i < wp.count; i++) { const xx = wp.getX(i), tz = (xx * sd + 0.75) / 1.5; wp.setZ(i, wp.getZ(i) * (1 - tz * 0.45) + tz * 0.35); }
    wingG.computeVertexNormals();
    hullP.push({ geo: wingG, pos: V3(sd * 1.6, 0.05, 0.9) });
    for (let k = 0; k < 5; k++) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.12), ventMat); v.position.set(nx, 0.79, 0.2 + k * 0.24); g.add(v); }
    // hover pads under each nacelle (front/back): housing + emitter ring
    for (const z of [-1.2, 2.2]) { darkP.push({ geo: new THREE.CylinderGeometry(0.36, 0.4, 0.2, 16), pos: V3(nx, -0.68, z) }); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 6, 20).rotateX(Math.PI / 2), padMat); ring.position.set(nx, -0.8, z); g.add(ring); }
    // steering vanes (twin tail fins) + canards: animated
    const fin = new THREE.Group(); fin.position.set(sd * 0.75, 0.55, 2.4); const finM = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 1.4).translate(0, 0.45, 0.35), hull); finM.rotation.x = -0.45; finM.rotation.z = sd * 0.18; fin.add(finM); g.add(fin); fins.push(fin);
    const can = new THREE.Group(); can.position.set(sd * 0.9, 0.12, -3.4); const canM = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.7), dark); canM.rotation.y = sd * 0.5; can.add(canM); g.add(can); canards.push(can);
    // airbrake flaps: hinged at their front edge on the rear deck
    const flap = new THREE.Group(); flap.position.set(sd * 0.55, 0.66, 2.95); const flapM = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.7).translate(0, 0, 0.35), dark); flap.add(flapM); g.add(flap); flaps.push(flap);
    const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: sd < 0 ? new THREE.Color(4, 0.2, 0.1) : new THREE.Color(0.2, 4, 0.6) })); tipL.position.set(nx, 0.82, -1.5); g.add(tipL);
  }
  // purposeful detail: service hatches + a coolant loop (not random greebles)
  const r = rng(seed * 7 + 1);
  for (let k = 0; k < 4; k++) darkP.push({ geo: new THREE.BoxGeometry(0.34, 0.06, 0.5), pos: V3((k % 2 ? 1 : -1) * 0.48, 0.7, 0.9 + Math.floor(k / 2) * 0.9 + r() * 0.1) });
  darkP.push({ geo: new THREE.TorusGeometry(0.9, 0.06, 6, 16, Math.PI), pos: V3(0, 0.62, 1.8), rot: EU(Math.PI / 2, 0, 0) });
  for (const [list, mat] of [[hullP, hull], [darkP, dark], [bareP, bare]]) { const m = new THREE.Mesh(mergeParts(list), mat); g.add(m); }
  // body pads (front + rear)
  for (const z of [-2.6, 2.9]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 20).rotateX(Math.PI / 2), padMat); ring.position.set(0, -0.62, z); g.add(ring); }
  // energy cells along the spine: diegetic boost meter
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.07, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8);
  cells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24), 3);
  for (let k = 0; k < 8; k++) { const m = new THREE.Matrix4().makeTranslation(0, 0.9, -0.6 + k * 0.34); cells.setMatrixAt(k, m); }
  g.add(cells);
  const ugMat = addBlend(new THREE.ShaderMaterial({ uniforms: { uCol: { value: glowCol.clone() }, uI: { value: 1 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`, fragmentShader: `uniform vec3 uCol; uniform float uI; varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); gl_FragColor = vec4(uCol * pow(smoothstep(1.0, 0.0, d), 2.0) * 0.4 * uI, 1.0); }`, side: THREE.DoubleSide }));
  const ug = new THREE.Mesh(new THREE.PlaneGeometry(7, 11).rotateX(-Math.PI / 2), ugMat); ug.position.y = -0.85; ug.renderOrder = 7; g.add(ug);
  g.traverse((o) => { if (o.isMesh && o.material !== ugMat && !o.material.isShaderMaterial && !o.material.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, exhaust, cells, ugMat, nozzleMat, glowCol, petals, fins, canards, flaps, ventMat, padMat };
}

// ---------- GLB hero craft (tools/blender/build_kestrel.py → assets/models/) ----------
// Same contract as buildShipModel() (docs/ship-contract.md). One body material per livery reads the shared baked maps:
// normal (panel seams), ORM (AO/rough/metal incl. worn edges), livery mask (R stripe · G accent · B wear · A material id).
let SHIP_ASSET = null;
export async function loadShipAsset(renderer, base = 'assets/models/') {
  const tl = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = (f) => tl.loadAsync(assetUrl(base + f)).then((t) => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso; return t; });
  const t0 = performance.now();
  const [gltf, normal, orm, livery] = await Promise.all([new GLTFLoader().loadAsync(assetUrl(base + 'kestrel.json')), tex('kestrel_normal.jpg'), tex('kestrel_orm.jpg'), tex('kestrel_livery.png')]);
  const root = gltf.scene.getObjectByName('kestrel');
  if (!root || !root.getObjectByName('body')) throw new Error('kestrel.glb: missing kestrel/body nodes');
  for (const t of [normal, orm, livery]) renderer.initTexture(t);
  SHIP_ASSET = { root, normal, orm, livery, ms: performance.now() - t0 };
  return SHIP_ASSET;
}
export const shipAsset = () => SHIP_ASSET;

const SHIP_DARK = new THREE.Color(0x1f2024), SHIP_BARE = new THREE.Color(0x8f877c);
function shipBodyMaterial(A, livery) {
  const mat = new THREE.MeshStandardMaterial({ normalMap: A.normal, normalScale: new THREE.Vector2(1, -1), aoMap: A.orm, roughnessMap: A.orm, metalnessMap: A.orm, roughness: 1, metalness: 1, envMapIntensity: 1.5 });
  patch(mat, {});
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  const U = { uLivery: { value: A.livery }, uBase: { value: new THREE.Color(livery.base) }, uStripe: { value: new THREE.Color(livery.stripe) }, uAccent: { value: new THREE.Color(livery.accent) }, uDark: { value: SHIP_DARK }, uBare: { value: SHIP_BARE } };
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r); Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLivery; uniform vec3 uBase, uStripe, uAccent, uDark, uBare;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec4 lv = texture2D(uLivery, vAoMapUv);
          vec3 paint = mix(mix(uBase, uStripe, lv.r), uAccent, lv.g);
          paint = mix(paint, uBare, lv.b);
          vec3 col = lv.a > 0.8 ? paint : (lv.a > 0.45 ? uDark : uBare);
          diffuseColor.rgb = col * mix(1.0, texture2D(aoMap, vAoMapUv).r, 0.55); }`);
  };
  mat.customProgramCacheKey = () => key + 'ship';
  mat.userData.livery = U;
  return rim(mat, livery.glow);
}
// emissive parts share one draw call; the RGBA vertex colour picks the channel (R pads · G vents · B nozzles · A tips/brake bar)
const GLOW_VS = `attribute vec4 color; varying vec4 vC; varying vec3 vP; void main(){ vC = color; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLOW_FS = `uniform vec3 uPad, uVent, uNozzle, uBrake, uTipL, uTipR; varying vec4 vC; varying vec3 vP;
  void main(){ vec3 tip = abs(vP.x) < 1.6 ? uBrake : (vP.x < 0.0 ? uTipL : uTipR);
    gl_FragColor = vec4(vC.r * uPad + vC.g * uVent + vC.b * uNozzle + vC.a * tip, 1.0); }`;

export function buildShipModelGLB(A, livery, seed) {
  const g = A.root.clone(true);
  const glowCol = new THREE.Color(...livery.glow);
  const body = shipBodyMaterial(A, livery);
  const glass = std({ color: 0x0a1014, roughness: 0.04, metalness: 1, envMapIntensity: 2.0 }, {});
  const GU = { uPad: { value: glowCol.clone().multiplyScalar(2) }, uVent: { value: new THREE.Color(0.05, 0.05, 0.05) }, uNozzle: { value: glowCol.clone().multiplyScalar(3) },
    uBrake: { value: new THREE.Color(0.9, 0.04, 0.02) }, uTipL: { value: new THREE.Color(4, 0.2, 0.1) }, uTipR: { value: new THREE.Color(0.2, 4, 0.6) } };
  const glow = new THREE.ShaderMaterial({ uniforms: GU, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, side: THREE.DoubleSide });
  const anchors = {}, piv = (n) => g.getObjectByName(n);
  g.traverse((o) => {
    if (o.name.startsWith('anchor_')) anchors[o.name.slice(7)] = o.position.clone();
    if (!o.isMesh) return;
    const mn = o.material && o.material.name;
    o.material = mn === 'glass' ? glass : mn === 'glow' ? glow : body;
    const lit = o.material !== glow; o.castShadow = lit; o.receiveShadow = lit;
  });
  // LOD: full body near, decimated body beyond ~45 m
  const b0 = g.getObjectByName('body'), b1 = g.getObjectByName('body_lod1');
  if (b0 && b1) { const lod = new THREE.LOD(); b0.parent.remove(b0); b1.parent.remove(b1); b0.position.set(0, 0, 0); b1.position.set(0, 0, 0); lod.addLevel(b0, 0); lod.addLevel(b1, 45); lod.name = 'body_lod'; g.add(lod); }
  const fins = ['fin_L', 'fin_R'].map(piv), canards = ['canard_L', 'canard_R'].map(piv), flaps = ['flap_L', 'flap_R'].map(piv);
  // petals: pivots stay as transforms, one InstancedMesh draws all 16 blades
  const petals = [];
  g.traverse((o) => { if (/^petal_[LR]_\d+$/.test(o.name)) petals.push(o); });
  const petalGeo = petals[0].children[0].geometry;
  const petalMesh = new THREE.InstancedMesh(petalGeo, body, petals.length); petalMesh.castShadow = true; petalMesh.frustumCulled = false;
  for (const pv of petals) { const a = 2 * Math.atan2(pv.quaternion.z, pv.quaternion.w); pv.userData.a = a; pv.rotation.set(0, 0, a, 'ZYX'); pv.clear(); }
  g.add(petalMesh);
  const syncPetals = () => { for (let i = 0; i < petals.length; i++) { petals[i].updateMatrix(); petalMesh.setMatrixAt(i, petals[i].matrix); } petalMesh.instanceMatrix.needsUpdate = true; };
  syncPetals();
  // exhaust cones, energy cells, underglow (same look as the procedural craft)
  const exhaust = [];
  for (const k of ['exhaust_L', 'exhaust_R']) {
    const exMat = addBlend(new THREE.ShaderMaterial({ uniforms: { uCore: { value: new THREE.Color(1, 0.9, 0.7) }, uOuter: { value: glowCol.clone() }, uT: G.uTime, uPow: { value: 1 }, uOver: { value: 0 } }, vertexShader: EXH_VS, fragmentShader: EXH_FS, side: THREE.DoubleSide }));
    const ex = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), exMat);
    ex.position.copy(anchors[k] || new THREE.Vector3(k.endsWith('L') ? -2.35 : 2.35, 0.05, 4.05)); ex.renderOrder = 8; g.add(ex); exhaust.push(ex);
  }
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.07, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8);
  cells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24), 3);
  const c0 = anchors.cells || new THREE.Vector3(0, 0.92, 0.55);
  for (let k = 0; k < 8; k++) cells.setMatrixAt(k, new THREE.Matrix4().makeTranslation(c0.x, c0.y, c0.z + k * 0.34));
  g.add(cells);
  const ugMat = addBlend(new THREE.ShaderMaterial({ uniforms: { uCol: { value: glowCol.clone() }, uI: { value: 1 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`, fragmentShader: `uniform vec3 uCol; uniform float uI; varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); gl_FragColor = vec4(uCol * pow(smoothstep(1.0, 0.0, d), 2.0) * 0.4 * uI, 1.0); }`, side: THREE.DoubleSide }));
  const ug = new THREE.Mesh(new THREE.PlaneGeometry(7, 11).rotateX(-Math.PI / 2), ugMat); ug.position.y = -0.85; ug.renderOrder = 7; g.add(ug);
  return { group: g, exhaust, cells, ugMat, nozzleMat: { color: GU.uNozzle.value }, glowCol, petals, fins, canards, flaps,
    ventMat: { color: GU.uVent.value }, padMat: { color: GU.uPad.value }, brakeMat: { color: GU.uBrake.value }, petalMesh, syncPetals, anchors, body, glb: true };
}

function makeTrail(col) {
  const N = 40, g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3), age = new Float32Array(N * 2), uv = new Float32Array(N * 2 * 2), idx = [];
  for (let i = 0; i < N; i++) { age[i * 2] = age[i * 2 + 1] = i / (N - 1); uv[i * 4] = 0; uv[i * 4 + 2] = 1; if (i < N - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('age', new THREE.BufferAttribute(age, 1)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = addBlend(new THREE.ShaderMaterial({ uniforms: { uCol: { value: col.clone() }, uI: { value: 0 } }, vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, side: THREE.DoubleSide }));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 9;
  return { mesh: m, hist: Array.from({ length: N }, () => new THREE.Vector3()), N, init: false };
}

// ---------- racer ----------
const F = newFrame(), F2 = newFrame();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _mx = new THREE.Matrix4();
const _e = new THREE.Euler();
// ---------- handling tuning surface (world units: metres, seconds, radians) ----------
export const HANDLING = {
  vBase: 92, vBoost: 124, vOver: 168,          // top speeds (m/s) for thrust / boost / overdrive
  accel: 40, accelBoost: 54, accelOver: 70,    // peak thrust (m/s²); fades toward the active top speed
  brake: 46, coastDrag: 0.0009,                // brake decel; k·v² drag when off-throttle
  yawLow: 2.5, yawHigh: 0.95,                  // max yaw rate (rad/s) at crawl vs at vBase — nimble low, calm high
  yawResponse: 10,                             // 1/s: how fast the yaw rate follows the stick
  curveAssist: 0.65,                           // share of track curvature fed into yaw (0 sim … 1 on rails)
  alignAssist: 0.8,                            // 1/s: heading eases back to the track tangent with no steer input
  gripLow: 9, gripHigh: 7,                     // lateral slip decay (1/s) at crawl vs top speed
  gripBoost: 0.85, gripAir: 0.15,              // grip multipliers while boosting / airborne
  slipReturn: 0.35,                            // share of scrubbed slip handed back as forward speed (exit reward)
  airbrakeYaw: 1.6, airbrakeGrip: 0.45, airbrakeDecel: 0.55, // brake+steer: more rotation, looser tail, gentler speed loss
  caveGrip: 1.35,                              // grip multiplier inside the crystal cave
  hover: 1.75, hoverK: 140, hoverC: 17, gravity: 34,
  wall: { brush: 4, heavy: 14, wreck: 34, restitution: 0.42 },     // impact speeds into a barrier (m/s)
  obstacle: { brush: 6, heavy: 25, wreck: 58, maxDeflect: 12 },     // impact speeds into an obstacle (m/s); max sideways kick
  heat: { overdrive: 0.17, boost: 0.035, wake: 0.06, cool: 0.07, water: 0.35, cave: 0.12, rain: 0.05, warn: 0.75, limp: 2.2 },
};
const H = HANDLING;
// Simulation randomness (AI choices, wreck tumble) has its own seeded stream so cosmetic Math.random() use in FX
// can never shift race outcomes; startRace() reseeds it per race.
let SR = rng(1);
export function seedSim(seed) { SR = rng((seed >>> 0) || 1); }
export const V_BASE = H.vBase, V_BOOST = H.vBoost, V_OVER = H.vOver;

export class Racer {
  constructor(track, id, livery, isPlayer, scene) {
    this.handling = HANDLING;
    this.track = track; this.id = id; this.livery = livery; this.name = livery.name; this.isPlayer = isPlayer;
    const m = SHIP_ASSET ? buildShipModelGLB(SHIP_ASSET, livery, id + 1) : buildShipModel(livery, id + 1); this.model = m; this.obj = m.group; scene.add(this.obj);
    this.trails = [makeTrail(m.glowCol), makeTrail(m.glowCol)]; for (const t of this.trails) scene.add(t.mesh);
    this.input = { throttle: 0, brake: 0, steer: 0, boost: false, over: false };
    this.skill = 1; this.aggro = 0.3; this.offset = 0; this.choice = [0, 0]; this.mass = 1;
    this.events = [];
    this.reset(0, 0);
  }
  reset(s, x) {
    const T = this.track; this.path = T.main;
    this.place(T.main, s, x, 0);
    this.energy = 0.35; this.overT = 0; this.boosting = false; this.lap = 0; this.eq = T.mainEq(T.main, s); this.progress = 0;
    this.finished = false; this.finishTime = 0; this.lapStart = 0; this.bestLap = Infinity; this.lapTimes = [];
    this.wrecked = 0; this.ghost = 0; this.lastHitBy = null; this.lastHitT = -9; this.takedowns = 0; this.air = 0;
    this.steerVis = 0; this.yaw = 0; this.pitch = 0; this.roll = 0; this.scrape = 0; this.draft = 0; this.wakeT = 0; this.zone = ZONE.start; this.wet = 0;
    this.heat = 0; this.hull = 1; this.limp = 0; this.overLatch = false; this.airbrake = false; this.slip = 0;
    this.nearLap = new Map(); this.contactCD = new Map(); this.passCD = new Map(); this.wallTouch = [false, false];
    this.crashCount = 0; this.unforced = 0; this.t = 0; this.tumble = null; this.prevS = s; this.wrongT = 0; this.wrongFlag = false;
    this.stallT = 0; this.stallP = 0; this.stalls = 0;
    this.pos = new THREE.Vector3(); this.fwd = new THREE.Vector3(0, 0, -1); this.up = new THREE.Vector3(0, 1, 0); this.right = new THREE.Vector3(1, 0, 0);
    for (const t of this.trails) t.init = false;
  }
  // put the craft on a path, aligned to travel (surface includes the bank at x, so the first step sees no jump)
  place(path, s, x, v) {
    this.path = path; this.s = path.wrapS(s); this.x = x; this.v = v; this.vs = v; this.vx = 0; this.psi = 0; this.yawRate = 0;
    path.frame(this.s, F); this.surfY = F.p.y + F.r.y * x; this.wy = this.surfY + H.hover; this.vy = 0; this.h = H.hover;
    this.eq = this.track.mainEq(path, this.s);
  }
  // paint scheme (hangar pick): recolours the GLB body + glow; the procedural fallback keeps its baked livery
  applyPaint(L) {
    const m = this.model; if (!m.glb) return;
    const U = m.body.userData.livery; U.uBase.value.set(L.base); U.uStripe.value.set(L.stripe); U.uAccent.value.set(L.accent);
    m.glowCol.setRGB(...L.glow);
  }
  // after a path hand-over: re-reference the surface so its velocity stays continuous
  resetSurface() { this.path.frame(this.s, F); this.surfY = F.p.y + F.r.y * this.x; }
  get speed01() { return clamp(this.v / V_OVER, 0, 1); }
  vTop() { const H = this.handling; const z = this.zone === ZONE.cave ? 1.22 : this.zone === ZONE.lake ? 0.95 : 1; return (this.overT > 0 ? H.vOver : this.boosting ? H.vBoost : H.vBase) * z; }

  emit(e) { this.events.push(e); }

  step(dt, time) {
    const H = this.handling;
    this.t = time;
    if (this.wrecked > 0) { this.stepWreck(dt); return; }
    if (this.ghost > 0) this.ghost -= dt;
    const T = this.track, inp = this.input;
    let path = this.path; path.frame(this.s, F);
    const k = F.k;
    // --- energy, boost, overdrive (edge-triggered), heat
    this.limp = Math.max(0, this.limp - dt);
    // overdrive: TAP Space fires instantly (60 % power, 2.4 s); KEEP HOLDING to pump it to full power and a 5 s burn
    // over the first 1.4 s. A fresh tap while overdrive runs (after release) vents heat.
    const press = inp.over && !this.overLatch; this.overLatch = inp.over;
    if (press && this.overT <= 0 && this.energy > 0.985 && this.limp <= 0) {
      this.overHold = 0; this.overPow = 0.6; this.overDur = 2.4; this.overT = this.overDur; this.emit({ type: 'overdrive', charge: 0 });
    } else if (press && this.overT > 0.5 && this.overHold < 0) { this.energy = (this.overT / this.overDur) * 0.5; this.overT = 0; this.heat = Math.max(0, this.heat - 0.25); this.emit({ type: 'vent' }); }
    if (this.overT > 0 && this.overHold >= 0) {
      if (inp.over && this.overHold < 1.4) { const k = Math.min(1.4, this.overHold + dt) - this.overHold; this.overHold += k; this.overPow = 0.6 + 0.4 * this.overHold / 1.4; this.overDur += k * (2.6 / 1.4); this.overT += k * (2.6 / 1.4); }
      else if (!inp.over) this.overHold = -1;   // released: further taps vent
    }
    this.overCharge = this.overT > 0 && this.overHold >= 0 ? this.overHold / 1.4 : 0;
    if (this.overT > 0) { this.overT -= dt; this.energy = Math.max(0, this.overT / (this.overDur || 4.6)); }
    this.boosting = this.overT <= 0 && this.limp <= 0 && inp.boost && this.energy > 0.015 && inp.throttle > 0.1;
    if (this.boosting) this.energy -= 0.15 * dt;
    if (this.overT <= 0) this.energy = Math.min(1, this.energy + 0.011 * dt);
    // earned energy: clean hard cornering at speed tops up the cells, one pip per 4 %
    if (this.overT <= 0 && !this.boosting && Math.abs(inp.steer) > 0.55 && this.v > 70 && !(this.scrape > 0) && !(this.air > 0)) {
      this.turnE = (this.turnE || 0) + 0.035 * dt;
      if (this.turnE >= 0.04) { this.energy = Math.min(1, this.energy + this.turnE); this.turnE = 0; this.emit({ type: 'energy', why: 'LINE' }); }
    }
    { const full = this.energy > 0.985 && this.overT <= 0; if (full && !this.wasFull) this.emit({ type: 'charged' }); this.wasFull = full; }
    let dh = this.overT > 0 ? H.heat.overdrive : this.boosting ? H.heat.boost : -H.heat.cool;
    if (this.wakeT > 1.6) dh += H.heat.wake;
    if (F.zone === ZONE.lake && this.h < 3.2) dh -= H.heat.water;
    if (F.zone === ZONE.cave) dh -= H.heat.cave;
    if (this.weatherWet) dh -= H.heat.rain;
    const ph = this.heat; this.heat = clamp(this.heat + dh * dt, 0, 1);
    if (ph < H.heat.warn && this.heat >= H.heat.warn) this.emit({ type: 'heatwarn' });
    if (this.heat >= 1) { this.overT = 0; this.limp = H.heat.limp; this.heat = 0.62; this.emit({ type: 'overheat' }); }
    // --- yaw: the nose has its own rate; curvature feed-forward keeps it approachable
    const sp = this.v / H.vBase, air = this.air > 0.25;
    const airbrake = inp.brake > 0.3 && Math.abs(inp.steer) > 0.2 && this.v > 30 && !air; this.airbrake = airbrake;
    let yawMax = lerp(H.yawLow, H.yawHigh, smoothstep(0.1, 1.15, sp));
    if (airbrake) yawMax *= H.airbrakeYaw;
    if (air) yawMax *= 0.5;
    const rT = inp.steer * yawMax + k * this.vs * H.curveAssist * (air ? 0.3 : 1);
    this.yawRate += (rT - this.yawRate) * Math.min(1, H.yawResponse * dt);
    const ds0 = this.vs * dt / Math.max(0.4, 1 - k * this.x);
    this.psi += this.yawRate * dt - k * ds0;
    if (Math.abs(inp.steer) < 0.05) this.psi -= this.psi * Math.min(1, H.alignAssist * dt);
    this.psi = clamp(this.psi, -2.6, 2.6);
    const th = k * ds0, vs0 = this.vs; this.vs += this.vx * th; this.vx -= vs0 * th; // the track frame turns under us
    // --- heading-frame thrust, drag and grip
    const c = Math.cos(this.psi), sn = Math.sin(this.psi);
    let f = this.vs * c + this.vx * sn, l = -this.vs * sn + this.vx * c;
    const zoneMul = F.zone === ZONE.cave ? 1.22 : 1;  // cave slipstream; the lake's reward is cooling, not speed
    const vt = (this.overT > 0 ? H.vBoost + (H.vOver - H.vBoost) * (this.overPow ?? 1) : this.boosting ? H.vBoost : H.vBase) * zoneMul * (0.88 + 0.12 * this.hull) * (this.limp > 0 ? 0.62 : 1);
    const acc = this.overT > 0 ? H.accelBoost + (H.accelOver - H.accelBoost) * (this.overPow ?? 1) : this.boosting ? H.accelBoost : H.accel;
    let a = 0;
    if (f < vt) a += inp.throttle * acc * (1 - (Math.max(f, 0) / vt) ** 2) + (inp.throttle > 0 ? 3 : 0);
    else a -= (f - vt) * 0.8;
    if (inp.brake > 0 && f > 0) a -= inp.brake * H.brake * (airbrake ? H.airbrakeDecel : 1);
    if (inp.throttle < 0.05) a -= 2 + H.coastDrag * f * f;
    if (this.draft > 0) a += 6 * this.draft;
    f = Math.max(0, f + a * dt);
    let grip = lerp(H.gripLow, H.gripHigh, smoothstep(0.1, 1.2, sp));
    if (this.boosting || this.overT > 0) grip *= H.gripBoost;
    if (airbrake) grip *= H.airbrakeGrip;
    if (air) grip *= H.gripAir;
    if (F.zone === ZONE.cave) grip *= H.caveGrip;     // crystal rails: precise lines carry momentum
    const l2 = l * Math.exp(-grip * dt); f += Math.abs(l - l2) * H.slipReturn; l = l2;
    this.v = f; this.slip = l;
    this.vs = f * c - l * sn; this.vx = f * sn + l * c;
    this.steerVis = damp(this.steerVis, inp.steer, 8, dt);
    // --- advance (prev kept for swept collision)
    const prevS = this.s, prevX = this.x; this.prevS = prevS;
    this.s += this.vs * dt / Math.max(0.4, 1 - k * this.x); this.x += this.vx * dt;
    if (path.closed) this.s = path.wrapS(this.s);
    let pS = prevS, pX = prevX;
    if (path === T.main) {
      for (const f2 of T.forks) {
        if (prevS < f2.mainDecideS && this.s >= f2.mainDecideS && this.s - prevS < 50) {
          path.point(this.s, this.x, 0, _v);
          f2.branch.frame(f2.branchDecideS, F2); path.frame(f2.mainDecideS, F);
          if (_v.distanceTo(F2.p) < _v.distanceTo(F.p)) {
            const pr = f2.branch.project(_v, Math.round(f2.branchDecideS / STEP), 30);
            this.path = f2.branch; this.s = pr.s; this.x = pr.x; pS = this.s; pX = this.x; this.emit({ type: 'branch', name: f2.branch.name });
            this.resetSurface();
          }
        }
      }
    } else if (this.s >= path.fork.branchMergeS) {
      // hand back to main only where main is the nearer centreline (the paths overlap) or at the branch end;
      // handing over at branchMergeS itself put craft ~55 m off main's centre on an extrapolated surface plane
      path.point(this.s, this.x, 0, _v);
      const hint = Math.round((path.fork.mainMergeS + (this.s - path.fork.branchMergeS)) / STEP);
      const pr = T.main.project(_v, hint, 40);
      if (Math.abs(pr.x) <= Math.abs(this.x) + 1 || this.s >= path.length - 4) {
        this.path = T.main; this.s = pr.s; this.x = pr.x; pS = this.s; pX = this.x; this.emit({ type: 'merge' });
        this.resetSurface();
      }
    }
    path = this.path; path.frame(this.s, F);
    this.walls(F, dt);
    if (this.wrecked > 0) return;
    if (this.scrape > 0) this.scrape -= dt;
    this.obstacles(path, dt, pS, pX);
    if (this.wrecked > 0) return;
    // --- hover
    const surf = F.p.y + F.r.y * this.x;
    const surfVel = clamp((surf - this.surfY) / Math.max(dt, 1e-4), -45, 45); this.surfY = surf;   // physical bound: geometry seams never launch a craft
    const hover = H.hover + Math.sin(time * 2.6 + this.id) * 0.12;
    this.h = this.wy - surf;
    if (this.h < hover + 0.35) this.vy += ((hover - this.h) * H.hoverK - (this.vy - surfVel) * H.hoverC) * dt;
    else this.vy -= H.gravity * dt;
    this.wy += this.vy * dt;
    if (this.wy < surf + 0.55) { if (this.vy - surfVel < -14) this.emit({ type: 'land', imp: surfVel - this.vy }); this.wy = surf + 0.55; this.vy = Math.max(this.vy, surfVel); }
    if (F.zone === ZONE.cave && this.wy > surf + 13) { this.wy = surf + 13; this.vy = Math.min(this.vy, 0); }
    this.h = this.wy - surf;
    this.air = this.h > hover + 1.4 ? this.air + dt : 0;
    if (this.air > 0.3) this.energy = Math.min(1, this.energy + 0.07 * dt);
    this.zone = F.zone;
    // --- wrong way: nose turned back for over a second
    if (Math.abs(this.psi) > 1.9 && this.v > 4) { this.wrongT += dt; if (this.wrongT > 1.2 && !this.wrongFlag) { this.wrongFlag = true; this.emit({ type: 'wrongway' }); } }
    else { this.wrongT = 0; this.wrongFlag = false; }
    this.hull = Math.min(1, this.hull + 0.02 * dt);
    // --- laps (ordered: only a forward crossing of the line counts)
    const eq = T.mainEq(path, this.s);
    if (this.eq < T.startS && eq >= T.startS && eq - this.eq < 120) {
      this.lap++; this.lapCrossT = time + (eq - T.startS) / Math.max(this.vs, 1) * -1;
      if (this.lap > 1) { const lt = time - this.lapStart; this.lapTimes.push(lt); this.bestLap = Math.min(this.bestLap, lt); }
      this.lapStart = time; this.emit({ type: 'lap', lap: this.lap });
    }
    this.eq = eq;
    this.progress = this.lap * T.main.length + ((eq - T.startS + T.main.length) % T.main.length);
  }

  // barriers: tiered, debounced (one impact per contact, then a scrape)
  walls(F, dt) {
    const half = 2.8, W = H.wall;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, lim = side > 0 ? F.bR - half : -F.bL + half;
      if (side > 0 ? this.x > lim : this.x < lim) {
        const imp = this.vx * side; this.x = lim;
        if (!this.wallTouch[i] && imp > W.brush) {
          const tier = imp >= W.heavy ? 'heavy' : 'shunt';
          this.vx = -side * imp * W.restitution;
          const keep = 1 - clamp(imp * (tier === 'heavy' ? 0.011 : 0.006), 0.01, 0.3);
          this.vs *= keep; this.v *= keep;
          this.psi -= side * clamp(imp * 0.012, 0, 0.35); this.yawRate = -side * imp * 0.04;
          if (tier === 'heavy') this.hull = Math.max(0, this.hull - imp * 0.012);
          this.emit({ type: 'wall', side, imp, tier });
          const by = this.lastHitBy && this.t - this.lastHitT < 1.8 ? this.lastHitBy : null;
          const destroy = imp >= W.wreck || this.hull <= 0 || (!this.isPlayer && by && imp > (by.isPlayer ? 16 : 30));
          if (destroy) { this.crash(by ? 'takedown' : 'wall'); return; }
        } else {
          if (imp > 0) this.vx = 0;
          this.scrape = 0.25; const keep = 1 - 0.12 * dt; this.vs *= keep; this.v *= keep;
          this.psi *= 1 - Math.min(1, 2.5 * dt);
        }
        this.wallTouch[i] = true;
      } else this.wallTouch[i] = false;
    }
  }

  // obstacles: swept segment test (no tunnelling at overdrive), tiered, debounced, anti-farm near misses
  obstacles(path, dt, ps, px) {
    const obs = path.obstacles; if (!obs.length) return;
    if (path.closed) { let d = this.s - ps; const Lp = path.length; if (d > Lp / 2) d -= Lp; else if (d < -Lp / 2) d += Lp; ps = this.s - d; } // unwrap across the start line
    const a0 = Math.min(ps, this.s) - 14, a1 = Math.max(ps, this.s) + 14;
    let lo = 0, hi = obs.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (obs[m].s < a0) lo = m + 1; else hi = m; }
    const dS = this.s - ps, dX = this.x - px, L2 = dS * dS + dX * dX;
    for (let i = lo; i < obs.length && obs[i].s < a1; i++) {
      const o = obs[i]; if (o.broken) continue;
      const u = L2 > 1e-6 ? clamp(((o.s - ps) * dS + (o.x - px) * dX) / L2, 0, 1) : 1;
      const cs = ps + dS * u, cx = px + dX * u;
      const ds = cs - o.s, dx = cx - o.x, d = Math.hypot(ds, dx), R = o.r + 2.3;
      if (d < R) {
        if (o.breakable) { o.broken = true; this.emit({ type: 'break', o }); this.energy = Math.min(1, this.energy + (o.kind === 'crystal' ? 0.14 : 0.07)); this.v *= 0.995; continue; }
        const ns = ds / (d || 1), nx = dx / (d || 1), vn = this.vs * ns + this.vx * nx;
        this.s = o.s + ns * R; this.x = o.x + nx * R;
        if (vn < 0) {
          const sev = -vn, fresh = this.t - (this.contactCD.get(o) ?? -9) > 0.5; this.contactCD.set(o, this.t);
          if (sev > H.obstacle.wreck && ns < -0.7 && this.overT <= 0) { this.crash(this.lastHitBy && this.t - this.lastHitT < 1.8 ? 'takedown' : 'obstacle', o); return; }
          // remove the closing component, bounce a little, and turn the rest into speed loss —
          // a glancing blow deflects you, it must not fire you sideways into the barrier
          const e = sev > H.obstacle.brush ? 0.25 : 0.05;
          this.vs -= (1 + e) * vn * ns; this.vx -= (1 + e) * vn * nx;
          this.vx = clamp(this.vx, -H.obstacle.maxDeflect, H.obstacle.maxDeflect);
          const keep = sev > H.obstacle.heavy ? 0.78 : sev > H.obstacle.brush ? 0.9 : 0.97; this.vs = Math.max(this.vs * keep, 10); this.vx *= keep;
          this.v = Math.hypot(this.vs, this.vx);
          this.psi += clamp(nx * sev * 0.014, -0.35, 0.35);
          this.hitJolt = Math.min(1, (this.hitJolt || 0) + sev / 60); this.hitSide = Math.sign(nx) || 1;   // visual roll/pitch shove, decays in updateVisual
          if (sev > H.obstacle.heavy) this.hull = Math.max(0, this.hull - sev * 0.006);
          if (fresh) this.emit({ type: 'hit', o, sev, tier: sev < H.obstacle.brush ? 'brush' : sev < H.obstacle.heavy ? 'shunt' : 'heavy' });
          if (this.hull <= 0) { this.crash('obstacle', o); return; }
        }
      } else if (d < R + 3.2 && this.v > 55 && this.ghost <= 0 && ds > -1 && ds < 3 && this.nearLap.get(o) !== this.lap) {
        this.nearLap.set(o, this.lap); this.energy = Math.min(1, this.energy + 0.05); this.emit({ type: 'near', o });
      }
    }
  }

  crash(cause, o) {
    if (this.wrecked > 0) return;
    this.wrecked = 2.6; this.crashCount++; this.crashCause = cause;
    this.tumble = {
      pos: this.pos.clone(), vel: this.fwd.clone().multiplyScalar(this.v * 0.55).add(this.right.clone().multiplyScalar(this.vx * 0.6)).add(new THREE.Vector3(0, 9 + SR() * 8, 0)),
      rot: new THREE.Vector3((SR() - 0.5) * 7, (SR() - 0.5) * 5, (SR() - 0.5) * 9),
    };
    this.crashS = this.s; this.crashPath = this.path;
    this.emit({ type: 'crash', cause, by: this.lastHitBy && this.t - this.lastHitT < 1.8 ? this.lastHitBy : null, pos: this.pos.clone(), kind: o ? o.kind : cause });
    this.v = 0; this.vs = 0; this.vx = 0; this.overT = 0; this.boosting = false;
  }
  stepWreck(dt) {
    this.wrecked -= dt; const tb = this.tumble;
    tb.vel.y -= 26 * dt; tb.vel.multiplyScalar(1 - 0.6 * dt); tb.pos.addScaledVector(tb.vel, dt);
    this.path.frame(this.s, F);
    const floor = F.p.y + 0.8; if (tb.pos.y < floor) { tb.pos.y = floor; tb.vel.y = Math.abs(tb.vel.y) * 0.3; tb.vel.multiplyScalar(0.7); tb.rot.multiplyScalar(0.7); }
    this.obj.position.copy(tb.pos);
    this.obj.rotation.x += tb.rot.x * dt; this.obj.rotation.y += tb.rot.y * dt; this.obj.rotation.z += tb.rot.z * dt;
    this.pos.copy(tb.pos);
    if (this.wrecked <= 0) this.respawn();
  }
  // respawn a little *behind* the wreck (no shortcut exploit), aligned, centred, briefly ghosted
  respawn() {
    const p = this.crashPath || this.path;
    let s = (this.crashS ?? this.s) - 15;
    if (!p.closed) s = Math.max(s, p.fork.branchDecideS + 5);
    this.place(p, s, clamp(p.frame(p.wrapS(s), F).line * 0.3, -5, 5), 40);
    this.ghost = 2.0; this.lastHitBy = null; this.tumble = null; this.hull = Math.max(this.hull, 0.65); this.heat = Math.min(this.heat, 0.3);
    this.wallTouch = [false, false];
    for (const t of this.trails) t.init = false;
    this.emit({ type: 'respawn' });
  }

  // world transform + visual FX state
  updateVisual(dt, cam) {
    if (this.wrecked > 0) { this.updateFx(dt, cam); return; }
    const path = this.path; path.frame(this.s, F);
    this.pos.copy(F.p).addScaledVector(F.r, this.x); this.pos.y = this.wy;
    this.yaw = damp(this.yaw, -this.psi, 18, dt);
    const pitchT = clamp((this.vy - (this.surfVelPrev ?? 0)) / Math.max(this.v, 10) * 1.5, -0.35, 0.35) * (this.air > 0.1 ? 1 : 0.3) + (this.airbrake ? 0.04 : 0);
    this.pitch = damp(this.pitch, pitchT, 6, dt);
    const latG = this.yawRate * this.v;                                // lateral accel proxy → visual bank only
    this.roll = damp(this.roll, clamp(-latG * 0.0042 - this.steerVis * 0.08, -0.55, 0.55), 7, dt);
    this.hitJolt = Math.max(0, (this.hitJolt || 0) - dt * 3.2);   // collision shove: damped wobble away from the contact
    const jolt = this.hitJolt * this.hitJolt, jw = Math.sin((1 - this.hitJolt) * 22);
    const roll = this.roll + Math.sin(this.t * 3.1 + this.id) * 0.012 - (this.hitSide || 0) * jolt * 0.3 * jw;
    this.pitch += jolt * 0.06 * jw;
    _mx.makeBasis(F.r, F.u, _w.copy(F.t).negate());
    this.obj.quaternion.setFromRotationMatrix(_mx);
    _e.set(this.pitch, this.yaw, roll, 'YXZ'); _q.setFromEuler(_e); this.obj.quaternion.multiply(_q);
    this.obj.position.copy(this.pos);
    const vib = (this.input.throttle * 0.012 + this.speed01 * 0.01 + (this.overT > 0 ? 0.03 : 0) + (this.limp > 0 ? 0.05 : 0)) * (this.wrecked > 0 ? 0 : 1);
    this.obj.position.y += Math.sin(G.uTime.value * 61 + this.id) * vib; this.obj.position.x += Math.sin(G.uTime.value * 47) * vib * 0.6;
    this.fwd.set(0, 0, -1).applyQuaternion(this.obj.quaternion); this.up.set(0, 1, 0).applyQuaternion(this.obj.quaternion); this.right.set(1, 0, 0).applyQuaternion(this.obj.quaternion);
    this.obj.visible = !(this.ghost > 0 && Math.sin(this.t * 40) > 0.3);
    this.updateFx(dt, cam);
  }
  updateFx(dt, cam) {
    const m = this.model, over = this.overT > 0, boost = this.boosting;
    const thr = this.wrecked > 0 ? 0 : this.input.throttle;
    // engine pulse: noisy combustion flutter whose rate climbs with speed, plus afterburner pops on boost
    const tt = G.uTime.value, rate = 9 + this.v * 0.22;
    let pulse = 0.82 + 0.2 * noise2(tt * rate * 0.5, this.id * 7.1) + 0.1 * Math.sin(tt * rate * 2.1 + this.id);
    if ((boost || over) && Math.random() < dt * 9) this.pop = 1;
    this.pop = Math.max(0, (this.pop || 0) - dt * 7); pulse += this.pop * 0.55;
    this.pulse = pulse;
    const len = this.wrecked > 0 ? 0.01 : (0.9 + thr * 1.6 + (boost ? 3.2 : 0) + (over ? 6 : 0) + this.speed01 * 1.2) * (0.85 + pulse * 0.2);
    const core = over ? [1.0, 0.85, 1.4] : boost ? [0.8, 0.95, 1.3] : [1.2, 0.9, 0.6];
    const outer = over ? [0.8, 0.2, 1.4] : boost ? [0.25, 0.6, 1.4] : m.glowCol.toArray();
    for (const ex of m.exhaust) {
      const w = 1 + (over ? 0.5 : 0) + this.pop * 0.25;
      ex.scale.set(w, w, damp(ex.scale.z, len, 18, dt));
      const u = ex.material.uniforms; u.uCore.value.setRGB(...core).multiplyScalar(1.3); u.uOuter.value.setRGB(...outer).multiplyScalar(1.4);
      u.uPow.value = (0.45 + thr * 0.45 + (boost ? 0.5 : 0) + (over ? 0.9 : 0)) * pulse; u.uOver.value = over ? 1 : boost ? 0.45 : 0;
    }
    m.nozzleMat.color.setRGB(...outer).multiplyScalar((2 + thr * 2) * pulse);
    // mechanical response: vanes + canards follow the stick, flaps open on brake, petals flare on boost
    const st = this.steerVis, brk = this.wrecked > 0 ? 0 : this.input.brake;
    this.flapA = damp(this.flapA || 0, brk * (this.airbrake ? 1.15 : 0.8), 10, dt);
    this.petalA = damp(this.petalA || 0, over ? 1 : boost ? 0.7 : thr * 0.15, 8, dt);
    for (const f of m.fins) f.rotation.y = -st * 0.42;
    for (const c of m.canards) { c.rotation.y = -st * 0.3; c.rotation.x = -this.pitch * 0.8; }
    for (const f of m.flaps) f.rotation.x = -this.flapA;
    for (const pv of m.petals) pv.rotation.set(0, this.petalA * 0.55, pv.userData.a, 'ZYX');
    if (m.syncPetals) m.syncPetals();
    if (m.brakeMat) m.brakeMat.color.setRGB(0.9 + brk * 7, 0.04 + brk * 0.3, 0.02 + brk * 0.1).multiplyScalar(this.wrecked > 0 ? 0.1 : 1);
    // heat on the vents: dark → ember → white, flickering in the warning band (shape + motion, not only colour)
    const h = this.heat || 0, warn = h > 0.75 ? 0.6 + 0.4 * Math.sin(G.uTime.value * 22) : 1;
    m.ventMat.color.setRGB(0.05 + h * h * 4.5 * warn, 0.04 + h * h * h * 2.2 * warn, 0.03 + Math.max(0, h - 0.8) * 6 * warn);
    m.padMat.color.copy(m.glowCol).multiplyScalar((1.2 + (this.h < 2.6 ? 0.8 : 0) + (boost ? 0.8 : 0)) * (0.85 + pulse * 0.2) * (this.wrecked > 0 ? 0 : 1));
    // energy cells
    for (let k = 0; k < 8; k++) {
      const lit = clamp(this.energy * 8 - k, 0, 1), full = this.energy > 0.985;
      const pulse = full ? 0.6 + 0.4 * Math.sin(this.t * 10) : 1;
      m.cells.instanceColor.setXYZ(k, (0.05 + lit * (full ? 2.5 : 0.5)) * pulse, (0.05 + lit * (full ? 0.6 : 1.6)) * pulse, (0.06 + lit * (full ? 3.0 : 2.4)) * pulse);
    }
    m.cells.instanceColor.needsUpdate = true;
    m.ugMat.uniforms.uI.value = this.wrecked > 0 ? 0 : (0.6 + (this.h < 2.5 ? 0.4 : 0)) * (0.8 + pulse * 0.25);
    // trails
    const show = this.wrecked > 0 ? 0 : clamp((this.v - 70) / 40, 0, 1) * 0.18 + (boost ? 0.5 : 0) + (over ? 1.0 : 0);
    for (let i = 0; i < 2; i++) {
      const tr = this.trails[i], sd = i ? 1 : -1;
      _v.set(sd * 2.35, 0.05, 4.4).applyQuaternion(this.obj.quaternion).add(this.obj.position);
      if (!tr.init) { for (const h of tr.hist) h.copy(_v); tr.init = true; }
      for (let k = tr.N - 1; k > 0; k--) tr.hist[k].copy(tr.hist[k - 1]); tr.hist[0].copy(_v);
      const pos = tr.mesh.geometry.attributes.position;
      for (let k = 0; k < tr.N; k++) {
        const p = tr.hist[k], nxt = tr.hist[Math.min(tr.N - 1, k + 1)], prv = tr.hist[Math.max(0, k - 1)];
        _w.subVectors(prv, nxt); const toCam = _v.subVectors(cam.position, p); const side = _w.cross(toCam).normalize().multiplyScalar(0.13 + (boost ? 0.06 : 0) + (over ? 0.16 : 0));
        pos.setXYZ(k * 2, p.x - side.x, p.y - side.y, p.z - side.z); pos.setXYZ(k * 2 + 1, p.x + side.x, p.y + side.y, p.z + side.z);
      }
      pos.needsUpdate = true;
      const tu = tr.mesh.material.uniforms; tu.uI.value = damp(tu.uI.value, show, 6, dt);
      tu.uCol.value.setRGB(...outer).multiplyScalar(1.4);
    }
  }
}

// ---------- AI: heading controller + curvature/braking-distance speed planner ----------
// Tendencies change planning (corner speed margin, traffic behaviour, boost appetite), never physics.
export const TENDENCY = {
  keeper:  { aLat: 44, margin: 7, draft: 0.2, contact: 0, boost: 0.55, label: 'LINE KEEPER' },
  drafter: { aLat: 47, margin: 6, draft: 1.0, contact: 0.2, boost: 0.8, label: 'DRAFTER' },
  contact: { aLat: 48, margin: 6, draft: 0.4, contact: 1.0, boost: 1.0, label: 'CONTACT RACER' },
};
export function aiDrive(r, all, player, dt) {
  const T = r.track, path = r.path, tend = r.tend || TENDENCY.keeper;
  const v = Math.max(r.v, 12), L = 18 + v * 0.5;
  path.frame(r.s + L, F);
  let tx = F.line * 0.85 + r.offset;
  // fork choice: commit to the chosen side early
  let forkSide = 0;
  if (path === T.main) {
    for (let i = 0; i < T.forks.length; i++) {
      const f = T.forks[i];
      if (r.s > f.mainForkS - 320 && r.s < f.mainDecideS) {
        path.frame(Math.min(r.s + 45, f.mainDecideS), F2);
        const off = Math.abs(F2.branchOff);
        tx = r.choice[i] ? f.side * Math.max(off + 3, F2.hw - 4) : -f.side * 5;
        forkSide = r.choice[i] && r.s > f.mainForkS - 60 ? f.side : 0;
      }
    }
  }
  // traffic: drafters tuck in then pull out to pass; keepers hold their line; contact racers lean on rivals
  let wantSpeed = Infinity;
  for (const o of all) {
    if (o === r || !o.active || o.wrecked > 0 || o.path !== r.path) continue;
    const ds = o.s - r.s, dx = o.x - r.x;
    if (ds > 0 && ds < 34 && Math.abs(dx) < 4.6) {
      if (tend.draft > 0.5 && ds > 9 && r.v < o.v + 6) tx = o.x;                           // sit in the wake
      else tx = o.x + (o.x > 0 ? -6.5 : 6.5);                                                // pull out to pass
      if (ds < 14 && r.v > o.v) wantSpeed = Math.min(wantSpeed, o.v + (tend.contact > 0.5 ? 6 : 1)); // don't rear-end
    }
    if (tend.contact > 0.5 && Math.abs(ds) < 7 && Math.abs(dx) < 9 && (o === player || SR() < 0.3)) tx = o.x;
  }
  // obstacle avoidance has the final say: the *nearest* conflicting obstacle picks the side,
  // choosing a gap that also clears whatever follows it; the aim point shortens so the dodge happens in time
  let aim = L, hazard = false;
  const obs = path.obstacles, margin = 4.5 + v * 0.02;
  if (r.dodge && (r.dodge.path !== path || r.dodge.o.s < r.s - 4)) r.dodge = null;
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i], ds = o.s - r.s; if (ds < 2 || ds > 150 || o.broken) continue;
    if (o.breakable) { if (tend.contact > 0.5 && Math.abs(o.x - tx) < 6) tx = o.x; continue; }
    const tt = ds / v, xm = r.x + r.vx * Math.min(tt, 0.9);          // momentum-only prediction
    const xp = r.x + (tx - r.x) * clamp(ds / L, 0, 1);              // where the plan takes us
    const held = r.dodge && r.dodge.o === o;
    if (!held && Math.abs(o.x - xp) >= o.r + margin && Math.abs(o.x - tx) >= o.r + margin && Math.abs(o.x - xm) >= o.r + margin) continue;
    path.frame(o.s, F2);
    let side = held ? r.dodge.side : 0;
    if (!side) {
      const cands = [-1, 1].filter((sd) => { const c = o.x + sd * (o.r + margin + 1.5); return c > -F2.bL + 3 && c < F2.bR - 3; });
      const clear = (sd) => { const c = o.x + sd * (o.r + margin + 1.5); for (let j = i + 1; j < obs.length && obs[j].s < o.s + 70; j++) { const q = obs[j]; if (!q.broken && !q.breakable && Math.abs(q.x - c) < q.r + 4) return false; } return true; };
      if (forkSide) cands.sort((p1, p2) => (forkSide > 0 ? p2 - p1 : p1 - p2));
      else cands.sort((p1, p2) => Math.abs(o.x + p1 * 9 - xm) - Math.abs(o.x + p2 * 9 - xm)); // go with the momentum
      side = cands.find(clear) ?? cands[0] ?? (o.x > 0 ? -1 : 1);
      r.dodge = { o, side, path };
    }
    tx = o.x + side * (o.r + margin + 1.5);
    aim = Math.min(aim, Math.max(14, ds * 0.75));
    // can we make the lateral move in time? if not, shed speed
    const need = Math.max(0, Math.abs(tx - r.x) - 1), avail = ds / Math.max(r.v, 1);
    if (need > 0.5 * 22 * avail * avail) wantSpeed = Math.min(wantSpeed, ds / Math.sqrt(2 * need / 22));
    hazard = true;
    break;
  }
  path.frame(r.s + aim * 0.5, F2);
  tx = clamp(tx, -F2.bL + 3.4, F2.bR - 3.4);
  // cascaded controller: course error → bounded yaw-rate demand (+ the curvature the assist doesn't cover) → stick
  const psiD = clamp(Math.atan2(tx - r.x, aim), -0.3, 0.3), course = Math.atan2(r.vx, Math.max(r.vs, 5));
  path.frame(r.s, F2);
  const slipA = r.psi - course;                                   // nose leading the course → wait for grip
  let rD = clamp((psiD - course) * 2.2 - slipA * 3.0, -0.7, 0.7) + F2.k * r.vs * (1 - H.curveAssist);
  if (Math.abs(r.psi - psiD) > 0.35 && Math.sign(rD) === Math.sign(r.psi - psiD)) rD = 0; // never wind the nose further out
  const yawMax = lerp(H.yawLow, H.yawHigh, smoothstep(0.1, 1.15, r.v / H.vBase));
  r.input.steer = clamp(rD / yawMax, -1, 1);
  // speed plan: the slowest of (corner speed + braking distance) over the next 180 m
  let vPlan = H.vOver * 1.1;
  for (let d = 0; d <= 180; d += 10) {
    path.frame(r.s + d, F2);
    const vc = Math.sqrt((tend.aLat * r.skill * (F2.zone === ZONE.cave ? H.caveGrip : 1)) / (Math.abs(F2.k) + 1e-4)) - tend.margin;
    vPlan = Math.min(vPlan, Math.sqrt(Math.max(0, vc) ** 2 + 2 * 36 * d));
  }
  vPlan = Math.min(vPlan, wantSpeed);
  r.input.throttle = r.v < vPlan - 2 ? 1 : r.v < vPlan + 3 ? 0.35 : 0;
  r.input.brake = r.v > vPlan + 5 ? clamp((r.v - vPlan) / 14, 0.2, 1) : 0;
  r.plan = { vPlan, wantSpeed, hazard, aim };   // telemetry for traces / the handling gym
  let clearAhead = true; for (const o of path.obstacles) { const d2 = o.s - r.s; if (d2 > 0 && d2 < 260 && !o.broken && !o.breakable) { clearAhead = false; break; } }
  const straight = vPlan > H.vBase * 1.15 && clearAhead && !hazard;
  r.input.boost = straight && r.energy > 0.3 && r.heat < 0.6 && (r.boostMood ?? 1) < tend.boost + 0.2;
  // AI overdrive: decide on a clear straight, hold Space ~1.5 s (full charge), release to fire
  if (!r.aiHold && straight && r.energy > 0.99 && r.heat < 0.3 && vPlan > H.vBoost && SR() < dt * 0.6) r.aiHold = 1e-3;
  if (r.aiHold) r.aiHold += dt;
  r.input.over = r.aiHold > 0 && r.aiHold < 1.5; if (r.aiHold >= 1.5) r.aiHold = 0;   // tap + hold = full overdrive
  // stall watchdog: little progress for 3 s → realign; repeated → quiet recover (never into the player)
  r.stallT += dt;
  if (r.stallT > 3) {
    if (r.progress - r.stallP < 25 && !r.finished && r.ghost <= 0) {
      r.stalls++; r.psi *= 0.3; r.vx *= 0.3;
      const near = player && player.path === r.path && Math.abs(player.s - r.s) < 40;
      if (r.stalls >= 2 && !near) { r.crashS = r.s + 15; r.crashPath = r.path; r.respawn(); r.v = r.vs = 45; r.stalls = 0; r.emit({ type: 'recover' }); }
    } else r.stalls = 0;
    r.stallT = 0; r.stallP = r.progress;
  }
}

// ---------- contact between craft: tiered, mass-aware, debounced; draft, wake exposure, close passes ----------
export function contacts(racers, time, dt = 1 / 120) {
  for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
    const a = racers[i], b = racers[j];
    if (!a.active || !b.active || a.wrecked > 0 || b.wrecked > 0 || a.ghost > 0 || b.ghost > 0 || a.path !== b.path) continue;
    let ds = b.s - a.s; if (a.path.closed) { const Lp = a.path.length; if (ds > Lp / 2) ds -= Lp; if (ds < -Lp / 2) ds += Lp; }
    const dx = b.x - a.x;
    // overtake: the pair swapped order while side by side — the one now ahead earns a slice of energy
    { const key = a.passSide || (a.passSide = new Map()), sg = Math.sign(ds), was = key.get(b); key.set(b, sg);
      if (was && sg && was !== sg && Math.abs(ds) < 10 && Math.abs(dx) < 16) { const ahead = sg > 0 ? b : a, behind = ahead === a ? b : a;
        if (ahead.v > behind.v && time - (ahead.otCD?.get(behind) ?? -9) > 4) { (ahead.otCD ||= new Map()).set(behind, time); ahead.energy = Math.min(1, ahead.energy + 0.07); ahead.emit({ type: 'overtake', other: behind }); } } }
    // close pass (not contact): the faster ship earns induction once per rival per 6 s
    if (Math.abs(ds) < 3 && Math.abs(dx) > 4.8 && Math.abs(dx) < 7 && Math.abs(a.v - b.v) > 8) {
      const fast = a.v > b.v ? a : b, slow = fast === a ? b : a;
      if (fast.v > 55 && time - (fast.passCD.get(slow) ?? -9) > 6) { fast.passCD.set(slow, time); fast.energy = Math.min(1, fast.energy + 0.08); fast.emit({ type: 'closepass', other: slow }); }
    }
    if (Math.abs(ds) > 7.2 || Math.abs(dx) > 4.8) continue;
    const fresh = time - (a.contactCD.get(b) ?? -9) > 0.4; a.contactCD.set(b, time);
    if (a.overT > 0 && b.overT <= 0) { b.lastHitBy = a; b.lastHitT = time; b.crash('takedown'); continue; }
    if (b.overT > 0 && a.overT <= 0) { a.lastHitBy = b; a.lastHitT = time; a.crash('takedown'); continue; }
    const ma = a.mass || 1, mb = b.mass || 1, wa = mb / (ma + mb), wb = ma / (ma + mb);
    if (Math.abs(ds) < 4.5) {
      const dir = Math.sign(dx) || 1, ov = 4.8 - Math.abs(dx);
      a.x -= dir * ov * wa; b.x += dir * ov * wb;
      const rel = (a.vx - b.vx) * dir;                       // > 0: a closing on b
      const imp = Math.abs(rel), tier = imp < 4 ? 'brush' : imp < 12 ? 'shunt' : 'heavy';
      const push = (tier === 'brush' ? 1.5 : 4) + imp * 0.55;
      const avg = (a.vx * ma + b.vx * mb) / (ma + mb);
      a.vx = avg - dir * push * wa * 2; b.vx = avg + dir * push * wb * 2;
      if (tier !== 'brush') {
        if (rel > 0) { b.lastHitBy = a; b.lastHitT = time; } else { a.lastHitBy = b; a.lastHitT = time; }
        if (tier === 'heavy') { a.hull = Math.max(0, a.hull - imp * 0.006 * wa); b.hull = Math.max(0, b.hull - imp * 0.006 * wb); }
      }
      if (fresh) { a.emit({ type: 'bump', other: b, imp, tier }); b.emit({ type: 'bump', other: a, imp, tier }); }
    } else {
      const back = ds > 0 ? a : b, front = ds > 0 ? b : a;
      if (back.v > front.v) {
        const dv = back.v - front.v, tier = dv < 4 ? 'brush' : dv < 12 ? 'shunt' : 'heavy';
        front.vs += dv * 0.45 * wb; back.vs -= dv * 0.6 * wa; back.v = Math.max(0, back.v - dv * 0.6 * wa); front.v += dv * 0.45 * wb;
        if (tier !== 'brush') { front.lastHitBy = back; front.lastHitT = time; }
        if (fresh) back.emit({ type: 'bump', other: front, imp: dv, tier });
      }
      if (ds > 0) a.s = b.s - 7.2; else b.s = a.s - 7.2;
    }
  }
  // drafting + wake exposure (WAKEWEAVING): induction while tucked in, heat + buffeting if you linger
  for (const r of racers) {
    if (!r.active) continue;
    r.draft = 0; let inWake = false;
    for (const o of racers) {
      if (o === r || !o.active || o.path !== r.path || o.wrecked > 0) continue;
      const ds = o.s - r.s;
      if (ds > 7 && ds < 38 && Math.abs(o.x - r.x) < 3.5 && r.v > 50) { r.draft = Math.max(r.draft, 1 - (ds - 7) / 31); inWake = true; }
    }
    if (r.draft > 0) r.energy = Math.min(1, r.energy + 0.05 * r.draft * dt);
    r.wakeT = inWake ? r.wakeT + dt : Math.max(0, r.wakeT - dt * 2);
  }
}
