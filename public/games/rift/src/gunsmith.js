// GUNSMITH — the hangar's parts / paint / tune bench. Craft in the middle, slot callouts with leader lines to the
// real part on the model, a bottom tray of cards with mini 3D renders. Click a card to try it on, drag it onto the
// craft (or press Fit) to fit it; unowned parts ask before spending Scrap.
import * as THREE from '../vendor/three.module.js';
import { snapshot } from './mini-render.js';

const SLOT_SHORT = { thrusters: 'TURBINES', intake: 'INTAKE', vanes: 'VANES', cells: 'CELLS', plating: 'PLATING' };
const SLOT_VIEW = {   // thumbnail framing per slot (model space, nose toward −z)
  thrusters: { dist: 4.6, yaw: 0.7, pitch: 0.28 }, intake: { dist: 4.6, yaw: Math.PI - 0.75, pitch: 0.22 },
  vanes: { dist: 4.4, yaw: 0.95, pitch: 0.42 }, cells: { dist: 4.4, yaw: 0.35, pitch: 0.95 }, plating: { dist: 7, yaw: Math.PI / 2 + 0.35, pitch: 0.12 },
};
const pips = (t) => '◆'.repeat(t + 1) + '◇'.repeat(2 - t);
const _v = new THREE.Vector3();

export function createGunsmith(ctx) {
  const { section, audio } = ctx, $ = (s) => section.querySelector(s);
  const tray = $('#hg-tray'), panel = $('#hg-parts'), calls = $('#hg-callouts'), svg = $('#hg-leaders'), tabs = $('#hg-tabs');
  const st = { tab: 'parts', slot: 'thrusters', sel: null, anim: null, drag: null };
  const thumbs = new Map();
  let thumbModel = null, thumbLivery = null;

  // ---------- thumbnails: the real craft wearing that one part, framed on the slot ----------
  function thumb(slot, id) {
    const L = ctx.livery(), key = `${L.name}|${slot}|${id}`;
    if (thumbs.has(key)) return thumbs.get(key);
    if (!thumbModel || thumbLivery !== L) { thumbModel = ctx.buildModel(L); thumbLivery = L; }
    const eq = { ...ctx.stockEquip, [slot]: id };
    ctx.fitKit(thumbModel, eq, ctx.tierOf, L);
    const p = ctx.slotPoint(slot), V = SLOT_VIEW[slot];
    const url = snapshot(thumbModel.group, { w: 240, h: 150, target: p, ...V });
    thumbs.set(key, url); return url;
  }

  // ---------- callouts + leader lines (parts tab) ----------
  const callEls = {};
  for (const slot of Object.keys(ctx.SLOTS)) {
    const b = document.createElement('button'); b.className = 'gs-call'; b.dataset.slot = slot; calls.appendChild(b); callEls[slot] = b;
  }
  function labelCalls() {
    const G = ctx.garage();
    for (const [slot, b] of Object.entries(callEls)) { const p = ctx.PART[G.equip[slot]]; b.innerHTML = `<b>${pips(p.tier)}</b>${SLOT_SHORT[slot]}<small>${p.name}</small>`; b.classList.toggle('on', slot === st.slot); }
  }
  // labels sit in two columns beside the craft, stacked without overlap; lines run to the real part
  function placeCalls() {
    const H = ctx.hangar(); if (!H || st.tab !== 'parts' || innerWidth < 760) { svg.innerHTML = ''; return; }
    const W = innerWidth, Hh = innerHeight, pts = [];
    H.model.group.updateMatrixWorld();
    for (const [slot, b] of Object.entries(callEls)) {
      _v.set(...ctx.slotPoint(slot)); H.model.group.localToWorld(_v); _v.project(H.camera);
      const px = (_v.x * 0.5 + 0.5) * W, py = (-_v.y * 0.5 + 0.5) * Hh; b.dataset.px = px; b.dataset.py = py;
      pts.push({ slot, b, px, py });
    }
    const mid = pts.reduce((a, p) => a + p.px, 0) / pts.length, top = 250, bot = Hh - 280;
    for (const side of [-1, 1]) {
      const list = pts.filter((p) => (side < 0 ? p.px < mid : p.px >= mid)).sort((a, b) => a.py - b.py); if (!list.length) continue;
      const x = side < 0 ? Math.max(110, Math.min(...list.map((p) => p.px)) - 150) : Math.min(W - 460, Math.max(...list.map((p) => p.px)) + 150);
      let y = top; for (const p of list) { p.ly = Math.max(y, Math.min(bot, p.py)); y = p.ly + 54; p.lx = x; }
      const over = list[list.length - 1].ly - bot; if (over > 0) for (const p of list) p.ly -= over;
    }
    let lines = '';
    for (const p of pts) {
      p.b.style.left = p.lx + 'px'; p.b.style.top = p.ly + 'px';
      const on = p.slot === st.slot;
      lines += `<line x1="${p.px.toFixed(1)}" y1="${p.py.toFixed(1)}" x2="${p.lx.toFixed(1)}" y2="${p.ly.toFixed(1)}" class="${on ? 'on' : ''}"/><circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${on ? 6 : 3.5}" class="${on ? 'on' : ''}"/>`;
    }
    svg.innerHTML = lines;
  }

  // ---------- tray ----------
  function renderTray() {
    const G = ctx.garage();
    if (st.tab === 'parts') {
      const list = ctx.PARTS.filter((p) => p.slot === st.slot);
      tray.innerHTML = `<div class="gs-tray-head"><span>${ctx.SLOTS[st.slot].label.toUpperCase()}</span><small>CLICK TO TRY ON · DRAG ONTO THE CRAFT TO FIT</small></div><div class="gs-cards">${list.map((p) => {
        const own = G.owned.includes(p.id), on = G.equip[p.slot] === p.id;
        return `<button class="gs-card ${p.id === st.sel ? 'sel' : ''} ${on ? 'on' : ''} ${own ? 'own' : 'locked'}" data-part="${p.id}"><img alt="" data-thumb="${p.id}"><i>${pips(p.tier)}</i><b>${p.name}</b><small>${on ? 'FITTED' : own ? 'IN INVENTORY' : p.cost + ' SCRAP'}</small></button>`; }).join('')}</div>`;
      // thumbnails render after layout so the tray appears instantly
      requestAnimationFrame(() => { for (const img of tray.querySelectorAll('img[data-thumb]')) { const id = img.dataset.thumb; try { img.src = thumb(st.slot, id); } catch (e) { console.warn('thumb', e); } } });
    } else if (st.tab === 'paint') {
      const cur = ctx.hangar()?.paint ?? 0, eq = ctx.paintEquipped();
      tray.innerHTML = `<div class="gs-tray-head"><span>PAINT</span><small>CLICK TO PREVIEW · FIT TO FLY IT</small></div><div class="gs-cards">${ctx.liveries.map((L, i) => `<button class="gs-card gs-paint ${i === cur ? 'sel' : ''} ${i === eq ? 'on' : ''}" data-paint="${i}"><span class="gs-sw"><em style="background:${L.base}"></em><em style="background:${L.stripe}"></em><em style="background:${L.accent}"></em></span><b>${L.name}</b><small>${i === eq ? 'EQUIPPED' : 'LIVERY ' + (i + 1)}</small></button>`).join('')}</div>`;
    } else tray.innerHTML = '';
  }

  // ---------- inspect panel ----------
  function renderPanel() {
    const G = ctx.garage();
    if (st.tab === 'paint') {
      const H = ctx.hangar(), i = H?.paint ?? 0, L = ctx.liveries[i], eq = ctx.paintEquipped() === i;
      panel.innerHTML = `<div class="pb-head"><span>PAINT BAY</span><b>${G.scrap} SCRAP</b></div><div class="pb-inspect"><b>${L.name}</b><p>Base, stripe and accent carry into every race. Rivals swap to keep the grid distinct.</p><div class="pb-act">${eq ? '<span>EQUIPPED</span>' : '<button data-act="paint">Fit paint</button>'}</div></div>`;
      return;
    }
    const cur = ctx.PART[G.equip[st.slot]], sel = ctx.PART[st.sel] || cur;
    const a = ctx.statsOf(ctx.partHandling(ctx.HANDLING, G)), b = ctx.statsOf(ctx.partHandling(ctx.HANDLING, G, sel));
    const own = G.owned.includes(sel.id), on = G.equip[sel.slot] === sel.id;
    panel.innerHTML = `<div class="pb-head"><span>PARTS BAY</span><b>${G.scrap} SCRAP</b></div>
      <div class="pb-slots">${Object.entries(ctx.SLOTS).map(([k, v]) => `<button data-slot="${k}" class="${k === st.slot ? 'on' : ''}">${v.label}<small>${pips(ctx.PART[G.equip[k]].tier)} ${ctx.PART[G.equip[k]].name}</small></button>`).join('')}</div>
      <div class="pb-inspect"><b>${sel.name}</b> <i class="pb-tier">${pips(sel.tier)}</i><p>${sel.desc || 'Factory part. Reliable, nothing more.'} ${ctx.SLOTS[sel.slot].note}</p>
      ${a.map(([n, v], i) => { const d = b[i][1] - v; return `<div class="pb-stat"><span>${n}</span><em><i style="width:${Math.min(v, b[i][1])}%"></i>${d ? `<u class="${d > 0 ? 'up' : 'dn'}" style="left:${Math.min(v, b[i][1])}%;width:${Math.abs(d)}%"></u>` : ''}</em><small class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '+' + d : d || ''}</small></div>`; }).join('')}
      <div class="pb-act">${on ? '<span>FITTED</span>' : own ? '<button data-act="fit">Fit part</button>' : `<button data-act="buy" ${G.scrap < sel.cost ? 'disabled' : ''}>Buy &amp; fit · ${sel.cost}</button>`}${own && sel.tier && !on ? `<button data-act="sell" class="ghost">Sell · ${sel.cost >> 1}</button>` : ''}</div>
      ${!own && G.scrap < sel.cost ? `<p class="pb-need">Need ${sel.cost - G.scrap} more Scrap — earn it in races, tournaments and overtakes.</p>` : ''}</div>`;
  }

  // ---------- actions ----------
  function tryOn(id, dragging = false) {
    st.sel = id; const G = ctx.garage(); ctx.setTry(G.equip[st.slot] === id ? null : id); ctx.focusSlot(st.slot); audio.blip(1300, 0.03, 'square', 0.03);
    if (dragging) { for (const c of tray.querySelectorAll('.gs-card')) c.classList.toggle('sel', c.dataset.part === id); labelCalls(); renderPanel(); } else refresh();
  }
  function selectSlot(slot) { st.slot = slot; st.sel = null; ctx.setTry(null); ctx.focusSlot(slot); refresh(); audio.blip(1000, 0.03, 'square', 0.03); }
  function fit(id) {
    const G = ctx.garage(), p = ctx.PART[id]; if (!p) return;
    if (!G.owned.includes(id)) { confirmBuy(p); return; }
    G.equip[p.slot] = id; ctx.save(); ctx.setTry(null); st.sel = id;
    ctx.service(`Fitting ${p.name}`, p.slot); st.anim = { slot: p.slot, t: 0 }; audio.mechanism('setup');
    refresh();
  }
  function confirmBuy(p) {
    const G = ctx.garage();
    if (G.scrap < p.cost) { audio.ui?.('error'); flash(`Need ${p.cost - G.scrap} more Scrap`); return; }
    const dlg = document.createElement('div'); dlg.className = 'gs-confirm';
    dlg.innerHTML = `<div><small>BUY &amp; FIT</small><b>${p.name}</b><p>${p.cost} Scrap · you have ${G.scrap}</p><div class="pb-act"><button data-ok>Buy &amp; fit</button><button data-no class="ghost">Cancel</button></div></div>`;
    section.appendChild(dlg); dlg.querySelector('[data-ok]').focus();
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-ok]')) { G.scrap -= p.cost; G.owned.push(p.id); ctx.save(); dlg.remove(); audio.play?.('el_energy_full', 0.4); fit(p.id); }
      else if (e.target.closest('[data-no]') || e.target === dlg) { dlg.remove(); }
    });
  }
  function sell(id) {
    const G = ctx.garage(), p = ctx.PART[id]; if (!p || !p.tier || G.equip[p.slot] === id) return;
    G.owned = G.owned.filter((x) => x !== id); G.scrap += p.cost >> 1; ctx.save(); st.sel = null; ctx.setTry(null); audio.blip(660, 0.06, 'triangle', 0.05); refresh();
  }
  function flash(text) { const f = document.createElement('div'); f.className = 'gs-flash'; f.textContent = text; section.appendChild(f); setTimeout(() => f.remove(), 1600); }

  // ---------- drag a card onto the craft (window-level tracking: the tray may re-render under the pointer) ----------
  function onMove(e) {
    const d = st.drag; if (!d) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 && d.id) {
      d.on = true; d.ghost = d.card.cloneNode(true); d.ghost.classList.add('gs-ghost'); section.appendChild(d.ghost);
      d.ring = document.createElement('div'); d.ring.className = 'gs-drop'; section.appendChild(d.ring);
      if (st.sel !== d.id) tryOn(d.id, true);
    }
    if (d.on) {
      d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px';
      const c = callEls[st.slot], px = +c.dataset.px || innerWidth / 2, py = +c.dataset.py || innerHeight / 2;
      d.ring.style.left = px + 'px'; d.ring.style.top = py + 'px';
      d.hot = Math.hypot(e.clientX - px, e.clientY - py) < 170 || (e.clientY < tray.getBoundingClientRect().top - 60 && Math.abs(e.clientX - innerWidth / 2) < innerWidth * 0.3);
      d.ring.classList.toggle('hot', d.hot);
    }
  }
  function onUp(e, cancel = false) {
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onCancel);
    const d = st.drag; st.drag = null; if (!d) return;
    if (d.on) { d.ghost.remove(); d.ring.remove(); if (d.hot && !cancel) fit(d.id); else refresh(); return; }
    if (cancel) return;
    if (d.paint != null) { ctx.previewPaint(+d.paint); refresh(); } else if (d.id) tryOn(d.id);
  }
  const onCancel = (e) => onUp(e, true);
  tray.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.gs-card'); if (!card || e.button > 0) return;
    st.drag = { card, x: e.clientX, y: e.clientY, on: false, id: card.dataset.part, paint: card.dataset.paint };
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onCancel);
    e.preventDefault();
  });
  tray.addEventListener('dblclick', (e) => { const c = e.target.closest('.gs-card'); if (c?.dataset.part) fit(c.dataset.part); });
  tray.addEventListener('keydown', (e) => { const c = e.target.closest('.gs-card'); if (!c || e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (c.dataset.paint != null) { ctx.previewPaint(+c.dataset.paint); refresh(); } else if (st.sel === c.dataset.part) fit(c.dataset.part); else tryOn(c.dataset.part); });
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('[data-slot],[data-act]'); if (!t) return;
    if (t.dataset.slot) selectSlot(t.dataset.slot);
    else if (t.dataset.act === 'fit' || t.dataset.act === 'buy') fit(st.sel || ctx.garage().equip[st.slot]);
    else if (t.dataset.act === 'sell') sell(st.sel);
    else if (t.dataset.act === 'paint') { ctx.equipPaint(); refresh(); }
  });
  calls.addEventListener('click', (e) => { const b = e.target.closest('.gs-call'); if (b) selectSlot(b.dataset.slot); });
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

  function setTab(tab) {
    st.tab = tab; section.dataset.tab = tab; ctx.setTry(null); st.sel = null;
    for (const b of tabs.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
    const H = ctx.hangar(); if (H) H.shiftX = tab === 'tune' ? 0 : 170;
    if (tab === 'parts') ctx.focusSlot(st.slot); else ctx.resetView();
    refresh(); audio.blip(900, 0.03, 'square', 0.03);
  }
  function refresh() { labelCalls(); renderTray(); renderPanel(); }
  // per-frame: callouts follow the model; a freshly fitted part drops in from the hoist with a little overshoot
  function frame(dt) {
    placeCalls();
    const a = st.anim, H = ctx.hangar(); if (!a || !H) return;
    a.t = Math.min(1, a.t + dt / 1.1); const g = H.model.kit?.[a.slot]; if (!g) { st.anim = null; return; }
    const k = a.t, s = k < 0.7 ? 0.2 + 0.8 * (k / 0.7) * (k / 0.7) : 1 + Math.sin((k - 0.7) / 0.3 * Math.PI) * 0.08;
    g.scale.setScalar(s); g.position.y = (1 - Math.min(1, k / 0.7)) * 2.4;
    for (const p of g.userData.parented) p.scale.setScalar(s);
    if (a.t >= 1) { g.scale.setScalar(1); g.position.y = 0; for (const p of g.userData.parented) p.scale.setScalar(1); st.anim = null; }
  }
  function open() { thumbs.clear(); setTab(st.tab === 'tune' ? 'tune' : st.tab); }
  return { open, frame, refresh, setTab, state: st, clearThumbs: () => thumbs.clear() };
}
