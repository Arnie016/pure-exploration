// Loopback-only execution of the production report handler. No report bodies are logged.
import http from 'node:http';import {DatabaseSync} from 'node:sqlite';import {readFileSync,mkdirSync} from 'node:fs';import ts from 'typescript';
const source=ts.transpileModule(readFileSync('worker/skyline-feedback.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {skylineFeedback}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
mkdirSync('.local',{recursive:true});const sql=new DatabaseSync('.local/skyline-feedback.sqlite');sql.exec(readFileSync('drizzle/0012_skyline_feedback.sql','utf8'));
const DB={prepare(q){let args=[];return{bind(...values){args=values;return this},async first(){return sql.prepare(q).get(...args)??null},async run(){return{meta:{changes:sql.prepare(q).run(...args).changes}}}}}};
const env={DB,SKYLINE_REPORTS_ENABLED:'true',SKYLINE_REPORT_MAIL_KEY:process.env.SKYLINE_REPORT_MAIL_KEY};
if(!env.SKYLINE_REPORT_MAIL_KEY)throw Error('Missing task-scoped mail credential');
http.createServer(async(req,res)=>{
 if(req.url!=='/api/skyline/report'||req.method!=='POST'){res.writeHead(404);res.end();return;}
 try{let bytes=0,chunks=[];for await(const part of req){bytes+=part.length;if(bytes>6000){res.writeHead(413);res.end();return;}chunks.push(part);}
 const headers={'Content-Type':req.headers['content-type']||'',Origin:req.headers.origin||'http://localhost:4331','CF-Connecting-IP':'loopback'};
 const response=await skylineFeedback(new Request('http://localhost:4331/api/skyline/report',{method:'POST',headers,body:Buffer.concat(chunks)}),env);
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
 }catch{res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"reports_unavailable"}');}
}).listen(4332,'127.0.0.1',()=>console.log('Skyline report handler ready on loopback port 4332; fixed recipient; no body logging.'));
