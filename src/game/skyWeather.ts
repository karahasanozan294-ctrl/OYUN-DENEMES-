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
  uniform float uNightFactor;
  uniform float uStormFactor;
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
    float sunVis = smoothstep(-0.08, 0.1, uSunDir.y) * (1.0 - uStormFactor * 0.78);
    col += uSunGlowColor * (sunHalo + sunDisc * 2.6) * sunVis;

    // Night Sky: Pinpoint Circular Stars, Subtle Milky Way Glow & Moon
    if (uNightFactor > 0.02 && dir.y > 0.01) {
      vec2 skyUv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 1.5707963);
      // Squash longitude near zenith to keep stars round
      vec2 starUv = vec2(skyUv.x * 2.4 * max(0.25, cos(skyUv.y * 1.3)), skyUv.y);

      float s1 = starLayer(starUv, 140.0, 0.965);
      float s2 = starLayer(starUv + 0.37, 230.0, 0.975) * 0.65;
      float horizonFade = smoothstep(0.03, 0.25, dir.y);
      vec3 starCol = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.93, 0.82), hash21(floor(starUv * 140.0)));
      col += starCol * (s1 + s2) * uNightFactor * horizonFade * (1.0 - uStormFactor * 0.9);

      // Moon disc + silver halo
      float moonDot = max(dot(dir, normalize(uMoonDir)), 0.0);
      float moonDisc = smoothstep(0.9986, 0.9994, moonDot);
      float moonHalo = pow(moonDot, 36.0) * 0.35 + pow(moonDot, 8.0) * 0.08;
      col += vec3(0.82, 0.90, 1.0) * (moonDisc * 1.55 + moonHalo) * uNightFactor * (1.0 - uStormFactor * 0.82);
    }

    // Layered Volumetric-Feel Clouds with Rim Silver Lining
    if (dir.y > 0.008) {
      vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.35 + vec2(uTime * 0.012, uTime * 0.006);
      float c = fbmClouds(cloudUv);
      float threshold = mix(0.54, 0.30, uStormFactor);
      float density = smoothstep(threshold, threshold + 0.26, c) * smoothstep(0.008, 0.18, dir.y);

      vec3 cloudBase = mix(vec3(0.96, 0.95, 0.93), vec3(0.24, 0.29, 0.37), uStormFactor);
      cloudBase = mix(cloudBase, vec3(0.11, 0.16, 0.24), uNightFactor * 0.82);
      // Warm golden-hour rim light
      vec3 rimLight = uSunGlowColor * pow(sunDot, 4.0) * 0.6 * sunVis;
      float silverLining = (1.0 - smoothstep(threshold, threshold + 0.18, c)) * density;
      vec3 cloudFinal = cloudBase + rimLight * (0.4 + silverLining * 0.8);

      col = mix(col, cloudFinal, density * mix(0.72, 0.94, uStormFactor));
    }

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

export class SkyWeatherSystem {
  public skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public rimLight: THREE.DirectionalLight;
  public rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainCount: number;
  public snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowPhases: Float32Array;
  private snowCount: number;
  private snowMat: THREE.PointsMaterial;
  private snowTex: THREE.CanvasTexture;
  private lightningTimer = 5;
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
        uNightFactor: { value: 0 },
        uStormFactor: { value: 0 },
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
    this.sunLight = new THREE.DirectionalLight(0xfff3dd, 2.55);
    this.sunLight.castShadow = !isLowSpec;
    this.sunLight.shadow.mapSize.width = isLowSpec ? 512 : 2048;
    this.sunLight.shadow.mapSize.height = isLowSpec ? 512 : 2048;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 175;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.6;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Rim Backlight for Unity HDRP-style ship & sail silhouette separation
    this.rimLight = new THREE.DirectionalLight(0x7cc4fa, 0.88);
    scene.add(this.rimLight);
    scene.add(this.rimLight.target);

    // Sky/Water Bounce Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight(0x9bd3f5, 0x1c3144, 1.0);
    scene.add(this.hemiLight);

    // 3D Rain Streaks
    this.rainCount = isLowSpec ? 420 : 950;
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 110;
      const ry = Math.random() * 48;
      const rz = (Math.random() - 0.5) * 110;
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
      color: 0xc8e2f5,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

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
    this.snowTex = createSnowflakeTexture();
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
    onThunder?: () => void,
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

    const stormFactor = weather === 'storm' ? 1.0 : weather === 'rain' ? 0.65 : weather === 'fog' ? 0.35 : 0.0;
    this.state.stormFactor = stormFactor;
    const targetWaveScale = weather === 'storm' ? 1.85 : weather === 'rain' ? 1.32 : weather === 'fog' ? 0.92 : 1.0;
    this.state.stormWaveScale = THREE.MathUtils.damp(this.state.stormWaveScale, targetWaveScale, 1.4, dt);

    if (weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 4.0 + Math.random() * 6.5;
        onThunder?.();
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    this.state.lightningFlash = this.lightningFlash;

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
    if (weather === 'fog') {
      const fogTint = new THREE.Color(0x8da4b2).lerp(new THREE.Color(0x192534), nightFactor);
      zenith.lerp(fogTint, 0.55);
      horizon.lerp(fogTint, 0.82);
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

    const baseFog = weather === 'fog' ? 0.0046 : weather === 'storm' ? 0.0022 : weather === 'rain' ? 0.0017 : 0.00105;
    const arcticFog = baseFog + cold * (weather === 'storm' ? 0.0022 : 0.0013) + (regionTint?.fogBoost || 0);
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

    const baseSunIntensity = THREE.MathUtils.lerp(0.95, 2.6, dayAmount) * (1.0 - stormFactor * 0.5);
    this.sunLight.color.copy(this.state.sunColor);
    this.sunLight.intensity = baseSunIntensity + this.lightningFlash * 3.2;

    this.hemiLight.color.copy(horizon);
    this.hemiLight.groundColor.setHex(0x162d3d);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.65, 1.15, dayAmount) * (1.0 - stormFactor * 0.2) + this.lightningFlash * 1.2;

    const su = this.skyMat.uniforms;
    su.uSunDir.value.copy(this.state.sunDir);
    su.uMoonDir.value.copy(this.state.moonDir);
    su.uZenithColor.value.copy(zenith);
    su.uHorizonColor.value.copy(horizon);
    su.uSunGlowColor.value.copy(sunsetAmount > 0.25 ? new THREE.Color(0xff8c42) : new THREE.Color(0xffdf9e));
    su.uNightFactor.value = nightFactor;
    su.uStormFactor.value = stormFactor;
    su.uTime.value = elapsed;

    // Hide rain when deeply inside the freezing Ice Zone (turns into snowfall!)
    const showRain = (weather === 'rain' || weather === 'storm') && cold < 0.55;
    this.rainLines.visible = showRain;
    if (showRain) {
      this.rainLines.position.set(playerPos.x, 0, playerPos.z);
      const speedY = weather === 'storm' ? 48 : 34;
      const slantX = weather === 'storm' ? -14 : -5;
      const posArr = this.rainPositions;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        posArr[idx] += slantX * dt;
        posArr[idx + 1] -= speedY * dt;
        if (posArr[idx + 1] < 0) {
          posArr[idx] = (Math.random() - 0.5) * 110;
          posArr[idx + 1] = 44 + Math.random() * 8;
          posArr[idx + 2] = (Math.random() - 0.5) * 110;
        }
        posArr[idx + 3] = posArr[idx] + slantX * 0.055;
        posArr[idx + 4] = posArr[idx + 1] - 2.3;
        posArr[idx + 5] = posArr[idx + 2] - 0.15;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Drifting 3D Snowfall inside the Ice Zone (blizzard wind in storms!)
    const showSnow = cold > 0.03;
    this.snowPoints.visible = showSnow;
    if (showSnow) {
      this.snowPoints.position.set(playerPos.x, 0, playerPos.z);
      this.snowMat.opacity = Math.min(0.95, cold * (weather === 'storm' ? 0.94 : 0.80));
      const fallSpeed = weather === 'storm' ? 12.5 : weather === 'rain' ? 7.8 : 4.8;
      const windX = weather === 'storm' ? -11.0 : -2.6;
      const windZ = weather === 'storm' ? 3.5 : 0.9;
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
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    this.snowPoints.geometry.dispose();
    this.snowMat.dispose();
    this.snowTex.dispose();
  }
}
