// ASCII / frontier-design DOM interface: boot log, title, menus, story transmissions,
// cinematic callouts, pause, results. No racing HUD.
const L = {
  E: ['███████╗', '██╔════╝', '█████╗  ', '██╔══╝  ', '███████╗', '╚══════╝'],
  M: ['███╗   ███╗', '████╗ ████║', '██╔████╔██║', '██║╚██╔╝██║', '██║ ╚═╝ ██║', '╚═╝     ╚═╝'],
  B: ['██████╗ ', '██╔══██╗', '██████╔╝', '██╔══██╗', '██████╔╝', '╚═════╝ '],
  R: ['██████╗ ', '██╔══██╗', '██████╔╝', '██╔══██╗', '██║  ██║', '╚═╝  ╚═╝'],
  W: ['██╗    ██╗', '██║    ██║', '██║ █╗ ██║', '██║███╗██║', '╚███╔███╔╝', ' ╚══╝╚══╝ '],
  A: [' █████╗ ', '██╔══██╗', '███████║', '██╔══██║', '██║  ██║', '╚═╝  ╚═╝'],
  K: ['██╗  ██╗', '██║ ██╔╝', '█████╔╝ ', '██╔═██╗ ', '██║  ██╗', '╚═╝  ╚═╝'],
};
export const LOGO = 'RIFT';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const GLYPHS = '░▒▓█<>/\\|=+*#%@01';

export function decode(node, text, dur = 500) {
  const start = performance.now(); node.textContent = text;
  const tick = () => {
    const k = Math.min(1, (performance.now() - start) / dur);
    const n = Math.floor(text.length * k);
    node.textContent = text.slice(0, n) + text.slice(n).replace(/[^\s]/g, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
    if (k < 1) requestAnimationFrame(tick); else node.textContent = text;
  };
  tick();
}

export class UI {
  constructor(audio) {
    this.audio = audio; this.stack = []; this.active = null; this.root = $('#ui'); this.onKey = null;
    this.callEl = $('#callout'); this.subEl = $('#subtitle');
    $('#logo').textContent = LOGO; $('#logo-small').textContent = 'RIFT';
    window.addEventListener('keydown', (e) => this.key(e));
    this.clock();
  }
  clock() {
    const t = $('#telemetry');
    const loop = () => {
      const d = new Date(); const h = String((d.getHours() + 7) % 24).padStart(2, '0');
      t.textContent = `VEYRA IV // LOCAL ${h}:${String(d.getMinutes()).padStart(2, '0')} // RING-TIDE 0.${(d.getSeconds() * 17) % 100} // SIG ▮▮▮▯`;
      setTimeout(loop, 1000);
    };
    loop();
  }
  bootLog(line, pct) {
    const steps = ['Preparing the course', 'Loading the landscape', 'Setting the sky', 'Preparing your racer', 'Ready to race'];
    $('#bootlog').textContent = steps[Math.min(4, Math.floor(pct * 4))];
    $('#bootbar').textContent = Math.round(pct * 100) + '%';
  }
  hideAll() { for (const s of document.querySelectorAll('.screen')) s.classList.remove('on'); this.active = null; $('#telemetry').style.display = 'none'; }
  show(id) { this.hideAll(); this.callEl.replaceChildren(); $('#feed').replaceChildren(); clearTimeout(this._subT); this.subEl.classList.remove('on'); this.subEl.textContent = ''; const s = $('#' + id); s.classList.add('on'); this.active = s; $('#telemetry').style.display = s.classList.contains('menuish') ? '' : 'none'; this.focusFirst(); }
  focusFirst() { if (!this.active) return; const items = [...this.active.querySelectorAll('.item:not(.locked)')]; items.forEach((i) => i.classList.remove('sel')); if (items[0]) { items[0].classList.add('sel'); items[0]._select?.(); } }
  items() { return this.active ? [...this.active.querySelectorAll('.item:not(.locked)')] : []; }
  key(e) {
    if (e.target.closest?.('#friends-panel')) return;
    if (this.onKey && this.onKey(e)) { e.stopImmediatePropagation(); return; }
    if (!this.active) return;
    if(e.target.tagName==='BUTTON'&&(e.code==='Enter'||e.code==='Space'))return;
    const items = this.items(); if (!items.length) return;
    let i = items.findIndex((x) => x.classList.contains('sel'));
    const sel = (j) => { items.forEach((x) => x.classList.remove('sel')); const target=items[(j + items.length) % items.length]; target.classList.add('sel'); target._select?.(); if(target.tagName==='BUTTON')target.focus(); this.audio.ui('select'); };
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { sel(i + 1); e.preventDefault(); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') { sel(i - 1); e.preventDefault(); }
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { if(this.active.id==='main')sel(i-1);else items[i]?._cycle?.(-1); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { if(this.active.id==='main')sel(i+1);else items[i]?._cycle?.(1); }
    else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); items[i]?._act?.(); }
    else if (e.code === 'Escape' || e.code === 'Backspace') { const b = this.active.querySelector('[data-back]'); if (b) { e.preventDefault(); b._act?.(); } }
  }
  // build a menu inside a container: items [{label, desc, act, options, get, set, back, locked}]
  menu(container, items) {
    container.innerHTML = '';
    items.forEach((it, idx) => {
      const row = el('div', 'item' + (it.locked ? ' locked' : '') + (it.primary ? ' primary' : ''));
      if (it.back) row.dataset.back = '1';
      row.setAttribute('role', 'button'); row.tabIndex = it.locked ? -1 : 0;
      row.setAttribute('aria-label', it.label); if (it.locked) row.setAttribute('aria-disabled', 'true');
      row.addEventListener('focus', () => { this.items().forEach(x => x.classList.remove('sel')); row.classList.add('sel'); row._select?.(); });
      const lab = el('span', 'lab', `<span class="caret">▸</span> ${it.label}`); row.appendChild(lab);
      const val = el('span', 'val'); row.appendChild(val);
      if (it.desc) row.appendChild(el('span', 'desc', it.desc));
      const refresh = () => { if (it.options) val.innerHTML = `◂ <b>${it.options[it.get()]}</b> ▸`; else if (it.right) val.textContent = it.right(); };
      refresh();
      row._select = it.select;
      row._act = () => { if (it.locked) return; this.audio.ui(it.back?'back':'confirm'); if (it.options && !it.act) row._cycle(1); else it.act?.(); };
      row._cycle = (d) => { if (!it.options) return; const n = it.options.length; it.set((it.get() + d + n) % n); refresh(); this.audio.ui('select'); };
      row.addEventListener('mousemove', () => { if (row.classList.contains('sel')) return; this.items().forEach((x) => x.classList.remove('sel')); row.classList.add('sel'); row._select?.(); });
      row.addEventListener('click', (ev) => { const r = row.getBoundingClientRect(); if (it.options && ev.clientX > r.left + r.width * 0.55) row._cycle(ev.clientX > r.left + r.width * 0.8 ? 1 : -1); else row._act(); });
      container.appendChild(row);
      void idx;
    });
    if (container.closest('.screen') === this.active) this.focusFirst();
  }
  cards(container, items) {
    container.replaceChildren();
    for(const it of items){const row=el('button','item deck-card');row.type='button';row.innerHTML=`<img class="card-image" src="${it.image}" alt="" loading="lazy"><span class="card-kicker">${it.kicker}</span><strong>${it.label}</strong><span class="card-copy">${it.desc}</span><span class="card-action">${it.cta} ↗</span>`;row._act=()=>{this.audio.ui('confirm');it.act();};row.onclick=row._act;const select=()=>{if(row.classList.contains('sel'))return;this.items().forEach(x=>x.classList.remove('sel'));row.classList.add('sel');this.audio.ui('select');};row.onfocus=select;row.onpointerenter=select;container.append(row);}
    this.focusFirst();
  }
  callout(text, kind = '', dur = 1.4) {
    if (this.active && this.active.classList.contains('menuish')) return;   // attract-race callouts never cover menus
    const c = el('div', 'call ' + kind); c.textContent = text; this.callEl.appendChild(c);
    decode(c, text, 260);
    setTimeout(() => c.classList.add('out'), dur * 1000); setTimeout(() => c.remove(), dur * 1000 + 600);
  }
  feed(text, kind = '') {
    const f = document.getElementById('feed'), e = el('div', 'fd ' + kind); e.textContent = text; f.prepend(e);
    while (f.children.length > 4) f.removeChild(f.lastChild);
    setTimeout(() => e.classList.add('out'), 3600); setTimeout(() => e.remove(), 4300);
  }
  subtitle(text, dur = 3) {
    const s = this.subEl; s.textContent = ''; s.classList.add('on'); decode(s, text, 400);
    clearTimeout(this._subT); this._subT = setTimeout(() => s.classList.remove('on'), dur * 1000);
  }
  // story transmission: typewriter lines, Enter to advance
  transmission(header, speaker, lines, done) {
    this.show('transmission');
    $('#tx-head').textContent = header; $('#tx-speaker').textContent = speaker;
    const body = $('#tx-body'); body.innerHTML = '';
    let i = 0, typing = null;
    const next = () => {
      if (typing) { clearInterval(typing.iv); typing.node.textContent = typing.text; typing = null; return; }
      if (i >= lines.length) { this.onKey = null; done(); return; }
      const line = lines[i++], node = el('p', 'txl'); body.appendChild(node);
      let k = 0; typing = { node, text: line, iv: setInterval(() => { k += 2; node.textContent = line.slice(0, k) + (k < line.length ? '▌' : ''); if (k % 6 === 0) this.audio.blip(300 + Math.random() * 200, 0.015, 'square', 0.012); if (k >= line.length) { clearInterval(typing.iv); typing = null; } }, 18) };
    };
    this.onKey = (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); next(); return true; } if (e.code === 'Escape') { e.preventDefault(); if (typing) { clearInterval(typing.iv); typing = null; } this.onKey = null; $('#transmission').onclick = null; done(); return true; } return true; };
    $('#transmission').onclick = () => next();
    next();
  }
  results(rows, title, sub, items, head = ['POS', 'PILOT', 'TIME', 'BEST LAP', 'TKDN']) {
    this.show('results');
    $('#res-title').textContent = title; $('#res-sub').textContent = sub;
    const t = $('#res-table');
    t.innerHTML = `<div class="rrow hd">${head.map((h) => `<span>${h}</span>`).join('')}</div>` +
      rows.map((r) => `<div class="rrow${r.player ? ' me' : ''}"><span>${String(r.pos).padStart(2, '0')}</span><span>${r.name}</span><span>${r.time}</span><span>${r.best}</span><span>${r.td}</span></div>`).join('');
    this.menu($('#res-menu'), items);
    this.focusFirst();
  }
}

export const fmtTime = (t) => { if (!isFinite(t)) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };
