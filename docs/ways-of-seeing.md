# Ways of Seeing · first exhibition

Product promise: explore art through space, gesture and comparison rather than a text-heavy catalog.
Primary visitor/task: a curious non-specialist enters a work, tries a looking exercise and distinguishes original from interpretation.
Platform/input: browser, desktop drag/WASD and touch-accessible room navigation; no account.
Emotional direction: quiet theatrical wonder, deep blue architecture, warm brass light.
User taste: immersive Singapore-style museum performances; Van Gogh plus a diverse wider collection; questions of what, when and how art works. Avoid a game HUD or encyclopedia wall.
Visual system: editorial serif titles, quiet sans-serif controls, two accents (spatial depth and responsive light).

## Built
- Three room projections: Van Gogh, Hokusai, Cézanne, with museum-sourced historical images.
- One original AI dreamscape in Van Gogh's room, explicitly selected separately from the original projection.
- Unmodified artwork modals with creator, title, date, medium, attribution and museum links.
- What / When / How lenses. Historical statements sourced; observation prompts framed as interpretation.
- Room travel plus bounded walking/drag look, recenter, bounded ephemeral gesture trails, movement slider, pause and reduced-motion default.
- 45-second visual performance with exit, progress and a return to exploration. No narration/audio claim.
- 100-artist non-ranked shortlist, searchable with accent folding, three actionable open rooms; 97 future entries plainly marked.
- Universe catalog/portal integration, focus mode to prevent overlapping outer HUD.
- No-WebGL image fallback, clear asset failure feedback; dialogs and original views remain usable.

## Limits
Not 100 finished exhibitions. No synchronized multi-user rooms or live AI generation. Mobile walking is via room navigation and drag look; free walking uses keys. Physical mobile performance, WebGL context recovery and human comprehension are NOT_TESTED. Reload restores a lost WebGL context; alternate views remain available. No paid provider endpoint was added.

## Readability review
Copy leads with Enter the exhibition. Atlas distinguishes open rooms from the shortlist. AI image title and provenance are distinct from Van Gogh's name/date. The original view makes the source available without covering the main scene with credits. Agent visual review is not human acceptance; human review NOT_TESTED.

## Next curated expansion
Monet: reflections and perceptual color; af Klint: symbols and scale; Georgette Chen: still life and Singapore; Sher-Gil: gaze and cultural context. Verify image rights and primary-source interpretation before building each room. The 100-person atlas is an editorial starting list, not an objective list of the best artists.

## Tree of Life companion change
The universe map now has small SVG dioramas: grass islands, slow gears and wings, overgrowth/spores around After the Bloom, and a swinging web figure around Skyline. Pointer tilt affects decoration only; labels and navigation remain stationary. Pause tree motion and the system reduced-motion setting stop ambient animation. These belong to the universe, not to the museum interface.

## Verification · 2026-10-03
- TypeScript check and JavaScript syntax pass; three museum data/search tests pass.
- Desktop browser: complete 45-second visual performance returns to exploration; original source view, What/When/How and AI comparison work.
- 390 × 844 responsive browser: all three rooms navigate; Cézanne's How view and controls remain readable without horizontal overflow. Physical phone performance NOT_TESTED.
- Atlas unmatched search shows a recovery hint; open-only filter returns exactly three rooms.
- Museum opens inside the universe in focus mode; its return link reaches the lobby.
- Tree map renders 20 dioramas; zoom and world preview work; pause changes the actual computed animation state to paused.
- Standalone museum error log empty during checks. The outer local universe emitted an unattributed MutationObserver error on navigation; no failure was observed in the tested museum/tree flow. This is not a whole-app clean-console claim.
- Screenshot proof lives in the workspace outputs/proof directory. Human comprehension/visual acceptance: NOT_TESTED.
