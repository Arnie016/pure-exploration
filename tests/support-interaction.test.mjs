import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);
const url=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const compile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const hooks=url('export const useState=(...args)=>globalThis.supportHarness.useState(...args); export const useRef=(...args)=>globalThis.supportHarness.useRef(...args); export const useEffect=(...args)=>globalThis.supportHarness.useEffect(...args);');
const source=compile('../app/components/support-contribution.tsx')
 .replace(/from ["']react["']/g,`from ${JSON.stringify(hooks)}`)
 .replace(/from ["']react\/jsx-runtime["']/g,`from ${JSON.stringify(pathToFileURL(require.resolve('react/jsx-runtime')).href)}`)
 .replace(/from ["']lucide-react["']/g,`from ${JSON.stringify(url('export const ArrowUpRight=()=>null;'))}`)
 .replace(/from ["']\.\.\/support-model["']/g,`from ${JSON.stringify(url(compile('../app/support-model.ts')))}`);
const {SupportContribution}=await import(url(source));
function harness(){
 const values=[],effects=[],pending=[],requests=[],navigations=[];let index=0;
 const originalFetch=globalThis.fetch,originalWindow=globalThis.window;
 globalThis.fetch=(_url,options)=>new Promise((resolve,reject)=>requests.push({resolve,reject,options}));
 globalThis.window={location:{assign:link=>navigations.push(link)}};
 const api={
  useState(initial){const key=index++;if(!(key in values))values[key]=initial;return[values[key],next=>values[key]=typeof next==='function'?next(values[key]):next];},
  useRef(initial){const key=index++;return values[key]??=( {current:initial} );},
  useEffect(fn,deps){const key=index++;if(!effects[key]||deps.some((v,i)=>v!==effects[key].deps[i])){effects[key]?.cleanup?.();effects[key]={deps};pending.push(()=>effects[key].cleanup=fn());}},
  render(){index=0;globalThis.supportHarness=api;const tree=SupportContribution({onClose(){}});while(pending.length)pending.shift()();return tree;},
  close(){for(const effect of effects)effect?.cleanup?.();},
  restore(){api.close();globalThis.fetch=originalFetch;globalThis.window=originalWindow;delete globalThis.supportHarness;},requests,navigations
 };return api;
}
function primary(node){if(!node||typeof node!=='object')return null;if(node.props?.className==='support-cta')return node;for(const child of [node.props?.children].flat(Infinity)){const found=primary(child);if(found)return found;}return null;}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const ready={available:true,checkoutUrl:'https://buy.stripe.com/example',currency:'usd'};
test('a tap during loading continues to verified Stripe config without a second tap',async()=>{
 const h=harness();try{primary(h.render()).props.onClick();h.requests[0].resolve(Response.json(ready));await tick();assert.deepEqual(h.navigations,[ready.checkoutUrl]);assert.equal(primary(h.render()).props.href,ready.checkoutUrl);assert.equal(primary(h.render()).props.target,undefined);}finally{h.restore();}
});
test('an unavailable response can be explicitly retried after configuration changes',async()=>{
 const h=harness();try{h.render();h.requests[0].resolve(Response.json({...ready,available:false,checkoutUrl:null}));await tick();primary(h.render()).props.onClick();h.render();assert.equal(h.requests.length,2);h.requests[1].resolve(Response.json(ready));await tick();assert.deepEqual(h.navigations,[ready.checkoutUrl]);}finally{h.restore();}
});
test('closing during loading prevents a late checkout redirect',async()=>{
 const h=harness();try{primary(h.render()).props.onClick();h.close();assert.equal(h.requests[0].options.signal.aborted,true);h.requests[0].resolve(Response.json(ready));await tick();assert.deepEqual(h.navigations,[]);}finally{h.restore();}
});
test('a missing hosted route stays an error and never navigates',async()=>{
 const h=harness();try{primary(h.render()).props.onClick();h.requests[0].resolve(new Response('missing',{status:404}));await tick();assert.deepEqual(h.navigations,[]);assert.equal(primary(h.render()).type,'button');primary(h.render()).props.onClick();h.render();assert.equal(h.requests.length,2);}finally{h.restore();}
});
