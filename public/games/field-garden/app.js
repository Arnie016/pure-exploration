import { topics, defaults, categories } from './topics.js';
import { evaluate, predict, capacitor } from './models.js';
import { createStudio } from './studio-ui.js';
const $ = s => document.querySelector(s);
const roman=n=>{const m=[[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];let r='';for(const [v,c] of m)while(n>=v){r+=c;n-=v;}return r;};
const embedded = window.parent !== window;
document.body.classList.toggle('embedded', embedded);
let index = Math.max(0, topics.findIndex(t => t.id === new URLSearchParams(location.search).get('topic')));
let topic = topics[index], values = defaults(topic), answer = null, challenge = null, stage = null;
const storageKey = 'field-garden-discoveries-v1';
let discoveries = new Set();
try { const stored=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(stored))discoveries=new Set(stored.filter(id=>topics.some(t=>t.id===id))); } catch { /* Device storage is optional. */ }
const number = (v, digits=2) => !Number.isFinite(v)?v===Infinity?'∞':v===-Infinity?'−∞':'undefined':Math.abs(v)>1e5||Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(2):new Intl.NumberFormat('en',{ maximumFractionDigits:digits }).format(v);
const unitValue = (v,c) => `${number(v,c.step<1?2:0)} ${c.unit}`;
const model = () => evaluate(topic.id,values);
function saveDiscovery(){discoveries.add(topic.id);try{localStorage.setItem(storageKey,JSON.stringify([...discoveries]));}catch{$('#verdict').append(document.createTextNode(' Device storage is unavailable; this trail lasts for this visit.'));}$('#discovery-count').textContent=discoveries.size;}
function makeChallenge(){
  const control=topic.controls.find(c=>c.key===topic.probe[0]);let to=topic.probe[1];
  // A probe value is explicit, rather than pretending a changed slider is still the default setup.
  if(Math.abs(to-values[control.key])<1e-9)to=control.value!==to?control.value:control.min;
  challenge={ key:control.key,from:values[control.key],to, before:model().value };
  const pristine=topic.controls.every(c=>Math.abs(values[c.key]-c.value)<1e-9);
  $('#question').textContent=pristine?topic.question:`What happens to ${topic.metric.toLowerCase()} when ${control.label.toLowerCase()} changes?`;
  $('#change').textContent=`${control.label}: ${unitValue(challenge.from,control)} → ${unitValue(challenge.to,control)}`;
  answer=null;document.querySelectorAll('[data-answer]').forEach(b=>b.setAttribute('aria-pressed','false'));$('#test').disabled=true;$('#verdict').hidden=true;
}
function readout(){
  const r=model();$('#metric').textContent=topic.metric;$('#value').replaceChildren(document.createTextNode(number(r.value)));
  const u=document.createElement('small');u.textContent=topic.unit;$('#value').append(u);
  let extra='';
  if(topic.id==='capacitor')extra=`${values.isolated?'Isolated: charge held':'Connected: voltage held'} · ${number(r.capacitance*1e12)} pF · ${number(r.charge*1e9)} nC`;
  if(topic.id==='coulomb')extra=r.signedForce<0?'Opposite signs attract':r.signedForce>0?'Matching signs repel':'No electric force';
  if(topic.id==='buoyancy')extra=r.floats?'This block floats':'This block sinks';
  if(topic.id==='refraction'&&r.totalReflection)extra='Total internal reflection. No transmitted ray.';
  if(topic.id==='lens')extra=!Number.isFinite(r.value)?'Object at focus: rays leave parallel':r.value<0?'Virtual, upright image':'Real, inverted image';
  if(topic.id==='photoelectric')extra=r.value===0?'Below threshold: no emitted electrons':`Threshold ${number(r.threshold,0)} THz`;
  if(topic.id==='melting')extra=r.excess>0?`${number(r.excess,0)} J remains after melting`:'Ice and water stay at 0°C';
  if(topic.id==='spectrum')extra=r.value<380?'Ultraviolet: outside the visible spectrum':r.value<=750?'Visible hydrogen emission line':'Infrared: outside the visible spectrum';
  if(topic.id==='firstlaw'&&r.value<0)extra='Internal energy decreases';
  $('#extra').textContent=extra;
  if(stage)stage.show(topic,values,r);
  studio.onReadout(r);
}
function controls(){
  $('#controls').replaceChildren();
  for(const c of topic.controls){
    const label=document.createElement('label');label.className='control';label.htmlFor=`control-${c.key}`;
    const row=document.createElement('div');row.className='control-label';const name=document.createElement('span');name.textContent=c.label;const out=document.createElement('output');out.textContent=unitValue(values[c.key],c);out.id=`value-${c.key}`;
    row.append(name,out);const input=document.createElement('input');Object.assign(input,{id:`control-${c.key}`,type:'range',min:c.min,max:c.max,step:c.step,value:values[c.key]});input.setAttribute('aria-label',c.label);
    input.addEventListener('input',()=>{values[c.key]=Number(input.value);out.textContent=unitValue(values[c.key],c);readout();makeChallenge();});label.append(row,input);$('#controls').append(label);
  }
}
function load(i){index=(i+topics.length)%topics.length;topic=topics[index];values={...defaults(topic),...studio.initialSetup(topic)};$('#category').textContent=`Plate ${roman(index+1)} · ${topic.subject} · ${topic.category}`;$('#title').textContent=topic.title;$('#promise').textContent=topic.promise;$('#position').textContent=`${index+1} / 50`;$('#drag-hint').textContent=`Drag the apparatus to change ${topic.controls[0].label.toLowerCase()}.`;
  $('#isolate').hidden=topic.id!=='capacitor';$('#isolate').textContent='Disconnect battery';$('#isolate').setAttribute('aria-pressed','false');controls();readout();makeChallenge();
  const url=new URL(location.href);url.searchParams.set('topic',topic.id);history.replaceState(null,'',url);
  studio.onLoad();studio.onReadout(model());
}
$('#isolate').addEventListener('click',()=>{if(!values.isolated){values.savedCharge=capacitor(values).charge;values.isolated=true;}else values.isolated=false;$('#isolate').textContent=values.isolated?'Reconnect battery':'Disconnect battery';$('#isolate').setAttribute('aria-pressed',String(values.isolated));readout();makeChallenge();});
$('#reset').addEventListener('click',()=>load(index));$('#previous').addEventListener('click',()=>load(index-1));$('#next').addEventListener('click',()=>load(index+1));
$('#replay').addEventListener('click',()=>{stage?.replay();if(stage&&!stage.motion){stage.motion=true;$('#motion').textContent='Pause motion';$('#motion').setAttribute('aria-pressed','false');}});
$('#motion').addEventListener('click',()=>{if(!stage)return;stage.motion=!stage.motion;$('#motion').textContent=stage.motion?'Pause motion':'Play motion';$('#motion').setAttribute('aria-pressed',String(!stage.motion));});
document.querySelectorAll('[data-answer]').forEach(button=>button.addEventListener('click',()=>{answer=button.dataset.answer;document.querySelectorAll('[data-answer]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));$('#test').disabled=false;}));
$('#test').addEventListener('click',()=>{
  if(!answer||!challenge)return;const before=challenge.before;values[challenge.key]=challenge.to;const after=model().value;const correct=predict(before,after);controls();readout();
  const verdict=$('#verdict');verdict.replaceChildren();const heading=document.createElement('strong');heading.textContent=correct===answer?'You called it.':"A useful surprise.";
  const observation=document.createElement('span');observation.textContent=` ${topic.metric}: ${number(before)} → ${number(after)} ${topic.unit}.`;
  const why=document.createElement('p');why.textContent=topic.explain;verdict.append(heading,observation,why);verdict.hidden=false;$('#test').disabled=true;saveDiscovery();studio.onTested();
});
function renderTopics(filter='All'){
  $('#topic-list').replaceChildren();for(const [i,t] of topics.entries()){if(filter!=='All'&&t.category!==filter)continue;const b=document.createElement('button');b.className='topic';const n=document.createElement('span');n.className='topic-number';n.textContent=`${String(i+1).padStart(2,'0')} · ${t.subject}`;const title=document.createElement('strong');title.textContent=t.title;const promise=document.createElement('small');promise.textContent=t.promise;b.append(n,title,promise);if(discoveries.has(t.id)){const kept=document.createElement('span');kept.className='kept';kept.textContent='✓';kept.setAttribute('aria-label','Discovered');b.append(kept);}b.addEventListener('click',()=>{load(i);$('#exhibits').close();});$('#topic-list').append(b);}
  $('#filters').replaceChildren();for(const cat of ['All',...categories]){const b=document.createElement('button');b.textContent=cat;b.setAttribute('aria-pressed',String(cat===filter));b.addEventListener('click',()=>renderTopics(cat));$('#filters').append(b);}
}
$('#browse').addEventListener('click',()=>{renderTopics();$('#exhibits').showModal();});
// Part two of the textbook: the deep labs open as full worlds.
import('./chapters.js').then(({labs})=>{const list=$('#lab-list');labs.forEach((lab,i)=>{const a=document.createElement('a');a.className='lab-card';a.href=`/world/${lab.id}`;a.target='_top';const img=document.createElement('img');img.src=lab.image;img.alt='';img.loading='lazy';const n=document.createElement('span');n.className='topic-number';n.textContent=`Chapter ${51+i} · ${lab.topic}`;const t=document.createElement('strong');t.textContent=lab.title;const sm=document.createElement('small');sm.textContent=lab.summary;a.append(img,n,t,sm);list.append(a);});});
$('#labs-open').addEventListener('click',()=>$('#labs').showModal());
function renderNotes(){
  $('#note-list').replaceChildren();if(!discoveries.size){const p=document.createElement('p');p.className='empty';p.textContent='Test your first prediction. Keep the moment it clicks.';$('#note-list').append(p);}
  for(const t of topics.filter(t=>discoveries.has(t.id))){const b=document.createElement('button');b.className='note';const title=document.createElement('strong');title.textContent=t.title;const context=document.createElement('small');context.textContent=`${t.category} · revisit ↗`;b.append(title,context);b.addEventListener('click',()=>{load(topics.indexOf(t));$('#notes').close();});$('#note-list').append(b);}$('#clear-notes').disabled=!discoveries.size;
}
$('#notebook').addEventListener('click',()=>{renderNotes();$('#notes').showModal();});
$('#clear-notes').addEventListener('click',()=>{discoveries.clear();try{localStorage.removeItem(storageKey);}catch{/* Optional storage. */}$('#discovery-count').textContent='0';renderNotes();});
document.querySelectorAll('.close').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',e=>{if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close();}});
let drag=null;
$('#stage').addEventListener('pointerdown',e=>{if(e.target.tagName!=='CANVAS')return;drag={x:e.clientX,start:values[topic.controls[0].key],id:e.pointerId};e.target.setPointerCapture(e.pointerId);});
$('#stage').addEventListener('pointermove',e=>{if(!drag)return;const c=topic.controls[0];const raw=drag.start+(e.clientX-drag.x)/350*(c.max-c.min);values[c.key]=Math.max(c.min,Math.min(c.max,Math.round(raw/c.step)*c.step));$(`#control-${c.key}`).value=values[c.key];$(`#value-${c.key}`).textContent=unitValue(values[c.key],c);readout();makeChallenge();});
$('#stage').addEventListener('pointerup',()=>drag=null);$('#stage').addEventListener('pointercancel',()=>drag=null);
// The studio layer: guide, hologram, book page, bench, scenarios, missions, share links and path.
const studio=createStudio({get topic(){return topic;},get values(){return values;},get index(){return index;},topics,discoveries:()=>discoveries,model,number,load:i=>load(i),apply(partial){Object.assign(values,partial);controls();readout();makeChallenge();}});
$('#discovery-count').textContent=discoveries.size;load(index);
try{const {Stage}=await import('./stage.js');stage=new Stage($('#stage'));$('#loading').remove();await studio.attachStage(stage);readout();if(!stage.motion){$('#motion').textContent='Play motion';$('#motion').setAttribute('aria-pressed','true');}}
catch{const loading=$('#loading');loading.className='error';loading.textContent='The 3D apparatus could not start in this browser. You can still use the controls and prediction experiments. Try a browser with WebGL enabled to see the scene.';$('#motion').disabled=true;$('#replay').disabled=true;}
window.__fieldGarden={snapshot:()=>({topic:topic.id,values:{...values},result:model(),discovered:[...discoveries],sceneReady:Boolean(stage),motion:stage?.motion})};
document.addEventListener('visibilitychange',()=>{if(stage)stage.last=performance.now();});
