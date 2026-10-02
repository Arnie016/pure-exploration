import test from 'node:test';
import assert from 'node:assert/strict';
import { Club, moveEntity, MAX_GUESTS, SHIFT_SECONDS, EXIT, distance } from './model.mjs';
function isolated() { const c = new Club(234, 1); c.nextIncident = 10000; c.nextArrival = 10000; c.nextEvent = 10000; return c; }
function advance(c, seconds, input = {}) { for (let i = 0; i < Math.ceil(seconds / .05); i++) c.tick(.05, input); }

test('a seeded shift repeats appearances and positions without mutating previous memory', () => {
  const memory = { Mara: { ejected: 2, visits: 1 } }, a = new Club(234, 1, memory), b = new Club(234, 1, memory);
  assert.deepEqual(a.guests, b.guests); a.memory.Mara.ejected++; assert.equal(memory.Mara.ejected, 2);
  assert.notDeepEqual(a.guests, new Club(234, 2).guests);
});
test('endless arrivals stay bounded and a new shift starts clean', () => {
  const c = isolated(); for (let i = 0; i < 1000; i++) c.spawnGuest(null);
  assert.equal(c.guests.filter(g => g.state !== 'gone').length, MAX_GUESTS);
  advance(c, SHIFT_SECONDS + 1); assert.equal(c.done, true);
  const next = new Club(c.seed, c.shift + 1, c.memory); assert.equal(next.done, false); assert.equal(next.time, 0); assert.ok(next.guests.length <= MAX_GUESTS);
});
test('player collision slides along fixtures rather than walking through the bar', () => {
  const p = { x: -11.7, z: -4 }; moveEntity(p, -1, 1);
  assert.equal(p.x, -11.7); assert.equal(p.z, -3);
  moveEntity(p, 100, 100); assert.ok(p.x <= 16.3 && p.z <= 17.3);
});
test('talk and a warning can settle an incident without ejection', () => {
  const c = isolated(), g = c.guests[1]; c.activate(g, 'vip'); c.player.x = g.x; c.player.z = g.z;
  assert.equal(c.talk(g), true); assert.equal(g.warnings, 1); assert.ok(g.incident);
  assert.equal(c.warn(g), true); assert.equal(g.incident, null); assert.equal(c.stats.settled, 1); assert.equal(c.stats.ejected, 0);
});
test('water settling an escorted guest releases the hand and restores normal player speed', () => {
  const c = isolated(), g = c.guests[1]; c.activate(g, 'vip'); c.player.x = g.x; c.player.z = g.z; g.warnings = 1;
  c.grab(g); assert.equal(c.escortId, g.id); c.useTool('water', g);
  assert.equal(c.escortId, null); assert.equal(g.state, 'social'); assert.equal(g.incident, null);
});
test('innocent guests cannot be ejected and create a complaint when grabbed', () => {
  const c = isolated(), g = c.guests[10]; c.player.x = g.x; c.player.z = g.z;
  assert.equal(c.grab(g), false); assert.equal(c.escortId, null); assert.equal(c.stats.complaints, 1); assert.equal(g.state, 'social');
});
test('interactions require proximity and sleeping guests receive care instead of an escort', () => {
  const c = isolated(), g = c.guests[6]; c.activate(g, 'sleep');
  assert.equal(c.talk(g), false); c.player.x = g.x; c.player.z = g.z;
  assert.equal(c.grab(g), false); assert.equal(c.useTool('aid', g), true); assert.equal(g.incident, null); assert.equal(c.stats.helped, 1);
});
test('mop, broom and floor sign have distinct effects', () => {
  const c = isolated(); c.messes = []; c.makeMess(0, 8, 'spill'); c.makeMess(1, 8, 'glass'); c.player.x = 0; c.player.z = 8;
  const spill = c.messes[0], glass = c.messes[1];
  assert.equal(c.useTool('broom', null, spill), false); assert.equal(spill.cleaned, false);
  assert.equal(c.useTool('sign', null, spill), true); assert.equal(spill.protected, true); assert.equal(spill.cleaned, false);
  assert.equal(c.useTool('mop', null, spill), true); assert.equal(spill.cleaned, true);
  assert.equal(c.useTool('broom', null, glass), true); assert.equal(glass.cleaned, true); assert.equal(c.stats.cleaned, 2);
});
test('escort uses a following body and ejects only when both reach the physical exit', () => {
  const c = isolated(), g = c.guests[7]; c.player.x = g.x; c.player.z = g.z + 1; c.grab(g);
  const initialZ = g.z; advance(c, 1, { z: 1 }); assert.ok(g.z > initialZ); assert.equal(c.stats.ejected, 0);
  advance(c, 5, { z: 1 }); assert.equal(g.state, 'gone'); assert.equal(c.escortId, null); assert.equal(c.stats.ejected, 1); assert.equal(c.memory.Tess.ejected, 1);
});
test('closing guests in the left alley use the wall gap and reach the exit', () => {
  const c = isolated(), g = c.guests[7]; c.guests = [g]; g.x = -11; g.z = 10; g.state = 'social'; c.time = SHIFT_SECONDS - 33;
  advance(c, 30); assert.equal(c.closing, true); assert.equal(g.state, 'gone'); assert.ok(distance(g, EXIT) < 2.1);
});
test('closing routes escape behind the bar, VIP and bathroom fixtures', () => {
  for (const [x, z] of [[-16, -5], [-11, -12], [14, -7], [13, 4], [10, 13]]) {
    const c = isolated(), g = c.guests[0]; c.guests = [g]; g.x = x; g.z = z; g.state = 'social'; c.time = SHIFT_SECONDS - 33;
    advance(c, 32); assert.equal(g.state, 'gone', `Guest failed to leave from ${x},${z}`);
  }
});
test('restraints require an active escalating argument after a warning', () => {
  const c = isolated(), g = c.guests[3]; c.activate(g, 'argument'); c.player.x = g.x; c.player.z = g.z;
  assert.equal(c.useTool('ties', g), false); g.warnings = 1; assert.equal(c.useTool('ties', g), true); assert.equal(c.escortId, g.id);
});
test('shift reports count actual actions and regulars remember ejections next shift', () => {
  const c = isolated(), g = c.guests[7]; c.player.x = g.x; c.player.z = g.z; c.grab(g); c.player.x = EXIT.x; c.player.z = EXIT.z; g.x = EXIT.x; g.z = EXIT.z - 1; c.tick(.05);
  advance(c, SHIFT_SECONDS); const r = c.report(); assert.equal(r.stats.ejected, 1); assert.equal(r.stats.cleaned, 0);
  const next = new Club(c.seed, 2, c.memory); assert.equal(next.memory.Tess.ejected, 1); assert.ok(next.memory.Tess.visits > 0);
});
