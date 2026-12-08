// Bounded directional swell for the existing WebGL lake. This is not FFT.
// Shared coefficients keep the CPU verifier and GPU displacement in agreement.
export const LAKE_WAVES = [
  { dx: 0.8, dz: 0.6, length: 112, amplitude: 0.40, phase: 0.0 },
  { dx: -0.6, dz: 0.8, length: 64, amplitude: 0.22, phase: 1.7 },
  { dx: 1, dz: 0, length: 38, amplitude: 0.12, phase: 3.1 },
  { dx: 0, dz: -1, length: 24, amplitude: 0.06, phase: 0.8 },
];

export function sampleLakeWave(x, z, time, storm = 0) {
  const strength = 0.45 + 0.55 * Math.min(1, Math.max(0, storm));
  let height = 0, slopeX = 0, slopeZ = 0;
  for (const w of LAKE_WAVES) {
    const k = 2 * Math.PI / w.length;
    const phase = k * (w.dx * x + w.dz * z) - Math.sqrt(9.81 * k) * time + w.phase;
    const a = w.amplitude * strength;
    height += a * Math.sin(phase);
    slopeX += w.dx * k * a * Math.cos(phase);
    slopeZ += w.dz * k * a * Math.cos(phase);
  }
  return { height, slopeX, slopeZ };
}

const gl = n => Number(n).toFixed(8);
export const LAKE_WAVE_GLSL = `
vec3 lakeWave(vec2 p, float time, float storm) {
  vec3 wave = vec3(0.0);
  float strength = mix(0.45, 1.0, clamp(storm, 0.0, 1.0));
  ${LAKE_WAVES.map(w => {
    const k = 2 * Math.PI / w.length;
    return `{ vec2 d = vec2(${gl(w.dx)}, ${gl(w.dz)});
      float phase = ${gl(k)} * dot(d, p) - ${gl(Math.sqrt(9.81 * k))} * time + ${gl(w.phase)};
      wave.x += ${gl(w.amplitude)} * sin(phase);
      wave.yz += d * ${gl(k * w.amplitude)} * cos(phase); }`;
  }).join('\n')}
  return wave * strength;
}`;
