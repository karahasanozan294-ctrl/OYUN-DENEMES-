import React, { useMemo, useRef, useState } from 'react';
import { Compass, MapPin, Navigation, Snowflake, Flame, Landmark, Mountain, Plus, Minus, RotateCcw, Skull, Sun, X } from 'lucide-react';
import { GameHudSnapshot } from '../game/NavalEngine';
import { LEGENDARY_SHIPS, LegendaryMarkerHud } from '../game/legendaryShips';
import { RegionConfig, RegionIslandSpec, WORLD_REGIONS, WorldRegionId } from '../game/regions';
import { ContinentSpec, IslandBiome } from '../game/worldBuilder';

interface WorldMapModalProps {
  hud: GameHudSnapshot;
  currentRegionId: WorldRegionId;
  onClose: () => void;
  onTravelRegion: (regionId: WorldRegionId) => void;
  onSetWaypoint: (wp: { id: string; name: string; x: number; z: number }) => void;
  onClearWaypoint: () => void;
  onFastTravelFort: (fortId: string) => void;
  onFastTravelLegendary: (legendaryId: string, regionId: WorldRegionId) => void;
}

interface SelectedMapTarget {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  isCapturedFort?: boolean;
  legendaryId?: string;
}

function getBiomeFill(biome: IslandBiome): { fill: string; stroke: string; label: string } {
  switch (biome) {
    case 'ice':
      return { fill: '#dff4ff', stroke: '#38bdf8', label: 'Buzul Adası' };
    case 'city':
      return { fill: '#d6a468', stroke: '#fde68a', label: 'Liman Şehri' };
    case 'fortress':
      return { fill: '#8c867b', stroke: '#fbbf24', label: 'Kale / Hisar' };
    case 'volcanic':
      return { fill: '#4a2b28', stroke: '#fb923c', label: 'Volkanik Ada' };
    case 'mesa':
      return { fill: '#b8633d', stroke: '#fdba74', label: 'Kanyon Adası' };
    case 'ruins':
      return { fill: '#6c7559', stroke: '#6ee7b7', label: 'Antik Tapınak' };
    case 'lagoon':
      return { fill: '#5ea878', stroke: '#99f6e4', label: 'Lagün / Atol' };
    default:
      return { fill: '#357a49', stroke: '#86efac', label: 'Tropikal Ada' };
  }
}

function getRegionIcon(id: WorldRegionId): React.FC<{ className?: string }> {
  switch (id) {
    case 'arctic':
      return Snowflake;
    case 'volcanic':
      return Flame;
    case 'mesa':
      return Mountain;
    case 'ruins':
      return Landmark;
    default:
      return Sun;
  }
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  currentRegionId,
  onClose,
  onTravelRegion,
  onSetWaypoint,
  onClearWaypoint,
  onFastTravelFort,
  onFastTravelLegendary,
}) => {
  const [selectedId, setSelectedId] = useState<WorldRegionId>(currentRegionId);
  const [focusedIsland, setFocusedIsland] = useState<RegionIslandSpec | null>(null);
  const [focusedContinent, setFocusedContinent] = useState<ContinentSpec | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<SelectedMapTarget | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanZ: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanZ: 0,
    moved: false,
  });

  const exploredSet = useMemo(() => new Set(hud.exploredCells || ['0_0']), [hud.exploredCells]);

  const fogCells = useMemo(() => {
    const cells: { cx: number; cz: number; key: string }[] = [];
    for (let cx = -10; cx <= 9; cx++) {
      for (let cz = -10; cz <= 9; cz++) {
        const key = `${cx}_${cz}`;
        if (!exploredSet.has(key)) {
          cells.push({ cx, cz, key });
        }
      }
    }
    return cells;
  }, [exploredSet]);

  const selectedRegion: RegionConfig = useMemo(
    () => WORLD_REGIONS.find((r) => r.id === selectedId) || WORLD_REGIONS[0],
    [selectedId]
  );

  const isHere = selectedRegion.id === currentRegionId;
  const RegionIcon = getRegionIcon(selectedRegion.id);

  // Merge live streamed islands when looking at the player's current region
  const chartIslands = useMemo(() => {
    if (!isHere) {
      return selectedRegion.homeIslands;
    }
    const base = selectedRegion.homeIslands;
    const extras: RegionIslandSpec[] = [];
    for (let i = 0; i < hud.islands.length; i++) {
      const isl = hud.islands[i];
      if (isl.kind === 'continent' || isl.kind === 'continent_lobe') continue;
      if (base.some((b) => Math.hypot(b.x - isl.x, b.z - isl.z) < 20)) continue;
      extras.push({
        name: isl.name,
        x: isl.x,
        z: isl.z,
        radius: isl.radius,
        peak: 20,
        hasFort: false,
        hasDock: Boolean(isl.hasDock ?? isl.hasCity),
        citySize: isl.hasCity ? 'village' : 'none',
        biome: isl.biome || 'tropical',
        seed: i,
      });
    }
    return [...base, ...extras];
  }, [isHere, selectedRegion, hud.islands]);

  const chartContinents: ContinentSpec[] = selectedRegion.continents || [];

  // Always show all 4 legendary encounters (El Impoluto, La Dama Negra, HMS Prince, HMS Fearless & Royal Sovereign)
  const mapLegendaries: LegendaryMarkerHud[] = useMemo(() => {
    return LEGENDARY_SHIPS.map((def) => {
      const live = isHere ? hud.legendaryMarkers?.find((m) => m.id === def.id) : undefined;
      return {
        id: def.id,
        name: def.name,
        archetype: def.archetype,
        cornerLabel: def.cornerLabel,
        x: live ? live.x : def.cornerX,
        z: live ? live.z : def.cornerZ,
        defeated: live ? live.defeated : false,
        active: live ? live.active : true,
        hpRatio: live ? live.hpRatio : 1,
        respawnLeftSec: live?.respawnLeftSec,
      };
    });
  }, [isHere, hud.legendaryMarkers]);
  const mapCenterX = 0;
  const mapCenterZ = 0;
  const viewHalf = 10000;
  const effHalf = viewHalf / zoom;
  const invScale = 1 / Math.pow(zoom, 0.55);
  const viewCenterX = mapCenterX + pan.x;
  const viewCenterZ = mapCenterZ + pan.z;

  const clampPan = (px: number, pz: number): { x: number; z: number } => ({
    x: Math.max(-9200, Math.min(9200, px)),
    z: Math.max(-9200, Math.min(9200, pz)),
  });

  const handleZoomBy = (factor: number) => {
    setZoom((z) => Math.max(0.85, Math.min(16, Number((z * factor).toFixed(2)))));
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, z: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanZ: pan.z,
      moved: false,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true;
    }
    if (!d.moved) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scale = (effHalf * 2) / Math.max(1, Math.min(rect.width, rect.height));
    setPan(clampPan(d.startPanX - dx * scale, d.startPanZ - dy * scale));
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const wasMoved = d.moved;
    d.active = false;
    setIsDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    // Quick tap/click on empty sea drops a custom waypoint marker
    if (!wasMoved && isHere && svgRef.current && e.target === svgRef.current) {
      const svg = svgRef.current;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const pt = svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const w = pt.matrixTransform(ctm.inverse());
        const wx = Math.round(w.x);
        const wz = Math.round(w.y);
        setFocusedIsland(null);
        setFocusedContinent(null);
        setSelectedTarget({
          id: `custom_${wx}_${wz}`,
          name: 'Özel Rota Noktası',
          subtitle: `Açık Deniz (${wx}, ${wz})`,
          x: wx,
          z: wz,
        });
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
    handleZoomBy(factor);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090604]/88 p-2.5 sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-amber-600/55 bg-[#1b120b] text-amber-50 shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-amber-500/30 bg-[#23170d] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-amber-200">
                Korsan Parşömeni · Açık Dünya Haritası
              </h2>
              <p className="text-[11px] sm:text-xs text-amber-200/70">
                Keşfedilmemiş sular sisli görünür — ikonlara dokunarak rota çiz veya dost kaleye hızlı seyahat et
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-[#140d07] text-amber-200 hover:bg-[#2a1c10] hover:text-white"
            aria-label="Haritayı Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-[310px_1fr] overflow-y-auto lg:overflow-hidden">
          {/* Left: Region Cards with mini preview maps */}
          <aside className="border-b lg:border-b-0 lg:border-r border-slate-800 p-3 sm:p-4 space-y-2 lg:overflow-y-auto">
            {WORLD_REGIONS.map((region) => {
              const Icon = getRegionIcon(region.id);
              const active = region.id === selectedId;
              const current = region.id === currentRegionId;
              return (
                <button
                  key={region.id}
                  onClick={() => {
                    setSelectedId(region.id);
                    setFocusedIsland(null);
                    setFocusedContinent(null);
                    setSelectedTarget(null);
                    setZoom(1);
                    setPan({ x: 0, z: 0 });
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                    active
                      ? 'border-amber-400/80 bg-slate-800/85'
                      : 'border-slate-800 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-800/50'
                  }`}
                >
                  {/* Distinct miniature island & continent silhouette map per region */}
                  <div
                    className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-700/80"
                    style={{ backgroundColor: region.mapBgHex }}
                  >
                    <svg viewBox="-10000 -10000 20000 20000" className="h-full w-full">
                      <circle cx="0" cy="0" r="3050" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="180" />
                      {(region.continents || []).map((cont) => {
                        const cStyle = getBiomeFill(cont.biome);
                        const deg = (cont.rot * 180) / Math.PI;
                        return (
                          <g
                            key={cont.name}
                            transform={`translate(${cont.x}, ${cont.z}) rotate(${deg})`}
                          >
                            {cont.lobes.map((lobe, idx) => (
                              <ellipse
                                key={idx}
                                cx={lobe.ox}
                                cy={lobe.oz}
                                rx={lobe.rx}
                                ry={lobe.rz}
                                fill={cStyle.fill}
                                stroke={cStyle.stroke}
                                strokeWidth="120"
                              />
                            ))}
                          </g>
                        );
                      })}
                      {region.homeIslands.map((isl) => (
                        <circle
                          key={isl.name}
                          cx={isl.x}
                          cy={isl.z}
                          r={Math.max(280, isl.radius * 3.5)}
                          fill={getBiomeFill(isl.biome).fill}
                          stroke={getBiomeFill(isl.biome).stroke}
                          strokeWidth="110"
                        />
                      ))}
                    </svg>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span className="font-display text-sm font-bold text-slate-100 truncate">
                        {region.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                      {region.subtitle}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-950"
                        style={{ backgroundColor: region.accentHex }}
                      >
                        {region.badge}
                      </span>
                      {current && (
                        <span className="text-[10px] font-semibold text-emerald-300">
                          • Buradasın
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Right: Large Interactive Region Chart + Travel Action */}
          <section className="flex flex-col p-3 sm:p-5 gap-3 lg:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <RegionIcon className="h-5 w-5 shrink-0 text-amber-300" />
                <div className="min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-bold text-amber-100">
                    {selectedRegion.name}
                  </h3>
                  <p className="text-xs text-slate-300 max-w-xl">
                    {selectedRegion.description}
                  </p>
                </div>
              </div>

              <button
                disabled={isHere}
                onClick={() => {
                  onTravelRegion(selectedRegion.id);
                  onClose();
                }}
                className={`flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                  isHere
                    ? 'border border-emerald-500/40 bg-emerald-950/50 text-emerald-300 cursor-default'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                }`}
              >
                <Navigation className="h-4 w-4" />
                <span>{isHere ? 'Şu An Bu Bölgedesin' : `${selectedRegion.name} Bölgesine Git`}</span>
              </button>
            </div>

            {/* Always-Accessible Legendary Ships Quick-Select Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              {mapLegendaries.map((leg) => {
                const isSel = selectedTarget?.legendaryId === leg.id;
                return (
                  <button
                    key={leg.id}
                    type="button"
                    onClick={() => {
                      setFocusedIsland(null);
                      setFocusedContinent(null);
                      setPan(clampPan(leg.x * 0.55, leg.z * 0.55));
                      setZoom((z) => Math.max(z, 1.35));
                      setSelectedTarget({
                        id: `leg_${leg.id}`,
                        name: leg.name,
                        subtitle:
                          leg.defeated && leg.respawnLeftSec !== undefined
                            ? `Efsanevi Gemi · ${leg.respawnLeftSec}s sonra doğar (Hızlı Seyahat ile hemen çağır)`
                            : `Efsanevi Gemi · ${leg.cornerLabel}`,
                        x: leg.x,
                        z: leg.z,
                        legendaryId: leg.id,
                      });
                    }}
                    className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      isSel
                        ? 'border-amber-300 bg-rose-900/90 text-amber-100'
                        : 'border-rose-500/45 bg-[#2a1215]/85 text-amber-200 hover:border-amber-400/70 hover:bg-rose-950'
                    }`}
                  >
                    <Skull className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate">{leg.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Interactive SVG Nautical Parchment Chart (Pan + Zoom + Waypoint) */}
            <div
              onWheel={handleWheel}
              className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden rounded-xl border-2 border-amber-500/45 shadow-inner"
              style={{
                background:
                  'radial-gradient(circle at 50% 48%, #4d371e 0%, #332312 60%, #1e140a 100%)',
              }}
            >
              {/* Zoom & Recenter Toolbar */}
              <div className="pointer-events-auto absolute top-2 right-2 z-10 flex items-center gap-1 rounded-lg border border-amber-500/45 bg-[#140d07]/90 p-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => handleZoomBy(1.35)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-amber-200 hover:bg-amber-900/60"
                  title="Yakınlaştır"
                  aria-label="Yakınlaştır"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <span className="min-w-[34px] text-center font-mono-num text-[10px] font-bold text-amber-300">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => handleZoomBy(1 / 1.35)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-amber-200 hover:bg-amber-900/60"
                  title="Uzaklaştır"
                  aria-label="Uzaklaştır"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-amber-200 hover:bg-amber-900/60"
                  title="Görünümü Sıfırla"
                  aria-label="Görünümü Sıfırla"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              <svg
                ref={svgRef}
                viewBox={`${viewCenterX - effHalf} ${viewCenterZ - effHalf} ${effHalf * 2} ${effHalf * 2}`}
                className={`h-full w-full select-none touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                preserveAspectRatio="xMidYMid meet"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                {/* Non-interactive parchment backdrop markings */}
                <g pointerEvents="none">
                  {/* Latitude / Longitude aged ink grid lines across 20,000m */}
                  {[-8000, -6000, -4000, -2000, 0, 2000, 4000, 6000, 8000].map((v) => (
                    <g key={`grid_${v}`}>
                      <line
                        x1={mapCenterX - viewHalf}
                        y1={mapCenterZ + v}
                        x2={mapCenterX + viewHalf}
                        y2={mapCenterZ + v}
                        stroke="rgba(217,164,65,0.16)"
                        strokeWidth={(v === 0 ? 40 : 18) * invScale}
                        strokeDasharray={v === 0 ? '180 100' : undefined}
                      />
                      <line
                        x1={mapCenterX + v}
                        y1={mapCenterZ - viewHalf}
                        x2={mapCenterX + v}
                        y2={mapCenterZ + viewHalf}
                        stroke="rgba(217,164,65,0.16)"
                        strokeWidth={(v === 0 ? 40 : 18) * invScale}
                        strokeDasharray={v === 0 ? '180 100' : undefined}
                      />
                    </g>
                  ))}
                  {[3000, 6500].map((r) => (
                    <circle
                      key={r}
                      cx={mapCenterX}
                      cy={mapCenterZ}
                      r={r}
                      fill="none"
                      stroke="rgba(217,164,65,0.16)"
                      strokeWidth={24 * invScale}
                      strokeDasharray="150 120"
                    />
                  ))}

                  {/* Cardinal Bearings */}
                  <text x={mapCenterX} y={mapCenterZ - viewHalf + 520} textAnchor="middle" fill="rgba(253,230,138,0.8)" fontSize={420 * invScale} fontWeight="700">N</text>
                  <text x={mapCenterX} y={mapCenterZ + viewHalf - 280} textAnchor="middle" fill="rgba(253,230,138,0.8)" fontSize={420 * invScale} fontWeight="700">S</text>
                  <text x={mapCenterX + viewHalf - 380} y={mapCenterZ + 140} textAnchor="middle" fill="rgba(253,230,138,0.8)" fontSize={420 * invScale} fontWeight="700">E</text>
                  <text x={mapCenterX - viewHalf + 380} y={mapCenterZ + 140} textAnchor="middle" fill="rgba(253,230,138,0.8)" fontSize={420 * invScale} fontWeight="700">W</text>

                  {/* Ornate Corner Compass Rose */}
                  <g transform={`translate(${mapCenterX + viewHalf - 1900}, ${mapCenterZ - viewHalf + 1900}) scale(${12 * invScale})`} opacity="0.72">
                    <circle cx="0" cy="0" r="88" fill="rgba(25,16,8,0.55)" stroke="#d9a441" strokeWidth="3" />
                    <circle cx="0" cy="0" r="64" fill="none" stroke="rgba(217,164,65,0.5)" strokeWidth="1.8" strokeDasharray="6 6" />
                    <polygon points="0,-78 14,-14 78,0 14,14 0,78 -14,14 -78,0 -14,-14" fill="#d9a441" stroke="#2c1c0f" strokeWidth="2.5" />
                    <polygon points="0,-52 9,-9 52,0 9,9 0,52 -9,9 -52,0 -9,-9" fill="#fef08a" />
                    <circle cx="0" cy="0" r="10" fill="#2c1c0f" stroke="#fef08a" strokeWidth="2.5" />
                    <text x="0" y="-94" textAnchor="middle" fill="#fde68a" fontSize="22" fontWeight="800">N</text>
                  </g>
                </g>

                {/* Flanking Continents */}
                {chartContinents.map((cont) => {
                  const style = getBiomeFill(cont.biome);
                  const deg = (cont.rot * 180) / Math.PI;
                  const isFocused = focusedContinent?.name === cont.name;
                  const portWx = cont.x + cont.harborOffsetX;
                  const portWz = cont.z + cont.harborOffsetZ;
                  return (
                    <g
                      key={cont.name}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        setFocusedContinent(cont);
                        setFocusedIsland(null);
                        setSelectedTarget({
                          id: `cont_${cont.name}`,
                          name: cont.cityName || cont.name,
                          subtitle: `${cont.name} · ${getBiomeFill(cont.biome).label}`,
                          x: portWx,
                          z: portWz,
                        });
                      }}
                    >
                      <g transform={`translate(${cont.x}, ${cont.z}) rotate(${deg})`}>
                        {/* Shallow continental shelf */}
                        {cont.lobes.map((lobe, idx) => (
                          <ellipse
                            key={`halo_${idx}`}
                            cx={lobe.ox}
                            cy={lobe.oz}
                            rx={lobe.rx * 1.18}
                            ry={lobe.rz * 1.18}
                            fill="rgba(56,189,248,0.09)"
                          />
                        ))}
                        {/* Continental landmass silhouette */}
                        {cont.lobes.map((lobe, idx) => (
                          <ellipse
                            key={`land_${idx}`}
                            cx={lobe.ox}
                            cy={lobe.oz}
                            rx={lobe.rx}
                            ry={lobe.rz}
                            fill={style.fill}
                            stroke={isFocused ? '#ffffff' : style.stroke}
                            strokeWidth={(isFocused ? 80 : 45) * invScale}
                          />
                        ))}
                      </g>
                      {/* Grand harbor port marker */}
                      <rect
                        x={portWx - 130 * invScale}
                        y={portWz - 130 * invScale}
                        width={260 * invScale}
                        height={260 * invScale}
                        rx={45 * invScale}
                        fill="#fbbf24"
                        stroke="#451a03"
                        strokeWidth={38 * invScale}
                      />
                      <text
                        x={cont.x}
                        y={cont.z - 110 * invScale}
                        textAnchor="middle"
                        fill={isFocused ? '#fef08a' : '#ffffff'}
                        stroke="rgba(4,12,21,0.85)"
                        strokeWidth={70 * invScale}
                        paintOrder="stroke"
                        fontSize={340 * invScale}
                        fontWeight="800"
                      >
                        {cont.name}
                      </text>
                      <text
                        x={portWx}
                        y={portWz + 420 * invScale}
                        textAnchor="middle"
                        fill="#fde68a"
                        stroke="rgba(4,12,21,0.85)"
                        strokeWidth={55 * invScale}
                        paintOrder="stroke"
                        fontSize={240 * invScale}
                        fontWeight="700"
                      >
                        ⚓ {cont.cityName}
                      </text>
                    </g>
                  );
                })}

                {/* Islands of Selected Region */}
                {chartIslands.map((isl) => {
                  const style = getBiomeFill(isl.biome);
                  const isFocused = focusedIsland?.name === isl.name;
                  const visR = Math.max(isl.radius, 180 * invScale);
                  const cHalf = 75 * invScale;
                  return (
                    <g
                      key={`${isl.name}_${Math.round(isl.x)}_${Math.round(isl.z)}`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        setFocusedIsland(isl);
                        setFocusedContinent(null);
                        setSelectedTarget({
                          id: `isl_${isl.name}`,
                          name: isl.name,
                          subtitle: getBiomeFill(isl.biome).label,
                          x: isl.x,
                          z: isl.z,
                        });
                      }}
                    >
                      {/* Shallow coastal halo */}
                      <circle
                        cx={isl.x}
                        cy={isl.z}
                        r={Math.max(isl.radius * 1.65, 300 * invScale)}
                        fill="rgba(45,212,191,0.08)"
                      />
                      <circle
                        cx={isl.x}
                        cy={isl.z}
                        r={visR}
                        fill={style.fill}
                        stroke={isFocused ? '#ffffff' : style.stroke}
                        strokeWidth={(isFocused ? 65 : 38) * invScale}
                      />
                      {/* Tiny lava glow dot for volcanoes */}
                      {isl.biome === 'volcanic' && (
                        <circle cx={isl.x} cy={isl.z} r={Math.max(isl.radius * 0.28, 65 * invScale)} fill="#ff5a1f" />
                      )}
                      {/* Tiny city square marker for capitals/towns */}
                      {isl.citySize !== 'none' && (
                        <rect
                          x={isl.x - cHalf}
                          y={isl.z - cHalf}
                          width={cHalf * 2}
                          height={cHalf * 2}
                          rx={24 * invScale}
                          fill="#fef08a"
                          stroke="#78350f"
                          strokeWidth={22 * invScale}
                        />
                      )}
                      {/* Island label */}
                      <text
                        x={isl.x}
                        y={isl.z + visR + 280 * invScale}
                        textAnchor="middle"
                        fill={isFocused ? '#fef08a' : 'rgba(241,245,249,0.92)'}
                        stroke="rgba(4,12,21,0.78)"
                        strokeWidth={45 * invScale}
                        paintOrder="stroke"
                        fontSize={(isl.citySize === 'capital' ? 300 : 230) * invScale}
                        fontWeight={isl.citySize !== 'none' ? '700' : '500'}
                      >
                        {isl.name}
                      </text>
                    </g>
                  );
                })}

                {/* Soft Misty Fog of War over unexplored 1000m cells (drawn UNDER interactive markers so Legendaries stay 100% visible) */}
                {isHere &&
                  fogCells.map((cell) => (
                    <rect
                      key={cell.key}
                      x={cell.cx * 1000}
                      y={cell.cz * 1000}
                      width="1008"
                      height="1008"
                      fill="rgba(26,18,10,0.44)"
                      pointerEvents="none"
                    />
                  ))}

                {/* Live enemies when viewing current region */}
                {isHere &&
                  hud.enemies.map((en) => (
                    <circle
                      key={en.id}
                      cx={en.x}
                      cy={en.z}
                      r={(en.isBoss ? 140 : 90) * invScale}
                      fill={en.isBoss ? '#fbbf24' : '#f43f5e'}
                      stroke="#0f172a"
                      strokeWidth={28 * invScale}
                    />
                  ))}

                {/* 4 Corner Legendary Ship Boss Markers (ALWAYS visible above Fog of War, clickable for Route & Fast Travel) */}
                {mapLegendaries.map((leg) => (
                  <g
                    key={leg.id}
                    transform={`translate(${leg.x}, ${leg.z}) scale(${13 * invScale})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (dragRef.current.moved) return;
                      setFocusedIsland(null);
                      setFocusedContinent(null);
                      setSelectedTarget({
                        id: `leg_${leg.id}`,
                        name: leg.name,
                        subtitle:
                          leg.defeated && leg.respawnLeftSec !== undefined
                            ? `Efsanevi Gemi · ${leg.respawnLeftSec}s sonra doğar (Hızlı Seyahat ile hemen çağır)`
                            : `Efsanevi Gemi · ${leg.cornerLabel}`,
                        x: leg.x,
                        z: leg.z,
                        legendaryId: leg.id,
                      });
                    }}
                  >
                    <circle
                      cx="0"
                      cy="0"
                      r="36"
                      fill="rgba(225,29,72,0.22)"
                      stroke="rgba(251,191,36,0.85)"
                      strokeWidth="3.5"
                      strokeDasharray="8 6"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="19"
                      fill={leg.defeated ? '#4c0519' : '#9f1239'}
                      stroke="#fde047"
                      strokeWidth="3.8"
                    />
                    <text x="0" y="7" textAnchor="middle" fill="#fef08a" fontSize="20" fontWeight="800">
                      ☠
                    </text>
                    <text
                      x="0"
                      y="44"
                      textAnchor="middle"
                      fill="#fde68a"
                      stroke="rgba(20,12,6,0.95)"
                      strokeWidth="6"
                      paintOrder="stroke"
                      fontSize="21"
                      fontWeight="800"
                    >
                      {leg.name}
                    </text>
                    {leg.defeated && leg.respawnLeftSec !== undefined && (
                      <text
                        x="0"
                        y="64"
                        textAnchor="middle"
                        fill="#fca5a5"
                        stroke="rgba(20,12,6,0.95)"
                        strokeWidth="4.5"
                        paintOrder="stroke"
                        fontSize="15"
                        fontWeight="700"
                      >
                        Yeniden doğuş: {leg.respawnLeftSec}s
                      </text>
                    )}
                  </g>
                ))}

                {/* Capturable Coastal Forts (clickable for Route & Fast Travel) */}
                {isHere &&
                  hud.forts &&
                  hud.forts.map((f) => (
                    <g
                      key={f.id}
                      transform={`translate(${f.x}, ${f.z}) scale(${12 * invScale})`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        setSelectedTarget({
                          id: f.id,
                          name: f.name,
                          subtitle: f.captured
                            ? 'Dost Kale — Tamir & Hızlı Seyahat'
                            : `Düşman Kalesi (${f.towersAlive}/${f.towersTotal} Kule)`,
                          x: f.x,
                          z: f.z,
                          isCapturedFort: f.captured,
                        });
                      }}
                    >
                      <rect
                        x="-16"
                        y="-16"
                        width="32"
                        height="32"
                        rx="4"
                        fill={f.captured ? '#065f46' : '#881337'}
                        stroke={f.captured ? '#34d399' : '#fbbf24'}
                        strokeWidth="3.5"
                      />
                      <text x="0" y="6" textAnchor="middle" fill="#fef3c7" fontSize="16" fontWeight="800">
                        {f.captured ? '⚑' : '♜'}
                      </text>
                      <text
                        x="0"
                        y="35"
                        textAnchor="middle"
                        fill={f.captured ? '#6ee7b7' : '#fda4af'}
                        stroke="rgba(20,12,6,0.9)"
                        strokeWidth="4.5"
                        paintOrder="stroke"
                        fontSize="18"
                        fontWeight="700"
                      >
                        {f.name}
                      </text>
                    </g>
                  ))}

                {/* Golden Shipwreck Salvage Beacons */}
                {isHere &&
                  hud.wrecks &&
                  hud.wrecks.map((w) => (
                    <g
                      key={w.id}
                      transform={`translate(${w.x}, ${w.z}) scale(${11 * invScale})`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current.moved) return;
                        setSelectedTarget({
                          id: `wreck_${w.id}`,
                          name: w.name,
                          subtitle: 'Hazine Enkazı (Yavaşla & Kurtar)',
                          x: w.x,
                          z: w.z,
                        });
                      }}
                    >
                      <polygon
                        points="0,-13 11,0 0,13 -11,0"
                        fill="#f59e0b"
                        stroke="#fef08a"
                        strokeWidth="2.5"
                      />
                      <text
                        x="0"
                        y="29"
                        textAnchor="middle"
                        fill="#fde047"
                        stroke="rgba(20,12,6,0.88)"
                        strokeWidth="4"
                        paintOrder="stroke"
                        fontSize="14"
                        fontWeight="700"
                      >
                        Enkaz
                      </text>
                    </g>
                  ))}

                {/* Route and player markers follow */}

                {/* Dashed Gold Route Line to Active Waypoint */}
                {isHere && hud.activeWaypoint && (
                  <g pointerEvents="none">
                    <line
                      x1={hud.playerX}
                      y1={hud.playerZ}
                      x2={hud.activeWaypoint.x}
                      y2={hud.activeWaypoint.z}
                      stroke="#fde047"
                      strokeWidth={70 * invScale}
                      strokeDasharray="200 130"
                      strokeLinecap="round"
                      opacity="0.92"
                    />
                    <g transform={`translate(${hud.activeWaypoint.x}, ${hud.activeWaypoint.z}) scale(${12 * invScale})`}>
                      <circle cx="0" cy="0" r="24" fill="rgba(253,224,71,0.18)" stroke="#fde047" strokeWidth="3" />
                      <polygon
                        points="0,-16 5,-5 16,0 5,5 0,16 -5,5 -16,0 -5,-5"
                        fill="#fde047"
                        stroke="#451a03"
                        strokeWidth="2.5"
                      />
                    </g>
                  </g>
                )}

                {/* Pending custom target pin preview */}
                {isHere && selectedTarget && (
                  <g transform={`translate(${selectedTarget.x}, ${selectedTarget.z}) scale(${12 * invScale})`} pointerEvents="none">
                    <circle cx="0" cy="0" r="30" fill="none" stroke="#fef08a" strokeWidth="3" strokeDasharray="7 5" opacity="0.9" />
                    <circle cx="0" cy="0" r="7" fill="#fde047" stroke="#451a03" strokeWidth="2" />
                  </g>
                )}

                {/* Live player ship gold arrow */}
                {isHere && (
                  <g transform={`translate(${hud.playerX}, ${hud.playerZ}) scale(${12.5 * invScale}) rotate(${hud.headingDeg})`} pointerEvents="none">
                    <circle cx="0" cy="0" r="22" fill="rgba(251,191,36,0.2)" stroke="#fde047" strokeWidth="2.5" />
                    <polygon points="0,-16 10,12 0,6 -10,12" fill="#fbbf24" stroke="#2c1c0f" strokeWidth="2.5" />
                  </g>
                )}
              </svg>

              {/* Selected target / island action bar */}
              <div className="pointer-events-auto absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#140d07]/92 px-3 py-2 text-[11px] border border-amber-500/40">
                <div className="flex items-center gap-1.5 text-amber-100 min-w-0">
                  <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  {selectedTarget ? (
                    <span className="truncate">
                      <strong>{selectedTarget.name}</strong> · {selectedTarget.subtitle}
                    </span>
                  ) : focusedContinent ? (
                    <span className="truncate">
                      <strong>{focusedContinent.name}</strong> · ⚓ {focusedContinent.cityName} ·{' '}
                      {getBiomeFill(focusedContinent.biome).label}
                    </span>
                  ) : focusedIsland ? (
                    <span className="truncate">
                      <strong>{focusedIsland.name}</strong> · {getBiomeFill(focusedIsland.biome).label}
                    </span>
                  ) : (
                    <span className="truncate">
                      Sürükle &amp; yakınlaştır · Ada, kale, efsanevi veya açık denize dokunarak rota çiz
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedTarget && (isHere || selectedTarget.legendaryId) && (
                    <>
                      {isHere && (
                        <button
                          type="button"
                          onClick={() => {
                            onSetWaypoint({
                              id: selectedTarget.id,
                              name: selectedTarget.name,
                              x: selectedTarget.x,
                              z: selectedTarget.z,
                            });
                          }}
                          className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                        >
                          ROTA ÇİZ
                        </button>
                      )}
                      {selectedTarget.isCapturedFort && (
                        <button
                          type="button"
                          disabled={hud.inCombat}
                          onClick={() => {
                            onFastTravelFort(selectedTarget.id);
                            onClose();
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                            hud.inCombat
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          }`}
                        >
                          {hud.inCombat ? 'Çatışmada' : 'HIZLI SEYAHAT'}
                        </button>
                      )}
                      {selectedTarget.legendaryId && (
                        <button
                          type="button"
                          disabled={hud.isSunk}
                          onClick={() => {
                            onFastTravelLegendary(selectedTarget.legendaryId!, selectedRegion.id);
                            onClose();
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                            hud.isSunk
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : 'bg-rose-500 text-white hover:bg-rose-400'
                          }`}
                        >
                          HIZLI SEYAHAT
                        </button>
                      )}
                    </>
                  )}
                  {hud.activeWaypoint && !selectedTarget && (
                    <button
                      type="button"
                      onClick={onClearWaypoint}
                      className="rounded-lg border border-amber-500/40 bg-amber-950/60 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-900"
                    >
                      Rotayı Sil
                    </button>
                  )}
                  <div className="text-amber-300/80 font-mono-num">
                    {'★'.repeat(selectedRegion.dangerLevel)}{'☆'.repeat(5 - selectedRegion.dangerLevel)}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
