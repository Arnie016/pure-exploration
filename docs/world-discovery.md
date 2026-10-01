# World recovery — 30 September 2026

## Promoted: Reef / Memory

Disposition: **BOUNDED_EXPERIMENT**, original project recovered and integrated.

- Original project: `reef-memory`, from OpenCode's **Building insane Codex-inspired project** session.
- The original conversation explicitly described the inspiration as Wildflow's “Google Docs for Coral Reefs.” This is Arnav's original procedural interpretation, not a copy of Wildflow's product, scans, or datasets.
- Entry: `/world/coral-memory`; bundled scene: `/games/coral-memory/index.html?auto=1`.
- Source recovery: `/Users/arnav/Documents/Default Project/reef-memory/{index.html,main.js,styles.css}`. The source was read only. SHA-256 hashes of the three original files are in `public/games/coral-memory/BUILD_ORIGIN.json`.
- The original inline module exactly matched `main.js`; the hub uses the extracted module to avoid maintaining two copies.

### Preserved

Procedural reef, colony selection, six genus tags, colony history, simulated 2019–2026 environmental timeline, visual similarity comparison, night fluorescence, guided tour, notes anchored to colonies, and photo mode.

### Integration changes

- Enter straight into the water; the original opening overlay is skipped in the hub.
- Retain the host's Back, lobby, portal deck, recording and sharing tools.
- Self-host the exact Three.js r160 modules and original typefaces; no CDN, Google Fonts, API key, sign-in, or remote service is required.
- Clearly identify simulated reef data and browser-local notes. Remove named sample notes and third-party station branding. No simulated users or fake community activity.
- Escape all saved note text before rendering. Validate persisted note IDs and values, limit note length/count, and show a truthful storage-failure state.
- Reserve space for the portal deck and keep the station controls usable on smaller viewports. Respect reduced motion.
- Start quiet; the original optional underwater sound remains off until selected.
- Enable canvas capture for the host's recording and annotation library.

### Verification

- `node --check` passed for the adapted main module.
- TypeScript check passed for the whole host app.
- Local note safety checks passed for HTML escaping, prototype keys, bounds, and genus values.
- Browser rendered the original reef inside the host at 1280×720, entered automatically, and kept sound off.
- One host-side MutationObserver error was reported to the root agent for its parallel HUD/capture changes. No reef module exception was observed.
- Full interaction and mobile visual review: delegated to root for the final integrated build. Human acceptance: **NOT_TESTED**.

## Minecraft: not promoted as a browser portal

Disposition: **REFERENCE_ONLY**.

The current Codex chat **Explore Minecraft creation options** points to the native Ashfall 26.3 Ultra Realism profile, with Java/Fabric mods and shader/resource packs. It requires a native Minecraft installation and the player's Minecraft account. No browser build or browser-playable public world was found in this bounded check. The hub does not expose private server addresses, credentials, or native world files.

HOLLOWDEEP exists as a separate browser project, but it was explicitly removed from this universe earlier and has not been silently reintroduced under Minecraft's name.

## Recent OpenCode candidates

A bounded read-only scan of recent parent-session titles found:

- **Dragon Ball Super Tournament multiplayer 3D fighting game** — already represented by Universe Clash. No duplicate card.
- **Fox Adventure UE 5.8 enhancements** — native Unreal work; no verified browser build. REFERENCE_ONLY.
- **godot prototype swing game** — native Godot work; no verified browser build in this pass. REFERENCE_ONLY.
- **Remake Minecraft site upgrades 5-point plan** — HOLLOWDEEP; retain its explicit removal. REFERENCE_ONLY.
- Other recent sessions concerned research, developer tools, native apps or services and did not meet the immersive-browser-world scope.

Only the authentic reef was added in this pass. A title or agent completion message alone was not used as proof of playable quality or public deployment.

## Accessible game sources — 2 October 2026

Read-only discovery used the active GitHub identity `Arnie016`: 180 accessible repositories, including 98 owned by this account. This does not establish access to another account.

| Game | Verified source | Current universe status | Next check |
|---|---|---|---|
| Galevein: Stormflight | https://github.com/Arnie016/dragon-storm-game | Existing portal; remote index blob differs from bundled index | Compare runtime assets and host adaptations before refreshing |
| Fable Flight | https://github.com/Arnie016/flight-simulator-fable5 | Existing portal; remote index blob differs from bundled index | Compare local uncommitted improvements and runtime dependencies |
| Apex Aura – Final Round | `/Users/arnav/Desktop/higgfield/games/apex-aura-final-round/index.html` | Browser entry found; not in portal registry | Render and test core loop; vendor Three.js dependencies |
| Arcade Golf | `/Users/arnav/Desktop/higgfield/games/windrunner-shockwave-run/index.html` | Browser entry title confirmed; not in portal registry | Inspect runtime assets and render controls |
| Beer Hunter | Named in supplied screenshot | Source not found in bounded GitHub/local checks | Owner supplies other account or project link |
| Wall-E exploration RPG | Named in supplied screenshot | Source not found in bounded GitHub/local checks | Owner supplies other account or project link |

Disposition for accessible game source links: **BOUNDED_EXPERIMENT**. Repository differences are not proof of a better build. No newly discovered game has been published, playtested or promoted by this pass. Both Desktop dragon and flight projects have dirty files; preserve their working trees.

Discovery metadata and exact index comparison: task `outputs/proof/github-game-discovery-repos.jsonl` and `outputs/proof/github-game-source-comparison.json`. No private repository content is copied into public assets. Another account's private repositories require that account's authorized access.

### Arcade Golf integration checkpoint

Added `/world/arcade-golf` locally with the authentic canvas game and only its three referenced image assets. The 15-hole course, practice, shifting hazards, earned-coin equipment and local scores are preserved. Added a short controls guide, neutral default player name, text-only saved-name rendering, and embedded HUD spacing for desktop/phone. Desktop drag shot advanced strokes from zero to one. TypeScript and script syntax passed. Full round and human gameplay review remain NOT_TESTED. The observer exception was traced to an anonymous injected browser script with an Electron call frame; the failing code is absent from the game and host source. It is recorded as a browser-layer issue, not a verified game fault. No public deployment in this pass.

### Apex Aura integration checkpoint

Added `/world/apex-aura` with the original solo first-person boxing game, its 3D rival, four animation atlases, five sound effects and surface atlas. Source remains untouched. Runtime PNGs were converted to WebP at quality 95, preserving dimensions and alpha; only referenced assets were copied. The exact Three.js r160 dependencies are self-hosted with their MIT license. The opening clearly requires keyboard and mouse; the host guide starts with Practice.

Local browser evidence: Practice enters Gym Sparring Floor, the round timer advances, movement changes the surface label, a left hook consumes stamina, and Escape opens Pause. Menu returns to the opening. Desktop HUD spacing and phone-width opening were inspected. No missing referenced assets; module syntax and TypeScript pass. Full tournament, successful landed-punch assessment and human gameplay review remain NOT_TESTED. The browser-injected observer exception persists and is recorded separately from game behavior.

Design direction: visitors enter an original boxing arena directly; preserve the game's gold-and-black system and 3D core loop, keep the hub navigation outside the ring HUD, and make Practice the easiest learning route. Screenshots and publication receipts live in the task proof folder.

### Fable Flight refreshed runtime checkpoint

The newer local Trainer has been integrated in the hub working tree. It preserves the six weather scenarios, twenty-lesson curriculum, systems training, flight atlas, cockpit controls, authored landmarks, local reflection and scorecards. Original source is untouched; the prior hub copy is preserved in the task staging folder.

The runtime includes the new modules and referenced models. Ten PCM sounds were encoded as MP3 at 160 kbit/s with matching durations and successful decode checks. Three landing PNGs and two embedded model textures were converted to WebP quality 95; non-image GLB buffer views remain byte-identical. Three.js r152 and its loader remain self-hosted. Fab assets remain incorporated into the game; their source pack is excluded. Attribution is retained.

Hub capture and sound hooks are restored. Camera/settings, rank/coaching, route map and instruments reserve space for hub controls. Automatic voice startup is disabled because this hub has no voice bridge; text coaching remains. The authored world brief works without connecting an Azure Maps provider. No paid provider, microphone or cloud progression is activated.

Publication and complete flight assessment remain separate. The initial storm flight renders locally inside the hub. Full flight, all twenty lessons, and human gameplay assessment remain NOT_TESTED. Source-comparison, asset optimization and audio checks are in the task proof folder.

Phone opening now uses compact flight choices above the hub portal cards. Desktop storm departure and cockpit view were exercised; screenshots saved outside the web checkout. Full takeoff/landing, all lessons and human comprehension remain NOT_TESTED. TypeScript and production build passed.

### Distinct public Galevein release

Recovered Arnie016/galevein-stormflight at e56401e9ddb296a45048554c1adacf499a009dab. This is a distinct 67-file public runtime, not the earlier dragon-storm-game index. It includes Sablewing, authored regions, five story chapters, a practice cove, local duel transport, self-hosted Three.js/Draco and a Poseidon ocean with WebGL fallback. Original third-party notices and license files are retained. The previous hub bundle is backed up in task staging.

The public source opening and Story render were reviewed. Inside the hub, Practice launches, one ring registers, and V changes CHASE to RIDE. The hub capture/sound hooks and HUD spacing are restored; the flight plan is compact at 390x844. A known browser-injected MutationObserver exception remains separate from game source. Full campaign, duel, browser compatibility, sound listening and human gameplay assessment remain NOT_TESTED. No internet multiplayer server was configured. The pirategame repository returns an empty-repository response.
