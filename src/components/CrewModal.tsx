import React, { useState } from 'react';
import { Anchor, Check, Compass, Crown, Shield, Ship, Sparkles, Users, Wind, X } from 'lucide-react';
import {
  CAPTAINS_CATALOG,
  CREW_CATALOG,
  CREW_ROLE_META,
  CaptainSpec,
  CrewMemberSpec,
  CrewRole,
  computeCrewBonuses,
  getCaptainById,
  getShipAbility,
} from '../game/crewData';
import {
  ALLIED_FLEET_CATALOG,
  AlliedShipSpec,
  FleetOrderMode,
  MAX_ALLIED_FLEET,
} from '../game/fleetQuestData';
import { getShipById } from '../game/shipsData';
import { PlayerProgress, isDevBuild } from '../game/storage';

interface CrewModalProps {
  progress: PlayerProgress;
  onClose: () => void;
  onSelectCaptain: (captainId: string) => void;
  onBuyCaptain: (captain: CaptainSpec) => void;
  onAssignCrew: (role: CrewRole, memberId: string | null) => void;
  onBuyCrew: (member: CrewMemberSpec) => void;
  onBuyAlliedShip: (ally: AlliedShipSpec) => void;
  onSetFleetOrder: (order: FleetOrderMode) => void;
}

function formatCaptainBonuses(captain: CaptainSpec): string[] {
  const b = captain.bonuses;
  const parts: string[] = [];
  if (b.hpPct) parts.push(`+%${b.hpPct} Gövde`);
  if (b.speedPct) parts.push(`+%${b.speedPct} Hız`);
  if (b.turnPct) parts.push(`+%${b.turnPct} Dümen`);
  if (b.broadsidePct) parts.push(`+%${b.broadsidePct} Borda`);
  if (b.heavyPct) parts.push(`+%${b.heavyPct} Ağır Top`);
  if (b.mortarPct) parts.push(`+%${b.mortarPct} Havan`);
  if (b.chainPct) parts.push(`+%${b.chainPct} Zincir`);
  if (b.reloadReductionPct) parts.push(`-%${b.reloadReductionPct} Top Dolumu`);
  if (b.skillCdReductionPct) parts.push(`-%${b.skillCdReductionPct} Yetenek Bekleme`);
  if (b.critMultiplierBonus) parts.push(`+${b.critMultiplierBonus.toFixed(2)}× Kritik`);
  if (b.braceExtraWindowSec) parts.push(`+${b.braceExtraWindowSec.toFixed(2)}s Mükemmel Siper`);
  if (b.ramPct) parts.push(`+%${b.ramPct} Koçbaşı`);
  if (b.killHealPct) parts.push(`Batırışta +%${b.killHealPct} Onarım`);
  if (b.goldPct) parts.push(`+%${b.goldPct} Altın`);
  return parts;
}

export const CrewModal: React.FC<CrewModalProps> = ({
  progress,
  onClose,
  onSelectCaptain,
  onBuyCaptain,
  onAssignCrew,
  onBuyCrew,
  onBuyAlliedShip,
  onSetFleetOrder,
}) => {
  const [tab, setTab] = useState<'captains' | 'crew' | 'fleet'>('captains');
  const devFree = isDevBuild();

  const activeShip = getShipById(progress.selectedShipId);
  const shipAbility = getShipAbility(activeShip.id);
  const activeCaptain = getCaptainById(progress.selectedCaptainId);
  const bonuses = computeCrewBonuses(activeShip.id, activeCaptain.id, progress.assignedCrew);

  const combinedHpPct = Math.round((bonuses.hpMult - 1) * 100);
  const combinedSpeedPct = Math.round((bonuses.speedMult - 1) * 100);
  const combinedBroadsidePct = Math.round((bonuses.broadsideMult - 1) * 100);
  const combinedReloadPct = Math.round((1 - bonuses.reloadMult) * 100);
  const combinedGoldPct = Math.round((bonuses.goldMult - 1) * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-[#091522] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-amber-400 shrink-0" />
            <h2 className="font-display text-lg font-bold tracking-wide text-amber-100 sm:text-xl">
              Efsanevi Kaptanlar & Mürettebat
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-300 font-mono-num">
              <span className="text-amber-300 font-semibold">
                {progress.gold.toLocaleString('tr-TR')} Altın
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="hidden sm:inline text-slate-200">{activeShip.name}</span>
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

        {/* Active Ship Signature Ability & Combined Loadout Summary */}
        <div className="border-b border-slate-800/80 bg-[#07101a] px-4 py-3 sm:px-6 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  {activeShip.name} Özel Yeteneği (V): {shipAbility.name}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono-num text-slate-400">
                  {shipAbility.duration}s Etki · {Math.round(shipAbility.cooldown * bonuses.skillCdMult)}s Bekleme
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">{shipAbility.summary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-slate-200 shrink-0">
              <span className="inline-flex items-center gap-1">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                +{combinedHpPct}% Gövde
              </span>
              <span className="inline-flex items-center gap-1">
                <Wind className="h-3.5 w-3.5 text-sky-400" />
                +{combinedSpeedPct}% Hız
              </span>
              <span className="inline-flex items-center gap-1">
                <Anchor className="h-3.5 w-3.5 text-amber-400" />
                +{combinedBroadsidePct}% Borda
              </span>
              {combinedReloadPct > 0 && (
                <span className="text-cyan-300">-%{combinedReloadPct} Dolum</span>
              )}
              {combinedGoldPct > 0 && (
                <span className="text-amber-300">+{combinedGoldPct}% Altın</span>
              )}
            </div>
          </div>

          {bonuses.synergyNote && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{bonuses.synergyNote}</span>
            </div>
          )}
        </div>

        {/* Section Switcher */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-[#08121d] px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900 p-1">
            <button
              onClick={() => setTab('captains')}
              className={`min-h-[40px] flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'captains' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              Efsanevi Kaptanlar
            </button>
            <button
              onClick={() => setTab('crew')}
              className={`min-h-[40px] flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'crew' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Mürettebat
            </button>
            <button
              onClick={() => setTab('fleet')}
              className={`min-h-[40px] flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === 'fleet' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Ship className="h-3.5 w-3.5" />
              Müttefik Filo ({progress.ownedFleetIds.length}/{MAX_ALLIED_FLEET})
            </button>
          </div>

          <div className="hidden sm:block text-xs text-slate-400">
            Aktif Kaptan: <span className="font-semibold text-amber-200">{activeCaptain.name}</span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6">
          {tab === 'captains' ? (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {CAPTAINS_CATALOG.map((captain) => {
                const permanentlyOwned = captain.cost === 0 || progress.unlockedCaptains.includes(captain.id);
                const unlocked = devFree || permanentlyOwned;
                const isSelected = progress.selectedCaptainId === captain.id;
                const effectiveCost = devFree ? 0 : captain.cost;
                const canAfford = progress.gold >= effectiveCost;
                const matchesActiveShip = captain.preferredShipIds.includes(activeShip.id);
                const bonusParts = formatCaptainBonuses(captain);

                return (
                  <div
                    key={captain.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-amber-400 bg-amber-950/20'
                        : 'border-slate-800 bg-[#0d1c2d]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                            <h3 className="font-display text-base font-bold text-white truncate">
                              {captain.name}
                            </h3>
                          </div>
                          <div className="mt-0.5 text-xs text-amber-300/90">{captain.title}</div>
                        </div>

                        <span className="shrink-0 text-xs font-semibold font-mono-num">
                          {isSelected ? (
                            <span className="text-emerald-400">Komutada</span>
                          ) : unlocked ? (
                            <span className={devFree && !permanentlyOwned ? 'text-emerald-300' : 'text-slate-300'}>
                              {devFree && !permanentlyOwned ? 'Ücretsiz' : 'Hazır'}
                            </span>
                          ) : (
                            <span className="text-amber-400">{captain.cost} Altın</span>
                          )}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{captain.bio}</p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-sky-200 font-mono-num">
                        {bonusParts.map((part, idx) => (
                          <React.Fragment key={part}>
                            {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
                            <span>{part}</span>
                          </React.Fragment>
                        ))}
                      </div>

                      <div
                        className={`mt-2 text-[11px] ${
                          matchesActiveShip ? 'font-semibold text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {matchesActiveShip ? 'Aktif Gemi Sinerjisi: ' : 'Özel Gemi Uyumu: '}
                        {captain.synergyLabel}
                      </div>
                    </div>

                    <div className="pt-1">
                      {isSelected ? (
                        <div className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-4 text-xs font-semibold text-emerald-300">
                          <Check className="h-4 w-4" />
                          Aktif Kaptan
                        </div>
                      ) : unlocked ? (
                        <button
                          onClick={() => onSelectCaptain(captain.id)}
                          className="w-full min-h-[44px] rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                        >
                          Kaptan Olarak Ata
                        </button>
                      ) : (
                        <button
                          onClick={() => onBuyCaptain(captain)}
                          disabled={!canAfford}
                          className={`w-full min-h-[44px] rounded-lg px-4 text-xs font-bold transition-colors ${
                            canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Kilidi Aç · {captain.cost} Altın
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : tab === 'crew' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {CREW_ROLE_META.map((roleMeta) => {
                const candidates = CREW_CATALOG.filter((m) => m.role === roleMeta.role);
                const assignedId = progress.assignedCrew[roleMeta.role];
                const assignedSpec = candidates.find((m) => m.id === assignedId) || null;

                return (
                  <div
                    key={roleMeta.role}
                    className="rounded-xl border border-slate-800 bg-[#0d1c2d] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                      <div>
                        <h3 className="font-display text-sm font-bold text-amber-100">
                          {roleMeta.label}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">{roleMeta.desc}</p>
                      </div>
                      <div className="text-right text-xs shrink-0">
                        <span className={assignedSpec ? 'font-semibold text-emerald-400' : 'text-slate-500'}>
                          {assignedSpec ? assignedSpec.name : 'Boş Görev'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {candidates.map((member) => {
                        const permanentlyOwned = member.cost === 0 || progress.unlockedCrew.includes(member.id);
                        const unlocked = devFree || permanentlyOwned;
                        const isAssigned = assignedId === member.id;
                        const effectiveCost = devFree ? 0 : member.cost;
                        const canAfford = progress.gold >= effectiveCost;

                        return (
                          <div
                            key={member.id}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border p-3 ${
                              isAssigned
                                ? 'border-emerald-500/45 bg-emerald-950/20'
                                : 'border-slate-800 bg-[#091522]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-white truncate">
                                  {member.name}
                                </span>
                                {!unlocked && (
                                  <span className="text-xs font-mono-num font-semibold text-amber-400">
                                    {member.cost} Altın
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-300">{member.specialty}</p>
                            </div>

                            <div className="shrink-0">
                              {isAssigned ? (
                                <button
                                  onClick={() => onAssignCrew(roleMeta.role, null)}
                                  className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/50 transition-colors whitespace-nowrap"
                                  title="Görevi boşaltmak için tıkla"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Görevde
                                </button>
                              ) : unlocked ? (
                                <button
                                  onClick={() => onAssignCrew(roleMeta.role, member.id)}
                                  className="w-full sm:w-auto min-h-[44px] rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                                >
                                  Görevi Ver
                                </button>
                              ) : (
                                <button
                                  onClick={() => onBuyCrew(member)}
                                  disabled={!canAfford}
                                  className={`w-full sm:w-auto min-h-[44px] rounded-lg px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                                    canAfford
                                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  İşe Al · {member.cost} Altın
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-[#0b1b2b] p-3.5">
                <div>
                  <div className="font-display text-sm font-bold text-cyan-200">
                    Eskort Korsan Filosu ({progress.ownedFleetIds.length}/{MAX_ALLIED_FLEET})
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Müttefik gemiler V formasyonunda seyreder ve düşmanlara otomatik borda ateşi açar.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {([
                    ['follow', 'Beni Takip Et'],
                    ['attack', 'Serbest Saldırı'],
                  ] as const).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onSetFleetOrder(mode)}
                      className={`min-h-[42px] rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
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
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {ALLIED_FLEET_CATALOG.map((ally) => {
                  const owned = progress.ownedFleetIds.includes(ally.id);
                  const fleetFull = progress.ownedFleetIds.length >= MAX_ALLIED_FLEET;
                  const canAfford = !owned && !fleetFull && (devFree || progress.gold >= ally.cost);

                  return (
                    <div
                      key={ally.id}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                        owned
                          ? 'border-cyan-400/70 bg-cyan-950/20'
                          : 'border-slate-800 bg-[#0d1c2d]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-bold text-white truncate">
                              {ally.name}
                            </h3>
                            <div className="mt-0.5 text-xs text-cyan-300">{ally.roleLabel}</div>
                          </div>
                          <span className="shrink-0 font-mono-num text-xs font-semibold">
                            {owned ? (
                              <span className="text-cyan-300">Filoda</span>
                            ) : (
                              <span className="text-amber-400">{ally.cost} Altın</span>
                            )}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-300">{ally.desc}</p>
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono-num text-slate-200">
                          <span>Gövde ×{ally.hpMult.toFixed(2)}</span>
                          <span>Ateş ×{ally.dmgMult.toFixed(2)}</span>
                          <span>Hız ×{ally.speedMult.toFixed(2)}</span>
                        </div>
                      </div>
                      {owned ? (
                        <div className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-cyan-400/45 bg-cyan-950/50 text-xs font-semibold text-cyan-200">
                          <Check className="h-4 w-4" />
                          Aktif Müttefik
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuyAlliedShip(ally)}
                          disabled={!canAfford}
                          className={`min-h-[44px] w-full rounded-lg px-4 text-xs font-bold transition-colors ${
                            canAfford
                              ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {fleetFull
                            ? 'Filo Dolu (3/3)'
                            : devFree
                            ? 'Ücretsiz Filoya Kat'
                            : `Filoya Kat · ${ally.cost} Altın`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
