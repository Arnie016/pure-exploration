// Post pipeline: MSAA HDR scene → dual-filter bloom → screen-space god rays (sky mask = alpha)
// → composite (cracks, droplets, splash sheets, speed blur, CA, ACES, split-tone grade, grain).
import * as THREE from '../vendor/three.module.js';
import { TEX } from './materials.js';
import { NOISE } from './shaders.js';

const FS_VS = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function rt(w, h, samples = 0) {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
}
function dirtTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 288);
  for (let i = 0; i < 90; i++) { const x = Math.random() * 512, y = Math.random() * 288, r = 4 + Math.random() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${0.05 + Math.random() * 0.25})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 20; i++) { g.lineWidth = 2 + Math.random() * 6; g.beginPath(); g.moveTo(Math.random() * 512, Math.random() * 288); g.bezierCurveTo(Math.random() * 512, Math.random() * 288, Math.random() * 512, Math.random() * 288, Math.random() * 512, Math.random() * 288); g.stroke(); }
  const t = new THREE.CanvasTexture(c); return t;
}

export class Post {
  constructor(renderer, quality) {
    this.r = renderer; this.quality = quality;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null);
    this.quad.frustumCulled = false; this.scene.add(this.quad);
    const sh = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.mBright = sh(`uniform sampler2D t; uniform float uTh; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); float k = max(l - uTh, 0.0) / max(l, 1e-4); gl_FragColor = vec4(min(c * k, vec3(60.0)), 1.0); }`, { t: { value: null }, uTh: { value: 1.6 } });
    this.mDown = sh(`uniform sampler2D t; uniform vec2 uTx; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0; c += texture2D(t, vUv + uTx * vec2(-1,-1)).rgb + texture2D(t, vUv + uTx * vec2(1,-1)).rgb + texture2D(t, vUv + uTx * vec2(-1,1)).rgb + texture2D(t, vUv + uTx * vec2(1,1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { t: { value: null }, uTx: { value: new THREE.Vector2() } });
    this.mUp = sh(`uniform sampler2D t; uniform vec2 uTx; varying vec2 vUv; void main(){ vec3 c = vec3(0.0);
      c += texture2D(t, vUv + uTx * vec2(-2, 0)).rgb + texture2D(t, vUv + uTx * vec2(2, 0)).rgb + texture2D(t, vUv + uTx * vec2(0, -2)).rgb + texture2D(t, vUv + uTx * vec2(0, 2)).rgb;
      c += (texture2D(t, vUv + uTx * vec2(-1, 1)).rgb + texture2D(t, vUv + uTx * vec2(1, 1)).rgb + texture2D(t, vUv + uTx * vec2(-1, -1)).rgb + texture2D(t, vUv + uTx * vec2(1, -1)).rgb) * 2.0;
      gl_FragColor = vec4(c / 12.0, 1.0); }`, { t: { value: null }, uTx: { value: new THREE.Vector2() } });
    this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.mRays = sh(`uniform sampler2D t; uniform vec2 uSun; uniform float uI; uniform vec3 uCol; varying vec2 vUv;
      void main(){ vec2 d = (uSun - vUv); float dist = length(d); const int N = 48; vec2 st = d / float(N) * 0.92; vec2 uv = vUv; float ill = 1.0; vec3 acc = vec3(0.0);
        float jit = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
        uv += st * jit;
        for (int i = 0; i < N; i++){ uv += st; vec4 s = texture2D(t, clamp(uv, 0.001, 0.999)); float sky = 1.0 - clamp(s.a, 0.0, 1.0); acc += min(s.rgb, vec3(8.0)) * sky * ill; ill *= 0.965; }
        acc /= float(N);
        gl_FragColor = vec4(acc * uCol * uI * smoothstep(1.4, 0.2, dist), 1.0); }`, { t: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uI: { value: 0 }, uCol: { value: new THREE.Color(1, 0.8, 0.6) } });
    this.dirt = dirtTexture();
    this.U = {
      tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, tCrack: { value: null }, tNoise: { value: TEX.noise }, tDirt: { value: this.dirt },
      uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uSpeed: { value: 0 }, uAccel: { value: 0 }, uBoost: { value: 0 }, uOver: { value: 0 }, uWet: { value: 0 }, uSplash: { value: 0 }, uCave: { value: 0 },
      uDamage: { value: 0 }, uExposure: { value: 1 }, uBloomI: { value: 0.08 }, uRaysI: { value: 1 }, uVig: { value: 0.38 }, uGrain: { value: 0.02 }, uFlash: { value: 0 }, uMotion: { value: 1 },
      uShadowTint: { value: new THREE.Color() }, uHighTint: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1 }, uContrast: { value: 1 }, uCrackTint: { value: new THREE.Color(0.9, 0.95, 1) },
      uFade: { value: 0 }, uLetter: { value: 0 }, uFrost: { value: 0 }, uClean: { value: 0 },
    };
    this.mComp = sh(`${NOISE}
      uniform sampler2D tScene, tBloom, tRays, tCrack, tNoise, tDirt; uniform vec2 uRes; uniform float uAccel; uniform float uClean, uTime, uSpeed, uBoost, uOver, uWet, uSplash, uCave, uDamage, uExposure, uBloomI, uRaysI, uVig, uGrain, uFlash, uMotion, uSat, uContrast, uFade, uLetter, uFrost;
      uniform vec3 uShadowTint, uHighTint, uCrackTint; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      // Sliding rain drops on the lens (after BigWIngs' "Heartfelt", simplified)
      vec3 dropLayer(vec2 uv, float t){
        vec2 a = vec2(6.0, 1.0); vec2 grid = a * 2.0; vec2 id = floor(uv * grid);
        float colShift = hash12(vec2(id.x, 7.0)); uv.y += colShift;
        id = floor(uv * grid); vec3 n = vec3(hash12(id), hash12(id + 13.1), hash12(id + 71.7));
        vec2 st = fract(uv * grid) - vec2(0.5, 0.0);
        float x = n.x - 0.5; float y = uv.y * 20.0; float wig = sin(y + sin(y)); x += wig * (0.5 - abs(x)) * (n.z - 0.5); x *= 0.7;
        float ti = fract(t + n.z); y = (smoothstep(0.0, 0.85, ti) * smoothstep(1.0, 0.85, ti) - 0.5) * 0.9 + 0.5;
        vec2 p = vec2(x, y);
        float d = length((st - p) * a.yx);
        float main = smoothstep(0.4, 0.0, d);
        float r = sqrt(smoothstep(1.0, y, st.y)); float cd = abs(st.x - x);
        float trail = smoothstep(0.23 * r, 0.15 * r * r, cd); float trailFront = smoothstep(-0.02, 0.02, st.y - y); trail *= trailFront * r * r;
        y = uv.y; float trail2 = smoothstep(0.2 * r, 0.0, cd); float droplets = max(0.0, (sin(y * (1.0 - y) * 120.0) - st.y)) * trail2 * trailFront * n.z;
        y = fract(y * 10.0) + (st.y - 0.5); float dd = length(st - vec2(x, y)); droplets = smoothstep(0.3, 0.0, dd);
        float m = main + droplets * r * trailFront;
        return vec3(st - p, m);
      }
      vec2 staticDrops(vec2 uv, float t){ uv *= 40.0; vec2 id = floor(uv); uv = fract(uv) - 0.5; vec3 n = vec3(hash12(id), hash12(id + 3.3), hash12(id + 9.1)); vec2 p = (n.xy - 0.5) * 0.7; float d = length(uv - p); float fade = smoothstep(0.0, 0.025, fract(t + n.z)) * smoothstep(1.0, 0.025, fract(t + n.z)); return vec2(smoothstep(0.3, 0.0, d) * fract(n.x * 10.0) * fade, d); }
      void main(){
        vec2 uv = vUv; vec2 cc = uv - 0.5; float asp = uRes.x / uRes.y;
        // crack refraction (gradient of glow)
        vec2 px = vec2(1.0 / 1024.0, 1.0 / 576.0) * 2.0;
        vec4 ck = texture2D(tCrack, uv); float cg = ck.g * ck.a; float cr = ck.r * ck.a;
        float gx = texture2D(tCrack, uv + vec2(px.x, 0.0)).g * texture2D(tCrack, uv + vec2(px.x, 0.0)).a - cg;
        float gy = texture2D(tCrack, uv + vec2(0.0, px.y)).g * texture2D(tCrack, uv + vec2(0.0, px.y)).a - cg;
        vec2 off = vec2(gx, gy) * 0.05;
        // lens water
        float wet = clamp(uWet, 0.0, 1.0);
        vec2 duv = vec2(uv.x * asp, uv.y) * 1.2;
        vec3 l1 = dropLayer(duv, uTime * 0.18); vec3 l2 = dropLayer(duv * 1.85 + 7.0, uTime * 0.22);
        vec2 sd = staticDrops(duv, uTime * 0.7);
        float dropMask = (l1.z + l2.z * 0.8) * wet + sd.x * wet * 1.2;
        off += (l1.xy * l1.z + l2.xy * l2.z) * 0.06 * wet + vec2(sd.x) * 0.006 * wet;
        // splash sheet (water curtain / lake spray) drains down the lens
        vec2 sn = texture2D(tNoise, uv * vec2(1.3, 0.7) + vec2(0.0, uTime * 0.45)).rg - 0.5;
        off += sn * uSplash * 0.06;
        // overdrive barrel warp + speed zoom
        off -= cc * dot(cc, cc) * (uOver * 0.22 + uBoost * 0.05);
        // true acceleration: the world stretches back from the centre only while speed is actually climbing
        off -= cc * (1.0 - uClean) * uMotion * uAccel * 0.035 * smoothstep(0.05, 0.6, length(cc));
        // radial speed blur, sharp centre
        float blur = (1.0 - uClean) * uMotion * (uSpeed * 0.018 + uBoost * 0.018 + uOver * 0.05 + uAccel * 0.03) * smoothstep(0.08, 0.55, length(cc * vec2(asp, 1.0)));
        vec3 col = vec3(0.0);
        for (int i = 0; i < 10; i++){ float k = float(i) / 9.0; col += texture2D(tScene, uv + off - cc * blur * k).rgb; }
        col /= 10.0;
        float ca = uClean > 0.5 ? 0.0 : uSpeed * uSpeed * 0.0022 + uOver * 0.005 + uDamage * 0.008 + uSplash * 0.003;
        col.r = mix(col.r, texture2D(tScene, uv + off + cc * ca).r, 0.85);
        col.b = mix(col.b, texture2D(tScene, uv + off - cc * ca).b, 0.85);
        vec3 bl = texture2D(tBloom, uv + off * 0.5).rgb;
        float dirt = texture2D(tDirt, uv).r;
        col += bl * uBloomI * (1.0 + dirt * 1.2 + wet * 1.0) * (1.0 - uClean);
        col += texture2D(tRays, uv).rgb * uRaysI * (1.0 + dirt * 0.6) * (1.0 - uClean);
        // crack shading: dark core, refractive glint catching light
        float bll = dot(bl, vec3(0.3, 0.5, 0.2));
        col *= 1.0 - cr * 0.35;
        col += uCrackTint * (cr * (0.12 + bll * 0.6 + 0.3 * uCave) + cg * 0.03) * (1.0 + uFlash * 3.0);
        // drops catch highlights
        col += dropMask * (bl * 0.25 + vec3(0.02));
        // frost creep on edges (cold/storm)
        float fr = uFrost * smoothstep(0.25, 0.75, length(cc * vec2(asp, 1.0)) + (fbm2(uv * 9.0) - 0.5) * 0.4);
        col = mix(col, vec3(0.7, 0.8, 0.9) * (0.3 + bll), fr * 0.5);
        col *= uExposure;
        col = aces(col);
        col = pow(col, vec3(1.0 / 2.2));           // grade in display space
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, mix(uSat, 1.0, uClean));
        col = (col - 0.42) * mix(uContrast, 1.0, uClean) + 0.42;
        col += uShadowTint * pow(1.0 - clamp(l, 0.0, 1.0), 2.0) * 0.35;
        col *= mix(vec3(1.0), uHighTint, smoothstep(0.45, 1.0, l));
        col += vec3(uFlash) * 0.5;
        float vig = dot(cc * vec2(asp * 0.75, 1.0), cc * vec2(asp * 0.75, 1.0));
        col *= 1.0 - uVig * vig * 1.1;
        col = mix(col, vec3(0.45, 0.06, 0.03), uDamage * smoothstep(0.25, 0.7, vig) * 0.35);
        col = clamp(col, 0.0, 1.0);
        col += (hash12(uv * uRes + fract(uTime) * 100.0) - 0.5) * uGrain;
        // letterbox for cinematics + fade
        float lb = uLetter * 0.12; if (uv.y < lb || uv.y > 1.0 - lb) col = vec3(0.0);
        col *= 1.0 - uFade;
        gl_FragColor = vec4(col, 1.0);
      }`, this.U);
    this.setSize(1, 1);
  }
  setSize(w, h) {
    const pr = this.r.getPixelRatio(), W = Math.floor(w * pr), H = Math.floor(h * pr);
    const samples = this.quality === 'low' ? 0 : 4;
    this.dispose();
    this.sceneRT = rt(W, H, samples);
    this.raysRT = rt(W >> 1, H >> 1);
    this.levels = []; let lw = W >> 1, lh = H >> 1;
    for (let i = 0; i < 5; i++) { this.levels.push(rt(lw, lh)); lw = Math.max(1, lw >> 1); lh = Math.max(1, lh >> 1); }
    this.U.uRes.value.set(W, H);
  }
  dispose() { for (const t of [this.sceneRT, this.raysRT, ...(this.levels || [])]) t && t.dispose(); }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera, sunUV, raysI) {
    const r = this.r;
    r.setRenderTarget(this.sceneRT); r.render(scene, camera);
    this.sceneInfo = { calls: r.info.render.calls, tris: r.info.render.triangles };
    // bloom
    this.mBright.uniforms.t.value = this.sceneRT.texture; this.pass(this.mBright, this.levels[0]);
    for (let i = 1; i < this.levels.length; i++) { const s = this.levels[i - 1]; this.mDown.uniforms.t.value = s.texture; this.mDown.uniforms.uTx.value.set(1 / s.width, 1 / s.height); this.pass(this.mDown, this.levels[i]); }
    r.autoClear = false;
    for (let i = this.levels.length - 1; i > 0; i--) { const s = this.levels[i]; this.mUp.uniforms.t.value = s.texture; this.mUp.uniforms.uTx.value.set(1 / s.width, 1 / s.height); this.pass(this.mUp, this.levels[i - 1]); }
    r.autoClear = true;
    // god rays
    if (raysI > 0.001) {
      this.mRays.uniforms.t.value = this.sceneRT.texture; this.mRays.uniforms.uSun.value.copy(sunUV); this.mRays.uniforms.uI.value = raysI; this.pass(this.mRays, this.raysRT);
    } else { r.setRenderTarget(this.raysRT); r.clear(); }
    this.U.tScene.value = this.sceneRT.texture; this.U.tBloom.value = this.levels[0].texture; this.U.tRays.value = this.raysRT.texture;
    this.pass(this.mComp, null);
  }
}
