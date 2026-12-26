import * as THREE from 'three';

const WIND_RIBBON_VERTEX = /* glsl */ `
  attribute vec3 aOffset;
  attribute vec4 aParams; // x: phase, y: speedMult, z: length, w: swayAmp

  uniform float uTime;
  uniform float uFlowSpeed;
  uniform float uSteerBend;
  uniform float uThickness;

  varying vec2 vUv;
  varying float vProgress;
  varying float vPhase;

  void main() {
    vUv = uv;
    vPhase = aParams.x * 6.2831853;

    float prog = fract(uTime * uFlowSpeed * aParams.y + aParams.x);
    vProgress = prog;

    float u = uv.x; // 0..1 along ribbon length
    float len = aParams.z;
    float centerZ = mix(-44.0, 50.0, prog);

    float sway = sin(u * 6.2831853 + vPhase + prog * 4.2) * aParams.w;
    float steerArc = uSteerBend * (u - 0.5) * (len * 0.34);
    float liftY = sin(u * 4.7123889 + prog * 5.0 + vPhase * 0.5) * 0.62;

    // 45-degree aerodynamic ribbon cant so streaks stay legible from both low & high chase angles
    float crossPos = position.y * uThickness;
    vec3 p = vec3(
      aOffset.x + sway + steerArc + crossPos * 0.68,
      aOffset.y + liftY + crossPos * 0.73,
      centerZ + (u - 0.5) * len
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const WIND_SLIPSTREAM_VERTEX = /* glsl */ `
  attribute vec3 aOffset;
  attribute vec4 aParams; // x: phase, y: speedMult, z: length, w: swayAmp

  uniform float uTime;
  uniform float uFlowSpeed;
  uniform float uSteerBend;
  uniform float uThickness;
  uniform float uShipHalfW;
  uniform float uShipMastH;

  varying vec2 vUv;
  varying float vProgress;
  varying float vPhase;

  void main() {
    vUv = uv;
    vPhase = aParams.x * 6.2831853;

    float prog = fract(uTime * uFlowSpeed * 1.25 * aParams.y + aParams.x);
    vProgress = prog;

    float u = uv.x;
    float len = aParams.z;
    float centerZ = mix(-14.0, 26.0, prog);

    float sway = sin(u * 6.2831853 + vPhase + prog * 5.0) * aParams.w;
    float steerArc = uSteerBend * (u - 0.25) * (len * 0.42);
    float liftY = sin(u * 3.1415926 + prog * 4.0) * 0.35;

    float crossPos = position.y * uThickness;
    vec3 p = vec3(
      aOffset.x * uShipHalfW + sway + steerArc + crossPos * 0.70,
      aOffset.y * uShipMastH + liftY + crossPos * 0.71,
      centerZ + (u - 0.5) * len
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const WIND_RIBBON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uWindColor;

  varying vec2 vUv;
  varying float vProgress;
  varying float vPhase;

  void main() {
    float headTail = sin(vUv.x * 3.14159265);
    float edgeSoft = pow(sin(vUv.y * 3.14159265), 1.45);
    float lifeFade = smoothstep(0.0, 0.16, vProgress) * (1.0 - smoothstep(0.72, 1.0, vProgress));
    float pulse = 0.62 + 0.38 * smoothstep(-0.2, 0.9, sin((vUv.x - uTime * 1.8) * 7.5 + vPhase));

    float alpha = headTail * edgeSoft * lifeFade * pulse * uOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(uWindColor, alpha);
  }
`;

const WIND_MOTE_VERTEX = /* glsl */ `
  attribute vec4 aSeed; // x, y, zNormalized, speedPhase

  uniform float uTime;
  uniform float uFlowSpeed;
  uniform float uSteerBend;
  uniform float uPointSize;

  varying float vAlpha;

  void main() {
    float prog = fract(uTime * uFlowSpeed * (0.85 + 0.55 * aSeed.w) + aSeed.z);
    float z = mix(-42.0, 44.0, prog);
    float sway = sin(uTime * 2.2 + aSeed.w * 18.0 + prog * 6.0) * 1.4;
    float steer = uSteerBend * (prog - 0.35) * 9.0;

    vec3 p = vec3(aSeed.x + sway + steer, aSeed.y + sin(prog * 6.28318 + aSeed.w * 12.0) * 0.65, z);
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(uPointSize * (60.0 / max(10.0, -mvPos.z)), 1.5, 9.0);

    vAlpha = smoothstep(0.0, 0.15, prog) * (1.0 - smoothstep(0.75, 1.0, prog));
  }
`;

const WIND_MOTE_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uWindColor;

  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float soft = smoothstep(0.5, 0.05, d);
    float alpha = soft * soft * vAlpha * uOpacity;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(uWindColor, alpha);
  }
`;

export class WindVisualSystem {
  public group: THREE.Group;

  private ambientRibbons: THREE.InstancedMesh;
  private slipRibbons: THREE.InstancedMesh;
  private windMotes: THREE.Points;

  private ambientMat: THREE.ShaderMaterial;
  private slipMat: THREE.ShaderMaterial;
  private moteMat: THREE.ShaderMaterial;

  private colorDay = new THREE.Color(0xe6f7ff);
  private colorSunset = new THREE.Color(0xffdcb8);
  private colorNight = new THREE.Color(0x9fc6eb);
  private colorStorm = new THREE.Color(0xc5d8ea);
  private colorArctic = new THREE.Color(0xf0f9ff);
  private colorAbility = new THREE.Color(0xfde68a);
  private workColor = new THREE.Color();

  constructor(scene: THREE.Scene, isLowSpec: boolean) {
    this.group = new THREE.Group();
    scene.add(this.group);

    const identity = new THREE.Matrix4();

    // 1. Ambient Sea & Sky Wind Ribbons flowing past the ship
    const ambientCount = isLowSpec ? 20 : 38;
    const baseRibbonGeo = new THREE.PlaneGeometry(1, 0.24, 22, 1);
    const ambientGeo = baseRibbonGeo.clone();
    const ambOffsets = new Float32Array(ambientCount * 3);
    const ambParams = new Float32Array(ambientCount * 4);

    for (let i = 0; i < ambientCount; i++) {
      const sideBias = (Math.random() - 0.5) * 68;
      ambOffsets[i * 3] = Math.abs(sideBias) < 4 ? (sideBias < 0 ? -5.5 : 5.5) : sideBias;
      ambOffsets[i * 3 + 1] = 1.6 + Math.random() * 19.5;
      ambOffsets[i * 3 + 2] = 0;

      ambParams[i * 4] = Math.random(); // phase
      ambParams[i * 4 + 1] = 0.78 + Math.random() * 0.56; // speedMult
      ambParams[i * 4 + 2] = 9.0 + Math.random() * 11.0; // length
      ambParams[i * 4 + 3] = 0.55 + Math.random() * 1.15; // swayAmp
    }
    ambientGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(ambOffsets, 3));
    ambientGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(ambParams, 4));

    this.ambientMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlowSpeed: { value: 0.35 },
        uSteerBend: { value: 0 },
        uThickness: { value: 1.0 },
        uOpacity: { value: 0.24 },
        uWindColor: { value: new THREE.Color(0xe6f7ff) },
      },
      vertexShader: WIND_RIBBON_VERTEX,
      fragmentShader: WIND_RIBBON_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.ambientRibbons = new THREE.InstancedMesh(ambientGeo, this.ambientMat, ambientCount);
    for (let i = 0; i < ambientCount; i++) {
      this.ambientRibbons.setMatrixAt(i, identity);
    }
    this.ambientRibbons.instanceMatrix.needsUpdate = true;
    this.ambientRibbons.frustumCulled = false;
    this.ambientRibbons.renderOrder = 5;
    this.group.add(this.ambientRibbons);

    // 2. Yardarm & Masthead Slipstream Streaks peeling off the sails
    const slipCount = isLowSpec ? 8 : 14;
    const slipGeo = baseRibbonGeo.clone();
    const slipOffsets = new Float32Array(slipCount * 3);
    const slipParams = new Float32Array(slipCount * 4);

    for (let i = 0; i < slipCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const tier = (i % 4) / 3;
      slipOffsets[i * 3] = side * (0.42 + (i % 3) * 0.34);
      slipOffsets[i * 3 + 1] = 0.26 + tier * 0.68;
      slipOffsets[i * 3 + 2] = 0;

      slipParams[i * 4] = (i / slipCount) + Math.random() * 0.12;
      slipParams[i * 4 + 1] = 0.92 + Math.random() * 0.42;
      slipParams[i * 4 + 2] = 6.5 + Math.random() * 6.5;
      slipParams[i * 4 + 3] = 0.25 + Math.random() * 0.45;
    }
    slipGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(slipOffsets, 3));
    slipGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(slipParams, 4));

    this.slipMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlowSpeed: { value: 0.42 },
        uSteerBend: { value: 0 },
        uThickness: { value: 0.72 },
        uShipHalfW: { value: 6.5 },
        uShipMastH: { value: 18.0 },
        uOpacity: { value: 0.28 },
        uWindColor: { value: new THREE.Color(0xe6f7ff) },
      },
      vertexShader: WIND_SLIPSTREAM_VERTEX,
      fragmentShader: WIND_RIBBON_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.slipRibbons = new THREE.InstancedMesh(slipGeo, this.slipMat, slipCount);
    for (let i = 0; i < slipCount; i++) {
      this.slipRibbons.setMatrixAt(i, identity);
    }
    this.slipRibbons.instanceMatrix.needsUpdate = true;
    this.slipRibbons.frustumCulled = false;
    this.slipRibbons.renderOrder = 5;
    this.group.add(this.slipRibbons);

    baseRibbonGeo.dispose();

    // 3. Drifting Sunlit Air & Sea-Spray Motes streaking past the rigging
    const moteCount = isLowSpec ? 65 : 145;
    const moteGeo = new THREE.BufferGeometry();
    const motePositions = new Float32Array(moteCount * 3);
    const moteSeeds = new Float32Array(moteCount * 4);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = 0;
      motePositions[i * 3 + 1] = 0;
      motePositions[i * 3 + 2] = 0;

      moteSeeds[i * 4] = (Math.random() - 0.5) * 60;
      moteSeeds[i * 4 + 1] = 1.1 + Math.random() * 17.5;
      moteSeeds[i * 4 + 2] = Math.random();
      moteSeeds[i * 4 + 3] = Math.random();
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 4));

    this.moteMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlowSpeed: { value: 0.4 },
        uSteerBend: { value: 0 },
        uPointSize: { value: isLowSpec ? 3.2 : 2.8 },
        uOpacity: { value: 0.35 },
        uWindColor: { value: new THREE.Color(0xe6f7ff) },
      },
      vertexShader: WIND_MOTE_VERTEX,
      fragmentShader: WIND_MOTE_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });

    this.windMotes = new THREE.Points(moteGeo, this.moteMat);
    this.windMotes.frustumCulled = false;
    this.windMotes.renderOrder = 5;
    this.group.add(this.windMotes);
  }

  public update(
    elapsed: number,
    shipX: number,
    shipY: number,
    shipZ: number,
    heading: number,
    speedRatio: number,
    steerInput: number,
    shipWidth: number,
    shipLength: number,
    stormFactor: number,
    nightFactor: number,
    coldFactor: number,
    sunHeight: number,
    abilityActive: boolean,
    windDirAngle = Math.PI - heading,
    windStrength = 0.85
  ): void {
    this.group.position.set(shipX, shipY, shipZ);
    this.group.rotation.y = heading;

    const worldWindYaw = Math.PI - windDirAngle;
    const relWindYaw = worldWindYaw - heading;
    this.ambientRibbons.rotation.y = relWindYaw;
    this.windMotes.rotation.y = relWindYaw;

    const windPower = THREE.MathUtils.clamp(
      0.16 + windStrength * 0.42 + speedRatio * 0.42 + stormFactor * 0.36 + (abilityActive ? 0.25 : 0),
      0.14,
      1.45
    );
    const flowSpeed = 0.18 + windPower * 0.42;
    const steerBend = THREE.MathUtils.clamp(-steerInput * (0.4 + speedRatio * 0.8), -1.4, 1.4);

    // Dynamic atmospheric wind tint
    const sunsetMix = Math.exp(-Math.pow((sunHeight - 0.08) / 0.18, 2));
    this.workColor
      .copy(this.colorDay)
      .lerp(this.colorSunset, sunsetMix * 0.75)
      .lerp(this.colorNight, nightFactor * 0.72)
      .lerp(this.colorStorm, stormFactor * 0.55)
      .lerp(this.colorArctic, coldFactor * 0.65);

    if (abilityActive) {
      this.workColor.lerp(this.colorAbility, 0.35);
    }

    const baseOpacity = THREE.MathUtils.clamp(
      0.06 + speedRatio * 0.30 + stormFactor * 0.16 + (abilityActive ? 0.12 : 0),
      0.05,
      0.52
    );

    const au = this.ambientMat.uniforms;
    au.uTime.value = elapsed;
    au.uFlowSpeed.value = flowSpeed;
    au.uSteerBend.value = steerBend;
    au.uThickness.value = 0.85 + windPower * 0.42;
    au.uOpacity.value = baseOpacity;
    au.uWindColor.value.copy(this.workColor);

    const su = this.slipMat.uniforms;
    su.uTime.value = elapsed;
    su.uFlowSpeed.value = flowSpeed * 1.15;
    su.uSteerBend.value = steerBend;
    su.uThickness.value = 0.65 + speedRatio * 0.45;
    su.uShipHalfW.value = shipWidth * 0.82;
    su.uShipMastH.value = Math.max(12, shipLength * 0.78);
    su.uOpacity.value = THREE.MathUtils.clamp(speedRatio * 0.38 + (abilityActive ? 0.14 : 0) + stormFactor * 0.1, 0.0, 0.52);
    su.uWindColor.value.copy(this.workColor);

    const mu = this.moteMat.uniforms;
    mu.uTime.value = elapsed;
    mu.uFlowSpeed.value = flowSpeed * 1.2;
    mu.uSteerBend.value = steerBend;
    mu.uOpacity.value = THREE.MathUtils.clamp(0.14 + speedRatio * 0.32 + stormFactor * 0.24, 0.1, 0.62);
    mu.uWindColor.value.copy(this.workColor);
  }

  public dispose(): void {
    this.ambientRibbons.geometry.dispose();
    this.ambientMat.dispose();
    this.slipRibbons.geometry.dispose();
    this.slipMat.dispose();
    this.windMotes.geometry.dispose();
    this.moteMat.dispose();
  }
}
