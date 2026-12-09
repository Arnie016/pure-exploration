'use client';
import {useMemo,useState,useSyncExternalStore} from 'react';
import {ArrowUpRight,Moon,Sparkles} from 'lucide-react';
import {eras,log,logStats,nightShift,perDay,rooms,type LogEntry,type Room} from '../log-entries';
import {projects,worldHref} from '../projects';
import './log.css';

type View='timeline'|'rooms'|'night';
const DAY=86400000;
const t0=Date.parse(logStats.first+'T00:00:00Z'),t1=Date.parse(logStats.last+'T00:00:00Z');
const SPAN=Math.round((t1-t0)/DAY)+1;
const dayIndex=(d:string)=>Math.round((Date.parse(d+'T00:00:00Z')-t0)/DAY);
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmt=(d:string,long=false)=>{const [,m,dd]=d.split('-');return `${+dd} ${MONTHS[+m-1]}${long?' 2026':''}`;};
const hue=(r:Room)=>rooms.find(x=>x.id===r)!.hue;
const roomLabel=(r:Room)=>rooms.find(x=>x.id===r)!.label;
const worldOf=(e:LogEntry)=>e.world?projects.find(p=>p.id===e.world):undefined;
const sorted=[...log].sort((a,b)=>a.date.localeCompare(b.date));
const fmtN=(n:number)=>n.toLocaleString('en-US');

/** The trace: one bar per day, square-root scaled so the quiet months still read. */
function Trace({active,onPick}:{active?:string;onPick:(d:string)=>void}){
 const max=Math.max(...Object.values(perDay));
 const W=SPAN*4,H=120;
 const days=Array.from({length:SPAN},(_,i)=>new Date(t0+i*DAY).toISOString().slice(0,10));
 const marks=sorted.map(e=>e.date).filter((d,i,a)=>a.indexOf(d)===i);
 return <figure className="log-trace">
  <svg viewBox={`0 0 ${W} ${H+34}`} preserveAspectRatio="none" role="img" aria-label={`Threads started per day, ${fmt(logStats.first)} to ${fmt(logStats.last)}. Peak of 400 on 13 April.`}>
   {eras.map((er,i)=>{const x=dayIndex(er.from)*4,w=(dayIndex(er.to)-dayIndex(er.from)+1)*4;return <g key={er.name}>
    <rect x={x} y={0} width={w} height={H} className={i%2?'era-band':'era-band alt'}/>
    <text x={x+6} y={w<120?14:H+28} className={w<120?'era-label is-top':'era-label'}>{er.name}</text>
   </g>;})}
   {days.map((d,i)=>{const n=perDay[d]??0;if(!n)return null;const h=Math.max(1.5,Math.sqrt(n/max)*(H-14));return <rect key={d} x={i*4} y={H-h} width={3} height={h} className={d===active?'bar is-on':'bar'}/>;})}
   {marks.map(d=>{const x=dayIndex(d)*4+1.5;return <g key={d} className={d===active?'pin is-on':'pin'} onClick={()=>onPick(d)}>
    <line x1={x} x2={x} y1={H} y2={H+10}/><circle cx={x} cy={H+12} r={2.4}/>
   </g>;})}
  </svg>
  <figcaption><span>{fmt(logStats.first,true)}</span><span>Threads started per day. Dots mark milestones below.</span><span>{fmt(logStats.last,true)}</span></figcaption>
 </figure>;
}

function Stamp({e}:{e:LogEntry}){
 const h=hue(e.room);let s=0;for(const c of e.title)s=(s*31+c.charCodeAt(0))>>>0;
 const rings=Array.from({length:6},(_,i)=>8+i*7+(s>>i&3));
 return <svg className="log-stamp" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="120" height="80" fill={`hsl(${h} 28% 12%)`}/>
  {rings.map((r,i)=><circle key={i} cx={20+(s%80)} cy={18+(s>>5)%44} r={r} fill="none" stroke={`hsl(${h} 60% ${50+i*5}% / ${.55-i*.07})`} strokeWidth={i?0.8:1.6}/>)}
  <text x="112" y="72" textAnchor="end" fill={`hsl(${h} 50% 70% / .5)`} fontSize="9" fontFamily="ui-monospace,monospace">{e.date.slice(5).replace('-','·')}</text>
 </svg>;
}

function Entry({e,big=false}:{e:LogEntry;big?:boolean}){
 const w=worldOf(e);
 return <article className={big?'log-entry is-big':'log-entry'} id={`d-${e.date}`} style={{['--h' as string]:hue(e.room)}}>
  <div className="log-entry-art">{w?.image?<img src={w.image} alt="" loading="lazy" decoding="async"/>:<Stamp e={e}/>}</div>
  <div className="log-entry-copy">
   <p className="log-entry-meta"><time dateTime={e.date}>{fmt(e.date)}</time><span>{roomLabel(e.room)}</span></p>
   <h3>{e.title}</h3>
   <p>{e.note}</p>
   <p className="log-entry-foot">{e.proof&&<span className="log-proof">{e.proof}</span>}{w&&<a href={worldHref(w)}>Open {w.title}<ArrowUpRight size={12}/></a>}</p>
  </div>
 </article>;
}

const subscribeHash=(cb:()=>void)=>{addEventListener('hashchange',cb);return()=>removeEventListener('hashchange',cb);};

export function LogPage(){
 const hash=useSyncExternalStore(subscribeHash,()=>location.hash.slice(1),()=>'');
 const view:View=hash==='rooms'||hash==='night'?hash:'timeline';
 const [room,setRoom]=useState<Room|'all'>('all');
 const [active,setActive]=useState<string>();
 const go=(v:View)=>{history.replaceState(null,'','#'+v);dispatchEvent(new HashChangeEvent('hashchange'));};
 const pick=(d:string)=>{setRoom('all');go('timeline');setActive(d);requestAnimationFrame(()=>document.getElementById('d-'+d)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'}));};
 const shown=useMemo(()=>sorted.filter(e=>room==='all'||e.room===room),[room]);
 const byEra=eras.map(er=>({er,items:shown.filter(e=>e.date>=er.from&&e.date<=er.to),total:Object.entries(perDay).filter(([d])=>d>=er.from&&d<=er.to).reduce((a,[,n])=>a+n,0)}));
 const maxRuns=nightShift[0].runs;
 return <main className="log">
  <header className="log-nav"><a href="/" className="log-brand"><Sparkles size={15}/>arnz.dev</a><nav aria-label="Main"><a href="/discover">Discover</a><a href="/worlds">Worlds</a><a href="/homage">Homage</a></nav></header>

  <section className="log-hero">
   <span className="log-kicker">THE LOG · MARCH TO DECEMBER 2026</span>
   <h1>{SPAN} days of building<br/><em>with agents, one trace.</em></h1>
   <p>Every coding-agent thread on Arnav’s Mac leaves a timestamp. This is that record, read back: what got started, what shipped, and the loops that kept working overnight. Counts come straight from the thread index. Private work, coursework and anything personal stays out.</p>
   <ul className="log-stats">
    <li><b>{fmtN(logStats.threads)}</b>threads</li>
    <li><b>{fmtN(logStats.automationRuns)}</b>scheduled runs</li>
    <li><b>{fmtN(logStats.handThreads)}</b>started by hand</li>
    <li><b>{log.length}</b>milestones kept</li>
   </ul>
  </section>

  <Trace active={active} onPick={pick}/>

  <div className="log-tabs" role="tablist" aria-label="View">
   {([['timeline','Timeline'],['rooms','Rooms'],['night','Night shift']] as [View,string][]).map(([v,l])=><button key={v} role="tab" aria-selected={view===v} onClick={()=>go(v)}>{v==='night'&&<Moon size={13}/>}{l}</button>)}
   {view==='timeline'&&<div className="log-chips" aria-label="Filter by room">
    <button aria-pressed={room==='all'} onClick={()=>setRoom('all')}>All</button>
    {rooms.map(r=><button key={r.id} aria-pressed={room===r.id} style={{['--h' as string]:r.hue}} onClick={()=>setRoom(r.id)}>{r.label}</button>)}
   </div>}
  </div>

  {view==='timeline'&&<section className="log-timeline">
   {byEra.map(({er,items,total})=>items.length?<div className="log-era" key={er.name}>
    <aside><span className="log-era-dates">{fmt(er.from)} – {fmt(er.to)}</span><h2>{er.name}</h2><p>{er.line}</p><p className="log-era-n"><b>{fmtN(total)}</b> threads</p></aside>
    <div className="log-era-list">{items.map(e=><Entry key={e.date+e.title} e={e}/>)}</div>
   </div>:null)}
  </section>}

  {view==='rooms'&&<section className="log-rooms">
   {rooms.map(r=>{const items=sorted.filter(e=>e.room===r.id);return <div className="log-room" key={r.id} style={{['--h' as string]:r.hue}}>
    <header><h2>{r.label}</h2><p>{r.blurb}</p><span>{items.length} pieces · {fmt(items[0].date)} to {fmt(items[items.length-1].date)}</span></header>
    <div className="log-room-grid">{items.map(e=><Entry key={e.date+e.title} e={e} big/>)}</div>
   </div>;})}
  </section>}

  {view==='night'&&<section className="log-night">
   <div className="log-night-copy"><h2>The night shift</h2><p>Scheduled automations that woke up every hour or every few hours and pushed one project forward without being asked. These are the busiest, by number of runs. Lanes for money, inboxes and coursework are left off.</p></div>
   <ol>{nightShift.map(a=><li key={a.name} style={{['--h' as string]:hue(a.room),['--w' as string]:a.runs/maxRuns}}><span className="log-night-name">{a.name}</span><span className="log-night-bar" aria-hidden="true"/><b>{a.runs}</b></li>)}</ol>
  </section>}

  <footer className="log-foot"><p>Read from the local Codex thread index and dated work folders on 9 Dec 2026. Titles and timestamps only; no transcripts are published. Thread counts include automated runs, so a busy day is not the same as a productive one.</p></footer>
 </main>;
}
