import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

// Original Hangar 9 scenery. Shared primitive meshes keep the workshop inexpensive.
export function buildWorkshop(scene) {
  const root = new THREE.Group(); root.name = 'hangar-9-workshop'; scene.add(root);
  const steel = new THREE.MeshStandardMaterial({ color: 0x44413a, roughness: 0.84, metalness: 0.55 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x715044, roughness: 0.95, metalness: 0.22 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b2223, roughness: 0.94 });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffb775 });
  const cyan = new THREE.MeshBasicMaterial({ color: 0x75b9bb });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const box = (parent, mat, x, y, z, sx, sy, sz) => {
    const mesh = new THREE.Mesh(cube, mat); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh); return mesh;
  };
  // Weathered structural ribs, overhead service rail, tool drawers and power cells.
  for (const x of [-11, 11]) {
    for (const z of [-8, 0, 8]) box(root, rust, x, 3.5, z, 0.28, 9, 0.35);
    box(root, steel, x, 7.9, 0, 0.4, 0.3, 18);
    for (let i = 0; i < 4; i++) {
      box(root, steel, x * 0.84, 0.05 + i * 0.46, 5.8, 2.4, 0.4, 1.3);
      box(root, amber, x * 0.84, 0.1 + i * 0.46, 5.1, 0.7, 0.04, 0.03);
    }
    box(root, amber, x * 0.75, 6.8, 3, 0.06, 0.06, 8);
  }
  for (const z of [-8, 8]) box(root, steel, 0, 7.9, z, 22, 0.3, 0.4);
  for (let i = 0; i < 5; i++) {
    box(root, rubber, -8 + i * 0.7, -0.45, 9, 0.55, 1.0, 0.8);
    box(root, cyan, -8 + i * 0.7, 0.07, 9, 0.32, 0.04, 0.5);
  }
  // Service-bay markings and parked equipment frame the working area.
  for (const side of [-1,1]) {
    for (let i=0;i<12;i++) { const mark=box(root,amber,side*7.2,-0.91,-6+i*1.1,0.65,0.015,0.18); mark.rotation.y=side*0.5; }
    box(root,rubber,side*9,-0.4,-4,1.8,0.85,1.2);
    box(root,steel,side*9,0.12,-4,2.0,0.12,1.4);
    for(let i=0;i<4;i++)box(root,rust,side*9-0.6+i*0.4,0.3,-4,0.16,0.28,0.6);
  }
  const hoist=new THREE.Group();root.add(hoist);box(hoist,steel,0,6.9,1,1.3,0.7,1);box(hoist,amber,0,6.8,0.48,0.6,0.08,0.03);
  const cable=box(hoist,rubber,0,5.7,1,0.04,1.7,0.04);const hook=box(hoist,steel,0,4.8,1,0.4,0.15,0.4);let cableL=1.7;
  const bots = [-1, 1].map(side => {
    const body = new THREE.Group(); body.position.set(side * 5.7, -0.75, 1.9); root.add(body);
    box(body, rubber, 0, 0.16, 0, 1.1, 0.32, 1.3);
    box(body, steel, 0, 0.8, 0, 0.8, 1.0, 0.75);
    box(body, rust, 0, 1.55, 0, 0.78, 0.4, 0.68);
    box(body, cyan, 0, 1.58, -0.35, 0.46, 0.1, 0.025);
    const arm = new THREE.Group(); arm.position.set(-side * 0.35, 1.22, 0); body.add(arm);
    box(arm, steel, -side * 0.55, 0, 0, 1.1, 0.16, 0.18);
    box(arm, rust, -side * 1.02, -0.24, 0, 0.2, 0.6, 0.22);
    const tip = box(arm, amber, -side * 1.02, -0.58, 0, 0.12, 0.12, 0.12);
    const wheels=[];
    for(const x of [-0.56,0.56])for(const z of [-0.43,0.43]){
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(0.23,0.23,0.15,12),rubber);wheel.rotation.z=Math.PI/2;wheel.position.set(x,0.12,z);body.add(wheel);wheels.push(wheel);
    }
    const aerial=box(body,steel,0.2,2,0,0.035,0.5,0.035);box(body,amber,0.2,2.26,0,0.08,0.08,0.08);
    return { body, arm, tip, side, wheels };
  });
  // welding sparks + one flickering light shared by the bots
  const SPK = 90, spPos = new Float32Array(SPK * 3), spVel = new Float32Array(SPK * 3), spLife = new Float32Array(SPK);
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: new THREE.Color(1.8, 0.95, 0.4), size: 0.07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; root.add(sparks);
  const weld = new THREE.PointLight(0xffb070, 0, 6, 2); root.add(weld);
  let spNext = 0;
  const emit = (p, n) => { for (let k = 0; k < n; k++) { const i = spNext = (spNext + 1) % SPK; spPos.set([p.x, p.y, p.z], i * 3); spVel.set([(Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3], i * 3); spLife[i] = 0.35 + Math.random() * 0.35; } };
  const _t = new THREE.Vector3(), _w = new THREE.Vector3();
  for (const b of bots) { b.home = b.body.position.clone(); b.pos = b.body.position.clone(); }
  let mixer = null, lastTime = null, bob = null;
  new GLTFLoader().load('./assets/characters/bob.glb', gltf => {
    const actor = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(actor), size = bounds.getSize(new THREE.Vector3());
    const scale = 2.2 / Math.max(size.y, 0.01); actor.scale.setScalar(scale);
    const normalized = new THREE.Box3().setFromObject(actor), center = normalized.getCenter(new THREE.Vector3());
    actor.position.set(4.2-center.x, -0.9-normalized.min.y, -5.5-center.z); actor.rotation.y = 0.5;
    actor.name = 'Bob by ManNeko'; root.add(actor);
    actor.traverse(obj => { if (obj.isMesh) { obj.castShadow = true; obj.frustumCulled = false; } });
    mixer = new THREE.AnimationMixer(actor);
    const clip = (n) => gltf.animations.find(c => c.name.endsWith('|' + n));
    const acts = Object.fromEntries(['idle', 'walk_push', 'attack', 'walk'].map(n => [n, clip(n) && mixer.clipAction(clip(n))]));
    acts.idle?.play();
    bob = { actor, acts, cur: 'idle', home: actor.position.clone(), homeYaw: 0.5, pos: actor.position.clone() };
    root.userData.bob = { loaded:true, clips:gltf.animations.length };
  }, undefined, () => { root.userData.bob = { loaded:false }; });
  const bobPlay = (name) => { if (!bob || bob.cur === name || !bob.acts[name]) return; const a = bob.acts[name], prev = bob.acts[bob.cur]; a.reset().play(); if (prev) prev.crossFadeTo(a, 0.25, false); bob.cur = name; };
  // move a ground position toward a target at speed; returns true on arrival
  const dampA = (a, b, k, dt) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * (1 - Math.exp(-k * dt)); };
  const drive = (pos, tgt, sp, dt) => { _w.copy(tgt).sub(pos); _w.y = 0; const d = _w.length(); if (d < 0.05) return true; pos.addScaledVector(_w, Math.min(1, sp * dt / d)); return d < 0.25; };
  return {
    // job: model-space point of the part being fitted (ship sits at the origin), or null
    update(time, service, motion, job) {
      const dt = lastTime === null ? 0 : Math.min(0.05, Math.max(0, time-lastTime)); lastTime = time;
      if (mixer && motion) mixer.update(dt);
      const jp = job && motion ? _t.set(job[0], job[1], job[2]) : null, js = jp ? (Math.sign(jp.x) || 1) : 1;
      hoist.position.x = motion ? (jp ? THREE.MathUtils.damp(hoist.position.x, jp.x, 3, dt) : Math.sin(time*0.16)*2) : 0;
      hoist.position.z = jp ? THREE.MathUtils.damp(hoist.position.z, jp.z - 1, 3, dt) : THREE.MathUtils.damp(hoist.position.z, 0, 2, dt);
      cableL = THREE.MathUtils.damp(cableL, jp ? Math.min(5.3, Math.max(1.7, 6.5 - (jp.y + 1.1))) : 1.7, 2.5, dt); cable.scale.y = cableL; cable.position.y = 6.55 - cableL / 2; hook.position.y = 6.5 - cableL;
      let welding = false;
      for (const b of bots) {
        // both bots come to the part's side of the hull: one ahead of it, one behind, clear of the nacelles (|x| ≥ 3.9)
        const tgt = jp ? _w.set(js * Math.max(3.9, Math.abs(jp.x) + 1.55), -0.75, jp.z + (b.side > 0 ? -1.1 : 1.1)) : b.home;
        const goal = tgt.clone(), arrived = motion ? drive(b.pos, goal, 2.6, dt) : true;
        b.body.position.copy(motion ? b.pos : b.home);
        const moving = motion && !arrived;
        for (const wheel of b.wheels) wheel.rotation.x += moving ? dt * 9 : 0;
        // face the work (or home direction) and reach the arm toward it
        const work = jp && arrived, dx = (work ? jp.x : goal.x) - b.pos.x, dz = (work ? jp.z : goal.z) - b.pos.z;
        // travelling: visor (−z) leads; working: turn so the arm (local ∓x) reaches toward the part
        const yaw = !motion || (!jp && arrived) ? 0 : work ? (b.side > 0 ? Math.atan2(dz, -dx) : Math.atan2(-dz, dx)) : Math.atan2(dx, dz) + Math.PI;
        b.body.rotation.y = dampA(b.body.rotation.y, yaw, 6, dt);
        b.arm.rotation.z = THREE.MathUtils.damp(b.arm.rotation.z, b.side * (work ? 0.55 + Math.sin(time * 9 + b.side) * 0.12 : service > 0 && motion ? 0.15 + Math.sin(time * 7) * 0.2 : -0.15), 8, dt);
        b.tip.visible = work || service > 0;
        if (work) { welding = true; b.tip.getWorldPosition(_w); root.worldToLocal(_w); if (Math.random() < dt * 40) emit(_w, 3); weld.position.copy(_w); }
      }
      weld.intensity = welding ? 2 + Math.random() * 6 : 0;
      // sparks
      for (let i = 0; i < SPK; i++) { if (spLife[i] <= 0) { spPos[i * 3 + 1] = -99; continue; } spLife[i] -= dt; spVel[i * 3 + 1] -= 9 * dt; for (let c = 0; c < 3; c++) spPos[i * 3 + c] += spVel[i * 3 + c] * dt; }
      spGeo.attributes.position.needsUpdate = true;
      // Bob carries the part over, hammers it home, then walks back
      if (bob && motion) {
        const tgt = jp ? new THREE.Vector3(js * Math.max(5.4, Math.abs(jp.x) + 3), bob.home.y, Math.min(5, Math.max(-6.4, jp.z - 2.4))) : bob.home;
        // route around the nose when crossing sides
        const cross = Math.sign(tgt.x) !== Math.sign(bob.pos.x) && bob.pos.z > -6.6;
        const way = cross ? new THREE.Vector3(bob.pos.x, bob.home.y, -7.2) : tgt;
        const there = drive(bob.pos, way, 1.7, dt) && !cross;
        bob.actor.position.copy(bob.pos);
        const fx = (there && jp ? jp.x : way.x) - bob.pos.x, fz = (there && jp ? jp.z : way.z) - bob.pos.z;
        const yaw = Math.hypot(fx, fz) > 0.05 ? Math.atan2(fx, fz) : (jp ? bob.actor.rotation.y : bob.homeYaw);
        bob.actor.rotation.y = dampA(bob.actor.rotation.y, yaw, 6, dt);
        bobPlay(!there ? (jp ? 'walk_push' : 'walk') : jp ? 'attack' : 'idle');
      }
    },
  };
}
