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
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uLightningDir;
  uniform float uNightFactor;
  uniform float uStormFactor;
  uniform float uCloudCover;
  uniform float uFogFactor;
  uniform float uLightningFlash;
  uniform float uTime;

  varying vec3 vWorldDir;

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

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

  float fbmClouds(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise2D(p);
      p = m * p * 2.07;
      a *= 0.5;
    }
    return v;
  }

  // Smooth circular pinpoint stars in spherical UV space (no blocky squares!)
  float starLayer(vec2 uv, float scale, float density) {
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    vec2 rnd = hash22(id);
    if (rnd.x < density) return 0.0;
    vec2 offs = (rnd - 0.5) * 0.65;
    float d = length(gv - offs);
    float size = mix(0.015, 0.065, rnd.y);
    float core = smoothstep(size, 0.0, d);
    float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + rnd.x * 40.0);
    return core * core * twinkle;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = clamp(dir.y, 0.0, 1.0);

    vec3 col = mix(uHorizonColor, uZenithColor, pow(y, 0.48));

    // Atmospheric Mie Sun Glow + Solar Disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunHalo = pow(sunDot, 6.0) * 0.42 + pow(sunDot, 75.0) * 0.85;
    float sunDisc = smoothstep(0.9983, 0.9994, sunDot);
    float sunVis = smoothstep(-0.08, 0.1, uSunDir.y) * (1.0 - clamp(uStormFactor * 0.78 + uFogFactor * 0.32, 0.0, 0.94));
    col += uSunGlowColor * (sunHalo + sunDisc * 2.6) * sunVis;

    // Night Sky: Pinpoint Circular Stars, Subtle Milky Way Glow & Moon
    if (uNightFactor > 0.02 && dir.y > 0.01) {
      vec2 skyUv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 1.5707963);
      vec2 starUv = vec2(skyUv.x * 2.4 * max(0.25, cos(skyUv.y * 1.3)), skyUv.y);

      float s1 = starLayer(starUv, 140.0, 0.965);
      float s2 = starLayer(starUv + 0.37, 230.0, 0.975) * 0.65;
      float horizonFade = smoothstep(0.03, 0.25, dir.y);
      vec3 starCol = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.93, 0.82), hash21(floor(starUv * 140.0)));
      float clearSky = clamp(1.0 - uCloudCover * 0.88 - uFogFactor * 0.5, 0.0, 1.0);
      col += starCol * (s1 + s2) * uNightFactor * horizonFade * clearSky;

      // Moon disc + silver halo
      float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
      float moonDisc = smoothstep(0.9986, 0.9994, moonDot);
      float moonHalo = pow(moonDot, 36.0) * 0.35 + pow(moonDot, 8.0) * 0.08;
      col += vec3(0.82, 0.90, 1.0) * (moonDisc * 1.55 + moonHalo) * uNightFactor * (1.0 - uStormFactor * 0.82);
    }

    // Layered Volumetric-Feel Dynamic Weather Clouds with Silver Lining & Storm Lightning Scatter
    float cloudDensity = 0.0;
    if (dir.y > 0.008) {
      float cloudDrift = uTime * mix(0.010, 0.034, uStormFactor);
      vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.35 + vec2(cloudDrift, cloudDrift * 0.45);
      float c = fbmClouds(cloudUv);
      float cDetail = fbmClouds(cloudUv * 2.35 - vec2(cloudDrift * 0.7, -cloudDrift * 0.3));
      float cloudShape = c * 0.76 + cDetail * 0.24;

      float threshold = mix(0.60, 0.26, uCloudCover);
      cloudDensity = smoothstep(threshold, threshold + 0.25, cloudShape) * smoothstep(0.008, 0.18, dir.y);

      vec3 cloudBase = mix(vec3(0.96, 0.95, 0.93), vec3(0.22, 0.27, 0.35), uStormFactor);
      cloudBase = mix(cloudBase, vec3(0.76, 0.82, 0.87), uFogFactor * 0.35 * (1.0 - uStormFactor * 0.6));
      cloudBase = mix(cloudBase, vec3(0.11, 0.16, 0.24), uNightFactor * 0.82);

      // Warm golden-hour rim light
      vec3 rimLight = uSunGlowColor * pow(sunDot, 4.0) * 0.65 * sunVis;
      float silverLining = (1.0 - smoothstep(threshold, threshold + 0.18, cloudShape)) * cloudDensity;
      vec3 cloudFinal = cloudBase + rimLight * (0.4 + silverLining * 0.85);

      // In-cloud electric storm flash illumination near lightning strike azimuth
      if (uLightningFlash > 0.005) {
        float boltGlow = pow(max(dot(dir, normalize(uLightningDir)), 0.0), 4.5);
        vec3 flashCol = vec3(0.72, 0.84, 1.0) * uLightningFlash * (0.35 + boltGlow * 1.75);
        cloudFinal += flashCol * (0.45 + (1.0 - silverLining) * 0.75);
      }

      col = mix(col, cloudFinal, cloudDensity * mix(0.68, 0.96, max(uStormFactor, uCloudCover * 0.72)));
    }

    // Horizon mist veil during dense fog or squalls
    float mistBand = (1.0 - smoothstep(0.0, 0.26 + uFogFactor * 0.18, y)) * clamp(uFogFactor * 0.78 + uStormFactor * 0.32, 0.0, 0.92);
    col = mix(col, uHorizonColor, mistBand);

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
}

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
    fogColor: new THREE.Color(0x9bc4d9),
    fogDensity: 0.0012,
    nightFactor: 0,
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
  };

  constructor(scene: THREE.Scene, isLowSpec: boolean) {
    const skyGeo = new THREE.SphereGeometry(920, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: this.state.sunDir },
        uMoonDir: { value: this.state.moonDir },
        uZenithColor: { value: this.state.skyZenith },
        uHorizonColor: { value: this.state.skyHorizon },
        uSunGlowColor: { value: new THREE.Color(0xffb76b) },
        uLightningDir: { value: this.lightningDir },
        uNightFactor: { value: 0 },
        uStormFactor: { value: 0 },
        uCloudCover: { value: 0.24 },
        uFogFactor: { value: 0 },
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
    this.sunLight.shadow.radius = 2.0;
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

    // 3D Arctic Snowfall Points (visible when sailing in the Ice Zone / near ice islands)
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

      // Forked secondary branches off upper/mid trunk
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
    regionTint?: { skyHex: number; strength: number; fogBoost: number }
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
    const sunsetAmount = Math.exp(-Math.pow((sunY - 0.06) / 0.17, 2));
    const nightFactor = 1.0 - dayAmount;
    this.state.nightFactor = nightFactor;

    // Smooth atmospheric weather transitions (Unity HDRP / URP style front blending)
    const targetStorm = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.56 : weather === 'fog' ? 0.24 : 0.0;
    const targetRain = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.72 : 0.0;
    const targetFog = weather === 'fog' ? 1.0 : weather === 'storm' ? 0.48 : weather === 'rain' ? 0.28 : 0.0;
    const targetCloud = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.84 : weather === 'fog' ? 0.62 : 0.24;
    const targetWind = weather === 'storm' ? 1.18 : weather === 'rain' ? 0.76 : weather === 'fog' ? 0.26 : 0.34;
    const targetWaveScale = weather === 'storm' ? 1.88 : weather === 'rain' ? 1.34 : weather === 'fog' ? 0.90 : 1.0;

    this.state.stormFactor = THREE.MathUtils.damp(this.state.stormFactor, targetStorm, 0.62, dt);
    this.state.rainFactor = THREE.MathUtils.damp(this.state.rainFactor, targetRain, 0.72, dt);
    this.state.fogFactor = THREE.MathUtils.damp(this.state.fogFactor, targetFog, 0.55, dt);
    this.state.cloudCover = THREE.MathUtils.damp(this.state.cloudCover, targetCloud, 0.58, dt);
    this.state.windIntensity = THREE.MathUtils.damp(this.state.windIntensity, targetWind, 0.65, dt);
    this.state.stormWaveScale = THREE.MathUtils.damp(this.state.stormWaveScale, targetWaveScale, 0.75, dt);

    // Organic wind gust surge wave
    const gustRaw =
      1.0 +
      Math.sin(elapsed * 0.42) * 0.16 +
      Math.sin(elapsed * 1.18 + 1.3) * 0.09;
    this.state.windGust = gustRaw;

    // Wetness ramps up quickly in rain/storm and dries gradually after clearing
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

    // 3D Forked Lightning Strikes during Storm Fronts
    if (weather === 'storm' || stormFactor > 0.72) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 4.0 + Math.random() * 6.5;
        const pan = this.generateLightningBolt(playerPos);
        onThunder?.(pan);
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.4);
    this.state.lightningFlash = this.lightningFlash;
    if (this.lightningFlash > 0.04) {
      this.lightningLines.visible = true;
      // Realistic subtle double-flicker near peak
      const flicker = this.lightningFlash > 0.62 ? (Math.sin(elapsed * 58) > -0.25 ? 1.0 : 0.35) : 1.0;
      this.lightningMat.opacity = Math.min(1.0, this.lightningFlash * 1.35 * flicker);
    } else {
      this.lightningLines.visible = false;
    }

    const dayZenith = new THREE.Color(0x135291);
    const dayHorizon = new THREE.Color(0x8bcbe8);
    const sunsetZenith = new THREE.Color(0x2a2f5c);
    const sunsetHorizon = new THREE.Color(0xf48448);
    const nightZenith = new THREE.Color(0x040914);
    const nightHorizon = new THREE.Color(0x0f243d);
    const stormColor = new THREE.Color(0x1b2430);

    const zenith = nightZenith.clone().lerp(dayZenith, dayAmount).lerp(sunsetZenith, sunsetAmount * 0.78);
    const horizon = nightHorizon.clone().lerp(dayHorizon, dayAmount).lerp(sunsetHorizon, sunsetAmount * 0.88);

    zenith.lerp(stormColor, stormFactor * 0.78);
    horizon.lerp(stormColor.clone().multiplyScalar(1.35), stormFactor * 0.72);
    if (fogFactor > 0.01) {
      const fogTint = new THREE.Color(0x8da4b2).lerp(new THREE.Color(0x192534), nightFactor);
      zenith.lerp(fogTint, fogFactor * 0.55);
      horizon.lerp(fogTint, fogFactor * 0.82);
    }

    if (regionTint && regionTint.strength > 0.005) {
      const rCol = new THREE.Color(regionTint.skyHex).multiplyScalar(THREE.MathUtils.lerp(0.28, 1.0, dayAmount));
      zenith.lerp(rCol, regionTint.strength * 0.6);
      horizon.lerp(rCol, regionTint.strength);
    }

    if (cold > 0.01) {
      const arcticZenith = new THREE.Color(0x527ea3).lerp(new THREE.Color(0x091628), nightFactor);
      const arcticHorizon = new THREE.Color(0xcce2f0).lerp(new THREE.Color(0x1f354d), nightFactor);
      zenith.lerp(arcticZenith, cold * 0.65);
      horizon.lerp(arcticHorizon, cold * 0.72);
    }

    if (this.lightningFlash > 0.01) {
      zenith.lerp(new THREE.Color(0xc8deff), this.lightningFlash * 0.65);
      horizon.lerp(new THREE.Color(0xdbeafe), this.lightningFlash * 0.55);
    }

    this.state.skyZenith.copy(zenith);
    this.state.skyHorizon.copy(horizon);
    this.state.fogColor.copy(horizon);

    const smoothFogBase =
      0.00105 +
      rainFactor * 0.00055 +
      stormFactor * 0.00075 +
      fogFactor * 0.0033;
    const arcticFog =
      smoothFogBase +
      cold * (stormFactor > 0.5 ? 0.0022 : 0.0013) +
      (regionTint?.fogBoost || 0);
    this.state.fogDensity = arcticFog;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this.state.fogColor);
      scene.fog.density = arcticFog;
    }

    const activeLightDir = sunY >= -0.05 ? this.state.sunDir : this.state.moonDir;
    this.sunLight.position.copy(playerPos).addScaledVector(activeLightDir, 75);
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.copy(playerPos).addScaledVector(activeLightDir, -55);
    this.rimLight.position.y += 28;
    this.rimLight.target.position.copy(playerPos);
    this.rimLight.target.updateMatrixWorld();
    this.rimLight.intensity = THREE.MathUtils.lerp(0.55, 0.95, dayAmount);

    const sunWarm = new THREE.Color(0xfff1d4).lerp(new THREE.Color(0xff8442), sunsetAmount * 0.85);
    const moonCool = new THREE.Color(0x8db6eb);
    this.state.sunColor.copy(sunWarm).lerp(moonCool, nightFactor);

    const baseSunIntensity =
      THREE.MathUtils.lerp(0.95, 2.6, dayAmount) *
      (1.0 - stormFactor * 0.48 - fogFactor * 0.25);
    this.sunLight.color.copy(this.state.sunColor);
    this.sunLight.intensity = baseSunIntensity + this.lightningFlash * 3.5;

    this.hemiLight.color.copy(horizon);
    this.hemiLight.groundColor.setHex(0x162d3d);
    this.hemiLight.intensity =
      THREE.MathUtils.lerp(0.65, 1.15, dayAmount) * (1.0 - stormFactor * 0.18) +
      this.lightningFlash * 1.35;

    const su = this.skyMat.uniforms;
    su.uSunDir.value.copy(this.state.sunDir);
    su.uMoonDir.value.copy(this.state.moonDir);
    su.uZenithColor.value.copy(zenith);
    su.uHorizonColor.value.copy(horizon);
    su.uSunGlowColor.value.copy(sunsetAmount > 0.25 ? new THREE.Color(0xff8c42) : new THREE.Color(0xffdf9e));
    su.uLightningDir.value.copy(this.lightningDir);
    su.uNightFactor.value = nightFactor;
    su.uStormFactor.value = stormFactor;
    su.uCloudCover.value = this.state.cloudCover;
    su.uFogFactor.value = fogFactor;
    su.uLightningFlash.value = this.lightningFlash;
    su.uTime.value = elapsed;

    // 1. Slanted Wind-Driven Rain Streaks (smooth fade in/out; turns to blizzard snow in Arctic!)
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

    // 3. Drifting 3D Snowfall inside the Ice Zone (blizzard wind in storms!)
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
      this.mistMat.color.copy(horizon).lerp(new THREE.Color(0xeef6fc), 0.32);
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
