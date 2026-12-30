import {
  CARIBBEAN_CONTINENTS,
  CARIBBEAN_CURATED_ISLANDS,
  buildArchipelagoSpecs,
  type CitySize,
  type ContinentSpec,
  type IslandBiome,
} from './worldBuilder';
import { FORT_DEFS } from './fortCapture';
import type { WeatherType } from './shipsData';

export type WorldRegionId = 'caribbean' | 'arctic' | 'volcanic' | 'mesa' | 'ruins';

export interface RegionIslandSpec {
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

export interface RegionConfig {
  id: WorldRegionId;
  name: string;
  subtitle: string;
  description: string;
  badge: string;
  accentHex: string;
  mapBgHex: string;
  dangerLevel: number; // 1..5
  spawnX: number;
  spawnZ: number;
  defaultWeather: WeatherType;
  defaultTimeOfDay: number;
  forcedCold: number; // 1.0 = permanent 100% snowfall & polar atmosphere
  oceanDeepHex: number;
  oceanShallowHex: number;
  oceanCrestHex: number;
  oceanClarity: number;     // 0.35..1.0 (tropical crystal clarity vs dense Arctic/stormy sea)
  oceanWaveBoost: number;   // 1.0..1.55 (wave height multiplier, e.g. Arctic heavy swells)
  oceanColdReflect: number; // 0.0..1.0 (icy steel sky reflection tint)
  skyTintHex: number;
  skyTintStrength: number;
  fogBoost: number;
  /** Biome distribution for archipelago islands in this region. */
  biomePool: { biome: IslandBiome; weight: number }[];
  /** Curated unique 20,000m x 20,000m archipelago map for this region. */
  homeIslands: RegionIslandSpec[];
  /** Massive multi-lobe flanking continents framing outer sea straits & grand ports. */
  continents?: ContinentSpec[];
  /** Prefix word bank for islands in this region. */
  prefixes: string[];
  /** If true, spawn extra drifting sea ice floes around every island. */
  allIceFloes?: boolean;
}

const ARCTIC_CONTINENTS: ContinentSpec[] = [
  {
    name: 'Grönland Kıtası',
    cityName: 'Thule Buz Limanı',
    x: -7400,
    z: -4400,
    rot: 0.42,
    biome: 'ice',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: 0.85,
    harborOffsetX: 54,
    harborOffsetZ: 68,
    seed: 801.5,
    lobes: [
      { ox: -145, oz: -20, rx: 110, rz: 78, peak: 52 },
      { ox: -40, oz: -12, rx: 118, rz: 84, peak: 62 },
      { ox: 74, oz: 0, rx: 102, rz: 74, peak: 46 },
      { ox: 156, oz: 22, rx: 78, rz: 58, peak: 34 },
    ],
  },
  {
    name: 'Kuzey Kıtası',
    cityName: 'Ayaz Hisarı',
    x: 7400,
    z: 4400,
    rot: -1.35,
    biome: 'ice',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: -1.65,
    harborOffsetX: -72,
    harborOffsetZ: -18,
    seed: 823.2,
    lobes: [
      { ox: -122, oz: -12, rx: 98, rz: 72, peak: 48 },
      { ox: -18, oz: 12, rx: 114, rz: 82, peak: 64 },
      { ox: 92, oz: -8, rx: 94, rz: 66, peak: 44 },
    ],
  },
];

const VOLCANIC_CONTINENTS: ContinentSpec[] = [
  {
    name: 'Ateş Kıtası',
    cityName: 'Kor Hisarı Limanı',
    x: 7450,
    z: -4400,
    rot: -0.92,
    biome: 'volcanic',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: -1.95,
    harborOffsetX: -72,
    harborOffsetZ: 34,
    seed: 845.7,
    lobes: [
      { ox: -128, oz: 18, rx: 96, rz: 72, peak: 52 },
      { ox: -22, oz: -18, rx: 116, rz: 80, peak: 68 },
      { ox: 88, oz: 8, rx: 102, rz: 70, peak: 56 },
    ],
  },
  {
    name: 'Obsidyen Kıtası',
    cityName: 'Kömür Rıhtımı',
    x: -7400,
    z: 4400,
    rot: 0.76,
    biome: 'volcanic',
    citySize: 'village',
    hasFort: true,
    hasDock: true,
    harborAngle: 1.85,
    harborOffsetX: 68,
    harborOffsetZ: -46,
    seed: 862.4,
    lobes: [
      { ox: -110, oz: -18, rx: 92, rz: 66, peak: 46 },
      { ox: 0, oz: 10, rx: 104, rz: 76, peak: 58 },
      { ox: 96, oz: -6, rx: 84, rz: 62, peak: 42 },
    ],
  },
];

const MESA_CONTINENTS: ContinentSpec[] = [
  {
    name: 'Kızıl Kıta',
    cityName: 'Yeni İspanya Limanı',
    x: -7400,
    z: -4400,
    rot: 0.52,
    biome: 'mesa',
    citySize: 'capital',
    hasFort: true,
    hasDock: true,
    harborAngle: 0.96,
    harborOffsetX: 64,
    harborOffsetZ: 56,
    seed: 881.9,
    lobes: [
      { ox: -135, oz: -16, rx: 104, rz: 74, peak: 42 },
      { ox: -25, oz: 8, rx: 112, rz: 80, peak: 50 },
      { ox: 88, oz: -14, rx: 96, rz: 68, peak: 38 },
    ],
  },
  {
    name: 'Altın Yarımada',
    cityName: 'Altın Rıhtım',
    x: 7450,
    z: 4400,
    rot: -0.68,
    biome: 'city',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: -2.25,
    harborOffsetX: -62,
    harborOffsetZ: -48,
    seed: 894.1,
    lobes: [
      { ox: -115, oz: 12, rx: 94, rz: 70, peak: 38 },
      { ox: -10, oz: -12, rx: 108, rz: 76, peak: 44 },
      { ox: 94, oz: 16, rx: 86, rz: 62, peak: 32 },
    ],
  },
];

const RUINS_CONTINENTS: ContinentSpec[] = [
  {
    name: 'Maya Kıtası',
    cityName: 'Tulum Limanı',
    x: -7450,
    z: 4400,
    rot: 1.24,
    biome: 'ruins',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: 1.48,
    harborOffsetX: 74,
    harborOffsetZ: 22,
    seed: 912.6,
    lobes: [
      { ox: -128, oz: -14, rx: 98, rz: 72, peak: 42 },
      { ox: -24, oz: 12, rx: 112, rz: 78, peak: 52 },
      { ox: 88, oz: -10, rx: 94, rz: 66, peak: 38 },
    ],
  },
  {
    name: 'Antik Yarımada',
    cityName: 'Zümrüt İskele',
    x: 7400,
    z: -4400,
    rot: -0.78,
    biome: 'tropical',
    citySize: 'town',
    hasFort: true,
    hasDock: true,
    harborAngle: -2.08,
    harborOffsetX: -66,
    harborOffsetZ: 48,
    seed: 934.3,
    lobes: [
      { ox: -112, oz: 10, rx: 92, rz: 68, peak: 40 },
      { ox: -6, oz: -14, rx: 106, rz: 74, peak: 48 },
      { ox: 92, oz: 14, rx: 84, rz: 60, peak: 34 },
    ],
  },
];

const CARIBBEAN_PREFIXES = ['Altın', 'Mercan', 'Zümrüt', 'Korsan', 'Güneş', 'Şeker', 'Palmiye', 'Kraliyet', 'Rüzgar', 'Aziz'];
const CARIBBEAN_BIOME_POOL: { biome: IslandBiome; weight: number }[] = [
  { biome: 'city', weight: 0.25 },
  { biome: 'tropical', weight: 0.27 },
  { biome: 'lagoon', weight: 0.22 },
  { biome: 'fortress', weight: 0.14 },
  { biome: 'ruins', weight: 0.08 },
  { biome: 'volcanic', weight: 0.04 },
];

const ARCTIC_PREFIXES = ['Kuzey', 'Kırağı', 'Buzul', 'Karlı', 'Beyaz', 'Donmuş', 'Fiyort', 'Ayaz', 'Kristal', 'Kutup'];
const ARCTIC_BIOME_POOL: { biome: IslandBiome; weight: number }[] = [{ biome: 'ice', weight: 1.0 }];

const VOLCANIC_PREFIXES = ['Ateşli', 'Kül', 'Karakaya', 'Ejder', 'Kor', 'Lav', 'Dumanlı', 'Demir', 'Kızgın', 'Siyah'];
const VOLCANIC_BIOME_POOL: { biome: IslandBiome; weight: number }[] = [
  { biome: 'volcanic', weight: 0.78 },
  { biome: 'fortress', weight: 0.22 },
];

const MESA_PREFIXES = ['Kızıl', 'Bakır', 'Güneş', 'Kanyon', 'Kum', 'Altın', 'Sarı', 'Sıcak', 'Toprak', 'Kervan'];
const MESA_BIOME_POOL: { biome: IslandBiome; weight: number }[] = [
  { biome: 'mesa', weight: 0.70 },
  { biome: 'city', weight: 0.18 },
  { biome: 'fortress', weight: 0.12 },
];

const RUINS_PREFIXES = ['Kayıp', 'Antik', 'Sisli', 'Zümrüt', 'Gizemli', 'Eski', 'Sessiz', 'Karanlık', 'Kutsal', 'Yosunlu'];
const RUINS_BIOME_POOL: { biome: IslandBiome; weight: number }[] = [
  { biome: 'ruins', weight: 0.72 },
  { biome: 'lagoon', weight: 0.18 },
  { biome: 'tropical', weight: 0.10 },
];

export const WORLD_REGIONS: RegionConfig[] = [
  {
    id: 'caribbean',
    name: 'Karayip Denizi',
    subtitle: 'Turkuaz Sular & Liman Şehirleri',
    description:
      'Güneşli tropikal takımadalar, büyük koloni şehirleri, kaleler ve geniş açık deniz savaş alanları.',
    badge: 'Liman Şehirleri',
    accentHex: '#f59e0b',
    mapBgHex: '#0b2a3c',
    dangerLevel: 2,
    spawnX: 0,
    spawnZ: 15,
    defaultWeather: 'clear',
    defaultTimeOfDay: 0.62,
    forcedCold: 0,
    oceanDeepHex: 0x001b2e,
    oceanShallowHex: 0x0077b6,
    oceanCrestHex: 0x0096c7,
    oceanClarity: 1.0,
    oceanWaveBoost: 1.0,
    oceanColdReflect: 0.0,
    skyTintHex: 0x8bcbe8,
    skyTintStrength: 0.0,
    fogBoost: 0.0,
    biomePool: CARIBBEAN_BIOME_POOL,
    prefixes: CARIBBEAN_PREFIXES,
    continents: CARIBBEAN_CONTINENTS,
    homeIslands: buildArchipelagoSpecs({
      curated: CARIBBEAN_CURATED_ISLANDS,
      continents: CARIBBEAN_CONTINENTS,
      forts: FORT_DEFS,
      biomePool: CARIBBEAN_BIOME_POOL,
      prefixes: CARIBBEAN_PREFIXES,
      seedBase: 17,
      targetCount: 30,
    }),
  },
  {
    id: 'arctic',
    name: 'Buz Denizi',
    subtitle: 'Tamamen Buzul, Kar & Buz Dağları',
    description:
      'Baştan sona donmuş kutup suları! Her ada karlı buzul, yüzen buz kütleleri ve kesintisiz kar yağışı.',
    badge: '100% Kar & Buz',
    accentHex: '#38bdf8',
    mapBgHex: '#0c2238',
    dangerLevel: 4,
    spawnX: 0,
    spawnZ: 0,
    defaultWeather: 'clear',
    defaultTimeOfDay: 0.48,
    forcedCold: 1.0,
    oceanDeepHex: 0x0a2239,
    oceanShallowHex: 0x163d5c,
    oceanCrestHex: 0x3b7a9e,
    oceanClarity: 0.42,
    oceanWaveBoost: 1.48,
    oceanColdReflect: 1.0,
    skyTintHex: 0xc8e4f5,
    skyTintStrength: 0.42,
    fogBoost: 0.00028,
    allIceFloes: true,
    biomePool: ARCTIC_BIOME_POOL,
    prefixes: ARCTIC_PREFIXES,
    continents: ARCTIC_CONTINENTS,
    homeIslands: buildArchipelagoSpecs({
      curated: [
        { name: 'Kuzey Limanı', x: -2450, z: -2400, radius: 58, peak: 30, hasFort: true, hasDock: true, citySize: 'town', biome: 'ice', seed: 201.4 },
        { name: 'Buzul Fiyordu', x: 2650, z: -2350, radius: 64, peak: 42, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 207.9 },
        { name: 'Buz Kalesi', x: -2400, z: 2450, radius: 60, peak: 35, hasFort: true, hasDock: true, citySize: 'village', biome: 'ice', seed: 219.6 },
        { name: 'Kuzey Tacı', x: 2600, z: 2550, radius: 60, peak: 34, hasFort: true, hasDock: true, citySize: 'town', biome: 'ice', seed: 274.1 },
      ],
      continents: ARCTIC_CONTINENTS,
      forts: FORT_DEFS,
      biomePool: ARCTIC_BIOME_POOL,
      prefixes: ARCTIC_PREFIXES,
      seedBase: 211,
      targetCount: 28,
    }),
  },
  {
    id: 'volcanic',
    name: 'Ateş Boğazı',
    subtitle: 'Lav Volkanları & Koyu Kayalıklar',
    description:
      'Dumanı tüten volkanik zirveler, parlayan krater lav gölleri, demir kaleler ve tehlikeli sular.',
    badge: 'Volkanik Bölge',
    accentHex: '#f97316',
    mapBgHex: '#231312',
    dangerLevel: 5,
    spawnX: 0,
    spawnZ: 0,
    defaultWeather: 'storm',
    defaultTimeOfDay: 0.72,
    forcedCold: 0,
    oceanDeepHex: 0x0d1b26,
    oceanShallowHex: 0x1e4652,
    oceanCrestHex: 0x26636e,
    oceanClarity: 0.58,
    oceanWaveBoost: 1.28,
    oceanColdReflect: 0.25,
    skyTintHex: 0x8f5133,
    skyTintStrength: 0.36,
    fogBoost: 0.00026,
    biomePool: VOLCANIC_BIOME_POOL,
    prefixes: VOLCANIC_PREFIXES,
    continents: VOLCANIC_CONTINENTS,
    homeIslands: buildArchipelagoSpecs({
      curated: [
        { name: 'Ejder Volkanı', x: 2550, z: -2450, radius: 64, peak: 46, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 301.2 },
        { name: 'Siyah İnci Boğazı', x: -2550, z: -2400, radius: 60, peak: 40, hasFort: true, hasDock: true, citySize: 'none', biome: 'volcanic', seed: 307.5 },
        { name: 'Kül Kalesi', x: -2400, z: 2500, radius: 58, peak: 34, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 314.1 },
        { name: 'Cehennem Kayası', x: 2650, z: 2500, radius: 62, peak: 47, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 383.8 },
      ],
      continents: VOLCANIC_CONTINENTS,
      forts: FORT_DEFS,
      biomePool: VOLCANIC_BIOME_POOL,
      prefixes: VOLCANIC_PREFIXES,
      seedBase: 313,
      targetCount: 28,
    }),
  },
  {
    id: 'mesa',
    name: 'Kızıl Kanyon Denizi',
    subtitle: 'Çöl Platoları & Ticaret Şehirleri',
    description:
      'Kızıl kaya kanyonları, basamaklı masa tepeleri, altın rengi gün batımları ve surlarla çevrili ticaret limanları.',
    badge: 'Kanyon & Hisar',
    accentHex: '#ea580c',
    mapBgHex: '#281a14',
    dangerLevel: 3,
    spawnX: 0,
    spawnZ: 0,
    defaultWeather: 'clear',
    defaultTimeOfDay: 0.70,
    forcedCold: 0,
    oceanDeepHex: 0x00243d,
    oceanShallowHex: 0x0077b6,
    oceanCrestHex: 0x0096c7,
    oceanClarity: 0.92,
    oceanWaveBoost: 1.04,
    oceanColdReflect: 0.0,
    skyTintHex: 0xf2b574,
    skyTintStrength: 0.24,
    fogBoost: 0.00010,
    biomePool: MESA_BIOME_POOL,
    prefixes: MESA_PREFIXES,
    continents: MESA_CONTINENTS,
    homeIslands: buildArchipelagoSpecs({
      curated: [
        { name: 'Vera Cruz', x: -2450, z: -2450, radius: 64, peak: 32, hasFort: true, hasDock: true, citySize: 'capital', biome: 'mesa', seed: 401.6 },
        { name: 'Kızıl Kanyon', x: 2550, z: -2400, radius: 60, peak: 34, hasFort: false, hasDock: true, citySize: 'village', biome: 'mesa', seed: 408.2 },
        { name: 'Bakır Limanı', x: -2400, z: 2450, radius: 58, peak: 28, hasFort: true, hasDock: true, citySize: 'town', biome: 'city', seed: 414.9 },
        { name: 'Kızıl Hisar', x: 2600, z: 2550, radius: 58, peak: 31, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 428.7 },
      ],
      continents: MESA_CONTINENTS,
      forts: FORT_DEFS,
      biomePool: MESA_BIOME_POOL,
      prefixes: MESA_PREFIXES,
      seedBase: 419,
      targetCount: 28,
    }),
  },
  {
    id: 'ruins',
    name: 'Kayıp Tapınak Suları',
    subtitle: 'Antik Harabeler & Sisli Zümrüt Deniz',
    description:
      'Basamaklı antik Maya tapınakları, sisle örtülü zümrüt koylar, unutulmuş sütunlar ve gizemli hazineler.',
    badge: 'Antik Harabeler',
    accentHex: '#10b981',
    mapBgHex: '#0a2621',
    dangerLevel: 3,
    spawnX: 0,
    spawnZ: 0,
    defaultWeather: 'fog',
    defaultTimeOfDay: 0.44,
    forcedCold: 0,
    oceanDeepHex: 0x022624,
    oceanShallowHex: 0x006d77,
    oceanCrestHex: 0x14919b,
    oceanClarity: 0.78,
    oceanWaveBoost: 1.08,
    oceanColdReflect: 0.15,
    skyTintHex: 0x6ea89c,
    skyTintStrength: 0.28,
    fogBoost: 0.00024,
    biomePool: RUINS_BIOME_POOL,
    prefixes: RUINS_PREFIXES,
    continents: RUINS_CONTINENTS,
    homeIslands: buildArchipelagoSpecs({
      curated: [
        { name: 'Cozumel Tapınağı', x: 2550, z: -2450, radius: 62, peak: 30, hasFort: false, hasDock: true, citySize: 'none', biome: 'ruins', seed: 501.3 },
        { name: 'İskelet Resifi', x: -2450, z: -2400, radius: 56, peak: 28, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 508.9 },
        { name: 'Kayıp Şehir', x: -2400, z: 2450, radius: 64, peak: 32, hasFort: false, hasDock: true, citySize: 'village', biome: 'ruins', seed: 515.4 },
        { name: 'Atlantis Eşiği', x: 2600, z: 2550, radius: 60, peak: 28, hasFort: false, hasDock: true, citySize: 'village', biome: 'ruins', seed: 578.9 },
      ],
      continents: RUINS_CONTINENTS,
      forts: FORT_DEFS,
      biomePool: RUINS_BIOME_POOL,
      prefixes: RUINS_PREFIXES,
      seedBase: 521,
      targetCount: 28,
    }),
  },
];

export function getRegionById(id: string | undefined): RegionConfig {
  return WORLD_REGIONS.find((r) => r.id === id) || WORLD_REGIONS[0];
}
