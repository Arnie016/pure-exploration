# Local proof · 2026-10-02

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
