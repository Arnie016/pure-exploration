import * as T from 'three';
import {material,mergeStatic} from './three-kit';

/**
 * The Physics Textbook, floating over the lobby: a giant open antique book (Field Garden) with engraved
 * parchment plates, leather boards, brass corners, a silk ribbon, a page that keeps turning and small brass
 * models (pendulum, orbit, falling apple) hovering above the spread. Clicking it opens Field Garden.
 * Textures are drawn on a canvas at load, so there are no image downloads.
 */
type Plate=(g:CanvasRenderingContext2D,w:number,h:number)=>void;
const INK='#3b2717';

function parchment(draw:Plate,title:string,plate:string,seed:number){
 const w=512,h=704,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d')!;
 let s=seed;const rand=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
 const grad=g.createRadialGradient(w*.5,h*.45,60,w*.5,h*.5,w*.85);grad.addColorStop(0,'#efe2c2');grad.addColorStop(.7,'#e0cc9e');grad.addColorStop(1,'#b8955f');
 g.fillStyle=grad;g.fillRect(0,0,w,h);
 for(let i=0;i<2600;i++){g.fillStyle=`rgba(${90+rand()*40|0},${60+rand()*30|0},30,${rand()*.07})`;g.fillRect(rand()*w,rand()*h,1+rand()*2,1+rand()*2);}
 for(let i=0;i<7;i++){const x=rand()*w,y=rand()*h,r=10+rand()*34;const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,'rgba(120,80,30,.14)');f.addColorStop(1,'rgba(120,80,30,0)');g.fillStyle=f;g.fillRect(x-r,y-r,r*2,r*2);}
 g.strokeStyle=INK;g.lineWidth=2;g.strokeRect(26,26,w-52,h-52);g.lineWidth=.8;g.strokeRect(34,34,w-68,h-68);
 g.fillStyle=INK;g.textAlign='center';g.font='italic 20px Georgia, serif';g.fillText(plate,w/2,74);
 g.font='bold 30px Georgia, serif';g.fillText(title,w/2,112);
 g.beginPath();g.moveTo(w/2-90,128);g.lineTo(w/2+90,128);g.lineWidth=1;g.stroke();
 g.save();g.translate(0,150);draw(g,w,h-260);g.restore();
 g.font='15px Georgia, serif';g.globalAlpha=.75;
 for(let l=0;l<4;l++){const y=h-96+l*19,len=w-120-(l===3?160:0);g.fillRect(60,y,len,1.2);}
 g.globalAlpha=1;
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
const hatch=(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,step=6)=>{g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.lineWidth=.7;for(let i=-h;i<w;i+=step){g.beginPath();g.moveTo(x+i,y+h);g.lineTo(x+i+h,y);g.stroke();}g.restore();};
const plates:{title:string;draw:Plate}[]=[
 {title:'Of Falling Bodies',draw:(g,w)=>{g.strokeStyle=INK;g.lineWidth=1.6;g.beginPath();g.moveTo(80,40);g.lineTo(110,40);g.lineTo(130,360);g.lineTo(60,360);g.closePath();g.stroke();hatch(g,60,40,70,320,7);
  for(let i=0;i<7;i++){const y=50+i*i*6.5;g.beginPath();g.arc(190,y,7,0,7);g.stroke();g.beginPath();g.arc(260,50+i*i*6.5,11,0,7);g.stroke();g.font='13px Georgia';g.fillStyle=INK;g.fillText(String(i*i),330,y+4);}
  g.setLineDash([3,4]);g.beginPath();g.moveTo(150,50);g.lineTo(w-60,50);g.stroke();g.setLineDash([]);g.font='italic 16px Georgia';g.fillText('s ∝ t²',w-110,300);}},
 {title:'Of the Pendulum',draw:(g,w)=>{g.strokeStyle=INK;g.lineWidth=1.5;g.beginPath();g.moveTo(w/2-120,30);g.lineTo(w/2+120,30);g.stroke();hatch(g,w/2-120,14,240,16,5);
  for(const a of [-.5,-.25,0,.25,.5]){const x=w/2+Math.sin(a)*260,y=30+Math.cos(a)*260;g.globalAlpha=a===0?1:.35;g.beginPath();g.moveTo(w/2,30);g.lineTo(x,y);g.stroke();g.beginPath();g.arc(x,y,16,0,7);g.stroke();if(a===0)hatch(g,x-16,y-16,32,32,4);}
  g.globalAlpha=1;g.beginPath();g.arc(w/2,30,260,Math.PI/2-.55,Math.PI/2+.55);g.setLineDash([2,4]);g.stroke();g.setLineDash([]);g.font='italic 16px Georgia';g.fillStyle=INK;g.fillText('T = 2π √(L/g)',w/2,350);}},
 {title:'Of the Motions of Planets',draw:(g,w)=>{g.strokeStyle=INK;g.lineWidth=1.4;const cx=w/2,cy=190;g.beginPath();g.ellipse(cx,cy,190,120,0,0,7);g.stroke();
  g.beginPath();g.arc(cx-110,cy,16,0,7);g.stroke();for(let k=0;k<12;k++){const a=k/12*7;g.beginPath();g.moveTo(cx-110+Math.cos(a)*20,cy+Math.sin(a)*20);g.lineTo(cx-110+Math.cos(a)*30,cy+Math.sin(a)*30);g.stroke();}
  g.fillStyle='rgba(59,39,23,.12)';g.beginPath();g.moveTo(cx-110,cy);for(let a=-.35;a<=.35;a+=.05)g.lineTo(cx+190*Math.cos(a),cy+120*Math.sin(a));g.closePath();g.fill();g.stroke();
  g.beginPath();g.moveTo(cx-110,cy);for(let a=2.6;a<=3.68;a+=.05)g.lineTo(cx+190*Math.cos(a),cy+120*Math.sin(a));g.closePath();g.fill();g.stroke();
  g.beginPath();g.arc(cx+190,cy,8,0,7);g.fillStyle=INK;g.fill();g.font='italic 16px Georgia';g.fillText('equal areas in equal times',cx,350);}},
 {title:'Of Light & the Prism',draw:(g,w)=>{g.strokeStyle=INK;g.lineWidth=1.5;const cx=w/2;g.beginPath();g.moveTo(cx,60);g.lineTo(cx+90,230);g.lineTo(cx-90,230);g.closePath();g.stroke();hatch(g,cx-90,60,180,170,9);
  g.beginPath();g.moveTo(40,180);g.lineTo(cx-45,150);g.stroke();
  ['#7a2a1c','#9a6a1c','#6e7a2a','#2a5a6a','#3a2a6a'].forEach((col,i)=>{g.strokeStyle=col;g.beginPath();g.moveTo(cx+40,150);g.lineTo(w-40,170+i*22);g.stroke();});
  g.fillStyle=INK;g.font='italic 16px Georgia';g.fillText('white light, unwoven',cx,320);}},
];

export function buildGardenBook(parent:T.Group){
 const root=new T.Group();root.name='physics-textbook';const home=new T.Vector3(-46,25,-22);root.position.copy(home);root.scale.setScalar(2.1);
 // Tilt the open spread toward the overview camera so the plates read from the garden view.
 {const y=new T.Vector3(52,50,86).sub(home).normalize(),top=new T.Vector3(0,1,0).addScaledVector(y,-y.y).normalize(),z=top.clone().negate(),x=new T.Vector3().crossVectors(y,z);root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));}parent.add(root);
 const textures:T.Texture[]=[];const pickables:T.Object3D[]=[];
 const leather=material(0x4a1f17,.82,.05),brass=material(0xc29b54,.3,.85),pageEdge=material(0xd9c79c,.95,0);
 const W=6.4,H=8.6;// one page
 const pageMats=plates.map((p,i)=>{const t=parchment(p.draw,p.title,`Plate ${['I','II','III','IV'][i]}`,7+i*31);textures.push(t);return new T.MeshStandardMaterial({map:t,roughness:.92,side:T.DoubleSide});});
 // Curved page surface: the paper rises from the gutter and falls to the fore-edge.
 const curved=()=>{const geo=new T.PlaneGeometry(W,H,24,1);const pos=geo.attributes.position;for(let i=0;i<pos.count;i++){const u=(pos.getX(i)+W/2)/W;pos.setX(i,u*W);pos.setZ(i,Math.sin(Math.min(1,u*1.4)*Math.PI*.5)*.9-u*u*.35);}geo.rotateX(-Math.PI/2);geo.computeVertexNormals();return geo;};
 // The left page is the mirrored curve, so mirror its texture back to read correctly.
 const leftMap=pageMats[0].map!.clone();leftMap.wrapS=T.RepeatWrapping;leftMap.repeat.x=-1;leftMap.offset.x=1;leftMap.needsUpdate=true;textures.push(leftMap);
 const left=new T.Mesh(curved(),new T.MeshStandardMaterial({map:leftMap,roughness:.92,side:T.DoubleSide}));left.scale.x=-1;left.position.y=.62;root.add(left);
 const right=new T.Mesh(curved(),pageMats[1]);right.position.y=.62;root.add(right);
 // Page blocks and boards.
 for(const side of [-1,1]){
  const block=new T.Mesh(new T.BoxGeometry(W-.2,.55,H-.25),pageEdge);block.position.set(side*(W/2+.05),.3,0);root.add(block);
  const board=new T.Mesh(new T.BoxGeometry(W+.35,.16,H+.5),leather);board.position.set(side*(W/2+.12),-.02,0);root.add(board);
  for(const z of [-1,1]){const corner=new T.Mesh(new T.BoxGeometry(.9,.2,.9),brass);corner.position.set(side*(W+.05),.0,z*(H/2+.05));root.add(corner);}
  const boss=new T.Mesh(new T.CylinderGeometry(.42,.5,.14,20),brass);boss.position.set(side*(W/2+.12),-.12,0);root.add(boss);
 }
 const spine=new T.Mesh(new T.CylinderGeometry(.55,.55,H+.5,18,1,true,Math.PI,Math.PI),leather);spine.rotation.x=Math.PI/2;spine.position.y=-.05;root.add(spine);
 for(const z of [-2.8,0,2.8]){const band=new T.Mesh(new T.TorusGeometry(.56,.06,6,18,Math.PI),brass);band.position.set(0,-.05,z);band.rotation.z=Math.PI;root.add(band);}
 const ribbon=new T.Mesh(new T.PlaneGeometry(.32,6),new T.MeshStandardMaterial({color:0x8a1e22,roughness:.6,side:T.DoubleSide}));ribbon.position.set(.25,-.6,H/2+2.4);ribbon.rotation.x=-1.25;root.add(ribbon);
 // The turning leaf: pivots at the gutter, shows plate III then IV.
 const leafPivot=new T.Group();leafPivot.position.y=.66;root.add(leafPivot);
 const leafGeo=new T.PlaneGeometry(W,H,24,1);leafGeo.translate(W/2,0,0);leafGeo.rotateX(-Math.PI/2);
 const leafBase=Float32Array.from(leafGeo.attributes.position.array as Float32Array);
 const leafFront=new T.Mesh(leafGeo,pageMats[2]),leafBack=new T.Mesh(leafGeo,pageMats[3]);leafBack.scale.y=-1;leafBack.position.y=-.005;leafPivot.add(leafFront,leafBack);
 // Brass models over the spread: pendulum, a small orrery and an apple mid-fall.
 const models=new T.Group();models.position.y=1.4;root.add(models);
 const gallows=new T.Mesh(new T.TorusGeometry(1.4,.05,6,24,Math.PI),brass);gallows.position.set(-3.6,1.4,-1.2);models.add(gallows);
 const bobPivot=new T.Group();bobPivot.position.set(-3.6,2.8,-1.2);models.add(bobPivot);
 const rod=new T.Mesh(new T.CylinderGeometry(.025,.025,2.2,5),brass);rod.position.y=-1.1;bobPivot.add(rod);const bob=new T.Mesh(new T.SphereGeometry(.28,16,10),brass);bob.position.y=-2.2;bobPivot.add(bob);
 const orbit=new T.Group();orbit.position.set(3.4,1.2,-.6);models.add(orbit);
 orbit.add(new T.Mesh(new T.SphereGeometry(.42,18,12),new T.MeshBasicMaterial({color:0xffd58a})));
 const ringGeo=new T.TorusGeometry(1.6,.03,6,64);const ring=new T.Mesh(ringGeo,brass);ring.rotation.x=Math.PI/2;ring.scale.y=.75;orbit.add(ring);
 const planet=new T.Mesh(new T.SphereGeometry(.18,12,8),material(0x3f7d6a,.5,.2));orbit.add(planet);
 const apple=new T.Mesh(new T.SphereGeometry(.3,14,10),material(0x9c3a28,.5,.05));apple.position.set(.2,3,1.5);models.add(apple);
 mergeStatic(root,new Set<T.Object3D>([left,right,leafPivot,models]));
 root.traverse(o=>{o.userData.portal='field-garden';if(o instanceof T.Mesh){pickables.push(o);o.castShadow=false;}});
 const pos=leafGeo.attributes.position;
 const animate=(t:number,motion:boolean)=>{
  if(!motion)return;const s=t*.001;
  root.position.y=home.y+Math.sin(s*.6)*.45;
  // One leaf turn every 9 s: rest on the right, lift, cross and settle.
  const cycle=(s%9)/9,turn=cycle<.25?0:cycle>.75?1:(cycle-.25)/.5,e=turn*turn*(3-2*turn);leafPivot.rotation.z=e*Math.PI;
  const bend=Math.sin(e*Math.PI)*.9;for(let i=0;i<pos.count;i++){const x=leafBase[i*3];pos.setY(i,leafBase[i*3+1]+Math.sin(x/W*Math.PI)*bend*1.2-x/W*bend*.4);}pos.needsUpdate=true;
  bobPivot.rotation.z=Math.sin(s*1.9)*.45;const a=s*.7;planet.position.set(Math.cos(a)*1.6,0,Math.sin(a)*1.2);ring.rotation.z=s*.05;
  const fall=(s*.8)%1;apple.position.y=3.2-fall*fall*2.6;apple.scale.setScalar(fall>.92?(1-fall)/.08:1);
 };
 return{root,pickables,animate,dispose:()=>textures.forEach(t=>t.dispose())};
}
