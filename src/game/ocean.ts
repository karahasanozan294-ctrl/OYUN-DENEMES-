import * as THREE from 'three';
import { IslandCollider } from './worldBuilder';

export interface WaveOctave {
  dirX: number;
  dirZ: number;
  steepness: number;
  wavelength: number;
  speed: number;
}

export const GERSTNER_WAVES: WaveOctave[] = [
  { dirX: 0.86, dirZ: 0.51, steepness: 0.25, wavelength: 48.0, speed: 1.05 },
  { dirX: 0.34, dirZ: 0.94, steepness: 0.19, wavelength: 29.0, speed: 1.15 },
  { dirX: -0.62, dirZ: 0.78, steepness: 0.14, wavelength: 17.5, speed: 1.25 },
  { dirX: 0.95, dirZ: -0.31, steepness: 0.10, wavelength: 10.4, speed: 1.35 },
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
  const halfSize = 780;
  const count = segments + 1;
  const positions = new Float32Array(count * count * 3);
  const indices: number[] = [];

  // Tight near-ship clipmap concentration so wave crests & wakes stay razor-smooth up close
  const warp = (u: number): number => {
    const s = Math.sign(u);
    const a = Math.abs(u);
    return s * halfSize * (0.10 * a + 0.90 * a * a * a);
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

    float dune = vnoise(p.xz * 0.022) * 4.2 + vnoise(p.xz * 0.075) * 1.6;
    float baseY = -10.8 + dune;

    float minShore = 999.0;
    for (int i = 0; i < MAX_ISLANDS; i++) {
      if (i >= uIslandCount) break;
      vec3 isl = uIslands[i];
      float d = length(p.xz - isl.xz) - isl.z * 0.94;
      minShore = min(minShore, d);
    }
    float shoreRise = (1.0 - smoothstep(0.0, 62.0, max(0.0, minShore))) * 7.9;
    p.y = min(-1.4, baseY + shoreRise);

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

    float ripplePhase = vWorldPos.x * 2.45 + vWorldPos.z * 1.3 + fbm(vWorldPos.xz * 0.35) * 4.0;
    float sandRipples = sin(ripplePhase) * 0.5 + 0.5;
    vec3 sandBright = vec3(0.90, 0.84, 0.64);
    vec3 sandShadow = vec3(0.54, 0.49, 0.36);
    vec3 sandColor = mix(sandShadow, sandBright, sandRipples * 0.72 + 0.22);

    float reefMask = smoothstep(0.45, 0.74, fbm(vWorldPos.xz * 0.062 + 3.2));
    float coralSpot = smoothstep(0.56, 0.79, fbm(vWorldPos.xz * 0.24 - 1.7));
    vec3 seagrassCol = vec3(0.09, 0.29, 0.21);
    vec3 coralCol = vec3(0.50, 0.33, 0.24);
    vec3 floorCol = mix(sandColor, seagrassCol, reefMask * 0.85);
    floorCol = mix(floorCol, coralCol, coralSpot * reefMask * 0.78);

    vec3 activeL = normalize(mix(uSunDir, uMoonDir, smoothstep(0.32, 0.85, uNightFactor)));
    float sunVis = smoothstep(-0.08, 0.16, activeL.y);
    float causticFade = (1.0 - smoothstep(45.0, 195.0, dist)) * exp(-vDepth * 0.062);

    // Chromatic RGB dispersion caustics
    vec2 caUV1 = vWorldPos.xz * 0.29 + vec2(uTime * 0.09, -uTime * 0.06);
    vec2 caUV2 = vWorldPos.xz * 0.48 + vec2(-uTime * 0.07, uTime * 0.10);
    float cR = voronoiCaustic(caUV1 + vec2(0.02, 0.0), uTime) * 0.65 + voronoiCaustic(caUV2, uTime * 1.2) * 0.48;
    float cG = voronoiCaustic(caUV1, uTime) * 0.65 + voronoiCaustic(caUV2 + vec2(0.015, 0.015), uTime * 1.2) * 0.48;
    float cB = voronoiCaustic(caUV1 - vec2(0.02, 0.01), uTime) * 0.65 + voronoiCaustic(caUV2 - vec2(0.018, 0.0), uTime * 1.2) * 0.48;
    vec3 causticRGB = vec3(cR, cG, cB) * sunVis * (1.0 - uNightFactor * 0.78) * causticFade;

    vec3 litFloor = floorCol * mix(vec3(0.95, 0.97, 0.94), vec3(0.14, 0.22, 0.34), uNightFactor) * (0.40 + 0.60 * sunVis);
    litFloor += uSunColor * causticRGB * 0.95;

    // Physical Beer-Lambert RGB light absorption across water depth
    vec3 absorb = exp(-vec3(0.28, 0.085, 0.055) * vDepth);
    vec3 scatterCol = mix(vec3(0.012, 0.24, 0.36), vec3(0.006, 0.05, 0.10), uNightFactor);
    vec3 color = mix(scatterCol, litFloor, clamp(absorb * 0.92, vec3(0.08), vec3(0.98)));

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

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
    float primaryFade = 1.0 - smoothstep(250.0, 740.0, dist);
    float chopFade = 1.0 - smoothstep(50.0, 230.0, dist);

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 disp = vec3(0.0);
    float c1, c2, c3, c4, c5, c6, c7, c8;

    disp += gerstnerWave(vec4(0.86, 0.51, 0.25, 48.0), 1.05, p, tangent, binormal, c1);
    disp += gerstnerWave(vec4(0.34, 0.94, 0.19, 29.0), 1.15, p, tangent, binormal, c2);
    disp += gerstnerWave(vec4(-0.62, 0.78, 0.14, 17.5), 1.25, p, tangent, binormal, c3);
    disp += gerstnerWave(vec4(0.95, -0.31, 0.10, 10.4), 1.35, p, tangent, binormal, c4);

    vec3 chopDisp = vec3(0.0);
    chopDisp += gerstnerWave(vec4(0.55, -0.83, 0.075, 5.8), 1.44, p, tangent, binormal, c5);
    chopDisp += gerstnerWave(vec4(-0.88, -0.47, 0.056, 3.6), 1.56, p, tangent, binormal, c6);
    chopDisp += gerstnerWave(vec4(0.24, 0.97, 0.040, 2.35), 1.66, p, tangent, binormal, c7);
    chopDisp += gerstnerWave(vec4(-0.36, -0.93, 0.028, 1.55), 1.78, p, tangent, binormal, c8);

    disp = disp * mix(0.16, 1.0, primaryFade) + chopDisp * chopFade;
    p += disp;

    vWorldPos = p;
    vWaveNormal = normalize(cross(binormal, tangent));
    vWaveHeight = disp.y;
    vCrest = clamp((c1 + c2 + c3 + c4) * 1.48 + (c5 + c6 + c7 + c8) * 0.95, 0.0, 1.0);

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
  uniform float uShipSpeed;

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

  // Sharp trochoidal ridged wavelet height for hyper-detailed real ocean micro-surface
  float ridgedWave(vec2 uv) {
    float n = vnoise(uv) * 2.0 - 1.0;
    float r = 1.0 - abs(n);
    return r * r;
  }

  // Inverted cellular Voronoi bubble web for authentic lacy breaking seafoam
  float foamWeb(vec2 uv) {
    vec2 n = floor(uv);
    vec2 f = fract(uv);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.38 * sin(uTime * 0.85 + 6.2831 * o);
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
    return 1.0 - smoothstep(0.02, 0.24, edge);
  }

  // Dual-layer Voronoi sunlight caustic web used by refracted underwater shading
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

  // 5-octave domain-rotated sharp ridged capillary ripple normal field
  float microHeight(vec2 p, float t, float nearFade) {
    mat2 r1 = mat2(0.86, 0.51, -0.51, 0.86);
    mat2 r2 = mat2(0.42, -0.91, 0.91, 0.42);
    mat2 r3 = mat2(-0.71, 0.70, -0.70, -0.71);
    mat2 r4 = mat2(0.28, 0.96, -0.96, 0.28);

    vec2 uv1 = (r1 * p) * 0.54 + vec2(t * 0.34, -t * 0.21);
    vec2 uv2 = (r2 * p) * 1.28 + vec2(-t * 0.48, t * 0.32);
    vec2 uv3 = (r3 * p) * 2.75 + vec2(t * 0.66, t * 0.44);
    vec2 uv4 = (r4 * p) * 5.60 + vec2(-t * 0.82, -t * 0.64);
    vec2 uv5 = p * 10.8 + vec2(t * 0.95, -t * 0.88);

    float h =
      ridgedWave(uv1) * 0.40 +
      ridgedWave(uv2) * 0.27 +
      ridgedWave(uv3) * 0.17 +
      ridgedWave(uv4) * (0.11 * nearFade) +
      vnoise(uv5) * (0.065 * nearFade);

    // Subtle directional wind-driven cross chop ripples
    float crossRip = sin(dot(p, vec2(0.86, 0.51)) * 2.9 - t * 2.6 + vnoise(uv1) * 2.2) * 0.032;
    return h + crossRip;
  }

  vec3 waterMicroNormal(vec2 p, float t, float nearFade) {
    float eps = 0.055;
    float h0 = microHeight(p, t, nearFade);
    float hx = microHeight(p + vec2(eps, 0.0), t, nearFade);
    float hz = microHeight(p + vec2(0.0, eps), t, nearFade);
    return normalize(vec3((h0 - hx) * 2.85, 1.0, (h0 - hz) * 2.85));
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
    return dir * ring * smoothstep(0.48, 0.05, d);
  }

  float ggxD(float NdotH, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float denom = (NdotH * NdotH) * (a2 - 1.0) + 1.0;
    return a2 / (3.14159265 * denom * denom);
  }

  // Sky reflection matching skyWeather.ts (zenith, horizon, solar/lunar Mie halo, drifting rim-lit clouds)
  vec3 sampleReflectedSky(vec3 R, vec3 activeL, float lightElev) {
    float ry = clamp(R.y * 0.92 + 0.03, 0.0, 1.0);
    vec3 skyCol = mix(uSkyHorizon, uSkyZenith, pow(ry, 0.54));

    float lDot = max(dot(R, activeL), 0.0);
    float halo = pow(lDot, 8.0) * 0.22 + pow(lDot, 76.0) * 0.45;
    float disc = smoothstep(0.9972, 0.9992, lDot) * 1.10;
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

  // Refracted optical seabed & underwater volume shading with Beer-Lambert RGB extinction
  vec3 sampleRefractedUndersea(
    vec2 refrXZ,
    float waterDepth,
    vec3 activeL,
    float lightElev,
    float dist
  ) {
    float ripplePhase = refrXZ.x * 2.45 + refrXZ.y * 1.3 + fbm(refrXZ * 0.35) * 4.0;
    float sandRipples = sin(ripplePhase) * 0.5 + 0.5;
    vec3 sandCol = mix(vec3(0.55, 0.50, 0.36), vec3(0.90, 0.83, 0.62), sandRipples * 0.7 + 0.22);

    float reefMask = smoothstep(0.45, 0.74, fbm(refrXZ * 0.062 + 3.2));
    float coralSpot = smoothstep(0.56, 0.79, fbm(refrXZ * 0.24 - 1.7));
    vec3 floorCol = mix(sandCol, vec3(0.09, 0.30, 0.22), reefMask * 0.82);
    floorCol = mix(floorCol, vec3(0.48, 0.32, 0.23), coralSpot * reefMask * 0.75);

    // Chromatic Voronoi sunlight caustics distorted by wave refraction
    float caFade = (1.0 - smoothstep(38.0, 175.0, dist)) * exp(-waterDepth * 0.085) * (1.0 - uStormFactor * 0.55);
    vec2 caUV1 = refrXZ * 0.30 + vec2(uTime * 0.09, -uTime * 0.06);
    vec2 caUV2 = refrXZ * 0.50 + vec2(-uTime * 0.07, uTime * 0.10);
    float cR = voronoiCaustic(caUV1 + vec2(0.022, 0.0), uTime) * 0.65 + voronoiCaustic(caUV2, uTime * 1.2) * 0.45;
    float cG = voronoiCaustic(caUV1, uTime) * 0.65 + voronoiCaustic(caUV2 + vec2(0.015, 0.015), uTime * 1.2) * 0.45;
    float cB = voronoiCaustic(caUV1 - vec2(0.022, 0.01), uTime) * 0.65 + voronoiCaustic(caUV2 - vec2(0.018, 0.0), uTime * 1.2) * 0.45;
    vec3 caustics = vec3(cR, cG, cB) * lightElev * (1.0 - uNightFactor * 0.78) * caFade;

    vec3 litFloor = floorCol * mix(vec3(0.95, 0.97, 0.94), vec3(0.14, 0.22, 0.34), uNightFactor) * (0.42 + 0.58 * lightElev);
    litFloor += uSunColor * caustics * 0.92;

    // Beer-Lambert RGB extinction: red absorbs rapidly, turquoise lingers, sapphire dominates deep water
    vec3 transmit = exp(-vec3(0.32, 0.095, 0.058) * waterDepth);
    vec3 deepScatter = mix(uDeepTint, uDeepTint * 0.24, uNightFactor);
    vec3 stormSlate = vec3(0.032, 0.088, 0.125);
    deepScatter = mix(deepScatter, stormSlate, uStormFactor * 0.62);
    vec3 shallowScatter = mix(uShallowTint, uShallowTint * 0.26, uNightFactor);
    float shallowMix = exp(-waterDepth * 0.22);
    vec3 volumeCol = mix(deepScatter, shallowScatter, clamp(shallowMix, 0.0, 1.0));

    return mix(volumeCol, litFloor, clamp(transmit * 0.90, vec3(0.0), vec3(0.95)));
  }

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float dist = length(viewVec);
    vec3 V = viewVec / max(dist, 0.0001);

    float detailFade = 1.0 - smoothstep(42.0, 340.0, dist);
    float nearFade = 1.0 - smoothstep(14.0, 130.0, dist);
    vec3 microN = waterMicroNormal(vWorldPos.xz, uTime, nearFade);
    float microStrength = (0.56 + uStormFactor * 0.18) * detailFade;
    vec2 rainPerturb = uRainIntensity > 0.02
      ? (rainSplashRipples(vWorldPos.xz, uTime) + rainSplashRipples(vWorldPos.xz * 1.65 + 7.3, uTime * 1.28)) * (uRainIntensity * 0.34 * nearFade)
      : vec2(0.0);
    vec3 N = normalize(vWaveNormal + vec3(microN.x * microStrength + rainPerturb.x, 0.0, microN.z * microStrength + rainPerturb.y));

    // Coastal shallow proximity & estimated optical water column depth
    float minShoreDist = 999.0;
    for (int i = 0; i < MAX_ISLANDS; i++) {
      if (i >= uIslandCount) break;
      vec3 isl = uIslands[i];
      float dShore = length(vWorldPos.xz - isl.xz) - isl.z * 0.96;
      minShoreDist = min(minShoreDist, dShore);
    }
    float shallowFactor = 1.0 - smoothstep(0.0, 48.0, max(0.0, minShoreDist));
    float reefDune = vnoise(vWorldPos.xz * 0.022) * 3.8 + vnoise(vWorldPos.xz * 0.075) * 1.4;
    float waterDepth = max(0.8, 10.6 - reefDune - shallowFactor * 7.8 + vWaveHeight * 0.5);

    vec3 activeL = normalize(mix(uSunDir, uMoonDir, smoothstep(0.32, 0.85, uNightFactor)));
    vec3 H = normalize(activeL + V);
    float lightElevation = smoothstep(-0.08, 0.14, activeL.y);

    // Physically based Schlick Fresnel (IOR 1.333 => F0 = 0.02)
    float NdotV = max(dot(N, V), 0.001);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.6);

    // True refraction-distorted underwater color with wave-driven bending
    vec2 refrOffset = N.xz * clamp(waterDepth * 0.18, 0.15, 1.45) * (0.4 + 0.6 * nearFade);
    vec3 underseaCol = sampleRefractedUndersea(vWorldPos.xz + refrOffset, waterDepth, activeL, lightElevation, dist);

    // Subsurface glow shining through backlit wave crests (tinted per sea region)
    vec3 crestEmerald = mix(uCrestTint, uCrestTint * 0.22, uNightFactor);
    vec3 sssDir = normalize(activeL + N * 0.58);
    float backScatter = pow(clamp(dot(V, -sssDir), 0.0, 1.0), 2.6) * (0.30 + 0.70 * clamp(vWaveHeight * 0.65 + 0.42, 0.0, 1.0));
    float crestHeight = smoothstep(-0.18, 1.45, vWaveHeight);
    vec3 waterTint = mix(underseaCol, crestEmerald, clamp((backScatter * 0.62 + crestHeight * 0.24) * (1.0 - uStormFactor * 0.42), 0.0, 0.78));

    // Reflected sky, drifting clouds & sun/moon halo
    vec3 R = reflect(-V, N);
    R.y = max(R.y, 0.018);
    vec3 skyReflect = sampleReflectedSky(R, activeL, lightElevation);

    // Quad-scale Cook-Torrance GGX sun glitter path (controlled HDR knee so bloom never blows out)
    float NdotH = max(dot(N, H), 0.0);
    float ggxMicro = ggxD(NdotH, 0.045) * 0.08 * nearFade;
    float ggxSpark = ggxD(NdotH, 0.095) * 0.09;
    float ggxTight = ggxD(NdotH, 0.18) * 0.10;
    float ggxBroad = ggxD(NdotH, 0.36) * 0.08;
    vec3 specTint = mix(uSunColor, vec3(0.82, 0.92, 1.0), uNightFactor);
    vec3 rawSpec =
      specTint *
      (ggxMicro + ggxSpark + ggxTight + ggxBroad) *
      lightElevation *
      max(dot(N, activeL), 0.0) *
      (1.0 - uStormFactor * 0.62);
    vec3 specular = min(rawSpec / (1.0 + rawSpec * 0.58), vec3(1.10));

    // Detailed Kelvin V-Wake, Transverse Rooster-Tail & Hull Contact Collar Foam
    float wakeFoam = 0.0;
    float subBubble = 0.0;
    vec2 toPixel = vWorldPos.xz - uShipPos;
    vec2 shipRight = vec2(-uShipFwd.y, uShipFwd.x);
    float along = dot(toPixel, -uShipFwd);
    float across = abs(dot(toPixel, shipRight));

    // Subtle waterline foam collar embracing hull even when idling or drifting slowly
    float hullCollar = exp(-pow(along / 9.2, 2.0)) * exp(-pow(across / 3.4, 2.0));
    float hullEdgeRing = smoothstep(0.18, 0.52, hullCollar) * (1.0 - smoothstep(0.62, 0.98, hullCollar));
    float hullFoamWeb = foamWeb(vWorldPos.xz * 1.4 - uTime * 0.25);
    float idleFoam = hullEdgeRing * (0.35 + hullFoamWeb * 0.55) * 0.65;

    if (uShipSpeed > 0.9 && along > -10.5 && along < 86.0) {
      float tAlong = clamp((along + 10.5) / 96.5, 0.0, 1.0);
      float kelvinLine = 2.1 + (along + 8.5) * 0.30;
      float vArm = exp(-pow((across - kelvinLine) / (1.05 + tAlong * 2.7), 2.0));
      float vArm2 = exp(-pow((across - kelvinLine * 0.64) / (0.9 + tAlong * 2.1), 2.0)) * 0.55;
      float transverse = (sin(along * 1.55 - uTime * 5.2) * 0.5 + 0.5) * exp(-pow(across / (kelvinLine * 0.85), 2.0)) * (1.0 - tAlong) * 0.42;
      float sternTrail = exp(-pow(across / (2.0 + tAlong * 2.8), 2.0)) * (1.0 - tAlong);
      float bowWave = exp(-pow((along + 8.5) / 2.5, 2.0)) * exp(-pow(across / 3.1, 2.0));
      float wakeWeb = foamWeb(vWorldPos.xz * 1.35 - uShipFwd * uTime * 1.8) * 0.62 + fbm(vWorldPos.xz * 0.9 - uShipFwd * uTime * 2.2) * 0.52;
      float speedNorm = clamp(uShipSpeed / 17.5, 0.0, 1.0);
      wakeFoam = clamp(
        (vArm * 0.88 + vArm2 + transverse + sternTrail * 0.72 + bowWave * 1.05) *
        smoothstep(0.32, 0.84, wakeWeb) *
        (1.0 - tAlong * 0.84) *
        speedNorm,
        0.0,
        0.96
      );
      subBubble = clamp((vArm * 0.48 + sternTrail * 0.78 + bowWave * 0.68) * (1.0 - tAlong * 0.78) * speedNorm, 0.0, 0.80);
    }

    // Multi-Scale Cellular Bubble Foam Web on Breaking Whitecaps & Wind Streaks
    vec2 windUV = vec2(vWorldPos.x * 0.86 + vWorldPos.z * 0.51, -vWorldPos.x * 0.51 + vWorldPos.z * 0.86);
    float windStreak = fbm(vec2(windUV.x * 0.22 - uTime * 0.26, windUV.y * 0.82 + uTime * 0.09));
    float web1 = foamWeb(vWorldPos.xz * 0.85 + vec2(uTime * 0.14, -uTime * 0.10));
    float web2 = foamWeb(vWorldPos.xz * 1.95 - vec2(uTime * 0.19, uTime * 0.14));
    float foamFbm = fbm(vWorldPos.xz * 0.45 + vec2(uTime * 0.15, -uTime * 0.12));
    float lacy = smoothstep(0.40, 0.84, web1 * 0.48 + web2 * 0.34 + foamFbm * 0.38 + windStreak * 0.22);

    float crestRidge = smoothstep(0.58, 0.88, vCrest + (uStormScale - 1.0) * 0.34);
    float crestFoam = smoothstep(0.38, 0.82, vCrest + (uStormScale - 1.0) * 0.34) * lacy + crestRidge * (0.45 + web2 * 0.45);
    float windVein = smoothstep(0.68, 0.86, windStreak) * (0.24 + (uStormScale - 1.0) * 0.46) * (0.4 + web1 * 0.6);
    float crestBubble = smoothstep(0.26, 0.66, vCrest + (uStormScale - 1.0) * 0.26) * (0.45 + foamFbm * 0.45);

    // Animated rolling coastal surf lines with lacy cellular edges
    float shoreBand = 1.0 - smoothstep(0.0, 14.0, max(0.0, minShoreDist));
    float surfWave1 = pow(max(0.0, sin(minShoreDist * 1.25 - uTime * 2.55)), 3.2);
    float surfWave2 = pow(max(0.0, sin(minShoreDist * 0.90 - uTime * 1.85 + 1.8)), 3.6) * 0.65;
    float shoreFoam = shoreBand * (surfWave1 + surfWave2 + 0.28) * smoothstep(0.30, 0.78, foamFbm * 0.55 + web1 * 0.55);

    float foamFade = 1.0 - smoothstep(180.0, 520.0, dist);
    float totalFoam = clamp((crestFoam * 0.92 + windVein * 0.44 + shoreFoam * 0.98) * foamFade + wakeFoam + idleFoam, 0.0, 0.97);

    // Aerated turquoise-mint underwater bubble clouds underneath crests & wakes
    vec3 aeratedTint = mix(vec3(0.20, 0.78, 0.75), vec3(0.08, 0.25, 0.32), uNightFactor);
    waterTint = mix(waterTint, aeratedTint, clamp((crestBubble * 0.48 + subBubble * 0.68) * foamFade, 0.0, 0.76));

    vec3 foamLit = mix(vec3(0.96, 0.985, 1.0), vec3(0.32, 0.44, 0.58), uNightFactor);
    foamLit *= mix(0.68, 1.0, max(activeL.y, 0.28)) * (1.0 - uStormFactor * 0.14);

    vec3 surfaceCol = mix(waterTint, skyReflect, clamp(fresnel * 0.94, 0.05, 0.96)) + specular;
    surfaceCol = mix(surfaceCol, foamLit, totalFoam);

    // Subtle sea-spray horizon mist in storms
    float sprayMist = smoothstep(80.0, 420.0, dist) * uStormFactor * 0.22 * (1.0 - smoothstep(0.0, 0.18, V.y));
    surfaceCol = mix(surfaceCol, mix(uFogColor, vec3(0.75, 0.82, 0.88), 0.28), sprayMist);

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    surfaceCol = mix(surfaceCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

    // Mostly opaque optically rich surface (zero murky double-blend), while revealing submerged ship hulls near camera!
    float shipProx = exp(-pow(along / 12.0, 2.0)) * exp(-pow(across / 6.5, 2.0));
    float hullReveal = (1.0 - shipProx * 0.28);
    float baseAlpha = mix(0.84, 0.66, shallowFactor) * hullReveal;
    float alpha = clamp(baseAlpha + fresnel * 0.22 + totalFoam * 0.35 + fogFactor * 0.45, 0.48, 0.99);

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
        uFogColor: { value: new THREE.Color(0x9bc4d9) },
        uFogDensity: { value: 0.00105 },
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
        uFogColor: { value: new THREE.Color(0x9bc4d9) },
        uFogDensity: { value: 0.00105 },
        uNightFactor: { value: 0.0 },
        uDeepTint: { value: new THREE.Color(0x02294d) },
        uShallowTint: { value: new THREE.Color(0x099499) },
        uCrestTint: { value: new THREE.Color(0x08b8a8) },
        uIslands: { value: emptyIslands },
        uIslandCount: { value: 0 },
        uShipPos: { value: new THREE.Vector2(0, 0) },
        uShipFwd: { value: new THREE.Vector2(0, -1) },
        uShipSpeed: { value: 0 },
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
    playerSpeed: number,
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
    u.uShipSpeed.value = playerSpeed;
  }

  public setRegionColors(deepHex: number, shallowHex: number, crestHex: number): void {
    const u = this.material.uniforms;
    (u.uDeepTint.value as THREE.Color).setHex(deepHex);
    (u.uShallowTint.value as THREE.Color).setHex(shallowHex);
    (u.uCrestTint.value as THREE.Color).setHex(crestHex);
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
