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

// 6 wind-driven directional Gerstner wave trains (synchronized 1:1 with OCEAN_VERTEX_SHADER)
export const GERSTNER_WAVES: WaveOctave[] = [
  { dirX: 0.86, dirZ: 0.51, steepness: 0.145, wavelength: 44.0, speed: 1.04 },
  { dirX: 0.54, dirZ: 0.84, steepness: 0.120, wavelength: 28.0, speed: 1.12 },
  { dirX: -0.32, dirZ: 0.95, steepness: 0.095, wavelength: 18.0, speed: 1.22 },
  { dirX: 0.78, dirZ: -0.62, steepness: 0.075, wavelength: 11.5, speed: 1.32 },
  { dirX: 0.94, dirZ: 0.34, steepness: 0.060, wavelength: 7.4, speed: 1.40 },
  { dirX: -0.48, dirZ: 0.88, steepness: 0.045, wavelength: 4.6, speed: 1.48 },
];

export interface WaveSample {
  dispX: number;
  height: number;
  dispZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  crest: number;
}

export interface SecondaryWakeShip {
  x: number;
  z: number;
  fwdX: number;
  fwdZ: number;
  halfWidth: number;
  halfLength: number;
  speedRatio: number;
}

export interface OceanEnvironmentParams {
  stormScale: number;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  sunColor: THREE.Color;
  skyHorizon: THREE.Color;
  skyZenith: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  nightFactor: number;
  sunsetFactor: number;
  stormFactor: number;
  rainIntensity: number;
  cloudCover: number;
  fogFactor: number;
  lightningFlash: number;
  lightningDir: THREE.Vector3;
}

export function sampleGerstnerWave(
  worldX: number,
  worldZ: number,
  time: number,
  stormScale: number
): WaveSample {
  let dx = 0;
  let y = 0;
  let dz = 0;
  let nx = 0;
  let ny = 1;
  let nz = 0;
  let crest = 0;

  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (2 * Math.PI) / w.wavelength;
    const c = Math.sqrt(9.8 / k) * w.speed;
    const steepness = Math.min(0.32, w.steepness * stormScale);
    const vSteep = steepness * 0.64;
    const horizSteep = Math.min(0.48, steepness * 1.38);
    const a = vSteep / k;
    const hAmp = horizSteep / k;
    const f = k * (w.dirX * worldX + w.dirZ * worldZ - c * time);
    const sinF = Math.sin(f);
    const cosF = Math.cos(f);

    dx += w.dirX * (hAmp * cosF);
    y += a * sinF;
    dz += w.dirZ * (hAmp * cosF);

    nx -= w.dirX * vSteep * cosF;
    ny -= horizSteep * sinF;
    nz -= w.dirZ * vSteep * cosF;
    if (sinF > 0) {
      crest += sinF * horizSteep;
    }
  }

  const invLen = 1 / Math.hypot(nx, ny, nz);
  return {
    dispX: dx,
    height: y,
    dispZ: dz,
    normalX: nx * invLen,
    normalY: ny * invLen,
    normalZ: nz * invLen,
    crest: Math.min(1.0, crest * 1.45),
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
    float baseY = -24.0 + dune;

    float minShore = 999.0;
    for (int i = 0; i < MAX_ISLANDS; i++) {
      if (i >= uIslandCount) break;
      vec3 isl = uIslands[i];
      float d = length(p.xz - isl.xz) - isl.z * 0.94;
      minShore = min(minShore, d);
    }
    float shoreRise = (1.0 - smoothstep(0.0, 56.0, max(0.0, minShore))) * 21.2;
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
  uniform vec3 uDeepTint;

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

  // Smooth organic wave-interference caustic (zero sharp Voronoi pool-grid lines)
  float simplexCaustic(vec2 uv, float t) {
    vec2 p1 = uv * 1.35 + vec2(t * 0.14, -t * 0.09);
    vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * (uv * 1.75) - vec2(t * 0.11, t * 0.13);
    float w1 = sin(p1.x + vnoise(p1 * 0.85) * 3.1) * cos(p1.y + vnoise(p1.yx * 0.9) * 2.8);
    float w2 = sin(p2.x + vnoise(p2 * 0.95) * 2.9) * cos(p2.y + vnoise(p2.yx * 0.8) * 3.2);
    return pow(clamp((w1 + w2) * 0.35 + 0.42, 0.0, 1.0), 3.4);
  }

  void main() {
    float dist = length(cameraPosition - vWorldPos);

    vec3 sandBright = vec3(0.86, 0.79, 0.59);
    vec3 sandShadow = vec3(0.49, 0.44, 0.33);
    float sandRipples = sin(vWorldPos.x * 2.2 + vWorldPos.z * 1.1 + vnoise(vWorldPos.xz * 0.25) * 3.6) * 0.5 + 0.5;
    vec3 floorCol = mix(sandShadow, sandBright, sandRipples * 0.72 + 0.22);

    float reefMask = smoothstep(0.44, 0.74, vnoise(vWorldPos.xz * 0.065 + 3.2));
    floorCol = mix(floorCol, vec3(0.05, 0.24, 0.20), reefMask * 0.75);

    vec3 activeL = normalize(mix(uSunDir, uMoonDir, smoothstep(0.32, 0.85, uNightFactor)));
    float sunVis = smoothstep(-0.08, 0.16, activeL.y);
    float causticFade = (1.0 - smoothstep(32.0, 145.0, dist)) * exp(-vDepth * 0.15);

    vec3 litFloor = floorCol * mix(vec3(0.94, 0.98, 0.95), vec3(0.10, 0.20, 0.30), uNightFactor) * (0.40 + 0.60 * sunVis);
    if (causticFade > 0.02) {
      float c = simplexCaustic(vWorldPos.xz * 0.45, uTime);
      litFloor += uSunColor * (c * 0.72 * sunVis * (1.0 - uNightFactor * 0.78) * causticFade);
    }

    vec3 absorb = exp(-vec3(0.55, 0.16, 0.09) * vDepth);
    vec3 scatterCol = mix(uDeepTint, uDeepTint * 0.24, uNightFactor);
    vec3 color = mix(scatterCol, litFloor, clamp(absorb * 0.90, vec3(0.0), vec3(0.96)));

    float expFog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    float horizonVeil = smoothstep(1450.0, 3650.0, dist);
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
    float steepness = min(0.32, wave.z * uStormScale);
    float vSteep = steepness * 0.64;
    float horizSteep = min(0.48, steepness * 1.38);
    float wavelength = wave.w;
    float k = 6.28318530718 / wavelength;
    float c = sqrt(9.8 / k) * speedMult;
    vec2 d = normalize(wave.xy);
    float f = k * (dot(d, p.xz) - c * uTime);
    float a = vSteep / k;
    float hAmp = horizSteep / k;

    float cosF = cos(f);
    float sinF = sin(f);

    tangent += vec3(
      -d.x * d.x * (horizSteep * sinF),
      d.x * (vSteep * cosF),
      -d.x * d.y * (horizSteep * sinF)
    );
    binormal += vec3(
      -d.x * d.y * (horizSteep * sinF),
      d.y * (vSteep * cosF),
      -d.y * d.y * (horizSteep * sinF)
    );

    crest = max(0.0, sinF) * horizSteep;
    return vec3(
      d.x * (hAmp * cosF),
      a * sinF,
      d.y * (hAmp * cosF)
    );
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec3 p = worldBase.xyz;

    float dist = length(cameraPosition.xz - p.xz);
    float primaryFade = 1.0 - smoothstep(260.0, 980.0, dist);
    float chopFade = 1.0 - smoothstep(65.0, 260.0, dist);

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 disp = vec3(0.0);
    float c1, c2, c3, c4, c5, c6, c7, c8;

    // 6 wind-driven directional Gerstner wave trains synchronized 1:1 with sampleGerstnerWave()
    disp += gerstnerWave(vec4(0.86, 0.51, 0.145, 44.0), 1.04, p, tangent, binormal, c1);
    disp += gerstnerWave(vec4(0.54, 0.84, 0.120, 28.0), 1.12, p, tangent, binormal, c2);
    disp += gerstnerWave(vec4(-0.32, 0.95, 0.095, 18.0), 1.22, p, tangent, binormal, c3);
    disp += gerstnerWave(vec4(0.78, -0.62, 0.075, 11.5), 1.32, p, tangent, binormal, c4);
    disp += gerstnerWave(vec4(0.94, 0.34, 0.060, 7.4), 1.40, p, tangent, binormal, c5);
    disp += gerstnerWave(vec4(-0.48, 0.88, 0.045, 4.6), 1.48, p, tangent, binormal, c6);

    // 2 close-range cross-chop octaves for crisp wind-sharpened ridges near the hull
    vec3 chopDisp = vec3(0.0);
    chopDisp += gerstnerWave(vec4(0.62, 0.78, 0.036, 3.1), 1.56, p, tangent, binormal, c7);
    chopDisp += gerstnerWave(vec4(-0.88, 0.47, 0.026, 1.9), 1.66, p, tangent, binormal, c8);

    disp = disp * mix(0.16, 1.0, primaryFade) + chopDisp * chopFade;
    p += disp;

    vWorldPos = p;
    vWaveNormal = normalize(cross(binormal, tangent));
    vWaveHeight = disp.y;
    vCrest = clamp((c1 + c2 + c3 + c4 + c5 + c6) * 1.45 + (c7 + c8) * 1.05, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  #define MAX_ISLANDS 12
  #define MAX_OTHER_SHIPS 3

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
  uniform float uSunsetFactor;
  uniform float uCloudCover;
  uniform float uFogFactor;
  uniform float uLightningFlash;
  uniform vec3 uLightningDir;

  uniform vec3 uDeepTint;
  uniform vec3 uShallowTint;
  uniform vec3 uCrestTint;
  uniform float uWaterClarity;  // 0.35 (Arctic/dense) .. 1.0 (Tropical clear)
  uniform float uColdReflect;   // 0.0 (Tropical warm) .. 1.0 (Arctic icy steel reflection)

  uniform vec3 uIslands[MAX_ISLANDS];
  uniform int uIslandCount;

  uniform vec2 uShipPos;
  uniform vec2 uShipFwd;
  uniform float uShipSpeedRatio;
  uniform vec2 uShipSize; // x = halfWidth, y = halfLength
  uniform vec4 uOtherShips[MAX_OTHER_SHIPS];     // xy = pos, zw = fwd
  uniform vec4 uOtherShipMeta[MAX_OTHER_SHIPS];  // x = halfW, y = halfL, z = speedRatio, w = active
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

  // Branchless 2D Simplex noise (zero honeycomb or rectangular grid artifacts)
  vec3 mod289_3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289_2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute3(vec3 x) { return mod289_3(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289_2(i);
    vec3 p = permute3(permute3(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  // Fast 3-octave Simplex FBM tuned for Android & Desktop GPUs
  mediump float fbm3(vec2 p) {
    mediump float v = 0.0;
    mediump float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += a * (snoise(p) * 0.5 + 0.5);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      a *= 0.48;
    }
    return v;
  }

  // Smooth organic wave-interference caustic (zero Voronoi pool-grid borders)
  mediump float simplexCaustic(vec2 uv, float t) {
    vec2 p1 = uv * 1.35 + vec2(t * 0.14, -t * 0.09);
    vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * (uv * 1.75) - vec2(t * 0.11, t * 0.13);
    mediump float w1 = sin(p1.x + snoise(p1 * 0.6) * 2.2) * cos(p1.y + snoise(p1.yx * 0.6) * 2.0);
    mediump float w2 = sin(p2.x + snoise(p2 * 0.65) * 2.1) * cos(p2.y + snoise(p2.yx * 0.6) * 2.2);
    return pow(clamp((w1 + w2) * 0.35 + 0.42, 0.0, 1.0), 3.4);
  }

  // Dual-Layer Procedural Normal Maps flowing in two crossing wind directions
  mediump float rippleHeightLayerA(vec2 p, float t, mediump float nearFade) {
    vec2 flowA = vec2(0.84, 0.54) * (t * 0.44);
    mat2 rotA = mat2(0.86, 0.51, -0.51, 0.86);
    vec2 q = rotA * p;
    mediump float h = vnoise(q * 0.52 + flowA) * 0.50
                    + vnoise(q * 1.42 + flowA * 1.45) * 0.32;
    if (nearFade > 0.01) {
      h += vnoise(q * 3.60 + flowA * 1.90) * (0.18 * nearFade);
    }
    return h;
  }

  mediump float rippleHeightLayerB(vec2 p, float t, mediump float nearFade) {
    vec2 flowB = vec2(-0.56, 0.83) * (t * 0.52);
    mat2 rotB = mat2(0.36, -0.93, 0.93, 0.36);
    vec2 q = rotB * p;
    mediump float h = vnoise(q * 0.64 + flowB) * 0.48
                    + vnoise(q * 1.78 + flowB * 1.35) * 0.34;
    if (nearFade > 0.01) {
      h += vnoise(q * 5.00 + flowB * 1.85) * (0.18 * nearFade);
    }
    return h;
  }

  vec3 blendNormalsRNM(vec3 n1, vec3 n2) {
    vec3 t = n1 + vec3(0.0, 1.0, 0.0);
    vec3 u = vec3(-n2.x, n2.y, -n2.z);
    return normalize(t * dot(t, u) - u * t.y);
  }

  vec3 dualFlowProceduralNormal(vec2 p, float t, float nearFade, float stormScale) {
    float eps = 0.08;
    float a0 = rippleHeightLayerA(p, t, nearFade);
    float ax = rippleHeightLayerA(p + vec2(eps, 0.0), t, nearFade);
    float az = rippleHeightLayerA(p + vec2(0.0, eps), t, nearFade);
    float slopeA = 2.45 * (0.9 + 0.25 * (stormScale - 1.0));
    vec3 nA = normalize(vec3((a0 - ax) * slopeA, 1.0, (a0 - az) * slopeA));

    float b0 = rippleHeightLayerB(p, t, nearFade);
    float bx = rippleHeightLayerB(p + vec2(eps, 0.0), t, nearFade);
    float bz = rippleHeightLayerB(p + vec2(0.0, eps), t, nearFade);
    float slopeB = 2.20 * (0.9 + 0.25 * (stormScale - 1.0));
    vec3 nB = normalize(vec3((b0 - bx) * slopeB, 1.0, (b0 - bz) * slopeB));

    return blendNormalsRNM(nA, nB);
  }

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

  // 1. Real-Time Synchronized Environment Reflection (matches Volumetric 3D FBM Sky Clouds)
  mediump vec3 sampleReflectedSky(mediump vec3 R, mediump vec3 activeL, mediump float dist) {
    mediump float ry = clamp(R.y * 0.94 + 0.02, 0.0, 1.0);
    mediump vec3 cleanHorizon = mix(
      uSkyHorizon,
      vec3(dot(uSkyHorizon, vec3(0.22, 0.56, 0.22)) * 0.35) + vec3(0.08, 0.30, 0.44) * 0.65,
      0.12
    );
    mediump vec3 skyCol = mix(cleanHorizon, uSkyZenith, pow(ry, mix(0.48, 0.62, uSunsetFactor)));

    // Cold steel arctic reflection shift (when sailing in Buz Denizi)
    if (uColdReflect > 0.01) {
      mediump vec3 icySteel = mix(vec3(0.32, 0.48, 0.62), vec3(0.08, 0.17, 0.27), uNightFactor);
      skyCol = mix(skyCol, icySteel, uColdReflect * 0.28);
    }

    mediump float lDot = max(dot(R, activeL), 0.0);
    mediump float sunVis = smoothstep(-0.08, 0.12, activeL.y) * (1.0 - clamp(uStormFactor * 0.80 + uFogFactor * 0.34, 0.0, 0.94));
    mediump float halo = pow(lDot, 8.0) * 0.24 + pow(lDot, 76.0) * 0.52;
    mediump float disc = smoothstep(0.9974, 0.9993, lDot) * 1.45;
    mediump vec3 glowTint = mix(uSunColor, vec3(0.78, 0.90, 1.0), uNightFactor);
    skyCol += glowTint * (halo + disc) * sunVis * smoothstep(0.0, 0.05, R.y + 0.02);

    // Synchronized volumetric parallax clouds reflected across wave facets (2-slice fast mobile reflection)
    if (R.y > 0.015 && dist < 2400.0) {
      float cloudDrift = uTime * mix(0.011, 0.036, uStormFactor);
      float perspBase = 1.0 / (R.y + 0.13);

      // High-altitude wispy cirrus reflection
      if (dist < 1100.0 && uStormFactor < 0.85) {
        vec2 cirrusUv = R.xz * (perspBase * 0.62) - vec2(cloudDrift * 0.42, -cloudDrift * 0.24);
        mediump float cirrus = snoise(cirrusUv) * 0.32 + 0.5;
        mediump float cirrusMask = smoothstep(0.58, 0.84, cirrus) * smoothstep(0.02, 0.22, R.y) * (1.0 - uStormFactor * 0.72);
        mediump vec3 cirrusCol = mix(vec3(0.95, 0.97, 1.0), glowTint * 1.15, 0.26 + uSunsetFactor * 0.52);
        cirrusCol = mix(cirrusCol, vec3(0.16, 0.23, 0.34), uNightFactor * 0.86);
        skyCol = mix(skyCol, cirrusCol, cirrusMask * 0.28);
      }

      mediump vec3 cloudBaseCol = mix(vec3(0.44, 0.53, 0.66), vec3(0.10, 0.14, 0.21), uStormFactor);
      cloudBaseCol = mix(cloudBaseCol, vec3(0.32, 0.15, 0.20), uSunsetFactor * (1.0 - uStormFactor * 0.55) * 0.65);
      cloudBaseCol = mix(cloudBaseCol, vec3(0.05, 0.08, 0.14), uNightFactor * 0.88);

      mediump vec3 cloudTopCol = mix(vec3(1.0, 0.985, 0.96), vec3(0.33, 0.39, 0.48), uStormFactor);
      mediump vec3 sunsetTop = mix(vec3(1.0, 0.46, 0.22), glowTint * 1.18, 0.55);
      cloudTopCol = mix(cloudTopCol, sunsetTop, uSunsetFactor * 0.82 * (1.0 - uStormFactor * 0.62));
      cloudTopCol = mix(cloudTopCol, vec3(0.17, 0.24, 0.35), uNightFactor * 0.86);

      mediump float silverPhase = 0.5904 / pow(max(0.12, 1.4096 - 1.28 * lDot), 1.5);
      mediump float silverStrength = clamp(silverPhase * 0.24, 0.0, 1.6) * sunVis;
      mediump float threshold = mix(0.60, 0.24, uCloudCover);
      mediump float horizonFade = smoothstep(0.015, 0.16, R.y);
      vec2 windVec = vec2(cloudDrift, cloudDrift * 0.38);

      // Slice 1 (lower underside) & Slice 2 (sunlit cumulus crown)
      vec2 uvLow = R.xz * (perspBase * 1.05) + windVec;
      mediump float cLow = fbm3(uvLow);
      mediump float dLow = smoothstep(threshold, threshold + 0.26, cLow) * horizonFade;

      mediump float dHigh = 0.0;
      mediump float cHigh = cLow;
      if (uResyncedDetail > 0.25 && dist < 1200.0) {
        vec2 uvHigh = R.xz * (perspBase * 1.55) + windVec * 1.18;
        cHigh = fbm3(uvHigh);
        dHigh = smoothstep(threshold, threshold + 0.26, cHigh) * horizonFade;
      }

      mediump float combinedDens = clamp(dLow * 0.55 + dHigh * 0.55, 0.0, 0.96);
      mediump float lightMix = clamp(0.28 + dHigh * 0.55 + (cHigh - cLow) * 1.4, 0.0, 1.0);
      mediump vec3 cloudCol = mix(cloudBaseCol, cloudTopCol, lightMix);
      cloudCol += glowTint * silverStrength * (1.0 - combinedDens * 0.72);

      if (uLightningFlash > 0.01) {
        mediump float boltGlow = pow(max(dot(R, normalize(uLightningDir)), 0.0), 4.0);
        cloudCol += vec3(0.74, 0.86, 1.0) * uLightningFlash * (0.35 + boltGlow * 1.5);
      }

      skyCol = mix(skyCol, cloudCol, combinedDens * mix(0.66, 0.92, max(uStormFactor, uCloudCover * 0.72)));
    }

    return mix(skyCol, uFogColor, clamp(uFogFactor * 0.45, 0.0, 0.65));
  }

  // Beer-Lambert depth absorption & tropical vs Arctic water volume
  vec3 sampleRefractedUndersea(
    vec2 refrXZ,
    float waterDepth,
    float shallowFactor,
    float distDeepen,
    float lightElev,
    float dist
  ) {
    vec3 sandCol = mix(vec3(0.49, 0.44, 0.33), vec3(0.86, 0.79, 0.59), sin(refrXZ.x * 2.2 + refrXZ.y * 1.1) * 0.35 + 0.55);
    vec3 floorCol = mix(sandCol, vec3(0.05, 0.24, 0.20), smoothstep(0.44, 0.74, vnoise(refrXZ * 0.065 + 3.2)) * 0.72);
    vec3 litFloor = floorCol * mix(vec3(0.94, 0.98, 0.95), vec3(0.11, 0.20, 0.30), uNightFactor) * (0.40 + 0.60 * lightElev);

    // Soft wave-interference caustics ONLY in shallow reef proximity & near camera
    if (shallowFactor > 0.02 && dist < 145.0) {
      float caFade = (1.0 - smoothstep(32.0, 145.0, dist)) * exp(-waterDepth * 0.18) * shallowFactor * uWaterClarity * (1.0 - uStormFactor * 0.55);
      float c = simplexCaustic(refrXZ * 0.45, uTime);
      litFloor += uSunColor * (c * 0.75 * lightElev * (1.0 - uNightFactor * 0.78) * caFade);
    }

    vec3 extRate = mix(vec3(0.72, 0.30, 0.18), vec3(0.46, 0.13, 0.075), uWaterClarity);
    vec3 transmit = exp(-extRate * waterDepth);

    vec3 deepScatter = mix(uDeepTint, uDeepTint * 0.24, uNightFactor) * mix(0.68, 1.0, lightElev);
    vec3 stormSlate = mix(vec3(0.010, 0.044, 0.075), uDeepTint, 0.35);
    deepScatter = mix(deepScatter, stormSlate, uStormFactor * 0.52);

    vec3 shallowScatter = mix(uShallowTint, uShallowTint * 0.26, uNightFactor) * mix(0.68, 1.0, lightElev);
    float coastBlend = clamp(shallowFactor * exp(-waterDepth * mix(0.12, 0.075, uWaterClarity)), 0.0, 1.0);
    vec3 volumeCol = mix(deepScatter, shallowScatter, coastBlend);
    volumeCol = mix(volumeCol, deepScatter, distDeepen * 0.72);

    return mix(volumeCol, litFloor, clamp(transmit * shallowFactor * uWaterClarity * 0.92, vec3(0.0), vec3(0.94)));
  }

  void evalShipWakeAndHull(
    vec2 pxXZ,
    vec2 shipPos,
    vec2 shipFwd,
    vec2 shipSize,
    float speedRatioRaw,
    float naturalFoam,
    out float hullMaskOut,
    out float collarOut,
    out float wakeOut
  ) {
    vec2 toPixel = pxXZ - shipPos;
    float maxRange = shipSize.y * 2.8 + 142.0 * clamp(speedRatioRaw, 0.0, 1.4);
    if (dot(toPixel, toPixel) > maxRange * maxRange) {
      hullMaskOut = 0.0;
      collarOut = 0.0;
      wakeOut = 0.0;
      return;
    }

    vec2 shipRight = vec2(-shipFwd.y, shipFwd.x);
    float signedAlong = dot(toPixel, -shipFwd); // negative = bow, positive = stern
    float across = abs(dot(toPixel, shipRight));

    float halfW = max(1.8, shipSize.x);
    float halfL = max(5.5, shipSize.y);
    float alongNorm = signedAlong / halfL;
    float bowTaper = alongNorm < 0.0
      ? clamp(1.0 - pow(clamp(-alongNorm, 0.0, 1.0), 1.85) * 0.68, 0.22, 1.0)
      : clamp(1.0 - pow(clamp(alongNorm, 0.0, 1.0), 2.4) * 0.28, 0.5, 1.0);
    float acrossNorm = across / (halfW * bowTaper);
    float hullD = sqrt(alongNorm * alongNorm + acrossNorm * acrossNorm);

    // Underwater hull visibility footprint
    hullMaskOut = 1.0 - smoothstep(0.65, 1.38, hullD);

    // Soft organic Simplex FBM contact foam clinging tightly to the hull waterline edge
    float hullContactMask = smoothstep(0.80, 0.97, hullD) * (1.0 - smoothstep(1.01, 1.24, hullD));
    float hullFroth = smoothstep(0.34, 0.72, naturalFoam);
    collarOut = hullContactMask * hullFroth * (0.54 + 0.42 * clamp(speedRatioRaw, 0.0, 1.2));

    float wakeFoam = 0.0;
    float speedRatio = clamp(speedRatioRaw, 0.0, 1.35);
    if (speedRatio > 0.05 && signedAlong > -halfL * 1.12) {
      float wakeLen = halfL * 1.45 + 112.0 * speedRatio;
      if (signedAlong < wakeLen) {
        float tAlong = clamp((signedAlong + halfL * 1.02) / wakeLen, 0.0, 1.0);
        float kelvinSpread = halfW * 0.74 + (signedAlong + halfL * 0.95) * (0.28 + 0.095 * speedRatio);
        float armWidth = 0.86 + tAlong * (2.75 + 1.60 * speedRatio);

        float vArm = exp(-pow((across - kelvinSpread) / armWidth, 2.0));
        float vArmInner = exp(-pow((across - kelvinSpread * 0.54) / (armWidth * 0.78), 2.0)) * 0.65;
        float bowBreak = exp(-pow((signedAlong + halfL * 0.94) / 1.95, 2.0)) * exp(-pow(across / (halfW * 0.80), 2.0));
        float bowCurl = exp(-pow((signedAlong + halfL * 0.62) / 3.4, 2.0)) * exp(-pow((across - halfW * 0.82) / 1.45, 2.0)) * 0.95;
        float sternWash = exp(-pow(across / (halfW * 0.70 + tAlong * (2.55 + 1.85 * speedRatio)), 2.0))
                        * exp(-tAlong * 1.32)
                        * smoothstep(-0.12, 0.45, alongNorm);

        // Soft wispy advected wake turbulence (zero polygonal grid borders)
        float advectNoise = snoise(pxXZ * 0.72 - shipFwd * uTime * (1.6 + speedRatio)) * 0.5 + 0.5;
        float wakeLace = smoothstep(0.28 + tAlong * 0.16, 0.74, naturalFoam * 0.70 + advectNoise * 0.38);
        float speedVis = smoothstep(0.05, 0.28, speedRatio);
        float dissipate = exp(-tAlong * 1.18) * (1.0 - smoothstep(0.76, 1.0, tAlong));

        wakeFoam = clamp(
          (vArm * 1.05 + vArmInner + sternWash * 0.95 + (bowBreak * 1.15 + bowCurl)) *
          wakeLace *
          dissipate *
          speedVis *
          (0.84 + 0.36 * clamp(speedRatio, 0.0, 1.0)),
          0.0,
          0.96
        );
      }
    }
    wakeOut = wakeFoam;
  }

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float dist = length(viewVec);
    vec3 V = viewVec / max(dist, 0.0001);

    float detailFade = 1.0 - smoothstep(48.0, 320.0, dist);
    float nearFade = 1.0 - smoothstep(16.0, 128.0, dist);

    // Distance-gated dual-layer normal maps for high Android FPS
    vec3 microN = vec3(0.0, 1.0, 0.0);
    if (detailFade > 0.01) {
      microN = dualFlowProceduralNormal(vWorldPos.xz, uTime, nearFade, uStormScale);
    }
    float microStrength = (0.62 + uStormFactor * 0.22) * detailFade;
    vec2 rainPerturb = (uRainIntensity > 0.02 && nearFade > 0.02)
      ? rainSplashRipples(vWorldPos.xz, uTime) * (uRainIntensity * 0.36 * nearFade)
      : vec2(0.0);

    vec3 baseWaveN = normalize(vWaveNormal);
    vec3 N = normalize(baseWaveN + vec3(microN.x * microStrength + rainPerturb.x, 0.0, microN.z * microStrength + rainPerturb.y));

    // Coastal shallow proximity & water depth
    float minShoreDist = 999.0;
    for (int i = 0; i < MAX_ISLANDS; i++) {
      if (i >= uIslandCount) break;
      vec3 isl = uIslands[i];
      float dShore = length(vWorldPos.xz - isl.xz) - isl.z * 0.96;
      minShoreDist = min(minShoreDist, dShore);
    }
    float shallowFactor = 1.0 - smoothstep(0.0, 52.0, max(0.0, minShoreDist));
    float reefDune = vnoise(vWorldPos.xz * 0.03) * 2.8;
    float waterDepth = max(0.75, mix(28.0, 1.35, shallowFactor) - reefDune * shallowFactor * 0.75 + vWaveHeight * 0.45);
    float distDeepen = smoothstep(42.0, 380.0, dist) * (1.0 - shallowFactor * 0.65);

    vec3 activeL = normalize(mix(uSunDir, uMoonDir, smoothstep(0.32, 0.85, uNightFactor)));
    vec3 H = normalize(activeL + V);
    float lightElevation = smoothstep(-0.08, 0.14, activeL.y);

    // Schlick Fresnel (IOR 1.333 => F0 = 0.02; slightly crispier in icy Arctic water)
    float NdotV = max(dot(N, V), 0.001);
    float f0 = mix(0.02, 0.038, uColdReflect);
    float fresnel = f0 + (1.0 - f0) * pow(1.0 - NdotV, 5.0);

    vec2 refrOffset = N.xz * clamp(waterDepth * 0.14, 0.12, 1.35) * (0.4 + 0.6 * nearFade);
    vec3 underseaCol = sampleRefractedUndersea(
      vWorldPos.xz + refrOffset,
      waterDepth,
      shallowFactor,
      distDeepen,
      lightElevation,
      dist
    );

    // Subsurface Scattering (SSS): vibrant tropical turquoise (#0077b6/#0096c7) vs cold Arctic steel-cyan crests
    vec3 crestGlowCol = mix(uCrestTint, uCrestTint * 0.22, uNightFactor);
    vec3 sssDir = normalize(activeL + N * 0.56);
    float viewThroughWave = pow(clamp(dot(V, -sssDir), 0.0, 1.0), 2.6);
    float forwardScatter = pow(clamp(dot(N, activeL) * 0.5 + 0.5, 0.0, 1.0), 2.0) * smoothstep(0.04, 1.25, vWaveHeight + vCrest * 0.45);
    float crestHeight = smoothstep(0.06, 1.40, vWaveHeight + vCrest * 0.35);
    float resyncSssBoost = mix(0.92, 1.42, uResyncedDetail) * mix(0.75, 1.15, uWaterClarity);
    float sssAmount = clamp(
      (viewThroughWave * 0.58 + forwardScatter * 0.34 + crestHeight * 0.20) *
      resyncSssBoost *
      lightElevation *
      (1.0 - uStormFactor * 0.38) *
      (1.0 - distDeepen * 0.48),
      0.0,
      0.80
    );
    vec3 waterTint = mix(underseaCol, crestGlowCol, sssAmount);

    // 1. Dynamic Environment Sky, Cloud & Sun Reflection
    vec3 R = reflect(-V, N);
    R.y = max(R.y, 0.015);
    mediump vec3 skyReflect = sampleReflectedSky(R, activeL, dist);

    // Multi-lobe Cook-Torrance GGX sun glitter across wave facets
    float NdotH = max(dot(N, H), 0.0);
    float ridgeBoost = 1.0 + smoothstep(0.10, 1.15, vWaveHeight) * mix(0.45, 0.72, uResyncedDetail);
    float ggxMicro = ggxD(NdotH, 0.022) * (0.055 + 0.048 * uResyncedDetail) * nearFade;
    float ggxSpark = ggxD(NdotH, 0.060) * (0.10 + 0.035 * uResyncedDetail);
    float ggxTight = ggxD(NdotH, 0.14) * 0.115;
    float ggxBroad = ggxD(NdotH, 0.34) * 0.062;
    vec3 specTint = mix(uSunColor, vec3(0.82, 0.92, 1.0), max(uNightFactor, uColdReflect * 0.35));
    vec3 rawSpec =
      specTint *
      (ggxMicro + ggxSpark + ggxTight + ggxBroad) *
      ridgeBoost *
      lightElevation *
      max(dot(N, activeL), 0.0) *
      (1.0 - uStormFactor * 0.62);
    vec3 specular = min(rawSpec / (1.0 + rawSpec * 0.52), vec3(1.42));

    // 2. Natural Multi-Scale Simplex + FBM Sea Foam (zero grid lines, strictly on breaking crests & hull edges)
    float foamFade = 1.0 - smoothstep(200.0, 365.0, dist);
    float totalCollarFoam = 0.0;
    float totalWakeFoam = 0.0;
    float totalHullReveal = 0.0;
    float totalFoam = 0.0;

    if (foamFade > 0.01) {
      vec2 foamWarp = vec2(
        snoise(vWorldPos.xz * 0.14 + vec2(uTime * 0.05, -uTime * 0.03)),
        snoise(vWorldPos.xz * 0.14 + vec2(5.2 - uTime * 0.04, uTime * 0.05))
      ) * 1.85;
      mediump float foamMacro = fbm3((vWorldPos.xz + foamWarp) * 0.32 + vec2(uTime * 0.09, -uTime * 0.06));
      mediump float foamMid = snoise((vWorldPos.xz + foamWarp * 0.5) * 1.15 - vec2(uTime * 0.15, uTime * 0.10)) * 0.5 + 0.5;
      mediump float foamMicro = snoise(vWorldPos.xz * 2.85 + vec2(uTime * 0.21, -uTime * 0.16)) * 0.5 + 0.5;
      mediump float naturalFoam = clamp(foamMacro * 0.54 + foamMid * 0.30 + foamMicro * 0.16, 0.0, 1.0);

      float pHullMask, pCollar, pWake;
      evalShipWakeAndHull(
        vWorldPos.xz,
        uShipPos,
        uShipFwd,
        uShipSize,
        uShipSpeedRatio,
        naturalFoam,
        pHullMask,
        pCollar,
        pWake
      );
      totalHullReveal = pHullMask;
      totalCollarFoam = pCollar;
      totalWakeFoam = pWake;

      for (int i = 0; i < MAX_OTHER_SHIPS; i++) {
        if (uOtherShipMeta[i].w > 0.5) {
          float oHullMask, oCollar, oWake;
          evalShipWakeAndHull(
            vWorldPos.xz,
            uOtherShips[i].xy,
            uOtherShips[i].zw,
            uOtherShipMeta[i].xy,
            uOtherShipMeta[i].z,
            naturalFoam,
            oHullMask,
            oCollar,
            oWake
          );
          totalHullReveal = max(totalHullReveal, oHullMask);
          totalCollarFoam = max(totalCollarFoam, oCollar * 0.9);
          totalWakeFoam = max(totalWakeFoam, oWake * 0.9);
        }
      }

      // Breaking whitecaps strictly at the thinnest highest wave crest tips (~70% less open-sea foam)
      mediump float peakSignal = vCrest * 0.96 + max(0.0, vWaveHeight) * 0.22 + (uStormScale - 1.0) * 0.26;
      mediump float crestMask = pow(smoothstep(0.82, 1.14, peakSignal), 1.45);
      mediump float crestFoam = crestMask * smoothstep(0.56, 0.84, naturalFoam + crestMask * 0.12) * 0.68;

      // Sparse wind-streaked spume wisps only on heavy storm swells
      vec2 driftUV1 = vWorldPos.xz * vec2(0.08, 0.038) + vec2(uTime * 0.24, -uTime * 0.12);
      mediump float spumePatch = smoothstep(0.78, 0.94, fbm3(driftUV1 + foamWarp * 0.18));
      mediump float windSpume = spumePatch * smoothstep(0.58, 0.84, naturalFoam) * smoothstep(0.35, 1.05, vWaveHeight) * (0.03 + uStormFactor * 0.24);

      // Soft organic surf foam washing onto island beaches
      float warpedShoreDist = minShoreDist + (foamMacro - 0.5) * 3.8;
      float shoreBand = 1.0 - smoothstep(-1.5, 11.5, warpedShoreDist);
      float innerWash = 1.0 - smoothstep(-1.5, 4.2, warpedShoreDist);
      float surfWave = pow(max(0.0, sin(warpedShoreDist * 1.10 - uTime * 2.30)), 3.0);
      mediump float shoreSoft = smoothstep(0.42, 0.80, naturalFoam);
      mediump float shoreFoam = shoreBand * (surfWave * 0.88 + innerWash * 0.66 + 0.10) * shoreSoft * 0.82;

      totalFoam = clamp((crestFoam + windSpume + shoreFoam) * foamFade + totalCollarFoam + totalWakeFoam, 0.0, 0.96);
    }

    mediump vec3 foamLit = mix(vec3(0.95, 0.985, 1.0), vec3(0.26, 0.39, 0.52), uNightFactor);
    foamLit *= mix(0.66, 1.0, max(activeL.y, 0.26)) * (1.0 - uStormFactor * 0.14);

    vec3 surfaceCol = mix(waterTint, skyReflect, clamp(fresnel * 0.94, 0.04, 0.95)) + specular;

    // 3. Underwater Hull Depth & Refraction: tint water over submerged hulls turquoise/blue & reveal refracted keel
    if (totalHullReveal > 0.01) {
      float refrShimmer = 0.5 + 0.5 * sin(vWorldPos.x * 1.45 + vWorldPos.z * 1.25 + uTime * 2.6 + microN.x * 3.8);
      vec3 hullWaterTint = mix(uDeepTint, uShallowTint, 0.58 * uWaterClarity + 0.18);
      surfaceCol = mix(surfaceCol, hullWaterTint * (0.88 + refrShimmer * 0.24), totalHullReveal * 0.36 * (1.0 - totalFoam));
    }

    surfaceCol = mix(surfaceCol, foamLit, totalFoam);

    // 5. Seamless Atmospheric Horizon Haze & FogExp2 Blend (matches SKY_FRAGMENT_SHADER horizon seamlessly)
    mediump float atmosHaze = smoothstep(420.0, 2600.0, dist) * (1.0 - smoothstep(0.0, 0.22, V.y));
    mediump float sunAzimuth = pow(max(dot(normalize(-V.xz + vec2(1e-4)), normalize(activeL.xz + vec2(1e-4))), 0.0), 3.0);
    mediump vec3 hazeTarget = mix(uFogColor, uSkyHorizon, 0.22 * (1.0 - uFogFactor));
    hazeTarget += uSunColor * (sunAzimuth * (0.06 + uSunsetFactor * 0.16) * (1.0 - uNightFactor * 0.9) * (1.0 - uStormFactor * 0.7));
    surfaceCol = mix(surfaceCol, hazeTarget, atmosHaze * clamp(0.55 + uFogFactor * 0.35 + uStormFactor * 0.22, 0.0, 0.92));

    float expFog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    float horizonVeil = smoothstep(1450.0, 3650.0, dist);
    float fogFactor = clamp(max(expFog, horizonVeil * horizonVeil), 0.0, 1.0);
    surfaceCol = mix(surfaceCol, uFogColor, fogFactor);

    // Clearer tropical refraction over submerged ship keels vs denser Arctic water
    float hullOpacity = mix(0.68, 0.38, uWaterClarity);
    float hullRevealScale = mix(1.0, hullOpacity, totalHullReveal * (1.0 - totalFoam * 0.85));
    float baseAlpha = mix(0.93, 0.66, shallowFactor * uWaterClarity) * hullRevealScale;
    float alpha = mix(clamp(baseAlpha + fresnel * 0.18 + totalFoam * 0.38, 0.36, 0.99), 1.0, fogFactor);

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
    const emptyShips: THREE.Vector4[] = Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, -1));
    const emptyShipMeta: THREE.Vector4[] = Array.from({ length: 3 }, () => new THREE.Vector4(2.5, 9.0, 0, 0));

    this.seabedMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.5).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.00048 },
        uNightFactor: { value: 0.0 },
        uDeepTint: { value: new THREE.Color(0x001b2e) },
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
        uSunsetFactor: { value: 0.0 },
        uCloudCover: { value: 0.24 },
        uFogFactor: { value: 0.0 },
        uLightningFlash: { value: 0.0 },
        uLightningDir: { value: new THREE.Vector3(0.4, 0.25, -0.85).normalize() },
        uDeepTint: { value: new THREE.Color(0x001b2e) },
        uShallowTint: { value: new THREE.Color(0x0077b6) },
        uCrestTint: { value: new THREE.Color(0x0096c7) },
        uWaterClarity: { value: 1.0 },
        uColdReflect: { value: 0.0 },
        uIslands: { value: emptyIslands },
        uIslandCount: { value: 0 },
        uShipPos: { value: new THREE.Vector2(0, 0) },
        uShipFwd: { value: new THREE.Vector2(0, -1) },
        uShipSpeedRatio: { value: 0 },
        uShipSize: { value: new THREE.Vector2(2.6, 9.4) },
        uOtherShips: { value: emptyShips },
        uOtherShipMeta: { value: emptyShipMeta },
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

  public setOtherShipWakes(ships: readonly SecondaryWakeShip[], count: number): void {
    const posArr = this.material.uniforms.uOtherShips.value as THREE.Vector4[];
    const metaArr = this.material.uniforms.uOtherShipMeta.value as THREE.Vector4[];
    const clamped = Math.min(3, Math.max(0, count));
    for (let i = 0; i < 3; i++) {
      if (i < clamped) {
        const s = ships[i];
        posArr[i].set(s.x, s.z, s.fwdX, s.fwdZ);
        metaArr[i].set(s.halfWidth, s.halfLength, s.speedRatio, 1.0);
      } else {
        metaArr[i].set(2.5, 9.0, 0, 0.0);
      }
    }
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
    env: OceanEnvironmentParams
  ): void {
    const snapX = Math.round(playerX / 2.0) * 2.0;
    const snapZ = Math.round(playerZ / 2.0) * 2.0;
    this.mesh.position.set(snapX, 0, snapZ);
    this.seabedMesh.position.set(snapX, 0, snapZ);

    const su = this.seabedMaterial.uniforms;
    su.uTime.value = elapsed;
    su.uSunDir.value.copy(env.sunDir);
    su.uMoonDir.value.copy(env.moonDir);
    su.uSunColor.value.copy(env.sunColor);
    su.uFogColor.value.copy(env.fogColor);
    su.uFogDensity.value = env.fogDensity;
    su.uNightFactor.value = env.nightFactor;

    const u = this.material.uniforms;
    u.uTime.value = elapsed;
    u.uStormScale.value = env.stormScale;
    u.uStormFactor.value = env.stormFactor;
    u.uRainIntensity.value = env.rainIntensity;
    u.uSunDir.value.copy(env.sunDir);
    u.uMoonDir.value.copy(env.moonDir);
    u.uSunColor.value.copy(env.sunColor);
    u.uSkyHorizon.value.copy(env.skyHorizon);
    u.uSkyZenith.value.copy(env.skyZenith);
    u.uFogColor.value.copy(env.fogColor);
    u.uFogDensity.value = env.fogDensity;
    u.uNightFactor.value = env.nightFactor;
    u.uSunsetFactor.value = env.sunsetFactor;
    u.uCloudCover.value = env.cloudCover;
    u.uFogFactor.value = env.fogFactor;
    u.uLightningFlash.value = env.lightningFlash;
    u.uLightningDir.value.copy(env.lightningDir);
    u.uShipPos.value.set(playerX, playerZ);
    u.uShipFwd.value.set(playerFwdX, playerFwdZ);
    u.uShipSpeedRatio.value = playerSpeedRatio;
    u.uShipSize.value.set(shipHalfWidth, shipHalfLength);
  }

  public setRegionColors(
    deepHex: number,
    shallowHex: number,
    crestHex: number,
    clarity = 1.0,
    coldReflect = 0.0
  ): void {
    const u = this.material.uniforms;
    (u.uDeepTint.value as THREE.Color).setHex(deepHex);
    (u.uShallowTint.value as THREE.Color).setHex(shallowHex);
    (u.uCrestTint.value as THREE.Color).setHex(crestHex);
    u.uWaterClarity.value = clarity;
    u.uColdReflect.value = coldReflect;
    (this.seabedMaterial.uniforms.uDeepTint.value as THREE.Color).setHex(deepHex);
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
