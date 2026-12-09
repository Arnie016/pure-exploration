'use client';
import {useEffect,useId,useRef,useState,type CSSProperties} from 'react';
import {ArrowUpRight,Check,Cloud,Orbit,Shuffle,Plus,Minus,Maximize,X,Pause,Play} from 'lucide-react';
import {projects,worldHref,isChapter,type Project} from '../projects';
import {workshopProjects,type WorkshopProject} from '../workshop-projects';
import {track,type Pulse} from '../activity';
import {achievements,addProgress,emptyProgress,mergeVisited,readProgress,PROGRESS_KEY,type ExplorationProgress,type ProgressEvent} from '../achievement-model';
import {ProjectArt} from './collection';
import './exploration-tree.css';
import {CinemaPreview} from './world-cinema';
import {StarterPrompt,EnterLink} from './world-briefing';
const eligible=projects.filter(p=>p.featured!==false&&p.url&&p.category!=='Tools').map(p=>p.id);
const readTrail=()=>readProgress(JSON.parse(localStorage.getItem(PROGRESS_KEY)||'null'),eligible);
function useExplorationTrail(pulse:Pulse|null){
 const [progress,setProgress]=useState<ExplorationProgress|null>(null),[readFailed,setReadFailed]=useState(false),live=useRef(emptyProgress());
 useEffect(()=>{
  const apply=(next:ExplorationProgress)=>{live.current=next;setProgress(next);};
  const read=()=>{try{apply(readTrail());setReadFailed(false);}catch{apply(live.current);setReadFailed(true);}};
  read();
  const changed=(e:Event)=>{const data=(e as CustomEvent<ProgressEvent>).detail;if(!data)return;const result=addProgress(live.current,data,eligible);if(result.progress!==live.current)apply(result.progress);};
  const merge=(e:Event)=>{const data=(e as CustomEvent<{visited?:string[]}>).detail;if(Array.isArray(data?.visited))apply(mergeVisited(live.current,data.visited,eligible));};
  const erase=()=>apply(emptyProgress()),storage=(e:StorageEvent)=>{if(e.key===PROGRESS_KEY||e.key===null)read();};
  window.addEventListener('pe-progress',changed);window.addEventListener('pe-journey-sync',merge);window.addEventListener('pe-forget-progress',erase);window.addEventListener('storage',storage);
  return()=>{window.removeEventListener('pe-progress',changed);window.removeEventListener('pe-journey-sync',merge);window.removeEventListener('pe-forget-progress',erase);window.removeEventListener('storage',storage);};
 },[]);
 useEffect(()=>{if(!pulse)return;const next=mergeVisited(live.current,pulse.journey.filter(j=>j.visits>0).map(j=>j.project),eligible);live.current=next;setProgress(next);},[pulse]);
 return{progress,readFailed};
}
// Decorative dioramas stay separate from the stationary label and hit target.
function WorldDiorama({world}:{world:Project}){
 const overgrown=world.id==='hollow-bloom',web=world.id==='skyline';
 return <svg className={`map-diorama ${overgrown?'is-overgrown':web?'is-webbed':'is-clockwork'}`} viewBox="0 0 180 160" aria-hidden="true" focusable="false">
  <defs><linearGradient id={`island-${world.id}`} x2="0" y2="1"><stop stopColor={overgrown?'#5e8461':'#947447'}/><stop offset="1" stopColor="#29291f"/></linearGradient></defs>
  <ellipse className="island-shadow" cx="90" cy="139" rx="63" ry="10" fill="#05080688"/>
  <path d="M25 104 55 91 124 91 158 109 134 127 82 136 45 124Z" fill={`url(#island-${world.id})`} stroke="#b69d6570"/>
  <path d="m25 104 58 13 75-8-35-17-65 1Z" fill={overgrown?'#536a43':'#697255'} stroke="#c3b57c70"/>
  <g className="diorama-grass" fill="none" stroke={overgrown?'#b2ca79':'#a9b77d'} strokeWidth="2"><path d="m41 108-6-18 12 15-2-23 11 26m62 7 5-25 5 22 9-29 0 26m-67 3-3-15 10 13 1-23 7 25"/></g>
  {overgrown?<><g className="diorama-vines" fill="none" stroke="#9cab71" strokeWidth="2"><path d="M32 99Q5 69 30 46T32 16M143 112q24-21 8-41t6-37"/><path d="m27 53-13-8 8 18m127-8 14-6-9 17"/></g><g className="diorama-fronds" fill="#c3a786" stroke="#725846"><path d="M38 100V66m-12 4q12-17 24 0Zm112 27V78m-12 3q12-16 24 0Z"/></g><circle className="diorama-spore" cx="27" cy="50" r="2" fill="#e4cd92"/><circle className="diorama-spore second" cx="153" cy="72" r="2" fill="#e4cd92"/></>:web?<><path className="diorama-web" d="M137 8Q112 39 149 83M137 8l-23 25m23-25 23 26m-38-10q15 14 29 0m-37 9q23 19 46 1" fill="none" stroke="#e2e5d9" strokeWidth="1.3"/><g className="diorama-swing"><path d="m141 66 8 18-2 20m1-19-12 7m13-7 10 6m-12 13-8 9m8-9 10 7" stroke="#ddada1" strokeWidth="4" strokeLinecap="round" fill="none"/><circle cx="141" cy="63" r="5" fill="#eacc9b"/></g></>:<><g className="diorama-gear" fill="none" stroke="#dabd7f" strokeWidth="3"><circle cx="142" cy="83" r="14"/><circle cx="142" cy="83" r="5"/><path d="M142 63v10m0 20v10m-20-20h10m20 0h10m-34-14 7 7m14 14 7 7m-28 0 7-7m14-14 7-7"/></g><path className="diorama-wing" d="M27 76Q2 45 18 29q29 11 20 46Z" fill="#a0b8a455" stroke="#d4c393"/></>}
 </svg>;
}
// The tree is a place to explore: each topic owns a sector around the centre, and hovering any part of a sector lights the whole region.
const MAP_WIDTH=3400,MAP_HEIGHT=2700,ROOT={x:1700,y:1350};
type Region={id:string;label:string;symbol:string;hue:string;blurb:string;worlds:Project[];chapters:Project[];workshop:WorkshopProject[]};
const AI_IDS=new Set(['gpu-training','attention-observatory']);
function buildRegions(all:Project[]):Region[]{
 const shown=all.filter(p=>p.featured!==false&&p.category!=='Tools');
 const science=shown.filter(p=>p.category==='Understand'&&!AI_IDS.has(p.id));
 const w=(b:WorkshopProject['branch'])=>workshopProjects.filter(x=>x.branch===b);
 return [
  {id:'games',label:'Games & adventures',symbol:'◈',hue:'#e0a63b',blurb:'Take the controls.',worlds:shown.filter(p=>p.category==='Play'&&!p.collection),chapters:[],workshop:[]},
  {id:'arcade',label:'Genex arcade',symbol:'✦',hue:'#e46d4a',blurb:'Quick browser games from Genex.',worlds:shown.filter(p=>p.collection==='genex'),chapters:[],workshop:[]},
  {id:'science',label:'Science & experiments',symbol:'✧',hue:'#5fc7b8',blurb:'The physics textbook and hands-on labs.',worlds:science.filter(p=>!isChapter(p.id)),chapters:science.filter(p=>isChapter(p.id)),workshop:[]},
  {id:'ai',label:'AI experiments & training',symbol:'∿',hue:'#7d8cff',blurb:'Training runs, attention, and research notebooks.',worlds:shown.filter(p=>AI_IDS.has(p.id)),chapters:[],workshop:w('research')},
  {id:'agents',label:'Agent tools & skills',symbol:'⌘',hue:'#56b97a',blurb:'Skills, prompts and menu-bar tools for coding agents.',worlds:[],chapters:[],workshop:w('agents')},
  {id:'hackathons',label:'Hackathon builds',symbol:'⚑',hue:'#3fb2c9',blurb:'Time-boxed builds.',worlds:[],chapters:[],workshop:w('hackathons')},
  {id:'stories',label:'Films, stories & spatial',symbol:'☾',hue:'#c46fd8',blurb:'Stories to step into, and Vision Pro lessons.',worlds:shown.filter(p=>p.category==='Watch'),chapters:[],workshop:w('spatial')},
 ].filter(r=>r.worlds.length+r.workshop.length>0);
}
type Placed={region:number;point:Point;world?:Project;chapter?:Project;workshop?:WorkshopProject};
// Sector layout: a region's angular share grows with its size; items fill concentric arcs inside it.
function layout(regions:Region[]){
 const weight=(r:Region)=>4+r.worlds.length*1.6+r.chapters.length*.7+r.workshop.length,total=regions.reduce((s,r)=>s+weight(r),0);
 let angle=-Math.PI/2;const placed:Placed[]=[],branches:Point[]=[],textbook:Record<number,Point>={};
 regions.forEach((r,ri)=>{
  const span=Math.PI*2*weight(r)/total,start=angle+span*.08,end=angle+span*.92,mid=angle+span/2;angle+=span;
  const at=(radius:number,a:number)=>({x:ROOT.x+Math.cos(a)*radius,y:ROOT.y+Math.sin(a)*radius*.78});
  branches.push(at(440,mid));
  const items:Omit<Placed,'region'|'point'>[]=[...r.worlds.map(world=>({world})),...r.workshop.map(workshop=>({workshop}))];
  let ring=0,i=0;
  while(i<items.length){const radius=720+ring*290,gap=items[i].world?250:200,fit=Math.max(1,Math.floor((end-start)*radius/gap)),n=Math.min(fit,items.length-i);
   for(let k=0;k<n;k++){const a=n===1?mid:start+(end-start)*(k+.5)/n+(ring%2?(end-start)/n*.25:0);placed.push({region:ri,point:at(radius,a),...items[i]});if(items[i].world?.id==='field-garden')textbook[ri]=at(radius,a);i++;}ring++;}
  // Physics chapters orbit the textbook they belong to.
  const book=textbook[ri];if(book)r.chapters.forEach((chapter,k)=>{const a=k/r.chapters.length*Math.PI*2;placed.push({region:ri,chapter,point:{x:book.x+Math.cos(a)*215,y:book.y+Math.sin(a)*175}});});
 });
 return{placed,branches};
}
function hullPath(points:Point[]){
 const pts=[...points].sort((a,b)=>a.x-b.x||a.y-b.y);if(pts.length<3)return pts.map((p,i)=>`${i?'L':'M'} ${p.x} ${p.y}`).join(' ')+' Z';
 const cross=(o:Point,a:Point,b:Point)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x),lower:Point[]=[],upper:Point[]=[];
 for(const p of pts){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],p)<=0)lower.pop();lower.push(p);}
 for(const p of pts.reverse()){while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],p)<=0)upper.pop();upper.push(p);}
 const h=[...lower.slice(0,-1),...upper.slice(0,-1)];return h.map((p,i)=>`${i?'L':'M'} ${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join(' ')+' Z';
}
type Point={x:number;y:number};
// Each child starts after its parent has finished opening.
const opening={root:0,trunk:450,branch:1050,twig:1400,leaf:1950};
const revealStyle=(delay:number)=>({'--unfold-delay':`${delay}ms`} as CSSProperties);
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function ExplorationTree({worlds,pulse,current,onOpenAchievements}:{worlds:Project[];pulse:Pulse|null;current:string;onOpenAchievements:()=>void}){
 const {progress,readFailed}=useExplorationTrail(pulse),[selected,setSelected]=useState<Project|null>(null),[hovered,setHovered]=useState<Project|null>(null),id=useId(),viewport=useRef<HTMLDivElement>(null);
 const [motionPaused,setMotionPaused]=useState(false),[openingFinished,setOpeningFinished]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setOpeningFinished(true),3300);return()=>clearTimeout(timer);},[]);
 const [camera,setCamera]=useState({x:0,y:0,zoom:.7}),[size,setSize]=useState({width:0,height:0}),[dragging,setDragging]=useState(false);
 const pointers=useRef(new Map<number,Point>()),gesture=useRef<{point:Point;distance:number}|null>(null),buttons=useRef(new Map<string,HTMLButtonElement>());
 const originPress=useRef<{pointerId:number;point:Point;moved:boolean}|null>(null);
 const badges=progress?achievements(progress,eligible):[],visited=new Set(progress?.visit||[]),earned=badges.filter(b=>b.award).length;
 const visible=new Set(worlds.map(world=>world.id));
 // The public catalogue contains connected, free worlds. Paid access is not inferred from a local trail.
 const randomWorlds=worlds.filter(world=>world.featured!==false&&world.url&&world.category!=='Tools'&&world.kind!=='showcase');
 const otherWorlds=randomWorlds.filter(world=>world.id!==current),randomChoices=otherWorlds.length?otherWorlds:randomWorlds;
 const rememberOriginMove=(e:React.PointerEvent)=>{const press=originPress.current;if(press?.pointerId===e.pointerId&&Math.hypot(e.clientX-press.point.x,e.clientY-press.point.y)>8)press.moved=true;};
 const surprise=()=>{const world=randomChoices[Math.floor(Math.random()*randomChoices.length)];if(!world)return;track('project_open',world.id);window.location.assign(worldHref(world));};
 const regions=buildRegions(projects),{placed,branches:branchPoints}=layout(regions);
 const nodes=placed.filter(n=>n.world&&visible.has(n.world.id)).map(n=>({world:n.world!,branch:n.region,point:n.point}));
 const [regionHover,setRegionHover]=useState<number|null>(null);
 const activeRegion=regionHover??(hovered?placed.find(n=>n.world?.id===hovered.id||n.chapter?.id===hovered.id)?.region:undefined)??null;
 const fit=(width=size.width,height=size.height)=>{const zoom=clamp(Math.min(width/MAP_WIDTH,(height-110)/MAP_HEIGHT),.16,1);setCamera({x:(width-MAP_WIDTH*zoom)/2,y:(height-MAP_HEIGHT*zoom)/2,zoom});};
 useEffect(()=>{const el=viewport.current;if(!el)return;const observer=new ResizeObserver(entries=>{const {width,height}=entries[0].contentRect;setSize({width,height});const zoom=width<650?.54:clamp(Math.min(width/MAP_WIDTH,(height-110)/MAP_HEIGHT),.16,1);setCamera({x:width/2-ROOT.x*zoom,y:height/2-ROOT.y*zoom,zoom});});observer.observe(el);return()=>observer.disconnect();},[]);
 const zoomAt=(factor:number,point:Point)=>setCamera(c=>{const zoom=clamp(c.zoom*factor,.16,1.8);return{x:point.x-(point.x-c.x)*zoom/c.zoom,y:point.y-(point.y-c.y)*zoom/c.zoom,zoom};});
 useEffect(()=>{const el=viewport.current;if(!el)return;const wheel=(e:WheelEvent)=>{e.preventDefault();const rect=el.getBoundingClientRect();zoomAt(Math.exp(-clamp(e.deltaY,-100,100)*.003),{x:e.clientX-rect.left,y:e.clientY-rect.top});};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);},[]);
 const focusNode=(world:Project,point:Point)=>{setSelected(world);setCamera(c=>({...c,x:size.width/2-point.x*c.zoom,y:size.height/2-point.y*c.zoom}));buttons.current.get(world.id)?.focus({preventScroll:true});};
 const nodeKey=(e:React.KeyboardEvent,world:Project,point:Point)=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;const next=nodes.filter(n=>n.world.id!==world.id&&(n.point.x-point.x)*dx+(n.point.y-point.y)*dy>0).sort((a,b)=>{const score=(p:Point)=>{const x=p.x-point.x,y=p.y-point.y;return Math.hypot(x,y)+Math.abs(x*dy-y*dx)*1.5;};return score(a.point)-score(b.point);})[0];if(next)focusNode(next.world,next.point);};
 const gestureState=()=>{const points=[...pointers.current.values()];return{point:{x:points.reduce((s,p)=>s+p.x,0)/points.length,y:points.reduce((s,p)=>s+p.y,0)/points.length},distance:points.length>1?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):0};};
 const stop=(e:React.PointerEvent)=>{pointers.current.delete(e.pointerId);gesture.current=pointers.current.size?gestureState():null;setDragging(pointers.current.size>0);};
 const mood=hovered||selected;
 return <div className={`exploration-map ${mood?'has-mood':''} mood-${mood?.category||'none'}`} data-focus={mood?.id||undefined} data-motion-paused={motionPaused} data-opening-finished={openingFinished}>
  <div className="map-atmosphere" aria-hidden="true">{mood?.image&&<img key={mood.id} src={mood.image} alt=""/>}</div>
  <div className="exploration-map-viewport" ref={viewport} tabIndex={0} role="region" aria-label="Exploration map. Drag to move, scroll or pinch to zoom. Arrow keys move the map; plus and minus zoom; Home returns to the centre."
   onPointerDown={e=>{if((e.target as HTMLElement).closest('button,a'))return;e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});gesture.current=gestureState();setDragging(true);}}
   onPointerMove={e=>{if(!pointers.current.has(e.pointerId))return;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const next=gestureState(),old=gesture.current;gesture.current=next;if(!old)return;const rect=e.currentTarget.getBoundingClientRect();setCamera(c=>{const zoom=clamp(old.distance&&next.distance?c.zoom*next.distance/old.distance:c.zoom,.16,1.8),x=next.point.x-rect.left,y=next.point.y-rect.top;return{x:x-(old.point.x-rect.left-c.x)*zoom/c.zoom,y:y-(old.point.y-rect.top-c.y)*zoom/c.zoom,zoom};});}}
   onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
   onKeyDown={e=>{if(e.target!==e.currentTarget)return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();setCamera(c=>({...c,x:c.x+(e.key==='ArrowLeft'?90:e.key==='ArrowRight'?-90:0),y:c.y+(e.key==='ArrowUp'?90:e.key==='ArrowDown'?-90:0)}));}else if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();zoomAt(e.key==='-'?.8:1.25,{x:size.width/2,y:size.height/2});}else if(e.key==='0'){e.preventDefault();fit();}else if(e.key==='Home'){e.preventDefault();setCamera(c=>({...c,x:size.width/2-ROOT.x*c.zoom,y:size.height/2-ROOT.y*c.zoom}));}}}
   data-dragging={dragging}>
   <div className="exploration-map-space" style={{width:MAP_WIDTH,height:MAP_HEIGHT,transform:`translate(${camera.x}px,${camera.y}px) scale(${camera.zoom})`}}>
    <svg className="exploration-map-regions" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">{regions.map((r,ri)=><path key={r.id} className={`map-region ${activeRegion===ri?'is-active':''}`} style={{'--region':r.hue} as CSSProperties} d={hullPath([branchPoints[ri],...placed.filter(n=>n.region===ri).map(n=>n.point)])} onPointerEnter={()=>setRegionHover(ri)} onPointerLeave={()=>setRegionHover(null)}/>)}</svg>
    <svg className="exploration-map-paths" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">{regions.map((r,i)=><path className="map-main-branch map-draw" pathLength={1} style={{...revealStyle(opening.trunk),stroke:r.hue+'88'}} key={r.id} d={`M ${ROOT.x} ${ROOT.y} L ${branchPoints[i].x} ${branchPoints[i].y}`}/>)}{placed.filter(n=>n.workshop||n.chapter).map((n,index)=>{const from=n.chapter?placed.find(m=>m.world?.id==='field-garden')!.point:branchPoints[n.region];return <path key={(n.workshop?.id||n.chapter?.id)} pathLength={1} style={revealStyle(opening.twig+index*15)} className="map-draw map-twig" d={`M ${from.x} ${from.y} Q ${(from.x+n.point.x)/2} ${from.y} ${n.point.x} ${n.point.y}`}/>;})}{nodes.map(({world,branch,point},index)=><path key={world.id} pathLength={1} style={revealStyle(opening.twig+index*35)} className={`map-draw map-twig ${visited.has(world.id)?'is-lit':''}`} d={`M ${branchPoints[branch].x} ${branchPoints[branch].y} Q ${(branchPoints[branch].x+point.x)/2} ${branchPoints[branch].y} ${point.x} ${point.y}`}/>)}{badges.map((b,i)=>{const angle=i*Math.PI*2/6-.8,point={x:ROOT.x+Math.cos(angle)*205,y:ROOT.y+Math.sin(angle)*175};return <path key={b.id} pathLength={1} style={revealStyle(opening.trunk)} className={`map-draw map-badge-path ${b.award?'is-lit':''}`} d={`M ${ROOT.x} ${ROOT.y} Q ${ROOT.x} ${point.y} ${point.x} ${point.y}`}/>;})}</svg>
    <button type="button" className="map-origin" style={{left:ROOT.x,top:ROOT.y,...revealStyle(opening.root)}} disabled={!randomChoices.length} onPointerDown={e=>{originPress.current={pointerId:e.pointerId,point:{x:e.clientX,y:e.clientY},moved:!e.isPrimary||e.button!==0};}} onPointerMove={rememberOriginMove} onPointerUp={rememberOriginMove} onPointerCancel={()=>{if(originPress.current)originPress.current.moved=true;}} onKeyDown={()=>{originPress.current=null;}} onClick={e=>{if(originPress.current?.moved){e.preventDefault();originPress.current=null;return;}originPress.current=null;surprise();}} aria-label={randomChoices.length?'Surprise me. Enter a random playable world from this map':'No playable worlds in this view'}><Shuffle size={42} aria-hidden="true"/><strong>Surprise me</strong><span className="map-origin-action">{randomChoices.length?'Enter a random world':'No playable worlds in this view'}</span><small>{progress?`${visited.size} discoveries · ${earned} mementos`:'Reading your trail…'}</small></button>
    {regions.map((r,index)=><div key={r.id} className={`map-branch-label ${activeRegion===index?'is-active':''}`} onPointerEnter={()=>setRegionHover(index)} onPointerLeave={()=>setRegionHover(null)} style={{left:branchPoints[index].x,top:branchPoints[index].y,'--region':r.hue,...revealStyle(opening.branch)} as CSSProperties}><span>{r.symbol}</span><strong>{r.label}</strong><small>{r.worlds.length+r.chapters.length+r.workshop.length} · {r.blurb}</small></div>)}
    {placed.filter(n=>n.chapter).map(({chapter,region,point},index)=><a key={chapter!.id} href={worldHref(chapter!)} className={`map-chapter ${activeRegion!==null&&activeRegion!==region?'is-dim':''}`} style={{left:point.x,top:point.y,...revealStyle(opening.leaf+index*30)}} onMouseEnter={()=>setHovered(chapter!)} onMouseLeave={()=>setHovered(null)} aria-label={`Physics textbook chapter: ${chapter!.title}`}><span><ProjectArt project={chapter!}/></span><strong>{chapter!.title}</strong></a>)}
    {placed.filter(n=>n.workshop).map(({workshop,region,point},index)=><a key={workshop!.id} href={workshop!.href} target="_blank" rel="noreferrer" className={`map-workshop ${activeRegion!==null&&activeRegion!==region?'is-dim':''}`} style={{left:point.x,top:point.y,'--region':regions[region].hue,...revealStyle(opening.leaf+index*20)} as CSSProperties} onMouseEnter={()=>setRegionHover(region)} onMouseLeave={()=>setRegionHover(null)} title={workshop!.summary}><span>{workshop!.kind}</span><strong>{workshop!.title}</strong><small>{workshop!.summary}</small></a>)}
    {nodes.map(({world,point},index)=>{const explored=visited.has(world.id);return <button ref={el=>{if(el)buttons.current.set(world.id,el);else buttons.current.delete(world.id);}} key={world.id} className={`map-world ${activeRegion!==null&&nodes.find(n=>n.world.id===world.id)?.branch!==activeRegion?'is-dim':''} ${explored?'is-explored':'is-clouded'} ${selected?.id===world.id?'is-selected':''} ${mood?.id===world.id?'is-mood':''}`} onMouseEnter={()=>setHovered(world)} onMouseLeave={()=>setHovered(null)} style={{left:point.x,top:point.y,...revealStyle(opening.leaf+index*35)}} onFocus={()=>{const x=camera.x+point.x*camera.zoom,y=camera.y+point.y*camera.zoom;if(x<70||x>size.width-70||y<90||y>size.height-100)setCamera(c=>({...c,x:size.width/2-point.x*c.zoom,y:size.height/2-point.y*c.zoom}));}} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--lean',`${clamp((e.clientX-r.left)/r.width-.5,-.5,.5)*12}deg`);}} onPointerLeave={e=>e.currentTarget.style.setProperty('--lean','0deg')} onClick={()=>setSelected(world)} onKeyDown={e=>nodeKey(e,world,point)} aria-controls={id} aria-expanded={selected?.id===world.id} aria-label={`${world.title}, ${explored?'visited':'unexplored'}. Reveal world`}><WorldDiorama world={world}/><span className="map-world-orb"><ProjectArt project={world}/>{!explored&&<span className="map-cloud" aria-hidden="true"/>}{explored&&<i aria-hidden="true"><Check size={15}/></i>}</span><strong>{world.title}</strong><small>{world.id===current?'You are here':explored?'Visited':'Unexplored'}</small></button>;})}
    {badges.map((badge,index)=>{const angle=index*Math.PI*2/6-.8;return <button key={badge.id} className={`map-memento ${badge.award?'is-earned':''}`} style={{left:ROOT.x+Math.cos(angle)*205,top:ROOT.y+Math.sin(angle)*175,...revealStyle(opening.branch)}} onClick={onOpenAchievements} aria-label={`${badge.title}, ${badge.award?'collected':`${Math.min(badge.current,badge.target)} of ${badge.target}`}. Open achievements`}><span>{badge.symbol}{badge.award&&<i><Check size={12}/></i>}</span><strong>{badge.title}</strong></button>;})}
   </div>
  </div>
  <div className="map-controls" role="group" aria-label="Map navigation"><button onClick={()=>{setOpeningFinished(true);setMotionPaused(v=>!v);}} aria-pressed={motionPaused} aria-label={motionPaused?"Resume tree motion":"Pause tree motion"}>{motionPaused?<Play size={17}/>:<Pause size={17}/>}</button><button onClick={()=>zoomAt(1.25,{x:size.width/2,y:size.height/2})} aria-label="Zoom in"><Plus size={18}/></button><button onClick={()=>zoomAt(.8,{x:size.width/2,y:size.height/2})} aria-label="Zoom out"><Minus size={18}/></button><button onClick={()=>fit()} aria-label="Fit all worlds"><Maximize size={17}/></button><button onClick={()=>{setCamera(c=>({...c,x:size.width/2-ROOT.x*c.zoom,y:size.height/2-ROOT.y*c.zoom}));}} aria-label="Return to map centre"><Orbit size={18}/></button></div>
  {!selected&&<div className="map-hint"><span>Drag to explore · scroll or pinch to zoom</span><span><Check size={12}/>Visited <Cloud size={13}/>Unexplored</span>{readFailed&&<small>Saved progress could not be read on this visit.</small>}</div>}
  {selected&&<aside id={id} className="map-preview map-briefing" aria-label={`Before you enter ${selected.title}`} key={selected.id}><button className="map-preview-close" onClick={()=>setSelected(null)} aria-label="Close world preview"><X size={16}/></button><div className="map-preview-art map-briefing-screen"><CinemaPreview project={selected} active/></div><div className="map-briefing-body"><small>{selected.tag}</small><h3>{selected.title}</h3><p>{selected.subtitle}</p>{selected.edition&&<p className="map-briefing-edition">{selected.edition}</p>}<div className="map-briefing-actions"><EnterLink project={selected}/><a className="map-notebook-link" href={`/notes/${selected.id}`}>Behind this world</a></div><StarterPrompt project={selected}/></div></aside>}
 </div>;
}
