import {projects,type Project,worldHref} from '../projects';
const tactics:Project={id:'tactics-possession',title:'Tactics Possession',subtitle:'Command eight guardians. Step into one of them. Hold the last bridge.',category:'Play',url:'/games/tactics-possession/index.html',art:'signal',tag:'COMMAND & POSSESS · EXPERIMENT',image:'/covers/tactics-possession.png',edition:'Original browser battle using 0 A.D. command code. Keyboard and mouse recommended. This edition runs its own simulation; the full 0 A.D. engine and Minecraft inventory are not connected.'};
const rift:Project={id:'rift',title:'Rift — The Veyra Run',subtitle:'Your EMBERWAKE galactic racer. Fly the jungle moon, brake into tight turns and boost past rival craft.',category:'Play',url:'/games/rift/index.html?release',image:'/games/rift/menu/race.jpg',art:'racer',tag:'GALACTIC RACING · EMBERWAKE',edition:'Local Rift edition from your original project. Choose Play, then Launch. W accelerates; A/D steer; S brakes; Shift boosts; Escape pauses. Original ships and worlds. Friends mode is not verified in this library.'};
export const games=[...projects.filter(p=>p.category==='Play'&&p.url),rift,tactics];
export const featuredIds=['rift','hollow-bloom','galevein','skyline','aeolith'];
export const lanes=[
 {name:'Explore another world',ids:['hollow-bloom','galevein','tides','skyline']},
 {name:'Fast hands. One more round.',ids:['aeolith','universe-clash','apex-aura','arcade-golf','rushwing']},
 {name:'Fly, race and escape',ids:['rift','rushwing','fable-flight','galevein']},
 {name:'Take the controls',ids:['fable-flight','skyline','galevein','last-call']},
 {name:'Command a squad. Become a guardian.',ids:['tactics-possession','universe-clash','aeolith']},
];
export function findGames(query:string,list:Project[]=games){const q=query.trim().toLowerCase();return list.filter(p=>(p.title+' '+p.subtitle+' '+p.tag).toLowerCase().includes(q));}
export function validIds(value:unknown){return Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==='string'&&games.some(p=>p.id===id)))].slice(0,12):[];}
export function gameLink(p:Project){return worldHref(p);}
