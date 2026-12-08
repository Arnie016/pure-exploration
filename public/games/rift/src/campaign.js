// Campaign rules are separate from racing physics.
export const MISSIONS = {
  rescue: { title: 'HELP THE LAKE CREW', route: 'lake', objective: 'Take the lake branch once, then finish in the top two.', brief: 'A repair crew is stranded at the lake relay. Carry their distress signal through the water route. The freight evidence will have to wait.', success: 'Your relay pass brought the crew home. They will keep the final broadcast alive.', failure: 'The crew is still waiting at the lake relay. Take the lake branch on the next attempt.' },
  evidence: { title: 'RECOVER THE MANIFEST', route: 'cave', objective: 'Take the crystal cave branch once, then finish in the top two.', brief: 'A courier hid the freight manifest inside the cave relay. Fly through the cave to retrieve it. Another team will have to reach the lake crew.', success: 'The manifest is intact. The settlements can identify every stolen shipment.', failure: 'The cave relay still holds the manifest. Take the crystal cave branch on the next attempt.' }
};
export const missionFor = choice => MISSIONS[choice] || MISSIONS.rescue;
export function recordCheckpoint(cfg, route, state) {
  if (cfg.mode !== 'story' || cfg.chapter !== 1 || state.objective || route !== missionFor(cfg.choice).route) return false;
  state.objective = true; return true;
}
export const storySucceeded = (cfg, position, need, state) => position <= need && (cfg.chapter !== 1 || state.objective === true);
export const SCENES = [
  {title:'THE LAST OPEN CHANNEL', file:'arrival.mp4', caption:'The race was supposed to save Hangar 9. Then the sky went dark.'},
  {title:'THE BLOCKADE', file:'blockade.mp4', caption:'The carriers arrived without a declaration. By morning, Vossk would own the sky. Tonight, the circuit was still open.'},
  {title:'WATER RUNS AGAIN', file:'restoration.mp4', caption:'The broadcasts reached the settlements. Freight crews grounded the carriers. At Hangar 9, the first repair was a water pump.'}
];
export function playScene(index, done, motion = true, options = {}) {
  const scene = SCENES[index], previous = document.activeElement;
  const overlay = document.createElement('dialog'); overlay.className = 'campaign-film';
  const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'none';
  const copy = document.createElement('div'); copy.className = 'film-copy';
  const eyebrow = document.createElement('p'); eyebrow.textContent = 'RIFT / THE VEYRA RUN';
  const title = document.createElement('h2'); title.textContent = options.title || scene.title;
  const caption = document.createElement('p'); caption.textContent = options.caption || scene.caption;
  const status = document.createElement('p'); status.className = 'film-status'; status.textContent = motion ? 'Loading scene…' : 'Motion is off. Read the scene or choose Play.';
  const controls = document.createElement('div'); controls.className = 'film-controls';
  const play = document.createElement('button'); play.textContent = 'Play scene';
  const skip = document.createElement('button'); skip.textContent = options.label || (index === 0 ? 'To the flight briefing ↗' : 'Return to story ↗');
  let closed = false;
  const finish = () => { if (closed) return; closed = true; video.pause(); video.removeAttribute('src'); video.load(); overlay.close(); overlay.remove(); previous?.focus?.(); done(); };
  const start = () => { video.src = './cinematics/' + scene.file; video.play().then(() => { status.textContent = 'ESC to skip'; }).catch(() => { status.textContent = 'Video unavailable. The story is ready below.'; }); };
  if (index === 0 && !options.caption) video.ontimeupdate = () => {
    caption.textContent = video.currentTime < 4 ? 'Veyra IV. A living moon. A home worth keeping.' : video.currentTime < 8 ? 'The first carrier arrived without a warning.' : video.currentTime < 16 ? 'Then the settlement channels went dark.' : 'One race feed is still open. Oda needs you on the grid.';
  };
  play.onclick = start; skip.onclick = finish;
  video.onended = () => { status.textContent = 'Transmission complete'; skip.focus(); };
  video.onerror = () => { status.textContent = 'Video unavailable. The story is ready below.'; };
  overlay.addEventListener('cancel', e => { e.preventDefault(); finish(); });
  overlay.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
  controls.append(play, skip); copy.append(eyebrow, title, caption, status, controls); overlay.append(video, copy); document.body.append(overlay); overlay.showModal(); skip.focus();
  if (motion) start();
}
