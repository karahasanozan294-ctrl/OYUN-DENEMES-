import React, { useMemo, useState } from 'react';
import { Compass, MapPin, Navigation, Snowflake, Flame, Landmark, Mountain, Sun, X } from 'lucide-react';
import { GameHudSnapshot } from '../game/NavalEngine';
import { RegionConfig, RegionIslandSpec, WORLD_REGIONS, WorldRegionId } from '../game/regions';
import { ContinentSpec, IslandBiome } from '../game/worldBuilder';

interface WorldMapModalProps {
  hud: GameHudSnapshot;
  currentRegionId: WorldRegionId;
  onClose: () => void;
  onTravelRegion: (regionId: WorldRegionId) => void;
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
}) => {
  const [selectedId, setSelectedId] = useState<WorldRegionId>(currentRegionId);
  const [focusedIsland, setFocusedIsland] = useState<RegionIslandSpec | null>(null);
  const [focusedContinent, setFocusedContinent] = useState<ContinentSpec | null>(null);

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
      if (Math.abs(isl.x - hud.playerX) > 720 || Math.abs(isl.z - hud.playerZ) > 720) continue;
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
  }, [isHere, selectedRegion, hud.islands, hud.playerX, hud.playerZ]);

  const chartContinents: ContinentSpec[] = selectedRegion.continents || [];
  const mapCenterX = isHere && Math.hypot(hud.playerX, hud.playerZ) > 520 ? hud.playerX : 0;
  const mapCenterZ = isHere && Math.hypot(hud.playerX, hud.playerZ) > 520 ? hud.playerZ : 0;
  const viewHalf = 800;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040c15]/88 p-2.5 sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/35 bg-[#071522] text-slate-100 shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-amber-100">
                Deniz Atlası & Bölge Haritası
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                Her bölgenin kendi haritası, adaları ve iklimi var — seçip hemen yelken aç
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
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
                    <svg viewBox="-800 -800 1600 1600" className="h-full w-full">
                      <circle cx="0" cy="0" r="460" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="18" />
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
                                strokeWidth="12"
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
                          r={Math.max(32, isl.radius * 1.15)}
                          fill={getBiomeFill(isl.biome).fill}
                          stroke={getBiomeFill(isl.biome).stroke}
                          strokeWidth="12"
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

            {/* Interactive SVG Nautical Chart */}
            <div
              className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden rounded-xl border border-amber-500/25 shadow-inner"
              style={{ backgroundColor: selectedRegion.mapBgHex }}
            >
              <svg
                viewBox={`${mapCenterX - viewHalf} ${mapCenterZ - viewHalf} ${viewHalf * 2} ${viewHalf * 2}`}
                className="h-full w-full select-none"
                preserveAspectRatio="xMidYMid meet"
              >
                {/* Nautical grid rings & compass lines */}
                {[220, 440, 660].map((r) => (
                  <circle
                    key={r}
                    cx={mapCenterX}
                    cy={mapCenterZ}
                    r={r}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="2.5"
                    strokeDasharray={r === 440 ? '14 10' : undefined}
                  />
                ))}
                <line
                  x1={mapCenterX - viewHalf}
                  y1={mapCenterZ}
                  x2={mapCenterX + viewHalf}
                  y2={mapCenterZ}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="2.5"
                />
                <line
                  x1={mapCenterX}
                  y1={mapCenterZ - viewHalf}
                  x2={mapCenterX}
                  y2={mapCenterZ + viewHalf}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="2.5"
                />

                {/* Cardinal Bearings */}
                <text x={mapCenterX} y={mapCenterZ - viewHalf + 42} textAnchor="middle" fill="rgba(253,230,138,0.68)" fontSize="34" fontWeight="700">K</text>
                <text x={mapCenterX} y={mapCenterZ + viewHalf - 22} textAnchor="middle" fill="rgba(253,230,138,0.68)" fontSize="34" fontWeight="700">G</text>
                <text x={mapCenterX + viewHalf - 30} y={mapCenterZ + 12} textAnchor="middle" fill="rgba(253,230,138,0.68)" fontSize="34" fontWeight="700">D</text>
                <text x={mapCenterX - viewHalf + 30} y={mapCenterZ + 12} textAnchor="middle" fill="rgba(253,230,138,0.68)" fontSize="34" fontWeight="700">B</text>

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
                      onClick={() => {
                        setFocusedContinent(cont);
                        setFocusedIsland(null);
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
                            strokeWidth={isFocused ? 8 : 4.5}
                          />
                        ))}
                      </g>
                      {/* Grand harbor port marker */}
                      <rect
                        x={portWx - 11}
                        y={portWz - 11}
                        width={22}
                        height={22}
                        rx={4}
                        fill="#fbbf24"
                        stroke="#451a03"
                        strokeWidth="3.5"
                      />
                      <text
                        x={cont.x}
                        y={cont.z - 8}
                        textAnchor="middle"
                        fill={isFocused ? '#fef08a' : '#ffffff'}
                        stroke="rgba(4,12,21,0.85)"
                        strokeWidth="6"
                        paintOrder="stroke"
                        fontSize="28"
                        fontWeight="800"
                      >
                        {cont.name}
                      </text>
                      <text
                        x={portWx}
                        y={portWz + 34}
                        textAnchor="middle"
                        fill="#fde68a"
                        stroke="rgba(4,12,21,0.85)"
                        strokeWidth="5"
                        paintOrder="stroke"
                        fontSize="21"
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
                  return (
                    <g
                      key={`${isl.name}_${Math.round(isl.x)}_${Math.round(isl.z)}`}
                      className="cursor-pointer"
                      onClick={() => {
                        setFocusedIsland(isl);
                        setFocusedContinent(null);
                      }}
                    >
                      {/* Shallow coastal halo */}
                      <circle
                        cx={isl.x}
                        cy={isl.z}
                        r={isl.radius * 1.48}
                        fill="rgba(255,255,255,0.05)"
                      />
                      <circle
                        cx={isl.x}
                        cy={isl.z}
                        r={isl.radius}
                        fill={style.fill}
                        stroke={isFocused ? '#ffffff' : style.stroke}
                        strokeWidth={isFocused ? 6 : 3.5}
                      />
                      {/* Tiny lava glow dot for volcanoes */}
                      {isl.biome === 'volcanic' && (
                        <circle cx={isl.x} cy={isl.z} r={Math.max(5, isl.radius * 0.24)} fill="#ff5a1f" />
                      )}
                      {/* Tiny city square marker for capitals/towns */}
                      {isl.citySize !== 'none' && (
                        <rect
                          x={isl.x - 6}
                          y={isl.z - 6}
                          width={12}
                          height={12}
                          rx={2}
                          fill="#fef08a"
                          stroke="#78350f"
                          strokeWidth="2"
                        />
                      )}
                      {/* Island label */}
                      <text
                        x={isl.x}
                        y={isl.z + isl.radius + 26}
                        textAnchor="middle"
                        fill={isFocused ? '#fef08a' : 'rgba(241,245,249,0.92)'}
                        stroke="rgba(4,12,21,0.75)"
                        strokeWidth="4"
                        paintOrder="stroke"
                        fontSize={isl.citySize === 'capital' ? '26' : '22'}
                        fontWeight={isl.citySize !== 'none' ? '700' : '500'}
                      >
                        {isl.name}
                      </text>
                    </g>
                  );
                })}

                {/* Live enemies when viewing current region */}
                {isHere &&
                  hud.enemies.map((en) => (
                    <circle
                      key={en.id}
                      cx={en.x}
                      cy={en.z}
                      r={en.isBoss ? 11 : 7}
                      fill={en.isBoss ? '#fbbf24' : '#f43f5e'}
                      stroke="#0f172a"
                      strokeWidth="2.5"
                    />
                  ))}

                {/* Live player ship arrow */}
                {isHere && (
                  <g transform={`translate(${hud.playerX}, ${hud.playerZ}) rotate(${hud.headingDeg})`}>
                    <circle cx="0" cy="0" r="22" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
                    <polygon points="0,-16 10,12 0,6 -10,12" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                  </g>
                )}
              </svg>

              {/* Selected island caption bar */}
              <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#06121d]/88 px-3 py-1.5 text-[11px] border border-slate-700/60">
                <div className="flex items-center gap-1.5 text-amber-100">
                  <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  {focusedContinent ? (
                    <span>
                      <strong>{focusedContinent.name}</strong> · ⚓ {focusedContinent.cityName} ·{' '}
                      {getBiomeFill(focusedContinent.biome).label} · Büyük Kıta Limanı
                    </span>
                  ) : focusedIsland ? (
                    <span>
                      <strong>{focusedIsland.name}</strong> · {getBiomeFill(focusedIsland.biome).label}
                      {focusedIsland.citySize === 'capital'
                        ? ' · Büyük Şehir'
                        : focusedIsland.citySize === 'town'
                        ? ' · Kasaba'
                        : focusedIsland.citySize === 'village'
                        ? ' · Köy'
                        : ''}
                    </span>
                  ) : (
                    <span>
                      {chartContinents.length > 0 ? `${chartContinents.length} kıta · ` : ''}
                      {selectedRegion.homeIslands.length} ana ada · Dokunarak bilgi al
                    </span>
                  )}
                </div>
                <div className="text-slate-400 font-mono-num">
                  Tehlike: {'★'.repeat(selectedRegion.dangerLevel)}{'☆'.repeat(5 - selectedRegion.dangerLevel)}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
