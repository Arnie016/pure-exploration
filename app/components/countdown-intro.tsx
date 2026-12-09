'use client';
import {useEffect,useRef,useState} from 'react';
import {type Project} from '../projects';
import './countdown-intro.css';

const TICK=560,TITLE=1900,KEY='pe-intro-seen';

/**
 * An original cinema-style leader: letterbox, rotating gauge, a giant numeral per beat and one world flashed behind it,
 * then a title card before the iris opens on the garden. Click, Esc, Enter or Space skips at any moment.
 * Sound is opt-in (browsers block audio before a gesture), so the toggle doubles as the gesture.
 */
export function CountdownIntro({worlds}:{worlds:Project[]}){
 const [n,setN]=useState<number|null>(null),[phase,setPhase]=useState<'count'|'title'|'open'>('count'),[sound,setSound]=useState(false);
 const audio=useRef<AudioContext|null>(null);
 useEffect(()=>{
  const forced=new URLSearchParams(location.search).has('intro');
  if(!forced&&(sessionStorage.getItem(KEY)||matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  sessionStorage.setItem(KEY,'1');
  const start=setTimeout(()=>setN(10),0);return()=>clearTimeout(start);
 },[]);
 useEffect(()=>{
  if(n===null||phase!=='count')return;
  if(n===0){const t=setTimeout(()=>setPhase('title'),TICK*.9);return()=>clearTimeout(t);}
  const t=setTimeout(()=>setN(n-1),TICK);return()=>clearTimeout(t);
 },[n,phase]);
 useEffect(()=>{if(phase!=='title')return;const t=setTimeout(()=>setPhase('open'),TITLE);return()=>clearTimeout(t);},[phase]);
 useEffect(()=>{if(phase!=='open')return;const t=setTimeout(()=>setN(null),1000);return()=>clearTimeout(t);},[phase]);
 useEffect(()=>{if(n===null)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();setPhase('open');}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key);},[n]);
 // One short tone per beat, a lower long one on zero.
 useEffect(()=>{
  const ctx=audio.current;if(!sound||!ctx||n===null||phase!=='count')return;
  const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime,zero=n===0;
  osc.type='sine';osc.frequency.value=zero?220:n<=3?1320:990;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(zero?.22:.1,now+.01);gain.gain.exponentialRampToValueAtTime(.0001,now+(zero?1.4:.12));
  osc.connect(gain).connect(ctx.destination);osc.start(now);osc.stop(now+(zero?1.5:.14));
 },[n,sound,phase]);
 useEffect(()=>()=>{audio.current?.close();},[]);
 // The garden waits behind the leader instead of rendering frames nobody can see; it resumes as the iris opens.
 useEffect(()=>{const root=document.documentElement;if(n!==null&&phase!=='open')root.dataset.intro='playing';else delete root.dataset.intro;return()=>{delete root.dataset.intro;};},[n,phase]);
 if(n===null)return null;
 const reel=worlds.filter(w=>w.image),world=reel.length?reel[(10-n)%reel.length]:null,skip=()=>setPhase('open');
 const toggleSound=(e:React.MouseEvent)=>{e.stopPropagation();if(!audio.current)audio.current=new AudioContext();audio.current.resume();setSound(s=>!s);};
 return <div className={`countdown is-${phase} ${n<=3?'is-final':''}`} role="dialog" aria-label="Intro countdown. Press Escape to skip." onClick={skip}>
  {world&&phase==='count'&&<div className="cd-flash" key={n} style={{backgroundImage:`url(${world.image})`}}/>}
  <div className="cd-grain" aria-hidden="true"/>
  {phase==='count'&&<div className="cd-stage" aria-hidden="true">
   <i className="cd-streak" key={`k${n}`}/>
   <div className="cd-leader">
    <i className="cd-ticks"/><i className="cd-ring"/><i className="cd-ring is-dash"/><i className="cd-ring is-inner"/>
    <i className="cd-cross"/>
    <span className="cd-sweep" key={`s${n}`} style={{animationDuration:`${TICK}ms`}}/>
    <strong key={`n${n}`} data-n={n}>{n}</strong>
   </div>
  </div>}
  {phase==='count'&&n>0&&world&&<p className="cd-caption" key={`c${n}`}><small>World {String(11-n).padStart(2,'0')} of {worlds.length}</small>{world.title}</p>}
  {phase!=='count'&&<div className="cd-title" aria-live="polite">
   <small>Arnz presents</small>
   <h2>Pure Exploration</h2>
   <p>{worlds.length} worlds, and the map keeps growing</p>
  </div>}
  <ol className="cd-beats" aria-hidden="true">{Array.from({length:10},(_,i)=><li key={i} className={phase!=='count'||10-i>n?'is-done':''}/>)}</ol>
  <i className="cd-bar is-top" aria-hidden="true"/><i className="cd-bar is-bottom" aria-hidden="true"/>
  <div className="cd-controls">
   <button type="button" className="cd-sound" aria-pressed={sound} onClick={toggleSound}>{sound?'Sound on':'Sound off'}</button>
   <button type="button" className="cd-skip" onClick={e=>{e.stopPropagation();skip();}}>Skip <kbd>Esc</kbd></button>
  </div>
 </div>;
}
