import * as T from 'three';
import type {ShrinePortal} from './garden-shrines';
import {projectIconSvg} from './project-icons';

/**
 * Server-lobby wayfinding: a cloth banner planted on the approach to every doorway and one
 * fingerpost at spawn whose arms point at each world. Both are in the scene, so they replace the
 * floating HTML labels as the main way to read the garden. Clicking either opens the world.
 */
const BANNER_RADIUS=25.5,BANNER_SIDE=6.2;
export const SIGNPOST={x:7.6,z:4.6};

const hex=(color:number)=>'#'+new T.Color(color).getHexString();
function shade(color:number,amount:number){const c=new T.Color(color);c.offsetHSL(0,0,amount);return '#'+c.getHexString();}

/** Draws text into a box, shrinking it until it fits. */
function fit(g:CanvasRenderingContext2D,text:string,max:number,size:number,family:string,weight='400'){
 let s=size;g.font=`${weight} ${s}px ${family}`;while(g.measureText(text).width>max&&s>10){s-=2;g.font=`${weight} ${s}px ${family}`;}return s;
}
function drawIcon(id:string,color:string,onReady:(img:HTMLImageElement)=>void){
 const img=new Image();img.onload=()=>onReady(img);img.onerror=()=>{};
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(projectIconSvg(id,color,1.7));
}

function bannerTexture(p:ShrinePortal,textures:T.Texture[]){
 const W=256,H=640,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d')!;
 const base=hex(p.color),deep=shade(p.color,-.34),ink='#f8f0dc';
 const paint=(icon?:HTMLImageElement)=>{
  g.clearRect(0,0,W,H);
  // Cloth with a swallowtail notch; the notch is cut by alpha.
  g.beginPath();g.moveTo(0,0);g.lineTo(W,0);g.lineTo(W,H);g.lineTo(W/2,H-86);g.lineTo(0,H);g.closePath();
  const cloth=g.createLinearGradient(0,0,0,H);cloth.addColorStop(0,deep);cloth.addColorStop(.18,base);cloth.addColorStop(1,shade(p.color,-.18));g.fillStyle=cloth;g.fill();
  // Woven texture so it reads as fabric, not a UI card.
  g.globalAlpha=.08;g.fillStyle='#000';for(let y=0;y<H;y+=4)g.fillRect(0,y,W,1);g.globalAlpha=1;
  // Header band and gold trim.
  g.fillStyle=deep;g.fillRect(0,0,W,58);g.strokeStyle='#d9bf7a';g.lineWidth=6;
  g.beginPath();g.moveTo(14,70);g.lineTo(W-14,70);g.lineTo(W-14,H-24);g.lineTo(W/2,H-100);g.lineTo(14,H-24);g.closePath();g.stroke();
  // Emblem disc and the project's own icon.
  g.beginPath();g.arc(W/2,214,82,0,Math.PI*2);g.fillStyle=deep;g.fill();g.lineWidth=5;g.strokeStyle='#d9bf7a';g.stroke();
  if(icon)g.drawImage(icon,W/2-58,214-58,116,116);
  // Title, set vertically in two lines if needed.
  g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
  const words=p.title.split(' ');const lines=words.length>2?[words.slice(0,Math.ceil(words.length/2)).join(' '),words.slice(Math.ceil(words.length/2)).join(' ')]:words.length===2&&p.title.length>11?words:[p.title];
  lines.forEach((line,i)=>{fit(g,line,W-46,50,'"Instrument Serif",Georgia,serif');g.fillText(line,W/2,356+i*52);});
  const kind=String(p.category==='Play'?'Game':p.category==='Understand'?'Science lab':p.category==='Watch'?'Film':p.category||'World');
  fit(g,kind,W-60,22,'"DM Sans",system-ui,sans-serif','600');g.globalAlpha=.8;g.fillText(kind,W/2,356+lines.length*52+14);g.globalAlpha=1;
  texture.needsUpdate=true;
 };
 const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;textures.push(texture);
 paint();drawIcon(p.id,'#f3dfa6',img=>paint(img));
 return texture;
}

function armTexture(p:ShrinePortal,textures:T.Texture[]){
 const W=512,H=80,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d')!;
 const paint=(icon?:HTMLImageElement)=>{
  g.clearRect(0,0,W,H);
  // Painted plank: the portal colour as a stripe, the name burned in.
  g.fillStyle='#6b4a2c';g.fillRect(0,0,W,H);g.globalAlpha=.18;g.fillStyle='#2a1a0d';for(let y=6;y<H;y+=9)g.fillRect(0,y,W,2);g.globalAlpha=1;
  g.fillStyle=hex(p.color);g.fillRect(0,0,18,H);
  if(icon)g.drawImage(icon,30,10,60,60);
  g.fillStyle='#f6ead0';g.textAlign='left';g.textBaseline='middle';fit(g,p.title,W-130,44,'"Instrument Serif",Georgia,serif');g.fillText(p.title,104,H/2+2);
  texture.needsUpdate=true;
 };
 const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;textures.push(texture);
 paint();drawIcon(p.id,'#f6ead0',img=>paint(img));
 return texture;
}

/** A woven kilim runner: a repeating lozenge pattern in the doorway's colour, with fringed ends. */
function rugTexture(color:number,textures:T.Texture[],length=1024){
 const W=128,H=length,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d')!;
 const base=shade(color,-.2),mid=shade(color,-.05),light=shade(color,.16);
 g.fillStyle='#4a2f22';g.fillRect(0,0,W,H);g.fillStyle=base;g.fillRect(8,14,W-16,H-28);
 // Borders: a dotted cream band and a colour stripe each side.
 g.fillStyle='#e9dcc0';for(let y=18;y<H-18;y+=10){g.fillRect(12,y,4,4);g.fillRect(W-16,y,4,4);}
 g.fillStyle=mid;g.fillRect(20,14,6,H-28);g.fillRect(W-26,14,6,H-28);
 // Field of stepped lozenges.
 for(let y=40;y<H-40;y+=64){
  g.fillStyle=light;g.beginPath();g.moveTo(W/2,y);g.lineTo(W/2+30,y+32);g.lineTo(W/2,y+64);g.lineTo(W/2-30,y+32);g.closePath();g.fill();
  g.fillStyle=base;g.beginPath();g.moveTo(W/2,y+12);g.lineTo(W/2+18,y+32);g.lineTo(W/2,y+52);g.lineTo(W/2-18,y+32);g.closePath();g.fill();
  g.fillStyle='#e9dcc0';g.fillRect(W/2-4,y+28,8,8);
 }
 // Wool grain.
 g.globalAlpha=.1;g.fillStyle='#000';for(let y=0;y<H;y+=3)g.fillRect(0,y,W,1);g.globalAlpha=1;
 // Fringe.
 g.strokeStyle='#d8c9a6';g.lineWidth=2;for(let x=10;x<W-8;x+=6){g.beginPath();g.moveTo(x,0);g.lineTo(x+1,14);g.stroke();g.beginPath();g.moveTo(x,H);g.lineTo(x+1,H-14);g.stroke();}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;textures.push(t);return t;
}

export function buildBanners(scene:T.Scene,portals:ShrinePortal[]){
 const root=new T.Group();root.name='lobby-banners';scene.add(root);
 const textures:T.Texture[]=[],pickables:T.Object3D[]=[],cloths:{mesh:T.Mesh;phase:number}[]=[];
 const wood=new T.MeshStandardMaterial({color:0x5a3d24,roughness:.85}),brass=new T.MeshStandardMaterial({color:0xc9a85c,roughness:.35,metalness:.7});
 const pole=new T.CylinderGeometry(.09,.11,6.6,8),bar=new T.CylinderGeometry(.06,.06,2.2,8),cap=new T.SphereGeometry(.16,10,8);
 // Enough segments for the cloth to ripple in the vertex shader.
 const clothGeo=new T.PlaneGeometry(1.9,4.75,1,10);clothGeo.translate(0,-2.375,0);

 // Runners lie on the stone approaches (r 12 to 34) so every doorway has a carpet leading to it.
 const runnerGeo=new T.PlaneGeometry(2.3,17);runnerGeo.rotateX(-Math.PI/2);
 for(const [index,p] of portals.entries()){
  const a=Math.atan2(p.x,p.z),out=new T.Vector3(Math.sin(a),0,Math.cos(a)),side=new T.Vector3(Math.cos(a),0,-Math.sin(a));
  const g=new T.Group();g.position.copy(out.clone().multiplyScalar(BANNER_RADIUS).add(side.multiplyScalar(BANNER_SIDE)));g.rotation.y=a+Math.PI;root.add(g);
  const post=new T.Mesh(pole,wood);post.position.y=3.3;g.add(post);
  const arm=new T.Mesh(bar,wood);arm.rotation.z=Math.PI/2;arm.position.set(0,6.35,0);g.add(arm);
  const top=new T.Mesh(cap,brass);top.position.y=6.7;g.add(top);
  const map=bannerTexture(p,textures);
  const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,alphaTest:.5,roughness:.9,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.32});
  const cloth=new T.Mesh(clothGeo,mat);cloth.position.set(0,6.3,.02);cloth.userData.portal=p.id;cloth.castShadow=false;g.add(cloth);
  pickables.push(cloth);cloths.push({mesh:cloth,phase:index*1.7});
  const runner=new T.Mesh(runnerGeo,new T.MeshStandardMaterial({map:rugTexture(p.color,textures),roughness:.95}));
  runner.position.set(Math.sin(a)*22.2,-.012,Math.cos(a)*22.2);runner.rotation.y=a;runner.receiveShadow=true;runner.raycast=()=>{};root.add(runner);
 }
 // A welcome rug where visitors arrive, in the garden's own teal.
 const welcome=new T.Mesh(new T.PlaneGeometry(3.6,5.6).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:rugTexture(0x3f8f86,textures,512),roughness:.95}));
 welcome.position.set(0,-.01,6.4);welcome.rotation.y=Math.PI/2;welcome.receiveShadow=true;welcome.raycast=()=>{};root.add(welcome);

 // Fingerpost at spawn: one arm per doorway, each turned toward its world.
 const post=new T.Group();post.position.set(SIGNPOST.x,0,SIGNPOST.z);root.add(post);
 const mast=new T.Mesh(new T.CylinderGeometry(.13,.16,2.6+portals.length*.36,8),wood);mast.position.y=(2.6+portals.length*.36)/2;post.add(mast);
 const knob=new T.Mesh(cap,brass);knob.scale.setScalar(1.3);knob.position.y=2.65+portals.length*.36;post.add(knob);
 const plank=new T.BoxGeometry(2.5,.38,.08);plank.translate(1.38,0,0);
 const tip=new T.CylinderGeometry(0,.27,.34,3);tip.rotateZ(-Math.PI/2);tip.rotateX(Math.PI/2);
 const face=new T.PlaneGeometry(2.42,.38);face.translate(1.34,0,0);
 // Order arms by angle so neighbours on the post point to neighbouring doorways.
 const order=[...portals].sort((m,n)=>Math.atan2(m.x-SIGNPOST.x,m.z-SIGNPOST.z)-Math.atan2(n.x-SIGNPOST.x,n.z-SIGNPOST.z));
 order.forEach((p,i)=>{
  const dx=p.x-SIGNPOST.x,dz=p.z-SIGNPOST.z,arm=new T.Group();arm.position.y=1.5+i*.36;arm.rotation.y=Math.atan2(-dz,dx);post.add(arm);
  const board=new T.Mesh(plank,wood);board.userData.portal=p.id;arm.add(board);pickables.push(board);
  const point=new T.Mesh(tip,new T.MeshStandardMaterial({color:p.color,roughness:.6}));point.position.x=2.78;arm.add(point);
  const map=armTexture(p,textures),label=new T.MeshBasicMaterial({map,toneMapped:false});
  const front=new T.Mesh(face,label);front.position.z=.045;front.userData.portal=p.id;arm.add(front);pickables.push(front);
  // A turned copy on the back, so the name reads from either side of the post.
  const back=new T.Mesh(face,label);back.rotation.y=Math.PI;back.position.set(2.68,0,-.045);back.userData.portal=p.id;arm.add(back);pickables.push(back);
 });

 return{root,pickables,
  animate(t:number,motion:boolean){if(!motion)return;for(const c of cloths){c.mesh.rotation.x=Math.sin(t*.0011+c.phase)*.05;c.mesh.rotation.y=Math.sin(t*.0007+c.phase)*.12;}},
  dispose(){scene.remove(root);root.traverse(o=>{const m=o as T.Mesh;if(m.isMesh){m.geometry.dispose();(Array.isArray(m.material)?m.material:[m.material]).forEach(x=>x.dispose());}});textures.forEach(x=>x.dispose());}
 };
}
