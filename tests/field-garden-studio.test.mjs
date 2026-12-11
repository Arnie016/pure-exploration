import test from 'node:test';
import assert from 'node:assert/strict';
import { topics, defaults } from '../public/games/field-garden/topics.js';
import { evaluate } from '../public/games/field-garden/models.js';
import { localExponent, doublingTable, fitPowerLaw, findLaw, exponentLabel, powerText, sweep, scenariosFor, makeMission, missionMet, encodeSetup, decodeSetup, nextOnPath, guideSteps } from '../public/games/field-garden/studio.js';
const byId = id => topics.find(t => t.id === id);
const near = (a, b, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('model exponents recover textbook laws', () => {
  near(localExponent(byId('coulomb'), defaults(byId('coulomb')), 'distance', evaluate), -2);
  near(localExponent(byId('potential'), defaults(byId('potential')), 'distance', evaluate), -1);
  near(localExponent(byId('pendulum'), defaults(byId('pendulum')), 'length', evaluate), 0.5);
  near(localExponent(byId('power'), defaults(byId('power')), 'voltage', evaluate), 2);
  near(localExponent(byId('pendulum'), defaults(byId('pendulum')), 'gravity', evaluate), -0.5);
});

test('doubling table reports factors from the live model', () => {
  const t = byId('coulomb'); const rows = doublingTable(t, defaults(t), evaluate);
  near(rows.find(r => r.key === 'distance').factor, 0.25, 1e-9);
  near(rows.find(r => r.key === 'q1').factor, 2, 1e-9);
  assert.equal(rows.find(r => r.key === 'distance').direction, 'down');
  for (const topic of topics) for (const row of doublingTable(topic, defaults(topic), evaluate)) assert.ok(['up', 'down', 'same', 'none'].includes(row.direction), topic.id);
});

test('power-law fit needs three distinct points and finds the exponent', () => {
  assert.equal(fitPowerLaw([{ x: 1, y: 1 }, { x: 2, y: 4 }]), null);
  const fit = fitPowerLaw([1, 2, 3, 4].map(x => ({ x, y: 5 / x ** 2 })));
  near(fit.exponent, -2, 1e-9); near(fit.r2, 1, 1e-9);
});

test('law finder isolates the one control that changed', () => {
  const t = byId('ohm'); const base = defaults(t);
  const rows = [5, 10, 20, 25].map(resistance => { const values = { ...base, resistance }; return { values, value: evaluate(t.id, values).value }; });
  rows.unshift({ values: { ...base, voltage: 2 }, value: evaluate(t.id, { ...base, voltage: 2 }).value });
  const law = findLaw(t, rows, evaluate);
  assert.equal(law.key, 'resistance'); near(law.exponent, -1, 1e-9); near(law.modelExponent, -1); assert.ok(law.isPowerLaw);
  assert.equal(findLaw(t, rows.slice(0, 2), evaluate), null);
});

test('exponent labels read like a textbook', () => {
  assert.equal(exponentLabel(-2.01), '−2'); assert.equal(exponentLabel(0.5), '½'); assert.equal(exponentLabel(1.23), '1.23');
  assert.equal(powerText('r', -2), '∝ r⁻²'); assert.equal(powerText('L', 0.5), '∝ √L'); assert.equal(powerText('R', -1), '∝ 1/R'); assert.equal(powerText('m', 0), 'does not depend on m');
});

test('every scenario sits on a slider step inside the range', () => {
  for (const topic of topics) {
    const list = scenariosFor(topic); assert.ok(list.length >= 2, topic.id);
    for (const s of list) { assert.ok(Object.keys(s.set).length, `${topic.id} ${s.label}`);
      for (const [k, v] of Object.entries(s.set)) { const c = topic.controls.find(o => o.key === k); assert.ok(c, `${topic.id}.${k}`); assert.ok(v >= c.min && v <= c.max, `${topic.id}.${k}=${v}`); const steps = (v - c.min) / c.step; assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, `${topic.id}.${k}=${v} off-step`);
        assert.ok(Number.isFinite(evaluate(topic.id, { ...defaults(topic), ...s.set }).value) || topic.id === 'lens', topic.id); } }
  }
});

test('every exhibit gets a reachable mission whose solution meets it', () => {
  for (const topic of topics) for (const seed of [0, 1, 2]) {
    const values = defaults(topic); const m = makeMission(topic, values, evaluate, seed);
    assert.ok(m, `${topic.id} seed ${seed}`);
    assert.ok(missionMet(m, evaluate(topic.id, { ...values, [m.key]: m.solution }).value), topic.id);
    assert.equal(missionMet(m, evaluate(topic.id, values).value), false, `${topic.id} already met`);
  }
});

test('share links round-trip and reject junk', () => {
  const t = byId('capacitor'); const values = { ...defaults(t), gap: 6, voltage: 12 };
  const text = encodeSetup(t, values); assert.equal(text, 'gap:6,voltage:12');
  assert.deepEqual(decodeSetup(t, text), { gap: 6, voltage: 12 });
  assert.deepEqual(decodeSetup(t, 'gap:999,nope:3,voltage:abc'), { gap: 10 });
  assert.equal(encodeSetup(t, defaults(t)), '');
});

test('sweep, path and guide are well formed', () => {
  const t = byId('lens'); const pts = sweep(t, defaults(t), 'object', evaluate, 20); assert.equal(pts.length, 21);
  const next = nextOnPath(topics, 0, new Set(['coulomb'])); assert.equal(next.id, 'field');
  assert.equal(nextOnPath(topics, 0, new Set(topics.map(t => t.id))), null);
  for (const topic of topics) { const steps = guideSteps(topic); assert.ok(steps.length >= 5); for (const s of steps) assert.ok(s.target && s.title && s.body); }
});
