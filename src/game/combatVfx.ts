import * as THREE from 'three';
import { sampleGerstnerWave } from './ocean';

// Particle kinds encoded into instanced float attribute `aKind`:
// 0 = Volumetric Gunpowder Smoke
// 1 = Muzzle Flash & Impact Sparks (HDR emissive orange/gold)
// 2 = Water Splash Plume / Droplets
// 3 = Cannonball Air / Smoke Trail
// 4 = Dark Wood Splinters
const KIND_SMOKE = 0;
const KIND_FIRE_SPARK = 1;
const KIND_WATER = 2;
const KIND_TRAIL = 3;
const KIND_SPLINTER = 4;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPos;
  attribute vec2 aScale;
  attribute vec2 aRotAlpha;
  attribute vec3 aColor;
  attribute float aKind;

  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vAspect;
  varying float vFogFactor;

  void main() {
    vUv = uv;
    vColor = aColor;
    vAlpha = aRotAlpha.y;
    vKind = aKind;
    vAspect = aScale.y / max(0.05, aScale.x);

    vec4 mvCenter = viewMatrix * vec4(aPos, 1.0);
    float dist = max(1.0, -mvCenter.z);
    vFogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);

    float rot = aRotAlpha.x;
    float c = cos(rot);
    float s = sin(rot);
    vec2 local = position.xy * aScale;
    vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
    mvCenter.xy += rotated;

    gl_Position = projectionMatrix * mvCenter;
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uFogColor;
  uniform vec3 uSunDir;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vAspect;
  varying float vFogFactor;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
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
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.02 && vKind < 3.5) discard;

    vec3 outCol = vColor;
    float alpha = 0.0;

    if (vKind < 0.5) {
      // 0: Volumetric billowing gunpowder smoke
      float n = noise2D(vUv * 4.2 + vec2(vColor.r * 3.1, vColor.b * 2.7)) * 0.65
              + noise2D(vUv * 8.4 - 1.7) * 0.35;
      float radial = 1.0 - smoothstep(0.28, 0.96, r + (n - 0.5) * 0.38);
      // Soft top/sunlit puff volume shading
      float topShade = clamp(0.68 + p.y * 0.24 + (n - 0.45) * 0.22, 0.42, 1.15);
      float dayLit = mix(0.32, 1.0, 1.0 - uNightFactor * 0.72);
      outCol = vColor * topShade * dayLit;
      alpha = radial * vAlpha;
    } else if (vKind < 1.5) {
      // 1: Incandescent HDR muzzle flash & impact sparks
      float ang = atan(p.y, p.x);
      float rays = 0.76 + 0.24 * cos(ang * 4.0) * cos(ang * 3.0);
      float core = 1.0 - smoothstep(0.0, 0.55, r);
      float glow = (1.0 - smoothstep(0.08, 0.96, r)) * rays;
      outCol = mix(vColor, vColor * 1.45 + vec3(0.45, 0.35, 0.12), core);
      alpha = clamp(core * 1.1 + glow * 0.75, 0.0, 1.0) * vAlpha;
    } else if (vKind < 2.5) {
      // 2: Water splash column & aerated sea spray droplets
      float n = noise2D(vec2(vUv.x * 5.0, vUv.y * 3.2) + vColor.gb * 4.1);
      if (vAspect > 1.7) {
        // Tall vertical water column silhouette: wider frothy base, tapering spray crown
        float taper = mix(0.86, 0.32, vUv.y);
        float xDist = abs(p.x) / max(0.22, taper);
        float edgeN = (n - 0.5) * 0.42;
        float colMask = (1.0 - smoothstep(0.35, 0.98, xDist + edgeN))
                      * smoothstep(0.0, 0.12, vUv.y)
                      * (1.0 - smoothstep(0.58, 1.0, vUv.y));
        float streaks = 0.78 + 0.34 * noise2D(vec2(vUv.x * 11.0, vUv.y * 4.5));
        outCol = vColor * streaks * mix(0.45, 1.05, 1.0 - uNightFactor * 0.65);
        alpha = colMask * vAlpha;
      } else {
        // Frothy water droplet cluster
        float dropMask = 1.0 - smoothstep(0.18, 0.92, r + (n - 0.5) * 0.44);
        outCol = vColor * mix(0.45, 1.04, 1.0 - uNightFactor * 0.65);
        alpha = dropMask * vAlpha;
      }
    } else if (vKind < 3.5) {
      // 3: Cannonball air / smoke trail
      float n = noise2D(vUv * 4.8 + vColor.rb * 2.0);
      float trail = 1.0 - smoothstep(0.12, 0.90, r + (n - 0.5) * 0.25);
      outCol = vColor * mix(0.42, 1.0, 1.0 - uNightFactor * 0.65);
      alpha = trail * trail * vAlpha;
    } else {
      // 4: Angular dark wood splinter shard
      float jagged = 1.0 - smoothstep(0.35, 0.85, abs(p.x) * 1.45 + abs(p.y) * 0.38);
      float tip = 1.0 - smoothstep(0.65, 1.0, abs(p.y) + abs(p.x) * 0.25);
      float grain = 0.75 + 0.3 * hash21(floor(vUv * vec2(8.0, 2.0)));
      outCol = vColor * grain * mix(0.35, 1.0, 1.0 - uNightFactor * 0.7);
      alpha = jagged * tip * vAlpha;
    }

    if (alpha < 0.015) discard;
    outCol = mix(outCol, uFogColor, clamp(vFogFactor * 0.88, 0.0, 1.0));
    gl_FragColor = vec4(outCol, alpha);
  }
`;

const RING_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPos;
  attribute float aScale;
  attribute vec2 aProgressAlpha;

  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying float vProgress;
  varying float vAlpha;
  varying float vFogFactor;

  void main() {
    vUv = uv;
    vProgress = aProgressAlpha.x;
    vAlpha = aProgressAlpha.y;

    // Horizontal XZ plane anchored on ocean surface
    vec3 worldPos = aPos + vec3(position.x * aScale, 0.0, position.y * aScale);
    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    float dist = max(1.0, -mvPos.z);
    vFogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const RING_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying float vProgress;
  varying float vAlpha;
  varying float vFogFactor;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2D(vec2 p) {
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
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    // Lacy broken foam ring expanding outward from impact center
    float n = noise2D(p * 7.5 + vProgress * 2.2) * 0.65 + noise2D(p * 15.0 - 1.4) * 0.35;
    float outerRadius = mix(0.24, 0.92, vProgress);
    float ringBand = exp(-pow((r - outerRadius) / mix(0.11, 0.065, vProgress), 2.0));
    float innerRipple = exp(-pow((r - outerRadius * 0.64) / 0.055, 2.0)) * 0.55;
    float foamLace = smoothstep(0.28, 0.72, n + ringBand * 0.32);

    float alpha = (ringBand + innerRipple) * foamLace * vAlpha * (1.0 - smoothstep(0.84, 1.0, r));
    if (alpha < 0.015) discard;

    vec3 foamCol = mix(vec3(0.86, 0.95, 1.0), vec3(0.98, 0.99, 1.0), foamLace);
    foamCol *= mix(0.45, 1.0, 1.0 - uNightFactor * 0.68);
    foamCol = mix(foamCol, uFogColor, clamp(vFogFactor * 0.85, 0.0, 1.0));

    gl_FragColor = vec4(foamCol, alpha);
  }
`;

interface PooledParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  startScaleX: number;
  endScaleX: number;
  startScaleY: number;
  endScaleY: number;
  rot: number;
  rotVel: number;
  startOpacity: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
  drag: number;
  windFollow: number;
  kind: number;
}

interface PooledWaterRing {
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
}

interface PooledVortex {
  x: number;
  z: number;
  age: number;
  maxAge: number;
  baseScale: number;
  spinSign: number;
}

interface PooledDebris {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  rotVelX: number;
  rotVelY: number;
  scale: number;
  age: number;
  maxAge: number;
  phase: number;
  isBarrel: boolean;
}

interface PooledFlashLight {
  light: THREE.PointLight;
  age: number;
  maxAge: number;
  peakIntensity: number;
}

const VORTEX_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPos;
  attribute float aScale;
  attribute vec3 aProgressAlphaSpin;

  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vUv;
  varying float vProgress;
  varying float vAlpha;
  varying float vSpin;
  varying float vFogFactor;

  void main() {
    vUv = uv;
    vProgress = aProgressAlphaSpin.x;
    vAlpha = aProgressAlphaSpin.y;
    vSpin = aProgressAlphaSpin.z;

    vec3 worldPos = aPos + vec3(position.x * aScale, 0.0, position.y * aScale);
    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    float dist = max(1.0, -mvPos.z);
    vFogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const VORTEX_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uNightFactor;

  varying vec2 vUv;
  varying float vProgress;
  varying float vAlpha;
  varying float vSpin;
  varying float vFogFactor;

  float vHash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vNoise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(vHash21(i), vHash21(i + vec2(1.0, 0.0)), f.x),
      mix(vHash21(i + vec2(0.0, 1.0)), vHash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float ang = atan(p.y, p.x);
    float swirlAng = ang + vSpin * (5.2 / (0.28 + r));
    vec2 swirlUv = vec2(cos(swirlAng), sin(swirlAng)) * r;

    float n1 = vNoise2D(swirlUv * 6.5 + vec2(vProgress * 3.0, -vProgress * 2.0));
    float n2 = vNoise2D(swirlUv * 14.0 - vProgress * 4.5);
    float spiralArms = 0.5 + 0.5 * sin(ang * 4.0 + r * 14.0 - vSpin * 8.0);
    float innerCore = exp(-pow((r - 0.14) / 0.13, 2.0)) * 0.95;
    float midSwirl = smoothstep(0.06, 0.34, r) * (1.0 - smoothstep(0.55, 0.98, r)) * (0.45 + 0.55 * spiralArms);
    float outerRing = exp(-pow((r - mix(0.45, 0.88, min(1.0, vProgress * 1.4))) / 0.11, 2.0)) * 0.72;

    float lace = smoothstep(0.26, 0.76, n1 * 0.65 + n2 * 0.35 + spiralArms * 0.22);
    float alpha = (innerCore * 0.9 + midSwirl * 0.85 + outerRing) * lace * vAlpha * (1.0 - smoothstep(0.84, 1.0, r));
    if (alpha < 0.015) discard;

    vec3 foamCol = mix(vec3(0.76, 0.90, 0.96), vec3(0.97, 0.99, 1.0), lace);
    foamCol *= mix(0.42, 1.0, 1.0 - uNightFactor * 0.68);
    foamCol = mix(foamCol, uFogColor, clamp(vFogFactor * 0.85, 0.0, 1.0));
    gl_FragColor = vec4(foamCol, alpha);
  }
`;

const _dPos = new THREE.Vector3();
const _dQuat = new THREE.Quaternion();
const _dEuler = new THREE.Euler();
const _dScale = new THREE.Vector3();
const _dMat = new THREE.Matrix4();

export class CombatVfxSystem {
  private maxParticles: number;
  private pool: PooledParticle[];
  private freeStack: Int32Array;
  private freeTop: number;
  private activeList: Int32Array;
  private activeCount = 0;
  private recycleCursor = 0;

  private iPos: Float32Array;
  private iScale: Float32Array;
  private iRotAlpha: Float32Array;
  private iColor: Float32Array;
  private iKind: Float32Array;
  private particleGeo: THREE.InstancedBufferGeometry;
  private particleMat: THREE.ShaderMaterial;
  private particleMesh: THREE.Mesh;

  private maxRings: number;
  private ringPool: PooledWaterRing[];
  private ringFreeStack: Int32Array;
  private ringFreeTop: number;
  private ringActiveList: Int32Array;
  private ringActiveCount = 0;
  private ringRecycleCursor = 0;

  private rPos: Float32Array;
  private rScale: Float32Array;
  private rProgressAlpha: Float32Array;
  private ringGeo: THREE.InstancedBufferGeometry;
  private ringMat: THREE.ShaderMaterial;
  private ringMesh: THREE.Mesh;

  private maxVortices: number;
  private vortexPool: PooledVortex[];
  private vortexFreeStack: Int32Array;
  private vortexFreeTop: number;
  private vortexActiveList: Int32Array;
  private vortexActiveCount = 0;
  private vortexRecycleCursor = 0;
  private vPos: Float32Array;
  private vScale: Float32Array;
  private vPAS: Float32Array;
  private vortexGeo: THREE.InstancedBufferGeometry;
  private vortexMat: THREE.ShaderMaterial;
  private vortexMesh: THREE.Mesh;

  private maxBarrels: number;
  private maxPlanks: number;
  private barrelPool: PooledDebris[];
  private barrelFreeStack: Int32Array;
  private barrelFreeTop: number;
  private barrelActiveList: Int32Array;
  private barrelActiveCount = 0;
  private barrelRecycleCursor = 0;
  private plankPool: PooledDebris[];
  private plankFreeStack: Int32Array;
  private plankFreeTop: number;
  private plankActiveList: Int32Array;
  private plankActiveCount = 0;
  private plankRecycleCursor = 0;
  private barrelGeo: THREE.BufferGeometry;
  private plankGeo: THREE.BufferGeometry;
  private wreckWoodMat: THREE.MeshStandardMaterial;
  private barrelMesh: THREE.InstancedMesh;
  private plankMesh: THREE.InstancedMesh;

  private flashLights: PooledFlashLight[];
  private flashLightCursor = 0;

  constructor(scene: THREE.Scene, isLowSpec: boolean) {
    // 1. Pre-allocate Pooled Billboard Particle System (single draw call)
    this.maxParticles = isLowSpec ? 540 : 1080;
    this.pool = new Array<PooledParticle>(this.maxParticles);
    this.freeStack = new Int32Array(this.maxParticles);
    this.activeList = new Int32Array(this.maxParticles);
    for (let i = 0; i < this.maxParticles; i++) {
      this.pool[i] = {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        startScaleX: 1,
        endScaleX: 1,
        startScaleY: 1,
        endScaleY: 1,
        rot: 0,
        rotVel: 0,
        startOpacity: 1,
        r: 1,
        g: 1,
        b: 1,
        gravity: 0,
        drag: 0,
        windFollow: 0,
        kind: 0,
      };
      this.freeStack[i] = this.maxParticles - 1 - i;
    }
    this.freeTop = this.maxParticles;

    const basePlane = new THREE.PlaneGeometry(1, 1);
    this.particleGeo = new THREE.InstancedBufferGeometry();
    this.particleGeo.index = basePlane.index!.clone();
    this.particleGeo.attributes.position = basePlane.attributes.position.clone();
    this.particleGeo.attributes.uv = basePlane.attributes.uv.clone();
    basePlane.dispose();

    this.iPos = new Float32Array(this.maxParticles * 3);
    this.iScale = new Float32Array(this.maxParticles * 2);
    this.iRotAlpha = new Float32Array(this.maxParticles * 2);
    this.iColor = new Float32Array(this.maxParticles * 3);
    this.iKind = new Float32Array(this.maxParticles);

    const posAttr = new THREE.InstancedBufferAttribute(this.iPos, 3).setUsage(THREE.DynamicDrawUsage);
    const scaleAttr = new THREE.InstancedBufferAttribute(this.iScale, 2).setUsage(THREE.DynamicDrawUsage);
    const rotAlphaAttr = new THREE.InstancedBufferAttribute(this.iRotAlpha, 2).setUsage(THREE.DynamicDrawUsage);
    const colorAttr = new THREE.InstancedBufferAttribute(this.iColor, 3).setUsage(THREE.DynamicDrawUsage);
    const kindAttr = new THREE.InstancedBufferAttribute(this.iKind, 1).setUsage(THREE.DynamicDrawUsage);

    this.particleGeo.setAttribute('aPos', posAttr);
    this.particleGeo.setAttribute('aScale', scaleAttr);
    this.particleGeo.setAttribute('aRotAlpha', rotAlphaAttr);
    this.particleGeo.setAttribute('aColor', colorAttr);
    this.particleGeo.setAttribute('aKind', kindAttr);
    this.particleGeo.instanceCount = 0;

    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      uniforms: {
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.0011 },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4) },
        uNightFactor: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
    });

    this.particleMesh = new THREE.Mesh(this.particleGeo, this.particleMat);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.renderOrder = 4;
    scene.add(this.particleMesh);

    // 2. Pre-allocate Pooled Water-Surface Foam Ripple Ring System (single draw call)
    this.maxRings = isLowSpec ? 28 : 56;
    this.ringPool = new Array<PooledWaterRing>(this.maxRings);
    this.ringFreeStack = new Int32Array(this.maxRings);
    this.ringActiveList = new Int32Array(this.maxRings);
    for (let i = 0; i < this.maxRings; i++) {
      this.ringPool[i] = {
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 8,
        startOpacity: 0.85,
      };
      this.ringFreeStack[i] = this.maxRings - 1 - i;
    }
    this.ringFreeTop = this.maxRings;

    const ringPlane = new THREE.PlaneGeometry(1, 1);
    this.ringGeo = new THREE.InstancedBufferGeometry();
    this.ringGeo.index = ringPlane.index!.clone();
    this.ringGeo.attributes.position = ringPlane.attributes.position.clone();
    this.ringGeo.attributes.uv = ringPlane.attributes.uv.clone();
    ringPlane.dispose();

    this.rPos = new Float32Array(this.maxRings * 3);
    this.rScale = new Float32Array(this.maxRings);
    this.rProgressAlpha = new Float32Array(this.maxRings * 2);

    this.ringGeo.setAttribute(
      'aPos',
      new THREE.InstancedBufferAttribute(this.rPos, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.ringGeo.setAttribute(
      'aScale',
      new THREE.InstancedBufferAttribute(this.rScale, 1).setUsage(THREE.DynamicDrawUsage)
    );
    this.ringGeo.setAttribute(
      'aProgressAlpha',
      new THREE.InstancedBufferAttribute(this.rProgressAlpha, 2).setUsage(THREE.DynamicDrawUsage)
    );
    this.ringGeo.instanceCount = 0;

    this.ringMat = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX_SHADER,
      fragmentShader: RING_FRAGMENT_SHADER,
      uniforms: {
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.0011 },
        uNightFactor: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.ringMesh.frustumCulled = false;
    this.ringMesh.renderOrder = 3;
    scene.add(this.ringMesh);

    // 3. Pre-allocate Pooled Water-Surface Foam Vortex Pool (single draw call)
    this.maxVortices = isLowSpec ? 8 : 16;
    this.vortexPool = new Array<PooledVortex>(this.maxVortices);
    this.vortexFreeStack = new Int32Array(this.maxVortices);
    this.vortexActiveList = new Int32Array(this.maxVortices);
    for (let i = 0; i < this.maxVortices; i++) {
      this.vortexPool[i] = { x: 0, z: 0, age: 0, maxAge: 12, baseScale: 16, spinSign: 1 };
      this.vortexFreeStack[i] = this.maxVortices - 1 - i;
    }
    this.vortexFreeTop = this.maxVortices;

    const vPlane = new THREE.PlaneGeometry(1, 1);
    this.vortexGeo = new THREE.InstancedBufferGeometry();
    this.vortexGeo.index = vPlane.index!.clone();
    this.vortexGeo.attributes.position = vPlane.attributes.position.clone();
    this.vortexGeo.attributes.uv = vPlane.attributes.uv.clone();
    vPlane.dispose();

    this.vPos = new Float32Array(this.maxVortices * 3);
    this.vScale = new Float32Array(this.maxVortices);
    this.vPAS = new Float32Array(this.maxVortices * 3);

    this.vortexGeo.setAttribute(
      'aPos',
      new THREE.InstancedBufferAttribute(this.vPos, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.vortexGeo.setAttribute(
      'aScale',
      new THREE.InstancedBufferAttribute(this.vScale, 1).setUsage(THREE.DynamicDrawUsage)
    );
    this.vortexGeo.setAttribute(
      'aProgressAlphaSpin',
      new THREE.InstancedBufferAttribute(this.vPAS, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.vortexGeo.instanceCount = 0;

    this.vortexMat = new THREE.ShaderMaterial({
      vertexShader: VORTEX_VERTEX_SHADER,
      fragmentShader: VORTEX_FRAGMENT_SHADER,
      uniforms: {
        uFogColor: { value: new THREE.Color(0x8dc9e6) },
        uFogDensity: { value: 0.0011 },
        uNightFactor: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.vortexMesh = new THREE.Mesh(this.vortexGeo, this.vortexMat);
    this.vortexMesh.frustumCulled = false;
    this.vortexMesh.renderOrder = 3;
    scene.add(this.vortexMesh);

    // 4. Pre-allocate Pooled Floating Wreckage Debris (Oak Barrels & Broken Planks — 2 instanced draw calls)
    this.maxBarrels = isLowSpec ? 18 : 36;
    this.maxPlanks = isLowSpec ? 28 : 56;

    const initDebrisList = (count: number, isBarrel: boolean): {
      pool: PooledDebris[];
      freeStack: Int32Array;
      activeList: Int32Array;
    } => {
      const pool = new Array<PooledDebris>(count);
      const freeStack = new Int32Array(count);
      const activeList = new Int32Array(count);
      for (let i = 0; i < count; i++) {
        pool[i] = {
          x: 0,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rotX: 0,
          rotY: 0,
          rotZ: 0,
          rotVelX: 0,
          rotVelY: 0,
          scale: 1,
          age: 0,
          maxAge: 14,
          phase: 0,
          isBarrel,
        };
        freeStack[i] = count - 1 - i;
      }
      return { pool, freeStack, activeList };
    };

    const barrelsInit = initDebrisList(this.maxBarrels, true);
    this.barrelPool = barrelsInit.pool;
    this.barrelFreeStack = barrelsInit.freeStack;
    this.barrelActiveList = barrelsInit.activeList;
    this.barrelFreeTop = this.maxBarrels;

    const planksInit = initDebrisList(this.maxPlanks, false);
    this.plankPool = planksInit.pool;
    this.plankFreeStack = planksInit.freeStack;
    this.plankActiveList = planksInit.activeList;
    this.plankFreeTop = this.maxPlanks;

    // Bulged oak barrel profile via LatheGeometry
    const barrelPts = [
      new THREE.Vector2(0.01, -0.52),
      new THREE.Vector2(0.32, -0.52),
      new THREE.Vector2(0.42, -0.22),
      new THREE.Vector2(0.44, 0.0),
      new THREE.Vector2(0.42, 0.22),
      new THREE.Vector2(0.32, 0.52),
      new THREE.Vector2(0.01, 0.52),
    ];
    this.barrelGeo = new THREE.LatheGeometry(barrelPts, 8);
    this.plankGeo = new THREE.BoxGeometry(0.46, 0.13, 2.75);
    this.wreckWoodMat = new THREE.MeshStandardMaterial({
      color: 0x4f3521,
      roughness: 0.86,
      metalness: 0.06,
    });

    this.barrelMesh = new THREE.InstancedMesh(this.barrelGeo, this.wreckWoodMat, this.maxBarrels);
    this.barrelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.barrelMesh.count = 0;
    this.barrelMesh.frustumCulled = false;
    scene.add(this.barrelMesh);

    this.plankMesh = new THREE.InstancedMesh(this.plankGeo, this.wreckWoodMat, this.maxPlanks);
    this.plankMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.plankMesh.count = 0;
    this.plankMesh.frustumCulled = false;
    scene.add(this.plankMesh);

    // 5. Pre-allocate Pooled PointLights for Muzzle Blasts & Heavy Hull Impacts (zero mid-battle light creation)
    const flashLightCount = isLowSpec ? 2 : 3;
    this.flashLights = new Array<PooledFlashLight>(flashLightCount);
    for (let i = 0; i < flashLightCount; i++) {
      const light = new THREE.PointLight(0xffa438, 0, 56, 1.45);
      scene.add(light);
      this.flashLights[i] = {
        light,
        age: 0,
        maxAge: 0,
        peakIntensity: 0,
      };
    }
  }

  private acquireParticle(): PooledParticle {
    let idx: number;
    if (this.freeTop > 0) {
      idx = this.freeStack[--this.freeTop];
      this.activeList[this.activeCount++] = idx;
    } else {
      // Recycle active slots round-robin cleanly without any allocation
      if (this.recycleCursor >= this.activeCount) this.recycleCursor = 0;
      idx = this.activeList[this.recycleCursor++];
    }
    return this.pool[idx];
  }

  private acquireRing(): PooledWaterRing {
    let idx: number;
    if (this.ringFreeTop > 0) {
      idx = this.ringFreeStack[--this.ringFreeTop];
      this.ringActiveList[this.ringActiveCount++] = idx;
    } else {
      if (this.ringRecycleCursor >= this.ringActiveCount) this.ringRecycleCursor = 0;
      idx = this.ringActiveList[this.ringRecycleCursor++];
    }
    return this.ringPool[idx];
  }

  private acquireVortex(): PooledVortex {
    let idx: number;
    if (this.vortexFreeTop > 0) {
      idx = this.vortexFreeStack[--this.vortexFreeTop];
      this.vortexActiveList[this.vortexActiveCount++] = idx;
    } else {
      if (this.vortexRecycleCursor >= this.vortexActiveCount) this.vortexRecycleCursor = 0;
      idx = this.vortexActiveList[this.vortexRecycleCursor++];
    }
    return this.vortexPool[idx];
  }

  private acquireBarrel(): PooledDebris {
    let idx: number;
    if (this.barrelFreeTop > 0) {
      idx = this.barrelFreeStack[--this.barrelFreeTop];
      this.barrelActiveList[this.barrelActiveCount++] = idx;
    } else {
      if (this.barrelRecycleCursor >= this.barrelActiveCount) this.barrelRecycleCursor = 0;
      idx = this.barrelActiveList[this.barrelRecycleCursor++];
    }
    return this.barrelPool[idx];
  }

  private acquirePlank(): PooledDebris {
    let idx: number;
    if (this.plankFreeTop > 0) {
      idx = this.plankFreeStack[--this.plankFreeTop];
      this.plankActiveList[this.plankActiveCount++] = idx;
    } else {
      if (this.plankRecycleCursor >= this.plankActiveCount) this.plankRecycleCursor = 0;
      idx = this.plankActiveList[this.plankRecycleCursor++];
    }
    return this.plankPool[idx];
  }

  /**
   * Triggers a pooled transient PointLight flash at muzzle or impact point (zero allocations).
   */
  public triggerFlashLight(
    x: number,
    y: number,
    z: number,
    peakIntensity = 12,
    duration = 0.14,
    colorHex = 0xffa438
  ): void {
    if (this.flashLights.length === 0) return;
    let slot: PooledFlashLight | null = null;
    for (let i = 0; i < this.flashLights.length; i++) {
      if (this.flashLights[i].maxAge <= 0) {
        slot = this.flashLights[i];
        break;
      }
    }
    if (!slot) {
      slot = this.flashLights[this.flashLightCursor];
      this.flashLightCursor = (this.flashLightCursor + 1) % this.flashLights.length;
    }
    slot.light.position.set(x, y, z);
    slot.light.color.setHex(colorHex);
    slot.light.intensity = peakIntensity;
    slot.peakIntensity = peakIntensity;
    slot.age = 0;
    slot.maxAge = duration;
  }

  /**
   * Muzzle ignition bright yellow-orange flash + layered dark/white wind-drifted gunpowder smoke clouds.
   */
  public spawnMuzzleBlast(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    scale: number,
    shipVelX = 0,
    shipVelZ = 0,
    heavy = false
  ): void {
    const lowBudget = this.maxParticles <= 540;

    // 1. Bright yellow-white inner core + orange outer muzzle flash flare
    const core = this.acquireParticle();
    core.x = x + dirX * 0.24;
    core.y = y + dirY * 0.12;
    core.z = z + dirZ * 0.24;
    core.vx = shipVelX * 0.45 + dirX * 3.6;
    core.vy = dirY * 2.0 + 0.6;
    core.vz = shipVelZ * 0.45 + dirZ * 3.6;
    core.age = 0;
    core.maxAge = heavy ? 0.11 : 0.085;
    core.startScaleX = scale * 1.15;
    core.endScaleX = scale * 1.75;
    core.startScaleY = scale * 1.15;
    core.endScaleY = scale * 1.75;
    core.rot = Math.random() * Math.PI * 2;
    core.rotVel = (Math.random() - 0.5) * 5.0;
    core.startOpacity = 1.0;
    core.r = 3.1;
    core.g = 2.35;
    core.b = 0.92;
    core.gravity = 0;
    core.drag = 4.0;
    core.windFollow = 0.04;
    core.kind = KIND_FIRE_SPARK;

    const flash = this.acquireParticle();
    flash.x = x + dirX * 0.48;
    flash.y = y + dirY * 0.18;
    flash.z = z + dirZ * 0.48;
    flash.vx = shipVelX * 0.45 + dirX * 5.2;
    flash.vy = dirY * 2.6 + 0.8;
    flash.vz = shipVelZ * 0.45 + dirZ * 5.2;
    flash.age = 0;
    flash.maxAge = heavy ? 0.16 : 0.12;
    flash.startScaleX = scale * 1.55;
    flash.endScaleX = scale * 2.45;
    flash.startScaleY = scale * 1.55;
    flash.endScaleY = scale * 2.45;
    flash.rot = Math.random() * Math.PI * 2;
    flash.rotVel = (Math.random() - 0.5) * 4.0;
    flash.startOpacity = 0.94;
    flash.r = 2.65;
    flash.g = 1.12;
    flash.b = 0.22;
    flash.gravity = 0;
    flash.drag = 3.4;
    flash.windFollow = 0.06;
    flash.kind = KIND_FIRE_SPARK;

    // 2. Forward ember sparks spraying from cannon mouth
    const sparkCount = lowBudget ? 1 : heavy ? 3 : 2;
    for (let i = 0; i < sparkCount; i++) {
      const sp = this.acquireParticle();
      sp.x = x + dirX * 0.38;
      sp.y = y;
      sp.z = z + dirZ * 0.38;
      const spd = (15 + Math.random() * 14) * (heavy ? 1.25 : 1.0);
      sp.vx = shipVelX * 0.3 + dirX * spd + (Math.random() - 0.5) * 6.5;
      sp.vy = dirY * spd * 0.4 + 1.8 + Math.random() * 4.5;
      sp.vz = shipVelZ * 0.3 + dirZ * spd + (Math.random() - 0.5) * 6.5;
      sp.age = 0;
      sp.maxAge = 0.16 + Math.random() * 0.12;
      sp.startScaleX = 0.34 * scale;
      sp.endScaleX = 0.08;
      sp.startScaleY = 0.68 * scale;
      sp.endScaleY = 0.15;
      sp.rot = Math.random() * Math.PI * 2;
      sp.rotVel = (Math.random() - 0.5) * 14;
      sp.startOpacity = 0.96;
      sp.r = 2.5;
      sp.g = 1.08 + Math.random() * 0.35;
      sp.b = 0.22;
      sp.gravity = 14;
      sp.drag = 2.5;
      sp.windFollow = 0.15;
      sp.kind = KIND_FIRE_SPARK;
    }

    // 3. Layered dark-grey ignition smoke + pale white/grey billowing gunpowder clouds drifting in wind
    const smokeCount = lowBudget ? (heavy ? 3 : 2) : heavy ? 4 : 3;
    for (let i = 0; i < smokeCount; i++) {
      const sm = this.acquireParticle();
      const isDarkCore = i === 0;
      const pushDist = 0.45 + i * 0.68;
      sm.x = x + dirX * pushDist + (Math.random() - 0.5) * 0.65;
      sm.y = y + (Math.random() - 0.25) * 0.45;
      sm.z = z + dirZ * pushDist + (Math.random() - 0.5) * 0.65;
      const ejectSpd = (7.2 - i * 1.4) + Math.random() * 2.2;
      sm.vx = shipVelX * 0.35 + dirX * ejectSpd + (Math.random() - 0.5) * 2.4;
      sm.vy = (isDarkCore ? 1.0 : 1.55) + Math.random() * 1.45;
      sm.vz = shipVelZ * 0.35 + dirZ * ejectSpd + (Math.random() - 0.5) * 2.4;
      sm.age = 0;
      sm.maxAge = (isDarkCore ? 1.25 : heavy ? 2.1 : 1.65) + Math.random() * 0.55;
      const baseSc = scale * (isDarkCore ? 0.92 : 1.08 + i * 0.26);
      sm.startScaleX = baseSc;
      sm.endScaleX = baseSc * (isDarkCore ? 2.75 : 3.55 + Math.random() * 1.05);
      sm.startScaleY = baseSc;
      sm.endScaleY = baseSc * (isDarkCore ? 2.65 : 3.35 + Math.random() * 0.95);
      sm.rot = Math.random() * Math.PI * 2;
      sm.rotVel = (Math.random() - 0.5) * 0.75;
      sm.startOpacity = isDarkCore ? 0.68 : i === 1 ? 0.56 : 0.44;
      // Layer 0: dark charcoal-grey powder blast; upper layers: billowing pale grey/white gunpowder smoke
      const shade = isDarkCore
        ? 0.28 + Math.random() * 0.10
        : 0.76 + Math.random() * 0.16;
      sm.r = shade;
      sm.g = shade * 0.99;
      sm.b = shade * 0.96;
      sm.gravity = isDarkCore ? -0.85 : -1.22;
      sm.drag = 2.15;
      sm.windFollow = 1.05; // Drifts steadily in scene wind direction
      sm.kind = KIND_SMOKE;
    }
  }

  /**
   * Subtle semi-transparent air/smoke contrail behind airborne cannonballs.
   */
  public spawnProjectileTrail(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    kind: 'broadside' | 'heavy' | 'mortar' | 'chain' | 'fire' | 'grape'
  ): void {
    const tr = this.acquireParticle();
    tr.x = x;
    tr.y = y;
    tr.z = z;
    tr.vx = vx * 0.04 + (Math.random() - 0.5) * 0.45;
    tr.vy = vy * 0.02 + 0.45;
    tr.vz = vz * 0.04 + (Math.random() - 0.5) * 0.45;
    tr.age = 0;
    tr.maxAge =
      kind === 'mortar'
        ? 0.52
        : kind === 'heavy' || kind === 'fire'
        ? 0.4
        : kind === 'grape'
        ? 0.16
        : 0.28;

    const baseSz =
      kind === 'mortar'
        ? 0.78
        : kind === 'heavy'
        ? 0.62
        : kind === 'fire'
        ? 0.52
        : kind === 'grape'
        ? 0.2
        : 0.38;
    tr.startScaleX = baseSz;
    tr.endScaleX = baseSz * (kind === 'grape' ? 1.7 : 2.45);
    tr.startScaleY = baseSz;
    tr.endScaleY = baseSz * (kind === 'grape' ? 1.7 : 2.45);
    tr.rot = Math.random() * Math.PI * 2;
    tr.rotVel = (Math.random() - 0.5) * 1.4;
    tr.startOpacity = kind === 'broadside' ? 0.28 : kind === 'grape' ? 0.24 : kind === 'fire' ? 0.52 : 0.42;

    if (kind === 'fire') {
      tr.r = 1.0;
      tr.g = 0.48;
      tr.b = 0.12;
    } else if (kind === 'heavy') {
      tr.r = 0.98;
      tr.g = 0.32;
      tr.b = 0.22;
    } else if (kind === 'chain') {
      tr.r = 0.48;
      tr.g = 0.78;
      tr.b = 1.0;
    } else if (kind === 'grape') {
      tr.r = 0.98;
      tr.g = 0.82;
      tr.b = 0.36;
    } else {
      tr.r = 0.82;
      tr.g = 0.85;
      tr.b = 0.88;
    }
    tr.gravity = kind === 'fire' ? -0.65 : -0.35;
    tr.drag = 1.6;
    tr.windFollow = 0.55;
    tr.kind = KIND_TRAIL;
  }

  /**
   * Realistic ocean impact splash:
   * - Towering white water geyser column shooting skyward from the surface
   * - Arcing radial water droplets falling under gravity + frothy sea mist base
   * - Expanding & fading sea-surface white foam ripple rings
   */
  public spawnWaterSplash(x: number, y: number, z: number, intensity = 1.0): void {
    const lowBudget = this.maxParticles <= 540;

    // 1. Expanding horizontal foam ripple rings on ocean surface
    const ring = this.acquireRing();
    ring.x = x;
    ring.y = y + 0.18;
    ring.z = z;
    ring.age = 0;
    ring.maxAge = 1.05 + intensity * 0.30;
    ring.startScale = 1.9 * intensity;
    ring.endScale = 10.6 * intensity;
    ring.startOpacity = Math.min(0.95, 0.74 + intensity * 0.12);

    // Secondary concentric inner/trailing ripple ring for realistic wave disturbance
    const innerRing = this.acquireRing();
    innerRing.x = x;
    innerRing.y = y + 0.19;
    innerRing.z = z;
    innerRing.age = 0;
    innerRing.maxAge = intensity >= 1.35 ? 1.45 + intensity * 0.25 : 0.88 + intensity * 0.22;
    innerRing.startScale = (intensity >= 1.35 ? 2.8 : 1.2) * intensity;
    innerRing.endScale = (intensity >= 1.35 ? 14.5 : 7.4) * intensity;
    innerRing.startOpacity = intensity >= 1.35 ? 0.68 : 0.58;

    // 2. Towering upward white water geyser columns
    const colCount = intensity >= 1.8 ? 3 : 2;
    for (let c = 0; c < colCount; c++) {
      const col = this.acquireParticle();
      const spreadX = (Math.random() - 0.5) * 0.75 * intensity;
      const spreadZ = (Math.random() - 0.5) * 0.75 * intensity;
      const startH = 3.2 * intensity;
      const endH = (10.8 + c * 2.6) * intensity;
      col.x = x + spreadX;
      col.y = y + startH * 0.38;
      col.z = z + spreadZ;
      col.vx = spreadX * 1.2;
      col.vy = (6.4 + c * 1.8) * intensity;
      col.vz = spreadZ * 1.2;
      col.age = 0;
      col.maxAge = 0.64 + intensity * 0.18;
      col.startScaleX = 1.45 * intensity;
      col.endScaleX = 3.35 * intensity;
      col.startScaleY = startH;
      col.endScaleY = endH;
      col.rot = (Math.random() - 0.5) * 0.14;
      col.rotVel = 0;
      col.startOpacity = 0.92;
      col.r = 0.95;
      col.g = 0.985;
      col.b = 1.0;
      col.gravity = 16.5;
      col.drag = 1.2;
      col.windFollow = 0.25;
      col.kind = KIND_WATER;
    }

    // 3. Ballistic outward & upward water droplets spraying around impact crown
    const dropCount = lowBudget
      ? intensity >= 1.6
        ? 9
        : 6
      : intensity >= 1.8
      ? 14
      : intensity >= 1.3
      ? 11
      : 8;
    for (let i = 0; i < dropCount; i++) {
      const dr = this.acquireParticle();
      const ang = (i / dropCount) * Math.PI * 2 + Math.random() * 0.45;
      const radialSpd = (3.4 + Math.random() * 5.6) * intensity;
      dr.x = x + Math.cos(ang) * 0.45 * intensity;
      dr.y = y + 0.48;
      dr.z = z + Math.sin(ang) * 0.45 * intensity;
      dr.vx = Math.cos(ang) * radialSpd;
      dr.vy = (10.5 + Math.random() * 9.0) * Math.sqrt(intensity);
      dr.vz = Math.sin(ang) * radialSpd;
      dr.age = 0;
      dr.maxAge = 0.58 + Math.random() * 0.38;
      const sz = (0.68 + Math.random() * 0.72) * Math.sqrt(intensity);
      dr.startScaleX = sz;
      dr.endScaleX = sz * 2.15;
      dr.startScaleY = sz * 1.22;
      dr.endScaleY = sz * 1.95;
      dr.rot = Math.random() * Math.PI * 2;
      dr.rotVel = (Math.random() - 0.5) * 3.5;
      dr.startOpacity = 0.88;
      dr.r = 0.91 + Math.random() * 0.08;
      dr.g = 0.975;
      dr.b = 1.0;
      dr.gravity = 23.0;
      dr.drag = 0.8;
      dr.windFollow = 0.35;
      dr.kind = KIND_WATER;
    }

    // 4. Frothy base spray mist puff lingering briefly on impact surface
    const mist = this.acquireParticle();
    mist.x = x;
    mist.y = y + 0.85 * intensity;
    mist.z = z;
    mist.vx = (Math.random() - 0.5) * 1.2;
    mist.vy = 1.6 * intensity;
    mist.vz = (Math.random() - 0.5) * 1.2;
    mist.age = 0;
    mist.maxAge = 0.65 + intensity * 0.15;
    mist.startScaleX = 2.0 * intensity;
    mist.endScaleX = 5.4 * intensity;
    mist.startScaleY = 1.5 * intensity;
    mist.endScaleY = 3.6 * intensity;
    mist.rot = Math.random() * Math.PI * 2;
    mist.rotVel = (Math.random() - 0.5) * 0.9;
    mist.startOpacity = 0.46;
    mist.r = 0.94;
    mist.g = 0.98;
    mist.b = 1.0;
    mist.gravity = 1.8;
    mist.drag = 2.2;
    mist.windFollow = 0.6;
    mist.kind = KIND_WATER;
  }

  /**
   * Ship hull hit impact: bright orange sparks, flying oak/timber wood splinters, and short-lived black burn smoke.
   */
  public spawnShipHitEffect(
    x: number,
    y: number,
    z: number,
    big: boolean,
    isExplosion = false
  ): void {
    const lowBudget = this.maxParticles <= 540;

    // 1. Bright hot orange impact flash + flying ember sparks
    const sparkCount = lowBudget
      ? isExplosion
        ? big
          ? 7
          : 5
        : big
        ? 5
        : 3
      : isExplosion
      ? big
        ? 10
        : 7
      : big
      ? 8
      : 5;
    for (let i = 0; i < sparkCount; i++) {
      const sp = this.acquireParticle();
      const isCore = i === 0;
      sp.x = x + (Math.random() - 0.5) * (isCore ? 0.3 : 1.4);
      sp.y = y + (Math.random() - 0.2) * (isCore ? 0.3 : 1.1);
      sp.z = z + (Math.random() - 0.5) * (isCore ? 0.3 : 1.4);
      const ang = Math.random() * Math.PI * 2;
      const spd = isCore ? 1.5 : (8.0 + Math.random() * 12.5) * (big ? 1.25 : 1.0);
      sp.vx = Math.cos(ang) * spd;
      sp.vy = isCore ? 1.2 : 4.2 + Math.random() * 8.8;
      sp.vz = Math.sin(ang) * spd;
      sp.age = 0;
      sp.maxAge = isCore
        ? big
          ? 0.16
          : 0.12
        : isExplosion
        ? 0.42 + Math.random() * 0.25
        : 0.26 + Math.random() * 0.18;
      const sz = isCore
        ? big
          ? 2.6
          : 1.85
        : isExplosion
        ? big
          ? 2.2
          : 1.4
        : big
        ? 0.78
        : 0.52;
      sp.startScaleX = sz;
      sp.endScaleX = isCore ? sz * 1.9 : isExplosion ? sz * 1.8 : 0.12;
      sp.startScaleY = isCore ? sz : isExplosion ? sz : sz * 1.45;
      sp.endScaleY = isCore ? sz * 1.9 : isExplosion ? sz * 1.8 : 0.18;
      sp.rot = Math.random() * Math.PI * 2;
      sp.rotVel = (Math.random() - 0.5) * 13;
      sp.startOpacity = 0.98;
      sp.r = 2.7;
      sp.g = isCore ? 1.65 : 0.98 + Math.random() * 0.38;
      sp.b = isCore ? 0.45 : 0.18;
      sp.gravity = isCore ? 0 : isExplosion ? 4.5 : 19.0;
      sp.drag = isCore ? 3.2 : 1.7;
      sp.windFollow = 0.15;
      sp.kind = KIND_FIRE_SPARK;
    }

    // 2. Flying oak/mahogany & torn inner-timber wood splinters
    const splinterCount = lowBudget ? (big ? 7 : 4) : big ? 12 : 7;
    for (let i = 0; i < splinterCount; i++) {
      const wd = this.acquireParticle();
      wd.x = x + (Math.random() - 0.5) * 1.5;
      wd.y = y + Math.random() * 1.2;
      wd.z = z + (Math.random() - 0.5) * 1.5;
      const ang = Math.random() * Math.PI * 2;
      const spd = (5.5 + Math.random() * 10.5) * (big ? 1.25 : 1.0);
      wd.vx = Math.cos(ang) * spd;
      wd.vy = 6.0 + Math.random() * 8.5;
      wd.vz = Math.sin(ang) * spd;
      wd.age = 0;
      wd.maxAge = 0.58 + Math.random() * 0.36;
      const len = 0.78 + Math.random() * 0.78;
      wd.startScaleX = 0.24 + Math.random() * 0.16;
      wd.endScaleX = 0.22;
      wd.startScaleY = len;
      wd.endScaleY = len;
      wd.rot = Math.random() * Math.PI * 2;
      wd.rotVel = (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 11);
      wd.startOpacity = 0.98;
      // Mix dark charred oak hull splinters with fresh pale inner-plank shards for crisp visual pop
      if (i % 3 === 0) {
        wd.r = 0.62;
        wd.g = 0.44;
        wd.b = 0.24;
      } else {
        const tone = 0.22 + Math.random() * 0.14;
        wd.r = tone * 1.28;
        wd.g = tone * 0.84;
        wd.b = tone * 0.52;
      }
      wd.gravity = 23.0;
      wd.drag = 0.38;
      wd.windFollow = 0.1;
      wd.kind = KIND_SPLINTER;
    }

    // 3. Short-lived black charred burn smoke puffs rising from the hit
    const smokeCount = lowBudget
      ? isExplosion
        ? 4
        : 2
      : isExplosion
      ? big
        ? 6
        : 4
      : big
      ? 4
      : 3;
    for (let i = 0; i < smokeCount; i++) {
      const sm = this.acquireParticle();
      sm.x = x + (Math.random() - 0.5) * 1.8;
      sm.y = y + Math.random() * 1.2;
      sm.z = z + (Math.random() - 0.5) * 1.8;
      sm.vx = (Math.random() - 0.5) * 4.0;
      sm.vy = 2.6 + Math.random() * 3.4;
      sm.vz = (Math.random() - 0.5) * 4.0;
      sm.age = 0;
      sm.maxAge = (big ? 1.05 : 0.78) + Math.random() * 0.32;
      const sc = big ? 2.45 : 1.55;
      sm.startScaleX = sc;
      sm.endScaleX = sc * 2.85;
      sm.startScaleY = sc;
      sm.endScaleY = sc * 2.75;
      sm.rot = Math.random() * Math.PI * 2;
      sm.rotVel = (Math.random() - 0.5) * 1.3;
      sm.startOpacity = 0.80;
      const c = 0.08 + Math.random() * 0.08;
      sm.r = c;
      sm.g = c * 0.94;
      sm.b = c * 0.90;
      sm.gravity = -1.75;
      sm.drag = 2.1;
      sm.windFollow = 0.95;
      sm.kind = KIND_SMOKE;
    }
  }

  /**
   * Metallic armor ricochet burst (white-hot bounce sparks, zero wood splinters) for La Dama Negra's armored bow & broadsides.
   */
  public spawnRicochetSparks(
    x: number,
    y: number,
    z: number,
    outX: number,
    outY: number,
    outZ: number
  ): void {
    const lowBudget = this.maxParticles <= 540;
    const count = lowBudget ? 9 : 15;
    const oLen = Math.hypot(outX, outY, outZ) || 1;
    const nx = outX / oLen;
    const ny = outY / oLen;
    const nz = outZ / oLen;

    for (let i = 0; i < count; i++) {
      const sp = this.acquireParticle();
      const isFlash = i === 0;
      sp.x = x + (Math.random() - 0.5) * (isFlash ? 0.2 : 0.75);
      sp.y = y + (Math.random() - 0.2) * (isFlash ? 0.2 : 0.75);
      sp.z = z + (Math.random() - 0.5) * (isFlash ? 0.2 : 0.75);

      if (isFlash) {
        sp.vx = 0;
        sp.vy = 0.6;
        sp.vz = 0;
        sp.maxAge = 0.11;
        sp.startScaleX = 2.1;
        sp.endScaleX = 3.4;
        sp.startScaleY = 2.1;
        sp.endScaleY = 3.4;
        sp.r = 3.1;
        sp.g = 2.55;
        sp.b = 1.45;
        sp.gravity = 0;
        sp.drag = 3.0;
      } else {
        const spd = 13 + Math.random() * 16;
        const spread = 0.78;
        sp.vx = (nx + (Math.random() - 0.5) * spread) * spd;
        sp.vy = (Math.max(0.22, ny) + Math.random() * 0.65) * spd * 0.72;
        sp.vz = (nz + (Math.random() - 0.5) * spread) * spd;
        sp.maxAge = 0.24 + Math.random() * 0.22;
        const sz = 0.42 + Math.random() * 0.26;
        sp.startScaleX = sz * 0.85;
        sp.endScaleX = 0.08;
        sp.startScaleY = sz * 1.9;
        sp.endScaleY = 0.15;
        sp.r = 3.0;
        sp.g = 1.95 + Math.random() * 0.85;
        sp.b = 0.55 + Math.random() * 0.55;
        sp.gravity = 22.0;
        sp.drag = 1.2;
      }
      sp.age = 0;
      sp.rot = Math.random() * Math.PI * 2;
      sp.rotVel = (Math.random() - 0.5) * 18;
      sp.startOpacity = 1.0;
      sp.windFollow = 0.08;
      sp.kind = KIND_FIRE_SPARK;
    }
  }

  /**
   * Pooled bow cutwater spray particle (zero heap allocation).
   */
  public spawnBowSpray(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    opacity: number,
    scale = 1.0
  ): void {
    const p = this.acquireParticle();
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.maxAge = 0.48 + Math.min(0.22, scale * 0.16);
    p.startScaleX = 0.78 * scale;
    p.endScaleX = 2.45 * scale;
    p.startScaleY = 0.82 * scale;
    p.endScaleY = 2.45 * scale;
    p.rot = Math.random() * Math.PI * 2;
    p.rotVel = (Math.random() - 0.5) * 2.4;
    p.startOpacity = opacity;
    p.r = 0.91;
    p.g = 0.97;
    p.b = 1.0;
    p.gravity = 8.4;
    p.drag = 1.15;
    p.windFollow = 0.35;
    p.kind = KIND_WATER;
  }

  /**
   * V-shaped diverging bow foam waves + speed-proportional stern wake trail particles
   * for player, allied, enemy, and 2.5x legendary ships.
   */
  public spawnShipWakeFoam(
    x: number,
    waterY: number,
    z: number,
    heading: number,
    halfW: number,
    halfL: number,
    speedRatio: number,
    shipScale = 1.0
  ): void {
    const sr = Math.min(1.35, Math.max(0.15, speedRatio));
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    // 1. V-shaped bow cutwater foam wings (tight at prow stem, parting port & starboard)
    const bowTipX = x + fwdX * halfL * 0.96 * shipScale;
    const bowTipZ = z + fwdZ * halfL * 0.96 * shipScale;
    for (let s = -1; s <= 1; s += 2) {
      const p = this.acquireParticle();
      const spread = (0.34 + halfW * 0.14) * shipScale;
      p.x = bowTipX + rightX * s * spread;
      p.y = waterY + 0.16;
      p.z = bowTipZ + rightZ * s * spread;
      const outVel = (2.8 + sr * 4.6) * Math.min(1.6, shipScale * 0.72 + 0.28);
      p.vx = rightX * s * outVel - fwdX * (0.9 + sr * 1.9);
      p.vy = 0.52 + sr * 0.92;
      p.vz = rightZ * s * outVel - fwdZ * (0.9 + sr * 1.9);
      p.age = 0;
      p.maxAge = 0.74 + sr * 0.34;
      const baseSc = (0.95 + halfW * 0.12) * Math.min(1.85, shipScale);
      p.startScaleX = baseSc * 0.68;
      p.endScaleX = baseSc * (2.5 + sr * 1.45);
      p.startScaleY = baseSc * 0.54;
      p.endScaleY = baseSc * 1.4;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 1.25;
      p.startOpacity = Math.min(0.76, 0.34 + sr * 0.38);
      p.r = 0.95;
      p.g = 0.98;
      p.b = 1.0;
      p.gravity = 0.65;
      p.drag = 1.95;
      p.windFollow = 0.14;
      p.kind = KIND_WATER;
    }

    // 2. Trailing stern wake foam ribbon puffs (length scales naturally with speedRatio)
    const sternX = x - fwdX * halfL * 0.92 * shipScale;
    const sternZ = z - fwdZ * halfL * 0.92 * shipScale;
    for (let s = -1; s <= 1; s += 2) {
      const p = this.acquireParticle();
      const lat = halfW * 0.55 * shipScale * s;
      p.x = sternX + rightX * lat + (Math.random() - 0.5) * 0.8;
      p.y = waterY + 0.14;
      p.z = sternZ + rightZ * lat + (Math.random() - 0.5) * 0.8;
      p.vx = rightX * s * (1.2 + sr * 2.1);
      p.vy = 0.08;
      p.vz = rightZ * s * (1.2 + sr * 2.1);
      p.age = 0;
      p.maxAge = 1.05 + sr * 1.15;
      const wakeSc = (1.35 + halfW * 0.18) * Math.min(2.1, shipScale);
      p.startScaleX = wakeSc;
      p.endScaleX = wakeSc * (2.8 + sr * 1.6);
      p.startScaleY = wakeSc * 0.48;
      p.endScaleY = wakeSc * 1.05;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 0.6;
      p.startOpacity = Math.min(0.62, 0.22 + sr * 0.34);
      p.r = 0.90;
      p.g = 0.96;
      p.b = 1.0;
      p.gravity = 0.0;
      p.drag = 1.3;
      p.windFollow = 0.06;
      p.kind = KIND_WATER;
    }
  }

  /**
   * High-energy bow wave slam droplets & aerated sea spray mist when a ship's prow
   * slices through or crashes down onto a large Gerstner wave crest.
   */
  public spawnBowWaveSplash(
    x: number,
    waterY: number,
    z: number,
    fwdX: number,
    fwdZ: number,
    rightX: number,
    rightZ: number,
    impactStrength: number,
    shipScale = 1.0,
    coldFactor = 0
  ): void {
    const strength = Math.min(1.6, Math.max(0.35, impactStrength));
    const sc = Math.min(1.9, Math.max(0.75, shipScale));
    const rTint = 0.90 + coldFactor * 0.06;
    const gTint = 0.96 + coldFactor * 0.02;

    // 1. Central vertical aerated prow plume (vAspect > 1.7 uses tapering column shader)
    const plume = this.acquireParticle();
    plume.x = x + fwdX * 0.45 * sc;
    plume.y = waterY + 0.35;
    plume.z = z + fwdZ * 0.45 * sc;
    plume.vx = fwdX * (1.2 + strength * 1.4);
    plume.vy = (4.2 + strength * 3.8) * Math.min(1.35, sc * 0.65 + 0.35);
    plume.vz = fwdZ * (1.2 + strength * 1.4);
    plume.age = 0;
    plume.maxAge = 0.44 + strength * 0.16;
    const plumeW = (1.15 + strength * 0.45) * sc;
    const plumeH = (2.6 + strength * 1.2) * sc;
    plume.startScaleX = plumeW * 0.72;
    plume.endScaleX = plumeW * 1.45;
    plume.startScaleY = plumeH * 0.65;
    plume.endScaleY = plumeH * 1.55;
    plume.rot = (Math.random() - 0.5) * 0.22;
    plume.rotVel = (Math.random() - 0.5) * 0.4;
    plume.startOpacity = Math.min(0.82, 0.42 + strength * 0.28);
    plume.r = rTint;
    plume.g = gTint;
    plume.b = 1.0;
    plume.gravity = 10.5;
    plume.drag = 1.5;
    plume.windFollow = 0.22;
    plume.kind = KIND_WATER;

    // 2. Arcing white water droplets bursting port & starboard off the cutwater
    const dropCount = this.maxParticles <= 540 ? 5 : 8;
    for (let i = 0; i < dropCount; i++) {
      const p = this.acquireParticle();
      const side = i % 2 === 0 ? 1 : -1;
      const spread = (0.35 + Math.random() * 1.15) * sc;
      p.x = x + rightX * side * spread + fwdX * (Math.random() * 0.9 * sc);
      p.y = waterY + 0.25 + Math.random() * 0.4;
      p.z = z + rightZ * side * spread + fwdZ * (Math.random() * 0.9 * sc);
      const outVel = (2.4 + Math.random() * 3.8 + strength * 1.8) * Math.min(1.4, sc * 0.6 + 0.4);
      const fwdVel = (1.5 + Math.random() * 2.4) * strength;
      p.vx = rightX * side * outVel + fwdX * fwdVel;
      p.vy = (3.8 + Math.random() * 4.4 + strength * 2.2) * Math.min(1.3, sc * 0.5 + 0.5);
      p.vz = rightZ * side * outVel + fwdZ * fwdVel;
      p.age = 0;
      p.maxAge = 0.48 + Math.random() * 0.34;
      const dSize = (0.42 + Math.random() * 0.48) * sc;
      p.startScaleX = dSize;
      p.endScaleX = dSize * 1.75;
      p.startScaleY = dSize * 1.1;
      p.endScaleY = dSize * 1.65;
      p.rot = Math.random() * Math.PI * 2;
      p.rotVel = (Math.random() - 0.5) * 2.8;
      p.startOpacity = Math.min(0.88, 0.55 + Math.random() * 0.3);
      p.r = rTint;
      p.g = gTint;
      p.b = 1.0;
      p.gravity = 13.5;
      p.drag = 0.9;
      p.windFollow = 0.35;
      p.kind = KIND_WATER;
    }

    // 3. Soft sea-spray mist clouds lingering briefly over the prow
    const mistCount = this.maxParticles <= 540 ? 1 : 2;
    for (let i = 0; i < mistCount; i++) {
      const m = this.acquireParticle();
      const side = i === 0 ? -1 : 1;
      m.x = x + rightX * side * 0.8 * sc;
      m.y = waterY + 0.85;
      m.z = z + rightZ * side * 0.8 * sc;
      m.vx = rightX * side * (1.8 + strength) + (Math.random() - 0.5) * 1.2;
      m.vy = 1.8 + strength * 1.4;
      m.vz = rightZ * side * (1.8 + strength) + (Math.random() - 0.5) * 1.2;
      m.age = 0;
      m.maxAge = 0.65 + strength * 0.25;
      const mSc = (1.35 + strength * 0.55) * sc;
      m.startScaleX = mSc * 0.8;
      m.endScaleX = mSc * 2.6;
      m.startScaleY = mSc * 0.7;
      m.endScaleY = mSc * 2.1;
      m.rot = Math.random() * Math.PI * 2;
      m.rotVel = (Math.random() - 0.5) * 0.8;
      m.startOpacity = 0.32 + strength * 0.14;
      m.r = rTint;
      m.g = gTint;
      m.b = 1.0;
      m.gravity = 2.4;
      m.drag = 2.4;
      m.windFollow = 0.75;
      m.kind = KIND_WATER;
    }
  }

  /**
   * Pooled hull/deck damage smoke:
   * - <70% HP (!heavy): thin rising grey smoke wisps
   * - <40% HP (heavy): thick dense dark charcoal smoke plumes
   */
  public spawnDamageSmoke(x: number, y: number, z: number, heavy: boolean, scale = 1.0): void {
    const sm = this.acquireParticle();
    sm.x = x + (Math.random() - 0.5) * 1.1;
    sm.y = y + Math.random() * 0.4;
    sm.z = z + (Math.random() - 0.5) * 1.1;
    sm.vx = (Math.random() - 0.5) * 1.2;
    sm.vy = (heavy ? 2.6 : 1.7) + Math.random() * 1.2;
    sm.vz = (Math.random() - 0.5) * 1.2;
    sm.age = 0;
    sm.maxAge = (heavy ? 2.4 : 1.75) + Math.random() * 0.6;
    const baseSc = (heavy ? 1.55 : 0.95) * scale;
    sm.startScaleX = baseSc;
    sm.endScaleX = baseSc * (heavy ? 3.5 : 2.7);
    sm.startScaleY = baseSc;
    sm.endScaleY = baseSc * (heavy ? 3.4 : 2.6);
    sm.rot = Math.random() * Math.PI * 2;
    sm.rotVel = (Math.random() - 0.5) * 0.85;
    sm.startOpacity = heavy ? 0.66 : 0.36;
    const shade = heavy ? 0.14 + Math.random() * 0.08 : 0.54 + Math.random() * 0.14;
    sm.r = shade;
    sm.g = shade * 0.97;
    sm.b = shade * 0.94;
    sm.gravity = heavy ? -1.35 : -0.9;
    sm.drag = 1.6;
    sm.windFollow = 0.92;
    sm.kind = KIND_SMOKE;
  }

  /**
   * Pooled orange fire flames (<40% HP) and critical flying sparks (<15% HP).
   */
  public spawnDamageFire(x: number, y: number, z: number, critical: boolean, scale = 1.0): void {
    const fl = this.acquireParticle();
    fl.x = x + (Math.random() - 0.5) * 0.9;
    fl.y = y + Math.random() * 0.3;
    fl.z = z + (Math.random() - 0.5) * 0.9;
    fl.vx = (Math.random() - 0.5) * 1.6;
    fl.vy = (critical ? 3.2 : 2.1) + Math.random() * 1.5;
    fl.vz = (Math.random() - 0.5) * 1.6;
    fl.age = 0;
    fl.maxAge = (critical ? 0.56 : 0.44) + Math.random() * 0.18;
    const fSc = (critical ? 1.45 : 1.05) * scale;
    fl.startScaleX = fSc;
    fl.endScaleX = fSc * 0.55;
    fl.startScaleY = fSc * 1.25;
    fl.endScaleY = fSc * 1.85;
    fl.rot = (Math.random() - 0.5) * 0.45;
    fl.rotVel = (Math.random() - 0.5) * 2.4;
    fl.startOpacity = 0.86;
    fl.r = 2.45;
    fl.g = 0.72 + Math.random() * 0.38;
    fl.b = 0.14;
    fl.gravity = -3.8; // Buoyant licking flame rise
    fl.drag = 1.8;
    fl.windFollow = 0.35;
    fl.kind = KIND_FIRE_SPARK;

    if (critical) {
      const spCount = 2;
      for (let i = 0; i < spCount; i++) {
        const sp = this.acquireParticle();
        sp.x = x + (Math.random() - 0.5) * 1.2;
        sp.y = y + 0.4;
        sp.z = z + (Math.random() - 0.5) * 1.2;
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 5.2;
        sp.vx = Math.cos(ang) * spd;
        sp.vy = 5.5 + Math.random() * 6.5;
        sp.vz = Math.sin(ang) * spd;
        sp.age = 0;
        sp.maxAge = 0.52 + Math.random() * 0.35;
        sp.startScaleX = 0.34 * scale;
        sp.endScaleX = 0.08;
        sp.startScaleY = 0.52 * scale;
        sp.endScaleY = 0.12;
        sp.rot = Math.random() * Math.PI * 2;
        sp.rotVel = (Math.random() - 0.5) * 12;
        sp.startOpacity = 0.96;
        sp.r = 2.6;
        sp.g = 1.18 + Math.random() * 0.3;
        sp.b = 0.24;
        sp.gravity = 9.5;
        sp.drag = 1.2;
        sp.windFollow = 0.45;
        sp.kind = KIND_FIRE_SPARK;
      }
    }
  }

  /**
   * Pooled splinter + spark eruption when upper mast snaps (<15% HP).
   */
  public spawnMastSnapBurst(x: number, y: number, z: number): void {
    for (let i = 0; i < 12; i++) {
      const wd = this.acquireParticle();
      wd.x = x + (Math.random() - 0.5) * 1.4;
      wd.y = y + (Math.random() - 0.5) * 1.4;
      wd.z = z + (Math.random() - 0.5) * 1.4;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.0 + Math.random() * 8.5;
      wd.vx = Math.cos(ang) * spd;
      wd.vy = 3.5 + Math.random() * 7.5;
      wd.vz = Math.sin(ang) * spd;
      wd.age = 0;
      wd.maxAge = 0.72 + Math.random() * 0.45;
      wd.startScaleX = 0.28 + Math.random() * 0.18;
      wd.endScaleX = 0.24;
      wd.startScaleY = 1.0 + Math.random() * 0.9;
      wd.endScaleY = 1.1;
      wd.rot = Math.random() * Math.PI * 2;
      wd.rotVel = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 10);
      wd.startOpacity = 0.96;
      wd.r = 0.36;
      wd.g = 0.24;
      wd.b = 0.15;
      wd.gravity = 21.0;
      wd.drag = 0.4;
      wd.windFollow = 0.12;
      wd.kind = KIND_SPLINTER;
    }
    for (let i = 0; i < 10; i++) {
      const sp = this.acquireParticle();
      sp.x = x;
      sp.y = y;
      sp.z = z;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 8.5;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = 4.0 + Math.random() * 7.5;
      sp.vz = Math.sin(ang) * spd;
      sp.age = 0;
      sp.maxAge = 0.45 + Math.random() * 0.3;
      sp.startScaleX = 0.48;
      sp.endScaleX = 0.1;
      sp.startScaleY = 0.65;
      sp.endScaleY = 0.14;
      sp.rot = Math.random() * Math.PI * 2;
      sp.rotVel = (Math.random() - 0.5) * 14;
      sp.startOpacity = 0.98;
      sp.r = 2.65;
      sp.g = 1.2;
      sp.b = 0.25;
      sp.gravity = 13.0;
      sp.drag = 1.2;
      sp.windFollow = 0.25;
      sp.kind = KIND_FIRE_SPARK;
    }
  }

  /**
   * Massive 0-HP gunpowder magazine explosion: fireball plumes, dense black smoke,
   * flying charred hull timbers, bright sparks, and ocean shockwave ripple.
   */
  public spawnMagazineExplosion(x: number, y: number, z: number, scale = 1.0): void {
    // 1. Expanding blast shockwave ring on ocean surface
    const blastRing = this.acquireRing();
    blastRing.x = x;
    blastRing.y = y;
    blastRing.z = z;
    blastRing.age = 0;
    blastRing.maxAge = 1.65;
    blastRing.startScale = 4.0 * scale;
    blastRing.endScale = 22.0 * scale;
    blastRing.startOpacity = 0.92;

    // 2. Blinding HDR fireball core plumes
    for (let i = 0; i < 6; i++) {
      const fb = this.acquireParticle();
      fb.x = x + (Math.random() - 0.5) * 2.8 * scale;
      fb.y = y + Math.random() * 2.2 * scale;
      fb.z = z + (Math.random() - 0.5) * 2.8 * scale;
      fb.vx = (Math.random() - 0.5) * 6.0 * scale;
      fb.vy = 4.2 + Math.random() * 5.8;
      fb.vz = (Math.random() - 0.5) * 6.0 * scale;
      fb.age = 0;
      fb.maxAge = 0.68 + Math.random() * 0.28;
      const sz = (3.4 + Math.random() * 1.4) * scale;
      fb.startScaleX = sz * 0.7;
      fb.endScaleX = sz * 2.1;
      fb.startScaleY = sz * 0.7;
      fb.endScaleY = sz * 2.2;
      fb.rot = Math.random() * Math.PI * 2;
      fb.rotVel = (Math.random() - 0.5) * 3.0;
      fb.startOpacity = 0.98;
      fb.r = 2.75;
      fb.g = 1.05 + Math.random() * 0.35;
      fb.b = 0.2;
      fb.gravity = -2.2;
      fb.drag = 2.2;
      fb.windFollow = 0.2;
      fb.kind = KIND_FIRE_SPARK;
    }

    // 3. Towering dark explosion smoke column
    for (let i = 0; i < 16; i++) {
      const sm = this.acquireParticle();
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 3.5 * scale;
      sm.x = x + Math.cos(ang) * rad;
      sm.y = y + Math.random() * 3.2 * scale;
      sm.z = z + Math.sin(ang) * rad;
      sm.vx = Math.cos(ang) * (2.5 + Math.random() * 4.5);
      sm.vy = 3.5 + Math.random() * 6.0;
      sm.vz = Math.sin(ang) * (2.5 + Math.random() * 4.5);
      sm.age = 0;
      sm.maxAge = 2.6 + Math.random() * 1.2;
      const sc = (2.6 + Math.random() * 1.4) * scale;
      sm.startScaleX = sc;
      sm.endScaleX = sc * 3.4;
      sm.startScaleY = sc;
      sm.endScaleY = sc * 3.3;
      sm.rot = Math.random() * Math.PI * 2;
      sm.rotVel = (Math.random() - 0.5) * 1.1;
      sm.startOpacity = 0.84;
      const c = 0.14 + Math.random() * 0.12;
      sm.r = c;
      sm.g = c * 0.92;
      sm.b = c * 0.86;
      sm.gravity = -1.6;
      sm.drag = 1.7;
      sm.windFollow = 0.95;
      sm.kind = KIND_SMOKE;
    }

    // 4. Flying hull timbers & bright hot shrapnel sparks
    for (let i = 0; i < 16; i++) {
      const wd = this.acquireParticle();
      const ang = Math.random() * Math.PI * 2;
      const spd = (7.0 + Math.random() * 13.0) * scale;
      wd.x = x + (Math.random() - 0.5) * 2.4;
      wd.y = y + 1.2;
      wd.z = z + (Math.random() - 0.5) * 2.4;
      wd.vx = Math.cos(ang) * spd;
      wd.vy = 9.0 + Math.random() * 11.5;
      wd.vz = Math.sin(ang) * spd;
      wd.age = 0;
      wd.maxAge = 0.85 + Math.random() * 0.45;
      wd.startScaleX = 0.34;
      wd.endScaleX = 0.28;
      wd.startScaleY = 1.15 + Math.random() * 0.85;
      wd.endScaleY = 1.15;
      wd.rot = Math.random() * Math.PI * 2;
      wd.rotVel = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 12);
      wd.startOpacity = 0.98;
      wd.r = 0.28;
      wd.g = 0.18;
      wd.b = 0.11;
      wd.gravity = 23.0;
      wd.drag = 0.3;
      wd.windFollow = 0.1;
      wd.kind = KIND_SPLINTER;
    }

    for (let i = 0; i < 18; i++) {
      const sp = this.acquireParticle();
      const ang = Math.random() * Math.PI * 2;
      const spd = (8.0 + Math.random() * 14.0) * scale;
      sp.x = x + (Math.random() - 0.5) * 2.0;
      sp.y = y + 1.0;
      sp.z = z + (Math.random() - 0.5) * 2.0;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = 7.0 + Math.random() * 10.5;
      sp.vz = Math.sin(ang) * spd;
      sp.age = 0;
      sp.maxAge = 0.55 + Math.random() * 0.38;
      sp.startScaleX = 0.58 * scale;
      sp.endScaleX = 0.1;
      sp.startScaleY = 0.78 * scale;
      sp.endScaleY = 0.14;
      sp.rot = Math.random() * Math.PI * 2;
      sp.rotVel = (Math.random() - 0.5) * 14;
      sp.startOpacity = 0.98;
      sp.r = 2.65;
      sp.g = 1.15;
      sp.b = 0.22;
      sp.gravity = 15.0;
      sp.drag = 0.9;
      sp.windFollow = 0.2;
      sp.kind = KIND_FIRE_SPARK;
    }
  }

  /**
   * 360-degree fiery close-range ring blast for Jackdaw / Brig ('Jackdaw Ateş Çemberi').
   */
  public spawnFireRingBlast(x: number, y: number, z: number, radiusScale = 36): void {
    const ring = this.acquireRing();
    ring.x = x;
    ring.y = y + 0.16;
    ring.z = z;
    ring.age = 0;
    ring.maxAge = 1.15;
    ring.startScale = 6.0;
    ring.endScale = Math.max(24, radiusScale * 1.45);
    ring.startOpacity = 0.95;

    const jetCount = 28;
    for (let i = 0; i < jetCount; i++) {
      const ang = (i / jetCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);

      const fl = this.acquireParticle();
      fl.x = x + cosA * 4.0;
      fl.y = y + 1.1 + Math.random() * 1.2;
      fl.z = z + sinA * 4.0;
      const outSpd = 26 + Math.random() * 14;
      fl.vx = cosA * outSpd;
      fl.vy = 2.6 + Math.random() * 3.8;
      fl.vz = sinA * outSpd;
      fl.age = 0;
      fl.maxAge = 0.52 + Math.random() * 0.24;
      const sc = 2.6 + Math.random() * 1.2;
      fl.startScaleX = sc;
      fl.endScaleX = sc * 2.4;
      fl.startScaleY = sc * 1.15;
      fl.endScaleY = sc * 2.2;
      fl.rot = Math.random() * Math.PI * 2;
      fl.rotVel = (Math.random() - 0.5) * 6.0;
      fl.startOpacity = 0.98;
      fl.r = 2.75;
      fl.g = 0.92 + Math.random() * 0.36;
      fl.b = 0.18;
      fl.gravity = 2.5;
      fl.drag = 2.2;
      fl.windFollow = 0.25;
      fl.kind = KIND_FIRE_SPARK;

      if (i % 2 === 0) {
        const sm = this.acquireParticle();
        sm.x = x + cosA * 6.0;
        sm.y = y + 1.4;
        sm.z = z + sinA * 6.0;
        sm.vx = cosA * (18 + Math.random() * 10);
        sm.vy = 2.2 + Math.random() * 2.4;
        sm.vz = sinA * (18 + Math.random() * 10);
        sm.age = 0;
        sm.maxAge = 1.25 + Math.random() * 0.45;
        sm.startScaleX = 2.2;
        sm.endScaleX = 6.2;
        sm.startScaleY = 2.2;
        sm.endScaleY = 5.8;
        sm.rot = Math.random() * Math.PI * 2;
        sm.rotVel = (Math.random() - 0.5) * 1.6;
        sm.startOpacity = 0.62;
        const c = 0.22 + Math.random() * 0.12;
        sm.r = c;
        sm.g = c * 0.92;
        sm.b = c * 0.85;
        sm.gravity = -1.2;
        sm.drag = 2.1;
        sm.windFollow = 0.85;
        sm.kind = KIND_SMOKE;
      }
    }
  }

  /**
   * Heavy radial shrapnel & iron-armor shockwave for Heavy Galleon / Man-O-War ('Demir Kale').
   */
  public spawnShrapnelBlast(x: number, y: number, z: number): void {
    const ring = this.acquireRing();
    ring.x = x;
    ring.y = y + 0.18;
    ring.z = z;
    ring.age = 0;
    ring.maxAge = 1.35;
    ring.startScale = 6.5;
    ring.endScale = 36.0;
    ring.startOpacity = 0.92;

    const shardCount = 32;
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);

      const sp = this.acquireParticle();
      sp.x = x + cosA * 3.5;
      sp.y = y + 2.0;
      sp.z = z + sinA * 3.5;
      const spd = 32 + Math.random() * 18;
      sp.vx = cosA * spd;
      sp.vy = 5.0 + Math.random() * 7.5;
      sp.vz = sinA * spd;
      sp.age = 0;
      sp.maxAge = 0.42 + Math.random() * 0.22;
      sp.startScaleX = 0.65;
      sp.endScaleX = 0.2;
      sp.startScaleY = 1.1;
      sp.endScaleY = 0.3;
      sp.rot = Math.random() * Math.PI * 2;
      sp.rotVel = (Math.random() - 0.5) * 16;
      sp.startOpacity = 0.98;
      sp.r = 2.4;
      sp.g = 1.45;
      sp.b = 0.55;
      sp.gravity = 16.0;
      sp.drag = 1.1;
      sp.windFollow = 0.15;
      sp.kind = KIND_FIRE_SPARK;

      if (i % 2 === 0) {
        const wd = this.acquireParticle();
        wd.x = x + cosA * 3.2;
        wd.y = y + 1.8;
        wd.z = z + sinA * 3.2;
        const wSpd = 24 + Math.random() * 14;
        wd.vx = cosA * wSpd;
        wd.vy = 6.5 + Math.random() * 7.0;
        wd.vz = sinA * wSpd;
        wd.age = 0;
        wd.maxAge = 0.65 + Math.random() * 0.3;
        wd.startScaleX = 0.34;
        wd.endScaleX = 0.28;
        wd.startScaleY = 1.05;
        wd.endScaleY = 1.05;
        wd.rot = Math.random() * Math.PI * 2;
        wd.rotVel = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 10);
        wd.startOpacity = 0.98;
        wd.r = 0.32;
        wd.g = 0.34;
        wd.b = 0.38;
        wd.gravity = 22.0;
        wd.drag = 0.45;
        wd.windFollow = 0.1;
        wd.kind = KIND_SPLINTER;
      }
    }
  }

  /**
   * Pooled swirling ocean foam vortex + floating oak barrels & broken planks at wreck site.
   */
  public spawnWreckVortexAndDebris(x: number, z: number, hullLength: number, scale = 1.0): void {
    const v = this.acquireVortex();
    v.x = x;
    v.z = z;
    v.age = 0;
    v.maxAge = 13.5;
    v.baseScale = Math.max(15, hullLength * 0.95) * scale;
    v.spinSign = Math.random() < 0.5 ? 1 : -1;

    const barrelCount = Math.round(3 * scale) + 1;
    for (let i = 0; i < barrelCount; i++) {
      const b = this.acquireBarrel();
      const ang = (i / barrelCount) * Math.PI * 2 + Math.random() * 0.8;
      const r = (2.5 + Math.random() * 4.5) * scale;
      b.x = x + Math.cos(ang) * r;
      b.y = 0.4;
      b.z = z + Math.sin(ang) * r;
      b.vx = Math.cos(ang) * (1.2 + Math.random() * 1.8);
      b.vy = 2.2 + Math.random() * 2.5;
      b.vz = Math.sin(ang) * (1.2 + Math.random() * 1.8);
      b.rotX = (Math.random() - 0.5) * 0.6;
      b.rotY = Math.random() * Math.PI * 2;
      b.rotZ = Math.PI * 0.42 + (Math.random() - 0.5) * 0.35; // Float mostly on their side
      b.rotVelX = (Math.random() - 0.5) * 0.4;
      b.rotVelY = (Math.random() - 0.5) * 0.6;
      b.scale = 0.9 + Math.random() * 0.35;
      b.age = 0;
      b.maxAge = 14.0 + Math.random() * 4.5;
      b.phase = Math.random() * Math.PI * 2;
      b.isBarrel = true;
    }

    const plankCount = Math.round(5 * scale) + 2;
    for (let i = 0; i < plankCount; i++) {
      const pl = this.acquirePlank();
      const ang = (i / plankCount) * Math.PI * 2 + Math.random() * 0.9;
      const r = (1.8 + Math.random() * 6.5) * scale;
      pl.x = x + Math.cos(ang) * r;
      pl.y = 0.3;
      pl.z = z + Math.sin(ang) * r;
      pl.vx = Math.cos(ang) * (1.4 + Math.random() * 2.4);
      pl.vy = 1.8 + Math.random() * 2.6;
      pl.vz = Math.sin(ang) * (1.4 + Math.random() * 2.4);
      pl.rotX = (Math.random() - 0.5) * 0.25;
      pl.rotY = Math.random() * Math.PI * 2;
      pl.rotZ = (Math.random() - 0.5) * 0.25;
      pl.rotVelX = 0;
      pl.rotVelY = (Math.random() - 0.5) * 0.45;
      pl.scale = 0.78 + Math.random() * 0.55;
      pl.age = 0;
      pl.maxAge = 14.5 + Math.random() * 4.5;
      pl.phase = Math.random() * Math.PI * 2;
      pl.isBarrel = false;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    stormScale: number,
    windX: number,
    windZ: number,
    fogColor: THREE.Color,
    fogDensity: number,
    sunDir: THREE.Vector3,
    nightFactor: number
  ): void {
    // 1. Update pooled billboard particles
    for (let i = this.activeCount - 1; i >= 0; i--) {
      const idx = this.activeList[i];
      const p = this.pool[idx];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.freeStack[this.freeTop++] = idx;
        this.activeList[i] = this.activeList[--this.activeCount];
        continue;
      }

      if (p.drag > 0) {
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
      if (p.windFollow > 0) {
        const wf = p.windFollow * dt * 1.45;
        p.vx += (windX - p.vx) * wf;
        p.vz += (windZ - p.vz) * wf;
      }
      p.vy -= p.gravity * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.rotVel * dt;

      const t = p.age / p.maxAge;
      const easeOut = 1 - (1 - t) * (1 - t);
      const sx = p.startScaleX + (p.endScaleX - p.startScaleX) * easeOut;
      const sy = p.startScaleY + (p.endScaleY - p.startScaleY) * easeOut;

      let alpha: number;
      if (p.kind === KIND_FIRE_SPARK) {
        alpha = p.startOpacity * Math.pow(1 - t, 1.8);
      } else if (p.kind === KIND_SMOKE) {
        // Quick fade-in over first 10% so smoke doesn't pop abruptly, then smooth fade-out
        const fadeIn = t < 0.1 ? t / 0.1 : 1.0;
        alpha = p.startOpacity * fadeIn * Math.pow(1 - t, 1.35);
      } else {
        alpha = p.startOpacity * Math.pow(1 - t, 1.25);
      }

      const o3 = i * 3;
      const o2 = i * 2;
      this.iPos[o3] = p.x;
      this.iPos[o3 + 1] = p.y;
      this.iPos[o3 + 2] = p.z;
      this.iScale[o2] = sx;
      this.iScale[o2 + 1] = sy;
      this.iRotAlpha[o2] = p.rot;
      this.iRotAlpha[o2 + 1] = alpha;
      this.iColor[o3] = p.r;
      this.iColor[o3 + 1] = p.g;
      this.iColor[o3 + 2] = p.b;
      this.iKind[i] = p.kind;
    }

    this.particleGeo.instanceCount = this.activeCount;
    if (this.activeCount > 0) {
      (this.particleGeo.attributes.aPos as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.particleGeo.attributes.aScale as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.particleGeo.attributes.aRotAlpha as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.particleGeo.attributes.aColor as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.particleGeo.attributes.aKind as THREE.InstancedBufferAttribute).needsUpdate = true;
    }

    const pu = this.particleMat.uniforms;
    (pu.uFogColor.value as THREE.Color).copy(fogColor);
    pu.uFogDensity.value = fogDensity;
    (pu.uSunDir.value as THREE.Vector3).copy(sunDir);
    pu.uNightFactor.value = nightFactor;

    // 2. Update pooled surface water ripple rings (tracking live wave surface height)
    for (let i = this.ringActiveCount - 1; i >= 0; i--) {
      const idx = this.ringActiveList[i];
      const r = this.ringPool[idx];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.ringFreeStack[this.ringFreeTop++] = idx;
        this.ringActiveList[i] = this.ringActiveList[--this.ringActiveCount];
        continue;
      }

      const t = r.age / r.maxAge;
      const easeOut = 1 - Math.pow(1 - t, 1.85);
      const scale = r.startScale + (r.endScale - r.startScale) * easeOut;
      const alpha = r.startOpacity * Math.pow(1 - t, 1.35);
      const waveY = sampleGerstnerWave(r.x, r.z, elapsed, stormScale).height + 0.16;

      const o3 = i * 3;
      const o2 = i * 2;
      this.rPos[o3] = r.x;
      this.rPos[o3 + 1] = waveY;
      this.rPos[o3 + 2] = r.z;
      this.rScale[i] = scale;
      this.rProgressAlpha[o2] = t;
      this.rProgressAlpha[o2 + 1] = alpha;
    }

    this.ringGeo.instanceCount = this.ringActiveCount;
    if (this.ringActiveCount > 0) {
      (this.ringGeo.attributes.aPos as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.ringGeo.attributes.aScale as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.ringGeo.attributes.aProgressAlpha as THREE.InstancedBufferAttribute).needsUpdate = true;
    }

    const ru = this.ringMat.uniforms;
    (ru.uFogColor.value as THREE.Color).copy(fogColor);
    ru.uFogDensity.value = fogDensity;
    ru.uNightFactor.value = nightFactor;

    // 3. Update pooled swirling water-surface foam vortices
    for (let i = this.vortexActiveCount - 1; i >= 0; i--) {
      const idx = this.vortexActiveList[i];
      const v = this.vortexPool[idx];
      v.age += dt;
      if (v.age >= v.maxAge) {
        this.vortexFreeStack[this.vortexFreeTop++] = idx;
        this.vortexActiveList[i] = this.vortexActiveList[--this.vortexActiveCount];
        continue;
      }

      const t = v.age / v.maxAge;
      const fadeIn = t < 0.08 ? t / 0.08 : 1.0;
      const fadeOut = Math.pow(Math.max(0, 1 - t), 1.3);
      const alpha = 0.85 * fadeIn * fadeOut;
      const scale = v.baseScale * (0.72 + 0.48 * Math.min(1, t * 2.2));
      const waveY = sampleGerstnerWave(v.x, v.z, elapsed, stormScale).height + 0.18;

      const o3 = i * 3;
      this.vPos[o3] = v.x;
      this.vPos[o3 + 1] = waveY;
      this.vPos[o3 + 2] = v.z;
      this.vScale[i] = scale;
      this.vPAS[o3] = t;
      this.vPAS[o3 + 1] = alpha;
      this.vPAS[o3 + 2] = v.age * 1.45 * v.spinSign;
    }

    this.vortexGeo.instanceCount = this.vortexActiveCount;
    if (this.vortexActiveCount > 0) {
      (this.vortexGeo.attributes.aPos as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.vortexGeo.attributes.aScale as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.vortexGeo.attributes.aProgressAlphaSpin as THREE.InstancedBufferAttribute).needsUpdate = true;
    }

    const vu = this.vortexMat.uniforms;
    (vu.uFogColor.value as THREE.Color).copy(fogColor);
    vu.uFogDensity.value = fogDensity;
    vu.uNightFactor.value = nightFactor;

    // 4. Update pooled floating wreck barrels & broken planks on Gerstner waves
    const updateDebrisPool = (
      pool: PooledDebris[],
      freeStack: Int32Array,
      activeList: Int32Array,
      activeCount: number,
      freeTop: number,
      mesh: THREE.InstancedMesh
    ): { activeCount: number; freeTop: number } => {
      for (let i = activeCount - 1; i >= 0; i--) {
        const idx = activeList[i];
        const d = pool[idx];
        d.age += dt;
        if (d.age >= d.maxAge) {
          freeStack[freeTop++] = idx;
          activeList[i] = activeList[--activeCount];
          continue;
        }

        const wave = sampleGerstnerWave(d.x, d.z, elapsed, stormScale);
        const damp = Math.exp(-1.15 * dt);
        d.vx = d.vx * damp + windX * 0.045 * dt;
        d.vz = d.vz * damp + windZ * 0.045 * dt;
        d.x += d.vx * dt;
        d.z += d.vz * dt;

        // Sink smoothly in final 2 seconds of lifetime
        const sinkFrac = d.age > d.maxAge - 2.0 ? (d.age - (d.maxAge - 2.0)) / 2.0 : 0;
        const targetWaterY = wave.height - (d.isBarrel ? 0.04 : 0.01) - sinkFrac * 1.4;

        if (d.y > targetWaterY + 0.06 || d.vy > 0) {
          d.vy -= 14.5 * dt;
          d.y += d.vy * dt;
          if (d.y < targetWaterY) {
            d.y = targetWaterY;
            d.vy = -d.vy * 0.18;
          }
        } else {
          d.y = THREE.MathUtils.damp(d.y, targetWaterY, 6.0, dt);
        }

        d.rotY += d.rotVelY * dt;
        const bobRoll = Math.sin(elapsed * 2.4 + d.phase) * 0.18;
        const bobPitch = Math.cos(elapsed * 1.9 + d.phase) * 0.14;
        _dPos.set(d.x, d.y, d.z);
        _dEuler.set(d.rotX + bobPitch, d.rotY, d.rotZ + bobRoll);
        _dQuat.setFromEuler(_dEuler);
        const sc = d.scale * (1.0 - sinkFrac * 0.35);
        _dScale.set(sc, sc, sc);
        _dMat.compose(_dPos, _dQuat, _dScale);
        mesh.setMatrixAt(i, _dMat);
      }

      mesh.count = activeCount;
      if (activeCount > 0) {
        mesh.instanceMatrix.needsUpdate = true;
      }
      return { activeCount, freeTop };
    };

    const bRes = updateDebrisPool(
      this.barrelPool,
      this.barrelFreeStack,
      this.barrelActiveList,
      this.barrelActiveCount,
      this.barrelFreeTop,
      this.barrelMesh
    );
    this.barrelActiveCount = bRes.activeCount;
    this.barrelFreeTop = bRes.freeTop;

    const pRes = updateDebrisPool(
      this.plankPool,
      this.plankFreeStack,
      this.plankActiveList,
      this.plankActiveCount,
      this.plankFreeTop,
      this.plankMesh
    );
    this.plankActiveCount = pRes.activeCount;
    this.plankFreeTop = pRes.freeTop;

    // 5. Update pooled muzzle / impact PointLights
    for (let i = 0; i < this.flashLights.length; i++) {
      const fl = this.flashLights[i];
      if (fl.maxAge <= 0) continue;
      fl.age += dt;
      if (fl.age >= fl.maxAge) {
        fl.maxAge = 0;
        fl.light.intensity = 0;
      } else {
        const t = fl.age / fl.maxAge;
        fl.light.intensity = fl.peakIntensity * Math.pow(1 - t, 2.2);
      }
    }
  }

  public dispose(): void {
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.vortexGeo.dispose();
    this.vortexMat.dispose();
    this.barrelGeo.dispose();
    this.plankGeo.dispose();
    this.wreckWoodMat.dispose();
    for (let i = 0; i < this.flashLights.length; i++) {
      this.flashLights[i].light.removeFromParent();
      this.flashLights[i].light.dispose();
    }
  }
}
