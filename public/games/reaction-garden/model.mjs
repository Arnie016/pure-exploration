// Gray–Scott reaction diffusion, dimensionless teaching model.
export const presets={"spots":{"feed":0.0367,"kill":0.0649},"labyrinth":{"feed":0.055,"kill":0.062},"waves":{"feed":0.022,"kill":0.051}};
export function makeField(size=128){if(!Number.isInteger(size)||size<8||size>256)throw new RangeError("Grid must be 8–256 cells wide");const n=size*size;return {size,u:new Float32Array(n).fill(1),v:new Float32Array(n),nextU:new Float32Array(n),nextV:new Float32Array(n),steps:0};}

export function paint(field,cx,cy,radius=5){const n=field.size;for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){if(dx*dx+dy*dy>radius*radius)continue;const x=((Math.round(cx)+dx)%n+n)%n,y=((Math.round(cy)+dy)%n+n)%n,i=y*n+x;field.u[i]=.5;field.v[i]=.25;}}

export function seedField(field,mode="spots"){field.u.fill(1);field.v.fill(0);field.steps=0;const n=field.size;const offsets=mode==="waves"?[[.5,.5]]:[[.25,.25],[.75,.25],[.5,.5],[.25,.75],[.75,.75]];for(const [x,y] of offsets)paint(field,n*x,n*y,Math.max(2,Math.round(n/22)));}

export function step(field,feed,kill){if(!Number.isFinite(feed)||!Number.isFinite(kill)||feed<0||feed>.1||kill<0||kill>.1)throw new RangeError("Feed and kill must be between 0 and 0.1");const {size:n,u,v,nextU,nextV}=field;for(let y=0;y<n;y++){const up=((y+n-1)%n)*n,down=((y+1)%n)*n,row=y*n;for(let x=0;x<n;x++){const left=(x+n-1)%n,right=(x+1)%n,i=row+x;const a=u[i],b=v[i],reaction=a*b*b;const lu=.2*(u[row+left]+u[row+right]+u[up+x]+u[down+x])+.05*(u[up+left]+u[up+right]+u[down+left]+u[down+right])-a;const lv=.2*(v[row+left]+v[row+right]+v[up+x]+v[down+x])+.05*(v[up+left]+v[up+right]+v[down+left]+v[down+right])-b;nextU[i]=Math.max(0,Math.min(1,a+lu-reaction+feed*(1-a)));nextV[i]=Math.max(0,Math.min(1,b+.5*lv+reaction-(feed+kill)*b));}}field.u=nextU;field.v=nextV;field.nextU=u;field.nextV=v;field.steps++;}

export function meanV(field){let sum=0;for(const v of field.v)sum+=v;return sum/field.v.length;}
