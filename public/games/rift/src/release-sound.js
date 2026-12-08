// Original synthesized effects for the commercial edition. No sampled recordings.
const TAU = Math.PI * 2;
const NAMES = ['amb_jungle','amb_cave','amb_lake','amb_storm','amb_rain','grind','impact_big','braam','portal','superboost','engine_start','crack_0','crack_1','rock_hit','wood_0','wood_1','splash_0','whoosh_0','whoosh_1','thunder_0','thunder_1','smash_0','smash_1','clang_0','clang_1','debris_0','debris_1','impact_0','sting_dark_0'];

export function makeReleaseSounds(ctx) {
  const out = {};
  for (let j = 0; j < NAMES.length; j++) {
    const name = NAMES[j], bed = name.startsWith('amb_') || name === 'grind';
    const duration = bed ? 6 : /thunder|braam|sting/.test(name) ? 2.4 : /portal|superboost|engine/.test(name) ? 1.4 : /splash/.test(name) ? 0.9 : 0.55;
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate), a = b.getChannelData(0);
    let seed = 721 + j * 1583, low = 0, slow = 0, phase = 0;
    const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
    for (let i = 0; i < a.length; i++) {
      const t = i / ctx.sampleRate, u = t / duration, n = random();
      low += 0.09 * (n - low); slow += 0.009 * (n - slow);
      const attack = Math.min(1, t / 0.007), decay = Math.exp(-t * (bed ? 0 : 6));
      let v = 0;
      if (bed) {
        // All beds return to silence at the seam to avoid clicks when looping.
        const seam = Math.min(1, t / 0.08, (duration - t) / 0.08);
        if (name === 'amb_jungle') v = low * 0.09 + Math.sin(TAU * (1650 * t + 5 * Math.sin(TAU * t))) * Math.pow(Math.max(0, Math.sin(TAU * t / 1.5)), 35) * 0.025;
        if (name === 'amb_cave') v = slow * 0.5 + Math.sin(TAU * 57 * t) * 0.022;
        if (name === 'amb_lake') v = low * (0.18 + 0.08 * Math.sin(TAU * t / 3));
        if (name === 'amb_storm') v = slow * 0.65 + Math.sin(TAU * 37 * t) * 0.015;
        if (name === 'amb_rain') v = (n - low) * 0.04 + low * 0.08;
        if (name === 'grind') v = low * 0.55 + Math.sin(TAU * 121 * t) * 0.08 * (0.5 + 0.5 * Math.sin(TAU * 29 * t));
        v *= seam;
      } else if (/whoosh|portal|superboost|engine_start/.test(name)) {
        phase += TAU * (name === 'portal' ? 190 + 600 * u : 85 + 850 * u * u) / ctx.sampleRate;
        v = (low * 0.55 + Math.sin(phase) * 0.085) * Math.sin(Math.PI * u) ** 1.6;
      } else if (/clang/.test(name)) {
        const f = 330 + j * 11;
        v = (Math.sin(TAU * f * t) * 0.2 + Math.sin(TAU * f * 2.71 * t) * 0.13 + Math.sin(TAU * f * 4.13 * t) * 0.06 + n * 0.04) * decay * attack;
      } else if (/wood|crack|debris/.test(name)) {
        v = (low * 0.9 + Math.sin(TAU * (140 + j * 7) * t) * 0.16) * Math.exp(-t * 18) * attack;
      } else if (/splash/.test(name)) {
        v = (low * 0.6 + n * 0.07) * Math.exp(-t * 5) * Math.min(1, t / 0.02);
      } else if (/thunder|braam|sting/.test(name)) {
        v = (slow * 1.3 + Math.sin(TAU * (42 * t - 3 * t * t)) * 0.12 + low * 0.14) * Math.exp(-t * 1.8) * Math.min(1, t / 0.04);
      } else {
        v = (Math.sin(TAU * (90 * t - 35 * t * t)) * 0.3 + low * 0.65 + n * 0.04) * decay * attack;
      }
      a[i] = Math.max(-0.65, Math.min(0.65, v));
    }
    out[name] = b;
  }
  return out;
}
