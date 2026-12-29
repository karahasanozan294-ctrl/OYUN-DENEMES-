import React, { useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ArrowUpCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Flame,
  Hammer,
  Palette,
  Shield,
  Ship,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { getShipAbility } from '../game/crewData';
import {
  ALLIED_FLEET_CATALOG,
  AlliedShipSpec,
  FleetOrderMode,
  MAX_ALLIED_FLEET,
} from '../game/fleetQuestData';
import {
  FIGUREHEAD_STYLES,
  FigureheadId,
  HULL_STYLES,
  HullStyleId,
  SAIL_COLORS,
  SAIL_EMBLEMS,
  SailColorId,
  SailEmblemId,
} from '../game/customizationData';
import {
  SHIPS_CATALOG,
  ShipSpec,
  UPGRADE_DEFS,
  UpgradeKey,
  computeShipStats,
  getShipById,
  getUpgradeCost,
} from '../game/shipsData';
import { PlayerProgress, getShipCustomization, getShipUpgrades, isDevBuild } from '../game/storage';

export type CosmeticCategory = 'hullStyle' | 'sailColor' | 'sailEmblem' | 'figurehead';
export type ShipyardFocusAngle = 'overview' | 'prow' | 'sails';

interface ShipyardModalProps {
  progress: PlayerProgress;
  hudHp: number;
  hudMaxHp: number;
  onClose: () => void;
  onSelectShip: (shipId: string) => void;
  onBuyShip: (ship: ShipSpec) => void;
  onUpgradeShip: (shipId: string, key: UpgradeKey) => void;
  onRepairShip: () => void;
  onSelectOrBuyCosmetic: (
    category: CosmeticCategory,
    id: HullStyleId | SailColorId | SailEmblemId | FigureheadId,
    cost: number
  ) => void;
  onOrbitCamera: (deltaYaw: number, deltaPitch: number) => void;
  onZoomCamera: (delta: number) => void;
  onFocusCamera: (focus: ShipyardFocusAngle) => void;
  onBuyAlliedShip?: (ally: AlliedShipSpec) => void;
  onSetFleetOrder?: (order: FleetOrderMode) => void;
}

const EmblemIcon: React.FC<{ id: SailEmblemId; className?: string }> = ({ id, className = 'h-6 w-6' }) => {
  if (id === 'skull') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M9 10h.01M15 10h.01" strokeWidth="2.5" />
        <path d="M12 2a7 7 0 0 0-7 7c0 2.6 1.2 4.6 3 5.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3c1.8-1.1 3-3.1 3-5.7a7 7 0 0 0-7-7Z" />
        <path d="m4 22 16-3M20 22 4 19" strokeWidth="1.6" />
      </svg>
    );
  }
  if (id === 'kraken') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        <path d="M12 3c-3.3 0-5.5 2.4-5.5 5.4 0 2 1 3.7 2.5 4.6h6c1.5-.9 2.5-2.6 2.5-4.6C17.5 5.4 15.3 3 12 3Z" />
        <path d="M9.5 13c-1.5 2-3.5 3.5-5.5 3M14.5 13c1.5 2 3.5 3.5 5.5 3M10.5 13c-.5 3.2-2.2 5.6-4 7.5M13.5 13c.5 3.2 2.2 5.6 4 7.5M12 13v8" />
        <circle cx="10" cy="8.5" r="0.7" fill="currentColor" />
        <circle cx="14" cy="8.5" r="0.7" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'compass') {
    return <Compass className={className} aria-hidden="true" />;
  }
  if (id === 'crown') {
    return <Crown className={className} aria-hidden="true" />;
  }
  return <Anchor className={className} aria-hidden="true" />;
};

function getUpgradePreview(
  key: UpgradeKey,
  currentLvl: number,
  spec: ShipSpec,
  upgrades: PlayerProgress['upgrades'][string]
): string {
  const curStats = computeShipStats(spec, upgrades);
  if (currentLvl >= 5) {
    if (key === 'hull') return `${curStats.maxHp} Can`;
    if (key === 'broadside') {
      const haste = Math.min(25, (currentLvl - 1) * 4);
      return `${curStats.broadsideDmg} Hasar · -%${haste} Salvo`;
    }
    if (key === 'heavy') {
      return `${curStats.heavyDmg} Hasar · ${curStats.heavyMaxAmmo} Gülle · ${curStats.heavyBurnDuration}s Yanma`;
    }
    if (key === 'mortar') return `${curStats.mortarDmg} Hasar`;
    return `${Math.round(curStats.maxSpeed * 0.65)} Knot`;
  }
  const nextStats = computeShipStats(spec, { ...upgrades, [key]: currentLvl + 1 });
  if (key === 'hull') return `${curStats.maxHp} → ${nextStats.maxHp}`;
  if (key === 'broadside') {
    const nextHaste = Math.min(25, currentLvl * 4);
    return `${curStats.broadsideDmg} → ${nextStats.broadsideDmg} (Salvo -%${nextHaste})`;
  }
  if (key === 'heavy') {
    return `${curStats.heavyDmg}→${nextStats.heavyDmg} · ${curStats.heavyMaxAmmo}→${nextStats.heavyMaxAmmo} Gülle · ${curStats.heavyBurnDuration}→${nextStats.heavyBurnDuration}s Yanma`;
  }
  if (key === 'mortar') return `${curStats.mortarDmg} → ${nextStats.mortarDmg}`;
  return `${Math.round(curStats.maxSpeed * 0.65)} → ${Math.round(nextStats.maxSpeed * 0.65)} Knot`;
}

export const ShipyardModal: React.FC<ShipyardModalProps> = ({
  progress,
  hudHp,
  hudMaxHp,
  onClose,
  onSelectShip,
  onBuyShip,
  onUpgradeShip,
  onRepairShip,
  onSelectOrBuyCosmetic,
  onOrbitCamera,
  onZoomCamera,
  onFocusCamera,
  onBuyAlliedShip,
  onSetFleetOrder,
}) => {
  const [tab, setTab] = useState<'cosmetics' | 'upgrades' | 'fleet'>('cosmetics');
  const [fleetFilter, setFleetFilter] = useState<'all' | 'standard' | 'legendary'>('all');
  const [focusAngle, setFocusAngle] = useState<ShipyardFocusAngle>('overview');
  const [collapsed, setCollapsed] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);

  const devFreeShips = isDevBuild();
  const activeShip = getShipById(progress.selectedShipId);
  const activeUpgrades = getShipUpgrades(progress, activeShip.id);
  const activeCustom = getShipCustomization(progress, activeShip.id);
  const activeStats = useMemo(
    () => computeShipStats(activeShip, activeUpgrades),
    [activeShip, activeUpgrades]
  );
  const shipAbility = useMemo(() => getShipAbility(activeShip.id), [activeShip.id]);
  const hpPct = Math.max(0, Math.min(100, Math.round((hudHp / Math.max(1, hudMaxHp)) * 100)));
  const needsRepair = hudHp < hudMaxHp - 1;

  const filteredShips = useMemo(
    () =>
      SHIPS_CATALOG.filter((s) => {
        if (fleetFilter === 'standard') return !s.isLegendary;
        if (fleetFilter === 'legendary') return s.isLegendary;
        return true;
      }),
    [fleetFilter]
  );

  const handleFocus = (angle: ShipyardFocusAngle) => {
    setFocusAngle(angle);
    onFocusCamera(angle);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDistRef.current !== null) {
        const delta = (pinchDistRef.current - dist) * 0.085;
        if (Math.abs(delta) > 0.02) onZoomCamera(delta);
      }
      pinchDistRef.current = dist;
    } else if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      if (!hasDragged) setHasDragged(true);
      onOrbitCamera(-dx * 0.0085, dy * 0.006);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchDistRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    onZoomCamera(e.deltaY * 0.022);
  };

  return (
    <div className="fixed inset-0 z-40 select-none overflow-hidden text-slate-100">
      {/* Transparent 3D Showcase Orbit Layer (drag left/right to spin ship, pinch/wheel to zoom) */}
      <div
        className="absolute inset-0 cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        aria-label="Gemiyi döndürmek için sürükle"
      />

      {/* Compact Single-Row Top Bar */}
      <header
        className="shipyard-header pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col gap-1 px-2.5 pt-2 sm:px-5 sm:pt-3"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <div className="shipyard-topbar pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-[#07101a]/88 px-2.5 py-1.5 shadow-xl">
          <div className="flex min-w-0 items-center gap-2">
            <Anchor className="h-4 w-4 shrink-0 text-amber-400 sm:h-5 sm:w-5" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate font-display text-xs font-bold tracking-wide text-amber-100 sm:text-base">
                  {activeShip.name}
                </h2>
                {activeShip.isLegendary && <Crown className="h-3 w-3 shrink-0 text-amber-400 sm:h-3.5 sm:w-3.5" />}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-300 font-mono-num sm:text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-300 whitespace-nowrap">
                  <Coins className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  {progress.gold.toLocaleString('tr-TR')} Altın
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="whitespace-nowrap">{hpPct}% Gövde</span>
              </div>
            </div>
          </div>

          {/* Inline Camera Angle Buttons (Desktop & Landscape Mobile) */}
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-700/70 bg-[#0b1826]/90 p-0.5 shrink-0">
            {([
              ['overview', 'Genel'],
              ['prow', 'Pruva'],
              ['sails', 'Yelken'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleFocus(id)}
                className={`min-h-[28px] rounded-md px-2 text-[10.5px] font-semibold transition-colors whitespace-nowrap sm:min-h-[32px] sm:px-3 sm:text-xs ${
                  focusAngle === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500 px-2.5 text-[11px] font-bold text-slate-950 shadow-sm hover:bg-amber-400 transition-colors whitespace-nowrap sm:min-h-[40px] sm:px-3.5 sm:text-sm"
          >
            <span className="hidden sm:inline">Denize Açıl</span>
            <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        </div>

        {!hasDragged && (
          <div className="hidden justify-center sm:flex">
            <span className="text-[10.5px] font-medium tracking-wide text-slate-200/75 drop-shadow">
              Döndürmek için sürükle · Yakınlaştır
            </span>
          </div>
        )}
      </header>

      {/* Bottom Translucent Nautical Customization Drawer */}
      <section
        className="fixed inset-x-0 bottom-0 z-50 flex flex-col border-t border-amber-500/35 bg-[#07101a]/90 shadow-2xl"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Compact Tab Strip + Inline Fleet Filter + Collapse Handle */}
        <div className="shipyard-tabbar flex items-center justify-between gap-1.5 border-b border-slate-800/90 px-2.5 py-1 sm:px-4 sm:py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto custom-scroll">
            <button
              type="button"
              onClick={() => {
                setTab('cosmetics');
                setCollapsed(false);
              }}
              className={`shipyard-tab-btn flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors sm:min-h-[38px] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                tab === 'cosmetics' && !collapsed
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <Palette className="h-3.5 w-3.5 shrink-0" />
              Görünüm
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('upgrades');
                setCollapsed(false);
              }}
              className={`shipyard-tab-btn flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors sm:min-h-[38px] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                tab === 'upgrades' && !collapsed
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <Hammer className="h-3.5 w-3.5 shrink-0" />
              Yükseltme
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('fleet');
                setCollapsed(false);
              }}
              className={`shipyard-tab-btn flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap transition-colors sm:min-h-[38px] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                tab === 'fleet' && !collapsed
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <Ship className="h-3.5 w-3.5 shrink-0" />
              Filo
            </button>

            {tab === 'fleet' && !collapsed && (
              <>
                <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-slate-700/80" />
                {([
                  ['all', 'Tümü'],
                  ['standard', 'Savaş'],
                  ['legendary', 'Efsanevi'],
                ] as const).map(([fId, label]) => (
                  <button
                    key={fId}
                    type="button"
                    onClick={() => setFleetFilter(fId)}
                    className={`shipyard-filter-btn min-h-[28px] shrink-0 rounded-md px-2 text-[10.5px] font-bold whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-2.5 sm:text-xs ${
                      fleetFilter === fId
                        ? 'border border-amber-400/70 bg-amber-500/25 text-amber-200'
                        : 'border border-slate-700/70 bg-[#0d1c2d] text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="shipyard-tab-btn flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0d1c2d]/90 text-slate-200 hover:border-amber-500/40 hover:text-amber-200 transition-colors sm:min-h-[36px] sm:min-w-[36px]"
            aria-label={collapsed ? 'Paneli aç' : 'Paneli küçült'}
          >
            {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        {!collapsed && (
          <div className="shipyard-body max-h-[48dvh] overflow-y-auto px-2 py-2 custom-scroll sm:max-h-[40dvh] sm:px-5 sm:py-2.5">
            {tab === 'cosmetics' && (
              <div className="space-y-3.5">
                {/* Hull Style */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <h3 className="text-xs font-bold tracking-wider text-amber-300/95 uppercase">
                      Gövde Kaplaması
                    </h3>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-2 px-[20px] touch-pan-x custom-scroll">
                    {HULL_STYLES.map((style) => {
                      const isLegendaryLocked = Boolean(style.lockedByLegendary) && !progress.ownedCosmetics.hullStyles.includes(style.id);
                      const owned =
                        !isLegendaryLocked &&
                        (style.cost === 0 || progress.ownedCosmetics.hullStyles.includes(style.id));
                      const selected = activeCustom.hullStyle === style.id;
                      const affordable = !isLegendaryLocked && (owned || progress.gold >= style.cost);
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => {
                            if (isLegendaryLocked) return;
                            onSelectOrBuyCosmetic('hullStyle', style.id, style.cost);
                          }}
                          disabled={isLegendaryLocked || (!selected && !affordable)}
                          className={`flex min-h-[52px] min-w-[152px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                            selected
                              ? 'border-amber-400 bg-amber-950/35'
                              : isLegendaryLocked
                              ? 'border-rose-900/60 bg-[#140c10]/70 opacity-70 cursor-not-allowed'
                              : affordable
                              ? 'border-slate-700/80 bg-[#0d1c2d]/90 hover:border-amber-500/50'
                              : 'border-slate-800 bg-[#0a1522]/60 opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex h-7 w-7 shrink-0 overflow-hidden rounded-md border border-slate-600/80">
                            <span className="h-full w-2/3" style={{ backgroundColor: style.swatchPrimary }} />
                            <span className="h-full w-1/3" style={{ backgroundColor: style.swatchStripe }} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-slate-100">{style.label}</div>
                            <div className="mt-0.5 text-[11px] font-semibold font-mono-num">
                              {selected ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                  <Check className="h-3 w-3" /> Seçili
                                </span>
                              ) : isLegendaryLocked ? (
                                <span className="text-rose-300 truncate block text-[10px]">
                                  ☠ {style.lockedByLegendary}
                                </span>
                              ) : owned ? (
                                <span className="text-slate-300">Uygula</span>
                              ) : (
                                <span className="text-amber-300">{style.cost} Altın</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sail Color */}
                <div>
                  <h3 className="mb-1.5 text-xs font-bold tracking-wider text-amber-300/95 uppercase px-[20px]">
                    Yelken Rengi
                  </h3>
                  <div className="flex gap-2 overflow-x-auto pb-2 px-[20px] touch-pan-x custom-scroll">
                    {SAIL_COLORS.map((sail) => {
                      const isLegendaryLocked = Boolean(sail.lockedByLegendary) && !progress.ownedCosmetics.sailColors.includes(sail.id);
                      const owned =
                        !isLegendaryLocked &&
                        (sail.cost === 0 || progress.ownedCosmetics.sailColors.includes(sail.id));
                      const selected = activeCustom.sailColor === sail.id;
                      const affordable = !isLegendaryLocked && (owned || progress.gold >= sail.cost);
                      return (
                        <button
                          key={sail.id}
                          type="button"
                          onClick={() => {
                            if (isLegendaryLocked) return;
                            onSelectOrBuyCosmetic('sailColor', sail.id, sail.cost);
                            if (focusAngle === 'prow') handleFocus('sails');
                          }}
                          disabled={isLegendaryLocked || (!selected && !affordable)}
                          className={`flex min-h-[48px] min-w-[138px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                            selected
                              ? 'border-amber-400 bg-amber-950/35'
                              : isLegendaryLocked
                              ? 'border-rose-900/60 bg-[#140c10]/70 opacity-70 cursor-not-allowed'
                              : affordable
                              ? 'border-slate-700/80 bg-[#0d1c2d]/90 hover:border-amber-500/50'
                              : 'border-slate-800 bg-[#0a1522]/60 opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <span
                            className="h-6 w-6 shrink-0 rounded-md border border-slate-500/80"
                            style={{ backgroundColor: sail.swatchHex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-slate-100">{sail.label}</div>
                            <div className="mt-0.5 text-[11px] font-semibold font-mono-num">
                              {selected ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                  <Check className="h-3 w-3" /> Seçili
                                </span>
                              ) : isLegendaryLocked ? (
                                <span className="text-rose-300 truncate block text-[10px]">
                                  ☠ {sail.lockedByLegendary}
                                </span>
                              ) : owned ? (
                                <span className="text-slate-300">Uygula</span>
                              ) : (
                                <span className="text-amber-300">{sail.cost} Altın</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sail Emblem */}
                <div>
                  <h3 className="mb-1.5 text-xs font-bold tracking-wider text-amber-300/95 uppercase px-[20px]">
                    Korsan Arması
                  </h3>
                  <div className="flex gap-2 overflow-x-auto pb-2 px-[20px] touch-pan-x custom-scroll">
                    {SAIL_EMBLEMS.map((emb) => {
                      const owned = emb.cost === 0 || progress.ownedCosmetics.sailEmblems.includes(emb.id);
                      const selected = activeCustom.sailEmblem === emb.id;
                      const affordable = owned || progress.gold >= emb.cost;
                      return (
                        <button
                          key={emb.id}
                          type="button"
                          onClick={() => {
                            onSelectOrBuyCosmetic('sailEmblem', emb.id, emb.cost);
                            if (focusAngle === 'prow') handleFocus('sails');
                          }}
                          disabled={!selected && !affordable}
                          className={`flex min-h-[52px] min-w-[130px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                            selected
                              ? 'border-amber-400 bg-amber-950/35'
                              : affordable
                              ? 'border-slate-700/80 bg-[#0d1c2d]/90 hover:border-amber-500/50'
                              : 'border-slate-800 bg-[#0a1522]/60 opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${selected ? 'border-amber-400/60 bg-amber-500/20 text-amber-300' : 'border-slate-700 bg-slate-900/70 text-slate-200'}`}>
                            <EmblemIcon id={emb.id} className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-slate-100">{emb.label}</div>
                            <div className="mt-0.5 text-[11px] font-semibold font-mono-num">
                              {selected ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                  <Check className="h-3 w-3" /> Seçili
                                </span>
                              ) : owned ? (
                                <span className="text-slate-300">Uygula</span>
                              ) : (
                                <span className="text-amber-300">{emb.cost} Altın</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Prow Figurehead */}
                <div>
                  <h3 className="mb-1.5 text-xs font-bold tracking-wider text-amber-300/95 uppercase px-[20px]">
                    Gemi Baş Heykeli
                  </h3>
                  <div className="flex gap-2 overflow-x-auto pb-2 px-[20px] touch-pan-x custom-scroll">
                    {FIGUREHEAD_STYLES.map((fig) => {
                      const owned = fig.cost === 0 || progress.ownedCosmetics.figureheads.includes(fig.id);
                      const selected = activeCustom.figurehead === fig.id;
                      const affordable = owned || progress.gold >= fig.cost;
                      return (
                        <button
                          key={fig.id}
                          type="button"
                          onClick={() => {
                            onSelectOrBuyCosmetic('figurehead', fig.id, fig.cost);
                            if (focusAngle !== 'prow') handleFocus('prow');
                          }}
                          disabled={!selected && !affordable}
                          className={`flex min-h-[52px] min-w-[144px] shrink-0 flex-col justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                            selected
                              ? 'border-amber-400 bg-amber-950/35'
                              : affordable
                              ? 'border-slate-700/80 bg-[#0d1c2d]/90 hover:border-amber-500/50'
                              : 'border-slate-800 bg-[#0a1522]/60 opacity-55 cursor-not-allowed'
                          }`}
                        >
                          <div className="truncate text-xs font-bold text-slate-100">{fig.label}</div>
                          <div className="truncate text-[10px] text-slate-400">{fig.subtitle}</div>
                          <div className="mt-0.5 text-[11px] font-semibold font-mono-num">
                            {selected ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <Check className="h-3 w-3" /> Seçili
                              </span>
                            ) : owned ? (
                              <span className="text-slate-300">Uygula</span>
                            ) : (
                              <span className="text-amber-300">{fig.cost} Altın</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="space-y-3">
                {/* Repair & Live Stats Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-500/30 bg-[#0b1f1c]/85 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-slate-200">
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                        <Shield className="h-3.5 w-3.5" />
                        {hudHp} / {hudMaxHp} ({hpPct}%)
                      </span>
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <Wind className="h-3.5 w-3.5" />
                        {Math.round(activeStats.maxSpeed * 0.65)} Knot
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Flame className="h-3.5 w-3.5" />
                        {activeStats.broadsideDmg} Borda
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      Onarım yanık izlerini, duman/alevleri, yelken yırtıklarını ve kırık direği temizler.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onRepairShip}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-lg px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                      needsRepair
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'border border-emerald-500/35 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/60'
                    }`}
                  >
                    <Wrench className="h-4 w-4" />
                    {needsRepair ? 'Tam Onar (Ücretsiz)' : 'Gemi Sağlam'}
                  </button>
                </div>

                {/* Upgrade Tiers Grid */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {UPGRADE_DEFS.map((u) => {
                    const lvl = activeUpgrades[u.key];
                    const isMax = lvl >= 5;
                    const cost = getUpgradeCost(u.key, lvl);
                    const canAfford = !isMax && progress.gold >= cost;
                    const statPreview = getUpgradePreview(u.key, lvl, activeShip, activeUpgrades);

                    return (
                      <div
                        key={u.key}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-700/80 bg-[#0d1c2d]/90 p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white sm:text-sm">{u.label}</span>
                            <span className="font-mono-num text-xs font-bold text-amber-400">
                              Sv. {lvl}/5
                            </span>
                          </div>
                          <div className="mt-1 font-mono-num text-[11px] font-semibold text-emerald-300">
                            {statPreview}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{u.desc}</p>
                          <div className="mt-2 flex gap-1">
                            {[1, 2, 3, 4, 5].map((step) => (
                              <div
                                key={step}
                                className={`h-1.5 flex-1 rounded-full ${
                                  step <= lvl ? 'bg-amber-400' : 'bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onUpgradeShip(activeShip.id, u.key)}
                          disabled={!canAfford}
                          className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                            isMax
                              ? 'border border-emerald-500/35 bg-emerald-950/60 text-emerald-300'
                              : canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <ArrowUpCircle className="h-4 w-4" />
                          {isMax ? 'Maksimum Seviye' : `Yükselt · ${cost} Altın`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Ship Active Ability Note */}
                <div className="rounded-xl border border-amber-500/25 bg-[#0d1c2d]/85 px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-300">
                    <span className="inline-flex items-center gap-1.5">
                      {shipAbility.icon === 'wind' ? (
                        <Wind className="h-4 w-4 shrink-0 text-sky-300" />
                      ) : shipAbility.icon === 'flame' ? (
                        <Flame className="h-4 w-4 shrink-0 text-amber-300" />
                      ) : shipAbility.icon === 'barrage' ? (
                        <Crosshair className="h-4 w-4 shrink-0 text-rose-300" />
                      ) : shipAbility.icon === 'shield' ? (
                        <Shield className="h-4 w-4 shrink-0 text-emerald-300" />
                      ) : (
                        <Zap className="h-4 w-4 shrink-0" />
                      )}
                      Gemi Yeteneği (V): {shipAbility.name}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400">
                      {shipAbility.duration}s Etki · {shipAbility.cooldown}s Temel Bekleme
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{shipAbility.summary}</p>
                </div>
              </div>
            )}

            {tab === 'fleet' && (
              <div className="space-y-2">
                <div className="flex gap-2 overflow-x-auto pb-1.5 px-[20px] touch-pan-x custom-scroll">
                  {filteredShips.map((ship) => {
                    const permanentlyOwned = ship.cost === 0 || progress.unlockedShips.includes(ship.id);
                    const unlocked = devFreeShips || permanentlyOwned;
                    const active = progress.selectedShipId === ship.id;
                    const sStats = computeShipStats(ship, getShipUpgrades(progress, ship.id));
                    const canBuy = unlocked || progress.gold >= ship.cost;

                    return (
                      <div
                        key={ship.id}
                        className={`shipyard-ship-card flex w-[196px] shrink-0 flex-col justify-between gap-1.5 rounded-xl border p-2 sm:w-[210px] sm:p-2.5 ${
                          active
                            ? 'border-amber-400 bg-amber-950/30'
                            : 'border-slate-700/80 bg-[#0d1c2d]/90'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1">
                            {ship.isLegendary && <Crown className="h-3 w-3 shrink-0 text-amber-400" />}
                            <span className="truncate font-display text-[11px] font-bold text-white sm:text-xs">
                              {ship.name}
                            </span>
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {ship.className} · {ship.cannonPairsPerSide * 2} Top
                          </div>
                          <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] font-mono-num text-slate-200 sm:text-[10.5px]">
                            <span>Can: {sStats.maxHp}</span>
                            <span>Hız: {Math.round(sStats.maxSpeed * 0.65)}kt</span>
                            <span>Borda: {sStats.broadsideDmg}</span>
                            <span>Havan: {sStats.mortarDmg}</span>
                          </div>
                        </div>

                        {active ? (
                          <div className="shipyard-ship-action flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/60 text-[11px] font-bold text-emerald-300">
                            <Check className="h-3.5 w-3.5" /> Aktif Gemi
                          </div>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => onSelectShip(ship.id)}
                            className="shipyard-ship-action min-h-[32px] w-full rounded-lg bg-amber-500 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                          >
                            Bu Gemiyi Seç
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onBuyShip(ship)}
                            disabled={!canBuy}
                            className={`shipyard-ship-action min-h-[32px] w-full rounded-lg text-[11px] font-bold transition-colors font-mono-num ${
                              canBuy
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            Satın Al · {ship.cost} Altın
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Allied Pirate Fleet Section */}
                {onBuyAlliedShip && (
                  <div className="border-t border-slate-800/80 pt-2.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-[20px]">
                      <div className="text-xs font-bold text-cyan-200 font-display">
                        Müttefik Korsan Filosu ({progress.ownedFleetIds.length}/{MAX_ALLIED_FLEET})
                      </div>
                      {onSetFleetOrder && progress.ownedFleetIds.length > 0 && (
                        <div className="flex items-center gap-1">
                          {([
                            ['follow', 'Takip Et'],
                            ['attack', 'Serbest Saldırı'],
                          ] as const).map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => onSetFleetOrder(mode)}
                              className={`min-h-[34px] rounded-md px-2.5 text-[11px] font-bold transition-colors ${
                                progress.fleetOrder === mode
                                  ? mode === 'attack'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-cyan-500 text-slate-950'
                                  : 'border border-slate-700 bg-[#0d1c2d] text-slate-300 hover:text-white'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2.5 overflow-x-auto pb-2 px-[20px] touch-pan-x custom-scroll">
                      {ALLIED_FLEET_CATALOG.map((ally) => {
                        const owned = progress.ownedFleetIds.includes(ally.id);
                        const fleetFull = progress.ownedFleetIds.length >= MAX_ALLIED_FLEET;
                        const canBuy = !owned && !fleetFull && (devFreeShips || progress.gold >= ally.cost);

                        return (
                          <div
                            key={ally.id}
                            className={`flex w-[210px] shrink-0 flex-col justify-between gap-2 rounded-xl border p-2.5 ${
                              owned
                                ? 'border-cyan-400/70 bg-cyan-950/30'
                                : 'border-slate-700/80 bg-[#0d1c2d]/90'
                            }`}
                          >
                            <div>
                              <div className="truncate font-display text-xs font-bold text-white">
                                {ally.name}
                              </div>
                              <div className="mt-0.5 text-[10.5px] text-cyan-300/90">
                                {ally.roleLabel}
                              </div>
                              <p className="mt-1 text-[10px] leading-snug text-slate-300 line-clamp-2">
                                {ally.desc}
                              </p>
                            </div>
                            {owned ? (
                              <div className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-950/60 text-xs font-bold text-cyan-200">
                                <Check className="h-3.5 w-3.5" /> Filoda Görevli
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onBuyAlliedShip(ally)}
                                disabled={!canBuy}
                                className={`min-h-[36px] w-full rounded-lg text-xs font-bold transition-colors font-mono-num ${
                                  canBuy
                                    ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                {fleetFull
                                  ? 'Filo Dolu (3/3)'
                                  : devFreeShips
                                  ? 'Ücretsiz Kat'
                                  : `Kat · ${ally.cost} Altın`}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
