// Lobby latency probe. Usage: node lobby-perf.mjs <baseUrl> <label> [runs]
// Measures cold loads of / with Fast-4G-ish network throttling (no CPU throttle; WebGL is software-rendered here).
import {createRequire} from 'node:module';
const require=createRequire('/opt/node22/lib/node_modules/');
const {chromium}=require('playwright');
const [,,base='http://localhost:4318',label='run',runsArg='5']=process.argv;
const runs=Number(runsArg);
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const results=[];
for(let i=0;i<runs;i++){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}});
 // Skip the once-per-session countdown so we measure the lobby itself.
 await ctx.addInitScript(()=>{try{sessionStorage.setItem('pe-intro-seen','1');}catch{}
  window.__lt=0;window.__lcp=0;
  new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt+=Math.max(0,e.duration-50);}).observe({type:'longtask',buffered:true});
  new PerformanceObserver(l=>{const e=l.getEntries();window.__lcp=e[e.length-1].startTime;}).observe({type:'largest-contentful-paint',buffered:true});
 });
 const page=await ctx.newPage();
 const cdp=await ctx.newCDPSession(page);
 await cdp.send('Network.enable');
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:10*1024*1024/8,uploadThroughput:5*1024*1024/8});
 let bytes=0,js=0,reqs=0;
 cdp.on('Network.loadingFinished',e=>{bytes+=e.encodedDataLength;reqs++;});
 const types=new Map();cdp.on('Network.responseReceived',e=>types.set(e.requestId,e.type));
 cdp.on('Network.loadingFinished',e=>{if(types.get(e.requestId)==='Script')js+=e.encodedDataLength;});
 const t0=Date.now();
 await page.goto(base+'/',{waitUntil:'load',timeout:120000});
 const nav=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];const fcp=performance.getEntriesByName('first-contentful-paint')[0];return{ttfb:n.responseStart,dcl:n.domContentLoadedEventEnd,load:n.loadEventEnd,fcp:fcp?fcp.startTime:null};});
 // Tree entry point: whichever is first, the lobby's tree CTA or the dock's Tree button.
 const treeSel='[data-tree-cta], .tree-utility';
 await page.waitForSelector(treeSel,{state:'visible',timeout:120000});
 const treeVisible=await page.evaluate(()=>performance.now());
 await page.waitForSelector('.garden-canvas canvas',{timeout:120000});
 const canvasAt=await page.evaluate(()=>performance.now());
 // Early tap: the tree opened while the garden is still warming up (first frames), then closed again.
 const earlyOpen=await page.evaluate(sel=>new Promise(done=>{setTimeout(()=>{const el=document.querySelector(sel);const t=performance.now();el.click();
  const check=()=>{const m=document.querySelector('.portal-cinema.is-map');if(m&&m.getBoundingClientRect().width>0)requestAnimationFrame(()=>setTimeout(()=>done(performance.now()-t),0));else requestAnimationFrame(check);};check();},200);}),treeSel);
 await page.keyboard.press('Escape');
 await page.waitForTimeout(2500);
 const loadBytes=bytes,loadJs=js,loadReqs=reqs;
 // Interaction: click → tree map on screen.
 // Click in-page (Playwright's own click waits for stable animation frames, which would time the renderer, not the app),
 // then time until the frame that shows the tree map is presented.
 const treeOpen=await page.evaluate(sel=>new Promise(done=>{const el=document.querySelector(sel);const t=performance.now();el.click();
  const check=()=>{const m=document.querySelector('.portal-cinema.is-map');if(m&&m.getBoundingClientRect().width>0)requestAnimationFrame(()=>setTimeout(()=>done(performance.now()-t),0));else requestAnimationFrame(check);};check();}),treeSel);
 const lt=await page.evaluate(()=>({lt:window.__lt,lcp:window.__lcp}));
 results.push({ttfb:nav.ttfb,fcp:nav.fcp,lcp:lt.lcp,dcl:nav.dcl,load:nav.load,treeButton:treeVisible,canvas:canvasAt,treeOpenMs:treeOpen,earlyTreeOpenMs:earlyOpen,blockingMs:lt.lt,kbTotal:loadBytes/1024,kbJs:loadJs/1024,requests:loadReqs,wall:Date.now()-t0});
 await ctx.close();
}
await browser.close();
const keys=Object.keys(results[0]);
const median=k=>{const v=results.map(r=>r[k]).filter(x=>x!=null).sort((a,b)=>a-b);return v[Math.floor(v.length/2)];};
const out={label,runs,median:Object.fromEntries(keys.map(k=>[k,Math.round(median(k))]))};
console.log(JSON.stringify(out));
