import { useCallback, useEffect, useRef, useState } from 'react';
import { CrewModal } from './components/CrewModal';
import { GameHUD } from './components/GameHUD';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ShipyardModal } from './components/ShipyardModal';
import { WorldMapModal } from './components/WorldMapModal';
import { GameHudSnapshot, NavalEngine } from './game/NavalEngine';
import { CaptainSpec, CrewMemberSpec, CrewRole } from './game/crewData';
import { WorldRegionId, getRegionById } from './game/regions';
import {
  GraphicsSettings,
  QualityPreset,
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
  getShipUpgrades,
  isDevBuild,
  loadProgress,
  saveProgress,
} from './game/storage';

const INITIAL_HUD: GameHudSnapshot = {
  hp: 1200,
  maxHp: 1200,
  speedKnots: 0,
  sailLevel: 2,
  headingDeg: 0,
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
  braceCd: 0,
  braceMaxCd: 4.6,
  braceActive: false,
  braceTimeLeft: 0,
  shipAbilityName: 'Jackdaw Ateş Çemberi',
  shipAbilitySummary: '6 sn boyunca tüm toplarda +%35 hasar ve %45 daha seri dolum açar.',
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
};

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<NavalEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [shipyardOpen, setShipyardOpen] = useState(false);
  const [crewOpen, setCrewOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Sync progress changes to localStorage
  useEffect(() => {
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
        onLootCollected: (gold) => {
          setProgress((prev) => ({
            ...prev,
            gold: prev.gold + gold,
          }));
        },
        onPlayerSunk: () => {
          // Handled via hud.isSunk overlay
        },
        onContextLost: (lost) => setContextLost(lost),
        onWeatherAutoChange: (weather) => {
          setProgress((prev) => ({ ...prev, weather }));
        },
      }
    );

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectShip = useCallback((shipId: string) => {
    setProgress((prev) => {
      const next = { ...prev, selectedShipId: shipId };
      const upg = getShipUpgrades(next, shipId);
      engineRef.current?.spawnPlayerShip(shipId, upg, false);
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
      engineRef.current?.spawnPlayerShip(ship.id, next.upgrades[ship.id], false);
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
        engineRef.current?.spawnPlayerShip(shipId, updatedUpgrades, false);
      }
      engineRef.current?.audio.playGoldChime();
      return next;
    });
  }, []);

  const handleRepairShip = useCallback(() => {
    const ship = getShipById(progress.selectedShipId);
    const upg = getShipUpgrades(progress, ship.id);
    if (hud.isSunk) {
      engineRef.current?.spawnPlayerShip(ship.id, upg, false);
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
    const profile = getQualityProfile(quality, isTouch);
    engineRef.current?.setQuality(quality, true);
    setProgress((prev) => ({
      ...prev,
      quality,
      graphics: { ...profile.graphics },
    }));
  }, []);

  const handleChangeGraphics = useCallback((graphics: GraphicsSettings) => {
    engineRef.current?.setGraphicsSettings(graphics);
    setProgress((prev) => ({ ...prev, graphics }));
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

  // Keyboard shortcut: M toggles World Map
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !shipyardOpen && !crewOpen) {
        setMapOpen((v) => !v);
      } else if (e.code === 'Escape') {
        setMapOpen(false);
        setShipyardOpen(false);
        setCrewOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shipyardOpen, crewOpen]);

  const handleToggleSound = useCallback(() => {
    setProgress((prev) => {
      const nextSound = !prev.soundEnabled;
      engineRef.current?.setSoundEnabled(nextSound);
      if (nextSound) engineRef.current?.unlockAudio();
      return { ...prev, soundEnabled: nextSound };
    });
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#06101a]">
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

      {/* Interactive Naval Combat HUD */}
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
        onFireBroadside={(side) => engineRef.current?.fireBroadside(side)}
        onFireHeavy={() => engineRef.current?.fireHeavyCannons()}
        onFireMortar={() => engineRef.current?.fireMortar()}
        onFireChain={() => engineRef.current?.fireChainShot()}
        onActivateBrace={() => engineRef.current?.activateBrace()}
        onActivateAbility={() => engineRef.current?.activateShipAbility()}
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
      />

      {/* World Atlas & Region Travel Map */}
      {mapOpen && (
        <WorldMapModal
          hud={hud}
          currentRegionId={progress.regionId}
          onClose={() => setMapOpen(false)}
          onTravelRegion={handleTravelRegion}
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
        />
      )}

      {/* Shipyard & Legendary Ships Modal */}
      {shipyardOpen && (
        <ShipyardModal
          progress={progress}
          onClose={() => setShipyardOpen(false)}
          onSelectShip={(id) => {
            handleSelectShip(id);
            setShipyardOpen(false);
          }}
          onBuyShip={handleBuyShip}
          onUpgradeShip={handleUpgradeShip}
          onRepairShip={() => {
            handleRepairShip();
            setShipyardOpen(false);
          }}
        />
      )}
    </main>
  );
}

export default App;
