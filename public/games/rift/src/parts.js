// PARTS — the craft broken into five serviceable systems. Each part trades stats (small, ≤ ~7 %), costs Scrap,
// and can be inspected on the hangar pad. Scrap is earned in races (place, takedowns, overtakes) and from selling
// spares back at half price. Online rooms always fly stock so friend lobbies stay fair.
export const SLOTS = {
  thrusters: { label: 'Twin turbines', where: [0, 0.4, 4.4], dist: 10, note: 'Thrust and top speed.' },
  intake: { label: 'Ram intake', where: [0, 0.7, -3.2], dist: 9.5, note: 'How hard the turbines pull out of corners.' },
  vanes: { label: 'Steering vanes', where: [0.8, 1.0, 2.4], dist: 9, note: 'Turn authority and response.' },
  cells: { label: 'Energy cells', where: [0, 0.9, 0.6], dist: 9, note: 'Boost and overdrive output.' },
  plating: { label: 'Hull plating', where: [-1.6, 0.5, 0], dist: 11, note: 'Grip and hover settle; heavier plate slows you.' },
};
// mul: multipliers on HANDLING keys. tier 0 = stock (always owned).
export const PARTS = [
  { id: 'thr0', slot: 'thrusters', tier: 0, name: 'K-2 stock turbines', cost: 0, mul: {} },
  { id: 'thr1', slot: 'thrusters', tier: 1, name: 'Ember long-burn', cost: 260, mul: { vBase: 1.03, vBoost: 1.03, accel: 0.98 }, desc: 'Longer nozzles: higher top end, softer launch.' },
  { id: 'thr2', slot: 'thrusters', tier: 2, name: 'Hangar 9 twin-spool', cost: 620, mul: { vBase: 1.04, vBoost: 1.04, accel: 1.03, accelBoost: 1.03 }, desc: 'Oda’s rebuild. Strong everywhere.' },
  { id: 'int0', slot: 'intake', tier: 0, name: 'Open scoop', cost: 0, mul: {} },
  { id: 'int1', slot: 'intake', tier: 1, name: 'Fluted ram scoop', cost: 180, mul: { accel: 1.05, accelBoost: 1.04 }, desc: 'Packs more air at low speed.' },
  { id: 'int2', slot: 'intake', tier: 2, name: 'Lumen-filter intake', cost: 480, mul: { accel: 1.07, accelBoost: 1.06, accelOver: 1.04, vBase: 0.99 }, desc: 'Brutal pull, a touch of drag.' },
  { id: 'van0', slot: 'vanes', tier: 0, name: 'Stamped vanes', cost: 0, mul: {} },
  { id: 'van1', slot: 'vanes', tier: 1, name: 'Split-flap vanes', cost: 200, mul: { yawLow: 1.05, yawHigh: 1.04, yawResponse: 1.08 }, desc: 'Sharper turn-in.' },
  { id: 'van2', slot: 'vanes', tier: 2, name: 'Drift-cut blades', cost: 420, mul: { yawHigh: 1.06, airbrakeYaw: 1.12, gripHigh: 0.96 }, desc: 'Rotates hard under airbrake; looser tail.' },
  { id: 'cel0', slot: 'cells', tier: 0, name: 'Salvage cells', cost: 0, mul: {} },
  { id: 'cel1', slot: 'cells', tier: 1, name: 'Crystal-lined cells', cost: 240, mul: { accelBoost: 1.05, vBoost: 1.02 }, desc: 'Harder boost.' },
  { id: 'cel2', slot: 'cells', tier: 2, name: 'Veyra bloom stack', cost: 640, mul: { accelOver: 1.06, vOver: 1.03, accelBoost: 1.03 }, desc: 'Overdrive hits like a wall.' },
  { id: 'pla0', slot: 'plating', tier: 0, name: 'Freight plate', cost: 0, mul: {} },
  { id: 'pla1', slot: 'plating', tier: 1, name: 'Ribbed carbon skin', cost: 220, mul: { gripLow: 1.05, gripHigh: 1.05, vBase: 1.01 }, desc: 'Lighter, sticks to the line.' },
  { id: 'pla2', slot: 'plating', tier: 2, name: 'Ballast keel plate', cost: 380, mul: { gripLow: 1.1, gripHigh: 1.1, hoverC: 1.12, vBase: 0.98, accel: 0.98 }, desc: 'Planted and calm; heavier.' },
];
export const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));
// headline stats shown on cards, each 0..100 from handling numbers
export const STATS = [
  ['SPEED', (h) => (h.vBase - 80) / 25 * 100], ['THRUST', (h) => (h.accel - 34) / 12 * 100],
  ['TURN', (h) => (h.yawHigh - 0.8) / 0.35 * 100], ['GRIP', (h) => (h.gripHigh - 6) / 2.5 * 100], ['BOOST', (h) => (h.vBoost * h.accelBoost - 6000) / 1500 * 100], ['OVERDRIVE', (h) => (h.vOver * h.accelOver - 10000) / 3000 * 100],
];
export function cleanGarage(g = {}) {
  const owned = new Set((g.owned || []).filter((id) => PART[id])); for (const p of PARTS) if (!p.tier) owned.add(p.id);
  const equip = {}; for (const s of Object.keys(SLOTS)) { const id = g.equip?.[s]; equip[s] = id && owned.has(id) && PART[id].slot === s ? id : PARTS.find((p) => p.slot === s && !p.tier).id; }
  return { scrap: Math.max(0, Math.floor(+g.scrap || 0)), owned: [...owned], equip };
}
export function partHandling(base, garage, swap) {
  const h = { ...base }, eq = { ...cleanGarage(garage).equip, ...(swap ? { [swap.slot]: swap.id } : {}) };
  for (const id of Object.values(eq)) for (const [k, m] of Object.entries(PART[id].mul)) if (typeof h[k] === 'number') h[k] *= m;
  return h;
}
export const statsOf = (h) => STATS.map(([n, f]) => [n, Math.max(0, Math.min(100, Math.round(f(h))))]);
// scrap for a finished race: place, takedowns, overtakes; trial/workshop pay a token amount
export function raceScrap({ place = 6, field = 6, takedowns = 0, overtakes = 0, mode = 'quick' }) {
  if (mode === 'online' || mode === 'workshop') return 0;
  const podium = field > 1 ? [120, 80, 55, 35, 25, 20][place - 1] ?? 15 : 40;
  return podium + takedowns * 25 + Math.min(10, overtakes) * 6;
}
