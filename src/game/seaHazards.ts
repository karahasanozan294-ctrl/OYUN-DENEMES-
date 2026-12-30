import * as THREE from 'three';
import { sampleGerstnerWave } from './ocean';

const FUNNEL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uLayer; // 0.0 = inner dark water core, 1.0 = outer translucent mist/wind sheath
  uniform float uHeightScale;
  uniform float uFade;

  varying float vHeight;
  varying vec2 vUnitXZ;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  vec3 evalFunnelOffset(float h) {
    float bendEnv = smoothstep(0.03, 0.28, h) * (1.0 - smoothstep(0.78, 1.0, h));
    float bx = (sin(h * 4.5 - uTime * 1.48 + uPhase) * 4.2 + sin(h * 2.2 + uTime * 0.92 + uPhase * 1.7) * 2.2) * bendEnv;
    float bz = (cos(h * 4.0 - uTime * 1.28 + uPhase * 0.85) * 3.8 + cos(h * 2.0 - uTime * 0.86 + uPhase) * 2.0) * bendEnv;
    return vec3(bx, h * uHeightScale, bz);
  }

  float evalFunnelRadius(float h) {
    // Sea-surface base spray skirt -> narrow twisted waist -> wide storm-cloud trumpet bell
    float baseSkirt = exp(-h * 10.5) * mix(2.4, 5.8, uLayer);
    float trunk = mix(1.95, 3.25, h) * mix(1.0, 1.88, uLayer);
    float upperBell = pow(smoothstep(0.54, 1.0, h), 1.65) * mix(10.5, 17.5, uLayer);
    return (baseSkirt + trunk + upperBell) * max(0.15, uFade);
  }

  void main() {
    float h = clamp(position.y, 0.0, 1.0);
    float rawAng = atan(position.z, position.x);
    float spinSpeed = uLayer > 0.5 ? 2.75 : 4.25;
    float twist = uLayer > 0.5 ? 4.4 : 6.8;
    float spunAng = rawAng + uTime * spinSpeed + h * twist;

    float pulse = 1.0 + 0.085 * sin(h * 9.5 - uTime * 5.2 + rawAng * 2.0 + uPhase);
    float r = evalFunnelRadius(h) * pulse;

    vec3 spine = evalFunnelOffset(h);
    vec3 spineUp = evalFunnelOffset(min(1.0, h + 0.02));
    vec3 spineTan = normalize(spineUp - spine);

    vec3 radial = vec3(cos(spunAng), 0.0, sin(spunAng));
    vec3 localPos = spine + radial * r;
    localPos.y += sin(uTime * 2.1 + h * 4.0 + uPhase) * 0.45 * h;

    // Approximate flared trunk normal so Fresnel silhouette fading stays smooth along bends
    float rNext = evalFunnelRadius(min(1.0, h + 0.04));
    float slope = (rNext - r) / max(0.01, 0.04 * uHeightScale);
    vec3 localNormal = normalize(radial - spineTan * slope);

    vec4 wp = modelMatrix * vec4(localPos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
    vHeight = h;
    vUnitXZ = vec2(position.x, position.z);

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SIMPLEX_NOISE_GLSL = /* glsl */ `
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
`;

const FUNNEL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uLayer;
  uniform float uDetail; // 1.0 = high detail near, 0.0 = low LOD far
  uniform float uFade;
  uniform float uStormFactor;
  uniform float uNightFactor;
  uniform float uLightningFlash;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying float vHeight;
  varying vec2 vUnitXZ;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${SIMPLEX_NOISE_GLSL}

  float spoutFbm(vec2 p, float detail) {
    float v = 0.56 * (snoise(p) * 0.5 + 0.5);
    v += 0.30 * (snoise(p * 2.15 + vec2(1.7, 9.2)) * 0.5 + 0.5);
    if (detail > 0.5) {
      v += 0.14 * (snoise(p * 4.35 - vec2(4.1, 2.7)) * 0.5 + 0.5);
    }
    return v;
  }

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float dist = length(viewVec);
    vec3 V = viewVec / max(0.0001, dist);

    // Seamless periodic helical coordinates around cylinder circumference (zero UV seam)
    float fragAngle = atan(vUnitXZ.y, vUnitXZ.x);
    float twistA = fragAngle + vHeight * (uLayer > 0.5 ? 5.2 : 7.8) - uTime * (uLayer > 0.5 ? 2.4 : 4.2) + uPhase;
    vec2 circleA = vec2(cos(twistA), sin(twistA)) * 1.55;
    float rise1 = vHeight * 4.4 - uTime * (uLayer > 0.5 ? 1.55 : 2.25);

    float nMacro = spoutFbm(circleA + vec2(0.0, rise1), uDetail);

    float twistB = fragAngle * 2.0 + vHeight * 9.6 - uTime * (uLayer > 0.5 ? 3.5 : 5.6) - uPhase;
    vec2 circleB = vec2(cos(twistB), sin(twistB)) * 2.35;
    float rise2 = vHeight * 8.2 - uTime * 3.45;
    float nStreaks = snoise(circleB + vec2(0.0, rise2)) * 0.5 + 0.5;

    // Fresnel edge softening dissolves sharp geometric cone silhouettes completely
    float ndotv = abs(dot(normalize(vWorldNormal), V));
    float fresnelSoft = pow(clamp(ndotv, 0.0, 1.0), uLayer > 0.5 ? 1.85 : 1.25);

    // Smooth vertical dissolve at sea base and upper cloud collar junction
    float verticalMask = smoothstep(0.0, 0.08, vHeight) * (1.0 - smoothstep(0.84, 1.0, vHeight));

    float ribbon = smoothstep(uLayer > 0.5 ? 0.34 : 0.20, uLayer > 0.5 ? 0.82 : 0.72, nMacro * 0.66 + nStreaks * 0.34);

    // Inner core: dense menacing dark water trunk with aerated sea-spray veins
    vec3 coreDark = mix(vec3(0.04, 0.12, 0.18), vec3(0.02, 0.06, 0.11), uNightFactor);
    vec3 coreSpray = mix(vec3(0.46, 0.68, 0.78), vec3(0.18, 0.30, 0.40), uNightFactor);
    vec3 coreCol = mix(coreDark, coreSpray, smoothstep(0.45, 0.88, nStreaks) * 0.72 + (1.0 - vHeight) * 0.24);

    // Outer sheath: translucent swirling wind-whipped grey/white mist ribbons
    vec3 sheathMist = mix(vec3(0.28, 0.37, 0.44), vec3(0.09, 0.14, 0.21), uNightFactor);
    vec3 sheathFoam = mix(vec3(0.86, 0.94, 0.98), vec3(0.28, 0.40, 0.52), uNightFactor);
    vec3 sheathCol = mix(sheathMist, sheathFoam, smoothstep(0.42, 0.86, nMacro * 0.5 + nStreaks * 0.5));

    vec3 col = mix(coreCol, sheathCol, uLayer);

    // Dramatic lightning flash illumination inside the swirling vortex
    if (uLightningFlash > 0.005) {
      col += vec3(0.72, 0.86, 1.0) * (uLightningFlash * (0.45 + 0.55 * nStreaks));
    }

    float baseOpacity = uLayer > 0.5
      ? mix(0.28, 0.52, max(uStormFactor, 0.35))
      : mix(0.68, 0.88, max(uStormFactor, 0.35));
    float alpha = ribbon * fresnelSoft * verticalMask * baseOpacity * uFade;
    if (alpha < 0.015) discard;

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor * 0.92, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

const CLOUD_COLLAR_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;

  varying vec2 vLocalXZ;
  varying float vNormH;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 p = position;
    float ang = atan(p.z, p.x);
    float rad = length(p.xz);
    float swirl = uTime * 0.95 + rad * 0.04;
    float cs = cos(swirl);
    float sn = sin(swirl);
    vec2 rotXZ = vec2(p.x * cs - p.z * sn, p.x * sn + p.z * cs);
    p.xz = rotXZ;
    p.y += sin(ang * 3.0 - uTime * 1.4 + uPhase) * 0.9 * clamp(rad / 32.0, 0.0, 1.0);

    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vLocalXZ = p.xz;
    vNormH = clamp((position.y + 7.0) / 17.0, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CLOUD_COLLAR_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uFade;
  uniform float uNightFactor;
  uniform float uLightningFlash;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vLocalXZ;
  varying float vNormH;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${SIMPLEX_NOISE_GLSL}

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float dist = length(viewVec);
    vec3 V = viewVec / max(0.0001, dist);

    float rad = length(vLocalXZ);
    float rNorm = clamp(rad / 50.0, 0.0, 1.0);
    float ang = atan(vLocalXZ.y, vLocalXZ.x);

    // Swirling supercell funnel cloud structure
    float spiral = ang + rNorm * 3.2 - uTime * 0.92 + uPhase;
    vec2 swirlP = vec2(cos(spiral), sin(spiral)) * (1.2 + rNorm * 2.8);
    float cloudN = (snoise(swirlP) * 0.5 + 0.5) * 0.62
                 + (snoise(swirlP * 2.3 + vec2(uTime * 0.35, -uTime * 0.25)) * 0.5 + 0.5) * 0.38;

    float radialMask = 1.0 - smoothstep(0.42, 0.98, rNorm + (cloudN - 0.5) * 0.25);
    float vertSoft = smoothstep(0.0, 0.22, vNormH) * (1.0 - smoothstep(0.74, 1.0, vNormH));
    float ndotv = abs(dot(normalize(vWorldNormal), V));
    float edgeSoft = pow(clamp(ndotv + 0.18, 0.0, 1.0), 0.75);

    vec3 darkWall = mix(vec3(0.06, 0.09, 0.14), vec3(0.02, 0.04, 0.07), uNightFactor);
    vec3 midStorm = mix(vec3(0.18, 0.24, 0.32), vec3(0.06, 0.10, 0.16), uNightFactor);
    vec3 col = mix(darkWall, midStorm, cloudN * 0.75 + vNormH * 0.35);

    if (uLightningFlash > 0.005) {
      col += vec3(0.68, 0.84, 1.0) * (uLightningFlash * (0.35 + 0.65 * cloudN));
    }

    float alpha = radialMask * vertSoft * edgeSoft * (0.62 + 0.34 * cloudN) * uFade;
    if (alpha < 0.015) discard;

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor * 0.94, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

const SPOUT_VORTEX_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SPOUT_VORTEX_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uFade;
  uniform float uNightFactor;
  uniform float uLightningFlash;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  ${SIMPLEX_NOISE_GLSL}

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x + 1e-5);
    // High-speed swirling logarithmic foam arms pulling water toward the funnel base
    float swirlAng = ang + 5.8 / (0.24 + r) - uTime * 3.2 + uPhase;
    vec2 swirlUv = vec2(cos(swirlAng), sin(swirlAng)) * (r * 3.5);

    float n1 = snoise(swirlUv + vec2(uTime * 0.8, -uTime * 0.6)) * 0.5 + 0.5;
    float n2 = snoise(swirlUv * 2.2 - vec2(uTime * 1.4, uTime * 1.1)) * 0.5 + 0.5;
    float spiralArms = 0.5 + 0.5 * sin(ang * 5.0 + r * 16.0 - uTime * 6.8 + uPhase);

    // Churning white inner core collar + expanding pulsing shockwave foam rings
    float innerCollar = exp(-pow((r - 0.14) / 0.11, 2.0)) * 1.15;
    float midSwirl = smoothstep(0.05, 0.28, r) * (1.0 - smoothstep(0.50, 0.96, r)) * (0.35 + 0.65 * spiralArms);
    float pulseT = fract(uTime * 0.55 + uPhase * 0.2);
    float pulseRing = exp(-pow((r - mix(0.22, 0.90, pulseT)) / 0.08, 2.0)) * (1.0 - pulseT) * 0.72;

    float foamLace = smoothstep(0.28, 0.76, n1 * 0.58 + n2 * 0.28 + spiralArms * 0.24);
    float outerFade = 1.0 - smoothstep(0.68, 1.0, r);
    float alpha = clamp((innerCollar + midSwirl * 0.88 + pulseRing) * foamLace * outerFade * 0.94 * uFade, 0.0, 0.96);
    if (alpha < 0.015) discard;

    vec3 deepCyan = mix(vec3(0.16, 0.44, 0.56), vec3(0.06, 0.16, 0.24), uNightFactor);
    vec3 whiteFoam = mix(vec3(0.92, 0.98, 1.0), vec3(0.28, 0.42, 0.54), uNightFactor);
    vec3 col = mix(deepCyan, whiteFoam, clamp(foamLace * 0.75 + innerCollar * 0.45, 0.0, 1.0));

    if (uLightningFlash > 0.005) {
      col += vec3(0.62, 0.80, 1.0) * (uLightningFlash * 0.35);
    }

    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor * 0.9, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

const SPRAY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPos;
  attribute vec2 aScaleAlpha;

  uniform float uFogDensity;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vFogFactor;

  void main() {
    vUv = uv;
    vAlpha = aScaleAlpha.y;

    vec4 mvCenter = viewMatrix * vec4(aPos, 1.0);
    float dist = max(1.0, -mvCenter.z);
    vFogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    mvCenter.xy += position.xy * aScaleAlpha.x;

    gl_Position = projectionMatrix * mvCenter;
  }
`;

const SPRAY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vFogFactor;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float soft = (1.0 - smoothstep(0.18, 1.0, r));
    float alpha = soft * soft * vAlpha;
    if (alpha < 0.015) discard;

    vec3 sprayCol = mix(vec3(0.88, 0.96, 1.0), vec3(0.28, 0.40, 0.52), uNightFactor);
    sprayCol = mix(sprayCol, uFogColor, clamp(vFogFactor * 0.9, 0.0, 1.0));
    gl_FragColor = vec4(sprayCol, alpha);
  }
`;

interface PooledSpoutSpray {
  spoutId: number;
  cx: number;
  cz: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  radialDist: number;
  radialVel: number;
  ang: number;
  angVel: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
}

export interface WaterspoutHazard {
  id: number;
  group: THREE.Group;
  highGroup: THREE.Group;
  lodGroup: THREE.Group;
  coreMat: THREE.ShaderMaterial;
  sheathMat: THREE.ShaderMaterial;
  collarMat: THREE.ShaderMaterial;
  vortexMat: THREE.ShaderMaterial;
  vortexDisk: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: number;
  sprayAccum: number;
}

export interface FogBankHazard {
  id: number;
  group: THREE.Group;
  puffs: THREE.Mesh[];
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: number;
}

export interface HazardHudBlip {
  id: number;
  kind: 'waterspout' | 'fog';
  x: number;
  z: number;
  radius: number;
}

const _fogTintColor = new THREE.Color(0.68, 0.8, 0.86);

/**
 * Dynamic Ocean Hazards:
 * - Photorealistic Twisted Volumetric 2-Layer Waterspouts with S-curve sway, procedural spiral flow shader,
 *   Fresnel edge softening, dark storm funnel cloud collar, churning base vortex disk, and pooled spray particles.
 * - Automatic distance LOD & pooled particle capping for smooth Android FPS.
 * - Drifting translucent Ghostly Fog Banks providing player stealth.
 */
export class SeaHazardsSystem {
  public readonly group = new THREE.Group();
  public waterspouts: WaterspoutHazard[] = [];
  public fogBanks: FogBankHazard[] = [];

  private nextId = 1;
  private isLowSpec: boolean;

  private funnelHighGeo: THREE.CylinderGeometry;
  private funnelLodGeo: THREE.CylinderGeometry;
  private cloudCollarGeo: THREE.LatheGeometry;
  private cloudCollarLodGeo: THREE.LatheGeometry;
  private vortexDiskGeo: THREE.PlaneGeometry;
  private fogPuffGeo: THREE.SphereGeometry;
  private fogMat: THREE.MeshBasicMaterial;

  // Pre-allocated pooled upward-spiraling spray particle system (single draw call)
  private maxSpray: number;
  private sprayPool: PooledSpoutSpray[];
  private sprayFreeStack: Int32Array;
  private sprayFreeTop: number;
  private sprayActiveList: Int32Array;
  private sprayActiveCount = 0;
  private sprayRecycleCursor = 0;
  private sPos: Float32Array;
  private sScaleAlpha: Float32Array;
  private sprayGeo: THREE.InstancedBufferGeometry;
  private sprayMat: THREE.ShaderMaterial;
  private sprayMesh: THREE.Mesh;

  private spoutTimer = 18;
  private fogTimer = 8;

  constructor(isLowSpec: boolean) {
    this.isLowSpec = isLowSpec;

    // Unit-height open cylinders shifted to y in [0..1] for vertex-shader funnel shaping & S-bending
    this.funnelHighGeo = new THREE.CylinderGeometry(1, 1, 1, isLowSpec ? 20 : 28, isLowSpec ? 18 : 24, true);
    this.funnelHighGeo.translate(0, 0.5, 0);

    this.funnelLodGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 10, true);
    this.funnelLodGeo.translate(0, 0.5, 0);

    // Inverted supercell wall-cloud / anvil funnel collar at top of waterspout (y ~ 50..66m)
    const collarPts = [
      new THREE.Vector2(8.5, -6.5),
      new THREE.Vector2(18.0, -3.5),
      new THREE.Vector2(34.0, -0.5),
      new THREE.Vector2(48.0, 2.5),
      new THREE.Vector2(44.0, 6.0),
      new THREE.Vector2(24.0, 9.5),
      new THREE.Vector2(2.0, 10.5),
    ];
    this.cloudCollarGeo = new THREE.LatheGeometry(collarPts, isLowSpec ? 20 : 28);
    this.cloudCollarLodGeo = new THREE.LatheGeometry(collarPts, 12);

    this.vortexDiskGeo = new THREE.PlaneGeometry(72, 72);
    this.vortexDiskGeo.rotateX(-Math.PI / 2);

    this.fogPuffGeo = new THREE.SphereGeometry(1, isLowSpec ? 8 : 10, isLowSpec ? 6 : 8);
    this.fogMat = new THREE.MeshBasicMaterial({
      color: 0xb6cdd8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    // Pooled base vortex sea-spray system
    this.maxSpray = isLowSpec ? 110 : 220;
    this.sprayPool = new Array<PooledSpoutSpray>(this.maxSpray);
    this.sprayFreeStack = new Int32Array(this.maxSpray);
    this.sprayActiveList = new Int32Array(this.maxSpray);
    for (let i = 0; i < this.maxSpray; i++) {
      this.sprayPool[i] = {
        spoutId: 0,
        cx: 0,
        cz: 0,
        x: 0,
        y: 0,
        z: 0,
        vy: 0,
        radialDist: 4,
        radialVel: 0,
        ang: 0,
        angVel: 0,
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 3,
        startOpacity: 0.7,
      };
      this.sprayFreeStack[i] = this.maxSpray - 1 - i;
    }
    this.sprayFreeTop = this.maxSpray;

    const basePlane = new THREE.PlaneGeometry(1, 1);
    this.sprayGeo = new THREE.InstancedBufferGeometry();
    this.sprayGeo.index = basePlane.index!.clone();
    this.sprayGeo.attributes.position = basePlane.attributes.position.clone();
    this.sprayGeo.attributes.uv = basePlane.attributes.uv.clone();
    basePlane.dispose();

    this.sPos = new Float32Array(this.maxSpray * 3);
    this.sScaleAlpha = new Float32Array(this.maxSpray * 2);
    this.sprayGeo.setAttribute(
      'aPos',
      new THREE.InstancedBufferAttribute(this.sPos, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.sprayGeo.setAttribute(
      'aScaleAlpha',
      new THREE.InstancedBufferAttribute(this.sScaleAlpha, 2).setUsage(THREE.DynamicDrawUsage)
    );
    this.sprayGeo.instanceCount = 0;

    this.sprayMat = new THREE.ShaderMaterial({
      vertexShader: SPRAY_VERTEX_SHADER,
      fragmentShader: SPRAY_FRAGMENT_SHADER,
      uniforms: {
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.0005 },
        uNightFactor: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
    });

    this.sprayMesh = new THREE.Mesh(this.sprayGeo, this.sprayMat);
    this.sprayMesh.frustumCulled = false;
    this.sprayMesh.renderOrder = 4;
    this.group.add(this.sprayMesh);
  }

  private acquireSpray(): PooledSpoutSpray {
    let idx: number;
    if (this.sprayFreeTop > 0) {
      idx = this.sprayFreeStack[--this.sprayFreeTop];
      this.sprayActiveList[this.sprayActiveCount++] = idx;
    } else {
      if (this.sprayRecycleCursor >= this.sprayActiveCount) this.sprayRecycleCursor = 0;
      idx = this.sprayActiveList[this.sprayRecycleCursor++];
    }
    return this.sprayPool[idx];
  }

  private spawnBaseSprayBurst(w: WaterspoutHazard, waterY: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const sp = this.acquireSpray();
      const ang = Math.random() * Math.PI * 2;
      const rad = 2.6 + Math.random() * 8.5;
      sp.spoutId = w.id;
      sp.cx = w.x;
      sp.cz = w.z;
      sp.ang = ang;
      sp.angVel = 2.8 + Math.random() * 2.4;
      sp.radialDist = rad;
      sp.radialVel = 2.2 + Math.random() * 4.4;
      sp.x = w.x + Math.cos(ang) * rad;
      sp.y = waterY + 0.35 + Math.random() * 0.6;
      sp.z = w.z + Math.sin(ang) * rad;
      sp.vy = 5.5 + Math.random() * 7.5;
      sp.age = 0;
      sp.maxAge = 0.72 + Math.random() * 0.55;
      const sc = 1.45 + Math.random() * 1.45;
      sp.startScale = sc;
      sp.endScale = sc * (2.3 + Math.random() * 0.9);
      sp.startOpacity = 0.42 + Math.random() * 0.34;
    }
  }

  public clear(): void {
    for (const w of this.waterspouts) {
      this.group.remove(w.group);
      w.coreMat.dispose();
      w.sheathMat.dispose();
      w.collarMat.dispose();
      w.vortexMat.dispose();
    }
    this.waterspouts.length = 0;
    for (const f of this.fogBanks) {
      this.group.remove(f.group);
    }
    this.fogBanks.length = 0;

    // Reset spray pool cleanly
    for (let i = 0; i < this.sprayActiveCount; i++) {
      this.sprayFreeStack[this.sprayFreeTop++] = this.sprayActiveList[i];
    }
    this.sprayActiveCount = 0;
    this.sprayGeo.instanceCount = 0;
  }

  public seedInitial(playerX: number, playerZ: number): void {
    this.clear();
    // Always place one scenic eerie fog bank and one waterspout within visible horizon so features are immediately discoverable
    this.spawnFogBank(playerX + 115, playerZ - 95);
    this.spawnWaterspout(playerX - 145, playerZ - 118);
  }

  public spawnWaterspout(x: number, z: number): WaterspoutHazard {
    const phase = Math.random() * Math.PI * 2;
    const funnelHeight = 58.0;

    const createFunnelMat = (layer: number): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        vertexShader: FUNNEL_VERTEX_SHADER,
        fragmentShader: FUNNEL_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: phase },
          uLayer: { value: layer },
          uHeightScale: { value: funnelHeight },
          uDetail: { value: this.isLowSpec ? 0.0 : 1.0 },
          uFade: { value: 0.01 },
          uStormFactor: { value: 0.5 },
          uNightFactor: { value: 0.0 },
          uLightningFlash: { value: 0.0 },
          uFogColor: { value: new THREE.Color(0x8dc9e6) },
          uFogDensity: { value: 0.0005 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

    const coreMat = createFunnelMat(0.0);
    const sheathMat = createFunnelMat(1.0);

    const collarMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_COLLAR_VERTEX_SHADER,
      fragmentShader: CLOUD_COLLAR_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: phase },
        uFade: { value: 0.01 },
        uNightFactor: { value: 0.0 },
        uLightningFlash: { value: 0.0 },
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.0005 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const vortexMat = new THREE.ShaderMaterial({
      vertexShader: SPOUT_VORTEX_VERTEX_SHADER,
      fragmentShader: SPOUT_VORTEX_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uPhase: { value: phase },
        uFade: { value: 0.01 },
        uNightFactor: { value: 0.0 },
        uLightningFlash: { value: 0.0 },
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.0005 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const g = new THREE.Group();

    // High-detail group (close/medium range)
    const highGroup = new THREE.Group();
    const highCore = new THREE.Mesh(this.funnelHighGeo, coreMat);
    highCore.renderOrder = 3;
    highCore.frustumCulled = false;
    const highSheath = new THREE.Mesh(this.funnelHighGeo, sheathMat);
    highSheath.renderOrder = 4;
    highSheath.frustumCulled = false;
    const highCollar = new THREE.Mesh(this.cloudCollarGeo, collarMat);
    highCollar.position.y = funnelHeight - 2.0;
    highCollar.renderOrder = 3;
    highCollar.frustumCulled = false;
    highGroup.add(highCore, highSheath, highCollar);
    g.add(highGroup);

    // Low-poly LOD group (far range / mobile optimization)
    const lodGroup = new THREE.Group();
    const lodCore = new THREE.Mesh(this.funnelLodGeo, coreMat);
    lodCore.renderOrder = 3;
    lodCore.frustumCulled = false;
    const lodSheath = new THREE.Mesh(this.funnelLodGeo, sheathMat);
    lodSheath.renderOrder = 4;
    lodSheath.frustumCulled = false;
    const lodCollar = new THREE.Mesh(this.cloudCollarLodGeo, collarMat);
    lodCollar.position.y = funnelHeight - 2.0;
    lodCollar.renderOrder = 3;
    lodCollar.frustumCulled = false;
    lodGroup.add(lodCore, lodSheath, lodCollar);
    lodGroup.visible = false;
    g.add(lodGroup);

    // Giant rotating base sea-surface vortex ring
    const vortexDisk = new THREE.Mesh(this.vortexDiskGeo, vortexMat);
    vortexDisk.position.y = 0.25;
    vortexDisk.renderOrder = 3;
    vortexDisk.frustumCulled = false;
    g.add(vortexDisk);

    const ang = Math.random() * Math.PI * 2;
    const speed = 4.2 + Math.random() * 2.8;
    const haz: WaterspoutHazard = {
      id: this.nextId++,
      group: g,
      highGroup,
      lodGroup,
      coreMat,
      sheathMat,
      collarMat,
      vortexMat,
      vortexDisk,
      x,
      z,
      vx: Math.cos(ang) * speed,
      vz: Math.sin(ang) * speed,
      radius: 28,
      life: 0,
      maxLife: 78 + Math.random() * 35,
      phase,
      sprayAccum: 0,
    };
    g.position.set(x, 0, z);
    this.group.add(g);
    this.waterspouts.push(haz);
    return haz;
  }

  public spawnFogBank(x: number, z: number): FogBankHazard {
    const g = new THREE.Group();
    const puffs: THREE.Mesh[] = [];
    const puffCount = this.isLowSpec ? 4 : 6;
    const baseRadius = 46 + Math.random() * 14;

    for (let i = 0; i < puffCount; i++) {
      const mesh = new THREE.Mesh(this.fogPuffGeo, this.fogMat);
      const a = (i / puffCount) * Math.PI * 2 + Math.random() * 0.4;
      const dist = i === 0 ? 0 : baseRadius * (0.34 + Math.random() * 0.25);
      const sx = baseRadius * (0.48 + Math.random() * 0.22);
      const sy = 10 + Math.random() * 6;
      mesh.position.set(Math.cos(a) * dist, sy * 0.42, Math.sin(a) * dist);
      mesh.scale.set(sx, sy, sx * (0.85 + Math.random() * 0.3));
      g.add(mesh);
      puffs.push(mesh);
    }

    const ang = Math.random() * Math.PI * 2;
    const speed = 1.1 + Math.random() * 0.9;
    const haz: FogBankHazard = {
      id: this.nextId++,
      group: g,
      puffs,
      x,
      z,
      vx: Math.cos(ang) * speed,
      vz: Math.sin(ang) * speed,
      radius: baseRadius,
      life: 0,
      maxLife: 95 + Math.random() * 40,
      phase: Math.random() * Math.PI * 2,
    };
    g.position.set(x, 0, z);
    this.group.add(g);
    this.fogBanks.push(haz);
    return haz;
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    stormFactor: number,
    nightFactor: number,
    baseFogColor: THREE.Color,
    fogDensity = 0.0005,
    lightningFlash = 0,
    stormScale = 1.0,
    camX = playerX,
    camZ = playerZ
  ): void {
    // Dynamically tint fog banks to match sky/lightning/night atmosphere
    this.fogMat.color.copy(baseFogColor).lerp(_fogTintColor, 0.35);
    this.fogMat.opacity = THREE.MathUtils.lerp(0.24, 0.16, nightFactor);

    // Dynamic spawning capped for mobile 60 FPS
    const maxSpouts = this.isLowSpec ? 1 : stormFactor > 0.35 ? 2 : 1;
    const maxFogs = this.isLowSpec ? 1 : 2;

    this.spoutTimer -= dt;
    if (this.spoutTimer <= 0) {
      this.spoutTimer = stormFactor > 0.35 ? 16 : 28;
      if (this.waterspouts.length < maxSpouts) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 145 + Math.random() * 120;
        this.spawnWaterspout(playerX + Math.cos(ang) * dist, playerZ + Math.sin(ang) * dist);
      }
    }

    this.fogTimer -= dt;
    if (this.fogTimer <= 0) {
      this.fogTimer = 24;
      if (this.fogBanks.length < maxFogs) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * 130;
        this.spawnFogBank(playerX + Math.cos(ang) * dist, playerZ + Math.sin(ang) * dist);
      }
    }

    const lodDistThreshold = this.isLowSpec ? 130 : 195;
    const sprayMaxDist = this.isLowSpec ? 165 : 245;

    for (let i = this.waterspouts.length - 1; i >= 0; i--) {
      const w = this.waterspouts[i];
      w.life += dt;
      w.x += (w.vx + Math.sin(elapsed * 0.4 + w.phase) * 2.2) * dt;
      w.z += (w.vz + Math.cos(elapsed * 0.36 + w.phase) * 2.2) * dt;

      const distToPlayer = Math.hypot(w.x - playerX, w.z - playerZ);
      if (w.life >= w.maxLife || distToPlayer > 480) {
        this.group.remove(w.group);
        w.coreMat.dispose();
        w.sheathMat.dispose();
        w.collarMat.dispose();
        w.vortexMat.dispose();
        this.waterspouts.splice(i, 1);
        continue;
      }

      const fade =
        w.life < 4
          ? w.life / 4
          : w.life > w.maxLife - 5
          ? Math.max(0, (w.maxLife - w.life) / 5)
          : 1;

      const distToCam = Math.hypot(w.x - camX, w.z - camZ);
      const useLowLod = distToCam > lodDistThreshold;
      w.highGroup.visible = !useLowLod;
      w.lodGroup.visible = useLowLod;

      const waveH = sampleGerstnerWave(w.x, w.z, elapsed, stormScale).height;
      w.group.position.set(w.x, waveH - 0.15, w.z);
      w.vortexDisk.position.y = 0.32;

      const detailLevel = !useLowLod && !this.isLowSpec ? 1.0 : 0.0;
      const syncUniforms = (mat: THREE.ShaderMaterial, hasDetail: boolean) => {
        const u = mat.uniforms;
        u.uTime.value = elapsed;
        u.uFade.value = fade;
        u.uNightFactor.value = nightFactor;
        u.uLightningFlash.value = lightningFlash;
        (u.uFogColor.value as THREE.Color).copy(baseFogColor);
        u.uFogDensity.value = fogDensity;
        if (hasDetail) {
          u.uDetail.value = detailLevel;
          u.uStormFactor.value = stormFactor;
        }
      };

      syncUniforms(w.coreMat, true);
      syncUniforms(w.sheathMat, true);
      syncUniforms(w.collarMat, false);
      syncUniforms(w.vortexMat, false);

      // Spawn pooled upward-spiraling sea spray particles around base vortex (LOD distance gated)
      if (distToCam < sprayMaxDist && fade > 0.25) {
        const interval = useLowLod || this.isLowSpec ? 0.095 : 0.055;
        w.sprayAccum += dt;
        if (w.sprayAccum >= interval) {
          w.sprayAccum = 0;
          this.spawnBaseSprayBurst(w, waveH, this.isLowSpec ? 2 : useLowLod ? 2 : 4);
        }
      }
    }

    // Update pooled upward-spiraling spray particles
    for (let i = this.sprayActiveCount - 1; i >= 0; i--) {
      const idx = this.sprayActiveList[i];
      const sp = this.sprayPool[idx];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.sprayFreeStack[this.sprayFreeTop++] = idx;
        this.sprayActiveList[i] = this.sprayActiveList[--this.sprayActiveCount];
        continue;
      }

      // Sync center if parent waterspout is still drifting nearby
      for (let wi = 0; wi < this.waterspouts.length; wi++) {
        if (this.waterspouts[wi].id === sp.spoutId) {
          sp.cx = this.waterspouts[wi].x;
          sp.cz = this.waterspouts[wi].z;
          break;
        }
      }

      sp.ang += sp.angVel * dt;
      sp.radialDist += sp.radialVel * dt;
      sp.radialVel *= Math.exp(-1.35 * dt);
      sp.vy -= 11.5 * dt;
      sp.y += sp.vy * dt;
      sp.x = sp.cx + Math.cos(sp.ang) * sp.radialDist;
      sp.z = sp.cz + Math.sin(sp.ang) * sp.radialDist;

      const t = sp.age / sp.maxAge;
      const easeOut = 1 - (1 - t) * (1 - t);
      const sc = sp.startScale + (sp.endScale - sp.startScale) * easeOut;
      const fadeIn = t < 0.12 ? t / 0.12 : 1.0;
      const alpha = sp.startOpacity * fadeIn * Math.pow(1 - t, 1.35);

      const o3 = i * 3;
      const o2 = i * 2;
      this.sPos[o3] = sp.x;
      this.sPos[o3 + 1] = sp.y;
      this.sPos[o3 + 2] = sp.z;
      this.sScaleAlpha[o2] = sc;
      this.sScaleAlpha[o2 + 1] = alpha;
    }

    this.sprayGeo.instanceCount = this.sprayActiveCount;
    if (this.sprayActiveCount > 0) {
      (this.sprayGeo.attributes.aPos as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.sprayGeo.attributes.aScaleAlpha as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
    const su = this.sprayMat.uniforms;
    (su.uFogColor.value as THREE.Color).copy(baseFogColor);
    su.uFogDensity.value = fogDensity;
    su.uNightFactor.value = nightFactor;

    for (let i = this.fogBanks.length - 1; i >= 0; i--) {
      const f = this.fogBanks[i];
      f.life += dt;
      f.x += f.vx * dt;
      f.z += f.vz * dt;

      const dist = Math.hypot(f.x - playerX, f.z - playerZ);
      if (f.life >= f.maxLife || dist > 520) {
        this.group.remove(f.group);
        this.fogBanks.splice(i, 1);
        continue;
      }

      const fade =
        f.life < 5
          ? f.life / 5
          : f.life > f.maxLife - 6
          ? Math.max(0, (f.maxLife - f.life) / 6)
          : 1;
      f.group.position.set(f.x, 0, f.z);
      f.group.scale.set(fade, fade, fade);
      f.group.rotation.y += dt * 0.045;
    }
  }

  public isPointInFog(x: number, z: number): boolean {
    for (let i = 0; i < this.fogBanks.length; i++) {
      const f = this.fogBanks[i];
      const dx = x - f.x;
      const dz = z - f.z;
      const r = f.radius * 0.92;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  /**
   * Computes swirling waterspout center-pull force, rudder struggle, wind intensity, camera tremor, and hull vortex damage.
   */
  public evaluateWaterspoutEffect(
    x: number,
    z: number
  ): {
    pullX: number;
    pullZ: number;
    steerJitter: number;
    damagePerSec: number;
    active: boolean;
    proximityStrength: number;
    cameraTremor: number;
  } {
    let bestProx = 0;
    for (let i = 0; i < this.waterspouts.length; i++) {
      const w = this.waterspouts[i];
      const dx = x - w.x;
      const dz = z - w.z;
      const dist = Math.hypot(dx, dz);
      const windZoneR = w.radius * 3.4; // ~95m wind & tremor approach zone
      const pullZoneR = w.radius * 2.15; // ~60m strong suction & vortex drag zone

      if (dist < windZoneR) {
        const prox = 1 - dist / windZoneR;
        if (prox > bestProx) bestProx = prox;
      }

      if (dist < pullZoneR && dist > 0.1) {
        const strength = 1 - dist / pullZoneR;
        const nx = dx / dist;
        const nz = dz / dist;
        // Tangential whirlpool spin + strong inward suction pulling the ship toward the vortex eye
        const tangX = -nz;
        const tangZ = nx;
        const inner = dist < w.radius * 0.92;
        return {
          pullX: (tangX * 15.5 - nx * (8.5 + 8.5 * strength)) * strength,
          pullZ: (tangZ * 15.5 - nz * (8.5 + 8.5 * strength)) * strength,
          steerJitter: Math.sin(w.life * 6.5 + w.phase) * 0.95 * strength,
          damagePerSec: inner ? 30 * strength : 0,
          active: true,
          proximityStrength: Math.max(bestProx, strength),
          cameraTremor: 0.05 + strength * 0.17,
        };
      }
    }

    return {
      pullX: 0,
      pullZ: 0,
      steerJitter: 0,
      damagePerSec: 0,
      active: false,
      proximityStrength: bestProx,
      cameraTremor: bestProx > 0.12 ? bestProx * 0.075 : 0,
    };
  }

  public getHudBlips(): HazardHudBlip[] {
    const out: HazardHudBlip[] = [];
    for (let i = 0; i < this.waterspouts.length; i++) {
      const w = this.waterspouts[i];
      out.push({ id: w.id, kind: 'waterspout', x: w.x, z: w.z, radius: w.radius });
    }
    for (let i = 0; i < this.fogBanks.length; i++) {
      const f = this.fogBanks[i];
      out.push({ id: f.id, kind: 'fog', x: f.x, z: f.z, radius: f.radius });
    }
    return out;
  }

  public dispose(): void {
    this.clear();
    this.funnelHighGeo.dispose();
    this.funnelLodGeo.dispose();
    this.cloudCollarGeo.dispose();
    this.cloudCollarLodGeo.dispose();
    this.vortexDiskGeo.dispose();
    this.fogPuffGeo.dispose();
    this.fogMat.dispose();
    this.sprayGeo.dispose();
    this.sprayMat.dispose();
  }
}
