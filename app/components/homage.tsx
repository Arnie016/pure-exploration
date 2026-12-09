'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,ArrowUpRight,Code2,Play,Search,Sparkles,X as Close} from 'lucide-react';
import {homage,homageCats,SEED_LIST,type HomageCat,type HomageEntry} from '../homage-entries';
import {projects,worldHref} from '../projects';
import {GithubIcon} from './github-icon';
import './homage.css';

type Filter='all'|'here'|'source'|HomageCat;
const HUE:Record<HomageCat,number>={game:28,world:190,web:96,film:340,video:262};
const catLabel=(c:HomageCat)=>homageCats.find(k=>k.id===c)?.label??c;
const handleUrl=(h:string)=>`https://x.com/${h}`;
const hostOf=(u:string)=>{try{return new URL(u).host.replace(/^www\./,'');}catch{return u;}};
const isStatus=(u?:string)=>!!u&&/\/status\/\d+/.test(u);
const opensHere=(e:HomageEntry)=>!!e.play&&e.frame!==false;
const num=(i:number)=>String(i+1).padStart(3,'0');

/** Deterministic contour plate per piece, so every card has its own art without borrowing the maker's media. */
function seeded(id:string){let h=2166136261;for(const c of id){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return()=>{h^=h<<13;h^=h>>>17;h^=h<<5;return((h>>>0)%10000)/10000;};}
function Plate({e}:{e:HomageEntry}){
 const r=seeded(e.id),hue=HUE[e.cat]+Math.round(r()*24-12);
 const lines=Array.from({length:9},(_,i)=>{const y=22+i*9,a=4+r()*10,f=1+r()*2.4,p=r()*6;let d=`M0 ${y}`;for(let xx=0;xx<=200;xx+=10)d+=` L${xx} ${(y+Math.sin(xx/200*Math.PI*f+p)*a).toFixed(1)}`;return d;});
 const sx=30+r()*140,sy=20+r()*40,sr=8+r()*16;
 return <svg className="homage-plate" viewBox="0 0 200 112" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="200" height="112" fill={`hsl(${hue} 30% 11%)`}/>
  <circle cx={sx} cy={sy} r={sr} fill={`hsl(${hue} 70% 62% / .9)`}/>
  <circle cx={sx} cy={sy} r={sr*2.2} fill="none" stroke={`hsl(${hue} 70% 62% / .18)`}/>
  {lines.map((d,i)=><path key={i} d={d} fill="none" stroke={`hsl(${hue} ${40+i*4}% ${46+i*4}% / ${.25+i*.07})`} strokeWidth={i%3===0?1.4:.8}/>)}
 </svg>;
}

function access(e:HomageEntry){
 if(opensHere(e))return {label:'Opens here',cls:'is-here'};
 if(e.play)return {label:`On ${hostOf(e.play)}`,cls:'is-away'};
 if(e.source)return {label:'Source to run',cls:'is-source'};
 return {label:e.lead?'Post link coming':'Watch on X',cls:'is-video'};
}

function XPost({url}:{url:string}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const w=window as unknown as {twttr?:{widgets:{load:(el?:HTMLElement)=>void}}};
  const run=()=>w.twttr?.widgets.load(ref.current??undefined);
  if(w.twttr){run();return;}
  let s=document.querySelector<HTMLScriptElement>('script[data-x-widgets]');
  if(!s){s=document.createElement('script');s.src='https://platform.twitter.com/widgets.js';s.async=true;s.dataset.xWidgets='1';document.body.appendChild(s);}
  s.addEventListener('load',run,{once:true});
 },[url]);
 return <div className="homage-xpost" ref={ref}><blockquote className="twitter-tweet" data-theme="dark" data-dnt="true"><a href={url.replace('https://x.com','https://twitter.com')}>Loading the post from X…</a></blockquote></div>;
}

function Stage({e}:{e:HomageEntry}){
 const [live,setLive]=useState(false),[post,setPost]=useState(false);
 if(live&&e.play)return <div className="homage-stage is-live">
  <iframe src={e.play} title={`${e.title} by @${e.maker}`} allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope; xr-spatial-tracking" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms allow-popups-to-escape-sandbox" referrerPolicy="strict-origin-when-cross-origin" loading="lazy"/>
  <p className="homage-stage-hint">Running live from {hostOf(e.play)}. Blank screen? Some sites refuse to be shown inside other pages. <a href={e.play} target="_blank" rel="noreferrer">Open it on their site<ArrowUpRight size={12}/></a></p>
 </div>;
 if(post&&e.post)return <div className="homage-stage is-post"><XPost url={e.post}/></div>;
 return <div className="homage-stage">
  <Plate e={e}/>
  <div className="homage-stage-cta">
   {opensHere(e)&&<button className="homage-btn is-primary" onClick={()=>setLive(true)}><Play size={15} fill="currentColor"/>Step inside</button>}
   {e.play&&!opensHere(e)&&<a className="homage-btn is-primary" href={e.play} target="_blank" rel="noreferrer">Open on {hostOf(e.play)}<ArrowUpRight size={15}/></a>}
   {isStatus(e.post)&&<button className="homage-btn" onClick={()=>setPost(true)}>Watch the original post</button>}
   {!isStatus(e.post)&&e.post&&<a className="homage-btn" href={e.post} target="_blank" rel="noreferrer">See @{e.maker} on X<ArrowUpRight size={15}/></a>}
  </div>
  <p className="homage-stage-fine">{opensHere(e)?`Loads from ${hostOf(e.play!)} only when you press play. Nothing is copied to this site.`:e.play?'This host doesn’t allow embedding, so it opens in a new tab.':isStatus(e.post)?'The post loads from X itself when you ask for it.':'We’re still finding the exact post.'}</p>
 </div>;
}

function Room({e,index,onClose,onStep}:{e:HomageEntry;index:number;onClose:()=>void;onStep:(d:number)=>void}){
 const close=useRef<HTMLButtonElement>(null);
 useEffect(()=>{close.current?.focus();const k=(ev:KeyboardEvent)=>{if(ev.key==='Escape')onClose();if((ev.target as HTMLElement)?.tagName==='IFRAME')return;if(ev.key==='ArrowRight')onStep(1);if(ev.key==='ArrowLeft')onStep(-1);};addEventListener('keydown',k);const o=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{removeEventListener('keydown',k);document.body.style.overflow=o;};},[onClose,onStep]);
 return <div className="homage-room" role="dialog" aria-modal="true" aria-labelledby="homage-room-title">
  <button className="homage-room-scrim" onClick={onClose} aria-label="Close" tabIndex={-1}/>
  <div className="homage-room-inner">
   <Stage key={e.id} e={e}/>
   <aside className="homage-label">
    <div className="homage-label-top"><span>№ {num(index)} · {catLabel(e.cat)}</span><button ref={close} onClick={onClose} aria-label="Close"><Close size={18}/></button></div>
    <h2 id="homage-room-title">{e.title}</h2>
    <a className="homage-maker" href={handleUrl(e.maker)} target="_blank" rel="noreferrer">by <b>@{e.maker}</b></a>
    <p className="homage-note">{e.note}</p>
    <a className="homage-btn is-follow" href={handleUrl(e.maker)} target="_blank" rel="noreferrer">Follow @{e.maker} on X<ArrowUpRight size={14}/></a>
    <dl className="homage-links">
     {e.play&&<><dt>Live piece</dt><dd><a href={e.play} target="_blank" rel="noreferrer">{hostOf(e.play)}<ArrowUpRight size={12}/></a></dd></>}
     {e.source&&<><dt>Source</dt><dd><a href={e.source} target="_blank" rel="noreferrer"><GithubIcon/>{e.source.replace('https://github.com/','')}</a></dd></>}
     {e.post&&<><dt>Original post</dt><dd><a href={e.post} target="_blank" rel="noreferrer">{isStatus(e.post)?'x.com post':'x.com profile'}<ArrowUpRight size={12}/></a></dd></>}
    </dl>
    <p className="homage-provenance">{e.lead?'Spotted in Arnav’s feed. The description is the maker’s own claim; we haven’t verified it.':<>Found via <a href={SEED_LIST} target="_blank" rel="noreferrer">awesome-fable-5.2</a> (CC0). The description is the maker’s claim.</>} All rights stay with the maker. <a href="https://x.com/itsArnz" target="_blank" rel="noreferrer">Yours? Ask to edit or remove it.</a></p>
    <div className="homage-step"><button onClick={()=>onStep(-1)} aria-label="Previous piece"><ArrowLeft size={16}/></button><span>{num(index)}</span><button onClick={()=>onStep(1)} aria-label="Next piece"><ArrowRight size={16}/></button></div>
   </aside>
  </div>
 </div>;
}

const salon=homageCats.flatMap(c=>homage.filter(e=>e.cat===c.id&&!e.lead).slice(0,c.id==='game'||c.id==='world'?2:1)).slice(0,6);
const house=projects.filter(p=>p.image&&p.featured!==false&&!p.collection&&(p.category==='Play'||p.category==='Understand')).slice(0,4);

export function HomageHall(){
 const [filter,setFilter]=useState<Filter>('all'),[q,setQ]=useState(''),[open,setOpen]=useState<string|null>(null);
 const shown=useMemo(()=>{const t=q.trim().toLowerCase();return homage.filter(e=>(filter==='all'||(filter==='here'?opensHere(e):filter==='source'?!!e.source:e.cat===filter))&&(!t||`${e.title} ${e.maker} ${e.note} ${catLabel(e.cat)}`.toLowerCase().includes(t)));},[filter,q]);
 const counts=useMemo(()=>({all:homage.length,here:homage.filter(opensHere).length,source:homage.filter(e=>e.source).length,...Object.fromEntries(homageCats.map(c=>[c.id,homage.filter(e=>e.cat===c.id).length]))}) as Record<Filter,number>,[]);
 const makers=useMemo(()=>new Set(homage.map(e=>e.maker.toLowerCase())).size,[]);
 useEffect(()=>{const read=()=>{const id=location.hash.slice(1);setOpen(homage.some(e=>e.id===id)?id:null);};read();addEventListener('hashchange',read);return()=>removeEventListener('hashchange',read);},[]);
 const go=useCallback((id:string|null)=>{if(id)history.replaceState(null,'','#'+id);else history.replaceState(null,'',location.pathname+location.search);setOpen(id);},[]);
 const list=shown.some(e=>e.id===open)?shown:homage;
 const at=list.findIndex(e=>e.id===open);
 const step=useCallback((d:number)=>{if(at<0)return;go(list[(at+d+list.length)%list.length].id);},[at,list,go]);
 const chips:{id:Filter;label:string}[]=[{id:'all',label:'Everything'},{id:'here',label:'Opens here'},{id:'source',label:'Has source'},...homageCats];
 return <main className="homage">
  <header className="homage-nav"><a href="/" className="homage-brand"><Sparkles size={15}/>arnz.dev</a><nav aria-label="Main"><a href="/discover">Discover</a><a href="/worlds">Arnav’s worlds</a><a href="#house">House collection</a></nav></header>
  <section className="homage-hero">
   <div className="homage-hero-copy">
   <span className="homage-kicker">HOMAGE HALL</span>
   <h1>Made by other people.<br/><em>Hung here with credit.</em></h1>
   <p>A running wall of the best things people have built with Claude. Every piece names its maker and links to them. Where the maker published a live version, you can step inside it right here instead of bouncing to X.</p>
   <ul className="homage-stats"><li><b>{counts.all}</b> pieces</li><li><b>{makers}</b> makers</li><li><b>{counts.here}</b> open here</li><li><b>{counts.source}</b> with source</li></ul>
   </div>
   <div className="homage-salon" aria-label="A few pieces from the wall">{salon.map((e,i)=><button key={e.id} className={`homage-salon-frame f${i}`} onClick={()=>go(e.id)} aria-label={`${e.title} by @${e.maker}`}><Plate e={e}/><span>@{e.maker}</span></button>)}</div>
  </section>
  <div className="homage-tools">
   <label className="homage-search"><Search size={16}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search pieces or makers: voxel, shooter, @emollick…" aria-label="Search the hall"/></label>
   <div className="homage-chips" role="group" aria-label="Filter">{chips.map(c=><button key={c.id} aria-pressed={filter===c.id} onClick={()=>setFilter(c.id)}>{c.label}<span>{counts[c.id]}</span></button>)}</div>
  </div>
  {shown.length?<ol className="homage-grid">{shown.map(e=>{const a=access(e),i=homage.indexOf(e);return <li key={e.id}><button className="homage-card" onClick={()=>go(e.id)} aria-label={`${e.title} by @${e.maker}. ${a.label}`}>
   <div className="homage-card-art"><Plate e={e}/><span className="homage-card-cat">{catLabel(e.cat)}</span><span className={`homage-card-access ${a.cls}`}>{opensHere(e)&&<Play size={10} fill="currentColor"/>}{e.source&&!e.play&&<Code2 size={11}/>}{a.label}</span></div>
   <div className="homage-card-label"><span className="homage-card-num">№ {num(i)}</span><h3>{e.title}</h3><span className="homage-card-maker">@{e.maker}</span></div>
  </button></li>;})}</ol>:<p className="homage-empty">Nothing on the wall matches “{q}”. <button onClick={()=>{setQ('');setFilter('all');}}>Clear the search</button></p>}
  <section className="homage-house" id="house" aria-labelledby="house-h">
   <div><span className="homage-kicker">HOUSE COLLECTION</span><h2 id="house-h">And a few rooms of my own</h2><p>I’m Arnav. I build playable science labs and games with Claude Code and Codex, and this hall is my thank-you to the people whose work keeps raising the bar.</p><a className="homage-btn" href="/worlds">Walk all my worlds<ArrowRight size={15}/></a></div>
   <ul>{house.map(p=><li key={p.id}><a href={worldHref(p)}><img src={p.image} alt="" loading="lazy"/><span>{p.title}</span><small>{p.tag}</small></a></li>)}</ul>
  </section>
  <footer className="homage-foot"><p>Know a piece that belongs here, or made one? <a href="https://x.com/itsArnz" target="_blank" rel="noreferrer">Send it to @itsArnz</a>. Live pieces load from their makers’ own sites; no videos or assets are copied here. Seeded from <a href={SEED_LIST} target="_blank" rel="noreferrer">awesome-fable-5.2</a> (CC0).</p></footer>
  {open&&at>=0&&<Room e={list[at]} index={homage.indexOf(list[at])} onClose={()=>go(null)} onStep={step}/>}
 </main>;
}
