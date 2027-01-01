import { CrewAssignment } from './crewData';
import {
  DEFAULT_OWNED_COSMETICS,
  DEFAULT_SHIP_CUSTOMIZATION,
  OwnedCosmetics,
  ShipCustomization,
  normalizeCustomization,
} from './customizationData';
import { FleetOrderMode, MAX_ALLIED_FLEET, SideQuestKind } from './fleetQuestData';
import { TradeGoodId } from './portCityData';
import { WorldRegionId } from './regions';
import { DEFAULT_GRAPHICS, GraphicsSettings, QualityPreset, UpgradeLevels, WeatherType, getColorGradePreset, normalizeQualityPreset } from './shipsData';

export type ControlMode = 'wheel' | 'buttons' | 'joystick';

const STORAGE_KEY = 'karayip_sancaklari_save_v1';

export interface PlayerProgress {
  gold: number;
  infamy: number;
  shipsSunk: number;
  selectedShipId: string;
  unlockedShips: string[];
  upgrades: Record<string, UpgradeLevels>;
  customizations: Record<string, ShipCustomization>;
  ownedCosmetics: OwnedCosmetics;
  starterGrantV2?: boolean;
  selectedCaptainId: string;
  unlockedCaptains: string[];
  assignedCrew: CrewAssignment;
  unlockedCrew: string[];
  quality: QualityPreset;
  graphics: GraphicsSettings;
  regionId: WorldRegionId;
  controlMode: ControlMode;
  soundEnabled: boolean;
  autoTimeCycle: boolean;
  timeOfDay: number; // 0..1 (0.25 = dawn, 0.5 = noon, 0.75 = sunset, 0.0/1.0 = midnight)
  autoWeather: boolean;
  weather: WeatherType;
  ownedFleetIds: string[];
  fleetOrder: FleetOrderMode;
  bestWave: number;
  completedQuests: number;
  activeQuestId: SideQuestKind;
  activeQuestProgress: number;
  lootCrates: number;
  tradeCargo: Record<TradeGoodId, number>;
  crewMorale: number;
  activeBountyId: string | null;
  defeatedLegendaryIds: string[];
  capturedFortIds: string[];
  exploredCells: string[];
  shantyEnabled: boolean;
}

const DEFAULT_UPGRADES: UpgradeLevels = {
  hull: 1,
  broadside: 1,
  heavy: 1,
  mortar: 1,
  sails: 1,
};

const DEFAULT_CREW_ASSIGNMENT: CrewAssignment = {
  gunner: 'crew_gunner_vasco',
  helmsman: 'crew_helm_anne',
  quartermaster: 'crew_qm_adewale',
  carpenter: 'crew_carp_morgan',
};

export const DEFAULT_PROGRESS: PlayerProgress = {
  gold: 8500,
  infamy: 0,
  shipsSunk: 0,
  selectedShipId: 'brig_jackdaw',
  unlockedShips: [
    'schooner_black_dragon',
    'schooner_labuse',
    'brig_jackdaw',
    'rogue_morrigan',
    'legendary_impoluto',
    'legendary_royal_sovereign',
    'legendary_couronne',
    'legendary_devils_due',
    'legendary_emperor',
  ],
  upgrades: {
    schooner_black_dragon: { ...DEFAULT_UPGRADES },
    schooner_labuse: { ...DEFAULT_UPGRADES },
    brig_jackdaw: { ...DEFAULT_UPGRADES },
    rogue_morrigan: { ...DEFAULT_UPGRADES },
    legendary_impoluto: { ...DEFAULT_UPGRADES },
    legendary_royal_sovereign: { ...DEFAULT_UPGRADES },
    legendary_couronne: { ...DEFAULT_UPGRADES },
    legendary_devils_due: { ...DEFAULT_UPGRADES },
    legendary_emperor: { ...DEFAULT_UPGRADES },
  },
  customizations: {},
  ownedCosmetics: structuredClone(DEFAULT_OWNED_COSMETICS),
  starterGrantV2: true,
  selectedCaptainId: 'captain_alonzo',
  unlockedCaptains: ['captain_alonzo', 'captain_kenway', 'captain_shay'],
  assignedCrew: { ...DEFAULT_CREW_ASSIGNMENT },
  unlockedCrew: [
    'crew_gunner_vasco',
    'crew_helm_anne',
    'crew_qm_adewale',
    'crew_carp_morgan',
  ],
  quality: 'auto',
  graphics: { ...DEFAULT_GRAPHICS },
  regionId: 'caribbean',
  controlMode: 'wheel',
  soundEnabled: true,
  autoTimeCycle: true,
  timeOfDay: 0.64, // Dramatic golden hour afternoon initially
  autoWeather: true,
  weather: 'clear',
  ownedFleetIds: [],
  fleetOrder: 'follow',
  bestWave: 1,
  completedQuests: 0,
  activeQuestId: 'sink_enemies',
  activeQuestProgress: 0,
  lootCrates: 0,
  tradeCargo: { rum: 0, spices: 0, cloth: 0 },
  crewMorale: 85,
  activeBountyId: null,
  defeatedLegendaryIds: [],
  capturedFortIds: [],
  exploredCells: ['0_0'],
  shantyEnabled: true,
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;

    let gold = typeof parsed.gold === 'number' && Number.isFinite(parsed.gold) ? parsed.gold : DEFAULT_PROGRESS.gold;
    if (!parsed.starterGrantV2 && gold < 2500) {
      gold += 7500;
    }

    const rawOwned = parsed.ownedCosmetics;
    const ownedCosmetics: OwnedCosmetics = {
      hullStyles: Array.from(new Set([...DEFAULT_OWNED_COSMETICS.hullStyles, ...(rawOwned?.hullStyles || [])])),
      sailColors: Array.from(new Set([...DEFAULT_OWNED_COSMETICS.sailColors, ...(rawOwned?.sailColors || [])])),
      sailEmblems: Array.from(new Set([...DEFAULT_OWNED_COSMETICS.sailEmblems, ...(rawOwned?.sailEmblems || [])])),
      figureheads: Array.from(new Set([...DEFAULT_OWNED_COSMETICS.figureheads, ...(rawOwned?.figureheads || [])])),
    };

    const customizations: Record<string, ShipCustomization> = {};
    if (parsed.customizations && typeof parsed.customizations === 'object') {
      for (const [shipId, custom] of Object.entries(parsed.customizations)) {
        customizations[shipId] = normalizeCustomization(custom);
      }
    }

    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      gold,
      starterGrantV2: true,
      ownedCosmetics,
      customizations,
      quality: normalizeQualityPreset(parsed.quality),
      unlockedShips: Array.from(
        new Set([...DEFAULT_PROGRESS.unlockedShips, ...(parsed.unlockedShips || [])])
      ),
      unlockedCaptains: Array.from(
        new Set([...DEFAULT_PROGRESS.unlockedCaptains, ...(parsed.unlockedCaptains || [])])
      ),
      unlockedCrew: Array.from(
        new Set([...DEFAULT_PROGRESS.unlockedCrew, ...(parsed.unlockedCrew || [])])
      ),
      assignedCrew: {
        ...DEFAULT_CREW_ASSIGNMENT,
        ...(parsed.assignedCrew || {}),
      },
      upgrades: {
        ...DEFAULT_PROGRESS.upgrades,
        ...(parsed.upgrades || {}),
      },
      graphics: {
        ...DEFAULT_GRAPHICS,
        ...(parsed.graphics || {}),
        colorGradePreset: getColorGradePreset(parsed.graphics?.colorGradePreset).id,
        gradeIntensity:
          typeof parsed.graphics?.gradeIntensity === 'number' && Number.isFinite(parsed.graphics.gradeIntensity)
            ? Math.max(0, Math.min(1.25, parsed.graphics.gradeIntensity))
            : DEFAULT_GRAPHICS.gradeIntensity,
        temperature:
          typeof parsed.graphics?.temperature === 'number' && Number.isFinite(parsed.graphics.temperature)
            ? Math.max(-0.5, Math.min(0.5, parsed.graphics.temperature))
            : DEFAULT_GRAPHICS.temperature,
        tint:
          typeof parsed.graphics?.tint === 'number' && Number.isFinite(parsed.graphics.tint)
            ? Math.max(-0.5, Math.min(0.5, parsed.graphics.tint))
            : DEFAULT_GRAPHICS.tint,
        shadowLift:
          typeof parsed.graphics?.shadowLift === 'number' && Number.isFinite(parsed.graphics.shadowLift)
            ? Math.max(-0.2, Math.min(0.2, parsed.graphics.shadowLift))
            : DEFAULT_GRAPHICS.shadowLift,
        graphicsApi:
          parsed.graphics?.graphicsApi === 'd3d11' ||
          parsed.graphics?.graphicsApi === 'vulkan' ||
          parsed.graphics?.graphicsApi === 'gl' ||
          parsed.graphics?.graphicsApi === 'auto'
            ? parsed.graphics.graphicsApi
            : DEFAULT_GRAPHICS.graphicsApi,
        antiAliasing:
          parsed.graphics?.antiAliasing === 'off' ||
          parsed.graphics?.antiAliasing === 'fxaa' ||
          parsed.graphics?.antiAliasing === 'msaa_fxaa'
            ? parsed.graphics.antiAliasing
            : DEFAULT_GRAPHICS.antiAliasing,
        anisotropy:
          parsed.graphics?.anisotropy === 1 ||
          parsed.graphics?.anisotropy === 4 ||
          parsed.graphics?.anisotropy === 8 ||
          parsed.graphics?.anisotropy === 16
            ? parsed.graphics.anisotropy
            : DEFAULT_GRAPHICS.anisotropy,
        oceanQuality:
          parsed.graphics?.oceanQuality === 'standard' ||
          parsed.graphics?.oceanQuality === 'high' ||
          parsed.graphics?.oceanQuality === 'resynced'
            ? parsed.graphics.oceanQuality
            : DEFAULT_GRAPHICS.oceanQuality,
        volumetricSun:
          typeof parsed.graphics?.volumetricSun === 'boolean'
            ? parsed.graphics.volumetricSun
            : DEFAULT_GRAPHICS.volumetricSun,
        fpsCap:
          parsed.graphics?.fpsCap === 0 ||
          parsed.graphics?.fpsCap === 30 ||
          parsed.graphics?.fpsCap === 60 ||
          parsed.graphics?.fpsCap === 120 ||
          parsed.graphics?.fpsCap === 144
            ? parsed.graphics.fpsCap
            : DEFAULT_GRAPHICS.fpsCap,
        vsync:
          typeof parsed.graphics?.vsync === 'boolean'
            ? parsed.graphics.vsync
            : DEFAULT_GRAPHICS.vsync,
        displayMode:
          parsed.graphics?.displayMode === 'fullscreen' ||
          parsed.graphics?.displayMode === 'borderless' ||
          parsed.graphics?.displayMode === 'windowed'
            ? parsed.graphics.displayMode
            : DEFAULT_GRAPHICS.displayMode,
      },
      ownedFleetIds: Array.isArray(parsed.ownedFleetIds)
        ? parsed.ownedFleetIds.slice(0, MAX_ALLIED_FLEET)
        : [],
      fleetOrder: parsed.fleetOrder === 'attack' ? 'attack' : 'follow',
      bestWave: typeof parsed.bestWave === 'number' && parsed.bestWave >= 1 ? Math.floor(parsed.bestWave) : 1,
      completedQuests:
        typeof parsed.completedQuests === 'number' && parsed.completedQuests >= 0
          ? Math.floor(parsed.completedQuests)
          : 0,
      activeQuestId: parsed.activeQuestId || 'sink_enemies',
      activeQuestProgress:
        typeof parsed.activeQuestProgress === 'number' && parsed.activeQuestProgress >= 0
          ? Math.floor(parsed.activeQuestProgress)
          : 0,
      lootCrates:
        typeof parsed.lootCrates === 'number' && parsed.lootCrates >= 0
          ? Math.floor(parsed.lootCrates)
          : 0,
      tradeCargo: {
        rum: Math.max(0, Math.floor(parsed.tradeCargo?.rum ?? 0)),
        spices: Math.max(0, Math.floor(parsed.tradeCargo?.spices ?? 0)),
        cloth: Math.max(0, Math.floor(parsed.tradeCargo?.cloth ?? 0)),
      },
      crewMorale:
        typeof parsed.crewMorale === 'number'
          ? Math.max(40, Math.min(100, Math.round(parsed.crewMorale)))
          : 85,
      activeBountyId: typeof parsed.activeBountyId === 'string' ? parsed.activeBountyId : null,
      defeatedLegendaryIds: [],
      capturedFortIds: Array.isArray(parsed.capturedFortIds)
        ? Array.from(new Set(parsed.capturedFortIds.filter((v): v is string => typeof v === 'string')))
        : [],
      exploredCells: Array.isArray(parsed.exploredCells)
        ? Array.from(new Set(parsed.exploredCells.filter((v): v is string => typeof v === 'string'))).slice(0, 600)
        : ['0_0'],
      shantyEnabled: typeof parsed.shantyEnabled === 'boolean' ? parsed.shantyEnabled : true,
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function getShipUpgrades(progress: PlayerProgress, shipId: string): UpgradeLevels {
  return progress.upgrades[shipId] || { ...DEFAULT_UPGRADES };
}

export function getShipCustomization(progress: PlayerProgress, shipId: string): ShipCustomization {
  return normalizeCustomization(progress.customizations?.[shipId] || DEFAULT_SHIP_CUSTOMIZATION);
}

export function isDevBuild(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
  }
  return false;
}
