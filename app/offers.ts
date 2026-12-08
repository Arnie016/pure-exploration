// Things Pure Exploration offers beyond the free worlds. Prices are proposed; no checkout is enabled.
export const courseUrl='https://www.udemy.com/course/openai-codex-ai-agent-workflows/?referralCode=9394549FD2DB6B765A06';
export type Tier={id:string;title:string;price:string;caption:string;intro:string;benefits:string[];availability:string};
export const membershipTiers:Tier[]=[
  {id:'supporter',title:'Supporter',price:'1.99',caption:'Appreciate the worlds',intro:'Help more little worlds take shape.',benefits:['A monthly build note and newsletter about new worlds, AI and science.','A supporter thank-you in your explorer profile.'],availability:'Newsletter delivery and supporter recognition are being prepared.'},
  {id:'workshop',title:'Workshop',price:'4.99',caption:'Learn how they’re made',intro:'Follow an idea from first prompt to working world.',benefits:['Everything proposed for Supporter.','Curated prompt packs, annotated workflows and remix walkthroughs.','Course-related learning notes and offers, when confirmed.'],availability:'Paid prompt packs and course offers are being prepared. Udemy enrollment is a separate purchase.'},
  {id:'collaborator',title:'Collaborator',price:'8.99',caption:'Start a conversation',intro:'Bring a question, a prototype or a thoughtful contribution.',benefits:['Everything proposed for Workshop.','A member email channel for build questions and collaboration requests.','Small group office hours, subject to a published schedule.'],availability:'The email channel, office-hour schedule and response terms are still being defined.'}
 ];
