/**
 * Homage Hall: other people's projects, kept here with credit.
 *
 * Rules for every entry:
 * - Credit the maker by their X handle and link their post (or profile when the post URL is unknown).
 * - Never rehost their media. Live pieces load from the maker's own URL, X posts load through X's own embed.
 * - `frame:false` when the host is known to refuse embedding (claude.ai artifacts send frame-ancestors 'self').
 * - Notes describe what the maker's post claims; they are not our verification.
 *
 * Seed list: github.com/fengyiqicoder/awesome-fable-5.2 (CC0 1.0), read 9 Dec 2026.
 */
export type HomageCat='game'|'world'|'web'|'film'|'video';
export type HomageEntry={id:string;title:string;maker:string;cat:HomageCat;note:string;play?:string;source?:string;post?:string;frame?:boolean;lead?:boolean};

export const homageCats:{id:HomageCat;label:string}[]=[
 {id:'game',label:'Games'},
 {id:'world',label:'3D worlds'},
 {id:'web',label:'Web & tools'},
 {id:'film',label:'Film & animation'},
 {id:'video',label:'Video demos'},
];

export const SEED_LIST='https://github.com/fengyiqicoder/awesome-fable-5.2';

const x=(handle:string,status?:string)=>status?`https://x.com/${handle}/status/${status}`:`https://x.com/${handle}`;
const art=(id:string)=>`https://claude.ai/artifact/${id}`;

export const homage:HomageEntry[]=[
 // Games
 {id:'uno-com-escada',title:'Uno com Escada',maker:'ViktorKav',cat:'game',note:'A browser card game (the name means “Uno with a ladder”), with its source on GitHub.',play:'https://viktorkav.com.br/apoio/uno-com-escada/fable/',source:'https://github.com/viktorkav/uno-com-escada',post:x('ViktorKav','2122647483281015155')},
 {id:'omw',title:'omw: a castle valley in oil brush strokes',maker:'__morse',cat:'game',note:'A walkable castle valley rendered to look like oil paint.',play:'https://omw-game.kimaki.dev',source:'https://github.com/remorses/castle-valley',post:x('__morse','2122013410309153042')},
 {id:'oil-paint',title:'Oil Paint',maker:'BlendiByl',cat:'game',note:'A hand-painted looking game; the maker describes it as open source.',play:'https://patch.gg/blendi/oil-paint',post:x('BlendiByl','2120341251178594532')},
 {id:'small-magic',title:'Small Magic',maker:'BlendiByl',cat:'game',note:'A small wizard sandbox for casting and messing about.',play:'https://patch.gg/play/blendi/small-magic',post:x('BlendiByl','2121594536153718972')},
 {id:'portals-endless',title:'Portals: Endless Worlds',maker:'emollick',cat:'game',note:'Step through portals into generated worlds, one after another.',play:'https://portals-endless-worlds.netlify.app/',source:'https://github.com/emollick/ai-portals',post:x('emollick','2119918307457577163')},
 {id:'starry-nightrider',title:'Starry Nightrider',maker:'ebbyamir',cat:'game',note:'A browser game; open it and take the ride.',play:'https://starrynightrider.com',post:x('ebbyamir','2120284261089673376')},
 {id:'emberwick',title:'Emberwick',maker:'xikhar',cat:'game',note:'A pixel-art metroidvania demo.',play:'https://xikhar.github.io/emberwick-demo/',post:x('xikhar','2127443467651747840')},
 {id:'what-the-water-keeps',title:'What the Water Keeps',maker:'kevin_t_ngo',cat:'game',note:'A browser game. Best discovered by playing it.',play:'https://what-the-water-keeps.vercel.app/',post:x('kevin_t_ngo','2119868968307695818')},
 {id:'crosstown',title:'CROSSTOWN',maker:'mattshumer_',cat:'game',note:'An early preview of an open-world New York you can drive around.',play:'https://nyc.somethingbig.ai/',post:x('mattshumer_','2120282133503820150')},
 {id:'saltline',title:'Saltline',maker:'felixrieseberg',cat:'game',note:'A first-person shooter built as a Claude artifact.',play:art('BGY1SztrAYcJQHSsnHHGmp'),frame:false,post:x('felixrieseberg','2119925633564463609')},
 {id:'worm-rider',title:'Worm Rider',maker:'AmirMushich',cat:'game',note:'Ride a giant sand worm. Source is on GitHub; there is no hosted play page.',source:'https://github.com/amirmushichge/worm-rider',post:x('AmirMushich','2119937977426338283')},
 // 3D worlds
 {id:'indiranagar',title:'1 km² of Indiranagar',maker:'anshu4321',cat:'world',note:'A square kilometre of a Bengaluru neighbourhood, rebuilt in 3D.',play:'https://indiranagar-live.vercel.app',post:x('anshu4321','2119938067758772403')},
 {id:'vancouver',title:'Vancouver From Above',maker:'tokifyi',cat:'world',note:'Fly over a 3D model of Vancouver.',play:'https://vancouver.webly.site',post:x('tokifyi','2120020272153764172')},
 {id:'pirate-ship',title:'Pirate Ship',maker:'notjazii',cat:'world',note:'A detailed pirate ship scene you can orbit.',play:'https://tests.jazii.dev/',post:x('notjazii','2119905661505122575')},
 {id:'black-hole',title:'One-way Trip to a Black Hole',maker:'ZondarkAI',cat:'world',note:'A cinematic fall toward a black hole.',play:'https://zondark.com',post:x('ZondarkAI','2120106341423571097')},
 {id:'voxel-bottle',title:'Voxel World in a Bottle',maker:'vib3coded',cat:'world',note:'A tiny voxel landscape sealed inside glass.',play:art('9EgZpErM17kH2a9Q3WXW6f'),frame:false,post:x('vib3coded','2120104517282775514')},
 {id:'orca-jelly',title:'Orca Jelly',maker:'vib3coded',cat:'world',note:'A soft, wobbling orca made of jelly.',play:art('2PBXuQAnWDS2NpiPXHNLfL'),frame:false,post:x('vib3coded','2119951060752375827')},
 {id:'snail-hamlet',title:'A Hamlet on a Giant Snail',maker:'L34342Lin',cat:'world',note:'A whole village riding on the back of a snail.',play:art('BCDCNHRTq3y9W4Px3xc4DN'),frame:false,post:x('L34342Lin','2120030246108066195')},
 {id:'pagoda',title:'Wooden Pagoda Transformation',maker:'acupofai',cat:'world',note:'A wooden pagoda that assembles and transforms.',play:art('UqU4w7jSr6pzF2McsbyQjJ'),frame:false,post:x('acupofai','2120119243043995748')},
 {id:'voxel-colosseum',title:'Voxel Colosseum',maker:'aGim_asf',cat:'world',note:'The Colosseum rebuilt in voxels.',play:art('7nmzhxeamcunJbKVK32ptz'),frame:false,post:x('aGim_asf','2119918363799376270')},
 {id:'blender-laptop',title:'Claude App on a Blender laptop',maker:'rileybrown',cat:'world',note:'A modelled laptop whose screen runs the Claude app.',play:art('QGWUAjRrzRzZWGcQzSMLfa'),frame:false,post:x('rileybrown','2119902109709537708')},
 // Web & tools
 {id:'miaai-76',title:'76 single-file HTML pieces',maker:'MiaAI_lab',cat:'web',note:'A gallery of 76 one-file HTML experiments.',play:'https://miaai-lab.github.io/Claude-Fable-5.2-HTML-Files/',post:x('MiaAI_lab','2119930229661503893')},
 {id:'claudia-gallery',title:'Claudia Gallery',maker:'anabology',cat:'web',note:'A gallery website.',play:'https://claudia.gallery',post:x('anabology','2120010995309457643')},
 {id:'robotics-lab',title:'Robotics Lab',maker:'0xMovez',cat:'web',note:'An interactive robotics playground.',play:'https://robotics-lab-app.vercel.app',post:x('0xMovez','2120239217880268919')},
 {id:'typed',title:'Typed',maker:'clairevo',cat:'web',note:'A web page for typing and writing.',play:'https://typed.page/',post:x('clairevo','2119905651359142132')},
 {id:'ribbon-hero',title:'Ribbon Hero',maker:'viktoroddy',cat:'web',note:'A landing-page hero built around a flowing ribbon.',play:'https://motionsites.ai/?prompt=vante-ribbon-hero',post:x('viktoroddy','2119985044542705916')},
 {id:'driftwood',title:'Driftwood (Fable vs Opus)',maker:'AsumaCodes',cat:'web',note:'The same page brief built by two models, side by side.',play:'https://www.asumacodes.xyz/arena/driftwood',post:x('AsumaCodes','2120130668848177432')},
 {id:'history-writing',title:'The History of Writing',maker:'rileybrown',cat:'web',note:'An interactive explainer on the history of writing.',play:'https://v2.video/riley/the-history-of-writing/v1',post:x('rileybrown','2119946022767980985')},
 {id:'demoscene',title:'Demoscene Demo',maker:'ndril',cat:'web',note:'A demoscene-style audiovisual piece.',play:art('4aEy6FtUi7jrm9U7uYgp8K'),frame:false,post:x('ndril','2119899340642894235')},
 {id:'dub-techno',title:'Dub Techno Track + Visualizer',maker:'bartdecrem',cat:'web',note:'A generated dub techno track with its own visualiser.',play:art('Pk6rHPyRwfShT37kiU1sT6'),frame:false,post:x('bartdecrem','2119926997422133417')},
 {id:'bay-drum-kit',title:'Bay Drum Kit',maker:'BretKerr',cat:'web',note:'A playable drum kit.',play:art('9yQkezie4jY3oz2YDLFDiq'),frame:false,post:x('BretKerr','2119995870854988177')},
 {id:'ramayana-tree',title:'Ramayana Family Tree',maker:'chhavsz',cat:'web',note:'An interactive family tree of the Ramayana.',play:art('5ufHvxgvXTf5YgQeTR8TbG'),frame:false,post:x('chhavsz','2119942973958078785')},
 // Film & animation
 {id:'ballpoint',title:'Ballpoint',maker:'camperaigg',cat:'film',note:'An animation drawn as if in ballpoint pen. Source on GitHub.',source:'https://github.com/crossps/ballpoint',post:x('camperaigg','2119777467074580741')},
 {id:'godzilla-nights',title:'Godzilla Nights',maker:'chetaslua',cat:'film',note:'A night-time kaiju animation. Source on GitHub.',source:'https://github.com/ChetasLua/godzilla-nights',post:x('chetaslua','2119981510199808368')},
 {id:'kagami',title:'Kagami',maker:'flxrnc',cat:'film',note:'A short animation. Source on GitHub.',source:'https://github.com/Florencvv/kagami',post:x('flxrnc','2119767052021903831')},
 {id:'one-sweep',title:'One Sweep',maker:'anstapnever',cat:'film',note:'A short animation. Source on GitHub.',source:'https://github.com/anstapnever/one-sweep',post:x('anstapnever','2119772039037014524')},
 {id:'kumiko',title:'Kumiko Launch Film',maker:'sudoaptaj',cat:'film',note:'A product launch film; the motion skill behind it is published.',play:'https://usekumiko.app/',source:'https://github.com/atuljha23/claude-motion-skill',post:x('sudoaptaj','2119937909373460990')},
 // Video demos
 {id:'zeno',title:"A 3D film explaining Zeno's paradox",maker:'anxuanng',cat:'video',note:'Zeno’s paradox, explained as a short 3D film.',post:x('anxuanng','2120088745139638375')},
 {id:'blueprints',title:'2D blueprints turned into 3D walkthroughs',maker:'everestchris6',cat:'video',note:'Floor plans in, walkable 3D rooms out.',post:x('everestchris6','2120175941616128277')},
 {id:'one-voice',title:'Any song from 64 notes of one voice',maker:'aj_dev_smith',cat:'video',note:'Songs rebuilt from 64 recorded notes of a single voice.',post:x('aj_dev_smith','2122538394710687871')},
 {id:'pixel-splats',title:'Pixel-art Gaussian splats',maker:'JungleSilicon',cat:'video',note:'Gaussian splat scenes rendered as pixel art.',post:x('JungleSilicon','2121782359901212987')},
 {id:'agents-computer',title:'Three agents build a computer in 7h41m',maker:'MrTacticalX',cat:'video',note:'Three agents working together for 7h41m to build a computer.',post:x('MrTacticalX','2121082861902070130')},
 {id:'painting-copy',title:'Painting a copy in code',maker:'yohakutoink',cat:'video',note:'A painting recreated stroke by stroke in code.',post:x('yohakutoink','2120824797215310208')},
 // Leads from Arnav's own feed (post URLs still to add)
 {id:'tcell-film',title:'An 8:40 T-cell film from one request',maker:'DeryaTR_',cat:'video',lead:true,note:'Per the post: script, immunology check, cells built in Blender, 12,480 frames rendered, narration and score.',post:x('DeryaTR_')},
 {id:'dumpster-3d',title:'Reference sheet to textured 3D model',maker:'KHvostikk',cat:'video',lead:true,note:'Per the post: a reference image and four-view sheet become a textured 3D model.',post:x('KHvostikk')},
 {id:'street-view',title:'A street scene from a Street View address',maker:'nickvernij',cat:'video',lead:true,note:'Per the post: Street View imagery of an Amsterdam address turned into a generated scene.',post:x('nickvernij')},
 {id:'taste-grid',title:'“Fable 5.2 has taste now”',maker:'viktoroddy',cat:'video',lead:true,note:'Per the post: a grid of landing pages including Berry, Crimson and Lumen.',post:x('viktoroddy')},
];
