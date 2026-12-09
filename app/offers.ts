// Things Pure Exploration offers beyond the free worlds. Prices are proposed; no checkout is enabled.
export const courseUrl='https://www.udemy.com/course/openai-codex-ai-agent-workflows/?referralCode=9394549FD2DB6B765A06';
export type Tier={id:string;title:string;price:string;caption:string;intro:string;benefits:string[];availability:string};
export const membershipTiers:Tier[]=[
  {id:'supporter',title:'Supporter',price:'1.99',caption:'Appreciate the worlds',intro:'Help more little worlds take shape.',benefits:['A monthly build note and newsletter about new worlds, AI and science.','A supporter thank-you in your explorer profile.'],availability:'Newsletter delivery and supporter recognition are being prepared.'},
  {id:'workshop',title:'Workshop',price:'4.99',caption:'Learn how they’re made',intro:'Follow an idea from first prompt to working world.',benefits:['Everything proposed for Supporter.','Curated prompt packs, annotated workflows and remix walkthroughs.','Course-related learning notes and offers, when confirmed.'],availability:'Paid prompt packs and course offers are being prepared. Udemy enrollment is a separate purchase.'},
  {id:'collaborator',title:'Collaborator',price:'8.99',caption:'Start a conversation',intro:'Bring a question, a prototype or a thoughtful contribution.',benefits:['Everything proposed for Workshop.','A member email channel for build questions and collaboration requests.','Small group office hours, subject to a published schedule.'],availability:'The email channel, office-hour schedule and response terms are still being defined.'}
 ];

/** Paid offerings. A `link` is a public Stripe Payment Link (buy.stripe.com); without one the offer shows as coming soon. */
export type Offer={id:string;kind:'donation'|'membership'|'kit'|'bundle';title:string;price:string;cadence?:string;blurb:string;includes:string[];worlds?:string[];link?:string};
export const offerLinks:Record<string,string>={
 'pro':'https://buy.stripe.com/8x2dR9erk5qu6jzcsu8EM0a',
 'pro-yearly':'https://buy.stripe.com/fZu9AT82W8CG0Zf3VY8EM0b',
 'donate':'https://buy.stripe.com/4gM8wP6YS1ae4brfEG8EM0c',
 'kit':'https://buy.stripe.com/4gM9ATab48CGgYdcsu8EM0d',
 'bundle-science':'https://buy.stripe.com/bJe3cvbf8bOSazPdwy8EM0e',
 'bundle-games':'https://buy.stripe.com/8x2eVdab47yC4br5028EM0f',
};
const science=['orbital-chaos','neutrino','gpu-training','plate-engine','particle-chamber','attention-observatory','radio-sky','gravity-waves','invisible-mass','reaction-garden','telescope','field-garden'];
export const offers:Offer[]=[
 {id:'pro',kind:'membership',title:'Arnz Pro',price:'US$6',cadence:'/month · US$48/year',blurb:'The workshop behind every world.',includes:['Member starter prompts for every world','Longer cold-start build plans for Claude Code and Codex','Monthly build-notes newsletter','A reply to your build questions by email']},
 {id:'pro-yearly',kind:'membership',title:'Arnz Pro, yearly',price:'US$48',cadence:'/year',blurb:'Two months free.',includes:['Everything in Pro, billed once a year']},
 {id:'donate',kind:'donation',title:'Tip jar',price:'Any amount',blurb:'Liked a world? Help fund the next one.',includes:['One-off, pay what you want','Goes straight into compute and assets']},
 {id:'bundle-science',kind:'bundle',title:'Science lab bundle',price:'US$39',blurb:'Every physics, AI and Earth lab, as build kits.',includes:['Build kits for all science labs','Prompt history and build notes','New labs added to the bundle'],worlds:science},
 {id:'bundle-games',kind:'bundle',title:'Games bundle',price:'US$29',blurb:'Build kits for the original games.',includes:['Build kits for original games','Controls, AI and level notes','Delivered by email within 48 hours']},
];
export const kitPrice='US$12';
export const offerLink=(id:string)=>offerLinks[id]&&/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/.test(offerLinks[id])?offerLinks[id]:null;
/** One kit link for every world; the world travels as client_reference_id. Genex-hosted games are excluded until their terms are checked. */
export const kitLink=(worldId:string)=>{const l=offerLink('kit');return l&&!worldId.startsWith('genex-')?`${l}?client_reference_id=${encodeURIComponent(worldId)}`:null;};
