import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RegionConfig } from './regions';
import { FORT_DEFS } from './fortCapture';
import { ProceduralTextureSet } from './textures';

export type IslandBiome =
  | 'tropical'
  | 'volcanic'
  | 'ruins'
  | 'lagoon'
  | 'city'
  | 'fortress'
  | 'mesa'
  | 'ice';

export type CitySize = 'none' | 'village' | 'town' | 'capital';

export type LandmassKind = 'island' | 'continent' | 'continent_lobe';

export interface IslandCollider {
  name: string;
  x: number;
  z: number;
  radius: number;
  biome?: IslandBiome;
  hasCity?: boolean;
  citySize?: CitySize;
  hasDock?: boolean;
  kind?: LandmassKind;
}

export interface ContinentLobe {
  ox: number;
  oz: number;
  rx: number;
  rz: number;
  peak: number;
}

export interface ContinentSpec {
  name: string;
  cityName?: string;
  x: number;
  z: number;
  rot: number;
  biome: IslandBiome;
  citySize: CitySize;
  hasFort: boolean;
  hasDock: boolean;
  /** Angle (world radians) where the sheltered harbor bay faces the open sea. */
  harborAngle: number;
  /** Harbor anchor offset relative to continent origin (local, before rot? No — world offset from (x,z) along shore). */
  harborOffsetX: number;
  harborOffsetZ: number;
  lobes: ContinentLobe[];
  seed: number;
}

export type LootKind = 'gold' | 'repair' | 'ammo';

export interface LootDrop {
  id: number;
  kind: LootKind;
  mesh: THREE.Group;
  ringMesh?: THREE.Mesh;
  beamMesh?: THREE.Mesh;
  x: number;
  z: number;
  gold: number;
  heal: number;
  ammoReset: boolean;
  phase: number;
}

export interface WorldEnvironment {
  group: THREE.Group;
  islands: IslandCollider[];
  beaconLights: THREE.PointLight[];
  beaconMats: THREE.MeshStandardMaterial[];
  /** Streams procedural island sectors seamlessly around the player for an infinite open ocean. Returns true if active islands changed. */
  update: (playerX: number, playerZ: number) => boolean;
  updateWind: (elapsed: number, stormFactor: number, nightFactor?: number) => void;
  dispose: () => void;
}

interface IslandSpec {
  name: string;
  x: number;
  z: number;
  radius: number;
  peak: number;
  hasFort: boolean;
  hasDock: boolean;
  citySize: CitySize;
  biome: IslandBiome;
  seed: number;
}

export const WORLD_HALF = 10000;
export const MIN_ISLAND_SPACING = 1800;
export const CENTER_OPEN_RADIUS = 3050;
export const LEGENDARY_CORNER_POS = 8200;
export const LEGENDARY_OPEN_RADIUS = 2200;
export const DISTANCE_CULL_RADIUS = 3500;

export const CARIBBEAN_CONTINENTS: ContinentSpec[] = [
  {
    name: 'Küba Kıtası',
    cityName: 'Havana Büyük Limanı',
    x: -7600,
    z: -4500,
    rot: 0.35,
    biome: 'city',
    citySize: 'capital',
    hasFort: true,
    hasDock: true,
    harborAngle: 0.72,
    harborOffsetX: 48,
    harborOffsetZ: 72,
    seed: 701.3,
    lobes: [
      { ox: -135, oz: -28, rx: 105, rz: 74, peak: 42 },
      { ox: -42, oz: -18, rx: 112, rz: 78, peak: 52 },
      { ox: 64, oz: -12, rx: 98, rz: 68, peak: 38 },
      { ox: 148, oz: 12, rx: 76, rz: 54, peak: 26 },
      { ox: -95, oz: 42, rx: 68, rz: 48, peak: 22 },
    ],
  },
  {
    name: 'Hispaniola Kıtası',
    cityName: 'Santo Domingo',
    x: 7600,
    z: 4400,
    rot: -1.18,
    biome: 'tropical',
    citySize: 'capital',
    hasFort: true,
    hasDock: true,
    harborAngle: -1.48,
    harborOffsetX: -74,
    harborOffsetZ: 28,
    seed: 719.8,
    lobes: [
      { ox: -130, oz: 10, rx: 92, rz: 68, peak: 44 },
      { ox: -35, oz: -24, rx: 108, rz: 76, peak: 58 },
      { ox: 72, oz: 6, rx: 102, rz: 72, peak: 48 },
      { ox: 152, oz: 28, rx: 72, rz: 56, peak: 30 },
    ],
  },
  {
    name: 'Yucatán Kıtası',
    cityName: 'Campeche Limanı',
    x: -7600,
    z: 4500,
    rot: -0.58,
    biome: 'ruins',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: 2.38,
    harborOffsetX: 62,
    harborOffsetZ: -64,
    seed: 742.6,
    lobes: [
      { ox: -118, oz: 32, rx: 96, rz: 72, peak: 36 },
      { ox: -18, oz: -10, rx: 106, rz: 76, peak: 46 },
      { ox: 88, oz: 18, rx: 86, rz: 64, peak: 34 },
      { ox: 20, oz: -66, rx: 66, rz: 52, peak: 22 },
    ],
  },
  {
    name: 'Bahamalar Kıtası',
    cityName: 'Grand Bahama Limanı',
    x: 7600,
    z: -4500,
    rot: -0.34,
    biome: 'city',
    citySize: 'capital',
    hasFort: true,
    hasDock: true,
    harborAngle: -2.42,
    harborOffsetX: -54,
    harborOffsetZ: 68,
    seed: 768.4,
    lobes: [
      { ox: -124, oz: 14, rx: 98, rz: 68, peak: 30 },
      { ox: -22, oz: -16, rx: 108, rz: 74, peak: 36 },
      { ox: 88, oz: -6, rx: 92, rz: 62, peak: 28 },
      { ox: 36, oz: 46, rx: 68, rz: 48, peak: 20 },
    ],
  },
];

export const CARIBBEAN_CURATED_ISLANDS: IslandSpec[] = [
  // Iconic port cities synchronized with portCityData.ts outside ±3000m open combat center
  { name: 'Port Royal', x: -2300, z: 2350, radius: 60, peak: 28, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 41.2 },
  { name: 'Tortuga Şehri', x: 2550, z: -2450, radius: 62, peak: 31, hasFort: true, hasDock: true, citySize: 'town', biome: 'city', seed: 4.27 },
  { name: 'Havana Şehri', x: -3800, z: -2600, radius: 68, peak: 36, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 7.44 },
  // Major archipelago anchors across NW, NE, SW, SE quadrants
  { name: 'Nassau Limanı', x: 4200, z: -2100, radius: 62, peak: 28, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 1.1 },
  { name: 'Kingston Şehri', x: -5400, z: 2200, radius: 64, peak: 30, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 61.3 },
  { name: 'Santa Cruz Şehri', x: 3100, z: 2800, radius: 58, peak: 27, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 118.4 },
  { name: 'Vera Cruz', x: -3400, z: 8200, radius: 56, peak: 30, hasFort: true, hasDock: true, citySize: 'town', biome: 'mesa', seed: 125.9 },
  { name: 'Grand Bahama', x: 4100, z: -7200, radius: 60, peak: 25, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 68.4 },
  { name: 'Cozumel Tapınağı', x: -5200, z: -7100, radius: 56, peak: 29, hasFort: false, hasDock: true, citySize: 'none', biome: 'ruins', seed: 53.9 },
  { name: 'Siyah İnci Boğazı', x: 5400, z: 7300, radius: 62, peak: 42, hasFort: true, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 20.12 },
  { name: 'Kraliyet Tabyası', x: 2400, z: 5400, radius: 58, peak: 32, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 32.8 },
  { name: 'Korsan Sığınağı', x: -2400, z: -5200, radius: 56, peak: 29, hasFort: true, hasDock: true, citySize: 'town', biome: 'tropical', seed: 85.7 },
];

const PROCEDURAL_PREFIXES = [
  'Kızıl',
  'Zümrüt',
  'Karanlık',
  'Gümüş',
  'Mercan',
  'Fırtına',
  'Yabani',
  'Sessiz',
  'Altın',
  'Bakır',
  'Sisli',
  'Vahşi',
  'Ateşli',
  'Kayıp',
  'Buzul',
  'Şafak',
  'Kraliyet',
  'Demir',
  'Kuzey',
  'Aziz',
];
const PROCEDURAL_SUFFIXES_BY_BIOME: Record<IslandBiome, string[]> = {
  city: ['Şehri', 'Limanı', 'Çarşısı', 'Rıhtımı', 'Koyu'],
  fortress: ['Hisarı', 'Kalesi', 'Tabyası', 'Burcu'],
  mesa: ['Kanyonu', 'Platosu', 'Kayalığı', 'Feneri'],
  ice: ['Buzulu', 'Fiyordu', 'Tepesi', 'Sırtı'],
  volcanic: ['Volkanı', 'Zirvesi', 'Boğazı', 'Ateşi'],
  ruins: ['Tapınağı', 'Harabesi', 'Mağarası', 'Resifi'],
  lagoon: ['Atolü', 'Lagünü', 'Kumluğu', 'Adası'],
  tropical: ['Adası', 'Burnu', 'Sığınağı', 'Koyu'],
};

export function computeArcticFactor(
  x: number,
  z: number,
  islands: IslandCollider[],
  forcedCold = 0
): number {
  // Ice Region is 100% polar snowfall everywhere across the entire map!
  if (forcedCold >= 0.99) return 1.0;
  let factor = Math.max(forcedCold, 0);
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    if (isl.biome !== 'ice') continue;
    const dist = Math.hypot(x - isl.x, z - isl.z);
    const local = 1.0 - THREE.MathUtils.smoothstep(dist, isl.radius + 32, isl.radius + 115);
    if (local > factor) factor = local;
  }
  return THREE.MathUtils.clamp(factor, 0, 1);
}

function sectorRand(cx: number, cz: number, salt: number): number {
  let h = Math.imul(cx, 374761393) + Math.imul(cz, 668265263) + Math.imul(salt, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function pseudoNoise(x: number, z: number, seed: number): number {
  return (
    Math.sin(x * 0.14 + seed) * Math.cos(z * 0.13 - seed * 0.7) * 0.55 +
    Math.sin(x * 0.31 - z * 0.27 + seed * 1.9) * 0.28 +
    Math.cos(x * 0.62 + z * 0.58 - seed * 2.4) * 0.17
  );
}

/** Deterministic local elevation sampler matching the sculpted island mesh so buildings sit flush. */
function sampleIslandHeight(
  x: number,
  z: number,
  radius: number,
  peak: number,
  seed: number,
  biome: IslandBiome
): { y: number; norm: number } {
  const dist = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const harborAngle = seed * 1.3;
  const hDirX = Math.sin(harborAngle);
  const hDirZ = Math.cos(harborAngle);

  // Align coastline with rocky headlands and a sheltered crescent cove on the harbor side
  const invDist = dist > 0.001 ? 1 / dist : 0;
  const harborDot = (x * hDirX + z * hDirZ) * invDist;
  const coveIndent = Math.pow(Math.max(0, harborDot - 0.38) / 0.62, 1.4) * 0.16;

  const coastWarp =
    Math.sin(angle * 2.0 + seed * 0.85) * 0.13 +
    Math.sin(angle * 3.0 + seed) * 0.15 +
    Math.cos(angle * 5.0 - seed * 1.5) * 0.09 +
    Math.sin(angle * 8.0 + seed * 2.2) * 0.04 +
    pseudoNoise(x * 0.32, z * 0.32, seed) * 0.14 -
    coveIndent;

  const effRadius = radius * (1.0 + coastWarp);
  const norm = dist / Math.max(1, effRadius);

  if (norm >= 1.07) return { y: -4.4, norm };

  const isVolcanic = biome === 'volcanic';
  const isRuins = biome === 'ruins';
  const isLagoon = biome === 'lagoon';
  const isCity = biome === 'city';
  const isFortress = biome === 'fortress';
  const isMesa = biome === 'mesa';
  const isIce = biome === 'ice';

  const falloff = Math.max(0, 1.0 - norm);

  // Asymmetric primary summit offset slightly inland opposite the harbor bay
  const p1X = -hDirX * radius * 0.14;
  const p1Z = -hDirZ * radius * 0.14;
  const d1 = Math.hypot(x - p1X, z - p1Z) / Math.max(1, effRadius * 0.92);
  const f1 = Math.max(0, 1.0 - d1);

  // Secondary craggy ridge spur rotated ~115 degrees from harbor
  const spurAng = harborAngle + 2.05;
  const p2X = Math.sin(spurAng) * radius * 0.30;
  const p2Z = Math.cos(spurAng) * radius * 0.30;
  const d2 = Math.hypot(x - p2X, z - p2Z) / Math.max(1, effRadius * 0.62);
  const f2 = Math.max(0, 1.0 - d2);

  // Gentle sandy beaches inside coves vs steeper headlands elsewhere
  const shorePow = THREE.MathUtils.lerp(0.68, 0.92, Math.max(0, harborDot));
  const beach = Math.pow(Math.max(0, falloff), shorePow) * (isLagoon ? 3.2 : 4.1);
  const mountainPow = isVolcanic ? 1.32 : isLagoon ? 1.85 : isIce ? 1.24 : isMesa ? 1.22 : 1.48;

  const primaryPeak = Math.pow(Math.max(0, f1 - 0.18) / 0.82, mountainPow) * peak;
  const secondaryPeak =
    Math.pow(Math.max(0, f2 - 0.16) / 0.84, 1.42) * peak * (isLagoon ? 0.35 : 0.56);

  // Ridged multifractal mountain spines and coastal erosion gullies
  const ridgeA = 1.0 - Math.abs(pseudoNoise(x * 0.44, z * 0.44, seed + 4.1));
  const ridgeB = 1.0 - Math.abs(pseudoNoise(x * 0.95, z * 0.95, seed + 11.7));
  const ridgeBlend = ridgeA * 0.68 + ridgeB * 0.32;
  const cragAmp = isVolcanic ? 6.2 : isIce ? 6.5 : isMesa ? 4.8 : isCity ? 2.6 : 4.7;
  const crag = ridgeBlend * ridgeBlend * cragAmp * Math.max(0, falloff - 0.18);

  // Rocky headland shelf outside the sandy harbor cove
  const headlandShelf =
    Math.max(0, 1.0 - Math.max(0, harborDot)) *
    THREE.MathUtils.smoothstep(norm, 0.88, 0.58) *
    (1.0 - THREE.MathUtils.smoothstep(norm, 0.55, 0.30)) *
    (isLagoon ? 0.6 : 1.9);

  let y = -4.0 + beach + Math.max(primaryPeak, primaryPeak * 0.72 + secondaryPeak * 0.58) + crag + headlandShelf;

  // Volcanic caldera depression near main summit
  if (isVolcanic && d1 < 0.24) {
    y -= (1.0 - d1 / 0.24) * (peak * 0.30);
  }
  // Flat stepped mesa canyon plateaus with vertical cliff ledges
  if (isMesa && norm < 0.66) {
    const step = 4.4;
    const terraced =
      Math.floor(y / step) * step + THREE.MathUtils.smoothstep(y % step, 0, step * 0.35) * step;
    y = THREE.MathUtils.lerp(y, terraced, 0.82);
    if (norm < 0.28) y = Math.min(y, peak * 0.64 + 2.1);
  }
  // Level flat temple plateau for ruins islands
  if (isRuins && norm < 0.32) {
    y = Math.min(y, peak * 0.52 + 2.6);
  }
  // Coastal promenade & gently rising terraced hill for city islands
  if (isCity && norm < 0.80 && norm > 0.28) {
    const targetSlope = 2.5 + (0.80 - norm) * (peak * 0.40);
    y = THREE.MathUtils.lerp(y, targetSlope, 0.50);
  }
  // Flat fortified citadel crown for fortress islands
  if (isFortress && norm < 0.42) {
    y = THREE.MathUtils.lerp(y, Math.max(8.5, peak * 0.46), 0.76);
  }

  return { y, norm };
}

function createSculptedIslandMesh(
  radius: number,
  peak: number,
  seed: number,
  segs: number,
  biome: IslandBiome
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(radius * 2.42, radius * 2.42, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const isVolcanic = biome === 'volcanic';
  const isRuins = biome === 'ruins';
  const isLagoon = biome === 'lagoon';
  const isCity = biome === 'city';
  const isMesa = biome === 'mesa';
  const isIce = biome === 'ice';
  const isFortress = biome === 'fortress';

  const wetSand = new THREE.Color(
    isVolcanic ? 0x332e2b : isIce ? 0x718594 : isMesa ? 0x7b452d : 0x876f4a
  );
  const sand = new THREE.Color(
    isVolcanic
      ? 0x524943
      : isIce
      ? 0xdcebf4
      : isMesa
      ? 0xc77d4b
      : isLagoon
      ? 0xeedcb0
      : isCity
      ? 0xe5d4ae
      : 0xe3ca95
  );
  const grass = new THREE.Color(
    isVolcanic
      ? 0x3f3c35
      : isIce
      ? 0xa1b8c7
      : isMesa
      ? 0x9b5a34
      : isRuins
      ? 0x3d6338
      : isFortress
      ? 0x3d6439
      : isCity
      ? 0x44723d
      : 0x346a31
  );
  const deepJungle = new THREE.Color(
    isVolcanic
      ? 0x24211f
      : isIce
      ? 0x587287
      : isMesa
      ? 0x733a22
      : isRuins
      ? 0x244225
      : isFortress
      ? 0x294727
      : 0x1a421f
  );
  const cliffRock = new THREE.Color(
    isVolcanic
      ? 0x201d1d
      : isIce
      ? 0xf4f9fd
      : isMesa
      ? 0x673725
      : isRuins
      ? 0x766e60
      : isFortress
      ? 0x6b675e
      : 0x5c574f
  );
  const warmCliff = new THREE.Color(isVolcanic ? 0x38312e : isIce ? 0xc8deec : 0x797063);
  const mesaBand = new THREE.Color(0xd78f54);
  const lavaRim = new THREE.Color(0xa63914);
  const tmpColor = new THREE.Color();
  const sampleEps = (radius * 2.42) / segs;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const { y, norm } = sampleIslandHeight(x, z, radius, peak, seed, biome);
    pos.setY(i, y);

    const hx = sampleIslandHeight(x + sampleEps, z, radius, peak, seed, biome).y;
    const hz = sampleIslandHeight(x, z + sampleEps, radius, peak, seed, biome).y;
    const slope = Math.hypot(hx - y, hz - y) / Math.max(0.25, sampleEps);
    const microVar = pseudoNoise(x * 0.72, z * 0.72, seed + 2.3) * 0.5 + 0.5;

    if (y < 0.8) {
      tmpColor.copy(wetSand).lerp(sand, THREE.MathUtils.smoothstep(y, -0.5, 0.8));
    } else if (y < 2.85) {
      tmpColor.copy(sand).lerp(grass, THREE.MathUtils.smoothstep(y, 1.65, 2.85));
    } else if (isMesa) {
      const band = Math.sin(y * 1.25 + microVar * 0.8) * 0.5 + 0.5;
      tmpColor.copy(deepJungle).lerp(mesaBand, band * 0.88);
      if (y > peak * 0.50 || slope > 0.75) {
        tmpColor.lerp(cliffRock, Math.max(0.4, THREE.MathUtils.smoothstep(slope, 0.65, 1.25)));
      }
    } else if (isIce) {
      const snowMix = THREE.MathUtils.smoothstep(y, peak * 0.22, peak * 0.52);
      tmpColor.copy(deepJungle).lerp(cliffRock, snowMix);
      if (slope > 0.85) {
        tmpColor.lerp(warmCliff, THREE.MathUtils.smoothstep(slope, 0.85, 1.45) * 0.55);
      }
    } else if (y < peak * 0.56) {
      tmpColor.copy(grass).lerp(deepJungle, microVar * 0.85);
    } else {
      tmpColor
        .copy(deepJungle)
        .lerp(cliffRock, THREE.MathUtils.smoothstep(y, peak * 0.45, peak * 0.68));
      if (isVolcanic && norm < 0.24) {
        tmpColor.lerp(lavaRim, THREE.MathUtils.smoothstep(0.24, 0.08, norm) * 0.75);
      }
    }

    // Expose natural fractured rock faces on steep cliff slopes across all non-mesa/ice biomes
    if (!isMesa && !isIce && y > 1.35) {
      const cliffMask = THREE.MathUtils.smoothstep(slope, 0.62, 1.18);
      if (cliffMask > 0.01) {
        const strataHue = microVar > 0.5 ? cliffRock : warmCliff;
        tmpColor.lerp(strataHue, cliffMask * 0.92);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createNaturalRockGeometry(variant: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.52, 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const seed = variant * 13.7 + 3.1;
  // Geological cleavage planes give realistic fractured rock facets instead of puffy blobs
  const planeA = new THREE.Vector3(0.68, 0.52, -0.51).normalize();
  const planeB = new THREE.Vector3(-0.56, 0.41, 0.71).normalize();
  const planeC = new THREE.Vector3(0.22, 0.92, 0.31).normalize();
  const tmpDir = new THREE.Vector3();

  const wetBase = new THREE.Color(0x3a3733);
  const rockMid = new THREE.Color(variant === 0 ? 0x7b756b : 0x877e71);
  const crestHighlight = new THREE.Color(variant === 0 ? 0x9c9589 : 0xa59b8d);
  const mossSpot = new THREE.Color(0x52613b);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    tmpDir.set(x, y, z).normalize();

    const n1 = Math.sin(x * 2.1 + seed) * Math.cos(z * 2.3 - seed) * Math.sin(y * 1.9 + seed * 0.5);
    const n2 = Math.cos(x * 4.4 - y * 3.8 + z * 4.1 + seed * 1.7);
    const ridge = 1.0 - Math.abs(Math.sin(x * 2.8 + z * 2.2 - seed));

    // Sharp planar fracture bevels
    const cutA = Math.max(0, tmpDir.dot(planeA) - 0.38) * 0.58;
    const cutB = Math.max(0, tmpDir.dot(planeB) - 0.34) * 0.52;
    const cutC = variant === 1 ? Math.max(0, tmpDir.dot(planeC) - 0.25) * 0.65 : 0;

    let radialScale = 0.92 + n1 * 0.24 + n2 * 0.09 + ridge * 0.14 - cutA - cutB - cutC;
    if (variant === 1) {
      // Stratified flat-topped coastal slab boulder
      radialScale *= 1.0 + Math.sin(y * 5.2 + seed) * 0.08;
    }

    let nx = x * radialScale;
    let ny = y * radialScale;
    let nz = z * radialScale;

    // Broaden and flatten base so boulders bed solidly into sand or seafloor
    if (ny < -0.15) {
      const baseT = THREE.MathUtils.clamp((-0.15 - ny) / 1.2, 0, 1);
      ny = THREE.MathUtils.lerp(ny, -0.58, baseT * 0.55);
      nx *= 1.0 + baseT * 0.22;
      nz *= 1.0 + baseT * 0.22;
    }
    if (variant === 0) {
      // Slight asymmetrical overhang lean
      nx += Math.max(0, ny) * 0.18;
    }

    pos.setXYZ(i, nx, ny, nz);

    const hT = THREE.MathUtils.clamp((ny + 0.6) / 1.9, 0, 1);
    tmpCol.copy(wetBase).lerp(rockMid, THREE.MathUtils.smoothstep(hT, 0.08, 0.45));
    tmpCol.lerp(crestHighlight, THREE.MathUtils.smoothstep(hT, 0.62, 0.98) * 0.72);
    const mossMask = THREE.MathUtils.smoothstep(tmpDir.y, 0.35, 0.85) * Math.max(0, n1 * 0.7 + 0.35);
    tmpCol.lerp(mossSpot, mossMask * 0.34);

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createGlacialIcebergGeo(): THREE.BufferGeometry {
  const shards: THREE.BufferGeometry[] = [];
  const specs = [
    { rx: 1.85, h: 6.4, ox: 0, oz: 0, tiltX: 0.08, tiltZ: -0.06, ry: 0.2 },
    { rx: 1.32, h: 4.5, ox: 1.05, oz: 0.55, tiltX: 0.26, tiltZ: -0.22, ry: 1.1 },
    { rx: 1.18, h: 3.9, ox: -0.95, oz: -0.45, tiltX: -0.22, tiltZ: 0.24, ry: 2.3 },
  ];

  const deepIce = new THREE.Color(0x6dbbe3);
  const midIce = new THREE.Color(0xbce7fc);
  const snowTip = new THREE.Color(0xf2faff);
  const tmpCol = new THREE.Color();

  specs.forEach((sp, sIdx) => {
    const g = new THREE.ConeGeometry(sp.rx, sp.h, 6, 3);
    g.translate(0, sp.h * 0.5 - 0.5, 0);
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);
      const frac = THREE.MathUtils.clamp((y + 0.5) / sp.h, 0, 1);
      const facetNoise = Math.sin(x * 2.1 + y * 1.4 + sIdx * 3.1) * 0.18;
      x *= 1.0 + facetNoise;
      z *= 1.0 - facetNoise * 0.8;
      pos.setXYZ(i, x, y, z);

      tmpCol.copy(deepIce).lerp(midIce, THREE.MathUtils.smoothstep(frac, 0.05, 0.55));
      tmpCol.lerp(snowTip, THREE.MathUtils.smoothstep(frac, 0.55, 0.95));
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.rotateY(sp.ry);
    g.rotateX(sp.tiltX);
    g.rotateZ(sp.tiltZ);
    g.translate(sp.ox, 0, sp.oz);
    g.computeVertexNormals();
    shards.push(g);
  });

  const merged = mergeGeometries(shards);
  shards.forEach((s) => s.dispose());
  return merged;
}

function createRealisticPalmTreeGeos(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
  crownAnchor: THREE.Vector3;
} {
  // Smooth organic S/J curved coconut palm spline
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.15, 0),
    new THREE.Vector3(0.08, 1.35, 0.02),
    new THREE.Vector3(0.32, 3.05, 0.05),
    new THREE.Vector3(0.72, 4.75, 0.03),
    new THREE.Vector3(1.16, 6.28, 0.0),
  ]);
  const crownAnchor = curve.getPoint(1.0);

  const heightRings = 16;
  const radialSegs = 9;
  const ringStride = radialSegs + 1;
  const vCount = (heightRings + 1) * ringStride;

  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const colors = new Float32Array(vCount * 3);
  const indices: number[] = [];

  const upRef = new THREE.Vector3(0, 0, 1);
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpNormal = new THREE.Vector3();
  const tmpBinormal = new THREE.Vector3();

  const rootTint = new THREE.Color(0x5b4634);
  const barkTint = new THREE.Color(0x9a8570);
  const crownShaftTint = new THREE.Color(0x6d7c46);
  const tmpCol = new THREE.Color();

  for (let r = 0; r <= heightRings; r++) {
    const t = r / heightRings;
    curve.getPoint(t, tmpPt);
    curve.getTangent(t, tmpTan).normalize();

    tmpNormal.crossVectors(tmpTan, upRef).normalize();
    tmpBinormal.crossVectors(tmpTan, tmpNormal).normalize();

    // Buttress root flare at base + stepped leaf-scar notches + crownshaft swell at apex
    const rootFlare = t < 0.16 ? Math.pow(1.0 - t / 0.16, 1.8) * 0.22 : 0;
    const ringScar = Math.sin(t * Math.PI * 16) * 0.016 * (1.0 - Math.max(0, (t - 0.86) * 5));
    const crownCollar = t > 0.88 ? Math.sin(((t - 0.88) / 0.12) * Math.PI) * 0.065 : 0;
    const baseRadius = THREE.MathUtils.lerp(0.30, 0.135, Math.pow(t, 0.82)) + rootFlare + ringScar + crownCollar;

    if (t < 0.18) {
      tmpCol.copy(rootTint).lerp(barkTint, t / 0.18);
    } else if (t > 0.87) {
      tmpCol.copy(barkTint).lerp(crownShaftTint, (t - 0.87) / 0.13);
    } else {
      tmpCol.copy(barkTint);
    }

    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const flute = t < 0.18 ? 1.0 + Math.cos(theta * 5.0) * 0.14 * (1.0 - t / 0.18) : 1.0;
      const rad = baseRadius * flute;

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const vx = tmpPt.x + (tmpNormal.x * cosT + tmpBinormal.x * sinT) * rad;
      const vy = tmpPt.y + (tmpNormal.y * cosT + tmpBinormal.y * sinT) * rad;
      const vz = tmpPt.z + (tmpNormal.z * cosT + tmpBinormal.z * sinT) * rad;

      const idx = r * ringStride + s;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t * 2.8;
      colors[idx * 3] = tmpCol.r;
      colors[idx * 3 + 1] = tmpCol.g;
      colors[idx * 3 + 2] = tmpCol.b;
    }
  }

  for (let r = 0; r < heightRings; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * ringStride + s;
      const b = a + 1;
      const c = (r + 1) * ringStride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const trunkTube = new THREE.BufferGeometry();
  trunkTube.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  trunkTube.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  trunkTube.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  trunkTube.setIndex(indices);
  trunkTube.computeVertexNormals();

  // Attach cluster of coconuts right beneath the crownshaft
  const trunkParts: THREE.BufferGeometry[] = [trunkTube];
  const nutGeoBase = new THREE.SphereGeometry(0.16, 6, 5);
  const nutCount = 5;
  for (let n = 0; n < nutCount; n++) {
    const na = (n / nutCount) * Math.PI * 2 + 0.35;
    const nut = nutGeoBase.clone();
    nut.scale(0.92, 1.15, 0.92);
    nut.translate(
      crownAnchor.x + Math.cos(na) * 0.24,
      crownAnchor.y - 0.14 - (n % 2) * 0.08,
      crownAnchor.z + Math.sin(na) * 0.24
    );
    const nPos = nut.attributes.position;
    const nCols = new Float32Array(nPos.count * 3);
    const nutColor = n % 2 === 0 ? 0x6b4726 : 0x5c692d;
    tmpCol.setHex(nutColor);
    for (let vi = 0; vi < nPos.count; vi++) {
      nCols[vi * 3] = tmpCol.r;
      nCols[vi * 3 + 1] = tmpCol.g;
      nCols[vi * 3 + 2] = tmpCol.b;
    }
    nut.setAttribute('color', new THREE.BufferAttribute(nCols, 3));
    trunkParts.push(nut);
  }
  nutGeoBase.dispose();
  const trunkGeo = mergeGeometries(trunkParts);
  trunkParts.forEach((p) => p.dispose());

  // 15 botanical palm fronds arranged in 3 realistic tiers with V-folded leaflet cross-section
  const fronds: THREE.BufferGeometry[] = [];
  const tiers: { count: number; pitch: number; length: number; width: number; droop: number; yOff: number; tierTint: number }[] = [
    { count: 4, pitch: 0.62, length: 2.55, width: 1.32, droop: 1.15, yOff: 0.22, tierTint: 0xd4f08e },
    { count: 6, pitch: 0.24, length: 3.65, width: 1.68, droop: 1.92, yOff: 0.08, tierTint: 0xffffff },
    { count: 5, pitch: -0.22, length: 3.45, width: 1.56, droop: 2.35, yOff: -0.06, tierTint: 0xe6db9c },
  ];

  const baseTint = new THREE.Color(0xbce090);
  const tipTint = new THREE.Color();

  tiers.forEach((tier, tierIdx) => {
    for (let i = 0; i < tier.count; i++) {
      const yaw = (i / tier.count) * Math.PI * 2 + tierIdx * 0.58 + (i % 2) * 0.14;
      const blade = new THREE.PlaneGeometry(tier.width, tier.length, 4, 8);
      const pos = blade.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      tipTint.setHex(tier.tierTint);

      for (let v = 0; v < pos.count; v++) {
        const lx = pos.getX(v);
        const ly = pos.getY(v) + tier.length * 0.5;
        const t = THREE.MathUtils.clamp(ly / tier.length, 0, 1);
        const widthEnv = 0.52 + Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.64;
        const archZ = t * tier.length * Math.cos(tier.pitch * 0.45);
        const liftY =
          Math.sin(tier.pitch) * t * tier.length * 0.65 +
          Math.sin(t * Math.PI * 0.62) * 0.85 -
          Math.pow(t, 1.85) * tier.droop;
        // 3D V-fold along central midrib so fronds catch sunlight realistically
        const vFoldY = -Math.abs(lx) * (0.28 + t * 0.12);
        const curlX = lx * widthEnv;
        pos.setXYZ(v, curlX, liftY + vFoldY, archZ);

        tmpCol.copy(baseTint).lerp(tipTint, THREE.MathUtils.smoothstep(t, 0.15, 0.92));
        cols[v * 3] = tmpCol.r;
        cols[v * 3 + 1] = tmpCol.g;
        cols[v * 3 + 2] = tmpCol.b;
      }

      blade.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      blade.rotateZ(((i % 3) - 1) * 0.11);
      blade.rotateY(yaw);
      blade.translate(crownAnchor.x, crownAnchor.y + tier.yOff, crownAnchor.z);
      blade.computeVertexNormals();
      fronds.push(blade);
    }
  });

  const crownGeo = mergeGeometries(fronds);
  fronds.forEach((f) => f.dispose());

  return { trunkGeo, crownGeo, crownAnchor };
}

function createCoastalFernBushGeo(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const count = 7;
  const innerCol = new THREE.Color(0x98cc6c);
  const outerCol = new THREE.Color(0xd2eb96);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + (i % 2) * 0.25;
    const len = 1.45 + (i % 2) * 0.35;
    const blade = new THREE.PlaneGeometry(0.95, len, 3, 5);
    const pos = blade.attributes.position;
    const cols = new Float32Array(pos.count * 3);

    for (let v = 0; v < pos.count; v++) {
      const lx = pos.getX(v);
      const ly = pos.getY(v) + len * 0.5;
      const t = THREE.MathUtils.clamp(ly / len, 0, 1);
      const widthEnv = 0.6 + Math.sin(t * Math.PI) * 0.52;
      const archZ = 0.12 + t * len * 0.88;
      const archY = Math.sin(t * Math.PI * 0.72) * 0.78 - t * t * 0.45 - Math.abs(lx) * 0.22;
      pos.setXYZ(v, lx * widthEnv, archY, archZ);

      tmpCol.copy(innerCol).lerp(outerCol, t);
      cols[v * 3] = tmpCol.r;
      cols[v * 3 + 1] = tmpCol.g;
      cols[v * 3 + 2] = tmpCol.b;
    }

    blade.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    blade.rotateY(yaw);
    blade.computeVertexNormals();
    fronds.push(blade);
  }

  const merged = mergeGeometries(fronds);
  fronds.forEach((f) => f.dispose());
  return merged;
}

function createPitchedRoofGeo(): THREE.BufferGeometry {
  const roof = new THREE.ConeGeometry(0.76, 1.0, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 0.5, 0);
  return roof;
}

/** Deterministic local elevation sampler for massive multi-lobe continents. */
function sampleContinentHeight(
  lx: number,
  lz: number,
  spec: ContinentSpec
): { y: number; inside: number } {
  const cosR = Math.cos(-spec.rot);
  const sinR = Math.sin(-spec.rot);
  const rxCoord = lx * cosR - lz * sinR;
  const rzCoord = lx * sinR + lz * cosR;

  let bestMask = 0;
  let maxPeak = 0;
  let sumWeight = 0;
  let weightedPeak = 0;

  for (let i = 0; i < spec.lobes.length; i++) {
    const lobe = spec.lobes[i];
    const dx = (rxCoord - lobe.ox) / lobe.rx;
    const dz = (rzCoord - lobe.oz) / lobe.rz;
    const ang = Math.atan2(dz, dx);
    const warp =
      Math.sin(ang * 3 + spec.seed + i * 1.4) * 0.14 +
      Math.cos(ang * 5 - spec.seed * 0.8 + i) * 0.08 +
      pseudoNoise(rxCoord * 0.032, rzCoord * 0.032, spec.seed + i * 5) * 0.18;
    const d = Math.hypot(dx, dz) / Math.max(0.45, 1.0 + warp);
    const m = Math.max(0, 1.0 - d);
    if (m > 0) {
      const w = m * m;
      sumWeight += w;
      weightedPeak += w * lobe.peak;
      if (m > bestMask) bestMask = m;
      if (lobe.peak * m > maxPeak) maxPeak = lobe.peak * m;
    }
  }

  // Sheltered crescent harbor bay indent near the continent's main port
  const hd = Math.hypot(lx - spec.harborOffsetX, lz - spec.harborOffsetZ);
  const harborCarve = Math.max(0, 1.0 - hd / 44);
  const effMask = Math.max(0, bestMask - harborCarve * harborCarve * 0.28);

  if (effMask <= 0.01) return { y: -5.2, inside: 0 };

  const isVolcanic = spec.biome === 'volcanic';
  const isIce = spec.biome === 'ice';
  const isMesa = spec.biome === 'mesa';

  const avgPeak = sumWeight > 0.0001 ? weightedPeak / sumWeight : 28;
  const beach = Math.pow(effMask, 0.58) * 5.2;
  const ridgeA = 1.0 - Math.abs(pseudoNoise(rxCoord * 0.055, rzCoord * 0.055, spec.seed + 7.2));
  const ridgeB = 1.0 - Math.abs(pseudoNoise(rxCoord * 0.13, rzCoord * 0.13, spec.seed + 19.4));
  const ridge = ridgeA * 0.65 + ridgeB * 0.35;

  const inlandFactor = Math.max(0, effMask - 0.16) / 0.84;
  const mountainPow = isIce ? 1.18 : isVolcanic ? 1.24 : isMesa ? 1.12 : 1.38;
  const mountain = Math.pow(inlandFactor, mountainPow) * (avgPeak * 0.72 + maxPeak * 0.55);
  const crag = ridge * ridge * (isVolcanic ? 9.5 : isIce ? 10.5 : isMesa ? 7.2 : 8.2) * inlandFactor;

  let y = -4.6 + beach + mountain + crag;

  // Flat stepped mesa canyon plateaus
  if (isMesa && effMask > 0.18) {
    const step = 6.5;
    const terraced =
      Math.floor(y / step) * step + THREE.MathUtils.smoothstep(y % step, 0, step * 0.32) * step;
    y = THREE.MathUtils.lerp(y, terraced, 0.76);
  }

  // Flatten coastal port shelf right behind harbor docks so grand city tiers sit solidly
  if (spec.hasDock && hd < 68) {
    const portBlend = THREE.MathUtils.smoothstep(hd, 68, 22);
    const terraceY = 2.6 + THREE.MathUtils.clamp((hd - 14) * 0.14, 0, 7.5);
    y = THREE.MathUtils.lerp(y, terraceY, portBlend * 0.62);
  }

  return { y, inside: effMask };
}

function createSculptedContinentMesh(
  spec: ContinentSpec,
  segs: number
): THREE.BufferGeometry {
  let maxR = 120;
  for (let i = 0; i < spec.lobes.length; i++) {
    const l = spec.lobes[i];
    const ext = Math.hypot(l.ox, l.oz) + Math.max(l.rx, l.rz) * 1.28;
    if (ext > maxR) maxR = ext;
  }
  const span = maxR * 2.04;
  const geo = new THREE.PlaneGeometry(span, span, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const isVolcanic = spec.biome === 'volcanic';
  const isIce = spec.biome === 'ice';
  const isMesa = spec.biome === 'mesa';
  const isRuins = spec.biome === 'ruins';

  const wetSand = new THREE.Color(isVolcanic ? 0x2f2a28 : isIce ? 0x6b8191 : isMesa ? 0x7a422b : 0x826c47);
  const sand = new THREE.Color(isVolcanic ? 0x4f4640 : isIce ? 0xdbeaf4 : isMesa ? 0xc97e4c : 0xe4cc98);
  const grass = new THREE.Color(
    isVolcanic ? 0x3b3833 : isIce ? 0xa3bac9 : isMesa ? 0x9b5a34 : isRuins ? 0x396034 : 0x3e7138
  );
  const deepJungle = new THREE.Color(
    isVolcanic ? 0x23201e : isIce ? 0x5c758a : isMesa ? 0x703922 : isRuins ? 0x214023 : 0x1b4521
  );
  const cliffRock = new THREE.Color(isVolcanic ? 0x221f1f : isIce ? 0x88a0b2 : isMesa ? 0x613222 : 0x625c53);
  const warmCliff = new THREE.Color(isVolcanic ? 0x3a322e : isIce ? 0xc8dfed : 0x7c7263);
  const alpineSnow = new THREE.Color(0xf2f8fd);
  const mesaBand = new THREE.Color(0xd89055);
  const tmpColor = new THREE.Color();
  const sampleEps = span / segs;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const { y } = sampleContinentHeight(x, z, spec);
    pos.setY(i, y);

    const hx = sampleContinentHeight(x + sampleEps, z, spec).y;
    const hz = sampleContinentHeight(x, z + sampleEps, spec).y;
    const slope = Math.hypot(hx - y, hz - y) / Math.max(0.4, sampleEps);
    const micro = pseudoNoise(x * 0.18, z * 0.18, spec.seed + 3.7) * 0.5 + 0.5;

    if (y < 1.1) {
      tmpColor.copy(wetSand).lerp(sand, THREE.MathUtils.smoothstep(y, -0.5, 1.1));
    } else if (y < 3.6) {
      tmpColor.copy(sand).lerp(grass, THREE.MathUtils.smoothstep(y, 2.0, 3.6));
    } else if (isMesa) {
      const band = Math.sin(y * 0.88 + micro) * 0.5 + 0.5;
      tmpColor.copy(deepJungle).lerp(mesaBand, band * 0.85);
      if (slope > 0.65) tmpColor.lerp(cliffRock, THREE.MathUtils.smoothstep(slope, 0.6, 1.15));
    } else if (isIce) {
      const snowMix = THREE.MathUtils.smoothstep(y, 9, 24);
      tmpColor.copy(deepJungle).lerp(alpineSnow, snowMix);
      if (slope > 0.72) tmpColor.lerp(cliffRock, THREE.MathUtils.smoothstep(slope, 0.72, 1.3) * 0.7);
    } else if (y < 24) {
      tmpColor.copy(grass).lerp(deepJungle, micro * 0.88);
    } else if (y < 42) {
      tmpColor.copy(deepJungle).lerp(cliffRock, THREE.MathUtils.smoothstep(y, 22, 38));
    } else {
      tmpColor.copy(cliffRock).lerp(warmCliff, micro * 0.6);
      if (y > 46) {
        tmpColor.lerp(alpineSnow, THREE.MathUtils.smoothstep(y, 46, 56) * 0.7);
      }
    }

    if (!isMesa && !isIce && y > 1.8) {
      const cliffMask = THREE.MathUtils.smoothstep(slope, 0.58, 1.12);
      if (cliffMask > 0.01) {
        tmpColor.lerp(micro > 0.5 ? cliffRock : warmCliff, cliffMask * 0.92);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Lush multi-layered broadleaf tropical jungle tree with spreading branches and curved leaf cluster sprays. */
function createJungleTreeGeos(): {
  trunkGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const tDark = new THREE.Color(0x473321);
  const tLight = new THREE.Color(0x74583c);
  const tmpC = new THREE.Color();

  // Helper: build a slightly gnarled, flared branch/trunk tube with bark UVs
  const buildLimb = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    rBot: number,
    rTop: number,
    radialSegs: number,
    heightSegs: number,
    withRootFlare: boolean
  ): THREE.BufferGeometry => {
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const stride = radialSegs + 1;
    const vCount = (heightSegs + 1) * stride;
    const positions = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);
    const colors = new Float32Array(vCount * 3);
    const indices: number[] = [];

    const upRef = new THREE.Vector3(0, 0, 1);
    const upAlt = new THREE.Vector3(1, 0, 0);
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const norm = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    for (let r = 0; r <= heightSegs; r++) {
      const t = r / heightSegs;
      curve.getPoint(t, pt);
      curve.getTangent(t, tan).normalize();
      norm.crossVectors(tan, Math.abs(tan.z) > 0.9 ? upAlt : upRef).normalize();
      binorm.crossVectors(tan, norm).normalize();

      const flare = withRootFlare && t < 0.24 ? Math.pow(1 - t / 0.24, 1.7) * 0.24 : 0;
      const rad = THREE.MathUtils.lerp(rBot, rTop, Math.pow(t, 0.85)) + flare;
      tmpC.copy(tDark).lerp(tLight, t);

      for (let s = 0; s <= radialSegs; s++) {
        const u = s / radialSegs;
        const theta = u * Math.PI * 2;
        const flute = withRootFlare && t < 0.26 ? 1 + Math.cos(theta * 5) * 0.16 * (1 - t / 0.26) : 1;
        const rr = rad * flute;
        const cx = Math.cos(theta);
        const sx = Math.sin(theta);
        const idx = r * stride + s;
        positions[idx * 3] = pt.x + (norm.x * cx + binorm.x * sx) * rr;
        positions[idx * 3 + 1] = pt.y + (norm.y * cx + binorm.y * sx) * rr;
        positions[idx * 3 + 2] = pt.z + (norm.z * cx + binorm.z * sx) * rr;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = t * 2.2;
        colors[idx * 3] = tmpC.r;
        colors[idx * 3 + 1] = tmpC.g;
        colors[idx * 3 + 2] = tmpC.b;
      }
    }
    for (let r = 0; r < heightSegs; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = r * stride + s;
        const b = a + 1;
        const c = (r + 1) * stride + s;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };

  // Main curved rainforest trunk
  trunkParts.push(
    buildLimb(
      new THREE.Vector3(0, -0.25, 0),
      new THREE.Vector3(0.18, 2.15, 0.08),
      new THREE.Vector3(0.08, 4.45, -0.05),
      0.38,
      0.16,
      7,
      7,
      true
    )
  );

  // 4 spreading boughs carrying distinct broadleaf canopy tiers
  const boughs = [
    { startY: 3.1, end: new THREE.Vector3(-1.45, 4.85, 0.72), mid: new THREE.Vector3(-0.65, 4.05, 0.38) },
    { startY: 3.3, end: new THREE.Vector3(1.52, 4.95, -0.58), mid: new THREE.Vector3(0.72, 4.18, -0.28) },
    { startY: 3.5, end: new THREE.Vector3(0.32, 4.82, 1.48), mid: new THREE.Vector3(0.18, 4.22, 0.72) },
    { startY: 3.8, end: new THREE.Vector3(-0.48, 5.55, -1.18), mid: new THREE.Vector3(-0.22, 4.72, -0.56) },
  ];
  boughs.forEach((b) => {
    trunkParts.push(
      buildLimb(new THREE.Vector3(0.08, b.startY, 0), b.mid, b.end, 0.16, 0.065, 5, 3, false)
    );
  });

  const trunkGeo = mergeGeometries(trunkParts);
  trunkParts.forEach((p) => p.dispose());

  // Multi-layered crossed & cupped 3D broadleaf foliage sprays (sunlit outer tips, cool shaded core)
  const clusterAnchors = [
    // Lower spreading bough leaf clusters
    { x: -1.55, y: 4.85, z: 0.78, rad: 1.55 },
    { x: 1.62, y: 4.95, z: -0.62, rad: 1.58 },
    { x: 0.36, y: 4.78, z: 1.56, rad: 1.48 },
    { x: -0.52, y: 5.45, z: -1.24, rad: 1.52 },
    // Mid-crown layered clusters
    { x: -0.82, y: 5.65, z: -0.15, rad: 1.68 },
    { x: 0.88, y: 5.75, z: 0.65, rad: 1.65 },
    { x: 0.12, y: 5.42, z: -0.75, rad: 1.58 },
    // Upper sunlit crown crest
    { x: 0.08, y: 6.32, z: 0.06, rad: 1.85 },
  ];

  const canopyParts: THREE.BufferGeometry[] = [];
  const shadeCol = new THREE.Color(0x527a44);
  const midCol = new THREE.Color(0x95bd70);
  const sunCol = new THREE.Color(0xdcf29e);

  clusterAnchors.forEach((cl, cIdx) => {
    const cardsInCluster = 3;
    for (let k = 0; k < cardsInCluster; k++) {
      const w = cl.rad * (1.42 + (k % 2) * 0.24);
      const h = cl.rad * (1.36 + ((k + cIdx) % 2) * 0.22);
      const card = new THREE.PlaneGeometry(w, h, 2, 2);
      const pos = card.attributes.position;
      const cols = new Float32Array(pos.count * 3);

      // Dome-cup each spray card slightly so lighting catches convex foliage tops
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const ly = pos.getY(i);
        const nx = lx / Math.max(0.01, w * 0.5);
        const ny = ly / Math.max(0.01, h * 0.5);
        const cupZ = (1.0 - Math.min(1, nx * nx + ny * ny) * 0.72) * 0.36;
        pos.setZ(i, cupZ);
      }

      const yaw = (k / cardsInCluster) * Math.PI * 2 + cIdx * 0.92;
      const pitch = k === 0 ? -0.68 : k === 1 ? -0.35 : -0.95;
      card.rotateX(pitch);
      card.rotateY(yaw);
      card.translate(
        cl.x + Math.cos(yaw) * 0.22,
        cl.y + (k - 1) * 0.24,
        cl.z + Math.sin(yaw) * 0.22
      );

      // Compute vertical + radial ambient occlusion vertex tint
      for (let i = 0; i < pos.count; i++) {
        const vy = pos.getY(i);
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const hNorm = THREE.MathUtils.clamp((vy - 3.9) / 3.2, 0, 1);
        const radial = THREE.MathUtils.clamp(Math.hypot(vx, vz) / 2.6, 0, 1);
        const lightMix = THREE.MathUtils.clamp(hNorm * 0.72 + radial * 0.28, 0, 1);
        tmpC.copy(shadeCol).lerp(midCol, THREE.MathUtils.smoothstep(lightMix, 0.05, 0.56));
        tmpC.lerp(sunCol, THREE.MathUtils.smoothstep(lightMix, 0.52, 0.95));
        cols[i * 3] = tmpC.r;
        cols[i * 3 + 1] = tmpC.g;
        cols[i * 3 + 2] = tmpC.b;
      }
      card.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      card.computeVertexNormals();
      canopyParts.push(card);
    }
  });

  const canopyGeo = mergeGeometries(canopyParts);
  canopyParts.forEach((p) => p.dispose());
  return { trunkGeo, canopyGeo };
}

/** Towering fractured limestone/basalt coastal sea stack jutting out of shallow surf. */
function createSeaStackGeo(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1.5, 3.6, 12.5, 7, 5);
  geo.translate(0, 5.2, 0);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const wetCol = new THREE.Color(0x32302d);
  const midCol = new THREE.Color(0x6e685e);
  const topCol = new THREE.Color(0x8e867a);
  const mossCol = new THREE.Color(0x466335);
  const tmpC = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const hT = THREE.MathUtils.clamp((y + 1.0) / 13.0, 0, 1);
    const strata = 1.0 + Math.sin(y * 1.45) * 0.14;
    const ridge = 1.0 + Math.cos(Math.atan2(z, x) * 3.0 + y * 0.25) * 0.22;
    const overhang = hT > 0.55 && hT < 0.85 ? 1.16 : 1.0;
    x *= strata * ridge * overhang;
    z *= strata * ridge * (overhang * 0.94);
    pos.setXYZ(i, x, y, z);

    tmpC.copy(wetCol).lerp(midCol, THREE.MathUtils.smoothstep(hT, 0.08, 0.36));
    tmpC.lerp(topCol, THREE.MathUtils.smoothstep(hT, 0.55, 0.92));
    if (hT > 0.86) tmpC.lerp(mossCol, 0.52);
    cols[i * 3] = tmpC.r;
    cols[i * 3 + 1] = tmpC.g;
    cols[i * 3 + 2] = tmpC.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Small moored harbor sloop / fishing boat gently bobbing beside piers. */
function createMooredBoatMesh(
  hullMat: THREE.Material,
  trimMat: THREE.Material,
  sailMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 4.4), hullMat);
  hull.position.y = 0.2;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.8, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.08, 1.0, 0.55);
  bow.position.set(0, 0.25, 2.85);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.58, 1.3), trimMat);
  cabin.position.set(0, 0.72, -1.0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 5), trimMat);
  mast.position.set(0, 2.35, 0.35);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5), trimMat);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, 3.25, 0.42);
  const furledSail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.4, 6), sailMat);
  furledSail.rotation.z = Math.PI / 2;
  furledSail.position.set(0, 3.12, 0.46);
  g.add(hull, bow, cabin, mast, yard, furledSail);
  return g;
}

const CORNER_POSITIONS: [number, number][] = [
  [-LEGENDARY_CORNER_POS, -LEGENDARY_CORNER_POS],
  [LEGENDARY_CORNER_POS, -LEGENDARY_CORNER_POS],
  [-LEGENDARY_CORNER_POS, LEGENDARY_CORNER_POS],
  [LEGENDARY_CORNER_POS, LEGENDARY_CORNER_POS],
];

const ARCHIPELAGO_QUADRANTS: { sx: number; sz: number; anchorX: number; anchorZ: number }[] = [
  { sx: -1, sz: -1, anchorX: -5200, anchorZ: -4600 }, // Kuzeybatı
  { sx: 1, sz: -1, anchorX: 5200, anchorZ: -4600 },  // Kuzeydoğu
  { sx: -1, sz: 1, anchorX: -5200, anchorZ: 4600 },  // Güneybatı
  { sx: 1, sz: 1, anchorX: 5200, anchorZ: 4600 },   // Güneydoğu
];

function isValidArchipelagoSpot(
  x: number,
  z: number,
  placed: IslandSpec[],
  continents: ContinentSpec[],
  forts: { x: number; z: number }[]
): boolean {
  if (Math.abs(x) > 9150 || Math.abs(z) > 9150) return false;
  if (Math.hypot(x, z) < CENTER_OPEN_RADIUS) return false;
  for (let c = 0; c < CORNER_POSITIONS.length; c++) {
    if (Math.hypot(x - CORNER_POSITIONS[c][0], z - CORNER_POSITIONS[c][1]) < LEGENDARY_OPEN_RADIUS) {
      return false;
    }
  }
  for (let i = 0; i < placed.length; i++) {
    if (Math.hypot(x - placed[i].x, z - placed[i].z) < MIN_ISLAND_SPACING) {
      return false;
    }
  }
  for (let f = 0; f < forts.length; f++) {
    if (Math.hypot(x - forts[f].x, z - forts[f].z) < MIN_ISLAND_SPACING) {
      return false;
    }
  }
  for (let k = 0; k < continents.length; k++) {
    const cont = continents[k];
    if (Math.hypot(x - cont.x, z - cont.z) < 2050) return false;
    const cosR = Math.cos(cont.rot);
    const sinR = Math.sin(cont.rot);
    for (let l = 0; l < cont.lobes.length; l++) {
      const lb = cont.lobes[l];
      const lx = cont.x + (lb.ox * cosR - lb.oz * sinR);
      const lz = cont.z + (lb.ox * sinR + lb.oz * cosR);
      if (Math.hypot(x - lx, z - lz) < 1900) return false;
    }
  }
  return true;
}

/**
 * Builds a balanced 20,000m x 20,000m Caribbean archipelago map:
 * - Enforces >= 1800m separation between every island, fort, and continent
 * - Preserves an unobstructed ±3000m open-sea central combat arena
 * - Preserves open water in all 4 far corners (±8200, ±8200) for Legendary Ships
 * - Distributes 25+ islands evenly across NW, NE, SW, SE archipelagos
 */
export function buildArchipelagoSpecs(options: {
  curated: IslandSpec[];
  continents?: ContinentSpec[];
  forts?: { x: number; z: number }[];
  biomePool: { biome: IslandBiome; weight: number }[];
  prefixes: string[];
  seedBase: number;
  targetCount?: number;
}): IslandSpec[] {
  const {
    curated,
    continents = [],
    forts = FORT_DEFS,
    biomePool,
    prefixes,
    seedBase,
    targetCount = 30,
  } = options;

  const placed: IslandSpec[] = [];
  const usedNames = new Set<string>();

  for (const spec of curated) {
    if (isValidArchipelagoSpot(spec.x, spec.z, placed, continents, forts)) {
      placed.push(spec);
      usedNames.add(spec.name);
    }
  }

  const pickRegionBiome = (salt: number): IslandBiome => {
    const r = sectorRand(seedBase, salt, 91);
    let acc = 0;
    for (let i = 0; i < biomePool.length; i++) {
      acc += biomePool[i].weight;
      if (r <= acc) return biomePool[i].biome;
    }
    return biomePool[0]?.biome ?? 'tropical';
  };

  let qCursor = 0;
  for (let attempt = 0; attempt < 900 && placed.length < targetCount; attempt++) {
    const q = ARCHIPELAGO_QUADRANTS[qCursor % ARCHIPELAGO_QUADRANTS.length];
    const r1 = sectorRand(seedBase + qCursor, attempt, 11);
    const r2 = sectorRand(seedBase + qCursor, attempt, 23);
    const r3 = sectorRand(seedBase + qCursor, attempt, 37);

    // Blend between archipelago cluster hubs and outer belt coordinates
    let x: number;
    let z: number;
    if (attempt % 3 !== 2) {
      const ang = r1 * Math.PI * 2;
      const spread = 1100 + r2 * 3300;
      x = Math.round(q.anchorX + Math.cos(ang) * spread);
      z = Math.round(q.anchorZ + Math.sin(ang) * spread);
      if (Math.sign(x) !== q.sx) x = q.sx * Math.abs(x);
      if (Math.sign(z) !== q.sz) z = q.sz * Math.abs(z);
    } else {
      x = Math.round(q.sx * (1200 + r1 * 7600));
      z = Math.round(q.sz * (1200 + r2 * 7600));
    }

    if (!isValidArchipelagoSpot(x, z, placed, continents, forts)) {
      if (attempt % 6 === 5) qCursor++;
      continue;
    }

    const biome = pickRegionBiome(attempt + 1);
    const radius = Math.round(
      biome === 'city'
        ? 54 + r3 * 24
        : biome === 'lagoon'
        ? 44 + r3 * 22
        : 48 + r3 * 28
    );
    const peak = Math.round(
      biome === 'volcanic'
        ? 34 + r3 * 16
        : biome === 'lagoon'
        ? 12 + r3 * 8
        : biome === 'ice'
        ? 28 + r3 * 18
        : 22 + r3 * 16
    );

    const rollCity = sectorRand(seedBase, attempt, 53);
    let citySize: CitySize = 'none';
    if (biome === 'city') citySize = rollCity > 0.5 ? 'capital' : 'town';
    else if (biome === 'fortress') citySize = rollCity > 0.52 ? 'town' : 'none';
    else if (biome === 'ice') citySize = rollCity > 0.72 ? 'village' : 'none';
    else if (biome === 'tropical' || biome === 'lagoon' || biome === 'mesa') {
      citySize = rollCity > 0.58 ? 'village' : 'none';
    }

    const rollFort = sectorRand(seedBase, attempt, 67);
    const rollDock = sectorRand(seedBase, attempt, 79);
    const hasFort =
      biome === 'fortress' ||
      (biome === 'city' && citySize === 'capital') ||
      (biome === 'ice' && rollFort > 0.7) ||
      (biome === 'tropical' && rollFort > 0.55);
    const hasDock =
      citySize !== 'none' ||
      biome === 'fortress' ||
      ((biome === 'tropical' || biome === 'lagoon' || biome === 'ruins') && rollDock > 0.45);

    const prefBank = prefixes.length > 0 ? prefixes : PROCEDURAL_PREFIXES;
    const suffixes = PROCEDURAL_SUFFIXES_BY_BIOME[biome];
    const pIdx = Math.floor(sectorRand(seedBase, attempt, 101) * prefBank.length);
    const sIdx = Math.floor(sectorRand(seedBase, attempt, 103) * suffixes.length);
    let name = `${prefBank[pIdx]} ${suffixes[sIdx]}`;
    if (usedNames.has(name)) {
      const altP = prefBank[(pIdx + attempt) % prefBank.length];
      const altS = suffixes[(sIdx + 1) % suffixes.length];
      name = `${altP} ${altS}`;
      if (usedNames.has(name)) {
        name = `${name} ${['I', 'II', 'III', 'IV', 'V'][placed.length % 5]}`;
      }
    }
    usedNames.add(name);

    placed.push({
      name,
      x,
      z,
      radius,
      peak,
      hasFort,
      hasDock,
      citySize,
      biome,
      seed: Number((seedBase * 0.7 + attempt * 3.17).toFixed(2)),
    });
    qCursor++;
  }

  return placed;
}

const HOME_ISLAND_SPECS: IslandSpec[] = buildArchipelagoSpecs({
  curated: CARIBBEAN_CURATED_ISLANDS,
  continents: CARIBBEAN_CONTINENTS,
  forts: FORT_DEFS,
  biomePool: [
    { biome: 'city', weight: 0.25 },
    { biome: 'tropical', weight: 0.27 },
    { biome: 'lagoon', weight: 0.22 },
    { biome: 'fortress', weight: 0.14 },
    { biome: 'ruins', weight: 0.08 },
    { biome: 'volcanic', weight: 0.04 },
  ],
  prefixes: PROCEDURAL_PREFIXES,
  seedBase: 17,
  targetCount: 30,
});

interface SectorChunk {
  group: THREE.Group;
  islands: IslandCollider[];
  geometries: THREE.BufferGeometry[];
}

export function buildOpenWorldArchipelago(
  textures: ProceduralTextureSet,
  isLowSpec: boolean,
  region?: RegionConfig
): WorldEnvironment {
  const group = new THREE.Group();
  const sharedGeometries: THREE.BufferGeometry[] = [];
  const sharedMaterials: THREE.Material[] = [];
  const beaconLights: THREE.PointLight[] = [];
  const beaconMats: THREE.MeshStandardMaterial[] = [];
  const islands: IslandCollider[] = [];

  const worldWindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.45 },
    uNightFactor: { value: 0.0 },
  };

  const islandMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainDetailMap,
    bumpMap: textures.terrainBumpMap,
    bumpScale: 0.68,
    roughness: 0.88,
    metalness: 0.03,
  });
  islandMat.customProgramCacheKey = () => 'pirate-island-terrain-v2';
  islandMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldWindUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vWorldPosTerrain;
        varying float vSlopeTerrain;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vWorldPosTerrain = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSlopeTerrain = 1.0 - clamp(abs(normalize(mat3(modelMatrix) * objectNormal).y), 0.0, 1.0);
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        varying vec3 vWorldPosTerrain;
        varying float vSlopeTerrain;

        float tHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float tNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = tHash21(i);
          float b = tHash21(i + vec2(1.0, 0.0));
          float c = tHash21(i + vec2(0.0, 1.0));
          float d = tHash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float washLevel = 1.38 + sin(uTime * 1.55 + vWorldPosTerrain.x * 0.14 + vWorldPosTerrain.z * 0.11) * 0.24;
        float wetShore = 1.0 - smoothstep(0.08, washLevel, vWorldPosTerrain.y);
        float tideLine = smoothstep(washLevel - 0.35, washLevel, vWorldPosTerrain.y) * (1.0 - smoothstep(washLevel, washLevel + 0.28, vWorldPosTerrain.y));

        // Rock fracture cracks + sedimentary geological strata on cliffs
        vec2 triUV = vWorldPosTerrain.xz * 0.22 + vec2(vWorldPosTerrain.y * 0.16, -vWorldPosTerrain.y * 0.12);
        float nA = tNoise2(triUV * 2.1);
        float nB = tNoise2(triUV * 5.3 + vec2(nA * 1.4, -nA * 1.1));
        float crackLine = 1.0 - smoothstep(0.0, 0.085, abs(nB - 0.5));
        float strataNoise = sin(vWorldPosTerrain.y * 2.6 + nA * 3.8) * 0.5 + 0.5;
        float cliffMask = smoothstep(0.22, 0.56, vSlopeTerrain);

        // Damp mossy green crevice & cliff-ledge transitions (suppressed on hot volcanic magma or bright icy snow)
        float notVolcanic = 1.0 - smoothstep(0.10, 0.24, diffuseColor.r - diffuseColor.g - diffuseColor.b);
        float notSnow = 1.0 - smoothstep(0.68, 0.88, min(diffuseColor.r, diffuseColor.b));
        float mossAlt = smoothstep(2.1, 4.4, vWorldPosTerrain.y) * (1.0 - smoothstep(14.0, 26.0, vWorldPosTerrain.y));
        float mossPatch = smoothstep(0.46, 0.74, nA * 0.65 + nB * 0.35) * smoothstep(0.16, 0.42, vSlopeTerrain) * (1.0 - smoothstep(0.55, 0.82, vSlopeTerrain));
        float mossMask = mossAlt * mossPatch * notVolcanic * notSnow;

        // Wet darkened tidal sand strip at sea level
        vec3 wetSandTint = diffuseColor.rgb * vec3(0.48, 0.47, 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, wetSandTint, wetShore * 0.86);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.78, tideLine * 0.45);

        // Cliff strata & fracture darkening
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.68 + strataNoise * 0.38), cliffMask * 0.88);
        diffuseColor.rgb *= (1.0 - crackLine * cliffMask * 0.42);

        // Organic mossy green blend
        vec3 mossTint = vec3(0.21, 0.34, 0.14) * (0.85 + nB * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, mossTint, clamp(mossMask * 0.72, 0.0, 0.72));
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float washRough = 1.0 - smoothstep(0.08, 1.38 + sin(uTime * 1.55 + vWorldPosTerrain.x * 0.14 + vWorldPosTerrain.z * 0.11) * 0.24, vWorldPosTerrain.y);
        roughnessFactor = mix(roughnessFactor, 0.13, washRough * 0.92);
        `
      );
  };

  // Injects subtle base/underside crevice Ambient Occlusion and weathered masonry depth
  const applyArchitecturalAoShader = (
    mat: THREE.MeshStandardMaterial,
    cacheKey: string,
    baseAoStrength = 0.34
  ): void => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vAoLocalPos;
          varying vec3 vAoWorldPos;
          varying vec3 vAoWorldNorm;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vAoLocalPos = transformed;
          vAoWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vAoWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
          `
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vAoLocalPos;
          varying vec3 vAoWorldPos;
          varying vec3 vAoWorldNorm;
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          float baseAo = smoothstep(-0.25, 1.35, vAoWorldPos.y) * 0.55 + smoothstep(-0.8, 0.85, vAoLocalPos.y) * 0.45;
          float undersideAo = smoothstep(-0.85, 0.45, vAoWorldNorm.y);
          float grimePatch = sin(vAoWorldPos.x * 0.65 + vAoWorldPos.z * 0.55) * cos(vAoWorldPos.y * 0.9) * 0.06;
          float aoMul = clamp((1.0 - ${baseAoStrength.toFixed(2)} * (1.0 - baseAo)) * mix(0.76, 1.04, undersideAo) + grimePatch, 0.54, 1.08);
          diffuseColor.rgb *= aoMul;
          `
        );
    };
  };

  // Injects world-space rock fracture cracks, mossy crevices & tidal wet dark bases on coastal boulders and sea stacks
  const applyRockDetailShader = (mat: THREE.MeshStandardMaterial, cacheKey: string): void => {
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vRockWPos;
          varying vec3 vRockWNorm;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          vRockWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vRockWNorm = normalize(mat3(modelMatrix) * objectNormal);
          `
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          varying vec3 vRockWPos;
          varying vec3 vRockWNorm;
          float rHash(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float rNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          `
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          #include <color_fragment>
          float wetBase = 1.0 - smoothstep(0.05, 1.35, vRockWPos.y);
          float crackN = rNoise(vRockWPos.xz * 0.85 + vec2(vRockWPos.y * 0.55));
          float crackLine = 1.0 - smoothstep(0.0, 0.09, abs(crackN - 0.5));
          float mossTop = smoothstep(0.55, 0.92, vRockWNorm.y) * smoothstep(2.0, 4.5, vRockWPos.y) * smoothstep(0.45, 0.78, crackN);
          float notRed = 1.0 - smoothstep(0.12, 0.25, diffuseColor.r - diffuseColor.g);
          diffuseColor.rgb *= (1.0 - crackLine * 0.36);
          diffuseColor.rgb *= mix(1.0, 0.48, wetBase * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.34, 0.15), mossTop * notRed * 0.62);
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          float rWet = 1.0 - smoothstep(0.05, 1.35, vRockWPos.y);
          roughnessFactor = mix(roughnessFactor, 0.16, rWet * 0.9);
          `
        );
    };
  };

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa8a194,
    map: textures.stoneBlockMap,
    normalMap: textures.stoneBlockNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.88,
    metalness: 0.04,
  });
  applyArchitecturalAoShader(stoneMat, 'pirate-stone-ao-v1', 0.38);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4ecdd,
    map: textures.stuccoWallMap,
    normalMap: textures.stuccoWallNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.02,
  });
  applyArchitecturalAoShader(wallMat, 'pirate-wall-ao-v1', 0.26);

  const ruinStoneMat = new THREE.MeshStandardMaterial({
    color: 0x99907a,
    map: textures.stoneBlockMap,
    normalMap: textures.stoneBlockNormal,
    normalScale: new THREE.Vector2(1.22, 1.22),
    roughness: 0.92,
    metalness: 0.03,
  });
  applyArchitecturalAoShader(ruinStoneMat, 'pirate-ruin-ao-v1', 0.42);

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xc25434,
    map: textures.roofTileMap,
    normalMap: textures.roofTileNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.78,
  });
  const houseRoofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roofTileMap,
    normalMap: textures.roofTileNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.80,
  });
  const dockWoodMat = new THREE.MeshStandardMaterial({
    color: 0x825a37,
    map: textures.woodDeckMap,
    normalMap: textures.woodDeckNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.84,
  });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    normalMap: textures.metalNormalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    metalness: 0.85,
    roughness: 0.26,
  });
  const flagCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  flagCrimsonMat.customProgramCacheKey = () => 'pirate-fort-flag-v1';
  flagCrimsonMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldWindUniforms.uTime;
    shader.uniforms.uWindStrength = worldWindUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float pin = clamp((transformed.x + 1.4) / 2.8, 0.0, 1.0);
        float fT = uTime * (5.5 + uWindStrength * 6.5);
        transformed.z += sin(transformed.x * 2.8 - fT) * 0.26 * (0.45 + uWindStrength) * pin;
        transformed.y += cos(transformed.x * 2.2 - fT * 0.9) * 0.08 * (0.4 + uWindStrength) * pin;
        `
      );
  };
  const iceCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    normalMap: textures.terrainCliffNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.20,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff941a,
    emissiveIntensity: 0.65,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffb338,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const houseWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.colonialFacadeMap,
    normalMap: textures.colonialFacadeNormal,
    normalScale: new THREE.Vector2(1.18, 1.18),
    emissive: new THREE.Color(0xffb83d),
    emissiveMap: textures.colonialFacadeEmissiveMap,
    emissiveIntensity: 0.65,
    roughness: 0.84,
    metalness: 0.04,
  });
  applyArchitecturalAoShader(houseWallMat, 'pirate-house-ao-v1', 0.26);

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    normalMap: textures.metalNormalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    metalness: 0.78,
    roughness: 0.38,
  });
  const plazaStoneMat = new THREE.MeshStandardMaterial({
    color: 0xdfd5c2,
    map: textures.stoneBlockMap,
    normalMap: textures.stoneBlockNormal,
    normalScale: new THREE.Vector2(0.92, 0.92),
    roughness: 0.82,
    metalness: 0.03,
  });
  applyArchitecturalAoShader(plazaStoneMat, 'pirate-plaza-ao-v1', 0.34);

  const lighthouseRedMat = new THREE.MeshStandardMaterial({
    color: 0x9e2d22,
    map: textures.stoneBlockMap,
    normalMap: textures.stoneBlockNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.82,
  });
  applyArchitecturalAoShader(lighthouseRedMat, 'pirate-lh-red-ao-v1', 0.3);

  const windmillSailMat = new THREE.MeshStandardMaterial({
    color: 0xf1e6cf,
    map: textures.plainSailMap,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const lavaMat = new THREE.MeshStandardMaterial({
    color: 0xff6a1a,
    emissive: 0xff3b00,
    emissiveIntensity: 1.45,
    roughness: 0.45,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.rockMap,
    normalMap: textures.terrainCliffNormal,
    normalScale: new THREE.Vector2(1.48, 1.48),
    roughness: 0.90,
    metalness: 0.04,
  });
  applyRockDetailShader(rockMat, 'pirate-rock-detail-v1');

  const { trunkGeo, crownGeo, crownAnchor } = createRealisticPalmTreeGeos();
  const bushGeo = createCoastalFernBushGeo();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.palmBarkMap,
    normalMap: textures.palmBarkNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.92,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.palmFrondMap,
    normalMap: textures.palmFrondNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    alphaTest: 0.34,
    roughness: 0.66,
    side: THREE.DoubleSide,
  });
  crownMat.customProgramCacheKey = () => 'pirate-palm-sway-v3';
  crownMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldWindUniforms.uTime;
    shader.uniforms.uWindStrength = worldWindUniforms.uWindStrength;
    shader.uniforms.uPalmAnchorX = { value: crownAnchor.x };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uPalmAnchorX;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float palmPhase = 0.0;
        #ifdef USE_INSTANCING
          palmPhase = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;
        #endif
        vec2 swayCenter = transformed.y > 2.8 ? vec2(uPalmAnchorX, 0.0) : vec2(0.0, 0.0);
        float swayScale = transformed.y > 2.8 ? 1.0 : 0.48;
        float tipMask = clamp(length(transformed.xz - swayCenter) / 3.0, 0.0, 1.0);
        float pRate = uTime * (2.2 + uWindStrength * 2.5) + palmPhase;
        float sway = sin(pRate + transformed.x * 0.72) * (0.20 + uWindStrength * 0.30) * tipMask * swayScale;
        transformed.x += sway;
        transformed.z += sin(pRate * 0.82 + transformed.z * 0.9) * (0.10 + uWindStrength * 0.16) * tipMask * swayScale;
        transformed.y += cos(pRate * 1.35 + transformed.z * 0.8) * (0.11 + uWindStrength * 0.18) * tipMask * swayScale;
        `
      );
  };
  const rockGeoA = createNaturalRockGeometry(0);
  const rockGeoB = createNaturalRockGeometry(1);
  const { trunkGeo: jungleTrunkGeo, canopyGeo: jungleCanopyGeo } = createJungleTreeGeos();
  const seaStackGeo = createSeaStackGeo();

  const jungleTrunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.palmBarkMap,
    normalMap: textures.palmBarkNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.92,
  });
  const jungleCanopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.jungleLeafMap,
    normalMap: textures.jungleLeafNormal,
    normalScale: new THREE.Vector2(0.88, 0.88),
    alphaTest: 0.34,
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  jungleCanopyMat.customProgramCacheKey = () => 'pirate-jungle-sway-v2';
  jungleCanopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldWindUniforms.uTime;
    shader.uniforms.uWindStrength = worldWindUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float jPhase = 0.0;
        #ifdef USE_INSTANCING
          jPhase = instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.09;
        #endif
        float jMask = smoothstep(3.8, 6.4, transformed.y);
        float jRate = uTime * (1.7 + uWindStrength * 2.1) + jPhase;
        float leafWave = sin(jRate + transformed.x * 1.15 + transformed.z * 0.85);
        transformed.x += leafWave * (0.14 + uWindStrength * 0.18) * jMask;
        transformed.z += cos(jRate * 0.9 + transformed.z * 1.2) * (0.09 + uWindStrength * 0.14) * jMask;
        transformed.y += sin(jRate * 1.45 + transformed.x * 1.4) * (0.05 + uWindStrength * 0.07) * jMask;
        `
      );
  };
  const seaStackMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.rockMap,
    normalMap: textures.terrainCliffNormal,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughness: 0.92,
  });
  applyRockDetailShader(seaStackMat, 'pirate-seastack-detail-v1');

  // Swaying pier mooring rope material + animated coastal surf foam material around piers/breakwaters
  const pierRopeMat = new THREE.MeshStandardMaterial({
    color: 0x9c7f57,
    roughness: 0.94,
    metalness: 0.02,
  });
  pierRopeMat.customProgramCacheKey = () => 'pirate-pier-rope-sway-v1';
  pierRopeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldWindUniforms.uTime;
    shader.uniforms.uWindStrength = worldWindUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float ropePin = sin(clamp(transformed.z / 5.4, 0.0, 1.0) * 3.14159265);
        float rTime = uTime * (2.6 + uWindStrength * 2.4);
        transformed.x += sin(rTime + transformed.z * 0.4) * (0.05 + uWindStrength * 0.09) * ropePin;
        transformed.y += cos(rTime * 1.3) * 0.02 * ropePin;
        `
      );
  };

  const pierFoamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: worldWindUniforms.uTime,
      uWindStrength: worldWindUniforms.uWindStrength,
      uNightFactor: worldWindUniforms.uNightFactor,
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWindStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float swell = sin(wp.x * 0.16 - uTime * 2.0) * 0.11 + cos(wp.z * 0.18 - uTime * 1.6) * 0.09;
        wp.y += (0.06 + max(-0.04, swell)) * (1.0 + uWindStrength * 0.35);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWindStrength;
      uniform float uNightFactor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float fHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 41.2);
        return fract(p.x * p.y);
      }
      float fNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      void main() {
        // Rounded box SDF inside [0..1] quad so surf hugs pier & pilings smoothly
        vec2 d = abs(vUv - 0.5) * 2.0;
        float outerDist = length(max(d - vec2(0.46, 0.58), 0.0));
        float ring = smoothstep(0.02, 0.14, outerDist) * (1.0 - smoothstep(0.18, 0.48, outerDist));
        float surfPulse = 0.5 + 0.5 * sin(outerDist * 22.0 - uTime * (2.6 + uWindStrength * 0.9) + vWorldPos.x * 0.25);
        float n1 = fNoise(vWorldPos.xz * 1.15 - vec2(uTime * 0.28, uTime * 0.18));
        float n2 = fNoise(vWorldPos.xz * 2.85 + vec2(uTime * 0.35, -uTime * 0.24));
        float lacy = smoothstep(0.32, 0.78, n1 * 0.6 + n2 * 0.4);
        float alpha = ring * (0.34 + surfPulse * 0.66) * lacy * 0.78;
        if (alpha < 0.02) discard;
        vec3 foamLit = mix(vec3(0.95, 0.985, 1.0), vec3(0.30, 0.42, 0.56), uNightFactor);
        gl_FragColor = vec4(foamLit, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const copperDomeMat = new THREE.MeshStandardMaterial({
    color: 0x3b8473,
    roughness: 0.42,
    metalness: 0.45,
  });
  const boatHullMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c22,
    map: textures.woodDeckMap,
    roughness: 0.86,
  });
  const boatSailMat = new THREE.MeshStandardMaterial({
    color: 0xe6dac1,
    roughness: 0.82,
  });

  // Animated prop registries updated each frame in updateWind()
  const windmillHubs: THREE.Object3D[] = [];
  const mooredBoats: { group: THREE.Group; baseY: number; phase: number }[] = [];

  // Shared fort & bastion citadel geometries
  const fortBaseGeo = new THREE.CylinderGeometry(3.2, 3.8, 5.8, 8);
  const fortTowerGeo = new THREE.CylinderGeometry(1.5, 2.1, 8.2, 8);
  const fortLanternGeo = new THREE.CylinderGeometry(1.05, 1.05, 1.5, 8);
  const fortRoofGeo = new THREE.ConeGeometry(1.85, 2.0, 8);

  const citadelWallGeo = new THREE.BoxGeometry(16, 4.4, 1.9);
  const citadelCornerGeo = new THREE.CylinderGeometry(2.3, 2.6, 6.2, 8);
  const citadelMerlonGeo = new THREE.BoxGeometry(1.4, 1.1, 0.9);
  const citadelKeepGeo = new THREE.BoxGeometry(6.8, 7.6, 6.8);
  const flagPoleGeo = new THREE.CylinderGeometry(0.08, 0.1, 5.5, 5);
  const flagBannerGeo = new THREE.PlaneGeometry(2.8, 1.35, 10, 2);

  // Shared colonial city instanced geometries (plinth foundation + detailed facade + balcony + iron rail + pitched roof + ridge + chimney)
  const houseBaseGeo = new THREE.BoxGeometry(1.12, 2.5, 1.12);
  houseBaseGeo.translate(0, -1.15, 0);
  const houseBodyGeo = new THREE.BoxGeometry(1, 1, 1);
  houseBodyGeo.translate(0, 0.5, 0);
  const houseBalconyGeo = new THREE.BoxGeometry(1.18, 0.14, 1.24);
  const houseRailingGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const barThick = 0.045;
    const h = 0.30;
    const hx = 0.59;
    const hz = 0.62;
    // Top & mid rails along all 4 sides (open center so facade windows stay crisp & visible!)
    for (const ry of [0.14, -0.02]) {
      const f = new THREE.BoxGeometry(hx * 2, barThick, barThick);
      f.translate(0, ry, hz);
      const b = new THREE.BoxGeometry(hx * 2, barThick, barThick);
      b.translate(0, ry, -hz);
      const l = new THREE.BoxGeometry(barThick, barThick, hz * 2);
      l.translate(-hx, ry, 0);
      const r = new THREE.BoxGeometry(barThick, barThick, hz * 2);
      r.translate(hx, ry, 0);
      parts.push(f, b, l, r);
    }
    // 4 corner posts + center balusters on front & back
    for (const px of [-hx, 0, hx]) {
      for (const pz of [-hz, hz]) {
        const post = new THREE.BoxGeometry(barThick * 1.15, h, barThick * 1.15);
        post.translate(px, 0, pz);
        parts.push(post);
      }
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged || new THREE.BoxGeometry(1.2, 0.08, 1.24);
  })();
  const houseRoofGeo = createPitchedRoofGeo();
  const houseRidgeGeo = new THREE.BoxGeometry(0.16, 0.16, 1.24);
  const houseChimneyGeo = new THREE.BoxGeometry(0.32, 0.72, 0.32);
  const houseWinGeo = new THREE.BoxGeometry(1.04, 0.24, 0.26);
  const awningGeo = new THREE.BoxGeometry(2.6, 0.14, 2.1);

  // Cathedral / twin-tower baroque church, governor palace & bastion architectural details
  const terraceGeo = new THREE.BoxGeometry(14.5, 1.6, 12.2);
  const churchNaveGeo = new THREE.BoxGeometry(5.2, 5.0, 9.2);
  const churchAisleGeo = new THREE.BoxGeometry(2.0, 3.2, 7.6);
  const churchButtressGeo = new THREE.BoxGeometry(0.75, 4.2, 0.9);
  const churchTowerGeo = new THREE.BoxGeometry(2.5, 11.4, 2.5);
  const churchCorniceGeo = new THREE.BoxGeometry(2.95, 0.48, 2.95);
  const churchSpireGeo = new THREE.ConeGeometry(1.72, 4.0, 4);
  churchSpireGeo.rotateY(Math.PI / 4);
  const domeDrumGeo = new THREE.CylinderGeometry(2.05, 2.2, 1.9, 10);
  const roseWindowGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.24, 14);
  roseWindowGeo.rotateX(Math.PI / 2);
  const bellGlowGeo = new THREE.BoxGeometry(1.05, 2.0, 2.68);
  const crossVGeo = new THREE.BoxGeometry(0.22, 1.9, 0.22);
  const crossHGeo = new THREE.BoxGeometry(1.15, 0.22, 0.22);

  const palaceBodyGeo = new THREE.BoxGeometry(12.2, 5.6, 6.4);
  const palaceWingGeo = new THREE.BoxGeometry(4.0, 4.6, 7.8);
  const palaceDomeGeo = new THREE.SphereGeometry(2.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const columnGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.1, 8);
  const porticoRoofGeo = new THREE.ConeGeometry(3.2, 1.4, 4);
  porticoRoofGeo.rotateY(Math.PI / 4);
  porticoRoofGeo.scale(1.15, 1.0, 0.65);

  const citadelCannonGeo = new THREE.CylinderGeometry(0.14, 0.22, 2.2, 7);
  citadelCannonGeo.rotateX(Math.PI / 2);
  const garitaBodyGeo = new THREE.CylinderGeometry(0.62, 0.56, 1.5, 8);
  const garitaRoofGeo = new THREE.ConeGeometry(0.76, 1.05, 8);
  const gateArchGeo = new THREE.BoxGeometry(2.8, 3.0, 2.35);

  const millTowerGeo = new THREE.CylinderGeometry(1.15, 1.88, 7.2, 10);
  const millGalleryGeo = new THREE.CylinderGeometry(1.65, 1.55, 0.36, 10);
  const millCapGeo = new THREE.ConeGeometry(1.42, 1.55, 10);
  const millBladeGeo = new THREE.BoxGeometry(0.24, 7.2, 0.14);
  const millSailCanvasGeo = new THREE.PlaneGeometry(0.95, 2.8);

  // Shared harbor warehouse & crane & cargo prop geometries
  const warehouseBodyGeo = new THREE.BoxGeometry(7.2, 3.6, 4.2);
  const warehouseRoofGeo = new THREE.ConeGeometry(4.4, 1.9, 4);
  warehouseRoofGeo.rotateY(Math.PI / 4);
  warehouseRoofGeo.scale(1.28, 1.0, 0.78);
  const warehouseDoorGeo = new THREE.BoxGeometry(1.75, 2.1, 0.2);
  const craneMastGeo = new THREE.CylinderGeometry(0.14, 0.2, 5.4, 6);
  const craneJibGeo = new THREE.BoxGeometry(0.18, 0.2, 4.8);
  const cargoCrateGeo = new THREE.BoxGeometry(0.95, 0.85, 0.95);
  const cargoBarrelGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.82, 7);
  const bollardGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.75, 7);
  const cannonballPileGeo = new THREE.SphereGeometry(0.34, 6, 5);
  const lhStripeGeo = new THREE.CylinderGeometry(1.28, 1.48, 1.3, 10);

  // Shared ancient Mayan/pirate temple ruin geometries
  const ruinStep1Geo = new THREE.BoxGeometry(10.5, 2.2, 10.5);
  const ruinStep2Geo = new THREE.BoxGeometry(7.2, 2.0, 7.2);
  const ruinTopGeo = new THREE.BoxGeometry(4.2, 2.4, 4.2);
  const ruinPillarGeo = new THREE.CylinderGeometry(0.45, 0.52, 4.8, 6);

  // Shared ice crystal spire & drifting sea ice floe geometries
  const iceSpireGeo = createGlacialIcebergGeo();
  const iceFloeGeo = new THREE.CylinderGeometry(3.4, 3.8, 0.9, 7);
  const iceFloeMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4fb,
    roughness: 0.42,
    metalness: 0.06,
  });

  // Shared wooden harbor pier + stone breakwater + lantern post geometries
  const dockDeckGeo = new THREE.BoxGeometry(3.8, 0.38, 14.5);
  const dockCrossGeo = new THREE.BoxGeometry(8.2, 0.36, 3.2);
  const dockPostGeo = new THREE.CylinderGeometry(0.22, 0.24, 3.8, 6);
  const breakwaterGeo = new THREE.BoxGeometry(3.6, 2.5, 16.0);
  const lanternPostGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5);
  const lanternBulbGeo = new THREE.BoxGeometry(0.42, 0.5, 0.42);
  const ropeGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.4, 4);
  const pierCatenaryRopeGeo = (() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.62, 0),
      new THREE.Vector3(0, 1.32, 1.35),
      new THREE.Vector3(0, 1.18, 2.7),
      new THREE.Vector3(0, 1.32, 4.05),
      new THREE.Vector3(0, 1.62, 5.4),
    ]);
    return new THREE.TubeGeometry(curve, 10, 0.045, 5, false);
  })();
  const pierBracketGeo = new THREE.BoxGeometry(0.44, 0.07, 0.07);
  pierBracketGeo.translate(0.22, 0, 0);
  const pierSmallLanternGeo = new THREE.BoxGeometry(0.24, 0.32, 0.24);
  const pierFoamQuadGeo = new THREE.PlaneGeometry(1, 1, 6, 12);
  pierFoamQuadGeo.rotateX(-Math.PI / 2);

  // Shared glowing volcanic caldera pool geometry
  const lavaPoolGeo = new THREE.CircleGeometry(4.6, 12);
  lavaPoolGeo.rotateX(-Math.PI / 2);

  // Shared harbor seawall promenade block
  const seawallGeo = new THREE.BoxGeometry(8.4, 3.1, 2.3);

  sharedGeometries.push(
    trunkGeo,
    crownGeo,
    bushGeo,
    rockGeoA,
    rockGeoB,
    jungleTrunkGeo,
    jungleCanopyGeo,
    seaStackGeo,
    fortBaseGeo,
    fortTowerGeo,
    fortLanternGeo,
    fortRoofGeo,
    citadelWallGeo,
    citadelCornerGeo,
    citadelMerlonGeo,
    citadelKeepGeo,
    citadelCannonGeo,
    garitaBodyGeo,
    garitaRoofGeo,
    gateArchGeo,
    flagPoleGeo,
    flagBannerGeo,
    houseBaseGeo,
    houseBodyGeo,
    houseBalconyGeo,
    houseRailingGeo,
    houseRoofGeo,
    houseRidgeGeo,
    houseChimneyGeo,
    houseWinGeo,
    awningGeo,
    terraceGeo,
    churchNaveGeo,
    churchAisleGeo,
    churchButtressGeo,
    churchTowerGeo,
    churchCorniceGeo,
    churchSpireGeo,
    domeDrumGeo,
    roseWindowGeo,
    bellGlowGeo,
    crossVGeo,
    crossHGeo,
    palaceBodyGeo,
    palaceWingGeo,
    palaceDomeGeo,
    columnGeo,
    porticoRoofGeo,
    millTowerGeo,
    millGalleryGeo,
    millCapGeo,
    millBladeGeo,
    millSailCanvasGeo,
    warehouseBodyGeo,
    warehouseRoofGeo,
    warehouseDoorGeo,
    craneMastGeo,
    craneJibGeo,
    cargoCrateGeo,
    cargoBarrelGeo,
    bollardGeo,
    cannonballPileGeo,
    lhStripeGeo,
    ruinStep1Geo,
    ruinStep2Geo,
    ruinTopGeo,
    ruinPillarGeo,
    iceSpireGeo,
    iceFloeGeo,
    dockDeckGeo,
    dockCrossGeo,
    dockPostGeo,
    breakwaterGeo,
    lanternPostGeo,
    lanternBulbGeo,
    ropeGeo,
    pierCatenaryRopeGeo,
    pierBracketGeo,
    pierSmallLanternGeo,
    pierFoamQuadGeo,
    lavaPoolGeo,
    seawallGeo
  );
  sharedMaterials.push(
    islandMat,
    stoneMat,
    plazaStoneMat,
    wallMat,
    houseWallMat,
    ruinStoneMat,
    roofMat,
    houseRoofMat,
    dockWoodMat,
    awningMat,
    goldMat,
    darkIronMat,
    lighthouseRedMat,
    windmillSailMat,
    flagCrimsonMat,
    iceCrystalMat,
    iceFloeMat,
    beaconMat,
    windowGlowMat,
    lavaMat,
    rockMat,
    trunkMat,
    crownMat,
    jungleTrunkMat,
    jungleCanopyMat,
    seaStackMat,
    pierRopeMat,
    pierFoamMat,
    copperDomeMat,
    boatHullMat,
    boatSailMat
  );
  beaconMats.push(beaconMat, windowGlowMat, houseWallMat, lavaMat);

  /** Builds a complete realistic colonial harbor complex (multi-pier wharves, cranes, cargo, stone seawall, moored boats, lighthouse). */
  const buildHarborComplex = (
    parent: THREE.Group,
    worldX: number,
    worldZ: number,
    harborAngle: number,
    citySize: CitySize,
    isContinentPort: boolean
  ): void => {
    const hGroup = new THREE.Group();
    const isGrand = isContinentPort || citySize === 'capital';
    const isTown = citySize === 'town';

    const addPier = (offsetX: number, lengthScale: number, hasCrane: boolean, hasCrossHead: boolean): void => {
      const pier = new THREE.Group();
      const deck = new THREE.Mesh(dockDeckGeo, dockWoodMat);
      deck.scale.set(isGrand ? 1.1 : 1.0, 1.0, lengthScale);
      deck.position.set(0, 1.15, (lengthScale * 14.5) * 0.5 - 3.2);
      pier.add(deck);

      if (hasCrossHead) {
        const cross = new THREE.Mesh(dockCrossGeo, dockWoodMat);
        cross.position.set(0, 1.16, lengthScale * 14.5 - 4.0);
        pier.add(cross);
      }

      const zEnd = lengthScale * 14.5 - 3.8;
      [-1.55, 1.55].forEach((px, sideIdx) => {
        let postIdx = 0;
        for (let z = -2.2; z <= zEnd + 0.1; z += 5.4) {
          const post = new THREE.Mesh(dockPostGeo, dockWoodMat);
          post.position.set(px, 0.25, z);
          pier.add(post);

          // Swaying mooring rope draped between consecutive pier pilings
          if (z + 5.4 <= zEnd + 0.1) {
            const sagRope = new THREE.Mesh(pierCatenaryRopeGeo, pierRopeMat);
            sagRope.position.set(px, 0, z);
            pier.add(sagRope);
          }

          // Warm hanging pier post lantern on alternating pilings
          if (postIdx % 2 === 1 && z < zEnd - 1.2) {
            const armDir = sideIdx === 0 ? -1 : 1;
            const brk = new THREE.Mesh(pierBracketGeo, darkIronMat);
            brk.position.set(px, 2.02, z);
            if (armDir < 0) brk.rotation.y = Math.PI;
            const pLant = new THREE.Mesh(pierSmallLanternGeo, beaconMat);
            pLant.position.set(px + armDir * 0.42, 1.82, z);
            pier.add(brk, pLant);
          }
          postIdx++;
        }
      });

      // Dynamic animated surf & white foam hugging the wooden pier and pilings
      const pFoam = new THREE.Mesh(pierFoamQuadGeo, pierFoamMat);
      pFoam.scale.set(hasCrossHead ? 11.4 : 7.6, 1.0, lengthScale * 14.5 + 3.2);
      pFoam.position.set(0, 0.18, (lengthScale * 14.5) * 0.5 - 2.6);
      pier.add(pFoam);

      // Glowing pier beacon lantern at tip
      const lp = new THREE.Mesh(lanternPostGeo, dockWoodMat);
      lp.position.set(1.55, 2.75, zEnd);
      const lb = new THREE.Mesh(lanternBulbGeo, beaconMat);
      lb.position.set(1.55, 4.35, zEnd);
      pier.add(lp, lb);

      // Stacked cargo crates & barrels near mid-pier
      const c1 = new THREE.Mesh(cargoCrateGeo, dockWoodMat);
      c1.position.set(-0.95, 1.75, 2.2);
      c1.rotation.y = 0.35;
      const c2 = new THREE.Mesh(cargoCrateGeo, dockWoodMat);
      c2.scale.setScalar(0.78);
      c2.position.set(-0.2, 1.65, 1.9);
      const b1 = new THREE.Mesh(cargoBarrelGeo, roofMat);
      b1.position.set(0.95, 1.75, 4.6);
      const b2 = new THREE.Mesh(cargoBarrelGeo, dockWoodMat);
      b2.position.set(1.05, 1.75, 3.8);
      pier.add(c1, c2, b1, b2);

      // Wooden harbor cargo crane with hanging crate on major piers
      if (hasCrane) {
        const crane = new THREE.Group();
        const mast = new THREE.Mesh(craneMastGeo, dockWoodMat);
        mast.position.y = 2.6;
        const jib = new THREE.Mesh(craneJibGeo, dockWoodMat);
        jib.position.set(0, 4.9, 1.6);
        jib.rotation.x = -0.35;
        const rope = new THREE.Mesh(ropeGeo, stoneMat);
        rope.position.set(0, 4.2, 3.5);
        const slingCrate = new THREE.Mesh(cargoCrateGeo, dockWoodMat);
        slingCrate.position.set(0, 2.8, 3.5);
        crane.add(mast, jib, rope, slingCrate);
        crane.position.set(-1.1, 1.25, zEnd - 2.6);
        crane.rotation.y = 0.4;
        pier.add(crane);
      }

      pier.position.x = offsetX;
      hGroup.add(pier);
    };

    if (isGrand) {
      addPier(0, 1.55, true, true);
      addPier(-11.5, 1.05, true, false);
      addPier(11.5, 1.12, false, false);
    } else if (isTown) {
      addPier(-4.6, 1.2, true, true);
      addPier(6.4, 0.9, false, false);
    } else {
      addPier(0, 0.92, false, false);
    }

    // Waterfront stone quay promenade, mooring bollards, wrought-iron lamps & arched warehouses
    if (isGrand || isTown) {
      const quaySpan = isGrand ? 3 : 2;
      for (let q = -quaySpan; q <= quaySpan; q++) {
        const wall = new THREE.Mesh(seawallGeo, stoneMat);
        wall.position.set(q * 8.2, 1.15, -3.5);
        wall.castShadow = !isLowSpec;
        wall.receiveShadow = true;
        hGroup.add(wall);

        const bollard = new THREE.Mesh(bollardGeo, darkIronMat);
        bollard.position.set(q * 8.2 - 2.6, 2.95, -2.7);
        hGroup.add(bollard);

        if (q % 2 === 0) {
          const hlp = new THREE.Mesh(lanternPostGeo, darkIronMat);
          hlp.position.set(q * 8.2 + 2.8, 4.15, -2.8);
          const hlb = new THREE.Mesh(lanternBulbGeo, beaconMat);
          hlb.position.set(q * 8.2 + 2.8, 5.75, -2.8);
          hGroup.add(hlp, hlb);
        }
      }
      const whCount = isGrand ? 2 : 1;
      for (let w = 0; w < whCount; w++) {
        const wx = whCount === 2 ? (w === 0 ? -9.5 : 9.5) : 7.5;
        const wh = new THREE.Mesh(warehouseBodyGeo, wallMat);
        wh.position.set(wx, 3.05, -7.8);
        wh.castShadow = !isLowSpec;
        wh.receiveShadow = true;
        const wDoor = new THREE.Mesh(warehouseDoorGeo, dockWoodMat);
        wDoor.position.set(wx, 2.35, -5.65);
        const wr = new THREE.Mesh(warehouseRoofGeo, roofMat);
        wr.position.set(wx, 5.75, -7.8);
        wr.castShadow = !isLowSpec;
        const wRidge = new THREE.Mesh(houseRidgeGeo, roofMat);
        wRidge.scale.set(1.2, 1.1, 5.4);
        wRidge.position.set(wx, 6.62, -7.8);
        wRidge.rotation.y = Math.PI / 2;
        const cb1 = new THREE.Mesh(cannonballPileGeo, darkIronMat);
        cb1.position.set(wx + 2.2, 2.75, -5.4);
        hGroup.add(wh, wDoor, wr, wRidge, cb1);
      }
    }

    // Stone breakwater mole + iconic red-and-cream banded entrance lighthouse on grand harbors
    if (isGrand) {
      const bw = new THREE.Mesh(breakwaterGeo, stoneMat);
      bw.position.set(-19.5, 0.85, 5.5);
      bw.rotation.y = 0.25;
      bw.receiveShadow = true;
      const bwFoam = new THREE.Mesh(pierFoamQuadGeo, pierFoamMat);
      bwFoam.scale.set(7.6, 1.0, 20.0);
      bwFoam.position.set(-19.5, 0.18, 5.5);
      bwFoam.rotation.y = 0.25;
      hGroup.add(bw, bwFoam);

      const lhBase = new THREE.Mesh(fortBaseGeo, stoneMat);
      lhBase.scale.set(0.68, 0.58, 0.68);
      lhBase.position.set(-20.8, 2.2, 12.2);
      const lhTower = new THREE.Mesh(fortTowerGeo, plazaStoneMat);
      lhTower.scale.set(0.72, 0.92, 0.72);
      lhTower.position.set(-20.8, 6.7, 12.2);
      const lhBand1 = new THREE.Mesh(lhStripeGeo, lighthouseRedMat);
      lhBand1.scale.set(0.78, 1.0, 0.78);
      lhBand1.position.set(-20.8, 5.4, 12.2);
      const lhBand2 = new THREE.Mesh(lhStripeGeo, lighthouseRedMat);
      lhBand2.scale.set(0.72, 1.0, 0.72);
      lhBand2.position.set(-20.8, 8.2, 12.2);
      const lhGallery = new THREE.Mesh(millGalleryGeo, darkIronMat);
      lhGallery.scale.set(0.84, 1.0, 0.84);
      lhGallery.position.set(-20.8, 10.35, 12.2);
      const lhLamp = new THREE.Mesh(fortLanternGeo, beaconMat);
      lhLamp.scale.set(0.82, 0.82, 0.82);
      lhLamp.position.set(-20.8, 11.2, 12.2);
      const lhRoof = new THREE.Mesh(fortRoofGeo, copperDomeMat);
      lhRoof.scale.set(0.82, 0.82, 0.82);
      lhRoof.position.set(-20.8, 12.6, 12.2);
      hGroup.add(lhBase, lhTower, lhBand1, lhBand2, lhGallery, lhLamp, lhRoof);
    }

    // Moored coastal merchant boats gently bobbing beside the piers
    const boatCount = isGrand ? 3 : isTown ? 2 : 1;
    for (let b = 0; b < boatCount; b++) {
      const boat = createMooredBoatMesh(boatHullMat, dockWoodMat, boatSailMat);
      const bx = b === 0 ? 4.4 : b === 1 ? -6.2 : 15.8;
      const bz = b === 0 ? 10.5 : b === 1 ? 8.2 : 6.8;
      boat.position.set(bx, 0.08, bz);
      boat.rotation.y = b === 1 ? 0.22 : -0.14;
      hGroup.add(boat);
      mooredBoats.push({ group: boat, baseY: 0.08, phase: worldX * 0.05 + b * 1.9 });
    }

    hGroup.position.set(worldX, 0, worldZ);
    hGroup.rotation.y = harborAngle;
    parent.add(hGroup);
  };

  /** Builds a grand baroque twin-tower cathedral landmark with plaza terrace, buttresses, rose window & dome drum. */
  const buildCathedralLandmark = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rotY: number,
    scale = 1.0
  ): void => {
    const church = new THREE.Group();
    const terrace = new THREE.Mesh(terraceGeo, plazaStoneMat);
    terrace.scale.set(0.82, 1.0, 1.05);
    terrace.position.set(0, -0.45, 0.4);
    terrace.receiveShadow = true;

    const nave = new THREE.Mesh(churchNaveGeo, wallMat);
    nave.position.y = 2.5;
    nave.castShadow = !isLowSpec;
    nave.receiveShadow = true;
    const aisleL = new THREE.Mesh(churchAisleGeo, wallMat);
    aisleL.position.set(-3.3, 1.6, -0.4);
    const aisleR = new THREE.Mesh(churchAisleGeo, wallMat);
    aisleR.position.set(3.3, 1.6, -0.4);

    // Side buttresses for authentic stone baroque relief
    [-2.8, 0, 2.8].forEach((bz) => {
      const bl = new THREE.Mesh(churchButtressGeo, plazaStoneMat);
      bl.position.set(-4.1, 2.1, bz - 0.6);
      const br = new THREE.Mesh(churchButtressGeo, plazaStoneMat);
      br.position.set(4.1, 2.1, bz - 0.6);
      church.add(bl, br);
    });

    const naveRoof = new THREE.Mesh(houseRoofGeo, roofMat);
    naveRoof.scale.set(6.4, 2.45, 11.4);
    naveRoof.position.y = 5.0;
    const naveRidge = new THREE.Mesh(houseRidgeGeo, goldMat);
    naveRidge.scale.set(1.2, 1.2, 8.2);
    naveRidge.position.y = 7.45;

    const rose = new THREE.Mesh(roseWindowGeo, goldMat);
    rose.position.set(0, 3.6, 4.65);
    const portal = new THREE.Mesh(warehouseDoorGeo, dockWoodMat);
    portal.scale.set(1.3, 1.2, 1.0);
    portal.position.set(0, 1.35, 4.65);

    const drum = new THREE.Mesh(domeDrumGeo, plazaStoneMat);
    drum.position.set(0, 5.9, -1.8);
    const dome = new THREE.Mesh(palaceDomeGeo, copperDomeMat);
    dome.position.set(0, 6.7, -1.8);
    const domeFinial = new THREE.Mesh(crossVGeo, goldMat);
    domeFinial.scale.setScalar(0.85);
    domeFinial.position.set(0, 9.5, -1.8);
    church.add(terrace, nave, aisleL, aisleR, naveRoof, naveRidge, rose, portal, drum, dome, domeFinial);

    [-2.6, 2.6].forEach((tx) => {
      const tower = new THREE.Mesh(churchTowerGeo, wallMat);
      tower.position.set(tx, 5.7, 3.8);
      tower.castShadow = !isLowSpec;
      const cornice1 = new THREE.Mesh(churchCorniceGeo, plazaStoneMat);
      cornice1.position.set(tx, 5.9, 3.8);
      const cornice2 = new THREE.Mesh(churchCorniceGeo, plazaStoneMat);
      cornice2.position.set(tx, 10.6, 3.8);
      const bellWin = new THREE.Mesh(bellGlowGeo, windowGlowMat);
      bellWin.position.set(tx, 8.8, 3.8);
      const spire = new THREE.Mesh(churchSpireGeo, copperDomeMat);
      spire.position.set(tx, 13.4, 3.8);
      const crossV = new THREE.Mesh(crossVGeo, goldMat);
      crossV.position.set(tx, 15.9, 3.8);
      const crossH = new THREE.Mesh(crossHGeo, goldMat);
      crossH.position.set(tx, 16.25, 3.8);
      church.add(tower, cornice1, cornice2, bellWin, spire, crossV, crossH);
    });

    church.position.set(x, y, z);
    church.rotation.y = rotY;
    church.scale.setScalar(scale);
    parent.add(church);
  };

  /** Builds a grand Governor's Palace / Colonial Town Hall with arcaded colonnade, stepped plaza & copper dome. */
  const buildPalaceLandmark = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rotY: number
  ): void => {
    const palace = new THREE.Group();
    const terrace = new THREE.Mesh(terraceGeo, plazaStoneMat);
    terrace.scale.set(1.12, 1.0, 0.92);
    terrace.position.set(0, -0.45, 0.6);
    terrace.receiveShadow = true;

    const body = new THREE.Mesh(palaceBodyGeo, houseWallMat);
    body.position.y = 2.8;
    body.castShadow = !isLowSpec;
    body.receiveShadow = true;
    const wingL = new THREE.Mesh(palaceWingGeo, houseWallMat);
    wingL.position.set(-5.2, 2.3, 1.0);
    const wingR = new THREE.Mesh(palaceWingGeo, houseWallMat);
    wingR.position.set(5.2, 2.3, 1.0);

    // Front arcaded colonnade supporting upper veranda
    for (let c = -2; c <= 2; c++) {
      const col = new THREE.Mesh(columnGeo, plazaStoneMat);
      col.position.set(c * 1.45, 1.55, 3.65);
      palace.add(col);
    }
    const veranda = new THREE.Mesh(houseBalconyGeo, plazaStoneMat);
    veranda.scale.set(6.4, 1.35, 1.05);
    veranda.position.set(0, 3.1, 3.65);
    const verandaRail = new THREE.Mesh(houseRailingGeo, darkIronMat);
    verandaRail.scale.set(6.2, 0.72, 0.96);
    verandaRail.position.set(0, 3.45, 3.65);
    const porticoRoof = new THREE.Mesh(porticoRoofGeo, roofMat);
    porticoRoof.position.set(0, 6.2, 3.3);

    const roof = new THREE.Mesh(houseRoofGeo, roofMat);
    roof.scale.set(12.8, 1.9, 7.0);
    roof.position.y = 5.6;
    const drum = new THREE.Mesh(domeDrumGeo, plazaStoneMat);
    drum.position.set(0, 6.4, 0);
    const dome = new THREE.Mesh(palaceDomeGeo, copperDomeMat);
    dome.position.set(0, 7.2, 0);
    const finial = new THREE.Mesh(crossVGeo, goldMat);
    finial.position.set(0, 9.9, 0);
    const pole = new THREE.Mesh(flagPoleGeo, darkIronMat);
    pole.position.set(5.2, 7.3, 3.6);
    const flag = new THREE.Mesh(flagBannerGeo, flagCrimsonMat);
    flag.position.set(6.6, 9.2, 3.6);

    palace.add(terrace, body, wingL, wingR, veranda, verandaRail, porticoRoof, roof, drum, dome, finial, pole, flag);
    palace.position.set(x, y, z);
    palace.rotation.y = rotY;
    parent.add(palace);
  };

  /** Builds a richly fortified Spanish star bastion citadel (Castillo del Morro / Fort Charlotte / Fort Charles style) with merlons, garita turrets, cannons & striped lighthouse. */
  const buildBastionCitadel = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rotY: number,
    withLighthouse = true
  ): void => {
    const citGroup = new THREE.Group();
    const wallOffsets: [number, number, number][] = [
      [0, 0, 8],
      [0, 0, -8],
      [8, Math.PI / 2, 0],
      [-8, Math.PI / 2, 0],
    ];
    wallOffsets.forEach(([ox, ry, oz]) => {
      const w = new THREE.Mesh(citadelWallGeo, stoneMat);
      w.position.set(ox, 2.0, oz);
      w.rotation.y = ry;
      w.castShadow = !isLowSpec;
      w.receiveShadow = true;
      citGroup.add(w);

      // Crenellated stone merlons along top parapet
      for (let m = -6.0; m <= 6.0; m += 2.4) {
        const merlon = new THREE.Mesh(citadelMerlonGeo, plazaStoneMat);
        if (ry === 0) merlon.position.set(ox + m, 4.65, oz);
        else merlon.position.set(ox, 4.65, oz + m);
        merlon.rotation.y = ry;
        citGroup.add(merlon);
      }

      // Seaward protruding cast-iron cannons
      for (const cm of [-3.6, 0, 3.6]) {
        const cannon = new THREE.Mesh(citadelCannonGeo, darkIronMat);
        if (ry === 0) {
          cannon.position.set(ox + cm, 3.65, oz + (oz > 0 ? 1.1 : -1.1));
        } else {
          cannon.position.set(ox + (ox > 0 ? 1.1 : -1.1), 3.65, oz + cm);
          cannon.rotation.y = Math.PI / 2;
        }
        citGroup.add(cannon);
      }
    });

    // Arched fortress gatehouse on front seaward wall
    const gate = new THREE.Mesh(gateArchGeo, dockWoodMat);
    gate.position.set(0, 1.5, 8.05);
    citGroup.add(gate);

    // 4 corner bastion towers crowned with iconic Havana conical sentry garitas
    [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
    ].forEach(([cxp, czp]) => {
      const tower = new THREE.Mesh(citadelCornerGeo, stoneMat);
      tower.position.set(cxp, 2.9, czp);
      tower.castShadow = !isLowSpec;
      const collar = new THREE.Mesh(churchCorniceGeo, plazaStoneMat);
      collar.scale.set(1.65, 1.0, 1.65);
      collar.position.set(cxp, 6.05, czp);
      const gBody = new THREE.Mesh(garitaBodyGeo, plazaStoneMat);
      gBody.position.set(cxp * 1.12, 6.85, czp * 1.12);
      const gRoof = new THREE.Mesh(garitaRoofGeo, copperDomeMat);
      gRoof.position.set(cxp * 1.12, 8.05, czp * 1.12);
      citGroup.add(tower, collar, gBody, gRoof);
    });

    const keep = new THREE.Mesh(citadelKeepGeo, stoneMat);
    keep.position.set(0, 3.8, 0);
    keep.castShadow = !isLowSpec;
    const keepRoof = new THREE.Mesh(fortRoofGeo, roofMat);
    keepRoof.scale.set(2.4, 1.45, 2.4);
    keepRoof.position.set(0, 8.8, 0);
    citGroup.add(keep, keepRoof);

    if (withLighthouse) {
      const lhShaft = new THREE.Mesh(fortTowerGeo, plazaStoneMat);
      lhShaft.scale.set(0.85, 1.15, 0.85);
      lhShaft.position.set(0, 10.6, 0);
      const lhBand = new THREE.Mesh(lhStripeGeo, lighthouseRedMat);
      lhBand.scale.set(0.95, 1.1, 0.95);
      lhBand.position.set(0, 12.2, 0);
      const lantern = new THREE.Mesh(fortLanternGeo, beaconMat);
      lantern.position.set(0, 15.8, 0);
      const lhCap = new THREE.Mesh(fortRoofGeo, copperDomeMat);
      lhCap.scale.set(0.95, 0.95, 0.95);
      lhCap.position.set(0, 17.3, 0);
      citGroup.add(lhShaft, lhBand, lantern, lhCap);
    } else {
      const lantern = new THREE.Mesh(fortLanternGeo, beaconMat);
      lantern.position.set(0, 10.6, 0);
      citGroup.add(lantern);
    }

    const pole = new THREE.Mesh(flagPoleGeo, darkIronMat);
    pole.position.set(6.5, 8.5, 6.5);
    const flag = new THREE.Mesh(flagBannerGeo, flagCrimsonMat);
    flag.position.set(7.9, 10.4, 6.5);
    citGroup.add(pole, flag);

    citGroup.position.set(x, y, z);
    citGroup.rotation.y = rotY;
    parent.add(citGroup);
  };

  /** Builds a detailed coastal windmill with stone gallery collar & canvas-framed lattice sails. */
  const buildWindmillLandmark = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    rotY: number
  ): void => {
    const mill = new THREE.Group();
    const mTower = new THREE.Mesh(millTowerGeo, wallMat);
    mTower.position.y = 3.6;
    mTower.castShadow = !isLowSpec;
    const mCollar = new THREE.Mesh(millGalleryGeo, dockWoodMat);
    mCollar.position.y = 6.95;
    const mCap = new THREE.Mesh(millCapGeo, roofMat);
    mCap.position.y = 7.9;
    const hub = new THREE.Group();
    hub.position.set(0, 6.2, 1.5);
    for (let b = 0; b < 4; b++) {
      const arm = new THREE.Group();
      const spar = new THREE.Mesh(millBladeGeo, dockWoodMat);
      spar.scale.set(1, 0.56, 1);
      spar.position.y = 2.0;
      const sail = new THREE.Mesh(millSailCanvasGeo, windmillSailMat);
      sail.position.set(0.45, 2.3, 0.08);
      arm.add(spar, sail);
      arm.rotation.z = (b * Math.PI) / 2;
      hub.add(arm);
    }
    mill.add(mTower, mCollar, mCap, hub);
    windmillHubs.push(hub);

    mill.position.set(x, y, z);
    mill.rotation.y = rotY;
    parent.add(mill);
  };

  const WALL_PALETTE = [0xf2e6d0, 0xe8c488, 0xe0b494, 0xd4e2dc, 0xebd9c5, 0xd99b7b, 0xebe1cc];
  const ROOF_PALETTE = [0x9e3b24, 0x852d1a, 0xb04e28, 0x61443a, 0x7c3322];
  const AWNING_PALETTE = [0xb91c1c, 0xd97706, 0x0e7490, 0x15803d];

  /** Authentic regional colonial color palettes for Havana, Kingston, Nassau & Grand Bahama. */
  const getCityPalette = (name: string): { walls: number[]; roofs: number[]; awnings: number[] } => {
    const low = name.toLowerCase();
    if (low.includes('havana') || low.includes('küba')) {
      return {
        walls: [0xeeb96b, 0xe3956a, 0xf2dfc4, 0xd8a16b, 0xd98468, 0xebd0a3],
        roofs: [0x9e3820, 0xb24a26, 0x8a2d1b, 0xa84122],
        awnings: [0xb91c1c, 0xd97706, 0x991b1b],
      };
    }
    if (low.includes('nassau')) {
      return {
        walls: [0xf4b6b8, 0xaee0d4, 0xf7e39c, 0xf7ece0, 0xa6d2e8, 0xeec4a8],
        roofs: [0x595e68, 0x7a4d3a, 0x4b5563, 0x8f402d],
        awnings: [0x0e7490, 0xb91c1c, 0x0f766e],
      };
    }
    if (low.includes('kingston')) {
      return {
        walls: [0xe8c78a, 0xf0e5d1, 0xcf8e61, 0xebd4ae, 0xdc9f72, 0xe6dac5],
        roofs: [0x5b3b30, 0x4e423d, 0x783824, 0x6b4735],
        awnings: [0x1e40af, 0xb45309, 0x15803d],
      };
    }
    if (low.includes('bahama')) {
      return {
        walls: [0xf2f0e8, 0xb8e6df, 0xf4dfad, 0xc6e4f2, 0xf5d2c6, 0xe9f2ee],
        roofs: [0x4c6270, 0x9b543c, 0x5c6e73, 0x874534],
        awnings: [0x0284c7, 0x0d9488, 0xd97706],
      };
    }
    return { walls: WALL_PALETTE, roofs: ROOF_PALETTE, awnings: AWNING_PALETTE };
  };

  const segs = isLowSpec ? 44 : 68;
  const buildChunkFromSpecs = (specs: IslandSpec[]): SectorChunk => {
    const chunkGroup = new THREE.Group();
    const chunkIslands: IslandCollider[] = [];
    const chunkGeos: THREE.BufferGeometry[] = [];
    const palmTransforms: { pos: THREE.Vector3; scale: number; rot: number; tilt: number }[] = [];
    const bushTransforms: { pos: THREE.Vector3; scale: number; rot: number }[] = [];
    const jungleTransforms: { pos: THREE.Vector3; scale: number; rot: number }[] = [];
    const seaStackTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number }[] = [];
    const rockTransformsA: { pos: THREE.Vector3; scale: THREE.Vector3; rotX: number; rotY: number; rotZ: number; color: number }[] = [];
    const rockTransformsB: { pos: THREE.Vector3; scale: THREE.Vector3; rotX: number; rotY: number; rotZ: number; color: number }[] = [];
    const iceTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number }[] = [];

    const houseTransforms: {
      pos: THREE.Vector3;
      scale: THREE.Vector3;
      rot: number;
      wallColor: number;
      roofColor: number;
      hasGlow: boolean;
      hasBalcony: boolean;
    }[] = [];
    const awningTransforms: { pos: THREE.Vector3; rot: number; color: number }[] = [];

    specs.forEach((spec, idx) => {
      const geo = createSculptedIslandMesh(spec.radius, spec.peak, spec.seed, segs, spec.biome);
      chunkGeos.push(geo);
      const mesh = new THREE.Mesh(geo, islandMat);
      mesh.position.set(spec.x, 0, spec.z);
      mesh.receiveShadow = true;
      mesh.castShadow = !isLowSpec;
      chunkGroup.add(mesh);

      chunkIslands.push({
        name: spec.name,
        x: spec.x,
        z: spec.z,
        radius: spec.radius * 0.92,
        biome: spec.biome,
        hasCity: spec.citySize !== 'none',
        citySize: spec.citySize,
        hasDock: spec.hasDock,
        kind: 'island',
      });

      const harborAngle = spec.seed * 1.3;

      // Palms & lush coastal fern undergrowth (skipped on ice islands, sparse on volcanic/mesa)
      if (spec.biome !== 'ice') {
        const treeCount =
          spec.biome === 'volcanic' || spec.biome === 'mesa'
            ? isLowSpec
              ? 4
              : 6
            : spec.biome === 'city'
            ? isLowSpec
              ? 7
              : 12
            : spec.biome === 'lagoon'
            ? isLowSpec
              ? 12
              : 22
            : isLowSpec
            ? 10
            : 18;
        for (let t = 0; t < treeCount; t++) {
          const ang = (t / treeCount) * Math.PI * 2 + spec.seed * 0.55 + Math.sin(t * 1.7) * 0.14;
          const coastAzimuth = Math.sin(ang) * Math.sin(harborAngle) + Math.cos(ang) * Math.cos(harborAngle);
          // Keep harbor clearing open on city islands
          if (spec.citySize !== 'none' && coastAzimuth > 0.72) {
            continue;
          }
          const dist = spec.radius * (0.34 + ((t * 17) % 10) * 0.031);
          const lx = Math.sin(ang) * dist;
          const lz = Math.cos(ang) * dist;
          const { y } = sampleIslandHeight(lx, lz, spec.radius, spec.peak, spec.seed, spec.biome);
          if (y < 1.1) continue;

          // Palms lean naturally outward toward the sunny coastline
          const leanRot = Math.atan2(lz, lx) + ((t % 5) - 2) * 0.24;
          palmTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.18, spec.z + lz),
            scale: 0.78 + ((t * 13) % 10) * 0.048,
            rot: leanRot,
            tilt: 0.12 + ((t % 3) - 1) * 0.08,
          });

          // Tropical fern bush nestled beside palm clusters
          if (spec.biome !== 'volcanic' && (t % 2 === 0 || !isLowSpec)) {
            const bOff = 1.6 + (t % 3) * 0.45;
            const bx = lx + Math.cos(ang + 1.1) * bOff;
            const bz = lz + Math.sin(ang + 1.1) * bOff;
            const { y: by } = sampleIslandHeight(bx, bz, spec.radius, spec.peak, spec.seed, spec.biome);
            if (by > 1.05) {
              bushTransforms.push({
                pos: new THREE.Vector3(spec.x + bx, by - 0.12, spec.z + bz),
                scale: 0.75 + ((t * 7) % 5) * 0.14,
                rot: t * 1.35 + spec.seed,
              });
            }
          }
        }

        // Dense broad-leaf tropical jungle forest canopy blanketing island hillsides (AC Black Flag look)
        if (spec.biome !== 'volcanic' && spec.biome !== 'mesa') {
          const jCount =
            spec.biome === 'lagoon'
              ? isLowSpec ? 5 : 9
              : spec.biome === 'city'
              ? isLowSpec ? 6 : 11
              : isLowSpec ? 10 : 18;
          for (let j = 0; j < jCount; j++) {
            const ang = (j / jCount) * Math.PI * 2 + spec.seed * 0.8 + (j % 3) * 0.23;
            const az = Math.sin(ang) * Math.sin(harborAngle) + Math.cos(ang) * Math.cos(harborAngle);
            if (spec.citySize !== 'none' && az > 0.62) continue;
            const dist = spec.radius * (0.20 + ((j * 11) % 7) * 0.068);
            const jx = Math.sin(ang) * dist;
            const jz = Math.cos(ang) * dist;
            const { y: jy } = sampleIslandHeight(jx, jz, spec.radius, spec.peak, spec.seed, spec.biome);
            if (jy < 2.2 || jy > spec.peak * 0.72) continue;
            jungleTransforms.push({
              pos: new THREE.Vector3(spec.x + jx, jy - 0.35, spec.z + jz),
              scale: 0.78 + ((j * 7) % 6) * 0.14,
              rot: j * 1.1 + spec.seed,
            });
          }
        }
      }

      // Dramatic coastal sea stack rock spires rising from shallow surf outside harbor
      if (spec.biome !== 'lagoon' && (idx % 2 === 0 || spec.biome === 'volcanic' || spec.biome === 'ruins')) {
        const stackCount = isLowSpec ? 1 : 2;
        for (let st = 0; st < stackCount; st++) {
          const ang = harborAngle + Math.PI * (st === 0 ? 0.82 : -0.78) + spec.seed * 0.15;
          const dist = spec.radius * (1.06 + st * 0.09);
          seaStackTransforms.push({
            pos: new THREE.Vector3(spec.x + Math.sin(ang) * dist, -0.6, spec.z + Math.cos(ang) * dist),
            scale: new THREE.Vector3(
              0.85 + (st % 2) * 0.45,
              0.8 + ((idx + st) % 3) * 0.35,
              0.8 + ((idx + 1) % 2) * 0.4
            ),
            rot: ang,
          });
        }
      }

      // Clustered coastal boulder formations & hillside crag outcrops
      const rockBiomeTint =
        spec.biome === 'volcanic'
          ? 0x423d3b
          : spec.biome === 'mesa'
          ? 0xb56d49
          : spec.biome === 'ice'
          ? 0x8ea4b5
          : spec.biome === 'lagoon'
          ? 0xd6cdb8
          : 0xbcb6aa;
      const clusterCount =
        spec.biome === 'volcanic' || spec.biome === 'mesa' ? (isLowSpec ? 5 : 8) : isLowSpec ? 4 : 6;
      for (let r = 0; r < clusterCount; r++) {
        const ang = (r / clusterCount) * Math.PI * 2 + idx * 1.1 + spec.seed * 0.25;
        const harborClear =
          Math.sin(ang) * Math.sin(harborAngle) + Math.cos(ang) * Math.cos(harborAngle);
        if (spec.hasDock && harborClear > 0.86) {
          continue;
        }
        const radialFrac = r % 3 === 0 ? 0.68 : 0.93 + ((r * 7) % 5) * 0.035;
        const dist = spec.radius * radialFrac;
        const cxLocal = Math.sin(ang) * dist;
        const czLocal = Math.cos(ang) * dist;
        const { y: baseY } = sampleIslandHeight(cxLocal, czLocal, spec.radius, spec.peak, spec.seed, spec.biome);

        const mainScale = new THREE.Vector3(
          1.45 + (r % 3) * 0.65,
          1.15 + (r % 2) * 0.75,
          1.35 + ((r + 1) % 3) * 0.55
        );
        const targetList = r % 2 === 0 ? rockTransformsA : rockTransformsB;
        targetList.push({
          pos: new THREE.Vector3(spec.x + cxLocal, Math.max(-0.2, baseY - 0.35), spec.z + czLocal),
          scale: mainScale,
          rotX: ((r % 3) - 1) * 0.14,
          rotY: ang + r * 0.9,
          rotZ: (((r + 1) % 3) - 1) * 0.12,
          color: rockBiomeTint,
        });

        // Adjacent smaller scree boulders forming a natural rock cluster
        const subCount = isLowSpec ? 1 : 2;
        for (let sb = 0; sb < subCount; sb++) {
          const sbAng = ang + (sb === 0 ? 0.95 : -1.15);
          const sbDist = 2.1 + sb * 1.25;
          const sxLocal = cxLocal + Math.sin(sbAng) * sbDist;
          const szLocal = czLocal + Math.cos(sbAng) * sbDist;
          const { y: sy } = sampleIslandHeight(sxLocal, szLocal, spec.radius, spec.peak, spec.seed, spec.biome);
          const subList = (r + sb) % 2 === 0 ? rockTransformsB : rockTransformsA;
          subList.push({
            pos: new THREE.Vector3(spec.x + sxLocal, Math.max(-0.35, sy - 0.25), spec.z + szLocal),
            scale: new THREE.Vector3(
              0.68 + ((r + sb) % 3) * 0.32,
              0.52 + ((r + sb) % 2) * 0.35,
              0.72 + (sb % 2) * 0.28
            ),
            rotX: 0.18 * (sb + 1),
            rotY: sbAng * 1.7,
            rotZ: -0.15 * sb,
            color: rockBiomeTint,
          });
        }
      }

      // Glacial ice crystal spires & floating sea ice floes for ice islands
      if (spec.biome === 'ice') {
        const iceCount = isLowSpec ? 6 : 11;
        for (let ic = 0; ic < iceCount; ic++) {
          const ang = (ic / iceCount) * Math.PI * 2 + spec.seed * 0.4;
          const dist = spec.radius * (0.72 + ((ic * 11) % 5) * 0.075);
          const lx = Math.cos(ang) * dist;
          const lz = Math.sin(ang) * dist;
          const { y } = sampleIslandHeight(lx, lz, spec.radius, spec.peak, spec.seed, spec.biome);
          iceTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, Math.max(0.2, y - 0.5), spec.z + lz),
            scale: new THREE.Vector3(0.9 + (ic % 3) * 0.45, 0.8 + ((ic * 7) % 4) * 0.55, 0.9 + (ic % 3) * 0.45),
            rot: ang,
          });
        }
      }

      // Full 4-corner star bastion citadel on Fortress islands & major capital cities (Havana El Morro, Nassau Fort Charlotte, Kingston Fort Charles)
      if (spec.biome === 'fortress') {
        const { y: cy } = sampleIslandHeight(0, 0, spec.radius, spec.peak, spec.seed, spec.biome);
        buildBastionCitadel(chunkGroup, spec.x, Math.max(4.2, cy - 0.8), spec.z, spec.seed * 0.45, true);
      } else if (spec.hasFort && spec.citySize === 'capital') {
        const fAng = harborAngle - 0.72;
        const fx = Math.sin(fAng) * (spec.radius * 0.56);
        const fz = Math.cos(fAng) * (spec.radius * 0.56);
        const { y: fy } = sampleIslandHeight(fx, fz, spec.radius, spec.peak, spec.seed, spec.biome);
        buildBastionCitadel(chunkGroup, spec.x + fx, Math.max(3.2, fy - 0.75), spec.z + fz, fAng, true);
      } else if (spec.hasFort) {
        // Coastal lighthouse bastion fort
        const fx = spec.radius * 0.24;
        const fz = spec.radius * 0.20;
        const { y: fy } = sampleIslandHeight(fx, fz, spec.radius, spec.peak, spec.seed, spec.biome);
        const fortGroup = new THREE.Group();
        const base = new THREE.Mesh(fortBaseGeo, stoneMat);
        base.position.y = 2.9;
        const tower = new THREE.Mesh(fortTowerGeo, plazaStoneMat);
        tower.position.set(0, 7.6, 0);
        const band = new THREE.Mesh(lhStripeGeo, lighthouseRedMat);
        band.position.set(0, 8.2, 0);
        const lantern = new THREE.Mesh(fortLanternGeo, beaconMat);
        lantern.position.set(0, 12.1, 0);
        const roof = new THREE.Mesh(fortRoofGeo, copperDomeMat);
        roof.position.set(0, 13.7, 0);
        fortGroup.add(base, tower, band, lantern, roof);
        fortGroup.position.set(spec.x + fx, Math.max(2.0, fy - 0.6), spec.z + fz);
        chunkGroup.add(fortGroup);
      }

      // Colonial 3D Coastal City / Town / Village with authentic city palettes
      if (spec.citySize !== 'none') {
        const cityPal = getCityPalette(spec.name);
        const houseCount =
          spec.citySize === 'capital'
            ? isLowSpec
              ? 24
              : 44
            : spec.citySize === 'town'
            ? isLowSpec
              ? 13
              : 24
            : isLowSpec
            ? 6
            : 11;

        const spreadArc = spec.citySize === 'capital' ? 2.35 : spec.citySize === 'town' ? 1.75 : 1.18;
        for (let h = 0; h < houseCount; h++) {
          const frac = houseCount > 1 ? h / (houseCount - 1) - 0.5 : 0;
          const row = h % 3;
          const ang =
            harborAngle +
            frac * spreadArc +
            Math.sin(h * 2.1 + spec.seed) * 0.08;
          const dist = spec.radius * (0.36 + row * 0.145 + ((h * 7) % 5) * 0.014);
          const lx = Math.sin(ang) * dist;
          const lz = Math.cos(ang) * dist;
          const { y } = sampleIslandHeight(lx, lz, spec.radius, spec.peak, spec.seed, spec.biome);
          if (y < 1.15) continue;

          const w = 2.8 + ((h * 13) % 4) * 0.72;
          const d = 2.6 + ((h * 7) % 4) * 0.64;
          const tall =
            spec.citySize === 'capital' && row === 0
              ? 4.2 + (h % 3) * 1.15
              : 2.8 + ((h * 5) % 3) * 1.05;

          const wallColor = cityPal.walls[(h + Math.floor(spec.seed)) % cityPal.walls.length];
          const roofColor = cityPal.roofs[(h * 3 + Math.floor(spec.seed)) % cityPal.roofs.length];

          houseTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.48, spec.z + lz),
            scale: new THREE.Vector3(w, tall, d),
            rot: ang + ((h % 3) - 1) * 0.1,
            wallColor,
            roofColor,
            hasGlow: h % 2 === 0 || spec.citySize === 'capital',
            hasBalcony: tall > 3.0 && spec.citySize !== 'village',
          });

          // Market stall awnings along waterfront row
          if (row === 2 && h % 2 === 0 && spec.citySize !== 'village') {
            const ax = Math.sin(ang) * (dist + 2.8);
            const az = Math.cos(ang) * (dist + 2.8);
            const { y: ay } = sampleIslandHeight(ax, az, spec.radius, spec.peak, spec.seed, spec.biome);
            if (ay > 0.7) {
              awningTransforms.push({
                pos: new THREE.Vector3(spec.x + ax, ay + 1.45, spec.z + az),
                rot: ang,
                color: cityPal.awnings[(h + idx) % cityPal.awnings.length],
              });
            }
          }
        }

        // Harbor Seawall Quay blocks curving in front of town/capital
        if (spec.citySize === 'capital' || spec.citySize === 'town') {
          const wallCount = spec.citySize === 'capital' ? 6 : 3;
          for (let sw = 0; sw < wallCount; sw++) {
            const f = wallCount > 1 ? sw / (wallCount - 1) - 0.5 : 0;
            const ang = harborAngle + f * 1.02;
            const dist = spec.radius * 0.80;
            const lx = Math.sin(ang) * dist;
            const lz = Math.cos(ang) * dist;
            const wall = new THREE.Mesh(seawallGeo, stoneMat);
            wall.position.set(spec.x + lx, 1.15, spec.z + lz);
            wall.rotation.y = ang;
            wall.receiveShadow = true;
            chunkGroup.add(wall);
          }
        }

        // Twin-Tower Baroque Cathedral centerpiece for towns and capitals
        if (spec.citySize === 'capital' || spec.citySize === 'town') {
          const cDist = spec.radius * 0.32;
          const cxLocal = Math.sin(harborAngle) * cDist;
          const czLocal = Math.cos(harborAngle) * cDist;
          const { y: cy } = sampleIslandHeight(cxLocal, czLocal, spec.radius, spec.peak, spec.seed, spec.biome);
          buildCathedralLandmark(
            chunkGroup,
            spec.x + cxLocal,
            Math.max(2.2, cy - 0.5),
            spec.z + czLocal,
            harborAngle,
            spec.citySize === 'capital' ? 1.08 : 0.86
          );
        }

        // Governor's Palace on capital islands
        if (spec.citySize === 'capital') {
          const pAng = harborAngle + 0.68;
          const pDist = spec.radius * 0.42;
          const px = Math.sin(pAng) * pDist;
          const pz = Math.cos(pAng) * pDist;
          const { y: py } = sampleIslandHeight(px, pz, spec.radius, spec.peak, spec.seed, spec.biome);
          if (py > 1.4) {
            buildPalaceLandmark(chunkGroup, spec.x + px, py - 0.45, spec.z + pz, pAng);
          }
        }

        // Animated Coastal Windmill with canvas sails on capital islands
        if (spec.citySize === 'capital') {
          const mAng = harborAngle - 1.02;
          const mDist = spec.radius * 0.46;
          const mx = Math.sin(mAng) * mDist;
          const mz = Math.cos(mAng) * mDist;
          const { y: my } = sampleIslandHeight(mx, mz, spec.radius, spec.peak, spec.seed, spec.biome);
          buildWindmillLandmark(chunkGroup, spec.x + mx, Math.max(2.2, my - 0.5), spec.z + mz, mAng);
        }
      }

      // Ancient Mayan/pirate temple ruins
      if (spec.biome === 'ruins') {
        const { y: ry } = sampleIslandHeight(0, 0, spec.radius, spec.peak, spec.seed, spec.biome);
        const templeGroup = new THREE.Group();
        const s1 = new THREE.Mesh(ruinStep1Geo, ruinStoneMat);
        s1.position.y = 1.1;
        const s2 = new THREE.Mesh(ruinStep2Geo, ruinStoneMat);
        s2.position.y = 3.2;
        const s3 = new THREE.Mesh(ruinTopGeo, ruinStoneMat);
        s3.position.y = 5.4;
        templeGroup.add(s1, s2, s3);

        [
          [-3.2, -3.2],
          [3.2, -3.2],
          [-3.2, 3.2],
          [3.2, 3.2],
        ].forEach(([px, pz]) => {
          const pil = new THREE.Mesh(ruinPillarGeo, ruinStoneMat);
          pil.position.set(px, 3.4, pz);
          templeGroup.add(pil);
        });

        templeGroup.position.set(spec.x, Math.max(2.5, ry - 0.5), spec.z);
        templeGroup.rotation.y = spec.seed * 0.4;
        chunkGroup.add(templeGroup);
      }

      // Glowing volcanic caldera pool
      if (spec.biome === 'volcanic') {
        const lavaPool = new THREE.Mesh(lavaPoolGeo, lavaMat);
        lavaPool.position.set(spec.x, spec.peak * 0.62, spec.z);
        chunkGroup.add(lavaPool);
      }

      // Grand multi-pier colonial harbor complex (cranes, cargo, breakwater, moored boats, lighthouse)
      if (spec.hasDock) {
        const distDock = spec.radius * 0.90;
        buildHarborComplex(
          chunkGroup,
          spec.x + Math.sin(harborAngle) * distDock,
          spec.z + Math.cos(harborAngle) * distDock,
          harborAngle,
          spec.citySize,
          false
        );
      }
    });

    // Instanced multi-part colonial houses (plinth + shuttered PBR facade + balcony + wrought-iron rail + roof + ridge + chimney)
    if (houseTransforms.length > 0) {
      const bases = new THREE.InstancedMesh(houseBaseGeo, stoneMat, houseTransforms.length);
      const walls = new THREE.InstancedMesh(houseBodyGeo, houseWallMat, houseTransforms.length);
      const roofs = new THREE.InstancedMesh(houseRoofGeo, houseRoofMat, houseTransforms.length);
      const ridges = new THREE.InstancedMesh(houseRidgeGeo, roofMat, houseTransforms.length);
      const balcList = houseTransforms.filter((h) => h.hasBalcony);
      const chimneys = new THREE.InstancedMesh(houseChimneyGeo, stoneMat, Math.max(1, Math.floor(houseTransforms.length * 0.5)));
      const balconies =
        balcList.length > 0
          ? new THREE.InstancedMesh(houseBalconyGeo, dockWoodMat, balcList.length)
          : null;
      const railings =
        balcList.length > 0
          ? new THREE.InstancedMesh(houseRailingGeo, darkIronMat, balcList.length)
          : null;

      walls.castShadow = !isLowSpec;
      walls.receiveShadow = true;
      roofs.castShadow = !isLowSpec;
      roofs.receiveShadow = true;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let bIdx = 0;
      let cIdx = 0;

      houseTransforms.forEach((h, i) => {
        dummy.position.copy(h.pos);
        dummy.rotation.set(0, h.rot, 0);
        dummy.scale.set(h.scale.x, 1.0, h.scale.z);
        dummy.updateMatrix();
        bases.setMatrixAt(i, dummy.matrix);

        dummy.scale.copy(h.scale);
        dummy.updateMatrix();
        walls.setMatrixAt(i, dummy.matrix);
        tint.setHex(h.wallColor);
        walls.setColorAt(i, tint);

        const roofH = 1.42 + h.scale.y * 0.14;
        dummy.position.set(h.pos.x, h.pos.y + h.scale.y, h.pos.z);
        dummy.scale.set(h.scale.x * 1.2, roofH, h.scale.z * 1.2);
        dummy.updateMatrix();
        roofs.setMatrixAt(i, dummy.matrix);
        tint.setHex(h.roofColor);
        roofs.setColorAt(i, tint);

        dummy.position.set(h.pos.x, h.pos.y + h.scale.y + roofH * 0.96, h.pos.z);
        dummy.scale.set(1.0, 1.0, h.scale.z * 0.96);
        dummy.updateMatrix();
        ridges.setMatrixAt(i, dummy.matrix);

        if (i % 2 === 0 && cIdx < chimneys.count) {
          dummy.position.set(h.pos.x + h.scale.x * 0.24, h.pos.y + h.scale.y + roofH * 0.72, h.pos.z);
          dummy.scale.setScalar(1.0);
          dummy.updateMatrix();
          chimneys.setMatrixAt(cIdx++, dummy.matrix);
        }

        if (balconies && railings && h.hasBalcony) {
          dummy.position.set(h.pos.x, h.pos.y + h.scale.y * 0.52, h.pos.z);
          dummy.scale.set(h.scale.x, 1.0, h.scale.z);
          dummy.updateMatrix();
          balconies.setMatrixAt(bIdx, dummy.matrix);

          dummy.position.set(h.pos.x, h.pos.y + h.scale.y * 0.52 + 0.25, h.pos.z);
          dummy.scale.set(h.scale.x, 0.85, h.scale.z);
          dummy.updateMatrix();
          railings.setMatrixAt(bIdx, dummy.matrix);
          bIdx++;
        }
      });

      bases.instanceMatrix.needsUpdate = true;
      walls.instanceMatrix.needsUpdate = true;
      roofs.instanceMatrix.needsUpdate = true;
      ridges.instanceMatrix.needsUpdate = true;
      chimneys.count = cIdx;
      chimneys.instanceMatrix.needsUpdate = true;
      if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
      if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
      bases.computeBoundingSphere();
      walls.computeBoundingSphere();
      roofs.computeBoundingSphere();
      ridges.computeBoundingSphere();
      if (cIdx > 0) chimneys.computeBoundingSphere();
      chunkGroup.add(bases, walls, roofs, ridges);
      if (cIdx > 0) chunkGroup.add(chimneys);

      if (balconies && railings) {
        balconies.instanceMatrix.needsUpdate = true;
        railings.instanceMatrix.needsUpdate = true;
        balconies.computeBoundingSphere();
        railings.computeBoundingSphere();
        chunkGroup.add(balconies, railings);
      }
    }

    // Instanced dense hillside jungle canopy forest
    if (jungleTransforms.length > 0) {
      const jTrunks = new THREE.InstancedMesh(jungleTrunkGeo, jungleTrunkMat, jungleTransforms.length);
      const jCanopies = new THREE.InstancedMesh(jungleCanopyGeo, jungleCanopyMat, jungleTransforms.length);
      jCanopies.castShadow = !isLowSpec;
      jCanopies.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      jungleTransforms.forEach((j, i) => {
        dummy.position.copy(j.pos);
        dummy.rotation.set(0, j.rot, 0);
        dummy.scale.setScalar(j.scale);
        dummy.updateMatrix();
        jTrunks.setMatrixAt(i, dummy.matrix);
        jCanopies.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.28 + ((i % 5) - 2) * 0.015, 0.16, 0.86 + (i % 3) * 0.06);
        jCanopies.setColorAt(i, tint);
      });
      jTrunks.instanceMatrix.needsUpdate = true;
      jCanopies.instanceMatrix.needsUpdate = true;
      if (jCanopies.instanceColor) jCanopies.instanceColor.needsUpdate = true;
      jTrunks.computeBoundingSphere();
      jCanopies.computeBoundingSphere();
      chunkGroup.add(jTrunks, jCanopies);
    }

    // Instanced coastal sea stack monoliths
    if (seaStackTransforms.length > 0) {
      const stacks = new THREE.InstancedMesh(seaStackGeo, seaStackMat, seaStackTransforms.length);
      stacks.castShadow = !isLowSpec;
      stacks.receiveShadow = true;
      const dummy = new THREE.Object3D();
      seaStackTransforms.forEach((st, i) => {
        dummy.position.copy(st.pos);
        dummy.rotation.set(0.06 * ((i % 3) - 1), st.rot, -0.05 * ((i % 2) - 0.5));
        dummy.scale.copy(st.scale);
        dummy.updateMatrix();
        stacks.setMatrixAt(i, dummy.matrix);
      });
      stacks.instanceMatrix.needsUpdate = true;
      stacks.computeBoundingSphere();
      chunkGroup.add(stacks);
    }

    // Instanced waterfront market stall awnings
    if (awningTransforms.length > 0) {
      const awnings = new THREE.InstancedMesh(awningGeo, awningMat, awningTransforms.length);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      awningTransforms.forEach((a, i) => {
        dummy.position.copy(a.pos);
        dummy.rotation.set(0.18, a.rot, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        awnings.setMatrixAt(i, dummy.matrix);
        tint.setHex(a.color);
        awnings.setColorAt(i, tint);
      });
      awnings.instanceMatrix.needsUpdate = true;
      if (awnings.instanceColor) awnings.instanceColor.needsUpdate = true;
      awnings.computeBoundingSphere();
      chunkGroup.add(awnings);
    }

    if (palmTransforms.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmTransforms.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmTransforms.length);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();

      palmTransforms.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(p.tilt, p.rot, p.tilt * 0.5);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        crowns.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.27 + ((i % 5) - 2) * 0.016, 0.22, 0.84 + (i % 3) * 0.07);
        crowns.setColorAt(i, tint);
        tint.setHSL(0.08, 0.16, 0.88 + (i % 3) * 0.05);
        trunks.setColorAt(i, tint);
      });

      trunks.castShadow = !isLowSpec;
      trunks.receiveShadow = true;
      crowns.castShadow = !isLowSpec;
      crowns.receiveShadow = true;
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      chunkGroup.add(trunks, crowns);
    }

    if (bushTransforms.length > 0) {
      const bushes = new THREE.InstancedMesh(bushGeo, crownMat, bushTransforms.length);
      bushes.castShadow = !isLowSpec;
      bushes.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      bushTransforms.forEach((b, i) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        bushes.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.28 + ((i % 4) - 1.5) * 0.018, 0.24, 0.82 + (i % 3) * 0.06);
        bushes.setColorAt(i, tint);
      });
      bushes.instanceMatrix.needsUpdate = true;
      if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
      bushes.computeBoundingSphere();
      chunkGroup.add(bushes);
    }

    const addRockInstancedGroup = (
      geo: THREE.BufferGeometry,
      list: typeof rockTransformsA
    ): void => {
      if (list.length === 0) return;
      const rocks = new THREE.InstancedMesh(geo, rockMat, list.length);
      rocks.castShadow = !isLowSpec;
      rocks.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      list.forEach((r, i) => {
        dummy.position.copy(r.pos);
        dummy.rotation.set(r.rotX, r.rotY, r.rotZ);
        dummy.scale.copy(r.scale);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
        tint.setHex(r.color);
        tint.offsetHSL(0, 0, ((i % 5) - 2) * 0.035);
        rocks.setColorAt(i, tint);
      });
      rocks.instanceMatrix.needsUpdate = true;
      if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
      rocks.computeBoundingSphere();
      chunkGroup.add(rocks);
    };
    addRockInstancedGroup(rockGeoA, rockTransformsA);
    addRockInstancedGroup(rockGeoB, rockTransformsB);

    if (iceTransforms.length > 0) {
      const spires = new THREE.InstancedMesh(iceSpireGeo, iceCrystalMat, iceTransforms.length);
      const dummy = new THREE.Object3D();
      iceTransforms.forEach((ic, i) => {
        dummy.position.copy(ic.pos);
        dummy.rotation.set(0.12 * ((i % 3) - 1), ic.rot, 0.1 * ((i % 2) - 0.5));
        dummy.scale.copy(ic.scale);
        dummy.updateMatrix();
        spires.setMatrixAt(i, dummy.matrix);
      });
      spires.instanceMatrix.needsUpdate = true;
      spires.computeBoundingSphere();
      chunkGroup.add(spires);
    }

    // Floating pack-ice floes around ice islands and everywhere in the Ice Region
    const floeTransforms: { pos: THREE.Vector3; sx: number; sz: number; sy: number; rot: number }[] = [];
    const forceAllIce = Boolean(region?.allIceFloes);
    specs.forEach((spec, idx) => {
      if (!forceAllIce && spec.biome !== 'ice') return;
      const floeCount = forceAllIce ? (isLowSpec ? 10 : 18) : isLowSpec ? 8 : 14;
      for (let f = 0; f < floeCount; f++) {
        const ang = (f / floeCount) * Math.PI * 2 + spec.seed * 0.7 + idx * 0.9;
        const dist = spec.radius + 14 + ((f * 19 + idx * 7) % (forceAllIce ? 72 : 52));
        const fx = spec.x + Math.cos(ang) * dist;
        const fz = spec.z + Math.sin(ang) * dist;
        if (specs.some((o) => Math.hypot(fx - o.x, fz - o.z) < o.radius + 6)) continue;
        floeTransforms.push({
          pos: new THREE.Vector3(fx, 0.08, fz),
          sx: 0.75 + ((f * 11) % 6) * 0.32,
          sz: 0.7 + ((f * 13) % 6) * 0.28,
          sy: 0.8 + (f % 3) * 0.4,
          rot: ang * 1.4,
        });
      }
    });
    if (floeTransforms.length > 0) {
      const floes = new THREE.InstancedMesh(iceFloeGeo, iceFloeMat, floeTransforms.length);
      const dummy = new THREE.Object3D();
      floeTransforms.forEach((fl, i) => {
        dummy.position.copy(fl.pos);
        dummy.rotation.set(0, fl.rot, 0);
        dummy.scale.set(fl.sx, fl.sy, fl.sz);
        dummy.updateMatrix();
        floes.setMatrixAt(i, dummy.matrix);
      });
      floes.instanceMatrix.needsUpdate = true;
      floes.computeBoundingSphere();
      chunkGroup.add(floes);
    }

    return { group: chunkGroup, islands: chunkIslands, geometries: chunkGeos };
  };

  /** Builds massive multi-lobe continents with dense forests, dramatic cliffs, sea stacks, grand cities, citadels, and multi-pier harbors. */
  const buildContinentsChunk = (specs: ContinentSpec[]): SectorChunk => {
    const cGroup = new THREE.Group();
    const cIslands: IslandCollider[] = [];
    const cGeos: THREE.BufferGeometry[] = [];

    const cSegs = isLowSpec ? 54 : 78;
    const jTransforms: { pos: THREE.Vector3; scale: number; rot: number }[] = [];
    const pTransforms: { pos: THREE.Vector3; scale: number; rot: number; tilt: number }[] = [];
    const rTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number; color: number }[] = [];
    const stackTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number }[] = [];
    const iceTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number }[] = [];
    const hTransforms: {
      pos: THREE.Vector3;
      scale: THREE.Vector3;
      rot: number;
      wallColor: number;
      roofColor: number;
      hasGlow: boolean;
      hasBalcony: boolean;
    }[] = [];

    specs.forEach((spec, idx) => {
      const geo = createSculptedContinentMesh(spec, cSegs);
      cGeos.push(geo);
      const mesh = new THREE.Mesh(geo, islandMat);
      mesh.position.set(spec.x, 0, spec.z);
      mesh.receiveShadow = true;
      mesh.castShadow = !isLowSpec;
      cGroup.add(mesh);

      // Register accurate per-lobe collision circles so ship collisions and shallow water rings hug the real coast
      const cosR = Math.cos(spec.rot);
      const sinR = Math.sin(spec.rot);
      spec.lobes.forEach((lobe, lIdx) => {
        const wx = spec.x + (lobe.ox * cosR - lobe.oz * sinR);
        const wz = spec.z + (lobe.ox * sinR + lobe.oz * cosR);
        const effR = Math.max(lobe.rx, lobe.rz) * 0.72;
        cIslands.push({
          name: lIdx === 0 ? spec.name : spec.cityName || spec.name,
          x: wx,
          z: wz,
          radius: effR,
          biome: spec.biome,
          hasCity: spec.citySize !== 'none',
          citySize: spec.citySize,
          hasDock: spec.hasDock,
          kind: lIdx === 0 ? 'continent' : 'continent_lobe',
        });
      });

      const harborWX = spec.x + spec.harborOffsetX;
      const harborWZ = spec.z + spec.harborOffsetZ;

      // Grand multi-pier continental port harbor
      if (spec.hasDock) {
        buildHarborComplex(cGroup, harborWX, harborWZ, spec.harborAngle, spec.citySize, true);
      }

      // Grand tiered colonial city sweeping inland around the sheltered bay with city-specific colors
      if (spec.citySize !== 'none') {
        const cityPal = getCityPalette(spec.cityName || spec.name);
        const houseCount = isLowSpec ? 26 : 54;
        const hDirX = Math.sin(spec.harborAngle);
        const hDirZ = Math.cos(spec.harborAngle);
        const tangentX = Math.cos(spec.harborAngle);
        const tangentZ = -Math.sin(spec.harborAngle);

        for (let h = 0; h < houseCount; h++) {
          const row = h % 3;
          const colSpread = (h / Math.max(1, houseCount - 1) - 0.5) * 108;
          const inlandDist = 14 + row * 12 + ((h * 7) % 5) * 2.2;
          const lx = spec.harborOffsetX - hDirX * inlandDist + tangentX * colSpread;
          const lz = spec.harborOffsetZ - hDirZ * inlandDist + tangentZ * colSpread;
          const { y } = sampleContinentHeight(lx, lz, spec);
          if (y < 1.35 || y > 24) continue;

          const w = 2.9 + ((h * 11) % 4) * 0.72;
          const d = 2.7 + ((h * 13) % 4) * 0.68;
          const tall = row === 0 ? 4.3 + (h % 3) * 1.15 : 2.9 + ((h * 5) % 3) * 1.15;
          hTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.55, spec.z + lz),
            scale: new THREE.Vector3(w, tall, d),
            rot: spec.harborAngle + ((h % 3) - 1) * 0.14,
            wallColor: cityPal.walls[(h + idx * 2) % cityPal.walls.length],
            roofColor: cityPal.roofs[(h * 3 + idx) % cityPal.roofs.length],
            hasGlow: true,
            hasBalcony: tall > 3.1,
          });
        }

        // Twin-tower cathedral overlooking the continental harbor
        const clx = spec.harborOffsetX - hDirX * 26 - tangentX * 14;
        const clz = spec.harborOffsetZ - hDirZ * 26 - tangentZ * 14;
        const { y: cy } = sampleContinentHeight(clx, clz, spec);
        buildCathedralLandmark(
          cGroup,
          spec.x + clx,
          Math.max(2.6, cy - 0.55),
          spec.z + clz,
          spec.harborAngle,
          1.26
        );

        // Governor's Palace flanking the harbor square
        const plx = spec.harborOffsetX - hDirX * 24 + tangentX * 18;
        const plz = spec.harborOffsetZ - hDirZ * 24 + tangentZ * 18;
        const { y: py } = sampleContinentHeight(plx, plz, spec);
        buildPalaceLandmark(cGroup, spec.x + plx, Math.max(2.6, py - 0.55), spec.z + plz, spec.harborAngle);

        // Rotating coastal windmill with canvas sails on a sunny ridge behind the port
        const mlx = spec.harborOffsetX - hDirX * 42 + tangentX * 38;
        const mlz = spec.harborOffsetZ - hDirZ * 42 + tangentZ * 38;
        const { y: my } = sampleContinentHeight(mlx, mlz, spec);
        buildWindmillLandmark(cGroup, spec.x + mlx, Math.max(2.5, my - 0.5), spec.z + mlz, spec.harborAngle);
      }

      // Coastal bastion fortress with garita watchtowers, cannons & striped lighthouse guarding the harbor mouth
      if (spec.hasFort) {
        const tangentX = Math.cos(spec.harborAngle);
        const tangentZ = -Math.sin(spec.harborAngle);
        const flx = spec.harborOffsetX + tangentX * 42;
        const flz = spec.harborOffsetZ + tangentZ * 42;
        const { y: fy } = sampleContinentHeight(flx, flz, spec);
        buildBastionCitadel(cGroup, spec.x + flx, Math.max(3.5, fy - 0.6), spec.z + flz, spec.harborAngle, true);
      }

      // Ancient temple ruins on Mayan continents
      if (spec.biome === 'ruins') {
        const { y: ry } = sampleContinentHeight(0, 0, spec);
        const temple = new THREE.Group();
        const s1 = new THREE.Mesh(ruinStep1Geo, ruinStoneMat);
        s1.scale.set(1.8, 1.5, 1.8);
        s1.position.y = 1.65;
        const s2 = new THREE.Mesh(ruinStep2Geo, ruinStoneMat);
        s2.scale.set(1.8, 1.5, 1.8);
        s2.position.y = 4.6;
        const s3 = new THREE.Mesh(ruinTopGeo, ruinStoneMat);
        s3.scale.set(1.8, 1.5, 1.8);
        s3.position.y = 7.6;
        temple.add(s1, s2, s3);
        temple.position.set(spec.x, Math.max(4.0, ry - 0.8), spec.z);
        temple.rotation.y = spec.seed * 0.35;
        cGroup.add(temple);
      }

      // Scatter lush continental forests, beach palms, glacial spires, boulders & sea stacks across all lobes
      const rockTint =
        spec.biome === 'volcanic'
          ? 0x423d3b
          : spec.biome === 'mesa'
          ? 0xb56d49
          : spec.biome === 'ice'
          ? 0x8ea4b5
          : 0xbcb6aa;
      spec.lobes.forEach((lobe, lIdx) => {
        const lwx = lobe.ox * cosR - lobe.oz * sinR;
        const lwz = lobe.ox * sinR + lobe.oz * cosR;
        const jPerLobe = spec.biome === 'ice' || spec.biome === 'volcanic' || spec.biome === 'mesa' ? 0 : isLowSpec ? 10 : 20;
        for (let j = 0; j < jPerLobe; j++) {
          const ang = (j / jPerLobe) * Math.PI * 2 + lIdx * 1.3 + spec.seed * 0.2;
          const rFrac = 0.18 + ((j * 13) % 7) * 0.10;
          const lx = lwx + Math.cos(ang) * lobe.rx * rFrac;
          const lz = lwz + Math.sin(ang) * lobe.rz * rFrac;
          if (Math.hypot(lx - spec.harborOffsetX, lz - spec.harborOffsetZ) < 42) continue;
          const { y } = sampleContinentHeight(lx, lz, spec);
          if (y < 2.5 || y > 38) continue;
          jTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.4, spec.z + lz),
            scale: 1.05 + ((j * 7) % 5) * 0.22,
            rot: ang * 1.7,
          });
        }

        const pPerLobe = spec.biome === 'ice' ? 0 : spec.biome === 'volcanic' ? 2 : isLowSpec ? 4 : 8;
        for (let p = 0; p < pPerLobe; p++) {
          const ang = (p / pPerLobe) * Math.PI * 2 + lIdx * 0.9 + spec.seed * 0.4;
          const lx = lwx + Math.cos(ang) * lobe.rx * 0.82;
          const lz = lwz + Math.sin(ang) * lobe.rz * 0.82;
          if (Math.hypot(lx - spec.harborOffsetX, lz - spec.harborOffsetZ) < 38) continue;
          const { y } = sampleContinentHeight(lx, lz, spec);
          if (y < 1.2 || y > 12) continue;
          pTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.2, spec.z + lz),
            scale: 0.9 + (p % 4) * 0.12,
            rot: ang,
            tilt: 0.12 + ((p % 3) - 1) * 0.08,
          });
        }

        // Sea stacks & coastal boulder formations framing the continent shoreline
        for (let r = 0; r < (isLowSpec ? 2 : 4); r++) {
          const ang = (r / (isLowSpec ? 2 : 4)) * Math.PI * 2 + lIdx * 1.7 + idx * 0.6;
          const lx = lwx + Math.cos(ang) * lobe.rx * 0.94;
          const lz = lwz + Math.sin(ang) * lobe.rz * 0.94;
          if (Math.hypot(lx - spec.harborOffsetX, lz - spec.harborOffsetZ) < 42) continue;
          const { y } = sampleContinentHeight(lx, lz, spec);
          if (y > 6) continue;
          rTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, Math.max(-0.4, y - 0.35), spec.z + lz),
            scale: new THREE.Vector3(2.2 + (r % 3) * 0.9, 1.8 + (r % 2) * 1.1, 2.0 + ((r + 1) % 3) * 0.8),
            rot: ang,
            color: rockTint,
          });
          if (r === 0) {
            stackTransforms.push({
              pos: new THREE.Vector3(spec.x + lx + Math.cos(ang) * 14, -0.8, spec.z + lz + Math.sin(ang) * 14),
              scale: new THREE.Vector3(1.15, 1.15 + (lIdx % 3) * 0.45, 1.1),
              rot: ang,
            });
          }
        }

        if (spec.biome === 'ice') {
          for (let ic = 0; ic < (isLowSpec ? 3 : 6); ic++) {
            const ang = (ic / (isLowSpec ? 3 : 6)) * Math.PI * 2 + lIdx;
            const lx = lwx + Math.cos(ang) * lobe.rx * 0.72;
            const lz = lwz + Math.sin(ang) * lobe.rz * 0.72;
            const { y } = sampleContinentHeight(lx, lz, spec);
            iceTransforms.push({
              pos: new THREE.Vector3(spec.x + lx, Math.max(0.2, y - 0.6), spec.z + lz),
              scale: new THREE.Vector3(1.8 + (ic % 3) * 0.6, 1.5 + (ic % 2) * 0.9, 1.8 + (ic % 3) * 0.6),
              rot: ang,
            });
          }
        }
      });
    });

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    if (jTransforms.length > 0) {
      const jt = new THREE.InstancedMesh(jungleTrunkGeo, jungleTrunkMat, jTransforms.length);
      const jc = new THREE.InstancedMesh(jungleCanopyGeo, jungleCanopyMat, jTransforms.length);
      jTransforms.forEach((j, i) => {
        dummy.position.copy(j.pos);
        dummy.rotation.set(0, j.rot, 0);
        dummy.scale.setScalar(j.scale);
        dummy.updateMatrix();
        jt.setMatrixAt(i, dummy.matrix);
        jc.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.28 + ((i % 5) - 2) * 0.015, 0.16, 0.85 + (i % 3) * 0.06);
        jc.setColorAt(i, tint);
      });
      jt.instanceMatrix.needsUpdate = true;
      jc.instanceMatrix.needsUpdate = true;
      if (jc.instanceColor) jc.instanceColor.needsUpdate = true;
      jt.computeBoundingSphere();
      jc.computeBoundingSphere();
      cGroup.add(jt, jc);
    }

    if (pTransforms.length > 0) {
      const pt = new THREE.InstancedMesh(trunkGeo, trunkMat, pTransforms.length);
      const pc = new THREE.InstancedMesh(crownGeo, crownMat, pTransforms.length);
      pTransforms.forEach((p, i) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(p.tilt, p.rot, p.tilt * 0.5);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        pt.setMatrixAt(i, dummy.matrix);
        pc.setMatrixAt(i, dummy.matrix);
      });
      pt.instanceMatrix.needsUpdate = true;
      pc.instanceMatrix.needsUpdate = true;
      pt.computeBoundingSphere();
      pc.computeBoundingSphere();
      cGroup.add(pt, pc);
    }

    if (rTransforms.length > 0) {
      const rk = new THREE.InstancedMesh(rockGeoA, rockMat, rTransforms.length);
      rTransforms.forEach((r, i) => {
        dummy.position.copy(r.pos);
        dummy.rotation.set(0.12 * ((i % 3) - 1), r.rot, 0.08 * ((i % 2) - 0.5));
        dummy.scale.copy(r.scale);
        dummy.updateMatrix();
        rk.setMatrixAt(i, dummy.matrix);
        tint.setHex(r.color);
        rk.setColorAt(i, tint);
      });
      rk.instanceMatrix.needsUpdate = true;
      if (rk.instanceColor) rk.instanceColor.needsUpdate = true;
      rk.computeBoundingSphere();
      cGroup.add(rk);
    }

    if (stackTransforms.length > 0) {
      const st = new THREE.InstancedMesh(seaStackGeo, seaStackMat, stackTransforms.length);
      stackTransforms.forEach((s, i) => {
        dummy.position.copy(s.pos);
        dummy.rotation.set(0, s.rot, 0);
        dummy.scale.copy(s.scale);
        dummy.updateMatrix();
        st.setMatrixAt(i, dummy.matrix);
      });
      st.instanceMatrix.needsUpdate = true;
      st.computeBoundingSphere();
      cGroup.add(st);
    }

    if (iceTransforms.length > 0) {
      const sp = new THREE.InstancedMesh(iceSpireGeo, iceCrystalMat, iceTransforms.length);
      iceTransforms.forEach((ic, i) => {
        dummy.position.copy(ic.pos);
        dummy.rotation.set(0.08 * ((i % 3) - 1), ic.rot, 0);
        dummy.scale.copy(ic.scale);
        dummy.updateMatrix();
        sp.setMatrixAt(i, dummy.matrix);
      });
      sp.instanceMatrix.needsUpdate = true;
      sp.computeBoundingSphere();
      cGroup.add(sp);
    }

    if (hTransforms.length > 0) {
      const hb = new THREE.InstancedMesh(houseBaseGeo, stoneMat, hTransforms.length);
      const hw = new THREE.InstancedMesh(houseBodyGeo, houseWallMat, hTransforms.length);
      const hr = new THREE.InstancedMesh(houseRoofGeo, houseRoofMat, hTransforms.length);
      const hRidges = new THREE.InstancedMesh(houseRidgeGeo, roofMat, hTransforms.length);
      const hChimneys = new THREE.InstancedMesh(houseChimneyGeo, stoneMat, Math.max(1, Math.floor(hTransforms.length * 0.5)));
      const hBalcList = hTransforms.filter((h) => h.hasBalcony);
      const hBalconies =
        hBalcList.length > 0
          ? new THREE.InstancedMesh(houseBalconyGeo, dockWoodMat, hBalcList.length)
          : null;
      const hRailings =
        hBalcList.length > 0
          ? new THREE.InstancedMesh(houseRailingGeo, darkIronMat, hBalcList.length)
          : null;

      hw.castShadow = !isLowSpec;
      hw.receiveShadow = true;
      hr.castShadow = !isLowSpec;
      hr.receiveShadow = true;

      let hbIdx = 0;
      let hcIdx = 0;
      hTransforms.forEach((h, i) => {
        dummy.position.copy(h.pos);
        dummy.rotation.set(0, h.rot, 0);
        dummy.scale.set(h.scale.x, 1.0, h.scale.z);
        dummy.updateMatrix();
        hb.setMatrixAt(i, dummy.matrix);

        dummy.scale.copy(h.scale);
        dummy.updateMatrix();
        hw.setMatrixAt(i, dummy.matrix);
        tint.setHex(h.wallColor);
        hw.setColorAt(i, tint);

        const roofH = 1.46 + h.scale.y * 0.14;
        dummy.position.set(h.pos.x, h.pos.y + h.scale.y, h.pos.z);
        dummy.scale.set(h.scale.x * 1.2, roofH, h.scale.z * 1.2);
        dummy.updateMatrix();
        hr.setMatrixAt(i, dummy.matrix);
        tint.setHex(h.roofColor);
        hr.setColorAt(i, tint);

        dummy.position.set(h.pos.x, h.pos.y + h.scale.y + roofH * 0.96, h.pos.z);
        dummy.scale.set(1.0, 1.0, h.scale.z * 0.96);
        dummy.updateMatrix();
        hRidges.setMatrixAt(i, dummy.matrix);

        if (i % 2 === 0 && hcIdx < hChimneys.count) {
          dummy.position.set(h.pos.x + h.scale.x * 0.24, h.pos.y + h.scale.y + roofH * 0.72, h.pos.z);
          dummy.scale.setScalar(1.0);
          dummy.updateMatrix();
          hChimneys.setMatrixAt(hcIdx++, dummy.matrix);
        }

        if (hBalconies && hRailings && h.hasBalcony) {
          dummy.position.set(h.pos.x, h.pos.y + h.scale.y * 0.52, h.pos.z);
          dummy.scale.set(h.scale.x, 1.0, h.scale.z);
          dummy.updateMatrix();
          hBalconies.setMatrixAt(hbIdx, dummy.matrix);

          dummy.position.set(h.pos.x, h.pos.y + h.scale.y * 0.52 + 0.25, h.pos.z);
          dummy.scale.set(h.scale.x, 0.85, h.scale.z);
          dummy.updateMatrix();
          hRailings.setMatrixAt(hbIdx, dummy.matrix);
          hbIdx++;
        }
      });

      hb.instanceMatrix.needsUpdate = true;
      hw.instanceMatrix.needsUpdate = true;
      hr.instanceMatrix.needsUpdate = true;
      hRidges.instanceMatrix.needsUpdate = true;
      hChimneys.count = hcIdx;
      hChimneys.instanceMatrix.needsUpdate = true;
      if (hw.instanceColor) hw.instanceColor.needsUpdate = true;
      if (hr.instanceColor) hr.instanceColor.needsUpdate = true;
      hb.computeBoundingSphere();
      hw.computeBoundingSphere();
      hr.computeBoundingSphere();
      hRidges.computeBoundingSphere();
      if (hcIdx > 0) hChimneys.computeBoundingSphere();
      cGroup.add(hb, hw, hr, hRidges);
      if (hcIdx > 0) cGroup.add(hChimneys);
      if (hBalconies && hRailings) {
        hBalconies.instanceMatrix.needsUpdate = true;
        hRailings.instanceMatrix.needsUpdate = true;
        hBalconies.computeBoundingSphere();
        hRailings.computeBoundingSphere();
        cGroup.add(hBalconies, hRailings);
      }
    }

    return { group: cGroup, islands: cIslands, geometries: cGeos };
  };

  const homeSpecs = region ? region.homeIslands : HOME_ISLAND_SPECS;
  const continentSpecs = region?.continents ?? CARIBBEAN_CONTINENTS;

  const islandUnits = homeSpecs.map((spec) => {
    const chunk = buildChunkFromSpecs([spec]);
    group.add(chunk.group);
    islands.push(...chunk.islands);
    return {
      x: spec.x,
      z: spec.z,
      chunk,
    };
  });

  const continentUnits = continentSpecs.map((spec) => {
    const chunk = buildContinentsChunk([spec]);
    group.add(chunk.group);
    islands.push(...chunk.islands);
    return {
      x: spec.x,
      z: spec.z,
      chunk,
    };
  });

  const cullDistSq = DISTANCE_CULL_RADIUS * DISTANCE_CULL_RADIUS;
  const contCullDistSq = (DISTANCE_CULL_RADIUS + 340) * (DISTANCE_CULL_RADIUS + 340);
  let lastOceanRefreshX = Number.NaN;
  let lastOceanRefreshZ = Number.NaN;

  const update = (playerX: number, playerZ: number): boolean => {
    for (let i = 0; i < islandUnits.length; i++) {
      const u = islandUnits[i];
      const dx = playerX - u.x;
      const dz = playerZ - u.z;
      u.chunk.group.visible = dx * dx + dz * dz <= cullDistSq;
    }

    for (let i = 0; i < continentUnits.length; i++) {
      const u = continentUnits[i];
      const dx = playerX - u.x;
      const dz = playerZ - u.z;
      u.chunk.group.visible = dx * dx + dz * dz <= contCullDistSq;
    }

    const moveSq =
      Number.isNaN(lastOceanRefreshX)
        ? Infinity
        : (playerX - lastOceanRefreshX) ** 2 + (playerZ - lastOceanRefreshZ) ** 2;
    if (moveSq > 160 * 160) {
      lastOceanRefreshX = playerX;
      lastOceanRefreshZ = playerZ;
      return true;
    }
    return false;
  };

  update(0, 0);

  return {
    group,
    islands,
    beaconLights,
    beaconMats,
    update,
    updateWind: (elapsed: number, stormFactor: number, nightFactor = 0) => {
      worldWindUniforms.uTime.value = elapsed;
      worldWindUniforms.uWindStrength.value = 0.35 + stormFactor * 0.75;
      worldWindUniforms.uNightFactor.value = nightFactor;
      const millSpeed = 0.48 + stormFactor * 0.95;
      for (let i = 0; i < windmillHubs.length; i++) {
        windmillHubs[i].rotation.z = -(elapsed * millSpeed + i * 0.9);
      }
      const bobAmp = 0.12 + stormFactor * 0.18;
      for (let i = 0; i < mooredBoats.length; i++) {
        const mb = mooredBoats[i];
        mb.group.position.y = mb.baseY + Math.sin(elapsed * 1.45 + mb.phase) * bobAmp;
        mb.group.rotation.z = Math.sin(elapsed * 1.1 + mb.phase) * (0.045 + stormFactor * 0.05);
      }
    },
    dispose: () => {
      islandUnits.forEach((u) => u.chunk.geometries.forEach((g) => g.dispose()));
      continentUnits.forEach((u) => u.chunk.geometries.forEach((g) => g.dispose()));
      sharedGeometries.forEach((g) => g.dispose());
      sharedMaterials.forEach((m) => m.dispose());
    },
  };
}

let _lootGeoCache: {
  crate: THREE.BoxGeometry;
  band: THREE.BoxGeometry;
  barrel: THREE.CylinderGeometry;
  beam: THREE.CylinderGeometry;
  ring: THREE.RingGeometry;
  woodMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  repairMat: THREE.MeshStandardMaterial;
  ammoMat: THREE.MeshStandardMaterial;
  beamGoldMat: THREE.MeshBasicMaterial;
  beamRepairMat: THREE.MeshBasicMaterial;
  beamAmmoMat: THREE.MeshBasicMaterial;
  ringGoldMat: THREE.MeshBasicMaterial;
  ringRepairMat: THREE.MeshBasicMaterial;
  ringAmmoMat: THREE.MeshBasicMaterial;
} | null = null;

function getLootCache() {
  if (_lootGeoCache) return _lootGeoCache;
  const beamGeo = new THREE.CylinderGeometry(0.18, 0.92, 22, 8, 1, true);
  beamGeo.translate(0, 11, 0);
  const ringGeo = new THREE.RingGeometry(1.75, 2.55, 20);
  ringGeo.rotateX(-Math.PI / 2);

  _lootGeoCache = {
    crate: new THREE.BoxGeometry(1.55, 1.25, 1.55),
    band: new THREE.BoxGeometry(1.62, 0.30, 1.62),
    barrel: new THREE.CylinderGeometry(0.46, 0.46, 1.15, 8),
    beam: beamGeo,
    ring: ringGeo,
    woodMat: new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.8 }),
    goldMat: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.22,
    }),
    repairMat: new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x0f766e,
      emissiveIntensity: 0.85,
      metalness: 0.5,
      roughness: 0.28,
    }),
    ammoMat: new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0x9a3412,
      emissiveIntensity: 0.9,
      metalness: 0.65,
      roughness: 0.3,
    }),
    beamGoldMat: new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    beamRepairMat: new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    beamAmmoMat: new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    ringGoldMat: new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    ringRepairMat: new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    ringAmmoMat: new THREE.MeshBasicMaterial({
      color: 0xfdba74,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };
  return _lootGeoCache;
}

export function createLootCrateMesh(kind: LootKind = 'gold'): THREE.Group {
  const c = getLootCache();
  const g = new THREE.Group();

  const accentMat =
    kind === 'repair' ? c.repairMat : kind === 'ammo' ? c.ammoMat : c.goldMat;
  const beamMat =
    kind === 'repair' ? c.beamRepairMat : kind === 'ammo' ? c.beamAmmoMat : c.beamGoldMat;
  const ringMat =
    kind === 'repair' ? c.ringRepairMat : kind === 'ammo' ? c.ringAmmoMat : c.ringGoldMat;

  const crate = new THREE.Mesh(c.crate, c.woodMat);
  const band = new THREE.Mesh(c.band, accentMat);
  const barrel = new THREE.Mesh(c.barrel, kind === 'ammo' ? accentMat : c.woodMat);
  barrel.position.set(1.08, -0.1, 0.3);
  barrel.rotation.z = 0.35;

  const beam = new THREE.Mesh(c.beam, beamMat);
  beam.name = 'lootBeam';
  beam.renderOrder = 3;

  const ring = new THREE.Mesh(c.ring, ringMat);
  ring.name = 'lootRing';
  ring.position.y = 0.08;
  ring.renderOrder = 3;

  g.add(crate, band, barrel, beam, ring);
  return g;
}
