// DOM side of the studio: guide, hologram wiring, book page, bench + law finder,
// scenarios, missions, share links, reading path and keyboard shortcuts.
import { evaluate } from './models.js';
import { localExponent, doublingTable, findLaw, powerText, exponentLabel, sweep, scenariosFor, makeMission, missionMet, encodeSetup, decodeSetup, nextOnPath, guideSteps } from './studio.js';

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const symbolOf = c => { const w = c.label.trim().split(/\s+/).pop(); return w.length === 1 ? w : w[0].toLowerCase(); };
const sig = v => !Number.isFinite(v) ? (v === Infinity ? '∞' : v === -Infinity ? '−∞' : '—') : v !== 0 && (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3) ? v.toExponential(2) : Number(v.toPrecision(3)).toLocaleString('en', { maximumFractionDigits: 6 });
const missionKey = 'field-garden-missions-v1';
const holoKey = 'field-garden-hologram-v1';

export function createStudio(api) {
  let holo = null, axisKey = null, mission = null, missionSeed = 0, rows = [], guide = null, firstSetup = null;
  let solved = new Set();
  try { const s = JSON.parse(localStorage.getItem(missionKey) || '[]'); if (Array.isArray(s)) solved = new Set(s); } catch { /* optional */ }
  let holoOn = true;
  try { holoOn = localStorage.getItem(holoKey) !== 'off'; } catch { /* optional */ }
  if (matchMedia('(max-width: 700px)').matches) holoOn = false;
  const params = new URLSearchParams(location.search);
  firstSetup = params.get('set');

  const toast = text => { const t = $('#toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 2600); };

  // ── Hologram ───────────────────────────────────────────────────────────
  function holoInfo() {
    const topic = api.topic, values = api.values, result = api.model();
    const axis = topic.controls.find(c => c.key === axisKey) ?? topic.controls[0];
    const n = localExponent(topic, values, axis.key, evaluate);
    const powerLine = n === null ? `Near here the curve is not a simple power of ${axis.label.toLowerCase()}.` : `Near here: ${topic.metric.toLowerCase()} ${powerText(symbolOf(axis), n)}  (${symbolOf(axis)} = ${axis.label.toLowerCase()})`;
    return { topic, values, result, axis, curve: sweep(topic, values, axis.key, evaluate, 80), powerLine };
  }
  function drawHolo() { if (holo && holoOn) holo.draw(holoInfo()); }
  function setHolo(on) {
    holoOn = on; try { localStorage.setItem(holoKey, on ? 'on' : 'off'); } catch { /* optional */ }
    $('#holo-toggle').setAttribute('aria-pressed', String(on)); $('.holo-axis').hidden = !on;
    holo?.setVisible(on); drawHolo();
  }
  async function attachStage(stage) {
    try {
      const { Hologram } = await import('./hologram.js');
      holo = new Hologram(stage, sig);
      holo.avoid = () => { const a = $('.scene-actions').getBoundingClientRect(), st = $('#stage').getBoundingClientRect(); return { right: a.right - st.left, top: a.top - st.top, bottom: a.bottom - st.top }; };
      holo.layout();
      stage.onResize = () => holo.layout(); stage.onFrame = now => holo.frame(now);
      holo.setVisible(holoOn); drawHolo();
    } catch { holo = null; $('#holo-toggle').hidden = true; $('.holo-axis').hidden = true; return; }
    if (document.fonts?.ready) document.fonts.ready.then(drawHolo);
  }
  $('#holo-toggle').addEventListener('click', () => setHolo(!holoOn));
  $('#holo-axis').addEventListener('change', e => { axisKey = e.target.value; drawHolo(); });

  // ── Scenarios ──────────────────────────────────────────────────────────
  function renderScenarios() {
    const box = $('#scenarios'); box.replaceChildren(el('span', 'scenario-label', 'Try'));
    for (const s of scenariosFor(api.topic)) {
      const b = el('button', 'chip', s.label); b.type = 'button';
      b.addEventListener('click', () => { api.apply(s.set); toast(`${s.label}: set`); });
      box.append(b);
    }
  }

  // ── Missions ───────────────────────────────────────────────────────────
  function newMission(bump = true) {
    if (bump) missionSeed++;
    mission = makeMission(api.topic, api.values, evaluate, missionSeed);
    if (mission) mission.topic = api.topic.id;
    renderMission();
  }
  function renderMission() {
    const box = $('#mission');
    if (!mission) { box.hidden = true; return; }
    box.hidden = false; box.classList.remove('done');
    const c = api.topic.controls.find(o => o.key === mission.key);
    $('#mission-text').textContent = `Make ${api.topic.metric.toLowerCase()} ${sig(mission.target)} ${api.topic.unit}.`;
    $('#mission-hint').textContent = `Within 2%. Hint: ${c.label.toLowerCase()} can get you there.`;
    $('#mission-score').textContent = `${solved.size} solved`;
  }
  function checkMission(value) {
    if (!mission || mission.topic !== api.topic.id || $('#mission').classList.contains('done')) return;
    if (missionMet(mission, value)) {
      $('#mission').classList.add('done');
      solved.add(`${api.topic.id}:${mission.key}:${sig(mission.target)}`);
      try { localStorage.setItem(missionKey, JSON.stringify([...solved])); } catch { /* optional */ }
      $('#mission-text').textContent = `Target hit: ${sig(value)} ${api.topic.unit}.`;
      $('#mission-hint').textContent = 'Nicely tuned. Ask for a new target, or turn the page.';
      $('#mission-score').textContent = `${solved.size} solved`;
    }
  }
  $('#mission-new').addEventListener('click', () => newMission(true));

  // ── Bench + law finder ────────────────────────────────────────────────
  const benchOpen = () => !$('#bench').hidden;
  function setBench(open) { $('#bench').hidden = !open; $('#bench-open').setAttribute('aria-pressed', String(open)); document.body.classList.toggle('bench-on', open); if (open) renderBench(); }
  function renderBench() {
    const topic = api.topic;
    const head = el('tr'); for (const c of topic.controls) head.append(el('th', '', `${c.label} (${c.unit})`)); head.append(el('th', 'metric-col', `${topic.metric} (${topic.unit})`));
    $('#bench-head').replaceChildren(head);
    const body = $('#bench-rows'); body.replaceChildren();
    if (!rows.length) { const tr = el('tr'); const td = el('td', 'bench-empty', 'No readings yet. Set the apparatus, then press Record.'); td.colSpan = topic.controls.length + 1; tr.append(td); body.append(tr); }
    for (const r of rows) { const tr = el('tr'); for (const c of topic.controls) tr.append(el('td', '', api.number(r.values[c.key]))); tr.append(el('td', 'metric-col', sig(r.value))); body.append(tr); }
    const lawBox = $('#law'); lawBox.replaceChildren();
    const law = findLaw(topic, rows, evaluate);
    if (!law) { lawBox.append(el('p', 'law-wait', rows.length < 3 ? `Law finder: ${3 - rows.length} more reading${rows.length === 2 ? '' : 's'} with one slider changing.` : 'Law finder: change only one slider between readings so it can isolate a cause.')); return; }
    const sym = symbolOf(topic.controls.find(c => c.key === law.key));
    lawBox.append(el('span', 'eyebrow', 'YOUR DATA SAYS'));
    lawBox.append(el('strong', 'law-main', law.isPowerLaw ? `${topic.metric} ${powerText(sym, law.exponent)}` : `${topic.metric} changes with ${law.label.toLowerCase()}, but not as a single power law`));
    const model = law.modelExponent;
    const agree = model !== null && Math.abs(model - law.exponent) < 0.06;
    lawBox.append(el('p', '', `${law.count} readings varying ${law.label.toLowerCase()} (${sym}). Fitted exponent ${exponentLabel(law.exponent)}, fit quality R² = ${law.r2.toFixed(3)}.`));
    lawBox.append(el('p', agree ? 'law-check ok' : 'law-check', model === null ? 'The model has no simple exponent here to compare against.' : agree ? `✓ Matches the model (${exponentLabel(model)}). Equation: ${topic.equation}` : `Model near the last reading says ${exponentLabel(model)}. This law bends across the range, so try a narrower sweep.`));
  }
  function record() {
    if (!benchOpen()) setBench(true);
    rows.push({ values: { ...api.values }, value: api.model().value });
    if (rows.length > 14) rows.shift();
    renderBench();
    const wrap = $('.bench-table-wrap'); wrap.scrollTop = wrap.scrollHeight;
  }
  $('#bench-open').addEventListener('click', () => setBench(!benchOpen()));
  $('#bench-close').addEventListener('click', () => setBench(false));
  $('#record').addEventListener('click', record);
  $('#clear-bench').addEventListener('click', () => { rows = []; renderBench(); });
  $('#copy-csv').addEventListener('click', async () => {
    const t = api.topic; const lines = [[...t.controls.map(c => `${c.label} (${c.unit})`), `${t.metric} (${t.unit})`].join(',')];
    for (const r of rows) lines.push([...t.controls.map(c => r.values[c.key]), r.value].join(','));
    try { await navigator.clipboard.writeText(lines.join('\n')); toast('CSV copied'); } catch { toast('Copy blocked by this browser'); }
  });

  // ── Share links ───────────────────────────────────────────────────────
  function syncUrl() {
    const url = new URL(location.href); const set = encodeSetup(api.topic, api.values);
    if (set) url.searchParams.set('set', set); else url.searchParams.delete('set');
    history.replaceState(null, '', url);
  }
  $('#share').addEventListener('click', async () => {
    syncUrl();
    const link = new URL(location.href); link.pathname = link.pathname; // same exhibit, same sliders
    try { await navigator.clipboard.writeText(link.href); toast('Link to this exact setup copied'); } catch { toast(link.href); }
  });

  // ── Book page ─────────────────────────────────────────────────────────
  function openBook() {
    const t = api.topic, v = api.values, r = api.model();
    $('#book-plate').textContent = `PLATE ${api.index + 1} · ${t.subject.toUpperCase()}`;
    $('#why-title').textContent = t.title; $('#why-copy').textContent = t.explain; $('#equation').textContent = t.equation; $('#assumption').textContent = t.assumption;
    const worked = $('#worked'); worked.replaceChildren();
    for (const c of t.controls) worked.append(el('li', '', `${c.label}: ${api.number(v[c.key])} ${c.unit}`));
    const res = el('li', 'worked-result'); res.textContent = `${t.metric} = ${sig(r.value)} ${t.unit}`; worked.append(res);
    if ($('#extra').textContent) worked.append(el('li', 'worked-note', $('#extra').textContent));
    const body = $('#tweak-rows'); body.replaceChildren();
    for (const row of doublingTable(t, v, evaluate)) {
      const tr = el('tr'); tr.append(el('td', '', `${row.label} (${api.number(row.from)} → ${api.number(row.to)} ${row.unit})`));
      let text;
      if (row.direction === 'none') text = 'starts at zero, so doubling does nothing';
      else if (row.factor !== null) { const f = row.factor; text = Math.abs(f - 1) < 1e-6 ? 'stays the same' : `×${api.number(f)}${Math.abs(f - Math.round(f * 4) / 4) > 1e-3 ? ' (≈)' : ''}`; }
      else text = row.direction === 'up' ? 'rises (no finite ratio)' : row.direction === 'down' ? 'falls (no finite ratio)' : 'stays the same';
      const td = el('td', `dir-${row.direction}`, text); if (row.outside) td.title = 'Beyond this exhibit’s slider range; still computed from the model.'; tr.append(td); body.append(tr);
    }
    const tl = $('#try-list'); tl.replaceChildren();
    for (const s of scenariosFor(t).slice(0, 4)) { const li = el('li'); const b = el('button', 'chip', s.label); b.addEventListener('click', () => { api.apply(s.set); $('#explanation').close(); toast(`${s.label}: set`); }); li.append(b); tl.append(li); }
    const nxt = nextOnPath(api.topics, api.index, api.discoveries());
    if (nxt) { const li = el('li'); const b = el('button', 'chip next', `Next page: ${nxt.title} →`); b.addEventListener('click', () => { $('#explanation').close(); api.load(api.topics.indexOf(nxt)); }); li.append(b); tl.append(li); }
    $('#explanation').showModal();
  }
  $('#why').addEventListener('click', openBook);

  // ── Guide ─────────────────────────────────────────────────────────────
  function showStep() {
    const step = guide.steps[guide.i];
    const target = $(step.target);
    $('#guide-step').textContent = `STEP ${guide.i + 1} OF ${guide.steps.length}`;
    $('#guide-title').textContent = step.title; $('#guide-body').textContent = step.body;
    $('#guide-back').disabled = guide.i === 0;
    $('#guide-next').textContent = guide.i === guide.steps.length - 1 ? 'Finish ✓' : 'Next →';
    const spot = $('#guide-spot'), card = $('.guide-card');
    if (target && target.offsetParent !== null) {
      const b = target.getBoundingClientRect(), pad = 10;
      Object.assign(spot.style, { left: `${b.left - pad}px`, top: `${b.top - pad}px`, width: `${b.width + pad * 2}px`, height: `${b.height + pad * 2}px`, opacity: 1 });
      const cw = Math.min(360, innerWidth - 24), below = b.bottom + 16 + 200 < innerHeight;
      card.style.left = `${Math.max(12, Math.min(innerWidth - cw - 12, b.left + b.width / 2 - cw / 2))}px`;
      card.style.top = below ? `${b.bottom + 16}px` : `${Math.max(12, b.top - 16 - card.offsetHeight)}px`;
    } else { spot.style.opacity = 0; card.style.left = `${(innerWidth - Math.min(360, innerWidth - 24)) / 2}px`; card.style.top = '30%'; }
    $('#guide-next').focus({ preventScroll: true });
  }
  function startGuide() { if (benchOpen()) setBench(false); guide = { steps: guideSteps(api.topic), i: 0 }; $('#guide').hidden = false; requestAnimationFrame(showStep); }
  function endGuide() { $('#guide').hidden = true; guide = null; }
  $('#guide-open').addEventListener('click', startGuide);
  $('#guide-close').addEventListener('click', endGuide);
  $('#guide-back').addEventListener('click', () => { guide.i = Math.max(0, guide.i - 1); showStep(); });
  $('#guide-next').addEventListener('click', () => { if (guide.i >= guide.steps.length - 1) { endGuide(); toast('Tour done. Your turn.'); return; } guide.i++; showStep(); });
  addEventListener('resize', () => { if (guide) showStep(); });

  // ── Keyboard ──────────────────────────────────────────────────────────
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && guide) { endGuide(); return; }
    const tag = e.target.tagName; if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag) || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 'g') startGuide(); else if (k === 'h') setHolo(!holoOn); else if (k === 'b') setBench(!benchOpen()); else if (k === 'r') record(); else if (k === 'p') openBook();
    else if (e.key === 'ArrowRight' && !guide) api.load(api.index + 1); else if (e.key === 'ArrowLeft' && !guide) api.load(api.index - 1);
    else return;
    e.preventDefault();
  });

  // ── Hooks the exhibit app calls ───────────────────────────────────────
  return {
    attachStage,
    initialSetup(topic) { if (firstSetup === null) return {}; const s = decodeSetup(topic, firstSetup); firstSetup = null; return s; },
    onLoad() {
      const topic = api.topic;
      if (!topic.controls.some(c => c.key === axisKey)) axisKey = topic.controls[0].key;
      const sel = $('#holo-axis'); sel.replaceChildren(...topic.controls.map(c => { const o = el('option', '', c.label); o.value = c.key; o.selected = c.key === axisKey; return o; }));
      $('.holo-axis').hidden = !holoOn; $('#holo-toggle').setAttribute('aria-pressed', String(holoOn));
      rows = []; if (benchOpen()) renderBench();
      renderScenarios(); missionSeed = api.index; newMission(false);
      if (guide) endGuide();
    },
    onReadout(result) { drawHolo(); checkMission(result.value); syncUrl(); },
    onTested() {
      const nxt = nextOnPath(api.topics, api.index, api.discoveries());
      if (!nxt) return;
      const p = el('p', 'path'); p.append(document.createTextNode('Next on the path: '));
      const b = el('button', 'path-next', `${nxt.title} →`); b.addEventListener('click', () => api.load(api.topics.indexOf(nxt)));
      p.append(b); $('#verdict').append(p);
    },
  };
}
