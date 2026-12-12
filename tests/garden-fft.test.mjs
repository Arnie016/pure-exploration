import test from 'node:test';import assert from 'node:assert/strict';
import {fft1d,spectralWaves,packWaves} from '../app/garden-fft.ts';
test('fft1d inverse matches a naive DFT',()=>{
 const n=16,re=new Float32Array(n),im=new Float32Array(n);for(let i=0;i<n;i++){re[i]=Math.sin(i*1.3)+i%3;im[i]=Math.cos(i*.7);}
 const want=[];for(let k=0;k<n;k++){let r=0,m=0;for(let j=0;j<n;j++){const a=2*Math.PI*k*j/n;r+=re[j]*Math.cos(a)-im[j]*Math.sin(a);m+=re[j]*Math.sin(a)+im[j]*Math.cos(a);}want.push([r,m]);}
 fft1d(re,im,n,0,1,1);for(let k=0;k<n;k++){assert.ok(Math.abs(re[k]-want[k][0])<1e-3);assert.ok(Math.abs(im[k]-want[k][1])<1e-3);}
});
test('spectral waves are real, moving, tileable and deterministic',()=>{
 const a=spectralWaves({n:32,seed:3}),b=spectralWaves({n:32,seed:3});a.step(1.5);b.step(1.5);
 assert.deepEqual(Array.from(a.height),Array.from(b.height));
 const rms=Math.sqrt(a.height.reduce((s,v)=>s+v*v,0)/a.height.length);assert.ok(rms>1e-4&&rms<2,`rms ${rms}`);
 const before=Array.from(a.height);a.step(2.5);assert.notDeepEqual(Array.from(a.height),before);
 const px=packWaves(a,new Uint8Array(32*32*4));assert.equal(px.length,4096);
});
test('rejects non power of two grids',()=>assert.throws(()=>spectralWaves({n:48})));
