import * as THREE from '../spacetime-lab/vendor/three.module.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = v => v * Math.PI / 180;
// Antique instrument palette: aged brass, walnut, ivory, verdigris and oxblood.
const palette = { brass:0xb08a45, dark:0x4a3324, pale:0xe3d6b8, glass:0xbcd2c2, green:0x3f7d6a, red:0x9c4a35, wood:0x6e5039 };
export class Stage {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, powerPreference:'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0xe9dcc0,0);
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-5,5,3,-3,.1,60);
    this.camera.position.set(5.6,5.3,10);
    this.camera.lookAt(0,1.0,0);
    this.scene.add(new THREE.HemisphereLight(0xfff4dc,0x7a6a52,2));
    const key = new THREE.DirectionalLight(0xfff3da,4);
    key.position.set(-4,9,6);key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{ left:-7,right:7,top:7,bottom:-7,near:.1,far:30 });
    key.shadow.bias=-.001; key.shadow.normalBias=.04;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xf0dcc0,1.5);fill.position.set(5,3,-5);this.scene.add(fill);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({ color:0x4a3324,opacity:.18 }));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.025;floor.receiveShadow=true;this.scene.add(floor);
    this.group=new THREE.Group();this.scene.add(this.group);
    this.motion=true;this.time=0;this.last=performance.now();this.updates=[];
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.motion=!this.reduced;
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);
    this.resize();this.animate=this.animate.bind(this);this.frame=requestAnimationFrame(this.animate);
  }
  resize(){const w=this.container.clientWidth,h=this.container.clientHeight;this.renderer.setSize(w,h,false);const aspect=w/h;const span=2.5;this.camera.left=-span*aspect;this.camera.right=span*aspect;this.camera.top=span;this.camera.bottom=-span;this.camera.updateProjectionMatrix();this.onResize?.();}
  material(color,opts={}){return new THREE.MeshStandardMaterial({color,roughness:.37,metalness:color===palette.brass?.72:.12,...opts});}
  mesh(geo,color,x=0,y=0,z=0,opts={}){const m=new THREE.Mesh(geo,this.material(color,opts));m.position.set(x,y,z);m.castShadow=!opts.transparent;m.receiveShadow=true;this.group.add(m);return m;}
  box(w,h,d,color,x=0,y=0,z=0,opts={}){return this.mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,opts);}
  sphere(r,color,x=0,y=0,z=0,opts={}){return this.mesh(new THREE.SphereGeometry(r,24,16),color,x,y,z,opts);}
  cylinder(r1,r2,h,color,x=0,y=0,z=0,opts={}){return this.mesh(new THREE.CylinderGeometry(r1,r2,h,48),color,x,y,z,opts);}
  ring(r,t,color,x=0,y=0,z=0){return this.mesh(new THREE.TorusGeometry(r,t,8,64),color,x,y,z);}
  wire(points,color=palette.brass,r=.025){const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));return this.mesh(new THREE.TubeGeometry(curve,Math.max(20,points.length*12),r,6,false),color);}
  line(points,color=palette.green){const geo=new THREE.BufferGeometry().setFromPoints(points.map(v=>new THREE.Vector3(...v)));const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity:.75}));this.group.add(line);return line;}
  arrow(a,b,color=palette.green){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b);const len=va.distanceTo(vb);if(len<.005)return;const arrow=new THREE.ArrowHelper(vb.sub(va).normalize(),va,len,color,.15,.08);this.group.add(arrow);return arrow;}
  base(){this.cylinder(3.25,3.3,.13,palette.pale,0,.065,0);this.cylinder(3.0,3.15,.1,0xd5d1bf,0,.16,0);const trim=this.ring(3.1,.018,palette.brass,0,.21,0);trim.rotation.x=Math.PI/2;}
  lamp(x,y,z,intensity=1){this.cylinder(.2,.28,.12,palette.brass,x,y,z);const bulb=this.sphere(.16,0xe8f3ce,x,y+.22,z,{emissive:0x7dcfa4,emissiveIntensity:clamp(intensity,.02,2)});return bulb;}
  battery(x,y,z){this.box(.56,.72,.4,palette.dark,x,y,z);this.box(.4,.12,.25,palette.brass,x,y+.42,z);this.box(.23,.035,.01,0xf6ead2,x,y,z+.205);this.box(.035,.23,.01,0xf6ead2,x,y,z+.208);}
  cart(x,mass=2,color=palette.dark){const s=.55+Math.sqrt(mass)*.11;const body=this.box(s,.37,.55,color,x,.53,0);const pieces=[body];for(const dx of [-s*.34,s*.34])for(const z of [-.3,.3]){const wheel=this.cylinder(.11,.11,.08,palette.brass,x+dx,.32,z);wheel.rotation.x=Math.PI/2;pieces.push(wheel);}return {move:v=>pieces.forEach(o=>o.position.x+=v-x),pieces};}
  clear(){this.updates=[];while(this.group.children.length){const obj=this.group.children.pop();obj.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});}this.time=0;}
  show(topic,p,r){this.clear();this.base();this.topic=topic;this.p=p;this.result=r;
    switch(topic.family){
      case 'capacitor':this.capacitor(p,r);break;
      case 'charges':this.charges(topic,p,r);break;
      case 'circuit':this.circuit(topic,p,r);break;
      case 'coil':this.coil(topic,p,r);break;
      case 'track':this.track(topic,p,r);break;
      case 'fall':this.fall(p,r);break;
      case 'spring':this.spring(topic,p,r);break;
      case 'ramp':this.ramp(p,r);break;
      case 'collision':this.collision(p,r);break;
      case 'projectile':this.projectile(p,r);break;
      case 'orbit':this.orbit(topic,p,r);break;
      case 'pendulum':this.pendulum(p,r);break;
      case 'lever':this.lever(p,r);break;
      case 'press':this.press(p,r);break;
      case 'tank':this.tank(p,r);break;
      case 'wave':this.wave(topic,p,r);break;
      case 'optics':this.optics(topic,p,r);break;
      case 'thermal':this.thermal(topic,p,r);break;
      case 'gas':this.gas(topic,p,r);break;
      case 'atom':this.atom(topic,p,r);break;
    }
    this.renderer.render(this.scene,this.camera);
  }
  capacitor(p,r){
    const gap=.35+p.gap*.095,side=1.1+Math.sqrt(p.area/400)*.55;
    for(const sign of [-1,1]){
      const x=sign*gap;this.box(.07,side,side,palette.brass,x,1.25,0);this.box(.06,.62,.06,palette.dark,x,.5,0);this.cylinder(.17,.2,.05,palette.dark,x,.23,0);
      const count=clamp(Math.round(Math.abs(r.charge)*1e10),4,28);
      for(let j=0;j<count;j++){const yy=.65+(j%7)*.18,zz=(Math.floor(j/7)-1.5)*.28;this.sphere(.034,sign<0?0xcc754d:palette.green,x-sign*.05,yy,zz,{emissive:sign<0?0xa04522:0x35b897,emissiveIntensity:.65});}
    }
    if(p.dielectric>1.05)this.box(gap*.9,side*.91,side*.9,palette.glass,0,1.25,0,{transparent:true,opacity:.28,roughness:.12,metalness:0});
    const lines=clamp(Math.round(r.field/900),3,16);for(let i=0;i<lines;i++){const y=.7+(i%4)*.32,z=(Math.floor(i/4)-1.5)*.3;this.arrow([-gap+.04,y,z],[gap-.04,y,z],palette.green);}
    this.battery(-2,.68,1.25);this.cylinder(.28,.33,.15,palette.dark,2,.3,1.15);this.ring(.25,.02,palette.brass,2,.65,1.15);this.sphere(.21,palette.glass,2,.65,1.15,{transparent:true,opacity:.25});
    const wire=p.isolated?0xb6b8a8:palette.dark;
    this.wire([[-2,.98,1.25],[-2,.3,.8],[-gap,.3,.7],[-gap,1.1,.7]],wire);
    this.wire([[gap,1.1,.7],[gap,.3,1.0],[1.8,.3,1.15]],palette.dark);
    if(p.isolated)this.arrow([-1.5,.55,1.3],[-1.05,.85,1.3],palette.red);
  }
  charges(topic,p,r){
    const sourceX=-1.5,probeX=clamp(sourceX+p.distance*1.45,-.8,2.6);
    const source=this.sphere(.5,palette.brass,sourceX,1.05,0);this.cylinder(.12,.2,.68,palette.dark,sourceX,.57,0);
    this.sphere(topic.id==='coulomb'?.42:.17,p.q2<0?palette.green:palette.red,probeX,1.05,0);this.cylinder(.055,.14,.65,palette.dark,probeX,.55,0);
    for(let i=0;i<12;i++){const a=i*Math.PI*2/12;this.arrow([sourceX+Math.cos(a)*.6,1.05+Math.sin(a)*.6,0],[sourceX+Math.cos(a)*1.08,1.05+Math.sin(a)*1.08,0],palette.green);}
    if(topic.id==='potential'){for(let i=0;i<4;i++){const ring=this.ring(.75+i*.26,.009,palette.green,sourceX,1.05,0);ring.material.transparent=true;ring.material.opacity=.55;}}
    else{const magnitude=clamp(Math.log1p(r.value)*.15,.08,1.0);const dir=topic.id==='coulomb'?(r.signedForce<0?-1:1):1;this.arrow([probeX,1.6,0],[probeX+dir*magnitude,1.6,0],palette.red);}
    source.rotation.z=.2;
  }
  circuit(topic,p,r){
    const branch=topic.id==='parallel';const paths=branch?[[[-2,.35,-.8],[2,.35,-.8],[2,.35,.8],[-2,.35,.8],[-2,.35,-.8]],[[-2,.35,0],[2,.35,0]]]:[[[-2,.35,-.65],[2,.35,-.65],[2,.35,.9],[-2,.35,.9],[-2,.35,-.65]]];
    paths.forEach(path=>this.wire(path,palette.dark,.035));this.battery(-2,.75,.1);
    const resistor=(x,z,resistance)=>{this.cylinder(.22,.22,.58,palette.brass,x,.55,z).rotation.z=Math.PI/2;for(let j=0;j<4;j++)this.box(.03,.32,.31,j%2?palette.red:palette.dark,x-.18+j*.12,.55,z);this.arrow([x-.5,.92,z],[x+.5,.92,z],palette.green);};
    resistor(0,-.65,p.r1||p.resistance);if(topic.id==='series')resistor(1.25,-.65,p.r2);if(branch)resistor(.2,0,p.r2);
    const power=topic.id==='power'?r.value:(p.voltage||6)*r.value;this.lamp(1.75,.4,.8,Math.log1p(power)/2);
    const current=topic.id==='power'?p.voltage/p.resistance:r.value;
    for(let j=0;j<14;j++){const bead=this.sphere(.045,palette.green,0,.43,0,{emissive:palette.green,emissiveIntensity:1});this.updates.push(time=>{const phase=(time*Math.max(.04,current)*.15+j/14)%1;const a=phase*4;const edge=Math.floor(a),v=a-edge;const pts=paths[0];bead.position.set(pts[edge][0]+(pts[edge+1][0]-pts[edge][0])*v,.43,pts[edge][2]+(pts[edge+1][2]-pts[edge][2])*v);});}
  }
  coil(topic,p,r){
    for(let i=0;i<12;i++){const ring=this.ring(.72,.035,palette.brass,-.6+i*.11,1.14,0);ring.rotation.y=Math.PI/2;}
    this.box(1.6,.08,.3,palette.dark,0,.35,0);
    const magnet=this.box(1.2,.38,.38,palette.red,-1.2,1.14,0);const north=this.box(.6,.4,.4,palette.green,-.9,1.14,0);
    if(topic.id==='induction'){this.lamp(1.9,.32,1,Math.min(2,r.value*4));this.wire([[.7,.6,.5],[1.9,.4,1]],palette.dark);this.updates.push(time=>{const x=Math.sin(time/Math.max(.1,p.duration)*.8)*1.4;magnet.position.x=x;north.position.x=x+.3;});}
    else{for(let i=0;i<4;i++)this.arrow([-.9,.65+i*.34,-.65],[1.5,.65+i*.34,-.65],palette.green);const velocity=rad(p.angle);this.arrow([1,1.0,.8],[1+Math.cos(velocity),1+Math.sin(velocity),.8],palette.red);this.sphere(.15,palette.brass,1,1,.8);this.arrow([1,1,.8],[1,1,.8+clamp(r.value*.25,.05,1)],palette.green);}
  }
  track(topic,p,r){
    for(const z of [-.43,.43])this.box(5.5,.05,.05,palette.brass,0,.24,z);
    for(let i=0;i<11;i++)this.box(.01,.015,.85,palette.dark,-2.5+i*.5,.22,0);
    const cart=this.cart(-2,p.mass||2);const initial=cart.pieces.map(o=>o.position.x);
    if(topic.id==='friction')for(let i=0;i<80;i++){const x=-2.5+(i*1.618%1)*5,z=(i*.618%1)*.7-.35;this.sphere(.026,palette.wood,x,.27,z);}
    const velocity=topic.id==='momentum'||topic.id==='displacement'?p.velocity:topic.id==='newton'?0:topic.id==='friction'?1:p.initial||0;
    const acceleration=topic.id==='acceleration'?p.acceleration:topic.id==='newton'?r.value:topic.id==='friction'?r.acceleration:0;
    const duration=p.time||4;
    this.updates.push(time=>{let tau=time%(duration+1);tau=Math.min(duration,tau);if(acceleration<0)tau=Math.min(tau,-velocity/acceleration);const displacement=topic.id==='work'?p.distance*Math.min(1,tau/4):velocity*tau+.5*acceleration*tau*tau;const x=clamp(displacement*.2,-3.8,4);cart.pieces.forEach((o,i)=>o.position.x=initial[i]+x);});
    if(topic.id==='newton'||topic.id==='work'||topic.id==='friction'){const angle=rad(p.angle||0);this.arrow([-1.8,.8,.65],[-1.8+Math.cos(angle),.8+Math.sin(angle),.65],palette.red);}
  }
  fall(p,r){
    const height=.5+p.height*.11;this.box(.12,height+.25,.12,palette.dark,-1.2,height/2+.3,0);this.box(2.0,.08,.6,palette.brass,-.25,height+.3,0);
    const ball=this.sphere(.19,palette.brass,.35,height+.55,0);this.updates.push(time=>{const tau=Math.min(r.value,(time/2)%(r.value+.6));ball.position.y=.44+Math.max(0,p.height-.5*p.gravity*tau*tau)*.11;});
    this.arrow([1,.6,0],[1,1.5,0],palette.green);
  }
  spring(topic,p,r){
    this.box(.65,2.3,.2,palette.dark,-2,1.38,0);const extension=topic.id==='hooke'?p.extension/30*.9:.4;
    const coil=[];for(let i=0;i<=220;i++){const x=-1.8+i/220*(2.3+extension),a=i/220*Math.PI*22;coil.push([x,1.15+Math.sin(a)*.17,Math.cos(a)*.17]);}this.wire(coil,palette.brass,.028);
    const mass=this.box(.55,.65,.6,palette.green,.8+extension,1.15,0);this.arrow([.8+extension,1.8,0],[.8+extension-clamp(r.value*.08,.15,1),1.8,0],palette.red);
    if(topic.id==='resonance'){const line=coil.map(v=>[...v]),startX=mass.position.x;this.updates.push(time=>{const x=Math.sin(time*p.drive*Math.PI*2/3)*clamp(r.value*.16,0,.65);mass.position.x=startX+x;const positions=this.group.children.find(o=>o.geometry?.type==='TubeGeometry');if(positions)positions.scale.x=1+x/4;});}
  }
  ramp(p,r){
    const height=.5+p.height*.17;const ramp=this.box(4,.1,1.15,palette.wood,0,height/2+.3,0);ramp.rotation.z=-Math.atan(height/4);
    this.box(.1,height,.8,palette.dark,-1.9,height/2+.2,0);
    const ball=this.sphere(.21,palette.brass,-1.8,height+.45,0);
    this.updates.push(time=>{const f=Math.min(1,((time%4)/3)**2);ball.position.set(-1.8+f*3.6,.48+(1-f)*height,0);});
    this.arrow([2.2,.3,0],[2.2,height+.4,0],palette.green);
  }
  collision(p,r){
    for(const z of [-.43,.43])this.box(5.5,.05,.05,palette.brass,0,.24,z);
    const a=this.cart(-2,p.m1,palette.red),b=this.cart(0,p.m2,palette.green);const aa=a.pieces.map(o=>o.position.x),bb=b.pieces.map(o=>o.position.x);
    this.updates.push(time=>{const tau=time%7,hit=1/p.u1;const ax=tau<hit?-2+p.u1*tau:-1+Math.min(2.8,r.v1*(tau-hit)),bx=tau<hit?0:Math.min(2.8,r.v2*(tau-hit));a.pieces.forEach((o,i)=>o.position.x=aa[i]+ax+2);b.pieces.forEach((o,i)=>o.position.x=bb[i]+bx);});
  }
  projectile(p,r){
    this.cylinder(.32,.35,.18,palette.dark,-2.2,.3,0);const launcher=this.cylinder(.13,.13,.95,palette.brass,-2.2,.78,0);launcher.rotation.z=-rad(p.angle);
    const scale=.3,points=[];for(let i=0;i<=70;i++){const t=r.flight*i/70;points.push([-2.2+p.speed*Math.cos(rad(p.angle))*t*scale,.5+(p.speed*Math.sin(rad(p.angle))*t-.5*9.81*t*t)*scale,0]);}this.line(points,palette.green);
    const ball=this.sphere(.12,palette.red);this.updates.push(time=>{const t=(time/2)%(r.flight+.4),tau=Math.min(t,r.flight);ball.position.set(-2.2+p.speed*Math.cos(rad(p.angle))*tau*scale,.5+Math.max(0,p.speed*Math.sin(rad(p.angle))*tau-.5*9.81*tau*tau)*scale,0);});
  }
  orbit(topic,p,r){
    if(topic.id==='gravity'){this.sphere(.65*Math.cbrt(p.planet),palette.green,-.9,1.05,0);const dist=.9+p.radius/25600*1.7;this.sphere(.14,palette.brass,-.9+dist,1.05,0);this.arrow([-.9+dist,1.05,0],[-.9+dist-clamp(r.value*.035,.07,1),1.05,0],palette.red);for(let i=0;i<3;i++){const ring=this.ring(1.0+i*.35,.01,palette.brass,-.9,1.05,0);ring.rotation.x=Math.PI/2;}}
    else{const radius=.8+p.radius*.25;const ring=this.ring(radius,.012,palette.brass,0,.8,0);ring.rotation.x=Math.PI/2;const ball=this.sphere(.15+Math.sqrt(p.mass)*.05,palette.green);this.cylinder(.05,.14,.8,palette.dark,0,.6,0);this.updates.push(time=>{const angle=time*p.speed/p.radius/3;ball.position.set(Math.cos(angle)*radius,.8,Math.sin(angle)*radius);});this.arrow([radius,.8,0],[radius-clamp(r.value*.05,.08,.9),.8,0],palette.red);}
  }
  pendulum(p,r){
    const len=.7+p.length*.45;this.box(.15,2.75,.15,palette.dark,0,1.6,0);this.box(2.7,.15,.18,palette.brass,0,2.9,0);
    const pivot=new THREE.Group();pivot.position.set(0,2.85,.3);this.group.add(pivot);
    const string=this.cylinder(.013,.013,len,palette.dark,0,0,0);this.group.remove(string);pivot.add(string);string.position.y=-len/2;
    const bob=this.sphere(.24,palette.brass);this.group.remove(bob);pivot.add(bob);bob.position.y=-len;
    this.updates.push(time=>pivot.rotation.z=Math.sin(time*Math.PI*2/r.value/2)*rad(12));
  }
  lever(p,r){this.cylinder(.12,.4,.8,palette.dark,0,.6,0);const length=.5+p.length;const lever=this.box(length,.11,.4,palette.brass,length/2-.2,1.05,0);this.arrow([length-.2,1.65,0],[length-.2-Math.cos(rad(p.angle))*.7,1.65-Math.sin(rad(p.angle))*.7,0],palette.red);this.sphere(.08,palette.green,0,1.1,0);this.updates.push(time=>lever.rotation.z=Math.sin(time*.6)*Math.min(.12,r.value/120));}
  press(p,r){const size=.25+Math.sqrt(p.area/100)*.6;this.box(3,.17,2,palette.glass,0,.3,0);this.box(size,.2,size,palette.brass,0,.55,0);const weight=this.cylinder(.45,.55,.35+p.force/800,palette.dark,0,.85,0);this.arrow([0,1.9,0],[0,1.3,0],palette.red);for(let i=0;i<5;i++)this.ring(size*.7+i*.1,.01,palette.green,0,.44,0).rotation.x=Math.PI/2;}
  tank(p,r){
    this.box(3,1.7,1.9,palette.glass,0,1.1,0,{transparent:true,opacity:.18,roughness:.1});this.box(2.9,1.05,1.8,palette.green,0,.83,0,{transparent:true,opacity:.17});
    const size=.45+Math.cbrt(p.volume)*.2,submerged=r.floats?p.mass/(p.density*p.volume/1000):1;const block=this.box(size,size,size,palette.brass,0,r.floats?1.35+size/2-size*submerged:.5,0);this.arrow([.8,.6,0],[.8,.6+clamp(r.value*.04,.2,.9),0],palette.green);this.arrow([-.8,1.6,0],[-.8,1.6-clamp(r.weight*.04,.2,.9),0],palette.red);this.updates.push(time=>{if(r.floats)block.position.y+=Math.sin(time*1.5)*.0009;});
  }
  wave(topic,p,r){
    if(topic.id==='sound'||topic.id==='doppler'){
      this.cylinder(.4,.4,.8,palette.dark,-1.8,.75,0);this.cylinder(.28,.3,.2,palette.brass,-1.8,1.3,0);const centre=topic.id==='doppler'?-.6+p.speed/100*.5:-1.8;for(let i=0;i<7;i++){const ring=this.ring(.3+i*.3,.009,palette.green,centre,1.25,0);ring.material.transparent=true;ring.material.opacity=.55-i*.045;}
      const listenerX=topic.id==='sound'?-1.4+p.distance*.24:2;this.sphere(.12,palette.red,listenerX,1.2,0);this.cylinder(.035,.1,.88,palette.dark,listenerX,.65,0);
    }else{
      const beads=[];for(let i=0;i<81;i++)beads.push(this.sphere(i%10===0?.043:.027,i%10===0?palette.brass:palette.green,-2.4+i*.06,1.1,0));
      this.box(.12,1.4,.15,palette.dark,-2.4,.9,0);this.box(.12,1.4,.15,palette.dark,2.4,.9,0);
      this.updates.push(time=>{const hz=topic.id==='standing'?r.value/20:p.frequency||1;for(let i=0;i<beads.length;i++){const x=i/80,standing=topic.id==='standing';beads[i].position.y=1.1+.42*(standing?Math.sin(x*Math.PI*p.harmonic)*Math.cos(time*hz):Math.sin(x*Math.PI*2*4/(p.wavelength||2)-time*hz*2));}});
    }
  }
  optics(topic,p,r){
    this.box(4.6,.1,1.2,palette.dark,0,.45,0);const source=this.cylinder(.13,.13,.48,palette.brass,-2.1,.75,0);source.rotation.z=Math.PI/2;
    const ray=(points,color=palette.green)=>this.wire(points,color,.012);
    if(topic.id==='reflection'||topic.id==='refraction'){
      this.box(.04,2.05,1.2,palette.glass,0,1.47,0,{transparent:true,opacity:.42,roughness:.12});this.line([[-1.2,1.3,0],[1.6,1.3,0]],palette.brass);
      const a=rad(p.angle);source.position.set(-Math.cos(a)*2.1,1.3+Math.sin(a)*2.1,0);source.rotation.z=-Math.PI/2-a;ray([[-Math.cos(a)*2.1,1.3+Math.sin(a)*2.1,0],[0,1.3,0]]);
      if(topic.id==='reflection'||r.totalReflection)ray([[0,1.3,0],[-Math.cos(a)*2.1,1.3-Math.sin(a)*2.1,0]],palette.red);
      else ray([[0,1.3,0],[Math.cos(rad(r.value))*2.1,1.3-Math.sin(rad(r.value))*2.1,0]]);
    }else if(topic.id==='lens'){
      const lens=this.sphere(.75,palette.glass,0,1.2,0,{transparent:true,opacity:.38,roughness:.1});lens.scale.set(.12,1,1);this.arrow([-clamp(p.object*.045,.3,2.5),.55,0],[-clamp(p.object*.045,.3,2.5),1.45,0],palette.red);
      const image=Number.isFinite(r.value)?clamp(r.value*.045,-2.3,2.3):2.5;this.arrow([image,.55,0],[image,.55-clamp(r.magnification,-1.5,1.5)*.6,0],palette.green);ray([[-clamp(p.object*.045,.3,2.5),1.45,0],[0,1.45,0],[image,.55-clamp(r.magnification,-1.5,1.5)*.6,0]]);
    }else if(topic.id==='polarization'){
      for(const x of [-.5,1]){this.box(.025,1.45,1.2,palette.glass,x,1.25,0,{transparent:true,opacity:.3});const slits=new THREE.Group();this.group.add(slits);slits.position.set(x,1.25,0);for(let i=-4;i<=4;i++){const line=this.box(.03,.025,1.1,palette.dark,0,i*.14,0);this.group.remove(line);slits.add(line);}if(x>0)slits.rotation.x=rad(p.angle);}
      ray([[-2.0,1.25,0],[-.5,1.25,0]]);const beam=ray([[-.5,1.25,0],[2.2,1.25,0]]);beam.material.transparent=true;beam.material.opacity=r.value/100;
    }else{
      this.box(.04,1.6,1.1,palette.brass,-.6,1.25,0);this.box(.06,2,1.8,palette.pale,2,1.25,0);
      const spacing=topic.id==='interference'?clamp(r.value*.12,.1,.6):clamp(r.value*.05,.07,.7);
      for(let i=-4;i<=4;i++){const intensity=Math.exp(-i*i/7);this.box(.08,.08,Math.max(.035,spacing*.26),palette.green,1.955,1.25,i*spacing,{emissive:palette.green,emissiveIntensity:intensity});}
      ray([[-2,1.25,0],[-.6,1.25,0]]);ray([[-.6,1.25,0],[1.9,1.25,spacing*3]]);ray([[-.6,1.25,0],[1.9,1.25,-spacing*3]]);
    }
  }
  thermal(topic,p,r){
    if(topic.id==='expansion'||topic.id==='conduction'){
      this.box(.5,1.0,.85,palette.red,-2,.75,0);this.box(.5,1.0,.85,palette.green,2,.75,0);const length=topic.id==='expansion'?2.8+clamp(r.value*.035,0,.9):3.7;this.box(length,.23,.3,palette.brass,0,.9,0);
      if(topic.id==='conduction'){for(let i=0;i<10;i++){const dot=this.sphere(.04,palette.red,-1.6+i*.34,.92,.19,{emissive:palette.red,emissiveIntensity:.5});this.updates.push(time=>dot.position.x=-1.6+((time*r.value*.05+i*.34)%3.2));}}
      else this.arrow([-length/2,1.45,0],[length/2,1.45,0],palette.green);
    }else{
      this.cylinder(.84,.72,1.3,palette.glass,0,1.0,0,{transparent:true,opacity:.22,roughness:.1});this.cylinder(.85,.85,.08,palette.brass,0,.35,0);
      const warmth=topic.id==='heat'?r.value/20:topic.id==='firstlaw'?r.value/1000:topic.id==='radiation'?(p.temperature-300)/200:0;
      if(topic.id==='melting'){const fraction=1-r.value/100;for(let i=0;i<5;i++){const size=.28*Math.cbrt(Math.max(.001,fraction));this.box(size,size,size,0xbee6dc,(i%2)*.35-.18,.65+Math.floor(i/2)*.3,(i%3)*.2-.2,{transparent:true,opacity:.75});}this.cylinder(.72,.72,.1+r.value*.006,palette.green,0,.4+r.value*.003,0,{transparent:true,opacity:.27});}
      else{const glow=this.sphere(.55,palette.red,0,.85,0,{emissive:0xd66f3a,emissiveIntensity:clamp(warmth,0,2)});this.cylinder(.05,.05,1.9,palette.brass,1.15,1.25,0);this.cylinder(.024,.024,.1+clamp(Math.abs(warmth),0,1.3),palette.red,1.15,.8+clamp(Math.abs(warmth),0,1.3)/2,0);}
      if(topic.id==='firstlaw'){this.arrow([-2,1,0],[-1,1,0],palette.red);this.arrow([1,1,0],[1+clamp(p.work/1000,.1,1.5),1,0],palette.green);}
      if(topic.id==='radiation')for(let i=0;i<12;i++){const angle=i/12*Math.PI*2;this.arrow([Math.cos(angle)*.8,1+Math.sin(angle)*.8,0],[Math.cos(angle)*1.1,1+Math.sin(angle)*1.1,0],palette.red);}
    }
  }
  gas(topic,p,r){
    const volume=topic.id==='gas'?p.volume:p.final,height=.7+volume*.04;this.box(2.5,height,1.65,palette.glass,0,height/2+.3,0,{transparent:true,opacity:.14,roughness:.1});this.box(2.55,.12,1.7,palette.brass,0,height+.32,0);
    const number=topic.id==='gas'?Math.round(p.moles*14):20,speed=topic.id==='gas'?Math.sqrt(p.temperature/300):1;
    for(let i=0;i<number;i++){const ball=this.sphere(.055,palette.green);this.updates.push(time=>{const phase=time*speed*.7;ball.position.set(Math.sin(phase*(1+i%5*.13)+i*7)*1.1,.4+(Math.sin(phase*(1+i%3*.18)+i*13)*.5+.5)*(height-.2),Math.sin(phase*(1+i%7*.07)+i*19)*.65);});}
    this.arrow([1.8,height+.2,0],[1.8,height+.8,0],palette.red);
  }
  atom(topic,p,r){
    if(topic.id==='photoelectric'){
      this.box(.14,1.65,1.1,palette.brass,0,1.2,0);this.cylinder(.18,.18,.8,palette.dark,-2,1.1,0).rotation.z=Math.PI/2;
      for(let i=0;i<6;i++){const photon=this.sphere(.07,palette.green,0,1.2,0,{emissive:palette.green,emissiveIntensity:1});this.updates.push(time=>photon.position.x=-2+(time*.65+i/6)%1*2);}
      if(r.value>0)for(let i=0;i<4;i++){const electron=this.sphere(.045,palette.red);this.updates.push(time=>{const t=(time*Math.sqrt(r.value)*.4+i/4)%1;electron.position.set(.1+t*2,1.2+t*(i-1.5)*.28,0);});}
    }else if(topic.id==='halflife'){
      const remaining=Math.round(r.value/100*64);for(let i=0;i<64;i++){const x=(i%8)*.27-1,y=.7+Math.floor(i/8)*.2;this.sphere(.077,i<remaining?palette.green:0xbcc4b5,x,y,0,{emissive:i<remaining?palette.green:0,emissiveIntensity:.13});}
    }else if(topic.id==='spectrum'){
      this.sphere(.2,palette.brass,0,1.4,0);for(let i=1;i<=6;i++){const ring=this.ring(.26+i*.21,.009,i===p.upper||i===p.lower?palette.green:palette.brass,0,1.4,0);ring.rotation.y=.15;}
      const electron=this.sphere(.075,palette.green);this.updates.push(time=>{const radius=.26+(time%5<2?p.upper:p.lower)*.21;electron.position.set(Math.cos(time)*radius,1.4+Math.sin(time)*radius,0);});this.arrow([1.5,1.4,0],[2.2,1.4,0],palette.red);
    }else{
      const s=.22+Math.cbrt(p.mass)*.12;this.box(s,s,s,palette.brass,-1.2,.8,0);this.arrow([-.6,.8,0],[.5,.8,0],palette.green);for(let i=0;i<12;i++){const angle=i/12*Math.PI*2;this.sphere(.055,palette.green,1.4+Math.cos(angle)*.65,.95+Math.sin(angle)*.65,0,{emissive:palette.green,emissiveIntensity:1});}
    }
  }
  replay(){this.time=0;}
  animate(now){const delta=Math.min(.05,(now-this.last)/1000);this.last=now;if(this.motion)this.time+=delta;for(const update of this.updates)update(this.time);this.onFrame?.(now);this.renderer.render(this.scene,this.camera);this.frame=requestAnimationFrame(this.animate);}
  dispose(){cancelAnimationFrame(this.frame);this.resizeObserver.disconnect();this.clear();this.renderer.dispose();}
}
