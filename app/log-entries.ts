/**
 * The Log: a dated record of what Arnav built with coding agents.
 *
 * Source: his local Codex thread index (titles and timestamps only, read 9 Dec 2026),
 * the dated work folders under ~/Documents/Codex, feature-branch dates in this repo,
 * and the live site. No transcripts, prompts or personal material are included here.
 * Coursework, applications, finance and account work are deliberately left out.
 * Dates are Singapore time. Notes describe the artifacts that exist, not claims of success.
 */

export type Room='worlds'|'science'|'film'|'tools'|'agents'|'launches';
export const rooms:{id:Room;label:string;blurb:string;hue:number}[]=[
 {id:'worlds',label:'Worlds & games',blurb:'Playable places: survival, sport, swinging, sailing, and a lot of portals.',hue:28},
 {id:'science',label:'Science rooms',blurb:'Physics labs, a textbook, and research runs that tried to prove things.',hue:190},
 {id:'film',label:'Film & motion',blurb:'Blender scenes, After Effects studies, trailers and animatics.',hue:330},
 {id:'tools',label:'Tools & apps',blurb:'Mac utilities, plugins and small products built to be used.',hue:96},
 {id:'agents',label:'Agents & loops',blurb:'Hourly builders, playtester loops and research swarms that ran on their own.',hue:262},
 {id:'launches',label:'Launches',blurb:'Hackathons, releases and the moments things went public.',hue:48},
];

export type LogEntry={date:string;title:string;room:Room;note:string;world?:string;proof?:string};

/** Curated milestones. `proof` names the kind of artifact the folder holds. */
export const log:LogEntry[]=[
 {date:'2026-03-22',title:'First Codex threads on this Mac',room:'launches',note:'The thread index starts here. Within a week it was running more than a hundred threads a day.',proof:'thread index'},
 {date:'2026-03-26',title:'Erdős problem 170, first assault',room:'science',note:'A ruler-construction problem attacked by a research swarm. It became the most-threaded project of the spring.',proof:'over 400 threads, Mar to Apr'},
 {date:'2026-03-26',title:'ARC-AGI-3 attempts',room:'science',note:'A lane of agent runs aimed at the ARC-AGI-3 puzzles.',proof:'about 250 threads'},
 {date:'2026-03-27',title:'The skill forge',room:'agents',note:'An hourly loop that wrote and tested agent skills. It became Skills Factory, and the codex-goated-skills folders came out of it.',proof:'209 Skills Factory runs'},
 {date:'2026-03-29',title:'Infinite Swinger',room:'worlds',note:'A swinging game improved by an hourly builder. The ancestor of Skyline Swing.',world:'skyline',proof:'217 automation runs'},
 {date:'2026-04-13',title:'Peak day: 400 threads',room:'agents',note:'The busiest day on record. Parameter golf, FrameCrawler, Minecraft Auto Improve and an AI Blender builder all ran in parallel.',proof:'thread index'},
 {date:'2026-04-01',title:'OpenAI parameter golf',room:'science',note:'An autoresearcher that kept trying to shrink a model under a size limit.',proof:'45 automation runs'},
 {date:'2026-04-09',title:'FrameCrawler',room:'tools',note:'A frame-by-frame capture and asset pipeline. It came back in October with an Azure workbench.',proof:'over 400 threads'},
 {date:'2026-03-22',title:'A Minecraft server',room:'worlds',note:'The very first project folder. From 13 Apr an agent improved it on a schedule.',proof:'46 automation runs'},
 {date:'2026-05-17',title:'Epic Trailer Generator',room:'film',note:'An hourly loop that cut game trailers. Salvage Kingdom got a Remotion edit the same month.',proof:'88 automation runs'},
 {date:'2026-06-18',title:'Quiet month, one big studio',room:'tools',note:'June dropped to about 470 threads, most of them in a single market-data studio.',proof:'thread index'},
 {date:'2026-07-17',title:'Build Week',room:'agents',note:'Six hourly builders started on one day: NorthStar, Rocket Agent Lab, Discord Agent Army, FrameCrawler, Light Years and TokenBar.',proof:'thread index'},
 {date:'2026-07-22',title:'Fable Flight',room:'worlds',note:'A flight game with its own local builder and a community-feedback scout.',world:'fable-flight',proof:'automation runs'},
 {date:'2026-06-16',title:'Higgsfield video lane',room:'film',note:'A run of AI video work that became the house film pipeline.',proof:'over 250 threads'},
 {date:'2026-05-08',title:'Tides of Infamy, first loop',room:'worlds',note:'A pirate game started as an hourly production loop.',world:'tides',proof:'automation runs'},
 {date:'2026-08-01',title:'Erdős 170 research lab',room:'science',note:'The proof attempt moved into a dated lab with Lean probes, a shape theorem write-up and checkpoints.',proof:'Lean file, theorem notes'},
 {date:'2026-08-20',title:'CanSat 2027 mission control',room:'tools',note:'A ground-station interface for a student satellite, built in two versions with a research brief behind it.',proof:'two interface builds'},
 {date:'2026-08-22',title:'TokenBar launch video',room:'film',note:'Motion graphics, a poster and a launch video for a Mac menu-bar token meter.',proof:'mp4, poster, manifest'},
 {date:'2026-08-26',title:'Aeolith: Meridian Clash',room:'worlds',note:'A multiplayer feasibility study, then a playable build with illuminated supertrees.',world:'aeolith',proof:'feasibility memo, build'},
 {date:'2026-08-27',title:'Hollowdeep',room:'worlds',note:'A cave game taken through six level revisions with day and night passes.',proof:'level captures v1 to v6'},
 {date:'2026-08-29',title:'Night Bloom: Singapore Living Atlas',room:'film',note:'A visual atlas deck of the city at night, with a source bundle.',proof:'deck, contact sheet'},
 {date:'2026-08-30',title:'Quiet Suite',room:'tools',note:'A family of small Mac apps: PeerBar, Stow, Spare and Runway, with a founding-beta site.',proof:'apps, site, beta zip'},
 {date:'2026-09-03',title:'Prooflane at a Sites hackathon',room:'launches',note:'A hackathon entry built on the day in Singapore.',proof:'project folder'},
 {date:'2026-09-05',title:'Stillroom and Witness House',room:'worlds',note:'Two quiet 3D rooms, each packaged as a reusable kit.',proof:'3D kit zips'},
 {date:'2026-09-06',title:'Interaction Lab',room:'tools',note:'A page of interaction experiments tested at phone, tablet and desktop widths.',proof:'site, captures'},
 {date:'2026-09-12',title:'Ingenium and Afterlight',room:'film',note:'Blender scenes in a series: four Ingenium variants, Afterlight, Ashen Crown and an atlas of embers.',proof:'.blend sources, preview'},
 {date:'2026-09-13',title:'BattleBars Expo',room:'tools',note:'A mobile app with architecture notes and a source manifest.',proof:'Expo source, captures'},
 {date:'2026-09-21',title:'Tides of Infamy goes coastal',room:'worlds',note:'An island, naval and audio pass on the pirate world, with a release note on 27 Sep.',world:'tides',proof:'Blender kit, audio audit'},
 {date:'2026-09-25',title:'Biohub 3D cell tracking',room:'science',note:'A Kaggle competition entry with compute proofs and a verified result file.',proof:'submission log'},
 {date:'2026-09-26',title:'Starkeeper and Lantern Canopy',room:'film',note:'An After Effects motion study, and an original Fortnite nature-island kit.',proof:'.aep, mp4, kit'},
 {date:'2026-09-27',title:'After the Bloom',room:'worlds',note:'A survival build that started as a Minecraft route and grew its own controls and crafting.',world:'hollow-bloom',proof:'control captures'},
 {date:'2026-09-29',title:'Pure Exploration begins',room:'launches',note:'A model was asked to make something worth exploring. That folder is still the live site’s code.',proof:'the site you are on'},
 {date:'2026-09-29',title:'Citadel Clash animatic',room:'film',note:'A concept animatic with a scene breakdown.',proof:'mp4'},
 {date:'2026-09-30',title:'Airport assets on the marketplaces',room:'tools',note:'A catalogue of airport scenes prepared and published as 3D asset packs.',world:'airport',proof:'published captures'},
 {date:'2026-10-02',title:'Campaign Desk',room:'film',note:'Short ad campaigns produced with Higgsfield, including one for BitePDF.',proof:'storyboard, mp4'},
 {date:'2026-10-07',title:'A research frontier',room:'science',note:'Thirty numbered hypotheses on clocks, chirality and catalysis, each with its own folder.',proof:'research notes'},
 {date:'2026-10-08',title:'Emberwake',room:'worlds',note:'A game packaged three ways: an itch build, a workshop build and an Azure-hosted copy.',proof:'playable zips'},
 {date:'2026-10-10',title:'iTOP and the desktop pets',room:'tools',note:'A Swift activity monitor, plus PetKit and SnackDog living on the desktop.',proof:'.app builds'},
 {date:'2026-10-19',title:'Physics Studio and ToK Studio',room:'tools',note:'Two education plugins packaged and versioned to 0.2.3 and 0.1.3.',proof:'plugin zips'},
 {date:'2026-10-20',title:'Support page and a philosophy site',room:'launches',note:'The first Pure Exploration support release, and a Theory of Knowledge atelier site.',proof:'release, captures'},
 {date:'2026-10-21',title:'Wild Adventure book',room:'film',note:'An activity book with A+ pages and a trailer brief.',proof:'spreads, previews'},
 {date:'2026-10-22',title:'Crafter reward experiments',room:'science',note:'Reinforcement-learning runs on Crafter: reward ablations and a model reproduction.',proof:'four run folders'},
 {date:'2026-10-23',title:'Watershed Atlas v3',room:'science',note:'A river world, archived as its third release.',proof:'release archive'},
 {date:'2026-10-23',title:'Orbital Observatory',room:'film',note:'A Blender observatory, the start of a week of scene studies.',proof:'.blend, render'},
 {date:'2026-10-24',title:'Celestial whale and the heron',room:'film',note:'A sky whale exported to GLB, a celestial ray prop and a heron gallery study.',proof:'.glb, frames'},
 {date:'2026-10-24',title:'Genex game loop',room:'agents',note:'Builder, playtester and judge agents made games on Genex. 122 threads that day.',proof:'534 agent threads'},
 {date:'2026-10-24',title:'Arcade Golf on Genex',room:'worlds',note:'Ported and published alongside After the Bloom.',world:'arcade-golf',proof:'published captures'},
 {date:'2026-10-25',title:'Three labs in one day',room:'science',note:'Collision Chamber, Listen to Spacetime and Inside a Training Run branched on the same morning.',world:'particle-chamber',proof:'feature branches'},
 {date:'2026-10-27',title:'The Universe in the Margins',room:'science',note:'A physics reading companion book with equation checks.',proof:'book preview, source'},
 {date:'2026-11-01',title:'Attention Observatory',room:'science',note:'Walk through a transformer head.',world:'attention-observatory',proof:'feature branch'},
 {date:'2026-11-03',title:'Local model probe',room:'agents',note:'A report on what small local models could do on this Mac.',proof:'report, results'},
 {date:'2026-11-06',title:'Security LoRA',room:'science',note:'A fine-tuning pilot with baseline and adapted results.',proof:'adapter, results'},
 {date:'2026-11-07',title:'Genex weekend',room:'worlds',note:'Jetstream World Courier, Neon Undertow and Rubber Duck Adventure shipped from the loop.',world:'genex-jetstream-world-courier',proof:'published games'},
 {date:'2026-11-08',title:'Radio Sky',room:'science',note:'A four-receiver radio telescope you can build.',world:'radio-sky',proof:'feature branch'},
 {date:'2026-11-15',title:'Neutrino Oscillation Atlas',room:'science',note:'Send a particle a thousand kilometres and watch it change flavour.',world:'neutrino',proof:'feature branch'},
 {date:'2026-11-15',title:'Driving Unreal 5.8',room:'agents',note:'Computer-use sessions that opened and operated Unreal Engine.',proof:'recovery check'},
 {date:'2026-11-22',title:'Three-Body Chaos Lab',room:'science',note:'Twin gravitational universes side by side.',world:'orbital-chaos',proof:'feature branch'},
 {date:'2026-11-25',title:'Cellarium',room:'science',note:'Molecular droplets forming inside a cell, as an interactive page.',proof:'source, preview'},
 {date:'2026-11-29',title:'Reaction Garden',room:'science',note:'Paint two chemicals and grow Turing spots.',world:'reaction-garden',proof:'feature branch'},
 {date:'2026-12-06',title:'Invisible Mass',room:'science',note:'Move a galaxy behind a dark lens.',world:'invisible-mass',proof:'feature branch'},
 {date:'2026-12-09',title:'arnz.dev is live',room:'launches',note:'The garden, thirty worlds and the shop on one domain.',proof:'live site'},
];

/** Automations that ran on their own, with run counts from the thread index. Finance, inbox and coursework lanes withheld. */
export const nightShift:{name:string;runs:number;room:Room}[]=[
 {name:'Infinite Swinger, hourly',runs:217,room:'worlds'},
 {name:'Skills Factory, hourly',runs:209,room:'agents'},
 {name:'Hourly Auto-Research',runs:118,room:'science'},
 {name:'UREX research + Overleaf, hourly',runs:112,room:'science'},
 {name:'Epic Trailer Generator',runs:88,room:'film'},
 {name:'Rocket Agent Lab, hourly builder',runs:78,room:'agents'},
 {name:'TokenBar builder',runs:71,room:'tools'},
 {name:'HeartField Vision cardiac upgrade',runs:69,room:'science'},
 {name:'NorthStar ChatGPT App builder',runs:67,room:'tools'},
 {name:'Tidal Crown Blender waterpark polish',runs:66,room:'film'},
 {name:'FrameCrawler proof loop',runs:65,room:'tools'},
 {name:'Discord Agent Army builder',runs:63,room:'agents'},
 {name:'Light Years lesson builder',runs:59,room:'science'},
 {name:'Aging dataset builder',runs:58,room:'science'},
 {name:'Language Evolution Engine',runs:57,room:'science'},
 {name:'Minecraft Auto Improve',runs:46,room:'worlds'},
 {name:'Parameter golf autoresearcher',runs:45,room:'science'},
];

export const logStats={
 threads:12667, userThreads:10571, subagents:2096, automationRuns:5308, handThreads:4654, genexAgents:534, voiceHandoffs:75,
 first:'2026-03-22', last:'2026-12-09', datedFolders:96,
};

/** Threads started per day (Singapore time), from the local thread index. Sub-agent threads excluded. */
export const perDay:Record<string,number>={"2026-03-22":14,"2026-03-23":5,"2026-03-24":15,"2026-03-25":13,"2026-03-26":53,"2026-03-27":24,"2026-03-28":119,"2026-03-29":168,"2026-03-30":92,"2026-03-31":116,"2026-04-01":133,"2026-04-02":212,"2026-04-03":201,"2026-04-04":89,"2026-04-05":100,"2026-04-06":108,"2026-04-07":193,"2026-04-08":132,"2026-04-09":71,"2026-04-10":89,"2026-04-11":92,"2026-04-12":131,"2026-04-13":400,"2026-04-14":263,"2026-04-15":168,"2026-04-16":292,"2026-04-17":175,"2026-04-18":77,"2026-04-19":104,"2026-04-20":152,"2026-04-21":102,"2026-04-22":265,"2026-04-23":274,"2026-04-24":269,"2026-04-25":218,"2026-04-26":187,"2026-04-27":183,"2026-04-28":190,"2026-04-29":199,"2026-04-30":172,"2026-05-01":140,"2026-05-02":75,"2026-05-03":41,"2026-05-04":3,"2026-05-05":19,"2026-05-06":59,"2026-05-07":176,"2026-05-08":112,"2026-05-09":98,"2026-05-10":114,"2026-05-11":2,"2026-05-12":71,"2026-05-13":106,"2026-05-14":48,"2026-05-15":1,"2026-05-16":1,"2026-05-17":82,"2026-05-18":127,"2026-05-19":11,"2026-05-20":84,"2026-05-21":229,"2026-05-22":35,"2026-05-23":10,"2026-05-24":56,"2026-05-25":76,"2026-05-26":86,"2026-05-27":16,"2026-05-28":5,"2026-05-29":8,"2026-05-30":1,"2026-05-31":57,"2026-06-01":42,"2026-06-02":14,"2026-06-03":2,"2026-06-05":3,"2026-06-06":3,"2026-06-07":6,"2026-06-08":4,"2026-06-09":9,"2026-06-10":5,"2026-06-11":3,"2026-06-12":23,"2026-06-13":30,"2026-06-14":32,"2026-06-15":32,"2026-06-16":27,"2026-06-17":21,"2026-06-18":71,"2026-06-19":69,"2026-06-20":37,"2026-06-21":10,"2026-06-22":5,"2026-06-23":3,"2026-06-24":22,"2026-06-25":4,"2026-06-27":1,"2026-06-30":2,"2026-07-01":4,"2026-07-02":11,"2026-07-03":8,"2026-07-04":5,"2026-07-05":6,"2026-07-06":6,"2026-07-07":6,"2026-07-08":8,"2026-07-09":10,"2026-07-10":7,"2026-07-11":2,"2026-07-12":1,"2026-07-13":8,"2026-07-14":9,"2026-07-15":8,"2026-07-16":7,"2026-07-17":52,"2026-07-18":102,"2026-07-19":108,"2026-07-20":74,"2026-07-21":132,"2026-07-22":64,"2026-07-23":58,"2026-07-24":80,"2026-07-25":96,"2026-07-26":56,"2026-07-27":3,"2026-07-28":1,"2026-07-29":9,"2026-07-30":3,"2026-07-31":4,"2026-08-01":7,"2026-08-02":9,"2026-08-03":13,"2026-08-04":2,"2026-08-05":3,"2026-08-06":2,"2026-08-07":3,"2026-08-08":2,"2026-08-09":9,"2026-08-10":7,"2026-08-11":2,"2026-08-12":24,"2026-08-13":12,"2026-08-14":4,"2026-08-15":4,"2026-08-16":4,"2026-08-17":4,"2026-08-18":3,"2026-08-19":4,"2026-08-20":7,"2026-08-21":9,"2026-08-22":10,"2026-08-23":4,"2026-08-24":5,"2026-08-25":5,"2026-08-26":9,"2026-08-27":2,"2026-08-28":4,"2026-08-29":1,"2026-08-30":6,"2026-08-31":2,"2026-09-01":2,"2026-09-02":2,"2026-09-03":1,"2026-09-04":1,"2026-09-05":5,"2026-09-06":7,"2026-09-07":2,"2026-09-08":2,"2026-09-09":7,"2026-09-10":6,"2026-09-11":2,"2026-09-12":4,"2026-09-13":13,"2026-09-14":2,"2026-09-15":1,"2026-09-16":2,"2026-09-17":1,"2026-09-18":2,"2026-09-19":13,"2026-09-20":6,"2026-09-21":14,"2026-09-22":2,"2026-09-23":1,"2026-09-24":2,"2026-09-25":11,"2026-09-26":6,"2026-09-27":13,"2026-09-28":9,"2026-09-29":13,"2026-09-30":12,"2026-10-01":4,"2026-10-02":7,"2026-10-03":2,"2026-10-04":4,"2026-10-05":6,"2026-10-06":4,"2026-10-07":5,"2026-10-08":8,"2026-10-09":5,"2026-10-10":5,"2026-10-11":3,"2026-10-12":3,"2026-10-13":1,"2026-10-14":3,"2026-10-15":9,"2026-10-16":6,"2026-10-17":3,"2026-10-18":1,"2026-10-19":5,"2026-10-20":11,"2026-10-21":10,"2026-10-22":9,"2026-10-23":15,"2026-10-24":122,"2026-10-25":55,"2026-10-26":7,"2026-10-27":30,"2026-10-28":90,"2026-10-29":39,"2026-10-30":21,"2026-10-31":7,"2026-11-01":5,"2026-11-02":17,"2026-11-03":105,"2026-11-04":8,"2026-11-05":26,"2026-11-06":58,"2026-11-07":73,"2026-11-08":11,"2026-11-09":11,"2026-11-10":3,"2026-11-11":7,"2026-11-12":9,"2026-11-14":20,"2026-11-15":21,"2026-11-16":14,"2026-11-17":8,"2026-11-18":8,"2026-11-19":7,"2026-11-20":1,"2026-11-21":7,"2026-11-22":19,"2026-11-23":5,"2026-11-24":2,"2026-11-25":5,"2026-11-26":5,"2026-11-27":2,"2026-11-28":4,"2026-11-29":1,"2026-11-30":4,"2026-12-03":7,"2026-12-04":5,"2026-12-07":3,"2026-12-08":1,"2026-12-09":6};

/** Eras read off the daily curve. */
export const eras:{from:string;to:string;name:string;line:string}[]=[
 {from:'2026-03-22',to:'2026-05-31',name:'The swarm',line:'Hourly automations everywhere. Most of the year’s threads happened in these ten weeks.'},
 {from:'2026-06-01',to:'2026-07-16',name:'The lull',line:'Fewer, longer threads. One studio held most of the attention.'},
 {from:'2026-07-17',to:'2026-07-31',name:'Build Week',line:'A burst of hourly builders, each with one product to push forward.'},
 {from:'2026-08-01',to:'2026-09-28',name:'One folder a day',line:'Every task got its own dated folder. Apps, kits, decks and games piled up.'},
 {from:'2026-09-29',to:'2026-11-07',name:'Worlds',line:'Pure Exploration started, then an agent loop began shipping games by the dozen.'},
 {from:'2026-11-08',to:'2026-12-09',name:'Labs and launch',line:'A physics lab most weeks, then the domain went live.'},
];
