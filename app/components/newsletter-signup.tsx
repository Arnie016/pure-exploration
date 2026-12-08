'use client';
import {useState} from 'react';
import {Mail} from 'lucide-react';
import './newsletter-signup.css';

/** Field Notes by Arnz: double opt-in via Buttondown, through /api/newsletter. */
export function NewsletterSignup({compact=false}:{compact?:boolean}){
 const [email,setEmail]=useState(''),[state,setState]=useState<'idle'|'sending'|'done'|'error'>('idle'),[message,setMessage]=useState('');
 const submit=async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();setState('sending');
  const website=(new FormData(e.currentTarget).get('website') as string)||'';
  try{const res=await fetch('/api/newsletter',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,website})});const data=await res.json() as {ok:boolean;message:string};setState(data.ok?'done':'error');setMessage(data.message);}
  catch{setState('error');setMessage('Try again later.');}};
 return <form className={`newsletter-signup ${compact?'is-compact':''}`} onSubmit={submit}>
  {!compact&&<div><strong>Field Notes</strong><p>New worlds, the prompts behind them, and what's worth trying this week. Free.</p></div>}
  {state==='done'?<p className="newsletter-done" role="status">{message}</p>:<div className="newsletter-row">
   <label className="sr-only" htmlFor="nl-email">Email</label>
   <Mail size={15} aria-hidden="true"/><input id="nl-email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}/>
   <input name="website" tabIndex={-1} autoComplete="off" className="newsletter-hp" aria-hidden="true"/>
   <button disabled={state==='sending'}>{state==='sending'?'Sending…':'Subscribe'}</button>
  </div>}
  {state==='error'&&<p className="newsletter-error" role="alert">{message}</p>}
 </form>;
}
