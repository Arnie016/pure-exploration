// Workshop-only setup. Stock races keep the original physics until balancing.
export const TUNE_OPTIONS = {
  brakes: ['Progressive', 'Standard', 'Hard bite'],
  gearing: ['Short', 'Balanced', 'Long'],
  grip: ['Loose', 'Neutral', 'Planted'],
};
export const FINE_TUNE = {
  steering: { label: 'Steering authority', min: 70, max: 130, stock: 100, unit: '%', help: 'Higher turns harder; lower keeps fast corners calmer.' },
  response: { label: 'Steering response', min: 60, max: 150, stock: 100, unit: '%', help: 'Higher reaches your steering command sooner.' },
  assist: { label: 'Route assistance', min: 0, max: 100, stock: 65, unit: '%', help: 'Lower gives you more responsibility for following bends.' },
  drift: { label: 'Drift rotation', min: 70, max: 140, stock: 100, unit: '%', help: 'Higher rotates faster and loosens the tail under airbraking.' },
  damping: { label: 'Hover damping', min: 80, max: 125, stock: 100, unit: '%', help: 'Higher settles vertical movement sooner after a landing.' },
  brakeTrim: { label: 'Brake fine trim', min: 80, max: 120, stock: 100, unit: '%', help: 'Fine adjustment on top of the selected brake package.' },
};
export const STOCK_TUNE = { brakes: 1, gearing: 1, grip: 1, ...Object.fromEntries(Object.entries(FINE_TUNE).map(([k,v]) => [k,v.stock])) };
export const TUNE_PRESETS = {
  precision: { ...STOCK_TUNE, grip: 2, steering: 85, response: 115, damping: 115 },
  drift: { ...STOCK_TUNE, gearing: 0, grip: 0, assist: 35, drift: 125, steering: 110 },
  sprint: { ...STOCK_TUNE, gearing: 2, steering: 80, response: 90, drift: 85 },
};
export function cleanTune(value = {}) {
  const clean = Object.fromEntries(Object.keys(TUNE_OPTIONS).map(k => [k,
    Number.isInteger(value?.[k]) && value[k] >= 0 && value[k] <= 2 ? value[k] : 1]));
  for (const [k, rule] of Object.entries(FINE_TUNE)) clean[k] = typeof value?.[k] === 'number' && Number.isFinite(value[k]) ? Math.round(Math.max(rule.min, Math.min(rule.max, value[k]))) : rule.stock;
  return clean;
}
export function tunedHandling(base, value) {
  const t = cleanTune(value), h = { ...base };
  h.brake *= [0.8, 1, 1.2][t.brakes];
  const thrust = [1.12, 1, 0.9][t.gearing], speed = [0.94, 1, 1.05][t.gearing];
  for (const k of ['accel', 'accelBoost', 'accelOver']) h[k] *= thrust;
  const stability = [0.84, 1, 1.16][t.grip], aero = [1.025, 1, 0.97][t.grip];
  for (const k of ['vBase', 'vBoost', 'vOver']) h[k] *= speed * aero;
  h.gripLow *= stability; h.gripHigh *= stability;
  h.yawLow *= t.steering / 100; h.yawHigh *= t.steering / 100;
  h.yawResponse *= t.response / 100;
  h.curveAssist = t.assist / 100;
  h.airbrakeYaw *= t.drift / 100;
  h.airbrakeGrip *= 1 - (t.drift - 100) / 200;
  h.hoverC *= t.damping / 100;
  h.brake *= t.brakeTrim / 100;
  return h;
}
