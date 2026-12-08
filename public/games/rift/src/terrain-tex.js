// Terrain PBR splat: four Poly Haven CC0 sets (forest ground, rock face, track mud, wet shore rock) packed into three
// texture arrays (albedo / normal / ARM) so the terrain stays inside the sampler budget. Photos act as *detail*
// normalised by each layer's mean colour, so the art-directed vertex palette (dusk, bioluminescent moss) stays in charge.
// Rock is triplanar with whiteout normal blending; the other layers are planar. Loads async behind 1×1 placeholders.
import * as THREE from '../vendor/three.module.js';
import { assetUrl } from './embedded-assets.js';

export const LAYERS = ['ground', 'rock', 'mud', 'wetrock'];          // splat order (vec4 x y z w)
const TILE = [6.5, 9.0, 5.0, 6.0];                                    // metres per repeat
const placeholder = (rgba) => { const t = new THREE.DataArrayTexture(new Uint8Array([...rgba, ...rgba, ...rgba, ...rgba]), 1, 1, 4); t.needsUpdate = true; return t; };

export const TU = {
  uTA: { value: placeholder([128, 128, 128, 255]) }, uTN: { value: placeholder([128, 128, 255, 255]) }, uTR: { value: placeholder([255, 230, 0, 255]) },
  uTMean: { value: LAYERS.map(() => new THREE.Vector3(0.5, 0.5, 0.5)) }, uTScale: { value: new THREE.Vector4(...TILE.map((t) => 1 / t)) },
  uTOn: { value: 0 }, uTDetail: { value: 0.85 },
};

export async function loadTerrainTextures(renderer, quality = 'medium', base = 'assets/tex/') {
  const size = quality === 'low' ? 512 : 1024, t0 = performance.now();
  const cvs = document.createElement('canvas'); cvs.width = cvs.height = size;
  const g = cvs.getContext('2d', { willReadFrequently: true });
  const load = (u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('load ' + u)); im.src = u; });
  const kinds = { albedo: 'uTA', normal: 'uTN', arm: 'uTR' }, out = {};
  const imgs = await Promise.all(LAYERS.flatMap((l) => Object.keys(kinds).map((k) => load(assetUrl(`${base}${l}_${k}.jpg`)))));
  let n = 0;
  for (const k of Object.keys(kinds)) {
    const data = new Uint8Array(size * size * 4 * LAYERS.length);
    LAYERS.forEach((l, i) => {
      const im = imgs[i * 3 + Object.keys(kinds).indexOf(k)];
      g.drawImage(im, 0, 0, size, size);
      const px = g.getImageData(0, 0, size, size).data; data.set(px, i * size * size * 4);
      if (k === 'albedo') {   // mean colour in linear space (detail = texel / mean ≈ 1 on average)
        let r = 0, gg = 0, b = 0; const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
        for (let p = 0; p < px.length; p += 64) { r += lin(px[p]); gg += lin(px[p + 1]); b += lin(px[p + 2]); n++; }
        const c = px.length / 64; TU.uTMean.value[i].set(r / c, gg / c, b / c);
      }
    });
    const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.colorSpace = k === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true; out[k] = t;
  }
  for (const k of Object.keys(kinds)) { renderer.initTexture(out[k]); TU[kinds[k]].value = out[k]; }
  TU.uTOn.value = 1;
  return { ms: performance.now() - t0, size };
}

// Chain onto a patch()-ed terrain material. hq: triplanar rock + normal maps; low: planar albedo/roughness only.
export function terrainSplat(mat, hq = true) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r); Object.assign(sh.uniforms, TU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vWN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvSplat = splat; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${hq ? '#define TERR_HQ' : ''}
        uniform highp sampler2DArray uTA, uTN, uTR; uniform vec3 uTMean[4]; uniform vec4 uTScale; uniform float uTOn, uTDetail;
        varying vec4 vSplat; varying vec3 vWN;
        vec3 tW; vec4 tSplat; vec3 tN; vec3 tDetail; float tRough, tAO;
        void terrainSample(vec3 P, vec3 Nw, vec3 dPx, vec3 dPy) {   // derivatives taken once, in uniform control flow
          vec4 w = vSplat;
          float rk = smoothstep(0.5, 0.74, 1.0 - Nw.y);             // per-pixel cliff faces → rock
          w.y = max(w.y, rk); float rest = w.x + w.z + w.w; w.xzw *= rest > 1e-4 ? (1.0 - w.y) / rest : 0.0;
          tSplat = w;
          vec3 alb = vec3(0.0), nrm = vec3(0.0); vec2 rm = vec2(0.0);
          vec2 uvY;
          for (int i = 0; i < 4; i++) {
            float wi = w[i]; if (wi < 0.002) continue;                  // uniform-free branch; fetches use explicit gradients below
            float L = float(i), sc = uTScale[i];
            uvY = P.xz * sc;
            #ifdef TERR_HQ
            if (i == 1) {                                               // rock: triplanar + whiteout normals
              vec3 bw = pow(abs(Nw), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
              vec2 uX = P.zy * sc, uZ = P.xy * sc, xX = dPx.zy * sc, yX = dPy.zy * sc, xY = dPx.xz * sc, yY = dPy.xz * sc, xZ = dPx.xy * sc, yZ = dPy.xy * sc;
              vec3 a = textureGrad(uTA, vec3(uX, L), xX, yX).rgb * bw.x + textureGrad(uTA, vec3(uvY, L), xY, yY).rgb * bw.y + textureGrad(uTA, vec3(uZ, L), xZ, yZ).rgb * bw.z;
              vec3 nX = textureGrad(uTN, vec3(uX, L), xX, yX).xyz * 2.0 - 1.0, nY = textureGrad(uTN, vec3(uvY, L), xY, yY).xyz * 2.0 - 1.0, nZ = textureGrad(uTN, vec3(uZ, L), xZ, yZ).xyz * 2.0 - 1.0;
              vec3 sg = sign(Nw); nX.x *= sg.x; nY.x *= sg.y; nZ.x *= -sg.z;
              nX = vec3(nX.xy + Nw.zy, abs(nX.z) * Nw.x); nY = vec3(nY.xy + Nw.xz, abs(nY.z) * Nw.y); nZ = vec3(nZ.xy + Nw.xy, abs(nZ.z) * Nw.z);
              vec3 n = normalize(nX.zyx * bw.x + nY.xzy * bw.y + nZ.xyz * bw.z);
              vec2 r = textureGrad(uTR, vec3(uX, L), xX, yX).rg * bw.x + textureGrad(uTR, vec3(uvY, L), xY, yY).rg * bw.y + textureGrad(uTR, vec3(uZ, L), xZ, yZ).rg * bw.z;
              alb += a / uTMean[i] * wi; nrm += n * wi; rm += r * wi; continue;
            }
            #endif
            vec2 gx = dPx.xz * sc, gy = dPy.xz * sc;
            alb += textureGrad(uTA, vec3(uvY, L), gx, gy).rgb / uTMean[i] * wi;
            #ifdef TERR_HQ
            vec3 tn = textureGrad(uTN, vec3(uvY, L), gx, gy).xyz * 2.0 - 1.0;
            tn = vec3(tn.xy + Nw.xz, abs(tn.z) * Nw.y); nrm += normalize(tn.xzy) * wi;
            #else
            nrm += Nw * wi;
            #endif
            rm += textureGrad(uTR, vec3(uvY, L), gx, gy).rg * wi;
          }
          // mostly luminance: the photo's own hues (purple leaf litter, green moss) would fight the art-directed palette
          float lum = dot(alb, vec3(0.2126, 0.7152, 0.0722));
          vec3 d = mix(vec3(lum), alb, 0.3); d = 1.0 + (d - 1.0) * 0.8;
          tDetail = mix(vec3(1.0), clamp(d, 0.0, 2.5), uTDetail * uTOn);
          tN = normalize(mix(Nw, nrm, uTOn)); tAO = mix(1.0, rm.x, uTOn); tRough = rm.y;
        }`)
      .replace('void main() {', 'void main() {\n  terrainSample(vWPos, normalize(vWN), dFdx(vWPos), dFdy(vWPos));')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= tDetail;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, clamp(tRough * 1.05, 0.35, 1.0), uTOn);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize((viewMatrix * vec4(tN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= tAO; reflectedLight.indirectSpecular *= tAO;');
  };
  mat.customProgramCacheKey = () => key + (hq ? 'splatHQ' : 'splat');
  return mat;
}
