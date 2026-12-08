'use client';
import {ArrowUpRight,Play} from 'lucide-react';
import {type Project,worldHref} from '../projects';
import {track} from '../activity';
import {CinemaPreview} from './world-cinema';
import {StarterPrompt} from './world-briefing';
import './world-peek.css';

/** A small screening room above the Next world tray: hover a card and its trailer plays here, with what the world is about. */
export function WorldPeek({project,onKeep,onLeave}:{project:Project|null;onKeep:()=>void;onLeave:()=>void}){
 if(!project)return null;
 return <section className="world-peek" aria-label={`Preview of ${project.title}`} onMouseEnter={onKeep} onMouseLeave={onLeave} key={project.id}>
  <div className="world-peek-screen">
   <CinemaPreview project={project} active className="world-peek-video"/>
   {!project.trailer&&<span className="world-peek-still"><Play size={11}/>Still preview · open to play</span>}
   <span className="world-peek-tag">{project.category==='Watch'?'CINEMATIC STORY':project.tag}</span>
  </div>
  <div className="world-peek-copy">
   <strong>{project.title}</strong>
   <p>{project.subtitle}</p>
   {project.edition&&<small>{project.edition}</small>}
   <a href={worldHref(project)} onClick={()=>track('project_open',project.id)}>{project.kind==='showcase'?'Watch':'Enter'} {project.title}<ArrowUpRight size={13}/></a>
   <StarterPrompt project={project} compact/>
  </div>
 </section>;
}
