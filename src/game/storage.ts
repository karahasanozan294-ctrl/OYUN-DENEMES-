import { WorldRegionId } from './regions';
import { DEFAULT_GRAPHICS, GraphicsSettings, QualityPreset, UpgradeLevels, WeatherType, normalizeQualityPreset } from './shipsData';

export type ControlMode = 'wheel' | 'buttons' | 'joystick';

const STORAGE_KEY = 'karayip_sancaklari_save_v1';

export interface PlayerProgress {
  gold: number;
  infamy: number;
  shipsSunk: number;
  selectedShipId: string;
  unlockedShips: string[];
  upgrades: Record<string, UpgradeLevels>;
  quality: QualityPreset;
  graphics: GraphicsSettings;
  regionId: WorldRegionId;
  controlMode: ControlMode;
  soundEnabled: boolean;
  autoTimeCycle: boolean;
  timeOfDay: number; // 0..1 (0.25 = dawn, 0.5 = noon, 0.75 = sunset, 0.0/1.0 = midnight)
  weather: WeatherType;
}

const DEFAULT_UPGRADES: UpgradeLevels = {
  hull: 1,
  broadside: 1,
  heavy: 1,
  mortar: 1,
  sails: 1,
};

export const DEFAULT_PROGRESS: PlayerProgress = {
  gold: 1000,
  infamy: 0,
  shipsSunk: 0,
  selectedShipId: 'brig_jackdaw',
  unlockedShips: ['schooner_black_dragon', 'schooner_labuse', 'brig_jackdaw', 'legendary_impoluto'],
  upgrades: {
    schooner_black_dragon: { ...DEFAULT_UPGRADES },
    schooner_labuse: { ...DEFAULT_UPGRADES },
    brig_jackdaw: { ...DEFAULT_UPGRADES },
    legendary_impoluto: { ...DEFAULT_UPGRADES },
  },
  quality: 'auto',
  graphics: { ...DEFAULT_GRAPHICS },
  regionId: 'caribbean',
  controlMode: 'wheel',
  soundEnabled: true,
  autoTimeCycle: true,
  timeOfDay: 0.64, // Dramatic golden hour afternoon initially
  weather: 'clear',
};

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      quality: normalizeQualityPreset(parsed.quality),
      unlockedShips: Array.from(
        new Set([...DEFAULT_PROGRESS.unlockedShips, ...(parsed.unlockedShips || [])])
      ),
      upgrades: {
        ...DEFAULT_PROGRESS.upgrades,
        ...(parsed.upgrades || {}),
      },
      graphics: {
        ...DEFAULT_GRAPHICS,
        ...(parsed.graphics || {}),
      },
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

export function isDevBuild(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host.startsWith('ais-dev-');
  }
  return false;
}
