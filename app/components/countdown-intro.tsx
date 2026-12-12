'use client';
import {useEffect,useRef,useState} from 'react';
import {type Project} from '../projects';
import './countdown-intro.css';

const TICK=560,TITLE=1900,FLY=1500,KEY='pe-intro-seen';

/**
 * An original cinema-style leader: letterbox, rotating gauge, a giant numeral per beat and one world flashed behind it,
 * then a title card before the iris opens on the garden. Click, Esc, Enter or Space skips at any moment.
 * Sound is opt-in (browsers block audio before a gesture), so the toggle doubles as the gesture.
 */
export function CountdownIntro({worlds}:{worlds:Project[]}){
 const toned=useRef<number|null>(null);
 const [n,setN]=useState<number|null>(null),[phase,setPhase]=useState<'fly'|'count'|'dive'|'title'|'open'>('fly'),[sound,setSound]=useState(false);
 const audio=useRef<AudioContext|null>(null);
 useEffect(()=>{
  const forced=new URLSearchParams(location.search).has('intro');
  if(!forced&&(sessionStorage.getItem(KEY)||matchMedia('(prefers-reduced-motion: reduce)').matches))return;
  sessionStorage.setItem(KEY,'1');
  // Mark the intro as playing straight away, so the garden holds its frames and the lobby guide knows to wait for the leader.
  document.documentElement.dataset.intro='playing';
  // Warm the ten frames before the first beat so no beat flashes black.
  for(const w of worlds.filter(w=>w.image).slice(0,10)){const img=new Image();img.decoding='async';img.src=w.image!;}
  const start=setTimeout(()=>setN(10),0);return()=>clearTimeout(start);
 // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per page load
 },[]);
 useEffect(()=>{
  if(n===null||(phase!=='count'&&phase!=='dive'))return;
  // Beat five: the leader turns transparent and the count carries on over the live garden as the camera descends.
  if(n===5&&phase==='count'){setPhase('dive');return;}
  if(n===0){const t=setTimeout(()=>setPhase('title'),TICK*.9);return()=>clearTimeout(t);}
  const t=setTimeout(()=>setN(n-1),TICK);return()=>clearTimeout(t);
 },[n,phase]);
 // Opener: a fly-through of world cards, then the count starts.
 useEffect(()=>{if(n===null||phase!=='fly')return;const t=setTimeout(()=>setPhase('count'),FLY);return()=>clearTimeout(t);},[n,phase]);
 useEffect(()=>{if(phase!=='title')return;const t=setTimeout(()=>setPhase('open'),TITLE);return()=>clearTimeout(t);},[phase]);
 useEffect(()=>{if(phase!=='open')return;const t=setTimeout(()=>setN(null),1000);return()=>clearTimeout(t);},[phase]);
 useEffect(()=>{if(n===null)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();setPhase('open');}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key);},[n]);
 // One short tone per beat, a lower long one on zero.
 useEffect(()=>{
  const ctx=audio.current;if(!sound||!ctx||n===null||(phase!=='count'&&phase!=='dive')||toned.current===n)return;toned.current=n;
  const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime,zero=n===0;
  osc.type='sine';osc.frequency.value=zero?220:n<=3?1320:990;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(zero?.22:.1,now+.01);gain.gain.exponentialRampToValueAtTime(.0001,now+(zero?1.4:.12));
  osc.connect(gain).connect(ctx.destination);osc.start(now);osc.stop(now+(zero?1.5:.14));
  // A filtered-noise riser over the last beats and a sub drop on zero.
  if(n<=3||zero){const len=Math.floor(ctx.sampleRate*(zero?1.6:.5)),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(zero?Math.exp(-i/len*5):i/len);
   const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=buf;bp.type=zero?'lowpass':'bandpass';bp.frequency.setValueAtTime(zero?900:400+(3-n)*500,now);bp.frequency.exponentialRampToValueAtTime(zero?80:2400+(3-n)*900,now+(zero?1.4:.5));g.gain.value=zero?.5:.08;src.connect(bp).connect(g).connect(ctx.destination);src.start(now);}
  if(zero){const sub=ctx.createOscillator(),sg=ctx.createGain();sub.type='sine';sub.frequency.setValueAtTime(90,now);sub.frequency.exponentialRampToValueAtTime(32,now+1.2);sg.gain.setValueAtTime(.5,now);sg.gain.exponentialRampToValueAtTime(.0001,now+1.6);sub.connect(sg).connect(ctx.destination);sub.start(now);sub.stop(now+1.7);}
 },[n,sound,phase]);
 useEffect(()=>()=>{audio.current?.close();},[]);
 // The garden waits behind the leader instead of rendering frames nobody can see; it resumes as the iris opens.
 useEffect(()=>{const root=document.documentElement;if(n!==null&&(phase==='fly'||phase==='count'))root.dataset.intro='playing';else if(n!==null&&(phase==='dive'||phase==='title'))root.dataset.intro='diving';else if(phase==='open')delete root.dataset.intro;},[n,phase]);
 useEffect(()=>()=>{delete document.documentElement.dataset.intro;},[]);
 if(n===null)return null;
 const reel=worlds.filter(w=>w.image),world=reel.length?reel[(10-n)%reel.length]:null,skip=()=>setPhase('open');
 const toggleSound=(e:React.MouseEvent)=>{e.stopPropagation();if(!audio.current)audio.current=new AudioContext();audio.current.resume();setSound(s=>!s);};
 return <div className={`countdown is-${phase} ${n<=3?'is-final':''}`} role="dialog" aria-label="Intro countdown. Press Escape to skip." onClick={skip}>
  {phase==='fly'&&<div className="cd-tunnel" aria-hidden="true" style={{animationDuration:`${FLY}ms`}}>{reel.slice(0,18).map((w,i)=>{const a=i*2.4,r=280+(i%3)*140;return <i key={w.id} style={{backgroundImage:`url(${w.image})`,transform:`translate3d(${Math.cos(a)*r}px,${Math.sin(a)*r*.62}px,${-600-i*340}px)`}}/>;})}<b/></div>}
  {world&&phase==='count'&&<div className="cd-flash" key={n} style={{backgroundImage:`url(${world.image})`}}/>}
  {phase==='dive'&&<i className="cd-burst" aria-hidden="true"/>}
  <div className="cd-grain" aria-hidden="true"/>
  {(phase==='count'||phase==='dive')&&<div className="cd-stage" aria-hidden="true">
   <i className="cd-streak" key={`k${n}`}/>
   <div className="cd-leader">
    <i className="cd-ticks"/><i className="cd-ring"/><i className="cd-ring is-dash"/><i className="cd-ring is-inner"/>
    <i className="cd-cross"/>
    <span className="cd-sweep" key={`s${n}`} style={{animationDuration:`${TICK}ms`}}/>
    <strong key={`n${n}`} data-n={n} className={world?'has-art':''} style={world?{backgroundImage:`linear-gradient(180deg,#fff6 0%,#0000 45%,#0006 100%),url(${world.image})`}:undefined}>{n}</strong>
   </div>
  </div>}
  {(phase==='count'||phase==='dive')&&n>0&&world&&<p className="cd-caption" key={`c${n}`}><small>World {String(11-n).padStart(2,'0')} of {worlds.length} · {world.tag?.split('·')[0]?.trim()||world.category}</small>{world.title}</p>}
  {(phase==='title'||phase==='open')&&<div className="cd-title" aria-live="polite">
   <small>Arnz presents</small>
   <h2>Pure Exploration</h2>
   <p>{worlds.length} worlds, and the map keeps growing</p>
  </div>}
  <ol className="cd-beats" aria-hidden="true">{Array.from({length:10},(_,i)=><li key={i} className={phase==='title'||phase==='open'||((phase==='count'||phase==='dive')&&10-i>n)?'is-done':''}/>)}</ol>
  <i className="cd-bar is-top" aria-hidden="true"/><i className="cd-bar is-bottom" aria-hidden="true"/>
  <div className="cd-controls">
   <button type="button" className="cd-sound" aria-pressed={sound} onClick={toggleSound}>{sound?'Sound on':'Sound off'}</button>
   <button type="button" className="cd-skip" onClick={e=>{e.stopPropagation();skip();}}>Skip <kbd>Esc</kbd></button>
  </div>
 </div>;
}
