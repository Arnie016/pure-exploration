'use client';
import {useEffect,useState} from 'react';
import {Heart,X} from 'lucide-react';
import './support-nudge.css';
const KEY='pe-nudge-at',WAIT=150000,QUIET=7*864e5;
/** A small, rare ask: appears once after a few minutes of exploring, then stays away for a week. */
export function SupportNudge({onSupport}:{onSupport:()=>void}){
 const [show,setShow]=useState(false);
 useEffect(()=>{const last=Number(localStorage.getItem(KEY)||0);if(Date.now()-last<QUIET)return;const t=setTimeout(()=>{setShow(true);localStorage.setItem(KEY,String(Date.now()));},WAIT);return()=>clearTimeout(t);},[]);
 if(!show)return null;
 return <aside className="support-nudge" role="status"><Heart size={15} fill="currentColor"/><p>Enjoying the walk? Every world stays free. A small tip helps build the next one.</p><button className="support-nudge-go" onClick={()=>{setShow(false);onSupport();}}>Leave a tip</button><button className="support-nudge-x" aria-label="Not now" onClick={()=>setShow(false)}><X size={14}/></button></aside>;
}
