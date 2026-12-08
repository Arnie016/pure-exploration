import {makeField,paint,seedField,step,meanV,presets} from "./model.mjs";
const byId=id=>document.getElementById(id);
const canvas=byId("field"),ctx=canvas.getContext("2d",{alpha:false});
if(!ctx){byId("error").hidden=false;byId("error").textContent="Canvas rendering is not available in this browser.";throw new Error("Canvas unavailable");}
const field=makeField(128),pixels=ctx.createImageData(field.size,field.size);
const feed=byId("feed"),kill=byId("kill"),speed=byId("speed"),brush=byId("brush"),preset=byId("preset"),run=byId("run");
let running=false,visible=true,frame=0,last=0,keyboard=false,cx=64,cy=64;
function draw(){const data=pixels.data;for(let i=0;i<field.v.length;i++){const t=Math.min(1,field.v[i]*2.7),q=Math.min(1,t*2),r=Math.max(0,2*t-1);data[4*i]=8+10*q+223*r;data[4*i+1]=29+95*q+90*r;data[4*i+2]=36+77*q+19*r;data[4*i+3]=255;}ctx.putImageData(pixels,0,0);if(keyboard){ctx.strokeStyle="#ffffff";ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,Number(brush.value),0,Math.PI*2);ctx.stroke();}byId("count").textContent=String(field.steps);byId("mean").textContent=meanV(field).toFixed(4);}
function advance(n){for(let i=0;i<n;i++)step(field,Number(feed.value),Number(kill.value));draw();}
function eligible(){return running&&visible&&!document.hidden;}
function schedule(){if(eligible()&&!frame)frame=requestAnimationFrame(tick);}
function tick(now){frame=0;if(!eligible())return;if(now-last>=1000/30){last=now;advance(Number(speed.value));}schedule();}
function sync(){if(!eligible()&&frame){cancelAnimationFrame(frame);frame=0;}schedule();}
function setRunning(value){running=value;run.textContent=value?"Pause":"Run";run.setAttribute("aria-pressed",String(value));sync();}
function labels(){for(const input of [feed,kill,speed,brush])byId(input.id+"Value").textContent=input===feed||input===kill?Number(input.value).toFixed(4):input.value;}
function reseed(){seedField(field,preset.value);draw();}
run.addEventListener("click",()=>setRunning(!running));
byId("step").addEventListener("click",()=>{setRunning(false);advance(20);});
byId("reset").addEventListener("click",reseed);
byId("clear").addEventListener("click",()=>{setRunning(false);field.u.fill(1);field.v.fill(0);field.steps=0;draw();});
preset.addEventListener("change",()=>{const p=presets[preset.value];feed.value=String(p.feed);kill.value=String(p.kill);labels();reseed();});
for(const input of [feed,kill,speed,brush])input.addEventListener("input",()=>{labels();if(input===brush&&keyboard)draw();});
function deposit(e){const rect=canvas.getBoundingClientRect();cx=Math.max(0,Math.min(127,Math.floor((e.clientX-rect.left)/rect.width*128)));cy=Math.max(0,Math.min(127,Math.floor((e.clientY-rect.top)/rect.height*128)));keyboard=false;paint(field,cx,cy,Number(brush.value));draw();}
canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);deposit(e);});canvas.addEventListener("pointermove",e=>{if(canvas.hasPointerCapture(e.pointerId))deposit(e);});
canvas.addEventListener("keydown",e=>{const movement={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]}[e.key];if(!movement&&e.key!==" ")return;e.preventDefault();keyboard=true;if(movement){cx=(cx+movement[0]+128)%128;cy=(cy+movement[1]+128)%128;}else paint(field,cx,cy,Number(brush.value));draw();});
canvas.addEventListener("blur",()=>{keyboard=false;draw();});
document.addEventListener("visibilitychange",sync);if("IntersectionObserver" in window){const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();});observer.observe(canvas);}
window.addEventListener("pagehide",()=>setRunning(false));labels();reseed();