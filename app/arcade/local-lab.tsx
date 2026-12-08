'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
export default function LocalCrossoverLab(){
 const [local,setLocal]=useState(false);
 useEffect(()=>setLocal(['localhost','127.0.0.1','::1'].includes(location.hostname)),[]);
 if(!local)return null;
 return <section className="arcade-local-lab" aria-label="Local Minecraft crossover"><div className="arcade-lab-art"><img src="/covers/hollow-bloom.jpg" alt="The overgrown city of After the Bloom" loading="lazy"/></div><div><p className="arcade-eyebrow">CROSSOVER LAB · ON THIS MAC</p><h3>Minecraft, after the bloom.</h3><p>Open Minecraft’s real creative inventory inside the survival game. Choose a block, build cover, and make a way through.</p><a className="arcade-primary" href="http://127.0.0.1:4389/?creative">Open local crossover <ArrowUpRight size={17}/></a><small>Requires the local Minecraft companion. E opens inventory; R places; X breaks. A limited set of full blocks is supported.</small></div></section>;
}
