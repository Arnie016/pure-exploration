(function attachFableAtlasTerrainRoute(global) {
  "use strict";

  const VERSION = "1.0.0";
  const SCHEMA_VERSION = "fable-atlas-terrain-route-v1";
  const DEFAULT_WIDTH_M = 54;
  const DEFAULT_LIFT_M = 4;
  const SAMPLE_SPACING_M = 72;
  const MAX_SAMPLES = 192;
  const TERRAIN_WARNING_M = 120;
  const TERRAIN_CAUTION_M = 180;
  const STRIP_COLUMNS = Object.freeze([-1, -0.24, 0, 0.24, 1]);

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, Number(value) || 0));
  }

  function emptyDiagnostics(reason = "not-built") {
    return Object.freeze({
      schema_version:SCHEMA_VERSION,
      version:VERSION,
      available:false,
      visible:false,
      reason,
      route_ids:Object.freeze([]),
      route_key:"",
      planned_altitude_m:null,
      sample_count:0,
      vertex_count:0,
      triangle_count:0,
      draw_calls:0,
      min_clearance_m:null,
      max_clearance_m:null,
      warning_samples:0,
      caution_samples:0,
      normal_samples:0,
      terrain_amount:0,
      elevation_scale:1,
      width_m:DEFAULT_WIDTH_M,
      lift_m:DEFAULT_LIFT_M,
      height_source:"atlasTerrainBaseHeight",
      clearance_source:"terrainH",
      collision_source:"none",
      visual_only:true,
      route_geometry_unchanged:true,
      flight_physics_unchanged:true,
      selection_unchanged:true,
      read_only:true
    });
  }

  function normalizePoints(points = []) {
    return points
      .map(point => Array.isArray(point) ? [Number(point[0]), Number(point[1])] : [Number(point?.x), Number(point?.z)])
      .filter(point => point.every(Number.isFinite));
  }

  function sampleRoute(points, spacing = SAMPLE_SPACING_M, maximum = MAX_SAMPLES) {
    const safePoints = normalizePoints(points);
    if (safePoints.length < 2) return [];
    const lengths = safePoints.slice(1).map((point, index) => Math.hypot(point[0] - safePoints[index][0], point[1] - safePoints[index][1]));
    const totalLength = lengths.reduce((sum, value) => sum + value, 0);
    const targetCount = Math.min(maximum, Math.max(safePoints.length, Math.ceil(totalLength / Math.max(8, spacing)) + 1));
    const scaledSpacing = totalLength / Math.max(1, targetCount - 1);
    const samples = [];
    safePoints.slice(1).forEach((to, index) => {
      const from = safePoints[index], length = lengths[index], steps = Math.max(1, Math.ceil(length / Math.max(8, scaledSpacing)));
      for (let step = index === 0 ? 0 : 1; step <= steps; step++) {
        const t = step / steps;
        samples.push({ x:from[0] + (to[0] - from[0]) * t, z:from[1] + (to[1] - from[1]) * t });
      }
    });
    if (samples.length <= maximum) return samples;
    return Array.from({ length:maximum }, (_, index) => samples[Math.round(index / (maximum - 1) * (samples.length - 1))]);
  }

  function clearanceState(clearance) {
    if (clearance < TERRAIN_WARNING_M) return "warning";
    if (clearance < TERRAIN_CAUTION_M) return "caution";
    return "normal";
  }

  function stateColor(THREE, state, intensity = 1) {
    const source = state === "warning" ? 0xff746d : state === "caution" ? 0xffd36f : 0x65e8d2;
    const color = new THREE.Color(source);
    return color.multiplyScalar(intensity);
  }

  function routeKey(routeIds, points, plannedAltitudeM) {
    const coordinates = points.map(point => point.map(value => Math.round(value * 10) / 10).join(",")).join(";");
    return routeIds.join(">") + "|" + coordinates + "|" + Math.round(plannedAltitudeM || 0);
  }

  function rebuild(route, {
    routeIds,
    points,
    groundHeightAt,
    terrainHeightAt,
    plannedAltitudeM,
    widthM,
    liftM
  }) {
    const { THREE } = route, samples = sampleRoute(points), positions = [], colors = [], indices = [], clearances = [];
    samples.forEach((sample, sampleIndex) => {
      const previous = samples[Math.max(0, sampleIndex - 1)], next = samples[Math.min(samples.length - 1, sampleIndex + 1)], dx = next.x - previous.x, dz = next.z - previous.z, length = Math.max(0.001, Math.hypot(dx, dz)), normalX = -dz / length, normalZ = dx / length, ground = Number(groundHeightAt(sample.x, sample.z)) || 0, terrain = Number(terrainHeightAt(sample.x, sample.z)) || 0, clearance = plannedAltitudeM - terrain, state = clearanceState(clearance);
      clearances.push(clearance);
      sample.ground = ground;
      sample.terrain = terrain;
      sample.clearance = clearance;
      sample.state = state;
      STRIP_COLUMNS.forEach((column, columnIndex) => {
        positions.push(sample.x + normalX * widthM * 0.5 * column, ground + liftM, sample.z + normalZ * widthM * 0.5 * column);
        const intensity = columnIndex === 2 ? 1.35 : columnIndex === 1 || columnIndex === 3 ? 0.8 : 0.3, color = stateColor(THREE, state, intensity);
        colors.push(color.r, color.g, color.b);
      });
    });
    for (let row = 0; row < samples.length - 1; row++) {
      for (let column = 0; column < STRIP_COLUMNS.length - 1; column++) {
        const a = row * STRIP_COLUMNS.length + column, b = a + 1, c = (row + 1) * STRIP_COLUMNS.length + column, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    route.mesh.geometry.dispose();
    route.mesh.geometry = geometry;
    route.geometry = geometry;
    route.samples = samples;
    route.routeIds = [...routeIds];
    route.routeKey = routeKey(routeIds, points, plannedAltitudeM);
    route.plannedAltitudeM = plannedAltitudeM;
    route.widthM = widthM;
    route.liftM = liftM;
    route.clearances = clearances;
  }

  function build({ THREE, scene } = {}) {
    if (!THREE || !scene) throw new Error("FableAtlasTerrainRoute requires THREE and a scene.");
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([], 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute([], 3));
    const material = new THREE.MeshBasicMaterial({
      vertexColors:true,
      transparent:true,
      opacity:0,
      side:THREE.DoubleSide,
      depthTest:true,
      depthWrite:false,
      polygonOffset:true,
      polygonOffsetFactor:-4,
      polygonOffsetUnits:-4
    });
    material.forceSinglePass = true;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "Fable_Atlas_Terrain_Route";
    mesh.visible = false;
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    mesh.userData = Object.freeze({ schemaVersion:SCHEMA_VERSION, renderOnly:true, collisionSource:"none", routeAuthority:"read-only" });
    scene.add(mesh);
    return { THREE, mesh, geometry, material, samples:[], routeIds:[], routeKey:"", plannedAltitudeM:0, widthM:DEFAULT_WIDTH_M, liftM:DEFAULT_LIFT_M, clearances:[], terrainAmount:0, elevationScale:1, available:false, reason:"not-updated" };
  }

  function update(route, {
    routeIds = [],
    points = [],
    groundHeightAt,
    terrainHeightAt,
    plannedAltitudeM = 0,
    widthM = DEFAULT_WIDTH_M,
    liftM = DEFAULT_LIFT_M,
    terrainAmount = 0,
    elevationScale = 1,
    layer = "terrain",
    mapOpen = true,
    focused = false
  } = {}) {
    if (!route?.mesh || typeof groundHeightAt !== "function" || typeof terrainHeightAt !== "function") return emptyDiagnostics("invalid-input");
    const safeIds = Array.isArray(routeIds) ? routeIds.map(value => String(value || "")).filter(Boolean) : [], safePoints = normalizePoints(points), altitude = Number(plannedAltitudeM) || 0, amount = clamp(terrainAmount, 0, 1), scale = Math.max(0.01, Number(elevationScale) || 1), key = routeKey(safeIds, safePoints, altitude);
    if (safeIds.length >= 2 && safePoints.length >= 2 && key !== route.routeKey) rebuild(route, { routeIds:safeIds, points:safePoints, groundHeightAt, terrainHeightAt, plannedAltitudeM:altitude, widthM:Math.max(12, Number(widthM) || DEFAULT_WIDTH_M), liftM:Math.max(0.5, Number(liftM) || DEFAULT_LIFT_M) });
    route.terrainAmount = amount;
    route.elevationScale = scale;
    route.mesh.scale.y = scale;
    route.material.opacity = amount <= 0 ? 0 : clamp((focused ? 0.56 : 0.42) + amount * 0.38, 0, 0.94);
    const available = safeIds.length >= 2 && safePoints.length >= 2 && route.samples.length >= 2, visible = available && !!mapOpen && layer === "terrain" && amount >= 0.08;
    route.available = available;
    if (!available) route.routeIds = [...safeIds];
    route.mesh.visible = visible;
    route.reason = !available ? "no-route" : !mapOpen ? "map-closed" : layer !== "terrain" ? "layer-chart" : amount < 0.08 ? "chart-depth" : "visible";
    return diagnostics(route);
  }

  function diagnostics(route) {
    if (!route?.mesh) return emptyDiagnostics();
    const clearances = Array.isArray(route.clearances) ? route.clearances : [], states = clearances.map(clearanceState), first = route.samples[0], last = route.samples.at(-1), samples = route.samples;
    return Object.freeze({
      schema_version:SCHEMA_VERSION,
      version:VERSION,
      available:route.available === true,
      visible:!!route.mesh.visible,
      reason:String(route.reason || "unknown"),
      route_ids:Object.freeze([...route.routeIds]),
      route_key:String(route.routeKey || ""),
      planned_altitude_m:Number.isFinite(route.plannedAltitudeM) ? +route.plannedAltitudeM.toFixed(1) : null,
      sample_count:samples.length,
      vertex_count:route.geometry?.attributes.position?.count || 0,
      triangle_count:(route.geometry?.index?.count || 0) / 3,
      draw_calls:route.mesh.visible ? 1 : 0,
      min_clearance_m:clearances.length ? +Math.min(...clearances).toFixed(1) : null,
      max_clearance_m:clearances.length ? +Math.max(...clearances).toFixed(1) : null,
      warning_samples:states.filter(state => state === "warning").length,
      caution_samples:states.filter(state => state === "caution").length,
      normal_samples:states.filter(state => state === "normal").length,
      terrain_amount:+route.terrainAmount.toFixed(3),
      elevation_scale:+route.elevationScale.toFixed(3),
      width_m:+route.widthM.toFixed(1),
      lift_m:+route.liftM.toFixed(1),
      endpoint_world:first && last ? Object.freeze([Object.freeze([+first.x.toFixed(1), +first.z.toFixed(1)]), Object.freeze([+last.x.toFixed(1), +last.z.toFixed(1)])]) : Object.freeze([]),
      endpoint_ground_m:first && last ? Object.freeze([+(first.ground * route.elevationScale).toFixed(2), +(last.ground * route.elevationScale).toFixed(2)]) : Object.freeze([]),
      surface_probe:samples.length ? Object.freeze(samples.filter((sample, index) => index === 0 || index === samples.length - 1 || index === Math.floor(samples.length / 2)).map(sample => Object.freeze({ x:+sample.x.toFixed(1), z:+sample.z.toFixed(1), visual_ground_m:+sample.ground.toFixed(2), rendered_route_m:+((sample.ground + route.liftM) * route.elevationScale).toFixed(2), terrain_m:+sample.terrain.toFixed(1), clearance_m:+sample.clearance.toFixed(1), state:sample.state }))) : Object.freeze([]),
      height_source:"atlasTerrainBaseHeight",
      clearance_source:"terrainH",
      collision_source:"none",
      visual_only:true,
      route_geometry_unchanged:true,
      flight_physics_unchanged:true,
      selection_unchanged:true,
      read_only:true
    });
  }

  global.FableAtlasTerrainRoute = Object.freeze({ VERSION, SCHEMA_VERSION, DEFAULT_WIDTH_M, DEFAULT_LIFT_M, SAMPLE_SPACING_M, MAX_SAMPLES, TERRAIN_WARNING_M, TERRAIN_CAUTION_M, sampleRoute, build, update, diagnostics });
})(window);
