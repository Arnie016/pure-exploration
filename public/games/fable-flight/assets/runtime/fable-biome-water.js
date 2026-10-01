(function attachFableBiomeWater(global) {
  "use strict";

  const VERSION = "1.2.0";
  const SCHEMA_VERSION = "fable-biome-water-v1";
  const DEFAULT_BIOME_ID = "academy-basin";
  const BIOME_PROFILES = Object.freeze({
    "academy-basin": Object.freeze({ label: "ACADEMY BASIN", water_character: "sheltered basin", shore_character: "managed grass edge", lake_day: Object.freeze([0.34, 0.58, 0.71]), coast_day: Object.freeze([0.29, 0.55, 0.64]), night_tint: Object.freeze([0.05, 0.12, 0.18]), storm_tint: Object.freeze([0.095, 0.21, 0.255]), lake_motion: 1, coast_motion: 1, shimmer: 1, foam: 1 }),
    "windward-coast": Object.freeze({ label: "WINDWARD COAST", water_character: "wind-driven coastal water", shore_character: "rock and surf edge", lake_day: Object.freeze([0.25, 0.54, 0.65]), coast_day: Object.freeze([0.16, 0.48, 0.59]), night_tint: Object.freeze([0.035, 0.105, 0.15]), storm_tint: Object.freeze([0.07, 0.19, 0.24]), lake_motion: 0.92, coast_motion: 1.18, shimmer: 1.08, foam: 1.25 }),
    "alpine-melt": Object.freeze({ label: "ALPINE MELTWATER", water_character: "cold glacial meltwater", shore_character: "rocky snowline edge", lake_day: Object.freeze([0.24, 0.52, 0.64]), coast_day: Object.freeze([0.2, 0.43, 0.54]), night_tint: Object.freeze([0.045, 0.11, 0.16]), storm_tint: Object.freeze([0.085, 0.19, 0.24]), lake_motion: 0.78, coast_motion: 0.86, shimmer: 1.18, foam: 0.7 }),
    "storm-shelf": Object.freeze({ label: "STORM SHELF", water_character: "exposed rain shelf", shore_character: "dark surge edge", lake_day: Object.freeze([0.18, 0.38, 0.48]), coast_day: Object.freeze([0.12, 0.32, 0.41]), night_tint: Object.freeze([0.025, 0.075, 0.11]), storm_tint: Object.freeze([0.055, 0.145, 0.19]), lake_motion: 1.18, coast_motion: 1.34, shimmer: 0.65, foam: 1.36 }),
    "desert-mirage": Object.freeze({ label: "DESERT MIRAGE", water_character: "sun-warmed desert water", shore_character: "mineral and sand edge", lake_day: Object.freeze([0.35, 0.57, 0.5]), coast_day: Object.freeze([0.31, 0.47, 0.37]), night_tint: Object.freeze([0.08, 0.105, 0.09]), storm_tint: Object.freeze([0.12, 0.19, 0.16]), lake_motion: 0.65, coast_motion: 0.72, shimmer: 1.28, foam: 0.38 }),
    "valley-river": Object.freeze({ label: "VALLEY RIVER", water_character: "slow valley runoff", shore_character: "reed and field edge", lake_day: Object.freeze([0.28, 0.54, 0.56]), coast_day: Object.freeze([0.23, 0.45, 0.45]), night_tint: Object.freeze([0.045, 0.11, 0.12]), storm_tint: Object.freeze([0.08, 0.18, 0.19]), lake_motion: 0.74, coast_motion: 0.78, shimmer: 0.94, foam: 0.58 }),
    "silver-basin": Object.freeze({ label: "SILVER BASIN", water_character: "clear survey lake", shore_character: "pine and reed edge", lake_day: Object.freeze([0.31, 0.61, 0.73]), coast_day: Object.freeze([0.25, 0.5, 0.61]), night_tint: Object.freeze([0.045, 0.13, 0.2]), storm_tint: Object.freeze([0.075, 0.2, 0.28]), lake_motion: 0.82, coast_motion: 0.88, shimmer: 1.22, foam: 0.62 }),
    "harbour-lowlands": Object.freeze({ label: "HARBOUR LOWLANDS", water_character: "working harbour water", shore_character: "timber and stone edge", lake_day: Object.freeze([0.24, 0.48, 0.56]), coast_day: Object.freeze([0.18, 0.42, 0.5]), night_tint: Object.freeze([0.035, 0.1, 0.14]), storm_tint: Object.freeze([0.07, 0.16, 0.21]), lake_motion: 0.88, coast_motion: 1.04, shimmer: 0.82, foam: 0.9 }),
    "upland-tarn": Object.freeze({ label: "UPLAND TARN", water_character: "highland tarn", shore_character: "pasture and stone edge", lake_day: Object.freeze([0.22, 0.47, 0.59]), coast_day: Object.freeze([0.18, 0.39, 0.49]), night_tint: Object.freeze([0.035, 0.095, 0.15]), storm_tint: Object.freeze([0.07, 0.16, 0.22]), lake_motion: 0.7, coast_motion: 0.76, shimmer: 1.08, foam: 0.5 }),
    "ember-oasis": Object.freeze({ label: "EMBER OASIS", water_character: "mineral oasis water", shore_character: "sun-baked stone edge", lake_day: Object.freeze([0.36, 0.48, 0.32]), coast_day: Object.freeze([0.29, 0.39, 0.25]), night_tint: Object.freeze([0.075, 0.085, 0.055]), storm_tint: Object.freeze([0.125, 0.15, 0.1]), lake_motion: 0.62, coast_motion: 0.68, shimmer: 1.12, foam: 0.32 })
  });

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, Number(value) || 0));
  }

  function mixColor(from, to, amount) {
    const t = clamp(amount, 0, 1);
    return Object.freeze(from.map((value, index) => +(value + (to[index] - value) * t).toFixed(3)));
  }

  function waterTint(daylight, storm, day, night, stormTint) {
    const timeTint = mixColor(night, day, daylight);
    return storm ? mixColor(timeTint, stormTint, 0.72) : timeTint;
  }

  function normalizeBiomeId(value) {
    const candidate = String(value || "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(BIOME_PROFILES, candidate) ? candidate : DEFAULT_BIOME_ID;
  }

  function normalizeSurfaceContext(value, coastActive, lakeActive) {
    const candidate = String(value || "").trim().toLowerCase();
    if (["coast", "lake", "inland"].includes(candidate)) return candidate;
    return coastActive ? "coast" : lakeActive ? "lake" : "inland";
  }

  function resolve({ time = 0, wind_mps = 0, daylight = 1, storm = false, coast_active = false, lake_active = false, biome_id = DEFAULT_BIOME_ID, surface_context = "" } = {}) {
    const wind = clamp(wind_mps, 0, 28);
    const daylightValue = clamp(daylight, 0, 1);
    const stormValue = storm === true ? 1 : 0;
    const coastActive = coast_active === true;
    const lakeActive = lake_active === true;
    const biomeId = normalizeBiomeId(biome_id);
    const profile = BIOME_PROFILES[biomeId];
    const surfaceContext = normalizeSurfaceContext(surface_context, coastActive, lakeActive);
    const palette = stormValue ? "storm" : daylightValue < 0.22 ? "night" : daylightValue < 0.56 ? "twilight" : "day";
    const lakeTint = waterTint(daylightValue, stormValue === 1, profile.lake_day, profile.night_tint, profile.storm_tint);
    const coastTint = waterTint(daylightValue, stormValue === 1, profile.coast_day, profile.night_tint, profile.storm_tint);
    const lakeWave = (0.07 + wind * 0.011 + stormValue * 0.075) * profile.lake_motion;
    const coastWave = (0.11 + wind * 0.015 + stormValue * 0.09) * profile.coast_motion;
    const shimmer = (0.012 + wind * 0.0012 + (1 - daylightValue) * 0.011 + stormValue * 0.008) * profile.shimmer;
    return Object.freeze({
      schema_version: SCHEMA_VERSION,
      version: VERSION,
      time_s: +Math.max(0, Number(time) || 0).toFixed(3),
      wind_mps: +wind.toFixed(2),
      daylight: +daylightValue.toFixed(3),
      storm: stormValue === 1,
      coast_active: coastActive,
      lake_active: lakeActive,
      biome_id: biomeId,
      biome_label: profile.label,
      water_character: profile.water_character,
      shore_character: profile.shore_character,
      surface_context: surfaceContext,
      palette,
      lake_tint_rgb: lakeTint,
      coast_tint_rgb: coastTint,
      lake_wave_amplitude: +lakeWave.toFixed(3),
      coast_wave_amplitude: +coastWave.toFixed(3),
      shimmer_strength: +shimmer.toFixed(3),
      foam_opacity: +(coastActive ? (0.17 + Math.min(0.11, wind * 0.004) + Math.sin((Number(time) || 0) * 1.4) * 0.025) * profile.foam : 0).toFixed(3),
      terrain_collision_authority: "terrainH",
      collision_source: "none",
      flight_physics_unchanged: true,
      route_geometry_unchanged: true,
      aircraft_state_unchanged: true,
      visual_only: true,
      read_only: true
    });
  }

  function bindSurface(material, kind) {
    if (!material) return null;
    const state = { kind, material, shader: null, compiled: false, tintApplied: false };
    const previousCompile = material.onBeforeCompile;
    const previousCacheKey = material.customProgramCacheKey;
    material.onBeforeCompile = shader => {
      if (typeof previousCompile === "function") previousCompile(shader);
      const hasVertexAnchors = shader.vertexShader.includes("#include <common>") && shader.vertexShader.includes("#include <begin_vertex>");
      if (!hasVertexAnchors) return;
      shader.uniforms.fableWaterTime = { value: 0 };
      shader.uniforms.fableWaterWaveStrength = { value: 0 };
      shader.uniforms.fableWaterShimmer = { value: 0 };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float fableWaterTime;\nuniform float fableWaterWaveStrength;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fableWaterWave = sin(transformed.x * 0.035 + transformed.y * 0.019 + fableWaterTime * 0.85) + 0.5 * sin(transformed.x * 0.081 - transformed.y * 0.057 - fableWaterTime * 1.35);\ntransformed.z += fableWaterWave * fableWaterWaveStrength;");
      if (shader.fragmentShader.includes("#include <common>") && shader.fragmentShader.includes("#include <dithering_fragment>")) {
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform float fableWaterTime;\nuniform float fableWaterShimmer;")
          .replace("#include <dithering_fragment>", "float fableWaterShine = 0.5 + 0.5 * sin((gl_FragCoord.x + gl_FragCoord.y) * 0.035 + fableWaterTime * 0.8);\ngl_FragColor.rgb += vec3(0.11, 0.20, 0.24) * fableWaterShimmer * fableWaterShine;\n#include <dithering_fragment>");
      }
      state.shader = shader;
      state.compiled = true;
    };
    material.customProgramCacheKey = () => {
      const prior = typeof previousCacheKey === "function" ? previousCacheKey.call(material) : "";
      return String(prior || "") + "|" + SCHEMA_VERSION + ":" + kind;
    };
    material.userData = { ...material.userData, fableBiomeWater: { kind, renderOnly: true, collisionSource: "none", terrainAuthority: "terrainH" } };
    material.needsUpdate = true;
    return state;
  }

  function applyTint(bound, tint) {
    const color = bound?.material?.color;
    if (!color || typeof color.setRGB !== "function" || !Array.isArray(tint)) return false;
    color.setRGB(tint[0], tint[1], tint[2]);
    bound.tintApplied = true;
    return true;
  }

  function build({ lake, coast, foam } = {}) {
    const surface = {
      lake: bindSurface(lake?.material, "lake"),
      coast: bindSurface(coast?.material, "coast"),
      foam: foam || null,
      available: !!lake?.material || !!coast?.material,
      diagnostics: resolve()
    };
    surface.diagnostics = diagnostics(surface, surface.diagnostics);
    return surface;
  }

  function update(surface, input = {}) {
    const state = resolve(input);
    const applyUniforms = (bound, amplitude) => {
      if (!bound?.shader?.uniforms) return;
      bound.shader.uniforms.fableWaterTime.value = state.time_s;
      bound.shader.uniforms.fableWaterWaveStrength.value = amplitude;
      bound.shader.uniforms.fableWaterShimmer.value = state.shimmer_strength;
    };
    applyUniforms(surface?.lake, state.lake_wave_amplitude);
    applyUniforms(surface?.coast, state.coast_wave_amplitude);
    applyTint(surface?.lake, state.lake_tint_rgb);
    applyTint(surface?.coast, state.coast_tint_rgb);
    if (surface?.foam?.material) surface.foam.material.opacity = state.foam_opacity;
    if (surface) surface.diagnostics = diagnostics(surface, state);
    return surface?.diagnostics || diagnostics(null, state);
  }

  function diagnostics(surface, state = resolve()) {
    const lakeBound = !!surface?.lake?.material;
    const coastBound = !!surface?.coast?.material;
    return Object.freeze({
      ...state,
      available: !!surface?.available,
      lake_material_bound: lakeBound,
      coast_material_bound: coastBound,
      lake_shader_compiled: surface?.lake?.compiled === true,
      coast_shader_compiled: surface?.coast?.compiled === true,
      lake_tint_applied: surface?.lake?.tintApplied === true,
      coast_tint_applied: surface?.coast?.tintApplied === true,
      shader_bound_surface_count: (lakeBound ? 1 : 0) + (coastBound ? 1 : 0),
      added_draw_calls: 0,
      terrain_collision_authority: "terrainH",
      collision_source: "none",
      flight_physics_unchanged: true,
      route_geometry_unchanged: true,
      aircraft_state_unchanged: true,
      visual_only: true,
      read_only: true
    });
  }

  global.FableBiomeWater = Object.freeze({ VERSION, SCHEMA_VERSION, DEFAULT_BIOME_ID, BIOME_PROFILES, normalizeBiomeId, resolve, build, update, diagnostics });
})(window);
