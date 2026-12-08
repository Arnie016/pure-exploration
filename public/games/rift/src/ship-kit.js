// SHIP KIT — fitted parts made visible. Every craft supplies one anchor schema (model space, nose toward −z);
// each slot/tier builds a small group of meshes on those anchors. Vane kits parent under the steering pivots so
// they move with the stick; thruster kits push the exhaust cones back. Same builders feed the hangar thumbnails.
import * as THREE from '../vendor/three.module.js';
import { std } from './materials.js';

// Kestrel (GLB + procedural) — matches assets/models/kestrel anchors and buildShipModel()
export const KESTREL_ANCHORS = {
  nacelles: [[-2.35, 0.05], [2.35, 0.05]], nacR: 0.72, inletZ: -2.6, nozzleZ: 3.95, nacTop: 0.78,
  cells: [0, 0.92, 0.55], cellN: 8, cellDz: 0.34, flankX: 1.42, deckY: 0.72, keelY: -0.62, noseZ: -5.15, tailZ: 3.9,
};

const MAT = new Map();
export function kitMaterials(livery) {
  const key = livery.name + livery.stripe + livery.glow.join();
  if (MAT.has(key)) return MAT.get(key);
  const glow = new THREE.Color(...livery.glow);
  const m = {
    dark: std({ color: 0x24262b, roughness: 0.42, metalness: 0.85, envMapIntensity: 1.5 }, {}),
    bare: std({ color: 0x938a7e, roughness: 0.38, metalness: 0.95, envMapIntensity: 1.6 }, {}),
    paint: std({ color: new THREE.Color(livery.stripe), roughness: 0.5, metalness: 0.35, envMapIntensity: 1.3 }, {}),
    carbon: std({ color: 0x15171b, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.8 }, {}),
    glow: new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(2.6) }),
    crystal: std({ color: 0x86dcf0, emissive: new THREE.Color(0.25, 0.85, 1.0), emissiveIntensity: 1.4, roughness: 0.08, metalness: 0.1 }, {}),
    heat: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.38, 0.12) }),
  };
  MAT.set(key, m); return m;
}

const Z = (g) => g.rotateX(Math.PI / 2);   // cylinders/cones/tori along +z
function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  if (!mat.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; }
  parent.add(o); return o;
}

// ---- builders: (group, anchors, mats) → adds meshes. Tier 0 = stock (nothing added).
const BUILD = {
  thrusters: {
    1(g, A, M) {   // Ember long-burn: nozzle extension sleeves with heat bands
      for (const [x, y] of A.nacelles) {
        add(g, Z(new THREE.CylinderGeometry(0.5, 0.42, 0.95, 20, 1, true)), M.bare, x, y, A.nozzleZ + 0.45);
        for (const dz of [0.2, 0.55]) add(g, Z(new THREE.TorusGeometry(0.5, 0.03, 6, 22)), M.heat, x, y, A.nozzleZ + dz);
        for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(g, new THREE.BoxGeometry(0.05, 0.22, 0.7), M.dark, x + Math.cos(a) * 0.55, y + Math.sin(a) * 0.55, A.nozzleZ + 0.35, 0, 0, a + Math.PI / 2); }
      }
      g.userData.exhaustDz = 0.9;
    },
    2(g, A, M) {   // Hangar 9 twin-spool: booster spool on each nacelle crown + flared bells
      for (const [x, y] of A.nacelles) {
        add(g, Z(new THREE.CylinderGeometry(0.62, 0.46, 0.7, 22, 1, true)), M.bare, x, y, A.nozzleZ + 0.32);
        add(g, Z(new THREE.TorusGeometry(0.6, 0.035, 6, 22)), M.heat, x, y, A.nozzleZ + 0.66);
        const top = y + A.nacTop + 0.12;
        add(g, Z(new THREE.CylinderGeometry(0.2, 0.24, 2.6, 14)), M.paint, x, top, A.nozzleZ - 1.2);
        add(g, Z(new THREE.ConeGeometry(0.2, 0.5, 14)), M.dark, x, top, A.nozzleZ - 2.75, Math.PI, 0, 0);
        add(g, new THREE.CircleGeometry(0.17, 14), M.glow, x, top, A.nozzleZ + 0.11);
        add(g, new THREE.BoxGeometry(0.08, 0.16, 1.6), M.dark, x, top - 0.16, A.nozzleZ - 1.2);
      }
      g.userData.exhaustDz = 0.6;
    },
  },
  intake: {
    1(g, A, M) {   // fluted ram scoop: flared cowl + radial flutes
      for (const [x, y] of A.nacelles) {
        add(g, Z(new THREE.CylinderGeometry(0.66, 0.84, 0.55, 24, 1, true)), M.bare, x, y, A.inletZ - 0.15);
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; add(g, new THREE.BoxGeometry(0.05, 0.2, 0.5), M.dark, x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8, A.inletZ - 0.15, 0, 0, a + Math.PI / 2); }
      }
    },
    2(g, A, M) {   // lumen-filter: glowing filter disc, deep cowl, fuselage cheek scoops
      for (const [x, y] of A.nacelles) {
        add(g, Z(new THREE.CylinderGeometry(0.7, 0.92, 0.8, 26, 1, true)), M.paint, x, y, A.inletZ - 0.25);
        add(g, Z(new THREE.TorusGeometry(0.88, 0.06, 6, 26)), M.dark, x, y, A.inletZ - 0.62);
        const disc = add(g, new THREE.CircleGeometry(0.62, 24), M.crystal, x, y, A.inletZ - 0.05); disc.rotation.y = Math.PI;
        for (let k = -2; k <= 2; k++) add(g, new THREE.BoxGeometry(0.035, 1.1, 0.05), M.dark, x + k * 0.22, y, A.inletZ - 0.1);
      }
      for (const sd of [-1, 1]) add(g, new THREE.BoxGeometry(0.34, 0.26, 1.3), M.dark, sd * (A.flankX - 0.05), 0.1, A.inletZ + 0.2, 0, sd * 0.12, 0);
    },
  },
  vanes: {
    1(g, A, M, fins) {   // split-flap: trailing flap + tip plate on each vane (rides the steering pivot)
      for (const f of fins) {
        const k = new THREE.Group(); k.name = 'kit_vane'; f.add(k); g.userData.parented.push(k);
        add(k, new THREE.BoxGeometry(0.07, 0.95, 0.42), M.paint, 0, 0.42, 1.05, -0.45, 0, 0);
        add(k, new THREE.BoxGeometry(0.22, 0.05, 0.75), M.dark, 0, 0.95, 0.55, -0.45, 0, 0);
      }
    },
    2(g, A, M, fins) {   // drift-cut blades: taller swept blades replace the stock vanes
      for (const f of fins) {
        f.traverse((c) => { if (c.isMesh && !c.userData.kit) { c.userData.stockVis ??= c.visible; c.visible = false; g.userData.hidden.push(c); } });
        const k = new THREE.Group(); k.name = 'kit_vane'; f.add(k); g.userData.parented.push(k);
        const blade = new THREE.BoxGeometry(0.08, 1.6, 1.25, 1, 2, 1), p = blade.attributes.position;
        for (let i = 0; i < p.count; i++) { const yy = p.getY(i); p.setZ(i, p.getZ(i) * (1 - (yy + 0.8) * 0.28) + (yy + 0.8) * 0.55); }
        blade.computeVertexNormals();
        add(k, blade, M.paint, 0, 0.72, 0.4, -0.25, 0, 0);
        add(k, new THREE.BoxGeometry(0.1, 0.06, 0.5), M.heat, 0, 1.5, 0.95, -0.25, 0, 0);
      }
    },
  },
  cells: {
    1(g, A, M) {   // crystal-lined: shard rails either side of the cell row
      const [cx, cy, cz] = A.cells, L = A.cellN * A.cellDz;
      for (const sd of [-1, 1]) {
        add(g, new THREE.BoxGeometry(0.06, 0.08, L + 0.3), M.dark, cx + sd * 0.2, cy, cz + L / 2 - 0.15);
        for (let k = 0; k < A.cellN; k++) add(g, new THREE.OctahedronGeometry(0.075), M.crystal, cx + sd * 0.2, cy + 0.08, cz + k * A.cellDz, 0, k * 0.7, 0);
      }
    },
    2(g, A, M) {   // bloom stack: raised second bank + conduits to both nacelles
      const [cx, cy, cz] = A.cells, L = A.cellN * A.cellDz;
      add(g, new THREE.BoxGeometry(0.52, 0.1, L + 0.2), M.dark, cx, cy + 0.12, cz + L / 2 - 0.15);
      for (let k = 0; k < A.cellN; k++) add(g, new THREE.BoxGeometry(0.34, 0.07, 0.24), M.crystal, cx, cy + 0.2, cz + k * A.cellDz);
      for (const [x, y] of A.nacelles) {
        const sd = Math.sign(x), path = new THREE.CatmullRomCurve3([new THREE.Vector3(cx + sd * 0.3, cy, cz + 0.6), new THREE.Vector3(x * 0.5, cy + 0.15, cz + 0.9), new THREE.Vector3(x - sd * 0.45, y + A.nacTop - 0.05, cz + 1.2)]);
        add(g, new THREE.TubeGeometry(path, 16, 0.06, 6), M.glow);
      }
    },
  },
  plating: {
    1(g, A, M) {   // ribbed carbon skin: rib plates down the flanks and on the nacelle crowns
      for (const sd of [-1, 1]) for (let k = 0; k < 6; k++) add(g, new THREE.BoxGeometry(0.06, 0.34, 0.42), M.carbon, sd * (A.flankX + 0.03), 0.18, -1.6 + k * 0.62, 0, 0, sd * -0.12);
      for (const [x, y] of A.nacelles) for (let k = 0; k < 4; k++) add(g, new THREE.BoxGeometry(0.62, 0.05, 0.3), M.carbon, x, y + A.nacTop - 0.02, -1.2 + k * 0.55);
    },
    2(g, A, M) {   // ballast keel: keel blade + armoured nacelle cheeks
      add(g, new THREE.BoxGeometry(0.16, 0.42, 5.2), M.dark, 0, A.keelY - 0.05, -0.3);
      add(g, new THREE.BoxGeometry(0.5, 0.12, 1.2), M.paint, 0, A.keelY - 0.25, 1.4);
      for (const [x, y] of A.nacelles) { const sd = Math.sign(x);
        add(g, new THREE.BoxGeometry(0.12, 0.62, 2.8), M.paint, x + sd * 0.74, y, -0.1, 0, 0, sd * 0.12);
        for (const z of [-1.2, 0, 1.2]) add(g, new THREE.BoxGeometry(0.06, 0.08, 0.5), M.bare, x + sd * 0.82, y + 0.2, z); }
    },
  },
};

export function buildKitGroup(slot, tier, anchors, livery, fins = []) {
  const g = new THREE.Group(); g.name = `kit_${slot}`; g.userData = { parented: [], hidden: [], exhaustDz: 0, slot, tier };
  const b = BUILD[slot]?.[tier]; if (b) b(g, anchors, kitMaterials(livery), fins);
  g.traverse((o) => { o.userData.kit = true; });
  return g;
}

// Fit the whole kit onto a model (hangar or race craft). equip: { slot: partId }; tierOf(partId) → 0..2.
export function fitKit(model, equip, tierOf, livery, anchors = model.anchorsKit || KESTREL_ANCHORS) {
  clearKit(model);
  model.kit = {};
  for (const [slot, id] of Object.entries(equip)) {
    const g = buildKitGroup(slot, tierOf(id), anchors, livery, model.fins || []);
    model.group.add(g); model.kit[slot] = g;
  }
  const dz = model.kit.thrusters?.userData.exhaustDz || 0;
  for (const ex of model.exhaust || []) { ex.userData.z0 ??= ex.position.z; ex.position.z = ex.userData.z0 + dz; }
  return model.kit;
}
export function clearKit(model) {
  for (const g of Object.values(model.kit || {})) {
    for (const k of g.userData.parented) k.parent?.remove(k);
    for (const c of g.userData.hidden) c.visible = c.userData.stockVis ?? true;
    model.group.remove(g);
  }
  model.kit = {};
}
// world-space centre of a slot on a model (hangar camera / robots aim here)
export function slotPoint(slot, anchors = KESTREL_ANCHORS) {
  const A = anchors, [nx, ny] = A.nacelles[A.nacelles.length - 1];
  return {
    thrusters: [nx, ny + 0.2, A.nozzleZ + 0.4], intake: [nx, ny, A.inletZ - 0.2], vanes: [0.8, 1.0, 2.5],
    cells: [A.cells[0], A.cells[1], A.cells[2] + A.cellN * A.cellDz / 2], plating: [A.flankX + 0.2, 0.2, 0],
  }[slot];
}
