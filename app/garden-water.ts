import * as T from 'three';
import{spectralWaves,packWaves}from'./garden-fft';

/** Spectral (FFT) ripples drive the lake normals and the falling sheets; shaders stay art-directed on top. */
export function gardenWater(clock:{value:number}){
 const daylight={value:0},sunDirection={value:new T.Vector3(-.4,1,.3).normalize()};
 // One 64² Phillips-spectrum patch, evolved on the CPU and shared by every water material as a tileable texture.
 const waves=spectralWaves({n:64,size:24}),pixels=new Uint8Array(64*64*4);waves.step(0);packWaves(waves,pixels);
 const waveMap=new T.DataTexture(pixels,64,64,T.RGBAFormat);waveMap.wrapS=waveMap.wrapT=T.RepeatWrapping;waveMap.magFilter=waveMap.minFilter=T.LinearFilter;waveMap.needsUpdate=true;
 const fft={value:waveMap};let tick=0;
 const surface=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:clock,daylight,sunDirection,fft},
  vertexShader:`uniform float time;varying vec3 vWorld;void main(){vec4 w=modelMatrix*vec4(position,1.);w.y+=sin(w.x*.47+w.z*.24+time*.62)*.026+sin(w.x*-.21+w.z*.63-time*.48)*.017+sin(w.x*.88+w.z*.71+time*.91)*.007;vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform float time;uniform float daylight;uniform vec3 sunDirection;uniform sampler2D fft;varying vec3 vWorld;
   void main(){vec2 p=vWorld.xz;float a=p.x*.47+p.y*.24+time*.62,b=p.x*-.21+p.y*.63-time*.48,c=p.x*.88+p.y*.71+time*.91;
    vec2 gradient=vec2(.47,.24)*cos(a)*.026+vec2(-.21,.63)*cos(b)*.017+vec2(.88,.71)*cos(c)*.007;
    vec4 w1=texture2D(fft,p/24.),w2=texture2D(fft,p/9.3+vec2(.37,.11));
    gradient+=(w1.rg-.5)*.34+(w2.rg-.5)*.14;
    vec3 n=normalize(vec3(-gradient.x,1.,-gradient.y));
    vec3 eye=normalize(cameraPosition-vWorld);float fresnel=pow(1.-max(dot(n,eye),0.),3.);
    float spec=pow(max(dot(reflect(-normalize(sunDirection),n),eye),0.),100.);
    float caustic=pow(.5+.5*sin(p.x*.91+sin(p.y*.72-time*.3)+time*.2)*sin(p.y*1.24-time*.48),13.);
    vec3 reflected=reflect(-eye,n);float horizon=pow(1.-abs(reflected.y),3.);
    vec3 deep=mix(vec3(.009,.055,.067),vec3(.018,.095,.105),daylight);
    vec3 sky=mix(vec3(.055,.094,.145),vec3(.16,.29,.32),daylight)+horizon*vec3(.09,.085,.055);
    float nebula=pow(.5+.5*sin(reflected.x*5.+reflected.z*3.),6.)*(1.-daylight);
    sky+=vec3(.036,.018,.065)*nebula;
    vec3 color=mix(deep,sky,.14+fresnel*.78)+vec3(.15,.36,.28)*caustic*.22+mix(vec3(.35,.62,.69),vec3(.9,.75,.48),daylight)*spec*.85;
    float bank=length(vec2(p.x/41.25,(p.y+54.)/25.));
    float shoreline=exp(-pow((bank-.98)*90.,2.))*(.2+.8*pow(.5+.5*sin(p.x*2.7+p.y*2.-time*.45),3.));
    color+=vec3(.3,.48,.42)*shoreline*.23+vec3(.42,.6,.56)*w1.a*.09;
    gl_FragColor=vec4(color,.93);
   }`});
 const curtain=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:clock,fft},
  vertexShader:`uniform float time;uniform sampler2D fft;varying vec2 vUv;varying vec3 vWorld;varying vec4 vWave;void main(){vUv=uv;vec3 p=position;float fall=1.-uv.y;
   // The spectral patch scrolls down the sheet faster as the water accelerates (v grows with sqrt of the drop).
   vec2 q=vec2(uv.x*.55,sqrt(fall+.04)*1.7-time*.55);vec4 wv=texture2D(fft,q);vWave=wv;
   p.z+=(wv.b-.5)*.34*(.25+fall)+sin(uv.x*23.+time*2.1+uv.y*7.)*.03*fall;p.x+=(wv.r-.5)*.12*fall;
   vec4 w=modelMatrix*vec4(p,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader:`uniform float time;uniform sampler2D fft;varying vec2 vUv;varying vec3 vWorld;varying vec4 vWave;
   void main(){float down=1.-vUv.y;float speed=sqrt(down+.04);
    vec4 a=texture2D(fft,vec2(vUv.x*.55+vWorld.x*.013,speed*1.7-time*.55)),b=texture2D(fft,vec2(vUv.x*1.9+.3,speed*4.2-time*1.35));
    vec2 slope=(a.rg-.5)*1.1+(b.rg-.5)*.7;
    // Stretch the spectral detail into vertical strands: water elongates as it falls.
    float strands=pow(.5+.5*sin(vUv.x*96.+slope.x*9.+b.b*6.),3.);
    float sheen=pow(clamp(.5+slope.y*1.6,0.,1.),5.);
    float foam=clamp(a.a+b.a*.8,0.,1.);
    float edges=smoothstep(0.,.055,vUv.x)*(1.-smoothstep(.945,1.,vUv.x));
    float crest=1.-smoothstep(.0,.12,down);float impact=smoothstep(.72,1.,down);
    vec3 color=mix(vec3(.06,.25,.28),vec3(.6,.85,.8),.16+strands*.38+sheen*.3+crest*.2+foam*.35*down);
    color+=vec3(.75,.92,.88)*foam*impact*.4;
    gl_FragColor=vec4(color,edges*(.34+strands*.2+sheen*.12+foam*.18+impact*.14));
   }`});
 const impact=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:clock},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float time;varying vec2 vUv;
   void main(){vec2 p=(vUv-.5)*2.;float r=length(p),angle=atan(p.y,p.x);float noise=sin(angle*13.+r*31.-time*2.2)*sin(angle*7.-r*19.+time*1.7);
    float core=(1.-smoothstep(.04,.42,r))*(.42+noise*.18);
    float rings=0.;for(int i=0;i<3;i++){float age=fract(time*.19+float(i)/3.);float front=.13+age*.77;float width=.012+age*.018;
     rings+=exp(-pow((r-front+noise*.008)/width,2.))*sin(age*3.14159)*.38;}
    float edge=1.-smoothstep(.82,1.,r);float foam=max(core+rings,0.)*edge;
    gl_FragColor=vec4(.53,.81,.73,foam*.66);
   }`});
 surface.name='garden-water-surface';curtain.name='garden-water-curtain';impact.name='garden-water-impact';
 return{surface,curtain,impact,waveMap,
  /** Evolve the spectrum. Every other frame is plenty: the texture is sampled at several scales and speeds. */
  update(seconds:number,motion=true){if(!motion||(tick++&1))return;waves.step(seconds*.85);packWaves(waves,pixels);waveMap.needsUpdate=true;},
  setDaylight(value:number,direction:T.Vector3){daylight.value=value;sunDirection.value.copy(direction);}};
}
