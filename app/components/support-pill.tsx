'use client';
import {useEffect,useState} from 'react';
import {Heart} from 'lucide-react';
import {Membership} from './about';
import './support-pill.css';

/** Always-reachable support: a floating button that opens the membership and donation sheet from any page. */
export function SupportPill({world='Pure Exploration',always=false}:{world?:string;always?:boolean}){
 const [open,setOpen]=useState(false),[shown,setShown]=useState(false);
 useEffect(()=>{const show=()=>setShown(always||scrollY>320);show();addEventListener('scroll',show,{passive:true});const openIt=()=>setOpen(true);addEventListener('pe-open-support',openIt);return()=>{removeEventListener('scroll',show);removeEventListener('pe-open-support',openIt);};},[always]);
 return <>
  <button className={`support-pill ${shown?'is-shown':''}`} onClick={()=>setOpen(true)} aria-label="Support Arnav: donate or join a membership"><Heart size={15} fill="currentColor"/><span>Support</span></button>
  {open&&<Membership world={world} onClose={()=>setOpen(false)}/>}
 </>;
}
export const openSupport=()=>dispatchEvent(new Event('pe-open-support'));
