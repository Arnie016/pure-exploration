# Local proof · 2026-10-02

## Security patrol 2 · root verification

This section supersedes the original preview's guest/hazard limits below. The current map adds a courtyard and physical security office, collision-aware guest routes, door screening, live CCTV, dispatched in-game officers, and a playable 2D plan using the same simulation as 3D.

- `npm run typecheck` and `npm test`: passed, **100 tests, 0 failures**, including **22 Last Call simulation tests**. Tests cover bag screening and admission/refusal, guest activity/navigation, room-specific incident feeds, officer response and departure, recoverable club condition, and bounded population/hazards.
- Ordinary CUA interaction at `http://localhost:4317/world/last-call`: Clock in, Sprint toggle, Door route, Check bag, and Admit succeeded. The visible bag dialogue matched the admission action, and the read-only snapshot recorded `bags: 1`, `admitted: 1`.
- CCTV desk route physically walked the player to the office. Seven live camera feeds were available. Dispatch from the front-door feed recorded `police: 1` and one responding officer; a later snapshot recorded `settled: 1` and no remaining responder after the officer completed the incident and left. This is fictional in-game response, not contact with emergency services.
- `New guest` added a second queued visitor through the ordinary button. The 3D / 2D control switched to a real moving plan view; the final plan follows the player and supports wheel zoom. The snapshot recorded `camera: 2d-plan`, two queued visitors, and 16 guests moving at that moment.
- Embedded desktop and 390 × 844 layouts were inspected. Corrected an overlapping CCTV dispatch action, a narrow-screen radio width regression, and tool-row / help placement. Dialogue takes priority over the incident board on narrow screens.
- The condition readout now explains active incidents, floor hazards, and temporary strain. Historical damage remains in the shift report, while cleared problems allow functioning to recover.
- Browser logs contained an unattributed `MutationObserver.observe` error at page loads; the game does not instantiate MutationObserver. Gameplay and renderer startup succeeded in the observed runs, but this record does not claim an error-free console.

Current limits: 42 active customers plus up to two responding officers, 14 active floor hazards, repeatable seeded shifts with local regular-guest memory. Characters remain stylized. Human comprehension, sustained keyboard feel, touch-device performance, and audio mix judgment are **NOT_TESTED**. Screenshots and automated tests do not establish human approval or launch readiness.

## Scope

Last Call at the Flamingo 3D preview, a separate implementation in this directory. No original deployed 2D source was found by bounded filename/content searches. No commit, push, publication, paid generation or third-party asset upload was performed by this worker.

## Checks

- `node --check public/games/last-call/main.mjs` and `model.mjs`: passed.
- `node --test public/games/last-call/model.test.mjs`: **13 passed, 0 failed**. This checks actual simulation state transitions, not UI snapshots or implementation mirrors.
- CUA local page `http://localhost:4338/games/last-call/`: the real scene rendered immediately; Clock in started the shift.
- CUA ordinary UI patrol: click floor near Tess, inspect the displayed name and furniture incident, Talk, then Escort. The dry stool dialogue appeared, a body/tether followed, and click-to-patrol returned both player and guest to the physical exit.
- Read-only local CDP state after that loop: `ejected: 1`, `escort: false`, `player.z: 15.9997`; no hidden teleport or simulation-start hook was used.
- The exit sign originally faced away from the entry camera; corrected and confirmed legible in the next CUA render.
- Native keyboard taps and raw CDP held-key dispatch were insufficient/unsupported for sustained movement in this browser tool. A collision-aware click-floor route was added and verified instead. Keyboard movement remains implemented; held-key human feel is unassessed.
- The batching utility initially had an unresolved bare `three` import. A local import map fixed startup; the subsequent browser render and state succeeded.
- Measured renderer calls were **1,680** before batching during a 38-guest scene, then **682** after batching at 28 guests and **924** at 38 guests later in the next shift. The 38-guest scenes have different seeds and mess counts, so this is not a controlled percentage benchmark. Post-batching local frame intervals averaged about **35–40 ms** in these IAB samples; that is browser/environment-specific, not a device-performance claim.
- `club-preview.jpg`: actual CUA screenshot of the final optimized club scene, including the corrected exit sign.

## Readability and recovery

Clock in labels the start action. The short entry text explains patrol, words-first intervention, and the exit. Nearby guest cards name a person and the observed behaviour; tools and action keys have accessible button names. Audio starts muted and has a labelled opt-in control. The room label and visible exit runner orient the player. Reduced motion disables rain animation and light sweeping. Escape pauses, Controls offers a restart and camera cycling, and narrow screens can reach the camera from Controls. An explicit WebGL failure screen explains the recovery action.

Root owns embedded desktop/narrow layout checks and public deployment proof. The embedded game reserves a 100px top gutter and 85px bottom gutter for the universe controls; radio hides before Clock in.

## Remaining boundaries

Human comprehension and feel: **NOT_TESTED**. This is a stylized local 3D preview, not photorealism, multiplayer, a literal infinite city, full rigid-body/ragdoll simulation, gunplay or a finished commercial game. Endless shifts are repeatable seeded nights with fictional regular-guest memory, 38 active guests maximum, and 24 messes maximum. Original local procedural audio is implemented; actual human listening/mix review remains untested.
