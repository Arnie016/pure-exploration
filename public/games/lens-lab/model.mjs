// Angles are in reference Einstein-radius units; mass is M/Mref at fixed distances.
export function mapRay(x,y,mass,core=0){
  if(mass===0)return [x,y];
  const r2=x*x+y*y+core*core;
  if(r2===0)return [Infinity,Infinity];
  const f=1-mass/r2;return [x*f,y*f];
}
export function criticalRadius(mass,core=0){return Math.sqrt(Math.max(0,mass-core*core));}
export function pointImages(x,y,mass){
  const b=Math.hypot(x,y);
  if(mass===0)return {ring:false,images:[[x,y]],magnification:1};
  if(b===0)return {ring:true,images:[],magnification:Infinity};
  const d=Math.sqrt(b*b+4*mass),plus=(b+d)/2,minus=-mass/plus,u=b/Math.sqrt(mass);
  return {ring:false,images:[[x/b*plus,y/b*plus],[x/b*minus,y/b*minus]],magnification:(u*u+2)/(u*Math.sqrt(u*u+4))};
}
export function brightness(x,y,sx,sy,size,shape){
  if(!Number.isFinite(x)||!Number.isFinite(y))return 0;
  const dx=(x-sx)/size,dy=(y-sy)/size;
  if(shape==='round')return Math.exp(-.5*(dx*dx+dy*dy));
  const a=.866*dx+.5*dy,b=-.5*dx+.866*dy;
  return .72*Math.exp(-.5*(a*a+b*b*3.2))+.28*Math.exp(-5*((a-.9)**2+(b+.16)**2));
}
// Cached inverse ray map: no per-pixel objects or lens recalculation on source drags.
export function fillMap(xs,ys,n,extent,mass,core){
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=((i+.5)/n*2-1)*extent,y=(1-(j+.5)/n*2)*extent,k=j*n+i;
    const r2=x*x+y*y+core*core,f=mass===0?1:r2===0?Infinity:1-mass/r2;
    xs[k]=Number.isFinite(f)?x*f:Infinity;ys[k]=Number.isFinite(f)?y*f:Infinity;
  }
}
