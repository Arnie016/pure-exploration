// Field Garden studio: pure helpers behind the guide, hologram graph, tweak table,
// experiment bench, law finder, scenarios, missions, share links and reading path.
// No DOM here, so every helper is covered by tests/field-garden-studio.test.mjs.

const snap = (c, v) => {
  const stepped = Math.round((v - c.min) / c.step) * c.step + c.min;
  const clamped = Math.max(c.min, Math.min(c.max, stepped));
  return Number(clamped.toFixed(6));
};
const finite = v => typeof v === 'number' && Number.isFinite(v);

/** Model-implied local power law: metric ∝ key^n near the current settings. */
export function localExponent(topic, values, key, evaluate) {
  const x = values[key];
  if (!finite(x) || x <= 0) return null;
  const h = 0.01;
  const lo = evaluate(topic.id, { ...values, [key]: x * (1 - h) }).value;
  const hi = evaluate(topic.id, { ...values, [key]: x * (1 + h) }).value;
  if (!finite(lo) || !finite(hi) || lo === 0 || hi === 0 || Math.sign(lo) !== Math.sign(hi)) return null;
  const n = (Math.log(Math.abs(hi)) - Math.log(Math.abs(lo))) / (Math.log(1 + h) - Math.log(1 - h));
  return Math.abs(n) < 1e-6 ? 0 : n;
}

/** What doubling each control does to the metric, from the live model. */
export function doublingTable(topic, values, evaluate) {
  const before = evaluate(topic.id, values).value;
  return topic.controls.map(c => {
    const from = values[c.key];
    const to = from * 2;
    const row = { key: c.key, label: c.label, unit: c.unit, from, to, factor: null, direction: 'same', outside: to > c.max || to < c.min };
    if (from === 0) { row.direction = 'none'; return row; }
    const after = evaluate(topic.id, { ...values, [c.key]: to }).value;
    if (finite(before) && finite(after) && before !== 0) row.factor = after / before;
    row.direction = !finite(after) || !finite(before) ? (after > before ? 'up' : 'down')
      : Math.abs(after - before) <= Math.max(1e-12, Math.abs(before) * 1e-8) ? 'same' : after > before ? 'up' : 'down';
    return row;
  });
}

/** Least-squares fit of ln|y| = n ln x + b. Needs 3+ distinct positive x. */
export function fitPowerLaw(points) {
  const pts = points.filter(p => finite(p.x) && finite(p.y) && p.x > 0 && p.y !== 0);
  const xs = new Set(pts.map(p => p.x));
  if (xs.size < 3) return null;
  const lx = pts.map(p => Math.log(p.x)), ly = pts.map(p => Math.log(Math.abs(p.y)));
  const n = pts.length, mx = lx.reduce((a, b) => a + b, 0) / n, my = ly.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (lx[i] - mx) * (ly[i] - my); sxx += (lx[i] - mx) ** 2; syy += (ly[i] - my) ** 2; }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { exponent: Math.abs(slope) < 1e-9 ? 0 : slope, r2, count: n };
}

/**
 * Find which single control the visitor varied in their recorded rows, then fit it.
 * Rows: { values, value }. Only rows that share every other control with the latest row count.
 */
export function findLaw(topic, rows, evaluate) {
  if (rows.length < 3) return null;
  const latest = rows[rows.length - 1];
  let best = null;
  for (const c of topic.controls) {
    const others = topic.controls.filter(o => o.key !== c.key);
    const same = rows.filter(r => others.every(o => Math.abs(r.values[o.key] - latest.values[o.key]) < 1e-9)
      && Boolean(r.values.isolated) === Boolean(latest.values.isolated));
    const fit = fitPowerLaw(same.map(r => ({ x: r.values[c.key], y: r.value })));
    if (fit && (!best || fit.count > best.count)) best = { key: c.key, label: c.label, ...fit };
  }
  if (!best) return null;
  best.modelExponent = localExponent(topic, latest.values, best.key, evaluate);
  best.isPowerLaw = best.r2 > 0.995;
  return best;
}

const fractions = [[0, '0'], [0.5, '½'], [1, '1'], [1.5, '3⁄2'], [2, '2'], [3, '3'], [4, '4']];
const sup = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '½': '½', '3⁄2': '³ᐟ²', '-': '⁻' };
/** "−2" or "½" when the exponent is a clean textbook value, otherwise two decimals. */
export function exponentLabel(n) {
  if (!finite(n)) return '?';
  for (const [v, label] of fractions) if (Math.abs(Math.abs(n) - v) < 0.06) return (n < 0 && v !== 0 ? '−' : '') + label;
  return (n < 0 ? '−' : '') + Math.abs(n).toFixed(2);
}
export function powerText(symbol, n) {
  const label = exponentLabel(n);
  if (label === '0') return 'does not depend on ' + symbol;
  if (label === '1') return `∝ ${symbol}`;
  if (label === '−1') return `∝ 1/${symbol}`;
  if (label === '½') return `∝ √${symbol}`;
  if (label === '−½') return `∝ 1/√${symbol}`;
  const clean = [...label].every(ch => sup[ch] || ch === '−');
  if (clean && label.length <= 4) return `∝ ${symbol}${label.replace('−', '⁻').split('').map(ch => sup[ch] ?? ch).join('')}`;
  return `∝ ${symbol}^${label}`;
}

/** Curve of metric against one control across its whole range, for the hologram graph. */
export function sweep(topic, values, key, evaluate, samples = 64) {
  const c = topic.controls.find(o => o.key === key);
  if (!c) return [];
  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const x = c.min + (c.max - c.min) * i / samples;
    const y = evaluate(topic.id, { ...values, [key]: x }).value;
    pts.push({ x, y: finite(y) ? y : null });
  }
  return pts;
}

// One-tap real-world setups. Every value is on a slider step (checked by tests).
const g = [['Moon', 1.6], ['Mars ≈3.7', 3.8], ['Earth', 9.8], ['2 g ride', 19.6]];
const light = [['Violet 410 nm', 410], ['Green 530 nm', 530], ['Red 650 nm', 650]];
export const scenarios = {
  capacitor: [['Air gap', { dielectric: 1 }], ['Paper ≈3.5', { dielectric: 3.5 }], ['Glass ≈4.7', { dielectric: 4.7 }]],
  freefall: g.map(([l, v]) => [l, { gravity: v }]),
  pendulum: g.map(([l, v]) => [l, { gravity: v }]).concat([['Grandfather clock', { length: 1, gravity: 9.8 }]]),
  buoyancy: [['Oil ≈900', { density: 900 }], ['Fresh water', { density: 1000 }], ['Glycerin ≈1260', { density: 1250 }], ['Honey ≈1420', { density: 1400 }]],
  refraction: [['Air → water', { n1: 1, n2: 1.35 }], ['Air → glass', { n1: 1, n2: 1.5 }], ['Air → sapphire', { n1: 1, n2: 1.75 }], ['Glass → air at 60°', { n1: 1.5, n2: 1, angle: 60 }]],
  interference: light.map(([l, v]) => [l, { wavelength: v }]),
  diffraction: light.map(([l, v]) => [l, { wavelength: v }]),
  doppler: [['Ambulance 30 m/s', { speed: 30 }], ['Race car 80 m/s', { speed: 80 }], ['Receding train', { speed: -40 }]],
  photoelectric: [['Red light', { frequency: 460 }], ['Violet light', { frequency: 750 }], ['Ultraviolet', { frequency: 1100 }], ['Caesium plate', { work: 2.1 }], ['Calcium plate', { work: 2.9 }]],
  expansion: [['Glass ≈9', { alpha: 9 }], ['Steel ≈12', { alpha: 12 }], ['Aluminium ≈23', { alpha: 23 }]],
  heat: [['Water', { capacity: 4200 }], ['Aluminium', { capacity: 900 }], ['Iron', { capacity: 450 }]],
  conduction: [['Glass ≈1', { conductivity: 1 }], ['Stainless ≈16', { conductivity: 16 }], ['Lead ≈35', { conductivity: 35 }]],
  collision: [['Elastic', { restitution: 1 }], ['Rubber ball', { restitution: 0.8 }], ['Clay', { restitution: 0 }]],
  spectrum: [['H-alpha (red)', { upper: 3, lower: 2 }], ['H-beta (cyan)', { upper: 4, lower: 2 }], ['Lyman-beta (UV)', { upper: 3, lower: 1 }]],
  halflife: [['Cobalt-60 ≈5.3 y', { halflife: 5 }], ['Tritium ≈12.3 y', { halflife: 12 }]],
  projectile: [['Best range 45°', { angle: 45 }], ['Lob 75°', { angle: 75 }], ['Same range 15°', { angle: 15 }]],
  gravity: [['Earth surface', { radius: 6400, planet: 1 }], ['GPS-ish 4× out', { radius: 25600, planet: 1 }]],
  sound: [['Front row', { distance: 1 }], ['Back of hall', { distance: 16 }]],
  polarization: [['Aligned', { angle: 0 }], ['45°', { angle: 45 }], ['Crossed', { angle: 90 }]],
};
/** Scenarios for a topic, snapped to slider steps; falls back to extremes of the first control. */
export function scenariosFor(topic) {
  const list = scenarios[topic.id];
  const byKey = Object.fromEntries(topic.controls.map(c => [c.key, c]));
  if (list) return list.map(([label, set]) => ({ label, set: Object.fromEntries(Object.entries(set).filter(([k]) => byKey[k]).map(([k, v]) => [k, snap(byKey[k], v)])) }));
  const c = topic.controls[0];
  return [{ label: `Smallest ${c.label.toLowerCase()}`, set: { [c.key]: c.min } }, { label: 'Textbook default', set: Object.fromEntries(topic.controls.map(o => [o.key, o.value])) }, { label: `Largest ${c.label.toLowerCase()}`, set: { [c.key]: c.max } }];
}

/** Deterministic target the visitor can reach by moving one named control. */
export function makeMission(topic, values, evaluate, seed = 0) {
  const now = evaluate(topic.id, values).value;
  const order = topic.controls.map((_, i) => (i + seed) % topic.controls.length);
  const fracs = [0.72, 0.28, 0.86, 0.14, 0.55];
  for (const ci of order) {
    const c = topic.controls[ci];
    for (let f = 0; f < fracs.length; f++) {
      const frac = fracs[(f + seed) % fracs.length];
      const x = snap(c, c.min + (c.max - c.min) * frac);
      if (Math.abs(x - values[c.key]) < 1e-9) continue;
      const target = evaluate(topic.id, { ...values, [c.key]: x }).value;
      if (!finite(target) || target === 0 || !finite(now)) continue;
      if (Math.abs(target - now) < Math.abs(now) * 0.08 + 1e-12) continue;
      return { key: c.key, label: c.label, solution: x, target, tolerance: 0.02, seed };
    }
  }
  return null;
}
export function missionMet(mission, value) {
  if (!mission || !finite(value)) return false;
  return Math.abs(value - mission.target) <= Math.abs(mission.target) * mission.tolerance;
}

/** Compact share string of controls that differ from the defaults: "gap:6,voltage:12". */
export function encodeSetup(topic, values) {
  const parts = topic.controls.filter(c => Math.abs(values[c.key] - c.value) > 1e-9).map(c => `${c.key}:${Number(values[c.key].toFixed(6))}`);
  return parts.join(',');
}
export function decodeSetup(topic, text) {
  const out = {};
  if (!text) return out;
  for (const part of String(text).split(',')) {
    const [key, raw] = part.split(':');
    const c = topic.controls.find(o => o.key === key);
    const v = Number(raw);
    if (c && Number.isFinite(v)) out[key] = snap(c, v);
  }
  return out;
}

/** Next exhibit to read: same chapter first, then same apparatus, then anything unread. */
export function nextOnPath(topics, index, discovered) {
  const here = topics[index];
  const after = [...topics.slice(index + 1), ...topics.slice(0, index)];
  const unread = after.filter(t => !discovered.has(t.id));
  return unread.find(t => t.category === here.category) ?? unread.find(t => t.family === here.family) ?? unread[0] ?? null;
}

/** Walkthrough steps for one exhibit. Targets are selectors in index.html. */
export function guideSteps(topic) {
  const c = topic.controls[0];
  const second = topic.controls[1];
  return [
    { target: '#stage', title: 'Meet the apparatus', body: `${topic.promise} Drag the apparatus sideways to change ${c.label.toLowerCase()}.` },
    { target: '#controls', title: 'Tweak one thing at a time', body: `Move ${c.label.toLowerCase()}${second ? ` but leave ${second.label.toLowerCase()} alone` : ''}. Watch ${topic.metric.toLowerCase()} on the instrument.` },
    { target: '.reading', title: 'Read the instrument', body: `${topic.metric} is shown in ${topic.unit}. The line under it says what the model is doing right now.` },
    { target: '#holo-toggle', title: 'Project the law', body: `The hologram plots ${topic.metric.toLowerCase()} against a slider of your choice, with ${topic.equation} written above it. The bright dot is you.` },
    { target: '.prediction', title: 'Predict before you test', body: `${topic.question} Pick an answer, then press Test prediction.` },
    { target: '#bench-open', title: 'Run a real experiment', body: 'Open the bench. Record three or more readings while changing only one slider, and the law finder will tell you the rule you found.' },
    { target: '#why', title: 'Read the page', body: 'The book page explains why, works the numbers with your settings, and says what this model leaves out.' },
  ];
}
