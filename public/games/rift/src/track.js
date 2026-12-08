// Track graph: a closed main loop + two branch paths (fork → merge).
// Every path is resampled every STEP metres into flat typed arrays so ships live in
// path space (s along, x lateral, h height) and world queries are O(1).
import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, smoothstep } from './util.js';

export const STEP = 2;
export const ZONE = { start: 0, ridge: 1, lake: 2, jungle: 3, wreck: 4, cave: 5, storm: 6, river: 7 };
export const ZONE_NAMES = Object.keys(ZONE);

// [x, y, z, halfWidth, zone]
const MAIN = [
  [-10, 4, 1380, 22, 'start'],
  [0, 4, 1050, 22, 'start'],
  [-60, 6, 760, 20, 'jungle'],
  [-260, 12, 520, 20, 'jungle'],
  [-560, 22, 420, 22, 'jungle'],      // fork 1
  [-860, 40, 330, 16, 'ridge'],
  [-1130, 62, 140, 15, 'ridge'],
  [-1300, 74, -150, 15, 'ridge'],
  [-1290, 60, -460, 15, 'ridge'],
  [-1120, 40, -720, 20, 'jungle'],    // merge 1
  [-820, 30, -930, 20, 'jungle'],
  [-480, 22, -1080, 22, 'jungle'],
  [-120, 26, -1040, 20, 'jungle'],
  [220, 30, -1160, 22, 'jungle'],     // fork 2
  [560, 34, -1080, 24, 'wreck'],
  [860, 30, -900, 24, 'wreck'],
  [1100, 24, -700, 22, 'storm'],      // merge 2
  [1260, 18, -380, 26, 'storm'],
  [1220, 14, -40, 26, 'storm'],
  [980, 10, 240, 24, 'storm'],
  [700, 8, 420, 22, 'river'],
  [520, 6, 720, 20, 'river'],
  [430, 4, 1060, 20, 'river'],
  [330, 4, 1400, 22, 'river'],
  [270, 4, 1640, 24, 'start'],
  [60, 4, 1650, 24, 'start'],
];
// Branches: first and last entries are shared neighbours (tangent context only).
const LAKE = [
  [-260, 12, 520, 20, 'jungle'],
  [-560, 22, 420, 22, 'jungle'],
  [-790, 14, 285, 24, 'lake'],
  [-915, 0, 100, 30, 'lake'],
  [-1030, 0, -120, 30, 'lake'],
  [-950, 0, -330, 32, 'lake'],
  [-1030, 0, -500, 30, 'lake'],
  [-1000, 12, -660, 22, 'lake'],
  [-940, 34, -848, 20, 'jungle'],
  [-820, 30, -930, 20, 'jungle'],
];
const CAVE = [
  [-120, 26, -1040, 20, 'jungle'],
  [220, 30, -1160, 22, 'jungle'],
  [500, 30, -1205, 18, 'jungle'],
  [690, 18, -1440, 12, 'cave'],
  [900, 16, -1430, 12, 'cave'],
  [1080, 18, -1230, 12, 'cave'],
  [1150, 20, -960, 18, 'storm'],
  [1100, 24, -700, 22, 'storm'],
  [1260, 18, -380, 26, 'storm'],
];

class Path {
  constructor(name, ctrl, closed) {
    this.name = name; this.closed = closed; this.obstacles = [];
    const pts = ctrl.map((c) => new THREE.Vector3(c[0], c[1], c[2]));
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal', 0.5);
    const nseg = closed ? ctrl.length : ctrl.length - 1;
    const t0 = closed ? 0 : 1 / nseg, t1 = closed ? 1 : (nseg - 1) / nseg;
    // dense param sampling → cumulative length → uniform resample
    const D = Math.ceil((t1 - t0) * nseg * 500);
    const dp = [], dt = [], dl = [0];
    const v = new THREE.Vector3();
    for (let i = 0; i <= D; i++) {
      const t = t0 + (t1 - t0) * (i / D);
      curve.getPoint(t % 1 === 0 && closed && t > 0 ? 0.999999 : t, v);
      dp.push(v.x, v.y, v.z); dt.push(t);
      if (i > 0) { const k = (i - 1) * 3; dl.push(dl[i - 1] + Math.hypot(v.x - dp[k], v.y - dp[k + 1], v.z - dp[k + 2])); }
    }
    const L = dl[D];
    const N = closed ? Math.floor(L / STEP) : Math.floor(L / STEP) + 1;
    this.length = closed ? N * STEP : L; this.n = N;
    const A = (k) => new Float32Array(N * k);
    this.p = A(3); this.t = A(3); this.r = A(3); this.u = A(3);
    this.hw = A(1); this.k = A(1); this.bank = A(1); this.zone = new Uint8Array(N);
    this.bL = A(1); this.bR = A(1); this.line = A(1); this.branchOff = A(1); this.par = A(1);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = Math.min(i * STEP, L);
      while (j < D - 1 && dl[j + 1] < s) j++;
      const f = (s - dl[j]) / Math.max(1e-6, dl[j + 1] - dl[j]);
      for (let c = 0; c < 3; c++) this.p[i * 3 + c] = lerp(dp[j * 3 + c], dp[(j + 1) * 3 + c], f);
      const t = lerp(dt[j], dt[j + 1], f); this.par[i] = t;
      const seg = Math.min(nseg - 1, Math.floor(t * nseg + 1e-9)), fr = t * nseg - seg;
      const a = ctrl[seg], b = ctrl[(seg + 1) % ctrl.length];
      this.hw[i] = lerp(a[3], b[3], smoothstep(0, 1, fr));
      this.zone[i] = ZONE[fr < 0.5 ? a[4] : b[4]];
      if (this.zone[i] === ZONE.lake && this.p[i * 3 + 1] < 0.5) this.p[i * 3 + 1] = 0;
    }
    this._frames();
  }
  idx(i) { return this.closed ? ((i % this.n) + this.n) % this.n : clamp(i, 0, this.n - 1); }
  _frames() {
    const { n, p, t, r, u } = this;
    const up = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = this.idx(i - 1) * 3, b = this.idx(i + 1) * 3;
      T.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]).normalize();
      t[i * 3] = T.x; t[i * 3 + 1] = T.y; t[i * 3 + 2] = T.z;
    }
    const kraw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      T.set(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]);
      R.crossVectors(T, up).normalize();
      const a = this.idx(i - 2) * 3, b = this.idx(i + 2) * 3;
      const dx = (t[b] - t[a]) / (4 * STEP), dy = (t[b + 1] - t[a + 1]) / (4 * STEP), dz = (t[b + 2] - t[a + 2]) / (4 * STEP);
      kraw[i] = dx * R.x + dy * R.y + dz * R.z; // signed curvature, + = turning right
      r[i * 3] = R.x; r[i * 3 + 1] = R.y; r[i * 3 + 2] = R.z;
    }
    const k = this.k, bank = this.bank;
    const box = (src, dst, w) => {
      for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let o = -w; o <= w; o++) { const q = this.closed ? this.idx(i + o) : i + o; if (q < 0 || q >= n) continue; s += src[q]; c++; } dst[i] = s / c; }
    };
    box(kraw, k, 6);
    const b0 = new Float32Array(n);
    for (let i = 0; i < n; i++) b0[i] = clamp(k[i] * 42, -0.3, 0.3) * (this.zone[i] === ZONE.lake ? 0.3 : 1);
    box(b0, bank, 18);
    for (let i = 0; i < n; i++) {
      T.set(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]); R.set(r[i * 3], r[i * 3 + 1], r[i * 3 + 2]);
      U.crossVectors(R, T).normalize();
      const cb = Math.cos(bank[i]), sb = Math.sin(bank[i]);
      const rx = R.x * cb - U.x * sb, ry = R.y * cb - U.y * sb, rz = R.z * cb - U.z * sb;
      const ux = U.x * cb + R.x * sb, uy = U.y * cb + R.y * sb, uz = U.z * cb + R.z * sb;
      r[i * 3] = rx; r[i * 3 + 1] = ry; r[i * 3 + 2] = rz; u[i * 3] = ux; u[i * 3 + 1] = uy; u[i * 3 + 2] = uz;
      this.bL[i] = this.bR[i] = this.hw[i];
    }
    // AI racing line: hug the inside of upcoming curvature
    const ahead = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let o = 4; o < 36; o++) { const q = this.closed ? this.idx(i + o) : Math.min(n - 1, i + o); s += k[q]; c++; } ahead[i] = s / c; }
    for (let i = 0; i < n; i++) this.line[i] = clamp(ahead[i] * 2400, -(this.hw[i] - 5), this.hw[i] - 5);
  }
  wrapS(s) { return this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length - 0.001); }
  // Fill `o` with interpolated frame data at arc length s.
  frame(s, o) {
    s = this.wrapS(s);
    const fi = s / STEP, i0 = Math.min(this.n - 1, Math.floor(fi)), i1 = this.idx(i0 + 1), f = this.closed || i0 < this.n - 1 ? fi - i0 : 0;
    const a = i0 * 3, b = i1 * 3, L = (arr, c) => arr[a + c] + (arr[b + c] - arr[a + c]) * f;
    o.p.set(L(this.p, 0), L(this.p, 1), L(this.p, 2));
    o.t.set(L(this.t, 0), L(this.t, 1), L(this.t, 2)).normalize();
    o.r.set(L(this.r, 0), L(this.r, 1), L(this.r, 2)).normalize();
    o.u.set(L(this.u, 0), L(this.u, 1), L(this.u, 2)).normalize();
    const S = (arr) => arr[i0] + (arr[i1] - arr[i0]) * f;
    o.hw = S(this.hw); o.k = S(this.k); o.bank = S(this.bank); o.bL = S(this.bL); o.bR = S(this.bR);
    o.line = S(this.line); o.branchOff = S(this.branchOff); o.zone = this.zone[f < 0.5 ? i0 : i1]; o.i = i0;
    return o;
  }
  point(s, x, h, out) { const f = this.frame(s, _F); return out.copy(f.p).addScaledVector(f.r, x).addScaledVector(f.u, h); }
  nearestIndex(x, y, z, from = 0, to = this.n) {
    let best = -1, bd = Infinity;
    for (let i = from; i < to; i++) { const k = i * 3, d = (this.p[k] - x) ** 2 + (this.p[k + 1] - y) ** 2 + (this.p[k + 2] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return [best, Math.sqrt(bd)];
  }
  // world point → (s, x) near index hint
  project(pos, hint, win = 40) {
    let best = hint, bd = Infinity;
    for (let o = -win; o <= win; o++) {
      const i = this.closed ? this.idx(hint + o) : clamp(hint + o, 0, this.n - 1), k = i * 3;
      const d = (this.p[k] - pos.x) ** 2 + (this.p[k + 1] - pos.y) ** 2 + (this.p[k + 2] - pos.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const k = best * 3;
    const dx = pos.x - this.p[k], dy = pos.y - this.p[k + 1], dz = pos.z - this.p[k + 2];
    const along = dx * this.t[k] + dy * this.t[k + 1] + dz * this.t[k + 2];
    const x = dx * this.r[k] + dy * this.r[k + 1] + dz * this.r[k + 2];
    return { s: this.wrapS(best * STEP + along), x };
  }
}
export const newFrame = () => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), hw: 0, k: 0, bank: 0, bL: 0, bR: 0, line: 0, branchOff: 0, zone: 0, i: 0 });
const _F = newFrame();

function linkFork(main, br) {
  const n = br.n, sep = new Float32Array(n), near = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = i * 3; const [j, d] = main.nearestIndex(br.p[k], br.p[k + 1], br.p[k + 2]); sep[i] = d; near[i] = j; }
  const thr = (i) => main.hw[near[i]] + br.hw[i] + 10;
  let dI = 0; while (dI < n - 1 && sep[dI] < thr(dI)) dI++;
  let mI = n - 1; while (mI > 0 && sep[mI] < thr(mI)) mI--;
  const tmpR = new THREE.Vector3();
  const widen = (i) => {
    const j = near[i], k = j * 3, b = i * 3;
    const o = (br.p[b] - main.p[k]) * main.r[k] + (br.p[b + 1] - main.p[k + 1]) * main.r[k + 1] + (br.p[b + 2] - main.p[k + 2]) * main.r[k + 2];
    for (let q = -2; q <= 2; q++) {
      const jj = main.idx(j + q);
      if (o >= 0) main.bR[jj] = Math.max(main.bR[jj], o + br.hw[i] - 1); else main.bL[jj] = Math.max(main.bL[jj], -o + br.hw[i] - 1);
      if (Math.abs(o) > Math.abs(main.branchOff[jj])) main.branchOff[jj] = o;
    }
  };
  for (let i = 0; i <= dI; i++) widen(i);
  for (let i = mI; i < n; i++) widen(i);
  void tmpR;
  const k = near[dI] * 3, b = dI * 3;
  const side = Math.sign((br.p[b] - main.p[k]) * main.r[k] + (br.p[b + 2] - main.p[k + 2]) * main.r[k + 2]) || 1;
  return {
    branch: br, side,
    mainForkS: near[0] * STEP, mainDecideS: near[dI] * STEP, branchDecideS: dI * STEP,
    branchMergeS: mI * STEP, mainMergeS: near[mI] * STEP, mainEndS: near[n - 1] * STEP,
  };
}

export const CIRCUITS = {
  veyra: { name: 'Veyra Run', type: 'Jungle • branching endurance', detail: 'The original canopy, lake and crystal-cave circuit.', open: false },
  coast: { name: 'Sunbreak Coast', type: 'Open coast • sweeping speed', detail: 'A broad shoreline loop with 110–170 m-wide racing space, long sweepers and an inland chicane.', open: true },
  highland: { name: 'Highland Crown', type: 'Mountain plateau • elevation', detail: 'A climbing figure of bends across wide highland terraces, with a fast summit descent.', open: true }
};
const COAST = [[-10,4,1380,65,'start'],[-90,5,1000,70,'river'],[-450,7,800,75,'ridge'],[-760,7,520,70,'ridge'],[-1120,4,340,70,'ridge'],[-1370,5,0,80,'ridge'],[-1370,9,-520,85,'ridge'],[-1060,16,-900,70,'ridge'],[-530,24,-1090,65,'ridge'],[-170,30,-900,55,'jungle'],[100,36,-630,55,'jungle'],[410,32,-820,60,'ridge'],[880,20,-680,75,'ridge'],[1210,10,-200,85,'ridge'],[1240,5,440,80,'river'],[940,5,1060,80,'river'],[430,4,1430,70,'start'],[100,4,1650,65,'start']];
const HIGHLAND = [[-10,4,1380,50,'start'],[-200,18,970,55,'ridge'],[-660,66,650,65,'ridge'],[-1010,125,240,65,'ridge'],[-1330,170,-220,60,'ridge'],[-1150,220,-650,55,'ridge'],[-760,230,-470,55,'ridge'],[-500,175,-730,50,'ridge'],[-300,150,-1200,60,'ridge'],[170,180,-1400,65,'ridge'],[680,240,-1150,70,'ridge'],[1120,210,-690,65,'ridge'],[1310,140,-170,65,'ridge'],[1000,95,190,60,'ridge'],[670,65,340,50,'jungle'],[930,40,690,55,'ridge'],[700,18,1130,65,'river'],[300,4,1590,55,'start']];
export function buildTrack(circuit = 'veyra') {
  if (circuit !== 'veyra' && CIRCUITS[circuit]) {
    const main = new Path('main', circuit === 'coast' ? COAST : HIGHLAND, true);
    main.forks = [];
    // Auxiliary decoration anchors remain available, but are not drivable branches.
    const lake = new Path('lake', LAKE, false), cave = new Path('cave', CAVE, false);
    return { main, lake, cave, paths: [main], forks: [], startS: 70, mainEq: (_p,s) => s, circuit, ...CIRCUITS[circuit] };
  }
  const main = new Path('main', MAIN, true);
  const lake = new Path('lake', LAKE, false);
  const cave = new Path('cave', CAVE, false);
  const forks = [linkFork(main, lake), linkFork(main, cave)];
  main.forks = forks;
  lake.fork = forks[0]; cave.fork = forks[1];
  const startS = 70; // finish line arc length on main
  // Progress along a branch mapped onto main arc length (for ranking + laps)
  const mainEq = (path, s) => {
    if (path === main) return s;
    const f = path.fork;
    const u = clamp((s - f.branchDecideS) / Math.max(1, f.branchMergeS - f.branchDecideS), 0, 1);
    return lerp(f.mainDecideS, f.mainMergeS, u);
  };
  return { main, lake, cave, paths: [main, lake, cave], forks, startS, mainEq, circuit: 'veyra', ...CIRCUITS.veyra };
}
