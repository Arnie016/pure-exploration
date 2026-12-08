// TOURNAMENT — a ladder of cups. Each cup is 3–5 events across circuits and conditions; finishing order pays
// points (25/18/15/12/10/8/6), the table carries between events, and a top-three cup finish unlocks the next cup.
// Pure data + bookkeeping on PROG (persisted by the caller). Rival names are the racers' fixed names.
export const POINTS = [25, 18, 15, 12, 10, 8, 6];
export const CUPS = [
  { id: 'canopy', name: 'Canopy Cup', tier: 'BRONZE', skill: [0.86, 0.95], need: null,
    blurb: 'Local crews, borrowed parts, a jungle that wants you off the line.',
    reward: { scrap: 300, part: 'int1' },
    events: [{ circuit: 'veyra', preset: 'dusk', laps: 2 }, { circuit: 'veyra', preset: 'mist', laps: 2 }, { circuit: 'coast', preset: 'dawn', laps: 2 }] },
  { id: 'tide', name: 'Tidebreak Series', tier: 'SILVER', skill: [0.92, 1.0], need: 'canopy',
    blurb: 'The coast circuit opens to sponsored teams. Wet lines, long sweepers.',
    reward: { scrap: 650, part: 'van2', craft: 'wisp' },
    events: [{ circuit: 'coast', preset: 'afterstorm', laps: 2 }, { circuit: 'veyra', preset: 'storm', laps: 2 }, { circuit: 'highland', preset: 'ember', laps: 2 }, { circuit: 'coast', preset: 'night', laps: 2 }] },
  { id: 'crown', name: 'Crown Championship', tier: 'GOLD', skill: [0.97, 1.05], need: 'tide',
    blurb: 'Syndicate-backed pilots. They draft, they shove, they do not lift.',
    reward: { scrap: 1100, part: 'cel2', craft: 'bulwark' },
    events: [{ circuit: 'highland', preset: 'dawn', laps: 2 }, { circuit: 'veyra', preset: 'night', laps: 3 }, { circuit: 'coast', preset: 'eclipse', laps: 2 }, { circuit: 'highland', preset: 'storm', laps: 2 }] },
  { id: 'rift', name: 'Rift Grand Prix', tier: 'PLATINUM', skill: [1.0, 1.08], need: 'crown',
    blurb: 'Five rounds, every circuit, every sky. The whole moon is watching.',
    reward: { scrap: 2000, part: 'thr2', craft: 'trident' },
    events: [{ circuit: 'veyra', preset: 'dusk', laps: 3 }, { circuit: 'highland', preset: 'eclipse', laps: 2 }, { circuit: 'coast', preset: 'ember', laps: 3 }, { circuit: 'veyra', preset: 'mist', laps: 3 }, { circuit: 'highland', preset: 'night', laps: 2 }] },
];
export const CUP = Object.fromEntries(CUPS.map((c) => [c.id, c]));
export const TIER_COL = { BRONZE: '#d08a52', SILVER: '#c9d2d8', GOLD: '#f2c25a', PLATINUM: '#9fe6ff' };

export function cupUnlocked(cup, prog) { return !cup.need || (prog.cups?.[cup.need]?.best ?? 99) <= 3; }
export function startCup(prog, id) { prog.tour = { cup: id, event: 0, pts: {}, log: [] }; }
export function abandonCup(prog) { prog.tour = null; }
export const activeCup = (prog) => (prog.tour && CUP[prog.tour.cup] ? CUP[prog.tour.cup] : null);
export const currentEvent = (prog) => { const c = activeCup(prog); return c ? c.events[prog.tour.event] : null; };

// order: finishing names (P1 first). Returns points gained by each name this event.
export function recordEvent(prog, order) {
  const T = prog.tour, gained = {};
  order.forEach((name, i) => { const p = POINTS[i] ?? 0; gained[name] = p; T.pts[name] = (T.pts[name] || 0) + p; });
  T.log.push({ event: T.event, order: order.slice(), gained }); T.event++;
  return gained;
}
// undo the last recorded event (retry)
export function rollbackEvent(prog) {
  const T = prog.tour, last = T?.log.pop(); if (!last) return;
  for (const [n, p] of Object.entries(last.gained)) T.pts[n] = (T.pts[n] || 0) - p;
  T.event = last.event;
}
export function standings(prog) {
  const T = prog.tour; if (!T) return [];
  // ties broken by the better best-finish across events
  const best = (n) => Math.min(...T.log.map((l) => l.order.indexOf(n)).filter((i) => i >= 0), 99);
  return Object.entries(T.pts).sort((a, b) => b[1] - a[1] || best(a[0]) - best(b[0]));
}
export const cupDone = (prog) => { const c = activeCup(prog); return !!c && prog.tour.event >= c.events.length; };
// close the cup: returns { place, reward } and stores the best finish; rewards scale with the final place
export function finishCup(prog, playerName) {
  const c = activeCup(prog), table = standings(prog), place = table.findIndex(([n]) => n === playerName) + 1;
  const k = place === 1 ? 1 : place === 2 ? 0.6 : place === 3 ? 0.4 : 0.15;
  const reward = { scrap: Math.round(c.reward.scrap * k), part: place <= 3 ? c.reward.part : null, craft: place === 1 ? c.reward.craft : null };
  prog.cups ||= {}; const prev = prog.cups[c.id]?.best ?? 99; prog.cups[c.id] = { best: Math.min(prev, place), runs: (prog.cups[c.id]?.runs || 0) + 1 };
  prog.tour = null;
  return { cup: c, place, reward, table };
}
