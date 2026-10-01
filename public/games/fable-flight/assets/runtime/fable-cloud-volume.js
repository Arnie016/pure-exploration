(function attachFableCloudVolume(global) {
  "use strict";

  const VERSION = "1.0.0";
  const DEFAULT_CLUSTERS = Object.freeze([
    Object.freeze({ x: -820, y: 520, z: -1650, scale: 0.92, phase: 0.3, drift: 0.82 }),
    Object.freeze({ x: 1060, y: 660, z: -2450, scale: 1.15, phase: 1.4, drift: 0.64 }),
    Object.freeze({ x: -2300, y: 760, z: -3500, scale: 1.3, phase: 2.25, drift: 0.5 }),
    Object.freeze({ x: 2550, y: 540, z: -1200, scale: 0.98, phase: 3.1, drift: 0.74 }),
    Object.freeze({ x: 2900, y: 820, z: 1500, scale: 1.2, phase: 4.15, drift: 0.46 }),
    Object.freeze({ x: -900, y: 620, z: 1550, scale: 1.05, phase: 5.2, drift: 0.58 })
  ]);
  const PUFF_PATTERN = Object.freeze([
    Object.freeze({ x: 0, y: 0, z: 0, sx: 190, sy: 78, sz: 125, shade: 1 }),
    Object.freeze({ x: -158, y: -8, z: 20, sx: 150, sy: 62, sz: 110, shade: 0.94 }),
    Object.freeze({ x: 168, y: -12, z: -15, sx: 160, sy: 66, sz: 100, shade: 0.91 }),
    Object.freeze({ x: -22, y: 67, z: 10, sx: 140, sy: 80, sz: 105, shade: 1.04 }),
    Object.freeze({ x: 62, y: 16, z: 86, sx: 150, sy: 65, sz: 130, shade: 0.88 }),
    Object.freeze({ x: -72, y: 1, z: -88, sx: 135, sy: 56, sz: 100, shade: 0.97 }),
    Object.freeze({ x: 84, y: 61, z: -30, sx: 120, sy: 70, sz: 90, shade: 1.06 })
  ]);

  function activeClusterCount(profileId, total) {
    const requested = profileId === "desert" ? 1 : profileId === "frontier" ? 4 : profileId === "circuit" ? 5 : total;
    return Math.max(1, Math.min(total, requested));
  }

  function deformCloudGeometry(geometry) {
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index), y = position.getY(index), z = position.getZ(index);
      const variation = 1 + Math.sin(x * 7.1 + y * 11.3 + z * 5.7) * 0.045 + Math.sin(x * 17.2 - z * 13.4) * 0.025;
      position.setXYZ(index, x * variation, y * variation, z * variation);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }

  function build({ THREE, scene, clusters = DEFAULT_CLUSTERS } = {}) {
    if (!THREE || !scene) throw new Error("FableCloudVolume requires THREE and a scene.");
    const authoredClusters = clusters.map(cluster => ({ ...cluster }));
    const geometry = deformCloudGeometry(new THREE.SphereGeometry(1, 18, 12));
    const material = new THREE.MeshStandardMaterial({
      color: 0xf4f7f4,
      emissive: 0x343a40,
      emissiveIntensity: 0.32,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      fog: true
    });
    const puffCount = authoredClusters.length * PUFF_PATTERN.length;
    const mesh = new THREE.InstancedMesh(geometry, material, puffCount);
    const matrix = new THREE.Matrix4(), color = new THREE.Color();
    const puffs = [];

    authoredClusters.forEach((cluster, clusterIndex) => {
      PUFF_PATTERN.forEach((puff, puffIndex) => {
        const index = clusterIndex * PUFF_PATTERN.length + puffIndex;
        const scale = cluster.scale || 1;
        matrix.makeScale(puff.sx * scale, puff.sy * scale, puff.sz * scale);
        matrix.setPosition(cluster.x + puff.x * scale, cluster.y + puff.y * scale, cluster.z + puff.z * scale);
        mesh.setMatrixAt(index, matrix);
        color.setRGB(puff.shade, puff.shade, puff.shade * 1.015);
        mesh.setColorAt(index, color);
        puffs.push({ index, clusterIndex, puffIndex, ...puff });
      });
    });

    mesh.name = "FableCloudVolume";
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.userData = { renderOnly: true, collision: false, schemaVersion: "fable-cloud-volume-v1" };
    scene.add(mesh);

    return {
      schemaVersion: "fable-cloud-volume-v1",
      version: VERSION,
      mesh,
      material,
      geometry,
      clusters: authoredClusters,
      puffs,
      patternCount: PUFF_PATTERN.length,
      activeClusters: authoredClusters.length,
      visiblePuffs: puffCount,
      excludedClusters: 0,
      profileId: "circuit",
      cloudCover: 1,
      daylight: 1,
      twilight: 0,
      matrix: new THREE.Matrix4(),
      position: new THREE.Vector3(),
      scale: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      dayColor: new THREE.Color(0xf4f7f4),
      nightColor: new THREE.Color(0x667184),
      stormColor: new THREE.Color(0x76818d),
      sunsetColor: new THREE.Color(0xffc59e)
    };
  }

  function applyProfile(volume, { id = "circuit", cloudCover = 1, daylight = 1, twilight = 0, night = false } = {}) {
    if (!volume?.mesh) return null;
    volume.profileId = id;
    volume.cloudCover = Number.isFinite(Number(cloudCover)) ? Number(cloudCover) : 1;
    volume.daylight = Math.max(0, Math.min(1, Number(daylight) || 0));
    volume.twilight = Math.max(0, Math.min(1, Number(twilight) || 0));
    volume.activeClusters = activeClusterCount(id, volume.clusters.length);
    volume.mesh.count = volume.activeClusters * volume.patternCount;
    volume.mesh.visible = volume.mesh.count > 0;

    const color = volume.dayColor.clone();
    if (id === "storm") color.copy(volume.stormColor);
    if (id === "alpine") color.setHex(0xe1e9e9);
    if (id === "desert") color.setHex(0xeadcc5);
    color.lerp(volume.nightColor, 1 - volume.daylight);
    color.lerp(volume.sunsetColor, volume.twilight * 0.34);
    volume.material.color.copy(color);
    volume.material.emissive.copy(color).multiplyScalar(0.17 + volume.daylight * 0.07);
    volume.material.emissiveIntensity = id === "storm" ? 0.2 : 0.32;
    const baseOpacity = id === "storm" ? 0.92 : id === "desert" ? 0.66 : 0.82 + Math.min(0.06, Math.max(0, volume.cloudCover - 0.8) * 0.12);
    volume.material.opacity = baseOpacity * (night ? 0.72 : 1);
    return diagnostics(volume);
  }

  function update(volume, time, { windMps = 0, isExcluded = null } = {}) {
    if (!volume?.mesh || !volume.mesh.visible) return null;
    const t = Number(time) || 0, wind = Math.max(0, Number(windMps) || 0);
    let visiblePuffs = 0, excludedClusters = 0;
    for (let clusterIndex = 0; clusterIndex < volume.activeClusters; clusterIndex++) {
      const cluster = volume.clusters[clusterIndex];
      const driftX = Math.sin(t * 0.0085 * cluster.drift + cluster.phase) * (150 + wind * 7);
      const driftZ = Math.cos(t * 0.0065 * cluster.drift + cluster.phase) * (82 + wind * 3.5);
      const centerX = cluster.x + driftX, centerZ = cluster.z + driftZ;
      const excluded = typeof isExcluded === "function" && isExcluded(centerX, centerZ);
      if (excluded) excludedClusters++;
      for (let puffIndex = 0; puffIndex < volume.patternCount; puffIndex++) {
        const puff = PUFF_PATTERN[puffIndex], index = clusterIndex * volume.patternCount + puffIndex;
        const breathe = excluded ? 0.001 : 1 + Math.sin(t * 0.017 + cluster.phase + puffIndex * 0.73) * 0.018;
        const clusterScale = (cluster.scale || 1) * breathe;
        volume.position.set(centerX + puff.x * clusterScale, cluster.y + puff.y * clusterScale + Math.sin(t * 0.011 + cluster.phase) * 8, centerZ + puff.z * clusterScale);
        volume.scale.set(puff.sx * clusterScale, puff.sy * clusterScale, puff.sz * clusterScale);
        volume.matrix.compose(volume.position, volume.quaternion, volume.scale);
        volume.mesh.setMatrixAt(index, volume.matrix);
        if (!excluded) visiblePuffs++;
      }
    }
    volume.visiblePuffs = visiblePuffs;
    volume.excludedClusters = excludedClusters;
    volume.mesh.instanceMatrix.needsUpdate = true;
    return diagnostics(volume);
  }

  function diagnostics(volume) {
    if (!volume?.mesh) return Object.freeze({
      schema_version: "fable-cloud-volume-v1", available: false, render_only: true, collision: false
    });
    return Object.freeze({
      schema_version: volume.schemaVersion,
      version: volume.version,
      available: true,
      render_only: volume.mesh.userData.renderOnly === true,
      collision: volume.mesh.userData.collision === true,
      primitive: "instanced-deformed-spheres",
      draw_calls: volume.mesh.visible ? 1 : 0,
      cluster_count: volume.clusters.length,
      active_clusters: volume.activeClusters,
      puffs_per_cluster: volume.patternCount,
      allocated_puffs: volume.puffs.length,
      visible_puffs: volume.visiblePuffs,
      excluded_clusters: volume.excludedClusters,
      profile_id: volume.profileId,
      cloud_cover: volume.cloudCover,
      opacity: +volume.material.opacity.toFixed(3),
      triangles: volume.geometry.index ? volume.geometry.index.count / 3 * volume.mesh.count : volume.geometry.attributes.position.count / 3 * volume.mesh.count
    });
  }

  global.FableCloudVolume = Object.freeze({ VERSION, DEFAULT_CLUSTERS, PUFF_PATTERN, build, applyProfile, update, diagnostics });
})(window);
