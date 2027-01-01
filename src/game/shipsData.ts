import {
  AntiAliasingMode,
  AnisotropyLevel,
  DesktopDisplayMode,
  FpsCapOption,
  GraphicsApiMode,
  OceanDetailLevel,
} from './pcGraphics';

export type ShipClass = 'schooner' | 'brig' | 'frigate' | 'galleon' | 'legendary';

export type WeatherType = 'clear' | 'rain' | 'storm' | 'fog';

export type QualityPreset = 'auto' | 'lowest' | 'low' | 'medium' | 'high' | 'very_high' | 'ultra' | 'resynced';

export type QualityTier = Exclude<QualityPreset, 'auto'>;

export type GraphicsEnhancementMode = 'standard' | 'vivid' | 'cinematic' | 'resynced';

export type ColorGradePresetId =
  | 'caribbean_gold'
  | 'black_flag'
  | 'black_flag_resynced'
  | 'storm_steel'
  | 'emerald_mystic'
  | 'polar_ice'
  | 'neutral';

export interface ColorGradePresetSpec {
  id: ColorGradePresetId;
  label: string;
  swatchColors: [string, string, string];
  shadowTint: [number, number, number];
  midTint: [number, number, number];
  highlightTint: [number, number, number];
  saturation: number;
  filmicCurve: number;
  defaultTemp: number;
  defaultTint: number;
  defaultShadowLift: number;
}

export const COLOR_GRADE_PRESETS: ColorGradePresetSpec[] = [
  {
    id: 'caribbean_gold',
    label: 'Karayip Altını',
    swatchColors: ['#0d4f6b', '#d97706', '#fde68a'],
    shadowTint: [0.91, 0.99, 1.07],
    midTint: [1.02, 1.0, 0.96],
    highlightTint: [1.08, 1.02, 0.90],
    saturation: 1.06,
    filmicCurve: 0.22,
    defaultTemp: 0.08,
    defaultTint: 0.0,
    defaultShadowLift: 0.01,
  },
  {
    id: 'black_flag',
    label: 'Black Flag',
    swatchColors: ['#0b2e3c', '#b45309', '#f59e0b'],
    shadowTint: [0.86, 0.98, 1.08],
    midTint: [1.03, 0.99, 0.92],
    highlightTint: [1.10, 1.01, 0.86],
    saturation: 1.04,
    filmicCurve: 0.42,
    defaultTemp: 0.14,
    defaultTint: -0.01,
    defaultShadowLift: -0.03,
  },
  {
    id: 'black_flag_resynced',
    label: 'Black Flag Resynced',
    swatchColors: ['#063c4b', '#14b8a6', '#fbbf24'],
    shadowTint: [0.85, 1.01, 1.11],
    midTint: [1.03, 1.01, 0.95],
    highlightTint: [1.12, 1.04, 0.89],
    saturation: 1.11,
    filmicCurve: 0.46,
    defaultTemp: 0.10,
    defaultTint: -0.02,
    defaultShadowLift: -0.02,
  },
  {
    id: 'storm_steel',
    label: 'Fırtına Çeliği',
    swatchColors: ['#1e293b', '#475569', '#cbd5e1'],
    shadowTint: [0.90, 0.96, 1.08],
    midTint: [0.96, 0.99, 1.03],
    highlightTint: [1.02, 1.04, 1.08],
    saturation: 0.86,
    filmicCurve: 0.36,
    defaultTemp: -0.14,
    defaultTint: -0.02,
    defaultShadowLift: -0.04,
  },
  {
    id: 'emerald_mystic',
    label: 'Zümrüt Sular',
    swatchColors: ['#064e3b', '#0d9488', '#a7f3d0'],
    shadowTint: [0.88, 1.03, 1.02],
    midTint: [0.96, 1.03, 0.98],
    highlightTint: [1.04, 1.05, 0.95],
    saturation: 1.05,
    filmicCurve: 0.28,
    defaultTemp: -0.05,
    defaultTint: -0.08,
    defaultShadowLift: 0.0,
  },
  {
    id: 'polar_ice',
    label: 'Kutup Kristali',
    swatchColors: ['#0c4a6e', '#38bdf8', '#e0f2fe'],
    shadowTint: [0.88, 0.96, 1.12],
    midTint: [0.97, 1.0, 1.06],
    highlightTint: [1.02, 1.05, 1.10],
    saturation: 0.95,
    filmicCurve: 0.24,
    defaultTemp: -0.22,
    defaultTint: 0.01,
    defaultShadowLift: 0.02,
  },
  {
    id: 'neutral',
    label: 'Nötr',
    swatchColors: ['#334155', '#64748b', '#e2e8f0'],
    shadowTint: [1.0, 1.0, 1.0],
    midTint: [1.0, 1.0, 1.0],
    highlightTint: [1.0, 1.0, 1.0],
    saturation: 1.0,
    filmicCurve: 0.0,
    defaultTemp: 0.0,
    defaultTint: 0.0,
    defaultShadowLift: 0.0,
  },
];

export function getColorGradePreset(id: ColorGradePresetId | undefined): ColorGradePresetSpec {
  return COLOR_GRADE_PRESETS.find((p) => p.id === id) || COLOR_GRADE_PRESETS[0];
}

export interface GraphicsSettings {
  mode: GraphicsEnhancementMode;
  sharpen: number;      // 0..1 (GPU unsharp clarity filter)
  vibrance: number;     // 0.7..1.45 (color saturation boost)
  contrast: number;     // 0.85..1.35 (filmic contrast curve)
  exposure: number;     // 0.85..1.45 (renderer toneMappingExposure)
  bloomEnabled: boolean;
  bloomStrength: number; // 0..0.7
  shadowsEnabled: boolean;
  vignette: number;     // 0..0.6
  renderScale: number;  // 0.75..1.25 DPR multiplier
  colorGradePreset: ColorGradePresetId;
  gradeIntensity: number; // 0..1.25
  temperature: number;    // -0.5..0.5
  tint: number;           // -0.5..0.5
  shadowLift: number;     // -0.2..0.2
  // PC / NVIDIA / DirectX / Vulkan hardware rendering controls
  graphicsApi: GraphicsApiMode;
  antiAliasing: AntiAliasingMode;
  anisotropy: AnisotropyLevel;
  oceanQuality: OceanDetailLevel;
  volumetricSun: boolean;
  fpsCap: FpsCapOption;
  vsync: boolean;
  displayMode: DesktopDisplayMode;
}

export type GraphicsEnhancementSlice = Omit<
  GraphicsSettings,
  | 'shadowsEnabled'
  | 'renderScale'
  | 'graphicsApi'
  | 'antiAliasing'
  | 'anisotropy'
  | 'oceanQuality'
  | 'volumetricSun'
  | 'fpsCap'
  | 'vsync'
  | 'displayMode'
>;

export const ENHANCEMENT_PRESETS: Record<GraphicsEnhancementMode, GraphicsEnhancementSlice> = {
  standard: {
    mode: 'standard',
    sharpen: 0.08,
    vibrance: 1.0,
    contrast: 1.0,
    exposure: 1.06,
    bloomEnabled: true,
    bloomStrength: 0.10,
    vignette: 0.0,
    colorGradePreset: 'neutral',
    gradeIntensity: 0.35,
    temperature: 0.0,
    tint: 0.0,
    shadowLift: 0.0,
  },
  vivid: {
    mode: 'vivid',
    sharpen: 0.42,
    vibrance: 1.24,
    contrast: 1.08,
    exposure: 1.10,
    bloomEnabled: true,
    bloomStrength: 0.16,
    vignette: 0.14,
    colorGradePreset: 'caribbean_gold',
    gradeIntensity: 0.85,
    temperature: 0.08,
    tint: 0.0,
    shadowLift: 0.01,
  },
  cinematic: {
    mode: 'cinematic',
    sharpen: 0.56,
    vibrance: 1.18,
    contrast: 1.16,
    exposure: 1.08,
    bloomEnabled: true,
    bloomStrength: 0.22,
    vignette: 0.28,
    colorGradePreset: 'black_flag',
    gradeIntensity: 1.0,
    temperature: 0.14,
    tint: -0.01,
    shadowLift: -0.03,
  },
  resynced: {
    mode: 'resynced',
    sharpen: 0.64,
    vibrance: 1.26,
    contrast: 1.18,
    exposure: 1.10,
    bloomEnabled: true,
    bloomStrength: 0.24,
    vignette: 0.16,
    colorGradePreset: 'black_flag_resynced',
    gradeIntensity: 1.05,
    temperature: 0.10,
    tint: -0.02,
    shadowLift: -0.02,
  },
};

export const DEFAULT_PC_GRAPHICS_FIELDS: Pick<
  GraphicsSettings,
  'graphicsApi' | 'antiAliasing' | 'anisotropy' | 'oceanQuality' | 'volumetricSun' | 'fpsCap' | 'vsync' | 'displayMode'
> = {
  graphicsApi: 'auto',
  antiAliasing: 'fxaa',
  anisotropy: 8,
  oceanQuality: 'high',
  volumetricSun: true,
  fpsCap: 0,
  vsync: true,
  displayMode: 'fullscreen',
};

export const DEFAULT_GRAPHICS: GraphicsSettings = {
  ...ENHANCEMENT_PRESETS.vivid,
  shadowsEnabled: true,
  renderScale: 1.0,
  ...DEFAULT_PC_GRAPHICS_FIELDS,
};

export interface QualityProfile {
  id: QualityTier;
  label: string;
  shortLabel: string;
  oceanSegs: number;
  maxPixelRatio: number;
  shadowMapSize: number;
  isLowSpec: boolean;
  envIntensity: number;
  graphics: GraphicsSettings;
}

export const QUALITY_TIERS: QualityProfile[] = [
  {
    id: 'lowest',
    label: 'En Düşük',
    shortLabel: 'En Düşük',
    oceanSegs: 64,
    maxPixelRatio: 0.9,
    shadowMapSize: 0,
    isLowSpec: true,
    envIntensity: 0.78,
    graphics: {
      mode: 'standard',
      sharpen: 0.0,
      vibrance: 1.0,
      contrast: 1.0,
      exposure: 1.08,
      bloomEnabled: false,
      bloomStrength: 0.0,
      shadowsEnabled: false,
      vignette: 0.0,
      renderScale: 0.75,
      colorGradePreset: 'neutral',
      gradeIntensity: 0.0,
      temperature: 0.0,
      tint: 0.0,
      shadowLift: 0.0,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'off',
      anisotropy: 1,
      oceanQuality: 'standard',
      volumetricSun: false,
    },
  },
  {
    id: 'low',
    label: 'Düşük',
    shortLabel: 'Düşük',
    oceanSegs: 88,
    maxPixelRatio: 1.15,
    shadowMapSize: 0,
    isLowSpec: true,
    envIntensity: 0.86,
    graphics: {
      mode: 'standard',
      sharpen: 0.08,
      vibrance: 1.04,
      contrast: 1.02,
      exposure: 1.12,
      bloomEnabled: false,
      bloomStrength: 0.0,
      shadowsEnabled: false,
      vignette: 0.0,
      renderScale: 0.85,
      colorGradePreset: 'caribbean_gold',
      gradeIntensity: 0.55,
      temperature: 0.04,
      tint: 0.0,
      shadowLift: 0.0,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'off',
      anisotropy: 4,
      oceanQuality: 'standard',
      volumetricSun: false,
    },
  },
  {
    id: 'medium',
    label: 'Orta',
    shortLabel: 'Orta',
    oceanSegs: 124,
    maxPixelRatio: 1.5,
    shadowMapSize: 512,
    isLowSpec: false,
    envIntensity: 0.94,
    graphics: {
      mode: 'standard',
      sharpen: 0.22,
      vibrance: 1.1,
      contrast: 1.05,
      exposure: 1.10,
      bloomEnabled: false,
      bloomStrength: 0.08,
      shadowsEnabled: true,
      vignette: 0.0,
      renderScale: 0.95,
      colorGradePreset: 'caribbean_gold',
      gradeIntensity: 0.75,
      temperature: 0.06,
      tint: 0.0,
      shadowLift: 0.0,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'fxaa',
      anisotropy: 4,
      oceanQuality: 'standard',
      volumetricSun: false,
    },
  },
  {
    id: 'high',
    label: 'Yüksek',
    shortLabel: 'Yüksek',
    oceanSegs: 160,
    maxPixelRatio: 1.85,
    shadowMapSize: 1024,
    isLowSpec: false,
    envIntensity: 1.0,
    graphics: {
      ...ENHANCEMENT_PRESETS.vivid,
      sharpen: 0.36,
      bloomStrength: 0.14,
      vignette: 0.08,
      shadowsEnabled: true,
      renderScale: 1.0,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'fxaa',
      anisotropy: 8,
      oceanQuality: 'high',
      volumetricSun: true,
    },
  },
  {
    id: 'very_high',
    label: 'Çok Yüksek',
    shortLabel: 'Çok Yük.',
    oceanSegs: 192,
    maxPixelRatio: 2.15,
    shadowMapSize: 2048,
    isLowSpec: false,
    envIntensity: 1.06,
    graphics: {
      ...ENHANCEMENT_PRESETS.vivid,
      sharpen: 0.46,
      bloomStrength: 0.18,
      vignette: 0.14,
      shadowsEnabled: true,
      renderScale: 1.1,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'fxaa',
      anisotropy: 8,
      oceanQuality: 'high',
      volumetricSun: true,
    },
  },
  {
    id: 'ultra',
    label: 'En Yüksek (Ultra)',
    shortLabel: 'Ultra',
    oceanSegs: 232,
    maxPixelRatio: 2.5,
    shadowMapSize: 2048,
    isLowSpec: false,
    envIntensity: 1.14,
    graphics: {
      ...ENHANCEMENT_PRESETS.cinematic,
      sharpen: 0.54,
      vibrance: 1.24,
      contrast: 1.14,
      exposure: 1.10,
      bloomEnabled: true,
      bloomStrength: 0.22,
      vignette: 0.2,
      shadowsEnabled: true,
      renderScale: 1.2,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'msaa_fxaa',
      anisotropy: 16,
      oceanQuality: 'resynced',
      volumetricSun: true,
    },
  },
  {
    id: 'resynced',
    label: 'Black Flag Resynced (PC Ultra)',
    shortLabel: 'Resynced',
    oceanSegs: 280,
    maxPixelRatio: 2.5,
    shadowMapSize: 4096,
    isLowSpec: false,
    envIntensity: 1.22,
    graphics: {
      ...ENHANCEMENT_PRESETS.resynced,
      shadowsEnabled: true,
      renderScale: 1.25,
      ...DEFAULT_PC_GRAPHICS_FIELDS,
      antiAliasing: 'msaa_fxaa',
      anisotropy: 16,
      oceanQuality: 'resynced',
      volumetricSun: true,
    },
  },
];

export function normalizeQualityPreset(raw: string | undefined): QualityPreset {
  if (!raw) return 'auto';
  if (raw === 'android') return 'low';
  if (
    raw === 'auto' ||
    raw === 'lowest' ||
    raw === 'low' ||
    raw === 'medium' ||
    raw === 'high' ||
    raw === 'very_high' ||
    raw === 'ultra' ||
    raw === 'resynced'
  ) {
    return raw;
  }
  return 'auto';
}

export function resolveQualityTier(
  preset: QualityPreset,
  isTouch: boolean,
  preferResynced = false
): QualityTier {
  if (preset === 'auto') {
    if (preferResynced && !isTouch) return 'resynced';
    return isTouch ? 'medium' : 'high';
  }
  return preset;
}

export function getQualityProfile(
  preset: QualityPreset,
  isTouch = false,
  preferResynced = false
): QualityProfile {
  const tier = resolveQualityTier(preset, isTouch, preferResynced);
  return QUALITY_TIERS.find((t) => t.id === tier) || QUALITY_TIERS[3];
}

export type UpgradeKey = 'hull' | 'broadside' | 'heavy' | 'mortar' | 'sails';

export interface UpgradeLevels {
  hull: number;      // 1..5
  broadside: number; // 1..5
  heavy: number;     // 1..5
  mortar: number;    // 1..5
  sails: number;     // 1..5
}

export interface ShipSpec {
  id: string;
  name: string;
  className: string;
  shipClass: ShipClass;
  isLegendary: boolean;
  cost: number;
  description: string;
  // Visual proportions & style
  hullLength: number;
  hullWidth: number;
  hullHeight: number;
  mastCount: number; // 2 or 3
  hullColor: number;
  trimColor: number;
  sailColor: number;
  emblemColor: number;
  emblemSymbol: 'skull' | 'crown' | 'cross' | 'sun' | 'blade';
  hasRam: boolean;
  hasLanterns: boolean;
  cannonPairsPerSide: number;
  // Base combat & sailing stats
  baseHp: number;
  baseSpeed: number;        // knots-feel world units/s
  baseTurnSpeed: number;    // rad/s
  baseBroadsideDmg: number;
  baseHeavyDmg: number;
  baseMortarDmg: number;
  broadsideReload: number;  // seconds
  heavyReload: number;
  mortarReload: number;
}

export const SHIPS_CATALOG: ShipSpec[] = [
  {
    id: 'schooner_black_dragon',
    name: 'Black Dragon',
    className: 'AC Pirates · Alonzo Batilla Goleti',
    shipClass: 'schooner',
    isLegendary: false,
    cost: 0,
    description:
      'Assassins Creed Pirates kahramanı Alonzo Batilla’nın efsanevi siyah-kızıl başlangıç gemisi. Fırtına gibi hızlanır, ani borda dönüşleriyle düşmanı şaşırtır.',
    hullLength: 16.8,
    hullWidth: 4.5,
    hullHeight: 2.6,
    mastCount: 2,
    hullColor: 0x1e1412,
    trimColor: 0xb91c1c,
    sailColor: 0x1c1917,
    emblemColor: 0xef4444,
    emblemSymbol: 'blade',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 5,
    baseHp: 940,
    baseSpeed: 29.5,
    baseTurnSpeed: 0.96,
    baseBroadsideDmg: 39,
    baseHeavyDmg: 95,
    baseMortarDmg: 165,
    broadsideReload: 2.25,
    heavyReload: 5.2,
    mortarReload: 7.2,
  },
  {
    id: 'schooner_labuse',
    name: 'La Buse Goleti',
    className: 'AC Pirates · Hızlı Avcı Golet',
    shipClass: 'schooner',
    isLegendary: false,
    cost: 0,
    description:
      'Assassins Creed Pirates tarzı çevik avcı gemisi. Rüzgarı hızla yakalar, dar koylarda manevra üstünlüğü sağlar.',
    hullLength: 16,
    hullWidth: 4.4,
    hullHeight: 2.5,
    mastCount: 2,
    hullColor: 0x3a2417,
    trimColor: 0x9b7130,
    sailColor: 0xbfb092,
    emblemColor: 0x8f1d1d,
    emblemSymbol: 'blade',
    hasRam: false,
    hasLanterns: true,
    cannonPairsPerSide: 4,
    baseHp: 850,
    baseSpeed: 28,
    baseTurnSpeed: 0.92,
    baseBroadsideDmg: 36,
    baseHeavyDmg: 85,
    baseMortarDmg: 155,
    broadsideReload: 2.4,
    heavyReload: 5.5,
    mortarReload: 7.5,
  },
  {
    id: 'brig_whydah',
    name: 'The Whydah',
    className: 'AC Pirates · Black Sam Briki',
    shipClass: 'brig',
    isLegendary: false,
    cost: 550,
    description:
      'Assassins Creed Pirates evreninden Black Sam Bellamy’nin ganimet dolu hızlı korsan briki. Dengeli yelken donanımı ve seri atışlı bronz toplarıyla öne çıkar.',
    hullLength: 18.8,
    hullWidth: 5.2,
    hullHeight: 3.0,
    mastCount: 2,
    hullColor: 0x332116,
    trimColor: 0xc47e28,
    sailColor: 0xc9b698,
    emblemColor: 0x1b1917,
    emblemSymbol: 'skull',
    hasRam: false,
    hasLanterns: true,
    cannonPairsPerSide: 6,
    baseHp: 1140,
    baseSpeed: 26.8,
    baseTurnSpeed: 0.84,
    baseBroadsideDmg: 43,
    baseHeavyDmg: 110,
    baseMortarDmg: 185,
    broadsideReload: 2.5,
    heavyReload: 5.6,
    mortarReload: 7.4,
  },
  {
    id: 'brig_jackdaw',
    name: 'Jackdaw Brik',
    className: 'AC Black Flag · Korsan Briki',
    shipClass: 'brig',
    isLegendary: false,
    cost: 0,
    description:
      'Assassin’s Creed IV: Black Flag’in ikonik savaş gemisi Jackdaw. Çift direkli kare yelkenleri, gaga pruva koçbaşı, kırmızı top kapakları ve ağır borda bataryası.',
    hullLength: 21.8,
    hullWidth: 6.0,
    hullHeight: 3.45,
    mastCount: 2,
    hullColor: 0x151314,
    trimColor: 0xb6852f,
    sailColor: 0x18191e,
    emblemColor: 0xc49535,
    emblemSymbol: 'skull',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 7,
    baseHp: 1280,
    baseSpeed: 25.5,
    baseTurnSpeed: 0.79,
    baseBroadsideDmg: 46,
    baseHeavyDmg: 120,
    baseMortarDmg: 195,
    broadsideReload: 2.6,
    heavyReload: 5.6,
    mortarReload: 7.6,
  },
  {
    id: 'frigate_royal',
    name: 'Kraliyet Fırkateyni',
    className: 'Savaş Fırkateyni',
    shipClass: 'frigate',
    isLegendary: false,
    cost: 800,
    description:
      'Üç direkli yüksek hızlı okyanus kruvazörü. Yoğun borda salvosu ve uzun menzilli havan toplarıyla donatılmıştır.',
    hullLength: 23.5,
    hullWidth: 6.2,
    hullHeight: 3.6,
    mastCount: 3,
    hullColor: 0x1e262e,
    trimColor: 0xa67e38,
    sailColor: 0xc2beae,
    emblemColor: 0x1d4ed8,
    emblemSymbol: 'crown',
    hasRam: false,
    hasLanterns: true,
    cannonPairsPerSide: 8,
    baseHp: 1650,
    baseSpeed: 22.5,
    baseTurnSpeed: 0.65,
    baseBroadsideDmg: 52,
    baseHeavyDmg: 140,
    baseMortarDmg: 230,
    broadsideReload: 3.0,
    heavyReload: 6.2,
    mortarReload: 8.2,
  },
  {
    id: 'frigate_royal_fortune',
    name: 'Royal Fortune',
    className: 'AC Pirates · Black Bart Fırkateyni',
    shipClass: 'frigate',
    isLegendary: false,
    cost: 1200,
    description:
      'Assassins Creed Pirates’ın ünlü korsan amirali Bartholomew Roberts’ın sancak gemisi. Bordo-altın kaplı gövdesi ve üç direkli görkemli armasıyla okyanusa hükmeder.',
    hullLength: 24.4,
    hullWidth: 6.5,
    hullHeight: 3.8,
    mastCount: 3,
    hullColor: 0x2d1418,
    trimColor: 0xa87d32,
    sailColor: 0xc0b096,
    emblemColor: 0x8f1d1d,
    emblemSymbol: 'cross',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 9,
    baseHp: 1920,
    baseSpeed: 23.4,
    baseTurnSpeed: 0.66,
    baseBroadsideDmg: 58,
    baseHeavyDmg: 160,
    baseMortarDmg: 248,
    broadsideReload: 2.85,
    heavyReload: 5.9,
    mortarReload: 7.9,
  },
  {
    id: 'galleon_spanish',
    name: 'Altın Kalyon',
    className: 'Ağır Kalyon',
    shipClass: 'galleon',
    isLegendary: false,
    cost: 1600,
    description:
      'Yüksek kıç kasarası ve kalın meşe zırhıyla denizlerin yüzen kalesi. Ağır top atışlarında yıkıcı tahribat yaratır.',
    hullLength: 26,
    hullWidth: 7.2,
    hullHeight: 4.3,
    mastCount: 3,
    hullColor: 0x3b1d14,
    trimColor: 0xad8134,
    sailColor: 0xc2b290,
    emblemColor: 0x991b1b,
    emblemSymbol: 'cross',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 9,
    baseHp: 2250,
    baseSpeed: 19.5,
    baseTurnSpeed: 0.54,
    baseBroadsideDmg: 62,
    baseHeavyDmg: 175,
    baseMortarDmg: 265,
    broadsideReload: 3.4,
    heavyReload: 6.8,
    mortarReload: 8.6,
  },
  // LEGENDARY SHIPS
  {
    id: 'legendary_impoluto',
    name: 'El Impoluto',
    className: 'Efsanevi Gemi · Kırılmaz Koçbaşı',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 0, // Immediately selectable so user can experience Legendary Ship combat right away!
    description:
      'EFSANEVİ: Demir kaplı pruva koçbaşı, kızıl yelkenleri ve şimşek hızıyla düşman donanmalarını ikiye bölen dehşet gemisi.',
    hullLength: 27.5,
    hullWidth: 7.3,
    hullHeight: 4.4,
    mastCount: 3,
    hullColor: 0x171414,
    trimColor: 0xc83228,
    sailColor: 0x7f1d1d,
    emblemColor: 0xfbbf24,
    emblemSymbol: 'blade',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 10,
    baseHp: 2900,
    baseSpeed: 27.5,
    baseTurnSpeed: 0.72,
    baseBroadsideDmg: 74,
    baseHeavyDmg: 220,
    baseMortarDmg: 310,
    broadsideReload: 2.5,
    heavyReload: 5.2,
    mortarReload: 7.0,
  },
  {
    id: 'legendary_pilgrim',
    name: 'The Pilgrim',
    className: 'AC Pirates Efsanevi · Hayalet Kalyon',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 0,
    description:
      'AC PIRATES EFSANESİ: Sislerin içinden çıkan zümrüt fenerli gizemli korsan gemisi. Zincirli gülleleri ve hızlı zayıf nokta atışlarıyla rakipleri felce uğratır.',
    hullLength: 26.8,
    hullWidth: 7.0,
    hullHeight: 4.3,
    mastCount: 3,
    hullColor: 0x101c1a,
    trimColor: 0x10b981,
    sailColor: 0x13201e,
    emblemColor: 0x34d399,
    emblemSymbol: 'skull',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 10,
    baseHp: 2850,
    baseSpeed: 26.5,
    baseTurnSpeed: 0.74,
    baseBroadsideDmg: 72,
    baseHeavyDmg: 210,
    baseMortarDmg: 305,
    broadsideReload: 2.35,
    heavyReload: 5.0,
    mortarReload: 6.8,
  },
  {
    id: 'legendary_le_requin',
    name: 'Le Requin',
    className: 'AC Pirates Efsanevi · Köpekbalığı Fırkateyni',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 1650,
    description:
      'AC PIRATES EFSANESİ: Jilet gibi hızı ve tunç koçbaşıyla düşman bordalarını parçalayan yırtıcı fırkateyn. Kısa sürede ardışık salvo atabilir.',
    hullLength: 25.4,
    hullWidth: 6.4,
    hullHeight: 3.9,
    mastCount: 3,
    hullColor: 0x1c1921,
    trimColor: 0xe11d48,
    sailColor: 0x261d22,
    emblemColor: 0xfb7185,
    emblemSymbol: 'blade',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 9,
    baseHp: 2700,
    baseSpeed: 29.0,
    baseTurnSpeed: 0.82,
    baseBroadsideDmg: 76,
    baseHeavyDmg: 225,
    baseMortarDmg: 290,
    broadsideReload: 2.15,
    heavyReload: 4.8,
    mortarReload: 6.9,
  },
  {
    id: 'legendary_queen_anne',
    name: 'Queen Anne’s Revenge',
    className: 'AC Pirates Efsanevi · Karasakal’ın Gemisi',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 1950,
    description:
      'EFSANEVİ: Assassins Creed Pirates ve Black Flag’in korkulan kaptanı Karasakal’ın zırhlı savaş kalyonu. Çift havan topu, alev kırmızısı arması ve 11 çift ağır top bataryası.',
    hullLength: 28.2,
    hullWidth: 7.6,
    hullHeight: 4.6,
    mastCount: 3,
    hullColor: 0x181314,
    trimColor: 0xdc2626,
    sailColor: 0x261718,
    emblemColor: 0xf59e0b,
    emblemSymbol: 'skull',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 11,
    baseHp: 3250,
    baseSpeed: 24.5,
    baseTurnSpeed: 0.65,
    baseBroadsideDmg: 80,
    baseHeavyDmg: 235,
    baseMortarDmg: 345,
    broadsideReload: 2.55,
    heavyReload: 5.3,
    mortarReload: 6.5,
  },
  {
    id: 'legendary_tempest',
    name: 'The Tempest',
    className: 'AC Pirates Efsanevi · Fırtına Kralı',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 2800,
    description:
      'AC PIRATES EFSANESİ: Fırtına mavisi zırhlı gövdesi ve gökyüzünü yaran ağır havan bataryasıyla Karayiplerin en korkulan avcısı.',
    hullLength: 29.0,
    hullWidth: 7.8,
    hullHeight: 4.8,
    mastCount: 3,
    hullColor: 0x0f1f30,
    trimColor: 0x38bdf8,
    sailColor: 0x1b2b3a,
    emblemColor: 0x7dd3fc,
    emblemSymbol: 'cross',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 11,
    baseHp: 3650,
    baseSpeed: 24.8,
    baseTurnSpeed: 0.64,
    baseBroadsideDmg: 86,
    baseHeavyDmg: 255,
    baseMortarDmg: 390,
    broadsideReload: 2.5,
    heavyReload: 5.1,
    mortarReload: 5.9,
  },
  {
    id: 'legendary_dama_negra',
    name: 'La Dama Negra',
    className: 'Efsanevi Gemi · Kara Hanım',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 2400,
    description:
      'EFSANEVİ: Obsidyen zırh plakaları, üç katlı altın varaklı kıç kasarası ve durmaksızın yağan ölümcül havan topu bataryası.',
    hullLength: 29.6,
    hullWidth: 8.2,
    hullHeight: 5.2,
    mastCount: 3,
    hullColor: 0x121317,
    trimColor: 0xb28330,
    sailColor: 0xbab4a4,
    emblemColor: 0x991b1b,
    emblemSymbol: 'cross',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 12,
    baseHp: 3500,
    baseSpeed: 23,
    baseTurnSpeed: 0.62,
    baseBroadsideDmg: 82,
    baseHeavyDmg: 245,
    baseMortarDmg: 380,
    broadsideReload: 2.6,
    heavyReload: 5.4,
    mortarReload: 6.2,
  },
  {
    id: 'legendary_hms_prince',
    name: 'HMS Prince',
    className: 'AC Black Flag Efsanevi · Kraliyet Amiral Gemisi',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 3800,
    description:
      'EFSANEVİ: Üç güverteli görkemli 1. Sınıf Man-o-War. Altın-ebanoz gövdesi, dört katlı arması ve 12 çift ağır topuyla denizlerin mutlak hakimi.',
    hullLength: 30.6,
    hullWidth: 8.4,
    hullHeight: 5.3,
    mastCount: 3,
    hullColor: 0x1a2230,
    trimColor: 0xb48633,
    sailColor: 0xc8bfa9,
    emblemColor: 0x9c661c,
    emblemSymbol: 'crown',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 12,
    baseHp: 4100,
    baseSpeed: 24,
    baseTurnSpeed: 0.6,
    baseBroadsideDmg: 95,
    baseHeavyDmg: 280,
    baseMortarDmg: 360,
    broadsideReload: 2.7,
    heavyReload: 5.2,
    mortarReload: 6.8,
  },
  {
    id: 'legendary_hms_fearless',
    name: 'HMS Fearless',
    className: 'AC Black Flag Resynced · İkiz Kraliyet Zırhlısı',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 3200,
    description:
      'BLACK FLAG RESYNCED EFSANESİ: Eleuthera açıklarında Royal Sovereign ile omuz omuza savaşan siyah yelkenli Britanya 1. Sınıf Man-o-War’ı. Hızlı koçbaşı hamleleri ve yoğun çapraz borda ateşiyle ünlüdür.',
    hullLength: 30.2,
    hullWidth: 8.3,
    hullHeight: 5.25,
    mastCount: 3,
    hullColor: 0x17181d,
    trimColor: 0xae7f30,
    sailColor: 0x242629,
    emblemColor: 0xdc2626,
    emblemSymbol: 'cross',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 3850,
    baseSpeed: 25.8,
    baseTurnSpeed: 0.67,
    baseBroadsideDmg: 90,
    baseHeavyDmg: 268,
    baseMortarDmg: 345,
    broadsideReload: 2.45,
    heavyReload: 4.9,
    mortarReload: 6.6,
  },
  {
    id: 'legendary_royal_sovereign',
    name: 'Royal Sovereign',
    className: 'AC Black Flag Resynced · Kraliyet Baş Sancak Gemisi',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 0,
    description:
      'BLACK FLAG RESYNCED EFSANESİ: HMS Fearless’ın ikiz kardeşi ve Kraliyet Donanması’nın altın pruvalı dev sancak gemisi. Üç katlı top güvertesi, çift cıvadra sereni ve kırılmaz meşe-bakır gövdesiyle filoları ezer.',
    hullLength: 31.0,
    hullWidth: 8.5,
    hullHeight: 5.35,
    mastCount: 3,
    hullColor: 0x151b26,
    trimColor: 0xb68632,
    sailColor: 0xc9c0ab,
    emblemColor: 0x991b1b,
    emblemSymbol: 'crown',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 4250,
    baseSpeed: 24.6,
    baseTurnSpeed: 0.62,
    baseBroadsideDmg: 98,
    baseHeavyDmg: 290,
    baseMortarDmg: 375,
    broadsideReload: 2.55,
    heavyReload: 5.0,
    mortarReload: 6.4,
  },
  {
    id: 'legendary_storm_fortress',
    name: 'Storm Fortress',
    className: 'AC Efsanevi · Yüzen Kale',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 4600,
    description:
      'ZİRVE EFSANESİ: 13 çift ağır top bataryası, çift katlı meşe-demir zırhı ve aralıksız havan yağmuruyla durdurulamayan savaş kalesi.',
    hullLength: 31.2,
    hullWidth: 8.5,
    hullHeight: 5.3,
    mastCount: 3,
    hullColor: 0x0e0f14,
    trimColor: 0xdc2626,
    sailColor: 0x0d0e12,
    emblemColor: 0xf8fafc,
    emblemSymbol: 'skull',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 4500,
    baseSpeed: 23.8,
    baseTurnSpeed: 1.02,
    baseBroadsideDmg: 102,
    baseHeavyDmg: 300,
    baseMortarDmg: 410,
    broadsideReload: 2.5,
    heavyReload: 4.8,
    mortarReload: 6.0,
  },
  // ASSASSIN'S CREED ROGUE SHIPS
  {
    id: 'rogue_morrigan',
    name: 'The Morrigan',
    className: 'AC Rogue · Buzkıran Savaş Brik’i',
    shipClass: 'brig',
    isLegendary: true,
    cost: 0,
    description:
      'AC ROGUE EFSANESİ: Shay Patrick Cormac’ın Kuzey Atlantik buzkıran koçbaşıyla donatılmış hızlı savaş gemisi. Çelik pruvası, kızıl-siyah arması ve Puckle topçu ateşiyle avını yakalar.',
    hullLength: 24.6,
    hullWidth: 6.3,
    hullHeight: 3.9,
    mastCount: 2,
    hullColor: 0x16181e,
    trimColor: 0xb91c1c,
    sailColor: 0x1f1d22,
    emblemColor: 0xdc2626,
    emblemSymbol: 'cross',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 9,
    baseHp: 2850,
    baseSpeed: 28.5,
    baseTurnSpeed: 0.84,
    baseBroadsideDmg: 76,
    baseHeavyDmg: 225,
    baseMortarDmg: 300,
    broadsideReload: 2.2,
    heavyReload: 4.8,
    mortarReload: 6.6,
  },
  {
    id: 'legendary_couronne',
    name: 'The Couronne',
    className: 'AC Rogue Efsanevi · Labrador Amiral Gemisi',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 0,
    description:
      'AC ROGUE EFSANESİ: Labrador Savaşı’nın efsanevi Fransız Kraliyet Man-o’-War’ı. Lacivert-altın üç katlı gövdesi ve kraliyet zambağı işlemeli dört katlı yelkenleriyle hüküm sürer.',
    hullLength: 30.8,
    hullWidth: 8.4,
    hullHeight: 5.3,
    mastCount: 3,
    hullColor: 0x142136,
    trimColor: 0xd4a030,
    sailColor: 0xc9c2ae,
    emblemColor: 0x1d4ed8,
    emblemSymbol: 'crown',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 4200,
    baseSpeed: 24.5,
    baseTurnSpeed: 0.62,
    baseBroadsideDmg: 96,
    baseHeavyDmg: 285,
    baseMortarDmg: 375,
    broadsideReload: 2.55,
    heavyReload: 5.0,
    mortarReload: 6.4,
  },
  {
    id: 'legendary_formidable',
    name: 'Formidable',
    className: 'AC Rogue Efsanevi · Quiberon Kalesi',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 3600,
    description:
      'AC ROGUE EFSANESİ: Quiberon Körfezi’nde efsaneleşen zırhlı Man-o’-War. Obsidyen-kızıl bordaları, çift katlı havan ateşi ve güneş armalı yelkenleriyle filoları kırar.',
    hullLength: 31.0,
    hullWidth: 8.5,
    hullHeight: 5.35,
    mastCount: 3,
    hullColor: 0x18141a,
    trimColor: 0xc83228,
    sailColor: 0x24191c,
    emblemColor: 0xfbbf24,
    emblemSymbol: 'sun',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 4350,
    baseSpeed: 24.0,
    baseTurnSpeed: 0.60,
    baseBroadsideDmg: 99,
    baseHeavyDmg: 295,
    baseMortarDmg: 395,
    broadsideReload: 2.5,
    heavyReload: 4.9,
    mortarReload: 6.1,
  },
  {
    id: 'legendary_cauldron',
    name: 'The Cauldron',
    className: 'AC Rogue Efsanevi · Alevli İkiz Man-o’-War',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 2900,
    description:
      'AC ROGUE EFSANESİ: The Pilgrim ile omuz omuza çarpışan volkanik demir Man-o’-War. Kızgın gülle bataryası ve kor alevli zırhıyla yakın mesafede yakıp yıkar.',
    hullLength: 29.8,
    hullWidth: 8.1,
    hullHeight: 5.15,
    mastCount: 3,
    hullColor: 0x1d1310,
    trimColor: 0xf97316,
    sailColor: 0x241612,
    emblemColor: 0xfb923c,
    emblemSymbol: 'blade',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 12,
    baseHp: 3950,
    baseSpeed: 25.0,
    baseTurnSpeed: 0.64,
    baseBroadsideDmg: 92,
    baseHeavyDmg: 280,
    baseMortarDmg: 370,
    broadsideReload: 2.45,
    heavyReload: 4.75,
    mortarReload: 6.3,
  },
  // ASSASSIN'S CREED PIRATES LATEST EDITION — SHIP OF THE LINE & MAN O' WAR
  {
    id: 'legendary_untamed',
    name: 'The Untamed',
    className: 'AC Pirates Efsanevi · Man-o’-War',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 3400,
    description:
      'AC PIRATES EFSANESİ: Kömür siyahı yelkenleri üzerindeki kan kırmızısı iblis arması ve 3 güverteli altın şeritli gövdesiyle denizlerin dizginlenemez avcısı.',
    hullLength: 30.4,
    hullWidth: 8.3,
    hullHeight: 5.25,
    mastCount: 3,
    hullColor: 0x141418,
    trimColor: 0xd4a030,
    sailColor: 0x17171a,
    emblemColor: 0xdc2626,
    emblemSymbol: 'skull',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 4150,
    baseSpeed: 25.6,
    baseTurnSpeed: 0.66,
    baseBroadsideDmg: 96,
    baseHeavyDmg: 285,
    baseMortarDmg: 370,
    broadsideReload: 2.4,
    heavyReload: 4.85,
    mortarReload: 6.3,
  },
  {
    id: 'legendary_goliath',
    name: 'The Goliath',
    className: 'AC Pirates Efsanevi · Dev Man-o’-War',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 2600,
    description:
      'AC PIRATES EFSANESİ: Ağır meşe ve tunç kaplı devasa savaş gemisi. Yüksek gövde dayanıklılığı ve sarsıcı borda ateşiyle düşman hatlarını yarar.',
    hullLength: 30.6,
    hullWidth: 8.4,
    hullHeight: 5.3,
    mastCount: 3,
    hullColor: 0x221712,
    trimColor: 0xc28e32,
    sailColor: 0xbcb19b,
    emblemColor: 0x7f1d1d,
    emblemSymbol: 'crown',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 13,
    baseHp: 4400,
    baseSpeed: 23.4,
    baseTurnSpeed: 0.59,
    baseBroadsideDmg: 98,
    baseHeavyDmg: 292,
    baseMortarDmg: 385,
    broadsideReload: 2.6,
    heavyReload: 5.1,
    mortarReload: 6.5,
  },
  {
    id: 'legendary_devils_due',
    name: "The Devil's Due",
    className: 'AC Pirates Zirve · Ship of the Line',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 0,
    description:
      'EFSANEVİ SHIP OF THE LINE: Dev çelik hilal orak koçbaşı, üç katlı altın-abanoz top güvertesi, siyah-bordo çizgili arması ve altın kanatlı ejderha nişanıyla gece fırtınalarının hükümdarı.',
    hullLength: 31.6,
    hullWidth: 8.6,
    hullHeight: 5.45,
    mastCount: 3,
    hullColor: 0x111216,
    trimColor: 0xd4a030,
    sailColor: 0x4f121d,
    emblemColor: 0xf5c438,
    emblemSymbol: 'blade',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 14,
    baseHp: 4850,
    baseSpeed: 26.2,
    baseTurnSpeed: 0.67,
    baseBroadsideDmg: 108,
    baseHeavyDmg: 315,
    baseMortarDmg: 425,
    broadsideReload: 2.3,
    heavyReload: 4.65,
    mortarReload: 5.8,
  },
  {
    id: 'legendary_emperor',
    name: 'The Emperor of the Seas',
    className: 'AC Pirates Zirve · Ship of the Line',
    shipClass: 'legendary',
    isLegendary: true,
    cost: 0,
    description:
      'DENİZLERİN İMPARATORU: Mavi Deniz Ejderhası baş heykeli, altın zıpkın koçbaşı, yıldızlı safir mavisi arması ve altın ön yelkenleriyle AC Pirates’ın en görkemli 1. Sınıf Ship of the Line sancak gemisi.',
    hullLength: 31.8,
    hullWidth: 8.7,
    hullHeight: 5.5,
    mastCount: 3,
    hullColor: 0x171210,
    trimColor: 0xe3b034,
    sailColor: 0x143c7a,
    emblemColor: 0xf6c945,
    emblemSymbol: 'sun',
    hasRam: true,
    hasLanterns: true,
    cannonPairsPerSide: 14,
    baseHp: 4950,
    baseSpeed: 26.8,
    baseTurnSpeed: 0.68,
    baseBroadsideDmg: 110,
    baseHeavyDmg: 325,
    baseMortarDmg: 435,
    broadsideReload: 2.25,
    heavyReload: 4.55,
    mortarReload: 5.7,
  },
];

export interface UpgradeMeta {
  key: UpgradeKey;
  label: string;
  desc: string;
  baseCost: number;
}

export const UPGRADE_DEFS: UpgradeMeta[] = [
  {
    key: 'hull',
    label: 'Gövde Zırhı',
    desc: 'Maksimum dayanıklılığı (+%22) ve demir kaplamayı artırır.',
    baseCost: 250,
  },
  {
    key: 'broadside',
    label: 'Top Bataryaları',
    desc: 'Borda hasarını (+%20), dolum hızını ve Büyük Salvo yenilenmesini (+%4) artırır.',
    baseCost: 280,
  },
  {
    key: 'heavy',
    label: 'Ağır Top (Kızgın Gülle)',
    desc: 'Kapasiteyi (15 → 40), anlık 3× alevli hasarı ve yanma süresini (5→9s) artırır; güverteye ocak ekler.',
    baseCost: 320,
  },
  {
    key: 'mortar',
    label: 'Havan Topu',
    desc: 'Uzun menzilli havan patlama çapını ve hasarını (+%25) artırır.',
    baseCost: 350,
  },
  {
    key: 'sails',
    label: 'Yelken & Dümen',
    desc: 'Azami deniz hızını (+%12) ve dönüş çevikliğini artırır.',
    baseCost: 220,
  },
];

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const def = UPGRADE_DEFS.find((u) => u.key === key)!;
  return Math.round(def.baseCost * Math.pow(1.65, currentLevel - 1));
}

export interface ComputedShipStats {
  maxHp: number;
  maxSpeed: number;
  turnSpeed: number;
  broadsideDmg: number;
  heavyDmg: number;
  mortarDmg: number;
  chainDmg: number;
  broadsideReload: number;
  heavyReload: number;
  mortarReload: number;
  chainReload: number;
  heavyMaxAmmo: number;
  heavyBurnDuration: number;
}

export function computeShipStats(spec: ShipSpec, levels: UpgradeLevels): ComputedShipStats {
  const hullMult = 1 + (levels.hull - 1) * 0.22;
  const broadMult = 1 + (levels.broadside - 1) * 0.2;
  const heavyMult = 1 + (levels.heavy - 1) * 0.24;
  const mortarMult = 1 + (levels.mortar - 1) * 0.25;
  const sailMult = 1 + (levels.sails - 1) * 0.12;
  const reloadReduction = 1 - (levels.broadside - 1) * 0.06;
  const heavyAmmoTable = [15, 21, 28, 34, 40];
  const heavyMaxAmmo = heavyAmmoTable[Math.max(0, Math.min(4, Math.floor(levels.heavy) - 1))];
  const heavyBurnDuration = 5 + (Math.max(1, Math.min(5, levels.heavy)) - 1) * 1.0;

  return {
    maxHp: Math.round(spec.baseHp * hullMult),
    maxSpeed: Number((spec.baseSpeed * sailMult).toFixed(1)),
    turnSpeed: Number((spec.baseTurnSpeed * (1 + (levels.sails - 1) * 0.1)).toFixed(2)),
    broadsideDmg: Math.round(spec.baseBroadsideDmg * broadMult),
    heavyDmg: Math.round(spec.baseHeavyDmg * heavyMult),
    mortarDmg: Math.round(spec.baseMortarDmg * mortarMult),
    chainDmg: Math.round(spec.baseBroadsideDmg * 1.35 * broadMult),
    broadsideReload: Math.max(1.2, Number((spec.broadsideReload * reloadReduction).toFixed(2))),
    heavyReload: Math.max(2.6, Number((spec.heavyReload * (1 - (levels.heavy - 1) * 0.06)).toFixed(2))),
    mortarReload: Math.max(3.5, Number((spec.mortarReload * (1 - (levels.mortar - 1) * 0.06)).toFixed(2))),
    chainReload: Math.max(3.6, Number((spec.heavyReload * 0.92 * reloadReduction).toFixed(2))),
    heavyMaxAmmo,
    heavyBurnDuration,
  };
}

export function getShipById(id: string): ShipSpec {
  return SHIPS_CATALOG.find((s) => s.id === id) || SHIPS_CATALOG[1];
}
