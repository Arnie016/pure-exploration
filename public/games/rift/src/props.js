// Set dressing + obstacles: giant lumen trees, undergrowth, rocks, ruins & start gantry,
// starship ribcage wreck, crystal cave, pylons, floating isles, waterfalls, mist, light shafts.
import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, smoothstep, rng, noise3, noise2, fbm2 } from './util.js';
import { STEP, ZONE, newFrame } from './track.js';
import { G, std, patch, TEX, hullTexture, addBlend } from './materials.js';
import { NOISE, FOG_FN } from './shaders.js';

const F = newFrame();
const V = () => new THREE.Vector3(), V3p = (x, y, z) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

// ---- geometry helpers ----
function merge(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colA = new Float32Array(n * 3), glow = new Float32Array(n), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) colA.set(g.attributes.color.array, o * 3); else colA.fill(1, o * 3, (o + c) * 3);
    if (g.attributes.glow) glow.set(g.attributes.glow.array, o);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colA, 3)); out.setAttribute('glow', new THREE.BufferAttribute(glow, 1)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}
function paint(g, fn) { // fn(x,y,z,nx,ny,nz) -> [r,g,b,glow]
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), gl = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const r = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); c[i * 3] = r[0]; c[i * 3 + 1] = r[1]; c[i * 3 + 2] = r[2]; gl[i] = r[3] || 0; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  return g;
}
function weld(g) {
  if (g.index) return g;
  const p = g.attributes.position, uvA = g.attributes.uv, map = new Map(), pos = [], uv = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    let j = map.get(key);
    if (j === undefined) { j = pos.length / 3; map.set(key, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(uvA ? uvA.getX(i) : 0, uvA ? uvA.getY(i) : 0); }
    idx.push(j);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx);
  return o;
}
function displace(g, fn) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); } g.computeVertexNormals(); return g; }

function trunkGeo(seed, H = 70, radial = 14, rings = 18) {
  const g = new THREE.CylinderGeometry(1, 1, 1, radial, rings, true);
  displace(g, (x, y, z) => {
    const yy = (y + 0.5) * H, th = Math.atan2(z, x);
    let r = 1.6 + 5.2 * Math.exp(-yy / 5) + 0.6 * (1 - yy / H);
    r *= 1 + 0.9 * Math.exp(-yy / 6) * Math.pow(Math.abs(Math.sin(th * 2.5 + seed)), 4);
    r += noise3(Math.cos(th) * 1.5 + seed, yy * 0.06, Math.sin(th) * 1.5) * 0.5;
    const tw = th + yy * 0.012;
    return [Math.cos(tw) * r, yy - 1.5, Math.sin(tw) * r];
  });
  return paint(g, (x, y, z) => {
    const n = noise3(x * 0.4, y * 0.08, z * 0.4), th = Math.atan2(z, x);
    const moss = smoothstep(0.1, 0.5, noise3(x * 0.2, y * 0.05 + 3, z * 0.2)) * (y < 25 ? 1 : 0.4);
    let c = [0.075 + n * 0.03, 0.062 + n * 0.025, 0.05 + n * 0.02];
    c = c.map((v, i) => lerp(v, [0.05, 0.1, 0.035][i], moss * 0.7));
    const vein = smoothstep(0.93, 0.99, Math.sin(th * 5 + noise3(x * 0.1, y * 0.05, z * 0.1) * 3)) * (y < 35 ? 1 : 0.35);
    return [...c, vein];
  });
}
function canopyGeo(seed, H = 70, blobs = 7, detail = 1) {
  const r = rng(seed), parts = [], cards = [];
  for (let b = 0; b < blobs; b++) {
    const R = 9 + r() * 7, g = weld(new THREE.IcosahedronGeometry(R, detail + 1));
    const a = (b / blobs) * Math.PI * 2 + r(), d = b === 0 ? 0 : 7 + r() * 9, cy = H - 6 + r() * 12 + (b === 0 ? 6 : 0);
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    displace(g, (x, y, z) => { const k = 1 + noise3(x * 0.15 + seed, y * 0.15, z * 0.15 + b) * 0.35; return [cx + x * k, cy + y * k * 0.55, cz + z * k]; });
    // leaf cards scattered over the blob surface
    const pg = g.attributes.position, ng = g.attributes.normal;
    for (let k = 0; k < (detail >= 1 ? 26 : 8); k++) {
      const vi = Math.floor(r() * pg.count), size = 5 + r() * 6;
      const card = new THREE.PlaneGeometry(size, size);
      const nrm = new THREE.Vector3(ng.getX(vi), ng.getY(vi), ng.getZ(vi));
      card.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5)).normalize()));
      card.rotateY(r() * 6.28 * 0);
      card.translate(pg.getX(vi) + nrm.x * 1.5, pg.getY(vi) + nrm.y * 1.5, pg.getZ(vi) + nrm.z * 1.5);
      cards.push(paint(card, () => { const t = r(); return [0.6 + t * 0.4, 0.75 + t * 0.35, 0.55 + t * 0.3, 0]; }));
    }
    parts.push(paint(g, (x, y, z, nx, ny) => {
      const n = noise3(x * 0.12, y * 0.12, z * 0.12);
      const top = smoothstep(-0.3, 0.8, ny);
      const c = [0.03 + top * 0.04 + n * 0.015, 0.07 + top * 0.08 + n * 0.03, 0.03 + top * 0.025];
      const spot = ny < -0.2 && noise3(x * 0.35, y * 0.35, z * 0.35) > 0.35 ? 1 : 0;
      return [...c, spot];
    }));
    if (b > 0) {
      const len = Math.hypot(cx, cy - (H - 22), cz);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(cx, cy - (H - 22), cz).normalize());
      const bg = new THREE.CylinderGeometry(0.45, 1.1, len, 6, 1, true); bg.translate(0, len / 2, 0); bg.applyQuaternion(q); bg.translate(0, H - 22, 0);
      parts.push(paint(bg, () => [0.07, 0.06, 0.05, 0]));
    }
  }
  const out = merge(parts); out.userData.cards = cards.length ? merge(cards) : null;
  return out;
}
function rockGeo(seed, detail = 2) {
  const g = weld(new THREE.IcosahedronGeometry(1, detail + 1));
  displace(g, (x, y, z) => { const k = 1 + noise3(x * 1.3 + seed, y * 1.3, z * 1.3) * 0.32 + noise3(x * 3 + seed, y * 3, z * 3) * 0.1; return [x * k, y * k * 0.72, z * k]; });
  return paint(g, (x, y, z, nx, ny) => {
    const n = noise3(x * 2, y * 2, z * 2); const moss = smoothstep(0.35, 0.8, ny + n * 0.2);
    return [lerp(0.13 + n * 0.03, 0.05, moss), lerp(0.12 + n * 0.03, 0.11, moss), lerp(0.11 + n * 0.02, 0.04, moss), moss > 0.6 && n > 0.25 ? 0.8 : 0];
  });
}
function isleGeo(seed) {
  const g = weld(new THREE.IcosahedronGeometry(1, 5));
  displace(g, (x, y, z) => {
    const n = noise3(x * 2.2 + seed, y * 2.2, z * 2.2) * 0.22 + noise3(x * 6 + seed, y * 6, z * 6) * 0.06;
    if (y > 0) { const k = 1 + n; return [x * k, 0.16 * y + n * 0.1 + 0.02, z * k]; }
    const yy = y * (2.4 + noise3(x * 3, 0, z * 3 + seed) * 0.8);
    const taper = 1 + (y) * 0.55; const k = (1 + n * 1.4) * Math.max(0.15, taper);
    return [x * k, yy, z * k];
  });
  return paint(g, (x, y, z, nx, ny) => {
    const n = noise3(x * 4, y * 4, z * 4);
    if (y > 0.05 && ny > 0.4) return [0.05 + n * 0.02, 0.11 + n * 0.04, 0.04, n > 0.3 ? 0.7 : 0];
    const strata = 0.5 + 0.5 * Math.sin(y * 18 + n * 4);
    const rust = smoothstep(0.2, 0.6, noise3(x * 1.5, y * 3, z * 1.5));
    return [lerp(0.16, 0.2, rust) * (0.7 + strata * 0.3), lerp(0.15, 0.1, rust) * (0.7 + strata * 0.3), lerp(0.14, 0.07, rust) * (0.7 + strata * 0.3), 0];
  });
}

function instanced(geo, mat, count, { cast = true, receive = true } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, count); m.castShadow = cast; m.receiveShadow = receive; m.count = 0;
  m.add_ = (pos, rotY, scale, sx, sy, sz, rotX = 0, rotZ = 0) => {
    _q.setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ'));
    _s.set(sx ?? scale, sy ?? scale, sz ?? scale);
    _m.compose(pos, _q, _s); m.setMatrixAt(m.count, _m); return m.count++;
  };
  return m;
}

// ================================================================
export function buildProps(scene, track, terrain, quality) {
  const Q = quality === 'low' ? 0.5 : quality === 'high' ? 1.25 : 0.85;
  let r = rng(2026);
  // each placement pass gets its own seed per path, so editing one route never reshuffles another
  const reseed = (path, k) => { r = rng(2026 + k * 7919 + ({ main: 0, lake: 104729, cave: 224737 })[path.name]); };
  // sightline rule: an obstacle needs ~140 m of low-curvature approach so it's visible at speed
  const blindCorner = (path, s) => { for (let d = -140; d <= 20; d += 10) { const i = path.idx(Math.round((s + d) / STEP)); if (Math.abs(path.k[i]) > 0.0032) return true; } return false; };
  const out = { emitters: [], breakables: [], update: null, gateLamps: [], mats: {} };
  const { heightAt, trackDist } = terrain;
  const insideAny = (x, z, pad = 4) => { const [d, hw, zone] = trackDist(x, z); return zone !== 255 && d < hw + pad; };
  const addObs = (path, s, x, rad, kind, extra = {}) => path.obstacles.push({ s, x, r: rad, kind, ...extra });

  // ---------- materials ----------
  const treeMat = std({ vertexColors: true, roughness: 0.88, metalness: 0 }, { glow: true });
  const canopyMat = std({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.FrontSide }, { glow: true, wind: true });
  const rockMat = std({ vertexColors: true, map: TEX.rock, roughness: 0.9 }, { glow: true, wet: true });
  const fernMat = std({ map: TEX.fern, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, color: 0xffffff }, { wind: true, react: 'up' });
  const strandMat = patch(new THREE.MeshBasicMaterial({ map: TEX.strand, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0x223322 }), { react: 'down' });
  const podMat = std({ vertexColors: true, roughness: 0.85, emissive: 0x000000 }, { glow: true });
  const stoneMat = std({ color: 0x8a8378, map: TEX.rock, roughness: 0.92, emissiveMap: TEX.glyph, emissive: 0x33ddff, emissiveIntensity: 0.6 }, { wet: true });
  const poleMat = std({ color: 0x2a2724, roughness: 0.5, metalness: 0.7 }, {});
  const tipMat = patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4) }), {});
  const crystalMat = patch(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) }), {});
  out.mats = { strandMat, stoneMat, tipMat, crystalMat };

  // ---------- giant lumen trees ----------
  const trunkG = [trunkGeo(1.3), trunkGeo(4.1, 85)], canG = [canopyGeo(5), canopyGeo(9, 85)];
  const farTrunk = trunkGeo(7.7, 60, 7, 6), farCan = canopyGeo(12, 60, 4, 0);
  const NT = Math.floor(420 * Q), NF = Math.floor(1500 * Q);
  const trunks = [instanced(trunkG[0], treeMat, NT), instanced(trunkG[1], treeMat, NT)];
  const cans = [instanced(canG[0], canopyMat, NT), instanced(canG[1], canopyMat, NT)];
  const leafMat = std({ map: TEX.leaf, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 }, { wind: true });
  const leaves = [instanced(canG[0].userData.cards, leafMat, NT, { cast: true }), instanced(canG[1].userData.cards, leafMat, NT, { cast: true })];
  const farT = instanced(farTrunk, treeMat, NF, { cast: false }), farC = instanced(farCan, canopyMat, NF, { cast: false });
  const strandGeo = (() => { const a = new THREE.PlaneGeometry(0.7, 1, 1, 1); a.translate(0, -0.5, 0); const b = a.clone(); b.rotateY(Math.PI / 2); return merge([a, b]); })();
  const strands = instanced(strandGeo, strandMat, NT * 2 * 26, { cast: false, receive: false });
  const treeSpots = [];
  const plant = (x, z, sc, kind) => {
    const y = heightAt(x, z); if (y < 0.8) return false;
    const P = new THREE.Vector3(x, y - 1, z), ry = r() * Math.PI * 2;
    if (kind === 'far') { farT.add_(P, ry, sc); farC.add_(P, ry, sc); return true; }
    const v = r() < 0.5 ? 0 : 1; if (trunks[v].count >= NT) return false;
    trunks[v].add_(P, ry, sc); cans[v].add_(P, ry, sc); leaves[v].add_(P, ry, sc);
    const H = (v ? 85 : 70) * sc;
    for (let k = 0; k < 26 && strands.count < strands.count + 1; k++) {
      const a = r() * Math.PI * 2, d = (6 + r() * 16) * sc, L = (14 + r() * 30) * sc;
      if (strands.count >= NT * 2 * 26) break;
      strands.add_(new THREE.Vector3(x + Math.cos(a) * d, y + H - 10 * sc + r() * 4, z + Math.sin(a) * d), r() * 3, 1, 1.2 * sc, L, 1.2 * sc);
    }
    treeSpots.push([x, z, sc]);
    return true;
  };
  // along corridors
  for (const path of track.paths) {
    reseed(path, 1);
    for (let s = 0; s < path.length; s += 22) {
      path.frame(s, F);
      if (F.zone === ZONE.cave || F.zone === ZONE.lake) continue;
      const dens = (track.open ? 0.12 : 1) * (F.zone === ZONE.ridge ? 0.25 : F.zone === ZONE.storm ? 0.5 : F.zone === ZONE.wreck ? 0.35 : 0.9);
      for (const side of [-1, 1]) {
        if (r() > dens * Q) continue;
        const off = (side < 0 ? F.bL : F.bR) + 8 + r() * 45;
        const x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side;
        if (insideAny(x, z, 7)) continue;
        plant(x, z, 0.7 + r() * 0.6, 'near');
      }
    }
  }
  // obstacle trees inside wide jungle corridors (Burnout slalom)
  for (const path of track.paths) {
    reseed(path, 2);
    for (let s = 260; s < path.length - 50; s += 120 + r() * 140) {
      path.frame(s, F);
      if (track.open || !(F.zone === ZONE.jungle || F.zone === ZONE.river) || F.hw < 19) continue;
      if (path.forks && path.forks.some((f) => s > f.mainForkS - 60 && s < f.mainDecideS + 60)) continue;
      if (blindCorner(path, s)) continue;                       // no obstacle you can't see coming
      const x = (r() - 0.5) * (F.hw - 7) * 2;
      const P = path.point(s, x, 0, V()); const sc = 0.55 + r() * 0.2;
      const v = r() < 0.5 ? 0 : 1; if (trunks[v].count >= NT) continue;
      const ry2 = r() * 6; trunks[v].add_(new THREE.Vector3(P.x, P.y - 1, P.z), ry2, sc); cans[v].add_(new THREE.Vector3(P.x, P.y - 1, P.z), ry2, sc); leaves[v].add_(new THREE.Vector3(P.x, P.y - 1, P.z), ry2, sc);
      addObs(path, s, x, 4.6 * sc + 0.6, 'tree');
    }
  }
  // background forest
  for (let i = 0; i < NF * 3 && farT.count < NF; i++) {
    const x = (r() - 0.5) * 3300, z = (r() - 0.5) * 3300;
    if (insideAny(x, z, track.open ? 150 : 25)) continue;
    const y = heightAt(x, z); if (y < 1 || y > 200) continue;
    const sl = Math.abs(heightAt(x + 6, z) - y) + Math.abs(heightAt(x, z + 6) - y); if (sl > 5) continue;
    plant(x, z, 0.8 + r() * 0.9, 'far');
  }
  for (const m of [...trunks, ...cans, ...leaves, farT, farC, strands]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); scene.add(m); }

  // ---------- undergrowth: ferns, reeds, glow pods ----------
  const fernGeo = (() => { const a = new THREE.PlaneGeometry(1, 1.6); a.translate(0, 0.8, 0); const b = a.clone(); b.rotateY(Math.PI / 2); const c = a.clone(); c.rotateY(Math.PI / 4); return merge([a, b, c]); })();
  const NFern = Math.floor(9000 * Q), ferns = instanced(fernGeo, fernMat, NFern, { cast: false });
  ferns.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NFern * 3), 3);
  const reedGeo = paint(new THREE.ConeGeometry(0.18, 1, 5, 4).translate(0, 0.5, 0), (x, y) => [0.05, 0.09, 0.05, smoothstep(0.75, 0.95, y + 0.5)]);
  const NReed = Math.floor(3000 * Q), reeds = instanced(reedGeo, podMat, NReed, { cast: false });
  const podGeo = (() => {
    const st = paint(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 5).translate(0, 0.8, 0), () => [0.06, 0.08, 0.05, 0]);
    const bulb = paint(new THREE.SphereGeometry(0.6, 12, 10).scale(1, 1.5, 1).translate(0, 2.1, 0), (x, y) => [0.05, 0.11, 0.09, 0.5 + 0.5 * smoothstep(1.6, 3, y)]);
    return merge([st, bulb]);
  })();
  const NPod = Math.floor(1600 * Q), pods = instanced(podGeo, podMat, NPod, { cast: false });
  const breakPods = instanced(podGeo, podMat, 220, { cast: false });
  const c3 = new THREE.Color();
  for (const path of track.paths) {
    reseed(path, 3);
    for (let s = 0; s < path.length; s += 3.2 / Q) {
      path.frame(s, F);
      if (F.zone === ZONE.cave) continue;
      for (const side of [-1, 1]) {
        const off = (side < 0 ? F.bL : F.bR) + r() * 26 - 1;
        const x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side, y = heightAt(x, z);
        if (y < -0.5 || insideAny(x, z, 0)) continue;
        const roll = r();
        if (F.zone === ZONE.lake || y < 2.5) {
          if (reeds.count < NReed) reeds.add_(new THREE.Vector3(x, y - 0.3, z), 0, 1, 1, 3 + r() * 5, 1, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3);
        } else if (roll < 0.8 && ferns.count < NFern) {
          const i = ferns.add_(new THREE.Vector3(x, y - 0.2, z), r() * 6, 2 + r() * 3.5);
          c3.setHSL(0.22 + r() * 0.12, 0.4 + r() * 0.3, 0.32 + r() * 0.3); ferns.instanceColor.setXYZ(i, c3.r, c3.g, c3.b);
        } else if (pods.count < NPod) pods.add_(new THREE.Vector3(x, y - 0.3, z), r() * 6, 0.6 + r() * 1.4);
      }
    }
    // breakable pods inside the corridor, clustered for satisfying chains
    for (let s = 150; s < path.length - 30; s += 70 + r() * 110) {
      path.frame(s, F); if (F.zone === ZONE.cave || F.zone === ZONE.lake) continue;
      const side = r() < 0.5 ? -1 : 1, base = side * (F.hw - 3 - r() * 4);
      for (let k = 0; k < 3 && breakPods.count < 220; k++) {
        const ss = s + k * 7, x = base - side * k * 1.5; const P = path.point(ss, x, 0, V());
        const idx = breakPods.add_(new THREE.Vector3(P.x, P.y - 0.4, P.z), r() * 6, 1.1);
        addObs(path, ss, x, 1.4, 'pod', { breakable: true, mesh: breakPods, index: idx, pos: P.clone() });
      }
    }
  }
  for (const m of [ferns, reeds, pods, breakPods]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); scene.add(m); }
  out.breakables.push(breakPods);

  const curtainS = track.lake.nearestIndex(-960, 0, -200)[0] * STEP;
  const props_nearCurtain = (path, s) => path.name === 'lake' && Math.abs(s - curtainS) < 60;
  // ---------- second canopy layer: spire palms, understory shrubs, fallen trunks (clumped, not evenly spaced) ----------
  {
    // spire palm: slightly bent tapered trunk + drooping frond crown
    const curve = new THREE.CatmullRomCurve3([V3p(0, 0, 0), V3p(0.6, 8, 0.2), V3p(1.6, 16, -0.3), V3p(2.4, 23, 0)]);
    const palmTrunk = new THREE.TubeGeometry(curve, 24, 0.42, 8, false);
    { const a = palmTrunk.attributes.position, n = a.count, seg = 25, rad = 9;
      for (let i = 0; i < n; i++) { const ring = Math.floor(i / rad), t = ring / (seg - 1), c = curve.getPointAt(Math.min(1, t)); const k = 1.35 - t * 0.7; a.setXYZ(i, c.x + (a.getX(i) - c.x) * k, a.getY(i), c.z + (a.getZ(i) - c.z) * k); }
      palmTrunk.computeVertexNormals(); }
    paint(palmTrunk, (x, y, z) => { const ringBand = 0.5 + 0.5 * Math.sin(y * 4.2); return [0.11 + ringBand * 0.04, 0.095 + ringBand * 0.03, 0.07, 0]; });
    const fronds = [];
    for (let k = 0; k < 11; k++) {
      const fr = new THREE.PlaneGeometry(2.2, 9, 1, 6); const fp = fr.attributes.position;
      for (let i = 0; i < fp.count; i++) { const yy = fp.getY(i) + 4.5, t = yy / 9; fp.setY(i, yy * 0.9); fp.setZ(i, -t * t * 3.8); }  // droop
      fr.rotateX(-0.9 - (k % 3) * 0.15); fr.rotateY((k / 11) * Math.PI * 2); fr.translate(2.4, 23, 0);
      fronds.push(paint(fr, () => [0.75, 0.9, 0.7, 0]));
    }
    const crownG = merge(fronds);
    const palmCrownMat = std({ map: TEX.fern, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, vertexColors: true }, { wind: true });
    const NPalm = Math.floor(260 * Q), palmT = instanced(palmTrunk, treeMat, NPalm), palmC = instanced(crownG, palmCrownMat, NPalm);
    // understory shrub: lumpy core + leaf cards
    const shrubCore = paint(displace(weld(new THREE.IcosahedronGeometry(1.6, 2)), (x, y, z) => { const k = 1 + noise3(x * 1.4, y * 1.4, z * 1.4) * 0.3; return [x * k, Math.max(-0.2, y) * k * 0.75 + 0.9, z * k]; }), (x, y, z, nx, ny) => [0.035 + ny * 0.02, 0.07 + ny * 0.04, 0.03, 0]);
    const shrubCards = [];
    { const rr = rng(77); for (let k = 0; k < 9; k++) { const c = new THREE.PlaneGeometry(1.6, 1.6); c.rotateX(-rr() * 1.2); c.rotateY(rr() * 6.28); c.translate((rr() - 0.5) * 2.2, 1 + rr() * 1.4, (rr() - 0.5) * 2.2); shrubCards.push(paint(c, () => [0.7, 0.85, 0.6, 0])); } }
    const shrubLeafMat = std({ map: TEX.leaf, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 }, { wind: true, react: 'up' });
    const NSh = Math.floor(1500 * Q), shrubC = instanced(shrubCore, canopyMat, NSh, { cast: false }), shrubL = instanced(merge(shrubCards), shrubLeafMat, NSh, { cast: false });
    // fallen trunk with moss on top
    const logG = paint(new THREE.CylinderGeometry(0.8, 0.95, 14, 10, 4).rotateZ(Math.PI / 2), (x, y, z, nx, ny) => { const moss = smoothstep(0.2, 0.8, ny); return [lerp(0.09, 0.05, moss), lerp(0.075, 0.1, moss), lerp(0.06, 0.035, moss), 0]; });
    const NLog = Math.floor(120 * Q), logs = instanced(logG, rockMat, NLog);
    for (const path of track.paths) {
      reseed(path, 31);
      for (let s = 0; s < path.length; s += 9) {
        path.frame(s, F);
        if (F.zone === ZONE.cave || F.zone === ZONE.lake || F.zone === ZONE.ridge) continue;
        const clump = noise2(s * 0.011 + (path.name === 'main' ? 0 : 40), 3.3);          // clumps and clearings
        for (const side of [-1, 1]) {
          const edge = (side < 0 ? F.bL : F.bR);
          if (clump > 0.05 && r() < 0.55 + clump) {                                   // shrubs crowd the verge in clumps
            const off = edge + 1 + r() * 9, x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side;
            if (!insideAny(x, z, 0) && shrubC.count < NSh) { const P = new THREE.Vector3(x, heightAt(x, z) - 0.3, z), ry = r() * 6, sc = 0.7 + r() * 0.9; shrubC.add_(P, ry, sc); shrubL.add_(P, ry, sc); }
          }
          if (clump > 0.25 && r() < 0.22 && palmT.count < NPalm) {
            const off = edge + 4 + r() * 22, x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side;
            if (!insideAny(x, z, 3)) { const P = new THREE.Vector3(x, heightAt(x, z) - 0.5, z), ry = r() * 6, sc = 0.75 + r() * 0.6; palmT.add_(P, ry, sc); palmC.add_(P, ry, sc); }
          }
          if (r() < 0.02 && logs.count < NLog) {
            const off = edge + 2 + r() * 6, x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side;
            if (!insideAny(x, z, 1)) logs.add_(new THREE.Vector3(x, heightAt(x, z) + 0.3, z), Math.atan2(F.t.x, F.t.z) + Math.PI / 2 + (r() - 0.5) * 0.8, 1, 0.6 + r() * 0.6, 1, 1, 0, (r() - 0.5) * 0.15);
          }
        }
      }
    }
    for (const m of [palmT, palmC, shrubC, shrubL, logs]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); scene.add(m); }
  }

  // ---------- rocks ----------
  const rockG = [rockGeo(1), rockGeo(2), rockGeo(3, 1)];
  const NR = Math.floor(700 * Q), rocks = rockG.map((g) => instanced(g, rockMat, NR));
  for (const path of track.paths) {
    reseed(path, 4);
    for (let s = 0; s < path.length; s += 18) {
      path.frame(s, F); if (F.zone === ZONE.cave) continue;
      for (const side of [-1, 1]) {
        if (r() > (F.zone === ZONE.ridge || F.zone === ZONE.storm ? 0.7 : 0.35)) continue;
        const off = (side < 0 ? F.bL : F.bR) + 1 + r() * 30, x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side;
        if (insideAny(x, z, 0)) continue;
        const m = rocks[(r() * 3) | 0]; if (m.count >= NR) continue;
        const sc = 1.5 + r() * r() * 9; m.add_(new THREE.Vector3(x, heightAt(x, z) + sc * 0.1, z), r() * 6, sc);
      }
    }
    // boulder obstacles in ridge + storm corridors
    for (let s = path.name === 'lake' ? path.fork.branchDecideS + 230 : 300; s < path.length - 60; s += path.name === 'lake' ? 110 + r() * 60 : 160 + r() * 200) {
      path.frame(s, F); if (!(F.zone === ZONE.ridge || F.zone === ZONE.storm || F.zone === ZONE.lake)) continue;
      if (path.forks && path.forks.some((f) => s > f.mainForkS - 60 && s < f.mainDecideS + 60)) continue;
      if (blindCorner(path, s)) continue;
      if (props_nearCurtain(path, s)) continue;
      const x = (r() - 0.5) * (F.hw - 6) * 2, P = path.point(s, x, 0, V()), sc = 2.6 + r() * 1.6;
      if (F.zone === ZONE.lake) { rocks[0].add_(new THREE.Vector3(P.x, -2, P.z), r() * 6, sc, sc * 1.2, sc * 3.2, sc * 1.2); addObs(path, s, x, sc * 1.1, 'rock'); continue; }
      rocks[0].add_(new THREE.Vector3(P.x, P.y + 0.6, P.z), r() * 6, sc); addObs(path, s, x, sc * 0.95, 'rock');
    }
  }
  for (const m of rocks) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); scene.add(m); }

  // ---------- fork dividers (monoliths) ----------
  for (const f of track.forks) {
    track.main.frame(f.mainDecideS - 14, F);
    const off = F.branchOff * 0.5, P = track.main.point(f.mainDecideS - 14, off, 0, V());
    const g = new THREE.Group();
    const mono = new THREE.Mesh(new THREE.BoxGeometry(7, 38, 7), stoneMat); mono.position.y = 17; mono.rotation.z = 0.05; mono.castShadow = true; g.add(mono);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(9, 2.5, 9), stoneMat); cap.position.y = 36.5; g.add(cap);
    for (const sd of [-1, 1]) { const arrow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), tipMat); arrow.position.set(sd * 3.7, 10, 0); g.add(arrow); }
    g.position.copy(P); g.lookAt(P.clone().add(F.t)); scene.add(g);
    addObs(track.main, f.mainDecideS - 14, off, 5.5, 'monolith');
  }

  // ---------- ruins: arches over the track ----------
  const archAt = (path, s, glyphCol) => {
    path.frame(s, F);
    const g = new THREE.Group(), W = Math.max(F.bL, F.bR) + 4, H = 26;
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(4.6 - k * 0.15, H / 5 - 0.15, 4.6 - k * 0.15), stoneMat);
        blk.position.set(sd * W + (r() - 0.5) * 0.4, k * (H / 5) + H / 10, 0); blk.rotation.y = (r() - 0.5) * 0.08; blk.castShadow = blk.receiveShadow = true; g.add(blk);
      }
    }
    const lint = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 7, 4, 5.2), stoneMat); lint.position.y = H + 2; lint.castShadow = true; g.add(lint);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(W * 0.8, 3, 3.4), stoneMat); crest.position.y = H + 5.5; g.add(crest);
    g.position.copy(F.p).addScaledVector(F.u, -0.8);
    const look = F.p.clone().add(new THREE.Vector3(F.t.x, 0, F.t.z));
    g.lookAt(look.x, g.position.y, look.z);
    scene.add(g);
    return g;
  };
  for (const s of [520, 1900, 3700, 6100, 7350]) archAt(track.main, s);
  if (!track.open) archAt(track.lake, 640);

  // ---------- start gantry ----------
  {
    const s = track.startS; track.main.frame(s, F);
    const g = archAt(track.main, s);
    const lampGeo = new THREE.CircleGeometry(1.6, 24);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.02, 0.02) }));
      m.position.set((k - 2) * 4.2, 24.5, -2.7); m.rotation.y = Math.PI; g.add(m); out.gateLamps.push(m);
    }
    // holo banner
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const cg = cv.getContext('2d');
    cg.fillStyle = 'rgba(0,0,0,0)'; cg.clearRect(0, 0, 1024, 128); cg.font = 'bold 84px Menlo, monospace'; cg.fillStyle = '#ffd9a0'; cg.textAlign = 'center';
    cg.fillText('◢ ' + track.name.toUpperCase() + ' ◣', 512, 96);
    const bt = new THREE.CanvasTexture(cv); bt.colorSpace = THREE.SRGBColorSpace;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(34, 4.25), new THREE.MeshBasicMaterial({ map: bt, transparent: true, color: new THREE.Color(2.5, 2.2, 1.8), depthWrite: false, side: THREE.DoubleSide }));
    banner.position.set(0, 32, 0); g.add(banner);
  }

  // ---------- pylons ----------
  const poleGeo = new THREE.BoxGeometry(0.32, 3.6, 0.32).translate(0, 1.8, 0);
  const tipGeo = new THREE.OctahedronGeometry(0.38).scale(1, 1.8, 1).translate(0, 3.9, 0);
  const NP = 1600, poles = instanced(poleGeo, poleMat, NP, { cast: false }), tips = instanced(tipGeo, tipMat, NP, { cast: false, receive: false });
  tips.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3);
  const pylCol = { main: new THREE.Color(1.0, 0.45, 0.12), lake: new THREE.Color(0.2, 0.8, 1.0), cave: new THREE.Color(0.9, 0.25, 1.0) };
  for (const path of track.paths) {
    reseed(path, 5);
    for (let s = 0; s < path.length; s += 30) {
      path.frame(s, F); if (F.zone === ZONE.cave) continue;
      for (const side of [-1, 1]) {
        if (poles.count >= NP) break;
        const off = (side < 0 ? F.bL : F.bR) + 1.4, P = path.point(s, off * side, -0.6, V());
        poles.add_(P, Math.atan2(F.t.x, F.t.z), 1); const i = tips.add_(P, Math.atan2(F.t.x, F.t.z), 1);
        const c = pylCol[path.name]; tips.instanceColor.setXYZ(i, c.r, c.g, c.b);
      }
    }
  }
  for (const m of [poles, tips]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); scene.add(m); }
  tips.instanceColor.needsUpdate = true;

  // ---------- starship ribcage wreck ----------
  if (!track.open) {
    const P = track.main; let s0 = -1, s1 = -1;
    for (let i = 0; i < P.n; i++) if (P.zone[i] === ZONE.wreck) { if (s0 < 0) s0 = i * STEP; s1 = i * STEP; }
    const mid = (s0 + s1) / 2, len = 380, ws = mid - len / 2;
    const ht = hullTexture(99, '#57514a', '#6e3a20', '#2b2926');
    ht.map.repeat.set(3, 1);
    const metal = std({ color: 0x8f877d, map: ht.map, roughnessMap: ht.rough, roughness: 0.9, metalness: 0.65 }, { wet: true });
    const dark = std({ color: 0x1d1b1a, roughness: 0.8, metalness: 0.4 }, {});
    const tilt = 0.17;
    const ribGeoCache = {};
    const lightPos = [];
    for (let s = ws; s <= ws + len; s += 15) {
      P.frame(s, F);
      const R = Math.max(F.bL, F.bR) + 11, arc = r() < 0.2 ? Math.PI * (0.5 + r() * 0.3) : Math.PI * 1.12;
      const key = Math.round(R) + ':' + arc.toFixed(2);
      const geo = ribGeoCache[key] || (ribGeoCache[key] = new THREE.TorusGeometry(R, 1.5, 6, 30, arc).rotateZ(-0.06 * Math.PI));
      const rib = new THREE.Mesh(geo, metal); rib.castShadow = true; rib.receiveShadow = true;
      const basis = new THREE.Matrix4().makeBasis(F.r, F.u, F.t.clone().negate());
      rib.quaternion.setFromRotationMatrix(basis);
      rib.rotateZ(tilt + (r() - 0.5) * 0.05);
      rib.position.copy(F.p).addScaledVector(F.u, -7);
      scene.add(rib);
      // keel segment
      const keel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 15.5), dark);
      const top = new THREE.Vector3(0, R, 0).applyQuaternion(rib.quaternion);
      keel.position.copy(rib.position).add(top); keel.quaternion.copy(rib.quaternion); keel.castShadow = true; scene.add(keel);
      lightPos.push(keel.position.clone().addScaledVector(F.u, -1.8));
      // hull plates (shell fragments) on the high side
      if (r() < 0.75) {
        const th0 = -1.4 + r() * 1.5, thl = 0.35 + r() * 0.7;
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.4, R + 1.4, 13.5, 10, 1, true, th0, thl), metal);
        plate.material.side = THREE.DoubleSide;
        const pb = new THREE.Matrix4().makeBasis(F.r, F.t, F.u);
        plate.quaternion.setFromRotationMatrix(pb); plate.rotateY(-tilt);
        plate.position.copy(rib.position); plate.castShadow = true; plate.receiveShadow = true; scene.add(plate);
      }
      if (r() < 0.35) out.emitters.push({ pos: keel.position.clone().addScaledVector(F.r, (r() - 0.5) * R), kind: 'sparks', rate: 6 + r() * 10 });
    }
    // failing lights along the keel
    const lg = new THREE.BoxGeometry(0.8, 0.5, 2.2);
    const lmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.6, 0.25) });
    const lm = new THREE.InstancedMesh(lg, lmat, lightPos.length);
    lightPos.forEach((p, i) => { _m.makeTranslation(p.x, p.y, p.z); lm.setMatrixAt(i, _m); });
    scene.add(lm); out.mats.wreckLights = lmat;
    // engine block at the exit: three huge nozzles half-buried
    P.frame(ws + len + 40, F);
    for (let k = 0; k < 3; k++) {
      const side = k - 1, noz = new THREE.Mesh(new THREE.CylinderGeometry(8, 10.5, 34, 20, 1, true), metal);
      noz.material.side = THREE.DoubleSide;
      const pos = F.p.clone().addScaledVector(F.r, [-(F.bL + 24), F.bR + 24, F.bR + 50][k]).addScaledVector(F.u, 3 + k * 2);
      const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), F.t.clone().add(new THREE.Vector3(0, 0.25, 0)).normalize());
      noz.quaternion.copy(q1); noz.position.copy(pos); noz.castShadow = true; scene.add(noz);
      const ember = new THREE.Mesh(new THREE.CircleGeometry(7.5, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 0.9, 0.25), side: THREE.DoubleSide }));
      ember.quaternion.copy(q1).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
      ember.position.copy(pos).addScaledVector(F.t, -6); scene.add(ember);
      out.emitters.push({ pos: pos.clone(), kind: 'fire', rate: 18 });
      out.emitters.push({ pos: pos.clone().add(new THREE.Vector3(0, 12, 0)), kind: 'smoke', rate: 5 });
    }
    // bridge tower at the entry, broken + leaning
    P.frame(ws - 30, F);
    const tower = new THREE.Group();
    for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(22 - k * 2.6, 9, 14 - k), k % 2 ? dark : metal); b.position.y = k * 9 + 4.5; b.castShadow = true; tower.add(b); }
    tower.position.copy(F.p).addScaledVector(F.r, -(F.bL + 24)); tower.rotation.set(0.12, Math.atan2(F.t.x, F.t.z), 0.28); scene.add(tower);
    // debris obstacles inside the ribcage
    for (let s = ws + 40; s < ws + len - 20; s += 55 + r() * 50) {
      P.frame(s, F); const x = (r() - 0.5) * (F.hw - 6) * 2;
      const deb = new THREE.Mesh(new THREE.BoxGeometry(4 + r() * 3, 2.5 + r() * 3, 3 + r() * 3), r() < 0.5 ? metal : dark);
      const p = P.point(s, x, 1, V()); deb.position.copy(p); deb.rotation.set(r(), r() * 6, r()); deb.castShadow = true; scene.add(deb);
      addObs(P, s, x, 2.9, 'debris');
    }
    out.wreck = { s0: ws, s1: ws + len };
  }

  // ---------- crystal cave ----------
  if (!track.open) {
    const C = track.cave; let i0 = -1, i1 = -1;
    for (let i = 0; i < C.n; i++) if (C.zone[i] === ZONE.cave) { if (i0 < 0) i0 = i; i1 = i; }
    const sA = Math.max(0, i0 * STEP - 26), sB = Math.min(C.length - 1, i1 * STEP + 26);
    const RS = 26, rings = Math.ceil((sB - sA) / 4);
    const pos = [], colr = [], glw = [], idx = [];
    for (let k = 0; k <= rings; k++) {
      const s = sA + (k / rings) * (sB - sA); C.frame(s, F);
      const W = F.hw + 5, Hh = 19 + 4 * Math.sin(s * 0.013);
      for (let j = 0; j <= RS; j++) {
        const a = (j / RS) * Math.PI * 2;
        let x = Math.cos(a) * W, y = Math.sin(a) * Hh;
        const n = noise3(Math.cos(a) * 2, s * 0.03, Math.sin(a) * 2) * 3.5 + noise3(Math.cos(a) * 6, s * 0.1, Math.sin(a) * 6) * 1.2;
        const sc = 1 + n / Math.max(W, Hh) * 2.2;
        x *= sc; y *= sc; if (y < -1) y = -1.2 - Math.abs(n) * 0.1;
        // mouth flare
        const edge = Math.min(s - sA, sB - s); const flare = 1 + smoothstep(12, 0, edge) * 0.35;
        const P = F.p.clone().addScaledVector(F.r, x * flare).addScaledVector(F.u, y * flare);
        pos.push(P.x, P.y, P.z);
        const vein = smoothstep(0.55, 0.75, noise3(P.x * 0.08, P.y * 0.1, P.z * 0.08));
        const n2 = noise3(P.x * 0.3, P.y * 0.3, P.z * 0.3);
        colr.push(0.05 + n2 * 0.015, 0.05 + n2 * 0.015, 0.06 + n2 * 0.02);
        glw.push(y > 0 ? vein * 0.9 : vein * 0.4);
      }
    }
    for (let k = 0; k < rings; k++) for (let j = 0; j < RS; j++) {
      const a = k * (RS + 1) + j, b = a + 1, c = a + RS + 1, d = c + 1; idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(glw, 1));
    g.setIndex(idx); g.computeVertexNormals();
    const caveMat = std({ vertexColors: true, map: TEX.rock, roughness: 0.6, side: THREE.DoubleSide }, { glow: true, wet: true });
    const tube = new THREE.Mesh(g, caveMat); tube.castShadow = true; tube.receiveShadow = true; scene.add(tube);
    // crystals on walls + obstacles
    const crys = new THREE.OctahedronGeometry(1, 0).scale(0.6, 2.6, 0.6);
    const cm = new THREE.InstancedMesh(crys, crystalMat, 1400); cm.count = 0; cm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1400 * 3), 3);
    const cc = [new THREE.Color(0.2, 1.0, 1.1), new THREE.Color(0.25, 0.85, 1.2), new THREE.Color(1.0, 0.3, 1.1), new THREE.Color(0.5, 0.6, 1.2)];
    const addCrystal = (p, normal, sc) => {
      if (cm.count >= 1400) return -1;
      _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9)).normalize());
      _s.set(sc, sc * (0.6 + r()), sc); _m.compose(p, _q, _s); cm.setMatrixAt(cm.count, _m);
      const c = cc[(r() * 4) | 0]; cm.instanceColor.setXYZ(cm.count, c.r, c.g, c.b); return cm.count++;
    };
    for (let s = sA + 10; s < sB - 10; s += 2.6) {
      C.frame(s, F); const a = (-0.12 + r() * 1.24) * Math.PI, W = F.hw + 4.2, Hh = 17.5;
      const local = new THREE.Vector3(Math.cos(a) * W, Math.max(-0.6, Math.sin(a) * Hh), 0);
      const p = F.p.clone().addScaledVector(F.r, local.x).addScaledVector(F.u, local.y);
      const nrm = F.p.clone().addScaledVector(F.u, 4).sub(p).normalize();
      for (let k = 0; k < 3; k++) addCrystal(p.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(2)), nrm, 0.25 + r() * r() * 1.0);
    }
    cm.instanceMatrix.needsUpdate = true; cm.instanceColor.needsUpdate = true; cm.computeBoundingSphere(); scene.add(cm);
    // breakable crystal clusters in the lane: cave reward = energy
    const bc = new THREE.InstancedMesh(crys, crystalMat, 80); bc.count = 0; bc.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
    for (let s = sA + 60; s < sB - 40; s += 34 + r() * 30) {
      C.frame(s, F); const x = (r() - 0.5) * (F.hw - 3) * 2, p = C.point(s, x, -0.5, V());
      for (let k = 0; k < 4 && bc.count < 80; k++) {
        _q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.8, r() * 6, (r() - 0.5) * 0.8)); _s.set(0.8 + r() * 0.5, 1 + r() * 0.8, 0.8 + r() * 0.5);
        _m.compose(p.clone().add(new THREE.Vector3((r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.6)), _q, _s); bc.setMatrixAt(bc.count, _m);
        const c = cc[(r() * 2) | 0]; bc.instanceColor.setXYZ(bc.count, c.r * 1.6, c.g * 1.6, c.b * 1.6); bc.count++;
      }
      addObs(C, s, x, 1.8, 'crystal', { breakable: true, mesh: bc, index: bc.count - 4, group: 4, pos: p.clone() });
    }
    bc.instanceMatrix.needsUpdate = true; bc.instanceColor.needsUpdate = true; bc.computeBoundingSphere(); scene.add(bc); out.breakables.push(bc);
    // stalactites
    const stal = new THREE.InstancedMesh(paint(new THREE.ConeGeometry(1, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0), (x, y) => [0.07, 0.07, 0.08, y < -0.8 ? 0.6 : 0]), std({ vertexColors: true, roughness: 0.5 }, { glow: true }), 500);
    stal.count = 0;
    for (let s = sA + 15; s < sB - 15; s += 3) {
      C.frame(s, F); const x = (r() - 0.5) * F.hw * 1.6, top = 15 + r() * 3, p = C.point(s, x, top, V());
      _s.set(0.6 + r() * 1.2, 3 + r() * 7, 0.6 + r() * 1.2); _q.identity(); _m.compose(p, _q, _s); stal.setMatrixAt(stal.count++, _m);
      if (stal.count >= 500) break;
    }
    stal.instanceMatrix.needsUpdate = true; stal.computeBoundingSphere(); scene.add(stal);
    // light shafts from ceiling cracks (additive cones)
    const shaftMat = new THREE.ShaderMaterial({
      uniforms: { uI: { value: 1 }, uTime: G.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uI, uTime; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(abs(dot(vN, vV)), 2.5); float a = f * smoothstep(0.0, 0.6, vY) * (0.8 + 0.2 * sin(uTime * 0.7 + vY * 6.0)); gl_FragColor = vec4(vec3(1.0, 0.85, 0.6) * a * 0.22 * uI, 1.0); }`,
    });
    for (let s = sA + 70; s < sB - 50; s += 90 + r() * 60) {
      C.frame(s, F); const x = (r() - 0.5) * F.hw, p = C.point(s, x, 0, V());
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 6, 22, 16, 1, true), shaftMat);
      cone.position.copy(p).addScaledVector(F.u, 10); cone.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); scene.add(cone);
    }
    addBlend(shaftMat); out.mats.caveShaft = shaftMat;
    out.cave = { sA, sB };
  }

  // ---------- floating isles ----------
  const isleGeos = [isleGeo(1), isleGeo(2), isleGeo(3)];
  const isleMat = std({ vertexColors: true, map: TEX.rock, roughness: 0.92 }, { glow: true });
  const isles = [];
  const isleSpecs = [
    [-985, 235, -212, 62, 1], [-1400, 180, -110, 90], [-1150, 300, 300, 140, 1], [180, 270, 720, 110, 1], [-300, 390, 900, 160],
    [-520, 230, -1300, 120, 1], [20, 340, -1380, 150], [720, 270, -720, 100], [1500, 310, -220, 170, 1], [880, 430, 120, 120],
    [820, 230, 920, 120, 1], [120, 470, 300, 210, 1], [-700, 520, -400, 190], [1300, 380, 800, 140], [-1500, 420, 900, 200],
  ];
  const vinePos = [];
  for (const [x, originalY, z, sc, wf] of isleSpecs) {
    const y = track.open ? Math.max(originalY, heightAt(x,z) + sc * 3.2 + 150) : originalY;
    const m = new THREE.Mesh(isleGeos[(isles.length) % 3], isleMat); m.position.set(x, y, z); m.scale.setScalar(sc); m.rotation.y = r() * 6;
    m.castShadow = true; m.receiveShadow = true; scene.add(m); isles.push({ m, y, ph: r() * 6, sc });
    for (let k = 0; k < 40; k++) { const a = r() * 6.28, d = r() * 0.7 * sc, L = (0.6 + r() * 1.4) * sc; vinePos.push(x + Math.cos(a) * d, y - r() * 0.3 * sc, z + Math.sin(a) * d, x + Math.cos(a) * d * 1.05, y - L, z + Math.sin(a) * d * 1.05); }
    // canopy on top
    for (let k = 0; k < Math.floor(sc / 9); k++) { const a = r() * 6.28, d = r() * 0.75 * sc; const P = new THREE.Vector3(x + Math.cos(a) * d, y + 0.12 * sc, z + Math.sin(a) * d); farT.count < NF && (farT.add_(P, r() * 6, 0.6 + r() * 0.5), farC.add_(P, r() * 6, 0.6 + r() * 0.5)); }
    if (wf) isles[isles.length - 1].waterfall = true;
  }
  farT.instanceMatrix.needsUpdate = true; farC.instanceMatrix.needsUpdate = true; farT.computeBoundingSphere(); farC.computeBoundingSphere();
  const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute(vinePos, 3));
  scene.add(new THREE.LineSegments(vg, patch(new THREE.LineBasicMaterial({ color: 0x1a2a18 }), {})));
  // drifting rock chunks around the ridge + lake (parallax at speed)
  const chunkG = rockGeo(11, 1), chunks = instanced(chunkG, rockMat, 90);
  const chunkData = [];
  for (let k = 0; k < 90; k++) {
    const path = k < 50 ? track.main : track.lake; const s = k < 50 ? 1450 + r() * 1500 : 150 + r() * 1100; path.frame(s, F);
    const side = r() < 0.5 ? -1 : 1, off = (side < 0 ? F.bL : F.bR) + 10 + r() * 60;
    const p = F.p.clone().addScaledVector(F.r, off * side).add(new THREE.Vector3(0, 18 + r() * 90, 0));
    const sc = 2 + r() * r() * 14; chunks.add_(p, r() * 6, sc); chunkData.push({ p, sc, ph: r() * 6, rot: r() * 6 });
  }
  chunks.instanceMatrix.needsUpdate = true; chunks.computeBoundingSphere(); scene.add(chunks);

  // ---------- waterfalls ----------
  const wfMat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uNoise: { value: TEX.noise }, uSunCol: { value: new THREE.Color(1, 0.8, 0.6) }, uBio: G.uBio, uFogColor: G.uFogColor, uSunDir: G.uSunDir, uFogSun: G.uFogSun, uFogDensity: G.uFogDensity, uFogHeight: G.uFogHeight, uFogFall: G.uFogFall, uHaze: G.uHaze, uLight: G.uLight },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uBio; uniform sampler2D uNoise; uniform vec3 uSunCol, uFogColor, uSunDir; ${FOG_FN}
      varying vec2 vUv; varying vec3 vW;
      void main(){
        float y = vUv.y; float sp = 0.9 + (1.0 - y) * 1.6;
        float n = texture2D(uNoise, vec2(vUv.x * 2.5, y * 1.2 + uTime * sp * 0.35)).r;
        float n2 = texture2D(uNoise, vec2(vUv.x * 7.0 + 0.3, y * 3.0 + uTime * sp * 0.8)).g;
        float streak = smoothstep(0.35, 0.75, n * 0.6 + n2 * 0.6);
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float a = (0.25 + streak * 0.75) * edge * smoothstep(0.0, 0.12, y) * (0.55 + 0.45 * smoothstep(0.0, 0.5, y));
        vec3 c = vec3(0.75, 0.85, 0.9) * (0.35 + 0.65 * uSunCol * 0.6) + vec3(0.2, 0.9, 1.0) * uBio * 0.6 * streak;
        c = applyFog(c, vW);
        gl_FragColor = vec4(c, a * 0.85);
      }`,
  });
  out.waterfalls = [];
  const mkWaterfall = (top, ground, width, faceDir) => {
    const h = top.y - ground; const g = new THREE.PlaneGeometry(width, h, 1, 30);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const yy = p.getY(i) + h / 2, t = clamp(1 - yy / h, 0, 1); p.setZ(i, Math.sqrt(t) * 10 + t * 4); p.setY(i, yy - h); }
    g.translate(0, 0, 0);
    const m = new THREE.Mesh(g, wfMat); m.position.copy(top); m.lookAt(top.clone().add(faceDir)); m.renderOrder = 3; scene.add(m);
    out.waterfalls.push({ top: top.clone(), ground, width, dir: faceDir.clone() });
    return m;
  };
  for (const I of isles) {
    if (!I.waterfall) continue;
    const a = r() * 6.28, d = I.sc * 0.55, top = new THREE.Vector3(I.m.position.x + Math.cos(a) * d, I.y + I.sc * 0.05, I.m.position.z + Math.sin(a) * d);
    if (Math.abs(I.m.position.x + 985) < 1) {
      const L = track.lake, [ci] = L.nearestIndex(-960, 0, -200), cs = ci * STEP; L.frame(cs, F);
      top.copy(F.p).setY(I.y + 4).addScaledVector(F.t, -10);
      I.m.position.x = top.x - F.r.x * 60; I.m.position.z = top.z - F.r.z * 60;
      const fd = new THREE.Vector3(F.t.x, 0, F.t.z).normalize();
      mkWaterfall(top, 0, F.hw * 1.7, fd); out.curtain = { path: L, s: cs };
      continue;
    }
    const ground = Math.max(0, heightAt(top.x, top.z));
    mkWaterfall(top, ground, 9 + I.sc * 0.06, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
  }
  // cliff falls into the lake
  for (const [x, z, a] of [[-1150, -40, 0.2], [-760, -300, Math.PI], [-1120, -480, 0.1]]) {
    const top = new THREE.Vector3(x, heightAt(x, z) + 1, z); if (top.y < 25) continue;
    mkWaterfall(top, 0, 16, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
  }

  // ---------- mist + light beams (billboards) ----------
  const mistData = [];
  for (const w of out.waterfalls) for (let k = 0; k < 10; k++) mistData.push(w.top.x + (r() - 0.5) * 30, w.ground + 3 + r() * 10, w.top.z + (r() - 0.5) * 30, 18 + r() * 22, 0.5);
  for (let k = 0; k < 160; k++) { const x = -960 + (r() - 0.5) * 380, z = -170 + (r() - 0.5) * 800; if (heightAt(x, z) > -1) continue; mistData.push(x, 2 + r() * 5, z, 25 + r() * 40, 0.35); }
  for (const path of track.paths) for (let s = 0; s < path.length; s += 45) {
    path.frame(s, F); if (F.zone === ZONE.lake) continue;
    const side = r() < 0.5 ? -1 : 1, off = (side < 0 ? F.bL : F.bR) + 4 + r() * 30, x = F.p.x + F.r.x * off * side, z = F.p.z + F.r.z * off * side;
    mistData.push(x, heightAt(x, z) + 2 + r() * 4, z, 14 + r() * 26, F.zone === ZONE.cave ? 0.25 : 0.22);
  }
  const mg = new THREE.InstancedBufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); mg.setIndex([0, 1, 2, 0, 2, 3]);
  mg.setAttribute('inst', new THREE.InstancedBufferAttribute(new Float32Array(mistData), 5)); mg.instanceCount = mistData.length / 5;
  const mistMat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uNoise: { value: TEX.noise }, uFogColor: G.uFogColor, uFogSun: G.uFogSun, uSunDir: G.uSunDir, uLight: G.uLight, uBio: G.uBio },
    transparent: true, depthWrite: false,
  });
  mg.deleteAttribute('inst');
  const md = new Float32Array(mistData), n5 = md.length / 5, a4 = new Float32Array(n5 * 4), a1 = new Float32Array(n5);
  for (let i = 0; i < n5; i++) { a4[i * 4] = md[i * 5]; a4[i * 4 + 1] = md[i * 5 + 1]; a4[i * 4 + 2] = md[i * 5 + 2]; a4[i * 4 + 3] = md[i * 5 + 3]; a1[i] = md[i * 5 + 4]; }
  mg.setAttribute('ipos', new THREE.InstancedBufferAttribute(a4, 4)); mg.setAttribute('ialpha', new THREE.InstancedBufferAttribute(a1, 1));
  mistMat.vertexShader = `attribute vec4 ipos; attribute float ialpha; uniform float uTime; varying vec2 vUv; varying float vA; varying vec3 vW;
    void main(){ vUv = position.xy + 0.5; vec3 c = ipos.xyz + vec3(sin(uTime * 0.05 + ipos.x) * 4.0, 0.0, cos(uTime * 0.04 + ipos.z) * 4.0);
      vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      vec3 wp = c + (camR * position.x + camU * position.y * 0.55) * ipos.w; vW = wp;
      float d = distance(cameraPosition, c); vA = ialpha * smoothstep(4.0, 30.0, d) * smoothstep(900.0, 400.0, d);
      gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`;
  mistMat.fragmentShader = `uniform sampler2D uNoise; uniform float uTime, uLight, uBio; uniform vec3 uFogColor, uFogSun, uSunDir; varying vec2 vUv; varying float vA; varying vec3 vW;
    void main(){ vec2 q = vUv - 0.5; float r = length(q) * 2.0; float n = texture2D(uNoise, vUv * 0.7 + vec2(uTime * 0.01, vW.x * 0.001)).r;
      float a = smoothstep(1.0, 0.1, r) * (0.4 + n * 0.8) * vA;
      vec3 d = normalize(vW - cameraPosition); vec3 c = mix(uFogColor * 1.25, uFogSun, pow(max(dot(d, uSunDir), 0.0), 4.0) * 0.6) * uLight + vec3(0.03, 0.12, 0.14) * uBio * 0.3;
      gl_FragColor = vec4(c, a * 0.55); }`;
  const mist = new THREE.Mesh(mg, mistMat); mist.frustumCulled = false; mist.renderOrder = 4; scene.add(mist);

  // jungle god-beams: slanted additive slabs along the light direction
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 1 }, uTime: G.uTime, uCol: { value: new THREE.Color(1, 0.75, 0.45) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uI, uTime; uniform vec3 uCol; varying vec2 vUv; varying float vD; void main(){ float a = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.6, vUv.y); a *= smoothstep(6.0, 40.0, vD) * smoothstep(500.0, 200.0, vD); a *= 0.75 + 0.25 * sin(uTime * 0.6 + vUv.y * 4.0); gl_FragColor = vec4(uCol * a * 0.09 * uI, 1.0); }`,
  });
  addBlend(beamMat);
  const beams = new THREE.Group(); beams.name = 'beams';
  for (const path of [track.main, track.lake]) for (let s = 0; s < path.length; s += 55) {
    path.frame(s, F); if (!(F.zone === ZONE.jungle || F.zone === ZONE.river || F.zone === ZONE.start)) continue;
    if (r() < 0.35) continue;
    const x = (r() - 0.5) * (F.hw + 20) * 2, p = path.point(s, x, 0, V());
    const L = 90 + r() * 40, w = 3 + r() * 7;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, L), beamMat);
    b.userData.base = p.clone(); b.userData.L = L; beams.add(b);
  }
  scene.add(beams);

  // ---------- per-frame ----------
  const tmpM = new THREE.Matrix4();
  out.update = (dt, t, env, cam) => {
    for (const I of isles) I.m.position.y = I.y + Math.sin(t * 0.12 + I.ph) * I.sc * 0.03;
    chunkData.forEach((c, i) => { _p.copy(c.p); _p.y += Math.sin(t * 0.3 + c.ph) * 2; _q.setFromEuler(new THREE.Euler(t * 0.05 + c.ph, t * 0.07 + c.rot, 0)); _s.setScalar(c.sc); tmpM.compose(_p, _q, _s); chunks.setMatrixAt(i, tmpM); });
    chunks.instanceMatrix.needsUpdate = true;
    const bio = G.uBio.value;
    const b2 = bio * bio; strandMat.color.setRGB(lerp(0.04, 0.35, b2), lerp(0.07, 1.3, b2), lerp(0.05, 1.5, b2));
    stoneMat.emissiveIntensity = 0.15 + bio * 1.4;
    crystalMat.color.setScalar(0.45 + bio * 0.8);
    const fl = 0.5 + 0.5 * Math.sin(t * 23) * Math.sin(t * 7.3);
    out.mats.wreckLights?.color.setRGB(3 * fl + 0.3, 0.6 * fl + 0.05, 0.25 * fl);
    // beams follow light direction; intensity by sun strength
    const L = G.uSunDir.value, bi = env.preset.night ? 0.25 : env.preset.storm > 0.5 ? 0.15 : 1;
    beamMat.uniforms.uI.value = bi * (1 - env.zoneStorm * 0.7);
    beamMat.uniforms.uCol.value.copy(env.preset.sunCol);
    for (const b of beams.children) {
      b.position.copy(b.userData.base).addScaledVector(L, b.userData.L * 0.5);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), L);
      // twist to face camera around the beam axis
      const toCam = new THREE.Vector3().subVectors(cam.position, b.position); toCam.addScaledVector(L, -toCam.dot(L)).normalize();
      const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion);
      const ang = Math.atan2(new THREE.Vector3().crossVectors(nrm, toCam).dot(L), nrm.dot(toCam));
      b.rotateY(ang);
    }
  };
  out.resetBreakables = () => {
    for (const p of track.paths) for (const o of p.obstacles) if (o.breakable) { o.broken = false; if (o.hidden) { o.hidden = false; restoreInst(o); } }
  };
  const saved = new Map();
  const hideInst = (o) => {
    const n = o.group || 1;
    for (let k = 0; k < n; k++) { o.mesh.getMatrixAt(o.index + k, tmpM); saved.set(o.mesh.uuid + ':' + (o.index + k), tmpM.clone()); tmpM.makeScale(0, 0, 0); o.mesh.setMatrixAt(o.index + k, tmpM); }
    o.mesh.instanceMatrix.needsUpdate = true;
  };
  const restoreInst = (o) => {
    const n = o.group || 1;
    for (let k = 0; k < n; k++) { const m = saved.get(o.mesh.uuid + ':' + (o.index + k)); if (m) o.mesh.setMatrixAt(o.index + k, m); }
    o.mesh.instanceMatrix.needsUpdate = true;
  };
  // the sim marks o.broken the instant it is hit (ships.js); this only hides the visual, once
  out.breakObstacle = (o) => { o.broken = true; if (o.hidden) return; o.hidden = true; hideInst(o); };
  for (const p of track.paths) p.obstacles.sort((a, b) => a.s - b.s);
  return out;
}
