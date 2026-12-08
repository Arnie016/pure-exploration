'use client';
import {useEffect,useState} from 'react';
import {type Project} from '../projects';
import './countdown-intro.css';

const TICK=430,KEY='pe-intro-seen';

/** A film-leader countdown, 10 to 0. Each beat flashes one world, so the intro doubles as a reel of everything built. */
export function CountdownIntro({worlds}:{worlds:Project[]}){
 const [n,setN]=useState<number|null>(null),[opening,setOpening]=useState(false);
 useEffect(()=>{
  const forced=new URLSearchParams(location.search).has('intro');
  if(!forced&&(sessionStorage.getItem(KEY)||matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  sessionStorage.setItem(KEY,'1');
  const start=setTimeout(()=>setN(10),0);return()=>clearTimeout(start);
 },[]);
 useEffect(()=>{
  if(n===null||opening)return;
  if(n===0){const t=setTimeout(()=>setOpening(true),TICK);return()=>clearTimeout(t);}
  const t=setTimeout(()=>setN(n-1),TICK);return()=>clearTimeout(t);
 },[n,opening]);
 useEffect(()=>{if(!opening)return;const t=setTimeout(()=>setN(null),900);return()=>clearTimeout(t);},[opening]);
 useEffect(()=>{if(n===null)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();setOpening(true);}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key);},[n]);
 if(n===null)return null;
 const reel=worlds.filter(w=>w.image),world=reel.length?reel[(10-n)%reel.length]:null;
 return <div className={`countdown ${opening?'is-opening':''}`} role="dialog" aria-label="Intro countdown" onClick={()=>setOpening(true)}>
  {world&&<div className="countdown-flash" key={n} style={{backgroundImage:`url(${world.image})`}}/>}
  <div className="countdown-leader" aria-hidden="true">
   <i className="countdown-cross"/><i className="countdown-ring"/><i className="countdown-ring is-inner"/>
   <span className="countdown-sweep" key={`s${n}`} style={{animationDuration:`${TICK}ms`}}/>
   <strong key={`n${n}`}>{n}</strong>
  </div>
  {world&&<p className="countdown-caption" key={`c${n}`}><small>{String(11-n).padStart(2,'0')} / {reel.length}+ WORLDS</small>{world.title}</p>}
  <button className="countdown-skip" onClick={e=>{e.stopPropagation();setOpening(true);}}>Skip intro</button>
 </div>;
}
