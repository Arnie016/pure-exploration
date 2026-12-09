import * as T from 'three';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Procedural, instanced undergrowth for the garden: arching ferns with real leaflets, fallen leaves and
 * lumpy layered canopies. Every species is one draw call; ferns sway in a vertex shader (no CPU per frame),
 * nothing here casts shadows, and the whole set is generated from a seed so it is identical for every visitor.
 */
type Clear=(x:number,z:number)=>boolean;

/** One fern: eight arching fronds, each a spine of paired triangular leaflets (about 450 triangles). */
export function fernGeometry(){
 const pos:number[]=[],col:number[]=[];const base=new T.Color(0x2f5e45),tip=new T.Color(0x7fae6a),tmp=new T.Color();
 const push=(p:T.Vector3,u:number)=>{pos.push(p.x,p.y,p.z);tmp.copy(base).lerp(tip,u);col.push(tmp.r,tmp.g,tmp.b);};
 const fronds=8,segs=10;
 for(let f=0;f<fronds;f++){
  const yaw=f/fronds*Math.PI*2+(f%2)*.3,len=.85+((f*37)%10)/30,lift=.9+((f*13)%7)/14;
  const dir=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),side=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const spine=(u:number)=>new T.Vector3().addScaledVector(dir,u*len).setY(Math.sin(u*Math.PI*.85)*.55*lift-u*u*.25);
  for(let i=0;i<segs;i++){
   const u0=i/segs,u1=(i+1)/segs,a=spine(u0),b=spine(u1),w=Math.sin((u0+.08)*Math.PI)*.2*(1-u0*.35);
   // Spine sliver, so fronds read as stems from above.
   const s=side.clone().multiplyScalar(.012);push(a.clone().add(s),u0);push(b,u1);push(a.clone().sub(s),u0);
   for(const k of [-1,1]){const out=a.clone().addScaledVector(side,k*w).addScaledVector(dir,w*.55).setY(a.y+w*.12-.03);push(a,u0);push(out,u0+.08);push(b,u1);}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();return g;
}
/** A lumpy canopy blob: displaced icosphere, darker underneath. */
export function crownGeometry(){
 const ico=new T.IcosahedronGeometry(1,3);ico.deleteAttribute('normal');ico.deleteAttribute('uv');const g=mergeVertices(ico);ico.dispose();const p=g.attributes.position,v=new T.Vector3(),cols:number[]=[];const top=new T.Color(0x5f9a67),under=new T.Color(0x1f4436),c=new T.Color();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const n=Math.sin(v.x*5.1+v.y*2.3)*Math.cos(v.z*4.7-v.y*3.1)*.11+Math.sin(v.x*11+v.z*9)*.04;v.multiplyScalar(1+n);if(v.y<-.4)v.y=-.4-(v.y+.4)*.35;p.setXYZ(i,v.x,v.y,v.z);c.copy(under).lerp(top,T.MathUtils.clamp((v.y+.5)/1.4+n*2,0,1));cols.push(c.r,c.g,c.b);}
 g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals();return g;
}
function leafGeometry(){const s=new T.Shape();s.moveTo(0,-.5);s.quadraticCurveTo(.42,-.1,0,.5);s.quadraticCurveTo(-.42,-.1,0,-.5);const g=new T.ShapeGeometry(s,4);g.rotateX(-Math.PI/2);return g;}

const swayMaterial=(time:{value:number})=>{
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.85,side:T.DoubleSide});
 m.onBeforeCompile=sh=>{sh.uniforms.uTime=time;sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  #ifdef USE_INSTANCING
  vec3 iw=instanceMatrix[3].xyz;
  #else
  vec3 iw=vec3(0.);
  #endif
  float sway=sin(uTime*1.3+iw.x*.35+iw.z*.27)*.08+sin(uTime*2.9+iw.z)*.025;transformed.x+=sway*max(transformed.y,0.)*1.6;transformed.z+=sway*.6*max(transformed.y,0.);`);};
 return m;
};

export function buildFlora(world:T.Group,clear:Clear,islands:{x:number;z:number}[]){
 const time={value:0};let seed=90210;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const o=new T.Object3D();const meshes:T.InstancedMesh[]=[];
 // Ferns: clusters on the shrine islands, at grove edges and along the outer promenade.
 const spots:{x:number;z:number;s:number}[]=[];
 for(const isl of islands)for(let j=0;j<9;j++){const a=j*2.399+rand(),r=.4+Math.sqrt(j/9)*2.3;spots.push({x:isl.x+Math.sin(a)*r,z:isl.z+Math.cos(a)*r*.67,s:.7+rand()*.5});}
 let tries=0;while(spots.length<islands.length*9+520&&tries++<20000){const a=rand()*Math.PI*2,r=40+rand()*74,x=Math.cos(a)*r,z=Math.sin(a)*r;if(!clear(x,z))continue;const n=2+Math.floor(rand()*4);for(let k=0;k<n;k++){const px=x+(rand()-.5)*3,pz=z+(rand()-.5)*3;if(clear(px,pz))spots.push({x:px,z:pz,s:.8+rand()*.9});}}
 const ferns=new T.InstancedMesh(fernGeometry(),swayMaterial(time),spots.length);ferns.name='garden-ferns';
 spots.forEach((p,i)=>{o.position.set(p.x,-.2,p.z);o.rotation.set(0,rand()*6.28,0);o.scale.set(p.s*1.3,p.s*(1+rand()*.4),p.s*1.3);o.updateMatrix();ferns.setMatrixAt(i,o.matrix);});
 meshes.push(ferns);
 // Fallen leaves: flat, tinted per instance, under the groves.
 const LEAVES=1400,leaves=new T.InstancedMesh(leafGeometry(),new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide}),LEAVES);leaves.name='garden-leaf-litter';
 const palette=[0x7c8f4a,0xa48b45,0x9a6a3c,0x5d7a4e,0xb59a5c].map(c=>new T.Color(c));let n=0;tries=0;
 while(n<LEAVES&&tries++<40000){const a=rand()*Math.PI*2,r=44+rand()*70,x=Math.cos(a)*r,z=Math.sin(a)*r;if(!clear(x,z))continue;o.position.set(x,-.18+rand()*.01,z);o.rotation.set((rand()-.5)*.3,rand()*6.28,(rand()-.5)*.3);o.scale.setScalar(.22+rand()*.2);o.updateMatrix();leaves.setMatrixAt(n,o.matrix);leaves.setColorAt(n++,palette[Math.floor(rand()*palette.length)]);}
 leaves.count=n;meshes.push(leaves);
 for(const m of meshes){m.castShadow=false;m.receiveShadow=true;m.computeBoundingSphere();m.raycast=()=>{};world.add(m);}
 return{animate:(t:number,motion:boolean)=>{if(motion)time.value=t*.001;}};
}
