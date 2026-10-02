import test from 'node:test';
import assert from 'node:assert/strict';
import { Club, moveEntity, MAX_GUESTS, SHIFT_SECONDS, EXIT, OUTSIDE, SECURITY, WORLD, distance, walkRoute } from './model.mjs';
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
  moveEntity(p, 100, 100); assert.ok(p.x <= WORLD.maxX && p.z <= WORLD.maxZ);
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
test('bag checks require the door queue, proximity and inspection before admission', () => {
  const c = isolated(), g = c.guests.find(g => g.state === 'queue');
  assert.equal(c.inspectBag(g), false); assert.equal(c.admit(g), false);
  c.player.x = g.x; c.player.z = g.z - 1;
  assert.equal(c.admit(g), false); assert.equal(g.state, 'queue');
  assert.equal(c.inspectBag(g), true); assert.equal(c.inspectBag(g), true); assert.equal(c.stats.bags, 1); assert.equal(c.dialogue.name, g.name);
  g.bag.prohibited = true; assert.equal(c.admit(g), true); assert.equal(g.bag.prohibited, false); assert.equal(g.state, 'social'); assert.equal(c.stats.admitted, 1);
  advance(c, 4); assert.ok(g.route.length || g.activity !== 'chat');
});
test('a refused guest walks out, while ignoring the bounded queue creates no complaint', () => {
  const c = isolated(), g = c.guests.find(g => g.state === 'queue'); c.player.x = g.x; c.player.z = g.z;
  assert.equal(c.deny(g), true); assert.equal(g.state, 'leaving'); assert.equal(c.stats.denied, 1);
  advance(c, 12); assert.equal(g.state, 'gone'); assert.ok(distance(g, OUTSIDE) < 2.1);
  for (let i = 0; i < 20; i++) c.arrival(); assert.equal(c.guests.filter(g => g.state === 'queue').length, 3);
  advance(c, 80); assert.equal(c.guests.filter(g => g.state === 'queue').length, 0); assert.equal(c.stats.complaints, 0);
});
test('settling incidents and cleaning hazards restores functioning despite historical damage', () => {
  const c = isolated(), g = c.guests[7]; c.guests = [g]; c.stats.damage = 30; c.strain = 6;
  assert.ok(c.functionality() < 100); c.player.x = g.x; c.player.z = g.z; c.settle(g, 'Tess: Fine.');
  const spill = c.messes[0]; c.player.x = spill.x; c.player.z = spill.z; c.useTool('mop', null, spill);
  advance(c, 15); assert.equal(c.functionality(), 100); assert.equal(c.stats.damage, 30); assert.deepEqual(c.condition(), { incidents: 0, hazards: 0, strain: 0, score: 100 });
});
test('normal guests cross the venue on navigable routes and have contextual dialogue', () => {
  const c = isolated(), g = c.guests[10]; c.guests = [g]; const start = { x: g.x, z: g.z }; g.activityUntil = 0;
  advance(c, 15); assert.ok(distance(g, start) > 4); assert.ok(g.activityLabel); assert.ok(g.target);
  c.player.x = g.x; c.player.z = g.z; assert.equal(c.talk(g), true); assert.equal(c.dialogue.id, g.id); assert.equal(c.dialogue.until, c.time + 9);
});
test('police response is a moving NPC, respects cooldown and resolves a real incident', () => {
  const c = isolated(), g = c.guests[7]; c.guests = [g]; c.messes = [];
  assert.equal(c.dispatchPolice(g.id), true); const officer = c.guests.find(g => g.special === 'police'); const start = { ...officer };
  assert.equal(c.dispatchPolice(g.id), false); assert.ok(g.incident);
  advance(c, 2); assert.ok(distance(officer, start) > 2); assert.ok(g.incident);
  advance(c, 15); assert.equal(g.incident, null); assert.equal(c.stats.settled, 1); assert.equal(c.stats.police, 1); assert.ok(['leaving', 'gone'].includes(officer.state));
  advance(c, 15); assert.equal(officer.state, 'gone'); assert.ok(distance(officer, OUTSIDE) < 2.1);
  assert.equal(c.dispatchPolice(), false);
});
test('the CCTV desk is reachable in the expanded courtyard and only usable nearby', () => {
  const c = isolated(); assert.equal(c.canUseSecurity(), false); const path = walkRoute(c.player, SECURITY); assert.ok(path.length > 10);
  for (const waypoint of path) for (let i = 0; i < 100 && distance(c.player, waypoint) > .22; i++) { const d = distance(c.player, waypoint); moveEntity(c.player, (waypoint.x - c.player.x) / d * .12, (waypoint.z - c.player.z) / d * .12); }
  assert.ok(distance(c.player, SECURITY) < 1); assert.equal(c.canUseSecurity(), true);
});
test('sprinting covers more ground, consumes stamina, and rest recovers it', () => {
  const walk = isolated(), run = isolated(); walk.player.x = run.player.x = 0; walk.player.z = run.player.z = 17;
  advance(walk, 1, { z: 1 }); advance(run, 1, { z: 1, run: true }); assert.ok(run.player.z - walk.player.z > 1.5); assert.ok(run.player.stamina < 90);
  const used = run.player.stamina; advance(run, 1); assert.ok(run.player.stamina > used);
});
test('special-event guests cannot exceed the five-incident cap', () => {
  const c = isolated(); for (let i = 0; i < 40; i++) c.event(); assert.ok(c.activeIncidents() <= 5); assert.ok(c.guests.filter(g => g.state !== 'gone').length <= MAX_GUESTS);
});
test('camera alerts use the incident location, including the relocated first encounter', () => {
  const c = isolated(), task = c.tasks().find(t => t.name === 'Tess'); assert.equal(task.room, 'door');
  const g = c.guests.find(g => g.id === task.guestId); advance(c, 2); c.activate(g, 'stool'); assert.equal(c.tasks().find(t => t.guestId === g.id).room, 'alley');
});
