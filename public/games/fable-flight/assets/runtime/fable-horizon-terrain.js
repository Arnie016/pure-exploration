(function attachFableHorizonTerrain(global) {
  "use strict";

  const VERSION = "1.0.0";
  const INNER_RADIUS = 3400;
  const OUTER_RADIUS = 7900;
  const PEAKS = Object.freeze([
    Object.freeze({ id:"northwest-shoulder", x:-2850, z:-5050, height:980, axisX:1120, axisZ:720, yaw:-0.34 }),
    Object.freeze({ id:"north-pass", x:-920, z:-6020, height:790, axisX:940, axisZ:620, yaw:0.18 }),
    Object.freeze({ id:"north-crown", x:1580, z:-5720, height:1240, axisX:1180, axisZ:760, yaw:-0.12 }),
    Object.freeze({ id:"northeast-ridge", x:3550, z:-4720, height:920, axisX:1200, axisZ:690, yaw:0.38 }),
    Object.freeze({ id:"east-rampart", x:5550, z:-2050, height:720, axisX:1080, axisZ:700, yaw:0.86 }),
    Object.freeze({ id:"east-saddle", x:5900, z:1450, height:780, axisX:1260, axisZ:720, yaw:1.14 }),
    Object.freeze({ id:"southeast-table", x:3900, z:5050, height:690, axisX:1180, axisZ:760, yaw:0.52 }),
    Object.freeze({ id:"south-range", x:650, z:6030, height:860, axisX:1420, axisZ:720, yaw:-0.08 }),
    Object.freeze({ id:"west-guard", x:-5520, z:-2280, height:740, axisX:1080, axisZ:670, yaw:-0.92 })
  ]);

  function smoothUnit(value) {
    const v = Math.max(0, Math.min(1, value));
    return v * v * (3 - 2 * v);
  }

  function rangeMask(x, z) {
    const radius = Math.hypot(x, z);
    return smoothUnit((radius - INNER_RADIUS) / 920) * (1 - smoothUnit((radius - 7440) / 460));
  }

  function massifOwnership(x, z) {
    return smoothUnit((-x - 980) / 760) * smoothUnit((z - 300) / 820);
  }

  function visualOwnedByMassif(x, z) {
    return x >= -5500 && x <= -1100 && z >= 450 && z <= 4250;
  }

  function ridgedNoise(x, z, noise) {
    let sum = 0, weight = 0, frequency = 1 / 720, amplitude = 1;
    for (let octave = 0; octave < 3; octave++) {
      const sample = noise(x * frequency + 31.7, z * frequency - 14.2);
      const ridge = 1 - Math.abs(sample * 2 - 1);
      sum += ridge * ridge * amplitude;
      weight += amplitude;
      frequency *= 2.08;
      amplitude *= 0.5;
    }
    return sum / weight;
  }

  function peakSample(x, z, peak) {
    const dx = x - peak.x, dz = z - peak.z, c = Math.cos(peak.yaw), s = Math.sin(peak.yaw);
    const along = dx * c + dz * s, across = -dx * s + dz * c;
    return peak.height * Math.exp(-(along * along / (2 * peak.axisX * peak.axisX) + across * across / (2 * peak.axisZ * peak.axisZ)));
  }

  function heightDelta(x, z, noise) {
    const mask = rangeMask(x, z) * (1 - massifOwnership(x, z));
    if (mask <= 0.0001 || typeof noise !== "function") return 0;
    let primary = 0, secondary = 0;
    for (const peak of PEAKS) {
      const sample = peakSample(x, z, peak);
      if (sample > primary) { secondary = primary; primary = sample; }
      else if (sample > secondary) secondary = sample;
    }
    if (primary < 0.25) return 0;
    const ridge = ridgedNoise(x, z, noise);
    const northBand = smoothUnit((-z - 3400) / 760) * (1 - smoothUnit((-z - 7000) / 620));
    const departureValley = Math.exp(-(x * x) / (2 * 640 * 640)) * northBand;
    const shaped = (primary + secondary * 0.34) * (0.76 + ridge * 0.38) * (1 - departureValley * 0.42);
    return Math.max(0, shaped * mask);
  }

  function build({ THREE, scene, heightAt, noise, segments = 256, rings = 32 } = {}) {
    if (!THREE || !scene || typeof heightAt !== "function" || typeof noise !== "function") throw new Error("FableHorizonTerrain requires THREE, a scene, heightAt, and noise.");
    const angularCount = segments + 1, radialCount = rings + 1;
    const positions = [], indices = [], colors = [], cells = [];
    for (let ring = 0; ring < radialCount; ring++) {
      const radialT = ring / rings, radius = INNER_RADIUS + (OUTER_RADIUS - INNER_RADIUS) * radialT;
      const lift = 0.08 + smoothUnit(radialT / 0.1) * 0.24;
      for (let segment = 0; segment < angularCount; segment++) {
        const angle = segment / segments * Math.PI * 2, x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
        positions.push(x, heightAt(x, z) + lift, z);
      }
    }
    let excludedCells = 0;
    for (let ring = 0; ring < rings; ring++) {
      const radius = INNER_RADIUS + (OUTER_RADIUS - INNER_RADIUS) * ((ring + 0.5) / rings);
      for (let segment = 0; segment < segments; segment++) {
        const angle = (segment + 0.5) / segments * Math.PI * 2, cx = Math.cos(angle) * radius, cz = Math.sin(angle) * radius;
        if (visualOwnedByMassif(cx, cz)) { excludedCells++; continue; }
        const a = ring * angularCount + segment, b = a + 1, c = (ring + 1) * angularCount + segment, d = c + 1;
        indices.push(a, c, b, b, c, d);
        cells.push([cx, cz]);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const position = geometry.attributes.position, normal = geometry.attributes.normal;
    const lowland = new THREE.Color(0x456f3e), forest = new THREE.Color(0x284b35), rock = new THREE.Color(0x657170), snow = new THREE.Color(0xdfe8e8);
    let maxHeight = 0;
    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index), y = position.getY(index), z = position.getZ(index), slope = 1 - Math.max(0, normal.getY(index));
      if (!visualOwnedByMassif(x, z)) maxHeight = Math.max(maxHeight, y);
      const forestMix = smoothUnit((y - 150) / 330), rockMix = smoothUnit((y - 500) / 480 + slope * 1.22);
      const dither = (Math.sin(x * 0.071 + z * 0.039) * 0.5 + Math.sin(x * 0.017 - z * 0.063) * 0.5) * 95;
      const snowMix = smoothUnit((y - (930 + dither)) / 190) * smoothUnit((0.88 - slope) / 0.48);
      const color = lowland.clone().lerp(forest, forestMix).lerp(rock, rockMix).lerp(snow, snowMix);
      color.offsetHSL(0, 0, Math.sin(x * 0.013 + z * 0.021) * 0.018);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "Fable_Horizon_Range";
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.userData = { renderOnly:true, collisionSource:"terrainH", schemaVersion:"fable-horizon-terrain-v1" };
    scene.add(mesh);

    const peakProbes = PEAKS.map(peak => Object.freeze({ id:peak.id, x:peak.x, z:peak.z, delta_m:+heightDelta(peak.x, peak.z, noise).toFixed(1), terrain_m:+heightAt(peak.x, peak.z).toFixed(1) }));
    return {
      schemaVersion:"fable-horizon-terrain-v1",
      version:VERSION,
      mesh,
      geometry,
      material,
      segments,
      rings,
      innerRadius:INNER_RADIUS,
      outerRadius:OUTER_RADIUS,
      excludedCells,
      maxHeight,
      peakProbes,
      profileId:"circuit",
      tint:new THREE.Color()
    };
  }

  function applyProfile(volume, { id = "circuit", mountainTint = 0x687681, daylight = 1, twilight = 0 } = {}) {
    if (!volume?.mesh) return null;
    volume.profileId = id;
    const blend = id === "storm" ? 0.55 : id === "desert" ? 0.48 : id === "alpine" ? 0.24 : 0.34;
    volume.tint.setHex(0xffffff).lerp(new volume.tint.constructor(mountainTint), blend);
    volume.tint.lerp(new volume.tint.constructor(0x263142), (1 - Math.max(0, Math.min(1, Number(daylight) || 0))) * 0.54);
    volume.tint.lerp(new volume.tint.constructor(0xf0a56f), Math.max(0, Math.min(1, Number(twilight) || 0)) * 0.22);
    volume.material.color.copy(volume.tint);
    return diagnostics(volume);
  }

  function diagnostics(volume) {
    if (!volume?.mesh) return Object.freeze({ schema_version:"fable-horizon-terrain-v1", available:false, collision_source:"terrainH" });
    return Object.freeze({
      schema_version:volume.schemaVersion,
      version:volume.version,
      available:true,
      render_only:volume.mesh.userData.renderOnly === true,
      collision_source:volume.mesh.userData.collisionSource,
      draw_calls:volume.mesh.visible ? 1 : 0,
      profile_id:volume.profileId,
      peak_count:PEAKS.length,
      vertex_count:volume.geometry.attributes.position.count,
      triangle_count:volume.geometry.index.count / 3,
      inner_radius_m:volume.innerRadius,
      outer_radius_m:volume.outerRadius,
      max_mesh_height_m:+volume.maxHeight.toFixed(1),
      excluded_massif_cells:volume.excludedCells,
      peak_probes:volume.peakProbes
    });
  }

  global.FableHorizonTerrain = Object.freeze({ VERSION, INNER_RADIUS, OUTER_RADIUS, PEAKS, heightDelta, build, applyProfile, diagnostics });
})(window);
