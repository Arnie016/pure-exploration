import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { reportText, resultText, GAME_URL } from '../public/games/skyline/src/game/player-tools.js';

function setup() {
  class Surface {
    listeners = new Map();
    addEventListener(type, fn) { const all = this.listeners.get(type) || []; all.push(fn); this.listeners.set(type, all); }
    emit(type, data = {}) { const e = { target: this, preventDefault() {}, ...data }; for (const fn of this.listeners.get(type) || []) fn(e); }
    setPointerCapture() {}
  }
  const win = new Surface(), doc = new Surface(), canvas = new Surface();
  Object.assign(win, { innerWidth: 400, innerHeight: 800 });
  let now = 0, next = 0;
  const timers = new Map();
  const context = vm.createContext({ window: win, document: doc, performance: { now: () => now }, setTimeout: (fn, delay) => { const id = ++next; timers.set(id, { fn, when: now + delay }); return id; }, clearTimeout: (id) => timers.delete(id) });
  const source = readFileSync(new URL('../public/games/skyline/src/game/input.js', import.meta.url), 'utf8').replace('export class Input', 'class Input');
  const Input = vm.runInContext(source + '\nInput;', context);
  const input = new Input(canvas);
  const pointer = (type, id, x, y, extra = {}) => canvas.emit(type, { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, ...extra });
  const tick = (ms) => { now += ms; for (const [id, t] of timers) if (t.when <= now) { timers.delete(id); t.fn(); } };
  const drain = () => Array.from(input.drain());
  return { win, doc, input, pointer, tick, drain };
}

test('right thumb keeps swinging while left thumb changes lane and hops', () => {
  const h = setup();
  h.pointer('pointerdown', 1, 300, 180); h.tick(160);
  assert.deepEqual(h.drain(), ['holdStart']);
  h.pointer('pointerdown', 2, 50, 650); h.pointer('pointermove', 2, 110, 650); h.pointer('pointerup', 2, 110, 650);
  assert.deepEqual(h.drain(), ['right']); assert.equal(h.input.holding, true);
  h.pointer('pointerdown', 3, 50, 650); h.pointer('pointerup', 3, 50, 650);
  assert.deepEqual(h.drain(), ['up']); assert.equal(h.input.holding, true);
  h.pointer('pointerup', 1, 300, 180);
  assert.deepEqual(h.drain(), ['holdEnd']); assert.equal(h.input.holding, false);
});
test('left-first steering does not block the right thumb from attaching a swing', () => {
  const h = setup(); h.pointer('pointerdown', 1, 50, 600); h.pointer('pointerdown', 2, 290, 200); h.tick(160);
  h.pointer('pointerup', 1, 50, 600);
  assert.deepEqual(h.drain(), ['holdStart', 'up']); assert.equal(h.input.holding, true);
});
test('cancellation and window blur cannot leave a stuck swing or phantom shot', () => {
  const h = setup(); h.pointer('pointerdown', 1, 300, 180); h.pointer('pointercancel', 1, 300, 180); h.tick(300);
  assert.deepEqual(h.drain(), []); assert.equal(h.input.holding, false);
  h.pointer('pointerdown', 2, 300, 180); h.tick(160); h.drain(); h.win.emit('blur');
  h.pointer('pointerup', 2, 300, 180); h.tick(500);
  assert.deepEqual(h.drain(), ['holdEnd']); assert.equal(h.input.holding, false); assert.equal(h.input.aim.active, false);
});
test('mouse released outside the canvas ends a grapple once', () => {
  const h = setup(); h.pointer('pointerdown', 1, 300, 180, { pointerType: 'mouse' }); h.tick(160); h.drain();
  h.win.emit('pointerup', { pointerId: 1 }); h.pointer('lostpointercapture', 1, 300, 180);
  assert.deepEqual(h.drain(), ['holdEnd']); assert.equal(h.input.holding, false);
});
test('typing a bug report cannot move the hero or attach a grapple', () => {
  const h = setup(); const target = { tagName: 'TEXTAREA' };
  for (const code of ['Space', 'KeyA', 'Enter', 'ShiftLeft']) h.win.emit('keydown', { code, target });
  assert.deepEqual(h.drain(), []); assert.equal(h.input.holding, false);
  h.win.emit('keydown', { code: 'KeyP', target: { tagName: 'BUTTON' } }); assert.deepEqual(h.drain(), ['pause']);
});
test('reports attach only approved diagnostics and can exclude them', () => {
  const context = { platform: 'Web', screen: 'pause', quality: 'high', viewport: '400 × 800', recoveryCode: 'secret', session: 'private' };
  const body = reportText(' Swing stuck ', 'Controls & movement', context, true);
  assert.match(body, /Swing stuck/); assert.match(body, /400 × 800/); assert.doesNotMatch(body, /secret|private|recoveryCode|session/);
  assert.doesNotMatch(reportText('Hello', 'Controls', context, false), /Game details|400 × 800/);
  assert.ok(reportText('x'.repeat(3000), 'Controls', context, false).length < 1600);
});
test('sharing uses completed local run values with the public play link', () => {
  assert.equal(resultText({ score: 1200.9, dist: 358.2, bank: 99000, recoveryCode: 'secret' }, 'VOLT'), `My Skyline Swing run: 1,200 points · 358m.\nSuit: VOLT. Think you can outrun the Ink Hound?\n${GAME_URL}`);
});
