// MINI RENDER — one small offscreen renderer for UI imagery (part-card thumbnails). Its own context, sRGB output
// and ACES tone mapping with a soft studio environment, so cards look like the hangar without the post chain.
import * as THREE from '../vendor/three.module.js';

let R = null, scene = null, cam = null;
function init() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.setPixelRatio(1);
  scene = new THREE.Scene();
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(40, 20, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.04, 0.042, 0.048), side: THREE.BackSide })));
  const panel = (w, h, x, y, z, ry, rx, i, c = [1, 1, 1]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  panel(14, 5, 0, 9.5, 0, 0, Math.PI / 2, 2.4); panel(6, 9, 15, 4, -6, -Math.PI / 2, 0, 3.2, [1, 0.96, 0.9]); panel(5, 7, -15, 3, 4, Math.PI / 2, 0, 1.2, [0.85, 0.92, 1]); panel(10, 2.2, 0, 2, 19, Math.PI, 0, 2.4, [0.9, 0.95, 1]);
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(s, 0.04).texture; pm.dispose();
  scene.add(new THREE.HemisphereLight(0xc8d4e6, 0x1a1410, 0.55));
  const key = new THREE.DirectionalLight(0xfff0e0, 2.3); key.position.set(7, 10, -6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd6ff, 1.3); rim.position.set(-6, 4, 9); scene.add(rim);
  cam = new THREE.PerspectiveCamera(30, 1, 0.05, 300);
}
// Render obj (temporarily parented here) from an orbit around target; returns a PNG data URL.
export function snapshot(obj, { w = 240, h = 150, target = [0, 0, 0], dist = 6, yaw = 0.7, pitch = 0.3, fov = 30 } = {}) {
  if (!R) init();
  R.setSize(w, h, false); cam.aspect = w / h; cam.fov = fov; cam.updateProjectionMatrix();
  const t = new THREE.Vector3(...target), cp = Math.cos(pitch);
  cam.position.set(t.x + Math.sin(yaw) * cp * dist, t.y + Math.sin(pitch) * dist, t.z + Math.cos(yaw) * cp * dist); cam.lookAt(t);
  const parent = obj.parent; scene.add(obj); obj.updateMatrixWorld(true);
  R.render(scene, cam);
  scene.remove(obj); if (parent) parent.add(obj);
  return R.domElement.toDataURL('image/png');
}
