import type {Project} from './projects';

/** A free, honest starting point for someone who wants to build something like this world in their own Claude Code or Codex session. */
export function starterPrompt(p:Project){
 const kind=p.category==='Understand'?'an interactive browser learning lab':p.category==='Watch'?'a cinematic browser story':'a playable browser game';
 return [
  `Build ${kind} inspired by "${p.title}" from Pure Exploration (an original project by Arnav, @itsArnz).`,
  ``,
  `What it should feel like: ${p.subtitle}`,
  `Theme: ${p.tag.toLowerCase()}.`,
  p.edition?`Scope note from the original: ${p.edition}`:'',
  ``,
  `Work in small, testable steps:`,
  `1. Propose a one-screen vertical slice and the single interaction that makes it worth opening. Wait for my OK.`,
  `2. Build it with plain HTML, CSS and JavaScript (Three.js only if it needs 3D). No paid assets, no external API keys.`,
  `3. Make every number on screen come from the model you wrote, and state its simplifications in a small "Limits" note.`,
  `4. Run it locally, take a screenshot, and list what still feels unfinished before adding anything new.`,
  ``,
  `Make it your own: change the setting, the art direction and the name.`,
 ].filter((line,i,a)=>line!==''||a[i-1]!=='').join('\n');
}

export const starterDisclaimer='A starting point, not a copy. The original took many rounds of back-and-forth, testing and polish. Yours will turn out different, may need more compute or credits, and some 3D models, sounds or fonts may need paid licences. Use at your own risk and respect the licences of anything you add.';

/** Member prompts are listed by name only here; their text is not shipped to the browser. */
export const memberPrompts=(p:Project)=>[
 {title:`The full ${p.title} build brief`,note:'Architecture, file layout and the exact order the original was built in.'},
 {title:'Polish pass prompts',note:'The review prompts used to fix feel, motion and readability.'},
];
