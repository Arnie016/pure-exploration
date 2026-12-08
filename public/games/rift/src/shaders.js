// GLSL snippets shared by sky, water, far layers and post.
export const NOISE = /* glsl */`
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
float vnoise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm2(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vnoise2(p); p = p * 2.07 + 5.3; a *= 0.5; } return s; }
`;

export const SKY_UNIFORMS = /* glsl */`
uniform vec3 uSunDir, uSunCol, uZen, uHor, uGnd, uPlanetDir, uFogColor, uRingN;
uniform float uTime, uNight, uStorm, uFlash, uSunSize;
`;

// skyColor(dir, detail): HDR linear colour of the sky dome in direction d.
export const SKY_FN = /* glsl */`
vec3 planetCol(vec3 d, out float cover){
  cover = 0.0;
  vec3 P = normalize(uPlanetDir); float rho = 0.21; float sr = sin(rho);
  float dist = 1.0 / sr; vec3 C = P * dist;
  vec3 pr = normalize(cross(P, vec3(0.0, 1.0, 0.0))); vec3 pu = cross(pr, P);
  // ray-sphere (unit radius) from origin
  float b = dot(d, C); float c = dot(C, C) - 1.0; float h = b * b - c;
  vec3 col = vec3(0.0); float tHit = 1e9;
  if (h > 0.0) {
    tHit = b - sqrt(h); vec3 X = d * tHit; vec3 n = normalize(X - C);
    float lat = dot(n, normalize(pu + pr * 0.25));
    float turb = fbm3(n * 3.0 + vec3(0.0, uTime * 0.004, 0.0));
    float band = sin(lat * 22.0 + turb * 5.0) * 0.5 + 0.5;
    float band2 = sin(lat * 7.0 - turb * 3.0 + 1.3) * 0.5 + 0.5;
    vec3 base = mix(vec3(0.78, 0.55, 0.36), vec3(0.95, 0.86, 0.70), band);
    base = mix(base, vec3(0.35, 0.55, 0.62), band2 * 0.45);
    float storm = smoothstep(0.82, 0.92, 1.0 - length(vec2(dot(n, pr) - 0.35, lat + 0.3) * vec2(1.0, 1.8)));
    base = mix(base, vec3(0.75, 0.3, 0.2), storm);
    float ndl = dot(n, uSunDir);
    float lit = smoothstep(-0.15, 0.6, ndl);
    float rim = pow(1.0 - max(dot(n, -d), 0.0), 3.0);
    col = base * lit * 1.2 + vec3(0.35, 0.6, 1.0) * rim * (0.35 + lit) + base * 0.03;
    cover = smoothstep(0.0, 0.002, h);
  }
  // rings: plane through C with normal uRingN
  float dn = dot(d, uRingN);
  if (abs(dn) > 1e-4) {
    float t = dot(C, uRingN) / dn;
    if (t > 0.0 && t < tHit) {
      float r = length(d * t - C);
      if (r > 1.35 && r < 2.45) {
        float rr = (r - 1.35) / 1.1;
        float ring = (0.55 + 0.45 * sin(rr * 90.0)) * (0.6 + 0.4 * sin(rr * 23.0 + 1.0)) * smoothstep(0.0, 0.05, rr) * smoothstep(1.0, 0.9, rr);
        ring *= (rr > 0.55 && rr < 0.6) ? 0.1 : 1.0;
        vec3 rc = vec3(0.9, 0.82, 0.7) * (0.4 + 0.8 * max(dot(uSunDir, normalize(d * t)), 0.0) + 0.3);
        float a = ring * 0.85;
        col = mix(col, rc, a); cover = max(cover, a);
      }
    }
  }
  return col;
}
vec3 skyColor(vec3 d, float detail){
  float h = d.y;
  vec3 col = mix(uHor, uZen, pow(clamp(h, 0.0, 1.0), 0.42));
  col = mix(col, uGnd, smoothstep(0.0, -0.2, h));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 5.0) * 0.28 + pow(sd, 48.0) * 0.6) * (1.0 - uStorm * 0.8);
  // stars
  if (detail > 0.5 && uNight > 0.01) {
    vec3 sp = d * 380.0; vec3 cell = floor(sp); float st = hash13(cell);
    float tw = 0.6 + 0.4 * sin(uTime * 3.0 + st * 40.0);
    float star = step(0.9965, st) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5)) * tw;
    float mw = fbm3(d * 4.0) * smoothstep(0.35, 0.0, abs(dot(d, normalize(vec3(0.3, 0.8, 0.5)))));
    col += (vec3(star) * 3.0 + vec3(0.25, 0.3, 0.6) * mw * 0.6) * uNight * smoothstep(-0.02, 0.15, h) * (1.0 - uStorm);
  }
  // planet + rings
  float cover; vec3 pc = planetCol(d, cover);
  col = mix(col, pc * mix(1.0, 0.35, uStorm), cover * (1.0 - uStorm * 0.75));
  // second moon
  { vec3 M = normalize(uPlanetDir + vec3(0.35, -0.12, 0.25)); float md = dot(d, M);
    if (md > 0.99985) { vec3 mp = normalize(cross(M, vec3(0,1,0))); float x = dot(d, mp) / 0.0173; float lt = smoothstep(-0.4, 0.6, x * dot(mp, uSunDir) + 0.3);
      col = mix(col, vec3(0.8, 0.85, 0.9) * (0.08 + lt), (1.0 - uStorm)); } }
  // sun disk
  col += uSunCol * smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, sd) * 18.0 * (1.0 - uStorm);
  // clouds
  if (h > -0.02) {
    vec2 p = d.xz / (h + 0.12) * 1.4 + vec2(uTime * 0.006, uTime * 0.002);
    float n = fbm3(vec3(p * 1.3, uTime * 0.01));
    float cov = mix(0.62, 0.30, uStorm);
    float cl = smoothstep(cov, cov + 0.25, n) * smoothstep(-0.02, 0.18, h);
    vec3 ccol = mix(uHor * 0.9, uSunCol * 1.4 + uHor * 0.3, pow(sd, 3.0) * (1.0 - uStorm));
    ccol = mix(ccol, vec3(0.12, 0.14, 0.17), uStorm * 0.8) * (1.0 - uNight * 0.75);
    ccol += vec3(0.7, 0.75, 1.0) * uFlash * 3.0 * n;
    col = mix(col, ccol, cl * (0.75 + uStorm * 0.25));
  }
  col += vec3(0.5, 0.6, 0.9) * uFlash * 0.6;
  // horizon haze toward fog
  col = mix(col, uFogColor, smoothstep(0.18, 0.0, abs(h)) * 0.55);
  return col;
}
`;

export const FOG_FN = /* glsl */`
uniform vec3 uFogSun; uniform float uFogDensity, uFogHeight, uFogFall, uHaze, uLight;
vec3 applyFog(vec3 col, vec3 wpos){
  vec3 fv = wpos - cameraPosition; float fd = max(length(fv), 1e-3); vec3 fdir = fv / fd;
  float y0 = cameraPosition.y - uFogHeight; float dy = fv.y;
  float e0 = exp(-uFogFall * clamp(y0, -60.0, 400.0)); float e1 = exp(-uFogFall * clamp(y0 + dy, -60.0, 400.0));
  float integ = abs(dy) > 0.05 ? (e0 - e1) / (uFogFall * dy) : e0;
  float fogA = 1.0 - exp(-uFogDensity * fd * integ - fd * uHaze);
  vec3 fcol = mix(uFogColor, uFogSun, pow(max(dot(fdir, uSunDir), 0.0), 7.0) * 0.85) * uLight;
  return mix(col, fcol, clamp(fogA, 0.0, 1.0));
}
`;
