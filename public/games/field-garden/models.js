// SI calculations. Display conversion happens explicitly in each model.
export const G = 6.67430e-11;
export const EPSILON = 8.8541878128e-12;
export const K = 1 / (4 * Math.PI * EPSILON);
export const GRAVITY = 9.81;
const rad = d => d * Math.PI / 180;
const result = (value, extra = {}) => ({ value, ...extra });
export function capacitor(p) {
  const capacitance = EPSILON * p.dielectric * p.area / 10000 / (p.gap / 1000);
  const charge = p.isolated ? p.savedCharge : capacitance * p.voltage;
  const voltage = charge / capacitance;
  return result(voltage, { voltage, capacitance, charge, field: voltage / (p.gap / 1000), energy: charge * voltage / 2 });
}
export function rcDischarge(charge, capacitance, resistance, elapsed) {
  return charge * Math.exp(-Math.max(0, elapsed) / (resistance * capacitance));
}
export function evaluate(id, p) {
  switch (id) {
    case 'capacitor': return capacitor(p);
    case 'coulomb': {
      const signedForce = K * p.q1 * p.q2 * 1e-12 / p.distance ** 2;
      return result(Math.abs(signedForce), { signedForce });
    }
    case 'field': return result(K * p.charge * 1e-9 / p.distance ** 2);
    case 'potential': return result(K * p.charge * 1e-9 / p.distance);
    case 'ohm': return result(p.voltage / p.resistance);
    case 'series': return result(p.voltage / (p.r1 + p.r2), { resistance: p.r1 + p.r2 });
    case 'parallel': return result(p.voltage * (1 / p.r1 + 1 / p.r2), { resistance: 1 / (1 / p.r1 + 1 / p.r2) });
    case 'power': return result(p.voltage ** 2 / p.resistance);
    case 'induction': return result(p.turns * p.area / 10000 * p.change / p.duration);
    case 'magnetic': return result(p.charge * p.speed * p.field * Math.sin(rad(p.angle)));
    case 'displacement': return result(p.velocity * p.time);
    case 'acceleration': return result(p.initial * p.time + 0.5 * p.acceleration * p.time ** 2, { final: p.initial + p.acceleration * p.time });
    case 'freefall': return result(Math.sqrt(2 * p.height / p.gravity), { speed: Math.sqrt(2 * p.height * p.gravity) });
    case 'newton': return result(p.force / p.mass);
    case 'friction': return result(p.coefficient * p.mass * GRAVITY, { acceleration: (p.force - p.coefficient * p.mass * GRAVITY) / p.mass });
    case 'hooke': return result(p.stiffness * p.extension / 100);
    case 'work': return result(p.force * p.distance * Math.cos(rad(p.angle)));
    case 'energy': return result(p.mass * GRAVITY * p.height, { speed: Math.sqrt(2 * GRAVITY * p.height) });
    case 'momentum': return result(p.mass * p.velocity);
    case 'collision': {
      const v1 = ((p.m1 - p.restitution * p.m2) * p.u1 + (1 + p.restitution) * p.m2 * p.u2) / (p.m1 + p.m2);
      const v2 = ((p.m2 - p.restitution * p.m1) * p.u2 + (1 + p.restitution) * p.m1 * p.u1) / (p.m1 + p.m2);
      return result(v2, { v1, v2, momentum: p.m1 * v1 + p.m2 * v2 });
    }
    case 'projectile': return result(p.speed ** 2 * Math.sin(2 * rad(p.angle)) / GRAVITY, { flight: 2 * p.speed * Math.sin(rad(p.angle)) / GRAVITY });
    case 'circular': return result(p.mass * p.speed ** 2 / p.radius);
    case 'gravity': return result(G * 5.9722e24 * p.planet * p.mass / (p.radius * 1000) ** 2);
    case 'pendulum': return result(2 * Math.PI * Math.sqrt(p.length / p.gravity));
    case 'torque': return result(p.force * p.length * Math.sin(rad(p.angle)));
    case 'pressure': return result(p.force / (p.area / 10000) / 1000);
    case 'buoyancy': return result(p.density * p.volume / 1000 * GRAVITY, { weight: p.mass * GRAVITY, floats: p.mass <= p.density * p.volume / 1000 });
    case 'wave': return result(p.frequency * p.wavelength);
    case 'sound': return result(10 * Math.log10((p.power / (4 * Math.PI * p.distance ** 2)) / 1e-12));
    case 'doppler': return result(p.frequency * 343 / (343 - p.speed));
    case 'standing': return result(p.harmonic * p.speed / (2 * p.length));
    case 'resonance': {
      const ratio = p.drive / p.natural;
      return result(1 / Math.sqrt((1 - ratio ** 2) ** 2 + (2 * p.damping * ratio) ** 2));
    }
    case 'reflection': return result(p.angle);
    case 'refraction': {
      const sine = p.n1 / p.n2 * Math.sin(rad(p.angle));
      return result(sine > 1 ? 90 : Math.asin(sine) * 180 / Math.PI, { totalReflection: sine > 1 });
    }
    case 'lens': return result(p.focal * p.object / (p.object - p.focal), { magnification: -p.focal / (p.object - p.focal) });
    case 'interference': return result(p.wavelength * 1e-9 * p.screen / (p.slits * 1e-3) * 1000);
    case 'diffraction': return result(Math.asin(Math.min(1, p.wavelength * 1e-9 / (p.aperture * 1e-6))) * 180 / Math.PI);
    case 'polarization': return result(100 * Math.cos(rad(p.angle)) ** 2);
    case 'expansion': return result(p.alpha * 1e-6 * p.length * p.temperature * 1000);
    case 'heat': return result(p.energy / (p.mass * p.capacity));
    case 'gas': return result(p.moles * 8.314462618 * p.temperature / (p.volume / 1000) / 1000);
    case 'gaswork': return result(p.pressure * (p.final - p.initial)); // kPa × L = J
    case 'firstlaw': return result(p.heat - p.work);
    case 'conduction': return result(p.conductivity * p.area / 10000 * p.difference / (p.thickness / 1000));
    case 'melting': return result(Math.min(1, p.energy / (p.mass * 334000)) * 100, { excess: Math.max(0, p.energy - p.mass * 334000) });
    case 'radiation': return result(5.670374419e-8 * p.emissivity * p.area * (p.temperature ** 4 - p.surroundings ** 4));
    case 'photoelectric': return result(Math.max(0, 4.135667696e-15 * p.frequency * 1e12 - p.work), { threshold: p.work / 4.135667696e-15 / 1e12 });
    case 'halflife': return result(100 * 2 ** (-p.time / p.halflife));
    case 'spectrum': {
      const energy = 13.605693 * (1 / p.lower ** 2 - 1 / p.upper ** 2);
      return result(1239.841984 / energy, { energy });
    }
    case 'massenergy': return result(p.mass * 1e-6 * 299792458 ** 2 / 1e6);
    default: throw new Error(`Unknown exhibit: ${id}`);
  }
}
export function predict(before, after) {
  if (before === after) return 'same';
  if (!Number.isFinite(before) || !Number.isFinite(after)) return after > before ? 'up' : 'down';
  const tolerance = Math.max(1e-9, Math.abs(before) * 1e-8);
  return Math.abs(after - before) <= tolerance ? 'same' : after > before ? 'up' : 'down';
}
