import * as THREE from '../fable-flight/vendor/three.module.js';
import { mergeGeometries } from '../fable-flight/utils/BufferGeometryUtils.js';
import { Club, ROOMS, COLLIDERS, EXIT, SHIFT_SECONDS, distance, rng, walkRoute } from './model.mjs';

const $ = id => document.getElementById(id);
const embedded = window.parent !== window;
if (embedded) document.body.classList.add('embedded');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
$('touch').hidden = !touch;
let memory = {}, savedShift = 1;
try { const saved = JSON.parse(localStorage.getItem('flamingo-3d-v1') || '{}'); memory = saved.memory || {}; savedShift = Math.max(1, Number(saved.shift) || 1); } catch {}
let club = new Club(73191, savedShift, memory), running = false, paused = false, reported = false;
let tool = 'hand', cameraView = 0, yaw = .53, tilt = 1, drag = null, pointerMoved = false, patrolPath = [];
const floorRay = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), floorPoint = new THREE.Vector3();
const keys = new Set(), touchKeys = new Set();
const toolDefs = [
  { id: 'hand', name: 'Talk', path: 'M7 12V8a1.5 1.5 0 0 1 3 0v3-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 4-3 7-7 7-3 0-5-2-6-4l-3-5c-1-2 1-3 2-2l2 1' },
  { id: 'mop', name: 'Mop', path: 'M18 2 8 16m-3 0h8l1 6H3l2-6m2 2v4m3-4v4' },
  { id: 'broom', name: 'Broom', path: 'M18 2 9 14m-3-1 8 5-4 5-8-5 4-5m-1 3 7 4' },
  { id: 'sign', name: 'Floor sign', path: 'm12 3 9 18H3l9-18m0 6v5m0 3h.01' },
  { id: 'water', name: 'Water', path: 'M9 2h6v4l2 3v12H7V9l2-3V2m-1 10h8m-7 5h6' },
  { id: 'breath', name: 'Breath test', path: 'M8 6h9v15H8V6m9 1h4V4h-9v2m-2 6h5m-5 4h5' },
  { id: 'ties', name: 'Restraints', path: 'M7 4c-7 0-7 14 0 14s7-14 0-14m10 2c-7 0-7 14 0 14s7-14 0-14M9 9l6 3' },
  { id: 'rope', name: 'Barrier', path: 'M4 5v17m16-17v17M2 5h4m12 0h4M4 8c5 6 11 6 16 0M2 22h4m12 0h4' },
  { id: 'aid', name: 'First aid', path: 'M3 6h18v15H3V6m5 0V3h8v3m-4 4v7m-3-3h6' },
];
for (let i = 0; i < toolDefs.length; i++) {
  const t = toolDefs[i], button = document.createElement('button'); button.dataset.tool = t.id; button.className = i === 0 ? 'active' : '';
  button.title = `${i + 1}: ${t.name}`; button.setAttribute('aria-label', `Select ${t.name}`); button.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');
  button.innerHTML = `<kbd>${i + 1}</kbd><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${t.path}"/></svg><small>${t.name}</small>`;
  button.addEventListener('click', () => selectTool(t.id)); $('tools').append(button);
}
function selectTool(id) { tool = id; document.querySelectorAll('[data-tool]').forEach(b => { const active = b.dataset.tool === id; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); }); }

class ClubAudio {
  constructor() { this.ctx = null; this.enabled = false; this.lastBeat = -1; this.master = null; }
  toggle() { if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx = new A(); this.master = this.ctx.createGain(); this.master.gain.value = .07; this.master.connect(this.ctx.destination); } this.enabled = !this.enabled; this.ctx.resume(); $('sound').textContent = this.enabled ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-label', this.enabled ? 'Mute game sound' : 'Enable game sound'); }
  tone(freq, duration, type = 'sine', volume = 1) { if (!this.enabled || !this.ctx) return; const o = this.ctx.createOscillator(), g = this.ctx.createGain(), now = this.ctx.currentTime; o.type = type; o.frequency.setValueAtTime(freq, now); g.gain.setValueAtTime(volume, now); g.gain.exponentialRampToValueAtTime(.001, now + duration); o.connect(g); g.connect(this.master); o.start(now); o.stop(now + duration); }
  tick(t, room) { if (!this.ctx || !this.enabled) return; const outside = room === 'bath' || room === 'alley'; this.master.gain.setTargetAtTime(!running || paused || club.closing ? .005 : outside ? .018 : .065, this.ctx.currentTime, .1); const beat = Math.floor(t * 2.1); if (beat !== this.lastBeat && running && !paused && !club.closing) { this.lastBeat = beat; this.tone(beat % 4 === 0 ? 48 : 62, .23, 'sine', 1.2); if (beat % 2) this.tone(180 + (beat % 8) * 30, .07, 'triangle', .25); } }
  act() { this.tone(300, .08, 'triangle', .3); }
  crash() { this.tone(1350, .18, 'sawtooth', .22); this.tone(2060, .3, 'triangle', .18); }
}
const audio = new ClubAudio();
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('club'), antialias: true, powerPreference: 'high-performance' }); }
catch (error) { $('failure').hidden = false; $('arrival').hidden = true; throw error; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.28;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#121321'); scene.fog = new THREE.Fog('#151324', 39, 82);
const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, .1, 160);
const hemi = new THREE.HemisphereLight('#b8c4e1', '#4d303e', 1.7); scene.add(hemi);
const moon = new THREE.DirectionalLight('#c1d0e5', 1.15); moon.position.set(-9, 20, 12); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); moon.shadow.camera.left = -26; moon.shadow.camera.right = 26; moon.shadow.camera.top = 26; moon.shadow.camera.bottom = -26; moon.shadow.camera.near = .5; moon.shadow.camera.far = 60; moon.shadow.bias = -.0007; scene.add(moon);
const mats = new Map();
function material(color, roughness = .7, metalness = 0, emissive = null) { const key = `${color}/${roughness}/${metalness}/${emissive}`; if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...(emissive ? { emissive, emissiveIntensity: .9 } : {}) })); return mats.get(key); }
const geo = { box: new THREE.BoxGeometry(1, 1, 1), sphere: new THREE.SphereGeometry(1, 14, 10), cylinder: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 12) };
function mesh(shape, x, y, z, sx, sy, sz, mat, parent = scene) { const m = new THREE.Mesh(geo[shape], mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
const wood = material('#392a32', .46), velvet = material('#803753', .93), darkMetal = material('#313241', .36, .62), brass = material('#c8a170', .3, .7), white = material('#ddd3c4', .35), tile = material('#6b7c81', .35), black = material('#191b26', .6);
const pink = material('#ff6197', .25, .15, '#ff3a89'), cyan = material('#75e9e8', .25, .1, '#46ddd7'), yellow = material('#edd491', .3, .2, '#ddb767');
function tube(points, radius, mat, parent = scene) { const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); const m = new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 5, radius, 7, false), mat); m.castShadow = true; parent.add(m); return m; }
function textPanel(text, x, y, z, width, color = '#ecd9af', size = 128, parent = scene) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256; const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256); ctx.font = `800 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = color; ctx.shadowBlur = 15; ctx.fillStyle = color; ctx.fillText(text, 512, 128, 960);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide })); panel.position.set(x, y, z); parent.add(panel); return panel;
}
function light(color, x, y, z, intensity, range = 10) { const l = new THREE.PointLight(color, intensity, range, 1.5); l.position.set(x, y, z); scene.add(l); return l; }
function batchMeshes(root, recursive = false, exclude = new Set()) {
  const buckets = new Map(); root.updateMatrixWorld(true); const inverse = root.matrixWorld.clone().invert();
  const visit = m => {
    if (!m.isMesh || exclude.has(m) || m.material.transparent || Array.isArray(m.material)) return;
    if (!buckets.has(m.material)) buckets.set(m.material, []); buckets.get(m.material).push(m);
  };
  if (recursive) root.traverse(visit); else root.children.forEach(visit);
  for (const [mat, meshes] of buckets) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map(m => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld)));
    const merged = mergeGeometries(geometries, false); geometries.forEach(g => g.dispose());
    if (!merged) continue;
    const combined = new THREE.Mesh(merged, mat); combined.castShadow = true; combined.receiveShadow = true; root.add(combined);
    for (const m of meshes) m.parent.remove(m);
  }
}
const danceLight = light('#f865a0', -3, 5, -3, 12, 17), blueLight = light('#76d4fa', 5, 4, -7, 12, 15), barLight = light('#ffbc72', -12, 3, -3, 11, 13), vipLight = light('#bd80ed', 12, 4, -6, 10, 12);
light('#a0e2cd', 12, 3, 8, 8, 11); light('#edbf8a', 0, 4, 13, 8, 14); light('#c1dbf3', -12, 4, 10, 6, 13);
const decor = new THREE.Group(); scene.add(decor);
mesh('box', 0, -.27, 1, 35.5, .5, 37, material('#161924', .64), decor);
mesh('box', 0, -.03, -3, 15, .1, 14, material('#30303c', .25, .3), decor);
mesh('box', -12, -.03, -4, 8, .1, 18, material('#3d2e39', .7), decor);
mesh('box', 12, -.03, -6, 8, .1, 11, material('#35243e', .85), decor);
mesh('box', 12, -.02, 8, 8, .1, 13, tile, decor);
mesh('box', -12, -.02, 10, 8, .1, 13, material('#53525a', .85), decor);
mesh('box', 0, .015, 15.6, 5.3, .045, 3.3, material('#c09c62', .4, .35), decor);
// Back/perimeter walls stay below the camera line so the venue remains readable.
for (const c of COLLIDERS.slice(0, 9)) {
  const perimeter = Math.abs(c.x) >= 17 || c.z <= -15;
  mesh('box', c.x, perimeter ? 1.75 : .5, c.z, c.w, perimeter ? 3.5 : 1, c.d, material(perimeter ? '#3a3446' : '#47404d', .8), decor);
  mesh('box', c.x, perimeter ? 3.52 : 1.02, c.z, c.w + .015, .035, c.d + .015, c.x < 0 ? pink : cyan, decor);
}
for (let i = 0; i < 14; i++) { mesh('box', -16.71, 1.8, -13 + i * 2.2, .06, 3, .09, brass, decor); mesh('box', 16.71, 1.8, -13 + i * 2.2, .06, 3, .09, brass, decor); }
const floorTiles = [];
for (let x = -5; x <= 5; x += 2) for (let z = -9; z <= 1; z += 2) {
  const mat = new THREE.MeshStandardMaterial({ color: '#303b45', roughness: .22, metalness: .4, emissive: (x + z) % 4 === 0 ? '#943a7c' : '#306b71', emissiveIntensity: .7 });
  const m = mesh('box', x, .065, z, 1.78, .04, 1.78, mat, decor); m.castShadow = false; floorTiles.push(m);
}
// DJ booth: turntables, mixer, crates, grille speakers and overhead rig.
mesh('box', -2.7, .65, -12.5, 5, 1.3, 2, wood, decor); mesh('box', -2.7, 1.33, -12.5, 5.2, .1, 2.2, darkMetal, decor);
for (const x of [-4.1, -1.3]) { mesh('cylinder', x, 1.42, -12.55, .5, .09, .5, black, decor); mesh('cylinder', x, 1.48, -12.55, .18, .025, .18, brass, decor); }
mesh('box', -2.7, 1.43, -12.5, .68, .09, .95, black, decor);
for (let i = 0; i < 6; i++) { mesh('box', -2.92 + i * .085, 1.485, -12.5, .025, .05, .5, cyan, decor); }
for (const x of [-6.3, 5.7]) {
  mesh('box', x, 1.25, -12.2, 1.4, 2.5, 1.1, black, decor);
  for (const y of [.65, 1.7]) { const s = mesh('cylinder', x, y, -11.61, .43, .06, .43, darkMetal, decor); s.rotation.x = Math.PI / 2; const rim = new THREE.Mesh(new THREE.TorusGeometry(.44, .027, 7, 18), brass); rim.position.set(x, y, -11.56); decor.add(rim); }
}
textPanel('THE FLAMINGO', .1, 3.15, -14.67, 11, '#ff7ba8', 122, decor);
mesh('box', 0, 4.6, -11.8, 15, .16, .16, darkMetal, decor);
const beams = [];
for (let i = 0; i < 4; i++) {
  const x = -5 + i * 3.4; mesh('cylinder', x, 4.25, -11.8, .2, .6, .2, darkMetal, decor);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 8, 20, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? '#81cbd5' : '#d769a2', transparent: true, opacity: .037, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(x, .3, -7); beam.rotation.x = -.4; decor.add(beam); beams.push(beam);
}
// A copper-topped bar with shelves, individual bottles, glassware and stools.
mesh('box', -13.4, .65, -4, 2.4, 1.3, 12, wood, decor); mesh('box', -13.4, 1.34, -4, 2.8, .13, 12.4, brass, decor);
for (let i = 0; i < 7; i++) { mesh('box', -12.16, .65, -9.3 + i * 1.75, .025, 1, 1.6, material('#4f3845', .45), decor); }
for (let i = 0; i < 3; i++) { mesh('box', -16.25, 1 + i * .68, -4, .7, .08, 11, wood, decor); }
const artRand = rng(17139);
for (let i = 0; i < 33; i++) {
  const z = -9.1 + (i % 11), y = 1.28 + Math.floor(i / 11) * .68;
  const bottleMat = material(['#376b5c', '#674572', '#9b7544'][i % 3], .2, .05);
  mesh('cylinder', -16.24, y, z, .10, .33 + artRand() * .1, .1, bottleMat, decor); mesh('cylinder', -16.24, y + .22, z, .045, .14, .045, bottleMat, decor); mesh('box', -16.09, y, z, .025, .12, .16, white, decor);
}
for (let i = 0; i < 7; i++) {
  const z = -9 + i * 1.65; mesh('cylinder', -10.5, .68, z, .08, 1.25, .08, brass, decor); mesh('cylinder', -10.5, .07, z, .34, .12, .34, darkMetal, decor); mesh('cylinder', -10.5, 1.28, z, .37, .18, .37, velvet, decor);
  const glass = mesh('cylinder', -12.5, 1.49, z + .5, .1, .22, .1, white, decor); glass.material = material('#c0b6a5', .16, .2);
}
textPanel('BAD IDEAS · GOOD ICE', -16.65, 3.1, -4, 6.5, '#ecc38d', 100, decor).rotation.y = Math.PI / 2;
// Sofas and brass lamps in VIP, with a curving original flamingo statue.
for (const [x, z, w, d] of [[12.9, -10, 5.5, 1.7], [13.6, -3, 3.8, 1.2]]) {
  mesh('box', x, .35, z, w, .6, d, velvet, decor); mesh('box', x, .95, z - d / 2 + .18, w, 1.2, .35, velvet, decor);
  for (const end of [-1, 1]) { mesh('box', x + end * (w / 2 - .22), .67, z, .38, 1.1, d, velvet, decor); mesh('cylinder', x + end * (w / 2 - .35), .09, z - .35, .06, .18, .06, brass, decor); }
  for (let i = 0; i < 3; i++) { mesh('box', x - w / 3 + i * w / 3, .67, z, w / 3 - .08, .12, d - .4, material('#b45476', .94), decor); }
}
mesh('cylinder', 11.9, .56, -6.5, .82, 1.1, .82, darkMetal, decor); mesh('cylinder', 11.9, 1.14, -6.5, 1.15, .09, 1.15, brass, decor);
for (const x of [9.6, 15.7]) { mesh('cylinder', x, 1.15, -11.8, .05, 2.3, .05, brass, decor); mesh('cone', x, 2.4, -11.8, .6, .7, .6, material('#e7d6bd', .78), decor); }
const flamingo = new THREE.Group(); flamingo.position.set(15, 0, -5.8); decor.add(flamingo);
mesh('cylinder', 0, .18, 0, .68, .36, .68, darkMetal, flamingo); mesh('cylinder', -.17, 1.1, 0, .045, 1.8, .045, brass, flamingo); mesh('cylinder', .12, 1.1, 0, .045, 1.8, .045, brass, flamingo);
mesh('sphere', 0, 2.05, 0, .66, .47, .42, pink, flamingo); tube([[.2, 2.1, 0], [.58, 2.7, 0], [.33, 3.05, 0], [-.12, 2.95, 0]], .115, pink, flamingo);
mesh('sphere', -.16, 2.95, 0, .19, .2, .19, pink, flamingo); const beak = mesh('cone', -.47, 2.9, 0, .105, .36, .1, black, flamingo); beak.rotation.z = Math.PI / 2; mesh('sphere', -.17, 3.0, .178, .032, .032, .02, black, flamingo);
textPanel('VIP · ACT NORMAL', 12, 2.15, -.78, 6.8, '#debaee', 102, decor);
// Bathrooms: tiled wall trim, partitions, ceramic bowls and sinks.
for (let x = 9; x <= 16; x++) for (let z = 2; z <= 14; z++) { mesh('box', x, .055, z, .94, .018, .94, (x + z) % 2 ? tile : material('#9badae', .45), decor).castShadow = false; }
for (let i = 0; i < 3; i++) {
  const z = 7.8 + i * 2.1; mesh('box', 14.2, .78, z, 3, 1.5, .12, material('#638185', .7), decor);
  mesh('box', 15.5, .95, z + .6, .35, .75, .75, white, decor); mesh('sphere', 15, .52, z + .65, .48, .44, .58, white, decor); mesh('cylinder', 15, .72, z + .65, .32, .09, .32, material('#5c6c73', .4), decor);
}
mesh('box', 11, .7, 6.8, 1.7, 1.4, 1.5, white, decor); mesh('cylinder', 11, 1.42, 6.8, .52, .06, .52, tile, decor); mesh('box', 10.4, 1.7, 6.8, .1, .5, .1, brass, decor);
textPanel('RESTROOMS', 12, 2.1, 1.5, 6, '#c8e8df', 120, decor);
// Alley: rain, utility lighting, stacked crates, bin and a ramshackle smoking table.
for (let i = 0; i < 3; i++) mesh('box', -15.5 + (i % 2) * 1.3, .55 + Math.floor(i / 2), 13, 1.12, 1.1, 1.12, material('#705548', .88), decor);
mesh('cylinder', -15.6, .75, 7, .65, 1.5, .65, material('#454955', .48), decor); mesh('cylinder', -15.6, 1.53, 7, .7, .08, .7, darkMetal, decor);
mesh('cylinder', -12.3, .57, 12.5, .07, 1.14, .07, darkMetal, decor); mesh('cylinder', -12.3, 1.16, 12.5, .77, .06, .77, wood, decor);
textPanel('NO IDEAS BEYOND THIS POINT', -16.7, 2.8, 10.1, 6, '#b4c9dc', 98, decor).rotation.y = Math.PI / 2;
// Exit is a physical place with an illuminated runner, not a remove-customer button.
for (const x of [-3, 3]) { mesh('box', x, 1.55, 16.6, .22, 3.1, .22, brass, decor); mesh('box', x, 1.55, 16.67, .025, 2.8, .025, yellow, decor); }
mesh('box', 0, 3.1, 16.6, 6.2, .18, .22, brass, decor); textPanel('EXIT · REALITY OUTSIDE', 0, 3.46, 16.5, 5.5, '#f8df9c', 106, decor);
for (let i = 0; i < 6; i++) mesh('box', 0, .06, 12.7 + i * .65, 1.1, .025, .13, yellow, decor);
for (const x of [-5.2, 5.2]) { mesh('cylinder', x, 1, 13.8, .055, 2, .055, brass, decor); mesh('sphere', x, 2, 13.8, .13, .13, .13, brass, decor); mesh('cylinder', x, .08, 13.8, .35, .16, .35, darkMetal, decor); }
function plant(x, z, parent = decor, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); parent.add(g);
  mesh('cylinder', 0, .35, 0, .3, .7, .3, material('#9b7963', .9), g); mesh('cylinder', 0, 1, 0, .05, 1.5, .05, material('#59644a', .9), g);
  for (let i = 0; i < 8; i++) { const a = i * 2.4, y = .75 + i * .16; const leaf = mesh('sphere', Math.sin(a) * .3, y, Math.cos(a) * .3, .36, .09, .16, material('#527653', .85), g); leaf.rotation.set(.2, -a, Math.sin(a) * .6); } return g;
}
plant(9.3, -7.6); plant(-6.8, 9.6); plant(6.8, 9.6);
// A modest surrounding street gives depth without pretending this is an infinite city.
for (let i = 0; i < 12; i++) { const x = -35 + i * 6.5, height = 8 + artRand() * 14; mesh('box', x, height / 2, -29 - artRand() * 5, 4.5, height, 5, material('#272b3c', .9), decor); for (let y = 3; y < height; y += 3) for (const dx of [-1, 1]) mesh('box', x + dx, y, -26.1, .58, .86, .03, material('#7d7782', .5, 0, artRand() > .5 ? '#96775e' : '#526f89'), decor); }
const rainPos = new Float32Array(450 * 3); for (let i = 0; i < 450; i++) { rainPos[i * 3] = -16.5 + artRand() * 8; rainPos[i * 3 + 1] = artRand() * 8; rainPos[i * 3 + 2] = 3 + artRand() * 14; }
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3)); const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: '#a9ccda', size: .035, transparent: true, opacity: .45 })); scene.add(rain);
batchMeshes(decor, true, new Set(floorTiles));

const people = new Map(), messVisual = new Map(), barrierVisual = new Map();
function person(g, player = false) {
  const group = new THREE.Group(); group.userData.personId = g.id; scene.add(group);
  const skin = material(g.special === 'alien' ? '#94b797' : ['#cca184', '#b78168', '#986a50', '#d8b59b'][g.id % 4], .8);
  const clothing = material(player || g.special === 'security' ? '#303541' : g.color, .87), pants = material(player ? '#24252f' : g.id % 2 ? '#3b3442' : '#343947', .92);
  const torso = new THREE.Group(); torso.position.y = .94; group.add(torso);
  mesh('sphere', 0, .32, 0, .29, .43, .18, clothing, torso); mesh('sphere', 0, -.05, 0, .26, .2, .17, pants, torso);
  mesh('box', 0, .23, .163, .027, .51, .014, player ? brass : material('#b7a0a2', .7), torso);
  mesh('sphere', 0, .7, 0, .09, .12, .09, skin, torso);
  const head = new THREE.Group(); head.position.set(0, .94, 0); torso.add(head);
  mesh('sphere', 0, 0, 0, g.special === 'alien' ? .3 : .235, g.special === 'alien' ? .34 : .275, .215, skin, head);
  const hair = material(g.hair || '#211b20', .98); if (g.special !== 'alien') { const cap = mesh('sphere', 0, .13, -.038, .244, .19, .214, hair, head); cap.rotation.x = -.22; if (g.id % 3 === 0) mesh('sphere', -.18, -.08, -.09, .09, .29, .14, hair, head); }
  mesh('sphere', 0, -.005, .22, .045, .056, .065, skin, head);
  for (const x of [-.095, .095]) { mesh('sphere', x, .045, .193, g.special === 'alien' ? .065 : .036, g.special === 'alien' ? .09 : .018, .023, black, head); const brow = mesh('box', x, .107, .20, .075, .012, .017, hair, head); brow.rotation.z = x < 0 ? .07 : -.07; }
  mesh('box', 0, -.108, .19, .085, .012, .024, material('#704b4e', .85), head);
  for (const x of [-.237, .237]) mesh('sphere', x, 0, 0, .036, .063, .043, skin, head);
  const arms = [], legs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * .31, .51, 0); torso.add(arm);
    mesh('sphere', 0, -.2, 0, .092, .26, .092, clothing, arm); const elbow = new THREE.Group(); elbow.position.y = -.4; arm.add(elbow); mesh('sphere', 0, -.16, 0, .075, .22, .075, clothing, elbow); mesh('sphere', 0, -.36, 0, .075, .08, .062, skin, elbow); arms.push(arm);
    const leg = new THREE.Group(); leg.position.set(side * .13, .79, 0); group.add(leg); mesh('sphere', 0, -.18, 0, .11, .28, .11, pants, leg); mesh('sphere', 0, -.47, .03, .095, .28, .095, pants, leg); mesh('sphere', 0, -.73, .085, .12, .085, .21, material('#202127', .42), leg); legs.push(leg);
  }
  let held = null;
  if (g.kind === 'plant') { held = plant(.37, -.1, group, .42); held.position.y = .9; held.visible = false; }
  if (g.kind === 'stool') { held = new THREE.Group(); held.position.set(.47, 1, .2); group.add(held); mesh('cylinder', 0, .3, 0, .31, .13, .31, velvet, held); for (const x of [-.16, .16]) for (const z of [-.16, .16]) mesh('box', x, -.05, z, .04, .6, .04, brass, held); held.visible = false; }
  if (g.special === 'clown') { mesh('sphere', 0, -.005, .26, .08, .08, .08, pink, head); for (const x of [-.23, .23]) mesh('sphere', x, .08, 0, .16, .19, .16, material('#e46d43', .8), head); mesh('sphere', 0, -.37, .2, .16, .09, .03, pink, torso); }
  if (player || g.special === 'security') { mesh('box', .14, .45, .18, .1, .12, .035, yellow, torso); mesh('box', -.15, .44, .17, .08, .13, .04, black, torso); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(player ? .48 : .44, player ? .53 : .48, 30), new THREE.MeshBasicMaterial({ color: player ? '#f4d593' : '#e9c16a', transparent: true, opacity: player ? .85 : .0, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .065; group.add(ring);
  batchMeshes(head); legs.forEach(l => batchMeshes(l));
  return { group, torso, head, arms, legs, held, ring, lastX: g.x, lastZ: g.z, speed: 0 };
}
const playerView = person({ id: 0, name: 'You', kind: 'security', color: '#31323d', hair: '#302720' }, true);
const tether = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1, 8), new THREE.MeshBasicMaterial({ color: '#e8bc79' })); tether.visible = false; scene.add(tether);
let lastDamage = 0, lastMessages = -1, lastTarget = '';
function syncPeople(dt, time) {
  const live = new Set();
  for (const g of club.guests) {
    live.add(g.id); if (!people.has(g.id)) people.set(g.id, person(g)); const v = people.get(g.id);
    v.group.visible = g.state !== 'gone'; if (!v.group.visible) continue;
    v.speed = Math.hypot(g.x - v.lastX, g.z - v.lastZ) / Math.max(dt, .001); v.lastX = g.x; v.lastZ = g.z;
    v.group.position.set(g.x, 0, g.z); v.group.rotation.y = g.yaw;
    const walking = v.speed > .13; const stride = walking ? Math.sin(time * (g.state === 'escort' ? 9 : 5) + g.id) * .34 : g.room === 'dance' && !club.closing ? Math.sin(time * 3.3 + g.id) * .09 : 0;
    v.legs[0].rotation.x = stride; v.legs[1].rotation.x = -stride; v.arms[0].rotation.x = -stride * .7; v.arms[1].rotation.x = stride * .7;
    v.torso.rotation.z = g.stumble > 0 ? Math.sin(time * 8) * .24 : g.state === 'trouble' && g.kind === 'argument' ? Math.sin(time * 4) * .06 : Math.sin(time * 1.4 + g.id) * .018;
    v.torso.position.y = .94 + (walking ? Math.abs(Math.sin(time * 7 + g.id)) * .026 : 0);
    v.head.rotation.y = Math.sin(time * .6 + g.id) * .14;
    if (g.incident && g.kind === 'bar') { v.group.position.y = .8; v.arms[0].rotation.z = -.85; v.arms[1].rotation.z = .85; }
    else if (g.incident && g.kind === 'dj') { v.arms[0].rotation.x = -1.5; v.arms[1].rotation.x = -.9; }
    else if (g.incident && g.kind === 'argument') { v.arms[0].rotation.x = -.8; v.arms[1].rotation.x = Math.sin(time * 4 + g.id) * .4 - .7; }
    else { v.arms[0].rotation.z = -.08; v.arms[1].rotation.z = .08; }
    if (g.kind === 'sleep' && g.incident) { v.torso.rotation.x = .65; v.head.rotation.x = .2; v.group.position.y = -.22; } else { v.torso.rotation.x = 0; v.head.rotation.x = 0; }
    if (v.held) { v.held.visible = !!g.incident; if (g.incident) { v.arms[1].rotation.x = -1.05; v.arms[0].rotation.x = -.7; } }
    v.ring.material.opacity = g.state === 'escort' ? .8 : 0;
  }
  for (const [id, v] of people) if (!live.has(id)) { scene.remove(v.group); people.delete(id); }
  const p = club.player; playerView.group.position.set(p.x, 0, p.z); playerView.group.rotation.y = p.yaw;
  const speed = Math.hypot(p.x - playerView.lastX, p.z - playerView.lastZ) / Math.max(dt, .001); playerView.lastX = p.x; playerView.lastZ = p.z;
  const stride = speed > .15 ? Math.sin(time * (keys.has('Shift') ? 12 : 8)) * .43 : 0;
  playerView.legs[0].rotation.x = stride; playerView.legs[1].rotation.x = -stride; playerView.arms[0].rotation.x = -stride * .65; playerView.arms[1].rotation.x = club.escortId !== null ? -.6 : stride * .65;
  playerView.torso.position.y = .94 + Math.abs(stride) * .045;
  if (club.escortId !== null) { const g = club.guests.find(g => g.id === club.escortId); if (g) { const a = new THREE.Vector3(p.x, 1.2, p.z), b = new THREE.Vector3(g.x, 1.18, g.z), delta = b.clone().sub(a); tether.position.copy(a.add(b).multiplyScalar(.5)); tether.scale.set(1, delta.length(), 1); tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()); tether.visible = true; } } else tether.visible = false;
}
function syncMess() {
  for (const m of club.messes) {
    if (!messVisual.has(m.id)) {
      const g = new THREE.Group(); g.position.set(m.x, .085, m.z); scene.add(g);
      if (m.type === 'spill') { const puddle = mesh('sphere', 0, -.015, 0, .65, .013, .48, material('#835c88', .14, .42), g); puddle.castShadow = false; mesh('cylinder', .35, .05, .22, .065, .1, .065, white, g).rotation.x = 1.4; }
      else for (let i = 0; i < 7; i++) { const shard = mesh('cone', Math.sin(i * 2.4) * .5, .03, Math.cos(i * 2.4) * .5, .055, .09, .16, material('#a4b3c1', .18, .4), g); shard.rotation.set(.9, i, .6); }
      const sign = new THREE.Group(); sign.position.set(.7, 0, .2); sign.visible = false; g.add(sign); const placard = mesh('box', 0, .38, 0, .45, .74, .035, yellow, sign); placard.rotation.x = -.18; const back = mesh('box', 0, .38, .15, .45, .74, .035, yellow, sign); back.rotation.x = .18; textPanel('!', 0, .4, -.08, .3, '#171521', 170, sign).rotation.y = Math.PI;
      messVisual.set(m.id, { group: g, sign });
    }
    const v = messVisual.get(m.id); v.group.visible = !m.cleaned; v.sign.visible = m.protected;
  }
  const ids = new Set(club.messes.map(m => m.id)); for (const [id, v] of messVisual) if (!ids.has(id)) { scene.remove(v.group); messVisual.delete(id); }
  const active = new Set(club.barriers); for (const b of club.barriers) if (!barrierVisual.has(b)) {
    const g = new THREE.Group(); g.position.set(b.x, 0, b.z); scene.add(g);
    for (const x of [-1.1, 1.1]) { mesh('cylinder', x, .48, 0, .04, .96, .04, brass, g); mesh('cylinder', x, .055, 0, .22, .11, .22, darkMetal, g); }
    tube([[-1.1, .9, 0], [0, .57, 0], [1.1, .9, 0]], .036, velvet, g); barrierVisual.set(b, g);
  }
  for (const [b, g] of barrierVisual) if (!active.has(b)) { scene.remove(g); barrierVisual.delete(b); }
}
function roomAt(p) { return ROOMS.find(r => Math.abs(p.x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2) || ROOMS[0]; }
function renderHUD() {
  $('function').textContent = `${club.functionality()}%`; $('stamina').value = club.player.stamina; $('will').value = club.player.will;
  $('shift').textContent = `SHIFT ${String(club.shift).padStart(2, '0')}`; const minutes = Math.floor(21 * 60 + club.time / SHIFT_SECONDS * 7 * 60); $('clock').textContent = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const room = roomAt(club.player); $('room').textContent = room.name;
  const message = club.messages.at(-1); if (message && (message.at + message.text) !== lastMessages) { $('radio-text').textContent = message.text.replace(/^Radio: /, ''); lastMessages = message.at + message.text; }
  const g = club.nearestGuest(), m = club.nearestMess(); let label = '', name = '', action = '';
  if (tool === 'mop' || tool === 'broom' || tool === 'sign') { if (m) { name = m.type === 'spill' ? 'Floor hazard' : 'Broken glass'; label = m.protected ? 'Already marked. Still somebody’s problem.' : m.type === 'spill' ? 'Somebody has become a puddle investor.' : 'That is not a decorative sparkle.'; action = tool === 'sign' ? 'Place sign' : tool === 'mop' ? 'Mop spill' : 'Sweep glass'; } }
  else if (tool === 'rope') { name = 'Rope barrier'; label = 'Keep wandering guests away for 35 seconds.'; action = 'Place barrier'; }
  else if (g) { name = g.name + (g.regular ? ' · regular' : ''); label = g.incident?.title || 'Currently passing for a normal adult.'; action = tool === 'hand' ? 'Talk' : tool === 'water' ? 'Give water' : tool === 'breath' ? 'Check balance' : tool === 'aid' ? 'Help guest' : 'Restrain'; }
  const targetKey = `${name}|${label}|${action}|${!!g?.incident}`;
  if (targetKey !== lastTarget) { $('target').hidden = !running || !name; $('target-name').textContent = name; $('target-desc').textContent = label; $('interact-label').textContent = action; $('warning').hidden = !g?.incident || tool !== 'hand'; $('escort').hidden = !g?.incident || ['mop', 'broom', 'sign', 'rope'].includes(tool); lastTarget = targetKey; }
  $('escort-hint').hidden = club.escortId === null; $('escort').lastChild.textContent = club.escortId !== null ? 'Release' : 'Escort';
  if (club.stats.damage > lastDamage) { lastDamage = club.stats.damage; audio.crash(); }
  if (club.done && !reported) showReport();
  audio.tick(club.time, room.id);
}
function use() { if (!running || paused) return; club.useTool(tool); audio.act(); renderHUD(); }
function start() { running = true; paused = false; document.body.classList.add('clocked-in'); $('arrival').hidden = true; $('club').focus(); lastTarget = ''; renderHUD(); }
function setPaused(value) { paused = value; keys.clear(); touchKeys.clear(); if (paused) { if (!$('help-dialog').open) $('help-dialog').showModal(); } else { $('help-dialog').close(); $('club').focus(); } }
function nextShift(restart = false) {
  memory = club.memory; const number = restart ? club.shift : club.shift + 1; club = new Club(73191, number, memory); reported = false; lastTarget = ''; lastMessages = -1; lastDamage = 0; patrolPath = [];
  $('report').close(); $('help-dialog').close(); $('target').hidden = true; start();
}
function showReport() {
  reported = true; running = false; const report = club.report(); $('report-shift').textContent = report.shift; $('grade').textContent = report.grade; $('report-summary').textContent = report.summary;
  const fields = [['settled', 'Situations settled'], ['ejected', 'People escorted'], ['cleaned', 'Messes cleaned'], ['helped', 'People helped'], ['damage', 'Damage incidents'], ['complaints', 'Complaints']]; $('report-stats').replaceChildren();
  for (const [id, label] of fields) { const item = document.createElement('span'); const number = document.createElement('b'); number.textContent = report.stats[id]; item.append(number, document.createTextNode(label)); $('report-stats').append(item); }
  try { localStorage.setItem('flamingo-3d-v1', JSON.stringify({ shift: club.shift + 1, memory: club.memory })); } catch {}
  $('report').showModal();
}
$('start').addEventListener('click', start); $('sound').addEventListener('click', () => audio.toggle()); $('view').addEventListener('click', cycleView); $('view-help').addEventListener('click', cycleView); $('help').addEventListener('click', () => setPaused(true)); $('resume').addEventListener('click', () => setPaused(false)); $('restart').addEventListener('click', () => nextShift(true)); $('next').addEventListener('click', () => nextShift(false)); $('interact').addEventListener('click', use); $('warning').addEventListener('click', () => { if (running && !paused) { club.warn(club.nearestGuest()); audio.act(); renderHUD(); } }); $('escort').addEventListener('click', () => { if (running && !paused) { club.grab(); audio.act(); renderHUD(); } }); $('backup').addEventListener('click', () => { if (running && !paused) { club.backup(); audio.act(); renderHUD(); } });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => setPaused(false)));
$('help-dialog').addEventListener('cancel', () => { paused = false; keys.clear(); });
$('report').addEventListener('cancel', e => e.preventDefault());
function cycleView() { cameraView = (cameraView + 1) % 3; const name = ['Overhead', 'Shoulder', 'First person'][cameraView]; $('view').textContent = name; $('view-help').textContent = `Camera: ${name}`; }
addEventListener('keydown', event => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
  const k = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (k === 'Escape') { event.preventDefault(); if (!reported && running) setPaused(!paused); return; }
  if (event.repeat || paused || reported) { if (!paused && !reported) keys.add(k); return; }
  keys.add(k); if (k >= '1' && k <= '9') selectTool(toolDefs[Number(k) - 1].id);
  if (k === 'e') use(); if (k === 'r' && running) club.warn(club.nearestGuest()); if (k === 'f' && running) club.grab(); if (k === 'q' && running) club.backup(); if (k === 'v') cycleView(); renderHUD();
});
addEventListener('keyup', event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key)); addEventListener('blur', () => { keys.clear(); touchKeys.clear(); });
document.addEventListener('visibilitychange', () => { keys.clear(); touchKeys.clear(); if (document.hidden && running && !reported) setPaused(true); });
$('club').addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; pointerMoved = false; $('club').setPointerCapture(e.pointerId); });
$('club').addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 2) pointerMoved = true; yaw -= dx * .005; tilt = THREE.MathUtils.clamp(tilt + dy * .006, .65, 1.65); drag.x = e.clientX; drag.y = e.clientY; });
$('club').addEventListener('pointerup', e => {
  if (running && !paused && drag && !pointerMoved && cameraView !== 2) {
    const rect = $('club').getBoundingClientRect(); floorRay.setFromCamera(new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1), camera);
    if (floorRay.ray.intersectPlane(floorPlane, floorPoint) && Math.abs(floorPoint.x) < 16.4 && floorPoint.z > -14.4 && floorPoint.z < 17.4) patrolPath = walkRoute(club.player, { x: floorPoint.x, z: floorPoint.z });
  }
  drag = null;
}); $('club').addEventListener('contextmenu', e => e.preventDefault());
$('club').addEventListener('wheel', e => { e.preventDefault(); tilt = THREE.MathUtils.clamp(tilt + e.deltaY * .0008, .65, 1.65); }, { passive: false });
document.querySelectorAll('[data-move]').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); touchKeys.add(b.dataset.move); }); for (const event of ['pointerup', 'pointercancel']) b.addEventListener(event, () => touchKeys.delete(b.dataset.move)); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
let previous = performance.now(), visualTime = 0, frameMs = 16.7; const camTarget = new THREE.Vector3(), desired = new THREE.Vector3();
function animate(now) {
  requestAnimationFrame(animate); const elapsed = now - previous; const dt = Math.min(.05, elapsed / 1000); previous = now; if (!document.hidden) { visualTime += dt; frameMs = frameMs * .95 + elapsed * .05; }
  if (running && !paused && !document.hidden) {
    let x = (keys.has('d') || keys.has('ArrowRight') || touchKeys.has('right') ? 1 : 0) - (keys.has('a') || keys.has('ArrowLeft') || touchKeys.has('left') ? 1 : 0);
    let z = (keys.has('s') || keys.has('ArrowDown') || touchKeys.has('back') ? 1 : 0) - (keys.has('w') || keys.has('ArrowUp') || touchKeys.has('forward') ? 1 : 0);
    // Camera-relative movement is consistent in every view and rotates with a drag.
    let worldX = x * Math.cos(yaw) + z * Math.sin(yaw), worldZ = -x * Math.sin(yaw) + z * Math.cos(yaw);
    if (x || z) patrolPath = [];
    else if (patrolPath.length) { while (patrolPath.length && distance(club.player, patrolPath[0]) < .22) patrolPath.shift(); if (patrolPath.length) { worldX = patrolPath[0].x - club.player.x; worldZ = patrolPath[0].z - club.player.z; } }
    club.tick(dt, { x: worldX, z: worldZ, run: keys.has('Shift') });
  }
  const p = club.player;
  if (!running && !reported) { camTarget.set(0, 0, 0); desired.set(26, 31, 32); }
  else if (cameraView === 0) { camTarget.set(p.x, .5, p.z - 1.7); const zoom = innerWidth < 700 ? 19 : 23; desired.set(p.x + Math.sin(yaw) * zoom, 17 * tilt, p.z + Math.cos(yaw) * zoom); }
  else if (cameraView === 1) { camTarget.set(p.x - Math.sin(yaw) * 2.7, 1.25, p.z - Math.cos(yaw) * 2.7); desired.set(p.x + Math.sin(yaw) * 5.5 + Math.cos(yaw) * .7, 3.2 * tilt, p.z + Math.cos(yaw) * 5.5 - Math.sin(yaw) * .7); }
  else { desired.set(p.x, 1.8, p.z); camTarget.set(p.x - Math.sin(yaw) * 5, 1.8 + (1 - tilt) * 3, p.z - Math.cos(yaw) * 5); }
  camera.position.lerp(desired, reduced ? 1 : 1 - Math.exp(-dt * 8)); camera.lookAt(camTarget); playerView.group.visible = cameraView !== 2;
  syncPeople(dt, visualTime); syncMess(); renderHUD();
  for (let i = 0; i < floorTiles.length; i++) floorTiles[i].material.emissiveIntensity = club.closing ? .1 : reduced ? .6 : .45 + Math.sin(visualTime * 2.8 + i * .3) * .22;
  const powerCut = club.lastEvent?.id === 'power' && club.time < club.lastEvent.until;
  danceLight.intensity = club.closing ? 2 : powerCut ? 1.2 : 12; blueLight.intensity = club.closing ? 3 : powerCut ? 1 : 12; barLight.intensity = club.closing ? 5 : 11; vipLight.intensity = club.closing ? 3 : powerCut ? 1 : 10; hemi.intensity = club.closing ? 2.8 : powerCut ? 1 : 1.7;
  if (!reduced) { for (let i = 0; i < beams.length; i++) { beams[i].rotation.z = Math.sin(visualTime * .18 + i * 2) * .24; beams[i].visible = !powerCut && !club.closing; } for (let i = 0; i < 450; i++) { rainPos[i * 3 + 1] -= dt * 5; if (rainPos[i * 3 + 1] < 0) rainPos[i * 3 + 1] = 8; } rainGeo.attributes.position.needsUpdate = true; }
  renderer.render(scene, camera);
}
camera.position.set(26, 31, 32); camera.lookAt(0, 0, 0); requestAnimationFrame(animate);
// Read-only snapshot for local proof; does not expose player identifiers or send data.
window.lastCallSnapshot = () => ({ version: '3d-preview-1', running, paused, shift: club.shift, time: club.time, functioning: club.functionality(), guests: club.guests.filter(g => g.state !== 'gone').length, incidents: club.activeIncidents(), tool, escort: club.escortId !== null, position: { x: club.player.x, z: club.player.z }, stats: { ...club.stats }, camera: ['overhead', 'shoulder', 'first-person'][cameraView], render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, observedFrameMs: Number(frameMs.toFixed(1)) }, storage: 'Only regular-guest memory and shift number on this device' });
