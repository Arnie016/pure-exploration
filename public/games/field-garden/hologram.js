import * as THREE from '../spacetime-lab/vendor/three.module.js';
// A holographic plate projected beside the apparatus: the exhibit's law, your live numbers,
// and the whole curve of the measured quantity against one slider, with a bright dot for "you are here".
// It rides on the camera, so it never collides with the scene geometry and survives Stage.clear().
const W = 1024, H = 720;
const cyan = '#8ff5e6', soft = 'rgba(143,245,230,.55)', faint = 'rgba(143,245,230,.18)', gold = '#ffd98a';

export class Hologram {
  constructor(stage, format) {
    this.stage = stage; this.format = format; this.visible = true; this.reduced = stage.reduced;
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
    this.root = new THREE.Group(); this.root.renderOrder = 10;
    const mat = new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, opacity: .96 });
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(1, H / W), mat); this.panel.renderOrder = 10;
    const scanMat = new THREE.MeshBasicMaterial({ color: 0xbffff6, transparent: true, opacity: .16, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.scan = new THREE.Mesh(new THREE.PlaneGeometry(1, .012), scanMat); this.scan.renderOrder = 11;
    // A projector beam: a soft cone from below, so the plate reads as cast light, not a sticker.
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x8ff5e6, transparent: true, opacity: .13, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const beamGeo = new THREE.BufferGeometry(); beamGeo.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.35, 0, .5, -.35, 0, 0, -.62, 0], 3));
    this.beam = new THREE.Mesh(beamGeo, beamMat); this.beam.renderOrder = 9;
    this.root.add(this.beam, this.panel, this.scan);
    this.root.position.z = -6;
    stage.scene.add(stage.camera); stage.camera.add(this.root);
    this.layout();
  }
  setVisible(v) { this.visible = v; this.root.visible = v; }
  layout() {
    const cam = this.stage.camera, width = cam.right - cam.left, height = cam.top - cam.bottom, aspect = width / height;
    this.wide = aspect >= 1.25;
    // Wide: upper-left of the stage, clear of the action buttons. Narrow: across the top.
    const w = this.wide ? Math.min(4.1, width * .27) : Math.min(width * .7, 4);
    this.root.scale.setScalar(w);
    this.baseY = cam.top - w * (H / W) / 2 - (this.wide ? .3 : 1.2);
    this.baseX = this.wide ? cam.left + 1.45 + w / 2 : .35;
    // Keep clear of the DOM action buttons when they sit beside the plate (embedded layouts).
    const avoid = this.avoid?.(), el = this.stage.container;
    if (this.wide && avoid && el.clientWidth) {
      const ppu = el.clientHeight / height, top = (cam.top - (this.baseY + w * (H / W) / 2)) * ppu, bottom = top + w * (H / W) * ppu;
      if (avoid.top < bottom && avoid.bottom > top) this.baseX = Math.max(this.baseX, cam.left + (avoid.right + 16) / ppu + w / 2);
    }
    this.beam.visible = this.wide;
    this.root.position.set(this.baseX, this.baseY, -6);
  }
  frame(now) {
    if (!this.visible) return;
    const t = now / 1000;
    if (!this.reduced && this.stage.motion) {
      this.root.position.y = this.baseY + Math.sin(t * 1.3) * .03;
      this.panel.material.opacity = .9 + Math.sin(t * 23) * .02 + (Math.random() < .01 ? -.25 : 0);
      this.scan.position.y = (H / W) / 2 - ((t * .22) % 1) * (H / W);
    }
  }
  /** Redraw the plate. info: { topic, values, result, axis, curve, exponent, powerText } */
  draw(info) {
    const { topic, result, axis, curve, powerLine } = info, ctx = this.ctx, f = this.format;
    ctx.clearRect(0, 0, W, H);
    // Glass: dark teal, rounded, with an inner glow and corner brackets.
    const r = 34; ctx.save(); ctx.beginPath(); ctx.roundRect(8, 8, W - 16, H - 16, r);
    const glass = ctx.createLinearGradient(0, 0, 0, H); glass.addColorStop(0, 'rgba(8,46,48,.9)'); glass.addColorStop(1, 'rgba(10,30,36,.93)');
    ctx.fillStyle = glass; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = soft; ctx.shadowColor = cyan; ctx.shadowBlur = 24; ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalAlpha = .07; ctx.fillStyle = cyan; for (let y = 14; y < H - 14; y += 6) ctx.fillRect(14, y, W - 28, 1.5); ctx.restore();
    ctx.strokeStyle = cyan; ctx.lineWidth = 4;
    for (const [x, y, dx, dy] of [[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]]) { ctx.beginPath(); ctx.moveTo(x, y + dy * 46); ctx.lineTo(x, y); ctx.lineTo(x + dx * 46, y); ctx.stroke(); }
    const glow = (fn, blur = 16) => { ctx.save(); ctx.shadowColor = cyan; ctx.shadowBlur = blur; fn(); ctx.restore(); };
    ctx.textBaseline = 'alphabetic';
    glow(() => { ctx.fillStyle = soft; ctx.font = '600 30px "EB Garamond", Georgia, serif'; ctx.fillText(`HOLOGRAPHIC PLATE · ${topic.subject.toUpperCase()}`, 64, 76); }, 6);
    glow(() => { ctx.fillStyle = '#e9fffb'; ctx.font = 'italic 64px "IM Fell English", Georgia, serif'; fitText(ctx, topic.equation, 64, 150, W - 128); });
    glow(() => { ctx.fillStyle = gold; ctx.font = '600 46px "EB Garamond", Georgia, serif'; fitText(ctx, `${topic.metric} = ${f(result.value)} ${topic.unit}`, 64, 212, W - 128); }, 10);
    // Graph of the metric against the chosen slider.
    const gx = 150, gy = 250, gw = W - 210, gh = H - 400;
    const pts = curve.filter(p => p.y !== null);
    if (pts.length > 1) {
      let lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y));
      // Near an asymptote (a lens at its focus) a few huge values would flatten the curve: frame the middle 90%.
      const ys = pts.map(p => p.y).sort((a, b) => a - b), q = k => ys[Math.min(ys.length - 1, Math.max(0, Math.round(k * (ys.length - 1))))];
      if (hi - lo > 12 * (q(.95) - q(.05)) && q(.95) > q(.05)) { lo = q(.05); hi = q(.95); }
      if (Math.abs(hi - lo) < 1e-12) { lo -= 1; hi += 1; }
      const pad = (hi - lo) * .08; lo -= pad; hi += pad;
      const xMin = axis.min, xMax = axis.max;
      const X = x => gx + (x - xMin) / (xMax - xMin) * gw, Y = y => gy + gh - (y - lo) / (hi - lo) * gh;
      ctx.strokeStyle = faint; ctx.lineWidth = 1.5;
      for (let i = 0; i <= 4; i++) { const yy = gy + gh * i / 4; ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx + gw, yy); ctx.stroke(); const xx = gx + gw * i / 4; ctx.beginPath(); ctx.moveTo(xx, gy); ctx.lineTo(xx, gy + gh); ctx.stroke(); }
      if (lo < 0 && hi > 0) { ctx.strokeStyle = soft; ctx.beginPath(); ctx.moveTo(gx, Y(0)); ctx.lineTo(gx + gw, Y(0)); ctx.stroke(); }
      ctx.fillStyle = soft; ctx.font = '30px "EB Garamond", Georgia, serif';
      ctx.textAlign = 'right'; ctx.fillText(f(hi - pad), gx - 12, gy + 8); ctx.fillText(f(lo + pad), gx - 12, gy + gh); ctx.textAlign = 'left';
      ctx.fillText(`${f(xMin)} ${axis.unit}`, gx, gy + gh + 40); ctx.textAlign = 'right'; ctx.fillText(`${f(xMax)} ${axis.unit}`, gx + gw, gy + gh + 40); ctx.textAlign = 'center';
      ctx.fillStyle = '#d7fff8'; ctx.fillText(`${axis.label} →`, gx + gw / 2, gy + gh + 40); ctx.textAlign = 'left';
      glow(() => { ctx.strokeStyle = cyan; ctx.lineWidth = 5; ctx.beginPath(); let pen = false; for (const p of curve) { if (p.y === null || p.y < lo - (hi - lo) || p.y > hi + (hi - lo)) { pen = false; continue; } const px = X(p.x), py = Math.max(gy - 10, Math.min(gy + gh + 10, Y(p.y))); pen ? ctx.lineTo(px, py) : ctx.moveTo(px, py); pen = true; } ctx.stroke(); }, 18);
      const cx = info.values[axis.key], cy = result.value;
      if (Number.isFinite(cy) && cy >= lo && cy <= hi) {
        glow(() => { ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(X(cx), Y(cy), 16, 0, Math.PI * 2); ctx.fill(); }, 30);
        ctx.strokeStyle = 'rgba(255,217,138,.45)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(cx), gy + gh); ctx.lineTo(X(cx), Y(cy)); ctx.lineTo(gx, Y(cy)); ctx.stroke(); ctx.setLineDash([]);
      }
    } else { ctx.fillStyle = soft; ctx.font = '28px "EB Garamond", Georgia, serif'; ctx.fillText('This quantity has no finite curve here.', gx, gy + 60); }
    glow(() => { ctx.fillStyle = '#e9fffb'; ctx.font = 'italic 38px "EB Garamond", Georgia, serif'; fitText(ctx, powerLine, 64, H - 46, W - 128); }, 8);
    this.texture.needsUpdate = true;
  }
}
function fitText(ctx, text, x, y, max) {
  let size = parseFloat(ctx.font.match(/(\d+)px/)[1]);
  while (ctx.measureText(text).width > max && size > 14) { size -= 2; ctx.font = ctx.font.replace(/\d+px/, `${size}px`); }
  ctx.fillText(text, x, y);
}
