'use client';
import {useState} from 'react';
import {kitLink,offerLink,kitPrice} from '../offers';
import {ArrowUpRight,Check,Copy,Lock} from 'lucide-react';
import {type Project,worldHref} from '../projects';
import {track} from '../activity';
import {starterPrompt,starterDisclaimer,memberPrompts} from '../starter-prompts';
import './world-briefing.css';

/** Copy a free starter prompt; member prompts appear locked. Used in the hover peek and the map's pre-entry card. */
export function StarterPrompt({project,compact=false}:{project:Project;compact?:boolean}){
 const [copied,setCopied]=useState(false),[open,setOpen]=useState(false);
 const copy=async()=>{try{await navigator.clipboard.writeText(starterPrompt(project));setCopied(true);track('share',project.id);setTimeout(()=>setCopied(false),2200);}catch{setOpen(true);}};
 return <div className={`starter ${compact?'is-compact':''}`}>
  <div className="starter-row">
   <button className="starter-copy" onClick={copy} aria-live="polite">{copied?<><Check size={13}/>Copied. Paste into Claude Code</>:<><Copy size={13}/>Copy a free starter prompt</>}</button>
   <button className="starter-peek" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>{open?'Hide':'Read it'}</button>
  </div>
  {open&&<pre className="starter-text">{starterPrompt(project)}</pre>}
  <p className="starter-note">{starterDisclaimer}</p>
  {(()=>{const kit=kitLink(project.id),pro=offerLink('pro');return kit||pro?<div className="starter-buy">{kit&&<a href={kit} target="_blank" rel="noreferrer">Get the build kit · {kitPrice}</a>}{pro&&<a href={pro} target="_blank" rel="noreferrer">Unlock member prompts with Pro</a>}</div>:null;})()}
  {!compact&&<ul className="starter-locked" aria-label="Member prompts">
   {memberPrompts(project).map(m=><li key={m.title}><Lock size={12}/><span><strong>{m.title}</strong><small>{m.note}</small></span><em>Members</em></li>)}
  </ul>}
 </div>;
}

export function EnterLink({project}:{project:Project}){
 return <a className="briefing-enter" href={worldHref(project)} onClick={()=>track('project_open',project.id)}>{project.kind==='showcase'?'Watch':'Enter'} {project.title}<ArrowUpRight size={14}/></a>;
}
