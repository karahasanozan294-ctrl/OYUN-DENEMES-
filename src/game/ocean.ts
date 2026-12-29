import * as THREE from 'three';
import type { OceanDetailLevel } from './pcGraphics';
import { IslandCollider } from './worldBuilder';

export interface WaveOctave {
  dirX: number;
  dirZ: number;
  steepness: number;
  wavelength: number;
  speed: number;
}

export const GERSTNER_WAVES: WaveOctave[] = [
  { dirX: 0.86, dirZ: 0.51, steepness: 0.26, wavelength: 52.0, speed: 1.05 },
  { dirX: 0.28, dirZ: 0.96, steepness: 0.20, wavelength: 31.0, speed: 1.15 },
  { dirX: -0.68, dirZ: 0.73, steepness: 0.14, wavelength: 18.5, speed: 1.25 },
  { dirX: 0.94, dirZ: -0.34, steepness: 0.10, wavelength: 11.2, speed: 1.35 },
];

export interface WaveSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
}

export function sampleGerstnerWave(
  worldX: number,
  worldZ: number,
  time: number,
  stormScale: number
): WaveSample {
  let y = 0;
  let nx = 0;
  let ny = 1;
  let nz = 0;

  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (2 * Math.PI) / w.wavelength;
    const c = Math.sqrt(9.8 / k) * w.speed;
    const steepness = Math.min(0.42, w.steepness * stormScale);
    const a = steepness / k;
    const f = k * (w.dirX * worldX + w.dirZ * worldZ - c * time);
    const sinF = Math.sin(f);
    const cosF = Math.cos(f);

    y += a * sinF;
    const wa = k * a;
    nx -= w.dirX * wa * cosF;
    ny -= steepness * sinF;
    nz -= w.dirZ * wa * cosF;
  }

  const invLen = 1 / Math.hypot(nx, ny, nz);
  return {
    height: y,
    normalX: nx * invLen,
    normalY: ny * invLen,
    normalZ: nz * invLen,
  };
}

function createClipmapOceanGeometry(segments: number): THREE.BufferGeometry {
  const halfSize = 4000;
  const count = segments + 1;
  const positions = new Float32Array(count * count * 3);
  const indices: number[] = [];

  // Tight near-ship clipmap concentration so wave crests & wakes stay razor-smooth up close while spanning 4000m horizon
  const warp = (u: number): number => {
    const s = Math.sign(u);
    const a = Math.abs(u);
    return s * halfSize * (0.018 * a + 0.052 * a * a + 0.93 * Math.pow(a, 5));
  };

  let pIdx = 0;
  for (let iz = 0; iz <= segments; iz++) {
    const vz = (iz / segments) * 2 - 1;
    const z = warp(vz);
    for (let ix = 0; ix <= segments; ix++) {
      const vx = (ix / segments) * 2 - 1;
      const x = warp(vx);
      positions[pIdx++] = x;
      positions[pIdx++] = 0;
      positions[pIdx++] = z;
    }
  }

  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * count + ix;
      const b = a + 1;
      const c = (iz + 1) * count + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

const SEABED_VERTEX_SHADER = /* glsl */ `
  #define MAX_ISLANDS 12
  uniform vec3 uIslands[MAX_ISLANDS];
  uniform int uIslandCount;

  varying vec3 vWorldPos;
  varying float vDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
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

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 p = wp.xyz;

    float dune = vnoise(p.xz * 0.022) * 3.4 + vnoise(p.xz * 0.075) * 1.4;
    float baseY = -22.5 + dune;

    float minShore = 999.0;
    for (int i = 0; i < MAX_ISLANDS; i++) {
      if (i >= uIslandCount) break;
      vec3 isl = uIslands[i];
      float d = length(p.xz - isl.xz) - isl.z * 0.94;
      minShore = min(minShore, d);
    }
    float shoreRise = (1.0 - smoothstep(0.0, 56.0, max(0.0, minShore))) * 19.8;
    p.y = min(-1.3, baseY + shoreRise);

    vWorldPos = p;
    vDepth = max(0.5, -p.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const SEABED_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uSunColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uNightFactor;

  varying vec3 vWorldPos;
  varying float vDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  float voronoiCaustic(vec2 uv, float t) {
    vec2 n = floor(uv);
    vec2 f = fract(uv);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.42 * sin(t * 1.15 + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md1) {
          md2 = md1;
          md1 = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
    float edge = sqrt(md2) - sqrt(md1);
    return pow(clamp(1.0 - edge * 2.45, 0.0, 1.0), 3.6);
  }

  void main() {
    float dist = length(cameraPosition - vWorldPos);

    float ripplePhase = vWorldPos.x * 2.25 + vWorldPos.z * 1.15 + fbm(vWorldPos.xz * 0.32) * 4.2;
    float sandRipples = sin(ripplePhase) * 0.5 + 0.5;
    vec3 sandBright = vec3(0.88, 0.81, 0.61);
    vec3 sandShadow = vec3(0.52, 0.46, 0.34);
    vec3 sandColor = mix(sandShadow, sandBright, sandRipples * 0.72 + 0.22);

    float reefMask = smoothstep(0.45, 0.74, fbm(vWorldPos.xz * 0.062 + 3.2));
    float coralSpot = smoothstep(0.56, 0.79, fbm(vWorldPos.xz * 0.24 - 1.7));
    vec3 seagrassCol = vec3(0.07, 0.24, 0.19);
    vec3 coralCol = vec3(0.46, 0.31, 0.23);
    vec3 floorCol = mix(sandColor, seagrassCol, reefMask * 0.85);
    floorCol = mix(floorCol, coralCol, coralSpot * reefMask * 0.78);

    vec3 activeL = normalize(mix(uSunDir, uMoonDir, smoothstep(0.32, 0.85, uNightFactor)));
    float sunVis = smoothstep(-0.08, 0.16, activeL.y);
    float causticFade = (1.0 - smoothstep(42.0, 175.0, dist)) * exp(-vDepth * 0.14);

    vec2 caUV1 = vWorldPos.xz * 0.29 + vec2(uTime * 0.09, -uTime * 0.06);
    vec2 caUV2 = vWorldPos.xz * 0.48 + vec2(-uTime * 0.07, uTime * 0.10);
    float cR = voronoiCaustic(caUV1 + vec2(0.02, 0.0), uTime) * 0.65 + voronoiCaustic(caUV2, uTime * 1.2) * 0.45;
    float cG = voronoiCaustic(caUV1, uTime) * 0.65 + voronoiCaustic(caUV2 + vec2(0.015, 0.015), uTime * 1.2) * 0.45;
    float cB = voronoiCaustic(caUV1 - vec2(0.02, 0.01), uTime) * 0.65 + voronoiCaustic(caUV2 - vec2(0.018, 0.0), uTime * 1.2) * 0.45;
    vec3 causticRGB = vec3(cR, cG, cB) * sunVis * (1.0 - uNightFactor * 0.78) * causticFade;

    vec3 litFloor = floorCol * mix(vec3(0.95, 0.97, 0.94), vec3(0.14, 0.22, 0.34), uNightFactor) * (0.40 + 0.60 * sunVis);
    litFloor += uSunColor * causticRGB * 0.85;

    // Deep pelagic navy scatter (#041e3a equivalent in linear space) vs shallow reef transmission
    vec3 absorb = exp(-vec3(0.42, 0.17, 0.09) * vDepth);
    vec3 scatterCol = mix(vec3(0.009, 0.044, 0.105), vec3(0.004, 0.018, 0.046), uNightFactor);
    vec3 color = mix(scatterCol, litFloor, clamp(absorb * 0.90, vec3(0.0), vec3(0.96)));

    float expFog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    float horizonVeil = smoothstep(2900.0, 3950.0, dist);
    float fogFactor = clamp(max(expFog, horizonVeil * horizonVeil), 0.0, 1.0);
    color = mix(color, uFogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uStormScale;

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying float vCrest;
  varying float vWaveHeight;

  vec3 gerstnerWave(vec4 wave, float speedMult, vec3 p, inout vec3 tangent, inout vec3 binormal, out float crest) {
    float steepness = min(0.42, wave.z * uStormScale);
    float wavelength = wave.w;
    float k = 6.28318530718 / wavelength;
    float c = sqrt(9.8 / k) * speedMult;
    vec2 d = normalize(wave.xy);
    float f = k * (dot(d, p.xz) - c * uTime);
    float a = steepness / k;

    float cosF = cos(f);
    float sinF = sin(f);

    tangent += vec3(
      -d.x * d.x * (steepness * sinF),
      d.x * (steepness * cosF),
      -d.x * d.y * (steepness * sinF)
    );
    binormal += vec3(
      -d.x * d.y * (steepness * sinF),
      d.y * (steepness * cosF),
      -d.y * d.y * (steepness * sinF)
    );

    crest = max(0.0, sinF) * steepness;
    return vec3(
      d.x * (a * cosF),
      a * sinF,
      d.y * (a * cosF)
    );
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec3 p = worldBase.xyz;

    float dist = length(cameraPosition.xz - p.xz);
    float primaryFade = 1.0 - smoothstep(280.0, 950.0, dist);
    float chopFade = 1.0 - smoothstep(55.0, 240.0, dist);

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 disp = vec3(0.0);
    float c1, c2, c3, c4, c5, c6, c7, c8;

    // 4 primary swells synchronized with GERSTNER_WAVES for true 3D ship buoyancy
    disp += gerstnerWave(vec4(0.86, 0.51, 0.26, 52.0), 1.05, p, tangent, binormal, c1);
    disp += gerstnerWave(vec4(0.28, 0.96, 0.20, 31.0), 1.15, p, tangent, binormal, c2);
    disp += gerstnerWave(vec4(-0.68, 0.73, 0.14, 18.5), 1.25, p, tangent, binormal, c3);
    disp += gerstnerWave(vec4(0.94, -0.34, 0.10, 11.2), 1.35, p, tangent, binormal, c4);

    // 4 secondary directional cross-chop octaves for authentic sculpted 3D sea surface
    vec3 chopDisp = vec3(0.0);
    chopDisp += gerstnerWave(vec4(0.55, -0.83, 0.080, 6.4), 1.44, p, tangent, binormal, c5);
    chopDisp += gerstnerWave(vec4(-0.88, -0.47, 0.058, 3.9), 1.56, p, tangent, binormal, c6);
    chopDisp += gerstnerWave(vec4(0.24, 0.97, 0.042, 2.5), 1.66, p, tangent, binormal, c7);
    chopDisp += gerstnerWave(vec4(-0.36, -0.93, 0.030, 1.65), 1.78, p, tangent, binormal, c8);

    disp = disp * mix(0.18, 1.0, primaryFade) + chopDisp * chopFade;
    p += disp;

    vWorldPos = p;
    vWaveNormal = normalize(cross(binormal, tangent));
    vWaveHeight = disp.y;
    vCrest = clamp((c1 + c2 + c3 + c4) * 1.42 + (c5 + c6 + c7 + c8) * 0.92, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  #define MAX_ISLANDS 12

  uniform float uTime;
  uniform float uStormScale;
  uniform float uStormFactor;
  uniform float uRainIntensity;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyZenith;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uNightFactor;
  uniform vec3 uDeepTint;
  uniform vec3 uShallowTint;
  uniform vec3 uCrestTint;

  uniform vec3 uIslands[MAX_ISLANDS];
  uniform int uIslandCount;

  uniform vec2 uShipPos;
  uniform vec2 uShipFwd;
  uniform float uShipSpeedRatio;
  uniform vec2 uShipSize; // x = halfWidth, y = halfLength
  uniform float uResyncedDetail; // 0.0 = standard, 0.5 = high, 1.0 = resynced

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying float vCrest;
  varying float vWaveHeight;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.03;
      a *= 0.5;
    }
    return v;
  }

  // Cellular Voronoi bubble web for delicate organic lacy seafoam
  float foamWeb(vec2 uv) {
    vec2 n = floor(uv);
    vec2 f = fract(uv);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.36 * sin(uTime * 0.90 + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md1) {
          md2 = md1;
          md1 = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
    float edge = sqrt(md2) - sqrt(md1);
    return 1.0 - smoothstep(0.015, 0.21, edge);
  }

  // Dual-layer Voronoi sunlight caustic web used by shallow refracted seabed
  float voronoiCaustic(vec2 uv, float t) {
    vec2 n = floor(uv);
    vec2 f = fract(uv);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.42 * sin(t * 1.15 + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md1) {
          md2 = md1;
          md1 = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
    float edge = sqrt(md2) - sqrt(md1);
    return pow(clamp(1.0 - edge * 2.45, 0.0, 1.0), 3.6);
  }

  // Multi-octave domain-rotated organic fBm surface ripple height (zero linear grid stripes)
  float microFbmHeight(vec2 p, float t, float nearFade) {
    mat2 r1 = mat2(0.86, 0.51, -0.51, 0.86);
    mat2 r2 = mat2(0.36, -0.93, 0.93, 0.36);
    mat2 r3 = mat2(-0.74, 0.67, -0.67, -0.74);

    vec2 warp = vec2(
      vnoise(p * 0.24 + vec2(t * 0.16, -t * 0.11)),
      vnoise(p * 0.24 + vec2(-t * 0.13, t * 0.18) + 17.3)
    ) * 1.35;

    vec2 q = p + warp;
    float o1 = vnoise((r1 * q) * 0.45 + vec2(t * 0.32, -t * 0.19));
    float o2 = vnoise((r2 * q) * 1.08 + vec2(-t * 0.44, t * 0.28));
    float o3 = vnoise((r3 * p) * 2.35 + vec2(t * 0.58, t * 0.42));
    float o4 = vnoise((r1 * p) * 5.20 + vec2(-t * 0.72, -t * 0.54));
    float o5 = vnoise((r2 * p) * 10.6 + vec2(t * 0.92, -t * 0.78));

    return o1 * 0.42 + o2 * 0.28 + o3 * 0.16 + o4 * (0.09 * nearFade) + o5 * (0.05 * nearFade);
  }

  vec3 waterMicroNormal(vec2 p, float t, float nearFade) {
    float eps = 0.085;
    float h0 = microFbmHeight(p, t, nearFade);
    float hx = microFbmHeight(p + vec2(eps, 0.0), t, nearFade);
    float hz = microFbmHeight(p + vec2(0.0, eps), t, nearFade);
    return normalize(vec3((h0 - hx) * 2.65, 1.0, (h0 - hz) * 2.65));
  }

  // Analytical expanding concentric raindrop impact ripples across near water surface
  vec2 rainSplashRipples(vec2 p, float t) {
    vec2 g = floor(p * 1.45);
    vec2 f = fract(p * 1.45) - 0.5;
    vec2 rnd = hash22(g);
    float life = fract(t * 1.4 + rnd.x);
    vec2 center = (rnd - 0.5) * 0.55;
    vec2 diff = f - center;
    float d = length(diff);
    float radius = life * 0.45;
    float ring = sin((d - radius) * 34.0) * exp(-abs(d - radius) * 14.0) * (1.0 - life);
    vec2 dir = diff / max(d, 0.001);
    return dir * ring * smoothstep(0.05, 0.48, 0.48 - d);
  }

  float ggxD(float NdotH, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float denom = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
    return a2 / (3.14159265 * denom * denom);
  }

  // Sky reflection matching skyWeather.ts (zenith, horizon, solar/lunar Mie halo, drifting clouds)
  vec3 sampleReflectedSky(vec3 R, vec3 activeL, float lightElev) {
    float ry = clamp(R.y * 0.92 + 0.03, 0.0, 1.0);
    vec3 skyCol = mix(uSkyHorizon, uSkyZenith, pow(ry, 0.52));

    float lDot = max(dot(R, activeL), 0.0);
    float halo = pow(lDot, 9.0) * 0.24 + pow(lDot, 84.0) * 0.52;
    float disc = smoothstep(0.9970, 0.9992, lDot) * 1.15;
    vec3 glowTint = mix(uSunColor, vec3(0.76, 0.88, 1.0), uNightFactor);
    skyCol += glowTint * (halo + disc) * lightElev * (1.0 - uStormFactor * 0.74);

    if (R.y > 0.025) {
      vec2 cloudUv = R.xz / (R.y + 0.16) * 1.35 + vec2(uTime * 0.012, uTime * 0.006);
      float c = fbm(cloudUv);
      float threshold = mix(0.54, 0.30, uStormFactor);
      float density = smoothstep(threshold, threshold + 0.25, c) * smoothstep(0.025, 0.18, R.y);
      vec3 cloudCol = mix(vec3(0.96, 0.95, 0.93), vec3(0.21, 0.26, 0.34), uStormFactor);
      cloudCol = mix(cloudCol, vec3(0.09, 0.14, 0.23), uNightFactor * 0.82);
      float silver = (1.0 - smoothstep(threshold, threshold + 0.16, c)) * density;
      cloudCol += glowTint * pow(lDot, 4.0) * (0.45 + silver * 0.75) * lightElev;
      skyCol = mix(skyCol, cloudCol, density * mix(0.70, 0.92, uStormFactor));
    }

    return skyCol;
  }

  // Refracted optical seabed & Beer-Lambert deep-navy vs coastal-turquoise volume
  vec3 sampleRefractedUndersea(
    vec2 refrXZ,
    float waterDepth,
    float shallowFactor,
    float distDeepen,
    vec3 activeL,
    float lightElev,
    float dist
  ) {
    float ripplePhase = refrXZ.x * 2.25 + refrXZ.y * 1.15 + fbm(refrXZ * 0.32) * 4.0;
    float sandRipples = sin(ripplePhase) * 0.5 + 0.5;
    vec3 sandCol = mix(vec3(0.52, 0.46, 0.34), vec3(0.88, 0.81, 0.61), sandRipples * 0.7 + 0.22);

    float reefMask = smoothstep(0.45, 0.74, fbm(refrXZ * 0.062 + 3.2));
    float coralSpot = smoothstep(0.56, 0.79, fbm(refrXZ * 0.24 - 1.7));
    vec3 floorCol = mix(sandCol, vec3(0.07, 0.25, 0.19), reefMask * 0.82);
    floorCol = mix(floorCol, vec3(0.45, 0.30, 0.22), coralSpot * reefMask * 0.75);

    // Chromatic Voronoi sunlight caustics concentrated strictly in shallow coastal reefs
    float caFade = (1.0 - smoothstep(35.0, 155.0, dist)) * exp(-waterDepth * 0.18) * shallowFactor * (1.0 - uStormFactor * 0.55);
    vec2 caUV1 = refrXZ * 0.30 + vec2(uTime * 0.09, -uTime * 0.06);
    vec2 caUV2 = refrXZ * 0.50 + vec2(-uTime * 0.07, uTime * 0.10);
    float cR = voronoiCaustic(caUV1 + vec2(0.022, 0.0), uTime) * 0.65 + voronoiCaustic(caUV2, uTime * 1.2) * 0.45;
    float cG = voronoiCaustic(caUV1, uTime) * 0.65 + voronoiCaustic(caUV2 + vec2(0.015, 0.015), uTime * 1.2) * 0.45;
    float cB = voronoiCaustic(caUV1 - vec2(0.022, 0.01), uTime) * 0.65 + voronoiCaustic(caUV2 - vec2(0.018, 0.0), uTime * 1.2) * 0.45;
    vec3 caustics = vec3(cR, cG, cB) * lightElev * (1.0 - uNightFactor * 0.78) * caFade;

    vec3 litFloor = floorCol * mix(vec3(0.95, 0.97, 0.94), vec3(0.14, 0.22, 0.34), uNightFactor) * (0.40 + 0.60 * lightElev);
    litFloor += uSunColor * caustics * 0.85;

    // Beer-Lambert RGB extinction: open sea quickly becomes deep pelagic navy (#041e3a)
    vec3 transmit = exp(-vec3(0.42, 0.17, 0.095) * waterDepth);
    vec3 deepScatter = mix(uDeepTint, uDeepTint * 0.22, uNightFactor) * mix(0.62, 1.0, lightElev);
    vec3 stormSlate = vec3(0.022, 0.062, 0.105);
    deepScatter = mix(deepScatter, stormSlate, uStormFactor * 0.58);

    vec3 shallowScatter = mix(uShallowTint, uShallowTint * 0.25, uNightFactor) * mix(0.65, 1.0, lightElev);
    float coastBlend = clamp(shallowFactor * exp(-waterDepth * 0.10), 0.0, 1.0);
    vec3 volumeCol = mix(deepScatter, shallowScatter, coastBlend);
    volumeCol = mix(volumeCol, deepScatter, distDeepen * 0.72);

    return mix(volumeCol, litFloor, clamp(transmit * shallowFactor * 0.92, vec3(0.0), vec3(0.94)));
  }

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float dist = length(viewVec);
    vec3 V = viewVec / max(dist, 0.0001);

    float detailFade = 1.0 - smoothstep(48.0, 380.0, dist);
    float nearFade = 1.0 - smoothstep(14.0, 130.0, dist);
    vec3 microN = waterMicroNormal(vWorldPos.xz, uTime, nearFade);
    float microStrength = (0.58 + uStormFactor * 0.20) * detailFade;
    vec2 rainPerturb = uRainIntensity > 0.02
      ? (rainSplashRipples(vWorldPos.xz, uTime) + rainSplashRipples(vWorldPos.xz * 1.65 + 7.3, uTime * 1.28)) * (uRainIntensity * 0.34 * nearFade)
      : vec2(0.0);

    vec3 baseWaveN = normalize(vWaveNormal);
    vec3 N = normalize(baseWaveN + vec3(microN.x * microStrength + rainPerturb.x, 0.0, microN.z * microStrength + rainPerturb.y));

    // Coastal shallow proximity & true deep-pelagic vs shallow-reef water column depth
    float minShoreDist = 999.0;
    for (int i = 0; i < MAX_ISLANDS; i++) {
      if (i >= uIslandCount) break;
      vec3 isl = uIslands[i];
      float dShore = length(vWorldPos.xz - isl.xz) - isl.z * 0.96;
      minShoreDist = min(minShoreDist, dShore);
    }
    float shallowFactor = 1.0 - smoothstep(0.0, 48.0, max(0.0, minShoreDist));
    float reefDune = vnoise(vWorldPos.xz * 0.025) * 2.8 + vnoise(vWorldPos.xz * 0.08) * 1.2;
    float waterDepth = max(0.75, mix(26.0, 1.35, shallowFactor) - reefDune * shallowFactor * 0.8 + vWaveHeight * 0.45);
    float distDeepen = smoothstep(40.0, 360.0, dist) * (1.0 - shallowFactor * 0.65);

    vec3 activeL = normalize(mix(uSunDir, uMoonDir, smoothstep(0.32, 0.85, uNightFactor)));
    vec3 H = normalize(activeL + V);
    float lightElevation = smoothstep(-0.08, 0.14, activeL.y);

    // Physically based Schlick Fresnel (IOR 1.333 => F0 = 0.02)
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);

    // Refraction-distorted underwater optical color
    vec2 refrOffset = N.xz * clamp(waterDepth * 0.14, 0.12, 1.35) * (0.4 + 0.6 * nearFade);
    vec3 underseaCol = sampleRefractedUndersea(
      vWorldPos.xz + refrOffset,
      waterDepth,
      shallowFactor,
      distDeepen,
      activeL,
      lightElevation,
      dist
    );

    // Subtle directional subsurface glow strictly inside steep sunlit wave peaks (Resynced emerald scatter)
    vec3 crestEmerald = mix(uCrestTint, uCrestTint * 0.20, uNightFactor);
    vec3 sssDir = normalize(activeL + N * 0.52);
    float backScatter = pow(clamp(dot(V, -sssDir), 0.0, 1.0), 3.0) * clamp(vWaveHeight * 0.65 + 0.25, 0.0, 1.0);
    float crestHeight = smoothstep(0.10, 1.55, vWaveHeight);
    float resyncSssBoost = mix(0.84, 1.32, uResyncedDetail);
    vec3 waterTint = mix(
      underseaCol,
      crestEmerald,
      clamp((backScatter * 0.50 + crestHeight * 0.17) * resyncSssBoost * (1.0 - uStormFactor * 0.42) * (1.0 - distDeepen * 0.55), 0.0, 0.68)
    );

    // Reflected sky, drifting clouds & sun/moon halo
    vec3 R = reflect(-V, N);
    R.y = max(R.y, 0.015);
    vec3 skyReflect = sampleReflectedSky(R, activeL, lightElevation);

    // Sharp multi-lobe Cook-Torrance GGX sun glitter concentrated on wave ridges
    float NdotH = max(dot(N, H), 0.0);
    float ridgeBoost = 1.0 + smoothstep(0.12, 1.15, vWaveHeight) * mix(0.42, 0.64, uResyncedDetail);
    float ggxMicro = ggxD(NdotH, 0.026) * (0.045 + 0.042 * uResyncedDetail) * nearFade;
    float ggxSpark = ggxD(NdotH, 0.068) * (0.09 + 0.03 * uResyncedDetail);
    float ggxTight = ggxD(NdotH, 0.15) * 0.11;
    float ggxBroad = ggxD(NdotH, 0.34) * 0.065;
    vec3 specTint = mix(uSunColor, vec3(0.82, 0.92, 1.0), uNightFactor);
    vec3 rawSpec =
      specTint *
      (ggxMicro + ggxSpark + ggxTight + ggxBroad) *
      ridgeBoost *
      lightElevation *
      max(dot(N, activeL), 0.0) *
      (1.0 - uStormFactor * 0.62);
    vec3 specular = min(rawSpec / (1.0 + rawSpec * 0.52), vec3(1.38));

    // Ship Waterline Contact Collar + Speed-Dynamic Kelvin V-Wake (Demir / Yarım / Tam)
    vec2 toPixel = vWorldPos.xz - uShipPos;
    vec2 shipRight = vec2(-uShipFwd.y, uShipFwd.x);
    float signedAlong = dot(toPixel, -uShipFwd); // negative toward bow, positive toward stern
    float across = abs(dot(toPixel, shipRight));

    float halfW = max(1.8, uShipSize.x);
    float halfL = max(5.5, uShipSize.y);
    float alongNorm = signedAlong / halfL;
    // Taper hull envelope toward sharp bow (-1) and slightly toward stern (+1)
    float bowTaper = alongNorm < 0.0
      ? clamp(1.0 - pow(clamp(-alongNorm, 0.0, 1.0), 1.85) * 0.65, 0.25, 1.0)
      : clamp(1.0 - pow(clamp(alongNorm, 0.0, 1.0), 2.4) * 0.28, 0.5, 1.0);
    float acrossNorm = across / (halfW * bowTaper);
    float hullD = sqrt(alongNorm * alongNorm + acrossNorm * acrossNorm);

    float web1 = foamWeb(vWorldPos.xz * 1.15 + vec2(uTime * 0.14, -uTime * 0.10));
    float web2 = foamWeb(vWorldPos.xz * 2.35 - vec2(uTime * 0.20, uTime * 0.15));
    float foamFbm = fbm(vWorldPos.xz * 0.52 + vec2(uTime * 0.12, -uTime * 0.10));

    // Delicate lacy waterline collar hugging exact hull contact outline (always subtle even at Demir)
    float hullContactMask = smoothstep(0.76, 0.96, hullD) * (1.0 - smoothstep(1.02, 1.32, hullD));
    float hullLace = smoothstep(0.28, 0.78, web1 * 0.55 + web2 * 0.35 + foamFbm * 0.30);
    float hullCollarFoam = hullContactMask * hullLace * (0.42 + 0.32 * uShipSpeedRatio);

    float wakeFoam = 0.0;
    float speedRatio = clamp(uShipSpeedRatio, 0.0, 1.35);
    if (speedRatio > 0.05 && signedAlong > -halfL * 1.05) {
      // Dynamic wake length: ~0m at Demir, ~40m at Yarım, ~95m+ at Tam
      float wakeLen = halfL * 1.2 + 74.0 * speedRatio;
      if (signedAlong < wakeLen) {
        float tAlong = clamp((signedAlong + halfL * 0.95) / wakeLen, 0.0, 1.0);
        float kelvinSpread = halfW * 0.78 + (signedAlong + halfL * 0.85) * (0.24 + 0.08 * speedRatio);
        float armWidth = 0.75 + tAlong * (1.9 + 1.1 * speedRatio);

        float vArm = exp(-pow((across - kelvinSpread) / armWidth, 2.0));
        float vArmInner = exp(-pow((across - kelvinSpread * 0.58) / (armWidth * 0.72), 2.0)) * 0.48;
        float bowBreak = exp(-pow((signedAlong + halfL * 0.88) / 1.85, 2.0)) * exp(-pow(across / (halfW * 0.72), 2.0));
        float sternWash = exp(-pow(across / (halfW * 0.65 + tAlong * (1.8 + 1.4 * speedRatio)), 2.0)) * (1.0 - tAlong) * smoothstep(-0.2, 0.55, alongNorm);

        float wakeWeb = foamWeb(vWorldPos.xz * 1.65 - uShipFwd * uTime * (1.4 + speedRatio * 1.2)) * 0.60
                      + fbm(vWorldPos.xz * 0.95 - uShipFwd * uTime * 1.9) * 0.48;
        float wakeLace = smoothstep(0.36, 0.84, wakeWeb);
        float speedVis = smoothstep(0.05, 0.35, speedRatio);

        wakeFoam = clamp(
          (vArm * 0.85 + vArmInner + sternWash * 0.74 + bowBreak * 1.05) *
          wakeLace *
          (1.0 - tAlong * 0.88) *
          speedVis *
          (0.60 + 0.40 * clamp(speedRatio, 0.0, 1.0)),
          0.0,
          0.94
        );
      }
    }

    // Delicate lacy Voronoi/fBm foam on highest breaking crests & rich breaking coastal surf along island shores
    float lacyCrestMask = smoothstep(0.36, 0.82, web1 * 0.52 + web2 * 0.34 + foamFbm * 0.28);
    float peakSignal = vCrest + max(0.0, vWaveHeight) * 0.14 + (uStormScale - 1.0) * 0.28;
    float crestFoam = smoothstep(0.56, 0.86, peakSignal) * lacyCrestMask * 0.92;

    // Animated wind-driven moving open-sea wave foam (travelling whitecap ribbons & lacy drift streaks)
    vec2 driftUV1 = vWorldPos.xz * vec2(0.095, 0.042) + vec2(uTime * 0.26, -uTime * 0.14);
    vec2 driftUV2 = vWorldPos.xz * vec2(0.18, 0.11) - vec2(uTime * 0.34, uTime * 0.19);
    float foamBand1 = smoothstep(0.56, 0.82, fbm(driftUV1 + foamFbm * 0.38));
    float foamBand2 = smoothstep(0.58, 0.86, foamWeb(driftUV2 * 2.2) * 0.65 + fbm(driftUV2) * 0.45);
    float waveSlopeBoost = smoothstep(-0.15, 0.95, vWaveHeight) * 0.65 + 0.35;
    float movingWaveFoam = foamBand1 * foamBand2 * waveSlopeBoost * (0.28 + uStormFactor * 0.34);

    float warpedShoreDist = minShoreDist + (foamFbm - 0.5) * 3.4;
    float shoreBand = 1.0 - smoothstep(-1.5, 14.5, warpedShoreDist);
    float innerWash = 1.0 - smoothstep(-1.5, 4.8, warpedShoreDist);
    float surfWave1 = pow(max(0.0, sin(warpedShoreDist * 1.15 - uTime * 2.35)), 3.0);
    float surfWave2 = pow(max(0.0, sin(warpedShoreDist * 0.82 - uTime * 1.72 + 1.9)), 3.5) * 0.68;
    float shoreLace = smoothstep(0.26, 0.76, foamFbm * 0.45 + web1 * 0.62);
    float shoreFoam = shoreBand * (surfWave1 * 0.95 + surfWave2 + innerWash * 0.72 + 0.18) * shoreLace * 0.96;

    float foamFade = 1.0 - smoothstep(240.0, 680.0, dist);
    float totalFoam = clamp((crestFoam + movingWaveFoam + shoreFoam) * foamFade + hullCollarFoam + wakeFoam, 0.0, 0.96);

    vec3 foamLit = mix(vec3(0.96, 0.985, 1.0), vec3(0.30, 0.42, 0.56), uNightFactor);
    foamLit *= mix(0.65, 1.0, max(activeL.y, 0.26)) * (1.0 - uStormFactor * 0.14);

    vec3 surfaceCol = mix(waterTint, skyReflect, clamp(fresnel * 0.95, 0.04, 0.96)) + specular;
    surfaceCol = mix(surfaceCol, foamLit, totalFoam);

    // Subtle storm sea-spray horizon mist blending into uFogColor
    float sprayMist = smoothstep(180.0, 1600.0, dist) * uStormFactor * 0.20 * (1.0 - smoothstep(0.0, 0.18, V.y));
    surfaceCol = mix(surfaceCol, mix(uFogColor, vec3(0.75, 0.82, 0.88), 0.22), sprayMist);

    // Exponential FogExp2 + outer horizon veil so ocean dissolves seamlessly into sky horizon in all weathers
    float expFog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    float horizonVeil = smoothstep(2900.0, 3950.0, dist);
    float fogFactor = clamp(max(expFog, horizonVeil * horizonVeil), 0.0, 1.0);
    surfaceCol = mix(surfaceCol, uFogColor, fogFactor);

    // Opaque deep pelagic sea, clearer crystal water near shallow reefs & submerged ship hull; fully opaque at horizon
    float hullReveal = 1.0 - (1.0 - smoothstep(0.6, 1.45, hullD)) * 0.24;
    float baseAlpha = mix(0.92, 0.68, shallowFactor) * hullReveal;
    float alpha = mix(clamp(baseAlpha + fresnel * 0.18 + totalFoam * 0.35, 0.55, 0.99), 1.0, fogFactor);

    gl_FragColor = vec4(surfaceCol, alpha);
  }
`;

export class OceanSystem {
  public mesh: THREE.Mesh;
  public seabedMesh: THREE.Mesh;
  public material: THREE.ShaderMaterial;
  public seabedMaterial: THREE.ShaderMaterial;
  private currentSegments: number;

  constructor(segments: number) {
    this.currentSegments = segments;
    const geo = createClipmapOceanGeometry(segments);
    const seabedGeo = createClipmapOceanGeometry(Math.max(56, Math.floor(segments * 0.68)));

    const emptyIslands: THREE.Vector3[] = Array.from({ length: 12 }, () => new THREE.Vector3(9999, 9999, 1));

    this.seabedMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.00048 },
        uNightFactor: { value: 0.0 },
        uIslands: { value: emptyIslands },
        uIslandCount: { value: 0 },
      },
      vertexShader: SEABED_VERTEX_SHADER,
      fragmentShader: SEABED_FRAGMENT_SHADER,
    });

    this.seabedMesh = new THREE.Mesh(seabedGeo, this.seabedMaterial);
    this.seabedMesh.frustumCulled = false;
    this.seabedMesh.renderOrder = 0;

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uStormScale: { value: 1.0 },
        uStormFactor: { value: 0.0 },
        uRainIntensity: { value: 0.0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uSkyHorizon: { value: new THREE.Color(0x8ecae6) },
        uSkyZenith: { value: new THREE.Color(0x1d5b8c) },
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.00048 },
        uNightFactor: { value: 0.0 },
        uDeepTint: { value: new THREE.Color(0x041e3a) },
        uShallowTint: { value: new THREE.Color(0x0d6e7a) },
        uCrestTint: { value: new THREE.Color(0x105b66) },
        uIslands: { value: emptyIslands },
        uIslandCount: { value: 0 },
        uShipPos: { value: new THREE.Vector2(0, 0) },
        uShipFwd: { value: new THREE.Vector2(0, -1) },
        uShipSpeedRatio: { value: 0 },
        uShipSize: { value: new THREE.Vector2(2.6, 9.4) },
        uResyncedDetail: { value: 0.5 },
      },
      vertexShader: OCEAN_VERTEX_SHADER,
      fragmentShader: OCEAN_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 2;
  }

  public setIslands(islands: IslandCollider[], refX = 0, refZ = 0): void {
    const arr = this.material.uniforms.uIslands.value as THREE.Vector3[];
    const nearest = islands
      .slice()
      .sort(
        (a, b) =>
          Math.hypot(a.x - refX, a.z - refZ) - Math.hypot(b.x - refX, b.z - refZ)
      );
    const count = Math.min(12, nearest.length);
    for (let i = 0; i < count; i++) {
      arr[i].set(nearest[i].x, nearest[i].z, nearest[i].radius);
    }
    this.material.uniforms.uIslandCount.value = count;
    this.seabedMaterial.uniforms.uIslandCount.value = count;
  }

  public update(
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerFwdX: number,
    playerFwdZ: number,
    playerSpeedRatio: number,
    shipHalfWidth: number,
    shipHalfLength: number,
    stormScale: number,
    sunDir: THREE.Vector3,
    moonDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyHorizon: THREE.Color,
    skyZenith: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number,
    nightFactor: number,
    stormFactor = 0,
    rainIntensity = 0
  ): void {
    const snapX = Math.round(playerX / 2.0) * 2.0;
    const snapZ = Math.round(playerZ / 2.0) * 2.0;
    this.mesh.position.set(snapX, 0, snapZ);
    this.seabedMesh.position.set(snapX, 0, snapZ);

    const su = this.seabedMaterial.uniforms;
    su.uTime.value = elapsed;
    su.uSunDir.value.copy(sunDir);
    su.uMoonDir.value.copy(moonDir);
    su.uSunColor.value.copy(sunColor);
    su.uFogColor.value.copy(fogColor);
    su.uFogDensity.value = fogDensity;
    su.uNightFactor.value = nightFactor;

    const u = this.material.uniforms;
    u.uTime.value = elapsed;
    u.uStormScale.value = stormScale;
    u.uStormFactor.value = stormFactor;
    u.uRainIntensity.value = rainIntensity;
    u.uSunDir.value.copy(sunDir);
    u.uMoonDir.value.copy(moonDir);
    u.uSunColor.value.copy(sunColor);
    u.uSkyHorizon.value.copy(skyHorizon);
    u.uSkyZenith.value.copy(skyZenith);
    u.uFogColor.value.copy(fogColor);
    u.uFogDensity.value = fogDensity;
    u.uNightFactor.value = nightFactor;
    u.uShipPos.value.set(playerX, playerZ);
    u.uShipFwd.value.set(playerFwdX, playerFwdZ);
    u.uShipSpeedRatio.value = playerSpeedRatio;
    u.uShipSize.value.set(shipHalfWidth, shipHalfLength);
  }

  public setRegionColors(deepHex: number, shallowHex: number, crestHex: number): void {
    const u = this.material.uniforms;
    (u.uDeepTint.value as THREE.Color).setHex(deepHex);
    (u.uShallowTint.value as THREE.Color).setHex(shallowHex);
    (u.uCrestTint.value as THREE.Color).setHex(crestHex);
  }

  public setDetailLevel(level: OceanDetailLevel): void {
    this.material.uniforms.uResyncedDetail.value =
      level === 'resynced' ? 1.0 : level === 'high' ? 0.5 : 0.0;
  }

  public setSegments(segments: number): void {
    const nextSegs = Math.max(56, Math.floor(segments));
    if (nextSegs === this.currentSegments) return;
    this.currentSegments = nextSegs;
    const newGeo = createClipmapOceanGeometry(nextSegs);
    const newSeabedGeo = createClipmapOceanGeometry(Math.max(56, Math.floor(nextSegs * 0.68)));
    this.mesh.geometry.dispose();
    this.mesh.geometry = newGeo;
    this.seabedMesh.geometry.dispose();
    this.seabedMesh.geometry = newSeabedGeo;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.seabedMesh.geometry.dispose();
    this.seabedMaterial.dispose();
  }
}
