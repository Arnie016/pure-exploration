'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {supportConfig,type SupportConfig} from '../support-model';

export function SupportContribution({onClose}:{onClose:()=>void}) {
 const [config,setConfig]=useState<SupportConfig|null>(null);
 const [state,setState]=useState<'loading'|'ready'|'unavailable'|'error'>('loading');
 const [requested,setRequested]=useState(false);
 const checkoutRequested=useRef(false);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const controller=new AbortController(); let current=true;
  const timeout=setTimeout(()=>controller.abort(),8000);
  setState('loading');setConfig(null);
  fetch('/api/support',{signal:controller.signal,cache:'no-store'})
   .then(async response=>{if(!response.ok)throw new Error('Support unavailable');return response.json();})
   .then(data=>{if(!current)return;if(!data||typeof data!=='object'||!('available' in data)||!('checkoutUrl' in data)||!('currency' in data))throw new Error('Invalid support response');const checked=supportConfig(data.checkoutUrl,data.currency);const ready=data.available===true&&checked.available;setConfig(checked);setState(ready?'ready':'unavailable');if(ready&&checked.checkoutUrl&&checkoutRequested.current){checkoutRequested.current=false;window.location.assign(checked.checkoutUrl);}})
   .catch(()=>{if(current)setState('error');})
   .finally(()=>clearTimeout(timeout));
  return()=>{current=false;clearTimeout(timeout);controller.abort();};
 },[attempt]);
 return <>
  <div className="support-art" aria-hidden="true">
   <svg viewBox="0 0 520 164" fill="none"><path d="M0 153Q150 121 252 147T520 140" stroke="#9ca68d" strokeOpacity=".22"/><ellipse cx="266" cy="148" rx="136" ry="12" fill="#dbc37b" fillOpacity=".05"/><g className="support-orbit"><ellipse cx="261" cy="84" rx="133" ry="40" stroke="#dac99a" strokeOpacity=".25" transform="rotate(-14 261 84)"/><circle cx="139" cy="115" r="3" fill="#edcf8c"/><circle cx="377" cy="46" r="2" fill="#a9d2c4"/></g><path d="M222 145V82a38 38 0 0 1 76 0v63" fill="#172c28" stroke="#c7b27d" strokeWidth="2"/><path d="M232 145V83a28 28 0 0 1 56 0v62" fill="#b8d9b8" fillOpacity=".10" stroke="#d9c99d" strokeOpacity=".45"/><circle className="support-light" cx="260" cy="94" r="13" fill="#edcf8c"/><path d="M260 114v24m0-11-13-11m13 5 12-12" stroke="#bad2ac" strokeWidth="2" strokeLinecap="round"/><path d="M168 145v-30m0 10-12-10m12 2 9-9m77 37v-8m70 8v-22m0 8 9-8" stroke="#91b49b" strokeLinecap="round"/><circle cx="168" cy="106" r="10" fill="#526e51"/><circle cx="324" cy="118" r="6" fill="#668463"/><path d="m351 79 3-6 3 6-3 6-3-6Zm-168-36 2-5 2 5-2 5-2-5Z" fill="#edcf8c"/></svg>
  </div>
  <span className="eyebrow">PURE EXPLORATION</span>
  <h2 id="membership-title">Help the next world<br/><em>take shape.</em></h2>
  <p className="support-letter">I’m Arnav. I make little worlds to get lost in. Enjoyed exploring? Help me make the next one.</p>
  <div className="support-checkout">
   {state==='ready'&&config?.checkoutUrl?<a className="support-cta" href={config.checkoutUrl} aria-label="Support the next Pure Exploration world on Stripe"><span className="support-cta-copy"><strong>Support the next world</strong><small>Choose your amount · one time</small></span><ArrowUpRight size={19}/></a>:<button className="support-cta" aria-busy={requested&&state==='loading'} disabled={requested&&state==='loading'} onClick={()=>{checkoutRequested.current=true;setRequested(true);if(state!=='loading')setAttempt(n=>n+1);}}><span className="support-cta-copy"><strong>Support the next world</strong><small>Choose your amount · one time</small></span><ArrowUpRight size={19}/></button>}
   {requested&&state!=='ready'&&<p className="support-checkout-note" role="status">{state==='loading'?'Connecting…':state==='error'?'Couldn’t connect. Tap Support to retry.':'Contributions aren’t open yet. Thank you for wanting to help.'}</p>}

  </div>
  <button className="support-keep" onClick={onClose}>Keep exploring</button>
 </>;
}
