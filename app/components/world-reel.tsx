'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,ChevronLeft,ChevronRight,Pause,Play} from 'lucide-react';
import {type Project,worldHref} from '../projects';
import {track} from '../activity';
import {CinemaPreview} from './world-cinema';
import {ProjectArt} from './collection';
import './world-reel.css';

const DWELL=9000;
/** Reel view: a channel-surfing theatre. One world fills the screen, its trailer plays, then the next one tunes in. */
export function WorldReel({worlds,current}:{worlds:Project[];current?:string}){
 const [i,setI]=useState(0),[auto,setAuto]=useState(()=>typeof window==='undefined'||!matchMedia('(prefers-reduced-motion: reduce)').matches),[tick,setTick]=useState(0);
 const n=worlds.length,w=worlds[((i%n)+n)%n];
 useEffect(()=>{if(!auto||n<2)return;const t=setTimeout(()=>{setI(x=>x+1);setTick(x=>x+1);},DWELL);return()=>clearTimeout(t);},[auto,i,n]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='ArrowRight'){setI(x=>x+1);setTick(x=>x+1);}if(e.key==='ArrowLeft'){setI(x=>x-1);setTick(x=>x+1);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 if(!w)return null;
 const go=(d:number)=>{setI(x=>x+d);setTick(x=>x+1);};
 return <div className="world-reel" role="group" aria-roledescription="carousel" aria-label="World reel">
  <div className="reel-screen" key={w.id}>
   <CinemaPreview project={w} active className="reel-video"/>
   <span className="reel-grain" aria-hidden="true"/>
   <div className="reel-copy">
    <span className="reel-channel">CH {String(((i%n)+n)%n+1).padStart(2,'0')} · {w.category==='Watch'?'CINEMATIC STORY':w.tag}</span>
    <h3>{w.title}{w.id===current&&<em> · you are here</em>}</h3>
    <p>{w.subtitle}</p>
    <div className="reel-actions">
     <a href={worldHref(w)} onClick={()=>track('project_open',w.id)}>{w.kind==='showcase'?'Watch':'Enter'} world<ArrowUpRight size={14}/></a>
     <button onClick={()=>go(-1)} aria-label="Previous world"><ChevronLeft size={16}/></button>
     <button onClick={()=>setAuto(a=>!a)} aria-label={auto?'Pause the reel':'Play the reel'} aria-pressed={!auto}>{auto?<Pause size={15}/>:<Play size={15}/>}</button>
     <button onClick={()=>go(1)} aria-label="Next world"><ChevronRight size={16}/></button>
    </div>
   </div>
   {auto&&<span className="reel-timer" key={tick} style={{animationDuration:`${DWELL}ms`}} aria-hidden="true"/>}
  </div>
  <ol className="reel-strip" aria-label="Channels">
   {worlds.map((x,j)=><li key={x.id}><button aria-current={x.id===w.id} onClick={()=>{setI(j);setTick(t=>t+1);}} aria-label={`Tune to ${x.title}`}><ProjectArt project={x}/><span>{x.title}</span></button></li>)}
  </ol>
 </div>;
}
