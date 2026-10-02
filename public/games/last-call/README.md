# Last Call at the Flamingo · 3D preview

An original browser club-patrol simulation made for Pure Exploration. The 2D source mentioned in the pasted brief was not found in bounded local searches, so this directory is a separate implementation and does not replace that original.

## Play

Open `/games/last-call/`. The 3D club appears immediately. **Clock in** starts a four-minute shift. Walk close to guests, observe strange behaviour, talk or warn, and escort repeated troublemakers to the glowing front exit. Select the mop for spills and the broom for glass. Some guests need water or first aid rather than ejection.

- WASD / arrows: camera-relative movement. Click a guest, floor or alert to follow a collision-aware route. Shift: sprint; the Sprint button toggles it for click patrol and touch controls.
- Drag: rotate camera; mouse wheel: change height.
- V: overhead, shoulder, first person, or a playable 2D club plan. All four views share the same simulation. No pointer lock required.
- E: use selected tool, check a queued guest's bag or open CCTV at the desk. G / J: admit / refuse entry. F: escort / release. R: warn. Q: security backup. P: dispatch an in-game response officer.
- C: walk to the physical security desk, then open CCTV when nearby. Seven live feeds show the actual scene. Choose a room to dispatch to it or patrol there. The shift keeps running while watching. C / Escape leaves the station.
- N / New guest: invite another arrival while the doors are open. The queue and crowd remain bounded.
- 1–9: talk, mop, broom, floor sign, water, balance check, restraints, rope barrier, first aid.
- Escape: pause and controls. Restart shift remains available there.

## Implemented

Dance floor, bar, VIP lounge, bathrooms, smoking alley, physical exit, original flamingo sculpture, bottles and mixers, toilet partitions, ceramic fixtures, expressive jointed guests with faces/hair/clothes, mixed neon and warm lighting, reflective material highlights, and low-key rain. Camera views remain freely switchable. First-person view hides the player model.

Guests have distinct ego, fear, sobriety, energy and recurring personalities. Situations escalate gradually; talking, warnings, water, escorting and backup have different results. Escort bodies follow with personality-dependent resistance and real collision constraints. Spills, shards, floor signs and barriers affect the club. Events include clown visitors, alien inspectors, a power failure, a wedding afterparty and a fictional tactical safety inspection. Local procedural bass and short action/crash cues are opt-in.

The courtyard and security office expand the navigable footprint from 32 to 45 metres deep. Normal guests walk between activities: dancing, ordering drinks, VIP conversation, bathrooms, the alley and fresh air outside. Jointed animation, carry bags, backpacks, lapels, belts, variable heights and drink props add visual variety. Crowd separation reduces overlapping bodies.

New guests wait at the door, with at most three in the queue. Bag inspection reveals fictional contents; restricted props can be left outside before admission, or the guest can be refused and walks away. No penalty applies when a visitor gets tired of waiting. Guest replies appear in a readable dialogue card. Alert buttons route the player to actual incidents and select the relevant cleaning tool.

Club functioning reflects current incidents, hazards and temporary disruption. Resolved trouble and cleaned floors restore it. Historical damage remains in the report without permanently depressing the meter. Early escalation is slower; unusual visitors respect the five-incident cap.

End-of-shift reports count actual actions, including bags, admissions and refusals. Next shift uses a new seed and reuses fictional regulars' ejection/visit memories saved on this device. Active customers are capped at 42, with up to two additional response officers, and active floor hazards at 14. Nights repeat in a bounded venue.

## Proof and limits

`node --test public/games/last-call/model.test.mjs` checks seed repeatability, active-guest bounds, scene collisions, calm resolution, care for sleeping guests, incorrect tools, physical escort, unfair ejection, restraints, regular memory and closing routing. `club-preview.jpg` is an actual CUA local browser render.

This pass uses stylized procedural geometry, not photorealism. No paid assets were generated, no existing game source was recovered, and there is no multiplayer. There is no explicit sexual content, gunplay, graphic gore, speech synthesis or ragdoll skeleton solver. Collision-aware escort movement is a spring-like follower, not a full rigid-body engine. Existing local Three.js r152 (MIT) is reused from `../fable-flight/vendor/three.module.js`.

Human comprehension/game-feel review: **NOT_TESTED**. Root browser integration, narrow-layout checks and publication have their own proof boundaries.

## Design record

- Product promise: keep a beautiful but increasingly ridiculous nightclub functioning.
- Player task: observe, intervene, physically escort, clean, and survive a shift.
- Platform: desktop web; keyboard, mouse, optional coarse-pointer controls.
- Emotional direction: warm neon realism cues, dry security humour, physically readable consequences.
- User taste: retain Last Call / Flamingo identity and tools; move beyond the flat 2D board; avoid a checklist/dashboard.
- Visual system: copper, midnight surfaces, warm yellow security controls. Two accents: neon material lighting and jointed character motion.

## Later asset replacement brief

No provider generation succeeded or consumed credits for this game in this pass. Root found insufficient Higgsfield balance and a fal authentication requirement. Preserve a future brief for a detailed original flamingo venue prop, cloth-and-brass security gear and expressive original club guests. Export glTF with licensed provenance, sensible triangle/texture limits and LODs. Replace procedural meshes only after costs, source rights and a browser render comparison are verified. Do not imitate a recognisable celebrity or existing game's character.
