import React, { useRef, useState } from 'react';
import {
  Anchor,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  CloudLightning,
  CloudRain,
  Compass,
  Cpu,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  Flame,
  Link2,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Monitor,
  Music,
  Navigation,
  Palette,
  RefreshCw,
  Shield,
  Ship,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { AmmoType, GameHudSnapshot } from '../game/NavalEngine';
import { FleetOrderMode } from '../game/fleetQuestData';
import { getRegionById } from '../game/regions';
import { MinimapRadar } from './MinimapRadar';
import { PWAInstallButton } from './PWAInstallButton';
import {
  COLOR_GRADE_PRESETS,
  DEFAULT_GRAPHICS,
  ENHANCEMENT_PRESETS,
  GraphicsEnhancementMode,
  GraphicsSettings,
  QUALITY_TIERS,
  QualityPreset,
  WeatherType,
  getColorGradePreset,
  getQualityProfile,
  getShipById,
} from '../game/shipsData';
import {
  AntiAliasingMode,
  AnisotropyLevel,
  DesktopDisplayMode,
  DesktopSystemGpuInfo,
  DetectedGpuProfile,
  FpsCapOption,
  GraphicsApiMode,
  OceanDetailLevel,
  buildDetectedCpuProfile,
  getGpuTierBadge,
  getRecommendedButtonLabel,
} from '../game/pcGraphics';
import { ControlMode, PlayerProgress } from '../game/storage';

interface GameHUDProps {
  hud: GameHudSnapshot;
  progress: PlayerProgress;
  onOpenShipyard: () => void;
  onOpenCrew: () => void;
  onOpenMap: () => void;
  onEnterPort: (portId: string) => void;
  onSetFleetOrder: (order: FleetOrderMode) => void;
  onFireBroadside: (side?: 'auto' | 'port' | 'starboard') => void;
  onFireHeavy: () => void;
  onFireMortar: () => void;
  onFireChain: () => void;
  onSelectAmmo: (ammo: AmmoType) => void;
  onBeginMortarAim: () => void;
  onMoveMortarAim: (clientX: number, clientY: number) => void;
  onConfirmMortarFire: () => void;
  onCancelMortarAim: () => void;
  onActivateBrace: () => void;
  onActivateAbility: () => void;
  onActivateVolleyReset: () => void;
  onFireSwivel: () => void;
  onToggleShanty: () => void;
  onNextShanty: () => void;
  onClearWaypoint: () => void;
  onBoardEnemy: () => void;
  onCycleSail: () => void;
  onSetSailLevel: (level: number) => void;
  onTouchControls: (steer: number, throttle: number) => void;
  onRudderSteer: (steer: number) => void;
  onChangeControlMode: (mode: ControlMode) => void;
  onOrbitCamera: (dx: number, dy: number) => void;
  onZoomCamera: (delta: number) => void;
  onChangeWeather: (w: WeatherType, auto?: boolean) => void;
  onToggleAutoWeather: () => void;
  onChangeTime: (time: number, auto: boolean) => void;
  onChangeQuality: (q: QualityPreset) => void;
  onChangeGraphics: (g: GraphicsSettings) => void;
  onToggleSound: () => void;
  onRepairRespawn: () => void;
  onUnlockAudio: () => void;
  customBossTrackName: string | null;
  onSelectCustomBossMusic: (file: File) => void;
  onClearCustomBossMusic: () => void;
  gpuProfile?: DetectedGpuProfile | null;
  desktopGpuInfo?: DesktopSystemGpuInfo | null;
  apiRestartPending?: boolean;
  onRelaunchDesktopGraphics?: () => void;
}

function getTimeLabel(t: number): string {
  if (t >= 0.2 && t < 0.34) return 'Şafak';
  if (t >= 0.34 && t < 0.66) return 'Gündüz';
  if (t >= 0.66 && t < 0.8) return 'Gün Batımı';
  return 'Gece';
}

function getWeatherLabel(w: WeatherType, inIceZone: boolean): string {
  if (w === 'clear') return 'Açık Deniz';
  if (w === 'rain') return inIceZone ? 'Kar Yağışı' : 'Sağanak';
  if (w === 'storm') return inIceZone ? 'Tipi / Fırtına' : 'Fırtına';
  return 'Yoğun Sis';
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  progress,
  onOpenShipyard,
  onOpenCrew,
  onOpenMap,
  onEnterPort,
  onSetFleetOrder,
  onFireBroadside,
  onFireHeavy,
  onFireMortar,
  onFireChain,
  onSelectAmmo,
  onBeginMortarAim,
  onMoveMortarAim,
  onConfirmMortarFire,
  onCancelMortarAim,
  onActivateBrace,
  onActivateAbility,
  onActivateVolleyReset,
  onFireSwivel,
  onToggleShanty,
  onNextShanty,
  onClearWaypoint,
  onBoardEnemy,
  onCycleSail,
  onSetSailLevel,
  onTouchControls,
  onRudderSteer,
  onChangeControlMode,
  onOrbitCamera,
  onZoomCamera,
  onChangeWeather,
  onToggleAutoWeather,
  onChangeTime,
  onChangeQuality,
  onChangeGraphics,
  onToggleSound,
  onRepairRespawn,
  onUnlockAudio,
  customBossTrackName,
  onSelectCustomBossMusic,
  onClearCustomBossMusic,
  gpuProfile = null,
  desktopGpuInfo = null,
  apiRestartPending = false,
  onRelaunchDesktopGraphics,
}) => {
  const [showAtmosphere, setShowAtmosphere] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const bossMusicInputRef = useRef<HTMLInputElement>(null);
  const { isSupported: fsSupported, isFullscreen, toggleFullscreen } = useFullscreen();

  const joyRef = useRef<HTMLDivElement>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const wheelRef = useRef<HTMLDivElement>(null);
  const wheelPointerId = useRef<number | null>(null);
  const wheelStartX = useRef<number>(0);
  const [wheelDragSteer, setWheelDragSteer] = useState<number | null>(null);

  const camPointerId = useRef<number | null>(null);
  const lastCamPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const mortarBtnPointerId = useRef<number | null>(null);
  const mortarBtnStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const mortarBtnDragged = useRef(false);

  const shipSpec = getShipById(progress.selectedShipId);
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const controlMode: ControlMode = progress.controlMode || 'wheel';

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onTouchControls(dx / maxR, -dy / maxR);
  };

  const updateWheelFromPointer = (clientX: number) => {
    const dx = clientX - wheelStartX.current;
    const steer = Math.max(-1, Math.min(1, dx / 48));
    setWheelDragSteer(steer);
    onRudderSteer(steer);
  };

  const activeWheelSteer = wheelDragSteer !== null ? wheelDragSteer : hud.rudderSteer;
  const wheelAngleDeg = activeWheelSteer * 115;

  const sailModes: { level: number; label: string }[] = [
    { level: 0, label: 'Demir' },
    { level: 1, label: 'Yarım' },
    { level: 2, label: 'Tam' },
  ];

  const cutsceneActive = Boolean(hud.legendaryCutscene?.active);
  const hideHud = zenMode || cutsceneActive;

  // Hide redundant locked target bar when it duplicates the active Boss HUD bar
  const showLockedTarget =
    Boolean(hud.lockedTargetName) &&
    !(hud.bossHud && (hud.lockedTargetIsBoss || hud.lockedTargetName?.includes(hud.bossHud.name)));

  return (
    <div className="hud-root pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden max-h-dvh">
      {/* Full-screen Camera Orbit Gesture Layer (tapping anywhere restores HUD from Cinematic Eye mode) */}
      <div
        className="pointer-events-auto absolute inset-0 z-0"
        onPointerDown={(e) => {
          onUnlockAudio();
          if (zenMode && !cutsceneActive) {
            setZenMode(false);
            return;
          }
          if (hud.mortarAimActive) {
            camPointerId.current = e.pointerId;
            onMoveMortarAim(e.clientX, e.clientY);
            return;
          }
          if (camPointerId.current === null) {
            camPointerId.current = e.pointerId;
            lastCamPos.current = { x: e.clientX, y: e.clientY };
          }
        }}
        onPointerMove={(e) => {
          if (camPointerId.current === e.pointerId) {
            if (hud.mortarAimActive) {
              onMoveMortarAim(e.clientX, e.clientY);
              return;
            }
            const dx = e.clientX - lastCamPos.current.x;
            const dy = e.clientY - lastCamPos.current.y;
            lastCamPos.current = { x: e.clientX, y: e.clientY };
            onOrbitCamera(-dx * 0.0055, dy * 0.004);
          }
        }}
        onPointerUp={(e) => {
          if (camPointerId.current === e.pointerId) camPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (camPointerId.current === e.pointerId) camPointerId.current = null;
        }}
        onWheel={(e) => {
          onZoomCamera(e.deltaY * 0.025);
        }}
      />

      {/* Assassin's Creed Black Flag-style Legendary Ship Cinematic Intro Letterbox Overlay */}
      {cutsceneActive && hud.legendaryCutscene && (
        <div className="pointer-events-none fixed inset-0 z-50 flex flex-col justify-between">
          <div className="w-full h-[14vh] min-h-[48px] bg-black/95 border-b border-amber-500/30 transition-all duration-500" />
          <div className="flex flex-col items-center justify-end pb-4 px-4 text-center">
            <div className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.28em] text-rose-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              {hud.legendaryCutscene.subtitle}
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-5xl font-black uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-rose-500 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
              {hud.legendaryCutscene.name}
            </h2>
          </div>
          <div className="w-full h-[14vh] min-h-[48px] bg-black/95 border-t border-amber-500/30 transition-all duration-500" />
        </div>
      )}

      {/* TOP BAR + TARGET LOCK (Never overlaps central 3D ship) */}
      <div className="relative z-20 flex w-full min-w-0 flex-col gap-1.5 hud-safe-top">
        <header className="flex w-full min-w-0 items-start justify-between gap-1.5 sm:gap-2">
          {/* Left: Compact Ship Status + Wave/Quest/Fleet Cards */}
          {!hideHud ? (
            <div className="hud-left-stack pointer-events-auto flex flex-1 flex-col items-start gap-1 min-w-0 max-w-[175px] sm:max-w-[215px]">
              {/* Compact Ship HP & Gold Card */}
              <div className="hud-left-card w-full rounded-lg border border-amber-500/25 bg-[#07131e]/78 px-2 py-1 sm:px-2.5 sm:py-1.5 shadow-lg min-w-0">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="hud-left-title font-display text-[11px] sm:text-xs font-bold text-amber-100 truncate">
                    {shipSpec.name}
                  </span>
                  <span className="hud-left-title font-mono-num text-[10.5px] sm:text-xs font-semibold text-amber-400 whitespace-nowrap shrink-0">
                    {progress.gold.toLocaleString('tr-TR')}
                  </span>
                </div>

                <div className="hud-left-hpbar mt-1 h-1 sm:h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hpPct > 50 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>

                <div className="hud-left-meta mt-0.5 flex items-center justify-between gap-1 text-[9.5px] sm:text-[10.5px] text-slate-300 font-mono-num min-w-0">
                  <span className="shrink-0">{hud.hp} HP</span>
                  <span className={`truncate ${hud.inIceZone ? 'text-sky-300 font-semibold' : ''}`}>
                    {hud.speedKnots}kn · {getTimeLabel(hud.timeOfDay)} · {getWeatherLabel(hud.weather, hud.inIceZone)}
                  </span>
                </div>
                <div className="hud-left-meta mt-0.5 text-[9.5px] text-amber-300/85 font-semibold truncate">
                  {getRegionById(hud.regionId).name} · {hud.activeCaptainName}
                </div>
                {(hud.inFogBank || hud.nearWaterspout || hud.safeHarborName || hud.inHostilePortRange) && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[9px] font-bold">
                    {hud.safeHarborName && (
                      <span className="text-emerald-300">Güvenli Liman · {hud.safeHarborName}</span>
                    )}
                    {hud.inHostilePortRange && (
                      <span className="text-rose-400">Kale Topları Ateşte!</span>
                    )}
                    {hud.inFogBank && (
                      <span className="text-sky-200">Sis Gizliliği (%50 Kaçınma)</span>
                    )}
                    {hud.nearWaterspout && (
                      <span className="text-cyan-300">Hortum Çekimi!</span>
                    )}
                  </div>
                )}
              </div>

              {/* Combined Slim Wave + Side Quest Strip */}
              <div className="hud-wave-strip flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-amber-500/30 bg-[#07131e]/78 px-2 py-0.5 text-[9.5px] sm:text-[10.5px] shadow">
                <span className="font-display font-bold text-amber-200 whitespace-nowrap font-mono-num shrink-0">
                  Dalga {hud.wave}
                </span>
                {hud.waveIntermissionSec > 0 ? (
                  <span className="font-mono-num font-semibold text-emerald-300 truncate">
                    Hazırlık: {hud.waveIntermissionSec}s
                  </span>
                ) : (
                  <span className="font-mono-num font-semibold text-rose-300 truncate">
                    {hud.waveEnemiesLeft} düşman
                  </span>
                )}
              </div>

              {/* Ultra-Slim Single-Line Side Quest Strip */}
              <div className="hud-quest-card w-full min-w-0 rounded-lg border border-amber-400/30 bg-[#120e09]/76 px-2 py-1 shadow">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="hud-quest-title text-[9.5px] font-semibold leading-tight text-amber-100 truncate min-w-0">
                    {hud.activeQuest.title}
                  </span>
                  <span className="shrink-0 font-mono-num text-[9.5px] font-bold text-amber-300">
                    {hud.activeQuest.progress}/{hud.activeQuest.target} · +{hud.activeQuest.rewardGold}
                  </span>
                </div>
                <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-amber-950/80">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, (hud.activeQuest.progress / Math.max(1, hud.activeQuest.target)) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Allied Fleet Single-Tap Order Toggle */}
              {(progress.ownedFleetIds.length > 0 || hud.allies.length > 0) && (
                <button
                  type="button"
                  onClick={() => onSetFleetOrder(hud.fleetOrder === 'follow' ? 'attack' : 'follow')}
                  className={`hud-fleet-btn flex min-h-[34px] w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] sm:text-[11px] font-bold transition-colors shadow ${
                    hud.fleetOrder === 'attack'
                      ? 'border-rose-400/60 bg-rose-950/88 text-rose-100 hover:bg-rose-900/90'
                      : 'border-cyan-400/55 bg-cyan-950/88 text-cyan-100 hover:bg-cyan-900/90'
                  }`}
                >
                  <span className="truncate">
                    Filo ({hud.allies.length}): {hud.fleetOrder === 'follow' ? 'Takip Et' : 'Serbest Saldırı'}
                  </span>
                  <span className="shrink-0 font-mono-num text-[9px] uppercase tracking-wider opacity-85">
                    Değiştir
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          {/* Desktop Center AC Pirates Duel Target & Telegraph */}
          <div className="hidden lg:flex flex-col items-center gap-1.5">
            {!hideHud && showLockedTarget && (
              <div
                className={`rounded-xl border bg-[#07131e]/90 px-4 py-1.5 text-center shadow-lg min-w-[260px] ${
                  hud.lockedTargetWeakPoint > 0
                    ? 'border-yellow-400/75'
                    : hud.lockedTargetIsBoss
                    ? 'border-amber-500/60'
                    : 'border-rose-500/35'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex items-center gap-1 font-display font-bold text-rose-100 truncate">
                    {hud.lockedTargetIsBoss && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                    {hud.lockedTargetName}
                  </span>
                  <span className="font-mono-num text-slate-300">{hud.lockedTargetDist}m</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.lockedTargetWeakPoint > 0 ? 'bg-yellow-400' : 'bg-rose-500'
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.lockedTargetHp / hud.lockedTargetMaxHp) * 100))}%`,
                    }}
                  />
                </div>
                {(hud.lockedTargetWeakPoint > 0 || hud.lockedTargetSlowed > 0) && (
                  <div className="mt-1 flex items-center justify-center gap-2 text-[10px] font-bold">
                    {hud.lockedTargetWeakPoint > 0 && (
                      <span className="text-yellow-300">Zayıf Nokta Açık · Kritik ×2.2</span>
                    )}
                    {hud.lockedTargetSlowed > 0 && (
                      <span className="text-sky-300">Yelken Hasarlı</span>
                    )}
                  </div>
                )}
              </div>
            )}

            {!hideHud && hud.incomingAttack && (
              <div className="rounded-lg border border-rose-500/75 bg-rose-950/92 px-3.5 py-1 text-center shadow-lg min-w-[240px]">
                <div className="flex items-center justify-between gap-3 text-[11px] font-bold text-rose-100">
                  <span>
                    TEHLİKE: {hud.incomingAttack.attackerName} ·{' '}
                    {hud.incomingAttack.kind === 'mortar'
                      ? 'Havan Yağmuru'
                      : hud.incomingAttack.kind === 'ram'
                      ? 'Koçbaşı Hücumu'
                      : 'Borda Ateşi'}
                  </span>
                  <span className="font-mono-num text-amber-300">
                    {hud.incomingAttack.timeLeft.toFixed(1)}s
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-rose-900">
                  <div
                    className="h-full bg-amber-400"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (hud.incomingAttack.timeLeft / Math.max(0.1, hud.incomingAttack.totalTime)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {hud.nearbyEvent && (
              <div className="rounded-lg border border-amber-400/40 bg-[#0b1b2b]/92 px-3.5 py-1 text-xs font-semibold text-amber-200 shadow-lg">
                {hud.nearbyEvent}
              </div>
            )}
          </div>

          {/* Right: Compact Action Buttons + Brass Compass Minimap */}
          <div className="pointer-events-auto flex min-w-0 max-w-[70%] sm:max-w-none flex-col items-end gap-1 shrink-0">
            <div className="flex max-w-full flex-wrap items-center justify-end gap-1">
            {!hideHud && (
              <>
                <button
                  onClick={onOpenMap}
                  className="hud-top-btn flex min-h-[30px] min-w-[30px] sm:min-h-[36px] items-center justify-center gap-1 rounded-lg border border-sky-400/45 bg-sky-950/82 px-1.5 sm:px-2.5 py-0.5 text-[10.5px] sm:text-xs font-bold text-sky-100 hover:bg-sky-900/90 transition-colors whitespace-nowrap shrink-0"
                  title="Dünya Haritası (Tab / M)"
                  aria-label="Harita"
                >
                  <MapIcon className="hud-top-icon h-3.5 w-3.5 shrink-0 text-sky-300" />
                  <span className="hud-top-label hidden sm:inline">Harita</span>
                </button>

                <div className="flex items-center overflow-hidden rounded-lg border border-amber-500/40 bg-[#1a130b]/84 shrink-0">
                  <button
                    onClick={() => {
                      onUnlockAudio();
                      onNextShanty();
                    }}
                    title={
                      hud.shantyPlaying
                        ? `Çalıyor: ${hud.shantyTrackTitle} (Değiştirmek için tıkla)`
                        : hud.shantyEnabled
                        ? `Şarkı: ${hud.shantyTrackTitle} (Tam yelkende çatışma dışı başlar)`
                        : 'Korsan şarkısı kapalı (Açmak için tıkla)'
                    }
                    className={`hud-top-btn flex min-h-[30px] sm:min-h-[36px] items-center gap-1 px-1.5 sm:px-2 py-0.5 text-[10.5px] sm:text-xs font-bold transition-colors whitespace-nowrap ${
                      hud.shantyPlaying
                        ? 'text-amber-300 bg-amber-950/60'
                        : hud.shantyEnabled
                        ? 'text-amber-100 hover:bg-[#2a1e11]'
                        : 'text-slate-500'
                    }`}
                  >
                    <Music className={`hud-top-icon h-3.5 w-3.5 shrink-0 ${hud.shantyPlaying ? 'animate-pulse text-amber-300' : ''}`} />
                    <span className="hidden md:inline max-w-[92px] truncate">{hud.shantyTrackTitle}</span>
                    <span className="hud-top-label hidden sm:inline md:hidden">Şarkı</span>
                  </button>
                  <button
                    onClick={() => {
                      onUnlockAudio();
                      onToggleShanty();
                    }}
                    title={hud.shantyEnabled ? 'Şarkıyı Kapat' : 'Şarkıyı Aç'}
                    aria-label={hud.shantyEnabled ? 'Şarkıyı Kapat' : 'Şarkıyı Aç'}
                    className="hud-top-btn flex min-h-[30px] sm:min-h-[36px] items-center justify-center border-l border-amber-500/25 px-1.5 text-slate-300 hover:text-amber-200 hover:bg-[#2a1e11]"
                  >
                    {hud.shantyEnabled ? <Volume2 className="h-3 w-3 text-amber-300" /> : <VolumeX className="h-3 w-3 text-slate-500" />}
                  </button>
                </div>

                <button
                  onClick={onOpenCrew}
                  className="hud-top-btn flex min-h-[30px] min-w-[30px] sm:min-h-[36px] items-center justify-center gap-1 rounded-lg border border-amber-400/45 bg-[#0a1b2b]/84 px-1.5 sm:px-2.5 py-0.5 text-[10.5px] sm:text-xs font-bold text-amber-100 hover:bg-[#11273d] transition-colors whitespace-nowrap shrink-0"
                  title="Kaptanlar & Mürettebat"
                  aria-label="Mürettebat"
                >
                  <Users className="hud-top-icon h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span className="hud-top-label hidden sm:inline">Mürettebat</span>
                </button>

                <button
                  onClick={onOpenShipyard}
                  className="hud-top-btn flex min-h-[30px] sm:min-h-[36px] items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500 px-2 sm:px-2.5 py-0.5 text-[10.5px] sm:text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Ship className="hud-top-icon h-3.5 w-3.5 shrink-0" />
                  <span>Tersane</span>
                </button>

                <button
                  onClick={() => setShowAtmosphere((v) => !v)}
                  className={`hud-top-btn flex min-h-[30px] min-w-[30px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center gap-1 rounded-lg border px-1.5 sm:px-2.5 py-0.5 text-[10.5px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    showAtmosphere
                      ? 'border-amber-400 bg-amber-950/80 text-amber-200'
                      : 'border-slate-700 bg-[#07131e]/82 text-slate-200 hover:bg-slate-800'
                  }`}
                  title="Hava Durumu ve Gece/Gündüz"
                  aria-label="Hava ve Grafik"
                >
                  <SlidersHorizontal className="hud-top-icon h-3.5 w-3.5 shrink-0" />
                  <span className="hud-top-label hidden sm:inline">Hava & Grafik</span>
                </button>

                <div className="hud-top-pwa hidden sm:block shrink-0">
                  <PWAInstallButton compact />
                </div>

                {fsSupported && (
                  <button
                    onClick={() => {
                      onUnlockAudio();
                      void toggleFullscreen();
                    }}
                    className={`hud-top-btn flex min-h-[30px] min-w-[30px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border transition-colors shrink-0 ${
                      isFullscreen
                        ? 'border-amber-400 bg-amber-950/80 text-amber-200'
                        : 'border-slate-700 bg-[#07131e]/82 text-slate-200 hover:bg-slate-800'
                    }`}
                    title={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran Modu'}
                    aria-label={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran Modu'}
                  >
                    {isFullscreen ? (
                      <Minimize2 className="hud-top-icon h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <Maximize2 className="hud-top-icon h-3.5 w-3.5" />
                    )}
                  </button>
                )}

                <button
                  onClick={onToggleSound}
                  className="hud-top-btn flex min-h-[30px] min-w-[30px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-[#07131e]/82 text-slate-200 hover:bg-slate-800 transition-colors shrink-0"
                  aria-label="Ses Aç/Kapat"
                >
                  {progress.soundEnabled ? (
                    <Volume2 className="hud-top-icon h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <VolumeX className="hud-top-icon h-3.5 w-3.5 text-slate-500" />
                  )}
                </button>
              </>
            )}

            <button
              onClick={() => setZenMode((v) => !v)}
              className="hud-top-btn flex min-h-[30px] min-w-[30px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-[#07131e]/82 text-slate-200 hover:bg-slate-800 transition-colors shrink-0"
              aria-label="Arayüzü Gizle"
            >
              {zenMode ? (
                <Eye className="hud-top-icon h-3.5 w-3.5 text-amber-300" />
              ) : (
                <EyeOff className="hud-top-icon h-3.5 w-3.5" />
              )}
            </button>
            </div>
            {!hideHud && <MinimapRadar hud={hud} onOpenMap={onOpenMap} />}
          </div>
        </header>

        {/* Live Rotating Compass Waypoint Banner */}
        {!hideHud && hud.activeWaypoint && (
          <div className="pointer-events-auto flex justify-center px-2">
            <div className="flex items-center gap-2 rounded-full border border-amber-400/65 bg-[#19120a]/92 px-3 py-1 text-xs font-bold text-amber-100 shadow-lg">
              <Navigation
                className="h-4 w-4 text-amber-300 shrink-0 transition-transform duration-150"
                style={{ transform: `rotate(${hud.activeWaypoint.relDeg}deg)` }}
              />
              <span className="truncate max-w-[160px] sm:max-w-[220px]">{hud.activeWaypoint.name}</span>
              <span className="font-mono-num text-amber-300">{hud.activeWaypoint.dist}m</span>
              <button
                type="button"
                onClick={onClearWaypoint}
                className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Rotayı temizle"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Ultra-compact Top-Center Status Bars (Boss / Fort / Wave) — keeps center ship 100% unobstructed */}
        {!hideHud && (hud.bossHud || hud.fortSiegeHud || hud.waveBannerTimer > 0) && (
          <div className="hud-top-center-status pointer-events-none flex flex-col items-center gap-1 px-2">
            {hud.waveBannerTimer > 0 && (
              <div className="rounded-md border border-amber-500/60 bg-[#1e150b]/85 px-3 py-0.5 text-center shadow-lg">
                <div className="font-display text-[10px] sm:text-xs font-bold tracking-wide text-amber-200 truncate">
                  {hud.waveTitle}
                </div>
              </div>
            )}

            {hud.bossHud && (
              <div
                className={`w-full max-w-[300px] sm:max-w-[340px] rounded-lg border px-2.5 py-1 shadow-xl backdrop-blur-xs ${
                  hud.bossHud.theme === 'ghost_green'
                    ? 'border-emerald-400/65 bg-[#051a17]/78'
                    : hud.bossHud.theme === 'leviathan'
                    ? 'border-amber-400/70 bg-[#0b1322]/78'
                    : 'border-rose-500/70 bg-[#1d0a0c]/78'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] leading-tight">
                  <span className="flex items-center gap-1 font-display font-bold text-amber-100 truncate">
                    <Crown
                      className={`h-3 w-3 shrink-0 ${
                        hud.bossHud.theme === 'ghost_green' ? 'text-emerald-300' : 'text-amber-400'
                      }`}
                    />
                    <span className="truncate">{hud.bossHud.name}</span>
                  </span>
                  <span className="font-mono-num text-[9.5px] sm:text-[10px] text-amber-200/90 shrink-0">
                    {hud.bossHud.dist}m · {hud.bossHud.hp}/{hud.bossHud.maxHp}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
                  <div
                    className={`h-full transition-all duration-150 ${
                      hud.bossHud.theme === 'ghost_green'
                        ? 'bg-emerald-400'
                        : hud.bossHud.theme === 'leviathan'
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.bossHud.hp / Math.max(1, hud.bossHud.maxHp)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {hud.fortSiegeHud && (
              <div
                className={`w-full max-w-[270px] sm:max-w-[310px] rounded-lg border px-2.5 py-0.5 shadow-lg backdrop-blur-xs ${
                  hud.fortSiegeHud.captured
                    ? 'border-emerald-400/65 bg-[#051a15]/78'
                    : 'border-rose-400/65 bg-[#1b0a0e]/78'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[9.5px] sm:text-[11px] font-bold leading-tight">
                  <span className={hud.fortSiegeHud.captured ? 'text-emerald-200 truncate' : 'text-rose-100 truncate'}>
                    {hud.fortSiegeHud.captured ? 'Dost · ' : 'Kale · '}
                    {hud.fortSiegeHud.name}
                  </span>
                  <span className="font-mono-num text-[9.5px] text-amber-200 shrink-0">
                    {hud.fortSiegeHud.captured
                      ? 'Tamir'
                      : `${hud.fortSiegeHud.towersAlive}/${hud.fortSiegeHud.towersTotal} Kule`}
                  </span>
                </div>
                {!hud.fortSiegeHud.captured && (
                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-900/90">
                    <div
                      className="h-full bg-rose-500 transition-all duration-150"
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.fortSiegeHud.hp / Math.max(1, hud.fortSiegeHud.maxHp)) * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Mobile Target & Telegraph Strip (suppressed when it duplicates active Boss bar) */}
        {!hideHud && (showLockedTarget || hud.incomingAttack || hud.nearbyEvent) && (
          <div className="flex lg:hidden flex-col gap-1 px-0.5">
            <div className="flex items-center justify-between gap-2">
              {showLockedTarget ? (
                <div
                  className={`rounded-lg border bg-[#07131e]/90 px-2.5 py-1 w-48 ${
                    hud.lockedTargetWeakPoint > 0 ? 'border-yellow-400/75' : 'border-rose-500/35'
                  }`}
                >
                  <div className="flex justify-between text-[10px] font-semibold text-rose-100">
                    <span className="truncate">{hud.lockedTargetName}</span>
                    <span className="font-mono-num ml-1">{hud.lockedTargetDist}m</span>
                  </div>
                  <div className="mt-0.5 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={hud.lockedTargetWeakPoint > 0 ? 'h-full bg-yellow-400' : 'h-full bg-rose-500'}
                      style={{ width: `${(hud.lockedTargetHp / hud.lockedTargetMaxHp) * 100}%` }}
                    />
                  </div>
                  {hud.lockedTargetWeakPoint > 0 && (
                    <div className="mt-0.5 text-[9px] font-bold text-yellow-300">
                      Zayıf Nokta · Kritik ×2.2
                    </div>
                  )}
                </div>
              ) : (
                <div />
              )}

              {hud.nearbyEvent && (
                <div className="rounded-lg border border-amber-400/40 bg-[#0b1b2b]/92 px-2.5 py-1 text-[10px] font-semibold text-amber-200 truncate max-w-[175px]">
                  {hud.nearbyEvent}
                </div>
              )}
            </div>

            {hud.incomingAttack && (
              <div className="self-start rounded-lg border border-rose-500/75 bg-rose-950/92 px-2.5 py-0.5 text-[10px] font-bold text-rose-100 shadow">
                SİPER AL! {hud.incomingAttack.attackerName} ·{' '}
                {hud.incomingAttack.kind === 'mortar'
                  ? 'Havan'
                  : hud.incomingAttack.kind === 'ram'
                  ? 'Koçbaşı'
                  : 'Borda'}{' '}
                ({hud.incomingAttack.timeLeft.toFixed(1)}s)
              </div>
            )}
          </div>
        )}
      </div>

      {/* Atmosphere / Weather / Graphics Drawer */}
      {showAtmosphere && !hideHud && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="hud-safe-drawer pointer-events-auto absolute z-30 flex w-72 sm:w-80 flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-[#081523]/95 shadow-2xl"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-[#081523] px-3.5 py-2.5">
            <span className="font-display text-sm font-bold text-amber-100">Atmosfer & Grafik</span>
            <button
              onClick={() => setShowAtmosphere(false)}
              className="min-h-[28px] rounded px-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Kapat
            </button>
          </div>

          <div className="hud-drawer-scroll custom-scroll flex-1 min-h-0 overflow-y-auto px-3.5 py-3 pb-5 space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-slate-300">
                Hava: {getWeatherLabel(hud.weather, hud.inIceZone)}
              </span>
              <button
                onClick={onToggleAutoWeather}
                className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  progress.autoWeather ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {progress.autoWeather ? 'Otomatik' : 'Sabit'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'clear' as WeatherType, label: 'Açık Deniz', Icon: Sun },
                { id: 'rain' as WeatherType, label: hud.inIceZone ? 'Kar Yağışı' : 'Sağanak', Icon: CloudRain },
                { id: 'storm' as WeatherType, label: hud.inIceZone ? 'Tipi / Fırtına' : 'Fırtına', Icon: CloudLightning },
                { id: 'fog' as WeatherType, label: 'Yoğun Sis', Icon: Waves },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => onChangeWeather(id, false)}
                  className={`flex min-h-[36px] items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    hud.weather === id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-slate-300">Zaman: {getTimeLabel(hud.timeOfDay)}</span>
              <button
                onClick={() => onChangeTime(hud.timeOfDay, !progress.autoTimeCycle)}
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  progress.autoTimeCycle ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {progress.autoTimeCycle ? 'Otomatik' : 'Sabit'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={hud.timeOfDay}
              onChange={(e) => onChangeTime(parseFloat(e.target.value), false)}
              className="w-full accent-amber-400"
            />
            <div className="mt-1 grid grid-cols-4 gap-1">
              {[
                { label: 'Şafak', t: 0.27 },
                { label: 'Öğle', t: 0.5 },
                { label: 'Gün Batımı', t: 0.73 },
                { label: 'Gece', t: 0.02 },
              ].map((p) => (
                <button
                  key={p.label}
                  onClick={() => onChangeTime(p.t, false)}
                  className="min-h-[30px] rounded bg-slate-800/90 text-[10.5px] text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            {(() => {
              const isTouch =
                typeof window !== 'undefined' &&
                ('ontouchstart' in window || navigator.maxTouchPoints > 0);
              const cpuCores =
                desktopGpuInfo?.cpu?.cores ||
                (typeof navigator !== 'undefined' && navigator.hardwareConcurrency
                  ? navigator.hardwareConcurrency
                  : 4);
              const preferResynced =
                cpuCores >= 4 && gpuProfile?.recommendedPreset === 'resynced';
              const activeProfile = getQualityProfile(progress.quality, isTouch, preferResynced);
              const activeIndex = Math.max(
                0,
                QUALITY_TIERS.findIndex((t) => t.id === activeProfile.id)
              );
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      Grafik Kalitesi:{' '}
                      <span className="text-amber-300 font-semibold">{activeProfile.label}</span>
                    </span>
                    <button
                      onClick={() => onChangeQuality('auto')}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        progress.quality === 'auto'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      Otomatik
                    </button>
                  </div>

                  <div>
                    <input
                      type="range"
                      min={0}
                      max={QUALITY_TIERS.length - 1}
                      step={1}
                      value={activeIndex}
                      onChange={(e) => {
                        const idx = parseInt(e.target.value, 10);
                        const tier = QUALITY_TIERS[idx];
                        if (tier) onChangeQuality(tier.id);
                      }}
                      className="w-full accent-amber-400"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>En Düşük</span>
                      <span>Orta</span>
                      <span>Resynced</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {QUALITY_TIERS.map((tier) => {
                      const selected =
                        progress.quality !== 'auto' && progress.quality === tier.id;
                      const activeAuto =
                        progress.quality === 'auto' && activeProfile.id === tier.id;
                      return (
                        <button
                          key={tier.id}
                          onClick={() => onChangeQuality(tier.id)}
                          className={`min-h-[32px] rounded-lg border px-1.5 py-1 text-[10.5px] font-semibold transition-colors whitespace-nowrap truncate ${
                            selected
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : activeAuto
                                ? 'border-amber-500/45 bg-amber-500/10 text-amber-100'
                                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {tier.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Grafik Geliştirme</span>
              </div>
              <button
                onClick={() => onChangeGraphics({ ...DEFAULT_GRAPHICS })}
                className="text-[11px] text-slate-400 hover:text-amber-200 transition-colors"
              >
                Sıfırla
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'standard' as GraphicsEnhancementMode, label: 'Doğal' },
                  { id: 'vivid' as GraphicsEnhancementMode, label: 'Canlı' },
                  { id: 'cinematic' as GraphicsEnhancementMode, label: 'Sinematik' },
                  { id: 'resynced' as GraphicsEnhancementMode, label: 'Resynced' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() =>
                    onChangeGraphics({
                      ...progress.graphics,
                      ...ENHANCEMENT_PRESETS[m.id],
                    })
                  }
                  className={`min-h-[34px] rounded-lg border px-1.5 text-[11px] font-semibold transition-colors ${
                    progress.graphics.mode === m.id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Netlik (Keskinleştirme)</span>
                  <span className="font-mono-num text-amber-300">
                    {Math.round(progress.graphics.sharpen * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={progress.graphics.sharpen}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, sharpen: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Renk Canlılığı</span>
                  <span className="font-mono-num text-amber-300">
                    {Math.round(progress.graphics.vibrance * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.45}
                  step={0.02}
                  value={progress.graphics.vibrance}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, vibrance: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Kontrast</span>
                  <span className="font-mono-num text-amber-300">
                    {Math.round(progress.graphics.contrast * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.35}
                  step={0.01}
                  value={progress.graphics.contrast}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, contrast: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Pozlama (Parlaklık)</span>
                  <span className="font-mono-num text-amber-300">
                    {progress.graphics.exposure.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.45}
                  step={0.01}
                  value={progress.graphics.exposure}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, exposure: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Işık Patlaması (Bloom)</span>
                  <span className="font-mono-num text-amber-300">
                    {progress.graphics.bloomEnabled
                      ? `${Math.round(progress.graphics.bloomStrength * 100)}%`
                      : 'Kapalı'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.02}
                  value={progress.graphics.bloomEnabled ? progress.graphics.bloomStrength : 0}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onChangeGraphics({
                      ...progress.graphics,
                      bloomEnabled: val > 0.005,
                      bloomStrength: val,
                    });
                  }}
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Çözünürlük Ölçeği</span>
                  <span className="font-mono-num text-amber-300">
                    {Math.round(progress.graphics.renderScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.25}
                  step={0.05}
                  value={progress.graphics.renderScale}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, renderScale: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Sinematik Vinyet</span>
                  <span className="font-mono-num text-amber-300">
                    {Math.round(progress.graphics.vignette * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.02}
                  value={progress.graphics.vignette}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, vignette: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                onClick={() => {
                  const nextOn = !progress.graphics.bloomEnabled;
                  onChangeGraphics({
                    ...progress.graphics,
                    bloomEnabled: nextOn,
                    bloomStrength:
                      nextOn && progress.graphics.bloomStrength < 0.02
                        ? 0.16
                        : progress.graphics.bloomStrength,
                  });
                }}
                className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  progress.graphics.bloomEnabled
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400'
                }`}
              >
                HDR Parıltı: {progress.graphics.bloomEnabled ? 'Açık' : 'Kapalı'}
              </button>

              <button
                onClick={() =>
                  onChangeGraphics({
                    ...progress.graphics,
                    shadowsEnabled: !progress.graphics.shadowsEnabled,
                  })
                }
                className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  progress.graphics.shadowsEnabled
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400'
                }`}
              >
                Gölgeler: {progress.graphics.shadowsEnabled ? 'Açık' : 'Kapalı'}
              </button>
            </div>
          </div>

          {/* PC / Windows 11 / CPU / AMD Radeon / NVIDIA / DirectX & Vulkan Graphics Panel */}
          <div className="border-t border-slate-800 pt-3 space-y-2.5">
            {(() => {
              const cpuProfile = buildDetectedCpuProfile(
                desktopGpuInfo?.cpu,
                desktopGpuInfo?.arch
              );
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <Cpu className="h-3.5 w-3.5 shrink-0" />
                      <span>PC, İşlemci &amp; GPU Ayarları</span>
                    </div>
                    {gpuProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          onChangeQuality(gpuProfile.recommendedPreset);
                          onChangeGraphics({
                            ...progress.graphics,
                            ...ENHANCEMENT_PRESETS[
                              gpuProfile.recommendedPreset === 'resynced' ? 'resynced' : 'vivid'
                            ],
                            shadowsEnabled: true,
                            antiAliasing: gpuProfile.recommendedAa,
                            anisotropy: gpuProfile.recommendedAnisotropy,
                            oceanQuality: gpuProfile.recommendedOceanDetail,
                            volumetricSun: gpuProfile.recommendedPreset === 'resynced',
                          });
                        }}
                        className="rounded border border-emerald-500/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        {getRecommendedButtonLabel(gpuProfile)}
                      </button>
                    )}
                  </div>

                  {gpuProfile && (
                    <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-2 space-y-1 text-[10.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200 truncate">
                          {gpuProfile.gpuModel}
                        </span>
                        <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono-num text-[9.5px] font-semibold text-emerald-300">
                          {gpuProfile.activeBackend}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="truncate">{getGpuTierBadge(gpuProfile)}</span>
                        <span className="font-mono-num shrink-0">
                          Max {gpuProfile.maxAnisotropy}× AF · MSAA {gpuProfile.maxSamples}×
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1 text-[10px] text-slate-300">
                        <span className="truncate">{cpuProfile.modelLabel}</span>
                        <span className="font-mono-num shrink-0 text-amber-200/90">
                          {cpuProfile.cores} Çekirdek
                          {cpuProfile.ramGb > 0 ? ` · ${cpuProfile.ramGb} GB` : ''}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-slate-400 truncate">
                        {cpuProfile.archLabel}
                        {desktopGpuInfo?.gpus && desktopGpuInfo.gpus.length > 0
                          ? ` · ${desktopGpuInfo.gpus.length} Windows GPU algılandı`
                          : ` · ${cpuProfile.compatibilityNote}`}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Grafik API (Windows 11)</span>
                <span className="text-[10px] text-slate-400">
                  {gpuProfile?.isDesktopWin11 ? 'Donanım' : 'Tarayıcı'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'auto' as GraphicsApiMode, label: 'Otomatik (DX11)' },
                    { id: 'd3d11' as GraphicsApiMode, label: 'DirectX 11/12' },
                    { id: 'vulkan' as GraphicsApiMode, label: 'Vulkan API' },
                    { id: 'gl' as GraphicsApiMode, label: 'OpenGL' },
                  ] as const
                ).map((api) => (
                  <button
                    key={api.id}
                    type="button"
                    onClick={() =>
                      onChangeGraphics({ ...progress.graphics, graphicsApi: api.id })
                    }
                    className={`min-h-[32px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                      progress.graphics.graphicsApi === api.id
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {api.label}
                  </button>
                ))}
              </div>
              {gpuProfile?.isDesktopWin11 && apiRestartPending && onRelaunchDesktopGraphics && (
                <button
                  type="button"
                  onClick={onRelaunchDesktopGraphics}
                  className="mt-1 flex w-full min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-amber-400/65 bg-amber-500/20 px-2.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>API Değişikliğini Uygula (Yeniden Başlat)</span>
                </button>
              )}
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-slate-300">Kenar Yumuşatma (AA)</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'off' as AntiAliasingMode, label: 'Kapalı' },
                    { id: 'fxaa' as AntiAliasingMode, label: 'FXAA' },
                    { id: 'msaa_fxaa' as AntiAliasingMode, label: 'MSAA 4×+FXAA' },
                  ] as const
                ).map((aa) => (
                  <button
                    key={aa.id}
                    type="button"
                    onClick={() =>
                      onChangeGraphics({ ...progress.graphics, antiAliasing: aa.id })
                    }
                    className={`min-h-[32px] rounded-lg border px-1 text-[10.5px] font-semibold transition-colors ${
                      progress.graphics.antiAliasing === aa.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {aa.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-slate-300">Anizotropik Doku Filtresi</span>
              <div className="grid grid-cols-4 gap-1.5">
                {([1, 4, 8, 16] as AnisotropyLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      onChangeGraphics({ ...progress.graphics, anisotropy: lvl })
                    }
                    className={`min-h-[32px] rounded-lg border font-mono-num text-[11px] font-semibold transition-colors ${
                      progress.graphics.anisotropy === lvl
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {lvl}×
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-slate-300">Okyanus Gölgelendirici Detayı</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'standard' as OceanDetailLevel, label: 'Standart' },
                    { id: 'high' as OceanDetailLevel, label: 'Yüksek' },
                    { id: 'resynced' as OceanDetailLevel, label: 'Resynced' },
                  ] as const
                ).map((od) => (
                  <button
                    key={od.id}
                    type="button"
                    onClick={() =>
                      onChangeGraphics({ ...progress.graphics, oceanQuality: od.id })
                    }
                    className={`min-h-[32px] rounded-lg border px-1.5 text-[11px] font-semibold transition-colors ${
                      progress.graphics.oceanQuality === od.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {od.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeGraphics({
                    ...progress.graphics,
                    volumetricSun: !progress.graphics.volumetricSun,
                  })
                }
                className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  progress.graphics.volumetricSun
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400'
                }`}
              >
                Güneş Işını: {progress.graphics.volumetricSun ? 'Açık' : 'Kapalı'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeGraphics({
                    ...progress.graphics,
                    vsync: !progress.graphics.vsync,
                  })
                }
                className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                  progress.graphics.vsync
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400'
                }`}
              >
                V-Sync: {progress.graphics.vsync ? 'Açık' : 'Kapalı'}
              </button>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] text-slate-300">Kare Hızı Sınırı (FPS)</span>
              <div className="grid grid-cols-5 gap-1">
                {([30, 60, 120, 144, 0] as FpsCapOption[]).map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() =>
                      onChangeGraphics({ ...progress.graphics, fpsCap: cap })
                    }
                    className={`min-h-[32px] rounded-lg border font-mono-num text-[10.5px] font-semibold transition-colors ${
                      progress.graphics.fpsCap === cap
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {cap === 0 ? 'Sınırsız' : cap}
                  </button>
                ))}
              </div>
            </div>

            {gpuProfile?.isDesktopWin11 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Görüntü Modu (Windows 11)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'fullscreen' as DesktopDisplayMode, label: 'Tam Ekran' },
                      { id: 'borderless' as DesktopDisplayMode, label: 'Kenarsız' },
                      { id: 'windowed' as DesktopDisplayMode, label: 'Pencere' },
                    ] as const
                  ).map((dm) => (
                    <button
                      key={dm.id}
                      type="button"
                      onClick={() =>
                        onChangeGraphics({ ...progress.graphics, displayMode: dm.id })
                      }
                      className={`min-h-[32px] rounded-lg border px-1.5 text-[11px] font-semibold transition-colors ${
                        progress.graphics.displayMode === dm.id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {dm.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Palette className="h-3.5 w-3.5" />
                <span>Color Grade (Renk Tonu)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const defPreset = getColorGradePreset(DEFAULT_GRAPHICS.colorGradePreset);
                  onChangeGraphics({
                    ...progress.graphics,
                    colorGradePreset: defPreset.id,
                    gradeIntensity: DEFAULT_GRAPHICS.gradeIntensity,
                    temperature: defPreset.defaultTemp,
                    tint: defPreset.defaultTint,
                    shadowLift: defPreset.defaultShadowLift,
                  });
                }}
                className="text-[11px] text-slate-400 hover:text-amber-200 transition-colors"
              >
                Sıfırla
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_GRADE_PRESETS.map((preset) => {
                const active = progress.graphics.colorGradePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChangeGraphics({
                        ...progress.graphics,
                        colorGradePreset: preset.id,
                        gradeIntensity:
                          preset.id === 'neutral'
                            ? 0.35
                            : progress.graphics.gradeIntensity < 0.2
                            ? 0.85
                            : progress.graphics.gradeIntensity,
                        temperature: preset.defaultTemp,
                        tint: preset.defaultTint,
                        shadowLift: preset.defaultShadowLift,
                      })
                    }
                    className={`flex min-h-[34px] items-center gap-2 rounded-lg border px-2 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className="flex h-3.5 w-5 shrink-0 overflow-hidden rounded border border-white/20"
                      aria-hidden="true"
                    >
                      <span className="h-full flex-1" style={{ backgroundColor: preset.swatchColors[0] }} />
                      <span className="h-full flex-1" style={{ backgroundColor: preset.swatchColors[1] }} />
                      <span className="h-full flex-1" style={{ backgroundColor: preset.swatchColors[2] }} />
                    </span>
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Grade Yoğunluğu</span>
                  <span className="font-mono-num text-amber-300">
                    {Math.round((progress.graphics.gradeIntensity ?? 0.85) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.25}
                  step={0.02}
                  value={progress.graphics.gradeIntensity ?? 0.85}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, gradeIntensity: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Renk Sıcaklığı (Soğuk / Sıcak)</span>
                  <span className="font-mono-num text-amber-300">
                    {progress.graphics.temperature >= 0 ? '+' : ''}
                    {Math.round((progress.graphics.temperature ?? 0) * 100)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-0.5}
                  max={0.5}
                  step={0.02}
                  value={progress.graphics.temperature ?? 0}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, temperature: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Renk Tonu (Yeşil / Eflatun)</span>
                  <span className="font-mono-num text-amber-300">
                    {progress.graphics.tint >= 0 ? '+' : ''}
                    {Math.round((progress.graphics.tint ?? 0) * 100)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-0.5}
                  max={0.5}
                  step={0.02}
                  value={progress.graphics.tint ?? 0}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, tint: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-0.5">
                  <span>Gölge Derinliği</span>
                  <span className="font-mono-num text-amber-300">
                    {progress.graphics.shadowLift >= 0 ? '+' : ''}
                    {Math.round((progress.graphics.shadowLift ?? 0) * 100)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-0.2}
                  max={0.2}
                  step={0.01}
                  value={progress.graphics.shadowLift ?? 0}
                  onChange={(e) =>
                    onChangeGraphics({ ...progress.graphics, shadowLift: parseFloat(e.target.value) })
                  }
                  className="w-full accent-amber-400"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Music className="h-3.5 w-3.5 text-amber-300" />
                <span>Efsanevi Gemi Müziği</span>
              </div>
              {customBossTrackName && (
                <button
                  type="button"
                  onClick={onClearCustomBossMusic}
                  className="rounded border border-rose-500/40 bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-900/70"
                >
                  Kaldır
                </button>
              )}
            </div>
            <input
              ref={bossMusicInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUnlockAudio();
                  onSelectCustomBossMusic(file);
                }
                e.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => bossMusicInputRef.current?.click()}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-950/45 px-2.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/55 transition-colors"
            >
              <Music className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span className="truncate">Efsanevi Gemi Müziği Seç (.mp3)</span>
            </button>
            <p className="text-[10px] text-slate-400 leading-snug truncate">
              {customBossTrackName
                ? `Kayıtlı: ${customBossTrackName}`
                : 'Varsayılan: legendary_battle.mp3 (yoksa yerleşik orkestra)'}
            </p>
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-semibold text-amber-200">Kontrol Şekli (Dümen)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'wheel' as ControlMode, label: 'Dümen Çarkı' },
                  { id: 'buttons' as ControlMode, label: 'Yön Tuşları' },
                  { id: 'joystick' as ControlMode, label: 'Joystick' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => onChangeControlMode(m.id)}
                  className={`min-h-[34px] rounded-lg border px-1.5 text-[11px] font-semibold transition-colors ${
                    controlMode === m.id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-semibold text-amber-200">Mobil Uygulama & Tam Ekran</div>
            {fsSupported && (
              <button
                onClick={() => {
                  onUnlockAudio();
                  void toggleFullscreen();
                }}
                className="flex w-full min-h-[38px] items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/25 transition-colors"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Tam Ekrandan Çık</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Tam Ekran Aç</span>
                  </>
                )}
              </button>
            )}
            <PWAInstallButton />
          </div>
          </div>
        </div>
      )}

      {/* Interactive Port Docking Button (when inside golden mooring ring) */}
      {!hideHud && !hud.isSunk && hud.dockablePort && (
        <div className="hud-dock-prompt pointer-events-auto fixed left-1/2 -translate-x-1/2 z-30 flex max-w-[90vw] flex-col items-center gap-1">
          {hud.dockablePort.hostile ? (
            <div className="rounded-xl border border-rose-500/75 bg-rose-950/92 px-4 py-2 text-xs font-bold text-rose-100 shadow-xl whitespace-nowrap">
              {hud.dockablePort.name} Düşman! Önce Ateşkes Bekle
            </div>
          ) : hud.sailLevel === 0 ? (
            <button
              type="button"
              onClick={() => onEnterPort(hud.dockablePort!.id)}
              className="flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-amber-300 bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-2xl hover:bg-amber-400 active:scale-95 transition-all whitespace-nowrap"
            >
              <Anchor className="h-5 w-5" />
              Limana Gir · {hud.dockablePort.name}
            </button>
          ) : (
            <div className="rounded-xl border border-amber-400/55 bg-[#091522]/92 px-3.5 py-1.5 text-[11px] font-semibold text-amber-200 shadow-xl whitespace-nowrap">
              {hud.dockablePort.name} · Yanaşmak için hızı Demir konumuna al
            </div>
          )}
        </div>
      )}

      {/* Shipwreck Treasure Salvage 3s Progress Bar & Boarding-to-Recruit Prompt */}
      {!hideHud && !hud.isSunk && (hud.salvageHud || hud.boardableEnemy) && (
        <div className="pointer-events-auto fixed left-1/2 bottom-28 sm:bottom-32 -translate-x-1/2 z-30 flex max-w-[90vw] flex-col items-center gap-2">
          {hud.salvageHud && (
            <div className="w-[240px] sm:w-[290px] rounded-xl border border-amber-400/75 bg-[#120d06]/94 px-3.5 py-2 shadow-2xl">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-200">
                <span className="truncate">
                  {hud.salvageHud.needsSlowDown ? hud.salvageHud.name : 'Hazine Çıkarılıyor'}
                </span>
                <span className="font-mono-num text-amber-300 shrink-0">
                  {hud.salvageHud.needsSlowDown
                    ? 'Yavaşla!'
                    : `%${Math.round(hud.salvageHud.progress * 100)}`}
                </span>
              </div>
              {hud.salvageHud.needsSlowDown ? (
                <div className="mt-1 text-center text-[10px] font-semibold text-amber-100/90">
                  Demir veya Yarım Yelken konumuna geç
                </div>
              ) : (
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-amber-950">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${Math.max(0, Math.min(100, hud.salvageHud.progress * 100))}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {hud.boardableEnemy && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                onBoardEnemy();
              }}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-cyan-300 bg-cyan-950/95 px-4 py-2 text-xs sm:text-sm font-bold text-cyan-100 shadow-2xl hover:bg-cyan-900 active:scale-95 transition-all whitespace-nowrap"
            >
              <Anchor className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                Borda · {hud.boardableEnemy.name} (%{hud.boardableEnemy.hpPct}) · G
              </span>
            </button>
          )}
        </div>
      )}

      {/* Sunk Overlay */}
      {hud.isSunk && (
        <div className="pointer-events-auto relative z-30 mx-auto my-auto flex flex-col items-center gap-3 rounded-2xl border border-rose-500/40 bg-[#08131f]/95 p-6 text-center shadow-2xl">
          <h3 className="font-display text-2xl font-bold text-rose-300">Gemin Sulara Gömüldü</h3>
          <p className="max-w-xs text-sm text-slate-300">
            Mürettebat filikalara bindi. Gemiyi hemen onarıp açık denize geri dönebilirsin.
          </p>
          <div className="flex gap-3 mt-1">
            <button
              onClick={onRepairRespawn}
              className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Yeniden Denize Açıl
            </button>
            <button
              onClick={onOpenShipyard}
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Tersane
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM CONTROLS: Guaranteed zero horizontal overflow on portrait & Android landscape phones */}
      {!hideHud && (
        <footer className="relative z-20 flex w-full min-w-0 items-end justify-between gap-1.5 sm:gap-2 hud-safe-bottom">
          {/* Bottom-Left: Independent Sail Bar + Switchable Helm Wheel / Rudder Buttons / Joystick */}
          <div className="pointer-events-auto flex min-w-0 flex-col gap-1 sm:gap-1.5 shrink">
            {/* Compact Sail Speed + Control Mode Switcher Row */}
            <div className="flex max-w-full items-center gap-1 flex-wrap">
              <div className="flex items-center rounded-xl border border-amber-500/30 bg-[#07131e]/88 p-0.5 shadow-lg">
                {sailModes.map((sm) => (
                  <button
                    key={sm.level}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      onSetSailLevel(sm.level);
                    }}
                    className={`hud-sail-btn min-h-[26px] rounded-lg px-2 text-[10px] sm:text-[11px] font-bold transition-colors whitespace-nowrap ${
                      hud.sailLevel === sm.level
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {sm.label}
                  </button>
                ))}
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const order: ControlMode[] = ['wheel', 'buttons', 'joystick'];
                  const next = order[(order.indexOf(controlMode) + 1) % order.length];
                  onChangeControlMode(next);
                }}
                className="hud-mode-btn min-h-[30px] rounded-xl border border-slate-700 bg-[#07131e]/88 px-2 text-[10px] font-semibold text-amber-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
                title="Dümen Kontrol Tipini Değiştir"
              >
                {controlMode === 'wheel'
                  ? 'Dümen'
                  : controlMode === 'buttons'
                  ? 'Oklar'
                  : 'Stick'}
              </button>

              {/* Compact Relative Wind Compass & Sail Efficiency */}
              <div
                className="hud-wind-pill flex min-h-[30px] items-center gap-1 rounded-xl border border-amber-500/25 bg-[#07131e]/88 px-1.5 shadow-lg"
                title={`Rüzgâr Verimi %${hud.windEfficiencyPct}`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1.2" />
                  <circle cx="12" cy="2.2" r="1.2" fill="#e2e8f0" />
                  <g
                    className="transition-transform duration-150"
                    style={{ transform: `rotate(${hud.windRelativeDeg}deg)`, transformOrigin: '12px 12px' }}
                  >
                    <path
                      d="M12 4.5 L15.4 13.5 L12 11.4 L8.6 13.5 Z"
                      fill={
                        hud.windEfficiencyPct >= 92
                          ? '#34d399'
                          : hud.windEfficiencyPct >= 75
                          ? '#fbbf24'
                          : '#fb7185'
                      }
                    />
                    <line
                      x1="12"
                      y1="11.4"
                      x2="12"
                      y2="18.2"
                      stroke={
                        hud.windEfficiencyPct >= 92
                          ? '#34d399'
                          : hud.windEfficiencyPct >= 75
                          ? '#fbbf24'
                          : '#fb7185'
                      }
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </g>
                </svg>
                <span
                  className={`font-mono-num text-[10px] font-bold ${
                    hud.windEfficiencyPct >= 92
                      ? 'text-emerald-300'
                      : hud.windEfficiencyPct >= 75
                      ? 'text-amber-300'
                      : 'text-rose-300'
                  }`}
                >
                  %{hud.windEfficiencyPct}
                </span>
              </div>
            </div>

            {/* Active Steering Control */}
            <div className="hud-steer-row flex items-center gap-2">
              {controlMode === 'wheel' && (
                <>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      onRudderSteer(-1);
                    }}
                    onPointerUp={() => onRudderSteer(0)}
                    onPointerCancel={() => onRudderSteer(0)}
                    className="hud-steer-arrow flex h-12 w-10 sm:h-14 sm:w-11 shrink-0 touch-none items-center justify-center rounded-xl border border-amber-500/35 bg-[#07131e]/88 text-amber-200 active:bg-amber-500/30 shadow-lg"
                    aria-label="İskele (Sola Dön)"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>

                  <div
                    ref={wheelRef}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      wheelPointerId.current = e.pointerId;
                      wheelStartX.current = e.clientX;
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      setWheelDragSteer(0);
                    }}
                    onPointerMove={(e) => {
                      if (wheelPointerId.current === e.pointerId) {
                        updateWheelFromPointer(e.clientX);
                      }
                    }}
                    onPointerUp={(e) => {
                      if (wheelPointerId.current === e.pointerId) {
                        wheelPointerId.current = null;
                        setWheelDragSteer(null);
                        onRudderSteer(0);
                      }
                    }}
                    onPointerCancel={() => {
                      wheelPointerId.current = null;
                      setWheelDragSteer(null);
                      onRudderSteer(0);
                    }}
                    onDoubleClick={() => {
                      onUnlockAudio();
                      onCycleSail();
                    }}
                    className="hud-wheel relative flex h-16 w-16 sm:h-22 sm:w-22 shrink-0 cursor-grab active:cursor-grabbing touch-none items-center justify-center rounded-full border border-amber-500/35 bg-[#07131e]/68 shadow-xl"
                    title="Sürükleyerek dümeni çevir"
                  >
                    <svg
                      viewBox="0 0 120 120"
                      className="pointer-events-none absolute inset-0 h-full w-full transition-transform duration-150"
                      style={{ transform: `rotate(${hud.windRelativeDeg}deg)` }}
                      aria-hidden="true"
                    >
                      <path
                        d="M60 2 L64.5 11.5 L60 9.2 L55.5 11.5 Z"
                        fill={
                          hud.windEfficiencyPct >= 92
                            ? '#34d399'
                            : hud.windEfficiencyPct >= 75
                            ? '#fbbf24'
                            : '#fb7185'
                        }
                        stroke="#07131e"
                        strokeWidth="1"
                      />
                    </svg>
                    <ShipHelmSvg angleDeg={wheelAngleDeg} />
                  </div>

                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      onRudderSteer(1);
                    }}
                    onPointerUp={() => onRudderSteer(0)}
                    onPointerCancel={() => onRudderSteer(0)}
                    className="hud-steer-arrow flex h-10 w-8 sm:h-12 sm:w-9 shrink-0 touch-none items-center justify-center rounded-xl border border-amber-500/35 bg-[#07131e]/78 text-amber-200 active:bg-amber-500/30 shadow-lg"
                    aria-label="Sancak (Sağa Dön)"
                  >
                    <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>
                </>
              )}

              {controlMode === 'buttons' && (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      onRudderSteer(-1);
                    }}
                    onPointerUp={() => onRudderSteer(0)}
                    onPointerCancel={() => onRudderSteer(0)}
                    className="hud-steer-btn flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 touch-none flex-col items-center justify-center rounded-2xl border border-amber-500/45 bg-[#07131e]/80 text-amber-100 active:bg-amber-500/30 shadow-xl"
                  >
                    <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6 text-amber-300" />
                    <span className="text-[9.5px] font-bold">İskele</span>
                  </button>
                  <button
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      onRudderSteer(1);
                    }}
                    onPointerUp={() => onRudderSteer(0)}
                    onPointerCancel={() => onRudderSteer(0)}
                    className="hud-steer-btn flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 touch-none flex-col items-center justify-center rounded-2xl border border-amber-500/45 bg-[#07131e]/80 text-amber-100 active:bg-amber-500/30 shadow-xl"
                  >
                    <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6 text-amber-300" />
                    <span className="text-[9.5px] font-bold">Sancak</span>
                  </button>
                </div>
              )}

              {controlMode === 'joystick' && (
                <div
                  ref={joyRef}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onUnlockAudio();
                    joyPointerId.current = e.pointerId;
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    updateJoystickFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (joyPointerId.current === e.pointerId) {
                      updateJoystickFromPointer(e.clientX, e.clientY);
                    }
                  }}
                  onPointerUp={(e) => {
                    if (joyPointerId.current === e.pointerId) {
                      joyPointerId.current = null;
                      setJoyKnob({ x: 0, y: 0 });
                      onTouchControls(0, 0);
                    }
                  }}
                  onPointerCancel={() => {
                    joyPointerId.current = null;
                    setJoyKnob({ x: 0, y: 0 });
                    onTouchControls(0, 0);
                  }}
                  className="hud-joystick relative flex h-16 w-16 sm:h-22 sm:w-22 shrink-0 touch-none items-center justify-center rounded-full border border-amber-500/35 bg-[#07131e]/72 shadow-xl"
                >
                  <Compass className="h-6 w-6 sm:h-7 sm:w-7 text-amber-500/25 pointer-events-none" />
                  <div
                    className="hud-joystick-knob absolute h-7 w-7 sm:h-9 sm:w-9 rounded-full border border-amber-300/80 bg-amber-500/85 shadow-md pointer-events-none"
                    style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                  />
                </div>
              )}

              <div className="hud-kbd-hint hidden lg:block text-[10.5px] text-slate-300/85 px-1.5">
                WASD: Dümen · Space/Q/E: Borda · F: Ağır · X: Döner Top · C: Zincir · R: Havan · B: Siper · V: Yetenek · T: Yaylım · G: Borda · Tab/M: Harita
              </div>
            </div>
          </div>

          {/* Bottom-Right: Signature Ship Ability + Captain Volley Reset + AC Pirates Weapon Arsenal (2-row compact grid) */}
          <div className="hud-right-controls pointer-events-auto flex min-w-0 max-w-full flex-col items-end gap-1 sm:gap-1.5 shrink-0">
            <div className="hud-ability-row flex max-w-full items-center justify-end gap-1 flex-wrap">
              {hud.swivelTarget && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnlockAudio();
                    onFireSwivel();
                  }}
                  title={`Zayıf Nokta Kritik Atışı (X) — ${hud.swivelTarget.name}`}
                  className="hud-ability-btn flex min-h-[28px] sm:min-h-[34px] items-center gap-1 rounded-lg border-2 border-yellow-300 bg-rose-700/95 px-2 py-0.5 text-[10px] sm:text-xs font-extrabold text-yellow-100 shadow-xl animate-pulse active:scale-95 whitespace-nowrap"
                >
                  <Crosshair className="h-3 w-3 shrink-0 text-yellow-200" />
                  <span>Döner Top!</span>
                  <span className="font-mono-num text-[9px] sm:text-[10.5px]">X · {hud.swivelTarget.dist}m</span>
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onUnlockAudio();
                  onActivateVolleyReset();
                }}
                title="Kaptan Emri: Tüm silah bekleme sürelerini anında sıfırlar (T)"
                className={`hud-ability-btn relative overflow-hidden flex min-h-[28px] sm:min-h-[34px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] sm:text-xs font-bold shadow-xl transition-transform active:scale-95 whitespace-nowrap ${
                  hud.volleyResetCd <= 0.05
                    ? 'border-rose-400/85 bg-[#220b10]/85 text-rose-100 hover:bg-[#311017]'
                    : 'border-slate-700 bg-[#08131f]/80 text-slate-400'
                }`}
              >
                {hud.volleyResetCd > 0.05 && (
                  <div
                    className="absolute inset-y-0 left-0 bg-rose-500/20 transition-all duration-100"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (1 - hud.volleyResetCd / Math.max(0.1, hud.volleyResetMaxCd)) * 100)
                      )}%`,
                    }}
                  />
                )}
                <Flame
                  className={`relative z-10 h-3 w-3 shrink-0 ${
                    hud.volleyResetCd <= 0.05 ? 'text-amber-300' : 'text-slate-500'
                  }`}
                />
                <span className="relative z-10">Yaylım Ateşi</span>
                <span className="relative z-10 font-mono-num text-[9px] sm:text-[10.5px]">
                  {hud.volleyResetCd <= 0.05 ? 'T' : `${hud.volleyResetCd.toFixed(0)}s`}
                </span>
              </button>
            {(() => {
              const AbilityIcon =
                hud.shipAbilityIcon === 'wind'
                  ? Wind
                  : hud.shipAbilityIcon === 'flame'
                  ? Flame
                  : hud.shipAbilityIcon === 'barrage'
                  ? Crosshair
                  : hud.shipAbilityIcon === 'shield'
                  ? Shield
                  : Zap;
              const isReadyOrActive = hud.shipAbilityActive || hud.shipAbilityCd <= 0.05;
              const btnTone =
                hud.shipAbilityActive
                  ? hud.shipAbilityIcon === 'wind'
                    ? 'border-sky-300 bg-sky-500/35 text-sky-100'
                    : hud.shipAbilityIcon === 'shield'
                    ? 'border-emerald-300 bg-emerald-500/35 text-emerald-100'
                    : hud.shipAbilityIcon === 'barrage'
                    ? 'border-rose-300 bg-rose-500/35 text-rose-100'
                    : 'border-amber-300 bg-amber-500/35 text-amber-100'
                  : hud.shipAbilityCd <= 0.05
                  ? hud.shipAbilityIcon === 'wind'
                    ? 'border-sky-400/80 bg-[#081924]/85 text-sky-200 hover:bg-[#0d2636]'
                    : hud.shipAbilityIcon === 'shield'
                    ? 'border-emerald-400/80 bg-[#081d18]/85 text-emerald-200 hover:bg-[#0c2c24]'
                    : hud.shipAbilityIcon === 'barrage'
                    ? 'border-rose-400/80 bg-[#200c11]/85 text-rose-200 hover:bg-[#2f1118]'
                    : 'border-amber-400/80 bg-[#1a1409]/85 text-amber-200 hover:bg-[#261d0d]'
                  : 'border-slate-700 bg-[#08131f]/80 text-slate-400';
              const iconColor = !isReadyOrActive
                ? 'text-slate-500'
                : hud.shipAbilityIcon === 'wind'
                ? 'text-sky-300'
                : hud.shipAbilityIcon === 'shield'
                ? 'text-emerald-300'
                : hud.shipAbilityIcon === 'barrage'
                ? 'text-rose-300'
                : 'text-amber-300';
              const fillTone =
                hud.shipAbilityIcon === 'wind'
                  ? 'bg-sky-500/20'
                  : hud.shipAbilityIcon === 'shield'
                  ? 'bg-emerald-500/20'
                  : hud.shipAbilityIcon === 'barrage'
                  ? 'bg-rose-500/20'
                  : 'bg-amber-500/20';

              return (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnlockAudio();
                    onActivateAbility();
                  }}
                  title={hud.shipAbilitySummary}
                  className={`hud-ability-btn relative overflow-hidden flex max-w-full min-h-[28px] sm:min-h-[34px] items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] sm:text-xs font-bold shadow-xl transition-transform active:scale-95 ${btnTone}`}
                >
                  {!hud.shipAbilityActive && hud.shipAbilityCd > 0.05 && (
                    <div
                      className={`absolute inset-y-0 left-0 ${fillTone} transition-all duration-100`}
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (1 - hud.shipAbilityCd / Math.max(0.1, hud.shipAbilityMaxCd)) * 100)
                        )}%`,
                      }}
                    />
                  )}
                  <AbilityIcon className={`relative z-10 h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 ${iconColor}`} />
                  <span className="hud-ability-name relative z-10 max-w-[115px] sm:max-w-none truncate">
                    {hud.shipAbilityName}
                  </span>
                  <span className="relative z-10 font-mono-num text-[9.5px] sm:text-[11px]">
                    {hud.shipAbilityActive
                      ? `${hud.shipAbilityTimeLeft.toFixed(1)}s`
                      : hud.shipAbilityCd <= 0.05
                      ? (
                        <>
                          <span className="hud-ability-ready-prefix">HAZIR </span>(V)
                        </>
                      )
                      : `${hud.shipAbilityCd.toFixed(1)}s`}
                  </span>
                </button>
              );
            })()}
            </div>

            {/* Floating Black Flag Mortar Aim Controls */}
            {hud.mortarAimActive && (
              <div className="pointer-events-auto mb-1 flex items-center gap-1.5 rounded-xl border border-orange-400/75 bg-[#1b0e08]/92 px-2.5 py-1.5 shadow-2xl">
                <Crosshair className="h-4 w-4 text-orange-400 animate-pulse shrink-0" />
                <div className="flex flex-col leading-none pr-1">
                  <span className="text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider text-orange-200">
                    Havan Nişan
                  </span>
                  <span className="font-mono-num text-[9px] text-amber-300/90">
                    {hud.mortarTargetDist}m · Sürükle & Bırak
                  </span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onConfirmMortarFire();
                  }}
                  className="min-h-[36px] rounded-lg border border-orange-300 bg-orange-600 px-3 text-[11px] font-black uppercase tracking-wide text-white shadow-lg transition-transform active:scale-95"
                >
                  Ateş Et
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCancelMortarAim();
                  }}
                  className="min-h-[36px] rounded-lg border border-slate-500/70 bg-slate-900/90 px-2 text-[11px] font-bold text-slate-200 transition-transform active:scale-95"
                  aria-label="Havan Nişanını İptal Et"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* AC Pirates 4-Ammo Type Selector (Fire / Chain / Grape / Heavy) */}
            <div className="pointer-events-auto flex max-w-full flex-nowrap items-center justify-end gap-1 sm:gap-1.5">
              {(
                [
                  {
                    id: 'fire' as AmmoType,
                    label: 'Ateşli',
                    key: '1',
                    cd: hud.fireCd,
                    maxCd: hud.fireMaxCd,
                    stroke: '#fb923c',
                    activeCls: 'border-orange-400 bg-orange-950/92 text-orange-100 ring-1 ring-orange-300/80',
                    idleCls: 'border-orange-500/35 bg-[#110c08]/84 text-orange-200/80',
                    Icon: Flame,
                  },
                  {
                    id: 'chain' as AmmoType,
                    label: 'Zincir',
                    key: '2',
                    cd: hud.chainCd,
                    maxCd: hud.chainMaxCd,
                    stroke: '#38bdf8',
                    activeCls: 'border-sky-400 bg-sky-950/92 text-sky-100 ring-1 ring-sky-300/80',
                    idleCls: 'border-sky-500/35 bg-[#07111a]/84 text-sky-200/80',
                    Icon: Link2,
                  },
                  {
                    id: 'grape' as AmmoType,
                    label: 'Üzüm',
                    key: '3',
                    cd: hud.grapeCd,
                    maxCd: hud.grapeMaxCd,
                    stroke: '#facc15',
                    activeCls: 'border-yellow-400 bg-amber-950/92 text-yellow-100 ring-1 ring-yellow-300/80',
                    idleCls: 'border-yellow-500/35 bg-[#141006]/84 text-yellow-200/80',
                    Icon: CircleDot,
                  },
                  {
                    id: 'heavy' as AmmoType,
                    label: 'Ağır',
                    key: '4',
                    cd: hud.heavyAmmo <= 0 ? 99 : hud.heavyCd,
                    maxCd: hud.heavyAmmo <= 0 ? 99 : hud.heavyMaxCd,
                    stroke: '#f43f5e',
                    activeCls: 'border-rose-400 bg-rose-950/92 text-rose-100 ring-1 ring-rose-300/80',
                    idleCls:
                      hud.heavyAmmo <= 0
                        ? 'border-slate-700 bg-[#080d14]/80 text-slate-500'
                        : 'border-rose-500/35 bg-[#15080b]/84 text-rose-200/80',
                    Icon: Sparkles,
                    badge: `${hud.heavyAmmo}`,
                  },
                ] as const
              ).map((ammo) => {
                const isSelected = hud.selectedAmmo === ammo.id;
                const ready = ammo.cd <= 0.05;
                const isEmpty = ammo.cd >= 90;
                const progress = ready
                  ? 1
                  : isEmpty
                  ? 0
                  : Math.max(0, Math.min(1, 1 - ammo.cd / Math.max(0.1, ammo.maxCd)));
                const radius = 14;
                const circumference = 2 * Math.PI * radius;
                const dashOffset = circumference * (1 - progress);
                const AmmoIcon = ammo.Icon;

                return (
                  <button
                    key={ammo.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnlockAudio();
                      onSelectAmmo(ammo.id);
                    }}
                    className={`relative flex min-h-[34px] sm:min-h-[38px] items-center gap-1 rounded-lg border px-1.5 sm:px-2 py-0.5 text-[9.5px] sm:text-[11px] font-bold shadow-lg transition-transform active:scale-95 ${
                      isSelected ? ammo.activeCls : ammo.idleCls
                    }`}
                  >
                    <div className="relative flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center shrink-0">
                      <svg className="absolute inset-0 -rotate-90 h-full w-full" viewBox="0 0 32 32">
                        <circle
                          cx="16"
                          cy="16"
                          r={radius}
                          fill="none"
                          stroke="rgba(148,163,184,0.22)"
                          strokeWidth="2.5"
                        />
                        {!isEmpty && (
                          <circle
                            cx="16"
                            cy="16"
                            r={radius}
                            fill="none"
                            stroke={ready ? ammo.stroke : 'rgba(226,232,240,0.65)'}
                            strokeWidth="2.5"
                            strokeDasharray={circumference}
                            strokeDashoffset={dashOffset}
                            strokeLinecap="round"
                          />
                        )}
                      </svg>
                      <AmmoIcon className="relative z-10 h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    </div>
                    <span className="leading-none whitespace-nowrap">
                      {ready ? ammo.label : isEmpty ? '0' : `${ammo.cd.toFixed(1)}s`}
                    </span>
                    {'badge' in ammo && ammo.badge !== undefined && ready && (
                      <span className="font-mono-num text-[8px] sm:text-[9px] text-rose-200/90 leading-none">
                        ×{ammo.badge}
                      </span>
                    )}
                    <span className="hidden sm:inline text-[8.5px] font-mono-num opacity-65">
                      {ammo.key}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hud-weapon-bar flex max-w-full flex-nowrap items-end justify-end gap-1 sm:gap-2.5">
              <WeaponButton
                label={hud.braceActive ? 'SİPER!' : 'Siper'}
                shortcut="B"
                cooldown={hud.braceActive ? 0 : hud.braceCd}
                maxCooldown={hud.braceMaxCd}
                ringColor="#38bdf8"
                accentClass={
                  hud.braceActive
                    ? 'border-sky-300 bg-sky-500/40 text-white'
                    : hud.incomingAttack
                    ? 'border-rose-400 bg-rose-900/90 text-rose-100 animate-pulse'
                    : 'border-sky-500/60 bg-sky-950/88 text-sky-100'
                }
                fillClass="bg-sky-500/30"
                Icon={Shield}
                compact
                onClick={() => onActivateBrace()}
              />

              <WeaponButton
                label="Zincir"
                shortcut="C"
                cooldown={hud.chainCd}
                maxCooldown={hud.chainMaxCd}
                ringColor="#38bdf8"
                accentClass="border-cyan-400/65 bg-cyan-950/88 text-cyan-100"
                fillClass="bg-cyan-500/30"
                Icon={Link2}
                compact
                onClick={() => onFireChain()}
              />

              <div
                className="relative shrink-0"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onUnlockAudio();
                  if (hud.mortarCd > 0.05) return;
                  if (hud.mortarAimActive) {
                    onConfirmMortarFire();
                    return;
                  }
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mortarBtnPointerId.current = e.pointerId;
                  mortarBtnStartPos.current = { x: e.clientX, y: e.clientY };
                  mortarBtnDragged.current = false;
                  onBeginMortarAim();
                }}
                onPointerMove={(e) => {
                  if (mortarBtnPointerId.current !== e.pointerId) return;
                  e.stopPropagation();
                  const d = Math.hypot(
                    e.clientX - mortarBtnStartPos.current.x,
                    e.clientY - mortarBtnStartPos.current.y
                  );
                  if (d > 10) mortarBtnDragged.current = true;
                  onMoveMortarAim(e.clientX, e.clientY);
                }}
                onPointerUp={(e) => {
                  if (mortarBtnPointerId.current !== e.pointerId) return;
                  e.stopPropagation();
                  mortarBtnPointerId.current = null;
                  if (mortarBtnDragged.current) {
                    onConfirmMortarFire();
                  }
                }}
                onPointerCancel={(e) => {
                  if (mortarBtnPointerId.current !== e.pointerId) return;
                  mortarBtnPointerId.current = null;
                }}
              >
                <WeaponButton
                  label={hud.mortarAimActive ? 'ATEŞ!' : 'Havan'}
                  shortcut="R"
                  cooldown={hud.mortarCd}
                  maxCooldown={hud.mortarMaxCd}
                  ringColor="#fb923c"
                  accentClass={
                    hud.mortarAimActive
                      ? 'border-orange-300 bg-orange-600/95 text-white ring-2 ring-orange-400/80 animate-pulse'
                      : 'border-orange-500/60 bg-orange-950/88 text-orange-100'
                  }
                  fillClass="bg-orange-500/30"
                  Icon={Crosshair}
                  compact
                  onClick={() => {}}
                />
              </div>

              <WeaponButton
                label="Ağır"
                shortcut={`F · ${hud.heavyAmmo}/${hud.heavyMaxAmmo}`}
                badge={`${hud.heavyAmmo}/${hud.heavyMaxAmmo}`}
                cooldown={hud.heavyAmmo <= 0 ? 99 : hud.heavyCd}
                maxCooldown={hud.heavyAmmo <= 0 ? 99 : hud.heavyMaxCd}
                ringColor="#f43f5e"
                accentClass={
                  hud.heavyAmmo <= 0
                    ? 'border-slate-700 bg-[#08131f]/80 text-slate-500'
                    : hud.enemyInHeavyRange
                    ? 'border-orange-300 bg-gradient-to-t from-red-900/95 to-orange-700/90 text-amber-100 ring-2 ring-orange-400/70 animate-pulse'
                    : 'border-rose-500/60 bg-rose-950/88 text-rose-100'
                }
                fillClass="bg-orange-500/35"
                Icon={Flame}
                compact
                onClick={() => onFireHeavy()}
              />

              {(() => {
                const activeMeta =
                  hud.selectedAmmo === 'chain'
                    ? {
                        label: 'Zincir!',
                        cd: hud.chainCd,
                        maxCd: hud.chainMaxCd,
                        ringColor: '#38bdf8',
                        cls: 'border-sky-400/90 bg-sky-950/92 text-sky-100',
                        fill: 'bg-sky-400/25',
                        Icon: Link2,
                      }
                    : hud.selectedAmmo === 'grape'
                    ? {
                        label: 'Üzüm!',
                        cd: hud.grapeCd,
                        maxCd: hud.grapeMaxCd,
                        ringColor: '#facc15',
                        cls: 'border-yellow-400/90 bg-amber-950/92 text-yellow-100',
                        fill: 'bg-yellow-400/25',
                        Icon: CircleDot,
                      }
                    : hud.selectedAmmo === 'heavy'
                    ? {
                        label: 'Zırh Del!',
                        cd: hud.heavyAmmo <= 0 ? 99 : hud.heavyCd,
                        maxCd: hud.heavyAmmo <= 0 ? 99 : hud.heavyMaxCd,
                        ringColor: '#f43f5e',
                        cls: 'border-rose-400/90 bg-rose-950/92 text-rose-100',
                        fill: 'bg-rose-400/25',
                        Icon: Sparkles,
                      }
                    : {
                        label: hud.lockedTargetWeakPoint > 0 ? 'KRİTİK!' : 'Borda',
                        cd: Math.max(hud.broadsideCd, hud.fireCd * 0.0),
                        maxCd: hud.broadsideMaxCd,
                        ringColor: '#fb923c',
                        cls:
                          hud.lockedTargetWeakPoint > 0
                            ? 'border-yellow-300 bg-yellow-600/85 text-slate-950'
                            : 'border-orange-400/90 bg-[#1d1106]/92 text-orange-100',
                        fill: 'bg-orange-400/25',
                        Icon: Anchor,
                      };
                return (
                  <WeaponButton
                    label={activeMeta.label}
                    shortcut="Space"
                    cooldown={activeMeta.cd}
                    maxCooldown={activeMeta.maxCd}
                    ringColor={activeMeta.ringColor}
                    accentClass={activeMeta.cls}
                    fillClass={activeMeta.fill}
                    Icon={activeMeta.Icon}
                    large
                    onClick={() => onFireBroadside('auto')}
                  />
                );
              })()}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};

interface WeaponButtonProps {
  label: string;
  shortcut: string;
  badge?: string;
  cooldown: number;
  maxCooldown: number;
  ringColor?: string;
  accentClass: string;
  fillClass: string;
  Icon: React.FC<{ className?: string }>;
  large?: boolean;
  compact?: boolean;
  onClick: () => void;
}

const WeaponButton: React.FC<WeaponButtonProps> = ({
  label,
  shortcut,
  badge,
  cooldown,
  maxCooldown,
  ringColor = '#fbbf24',
  accentClass,
  fillClass,
  Icon,
  large,
  compact,
  onClick,
}) => {
  const ready = cooldown <= 0.05;
  const isEmpty = cooldown >= 90;
  const ratio = ready ? 1 : isEmpty ? 0 : Math.max(0, Math.min(1, 1 - cooldown / Math.max(0.1, maxCooldown)));
  const pct = ratio * 100;
  const r = 19;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - ratio);

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`relative overflow-hidden flex shrink-0 flex-col items-center justify-center rounded-xl border shadow-xl transition-transform active:scale-95 ${
        large
          ? 'hud-weapon-large h-11 w-11 sm:h-15 sm:w-18'
          : compact
          ? 'hud-weapon-compact h-10 w-9 sm:h-13 sm:w-13'
          : 'hud-weapon-default h-11 w-11 sm:h-13 sm:w-15'
      } ${ready ? accentClass : 'border-slate-700 bg-[#08131f]/80 text-slate-400'}`}
    >
      {!ready && !isEmpty && (
        <div
          className={`absolute bottom-0 left-0 right-0 ${fillClass} transition-all duration-75`}
          style={{ height: `${pct}%` }}
        />
      )}
      {/* Circular SVG Cooldown Ring */}
      <svg
        className="pointer-events-none absolute inset-0.5 h-[calc(100%-4px)] w-[calc(100%-4px)] -rotate-90 opacity-80"
        viewBox="0 0 44 44"
      >
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="2.2"
        />
        {!isEmpty && (
          <circle
            cx="22"
            cy="22"
            r={r}
            fill="none"
            stroke={ready ? ringColor : 'rgba(226,232,240,0.72)'}
            strokeWidth="2.4"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 80ms linear' }}
          />
        )}
      </svg>
      {badge && (
        <span className="hud-weapon-badge absolute top-0.5 right-0.5 z-10 rounded bg-black/70 px-1 font-mono-num text-[7px] sm:text-[8.5px] font-bold text-amber-200 leading-none">
          {badge}
        </span>
      )}
      <Icon className={`hud-weapon-icon relative z-10 h-3.5 w-3.5 sm:h-5 sm:w-5 ${badge ? 'mt-1.5' : ''}`} />
      <span className="hud-weapon-label relative z-10 mt-0.5 text-[8.5px] sm:text-[11px] font-bold whitespace-nowrap">
        {ready ? label : isEmpty ? 'BOŞ' : `${cooldown.toFixed(1)}s`}
      </span>
      <span className="hud-weapon-key hidden sm:block relative z-10 text-[9px] text-slate-300 font-mono-num truncate max-w-full px-0.5">
        {shortcut}
      </span>
    </button>
  );
};

const ShipHelmSvg: React.FC<{ angleDeg: number }> = ({ angleDeg }) => {
  const spokes = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-[88%] w-[88%] pointer-events-none select-none transition-transform duration-75"
      style={{ transform: `rotate(${angleDeg}deg)` }}
    >
      {/* Spokes & turned wooden handle pegs */}
      {spokes.map((deg) => {
        const isTop = deg === 0;
        return (
          <g key={deg} transform={`rotate(${deg} 60 60)`}>
            <rect
              x="57.2"
              y="6"
              width="5.6"
              height="52"
              rx="2.6"
              fill={isTop ? '#d97706' : '#854d27'}
              stroke={isTop ? '#fde68a' : '#3d2210'}
              strokeWidth="1.2"
            />
            <circle
              cx="60"
              cy="7.5"
              r={isTop ? 4.4 : 3.4}
              fill={isTop ? '#fbbf24' : '#b47438'}
              stroke="#3b200e"
              strokeWidth="1.2"
            />
          </g>
        );
      })}
      {/* Outer carved oak wheel rim */}
      <circle cx="60" cy="60" r="37" fill="none" stroke="#3b200e" strokeWidth="11" />
      <circle cx="60" cy="60" r="37" fill="none" stroke="#78421f" strokeWidth="8.2" />
      <circle cx="60" cy="60" r="37" fill="none" stroke="#d4a056" strokeWidth="1.4" strokeDasharray="6 10" />
      {/* Brass hub ring */}
      <circle cx="60" cy="60" r="13.5" fill="#522c14" stroke="#f59e0b" strokeWidth="2.8" />
      <circle cx="60" cy="60" r="5.5" fill="#fbbf24" stroke="#451a03" strokeWidth="1.5" />
    </svg>
  );
};
