(function attachFableDebriefScorecard(global) {
  "use strict";

  const VERSION = "1.7.0";
  const SCHEMA_VERSION = "fable-debrief-scorecard-v2";
  const OUTCOME_PROFILE_SCHEMA_VERSION = "fable-learner-outcome-profile-v1";
  const TRAINING_ASSESSMENT_SCHEMA_VERSION = "fable-training-assessment-v1";
  const TOUCHDOWN_BAND_MPS = 2.2;
  const CENTERLINE_BAND_M = 3;

  function finite(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function integer(value, fallback = 0) {
    return Math.max(0, Math.round(finite(value, fallback)));
  }

  function bool(value) {
    return value === true;
  }

  function freezeCriterion(value) {
    return Object.freeze(value);
  }

  const PRACTICE_DIMENSIONS = Object.freeze([
    Object.freeze({ id: "ask", label: "ASK" }),
    Object.freeze({ id: "ack", label: "ACK" }),
    Object.freeze({ id: "act", label: "ACT" })
  ]);
  const RECAP_TOPIC_IDS = Object.freeze(["airspeed", "power", "controls", "systems", "weather", "navigation"]);

  function conversationPracticePresentation(reflection, textAvailable) {
    const available = textAvailable && reflection.available !== false;
    const source = Array.isArray(reflection?.practice?.dimensions) ? reflection.practice.dimensions : [];
    const dimensions = Object.freeze(PRACTICE_DIMENSIONS.map(meta => {
      const sourceDimension = source.find(item => String(item?.id || "") === meta.id);
      const observed = available && (sourceDimension?.observed === true || sourceDimension?.state === "observed");
      const state = !available ? "private" : observed ? "observed" : sourceDimension ? "next" : "unavailable";
      const value = !available ? "PRIVATE" : observed ? "OBSERVED" : sourceDimension ? "NEXT" : "NOT LOGGED";
      const note = !available
        ? "Aviator text was not logged by this record choice."
        : observed
          ? meta.label + " evidence was observed in the private reflection record."
          : sourceDimension
            ? meta.label + " evidence was not observed in this reflection record."
            : "No " + meta.label.toLowerCase() + " reflection evidence was recorded.";
      return Object.freeze({ id: meta.id, label: meta.label, value, state, observed, note, graded: false, stores_transcript_text: false, read_only: true });
    }));
    const ask = dimensions.find(item => item.id === "ask"), ack = dimensions.find(item => item.id === "ack"), act = dimensions.find(item => item.id === "act");
    const nextPrompt = !available
      ? "Text reflection is private for this flight. Use the visible next-control cue."
      : !ask?.observed
        ? "Ask Aviator about one cockpit control before the next check."
        : !ack?.observed
          ? "After the next Aviator cue, state your intended control action."
          : !act?.observed
            ? "Pair the next cockpit question with one measured control check."
            : "Keep pairing cockpit questions with measured control checks.";
    return Object.freeze({ schema_version: "fable-conversation-practice-v1", available, dimensions, next_prompt: nextPrompt, causal_claim: false, graded: false, stores_transcript_text: false, read_only: true });
  }

  function compactConversationReflection({ available, status, questionCount, acknowledgementCount, topicCount, followThroughCount, practice }) {
    return Object.freeze({ available, status, question_count: questionCount, acknowledgement_count: acknowledgementCount, cockpit_topic_count: topicCount, follow_through_count: followThroughCount, practice, graded: false, stores_transcript_text: false });
  }

  function recapTopicIds(values, available) {
    if (!available || !Array.isArray(values)) return Object.freeze([]);
    return Object.freeze(Array.from(new Set(values.map(value => String(value || "").toLowerCase()).filter(value => RECAP_TOPIC_IDS.includes(value)))).sort());
  }

  function fallbackConversationRecap({ available, status, pilotTurnCount, questionCount, acknowledgementCount, topicIds, followThroughCount }) {
    const privateRecord = !available;
    const topics = recapTopicIds(topicIds, !privateRecord);
    const primaryTopic = topics[0] || "";
    const topicLabel = primaryTopic ? primaryTopic.toUpperCase() : "COCKPIT";
    const observed = !privateRecord && followThroughCount > 0;
    const headline = privateRecord ? "TEXT PRIVATE" : observed ? "ASKED, THEN CHECKED" : questionCount && acknowledgementCount ? "QUESTION + ACK" : questionCount ? "QUESTION LOGGED" : acknowledgementCount ? "ACKNOWLEDGED" : status === "EXCHANGE" ? "PILOT EXCHANGE" : "NO EXCHANGE";
    const detail = privateRecord ? "Aviator text was not logged by this record choice." : observed ? topicLabel + " was discussed, then a measured cockpit action followed in this flight." : questionCount ? topicLabel + " was raised; a later acknowledgement or measured check was not observed." : acknowledgementCount ? acknowledgementCount + " acknowledgement" + (acknowledgementCount === 1 ? " was" : "s were") + " recorded without a cockpit question." : pilotTurnCount > 0 ? pilotTurnCount + " pilot turn" + (pilotTurnCount === 1 ? " was" : "s were") + " recorded without a structured cockpit practice cue." : "No pilot exchange was recorded for this flight.";
    const nextAction = privateRecord ? "Use the visible next-control cue." : observed ? "Keep pairing one cockpit question with one measured check." : questionCount && acknowledgementCount ? "Pair the next cockpit question with one measured check." : questionCount ? "After the next Aviator cue, state the control you will check." : acknowledgementCount ? "Ask Aviator about one cockpit control before the next check." : pilotTurnCount > 0 ? "Ask Aviator one focused cockpit question next flight." : "Use Aviator or the visible control cue for the next check.";
    return Object.freeze({ schema_version: "fable-aviator-conversation-recap-v1", available: !privateRecord, state: privateRecord ? "private" : observed || questionCount && acknowledgementCount ? "observed" : headline === "NO EXCHANGE" ? "empty" : "next", kicker: "AVIATOR RECAP", headline, detail, next_action: nextAction, topic_ids: topics, topic_count: topics.length, pilot_turn_count: integer(privateRecord ? 0 : pilotTurnCount), cockpit_question_count: integer(privateRecord ? 0 : questionCount), acknowledgement_count: integer(privateRecord ? 0 : acknowledgementCount), follow_through_count: integer(privateRecord ? 0 : followThroughCount), transcript_free: true, microphone_audio_stored: false, causal_claim: false, graded: false, score_rank_achievement_unchanged: true, flight_physics_unchanged: true, persistence_unchanged: true, read_only: true });
  }

  function reportBasisPresentation({ recording, textAvailable, measuredCount, companion }) {
    const recordMode = String(recording.short_label || (recording.session_only ? "SESSION" : textAvailable ? "LOCAL" : "NO TEXT")).toUpperCase();
    const companionAvailable = textAvailable && companion?.reflection?.available !== false;
    const recordDetail = recordMode === "SESSION"
      ? "This flight stays in this browser session."
      : recordMode === "NO TEXT" || !textAvailable
        ? "Flight metrics only; Aviator text stays private."
        : "This device keeps the selected flight record.";
    return Object.freeze({
      schema_version: "fable-debrief-report-basis-v1",
      measured_label: "FLIGHT STANDARD",
      measured_value: measuredCount + " MEASURED",
      measured_detail: "Flight and cockpit-system telemetry only.",
      companion_label: "AVIATOR PRACTICE",
      companion_value: companionAvailable ? "NOT GRADED" : "TEXT PRIVATE",
      companion_detail: companionAvailable ? "Reflection does not affect score, rank, or achievements." : "No conversation reflection was generated.",
      record_label: "RECORD",
      record_value: recordMode,
      record_detail: recordDetail,
      microphone_audio_stored: false,
      stores_transcript_text: false,
      progression_unchanged: true,
      read_only: true
    });
  }

  function conversationPresentation(conversation, textAvailable, pilotLines, aviatorLines, totalLines) {
    const reflection = conversation.reflection && typeof conversation.reflection === "object" ? conversation.reflection : {};
    const questionCount = integer(reflection.question_count);
    const acknowledgementCount = integer(reflection.acknowledgement_count);
    const topicCount = integer(reflection.cockpit_topic_count);
    const followThroughCount = integer(reflection.follow_through_count);
    const practice = conversationPracticePresentation(reflection, textAvailable);
    const recapTopics = Array.isArray(reflection.cockpit_topics) ? reflection.cockpit_topics : reflection.recap?.topic_ids;
    const recap = fallbackConversationRecap({ available: textAvailable && reflection.available !== false, status: String(reflection.status || ""), pilotTurnCount: pilotLines, questionCount, acknowledgementCount, topicIds: recapTopics, followThroughCount });
    if (!textAvailable || reflection.available === false) {
      return Object.freeze({ value: "TEXT PRIVATE", state: "private", note: "Aviator text was not logged by this record choice.", reflection: compactConversationReflection({ available: false, status: "TEXT PRIVATE", questionCount: 0, acknowledgementCount: 0, topicCount: 0, followThroughCount: 0, practice }), recap });
    }
    if (followThroughCount) {
      return Object.freeze({ value: "ASK + ACT", state: "logged", note: followThroughCount + " cockpit question" + (followThroughCount === 1 ? "" : "s") + " had a later control event in the same flight. Timing is context, not a causal proof.", reflection: compactConversationReflection({ available: true, status: "ASK + ACT", questionCount, acknowledgementCount, topicCount, followThroughCount, practice }), recap });
    }
    if (questionCount && acknowledgementCount) {
      return Object.freeze({ value: "QUESTION + ACK", state: "logged", note: questionCount + " pilot question" + (questionCount === 1 ? "" : "s") + " and " + acknowledgementCount + " acknowledgement" + (acknowledgementCount === 1 ? "" : "s") + " were recorded.", reflection: compactConversationReflection({ available: true, status: "QUESTION + ACK", questionCount, acknowledgementCount, topicCount, followThroughCount: 0, practice }), recap });
    }
    if (questionCount) {
      return Object.freeze({ value: "QUESTION", state: "logged", note: questionCount + " pilot question" + (questionCount === 1 ? " was" : "s were") + " recorded.", reflection: compactConversationReflection({ available: true, status: "QUESTION", questionCount, acknowledgementCount, topicCount, followThroughCount: 0, practice }), recap });
    }
    if (acknowledgementCount) {
      return Object.freeze({ value: "ACKNOWLEDGED", state: "logged", note: acknowledgementCount + " acknowledgement" + (acknowledgementCount === 1 ? " was" : "s were") + " recorded.", reflection: compactConversationReflection({ available: true, status: "ACKNOWLEDGED", questionCount: 0, acknowledgementCount, topicCount, followThroughCount: 0, practice }), recap });
    }
    if (totalLines) {
      return Object.freeze({ value: "EXCHANGE", state: "logged", note: pilotLines + " pilot / " + aviatorLines + " Aviator lines recorded. No structured reflection cue was detected.", reflection: compactConversationReflection({ available: true, status: "EXCHANGE", questionCount: 0, acknowledgementCount: 0, topicCount: 0, followThroughCount: 0, practice }), recap });
    }
    return Object.freeze({ value: "NO EXCHANGE", state: "empty", note: "No Aviator exchange was recorded.", reflection: compactConversationReflection({ available: true, status: "NO EXCHANGE", questionCount: 0, acknowledgementCount: 0, topicCount: 0, followThroughCount: 0, practice }), recap });
  }

  function outcomeDomain(id, label, value, state, note, measured) {
    return Object.freeze({
      id,
      label,
      value,
      state,
      note,
      measured: !!measured,
      affects_score: false,
      affects_rank: false,
      affects_achievement: false,
      stores_transcript_text: false,
      read_only: true
    });
  }

  function learnerOutcomeProfile({ objectivesCompleted, objectivesTotal, preflightComplete, criteria, companion, recording, textAvailable }) {
    const flightCriteria = criteria.filter(item => ["checks", "stability", "touchdown", "centerline", "route"].includes(item.id) && item.measured);
    const flightPassed = flightCriteria.filter(item => item.state === "pass").length;
    const flightState = !flightCriteria.length ? "unavailable" : flightPassed === flightCriteria.length ? "pass" : "review";
    const objectivesTracked = objectivesTotal > 0;
    const objectivesHeld = objectivesTracked && objectivesCompleted >= objectivesTotal;
    const procedureHeld = objectivesHeld && preflightComplete;
    const procedureState = !objectivesTracked ? preflightComplete ? "pass" : "unavailable" : procedureHeld ? "pass" : "review";
    const procedureValue = objectivesTracked
      ? Math.min(objectivesCompleted, objectivesTotal) + "/" + objectivesTotal + (procedureHeld ? " READY" : " OPEN")
      : preflightComplete ? "CHECKED" : "NOT TRACKED";
    const procedureNote = objectivesTracked
      ? Math.min(objectivesCompleted, objectivesTotal) + " of " + objectivesTotal + " authored objectives complete; departure check " + (preflightComplete ? "verified." : "still open.")
      : preflightComplete ? "Departure check verified; this lesson has no authored objective count." : "No authored objective or verified departure check was recorded.";
    const systems = criteria.find(item => item.id === "systems") || {};
    const recordMode = String(recording.short_label || (recording.session_only ? "SESSION" : textAvailable ? "LOCAL" : "NO TEXT")).toUpperCase();
    const domains = Object.freeze([
      outcomeDomain("procedure", "PROCEDURE", procedureValue, procedureState, procedureNote, objectivesTracked || preflightComplete),
      outcomeDomain("flight", "FLIGHT", flightCriteria.length ? flightPassed + "/" + flightCriteria.length + (flightState === "pass" ? " HELD" : " BUILDING") : "NOT SAMPLED", flightState, flightCriteria.length ? flightPassed + " of " + flightCriteria.length + " measured handling and route signals held." : "No measured handling or route signals were available.", flightCriteria.length > 0),
      outcomeDomain("systems", "SYSTEMS", systems.value || "NOT TESTED", systems.state || "unavailable", systems.note || "No cockpit-system evidence was recorded for this flight.", systems.measured === true),
      outcomeDomain("aviator", "AI PRACTICE", companion.value || "NO EXCHANGE", companion.state || "empty", companion.note || "No Aviator exchange was recorded.", false)
    ]);
    const coreDomains = domains.filter(domain => domain.id !== "aviator" && domain.measured);
    const heldDomains = coreDomains.filter(domain => domain.state === "pass").length;
    const summary = coreDomains.length
      ? heldDomains + " of " + coreDomains.length + " measured learning domains held"
      : "Measured learning domains unavailable";
    return Object.freeze({
      schema_version: OUTCOME_PROFILE_SCHEMA_VERSION,
      summary,
      domains,
      data_choice: Object.freeze({
        label: "RECORD",
        value: recordMode,
        text_reflection_available: textAvailable,
        persistence_enabled: recording.persistence_enabled === true,
        session_only: recording.session_only === true,
        microphone_audio_stored: false,
        report_stores_transcript_text: false,
        learner_choice_unchanged: true,
        read_only: true
      }),
      training_only: true,
      certification_claim: false,
      score_rank_achievement_unchanged: true,
      flight_physics_unchanged: true,
      progression_unchanged: true,
      read_only: true
    });
  }

  function trainingAssessmentPresentation(profile = {}) {
    const domains = Array.isArray(profile.domains) ? profile.domains : [];
    const measuredDomains = domains.filter(domain => domain && domain.id !== "aviator" && domain.measured === true);
    const heldDomains = measuredDomains.filter(domain => domain.state === "pass");
    const reviewDomains = measuredDomains.filter(domain => domain.state !== "pass");
    const focus = reviewDomains[0] || null;
    const available = measuredDomains.length > 0;
    const state = !available ? "unavailable" : focus ? "review" : "held";
    const headline = !available
      ? "AWAITING TELEMETRY"
      : heldDomains.length + "/" + measuredDomains.length + " DOMAINS HELD";
    const detail = !available
      ? "Complete a measured flight or systems drill to build this report."
      : focus
        ? (focus.label || "FLIGHT") + " is the next measured focus."
        : "Procedure, flight, and systems evidence held this flight.";
    return Object.freeze({
      schema_version: TRAINING_ASSESSMENT_SCHEMA_VERSION,
      available,
      state,
      headline,
      detail,
      held_domain_count: heldDomains.length,
      measured_domain_count: measuredDomains.length,
      next_domain_id: focus ? String(focus.id || "") : "",
      next_domain_label: focus ? String(focus.label || "") : "",
      source_domains: Object.freeze(measuredDomains.map(domain => Object.freeze({ id: String(domain.id || ""), state: String(domain.state || "unavailable") }))),
      training_only: true,
      certification_claim: false,
      affects_score: false,
      affects_rank: false,
      affects_achievement: false,
      stores_transcript_text: false,
      microphone_audio_stored: false,
      flight_physics_unchanged: true,
      progression_unchanged: true,
      read_only: true
    });
  }

  function resolve(input = {}) {
    const lesson = input.lesson && typeof input.lesson === "object" ? input.lesson : {};
    const flight = input.flight && typeof input.flight === "object" ? input.flight : {};
    const conversation = input.conversation && typeof input.conversation === "object" ? input.conversation : {};
    const systems = input.systems && typeof input.systems === "object" ? input.systems : {};
    const recording = input.recording && typeof input.recording === "object" ? input.recording : {};
    const record = input.record && typeof input.record === "object" ? input.record : {};
    const objectivesCompleted = integer(lesson.completed);
    const objectivesTotal = integer(lesson.total);
    const lessonComplete = objectivesTotal > 0 && objectivesCompleted >= objectivesTotal;
    const routeCompleted = integer(flight.route_completed);
    const routeTotal = integer(flight.route_total);
    const routeComplete = routeTotal > 0 && routeCompleted >= routeTotal;
    const touchdownSink = Math.abs(finite(flight.touchdown_sink_mps));
    const centerline = Math.abs(finite(flight.centerline_m));
    const preflightComplete = bool(flight.preflight_complete);
    const stableFinal = bool(flight.stable_final);
    const touchdownWithinBand = touchdownSink <= TOUCHDOWN_BAND_MPS;
    const centerlineWithinBand = centerline <= CENTERLINE_BAND_M;
    const textAvailable = conversation.available !== false;
    const recordedPilotLines = integer(conversation.pilot_lines);
    const recordedAviatorLines = integer(conversation.aviator_lines);
    const recordedTotalLines = integer(conversation.total_lines, recordedPilotLines + recordedAviatorLines);
    const pilotLines = textAvailable ? recordedPilotLines : 0;
    const aviatorLines = textAvailable ? recordedAviatorLines : 0;
    const totalLines = textAvailable ? recordedTotalLines : 0;
    const companion = conversationPresentation(conversation, textAvailable, pilotLines, aviatorLines, totalLines);
    const systemsAvailable = bool(systems.available);
    const systemFailures = integer(systems.failure_events);
    const systemRecoveries = integer(systems.recovery_events);
    const verifiedActions = integer(systems.verified_actions);
    const systemsState = !systemsAvailable ? "unavailable" : systemRecoveries > 0 ? "pass" : systemFailures > 0 ? "review" : verifiedActions > 0 ? "pass" : "unavailable";
    const systemsValue = !systemsAvailable ? "NOT TESTED" : systemRecoveries > 0 ? "RECOVERED" : systemFailures > 0 ? "REVIEW" : verifiedActions > 0 ? "VERIFIED" : "NOT TESTED";
    const systemsNote = !systemsAvailable ? "No cockpit-system evidence was recorded for this flight." : systemRecoveries > 0 ? (systemRecoveries === 1 ? "One measured system recovery was recorded." : systemRecoveries + " measured system recoveries were recorded.") : systemFailures > 0 ? systemFailures + " system limit" + (systemFailures === 1 ? " remains" : "s remain") + " without a recorded recovery." : verifiedActions + " cockpit-system action" + (verifiedActions === 1 ? " was" : "s were") + " verified.";
    const criteria = [
      freezeCriterion({ id: "checks", label: "CHECKS", value: preflightComplete ? "VERIFIED" : "REVIEW", state: preflightComplete ? "pass" : "review", measured: true, note: preflightComplete ? "Departure check recorded." : "Departure check was not verified." }),
      freezeCriterion({ id: "stability", label: "FINAL", value: stableFinal ? "STABLE" : "REVIEW", state: stableFinal ? "pass" : "review", measured: true, note: stableFinal ? "Stabilized-final gate was held." : "Stabilized-final gate was not held." }),
      freezeCriterion({ id: "touchdown", label: "TOUCHDOWN", value: touchdownSink.toFixed(1) + " M/S", state: touchdownWithinBand ? "pass" : "review", measured: true, note: "Training band " + TOUCHDOWN_BAND_MPS.toFixed(1) + " m/s or below." }),
      freezeCriterion({ id: "centerline", label: "TRACK", value: Math.round(centerline) + " M", state: centerlineWithinBand ? "pass" : "review", measured: true, note: "Training band " + CENTERLINE_BAND_M + " m or below." }),
      freezeCriterion({ id: "route", label: "ROUTE", value: routeTotal ? routeCompleted + "/" + routeTotal : "NOT TRACKED", state: routeTotal && routeComplete ? "pass" : routeTotal ? "review" : "unavailable", measured: routeTotal > 0, note: routeTotal ? (routeComplete ? "Authored route completed." : "Authored route remained open.") : "This lesson has no route measure." }),
      freezeCriterion({ id: "systems", label: "SYSTEMS", value: systemsValue, state: systemsState, measured: systemsAvailable, note: systemsNote }),
      freezeCriterion({ id: "companion", label: "AVIATOR", value: companion.value, state: companion.state, measured: false, note: companion.note })
    ];
    const measured = criteria.filter(item => item.measured);
    const passed = measured.filter(item => item.state === "pass").length;
    const achievement = lessonComplete
      ? { id: "mission-mastered", label: "MISSION MASTERED", detail: objectivesCompleted + "/" + objectivesTotal + " objectives complete" }
      : bool(record.is_new_best)
        ? { id: "scene-best", label: "NEW SCENE BEST", detail: Math.round(finite(flight.score)) + " / 100 recorded" }
        : { id: "measured-progress", label: "MEASURED PROGRESS", detail: passed + "/" + measured.length + " flight signals held" };
    const textPolicy = !textAvailable ? "TEXT PRIVATE" : recording.short_label || (recording.session_only ? "SESSION" : "LOCAL");
    const reportBasis = reportBasisPresentation({ recording, textAvailable, measuredCount: measured.length, companion });
    const outcomeProfile = learnerOutcomeProfile({ objectivesCompleted, objectivesTotal, preflightComplete, criteria, companion, recording, textAvailable });
    const trainingAssessment = trainingAssessmentPresentation(outcomeProfile);
    return Object.freeze({
      schema_version: SCHEMA_VERSION,
      version: VERSION,
      criteria: Object.freeze(criteria),
      measured_standard_count: measured.length,
      passed_standard_count: passed,
      summary: passed + " of " + measured.length + " measured flight signals held",
      achievement: Object.freeze(achievement),
      objective_status: Object.freeze({ completed: objectivesCompleted, total: objectivesTotal, complete: lessonComplete }),
      systems: Object.freeze({ available: systemsAvailable, failure_events: systemFailures, recovery_events: systemRecoveries, verified_actions: verifiedActions, source: String(systems.source || "black-box event metadata"), graded: systemsAvailable }),
      conversation: Object.freeze({ available: textAvailable, status: !textAvailable ? "TEXT NOT LOGGED" : String(conversation.status || (totalLines ? "COACH EXCHANGE" : "NO COACH EXCHANGE")), pilot_lines: pilotLines, aviator_lines: aviatorLines, total_lines: totalLines, policy: textPolicy, reflection: companion.reflection, recap: companion.recap, graded: false }),
      report_basis: reportBasis,
      outcome_profile: outcomeProfile,
      training_assessment: trainingAssessment,
      thresholds: Object.freeze({ touchdown_sink_mps: TOUCHDOWN_BAND_MPS, centerline_m: CENTERLINE_BAND_M, source: "existing training guidance" }),
      stores_transcript_text: false,
      flight_physics_unchanged: true,
      progression_unchanged: true,
      read_only: true
    });
  }

  global.FableDebriefScorecard = Object.freeze({
    VERSION,
    SCHEMA_VERSION,
    OUTCOME_PROFILE_SCHEMA_VERSION,
    TRAINING_ASSESSMENT_SCHEMA_VERSION,
    TOUCHDOWN_BAND_MPS,
    CENTERLINE_BAND_M,
    resolve
  });
})(window);
