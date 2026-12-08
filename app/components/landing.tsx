'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,ArrowUpRight,Footprints,Lock,Pause,Play,Sparkles} from 'lucide-react';
import {projects,nextWorlds,worldHref,type Project} from '../projects';
import {usePulse,track} from '../activity';
import {courseUrl,membershipTiers} from '../offers';
import {starterDisclaimer} from '../starter-prompts';
import {WorldCinemaRail,worldCategories} from './world-cinema';
import {NewsletterSignup} from './newsletter-signup';
import {GithubIcon} from './github-icon';
import './landing.css';

/** Placeholder brand: change here when the final name is chosen. */
export const SITE_NAME='Pure Exploration';
const GITHUB='https://github.com/Arnie016';
const X_URL='https://x.com/itsArnz';
const DWELL=8000;

const live=projects.filter(p=>p.featured!==false&&p.category!=='Tools');
const billboard=live.filter(p=>p.trailer&&p.image);

/** Full-bleed rotating trailer, the first thing a visitor sees. */
export function Billboard({worlds=billboard,compact=false}:{worlds?:Project[];compact?:boolean}){
 const [index,setIndex]=useState(0),[paused,setPaused]=useState(()=>typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const video=useRef<HTMLVideoElement>(null);
 const world=worlds[index%worlds.length];
 useEffect(()=>{if(paused||worlds.length<2)return;const t=setTimeout(()=>setIndex(i=>(i+1)%worlds.length),DWELL);return()=>clearTimeout(t);},[index,paused,worlds.length]);
 useEffect(()=>{const v=video.current;if(!v)return;if(paused)v.pause();else void v.play().catch(()=>{});},[paused,index]);
 if(!world)return null;
 const category=worldCategories.find(c=>c.id===world.category)?.label;
 return <section className={`billboard ${compact?'is-compact':''}`} aria-roledescription="carousel" aria-label="Featured worlds">
  <div className="billboard-media" key={world.id}>
   <img src={world.image} alt="" aria-hidden="true"/>
   <video ref={video} src={world.trailer} muted playsInline loop autoPlay={!paused} preload="metadata" aria-hidden="true" tabIndex={-1}/>
  </div>
  <div className="billboard-shade"/>
  <div className="billboard-copy" aria-live="polite">
   <span className="billboard-eyebrow">{category} · {index+1} / {worlds.length}</span>
   <h2>{world.title}</h2>
   <p>{world.subtitle}</p>
   <div className="billboard-actions">
    <a className="btn-primary" href={worldHref(world)} onClick={()=>track('project_open',world.id)}><Play size={16} fill="currentColor"/>Enter world</a>
    <button className="btn-ghost" onClick={()=>setPaused(p=>!p)} aria-label={paused?'Play featured trailers':'Pause featured trailers'}>{paused?<Play size={15}/>:<Pause size={15}/>}{paused?'Play':'Pause'}</button>
   </div>
  </div>
  <div className="billboard-dots" role="tablist" aria-label="Choose a featured world">
   {worlds.map((w,i)=><button key={w.id} role="tab" aria-selected={i===index} aria-label={w.title} onClick={()=>setIndex(i)}><span style={i===index&&!paused?{animationDuration:`${DWELL}ms`}:undefined}/></button>)}
  </div>
 </section>;
}

export function Landing(){
 const {pulse}=usePulse('garden');
 const count=(id:string)=>live.filter(p=>p.category===id).length;
 const trailers=live.filter(p=>p.trailer).length;
 return <main className="landing">
  <header className="landing-nav">
   <a className="landing-brand" href="/"><Sparkles size={16}/><span>{SITE_NAME}</span></a>
   <nav aria-label="Main">
    <a href="/worlds">Worlds</a><a href="/garden">Garden</a><a href="#prompts">Prompts</a><a href="#support">Support</a><a href="#notes">Newsletter</a>
    <a href={GITHUB} target="_blank" rel="noreferrer" aria-label="GitHub"><GithubIcon/></a>
   </nav>
  </header>

  <section className="landing-hero">
   <div className="landing-hero-copy">
    <span className="landing-kicker">PLAYABLE WORLDS BY ARNAV</span>
    <h1>Science you can <em>step inside.</em> Games you can <em>take apart.</em></h1>
    <p>{live.length} original worlds built with AI coding agents: physics labs, survival games, films and simulations. Free in the browser, no account needed.</p>
    <div className="landing-hero-actions">
     <a className="btn-primary" href="/worlds">Browse all worlds<ArrowRight size={16}/></a>
     <a className="btn-ghost" href="/garden"><Footprints size={15}/>Walk the 3D garden</a>
    </div>
    <dl className="landing-stats">
     {worldCategories.map(c=><div key={c.id}><dt>{c.label}</dt><dd>{count(c.id)}</dd></div>)}
     <div><dt>With trailers</dt><dd>{trailers}</dd></div>
    </dl>
   </div>
   <Billboard/>
  </section>

  <section className="landing-rails" aria-label="Worlds by shelf">
   {worldCategories.map(c=>{const group=live.filter(p=>p.category===c.id);return group.length?<WorldCinemaRail key={c.id} title={c.label} description={c.description} worlds={group} pulse={pulse}/>:null;})}
   <a className="landing-all" href="/worlds">See every world, the map, orbit and reel views<ArrowUpRight size={15}/></a>
  </section>

  <section className="landing-workshop" aria-labelledby="workshop-h">
   <div className="landing-section-head"><span>IN THE WORKSHOP</span><h2 id="workshop-h">What's being built next</h2></div>
   <div className="workshop-grid">{nextWorlds.map(w=><article key={w.title}><small>{w.tag}</small><h3>{w.title}</h3><p>{w.text}</p></article>)}</div>
  </section>

  <section className="landing-prompts" id="prompts" aria-labelledby="prompts-h">
   <div className="landing-section-head"><span>STARTER PROMPTS</span><h2 id="prompts-h">Build your own version</h2><p>Every world comes with a free starter prompt you can paste into Claude Code, Codex or another coding agent. Open any world's briefing on the map to copy it.</p></div>
   <div className="prompt-cards">
    <article><h3>Free starter</h3><p>The world's idea, look and core loop, written as a first prompt for your agent.</p><a href="/worlds">Pick a world<ArrowRight size={14}/></a></article>
    <article className="is-locked"><h3><Lock size={14}/>Member prompt packs</h3><p>The longer prompts and step-by-step build notes behind each world. Coming with the Workshop membership.</p><a href="#support">See memberships<ArrowRight size={14}/></a></article>
   </div>
   <p className="landing-fine">{starterDisclaimer}</p>
  </section>

  <section className="landing-support" id="support" aria-labelledby="support-h">
   <div className="landing-section-head"><span>SUPPORT THE WORLDS</span><h2 id="support-h">Every world stays free</h2><p>Memberships are planned and not on sale yet. Join the newsletter to hear when they open.</p></div>
   <div className="tier-grid">{membershipTiers.map(t=><article key={t.id}><header><h3>{t.title}</h3><span>US${t.price}<small>/mo</small></span></header><p className="tier-caption">{t.caption}</p><ul>{t.benefits.map(b=><li key={b}>{b}</li>)}</ul><p className="tier-note">{t.availability}</p></article>)}
    <article className="tier-course"><header><h3>The course</h3><span>Udemy</span></header><p className="tier-caption">AI agent workflows with Codex</p><ul><li>How these worlds are planned, prompted and shipped.</li><li>Sold and delivered by Udemy as a separate purchase.</li></ul><a href={courseUrl} target="_blank" rel="noreferrer" className="btn-ghost">View on Udemy<ArrowUpRight size={14}/></a></article>
   </div>
  </section>

  <section className="landing-notes" id="notes" aria-label="Newsletter"><NewsletterSignup/></section>

  <footer className="landing-footer">
   <span>{SITE_NAME} · original worlds by Arnav</span>
   <nav aria-label="Footer"><a href={X_URL} target="_blank" rel="noreferrer">X @itsArnz</a><a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a><a href="/privacy">Privacy</a><a href="/leaderboard">Explorers</a></nav>
  </footer>
 </main>;
}
