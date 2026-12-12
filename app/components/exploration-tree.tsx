'use client';
import {useEffect,useId,useRef,useState,type CSSProperties} from 'react';
import {ArrowUpRight,Check,Cloud,Orbit,Shuffle,Plus,Minus,Maximize,X,Pause,Play} from 'lucide-react';
import {projects,worldHref,isChapter,type Project} from '../projects';
import {workshopProjects,type WorkshopProject} from '../workshop-projects';
import {track,type Pulse} from '../activity';
import {achievements,addProgress,emptyProgress,mergeVisited,readProgress,PROGRESS_KEY,type ExplorationProgress,type ProgressEvent} from '../achievement-model';
import {ProjectArt} from './collection';
import {projectIcon} from '../project-icons';
import './map-medals.css';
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
// The tree is a place to explore: one trunk, seven limbs (one per topic), and each limb splits into boughs that carry its projects
// like fruit, alternating sides. Positions are deterministic, so the map is the same on every visit.
type Region={id:string;label:string;symbol:string;hue:string;blurb:string;worlds:Project[];chapters:Project[];workshop:WorkshopProject[]};
const AI_IDS=new Set(['gpu-training','attention-observatory']);
function buildRegions(all:Project[]):Region[]{
 const shown=all.filter(p=>p.featured!==false&&p.category!=='Tools');
 const science=shown.filter(p=>p.category==='Understand'&&!AI_IDS.has(p.id));
 const w=(b:WorkshopProject['branch'])=>workshopProjects.filter(x=>x.branch===b);
 return [
  {id:'games',label:'Games & adventures',symbol:'◈',hue:'#e0a63b',blurb:'Take the controls.',worlds:shown.filter(p=>p.category==='Play'&&!p.collection),chapters:[],workshop:[]},
  {id:'arcade',label:'Genex arcade',symbol:'✦',hue:'#e46d4a',blurb:'Quick browser games from Genex.',worlds:shown.filter(p=>p.collection==='genex'),chapters:[],workshop:[]},
  {id:'science',label:'Science & experiments',symbol:'✧',hue:'#5fc7b8',blurb:'The physics textbook and hands-on labs.',worlds:science.filter(p=>!isChapter(p.id)),chapters:[],workshop:[]},
  {id:'ai',label:'AI experiments & training',symbol:'∿',hue:'#7d8cff',blurb:'Training runs, attention, and research notebooks.',worlds:shown.filter(p=>AI_IDS.has(p.id)),chapters:[],workshop:w('research')},
  {id:'agents',label:'Agent tools & skills',symbol:'⌘',hue:'#56b97a',blurb:'Skills, prompts and menu-bar tools for coding agents.',worlds:[],chapters:[],workshop:w('agents')},
  {id:'hackathons',label:'Hackathon builds',symbol:'⚑',hue:'#3fb2c9',blurb:'Time-boxed builds.',worlds:[],chapters:[],workshop:w('hackathons')},
  {id:'stories',label:'Films, stories & spatial',symbol:'☾',hue:'#c46fd8',blurb:'Stories to step into, and Vision Pro lessons.',worlds:shown.filter(p=>p.category==='Watch'),chapters:[],workshop:w('spatial')},
 ].filter(r=>r.worlds.length+r.workshop.length>0);
}
type Placed={region:number;point:Point;world?:Project;chapter?:Project;workshop?:WorkshopProject};
// Smooth path through points (Catmull-Rom as cubic Béziers).
function smoothPath(pts:Point[]){if(pts.length<2)return '';let d=`M ${pts[0].x.toFixed(0)} ${pts[0].y.toFixed(0)}`;for(let i=0;i<pts.length-1;i++){const p0=pts[i-1]||pts[i],p1=pts[i],p2=pts[i+1],p3=pts[i+2]||p2;d+=` C ${(p1.x+(p2.x-p0.x)/6).toFixed(0)} ${(p1.y+(p2.y-p0.y)/6).toFixed(0)}, ${(p2.x-(p3.x-p1.x)/6).toFixed(0)} ${(p2.y-(p3.y-p1.y)/6).toFixed(0)}, ${p2.x.toFixed(0)} ${p2.y.toFixed(0)}`;}return d;}
function layoutTree(regions:Region[]){
 const weight=(r:Region)=>3+r.worlds.length*1.25+r.workshop.length,total=regions.reduce((s,r)=>s+weight(r),0);
 let angle=-Math.PI/2-.35;const placed:Placed[]=[],branches:Point[]=[],limbs:string[]=[],boughs:{region:number;d:string}[]=[];
 const polar=(radius:number,a:number)=>({x:Math.cos(a)*radius,y:Math.sin(a)*radius*.8});
 regions.forEach((r,ri)=>{
  const span=Math.PI*2*weight(r)/total,mid=angle+span/2;angle+=span;
  const hub=polar(470,mid);branches.push(hub);
  // The limb leaves the trunk at a slant, so the tree reads as grown rather than drawn with a ruler.
  limbs.push(smoothPath([{x:0,y:0},{...polar(210,mid-.22)},hub]));
  const items:Omit<Placed,'region'|'point'>[]=[...r.worlds.map(world=>({world})),...r.workshop.map(workshop=>({workshop}))];
  const boughCount=Math.max(1,Math.min(Math.round(span*.86*700/235),Math.ceil(items.length/2.5)));
  const lanes:Omit<Placed,'region'|'point'>[][]=Array.from({length:boughCount},()=>[]);items.forEach((it,i)=>lanes[i%boughCount].push(it));
  lanes.forEach((lane,b)=>{
   const a=boughCount===1?mid:mid-span*.43+span*.86*(b+.5)/boughCount;const path:Point[]=[hub];
   lane.forEach((it,k)=>{const radius=700+k*215,side=(k%2?1:-1)*(boughCount>1?.045:.11),p=polar(radius,a+side+Math.sin(k*1.7+b)*.02);placed.push({region:ri,point:p,...it});path.push(polar(radius-60,a+side*.35));});
   boughs.push({region:ri,d:smoothPath(path)});
  });
 });
 // Fit the canvas to what grew, with room for labels.
 const all=[{x:0,y:0},...placed.map(p=>p.point),...branches],pad=260;
 const minX=Math.min(...all.map(p=>p.x))-pad,minY=Math.min(...all.map(p=>p.y))-pad,maxX=Math.max(...all.map(p=>p.x))+pad,maxY=Math.max(...all.map(p=>p.y))+pad;
 const shift=(p:Point)=>({x:p.x-minX,y:p.y-minY}),move=(d:string)=>d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,(_,x,y)=>`${(+x-minX).toFixed(0)} ${(+y-minY).toFixed(0)}`);
 return{placed:placed.map(p=>({...p,point:shift(p.point)})),branches:branches.map(shift),limbs:limbs.map(move),boughs:boughs.map(b=>({...b,d:move(b.d)})),width:Math.ceil(maxX-minX),height:Math.ceil(maxY-minY),root:shift({x:0,y:0})};
}
const REGIONS=buildRegions(projects),TREE=layoutTree(REGIONS),MAP_WIDTH=TREE.width,MAP_HEIGHT=TREE.height,ROOT=TREE.root;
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
 const regions=REGIONS,{placed,branches:branchPoints}=TREE;
 const nodes=placed.filter(n=>n.world&&visible.has(n.world.id)).map(n=>({world:n.world!,branch:n.region,point:n.point}));
 const [regionHover,setRegionHover]=useState<number|null>(null);
 const activeRegion=regionHover??(hovered?placed.find(n=>n.world?.id===hovered.id||n.chapter?.id===hovered.id)?.region:undefined)??null;
 const fit=(width=size.width,height=size.height)=>{const zoom=clamp(Math.min(width/MAP_WIDTH,(height-110)/MAP_HEIGHT),.16,1);setCamera({x:(width-MAP_WIDTH*zoom)/2,y:(height-MAP_HEIGHT*zoom)/2,zoom});};
 useEffect(()=>{const el=viewport.current;if(!el)return;const observer=new ResizeObserver(entries=>{const {width,height}=entries[0].contentRect;setSize({width,height});// Open close enough to read, centred on the trunk, so the first thing to do is drag outward along a limb.
 const zoom=width<650?.42:clamp(Math.min(width,1500)/2600,.42,.62);setCamera({x:width/2-ROOT.x*zoom,y:height/2-ROOT.y*zoom,zoom});});observer.observe(el);return()=>observer.disconnect();},[]);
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
    <svg className="exploration-map-regions" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">{regions.map((r,ri)=><path key={r.id} className={`map-region map-region-soft ${activeRegion===ri?'is-active':''}`} style={{'--region':r.hue} as CSSProperties} d={hullPath([branchPoints[ri],...placed.filter(n=>n.region===ri).map(n=>n.point)])} onPointerEnter={()=>setRegionHover(ri)} onPointerLeave={()=>setRegionHover(null)}/>)}</svg>
    <svg className="exploration-map-paths" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">{TREE.limbs.map((d,i)=><path className="map-limb map-draw" pathLength={1} style={{...revealStyle(opening.trunk),'--region':regions[i].hue} as CSSProperties} key={regions[i].id} d={d}/>)}{TREE.boughs.map((bough,i)=><path key={i} pathLength={1} className={`map-bough map-draw ${activeRegion===bough.region?'is-active':''}`} style={{...revealStyle(opening.twig+i*40),'--region':regions[bough.region].hue} as CSSProperties} d={bough.d}/>)}{badges.map((b,i)=>{const angle=i*Math.PI*2/6-.8,point={x:ROOT.x+Math.cos(angle)*205,y:ROOT.y+Math.sin(angle)*175};return <path key={b.id} pathLength={1} style={revealStyle(opening.trunk)} className={`map-draw map-badge-path ${b.award?'is-lit':''}`} d={`M ${ROOT.x} ${ROOT.y} Q ${ROOT.x} ${point.y} ${point.x} ${point.y}`}/>;})}</svg>
    <button type="button" className="map-origin" style={{left:ROOT.x,top:ROOT.y,...revealStyle(opening.root)}} disabled={!randomChoices.length} onPointerDown={e=>{originPress.current={pointerId:e.pointerId,point:{x:e.clientX,y:e.clientY},moved:!e.isPrimary||e.button!==0};}} onPointerMove={rememberOriginMove} onPointerUp={rememberOriginMove} onPointerCancel={()=>{if(originPress.current)originPress.current.moved=true;}} onKeyDown={()=>{originPress.current=null;}} onClick={e=>{if(originPress.current?.moved){e.preventDefault();originPress.current=null;return;}originPress.current=null;surprise();}} aria-label={randomChoices.length?'Surprise me. Enter a random playable world from this map':'No playable worlds in this view'}><Shuffle size={42} aria-hidden="true"/><strong>Surprise me</strong><span className="map-origin-action">{randomChoices.length?'Enter a random world':'No playable worlds in this view'}</span><small>{progress?`${visited.size} discoveries · ${earned} mementos`:'Reading your trail…'}</small></button>
    {regions.map((r,index)=><div key={r.id} className={`map-branch-label ${activeRegion===index?'is-active':''}`} onPointerEnter={()=>setRegionHover(index)} onPointerLeave={()=>setRegionHover(null)} style={{left:branchPoints[index].x,top:branchPoints[index].y,'--region':r.hue,...revealStyle(opening.branch)} as CSSProperties}><span>{r.symbol}</span><strong>{r.label}</strong><small>{r.worlds.length+r.chapters.length+r.workshop.length} · {r.blurb}</small></div>)}
    {placed.filter(n=>n.chapter).map(({chapter,region,point},index)=><a key={chapter!.id} href={worldHref(chapter!)} className={`map-chapter ${activeRegion!==null&&activeRegion!==region?'is-dim':''}`} style={{left:point.x,top:point.y,...revealStyle(opening.leaf+index*30)}} onMouseEnter={()=>setHovered(chapter!)} onMouseLeave={()=>setHovered(null)} aria-label={`Physics textbook chapter: ${chapter!.title}`}><span><ProjectArt project={chapter!}/></span><strong>{chapter!.title}</strong></a>)}
    {placed.filter(n=>n.workshop).map(({workshop,region,point})=>{const Icon=projectIcon(workshop!.id);return <a key={workshop!.id} href={workshop!.href} target="_blank" rel="noreferrer" className={`map-medal is-workshop ${activeRegion!==null&&activeRegion!==region?'is-dim':''}`} style={{left:point.x,top:point.y,'--region':regions[region].hue} as CSSProperties} onMouseEnter={()=>setRegionHover(region)} onMouseLeave={()=>setRegionHover(null)} title={workshop!.summary} aria-label={`${workshop!.title}: ${workshop!.summary} Opens on GitHub.`}><span className="map-medal-coin"><Icon size={30} strokeWidth={1.6} aria-hidden="true"/></span><strong>{workshop!.title}</strong><small>{workshop!.kind}</small></a>;})}
    {nodes.map(({world,branch,point})=>{const explored=visited.has(world.id),Icon=projectIcon(world.id);return <button ref={el=>{if(el)buttons.current.set(world.id,el);else buttons.current.delete(world.id);}} key={world.id} className={`map-world map-medal ${activeRegion!==null&&branch!==activeRegion?'is-dim':''} ${explored?'is-explored':'is-clouded'} ${selected?.id===world.id?'is-selected':''} ${mood?.id===world.id?'is-mood':''}`} onMouseEnter={()=>setHovered(world)} onMouseLeave={()=>setHovered(null)} style={{left:point.x,top:point.y,'--region':regions[branch].hue} as CSSProperties} onFocus={()=>{const x=camera.x+point.x*camera.zoom,y=camera.y+point.y*camera.zoom;if(x<70||x>size.width-70||y<90||y>size.height-100)setCamera(c=>({...c,x:size.width/2-point.x*c.zoom,y:size.height/2-point.y*c.zoom}));}} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--lean',`${clamp((e.clientX-r.left)/r.width-.5,-.5,.5)*12}deg`);}} onPointerLeave={e=>e.currentTarget.style.setProperty('--lean','0deg')} onClick={()=>setSelected(world)} onKeyDown={e=>nodeKey(e,world,point)} aria-controls={id} aria-expanded={selected?.id===world.id} aria-label={`${world.title}, ${explored?'visited':'unexplored'}. Reveal world`}><span className="map-medal-coin"><Icon size={40} strokeWidth={1.5} aria-hidden="true"/>{explored&&<i aria-hidden="true"><Check size={13}/></i>}</span><strong>{world.title}</strong><small>{world.id===current?'You are here':explored?'Visited':world.collection==='genex'?'Genex game':world.category==='Understand'?'Lab':world.category==='Watch'?'Film':'Game'}</small></button>;})}
    {badges.map((badge,index)=>{const angle=index*Math.PI*2/6-.8;return <button key={badge.id} className={`map-memento ${badge.award?'is-earned':''}`} style={{left:ROOT.x+Math.cos(angle)*205,top:ROOT.y+Math.sin(angle)*175,...revealStyle(opening.branch)}} onClick={onOpenAchievements} aria-label={`${badge.title}, ${badge.award?'collected':`${Math.min(badge.current,badge.target)} of ${badge.target}`}. Open achievements`}><span>{badge.symbol}{badge.award&&<i><Check size={12}/></i>}</span><strong>{badge.title}</strong></button>;})}
   </div>
  </div>
  <div className="map-controls" role="group" aria-label="Map navigation"><button onClick={()=>{setOpeningFinished(true);setMotionPaused(v=>!v);}} aria-pressed={motionPaused} aria-label={motionPaused?"Resume tree motion":"Pause tree motion"}>{motionPaused?<Play size={17}/>:<Pause size={17}/>}</button><button onClick={()=>zoomAt(1.25,{x:size.width/2,y:size.height/2})} aria-label="Zoom in"><Plus size={18}/></button><button onClick={()=>zoomAt(.8,{x:size.width/2,y:size.height/2})} aria-label="Zoom out"><Minus size={18}/></button><button onClick={()=>fit()} aria-label="Fit all worlds"><Maximize size={17}/></button><button onClick={()=>{setCamera(c=>({...c,x:size.width/2-ROOT.x*c.zoom,y:size.height/2-ROOT.y*c.zoom}));}} aria-label="Return to map centre"><Orbit size={18}/></button></div>
  {!selected&&<div className="map-hint"><span>Drag to explore · scroll or pinch to zoom</span><span><Check size={12}/>Visited <Cloud size={13}/>Unexplored</span>{readFailed&&<small>Saved progress could not be read on this visit.</small>}</div>}
  {selected&&<aside id={id} className="map-preview map-briefing" aria-label={`Before you enter ${selected.title}`} key={selected.id}><button className="map-preview-close" onClick={()=>setSelected(null)} aria-label="Close world preview"><X size={16}/></button><div className="map-preview-art map-briefing-screen"><CinemaPreview project={selected} active/></div><div className="map-briefing-body"><small>{selected.tag}</small><h3>{selected.title}</h3><p>{selected.subtitle}</p>{selected.edition&&<p className="map-briefing-edition">{selected.edition}</p>}<div className="map-briefing-actions"><EnterLink project={selected}/><a className="map-notebook-link" href={`/notes/${selected.id}`}>Behind this world</a></div><StarterPrompt project={selected}/></div></aside>}
 </div>;
}
