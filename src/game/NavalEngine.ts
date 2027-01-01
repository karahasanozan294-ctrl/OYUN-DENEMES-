import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NavalAudioEngine, resolveShipAudioClass } from './audio';
import { DetectedGpuProfile, buildDetectedGpuProfile } from './pcGraphics';
import {
  ComputedCrewBonuses,
  CrewAssignment,
  ShipAbilityIcon,
  ShipAbilitySpec,
  computeCrewBonuses,
  getCaptainById,
  getShipAbility,
} from './crewData';
import { OceanEnvironmentParams, OceanSystem, SecondaryWakeShip, sampleGerstnerWave } from './ocean';
import { CombatVfxSystem } from './combatVfx';
import { RegionConfig, WorldRegionId, getRegionById } from './regions';
import { BuiltShipModel, buildCompositeShip } from './shipBuilder';
import { preloadWhiteMeshGlb } from './glbShipLoader';
import {
  DEFAULT_SHIP_CUSTOMIZATION,
  HullStyleId,
  SailColorId,
  ShipCustomization,
  normalizeCustomization,
} from './customizationData';
import {
  LEGENDARY_SHIPS,
  LegendaryArchetype,
  LegendaryMarkerHud,
  LegendaryShipDef,
  getLegendaryById,
} from './legendaryShips';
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
  getColorGradePreset,
  getQualityProfile,
  getShipById,
} from './shipsData';
import { SkyWeatherSystem } from './skyWeather';
import {
  ProceduralTextureSet,
  createProceduralTextureSet,
  disposeProceduralTextureSet,
  updateProceduralTextureAnisotropy,
} from './textures';
import { WindVisualSystem } from './windSystem';
import { IslandBiome, IslandCollider, LootDrop, LootKind, WorldEnvironment, buildOpenWorldArchipelago, computeArcticFactor, createLootCrateMesh } from './worldBuilder';
import { DeckCrewSystem } from './deckCrew';
import {
  FleetOrderMode,
  MAX_ALLIED_FLEET,
  SideQuestDef,
  SideQuestKind,
  WaveBossProfile,
  buildWaveBlueprint,
  getAlliedShipById,
  getSideQuestDef,
  pickNextSideQuest,
} from './fleetQuestData';
import { HazardHudBlip, SeaHazardsSystem } from './seaHazards';
import { PortCitiesSystem, PortHudBlip } from './portCities';
import {
  FortCaptureSystem,
  FortHudBlip,
  FortSiegeHud,
} from './fortCapture';
import {
  SalvageHudState,
  ShipwreckSalvageSystem,
  WreckHudBlip,
} from './shipwrecks';
import { BountyContractDef, getBountyById } from './portCityData';
import {
  AiObstacleShip,
  AiPlayerQuery,
  AiShipQuery,
  BossAiQuery,
  LegendaryBossPhase,
  NavalAiMode,
  computePredictiveLeadAim,
  evaluateEnemyNavalAi,
  evaluateLegendaryBossAi,
  getEnemyDispersionByClass,
} from './navalAi';
import { SeaShantyPlayer } from './seaShanties';
import { BossMusicPlayer } from './bossMusic';
import { loadCustomBossTrack } from './customAudioDb';
import type { BoardingRewardChoice, BoardingTargetInfo } from '../components/BoardingModal';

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

export type AmmoType = 'fire' | 'chain' | 'grape' | 'heavy';

export interface GameHudSnapshot {
  hp: number;
  maxHp: number;
  speedKnots: number;
  sailLevel: number;
  headingDeg: number;
  camYawOffsetDeg: number;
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
  fireCd: number;
  fireMaxCd: number;
  grapeCd: number;
  grapeMaxCd: number;
  selectedAmmo: AmmoType;
  mortarAimActive: boolean;
  mortarTargetDist: number;
  braceCd: number;
  braceMaxCd: number;
  braceActive: boolean;
  braceTimeLeft: number;
  shipAbilityName: string;
  shipAbilityIcon: ShipAbilityIcon;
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
  lockedTargetCrewSlowed: number;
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
  windAngleDeg: number;
  windRelativeDeg: number;
  windEfficiencyPct: number;
  allies: { id: number; name: string; x: number; z: number; hpRatio: number }[];
  loots: { id: number; kind: LootKind; x: number; z: number }[];
  hazards: HazardHudBlip[];
  fleetOrder: FleetOrderMode;
  wave: number;
  waveTitle: string;
  waveBannerTimer: number;
  waveIntermissionSec: number;
  waveEnemiesLeft: number;
  bestWave: number;
  bossHud: {
    name: string;
    subtitle: string;
    hp: number;
    maxHp: number;
    dist: number;
    theme: string;
    mechanicHint?: string;
    enraged?: boolean;
    isLegendary?: boolean;
  } | null;
  legendaryMarkers: LegendaryMarkerHud[];
  activeQuest: { id: SideQuestKind; title: string; progress: number; target: number; rewardGold: number };
  inFogBank: boolean;
  nearWaterspout: boolean;
  ports: PortHudBlip[];
  safeHarborName: string | null;
  dockablePort: {
    id: string;
    name: string;
    subtitle: string;
    themeColor: string;
    hostile: boolean;
  } | null;
  inHostilePortRange: boolean;
  forts: FortHudBlip[];
  fortSiegeHud: FortSiegeHud | null;
  wrecks: WreckHudBlip[];
  salvageHud: SalvageHudState | null;
  volleyResetCd: number;
  volleyResetMaxCd: number;
  boardableEnemy: {
    id: number;
    name: string;
    hpPct: number;
    dist: number;
    canRecruit: boolean;
  } | null;
  heavyAmmo: number;
  heavyMaxAmmo: number;
  enemyInHeavyRange: boolean;
  swivelTarget: { name: string; dist: number } | null;
  shantyPlaying: boolean;
  shantyTrackTitle: string;
  shantyEnabled: boolean;
  activeWaypoint: { id: string; name: string; x: number; z: number; dist: number; relDeg: number } | null;
  inCombat: boolean;
  exploredCells: string[];
  boardingTarget: BoardingTargetInfo | null;
  legendaryCutscene: { active: boolean; name: string; subtitle: string } | null;
}

interface ChargingAttack {
  kind: 'broadside' | 'mortar' | 'ram';
  timer: number;
  totalTime: number;
  targetX?: number;
  targetZ?: number;
  pendingMortarTargets?: { x: number; z: number }[];
  spawnsFireRing?: boolean;
  side?: 'port' | 'starboard';
  aimDirX?: number;
  aimDirZ?: number;
  aimAngle?: number;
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
  fireTimer: number;
  grapeTimer: number;
  weakPointTimer: number;
  slowTimer: number;
  crewSlowTimer?: number;
  chargingAttack: ChargingAttack | null;
  isPlayer: boolean;
  isAlly?: boolean;
  allySpecId?: string;
  isBoss: boolean;
  bossSubtitle?: string;
  bossTheme?: string;
  bountyId?: string;
  isHostile: boolean;
  patrolHeading: number;
  aiStateTimer: number;
  aiCircleDir: number;
  aiMode: NavalAiMode;
  aiFlankTimer: number;
  telegraphSparkTimer: number;
  sinking: boolean;
  sinkProgress: number;
  sinkDuration: number;
  sinkPitchDir: number;
  sinkRollDir: number;
  sinkStartPitch: number;
  sinkStartRoll: number;
  wreckSpawned: boolean;
  bankAngle: number;
  heelAngle: number;
  sailDeploy: number;
  sailDamage: number;
  scorchIntensity: number;
  scorchCursor: number;
  damagedSideBias: number;
  mastBroken: boolean;
  mastBreakProgress: number;
  damageVfxTimer: number;
  recoilRoll: number;
  recoilRollVel: number;
  recoilPitch: number;
  recoilPitchVel: number;
  // Legendary Ship Boss fields
  legendaryId?: string;
  legendaryArchetype?: LegendaryArchetype;
  legendaryScale?: number;
  homeX?: number;
  homeZ?: number;
  homeHeading?: number;
  legendaryState?: 'idle' | 'combat' | 'returning';
  enraged?: boolean;
  flamingShots?: boolean;
  fogBankTimer?: number;
  fogBankActive?: boolean;
  fogMesh?: THREE.Mesh | null;
  fogMat?: THREE.MeshBasicMaterial | null;
  powderBarrels?: { mesh: THREE.Group; active: boolean; side: number; localZ: number; localY: number }[];
  hitsSinceBarrel?: number;
  ricochetWarnTimer?: number;
  burnTimer?: number;
  burnTickTimer?: number;
  burnDps?: number;
  bowSplashCd?: number;
  bossPhase?: LegendaryBossPhase;
  bossPhaseTimer?: number;
  bossStealthAlpha?: number;
  bossStealthInit?: boolean;
  enrageFireTimer?: number;
  knockbackVx?: number;
  knockbackVz?: number;
  yawKnockVel?: number;
  isLegendaryEscort?: boolean;
  escortParentBossId?: number;
  fortressEscortsSpawned?: boolean;
  fortressBurstRemaining?: number;
  fortressBurstTimer?: number;
  fortressBurstSide?: 'port' | 'starboard';
  fortressBurstAimDirX?: number;
  fortressBurstAimDirZ?: number;
  fortressBurstAimAngle?: number;
}

interface Projectile {
  active: boolean;
  mesh: THREE.Mesh;
  kind: 'broadside' | 'heavy' | 'mortar' | 'chain' | 'fire' | 'grape';
  fromPlayer: boolean;
  flaming: boolean;
  spawnsFireRing?: boolean;
  damage: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  maxAge: number;
  aoeRadius: number;
  trailTimer: number;
}

interface QueuedShot {
  active: boolean;
  delay: number;
  ship: ActiveShip | null;
  localMuzzle: THREE.Vector3;
  kind: 'broadside' | 'heavy' | 'mortar' | 'chain' | 'fire' | 'grape';
  fromPlayer: boolean;
  flaming: boolean;
  spawnsFireRing?: boolean;
  damage: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  aoeRadius: number;
  flashScale: number;
  recoilSide: number; // -1 port, +1 starboard, 0 bow/mortar
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: GameHudSnapshot) => void;
  onKillReward: (gold: number, infamy: number, shipName: string, isBoss: boolean) => void;
  onLootCollected: (gold: number, heal: number, kind: LootKind) => void;
  onQuestReward?: (gold: number, nextQuestId: SideQuestKind, completedTotal: number) => void;
  onQuestProgress?: (questId: SideQuestKind, progress: number) => void;
  onWaveAdvance?: (wave: number, bestWave: number) => void;
  onBountyCompleted?: (bountyId: string, rewardGold: number) => void;
  onLegendaryDefeated?: (
    legendaryId: string,
    name: string,
    rewardGold: number,
    rewardInfamy: number,
    rewardHull: HullStyleId,
    rewardSail: SailColorId
  ) => void;
  onFortCaptured?: (fortId: string, fortName: string, rewardGold: number) => void;
  onWreckSalvaged?: (wreckId: string, wreckName: string, rewardGold: number, hasBlueprint: boolean) => void;
  onBoardRecruitEnemy?: (shipName: string, shipClass: string) => boolean;
  onBoardingReward?: (choice: BoardingRewardChoice, targetName: string, shipClass: string) => boolean;
  onExploredCell?: (cellKey: string) => void;
  onShantyToggle?: (enabled: boolean) => void;
  onPlayerSunk: () => void;
  onContextLost: (lost: boolean) => void;
  onWeatherAutoChange?: (weather: WeatherType) => void;
  onGpuDetected?: (profile: DetectedGpuProfile) => void;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

const _aiObstaclePool: AiObstacleShip[] = [];
const _aiActiveObstacles: AiObstacleShip[] = [];
const _aiEnemyQuery: AiShipQuery = {
  id: 0,
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  maxSpeed: 20,
  hullLength: 24,
  hullWidth: 7,
  hp: 100,
  maxHp: 100,
  slowTimer: 0,
  sailDamage: 0,
  isHostile: false,
  isBoss: false,
  hasRam: false,
  shipClass: 'brig',
  aiMode: 'patrol',
  aiModeTimer: 0,
  aiPreferredSide: 1,
  aiFlankTimer: 0,
  patrolHeading: 0,
  chargingKind: null,
};
const _aiPlayerQuery: AiPlayerQuery = {
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  vx: 0,
  vz: 0,
  damagedSideBias: 0,
  sinking: false,
};
const _bossAiQuery: BossAiQuery = {
  id: 0,
  archetype: 'dama_negra',
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  maxSpeed: 20,
  hullLength: 42,
  hullWidth: 12,
  hp: 1000,
  maxHp: 1000,
  slowTimer: 0,
  sailDamage: 0,
  bossPhase: 'dama_standoff',
  bossPhaseTimer: 0,
  preferredSide: 1,
  chargingKind: null,
  enraged: false,
  partnerAlive: false,
  partnerX: 0,
  partnerZ: 0,
};

/**
 * Creates a procedural annular firing-arc sector geometry oriented along +Z
 * with normalized UVs: uv.x = angular [0..1], uv.y = radial [0..1].
 */
function createFiringArcGeometry(
  innerR: number,
  outerR: number,
  halfAngleRad: number,
  angleSegs = 28,
  radialSegs = 6
): THREE.BufferGeometry {
  const cols = angleSegs + 1;
  const rows = radialSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let r = 0; r <= radialSegs; r++) {
    const v = r / radialSegs;
    const rad = THREE.MathUtils.lerp(innerR, outerR, v);
    for (let a = 0; a <= angleSegs; a++) {
      const u = a / angleSegs;
      const theta = THREE.MathUtils.lerp(-halfAngleRad, halfAngleRad, u);
      const idx = r * cols + a;
      positions[idx * 3] = Math.sin(theta) * rad;
      positions[idx * 3 + 1] = 0;
      positions[idx * 3 + 2] = Math.cos(theta) * rad;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let r = 0; r < radialSegs; r++) {
    for (let a = 0; a < angleSegs; a++) {
      const i0 = r * cols + a;
      const i1 = i0 + 1;
      const i2 = i0 + cols;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBroadsideArcShaderMaterial(
  baseColorHex: number,
  edgeColorHex: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.42 },
      uProgress: { value: 0 },
      uPulseSpeed: { value: 3.4 },
      uBaseColor: { value: new THREE.Color(baseColorHex) },
      uEdgeColor: { value: new THREE.Color(edgeColorHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uProgress;
      uniform float uPulseSpeed;
      uniform vec3 uBaseColor;
      uniform vec3 uEdgeColor;
      varying vec2 vUv;

      void main() {
        float edgeNorm = abs(vUv.x - 0.5) * 2.0;
        float sideFade = 1.0 - smoothstep(0.80, 1.0, edgeNorm);
        float sideBorder = smoothstep(0.88, 0.96, edgeNorm) * (1.0 - smoothstep(0.96, 1.0, edgeNorm));

        float radialIn = smoothstep(0.0, 0.10, vUv.y);
        float radialOut = 1.0 - smoothstep(0.72, 1.0, vUv.y);
        float sweetSpot = smoothstep(0.28, 0.46, vUv.y) * (1.0 - smoothstep(0.68, 0.88, vUv.y));

        // Concentric tactical range arcs + forward sweeping ripple
        float rangeTicks = smoothstep(0.91, 0.99, sin(vUv.y * 25.1327));
        float sweep = 0.78 + 0.22 * sin(uTime * uPulseSpeed - vUv.y * 6.5);
        float chargeSweep = smoothstep(uProgress - 0.12, uProgress, vUv.y);
        float chargeGlow = uProgress > 0.01 ? (1.0 - chargeSweep) * 0.45 : 0.0;

        float bodyMask = radialIn * radialOut * (0.20 + 0.24 * sweetSpot + 0.22 * sideBorder + 0.16 * rangeTicks + chargeGlow);
        float alpha = bodyMask * (0.35 + 0.65 * sideFade + sideBorder * 0.9) * sweep * uOpacity;
        vec3 col = mix(uBaseColor, uEdgeColor, clamp(sideBorder * 0.85 + rangeTicks * 0.45 + chargeGlow, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export function detectSoftwareWebGL(
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): boolean {
  try {
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = existingGl ?? null;
    if (!gl) {
      const canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    }
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Subzero|WARP/i.test(gpu);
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
  private preferResyncedAuto = false;
  private contextLost = false;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private enhancePass: ShaderPass | null = null;
  private fxaaPass: ShaderPass | null = null;
  private hardwareMaxAniso = 8;
  private hardwareMaxSamples = 0;
  private gpuProfile: DetectedGpuProfile | null = null;
  private lastRenderTimeMs = 0;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private ocean!: OceanSystem;
  private skyWeather!: SkyWeatherSystem;
  private windSystem!: WindVisualSystem;
  private vfx!: CombatVfxSystem;
  private world!: WorldEnvironment;
  private seaHazards!: SeaHazardsSystem;
  private portCities!: PortCitiesSystem;
  private fortCapture!: FortCaptureSystem;
  private shipwrecks!: ShipwreckSalvageSystem;
  private capturedFortIds: string[] = [];
  private fortSiegeHud: FortSiegeHud | null = null;
  private salvageHud: SalvageHudState | null = null;
  private volleyResetCd = 0;
  private readonly volleyResetMaxCd = 24;
  private wakeFoamTimer = 0;
  private secondaryWakePool: SecondaryWakeShip[] = [
    { x: 0, z: 0, fwdX: 0, fwdZ: -1, halfWidth: 2.5, halfLength: 9, speedRatio: 0 },
    { x: 0, z: 0, fwdX: 0, fwdZ: -1, halfWidth: 2.5, halfLength: 9, speedRatio: 0 },
    { x: 0, z: 0, fwdX: 0, fwdZ: -1, halfWidth: 2.5, halfLength: 9, speedRatio: 0 },
  ];
  private oceanEnvParams: OceanEnvironmentParams = {
    stormScale: 1.0,
    sunDir: new THREE.Vector3(0.5, 0.6, 0.4).normalize(),
    moonDir: new THREE.Vector3(-0.4, 0.5, -0.5).normalize(),
    sunColor: new THREE.Color(0xfff1d6),
    skyHorizon: new THREE.Color(0x8ecae6),
    skyZenith: new THREE.Color(0x1d5b8c),
    fogColor: new THREE.Color(0x8dc9e6),
    fogDensity: 0.00048,
    nightFactor: 0,
    sunsetFactor: 0,
    stormFactor: 0,
    rainIntensity: 0,
    cloudCover: 0.24,
    fogFactor: 0,
    lightningFlash: 0,
    lightningDir: new THREE.Vector3(0.4, 0.25, -0.85).normalize(),
  };
  private warDrumTimer = 0;
  private foghornCooldown = 0;
  private foghornWasNearBoss = false;
  private heavyAmmo = 15;
  private shantyPlayer = new SeaShantyPlayer();
  private bossMusic = new BossMusicPlayer();
  private introducedLegendaryIds = new Set<string>();
  private cutsceneState: {
    ship: ActiveShip;
    timer: number;
    duration: number;
    name: string;
    subtitle: string;
  } | null = null;
  private exploredSet = new Set<string>(['0_0']);
  private lastExploredKey = '';
  private activeWaypoint: { id: string; name: string; x: number; z: number } | null = null;
  private boardingTargetShip: ActiveShip | null = null;
  private grappleLinesGroup = new THREE.Group();
  private grappleLineMat = new THREE.LineBasicMaterial({ color: 0xd9a441 });
  private deckCrew: DeckCrewSystem | null = null;
  private portModalOpen = false;
  private safeHarborName: string | null = null;
  private dockablePort: {
    id: string;
    name: string;
    subtitle: string;
    themeColor: string;
    hostile: boolean;
  } | null = null;
  private inHostilePortRange = false;

  private playerShip!: ActiveShip;
  private enemies: ActiveShip[] = [];
  private allies: ActiveShip[] = [];
  private projectilePool: Projectile[] = [];
  private projectileCursor = 0;
  private shotQueue: QueuedShot[] = [];
  private shotQueueCursor = 0;
  private loots: LootDrop[] = [];

  private ownedFleetIds: string[] = [];
  private fleetOrder: FleetOrderMode = 'follow';
  private currentWave = 1;
  private bestWave = 1;
  private waveTitle = 'DALGA 1: Kaçakçı Filosu Yaklaşıyor';
  private waveBannerTimer = 0;
  private waveIntermissionTimer = 0;
  private completedQuests = 0;
  private activeQuest: SideQuestDef = getSideQuestDef('sink_enemies');
  private activeQuestProgress = 0;
  private inFogBank = false;
  private nearWaterspout = false;
  private waterspoutProximity = 0;
  private sailChangeAnimTimer = 0;
  private crewFireTimer = 0;
  private crewFireSide: 'port' | 'starboard' | 'both' | null = null;
  private crewReloadTimer = 0;
  private waterspoutDmgAccum = 0;
  private defeatedLegendaryIds = new Set<string>();
  private legendaryRespawnTimers = new Map<string, { timer: number; leftZone: boolean }>();
  private crewShoutCooldown = 0;

  private mortarRing!: THREE.Mesh;
  private mortarRingMat!: THREE.ShaderMaterial;
  private selectedAmmo: AmmoType = 'fire';
  private mortarAimActive = false;
  private mortarTimeScale = 1.0;
  private mortarTargetPos = new THREE.Vector3(0, 0.3, -95);
  private mortarDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private mortarRaycaster = new THREE.Raycaster();
  private mortarNdc = new THREE.Vector2();
  private mortarHitPoint = new THREE.Vector3();
  private mortarKeyHeld = false;
  private aimLine!: THREE.Line;
  private broadsideFanMesh!: THREE.Mesh;
  private broadsideFanMat!: THREE.ShaderMaterial;
  private enemyArcGeo!: THREE.BufferGeometry;
  private enemyBroadsideArcs: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = [];
  private weakPointMesh!: THREE.Mesh;
  private enemyDangerRingMesh!: THREE.Mesh;
  private enemyMortarWarnGeo!: THREE.BufferGeometry;
  private enemyMortarWarnMat!: THREE.MeshBasicMaterial;
  private enemyMortarWarnPool: THREE.Mesh[] = [];
  private activeEnemyMortarWarnings: { x: number; z: number; timer: number }[] = [];
  private burningSeaGeo!: THREE.BufferGeometry;
  private burningSeaZones: {
    active: boolean;
    x: number;
    z: number;
    radius: number;
    timer: number;
    maxDuration: number;
    vfxTimer: number;
    dmgTimer: number;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
  }[] = [];
  private burningOilWarnCooldown = 0;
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
  private serialVolleyRemaining = 0;
  private serialVolleyTimer = 0;
  private serialVolleyInterval = 1.0;
  private serialVolleySide: 'port' | 'starboard' = 'starboard';
  private heavyCreakTimer = 4.5;
  private regenAccum = 0;

  private keys = new Set<string>();
  private touchSteer = 0;
  private touchThrottle = 0;
  private currentSteer = 0;
  private sailLevel = 2;
  private anchorStopPending = false;
  private anchorMinDelay = 0;
  private anchorSplashTimer = 0;
  private camYawOffset = 0.44;
  private camPitch = 0.52;
  private camDistance = 52;
  private camShake = 0;
  private currentLookAt = new THREE.Vector3();
  private currentCamPos = new THREE.Vector3(24, 34, 48);

  private currentCustomization: ShipCustomization = { ...DEFAULT_SHIP_CUSTOMIZATION };
  private shipyardMode = false;
  private shipyardYawOffset = -0.78;
  private shipyardPitch = 0.22;
  private shipyardDistance = 32;
  private shipyardFocus: 'overview' | 'prow' | 'sails' = 'overview';

  private timeOfDay = 0.64;
  private autoTimeCycle = true;
  private weather: WeatherType = 'clear';
  private autoWeather = true;
  private weatherFrontTimer = 42;
  private bowSprayTimer = 0;
  private windDirAngle = 0.62;
  private windStrength = 0.85;
  public readonly globalWindVector = new THREE.Vector3(Math.sin(0.62), 0, -Math.cos(0.62));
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
  private heavyBallGeo = new THREE.SphereGeometry(0.5, 10, 10);
  private grapeGeo = new THREE.SphereGeometry(0.16, 6, 6);
  private mortarShellGeo = new THREE.SphereGeometry(0.62, 10, 10);
  private chainGeo: THREE.BufferGeometry = (() => {
    const leftBall = new THREE.SphereGeometry(0.34, 8, 8).toNonIndexed();
    leftBall.translate(-1.05, 0, 0);
    const rightBall = new THREE.SphereGeometry(0.34, 8, 8).toNonIndexed();
    rightBall.translate(1.05, 0, 0);
    const bar = new THREE.CylinderGeometry(0.08, 0.08, 2.0, 6).toNonIndexed();
    bar.rotateZ(Math.PI * 0.5);
    const merged = mergeGeometries([leftBall, rightBall, bar], false);
    leftBall.dispose();
    rightBall.dispose();
    bar.dispose();
    return merged || new THREE.CylinderGeometry(0.18, 0.18, 2.4, 8);
  })();
  private ballMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.85, roughness: 0.3 });
  private fireBallMat = new THREE.MeshStandardMaterial({
    color: 0xff8a1a,
    emissive: 0xff5a00,
    emissiveIntensity: 2.6,
    metalness: 0.3,
    roughness: 0.35,
  });
  private grapeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 1.5,
    metalness: 0.78,
    roughness: 0.25,
  });
  private heavyMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: 0xef4444,
    emissiveIntensity: 2.8,
    metalness: 0.6,
    roughness: 0.25,
  });
  private mortarMat = new THREE.MeshStandardMaterial({
    color: 0x2b1612,
    emissive: 0xff4500,
    emissiveIntensity: 2.4,
    roughness: 0.35,
  });
  private chainMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.2,
    metalness: 0.85,
    roughness: 0.18,
  });

  private barrelGeo = new THREE.CylinderGeometry(0.46, 0.46, 1.05, 8);
  private barrelBandGeo = new THREE.CylinderGeometry(0.49, 0.49, 0.14, 8);
  private barrelMat = new THREE.MeshStandardMaterial({
    color: 0xcc1f1a,
    emissive: 0xff2a00,
    emissiveIntensity: 2.4,
    roughness: 0.45,
    metalness: 0.15,
  });
  private barrelBandMat = new THREE.MeshStandardMaterial({
    color: 0x261a14,
    roughness: 0.55,
    metalness: 0.8,
  });
  private fogBankGeo = new THREE.SphereGeometry(1, 14, 10);

  private riggingAudioTimer = 0;
  private distantThunderTimer = 6;

  private boundOnResize: () => void;
  private boundOnKeyDown: (e: KeyboardEvent) => void;
  private boundOnKeyUp: (e: KeyboardEvent) => void;
  private boundOnFirstGesture: () => void;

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
      customization?: ShipCustomization;
      ownedFleetIds?: string[];
      fleetOrder?: FleetOrderMode;
      bestWave?: number;
      completedQuests?: number;
      activeQuestId?: SideQuestKind;
      activeQuestProgress?: number;
      defeatedLegendaryIds?: string[];
      capturedFortIds?: string[];
      exploredCells?: string[];
      shantyEnabled?: boolean;
    },
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    void preloadWhiteMeshGlb().catch(() => {});
    this.currentUpgrades = { ...initialUpgrades };
    this.currentCustomization = normalizeCustomization(initialSettings.customization);
    if (initialSettings.captainId) this.captainId = initialSettings.captainId;
    if (initialSettings.assignedCrew) this.assignedCrew = { ...initialSettings.assignedCrew };
    this.ownedFleetIds = (initialSettings.ownedFleetIds || []).slice(0, MAX_ALLIED_FLEET);
    this.fleetOrder = initialSettings.fleetOrder === 'attack' ? 'attack' : 'follow';
    this.bestWave = Math.max(1, initialSettings.bestWave || 1);
    this.completedQuests = Math.max(0, initialSettings.completedQuests || 0);
    // Always keep legendary bosses spawnable across sessions (never permanently locked out by old saves)
    this.defeatedLegendaryIds.clear();
    this.legendaryRespawnTimers.clear();
    if (Array.isArray(initialSettings.capturedFortIds)) {
      this.capturedFortIds = [...initialSettings.capturedFortIds];
    }
    if (Array.isArray(initialSettings.exploredCells) && initialSettings.exploredCells.length > 0) {
      this.exploredSet = new Set(initialSettings.exploredCells);
    }
    if (typeof initialSettings.shantyEnabled === 'boolean') {
      this.shantyPlayer.setEnabled(initialSettings.shantyEnabled);
    }
    if (initialSettings.activeQuestId) {
      this.activeQuest = getSideQuestDef(initialSettings.activeQuestId);
      this.activeQuestProgress = Math.max(0, initialSettings.activeQuestProgress || 0);
    }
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
    this.audio.setShipAudioClass(resolveShipAudioClass(getShipById(initialShipId)));
    // Load user-selected Legendary Ship battle track from IndexedDB if present
    loadCustomBossTrack()
      .then((rec) => {
        if (!this.disposed && rec) {
          this.bossMusic.setCustomTrack(rec.blob, rec.name);
        }
      })
      .catch(() => {
        // Fallback smoothly to ./audio/legendary_battle.mp3 or synthesized boss theme
      });

    this.isSoftwareGl = false;
    this.isLowSpec = false;

    // Initialize renderer first so we inspect its own GL context without calling loseContext() on a throwaway canvas
    this.initRenderer();
    const gl = this.renderer.getContext();
    this.isSoftwareGl = detectSoftwareWebGL(gl);
    const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rawGpuName = String(gl.getParameter(dbgExt ? dbgExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    this.hardwareMaxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.hardwareMaxSamples = this.renderer.capabilities.isWebGL2
      ? this.renderer.capabilities.maxSamples || 0
      : 0;
    this.gpuProfile = buildDetectedGpuProfile(
      rawGpuName,
      this.hardwareMaxAniso,
      this.hardwareMaxSamples,
      this.renderer.capabilities.maxTextureSize || 4096
    );
    const cpuCores =
      typeof navigator !== 'undefined' && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 4;
    this.preferResyncedAuto =
      !this.isSoftwareGl &&
      cpuCores >= 4 &&
      this.gpuProfile.recommendedPreset === 'resynced';

    const isMobileTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(this.quality, isMobileTouch, this.preferResyncedAuto);
    this.isLowSpec = this.isSoftwareGl || profile.isLowSpec;
    this.renderer.shadowMap.enabled = !this.isLowSpec;
    this.applyQualityPixelRatio();

    this.initScene(initialShipId, initialUpgrades);
    this.initPostProcessing();
    this.callbacks.onGpuDetected?.(this.gpuProfile);

    this.boundOnResize = this.handleResize.bind(this);
    this.boundOnKeyDown = this.handleKeyDown.bind(this);
    this.boundOnKeyUp = this.handleKeyUp.bind(this);
    this.boundOnFirstGesture = () => {
      if (!this.audio.isUnlocked()) {
        this.audio.unlock();
      }
    };

    window.addEventListener('resize', this.boundOnResize);
    window.addEventListener('orientationchange', this.boundOnResize);
    window.addEventListener('keydown', this.boundOnKeyDown);
    window.addEventListener('keyup', this.boundOnKeyUp);
    window.addEventListener('pointerdown', this.boundOnFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', this.boundOnFirstGesture, { capture: true, passive: true });

    this.clock.start();
    // Defer the first render one frame so canvas layout & WebGL context stabilize before shader compilation
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 16);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public getGpuProfile(): DetectedGpuProfile | null {
    return this.gpuProfile;
  }

  private initRenderer(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      depth: true,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.applyQualityPixelRatio();
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isLowSpec;
    // PCFSoftShadowMap was removed in Three.js r187; use PCFShadowMap
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.callbacks.onContextLost(true);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.callbacks.onContextLost(false);
      this.applyGraphicsState();
      if (!this.disposed) {
        this.frameId = requestAnimationFrame(this.tick);
      }
    });

    this.container.appendChild(canvas);
  }

  private initPostProcessing(): void {
    const gl = this.renderer.getContext();
    const hasHalfFloatRender = this.renderer.capabilities.isWebGL2
      ? Boolean(
          gl.getExtension('EXT_color_buffer_float') ||
            gl.getExtension('EXT_color_buffer_half_float')
        )
      : Boolean(gl.getExtension('EXT_color_buffer_half_float'));

    if (this.isSoftwareGl || this.contextLost || gl.isContextLost() || !hasHalfFloatRender) {
      this.composer = null;
      this.bloomPass = null;
      this.enhancePass = null;
      this.fxaaPass = null;
      return;
    }

    try {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight || 1);
      const initPr = this.renderer.getPixelRatio();
      const rtW = Math.max(1, Math.floor(w * initPr));
      const rtH = Math.max(1, Math.floor(h * initPr));
      const useMsaa =
        this.graphics.antiAliasing === 'msaa_fxaa' &&
        this.renderer.capabilities.isWebGL2 &&
        this.hardwareMaxSamples >= 2;
      const samples = useMsaa ? Math.min(4, this.hardwareMaxSamples) : 0;

      const rt = new THREE.WebGLRenderTarget(rtW, rtH, {
        type: THREE.HalfFloatType,
        ...(samples > 0 ? { samples } : {}),
      });
      const composer = new EffectComposer(this.renderer, rt);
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

      // Display-space GPU enhancement & Color Grading pass (CAS clarity, white balance, shadow lift, 3-way split tone, filmic S-curve, volumetric sun shafts, vibrance, vignette)
      const gradePreset = getColorGradePreset(this.graphics.colorGradePreset);
      const enhanceShader = {
        uniforms: {
          tDiffuse: { value: null },
          uResolution: { value: new THREE.Vector2(rtW, rtH) },
          uSharpen: { value: this.graphics.sharpen },
          uVibrance: { value: this.graphics.vibrance },
          uContrast: { value: this.graphics.contrast },
          uVignette: { value: this.graphics.vignette },
          uGradeIntensity: { value: this.graphics.gradeIntensity },
          uTemperature: { value: this.graphics.temperature },
          uTint: { value: this.graphics.tint },
          uShadowLift: { value: this.graphics.shadowLift },
          uFilmicCurve: { value: gradePreset.filmicCurve },
          uGradeSat: { value: gradePreset.saturation },
          uShadowTint: { value: new THREE.Vector3(...gradePreset.shadowTint) },
          uMidTint: { value: new THREE.Vector3(...gradePreset.midTint) },
          uHighlightTint: { value: new THREE.Vector3(...gradePreset.highlightTint) },
          uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
          uSunRayStrength: { value: 0.0 },
          uSunRayColor: { value: new THREE.Vector3(1.0, 0.88, 0.66) },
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
          uniform float uGradeIntensity;
          uniform float uTemperature;
          uniform float uTint;
          uniform float uShadowLift;
          uniform float uFilmicCurve;
          uniform float uGradeSat;
          uniform vec3 uShadowTint;
          uniform vec3 uMidTint;
          uniform vec3 uHighlightTint;
          uniform vec2 uSunScreenPos;
          uniform float uSunRayStrength;
          uniform vec3 uSunRayColor;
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

            // Resynced Screen-Space Volumetric Sun Shafts (God Rays)
            if (uSunRayStrength > 0.004) {
              vec2 deltaUv = (vUv - uSunScreenPos) * (0.48 / 10.0);
              vec2 rayUv = vUv;
              float rayAccum = 0.0;
              float illumDecay = 1.0;
              for (int i = 0; i < 10; i++) {
                rayUv -= deltaUv;
                vec3 sCol = texture2D(tDiffuse, clamp(rayUv, vec2(0.001), vec2(0.999))).rgb;
                float sLuma = dot(sCol, vec3(0.299, 0.587, 0.114));
                float brightMask = smoothstep(0.66, 0.96, sLuma);
                rayAccum += brightMask * illumDecay;
                illumDecay *= 0.86;
              }
              float sunFalloff = 1.0 - smoothstep(0.15, 0.95, length(vUv - uSunScreenPos));
              col = clamp(col + uSunRayColor * (rayAccum * 0.048 * uSunRayStrength * (0.45 + 0.55 * sunFalloff)), 0.0, 1.0);
            }

            // White-balance Temperature (cool marine blue <-> golden sunlight) & Tint (emerald <-> magenta)
            vec3 wbScale = vec3(
              1.0 + uTemperature * 0.24 + uTint * 0.10,
              1.0 - uTint * 0.16,
              1.0 - uTemperature * 0.24 + uTint * 0.10
            );
            col = clamp(col * wbScale, 0.0, 1.0);

            // Shadow Lift / Blacks Floor (affects deep shadows cleanly without blowing highlights)
            float lumaLift = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float liftWeight = (1.0 - lumaLift) * (1.0 - lumaLift);
            col = clamp(col + vec3(uShadowLift * liftWeight), 0.0, 1.0);

            // Contrast pivot around perceptual mid-grey
            col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

            // Color Grade Stage: Filmic S-curve + 3-way Lift/Gamma/Gain Split-Toning + Grade Saturation
            if (uGradeIntensity > 0.005) {
              vec3 graded = col;
              vec3 sCurve = graded * graded * (3.0 - 2.0 * graded);
              graded = mix(graded, sCurve, clamp(uFilmicCurve, 0.0, 0.85));

              float lumaG = dot(graded, vec3(0.2126, 0.7152, 0.0722));
              float shW = 1.0 - smoothstep(0.06, 0.48, lumaG);
              float hiW = smoothstep(0.46, 0.92, lumaG);
              float midW = max(0.0, 1.0 - shW - hiW);
              vec3 gradeTint = uShadowTint * shW + uMidTint * midW + uHighlightTint * hiW;
              graded = clamp(graded * gradeTint, 0.0, 1.0);

              float gLuma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
              graded = clamp(mix(vec3(gLuma), graded, uGradeSat), 0.0, 1.0);

              col = clamp(mix(col, graded, uGradeIntensity), 0.0, 1.0);
            }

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

      const fxaaPass = new ShaderPass(FXAAShader);
      fxaaPass.uniforms['resolution'].value.set(1 / rtW, 1 / rtH);
      fxaaPass.enabled = this.graphics.antiAliasing !== 'off';
      composer.addPass(fxaaPass);

      this.bloomPass = bloom;
      this.enhancePass = enhancePass;
      this.fxaaPass = fxaaPass;
      this.composer = composer;
      this.applyGraphicsState();
    } catch {
      this.composer = null;
      this.bloomPass = null;
      this.enhancePass = null;
      this.fxaaPass = null;
    }
  }

  private applyQualityPixelRatio(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(this.quality, isTouch, this.preferResyncedAuto);
    const scale = THREE.MathUtils.clamp(this.graphics.renderScale || 1.0, 0.7, 1.35);
    const minRatio = profile.id === 'lowest' ? 0.65 : 0.75;
    this.renderer.setPixelRatio(Math.min(profile.maxPixelRatio, Math.max(minRatio, dpr * scale)));
  }

  private applyGraphicsState(): void {
    if (!this.renderer) return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const profile = getQualityProfile(this.quality, isTouch, this.preferResyncedAuto);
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
    if (this.ocean) {
      this.ocean.setDetailLevel(this.graphics.oceanQuality || 'high');
    }
    if (this.textures) {
      updateProceduralTextureAnisotropy(
        this.textures,
        this.graphics.anisotropy || 8,
        this.hardwareMaxAniso
      );
    }
    if (this.scene) {
      const modeBoost =
        this.graphics.mode === 'resynced'
          ? 1.10
          : this.graphics.mode === 'cinematic'
          ? 1.06
          : this.graphics.mode === 'vivid'
          ? 1.02
          : 0.94;
      this.scene.environmentIntensity = profile.envIntensity * modeBoost;
    }
    if (this.bloomPass) {
      const allowBloom = this.graphics.bloomEnabled && this.graphics.bloomStrength > 0.01;
      this.bloomPass.enabled = allowBloom;
      this.bloomPass.strength = THREE.MathUtils.clamp(this.graphics.bloomStrength, 0, 0.8);
    }
    if (this.fxaaPass) {
      this.fxaaPass.enabled = this.graphics.antiAliasing !== 'off';
    }
    if (this.enhancePass) {
      const gradePreset = getColorGradePreset(this.graphics.colorGradePreset);
      this.enhancePass.uniforms.uSharpen.value = THREE.MathUtils.clamp(this.graphics.sharpen, 0, 1.2);
      this.enhancePass.uniforms.uVibrance.value = THREE.MathUtils.clamp(this.graphics.vibrance, 0.6, 1.6);
      this.enhancePass.uniforms.uContrast.value = THREE.MathUtils.clamp(this.graphics.contrast, 0.8, 1.45);
      this.enhancePass.uniforms.uVignette.value = THREE.MathUtils.clamp(this.graphics.vignette, 0, 0.7);
      this.enhancePass.uniforms.uGradeIntensity.value = THREE.MathUtils.clamp(
        this.graphics.gradeIntensity ?? 0.85,
        0,
        1.25
      );
      this.enhancePass.uniforms.uTemperature.value = THREE.MathUtils.clamp(
        this.graphics.temperature ?? 0,
        -0.5,
        0.5
      );
      this.enhancePass.uniforms.uTint.value = THREE.MathUtils.clamp(this.graphics.tint ?? 0, -0.5, 0.5);
      this.enhancePass.uniforms.uShadowLift.value = THREE.MathUtils.clamp(
        this.graphics.shadowLift ?? 0,
        -0.2,
        0.2
      );
      this.enhancePass.uniforms.uFilmicCurve.value = gradePreset.filmicCurve;
      this.enhancePass.uniforms.uGradeSat.value = gradePreset.saturation;
      (this.enhancePass.uniforms.uShadowTint.value as THREE.Vector3).set(...gradePreset.shadowTint);
      (this.enhancePass.uniforms.uMidTint.value as THREE.Vector3).set(...gradePreset.midTint);
      (this.enhancePass.uniforms.uHighlightTint.value as THREE.Vector3).set(...gradePreset.highlightTint);
    }
    this.applyQualityPixelRatio();
  }

  private initScene(shipId: string, upgrades: UpgradeLevels): void {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x8dc9e6, 0.00048);

    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 1);
    this.camera = new THREE.PerspectiveCamera(w > h ? 60 : 56, w / h, 0.5, 4500);

    if (!this.contextLost && !this.renderer.getContext().isContextLost()) {
      let pmremGenerator: THREE.PMREMGenerator | null = null;
      let envScene: RoomEnvironment | null = null;
      try {
        pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        envScene = new RoomEnvironment();
        this.scene.environment = pmremGenerator.fromScene(envScene, 0.04).texture;
        this.scene.environmentIntensity = 0.98;
      } catch {
        this.scene.environment = null;
      } finally {
        envScene?.dispose();
        pmremGenerator?.dispose();
      }
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextureSet(maxAniso);

    this.skyWeather = new SkyWeatherSystem(this.scene, this.isLowSpec);
    this.windSystem = new WindVisualSystem(this.scene, this.isLowSpec);
    this.vfx = new CombatVfxSystem(this.scene, this.isLowSpec);

    const maxProjectiles = this.isLowSpec ? 112 : 168;
    for (let i = 0; i < maxProjectiles; i++) {
      const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectilePool.push({
        active: false,
        mesh,
        kind: 'broadside',
        fromPlayer: true,
        flaming: false,
        spawnsFireRing: false,
        damage: 0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        gravity: 11.5,
        age: 0,
        maxAge: 5.0,
        aoeRadius: 2.2,
        trailTimer: 0,
      });
    }
    const maxQueuedShots = 96;
    for (let i = 0; i < maxQueuedShots; i++) {
      this.shotQueue.push({
        active: false,
        delay: 0,
        ship: null,
        localMuzzle: new THREE.Vector3(),
        kind: 'broadside',
        fromPlayer: true,
        flaming: false,
        spawnsFireRing: false,
        damage: 0,
        dirX: 0,
        dirY: 0,
        dirZ: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 11.5,
        aoeRadius: 2.2,
        flashScale: 1.3,
        recoilSide: 0,
      });
    }

    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const initProfile = getQualityProfile(this.quality, isTouch, this.preferResyncedAuto);
    const oceanSegs = this.isSoftwareGl ? 64 : initProfile.oceanSegs;
    this.ocean = new OceanSystem(oceanSegs);
    this.ocean.setDetailLevel(this.graphics.oceanQuality || 'high');
    this.ocean.setRegionColors(
      this.currentRegion.oceanDeepHex,
      this.currentRegion.oceanShallowHex,
      this.currentRegion.oceanCrestHex,
      this.currentRegion.oceanClarity,
      this.currentRegion.oceanColdReflect
    );
    this.scene.add(this.ocean.seabedMesh);
    this.scene.add(this.ocean.mesh);

    this.world = buildOpenWorldArchipelago(this.textures, this.isLowSpec, this.currentRegion);
    this.world.group.renderOrder = 1;
    this.scene.add(this.world.group);
    this.ocean.setIslands(this.world.islands, this.currentRegion.spawnX, this.currentRegion.spawnZ);

    const ringGeo = new THREE.CircleGeometry(18.5, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.mortarRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAimActive: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAimActive;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float pulse = 0.84 + 0.16 * sin(uTime * 6.5);
          float outerRing = smoothstep(0.84, 0.91, r) * (1.0 - smoothstep(0.96, 1.0, r));
          float innerRing = smoothstep(0.56, 0.60, r) * (1.0 - smoothstep(0.62, 0.65, r));
          float centerDot = 1.0 - smoothstep(0.03, 0.08, r);
          float crossX = (1.0 - smoothstep(0.012, 0.028, abs(p.y))) * step(0.14, abs(p.x)) * (1.0 - step(0.88, abs(p.x)));
          float crossY = (1.0 - smoothstep(0.012, 0.028, abs(p.x))) * step(0.14, abs(p.y)) * (1.0 - step(0.88, abs(p.y)));
          float crossMask = max(crossX, crossY) * 0.72;
          float fill = (1.0 - smoothstep(0.0, 0.92, r)) * (0.10 + 0.14 * uAimActive) * pulse;
          float a = clamp((outerRing * 0.95 + innerRing * 0.45 + centerDot * 0.85 + crossMask + fill) * (0.38 + 0.62 * uAimActive), 0.0, 0.95);
          vec3 col = mix(vec3(1.0, 0.25, 0.06), vec3(1.0, 0.72, 0.18), clamp(outerRing + centerDot * 0.8, 0.0, 1.0));
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this.mortarRing = new THREE.Mesh(ringGeo, this.mortarRingMat);
    this.mortarRing.visible = false;
    this.mortarRing.renderOrder = 4;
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

    // AC Pirates 3D Broadside Water Aim Arc (procedural GLSL tactical range cone)
    const fanGeo = createFiringArcGeometry(9, 108, Math.PI * 0.18, 28, 6);
    this.broadsideFanMat = createBroadsideArcShaderMaterial(0xd97706, 0xfde047);
    this.broadsideFanMesh = new THREE.Mesh(fanGeo, this.broadsideFanMat);
    this.broadsideFanMesh.renderOrder = 2;
    this.scene.add(this.broadsideFanMesh);

    // Pre-allocated pool of Crimson Enemy Broadside Threat Arcs on water surface
    this.enemyArcGeo = createFiringArcGeometry(10, 122, Math.PI * 0.15, 24, 5);
    this.enemyBroadsideArcs = [];
    for (let i = 0; i < 4; i++) {
      const mat = createBroadsideArcShaderMaterial(0xe11d48, 0xfb923c);
      mat.uniforms.uPulseSpeed.value = 6.2;
      const mesh = new THREE.Mesh(this.enemyArcGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.enemyBroadsideArcs.push({ mesh, mat });
    }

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

    // Pooled Incoming Enemy Mortar Landing Danger Rings on water (supports 5-6 consecutive shells)
    this.enemyMortarWarnGeo = new THREE.RingGeometry(8.5, 11.2, 28);
    this.enemyMortarWarnGeo.rotateX(-Math.PI / 2);
    this.enemyMortarWarnMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(this.enemyMortarWarnGeo, this.enemyMortarWarnMat);
      m.visible = false;
      m.renderOrder = 3;
      this.scene.add(m);
      this.enemyMortarWarnPool.push(m);
    }

    // Pooled Burning Oil & Fire Sea Rings (Storm Fortress Fire Mortars — 10s persistent hazard)
    this.burningSeaGeo = new THREE.PlaneGeometry(1, 1);
    this.burningSeaGeo.rotateX(-Math.PI / 2);
    this.burningSeaZones = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uFade: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uFade;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float r = length(p);
            if (r > 1.0) discard;
            float ang = atan(p.y, p.x);
            float swirl = sin(ang * 5.0 - uTime * 3.8 + r * 6.5) * 0.14
                        + sin(ang * 9.0 + uTime * 5.4 - r * 9.0) * 0.08;
            float flameDist = r + swirl;
            float fireRing = smoothstep(0.46, 0.72, flameDist) * (1.0 - smoothstep(0.84, 1.0, flameDist));
            float innerHeat = (1.0 - smoothstep(0.0, 0.76, r)) * (0.42 + 0.25 * sin(uTime * 7.2 + r * 8.0));
            float coreFlame = smoothstep(0.60, 0.78, flameDist) * (1.0 - smoothstep(0.78, 0.94, flameDist));
            float intensity = clamp(fireRing * 1.15 + innerHeat * 0.65, 0.0, 1.0) * uFade;
            vec3 oilAmber = vec3(0.82, 0.18, 0.03);
            vec3 fireOrange = vec3(1.0, 0.45, 0.06);
            vec3 whiteHot = vec3(1.0, 0.85, 0.34);
            vec3 col = mix(oilAmber, fireOrange, clamp(fireRing + innerHeat * 0.5, 0.0, 1.0));
            col = mix(col, whiteHot, clamp(coreFlame * 0.85, 0.0, 1.0));
            gl_FragColor = vec4(col, intensity * 0.92);
          }
        `,
      });
      const mesh = new THREE.Mesh(this.burningSeaGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      this.burningSeaZones.push({
        active: false,
        x: 0,
        z: 0,
        radius: 13.5,
        timer: 0,
        maxDuration: 10.0,
        vfxTimer: 0,
        dmgTimer: 0,
        mesh,
        mat,
      });
    }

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

    this.seaHazards = new SeaHazardsSystem(this.isLowSpec);
    this.scene.add(this.seaHazards.group);

    this.portCities = new PortCitiesSystem(this.scene, this.isLowSpec);
    this.fortCapture = new FortCaptureSystem(this.scene, this.capturedFortIds);
    this.shipwrecks = new ShipwreckSalvageSystem(this.scene);
    this.scene.add(this.grappleLinesGroup);

    this.spawnPlayerShip(shipId, upgrades, true);
    this.seaHazards.seedInitial(this.playerShip.x, this.playerShip.z);
    this.syncAlliedFleet(this.ownedFleetIds);
    this.spawnWave(1);
    this.spawnCornerLegendaries();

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
      heavyMaxAmmo: base.heavyMaxAmmo,
      heavyBurnDuration: base.heavyBurnDuration,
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

  public spawnPlayerShip(
    shipId: string,
    upgrades: UpgradeLevels,
    resetPos = false,
    customOverride?: ShipCustomization
  ): void {
    const prevX = this.playerShip && !resetPos ? this.playerShip.x : this.currentRegion.spawnX;
    const prevZ = this.playerShip && !resetPos ? this.playerShip.z : this.currentRegion.spawnZ;
    const prevHeading = this.playerShip && !resetPos ? this.playerShip.heading : 0;

    if (this.playerShip) {
      if (this.deckCrew) {
        this.playerShip.model.root.remove(this.deckCrew.group);
        this.deckCrew.dispose();
        this.deckCrew = null;
      }
      this.disposeShipModel(this.playerShip);
    }

    this.currentUpgrades = { ...upgrades };
    if (customOverride) {
      this.currentCustomization = normalizeCustomization(customOverride);
    }
    this.crewBonuses = computeCrewBonuses(shipId, this.captainId, this.assignedCrew);
    this.currentShipAbility = getShipAbility(shipId);
    this.abilityActiveTimer = 0;
    this.abilityCd = 0;
    this.serialVolleyRemaining = 0;
    this.serialVolleyTimer = 0;

    const spec = getShipById(shipId);
    this.audio.setShipAudioClass(resolveShipAudioClass(spec));
    const stats = this.computeEffectivePlayerStats(spec, upgrades);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const model = buildCompositeShip(spec, this.textures, maxAniso, {
      isPlayer: true,
      armorLevel: upgrades.hull,
      heavyLevel: upgrades.heavy,
      isLowSpec: this.isLowSpec,
      customization: this.currentCustomization,
    });
    this.heavyAmmo = stats.heavyMaxAmmo;

    this.deckCrew = new DeckCrewSystem(spec, this.isLowSpec);
    model.root.add(this.deckCrew.group);

    model.root.position.set(prevX, 0, prevZ);
    model.root.rotation.y = prevHeading;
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
      fireTimer: 0,
      grapeTimer: 0,
      weakPointTimer: 0,
      slowTimer: 0,
      chargingAttack: null,
      isPlayer: true,
      isBoss: false,
      isHostile: false,
      patrolHeading: 0,
      aiStateTimer: 0,
      aiCircleDir: 1,
      aiMode: 'patrol',
      aiFlankTimer: 0,
      telegraphSparkTimer: 0,
      sinking: false,
      sinkProgress: 0,
      sinkDuration: 4.6,
      sinkPitchDir: 1,
      sinkRollDir: 1,
      sinkStartPitch: 0,
      sinkStartRoll: 0,
      wreckSpawned: false,
      bankAngle: 0,
      heelAngle: 0,
      sailDeploy: this.sailLevel === 2 ? 1.0 : this.sailLevel === 1 ? 0.54 : 0.0,
      sailDamage: 0,
      scorchIntensity: 0,
      scorchCursor: 0,
      damagedSideBias: 0,
      mastBroken: false,
      mastBreakProgress: 0,
      damageVfxTimer: 0,
      recoilRoll: 0,
      recoilRollVel: 0,
      recoilPitch: 0,
      recoilPitchVel: 0,
    };

    if (resetPos) {
      this.currentCamPos.set(
        prevX + Math.sin(this.camYawOffset) * 44,
        30,
        prevZ + Math.cos(this.camYawOffset) * 44
      );
      this.currentLookAt.set(prevX, 3.2, prevZ);
    }
    this.enemies.forEach((e) => {
      e.isHostile = false;
      e.chargingAttack = null;
      e.aiMode = 'patrol';
      if (e.legendaryId && e.legendaryState === 'combat') {
        e.legendaryState = 'returning';
      }
      if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
      if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
    });

    // Clear previous ship's Legendary battle audio/cutscene loop & re-arm for the newly selected active ship
    this.bossMusic.stopImmediate();
    this.cutsceneState = null;
    this.foghornWasNearBoss = false;
    this.foghornCooldown = 0;
    this.warDrumTimer = 0;
    if (!this.shipyardMode && !this.portModalOpen) {
      this.syncLegendaryAudioAndCutscene(0, true);
    }
    this.emitHudSnapshot();
  }

  public repairPlayerShip(): void {
    if (!this.playerShip) return;
    this.applyShipHeal(this.playerShip, this.playerShip.maxHp, true);
    this.heavyAmmo = this.playerShip.stats.heavyMaxAmmo;
    this.enemies.forEach((e) => {
      e.isHostile = false;
      e.chargingAttack = null;
      e.aiMode = 'patrol';
      if (e.legendaryId && e.legendaryState === 'combat') {
        e.legendaryState = 'returning';
      }
      if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
      if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
    });
    this.showBanner('Gemi onarıldı, cephane yenilendi, yelkenler fora!');
  }

  private applyShipHeal(ship: ActiveShip, healAmount: number, fullRepair = false): void {
    if (fullRepair) {
      ship.hp = ship.maxHp;
      ship.sinking = false;
      ship.sinkProgress = 0;
      ship.wreckSpawned = false;
      ship.sailDamage = 0;
      ship.scorchIntensity = 0;
      ship.scorchCursor = 0;
      ship.damagedSideBias = 0;
      ship.mastBroken = false;
      ship.mastBreakProgress = 0;
      ship.model.hullUniforms.uDamageLevel.value = 0;
      ship.model.hullUniforms.uScorchIntensity.value = 0;
      ship.model.hullUniforms.uScorchZones.value.forEach((v) => v.set(0, 0, 0, 0));
      ship.model.clothUniforms.uDamageTear.value = 0;
      if (ship.model.brokenMastGroup) {
        ship.model.brokenMastGroup.rotation.set(0, 0, 0);
      }
      return;
    }

    const prevHp = ship.hp;
    ship.hp = Math.min(ship.maxHp, ship.hp + healAmount);
    const fracHealed = Math.max(0, (ship.hp - prevHp) / Math.max(1, ship.maxHp));
    if (fracHealed > 0) {
      ship.sailDamage = Math.max(0, ship.sailDamage - fracHealed * 1.15);
      ship.model.hullUniforms.uScorchZones.value.forEach((v) => {
        v.w = Math.max(0, v.w - fracHealed * 1.35);
      });
    }
    if (ship.hp >= ship.maxHp * 0.15) {
      ship.mastBroken = false;
    }
    if (ship.hp >= ship.maxHp * 0.995) {
      ship.sailDamage = 0;
      ship.scorchIntensity = 0;
      ship.damagedSideBias = 0;
      ship.model.hullUniforms.uScorchZones.value.forEach((v) => v.set(0, 0, 0, 0));
    }
  }

  private getDamageSpeedMult(ship: ActiveShip): number {
    const hpRatio = ship.hp / Math.max(1, ship.maxHp);
    const hullPenalty = hpRatio < 0.4 ? 0.8 : 1.0; // -20% speed below 40% HP
    const sailPenalty = 1.0 - THREE.MathUtils.clamp(ship.sailDamage, 0, 1) * 0.42;
    return hullPenalty * sailPenalty;
  }

  private getDamageReloadMult(ship: ActiveShip): number {
    const hpRatio = ship.hp / Math.max(1, ship.maxHp);
    // Reload speed drops 20% below 40% HP -> reload time = 1 / 0.80 = 1.25x
    return hpRatio < 0.4 ? 1.25 : 1.0;
  }

  private disposeShipModel(ship: ActiveShip): void {
    if (ship.fogMesh) {
      this.scene.remove(ship.fogMesh);
      ship.fogMat?.dispose();
      ship.fogMesh = null;
      ship.fogMat = null;
    }
    this.scene.remove(ship.model.root);
    ship.model.disposables.geometries.forEach((g) => g.dispose());
    ship.model.disposables.materials.forEach((m) => m.dispose());
    ship.model.disposables.textures.forEach((t) => t.dispose());
  }

  private buildEmergencyBlackGoldGalleonModel(spec: ShipSpec): BuiltShipModel {
    const root = new THREE.Group();
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const L = Math.max(24, spec.hullLength || 26);
    const W = Math.max(6.8, spec.hullWidth || 7.2);
    const H = Math.max(4.0, spec.hullHeight || 4.3);

    const blackOakMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x121216, roughness: 0.78, metalness: 0.14 })
    );
    const goldTrimMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.36, metalness: 0.78 })
    );
    const crimsonSailMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        emissive: 0x2a0606,
        emissiveIntensity: 0.25,
        roughness: 0.75,
        side: THREE.DoubleSide,
      })
    );
    const mastMat = regMat(
      new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.85, metalness: 0.08 })
    );
    const lanternMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xd97706,
        emissiveIntensity: 2.8,
        roughness: 0.3,
      })
    );

    const hull = new THREE.Mesh(regGeo(new THREE.BoxGeometry(W, H, L * 0.82)), blackOakMat);
    hull.position.set(0, H * 0.35, 0);
    hull.frustumCulled = false;
    root.add(hull);

    const bow = new THREE.Mesh(regGeo(new THREE.ConeGeometry(W * 0.5, L * 0.28, 4)), blackOakMat);
    bow.rotation.x = -Math.PI * 0.5;
    bow.rotation.y = Math.PI * 0.25;
    bow.position.set(0, H * 0.38, -L * 0.52);
    bow.frustumCulled = false;
    root.add(bow);

    const poopDeck = new THREE.Mesh(regGeo(new THREE.BoxGeometry(W * 0.94, H * 0.62, L * 0.28)), blackOakMat);
    poopDeck.position.set(0, H * 0.92, L * 0.27);
    poopDeck.frustumCulled = false;
    root.add(poopDeck);

    const trimStripe = new THREE.Mesh(regGeo(new THREE.BoxGeometry(W * 1.03, H * 0.14, L * 0.84)), goldTrimMat);
    trimStripe.position.set(0, H * 0.64, 0);
    trimStripe.frustumCulled = false;
    root.add(trimStripe);

    const ram = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.85, 5.4, 6)), goldTrimMat);
    ram.rotation.x = -Math.PI * 0.5;
    ram.position.set(0, H * 0.28, -L * 0.65);
    ram.frustumCulled = false;
    root.add(ram);

    const sternLantern = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.1, 1.3, 1.1)), lanternMat);
    sternLantern.position.set(0, H * 1.35, L * 0.42);
    sternLantern.frustumCulled = false;
    root.add(sternLantern);

    const sails: BuiltShipModel['sails'] = [];
    const mastZ = [-L * 0.26, 0, L * 0.24];
    const mastH = [18, 22, 16];
    let flagMesh!: THREE.Mesh;

    for (let m = 0; m < mastZ.length; m++) {
      const mast = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.28, 0.44, mastH[m], 8)), mastMat);
      mast.position.set(0, H * 0.7 + mastH[m] * 0.5, mastZ[m]);
      mast.frustumCulled = false;
      root.add(mast);

      const yardW = W * (m === 1 ? 1.55 : 1.25);
      const sailH = mastH[m] * 0.46;
      const sail = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(yardW, sailH)), crimsonSailMat);
      sail.position.set(0, H * 0.7 + mastH[m] * 0.55, mastZ[m] - 0.35);
      sail.frustumCulled = false;
      root.add(sail);
      sails.push({ mesh: sail, baseScaleY: 1, baseZ: sail.position.z });

      if (m === 1) {
        flagMesh = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(3.2, 1.7)), crimsonSailMat);
        flagMesh.position.set(1.6, H * 0.7 + mastH[m] + 0.5, mastZ[m]);
        flagMesh.frustumCulled = false;
        root.add(flagMesh);
      }
    }

    const halfW = W * 0.54;
    const portMuzzles = [-L * 0.2, 0, L * 0.2].map((z) => new THREE.Vector3(-halfW, H * 0.58, z));
    const starboardMuzzles = [-L * 0.2, 0, L * 0.2].map((z) => new THREE.Vector3(halfW, H * 0.58, z));

    return {
      root,
      sails,
      flagMesh,
      clothUniforms: {
        uTime: { value: 0 },
        uWindStrength: { value: 0.6 },
        uShipSpeedRatio: { value: 0 },
        uSailDeploy: { value: 1 },
        uLocalWind: { value: new THREE.Vector2(0, -1) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
        uSunIntensity: { value: 1 },
        uDamageTear: { value: 0 },
      },
      hullUniforms: {
        uDamageLevel: { value: 0 },
        uScorchIntensity: { value: 0 },
        uScorchZones: {
          value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()],
        },
      },
      brokenMastGroup: null,
      brokenMastPivotLocal: new THREE.Vector3(0, H * 0.8, 0),
      lanternMats: [lanternMat],
      lanternLight: null,
      portMuzzles,
      starboardMuzzles,
      bowMuzzles: [new THREE.Vector3(0, H * 0.6, -L * 0.45)],
      sternMuzzles: [new THREE.Vector3(0, H * 0.7, L * 0.42)],
      swivelMuzzles: [new THREE.Vector3(-halfW, H * 0.9, 0), new THREE.Vector3(halfW, H * 0.9, 0)],
      mortarMuzzle: new THREE.Vector3(0, H * 1.1, 0),
      mortarMuzzles: [new THREE.Vector3(0, H * 1.1, 0)],
      portTelegraphMesh: null,
      starboardTelegraphMesh: null,
      portTelegraphMat: null,
      starboardTelegraphMat: null,
      applyCustomization: () => {},
      disposables: { geometries, materials, textures },
    };
  }

  private countModelMeshes(model: BuiltShipModel | null | undefined): number {
    if (!model || !model.root) return 0;
    let count = 0;
    model.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) count++;
    });
    return count;
  }

  private buildLegendaryModelWithFallback(
    spec: ShipSpec,
    def: LegendaryShipDef,
    maxAniso: number
  ): { model: BuiltShipModel; scale: number; usedFallback: boolean } {
    try {
      const model = buildCompositeShip(spec, this.textures, maxAniso, {
        isPlayer: false,
        armorLevel: 5,
        isLowSpec: this.isLowSpec,
      });
      if (this.countModelMeshes(model) > 0) {
        const rawScale = Number(def.scale);
        const safeScale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1.5;
        return { model, scale: safeScale, usedFallback: false };
      }
      console.warn(`[LegendaryFallback] Empty mesh hierarchy for ${spec.id}, using 1.5x heavy galleon fallback.`);
    } catch (err) {
      console.warn(`[LegendaryFallback] Failed to build ${spec.id}, using 1.5x heavy galleon fallback:`, err);
    }

    const baseGalleon = getShipById('galleon_spanish');
    const fallbackSpec: ShipSpec = {
      ...baseGalleon,
      name: spec.name,
      hullColor: 0x111216,
      trimColor: 0xd99b26,
      sailColor: 0x7f1d1d,
      emblemColor: 0xdc2626,
      emblemSymbol: 'skull',
      hasRam: true,
      hasLanterns: true,
    };

    try {
      const fallbackModel = buildCompositeShip(fallbackSpec, this.textures, maxAniso, {
        isPlayer: false,
        armorLevel: 5,
        isLowSpec: this.isLowSpec,
        customization: {
          hullStyle: 'black_crimson',
          sailColor: 'crimson',
          sailEmblem: 'skull',
          figurehead: 'dragon',
        },
      });
      if (this.countModelMeshes(fallbackModel) > 0) {
        return { model: fallbackModel, scale: 1.5, usedFallback: true };
      }
    } catch (fallbackErr) {
      console.warn(`[LegendaryFallback] Galleon composite fallback failed for ${spec.id}, using emergency hull:`, fallbackErr);
    }

    return {
      model: this.buildEmergencyBlackGoldGalleonModel(fallbackSpec),
      scale: 1.5,
      usedFallback: true,
    };
  }

  private findSafeLegendaryCorner(cx: number, cz: number, offset = 0): [number, number] {
    const baseX = cx + offset;
    const baseZ = cz;
    if (!this.isInsideIsland(baseX, baseZ, 52) && Math.hypot(baseX, baseZ) >= 7000) {
      return [baseX, baseZ];
    }
    for (let r = 40; r <= 240; r += 40) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const tx = baseX + Math.cos(ang) * r;
        const tz = baseZ + Math.sin(ang) * r;
        if (!this.isInsideIsland(tx, tz, 52) && Math.hypot(tx, tz) >= 7000) return [tx, tz];
      }
    }
    return [baseX, baseZ];
  }

  private spawnSingleLegendary(def: LegendaryShipDef): void {
    const alreadyExists = this.enemies.some((e) => !e.sinking && e.legendaryId === def.id);
    if (alreadyExists) return;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    def.shipIds.forEach((shipId, idx) => {
      const spec = getShipById(shipId);
      const offset = def.shipIds.length > 1 ? (idx === 0 ? -52 : 52) : 0;
      const [sx, sz] = this.findSafeLegendaryCorner(def.cornerX, def.cornerZ, offset);
      const baseUpgrades: UpgradeLevels = { hull: 4, broadside: 4, heavy: 4, mortar: 4, sails: 3 };
      const stats = computeShipStats(spec, baseUpgrades);
      const bossHp = Math.round(stats.maxHp * def.hpMult);

      const { model, scale: safeScale } = this.buildLegendaryModelWithFallback(spec, def, maxAniso);
      model.root.scale.setScalar(safeScale);
      model.root.visible = true;
      model.root.frustumCulled = false;
      model.root.traverse((obj) => {
        obj.frustumCulled = false;
      });

        // Distinct lantern glow per legendary archetype
        model.lanternMats.forEach((lm) => {
          if (def.archetype === 'hms_prince') {
            lm.color.setHex(0x6ee7b7);
            lm.emissive.setHex(0x10b981);
            lm.emissiveIntensity = 3.2;
          } else if (def.archetype === 'dama_negra') {
            lm.color.setHex(0xfde68a);
            lm.emissive.setHex(0xd97706);
            lm.emissiveIntensity = 2.6;
          } else if (def.archetype === 'impoluto' || def.archetype === 'devils_due') {
            lm.color.setHex(0xff7b54);
            lm.emissive.setHex(0xe11d48);
            lm.emissiveIntensity = 3.0;
          } else if (def.archetype === 'emperor') {
            lm.color.setHex(0x93c5fd);
            lm.emissive.setHex(0x2563eb);
            lm.emissiveIntensity = 3.2;
          } else {
            lm.color.setHex(0xffb703);
            lm.emissive.setHex(0xf97316);
            lm.emissiveIntensity = 2.6;
          }
        });

        // Attach 4 glowing red powder-barrel weak points on hull sides (hidden until damaged)
        const powderBarrels: { mesh: THREE.Group; active: boolean; side: number; localZ: number; localY: number }[] = [];
        const halfW = spec.hullWidth * 0.56;
        const barrelConfigs = [
          { side: -1, z: -spec.hullLength * 0.14, y: spec.hullHeight * 0.44 },
          { side: -1, z: spec.hullLength * 0.16, y: spec.hullHeight * 0.44 },
          { side: 1, z: -spec.hullLength * 0.14, y: spec.hullHeight * 0.44 },
          { side: 1, z: spec.hullLength * 0.16, y: spec.hullHeight * 0.44 },
        ];
        for (const cfg of barrelConfigs) {
          const grp = new THREE.Group();
          const body = new THREE.Mesh(this.barrelGeo, this.barrelMat);
          const bandTop = new THREE.Mesh(this.barrelBandGeo, this.barrelBandMat);
          bandTop.position.y = 0.28;
          const bandBot = new THREE.Mesh(this.barrelBandGeo, this.barrelBandMat);
          bandBot.position.y = -0.28;
          grp.add(body, bandTop, bandBot);
          grp.position.set(cfg.side * halfW, cfg.y, cfg.z);
          grp.rotation.z = Math.PI * 0.5;
          grp.visible = false;
          model.root.add(grp);
          powderBarrels.push({
            mesh: grp,
            active: false,
            side: cfg.side,
            localZ: cfg.z,
            localY: cfg.y,
          });
        }

        // HMS Prince billowing 3D fog shroud around the ship
        let fogMesh: THREE.Mesh | null = null;
        let fogMat: THREE.MeshBasicMaterial | null = null;
        if (def.archetype === 'hms_prince') {
          fogMat = new THREE.MeshBasicMaterial({
            color: 0xb7cfc8,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          fogMesh = new THREE.Mesh(this.fogBankGeo, fogMat);
          fogMesh.scale.set(58, 28, 58);
          fogMesh.position.set(sx, 10, sz);
          fogMesh.visible = false;
          this.scene.add(fogMesh);
        }

        const heading = Math.atan2(sx, sz);
        const initWaveY = sampleGerstnerWave(sx, sz, 0, this.currentRegion.oceanWaveBoost).height;
        const safeInitY = Math.max(0.05, Number.isFinite(initWaveY) ? initWaveY : 0.05);
        model.root.position.set(sx, safeInitY, sz);
        model.root.rotation.order = 'YXZ';
        model.root.rotation.y = heading;
        if (model.root.parent !== this.scene) {
          this.scene.add(model.root);
        }
        this.enemies.push({
          id: this.nextEntityId++,
          spec: def.shipIds.length > 1 ? { ...spec, name: spec.name } : { ...spec, name: def.name },
          stats,
          model,
          x: sx,
          z: sz,
          heading,
          speed: 0,
          hp: bossHp,
          maxHp: bossHp,
          broadsideTimer: 2.0 + Math.random() * 1.5,
          heavyTimer: 3.5 + Math.random() * 2.0,
          mortarTimer: def.archetype === 'hms_prince' ? 2.5 : 6.0,
          chainTimer: 0,
          fireTimer: 0,
          grapeTimer: 0,
          weakPointTimer: 0,
          slowTimer: 0,
          chargingAttack: null,
          isPlayer: false,
          isAlly: false,
          isBoss: true,
          bossSubtitle: def.subtitle,
          bossTheme: def.theme,
          isHostile: false,
          patrolHeading: heading,
          aiStateTimer: 4 + Math.random() * 3,
          aiCircleDir: idx === 0 ? 1 : -1,
          aiMode: 'patrol',
          aiFlankTimer: 4,
          telegraphSparkTimer: 0,
          sinking: false,
          sinkProgress: 0,
          sinkDuration: 6.2,
          sinkPitchDir: 1,
          sinkRollDir: 1,
          sinkStartPitch: 0,
          sinkStartRoll: 0,
          wreckSpawned: false,
          bankAngle: 0,
          heelAngle: 0,
          sailDeploy: 0.08,
          sailDamage: 0,
          scorchIntensity: 0,
          scorchCursor: 0,
          damagedSideBias: 0,
          mastBroken: false,
          mastBreakProgress: 0,
          damageVfxTimer: 0,
          recoilRoll: 0,
          recoilRollVel: 0,
          recoilPitch: 0,
          recoilPitchVel: 0,
          legendaryId: def.id,
          legendaryArchetype: def.archetype,
          legendaryScale: safeScale,
          homeX: sx,
          homeZ: sz,
          homeHeading: heading,
          legendaryState: 'idle',
          enraged: false,
          flamingShots: false,
          fogBankTimer: def.archetype === 'hms_prince' ? 3.5 : 0,
          fogBankActive: false,
          fogMesh,
          fogMat,
          powderBarrels,
          hitsSinceBarrel: 0,
          ricochetWarnTimer: 0,
          bossPhase:
            def.archetype === 'dama_negra'
              ? 'dama_standoff'
              : def.archetype === 'impoluto'
              ? 'impoluto_widen'
              : def.archetype === 'hms_prince'
              ? 'prince_ambush_emerge'
              : def.archetype === 'storm_fortress'
              ? 'fortress_broadside'
              : def.archetype === 'devils_due'
              ? 'devils_orbit'
              : def.archetype === 'emperor'
              ? 'emperor_broadside'
              : 'twins_pincer',
          bossPhaseTimer: def.archetype === 'hms_prince' ? 3.8 : 2.5,
          bossStealthAlpha: 1.0,
          bossStealthInit: false,
          enrageFireTimer: 0,
        });
      });
  }

  private spawnCornerLegendaries(): void {
    for (const def of LEGENDARY_SHIPS) {
      if (this.defeatedLegendaryIds.has(def.id) || this.legendaryRespawnTimers.has(def.id)) continue;
      this.spawnSingleLegendary(def);
    }
  }

  private ensureNearbyLegendariesSpawned(dt: number): void {
    const p = this.playerShip;
    if (!p) return;

    for (let i = 0; i < LEGENDARY_SHIPS.length; i++) {
      const def = LEGENDARY_SHIPS[i];
      const distToCorner = Math.hypot(p.x - def.cornerX, p.z - def.cornerZ);
      const respawnState = this.legendaryRespawnTimers.get(def.id);

      if (respawnState) {
        respawnState.timer -= dt;
        if (distToCorner > 1750) {
          respawnState.leftZone = true;
        }
        if (respawnState.timer <= 0 || (respawnState.leftZone && distToCorner <= 1500)) {
          this.legendaryRespawnTimers.delete(def.id);
          this.defeatedLegendaryIds.delete(def.id);
          this.introducedLegendaryIds.delete(def.id);
          for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
            if (this.enemies[ei].legendaryId === def.id) {
              this.disposeShipModel(this.enemies[ei]);
              this.enemies.splice(ei, 1);
            }
          }
          this.spawnSingleLegendary(def);
          if (distToCorner <= 1700) {
            this.showBanner(`${def.name} tam canla yeniden doğdu!`);
          }
        }
        continue;
      }

      // Guaranteed 3D spawn when player is within 1500m of any legendary zone
      if (distToCorner <= 1500) {
        let hasActiveOrSinking = false;
        for (let ei = 0; ei < this.enemies.length; ei++) {
          const en = this.enemies[ei];
          if (en.legendaryId === def.id) {
            hasActiveOrSinking = true;
            if (!en.sinking) {
              if (en.model.root.parent !== this.scene) {
                this.scene.add(en.model.root);
              }
              en.model.root.visible = true;
              en.model.root.frustumCulled = false;
            }
          }
        }
        if (!hasActiveOrSinking) {
          this.defeatedLegendaryIds.delete(def.id);
          this.spawnSingleLegendary(def);
        }
      }
    }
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
      fireTimer: 0,
      grapeTimer: 0,
      weakPointTimer: 0,
      slowTimer: 0,
      chargingAttack: null,
      isPlayer: false,
      isBoss,
      isHostile: false,
      patrolHeading: spawnHeading,
      aiStateTimer: 3 + Math.random() * 5,
      aiCircleDir: Math.random() < 0.5 ? 1 : -1,
      aiMode: 'patrol',
      aiFlankTimer: 4 + Math.random() * 5,
      telegraphSparkTimer: 0,
      sinking: false,
      sinkProgress: 0,
      sinkDuration: 4.6,
      sinkPitchDir: 1,
      sinkRollDir: 1,
      sinkStartPitch: 0,
      sinkStartRoll: 0,
      wreckSpawned: false,
      bankAngle: 0,
      heelAngle: 0,
      sailDeploy: 0.56,
      sailDamage: 0,
      scorchIntensity: 0,
      scorchCursor: 0,
      damagedSideBias: 0,
      mastBroken: false,
      mastBreakProgress: 0,
      damageVfxTimer: 0,
      recoilRoll: 0,
      recoilRollVel: 0,
      recoilPitch: 0,
      recoilPitchVel: 0,
    });
  }

  private spawnWaveShip(
    baseSpec: ShipSpec,
    isBoss: boolean,
    x: number,
    z: number,
    heading: number,
    hpScale: number,
    bossProfile?: WaveBossProfile | null
  ): void {
    const spec: ShipSpec = bossProfile
      ? {
          ...baseSpec,
          name: bossProfile.name,
          hullColor: bossProfile.hullColor,
          trimColor: bossProfile.trimColor,
          sailColor: bossProfile.sailColor,
          emblemColor: bossProfile.emblemColor,
          emblemSymbol: bossProfile.emblemSymbol,
        }
      : baseSpec;

    const baseUpgrades: UpgradeLevels = { hull: 1, broadside: 1, heavy: 1, mortar: 1, sails: 1 };
    const stats = computeShipStats(spec, baseUpgrades);
    const enemyHp = Math.round(stats.maxHp * (isBoss ? 1.45 : 0.65) * hpScale);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const model = buildCompositeShip(spec, this.textures, maxAniso, {
      isPlayer: false,
      armorLevel: isBoss ? 4 : 1,
      isLowSpec: this.isLowSpec,
    });

    if (isBoss && bossProfile) {
      model.root.scale.setScalar(bossProfile.scale);
      if (bossProfile.theme === 'ghost_green') {
        model.lanternMats.forEach((lm) => {
          lm.color.setHex(0x6ee7b7);
          lm.emissive.setHex(0x10b981);
          lm.emissiveIntensity = 3.2;
        });
      }
    }

    this.scene.add(model.root);
    this.enemies.push({
      id: this.nextEntityId++,
      spec,
      stats,
      model,
      x,
      z,
      heading,
      speed: stats.maxSpeed * 0.45,
      hp: enemyHp,
      maxHp: enemyHp,
      broadsideTimer: 2.2 + Math.random() * 2.2,
      heavyTimer: 4 + Math.random() * 3,
      mortarTimer: isBoss ? 4.5 : 6 + Math.random() * 4,
      chainTimer: 0,
      fireTimer: 0,
      grapeTimer: 0,
      weakPointTimer: 0,
      slowTimer: 0,
      chargingAttack: null,
      isPlayer: false,
      isAlly: false,
      isBoss,
      bossSubtitle: bossProfile?.subtitle,
      bossTheme: bossProfile?.theme,
      isHostile: true, // Wave ships actively hunt the player & allies
      patrolHeading: heading,
      aiStateTimer: 3 + Math.random() * 4,
      aiCircleDir: Math.random() < 0.5 ? 1 : -1,
      aiMode: 'approach',
      aiFlankTimer: 4 + Math.random() * 4,
      telegraphSparkTimer: 0,
      sinking: false,
      sinkProgress: 0,
      sinkDuration: 4.6,
      sinkPitchDir: 1,
      sinkRollDir: 1,
      sinkStartPitch: 0,
      sinkStartRoll: 0,
      wreckSpawned: false,
      bankAngle: 0,
      heelAngle: 0,
      sailDeploy: 0.72,
      sailDamage: 0,
      scorchIntensity: 0,
      scorchCursor: 0,
      damagedSideBias: 0,
      mastBroken: false,
      mastBreakProgress: 0,
      damageVfxTimer: 0,
      recoilRoll: 0,
      recoilRollVel: 0,
      recoilPitch: 0,
      recoilPitchVel: 0,
    });
  }

  private spawnWave(waveNum: number): void {
    // Cleanup any residual sinking wrecks before spawning the new wave for 60 FPS mobile performance
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].sinking) {
        this.disposeShipModel(this.enemies[i]);
        this.enemies.splice(i, 1);
      }
    }

    this.currentWave = waveNum;
    if (waveNum > this.bestWave) {
      this.bestWave = waveNum;
    }
    this.callbacks.onWaveAdvance?.(this.currentWave, this.bestWave);

    const bp = buildWaveBlueprint(waveNum, this.isLowSpec);
    this.waveTitle = bp.title;
    this.waveBannerTimer = 4.4;
    this.waveIntermissionTimer = 0;

    if (bp.forceNight) {
      this.timeOfDay = 0.04;
      this.showBanner(`${bp.title} — Gece Savaşı!`);
    } else {
      this.showBanner(bp.title);
    }
    if (bp.forceStorm) {
      this.weather = 'storm';
    }

    this.audio.playWaveHorn(bp.isBossWave);

    const pickSpawnPos = (baseAng: number, dist: number): [number, number] => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const ang = baseAng + attempt * 0.25;
        const sx = this.playerShip.x + Math.cos(ang) * dist;
        const sz = this.playerShip.z + Math.sin(ang) * dist;
        if (!this.isInsideIsland(sx, sz, 32)) return [sx, sz];
      }
      return [
        this.playerShip.x + Math.cos(baseAng) * dist,
        this.playerShip.z + Math.sin(baseAng) * dist,
      ];
    };

    if (bp.boss) {
      const bSpec = getShipById(bp.boss.baseShipId);
      const [bx, bz] = pickSpawnPos(this.playerShip.heading - Math.PI / 2, 165);
      const bHeading = Math.atan2(bx - this.playerShip.x, bz - this.playerShip.z);
      this.spawnWaveShip(bSpec, true, bx, bz, bHeading, bp.hpScale, bp.boss);
      if (this.activeQuest.id !== 'destroy_boss') {
        this.activeQuest = getSideQuestDef('destroy_boss');
        this.activeQuestProgress = 0;
        this.callbacks.onQuestProgress?.(this.activeQuest.id, 0);
      }
    }

    bp.escortShipIds.forEach((sId, idx) => {
      const spec = getShipById(sId);
      const ang = this.playerShip.heading - Math.PI / 2 + (idx - (bp.escortShipIds.length - 1) * 0.5) * 0.65;
      const dist = bp.isBossWave ? 190 + idx * 24 : 138 + idx * 26;
      const [sx, sz] = pickSpawnPos(ang, dist);
      const h = Math.atan2(sx - this.playerShip.x, sz - this.playerShip.z);
      this.spawnWaveShip(spec, false, sx, sz, h, bp.hpScale, null);
    });
  }

  private countActiveWaveEnemies(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.sinking && !e.legendaryId && !e.isLegendaryEscort) {
        count++;
      }
    }
    return count;
  }

  private spawnStormFortressEscorts(boss: ActiveShip): void {
    const escortConfigs = [
      {
        baseId: 'legendary_royal_sovereign',
        name: 'Argonaut',
        hullColor: 0x101726,
        trimColor: 0xdc2626,
        sailColor: 0x14171f,
        emblemColor: 0xf8fafc,
        sideSign: -1,
      },
      {
        baseId: 'legendary_hms_fearless',
        name: 'Sceptre',
        hullColor: 0x141218,
        trimColor: 0xb91c1c,
        sailColor: 0x16141a,
        emblemColor: 0xfca5a5,
        sideSign: 1,
      },
    ];

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const rightX = Math.cos(boss.heading);
    const rightZ = -Math.sin(boss.heading);
    const fwdX = -Math.sin(boss.heading);
    const fwdZ = -Math.cos(boss.heading);

    for (let i = 0; i < escortConfigs.length; i++) {
      const cfg = escortConfigs[i];
      const baseSpec = getShipById(cfg.baseId);
      const spec: ShipSpec = {
        ...baseSpec,
        id: baseSpec.id,
        name: cfg.name,
        className: 'AC Rogue Efsanevi · Man O’ War Muhafızı',
        hullColor: cfg.hullColor,
        trimColor: cfg.trimColor,
        sailColor: cfg.sailColor,
        emblemColor: cfg.emblemColor,
        emblemSymbol: 'skull',
      };
      const baseUpgrades: UpgradeLevels = { hull: 3, broadside: 3, heavy: 3, mortar: 2, sails: 2 };
      const stats = computeShipStats(spec, baseUpgrades);
      const escortScale = 2.12;
      const escortHp = Math.round(stats.maxHp * 1.15);
      const model = buildCompositeShip(spec, this.textures, maxAniso, {
        isPlayer: false,
        armorLevel: 4,
        isLowSpec: this.isLowSpec,
      });
      model.root.scale.setScalar(escortScale);
      model.root.visible = true;
      model.root.frustumCulled = false;
      model.lanternMats.forEach((lm) => {
        lm.color.setHex(0xff7b54);
        lm.emissive.setHex(0xe11d48);
        lm.emissiveIntensity = 3.0;
      });

      let sx = boss.x + rightX * cfg.sideSign * 78 - fwdX * 26;
      let sz = boss.z + rightZ * cfg.sideSign * 78 - fwdZ * 26;
      if (this.isInsideIsland(sx, sz, 40)) {
        sx = boss.x + rightX * cfg.sideSign * 42 + fwdX * 36;
        sz = boss.z + rightZ * cfg.sideSign * 42 + fwdZ * 36;
      }

      const initWaveY = sampleGerstnerWave(sx, sz, 0, this.currentRegion.oceanWaveBoost).height;
      const safeY = Math.max(0.05, Number.isFinite(initWaveY) ? initWaveY : 0.05);
      model.root.position.set(sx, safeY, sz);
      model.root.rotation.order = 'YXZ';
      model.root.rotation.y = boss.heading;
      this.scene.add(model.root);
      this.vfx.spawnWaterSplash(sx, safeY, sz, 2.4);

      this.enemies.push({
        id: this.nextEntityId++,
        spec,
        stats,
        model,
        x: sx,
        z: sz,
        heading: boss.heading,
        speed: stats.maxSpeed * 0.55,
        hp: escortHp,
        maxHp: escortHp,
        broadsideTimer: 1.8 + i * 0.6,
        heavyTimer: 4.0,
        mortarTimer: 7.5 + i * 1.4,
        chainTimer: 0,
        fireTimer: 0,
        grapeTimer: 0,
        weakPointTimer: 0,
        slowTimer: 0,
        chargingAttack: null,
        isPlayer: false,
        isAlly: false,
        isBoss: true,
        bossSubtitle: 'Storm Fortress Muhafızı · Efsanevi Man O’ War',
        bossTheme: 'crimson_gold',
        isHostile: true,
        isLegendaryEscort: true,
        escortParentBossId: boss.id,
        legendaryScale: escortScale,
        patrolHeading: boss.heading,
        aiStateTimer: 3.5,
        aiCircleDir: cfg.sideSign,
        aiMode: 'approach',
        aiFlankTimer: 4.0,
        telegraphSparkTimer: 0,
        sinking: false,
        sinkProgress: 0,
        sinkDuration: 5.0,
        sinkPitchDir: 1,
        sinkRollDir: 1,
        sinkStartPitch: 0,
        sinkStartRoll: 0,
        wreckSpawned: false,
        bankAngle: 0,
        heelAngle: 0,
        sailDeploy: 0.9,
        sailDamage: 0,
        scorchIntensity: 0,
        scorchCursor: 0,
        damagedSideBias: 0,
        mastBroken: false,
        mastBreakProgress: 0,
        damageVfxTimer: 0,
        recoilRoll: 0,
        recoilRollVel: 0,
        recoilPitch: 0,
        recoilPitchVel: 0,
      });
    }

    this.audio.playWaveHorn(true);
    this.audio.playLegendaryFoghorn(1.0);
    this.camShake = Math.max(this.camShake, 0.45);
    this.showBanner('Storm Fortress canı %50 altına düştü! Efsanevi Man O’ War muhafızları ARGONAUT ve SCEPTRE yardıma geldi!');
  }

  public syncAlliedFleet(ownedIds: string[], order?: FleetOrderMode): void {
    this.ownedFleetIds = ownedIds.slice(0, MAX_ALLIED_FLEET);
    if (order) this.fleetOrder = order;

    // Remove excess or mismatched allies cleanly
    for (let i = this.allies.length - 1; i >= 0; i--) {
      this.disposeShipModel(this.allies[i]);
    }
    this.allies = [];

    if (!this.playerShip) return;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.ownedFleetIds.forEach((allyId, idx) => {
      const aSpec = getAlliedShipById(allyId);
      if (!aSpec) return;
      const baseSpec = getShipById(aSpec.baseShipId);
      const mergedSpec: ShipSpec = {
        ...baseSpec,
        name: aSpec.name,
        hullColor: aSpec.hullColor,
        trimColor: aSpec.trimColor,
        sailColor: aSpec.sailColor,
        emblemColor: aSpec.emblemColor,
      };
      const baseStats = computeShipStats(mergedSpec, { hull: 2, broadside: 2, heavy: 2, mortar: 1, sails: 2 });
      const stats: ComputedShipStats = {
        ...baseStats,
        maxHp: Math.round(baseStats.maxHp * aSpec.hpMult),
        maxSpeed: Number((baseStats.maxSpeed * aSpec.speedMult).toFixed(1)),
        broadsideDmg: Math.round(baseStats.broadsideDmg * aSpec.dmgMult),
      };

      const side = idx === 0 ? -1 : idx === 1 ? 1 : -1;
      const back = idx === 2 ? 48 : 28;
      const lat = idx === 2 ? -50 : side * 34;
      const h = this.playerShip.heading;
      const sx = this.playerShip.x + Math.cos(h) * lat + Math.sin(h) * back;
      const sz = this.playerShip.z - Math.sin(h) * lat + Math.cos(h) * back;

      const model = buildCompositeShip(mergedSpec, this.textures, maxAniso, {
        isPlayer: false,
        armorLevel: 2,
        isLowSpec: this.isLowSpec,
      });
      this.scene.add(model.root);
      this.allies.push({
        id: this.nextEntityId++,
        spec: mergedSpec,
        stats,
        model,
        x: sx,
        z: sz,
        heading: h,
        speed: this.playerShip.speed,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        broadsideTimer: 1.5 + idx * 0.6,
        heavyTimer: 0,
        mortarTimer: 0,
        chainTimer: 0,
        fireTimer: 0,
        grapeTimer: 0,
        weakPointTimer: 0,
        slowTimer: 0,
        chargingAttack: null,
        isPlayer: false,
        isAlly: true,
        allySpecId: aSpec.id,
        isBoss: false,
        isHostile: false,
        patrolHeading: h,
        aiStateTimer: 2,
        aiCircleDir: idx % 2 === 0 ? 1 : -1,
        aiMode: 'patrol',
        aiFlankTimer: 3,
        telegraphSparkTimer: 0,
        sinking: false,
        sinkProgress: 0,
        sinkDuration: 4.2,
        sinkPitchDir: 1,
        sinkRollDir: 1,
        sinkStartPitch: 0,
        sinkStartRoll: 0,
        wreckSpawned: false,
        bankAngle: 0,
        heelAngle: 0,
        sailDeploy: 0.72,
        sailDamage: 0,
        scorchIntensity: 0,
        scorchCursor: 0,
        damagedSideBias: 0,
        mastBroken: false,
        mastBreakProgress: 0,
        damageVfxTimer: 0,
        recoilRoll: 0,
        recoilRollVel: 0,
        recoilPitch: 0,
        recoilPitchVel: 0,
      });
    });
  }

  public setFleetOrder(order: FleetOrderMode): void {
    this.fleetOrder = order;
    this.audio.playAbilityActivate('barrage');
    this.showBanner(
      order === 'follow'
        ? 'Filo Emri: V Formasyonu — Beni Takip Et!'
        : 'Filo Emri: Serbest Saldırı — Düşmanlara Hücum!'
    );
  }

  private advanceQuest(kind: SideQuestKind, amount = 1): void {
    if (this.activeQuest.id !== kind) return;
    this.activeQuestProgress = Math.min(this.activeQuest.target, this.activeQuestProgress + amount);
    if (this.activeQuestProgress >= this.activeQuest.target) {
      const reward = this.activeQuest.rewardGold;
      this.completedQuests += 1;
      const next = pickNextSideQuest(this.activeQuest.id, this.currentWave);
      this.activeQuest = next;
      this.activeQuestProgress = 0;
      this.audio.playQuestComplete();
      this.showBanner(`GÖREV TAMAMLANDI! +${reward} Altın · Yeni: ${next.title}`);
      this.callbacks.onQuestReward?.(reward, next.id, this.completedQuests);
    } else {
      this.callbacks.onQuestProgress?.(this.activeQuest.id, this.activeQuestProgress);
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
    this.sailChangeAnimTimer = 2.6;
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
    if (this.shipyardMode) {
      this.orbitShipyardCamera(deltaYaw, deltaPitch);
      return;
    }
    this.camYawOffset += deltaYaw;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + deltaPitch, 0.14, 1.05);
  }

  public zoomCamera(delta: number): void {
    if (this.shipyardMode) {
      this.zoomShipyardCamera(delta);
      return;
    }
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + delta, 24, 90);
  }

  public setShipyardMode(active: boolean): void {
    if (this.shipyardMode === active) return;
    this.shipyardMode = active;
    this.keys.clear();
    this.touchSteer = 0;
    this.touchThrottle = 0;
    if (active) {
      this.setShipyardFocus('overview');
      if (this.playerShip) {
        this.playerShip.model.root.updateMatrixWorld();
        this.playerShip.model.updateClipPlane?.();
      }
      this.mortarRing.visible = false;
      this.aimLine.visible = false;
      this.broadsideFanMesh.visible = false;
      this.weakPointMesh.visible = false;
      this.enemyDangerRingMesh.visible = false;
      for (let i = 0; i < this.enemyMortarWarnPool.length; i++) {
        this.enemyMortarWarnPool[i].visible = false;
      }
      this.braceShieldMesh.visible = false;
      this.abilityAuraMesh.visible = false;
      for (let i = 0; i < this.enemyBroadsideArcs.length; i++) {
        this.enemyBroadsideArcs[i].mesh.visible = false;
      }
      for (let i = 0; i < this.burningSeaZones.length; i++) {
        this.burningSeaZones[i].mesh.visible = false;
      }
    } else if (this.playerShip && !this.portModalOpen) {
      // Immediately evaluate Legendary proximity audio/intro for whichever ship is now active
      this.syncLegendaryAudioAndCutscene(0, true);
    }
  }

  public setPortModalOpen(open: boolean): void {
    this.portModalOpen = open;
    if (open) {
      this.keys.clear();
      this.touchSteer = 0;
      this.touchThrottle = 0;
    }
  }

  public spawnBountyTarget(bounty: BountyContractDef): void {
    const existing = this.enemies.find((e) => !e.sinking && e.bountyId === bounty.id);
    if (existing) {
      this.showBanner(`${bounty.targetName} zaten denizde! Pusulayı takip et.`);
      return;
    }
    const baseSpec = getShipById(bounty.shipClassId);
    const spec: ShipSpec = {
      ...baseSpec,
      name: bounty.targetName,
      hullColor: 0x1c0d12,
      trimColor: 0xf59e0b,
      sailColor: 0x2f1116,
      emblemColor: 0xfde047,
      emblemSymbol: 'skull',
    };
    const ang = this.playerShip.heading + (Math.random() > 0.5 ? 0.55 : -0.55);
    const dist = 165;
    const bx = this.playerShip.x - Math.sin(ang) * dist;
    const bz = this.playerShip.z - Math.cos(ang) * dist;
    const heading = Math.atan2(-(this.playerShip.x - bx), -(this.playerShip.z - bz));

    const prevLen = this.enemies.length;
    this.spawnWaveShip(spec, true, bx, bz, heading, bounty.hpScale, {
      id: bounty.id,
      name: bounty.targetName,
      subtitle: `Aranan Korsan Ödülü · ${bounty.rewardGold} Altın`,
      baseShipId: bounty.shipClassId,
      theme: 'crimson_gold',
      hullColor: 0x1c0d12,
      trimColor: 0xf59e0b,
      sailColor: 0x2f1116,
      emblemColor: 0xfde047,
      emblemSymbol: 'skull',
      scale: 1.25,
    });
    if (this.enemies.length > prevLen) {
      const spawned = this.enemies[this.enemies.length - 1];
      spawned.bountyId = bounty.id;
      spawned.isHostile = true;
      this.audio.playWaveHorn(true);
      this.showBanner(`Kontrat Aktif: ${bounty.targetName} açık denizde belirdi!`);
    }
  }

  public setShipyardFocus(focus: 'overview' | 'prow' | 'sails'): void {
    this.shipyardFocus = focus;
    const len = this.playerShip ? this.playerShip.spec.hullLength : 24;
    if (focus === 'overview') {
      this.shipyardYawOffset = -0.82;
      this.shipyardPitch = 0.22;
      this.shipyardDistance = THREE.MathUtils.clamp(len * 1.48, 28, 52);
    } else if (focus === 'prow') {
      this.shipyardYawOffset = Math.PI + 0.42;
      this.shipyardPitch = 0.16;
      this.shipyardDistance = THREE.MathUtils.clamp(len * 0.62, 12, 22);
    } else {
      this.shipyardYawOffset = 1.24;
      this.shipyardPitch = 0.14;
      this.shipyardDistance = THREE.MathUtils.clamp(len * 1.32, 24, 46);
    }
  }

  public orbitShipyardCamera(deltaYaw: number, deltaPitch: number): void {
    this.shipyardYawOffset += deltaYaw;
    this.shipyardPitch = THREE.MathUtils.clamp(this.shipyardPitch + deltaPitch, 0.04, 0.88);
  }

  public zoomShipyardCamera(delta: number): void {
    const len = this.playerShip ? this.playerShip.spec.hullLength : 24;
    const minDist = Math.max(10, len * 0.46);
    const maxDist = Math.max(52, len * 2.2);
    this.shipyardDistance = THREE.MathUtils.clamp(this.shipyardDistance + delta, minDist, maxDist);
  }

  public applyPlayerCustomization(custom: ShipCustomization): void {
    const normalized = normalizeCustomization(custom);
    this.currentCustomization = normalized;
    if (this.playerShip) {
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.playerShip.model.applyCustomization(normalized, maxAniso);
    }
  }

  private getShipAbilityMaxCd(): number {
    const cannonHasteMult = Math.max(0.75, 1 - (this.currentUpgrades.broadside - 1) * 0.04);
    return Number((this.currentShipAbility.cooldown * this.crewBonuses.skillCdMult * cannonHasteMult).toFixed(2));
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
    const profile = getQualityProfile(quality, isTouch, this.preferResyncedAuto);
    this.isLowSpec = this.isSoftwareGl || profile.isLowSpec;
    const prevMsaa = this.graphics.antiAliasing === 'msaa_fxaa';
    if (applyPresetGraphics) {
      this.graphics = {
        ...profile.graphics,
        graphicsApi: this.graphics.graphicsApi,
        fpsCap: this.graphics.fpsCap,
        vsync: this.graphics.vsync,
        displayMode: this.graphics.displayMode,
      };
    }
    if (this.ocean) {
      this.ocean.setSegments(this.isSoftwareGl ? 64 : profile.oceanSegs);
    }
    const nextMsaa = this.graphics.antiAliasing === 'msaa_fxaa';
    if (prevMsaa !== nextMsaa && !this.isSoftwareGl && this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.enhancePass = null;
      this.fxaaPass = null;
      this.initPostProcessing();
    }
    this.applyGraphicsState();
    this.handleResize();
  }

  public setGraphicsSettings(settings: GraphicsSettings): void {
    const scaleChanged = Math.abs((this.graphics.renderScale || 1) - (settings.renderScale || 1)) > 0.001;
    const msaaChanged =
      (this.graphics.antiAliasing === 'msaa_fxaa') !== (settings.antiAliasing === 'msaa_fxaa');
    this.graphics = { ...settings };
    if (msaaChanged && !this.isSoftwareGl) {
      this.composer?.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.enhancePass = null;
      this.fxaaPass = null;
      this.initPostProcessing();
    } else {
      this.applyGraphicsState();
    }
    if (scaleChanged) {
      this.handleResize();
    }
  }

  public travelToRegion(regionId: WorldRegionId): void {
    const nextRegion = getRegionById(regionId);
    this.currentRegion = nextRegion;

    // Clear active pooled projectiles, queued shots, loots, and enemy fleet from previous sea
    for (let i = 0; i < this.projectilePool.length; i++) {
      this.projectilePool[i].active = false;
      this.projectilePool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.shotQueue.length; i++) {
      this.shotQueue[i].active = false;
      this.shotQueue[i].ship = null;
    }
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
      this.playerShip.heelAngle = 0;
      this.playerShip.recoilRoll = 0;
      this.playerShip.recoilRollVel = 0;
      this.playerShip.recoilPitch = 0;
      this.playerShip.recoilPitchVel = 0;
      this.playerShip.sinking = false;
      this.playerShip.sinkProgress = 0;
      this.playerShip.hp = this.playerShip.maxHp;
      this.currentCamPos.set(
        nextRegion.spawnX + Math.sin(this.camYawOffset) * 44,
        30,
        nextRegion.spawnZ + Math.cos(this.camYawOffset) * 44
      );
      this.currentLookAt.set(nextRegion.spawnX, 3.2, nextRegion.spawnZ);
    }

    // Apply region ocean palette, weather, time of day, and snowfall state
    this.ocean.setRegionColors(
      nextRegion.oceanDeepHex,
      nextRegion.oceanShallowHex,
      nextRegion.oceanCrestHex,
      nextRegion.oceanClarity,
      nextRegion.oceanColdReflect
    );
    this.ocean.setIslands(this.world.islands, nextRegion.spawnX, nextRegion.spawnZ);
    this.weather = nextRegion.defaultWeather;
    this.weatherFrontTimer = 40 + Math.random() * 26;
    this.timeOfDay = nextRegion.defaultTimeOfDay;
    this.inIceZone = nextRegion.forcedCold >= 0.45;
    this.seaHazards.seedInitial(nextRegion.spawnX, nextRegion.spawnZ);
    this.defeatedLegendaryIds.clear();
    this.legendaryRespawnTimers.clear();
    this.introducedLegendaryIds.clear();
    this.syncAlliedFleet(this.ownedFleetIds, this.fleetOrder);
    this.spawnWave(this.currentWave);
    this.spawnCornerLegendaries();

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

  public setSelectedAmmo(ammo: AmmoType): void {
    this.selectedAmmo = ammo;
    this.audio.unlock();
    const labelMap: Record<AmmoType, string> = {
      fire: 'Ateşli Gülle seçildi (6 sn yanma)',
      chain: 'Zincir Gülle seçildi (%60 yavaşlatma)',
      grape: 'Üzüm / Şarapnel seçildi (yakın menzil · doldurma yavaşlatır)',
      heavy: 'Ağır Zırh Delici seçildi (zırh deler)',
    };
    this.showBanner(labelMap[ammo]);
  }

  public beginMortarAim(): void {
    if (this.shipyardMode || this.portModalOpen || this.boardingTargetShip || !this.playerShip || this.playerShip.sinking) return;
    if (this.playerShip.mortarTimer > 0) {
      this.showBanner(`Havan hazırlanıyor (${this.playerShip.mortarTimer.toFixed(1)}s)`);
      return;
    }
    this.audio.unlock();
    if (!this.mortarAimActive) {
      this.mortarAimActive = true;
      const nearest = this.findNearestEnemy(210);
      if (nearest) {
        this.mortarTargetPos.set(nearest.x, 0.3, nearest.z);
      } else {
        this.mortarTargetPos.copy(this.computeMortarTargetPosition());
      }
      this.clampMortarTargetPos();
      this.showBanner('HAVAN NİŞAN: Daireyi sürükle ve bırak!');
    }
  }

  public updateMortarAimScreen(clientX: number, clientY: number): void {
    if (!this.mortarAimActive || !this.playerShip) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mortarNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mortarNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.mortarRaycaster.setFromCamera(this.mortarNdc, this.camera);
    if (this.mortarRaycaster.ray.intersectPlane(this.mortarDragPlane, this.mortarHitPoint)) {
      this.mortarTargetPos.set(this.mortarHitPoint.x, 0.3, this.mortarHitPoint.z);
      this.clampMortarTargetPos();
    }
  }

  public confirmMortarFire(): void {
    if (!this.mortarAimActive) return;
    this.mortarAimActive = false;
    this.mortarKeyHeld = false;
    if (this.shipyardMode || this.portModalOpen || !this.playerShip || this.playerShip.sinking || this.playerShip.mortarTimer > 0) return;
    this.launchMortarSalvo(this.mortarTargetPos);
  }

  public cancelMortarAim(): void {
    this.mortarAimActive = false;
    this.mortarKeyHeld = false;
  }

  private clampMortarTargetPos(): void {
    if (!this.playerShip) return;
    const dx = this.mortarTargetPos.x - this.playerShip.x;
    const dz = this.mortarTargetPos.z - this.playerShip.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 30;
    const maxDist = 235;
    if (dist < 0.001) {
      this.mortarTargetPos.set(
        this.playerShip.x - Math.sin(this.playerShip.heading) * 95,
        0.3,
        this.playerShip.z - Math.cos(this.playerShip.heading) * 95
      );
    } else if (dist < minDist) {
      const s = minDist / dist;
      this.mortarTargetPos.x = this.playerShip.x + dx * s;
      this.mortarTargetPos.z = this.playerShip.z + dz * s;
    } else if (dist > maxDist) {
      const s = maxDist / dist;
      this.mortarTargetPos.x = this.playerShip.x + dx * s;
      this.mortarTargetPos.z = this.playerShip.z + dz * s;
    }
    this.mortarTargetPos.y = 0.3;
  }

  public fireBroadside(side: 'auto' | 'port' | 'starboard' = 'auto'): void {
    if (this.shipyardMode || !this.playerShip || this.playerShip.sinking) return;
    this.audio.unlock();

    if (this.mortarAimActive) {
      this.confirmMortarFire();
      return;
    }

    if (this.selectedAmmo === 'heavy') {
      this.fireHeavyCannons();
      return;
    }
    if (this.selectedAmmo === 'chain') {
      this.fireChainShot(side);
      return;
    }
    if (this.selectedAmmo === 'grape') {
      this.fireGrapeShot(side);
      return;
    }

    // Selected ammo: 'fire' (default burning broadside volley)
    if (this.playerShip.fireTimer > 0 && this.playerShip.broadsideTimer > 0) return;

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);
    const dotRight = camLook.x * rightX + camLook.z * rightZ;
    const chosenSide: 'port' | 'starboard' = side === 'auto' ? (dotRight >= 0 ? 'starboard' : 'port') : side;
    const sideSign = chosenSide === 'port' ? -1 : 1;
    let aimDir: { x: number; z: number } | undefined;
    if (side === 'auto' || dotRight * sideSign > 0.1) {
      aimDir = { x: camLook.x, z: camLook.z };
    }

    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    this.launchBroadsideVolley(ship, chosenSide, aimDir, 'fire');
    const cd = ship.stats.broadsideReload * reloadScale * this.getDamageReloadMult(ship);
    ship.broadsideTimer = cd;
    ship.fireTimer = Math.max(cd, 3.0 * reloadScale * this.getDamageReloadMult(ship));
    this.camShake = Math.max(this.camShake, 0.48);
  }

  public fireGrapeShot(side: 'auto' | 'port' | 'starboard' = 'auto'): void {
    if (this.shipyardMode || !this.playerShip || this.playerShip.sinking || this.playerShip.grapeTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);
    const dotRight = camLook.x * rightX + camLook.z * rightZ;
    const chosenSide: 'port' | 'starboard' = side === 'auto' ? (dotRight >= 0 ? 'starboard' : 'port') : side;
    const sideSign = chosenSide === 'port' ? -1 : 1;
    const baseDirX = side === 'auto' || dotRight * sideSign > 0.1 ? camLook.x : rightX * sideSign;
    const baseDirZ = side === 'auto' || dotRight * sideSign > 0.1 ? camLook.z : rightZ * sideSign;

    ship.model.root.updateMatrixWorld();
    const sideMuzzles = chosenSide === 'port' ? ship.model.portMuzzles : ship.model.starboardMuzzles;
    const origins = sideMuzzles.length > 0
      ? sideMuzzles
      : [new THREE.Vector3(sideSign * ship.spec.hullWidth * 0.45, 2.5, 0)];

    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    const pelletCount = 22;
    const perPelletDmg = Math.max(12, Math.round((ship.stats.broadsideDmg * 2.15 * dmgScale) / pelletCount));

    for (let i = 0; i < pelletCount; i++) {
      const origin = origins[i % origins.length];
      // Wide close-range cone spread (< 100m effective range)
      const spread = ((i / (pelletCount - 1)) - 0.5) * 0.44 + (Math.random() - 0.5) * 0.08;
      const cosS = Math.cos(spread);
      const sinS = Math.sin(spread);
      const dirX = baseDirX * cosS - baseDirZ * sinS;
      const dirZ = baseDirX * sinS + baseDirZ * cosS;
      const spd = 76 + Math.random() * 18;

      this.enqueueCannonShot({
        delay: (i % 5) * 0.012 + Math.random() * 0.015,
        ship,
        localMuzzle: origin,
        kind: 'grape',
        fromPlayer: true,
        damage: perPelletDmg,
        dirX,
        dirY: 0.06,
        dirZ,
        vx: dirX * spd,
        vy: 3.1 + Math.random() * 2.2,
        vz: dirZ * spd,
        gravity: 13.5,
        aoeRadius: 1.6,
        flashScale: i % 4 === 0 ? 1.1 : 0.45,
        recoilSide: sideSign * 0.25,
      });
    }

    this.audio.playCannonFire(Math.min(8, origins.length + 2), 0.95, 0.02, false, true);
    const cd = 3.8 * reloadScale * this.getDamageReloadMult(ship);
    ship.grapeTimer = cd;
    ship.broadsideTimer = Math.max(ship.broadsideTimer, cd * 0.65);
    this.camShake = Math.max(this.camShake, 0.42);
    this.crewFireTimer = 0.6;
    this.crewFireSide = chosenSide;
    this.showBanner('ÜZÜM / ŞARAPNEL YAYLIMI! Düşman mürettebatı sarsıldı!');
  }

  public fireHeavyCannons(): void {
    if (this.shipyardMode || this.portModalOpen || this.boardingTargetShip || !this.playerShip || this.playerShip.sinking || this.playerShip.heavyTimer > 0) return;
    if (this.heavyAmmo <= 0) {
      this.showBanner('Ağır gülle cephanesi bitti! Liman veya sandıklardan ikmal yap.');
      return;
    }
    this.audio.unlock();

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);
    let sideSign = camLook.x * rightX + camLook.z * rightZ >= 0 ? 1 : -1;
    let sideDirX = rightX * sideSign;
    let sideDirZ = rightZ * sideSign;

    // Auto-aim toward nearest enemy within 145m for crisp Black Flag Heavy Armor-Piercing shot
    const autoTarget = this.findNearestEnemy(145);
    if (autoTarget) {
      const toX = autoTarget.x - ship.x;
      const toZ = autoTarget.z - ship.z;
      const toLen = Math.hypot(toX, toZ) || 1;
      sideDirX = toX / toLen;
      sideDirZ = toZ / toLen;
      sideSign = sideDirX * rightX + sideDirZ * rightZ >= 0 ? 1 : -1;
    }

    ship.model.root.updateMatrixWorld();
    const sideMuzzles = sideSign > 0 ? ship.model.starboardMuzzles : ship.model.portMuzzles;
    const activeMuzzles =
      sideMuzzles.length > 0
        ? sideMuzzles
        : [
            new THREE.Vector3(sideSign * ship.spec.hullWidth * 0.45, 2.5, -2.5),
            new THREE.Vector3(sideSign * ship.spec.hullWidth * 0.45, 2.5, 0),
            new THREE.Vector3(sideSign * ship.spec.hullWidth * 0.45, 2.5, 2.5),
          ];

    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    // Total salvo deals ~3.2x normal broadside damage and pierces La Dama Negra armor!
    const heavyPerBallDmg = Math.round(
      (ship.stats.broadsideDmg * 3.2 * dmgScale) / Math.max(1, activeMuzzles.length * 0.48)
    );

    activeMuzzles.forEach((localPos, idx) => {
      const spread = (idx - (activeMuzzles.length - 1) * 0.5) * 0.025 + (Math.random() - 0.5) * 0.015;
      const cosS = Math.cos(spread);
      const sinS = Math.sin(spread);
      const dirX = sideDirX * cosS - sideDirZ * sinS;
      const dirZ = sideDirX * sinS + sideDirZ * cosS;

      this.enqueueCannonShot({
        delay: idx * 0.02,
        ship,
        localMuzzle: localPos,
        kind: 'heavy',
        fromPlayer: true,
        flaming: true,
        damage: heavyPerBallDmg,
        dirX,
        dirY: 0.08,
        dirZ,
        vx: dirX * 98,
        vy: 2.8 + (Math.random() - 0.5) * 0.6,
        vz: dirZ * 98,
        gravity: 10.2,
        aoeRadius: 4.5,
        flashScale: 2.45,
        recoilSide: sideSign,
      });
    });

    this.heavyAmmo = Math.max(0, this.heavyAmmo - 1);
    this.audio.playHeavyShotRoar(1.0);
    ship.heavyTimer = ship.stats.heavyReload * reloadScale * this.getDamageReloadMult(ship);
    this.camShake = Math.max(this.camShake, 0.98);
    this.crewFireTimer = 0.65;
    this.crewFireSide = sideSign > 0 ? 'starboard' : 'port';
    this.showBanner(`ZIRH DELİCİ AĞIR GÜLLE! (${this.heavyAmmo}/${ship.stats.heavyMaxAmmo})`);
  }

  public fireMortar(): void {
    if (this.shipyardMode || !this.playerShip || this.playerShip.sinking || this.playerShip.mortarTimer > 0) return;
    if (this.mortarAimActive) {
      this.confirmMortarFire();
      return;
    }
    this.audio.unlock();
    const targetPos = this.computeMortarTargetPosition();
    this.launchMortarSalvo(targetPos);
  }

  private launchMortarSalvo(targetPos: THREE.Vector3): void {
    const ship = this.playerShip;
    if (!ship || ship.sinking || ship.mortarTimer > 0) return;

    ship.model.root.updateMatrixWorld();
    const mortars = ship.model.mortarMuzzles.length > 0 ? ship.model.mortarMuzzles : [ship.model.mortarMuzzle];
    const shellCount = 6;
    const flightTime = 1.72;
    const gravity = 30;
    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    const perMortarDmg = Math.round((ship.stats.mortarDmg * 1.45 * dmgScale) / shellCount);

    for (let idx = 0; idx < shellCount; idx++) {
      const localOrigin = mortars[idx % mortars.length];
      _v1.copy(localOrigin).applyMatrix4(ship.model.root.matrixWorld);
      const angle = (idx / shellCount) * Math.PI * 2 + Math.random() * 0.45;
      const radius = idx === 0 ? 1.8 : 4.5 + Math.random() * 8.5;
      const tx = targetPos.x + Math.cos(angle) * radius;
      const tz = targetPos.z + Math.sin(angle) * radius;
      const tFlight = flightTime + (idx * 0.055) + (Math.random() - 0.5) * 0.08;
      const vx = (tx - _v1.x) / tFlight;
      const vz = (tz - _v1.z) / tFlight;
      const vy = (targetPos.y - _v1.y + 0.5 * gravity * tFlight * tFlight) / tFlight;
      const hLen = Math.hypot(vx, vz) || 1;

      this.enqueueCannonShot({
        delay: idx * 0.075,
        ship,
        localMuzzle: localOrigin,
        kind: 'mortar',
        fromPlayer: true,
        flaming: true,
        damage: perMortarDmg,
        dirX: vx / hLen,
        dirY: 0.78,
        dirZ: vz / hLen,
        vx,
        vy,
        vz,
        gravity,
        aoeRadius: 18.5,
        flashScale: 2.5,
        recoilSide: 0,
      });
    }

    this.audio.playMortarFire(flightTime, 1.0, shellCount);
    ship.mortarTimer = ship.stats.mortarReload * reloadScale * this.getDamageReloadMult(ship);
    this.camShake = Math.max(this.camShake, 0.85);
    this.showBanner('HAVAN SALVOSU! 6 alevli mermi ateşlendi!');
  }

  public fireChainShot(side: 'auto' | 'port' | 'starboard' = 'auto'): void {
    if (this.shipyardMode || !this.playerShip || this.playerShip.sinking || this.playerShip.chainTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const camLook = this.getCameraLookDirXZ();
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);
    const dotRight = camLook.x * rightX + camLook.z * rightZ;
    const elevationY = THREE.MathUtils.clamp(4.0 + camLook.pitch * 8.0, 2.2, 7.6);
    ship.model.root.updateMatrixWorld();

    // If explicitly firing broadside side with chain ammo selected, fire from that side; otherwise bow chasers
    const useBroadside = side !== 'auto' || Math.abs(dotRight) > 0.35;
    let muzzles: THREE.Vector3[];
    let baseDirX = camLook.x;
    let baseDirZ = camLook.z;
    let recoilSide = 0;

    if (useBroadside) {
      const chosenSide = side === 'auto' ? (dotRight >= 0 ? 'starboard' : 'port') : side;
      recoilSide = chosenSide === 'port' ? -1 : 1;
      const sideMuzzles = chosenSide === 'port' ? ship.model.portMuzzles : ship.model.starboardMuzzles;
      muzzles = sideMuzzles.length > 0
        ? sideMuzzles.slice(0, Math.min(4, sideMuzzles.length))
        : [new THREE.Vector3(recoilSide * ship.spec.hullWidth * 0.45, 2.6, 0)];
      if (side !== 'auto' && dotRight * recoilSide <= 0.1) {
        baseDirX = rightX * recoilSide;
        baseDirZ = rightZ * recoilSide;
      }
      this.crewFireTimer = 0.6;
      this.crewFireSide = chosenSide;
    } else {
      muzzles = ship.model.bowMuzzles.length > 0
        ? ship.model.bowMuzzles.slice(0, 2)
        : [new THREE.Vector3(-0.8, 2.5, -ship.spec.hullLength * 0.35), new THREE.Vector3(0.8, 2.5, -ship.spec.hullLength * 0.35)];
    }

    const dmgScale = this.abilityActiveTimer > 0 ? 1 + this.currentShipAbility.damageBoostPct / 100 : 1;
    const reloadScale = this.abilityActiveTimer > 0
      ? Math.max(0.4, 1 - this.currentShipAbility.reloadHastePct / 100)
      : 1;
    const perChainDmg = Math.round((ship.stats.chainDmg * dmgScale) / Math.max(1.4, muzzles.length * 0.7));

    muzzles.forEach((localPos, idx) => {
      const spread = (idx - (muzzles.length - 1) * 0.5) * 0.032;
      const cosS = Math.cos(spread);
      const sinS = Math.sin(spread);
      const dirX = baseDirX * cosS - baseDirZ * sinS;
      const dirZ = baseDirX * sinS + baseDirZ * cosS;

      this.enqueueCannonShot({
        delay: idx * 0.042,
        ship,
        localMuzzle: localPos,
        kind: 'chain',
        fromPlayer: true,
        damage: perChainDmg,
        dirX,
        dirY: 0.12,
        dirZ,
        vx: dirX * 90,
        vy: elevationY,
        vz: dirZ * 90,
        gravity: 7.4,
        aoeRadius: 3.6,
        flashScale: 1.5,
        recoilSide,
      });
    });

    this.audio.playChainShotFire(1.0);
    ship.chainTimer = ship.stats.chainReload * reloadScale * this.getDamageReloadMult(ship);
    this.camShake = Math.max(this.camShake, 0.38);
  }

  public activateBrace(): void {
    if (this.shipyardMode || !this.playerShip || this.playerShip.sinking || this.playerBraceCd > 0 || this.playerBraceTimer > 0) return;
    this.audio.unlock();
    this.playerBraceTimer = 1.5;
    this.playerBraceCd = this.playerBraceMaxCd;
    this.playerBraceStartedAt = this.clock.elapsedTime;
    this.audio.playWoodImpact(false, 0.45);
  }

  public activateVolleyReset(): void {
    if (
      this.shipyardMode ||
      this.portModalOpen ||
      !this.playerShip ||
      this.playerShip.sinking ||
      this.volleyResetCd > 0.05
    ) {
      return;
    }
    this.audio.unlock();
    this.playerShip.broadsideTimer = 0;
    this.playerShip.heavyTimer = 0;
    this.playerShip.mortarTimer = 0;
    this.playerShip.chainTimer = 0;
    this.playerShip.fireTimer = 0;
    this.playerShip.grapeTimer = 0;
    this.volleyResetCd = this.volleyResetMaxCd;
    this.audio.playLegendaryFoghorn(0.65);
    this.audio.playCrewWarCry(1.0);
    this.camShake = Math.max(this.camShake, 0.22);
    this.showBanner('Kaptan Emri: Yaylım Ateşi! Tüm toplar hazır!');
  }

  private findBoardableEnemy(): ActiveShip | null {
    if (!this.playerShip || this.playerShip.sinking) return null;
    let best: ActiveShip | null = null;
    let bestDist = 52;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking || e.legendaryId || e.isLegendaryEscort) continue;
      if (e.hp / Math.max(1, e.maxHp) > 0.25) continue;
      const d = Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z);
      if (d <= bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private findSwivelTarget(): ActiveShip | null {
    if (!this.playerShip || this.playerShip.sinking) return null;
    let best: ActiveShip | null = null;
    let bestDist = 165;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking || e.weakPointTimer <= 0) continue;
      const d = Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z);
      if (d <= bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  public fireSwivelGun(): void {
    if (this.shipyardMode || this.portModalOpen || this.boardingTargetShip || !this.playerShip || this.playerShip.sinking) {
      return;
    }
    const target = this.findSwivelTarget();
    if (!target) return;
    this.audio.unlock();
    this.audio.playSwivelFire(1.0);
    this.audio.playBarrelExplosion(0.95);
    const hitY = target.model.root.position.y + 2.8;
    this.vfx.spawnMagazineExplosion(target.x, hitY, target.z, target.isBoss ? 1.55 : 1.18);
    const critDmg = Math.round(this.playerShip.stats.broadsideDmg * 4.2);
    target.weakPointTimer = 0;
    this.camShake = Math.max(this.camShake, 0.72);
    this.showBanner(`DÖNER TOP KRİTİK VURUŞ! -${critDmg}`);
    this.damageShip(target, critDmg, true, 'heavy', new THREE.Vector3(target.x, hitY, target.z));
  }

  public toggleShanty(): void {
    this.audio.unlock();
    const next = !this.shantyPlayer.isEnabled;
    this.shantyPlayer.setEnabled(next);
    this.callbacks.onShantyToggle?.(next);
    this.showBanner(next ? `Şarkı açıldı: ${this.shantyPlayer.currentTrack.title}` : 'Korsan şarkıları kapatıldı');
    this.emitHudSnapshot();
  }

  public nextShanty(): void {
    this.audio.unlock();
    if (!this.shantyPlayer.isEnabled) {
      this.shantyPlayer.setEnabled(true);
      this.callbacks.onShantyToggle?.(true);
    }
    const t = this.shantyPlayer.nextTrack();
    this.showBanner(`♪ ${t.title}`);
    this.emitHudSnapshot();
  }

  public setWaypoint(wp: { id: string; name: string; x: number; z: number }): void {
    this.activeWaypoint = { ...wp };
    this.showBanner(`Rota çizildi: ${wp.name}`);
    this.emitHudSnapshot();
  }

  public clearWaypoint(): void {
    this.activeWaypoint = null;
    this.emitHudSnapshot();
  }

  public fastTravelToFort(fortId: string): boolean {
    if (!this.fortCapture || !this.playerShip || this.playerShip.sinking) return false;
    if (this.isPlayerInCombat()) {
      this.showBanner('Çatışma sırasında hızlı seyahat yapılamaz!');
      return false;
    }
    const fort = this.fortCapture.forts.find((f) => f.def.id === fortId && f.captured);
    if (!fort) return false;
    const outX = fort.def.x + 55;
    const outZ = fort.def.z + 42;
    this.playerShip.x = outX;
    this.playerShip.z = outZ;
    this.playerShip.speed = 0;
    this.sailLevel = 0;
    this.heavyAmmo = this.playerShip.stats.heavyMaxAmmo;
    this.applyShipHeal(this.playerShip, this.playerShip.maxHp, true);
    this.world.update(outX, outZ);
    this.ocean.setIslands(this.world.islands, outX, outZ);
    this.showBanner(`${fort.def.name} kalesine hızlı seyahat edildi!`);
    this.emitHudSnapshot();
    return true;
  }

  public fastTravelToLegendary(legendaryId: string): boolean {
    if (!this.playerShip || this.playerShip.sinking) return false;
    const def = getLegendaryById(legendaryId);
    if (!def) return false;

    // Reset any respawn lock/cooldown and guarantee the legendary 3D ship exists right away
    this.defeatedLegendaryIds.delete(def.id);
    this.legendaryRespawnTimers.delete(def.id);
    this.introducedLegendaryIds.delete(def.id);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].legendaryId === def.id && this.enemies[i].sinking) {
        this.disposeShipModel(this.enemies[i]);
        this.enemies.splice(i, 1);
      }
    }
    this.spawnSingleLegendary(def);

    const lead = this.enemies.find((e) => !e.sinking && e.legendaryId === def.id);
    const targetX = lead ? lead.x : def.cornerX;
    const targetZ = lead ? lead.z : def.cornerZ;

    // Position player safely ~500m inward toward map center, clear of islands
    const toCenterLen = Math.max(1, Math.hypot(targetX, targetZ));
    const dirX = -targetX / toCenterLen;
    const dirZ = -targetZ / toCenterLen;
    let arriveX = targetX + dirX * 500;
    let arriveZ = targetZ + dirZ * 500;
    for (let step = 0; step < 8; step++) {
      const ang = step === 0 ? 0 : (step / 8) * Math.PI * 2;
      const candX = targetX + Math.cos(Math.atan2(dirZ, dirX) + ang) * 500;
      const candZ = targetZ + Math.sin(Math.atan2(dirZ, dirX) + ang) * 500;
      if (!this.isInsideIsland(candX, candZ, 36)) {
        arriveX = candX;
        arriveZ = candZ;
        break;
      }
    }

    const faceHeading = Math.atan2(-(targetX - arriveX), -(targetZ - arriveZ));
    this.playerShip.x = arriveX;
    this.playerShip.z = arriveZ;
    this.playerShip.heading = faceHeading;
    this.playerShip.speed = 0;
    this.sailLevel = 1;
    this.camYawOffset = 0.44;
    this.currentCamPos.set(
      arriveX + Math.sin(faceHeading + this.camYawOffset) * 44,
      30,
      arriveZ + Math.cos(faceHeading + this.camYawOffset) * 44
    );
    this.currentLookAt.set(targetX, 3.2, targetZ);

    this.world.update(arriveX, arriveZ);
    this.ocean.setIslands(this.world.islands, arriveX, arriveZ);
    this.setWaypoint({ id: `leg_${def.id}`, name: def.name, x: targetX, z: targetZ });
    this.ensureNearbyLegendariesSpawned(0.016);
    this.showBanner(`${def.name} bölgesine hızlı seyahat edildi!`);
    this.emitHudSnapshot();
    return true;
  }

  private clearGrappleRopes(): void {
    while (this.grappleLinesGroup.children.length > 0) {
      const child = this.grappleLinesGroup.children[0] as THREE.Line;
      this.grappleLinesGroup.remove(child);
      child.geometry.dispose();
    }
  }

  private updateGrappleRopes(): void {
    if (!this.boardingTargetShip || !this.playerShip) {
      if (this.grappleLinesGroup.children.length > 0) this.clearGrappleRopes();
      return;
    }
    if (this.grappleLinesGroup.children.length === 0) {
      for (let i = 0; i < 3; i++) {
        const geo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(),
          new THREE.Vector3(),
          new THREE.Vector3(),
        ]);
        const line = new THREE.Line(geo, this.grappleLineMat);
        line.frustumCulled = false;
        this.grappleLinesGroup.add(line);
      }
    }
    const p = this.playerShip;
    const t = this.boardingTargetShip;
    const offsets = [-3.8, 0, 3.8];
    for (let i = 0; i < 3; i++) {
      const line = this.grappleLinesGroup.children[i] as THREE.Line;
      const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const off = offsets[i];
      const pSin = Math.sin(p.heading);
      const pCos = Math.cos(p.heading);
      const tSin = Math.sin(t.heading);
      const tCos = Math.cos(t.heading);
      const ax = p.x - pSin * off;
      const az = p.z - pCos * off;
      const ay = p.model.root.position.y + 3.2;
      const bx = t.x - tSin * off;
      const bz = t.z - tCos * off;
      const by = t.model.root.position.y + 3.2;
      pos.setXYZ(0, ax, ay, az);
      pos.setXYZ(1, (ax + bx) * 0.5, Math.max(1.2, (ay + by) * 0.5 - 1.3), (az + bz) * 0.5);
      pos.setXYZ(2, bx, by, bz);
      pos.needsUpdate = true;
    }
  }

  public startBoardingBattle(): void {
    if (this.shipyardMode || this.portModalOpen || this.boardingTargetShip || !this.playerShip || this.playerShip.sinking) {
      return;
    }
    const target = this.findBoardableEnemy();
    if (!target) return;
    this.audio.unlock();
    this.boardingTargetShip = target;
    target.chargingAttack = null;
    this.playerShip.speed *= 0.2;
    this.sailLevel = 0;
    this.audio.playGrappleCast();
    this.audio.playCrewWarCry(1.0);
    this.updateGrappleRopes();
    this.showBanner(`Kanca halatları ${target.spec.name} gemisine atıldı!`);
    this.emitHudSnapshot();
  }

  public cancelBoardingBattle(): void {
    this.boardingTargetShip = null;
    this.clearGrappleRopes();
    this.emitHudSnapshot();
  }

  public completeBoardingBattle(choice: BoardingRewardChoice): void {
    const target = this.boardingTargetShip;
    this.boardingTargetShip = null;
    this.clearGrappleRopes();
    if (!target) return;

    const targetName = target.spec.name;
    const shipClass = target.spec.shipClass;
    const tx = target.x;
    const tz = target.z;
    const ty = target.model.root.position.y + 2.5;
    this.vfx.spawnShipHitEffect(tx, ty, tz, true, false);
    this.disposeShipModel(target);
    const idx = this.enemies.indexOf(target);
    if (idx !== -1) this.enemies.splice(idx, 1);

    this.audio.playQuestComplete();
    this.audio.playCrewWarCry(1.0);
    this.camShake = Math.max(this.camShake, 0.28);

    const recruited = this.callbacks.onBoardingReward?.(choice, targetName, shipClass) ?? false;
    if (choice === 'repair') {
      const healAmt = Math.round(this.playerShip.maxHp * 0.55);
      this.applyShipHeal(this.playerShip, healAmt, false);
      this.heavyAmmo = this.playerShip.stats.heavyMaxAmmo;
      this.showBanner(`${targetName} söküldü! +%55 Gövde & Tam Ağır Cephane!`);
    } else if (choice === 'gold') {
      const prize = shipClass === 'galleon' ? 950 : shipClass === 'frigate' ? 750 : 580;
      this.callbacks.onKillReward(prize, 220, targetName, false);
      this.showBanner(`${targetName} yağmalandı! +${prize} Altın!`);
    } else {
      if (recruited || this.callbacks.onBoardRecruitEnemy?.(targetName, shipClass)) {
        this.showBanner(`${targetName} ele geçirildi ve korsan filona katıldı!`);
      } else {
        this.callbacks.onKillReward(400, 180, targetName, false);
        this.showBanner(`${targetName} yağmalandı! Filo dolu: +400 Altın!`);
      }
    }
    this.emitHudSnapshot();
  }

  public boardAndRecruitEnemy(): void {
    this.startBoardingBattle();
  }

  private isPlayerInCombat(): boolean {
    if (!this.playerShip) return false;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking || !e.isHostile) continue;
      if (Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z) < 220) return true;
    }
    return Boolean(this.fortSiegeHud);
  }

  public activateShipAbility(): void {
    if (this.shipyardMode || !this.playerShip || this.playerShip.sinking || this.abilityCd > 0 || this.abilityActiveTimer > 0) return;
    this.audio.unlock();

    const ship = this.playerShip;
    const ability = this.currentShipAbility;
    this.abilityActiveTimer = ability.duration;
    this.abilityCd = this.getShipAbilityMaxCd();
    this.audio.playAbilityActivate(ability.icon);

    const stormScale =
      (this.weather === 'storm' ? 1.85 : this.weather === 'rain' ? 1.25 : 1.0) *
      this.currentRegion.oceanWaveBoost;
    const wy = sampleGerstnerWave(ship.x, ship.z, this.clock.elapsedTime, stormScale).height;

    if (ability.instantHealPct > 0) {
      const healAmt = Math.round(ship.maxHp * (ability.instantHealPct / 100));
      this.applyShipHeal(ship, healAmt, false);
    }
    if (ability.resetWeaponCooldowns) {
      ship.broadsideTimer = 0;
      ship.heavyTimer = 0;
      ship.mortarTimer = 0;
      ship.chainTimer = 0;
      ship.fireTimer = 0;
      ship.grapeTimer = 0;
    }
    if (ability.revealWeakPoints) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.sinking && Math.hypot(e.x - ship.x, e.z - ship.z) <= 190) {
          e.weakPointTimer = Math.max(e.weakPointTimer, 5.5);
        }
      }
    }

    // 1) Schooner / Fast Raider: 'Rüzgâr Hamlesi' (+60% instant speed surge)
    if (ability.icon === 'wind' && ability.speedBoostPct >= 50) {
      ship.speed = Math.max(ship.speed, ship.stats.maxSpeed * 1.28);
      const fwdX = -Math.sin(ship.heading);
      const fwdZ = -Math.cos(ship.heading);
      this.vfx.spawnBowSpray(
        ship.x + fwdX * ship.spec.hullLength * 0.45,
        wy + 1.1,
        ship.z + fwdZ * ship.spec.hullLength * 0.45,
        fwdX * 9,
        3.5,
        fwdZ * 9,
        0.92
      );
    }

    // 2) Jackdaw / Brig: 'Jackdaw Ateş Çemberi' (360-degree close-range fiery ring explosion)
    if (ability.fireRingRadius && ability.fireRingDamage) {
      this.vfx.spawnFireRingBlast(ship.x, wy, ship.z, ability.fireRingRadius * 0.42);
      this.audio.playHeavyShotRoar(0.88);
      const dmg = Math.round(
        ability.fireRingDamage *
          (1 + (this.currentUpgrades.broadside - 1) * 0.16) *
          this.crewBonuses.broadsideMult
      );
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.sinking) continue;
        const dist = Math.hypot(e.x - ship.x, e.z - ship.z);
        if (dist <= ability.fireRingRadius) {
          const falloff = Math.max(0.58, 1 - (dist / ability.fireRingRadius) * 0.35);
          const hitDmg = Math.round(dmg * falloff);
          e.weakPointTimer = Math.max(e.weakPointTimer, 4.5);
          this.vfx.spawnShipHitEffect(e.x, wy + 2.8, e.z, true, true);
          this.damageShip(e, hitDmg, true, 'heavy');
        }
      }
      this.camShake = Math.max(this.camShake, 0.85);
    }

    // 3) Frigate: 'Zincirleme Yaylım' (3 continuous serial broadsides over 3 seconds)
    if (ability.serialVolleyCount && ability.serialVolleyCount > 0) {
      const camLook = this.getCameraLookDirXZ();
      const rightX = Math.cos(ship.heading);
      const rightZ = -Math.sin(ship.heading);
      this.serialVolleySide = camLook.x * rightX + camLook.z * rightZ >= 0 ? 'starboard' : 'port';
      this.serialVolleyInterval = ability.serialVolleyInterval || 1.0;
      this.serialVolleyRemaining = Math.max(0, ability.serialVolleyCount - 1);
      this.serialVolleyTimer = this.serialVolleyInterval;
      this.fireSerialAbilityVolley(ship, this.serialVolleySide);
    }

    // 4) Heavy Galleon / Man-O-War: 'Demir Kale' (80% damage resistance + radial heavy shrapnel blast)
    if (ability.shrapnelRadius && ability.shrapnelDamage) {
      this.vfx.spawnShrapnelBlast(ship.x, wy, ship.z);
      this.audio.playHeavyShotRoar(1.0);
      this.audio.playWoodCrack(true, 0.88);
      const dmg = Math.round(
        ability.shrapnelDamage *
          (1 + (this.currentUpgrades.hull - 1) * 0.15) *
          this.crewBonuses.broadsideMult
      );
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.sinking) continue;
        const dist = Math.hypot(e.x - ship.x, e.z - ship.z);
        if (dist <= ability.shrapnelRadius) {
          const falloff = Math.max(0.55, 1 - (dist / ability.shrapnelRadius) * 0.4);
          const hitDmg = Math.round(dmg * falloff);
          e.slowTimer = Math.max(e.slowTimer, 3.0);
          this.vfx.spawnShipHitEffect(e.x, wy + 2.6, e.z, true, false);
          this.damageShip(e, hitDmg, true, 'heavy');
        }
      }
      this.camShake = Math.max(this.camShake, 0.92);
    }

    if (ability.mortarStormCount > 0) {
      ship.model.root.updateMatrixWorld();
      _v1.copy(ship.model.mortarMuzzle).applyMatrix4(ship.model.root.matrixWorld);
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
        const vx = (tx - _v1.x) / flightTime;
        const vz = (tz - _v1.z) / flightTime;
        const vy = (0.3 - _v1.y + 0.5 * gravity * flightTime * flightTime) / flightTime;
        const hLen = Math.hypot(vx, vz) || 1;
        this.enqueueCannonShot({
          delay: m * 0.08,
          ship,
          localMuzzle: ship.model.mortarMuzzle,
          kind: 'mortar',
          fromPlayer: true,
          damage: Math.round(ship.stats.mortarDmg * 0.8),
          dirX: vx / hLen,
          dirY: 0.72,
          dirZ: vz / hLen,
          vx,
          vy,
          vz,
          gravity,
          aoeRadius: 15,
          flashScale: 2.2,
          recoilSide: 0,
        });
      }
      this.audio.playMortarFire(flightTime, 1.0, Math.min(2, ability.mortarStormCount));
    }

    this.camShake = Math.max(this.camShake, 0.55);
    this.crewFireTimer = 0.85;
    this.crewFireSide = 'both';
    this.crewReloadTimer = 1.9;
    this.showBanner(`${ability.name} Etkin!`);
  }

  private fireSerialAbilityVolley(ship: ActiveShip, fallbackSide: 'port' | 'starboard'): void {
    const camLook = this.getCameraLookDirXZ();
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);

    const nearest = this.findNearestEnemy(220);
    let chosenSide: 'port' | 'starboard' = fallbackSide;
    let aimDir: { x: number; z: number } | undefined;

    if (nearest) {
      const dx = nearest.x - ship.x;
      const dz = nearest.z - ship.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = dx / len;
      const nz = dz / len;
      const dotR = nx * rightX + nz * rightZ;
      if (Math.abs(dotR) > 0.22) {
        chosenSide = dotR >= 0 ? 'starboard' : 'port';
        aimDir = { x: nx, z: nz };
      } else {
        chosenSide = camLook.x * rightX + camLook.z * rightZ >= 0 ? 'starboard' : 'port';
      }
    } else {
      const dotCam = camLook.x * rightX + camLook.z * rightZ;
      chosenSide = dotCam >= 0 ? 'starboard' : 'port';
      if (Math.abs(dotCam) > 0.15) {
        aimDir = { x: camLook.x, z: camLook.z };
      }
    }

    this.launchBroadsideVolley(ship, chosenSide, aimDir);
    this.camShake = Math.max(this.camShake, 0.42);
  }

  private computeMortarTargetPosition(): THREE.Vector3 {
    return this.getCameraAimPoint(34, 200);
  }

  private launchBroadsideVolley(
    ship: ActiveShip,
    side: 'port' | 'starboard',
    aimDir?: { x: number; z: number },
    ammoOverride?: 'fire' | 'broadside' | 'heavy'
  ): void {
    const muzzles = side === 'port' ? ship.model.portMuzzles : ship.model.starboardMuzzles;
    const sign = side === 'port' ? -1 : 1;
    const rightX = Math.cos(ship.heading) * sign;
    const rightZ = -Math.sin(ship.heading) * sign;
    const baseDirX = aimDir ? aimDir.x : rightX;
    const baseDirZ = aimDir ? aimDir.z : rightZ;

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

    const isFireShot = ammoOverride === 'fire';
    const isHeavyOverride = ammoOverride === 'heavy';
    const shotKind: 'broadside' | 'heavy' | 'fire' = isFireShot
      ? 'fire'
      : isHeavyOverride || ship.flamingShots
      ? 'heavy'
      : 'broadside';
    const isFlaming = Boolean(ship.flamingShots) || isFireShot || isHeavyOverride;
    const staggerStep = Math.min(0.042, 0.34 / Math.max(1, muzzles.length));
    muzzles.forEach((localMuzzle, idx) => {
      const jitter = (Math.random() - 0.5) * 0.12;
      const cosJ = Math.cos(jitter);
      const sinJ = Math.sin(jitter);
      const dirX = baseDirX * cosJ - baseDirZ * sinJ;
      const dirZ = baseDirX * sinJ + baseDirZ * cosJ;
      const spd = isFlaming ? 74 + Math.random() * 10 : 68 + Math.random() * 8;

      this.enqueueCannonShot({
        delay: idx * staggerStep + Math.random() * 0.014,
        ship,
        localMuzzle,
        kind: shotKind,
        fromPlayer: ship.isPlayer || Boolean(ship.isAlly),
        flaming: isFlaming,
        damage: isFlaming ? Math.round(perBallDmg * 1.25) : perBallDmg,
        dirX,
        dirY: 0.09,
        dirZ,
        vx: dirX * spd,
        vy: 4.4 + Math.random() * 1.4,
        vz: dirZ * spd,
        gravity: 11.5,
        aoeRadius: isFlaming ? 3.2 : 2.2,
        flashScale: isFlaming ? 1.85 : 1.32,
        recoilSide: sign,
      });
    });

    // Fire matching side's swivel guns right along the rolling ripple
    if (ship.isPlayer && ship.model.swivelMuzzles.length > 0) {
      const swivels = ship.model.swivelMuzzles.filter((m) => (sign < 0 ? m.x < 0 : m.x > 0));
      swivels.forEach((localSwivel, sIdx) => {
        const jitter = (Math.random() - 0.5) * 0.16;
        const cosJ = Math.cos(jitter);
        const sinJ = Math.sin(jitter);
        const dirX = baseDirX * cosJ - baseDirZ * sinJ;
        const dirZ = baseDirX * sinJ + baseDirZ * cosJ;
        this.enqueueCannonShot({
          delay: (muzzles.length * 0.55 + sIdx) * staggerStep + 0.02,
          ship,
          localMuzzle: localSwivel,
          kind: 'broadside',
          fromPlayer: true,
          damage: Math.round(ship.stats.broadsideDmg * 0.35),
          dirX,
          dirY: 0.07,
          dirZ,
          vx: dirX * 76,
          vy: 3.8 + Math.random(),
          vz: dirZ * 76,
          gravity: 10.5,
          aoeRadius: 1.5,
          flashScale: 0.85,
          recoilSide: sign * 0.45,
        });
      });
    }

    if (ship.isPlayer) {
      this.crewFireTimer = 0.65;
      this.crewFireSide = side;
      this.crewReloadTimer = 2.0;
    }

    const isGrandSalvo = (ship.isPlayer && this.abilityActiveTimer > 0) || muzzles.length >= 8;
    // Synthesized pirate crew battle cry right before cannon thunder
    if ((ship.isPlayer || (ship.legendaryId && distToPlayer < 200)) && this.crewShoutCooldown <= 0) {
      this.audio.playCrewWarCry(atten * 0.92);
      this.crewShoutCooldown = 2.6;
    }
    this.audio.playCannonFire(muzzles.length, atten, staggerStep, isGrandSalvo, ship.isPlayer);
  }

  private enqueueCannonShot(cfg: {
    delay: number;
    ship: ActiveShip;
    localMuzzle: THREE.Vector3;
    kind: 'broadside' | 'heavy' | 'mortar' | 'chain' | 'fire' | 'grape';
    fromPlayer: boolean;
    flaming?: boolean;
    spawnsFireRing?: boolean;
    damage: number;
    dirX: number;
    dirY: number;
    dirZ: number;
    vx: number;
    vy: number;
    vz: number;
    gravity: number;
    aoeRadius: number;
    flashScale: number;
    recoilSide: number;
  }): void {
    let slot: QueuedShot | null = null;
    for (let i = 0; i < this.shotQueue.length; i++) {
      const idx = (this.shotQueueCursor + i) % this.shotQueue.length;
      if (!this.shotQueue[idx].active) {
        slot = this.shotQueue[idx];
        this.shotQueueCursor = (idx + 1) % this.shotQueue.length;
        break;
      }
    }
    if (!slot) {
      slot = this.shotQueue[this.shotQueueCursor];
      this.shotQueueCursor = (this.shotQueueCursor + 1) % this.shotQueue.length;
    }

    slot.active = true;
    slot.delay = cfg.delay;
    slot.ship = cfg.ship;
    slot.localMuzzle.copy(cfg.localMuzzle);
    slot.kind = cfg.kind;
    slot.fromPlayer = cfg.fromPlayer;
    slot.flaming = Boolean(cfg.flaming);
    slot.spawnsFireRing = Boolean(cfg.spawnsFireRing);
    slot.damage = cfg.damage;
    slot.dirX = cfg.dirX;
    slot.dirY = cfg.dirY;
    slot.dirZ = cfg.dirZ;
    slot.vx = cfg.vx;
    slot.vy = cfg.vy;
    slot.vz = cfg.vz;
    slot.gravity = cfg.gravity;
    slot.aoeRadius = cfg.aoeRadius;
    slot.flashScale = cfg.flashScale;
    slot.recoilSide = cfg.recoilSide;
  }

  private updateQueuedShots(dt: number): void {
    for (let i = 0; i < this.shotQueue.length; i++) {
      const q = this.shotQueue[i];
      if (!q.active) continue;
      q.delay -= dt;
      if (q.delay > 0) continue;

      q.active = false;
      const ship = q.ship;
      q.ship = null;
      if (!ship || ship.sinking) continue;

      ship.model.root.updateMatrixWorld();
      _v1.copy(q.localMuzzle).applyMatrix4(ship.model.root.matrixWorld);

      this.spawnProjectilePooled(
        q.kind,
        q.fromPlayer,
        q.damage,
        _v1.x,
        _v1.y,
        _v1.z,
        q.vx,
        q.vy,
        q.vz,
        q.gravity,
        q.aoeRadius,
        q.flaming,
        Boolean(q.spawnsFireRing)
      );

      const shipVelX = -Math.sin(ship.heading) * ship.speed;
      const shipVelZ = -Math.cos(ship.heading) * ship.speed;
      const isHeavyBlast = q.kind === 'heavy' || q.kind === 'mortar';
      this.vfx.spawnMuzzleBlast(
        _v1.x,
        _v1.y,
        _v1.z,
        q.dirX,
        q.dirY,
        q.dirZ,
        q.flashScale,
        shipVelX,
        shipVelZ,
        isHeavyBlast
      );

      const distSqToCam = _v1.distanceToSquared(this.camera.position);
      if (distSqToCam < 240 * 240) {
        this.vfx.triggerFlashLight(
          _v1.x + q.dirX * 0.4,
          _v1.y + 0.25,
          _v1.z + q.dirZ * 0.4,
          isHeavyBlast ? 18 : 12,
          isHeavyBlast ? 0.16 : 0.12,
          0xffa438
        );
      }

      if (ship.isPlayer) {
        this.camShake = Math.max(this.camShake, isHeavyBlast ? 0.26 : 0.16);
      } else if (distSqToCam < 95 * 95) {
        const prox = 1 - Math.sqrt(distSqToCam) / 95;
        this.camShake = Math.max(this.camShake, (isHeavyBlast ? 0.22 : 0.13) * prox);
      }

      // Apply authentic ship recoil sway impulse per fired gun
      if (q.recoilSide !== 0) {
        ship.recoilRollVel += -q.recoilSide * 0.21;
      } else {
        ship.recoilPitchVel += q.kind === 'mortar' ? -0.18 : 0.14;
      }
    }
  }

  private spawnProjectilePooled(
    kind: 'broadside' | 'heavy' | 'mortar' | 'chain' | 'fire' | 'grape',
    fromPlayer: boolean,
    damage: number,
    ox: number,
    oy: number,
    oz: number,
    vx: number,
    vy: number,
    vz: number,
    gravity: number,
    aoeRadius: number,
    flaming = false,
    spawnsFireRing = false
  ): void {
    let slot: Projectile | null = null;
    for (let i = 0; i < this.projectilePool.length; i++) {
      const idx = (this.projectileCursor + i) % this.projectilePool.length;
      if (!this.projectilePool[idx].active) {
        slot = this.projectilePool[idx];
        this.projectileCursor = (idx + 1) % this.projectilePool.length;
        break;
      }
    }
    if (!slot) {
      slot = this.projectilePool[this.projectileCursor];
      this.projectileCursor = (this.projectileCursor + 1) % this.projectilePool.length;
    }

    const geo =
      kind === 'mortar'
        ? this.mortarShellGeo
        : kind === 'grape'
        ? this.grapeGeo
        : kind === 'heavy' || kind === 'fire' || flaming
        ? this.heavyBallGeo
        : kind === 'chain'
        ? this.chainGeo
        : this.ballGeo;
    const mat =
      kind === 'mortar'
        ? this.mortarMat
        : kind === 'fire'
        ? this.fireBallMat
        : kind === 'grape'
        ? this.grapeMat
        : kind === 'heavy'
        ? this.heavyMat
        : kind === 'chain'
        ? this.chainMat
        : flaming
        ? this.fireBallMat
        : this.ballMat;

    slot.mesh.geometry = geo;
    slot.mesh.material = mat;
    slot.mesh.rotation.set(0, 0, kind === 'chain' ? Math.PI * 0.5 : 0);
    slot.mesh.position.set(ox, oy, oz);
    slot.mesh.visible = true;

    slot.active = true;
    slot.kind = kind;
    slot.fromPlayer = fromPlayer;
    slot.flaming = flaming || kind === 'fire' || kind === 'mortar';
    slot.spawnsFireRing = spawnsFireRing;
    slot.damage = damage;
    slot.pos.set(ox, oy, oz);
    slot.vel.set(vx, vy, vz);
    slot.gravity = gravity;
    slot.age = 0;
    slot.maxAge = kind === 'grape' ? 1.35 : 5.0;
    slot.aoeRadius = aoeRadius;
    slot.trailTimer = 0;
  }

  private spawnBurningSeaRing(x: number, z: number, radius = 13.5, duration = 10.0): void {
    let slot = this.burningSeaZones.find((s) => !s.active);
    if (!slot) {
      // Recycle oldest expiring zone if pool is full
      slot = this.burningSeaZones[0];
      for (let i = 1; i < this.burningSeaZones.length; i++) {
        if (this.burningSeaZones[i].timer < slot.timer) {
          slot = this.burningSeaZones[i];
        }
      }
    }
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.radius = radius;
    slot.timer = duration;
    slot.maxDuration = duration;
    slot.vfxTimer = 0.05;
    slot.dmgTimer = 0.15;
    slot.mesh.scale.set(radius * 2, 1, radius * 2);
    slot.mesh.visible = true;
    slot.mat.uniforms.uFade.value = 1.0;
  }

  private updateBurningSeaZones(dt: number, elapsed: number, stormScale: number): void {
    this.burningOilWarnCooldown = Math.max(0, this.burningOilWarnCooldown - dt);
    for (let i = 0; i < this.burningSeaZones.length; i++) {
      const z = this.burningSeaZones[i];
      if (!z.active) continue;
      z.timer -= dt;
      if (z.timer <= 0) {
        z.active = false;
        z.mesh.visible = false;
        continue;
      }
      const wy = sampleGerstnerWave(z.x, z.z, elapsed, stormScale).height;
      z.mesh.position.set(z.x, wy + 0.34, z.z);
      z.mat.uniforms.uTime.value = elapsed + i * 0.7;
      z.mat.uniforms.uFade.value = THREE.MathUtils.clamp(z.timer / 1.4, 0, 1);

      z.vfxTimer -= dt;
      if (z.vfxTimer <= 0) {
        z.vfxTimer = this.isLowSpec ? 0.24 : 0.13;
        const ang = Math.random() * Math.PI * 2;
        const rad = (0.45 + Math.random() * 0.5) * z.radius;
        const fx = z.x + Math.cos(ang) * rad;
        const fz = z.z + Math.sin(ang) * rad;
        const fwy = sampleGerstnerWave(fx, fz, elapsed, stormScale).height;
        this.vfx.spawnDamageFire(fx, fwy + 0.45, fz, true, 1.35);
      }

      z.dmgTimer -= dt;
      if (z.dmgTimer <= 0) {
        z.dmgTimer = 0.5;
        const rSq = z.radius * z.radius;
        if (this.playerShip && !this.playerShip.sinking) {
          const pdx = this.playerShip.x - z.x;
          const pdz = this.playerShip.z - z.z;
          if (pdx * pdx + pdz * pdz <= rSq) {
            this.damageShip(this.playerShip, 22, false, 'fire');
            this.playerShip.burnTimer = Math.max(this.playerShip.burnTimer || 0, 2.2);
            this.playerShip.burnDps = 22;
            this.vfx.spawnDamageFire(this.playerShip.x, wy + 1.8, this.playerShip.z, true, 1.25);
            if (this.burningOilWarnCooldown <= 0) {
              this.showBanner('Yanan ateş halkasının içindesin! Uzaklaş!');
              this.burningOilWarnCooldown = 2.6;
            }
          }
        }
        for (let a = 0; a < this.allies.length; a++) {
          const ally = this.allies[a];
          if (ally.sinking) continue;
          const adx = ally.x - z.x;
          const adz = ally.z - z.z;
          if (adx * adx + adz * adz <= rSq) {
            this.damageShip(ally, 18, false, 'fire');
            ally.burnTimer = Math.max(ally.burnTimer || 0, 2.0);
            ally.burnDps = 18;
          }
        }
      }
    }
  }

  private spawnWaterSplash(x: number, y: number, z: number, big: boolean, intensityOverride?: number): void {
    const intensity = intensityOverride ?? (big ? 2.25 : 1.0);
    this.vfx.spawnWaterSplash(x, y, z, intensity);
  }

  private findNearestEnemy(maxRange: number): ActiveShip | null {
    let best: ActiveShip | null = null;
    let bestDistSq = maxRange * maxRange;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking || (e.bossStealthAlpha ?? 1) < 0.35) continue;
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

  private applyShipStealthOpacity(ship: ActiveShip, alpha: number): void {
    const safeAlpha = Number.isFinite(alpha) ? alpha : 1.0;
    const clamped = THREE.MathUtils.clamp(safeAlpha, 0.24, 1.0);
    const mats = ship.model.disposables.materials;
    if (!ship.bossStealthInit) {
      ship.bossStealthInit = true;
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i] as THREE.Material & {
          opacity?: number;
          transparent?: boolean;
          depthWrite?: boolean;
        };
        const rawOp = typeof m.opacity === 'number' && Number.isFinite(m.opacity) && m.opacity > 0 ? m.opacity : 1.0;
        m.userData._baseOpacity = rawOp;
        m.userData._baseTransparent = Boolean(m.transparent);
        m.userData._baseDepthWrite = typeof m.depthWrite === 'boolean' ? m.depthWrite : true;
      }
    }
    const stealthActive = clamped < 0.985;
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as THREE.Material & {
        opacity?: number;
        transparent?: boolean;
        depthWrite?: boolean;
        needsUpdate?: boolean;
      };
      const baseOp = typeof m.userData._baseOpacity === 'number' && Number.isFinite(m.userData._baseOpacity)
        ? (m.userData._baseOpacity as number)
        : 1.0;
      const baseTr = Boolean(m.userData._baseTransparent);
      const baseDw = m.userData._baseDepthWrite !== false;
      const wantTr = baseTr || stealthActive;
      if (m.transparent !== wantTr) {
        m.transparent = wantTr;
        m.needsUpdate = true;
      }
      if (typeof m.opacity === 'number') {
        m.opacity = stealthActive ? baseOp * clamped : baseOp;
      }
      if (typeof m.depthWrite === 'boolean') {
        m.depthWrite = stealthActive ? clamped > 0.55 : baseDw;
      }
    }
    if (ship.powderBarrels && clamped < 0.45) {
      for (let b = 0; b < ship.powderBarrels.length; b++) {
        ship.powderBarrels[b].mesh.visible = false;
      }
    }
  }

  private showBanner(msg: string): void {
    this.eventBanner = msg;
    this.eventBannerTimer = 3.5;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 1);
    this.camera.aspect = w / h;
    // Slightly wider panoramic FOV in landscape mode
    this.camera.fov = w > h ? 60 : 56;
    this.camera.updateProjectionMatrix();
    this.applyQualityPixelRatio();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    if (this.enhancePass) {
      const pr = this.renderer.getPixelRatio();
      const rtW = Math.max(1, Math.floor(w * pr));
      const rtH = Math.max(1, Math.floor(h * pr));
      this.enhancePass.uniforms.uResolution.value.set(rtW, rtH);
      if (this.fxaaPass) {
        this.fxaaPass.uniforms['resolution'].value.set(1 / rtW, 1 / rtH);
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.audio.unlock();
    if (this.shipyardMode) return;
    const code = e.code;
    this.keys.add(code);
    if (code === 'Escape' && this.mortarAimActive) {
      this.cancelMortarAim();
      return;
    }
    if (code === 'Space') {
      e.preventDefault();
      if (this.mortarAimActive) {
        this.confirmMortarFire();
      } else {
        this.fireBroadside('auto');
      }
    } else if (code === 'KeyQ') {
      this.fireBroadside('port');
    } else if (code === 'KeyE') {
      this.fireBroadside('starboard');
    } else if (code === 'Digit1') {
      this.setSelectedAmmo('fire');
    } else if (code === 'Digit2') {
      this.setSelectedAmmo('chain');
    } else if (code === 'Digit3') {
      this.setSelectedAmmo('grape');
    } else if (code === 'Digit4') {
      this.setSelectedAmmo('heavy');
    } else if (code === 'KeyF') {
      this.fireHeavyCannons();
    } else if (code === 'KeyR') {
      if (!e.repeat && !this.mortarKeyHeld) {
        this.mortarKeyHeld = true;
        this.beginMortarAim();
      }
    } else if (code === 'KeyC') {
      this.fireChainShot();
    } else if (code === 'KeyB' || code === 'ShiftLeft') {
      this.activateBrace();
    } else if (code === 'KeyT') {
      this.activateVolleyReset();
    } else if (code === 'KeyG') {
      this.startBoardingBattle();
    } else if (code === 'KeyX') {
      this.fireSwivelGun();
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
    if (e.code === 'KeyR' && this.mortarKeyHeld) {
      this.mortarKeyHeld = false;
      if (this.mortarAimActive) {
        this.confirmMortarFire();
      }
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    if (this.contextLost || this.renderer.getContext().isContextLost()) {
      if (!this.contextLost) {
        this.contextLost = true;
        this.callbacks.onContextLost(true);
      }
      return;
    }

    if (!this.isSoftwareGl && this.graphics.fpsCap > 0) {
      const nowMs = performance.now();
      const minIntervalMs = 1000 / this.graphics.fpsCap;
      if (this.lastRenderTimeMs > 0 && nowMs - this.lastRenderTimeMs < minIntervalMs - 0.8) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
      this.lastRenderTimeMs = nowMs;
    }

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

    let princeFogActive = false;
    let stormFortressActive = false;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.sinking) continue;
      if (en.legendaryArchetype === 'hms_prince' && en.legendaryState === 'combat') {
        const pdx = en.x - this.playerShip.x;
        const pdz = en.z - this.playerShip.z;
        if (pdx * pdx + pdz * pdz <= 680 * 680) {
          princeFogActive = true;
        }
      } else if (en.legendaryArchetype === 'storm_fortress') {
        const sdx = en.x - this.playerShip.x;
        const sdz = en.z - this.playerShip.z;
        if (sdx * sdx + sdz * sdz <= 720 * 720) {
          stormFortressActive = true;
        }
      }
    }

    const bossWeatherOverride =
      princeFogActive || stormFortressActive
        ? {
            ...(princeFogActive ? { fogFactorMin: 0.86, fogDensityMin: 0.0042 } : {}),
            ...(stormFortressActive
              ? {
                  stormFactorMin: 1.0,
                  rainFactorMin: 0.92,
                  waveScaleMin: 1.78,
                  windMin: 1.22,
                  lightningFast: true,
                }
              : {}),
          }
        : undefined;

    _v1.set(this.playerShip.x, 0, this.playerShip.z);
    this.camera.getWorldDirection(_v2);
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
      },
      _v2,
      bossWeatherOverride
    );

    const atm = this.skyWeather.state;
    const baseExposure = THREE.MathUtils.clamp(this.graphics.exposure, 0.75, 1.6);
    this.renderer.toneMappingExposure = baseExposure + atm.lightningFlash * 0.24;

    this.updateWindState(elapsed, atm.stormFactor, atm.windGust);

    const lanternGlow = THREE.MathUtils.lerp(0.45, 2.8, atm.nightFactor);
    this.world.beaconMats.forEach((m) => {
      m.emissiveIntensity = lanternGlow * 1.15;
    });

    if (this.portCities) {
      this.portCities.update(
        dt,
        elapsed,
        atm.stormFactor,
        atm.nightFactor,
        this.playerShip.x,
        this.playerShip.z
      );
      const safePort = this.portCities.checkSafeHarbor(this.playerShip.x, this.playerShip.z);
      this.safeHarborName = safePort ? safePort.name : null;
      const dockCand = this.portCities.checkDockingCandidate(this.playerShip.x, this.playerShip.z);
      this.dockablePort = dockCand
        ? {
            id: dockCand.def.id,
            name: dockCand.def.name,
            subtitle: dockCand.def.subtitle,
            themeColor: dockCand.def.themeColor,
            hostile: dockCand.hostile,
          }
        : null;
      this.inHostilePortRange = this.portCities.isNearAnyHostilePort(this.playerShip.x, this.playerShip.z);
    }

    const regionWaveScale = atm.stormWaveScale * this.currentRegion.oceanWaveBoost;
    const env = this.oceanEnvParams;
    env.sunDir.copy(atm.sunDir);
    env.moonDir.copy(atm.moonDir);
    env.sunColor.copy(atm.sunColor);
    env.skyHorizon.copy(atm.skyHorizon);
    env.skyZenith.copy(atm.skyZenith);
    env.fogColor.copy(atm.fogColor);
    env.fogDensity = atm.fogDensity;
    env.nightFactor = atm.nightFactor;
    env.sunsetFactor = atm.sunsetFactor;
    env.stormFactor = atm.stormFactor;
    env.rainIntensity = atm.rainFactor;
    env.cloudCover = atm.cloudCover;
    env.fogFactor = atm.fogFactor;
    env.lightningFlash = atm.lightningFlash;
    env.lightningDir.copy(atm.lightningDir);

    if (this.shipyardMode || this.portModalOpen) {
      // Ensure legendary battle music stops cleanly when entering Shipyard or Port menu
      if (this.bossMusic.isPlaying) {
        this.bossMusic.stop();
      }
      if (this.bossMusic.isAudible) {
        this.bossMusic.update(dt, this.audio.getAudioRouting());
      }
      // Safe harbor showcase / docked city menu: gently bob ship, pause combat & movement
      if (this.shipyardMode) {
        this.playerShip.sailDeploy = THREE.MathUtils.damp(this.playerShip.sailDeploy, 1.0, 4.5, dt);
      } else {
        this.playerShip.sailDeploy = THREE.MathUtils.damp(this.playerShip.sailDeploy, 0.0, 4.5, dt);
      }
      const dockedWaveScale = regionWaveScale * 0.55;
      env.stormScale = dockedWaveScale;
      this.applyShipWavePhysics(this.playerShip, dt, elapsed, dockedWaveScale, atm.nightFactor, 0);
      this.world.updateWind(elapsed, Math.min(1.0, atm.stormFactor * atm.windGust), atm.nightFactor);

      const playerFwdX = -Math.sin(this.playerShip.heading);
      const playerFwdZ = -Math.cos(this.playerShip.heading);
      this.ocean.setOtherShipWakes(this.secondaryWakePool, 0);
      this.ocean.update(
        elapsed,
        this.playerShip.x,
        this.playerShip.z,
        playerFwdX,
        playerFwdZ,
        0,
        this.playerShip.spec.hullWidth * 0.5,
        this.playerShip.spec.hullLength * 0.5,
        env
      );

      const windSpeed = (3.6 + atm.stormFactor * 11.5) * atm.windGust;
      this.vfx.update(
        dt,
        elapsed,
        dockedWaveScale,
        Math.sin(this.windDirAngle) * windSpeed,
        -Math.cos(this.windDirAngle) * windSpeed,
        atm.fogColor,
        atm.fogDensity,
        atm.sunDir,
        atm.nightFactor
      );
      this.updateCamera(dt);
    } else {
      env.stormScale = regionWaveScale;
      const targetTimeScale = this.mortarAimActive && !this.playerShip.sinking ? 0.38 : 1.0;
      this.mortarTimeScale = THREE.MathUtils.damp(this.mortarTimeScale, targetTimeScale, 9.0, dt);
      const simDt = dt * this.mortarTimeScale;
      this.updatePlayerShip(simDt, elapsed, regionWaveScale, atm.nightFactor);

      // Stream infinite ocean island sectors around the player & keep nearest shores synced
      if (this.world.update(this.playerShip.x, this.playerShip.z)) {
        this.ocean.setIslands(this.world.islands, this.playerShip.x, this.playerShip.z);
      }
      this.world.updateWind(elapsed, Math.min(1.4, atm.stormFactor * atm.windGust), atm.nightFactor);

      const playerFwdX = -Math.sin(this.playerShip.heading);
      const playerFwdZ = -Math.cos(this.playerShip.heading);
      const playerSpeedRatio = this.playerShip.speed / Math.max(1, this.playerShip.stats.maxSpeed);

      let wakeCount = 0;
      for (let ei = 0; ei < this.enemies.length && wakeCount < 3; ei++) {
        const e = this.enemies[ei];
        if (e.sinking) continue;
        const sr = e.speed / Math.max(1, e.stats.maxSpeed);
        if (sr < 0.08) continue;
        const dSq =
          (e.x - this.playerShip.x) * (e.x - this.playerShip.x) +
          (e.z - this.playerShip.z) * (e.z - this.playerShip.z);
        if (dSq > 380 * 380) continue;
        const slot = this.secondaryWakePool[wakeCount++];
        slot.x = e.x;
        slot.z = e.z;
        slot.fwdX = -Math.sin(e.heading);
        slot.fwdZ = -Math.cos(e.heading);
        slot.halfWidth = e.spec.hullWidth * 0.5;
        slot.halfLength = e.spec.hullLength * 0.5;
        slot.speedRatio = sr;
      }
      for (let ai = 0; ai < this.allies.length && wakeCount < 3; ai++) {
        const a = this.allies[ai];
        if (a.sinking) continue;
        const sr = a.speed / Math.max(1, a.stats.maxSpeed);
        if (sr < 0.08) continue;
        const dSq =
          (a.x - this.playerShip.x) * (a.x - this.playerShip.x) +
          (a.z - this.playerShip.z) * (a.z - this.playerShip.z);
        if (dSq > 340 * 340) continue;
        const slot = this.secondaryWakePool[wakeCount++];
        slot.x = a.x;
        slot.z = a.z;
        slot.fwdX = -Math.sin(a.heading);
        slot.fwdZ = -Math.cos(a.heading);
        slot.halfWidth = a.spec.hullWidth * 0.5;
        slot.halfLength = a.spec.hullLength * 0.5;
        slot.speedRatio = sr;
      }
      this.ocean.setOtherShipWakes(this.secondaryWakePool, wakeCount);

      this.ocean.update(
        elapsed,
        this.playerShip.x,
        this.playerShip.z,
        playerFwdX,
        playerFwdZ,
        playerSpeedRatio,
        this.playerShip.spec.hullWidth * 0.5,
        this.playerShip.spec.hullLength * 0.5,
        env
      );

      this.sailChangeAnimTimer = Math.max(0, this.sailChangeAnimTimer - dt);
      this.crewFireTimer = Math.max(0, this.crewFireTimer - dt);
      this.crewReloadTimer = Math.max(0, this.crewReloadTimer - dt);
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);

      this.seaHazards.update(
        dt,
        elapsed,
        this.playerShip.x,
        this.playerShip.z,
        atm.stormFactor,
        atm.nightFactor,
        atm.fogColor,
        atm.fogDensity,
        atm.lightningFlash,
        regionWaveScale,
        this.camera.position.x,
        this.camera.position.z
      );

      this.updateAllies(simDt, elapsed, regionWaveScale, atm.nightFactor);
      this.updateEnemies(simDt, elapsed, regionWaveScale, atm.nightFactor);

      this.volleyResetCd = Math.max(0, this.volleyResetCd - dt);
      this.foghornCooldown = Math.max(0, this.foghornCooldown - dt);

      // Update Fog of War exploration cells (1000m grid covering -10,000..+10,000)
      const cx = Math.floor(this.playerShip.x / 1000);
      const cz = Math.floor(this.playerShip.z / 1000);
      const cellKey = `${cx}_${cz}`;
      if (cellKey !== this.lastExploredKey) {
        this.lastExploredKey = cellKey;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const k = `${cx + dx}_${cz + dz}`;
            if (!this.exploredSet.has(k)) {
              this.exploredSet.add(k);
              this.callbacks.onExploredCell?.(k);
            }
          }
        }
      }

      // Dynamic Legendary Ship intro cutscene & battle music using the currently active player ship
      this.syncLegendaryAudioAndCutscene(dt, false);

      // Sea Shanties auto-play out of combat at Full Sail (silenced during boss music & cutscenes)
      const inCombatNow = this.isPlayerInCombat();
      this.shantyPlayer.update(
        dt,
        !inCombatNow &&
          !this.bossMusic.isAudible &&
          !this.cutsceneState &&
          this.sailLevel === 2 &&
          !this.playerShip.sinking &&
          !this.shipyardMode &&
          !this.portModalOpen &&
          !this.boardingTargetShip,
        this.audio.getAudioRouting()
      );

      this.updateGrappleRopes();

      // Update Coastal Capturable Enemy/Friendly Forts
      if (this.fortCapture) {
        const fortRes = this.fortCapture.update(
          dt,
          elapsed,
          this.playerShip.x,
          this.playerShip.z,
          this.playerShip.sinking,
          this.enemies,
          (req) => {
            const flightTime = 1.65;
            const gravity = 28;
            const vx = (req.targetX - req.x) / flightTime;
            const vz = (req.targetZ - req.z) / flightTime;
            const vy = (0.3 - req.y + 0.5 * gravity * flightTime * flightTime) / flightTime;
            const hLen = Math.hypot(vx, vz) || 1;
            const distToCam = Math.hypot(req.x - this.camera.position.x, req.z - this.camera.position.z);
            const atten = Math.max(0.18, 1 - distToCam / 260);
            this.vfx.spawnMuzzleBlast(req.x, req.y, req.z, vx / hLen, 0.72, vz / hLen, 1.8, 0, 0, true);
            if (distToCam < 240) {
              this.vfx.triggerFlashLight(req.x, req.y + 0.5, req.z, 18, 0.16, 0xffa438);
            }
            this.audio.playMortarFire(flightTime, atten);
            this.spawnProjectilePooled(
              'mortar',
              req.friendly,
              req.damage,
              req.x,
              req.y,
              req.z,
              vx,
              vy,
              vz,
              gravity,
              req.friendly ? 14.5 : 12.5
            );
          },
          (sx, sy, sz) => {
            this.vfx.spawnDamageSmoke(sx, sy, sz, true, 1.25);
          }
        );
        this.fortSiegeHud = fortRes.siegeHud;
        if (fortRes.nearbyRepairFort && !this.playerShip.sinking) {
          if (this.playerShip.hp < this.playerShip.maxHp) {
            this.applyShipHeal(this.playerShip, 18 * dt, false);
          }
          if (this.heavyAmmo < this.playerShip.stats.heavyMaxAmmo) {
            this.heavyAmmo = this.playerShip.stats.heavyMaxAmmo;
          }
        }
      }

      // Update Shipwreck Salvage sites (3s slow-down inside golden light beam)
      if (this.shipwrecks) {
        const wRes = this.shipwrecks.update(
          dt,
          elapsed,
          this.playerShip.x,
          this.playerShip.z,
          this.sailLevel,
          this.playerShip.sinking
        );
        this.salvageHud = wRes.salvageHud;
        if (wRes.completedSite) {
          const site = wRes.completedSite;
          const repairAmt = Math.round(this.playerShip.maxHp * 0.35);
          this.applyShipHeal(this.playerShip, repairAmt, false);
          this.audio.playGoldChime();
          this.callbacks.onWreckSalvaged?.(site.id, site.name, site.rewardGold, site.hasBlueprint);
          this.showBanner(
            site.hasBlueprint
              ? `${site.name} çıkarıldı! +${site.rewardGold} Altın, Tamir & Nadir Gemi Planı!`
              : `${site.name} çıkarıldı! +${site.rewardGold} Altın & Gövde Tamiri!`
          );
        }
      }

      // V-shaped bow foam & speed-proportional stern wake trails for ALL moving ships
      this.wakeFoamTimer -= dt;
      if (this.wakeFoamTimer <= 0) {
        this.wakeFoamTimer = this.isLowSpec ? 0.16 : 0.105;
        const pSpdR = this.playerShip.speed / Math.max(1, this.playerShip.stats.maxSpeed);
        if (!this.playerShip.sinking && pSpdR > 0.14) {
          const wy = sampleGerstnerWave(this.playerShip.x, this.playerShip.z, elapsed, regionWaveScale).height;
          this.vfx.spawnShipWakeFoam(
            this.playerShip.x,
            wy,
            this.playerShip.z,
            this.playerShip.heading,
            this.playerShip.spec.hullWidth * 0.5,
            this.playerShip.spec.hullLength * 0.5,
            pSpdR,
            1.0
          );
        }
        for (let ai = 0; ai < this.allies.length; ai++) {
          const a = this.allies[ai];
          if (a.sinking) continue;
          const sr = a.speed / Math.max(1, a.stats.maxSpeed);
          if (sr < 0.18) continue;
          const d = Math.hypot(a.x - this.playerShip.x, a.z - this.playerShip.z);
          if (d > 260) continue;
          const wy = sampleGerstnerWave(a.x, a.z, elapsed, regionWaveScale).height;
          this.vfx.spawnShipWakeFoam(
            a.x,
            wy,
            a.z,
            a.heading,
            a.spec.hullWidth * 0.5,
            a.spec.hullLength * 0.5,
            sr,
            1.0
          );
        }
        for (let ei = 0; ei < this.enemies.length; ei++) {
          const e = this.enemies[ei];
          if (e.sinking) continue;
          const sr = e.speed / Math.max(1, e.stats.maxSpeed);
          if (sr < 0.16) continue;
          const d = Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z);
          if (d > 290) continue;
          const wy = sampleGerstnerWave(e.x, e.z, elapsed, regionWaveScale).height;
          this.vfx.spawnShipWakeFoam(
            e.x,
            wy,
            e.z,
            e.heading,
            e.spec.hullWidth * 0.5,
            e.spec.hullLength * 0.5,
            sr,
            e.legendaryScale || 1.0
          );
        }
      }

      // Legendary Ship Foghorn & Rhythmic War Drums when approaching a Legendary Boss or Enemy Fort Siege
      let minLegDist = Infinity;
      for (let ei = 0; ei < this.enemies.length; ei++) {
        const e = this.enemies[ei];
        if (!e.sinking && e.legendaryId) {
          const d = Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z);
          if (d < minLegDist) minLegDist = d;
        }
      }
      const nearBoss = minLegDist < 260 && !this.playerShip.sinking;
      if (nearBoss && !this.foghornWasNearBoss && this.foghornCooldown <= 0) {
        this.audio.playLegendaryFoghorn(Math.max(0.45, 1 - minLegDist / 290));
        this.foghornCooldown = 28;
      }
      this.foghornWasNearBoss = nearBoss;

      const underFortSiege = Boolean(this.fortSiegeHud && !this.fortSiegeHud.captured);
      if ((nearBoss || underFortSiege) && !this.playerShip.sinking) {
        this.warDrumTimer -= dt;
        if (this.warDrumTimer <= 0) {
          const atten = nearBoss ? Math.max(0.35, 1 - minLegDist / 300) : 0.42;
          const isAccent = Math.floor(elapsed * 1.1) % 2 === 0;
          this.audio.playWarDrumBeat(isAccent, atten);
          this.warDrumTimer = nearBoss ? 0.92 : 1.18;
        }
      }

      // Hostile port fortress defense cannons firing back at player
      if (this.portCities) {
        const fortShots = this.portCities.evaluateDefenseShots(
          dt,
          this.playerShip.x,
          this.playerShip.z,
          this.playerShip.sinking
        );
        for (let fi = 0; fi < fortShots.length; fi++) {
          const fs = fortShots[fi];
          this.vfx.spawnMuzzleBlast(fs.x, fs.y, fs.z, fs.dirX, fs.dirY, fs.dirZ, 1.35, 0, 0, true);
          if (Math.hypot(fs.x - this.camera.position.x, fs.z - this.camera.position.z) < 240) {
            this.vfx.triggerFlashLight(fs.x, fs.y + 0.4, fs.z, 14, 0.14, 0xffa438);
          }
          this.audio.playCannonFire(1, 0.72, 0.04, false);
          this.spawnProjectilePooled(
            'heavy',
            false,
            fs.damage,
            fs.x,
            fs.y,
            fs.z,
            fs.dirX * 86,
            fs.dirY * 54,
            fs.dirZ * 86,
            24,
            0
          );
        }
      }

      // Wave intermission timer (15s breathing room to gather loot or upgrade at Shipyard)
      if (!this.playerShip.sinking) {
        const activeWaveEnemies = this.countActiveWaveEnemies();
        if (activeWaveEnemies === 0) {
          if (this.waveIntermissionTimer <= 0) {
            this.waveIntermissionTimer = 15.0;
            this.showBanner(`Dalga ${this.currentWave} temizlendi! 15 sn hazırlık süresi`);
          } else {
            this.waveIntermissionTimer -= dt;
            if (this.waveIntermissionTimer <= 0) {
              this.spawnWave(this.currentWave + 1);
            }
          }
        } else if (this.waveIntermissionTimer > 0) {
          this.waveIntermissionTimer = 0;
        }
      }

      this.updateQueuedShots(simDt);
      this.updateProjectiles(simDt, elapsed, regionWaveScale);
      this.updateBurningSeaZones(simDt, elapsed, regionWaveScale);

      const windSpeed = (3.6 + atm.stormFactor * 11.5) * atm.windGust;
      const vfxWindX = Math.sin(this.windDirAngle) * windSpeed;
      const vfxWindZ = -Math.cos(this.windDirAngle) * windSpeed;
      this.vfx.update(
        simDt,
        elapsed,
        regionWaveScale,
        vfxWindX,
        vfxWindZ,
        atm.fogColor,
        atm.fogDensity,
        atm.sunDir,
        atm.nightFactor
      );

      this.updateLoots(simDt, elapsed, regionWaveScale);
      this.updateAimIndicators(elapsed, regionWaveScale);
      this.updateCamera(dt);
    }

    if (this.deckCrew && this.playerShip) {
      const pSpeedR = this.shipyardMode
        ? 0
        : this.playerShip.speed / Math.max(1, this.playerShip.stats.maxSpeed);
      this.deckCrew.update(elapsed, {
        steer: this.shipyardMode ? 0 : this.currentSteer,
        sailChangeTimer: this.shipyardMode ? 0 : this.sailChangeAnimTimer,
        fireRecoilTimer: this.shipyardMode ? 0 : this.crewFireTimer,
        fireSide: this.crewFireSide,
        reloadTimer: this.shipyardMode ? 0 : this.crewReloadTimer,
        braceActive: !this.shipyardMode && this.playerBraceTimer > 0,
        onFire: this.playerShip.hp / Math.max(1, this.playerShip.maxHp) < 0.45,
        speedRatio: pSpeedR,
      });
    }

    const playerFwdX = -Math.sin(this.playerShip.heading);
    const playerFwdZ = -Math.cos(this.playerShip.heading);

    const speedRatio = this.shipyardMode
      ? 0
      : this.playerShip.speed / Math.max(1, this.playerShip.stats.maxSpeed);
    if (!this.shipyardMode && speedRatio > 0.18 && !this.playerShip.sinking) {
      this.bowSprayTimer -= dt;
      if (this.bowSprayTimer <= 0) {
        const stormBoost = atm.stormFactor;
        this.bowSprayTimer =
          (this.isLowSpec ? 0.15 : 0.095) * (1.0 - stormBoost * 0.35) + Math.random() * 0.045;
        const bowDist = this.playerShip.spec.hullLength * 0.485;
        const bowX = this.playerShip.x + playerFwdX * bowDist;
        const bowZ = this.playerShip.z + playerFwdZ * bowDist;
        const rightX = Math.cos(this.playerShip.heading);
        const rightZ = -Math.sin(this.playerShip.heading);
        const bowWaterY = sampleGerstnerWave(bowX, bowZ, elapsed, regionWaveScale).height;
        const sprayAmp = Math.min(1.45, 0.42 + speedRatio * 0.68 + stormBoost * 0.55);
        const bowSprayScale = 0.44 + speedRatio * 0.18 + stormBoost * 0.42;
        for (let s = -1; s <= 1; s += 2) {
          this.vfx.spawnBowSpray(
            bowX + rightX * s * (0.38 + Math.random() * 0.35),
            bowWaterY + 0.22 + Math.random() * 0.16,
            bowZ + rightZ * s * (0.38 + Math.random() * 0.35),
            rightX * s * (2.2 + speedRatio * 2.4 + Math.random() * 1.6) - playerFwdX * (0.8 + speedRatio * 1.2),
            (1.45 + speedRatio * 1.9 + stormBoost * 1.35 + Math.random() * 1.1) * (0.75 + sprayAmp * 0.25),
            rightZ * s * (2.2 + speedRatio * 2.4 + Math.random() * 1.6) - playerFwdZ * (0.8 + speedRatio * 1.2),
            Math.min(0.68, 0.24 + speedRatio * 0.26 + stormBoost * 0.24),
            bowSprayScale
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
      this.abilityActiveTimer > 0,
      this.windDirAngle,
      this.windStrength
    );

    this.riggingAudioTimer = Math.max(0, this.riggingAudioTimer - dt);
    if (
      !this.playerShip.sinking &&
      this.riggingAudioTimer <= 0 &&
      this.playerShip.sailDeploy > 0.25 &&
      ((Math.abs(this.currentSteer) > 0.42 && speedRatio > 0.24) || atm.stormFactor > 0.55)
    ) {
      const turnLoad = Math.abs(this.currentSteer) * THREE.MathUtils.clamp(speedRatio, 0.25, 1.15);
      const stormLoad = atm.stormFactor * 0.72;
      const intensity = THREE.MathUtils.clamp(Math.max(turnLoad, stormLoad), 0.3, 1.0);
      this.audio.playTurnRiggingAndFlutter(
        intensity,
        this.playerShip.sailDeploy,
        THREE.MathUtils.clamp(-this.currentSteer * 0.48, -0.6, 0.6)
      );
      this.riggingAudioTimer = 0.95 + Math.random() * 0.85;
    }

    if (this.weather === 'storm' || atm.stormFactor > 0.45) {
      this.distantThunderTimer -= dt;
      if (this.distantThunderTimer <= 0) {
        this.distantThunderTimer = 7.5 + Math.random() * 9.0;
        this.audio.playDistantThunder((Math.random() - 0.5) * 1.4);
      }
    }

    this.audio.updateAmbience(
      speedRatio,
      this.weather,
      elapsed,
      atm.stormFactor,
      atm.rainFactor,
      atm.windGust,
      atm.coldFactor,
      this.windStrength,
      this.waterspoutProximity
    );

    if (this.enhancePass) {
      let rayStrength = 0.0;
      if (this.graphics.volumetricSun && atm.sunDir.y > -0.05 && atm.nightFactor < 0.72) {
        this.camera.getWorldDirection(_v2);
        const camDot = THREE.MathUtils.clamp(_v2.dot(atm.sunDir), 0, 1);
        if (camDot > 0.12) {
          _v3.copy(this.camera.position).addScaledVector(atm.sunDir, 1200).project(this.camera);
          if (_v3.z < 1.0) {
            (this.enhancePass.uniforms.uSunScreenPos.value as THREE.Vector2).set(
              _v3.x * 0.5 + 0.5,
              _v3.y * 0.5 + 0.5
            );
            (this.enhancePass.uniforms.uSunRayColor.value as THREE.Vector3).set(
              atm.sunColor.r,
              atm.sunColor.g,
              atm.sunColor.b
            );
            rayStrength =
              Math.pow(camDot, 1.8) *
              (1 - atm.stormFactor * 0.78) *
              (1 - atm.fogFactor * 0.65) *
              (1 - atm.nightFactor) *
              0.38;
          }
        }
      }
      this.enhancePass.uniforms.uSunRayStrength.value = rayStrength;
    }

    if (!this.contextLost && !this.renderer.getContext().isContextLost()) {
      if (this.composer && !this.isSoftwareGl) {
        try {
          this.composer.render();
        } catch {
          this.composer.dispose();
          this.composer = null;
          this.bloomPass = null;
          this.enhancePass = null;
          this.fxaaPass = null;
          this.renderer.render(this.scene, this.camera);
        }
      } else {
        this.renderer.render(this.scene, this.camera);
      }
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

  private updateWindState(elapsed: number, stormFactor: number, windGust: number): void {
    // Organic trade-wind drift over time + slight storm wind veer (world-space global wind vector)
    this.windDirAngle =
      0.62 +
      Math.sin(elapsed * 0.018) * 0.78 +
      Math.sin(elapsed * 0.0067) * 1.28 +
      stormFactor * 0.35;

    this.globalWindVector.set(Math.sin(this.windDirAngle), 0, -Math.cos(this.windDirAngle)).normalize();

    const baseWeatherWind =
      this.weather === 'storm'
        ? 1.32
        : this.weather === 'rain'
        ? 1.06
        : this.weather === 'fog'
        ? 0.62
        : 0.86;
    this.windStrength = THREE.MathUtils.clamp(
      baseWeatherWind * (0.9 + 0.14 * Math.sin(elapsed * 0.35)) * windGust,
      0.52,
      1.55
    );
  }

  private computeWindSpeedMult(heading: number): number {
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const align = fwdX * this.globalWindVector.x + fwdZ * this.globalWindVector.z; // +1 = tailwind (stern->bow), -1 = direct headwind
    if (align >= 0.25) {
      return THREE.MathUtils.lerp(0.95, 1.07, (align - 0.25) / 0.75);
    }
    if (align >= -0.35) {
      return THREE.MathUtils.lerp(0.76, 0.95, (align + 0.35) / 0.60);
    }
    return THREE.MathUtils.lerp(0.52, 0.76, (align + 1.0) / 0.65);
  }

  private updatePlayerShip(dt: number, elapsed: number, stormScale: number, nightFactor: number): void {
    const ship = this.playerShip;
    ship.broadsideTimer = Math.max(0, ship.broadsideTimer - dt);
    ship.heavyTimer = Math.max(0, ship.heavyTimer - dt);
    ship.mortarTimer = Math.max(0, ship.mortarTimer - dt);
    ship.chainTimer = Math.max(0, ship.chainTimer - dt);
    ship.fireTimer = Math.max(0, ship.fireTimer - dt);
    ship.grapeTimer = Math.max(0, ship.grapeTimer - dt);
    this.playerBraceTimer = Math.max(0, this.playerBraceTimer - dt);
    this.playerBraceCd = Math.max(0, this.playerBraceCd - dt);
    this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - dt);
    this.abilityCd = Math.max(0, this.abilityCd - dt);

    if (ship.sinking) {
      this.serialVolleyRemaining = 0;
      this.updateSinkingShip(ship, dt, elapsed, stormScale);
      return;
    }

    // Frigate 'Zincirleme Yaylım' continuous 3-round serial broadside cadence
    if (this.serialVolleyRemaining > 0) {
      this.serialVolleyTimer -= dt;
      if (this.serialVolleyTimer <= 0) {
        this.serialVolleyRemaining -= 1;
        this.serialVolleyTimer += this.serialVolleyInterval;
        this.fireSerialAbilityVolley(ship, this.serialVolleySide);
      }
    }

    // Passive Carpenter hull regeneration
    if (this.crewBonuses.passiveRegenPerSec > 0 && ship.hp < ship.maxHp) {
      this.regenAccum += this.crewBonuses.passiveRegenPerSec * dt;
      if (this.regenAccum >= 1) {
        const healInt = Math.floor(this.regenAccum);
        this.regenAccum -= healInt;
        this.applyShipHeal(ship, healInt, false);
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

    const desiredSailDeploy =
      targetSpeedRatio <= 0.02 ? 0.0 : targetSpeedRatio < 0.72 ? 0.54 : 1.0;
    ship.sailDeploy = THREE.MathUtils.damp(ship.sailDeploy, desiredSailDeploy, 3.1, dt);

    const abilitySpeedMult = this.abilityActiveTimer > 0
      ? 1 + this.currentShipAbility.speedBoostPct / 100
      : 1;
    const abilityTurnMult = this.abilityActiveTimer > 0
      ? 1 + this.currentShipAbility.speedBoostPct / 150
      : 1;

    const rawWindMult = this.computeWindSpeedMult(ship.heading);
    const windSpeedMult =
      this.abilityActiveTimer > 0
        ? THREE.MathUtils.lerp(rawWindMult, Math.max(rawWindMult, 0.96), 0.55)
        : rawWindMult;

    const dmgSpeedMult = this.getDamageSpeedMult(ship);
    const outOfCombatCruiseMult =
      !this.isPlayerInCombat() && targetSpeedRatio >= 0.95 ? 1.6 : 1.0;
    const targetSpeed =
      ship.stats.maxSpeed *
      abilitySpeedMult *
      targetSpeedRatio *
      windSpeedMult *
      dmgSpeedMult *
      outOfCombatCruiseMult;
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
      (0.45 + 0.55 * Math.min(1.15, ship.speed / Math.max(1, ship.stats.maxSpeed)));
    ship.heading -= steerInput * turnRate * dt;

    ship.x -= Math.sin(ship.heading) * ship.speed * dt;
    ship.z -= Math.cos(ship.heading) * ship.speed * dt;

    // Knockback impulse physics (e.g. El Impoluto ramming collision)
    if (ship.knockbackVx || ship.knockbackVz) {
      ship.x += (ship.knockbackVx || 0) * dt;
      ship.z += (ship.knockbackVz || 0) * dt;
      const dampK = Math.exp(-3.1 * dt);
      ship.knockbackVx = (ship.knockbackVx || 0) * dampK;
      ship.knockbackVz = (ship.knockbackVz || 0) * dampK;
      if (Math.hypot(ship.knockbackVx, ship.knockbackVz) < 0.18) {
        ship.knockbackVx = 0;
        ship.knockbackVz = 0;
      }
    }
    if (ship.yawKnockVel) {
      ship.heading += ship.yawKnockVel * dt;
      ship.yawKnockVel *= Math.exp(-3.8 * dt);
      if (Math.abs(ship.yawKnockVel) < 0.01) ship.yawKnockVel = 0;
    }

    // Burning status from enraged flaming cannonballs
    if (ship.burnTimer && ship.burnTimer > 0) {
      ship.burnTimer = Math.max(0, ship.burnTimer - dt);
      ship.burnTickTimer = (ship.burnTickTimer ?? 0.45) - dt;
      if (ship.burnTickTimer <= 0) {
        ship.burnTickTimer = 0.55;
        const bDmg = Math.max(6, Math.round((ship.burnDps ?? 20) * 0.55));
        this.vfx.spawnDamageFire(ship.x, ship.model.root.position.y + 2.4, ship.z, true, 1.15);
        this.damageShip(ship, bDmg, false, 'broadside');
      }
    }

    // Clamp player ship inside expanded 20,000m x 20,000m Caribbean boundaries (±9920m)
    if (ship.x < -9920 || ship.x > 9920 || ship.z < -9920 || ship.z > 9920) {
      ship.x = THREE.MathUtils.clamp(ship.x, -9920, 9920);
      ship.z = THREE.MathUtils.clamp(ship.z, -9920, 9920);
      ship.speed *= 0.72;
    }

    this.resolveIslandCollision(ship, 12);

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking) continue;
      const dx = e.x - ship.x;
      const dz = e.z - ship.z;
      const minSep =
        (ship.spec.hullWidth + e.spec.hullWidth * (e.legendaryScale || 1)) * 0.62;
      const dist = Math.hypot(dx, dz);
      if (dist < minSep && dist > 0.01) {
        const push = (minSep - dist) * 0.58;
        const nx = dx / dist;
        const nz = dz / dist;
        e.x += nx * push;
        e.z += nz * push;
        ship.x -= nx * push;
        ship.z -= nz * push;
        const impolutoRamming =
          (e.legendaryArchetype === 'impoluto' || e.legendaryArchetype === 'devils_due') &&
          (e.chargingAttack?.kind === 'ram' || e.bossPhase === 'impoluto_ram_charge');
        if (ship.speed > 14 || e.chargingAttack?.kind === 'ram' || impolutoRamming) {
          const abilityRam = this.abilityActiveTimer > 0 ? this.currentShipAbility.ramMultiplier : 1;
          const ramDmg =
            (ship.spec.hasRam ? 115 : 48) *
            this.crewBonuses.ramMult *
            abilityRam *
            (ship.speed / Math.max(1, ship.stats.maxSpeed));
          if (ramDmg > 15 && !impolutoRamming) {
            this.damageShip(e, ramDmg, true, 'heavy');
          }
          if (e.chargingAttack?.kind === 'ram' || impolutoRamming) {
            const bossRamDmg =
              e.legendaryArchetype === 'impoluto' || e.legendaryArchetype === 'devils_due'
                ? 365
                : e.isBoss
                ? 190
                : 105;
            this.damageShip(ship, bossRamDmg, true, 'heavy');
            if (e.legendaryArchetype === 'impoluto' || e.legendaryArchetype === 'devils_due') {
              // Heavy physical knockback away from Boss Ram prow
              const eFwdX = -Math.sin(e.heading);
              const eFwdZ = -Math.cos(e.heading);
              const kbX = -nx * 0.65 + eFwdX * 0.35;
              const kbZ = -nz * 0.65 + eFwdZ * 0.35;
              const kbLen = Math.hypot(kbX, kbZ) || 1;
              ship.knockbackVx = (kbX / kbLen) * 44;
              ship.knockbackVz = (kbZ / kbLen) * 44;
              ship.yawKnockVel = (Math.random() < 0.5 ? -1 : 1) * 0.9;
              ship.recoilRollVel += (Math.random() < 0.5 ? -1 : 1) * 0.95;
              ship.recoilPitchVel += 0.62;
              this.spawnWaterSplash((ship.x + e.x) * 0.5, 0.5, (ship.z + e.z) * 0.5, true, 2.5);
              this.vfx.spawnShipHitEffect(
                (ship.x + e.x) * 0.5,
                2.8,
                (ship.z + e.z) * 0.5,
                true,
                true
              );
              this.showBanner(`${e.spec.name} koçbaşı darbesi! Gemi savruldu!`);
              this.camShake = Math.max(this.camShake, 0.98);
              e.bossPhase = e.legendaryArchetype === 'devils_due' ? 'devils_orbit' : 'impoluto_widen';
              e.bossPhaseTimer = e.legendaryArchetype === 'devils_due' ? 7.5 : 4.2;
              e.speed *= 0.55;
              e.heavyTimer = 7.5;
            }
            e.chargingAttack = null;
          }
          this.audio.playWoodImpact(true, 1.0);
          this.audio.playWoodCrack(true, 0.95);
          ship.speed *= impolutoRamming ? 0.28 : 0.45;
        }
      }
    }

    // Dynamic Sea Hazards: Ghostly Fog Bank stealth & Waterspout vortex suction, wind & tremor
    this.inFogBank = this.seaHazards ? this.seaHazards.isPointInFog(ship.x, ship.z) : false;
    const spoutFx = this.seaHazards
      ? this.seaHazards.evaluateWaterspoutEffect(ship.x, ship.z)
      : {
          pullX: 0,
          pullZ: 0,
          steerJitter: 0,
          damagePerSec: 0,
          active: false,
          proximityStrength: 0,
          cameraTremor: 0,
        };
    this.nearWaterspout = spoutFx.active;
    this.waterspoutProximity = spoutFx.proximityStrength;
    if (spoutFx.cameraTremor > 0.01) {
      this.camShake = Math.max(this.camShake, spoutFx.cameraTremor);
    }
    if (spoutFx.active) {
      ship.x += spoutFx.pullX * dt;
      ship.z += spoutFx.pullZ * dt;
      ship.heading += spoutFx.steerJitter * dt;
      if (spoutFx.damagePerSec > 0) {
        this.waterspoutDmgAccum += spoutFx.damagePerSec * dt;
        if (this.waterspoutDmgAccum >= 12) {
          const dmgInt = Math.floor(this.waterspoutDmgAccum);
          this.waterspoutDmgAccum -= dmgInt;
          this.damageShip(ship, dmgInt, false, 'broadside');
          this.camShake = Math.max(this.camShake, 0.28);
        }
      }
    }

    const audioClass = this.audio.getShipAudioClass();
    if (audioClass === 'heavy' || audioClass === 'frigate') {
      const motionStress =
        Math.abs(steerInput) * 1.45 +
        (ship.speed / Math.max(1, ship.stats.maxSpeed)) * 0.65 +
        stormScale * 0.7;
      this.heavyCreakTimer -= dt * (0.65 + motionStress);
      if (this.heavyCreakTimer <= 0) {
        this.audio.playHeavyHullCreak(0.45 + Math.min(0.55, motionStress * 0.25));
        this.heavyCreakTimer = audioClass === 'heavy' ? 4.4 + Math.random() * 4.2 : 7.5 + Math.random() * 5.0;
      }
    }

    this.applyShipWavePhysics(ship, dt, elapsed, stormScale, nightFactor, steerInput);
  }

  private updateAllies(dt: number, elapsed: number, stormScale: number, nightFactor: number): void {
    const p = this.playerShip;
    if (!p) return;

    for (let i = this.allies.length - 1; i >= 0; i--) {
      const a = this.allies[i];
      if (a.sinking) {
        this.updateSinkingShip(a, dt, elapsed, stormScale);
        if (a.sinkProgress >= 1.06) {
          // Respawn ally fresh at next wave if defeated
          this.disposeShipModel(a);
          this.allies.splice(i, 1);
        }
        continue;
      }

      // Gentle passive repair during wave intermission
      if (this.waveIntermissionTimer > 0 && a.hp < a.maxHp) {
        this.applyShipHeal(a, Math.ceil(a.maxHp * 0.04 * dt), false);
      }

      a.broadsideTimer = Math.max(0, a.broadsideTimer - dt);

      let targetEnemy: ActiveShip | null = null;
      let bestDist = this.fleetOrder === 'attack' ? 320 : 185;
      for (let j = 0; j < this.enemies.length; j++) {
        const en = this.enemies[j];
        if (en.sinking) continue;
        const d = Math.hypot(en.x - a.x, en.z - a.z);
        if (d < bestDist) {
          bestDist = d;
          targetEnemy = en;
        }
      }

      let desiredX: number;
      let desiredZ: number;
      let desiredSpeed: number;

      if (this.fleetOrder === 'attack' && targetEnemy) {
        const dx = targetEnemy.x - a.x;
        const dz = targetEnemy.z - a.z;
        const d = Math.max(1, Math.hypot(dx, dz));
        const desiredOrbit = 82;
        if (d > desiredOrbit + 20) {
          desiredX = targetEnemy.x;
          desiredZ = targetEnemy.z;
        } else {
          // Orbit broadside perpendicular to target enemy
          desiredX = targetEnemy.x + (-dz / d) * desiredOrbit * a.aiCircleDir;
          desiredZ = targetEnemy.z + (dx / d) * desiredOrbit * a.aiCircleDir;
        }
        desiredSpeed = a.stats.maxSpeed * 0.88;
      } else {
        // V-Formation flanking player's port & starboard wings
        const side = i === 0 ? -1 : i === 1 ? 1 : -1;
        const back = i === 2 ? 52 : 28;
        const lat = i === 2 ? -54 : side * 38;
        const h = p.heading;
        desiredX = p.x + Math.cos(h) * lat + Math.sin(h) * back;
        desiredZ = p.z - Math.sin(h) * lat + Math.cos(h) * back;
        const formDist = Math.hypot(desiredX - a.x, desiredZ - a.z);
        desiredSpeed = formDist < 12 ? p.speed : Math.min(a.stats.maxSpeed, p.speed + formDist * 0.35);
      }

      const toX = desiredX - a.x;
      const toZ = desiredZ - a.z;
      const targetHeading = Math.atan2(-toX, -toZ);
      let angleDiff = targetHeading - a.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      const steer = THREE.MathUtils.clamp(angleDiff * 1.4, -1, 1);

      a.heading += steer * a.stats.turnSpeed * 1.15 * dt;
      a.speed = THREE.MathUtils.damp(a.speed, Math.max(2, desiredSpeed), 2.0, dt);
      a.x -= Math.sin(a.heading) * a.speed * dt;
      a.z -= Math.cos(a.heading) * a.speed * dt;
      a.sailDeploy = THREE.MathUtils.damp(
        a.sailDeploy,
        a.speed > 6 ? 1.0 : a.speed > 1.5 ? 0.54 : 0.0,
        2.5,
        dt
      );
      this.resolveIslandCollision(a, 14);

      const spout = this.seaHazards?.evaluateWaterspoutEffect(a.x, a.z);
      if (spout?.active) {
        a.x += spout.pullX * dt * 0.7;
        a.z += spout.pullZ * dt * 0.7;
      }

      const distSqToPlayer = (a.x - p.x) ** 2 + (a.z - p.z) ** 2;
      a.model.root.visible = distSqToPlayer <= 3500 * 3500;
      if (a.model.root.visible) {
        this.applyShipWavePhysics(a, dt, elapsed, stormScale, nightFactor, -steer);
      }

      // Automatic Allied Broadside Fire against nearby enemies
      if (targetEnemy && a.broadsideTimer <= 0 && bestDist < 155) {
        const edx = targetEnemy.x - a.x;
        const edz = targetEnemy.z - a.z;
        const rightX = Math.cos(a.heading);
        const rightZ = -Math.sin(a.heading);
        const sideDot = edx * rightX + edz * rightZ;
        const side: 'port' | 'starboard' = sideDot >= 0 ? 'starboard' : 'port';
        const dNorm = Math.max(1, Math.hypot(edx, edz));
        this.launchBroadsideVolley(a, side, { x: edx / dNorm, z: edz / dNorm });
        a.broadsideTimer = a.stats.broadsideReload * 1.55;
      }
    }
  }

  private resolveIslandCollision(ship: ActiveShip, margin: number): void {
    this.fortCapture?.resolveShipCollision(ship);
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
    if (!Number.isFinite(ship.x)) ship.x = ship.homeX ?? 0;
    if (!Number.isFinite(ship.z)) ship.z = ship.homeZ ?? 0;
    if (!Number.isFinite(ship.heading)) ship.heading = ship.homeHeading ?? 0;
    if (!Number.isFinite(ship.speed)) ship.speed = 0;

    const shipScale =
      ship.legendaryId
        ? Number.isFinite(ship.legendaryScale) && (ship.legendaryScale as number) > 0
          ? (ship.legendaryScale as number)
          : 1.45
        : Number.isFinite(ship.legendaryScale) && (ship.legendaryScale as number) > 0
        ? (ship.legendaryScale as number)
        : 1.0;
    if (ship.legendaryId) {
      ship.legendaryScale = shipScale;
      ship.model.root.scale.setScalar(shipScale);
      ship.model.root.visible = true;
    }

    const fwdX = -Math.sin(ship.heading);
    const fwdZ = -Math.cos(ship.heading);
    const rightX = Math.cos(ship.heading);
    const rightZ = -Math.sin(ship.heading);

    const halfL = ship.spec.hullLength * 0.4 * shipScale;
    const halfW = ship.spec.hullWidth * 0.4 * shipScale;

    const centerS = sampleGerstnerWave(ship.x, ship.z, elapsed, stormScale);
    const bowS = sampleGerstnerWave(ship.x + fwdX * halfL, ship.z + fwdZ * halfL, elapsed, stormScale);
    const sternS = sampleGerstnerWave(ship.x - fwdX * halfL, ship.z - fwdZ * halfL, elapsed, stormScale);
    const portS = sampleGerstnerWave(ship.x - rightX * halfW, ship.z - rightZ * halfW, elapsed, stormScale);
    const starS = sampleGerstnerWave(ship.x + rightX * halfW, ship.z + rightZ * halfW, elapsed, stormScale);

    const rawAvgY = (bowS.height + sternS.height + portS.height + starS.height + centerS.height) * 0.2;
    const avgY = Number.isFinite(rawAvgY) ? rawAvgY : 0;
    const centerWaveY = Number.isFinite(centerS.height) ? centerS.height : 0;
    const speedRatio = THREE.MathUtils.clamp(ship.speed / Math.max(1, ship.stats.maxSpeed), 0, 1);
    const gentlePitchSway = Math.sin(elapsed * 1.15 + ship.id * 1.7) * 0.012;
    const gentleRollSway = Math.cos(elapsed * 0.92 + ship.id * 2.3) * 0.018;
    const bowPlaningLift = speedRatio * 0.024;
    // Blend 4-point hull slope with analytical Gerstner wave normal for crisp colliding-swell pitch & roll
    const hullPitchSlope = Math.atan2(bowS.height - sternS.height, Math.max(1, halfL * 2));
    const normalPitchSlope = Math.asin(THREE.MathUtils.clamp(-(centerS.normalX * fwdX + centerS.normalZ * fwdZ), -0.45, 0.45));
    const hullRollSlope = Math.atan2(portS.height - starS.height, Math.max(1, halfW * 2));
    const normalRollSlope = Math.asin(THREE.MathUtils.clamp(centerS.normalX * rightX + centerS.normalZ * rightZ, -0.45, 0.45));
    const targetPitch = (hullPitchSlope * 0.72 + normalPitchSlope * 0.28) * 0.92 + gentlePitchSway + bowPlaningLift;
    const targetRoll = (hullRollSlope * 0.68 + normalRollSlope * 0.32) * 0.92 + gentleRollSway;

    const atmState = this.skyWeather.state;
    const windVecX = this.globalWindVector.x;
    const windVecZ = this.globalWindVector.z;
    const localWindX = rightX * windVecX + rightZ * windVecZ;
    const localWindZ = -(fwdX * windVecX + fwdZ * windVecZ);
    const deploy = THREE.MathUtils.clamp(ship.sailDeploy, 0, 1);

    const stormCrossRoll =
      (atmState.windGust - 1.0) * atmState.stormFactor * 0.042 * Math.sin(elapsed * 1.45 + ship.id);

    // Turning heel + crosswind sail pressure heel (smoothly rights when rudder straightens or sails furl)
    const turnHeel = -steerInput * (0.032 + 0.088 * speedRatio) * (0.45 + 0.55 * deploy);
    const crossWindHeel = -localWindX * this.windStrength * deploy * 0.115;
    const targetHeel = THREE.MathUtils.clamp(turnHeel + crossWindHeel, -0.22, 0.22);
    ship.bankAngle = THREE.MathUtils.damp(ship.bankAngle, turnHeel, 4.2, dt);
    ship.heelAngle = THREE.MathUtils.damp(ship.heelAngle, targetHeel, 3.6, dt);

    const rollAccel = -46 * ship.recoilRoll - 9.5 * ship.recoilRollVel;
    ship.recoilRollVel += rollAccel * dt;
    ship.recoilRoll = THREE.MathUtils.clamp(ship.recoilRoll + ship.recoilRollVel * dt, -0.19, 0.19);

    const pitchAccel = -42 * ship.recoilPitch - 9.0 * ship.recoilPitchVel;
    ship.recoilPitchVel += pitchAccel * dt;
    ship.recoilPitch = THREE.MathUtils.clamp(ship.recoilPitch + ship.recoilPitchVel * dt, -0.09, 0.09);

    // Progressive Damage States (<70% Scorch & Grey Smoke, <40% Heavy Water Intake/List + Black Smoke/Fire, <15% Mast Snap + Sparks)
    const hpRatio = THREE.MathUtils.clamp(ship.hp / Math.max(1, ship.maxHp), 0, 1);
    const hullDamage = 1 - hpRatio;
    const targetScorch =
      hpRatio < 0.7
        ? THREE.MathUtils.clamp((0.7 - hpRatio) / 0.55, 0.28, 1.0)
        : THREE.MathUtils.clamp(ship.scorchIntensity * 0.7, 0, 0.22);
    ship.scorchIntensity = THREE.MathUtils.damp(ship.scorchIntensity, targetScorch, 3.2, dt);

    const heavyDmgFrac =
      hpRatio < 0.4 ? THREE.MathUtils.clamp((0.4 - hpRatio) / 0.4, 0.2, 1.0) : 0;
    const floodDraft = heavyDmgFrac * (ship.spec.hullHeight * 0.22);
    const listDir = Math.abs(ship.damagedSideBias) > 0.08 ? Math.sign(ship.damagedSideBias) : 1;
    // Negative Z-rotation heels starboard (+X) down into the waves
    const damageListRoll = -listDir * heavyDmgFrac * 0.19;

    // Seat hull authentically along its copper waterline + horizontal Gerstner wave surge; keep legendary bosses cleanly above water surface
    const waterlineSeat = Math.max(0.10, ship.spec.hullHeight * 0.042) + floodDraft;
    const waveSurfaceY = Math.max(0.05, avgY, centerWaveY);
    const targetPosY = ship.legendaryId
      ? Math.max(waveSurfaceY - 0.04, avgY - Math.min(0.10, waterlineSeat * 0.25) + speedRatio * 0.08)
      : avgY - waterlineSeat + speedRatio * 0.05;
    const safePosX = ship.x + (Number.isFinite(centerS.dispX) ? centerS.dispX * 0.14 : 0);
    const safePosZ = ship.z + (Number.isFinite(centerS.dispZ) ? centerS.dispZ * 0.14 : 0);
    ship.model.root.position.set(
      safePosX,
      Number.isFinite(targetPosY) ? targetPosY : 0.05,
      safePosZ
    );

    // Bow wave slam spray & white water droplets when prow slices through a steep crest
    ship.bowSplashCd = Math.max(0, (ship.bowSplashCd || 0) - dt);
    if (
      !ship.sinking &&
      !this.shipyardMode &&
      !this.portModalOpen &&
      speedRatio > 0.22 &&
      ship.bowSplashCd <= 0
    ) {
      const bowCrestDelta = bowS.height - centerS.height;
      if (bowS.height > 0.28 || bowCrestDelta > 0.14) {
        const distSqToPlayer = ship.isPlayer
          ? 0
          : (ship.x - this.playerShip.x) * (ship.x - this.playerShip.x) +
            (ship.z - this.playerShip.z) * (ship.z - this.playerShip.z);
        if (distSqToPlayer < 250 * 250) {
          const shipScale = ship.legendaryScale || 1.0;
          const impactStrength = Math.min(
            1.6,
            0.35 +
              Math.max(0, bowCrestDelta) * 1.9 +
              Math.max(0, bowS.height - 0.22) * 0.95 +
              bowS.crest * 0.65 +
              speedRatio * 0.32
          );
          const prowScale = halfL * 1.18 * shipScale;
          this.vfx.spawnBowWaveSplash(
            ship.x + fwdX * prowScale,
            bowS.height,
            ship.z + fwdZ * prowScale,
            fwdX,
            fwdZ,
            rightX,
            rightZ,
            impactStrength,
            shipScale,
            atmState.coldFactor
          );
          ship.bowSplashCd = (this.isLowSpec ? 0.56 : 0.38) + Math.random() * 0.28;
        }
      }
    }
    ship.model.root.rotation.order = 'YXZ';
    ship.model.root.rotation.y = ship.heading;
    ship.model.root.rotation.x = THREE.MathUtils.damp(
      ship.model.root.rotation.x,
      targetPitch + ship.recoilPitch,
      5,
      dt
    );
    ship.model.root.rotation.z = THREE.MathUtils.damp(
      ship.model.root.rotation.z,
      targetRoll + ship.heelAngle + stormCrossRoll + ship.recoilRoll + damageListRoll,
      5,
      dt
    );
    if (ship.model.updateClipPlane) {
      ship.model.root.updateMatrixWorld();
      ship.model.updateClipPlane();
    }

    // Articulated upper mast snaps sideways below 15% HP (and straightens smoothly on repair)
    ship.mastBreakProgress = THREE.MathUtils.damp(
      ship.mastBreakProgress,
      ship.mastBroken ? 1.0 : 0.0,
      4.2,
      dt
    );
    if (ship.model.brokenMastGroup) {
      const fallDir = ship.damagedSideBias >= 0 ? -1 : 1;
      const sway = ship.mastBroken ? Math.sin(elapsed * 3.1 + ship.id) * 0.032 : 0;
      ship.model.brokenMastGroup.rotation.set(
        0.18 * ship.mastBreakProgress,
        0,
        fallDir * 1.18 * ship.mastBreakProgress + sway
      );
    }

    const isFurled = deploy < 0.09;
    const squareDropScaleY = THREE.MathUtils.lerp(
      0.16,
      1.0,
      THREE.MathUtils.clamp((deploy - 0.06) / 0.94, 0, 1)
    );
    ship.model.sails.forEach((s, idx) => {
      if (s.furledMesh) {
        s.mesh.visible = !isFurled;
        s.furledMesh.visible = isFurled;
        if (!isFurled) {
          s.mesh.scale.y = THREE.MathUtils.damp(s.mesh.scale.y, squareDropScaleY, 6.2, dt);
          s.mesh.scale.z = 0.86 + 0.18 * deploy + Math.sin(elapsed * 2.2 + idx) * 0.015;
        }
      } else {
        // Triangular jibs, staysails & gaff spankers stay pinned strictly to 3D spar corners
        s.mesh.visible = !isFurled;
        s.mesh.scale.set(1, 1, 1);
      }
    });

    // Update GPU cloth vertex wave, wind billow, backlit translucency & sail damage tears
    const cu = ship.model.clothUniforms;
    const abilityWindBoost = ship.isPlayer && this.abilityActiveTimer > 0 ? 0.28 : 0;
    cu.uTime.value = elapsed + ship.id * 1.73;
    cu.uWindStrength.value = THREE.MathUtils.clamp(
      0.22 + this.windStrength * 0.56 + speedRatio * 0.34 + atmState.stormFactor * atmState.windGust * 0.32 + abilityWindBoost,
      0.22,
      1.6
    );
    cu.uShipSpeedRatio.value = speedRatio;
    cu.uSailDeploy.value = deploy;
    cu.uLocalWind.value.set(localWindX, localWindZ);
    cu.uSunDir.value.copy(atmState.sunDir);
    cu.uSunIntensity.value = THREE.MathUtils.clamp(
      (1.0 - nightFactor) * (1.0 - atmState.stormFactor * 0.65),
      0.08,
      1.15
    );
    cu.uDamageTear.value = ship.sailDamage;

    // Sync procedural hull scorch uniforms
    ship.model.hullUniforms.uDamageLevel.value = hullDamage;
    ship.model.hullUniforms.uScorchIntensity.value = ship.scorchIntensity;

    // Pooled smoke, fire & spark emission for damaged ships (<70%, <40%, <15% HP)
    if (hpRatio < 0.7) {
      const distSqToCam =
        (ship.x - this.camera.position.x) ** 2 + (ship.z - this.camera.position.z) ** 2;
      if (distSqToCam < 260 * 260) {
        ship.damageVfxTimer -= dt;
        if (ship.damageVfxTimer <= 0) {
          const isCritical = hpRatio < 0.15;
          const isHeavy = hpRatio < 0.4;
          ship.damageVfxTimer = isCritical
            ? this.isLowSpec
              ? 0.13
              : 0.08
            : isHeavy
            ? this.isLowSpec
              ? 0.18
              : 0.11
            : this.isLowSpec
            ? 0.28
            : 0.18;

          ship.model.root.updateMatrixWorld();
          const shipScale = THREE.MathUtils.clamp(ship.spec.hullLength / 26, 0.75, 1.55);
          const localZ = (Math.random() - 0.5) * ship.spec.hullLength * 0.44;
          const localX = isHeavy
            ? listDir * ship.spec.hullWidth * (0.18 + Math.random() * 0.24)
            : (Math.random() - 0.5) * ship.spec.hullWidth * 0.32;
          const localY = ship.spec.hullHeight * (isHeavy ? 0.42 : 0.64);
          _v2.set(localX, localY, localZ).applyMatrix4(ship.model.root.matrixWorld);

          this.vfx.spawnDamageSmoke(_v2.x, _v2.y, _v2.z, isHeavy, shipScale);
          if (isHeavy) {
            this.vfx.spawnDamageFire(_v2.x, _v2.y + 0.35, _v2.z, isCritical, shipScale);
          }
          if (isCritical && Math.random() < 0.55) {
            _v2.copy(ship.model.brokenMastPivotLocal).applyMatrix4(ship.model.root.matrixWorld);
            this.vfx.spawnDamageFire(_v2.x, _v2.y, _v2.z, true, shipScale * 0.85);
          }
        }
      }
    }

    // Flags stream along apparent wind dominated by the scene's global wind vector (true wind + light hull slipstream)
    const windWeight = 1.12 + this.windStrength * 0.86;
    const awX = localWindX * windWeight;
    const awZ = localWindZ * windWeight + speedRatio * 0.34 + 0.025;
    const flagWindYaw = Math.atan2(-awZ, awX);
    const flagSpeed = 5.4 + this.windStrength * 2.6 + atmState.stormFactor * 3.4;
    const flagAmp = 0.075 + atmState.stormFactor * 0.05;
    const flagSway = Math.sin(elapsed * flagSpeed + ship.id) * flagAmp;
    ship.model.flagMesh.rotation.y = flagWindYaw + flagSway;
    if (ship.model.sternFlagMesh) {
      ship.model.sternFlagMesh.rotation.y =
        flagWindYaw + Math.sin(elapsed * (flagSpeed * 0.88) + ship.id + 1.1) * (flagAmp * 0.9);
    }

    const lanternIntensity = THREE.MathUtils.lerp(0.68, 2.45, nightFactor);
    const cabinWinIntensity = THREE.MathUtils.lerp(0.2, 0.92, nightFactor);
    ship.model.lanternMats.forEach((m) => {
      m.emissiveIntensity = m.userData?.isCabinWindow ? cabinWinIntensity : lanternIntensity;
    });
    if (ship.model.lanternLight) {
      ship.model.lanternLight.intensity = THREE.MathUtils.lerp(0.4, 4.2, nightFactor);
    }
  }

  private updateSinkingShip(ship: ActiveShip, dt: number, elapsed: number, stormScale: number): void {
    ship.sinkProgress = Math.min(1.1, ship.sinkProgress + dt / ship.sinkDuration);
    const t = Math.min(1.0, ship.sinkProgress);
    const waveY = sampleGerstnerWave(ship.x, ship.z, elapsed, stormScale).height;

    const pitchTarget = ship.sinkPitchDir * (0.72 * Math.pow(t, 0.78));
    const rollTarget = ship.sinkRollDir * (-0.55 * Math.pow(t, 0.85));
    const sinkDepth = ship.spec.hullHeight * (0.28 + Math.pow(t, 1.55) * 2.65);

    ship.model.root.position.set(ship.x, waveY - sinkDepth, ship.z);
    ship.model.root.rotation.order = 'YXZ';
    ship.model.root.rotation.y = ship.heading;
    ship.model.root.rotation.x = THREE.MathUtils.damp(
      ship.model.root.rotation.x,
      ship.sinkStartPitch + pitchTarget,
      2.6,
      dt
    );
    ship.model.root.rotation.z = THREE.MathUtils.damp(
      ship.model.root.rotation.z,
      ship.sinkStartRoll + rollTarget,
      2.6,
      dt
    );

    ship.model.clothUniforms.uTime.value = elapsed + ship.id * 1.73;

    if (t >= 0.18 && !ship.wreckSpawned) {
      ship.wreckSpawned = true;
      this.vfx.spawnWreckVortexAndDebris(
        ship.x,
        ship.z,
        ship.spec.hullLength,
        ship.isBoss ? 1.35 : 1.0
      );
    }

    if (t < 0.78) {
      ship.damageVfxTimer -= dt;
      if (ship.damageVfxTimer <= 0) {
        ship.damageVfxTimer = this.isLowSpec ? 0.16 : 0.095;
        const shipScale = THREE.MathUtils.clamp(ship.spec.hullLength / 26, 0.8, 1.55);
        this.vfx.spawnDamageSmoke(
          ship.x + (Math.random() - 0.5) * 3.0,
          waveY + 0.6,
          ship.z + (Math.random() - 0.5) * 3.0,
          true,
          shipScale
        );
        if (t < 0.48) {
          this.vfx.spawnDamageFire(
            ship.x + (Math.random() - 0.5) * 2.2,
            waveY + 0.5,
            ship.z + (Math.random() - 0.5) * 2.2,
            true,
            shipScale
          );
        }
      }
    }
  }

  private updateEnemies(dt: number, elapsed: number, stormScale: number, nightFactor: number): void {
    this.ensureNearbyLegendariesSpawned(dt);
    // Populate zero-allocation Blackboard obstacle list (player + all active enemies)
    const p = this.playerShip;
    const pVx = -Math.sin(p.heading) * p.speed;
    const pVz = -Math.cos(p.heading) * p.speed;
    _aiPlayerQuery.x = p.x;
    _aiPlayerQuery.z = p.z;
    _aiPlayerQuery.heading = p.heading;
    _aiPlayerQuery.speed = p.speed;
    _aiPlayerQuery.vx = pVx;
    _aiPlayerQuery.vz = pVz;
    _aiPlayerQuery.damagedSideBias = p.damagedSideBias;
    _aiPlayerQuery.sinking = p.sinking;

    const totalObsNeeded = 1 + this.enemies.length;
    while (_aiObstaclePool.length < totalObsNeeded) {
      _aiObstaclePool.push({ id: 0, x: 0, z: 0, radius: 8, sinking: false, isPlayer: false });
    }
    _aiActiveObstacles.length = 0;
    const pObs = _aiObstaclePool[0];
    pObs.id = p.id;
    pObs.x = p.x;
    pObs.z = p.z;
    pObs.radius = Math.max(p.spec.hullWidth * 0.72, p.spec.hullLength * 0.36);
    pObs.sinking = p.sinking;
    pObs.isPlayer = true;
    _aiActiveObstacles.push(pObs);

    let obsCursor = 1;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.sinking) continue;
      const o = _aiObstaclePool[obsCursor++];
      o.id = en.id;
      o.x = en.x;
      o.z = en.z;
      o.radius = Math.max(en.spec.hullWidth * 0.72, en.spec.hullLength * 0.36);
      o.sinking = false;
      o.isPlayer = false;
      _aiActiveObstacles.push(o);
    }

    for (let mw = this.activeEnemyMortarWarnings.length - 1; mw >= 0; mw--) {
      this.activeEnemyMortarWarnings[mw].timer -= dt;
      if (this.activeEnemyMortarWarnings[mw].timer <= 0) {
        this.activeEnemyMortarWarnings.splice(mw, 1);
      }
    }

    const shipCullDistSq = 4200 * 4200;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!Number.isFinite(e.x)) e.x = e.homeX ?? 0;
      if (!Number.isFinite(e.z)) e.z = e.homeZ ?? 0;
      if (!Number.isFinite(e.heading)) e.heading = e.homeHeading ?? 0;
      if (!Number.isFinite(e.speed)) e.speed = 0;
      if (e.legendaryId) {
        const safeScale =
          Number.isFinite(e.legendaryScale) && (e.legendaryScale as number) > 0
            ? (e.legendaryScale as number)
            : 1.45;
        e.legendaryScale = safeScale;
        e.model.root.scale.setScalar(safeScale);
        if (e.model.root.parent !== this.scene) {
          this.scene.add(e.model.root);
        }
      }
      const edSq = (p.x - e.x) ** 2 + (p.z - e.z) ** 2;
      const inRenderRange = edSq <= shipCullDistSq;
      e.model.root.visible = inRenderRange;
      if (e.sinking) {
        if (e.bossStealthAlpha !== undefined && e.bossStealthAlpha < 0.99) {
          e.bossStealthAlpha = 1.0;
          this.applyShipStealthOpacity(e, 1.0);
        }
        if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
        if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
        this.updateSinkingShip(e, dt, elapsed, stormScale);
        if (e.sinkProgress >= 1.06) {
          this.disposeShipModel(e);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      this.crewShoutCooldown = Math.max(0, this.crewShoutCooldown - dt);
      if (e.crewSlowTimer && e.crewSlowTimer > 0) {
        e.crewSlowTimer = Math.max(0, e.crewSlowTimer - dt);
      }
      const reloadTick = (e.crewSlowTimer && e.crewSlowTimer > 0 ? 0.5 : 1.0) * dt;
      e.broadsideTimer = Math.max(0, e.broadsideTimer - reloadTick);
      e.heavyTimer = Math.max(0, e.heavyTimer - reloadTick);
      e.mortarTimer = Math.max(0, e.mortarTimer - reloadTick);
      e.weakPointTimer = Math.max(0, e.weakPointTimer - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.ricochetWarnTimer && e.ricochetWarnTimer > 0) {
        e.ricochetWarnTimer = Math.max(0, e.ricochetWarnTimer - dt);
      }

      // Fire / Heated Shot 6-second burning DoT (ticks every 1.0s)
      if (e.burnTimer && e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickTimer = (e.burnTickTimer ?? 1.0) - dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 1.0;
          const bDmg = Math.max(12, Math.round(e.burnDps ?? 32));
          this.vfx.spawnDamageFire(e.x, e.model.root.position.y + 2.6, e.z, true, e.isBoss ? 1.55 : 1.15);
          e.hp = Math.max(1, e.hp - bDmg);
        }
      }

      // Hold enemy ship locked alongside player while boarding deck battle is active
      if (this.boardingTargetShip === e) {
        e.chargingAttack = null;
        e.speed = 0;
        continue;
      }

      // Pulse exposed glowing red powder-barrel weak points on legendary bosses
      if (e.powderBarrels && e.powderBarrels.length > 0) {
        const pulse = 1.0 + Math.sin(elapsed * 9.5 + e.id) * 0.18;
        const visibleEnough = (e.bossStealthAlpha ?? 1) >= 0.45;
        for (let b = 0; b < e.powderBarrels.length; b++) {
          const bar = e.powderBarrels[b];
          bar.mesh.visible = bar.active && visibleEnough;
          if (bar.mesh.visible) {
            bar.mesh.scale.setScalar(pulse);
          }
        }
      }

      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz);

      // Recycle regular enemies left far behind; NEVER recycle corner legendary bosses or active Storm Fortress escorts
      if (!e.legendaryId && !e.isLegendaryEscort && dist > 460) {
        this.disposeShipModel(e);
        this.enemies.splice(i, 1);
        continue;
      }

      // HMS Prince: swirling local ghost-fog cloud + dense scene fog trigger
      if (e.legendaryArchetype === 'hms_prince' && e.fogMesh && e.fogMat) {
        const stealthFog = e.legendaryState === 'combat' && dist < 460;
        e.fogMesh.position.set(e.x, 10 + Math.sin(elapsed * 0.7) * 1.2, e.z);
        e.fogMesh.rotation.y += dt * 0.15;
        const targetOpacity = stealthFog ? ((e.bossStealthAlpha ?? 1) < 0.5 ? 0.58 : 0.28) : 0.0;
        e.fogMat.opacity = THREE.MathUtils.damp(e.fogMat.opacity, targetOpacity, 1.8, dt);
        e.fogMesh.visible = e.fogMat.opacity > 0.02 && inRenderRange;
      }

      // Territory Aggro state machine for the 4 Legendary Ships:
      // 1) IDLE: hold anchor at corner (homeX, homeZ) rocking gently with waves
      // 2) COMBAT (< 650m from active player ship): dedicated Boss State Machine
      // 3) RETURNING (> 950m or safe harbor / sunk): drop pursuit, sail home to origin, reset to IDLE
      const playerEligibleForAggro = !p.sinking && !this.safeHarborName && !this.shipyardMode && !this.portModalOpen;
      if (e.legendaryId) {
        const legState = e.legendaryState || 'idle';
        if (legState !== 'combat' && dist < 650 && playerEligibleForAggro) {
          e.legendaryState = 'combat';
          e.isHostile = true;
          if (e.legendaryArchetype === 'dama_negra') {
            e.bossPhase = 'dama_standoff';
            e.bossPhaseTimer = 2.0;
          } else if (e.legendaryArchetype === 'impoluto') {
            e.bossPhase = 'impoluto_widen';
            e.bossPhaseTimer = 3.2;
          } else if (e.legendaryArchetype === 'storm_fortress') {
            e.bossPhase = 'fortress_broadside';
            e.bossPhaseTimer = 3.0;
          } else if (e.legendaryArchetype === 'devils_due') {
            e.bossPhase = 'devils_orbit';
            e.bossPhaseTimer = 5.5;
          } else if (e.legendaryArchetype === 'emperor') {
            e.bossPhase = 'emperor_broadside';
            e.bossPhaseTimer = 3.0;
          } else if (e.legendaryArchetype === 'hms_prince') {
            e.bossPhase = 'prince_ambush_emerge';
            e.bossPhaseTimer = 3.8;
            e.bossStealthAlpha = 1.0;
            this.applyShipStealthOpacity(e, 1.0);
          } else if (e.legendaryArchetype === 'twins') {
            for (let k = 0; k < this.enemies.length; k++) {
              const twin = this.enemies[k];
              if (twin.legendaryId === e.legendaryId && !twin.sinking) {
                twin.legendaryState = 'combat';
                twin.isHostile = true;
                twin.bossPhase = twin.enraged ? 'twins_enraged' : 'twins_pincer';
                twin.bossPhaseTimer = 2.0;
              }
            }
          }
          this.audio.playWaveHorn(true);
          const legDef = getLegendaryById(e.legendaryId);
          this.showBanner(
            e.legendaryArchetype === 'hms_prince'
              ? 'HMS Prince yoğun bir hayalet sisinin içinden ortaya çıktı!'
              : `${legDef?.name || e.spec.name}: ${legDef?.mechanicHint || 'Efsanevi savaş başladı!'}`
          );
        } else if (legState === 'combat' && (dist > 950 || p.sinking || Boolean(this.safeHarborName))) {
          let twinStillInRange = false;
          if (e.legendaryArchetype === 'twins' && !p.sinking && !this.safeHarborName) {
            for (let k = 0; k < this.enemies.length; k++) {
              const twin = this.enemies[k];
              if (twin.id !== e.id && twin.legendaryId === e.legendaryId && !twin.sinking) {
                if (Math.hypot(p.x - twin.x, p.z - twin.z) <= 950) {
                  twinStillInRange = true;
                  break;
                }
              }
            }
          }
          if (!twinStillInRange) {
            e.legendaryState = 'returning';
            e.isHostile = false;
            e.chargingAttack = null;
            e.fortressBurstRemaining = 0;
            e.aiMode = 'patrol';
            e.patrolHeading = e.heading;
            if (e.legendaryArchetype === 'storm_fortress') {
              e.fortressEscortsSpawned = false;
              for (let k = this.enemies.length - 1; k >= 0; k--) {
                const esc = this.enemies[k];
                if (esc.isLegendaryEscort && esc.escortParentBossId === e.id) {
                  this.disposeShipModel(esc);
                  this.enemies.splice(k, 1);
                  if (k <= i) i--;
                }
              }
            }
            if (e.bossStealthAlpha !== undefined && e.bossStealthAlpha < 0.99) {
              e.bossStealthAlpha = 1.0;
              this.applyShipStealthOpacity(e, 1.0);
            }
            if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
            if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
            if (dist > 950) {
              const legDef = getLegendaryById(e.legendaryId);
              this.introducedLegendaryIds.delete(e.legendaryId);
              this.showBanner(`${legDef?.name || e.spec.name} bölgesinden uzaklaştın — gemi noktasına dönüyor.`);
            }
            if (e.legendaryArchetype === 'twins') {
              for (let k = 0; k < this.enemies.length; k++) {
                const twin = this.enemies[k];
                if (twin.legendaryId === e.legendaryId && !twin.sinking) {
                  twin.legendaryState = 'returning';
                  twin.isHostile = false;
                  twin.chargingAttack = null;
                }
              }
            }
          }
        }

        const activeLegState = e.legendaryState || 'idle';
        if (activeLegState === 'idle') {
          if (e.bossStealthAlpha !== undefined && e.bossStealthAlpha < 0.99) {
            e.bossStealthAlpha = 1.0;
            this.applyShipStealthOpacity(e, 1.0);
          }
          const hx = e.homeX ?? e.x;
          const hz = e.homeZ ?? e.z;
          const hh = e.homeHeading ?? e.heading;
          let hDiff = hh - e.heading;
          while (hDiff > Math.PI) hDiff -= Math.PI * 2;
          while (hDiff < -Math.PI) hDiff += Math.PI * 2;
          e.heading += THREE.MathUtils.clamp(hDiff, -1, 1) * 0.35 * dt;
          e.x = THREE.MathUtils.damp(e.x, hx, 1.5, dt);
          e.z = THREE.MathUtils.damp(e.z, hz, 1.5, dt);
          e.speed = THREE.MathUtils.damp(e.speed, 0, 3.0, dt);
          e.sailDeploy = THREE.MathUtils.damp(e.sailDeploy, 0.08, 2.5, dt);
          e.chargingAttack = null;
          if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
          if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
          if (e.model.root.visible) {
            this.applyShipWavePhysics(e, dt, elapsed, stormScale, nightFactor, 0);
          } else if (e.fogMesh) {
            e.fogMesh.visible = false;
          }
          continue;
        } else if (activeLegState === 'returning') {
          if (e.bossStealthAlpha !== undefined && e.bossStealthAlpha < 0.99) {
            e.bossStealthAlpha = 1.0;
            this.applyShipStealthOpacity(e, 1.0);
          }
          const hx = e.homeX ?? e.x;
          const hz = e.homeZ ?? e.z;
          const hdx = hx - e.x;
          const hdz = hz - e.z;
          const homeDist = Math.hypot(hdx, hdz);
          e.chargingAttack = null;
          if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
          if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
          if (homeDist <= 18) {
            e.legendaryState = 'idle';
            e.isHostile = false;
            e.speed = 0;
            e.sailDeploy = 0.08;
            if (e.model.root.visible) {
              this.applyShipWavePhysics(e, dt, elapsed, stormScale, nightFactor, 0);
            } else if (e.fogMesh) {
              e.fogMesh.visible = false;
            }
            continue;
          }
          const desiredHomeHeading = Math.atan2(-hdx, -hdz);
          let rDiff = desiredHomeHeading - e.heading;
          while (rDiff > Math.PI) rDiff -= Math.PI * 2;
          while (rDiff < -Math.PI) rDiff += Math.PI * 2;
          const returnSteer = THREE.MathUtils.clamp(rDiff * 1.45, -1, 1);
          e.heading += returnSteer * e.stats.turnSpeed * 0.85 * dt;
          e.sailDeploy = THREE.MathUtils.damp(e.sailDeploy, 0.72, 2.5, dt);
          e.speed = THREE.MathUtils.damp(e.speed, e.stats.maxSpeed * 0.72, 1.6, dt);
          e.x -= Math.sin(e.heading) * e.speed * dt;
          e.z -= Math.cos(e.heading) * e.speed * dt;
          this.resolveIslandCollision(e, e.legendaryScale ? 24 : 14);
          if (e.model.root.visible) {
            this.applyShipWavePhysics(e, dt, elapsed, stormScale, nightFactor, -returnSteer);
          } else if (e.fogMesh) {
            e.fogMesh.visible = false;
          }
          continue;
        }
      } else if (e.isHostile && (dist > 310 || p.sinking || Boolean(this.safeHarborName))) {
        // Lose aggro if player sails far out of combat range, enters Safe Harbor Zone, or is sinking
        e.isHostile = false;
        e.chargingAttack = null;
        e.aiMode = 'patrol';
        e.patrolHeading = e.heading;
      }

      let desiredHeading = e.heading;
      let speedFactor = 0.6;
      let turnScale = 1.0;
      let desiredSailDeploy = 0.75;
      let bossAmbushBroadsideReady = false;
      let aiAllowsStandardRam = true;

      if (e.legendaryId && e.legendaryArchetype) {
        // Dedicated Assassin's Creed Black Flag Boss State Machine (standard AI disabled)
        let partnerAlive = false;
        let partnerX = 0;
        let partnerZ = 0;
        if (e.legendaryArchetype === 'twins') {
          for (let k = 0; k < this.enemies.length; k++) {
            const partner = this.enemies[k];
            if (partner.id !== e.id && !partner.sinking && partner.legendaryId === e.legendaryId) {
              partnerAlive = true;
              partnerX = partner.x;
              partnerZ = partner.z;
              break;
            }
          }
        }

        _bossAiQuery.id = e.id;
        _bossAiQuery.archetype = e.legendaryArchetype;
        _bossAiQuery.x = e.x;
        _bossAiQuery.z = e.z;
        _bossAiQuery.heading = e.heading;
        _bossAiQuery.speed = e.speed;
        _bossAiQuery.maxSpeed = e.stats.maxSpeed;
        _bossAiQuery.hullLength = e.spec.hullLength * (e.legendaryScale || 1);
        _bossAiQuery.hullWidth = e.spec.hullWidth * (e.legendaryScale || 1);
        _bossAiQuery.hp = e.hp;
        _bossAiQuery.maxHp = e.maxHp;
        _bossAiQuery.slowTimer = e.slowTimer;
        _bossAiQuery.sailDamage = e.sailDamage;
        _bossAiQuery.bossPhase =
          e.bossPhase ||
          (e.legendaryArchetype === 'dama_negra'
            ? 'dama_standoff'
            : e.legendaryArchetype === 'impoluto'
            ? 'impoluto_widen'
            : e.legendaryArchetype === 'hms_prince'
            ? 'prince_vanish'
            : e.legendaryArchetype === 'storm_fortress'
            ? 'fortress_broadside'
            : e.legendaryArchetype === 'devils_due'
            ? 'devils_orbit'
            : e.legendaryArchetype === 'emperor'
            ? 'emperor_broadside'
            : 'twins_pincer');
        _bossAiQuery.bossPhaseTimer = e.bossPhaseTimer ?? 0;
        _bossAiQuery.preferredSide = e.aiCircleDir;
        _bossAiQuery.chargingKind = e.chargingAttack ? e.chargingAttack.kind : null;
        _bossAiQuery.enraged = Boolean(e.enraged);
        _bossAiQuery.partnerAlive = partnerAlive;
        _bossAiQuery.partnerX = partnerX;
        _bossAiQuery.partnerZ = partnerZ;

        const bossDecision = evaluateLegendaryBossAi(
          _bossAiQuery,
          _aiPlayerQuery,
          this.windDirAngle,
          this.world.islands,
          _aiActiveObstacles,
          dt
        );

        e.bossPhase = bossDecision.phase;
        e.bossPhaseTimer = bossDecision.phaseTimer;
        e.aiCircleDir = bossDecision.preferredSide;
        desiredHeading = bossDecision.desiredHeading;
        speedFactor = bossDecision.speedFactor;
        turnScale = bossDecision.turnScale;
        desiredSailDeploy = bossDecision.desiredSailDeploy;
        aiAllowsStandardRam = false;

        // HMS Prince stealth visibility transition inside the dense fog (never completely vanishes)
        if (e.legendaryArchetype === 'hms_prince') {
          const curAlpha = Number.isFinite(e.bossStealthAlpha) ? (e.bossStealthAlpha as number) : 1.0;
          const inIntroCutscene = this.cutsceneState?.ship.id === e.id;
          const targetAlpha = inIntroCutscene ? 1.0 : Math.max(0.24, bossDecision.stealthTargetAlpha);
          const fadeRate = targetAlpha > curAlpha ? 8.0 : 2.5;
          e.bossStealthAlpha = THREE.MathUtils.clamp(
            THREE.MathUtils.damp(curAlpha, targetAlpha, fadeRate, dt),
            0.24,
            1.0
          );
          e.model.root.visible = inRenderRange;
          this.applyShipStealthOpacity(e, e.bossStealthAlpha);
          if (bossDecision.requestAmbushBroadside && !e.chargingAttack) {
            bossAmbushBroadsideReady = true;
          }
        }

        // El Impoluto & The Devil's Due ram lock trigger & overshoot reset
        if (e.legendaryArchetype === 'impoluto' || e.legendaryArchetype === 'devils_due') {
          if (bossDecision.requestRamCharge && !e.chargingAttack) {
            e.chargingAttack = {
              kind: 'ram',
              timer: 3.6,
              totalTime: 3.6,
            };
            this.audio.playWaveHorn(true);
            this.showBanner(`${e.spec.name} KOÇBAŞI SALDIRISI!`);
          } else if (bossDecision.endRamCharge && e.chargingAttack?.kind === 'ram') {
            e.chargingAttack = null;
            e.heavyTimer = 4.2;
          }
        }
      } else {
        _aiEnemyQuery.id = e.id;
        _aiEnemyQuery.x = e.x;
        _aiEnemyQuery.z = e.z;
        _aiEnemyQuery.heading = e.heading;
        _aiEnemyQuery.speed = e.speed;
        _aiEnemyQuery.maxSpeed = e.stats.maxSpeed;
        _aiEnemyQuery.hullLength = e.spec.hullLength;
        _aiEnemyQuery.hullWidth = e.spec.hullWidth;
        _aiEnemyQuery.hp = e.hp;
        _aiEnemyQuery.maxHp = e.maxHp;
        _aiEnemyQuery.slowTimer = e.slowTimer;
        _aiEnemyQuery.sailDamage = e.sailDamage;
        _aiEnemyQuery.isHostile = e.isHostile;
        _aiEnemyQuery.isBoss = e.isBoss;
        _aiEnemyQuery.hasRam = Boolean(e.spec.hasRam);
        _aiEnemyQuery.shipClass = e.spec.shipClass;
        _aiEnemyQuery.aiMode = e.aiMode;
        _aiEnemyQuery.aiModeTimer = e.aiStateTimer;
        _aiEnemyQuery.aiPreferredSide = e.aiCircleDir;
        _aiEnemyQuery.aiFlankTimer = e.aiFlankTimer;
        _aiEnemyQuery.patrolHeading = e.patrolHeading;
        _aiEnemyQuery.chargingKind = e.chargingAttack ? e.chargingAttack.kind : null;

        const ai = evaluateEnemyNavalAi(
          _aiEnemyQuery,
          _aiPlayerQuery,
          this.windDirAngle,
          this.world.islands,
          _aiActiveObstacles,
          dt
        );

        e.aiMode = ai.mode;
        e.aiStateTimer = ai.modeTimer;
        e.aiCircleDir = ai.preferredSide;
        e.aiFlankTimer = ai.flankTimer;
        e.patrolHeading = ai.patrolHeading;
        desiredHeading = ai.desiredHeading;
        speedFactor = ai.speedFactor;
        turnScale = ai.turnScale;
        desiredSailDeploy = ai.desiredSailDeploy;
        aiAllowsStandardRam = ai.mode !== 'flee' && ai.mode !== 'crippled_defense';
      }

      const safeDesiredHeading = Number.isFinite(desiredHeading) ? desiredHeading : e.heading;
      const safeSpeedFactor = Number.isFinite(speedFactor) ? speedFactor : 0.7;
      const safeTurnScale = Number.isFinite(turnScale) ? turnScale : 1.0;
      const safeSailDeploy = Number.isFinite(desiredSailDeploy) ? desiredSailDeploy : 0.8;

      let diff = safeDesiredHeading - e.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = THREE.MathUtils.clamp(diff * 1.45, -1, 1);
      e.heading += steer * e.stats.turnSpeed * safeTurnScale * dt;
      if (!Number.isFinite(e.heading)) e.heading = e.homeHeading ?? 0;

      const slowMult = e.slowTimer > 0 ? 0.4 : 1.0;
      const rawEnemyWind = this.computeWindSpeedMult(e.heading);
      const enemyWindMult = THREE.MathUtils.lerp(
        0.68,
        1.08,
        THREE.MathUtils.clamp((rawEnemyWind - 0.52) / 0.55, 0, 1)
      );
      e.sailDeploy = THREE.MathUtils.damp(e.sailDeploy, safeSailDeploy, 2.8, dt);

      const enrageSpeedBoost = e.enraged ? 1.48 : 1.0;
      const targetSpd =
        e.stats.maxSpeed *
        safeSpeedFactor *
        slowMult *
        enemyWindMult *
        this.getDamageSpeedMult(e) *
        enrageSpeedBoost;
      e.speed = THREE.MathUtils.damp(
        e.speed,
        Number.isFinite(targetSpd) ? targetSpd : 0,
        e.legendaryArchetype === 'impoluto' ? 2.1 : 1.55,
        dt
      );
      if (!Number.isFinite(e.speed)) e.speed = 0;

      const nextX = e.x - Math.sin(e.heading) * e.speed * dt;
      const nextZ = e.z - Math.cos(e.heading) * e.speed * dt;
      if (Number.isFinite(nextX)) e.x = nextX;
      if (Number.isFinite(nextZ)) e.z = nextZ;
      const colMargin = e.legendaryScale
        ? Math.max(24, e.spec.hullWidth * e.legendaryScale * 0.85)
        : 14;
      this.resolveIslandCollision(e, colMargin);

      if (e.model.root.visible) {
        this.applyShipWavePhysics(e, dt, elapsed, stormScale, nightFactor, -steer);
        // Enraged Twin Boss: visibly ignite gunport cannons with blazing flames
        if (e.enraged && e.flamingShots && dist < 380) {
          e.enrageFireTimer = (e.enrageFireTimer ?? 0) - dt;
          if (e.enrageFireTimer <= 0) {
            e.enrageFireTimer = this.isLowSpec ? 0.22 : 0.13;
            e.model.root.updateMatrixWorld();
            const portOrStb = Math.random() < 0.5 ? e.model.portMuzzles : e.model.starboardMuzzles;
            if (portOrStb.length > 0) {
              const lm = portOrStb[Math.floor(Math.random() * portOrStb.length)];
              _v1.copy(lm).applyMatrix4(e.model.root.matrixWorld);
              this.vfx.spawnDamageFire(_v1.x, _v1.y + 0.18, _v1.z, true, 0.92);
            }
          }
        }
      } else if (e.fogMesh && !(e.legendaryArchetype === 'hms_prince' && e.legendaryState === 'combat')) {
        e.fogMesh.visible = false;
      }

      // Neutral ships never charge or fire attacks unless provoked
      if (!e.isHostile) {
        e.chargingAttack = null;
        if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
        if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
        continue;
      }

      // Pre-Salvo Gunport Flare & Broadside Telegraph Visuals (suppressed while HMS Prince is invisible)
      const stealthRatio = e.bossStealthAlpha ?? 1.0;
      if (e.chargingAttack && e.chargingAttack.kind === 'broadside' && stealthRatio >= 0.35) {
        const atk = e.chargingAttack;
        const progress = THREE.MathUtils.clamp(1 - atk.timer / Math.max(0.01, atk.totalTime), 0, 1);
        const flicker = 0.86 + 0.14 * Math.sin(elapsed * 28 + e.id);
        const pulseOpacity = (0.28 + progress * 0.64) * flicker * stealthRatio;
        const isPort = atk.side === 'port';

        if (e.model.portTelegraphMesh && e.model.portTelegraphMat) {
          e.model.portTelegraphMesh.visible = isPort;
          if (isPort) {
            e.model.portTelegraphMat.opacity = pulseOpacity;
            e.model.portTelegraphMat.color.setRGB(1.0, THREE.MathUtils.lerp(0.56, 0.22, progress), THREE.MathUtils.lerp(0.12, 0.04, progress));
          }
        }
        if (e.model.starboardTelegraphMesh && e.model.starboardTelegraphMat) {
          e.model.starboardTelegraphMesh.visible = !isPort;
          if (!isPort) {
            e.model.starboardTelegraphMat.opacity = pulseOpacity;
            e.model.starboardTelegraphMat.color.setRGB(1.0, THREE.MathUtils.lerp(0.56, 0.22, progress), THREE.MathUtils.lerp(0.12, 0.04, progress));
          }
        }

        e.telegraphSparkTimer -= dt;
        if (e.telegraphSparkTimer <= 0 && dist < 210) {
          e.telegraphSparkTimer = this.isLowSpec ? 0.22 : 0.13;
          const muzzles = isPort ? e.model.portMuzzles : e.model.starboardMuzzles;
          if (muzzles.length > 0) {
            const lm = muzzles[Math.floor(Math.random() * muzzles.length)];
            e.model.root.updateMatrixWorld();
            _v1.copy(lm).applyMatrix4(e.model.root.matrixWorld);
            this.vfx.spawnDamageSmoke(_v1.x, _v1.y + 0.15, _v1.z, false, 0.42);
          }
        }
      } else {
        if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
        if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;
      }

      // Storm Fortress Phase 2: When HP drops below 50%, summon Argonaut & Sceptre Man O' War escorts
      if (
        e.legendaryArchetype === 'storm_fortress' &&
        !e.fortressEscortsSpawned &&
        e.hp <= e.maxHp * 0.5 &&
        !p.sinking
      ) {
        e.fortressEscortsSpawned = true;
        this.spawnStormFortressEscorts(e);
      }

      // Storm Fortress 3-Salvo Sequential Broadside Execution (0.6s intervals)
      if (e.fortressBurstRemaining && e.fortressBurstRemaining > 0 && !p.sinking) {
        e.fortressBurstTimer = (e.fortressBurstTimer ?? 0) - dt;
        if (e.fortressBurstTimer <= 0) {
          const burstSide = e.fortressBurstSide || 'starboard';
          const predBurst = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 74, 0.05);
          e.fortressBurstAimDirX = predBurst.dirX;
          e.fortressBurstAimDirZ = predBurst.dirZ;
          e.fortressBurstAimAngle = predBurst.aimAngle;
          this.launchBroadsideVolley(e, burstSide, { x: predBurst.dirX, z: predBurst.dirZ }, 'heavy');
          e.fortressBurstRemaining -= 1;
          if (e.fortressBurstRemaining > 0) {
            e.fortressBurstTimer = 0.6;
          }
        }
      }

      // AC Pirates Telegraph & Attack Execution
      if (e.chargingAttack) {
        e.chargingAttack.timer -= dt;
        if (e.chargingAttack.timer <= 0) {
          const atk = e.chargingAttack;
          e.chargingAttack = null;
          if (e.model.portTelegraphMesh) e.model.portTelegraphMesh.visible = false;
          if (e.model.starboardTelegraphMesh) e.model.starboardTelegraphMesh.visible = false;

          if (!p.sinking && dist < 380) {
            if (atk.kind === 'broadside' && dist < 225) {
              const aimDir =
                atk.aimDirX !== undefined && atk.aimDirZ !== undefined
                  ? { x: atk.aimDirX, z: atk.aimDirZ }
                  : undefined;
              const isStormBoss = e.legendaryArchetype === 'storm_fortress';
              this.launchBroadsideVolley(
                e,
                atk.side || 'starboard',
                aimDir,
                isStormBoss ? 'heavy' : undefined
              );
              if (isStormBoss) {
                e.fortressBurstRemaining = 2;
                e.fortressBurstTimer = 0.6;
                e.fortressBurstSide = atk.side || 'starboard';
                e.fortressBurstAimDirX = atk.aimDirX;
                e.fortressBurstAimDirZ = atk.aimDirZ;
                e.fortressBurstAimAngle = atk.aimAngle;
              } else if (e.legendaryArchetype === 'hms_prince') {
                // Immediately slip back into the dense fog after ambush volley!
                e.bossPhase = 'prince_vanish';
                e.bossPhaseTimer = 5.4;
              }
            } else if (atk.kind === 'mortar') {
              e.model.root.updateMatrixWorld();
              _v1.copy(e.model.mortarMuzzle).applyMatrix4(e.model.root.matrixWorld);
              const flightTime = 1.65;
              const gravity = 28;
              const targets =
                atk.pendingMortarTargets && atk.pendingMortarTargets.length > 0
                  ? atk.pendingMortarTargets
                  : [{ x: atk.targetX ?? p.x, z: atk.targetZ ?? p.z }];

              for (let s = 0; s < targets.length; s++) {
                const tx = targets[s].x;
                const tz = targets[s].z;
                const vx = (tx - _v1.x) / flightTime;
                const vz = (tz - _v1.z) / flightTime;
                const vy = (0.3 - _v1.y + 0.5 * gravity * flightTime * flightTime) / flightTime;
                const hLen = Math.hypot(vx, vz) || 1;
                this.enqueueCannonShot({
                  delay: s * 0.22,
                  ship: e,
                  localMuzzle: e.model.mortarMuzzle,
                  kind: 'mortar',
                  fromPlayer: false,
                  flaming: Boolean(e.flamingShots || atk.spawnsFireRing),
                  spawnsFireRing: Boolean(atk.spawnsFireRing),
                  damage:
                    e.legendaryArchetype === 'dama_negra'
                      ? 140
                      : e.legendaryArchetype === 'hms_prince'
                      ? 145
                      : e.isBoss
                      ? 155
                      : 110,
                  dirX: vx / hLen,
                  dirY: 0.72,
                  dirZ: vz / hLen,
                  vx,
                  vy,
                  vz,
                  gravity,
                  aoeRadius: e.legendaryArchetype === 'dama_negra' ? 12.5 : e.isBoss ? 12.0 : 11.5,
                  flashScale: 2.35,
                  recoilSide: 0,
                });
              }
              this.audio.playMortarFire(flightTime, Math.max(0.2, 1 - dist / 280));
            }
          }
        }
      } else if (!p.sinking) {
        const enrageReloadMult = e.enraged ? 0.52 : 1.0;

        // 1) HMS Prince: Ambush Broadside upon sudden emergence in the player's blind spot
        if (e.legendaryArchetype === 'hms_prince') {
          if (bossAmbushBroadsideReady && dist < 195) {
            const rightX = Math.cos(e.heading);
            const rightZ = -Math.sin(e.heading);
            const sideDot = dx * rightX + dz * rightZ;
            const side: 'port' | 'starboard' = sideDot >= 0 ? 'starboard' : 'port';
            const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 72, 0.04);
            e.chargingAttack = {
              kind: 'broadside',
              timer: 0.85,
              totalTime: 0.85,
              side,
              aimDirX: pred.dirX,
              aimDirZ: pred.dirZ,
              aimAngle: pred.aimAngle,
            };
            this.audio.playWaveHorn(true);
            this.showBanner('HMS Prince kör noktandan pusudan çıktı!');
          }
        } else if (e.legendaryArchetype === 'dama_negra') {
          // 2) La Dama Negra: Long-range 5-6 consecutive mortar barrage + armored broadside defense
          if (e.mortarTimer <= 0 && dist > 62 && dist < 330) {
            const salvoCount = 5 + (Math.random() < 0.5 ? 1 : 0);
            const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 44, 0.05, 0.68);
            const pendingTargets: { x: number; z: number }[] = [];
            const telegraphSec = 1.65;
            for (let s = 0; s < salvoCount; s++) {
              const ang = (s / salvoCount) * Math.PI * 2 + Math.random() * 0.6;
              const rad = s === 0 ? 4 + Math.random() * 4 : 11 + Math.random() * 14;
              const mx = pred.predX + Math.cos(ang) * rad;
              const mz = pred.predZ + Math.sin(ang) * rad;
              pendingTargets.push({ x: mx, z: mz });
              this.activeEnemyMortarWarnings.push({
                x: mx,
                z: mz,
                timer: telegraphSec + 1.65 + s * 0.22,
              });
            }
            e.chargingAttack = {
              kind: 'mortar',
              timer: telegraphSec,
              totalTime: telegraphSec,
              targetX: pendingTargets[0].x,
              targetZ: pendingTargets[0].z,
              pendingMortarTargets: pendingTargets,
            };
            e.mortarTimer = 8.4 * this.getDamageReloadMult(e);
            this.showBanner(`La Dama Negra ${salvoCount} havan topu yaylımı başlattı! Kırmızı çemberlerden kaç!`);
          } else if (e.broadsideTimer <= 0 && dist < 175) {
            const rightX = Math.cos(e.heading);
            const rightZ = -Math.sin(e.heading);
            const sideDot = dx * rightX + dz * rightZ;
            if (Math.abs(sideDot) > dist * 0.42) {
              const side: 'port' | 'starboard' = sideDot >= 0 ? 'starboard' : 'port';
              const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 71, 0.07);
              e.chargingAttack = {
                kind: 'broadside',
                timer: 1.45,
                totalTime: 1.45,
                side,
                aimDirX: pred.dirX,
                aimDirZ: pred.dirZ,
                aimAngle: pred.aimAngle,
              };
              e.broadsideTimer = e.stats.broadsideReload * 1.25 * this.getDamageReloadMult(e) + 1.2;
            }
          }
        } else if (e.legendaryArchetype === 'impoluto') {
          // 3) El Impoluto focuses on widening & turbo ramming (occasional parting broadside only when widening)
          if (e.bossPhase === 'impoluto_widen' && e.broadsideTimer <= 0 && dist < 115) {
            const rightX = Math.cos(e.heading);
            const rightZ = -Math.sin(e.heading);
            const sideDot = dx * rightX + dz * rightZ;
            if (Math.abs(sideDot) > dist * 0.65) {
              const side: 'port' | 'starboard' = sideDot >= 0 ? 'starboard' : 'port';
              const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 72, 0.08);
              e.chargingAttack = {
                kind: 'broadside',
                timer: 1.25,
                totalTime: 1.25,
                side,
                aimDirX: pred.dirX,
                aimDirZ: pred.dirZ,
                aimAngle: pred.aimAngle,
              };
              e.broadsideTimer = 6.5;
            }
          }
        } else if (e.legendaryArchetype === 'storm_fortress') {
          // 4) Storm Fortress (AC Rogue Boss):
          //    - >150m: Fire Mortar Barrage leaving 10s burning fire/oil rings on water
          //    - <=220m: Red water aim zone -> 3 consecutive heavy broadside salvos (0.6s spacing)
          if (!(e.fortressBurstRemaining && e.fortressBurstRemaining > 0)) {
            if (e.mortarTimer <= 0 && dist > 150 && dist < 380) {
              const salvoCount = 5;
              const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 44, 0.05, 0.7);
              const pendingTargets: { x: number; z: number }[] = [];
              const telegraphSec = 1.65;
              for (let s = 0; s < salvoCount; s++) {
                const ang = (s / salvoCount) * Math.PI * 2 + Math.random() * 0.55;
                const rad = s === 0 ? 4 + Math.random() * 5 : 13 + Math.random() * 14;
                const mx = pred.predX + Math.cos(ang) * rad;
                const mz = pred.predZ + Math.sin(ang) * rad;
                pendingTargets.push({ x: mx, z: mz });
                this.activeEnemyMortarWarnings.push({
                  x: mx,
                  z: mz,
                  timer: telegraphSec + 1.65 + s * 0.22,
                });
              }
              e.chargingAttack = {
                kind: 'mortar',
                timer: telegraphSec,
                totalTime: telegraphSec,
                targetX: pendingTargets[0].x,
                targetZ: pendingTargets[0].z,
                pendingMortarTargets: pendingTargets,
                spawnsFireRing: true,
              };
              e.mortarTimer = 7.4 * this.getDamageReloadMult(e);
              this.showBanner('Storm Fortress ateşli havan topları fırlattı! Yanan ateş halkalarından kaç!');
            } else if (e.broadsideTimer <= 0 && dist < 220) {
              const rightX = Math.cos(e.heading);
              const rightZ = -Math.sin(e.heading);
              const sideDot = dx * rightX + dz * rightZ;
              if (Math.abs(sideDot) > dist * 0.30) {
                const side: 'port' | 'starboard' = sideDot >= 0 ? 'starboard' : 'port';
                const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 74, 0.055);
                e.chargingAttack = {
                  kind: 'broadside',
                  timer: 1.45,
                  totalTime: 1.45,
                  side,
                  aimDirX: pred.dirX,
                  aimDirZ: pred.dirZ,
                  aimAngle: pred.aimAngle,
                };
                e.broadsideTimer = 6.2 * this.getDamageReloadMult(e);
                this.showBanner('Storm Fortress 3’lü ağır yaylım atışına hazırlanıyor!');
              }
            }
          }
        } else if (dist < 245) {
          // 5) Twins (HMS Fearless & Royal Sovereign) + standard enemies/bosses
          const maxBroadsideRange = e.legendaryId ? 205 : 152;
          if (e.broadsideTimer <= 0 && dist < maxBroadsideRange) {
            const rightX = Math.cos(e.heading);
            const rightZ = -Math.sin(e.heading);
            const sideDot = dx * rightX + dz * rightZ;
            if (Math.abs(sideDot) > dist * 0.34) {
              const side: 'port' | 'starboard' = sideDot >= 0 ? 'starboard' : 'port';
              const fogDispMult = this.inFogBank ? 2.0 : 1.0;
              const pred = computePredictiveLeadAim(
                e.x,
                e.z,
                p.x,
                p.z,
                pVx,
                pVz,
                e.flamingShots ? 75 : 71,
                getEnemyDispersionByClass(e.spec.shipClass, e.isBoss) *
                  fogDispMult *
                  (e.enraged ? 0.65 : 1.0)
              );
              const chargeDur = e.enraged ? 1.05 : 1.5;
              e.chargingAttack = {
                kind: 'broadside',
                timer: chargeDur,
                totalTime: chargeDur,
                side,
                aimDirX: pred.dirX,
                aimDirZ: pred.dirZ,
                aimAngle: pred.aimAngle,
              };
              e.broadsideTimer =
                e.stats.broadsideReload *
                  (e.isBoss ? 1.2 : 1.9) *
                  this.getDamageReloadMult(e) *
                  enrageReloadMult +
                (e.enraged ? 0.75 : 1.4);
            }
          } else if (
            !e.legendaryId &&
            e.isBoss &&
            e.spec.hasRam &&
            e.heavyTimer <= 0 &&
            dist > 34 &&
            dist < 88 &&
            e.slowTimer <= 0 &&
            aiAllowsStandardRam
          ) {
            const fwdX = -Math.sin(e.heading);
            const fwdZ = -Math.cos(e.heading);
            const bowAlign = (dx * fwdX + dz * fwdZ) / Math.max(1, dist);
            if (bowAlign > 0.45) {
              e.chargingAttack = {
                kind: 'ram',
                timer: 1.85,
                totalTime: 1.85,
              };
              e.heavyTimer = 11.5 * this.getDamageReloadMult(e);
            }
          } else if (
            e.isBoss &&
            e.mortarTimer <= 0 &&
            dist > (e.legendaryArchetype === 'twins' ? 125 : 48) &&
            dist < 260 &&
            (e.legendaryArchetype !== 'twins' || e.enraged)
          ) {
            const pred = computePredictiveLeadAim(e.x, e.z, p.x, p.z, pVx, pVz, 44, 0.08, 0.72);
            const count =
              e.legendaryArchetype === 'emperor'
                ? 4
                : e.legendaryArchetype === 'devils_due'
                ? 3
                : e.enraged
                ? 2
                : 1;
            const pendingTargets: { x: number; z: number }[] = [];
            for (let s = 0; s < count; s++) {
              const mx = pred.predX + (Math.random() - 0.5) * 14;
              const mz = pred.predZ + (Math.random() - 0.5) * 14;
              pendingTargets.push({ x: mx, z: mz });
              this.activeEnemyMortarWarnings.push({ x: mx, z: mz, timer: 2.0 + 1.65 + s * 0.22 });
            }
            e.chargingAttack = {
              kind: 'mortar',
              timer: 2.0,
              totalTime: 2.0,
              targetX: pendingTargets[0].x,
              targetZ: pendingTargets[0].z,
              pendingMortarTargets: pendingTargets,
            };
            e.mortarTimer = (e.enraged ? 7.0 : 10.5) * this.getDamageReloadMult(e);
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number, elapsed: number, stormScale: number): void {
    const trailInterval = this.isLowSpec ? 0.044 : 0.026;
    for (let i = 0; i < this.projectilePool.length; i++) {
      const p = this.projectilePool[i];
      if (!p.active) continue;

      p.age += dt;
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      if (p.kind === 'chain') {
        p.mesh.rotation.y += dt * 22;
        p.mesh.rotation.x += dt * 4.5;
      }

      p.trailTimer += dt;
      if (p.trailTimer >= trailInterval) {
        p.trailTimer = 0;
        this.vfx.spawnProjectileTrail(
          p.pos.x,
          p.pos.y,
          p.pos.z,
          p.vel.x,
          p.vel.y,
          p.vel.z,
          p.kind === 'fire' || p.kind === 'grape' ? p.kind : p.flaming ? 'heavy' : p.kind
        );
        if ((p.flaming || p.kind === 'fire') && p.pos.distanceToSquared(this.camera.position) < 260 * 260) {
          this.vfx.spawnDamageFire(p.pos.x, p.pos.y, p.pos.z, false, p.kind === 'mortar' ? 0.92 : 0.68);
        }
      }

      let impacted = false;
      const targets = p.fromPlayer ? this.enemies : [this.playerShip];
      for (let t = 0; t < targets.length; t++) {
        const ship = targets[t];
        if (!ship || ship.sinking) continue;
        const dx = p.pos.x - ship.x;
        const dz = p.pos.z - ship.z;
        const hitScale = ship.legendaryScale || 1;
        const hitR = ship.spec.hullWidth * 0.95 * hitScale;
        const hitTop = (ship.spec.hullHeight + 5.5) * hitScale;
        if (dx * dx + dz * dz < hitR * hitR && p.pos.y < hitTop && p.pos.y > -2.5) {
          if (p.fromPlayer) {
            const provokedPort = this.portCities?.provokeNear(p.pos.x, p.pos.z, 96);
            if (provokedPort) {
              this.audio.playWaveHorn(true);
              this.showBanner(`${provokedPort.name} kale topları ateş açtı! Geri çekil!`);
            }
          }

          let armorRicochet = false;
          if (
            (ship.legendaryArchetype === 'dama_negra' && p.kind !== 'mortar' && p.kind !== 'heavy') ||
            (ship.legendaryArchetype === 'storm_fortress' && p.kind !== 'mortar')
          ) {
            const toAttX = p.pos.x - ship.x;
            const toAttZ = p.pos.z - ship.z;
            const aLen = Math.hypot(toAttX, toAttZ) || 1;
            const sternDot = (toAttX / aLen) * Math.sin(ship.heading) + (toAttZ / aLen) * Math.cos(ship.heading);
            armorRicochet = sternDot <= 0.42;
          }

          if (p.spawnsFireRing) {
            this.spawnBurningSeaRing(p.pos.x, p.pos.z, 13.5, 10.0);
          }

          this.damageShip(ship, p.damage, p.kind !== 'broadside', p.kind, p.pos);
          const distToCam = p.pos.distanceTo(this.camera.position);
          const atten = Math.max(0.18, 1 - distToCam / 260);

          if (armorRicochet) {
            this.vfx.spawnRicochetSparks(
              p.pos.x,
              p.pos.y,
              p.pos.z,
              p.pos.x - ship.x,
              1.4,
              p.pos.z - ship.z
            );
            this.audio.playBraceDeflect(true);
          } else {
            this.vfx.spawnShipHitEffect(
              p.pos.x,
              p.pos.y,
              p.pos.z,
              p.kind !== 'broadside' || p.flaming,
              p.kind === 'mortar'
            );
            if (p.flaming && ship.isPlayer) {
              ship.burnTimer = Math.max(ship.burnTimer || 0, 4.5);
              ship.burnTickTimer = 0.5;
              ship.burnDps = 22;
              this.vfx.spawnDamageFire(p.pos.x, p.pos.y + 0.5, p.pos.z, true, 1.35);
            }
            if (distToCam < 220 && (p.kind !== 'broadside' || p.flaming)) {
              this.vfx.triggerFlashLight(
                p.pos.x,
                p.pos.y + 0.4,
                p.pos.z,
                p.kind === 'mortar' ? 20 : 14,
                0.15,
                0xff8a2b
              );
            }
            if (p.kind === 'mortar') {
              this.audio.playMortarExplosion(atten);
              this.audio.playWoodCrack(true, atten * 0.9);
            } else {
              this.audio.playWoodImpact(p.kind === 'heavy' || p.kind === 'chain', atten);
              if (p.kind === 'heavy' || p.flaming || Math.random() < 0.45) {
                this.audio.playWoodCrack(p.kind === 'heavy' || p.flaming, atten * 0.85);
              }
            }
          }
          impacted = true;
          break;
        }
      }

      if (!impacted && p.fromPlayer && this.fortCapture) {
        const fh = this.fortCapture.tryDamageAt(p.pos.x, p.pos.y, p.pos.z, p.damage);
        if (fh.hit) {
          this.vfx.spawnShipHitEffect(p.pos.x, p.pos.y, p.pos.z, fh.towerDestroyed, p.kind === 'mortar');
          const distToCam = p.pos.distanceTo(this.camera.position);
          const atten = Math.max(0.2, 1 - distToCam / 260);
          if (fh.towerDestroyed) {
            this.audio.playMortarExplosion(atten);
            this.audio.playWoodCrack(true, atten);
            this.camShake = Math.max(this.camShake, 0.42);
            if (fh.towerX !== undefined && fh.towerY !== undefined && fh.towerZ !== undefined) {
              this.vfx.spawnMagazineExplosion(fh.towerX, fh.towerY, fh.towerZ);
            }
          } else {
            this.audio.playWoodImpact(true, atten);
          }
          if (fh.capturedNow && fh.fort) {
            const def = fh.fort.def;
            if (!this.capturedFortIds.includes(def.id)) {
              this.capturedFortIds.push(def.id);
            }
            this.audio.playQuestComplete();
            this.callbacks.onFortCaptured?.(def.id, def.name, def.rewardGold);
            this.showBanner(`${def.name} ele geçirildi! +${def.rewardGold} Altın — Dost kale kuruldu!`);
          }
          impacted = true;
        }
      }

      const waterY = sampleGerstnerWave(p.pos.x, p.pos.z, elapsed, stormScale).height;
      if (!impacted && p.pos.y <= waterY) {
        const isMortar = p.kind === 'mortar';
        const splashIntensity = isMortar ? 2.35 : p.kind === 'heavy' || p.kind === 'chain' ? 1.45 : 1.0;
        this.spawnWaterSplash(p.pos.x, waterY, p.pos.z, isMortar, splashIntensity);
        const distToCam = p.pos.distanceTo(this.camera.position);
        const atten = Math.max(0.12, 1 - distToCam / 220);

        if (isMortar) {
          this.audio.playMortarExplosion(atten);
          this.vfx.spawnShipHitEffect(p.pos.x, waterY + 1.0, p.pos.z, true, true);
          if (p.spawnsFireRing) {
            this.spawnBurningSeaRing(p.pos.x, p.pos.z, 13.5, 10.0);
          }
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
        // Provoke enemy ships or port fortress cannons if a player shot lands near them
        if (p.fromPlayer) {
          const provokedPort = this.portCities?.provokeNear(p.pos.x, p.pos.z, 92);
          if (provokedPort) {
            this.audio.playWaveHorn(true);
            this.showBanner(`${provokedPort.name} kale topları ateş açtı! Geri çekil!`);
          }
          const provokeR = isMortar ? p.aoeRadius + 14 : 24;
          for (let t = 0; t < this.enemies.length; t++) {
            const ship = this.enemies[t];
            if (!ship || ship.sinking || ship.isHostile) continue;
            const d = Math.hypot(p.pos.x - ship.x, p.pos.z - ship.z);
            if (d <= provokeR) {
              ship.isHostile = true;
              if (ship.legendaryId) ship.legendaryState = 'combat';
              this.showBanner(`${ship.spec.name} ateşe karşılık veriyor!`);
            }
          }
        }
        impacted = true;
      }

      if (impacted || p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
      }
    }
  }

  private damageShip(
    ship: ActiveShip,
    dmg: number,
    heavyHit: boolean,
    kind: 'broadside' | 'heavy' | 'mortar' | 'chain' | 'fire' | 'grape' = 'broadside',
    hitWorldPos?: THREE.Vector3
  ): void {
    if (ship.sinking) return;

    if (!ship.isPlayer && !ship.isHostile) {
      ship.isHostile = true;
      if (ship.legendaryId) ship.legendaryState = 'combat';
      this.showBanner(`${ship.spec.name} ateşe karşılık veriyor!`);
    }

    // Record local hit side & hull scorch patch for progressive visual damage
    let localHitX = (Math.random() < 0.5 ? -1 : 1) * ship.spec.hullWidth * 0.42;
    let localHitY = ship.spec.hullHeight * 0.28;
    let localHitZ = (Math.random() - 0.5) * ship.spec.hullLength * 0.45;
    if (hitWorldPos) {
      ship.model.root.updateMatrixWorld();
      _v3.copy(hitWorldPos);
      ship.model.root.worldToLocal(_v3);
      localHitX = THREE.MathUtils.clamp(_v3.x, -ship.spec.hullWidth * 0.5, ship.spec.hullWidth * 0.5);
      localHitY = THREE.MathUtils.clamp(_v3.y, -ship.spec.hullHeight * 0.3, ship.spec.hullHeight * 0.65);
      localHitZ = THREE.MathUtils.clamp(_v3.z, -ship.spec.hullLength * 0.46, ship.spec.hullLength * 0.46);
    }
    const zones = ship.model.hullUniforms.uScorchZones.value;
    zones[ship.scorchCursor].set(localHitX, localHitY, localHitZ, heavyHit ? 1.0 : 0.72);
    ship.scorchCursor = (ship.scorchCursor + 1) % zones.length;
    const sideSign = Math.abs(localHitX) > 0.25 ? Math.sign(localHitX) : ship.damagedSideBias || 1;
    ship.damagedSideBias = THREE.MathUtils.clamp(ship.damagedSideBias * 0.72 + sideSign * 0.35, -1, 1);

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
      // Armored legendary bosses: La Dama Negra & Storm Fortress (sides & bow armored; stern weak point!)
      let sternHit = true;
      if (ship.legendaryArchetype === 'storm_fortress' && kind !== 'mortar') {
        const attackerX = hitWorldPos ? hitWorldPos.x : this.playerShip.x;
        const attackerZ = hitWorldPos ? hitWorldPos.z : this.playerShip.z;
        const toAttX = attackerX - ship.x;
        const toAttZ = attackerZ - ship.z;
        const len = Math.hypot(toAttX, toAttZ) || 1;
        const sternDot = (toAttX / len) * Math.sin(ship.heading) + (toAttZ / len) * Math.cos(ship.heading);
        sternHit = sternDot > 0.42;
        if (!sternHit) {
          finalDmg = Math.max(4, Math.round(dmg * 0.25));
          if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
            this.showBanner('Storm Fortress zırh plakalarından sekti (-%75 hasar)! Kıç/dümen kısmına vur!');
            ship.ricochetWarnTimer = 2.2;
          }
        } else {
          const sternCritMult = 1.65 + this.crewBonuses.critMultiplierBonus;
          finalDmg = Math.round(dmg * sternCritMult);
          this.audio.playCriticalHit();
          if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
            this.showBanner(`STORM FORTRESS KIÇ ZAYIF NOKTA! KRİTİK ×${sternCritMult.toFixed(1)}`);
            ship.ricochetWarnTimer = 1.5;
          }
        }
      } else if (ship.legendaryArchetype === 'dama_negra' && kind === 'heavy') {
        finalDmg = Math.round(dmg * 1.15);
        this.audio.playCriticalHit();
        if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
          this.showBanner('ZIRH DELİNDİ! Ağır Gülle La Dama Negra zırhını parçaladı!');
          ship.ricochetWarnTimer = 1.8;
        }
      } else if (ship.legendaryArchetype === 'dama_negra' && kind !== 'mortar') {
        const attackerX = hitWorldPos ? hitWorldPos.x : this.playerShip.x;
        const attackerZ = hitWorldPos ? hitWorldPos.z : this.playerShip.z;
        const toAttX = attackerX - ship.x;
        const toAttZ = attackerZ - ship.z;
        const len = Math.hypot(toAttX, toAttZ) || 1;
        // Ship forward is (-sin(heading), -cos(heading)), so stern rear vector is (+sin(heading), +cos(heading))
        const sternDot = (toAttX / len) * Math.sin(ship.heading) + (toAttZ / len) * Math.cos(ship.heading);
        sternHit = sternDot > 0.42;
        if (!sternHit) {
          finalDmg = Math.max(3, Math.round(dmg * 0.1));
          if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
            this.showBanner('La Dama Negra zırhından sekti! Ağır Gülle veya kıçtan vur!');
            ship.ricochetWarnTimer = 2.4;
          }
        } else {
          const sternCritMult = 2.0 + this.crewBonuses.critMultiplierBonus;
          finalDmg = Math.round(dmg * sternCritMult);
          this.audio.playCriticalHit();
          if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
            this.showBanner(`LA DAMA NEGRA KIÇ ZAYIF NOKTA! KRİTİK ×${sternCritMult.toFixed(1)}`);
            ship.ricochetWarnTimer = 1.6;
          }
        }
      }

      // Legendary Powder-Barrel Weak Point opening & detonation system
      if (ship.legendaryId && ship.powderBarrels && ship.powderBarrels.length > 0) {
        const activeBarrels = ship.powderBarrels.filter((b) => b.active);
        if (sternHit && (kind === 'broadside' || kind === 'heavy')) {
          ship.hitsSinceBarrel = (ship.hitsSinceBarrel || 0) + 1;
          if (ship.hitsSinceBarrel >= 3 && activeBarrels.length < 2) {
            const hidden = ship.powderBarrels.filter((b) => !b.active);
            if (hidden.length > 0) {
              const pick = hidden[Math.floor(Math.random() * hidden.length)];
              pick.active = true;
              pick.mesh.visible = true;
              ship.weakPointTimer = Math.max(ship.weakPointTimer, 6.5);
              this.showBanner(`${ship.spec.name}: Barut fıçısı açıldı! Kritik vuruş yap!`);
            }
            ship.hitsSinceBarrel = 0;
          }
        }

        // Hit while red powder barrel is exposed -> HUGE critical barrel explosion!
        if (activeBarrels.length > 0 && sternHit) {
          const hitSide = Math.abs(localHitX) > 0.15 ? Math.sign(localHitX) : 0;
          const matched = activeBarrels.find((b) => hitSide === 0 || b.side === hitSide) || activeBarrels[0];
          if (matched && (kind === 'heavy' || kind === 'mortar' || Math.abs(localHitZ - matched.localZ) < ship.spec.hullLength * 0.28 || ship.weakPointTimer > 0)) {
            matched.active = false;
            matched.mesh.visible = false;
            const critMult = 2.6 + this.crewBonuses.critMultiplierBonus;
            finalDmg = Math.round(dmg * critMult);
            this.audio.playCriticalHit();
            this.audio.playWoodCrack(true, 1.0);
            this.audio.playMortarExplosion(0.95);
            this.vfx.spawnMagazineExplosion(
              hitWorldPos ? hitWorldPos.x : ship.x,
              (hitWorldPos ? hitWorldPos.y : 3.5) + 1.2,
              hitWorldPos ? hitWorldPos.z : ship.z,
              1.45
            );
            this.camShake = Math.max(this.camShake, 0.72);
            this.showBanner(`BARUT FIÇISI PATLADI! KRİTİK HASAR ×${critMult.toFixed(1)}`);
            ship.weakPointTimer = Math.max(0, ship.weakPointTimer - 2.0);
          }
        }
      }
      if (kind === 'chain') {
        ship.slowTimer = Math.max(ship.slowTimer, 6.5 + this.crewBonuses.chainSlowExtraSec);
        ship.weakPointTimer = Math.max(ship.weakPointTimer, 4.5);
        this.advanceQuest('chain_shred', 1);
        if (ship.chargingAttack) {
          ship.chargingAttack = null;
          this.showBanner(`${ship.spec.name} saldırısı zincirle kesildi! Hız -%60!`);
        } else if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
          this.showBanner(`${ship.spec.name} yelkenleri parçalandı! Hız -%60!`);
          ship.ricochetWarnTimer = 2.0;
        }
      } else if (kind === 'grape') {
        ship.crewSlowTimer = 7.0;
        if (!ship.ricochetWarnTimer || ship.ricochetWarnTimer <= 0) {
          this.showBanner(`${ship.spec.name} mürettebatı sarsıldı! Top doldurma %50 yavaşladı!`);
          ship.ricochetWarnTimer = 2.2;
        }
      } else if (ship.weakPointTimer > 0 && !ship.legendaryId) {
        const critMult = 2.2 + this.crewBonuses.critMultiplierBonus;
        finalDmg = Math.round(dmg * critMult);
        ship.weakPointTimer = Math.max(0, ship.weakPointTimer - 1.2);
        this.audio.playCriticalHit();
        this.vfx.spawnShipHitEffect(ship.x, 3.2, ship.z, true, true);
        this.showBanner(`KRİTİK VURUŞ! (Zayıf Nokta ×${critMult.toFixed(1)})`);
      } else if (kind === 'heavy') {
        ship.weakPointTimer = Math.max(ship.weakPointTimer, 6.0);
      } else if (kind === 'broadside' || kind === 'fire') {
        ship.weakPointTimer = Math.max(ship.weakPointTimer, 4.5);
      }

      // Fire Shot & Heated Heavy Shot ignite enemy ships with a 6-second burning DoT
      if (kind === 'fire' || kind === 'heavy') {
        ship.burnTimer = 6.0;
        ship.burnTickTimer = 1.0;
        ship.burnDps = Math.max(24, Math.round(this.playerShip.stats.broadsideDmg * (kind === 'heavy' ? 0.55 : 0.48)));
        this.vfx.spawnDamageFire(
          hitWorldPos ? hitWorldPos.x : ship.x,
          (hitWorldPos ? hitWorldPos.y : 3.2) + 0.8,
          hitWorldPos ? hitWorldPos.z : ship.z,
          true,
          ship.isBoss ? 1.65 : 1.25
        );
        if (kind === 'heavy') {
          this.camShake = Math.max(this.camShake, 0.55);
        }
      }
    }

    const prevHpRatio = ship.hp / Math.max(1, ship.maxHp);
    ship.hp = Math.max(0, ship.hp - finalDmg);
    const nextHpRatio = ship.hp / Math.max(1, ship.maxHp);

    // Sail tearing: Chain Shot shreds canvas heavily; cannon hits tear proportionally
    const sailTearGain =
      kind === 'chain'
        ? 0.34
        : kind === 'mortar' || kind === 'heavy'
        ? 0.08
        : 0.032;
    ship.sailDamage = THREE.MathUtils.clamp(
      Math.max(ship.sailDamage + sailTearGain, nextHpRatio < 0.7 ? (0.7 - nextHpRatio) * 0.45 : 0),
      0,
      1
    );

    if (ship.isPlayer && finalDmg > 0) {
      if (heavyHit || finalDmg >= ship.maxHp * 0.08) {
        this.camShake = Math.max(this.camShake, 0.46);
      } else {
        this.camShake = Math.max(this.camShake, 0.17);
      }
    }

    // One-shot upper mast snap event when dropping below 15% HP
    if (ship.hp > 0 && nextHpRatio < 0.15 && !ship.mastBroken) {
      ship.mastBroken = true;
      ship.model.root.updateMatrixWorld();
      _v2.copy(ship.model.brokenMastPivotLocal).applyMatrix4(ship.model.root.matrixWorld);
      this.vfx.spawnMastSnapBurst(_v2.x, _v2.y, _v2.z);
      const distToCam = _v2.distanceTo(this.camera.position);
      this.audio.playWoodImpact(true, Math.max(0.25, 1 - distToCam / 220));
      if (ship.isPlayer) {
        this.camShake = Math.max(this.camShake, 0.65);
        this.showBanner('Üst direk kırıldı! Gemi batmak üzere!');
      } else if (prevHpRatio >= 0.15) {
        this.showBanner(`${ship.spec.name} direği devrildi!`);
      }
    }

    if (ship.hp <= 0) {
      ship.sinking = true;
      ship.sinkProgress = 0;
      ship.sinkDuration = 4.35 + Math.random() * 0.55;
      ship.sinkPitchDir = Math.random() < 0.5 ? 1 : -1;
      ship.sinkRollDir = ship.damagedSideBias >= 0 ? 1 : -1;
      ship.sinkStartPitch = ship.model.root.rotation.x;
      ship.sinkStartRoll = ship.model.root.rotation.z;
      ship.wreckSpawned = false;
      ship.chargingAttack = null;
      this.audio.playShipSink();
      this.vfx.spawnMagazineExplosion(
        ship.x,
        ship.model.root.position.y + 2.2,
        ship.z,
        ship.isBoss ? 1.45 : 1.1
      );

      if (ship.isPlayer) {
        this.camShake = Math.max(this.camShake, 0.95);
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
          this.applyShipHeal(this.playerShip, healGain, false);
        }
        this.callbacks.onKillReward(goldReward, infamyReward, ship.spec.name, ship.isBoss);
        this.showBanner(`${ship.spec.name} batırıldı! +${goldReward} Altın`);

        // Advance active Side Quests
        this.advanceQuest('sink_enemies', 1);
        if (ship.isBoss) {
          this.advanceQuest('destroy_boss', 1);
        }
        if (ship.bountyId && this.callbacks.onBountyCompleted) {
          const bDef = getBountyById(ship.bountyId);
          const bountyBonus = bDef ? bDef.rewardGold : 1100;
          this.callbacks.onBountyCompleted(ship.bountyId, bountyBonus);
          this.audio.playQuestComplete();
          this.showBanner(`Aranan Korsan Ödülü: +${bountyBonus} Altın!`);
        }

        // Legendary Boss defeat / Twin Ships enrage logic
        if (ship.legendaryId) {
          const legDef = getLegendaryById(ship.legendaryId);
          const survivingTwin =
            ship.legendaryArchetype === 'twins'
              ? this.enemies.find(
                  (e) => e.id !== ship.id && !e.sinking && e.legendaryId === ship.legendaryId
                )
              : null;

          if (survivingTwin) {
            survivingTwin.enraged = true;
            survivingTwin.flamingShots = true;
            survivingTwin.bossPhase = 'twins_enraged';
            survivingTwin.bossPhaseTimer = 0;
            survivingTwin.broadsideTimer = Math.min(survivingTwin.broadsideTimer, 0.9);
            survivingTwin.model.lanternMats.forEach((lm) => {
              lm.color.setHex(0xff5500);
              lm.emissive.setHex(0xff2200);
              lm.emissiveIntensity = 4.5;
            });
            survivingTwin.bossSubtitle = 'ÖFKELİ — Alevli Gülleler & Yüksek Hız!';
            this.audio.playWaveHorn(true);
            this.showBanner(`${survivingTwin.spec.name} ÖFKELENDİ! Topları alev aldı, hızlandı!`);
          } else if (legDef) {
            this.defeatedLegendaryIds.add(legDef.id);
            this.legendaryRespawnTimers.set(legDef.id, { timer: 60.0, leftZone: false });
            this.bossMusic.stopImmediate();
            this.bossMusic.playVictoryFanfare(this.audio.getAudioRouting());
            this.audio.playQuestComplete();
            this.callbacks.onLegendaryDefeated?.(
              legDef.id,
              legDef.name,
              legDef.rewardGold,
              legDef.rewardInfamy,
              legDef.rewardHull,
              legDef.rewardSail
            );
            this.showBanner(
              `EFSANEVİ ZAFER: ${legDef.name}! +${legDef.rewardGold} Altın! (60 sn sonra yeniden doğacak)`
            );
          }
        }

        // Drop floating loot crates & gunpowder barrels (Bosses drop 3 crates with guaranteed Repair & Ammo!)
        const dropCount = ship.isBoss ? 3 : 1;
        for (let d = 0; d < dropCount; d++) {
          const kind: LootKind = ship.isBoss
            ? d === 0
              ? 'gold'
              : d === 1
              ? 'repair'
              : 'ammo'
            : (() => {
                const r = Math.random();
                return r < 0.55 ? 'gold' : r < 0.8 ? 'repair' : 'ammo';
              })();
          const offX = ship.x + (dropCount > 1 ? (d - 1) * 9 : 0);
          const offZ = ship.z + (dropCount > 1 ? Math.sin(d * 2.1) * 6 : 0);
          const crate = createLootCrateMesh(kind);
          crate.position.set(offX, 0, offZ);
          this.scene.add(crate);
          this.loots.push({
            id: this.nextEntityId++,
            kind,
            mesh: crate,
            ringMesh: crate.getObjectByName('lootRing') as THREE.Mesh | undefined,
            beamMesh: crate.getObjectByName('lootBeam') as THREE.Mesh | undefined,
            x: offX,
            z: offZ,
            gold: kind === 'gold' ? Math.round(goldReward * 0.65) : Math.round(goldReward * 0.25),
            heal: kind === 'repair' ? Math.round(this.playerShip.maxHp * 0.25 * this.crewBonuses.lootHealMult) : 0,
            ammoReset: kind === 'ammo',
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
  }

  private updateLoots(dt: number, elapsed: number, stormScale: number): void {
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const loot = this.loots[i];
      const dx = this.playerShip.x - loot.x;
      const dz = this.playerShip.z - loot.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 540) {
        this.scene.remove(loot.mesh);
        this.loots.splice(i, 1);
        continue;
      }

      // Magnetic attraction zone (38m): crates glide smoothly toward the player ship
      if (dist < 38 && dist > 0.5 && !this.playerShip.sinking) {
        const pullSpeed = THREE.MathUtils.lerp(18, 42, 1 - dist / 38);
        loot.x += (dx / dist) * pullSpeed * dt;
        loot.z += (dz / dist) * pullSpeed * dt;
      }

      const wave = sampleGerstnerWave(loot.x, loot.z, elapsed, stormScale);
      loot.mesh.position.set(loot.x, wave.height + 0.2, loot.z);
      loot.mesh.rotation.y += dt * 1.1;
      loot.mesh.rotation.z = Math.sin(elapsed * 2.2 + loot.phase) * 0.14;
      if (loot.ringMesh) {
        const s = 0.92 + Math.sin(elapsed * 4.5 + loot.phase) * 0.18;
        loot.ringMesh.scale.set(s, s, s);
      }

      if (dist < 16 && !this.playerShip.sinking) {
        if (loot.heal > 0) {
          this.applyShipHeal(this.playerShip, loot.heal, false);
        }
        if (loot.ammoReset) {
          this.playerShip.mortarTimer = 0;
          this.playerShip.chainTimer = 0;
          this.playerShip.fireTimer = 0;
          this.playerShip.grapeTimer = 0;
          this.heavyAmmo = Math.min(this.playerShip.stats.heavyMaxAmmo, this.heavyAmmo + 10);
        }
        this.audio.playLootPickup(loot.kind);
        this.callbacks.onLootCollected(loot.gold, loot.heal, loot.kind);
        this.advanceQuest('collect_loot', 1);

        if (loot.kind === 'repair') {
          this.showBanner(`Tamir Sandığı: +%25 Can (+${loot.heal}) & +${loot.gold} Altın`);
        } else if (loot.kind === 'ammo') {
          this.showBanner(`Cephane Varili: Havan & Zincir Hazır! +${loot.gold} Altın`);
        } else {
          this.showBanner(`Altın Sandığı toplandı: +${loot.gold} Altın`);
        }
        this.scene.remove(loot.mesh);
        this.loots.splice(i, 1);
      }
    }
  }

  private updateAimIndicators(elapsed: number, stormScale: number): void {
    const camLook = this.getCameraLookDirXZ();
    const target = this.findNearestEnemy(230);
    if (!this.playerShip.sinking) {
      if (this.mortarAimActive) {
        const wy = sampleGerstnerWave(this.mortarTargetPos.x, this.mortarTargetPos.z, elapsed, stormScale).height;
        this.mortarRing.position.set(this.mortarTargetPos.x, wy + 0.48, this.mortarTargetPos.z);
        this.mortarRing.rotation.z = elapsed * 0.7;
        this.mortarRing.scale.setScalar(1.0 + Math.sin(elapsed * 5.0) * 0.03);
        this.mortarRingMat.uniforms.uTime.value = elapsed;
        this.mortarRingMat.uniforms.uAimActive.value = 1.0;
        this.mortarRing.visible = true;
      } else {
        const mPos = this.computeMortarTargetPosition();
        const wy = sampleGerstnerWave(mPos.x, mPos.z, elapsed, stormScale).height;
        this.mortarRing.position.set(mPos.x, wy + 0.35, mPos.z);
        this.mortarRing.rotation.z = elapsed * 0.35;
        this.mortarRing.scale.setScalar(0.55);
        this.mortarRingMat.uniforms.uTime.value = elapsed;
        this.mortarRingMat.uniforms.uAimActive.value = 0.0;
        this.mortarRing.visible = this.playerShip.mortarTimer <= 0.05;
      }
      this.aimLine.visible = !this.mortarAimActive;

      // Dynamic aim arc & aim line color matching selected AC Pirates ammo type
      const ammoBaseHex =
        this.selectedAmmo === 'chain'
          ? 0x0284c7
          : this.selectedAmmo === 'grape'
          ? 0xca8a04
          : this.selectedAmmo === 'heavy'
          ? 0xdc2626
          : 0xea580c;
      const ammoEdgeHex =
        this.selectedAmmo === 'chain'
          ? 0x7dd3fc
          : this.selectedAmmo === 'grape'
          ? 0xfef08a
          : this.selectedAmmo === 'heavy'
          ? 0xfca5a5
          : 0xfdba74;
      this.broadsideFanMat.uniforms.uBaseColor.value.setHex(ammoBaseHex);
      this.broadsideFanMat.uniforms.uEdgeColor.value.setHex(ammoEdgeHex);
      (this.aimLine.material as THREE.LineBasicMaterial).color.setHex(ammoEdgeHex);

      // Orient sleek 3D broadside firing arc along camera look direction
      const rightX = Math.cos(this.playerShip.heading);
      const rightZ = -Math.sin(this.playerShip.heading);
      const dotRight = camLook.x * rightX + camLook.z * rightZ;
      const py = sampleGerstnerWave(this.playerShip.x, this.playerShip.z, elapsed, stormScale).height;
      const aimingBroadside = Math.abs(dotRight) > 0.24;
      const activeCd =
        this.selectedAmmo === 'chain'
          ? this.playerShip.chainTimer
          : this.selectedAmmo === 'grape'
          ? this.playerShip.grapeTimer
          : this.selectedAmmo === 'heavy'
          ? this.playerShip.heavyTimer
          : this.playerShip.fireTimer;
      const ready = activeCd <= 0.05 && this.playerShip.broadsideTimer <= 0.05;

      this.broadsideFanMesh.position.set(this.playerShip.x, py + 0.32, this.playerShip.z);
      this.broadsideFanMesh.rotation.y = Math.atan2(camLook.x, camLook.z);
      if (this.selectedAmmo === 'grape') {
        this.broadsideFanMesh.scale.set(1.24, 1.0, 0.86);
      } else {
        this.broadsideFanMesh.scale.set(1.0, 1.0, 1.0);
      }
      this.broadsideFanMesh.visible = !this.mortarAimActive && (Boolean(target) || aimingBroadside);
      this.broadsideFanMat.uniforms.uTime.value = elapsed;
      this.broadsideFanMat.uniforms.uOpacity.value = ready ? (target ? 0.58 : 0.42) : 0.16;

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

    // Render Crimson Water Firing Arcs for all charging enemy broadsides (plus active Storm Fortress triple burst)
    let arcCursor = 0;
    let chargingEnemy: ActiveShip | null = null;
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.sinking) continue;
      const isBurstActive = (en.fortressBurstRemaining ?? 0) > 0 && en.fortressBurstAimAngle !== undefined;
      if (!en.chargingAttack && !isBurstActive) continue;
      if (!chargingEnemy && en.chargingAttack) chargingEnemy = en;
      if (
        en.chargingAttack?.kind === 'broadside' &&
        en.chargingAttack.aimAngle !== undefined &&
        arcCursor < this.enemyBroadsideArcs.length
      ) {
        const arc = this.enemyBroadsideArcs[arcCursor++];
        const ey = sampleGerstnerWave(en.x, en.z, elapsed, stormScale).height;
        const progress = THREE.MathUtils.clamp(
          1 - en.chargingAttack.timer / Math.max(0.01, en.chargingAttack.totalTime),
          0,
          1
        );
        arc.mesh.position.set(en.x, ey + 0.34, en.z);
        arc.mesh.rotation.y = en.chargingAttack.aimAngle;
        arc.mesh.visible = true;
        arc.mat.uniforms.uTime.value = elapsed;
        arc.mat.uniforms.uProgress.value = progress;
        arc.mat.uniforms.uOpacity.value = 0.34 + progress * 0.42;
      } else if (isBurstActive && en.fortressBurstAimAngle !== undefined && arcCursor < this.enemyBroadsideArcs.length) {
        const arc = this.enemyBroadsideArcs[arcCursor++];
        const ey = sampleGerstnerWave(en.x, en.z, elapsed, stormScale).height;
        arc.mesh.position.set(en.x, ey + 0.34, en.z);
        arc.mesh.rotation.y = en.fortressBurstAimAngle;
        arc.mesh.visible = true;
        arc.mat.uniforms.uTime.value = elapsed;
        arc.mat.uniforms.uProgress.value = 0.92;
        arc.mat.uniforms.uOpacity.value = 0.68;
      }
    }
    for (let i = arcCursor; i < this.enemyBroadsideArcs.length; i++) {
      this.enemyBroadsideArcs[i].mesh.visible = false;
    }

    if (chargingEnemy && chargingEnemy.chargingAttack && (chargingEnemy.bossStealthAlpha ?? 1) >= 0.35) {
      const cy = sampleGerstnerWave(chargingEnemy.x, chargingEnemy.z, elapsed, stormScale).height;
      this.enemyDangerRingMesh.position.set(chargingEnemy.x, cy + 0.35, chargingEnemy.z);
      this.enemyDangerRingMesh.scale.setScalar(1.0 + Math.sin(elapsed * 14) * 0.12);
      this.enemyDangerRingMesh.visible = true;
    } else {
      this.enemyDangerRingMesh.visible = false;
    }

    // Render all active red Mortar Landing Warning Rings (supports La Dama Negra's 5-6 consecutive shells)
    let warnCursor = 0;
    for (let i = 0; i < this.activeEnemyMortarWarnings.length && warnCursor < this.enemyMortarWarnPool.length; i++) {
      const w = this.activeEnemyMortarWarnings[i];
      const wy = sampleGerstnerWave(w.x, w.z, elapsed, stormScale).height;
      const ring = this.enemyMortarWarnPool[warnCursor++];
      ring.position.set(w.x, wy + 0.36, w.z);
      ring.scale.setScalar(0.92 + Math.sin(elapsed * 12 + i * 0.9) * 0.09);
      ring.visible = true;
    }
    if (
      chargingEnemy &&
      chargingEnemy.chargingAttack?.kind === 'mortar' &&
      !chargingEnemy.chargingAttack.pendingMortarTargets?.length &&
      chargingEnemy.chargingAttack.targetX !== undefined &&
      chargingEnemy.chargingAttack.targetZ !== undefined &&
      warnCursor < this.enemyMortarWarnPool.length
    ) {
      const mx = chargingEnemy.chargingAttack.targetX;
      const mz = chargingEnemy.chargingAttack.targetZ;
      const my = sampleGerstnerWave(mx, mz, elapsed, stormScale).height;
      const ring = this.enemyMortarWarnPool[warnCursor++];
      ring.position.set(mx, my + 0.36, mz);
      ring.scale.setScalar(0.92 + Math.sin(elapsed * 12) * 0.09);
      ring.visible = true;
    }
    for (let i = warnCursor; i < this.enemyMortarWarnPool.length; i++) {
      this.enemyMortarWarnPool[i].visible = false;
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
    if (this.shipyardMode) {
      const h = ship.heading;
      const L = ship.spec.hullLength;
      const H = ship.spec.hullHeight;
      const totalYaw = h + this.shipyardYawOffset;
      const horizDist = Math.cos(this.shipyardPitch) * this.shipyardDistance;
      const vertDist = Math.sin(this.shipyardPitch) * this.shipyardDistance + 1.8;

      if (this.shipyardFocus === 'prow') {
        _v3.set(
          ship.x - Math.sin(h) * (L * 0.56),
          ship.model.root.position.y + H * 0.52,
          ship.z - Math.cos(h) * (L * 0.56)
        );
      } else if (this.shipyardFocus === 'sails') {
        _v3.set(
          ship.x - Math.sin(h) * 1.5,
          ship.model.root.position.y + Math.max(5.5, H * 1.15),
          ship.z - Math.cos(h) * 1.5
        );
      } else {
        // Shift focal target slightly downward so the ship sits proudly in the upper viewport above the bottom drawer
        _v3.set(
          ship.x,
          ship.model.root.position.y + 0.5,
          ship.z
        );
      }

      _v2.set(
        _v3.x + Math.sin(totalYaw) * horizDist,
        Math.max(2.6, _v3.y + vertDist),
        _v3.z + Math.cos(totalYaw) * horizDist
      );

      this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _v2.x, 6.0, dt);
      this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _v2.y, 6.0, dt);
      this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _v2.z, 6.0, dt);

      this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _v3.x, 7.0, dt);
      this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _v3.y, 7.0, dt);
      this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _v3.z, 7.0, dt);

      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    // 3.5s Cinematic Intro Cutscene focusing on the Legendary Ship's prow slicing waves
    if (this.cutsceneState && !this.cutsceneState.ship.sinking) {
      const boss = this.cutsceneState.ship;
      const tNorm = 1 - Math.max(0, this.cutsceneState.timer) / Math.max(0.1, this.cutsceneState.duration);
      const bH = boss.heading;
      const bL = boss.spec.hullLength * (boss.legendaryScale ?? 1.45);
      // Sweep dramatically across the front 3/4 prow arc
      const sweepAngle = bH + Math.PI + THREE.MathUtils.lerp(-0.68, 0.55, tNorm);
      const prowDist = Math.max(46, bL * 1.15);
      _v2.set(
        boss.x + Math.sin(sweepAngle) * prowDist,
        boss.model.root.position.y + THREE.MathUtils.lerp(9.5, 13.5, tNorm),
        boss.z + Math.cos(sweepAngle) * prowDist
      );
      _v3.set(
        boss.x - Math.sin(bH) * (bL * 0.2),
        boss.model.root.position.y + 6.5,
        boss.z - Math.cos(bH) * (bL * 0.2)
      );
      this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _v2.x, 4.2, dt);
      this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _v2.y, 4.2, dt);
      this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _v2.z, 4.2, dt);
      this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _v3.x, 5.2, dt);
      this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _v3.y, 5.2, dt);
      this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _v3.z, 5.2, dt);
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    // Black Flag Tactical Overhead Mortar Aiming Camera
    if (this.mortarAimActive && !ship.sinking) {
      const midX = THREE.MathUtils.lerp(ship.x, this.mortarTargetPos.x, 0.58);
      const midZ = THREE.MathUtils.lerp(ship.z, this.mortarTargetPos.z, 0.58);
      const distToTarget = Math.hypot(this.mortarTargetPos.x - ship.x, this.mortarTargetPos.z - ship.z);
      const camH = THREE.MathUtils.clamp(78 + distToTarget * 0.42, 82, 158);
      const backYaw = ship.heading + this.camYawOffset;
      _v2.set(
        midX + Math.sin(backYaw) * (camH * 0.42),
        camH,
        midZ + Math.cos(backYaw) * (camH * 0.42)
      );
      _v3.set(midX, 0.5, midZ);
      this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _v2.x, 6.2, dt);
      this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _v2.y, 6.2, dt);
      this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _v2.z, 6.2, dt);
      this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _v3.x, 7.2, dt);
      this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _v3.y, 7.2, dt);
      this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _v3.z, 7.2, dt);
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
      return;
    }

    const viewW = this.container.clientWidth || window.innerWidth;
    const viewH = this.container.clientHeight || window.innerHeight;
    const isLandscape = viewW > viewH;
    // Over-the-shoulder elevated isometric pirate camera so tall sails never block the forward horizon
    const effectiveDist = isLandscape ? this.camDistance * 1.32 : this.camDistance * 1.16;
    const extraHeight = isLandscape ? 5.2 : 2.6;

    const totalYaw = ship.heading + this.camYawOffset;
    const horizDist = Math.cos(this.camPitch) * effectiveDist;
    const vertDist = Math.sin(this.camPitch) * effectiveDist + 6.0 + extraHeight;

    _v2.set(
      ship.x + Math.sin(totalYaw) * horizDist,
      Math.max(5.5, ship.model.root.position.y + vertDist),
      ship.z + Math.cos(totalYaw) * horizDist
    );

    _v3.set(
      ship.x - Math.sin(ship.heading) * 10,
      ship.model.root.position.y + 3.2,
      ship.z - Math.cos(ship.heading) * 10
    );

    this.currentCamPos.x = THREE.MathUtils.damp(this.currentCamPos.x, _v2.x, 5.5, dt);
    this.currentCamPos.y = THREE.MathUtils.damp(this.currentCamPos.y, _v2.y, 5.5, dt);
    this.currentCamPos.z = THREE.MathUtils.damp(this.currentCamPos.z, _v2.z, 5.5, dt);

    this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, _v3.x, 7.5, dt);
    this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, _v3.y, 7.5, dt);
    this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, _v3.z, 7.5, dt);

    this.camera.position.copy(this.currentCamPos);
    if (this.camShake > 0.005) {
      const t = this.clock.elapsedTime;
      const sx = (Math.sin(t * 58.0) * 0.65 + (Math.random() - 0.5) * 0.7) * this.camShake * 0.65;
      const sy = (Math.cos(t * 47.0) * 0.65 + (Math.random() - 0.5) * 0.7) * this.camShake * 0.45;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
      this.camera.lookAt(
        this.currentLookAt.x + sx * 0.28,
        this.currentLookAt.y + sy * 0.28,
        this.currentLookAt.z
      );
      this.camShake = THREE.MathUtils.damp(this.camShake, 0, 12.5, dt);
      if (this.camShake < 0.005) this.camShake = 0;
    } else {
      this.camera.lookAt(this.currentLookAt);
    }
  }

  private emitHudSnapshot(): void {
    const target = this.findNearestEnemy(230);
    const deg = (((-this.playerShip.heading * 180) / Math.PI) % 360 + 360) % 360;
    const windDeg = (((this.windDirAngle * 180) / Math.PI) % 360 + 360) % 360;
    const windRel = ((windDeg - deg) % 360 + 360) % 360;
    const windEffPct = Math.round(this.computeWindSpeedMult(this.playerShip.heading) * 100);
    const attacker = this.enemies.find((e) => !e.sinking && e.chargingAttack !== null);
    const activeCaptain = getCaptainById(this.captainId);

    const dmgReloadMult = this.getDamageReloadMult(this.playerShip);
    this.callbacks.onHudUpdate({
      hp: Math.round(this.playerShip.hp),
      maxHp: this.playerShip.maxHp,
      speedKnots: Math.round(this.playerShip.speed * 0.65),
      sailLevel: this.sailLevel,
      headingDeg: Math.round(deg),
      camYawOffsetDeg: Math.round((this.camYawOffset * 180) / Math.PI),
      playerX: this.playerShip.x,
      playerZ: this.playerShip.z,
      broadsideCd: this.playerShip.broadsideTimer,
      broadsideMaxCd: this.playerShip.stats.broadsideReload * dmgReloadMult,
      heavyCd: this.playerShip.heavyTimer,
      heavyMaxCd: this.playerShip.stats.heavyReload * dmgReloadMult,
      mortarCd: this.playerShip.mortarTimer,
      mortarMaxCd: this.playerShip.stats.mortarReload * dmgReloadMult,
      chainCd: this.playerShip.chainTimer,
      chainMaxCd: this.playerShip.stats.chainReload * dmgReloadMult,
      fireCd: this.playerShip.fireTimer,
      fireMaxCd: Math.max(this.playerShip.stats.broadsideReload, 3.0) * dmgReloadMult,
      grapeCd: this.playerShip.grapeTimer,
      grapeMaxCd: 3.8 * dmgReloadMult,
      selectedAmmo: this.selectedAmmo,
      mortarAimActive: this.mortarAimActive,
      mortarTargetDist: Math.round(
        Math.hypot(this.mortarTargetPos.x - this.playerShip.x, this.mortarTargetPos.z - this.playerShip.z)
      ),
      braceCd: this.playerBraceCd,
      braceMaxCd: this.playerBraceMaxCd,
      braceActive: this.playerBraceTimer > 0,
      braceTimeLeft: this.playerBraceTimer,
      shipAbilityName: this.currentShipAbility.name,
      shipAbilityIcon: this.currentShipAbility.icon,
      shipAbilitySummary: this.currentShipAbility.summary,
      shipAbilityCd: this.abilityCd,
      shipAbilityMaxCd: this.getShipAbilityMaxCd(),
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
      lockedTargetCrewSlowed: target ? target.crewSlowTimer || 0 : 0,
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
        .filter((e) => !e.sinking && (e.bossStealthAlpha ?? 1) >= 0.35)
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
      windAngleDeg: Math.round(windDeg),
      windRelativeDeg: Math.round(windRel),
      windEfficiencyPct: windEffPct,
      allies: this.allies
        .filter((a) => !a.sinking)
        .map((a) => ({
          id: a.id,
          name: a.spec.name,
          x: a.x,
          z: a.z,
          hpRatio: a.hp / Math.max(1, a.maxHp),
        })),
      loots: this.loots.map((l) => ({
        id: l.id,
        kind: l.kind,
        x: l.x,
        z: l.z,
      })),
      hazards: this.seaHazards ? this.seaHazards.getHudBlips() : [],
      fleetOrder: this.fleetOrder,
      wave: this.currentWave,
      waveTitle: this.waveTitle,
      waveBannerTimer: this.waveBannerTimer,
      waveIntermissionSec: Math.ceil(Math.max(0, this.waveIntermissionTimer)),
      waveEnemiesLeft: this.countActiveWaveEnemies(),
      bestWave: this.bestWave,
      bossHud: (() => {
        const b = this.enemies
          .filter((e) => !e.sinking && e.isBoss && (e.isHostile || !e.legendaryId || Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z) < 280))
          .sort(
            (a, b) =>
              Math.hypot(a.x - this.playerShip.x, a.z - this.playerShip.z) -
              Math.hypot(b.x - this.playerShip.x, b.z - this.playerShip.z)
          )[0];
        if (!b) return null;
        const legDef = b.legendaryId ? getLegendaryById(b.legendaryId) : undefined;
        return {
          name: b.spec.name,
          subtitle: b.bossSubtitle || 'Efsanevi Patron',
          hp: Math.round(b.hp),
          maxHp: b.maxHp,
          dist: Math.round(Math.hypot(b.x - this.playerShip.x, b.z - this.playerShip.z)),
          theme: b.bossTheme || 'crimson_gold',
          mechanicHint: b.enraged
            ? 'ÖFKELİ — Alevli Gülleler & Yüksek Hız!'
            : legDef?.mechanicHint,
          enraged: Boolean(b.enraged),
          isLegendary: Boolean(b.legendaryId),
        };
      })(),
      legendaryMarkers: LEGENDARY_SHIPS.map((def) => {
        const alive = this.enemies.filter((e) => !e.sinking && e.legendaryId === def.id);
        const totalHp = alive.reduce((acc, s) => acc + s.hp, 0);
        const totalMax = alive.reduce((acc, s) => acc + s.maxHp, 0);
        const lead = alive[0];
        const respawnInfo = this.legendaryRespawnTimers.get(def.id);
        return {
          id: def.id,
          name: def.name,
          archetype: def.archetype,
          cornerLabel: def.cornerLabel,
          x: lead ? lead.x : def.cornerX,
          z: lead ? lead.z : def.cornerZ,
          defeated: alive.length === 0 && Boolean(respawnInfo || this.defeatedLegendaryIds.has(def.id)),
          active: alive.length > 0,
          hpRatio: totalMax > 0 ? totalHp / totalMax : 0,
          respawnLeftSec: respawnInfo ? Math.max(0, Math.ceil(respawnInfo.timer)) : undefined,
        };
      }),
      activeQuest: {
        id: this.activeQuest.id,
        title: this.activeQuest.title,
        progress: this.activeQuestProgress,
        target: this.activeQuest.target,
        rewardGold: this.activeQuest.rewardGold,
      },
      inFogBank: this.inFogBank,
      nearWaterspout: this.nearWaterspout,
      ports: this.portCities ? this.portCities.getHudBlips() : [],
      safeHarborName: this.safeHarborName,
      dockablePort: this.dockablePort,
      inHostilePortRange: this.inHostilePortRange,
      forts: this.fortCapture ? this.fortCapture.getHudBlips() : [],
      fortSiegeHud: this.fortSiegeHud,
      wrecks: this.shipwrecks ? this.shipwrecks.getHudBlips() : [],
      salvageHud: this.salvageHud,
      volleyResetCd: this.volleyResetCd,
      volleyResetMaxCd: this.volleyResetMaxCd,
      boardableEnemy: (() => {
        const be = this.findBoardableEnemy();
        if (!be) return null;
        return {
          id: be.id,
          name: be.spec.name,
          hpPct: Math.round((be.hp / Math.max(1, be.maxHp)) * 100),
          dist: Math.round(Math.hypot(be.x - this.playerShip.x, be.z - this.playerShip.z)),
          canRecruit: this.ownedFleetIds.length < MAX_ALLIED_FLEET,
        };
      })(),
      heavyAmmo: this.heavyAmmo,
      heavyMaxAmmo: this.playerShip.stats.heavyMaxAmmo,
      enemyInHeavyRange: this.enemies.some(
        (e) => !e.sinking && Math.hypot(e.x - this.playerShip.x, e.z - this.playerShip.z) <= 120
      ),
      swivelTarget: (() => {
        const st = this.findSwivelTarget();
        if (!st) return null;
        return {
          name: st.spec.name,
          dist: Math.round(Math.hypot(st.x - this.playerShip.x, st.z - this.playerShip.z)),
        };
      })(),
      shantyPlaying: this.shantyPlayer.isPlaying,
      shantyTrackTitle: this.shantyPlayer.currentTrack.title,
      shantyEnabled: this.shantyPlayer.isEnabled,
      activeWaypoint: (() => {
        if (!this.activeWaypoint) return null;
        const dx = this.activeWaypoint.x - this.playerShip.x;
        const dz = this.activeWaypoint.z - this.playerShip.z;
        const dist = Math.round(Math.hypot(dx, dz));
        if (dist < 42) {
          this.activeWaypoint = null;
          return null;
        }
        const targetDeg = (((Math.atan2(dx, -dz) * 180) / Math.PI) % 360 + 360) % 360;
        const relDeg = (((targetDeg - deg) % 360) + 360) % 360;
        return {
          ...this.activeWaypoint,
          dist,
          relDeg,
        };
      })(),
      inCombat: this.isPlayerInCombat(),
      exploredCells: Array.from(this.exploredSet),
      boardingTarget: this.boardingTargetShip
        ? {
            id: this.boardingTargetShip.id,
            name: this.boardingTargetShip.spec.name,
            shipClass: this.boardingTargetShip.spec.shipClass,
            hpPct: Math.round(
              (this.boardingTargetShip.hp / Math.max(1, this.boardingTargetShip.maxHp)) * 100
            ),
            canRecruit: this.ownedFleetIds.length < MAX_ALLIED_FLEET,
          }
        : null,
      legendaryCutscene: this.cutsceneState
        ? {
            active: true,
            name: this.cutsceneState.name,
            subtitle: this.cutsceneState.subtitle,
          }
        : null,
    });
  }

  private getActivePlayerPosition(): { x: number; z: number } {
    const active = this.playerShip;
    if (!active) return { x: this.currentRegion.spawnX, z: this.currentRegion.spawnZ };
    return { x: active.x, z: active.z };
  }

  private syncLegendaryAudioAndCutscene(dt: number, immediateCheck = false): void {
    const activeShip = this.playerShip;
    if (!activeShip) return;
    const pos = this.getActivePlayerPosition();

    // Advance or trigger cinematic intro cutscene relative to the active player ship
    if (this.cutsceneState) {
      this.cutsceneState.timer -= dt;
      if (this.cutsceneState.timer <= 0 || this.cutsceneState.ship.sinking) {
        this.cutsceneState = null;
      }
    } else if (
      !activeShip.sinking &&
      !this.boardingTargetShip &&
      !this.shipyardMode &&
      !this.portModalOpen
    ) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.sinking || !e.legendaryId || this.introducedLegendaryIds.has(e.legendaryId)) continue;
        const d = Math.hypot(e.x - pos.x, e.z - pos.z);
        if (d < 650) {
          this.introducedLegendaryIds.add(e.legendaryId);
          const legDef = getLegendaryById(e.legendaryId);
          this.cutsceneState = {
            ship: e,
            timer: 3.5,
            duration: 3.5,
            name: e.spec.name,
            subtitle: legDef?.subtitle || e.bossSubtitle || 'EFSANEVİ GEMİ',
          };
          this.bossMusic.start();
          this.audio.playLegendaryFoghorn(1.0);
          break;
        }
      }
    }

    // Strict Legendary battle music hysteresis based on active player ship position:
    // - Never plays at spawn / open sea
    // - Starts with 2s fade-in when entering combat territory (< 650m)
    // - Stops with 2.5s fade-out + rewind when leaving territory (> 950m)
    let nearestLegendaryDist = Infinity;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.sinking || !e.legendaryId) continue;
      const d = Math.hypot(e.x - pos.x, e.z - pos.z);
      if (d < nearestLegendaryDist) nearestLegendaryDist = d;
    }

    if (activeShip.sinking) {
      if (this.bossMusic.isAudible) this.bossMusic.stopImmediate();
    } else if (nearestLegendaryDist < 650) {
      if (!this.bossMusic.isPlaying) this.bossMusic.start();
    } else if (nearestLegendaryDist > 950) {
      if (this.bossMusic.isPlaying) this.bossMusic.stop();
    }

    if (this.bossMusic.isAudible) {
      this.bossMusic.update(immediateCheck ? 0.016 : dt, this.audio.getAudioRouting());
    }
  }

  public setCustomBossMusic(blob: Blob | null, name?: string): void {
    this.bossMusic.setCustomTrack(blob, name);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.bossMusic.dispose();

    window.removeEventListener('resize', this.boundOnResize);
    window.removeEventListener('orientationchange', this.boundOnResize);
    window.removeEventListener('keydown', this.boundOnKeyDown);
    window.removeEventListener('keyup', this.boundOnKeyUp);
    window.removeEventListener('pointerdown', this.boundOnFirstGesture, true);
    window.removeEventListener('touchstart', this.boundOnFirstGesture, true);
    this.audio.dispose();

    if (this.deckCrew && this.playerShip) {
      this.playerShip.model.root.remove(this.deckCrew.group);
      this.deckCrew.dispose();
      this.deckCrew = null;
    }
    this.disposeShipModel(this.playerShip);
    this.allies.forEach((a) => this.disposeShipModel(a));
    this.enemies.forEach((e) => this.disposeShipModel(e));
    this.seaHazards?.dispose();
    this.portCities?.dispose();
    this.fortCapture?.dispose();
    this.shipwrecks?.dispose();
    this.ocean.dispose();
    this.skyWeather.dispose();
    this.windSystem.dispose();
    this.vfx.dispose();
    this.world.dispose();
    disposeProceduralTextureSet(this.textures);

    this.broadsideFanMesh.geometry.dispose();
    this.broadsideFanMat.dispose();
    this.enemyArcGeo.dispose();
    this.enemyBroadsideArcs.forEach((a) => a.mat.dispose());
    this.enemyMortarWarnGeo.dispose();
    this.enemyMortarWarnMat.dispose();
    this.burningSeaGeo.dispose();
    this.burningSeaZones.forEach((z) => z.mat.dispose());

    this.mortarRing.geometry.dispose();
    this.mortarRingMat.dispose();
    this.ballGeo.dispose();
    this.heavyBallGeo.dispose();
    this.grapeGeo.dispose();
    this.mortarShellGeo.dispose();
    this.chainGeo.dispose();
    this.ballMat.dispose();
    this.fireBallMat.dispose();
    this.grapeMat.dispose();
    this.heavyMat.dispose();
    this.mortarMat.dispose();
    this.chainMat.dispose();
    this.barrelGeo.dispose();
    this.barrelBandGeo.dispose();
    this.barrelMat.dispose();
    this.barrelBandMat.dispose();
    this.fogBankGeo.dispose();

    this.clearGrappleRopes();
    this.grappleLineMat.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
