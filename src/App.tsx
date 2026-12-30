import { useCallback, useEffect, useRef, useState } from 'react';
import { BoardingModal } from './components/BoardingModal';
import { CrewModal } from './components/CrewModal';
import { GameHUD } from './components/GameHUD';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PortCityModal } from './components/PortCityModal';
import { ShipyardModal, CosmeticCategory } from './components/ShipyardModal';
import { WorldMapModal } from './components/WorldMapModal';
import { GameHudSnapshot, NavalEngine } from './game/NavalEngine';
import { clearCustomBossTrack, loadCustomBossTrack, saveCustomBossTrack } from './game/customAudioDb';
import { CaptainSpec, CrewMemberSpec, CrewRole } from './game/crewData';
import { FigureheadId, HULL_STYLES, HullStyleId, SAIL_COLORS, SailColorId, SailEmblemId } from './game/customizationData';
import { AlliedShipSpec, FleetOrderMode, MAX_ALLIED_FLEET } from './game/fleetQuestData';
import {
  BountyContractDef,
  LOOT_CRATE_SELL_PRICE,
  TAVERN_MORALE_COST,
  TradeGoodId,
  getPortCityById,
} from './game/portCityData';
import { WorldRegionId, getRegionById } from './game/regions';
import {
  GraphicsSettings,
  QualityPreset,
  SHIPS_CATALOG,
  ShipSpec,
  UpgradeKey,
  WeatherType,
  getQualityProfile,
  getShipById,
  getUpgradeCost,
} from './game/shipsData';
import {
  ControlMode,
  PlayerProgress,
  getShipCustomization,
  getShipUpgrades,
  isDevBuild,
  loadProgress,
  saveProgress,
} from './game/storage';
import {
  DesktopDisplayMode,
  DesktopSystemGpuInfo,
  DetectedGpuProfile,
  GraphicsApiMode,
} from './game/pcGraphics';

const INITIAL_HUD: GameHudSnapshot = {
  hp: 1200,
  maxHp: 1200,
  speedKnots: 0,
  sailLevel: 2,
  headingDeg: 0,
  camYawOffsetDeg: 0,
  playerX: 0,
  playerZ: 0,
  broadsideCd: 0,
  broadsideMaxCd: 2.7,
  heavyCd: 0,
  heavyMaxCd: 5.8,
  mortarCd: 0,
  mortarMaxCd: 7.8,
  chainCd: 0,
  chainMaxCd: 5.2,
  fireCd: 0,
  fireMaxCd: 3.0,
  grapeCd: 0,
  grapeMaxCd: 3.8,
  selectedAmmo: 'fire',
  mortarAimActive: false,
  mortarTargetDist: 0,
  braceCd: 0,
  braceMaxCd: 4.6,
  braceActive: false,
  braceTimeLeft: 0,
  shipAbilityName: 'Jackdaw Ateş Çemberi',
  shipAbilityIcon: 'flame',
  shipAbilitySummary: '360° alevli yakın alan patlamasıyla çevredeki tüm gemilere ateş hasarı verir.',
  shipAbilityCd: 0,
  shipAbilityMaxCd: 18,
  shipAbilityActive: false,
  shipAbilityTimeLeft: 0,
  activeCaptainName: 'Alonzo Batilla',
  synergyNote: null,
  lockedTargetName: null,
  lockedTargetClass: '',
  lockedTargetIsBoss: false,
  lockedTargetHp: 0,
  lockedTargetMaxHp: 1,
  lockedTargetDist: 0,
  lockedTargetWeakPoint: 0,
  lockedTargetSlowed: 0,
  lockedTargetCrewSlowed: 0,
  incomingAttack: null,
  timeOfDay: 0.42,
  weather: 'clear',
  enemies: [],
  islands: [],
  nearbyEvent: null,
  isSunk: false,
  inIceZone: false,
  regionId: 'caribbean',
  rudderSteer: 0,
  windAngleDeg: 36,
  windRelativeDeg: 36,
  windEfficiencyPct: 103,
  allies: [],
  loots: [],
  hazards: [],
  fleetOrder: 'follow',
  wave: 1,
  waveTitle: 'DALGA 1: Kaçakçı Filosu Yaklaşıyor',
  waveBannerTimer: 0,
  waveIntermissionSec: 0,
  waveEnemiesLeft: 0,
  bestWave: 1,
  bossHud: null,
  legendaryMarkers: [],
  activeQuest: {
    id: 'sink_enemies',
    title: '3 Düşman Gemisi Batır',
    progress: 0,
    target: 3,
    rewardGold: 650,
  },
  inFogBank: false,
  nearWaterspout: false,
  ports: [],
  safeHarborName: null,
  dockablePort: null,
  inHostilePortRange: false,
  forts: [],
  fortSiegeHud: null,
  wrecks: [],
  salvageHud: null,
  volleyResetCd: 0,
  volleyResetMaxCd: 24,
  boardableEnemy: null,
  heavyAmmo: 15,
  heavyMaxAmmo: 15,
  enemyInHeavyRange: false,
  swivelTarget: null,
  shantyPlaying: false,
  shantyTrackTitle: 'Drunken Sailor',
  shantyEnabled: true,
  activeWaypoint: null,
  inCombat: false,
  exploredCells: ['0_0'],
  boardingTarget: null,
  legendaryCutscene: null,
};

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<NavalEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [shipyardOpen, setShipyardOpen] = useState(false);
  const [crewOpen, setCrewOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [activePortId, setActivePortId] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [customBossTrackName, setCustomBossTrackName] = useState<string | null>(null);
  const [gpuProfile, setGpuProfile] = useState<DetectedGpuProfile | null>(null);
  const [desktopGpuInfo, setDesktopGpuInfo] = useState<DesktopSystemGpuInfo | null>(null);
  const [apiRestartPending, setApiRestartPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadCustomBossTrack()
      .then((rec) => {
        if (!cancelled && rec) {
          setCustomBossTrackName(rec.name);
        }
      })
      .catch(() => {
        // Ignore IndexedDB unavailability
      });

    const bridge = window.karayipDesktop;
    if (bridge?.isDesktop) {
      bridge
        .getConfig()
        .then((cfg) => {
          if (cancelled) return;
          setProgress((prev) => ({
            ...prev,
            graphics: {
              ...prev.graphics,
              graphicsApi: cfg.graphicsApi ?? prev.graphics.graphicsApi,
              vsync: typeof cfg.vsync === 'boolean' ? cfg.vsync : prev.graphics.vsync,
              fpsCap: typeof cfg.fpsCap === 'number' ? cfg.fpsCap : prev.graphics.fpsCap,
              displayMode: cfg.displayMode ?? prev.graphics.displayMode,
            },
          }));
        })
        .catch(() => {
          // Ignore desktop config read error
        });
      bridge
        .getSystemGpuInfo()
        .then((info) => {
          if (!cancelled) setDesktopGpuInfo(info);
        })
        .catch(() => {
          // Ignore desktop GPU info error
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync progress changes to localStorage & ref
  useEffect(() => {
    progressRef.current = progress;
    saveProgress(progress);
  }, [progress]);

  // Initialize Three.js NavalEngine once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = loadProgress();
    const initialUpgrades = getShipUpgrades(initial, initial.selectedShipId);

    const engine = new NavalEngine(
      container,
      initial.selectedShipId,
      initialUpgrades,
      {
        quality: initial.quality,
        graphics: initial.graphics,
        regionId: initial.regionId,
        timeOfDay: initial.timeOfDay,
        autoTimeCycle: initial.autoTimeCycle,
        weather: initial.weather,
        autoWeather: initial.autoWeather,
        soundEnabled: initial.soundEnabled,
        captainId: initial.selectedCaptainId,
        assignedCrew: initial.assignedCrew,
        customization: getShipCustomization(initial, initial.selectedShipId),
        ownedFleetIds: initial.ownedFleetIds,
        fleetOrder: initial.fleetOrder,
        bestWave: initial.bestWave,
        completedQuests: initial.completedQuests,
        activeQuestId: initial.activeQuestId,
        activeQuestProgress: initial.activeQuestProgress,
        defeatedLegendaryIds: [],
        capturedFortIds: initial.capturedFortIds,
        exploredCells: initial.exploredCells,
        shantyEnabled: initial.shantyEnabled,
      },
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onKillReward: (gold, infamy) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + gold,
            infamy: prev.infamy + infamy,
            shipsSunk: prev.shipsSunk + 1,
          }));
        },
        onLootCollected: (gold, _heal, _kind) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + gold,
            lootCrates: prev.lootCrates + 1,
          }));
        },
        onBountyCompleted: (bountyId, rewardGold) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + rewardGold,
            activeBountyId: prev.activeBountyId === bountyId ? null : prev.activeBountyId,
          }));
        },
        onLegendaryDefeated: (_legendaryId, _name, rewardGold, rewardInfamy, rewardHull, rewardSail) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + rewardGold,
            infamy: prev.infamy + rewardInfamy,
            shipsSunk: prev.shipsSunk + 1,
            defeatedLegendaryIds: [],
            ownedCosmetics: {
              ...prev.ownedCosmetics,
              hullStyles: Array.from(new Set([...prev.ownedCosmetics.hullStyles, rewardHull])),
              sailColors: Array.from(new Set([...prev.ownedCosmetics.sailColors, rewardSail])),
            },
          }));
        },
        onQuestReward: (gold, nextQuestId, completedTotal) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + gold,
            completedQuests: completedTotal,
            activeQuestId: nextQuestId,
            activeQuestProgress: 0,
          }));
        },
        onQuestProgress: (questId, questProgress) => {
          setProgress((prev) => ({
            ...prev,
            activeQuestId: questId,
            activeQuestProgress: questProgress,
          }));
        },
        onWaveAdvance: (_wave, bestWave) => {
          setProgress((prev) => ({
            ...prev,
            bestWave: Math.max(prev.bestWave, bestWave),
          }));
        },
        onPlayerSunk: () => {
          // Handled via hud.isSunk overlay
        },
        onContextLost: (lost) => setContextLost(lost),
        onWeatherAutoChange: (weather) => {
          setProgress((prev) => ({ ...prev, weather }));
        },
        onGpuDetected: (profile) => setGpuProfile(profile),
        onFortCaptured: (fortId, _fortName, rewardGold) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + rewardGold,
            infamy: prev.infamy + 450,
            capturedFortIds: Array.from(new Set([...(prev.capturedFortIds || []), fortId])),
          }));
        },
        onWreckSalvaged: (_wreckId, _wreckName, rewardGold, hasBlueprint) => {
          setProgress((prev) => {
            if (!hasBlueprint) {
              return { ...prev, gold: prev.gold + rewardGold };
            }
            const lockedShips = SHIPS_CATALOG.filter((s) => !prev.unlockedShips.includes(s.id));
            if (lockedShips.length === 0) {
              return { ...prev, gold: prev.gold + rewardGold + 600 };
            }
            const picked = lockedShips[Math.floor(Math.random() * lockedShips.length)];
            return {
              ...prev,
              gold: prev.gold + rewardGold,
              unlockedShips: [...prev.unlockedShips, picked.id],
              upgrades: {
                ...prev.upgrades,
                [picked.id]: prev.upgrades[picked.id] || {
                  hull: 1,
                  broadside: 1,
                  heavy: 1,
                  mortar: 1,
                  sails: 1,
                },
              },
            };
          });
        },
        onBoardRecruitEnemy: (_shipName, shipClass) => {
          const cur = progressRef.current;
          if (cur.ownedFleetIds.length >= MAX_ALLIED_FLEET) return false;
          const preferred =
            shipClass === 'galleon'
              ? 'ally_galleon'
              : shipClass === 'frigate'
              ? 'ally_frigate'
              : shipClass === 'brig'
              ? 'ally_brig'
              : 'ally_schooner';
          const fallbackOrder = ['ally_schooner', 'ally_brig', 'ally_frigate', 'ally_galleon'];
          const pickId = !cur.ownedFleetIds.includes(preferred)
            ? preferred
            : fallbackOrder.find((id) => !cur.ownedFleetIds.includes(id));
          if (!pickId) return false;
          const nextIds = [...cur.ownedFleetIds, pickId];
          engineRef.current?.syncAlliedFleet(nextIds, cur.fleetOrder);
          setProgress((prev) =>
            prev.ownedFleetIds.includes(pickId) || prev.ownedFleetIds.length >= MAX_ALLIED_FLEET
              ? prev
              : { ...prev, ownedFleetIds: [...prev.ownedFleetIds, pickId] }
          );
          return true;
        },
        onExploredCell: (cellKey) => {
          setProgress((prev) =>
            prev.exploredCells?.includes(cellKey)
              ? prev
              : { ...prev, exploredCells: [...(prev.exploredCells || ['0_0']), cellKey] }
          );
        },
        onShantyToggle: (enabled) => {
          setProgress((prev) => ({ ...prev, shantyEnabled: enabled }));
        },
        onBoardingReward: (choice, _targetName, shipClass) => {
          if (choice !== 'recruit') return false;
          const cur = progressRef.current;
          if (cur.ownedFleetIds.length >= MAX_ALLIED_FLEET) return false;
          const preferred =
            shipClass === 'galleon'
              ? 'ally_galleon'
              : shipClass === 'frigate'
              ? 'ally_frigate'
              : shipClass === 'brig'
              ? 'ally_brig'
              : 'ally_schooner';
          const fallbackOrder = ['ally_schooner', 'ally_brig', 'ally_frigate', 'ally_galleon'];
          const pickId = !cur.ownedFleetIds.includes(preferred)
            ? preferred
            : fallbackOrder.find((id) => !cur.ownedFleetIds.includes(id));
          if (!pickId) return false;
          const nextIds = [...cur.ownedFleetIds, pickId];
          engineRef.current?.syncAlliedFleet(nextIds, cur.fleetOrder);
          setProgress((prev) =>
            prev.ownedFleetIds.includes(pickId) || prev.ownedFleetIds.length >= MAX_ALLIED_FLEET
              ? prev
              : { ...prev, ownedFleetIds: [...prev.ownedFleetIds, pickId] }
          );
          return true;
        },
      }
    );

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Toggle Shipyard Showcase Camera & Pause Mode
  useEffect(() => {
    engineRef.current?.setShipyardMode(shipyardOpen);
  }, [shipyardOpen]);

  // Pause combat while docked inside a Port City Menu
  useEffect(() => {
    engineRef.current?.setPortModalOpen(Boolean(activePortId));
  }, [activePortId]);

  const handleSelectShip = useCallback((shipId: string) => {
    setProgress((prev) => {
      const next = { ...prev, selectedShipId: shipId };
      const upg = getShipUpgrades(next, shipId);
      const custom = getShipCustomization(next, shipId);
      engineRef.current?.spawnPlayerShip(shipId, upg, false, custom);
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleBuyShip = useCallback((ship: ShipSpec) => {
    setProgress((prev) => {
      const effectiveCost = isDevBuild() ? 0 : ship.cost;
      if (prev.gold < effectiveCost || prev.unlockedShips.includes(ship.id)) return prev;
      const next: PlayerProgress = {
        ...prev,
        gold: prev.gold - effectiveCost,
        unlockedShips: [...prev.unlockedShips, ship.id],
        selectedShipId: ship.id,
        upgrades: {
          ...prev.upgrades,
          [ship.id]: prev.upgrades[ship.id] || {
            hull: 1,
            broadside: 1,
            heavy: 1,
            mortar: 1,
            sails: 1,
          },
        },
      };
      const custom = getShipCustomization(next, ship.id);
      engineRef.current?.spawnPlayerShip(ship.id, next.upgrades[ship.id], false, custom);
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleUpgradeShip = useCallback((shipId: string, key: UpgradeKey) => {
    setProgress((prev) => {
      const curUpgrades = getShipUpgrades(prev, shipId);
      const curLvl = curUpgrades[key];
      if (curLvl >= 5) return prev;
      const cost = getUpgradeCost(key, curLvl);
      if (prev.gold < cost) return prev;

      const updatedUpgrades = { ...curUpgrades, [key]: curLvl + 1 };
      const next: PlayerProgress = {
        ...prev,
        gold: prev.gold - cost,
        upgrades: {
          ...prev.upgrades,
          [shipId]: updatedUpgrades,
        },
      };

      if (prev.selectedShipId === shipId) {
        const custom = getShipCustomization(next, shipId);
        engineRef.current?.spawnPlayerShip(shipId, updatedUpgrades, false, custom);
      }
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleSelectOrBuyCosmetic = useCallback(
    (
      category: CosmeticCategory,
      id: HullStyleId | SailColorId | SailEmblemId | FigureheadId,
      cost: number
    ) => {
      setProgress((prev) => {
        const shipId = prev.selectedShipId;
        const curCustom = getShipCustomization(prev, shipId);
        if (curCustom[category] === id) return prev;

        const ownedKeyMap = {
          hullStyle: 'hullStyles',
          sailColor: 'sailColors',
          sailEmblem: 'sailEmblems',
          figurehead: 'figureheads',
        } as const;
        const listKey = ownedKeyMap[category];
        const currentOwned = prev.ownedCosmetics[listKey] as string[];
        const isLegendaryLocked =
          (category === 'hullStyle' &&
            Boolean(HULL_STYLES.find((h) => h.id === id)?.lockedByLegendary) &&
            !currentOwned.includes(id)) ||
          (category === 'sailColor' &&
            Boolean(SAIL_COLORS.find((s) => s.id === id)?.lockedByLegendary) &&
            !currentOwned.includes(id));
        if (isLegendaryLocked) return prev;
        const alreadyOwned = cost === 0 || currentOwned.includes(id);

        if (!alreadyOwned && prev.gold < cost) return prev;

        const nextOwned = alreadyOwned
          ? prev.ownedCosmetics
          : {
              ...prev.ownedCosmetics,
              [listKey]: [...currentOwned, id],
            };

        const nextCustom = { ...curCustom, [category]: id };
        engineRef.current?.applyPlayerCustomization(nextCustom);
        engineRef.current?.audio.playGoldChime();

        return {
          ...prev,
          gold: alreadyOwned ? prev.gold : prev.gold - cost,
          ownedCosmetics: nextOwned,
          customizations: {
            ...prev.customizations,
            [shipId]: nextCustom,
          },
        };
      });
    },
    []
  );

  const handleRepairShip = useCallback(() => {
    const ship = getShipById(progress.selectedShipId);
    const upg = getShipUpgrades(progress, ship.id);
    if (hud.isSunk) {
      const custom = getShipCustomization(progress, ship.id);
      engineRef.current?.spawnPlayerShip(ship.id, upg, false, custom);
    } else {
      engineRef.current?.repairPlayerShip();
    }
  }, [progress, hud.isSunk]);

  const handleChangeWeather = useCallback((weather: WeatherType, autoWeather = false) => {
    engineRef.current?.setWeather(weather, autoWeather);
    setProgress((prev) => ({ ...prev, weather, autoWeather }));
  }, []);

  const handleToggleAutoWeather = useCallback(() => {
    setProgress((prev) => {
      const nextAuto = !prev.autoWeather;
      engineRef.current?.setAutoWeather(nextAuto);
      return { ...prev, autoWeather: nextAuto };
    });
  }, []);

  const handleChangeTime = useCallback((timeOfDay: number, autoTimeCycle: boolean) => {
    engineRef.current?.setTimeOfDay(timeOfDay, autoTimeCycle);
    setProgress((prev) => ({ ...prev, timeOfDay, autoTimeCycle }));
  }, []);

  const handleChangeQuality = useCallback((quality: QualityPreset) => {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const cpuCores =
      typeof navigator !== 'undefined' && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 4;
    const preferResynced =
      cpuCores >= 4 && gpuProfile?.recommendedPreset === 'resynced';
    const profile = getQualityProfile(quality, isTouch, preferResynced);
    engineRef.current?.setQuality(quality, true);
    setProgress((prev) => ({
      ...prev,
      quality,
      graphics: {
        ...profile.graphics,
        graphicsApi: prev.graphics.graphicsApi,
        fpsCap: prev.graphics.fpsCap,
        vsync: prev.graphics.vsync,
        displayMode: prev.graphics.displayMode,
      },
    }));
  }, [gpuProfile]);

  const handleChangeGraphics = useCallback((graphics: GraphicsSettings) => {
    const prevG = progressRef.current.graphics;
    engineRef.current?.setGraphicsSettings(graphics);
    setProgress((prev) => ({ ...prev, graphics }));

    const bridge = window.karayipDesktop;
    if (bridge?.isDesktop) {
      if (graphics.displayMode !== prevG.displayMode) {
        bridge.applyDisplayMode(graphics.displayMode as DesktopDisplayMode).catch(() => {});
      }
      const apiOrSyncChanged =
        graphics.graphicsApi !== prevG.graphicsApi || graphics.vsync !== prevG.vsync;
      if (apiOrSyncChanged) {
        setApiRestartPending(true);
      }
      bridge
        .saveConfig({
          graphicsApi: graphics.graphicsApi as GraphicsApiMode,
          vsync: graphics.vsync,
          fpsCap: graphics.fpsCap,
          displayMode: graphics.displayMode as DesktopDisplayMode,
        })
        .catch(() => {});
    }
  }, []);

  const handleRelaunchDesktopGraphics = useCallback(() => {
    const bridge = window.karayipDesktop;
    if (!bridge?.isDesktop) return;
    const g = progressRef.current.graphics;
    bridge
      .relaunchWithGraphics({
        graphicsApi: g.graphicsApi,
        vsync: g.vsync,
        fpsCap: g.fpsCap,
        displayMode: g.displayMode,
      })
      .catch(() => {});
  }, []);

  const handleChangeControlMode = useCallback((controlMode: ControlMode) => {
    engineRef.current?.setRudderSteer(0);
    setProgress((prev) => ({ ...prev, controlMode }));
  }, []);

  const handleTravelRegion = useCallback((regionId: WorldRegionId) => {
    const region = getRegionById(regionId);
    engineRef.current?.travelToRegion(regionId);
    setProgress((prev) => ({
      ...prev,
      regionId,
      weather: region.defaultWeather,
      timeOfDay: region.defaultTimeOfDay,
    }));
  }, []);

  const handleFastTravelLegendary = useCallback(
    (legendaryId: string, regionId: WorldRegionId) => {
      if (regionId !== progressRef.current.regionId) {
        handleTravelRegion(regionId);
      }
      engineRef.current?.fastTravelToLegendary(legendaryId);
    },
    [handleTravelRegion]
  );

  const handleSelectCaptain = useCallback((captainId: string) => {
    setProgress((prev) => {
      const next: PlayerProgress = { ...prev, selectedCaptainId: captainId };
      engineRef.current?.setCrewLoadout(captainId, next.assignedCrew);
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleBuyCaptain = useCallback((captain: CaptainSpec) => {
    setProgress((prev) => {
      const effectiveCost = isDevBuild() ? 0 : captain.cost;
      if (prev.gold < effectiveCost || prev.unlockedCaptains.includes(captain.id)) return prev;
      const next: PlayerProgress = {
        ...prev,
        gold: prev.gold - effectiveCost,
        unlockedCaptains: [...prev.unlockedCaptains, captain.id],
        selectedCaptainId: captain.id,
      };
      engineRef.current?.setCrewLoadout(captain.id, next.assignedCrew);
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleAssignCrew = useCallback((role: CrewRole, memberId: string | null) => {
    setProgress((prev) => {
      const updatedCrew = { ...prev.assignedCrew, [role]: memberId };
      const next: PlayerProgress = { ...prev, assignedCrew: updatedCrew };
      engineRef.current?.setCrewLoadout(next.selectedCaptainId, updatedCrew);
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleBuyCrew = useCallback((member: CrewMemberSpec) => {
    setProgress((prev) => {
      const effectiveCost = isDevBuild() ? 0 : member.cost;
      if (prev.gold < effectiveCost || prev.unlockedCrew.includes(member.id)) return prev;
      const updatedCrew = { ...prev.assignedCrew, [member.role]: member.id };
      const next: PlayerProgress = {
        ...prev,
        gold: prev.gold - effectiveCost,
        unlockedCrew: [...prev.unlockedCrew, member.id],
        assignedCrew: updatedCrew,
      };
      engineRef.current?.setCrewLoadout(next.selectedCaptainId, updatedCrew);
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleBuyAlliedShip = useCallback((allySpec: AlliedShipSpec) => {
    setProgress((prev) => {
      const effectiveCost = isDevBuild() ? 0 : allySpec.cost;
      if (
        prev.ownedFleetIds.includes(allySpec.id) ||
        prev.ownedFleetIds.length >= MAX_ALLIED_FLEET ||
        prev.gold < effectiveCost
      ) {
        return prev;
      }
      const nextIds = [...prev.ownedFleetIds, allySpec.id];
      engineRef.current?.syncAlliedFleet(nextIds, prev.fleetOrder);
      engineRef.current?.audio.playGoldChime();
      return {
        ...prev,
        gold: prev.gold - effectiveCost,
        ownedFleetIds: nextIds,
      };
    });
  }, []);

  const handleSetFleetOrder = useCallback((order: FleetOrderMode) => {
    engineRef.current?.setFleetOrder(order);
    setProgress((prev) => ({ ...prev, fleetOrder: order }));
  }, []);

  const handleSellLootCrates = useCallback(() => {
    setProgress((prev) => {
      if (prev.lootCrates <= 0) return prev;
      const gain = prev.lootCrates * LOOT_CRATE_SELL_PRICE;
      engineRef.current?.audio.playGoldChime();
      return {
        ...prev,
        gold: prev.gold + gain,
        lootCrates: 0,
      };
    });
  }, []);

  const handleBuyTradeGood = useCallback((goodId: TradeGoodId, price: number) => {
    setProgress((prev) => {
      if (prev.gold < price) return prev;
      engineRef.current?.audio.playGoldChime();
      return {
        ...prev,
        gold: prev.gold - price,
        tradeCargo: {
          ...prev.tradeCargo,
          [goodId]: (prev.tradeCargo[goodId] || 0) + 1,
        },
      };
    });
  }, []);

  const handleSellTradeGood = useCallback((goodId: TradeGoodId, price: number) => {
    setProgress((prev) => {
      const held = prev.tradeCargo[goodId] || 0;
      if (held <= 0) return prev;
      engineRef.current?.audio.playGoldChime();
      return {
        ...prev,
        gold: prev.gold + price,
        tradeCargo: {
          ...prev.tradeCargo,
          [goodId]: held - 1,
        },
      };
    });
  }, []);

  const handleBoostMorale = useCallback(() => {
    setProgress((prev) => {
      if (prev.crewMorale >= 100 || prev.gold < TAVERN_MORALE_COST) return prev;
      engineRef.current?.audio.playQuestComplete();
      return {
        ...prev,
        gold: prev.gold - TAVERN_MORALE_COST,
        crewMorale: 100,
      };
    });
  }, []);

  const handleAcceptBounty = useCallback((bounty: BountyContractDef) => {
    setProgress((prev) => ({
      ...prev,
      activeBountyId: bounty.id,
    }));
    engineRef.current?.spawnBountyTarget(bounty);
    setActivePortId(null);
  }, []);

  // Keyboard shortcut: Tab or M toggles World Map
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Tab' || e.code === 'KeyM') && !shipyardOpen && !crewOpen && !activePortId) {
        e.preventDefault();
        setMapOpen((v) => !v);
      } else if (e.code === 'Escape') {
        setMapOpen(false);
        setShipyardOpen(false);
        setCrewOpen(false);
        setActivePortId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shipyardOpen, crewOpen, activePortId]);

  const handleSelectCustomBossMusic = useCallback((file: File) => {
    saveCustomBossTrack(file)
      .then((rec) => {
        setCustomBossTrackName(rec.name);
        engineRef.current?.setCustomBossMusic(rec.blob, rec.name);
      })
      .catch(() => {
        setCustomBossTrackName(file.name);
        engineRef.current?.setCustomBossMusic(file, file.name);
      });
  }, []);

  const handleClearCustomBossMusic = useCallback(() => {
    clearCustomBossTrack().catch(() => {
      // Ignore storage error
    });
    setCustomBossTrackName(null);
    engineRef.current?.setCustomBossMusic(null);
  }, []);

  const handleToggleSound = useCallback(() => {
    const nextSound = !progress.soundEnabled;
    if (nextSound) engineRef.current?.unlockAudio();
    engineRef.current?.setSoundEnabled(nextSound);
    setProgress((prev) => ({ ...prev, soundEnabled: nextSound }));
  }, [progress.soundEnabled]);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#06101a]">
      {/* Dedicated isolated WebGL mount node */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />
      <OfflineIndicator />

      {/* Context Lost graceful fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06101a]/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-amber-500/30 bg-[#0b1826] p-6">
            <h2 className="font-display text-xl font-bold text-amber-200">
              Grafik Bağlantısı Yenileniyor
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              WebGL grafik bağlamı geçici olarak sıfırlandı. Sayfayı yenileyerek oyuna devam edebilirsin.
            </p>
          </div>
        </div>
      )}

      {/* Interactive Naval Combat HUD (hidden during Shipyard Showcase) */}
      {!shipyardOpen && (
        <GameHUD
          hud={hud}
          progress={progress}
          onOpenShipyard={() => {
            engineRef.current?.unlockAudio();
            setShipyardOpen(true);
          }}
        onOpenCrew={() => {
          engineRef.current?.unlockAudio();
          setCrewOpen(true);
        }}
        onOpenMap={() => {
          engineRef.current?.unlockAudio();
          setMapOpen(true);
        }}
        onEnterPort={(portId) => {
          engineRef.current?.unlockAudio();
          setActivePortId(portId);
        }}
        onSetFleetOrder={handleSetFleetOrder}
        onFireBroadside={(side) => engineRef.current?.fireBroadside(side)}
        onFireHeavy={() => engineRef.current?.fireHeavyCannons()}
        onFireMortar={() => engineRef.current?.fireMortar()}
        onFireChain={() => engineRef.current?.fireChainShot()}
        onSelectAmmo={(ammo) => engineRef.current?.setSelectedAmmo(ammo)}
        onBeginMortarAim={() => engineRef.current?.beginMortarAim()}
        onMoveMortarAim={(x, y) => engineRef.current?.updateMortarAimScreen(x, y)}
        onConfirmMortarFire={() => engineRef.current?.confirmMortarFire()}
        onCancelMortarAim={() => engineRef.current?.cancelMortarAim()}
        onActivateBrace={() => engineRef.current?.activateBrace()}
        onActivateAbility={() => engineRef.current?.activateShipAbility()}
        onActivateVolleyReset={() => engineRef.current?.activateVolleyReset()}
        onFireSwivel={() => engineRef.current?.fireSwivelGun()}
        onToggleShanty={() => engineRef.current?.toggleShanty()}
        onNextShanty={() => engineRef.current?.nextShanty()}
        onClearWaypoint={() => engineRef.current?.clearWaypoint()}
        onBoardEnemy={() => engineRef.current?.startBoardingBattle()}
        onCycleSail={() => engineRef.current?.cycleSailLevel()}
        onSetSailLevel={(lvl) => engineRef.current?.setSailLevel(lvl)}
        onTouchControls={(steer, throttle) => engineRef.current?.setTouchControls(steer, throttle)}
        onRudderSteer={(steer) => engineRef.current?.setRudderSteer(steer)}
        onChangeControlMode={handleChangeControlMode}
        onOrbitCamera={(dx, dy) => engineRef.current?.orbitCamera(dx, dy)}
        onZoomCamera={(delta) => engineRef.current?.zoomCamera(delta)}
        onChangeWeather={handleChangeWeather}
        onToggleAutoWeather={handleToggleAutoWeather}
        onChangeTime={handleChangeTime}
        onChangeQuality={handleChangeQuality}
        onChangeGraphics={handleChangeGraphics}
        onToggleSound={handleToggleSound}
        onRepairRespawn={handleRepairShip}
        onUnlockAudio={() => engineRef.current?.unlockAudio()}
        customBossTrackName={customBossTrackName}
        onSelectCustomBossMusic={handleSelectCustomBossMusic}
        onClearCustomBossMusic={handleClearCustomBossMusic}
        gpuProfile={gpuProfile}
        desktopGpuInfo={desktopGpuInfo}
        apiRestartPending={apiRestartPending}
        onRelaunchDesktopGraphics={handleRelaunchDesktopGraphics}
        />
      )}

      {/* World Atlas & Parchment Open-World Map */}
      {mapOpen && (
        <WorldMapModal
          hud={hud}
          currentRegionId={progress.regionId}
          onClose={() => setMapOpen(false)}
          onTravelRegion={handleTravelRegion}
          onSetWaypoint={(wp) => engineRef.current?.setWaypoint(wp)}
          onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          onFastTravelFort={(fortId) => engineRef.current?.fastTravelToFort(fortId)}
          onFastTravelLegendary={handleFastTravelLegendary}
        />
      )}

      {/* Boarding Deck Battle Mini-Game Modal */}
      {hud.boardingTarget && (
        <BoardingModal
          target={hud.boardingTarget}
          onPlaySwivel={() => engineRef.current?.audio.playSwivelFire(1.0)}
          onPlayExplosion={() => engineRef.current?.audio.playBarrelExplosion(1.0)}
          onPlayCharge={() => engineRef.current?.audio.playCrewWarCry(1.0)}
          onComplete={(choice) => engineRef.current?.completeBoardingBattle(choice)}
          onCancel={() => engineRef.current?.cancelBoardingBattle()}
        />
      )}

      {/* Legendary Captains & Crew Assignment Modal */}
      {crewOpen && (
        <CrewModal
          progress={progress}
          onClose={() => setCrewOpen(false)}
          onSelectCaptain={handleSelectCaptain}
          onBuyCaptain={handleBuyCaptain}
          onAssignCrew={handleAssignCrew}
          onBuyCrew={handleBuyCrew}
          onBuyAlliedShip={handleBuyAlliedShip}
          onSetFleetOrder={handleSetFleetOrder}
        />
      )}

      {/* Shipyard Customization Showcase Drawer */}
      {shipyardOpen && (
        <ShipyardModal
          progress={progress}
          hudHp={hud.hp}
          hudMaxHp={hud.maxHp}
          onClose={() => setShipyardOpen(false)}
          onSelectShip={handleSelectShip}
          onBuyShip={handleBuyShip}
          onUpgradeShip={handleUpgradeShip}
          onRepairShip={handleRepairShip}
          onSelectOrBuyCosmetic={handleSelectOrBuyCosmetic}
          onOrbitCamera={(dy, dp) => engineRef.current?.orbitShipyardCamera(dy, dp)}
          onZoomCamera={(d) => engineRef.current?.zoomShipyardCamera(d)}
          onFocusCamera={(focus) => engineRef.current?.setShipyardFocus(focus)}
          onBuyAlliedShip={handleBuyAlliedShip}
          onSetFleetOrder={handleSetFleetOrder}
        />
      )}
      {/* Interactive Caribbean Port City Menu */}
      {activePortId && (() => {
        const portDef = getPortCityById(activePortId);
        if (!portDef) return null;
        return (
          <PortCityModal
            port={portDef}
            progress={progress}
            hudHp={hud.hp}
            hudMaxHp={hud.maxHp}
            onClose={() => setActivePortId(null)}
            onSellLootCrates={handleSellLootCrates}
            onBuyGood={handleBuyTradeGood}
            onSellGood={handleSellTradeGood}
            onBoostMorale={handleBoostMorale}
            onAcceptBounty={handleAcceptBounty}
            onRepairShip={handleRepairShip}
            onOpenShipyard={() => {
              setActivePortId(null);
              setShipyardOpen(true);
            }}
          />
        );
      })()}
    </main>
  );
}

export default App;
