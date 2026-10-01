(function attachFableAtlasWeatherVolume(global) {
  "use strict";

  const VERSION = "1.0.0";
  const SCHEMA_VERSION = "fable-atlas-weather-volume-v1";
  const MAX_CELLS = 16;

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, Number(value) || 0));
  }

  function weatherColor(cell) {
    if (cell.state === "warning") return 0xff8178;
    if (cell.state === "caution") return 0xffd36f;
    if (cell.kind === "SNOW") return 0xaeeaf2;
    if (cell.kind === "WIND") return 0x6adbd0;
    return 0x78dca0;
  }

  function positionFor(cell) {
    const point = Array.isArray(cell?.world_position) ? cell.world_position : [];
    const x = Number(point[0]), z = Number(point[1]);
    return Number.isFinite(x) && Number.isFinite(z) ? Object.freeze([x, z]) : Object.freeze([]);
  }

  function resolve({ cells = [], layer = "terrain", map_open = false, focused_id = "", zoom = 2, route_framed = false } = {}) {
    const focusId = String(focused_id || "");
    const safeZoom = Math.max(1, Number(zoom) || 1);
    const calmOverview = !!map_open && String(layer || "") === "weather" && !route_framed && safeZoom < 1.35;
    const visuals = (Array.isArray(cells) ? cells : []).map(cell => {
      const position = positionFor(cell);
      if (!cell?.available || position.length !== 2) return null;
      const severity = clamp(cell.severity, 0.08, 1);
      const focused = String(cell.id || "") === focusId;
      const state = cell.state === "warning" ? "warning" : cell.state === "caution" ? "caution" : "normal";
      const radius = Math.round(340 + severity * 760 + (focused ? 90 : 0));
      const height = Math.round(110 + severity * 310 + (focused ? 45 : 0));
      const opacity = +(state === "warning" ? 0.22 : state === "caution" ? 0.18 : 0.12 + severity * 0.045).toFixed(3);
      const ringOpacity = +(focused ? 0.92 : state === "warning" ? 0.74 : state === "caution" ? 0.66 : 0.48).toFixed(3);
      return Object.freeze({
        id: String(cell.id || ""),
        location_id: String(cell.location_id || cell.id || ""),
        location_name: String(cell.location_name || ""),
        kind: String(cell.kind || "VMC"),
        state,
        severity: +severity.toFixed(3),
        focused,
        visible: !calmOverview || focused,
        world_position: position,
        radius_m: radius,
        height_m: height,
        color: weatherColor(cell),
        opacity,
        ring_opacity: ringOpacity,
        primary_action: String(cell.primary_action || "NORMAL MARGINS"),
        visual_only: true,
        read_only: true
      });
    }).filter(Boolean);
    const visible = !!map_open && String(layer || "") === "weather" && visuals.length > 0;
    return Object.freeze({
      schema_version: SCHEMA_VERSION,
      version: VERSION,
      available: visuals.length > 0,
      visible,
      reason: !visuals.length ? "no-weather-cells" : !map_open ? "map-closed" : String(layer || "") !== "weather" ? "layer-chart" : calmOverview ? "calm-overview" : "visible",
      cell_count: visuals.length,
      warning_cell_count: visuals.filter(cell => cell.state === "warning").length,
      caution_cell_count: visuals.filter(cell => cell.state === "caution").length,
      focused_id: focusId,
      zoom: +safeZoom.toFixed(2),
      route_framed: !!route_framed,
      calm_overview: calmOverview,
      cells: Object.freeze(visuals),
      terrain_collision_authority: "terrainH",
      collision_source: "none",
      flight_physics_unchanged: true,
      route_geometry_unchanged: true,
      selection_unchanged: true,
      visual_only: true,
      read_only: true
    });
  }

  function makeSlot(THREE) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 0.76, 1, 48, 1, true),
      new THREE.MeshBasicMaterial({ transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false, depthTest:true })
    );
    const capGeometry = new THREE.CircleGeometry(1, 48);
    capGeometry.rotateX(-Math.PI * 0.5);
    const cap = new THREE.Mesh(capGeometry, new THREE.MeshBasicMaterial({ transparent:true, opacity:0, depthWrite:false, depthTest:true }));
    cap.position.y = 0.5;
    const ringGeometry = new THREE.RingGeometry(0.88, 0.91, 48);
    ringGeometry.rotateX(-Math.PI * 0.5);
    const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false, depthTest:true }));
    ring.position.y = 0.52;
    body.renderOrder = 3;
    cap.renderOrder = 4;
    ring.renderOrder = 5;
    group.visible = false;
    group.add(body, cap, ring);
    return { group, body, cap, ring, id:"" };
  }

  function build({ THREE, scene } = {}) {
    if (!THREE || !scene) throw new Error("FableAtlasWeatherVolume requires THREE and a scene.");
    const group = new THREE.Group();
    group.name = "Fable_Atlas_Weather_Volumes";
    group.renderOrder = 3;
    group.userData = Object.freeze({ schemaVersion:SCHEMA_VERSION, renderOnly:true, collisionSource:"none", terrainAuthority:"terrainH" });
    const slots = Array.from({ length:MAX_CELLS }, () => makeSlot(THREE));
    slots.forEach(slot => group.add(slot.group));
    scene.add(group);
    return { THREE, group, slots, diagnostics:resolve(), available:true };
  }

  function update(volume, { cells = [], heightAt, layer = "terrain", mapOpen = false, focusedId = "", time = 0, zoom = 2, routeFramed = false } = {}) {
    if (!volume?.group || typeof heightAt !== "function") return resolve({ cells:[], layer, map_open:mapOpen, focused_id:focusedId, zoom, route_framed:routeFramed });
    const state = resolve({ cells, layer, map_open:mapOpen, focused_id:focusedId, zoom, route_framed:routeFramed });
    volume.group.visible = state.visible;
    volume.slots.forEach((slot, index) => {
      const cell = state.cells[index];
      if (!cell || !state.visible || !cell.visible) { slot.group.visible = false; return; }
      const [x, z] = cell.world_position;
      const ground = Number(heightAt(x, z)) || 0;
      const phase = (index + 1) * 0.71 + Number(time || 0) * 0.08;
      slot.id = cell.id;
      slot.group.visible = true;
      slot.group.position.set(x, ground + cell.height_m * 0.5 + 20, z);
      slot.group.scale.set(cell.radius_m, cell.height_m, cell.radius_m);
      slot.group.rotation.y = phase * 0.13;
      slot.body.material.color.setHex(cell.color);
      slot.cap.material.color.setHex(cell.color);
      slot.ring.material.color.setHex(cell.color);
      slot.body.material.opacity = cell.opacity * 0.58;
      slot.cap.material.opacity = cell.opacity;
      slot.ring.material.opacity = cell.ring_opacity;
      slot.group.userData = Object.freeze({ id:cell.id, state:cell.state, renderOnly:true, collisionSource:"none", flightPhysicsUnchanged:true });
    });
    volume.diagnostics = diagnostics(volume, state);
    return volume.diagnostics;
  }

  function diagnostics(volume, state = resolve()) {
    const rendered = state.visible ? state.cells.filter(cell => cell.visible).length : 0;
    return Object.freeze({
      ...state,
      available: !!volume?.available && state.available,
      visible: !!volume?.group?.visible && state.visible,
      rendered_cell_count: rendered,
      draw_calls: rendered ? rendered * 3 : 0,
      collision_source: "none",
      terrain_collision_authority: "terrainH",
      flight_physics_unchanged: true,
      visual_only: true,
      read_only: true
    });
  }

  global.FableAtlasWeatherVolume = Object.freeze({ VERSION, SCHEMA_VERSION, MAX_CELLS, resolve, build, update, diagnostics });
})(window);
