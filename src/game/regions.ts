import { CARIBBEAN_CONTINENTS, type CitySize, type ContinentSpec, type IslandBiome } from './worldBuilder';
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
  skyTintHex: number;
  skyTintStrength: number;
  fogBoost: number;
  /** Biome distribution for infinite procedural outer sectors in this region. */
  biomePool: { biome: IslandBiome; weight: number }[];
  /** Curated unique archipelago map for this region. */
  homeIslands: RegionIslandSpec[];
  /** Massive multi-lobe flanking continents framing sea straits & grand ports. */
  continents?: ContinentSpec[];
  /** Prefix word bank for procedural islands in this region. */
  prefixes: string[];
  /** If true, spawn extra drifting sea ice floes around every island. */
  allIceFloes?: boolean;
}

export const WORLD_REGIONS: RegionConfig[] = [
  {
    id: 'caribbean',
    name: 'Karayip Denizi',
    subtitle: 'Turkuaz Sular & Liman Şehirleri',
    description:
      'Güneşli tropikal adalar, büyük koloni şehirleri, kaleler ve korsan sığınaklarıyla dolu ana deniz.',
    badge: 'Liman Şehirleri',
    accentHex: '#f59e0b',
    mapBgHex: '#0b2a3c',
    dangerLevel: 2,
    spawnX: 0,
    spawnZ: 15,
    defaultWeather: 'clear',
    defaultTimeOfDay: 0.62,
    forcedCold: 0,
    oceanDeepHex: 0x02294d,
    oceanShallowHex: 0x099499,
    oceanCrestHex: 0x08b8a8,
    skyTintHex: 0x8bcbe8,
    skyTintStrength: 0.0,
    fogBoost: 0.0,
    biomePool: [
      { biome: 'city', weight: 0.28 },
      { biome: 'tropical', weight: 0.28 },
      { biome: 'lagoon', weight: 0.24 },
      { biome: 'fortress', weight: 0.14 },
      { biome: 'ruins', weight: 0.06 },
    ],
    prefixes: ['Altın', 'Mercan', 'Zümrüt', 'Korsan', 'Güneş', 'Şeker', 'Palmiye', 'Kraliyet', 'Rüzgar', 'Aziz'],
    homeIslands: [
      { name: 'Port Royal', x: 42, z: 158, radius: 42, peak: 24, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 41.2 },
      { name: 'Nassau Limanı', x: -138, z: -152, radius: 46, peak: 26, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 1.1 },
      { name: 'Tortuga Şehri', x: 168, z: -138, radius: 44, peak: 29, hasFort: true, hasDock: true, citySize: 'town', biome: 'city', seed: 4.27 },
      { name: 'Havana Şehri', x: -214, z: 122, radius: 54, peak: 34, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 7.44 },
      { name: 'Mercan Adası', x: 138, z: 180, radius: 30, peak: 13, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 10.61 },
      { name: 'Altın Kumluk', x: -292, z: -45, radius: 36, peak: 12, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 16.95 },
      { name: 'Zümrüt Atolü', x: -65, z: 278, radius: 32, peak: 12, hasFort: false, hasDock: false, citySize: 'none', biome: 'lagoon', seed: 23.29 },
      { name: 'Fırtına Feneri', x: 275, z: -275, radius: 36, peak: 26, hasFort: true, hasDock: true, citySize: 'village', biome: 'tropical', seed: 26.46 },
      { name: 'Kraliyet Tabyası', x: 385, z: -115, radius: 46, peak: 31, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 32.8 },
      { name: 'Şeker Kamışı Adası', x: -395, z: -210, radius: 40, peak: 24, hasFort: false, hasDock: true, citySize: 'village', biome: 'tropical', seed: 35.97 },
      { name: 'Cartagena Hisarı', x: -16, z: -135, radius: 30, peak: 22, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 44.5 },
      { name: 'Kingston Şehri', x: -378, z: 138, radius: 48, peak: 28, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 61.3 },
      { name: 'Güneş Atolü', x: -175, z: 365, radius: 34, peak: 11, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 73.1 },
      { name: 'Korsan Sığınağı', x: -415, z: -60, radius: 38, peak: 27, hasFort: true, hasDock: true, citySize: 'town', biome: 'tropical', seed: 85.7 },
      { name: 'Santa Cruz Şehri', x: 320, z: 315, radius: 42, peak: 25, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 118.4 },
      { name: 'Korsan Çarşısı', x: 355, z: -285, radius: 38, peak: 22, hasFort: false, hasDock: true, citySize: 'town', biome: 'city', seed: 132.1 },
      { name: 'Palmiye Lagünü', x: 165, z: 25, radius: 28, peak: 13, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 52.8 },
      { name: 'Grand Bahama', x: -185, z: -308, radius: 46, peak: 22, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 68.4 },
    ],
    continents: CARIBBEAN_CONTINENTS,
  },
  {
    id: 'arctic',
    name: 'Buz Denizi',
    subtitle: 'Tamamen Buzul, Kar & Buz Dağları',
    description:
      'Baştan sona donmuş kutup suları! Her ada karlı buzul, her yer yüzen buz kütleleri ve kesintisiz kar yağışı.',
    badge: '100% Kar & Buz',
    accentHex: '#38bdf8',
    mapBgHex: '#0c2238',
    dangerLevel: 4,
    spawnX: 0,
    spawnZ: 0,
    defaultWeather: 'clear',
    defaultTimeOfDay: 0.48,
    forcedCold: 1.0,
    oceanDeepHex: 0x0b2c44,
    oceanShallowHex: 0x3b8ea5,
    oceanCrestHex: 0x7dd3fc,
    skyTintHex: 0xc8e4f5,
    skyTintStrength: 0.42,
    fogBoost: 0.0009,
    allIceFloes: true,
    biomePool: [{ biome: 'ice', weight: 1.0 }],
    prefixes: ['Kuzey', 'Kırağı', 'Buzul', 'Karlı', 'Beyaz', 'Donmuş', 'Fiyort', 'Ayaz', 'Kristal', 'Kutup'],
    homeIslands: [
      { name: 'Kuzey Limanı', x: 0, z: -138, radius: 36, peak: 26, hasFort: true, hasDock: true, citySize: 'town', biome: 'ice', seed: 201.4 },
      { name: 'Buzul Fiyordu', x: -165, z: -92, radius: 44, peak: 38, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 207.9 },
      { name: 'Kırağı Burnu', x: 175, z: -78, radius: 34, peak: 27, hasFort: false, hasDock: true, citySize: 'village', biome: 'ice', seed: 213.2 },
      { name: 'Buz Kalesi', x: -148, z: 128, radius: 38, peak: 31, hasFort: true, hasDock: true, citySize: 'village', biome: 'ice', seed: 219.6 },
      { name: 'Kristal Koyu', x: 132, z: 148, radius: 36, peak: 29, hasFort: false, hasDock: true, citySize: 'village', biome: 'ice', seed: 225.1 },
      { name: 'Donmuş Zirve', x: -18, z: 245, radius: 46, peak: 42, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 231.5 },
      { name: 'Kar Fırtınası Adası', x: 295, z: -205, radius: 42, peak: 36, hasFort: true, hasDock: false, citySize: 'none', biome: 'ice', seed: 237.8 },
      { name: 'Ayaz Boğazı', x: -285, z: -245, radius: 40, peak: 35, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 243.3 },
      { name: 'Kutup Gözcüsü', x: 285, z: 85, radius: 32, peak: 25, hasFort: true, hasDock: true, citySize: 'none', biome: 'ice', seed: 249.7 },
      { name: 'Beyaz Fiyort', x: -315, z: 25, radius: 44, peak: 39, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 255.2 },
      { name: 'Buz Dağı Sırtı', x: 55, z: -315, radius: 48, peak: 44, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 261.9 },
      { name: 'Gümüş Buzul', x: -245, z: 285, radius: 40, peak: 34, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 268.4 },
      { name: 'Kuzey Tacı', x: 255, z: 275, radius: 38, peak: 32, hasFort: true, hasDock: true, citySize: 'town', biome: 'ice', seed: 274.1 },
      { name: 'Kırağı Atolü', x: -395, z: -125, radius: 30, peak: 19, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 281.6 },
      { name: 'Mavi Buzul', x: 395, z: -45, radius: 42, peak: 37, hasFort: false, hasDock: false, citySize: 'none', biome: 'ice', seed: 287.3 },
      { name: 'Karlı Sığınak', x: -95, z: -335, radius: 36, peak: 28, hasFort: true, hasDock: true, citySize: 'village', biome: 'ice', seed: 294.8 },
    ],
    continents: [
      {
        name: 'Grönland Kıtası',
        cityName: 'Thule Buz Limanı',
        x: -490,
        z: -390,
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
        x: 540,
        z: 180,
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
    ],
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
    oceanDeepHex: 0x101c26,
    oceanShallowHex: 0x26444e,
    oceanCrestHex: 0x2a696e,
    skyTintHex: 0x8f5133,
    skyTintStrength: 0.36,
    fogBoost: 0.00085,
    biomePool: [
      { biome: 'volcanic', weight: 0.78 },
      { biome: 'fortress', weight: 0.22 },
    ],
    prefixes: ['Ateşli', 'Kül', 'Karakaya', 'Ejder', 'Kor', 'Lav', 'Dumanlı', 'Demir', 'Kızgın', 'Siyah'],
    homeIslands: [
      { name: 'Ejder Volkanı', x: 145, z: -125, radius: 44, peak: 42, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 301.2 },
      { name: 'Siyah İnci Boğazı', x: -168, z: -95, radius: 40, peak: 36, hasFort: true, hasDock: true, citySize: 'none', biome: 'volcanic', seed: 307.5 },
      { name: 'Kül Kalesi', x: 18, z: 165, radius: 36, peak: 28, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 314.1 },
      { name: 'Kor Adası', x: -145, z: 145, radius: 42, peak: 40, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 320.8 },
      { name: 'Karakaya Zirvesi', x: 185, z: 135, radius: 38, peak: 39, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 327.3 },
      { name: 'Demir Tabya', x: -295, z: 22, radius: 40, peak: 30, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 334.9 },
      { name: 'Lav Krateri', x: 295, z: -15, radius: 46, peak: 45, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 341.4 },
      { name: 'Dumanlı Boğaz', x: -25, z: -265, radius: 42, peak: 41, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 348.7 },
      { name: 'Ateş Feneri', x: 265, z: -275, radius: 34, peak: 32, hasFort: true, hasDock: true, citySize: 'none', biome: 'volcanic', seed: 355.2 },
      { name: 'Obsidyen Burnu', x: -265, z: -245, radius: 38, peak: 38, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 362.6 },
      { name: 'Kızgın Kayalık', x: 25, z: 345, radius: 44, peak: 43, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 369.1 },
      { name: 'Kömür Limanı', x: -345, z: 235, radius: 36, peak: 26, hasFort: true, hasDock: true, citySize: 'village', biome: 'volcanic', seed: 376.5 },
      { name: 'Cehennem Kayası', x: 335, z: 265, radius: 42, peak: 44, hasFort: false, hasDock: false, citySize: 'none', biome: 'volcanic', seed: 383.8 },
    ],
    continents: [
      {
        name: 'Ateş Kıtası',
        cityName: 'Kor Hisarı Limanı',
        x: 545,
        z: -210,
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
        x: -540,
        z: 240,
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
    ],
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
    oceanDeepHex: 0x0b3556,
    oceanShallowHex: 0x1e8196,
    oceanCrestHex: 0x2ca2a6,
    skyTintHex: 0xf2b574,
    skyTintStrength: 0.24,
    fogBoost: 0.00025,
    biomePool: [
      { biome: 'mesa', weight: 0.70 },
      { biome: 'city', weight: 0.18 },
      { biome: 'fortress', weight: 0.12 },
    ],
    prefixes: ['Kızıl', 'Bakır', 'Güneş', 'Kanyon', 'Kum', 'Altın', 'Sarı', 'Sıcak', 'Toprak', 'Kervan'],
    homeIslands: [
      { name: 'Vera Cruz', x: -155, z: -98, radius: 44, peak: 28, hasFort: true, hasDock: true, citySize: 'capital', biome: 'mesa', seed: 401.6 },
      { name: 'Kızıl Kanyon', x: 158, z: -65, radius: 40, peak: 30, hasFort: false, hasDock: true, citySize: 'village', biome: 'mesa', seed: 408.2 },
      { name: 'Bakır Limanı', x: 24, z: 165, radius: 38, peak: 24, hasFort: true, hasDock: true, citySize: 'town', biome: 'city', seed: 414.9 },
      { name: 'Güneş Platosu', x: -185, z: 165, radius: 42, peak: 32, hasFort: false, hasDock: false, citySize: 'none', biome: 'mesa', seed: 421.3 },
      { name: 'Kızıl Hisar', x: 215, z: 165, radius: 38, peak: 27, hasFort: true, hasDock: true, citySize: 'town', biome: 'fortress', seed: 428.7 },
      { name: 'Altın Kanyon', x: -18, z: -245, radius: 46, peak: 34, hasFort: false, hasDock: false, citySize: 'none', biome: 'mesa', seed: 435.4 },
      { name: 'Kervan Koyu', x: 315, z: -185, radius: 40, peak: 25, hasFort: true, hasDock: true, citySize: 'town', biome: 'mesa', seed: 442.1 },
      { name: 'Sarı Kayalık', x: -325, z: -18, radius: 38, peak: 29, hasFort: false, hasDock: false, citySize: 'none', biome: 'mesa', seed: 448.8 },
      { name: 'Toprak Feneri', x: 325, z: 35, radius: 36, peak: 26, hasFort: true, hasDock: true, citySize: 'village', biome: 'mesa', seed: 455.3 },
      { name: 'Sıcak Vadi', x: -295, z: -255, radius: 42, peak: 31, hasFort: false, hasDock: false, citySize: 'none', biome: 'mesa', seed: 462.9 },
      { name: 'Kızıl Şehir', x: 185, z: -315, radius: 44, peak: 26, hasFort: true, hasDock: true, citySize: 'capital', biome: 'city', seed: 469.5 },
      { name: 'Çöl Burnu', x: -95, z: 335, radius: 40, peak: 28, hasFort: false, hasDock: true, citySize: 'village', biome: 'mesa', seed: 476.2 },
    ],
    continents: [
      {
        name: 'Kızıl Kıta',
        cityName: 'Yeni İspanya Limanı',
        x: -520,
        z: -320,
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
        x: 540,
        z: 270,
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
    ],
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
    oceanDeepHex: 0x052e2a,
    oceanShallowHex: 0x0f766e,
    oceanCrestHex: 0x2dd4bf,
    skyTintHex: 0x6ea89c,
    skyTintStrength: 0.28,
    fogBoost: 0.0007,
    biomePool: [
      { biome: 'ruins', weight: 0.72 },
      { biome: 'lagoon', weight: 0.18 },
      { biome: 'tropical', weight: 0.10 },
    ],
    prefixes: ['Kayıp', 'Antik', 'Sisli', 'Zümrüt', 'Gizemli', 'Eski', 'Sessiz', 'Karanlık', 'Kutsal', 'Yosunlu'],
    homeIslands: [
      { name: 'Cozumel Tapınağı', x: 145, z: -115, radius: 42, peak: 26, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 501.3 },
      { name: 'İskelet Resifi', x: -158, z: -98, radius: 34, peak: 24, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 508.9 },
      { name: 'Kayıp Şehir', x: -12, z: 168, radius: 44, peak: 28, hasFort: false, hasDock: true, citySize: 'village', biome: 'ruins', seed: 515.4 },
      { name: 'Yosunlu Manastır', x: 185, z: 145, radius: 38, peak: 25, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 522.1 },
      { name: 'Gölge Harabesi', x: -205, z: 155, radius: 40, peak: 27, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 529.6 },
      { name: 'Zümrüt Sunak', x: 15, z: -265, radius: 44, peak: 29, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 536.2 },
      { name: 'Kutsal Lagün', x: -305, z: -15, radius: 36, peak: 14, hasFort: false, hasDock: true, citySize: 'village', biome: 'lagoon', seed: 543.8 },
      { name: 'Eski Gözcü', x: 315, z: -32, radius: 38, peak: 26, hasFort: true, hasDock: true, citySize: 'none', biome: 'ruins', seed: 550.5 },
      { name: 'Sessiz Piramit', x: 265, z: -275, radius: 42, peak: 30, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 557.1 },
      { name: 'Sisli Tapınak', x: -285, z: -255, radius: 40, peak: 27, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 564.7 },
      { name: 'Ölü Adam Kayalığı', x: -125, z: 335, radius: 34, peak: 26, hasFort: false, hasDock: false, citySize: 'none', biome: 'ruins', seed: 571.3 },
      { name: 'Atlantis Eşiği', x: 245, z: 315, radius: 42, peak: 24, hasFort: false, hasDock: true, citySize: 'village', biome: 'ruins', seed: 578.9 },
    ],
    continents: [
      {
        name: 'Maya Kıtası',
        cityName: 'Tulum Limanı',
        x: -540,
        z: -160,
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
        x: 520,
        z: -240,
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
    ],
  },
];

export function getRegionById(id: string | undefined): RegionConfig {
  return WORLD_REGIONS.find((r) => r.id === id) || WORLD_REGIONS[0];
}
