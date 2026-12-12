'use client';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {Heart,X} from 'lucide-react';
import {offerLink} from '../offers';
import {track} from '../activity';
import {TREE_SEEN} from './world-dock';
import './lobby-guide.css';

// The seven branches of the tree map, in the same hues the map uses (exploration-tree.tsx).
const branches=[
 {label:'Games',hue:'#e0a63b'},{label:'Genex arcade',hue:'#e46d4a'},{label:'Science labs',hue:'#5fc7b8'},
 {label:'AI experiments',hue:'#7d8cff'},{label:'Agent tools',hue:'#56b97a'},{label:'Hackathons',hue:'#3fb2c9'},{label:'Films & stories',hue:'#c46fd8'},
];
const ROOT={x:120,y:150},FORK={x:120,y:96};
// Branch tips fan across an arc; each tip carries a small cluster of worlds.
const tips=branches.map((b,i)=>{const a=(-160+i*(140/6))*Math.PI/180;return{...b,x:FORK.x+Math.cos(a)*92,y:FORK.y+Math.sin(a)*70+8};});
const curve=(t:{x:number;y:number})=>`M ${FORK.x} ${FORK.y} C ${FORK.x} ${FORK.y-28}, ${(FORK.x+t.x)/2} ${t.y+18}, ${t.x} ${t.y}`;

function GrowingTree(){
 return <svg className="lg-tree" viewBox="0 0 240 158" aria-hidden="true">
  <path className="lg-trunk" pathLength={1} d={`M ${ROOT.x} ${ROOT.y} C ${ROOT.x-3} ${ROOT.y-20}, ${FORK.x+3} ${FORK.y+26}, ${FORK.x} ${FORK.y}`}/>
  {tips.map((t,i)=><path key={t.label} className="lg-branch" pathLength={1} d={curve(t)} style={{'--hue':t.hue,'--i':i} as CSSProperties}/>)}
  {tips.map((t,i)=>[0,1,2].map(k=>{const a=i*1.7+k*2.1,r=k===0?0:9;return <circle key={`${t.label}${k}`} className="lg-bud" cx={t.x+Math.cos(a)*r} cy={t.y+Math.sin(a)*r*.8} r={k===0?4.2:2.6} style={{'--hue':t.hue,'--i':i,'--k':k} as CSSProperties}/>;}))}
  <circle className="lg-root" cx={ROOT.x} cy={ROOT.y-2} r={4}/>
  {/* Sap: a spark that climbs the trunk and runs out along one branch, again and again. */}
  <circle className="lg-sap" r={2.4} opacity={0}><set attributeName="opacity" to="0.95" begin="2.2s"/><animateMotion dur="3.4s" begin="2.2s" repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines=".5 0 .3 1" path={`M ${ROOT.x} ${ROOT.y} C ${ROOT.x-3} ${ROOT.y-20}, ${FORK.x+3} ${FORK.y+26}, ${FORK.x} ${FORK.y} C ${FORK.x} ${FORK.y-28}, ${(FORK.x+tips[3].x)/2} ${tips[3].y+18}, ${tips[3].x} ${tips[3].y}`}/></circle>
 </svg>;
}

/** The lobby's front door: says what this place is, makes the tree the obvious first move, and offers a tip jar. */
export function LobbyGuide({worldCount}:{worldCount:number}){
 const [state,setState]=useState<'waiting'|'open'|'folded'>('waiting'),[hint,setHint]=useState(false),card=useRef<HTMLElement>(null),wander=useRef<HTMLButtonElement>(null);
 const tip=offerLink('donate');
 useEffect(()=>{
  // Wait for the countdown to finish so the guide is the first thing seen in the garden, not something under the leader.
  let seen=false;try{seen=!!localStorage.getItem(TREE_SEEN);}catch{/* storage blocked: treat as a first visit */}
  const root=document.documentElement,show=()=>setState(seen?'folded':'open');
  const watch=new MutationObserver(()=>{if(!root.dataset.intro){watch.disconnect();show();}});
  if(root.dataset.intro)watch.observe(root,{attributes:true,attributeFilter:['data-intro']});else show();
  const opened=()=>setState('folded');window.addEventListener('pe-tree-opened',opened);
  return()=>{watch.disconnect();window.removeEventListener('pe-tree-opened',opened);};
 },[]);
 // Walking with the keyboard means "wander first": fold the guide and point at the tree on the way out.
 useEffect(()=>{if(state!=='open')return;const key=(e:KeyboardEvent)=>{if(/^(Arrow|Key[WASD]$)/.test(e.code)&&!(e.target as HTMLElement)?.closest?.('input,select,textarea'))fold();};addEventListener('keydown',key);return()=>removeEventListener('keydown',key);});
 function fold(){
  setState('folded');
  const target=document.querySelector<HTMLElement>('[data-tree-button]'),from=(wander.current||card.current)?.getBoundingClientRect();
  if(!target||!from)return;
  const to=target.getBoundingClientRect(),land=()=>{target.classList.remove('is-landing');void target.offsetWidth;target.classList.add('is-landing');setHint(true);setTimeout(()=>setHint(false),3800);window.dispatchEvent(new Event('pe-hud-wake'));};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){land();return;}
  // One spark arcs from the guide to the Tree button so the visitor sees where the tree lives.
  const spark=document.createElement('i');spark.className='lg-spark';document.body.appendChild(spark);
  const x0=from.left+from.width/2,y0=from.top+from.height/2,x1=to.left+to.width/2,y1=to.top+to.height/2,lift=Math.min(y0,y1)-120;
  const frames=Array.from({length:13},(_,i)=>{const t=i/12,u=1-t,x=u*u*x0+2*u*t*((x0+x1)/2)+t*t*x1,y=u*u*y0+2*u*t*lift+t*t*y1;return{transform:`translate(${x}px,${y}px) scale(${1+Math.sin(t*Math.PI)*.8})`,opacity:t>.92?0:1};});
  spark.animate(frames,{duration:900,easing:'cubic-bezier(.45,.05,.3,1)'}).finished.then(()=>{spark.remove();land();},()=>spark.remove());
 }
 const openTree=()=>{track('tree_cta','garden');window.dispatchEvent(new Event('pe-open-tree'));};
 if(state==='waiting')return null;
 return <>
  {state==='open'?<section ref={card} className="lobby-guide" aria-labelledby="lobby-guide-title">
   <button className="lg-close" aria-label="Fold the guide and wander the garden" onClick={fold}><X size={15}/></button>
   <p className="lg-kicker">New here? This is the way in.</p>
   <GrowingTree/>
   <h2 id="lobby-guide-title">Every world grows on one tree.</h2>
   <p className="lg-body">{worldCount} things Arnav built, from games and science labs to AI experiments, sorted into seven branches.</p>
   <ul className="lg-branches" aria-label="The seven branches">{branches.map(b=><li key={b.label} style={{'--hue':b.hue} as CSSProperties}>{b.label}</li>)}</ul>
   <ol className="lg-steps"><li>Open the tree</li><li>Pick a branch that sounds fun</li><li>Step into a world</li></ol>
   <div className="lg-actions">
    <button className="lg-primary" data-tree-cta onClick={openTree}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 20V12M12 12 5 7M12 12l7-5M12 12V4"/><circle cx="12" cy="3" r="2"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/></svg>Explore the tree</button>
    <button ref={wander} className="lg-secondary" onClick={fold}>Wander the garden first</button>
   </div>
   {tip&&<p className="lg-tip"><Heart size={13} fill="currentColor" aria-hidden="true"/><span>Every world is free. If one made your day, <a href={tip} target="_blank" rel="noopener noreferrer" onClick={()=>track('tip_open','garden')}>leave Arnav a tip</a>.</span></p>}
  </section>
  :<button className="lobby-guide-chip" onClick={()=>setState('open')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 20V12M12 12 5 7M12 12l7-5M12 12V4"/></svg>Where do I start?</button>}
  {hint&&<p className="lg-hint" role="status">The tree lives here, whenever you want it.</p>}
 </>;
}
