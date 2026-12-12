/**
 * Tessendorf-style spectral water on a small periodic grid.
 * A Phillips spectrum is seeded once; each step evolves it with the deep-water
 * dispersion relation and an inverse 2D FFT turns it into a tileable height field.
 * Pure maths, no three.js, so it is testable in node and cheap (64² ≈ 0.3 ms).
 */

/** In-place radix-2 complex FFT. sign=+1 is the inverse transform (unscaled). */
export function fft1d(re:Float32Array,im:Float32Array,n:number,offset:number,stride:number,sign:number){
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;
  if(i<j){const a=offset+i*stride,b=offset+j*stride;let t=re[a];re[a]=re[b];re[b]=t;t=im[a];im[a]=im[b];im[b]=t;}
 }
 for(let len=2;len<=n;len<<=1){
  const ang=sign*2*Math.PI/len,wr=Math.cos(ang),wi=Math.sin(ang),half=len>>1;
  for(let i=0;i<n;i+=len){
   let cr=1,ci=0;
   for(let k=0;k<half;k++){
    const a=offset+(i+k)*stride,b=offset+(i+k+half)*stride;
    const xr=re[b]*cr-im[b]*ci,xi=re[b]*ci+im[b]*cr;
    re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi;
    const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr;
   }
  }
 }
}

/** 2D transform over an n×n row-major grid. */
export function fft2d(re:Float32Array,im:Float32Array,n:number,sign:number){
 for(let row=0;row<n;row++)fft1d(re,im,n,row*n,1,sign);
 for(let col=0;col<n;col++)fft1d(re,im,n,col,n,sign);
}

export type SpectralWaves={n:number;size:number;height:Float32Array;slopeX:Float32Array;slopeZ:Float32Array;step(t:number):void};

/**
 * @param n grid resolution (power of two)
 * @param size patch length in metres
 * @param wind wind vector in m/s; its direction stretches the waves
 * @param amplitude Phillips constant
 */
export function spectralWaves({n=64,size=24,wind=[6,2],amplitude=.00015,seed=7}:{n?:number;size?:number;wind?:[number,number];amplitude?:number;seed?:number}={}):SpectralWaves{
 if(n&(n-1))throw new Error('n must be a power of two');
 const g=9.81,count=n*n,windSpeed=Math.hypot(wind[0],wind[1])||1,wx=wind[0]/windSpeed,wz=wind[1]/windSpeed,L=windSpeed*windSpeed/g,small=L/1000;
 let s=seed>>>0||1;const rand=()=>{s=(s*1664525+1013904223)>>>0;return(s+.5)/4294967296;};
 const gauss=()=>{const u=rand(),v=rand();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);};
 const kx=new Float32Array(count),kz=new Float32Array(count),omega=new Float32Array(count),h0r=new Float32Array(count),h0i=new Float32Array(count);
 const phillips=(x:number,z:number)=>{const k2=x*x+z*z;if(k2<1e-8)return 0;const k=Math.sqrt(k2),dot=(x*wx+z*wz)/k;let p=amplitude*Math.exp(-1/(k2*L*L))/(k2*k2)*dot*dot*Math.exp(-k2*small*small);if(dot<0)p*=.07;return p;};
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const idx=j*n+i,x=2*Math.PI*((i<n/2?i:i-n))/size,z=2*Math.PI*((j<n/2?j:j-n))/size;
  kx[idx]=x;kz[idx]=z;omega[idx]=Math.sqrt(g*Math.hypot(x,z));
  const a=Math.sqrt(phillips(x,z)/2);h0r[idx]=gauss()*a;h0i[idx]=gauss()*a;
 }
 // Index of -k for the Hermitian partner, so the inverse transform is real.
 const mirror=new Uint32Array(count);for(let j=0;j<n;j++)for(let i=0;i<n;i++)mirror[j*n+i]=((n-j)%n)*n+(n-i)%n;
 const hr=new Float32Array(count),hi=new Float32Array(count),xr=new Float32Array(count),xi=new Float32Array(count),zr=new Float32Array(count),zi=new Float32Array(count);
 const height=new Float32Array(count),slopeX=new Float32Array(count),slopeZ=new Float32Array(count);
 return{n,size,height,slopeX,slopeZ,step(t:number){
  for(let idx=0;idx<count;idx++){
   const m=mirror[idx],c=Math.cos(omega[idx]*t),sn=Math.sin(omega[idx]*t);
   // h(k,t)=h0(k)e^{iωt}+conj(h0(-k))e^{-iωt}
   const r=(h0r[idx]+h0r[m])*c-(h0i[idx]+h0i[m])*sn,i=(h0r[idx]-h0r[m])*sn+(h0i[idx]-h0i[m])*c;
   hr[idx]=r;hi[idx]=i;
   // Slopes are i·k·h, giving analytic normals without finite differences.
   xr[idx]=-kx[idx]*i;xi[idx]=kx[idx]*r;zr[idx]=-kz[idx]*i;zi[idx]=kz[idx]*r;
  }
  fft2d(hr,hi,n,1);fft2d(xr,xi,n,1);fft2d(zr,zi,n,1);
  // k is stored in wrapped (FFT) order, so the inverse transform lands in spatial order directly.
  height.set(hr);slopeX.set(xr);slopeZ.set(zr);
 }};
}

/** Pack slopes and height into RGBA bytes: R,G = slope x/z, B = height, A = foam (steepness). */
export function packWaves(w:SpectralWaves,out:Uint8Array,slopeScale=1.6,heightScale=3){
 const clamp=(v:number)=>v<0?0:v>255?255:v;
 for(let i=0;i<w.n*w.n;i++){
  const sx=w.slopeX[i]*slopeScale,sz=w.slopeZ[i]*slopeScale,steep=Math.hypot(sx,sz);
  out[i*4]=clamp(128+sx*127);out[i*4+1]=clamp(128+sz*127);out[i*4+2]=clamp(128+w.height[i]*heightScale*127);out[i*4+3]=clamp((steep-.35)*400);
 }
 return out;
}
