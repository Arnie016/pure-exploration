import test from 'node:test';import assert from 'node:assert/strict';
import {mapRay,criticalRadius,pointImages,brightness,fillMap} from '../public/games/lens-lab/model.mjs';
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('zero mass is identity, including origin',()=>assert.deepEqual(mapRay(0,0,0),[0,0]));
test('Einstein ring maps to aligned source and scales as sqrt mass',()=>{near(criticalRadius(2.25),1.5);const b=mapRay(0,1.5,2.25);near(b[0],0);near(b[1],0);assert.equal(pointImages(0,0,1).ring,true);});
test('two off-axis solutions map to same source, opposite sides',()=>{const p=pointImages(.4,-.3,1.7);assert.equal(p.images.length,2);for(const [x,y] of p.images){const b=mapRay(x,y,1.7);near(b[0],.4);near(b[1],-.3);}assert.ok(p.images[0][0]*p.images[1][0]<0);});
test('diffuse core erases critical ring when a squared exceeds m',()=>{near(criticalRadius(1,.6),.8);near(mapRay(.8,0,1,.6)[0],0);assert.equal(criticalRadius(1,1.1),0);});
test('point magnification tends to one far from lens',()=>{near(pointImages(1,0,1).magnification,3/Math.sqrt(5));assert.ok(pointImages(100,0,1).magnification<1.000001);});
test('cached map matches scalar lens equation; singular ray has zero brightness',()=>{const n=5,x=new Float32Array(n*n),y=new Float32Array(n*n);fillMap(x,y,n,2,1,0);assert.equal(x[12],Infinity);assert.equal(brightness(Infinity,Infinity,0,0,.2,'round'),0);assert.equal(brightness(Infinity,Infinity,0,0,.2,'galaxy'),0);for(let j=0;j<n;j++)for(let i=0;i<n;i++){if(j===2&&i===2)continue;const b=mapRay(((i+.5)/n*2-1)*2,(1-(j+.5)/n*2)*2,1);near(x[j*n+i],b[0],1e-6);near(y[j*n+i],b[1],1e-6);}});
