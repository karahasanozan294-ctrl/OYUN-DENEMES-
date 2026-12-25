import React, { useState } from 'react';
import { Anchor, ArrowUpCircle, Check, Crown, Flame, Shield, Ship, Wind, X, Zap } from 'lucide-react';
import { getShipAbility } from '../game/crewData';
import {
  SHIPS_CATALOG,
  ShipSpec,
  UPGRADE_DEFS,
  UpgradeKey,
  computeShipStats,
  getShipById,
  getUpgradeCost,
} from '../game/shipsData';
import { PlayerProgress, getShipUpgrades, isDevBuild } from '../game/storage';

interface ShipyardModalProps {
  progress: PlayerProgress;
  onClose: () => void;
  onSelectShip: (shipId: string) => void;
  onBuyShip: (ship: ShipSpec) => void;
  onUpgradeShip: (shipId: string, key: UpgradeKey) => void;
  onRepairShip: () => void;
}

export const ShipyardModal: React.FC<ShipyardModalProps> = ({
  progress,
  onClose,
  onSelectShip,
  onBuyShip,
  onUpgradeShip,
  onRepairShip,
}) => {
  const [filter, setFilter] = useState<'all' | 'standard' | 'legendary'>('all');
  const [inspectId, setInspectId] = useState<string>(progress.selectedShipId);

  const devFreeShips = isDevBuild();
  const inspectedShip = getShipById(inspectId);
  const isUnlocked =
    devFreeShips || inspectedShip.cost === 0 || progress.unlockedShips.includes(inspectedShip.id);
  const isSelected = progress.selectedShipId === inspectedShip.id;
  const upgrades = getShipUpgrades(progress, inspectedShip.id);
  const stats = computeShipStats(inspectedShip, upgrades);
  const shipAbility = getShipAbility(inspectedShip.id);

  const filteredShips = SHIPS_CATALOG.filter((s) => {
    if (filter === 'standard') return !s.isLegendary;
    if (filter === 'legendary') return s.isLegendary;
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-[#091522] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Anchor className="h-5 w-5 text-amber-400 shrink-0" />
            <h2 className="font-display text-lg font-bold tracking-wide text-amber-100 sm:text-xl">
              Korsan Tersanesi & Filo
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-300 font-mono-num">
              <span className="text-amber-300 font-semibold">{progress.gold.toLocaleString('tr-TR')} Altın</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{progress.shipsSunk} Gemi Batırıldı</span>
            </div>
            <button
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 transition-colors"
              aria-label="Kapat"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-[#07101a] px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900 p-1">
            <button
              onClick={() => setFilter('all')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === 'all' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Tüm Gemiler
            </button>
            <button
              onClick={() => setFilter('standard')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === 'standard' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Savaş Gemileri
            </button>
            <button
              onClick={() => setFilter('legendary')}
              className={`min-h-[38px] flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === 'legendary' ? 'bg-amber-500 text-slate-950' : 'text-amber-300 hover:text-amber-200'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              Efsanevi Gemiler
            </button>
          </div>

          <button
            onClick={onRepairShip}
            className="min-h-[40px] rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/60 whitespace-nowrap transition-colors"
          >
            Gemiyi Ücretsiz Onar
          </button>
        </div>

        {/* Main 2-Column Content */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto custom-scroll lg:grid-cols-12">
          {/* Left: Fleet List */}
          <div className="border-b border-slate-800 p-3 sm:p-4 lg:col-span-5 lg:border-b-0 lg:border-r lg:overflow-y-auto custom-scroll space-y-2.5">
            {filteredShips.map((ship) => {
              const permanentlyOwned = ship.cost === 0 || progress.unlockedShips.includes(ship.id);
              const unlocked = devFreeShips || permanentlyOwned;
              const active = progress.selectedShipId === ship.id;
              const inspecting = inspectId === ship.id;
              return (
                <button
                  key={ship.id}
                  onClick={() => setInspectId(ship.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                    inspecting
                      ? 'border-amber-400 bg-amber-950/25'
                      : 'border-slate-800 bg-[#0d1c2d] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {ship.isLegendary && <Crown className="h-4 w-4 text-amber-400 shrink-0" />}
                        <span className="font-display text-sm font-bold text-slate-100 truncate">
                          {ship.name}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span>{ship.className}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{ship.cannonPairsPerSide * 2} Borda Topu</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right text-xs font-semibold">
                      {active ? (
                        <span className="text-emerald-400">Aktif Gemi</span>
                      ) : unlocked ? (
                        <span className={devFreeShips && !permanentlyOwned ? 'text-emerald-300' : 'text-slate-300'}>
                          {devFreeShips && !permanentlyOwned ? 'Ücretsiz' : 'Hazır'}
                        </span>
                      ) : (
                        <span className="text-amber-400 font-mono-num">{ship.cost} Altın</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Ship Specs & Upgrades */}
          <div className="p-4 sm:p-6 lg:col-span-7 lg:overflow-y-auto custom-scroll space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="max-w-lg">
                <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
                  <span>{inspectedShip.isLegendary ? 'Efsanevi Savaş Gemisi' : inspectedShip.className}</span>
                  <span aria-hidden="true">·</span>
                  <span>{inspectedShip.mastCount} Direkli</span>
                  {inspectedShip.hasRam && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Demir Koçbaşı</span>
                    </>
                  )}
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  {inspectedShip.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {inspectedShip.description}
                </p>
              </div>

              <div className="shrink-0">
                {isSelected ? (
                  <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-4 py-2 text-sm font-semibold text-emerald-300">
                    <Check className="h-4 w-4" />
                    Komutanda
                  </div>
                ) : isUnlocked ? (
                  <button
                    onClick={() => onSelectShip(inspectedShip.id)}
                    className="min-h-[44px] rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    Bu Gemiyi Seç
                  </button>
                ) : (
                  <button
                    onClick={() => onBuyShip(inspectedShip)}
                    disabled={progress.gold < inspectedShip.cost}
                    className={`min-h-[44px] rounded-lg px-5 py-2 text-sm font-bold transition-colors ${
                      progress.gold >= inspectedShip.cost
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Satın Al · {inspectedShip.cost} Altın
                  </button>
                )}
              </div>
            </div>

            {/* Live Computed Stats Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#0d1c2d] p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Shield className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Gövde Gücü</span>
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-white">{stats.maxHp}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1c2d] p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Wind className="h-3.5 w-3.5 text-sky-400" />
                  <span>Azami Hız</span>
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-white">
                  {Math.round(stats.maxSpeed * 0.65)} Knot
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1c2d] p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Ship className="h-3.5 w-3.5 text-amber-400" />
                  <span>Borda / Ağır</span>
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-white">
                  {stats.broadsideDmg} / {stats.heavyDmg}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1c2d] p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Flame className="h-3.5 w-3.5 text-orange-400" />
                  <span>Havan / Zincir</span>
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-white">
                  {stats.mortarDmg} / {stats.chainDmg}
                </div>
              </div>
            </div>

            {/* Ship Signature Active Ability */}
            <div className="rounded-xl border border-amber-500/25 bg-[#0d1c2d] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Zap className="h-4 w-4 shrink-0" />
                  <span>Gemiye Özel Yetenek (V): {shipAbility.name}</span>
                </div>
                <span className="font-mono-num text-xs text-slate-400">
                  {shipAbility.duration}s Etki · {shipAbility.cooldown}s Bekleme
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{shipAbility.summary}</p>
            </div>

            {/* Upgrades Section */}
            <div>
              <h4 className="text-sm font-semibold text-slate-200 mb-3">
                Gemi Geliştirmeleri {isUnlocked ? '' : '(Önce gemiyi satın al)'}
              </h4>
              <div className="space-y-2.5">
                {UPGRADE_DEFS.map((u) => {
                  const lvl = upgrades[u.key];
                  const isMax = lvl >= 5;
                  const cost = getUpgradeCost(u.key, lvl);
                  const canAfford = isUnlocked && !isMax && progress.gold >= cost;

                  return (
                    <div
                      key={u.key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1c2d] p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{u.label}</span>
                          <span className="text-xs font-mono-num text-amber-400">Sv. {lvl}/5</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{u.desc}</p>
                        {/* Level bars */}
                        <div className="mt-2 flex gap-1.5">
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
                        onClick={() => onUpgradeShip(inspectedShip.id, u.key)}
                        disabled={!canAfford}
                        className={`flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                          isMax
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/30'
                            : canAfford
                            ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <ArrowUpCircle className="h-4 w-4" />
                        {isMax ? 'Maksimum' : `${cost} Altın`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
