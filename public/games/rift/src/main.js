import { createRaceGuide } from './race-guide.js';
import { createFriends } from './friends.js';
import { createPursuit } from './pursuit.js';
import { MISSIONS, missionFor, recordCheckpoint, storySucceeded, SCENES, playScene } from './campaign.js';
import { installInstruments, renderRouteBrief } from './garage-instruments.js';
// EMBERWAKE — orchestration: boot, game states, cameras, race flow, story, events → FX/audio, SIM API.
import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, damp, smoothstep, noise2, rng } from './util.js';
import { buildTrack, CIRCUITS, ZONE, newFrame, STEP } from './track.js';
import { G, buildTextures, addBlend } from './materials.js';
import { buildTerrain, buildSky, buildLayers, buildWater, buildRain, buildMotes, buildLights, makeEnvState, applyEnv, PRESETS, SKY, WAKE } from './world.js';
import { buildProps } from './props.js';
import { buildLivingWorld } from './living-world.js';
import { Racer, LIVERIES, aiDrive, contacts, V_OVER, TENDENCY, HANDLING, loadShipAsset, shipAsset, seedSim, buildShipModel, buildShipModelGLB } from './ships.js';
import { Hangar, VIEW_KEYS } from './hangar.js';
import { TUNE_OPTIONS, FINE_TUNE, TUNE_PRESETS, STOCK_TUNE, cleanTune, tunedHandling } from './tuning.js';
import { loadTerrainTextures } from './terrain-tex.js';
import { FX, Cracks } from './fx.js';
import { DriveHud } from './drive-hud.js';
import { Minimap } from './minimap.js';
import { SLOTS, PARTS, PART, cleanGarage, partHandling, statsOf, raceScrap } from './parts.js';
import { fitKit, slotPoint } from './ship-kit.js';
import { createGunsmith } from './gunsmith.js';
import { CUPS, CUP, TIER_COL, POINTS, cupUnlocked, startCup, abandonCup, activeCup, currentEvent, recordEvent, rollbackEvent, standings, cupDone, finishCup } from './tournament.js';
const tierOf = (id) => PART[id]?.tier ?? 0;
const STOCK_EQUIP = Object.fromEntries(Object.keys(SLOTS).map((k) => [k, PARTS.find((p) => p.slot === k && !p.tier).id]));
import { Feedback, materialOf, TIER } from './feedback.js';
import { Post } from './post.js';
import { Audio } from './audio.js';
import { UI, fmtTime } from './ui.js';

// ---------- settings ----------
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = { post: 1, fov: 68, quality: TOUCH ? 0 : 1, master: 8, music: 5, sfx: 7, uiSound: 7, ambience: 2, steering: 0, motion: reduced ? 0 : 1, shake: reduced ? 0 : 1, callouts: 1, autothrust: TOUCH ? 1 : 0, rumble: 1 };
let SET = { ...DEF };
try { Object.assign(SET, JSON.parse(localStorage.getItem('ew_v02_settings') || localStorage.getItem('ew_settings') || '{}')); } catch (e) { /* storage blocked */ }
const saveSet = () => { try { localStorage.setItem('ew_v02_settings', JSON.stringify(SET)); } catch (e) { /* ignore */ } };
let PROG = { unlocked: 1 };
try { Object.assign(PROG, JSON.parse(localStorage.getItem('ew_v02_progress') || localStorage.getItem('ew_progress') || '{}')); } catch (e) { /* ignore */ }
PROG.garage = cleanGarage(PROG.garage);
const saveProg = () => { try { localStorage.setItem('ew_v02_progress', JSON.stringify(PROG)); } catch (e) { /* ignore */ } };
// speed-feel presets: FOV gain with speed / boost / overdrive, punch scale, shake, lens streaks, accel stretch
const SPEEDFX = [
  { sp: 6, boost: 1, over: 3, kick: 0.2, cap: 12, shake: 0.5, streaks: 0, stretch: 0 },
  { sp: 18, boost: 5, over: 10, kick: 0.7, cap: 28, shake: 1, streaks: 1, stretch: 1 },
  { sp: 26, boost: 8, over: 14, kick: 1.0, cap: 36, shake: 1.45, streaks: 1.8, stretch: 1.5 },
];
const QNAME = ['low', 'medium', 'high'];
const quality = QNAME[SET.quality] || 'medium';
const qs = new URLSearchParams(location.search);

// ---------- renderer ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 1.75 : quality === 'low' ? 1 : 1.35));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.3, 12000);
const audio = new Audio();
const ui = new UI(audio);
const post = new Post(renderer, quality);
post.setSize(innerWidth, innerHeight);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight); });

const tick = () => new Promise((r) => setTimeout(r, 0));
let guide, friends, pursuit;
const circuitId = CIRCUITS[qs.get('circuit')] ? qs.get('circuit') : 'veyra';
let track, terrain, world = {}, props, lights, env, fx, cracks, feedback, racers = [], player;
const F = newFrame();

// ---------- story ----------
const STORY = [
  { id: 'I', title: 'ACT I — THE LAST OPEN CHANNEL', preset: 'dusk', laps: 2, need: 3, skill: [0.9, 0.99],
    brief: ['Kestrel. Those lights above the ridge are landing craft. This is an invasion.', 'The settlement channels went dark one by one. Vossk left the race feed open so the world would keep watching his final.', 'Oda has hidden a distress packet in your race telemetry. Cross the start line for your second lap to send it.', 'Finish in the top three. A podium keeps our transmitter live long enough for the settlements to answer.'],
    win: ['The packet reached the coast. Three settlements answered. Then twelve.', 'The return signal contains freight manifests. The carriers came for the water network, not the race.', 'The crew is gathering at Hangar 9. We have a way to fight back, but the sky belongs to them now.'],
    lose: ['The race channel closed before we could hold the uplink. The carrier is still descending.', 'The crew can repair your racer. Keep the boost for the straights. We need that podium.'] },
  { id: 'II', title: 'CHAPTER II — THE DROWNING SKY', preset: 'storm', laps: 2, need: 2, skill: [0.95, 1.03],
    brief: ['Storm front off the gas giant. Lightning rides the rings tonight.', 'Your lens will drown — read the pylons, read the engine note.', 'The survey drones are still flying. Every pass keeps their uplink alive long enough to read another manifest.', 'Finish in the top two. Prize access gets us into the final, where Vossk has to open his own transmitter.'],
    win: ['We have the manifests. Those sealed freight crates are parts stripped from the moon’s old water network.', 'Vossk has been selling our future off-world. Tonight, the final is broadcast to every settlement.', 'Bloomfall is coming. Win, and nobody can cut your victory channel.'], lose: ['The uplink survived. Our place in the final did not.', 'Brake before the ridge turns. The storm hides distance, not the pylons. We can still do this.'] },
  { id: 'III', title: 'CHAPTER III — BLOOMFALL', preset: 'night', laps: 3, need: 1, skill: [0.99, 1.07],
    brief: ['Once a cycle the whole moon lights up. The flora answers anything fast enough.', 'No team orders tonight. Vossk races for himself.', 'Win the race. I will put the manifests on the victory feed. Let the settlements decide what happens next.'],
    win: ['The whole moon heard it. The freight crews have grounded Vossk’s ships.', 'Hangar 9 is full of people I have never met. Someone brought food. Someone brought a water pump.', 'The bloom is fading. Come home, Kestrel. Tomorrow we build something worth keeping.'], lose: ['The broadcast closed before we could send it. We still have the evidence.', 'Cool the cells in the cave. Leave enough energy for the last river straight. One more run.'] },
];

// ---------- game state ----------
const S = {
  mode: 'boot', race: null, time: 0, simT: 0, timeScale: 1, slowT: 0, paused: false,
  cam: { mode: 'chase', pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 72, trauma: 0, focus: null, orbitT: 0, kickF: 0, roll: 0 },
  attract: { path: null, s: 0, shotT: 0, shot: 0 }, splash: 0, lensWet: 0, flash: 0, damage: 0, wakeT: 0, wakeI: 0,
};
const keys = new Set();
addEventListener('keydown', (e) => { if (e.target.closest?.('#friends-panel')) return; if(e.target.tagName==='BUTTON'&&(e.code==='Enter'||e.code==='Space'))return; if (e.target.closest?.('#hg-tune') && e.code !== 'Escape') return; keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault(); onGameKey(e); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (!friends?.connected && (S.mode === 'race' || S.mode === 'countdown')) pause(true); });

// ---------- boot ----------
async function boot() {
  // hero craft GLB loads in parallel with the procedural build; ?procship forces the procedural fallback
  const shipP = qs.has('procship') ? Promise.resolve(null) : loadShipAsset(renderer).catch((e) => { console.warn('kestrel.glb failed, procedural craft', e); return null; });
  // CC0 terrain PBR arrays stream in behind placeholders (never blocks boot); ?notex keeps the procedural look
  if (!qs.has('notex')) loadTerrainTextures(renderer, quality).then((r) => { S.terrainTex = `${r.size}² ${r.ms.toFixed(0)}ms`; }).catch((e) => { console.warn('terrain textures', e); S.terrainTex = 'failed'; });
  const steps = [
    ['synthesising textures', () => buildTextures()],
    ['spline graph: main loop + lake + cave branches', () => { track = buildTrack(circuitId); }],
    ['carving terrain 641² · cave discard mask', () => { terrain = buildTerrain(track, quality); scene.add(terrain.group); }],
    ['sky dome · ringed gas giant · far ridgelines', () => { world.sky = buildSky(); scene.add(world.sky); world.layers = buildLayers(); scene.add(world.layers); }],
    ['lake surface · plankton bioluminescence', () => { world.water = buildWater(terrain.depthTex, quality); scene.add(world.water); }],
    ['lights · weather · spores', () => { lights = buildLights(scene, quality); env = makeEnvState(); world.rain = buildRain(); scene.add(world.rain); world.motes = buildMotes(); scene.add(world.motes); }],
    ['growing lumen forest · ruins · ribcage wreck · crystal caves', () => { props = buildProps(scene, track, terrain, quality); }],
    ['survey drones · working relay stations', () => { world.living = buildLivingWorld(scene, track, terrain, quality); }],
    ['hero craft · kestrel.glb + baked maps', () => shipP.then((a) => { S.shipAsset = a ? `glb ${a.ms.toFixed(0)}ms` : 'procedural'; })],
    ['assembling hover-racers', () => {
      for (let i = 0; i < 7; i++) racers.push(new Racer(track, i, LIVERIES[i % LIVERIES.length], i === 0, scene));
      player = racers[0]; applyPlayerPaint();
    }],
    ['checkpoint flags and racing line', () => { guide = createRaceGuide(scene, track, (event) => { if (event === 'miss') ui.subtitle('MISSED GATE · Returning to the last checkpoint', 2.5); if (event === 'gate') audio.blip(700, .045, 'sine', .035); }); friends = createFriends({scene,track,racers,player,ui,audio,startRace,endToMenu,mode:()=>S.mode,setCountdown:t=>{S.mode='countdown';S.race.countdown=t;S.race.onlineStartAt=Date.now()+t*1000;post.U.uLetter.value=0;S.cam.snap=true;}}); }],
    ['fixed light pool', () => {
      world.under = new THREE.PointLight(0xff8a40, 60, 18, 1.6); scene.add(world.under);
      world.head = new THREE.SpotLight(0xffe2c0, 0, 120, 0.45, 0.6, 1.2); scene.add(world.head, world.head.target);
      world.pool = [new THREE.PointLight(0xff7a30, 0, 60, 1.5), new THREE.PointLight(0xff7a30, 0, 60, 1.5)]; for (const l of world.pool) scene.add(l);
    }],
    ['particles · debris · screen-crack lattice', () => { fx = new FX(scene, quality); cracks = new Cracks(); post.U.tCrack.value = cracks.tex; buildExtras();
      feedback = new Feedback({ fx, audio, cracks, trauma, distVol, settings: () => SET, kick: (a) => { S.cam.kickF = Math.min(12, S.cam.kickF + a); }, hitstop: (sec) => { S.hitstop = Math.max(S.hitstop || 0, sec); } });
      pursuit = createPursuit({ scene, camera, track, getPlayer: () => player, ui, audio, fx, feedback, onEnd: pursuitEnd }); }],
    ['environment probe', () => { setPreset('dusk'); bakeEnv(); }],
    ['precompiling shaders', () => { racers.forEach((r, i) => r.reset(track.startS - 30 - i * 10, (i % 2 ? 6 : -6))); racers.forEach((r) => r.updateVisual(0.016, camera)); camera.position.set(0, 60, 1500); camera.lookAt(0, 0, 1000);
      const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
      renderer.setRenderTarget(post.sceneRT); renderer.compile(scene, camera); renderer.setRenderTarget(null); hidden.forEach((o) => { o.visible = false; }); }],
  ];
  const tBoot = performance.now();
  for (let i = 0; i < steps.length; i++) {
    const t0 = performance.now(); const r = steps[i][1](); if (r && r.then) await r; ui.bootLog(`${steps[i][0]} <span style="opacity:.5">${(performance.now() - t0).toFixed(0)}ms</span>`, (i + 1) / steps.length); await tick();
  }
  S.bootMs = performance.now() - tBoot;
  S.attract.path = track.main; S.attract.s = 0;
  startDemo();
  S.mode = 'boot-ready';
  document.getElementById('boot-go').style.display = 'block';
  if (qs.has('auto')) { await ignite(); } else { toTitle(); if(qs.has('room')){stopLanding();ui.hideAll();S.mode='menu';friends.open();} else if(qs.get('to')) landIn(qs.get('to')); }
}
let envRT = null;
// sonic-boom vapor cone + lightning bolt (fixed objects, toggled — never added at runtime)
function buildExtras() {
  const vMat = addBlend(new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uA; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.0); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * f * uA * smoothstep(0.0, 0.4, vY), 1.0); }` }));
  world.vapor = new THREE.Mesh(new THREE.ConeGeometry(4.2, 7, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.5), vMat);
  world.vapor.visible = false; world.vapor.renderOrder = 10; world.vapor.userData.t = 0; scene.add(world.vapor);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(80 * 3), 3));
  world.bolt = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: new THREE.Color(9, 9, 12), toneMapped: false }));
  world.bolt.visible = false; world.bolt.frustumCulled = false; scene.add(world.bolt);
}
function strikeBolt() {
  const b = world.bolt, a = b.geometry.attributes.position, fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
  const ang = (Math.random() - 0.5) * 2.2, d = 160 + Math.random() * 320;
  const dir = new THREE.Vector3(fwd.x, 0, fwd.z).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
  const gx = camera.position.x + dir.x * d, gz = camera.position.z + dir.z * d, gy = terrain.heightAt(gx, gz);
  let x = gx + (Math.random() - 0.5) * 80, y = gy + 520, z = gz + (Math.random() - 0.5) * 80, k = 0;
  const seg = (x1, y1, z1, x2, y2, z2) => { if (k >= 80) return; a.setXYZ(k++, x1, y1, z1); a.setXYZ(k++, x2, y2, z2); };
  for (let i = 0; i < 26; i++) {
    const t = (i + 1) / 26, nx = lerp(x, gx, 1 / (26 - i)) + (Math.random() - 0.5) * 26, ny = lerp(gy + 520, gy, t), nz = lerp(z, gz, 1 / (26 - i)) + (Math.random() - 0.5) * 26;
    seg(x, y, z, nx, ny, nz);
    if (Math.random() < 0.22) seg(nx, ny, nz, nx + (Math.random() - 0.5) * 60, ny - 30 - Math.random() * 40, nz + (Math.random() - 0.5) * 60);
    x = nx; y = ny; z = nz;
  }
  for (; k < 80; k++) a.setXYZ(k, x, y, z);
  a.needsUpdate = true; b.visible = true; b.userData.t = 0.32;
  const delay = d / 340; audio.play('thunder_' + ((Math.random() * 2) | 0), clamp(1.1 - d / 600, 0.25, 0.9), 0.85 + Math.random() * 0.25, delay);
}
function bakeEnv() {
  const pm = new THREE.PMREMGenerator(renderer);
  const s2 = new THREE.Scene(); const sky = buildSky(); s2.add(sky);
  if (envRT) envRT.dispose();
  envRT = pm.fromScene(s2, 0.04, 1, 12000); scene.environment = envRT.texture; pm.dispose();
  sky.geometry.dispose(); sky.material.dispose();
}
function setPreset(name) {
  env.preset = PRESETS[name]; env.presetName = name;
  applyEnv(env, lights, 0);
  if (envRT) bakeEnv();
  const g = env.preset.grade; post.U.uShadowTint.value.copy(g.shadow); post.U.uHighTint.value.copy(g.high); post.U.uSat.value = g.sat; post.U.uContrast.value = g.contrast;
}
async function ignite() {
  if (!['boot-ready','title'].includes(S.mode)) return;
  S.mode = 'title-wait';
  await unlockAudio();
  toTitle();
  if(qs.has('room')) {stopLanding();ui.hideAll();S.mode='menu';friends.open();}
  else if(qs.has('story')&&circuitId==='veyra') {stopLanding();briefing(0);}
  else if(qs.get('to')) landIn(qs.get('to'));
}
// after a circuit switch (page reload) land back on the launch screen, once
function landIn(to) { stopLanding(); const u = new URL(location.href); u.searchParams.delete('to'); history.replaceState(null, '', u.href); if (to === 'tour') tourMenu(true); else quickMenu(); }
const goCircuit = (id, to) => { const url = new URL(location.href); url.searchParams.set('circuit', id); url.searchParams.set('to', to); url.searchParams.delete('room'); location.href = url.href; };
async function unlockAudio(){
  try { await audio.init(); } catch (e) { console.warn(e); }
  audio.uiVolume=SET.uiSound/10; audio.vol.master = SET.master / 10; audio.vol.music = SET.music / 10; audio.vol.sfx = SET.sfx / 10; audio.vol.ambience = SET.ambience / 10; audio.setVolumes();
  if(!audio.musicName)audio.music('music_menu');
}

document.getElementById('boot').addEventListener('click', () => ignite());
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if(!audio.ctx&&S.mode!=='boot')unlockAudio();else if (audio.ctx && audio.ctx.state !== 'running') audio.ctx.resume(); }, { passive: true });

// ---------- menus ----------
function toTitle() { if (S.demo) { S.demo.shot=0; S.demo.shotT=0; S.demo.cut=true; } S.mode = 'title'; ui.show('title'); setPreset(S.titlePreset || 'dusk'); const film = document.getElementById('landing-film'); film.pause(); film.classList.remove('playing'); document.getElementById('landing-motion').textContent = 'Watch trailer'; }
const stopLanding = () => { const f = document.getElementById('landing-film'); f.pause(); f.classList.remove('playing'); };
document.getElementById('landing-story').onclick = async () => { await unlockAudio();stopLanding(); if (circuitId !== 'veyra') { location.href = '?circuit=veyra&story=1'; return; } briefing(0); };
document.getElementById('landing-deck').onclick = async () => { await unlockAudio();stopLanding(); quickMenu(); };
document.getElementById('landing-motion').onclick = () => { const film = document.getElementById('landing-film'), b = document.getElementById('landing-motion'); if (!film.src) film.src = './cinematics/arrival.mp4'; if (film.paused) { film.classList.add('playing'); film.play().catch(() => {}); b.textContent = 'Back to live race'; } else { film.pause(); film.classList.remove('playing'); b.textContent = 'Watch trailer'; } };
document.getElementById('landing-hangar').onclick = async () => { await unlockAudio(); stopLanding(); enterHangar(); };
document.getElementById('landing-friends').onclick = async () => { await unlockAudio(); stopLanding(); ui.hideAll(); S.mode = 'menu'; friends.open(); };
document.getElementById('landing-all').onclick = async () => { await unlockAudio(); stopLanding(); mainMenu(); };
// live ticker on the title: the attract race behind it is real gameplay
function landingTicker() {
  const el = document.getElementById('landing-live'); if (!el || S.mode !== 'title' || !S.demo) return;
  const lead = racers.filter((r) => r.active && r.wrecked <= 0).sort((a, b) => (b.lap * 1e5 + b.s) - (a.lap * 1e5 + a.s))[0];
  if (lead) el.textContent = `LIVE · ${lead.name} LEADS · ${Math.round(lead.v * 3.6)} KM/H · ${track.name.toUpperCase()}`;
}
setInterval(landingTicker, 500);
function mainMenu() {
  S.mode = 'menu'; ui.show('main');
  document.getElementById('main').dataset.motion=SET.motion?'on':'off';
  ui.cards(document.getElementById('main-menu'), [
    { label: 'Race', image:'menu/race.jpg', mark:'↗', kicker:'SOLO RACING', desc:'Choose your track and take the grid. Race rivals or chase your best time.', cta:'Play race', act:quickMenu },
    { label: 'Tournament', image:'menu/tournament.jpg', mark:'◆', kicker:'CUPS · POINTS · TROPHIES', desc:'Four cups across every circuit and sky. Score points, climb the table, unlock craft and parts.', cta:'Enter a cup', act:()=>tourMenu() },
    { label: 'With friends', image:'menu/friends.jpg', mark:'◈', kicker:'YOU + SIX FRIENDS', desc:'Get an invite link for your crew, or join a friend’s room.', cta:'Play together', act:()=>{ui.hideAll();friends.open();} },
    { label: 'Story', image:'cinematics/landing.jpg', mark:'◎', kicker:'THE VEYRA CAMPAIGN', desc:'Fly into the invasion. Follow the story from your first mission.', cta:'Play story', act:()=>circuitId==='veyra'?storyMenu():location.assign('?circuit=veyra&story=1') },
    { label: 'Hangar', image:'menu/hangar.jpg', mark:'⌁', kicker:'YOUR CRAFT', desc:'Pick a setup, change your paint, and take a test flight.', cta:'Open hangar', act:enterHangar },
  ]);
  const toolbar=document.getElementById('deck-tools');toolbar.replaceChildren();
  for(const [label,act] of [[`Circuit: ${track.name}`,()=>circuitMenu(mainMenu)],['Sound & settings',()=>settingsMenu(mainMenu)],['Controls',()=>{ui.show('controls');ui.menu(document.getElementById('controls-menu'),[{label:'BACK',back:true,act:mainMenu}]);}],['Credits',()=>{ui.show('credits');ui.menu(document.getElementById('credits-menu'),[{label:'BACK',back:true,act:mainMenu}]);}]]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{audio.ui('confirm');act();};toolbar.append(b);}
}
function circuitMenu(back = mainMenu) {
  ui.show('quick');
  const previews=Object.fromEntries(Object.keys(CIRCUITS).map(id=>[id,id===circuitId?track:buildTrack(id)]));
  ui.menu(document.getElementById('quick-menu'), [
    ...Object.entries(CIRCUITS).map(([id,c])=>({label:c.name.toUpperCase(),desc:c.type+(id===circuitId?' · CURRENT':''),select:()=>renderRouteBrief(document.getElementById('route-brief'),previews[id],0),act:()=>{if(id===circuitId)quickMenu();else{const url=new URL(location.href);url.searchParams.set('circuit',id);url.searchParams.set('to','launch');url.searchParams.delete('room');location.href=url.href;}}})),
    {label:'BACK',back:true,act:back}
  ]);
}
S.quick = { preset: 'dusk', laps: 2, rivals: 5, skill: 1 };
const SKILL = [[0.86, 0.94], [0.93, 1.02], [1.0, 1.08]];
function quickMenu() {
  S.mode = 'menu'; ui.show('quick');
  const P = Object.keys(PRESETS);
  let sector = 0; const brief = () => renderRouteBrief(document.getElementById('route-brief'), track, sector); brief();
  ui.menu(document.getElementById('quick-menu'), [
    { label: 'LAUNCH ▶', primary: true, desc: S.quick.trial?'SOLO · CHASE YOUR BEST TIME':'TO THE GRID · ENTER', act: () => startRace({ ...S.quick, rivals:S.quick.trial?0:S.quick.rivals, mode: S.quick.trial?'trial':'quick' }) },
    { label: 'MODE', options: ['Race', 'Time trial'], get: () => S.quick.trial ? 1 : 0, set: i => { S.quick.trial=!!i; quickMenu(); } },
    { label: 'CHANGE CIRCUIT', desc: track.name.toUpperCase(), act: () => circuitMenu(quickMenu) },
    ...(track.open ? [] : [{ label: 'EXPLORE ROUTE', options: ['VEYRA RUN', 'LAKE BRANCH', 'CRYSTAL CAVE'], get: () => sector, set: i => { sector = i; brief(); } }]),
    { label: 'CONDITIONS', options: P.map((p) => PRESETS[p].name), get: () => P.indexOf(S.quick.preset), set: (i) => { S.quick.preset = P[i]; setPreset(P[i]); } },
    { label: 'LAPS', options: ['1', '2', '3', '4', '5'], get: () => S.quick.laps - 1, set: (i) => { S.quick.laps = i + 1; } },
    ...(S.quick.trial?[]:[{ label: 'RIVALS', options: ['0', '1', '2', '3', '4', '5'], get: () => S.quick.rivals, set: (i) => { S.quick.rivals = i; } },
      { label: 'RIVAL SKILL', options: ['ROOKIE', 'PRO', 'ACE'], get: () => S.quick.skill ?? 1, set: (i) => { S.quick.skill = i; } }]),
    { label: 'BACK', back: true, act: mainMenu },
  ]);
}
// ---------- tournament ladder ----------
const cName = (id) => CIRCUITS[id]?.name || id;
function tourBrief(cup) {
  const T = PROG.tour?.cup === cup.id ? PROG.tour : null, tc = TIER_COL[cup.tier], best = PROG.cups?.[cup.id]?.best;
  const evs = cup.events.map((e, i) => { const rec = T?.log.find((l) => l.event === i), me = rec ? rec.order.indexOf(player.name) + 1 : 0;
    return `<li class="${rec ? 'done' : T && T.event === i ? 'now' : ''}"><b>${String(i + 1).padStart(2, '0')}</b><span>${cName(e.circuit)}<small>${PRESETS[e.preset].name} · ${e.laps} LAPS</small></span><em>${rec ? `P${me} · +${rec.gained[player.name] || 0}` : T && T.event === i ? 'NEXT' : ''}</em></li>`; }).join('');
  const table = T && T.log.length ? `<div class="tb-table"><div class="tb-row hd"><span>#</span><span>PILOT</span><span>PTS</span></div>${standings(PROG).map(([n, p], i) => `<div class="tb-row${n === player.name ? ' me' : ''}"><span>${i + 1}</span><span>${n === player.name ? 'YOU · ' + n : n}</span><span>${p}</span></div>`).join('')}</div>` : '';
  const R = cup.reward, rw = [`${R.scrap} SCRAP`, R.part ? PART[R.part].name : '', R.craft ? `${R.craft.toUpperCase()} CRAFT (WIN)` : ''].filter(Boolean).join(' · ');
  document.getElementById('tour-brief').innerHTML = `<div class="tb-head"><span class="tb-tier" style="color:${tc}">◆ ${cup.tier}${best ? ` · BEST P${best}` : ''}</span><h2>${cup.name}</h2><p>${cup.blurb}</p></div>
    <ol class="tb-events">${evs}</ol>${table}<div class="tb-reward"><small>PRIZE</small>${rw}<small>POINTS ${POINTS.slice(0, 6).join(' · ')}</small></div>`;
}
function tourMenu(resume = false) {
  S.mode = 'menu'; ui.show('tour');
  const cur = activeCup(PROG);
  if (resume && cur) { cupMenu(cur); return; }
  ui.menu(document.getElementById('tour-menu'), [
    ...CUPS.map((c) => { const open = cupUnlocked(c, PROG), live = cur?.id === c.id, best = PROG.cups?.[c.id]?.best;
      return { label: c.name.toUpperCase(), desc: !open ? `LOCKED — FINISH TOP 3 IN ${CUP[c.need].name.toUpperCase()}` : live ? `IN PROGRESS · EVENT ${PROG.tour.event + 1}/${c.events.length}` : `${c.tier} · ${c.events.length} EVENTS${best ? ` · BEST P${best}` : ''}`, locked: !open, select: () => tourBrief(c), act: () => cupMenu(c) }; }),
    { label: 'BACK', back: true, act: mainMenu },
  ]);
  tourBrief(cur || CUPS[0]);
}
function cupMenu(cup) {
  ui.show('tour'); tourBrief(cup);
  const live = PROG.tour?.cup === cup.id, other = activeCup(PROG) && !live, ev = live ? cup.events[PROG.tour.event] : cup.events[0];
  const items = live
    ? [{ label: `CONTINUE ▶ EVENT ${PROG.tour.event + 1}/${cup.events.length}`, primary: true, desc: `${cName(ev.circuit).toUpperCase()} · ${PRESETS[ev.preset].name} · ${ev.laps} LAPS`, act: startTourEvent },
       { label: 'ABANDON CUP', desc: 'POINTS ARE LOST', act: () => { abandonCup(PROG); saveProg(); cupMenu(cup); } }]
    : [{ label: other ? `START · ABANDONS ${activeCup(PROG).name.toUpperCase()}` : 'START CUP ▶', primary: true, desc: `EVENT 1 · ${cName(ev.circuit).toUpperCase()} · ${PRESETS[ev.preset].name}`, act: () => { startCup(PROG, cup.id); saveProg(); startTourEvent(); } }];
  ui.menu(document.getElementById('tour-menu'), [...items, { label: 'ALL CUPS', back: true, act: () => tourMenu() }]);
}
function startTourEvent() {
  const cup = activeCup(PROG), ev = currentEvent(PROG); if (!cup || !ev) return tourMenu();
  if (ev.circuit !== circuitId) { goCircuit(ev.circuit, 'tour'); return; }   // circuits are built at boot: hop pages, land back here
  startRace({ mode: 'tour', preset: ev.preset, laps: ev.laps, rivals: 5, skillRange: cup.skill, cup: cup.id, event: PROG.tour.event });
}
function tourFinale() {
  const res = finishCup(PROG, player.name), R = res.reward;
  PROG.garage.scrap += R.scrap; if (R.part && !PROG.garage.owned.includes(R.part)) PROG.garage.owned.push(R.part);
  if (R.craft) { PROG.crafts ||= []; if (!PROG.crafts.includes(R.craft)) PROG.crafts.push(R.craft); }
  PROG.garage = cleanGarage(PROG.garage); saveProg();
  const rows = res.table.map(([n, p], i) => ({ pos: i + 1, name: n === player.name ? 'YOU · ' + n : n, player: n === player.name, time: `${p} PTS`, best: i < 3 ? ['GOLD', 'SILVER', 'BRONZE'][i] : '', td: '' }));
  const prize = [`+${R.scrap} SCRAP`, R.part ? `${PART[R.part].name} (in your parts bay)` : '', R.craft ? `${R.craft.toUpperCase()} craft unlocked` : ''].filter(Boolean).join(' · ');
  const next = CUPS.find((c) => c.need === res.cup.id);
  ui.results(rows, res.place === 1 ? `${res.cup.name.toUpperCase()} CHAMPION` : `${res.cup.name.toUpperCase()} · P${res.place}`, prize + (next && res.place <= 3 ? ` · ${next.name.toUpperCase()} UNLOCKED` : ''), [
    ...(next && res.place <= 3 ? [{ label: `NEXT · ${next.name.toUpperCase()}`, act: () => cupMenu(next) }] : [{ label: 'TRY THE CUP AGAIN', act: () => cupMenu(res.cup) }]),
    { label: 'HANGAR', act: () => enterHangar() }, { label: 'FLIGHT DECK', act: endToMenu },
  ], ['POS', 'PILOT', 'POINTS', 'TROPHY', '']);
  audio.play(res.place === 1 ? 'superboost' : 'braam', 0.6);
}
function storyMenu() {
  ui.show('story');
  ui.menu(document.getElementById('story-menu'), [
    { label: 'SCENE ARCHIVE', desc: 'REPLAY UNLOCKED CINEMATICS', act: () => { ui.show('story'); ui.menu(document.getElementById('story-menu'), [...SCENES.map((scene, i) => ({ label: scene.title, locked: i === 1 ? PROG.unlocked < 2 : i === 2 && !PROG.campaignComplete, act: () => playScene(i, storyMenu, !!SET.motion) })), { label: 'BACK', back: true, act: storyMenu }]); } },
    { label: 'ACT I · THE RELAY RUN', desc: PROG.pursuit?.ok ? `ESCAPED · ${PROG.pursuit.lake ? 'LAKE' : 'MAIN'} LINE${PROG.pursuit.cave ? ' · CAVES' : ''} · REPLAY THE PURSUIT` : 'STORY PURSUIT · OCCUPATION PATROLS ARE HUNTING YOU', act: pursuitBriefing },
    ...STORY.map((c, i) => ({ label: c.title, desc: i < PROG.unlocked ? `${PRESETS[c.preset].name} · ${c.laps} LAPS · FINISH P${c.need} OR BETTER` : 'LOCKED — CLEAR THE PREVIOUS CHAPTER', locked: i >= PROG.unlocked, act: () => briefing(i) })),
    { label: 'BACK', back: true, act: mainMenu },
  ]);
}
function briefing(i) {
  const c = STORY[i]; S.mode = 'menu'; setPreset(c.preset); audio.music('music_menu');
  const launch = choice => {
    const lines = [...c.brief];
    if (i === 1) lines.push(missionFor(choice).brief, missionFor(choice).objective);
    if (i === 2) lines.push(PROG.campaignChoice === 'evidence' ? 'The cave manifest names every shipment. Win, and we publish the full record.' : 'The lake crew is safe. Their engineers are keeping your victory channel open.');
    ui.transmission(c.title, '◢ INCOMING // ODA, HANGAR 9', lines, () => startRace({ preset: c.preset, laps: c.laps, rivals: 5, mode: 'story', chapter: i, choice }));
  };
  playScene(i === 0 ? 0 : 1, () => {
    if (i !== 1) { launch(PROG.campaignChoice); return; }
    ui.show('story');
    ui.menu(document.getElementById('story-menu'), [
      ...Object.entries(MISSIONS).map(([choice, mission]) => ({ label: mission.title, desc: mission.objective, act: () => launch(choice) })),
      { label: 'BACK', back: true, act: storyMenu }
    ]);
  }, !!SET.motion);
}
// ---------- ACT I pursuit (src/pursuit.js): story-only, never in races or friend rooms ----------
function pursuitBriefing() {
  S.mode = 'menu'; setPreset('dusk'); audio.music('music_menu');
  playScene(1, () => ui.transmission('ACT I — THE RELAY RUN', '◢ INCOMING // ODA, HANGAR 9', [
    'Kestrel, the carriers are down and their interceptors are sweeping the circuit for anyone still broadcasting.',
    'Carry the distress packet past the crystal caves to the old relay and hold the channel clean for four seconds.',
    'Watch for the red lane: they mark every shot before they fire. Slide out of it. Caves break their lock; lake mist blinds them.',
    'Three hits and they force you down. Story checkpoints will bring you back.',
  ], () => startPursuit(0)), !!SET.motion, { title: 'THE BLOCKADE', label: 'To the briefing ↗' });
}
function startPursuit(cp = 0) {
  pursuit.stop();
  startRace({ preset: 'dusk', laps: 1, rivals: 0, mode: 'pursuit' });
  pursuit.begin({ fromCheckpoint: cp });
  ui.subtitle(cp ? `ACT I — THE RELAY RUN · CHECKPOINT ${cp}` : 'ACT I — THE RELAY RUN', 3.2);
}
function pursuitEnd(r) {
  if (!S.race || S.race.cfg.mode !== 'pursuit') return;
  S.mode = 'menu'; S.race.done = true;
  if (r.ok) {
    PROG.pursuit = { ok: true, lake: r.route.lake, cave: r.route.cave, hits: r.hits, time: Math.round(r.time) }; saveProg();
    const lines = [r.route.lake ? 'The lake crew saw your wake through the mist. They are already patching the shoreline relay.' : 'You held the main line under fire. The coast heard the packet loud and clear.',
      r.route.cave ? 'The crystal caves hid you. The patrol log will show a ghost, not a pilot.' : 'You never broke for the caves. Vossk\'s officers will remember that callsign.',
      r.hits ? `Your hull took ${r.hits} hit${r.hits > 1 ? 's' : ''}. The crew will have it sealed before the next run.` : 'Not a scratch. Oda is already telling the hangar.',
      'Three settlements answered the packet. The race channel is the last open line. Chapter I is waiting.'];
    pursuit.stop(); ui.transmission('ACT I // RELAY TRANSMITTED', '◢ DEBRIEF // ODA, HANGAR 9', lines, () => endToMenu());
  } else {
    ui.show('story');
    ui.menu(document.getElementById('story-menu'), [
      { label: 'RETRY FROM CHECKPOINT', desc: `${r.why} Pursuit resets; your progress to checkpoint ${r.checkpoint} is kept.`, act: () => startPursuit(r.checkpoint) },
      { label: 'RESTART MISSION', act: () => startPursuit(0) },
      { label: 'ABANDON', back: true, act: () => endToMenu() },
    ]);
  }
}
function settingsMenu(back) {
  ui.show('settings');
  const onoff = ['OFF', 'ON'], vols = Array.from({ length: 11 }, (_, i) => String(i));
  ui.menu(document.getElementById('settings-menu'), [
    { label: 'RACING LINE', options: onoff, get:()=>SET.racingLine ?? 1, set:i=>{SET.racingLine=i;saveSet();} },
    { label: 'QUALITY', desc: 'APPLIES ON RELOAD', options: ['LOW', 'MEDIUM', 'HIGH'], get: () => SET.quality, set: (i) => { SET.quality = i; saveSet(); } },
    { label: 'MASTER', options: vols, get: () => SET.master, set: (i) => { SET.master = i; audio.vol.master = i / 10; audio.setVolumes(); saveSet(); } },
    { label: 'MUSIC', options: vols, get: () => SET.music, set: (i) => { SET.music = i; audio.vol.music = i / 10; audio.setVolumes(); saveSet(); } },
    { label: 'SOUND EFFECTS', options: vols, get: () => SET.sfx, set: (i) => { SET.sfx = i; audio.vol.sfx = i / 10; audio.setVolumes(); saveSet(); } },
    { label: 'MENU FEEDBACK', options: vols, get: () => SET.uiSound, set: i => { SET.uiSound=i;audio.uiVolume=i/10;saveSet(); } },
    { label: 'AMBIENCE', options: vols, get: () => SET.ambience, set: (i) => { SET.ambience = i; audio.vol.ambience = i / 10; audio.setVolumes(); saveSet(); } },
    { label: 'STEERING RESPONSE', desc: 'KEYBOARD · ORIGINAL / SMOOTHER / QUICKER', options: ['CLASSIC', 'PRECISION', 'AGILE'], get: () => SET.steering, set: (i) => { SET.steering = i; saveSet(); } },
    { label: 'FIELD OF VIEW', options: ['60', '64', '68', '72', '76', '80', '85', '90'], get: () => Math.max(0, ['60', '64', '68', '72', '76', '80', '85', '90'].indexOf(String(SET.fov))), set: (i) => { SET.fov = [60, 64, 68, 72, 76, 80, 85, 90][i]; saveSet(); } },
    { label: 'SPEED EFFECTS', desc: 'FOV RUSH · STREAKS · SHAKE', options: ['CALM', 'NORMAL', 'INTENSE'], get: () => SET.speedfx ?? 1, set: (i) => { SET.speedfx = i; saveSet(); } },
    { label: 'CHASE CAMERA', options: ['NEAR', 'NORMAL', 'FAR'], get: () => SET.camDist ?? 1, set: (i) => { SET.camDist = i; saveSet(); } },
    { label: 'MOTION EFFECTS', options: onoff, get: () => SET.motion, set: (i) => { SET.motion = i; saveSet(); } },
    { label: 'CAMERA SHAKE', options: onoff, get: () => SET.shake, set: (i) => { SET.shake = i; saveSet(); } },
    { label: 'CALLOUTS', desc: 'LAP / TAKEDOWN STAMPS', options: onoff, get: () => SET.callouts, set: (i) => { SET.callouts = i; saveSet(); } },
    { label: 'AUTO-THRUST', desc: 'ALWAYS ACCELERATE · S TO BRAKE', options: onoff, get: () => SET.autothrust, set: (i) => { SET.autothrust = i; saveSet(); } },
    { label: 'RELOAD WITH NEW QUALITY', act: () => location.reload() },
    { label: 'BACK', back: true, act: back },
  ]);
}
function pauseMenu() {
  ui.show('pause');
  ui.menu(document.getElementById('pause-menu'), [
    { label: 'RESUME', act: () => pause(false) },
    { label: 'RESTART', act: () => { pause(false, true); S.race.cfg.mode === 'pursuit' ? startPursuit(0) : startRace(S.race.cfg); } },
    ...(S.race?.cfg.mode === 'pursuit' && pursuit.state()?.cp > 0 ? [{ label: 'RESTART FROM CHECKPOINT', act: () => { pause(false, true); startPursuit(pursuit.state().cp); } }] : []),
    { label: 'SYSTEMS', act: () => settingsMenu(pauseMenu) },
    ...(S.race?.cfg.mode === 'workshop' ? [{ label: 'RETURN TO WORKSHOP', act: () => { pause(false, true); enterHangar(); } }] : []),
    { label: 'QUIT TO DECK', act: () => { pause(false, true); endToMenu(); } },
  ]);
}
function pause(on, silent) {
  if (friends?.connected && S.race?.cfg.mode === 'online') { if(on) friends.open(); return; }
  if (on && !(S.mode === 'race' || S.mode === 'countdown' || S.mode === 'intro')) return;
  S.paused = on;
  if (on) { pauseMenu(); audio.blip(220, 0.12, 'triangle', 0.06); }
  else if (!silent) { ui.hideAll(); audio.blip(440, 0.08, 'triangle', 0.05); }
}
function endToMenu() { pursuit?.stop(); S.mode = 'menu'; S.race = null; fx.clear(); cracks.clear(); startDemo(); audio.music('music_menu'); setPreset('dusk'); mainMenu(); }

function onGameKey(e) {
  if (e.target.closest?.('#friends-panel')) return;
  if (e.code === 'KeyR' && S.mode === 'race' && guide.state.missed) { const g=guide.gates[guide.state.next]; player.place(track.main,g.s-35,0,10); guide.state.missed=false; S.cam.snap=true; }
  if (S.mode === 'hangar') { if (e.code === 'Escape' || !e.target.closest?.('#hg-tune')) hangarKey(e); return; }
  if (S.mode === 'boot-ready' && (e.code === 'Enter' || e.code === 'Space')) { ignite(); return; }
  if (S.mode === 'title' && (e.code === 'Enter' || e.code === 'Space') && e.target.tagName !== 'BUTTON') { stopLanding(); quickMenu(); return; }
  if (S.mode === 'intro' && !S.paused && (e.code === 'Enter' || e.code === 'Space') && S.race) { S.race.introT = 0; return; }
  if (e.code === 'Escape' && (S.mode === 'race' || S.mode === 'countdown' || S.mode === 'intro')) { pause(!S.paused); return; }
  if (e.code === 'KeyC' && !S.paused) S.cam.mode = S.cam.mode === 'chase' ? 'bumper' : 'chase';
  if (e.code === 'KeyF' && e.shiftKey) { const f = document.getElementById('fps'); f.style.display = f.style.display === 'block' ? 'none' : 'block'; }
}

// ---------- hangar: craft showroom + paint picker (src/hangar.js) ----------
let hangar = null;
const VIEW_LABEL = { three: 'THREE-QUARTER', front: 'FRONT', back: 'REAR', left: 'PORT', right: 'STARBOARD', top: 'TOP', race: 'RACE DISTANCE' };
// the player's race craft wears the fitted kit (stock look in online rooms, where parts are disabled)
function fitPlayerKit(online = false) { if (player) fitKit(player.model, online ? STOCK_EQUIP : PROG.garage.equip, tierOf, LIVERIES[(SET.paint || 0) % LIVERIES.length]); }
function applyPlayerPaint() {
  const k = SET.paint || 0; if (!player || !player.applyPaint) return; fitPlayerKit();
  racers.forEach((r, i) => r.applyPaint(LIVERIES[(i === 0 ? k : i === k ? 0 : i) % LIVERIES.length]));   // the rival wearing your pick takes yours
}
function hangarUI() {
  const L = LIVERIES[hangar.paint], eq = hangar.paint === (SET.paint || 0);
  document.querySelectorAll('[data-setup]').forEach(b=>b.setAttribute('aria-pressed',String(JSON.stringify(cleanTune(SET.tuning))===JSON.stringify(cleanTune(TUNE_PRESETS[b.dataset.setup])))));
  document.getElementById('hg-name').textContent = L.name;
  document.getElementById('hg-sub').innerHTML = `<span class="hg-swatch" style="background:${L.base}"></span><span class="hg-swatch" style="background:${L.stripe}"></span><span class="hg-swatch" style="background:${L.accent}"></span>${eq ? '' : ' <b>PREVIEW</b>'}`;
  document.getElementById('hg-views').innerHTML = '<details><summary>Camera views</summary>'+VIEW_KEYS.map((k, i) => `<button type="button" data-view="${k}" class="${hangar.view === k ? 'on' : ''}">${i + 1} · ${VIEW_LABEL[k]}</button>`).join('')+'</details>';
  const tune = cleanTune(SET.tuning), h = tunedHandling(HANDLING, tune);
  for (const [key, values] of Object.entries(TUNE_OPTIONS)) document.getElementById(`tune-${key}`).value = String(tune[key]);
  for (const [key, rule] of Object.entries(FINE_TUNE)) { document.getElementById(`tune-${key}`).value = tune[key]; document.getElementById(`value-${key}`).textContent = tune[key] + rule.unit; document.getElementById(`tune-${key}`)._syncDial?.(); }
  document.getElementById('tune-readout').textContent = `Brake ${h.brake.toFixed(1)} m/s² · Thrust ${h.accel.toFixed(1)} m/s² · Target ${Math.round(h.vBase * 3.6)} km/h`;
}
// ---------- hangar: gunsmith bench (parts / paint / tune) ----------
let bay = { slot: 'thrusters', try: null }, gunsmith = null;
function refitHangar() { if (hangar) fitKit(hangar.model, { ...PROG.garage.equip, ...(bay.try ? { [bay.slot]: bay.try } : {}) }, tierOf, LIVERIES[hangar.paint]); }
function partsUI() {
  if (!gunsmith) gunsmith = createGunsmith({
    section: document.getElementById('hangar'), audio, SLOTS, PARTS, PART, HANDLING, partHandling, statsOf, fitKit, slotPoint, tierOf, stockEquip: STOCK_EQUIP, liveries: LIVERIES,
    hangar: () => hangar, garage: () => PROG.garage, save: () => { PROG.garage = cleanGarage(PROG.garage); saveProg(); fitPlayerKit(); },
    buildModel: (L) => (shipAsset() ? buildShipModelGLB(shipAsset(), L, 1) : buildShipModel(L, 1)), livery: () => LIVERIES[hangar?.paint ?? 0],
    setTry: (id) => { bay.try = id; refitHangar(); }, focusSlot: (slot) => { bay.slot = slot; const sl = SLOTS[slot]; hangar.focus(slotPoint(slot), sl.dist); },
    resetView: () => hangar.setView('three'), service: (label, slot) => queueService(label, slot),
    previewPaint: (i) => { hangar.setPaint(i); hangarUI(); }, paintEquipped: () => SET.paint || 0,
    equipPaint: () => { SET.paint = hangar.paint; saveSet(); applyPlayerPaint(); hangarUI(); audio.play('whoosh_1', 0.5, 1.3); },
  });
  gunsmith.open();
}
function enterHangar(view = 'three') {
  if (!hangar) { hangar = new Hangar(renderer, (liv) => (shipAsset() ? buildShipModelGLB(shipAsset(), liv, 1) : buildShipModel(liv, 1)), LIVERIES); hangar.onBuild = () => refitHangar(); }
  S.mode = 'hangar'; S.demo = null; S.race = null; S.paused = false; S.freeze = false; guide?.update(player, false); cracks.clear(); ui.show('hangar');
  hangar.setPaint(SET.paint || 0); hangar.setView(view, true); hangarUI(); partsUI(); audio.play('whoosh_0', 0.5);
}
function exitHangar() { startDemo(); mainMenu(); }
function hangarKey(e) {
  const c = e.code, d = /^Digit([1-7])$/.exec(c);
  if (d) { hangar.setView(VIEW_KEYS[+d[1] - 1]); hangarUI(); audio.blip(1200, 0.03, 'square', 0.03); }
  else if (c === 'ArrowLeft' || c === 'ArrowRight') { hangar.setPaint(hangar.paint + (c === 'ArrowLeft' ? -1 : 1)); hangarUI(); audio.blip(900, 0.04, 'square', 0.04); }
  else if (c === 'Enter') { SET.paint = hangar.paint; saveSet(); applyPlayerPaint(); hangarUI(); audio.play('whoosh_1', 0.5, 1.3); }
  else if (c === 'Escape' || c === 'Backspace') exitHangar();
}
{
  const hg = document.getElementById('hangar'); let drag = null;
  document.getElementById('hg-tune').addEventListener('change', (e) => {
    const key = e.target.dataset.tune; if (!(key in STOCK_TUNE)) return;
    SET.tuning = cleanTune({ ...cleanTune(SET.tuning), [key]: Number(e.target.value) }); saveSet();
    queueService(FINE_TUNE[key]?.label || ({brakes:'Brake package',gearing:'Thrust gearing',grip:'Stabilizers'}[key])); hangarUI(); audio.mechanism();
  });
  document.getElementById('tune-fine').innerHTML = Object.entries(FINE_TUNE).map(([key, r]) => `<div class="fine-control"><label for="tune-${key}">${r.label}<span id="value-${key}">${r.stock}${r.unit}</span></label><input type="range" id="tune-${key}" data-tune="${key}" min="${r.min}" max="${r.max}" step="1" value="${r.stock}" aria-describedby="help-${key}"><small id="help-${key}">${r.help}</small></div>`).join('');
  installInstruments(document.getElementById('tune-fine'));
  document.getElementById('tune-fine').addEventListener('input', e => { const k = e.target.dataset.tune; if (k in FINE_TUNE) document.getElementById(`value-${k}`).textContent = e.target.value + FINE_TUNE[k].unit; });
  document.querySelectorAll('[data-setup]').forEach(button => button.addEventListener('click', () => { SET.tuning = { ...TUNE_PRESETS[button.dataset.setup] }; saveSet(); queueService('Full setup calibration'); hangarUI(); audio.mechanism(); }));
  document.getElementById('hangar-back').onclick=exitHangar;
  document.getElementById('tune-reset').addEventListener('click', () => { SET.tuning = { ...STOCK_TUNE }; saveSet(); hangarUI(); });
  document.getElementById('tune-test').addEventListener('click', () => startRace({ preset: 'dawn', laps: 1, rivals: 0, mode: 'workshop', tuning: cleanTune(SET.tuning) }));
  hg.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#hg-tune,#hg-parts,#hg-tray,#hg-callouts,#hg-tabs,.hg-cta,.gs-confirm')) return;
    const v = e.target.closest && e.target.closest('[data-view],[data-hg]');
    if (v && hangar) { if (v.dataset.view) hangar.setView(v.dataset.view); else if (v.dataset.hg === 'equip') hangarKey({ code: 'Enter' }); else hangarKey({ code: v.dataset.hg === 'prev' ? 'ArrowLeft' : 'ArrowRight' }); hangarUI(); return; }
    drag = { x: e.clientX, y: e.clientY }; hg.setPointerCapture(e.pointerId);
  });
  hg.addEventListener('pointermove', (e) => { if (!drag || !hangar) return; hangar.drag(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; });
  const end = () => { drag = null; }; hg.addEventListener('pointerup', end); hg.addEventListener('pointercancel', end);
  hg.addEventListener('wheel', (e) => { if (e.target.closest('#hg-tune,#hg-parts,#hg-tray')) return; if (hangar) hangar.zoom(e.deltaY); e.preventDefault(); }, { passive: false });
}
const serviceQueue = [];
function queueService(label, slot = null) {
  if (!serviceQueue.some(j => j.label === label)) serviceQueue.push({label,left:slot?4:2.4,dur:slot?4:2.4,slot});
  if (serviceQueue.length > 6) serviceQueue.splice(1,1);
}
function hangarFrame(rdt) {
  const job = serviceQueue[0];
  if (job) { job.left -= rdt; hangar.serviceT = 0.3; if (job.left <= 0) serviceQueue.shift(); }
  const active = serviceQueue[0];
  document.getElementById('service-status').textContent = active ? `R-02 · ${active.label} · ${Math.round((1-active.left/(active.dur||2.4))*100)}%` : 'R-02 ready · calibration complete';
  document.getElementById('service-queue').textContent = serviceQueue.length > 1 ? `Next: ${serviceQueue.slice(1).map(j=>j.label).join(' · ')}` : 'R-01 · systems inspection';

  hangar.motion = !!SET.motion;
  const C = hangar.ctl;
  C.steer = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0); C.brake = keys.has('KeyS') || keys.has('Space') ? 1 : 0; C.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
  hangar.job = active?.slot ? slotPoint(active.slot) : null;
  hangar.update(rdt, innerWidth / innerHeight);
  gunsmith?.frame(rdt);
  const U = post.U;
  U.uTime.value = S.time; U.uSpeed.value = 0; U.uBoost.value = 0; U.uOver.value = 0; U.uWet.value = 0; U.uSplash.value = 0; U.uCave.value = 0;
  U.uDamage.value = 0; U.uFlash.value = 0; U.uExposure.value = 1.0; U.uMotion.value = 0; U.uFrost.value = 0; U.uBloomI.value = 0.03;
  U.uClean.value = SET.post === 0 || qs.has('raw') ? 1 : 0;
  post.render(hangar.scene, hangar.camera, sunUV, 0);
}

// ---------- attract: an all-AI demo race behind the title + menus ----------
function startDemo() {
  const r = rng((Date.now() & 0xffff) + 7);
  racers.forEach((rc, i) => {
    rc.active = true; rc.obj.visible = true; for (const t of rc.trails) t.mesh.visible = true;
    rc.reset(track.startS + 120 + i * 26, i % 2 ? 6 : -6); rc.v = 70 + r() * 15;
    rc.skill = 0.96 + r() * 0.07; rc.tend = TENDENCY[['keeper', 'contact', 'drafter', 'keeper', 'drafter', 'keeper'][i % 6]]; rc.aggro = rc.tend.contact; rc.offset = (r() - 0.5) * 6; rc.choice = [r() < 0.5 ? 1 : 0, r() < 0.5 ? 1 : 0]; rc.boostMood = r(); rc.energy = 0.3 + r() * 0.6;
  });
  S.demo = { t: 0, focus: (r() * 6) | 0, shot: 0, shotT: 0 };
  fx.clear(); cracks.clear(); props.resetBreakables(); for (const p of track.paths) for (const o of p.obstacles) o.broken = false;
}
function demoStep(dt) {
  const D = S.demo; D.t += dt;
  for (const r of racers) { aiDrive(r, racers, null, dt); r.step(dt, D.t); }
  contacts(racers, D.t, dt);
  for (const r of racers) for (const e of r.events) if (e.type === 'lap') r.choice = [Math.random() < 0.5 ? 1 : 0, Math.random() < 0.5 ? 1 : 0];
}
const demoCamF = newFrame();
function demoCamera(rdt) {
  const D = S.demo, C = S.cam;
  D.shotT += SET.motion ? rdt : 0;
  let f = racers[D.focus];
  if (D.shotT > ([7,4,4,5,7,4,4,5,7,4][D.shot] || 5) || (f.wrecked > 1.5 && ![0,4,8].includes(D.shot))) {
    D.shotT = 0; D.shot = (D.shot + 1) % 10; D.cut = true;
    if (D.shot % 2 === 0 || f.wrecked > 0) { const alive = racers.filter((r) => r.wrecked <= 0); D.focus = racers.indexOf(alive[(Math.random() * alive.length) | 0] || racers[0]); f = racers[D.focus]; }
  }
  const vista = D.shot === 0 || D.shot === 4 || D.shot === 8;
  const P = vista ? (D.shot === 0 ? track.lake : track.main) : f.path;
  const focusS = vista ? P.length * (D.shot === 0 ? 0.42 : D.shot === 4 ? 0.26 : 0.87) : f.s;
  P.frame(focusS, demoCamF); const hw = demoCamF;
  const cx = (x) => clamp(x, -hw.bL + 2.5, hw.bR - 2.5);
  const pos = _v, look = _w;
  if (vista) {
    P.point(focusS - 65 + Math.min(D.shotT,7) * 2, 0, D.shot === 0 ? 22 : 48, pos);
    P.point(focusS + 85, 0, 4, look);
  }
  else if (D.shot % 3 === 0) { P.point(f.s - 14, cx(f.x * 0.7), 4.8, pos); look.copy(f.pos).addScaledVector(f.fwd, 18).addScaledVector(f.up, 1.5); }
  else if (D.shot % 3 === 1) { const sd = f.x > 0 ? -1 : 1; P.point(f.s + 1.5, cx(f.x + 11 * sd), 2.2, pos); look.copy(f.pos).addScaledVector(f.fwd, 5); }
  else if (D.shot % 3 === 2) { P.point(f.s + 15, cx(f.x + 3), 2.2, pos); look.copy(f.pos).addScaledVector(f.up, 0.8); }
  else { P.point(f.s - 26, cx(f.x * 0.4), 17, pos); look.copy(f.pos).addScaledVector(f.fwd, 40); }
  const k = D.cut ? 1 : 1 - Math.exp(-5 * rdt); D.cut = false;
  C.pos.lerp(pos, k); C.look.lerp(look, D.shot === 2 ? 1 - Math.exp(-12 * rdt) : k);
  C.fov = damp(C.fov, vista ? 58 : D.shot % 3 === 1 ? 52 : 66, 3, rdt);
  camera.position.copy(C.pos); camera.lookAt(C.look);
  world.camPath = P; world.camS = focusS;
}

// ---------- touch controls ----------
const touch = { steer: 0, boost: false, over: false, brake: false, x0: 0, id: null };
if (TOUCH) {
  const pad = document.getElementById('t-steer'), knob = document.getElementById('t-knob');
  pad.addEventListener('pointerdown', (e) => { touch.id = e.pointerId; touch.x0 = e.clientX; knob.style.display = 'block'; knob.style.left = e.clientX + 'px'; knob.style.top = e.clientY + 'px'; pad.setPointerCapture(e.pointerId); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== touch.id) return; const dx = clamp(e.clientX - touch.x0, -70, 70); touch.steer = dx / 70; knob.style.setProperty('--dx', dx * 0.35 + 'px'); });
  const end = (e) => { if (e.pointerId !== touch.id) return; touch.id = null; touch.steer = 0; knob.style.display = 'none'; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  const btn = (id, key) => { const b = document.getElementById(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); touch[key] = true; b.classList.add('down'); b.setPointerCapture(e.pointerId); });
    const up = () => { touch[key] = false; b.classList.remove('down'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); };
  btn('t-boost', 'boost'); btn('t-over', 'over'); btn('t-brake', 'brake');
  document.getElementById('t-pause').addEventListener('pointerdown', (e) => { e.preventDefault(); pause(!S.paused); });
}
addEventListener('pointerdown', () => { if (S.mode === 'intro' && !S.paused && S.race && S.race.introDur - S.race.introT > 0.4) S.race.introT = 0; });
function showTouch() { document.getElementById('touch').classList.toggle('on', TOUCH && !!S.race && !S.paused && (S.mode === 'race' || S.mode === 'countdown' || S.mode === 'intro' || S.mode === 'finish')); }

// ---------- race ----------
function startRace(cfg) {
  if (cfg.mode !== 'pursuit') pursuit?.stop();   // story pursuit never leaks into races, trials or friend rooms
  // Prototype tuning is isolated to solo workshop runs; regular races stay stock.
  // parts apply everywhere except online rooms (fair lobbies); workshop tuning layers on top
  const fitted = cfg.mode === 'online' ? HANDLING : partHandling(HANDLING, PROG.garage);
  player.handling = cfg.mode === 'workshop' ? tunedHandling(fitted, cfg.tuning) : fitted; player.overtakes = 0; fitPlayerKit(cfg.mode === 'online');
  S.freeze = false; S.autopilot = false; S.debugCam = null; S.demo = null;
  setPreset(cfg.preset);
  fx.clear(); cracks.clear(); props.resetBreakables();
  for (const p of track.paths) for (const o of p.obstacles) o.broken = false;
  const r = rng(Date.now() & 0xffff);
  S.raceSeed = cfg.seed ?? (Date.now() & 0xffffff); seedSim(S.raceSeed);
  const n = 1 + cfg.rivals;
  racers.forEach((rc, i) => { rc.active = i < n; rc.obj.visible = rc.active; for (const t of rc.trails) t.mesh.visible = rc.active; });
  // grid: two columns behind the line; player mid-pack
  const order = [...Array(n).keys()].sort(() => r() - 0.5); const pi = order.indexOf(0); if (n > 2) { order.splice(pi, 1); order.splice(Math.min(n - 1, n - 2), 0, 0); }
  order.forEach((idx, slot) => {
    const rc = racers[idx]; rc.reset(track.startS - 14 - Math.floor(slot / 2) * 13, slot % 2 ? 6.5 : -6.5);
    const sk = cfg.chapter != null ? STORY[cfg.chapter].skill : cfg.mode === 'online' ? SKILL[1] : cfg.skillRange || SKILL[cfg.skill ?? 1];
    rc.skill = lerp(sk[0], sk[1], r()); rc.tend = TENDENCY[['keeper', 'contact', 'drafter', 'keeper', 'drafter', 'keeper'][idx]]; rc.aggro = rc.tend.contact; rc.offset = (r() - 0.5) * 6; rc.choice = [r() < 0.5 ? 1 : 0, r() < 0.4 ? 1 : 0]; rc.boostMood = r();
  });
  guide.reset(player, cfg.laps);
  S.race = { cfg, laps: cfg.laps, t: 0, finishOrder: [], done: false, countdown: 3.2, introT: 0, actOneSignals: new Set(), objective: false, checkpoints: new Set() };
  S.race.shots = pickIntroShots(); S.race.introDur = S.race.shots.reduce((a, q) => a + q.d, 0);
  S.mode = 'intro'; S.race.introT = S.race.introDur; S.simT = 0; S.paused = false; S.timeScale = 1; S.slowT = 0; S.damage = 0; S.lensWet = 0; S.splash = 0;
  S.cam.mode = 'chase'; S.cam.focus = null; S.cam.snap = true; S.lastPos = 0;
  ui.hideAll(); post.U.uLetter.value = 1;
  audio.music('zones', 2); audio.play('engine_start', 0.6);
  for (const l of props.gateLamps) l.material.color.setRGB(0.2, 0.02, 0.02);
  ui.subtitle(cfg.chapter != null ? STORY[cfg.chapter].title : `${PRESETS[cfg.preset].name} · ${cfg.laps} LAP${cfg.laps > 1 ? 'S' : ''}`, 3.2);
  racers.forEach((rc) => rc.active && rc.updateVisual(0.016, camera));
}
// Input curves: keyboard ramps linearly toward ±1 (faster release, snaps through zero); pads/touch use deadzone + expo.
const INPUT = { keyRamp: 6.5, keyRelease: 11, padDead: 0.12, padExpo: 1.6 };
function readInput(dt) {
  const inp = player.input, gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected) : null;
  let thr = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0, br = keys.has('KeyS') || keys.has('ArrowDown') || keys.has('ControlLeft') || keys.has('ControlRight') ? 1 : 0;
  let st = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let boost = keys.has('ShiftLeft') || keys.has('ShiftRight'), over = keys.has('Space'), analog = false;
  if (gp) {
    const ax = gp.axes[0] || 0;
    if (Math.abs(ax) > INPUT.padDead) { st = Math.sign(ax) * Math.pow((Math.abs(ax) - INPUT.padDead) / (1 - INPUT.padDead), INPUT.padExpo); analog = true; }
    thr = Math.max(thr, gp.buttons[7]?.value || 0); br = Math.max(br, gp.buttons[6]?.value || 0);
    boost = boost || gp.buttons[0]?.pressed; over = over || gp.buttons[1]?.pressed;
    if (gp.buttons[9]?.pressed && !S._gpStart) pause(!S.paused); S._gpStart = gp.buttons[9]?.pressed;
  }
  if (TOUCH && touch.id !== null) { st = touch.steer; analog = true; }
  if (TOUCH) { boost = boost || touch.boost; over = over || touch.over; br = Math.max(br, touch.brake ? 1 : 0); }
  if (SET.autothrust && !br) thr = 1;
  const o = S.simOverride;
  if (o) { thr = o.throttle ?? thr; st = o.steer ?? st; boost = o.boost ?? boost; over = o.over ?? over; br = o.brake ?? br; analog = true; }
  inp.throttle = thr; inp.brake = br; inp.boost = boost; inp.over = over;
  if (analog) inp.steer = st;
  else { const cur = inp.steer, profile = SET.steering === 1 ? 0.7 : SET.steering === 2 ? 1.35 : 1, rate = (st === 0 || (cur !== 0 && Math.sign(st) !== Math.sign(cur)) ? INPUT.keyRelease : INPUT.keyRamp) * profile; inp.steer = cur + clamp(st - cur, -rate * dt, rate * dt); }
}

const DT = 1 / 120;
function simStep(dt) {
  const R = S.race; if (!R) return;
  const act = racers.filter((r) => r.active);
  if (S.mode === 'race') {
    R.t += dt;
    if (S.autopilot && !player.finished) aiDrive(player, act, null, dt);
    for (const r of act) if (r !== player) { aiDrive(r, act, player, dt); if (r.finished) { r.input.throttle = Math.min(r.input.throttle, 0.5); r.input.boost = false; r.input.over = false; } } // cooldown lap keeps the real driver
    if (S.rec) { const q = player.input; S.rec.inputs.push([q.throttle, q.brake, q.steer, q.boost ? 1 : 0, q.over ? 1 : 0]); }   // exact values: replay must be bit-identical
    const isPursuit = R.cfg.mode === 'pursuit';
    if (isPursuit) pursuit.modInput(player.input);
    const wet = env.rainAmt > 0.3; for (const r of act) { r.weatherWet = wet; r.step(dt, R.t); }
    contacts(act, R.t, dt);
    if (isPursuit) pursuit.step(dt); else guide.step(player,dt);
    if (R.cfg.mode === 'story' && R.cfg.chapter === 0) {
      const beat = player.lap >= 2 ? 2 : R.t > 35 ? 1 : R.t > 12 ? 0 : -1;
      if (beat >= 0 && !R.actOneSignals.has(beat)) {
        R.actOneSignals.add(beat);
        ui.subtitle(['ODA: The carriers are descending. Keep racing. They have not cut this channel yet.', 'ODA: Emergency lights across the coast. Get to the line; the packet is ready.', 'ODA: Distress packet sent. Hold a podium position. Someone is answering.'][beat], 8);
      }
    }
  }
  S.simT += dt;
}
function finishCheck() {
  const R = S.race, act = racers.filter((r) => r.active);
  if (R.cfg.mode === 'online') return;
  const now = act.filter((r) => !r.finished && r.lap > R.laps && (r !== player || guide.state.done)).sort((a, b) => (a.lapCrossT ?? R.t) - (b.lapCrossT ?? R.t)); // same-tick ties: earlier line crossing wins
  for (const r of now) { r.finished = true; r.finishTime = r.lapCrossT ?? R.t; R.finishOrder.push(r); }
  if (now.includes(player)) onPlayerFinish();
}
function onPlayerFinish() {
  const R = S.race; const pos = R.finishOrder.indexOf(player) + 1;
  if (SET.callouts) ui.callout(pos === 1 ? 'VICTORY' : `P${pos}`, 'big', 2.2);
  audio.play(pos === 1 ? 'superboost' : 'braam', 0.6);
  S.slowT = 1.2; S.mode = 'finish'; R.finishCam = 4.5; S.cam.focus = player;
  if (!SET.autothrust) player.input.throttle = 0.3;
}
function showResults() {
  if (S.race.resultsShown) return; S.race.resultsShown = true;
  const R = S.race, act = racers.filter((r) => r.active);
  const rest = act.filter((r) => !r.finished).sort((a, b) => b.progress - a.progress);
  const order = [...R.finishOrder, ...rest];
  const avg = (r) => Math.max(40, r.v || 60);
  const rows = order.map((r, i) => ({ pos: i + 1, name: r.name + (r === player ? ' ◂ YOU' : ''), player: r === player, time: r.finished ? fmtTime(r.finishTime) : fmtTime(R.t + ((R.laps + 1) * track.main.length - r.progress) / avg(r)) + '*', best: fmtTime(r.bestLap), td: String(r.takedowns) }));
  const pos = order.indexOf(player) + 1;
  S.mode = 'results'; post.U.uLetter.value = 0;
  const cfg = R.cfg; const again = () => startRace(cfg);
  let title = pos === 1 ? 'VICTORY' : `FINISHED P${pos}`, sub = `${PRESETS[cfg.preset].name} · ${cfg.laps} LAPS · ${player.takedowns} TAKEDOWNS · ${player.crashCount} WRECKS`;
  const scrap = raceScrap({ place: pos, field: order.length, takedowns: player.takedowns, overtakes: player.overtakes || 0, mode: cfg.mode });
  if (scrap) { PROG.garage.scrap += scrap; saveProg(); sub += ` · +${scrap} SCRAP`; }
  const items = [{ label: 'RACE AGAIN', act: again }, { label: 'FLIGHT DECK', act: endToMenu }, ...(scrap ? [{ label: `HANGAR · ${PROG.garage.scrap} SCRAP`, act: () => enterHangar() }] : [])];
  if (cfg.mode === 'workshop') { title = 'TEST RUN COMPLETE'; items[1] = { label: 'RETURN TO WORKSHOP', act: () => enterHangar() }; }
  if (cfg.mode === 'story') {
    const c = STORY[cfg.chapter], ok = storySucceeded(cfg, pos, c.need, R);
    if (cfg.chapter === 1) sub = (R.objective ? 'RELAY COMPLETE · ' : 'RELAY MISSED · ') + sub;
    sub = (ok ? 'OBJECTIVE MET · ' : `OBJECTIVE FAILED — NEEDED P${c.need} · `) + sub;
    if (ok) { if (cfg.chapter === 1) PROG.campaignChoice = cfg.choice; if (cfg.chapter === 2) PROG.campaignComplete = true; PROG.unlocked = Math.max(PROG.unlocked, Math.min(STORY.length, cfg.chapter + 2)); saveProg(); }
    items.unshift({ label: ok ? (cfg.chapter === 0 ? 'ACT I · AFTERMATH' : cfg.chapter < STORY.length - 1 ? 'DEBRIEF ▸ NEXT CHAPTER' : 'DEBRIEF ▸ EPILOGUE') : 'DEBRIEF', act: () => {
      ui.transmission(c.title + (ok ? ' // CLEARED' : ' // FAILED'), '◢ ODA, HANGAR 9', [...(ok ? c.win : c.lose), ...(cfg.chapter === 1 ? [ok ? missionFor(cfg.choice).success : !R.objective ? missionFor(cfg.choice).failure : 'Relay complete. A top-two finish is still needed.'] : [])], () => { if (ok && cfg.chapter === 0) { S.mode = 'menu'; playScene(1, storyMenu, !!SET.motion, {label:'Act I complete · Back to chapters', title:'SOMEONE ANSWERED', caption:'Twelve settlements heard your signal. The invasion has begun. Hangar 9 is no longer alone.'}); } else if (ok && cfg.chapter < STORY.length - 1) briefing(cfg.chapter + 1); else if (ok) { playScene(2, endToMenu, !!SET.motion); } else again(); });
    } });
  }
  if (cfg.mode === 'tour' && PROG.tour?.cup === cfg.cup && PROG.tour.event === cfg.event) {
    const cup = CUP[cfg.cup], gained = recordEvent(PROG, order.map((r) => r.name)); saveProg();
    const table = standings(PROG), mine = table.findIndex(([n]) => n === player.name) + 1, done = cupDone(PROG);
    title = `${cup.name.toUpperCase()} · EVENT ${cfg.event + 1}/${cup.events.length} · P${pos}`;
    sub = `+${gained[player.name] || 0} PTS · ${mine}${['ST', 'ND', 'RD'][mine - 1] || 'TH'} IN THE CUP (${table[mine - 1]?.[1] || 0} PTS) · LEADER ${table[0][0] === player.name ? 'YOU' : table[0][0]} ${table[0][1]}` + (scrap ? ` · +${scrap} SCRAP` : '');
    const nx = done ? null : cup.events[PROG.tour.event];
    items.splice(0, items.length,
      done ? { label: 'CUP FINALE ▶', primary: true, act: tourFinale } : { label: `NEXT EVENT ▶ ${cName(nx.circuit).toUpperCase()} · ${PRESETS[nx.preset].name}`, primary: true, act: startTourEvent },
      { label: 'RETRY EVENT', desc: 'THIS RESULT IS DISCARDED', act: () => { rollbackEvent(PROG); saveProg(); startRace(cfg); } },
      { label: 'STANDINGS', act: () => tourMenu(true) }, { label: 'FLIGHT DECK', act: endToMenu });
  }
  if (cfg.mode === 'trial') { title = 'TIME TRIAL'; sub = `BEST LAP ${fmtTime(player.bestLap)} · TOTAL ${fmtTime(player.finishTime)}`; }
  ui.results(rows, title, sub, items);
  audio.music('music_menu', 2);
}

// ---------- events → feel ----------
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _hd = new THREE.Vector3();
function trauma(a) { S.cam.trauma = Math.min(1.2, S.cam.trauma + a * (SET.shake ? 1 : 0.25)); }
function distVol(p) { return clamp(1 - camera.position.distanceTo(p) / 160, 0, 1); }
function handleEvents() {
  for (const r of racers) {
    if (!r.active) { r.events.length = 0; continue; }
    const me = r === player && !S.demo;
    for (const e of r.events) {
      switch (e.type) {
        case 'wall': {
          const heavy = e.tier === 'heavy', p = _v.copy(r.pos).addScaledVector(r.right, e.side * 2.8);
          feedback.impact({ pos: p, dir: _w.copy(r.right).multiplyScalar(-e.side).addScaledVector(r.fwd, -0.6), tier: e.tier, mat: 'wall', k: e.imp / (heavy ? 24 : 9), me,
            crackAt: [e.side > 0 ? 0.82 : 0.18, 0.62 + Math.random() * 0.2] });
          if (me && heavy) S.damage = Math.min(1, S.damage + e.imp / 70);
          break;
        }
        case 'hit': {
          const t = e.tier, p = _v.copy(r.pos).addScaledVector(r.fwd, 3);
          feedback.impact({ pos: p, dir: _w.copy(r.fwd).negate(), tier: t, mat: materialOf(e.o.kind), k: e.sev / (t === 'heavy' ? 40 : t === 'shunt' ? 16 : 6), me,
            crackAt: [0.35 + Math.random() * 0.3, 0.6 + Math.random() * 0.2] });
          if (me && t === 'heavy') S.damage = Math.min(1, S.damage + e.sev / 60);
          break;
        }
        case 'break': {
          const o = e.o; props.breakObstacle(o); const p = o.pos || r.pos;
          const col = o.kind === 'crystal' ? (Math.random() < 0.5 ? [0.6, 3, 3.5] : [3, 0.8, 3.5]) : [0.6, 2.8, 3.2];
          fx.burst(p.clone().add(new THREE.Vector3(0, 1.5, 0)), col, o.kind === 'crystal' ? 70 : 45, 18, 0.9, 0.2); fx.glow(p.clone().add(new THREE.Vector3(0, 1.5, 0)), col.map((c) => c * 1.5), 4, 0.25);
          for (let k = 0; k < (o.kind === 'crystal' ? 6 : 2); k++) fx.chunk(p.clone().add(new THREE.Vector3(0, 1, 0)), r.fwd.clone().multiplyScalar(r.v * 0.4).add(new THREE.Vector3((Math.random() - 0.5) * 12, 6 + Math.random() * 8, (Math.random() - 0.5) * 12)), 0.4);
          if (me || distVol(p) > 0.3) { audio.pick('crack', 2, me ? 0.45 : 0.25, 1.2 + Math.random() * 0.4); audio.play('splash_0', 0.2, 1.4); }
          if (me) trauma(0.08);
          break;
        }
        case 'near': if (me) { audio.pick('whoosh', 2, 0.55, 1 + Math.random() * 0.2); S.cam.kickF = Math.min(10, S.cam.kickF + 5); feedback.rumble([0.04, 0.25, 70]); } break;
        case 'bump': {
          const p = _v.copy(r.pos).lerp(e.other.pos, 0.5);
          feedback.impact({ pos: p, dir: _w.set(0, 1, 0), tier: e.tier, mat: 'ship', k: 1, me });
          break;
        }
        case 'energy': if (me) { audio.blip(1320, 0.04, 'sine', 0.025); hud.pip(e.why); } break;
        case 'overtake': if (me) { audio.pick('whoosh', 2, 0.5, 1.25); feedback.rumble([0.04, 0.2, 70]); hud.pip('PASS'); player.overtakes = (player.overtakes || 0) + 1; if (!S.demo) ui.feed(`OVERTAKE · ${e.other.name} · +ENERGY`, 'up'); } break;
        case 'charged': if (me) { audio.play('el_energy_full', 0.55); hud.ready(); } break;
        case 'closepass': if (me) { audio.pick('whoosh', 2, 0.6, 1.15); S.cam.kickF = Math.min(10, S.cam.kickF + 4); feedback.rumble([0.05, 0.3, 90]); if (!S.demo) ui.feed(`CLOSE PASS · ${e.other.name}`, 'up'); } break;
        case 'heatwarn': if (me) { audio.blip(1320, 0.09, 'square', 0.05); audio.blip(1320, 0.09, 'square', 0.05); ui.subtitle('◢ CORE HEAT HIGH — COOL ON WATER, IN THE CAVES, OR VENT (SPACE)', 2.6); } break;
        case 'overheat': if (me) { audio.play('grind', 0.5, 0.6); audio.crackle(10); fx.smoke(r.pos, 16, [0.7, 0.72, 0.75], 3, 6, 0.5); trauma(0.3); if (SET.callouts) ui.callout('OVERHEAT', 'td', 1.4); } break;
        case 'vent': if (me) { audio.play('whoosh_1', 0.6, 0.7); fx.smoke(_v.copy(r.pos).addScaledVector(r.fwd, -4), 10, [0.75, 0.78, 0.8], 2.5, 5, 0.45); ui.feed('VENTED · HEAT −25%', 'up'); } break;
        case 'wrongway': if (me && SET.callouts) ui.callout('◂ WRONG WAY', 'td', 1.6); break;

        case 'crash': {
          fx.explosion(e.pos, me ? 1.1 : 0.9); const pl = world.pool[S._poolI = ((S._poolI || 0) + 1) % 2]; pl.position.copy(e.pos).y += 3; pl.intensity = 900; pl.userData.decay = 1;
          audio.play('impact_big', me ? 0.9 : 0.8 * Math.max(0.3, distVol(e.pos))); audio.pick('smash', 2, me ? 0.8 : 0.6 * Math.max(0.3, distVol(e.pos)));
          if (!S.demo) ui.feed(e.by ? `${e.by.name} ✕ ${r.name}` : `${r.name} · WRECKED`, e.by ? 'td' : '');
          if (me) { trauma(1.2); feedback.rumble(TIER.wreck.rumble); cracks.hit(0.5 + (Math.random() - 0.5) * 0.3, 0.45, 1.3); audio.pick('crack', 2, 0.9); S.slowT = 1.6; S.cam.focus = r; S.cam.orbitT = 0; S.flash = 0.5; if (SET.callouts) ui.callout(e.cause === 'takedown' && e.by ? `TAKEN DOWN · ${e.by.name}` : 'WRECKED', 'td', 1.8); }
          else if (e.by === player) {
            player.takedowns++; player.energy = Math.min(1, player.energy + 0.35);
            S.slowT = 0.35; trauma(0.45); feedback.rumble([0.7, 0.9, 340]); audio.play('braam', 0.6);
            if (SET.callouts) ui.callout(`TAKEDOWN · ${r.name}`, 'td', 1.6);
          } else if (distVol(e.pos) > 0.2) trauma(0.3);
          break;
        }
        case 'overdrive': if (me) { audio.play('el_overdrive_surge', 0.8); audio.play('superboost', 0.45); audio.play('impact_big', 0.55, 0.55); fx.shock(r.pos.clone(), r.fwd.clone(), 24, [2, 0.8, 3]); world.vapor.visible = true; world.vapor.userData.t = 0.7; S.cam.kickF += 16; if (S.cam.boomV !== undefined) S.cam.boomV += 22; S.flash = 0.35; trauma(0.45); feedback.rumble([0.5, 0.6, 320]); if (SET.callouts) ui.callout('OVERDRIVE', 'over', 1.1); } break;
        case 'land': if (e.imp > 10) {
          feedback.impact({ pos: r.pos, dir: _w.set(0, 1, 0), tier: e.imp > 30 ? 'heavy' : e.imp > 18 ? 'shunt' : 'brush', mat: r.zone === ZONE.lake ? 'water' : 'ground', k: e.imp / 35, me, stop: false });
          if (me && S.cam.offV) S.cam.offV.y -= e.imp * 0.18;
        } break;
        case 'lap': {
          if (!me) break;
          const R = S.race;
          if (R.cfg.mode === 'story' && R.cfg.chapter !== 0 && e.lap === 2) ui.subtitle('ODA: Carrier lights on the horizon. Keep the relay channel open.', 6);
          if (e.lap > 1 && e.lap <= R.laps && SET.callouts) { const act = racers.filter((x) => x.active); const pos = 1 + act.filter((x) => x !== player && x.progress > player.progress).length; ui.callout(`${e.lap === R.laps ? 'FINAL LAP' : `LAP ${e.lap}/${R.laps}`} · P${pos}/${act.length}`, 'cool', 1.6); }
          break;
        }
        case 'branch': if (me && recordCheckpoint(S.race.cfg, e.name, S.race)) { ui.subtitle('ODA: Relay received. Finish in the top two to secure the final.', 6); break; } if (me) ui.subtitle(e.name === 'lake' ? '◢ LAKE ROUTE — MIND THE STACKS' : '◢ CRYSTAL SLIPSTREAM — CELLS CHARGING', 1.8); break;
        case 'respawn': if (me) { S.cam.focus = null; S.damage *= 0.5; S.cam.snap = true; } break;
      }
    }
    r.events.length = 0;
  }
}

// ---------- cameras ----------
const camF = newFrame();
// ---------- pre-race director: 2 random establishing shots, then the orbit-in to the chase cam ----------
// Cosmetic only (Math.random, never the seeded sim stream).
const INTRO_SHOTS = ['sweep', 'rival', 'crane', 'nozzle', 'hero', 'flank'];
function pickIntroShots() {
  const pool = INTRO_SHOTS.slice().sort(() => Math.random() - 0.5), side = Math.random() < 0.5 ? -1 : 1;
  const rivals = racers.filter((r) => r.active && r !== player);
  return [...pool.slice(0, 2).map((name) => ({ name, d: 1.35 + Math.random() * 0.35, side, rival: rivals.length ? rivals[(Math.random() * rivals.length) | 0] : player })), { name: 'orbit', d: 1.9, side }];
}
const introF = newFrame();
function introCamera(R, pos, look) {
  const C = S.cam, el = R.introDur - Math.max(0, R.introT); let t0 = 0, q = R.shots[R.shots.length - 1];
  for (const sh of R.shots) { if (el < t0 + sh.d) { q = sh; break; } t0 += sh.d; }
  const k = clamp((el - t0) / q.d, 0, 1), e = smoothstep(0, 1, k), P = player, sd = q.side;
  P.path.frame(P.s, introF); const F = introF, clampX = (x) => clamp(x, -F.bL + 2.5, F.bR - 2.5);
  const at = (s, x, h, out) => P.path.point(s, clampX(x), h, out);
  let fov = 60;
  if (q.name === 'sweep') { at(P.s + 26 - e * 6, lerp(-F.hw * 0.7, F.hw * 0.7, e) * sd, 1.6, pos); at(P.s - 8, 0, 1.2, look); fov = 50; }
  else if (q.name === 'rival') { const r = q.rival; pos.copy(r.pos).addScaledVector(r.right, sd * 5.2).addScaledVector(r.up, 1.1).addScaledVector(r.fwd, 2.5 - e * 3); look.copy(r.pos).addScaledVector(r.fwd, 1.5).addScaledVector(r.up, 0.5); fov = 42; }
  else if (q.name === 'crane') { at(P.s - 34 + e * 22, sd * 6, 46 - e * 18, pos); at(P.s + 50, 0, 2, look); fov = 58; }
  else if (q.name === 'nozzle') { pos.copy(P.pos).addScaledVector(P.fwd, -7.5 + e * 1.5).addScaledVector(P.right, sd * 2.7).addScaledVector(P.up, 0.35); look.copy(P.pos).addScaledVector(P.fwd, 6).addScaledVector(P.up, 0.6); fov = 48; }
  else if (q.name === 'hero') { const inward = -Math.sign(P.x || 1); pos.copy(P.pos).addScaledVector(P.fwd, 7.5 - e * 2).addScaledVector(P.right, inward * 4.6).addScaledVector(P.up, 1.1); look.copy(P.pos).addScaledVector(P.up, 0.6); fov = 50; }   // between the grid columns, clear of the row ahead
  else if (q.name === 'flank') { at(P.s + lerp(-30, 30, e), sd * F.hw * 0.95, 3.5, pos); look.copy(P.pos).addScaledVector(P.up, 1); fov = 40; }
  else { const a = lerp(1.6, 0, e) * sd, dist = lerp(40, 12, e), hgt = lerp(30, 4.5, e);
    pos.copy(P.pos).addScaledVector(F.t, -Math.cos(a) * dist).addScaledVector(F.r, Math.sin(a) * dist).addScaledVector(F.u, hgt);
    look.copy(P.pos).addScaledVector(F.t, lerp(5, 25, e)).addScaledVector(F.u, lerp(1, 2.5, e)); fov = lerp(55, 70, e); }
  pos.y = Math.max(pos.y, terrain.heightAt(pos.x, pos.z) + 0.8);
  C.pos.copy(pos); C.look.copy(look); C.fov = fov;
}
function updateCamera(dt, rdt) {
  const C = S.cam; let pos = _v, look = _w;
  if (S.debugCam) { camera.position.copy(S.debugCam.p); camera.lookAt(S.debugCam.l); camera.fov = S.debugCam.fov || 70; camera.updateProjectionMatrix(); world.camPath = track.main; world.camS = S.debugCam.s || 0; return; }
  if (S.demo && !S.race) { demoCamera(rdt); }
  else if (S.mode === 'title' || S.mode === 'menu' || S.mode === 'boot' || S.mode === 'boot-ready' || S.mode === 'title-wait' || S.mode === 'results' || (S.mode !== 'race' && !S.race)) {
    // attract: dolly along the track with slow crane moves
    const A = S.attract; A.s += rdt * 38; A.shotT += rdt;
    if (A.shotT > 11) { A.shotT = 0; A.shot = (A.shot + 1) % 4; const p = [track.main, track.lake, track.cave, track.main][A.shot]; A.path = p; A.s = [track.startS - 200, 120, 260, 4450][A.shot]; }
    const p = A.path; p.frame(A.s, camF);
    const k = A.shotT / 11, side = Math.sin(A.shot * 2.1 + 0.5) > 0 ? 1 : -1;
    pos.copy(camF.p).addScaledVector(camF.r, side * (6 + 10 * k)).addScaledVector(camF.u, 5 + 14 * (1 - k) + Math.sin(S.time * 0.3) * 2);
    p.frame(A.s + 60, camF); look.copy(camF.p).addScaledVector(camF.u, 6);
    C.pos.lerp(pos, A.shotT < 0.05 ? 1 : 1 - Math.exp(-4 * rdt)); C.look.lerp(look, A.shotT < 0.05 ? 1 : 1 - Math.exp(-4 * rdt));
    C.fov = damp(C.fov, 62, 2, rdt);
    camera.position.copy(C.pos); camera.lookAt(C.look);
    world.camPath = p; world.camS = A.s;
  } else {
    const R = S.race; let tgt = C.focus || player;
    if (S.mode === 'intro') introCamera(R, pos, look); else if (C.focus && (C.focus.wrecked > 0 || S.mode === 'finish')) {
      C.orbitT += rdt; const f = C.focus; const a = C.orbitT * 0.9 + 0.6;
      const center = f.pos; const dist = S.mode === 'finish' ? 14 : 16;
      pos.set(center.x + Math.cos(a) * dist, center.y + 5 + C.orbitT * 1.5, center.z + Math.sin(a) * dist);
      look.copy(center);
      C.pos.lerp(pos, 1 - Math.exp(-6 * rdt)); C.look.lerp(look, 1 - Math.exp(-10 * rdt)); C.fov = damp(C.fov, 60, 3, rdt);
    } else if (C.mode === 'bumper') {
      pos.copy(tgt.pos).addScaledVector(tgt.up, 1.25).addScaledVector(tgt.fwd, -0.4);
      look.copy(pos).addScaledVector(tgt.fwd, 30).addScaledVector(tgt.up, 0.2);
      C.pos.copy(pos); C.look.copy(look);
      C.fov = damp(C.fov, 80 + tgt.speed01 * 22 + (tgt.boosting ? 6 : 0) + (tgt.overT > 0 ? 14 : 0) + C.kickF, 4, rdt);
    } else {
      tgt.path.frame(tgt.s, camF);
      const sp = tgt.speed01;
      // --- inertial boom: acceleration stretches it, braking compresses it, springs overshoot a little
      if (!C.off) { C.snap = true; C.off = new THREE.Vector3(); C.offV = new THREE.Vector3(); C.lookOff = new THREE.Vector3(); C.lookV = new THREE.Vector3(); C.boom = 10; C.boomV = 0; C.accF = 0; C.prevV = tgt.v; }
      const acc = rdt > 0 ? (tgt.v - C.prevV) / rdt : 0; C.prevV = tgt.v;
      C.accF = damp(C.accF, clamp(acc, -90, 90), 5, rdt);
      const camK = [0.8, 1, 1.22][SET.camDist ?? 1];
      const boomT = camK * (9.0 + sp * 2.4) + clamp(C.accF * 0.075, -2.6, 4.5) + (tgt.boosting ? 1.2 : 0) + (tgt.overT > 0 ? 2.6 : 0);
      C.boomV += ((boomT - C.boom) * 48 - C.boomV * 8.5) * rdt; C.boom += C.boomV * rdt;
      const up = (2.9 + sp * 0.5) * (0.88 + 0.12 * camK) - clamp(C.accF * 0.01, -0.4, 0.6) + (tgt.zone === ZONE.cave ? -0.8 : 0);
      const heading = _hd.copy(camF.t).lerp(tgt.fwd, 0.5).normalize();
      const offT = _w.copy(heading).multiplyScalar(-C.boom).addScaledVector(camF.u, up);
      // lateral swing: the offset (not the position) is sprung, so the cam lags in turns but never falls behind at speed
      C.offV.addScaledVector(_v.copy(offT).sub(C.off), 34 * rdt).multiplyScalar(Math.max(0, 1 - 7.5 * rdt));
      C.off.addScaledVector(C.offV, rdt);
      const lookT = _v.copy(heading).multiplyScalar(14 + sp * 10).addScaledVector(camF.u, 1.6);
      C.lookV.addScaledVector(lookT.sub(C.lookOff), 90 * rdt).multiplyScalar(Math.max(0, 1 - 13 * rdt));
      C.lookOff.addScaledVector(C.lookV, rdt);
      if (C.snap) { C.off.copy(offT); C.offV.set(0, 0, 0); C.lookOff.copy(heading).multiplyScalar(14 + sp * 10).addScaledVector(camF.u, 1.6); C.lookV.set(0, 0, 0); C.boom = boomT; C.boomV = 0; C.snap = false; }
      C.pos.copy(tgt.pos).add(C.off); C.look.copy(tgt.pos).add(C.lookOff);
      // boost / overdrive onset punches
      if (tgt.boosting && !C.wasBoost) { C.kickF += 9; C.boomV += 9; }
      C.wasBoost = tgt.boosting;
      const FX = SPEEDFX[SET.speedfx ?? 1];
      C.fov = damp(C.fov, Math.min(SET.fov + FX.cap, SET.fov + sp * FX.sp + (tgt.boosting ? FX.boost : 0) + (tgt.overT > 0 ? FX.over : 0) + C.kickF * FX.kick + clamp(C.accF * 0.04, -2, 3) * FX.kick), 3.5, rdt);
    }
    camera.position.copy(C.pos); camera.lookAt(C.look);
    // roll with bank + steering for immersion
    const tgtRoll = S.mode === 'race' && !C.focus ? (-(player.steerVis * 0.07) - camF.bank * 0.6 - clamp(player.vx * 0.004, -0.06, 0.06)) : 0;
    C.roll = damp(C.roll, tgtRoll, 4, rdt); camera.rotateZ(C.roll);
    world.camPath = tgt.path; world.camS = tgt.s;
  }
  C.kickF = damp(C.kickF, 0, 3, rdt);
  // shake
  C.trauma = Math.max(0, C.trauma - rdt * 1.4);
  const sh = C.trauma * C.trauma, tt = S.time * 31;
  const spd = S.race && S.mode === 'race' ? player.speed01 : 0;
  const P = player, live = S.race && S.mode === 'race' && P && P.wrecked <= 0;
  const amp = live ? (SET.shake ? 1 : 0.25) * SPEEDFX[SET.speedfx ?? 1].shake * (0.0008 + spd * spd * 0.006 + (P.boosting ? 0.0028 : 0) + (P.overT > 0 ? 0.0075 : 0) + (P.scrape > 0 ? 0.006 : 0) + (P.zone === ZONE.lake && P.h < 3 ? 0.002 : 0)) : 0;
  const ts = S.time;
  camera.rotateX(noise2(tt, 1.3) * 0.05 * sh + (noise2(ts * 27, 9) + noise2(ts * 3.1, 19) * 0.7) * amp);
  camera.rotateY(noise2(tt, 7.1) * 0.05 * sh + noise2(ts * 24, 3) * amp * 0.7);
  camera.rotateZ(noise2(tt, 3.7) * 0.03 * sh + noise2(ts * 4.2, 33) * amp * 0.9);
  camera.translateY(noise2(ts * 38, 2) * amp * 7); camera.translateX(noise2(ts * 33, 6) * amp * 4);
  camera.fov = C.fov; camera.updateProjectionMatrix();
}

// ---------- environment per frame ----------
function updateEnv(dt) {
  const p = world.camPath || track.main; p.frame(world.camS || 0, F);
  const z = S.race && S.mode !== 'results' ? player.zone : S.demo ? racers[S.demo.focus].zone : F.zone;
  const inLake = z === ZONE.lake, inCave = z === ZONE.cave, inStorm = z === ZONE.storm, inWreck = z === ZONE.wreck;
  env.zoneCave = damp(env.zoneCave, inCave ? 1 : 0, 2.2, dt); env.zoneLake = damp(env.zoneLake, inLake ? 1 : 0, 1.2, dt);
  env.zoneStorm = damp(env.zoneStorm, inStorm ? 1 : 0, 0.6, dt); env.zoneWreck = damp(env.zoneWreck, inWreck ? 1 : 0, 1, dt);
  // lightning
  if (env.preset.lightning > 0 || env.zoneStorm > 0.5) {
    env.nextBolt -= dt;
    if (env.nextBolt <= 0) { env.flash = 0.35 + Math.random() * 0.4; env.nextBolt = 4 + Math.random() * (env.preset.lightning ? 7 : 14); strikeBolt(); }
  }
  applyEnv(env, lights, dt);
  scene.environmentIntensity = (1 - 0.8 * env.zoneCave) * (env.preset.night ? 0.45 : env.preset.storm > 0.5 ? 0.7 : 1);
  // sun light follows focus
  const focus = S.race ? player.pos : camera.position;
  lights.sun.target.position.copy(focus); lights.sun.position.copy(focus).addScaledVector(G.uSunDir.value, 700);
  lights.fill.position.copy(focus).addScaledVector(G.uSunDir.value, -300).setY(focus.y + 200); lights.fill.target.position.copy(focus);
  world.sky.position.copy(camera.position);
  world.rain.material.uniforms.uCam.value.copy(camera.position); world.rain.material.uniforms.uAmt.value = env.rainAmt;
  if (S.race) world.rain.material.uniforms.uVel.value.copy(player.fwd).multiplyScalar(player.v);
  world.motes.material.uniforms.uCam.value.copy(camera.position); world.motes.material.uniforms.uAmt.value = clamp(env.preset.motes + env.zoneCave * 0.6, 0, 1);
  world.motes.material.uniforms.uPix.value = renderer.getPixelRatio() * innerHeight / 900;
  props.update(dt, S.time, env, camera);
  world.living.update(dt, !!SET.motion);
  world.water.userData.update(dt, !!SET.motion);
  // player lights
  if (player) {
    world.under.position.copy(player.pos).addScaledVector(player.up, -1.2); world.under.color.copy(player.model.glowCol); world.under.intensity = (player.wrecked > 0 ? 0 : 60 + (player.boosting ? 40 : 0) + (player.overT > 0 ? 120 : 0)) * (S.race ? 1 : 0) * (player.pulse || 1);
    const night = env.preset.night || env.zoneCave > 0.3 || env.preset.storm > 0.5;
    world.head.position.copy(player.pos).addScaledVector(player.up, 0.6).addScaledVector(player.fwd, -3.5); world.head.target.position.copy(player.pos).addScaledVector(player.fwd, 40);
    world.head.intensity = S.race && player.wrecked <= 0 && night ? 900 : 0;
  }
  for (const l of world.pool) { l.intensity *= Math.exp(-dt * 5); }
  if (world.bolt.visible) { world.bolt.userData.t -= dt; world.bolt.material.color.setScalar(Math.random() < 0.3 ? 2 : 10); if (world.bolt.userData.t <= 0) world.bolt.visible = false; }
  if (world.vapor.visible) {
    const v = world.vapor, k = 1 - v.userData.t / 0.7; v.userData.t -= dt;
    v.position.copy(player.pos).addScaledVector(player.fwd, 1.5); v.quaternion.copy(player.obj.quaternion);
    v.scale.setScalar(0.8 + k * 2.4); v.material.uniforms.uA.value = Math.sin(Math.PI * clamp(k, 0, 1)) * 3.2;
    if (v.userData.t <= 0) v.visible = false;
  }
}

// lake wake + spray, rooster tails, scrape sparks, ambient emitters
function updateFeel(dt) {
  if (!S.race) return;
  for (const r of racers) {
    if (!r.active || r.wrecked > 0) continue;
    const near = camera.position.distanceTo(r.pos) < 220;
    if (r.zone === ZONE.lake && r.h < 3.2 && near) {
      const back = _v.copy(r.pos).addScaledVector(r.fwd, -4.5); back.y = 0.2;
      if (Math.random() < 0.9) fx.spray(back, r.fwd.clone().multiplyScalar(-r.v * 0.15).add(new THREE.Vector3(0, 4 + r.v * 0.06, 0)), r.v > 80 ? 3 : 2);
      if (r === player) { S.wakeT -= dt; if (S.wakeT <= 0) { S.wakeT = 0.08; S.wakeI = (S.wakeI + 1) % WAKE.length; WAKE[S.wakeI].set(r.pos.x, r.pos.z, 1); } }
    }
    // condition read on the craft itself: smoke when damaged, sparks when critical, steam from hot vents
    if (near && r.hull < 0.55 && Math.random() < (0.6 - r.hull) * 1.6) fx.smoke(_v.copy(r.pos).addScaledVector(r.right, (Math.random() < 0.5 ? -1 : 1) * 2.35).addScaledVector(r.fwd, -1.5).addScaledVector(r.up, 0.8), 1, [0.08, 0.08, 0.08], 1.2, 3, 0.45);
    if (near && r.hull < 0.3 && Math.random() < 0.25) fx.sparks(_v.copy(r.pos).addScaledVector(r.up, 0.6), r.up, 4, 6, [3, 1.6, 0.5]);
    if (near && r.heat > 0.72 && Math.random() < (r.heat - 0.7) * 3) fx.alpha.spawn(_v.copy(r.pos).addScaledVector(r.right, (Math.random() < 0.5 ? -1 : 1) * 2.35).addScaledVector(r.up, 0.9), _w.copy(r.up).multiplyScalar(4).addScaledVector(r.fwd, -r.v * 0.08), [0.8, 0.82, 0.85], 0.35, 0.6, 0.4, 0, -2, 1.5, 1.6);
    if (r.scrape > 0 && near) { const side = r.x > 0 ? 1 : -1; fx.sparks(_v.copy(r.pos).addScaledVector(r.right, side * 2.8), r.fwd.clone().multiplyScalar(-1), 3, 18); }
    if (r.overT > 0 && near) fx.add.spawn(_v.copy(r.pos).addScaledVector(r.fwd, -6).add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3)), r.fwd.clone().multiplyScalar(-30), [1.6, 0.5, 2.4], 1, 0.35, 0.18, 0.05);
  }
  // speed streaks rushing past the lens
  const P0 = player;
  if (P0.wrecked <= 0 && P0.v > 70 && S.cam.mode === 'chase') {
    const n = Math.min(10, ((P0.v - 70) * 0.05 + (P0.boosting ? 2 : 0) + (P0.overT > 0 ? 4 : 0) + P0.draft * 3) * SPEEDFX[SET.speedfx ?? 1].streaks);
    const col = P0.overT > 0 ? [1.4, 0.5, 2.0] : P0.draft > 0.3 ? [0.4, 0.9, 1.6] : env.zoneCave > 0.5 ? [0.3, 1.2, 1.3] : [0.7, 0.75, 0.8];
    for (let i = 0; i < n; i++) {
      if (Math.random() > 0.85) continue;
      const a = Math.random() * Math.PI * 2, rr = 3 + Math.random() * 9;
      _v.copy(camera.position).addScaledVector(P0.fwd, 25 + Math.random() * 30).addScaledVector(P0.right, Math.cos(a) * rr).addScaledVector(P0.up, Math.sin(a) * rr * 0.6 + 1);
      fx.add.spawn(_v, _w.copy(P0.fwd).multiplyScalar(-P0.v * 1.3), col, 0.95, 0.32, 0.045, 0.06);
    }
  }
  // hover wash: grit + leaf litter blasted off the ground under the hull
  if (P0.wrecked <= 0 && P0.zone !== ZONE.lake && P0.h < 2.6 && P0.v > 40 && Math.random() < 0.7) {
    const g = _v.copy(P0.pos).addScaledVector(P0.fwd, -3).addScaledVector(P0.up, -1.4);
    const c = env.zoneCave > 0.5 ? [0.08, 0.1, 0.12] : Math.random() < 0.3 ? [0.08, 0.14, 0.05] : [0.17, 0.14, 0.1];
    fx.alpha.spawn(g, _w.copy(P0.right).multiplyScalar((Math.random() - 0.5) * 24).addScaledVector(P0.fwd, -P0.v * 0.12).add(new THREE.Vector3(0, 2 + Math.random() * 3, 0)), c, 0.4, 0.6 + Math.random() * 0.5, 0.5, 0, 6, 1.5, 3);
  }
  // rival flybys: whoosh when someone passes you close
  for (const r of racers) {
    if (r === P0 || !r.active || r.wrecked > 0 || r.path !== P0.path) { r._ds = undefined; continue; }
    const ds = r.s - P0.s, dx = Math.abs(r.x - P0.x);
    if (r._ds !== undefined && Math.sign(ds) !== Math.sign(r._ds) && Math.abs(ds) < 20 && dx < 10) audio.play('whoosh_' + ((Math.random() * 2) | 0), 0.35 * (1 - dx / 12), 1 + Math.min(0.3, Math.abs(r.v - P0.v) / 343), 0, clamp((r.x - P0.x) / 10, -0.85, 0.85), true);
    r._ds = ds;
  }
  // position ticker
  if (S.mode === 'race' && S.race.t > 4) {
    const act = racers.filter((x) => x.active); const pos = 1 + act.filter((x) => x !== P0 && x.progress > P0.progress).length;
    if (S.lastPos && pos !== S.lastPos && S.time - (S.posT || 0) > 1.2) { ui.feed(`${pos < S.lastPos ? '▲' : '▼'} P${pos}/${act.length}`, pos < S.lastPos ? 'up' : 'down'); S.posT = S.time; }
    S.lastPos = pos;
  }
  for (const w of WAKE) w.z = Math.max(0, w.z - dt * 0.35);
  // lens: rain + lake spray + waterfall curtain
  const P = player;
  if (P.zone === ZONE.lake && P.h < 3.2 && P.v > 30) S.lensWet = Math.min(1, S.lensWet + dt * 0.45);
  const cur = props.curtain;
  if (cur && P.path === cur.path && Math.abs(P.s - cur.s) < 8 && !S._curtainHit) { S._curtainHit = true; S.splash = 1; S.lensWet = 1; audio.play('splash_0', 0.9, 0.7); audio.play('whoosh_1', 0.6, 0.6); trauma(0.25); if (SET.callouts) ui.subtitle('◢ THROUGH THE VEIL', 1.4); }
  if (cur && (P.path !== cur.path || Math.abs(P.s - cur.s) > 30)) S._curtainHit = false;
  S.lensWet = Math.max(env.rainAmt * 0.85, S.lensWet - dt * (P.v > 80 ? 0.12 : 0.06));
  S.splash = Math.max(0, S.splash - dt * 0.55);
  // emitters (wreck sparks/fire/smoke) near camera
  for (const em of props.emitters) {
    if (camera.position.distanceTo(em.pos) > 350) continue;
    if (Math.random() > em.rate * dt) continue;
    if (em.kind === 'sparks') fx.sparks(em.pos, new THREE.Vector3(0, -0.5, 0), 14, 12, [3, 1.8, 0.6]);
    else if (em.kind === 'fire') { fx.add.spawn(_v.copy(em.pos).add(new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 3, (Math.random() - 0.5) * 8)), new THREE.Vector3(0, 6 + Math.random() * 6, 0), [3, 1.0, 0.25], 1, 0.8, 2.2 + Math.random() * 2, 0, -2, 0.5, 1); }
    else fx.smoke(em.pos, 1, [0.1, 0.1, 0.1], 6, 6, 0.4);
  }
}

// ---------- main loop ----------
let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0;
const sunScreen = new THREE.Vector3(), sunUV = new THREE.Vector2();
// The live clock (`last`) is only ever advanced by real rAF frames. Tests call stepCore(dt) with an
// explicit delta and never touch it, so a stepped test can't push the clock ahead of wall time.
const hud = new DriveHud(document.getElementById('drive'));
const minimap = new Minimap(document.getElementById('minimap'));
function frame(now) { requestAnimationFrame(frame); const rdt = clamp((now - last) / 1000, 0, 0.05); last = Math.max(last, now); stepCore(rdt); }
function step(now) { stepCore(1 / 60); }   // legacy alias for diagnostics
function stepCore(rdt) {
  S.time += rdt; G.uTime.value = S.time;
  if (S.mode === 'boot' || !track || !env) return;
  if (S.mode === 'hangar' && hangar) { hangarFrame(rdt); return; }
  // slow-mo decays in real time
  if (S.slowT > 0) { S.slowT -= rdt; S.timeScale = damp(S.timeScale, 0.18, 12, rdt); } else S.timeScale = damp(S.timeScale, 1, 5, rdt);
  const hs = (S.hitstop || 0) > 0; if (hs) S.hitstop -= rdt;
  const ts = hs ? Math.min(S.timeScale, 0.05) : S.timeScale;   // hitstop: a few frames of near-freeze on heavy impacts
  const R = S.race;
  if (R && !S.paused && !S.freeze) {
    if (S.mode === 'intro') { R.introT -= rdt; if (R.introT <= 0) { S.mode = 'countdown'; R.countdown = 3.2; post.U.uLetter.value = 0; S.cam.snap = true; } }
    if (S.mode === 'countdown') {
      const before = Math.ceil(R.countdown); R.countdown = R.onlineStartAt ? (R.onlineStartAt-Date.now())/1000 : R.countdown-rdt; const after = Math.ceil(R.countdown);
      readInput(rdt);
      if (after !== before && after >= 1 && after <= 3) { ui.callout(String(after), 'big', 0.8); audio.blip(440, 0.25, 'sine', 0.12); const k = 3 - after; for (let i = 0; i <= Math.min(4, k * 2); i++) props.gateLamps[i].material.color.setRGB(4, 0.3, 0.1); }
      if (R.countdown <= 0) {
        S.mode = 'race'; ui.callout('GO', 'big', 0.9); audio.blip(880, 0.5, 'sine', 0.14);
        if (!S.hinted) { S.hinted = true; ui.subtitle(TOUCH ? 'DRAG LEFT SIDE TO STEER · HOLD BOOST · OVR WHEN SPINE CELLS PULSE' : 'W THRUST · A/D STEER · SHIFT BOOST · SPACE OVERDRIVE WHEN SPINE CELLS PULSE · ESC PAUSE', 6); }
        for (const l of props.gateLamps) l.material.color.setRGB(0.3, 4, 0.8);
        // launch boost for good timing
        if (player.input.throttle > 0.5) { player.v = 30; player.energy = Math.min(1, player.energy + 0.15); }
      }
    }
    if (S.mode === 'race' || S.mode === 'finish') {
      readInput(rdt);
      if (S.mode === 'finish') { player.input.throttle = 0.35; player.input.boost = false; player.input.over = false; }
      acc += rdt * ts; let n = 0;
      const wasMode = S.mode; if (S.mode === 'finish') S.mode = 'race';
      while (acc >= DT && n < 8) { simStep(DT); acc -= DT; n++; }
      S.mode = wasMode;
      finishCheck(); handleEvents();
      if (S.mode === 'finish') { R.finishCam -= rdt; if (R.finishCam <= 0) showResults(); }
      if (S.cam.focus && S.cam.focus !== player && S.cam.focus.wrecked <= 0 && S.mode === 'race') S.cam.focus = null;
    }
  }
  if (!R && S.demo && !S.freeze) { acc += rdt; let n = 0; while (acc >= DT && n < 8) { demoStep(DT); acc -= DT; n++; } handleEvents(); }
  const vdt = S.paused ? 0 : rdt * ts;
  if (R || S.demo) for (const r of racers) if (r.active) r.updateVisual(Math.max(vdt, 1e-4), camera);
  friends?.update(rdt);
  guide?.update(player, !!R && R.cfg.mode !== 'pursuit' && ['race','countdown','intro','finish'].includes(S.mode), SET.racingLine !== 0);
  pursuit?.frame(rdt, S.paused);
  updateCamera(vdt, S.paused ? 0 : rdt);
  updateEnv(S.paused ? 0 : rdt);
  if (!S.paused) { fx.update(vdt, terrain.heightAt); updateFeel(vdt); cracks.update(rdt, S.mode === 'race' ? 0.3 : 1.2); }
  audio.update(R && (S.mode === 'race' || S.mode === 'countdown' || S.mode === 'finish' || S.mode === 'intro') ? player : null, env, S.paused || !R, rdt, S.timeScale);
  hud.update(R && ['race','countdown','finish'].includes(S.mode) && !S.demo ? player : null, R && (R.cfg.rivals === 0 || ['trial','workshop'].includes(R.cfg.mode)));
  audio.hangarHum(S.mode === 'hangar');
  minimap.update(track, racers, R && !S.demo && !S.paused && R.cfg.mode !== 'pursuit' && ['race', 'finish'].includes(S.mode) ? player : null, guide?.gates, guide?.state?.next);
  showTouch();
  // post uniforms
  const U = post.U, p = player;
  const inRace = R && S.mode !== 'results';
  { const dv = inRace && rdt > 0 ? (p.v - (S.lastV ?? p.v)) / rdt : 0; S.lastV = p.v; S.accel = damp(S.accel || 0, clamp(dv / 45, 0, 1.6), 5, rdt); U.uAccel.value = SET.motion ? S.accel * SPEEDFX[SET.speedfx ?? 1].stretch : 0; }
  U.uTime.value = S.time; U.uSpeed.value = inRace ? p.speed01 : 0.1; U.uBoost.value = damp(U.uBoost.value, inRace && p.boosting ? 1 : 0, 6, rdt); U.uOver.value = damp(U.uOver.value, inRace && p.overT > 0 ? 1 : 0, 5, rdt);
  U.uWet.value = inRace ? S.lensWet : env.rainAmt * 0.6; U.uSplash.value = S.splash; U.uCave.value = env.zoneCave;
  S.damage = Math.max(0, S.damage - rdt * 0.35); U.uDamage.value = S.damage;
  S.flash = Math.max(0, S.flash - rdt * 2.5); U.uFlash.value = S.flash + env.flash * 0.08;
  U.uClean.value = SET.post === 0 || qs.has('raw') ? 1 : 0;
  U.uExposure.value = env.exposure; U.uMotion.value = SET.motion; U.uFrost.value = env.presetName === 'storm' ? 0.25 * env.rainAmt : 0;
  U.uBloomI.value = 0.035 + env.preset.night * 0.045 + env.zoneCave * 0.05;
  U.uCrackTint.value.setRGB(...(env.zoneCave > 0.5 ? [0.4, 1.0, 1.1] : env.zoneLake > 0.5 ? [0.7, 0.9, 1.0] : [1.0, 0.92, 0.82]));
  // god rays from the sky sun
  sunScreen.copy(camera.position).addScaledVector(SKY.uSunDir.value, 1000).project(camera);
  const onScreen = sunScreen.z < 1 && Math.abs(sunScreen.x) < 1.6 && Math.abs(sunScreen.y) < 1.6;
  sunUV.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5);
  const raysI = onScreen && SKY.uSunDir.value.y > -0.02 ? (1 - SKY.uStorm.value * 0.9) * (1 - env.zoneCave) * 0.75 : 0;
  post.mRays.uniforms.uCol.value.copy(env.preset.sunCol);
  post.render(scene, camera, sunUV, raysI);
  fpsN++; fpsT += rdt; if (fpsT > 0.5) { document.getElementById('fps').textContent = `${(fpsN / fpsT).toFixed(0)} fps · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1e6).toFixed(2)}M tris`; fpsN = 0; fpsT = 0; }
}

// ---------- SIM test API ----------
window.SIM = {
  friends: () => ({ connected:friends?.connected,room:friends?.room }),
  checkpoints: () => ({...guide.state,count:guide.gates.length,nextGate:guide.gates[guide.state.next]}),
  circuit: () => ({id:circuitId,name:track.name,length:track.main.length}),
  openFriends: () => {stopLanding();ui.hideAll();S.mode='menu';friends.open();},
  pursuit: () => pursuit.state(),
  pursuitStart: (cp = 0) => { startPursuit(cp); SIM.skipIntro(); return pursuit.state(); },
  campaign: () => ({ objective: S.race?.objective, choice: S.race?.cfg.choice, chapter: S.race?.cfg.chapter }),
  state: () => ({ bootMs: S.bootMs, ship: S.shipAsset, terrainTex: S.terrainTex, mode: S.mode, paused: S.paused, t: S.race ? S.race.t : 0, simT: S.simT, path: player?.path.name, s: player?.s, x: player?.x, v: player?.v, vx: player?.vx, h: player?.h, energy: player?.energy, lap: player?.lap, zone: player?.zone, boosting: player?.boosting, overT: player?.overT, wrecked: player?.wrecked, cracks: cracks?.count, wet: S.lensWet, light: G.uLight.value, takedowns: player?.takedowns, progress: player?.progress, finished: player?.finished, lights: scene ? countLights() : 0, programs: renderer.info.programs?.length, racers: racers.filter((r) => r.active).map((r) => ({ n: r.name, path: r.path.name, s: Math.round(r.s), lap: r.lap, v: Math.round(r.v), w: r.wrecked > 0 })) }),
  ignite, mainMenu, start: (cfg = {}) => startRace({ preset: 'dusk', laps: 2, rivals: 5, mode: 'quick', ...cfg }),
  skipIntro: () => { if (S.race) { S.mode = 'race'; S.race.countdown = 0; post.U.uLetter.value = 0; for (const l of props.gateLamps) l.material.color.setRGB(0.3, 4, 0.8); } },
  shot(pathName, s, x = 0, warpS = 0.6, preset) { if (preset) setPreset(preset); if (!S.race) { SIM.start({ rivals: 5, laps: 3 }); SIM.skipIntro(); } SIM.autopilot(true, [pathName === 'lake' ? 1 : 0, pathName === 'cave' ? 1 : 0]); this.teleport(pathName, s, x, 85); S.freeze = false; this.warp(warpS); S.freeze = true; S.debugCam = null; this.render(12); return this.state(); },
  freeze: (b = true) => { S.freeze = b; },
  render(n = 1) { const before = last; for (let i = 0; i < n; i++) stepCore(1 / 60); S.clockTouched = last !== before; return n; },
  clock: () => ({ last, clockTouched: !!S.clockTouched }),
  feedback: (tier = 'heavy', mat = 'rock') => { feedback.impact({ pos: player.pos.clone().addScaledVector(player.fwd, 3), dir: player.fwd.clone().negate(), tier, mat, k: 1, me: true, crackAt: [0.5, 0.62] }); return feedback.log.slice(-1)[0]; },
  feedbackLog: () => feedback.log.slice(),
  // review captures: renders one frame and POSTs it to tools/devserver.py → docs/captures/<name>.jpg
  async capture(name, q = 0.9) { SIM.render(1); const url = renderer.domElement.toDataURL('image/jpeg', q); const r = await fetch('/__capture?name=' + encodeURIComponent(name), { method: 'POST', body: url }).catch(() => null); return r && r.ok ? r.text() : 'no capture server — run tools/devserver.py'; },
  // input recording for the handling gym: SIM.record(true) … drive … SIM.record(false) → replayable JSON (T.replay)
  record(on = true) {
    if (on) { const p = player; S.rec = { seed: S.raceSeed, preset: env.presetName, rivals: 0, start: { path: p.path.name, s: p.s, x: p.x, v: p.v, energy: p.energy, heat: p.heat, psi: p.psi }, inputs: [], c0: p.crashCount }; return true; }
    const r = S.rec; S.rec = null; if (!r) return null;
    r.end = { path: player.path.name, s: +player.s.toFixed(1), x: +player.x.toFixed(1), v: +player.v.toFixed(1), wrecks: player.crashCount - r.c0, steps: r.inputs.length }; delete r.c0;
    return r;
  },
  hangar: (view = 'three', paint) => { enterHangar(view); if (paint !== undefined) { hangar.setPaint(paint); hangarUI(); } SIM.render(40); return { view: hangar.view, paint: hangar.paint, ship: S.shipAsset }; },
  autopilot(on = true, choice = [0, 0]) { S.autopilot = on; player.choice = choice; player.skill = 1.02; player.tend = TENDENCY.keeper; player.offset = 0; return on; },
  warp(sec, inp = {}) {
    S.simOverride = S.autopilot ? null : inp; const n = Math.round(sec / DT);
    for (let i = 0; i < n; i++) { readInput(DT); simStep(DT); finishCheck(); if (i % 12 === 0) handleEvents(); }
    handleEvents(); racers.forEach((r) => { for (const t of r.trails) t.init = false; r.active && r.updateVisual(DT, camera); }); S.simOverride = null; S.cam.snap = true; return this.state();
  },
  teleport(pathName, s, x = 0, v = 60) { player.place(track[pathName], s, x, v); S.cam.snap = true; player.updateVisual(DT, camera); return this.state(); },
  pause: (b) => pause(b), preset: (n) => setPreset(n), energy: (e) => { player.energy = e; },
  forks: () => track.forks.map((f) => ({ branch: f.branch.name, mainForkS: f.mainForkS, mainDecideS: f.mainDecideS, branchDecideS: f.branchDecideS, branchMergeS: f.branchMergeS, mainMergeS: f.mainMergeS })),
  rival: (i) => racers[i], player: () => player, track: () => track, results: showResults, cam: (m) => { S.cam.mode = m; },
  info: () => ({ scene: post.sceneInfo, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs?.length, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
};
window.__ew = () => ({ audio, THREE, camera, scene, renderer, track, terrain, env, props, post, S, racers, player, world, G, SKY });
function countLights() { let n = 0; scene.traverse((o) => { if (o.isLight) n++; }); return n; }

requestAnimationFrame(frame);
boot().catch((e) => { console.error(e); const el = document.getElementById('err'); el.style.display = 'block'; el.textContent += 'boot: ' + (e.stack || e) + '\n'; });
