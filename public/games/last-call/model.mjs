// Last Call at the Flamingo. Original bounded simulation; no network or player tracking.
export const SHIFT_SECONDS = 240;
export const MAX_GUESTS = 38;
export const EXIT = { x: 0, z: 16 };
export const ROOMS = [
  { id: 'dance', name: 'Dance floor', x: 0, z: -3, w: 15, d: 14 },
  { id: 'bar', name: 'The bar', x: -12, z: -4, w: 8, d: 14 },
  { id: 'vip', name: 'VIP', x: 12, z: -6, w: 8, d: 10 },
  { id: 'bath', name: 'Bathrooms', x: 12, z: 8, w: 8, d: 12 },
  { id: 'alley', name: 'Smoking alley', x: -12, z: 10, w: 8, d: 9 },
  { id: 'door', name: 'Front door', x: 0, z: 12, w: 14, d: 10 },
];
export const COLLIDERS = [
  { x: -17, z: 0, w: .5, d: 36 }, { x: 17, z: 0, w: .5, d: 36 },
  { x: 0, z: -15, w: 35, d: .5 },
  { x: -8, z: -11, w: .45, d: 8 }, { x: -8, z: 5, w: .45, d: 12 },
  { x: 8, z: -11, w: .45, d: 8 }, { x: 8, z: 4, w: .45, d: 8 },
  { x: 13, z: 1, w: 8, d: .45 },
  { x: -13.4, z: -4, w: 2.4, d: 12 },
  { x: -2.7, z: -12.5, w: 5, d: 2 },
  { x: 12.9, z: -10, w: 5.5, d: 1.7 },
  { x: 13.6, z: -3, w: 3.8, d: 1.2 },
  { x: 14.2, z: 10, w: 3, d: 5 },
  { x: 11, z: 6.8, w: 1.7, d: 1.5 },
];
export function rng(seed) { let n = seed >>> 0; return () => { n += 0x6D2B79F5; let t = n; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function blocks(x, z, radius = .36) { return COLLIDERS.some(c => Math.abs(x - c.x) < c.w / 2 + radius && Math.abs(z - c.z) < c.d / 2 + radius); }
export function moveEntity(entity, dx, dz) {
  const x = clamp(entity.x + dx, -16.3, 16.3), z = clamp(entity.z + dz, -14.3, 17.3);
  if (!blocks(x, entity.z)) entity.x = x;
  if (!blocks(entity.x, z)) entity.z = z;
}
export function walkRoute(entity, destination = EXIT) {
  // A small static navigation grid avoids closing-time guests taking a straight
  // line through the bar counter or an alley partition. Compute once per shift.
  const cells = [];
  for (let x = -16; x <= 16; x++) for (let z = -14; z <= 17; z++) if (!blocks(x, z, .42)) cells.push({ x, z });
  const start = cells.reduce((best, c) => distance(entity, c) < distance(entity, best) ? c : best, cells[0]);
  const key = p => `${p.x},${p.z}`, walkable = new Set(cells.map(key)), queue = [start], came = new Map([[key(start), null]]);
  let goal = null;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]; if (distance(p, destination) < .8) { goal = p; break; }
    for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const n = { x: p.x + dx, z: p.z + dz }, k = key(n); if (walkable.has(k) && !came.has(k)) { came.set(k, p); queue.push(n); } }
  }
  if (!goal) return [];
  const path = []; for (let p = goal; p; p = came.get(key(p))) path.unshift(p);
  return path;
}
export function exitRoute(entity) { return walkRoute(entity, EXIT); }
const PROFILES = [
  { name: 'Mara', kind: 'plant', color: '#df486f', hair: '#2b181a', ego: .52, fear: .65, line: 'It looked lonely. I am providing a service.' },
  { name: 'Vincent', kind: 'vip', color: '#d1a958', hair: '#352117', ego: .95, fear: .36, line: 'I know the owner. In a very theoretical sense.' },
  { name: 'June', kind: 'dj', color: '#a86ac7', hair: '#5e3527', ego: .62, fear: .72, line: 'One request. Seventeen minutes. Mostly flute.' },
  { name: 'Derek', kind: 'argument', color: '#529499', hair: '#3b2019', ego: .8, fear: .5, line: 'He looked at my drink. Aggressively.' },
  { name: 'Nico', kind: 'bar', color: '#c07649', hair: '#2a1515', ego: .85, fear: .44, line: 'This is a stage with exceptional catering.' },
  { name: 'Bea', kind: 'bath', color: '#5e84c2', hair: '#2d1729', ego: .3, fear: .81, line: 'I have established a tenancy in cubicle two.' },
  { name: 'Ollie', kind: 'sleep', color: '#839b62', hair: '#937143', ego: .25, fear: .85, line: 'Five minutes. My soul is buffering.' },
  { name: 'Tess', kind: 'stool', color: '#c2b6da', hair: '#241a1b', ego: .7, fear: .55, line: 'We bonded. It is emotionally my chair now.' },
];
const INCIDENTS = {
  plant: { title: 'The plant is not free.', room: 'vip', x: 10.2, z: -6.4, severity: 1 },
  vip: { title: 'Unlicensed confidence in VIP.', room: 'vip', x: 9.8, z: -1.8, severity: 1 },
  dj: { title: 'The DJ is not taking requests.', room: 'dance', x: 2.6, z: -11, severity: 1 },
  argument: { title: 'Two egos. One functioning brain cell.', room: 'dance', x: 3.3, z: 1, severity: 2 },
  bar: { title: 'The bar is not a podium.', room: 'bar', x: -11.4, z: -5.4, severity: 2 },
  bath: { title: 'This is a bathroom, not Airbnb.', room: 'bath', x: 13.7, z: 5.1, severity: 1 },
  sleep: { title: 'Rescue the horizontal philosopher.', room: 'vip', x: 11.7, z: -9, severity: 1 },
  stool: { title: 'Put the furniture back.', room: 'alley', x: -11.2, z: 9.9, severity: 1 },
};
const EVENTS = [
  { id: 'clowns', title: 'A clown convention has escaped its conference.', line: 'Radio: Three clowns. One tiny car. Absolutely no plan.', room: 'dance' },
  { id: 'power', title: 'The electricity has resigned.', line: 'Radio: Backup lights are on. The DJ is negotiating with a socket.', room: 'dance' },
  { id: 'aliens', title: 'Intergalactic hygiene inspection.', line: 'Radio: Green gentlemen in the alley. They want to see the bathrooms.', room: 'alley' },
  { id: 'raid', title: 'Surprise safety inspection.', line: 'Radio: Tactical unit at the door. Apparently confetti needs a permit.', room: 'door' },
  { id: 'wedding', title: 'The wedding afterparty found us.', line: 'Radio: The bride has lost a groom. Nobody accept a deposit.', room: 'bar' },
];
function roomFor(kind) { return INCIDENTS[kind]?.room || 'dance'; }
export class Club {
  constructor(seed = 1573, shift = 1, memory = {}) {
    this.seed = seed; this.shift = shift; this.random = rng(seed + shift * 1009);
    this.time = 0; this.done = false; this.closing = false; this.lastEvent = null;
    this.player = { x: -.8, z: 12.3, yaw: Math.PI, stamina: 100, will: 100 };
    this.memory = structuredClone(memory); this.guests = []; this.messes = []; this.barriers = [];
    this.escortId = null; this.nextIncident = 8; this.nextArrival = 18; this.nextEvent = 55;
    this.nextId = 1; this.nextMess = 1; this.flash = 0;
    this.stats = { settled: 0, ejected: 0, cleaned: 0, helped: 0, damage: 0, complaints: 0, inspected: 0, events: 0 };
    this.messages = [{ at: 0, text: 'Radio: Welcome back. Keep the club functioning. Try not to take it personally.' }];
    for (let i = 0; i < 28; i++) this.spawnGuest(i < 8 ? PROFILES[i] : null);
    this.makeMess(-4.2, 8.5, 'spill');
    // One clear practice encounter near the entry before the night escalates.
    const first = this.guests[7]; first.x = 1.7; first.z = 8.3; this.activate(first, 'stool');
  }
  say(text) { this.messages.push({ at: this.time, text }); if (this.messages.length > 8) this.messages.shift(); }
  spawnGuest(profile, special = null) {
    if (this.guests.filter(g => g.state !== 'gone').length >= MAX_GUESTS) return null;
    const i = this.guests.length;
    const p = profile || { name: ['Alex', 'Robin', 'Sam', 'Charlie', 'Casey', 'Drew', 'Jules', 'Rory'][i % 8], kind: ['dj', 'argument', 'bar', 'bath', 'vip'][i % 5], color: ['#797ed0', '#cf7459', '#9fa65c', '#569f98', '#cd5c83'][i % 5], hair: ['#211921', '#6b4935', '#8d704a'][i % 3], ego: .2 + this.random() * .7, fear: .4 + this.random() * .5, line: 'I was not aware there would be consequences.' };
    const room = ROOMS.find(r => r.id === (i < 8 ? roomFor(p.kind) : ['dance', 'dance', 'bar', 'vip', 'alley', 'bath'][i % 6]));
    let x, z; let tries = 0;
    do { x = room.x + (this.random() - .5) * (room.w - 2); z = room.z + (this.random() - .5) * (room.d - 2); } while (blocks(x, z) && ++tries < 40);
    if (blocks(x, z)) { x = 0; z = 4 + this.random() * 3; }
    const g = { id: this.nextId++, name: p.name, regular: !!profile, kind: p.kind, color: p.color, hair: p.hair, ego: p.ego, fear: p.fear, line: p.line, x, z, homeX: x, homeZ: z, room: room.id, yaw: this.random() * Math.PI * 2, energy: .45 + this.random() * .5, sober: .65 + this.random() * .3, state: 'social', warnings: 0, incident: null, incidentAge: 0, resist: 0, stumble: 0, special, removed: false, target: null, calmUntil: 0 };
    this.guests.push(g); return g;
  }
  activate(g, kind) {
    const incident = INCIDENTS[kind]; if (!incident) return;
    g.kind = kind; g.state = 'trouble'; g.incident = { ...incident }; g.incidentAge = 0;
    if (!(this.time < 1 && kind === 'stool')) { g.x = incident.x; g.z = incident.z; }
    g.target = null; g.room = incident.room;
  }
  makeMess(x, z, type = 'spill') {
    if (this.messes.length >= 24) return;
    this.messes.push({ id: this.nextMess++, x, z, type, cleaned: false, protected: false, progress: 0 });
  }
  activeIncidents() { return this.guests.filter(g => g.state === 'trouble' || g.state === 'escort').length; }
  functionality() { return Math.round(clamp(100 - this.activeIncidents() * 5 - this.messes.filter(m => !m.cleaned).length * 2 - this.stats.damage * 2 - this.stats.complaints * 2, 0, 100)); }
  nearestGuest(range = 2.7) { let target = null, best = range; for (const g of this.guests) { if (g.state === 'gone') continue; const d = distance(this.player, g); if (d < best) { best = d; target = g; } } return target; }
  nearestMess(range = 2.7) { return this.messes.filter(m => !m.cleaned && distance(this.player, m) < range).sort((a, b) => distance(this.player, a) - distance(this.player, b))[0] || null; }
  settle(g, why) { if (g.incident) this.stats.settled++; if (this.escortId === g.id) this.escortId = null; g.incident = null; g.state = 'social'; g.warnings = 0; g.calmUntil = this.time + 42; g.incidentAge = 0; this.say(why); }
  talk(g) {
    if (!g || distance(this.player, g) > 3 || g.state === 'gone') return false;
    if (!g.incident) { this.say(`${g.name}: ${g.regular && this.memory[g.name]?.ejected ? 'Yes, I remember the exit. You made your point.' : 'Everything is fine. A legally cautious level of fine.'}`); return true; }
    if (g.kind === 'sleep') { this.say(`${g.name}: Five minutes. My soul is buffering. Try first aid or some water.`); return true; }
    if (g.warnings > 0 || g.fear - g.ego > .12) { this.settle(g, `${g.name}: Fine. ${g.kind === 'plant' ? 'The plant stays. Our love survives distance.' : 'I will be normal. Briefly.'}`); }
    else { g.warnings = 1; this.say(`${g.name}: ${g.line}  •  Give a warning, water, or escort them out.`); }
    return true;
  }
  warn(g) {
    if (!g || distance(this.player, g) > 3 || !g.incident) { this.say('Radio: A warning usually needs a problem attached.'); return false; }
    g.warnings++; g.fear = clamp(g.fear + .2, 0, 1);
    if (g.warnings >= 2 && g.kind !== 'sleep' && g.sober > .45) this.settle(g, `${g.name}: All right. The furniture can keep its job.`);
    else this.say(`You: Last warning, ${g.name}. The exit is not a philosophical concept.`);
    return true;
  }
  useTool(tool, g = this.nearestGuest(), m = this.nearestMess()) {
    if (this.done) return false;
    if (tool === 'hand') return this.talk(g);
    if (tool === 'mop' || tool === 'broom') {
      if (!m) { this.say('No mess within reach. Management is suspicious.'); return false; }
      if ((tool === 'mop') !== (m.type === 'spill')) { this.say(m.type === 'spill' ? 'That is a wet job. Use the mop.' : 'Glass needs the broom. Save your hands.'); return false; }
      m.cleaned = true; this.stats.cleaned++; this.player.stamina = Math.max(0, this.player.stamina - 3); this.say('One small victory over the floor.'); return true;
    }
    if (tool === 'sign') {
      if (!m) { this.say('Find a spill before installing its tiny lawyer.'); return false; }
      m.protected = true; this.say('Wet floor sign deployed. Civilization has a spokesperson.'); return true;
    }
    if (tool === 'rope') {
      if (this.barriers.length >= 3) this.barriers.shift();
      this.barriers.push({ x: this.player.x, z: this.player.z, until: this.time + 35 });
      this.say('A rope barrier. Somehow more persuasive than a complete sentence.'); return true;
    }
    if (!g || distance(this.player, g) > 3 || g.state === 'gone') { this.say('Walk closer to a guest first.'); return false; }
    if (tool === 'water') { g.sober = clamp(g.sober + .3, 0, 1); g.fear = clamp(g.fear + .14, 0, 1); this.stats.helped++; if (g.incident && (g.kind === 'sleep' || g.ego < .7 || g.warnings > 0)) this.settle(g, `${g.name}: Water. A scandalously effective plot twist.`); else this.say(`${g.name}: Thank you. I will postpone my next terrible decision.`); return true; }
    if (tool === 'breath') { this.stats.inspected++; this.say(`${g.name}: ${g.sober > .7 ? 'Steady enough to listen.' : g.sober > .45 ? 'Unsteady. Water and a quiet conversation may help.' : 'Very unsteady. Get them somewhere safe.'}  •  ${g.warnings ? 'Already warned.' : 'No warning yet.'}`); return true; }
    if (tool === 'aid') { if (g.kind === 'sleep' && g.incident || g.stumble > 0) { g.stumble = 0; g.energy = .75; this.stats.helped++; this.settle(g, `${g.name}: I am upright. It is an ambitious start.`); return true; } this.say('They are awake and steady. Water is a better first move.'); return false; }
    if (tool === 'ties') { if (!g.incident || g.kind !== 'argument' || g.warnings === 0) { this.say('Restraints are for an escalating fight after a warning. Use words first.'); return false; } g.resist = 0; g.fear = 1; return this.grab(g); }
    return false;
  }
  grab(g = this.nearestGuest()) {
    if (this.escortId !== null) { const held = this.guests.find(g => g.id === this.escortId); if (held) { held.state = held.incident ? 'trouble' : 'social'; held.resist = 0; } this.escortId = null; this.say('Released. A surprising display of professional restraint.'); return true; }
    if (!g || distance(this.player, g) > 3) { this.say('Walk closer before starting an escort.'); return false; }
    if (!g.incident) { this.stats.complaints++; this.say('They were behaving. Management has acquired a new complaint.'); return false; }
    if (g.kind === 'sleep') { this.say('Help them wake safely with water or first aid.'); return false; }
    this.escortId = g.id; g.state = 'escort'; g.resist = clamp(g.ego * (1 - g.fear) + (g.warnings ? .1 : .35), 0, .85); g.target = null;
    this.say(`${g.name}: ${g.resist > .4 ? 'I am making this unnecessarily difficult.' : 'Fine. I have other places to be disappointing.'}  •  Walk them to the glowing front exit.`); return true;
  }
  backup() {
    if (this.escortId !== null) { const held = this.guests.find(g => g.id === this.escortId); held.resist = Math.max(0, held.resist - .55); this.say('Radio: Backup has your other elbow. Keep walking.'); return true; }
    const g = this.nearestGuest(); if (g?.incident) { g.fear = 1; this.warn(g); this.say('Radio: Security is standing nearby, quietly ruining their confidence.'); return true; }
    if (this.lastEvent && this.time < this.lastEvent.until) { this.lastEvent.until = this.time; this.stats.events++; this.say('Radio: Incident contained. Put that one on the brochure.'); return true; }
    this.say('Radio: Quiet for now. Check the bar, the bathroom, and the people carrying furniture.'); return false;
  }
  eject(g) { g.state = 'gone'; g.removed = true; this.escortId = null; this.stats.ejected++; if (g.regular) { const record = this.memory[g.name] || { ejected: 0, visits: 0 }; record.ejected++; this.memory[g.name] = record; } this.say(`${g.name}: I will be back.  •  You: Excellent. We can rehearse the same conversation.`); }
  event() {
    const e = EVENTS[Math.floor(this.random() * EVENTS.length)]; this.lastEvent = { ...e, until: this.time + 28 }; this.say(e.line);
    const room = ROOMS.find(r => r.id === e.room);
    if (e.id === 'clowns' || e.id === 'aliens' || e.id === 'raid') for (let i = 0; i < 3; i++) { const g = this.spawnGuest(null, e.id === 'aliens' ? 'alien' : e.id === 'raid' ? 'security' : 'clown'); if (g) { g.name = e.id === 'aliens' ? `Inspector ${i + 1}` : e.id === 'raid' ? `Officer ${i + 1}` : `Clown ${i + 1}`; g.x = room.x + i - 1; g.z = room.z + 1; g.homeX = g.x; g.homeZ = g.z; g.kind = e.id === 'aliens' ? 'bath' : 'dj'; g.incident = { title: e.title, severity: 1 }; g.state = 'trouble'; } }
    this.makeMess(-4 + this.random() * 8, -4 + this.random() * 8, this.random() > .4 ? 'spill' : 'glass');
  }
  tick(dt, input = {}) {
    if (this.done) return;
    dt = clamp(dt, 0, .05); this.time += dt; this.flash = Math.max(0, this.flash - dt);
    const p = this.player, motion = Math.hypot(input.x || 0, input.z || 0), run = input.run && p.stamina > 8;
    if (motion > 0) { const speed = (run ? 5.1 : 3.2) * (this.escortId !== null ? .65 : 1); moveEntity(p, (input.x || 0) / motion * speed * dt, (input.z || 0) / motion * speed * dt); p.yaw = Math.atan2(input.x || 0, input.z || 0); p.stamina = clamp(p.stamina + (run ? -12 : 2) * dt, 0, 100); }
    else p.stamina = clamp(p.stamina + 6 * dt, 0, 100);
    p.will = clamp(100 - this.time / SHIFT_SECONDS * 24 - this.activeIncidents() * 4 - this.stats.complaints * 5 + this.stats.settled * 1.2, 10, 100);
    if (this.time >= this.nextIncident && !this.closing) {
      const candidates = this.guests.filter(g => g.state === 'social' && this.time > g.calmUntil && !g.special);
      if (candidates.length && this.activeIncidents() < (this.time < 60 ? 2 : this.time < 140 ? 4 : 6)) { const candidate = candidates[Math.floor(this.random() * candidates.length)]; this.activate(candidate, candidate.kind); }
      this.nextIncident = this.time + (this.time < 60 ? 21 : this.time < 140 ? 15 : 11);
    }
    if (this.time >= this.nextArrival && !this.closing) { this.spawnGuest(null); this.nextArrival = this.time + 22; }
    if (this.time >= this.nextEvent && !this.closing) { this.event(); this.nextEvent = this.time + 65; }
    if (this.time > SHIFT_SECONDS - 32 && !this.closing) { this.closing = true; this.lastEvent = null; this.say('Radio: Lights on. Music off. Get everyone out. It is no longer yesterday.'); for (const g of this.guests) if (g.state !== 'gone' && g.state !== 'escort') { g.state = 'leaving'; g.exitPath = exitRoute(g); } }
    this.barriers = this.barriers.filter(b => b.until > this.time);
    for (const g of this.guests) {
      if (g.state === 'gone') continue;
      g.sober = Math.max(.25, g.sober - dt * .0015); g.stumble = Math.max(0, g.stumble - dt);
      if (g.state === 'escort') {
        const dx = p.x - Math.sin(p.yaw) * 1.1 - g.x, dz = p.z - Math.cos(p.yaw) * 1.1 - g.z;
        const gap = Math.hypot(dx, dz), speed = Math.min(6.5, gap * (3.2 - g.resist * 2));
        if (gap > .1) { moveEntity(g, dx / gap * speed * dt, dz / gap * speed * dt); g.yaw = Math.atan2(dx, dz); }
        if (distance(g, EXIT) < 2.5 && distance(p, EXIT) < 2.6) this.eject(g);
        continue;
      }
      if (g.state === 'trouble') {
        g.incidentAge += dt;
        if (g.incidentAge > 28 && g.incidentAge % 22 < dt && this.time < SHIFT_SECONDS - 32) { this.makeMess(g.x + .5, g.z, g.kind === 'argument' ? 'glass' : 'spill'); this.stats.damage++; this.flash = .6; this.say(g.kind === 'argument' ? 'A crash, somewhere inside. An ego has become a floor hazard.' : 'Something hit the floor. Probably not a responsible decision.'); }
        continue;
      }
      if (g.state === 'leaving') {
        if (!g.exitPath) g.exitPath = exitRoute(g);
        while (g.exitPath.length > 1 && distance(g, g.exitPath[0]) < .25) g.exitPath.shift();
        this.walk(g, g.exitPath[0] || EXIT, dt, 1.8); if (distance(g, EXIT) < 2.1) g.state = 'gone'; continue;
      }
      if (!g.target || distance(g, g.target) < .5) {
        g.target = { x: g.homeX + (this.random() - .5) * 3.2, z: g.homeZ + (this.random() - .5) * 3.2 };
        if (blocks(g.target.x, g.target.z)) g.target = { x: g.homeX, z: g.homeZ };
      }
      this.walk(g, g.target, dt, .32 + g.energy * .3);
      for (const m of this.messes) if (!m.cleaned && !m.protected && distance(g, m) < .45 && g.stumble <= 0 && g.sober < .7) { g.stumble = 2; break; }
    }
    if (this.time >= SHIFT_SECONDS) { this.done = true; for (const g of this.guests) if (g.regular) { const record = this.memory[g.name] || { ejected: 0, visits: 0 }; record.visits++; this.memory[g.name] = record; } }
  }
  walk(g, target, dt, speed) {
    const dx = target.x - g.x, dz = target.z - g.z, d = Math.hypot(dx, dz);
    if (d < .05) return;
    if (this.barriers.some(b => distance(g, b) < 1.3 && g.state === 'social')) { g.target = { x: g.homeX, z: g.homeZ }; return; }
    const oldX = g.x, oldZ = g.z; moveEntity(g, dx / d * speed * dt, dz / d * speed * dt); g.yaw = Math.atan2(dx, dz);
    if (oldX === g.x && oldZ === g.z) g.target = null;
  }
  report() {
    const points = this.stats.settled * 5 + this.stats.cleaned * 3 + this.stats.helped * 2 + this.stats.ejected * 3 - this.stats.damage * 2 - this.stats.complaints * 7;
    return { shift: this.shift, points, grade: points > 65 ? 'A' : points > 35 ? 'B' : points > 12 ? 'C' : 'D', stats: { ...this.stats }, summary: this.stats.complaints > 2 ? 'The floor survived. Customer relations have requested a lawyer.' : this.stats.damage > 5 ? 'Nobody stole the building. Management calls this progress.' : 'A surprisingly functional disaster. You may be invited back.' };
  }
}
