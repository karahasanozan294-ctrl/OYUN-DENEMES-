import * as THREE from 'three';
import { WeatherType } from './shipsData';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uCamDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uLightningDir;
  uniform float uNightFactor;
  uniform float uSunsetFactor;
  uniform float uStormFactor;
  uniform float uCloudCover;
  uniform float uFogFactor;
  uniform vec3 uFogColor;
  uniform float uLightningFlash;
  uniform float uTime;

  varying vec3 vWorldDir;

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Branchless 2D Simplex noise for isotropic, grid-free organic volumetric clouds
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

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Domain-warped 4-octave Simplex FBM for billowing volumetric cumulus formations
  float fbmClouds(vec2 p) {
    float v = 0.0;
    float a = 0.50;
    mat2 m = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * (snoise(p) * 0.5 + 0.5);
      p = m * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.48;
    }
    return v;
  }

  // Smooth circular pinpoint stars using fast dome projection (no atan/asin overhead)
  float starLayer(vec2 uv, float scale, float density) {
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    vec2 rnd = hash22(id);
    if (rnd.x < density) return 0.0;
    vec2 offs = (rnd - 0.5) * 0.65;
    float d = length(gv - offs);
    float size = mix(0.015, 0.062, rnd.y);
    float core = 1.0 - smoothstep(0.0, size, d);
    float twinkle = 0.74 + 0.26 * sin(uTime * 2.3 + rnd.x * 40.0);
    return core * core * twinkle;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    vec3 sunN = normalize(uSunDir);
    vec3 camN = normalize(uCamDir);
    float y = clamp(dir.y, 0.0, 1.0);

    // 1. Rayleigh & Mie Atmospheric Scattering Sky Gradient
    float rayleighCurve = pow(y, mix(0.46, 0.62, uSunsetFactor));
    vec3 col = mix(uHorizonColor, uZenithColor, rayleighCurve);

    // Solar azimuth golden-hour horizon scatter band
    float sunDot = max(dot(dir, sunN), 0.0);
    float horizonMask = pow(1.0 - y, 3.2) * smoothstep(0.0, 0.08, y);
    vec2 dirXZ = normalize(dir.xz + vec2(1e-4));
    vec2 sunXZ = normalize(sunN.xz + vec2(1e-4));
    float solarAzimuth = pow(max(dot(dirXZ, sunXZ), 0.0), 2.5);
    col += uSunGlowColor * (horizonMask * solarAzimuth * (0.22 + uSunsetFactor * 0.56) * (1.0 - uNightFactor * 0.90) * (1.0 - uStormFactor * 0.72));

    // Henyey-Greenstein Mie forward phase aureole + crisp solar disc
    float g = 0.76;
    float miePhase = (1.0 - g * g) / pow(max(0.08, 1.0 + g * g - 2.0 * g * sunDot), 1.5) * 0.055;
    float sunHalo = pow(sunDot, 7.0) * 0.34 + pow(sunDot, 68.0) * 0.72 + miePhase;
    float sunDisc = smoothstep(0.9982, 0.9994, sunDot);
    float sunVis = smoothstep(-0.08, 0.11, sunN.y) * (1.0 - clamp(uStormFactor * 0.82 + uFogFactor * 0.36, 0.0, 0.95));
    col += uSunGlowColor * (sunHalo + sunDisc * 2.5) * sunVis * smoothstep(0.0, 0.055, y);

    // 2. Night Sky: Pinpoint Circular Stars & Moon
    if (uNightFactor > 0.02 && dir.y > 0.01) {
      vec2 starUv = dir.xz / (dir.y + 0.55);
      float s1 = starLayer(starUv, 130.0, 0.962);
      float s2 = starLayer(starUv + 0.37, 210.0, 0.974) * 0.62;
      float horizonFade = smoothstep(0.03, 0.25, dir.y);
      vec3 starCol = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.93, 0.82), hash21(floor(starUv * 130.0)));
      float clearSky = clamp(1.0 - uCloudCover * 0.88 - uFogFactor * 0.5, 0.0, 1.0);
      col += starCol * (s1 + s2) * uNightFactor * horizonFade * clearSky;

      float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
      float moonDisc = smoothstep(0.9986, 0.9994, moonDot);
      float moonHalo = pow(moonDot, 36.0) * 0.34 + pow(moonDot, 8.0) * 0.08;
      col += vec3(0.82, 0.90, 1.0) * (moonDisc * 1.55 + moonHalo) * uNightFactor * (1.0 - uStormFactor * 0.82);
    }

    // 3. Volumetric 3D Multi-Slice FBM Clouds (5 parallax slices + Beer-Lambert self-shadowing + Silver Lining)
    float cloudOcclude = 0.0;
    if (dir.y > 0.012) {
      float cloudDrift = uTime * mix(0.011, 0.036, uStormFactor);
      float cloudMorph = uTime * 0.014;
      // Curved-earth atmospheric perspective prevents horizon pinching
      float perspBase = 1.0 / (dir.y + 0.13);

      // High-altitude wispy cirrus veil above the volumetric deck
      if (uStormFactor < 0.85) {
        vec2 cirrusUv = dir.xz * (perspBase * 0.62) - vec2(cloudDrift * 0.42, -cloudDrift * 0.24);
        float cirrus = snoise(cirrusUv) * 0.32 + snoise(cirrusUv * 2.3 + vec2(3.1, -1.7)) * 0.18 + 0.5;
        float cirrusMask = smoothstep(0.58, 0.84, cirrus) * smoothstep(0.02, 0.22, dir.y) * (1.0 - uStormFactor * 0.72);
        vec3 cirrusCol = mix(vec3(0.95, 0.97, 1.0), uSunGlowColor * 1.15, 0.26 + uSunsetFactor * 0.52);
        cirrusCol = mix(cirrusCol, vec3(0.16, 0.23, 0.34), uNightFactor * 0.86);
        col = mix(col, cirrusCol, cirrusMask * 0.28);
      }

      // 3D volumetric cloud slab palette (dark moody undersides, sunlit gold/crimson tops & silver rims)
      vec3 cloudBaseCol = mix(vec3(0.44, 0.53, 0.66), vec3(0.10, 0.14, 0.21), uStormFactor);
      cloudBaseCol = mix(cloudBaseCol, vec3(0.32, 0.15, 0.20), uSunsetFactor * (1.0 - uStormFactor * 0.55) * 0.65);
      cloudBaseCol = mix(cloudBaseCol, vec3(0.05, 0.08, 0.14), uNightFactor * 0.88);

      vec3 cloudTopCol = mix(vec3(1.0, 0.985, 0.96), vec3(0.33, 0.39, 0.48), uStormFactor);
      vec3 sunsetTop = mix(vec3(1.0, 0.46, 0.22), uSunGlowColor * 1.18, 0.55);
      cloudTopCol = mix(cloudTopCol, sunsetTop, uSunsetFactor * 0.82 * (1.0 - uStormFactor * 0.62));
      cloudTopCol = mix(cloudTopCol, vec3(0.17, 0.24, 0.35), uNightFactor * 0.86);

      // Henyey-Greenstein forward scattering phase for silver-lining rims near the sun
      float hgG = 0.64;
      float silverPhase = (1.0 - hgG * hgG) / pow(max(0.12, 1.0 + hgG * hgG - 2.0 * hgG * sunDot), 1.5);
      float silverStrength = clamp(silverPhase * 0.28, 0.0, 2.1) * sunVis;

      vec2 windVec = vec2(cloudDrift, cloudDrift * 0.38);
      vec2 sunProj = normalize(vec2(sunN.x, sunN.z) + vec2(0.001, 0.001));
      float coverageThreshold = mix(0.60, 0.24, uCloudCover);
      float horizonFade = smoothstep(0.012, 0.15, dir.y);

      vec3 accumCloud = vec3(0.0);
      float transmittance = 1.0;

      // 5 volumetric altitude slices (front-to-back from bottom base h=0.10 to cumulus dome h=0.90)
      for (int i = 0; i < 5; i++) {
        if (transmittance < 0.03) break;
        float h = (float(i) + 0.5) * 0.2; // 0.1, 0.3, 0.5, 0.7, 0.9
        float slabScale = mix(0.95, 1.72, h);
        vec2 sampleUV = dir.xz * (perspBase * slabScale) + windVec * (1.0 + h * 0.22);

        // Domain-warped FBM for evolving organic cloud billows
        vec2 warp = vec2(
          snoise(sampleUV * 0.45 + vec2(cloudMorph, -cloudMorph * 0.6)),
          snoise(sampleUV * 0.45 + vec2(4.2 - cloudMorph * 0.5, cloudMorph))
        ) * 0.24;

        float macro = fbmClouds(sampleUV + warp);
        // Flat base + cauliflower puffy upper lobes
        float verticalEnv = smoothstep(0.0, 0.24, h) * (1.0 - smoothstep(0.45, 1.02, h * (0.76 + 0.42 * macro)));
        float detailErode = (snoise(sampleUV * 3.1 - vec2(cloudMorph * 1.4, 0.0)) * 0.5 + 0.5) * 0.16;
        float rawDens = macro * (0.62 + 0.58 * verticalEnv) - detailErode * (1.0 - h * 0.35);
        float sliceDens = smoothstep(coverageThreshold, coverageThreshold + 0.26, rawDens) * horizonFade;

        if (sliceDens > 0.008) {
          // 1-tap directional optical depth toward sun for 3D self-shadowing
          float sunProbe = fbmClouds(sampleUV + warp + sunProj * (0.14 + 0.08 * h));
          float selfShadow = clamp((rawDens - sunProbe) * 2.8 + 0.46, 0.0, 1.0);
          float verticalLight = mix(0.22, 1.0, h * 0.75 + selfShadow * 0.38);
          float powder = 1.0 - exp(-sliceDens * 2.4);
          float lightMix = clamp(verticalLight * (0.58 + 0.42 * powder), 0.0, 1.0);

          vec3 sliceCol = mix(cloudBaseCol, cloudTopCol, lightMix);

          // Silver lining along translucent cloud fringes facing the sun
          float rimMask = (1.0 - sliceDens * 0.78) * smoothstep(0.15, 0.95, h + 0.25);
          sliceCol += uSunGlowColor * (silverStrength * rimMask * (0.45 + 0.55 * (1.0 - uSunsetFactor * 0.25)));

          if (uLightningFlash > 0.005) {
            float boltGlow = pow(max(dot(dir, normalize(uLightningDir)), 0.0), 4.5);
            vec3 flashCol = vec3(0.74, 0.86, 1.0) * uLightningFlash * (0.35 + boltGlow * 1.75);
            sliceCol += flashCol * (0.65 - h * 0.32);
          }

          float stepAlpha = clamp(sliceDens * mix(0.46, 0.68, max(uStormFactor, uCloudCover * 0.72)), 0.0, 0.92);
          accumCloud += transmittance * sliceCol * stepAlpha;
          transmittance *= (1.0 - stepAlpha);
        }
      }

      float cloudAlpha = 1.0 - transmittance;
      cloudOcclude = cloudAlpha;
      col = col * transmittance + accumCloud;
    }

    // 4. Subtle Optical Lens Flare when camera looks toward the sun (zero extra render passes)
    float camAlign = smoothstep(0.62, 0.98, dot(camN, sunN));
    float flareVis = camAlign * sunVis * (1.0 - cloudOcclude * 0.78) * (1.0 - uNightFactor);
    if (flareVis > 0.005) {
      vec3 ghost1Dir = normalize(2.0 * camN - sunN);
      vec3 ghost2Dir = normalize(mix(sunN, camN, 1.55));
      float g1 = pow(max(dot(dir, ghost1Dir), 0.0), 95.0) * 0.16;
      float g2 = pow(max(dot(dir, ghost2Dir), 0.0), 210.0) * 0.22;
      float ringD = abs(dot(dir, ghost1Dir) - 0.9965);
      float gRing = (1.0 - smoothstep(0.0, 0.0018, ringD)) * 0.08;
      col += (uSunGlowColor * (g1 + gRing) + vec3(0.55, 0.82, 1.0) * g2) * flareVis;
    }

    // 5. Seamless Atmospheric Horizon Haze Seam (matches ocean atmospheric haze & FogExp2 at y = 0)
    float atmosHaze = pow(1.0 - smoothstep(0.0, 0.18 + uFogFactor * 0.16, y), 1.65);
    vec3 hazeTarget = mix(uFogColor, uHorizonColor, 0.22 * (1.0 - uFogFactor));
    hazeTarget += uSunGlowColor * (solarAzimuth * 0.14 * (1.0 - uNightFactor * 0.9) * (1.0 - uStormFactor * 0.7));
    col = mix(col, hazeTarget, atmosHaze * clamp(0.62 + uFogFactor * 0.35 + uStormFactor * 0.22, 0.0, 0.96));
    float horizonLip = 1.0 - smoothstep(0.0, 0.045 + uFogFactor * 0.035, y);
    col = mix(col, uFogColor, horizonLip);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface AtmosphereState {
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  sunColor: THREE.Color;
  skyHorizon: THREE.Color;
  skyZenith: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  nightFactor: number;
  sunsetFactor: number;
  stormWaveScale: number;
  stormFactor: number;
  rainFactor: number;
  fogFactor: number;
  cloudCover: number;
  windIntensity: number;
  windGust: number;
  wetness: number;
  coldFactor: number;
  lightningFlash: number;
  lightningDir: THREE.Vector3;
}

// Reusable scratch objects (zero per-frame heap allocations inside update loop)
const _dayZenith = new THREE.Color(0x114c8c);
const _dayHorizon = new THREE.Color(0x8dc9e6);
const _sunsetZenith = new THREE.Color(0x0e2c4a);
const _sunsetHorizon = new THREE.Color(0xe89a4a);
const _nightZenith = new THREE.Color(0x040914);
const _nightHorizon = new THREE.Color(0x0f243d);
const _stormColor = new THREE.Color(0x1b2430);
const _stormHorizon = new THREE.Color(0x243040);
const _fogDayTint = new THREE.Color(0x85a9bd);
const _fogNightTint = new THREE.Color(0x192534);
const _arcticDayZ = new THREE.Color(0x527ea3);
const _arcticNightZ = new THREE.Color(0x091628);
const _arcticDayH = new THREE.Color(0xcce2f0);
const _arcticNightH = new THREE.Color(0x1f354d);
const _flashZ = new THREE.Color(0xc8deff);
const _flashH = new THREE.Color(0xdbeafe);
const _sunNoonCol = new THREE.Color(0xfff1d4);
const _sunSunsetCol = new THREE.Color(0xff7e38);
const _moonCoolCol = new THREE.Color(0x8db6eb);
const _glowNoonCol = new THREE.Color(0xffdf9e);
const _glowSunsetCol = new THREE.Color(0xff843d);
const _mistTint = new THREE.Color(0xeef6fc);

const _tmpZenith = new THREE.Color();
const _tmpHorizon = new THREE.Color();
const _tmpFogTint = new THREE.Color();
const _tmpFogTarget = new THREE.Color();
const _cloudyDayFogTint = new THREE.Color(0x6d8396);
const _cloudyNightFogTint = new THREE.Color(0x162230);
const _stormDayFogTint = new THREE.Color(0x283546);
const _stormNightFogTint = new THREE.Color(0x0c1420);
const _seaHorizonDayTint = new THREE.Color(0x5da9cc);
const _seaHorizonNightTint = new THREE.Color(0x0b2238);
const _tmpRegionCol = new THREE.Color();
const _tmpArcticZ = new THREE.Color();
const _tmpArcticH = new THREE.Color();
const _tmpSunWarm = new THREE.Color();
const _tmpGlow = new THREE.Color();
const _tmpLightDir = new THREE.Vector3();

function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(232, 245, 255, 0.85)');
  grad.addColorStop(1.0, 'rgba(220, 240, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes = [
    { x: 0.50, y: 0.52, r: 0.44, a: 0.42 },
    { x: 0.34, y: 0.55, r: 0.30, a: 0.32 },
    { x: 0.66, y: 0.50, r: 0.32, a: 0.34 },
    { x: 0.48, y: 0.38, r: 0.28, a: 0.26 },
  ];
  lobes.forEach((l) => {
    const gx = l.x * size;
    const gy = l.y * size;
    const gr = l.r * size;
    const grad = ctx.createRadialGradient(gx, gy, gr * 0.08, gx, gy, gr);
    grad.addColorStop(0.0, `rgba(238, 246, 252, ${l.a})`);
    grad.addColorStop(0.55, `rgba(218, 232, 242, ${l.a * 0.45})`);
    grad.addColorStop(1.0, 'rgba(210, 226, 238, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MAX_LIGHTNING_SEGMENTS = 48;

export class SkyWeatherSystem {
  public skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public rimLight: THREE.DirectionalLight;

  public rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainCount: number;

  public splashPoints: THREE.Points;
  private splashPositions: Float32Array;
  private splashAges: Float32Array;
  private splashCount: number;
  private splashMat: THREE.PointsMaterial;

  public snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowPhases: Float32Array;
  private snowCount: number;
  private snowMat: THREE.PointsMaterial;
  private snowTex: THREE.CanvasTexture;

  public mistPoints: THREE.Points;
  private mistPositions: Float32Array;
  private mistPhases: Float32Array;
  private mistCount: number;
  private mistMat: THREE.PointsMaterial;
  private mistTex: THREE.CanvasTexture;

  public lightningLines: THREE.LineSegments;
  private lightningPositions: Float32Array;
  private lightningMat: THREE.LineBasicMaterial;
  private lightningDir = new THREE.Vector3(0.4, 0.25, -0.85).normalize();

  private lightningTimer = 4.5;
  private lightningFlash = 0;

  public state: AtmosphereState = {
    sunDir: new THREE.Vector3(0.5, 0.6, 0.4).normalize(),
    moonDir: new THREE.Vector3(-0.4, 0.5, -0.5).normalize(),
    sunColor: new THREE.Color(0xfff1d6),
    skyHorizon: new THREE.Color(0x8ecae6),
    skyZenith: new THREE.Color(0x1d5b8c),
    fogColor: new THREE.Color(0x8dc9e6),
    fogDensity: 0.00048,
    nightFactor: 0,
    sunsetFactor: 0,
    stormWaveScale: 1.0,
    stormFactor: 0,
    rainFactor: 0,
    fogFactor: 0,
    cloudCover: 0.24,
    windIntensity: 0.35,
    windGust: 1.0,
    wetness: 0,
    coldFactor: 0,
    lightningFlash: 0,
    lightningDir: new THREE.Vector3(0.4, 0.25, -0.85).normalize(),
  };

  constructor(scene: THREE.Scene, isLowSpec: boolean) {
    const skyGeo = new THREE.SphereGeometry(4250, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: this.state.sunDir },
        uMoonDir: { value: this.state.moonDir },
        uCamDir: { value: new THREE.Vector3(0, 0, -1) },
        uZenithColor: { value: this.state.skyZenith },
        uHorizonColor: { value: this.state.skyHorizon },
        uSunGlowColor: { value: new THREE.Color(0xffb76b) },
        uLightningDir: { value: this.lightningDir },
        uNightFactor: { value: 0 },
        uSunsetFactor: { value: 0 },
        uStormFactor: { value: 0 },
        uCloudCover: { value: 0.24 },
        uFogFactor: { value: 0 },
        uFogColor: { value: this.state.fogColor },
        uLightningFlash: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
    });

    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyDome.frustumCulled = false;
    scene.add(this.skyDome);

    // Key Directional Sun/Moon Light
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.75);
    this.sunLight.castShadow = !isLowSpec;
    this.sunLight.shadow.mapSize.width = isLowSpec ? 512 : 2048;
    this.sunLight.shadow.mapSize.height = isLowSpec ? 512 : 2048;
    const d = 64;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 205;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.radius = 3.5;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Rim Backlight for crisp ship, sail & colonial skyline silhouette separation
    this.rimLight = new THREE.DirectionalLight(0x7ac5fb, 0.96);
    scene.add(this.rimLight);
    scene.add(this.rimLight.target);

    // Sky/Water Bounce Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight(0xa3d8f7, 0x1a3044, 1.06);
    scene.add(this.hemiLight);

    // 3D Rain Streaks
    this.rainCount = isLowSpec ? 420 : 1050;
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 116;
      const ry = Math.random() * 48;
      const rz = (Math.random() - 0.5) * 116;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.45;
      this.rainPositions[idx + 4] = ry - 2.4;
      this.rainPositions[idx + 5] = rz - 0.25;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe5f8,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

    // 3D Sea-Surface Raindrop Splashes
    this.snowTex = createSnowflakeTexture();
    this.splashCount = isLowSpec ? 90 : 210;
    this.splashPositions = new Float32Array(this.splashCount * 3);
    this.splashAges = new Float32Array(this.splashCount);
    for (let i = 0; i < this.splashCount; i++) {
      this.splashPositions[i * 3] = (Math.random() - 0.5) * 86;
      this.splashPositions[i * 3 + 1] = 0.12 + Math.random() * 0.4;
      this.splashPositions[i * 3 + 2] = (Math.random() - 0.5) * 86;
      this.splashAges[i] = Math.random();
    }
    const splashGeo = new THREE.BufferGeometry();
    splashGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPositions, 3));
    this.splashMat = new THREE.PointsMaterial({
      color: 0xe6f7ff,
      map: this.snowTex,
      size: 0.65,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.splashPoints = new THREE.Points(splashGeo, this.splashMat);
    this.splashPoints.visible = false;
    this.splashPoints.frustumCulled = false;
    this.splashPoints.renderOrder = 4;
    scene.add(this.splashPoints);

    // 3D Arctic Snowfall Points
    this.snowCount = isLowSpec ? 560 : 1250;
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowPhases = new Float32Array(this.snowCount);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 116;
      this.snowPositions[i * 3 + 1] = Math.random() * 48;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 116;
      this.snowPhases[i] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: 0xf4faff,
      map: this.snowTex,
      size: isLowSpec ? 1.1 : 0.95,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, this.snowMat);
    this.snowPoints.visible = false;
    this.snowPoints.frustumCulled = false;
    scene.add(this.snowPoints);

    // 3D Low-Altitude Volumetric Sea-Fog & Squall Mist Banks
    this.mistTex = createMistTexture();
    this.mistCount = isLowSpec ? 38 : 76;
    this.mistPositions = new Float32Array(this.mistCount * 3);
    this.mistPhases = new Float32Array(this.mistCount);
    for (let i = 0; i < this.mistCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * 140;
      this.mistPositions[i * 3] = Math.cos(ang) * dist;
      this.mistPositions[i * 3 + 1] = 2.0 + Math.random() * 13.5;
      this.mistPositions[i * 3 + 2] = Math.sin(ang) * dist;
      this.mistPhases[i] = Math.random() * Math.PI * 2;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPositions, 3));
    this.mistMat = new THREE.PointsMaterial({
      color: 0xdbe9f4,
      map: this.mistTex,
      size: isLowSpec ? 34 : 38,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.mistPoints = new THREE.Points(mistGeo, this.mistMat);
    this.mistPoints.visible = false;
    this.mistPoints.frustumCulled = false;
    this.mistPoints.renderOrder = 4;
    scene.add(this.mistPoints);

    // 3D Jagged Forked Storm Lightning Bolt
    this.lightningPositions = new Float32Array(MAX_LIGHTNING_SEGMENTS * 6);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(this.lightningPositions, 3));
    boltGeo.setDrawRange(0, 0);
    this.lightningMat = new THREE.LineBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.lightningLines = new THREE.LineSegments(boltGeo, this.lightningMat);
    this.lightningLines.visible = false;
    this.lightningLines.frustumCulled = false;
    this.lightningLines.renderOrder = 6;
    scene.add(this.lightningLines);
  }

  private generateLightningBolt(playerPos: THREE.Vector3): number {
    const az = Math.random() * Math.PI * 2;
    const dist = 165 + Math.random() * 115;
    const bx = playerPos.x + Math.cos(az) * dist;
    const bz = playerPos.z + Math.sin(az) * dist;

    this.lightningDir.set(Math.cos(az), 0.28, Math.sin(az)).normalize();

    let segIdx = 0;
    const pushSeg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => {
      if (segIdx >= MAX_LIGHTNING_SEGMENTS) return;
      const o = segIdx * 6;
      this.lightningPositions[o] = x1;
      this.lightningPositions[o + 1] = y1;
      this.lightningPositions[o + 2] = z1;
      this.lightningPositions[o + 3] = x2;
      this.lightningPositions[o + 4] = y2;
      this.lightningPositions[o + 5] = z2;
      segIdx++;
    };

    const trunkSteps = 14;
    let cx = bx;
    let cy = 152;
    let cz = bz;
    const stepDrop = 156 / trunkSteps;

    for (let i = 0; i < trunkSteps; i++) {
      const jitter = (1 - i / trunkSteps) * 14 + 4;
      const nx = cx + (Math.random() - 0.5) * jitter;
      const ny = cy - stepDrop;
      const nz = cz + (Math.random() - 0.5) * jitter;
      pushSeg(cx, cy, cz, nx, ny, nz);

      if (i >= 2 && i <= 10 && i % 2 === 0 && segIdx + 5 < MAX_LIGHTNING_SEGMENTS) {
        let fx = nx;
        let fy = ny;
        let fz = nz;
        const dirSignX = Math.random() < 0.5 ? -1 : 1;
        const dirSignZ = Math.random() < 0.5 ? -1 : 1;
        for (let b = 0; b < 4; b++) {
          const fnx = fx + dirSignX * (5 + Math.random() * 8);
          const fny = fy - (7 + Math.random() * 7);
          const fnz = fz + dirSignZ * (5 + Math.random() * 8);
          pushSeg(fx, fy, fz, fnx, fny, fnz);
          fx = fnx;
          fy = fny;
          fz = fnz;
        }
      }

      cx = nx;
      cy = ny;
      cz = nz;
    }

    const geo = this.lightningLines.geometry;
    geo.attributes.position.needsUpdate = true;
    geo.setDrawRange(0, segIdx * 2);
    return Math.sin(az) * 0.72;
  }

  public setShadowsEnabled(enabled: boolean, mapSize?: number): void {
    this.sunLight.castShadow = enabled;
    if (mapSize && this.sunLight.shadow.mapSize.width !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.sunLight.shadow.needsUpdate = true;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    timeOfDay: number,
    weather: WeatherType,
    playerPos: THREE.Vector3,
    scene: THREE.Scene,
    onThunder?: (pan: number) => void,
    coldTarget = 0,
    regionTint?: { skyHex: number; strength: number; fogBoost: number },
    cameraDir?: THREE.Vector3,
    bossWeatherOverride?: {
      fogFactorMin?: number;
      fogDensityMin?: number;
      stormFactorMin?: number;
      rainFactorMin?: number;
      windMin?: number;
      waveScaleMin?: number;
      lightningFast?: boolean;
    }
  ): void {
    this.skyDome.position.copy(playerPos);
    this.state.coldFactor = THREE.MathUtils.damp(this.state.coldFactor, THREE.MathUtils.clamp(coldTarget, 0, 1), 1.6, dt);
    const cold = this.state.coldFactor;

    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle) * 0.85;
    const sunZ = 0.45;
    this.state.sunDir.set(sunX, sunY, sunZ).normalize();
    this.state.moonDir.set(-sunX, Math.max(0.22, -sunY), -0.45).normalize();

    const dayAmount = THREE.MathUtils.smoothstep(sunY, -0.1, 0.26);
    const sunsetAmount = Math.exp(-Math.pow((sunY - 0.09) / 0.20, 2));
    const nightFactor = 1.0 - dayAmount;
    this.state.nightFactor = nightFactor;
    this.state.sunsetFactor = sunsetAmount;

    // Smooth atmospheric weather front transitions
    const baseTargetStorm = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.56 : weather === 'fog' ? 0.24 : 0.0;
    const baseTargetRain = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.72 : 0.0;
    const baseTargetFog = weather === 'fog' ? 1.0 : weather === 'storm' ? 0.48 : weather === 'rain' ? 0.28 : 0.0;
    const baseTargetCloud = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.84 : weather === 'fog' ? 0.62 : 0.26;
    const baseTargetWind = weather === 'storm' ? 1.18 : weather === 'rain' ? 0.76 : weather === 'fog' ? 0.26 : 0.34;
    const baseTargetWaveScale = weather === 'storm' ? 1.88 : weather === 'rain' ? 1.34 : weather === 'fog' ? 0.90 : 1.0;

    const targetStorm = bossWeatherOverride?.stormFactorMin
      ? Math.max(baseTargetStorm, bossWeatherOverride.stormFactorMin)
      : baseTargetStorm;
    const targetRain = bossWeatherOverride?.rainFactorMin
      ? Math.max(baseTargetRain, bossWeatherOverride.rainFactorMin)
      : baseTargetRain;
    const targetFog = bossWeatherOverride?.fogFactorMin
      ? Math.max(baseTargetFog, bossWeatherOverride.fogFactorMin)
      : baseTargetFog;
    const targetCloud = bossWeatherOverride?.stormFactorMin
      ? Math.max(baseTargetCloud, 0.95)
      : baseTargetCloud;
    const targetWind = bossWeatherOverride?.windMin
      ? Math.max(baseTargetWind, bossWeatherOverride.windMin)
      : baseTargetWind;
    const targetWaveScale = bossWeatherOverride?.waveScaleMin
      ? Math.max(baseTargetWaveScale, bossWeatherOverride.waveScaleMin)
      : baseTargetWaveScale;

    this.state.stormFactor = THREE.MathUtils.damp(this.state.stormFactor, targetStorm, 0.62, dt);
    this.state.rainFactor = THREE.MathUtils.damp(this.state.rainFactor, targetRain, 0.72, dt);
    this.state.fogFactor = THREE.MathUtils.damp(this.state.fogFactor, targetFog, 0.55, dt);
    this.state.cloudCover = THREE.MathUtils.damp(this.state.cloudCover, targetCloud, 0.58, dt);
    this.state.windIntensity = THREE.MathUtils.damp(this.state.windIntensity, targetWind, 0.65, dt);
    this.state.stormWaveScale = THREE.MathUtils.damp(this.state.stormWaveScale, targetWaveScale, 0.75, dt);

    const gustRaw =
      1.0 +
      Math.sin(elapsed * 0.42) * 0.16 +
      Math.sin(elapsed * 1.18 + 1.3) * 0.09;
    this.state.windGust = gustRaw;

    const targetWet = Math.max(targetRain, targetStorm * 0.85);
    this.state.wetness = THREE.MathUtils.damp(
      this.state.wetness,
      targetWet,
      targetWet > this.state.wetness ? 0.65 : 0.22,
      dt
    );

    const stormFactor = this.state.stormFactor;
    const rainFactor = this.state.rainFactor;
    const fogFactor = this.state.fogFactor;

    if (weather === 'storm' || stormFactor > 0.72 || bossWeatherOverride?.lightningFast) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = bossWeatherOverride?.lightningFast
          ? 2.2 + Math.random() * 3.4
          : 4.0 + Math.random() * 6.5;
        const pan = this.generateLightningBolt(playerPos);
        this.state.lightningDir.copy(this.lightningDir);
        onThunder?.(pan);
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.4);
    this.state.lightningFlash = this.lightningFlash;
    if (this.lightningFlash > 0.04) {
      this.lightningLines.visible = true;
      const flicker = this.lightningFlash > 0.62 ? (Math.sin(elapsed * 58) > -0.25 ? 1.0 : 0.35) : 1.0;
      this.lightningMat.opacity = Math.min(1.0, this.lightningFlash * 1.35 * flicker);
    } else {
      this.lightningLines.visible = false;
    }

    _tmpZenith.copy(_nightZenith).lerp(_dayZenith, dayAmount).lerp(_sunsetZenith, sunsetAmount * 0.78);
    _tmpHorizon.copy(_nightHorizon).lerp(_dayHorizon, dayAmount).lerp(_sunsetHorizon, sunsetAmount * 0.88);

    _tmpZenith.lerp(_stormColor, stormFactor * 0.78);
    _tmpHorizon.lerp(_stormHorizon, stormFactor * 0.72);
    if (fogFactor > 0.01) {
      _tmpFogTint.copy(_fogDayTint).lerp(_fogNightTint, nightFactor);
      _tmpZenith.lerp(_tmpFogTint, fogFactor * 0.55);
      _tmpHorizon.lerp(_tmpFogTint, fogFactor * 0.82);
    }

    if (regionTint && regionTint.strength > 0.005) {
      _tmpRegionCol.setHex(regionTint.skyHex).multiplyScalar(THREE.MathUtils.lerp(0.28, 1.0, dayAmount));
      _tmpZenith.lerp(_tmpRegionCol, regionTint.strength * 0.6);
      _tmpHorizon.lerp(_tmpRegionCol, regionTint.strength);
    }

    if (cold > 0.01) {
      _tmpArcticZ.copy(_arcticDayZ).lerp(_arcticNightZ, nightFactor);
      _tmpArcticH.copy(_arcticDayH).lerp(_arcticNightH, nightFactor);
      _tmpZenith.lerp(_tmpArcticZ, cold * 0.65);
      _tmpHorizon.lerp(_tmpArcticH, cold * 0.72);
    }

    if (this.lightningFlash > 0.01) {
      _tmpZenith.lerp(_flashZ, this.lightningFlash * 0.65);
      _tmpHorizon.lerp(_flashH, this.lightningFlash * 0.55);
    }

    this.state.skyZenith.copy(_tmpZenith);
    this.state.skyHorizon.copy(_tmpHorizon);

    // Per-weather FogExp2 target color & density (4500m horizon blending seamlessly with ocean mist)
    _tmpFogTarget.copy(_tmpHorizon);
    if (weather === 'rain') {
      _tmpFogTint.copy(_cloudyDayFogTint).lerp(_cloudyNightFogTint, nightFactor);
      _tmpFogTarget.lerp(_tmpFogTint, 0.34);
    } else if (weather === 'storm') {
      _tmpFogTint.copy(_stormDayFogTint).lerp(_stormNightFogTint, nightFactor);
      _tmpFogTarget.lerp(_tmpFogTint, 0.42);
    } else if (weather === 'clear') {
      _tmpFogTint.copy(_seaHorizonDayTint).lerp(_seaHorizonNightTint, nightFactor);
      _tmpFogTarget.lerp(_tmpFogTint, 0.14);
    }

    const baseWeatherFogDensity =
      weather === 'fog'
        ? 0.0023
        : weather === 'storm'
        ? 0.00125
        : weather === 'rain'
        ? 0.00088
        : 0.00048;
    const baseFogDensity =
      baseWeatherFogDensity +
      cold * (stormFactor > 0.5 ? 0.00075 : 0.00042) +
      (regionTint?.fogBoost || 0);
    const targetFogDensity = bossWeatherOverride?.fogDensityMin
      ? Math.max(baseFogDensity, bossWeatherOverride.fogDensityMin)
      : baseFogDensity;

    // Smooth frame-rate-independent lerp for FogExp2 color & density
    const fogColorLerp = 1.0 - Math.exp(-1.6 * dt);
    const fogDensityLerp = 1.0 - Math.exp(-1.05 * dt);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerp(_tmpFogTarget, fogColorLerp);
      scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetFogDensity, fogDensityLerp);
      this.state.fogColor.copy(scene.fog.color);
      this.state.fogDensity = scene.fog.density;
    } else {
      this.state.fogColor.lerp(_tmpFogTarget, fogColorLerp);
      this.state.fogDensity = THREE.MathUtils.lerp(this.state.fogDensity, targetFogDensity, fogDensityLerp);
      scene.fog = new THREE.FogExp2(this.state.fogColor.getHex(), this.state.fogDensity);
    }

    // Synchronize scene DirectionalLight direction & color strictly with atmospheric sun/moon
    const activeLightDir = sunY >= -0.05 ? this.state.sunDir : this.state.moonDir;
    _tmpLightDir.copy(activeLightDir);
    if (sunY >= -0.05 && _tmpLightDir.y < 0.14) {
      // Keep low-horizon sun shadows stable while preserving exact sunset azimuth
      _tmpLightDir.y = 0.14;
      _tmpLightDir.normalize();
    }
    this.sunLight.position.copy(playerPos).addScaledVector(_tmpLightDir, 75);
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.copy(playerPos).addScaledVector(_tmpLightDir, -55);
    this.rimLight.position.y += 28;
    this.rimLight.target.position.copy(playerPos);
    this.rimLight.target.updateMatrixWorld();
    this.rimLight.intensity = THREE.MathUtils.lerp(0.55, 0.95, dayAmount);

    _tmpSunWarm.copy(_sunNoonCol).lerp(_sunSunsetCol, sunsetAmount * 0.90);
    this.state.sunColor.copy(_tmpSunWarm).lerp(_moonCoolCol, nightFactor);

    const baseSunIntensity =
      THREE.MathUtils.lerp(0.95, 2.7, dayAmount) *
      (1.0 - stormFactor * 0.48 - fogFactor * 0.25);
    this.sunLight.color.copy(this.state.sunColor);
    this.sunLight.intensity = baseSunIntensity + this.lightningFlash * 3.5;

    this.hemiLight.color.copy(_tmpHorizon);
    this.hemiLight.groundColor.setHex(0x162d3d);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(0.65, 1.15, dayAmount) * (1.0 - stormFactor * 0.18) +
      this.lightningFlash * 1.35;

    const su = this.skyMat.uniforms;
    su.uSunDir.value.copy(this.state.sunDir);
    su.uMoonDir.value.copy(this.state.moonDir);
    if (cameraDir) {
      (su.uCamDir.value as THREE.Vector3).copy(cameraDir);
    }
    su.uZenithColor.value.copy(_tmpZenith);
    su.uHorizonColor.value.copy(_tmpHorizon);
    _tmpGlow.copy(_glowNoonCol).lerp(_glowSunsetCol, sunsetAmount);
    (su.uSunGlowColor.value as THREE.Color).copy(_tmpGlow);
    su.uLightningDir.value.copy(this.lightningDir);
    su.uNightFactor.value = nightFactor;
    su.uSunsetFactor.value = sunsetAmount;
    su.uStormFactor.value = stormFactor;
    su.uCloudCover.value = this.state.cloudCover;
    su.uFogFactor.value = fogFactor;
    (su.uFogColor.value as THREE.Color).copy(this.state.fogColor);
    su.uLightningFlash.value = this.lightningFlash;
    su.uTime.value = elapsed;

    // 1. Slanted Wind-Driven Rain Streaks
    const liquidRainVis = rainFactor * (1.0 - THREE.MathUtils.smoothstep(cold, 0.35, 0.72));
    const showRain = liquidRainVis > 0.03;
    this.rainLines.visible = showRain;
    if (showRain) {
      this.rainLines.position.set(playerPos.x, 0, playerPos.z);
      (this.rainLines.material as THREE.LineBasicMaterial).opacity = Math.min(0.54, liquidRainVis * 0.50);
      const speedY = 30 + stormFactor * 20;
      const slantX = (-4.2 - stormFactor * 12.5) * this.state.windGust;
      const posArr = this.rainPositions;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        posArr[idx] += slantX * dt;
        posArr[idx + 1] -= speedY * dt;
        if (posArr[idx + 1] < 0) {
          posArr[idx] = (Math.random() - 0.5) * 116;
          posArr[idx + 1] = 44 + Math.random() * 8;
          posArr[idx + 2] = (Math.random() - 0.5) * 116;
        }
        posArr[idx + 3] = posArr[idx] + slantX * 0.055;
        posArr[idx + 4] = posArr[idx + 1] - 2.35;
        posArr[idx + 5] = posArr[idx + 2] - 0.18;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // 2. Sea-Surface Raindrop Splashes
    this.splashPoints.visible = showRain;
    if (showRain) {
      this.splashPoints.position.set(playerPos.x, 0, playerPos.z);
      this.splashMat.opacity = Math.min(0.75, liquidRainVis * 0.72);
      const spArr = this.splashPositions;
      for (let i = 0; i < this.splashCount; i++) {
        this.splashAges[i] += dt * (2.6 + stormFactor * 1.4);
        if (this.splashAges[i] >= 1.0) {
          this.splashAges[i] = 0;
          spArr[i * 3] = (Math.random() - 0.5) * 84;
          spArr[i * 3 + 1] = 0.08;
          spArr[i * 3 + 2] = (Math.random() - 0.5) * 84;
        } else {
          const a = this.splashAges[i];
          spArr[i * 3 + 1] = 0.08 + Math.sin(a * Math.PI) * (0.45 + stormFactor * 0.45);
        }
      }
      this.splashPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 3. Drifting 3D Snowfall inside the Ice Zone
    const showSnow = cold > 0.03;
    this.snowPoints.visible = showSnow;
    if (showSnow) {
      this.snowPoints.position.set(playerPos.x, 0, playerPos.z);
      this.snowMat.opacity = Math.min(0.95, cold * (0.76 + stormFactor * 0.22));
      const fallSpeed = 4.6 + stormFactor * 8.2;
      const windX = (-2.6 - stormFactor * 9.5) * this.state.windGust;
      const windZ = (0.9 + stormFactor * 2.8) * this.state.windGust;
      const sArr = this.snowPositions;
      for (let i = 0; i < this.snowCount; i++) {
        const idx = i * 3;
        const ph = this.snowPhases[i];
        sArr[idx] += (windX + Math.sin(elapsed * 1.15 + ph) * 1.65) * dt;
        sArr[idx + 1] -= (fallSpeed + Math.sin(ph) * 0.9) * dt;
        sArr[idx + 2] += (windZ + Math.cos(elapsed * 0.95 + ph * 1.3) * 1.35) * dt;

        if (sArr[idx + 1] < -0.5) {
          sArr[idx] = (Math.random() - 0.5) * 116;
          sArr[idx + 1] = 40 + Math.random() * 10;
          sArr[idx + 2] = (Math.random() - 0.5) * 116;
        }
        if (sArr[idx] < -58) sArr[idx] += 116;
        else if (sArr[idx] > 58) sArr[idx] -= 116;
        if (sArr[idx + 2] < -58) sArr[idx + 2] += 116;
        else if (sArr[idx + 2] > 58) sArr[idx + 2] -= 116;
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 4. Low-Altitude Drifting Volumetric Sea-Mist & Squall Fog Banks
    const mistStrength = Math.max(fogFactor * 0.36, stormFactor * 0.24, cold * 0.14);
    const showMist = mistStrength > 0.025;
    this.mistPoints.visible = showMist;
    if (showMist) {
      this.mistPoints.position.set(playerPos.x, 0, playerPos.z);
      this.mistMat.color.copy(_tmpHorizon).lerp(_mistTint, 0.32);
      this.mistMat.opacity = Math.min(0.42, mistStrength);
      const driftX = (-2.2 - stormFactor * 6.8) * this.state.windGust;
      const driftZ = (0.7 + stormFactor * 1.8) * this.state.windGust;
      const mArr = this.mistPositions;
      for (let i = 0; i < this.mistCount; i++) {
        const idx = i * 3;
        const ph = this.mistPhases[i];
        mArr[idx] += driftX * dt;
        mArr[idx + 1] = 3.2 + ((ph * 1.7) % 10.5) + Math.sin(elapsed * 0.45 + ph) * 1.2;
        mArr[idx + 2] += driftZ * dt;

        if (mArr[idx] < -155) mArr[idx] += 310;
        else if (mArr[idx] > 155) mArr[idx] -= 310;
        if (mArr[idx + 2] < -155) mArr[idx + 2] += 310;
        else if (mArr[idx + 2] > 155) mArr[idx + 2] -= 310;
      }
      this.mistPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    this.splashPoints.geometry.dispose();
    this.splashMat.dispose();
    this.snowPoints.geometry.dispose();
    this.snowMat.dispose();
    this.snowTex.dispose();
    this.mistPoints.geometry.dispose();
    this.mistMat.dispose();
    this.mistTex.dispose();
    this.lightningLines.geometry.dispose();
    this.lightningMat.dispose();
  }
}
