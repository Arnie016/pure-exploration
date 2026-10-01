(function attachFableConversationReflection(global) {
  "use strict";

  const VERSION = "1.2.0";
  const SCHEMA_VERSION = "fable-conversation-reflection-v1";
  const RECAP_SCHEMA_VERSION = "fable-aviator-conversation-recap-v1";
  const QUESTION_START = /^(?:what|why|how|when|where|which|can|could|should|do|does|is|are|will|would|tell me|explain)\b/i;
  const ACKNOWLEDGEMENT = /\b(?:copy|confirmed|affirmative|understood|got it|ready|roger|will do)\b/i;
  const TOPICS = Object.freeze([
    Object.freeze({ id: "airspeed", pattern: /\b(?:airspeed|ias|knot|knots|speed)\b/i }),
    Object.freeze({ id: "power", pattern: /\b(?:throttle|power|rpm|mixture)\b/i }),
    Object.freeze({ id: "controls", pattern: /\b(?:yoke|rudder|trim|flap|flaps|brake|brakes)\b/i }),
    Object.freeze({ id: "systems", pattern: /\b(?:fuel|oil|pitot|carb|magneto|alternator|battery|electrical)\b/i }),
    Object.freeze({ id: "weather", pattern: /\b(?:wind|gust|storm|turbulence|weather|visibility|rain|ice|icing)\b/i }),
    Object.freeze({ id: "navigation", pattern: /\b(?:heading|course|route|runway|approach|airspace|map)\b/i })
  ]);
  const ACTION_TYPES = new Set([
    "control_inspection", "yoke_handling", "throttle_handling", "electrical_switch", "ignition_switch",
    "magneto_runup", "pitot_heat", "carb_heat", "fuel_selector", "fuel_pump", "engine_oil_check",
    "control_recovery", "mixture_recovery", "pitot_recovery", "carb_recovery", "fuel_recovery",
    "cockpit_scenario", "systems_lab_outcome"
  ]);
  const FOLLOW_THROUGH_WINDOW_S = 120;

  function finite(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function integer(value, fallback = 0) {
    return Math.max(0, Math.round(finite(value, fallback)));
  }

  function frozenList(values) {
    return Object.freeze(Array.from(new Set(values)).sort());
  }

  function pilotTurns(transcripts) {
    return transcripts.filter(item => String(item?.source || "").startsWith("pilot"));
  }

  function isQuestion(text) {
    const clean = String(text || "").trim();
    return clean.includes("?") || QUESTION_START.test(clean);
  }

  function topicsFor(text) {
    return TOPICS.filter(topic => topic.pattern.test(String(text || ""))).map(topic => topic.id);
  }

  function actionAfterPrompt(prompt, events) {
    const promptTime = finite(prompt?.sim_s, NaN);
    if (!Number.isFinite(promptTime)) return false;
    return events.some(event => {
      const eventTime = finite(event?.sim_s, NaN);
      return ACTION_TYPES.has(String(event?.type || ""))
        && Number.isFinite(eventTime)
        && eventTime >= promptTime
        && eventTime - promptTime <= FOLLOW_THROUGH_WINDOW_S;
    });
  }

  function practiceDimension(id, label, observed, textAvailable, observedNote, nextNote) {
    const privateRecord = !textAvailable;
    return Object.freeze({
      id,
      label,
      value: privateRecord ? "PRIVATE" : observed ? "OBSERVED" : "NEXT",
      state: privateRecord ? "private" : observed ? "observed" : "next",
      observed: !privateRecord && !!observed,
      note: privateRecord ? "Aviator text was not logged by this record choice." : observed ? observedNote : nextNote,
      graded: false,
      stores_transcript_text: false,
      read_only: true
    });
  }

  function conversationPractice(textAvailable, cockpitQuestionCount, acknowledgementCount, followThroughCount) {
    const dimensions = Object.freeze([
      practiceDimension("ask", "ASK", cockpitQuestionCount > 0, textAvailable, "A cockpit-related pilot question was detected.", "Ask Aviator about one cockpit control before the next check."),
      practiceDimension("ack", "ACK", acknowledgementCount > 0, textAvailable, "A pilot acknowledgement was detected.", "After the next Aviator cue, state your intended control action."),
      practiceDimension("act", "ACT", followThroughCount > 0, textAvailable, "A cockpit question had a later control event in this flight. Timing is context, not a causal proof.", "Pair the next cockpit question with one measured control check.")
    ]);
    const nextPrompt = !textAvailable
      ? "Text reflection is private for this flight. Use the visible next-control cue."
      : cockpitQuestionCount < 1
        ? "Ask Aviator about one cockpit control before the next check."
        : acknowledgementCount < 1
          ? "After the next Aviator cue, state your intended control action."
          : followThroughCount < 1
            ? "Pair the next cockpit question with one measured control check."
            : "Keep pairing cockpit questions with measured control checks.";
    return Object.freeze({
      schema_version: "fable-conversation-practice-v1",
      available: textAvailable,
      dimensions,
      next_prompt: nextPrompt,
      causal_claim: false,
      graded: false,
      stores_transcript_text: false,
      persistence_unchanged: true,
      score_rank_achievement_unchanged: true,
      read_only: true
    });
  }

  function conversationRecap({ textAvailable, pilotTurnCount, cockpitQuestionCount, acknowledgementCount, topics, followThroughCount }) {
    const observedTopics = frozenList(Array.isArray(topics) ? topics : []);
    const primaryTopic = observedTopics[0] || "";
    const topicLabel = primaryTopic ? primaryTopic.toUpperCase() : "COCKPIT";
    let state = "private";
    let kicker = "AVIATOR RECAP";
    let headline = "TEXT PRIVATE";
    let detail = "Aviator text was not logged by this record choice.";
    let nextAction = "Use the visible next-control cue.";
    if (textAvailable && followThroughCount > 0) {
      state = "observed";
      headline = "ASKED, THEN CHECKED";
      detail = topicLabel + " was discussed, then a measured cockpit action followed in this flight.";
      nextAction = "Keep pairing one cockpit question with one measured check.";
    } else if (textAvailable && cockpitQuestionCount > 0 && acknowledgementCount > 0) {
      state = "observed";
      headline = "QUESTION + ACK";
      detail = cockpitQuestionCount + " cockpit question" + (cockpitQuestionCount === 1 ? "" : "s") + " and " + acknowledgementCount + " acknowledgement" + (acknowledgementCount === 1 ? " were" : "s were") + " recorded.";
      nextAction = "Pair the next cockpit question with one measured check.";
    } else if (textAvailable && cockpitQuestionCount > 0) {
      state = "next";
      headline = "QUESTION LOGGED";
      detail = topicLabel + " was raised; a later acknowledgement or measured check was not observed.";
      nextAction = "After the next Aviator cue, state the control you will check.";
    } else if (textAvailable && acknowledgementCount > 0) {
      state = "next";
      headline = "ACKNOWLEDGED";
      detail = acknowledgementCount + " acknowledgement" + (acknowledgementCount === 1 ? " was" : "s were") + " recorded without a cockpit question.";
      nextAction = "Ask Aviator about one cockpit control before the next check.";
    } else if (textAvailable && pilotTurnCount > 0) {
      state = "next";
      headline = "PILOT EXCHANGE";
      detail = pilotTurnCount + " pilot turn" + (pilotTurnCount === 1 ? " was" : "s were") + " recorded without a structured cockpit practice cue.";
      nextAction = "Ask Aviator one focused cockpit question next flight.";
    } else if (textAvailable) {
      state = "empty";
      headline = "NO EXCHANGE";
      detail = "No pilot exchange was recorded for this flight.";
      nextAction = "Use Aviator or the visible control cue for the next check.";
    }
    return Object.freeze({
      schema_version: RECAP_SCHEMA_VERSION,
      available: !!textAvailable,
      state,
      kicker,
      headline,
      detail,
      next_action: nextAction,
      topic_ids: observedTopics,
      topic_count: observedTopics.length,
      pilot_turn_count: integer(pilotTurnCount),
      cockpit_question_count: integer(cockpitQuestionCount),
      acknowledgement_count: integer(acknowledgementCount),
      follow_through_count: integer(followThroughCount),
      transcript_free: true,
      microphone_audio_stored: false,
      causal_claim: false,
      graded: false,
      score_rank_achievement_unchanged: true,
      flight_physics_unchanged: true,
      persistence_unchanged: true,
      read_only: true
    });
  }

  function resolve(input = {}) {
    const recording = input.recording && typeof input.recording === "object" ? input.recording : {};
    const textAvailable = recording.transcript_recording_enabled !== false;
    const transcripts = textAvailable && Array.isArray(input.transcripts) ? input.transcripts.filter(item => item && typeof item === "object") : [];
    const events = Array.isArray(input.events) ? input.events.filter(item => item && typeof item === "object") : [];
    const pilot = pilotTurns(transcripts);
    const questions = pilot.filter(turn => isQuestion(turn.text));
    const acknowledgements = pilot.filter(turn => ACKNOWLEDGEMENT.test(String(turn.text || "")));
    const cockpitQuestions = questions.filter(turn => topicsFor(turn.text).length > 0);
    const topics = frozenList(cockpitQuestions.flatMap(turn => topicsFor(turn.text)));
    const followThroughCount = cockpitQuestions.filter(turn => actionAfterPrompt(turn, events)).length;
    const actionEventsAfterPrompt = events.filter(event => cockpitQuestions.some(turn => actionAfterPrompt(turn, [event]))).length;
    const practice = conversationPractice(textAvailable, cockpitQuestions.length, acknowledgements.length, followThroughCount);
    const recap = conversationRecap({ textAvailable, pilotTurnCount: pilot.length, cockpitQuestionCount: cockpitQuestions.length, acknowledgementCount: acknowledgements.length, topics, followThroughCount });
    let status = "NO EXCHANGE";
    let shortLabel = "NO EXCHANGE";
    let note = "No pilot exchange was recorded.";
    if (!textAvailable) {
      status = "TEXT PRIVATE";
      shortLabel = "TEXT PRIVATE";
      note = "Aviator text was not logged by this record choice.";
    } else if (!pilot.length && transcripts.length) {
      status = "COACH ONLY";
      shortLabel = "COACH ONLY";
      note = "Aviator speech was recorded, but no pilot turn was captured.";
    } else if (followThroughCount) {
      status = "ASK + ACT";
      shortLabel = "ASK + ACT";
      note = followThroughCount + " cockpit question" + (followThroughCount === 1 ? "" : "s") + " had a later control event in the same flight. Timing is context, not a causal proof.";
    } else if (questions.length && acknowledgements.length) {
      status = "QUESTION + ACK";
      shortLabel = "QUESTION + ACK";
      note = questions.length + " question" + (questions.length === 1 ? "" : "s") + " and " + acknowledgements.length + " acknowledgement" + (acknowledgements.length === 1 ? "" : "s") + " were recorded.";
    } else if (questions.length) {
      status = "QUESTION";
      shortLabel = "QUESTION";
      note = questions.length + " pilot question" + (questions.length === 1 ? " was" : "s were") + " recorded.";
    } else if (acknowledgements.length) {
      status = "ACKNOWLEDGED";
      shortLabel = "ACKNOWLEDGED";
      note = acknowledgements.length + " acknowledgement" + (acknowledgements.length === 1 ? " was" : "s were") + " recorded.";
    } else if (pilot.length) {
      status = "PILOT EXCHANGE";
      shortLabel = "PILOT EXCHANGE";
      note = pilot.length + " pilot turn" + (pilot.length === 1 ? " was" : "s were") + " recorded without a structured reflection cue.";
    }
    return Object.freeze({
      schema_version: SCHEMA_VERSION,
      version: VERSION,
      available: textAvailable,
      status,
      short_label: shortLabel,
      note,
      pilot_turns: pilot.length,
      question_count: questions.length,
      acknowledgement_count: acknowledgements.length,
      cockpit_topic_count: topics.length,
      cockpit_topics: topics,
      follow_through_count: followThroughCount,
      action_events_after_prompt: actionEventsAfterPrompt,
      follow_through_window_s: FOLLOW_THROUGH_WINDOW_S,
      practice,
      recap,
      causal_claim: false,
      graded: false,
      stores_transcript_text: false,
      persistence_unchanged: true,
      flight_physics_unchanged: true,
      score_rank_achievement_unchanged: true,
      read_only: true
    });
  }

  global.FableConversationReflection = Object.freeze({ VERSION, SCHEMA_VERSION, RECAP_SCHEMA_VERSION, resolve });
})(window);
