'use client';
import {Fragment,useEffect,useRef,useState} from 'react';
import {ArrowRight,ArrowUpRight,Footprints,Lock,Pause,Play,Sparkles} from 'lucide-react';
import {projects,nextWorlds,worldHref,physicsChapters,isChapter,type Project} from '../projects';
import {usePulse,track} from '../activity';
import {courseUrl,offers,offerLink,kitPrice} from '../offers';
import {starterDisclaimer} from '../starter-prompts';
import {WorldCinemaRail,worldCategories} from './world-cinema';
import {NewsletterSignup} from './newsletter-signup';
import {GithubIcon} from './github-icon';
import {CountdownIntro} from './countdown-intro';
import {SupportPill,openSupport} from './support-pill';
import './landing.css';

/** Placeholder brand: change here when the final name is chosen. */
export const SITE_NAME='Pure Exploration';
const GITHUB='https://github.com/Arnie016';
const X_URL='https://x.com/itsArnz';
const DWELL=8000;


/** Each world tints the page: science cool, games warm, films crimson; varies per world so the mood keeps shifting. */
const moodHue=(p:Project)=>{const base=p.category==='Understand'?200:p.category==='Play'?28:350;let h=0;for(const c of p.id)h=(h*31+c.charCodeAt(0))%60;return base+h-30;};

const faqs:[string,string][]=[
 ['Is it free?','Yes. Every world here is free to play in your browser, with no account. Memberships are planned for people who want the build notes and longer prompts, and none of the worlds will move behind them.'],
 ['Do I need a powerful computer?','Most worlds run on a recent laptop in Chrome, Edge, Safari or Firefox. The 3D games are happiest with a keyboard and mouse and a dedicated GPU; phones get the lighter labs and films.'],
 ['Are the science labs accurate?','Each lab says what it models and what it simplifies, right on its card. They use real equations where noted, with teaching visuals and compressed scales, so treat them as a way to build intuition rather than as measured data.'],
 ['How were these made?','By Arnav, working with AI coding agents such as Claude Code and Codex, plus a lot of testing and rework. Some cards show how many tokens a build used where that was recorded.'],
 ['Can I build my own version?','Open a world on the map and copy its free starter prompt into your own coding agent. You will end up with your own take, not a copy: expect many rounds of back-and-forth, and check licences for any models, sounds or fonts you add.'],
 ['What do memberships include?','The plan is a monthly build note (Supporter), prompt packs and walkthroughs (Workshop), and a member email channel with office hours (Collaborator). They are not on sale yet; join the newsletter to hear when they open.'],
 ['Do you collect my data?','No name or email is needed to explore. Visits, likes and favourites are counted per browser session to rank worlds, and Google Analytics runs only if you accept it. Your email goes to Buttondown only if you subscribe and confirm. The privacy page has the details.'],
 ['Can I suggest a world or collaborate?','Yes. Message @itsArnz on X, or join the newsletter and reply to any issue.'],
];

const live=projects.filter(p=>p.featured!==false&&p.category!=='Tools');
const textbook=[...live.filter(p=>p.id==='field-garden'),...physicsChapters.map(id=>live.find(p=>p.id===id)).filter((p):p is Project=>!!p)];
const genex=live.filter(p=>p.collection==='genex');
const jsonLd={'@context':'https://schema.org','@graph':[{'@type':'Person','name':'Arnav Salkade','alternateName':'Arnz','url':'https://arnz.dev','sameAs':[GITHUB,X_URL]},{'@type':'ItemList','name':'Playable worlds','itemListElement':live.filter(p=>!p.collection).map((p,i)=>({'@type':'ListItem','position':i+1,'item':{'@type':p.category==='Play'?'VideoGame':'CreativeWork','name':p.title,'description':p.subtitle,'url':'https://arnz.dev'+worldHref(p),...(p.image?{'image':'https://arnz.dev'+p.image}:{}),'creator':{'@type':'Person','name':'Arnav Salkade'}}}))}]};
const billboard=live.filter(p=>p.trailer&&p.image);

/** Full-bleed rotating trailer, the first thing a visitor sees. */
export function Billboard({worlds=billboard,compact=false,onWorld}:{worlds?:Project[];compact?:boolean;onWorld?:(p:Project)=>void}){
 const [index,setIndex]=useState(0),[paused,setPaused]=useState(()=>typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const video=useRef<HTMLVideoElement>(null);
 const world=worlds[index%worlds.length];
 useEffect(()=>{if(paused||worlds.length<2)return;const t=setTimeout(()=>setIndex(i=>(i+1)%worlds.length),DWELL);return()=>clearTimeout(t);},[index,paused,worlds.length]);
 useEffect(()=>{const v=video.current;if(!v)return;if(paused)v.pause();else void v.play().catch(()=>{});},[paused,index]);
 useEffect(()=>{if(world)onWorld?.(world);},[world,onWorld]);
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
 const {pulse}=usePulse('garden'),[mood,setMood]=useState<Project|null>(null);
 const count=(id:string)=>live.filter(p=>p.category===id).length;
 const trailers=live.filter(p=>p.trailer).length;
 const hue=mood?moodHue(mood):38;
 return <main className="landing" style={{'--mood':hue} as React.CSSProperties}>
  <div className="landing-aurora" aria-hidden="true"><i/><i/><i/>{mood?.image&&<b key={mood.id} style={{backgroundImage:`url(${mood.image})`}}/>}</div>
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(jsonLd)}}/>
  <SupportPill/>
  <header className="landing-nav">
   <a className="landing-brand" href="/"><Sparkles size={16}/><span>{SITE_NAME}</span></a>
   <nav aria-label="Main">
    <a href="/worlds">Worlds</a><a href="/">Garden</a><a href="/homage">Homage</a><a href="/log">Log</a><a href="#prompts">Prompts</a><a href="#support">Shop</a><a href="#faq">FAQ</a><a href="#notes">Newsletter</a><button className="landing-nav-support" onClick={openSupport}>Support</button>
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
     <a className="btn-ghost" href="/"><Footprints size={15}/>Walk the 3D garden</a>
    </div>
    <dl className="landing-stats">
     {worldCategories.map(c=><div key={c.id}><dt>{c.label}</dt><dd>{count(c.id)}</dd></div>)}
     <div><dt>With trailers</dt><dd>{trailers}</dd></div>
    </dl>
   </div>
   <Billboard onWorld={setMood}/>
  </section>

  <section className="landing-rails" aria-label="Worlds by shelf">
   {worldCategories.map(c=>{const group=live.filter(p=>p.category===c.id&&!p.collection&&!isChapter(p.id)&&p.id!=='field-garden');return group.length?<Fragment key={c.id}><WorldCinemaRail title={c.label} description={c.description} worlds={group} pulse={pulse}/>{c.id==='Play'&&textbook.length>0&&<WorldCinemaRail title="The physics textbook" description="Field Garden's fifty exhibits, plus the deep-dive labs as chapters." worlds={textbook} pulse={pulse}/>}</Fragment>:null;})}
   {genex.length>0&&<WorldCinemaRail title="The Genex arcade" description={`${genex.length} more browser games, hosted on Genex. Each opens in its own tab.`} worlds={genex} pulse={pulse}/>}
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
    <article className="is-locked"><h3><Lock size={14}/>Member prompt packs</h3><p>The longer prompts and step-by-step build notes behind each world. Included with Arnz Pro.</p><a href="#support">See memberships<ArrowRight size={14}/></a></article>
   </div>
   <p className="landing-fine">{starterDisclaimer}</p>
  </section>

  <section className="landing-support" id="support" aria-labelledby="support-h">
   <div className="landing-section-head"><span>SUPPORT THE WORLDS</span><h2 id="support-h">Support the work, take the workshop home</h2><p>Every world stays free to play. Pro members get the workshop behind them, and every world has its own build kit for {kitPrice}.</p><button className="btn-primary landing-support-cta" onClick={openSupport}>Support Arnav</button></div>
   <div className="tier-grid">{offers.filter(o=>o.id!=='pro-yearly').map(o=>{const link=offerLink(o.id);return <article key={o.id} className={o.kind==='membership'?'is-featured':''}><header><h3>{o.title}</h3><span>{o.price}{o.cadence&&<small>{o.cadence}</small>}</span></header><p className="tier-caption">{o.blurb}</p><ul>{o.includes.map(b=><li key={b}>{b}</li>)}</ul>{link?<div className="tier-actions"><a className={o.kind==='membership'?'btn-primary':'btn-ghost'} href={link} target="_blank" rel="noreferrer">{o.kind==='donation'?'Leave a tip':o.kind==='membership'?'Join monthly':'Buy bundle'}<ArrowUpRight size={14}/></a>{o.id==='pro'&&offerLink('pro-yearly')&&<a className="btn-ghost" href={offerLink('pro-yearly')!} target="_blank" rel="noreferrer">Yearly US$48</a>}</div>:<p className="tier-note">Opening soon. Join the newsletter to hear first.</p>}</article>;})}
    <article className="tier-course"><header><h3>The course</h3><span>Udemy</span></header><p className="tier-caption">AI agent workflows with Codex</p><ul><li>How these worlds are planned, prompted and shipped.</li><li>Sold and delivered by Udemy as a separate purchase.</li></ul><a href={courseUrl} target="_blank" rel="noreferrer" className="btn-ghost">View on Udemy<ArrowUpRight size={14}/></a></article>
   </div>
  </section>

  <section className="landing-faq" id="faq" aria-labelledby="faq-h">
   <div className="landing-section-head"><span>QUESTIONS</span><h2 id="faq-h">Before you step in</h2></div>
   <div className="faq-list">{faqs.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
  </section>

  <section className="landing-notes" id="notes" aria-label="Newsletter"><NewsletterSignup/></section>

  <footer className="landing-footer">
   <span>{SITE_NAME} · original worlds by Arnav</span>
   <nav aria-label="Footer"><a href={X_URL} target="_blank" rel="noreferrer">X @itsArnz</a><a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a><a href="/privacy">Privacy</a><a href="/leaderboard">Explorers</a><a href="/homage">Homage Hall</a><a href="/log">The Log</a></nav>
  </footer>
 </main>;
}
