/** Fixed-recipient reports. No account credentials or payment data are needed. */
export interface FeedbackEnv { DB:D1Database; SKYLINE_REPORTS_ENABLED?:string; SKYLINE_REPORT_MAIL_KEY?:string }
const destination='opencraft@agentmail.to';
const categories=new Set(['Controls & movement','Shop & suits','Purchases','Graphics & sound','Something else']);
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function hash(value:string){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export async function skylineFeedback(request:Request,env:FeedbackEnv,send:typeof fetch=fetch){
 if(request.method!=='POST')return json({error:'method_not_allowed'},405);
 const origin=request.headers.get('Origin');if(origin&&origin!==new URL(request.url).origin)return json({error:'origin_not_allowed'},403);
 if(env.SKYLINE_REPORTS_ENABLED!=='true'||!env.SKYLINE_REPORT_MAIL_KEY)return json({error:'reports_unavailable'},503);
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'invalid_content'},415);
 // Bound bytes before parsing. Do not store or log report bodies in the receipt database.
 let raw='';const reader=request.body?.getReader();if(!reader)return json({error:'invalid_report'},400);
 const decoder=new TextDecoder();let bytes=0;
 while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>6000){await reader.cancel();return json({error:'too_large'},413);}raw+=decoder.decode(part.value,{stream:true});}raw+=decoder.decode();
 let data;try{data=JSON.parse(raw);}catch{return json({error:'invalid_report'},400);}
 if(!data||typeof data.id!=='string'||!/^[-a-f0-9]{36}$/.test(data.id)||!categories.has(data.category)||typeof data.message!=='string'||data.message.trim().length<3||data.message.length>1500)return json({error:'invalid_report'},400);
 const details:Record<string,string>={};
 if(data.details!==undefined){if(!data.details||typeof data.details!=='object'||Array.isArray(data.details))return json({error:'invalid_report'},400);for(const key of ['build','platform','screen','quality','viewport']){if(typeof data.details[key]!=='string'||data.details[key].length>80)return json({error:'invalid_report'},400);details[key]=data.details[key].replace(/[\r\n]/g,' ');}}
 const payload=JSON.stringify({category:data.category,message:data.message.trim(),details});
 const digest=await hash(payload),now=Date.now(),id=data.id;
 try{
  // Receipt hashes expire after seven days; the inbox retains the submitted report.
  await env.DB.prepare('DELETE FROM skyline_feedback_receipts WHERE created<?').bind(now-7*864e5).run();
  const existing=await env.DB.prepare('SELECT payload_hash,status FROM skyline_feedback_receipts WHERE id=?').bind(id).first<{payload_hash:string;status:string}>();
  if(existing){if(existing.payload_hash!==digest)return json({error:'report_changed'},409);if(existing.status==='sent')return json({status:'sent',receipt:id});return json({status:'unconfirmed',receipt:id},202);}
  const ip=await hash(`${Math.floor(now/864e5)}:${request.headers.get('CF-Connecting-IP')||'unknown'}`);
  const ipCount=await env.DB.prepare('SELECT count(*) n FROM skyline_feedback_receipts WHERE ip_hash=? AND created>?').bind(ip,now-3600000).first<{n:number}>();
  const total=await env.DB.prepare('SELECT count(*) n FROM skyline_feedback_receipts WHERE created>?').bind(now-3600000).first<{n:number}>();
  if((ipCount?.n??0)>=5||(total?.n??0)>=100)return json({error:'too_many_reports'},429);
  const inserted=await env.DB.prepare("INSERT OR IGNORE INTO skyline_feedback_receipts(id,payload_hash,ip_hash,status,created) VALUES(?,?,?,'sending',?)").bind(id,digest,ip,now).run();
  if(!inserted.meta.changes)return json({status:'unconfirmed',receipt:id},202);
  const text=['Skyline Swing bug report',`Reference: ${id}`,`Area: ${data.category}`,'',data.message.trim(),...(Object.keys(details).length?['','Optional game details',...Object.entries(details).map(([k,v])=>`${k}: ${v}`)]:[])].join('\n');
  let response:Response;
  try{response=await send(`https://api.agentmail.to/v0/inboxes/${encodeURIComponent(destination)}/messages/send`,{method:'POST',headers:{Authorization:`Bearer ${env.SKYLINE_REPORT_MAIL_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({to:[destination],subject:'[Skyline Swing bug]',text,labels:['skyline-bug']}),signal:AbortSignal.timeout(12000)});}catch{return json({status:'unconfirmed',receipt:id},202);}
  if(!response.ok){await env.DB.prepare("UPDATE skyline_feedback_receipts SET status='failed' WHERE id=?").bind(id).run();return json({error:'mail_unavailable',receipt:id},502);}
  const accepted=await response.json() as {message_id?:string};
  if(typeof accepted.message_id!=='string'||!accepted.message_id)return json({status:'unconfirmed',receipt:id},202);
  await env.DB.prepare("UPDATE skyline_feedback_receipts SET status='sent' WHERE id=?").bind(id).run();
  return json({status:'sent',receipt:id});
 }catch{return json({error:'reports_unavailable'},503);}
}
