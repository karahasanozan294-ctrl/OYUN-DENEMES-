import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { NavalAudioEngine } from './audio';
import {
  ComputedCrewBonuses,
  CrewAssignment,
  ShipAbilitySpec,
  computeCrewBonuses,
  getCaptainById,
  getShipAbility,
} from './crewData';
import { OceanSystem, sampleGerstnerWave } from './ocean';
import { RegionConfig, WorldRegionId, getRegionById } from './regions';
import { BuiltShipModel, buildCompositeShip } from './shipBuilder';
import {
  ComputedShipStats,
  DEFAULT_GRAPHICS,
  GraphicsSettings,
  QualityPreset,
  SHIPS_CATALOG,
  ShipSpec,
  UpgradeLevels,
  WeatherType,
  computeShipStats,
  getQualityProfile,
  getShipById,
} from './shipsData';
import { SkyWeatherSystem } from './skyWeather';
import { ProceduralTextureSet, createProceduralTextureSet, disposeProceduralTextureSet } from './textures';
import { WindVisualSystem } from './windSystem';
import { IslandBiome, IslandCollider, LootDrop, WorldEnvironment, buildOpenWorldArchipelago, computeArcticFactor, createLootCrateMesh } from './worldBuilder';

export interface HudShipBlip {
  id: number;
  x: number;
  z: number;
  hpRatio: number;
  isBoss: boolean;
  isHostile?: boolean;
  name: string;
}

export interface HudIslandBlip {
  name: string;
  x: number;
  z: number;
  radius: number;
  biome?: IslandBiome;
  hasCity?: boolean;
  citySize?: string;
  hasDock?: boolean;
  kind?: 'island' | 'continent' | 'continent_lobe';
}

export interface IncomingAttackHud {
  attackerName: string;
  kind: 'broadside' | 'mortar' | 'ram';
  timeLeft: number;
  totalTime: number;
}

export interface GameHudSnapshot {
  hp: number;
  maxHp: number;
  speedKnots: number;
  sailLevel: number;
  headingDeg: number;
  playerX: number;
  playerZ: number;
  broadsideCd: number;
  broadsideMaxCd: number;
  heavyCd: number;
  heavyMaxCd: number;
  mortarCd: number;
  mortarMaxCd: number;
  chainCd: number;
  chainMaxCd: number;
  braceCd: number;
  braceMaxCd: number;
  braceActive: boolean;
  braceTimeLeft: number;
  shipAbilityName: string;
  shipAbilitySummary: string;
  shipAbilityCd: number;
  shipAbilityMaxCd: number;
  shipAbilityActive: boolean;
  shipAbilityTimeLeft: number;
  activeCaptainName: string;
  synergyNote: string | null;
  lockedTargetName: string | null;
  lockedTargetClass: string;
  lockedTargetIsBoss: boolean;
  lockedTargetHp: number;
  lockedTargetMaxHp: number;
  lockedTargetDist: number;
  lockedTargetWeakPoint: number;
  lockedTargetSlowed: number;
  incomingAttack: IncomingAttackHud | null;
  timeOfDay: number;
  weather: WeatherType;
  enemies: HudShipBlip[];
  islands: HudIslandBlip[];
  nearbyEvent: string | null;
  isSunk: boolean;
  inIceZone: boolean;
  regionId: WorldRegionId;
  rudderSteer: number;
}

interface ChargingAttack {
  kind: 'broadside' | 'mortar' | 'ram';
  timer: number;
  totalTime: number;
  targetX?: number;
  targetZ?: number;
  side?: 'port' | 'starboard';
}

interface ActiveShip {
  id: number;
  spec: ShipSpec;
  stats: ComputedShipStats;
  model: BuiltShipModel;
  x: number;
  z: number;
  heading: number;
  speed: number;
  hp: number;
  maxHp: number;
  broadsideTimer: number;
  heavyTimer: number;
  mortarTimer: number;
  chainTimer: number;
  weakPointTimer: number;
  slowTimer: number;
  chargingAttack: ChargingAttack | null;
  isPlayer: boolean;
  isBoss: boolean;
  isHostile: boolean;
  patrolHeading: number;
  aiStateTimer: number;
  aiCircleDir: number;
  sinking: boolean;
  sinkProgress: number;
  bankAngle: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  kind: 'broadside' | 'heavy' | 'mortar' | 'chain';
  fromPlayer: boolean;
  damage: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  maxAge: number;
  aoeRadius: number;
}

interface Particle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  gravity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: GameHudSnapshot) => void;
  onKillReward: (gold: number, infamy: number, shipName: string, isBoss: boolean) => void;
  onLootCollected: (gold: number, heal: number) => void;
  onPlayerSunk: () => void;
  onContextLost: (lost: boolean) => void;
  onWeatherAutoChange?: (weather: WeatherType) => void;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class NavalEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public audio: NavalAudioEngine;

  private isSoftwareGl: boolean;
  private isLowSpec: boolean;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private enhancePass: ShaderPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private ocean!: OceanSystem;
  private skyWeather!: SkyWeatherSystem;
  private windSystem!: WindVisualSystem;
  private world!: WorldEnvironment;

  private playerShip!: ActiveShip;
  private enemies: ActiveShip[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private loots: LootDrop[] = [];

  private mortarRing!: THREE.Mesh;
  private aimLine!: THREE.Line;
  private broadsideFanMesh!: THREE.Mesh;
  private weakPointMesh!: THREE.Mesh;
  private enemyDangerRingMesh!: THREE.Mesh;
  private enemyMortarWarnMesh!: THREE.Mesh;
  private braceShieldMesh!: THREE.Mesh;
  private abilityAuraMesh!: THREE.Mesh;

  private playerBraceTimer = 0;
  private playerBraceCd = 0;
  private playerBraceMaxCd = 4.6;
  private playerBraceStartedAt = -99;

  private currentUpgrades: UpgradeLevels;
  private captainId = 'captain_alonzo';
  private assignedCrew: CrewAssignment = {
    gunner: null,
    helmsman: null,
    quartermaster: null,
    carpenter: null,
  };
  private crewBonuses: ComputedCrewBonuses;
  private currentShipAbility: ShipAbilitySpec;
  private abilityActiveTimer = 0;
  private abilityCd = 0;
  private regenAccum = 0;

  private keys = new Set<string>();
  private touchSteer = 0;
  private touchThrottle = 0;
  private currentSteer = 0;
  private sailLevel = 2;
  private anchorStopPending = false;
  private anchorMinDelay = 0;
  private anchorSplashTimer = 0;
  private camYawOffset = 0;
  private camPitch = 0.34;
  private camDistance = 36;
  private camShake = 0;
  private currentLookAt = new THREE.Vector3();
  private currentCamPos = new THREE.Vector3(0, 16, 38);

  private timeOfDay = 0.64;
  private autoTimeCycle = true;
  private weather: WeatherType = 'clear';
  private autoWeather = true;
  private weatherFrontTimer = 42;
  private bowSprayTimer = 0;
  private quality: QualityPreset = 'auto';
  private graphics: GraphicsSettings = { ...DEFAULT_GRAPHICS };
  private currentRegion: RegionConfig = getRegionById('caribbean');

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudTimer = 0;
  private wakeTimer = 0;
  private eventBanner: string | null = null;
  private eventBannerTimer = 0;
  private inIceZone = false;
  private nextEntityId = 1;

  private ballGeo = new THREE.SphereGeometry(0.32, 8, 8);
  private heavyBallGeo = new THREE.SphereGeometry(0.48, 8, 8);
  private mortarShellGeo = new THREE.SphereGeometry(0.55, 10, 10);
  private chainGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.3, 8);
  private ballMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.85, roughness: 0.3 });
  private heavyMat = new THREE.MeshStandardMaterial({
    color: 0xff6b24,
    emissive: 0xff3b00,
    emissiveIntensity: 2.2,
    metalness: 0.5,
    roughness: 0.3,
  });
  private mortarMat = new THREE.MeshStandardMaterial({
    color: 0x261c1a,
    emissive: 0xe64900,
    emissiveIntensity: 1.8,
    roughness: 0.4,
  });
  private chainMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.0,
    metalness: 0.8,
    roughness: 0.2,
  });

  private boundOnResize: () => void;
  private boundOnKeyDown: (e: KeyboardEvent) => void;
  private boundOnKeyUp: (e: KeyboardEvent) => void;

  constructor(
    container: HTMLElement,
    initialShipId: string,
    initialUpgrades: UpgradeLevels,
    initialSettings: {
      quality: QualityPreset;
      graphics?: GraphicsSettings;
      regionId?: WorldRegionId;
      timeOfDay: number;
      autoTimeCycle: boolean;
      weather: WeatherType;
      autoWeather?: boolean;
      soundEnabled: boolean;
      captainId?: string;
      assignedCrew?: CrewAssignment;
    },
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentUpgrades = { ...initialUpgrades };
    if (initialSettings.captainId) this.captainId = initialSettings.captainId;
    if (initialSettings.assignedCrew) this.assignedCrew = { ...initialSettings.assignedCrew };
    this.crewBonuses = computeCrewBonuses(initialShipId, this.captainId, this.assignedCrew);
    this.currentShipAbility = getShipAbility(initialShipId);

    this.quality = initialSettings.quality;
    this.graphics = initialSettings.graphics ? { ...initialSettings.graphics } : { ...DEFAULT_GRAPHICS };
    this.currentRegion = getRegionById(initialSettings.regionId);
    this.timeOfDay = initialSettings.timeOfDay;
    this.autoTimeCycle = initialSettings.autoTimeCycle;
    this.weather = initialSettings.weather;
    this.autoWeather = initialSettings.autoWeather ?? true;

    this.audio = new NavalAudioEngine();
    this.audio.setEnabled(initialSettings.soundEnabled);

    this.isSoftwareGl = detectSoftwareWebGL();
    const isMobileTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(this.quality, isMobileTouch);
    this.isLowSpec = this.isSoftwareGl || profile.isLowSpec;

    this.initRenderer();
    this.initScene(initialShipId, initialUpgrades);
    this.initPostProcessing();

    this.boundOnResize = this.handleResize.bind(this);
    this.boundOnKeyDown = this.handleKeyDown.bind(this);
    this.boundOnKeyUp = this.handleKeyUp.bind(this);

    window.addEventListener('resize', this.boundOnResize);
    window.addEventListener('keydown', this.boundOnKeyDown);
    window.addEventListener('keyup', this.boundOnKeyUp);

    this.clock.start();
    this.tick();
  }

  private initRenderer(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setSize(w, h);
    this.applyQualityPixelRatio();
    this.renderer.shadowMap.enabled = !this.isLowSpec;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.callbacks.onContextLost(false);
    });

    this.container.appendChild(canvas);
  }

  private initPostProcessing(): void {
    if (this.isSoftwareGl) {
      this.composer = null;
      this.bloomPass = null;
      this.enhancePass = null;
      return;
    }
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));

    // Half-res subtle HDR Bloom ONLY for lanterns, dusk windows, muzzle flashes & fireballs (prevents water/hull whiteout)
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
      this.graphics.bloomStrength,
      0.24, // radius
      1.26  // threshold
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    // Display-space GPU enhancement pass (CAS-style unsharp clarity, vibrance, contrast, vignette)
    const initPr = this.renderer.getPixelRatio();
    const enhanceShader = {
      uniforms: {
        tDiffuse: { value: null },
        uResolution: { value: new THREE.Vector2(Math.max(1, Math.floor(w * initPr)), Math.max(1, Math.floor(h * initPr))) },
        uSharpen: { value: this.graphics.sharpen },
        uVibrance: { value: this.graphics.vibrance },
        uContrast: { value: this.graphics.contrast },
        uVignette: { value: this.graphics.vignette },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uSharpen;
        uniform float uVibrance;
        uniform float uContrast;
        uniform float uVignette;
        varying vec2 vUv;

        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          vec3 col = base.rgb;

          // Adaptive clamped CAS unsharp mask for razor-sharp colonial balconies, rigging, and wave crests
          if (uSharpen > 0.005) {
            vec2 texel = 1.0 / max(uResolution, vec2(1.0));
            vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
            vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
            vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
            vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
            vec3 blur = (n + s + e + w) * 0.25;
            vec3 detail = clamp(col - blur, vec3(-0.22), vec3(0.22));
            col = clamp(col + detail * (uSharpen * 1.28), 0.0, 1.0);
          }

          // Contrast pivot around perceptual mid-grey
          col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

          // Filmic ACES warm sunlit highlight / cool marine-shadow split toning
          float lumaTon = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 shadowTint = vec3(0.94, 0.98, 1.05);
          vec3 hiTint = vec3(1.04, 1.01, 0.95);
          col = clamp(col * mix(shadowTint, hiTint, smoothstep(0.18, 0.85, lumaTon)), 0.0, 1.0);

          // Vibrance (boosts muted tones slightly more than already-saturated colors)
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
          float vibMix = mix(uVibrance, 1.0, sat * 0.45);
          col = clamp(mix(vec3(luma), col, vibMix), 0.0, 1.0);

          // Soft cinematic edge vignette
          if (uVignette > 0.005) {
            vec2 d = vUv - 0.5;
            float dist = length(d) * 1.4142;
            float vig = 1.0 - smoothstep(0.55, 1.18, dist) * uVignette;
            col *= vig;
          }

          gl_FragColor = vec4(col, base.a);
        }
      `,
    };
    const enhancePass = new ShaderPass(enhanceShader);
    composer.addPass(enhancePass);

    this.bloomPass = bloom;
    this.enhancePass = enhancePass;
    this.composer = composer;
    this.applyGraphicsState();
  }

  private applyQualityPixelRatio(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(this.quality, isTouch);
    const scale = THREE.MathUtils.clamp(this.graphics.renderScale || 1.0, 0.7, 1.35);
    const minRatio = profile.id === 'lowest' ? 0.65 : 0.75;
    this.renderer.setPixelRatio(Math.min(profile.maxPixelRatio, Math.max(minRatio, dpr * scale)));
  }

  private applyGraphicsState(): void {
    if (!this.renderer) return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(this.quality, isTouch);
    this.renderer.toneMappingExposure = THREE.MathUtils.clamp(this.graphics.exposure, 0.75, 1.6);
    const shadowsOn =
      !this.isSoftwareGl &&
      this.graphics.shadowsEnabled &&
      profile.shadowMapSize > 0;
    this.renderer.shadowMap.enabled = shadowsOn;
    if (this.skyWeather) {
      const mapSize = profile.shadowMapSize > 0 ? profile.shadowMapSize : 512;
      this.skyWeather.setShadowsEnabled(shadowsOn, mapSize);
    }
    if (this.scene) {
      const modeBoost =
        this.graphics.mode === 'cinematic' ? 1.06 : this.graphics.mode === 'vivid' ? 1.02 : 0.94;
      this.scene.environmentIntensity = profile.envIntensity * modeBoost;
    }
    if (this.bloomPass) {
      const allowBloom = this.graphics.bloomEnabled && this.graphics.bloomStrength > 0.01;
      this.bloomPass.enabled = allowBloom;
      this.bloomPass.strength = THREE.MathUtils.clamp(this.graphics.bloomStrength, 0, 0.8);
    }
    if (this.enhancePass) {
      this.enhancePass.uniforms.uSharpen.value = THREE.MathUtils.clamp(this.graphics.sharpen, 0, 1.2);
      this.enhancePass.uniforms.uVibrance.value = THREE.MathUtils.clamp(this.graphics.vibrance, 0.6, 1.6);
      this.enhancePass.uniforms.uContrast.value = THREE.MathUtils.clamp(this.graphics.contrast, 0.8, 1.45);
      this.enhancePass.uniforms.uVignette.value = THREE.MathUtils.clamp(this.graphics.vignette, 0, 0.7);
    }
    this.applyQualityPixelRatio();
  }

  private initScene(shipId: string, upgrades: UpgradeLevels): void {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x8ecae6, 0.00105);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.5, 1400);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.98;
    pmremGenerator.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextureSet(maxAniso);

    this.skyWeather = new SkyWeatherSystem(this.scene, this.isLowSpec);
    this.windSystem = new WindVisualSystem(this.scene, this.isLowSpec);

    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const initProfile = getQualityProfile(this.quality, isTouch);
    const oceanSegs = this.isSoftwareGl ? 64 : initProfile.oceanSegs;
    this.ocean = new OceanSystem(oceanSegs);
    this.ocean.setRegionColors(
      this.currentRegion.oceanDeepHex,
      this.currentRegion.oceanShallowHex,
      this.currentRegion.oceanCrestHex
    );
    this.scene.add(this.ocean.seabedMesh);
    this.scene.add(this.ocean.mesh);

    this.world = buildOpenWorldArchipelago(this.textures, this.isLowSpec, this.currentRegion);
    this.world.group.renderOrder = 1;
    this.scene.add(this.world.group);
    this.ocean.setIslands(this.world.islands, this.currentRegion.spawnX, this.currentRegion.spawnZ);

    const ringGeo = new THREE.RingGeometry(4.5, 6.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mortarRing = new THREE.Mesh(ringGeo, ringMat);
    this.mortarRing.visible = false;
    this.mortarRing.renderOrder = 3;
    this.scene.add(this.mortarRing);

    const aimGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.5, 0),
      new THREE.Vector3(0, 0.5, -35),
    ]);
    const aimMat = new THREE.LineBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.25,
    });
    this.aimLine = new THREE.Line(aimGeo, aimMat);
    this.aimLine.renderOrder = 3;
    this.scene.add(this.aimLine);

    // AC Pirates 3D Broadside Water Aim Fan
    const fanGeo = new THREE.CircleGeometry(56, 20, -Math.PI * 0.14, Math.PI * 0.28);
    fanGeo.rotateX(-Math.PI / 2);
    const fanMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.broadsideFanMesh = new THREE.Mesh(fanGeo, fanMat);
    this.broadsideFanMesh.renderOrder = 2;
    this.scene.add(this.broadsideFanMesh);

    // Golden Weak-Point Halo over exposed enemy hull
    const wpGeo = new THREE.TorusGeometry(4.6, 0.28, 8, 28);
    wpGeo.rotateX(Math.PI / 2);
    const wpMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.weakPointMesh = new THREE.Mesh(wpGeo, wpMat);
    this.weakPointMesh.visible = false;
    this.weakPointMesh.renderOrder = 4;
    this.scene.add(this.weakPointMesh);

    // Crimson Danger Telegraph Ring on enemy ship charging an attack
    const dangerGeo = new THREE.RingGeometry(6.8, 8.6, 28);
    dangerGeo.rotateX(-Math.PI / 2);
    const dangerMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.enemyDangerRingMesh = new THREE.Mesh(dangerGeo, dangerMat);
    this.enemyDangerRingMesh.visible = false;
    this.enemyDangerRingMesh.renderOrder = 3;
    this.scene.add(this.enemyDangerRingMesh);

    // Incoming Enemy Mortar Landing Danger Ring on water
    const warnGeo = new THREE.RingGeometry(8.5, 11.2, 28);
    warnGeo.rotateX(-Math.PI / 2);
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.enemyMortarWarnMesh = new THREE.Mesh(warnGeo, warnMat);
    this.enemyMortarWarnMesh.visible = false;
    this.enemyMortarWarnMesh.renderOrder = 3;
    this.scene.add(this.enemyMortarWarnMesh);

    // Player Brace Defensive Shield Halo
    const braceGeo = new THREE.TorusGeometry(9.8, 0.32, 8, 32);
    braceGeo.rotateX(Math.PI / 2);
    const braceMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.braceShieldMesh = new THREE.Mesh(braceGeo, braceMat);
    this.braceShieldMesh.visible = false;
    this.braceShieldMesh.renderOrder = 4;
    this.scene.add(this.braceShieldMesh);

    // Ship Signature Ability Golden/Emerald Aura Ring
    const abilityGeo = new THREE.RingGeometry(10.5, 12.6, 36);
    abilityGeo.rotateX(-Math.PI / 2);
    const abilityMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.abilityAuraMesh = new THREE.Mesh(abilityGeo, abilityMat);
    this.abilityAuraMesh.visible = false;
    this.abilityAuraMesh.renderOrder = 4;
    this.scene.add(this.abilityAuraMesh);

    this.spawnPlayerShip(shipId, upgrades, true);
    this.ensureEnemyFleet();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private computeEffectivePlayerStats(spec: ShipSpec, upgrades: UpgradeLevels): ComputedShipStats {
    const base = computeShipStats(spec, upgrades);
    const b = this.crewBonuses;
    return {
      maxHp: Math.round(base.maxHp * b.hpMult),
      maxSpeed: Number((base.maxSpeed * b.speedMult).toFixed(1)),
      turnSpeed: Number((base.turnSpeed * b.turnMult).toFixed(2)),
      broadsideDmg: Math.round(base.broadsideDmg * b.broadsideMult),
      heavyDmg: Math.round(base.heavyDmg * b.heavyMult),
      mortarDmg: Math.round(base.mortarDmg * b.mortarMult),
      chainDmg: Math.round(base.chainDmg * b.chainMult),
      broadsideReload: Math.max(0.85, Number((base.broadsideReload * b.reloadMult).toFixed(2))),
      heavyReload: Math.max(1.9, Number((base.heavyReload * b.reloadMult).toFixed(2))),
      mortarReload: Math.max(2.6, Number((base.mortarReload * b.reloadMult).toFixed(2))),
      chainReload: Math.max(2.2, Number((base.chainReload * b.reloadMult).toFixed(2))),
    };
  }

  public setCrewLoadout(captainId: string, assignedCrew: CrewAssignment): void {
    this.captainId = captainId;
    this.assignedCrew = { ...assignedCrew };
    if (!this.playerShip) return;
    this.crewBonuses = computeCrewBonuses(this.playerShip.spec.id, this.captainId, this.assignedCrew);
    const prevRatio = this.playerShip.hp / Math.max(1, this.playerShip.maxHp);
    const nextStats = this.computeEffectivePlayerStats(this.playerShip.spec, this.currentUpgrades);
    this.playerShip.stats = nextStats;
    this.playerShip.maxHp = nextStats.maxHp;
    this.playerShip.hp = this.playerShip.sinking ? 0 : Math.max(1, Math.round(nextStats.maxHp * prevRatio));
    if (this.crewBonuses.synergyNote) {
      this.showBanner(this.crewBonuses.synergyNote);
    }
    this.emitHudSnapshot();
  }

  public spawnPlayerShip(shipId: string, upgrades: UpgradeLevels, resetPos = false): void {
    const prevX = this.playerShip && !resetPos ? this.playerShip.x : this.currentRegion.spawnX;
    const prevZ = this.playerShip && !resetPos ? this.playerShip.z : this.currentRegion.spawnZ;
    const prevHeading = this.playerShip && !resetPos ? this.playerShip.heading : 0;

    if (this.playerShip) {
      this.disposeShipModel(this.playerShip);
    }

    this.currentUpgrades = { ...upgrades };
    this.crewBonuses = computeCrewBonuses(shipId, this.captainId, this.assignedCrew);
    this.currentShipAbility = getShipAbility(shipId);
    this.abilityActiveTimer = 0;
    this.abilityCd = 0;

    const spec = getShipById(shipId);
    const stats = this.computeEffectivePlayerStats(spec, upgrades);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const model = buildCompositeShip(spec, this.textures, maxAniso, {
      isPlayer: true,
      armorLevel: upgrades.hull,
      isLowSpec: this.isLowSpec,
    });

    this.scene.add(model.root);
    this.playerShip = {
      id: this.nextEntityId++,
      spec,
      stats,
      model,
      x: prevX,
      z: prevZ,
      heading: prevHeading,
      speed: 0,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      broadsideTimer: 0,
      heavyTimer: 0,
      mortarTimer: 0,
      chainTimer: 0,
      weakPointTimer: 0,
      slowTimer: 0,
      chargingAttack: null,
      isPlayer: true,
      isBoss: false,
      isHostile: false,
      patrolHeading: 0,
      aiStateTimer: 0,
      aiCircleDir: 1,
      sinking: false,
      sinkProgress: 0,
      bankAngle: 0,
    };

    if (resetPos) {
      this.currentCamPos.set(prevX, 16, prevZ + 38);
      this.currentLookAt.set(prevX, 4, prevZ);
    }
    this.enemies.forEach((e) => {
      e.isHostile = false;
      e.chargingAttack = null;
    });
  }

  public repairPlayerShip(): void {
    if (!this.playerShip) return;
    this.playerShip.hp = this.playerShip.maxHp;
    this.playerShip.sinking = false;
    this.playerShip.sinkProgress = 0;
    this.enemies.forEach((e) => {
      e.isHostile = false;
      e.chargingAttack = null;
    });
    this.showBanner('Gemi onarıldı, yelkenler fora!');
  }

  private disposeShipModel(ship: ActiveShip): void {
    this.scene.remove(ship.model.root);
    ship.model.disposables.geometries.forEach((g) => g.dispose());
    ship.model.disposables.materials.forEach((m) => m.dispose());
    ship.model.disposables.textures.forEach((t) => t.dispose());
  }

  private spawnAiShip(spec: ShipSpec, isBoss: boolean, x: number, z: number, heading?: number): void {
    const baseUpgrades: UpgradeLevels = { hull: 1, broadside: 1, heavy: 1, mortar: 1, sails: 1 };
    const stats = computeShipStats(spec, baseUpgrades);
    const enemyHp = Math.round(stats.maxHp * (isBoss ? 0.95 : 0.62));
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const model = buildCompositeShip(spec, this.textures, maxAniso, {
      isPlayer: false,
      armorLevel: isBoss ? 3 : 1,
      isLowSpec: this.isLowSpec,
    });

    const spawnHeading = heading ?? Math.random() * Math.PI * 2;
    this.scene.add(model.root);
    this.enemies.push({
      id: this.nextEntityId++,
      spec,
      stats,
      model,
      x,
      z,
      heading: spawnHeading,
      speed: stats.maxSpeed * 0.45,
      hp: enemyHp,
      maxHp: enemyHp,
      broadsideTimer: 2.0 + Math.random() * 2.5,
      heavyTimer: 4 + Math.random() * 3,
      mortarTimer: 6 + Math.random() * 4,
      chainTimer: 0,
      weakPointTimer: 0,
      slowTimer: 0,
      chargingAttack: null,
      isPlayer: false,
      isBoss,
      isHostile: false,
      patrolHeading: spawnHeading,
      aiStateTimer: 3 + Math.random() * 5,
      aiCircleDir: Math.random() < 0.5 ? 1 : -1,
      sinking: false,
      sinkProgress: 0,
      bankAngle: 0,
    });
  }

  private ensureEnemyFleet(): void {
    const desiredCount = this.isLowSpec ? 5 : 7;
    while (this.enemies.length < desiredCount) {
      const hasBoss = this.enemies.some((e) => e.isBoss);
      const spawnBoss = !hasBoss && Math.random() < 0.45;

      let spec: ShipSpec;
      if (spawnBoss) {
        const legPool = SHIPS_CATALOG.filter((s) => s.isLegendary);
        spec = legPool[Math.floor(Math.random() * legPool.length)];
      } else {
        const stdPool = SHIPS_CATALOG.filter((s) => !s.isLegendary);
        spec = stdPool[Math.floor(Math.random() * stdPool.length)];
      }

      let sx = 0;
      let sz = 0;
      for (let attempt = 0; attempt < 15; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 115 + Math.random() * 145;
        sx = this.playerShip.x + Math.cos(ang) * dist;
        sz = this.playerShip.z + Math.sin(ang) * dist;
        if (!this.isInsideIsland(sx, sz, 28)) {
          break;
        }
      }

      const spawnHeading = Math.random() * Math.PI * 2;
      this.spawnAiShip(spec, spawnBoss, sx, sz, spawnHeading);

      // Iconic AC4 Black Flag / Resynced Twin Encounter: Royal Sovereign & HMS Fearless sail in tandem
      if (
        spawnBoss &&
        this.enemies.length < desiredCount &&
        (spec.id === 'legendary_royal_sovereign' || spec.id === 'legendary_hms_fearless')
      ) {
        const twinId =
          spec.id === 'legendary_royal_sovereign'
            ? 'legendary_hms_fearless'
            : 'legendary_royal_sovereign';
        const twinSpec = SHIPS_CATALOG.find((s) => s.id === twinId);
        if (twinSpec) {
          const tx = sx + Math.cos(spawnHeading) * 34;
          const tz = sz - Math.sin(spawnHeading) * 34;
          if (!this.isInsideIsland(tx, tz, 24)) {
            this.spawnAiShip(twinSpec, true, tx, tz, spawnHeading);
          }
        }
      }
    }
  }

  private isInsideIsland(x: number, z: number, pad: number): IslandCollider | null {
    for (let i = 0; i < this.world.islands.length; i++) {
      const isl = this.world.islands[i];
      const dx = x - isl.x;
      const dz = z - isl.z;
      if (dx * dx + dz * dz < (isl.radius + pad) * (isl.radius + pad)) {
        return isl;
      }
    }
    return null;
  }

  public setTouchControls(steer: number, throttle: number): void {
    this.touchSteer = THREE.MathUtils.clamp(steer, -1, 1);
    this.touchThrottle = THREE.MathUtils.clamp(throttle, -1, 1);
    if (throttle > 0.45) this.applySailLevelChange(2);
    else if (throttle > 0.1) this.applySailLevelChange(1);
    else if (throttle < -0.35) this.applySailLevelChange(0);
  }

  public setRudderSteer(steer: number): void {
    this.touchSteer = THREE.MathUtils.clamp(steer, -1, 1);
    this.touchThrottle = 0;
  }

  public cycleSailLevel(): void {
    this.applySailLevelChange((this.sailLevel + 1) % 3);
  }

  public setSailLevel(level: number): void {
    this.applySailLevelChange(THREE.MathUtils.clamp(level, 0, 2));
  }

  private applySailLevelChange(nextLevel: number): void {
    const clamped = THREE.MathUtils.clamp(nextLevel, 0, 2);
    if (clamped === this.sailLevel) return;
    const prev = this.sailLevel;
    this.sailLevel = clamped;
    this.audio.unlock();

    if (clamped === 0 && prev > 0) {
      this.audio.playAnchorDrop();
      this.anchorStopPending = true;
      this.anchorMinDelay = 0.85;
      this.anchorSplashTimer = 0.41;
      this.showBanner('Demir bırakılıyor...');
    } else if (clamped > 0) {
      this.anchorStopPending = false;
      this.anchorSplashTimer = 0;
      this.audio.playSailSet(clamped, prev === 0);
      if (prev === 0) {
        this.showBanner(clamped === 2 ? 'Demir alındı — Tam yelken!' : 'Demir alındı — Yarım yelken');
      }
    }
  }

  public orbitCamera(deltaYaw: number, deltaPitch: number): void {
    this.camYawOffset += deltaYaw;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + deltaPitch, 0.14, 1.05);
  }

  public zoomCamera(delta: number): void {
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + delta, 20, 68);
  }

  public setWeather(weather: WeatherType, autoWeather?: boolean): void {
    this.weather = weather;
    if (autoWeather !== undefined) {
      this.autoWeather = autoWeather;
    }
    this.weatherFrontTimer = 44 + Math.random() * 28;
  }

  public setAutoWeather(autoWeather: boolean): void {
    this.autoWeather = autoWeather;
    if (autoWeather) {
      this.weatherFrontTimer = Math.min(this.weatherFrontTimer, 22);
    }
  }

  public setTimeOfDay(time: number, autoCycle: boolean): void {
    this.timeOfDay = ((time % 1) + 1) % 1;
    this.autoTimeCycle = autoCycle;
  }

  public setQuality(quality: QualityPreset, applyPresetGraphics = false): void {
    this.quality = quality;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(quality, isTouch);
    this.isLowSpec = this.isSoftwareGl || profile.isLowSpec;
    if (applyPresetGraphics) {
      this.graphics = { ...profile.graphics };
    }
    if (this.ocean) {
      this.ocean.setSegments(this.isSoftwareGl ? 64 : profile.oceanSegs);
    }
    this.applyGraphicsState();
    this.handleResize();
  }

  public setGraphicsSettings(settings: GraphicsSettings): void {
    const scaleChanged = Math.abs((this.graphics.renderScale || 1) - (settings.renderScale || 1)) > 0.001;
    this.graphics = { ...settings };
    this.applyGraphicsState();
    if (scaleChanged) {
      this.handleResize();
    }
  }

  public travelToRegion(regionId: WorldRegionId): void {
    const nextRegion = getRegionById(regionId);
    this.currentRegion = nextRegion;

    // Clear active projectiles, loots, and enemy fleet from previous sea
    this.projectiles.forEach((p) => {
      this.scene.remove(p.mesh);
    });
    this.projectiles = [];
    this.loots.forEach((l) => {
      this.scene.remove(l.mesh);
    });
    this.loots = [];
    this.enemies.forEach((e) => this.disposeShipModel(e));
    this.enemies = [];

    // Dispose and rebuild world archipelago exclusively for the chosen region
    this.scene.remove(this.world.group);
    this.world.dispose();
    this.world = buildOpenWorldArchipelago(this.textures, this.isLowSpec, nextRegion);
    this.world.group.renderOrder = 1;
    this.scene.add(this.world.group);

    // Move player ship cleanly to region harbor spawn point & repair lightly
    if (this.playerShip) {
      this.playerShip.x = nextRegion.spawnX;
      this.playerShip.z = nextRegion.spawnZ;
      this.playerShip.heading = 0;
      this.playerShip.speed = 0;
      this.playerShip.bankAngle = 0;
      this.playerShip.sinking = false;
      this.playerShip.sinkProgress = 0;
      this.playerShip.hp = this.playerShip.maxHp;
      this.currentCamPos.set(nextRegion.spawnX, 16, nextRegion.spawnZ + 38);
      this.currentLookAt.set(nextRegion.spawnX, 4, nextRegion.spawnZ);
    }

    // Apply region ocean palette, weather, time of day, and snowfall state
    this.ocean.setRegionColors(
      nextRegion.oceanDeepHex,
      nextRegion.oceanShallowHex,
      nextRegion.oceanCrestHex
    );
    this.ocean.setIslands(this.world.islands, nextRegion.spawnX, nextRegion.spawnZ);
    this.weather = nextRegion.defaultWeather;
    this.weatherFrontTimer = 40 + Math.random() * 26;
    this.timeOfDay = nextRegion.defaultTimeOfDay;
    this.inIceZone = nextRegion.forcedCold >= 0.45;
    this.ensureEnemyFleet();

    this.showBanner(`${nextRegion.name} — ${nextRegion.subtitle}`);
    this.emitHudSnapshot();
  }

  public setSoundEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  private getCameraLookDirXZ(): { x: number; z: number; pitch: number } {
    const dir = _v1;
    this.camera.getWorldDirection(dir);
    const pitch = dir.y;
    dir.y = 0;
    const len = Math.hypot(dir.x, dir.z);
    if (len < 0.001) {
      return {
        x: -Math.sin(this.playerShip.heading),
        z: -Math.cos(this.playerShip.heading),
        pitch,
      };
    }
    return { x: dir.x / len, z: dir.z / len, pitch };
  }

  private getCameraAimPoint(minDist: number, maxDist: number): THREE.Vector3 {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const origin = this.camera.position;

    // Intersect camera look ray with ocean plane y = 0.3
    let distFromPlayer = 78;
    if (dir.y < -0.025) {
      const t = (0.3 - origin.y) / dir.y;
      if (t > 5 && t < 360) {
        const hitX = origin.x + dir.x * t;
        const hitZ = origin.z + dir.z * t;
        distFromPlayer = Math.hypot(hitX - this.playerShip.x, hitZ - this.playerShip.z);
      }
    } else {
      // Looking near/above horizon: project toward max comfortable artillery range
      distFromPlayer = THREE.MathUtils.lerp(95, maxDist, THREE.MathUtils.clamp((dir.y + 0.05) * 2.5, 0, 1));
    }

    const clampedDist = THREE.MathUtils.clamp(distFromPlayer, minDist, maxDist);
    dir.y = 0;
    if (dir.lengthSq() < 0.0001) {
      dir.set(-Math.sin(this.playerShip.heading), 0, -Math.cos(this.playerShip.heading));
    } else {
      dir.normalize();
    }

    return new THREE.Vector3(
      this.playerShip.x + dir.x * clampedDist,
      0.3,
      this.playerShip.z + dir.z * clampedDist
    );
  }

  public fireBroadside(side: 'auto' | 'port' | 'starboard' = 'auto'): void {
    if (!this.playerShip || this.playerShip.sinking || this.playerShip.broadsideTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);
    const dotRight = camLook.x * rightX + camLook.z * rightZ;

    let chosenSide: 'port' | 'starboard';
    if (side === 'auto') {
      chosenSide = dotRight >= 0 ? 'starboard' : 'port';
    } else {
      chosenSide = side;
    }

    // Fire directly toward where the camera is looking (if looking toward that broadside, or straight across if using Q/E toward opposite side)
    const sideSign = chosenSide === 'port' ? -1 : 1;
    let aimDir: { x: number; z: number } | undefined;
    if (side === 'auto' || dotRight * sideSign > 0.1) {
      aimDir = { x: camLook.x, z: camLook.z };
    }

    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    this.launchBroadsideVolley(ship, chosenSide, aimDir);
    ship.broadsideTimer = ship.stats.broadsideReload * reloadScale;
    this.camShake = Math.max(this.camShake, 0.45);
  }

  public fireHeavyCannons(): void {
    if (!this.playerShip || this.playerShip.sinking || this.playerShip.heavyTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const fwdX = -Math.sin(ship.heading);
    const fwdZ = -Math.cos(ship.heading);
    const aimDirX = camLook.x;
    const aimDirZ = camLook.z;
    const targetBehind = aimDirX * fwdX + aimDirZ * fwdZ < -0.25;

    // Slight elevation compensation when aiming farther near the horizon
    const elevationY = THREE.MathUtils.clamp(4.8 + camLook.pitch * 9.0, 2.6, 8.8);

    ship.model.root.updateMatrixWorld();
    const activeMuzzles = targetBehind && ship.model.sternMuzzles.length > 0
      ? ship.model.sternMuzzles
      : ship.model.bowMuzzles;
    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    const heavyPerBallDmg = Math.round(
      ship.stats.heavyDmg * dmgScale * (2 / Math.max(2, activeMuzzles.length))
    );

    activeMuzzles.forEach((localPos, idx) => {
      const worldPos = localPos.clone().applyMatrix4(ship.model.root.matrixWorld);
      const spread =
        (idx - (activeMuzzles.length - 1) * 0.5) * 0.028 + (Math.random() - 0.5) * 0.02;
      const cosS = Math.cos(spread);
      const sinS = Math.sin(spread);
      const dirX = aimDirX * cosS - aimDirZ * sinS;
      const dirZ = aimDirX * sinS + aimDirZ * cosS;

      this.spawnProjectile({
        kind: 'heavy',
        fromPlayer: true,
        damage: heavyPerBallDmg,
        origin: worldPos,
        vel: new THREE.Vector3(dirX * 82, elevationY, dirZ * 82),
        gravity: 9.2,
        aoeRadius: 3.5,
      });
      this.spawnMuzzleFlash(worldPos, 2.2);
    });

    this.audio.playHeavyCannonFire(1.0);
    ship.heavyTimer = ship.stats.heavyReload * reloadScale;
    this.camShake = Math.max(this.camShake, 0.78);
  }

  public fireMortar(): void {
    if (!this.playerShip || this.playerShip.sinking || this.playerShip.mortarTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const targetPos = this.computeMortarTargetPosition();

    ship.model.root.updateMatrixWorld();
    const mortars = ship.model.mortarMuzzles.length > 0 ? ship.model.mortarMuzzles : [ship.model.mortarMuzzle];
    const flightTime = 1.65;
    const gravity = 28;
    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    const perMortarDmg = Math.round((ship.stats.mortarDmg * dmgScale) / mortars.length);

    mortars.forEach((localOrigin, idx) => {
      const origin = localOrigin.clone().applyMatrix4(ship.model.root.matrixWorld);
      const offsetSpread = mortars.length > 1 ? (idx === 0 ? -3.2 : 3.2) : 0;
      const tx = targetPos.x + offsetSpread;
      const tz = targetPos.z + (Math.random() - 0.5) * 3.0;
      const vx = (tx - origin.x) / flightTime;
      const vz = (tz - origin.z) / flightTime;
      const vy = (targetPos.y - origin.y + 0.5 * gravity * flightTime * flightTime) / flightTime;

      this.spawnProjectile({
        kind: 'mortar',
        fromPlayer: true,
        damage: perMortarDmg,
        origin,
        vel: new THREE.Vector3(vx, vy, vz),
        gravity,
        aoeRadius: 15,
      });
      this.spawnMuzzleFlash(origin, 2.6);
    });

    this.audio.playMortarFire(flightTime, 1.0, mortars.length);
    ship.mortarTimer = ship.stats.mortarReload * reloadScale;
    this.camShake = Math.max(this.camShake, 0.72);
  }

  public fireChainShot(): void {
    if (!this.playerShip || this.playerShip.sinking || this.playerShip.chainTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const elevationY = THREE.MathUtils.clamp(4.0 + camLook.pitch * 8.0, 2.0, 7.6);
    ship.model.root.updateMatrixWorld();

    const muzzles = ship.model.bowMuzzles.length > 0
      ? ship.model.bowMuzzles.slice(0, 2)
      : [new THREE.Vector3(-0.8, 2.5, -ship.spec.hullLength * 0.35), new THREE.Vector3(0.8, 2.5, -ship.spec.hullLength * 0.35)];
    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    const perChainDmg = Math.round(ship.stats.chainDmg * dmgScale * 0.6);

    muzzles.forEach((localPos, idx) => {
      const worldPos = localPos.clone().applyMatrix4(ship.model.root.matrixWorld);
      const spread = (idx === 0 ? -0.025 : 0.025);
      const cosS = Math.cos(spread);
      const sinS = Math.sin(spread);
      const dirX = camLook.x * cosS - camLook.z * sinS;
      const dirZ = camLook.x * sinS + camLook.z * cosS;

      this.spawnProjectile({
        kind: 'chain',
        fromPlayer: true,
        damage: perChainDmg,
        origin: worldPos,
        vel: new THREE.Vector3(dirX * 88, elevationY, dirZ * 88),
        gravity: 7.4,
        aoeRadius: 3.2,
      });
      this.spawnMuzzleFlash(worldPos, 1.5);
    });

    this.audio.playChainShotFire(1.0);
    ship.chainTimer = ship.stats.chainReload * reloadScale;
    this.camShake = Math.max(this.camShake, 0.35);
  }

  public activateBrace(): void {
    if (!this.playerShip || this.playerShip.sinking || this.playerBraceCd > 0 || this.playerBraceTimer > 0) return;
    this.audio.unlock();
    this.playerBraceTimer = 1.5;
    this.playerBraceCd = this.playerBraceMaxCd;
    this.playerBraceStartedAt = this.clock.elapsedTime;
    this.audio.playWoodImpact(false, 0.45);
  }

  public activateShipAbility(): void {
    if (!this.playerShip || this.playerShip.sinking || this.abilityCd > 0 || this.abilityActiveTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const ability = this.currentShipAbility;
    this.abilityActiveTimer = ability.duration;
    this.abilityCd = Number((ability.cooldown * this.crewBonuses.skillCdMult).toFixed(2));
    this.audio.playAbilityActivate();

    if (ability.instantHealPct > 0) {
      const healAmt = Math.round(ship.maxHp * (ability.instantHealPct / 100));
      ship.hp = Math.min(ship.maxHp, ship.hp + healAmt);
    }
    if (ability.resetWeaponCooldowns) {
      ship.broadsideTimer = 0;
      ship.heavyTimer = 0;
      ship.mortarTimer = 0;
      ship.chainTimer = 0;
    }
    if (ability.revealWeakPoints) {
      this.enemies.forEach((e) => {
        if (!e.sinking && Math.hypot(e.x - ship.x, e.z - ship.z) <= 190) {
          e.weakPointTimer = Math.max(e.weakPointTimer, 5.5);
        }
      });
    }
    if (ability.mortarStormCount > 0) {
      ship.model.root.updateMatrixWorld();
      const origin = ship.model.mortarMuzzle.clone().applyMatrix4(ship.model.root.matrixWorld);
      const nearby = this.enemies
        .filter((e) => !e.sinking && Math.hypot(e.x - ship.x, e.z - ship.z) <= 195)
        .sort((a, b) => Math.hypot(a.x - ship.x, a.z - ship.z) - Math.hypot(b.x - ship.x, b.z - ship.z));
      const fallbackTarget = this.computeMortarTargetPosition();
      const flightTime = 1.45;
      const gravity = 28;
      for (let m = 0; m < ability.mortarStormCount; m++) {
        const target = nearby.length > 0 ? nearby[m % nearby.length] : null;
        const tx = target ? target.x + (Math.random() - 0.5) * 6 : fallbackTarget.x + (m - 1) * 9;
        const tz = target ? target.z + (Math.random() - 0.5) * 6 : fallbackTarget.z + (Math.random() - 0.5) * 8;
        this.spawnProjectile({
          kind: 'mortar',
          fromPlayer: true,
          damage: Math.round(ship.stats.mortarDmg * 0.8),
          origin: origin.clone(),
          vel: new THREE.Vector3(
            (tx - origin.x) / flightTime,
            (0.3 - origin.y + 0.5 * gravity * flightTime * flightTime) / flightTime,
            (tz - origin.z) / flightTime
          ),
          gravity,
          aoeRadius: 15,
        });
      }
      this.audio.playMortarFire(flightTime, 1.0, Math.min(2, ability.mortarStormCount));
    }

    this.camShake = Math.max(this.camShake, 0.55);
    this.showBanner(`${ability.name} Etkin!`);
  }

  private computeMortarTargetPosition(): THREE.Vector3 {
    return this.getCameraAimPoint(34, 200);
  }

  private launchBroadsideVolley(
    ship: ActiveShip,
    side: 'port' | 'starboard',
    aimDir?: { x: number; z: number }
  ): void {
    const muzzles = side === 'port' ? ship.model.portMuzzles : ship.model.starboardMuzzles;
    const sign = side === 'port' ? -1 : 1;
    const rightX = Math.cos(ship.heading) * sign;
    const rightZ = -Math.sin(ship.heading) * sign;
    const baseDirX = aimDir ? aimDir.x : rightX;
    const baseDirZ = aimDir ? aimDir.z : rightZ;

    ship.model.root.updateMatrixWorld();
    const distToPlayer = ship.isPlayer
      ? 0
      : Math.hypot(ship.x - this.playerShip.x, ship.z - this.playerShip.z);
    const atten = ship.isPlayer ? 1 : Math.max(0.15, 1 - distToPlayer / 240);
    const dmgScale =
      ship.isPlayer && this.abilityActiveTimer > 0
        ? 1 + this.currentShipAbility.damageBoostPct / 100
        : 1;
    const perBallDmg = Math.max(
      14,
      Math.round(
        ship.stats.broadsideDmg *
          dmgScale *
          (ship.spec.cannonPairsPerSide / Math.max(1, muzzles.length))
      )
    );

    muzzles.forEach((localMuzzle) => {
      const worldOrigin = localMuzzle.clone().applyMatrix4(ship.model.root.matrixWorld);
      const jitter = (Math.random() - 0.5) * 0.12;
      const cosJ = Math.cos(jitter);
      const sinJ = Math.sin(jitter);
      const dirX = baseDirX * cosJ - baseDirZ * sinJ;
      const dirZ = baseDirX * sinJ + baseDirZ * cosJ;
      const spd = 68 + Math.random() * 8;

      this.spawnProjectile({
        kind: 'broadside',
        fromPlayer: ship.isPlayer,
        damage: perBallDmg,
        origin: worldOrigin,
        vel: new THREE.Vector3(dirX * spd, 4.4 + Math.random() * 1.4, dirZ * spd),
        gravity: 11.5,
        aoeRadius: 2.2,
      });
      this.spawnMuzzleFlash(worldOrigin, 1.35);
    });

    // Fire matching side's swivel guns as bonus anti-deck volley along look direction
    if (ship.isPlayer && ship.model.swivelMuzzles.length > 0) {
      ship.model.swivelMuzzles
        .filter((m) => (sign < 0 ? m.x < 0 : m.x > 0))
        .forEach((localSwivel) => {
          const worldOrigin = localSwivel.clone().applyMatrix4(ship.model.root.matrixWorld);
          const jitter = (Math.random() - 0.5) * 0.16;
          const cosJ = Math.cos(jitter);
          const sinJ = Math.sin(jitter);
          const dirX = baseDirX * cosJ - baseDirZ * sinJ;
          const dirZ = baseDirX * sinJ + baseDirZ * cosJ;
          this.spawnProjectile({
            kind: 'broadside',
            fromPlayer: true,
            damage: Math.round(ship.stats.broadsideDmg * 0.35),
            origin: worldOrigin,
            vel: new THREE.Vector3(dirX * 76, 3.8 + Math.random(), dirZ * 76),
            gravity: 10.5,
            aoeRadius: 1.5,
          });
          this.spawnMuzzleFlash(worldOrigin, 0.85);
        });
    }

    this.audio.playCannonFire(muzzles.length, atten);
  }

  private spawnProjectile(cfg: {
    kind: 'broadside' | 'heavy' | 'mortar' | 'chain';
    fromPlayer: boolean;
    damage: number;
    origin: THREE.Vector3;
    vel: THREE.Vector3;
    gravity: number;
    aoeRadius: number;
  }): void {
    const geo =
      cfg.kind === 'mortar'
        ? this.mortarShellGeo
        : cfg.kind === 'heavy'
        ? this.heavyBallGeo
        : cfg.kind === 'chain'
        ? this.chainGeo
        : this.ballGeo;
    const mat =
      cfg.kind === 'mortar'
        ? this.mortarMat
        : cfg.kind === 'heavy'
        ? this.heavyMat
        : cfg.kind === 'chain'
        ? this.chainMat
        : this.ballMat;
    const mesh = new THREE.Mesh(geo, mat);
    if (cfg.kind === 'chain') {
      mesh.rotation.z = Math.PI * 0.5;
    }
    mesh.position.copy(cfg.origin);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      kind: cfg.kind,
      fromPlayer: cfg.fromPlayer,
      damage: cfg.damage,
      pos: cfg.origin.clone(),
      vel: cfg.vel,
      gravity: cfg.gravity,
      age: 0,
      maxAge: 5.0,
      aoeRadius: cfg.aoeRadius,
    });
  }

  private spawnSpriteParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    color: number,
    startScale: number,
    endScale: number,
    maxAge: number,
    gravity: number,
    textureKind: 'smoke' | 'foam' | 'wake',
    startOpacity = 0.88
  ): void {
    if (this.particles.length > (this.isLowSpec ? 110 : 220)) return;
    const tex =
      textureKind === 'wake'
        ? this.textures.wakeSprite
        : textureKind === 'foam'
        ? this.textures.foamSprite
        : this.textures.smokeSprite;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: startOpacity,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(startScale);
    sprite.renderOrder = 3;
    this.scene.add(sprite);
    this.particles.push({
      sprite,
      vel,
      age: 0,
      maxAge,
      startScale,
      endScale,
      startOpacity,
      gravity,
    });
  }

  private spawnMuzzleFlash(pos: THREE.Vector3, scale: number): void {
    // Hot amber ignition core
    this.spawnSpriteParticle(
      pos,
      new THREE.Vector3((Math.random() - 0.5) * 1.8, 1.4, (Math.random() - 0.5) * 1.8),
      0xffbd55,
      scale * 1.35,
      scale * 0.40,
      0.16,
      0,
      'smoke',
      0.98
    );
    // Lingering billowing black-powder smoke cloud bank
    for (let i = 0; i < 2; i++) {
      this.spawnSpriteParticle(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.8)),
        new THREE.Vector3((Math.random() - 0.5) * 3.6 + 0.8, 1.8 + Math.random() * 1.8, (Math.random() - 0.5) * 3.6),
        i === 0 ? 0xe0ddd6 : 0xbdb9b2,
        scale * 1.15,
        scale * 4.1,
        1.15 + Math.random() * 0.45,
        -0.9,
        'smoke',
        i === 0 ? 0.62 : 0.42
      );
    }
  }

  private spawnWaterSplash(x: number, y: number, z: number, big: boolean): void {
    const count = big ? 12 : 4;
    for (let i = 0; i < count; i++) {
      const spread = big ? 4.2 : 1.6;
      this.spawnSpriteParticle(
        new THREE.Vector3(x + (Math.random() - 0.5) * spread, y + 0.35, z + (Math.random() - 0.5) * spread),
        new THREE.Vector3(
          (Math.random() - 0.5) * (big ? 8.5 : 5.5),
          (big ? 19 : 9.5) + Math.random() * (big ? 10 : 5),
          (Math.random() - 0.5) * (big ? 8.5 : 5.5)
        ),
        i % 3 === 0 ? 0xd2f1fa : 0xf2fbff,
        big ? 2.6 : 1.4,
        big ? 7.8 : 3.5,
        big ? 1.25 : 0.68,
        big ? 21 : 18,
        'foam',
        big ? 0.86 : 0.78
      );
    }
  }

  private spawnExplosion(pos: THREE.Vector3, big: boolean): void {
    const count = big ? 10 : 5;
    for (let i = 0; i < count; i++) {
      const isFire = i % 2 === 0;
      this.spawnSpriteParticle(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3)),
        new THREE.Vector3((Math.random() - 0.5) * 10, 4 + Math.random() * 8, (Math.random() - 0.5) * 10),
        isFire ? 0xff7b1c : 0x3b3532,
        big ? 3.2 : 1.8,
        big ? 9.5 : 4.8,
        big ? 1.1 : 0.75,
        -2,
        'smoke',
        0.9
      );
    }
  }

  private findNearestEnemy(maxRange: number): ActiveShip | null {
    let best: ActiveShip | null = null;
    let bestDistSq = maxRange * maxRange;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking) continue;
      const dx = e.x - this.playerShip.x;
      const dz = e.z - this.playerShip.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private showBanner(msg: string): void {
    this.eventBanner = msg;
    this.eventBannerTimer = 3.5;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyQualityPixelRatio();
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    if (this.enhancePass) {
      const pr = this.renderer.getPixelRatio();
      this.enhancePass.uniforms.uResolution.value.set(Math.max(1, Math.floor(w * pr)), Math.max(1, Math.floor(h * pr)));
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.audio.unlock();
    const code = e.code;
    this.keys.add(code);
    if (code === 'Space') {
      e.preventDefault();
      this.fireBroadside('auto');
    } else if (code === 'KeyQ') {
      this.fireBroadside('port');
    } else if (code === 'KeyE') {
      this.fireBroadside('starboard');
    } else if (code === 'Digit1') {
      this.fireBroadside('auto');
    } else if (code === 'Digit2' || code === 'KeyF') {
      this.fireHeavyCannons();
    } else if (code === 'Digit3' || code === 'KeyR') {
      this.fireMortar();
    } else if (code === 'Digit4' || code === 'KeyC') {
      this.fireChainShot();
    } else if (code === 'KeyB' || code === 'ShiftLeft') {
      this.activateBrace();
    } else if (code === 'Digit5' || code === 'KeyV') {
      this.activateShipAbility();
    } else if (code === 'KeyW' || code === 'ArrowUp') {
      if (this.sailLevel < 2) this.applySailLevelChange(this.sailLevel + 1);
    } else if (code === 'KeyS' || code === 'ArrowDown') {
      if (this.sailLevel > 0) this.applySailLevelChange(this.sailLevel - 1);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    if (this.autoTimeCycle) {
      this.timeOfDay = (this.timeOfDay + dt / 150) % 1;
    }
    this.updateDynamicWeatherFront(dt);

    const coldTarget = computeArcticFactor(
      this.playerShip.x,
      this.playerShip.z,
      this.world.islands,
      this.currentRegion.forcedCold
    );
    const nowInIce = coldTarget >= 0.45;
    if (nowInIce !== this.inIceZone) {
      this.inIceZone = nowInIce;
      if (this.currentRegion.forcedCold < 0.99) {
        this.showBanner(
          nowInIce
            ? 'Buz Bölgesine girdin — kar yağışı başladı!'
            : 'Ilıman sulara döndün'
        );
      }
    }

    _v1.set(this.playerShip.x, 0, this.playerShip.z);
    this.skyWeather.update(
      dt,
      elapsed,
      this.timeOfDay,
      this.weather,
      _v1,
      this.scene,
      (pan: number) => this.audio.playThunder(pan),
      coldTarget,
      {
        skyHex: this.currentRegion.skyTintHex,
        strength: this.currentRegion.skyTintStrength,
        fogBoost: this.currentRegion.fogBoost,
      }
    );

    const atm = this.skyWeather.state;
    const baseExposure = THREE.MathUtils.clamp(this.graphics.exposure, 0.75, 1.6);
    this.renderer.toneMappingExposure = baseExposure + atm.lightningFlash * 0.24;

    const lanternGlow = THREE.MathUtils.lerp(0.45, 2.8, atm.nightFactor);
    this.world.beaconMats.forEach((m) => {
      m.emissiveIntensity = lanternGlow * 1.15;
    });

    this.updatePlayerShip(dt, elapsed, atm.stormWaveScale, atm.nightFactor);

    // Stream infinite ocean island sectors around the player & keep nearest shores synced
    if (this.world.update(this.playerShip.x, this.playerShip.z)) {
      this.ocean.setIslands(this.world.islands, this.playerShip.x, this.playerShip.z);
    }
    this.world.updateWind(elapsed, Math.min(1.4, atm.stormFactor * atm.windGust));

    const playerFwdX = -Math.sin(this.playerShip.heading);
    const playerFwdZ = -Math.cos(this.playerShip.heading);
    this.ocean.update(
      elapsed,
      this.playerShip.x,
      this.playerShip.z,
      playerFwdX,
      playerFwdZ,
      this.playerShip.speed,
      atm.stormWaveScale,
      atm.sunDir,
      atm.moonDir,
      atm.sunColor,
      atm.skyHorizon,
      atm.skyZenith,
      atm.fogColor,
      atm.fogDensity,
      atm.nightFactor,
      atm.stormFactor,
      atm.rainFactor
    );

    this.updateEnemies(dt, elapsed, atm.stormWaveScale, atm.nightFactor);
    this.ensureEnemyFleet();

    this.updateProjectiles(dt, elapsed, atm.stormWaveScale);
    this.updateParticles(dt);
    this.updateLoots(dt, elapsed, atm.stormWaveScale);
    this.updateAimIndicators(elapsed, atm.stormWaveScale);
    this.updateCamera(dt);

    const speedRatio = this.playerShip.speed / Math.max(1, this.playerShip.stats.maxSpeed);
    if (atm.stormFactor > 0.32 && speedRatio > 0.34 && !this.playerShip.sinking) {
      this.bowSprayTimer -= dt;
      if (this.bowSprayTimer <= 0) {
        this.bowSprayTimer = 0.085 + Math.random() * 0.075;
        const bowDist = this.playerShip.spec.hullLength * 0.48;
        const bowX = this.playerShip.x + playerFwdX * bowDist;
        const bowZ = this.playerShip.z + playerFwdZ * bowDist;
        const rightX = Math.cos(this.playerShip.heading);
        const rightZ = -Math.sin(this.playerShip.heading);
        for (let s = -1; s <= 1; s += 2) {
          _v2.set(
            bowX + rightX * s * 1.4,
            this.playerShip.model.root.position.y + 1.15,
            bowZ + rightZ * s * 1.4
          );
          this.spawnSpriteParticle(
            _v2,
            new THREE.Vector3(
              rightX * s * (3.2 + Math.random() * 2.2) - playerFwdX * 1.6,
              2.6 + Math.random() * 2.0,
              rightZ * s * (3.2 + Math.random() * 2.2) - playerFwdZ * 1.6
            ),
            0xe0f2fe,
            0.9,
            3.1,
            0.62,
            5.8,
            'foam',
            0.52 * atm.stormFactor
          );
        }
      }
    }

    this.windSystem.update(
      elapsed,
      this.playerShip.x,
      this.playerShip.model.root.position.y,
      this.playerShip.z,
      this.playerShip.heading,
      THREE.MathUtils.clamp(speedRatio, 0, 1.4),
      this.currentSteer,
      this.playerShip.spec.hullWidth,
      this.playerShip.spec.hullLength,
      THREE.MathUtils.clamp(atm.stormFactor * atm.windGust, 0, 1.45),
      atm.nightFactor,
      atm.coldFactor,
      atm.sunDir.y,
      this.abilityActiveTimer > 0
    );

    this.audio.updateAmbience(
      speedRatio,
      this.weather,
      elapsed,
      atm.stormFactor,
      atm.rainFactor,
      atm.windGust,
      atm.coldFactor
    );

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudTimer += dt;
    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer -= dt;
      if (this.eventBannerTimer <= 0) this.eventBanner = null;
    }
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHudSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateDynamicWeatherFront(dt: number): void {
    if (!this.autoWeather) return;
    this.weatherFrontTimer -= dt;
    if (this.weatherFrontTimer > 0) return;

    const pools: Record<WorldRegionId, WeatherType[]> = {
      caribbean: ['clear', 'clear', 'rain', 'storm', 'fog'],
      arctic: ['fog', 'rain', 'storm', 'storm', 'clear'],
      volcanic: ['storm', 'fog', 'rain', 'clear', 'storm'],
      ruins: ['fog', 'fog', 'rain', 'clear', 'storm'],
      mesa: ['clear', 'clear', 'fog', 'rain', 'storm'],
    };
    const pool = (pools[this.currentRegion.id] || pools.caribbean).filter((w) => w !== this.weather);
    const next = pool[Math.floor(Math.random() * pool.length)] || 'clear';
    this.weather = next;
    this.weatherFrontTimer = 42 + Math.random() * 34;

    const label =
      next === 'clear'
        ? 'Açık Deniz — Rüzgâr sakinleşiyor'
        : next === 'rain'
        ? this.inIceZone
          ? 'Kar Yağışı — Kuzey rüzgârı sertleşiyor'
          : 'Sağanak Cephesi — Yağmur bastırıyor'
        : next === 'storm'
        ? this.inIceZone
          ? 'Kuzey Tipisi — Dev dalgalar yükseliyor!'
          : 'Fırtına Cephesi — Şimşekler çakıyor!'
        : 'Yoğun Deniz Sisi — Görüş mesafesi düştü';

    this.showBanner(label);
    this.callbacks.onWeatherAutoChange?.(next);
  }

  private updatePlayerShip(dt: number, elapsed: number, stormScale: number, nightFactor: number): void {
    const ship = this.playerShip;
    ship.broadsideTimer = Math.max(0, ship.broadsideTimer - dt);
    ship.heavyTimer = Math.max(0, ship.heavyTimer - dt);
    ship.mortarTimer = Math.max(0, ship.mortarTimer - dt);
    ship.chainTimer = Math.max(0, ship.chainTimer - dt);
    this.playerBraceTimer = Math.max(0, this.playerBraceTimer - dt);
    this.playerBraceCd = Math.max(0, this.playerBraceCd - dt);
    this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
    this.abilityCd = Math.max(0, this.abilityCd - dt);

    if (ship.sinking) {
      ship.sinkProgress += dt * 0.35;
      ship.model.root.position.y -= dt * 2.2;
      ship.model.root.rotation.z += dt * 0.25;
      return;
    }

    // Passive Carpenter hull regeneration
    if (this.crewBonuses.passiveRegenPerSec > 0 && ship.hp < ship.maxHp) {
      this.regenAccum += this.crewBonuses.passiveRegenPerSec * dt;
      if (this.regenAccum >= 1) {
        const healInt = Math.floor(this.regenAccum);
        this.regenAccum -= healInt;
        ship.hp = Math.min(ship.maxHp, ship.hp + healInt);
      }
    }

    let steerInput = this.touchSteer;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput += 1;
    steerInput = THREE.MathUtils.clamp(steerInput, -1, 1);
    this.currentSteer = steerInput;

    let targetSpeedRatio = this.sailLevel === 2 ? 1.0 : this.sailLevel === 1 ? 0.55 : 0.0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) targetSpeedRatio = 1.0;
    if (Math.abs(this.touchThrottle) > 0.15) {
      targetSpeedRatio = Math.max(0, this.touchThrottle);
    }

    const abilitySpeedMult = this.abilityActiveTimer > 0
      ? 1 + this.currentShipAbility.speedBoostPct / 100
      : 1;
    const abilityTurnMult = this.abilityActiveTimer > 0
      ? 1 + this.currentShipAbility.speedBoostPct / 150
      : 1;

    const targetSpeed = ship.stats.maxSpeed * abilitySpeedMult * targetSpeedRatio;
    const speedDampRate = this.sailLevel === 0 ? 2.45 : 1.8;
    ship.speed = THREE.MathUtils.damp(ship.speed, targetSpeed, speedDampRate, dt);

    if (this.anchorSplashTimer > 0) {
      this.anchorSplashTimer -= dt;
      if (this.anchorSplashTimer <= 0) {
        const bowOffset = ship.spec.hullLength * 0.42;
        const rightX = Math.cos(ship.heading);
        const rightZ = -Math.sin(ship.heading);
        const fwdX = -Math.sin(ship.heading);
        const fwdZ = -Math.cos(ship.heading);
        const ax = ship.x + fwdX * bowOffset + rightX * 1.6;
        const az = ship.z + fwdZ * bowOffset + rightZ * 1.6;
        const wy = sampleGerstnerWave(ax, az, elapsed, stormScale).height;
        this.spawnWaterSplash(ax, wy, az, false);
      }
    }

    if (this.anchorStopPending) {
      this.anchorMinDelay = Math.max(0, this.anchorMinDelay - dt);
      if (this.sailLevel > 0) {
        this.anchorStopPending = false;
      } else if (this.anchorMinDelay <= 0 && ship.speed <= 0.95) {
        this.anchorStopPending = false;
        this.audio.playAnchorSettled();
        ship.model.root.rotation.x += 0.024;
        this.camShake = Math.max(this.camShake, 0.16);
        this.showBanner('Demir tuttu — Gemi durdu');
      }
    }

    const turnRate =
      ship.stats.turnSpeed *
      abilityTurnMult *
      (0.45 + 0.55 * (ship.speed / Math.max(1, ship.stats.maxSpeed)));
    ship.heading -= steerInput * turnRate * dt;

    ship.x -= Math.sin(ship.heading) * ship.speed * dt;
    ship.z -= Math.cos(ship.heading) * ship.speed * dt;

    this.resolveIslandCollision(ship, 12);

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking) continue;
      const dx = e.x - ship.x;
      const dz = e.z - ship.z;
      const minSep = (ship.spec.hullWidth + e.spec.hullWidth) * 0.95;
      const dist = Math.hypot(dx, dz);
      if (dist < minSep && dist > 0.01) {
        const push = (minSep - dist) * 0.55;
        e.x += (dx / dist) * push;
        e.z += (dz / dist) * push;
        ship.x -= (dx / dist) * push;
        ship.z -= (dz / dist) * push;
        if (ship.speed > 14 || e.chargingAttack?.kind === 'ram') {
          const abilityRam = this.abilityActiveTimer > 0 ? this.currentShipAbility.ramMultiplier : 1;
          const ramDmg =
            (ship.spec.hasRam ? 115 : 48) *
            this.crewBonuses.ramMult *
            abilityRam *
            (ship.speed / Math.max(1, ship.stats.maxSpeed));
          if (ramDmg > 15) {
            this.damageShip(e, ramDmg, true, 'heavy');
          }
          if (e.chargingAttack?.kind === 'ram') {
            const bossRamDmg = e.isBoss ? 190 : 105;
            this.damageShip(ship, bossRamDmg, true, 'heavy');
            e.chargingAttack = null;
          }
          this.audio.playWoodImpact(true, 1.0);
          ship.speed *= 0.45;
        }
      }
    }

    this.applyShipWavePhysics(ship, dt, elapsed, stormScale, nightFactor, steerInput);
  }

  private resolveIslandCollision(ship: ActiveShip, margin: number): void {
    const hit = this.isInsideIsland(ship.x, ship.z, margin);
    if (!hit) return;
    const dx = ship.x - hit.x;
    const dz = ship.z - hit.z;
    const dist = Math.hypot(dx, dz) || 1;
    const safeDist = hit.radius + margin;
    ship.x = hit.x + (dx / dist) * safeDist;
    ship.z = hit.z + (dz / dist) * safeDist;
    ship.speed *= 0.65;
  }

  private applyShipWavePhysics(
    ship: ActiveShip,
    dt: number,
    elapsed: number,
    stormScale: number,
    nightFactor: number,
    steerInput: number
  ): void {
    const fwdX = -Math.sin(ship.heading);
    const fwdZ = -Math.cos(ship.heading);
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);

    const halfL = ship.spec.hullLength * 0.4;
    const halfW = ship.spec.hullWidth * 0.4;

    const bowS = sampleGerstnerWave(ship.x + fwdX * halfL, ship.z + fwdZ * halfL, elapsed, stormScale);
    const sternS = sampleGerstnerWave(ship.x - fwdX * halfL, ship.z - fwdZ * halfL, elapsed, stormScale);
    const portS = sampleGerstnerWave(ship.x - rightX * halfW, ship.z - rightZ * halfW, elapsed, stormScale);
    const starS = sampleGerstnerWave(ship.x + rightX * halfW, ship.z + rightZ * halfW, elapsed, stormScale);

    const avgY = (bowS.height + sternS.height + portS.height + starS.height) * 0.25;
    const targetPitch = Math.atan2(bowS.height - sternS.height, halfL * 2) * 0.85;
    const targetRoll = Math.atan2(portS.height - starS.height, halfW * 2) * 0.85;

    const atmState = this.skyWeather.state;
    const stormCrossRoll =
      (atmState.windGust - 1.0) * atmState.stormFactor * 0.045 * Math.sin(elapsed * 1.45 + ship.id);

    ship.bankAngle = THREE.MathUtils.damp(ship.bankAngle, -steerInput * 0.08, 4, dt);

    ship.model.root.position.set(ship.x, avgY - 0.15, ship.z);
    ship.model.root.rotation.order = 'YXZ';
    ship.model.root.rotation.y = ship.heading;
    ship.model.root.rotation.x = THREE.MathUtils.damp(ship.model.root.rotation.x, targetPitch, 5, dt);
    ship.model.root.rotation.z = THREE.MathUtils.damp(
      ship.model.root.rotation.z,
      targetRoll + ship.bankAngle + stormCrossRoll,
      5,
      dt
    );

    const speedRatio = THREE.MathUtils.clamp(ship.speed / Math.max(1, ship.stats.maxSpeed), 0, 1);
    const isFurled = speedRatio < 0.14;
    const sailScaleY = THREE.MathUtils.lerp(0.58, 1.0, THREE.MathUtils.clamp((speedRatio - 0.1) / 0.9, 0, 1));
    ship.model.sails.forEach((s, idx) => {
      if (s.furledMesh) {
        s.mesh.visible = !isFurled;
        s.furledMesh.visible = isFurled;
        if (!isFurled) {
          s.mesh.scale.y = THREE.MathUtils.damp(s.mesh.scale.y, sailScaleY, 3.8, dt);
          s.mesh.scale.z = 0.78 + 0.28 * speedRatio + Math.sin(elapsed * 2.2 + idx) * 0.02;
        }
      } else {
        // Triangular jibs, staysails & gaff spankers always stay pinned to exact 3D spar corners
        s.mesh.visible = !isFurled || !ship.isPlayer || this.sailLevel > 0;
        s.mesh.scale.x = 0.94 + 0.12 * speedRatio + Math.sin(elapsed * 2.4 + idx) * 0.015;
      }
    });

    // Update GPU cloth vertex wave, wind billow & backlit canvas translucency uniforms
    const cu = ship.model.clothUniforms;
    const abilityWindBoost = ship.isPlayer && this.abilityActiveTimer > 0 ? 0.28 : 0;
    cu.uTime.value = elapsed + ship.id * 1.73;
    cu.uWindStrength.value = THREE.MathUtils.clamp(
      0.26 + speedRatio * 0.68 + atmState.stormFactor * atmState.windGust * 0.44 + abilityWindBoost,
      0.22,
      1.55
    );
    cu.uShipSpeedRatio.value = speedRatio;
    cu.uSunDir.value.copy(atmState.sunDir);
    cu.uSunIntensity.value = THREE.MathUtils.clamp(
      (1.0 - nightFactor) * (1.0 - atmState.stormFactor * 0.65),
      0.08,
      1.15
    );

    const flagSpeed = 5.2 + atmState.stormFactor * 3.8;
    const flagAmp = 0.085 + atmState.stormFactor * 0.055;
    const flagSway = Math.sin(elapsed * flagSpeed + ship.id) * flagAmp;
    ship.model.flagMesh.rotation.y = Math.PI * 0.5 + flagSway;
    if (ship.model.sternFlagMesh) {
      ship.model.sternFlagMesh.rotation.y =
        Math.PI * 0.5 + Math.sin(elapsed * (flagSpeed * 0.88) + ship.id + 1.1) * (flagAmp * 0.9);
    }

    const lanternIntensity = THREE.MathUtils.lerp(0.45, 2.5, nightFactor);
    ship.model.lanternMats.forEach((m) => {
      m.emissiveIntensity = lanternIntensity;
    });
    if (ship.model.lanternLight) {
      ship.model.lanternLight.intensity = THREE.MathUtils.lerp(0.4, 4.2, nightFactor);
    }
  }

  private updateEnemies(dt: number, elapsed: number, stormScale: number, nightFactor: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.sinking) {
        e.sinkProgress += dt * 0.35;
        e.model.root.position.y -= dt * 2.4;
        e.model.root.rotation.z += dt * 0.3;
        if (e.sinkProgress > 1.5) {
          this.disposeShipModel(e);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      e.broadsideTimer = Math.max(0, e.broadsideTimer - dt);
      e.heavyTimer = Math.max(0, e.heavyTimer - dt);
      e.mortarTimer = Math.max(0, e.mortarTimer - dt);
      e.weakPointTimer = Math.max(0, e.weakPointTimer - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.aiStateTimer -= dt;

      const dx = this.playerShip.x - e.x;
      const dz = this.playerShip.z - e.z;
      const dist = Math.hypot(dx, dz);

      // Recycle enemies left far behind in the infinite ocean so fresh ships spawn nearby
      if (dist > 460) {
        this.disposeShipModel(e);
        this.enemies.splice(i, 1);
        continue;
      }

      // Lose aggro if player sails far out of combat range or is sinking
      if (e.isHostile && (dist > 310 || this.playerShip.sinking)) {
        e.isHostile = false;
        e.chargingAttack = null;
        e.patrolHeading = e.heading;
      }

      const angleToPlayer = Math.atan2(-dx, -dz);
      const isRamCharging = e.isHostile && e.chargingAttack?.kind === 'ram';
      let desiredHeading = e.patrolHeading;

      if (e.isHostile) {
        if (e.aiStateTimer <= 0) {
          e.aiStateTimer = 4 + Math.random() * 5;
          e.aiCircleDir *= -1;
        }
        desiredHeading = angleToPlayer;
        if (!isRamCharging && dist < 72) {
          desiredHeading = angleToPlayer + e.aiCircleDir * (Math.PI * 0.48);
        }
      } else {
        if (e.aiStateTimer <= 0) {
          e.aiStateTimer = 5 + Math.random() * 6;
          e.patrolHeading += (Math.random() - 0.5) * 1.15;
          e.aiCircleDir = Math.random() < 0.5 ? 1 : -1;
        }
        desiredHeading = e.patrolHeading;
        // Steer politely clear of player ship while neutral so ships don't accidentally ram
        if (dist < 42) {
          desiredHeading = angleToPlayer + Math.PI + e.aiCircleDir * 0.55;
        }
      }

      const nearIsl = this.isInsideIsland(e.x - Math.sin(e.heading) * 28, e.z - Math.cos(e.heading) * 28, 22);
      if (nearIsl) {
        desiredHeading = Math.atan2(-(e.x - nearIsl.x), -(e.z - nearIsl.z));
        if (!e.isHostile) {
          e.patrolHeading = desiredHeading;
        }
      }

      let diff = desiredHeading - e.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = THREE.MathUtils.clamp(diff * 1.4, -1, 1);
      e.heading += steer * e.stats.turnSpeed * (isRamCharging ? 0.95 : e.isHostile ? 0.72 : 0.48) * dt;

      const slowMult = e.slowTimer > 0 ? 0.45 : 1.0;
      const ramBoost = isRamCharging ? 1.42 : 1.0;
      const baseSpdFactor = e.isHostile ? (dist > 110 ? 0.85 : 0.65) : 0.45;
      const targetSpd = e.stats.maxSpeed * baseSpdFactor * slowMult * ramBoost;
      e.speed = THREE.MathUtils.damp(e.speed, targetSpd, 1.5, dt);

      e.x -= Math.sin(e.heading) * e.speed * dt;
      e.z -= Math.cos(e.heading) * e.speed * dt;
      this.resolveIslandCollision(e, 14);

      this.applyShipWavePhysics(e, dt, elapsed, stormScale, nightFactor, steer);

      // Neutral ships never charge or fire attacks unless the player attacks them first
      if (!e.isHostile) {
        e.chargingAttack = null;
        continue;
      }

      // AC Pirates Telegraph & Attack Execution (only when provoked)
      if (e.chargingAttack) {
        e.chargingAttack.timer -= dt;
        if (e.chargingAttack.timer <= 0) {
          const atk = e.chargingAttack;
          e.chargingAttack = null;
          if (!this.playerShip.sinking && dist < 175) {
            if (atk.kind === 'broadside') {
              this.launchBroadsideVolley(e, atk.side || 'starboard');
            } else if (atk.kind === 'mortar') {
              e.model.root.updateMatrixWorld();
              const origin = e.model.mortarMuzzle.clone().applyMatrix4(e.model.root.matrixWorld);
              const flightTime = 1.65;
              const gravity = 28;
              const targetX = atk.targetX ?? this.playerShip.x;
              const targetZ = atk.targetZ ?? this.playerShip.z;
              this.spawnProjectile({
                kind: 'mortar',
                fromPlayer: false,
                damage: e.isBoss ? 155 : 110,
                origin,
                vel: new THREE.Vector3(
                  (targetX - origin.x) / flightTime,
                  (0.3 - origin.y + 0.5 * gravity * flightTime * flightTime) / flightTime,
                  (targetZ - origin.z) / flightTime
                ),
                gravity,
                aoeRadius: 11.5,
              });
              this.audio.playMortarFire(flightTime, Math.max(0.2, 1 - dist / 200));
            }
          }
        }
      } else if (!this.playerShip.sinking && dist < 145) {
        if (e.broadsideTimer <= 0 && dist < 95) {
          const rightX = Math.cos(e.heading);
          const rightZ = -Math.sin(e.heading);
          const sideDot = dx * rightX + dz * rightZ;
          if (Math.abs(sideDot) > dist * 0.45) {
            e.chargingAttack = {
              kind: 'broadside',
              timer: 1.75,
              totalTime: 1.75,
              side: sideDot >= 0 ? 'starboard' : 'port',
            };
            e.broadsideTimer = e.stats.broadsideReload * (e.isBoss ? 1.35 : 2.0) + 1.75;
          }
        } else if (e.isBoss && e.spec.hasRam && e.heavyTimer <= 0 && dist > 30 && dist < 85 && e.slowTimer <= 0) {
          e.chargingAttack = {
            kind: 'ram',
            timer: 1.85,
            totalTime: 1.85,
          };
          e.heavyTimer = 11.0;
        } else if (e.isBoss && e.mortarTimer <= 0 && dist > 45 && dist < 145) {
          const targetX = this.playerShip.x + (Math.random() - 0.5) * 10;
          const targetZ = this.playerShip.z + (Math.random() - 0.5) * 10;
          e.chargingAttack = {
            kind: 'mortar',
            timer: 2.0,
            totalTime: 2.0,
            targetX,
            targetZ,
          };
          e.mortarTimer = 10.5;
        }
      }
    }
  }

  private updateProjectiles(dt: number, elapsed: number, stormScale: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      if (p.kind === 'chain') {
        p.mesh.rotation.y += dt * 18;
      }

      if ((p.kind === 'heavy' || p.kind === 'mortar' || p.kind === 'chain') && Math.random() < 0.45) {
        this.spawnSpriteParticle(
          p.pos.clone(),
          new THREE.Vector3(0, 0.8, 0),
          p.kind === 'heavy' ? 0xff7b29 : p.kind === 'chain' ? 0x38bdf8 : 0xcbd5e1,
          0.7,
          2.2,
          0.35,
          0,
          'smoke',
          0.75
        );
      }

      let impacted = false;
      const targets = p.fromPlayer ? this.enemies : [this.playerShip];
      for (let t = 0; t < targets.length; t++) {
        const ship = targets[t];
        if (!ship || ship.sinking) continue;
        const dx = p.pos.x - ship.x;
        const dz = p.pos.z - ship.z;
        const hitR = ship.spec.hullWidth * 0.95;
        if (dx * dx + dz * dz < hitR * hitR && p.pos.y < ship.spec.hullHeight + 5.5 && p.pos.y > -2.5) {
          this.damageShip(ship, p.damage, p.kind !== 'broadside', p.kind);
          this.spawnExplosion(p.pos, p.kind !== 'broadside');
          const distToCam = p.pos.distanceTo(this.camera.position);
          const atten = Math.max(0.18, 1 - distToCam / 220);
          if (p.kind === 'mortar') this.audio.playMortarExplosion(atten);
          else this.audio.playWoodImpact(p.kind === 'heavy' || p.kind === 'chain', atten);
          impacted = true;
          break;
        }
      }

      const waterY = sampleGerstnerWave(p.pos.x, p.pos.z, elapsed, stormScale).height;
      if (!impacted && p.pos.y <= waterY) {
        const isMortar = p.kind === 'mortar';
        this.spawnWaterSplash(p.pos.x, waterY, p.pos.z, isMortar);
        const distToCam = p.pos.distanceTo(this.camera.position);
        const atten = Math.max(0.12, 1 - distToCam / 220);

        if (isMortar) {
          this.audio.playMortarExplosion(atten);
          this.spawnExplosion(new THREE.Vector3(p.pos.x, waterY + 1, p.pos.z), true);
          for (let t = 0; t < targets.length; t++) {
            const ship = targets[t];
            if (!ship || ship.sinking) continue;
            const d = Math.hypot(p.pos.x - ship.x, p.pos.z - ship.z);
            if (d <= p.aoeRadius) {
              const falloff = 1 - (d / p.aoeRadius) * 0.55;
              this.damageShip(ship, Math.round(p.damage * falloff), true, 'mortar');
            }
          }
          if (p.fromPlayer) this.camShake = Math.max(this.camShake, 0.35);
        } else {
          this.audio.playWaterSplash(p.kind === 'heavy' ? 1.2 : 0.75, atten);
        }
        // Provoke enemy ships if a player shot lands right beside them
        if (p.fromPlayer) {
          const provokeR = isMortar ? p.aoeRadius + 14 : 24;
          for (let t = 0; t < this.enemies.length; t++) {
            const ship = this.enemies[t];
            if (!ship || ship.sinking || ship.isHostile) continue;
            const d = Math.hypot(p.pos.x - ship.x, p.pos.z - ship.z);
            if (d <= provokeR) {
              ship.isHostile = true;
              this.showBanner(`${ship.spec.name} ateşe karşılık veriyor!`);
            }
          }
        }
        impacted = true;
      }

      if (impacted || p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageShip(
    ship: ActiveShip,
    dmg: number,
    heavyHit: boolean,
    kind: 'broadside' | 'heavy' | 'mortar' | 'chain' = 'broadside'
  ): void {
    if (ship.sinking) return;

    if (!ship.isPlayer && !ship.isHostile) {
      ship.isHostile = true;
      this.showBanner(`${ship.spec.name} ateşe karşılık veriyor!`);
    }

    let finalDmg = dmg;

    if (ship.isPlayer && this.abilityActiveTimer > 0 && this.currentShipAbility.armorReductionPct > 0) {
      finalDmg = Math.max(1, Math.round(finalDmg * (1 - this.currentShipAbility.armorReductionPct / 100)));
    }

    if (ship.isPlayer && this.playerBraceTimer > 0) {
      const braceAge = this.clock.elapsedTime - this.playerBraceStartedAt;
      const isPerfect = braceAge <= 0.75 + this.crewBonuses.braceExtraWindowSec;
      finalDmg = Math.max(1, Math.round(finalDmg * (isPerfect ? 0.1 : 0.3)));
      this.audio.playBraceDeflect(isPerfect);
      if (isPerfect) {
        this.playerShip.broadsideTimer *= 0.6;
        this.playerShip.heavyTimer *= 0.6;
        this.playerShip.chainTimer *= 0.6;
        const nearestAttacker = this.findNearestEnemy(150);
        if (nearestAttacker) {
          nearestAttacker.weakPointTimer = Math.max(nearestAttacker.weakPointTimer, 4.5);
        }
        this.showBanner('MÜKEMMEL SAVUNMA! Zayıf nokta açıldı!');
      } else {
        this.showBanner('Siper alındı! Hasar %70 azaltıldı');
      }
    } else if (!ship.isPlayer) {
      if (kind === 'chain') {
        ship.slowTimer = 6.0 + this.crewBonuses.chainSlowExtraSec;
        ship.weakPointTimer = Math.max(ship.weakPointTimer, 4.5);
        if (ship.chargingAttack) {
          ship.chargingAttack = null;
          this.showBanner(`${ship.spec.name} saldırısı zincirle kesildi! Zayıf nokta açık!`);
        } else {
          this.showBanner(`${ship.spec.name} yelkenleri parçalandı! Zayıf nokta açık!`);
        }
      } else if (ship.weakPointTimer > 0) {
        const critMult = 2.2 + this.crewBonuses.critMultiplierBonus;
        finalDmg = Math.round(dmg * critMult);
        ship.weakPointTimer = Math.max(0, ship.weakPointTimer - 1.2);
        this.audio.playCriticalHit();
        this.spawnExplosion(new THREE.Vector3(ship.x, 3.2, ship.z), true);
        this.showBanner(`KRİTİK VURUŞ! (Zayıf Nokta ×${critMult.toFixed(1)})`);
      } else if (kind === 'heavy') {
        ship.weakPointTimer = 4.0;
      }
    }

    ship.hp = Math.max(0, ship.hp - finalDmg);
    if (ship.isPlayer && heavyHit) {
      this.camShake = Math.max(this.camShake, 0.5);
    }

    if (ship.hp <= 0) {
      ship.sinking = true;
      ship.chargingAttack = null;
      this.audio.playShipSink();
      this.spawnExplosion(new THREE.Vector3(ship.x, 2.5, ship.z), true);

      if (ship.isPlayer) {
        this.showBanner('Gemin battı! Tersanede yeniden donatabilirsin.');
        this.callbacks.onPlayerSunk();
      } else {
        const baseGold = ship.isBoss
          ? 750
          : ship.spec.shipClass === 'galleon'
          ? 340
          : ship.spec.shipClass === 'frigate'
          ? 240
          : 150;
        const goldReward = Math.round(baseGold * this.crewBonuses.goldMult);
        const infamyReward = ship.isBoss ? 500 : 120;
        if (this.crewBonuses.killHealPct > 0 && !this.playerShip.sinking) {
          const healGain = Math.round(this.playerShip.maxHp * (this.crewBonuses.killHealPct / 100));
          this.playerShip.hp = Math.min(this.playerShip.maxHp, this.playerShip.hp + healGain);
        }
        this.callbacks.onKillReward(goldReward, infamyReward, ship.spec.name, ship.isBoss);
        this.showBanner(`${ship.spec.name} batırıldı! +${goldReward} Altın`);

        const crate = createLootCrateMesh();
        crate.position.set(ship.x, 0, ship.z);
        this.scene.add(crate);
        this.loots.push({
          id: this.nextEntityId++,
          mesh: crate,
          x: ship.x,
          z: ship.z,
          gold: Math.round(goldReward * 0.5),
          heal: Math.round(this.playerShip.maxHp * 0.22 * this.crewBonuses.lootHealMult),
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = p.age / p.maxAge;
      p.vel.y -= p.gravity * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
      p.sprite.scale.setScalar(scale);
      p.sprite.material.opacity = (1 - t) * p.startOpacity;
    }
  }

  private updateLoots(dt: number, elapsed: number, stormScale: number): void {
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const loot = this.loots[i];
      const wave = sampleGerstnerWave(loot.x, loot.z, elapsed, stormScale);
      loot.mesh.position.set(loot.x, wave.height + 0.15, loot.z);
      loot.mesh.rotation.y += dt * 0.9;
      loot.mesh.rotation.z = Math.sin(elapsed * 2 + loot.phase) * 0.15;

      const dx = loot.x - this.playerShip.x;
      const dz = loot.z - this.playerShip.z;
      if (dx * dx + dz * dz > 520 * 520) {
        this.scene.remove(loot.mesh);
        this.loots.splice(i, 1);
        continue;
      }
      if (dx * dx + dz * dz < 16 * 16 && !this.playerShip.sinking) {
        this.playerShip.hp = Math.min(this.playerShip.maxHp, this.playerShip.hp + loot.heal);
        this.audio.playGoldChime();
        this.callbacks.onLootCollected(loot.gold, loot.heal);
        this.showBanner(`Ganimet toplandı: +${loot.gold} Altın & +${loot.heal} Onarım`);
        this.scene.remove(loot.mesh);
        this.loots.splice(i, 1);
      }
    }
  }

  private updateAimIndicators(elapsed: number, stormScale: number): void {
    const camLook = this.getCameraLookDirXZ();
    const target = this.findNearestEnemy(230);
    if (!this.playerShip.sinking) {
      const mPos = this.computeMortarTargetPosition();
      const wy = sampleGerstnerWave(mPos.x, mPos.z, elapsed, stormScale).height;
      this.mortarRing.position.set(mPos.x, wy + 0.35, mPos.z);
      this.mortarRing.rotation.z = elapsed * 1.4;
      this.mortarRing.visible = true;
      this.aimLine.visible = true;

      // Orient 3D broadside aim fan along camera look direction
      const py = sampleGerstnerWave(this.playerShip.x, this.playerShip.z, elapsed, stormScale).height;
      this.broadsideFanMesh.position.set(this.playerShip.x, py + 0.28, this.playerShip.z);
      this.broadsideFanMesh.rotation.y = Math.atan2(camLook.x, camLook.z) - Math.PI * 0.5;
      this.broadsideFanMesh.visible = Boolean(target);

      // Player Brace shield visual
      if (this.playerBraceTimer > 0) {
        this.braceShieldMesh.position.set(this.playerShip.x, py + 1.8, this.playerShip.z);
        const s = 1.0 + Math.sin(elapsed * 12) * 0.04;
        this.braceShieldMesh.scale.setScalar(s);
        this.braceShieldMesh.visible = true;
      } else {
        this.braceShieldMesh.visible = false;
      }

      // Ship Signature Ability Golden Aura Ring
      if (this.abilityActiveTimer > 0) {
        this.abilityAuraMesh.position.set(this.playerShip.x, py + 0.4, this.playerShip.z);
        this.abilityAuraMesh.rotation.z = elapsed * 2.2;
        this.abilityAuraMesh.scale.setScalar(1.0 + Math.sin(elapsed * 8) * 0.06);
        this.abilityAuraMesh.visible = true;
      } else {
        this.abilityAuraMesh.visible = false;
      }
    } else {
      this.mortarRing.visible = false;
      this.aimLine.visible = false;
      this.broadsideFanMesh.visible = false;
      this.braceShieldMesh.visible = false;
      this.abilityAuraMesh.visible = false;
    }

    // Weak Point & Telegraph Danger Rings
    if (target && target.weakPointTimer > 0) {
      const ty = sampleGerstnerWave(target.x, target.z, elapsed, stormScale).height;
      this.weakPointMesh.position.set(target.x, ty + 4.8 + Math.sin(elapsed * 6) * 0.5, target.z);
      this.weakPointMesh.scale.setScalar(1.0 + Math.sin(elapsed * 8) * 0.1);
      this.weakPointMesh.visible = true;
    } else {
      this.weakPointMesh.visible = false;
    }

    const chargingEnemy = this.enemies.find((e) => !e.sinking && e.chargingAttack !== null);
    if (chargingEnemy && chargingEnemy.chargingAttack) {
      const cy = sampleGerstnerWave(chargingEnemy.x, chargingEnemy.z, elapsed, stormScale).height;
      this.enemyDangerRingMesh.position.set(chargingEnemy.x, cy + 0.35, chargingEnemy.z);
      this.enemyDangerRingMesh.scale.setScalar(1.0 + Math.sin(elapsed * 14) * 0.12);
      this.enemyDangerRingMesh.visible = true;

      if (
        chargingEnemy.chargingAttack.kind === 'mortar' &&
        chargingEnemy.chargingAttack.targetX !== undefined &&
        chargingEnemy.chargingAttack.targetZ !== undefined
      ) {
        const mx = chargingEnemy.chargingAttack.targetX;
        const mz = chargingEnemy.chargingAttack.targetZ;
        const my = sampleGerstnerWave(mx, mz, elapsed, stormScale).height;
        this.enemyMortarWarnMesh.position.set(mx, my + 0.35, mz);
        this.enemyMortarWarnMesh.scale.setScalar(0.92 + Math.sin(elapsed * 12) * 0.08);
        this.enemyMortarWarnMesh.visible = true;
      } else {
        this.enemyMortarWarnMesh.visible = false;
      }
    } else {
      this.enemyDangerRingMesh.visible = false;
      this.enemyMortarWarnMesh.visible = false;
    }

    const p0 = _v1.set(this.playerShip.x + camLook.x * 12, 0.9, this.playerShip.z + camLook.z * 12);
    const p1 = _v2.set(this.playerShip.x + camLook.x * 46, 0.9, this.playerShip.z + camLook.z * 46);
    const posAttr = this.aimLine.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.setXYZ(0, p0.x, p0.y, p0.z);
    posAttr.setXYZ(1, p1.x, p1.y, p1.z);
    posAttr.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    const ship = this.playerShip;
    const totalYaw = ship.heading + this.camYawOffset;
    const horizDist = Math.cos(this.camPitch) * this.camDistance;
    const vertDist = Math.sin(this.camPitch) * this.camDistance + 3.5;

    _v2.set(
      ship.x + Math.sin(totalYaw) * horizDist,
      Math.max(3.5, ship.model.root.position.y + vertDist),
      ship.z + Math.cos(totalYaw) * horizDist
    );

    _v3.set(
      ship.x - Math.sin(ship.heading) * 6,
      ship.model.root.position.y + 4.5,
      ship.z - Math.cos(ship.heading) * 6
    );

    this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _v2.x, 5.5, dt);
    this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _v2.y, 5.5, dt);
    this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _v2.z, 5.5, dt);

    this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _v3.x, 7.5, dt);
    this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _v3.y, 7.5, dt);
    this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _v3.z, 7.5, dt);

    this.camera.position.copy(this.currentCamPos);
    if (this.camShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake * 0.7;
      this.camShake = Math.max(0, this.camShake - dt * 2.1);
    }

    this.camera.lookAt(this.currentLookAt);
  }

  private emitHudSnapshot(): void {
    const target = this.findNearestEnemy(230);
    const deg = (((-this.playerShip.heading * 180) / Math.PI) % 360 + 360) % 360;
    const attacker = this.enemies.find((e) => !e.sinking && e.chargingAttack !== null);
    const activeCaptain = getCaptainById(this.captainId);

    this.callbacks.onHudUpdate({
      hp: Math.round(this.playerShip.hp),
      maxHp: this.playerShip.maxHp,
      speedKnots: Math.round(this.playerShip.speed * 0.65),
      sailLevel: this.sailLevel,
      headingDeg: Math.round(deg),
      playerX: this.playerShip.x,
      playerZ: this.playerShip.z,
      broadsideCd: this.playerShip.broadsideTimer,
      broadsideMaxCd: this.playerShip.stats.broadsideReload,
      heavyCd: this.playerShip.heavyTimer,
      heavyMaxCd: this.playerShip.stats.heavyReload,
      mortarCd: this.playerShip.mortarTimer,
      mortarMaxCd: this.playerShip.stats.mortarReload,
      chainCd: this.playerShip.chainTimer,
      chainMaxCd: this.playerShip.stats.chainReload,
      braceCd: this.playerBraceCd,
      braceMaxCd: this.playerBraceMaxCd,
      braceActive: this.playerBraceTimer > 0,
      braceTimeLeft: this.playerBraceTimer,
      shipAbilityName: this.currentShipAbility.name,
      shipAbilitySummary: this.currentShipAbility.summary,
      shipAbilityCd: this.abilityCd,
      shipAbilityMaxCd: Number((this.currentShipAbility.cooldown * this.crewBonuses.skillCdMult).toFixed(2)),
      shipAbilityActive: this.abilityActiveTimer > 0,
      shipAbilityTimeLeft: this.abilityActiveTimer,
      activeCaptainName: activeCaptain.name,
      synergyNote: this.crewBonuses.synergyNote,
      lockedTargetName: target ? (target.isBoss ? `★ ${target.spec.name}` : target.spec.name) : null,
      lockedTargetClass: target ? target.spec.className : '',
      lockedTargetIsBoss: target ? target.isBoss : false,
      lockedTargetHp: target ? Math.round(target.hp) : 0,
      lockedTargetMaxHp: target ? target.maxHp : 1,
      lockedTargetDist: target ? Math.round(Math.hypot(target.x - this.playerShip.x, target.z - this.playerShip.z)) : 0,
      lockedTargetWeakPoint: target ? target.weakPointTimer : 0,
      lockedTargetSlowed: target ? target.slowTimer : 0,
      incomingAttack:
        attacker && attacker.chargingAttack
          ? {
              attackerName: attacker.spec.name,
              kind: attacker.chargingAttack.kind,
              timeLeft: attacker.chargingAttack.timer,
              totalTime: attacker.chargingAttack.totalTime,
            }
          : null,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      enemies: this.enemies
        .filter((e) => !e.sinking)
        .map((e) => ({
          id: e.id,
          x: e.x,
          z: e.z,
          hpRatio: e.hp / e.maxHp,
          isBoss: e.isBoss,
          isHostile: e.isHostile,
          name: e.spec.name,
        })),
      islands: this.world.islands.map((isl) => ({
        name: isl.name,
        x: isl.x,
        z: isl.z,
        radius: isl.radius,
        biome: isl.biome,
        hasCity: isl.hasCity,
        citySize: isl.citySize,
        hasDock: isl.hasDock,
        kind: isl.kind,
      })),
      nearbyEvent: this.eventBanner,
      isSunk: this.playerShip.sinking,
      inIceZone: this.inIceZone,
      regionId: this.currentRegion.id,
      rudderSteer: this.currentSteer,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundOnResize);
    window.removeEventListener('keydown', this.boundOnKeyDown);
    window.removeEventListener('keyup', this.boundOnKeyUp);

    this.disposeShipModel(this.playerShip);
    this.enemies.forEach((e) => this.disposeShipModel(e));
    this.ocean.dispose();
    this.skyWeather.dispose();
    this.windSystem.dispose();
    this.world.dispose();
    disposeProceduralTextureSet(this.textures);

    this.ballGeo.dispose();
    this.heavyBallGeo.dispose();
    this.mortarShellGeo.dispose();
    this.chainGeo.dispose();
    this.ballMat.dispose();
    this.heavyMat.dispose();
    this.mortarMat.dispose();
    this.chainMat.dispose();

    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
