import * as T from 'three';
import {material,mergeStatic} from './three-kit';

type LobbyPortal={color:number};

/**
 * The lobby around the fountain: a world orrery overhead (one moon per portal), a living star-chart floor,
 * lantern ring, fireflies, floating islands on the horizon and an aurora behind the falls.
 * Everything is decorative: no colliders, nothing pickable, and it all stops moving when motion is off.
 */
export function buildGardenLobby(parent:T.Group,portals:LobbyPortal[]){
 const root=new T.Group();root.name='garden-lobby';parent.add(root);
 const time={value:0};let seed=4049;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const brass=material(0xc2a46a,.28,.85),stone=material(0x1b3236,.8,.2);
 const colors=portals.length?portals.map(p=>new T.Color(p.color)):[new T.Color(0x83d4d0)];

 // Orrery: floats above the biodome so it never blocks the walk.
 const orrery=new T.Group();orrery.position.set(0,19,0);root.add(orrery);
 const core=new T.Mesh(new T.SphereGeometry(1.5,40,24),new T.MeshBasicMaterial({color:0xffe2a8}));orrery.add(core);
 const haloMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float time;varying vec2 vUv;void main(){vec2 p=vUv-.5;float r=length(p)*2.;float a=atan(p.y,p.x);float rays=pow(max(0.,sin(a*9.+time*.3)),12.)*.35*smoothstep(1.,.15,r);float glow=exp(-r*r*7.)*.9+exp(-r*3.)*.25;gl_FragColor=vec4(vec3(1.,.82,.52)*(glow+rays),1.);}`});
 const halo=new T.Mesh(new T.PlaneGeometry(16,16),haloMat);orrery.add(halo);
 const rings:{ring:T.Group;speed:number}[]=[];
 [[5.2,.35,.012],[7.6,-.5,-.008],[10.2,.18,.005]].forEach(([radius,tilt,speed],i)=>{
  const ring=new T.Group();ring.rotation.x=Math.PI/2+tilt;ring.rotation.y=i*.7;orrery.add(ring);
  ring.add(new T.Mesh(new T.TorusGeometry(radius,.06,8,160),brass));
  for(let k=0;k<48;k++){const a=k/48*Math.PI*2,tick=new T.Mesh(new T.BoxGeometry(.05,.05,k%4?0.18:.42),brass);tick.position.set(Math.cos(a)*radius,Math.sin(a)*radius,0);ring.add(tick);}
  rings.push({ring,speed});
 });
 // One small moon per portal, shared across the three rings, glowing in that portal's colour.
 colors.forEach((c,i)=>{const host=rings[i%3].ring,radius=[5.2,7.6,10.2][i%3],a=i/colors.length*Math.PI*2+i;
  const moon=new T.Mesh(new T.SphereGeometry(.34+rand()*.2,20,12),new T.MeshBasicMaterial({color:c.clone().lerp(new T.Color(0xffffff),.25)}));moon.position.set(Math.cos(a)*radius,Math.sin(a)*radius,0);host.add(moon);
  const glow=new T.Sprite(new T.SpriteMaterial({color:c,transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false,map:dot()}));glow.scale.setScalar(2.2);moon.add(glow);});
 rings.forEach(r=>mergeStatic(r.ring));
 // A light column from the fountain to the core.
 const column=new T.Mesh(new T.CylinderGeometry(.35,1.4,17,24,1,true),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{time},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float time;varying vec2 vUv;void main(){float flow=.55+.45*sin(vUv.y*24.-time*3.);float edge=smoothstep(0.,.25,vUv.y)*smoothstep(1.,.7,vUv.y);gl_FragColor=vec4(vec3(1.,.85,.6)*flow*edge*.22,1.);}`}));
 column.position.set(0,10.5,0);column.raycast=()=>{};root.add(column);

 // Star-chart floor: a wide ring between the dome and the portals, drawn in a shader so it costs one draw call.
 const chart=new T.Mesh(new T.RingGeometry(13.6,27,160,1),new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,blending:T.AdditiveBlending,uniforms:{time},vertexShader:`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`uniform float time;varying vec3 vW;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}void main(){float r=length(vW.xz);float a=atan(vW.z,vW.x);float band=smoothstep(.06,0.,abs(fract(r*.25)-.5)-.44);float dash=step(.5,fract(a*24./6.2832+time*.02*(mod(floor(r*.25),2.)*2.-1.)));vec2 cell=floor(vec2(a*30.,r*1.6));float star=step(.965,h(cell))*(.5+.5*sin(time*2.+h(cell+3.)*20.));float pulse=exp(-pow(fract(r*.06-time*.05)-.5,2.)*90.)*.5;float edge=smoothstep(13.6,15.,r)*smoothstep(27.,24.,r);vec3 col=vec3(.5,.85,.8)*(band*dash*.35+pulse*.25)+vec3(1.,.85,.55)*star*.8;gl_FragColor=vec4(col*edge,1.);}`}));
 chart.rotation.x=-Math.PI/2;chart.position.y=.07;chart.raycast=()=>{};root.add(chart);

 // Lantern ring: thin posts, warm heads, one shared point light would flatten them, so they glow by material alone.
 const postGeo=new T.CylinderGeometry(.06,.09,2.6,6),headGeo=new T.OctahedronGeometry(.3,0),capGeo=new T.ConeGeometry(.2,.18,6),warm=new T.MeshBasicMaterial({color:0xffcf86});
 const posts=new T.InstancedMesh(postGeo,brass,20),heads=new T.InstancedMesh(headGeo,warm,20),caps=new T.InstancedMesh(capGeo,stone,20),o=new T.Object3D();
 for(let i=0;i<20;i++){const a=(i+.5)/20*Math.PI*2,x=Math.cos(a)*14.6,z=Math.sin(a)*14.6;o.position.set(x,1.3,z);o.rotation.set(0,0,0);o.scale.setScalar(1);o.updateMatrix();posts.setMatrixAt(i,o.matrix);o.position.y=2.85;o.updateMatrix();heads.setMatrixAt(i,o.matrix);o.position.y=3.24;o.updateMatrix();caps.setMatrixAt(i,o.matrix);}
 for(const m of[posts,heads,caps]){m.raycast=()=>{};root.add(m);}
 const lanternGlow=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Array.from({length:20},(_,i)=>{const a=(i+.5)/20*Math.PI*2;return[Math.cos(a)*14.6,2.85,Math.sin(a)*14.6];}).flat(),3)),new T.PointsMaterial({color:0xffc678,size:2.4,map:dot(),transparent:true,opacity:.7,blending:T.AdditiveBlending,depthWrite:false}));
 root.add(lanternGlow);

 // Fireflies drifting through the lobby and between the gates.
 const flyPts:number[]=[];for(let i=0;i<320;i++){const a=rand()*Math.PI*2,r=6+Math.sqrt(rand())*42;flyPts.push(Math.cos(a)*r,.6+rand()*7,Math.sin(a)*r);}
 const flies=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(flyPts,3)),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time},vertexShader:`uniform float time;varying float vA;void main(){vec3 p=position;float s=p.x*.37+p.z*.21;p+=vec3(sin(time*.4+s)*1.2,sin(time*.7+s*2.)*.6,cos(time*.35+s)*1.2);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(60./-mv.z,1.,9.);vA=.35+.65*pow(.5+.5*sin(time*2.3+s*5.),3.);}`,fragmentShader:`varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.86,.5)*exp(-r*r*4.)*vA,1.);}`}));
 flies.frustumCulled=false;root.add(flies);

 // Floating islands on the horizon make the garden read as one stop in a larger world.
 const islands:{g:T.Group;y:number;phase:number}[]=[];const rock=material(0x23393b,.9,.1),turf=material(0x3d6b52,.9),crown=material(0x2f5a49,.9);
 for(let i=0;i<7;i++){const a=i/7*Math.PI*2+.4,r=88+rand()*22,g=new T.Group(),s=2.4+rand()*2.4;g.position.set(Math.cos(a)*r,26+rand()*18,Math.sin(a)*r);g.scale.setScalar(s);g.rotation.y=rand()*6;root.add(g);
  const base=new T.Mesh(new T.ConeGeometry(2.4,4.2,7),rock);base.rotation.x=Math.PI;base.position.y=-2.1;g.add(base);
  const top=new T.Mesh(new T.CylinderGeometry(2.5,2.4,.4,7),turf);g.add(top);
  for(let k=0;k<3;k++){const t=new T.Mesh(new T.SphereGeometry(.7,10,7),crown);t.position.set(Math.cos(k*2.1)*1.1,.9+k*.15,Math.sin(k*2.1)*1.1);t.scale.y=1.3;g.add(t);}
  if(i%2===0){const fall=new T.Mesh(new T.PlaneGeometry(.5,7),new T.MeshBasicMaterial({color:0x9fe3dc,transparent:true,opacity:.35,depthWrite:false,side:T.DoubleSide}));fall.position.set(2.3,-3.5,0);fall.rotation.y=Math.PI/2;g.add(fall);}
  mergeStatic(g);g.traverse(m=>{(m as T.Mesh).raycast=()=>{};});islands.push({g,y:g.position.y,phase:rand()*6});}

 // Aurora curtains behind the falls.
 const auroraMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{time},vertexShader:`uniform float time;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;p.z+=sin(p.x*.03+time*.15)*10.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,fragmentShader:`uniform float time;varying vec2 vUv;void main(){float bands=.5+.5*sin(vUv.x*38.+sin(vUv.x*7.+time*.4)*3.+time*.25);bands=pow(bands,3.);float fade=smoothstep(0.,.35,vUv.y)*smoothstep(1.,.55,vUv.y)*smoothstep(0.,.15,vUv.x)*smoothstep(1.,.85,vUv.x);vec3 col=mix(vec3(.2,.95,.7),vec3(.55,.4,1.),vUv.y);gl_FragColor=vec4(col*bands*fade*.28,1.);}`});
 for(const [x,z,ry] of [[-40,-150,.25],[60,-140,-.35]]){const a=new T.Mesh(new T.PlaneGeometry(170,55,60,1),auroraMat);a.position.set(x,68,z);a.rotation.y=ry;a.raycast=()=>{};root.add(a);}

 return{
  animate(t:number,motion:boolean,camera:T.Camera){
   halo.quaternion.copy(camera.quaternion);
   if(!motion)return;time.value=t/1000;
   for(const r of rings)r.ring.rotation.z+=r.speed;
   core.scale.setScalar(1+Math.sin(t*.002)*.05);orrery.position.y=19+Math.sin(t*.0006)*.4;
   for(const i of islands){i.g.position.y=i.y+Math.sin(t*.0004+i.phase)*1.4;i.g.rotation.y+=.0004;}
  }
 };
}

let dotTexture:T.Texture|null=null;
function dot(){if(dotTexture)return dotTexture;const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d')!,g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.35,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);dotTexture=new T.CanvasTexture(c);return dotTexture;}
