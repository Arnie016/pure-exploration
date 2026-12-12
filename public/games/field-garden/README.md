# Field Garden

Fifty short, interactive high-school physics exhibits in a brass-and-glass museum stage. Each topic has manipulable controls, a live numerical model, a prediction test, a short explanation, optional equation and explicit approximation. A direct drag changes the first control; every control also works with keyboard and touch. A local discovery trail records tested exhibits, not grades.

Entry: `/games/field-garden/index.html`. A `?topic=capacitor` query opens a particular exhibit. The parent universe registers this entry separately. The iframe reserves host HUD gutters; its own menus remain accessible. This app has no build step, account or remote media dependencies. It reuses the repository's existing MIT Three.js module at `../spacetime-lab/vendor/three.module.js`.

## What is implemented

50 distinct models and topic experiments use 20 shared apparatus families: capacitor, charges, circuit, coil, track, falling sphere, spring, ramp, collision, projectile, orbit, pendulum, lever, pressure foot, tank, wave, optics, thermal vessel, gas chamber and atom diagrams. These are conceptual models, not 50 independently sculpted photorealistic scenes. Geometry, visible particle count and most time scales are illustrative. The displayed numbers use the stated equations and SI conversions. The same family is reused only where the apparatus explains the experiment.

The capacitor has both battery-connected fixed-voltage and isolated fixed-charge modes. Disconnecting snapshots the actual charge; later gap, area and dielectric edits conserve that charge. The static field arrows are a field map. Nothing flows through the insulator. A voltage-monitor prop has no simulated energy load. RC decay is tested as a model helper but is not yet exposed as an RC discharge lesson.

The prediction names the actual before/after control values. Changing live controls resets the prediction; changing a probe slider does not silently reuse the default 'double' question. Answers appear only after a prediction is selected and Test prediction is pressed. Motion can be paused and replayed, and starts paused when reduced motion is requested. A WebGL startup error preserves numerical controls and explicitly explains the missing scene.

## Studio layer (Dec 2026)

`studio.js` (pure, tested in `tests/field-garden-studio.test.mjs`), `studio-ui.js` (DOM), `hologram.js` (Three.js plate on the camera) and `studio.css` add ten pieces on top of every exhibit:

1. **Guide me** (G): a 7-step spotlight tour generated from each exhibit's own data.
2. **Hologram** (H): a projected glass plate with the equation and the live result. Remembered per device; off by default under 700 px.
3. **Hologram graph**: the metric swept across the full range of any slider ("Plot against"), with a dot for the current setting and the model's local power law ("near here: F ∝ s⁻²").
4. **Book page** (P): a two-page spread with a drop-cap explanation, the equation, the reading worked with your numbers, and what the model leaves out.
5. **Tweak table**: what doubling each slider does to the result, computed from the live model. ≈ marks a factor that only holds near the current settings.
6. **Experiment bench** (B, R to record): a data table of readings that can be copied as CSV.
7. **Law finder**: finds the one slider that changed between readings, fits ln|y| against ln x, and compares the fitted exponent with the model's local exponent.
8. **Scenarios**: one-tap real setups (Moon/Mars/Earth gravity, water/glass/sapphire, violet/green/red light, metals, isotopes). Every value sits on a slider step; literal values that fall between steps are labelled ≈.
9. **Missions**: a reachable target for the metric within 2%, solved count kept on the device.
10. **Share and path**: `?set=key:value,...` reproduces an exact setup (Share copies it); a "Next on the path" suggestion follows each tested prediction; ←/→ turn pages.

The law finder fits only what was recorded. Curves that are not power laws (lens near focus, resonance, Doppler) are reported as such instead of being forced into an exponent.

## Sources and approximation manifest

The equations are the standard introductory ideal models described in [OpenStax Physics](https://openstax.org/books/physics/pages/1-introduction). Each topic's `assumption` in `topics.js` is the authoritative per-exhibit approximation manifest, shown under Why it works. Source references:

- Electricity: [capacitance](https://openstax.org/books/university-physics-volume-2/pages/8-1-capacitors-and-capacitance), [Coulomb's law](https://openstax.org/books/college-physics-ap-courses/pages/18-4-coulombs-law). Point charges, ideal resistors, ideal batteries, uniform coil field and averaged Faraday voltage.
- Mechanics: [Newton's laws](https://openstax.org/books/university-physics-volume-1/pages/5-introduction), [friction](https://openstax.org/books/university-physics-volume-1/pages/6-2-friction). Constant-force point masses, no projectile drag, 1D impacts and small-angle pendulum. The energy ramp is a sliding point mass, not a rotating solid ball.
- Waves: [speed, frequency and wavelength](https://openstax.org/books/physics/pages/13-2-wave-properties-speed-amplitude-frequency-and-period). Prescribed waves, no room reflections, stationary Doppler observer, linear steady-state resonance and expected wave patterns.
- Optics: [thin lenses](https://openstax.org/books/university-physics-volume-3/pages/2-4-thin-lenses). Ideal ray optics and far-field slit approximations. Virtual images, focal-limit infinity and total internal reflection have explicit states.
- Heat and matter: [OpenStax Physics, chapters 11–12](https://openstax.org/books/physics/pages/1-introduction). Ideal gas, constant-pressure work, no calorimetry heat loss, linear expansion, steady conduction and greybody net radiation.
- Atomic: [OpenStax Physics, chapters 21–22](https://openstax.org/books/physics/pages/1-introduction). One-photon threshold, ensemble radioactive expectation, hydrogen energy levels and mass-energy equivalence. Drawn orbits are explanatory diagrams, not real electron trajectories. No nuclear reaction is simulated.

The motivating balloon social post is `REFERENCE_ONLY`; its model/version/cost claims are not adopted. The interaction loop was also informed by [PhET's research overview](https://phet.colorado.edu/en/research), without claiming this app has PhET's learning evidence.

## Verification and limits

Run from the site root: `node --test tests/field-garden.test.mjs`. Tests cover catalog integrity, SI defaults/probes, fixed V/Q capacitor conservation, RC decay, Coulomb magnitude, circuit scaling, collision conservation, mechanics scaling, friction sign, buoyancy, Snell/TIR, lens infinity, Malus, heat units, photoelectric threshold, half-life and a hydrogen line.

Local CUA checks on 2026-10-02 confirmed the default capacitor scene, prediction gating, 9→9 V connected and 9→18 V isolated after a 3→6 mm gap change, conserved isolated charge, visible projectile/refraction/gas/photoelectric scenes, and a Boyle-law prediction of 124.72→249.43 kPa for 20→10 L. No console errors were observed in those checked scenes. The root integration pass separately checked the embedded desktop and 390 px layout. `cover.jpg` is an actual CUA capture of the apparatus, not generated artwork.

Human comprehension/taste: `NOT_TESTED`. Full topic-by-topic browser interaction remains untested. No claim of curriculum accreditation, device-wide performance, human comprehension or photorealism. The sources support formulas, not the educational effectiveness of this artifact. No paid generation or installation was used.
