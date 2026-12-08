// Additive set dressing for the original Veyra circuit. No collision or race-rule changes.
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import * as THREE from '../vendor/three.module.js';
import { newFrame } from './track.js';
import { std } from './materials.js';

export function buildLivingWorld(scene, track, terrain, quality) {
  const root = new THREE.Group(); root.name = 'Veyra survey fleet'; scene.add(root);
  const body = std({ color: 0x59666c, metalness: 0.7, roughness: 0.58 });
  const trim = std({ color: 0xba8650, metalness: 0.65, roughness: 0.4 });
  const dark = std({ color: 0x17252c, metalness: 0.5, roughness: 0.65 });
  const beacon = new THREE.MeshBasicMaterial({ color: 0x96dcd0 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ring = new THREE.TorusGeometry(1.15, 0.14, 5, 18).rotateX(Math.PI / 2);
  const lens = new THREE.SphereGeometry(0.32, 8, 5);
  const add = (parent, geo, mat, x, y, z, sx = 1, sy = sx, sz = sx) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
  };
  const flyers = [], relays = [], frame = newFrame();
  const count = quality === 'low' ? 2 : quality === 'high' ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const craft = new THREE.Group(); root.add(craft);
    add(craft, box, body, 0, 0, 0, 2.2, 0.85, 4.2);
    add(craft, box, trim, 0, 0.48, 0.25, 0.55, 0.16, 3.5);
    add(craft, box, dark, 0, 0.05, -2.1, 1.6, 0.5, 0.3);
    add(craft, lens, beacon, 0, -0.4, -1.6);
    const rotors = [];
    for (const side of [-1, 1]) {
      add(craft, box, body, side * 1.8, 0, 0, 1.8, 0.25, 0.5);
      add(craft, ring, trim, side * 2.7, 0, 0);
      const rotor = new THREE.Group(); rotor.position.x = side * 2.7; craft.add(rotor);
      add(rotor, box, dark, 0, 0, 0, 2, 0.08, 0.17);
      add(rotor, box, dark, 0, 0, 0, 0.17, 0.08, 2); rotors.push(rotor);
    }
    // Survey loops are above the start straight and the lake, clear of race sightlines.
    const path = i % 2 ? track.lake : track.main;
    path.frame(i % 2 ? path.length * (0.25 + i * 0.06) : 100 + i * 115, frame);
    const center = frame.p.clone().addScaledVector(frame.r, frame.hw + 12);
    center.y = Math.max(frame.p.y + 34, terrain.heightAt(center.x, center.z) + 24);
    flyers.push({ craft, rotors, center, phase: i * 2.17, radius: 16 + i * 3 });
  }
  // A working relay station on the lake bank: gimbal, receiver and rotating antenna.
  const dish = new THREE.SphereGeometry(3.5, 14, 8, 0, Math.PI * 2, 0, 0.65);
  dish.rotateX(Math.PI / 2);
  for (let i = 0; i < (quality === 'low' ? 1 : 3); i++) {
    track.lake.frame(track.lake.length * (0.3 + i * 0.2), frame);
    const station = new THREE.Group();
    station.position.copy(frame.p).addScaledVector(frame.r, frame.hw + 30);
    station.position.y = Math.max(0, terrain.heightAt(station.position.x, station.position.z));
    root.add(station);
    add(station, box, body, 0, 1, 0, 5, 2, 5);
    add(station, box, dark, 0, 6, 0, 0.8, 9, 0.8);
    const head = new THREE.Group(); head.position.y = 11; station.add(head);
    add(head, dish, trim, 0, 0, 0);
    add(head, box, body, 0, 0, -3.4, 0.2, 0.2, 4);
    add(head, lens, beacon, 0, 0, -5.4);
    relays.push(head);
  }
  let marshal=null, marshalMixer=null;
  new GLTFLoader().load('./assets/characters/bob.glb', gltf => {
    marshal=gltf.scene;const bounds=new THREE.Box3().setFromObject(marshal),size=bounds.getSize(new THREE.Vector3());
    marshal.scale.setScalar(3.2/Math.max(.1,size.y));
    const base=new THREE.Group();track.main.frame(track.startS+30,frame);base.position.copy(frame.p).addScaledVector(frame.r,frame.hw-8);const fitted=new THREE.Box3().setFromObject(marshal);marshal.position.y=-fitted.min.y;root.add(base);base.add(marshal);
    marshalMixer=new THREE.AnimationMixer(marshal);const clip=gltf.animations.find(a=>/wave/i.test(a.name))||gltf.animations.find(a=>/idle/i.test(a.name));if(clip)marshalMixer.clipAction(clip).play();
    root.userData.marshal={loaded:true,clips:gltf.animations.length};
  },undefined,()=>{root.userData.marshal={loaded:false};});
  let elapsed = 0;
  return {
    root, flyers, relays,
    update(dt, motion = true) {
      // Own clock: pause and reduced-motion settings actually stop ambient machinery.
      if (motion) { elapsed += dt; marshalMixer?.update(Math.min(.05,dt)); }
      for (const f of flyers) {
        const a = elapsed * 0.12 + f.phase;
        f.craft.position.set(f.center.x + Math.cos(a) * f.radius,
          f.center.y + Math.sin(a * 2) * 1.8, f.center.z + Math.sin(a) * f.radius);
        f.craft.rotation.set(0, -a, 0.06 * Math.sin(a));
        for (const r of f.rotors) r.rotation.y = elapsed * 14;
      }
      relays.forEach((r, i) => { r.rotation.y = Math.sin(elapsed * 0.14 + i) * 0.8; r.rotation.x = -0.4 + Math.sin(elapsed * 0.08 + i) * 0.12; });
    },
  };
}
