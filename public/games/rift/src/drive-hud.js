// DRIVE HUD — a quiet strip under the craft: throttle / brake bars, steering tick, energy cells with earned-energy pips,
// OVERDRIVE READY, DRAFT and HEAT tags. Practice modes (no rivals, trial, workshop) show it larger and brighter.
export class DriveHud {
  constructor(el) {
    this.el = el; if (!el) return;
    el.innerHTML = '<div class="dh-bar dh-brk"><i></i><b>BRK</b></div><div class="dh-mid"><div class="dh-cells"></div><div class="dh-steer"><i></i></div><div class="dh-tags"><span class="dh-ready">OVERDRIVE READY · SPACE</span><span class="dh-draft">DRAFT</span><span class="dh-heat">HEAT</span></div><div class="dh-pips"></div></div><div class="dh-bar dh-thr"><i></i><b>THR</b></div>';
    const q = (c) => el.querySelector(c);
    this.thr = q('.dh-thr i'); this.brk = q('.dh-brk i'); this.steer = q('.dh-steer i'); this.cellsEl = q('.dh-cells'); this.pips = q('.dh-pips');
    this.readyEl = q('.dh-ready'); this.draftEl = q('.dh-draft'); this.heatEl = q('.dh-heat');
    this.cells = []; for (let k = 0; k < 10; k++) { const c = document.createElement('i'); this.cellsEl.appendChild(c); this.cells.push(c); }
    this.last = '';
  }
  pip(why) {
    if (!this.el) return;
    const p = document.createElement('span'); p.textContent = '+' + why; this.pips.appendChild(p);
    setTimeout(() => p.remove(), 900);
    this.cellsEl.classList.remove('gain'); void this.cellsEl.offsetWidth; this.cellsEl.classList.add('gain');
  }
  ready() { if (this.el) { this.readyEl.classList.remove('flash'); void this.readyEl.offsetWidth; this.readyEl.classList.add('flash'); } }
  update(p, practice) {
    if (!this.el) return;
    const on = !!p && !(p.wrecked > 0);
    this.el.classList.toggle('on', on); this.el.classList.toggle('practice', !!practice);
    if (!on) return;
    const inp = p.input;
    this.thr.style.transform = `scaleY(${inp.throttle.toFixed(2)})`;
    this.brk.style.transform = `scaleY(${(inp.brake || 0).toFixed(2)})`;
    this.steer.style.transform = `translateX(${(inp.steer * 50).toFixed(1)}%)`;
    const e = p.energy, over = p.overT > 0;
    for (let k = 0; k < 10; k++) { const lit = Math.max(0, Math.min(1, e * 10 - k)); this.cells[k].style.opacity = (0.15 + 0.85 * lit).toFixed(2); }
    const state = (over ? 'O' : e > 0.985 ? 'R' : '') + (p.boosting ? 'B' : '') + ((p.draft || 0) > 0.2 ? 'D' : '') + ((p.heat || 0) > 0.7 ? 'H' : '');
    if (state !== this.last) {
      this.last = state;
      this.cellsEl.classList.toggle('over', over); this.cellsEl.classList.toggle('boost', state.includes('B'));
      this.readyEl.classList.toggle('show', state.includes('R'));
      this.draftEl.classList.toggle('show', state.includes('D'));
      this.heatEl.classList.toggle('show', state.includes('H'));
    }
  }
}
