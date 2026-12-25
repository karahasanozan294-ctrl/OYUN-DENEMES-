import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RegionConfig } from './regions';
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

export interface IslandCollider {
  name: string;
  x: number;
  z: number;
  radius: number;
  biome?: IslandBiome;
  hasCity?: boolean;
}

export interface LootDrop {
  id: number;
  mesh: THREE.Group;
  x: number;
  z: number;
  gold: number;
  heal: number;
  phase: number;
}

export interface WorldEnvironment {
  group: THREE.Group;
  islands: IslandCollider[];
  beaconLights: THREE.PointLight[];
  beaconMats: THREE.MeshStandardMaterial[];
  /** Streams procedural island sectors seamlessly around the player for an infinite open ocean. Returns true if active islands changed. */
  update: (playerX: number, playerZ: number) => boolean;
  updateWind: (elapsed: number, stormFactor: number) => void;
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

const SECTOR_SIZE = 440;
const HOME_BOUND = 480;

const HOME_ISLAND_SPECS: IslandSpec[] = [
  // Curated Caribbean cities & iconic ports right around the player's starting waters
  { name: 'Port Royal', x: 42, z: 158, radius: 36, peak: 22, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 41.2 },
  { name: 'Nassau Limanı', x: -138, z: -152, radius: 38, peak: 24, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 1.1 },
  { name: 'Tortuga Şehri', x: 168, z: -138, radius: 44, peak: 29, hasFort: true, hasDock: true, citySize: 'town', biome: 'city', seed: 4.27 },
  { name: 'Havana Şehri', x: -214, z: 122, radius: 52, peak: 33, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 7.44 },

  // Diverse biome islands filling every bearing
  { name: 'Mercan Adası', x: 138, z: 180, radius: 30, peak: 13, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 10.61 },
  { name: 'İskelet Resifi', x: 25, z: -260, radius: 30, peak: 24, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 13.78 },
  { name: 'Altın Kumluk', x: -292, z: -45, radius: 36, peak: 12, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 16.95 },
  { name: 'Siyah İnci Boğazı', x: 285, z: 45, radius: 44, peak: 36, hasFort: true, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 20.12 },
  { name: 'Zümrüt Atolü', x: -65, z: 278, radius: 32, peak: 12, hasFort: false, hasDock: false, citySize: 'none', biome: 'lagoon', seed: 23.29 },
  { name: 'Fırtına Feneri', x: 275, z: -275, radius: 36, peak: 26, hasFort: true, hasDock: true, citySize: 'village', biome: 'tropical', seed: 26.46 },
  { name: 'Kayıp Mağara', x: -280, z: 270, radius: 38, peak: 28, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 29.63 },
  { name: 'Kraliyet Tabyası', x: 385, z: -115, radius: 46, peak: 31, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 32.8 },
  { name: 'Şeker Kamışı Adası', x: -395, z: -210, radius: 40, peak: 24, hasFort: false, hasDock: true, citySize: 'village', biome: 'tropical', seed: 35.97 },

  // Expanded distinct biomes: Fortresses, Mesa Canyons, Glacial Fjords, Volcanoes, Ruins & Cities
  { name: 'Cartagena Hisarı', x: -16, z: -135, radius: 30, peak: 22, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 44.5 },
  { name: 'Ateş Dağı Adası', x: -125, z: -348, radius: 44, peak: 42, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 47.6 },
  { name: 'Cozumel Tapınağı', x: 245, z: 260, radius: 38, peak: 24, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 53.9 },
  { name: 'Kingston Koyu', x: -355, z: 118, radius: 38, peak: 24, hasFort: true, hasDock: true, citySize: 'town', biome: 'city', seed: 61.3 },
  { name: 'Karakaya Volkanı', x: 405, z: 195, radius: 42, peak: 39, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 67.8 },
  { name: 'Güneş Atolü', x: -175, z: 365, radius: 34, peak: 11, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 73.1 },
  { name: 'Ölü Adam Kayalığı', x: 145, z: -355, radius: 30, peak: 27, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 79.4 },
  { name: 'Korsan Sığınağı', x: -415, z: -60, radius: 38, peak: 27, hasFort: true, hasDock: true, citySize: 'town', biome: 'tropical', seed: 85.7 },

  // Brand-new Mesa Canyon, Glacial Ice, Fortress Citadel & Colonial City islands
  { name: 'Kızıl Kanyon', x: 148, z: 12, radius: 34, peak: 27, hasFort: false, hasDock: true, citySize: 'village', biome: 'mesa', seed: 91.3 },
  { name: 'Demir Kale', x: -145, z: 18, radius: 32, peak: 25, hasFort: true, hasDock: true, citySize: 'none', biome: 'fortress', seed: 96.8 },
  { name: 'Buzul Fiyordu', x: 35, z: -395, radius: 42, peak: 34, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 103.2 },
  { name: 'Kuzey Buzulu', x: -245, z: -305, radius: 38, peak: 30, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 111.7 },
  { name: 'Kırağı Burnu', x: 185, z: -315, radius: 34, peak: 26, hasFort: false, hasDock: true, citySize: 'village', biome: 'ice', seed: 141.3 },
  { name: 'Buz Dağı Koyu', x: -75, z: -295, radius: 28, peak: 24, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 149.8 },
  { name: 'Kar Fırtınası Adası', x: 315, z: -395, radius: 40, peak: 32, hasFort: true, hasDock: false, citySize: 'none', biome: 'ice', seed: 158.2 },
  { name: 'Santa Cruz Şehri', x: 320, z: 315, radius: 42, peak: 25, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 118.4 },
  { name: 'Vera Cruz', x: -340, z: 345, radius: 40, peak: 28, hasFort: true, hasDock: true, citySize: 'town', biome: 'mesa', seed: 125.9 },
  { name: 'Korsan Çarşısı', x: 355, z: -285, radius: 38, peak: 22, hasFort: false, hasDock: true, citySize: 'town', biome: 'city', seed: 132.1 },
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

  const coastWarp =
    Math.sin(angle * 3 + seed) * 0.18 +
    Math.cos(angle * 5 - seed * 1.5) * 0.11 +
    pseudoNoise(x * 0.35, z * 0.35, seed) * 0.15;

  const effRadius = radius * (1.0 + coastWarp);
  const norm = dist / Math.max(1, effRadius);

  if (norm >= 1.05) return { y: -4.2, norm };

  const isVolcanic = biome === 'volcanic';
  const isRuins = biome === 'ruins';
  const isLagoon = biome === 'lagoon';
  const isCity = biome === 'city';
  const isFortress = biome === 'fortress';
  const isMesa = biome === 'mesa';
  const isIce = biome === 'ice';

  const falloff = Math.max(0, 1.0 - norm);
  const beach = Math.pow(Math.max(0, falloff), 0.75) * (isLagoon ? 3.4 : 4.2);
  const mountainPow = isVolcanic ? 1.38 : isLagoon ? 1.9 : isIce ? 1.28 : isMesa ? 1.25 : 1.55;
  const mountain = Math.pow(Math.max(0, falloff - 0.22) / 0.78, mountainPow) * peak;
  const crag =
    (1.0 - Math.abs(pseudoNoise(x * 0.55, z * 0.55, seed + 4))) *
    (isVolcanic ? 5.2 : isIce ? 5.6 : isCity ? 2.4 : 4.0) *
    Math.max(0, falloff - 0.25);

  let y = -3.8 + beach + mountain + crag;

  // Volcanic caldera depression near peak
  if (isVolcanic && norm < 0.22) {
    y -= (1.0 - norm / 0.22) * (peak * 0.28);
  }
  // Flat stepped mesa canyon plateaus
  if (isMesa && norm < 0.62) {
    const step = 4.6;
    const terraced = Math.floor(y / step) * step + THREE.MathUtils.smoothstep(y % step, 0, step * 0.45) * step;
    y = THREE.MathUtils.lerp(y, terraced, 0.78);
    if (norm < 0.26) y = Math.min(y, peak * 0.62 + 2.0);
  }
  // Level flat temple plateau for ruins islands
  if (isRuins && norm < 0.30) {
    y = Math.min(y, peak * 0.52 + 2.5);
  }
  // Coastal promenade & gently rising terraced hill for city islands
  if (isCity && norm < 0.78 && norm > 0.30) {
    const targetSlope = 2.4 + (0.78 - norm) * (peak * 0.42);
    y = THREE.MathUtils.lerp(y, targetSlope, 0.52);
  }
  // Flat fortified citadel crown for fortress islands
  if (isFortress && norm < 0.40) {
    y = THREE.MathUtils.lerp(y, Math.max(8.5, peak * 0.46), 0.75);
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
  const geo = new THREE.PlaneGeometry(radius * 2.35, radius * 2.35, segs, segs);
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
    isVolcanic ? 0x3b3532 : isIce ? 0x7b8f9c : isMesa ? 0x7f4830 : 0x87704b
  );
  const sand = new THREE.Color(
    isVolcanic ? 0x524943 : isIce ? 0xdbe9f2 : isMesa ? 0xc47b4a : isLagoon ? 0xe7d4a5 : isCity ? 0xe3d2ad : 0xdec48f
  );
  const grass = new THREE.Color(
    isVolcanic ? 0x3f3c37 : isIce ? 0x9db4c4 : isMesa ? 0x9d5a35 : isRuins ? 0x3b6036 : isFortress ? 0x3c6238 : isCity ? 0x416e3a : 0x2a5c2a
  );
  const deepJungle = new THREE.Color(
    isVolcanic ? 0x252321 : isIce ? 0x597387 : isMesa ? 0x753c24 : isRuins ? 0x264427 : isFortress ? 0x2b4929 : 0x1b421f
  );
  const cliffRock = new THREE.Color(
    isVolcanic ? 0x1d1b1b : isIce ? 0xf2f8fc : isMesa ? 0x5f3222 : isRuins ? 0x6f695e : isFortress ? 0x68655e : 0x4b4844
  );
  const mesaBand = new THREE.Color(0xd28b52);
  const lavaRim = new THREE.Color(0x9a3412);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const { y, norm } = sampleIslandHeight(x, z, radius, peak, seed, biome);
    pos.setY(i, y);

    if (y < 0.75) {
      tmpColor.copy(wetSand).lerp(sand, THREE.MathUtils.smoothstep(y, -0.5, 0.75));
    } else if (y < 2.8) {
      tmpColor.copy(sand).lerp(grass, THREE.MathUtils.smoothstep(y, 1.8, 2.8));
    } else if (isMesa) {
      const band = Math.sin(y * 1.15) * 0.5 + 0.5;
      tmpColor.copy(deepJungle).lerp(mesaBand, band * 0.85);
      if (y > peak * 0.52) tmpColor.lerp(cliffRock, 0.45);
    } else if (isIce) {
      const snowMix = THREE.MathUtils.smoothstep(y, peak * 0.25, peak * 0.55);
      tmpColor.copy(deepJungle).lerp(cliffRock, snowMix);
    } else if (y < peak * 0.52) {
      const n = pseudoNoise(x * 0.7, z * 0.7, seed) * 0.5 + 0.5;
      tmpColor.copy(grass).lerp(deepJungle, n);
    } else {
      tmpColor
        .copy(deepJungle)
        .lerp(cliffRock, THREE.MathUtils.smoothstep(y, peak * 0.48, peak * 0.68));
      if (isVolcanic && norm < 0.24) {
        tmpColor.lerp(lavaRim, THREE.MathUtils.smoothstep(0.24, 0.08, norm) * 0.72);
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

function createCurvedPalmTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segs = 5;
  let curX = 0;
  let curY = 0;
  for (let i = 0; i < segs; i++) {
    const rBot = 0.28 - i * 0.032;
    const rTop = 0.25 - i * 0.032;
    const segH = 1.25;
    const g = new THREE.CylinderGeometry(rTop, rBot, segH, 6);
    const tilt = i * 0.085;
    g.rotateZ(-tilt);
    curX += Math.sin(tilt) * segH * 0.5;
    curY += Math.cos(tilt) * segH * 0.5;
    g.translate(curX, curY, 0);
    curX += Math.sin(tilt) * segH * 0.5;
    curY += Math.cos(tilt) * segH * 0.5;
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

function createPalmCrownGeo(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + (i % 2) * 0.22;
    const blade = new THREE.PlaneGeometry(1.58, 3.8, 3, 6);
    const pos = blade.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const lx = pos.getX(v);
      const ly = pos.getY(v) + 1.9;
      const t = ly / 3.8;
      const widthScale = 0.72 + Math.sin(t * Math.PI) * 0.45;
      const droopY = Math.sin(t * Math.PI * 0.72) * 1.25 - t * t * 1.72;
      const archZ = t * 3.6;
      pos.setXYZ(v, lx * widthScale, droopY, archZ);
    }
    blade.rotateY(yaw);
    blade.translate(0.95, 5.75, 0);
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

function pickBiomeForRegion(
  cx: number,
  cz: number,
  salt: number,
  region?: RegionConfig
): IslandBiome {
  const r = sectorRand(cx, cz, salt);
  if (region && region.biomePool.length > 0) {
    let acc = 0;
    for (let i = 0; i < region.biomePool.length; i++) {
      acc += region.biomePool[i].weight;
      if (r <= acc) return region.biomePool[i].biome;
    }
    return region.biomePool[0].biome;
  }
  if (r < 0.20) return 'city';
  if (r < 0.36) return 'tropical';
  if (r < 0.50) return 'lagoon';
  if (r < 0.62) return 'fortress';
  if (r < 0.74) return 'ruins';
  if (r < 0.85) return 'mesa';
  if (r < 0.93) return 'volcanic';
  return 'ice';
}

function generateSectorSpecs(cx: number, cz: number, region?: RegionConfig): IslandSpec[] {
  const specs: IslandSpec[] = [];
  const count = sectorRand(cx, cz, 1) > 0.42 ? 3 : 2;
  const centerX = cx * SECTOR_SIZE;
  const centerZ = cz * SECTOR_SIZE;
  const prefixes = region?.prefixes?.length ? region.prefixes : PROCEDURAL_PREFIXES;

  for (let i = 0; i < count; i++) {
    const ox = (sectorRand(cx, cz, 10 + i * 7) - 0.5) * (SECTOR_SIZE * 0.74);
    const oz = (sectorRand(cx, cz, 11 + i * 7) - 0.5) * (SECTOR_SIZE * 0.74);
    const x = centerX + ox;
    const z = centerZ + oz;

    if (Math.abs(x) < HOME_BOUND && Math.abs(z) < HOME_BOUND) continue;
    if (specs.some((s) => Math.hypot(s.x - x, s.z - z) < 118)) continue;

    const biome = pickBiomeForRegion(cx, cz, 18 + i * 7, region);
    const radius =
      biome === 'city'
        ? 36 + sectorRand(cx, cz, 12 + i * 7) * 18
        : biome === 'lagoon'
        ? 26 + sectorRand(cx, cz, 12 + i * 7) * 18
        : 28 + sectorRand(cx, cz, 12 + i * 7) * 22;
    const peak =
      biome === 'volcanic'
        ? 32 + sectorRand(cx, cz, 13 + i * 7) * 16
        : biome === 'lagoon'
        ? 10 + sectorRand(cx, cz, 13 + i * 7) * 7
        : biome === 'ice'
        ? 26 + sectorRand(cx, cz, 13 + i * 7) * 18
        : 20 + sectorRand(cx, cz, 13 + i * 7) * 15;

    let citySize: CitySize = 'none';
    if (biome === 'city') {
      citySize = sectorRand(cx, cz, 21 + i * 7) > 0.58 ? 'capital' : 'town';
    } else if (biome === 'fortress') {
      citySize = sectorRand(cx, cz, 21 + i * 7) > 0.5 ? 'town' : 'none';
    } else if (biome === 'ice') {
      citySize = sectorRand(cx, cz, 21 + i * 7) > 0.72 ? 'village' : 'none';
    } else if (biome === 'tropical' || biome === 'lagoon' || biome === 'mesa') {
      citySize = sectorRand(cx, cz, 21 + i * 7) > 0.62 ? 'village' : 'none';
    }

    const hasFort =
      biome === 'fortress' ||
      (biome === 'city' && citySize === 'capital') ||
      (biome === 'ice' && sectorRand(cx, cz, 14 + i * 7) > 0.68) ||
      (biome === 'tropical' && sectorRand(cx, cz, 14 + i * 7) > 0.52);
    const hasDock =
      citySize !== 'none' ||
      biome === 'fortress' ||
      ((biome === 'tropical' || biome === 'lagoon') && sectorRand(cx, cz, 19 + i * 7) > 0.52);

    const seed = sectorRand(cx, cz, 15 + i * 7) * 100.0;
    const pIdx = Math.floor(sectorRand(cx, cz, 16 + i * 7) * prefixes.length);
    const suffixes = PROCEDURAL_SUFFIXES_BY_BIOME[biome];
    const sIdx = Math.floor(sectorRand(cx, cz, 17 + i * 7) * suffixes.length);
    const name = `${prefixes[pIdx]} ${suffixes[sIdx]}`;

    specs.push({ name, x, z, radius, peak, hasFort, hasDock, citySize, biome, seed });
  }

  return specs;
}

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
  };

  const islandMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainDetailMap,
    bumpMap: textures.terrainBumpMap,
    bumpScale: 0.38,
    roughness: 0.88,
    metalness: 0.03,
  });
  islandMat.customProgramCacheKey = () => 'pirate-island-terrain-v1';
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
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float washLevel = 1.25 + sin(uTime * 1.55 + vWorldPosTerrain.x * 0.14) * 0.22;
        float wetShore = 1.0 - smoothstep(0.15, washLevel, vWorldPosTerrain.y);
        float cliffStrata = sin(vWorldPosTerrain.y * 2.4 + sin(vWorldPosTerrain.x * 0.25 + vWorldPosTerrain.z * 0.25) * 1.5) * 0.5 + 0.5;
        float cliffMask = smoothstep(0.24, 0.58, vSlopeTerrain);
        diffuseColor.rgb *= mix(1.0, 0.62, wetShore);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.72 + cliffStrata * 0.34), cliffMask * 0.85);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        float washRough = 1.0 - smoothstep(0.15, 1.25 + sin(uTime * 1.55 + vWorldPosTerrain.x * 0.14) * 0.22, vWorldPosTerrain.y);
        roughnessFactor = mix(roughnessFactor, 0.22, washRough * 0.88);
        `
      );
  };

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa8a194,
    map: textures.stoneBlockMap,
    normalMap: textures.stoneBlockNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.88,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4ecdd,
    map: textures.stuccoWallMap,
    normalMap: textures.stuccoWallNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.86,
    metalness: 0.02,
  });
  const ruinStoneMat = new THREE.MeshStandardMaterial({
    color: 0x99907a,
    map: textures.stoneBlockMap,
    normalMap: textures.stoneBlockNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.92,
    metalness: 0.03,
  });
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
    normalScale: new THREE.Vector2(0.9, 0.9),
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
    color: 0xbbe8ff,
    normalMap: textures.terrainCliffNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff941a,
    emissiveIntensity: 0.6,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffa63a,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const lavaMat = new THREE.MeshStandardMaterial({
    color: 0xff6a1a,
    emissive: 0xff3b00,
    emissiveIntensity: 1.45,
    roughness: 0.45,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x5c5852,
    normalMap: textures.terrainCliffNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.90,
    metalness: 0.05,
  });

  const trunkGeo = createCurvedPalmTrunkGeo();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x735235,
    map: textures.mastWoodMap,
    normalMap: textures.mastWoodNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.90,
  });
  const crownGeo = createPalmCrownGeo();
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x6ea854,
    map: textures.palmFrondMap,
    normalMap: textures.palmFrondNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    alphaTest: 0.36,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  crownMat.customProgramCacheKey = () => 'pirate-palm-sway-v1';
  crownMat.onBeforeCompile = (shader) => {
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
        float palmPhase = 0.0;
        #ifdef USE_INSTANCING
          palmPhase = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;
        #endif
        float tipMask = clamp(length(transformed.xz - vec2(0.95, 0.0)) / 3.4, 0.0, 1.0);
        float pRate = uTime * (2.1 + uWindStrength * 2.4) + palmPhase;
        float sway = sin(pRate + transformed.x * 0.7) * (0.18 + uWindStrength * 0.28) * tipMask;
        transformed.x += sway;
        transformed.y += cos(pRate * 1.35 + transformed.z * 0.8) * (0.10 + uWindStrength * 0.16) * tipMask;
        `
      );
  };
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);

  // Shared fort & bastion citadel geometries
  const fortBaseGeo = new THREE.CylinderGeometry(3.2, 3.8, 5.8, 8);
  const fortTowerGeo = new THREE.CylinderGeometry(1.5, 2.1, 8.2, 8);
  const fortLanternGeo = new THREE.CylinderGeometry(1.05, 1.05, 1.5, 8);
  const fortRoofGeo = new THREE.ConeGeometry(1.85, 2.0, 8);

  const citadelWallGeo = new THREE.BoxGeometry(16, 4.4, 1.9);
  const citadelCornerGeo = new THREE.CylinderGeometry(2.3, 2.6, 6.2, 8);
  const citadelKeepGeo = new THREE.BoxGeometry(6.8, 7.6, 6.8);
  const flagPoleGeo = new THREE.CylinderGeometry(0.08, 0.1, 5.5, 5);
  const flagBannerGeo = new THREE.PlaneGeometry(2.8, 1.35, 10, 2);

  // Shared colonial city instanced geometries
  const houseBodyGeo = new THREE.BoxGeometry(1, 1, 1);
  houseBodyGeo.translate(0, 0.5, 0);
  const houseRoofGeo = createPitchedRoofGeo();
  const houseWinGeo = new THREE.BoxGeometry(1.04, 0.24, 0.26);
  const awningGeo = new THREE.BoxGeometry(2.6, 0.14, 2.1);

  // Cathedral / bell tower & windmill geometries
  const churchNaveGeo = new THREE.BoxGeometry(4.4, 4.2, 7.6);
  const churchTowerGeo = new THREE.BoxGeometry(2.6, 10.6, 2.6);
  const churchSpireGeo = new THREE.ConeGeometry(1.85, 4.0, 4);
  churchSpireGeo.rotateY(Math.PI / 4);
  const bellGlowGeo = new THREE.BoxGeometry(1.0, 1.8, 2.7);
  const crossVGeo = new THREE.BoxGeometry(0.22, 1.8, 0.22);
  const crossHGeo = new THREE.BoxGeometry(1.1, 0.22, 0.22);

  const millTowerGeo = new THREE.CylinderGeometry(1.1, 1.75, 6.8, 8);
  const millCapGeo = new THREE.ConeGeometry(1.3, 1.4, 8);
  const millBladeGeo = new THREE.BoxGeometry(0.55, 6.8, 0.12);

  // Shared ancient Mayan/pirate temple ruin geometries
  const ruinStep1Geo = new THREE.BoxGeometry(10.5, 2.2, 10.5);
  const ruinStep2Geo = new THREE.BoxGeometry(7.2, 2.0, 7.2);
  const ruinTopGeo = new THREE.BoxGeometry(4.2, 2.4, 4.2);
  const ruinPillarGeo = new THREE.CylinderGeometry(0.45, 0.52, 4.8, 6);

  // Shared ice crystal spire & drifting sea ice floe geometries
  const iceSpireGeo = new THREE.ConeGeometry(1.6, 6.5, 5);
  const iceFloeGeo = new THREE.CylinderGeometry(3.4, 3.8, 0.9, 7);
  const iceFloeMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4fb,
    roughness: 0.42,
    metalness: 0.06,
  });

  // Shared wooden harbor pier + lantern post geometries
  const dockDeckGeo = new THREE.BoxGeometry(3.6, 0.38, 12.0);
  const dockCrossGeo = new THREE.BoxGeometry(6.8, 0.34, 3.0);
  const dockPostGeo = new THREE.CylinderGeometry(0.22, 0.24, 3.6, 6);
  const lanternPostGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5);
  const lanternBulbGeo = new THREE.BoxGeometry(0.42, 0.5, 0.42);

  // Shared glowing volcanic caldera pool geometry
  const lavaPoolGeo = new THREE.CircleGeometry(4.6, 12);
  lavaPoolGeo.rotateX(-Math.PI / 2);

  // Shared harbor seawall promenade block
  const seawallGeo = new THREE.BoxGeometry(8.2, 2.8, 1.6);

  sharedGeometries.push(
    trunkGeo,
    crownGeo,
    rockGeo,
    fortBaseGeo,
    fortTowerGeo,
    fortLanternGeo,
    fortRoofGeo,
    citadelWallGeo,
    citadelCornerGeo,
    citadelKeepGeo,
    flagPoleGeo,
    flagBannerGeo,
    houseBodyGeo,
    houseRoofGeo,
    houseWinGeo,
    awningGeo,
    churchNaveGeo,
    churchTowerGeo,
    churchSpireGeo,
    bellGlowGeo,
    crossVGeo,
    crossHGeo,
    millTowerGeo,
    millCapGeo,
    millBladeGeo,
    ruinStep1Geo,
    ruinStep2Geo,
    ruinTopGeo,
    ruinPillarGeo,
    iceSpireGeo,
    iceFloeGeo,
    dockDeckGeo,
    dockCrossGeo,
    dockPostGeo,
    lanternPostGeo,
    lanternBulbGeo,
    lavaPoolGeo,
    seawallGeo
  );
  sharedMaterials.push(
    islandMat,
    stoneMat,
    wallMat,
    ruinStoneMat,
    roofMat,
    houseRoofMat,
    dockWoodMat,
    awningMat,
    goldMat,
    flagCrimsonMat,
    iceCrystalMat,
    iceFloeMat,
    beaconMat,
    windowGlowMat,
    lavaMat,
    rockMat,
    trunkMat,
    crownMat
  );
  beaconMats.push(beaconMat, windowGlowMat, lavaMat);

  const WALL_PALETTE = [0xf0e4ce, 0xe8c488, 0xdfb292, 0xd4e2dc, 0xebd9c5, 0xd99b7b];
  const ROOF_PALETTE = [0x9e3b24, 0x852d1a, 0xb04e28, 0x61443a, 0x7c3322];
  const AWNING_PALETTE = [0xb91c1c, 0xd97706, 0x0e7490, 0x15803d];

  const segs = isLowSpec ? 32 : 42;
  const buildChunkFromSpecs = (specs: IslandSpec[]): SectorChunk => {
    const chunkGroup = new THREE.Group();
    const chunkIslands: IslandCollider[] = [];
    const chunkGeos: THREE.BufferGeometry[] = [];
    const palmTransforms: { pos: THREE.Vector3; scale: number; rot: number }[] = [];
    const rockTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number }[] = [];
    const iceTransforms: { pos: THREE.Vector3; scale: THREE.Vector3; rot: number }[] = [];

    const houseTransforms: {
      pos: THREE.Vector3;
      scale: THREE.Vector3;
      rot: number;
      wallColor: number;
      roofColor: number;
      hasGlow: boolean;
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
      });

      const harborAngle = spec.seed * 1.3;

      // Palms (skipped on ice islands, sparse on volcanic/mesa)
      if (spec.biome !== 'ice') {
        const treeCount =
          spec.biome === 'volcanic' || spec.biome === 'mesa'
            ? isLowSpec
              ? 3
              : 5
            : spec.biome === 'city'
            ? isLowSpec
              ? 5
              : 9
            : spec.biome === 'lagoon'
            ? isLowSpec
              ? 10
              : 18
            : isLowSpec
            ? 8
            : 14;
        for (let t = 0; t < treeCount; t++) {
          const ang = (t / treeCount) * Math.PI * 2 + spec.seed * 0.55;
          // Keep harbor clearing open on city islands
          if (spec.citySize !== 'none' && Math.abs(Math.atan2(Math.sin(ang - harborAngle), Math.cos(ang - harborAngle))) < 0.72) {
            continue;
          }
          const dist = spec.radius * (0.38 + ((t * 17) % 10) * 0.025);
          const lx = Math.cos(ang) * dist;
          const lz = Math.sin(ang) * dist;
          const { y } = sampleIslandHeight(lx, lz, spec.radius, spec.peak, spec.seed, spec.biome);
          if (y < 1.2) continue;
          palmTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.15, spec.z + lz),
            scale: 0.8 + ((t * 13) % 10) * 0.045,
            rot: ang + t * 0.8,
          });
        }
      }

      // Coastal boulders
      const rockCount = spec.biome === 'volcanic' || spec.biome === 'mesa' ? (isLowSpec ? 8 : 13) : isLowSpec ? 5 : 8;
      for (let r = 0; r < rockCount; r++) {
        const ang = (r / rockCount) * Math.PI * 2 + idx * 1.1 + spec.seed * 0.2;
        if (spec.hasDock && Math.abs(Math.atan2(Math.sin(ang - (Math.PI * 0.5 - harborAngle)), Math.cos(ang - (Math.PI * 0.5 - harborAngle)))) < 0.32) {
          continue;
        }
        const dist = spec.radius * (0.94 + ((r * 7) % 5) * 0.04);
        rockTransforms.push({
          pos: new THREE.Vector3(spec.x + Math.cos(ang) * dist, 0.35, spec.z + Math.sin(ang) * dist),
          scale: new THREE.Vector3(
            1.8 + (r % 3) * 0.9,
            1.4 + (r % 2) * 1.2,
            1.6 + ((r + 1) % 3) * 0.8
          ),
          rot: ang,
        });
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

      // Full 4-corner stone bastion citadel on Fortress islands
      if (spec.biome === 'fortress') {
        const citGroup = new THREE.Group();
        const { y: cy } = sampleIslandHeight(0, 0, spec.radius, spec.peak, spec.seed, spec.biome);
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
          citGroup.add(w);
        });
        [
          [-8, -8],
          [8, -8],
          [-8, 8],
          [8, 8],
        ].forEach(([cxp, czp]) => {
          const tower = new THREE.Mesh(citadelCornerGeo, stoneMat);
          tower.position.set(cxp, 2.9, czp);
          citGroup.add(tower);
        });
        const keep = new THREE.Mesh(citadelKeepGeo, stoneMat);
        keep.position.set(0, 3.8, 0);
        const keepRoof = new THREE.Mesh(fortRoofGeo, roofMat);
        keepRoof.scale.set(2.4, 1.4, 2.4);
        keepRoof.position.set(0, 8.8, 0);
        const lantern = new THREE.Mesh(fortLanternGeo, beaconMat);
        lantern.position.set(0, 10.6, 0);
        const pole = new THREE.Mesh(flagPoleGeo, dockWoodMat);
        pole.position.set(6.5, 8.2, 6.5);
        const flag = new THREE.Mesh(flagBannerGeo, flagCrimsonMat);
        flag.position.set(7.9, 10.1, 6.5);
        citGroup.add(keep, keepRoof, lantern, pole, flag);

        citGroup.position.set(spec.x, Math.max(4.2, cy - 0.8), spec.z);
        citGroup.rotation.y = spec.seed * 0.45;
        chunkGroup.add(citGroup);
      } else if (spec.hasFort) {
        // Coastal lighthouse bastion fort
        const fx = spec.radius * 0.24;
        const fz = spec.radius * 0.20;
        const { y: fy } = sampleIslandHeight(fx, fz, spec.radius, spec.peak, spec.seed, spec.biome);
        const fortGroup = new THREE.Group();
        const base = new THREE.Mesh(fortBaseGeo, stoneMat);
        base.position.y = 2.9;
        const tower = new THREE.Mesh(fortTowerGeo, stoneMat);
        tower.position.set(0, 7.6, 0);
        const lantern = new THREE.Mesh(fortLanternGeo, beaconMat);
        lantern.position.set(0, 12.1, 0);
        const roof = new THREE.Mesh(fortRoofGeo, roofMat);
        roof.position.set(0, 13.7, 0);
        fortGroup.add(base, tower, lantern, roof);
        fortGroup.position.set(spec.x + fx, Math.max(2.0, fy - 0.6), spec.z + fz);
        chunkGroup.add(fortGroup);
      }

      // Colonial 3D Coastal City / Town / Village
      if (spec.citySize !== 'none') {
        const houseCount =
          spec.citySize === 'capital'
            ? isLowSpec
              ? 18
              : 32
            : spec.citySize === 'town'
            ? isLowSpec
              ? 11
              : 20
            : isLowSpec
            ? 5
            : 9;

        const spreadArc = spec.citySize === 'capital' ? 2.1 : spec.citySize === 'town' ? 1.65 : 1.15;
        for (let h = 0; h < houseCount; h++) {
          const frac = houseCount > 1 ? h / (houseCount - 1) - 0.5 : 0;
          const row = h % 3;
          const ang =
            harborAngle +
            frac * spreadArc +
            Math.sin(h * 2.1 + spec.seed) * 0.08;
          const dist = spec.radius * (0.38 + row * 0.14 + ((h * 7) % 5) * 0.015);
          const lx = Math.sin(ang) * dist;
          const lz = Math.cos(ang) * dist;
          const { y } = sampleIslandHeight(lx, lz, spec.radius, spec.peak, spec.seed, spec.biome);
          if (y < 1.2) continue;

          const w = 2.6 + ((h * 13) % 4) * 0.68;
          const d = 2.4 + ((h * 7) % 4) * 0.62;
          const tall =
            spec.citySize === 'capital' && row === 0
              ? 3.8 + (h % 3) * 1.1
              : 2.3 + ((h * 5) % 3) * 1.05;

          const wallColor = WALL_PALETTE[(h + Math.floor(spec.seed)) % WALL_PALETTE.length];
          const roofColor = ROOF_PALETTE[(h * 3 + Math.floor(spec.seed)) % ROOF_PALETTE.length];

          houseTransforms.push({
            pos: new THREE.Vector3(spec.x + lx, y - 0.45, spec.z + lz),
            scale: new THREE.Vector3(w, tall, d),
            rot: ang + ((h % 3) - 1) * 0.12,
            wallColor,
            roofColor,
            hasGlow: h % 2 === 0 || spec.citySize === 'capital',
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
                color: AWNING_PALETTE[(h + idx) % AWNING_PALETTE.length],
              });
            }
          }
        }

        // Harbor Seawall Quay blocks curving in front of town/capital
        if (spec.citySize === 'capital' || spec.citySize === 'town') {
          const wallCount = spec.citySize === 'capital' ? 5 : 3;
          for (let sw = 0; sw < wallCount; sw++) {
            const f = wallCount > 1 ? sw / (wallCount - 1) - 0.5 : 0;
            const ang = harborAngle + f * 0.95;
            const dist = spec.radius * 0.80;
            const lx = Math.sin(ang) * dist;
            const lz = Math.cos(ang) * dist;
            const wall = new THREE.Mesh(seawallGeo, stoneMat);
            wall.position.set(spec.x + lx, 1.15, spec.z + lz);
            wall.rotation.y = ang;
            chunkGroup.add(wall);
          }
        }

        // Cathedral / Clocktower centerpiece for towns and capitals
        if (spec.citySize === 'capital' || spec.citySize === 'town') {
          const cDist = spec.radius * 0.34;
          const cxLocal = Math.sin(harborAngle) * cDist;
          const czLocal = Math.cos(harborAngle) * cDist;
          const { y: cy } = sampleIslandHeight(cxLocal, czLocal, spec.radius, spec.peak, spec.seed, spec.biome);

          const church = new THREE.Group();
          const nave = new THREE.Mesh(churchNaveGeo, wallMat);
          nave.position.y = 2.1;
          const naveRoof = new THREE.Mesh(houseRoofGeo, roofMat);
          naveRoof.scale.set(6.2, 2.2, 10.6);
          naveRoof.position.y = 4.2;
          const tower = new THREE.Mesh(churchTowerGeo, wallMat);
          tower.position.set(0, 5.3, 3.2);
          const bellWin = new THREE.Mesh(bellGlowGeo, windowGlowMat);
          bellWin.position.set(0, 8.8, 3.2);
          const spire = new THREE.Mesh(churchSpireGeo, roofMat);
          spire.position.set(0, 12.6, 3.2);
          const crossV = new THREE.Mesh(crossVGeo, goldMat);
          crossV.position.set(0, 15.1, 3.2);
          const crossH = new THREE.Mesh(crossHGeo, goldMat);
          crossH.position.set(0, 15.4, 3.2);
          church.add(nave, naveRoof, tower, bellWin, spire, crossV, crossH);

          church.position.set(spec.x + cxLocal, Math.max(2.2, cy - 0.5), spec.z + czLocal);
          church.rotation.y = harborAngle;
          chunkGroup.add(church);
        }

        // Coastal Windmill on capital islands
        if (spec.citySize === 'capital') {
          const mAng = harborAngle - 0.85;
          const mDist = spec.radius * 0.48;
          const mx = Math.sin(mAng) * mDist;
          const mz = Math.cos(mAng) * mDist;
          const { y: my } = sampleIslandHeight(mx, mz, spec.radius, spec.peak, spec.seed, spec.biome);

          const mill = new THREE.Group();
          const mTower = new THREE.Mesh(millTowerGeo, wallMat);
          mTower.position.y = 3.4;
          const mCap = new THREE.Mesh(millCapGeo, roofMat);
          mCap.position.y = 7.4;
          const blade1 = new THREE.Mesh(millBladeGeo, dockWoodMat);
          blade1.position.set(0, 5.8, 1.35);
          blade1.rotation.z = 0.35;
          const blade2 = new THREE.Mesh(millBladeGeo, dockWoodMat);
          blade2.position.set(0, 5.8, 1.35);
          blade2.rotation.z = 0.35 + Math.PI / 2;
          mill.add(mTower, mCap, blade1, blade2);

          mill.position.set(spec.x + mx, Math.max(2.2, my - 0.5), spec.z + mz);
          mill.rotation.y = mAng;
          chunkGroup.add(mill);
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

      // Wooden harbor pier with glowing amber lanterns
      if (spec.hasDock) {
        const dockGroup = new THREE.Group();
        const deck = new THREE.Mesh(dockDeckGeo, dockWoodMat);
        deck.position.y = 1.15;
        dockGroup.add(deck);

        if (spec.citySize === 'capital' || spec.citySize === 'town') {
          const cross = new THREE.Mesh(dockCrossGeo, dockWoodMat);
          cross.position.set(0, 1.16, 4.9);
          dockGroup.add(cross);
        }

        [-1.45, 1.45].forEach((px) => {
          [-4.8, 0, 4.8].forEach((pz) => {
            const post = new THREE.Mesh(dockPostGeo, dockWoodMat);
            post.position.set(px, 0.25, pz);
            dockGroup.add(post);
          });
        });

        // Harbor lantern posts illuminating the pier at night
        const lp = new THREE.Mesh(lanternPostGeo, dockWoodMat);
        lp.position.set(1.45, 2.75, 4.8);
        const lb = new THREE.Mesh(lanternBulbGeo, beaconMat);
        lb.position.set(1.45, 4.35, 4.8);
        dockGroup.add(lp, lb);

        const distDock = spec.radius * 0.96;
        dockGroup.position.set(
          spec.x + Math.sin(harborAngle) * distDock,
          0,
          spec.z + Math.cos(harborAngle) * distDock
        );
        dockGroup.rotation.y = harborAngle;
        chunkGroup.add(dockGroup);
      }
    });

    // Instanced colonial city houses (walls + pitched roofs + glowing windows)
    if (houseTransforms.length > 0) {
      const walls = new THREE.InstancedMesh(houseBodyGeo, wallMat, houseTransforms.length);
      const roofs = new THREE.InstancedMesh(houseRoofGeo, houseRoofMat, houseTransforms.length);
      const glowList = houseTransforms.filter((h) => h.hasGlow);
      const windows =
        glowList.length > 0
          ? new THREE.InstancedMesh(houseWinGeo, windowGlowMat, glowList.length)
          : null;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let gIdx = 0;

      houseTransforms.forEach((h, i) => {
        dummy.position.copy(h.pos);
        dummy.rotation.set(0, h.rot, 0);
        dummy.scale.copy(h.scale);
        dummy.updateMatrix();
        walls.setMatrixAt(i, dummy.matrix);
        tint.setHex(h.wallColor);
        walls.setColorAt(i, tint);

        dummy.position.set(h.pos.x, h.pos.y + h.scale.y, h.pos.z);
        dummy.scale.set(h.scale.x * 1.16, 1.35 + h.scale.y * 0.14, h.scale.z * 1.16);
        dummy.updateMatrix();
        roofs.setMatrixAt(i, dummy.matrix);
        tint.setHex(h.roofColor);
        roofs.setColorAt(i, tint);

        if (windows && h.hasGlow) {
          dummy.position.set(h.pos.x, h.pos.y + h.scale.y * 0.62, h.pos.z);
          dummy.scale.set(h.scale.x * 0.98, 1.0, h.scale.z * 1.18);
          dummy.updateMatrix();
          windows.setMatrixAt(gIdx++, dummy.matrix);
        }
      });

      walls.instanceMatrix.needsUpdate = true;
      roofs.instanceMatrix.needsUpdate = true;
      if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
      if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
      walls.computeBoundingSphere();
      roofs.computeBoundingSphere();
      chunkGroup.add(walls, roofs);

      if (windows) {
        windows.instanceMatrix.needsUpdate = true;
        windows.computeBoundingSphere();
        chunkGroup.add(windows);
      }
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
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        crowns.setMatrixAt(i, dummy.matrix);
        tint.setHSL(0.29 + ((i % 5) - 2) * 0.015, 0.46, 0.34 + (i % 3) * 0.045);
        crowns.setColorAt(i, tint);
      });

      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      chunkGroup.add(trunks, crowns);
    }

    if (rockTransforms.length > 0) {
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
      const dummy = new THREE.Object3D();
      rockTransforms.forEach((r, i) => {
        dummy.position.copy(r.pos);
        dummy.rotation.set(0.2 * i, r.rot, 0.15 * i);
        dummy.scale.copy(r.scale);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      });
      rocks.instanceMatrix.needsUpdate = true;
      rocks.computeBoundingSphere();
      chunkGroup.add(rocks);
    }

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

  const homeSpecs = region ? region.homeIslands : HOME_ISLAND_SPECS;
  const homeChunk = buildChunkFromSpecs(homeSpecs);
  const loadedChunks = new Map<string, SectorChunk>();
  let homeAttached = true;
  group.add(homeChunk.group);

  const rebuildIslandList = (): void => {
    islands.length = 0;
    if (homeAttached) {
      islands.push(...homeChunk.islands);
    }
    loadedChunks.forEach((ch) => {
      islands.push(...ch.islands);
    });
  };

  let lastSectorX = Number.NaN;
  let lastSectorZ = Number.NaN;

  const update = (playerX: number, playerZ: number): boolean => {
    const cx = Math.round(playerX / SECTOR_SIZE);
    const cz = Math.round(playerZ / SECTOR_SIZE);
    if (cx === lastSectorX && cz === lastSectorZ) return false;
    lastSectorX = cx;
    lastSectorZ = cz;

    let changed = false;

    const nearHome = Math.abs(cx) <= 2 && Math.abs(cz) <= 2;
    if (nearHome !== homeAttached) {
      homeAttached = nearHome;
      if (nearHome) group.add(homeChunk.group);
      else group.remove(homeChunk.group);
      changed = true;
    }

    const activeRadius = isLowSpec ? 1 : 2;
    const neededKeys = new Set<string>();
    for (let dx = -activeRadius; dx <= activeRadius; dx++) {
      for (let dz = -activeRadius; dz <= activeRadius; dz++) {
        const sx = cx + dx;
        const sz = cz + dz;
        if (sx === 0 && sz === 0) continue;
        const key = `${sx},${sz}`;
        neededKeys.add(key);

        if (!loadedChunks.has(key)) {
          const specs = generateSectorSpecs(sx, sz, region);
          const chunk = buildChunkFromSpecs(specs);
          loadedChunks.set(key, chunk);
          group.add(chunk.group);
          changed = true;
        }
      }
    }

    for (const [key, chunk] of loadedChunks.entries()) {
      if (!neededKeys.has(key)) {
        group.remove(chunk.group);
        chunk.geometries.forEach((g) => g.dispose());
        loadedChunks.delete(key);
        changed = true;
      }
    }

    if (changed) {
      rebuildIslandList();
    }
    return changed;
  };

  update(0, 0);

  return {
    group,
    islands,
    beaconLights,
    beaconMats,
    update,
    updateWind: (elapsed: number, stormFactor: number) => {
      worldWindUniforms.uTime.value = elapsed;
      worldWindUniforms.uWindStrength.value = 0.35 + stormFactor * 0.75;
    },
    dispose: () => {
      homeChunk.geometries.forEach((g) => g.dispose());
      loadedChunks.forEach((ch) => ch.geometries.forEach((g) => g.dispose()));
      sharedGeometries.forEach((g) => g.dispose());
      sharedMaterials.forEach((m) => m.dispose());
    },
  };
}

export function createLootCrateMesh(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0x78350f,
    emissiveIntensity: 0.5,
    metalness: 0.85,
    roughness: 0.25,
  });

  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 1.5), woodMat);
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.28, 1.56), goldMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 8), woodMat);
  barrel.position.set(1.05, -0.1, 0.3);
  barrel.rotation.z = 0.35;
  g.add(crate, band, barrel);
  return g;
}
