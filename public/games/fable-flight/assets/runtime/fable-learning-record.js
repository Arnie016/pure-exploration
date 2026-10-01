(function attachFableLearningRecord(global) {
  "use strict";

  const VERSION = "1.0.0";
  const SCHEMA_VERSION = "fable-learning-record-v1";
  const MODES = Object.freeze(["local", "session", "minimal"]);
  const MODE_META = Object.freeze({
    local: Object.freeze({
      label: "LOCAL RECORD",
      short_label: "LOCAL",
      detail: "Saves flight events and Aviator text on this device."
    }),
    session: Object.freeze({
      label: "SESSION ONLY",
      short_label: "SESSION",
      detail: "Keeps this lesson in memory only. Existing local records stay untouched."
    }),
    minimal: Object.freeze({
      label: "METRICS ONLY",
      short_label: "NO TEXT",
      detail: "Keeps live flight metrics only; Aviator text is not logged. Existing local records stay untouched."
    })
  });

  function normalizeMode(value) {
    const mode = String(value || "").toLowerCase();
    return MODES.includes(mode) ? mode : "local";
  }

  function resolve(input = {}) {
    const source = typeof input === "string" ? { mode: input } : input || {};
    const mode = normalizeMode(source.mode);
    const meta = MODE_META[mode];
    const persistenceEnabled = mode === "local";
    const transcriptRecordingEnabled = mode !== "minimal";
    return Object.freeze({
      schema_version: SCHEMA_VERSION,
      version: VERSION,
      mode,
      label: meta.label,
      short_label: meta.short_label,
      detail: meta.detail,
      persistence_enabled: persistenceEnabled,
      session_only: mode === "session",
      transcript_recording_enabled: transcriptRecordingEnabled,
      microphone_audio_stored: false,
      browser_scope_only: true,
      preserves_existing_local_record: true,
      explicit_erase_required: true,
      service_policy_unchanged: true,
      read_only: true
    });
  }

  global.FableLearningRecord = Object.freeze({
    VERSION,
    SCHEMA_VERSION,
    MODES,
    normalizeMode,
    resolve
  });
})(window);
