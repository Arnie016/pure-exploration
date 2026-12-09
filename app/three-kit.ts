import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const material=(color:number,roughness=.65,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});
export function kit(group:T.Group|T.Scene){
 const add=(o:T.Mesh,x=0,y=0,z=0)=>{o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;group.add(o);return o;};
 const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material)=>add(new T.Mesh(new T.BoxGeometry(w,h,d),m),x,y,z);
 const cyl=(x:number,y:number,z:number,r:number,h:number,m:T.Material,rTop=r,sides=32)=>add(new T.Mesh(new T.CylinderGeometry(rTop,r,h,sides),m),x,y,z);
 const ball=(x:number,y:number,z:number,r:number,m:T.Material)=>add(new T.Mesh(new T.SphereGeometry(r,24,16),m),x,y,z);
 const rod=(a:T.Vector3,b:T.Vector3,r:number,m:T.Material)=>{const mesh=new T.Mesh(new T.CylinderGeometry(r,r,a.distanceTo(b),8),m);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());group.add(mesh);return mesh;};
 return{box,cyl,ball,rod,add};
}
export function textSprite(text:string,color='#d2e6db',size=2){const c=document.createElement('canvas');c.width=640;c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle='rgba(8,24,25,.86)';ctx.beginPath();ctx.roundRect(8,16,624,96,28);ctx.fill();ctx.font='500 34px system-ui';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(text,320,78);const m=new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false});const sp=new T.Sprite(m);sp.scale.set(size,size*.2,1);return sp;}
export function disposeScene(scene:T.Object3D){const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>();scene.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line||o instanceof T.Points){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}if(o instanceof T.Sprite)materials.add(o.material);});geometries.forEach(g=>g.dispose());materials.forEach(m=>{const t=(m as T.MeshBasicMaterial).map;t?.dispose();m.dispose();});}
export const foxColors:Record<string,number>={amber:0xcd7c49,mint:0x5caaa1,silver:0x9daeb8,rose:0xc47b89};
export type FoxAccessory='none'|'hat'|'mustache'|'boots';
export function fox(color='amber',accessory:FoxAccessory='none'){
 // An explorer fox: tapered snout, black-tipped ears and socks, a big curled brush tail, scarf and satchel.
 const root=new T.Group(),{ball,cyl,add,rod,box}=kit(root),furColor=new T.Color(foxColors[color]||foxColors.amber),fur=material(furColor.getHex(),.86),furDeep=material(furColor.clone().multiplyScalar(.72).getHex(),.9),cream=material(0xfff0d8,.95),dark=material(0x16191c,.5),pink=material(0xd99a8f,.8),visor=material(0x7ce0d3,.2,.5),scarf=material(0x2f7f78,.7),leather=material(0x6b4a33,.75),shine=new T.MeshBasicMaterial({color:0xffffff});
 // Body and chest ruff.
 const body=ball(0,.7,0,.4,fur);body.scale.set(.82,1.12,1.02);const belly=ball(0,.66,.17,.29,cream);belly.scale.set(.9,1.2,.75);
 for(let i=0;i<3;i++){const tuft=add(new T.Mesh(new T.ConeGeometry(.1,.26,5),cream),(i-1)*.1,.9,.33);tuft.rotation.x=Math.PI*.92;}
 // Head: round skull, cheek fluff, a proper tapered snout.
 const head=ball(0,1.34,.06,.37,fur);head.scale.set(1.1,.92,1);
 const snout=add(new T.Mesh(new T.ConeGeometry(.19,.46,16),fur),0,1.25,.46);snout.rotation.x=Math.PI/2;snout.scale.set(1,1,.78);
 const chin=add(new T.Mesh(new T.ConeGeometry(.155,.4,16),cream),0,1.19,.45);chin.rotation.x=Math.PI/2;chin.scale.set(1.05,1,.6);
 const nose=ball(0,1.27,.69,.055,dark);nose.scale.set(1.2,.8,.9);ball(-.015,1.29,.73,.013,shine);
 const mouth=rod(new T.Vector3(-.05,1.15,.58),new T.Vector3(.05,1.15,.58),.007,dark);mouth.rotation.z+=.1;
 for(const sign of[-1,1]){
  const cheek=add(new T.Mesh(new T.ConeGeometry(.16,.36,4),cream),sign*.33,1.2,.18);cheek.rotation.z=-sign*1.25;cheek.rotation.y=sign*.3;
  const eyeWhite=ball(sign*.16,1.39,.36,.075,cream);eyeWhite.scale.set(1.15,1,.5);
  const eye=ball(sign*.165,1.39,.385,.062,dark);eye.scale.set(1,1.18,.55);ball(sign*.145,1.415,.415,.017,shine);
  const brow=add(new T.Mesh(new T.CapsuleGeometry(.018,.08,3,6),furDeep),sign*.17,1.48,.35);brow.rotation.z=sign*1.35;
  for(let i=0;i<3;i++)rod(new T.Vector3(sign*.12,1.24-i*.03,.56),new T.Vector3(sign*(.36+i*.02),1.27-i*.06,.5),.0035,cream);
  // Ears with black tips and pink lining.
  const ear=add(new T.Mesh(new T.ConeGeometry(.2,.58,4),fur),sign*.25,1.76,0);ear.rotation.z=-sign*.24;ear.rotation.y=Math.PI/4;
  const inner=add(new T.Mesh(new T.ConeGeometry(.12,.38,4),pink),sign*.24,1.73,.07);inner.rotation.z=-sign*.24;inner.rotation.y=Math.PI/4;
  const tipEar=new T.Mesh(new T.ConeGeometry(.086,.175,4),dark);tipEar.position.y=.21;ear.add(tipEar);
  // Legs: fur thigh, black sock, foot (feet are named for the walk cycle).
  const thigh=ball(sign*.2,.42,-.02,.17,fur);thigh.scale.set(.9,1.2,1.1);cyl(sign*.21,.26,.03,.075,.24,dark,.085,10);
  const foot=ball(sign*.21,.16,.08,.13,accessory==='boots'?visor:dark);foot.name='fox-foot';foot.scale.set(.85,.7,1.45);
  // Arms: fur sleeve with a black paw, rotated by the walk cycle.
  const arm=cyl(sign*.33,.72,.12,.08,.42,fur,.07,12);arm.name='fox-arm';arm.rotation.z=sign*.2;
  const paw=new T.Mesh(new T.SphereGeometry(.088,16,12),dark);paw.position.set(0,-.23,.02);paw.castShadow=true;arm.add(paw);
 }
 // Scarf with one tail flowing back, and a small satchel on a strap.
 const wrap=add(new T.Mesh(new T.TorusGeometry(.27,.075,10,28),scarf),0,1.05,.03);wrap.rotation.x=Math.PI/2;wrap.scale.set(1,1.05,1);
 const end=box(.14,.86,-.3,.13,.36,.04,scarf);end.rotation.set(.45,.2,.25);const end2=box(.2,.66,-.36,.11,.2,.035,scarf);end2.rotation.set(.7,.3,.4);
 rod(new T.Vector3(-.26,1.02,.12),new T.Vector3(.3,.55,.2),.02,leather);rod(new T.Vector3(-.26,1.02,-.1),new T.Vector3(.3,.55,-.05),.02,leather);
 const bag=box(.36,.52,.08,.12,.22,.28,leather);bag.rotation.z=-.15;box(.43,.58,.08,.02,.1,.29,material(0x8a6545,.7));ball(.44,.52,.1,.02,visor);
 // Tail: a curling chain of fur puffs ending in a cream tip. The group is swung by the scene.
 const tailRoot=new T.Group();tailRoot.position.set(0,.5,-.3);root.add(tailRoot);
 const tailPath=new T.CatmullRomCurve3([new T.Vector3(0,0,-.05),new T.Vector3(.06,.05,-.35),new T.Vector3(.15,.2,-.62),new T.Vector3(.21,.45,-.82),new T.Vector3(.2,.72,-.9)]);
 for(let i=0;i<=13;i++){const u=i/13,p=tailPath.getPoint(u),r=.12+Math.sin(Math.min(1,u*1.15)*Math.PI)*.16+(u>.9?-.05:0),puff=new T.Mesh(new T.SphereGeometry(Math.max(.07,r),18,12),u>.66?cream:fur);puff.position.copy(p);puff.scale.set(.92,1,1.1);puff.castShadow=true;tailRoot.add(puff);}
 const pendant=ball(0,.97,.33,.045,visor);pendant.scale.set(.8,1.2,.4);
 if(accessory==='hat'){cyl(0,1.68,.04,.42,.05,dark);cyl(0,1.86,.04,.24,.34,dark);cyl(0,1.73,.04,.247,.06,visor);}
 if(accessory==='mustache')for(const sign of[-1,1]){const curl=ball(sign*.09,1.17,.64,.09,dark);curl.scale.set(1.3,.35,.35);curl.rotation.z=sign*.22;}
 // Fewer draw calls per fox: body parts merge; arms, feet and the tail stay separate so they can move.
 mergeStatic(tailRoot);mergeStatic(root,new Set<T.Object3D>([tailRoot,...root.children.filter(c=>c.name==='fox-arm'||c.name==='fox-foot')]));
 root.userData.tail=tailRoot;return root;
}

/**
 * Collapse a static subtree into one mesh per material, so a gate built from sixty primitives costs a handful of draw calls.
 * Anything inside a `keep` object (animated parts) is left alone. Geometry is baked into root-local space.
 */
export function mergeStatic(root:T.Object3D,keep:Set<T.Object3D>=new Set()){
 root.updateMatrixWorld(true);const toLocal=new T.Matrix4().copy(root.matrixWorld).invert(),m=new T.Matrix4();
 const kept=(o:T.Object3D)=>{for(let a:T.Object3D|null=o;a&&a!==root;a=a.parent)if(keep.has(a))return true;return false;};
 const buckets=new Map<string,{material:T.Material;geos:T.BufferGeometry[];cast:boolean;receive:boolean;order:number;meshes:T.Mesh[]}>();
 root.traverse(o=>{
  if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||Array.isArray(o.material)||kept(o)||o.raycast!==T.Mesh.prototype.raycast)return;
  const g=o.geometry,key=`${o.material.uuid}|${Object.keys(g.attributes).sort().join(',')}|${g.index?1:0}|${o.castShadow}|${o.renderOrder}`;
  let b=buckets.get(key);if(!b){b={material:o.material,geos:[],cast:o.castShadow,receive:o.receiveShadow,order:o.renderOrder,meshes:[]};buckets.set(key,b);}
  b.geos.push(g.clone().applyMatrix4(m.multiplyMatrices(toLocal,o.matrixWorld)));b.meshes.push(o);
 });
 for(const b of buckets.values()){
  if(b.meshes.length<2){b.geos.forEach(g=>g.dispose());continue;}
  const merged=mergeGeometries(b.geos,false);b.geos.forEach(g=>g.dispose());if(!merged)continue;
  for(const o of b.meshes){o.parent?.remove(o);o.geometry.dispose();}
  const mesh=new T.Mesh(merged,b.material);mesh.castShadow=b.cast;mesh.receiveShadow=b.receive;mesh.renderOrder=b.order;root.add(mesh);
 }
}
