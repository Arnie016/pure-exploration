// MINIMAP — 2D circuit plan in the corner, north-up, only while the race is live. Main line bright, branches dim,
// zone tints, checkpoint ticks with the next one ringed, rivals in their livery glow, the player as an arrow.
const ZCOL = ['#e8d9b0', '#c9b48a', '#7fd0ff', '#8fd87a', '#c08a6a', '#b48cff', '#9fb4c8', '#6fc8d8'];
const S = 384;   // base raster (px); scaled to the element
export class Minimap {
  constructor(el) {
    this.el = el; this.cv = document.createElement('canvas'); el.appendChild(this.cv); this.g = this.cv.getContext('2d');
    this.base = document.createElement('canvas'); this.track = null; this.gates = null;
  }
  map(P, i) { const B = this.box, k = (S - 36) / Math.max(B.w, B.h), ox = (S - B.w * k) / 2, oy = (S - B.h * k) / 2; return [ox + (P.p[i * 3] - B.x0) * k, oy + (P.p[i * 3 + 2] - B.z0) * k]; }
  idx(P, s) { return Math.min(P.n - 1, Math.max(0, Math.round(s / 2))); }
  build(track, gates) {
    this.track = track; this.gates = gates; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const P of track.paths) for (let i = 0; i < P.n; i++) { const x = P.p[i * 3], z = P.p[i * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    this.box = { x0, z0, w: x1 - x0, h: z1 - z0 };
    const b = this.base; b.width = b.height = S; const g = b.getContext('2d');
    g.lineCap = g.lineJoin = 'round';
    const stroke = (P, w, col, alpha = 1) => { g.globalAlpha = alpha; g.lineWidth = w; for (let i = 0; i < P.n - 1; i += 2) { const [ax, ay] = this.map(P, i), [bx, by] = this.map(P, Math.min(P.n - 1, i + 2)); g.strokeStyle = col || ZCOL[P.zone[i]] || '#ddd'; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); } g.globalAlpha = 1; };
    for (const P of track.paths) stroke(P, P === track.main ? 10 : 7, 'rgba(0,0,0,.6)');
    for (const P of track.paths) if (P !== track.main) stroke(P, 3.5, null, 0.5);
    stroke(track.main, 4.5);
    for (const gt of gates || []) { const [x, y] = this.map(track.main, this.idx(track.main, gt.s)); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    const [sx, sy] = this.map(track.main, this.idx(track.main, track.startS || 0));
    g.fillStyle = '#fff'; g.fillRect(sx - 6, sy - 2, 12, 4);
  }
  update(track, racers, player, gates, next) {
    this.el.classList.toggle('on', !!player); if (!player) return;
    if (track !== this.track || gates !== this.gates) this.build(track, gates);
    const dpr = Math.min(2, devicePixelRatio || 1), W = (this.el.clientWidth * dpr) | 0; if (!W) return;
    if (this.cv.width !== W) this.cv.width = this.cv.height = W;
    const g = this.g, k = W / S; g.clearRect(0, 0, W, W); g.drawImage(this.base, 0, 0, W, W);
    const at = (r) => this.map(r.path, this.idx(r.path, r.s)).map((v) => v * k);
    const gate = gates?.[next];
    if (gate) { const [gx, gy] = this.map(track.main, this.idx(track.main, gate.s)).map((v) => v * k); g.strokeStyle = '#ffcf7a'; g.lineWidth = 1.6 * dpr; g.beginPath(); g.arc(gx, gy, 5.5 * dpr, 0, 7); g.stroke(); }
    for (const r of racers) if (r !== player && r.active && r.path) {
      const [x, y] = at(r), c = r.livery?.glow || [1, 0.5, 0.3];
      g.fillStyle = r.wrecked > 0 ? '#555' : `rgb(${(c[0] * 255) | 0},${(c[1] * 255) | 0},${(c[2] * 255) | 0})`; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = dpr;
      g.beginPath(); g.arc(x, y, 2.6 * dpr, 0, 7); g.fill(); g.stroke();
    }
    const [px, py] = at(player), a = Math.atan2(player.fwd.z, player.fwd.x), u = dpr * 1.15;
    g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 1.4 * dpr;
    g.beginPath(); g.moveTo(8 * u, 0); g.lineTo(-5 * u, 4.5 * u); g.lineTo(-2.5 * u, 0); g.lineTo(-5 * u, -4.5 * u); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
}
