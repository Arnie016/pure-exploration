// Shared ordered race gates. Used by the browser and the room server.
export const forwardDistance = (from, to, length) => ((to - from) % length + length) % length;
export function makeGates(track) {
  const gates = [], L = track.main.length;
  for (let d = 360; d < L - 180; d += 420) {
    const s = (track.startS + d) % L;
    if (track.forks.some(f => s > f.mainForkS - 110 && s < f.mainEndS + 110)) continue;
    const i = Math.min(track.main.n - 1, Math.floor(s / 2));
    gates.push({ s, halfWidth: Math.max(10, track.main.hw[i] - 4) });   // gate spans the drivable width: wide coast/highland lines are legal
  }
  gates.push({ s: track.startS, halfWidth: Math.max(10, track.main.hw[35] - 3), finish: true });
  return gates;
}
export function newGateState() { return { next: 0, laps: 0, passed: 0, missed: false, done: false }; }
export function advanceGate(state, gates, previous, current, length, laps) {
  if (state.done || state.missed || !previous || current.path !== 'main' || previous.path !== 'main') return null;
  const travel = forwardDistance(previous.s, current.s, length), gate = gates[state.next];
  const distance = forwardDistance(previous.s, gate.s, length);
  if (travel > 180 || distance > travel || distance < 0.001) return null;
  const f = travel > 0 ? distance / travel : 0;
  const x = previous.x + (current.x - previous.x) * f;
  if (Math.abs(x) > gate.halfWidth || current.h > 18) { state.missed = true; return 'miss'; }
  state.passed++; state.next++;
  if (state.next === gates.length) { state.next = 0; state.laps++; state.done = state.laps >= laps; }
  return state.done ? 'finish' : 'gate';
}
