(function () {
  'use strict';

  const canvas = document.getElementById('cosmos');
  if (!canvas) return;
  const root = document.documentElement;

  const LOW_PERF_KEY = 'mm_low_perf';
  let lowPerf = false;
  try {
    lowPerf = localStorage.getItem(LOW_PERF_KEY) === '1' || root.classList.contains('low-perf');
  } catch (e) { /* ignore */ }

  let gl = null;
  try {
    const opts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
    gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
  } catch (e) {
    gl = null;
  }
  if (!gl) {
    root.classList.add('no-webgl');
    return;
  }

  const VERT = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }';
  const FRAG = `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uHole;
uniform float uEmit;
uniform vec2 uHoleC;
uniform vec2 uPlanetPos;
uniform float uPlanetRad;
uniform float uRing;
uniform float uRingTilt;
uniform float uRingRot;
uniform float uRingShadow;
uniform float uBandFreq;
uniform float uBandAmp;
uniform float uSpot;
uniform float uSpotLat;
uniform float uSpotLon;
uniform float uClouds;
uniform float uCraters;
uniform float uCap;
uniform float uGlow;
uniform float uSpin;
uniform float uTilt;
uniform float uKind;
uniform float uMoonOn;
uniform vec2 uM1Pos;
uniform vec2 uM2Pos;
uniform vec3 uBg;
uniform vec3 uNebA;
uniform vec3 uNebB;
uniform vec3 uStar;
uniform vec3 uAccent;
uniform vec3 uAccentHot;
uniform vec3 uAccentDeep;
uniform vec3 uShadow;
uniform vec3 uLit;
uniform vec3 uDark;
uniform vec3 uLand;
uniform vec3 uLand2;
uniform vec3 uIce;
uniform vec3 uCloudCol;
uniform vec3 uRim;
uniform vec3 uRingCol;
uniform vec3 uSpotCol;
uniform vec3 uMoonCol;
uniform vec3 uMoonDark;
uniform vec3 uM1Col;
uniform vec3 uM1Dark;
uniform vec3 uM2Col;
uniform vec3 uM2Dark;

const vec3 LIGHT_DIR = vec3(-0.568, 0.5165, 0.6405);
const vec3 VIEW_DIR = vec3(0.0, 0.0, 1.0);

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i);
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return s / 0.96875;
}

float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise3(p);
    p = p * 2.07 + vec3(5.3, 1.7, 9.1);
    a *= 0.5;
  }
  return s / 0.9375;
}

float starLayer(vec2 p, float t, float density) {
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  float h = hash21(id);
  float h2 = hash21(id + 19.19);
  float h3 = hash21(id + 73.7);
  float sel = smoothstep(1.0 - density, 1.0, h);
  if (sel <= 0.0) return 0.0;
  vec2 off = (vec2(h2, h3) - 0.5) * 0.72;
  float d = length(f - off);
  float tw = 0.72 + 0.28 * sin(t * (0.5 + h2 * 1.7) + h * 40.0);
  float core = 1.0 - smoothstep(0.0, 0.065, d);
  float halo = 1.0 - smoothstep(0.0, 0.16, d);
  return sel * tw * (core + halo * 0.22);
}

float stars(vec2 p, float t) {
  float s = 0.0;
  s += starLayer(p * 4.2, t, 0.028) * 1.0;
  s += starLayer(p * 9.5 + vec2(4.2, 1.3), t, 0.026) * 0.62;
  s += starLayer(p * 23.0 + vec2(9.1, 5.7), t, 0.020) * 0.36;
  return s;
}

vec3 sky(vec2 q, float t) {
  vec2 n = q * 1.35;
  float f1 = fbm(n + vec2(t * 0.008, t * 0.005));
  float f2 = fbm(n * 2.1 + vec2(7.3, -3.1) - vec2(t * 0.006, t * 0.003));
  float ribbon = smoothstep(0.38, 0.72, f1) * (0.35 + 0.65 * f2);
  vec3 col = mix(uBg, uNebA, clamp(ribbon * 1.15, 0.0, 1.0));
  col = mix(col, uNebB, smoothstep(0.5, 0.85, f2) * smoothstep(0.3, 0.7, f1) * 0.6);
  float s = stars(q, t);
  col = mix(col, uStar, clamp(s * (0.55 + 0.45 * uEmit), 0.0, 1.0));
  return col;
}

vec3 rotZv(vec3 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}

vec3 rotYv(vec3 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}

vec3 surfaceLocal(vec3 n, float angle, float tilt) {
  return rotYv(rotZv(n, -tilt), angle);
}

float craterField(vec3 p, float scale, float density, float seed) {
  vec3 q = p * scale + seed;
  vec3 id = floor(q);
  vec3 f = fract(q);
  float sel = hash31(id + vec3(17.3, 4.1, 9.7));
  if (sel > density) return 0.0;
  vec3 hh = vec3(
    hash31(id + vec3(1.3, 8.1, 4.2)),
    hash31(id + vec3(9.7, 2.9, 6.4)),
    hash31(id + vec3(3.1, 7.3, 0.8))
  );
  vec3 off = vec3(0.35) + 0.30 * hh;
  float sz = 0.07 + 0.11 * hash31(id + vec3(2.2, 5.8, 7.1));
  float r = length(f - off);
  float bowl = 1.0 - smoothstep(sz * 0.25, sz, r);
  float rim = smoothstep(sz * 0.72, sz, r) * (1.0 - smoothstep(sz, sz * 1.35, r));
  return rim * 0.62 - bowl * 0.5;
}

vec4 ringSample(vec2 rq, vec2 d, float rad, float px) {
  float rl = length(vec2(rq.x, rq.y * uRingTilt));
  float x = rl / rad;
  if (x < 1.16 || x > 2.34) return vec4(0.0);
  float band = smoothstep(1.27, 1.35, x) * (1.0 - smoothstep(2.12, 2.27, x));
  float rn = fbm(vec2(x * 4.2, 2.3));
  float rnMid = fbm(vec2(x * 13.0 + 3.0, 5.1));
  float rn2 = vnoise(vec2(x * 58.0, 7.1));
  float density = 0.42 + 0.58 * rn;
  float ringlets = 0.76 + 0.24 * sin(x * 29.0 + rn * 6.0) + 0.14 * (rnMid - 0.5);
  float gap1 = 1.0 - 0.92 * (1.0 - smoothstep(0.0, 0.045, abs(x - 1.80)));
  float gap2 = 1.0 - 0.72 * (1.0 - smoothstep(0.0, 0.02, abs(x - 2.06)));
  float a = band * density * clamp(ringlets, 0.35, 1.12) * (0.9 + 0.2 * rn2) * gap1 * gap2;
  vec3 rc = mix(uRingCol, mix(uRingCol, uIce, 0.55), rn * 0.6 + rnMid * 0.25 + rn2 * 0.15);
  rc *= 0.78 + 0.28 * rn2;
  if (uRingShadow > 0.001) {
    vec3 P = vec3(d, 0.0);
    float c = dot(P, LIGHT_DIR);
    if (c < 0.0) {
      float perp = length(P - c * LIGHT_DIR);
      float sh = 1.0 - smoothstep(rad * 0.86, rad * 1.02, perp);
      rc *= 1.0 - 0.84 * sh * uRingShadow;
    }
    // faint planet-glow on the sunlit inner edge
    rc += uRim * 0.08 * (1.0 - smoothstep(0.0, rad * 0.8, length(d))) * uEmit;
  }
  return vec4(rc, clamp(a * uRing * 0.78, 0.0, 0.94));
}

vec3 shadeSolid(vec3 albedo, vec3 n, float z, float spec, vec3 uDarkRef, vec3 uRimRef) {
  float ndl = dot(n, LIGHT_DIR);
  float diff = clamp(ndl, 0.0, 1.0);
  float day = smoothstep(-0.14, 0.34, ndl);
  vec3 dayCol = albedo * (0.86 + 0.24 * diff);
  vec3 nightCol = mix(uDarkRef, albedo * 0.45, 0.28);
  vec3 pc = mix(nightCol, dayCol, day);
  if (spec > 0.0001) {
    pc += mix(uRimRef, vec3(1.0), 0.6) * spec * day * (0.35 + 0.65 * uEmit);
  }
  float term = day * (1.0 - smoothstep(0.2, 0.72, diff));
  pc += uAccent * term * 0.03;
  float fres = pow(1.0 - z, 2.5);
  pc = mix(pc, uRimRef, fres * (0.10 + 0.30 * day));
  return pc;
}

vec3 planetSurface(vec3 n, float z, float t) {
  vec3 local = surfaceLocal(n, t * uSpin, uTilt);
  float lat = asin(clamp(local.y, -1.0, 1.0));
  float lon = atan(local.x, local.z);
  vec3 albedo = uLit;
  float spec = 0.0;

  if (uKind < 0.5) {
    // Earth-like: oceans, continents, biomes, polar ice, clouds, ocean glint
    vec3 p = local;
    float cont = fbm3(p * 1.75 + vec3(2.3, 4.1, 1.7));
    float cont2 = fbm3(p * 3.9 + vec3(7.7, 0.9, 5.3));
    float h = cont * 0.68 + cont2 * 0.32;
    float land = smoothstep(0.512, 0.548, h);
    float shallow = smoothstep(0.44, 0.53, h);
    vec3 ocean = mix(uDark * 0.8, uLit, 0.22 + 0.78 * shallow);
    ocean = mix(ocean, mix(uLit, uRim, 0.3), smoothstep(0.495, 0.535, h) * 0.45);

    float bio = fbm3(p * 3.6 + vec3(9.2, 2.7, 5.5));
    float dry = smoothstep(0.44, 0.68, bio) * (0.35 + 0.65 * (1.0 - smoothstep(0.12, 0.56, abs(p.y))));
    vec3 landCol = mix(uLand, uLand2, clamp(dry, 0.0, 1.0));
    float mount = smoothstep(0.57, 0.72, h);
    landCol = mix(landCol, mix(uLand2, uIce, 0.3), mount * 0.55);
    landCol *= 0.88 + 0.24 * fbm3(p * 8.2 + vec3(3.0, 1.1, 6.2));

    vec3 surf = mix(ocean, landCol, land);
    float coast = smoothstep(0.518, 0.532, h) * (1.0 - smoothstep(0.532, 0.562, h));
    surf = mix(surf, uLand2, coast * 0.35);

    float iceN = fbm3(p * 4.0 + vec3(1.1, 6.2, 3.4));
    float ice = smoothstep(0.74, 0.86, abs(p.y) + (iceN - 0.5) * 0.22) * clamp(uCap, 0.0, 1.0);
    surf = mix(surf, uIce, ice);

    vec3 cl = surfaceLocal(n, t * uSpin * 1.09 + 0.8, uTilt + 0.15);
    float cf = fbm3(cl * vec3(2.7, 3.4, 2.7) + vec3(4.1, 1.3, 7.3));
    float cf2 = fbm3(cl * 6.2 + vec3(9.1, 3.3, 0.7));
    float cloud = smoothstep(0.51, 0.70, cf * 0.74 + cf2 * 0.26) * uClouds;
    cloud *= 0.55 + 0.45 * smoothstep(0.05, 0.6, abs(sin(lat)));
    float cloudA = clamp(cloud * 0.86, 0.0, 0.94);
    surf = mix(surf, uCloudCol, cloudA);

    albedo = surf;
    float oceanMask = (1.0 - land) * (1.0 - ice) * (1.0 - cloudA * 0.9);
    vec3 H = normalize(LIGHT_DIR + VIEW_DIR);
    spec = pow(max(dot(n, H), 0.0), 90.0) * oceanMask * 0.40 * (0.55 + 0.45 * cf2);
  } else if (uKind < 1.5) {
    // Mars-like rocky world
    vec3 p = local;
    float low = fbm3(p * 1.55 + vec3(2.1, 5.2, 0.7));
    float mid = fbm3(p * 3.8 + vec3(8.3, 1.1, 4.9));
    float high = fbm3(p * 8.5 + vec3(0.3, 7.7, 2.2));
    vec3 surf = mix(uDark, uLit, smoothstep(0.30, 0.70, low * 0.68 + mid * 0.32));
    float darkRegion = smoothstep(0.55, 0.72, fbm3(p * 2.4 + vec3(6.0, 3.0, 9.0)));
    surf = mix(surf, mix(uDark, uLit, 0.20), darkRegion * 0.55);
    surf = mix(surf, uLand2, smoothstep(0.5, 0.78, high) * 0.28);
    surf *= 0.9 + 0.22 * high;
    surf *= 1.0 + 0.09 * sin(lat * uBandFreq + low * 4.0) * (uBandAmp * 3.0);

    float cr = craterField(p, 2.6, 0.62, 3.0) * 0.46 + craterField(p, 5.2, 0.70, 9.0) * 0.30 + craterField(p, 10.5, 0.72, 4.0) * 0.16;
    surf *= 1.0 + cr * 1.1 * uCraters;

    float capN = fbm3(p * 4.5 + vec3(4.0, 1.5, 7.0));
    float cap = smoothstep(0.80, 0.94, abs(p.y) + (capN - 0.5) * 0.16) * clamp(uCap, 0.0, 1.0);
    surf = mix(surf, uIce, cap * 0.9);
    albedo = surf;
  } else if (uKind < 2.5) {
    // Venus-like world of thick swirling clouds
    vec3 p = local;
    float flow = fbm3(p * 2.2 + vec3(0.7, 2.1, 4.4));
    float fine = fbm3(p * 5.2 + vec3(6.0, 1.0, 3.0));
    float warp = sin(lon * 2.0 + flow * 3.5) * 0.6 + sin(lat * 5.0 + flow * 2.0) * 0.5;
    float swirlCoord = lat * uBandFreq * 0.55 + warp * 0.8 + (flow - 0.5) * 2.4;
    float bands = 0.5 + 0.5 * sin(swirlCoord);
    float cloudMix = clamp(bands * 0.6 + fine * 0.4, 0.0, 1.0);
    vec3 surf = mix(uDark, uLit, smoothstep(0.18, 0.78, cloudMix));
    surf = mix(surf, uLand, smoothstep(0.55, 0.9, cloudMix + (fine - 0.5) * 0.4) * 0.55);
    surf = mix(surf, uLand2, smoothstep(0.6, 0.8, fbm3(p * 3.6 + vec3(7.0))) * 0.25);
    albedo = surf;
  } else if (uKind < 3.5) {
    // Gas and ice giants: flowing bands, storms and high clouds
    vec3 p = local;
    float t1 = fbm3(vec3(p.x * 2.1, lat * 5.2, p.z * 2.1) + vec3(0.4, 1.3, 5.2));
    float t2 = fbm3(vec3(p.x * 4.8, lat * 9.0, p.z * 4.8) + vec3(7.1, 2.3, 0.9));
    float wave = lat * uBandFreq + (t1 - 0.5) * 2.4 + sin(lon * 3.0 + lat * 2.0 + t1 * 4.0) * 0.45 + (t2 - 0.5) * 0.8;
    float b1 = sin(wave);
    float b2 = sin(wave * 2.13 + 1.3);
    float b3 = sin(wave * 0.47 + 4.1);
    float bands = 0.5 + 0.30 * b1 + 0.14 * b2 + 0.10 * b3;
    float amp = clamp(uBandAmp * 2.6, 0.0, 1.0);
    vec3 belt = mix(uDark, uLit, 0.34);
    vec3 zone = mix(uLit, uIce, 0.52);
    float tone = mix(0.5, smoothstep(0.25, 0.72, bands), 0.32 + 0.68 * amp);
    vec3 surf = mix(belt, zone, tone);
    surf = mix(surf, mix(uLit, uDark, 0.35), (1.0 - smoothstep(0.12, 0.42, bands)) * 0.45 * amp);
    surf = mix(surf, mix(uIce, uLand, 0.4), smoothstep(0.68, 0.95, bands) * 0.28 * amp);
    surf *= 0.93 + 0.14 * t2;
    surf *= 1.0 - 0.16 * smoothstep(0.62, 1.0, abs(p.y));

    float stormOn = clamp(uSpot, 0.0, 1.0);
    if (stormOn > 0.001) {
      float dl = atan(sin(lon - uSpotLon), cos(lon - uSpotLon));
      float dy = lat - uSpotLat;
      float sd = length(vec2(dl * cos(lat) / 0.44, dy / 0.155));
      float storm = 1.0 - smoothstep(0.58, 1.0, sd);
      float swirl = 0.5 + 0.5 * sin(atan(dy, dl * cos(lat) + 1e-5) * 3.0 + sd * 6.0 + t1 * 5.0);
      vec3 stormCol = mix(uSpotCol, mix(uSpotCol, uIce, 0.45), swirl * 0.34);
      surf = mix(surf, stormCol, smoothstep(0.0, 0.58, storm) * stormOn);
      float collar = smoothstep(0.92, 1.08, sd) * (1.0 - smoothstep(1.1, 1.42, sd));
      surf = mix(surf, mix(zone, uCloudCol, 0.4), collar * 0.26 * stormOn);
    }

    if (uClouds > 0.001) {
      float streak = smoothstep(0.56, 0.78, fbm3(vec3(p.x * 3.6, lat * 10.0, p.z * 3.6) + vec3(2.0, 0.5, 7.0)) + 0.08 * sin(lon * 4.0 + t1 * 3.0));
      surf = mix(surf, uCloudCol, streak * clamp(uClouds, 0.0, 1.0) * 0.55);
    }
    albedo = surf;
  } else {
    // Moon-like cratered world
    vec3 p = local;
    float low = fbm3(p * 1.4 + vec3(2.2, 5.1, 1.9));
    float mid = fbm3(p * 4.1 + vec3(8.4, 0.7, 4.3));
    vec3 surf = mix(uDark, uLit, 0.22 + 0.62 * (low * 0.7 + mid * 0.3));
    float maria = smoothstep(0.50, 0.65, fbm3(p * 1.15 + vec3(6.3, 2.9, 8.1)));
    surf = mix(surf, mix(uDark, uLit, 0.18), maria * 0.72);
    surf *= 0.86 + 0.24 * mid;
    float cr = craterField(p, 2.4, 0.78, 1.0) * 0.52 + craterField(p, 4.8, 0.82, 6.0) * 0.36 + craterField(p, 9.5, 0.86, 11.0) * 0.24 + craterField(p, 17.0, 0.9, 3.0) * 0.13;
    surf *= 1.0 + cr * 1.65 * (0.65 + 0.55 * uCraters);
    float rays = smoothstep(0.66, 0.8, fbm3(p * 5.5 + vec3(4.4, 9.1, 2.2)));
    surf = mix(surf, uIce, rays * 0.10);
    albedo = surf;
  }

  return shadeSolid(albedo, n, z, spec, uDark, uRim);
}

vec4 moonDisk(vec2 md, float mrad, float t, float alpha) {
  float px = 1.3 / min(uRes.x, uRes.y);
  float pxm = px / max(mrad, 1e-4);
  float mr = length(md) / max(mrad, 1e-4);
  if (mr > 1.0 + pxm * 2.0) return vec4(0.0);
  float inside = 1.0 - smoothstep(1.0 - pxm, 1.0 + pxm, mr);
  if (inside <= 0.001) return vec4(0.0);
  float z = sqrt(max(0.0, 1.0 - min(mr * mr, 1.0)));
  vec3 n = vec3(md / max(mrad, 1e-4), z);
  vec3 local = surfaceLocal(n, t * 0.35, 0.32);
  float low = fbm3(local * 1.8 + vec3(2.2, 5.1, 1.9));
  float mid = fbm3(local * 4.6 + vec3(8.4, 0.7, 4.3));
  vec3 alb = mix(uMoonDark, uMoonCol, 0.25 + 0.58 * (low * 0.68 + mid * 0.32));
  float maria = smoothstep(0.50, 0.65, fbm3(local * 1.4 + vec3(6.3, 2.9, 8.1)));
  alb = mix(alb, mix(uMoonDark, uMoonCol, 0.2), maria * 0.7);
  alb *= 0.88 + 0.20 * mid;
  float cr = craterField(local, 2.6, 0.78, 2.0) * 0.52 + craterField(local, 5.4, 0.84, 8.0) * 0.36 + craterField(local, 11.0, 0.88, 5.0) * 0.24;
  alb *= 1.0 + cr * 1.7;
  float ndl = dot(n, LIGHT_DIR);
  float day = smoothstep(-0.12, 0.32, ndl);
  float diff = clamp(ndl, 0.0, 1.0);
  vec3 dayCol = alb * (0.9 + 0.2 * diff);
  vec3 nightCol = mix(uMoonDark, alb * 0.45, 0.3);
  vec3 pc = mix(nightCol, dayCol, day);
  pc = mix(pc, uMoonCol, pow(1.0 - z, 2.5) * (0.14 + 0.28 * day));
  return vec4(pc, inside * alpha);
}

vec3 heroPlanet(vec3 col, vec2 p, float t, float alpha) {
  if (alpha <= 0.001 || uPlanetRad <= 0.001) return col;
  vec2 d = p - uPlanetPos;
  float rad = uPlanetRad;
  float px = 1.3 / min(uRes.x, uRes.y);
  float aa = px / rad;
  float mm = length(d) / rad;

  vec4 ring = vec4(0.0);
  float frontRing = 0.0;
  if (uRing > 0.001) {
    float cr = cos(uRingRot);
    float sr = sin(uRingRot);
    vec2 rq = vec2(d.x * cr - d.y * sr, d.x * sr + d.y * cr);
    ring = ringSample(rq, d, rad, px);
    frontRing = 1.0 - smoothstep(-0.035 * rad, 0.035 * rad, rq.y);
  }

  if (mm < 1.62) {
    float halo = (1.0 - smoothstep(1.0, 1.62, mm)) * smoothstep(0.975, 1.002, mm);
    col = mix(col, uRim, halo * uGlow * 1.25 * alpha);
  }

  if (uRing > 0.001 && alpha > 0.001) {
    float backA = ring.a * (1.0 - frontRing);
    col = mix(col, ring.rgb, clamp(backA, 0.0, 1.0) * alpha);
  }

  vec4 moons = vec4(0.0);
  float moonFront = -1.0;
  if (uMoonOn > 0.5 && uKind < 0.5) {
    float ma = t * 0.55 + 2.1;
    float me = 1.45 * rad;
    vec2 rel = vec2(cos(ma) * me, -sin(ma) * me * 0.40);
    float orot = -0.18;
    float co = cos(orot);
    float so = sin(orot);
    rel = vec2(rel.x * co - rel.y * so, rel.x * so + rel.y * co);
    moonFront = sin(ma);
    moons = moonDisk(d - rel, rad * 0.205, t, alpha);
    if (moonFront <= 0.0) col = mix(col, moons.rgb, clamp(moons.a, 0.0, 1.0));
  }

  if (mm < 1.0 + aa * 1.5) {
    float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, mm);
    if (inside > 0.001) {
      float z = sqrt(max(0.0, 1.0 - min(mm * mm, 1.0)));
      vec3 n = vec3(d / rad, z);
      vec3 pc = planetSurface(n, z, t);
      col = mix(col, pc, inside * alpha);
    }
  }

  if (uRing > 0.001 && alpha > 0.001) {
    float frontA = ring.a * frontRing;
    col = mix(col, ring.rgb, clamp(frontA, 0.0, 1.0) * alpha);
  }

  if (moonFront > 0.0) col = mix(col, moons.rgb, clamp(moons.a, 0.0, 1.0));

  return col;
}

vec3 smallPlanet(vec3 col, vec2 p, vec2 c, float rad, vec3 lit, vec3 dark, float alpha, float t, float seed) {
  vec2 d = p - c;
  float px = 1.3 / min(uRes.x, uRes.y);
  float pxr = px / rad;
  float r = length(d) / rad;
  if (r < 1.0 + 1.5 * pxr) {
    float inside = 1.0 - smoothstep(1.0 - pxr, 1.0 + pxr, r);
    if (inside > 0.001) {
      float z = sqrt(max(0.0, 1.0 - min(r * r, 1.0)));
      vec3 n = vec3(d / rad, z);
      vec3 m = rotYv(rotZv(n, -0.32), t * (0.06 + seed * 0.03) + seed * 3.0);
      float tex = fbm3(m * 3.2 + vec3(seed * 4.1, seed * 1.7, seed * 2.9));
      vec3 alb = mix(dark, lit, 0.22 + 0.62 * tex);
      alb *= 0.85 + 0.26 * fbm3(m * 7.1 + vec3(2.0, seed * 3.0, 1.0));
      float ndl = dot(n, LIGHT_DIR);
      float day = smoothstep(-0.15, 0.32, ndl);
      vec3 pc = mix(mix(dark, alb * 0.5, 0.35), alb * (0.88 + 0.22 * clamp(ndl, 0.0, 1.0)), day);
      float fres = pow(1.0 - z, 2.2);
      pc = mix(pc, uRim, fres * (0.10 + 0.25 * day));
      pc *= 0.88;
      col = mix(col, pc, inside * alpha);
    }
  }
  if (r < 1.55) {
    float glow = (1.0 - smoothstep(1.0, 1.55, r)) * smoothstep(0.92, 1.02, r);
    col = mix(col, uRim, glow * 0.075 * alpha);
  }
  return col;
}

void main() {
  float mn = min(uRes.x, uRes.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / mn * 1.3;
  float t = uTime;
  float hole = clamp(uHole, 0.0, 1.0);

  vec2 dC = p - uHoleC;
  float rC = length(dC);
  vec2 dirC = dC / max(rC, 1e-4);
  float bend = 0.06 / max(rC, 0.075);
  bend *= smoothstep(0.0, 0.2, rC);
  vec2 q = p - dirC * bend * hole;

  vec3 col = sky(p, t);
  if (hole > 0.001) col = mix(col, sky(q, t), hole);

  if (hole > 0.001) {
    float rs = 0.15;
    float sh = 1.0 - smoothstep(rs * 0.94, rs * 1.05, rC);
    col = mix(col, uShadow, sh * hole);

    float ca = cos(-0.17);
    float sa = sin(-0.17);
    vec2 e = vec2(dC.x * ca - dC.y * sa, dC.x * sa + dC.y * ca);
    float ely = e.y * 3.1;
    float rd = length(vec2(e.x, ely));
    float ang = atan(ely, e.x);
    float band = smoothstep(0.165, 0.215, rd) * (1.0 - smoothstep(0.40, 0.62, rd));
    float streak = 0.6 + 0.4 * sin(ang * 11.0 + rd * 30.0 - t * 1.5 + sin(ang * 3.0 - t * 0.6) * 1.4);
    float hot = 1.0 - smoothstep(0.18, 0.44, rd);
    vec3 dcol = mix(uAccentDeep, uAccent, smoothstep(0.0, 0.6, hot));
    dcol = mix(dcol, uAccentHot, hot * hot);
    float boost = 0.62 + 0.38 * cos(ang - 2.35);
    float diskA = band * streak * boost;
    float outside = smoothstep(rs * 0.94, rs * 1.06, rC);
    float front = 1.0 - smoothstep(-0.04, 0.05, ely);
    float diskVis = max(outside, front * 0.92);
    col = mix(col, dcol, clamp(diskA * diskVis * hole * (0.55 + 0.35 * uEmit), 0.0, 0.96));

    float ringR = rs * 1.035;
    float ring = 1.0 - smoothstep(0.002, 0.014, abs(rC - ringR));
    col = mix(col, uAccentHot, ring * hole * 0.95);
    float halo = (1.0 - smoothstep(0.0, 0.16, abs(rC - ringR))) * 0.3;
    col = mix(col, uAccent, halo * hole * (1.0 - ring) * (0.5 + 0.5 * uEmit));
  }

  float pa = 1.0 - hole;
  if (pa > 0.001) {
    vec2 drift1 = vec2(sin(t * 0.04 + 1.2), cos(t * 0.034)) * 0.028;
    vec2 drift2 = vec2(cos(t * 0.03 + 0.4), sin(t * 0.038 + 2.0)) * 0.03;
    col = smallPlanet(col, p, uM1Pos + drift1, 0.058, uM1Col, uM1Dark, pa, t, 0.37);
    col = smallPlanet(col, p, uM2Pos + drift2, 0.034, uM2Col, uM2Dark, pa, t, 0.71);
    col = heroPlanet(col, p, t, pa);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

  function compile(type, src) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('Cosmos shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) {
    root.classList.add('no-webgl');
    return;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('Cosmos link error:', gl.getProgramInfoLog(prog));
    root.classList.add('no-webgl');
    return;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  [
    'uRes', 'uTime', 'uHole', 'uEmit', 'uHoleC', 'uPlanetPos', 'uPlanetRad',
    'uRing', 'uRingTilt', 'uRingRot', 'uRingShadow',
    'uBandFreq', 'uBandAmp', 'uSpot', 'uSpotLat', 'uSpotLon', 'uClouds', 'uCraters', 'uCap', 'uGlow',
    'uSpin', 'uTilt', 'uKind', 'uMoonOn', 'uM1Pos', 'uM2Pos',
    'uBg', 'uNebA', 'uNebB', 'uStar', 'uAccent', 'uAccentHot', 'uAccentDeep', 'uShadow',
    'uLit', 'uDark', 'uLand', 'uLand2', 'uIce', 'uCloudCol', 'uRim', 'uRingCol', 'uSpotCol',
    'uMoonCol', 'uMoonDark', 'uM1Col', 'uM1Dark', 'uM2Col', 'uM2Dark'
  ].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

  const PAPER = [0.949, 0.933, 0.902];

  const THEMES = {
    dark: {
      emit: 1.0,
      bg: [0.010, 0.012, 0.020],
      nebA: [0.075, 0.095, 0.19],
      nebB: [0.32, 0.13, 0.05],
      star: [0.92, 0.90, 0.87],
      accent: [1.0, 0.46, 0.18],
      accentHot: [1.0, 0.86, 0.66],
      accentDeep: [0.72, 0.18, 0.04],
      shadow: [0.004, 0.004, 0.006]
    },
    light: {
      emit: 0.78,
      bg: [0.949, 0.933, 0.902],
      nebA: [0.955, 0.905, 0.85],
      nebB: [0.972, 0.875, 0.79],
      star: [0.33, 0.29, 0.25],
      accent: [0.79, 0.35, 0.10],
      accentHot: [0.95, 0.72, 0.47],
      accentDeep: [0.62, 0.2, 0.05],
      shadow: [0.075, 0.06, 0.05]
    }
  };

  const SCENES = {
    earth: {
      pos: [0.255, 0.20], radius: 0.22,
      kind: 0, spin: 0.16, tilt: 0.41, moonOn: 1,
      lit: [0.20, 0.47, 0.78], dark: [0.02, 0.07, 0.19], land: [0.20, 0.50, 0.28], land2: [0.62, 0.49, 0.31],
      ice: [0.93, 0.95, 0.97], cloudCol: [0.97, 0.98, 1.0],
      rim: [0.52, 0.78, 1.0], ringCol: [0.6, 0.75, 0.9],
      ring: 0, ringTilt: 2.5, ringRot: 0, ringShadow: 0,
      bandFreq: 3, bandAmp: 0.05, spot: 0, spotLat: -0.3, spotLon: 0.8,
      clouds: 0.92, craters: 0, cap: 0.92, glow: 0.13
    },
    mars: {
      pos: [0.30, 0.19], radius: 0.235,
      kind: 1, spin: 0.13, tilt: 0.44, moonOn: 0,
      lit: [0.88, 0.44, 0.24], dark: [0.20, 0.07, 0.04], land: [0.56, 0.20, 0.10], land2: [0.74, 0.40, 0.22],
      ice: [0.95, 0.86, 0.78], cloudCol: [0.96, 0.9, 0.84],
      rim: [1.0, 0.62, 0.36], ringCol: [0.8, 0.5, 0.3],
      ring: 0, ringTilt: 2.6, ringRot: 0, ringShadow: 0,
      bandFreq: 5, bandAmp: 0.10, spot: 0, spotLat: -0.3, spotLon: 0.8,
      clouds: 0, craters: 0.8, cap: 1, glow: 0.11
    },
    saturn: {
      pos: [0.29, 0.20], radius: 0.20,
      kind: 3, spin: 0.22, tilt: 0.22, moonOn: 0,
      lit: [0.90, 0.80, 0.58], dark: [0.26, 0.19, 0.11], land: [0.9, 0.8, 0.6], land2: [0.95, 0.84, 0.62],
      ice: [0.97, 0.92, 0.76], cloudCol: [0.98, 0.95, 0.86],
      rim: [1.0, 0.85, 0.6], ringCol: [0.84, 0.75, 0.58],
      ring: 1, ringTilt: 2.35, ringRot: 0.18, ringShadow: 1,
      bandFreq: 9, bandAmp: 0.26, spot: 0, spotLat: -0.3, spotLon: 0.8,
      clouds: 0, craters: 0, cap: 0, glow: 0.10
    },
    jupiter: {
      pos: [0.29, 0.19], radius: 0.25,
      kind: 3, spin: 0.30, tilt: 0.07, moonOn: 0,
      lit: [0.88, 0.70, 0.50], dark: [0.30, 0.17, 0.09], land: [0.8, 0.6, 0.4], land2: [0.84, 0.66, 0.44],
      ice: [0.96, 0.90, 0.80], cloudCol: [0.98, 0.95, 0.88],
      rim: [1.0, 0.78, 0.5], ringCol: [0.7, 0.6, 0.45], spotCol: [0.78, 0.28, 0.14],
      ring: 0, ringTilt: 2.5, ringRot: 0, ringShadow: 0,
      bandFreq: 9, bandAmp: 0.46, spot: 1, spotLat: -0.38, spotLon: 0.95,
      clouds: 0.16, craters: 0, cap: 0, glow: 0.10
    },
    neptune: {
      pos: [0.30, 0.19], radius: 0.22,
      kind: 3, spin: 0.23, tilt: 0.50, moonOn: 0,
      lit: [0.20, 0.42, 0.86], dark: [0.03, 0.07, 0.24], land: [0.4, 0.6, 0.9], land2: [0.34, 0.55, 0.92],
      ice: [0.62, 0.80, 0.98], cloudCol: [0.88, 0.95, 1.0], spotCol: [0.02, 0.04, 0.15],
      rim: [0.5, 0.72, 1.0], ringCol: [0.5, 0.65, 0.9],
      ring: 0.45, ringTilt: 2.5, ringRot: 0.22, ringShadow: 0.8,
      bandFreq: 6, bandAmp: 0.22, spot: 0.9, spotLat: -0.32, spotLon: -0.8,
      clouds: 0.55, craters: 0, cap: 0, glow: 0.13
    },
    venus: {
      pos: [0.30, 0.19], radius: 0.23,
      kind: 2, spin: 0.075, tilt: 0.12, moonOn: 0,
      lit: [0.93, 0.80, 0.52], dark: [0.34, 0.23, 0.09], land: [0.95, 0.86, 0.62], land2: [0.99, 0.94, 0.78],
      ice: [0.99, 0.96, 0.84], cloudCol: [0.99, 0.97, 0.88],
      rim: [1.0, 0.88, 0.6], ringCol: [0.9, 0.8, 0.6],
      ring: 0, ringTilt: 2.5, ringRot: 0, ringShadow: 0,
      bandFreq: 6, bandAmp: 0.15, spot: 0, spotLat: -0.3, spotLon: 0.8,
      clouds: 0, craters: 0, cap: 0, glow: 0.12
    },
    uranus: {
      pos: [0.30, 0.20], radius: 0.22,
      kind: 3, spin: 0.17, tilt: 1.42, moonOn: 0,
      lit: [0.60, 0.84, 0.88], dark: [0.10, 0.24, 0.28], land: [0.7, 0.9, 0.92], land2: [0.76, 0.92, 0.94],
      ice: [0.72, 0.93, 0.95], cloudCol: [0.92, 0.99, 1.0],
      rim: [0.78, 0.95, 0.98], ringCol: [0.75, 0.9, 0.95],
      ring: 0.5, ringTilt: 3.1, ringRot: 1.43, ringShadow: 0.7,
      bandFreq: 5, bandAmp: 0.12, spot: 0, spotLat: -0.3, spotLon: 0.8,
      clouds: 0.25, craters: 0, cap: 0, glow: 0.12
    },
    moon: {
      pos: [0.30, 0.19], radius: 0.23,
      kind: 4, spin: 0.09, tilt: 0.12, moonOn: 0,
      lit: [0.72, 0.70, 0.67], dark: [0.10, 0.10, 0.12], land: [0.6, 0.6, 0.58], land2: [0.78, 0.76, 0.72],
      ice: [0.86, 0.86, 0.85], cloudCol: [0.86, 0.86, 0.85],
      rim: [0.85, 0.85, 0.85], ringCol: [0.7, 0.7, 0.7],
      ring: 0, ringTilt: 2.5, ringRot: 0, ringShadow: 0,
      bandFreq: 3, bandAmp: 0.05, spot: 0, spotLat: -0.3, spotLon: 0.8,
      clouds: 0, craters: 1, cap: 0, glow: 0.11
    }
  };

  const NUM_KEYS = [
    'hole', 'px', 'py', 'prad', 'm1x', 'm1y', 'm2x', 'm2y',
    'ring', 'ringTilt', 'ringRot', 'ringShadow',
    'bandFreq', 'bandAmp', 'spot', 'spotLat', 'spotLon',
    'clouds', 'craters', 'cap', 'glow', 'emit',
    'spin', 'tilt', 'kind', 'moonOn'
  ];
  const COL_KEYS = [
    'bg', 'nebA', 'nebB', 'star', 'accent', 'accentHot', 'accentDeep', 'shadow',
    'lit', 'dark', 'land', 'land2', 'ice', 'cloudCol', 'rim', 'ringCol', 'spotCol',
    'moonCol', 'moonDark', 'm1', 'm1Dark', 'm2', 'm2Dark'
  ];

  function mixc(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }

  function readTheme() {
    const attr = root.getAttribute('data-theme');
    if (attr === 'eh-light') return 'light';
    if (attr === 'eh-dark') return 'dark';
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch (e) {}
    if (saved === 'light' || saved === 'dark') return saved;
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  }

  function sceneForPage() {
    const auth = document.getElementById('authScreen');
    if (auth && !auth.classList.contains('hidden')) return 'hole';
    const app = document.getElementById('app');
    if (!app || app.classList.contains('hidden')) return 'hole';
    const active = document.querySelector('.page.active');
    const id = active ? active.id.replace('page-', '') : 'home';
    switch (id) {
      case 'home': return 'hole';
      case 'skills': return 'earth';
      case 'library':
      case 'article': return 'mars';
      case 'tracks': return 'saturn';
      case 'project': return 'jupiter';
      case 'games': return 'neptune';
      case 'ai': return 'venus';
      case 'profile': return 'uranus';
      case 'teacher': return 'moon';
      default: return 'mars';
    }
  }

  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let reduced = !!motionQuery.matches || lowPerf;

  let themeName = readTheme();
  let sceneName = sceneForPage();
  let viewW = Math.max(1, window.innerWidth);
  let viewH = Math.max(1, window.innerHeight);

  let cur = null;
  let target = null;

  function buildTarget() {
    const base = SCENES[sceneName] || SCENES.earth;
    const tp = THEMES[themeName];
    const light = themeName === 'light';
    const aspect = viewW / Math.max(1, viewH);
    const mn = Math.min(viewW, viewH);
    const sx = viewW / mn;
    const sy = viewH / mn;

    let fx = base.pos[0];
    let fy = base.pos[1];
    let rfrac = base.radius;
    if (aspect < 0.85) { fx *= 0.78; fy = fy * 0.8 + 0.04; rfrac *= 0.82; }

    const t = {};
    t.hole = sceneName === 'hole' ? 1 : 0;
    t.px = fx * sx * 1.3;
    t.py = fy * sy * 1.3;
    t.prad = rfrac * 1.3;
    t.m1x = -0.28 * sx * 1.3;
    t.m1y = -0.24 * sy * 1.3;
    t.m2x = 0.16 * sx * 1.3;
    t.m2y = -0.38 * sy * 1.3;
    t.ring = base.ring;
    t.ringTilt = base.ringTilt;
    t.ringRot = base.ringRot || 0;
    t.ringShadow = base.ringShadow || 0;
    t.bandFreq = base.bandFreq;
    t.bandAmp = base.bandAmp;
    t.spot = base.spot;
    t.spotLat = base.spotLat;
    t.spotLon = base.spotLon;
    t.clouds = base.clouds;
    t.craters = base.craters;
    t.cap = base.cap;
    t.glow = base.glow;
    t.emit = tp.emit;
    t.spin = base.spin;
    t.tilt = base.tilt;
    t.kind = base.kind;
    t.moonOn = base.moonOn;

    const blend = (c, k) => light ? mixc(c, PAPER, k) : c.slice();
    t.lit = blend(base.lit, 0.55);
    t.dark = blend(base.dark, 0.5);
    t.land = blend(base.land, 0.55);
    t.land2 = blend(base.land2 || mixc(base.land, base.lit, 0.4), 0.52);
    t.ice = blend(base.ice || [0.93, 0.95, 0.97], 0.42);
    t.cloudCol = blend(base.cloudCol || [0.97, 0.98, 1.0], 0.38);
    t.rim = blend(base.rim, 0.32);
    t.ringCol = blend(base.ringCol, 0.45);
    t.spotCol = blend(base.spotCol || [0.72, 0.28, 0.14], 0.3);
    t.moonCol = blend(SCENES.moon.lit, 0.5);
    t.moonDark = blend(SCENES.moon.dark, 0.42);

    t.bg = tp.bg.slice();
    t.nebA = tp.nebA.slice();
    t.nebB = tp.nebB.slice();
    t.star = tp.star.slice();
    t.accent = tp.accent.slice();
    t.accentHot = tp.accentHot.slice();
    t.accentDeep = tp.accentDeep.slice();
    t.shadow = tp.shadow.slice();
    t.m1 = mixc(t.lit, t.rim, 0.25);
    t.m1Dark = mixc(t.dark, tp.bg, 0.25);
    t.m2 = mixc(t.rim, t.lit, 0.35);
    t.m2Dark = mixc(t.dark, tp.bg, 0.35);
    return t;
  }

  function snapState() {
    cur = buildTarget();
    target = cur;
  }

  let holeC = [0.46, 0.08];

  function layoutHole() {
    const aspect = viewW / Math.max(1, viewH);
    const halfX = 0.65 * aspect;
    if (aspect < 0.95) holeC = [Math.max(0.14, halfX * 0.52), 0.12];
    else holeC = [Math.min(halfX * 0.46, 0.5), 0.08];
  }

  function lerpState(k, kHole) {
    for (let i = 0; i < NUM_KEYS.length; i++) {
      const key = NUM_KEYS[i];
      if (key === 'moonOn') { cur[key] = target[key]; continue; }
      const kk = key === 'hole' ? kHole : k;
      const diff = target[key] - cur[key];
      if (Math.abs(diff) < 0.0004) cur[key] = target[key];
      else cur[key] += diff * kk;
    }
    for (let i = 0; i < COL_KEYS.length; i++) {
      const key = COL_KEYS[i];
      const a = cur[key];
      const b = target[key];
      if (!a) { cur[key] = b.slice(); continue; }
      a[0] += (b[0] - a[0]) * k;
      a[1] += (b[1] - a[1]) * k;
      a[2] += (b[2] - a[2]) * k;
    }
  }

  function draw() {
    if (!cur) return;
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, reduced ? 8.0 : time);
    gl.uniform1f(U.uHole, cur.hole);
    gl.uniform1f(U.uEmit, cur.emit);
    gl.uniform2f(U.uHoleC, holeC[0], holeC[1]);
    gl.uniform2f(U.uPlanetPos, cur.px, cur.py);
    gl.uniform1f(U.uPlanetRad, cur.prad);
    gl.uniform1f(U.uRing, cur.ring);
    gl.uniform1f(U.uRingTilt, cur.ringTilt);
    gl.uniform1f(U.uRingRot, cur.ringRot);
    gl.uniform1f(U.uRingShadow, cur.ringShadow);
    gl.uniform1f(U.uBandFreq, cur.bandFreq);
    gl.uniform1f(U.uBandAmp, cur.bandAmp);
    gl.uniform1f(U.uSpot, cur.spot);
    gl.uniform1f(U.uSpotLat, cur.spotLat);
    gl.uniform1f(U.uSpotLon, cur.spotLon);
    gl.uniform1f(U.uClouds, cur.clouds);
    gl.uniform1f(U.uCraters, cur.craters);
    gl.uniform1f(U.uCap, cur.cap);
    gl.uniform1f(U.uGlow, cur.glow);
    gl.uniform1f(U.uSpin, cur.spin);
    gl.uniform1f(U.uTilt, cur.tilt);
    gl.uniform1f(U.uKind, cur.kind);
    gl.uniform1f(U.uMoonOn, cur.moonOn);
    gl.uniform2f(U.uM1Pos, cur.m1x, cur.m1y);
    gl.uniform2f(U.uM2Pos, cur.m2x, cur.m2y);
    gl.uniform3fv(U.uBg, cur.bg);
    gl.uniform3fv(U.uNebA, cur.nebA);
    gl.uniform3fv(U.uNebB, cur.nebB);
    gl.uniform3fv(U.uStar, cur.star);
    gl.uniform3fv(U.uAccent, cur.accent);
    gl.uniform3fv(U.uAccentHot, cur.accentHot);
    gl.uniform3fv(U.uAccentDeep, cur.accentDeep);
    gl.uniform3fv(U.uShadow, cur.shadow);
    gl.uniform3fv(U.uLit, cur.lit);
    gl.uniform3fv(U.uDark, cur.dark);
    gl.uniform3fv(U.uLand, cur.land);
    gl.uniform3fv(U.uLand2, cur.land2);
    gl.uniform3fv(U.uIce, cur.ice);
    gl.uniform3fv(U.uCloudCol, cur.cloudCol);
    gl.uniform3fv(U.uRim, cur.rim);
    gl.uniform3fv(U.uRingCol, cur.ringCol);
    gl.uniform3fv(U.uSpotCol, cur.spotCol);
    gl.uniform3fv(U.uMoonCol, cur.moonCol);
    gl.uniform3fv(U.uMoonDark, cur.moonDark);
    gl.uniform3fv(U.uM1Col, cur.m1);
    gl.uniform3fv(U.uM1Dark, cur.m1Dark);
    gl.uniform3fv(U.uM2Col, cur.m2);
    gl.uniform3fv(U.uM2Dark, cur.m2Dark);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let time = 0;
  let lastTs = 0;

  function resize() {
    viewW = Math.max(1, window.innerWidth);
    viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.0);
    let cw = Math.round(viewW * dpr);
    let ch = Math.round(viewH * dpr);
    const maxPix = lowPerf ? 4.5e5 : 1.2e6;
    const scale = Math.min(1, Math.sqrt(maxPix / Math.max(1, cw * ch)));
    cw = Math.max(1, Math.round(cw * scale));
    ch = Math.max(1, Math.round(ch * scale));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    gl.viewport(0, 0, cw, ch);
    layoutHole();
    target = buildTarget();
    if (reduced) snapState();
  }

  function frameStep(dt) {
    time += dt;
    const sc = sceneForPage();
    if (sc !== sceneName) {
      sceneName = sc;
      target = buildTarget();
    }
    lerpState(1 - Math.exp(-dt * 3.4), 1 - Math.exp(-dt * 2.4));
  }

  const FPS_STEP = 40;
  let rafId = 0;
  function tick(now) {
    rafId = 0;
    if (document.hidden || reduced || lowPerf) return;
    rafId = requestAnimationFrame(tick);
    if (now - lastTs < FPS_STEP) return;
    let dt = lastTs ? (now - lastTs) / 1000 : 0.033;
    lastTs = now;
    if (dt > 0.12) dt = 0.12;
    frameStep(dt);
    draw();
  }

  function setTheme(mode) {
    themeName = mode === 'light' ? 'light' : 'dark';
    target = buildTarget();
    if (reduced) {
      snapState();
      draw();
    }
  }

  function snapScene() {
    const sc = sceneForPage();
    if (sc !== sceneName) {
      sceneName = sc;
      snapState();
      draw();
    }
  }

  const sceneObserver = new MutationObserver(() => {
    if (reduced) snapScene();
  });
  if (document.body) {
    sceneObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function syncReduced() {
    reduced = !!motionQuery.matches || lowPerf;
    lastTs = 0;
    if (reduced) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      sceneName = sceneForPage();
      snapState();
      draw();
    } else {
      if (!rafId) rafId = requestAnimationFrame(tick);
    }
  }
  function onMotionChange() { syncReduced(); }
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
  else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);

  function setLowPerf(on) {
    lowPerf = !!on;
    try { localStorage.setItem(LOW_PERF_KEY, lowPerf ? '1' : '0'); } catch (e) { /* ignore */ }
    root.classList.toggle('low-perf', lowPerf);
    resize();
    syncReduced();
  }
  window.addEventListener('mm:perf-mode', (e) => {
    setLowPerf(e && e.detail && !!e.detail.lowPerf);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    } else if (!reduced && !lowPerf && !rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (reduced) draw();
    }, 80);
  });

  window.Cosmos = {
    setTheme: setTheme,
    setLowPerf: setLowPerf,
    refresh: function () {
      sceneName = sceneForPage();
      target = buildTarget();
      if (reduced) {
        snapState();
        draw();
      }
    }
  };

  sceneName = sceneForPage();
  resize();
  snapState();
  draw();
  if (!reduced && !lowPerf && !document.hidden) rafId = requestAnimationFrame(tick);
})();
