'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {type Project,worldHref} from '../projects';
import {track} from '../activity';
import {ProjectArt} from './collection';
import {worldCategories} from './world-cinema';
import './world-orbit.css';

/** Orbit view: each category is a ring around you; worlds drift as moons. Hover pauses the sky. */
export function WorldOrbit({worlds,current}:{worlds:Project[];current?:string}){
 const [focus,setFocus]=useState<Project|null>(null);
 const box=useRef<HTMLDivElement>(null),[fit,setFit]=useState(1);
 const rings=worldCategories.map(c=>({...c,worlds:worlds.filter(w=>w.category===c.id)})).filter(r=>r.worlds.length).reduce<{id:string;label:string;worlds:Project[];r:number;dur:number}[]>((acc,ring,i)=>[...acc,{...ring,r:Math.max((acc.at(-1)?.r??90)+110,ring.worlds.length*88/(2*Math.PI)),dur:150+i*70}],[]);
 const outer=(rings.at(-1)?.r??90)+70;
 useEffect(()=>{const el=box.current;if(!el)return;const o=new ResizeObserver(([e])=>{const {width,height}=e.contentRect;setFit(Math.min(1,(Math.min(width,height)/2-10)/outer));});o.observe(el);return()=>o.disconnect();},[outer]);
 return <div ref={box} className={`world-orbit ${focus?'is-paused':''}`} role="group" aria-label="Worlds in orbit">
  <div className="orbit-sky" style={{transform:`scale(${fit})`}}>
   <div className="orbit-sun"><span>YOU</span><small>{worlds.length} worlds</small></div>
   {rings.map((ring,ri)=><div key={ring.id} className="orbit-ring" style={{'--r':`${ring.r}px`,'--dur':`${ring.dur}s`,'--dir':ri%2?'reverse':'normal','--dir2':ri%2?'normal':'reverse'} as React.CSSProperties}>
    <span className="orbit-ring-label">{ring.label}</span>
    {ring.worlds.map((w,i)=><a key={w.id} href={worldHref(w)} className={`orbit-moon ${w.id===current?'is-here':''}`} style={{'--a':`${(360/ring.worlds.length)*i}deg`} as React.CSSProperties}
      onMouseEnter={()=>setFocus(w)} onMouseLeave={()=>setFocus(null)} onFocus={()=>setFocus(w)} onBlur={()=>setFocus(null)} onClick={()=>track('project_open',w.id)} aria-label={`Enter ${w.title}`}>
      <span className="orbit-moon-body"><ProjectArt project={w}/></span><span className="orbit-moon-name">{w.title}</span>
    </a>)}
   </div>)}
  </div>
  <aside className="orbit-card" aria-live="polite">{focus?<><span>{focus.tag}</span><strong>{focus.title}</strong><p>{focus.subtitle}</p><a href={worldHref(focus)}>Enter <ArrowUpRight size={13}/></a></>:<><span>ORBIT</span><strong>Every world circles you.</strong><p>Inner ring: science. Middle: games. Outer: films. Hover a moon to stop the sky.</p></>}</aside>
 </div>;
}
