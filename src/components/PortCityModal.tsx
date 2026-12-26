import React, { useState } from 'react';
import {
  Anchor,
  Beer,
  Coins,
  Crosshair,
  Heart,
  Package,
  Ship,
  Store,
  Wrench,
  X,
} from 'lucide-react';
import {
  BOUNTY_CONTRACTS,
  BountyContractDef,
  LOOT_CRATE_SELL_PRICE,
  PortCityDef,
  TAVERN_MORALE_COST,
  TRADE_GOODS,
  TradeGoodId,
  getTradePrice,
} from '../game/portCityData';
import { PlayerProgress } from '../game/storage';

interface PortCityModalProps {
  port: PortCityDef;
  progress: PlayerProgress;
  hudHp: number;
  hudMaxHp: number;
  onClose: () => void;
  onSellLootCrates: () => void;
  onBuyGood: (goodId: TradeGoodId, price: number) => void;
  onSellGood: (goodId: TradeGoodId, price: number) => void;
  onBoostMorale: () => void;
  onAcceptBounty: (bounty: BountyContractDef) => void;
  onRepairShip: () => void;
  onOpenShipyard: () => void;
}

export const PortCityModal: React.FC<PortCityModalProps> = ({
  port,
  progress,
  hudHp,
  hudMaxHp,
  onClose,
  onSellLootCrates,
  onBuyGood,
  onSellGood,
  onBoostMorale,
  onAcceptBounty,
  onRepairShip,
  onOpenShipyard,
}) => {
  const [tab, setTab] = useState<'market' | 'tavern' | 'dock'>('market');
  const hpPct = Math.max(0, Math.min(100, Math.round((hudHp / Math.max(1, hudMaxHp)) * 100)));
  const needsRepair = hudHp < hudMaxHp - 1;
  const totalLootGold = progress.lootCrates * LOOT_CRATE_SELL_PRICE;
  const canBoostMorale = progress.crewMorale < 100 && progress.gold >= TAVERN_MORALE_COST;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-amber-500/45 bg-[#091522] text-slate-100 shadow-2xl">
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 px-4 py-3 sm:px-6"
          style={{ background: `linear-gradient(135deg, ${port.bannerBg} 0%, #091522 100%)` }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-slate-950 font-bold"
              style={{ backgroundColor: port.themeColor, borderColor: '#fef3c7' }}
            >
              <Anchor className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-amber-100 truncate">
                {port.name}
              </h2>
              <div className="text-xs font-medium" style={{ color: port.themeColor }}>
                {port.subtitle} · Güvenli Liman
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-[#120e09]/90 px-3 py-1.5 font-mono-num text-xs sm:text-sm font-bold text-amber-300">
              <Coins className="h-4 w-4 text-amber-400" />
              {progress.gold.toLocaleString('tr-TR')} Altın
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-700 bg-slate-800/85 text-slate-200 hover:bg-slate-700 transition-colors"
              aria-label="Limandan Ayrıl"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 bg-[#07101a] px-4 py-2 sm:px-6">
          <button
            type="button"
            onClick={() => setTab('market')}
            className={`min-h-[42px] flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
              tab === 'market' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Store className="h-4 w-4" />
            Tüccar & Ticaret
          </button>
          <button
            type="button"
            onClick={() => setTab('tavern')}
            className={`min-h-[42px] flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
              tab === 'tavern' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Beer className="h-4 w-4" />
            Taverna (Han)
          </button>
          <button
            type="button"
            onClick={() => setTab('dock')}
            className={`min-h-[42px] flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
              tab === 'dock' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Ship className="h-4 w-4" />
            Tamir & Tersane
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 sm:p-6">
          {tab === 'market' && (
            <div className="space-y-4">
              {/* Salvaged Loot Crates Cash-In */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-[#17110a] p-4">
                <div className="flex items-start gap-3">
                  <Package className="h-6 w-6 shrink-0 text-amber-400 mt-0.5" />
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-amber-100">
                      Ganimet Sandıkları Pazarı
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Denizden topladığın sandıkları tüccara satıp yüksek altın kazan (Sandık başı{' '}
                      <span className="font-mono-num font-bold text-amber-300">{LOOT_CRATE_SELL_PRICE}</span> Altın).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSellLootCrates}
                  disabled={progress.lootCrates <= 0}
                  className={`min-h-[44px] shrink-0 rounded-lg px-4 text-xs font-bold whitespace-nowrap font-mono-num transition-colors ${
                    progress.lootCrates > 0
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {progress.lootCrates > 0
                    ? `Sat (${progress.lootCrates} Sandık · +${totalLootGold})`
                    : 'Satılacak Sandık Yok'}
                </button>
              </div>

              {/* Inter-Port Trade Goods Arbitrage */}
              <div>
                <h3 className="mb-2.5 font-display text-sm font-bold text-amber-100">
                  Şehirler Arası Ticaret Malları
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {TRADE_GOODS.map((good) => {
                    const buyPrice = getTradePrice(port, good.id, 'buy');
                    const sellPrice = getTradePrice(port, good.id, 'sell');
                    const ownedQty = progress.tradeCargo[good.id] || 0;
                    const mult = port.priceMult[good.id];
                    const marketHint =
                      mult <= 0.85
                        ? { label: 'Ucuz Alım!', cls: 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40' }
                        : mult >= 1.15
                        ? { label: 'Yüksek Satış!', cls: 'text-amber-300 border-amber-500/40 bg-amber-950/40' }
                        : null;

                    return (
                      <div
                        key={good.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1c2d] p-4"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-display text-sm font-bold text-white">
                              {good.name}
                            </h4>
                            <span className="font-mono-num text-xs font-bold text-cyan-300 shrink-0">
                              Ambarda: {ownedQty}
                            </span>
                          </div>
                          {marketHint && (
                            <div
                              className={`mt-1.5 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${marketHint.cls}`}
                            >
                              {marketHint.label}
                            </div>
                          )}
                          <p className="mt-2 text-xs leading-snug text-slate-300">{good.desc}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onBuyGood(good.id, buyPrice)}
                            disabled={progress.gold < buyPrice}
                            className={`min-h-[42px] rounded-lg px-2 text-[11px] font-bold font-mono-num transition-colors ${
                              progress.gold >= buyPrice
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            Al · {buyPrice}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSellGood(good.id, sellPrice)}
                            disabled={ownedQty <= 0}
                            className={`min-h-[42px] rounded-lg px-2 text-[11px] font-bold font-mono-num transition-colors ${
                              ownedQty > 0
                                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            Sat · {sellPrice}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'tavern' && (
            <div className="space-y-4">
              {/* Crew Morale Card */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-emerald-500/35 bg-[#0b1f1e] p-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-emerald-200">
                      <Heart className="h-4 w-4 text-emerald-400" />
                      Mürettebat Morali
                    </span>
                    <span className="font-mono-num text-sm font-bold text-emerald-300">
                      %{progress.crewMorale}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${progress.crewMorale}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300">
                    Taverna&apos;da mürettebata sıcak yemek ve rom ısmarlayarak moralini %100 yap.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onBoostMorale}
                  disabled={!canBoostMorale}
                  className={`min-h-[44px] shrink-0 rounded-lg px-4 text-xs font-bold whitespace-nowrap font-mono-num transition-colors ${
                    canBoostMorale
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {progress.crewMorale >= 100
                    ? 'Moral Zirvede!'
                    : `Tur Ikram Et · ${TAVERN_MORALE_COST} Altın`}
                </button>
              </div>

              {/* Wanted Pirate Bounty Contracts */}
              <div>
                <h3 className="mb-2.5 font-display text-sm font-bold text-amber-100">
                  Aranan Korsan Avı Kontratları
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {BOUNTY_CONTRACTS.map((bounty) => {
                    const isActive = progress.activeBountyId === bounty.id;
                    return (
                      <div
                        key={bounty.id}
                        className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                          isActive
                            ? 'border-rose-400/75 bg-rose-950/25'
                            : 'border-slate-800 bg-[#0d1c2d]'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-display text-sm font-bold text-rose-100">
                              {bounty.targetName}
                            </h4>
                            <Crosshair className="h-4 w-4 shrink-0 text-rose-400" />
                          </div>
                          <p className="mt-1.5 text-xs text-slate-300 leading-snug">
                            {bounty.desc}
                          </p>
                          <div className="mt-2 font-mono-num text-xs font-bold text-amber-300">
                            Ödül: +{bounty.rewardGold} Altın
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAcceptBounty(bounty)}
                          className={`min-h-[42px] w-full rounded-lg text-xs font-bold transition-colors ${
                            isActive
                              ? 'border border-rose-400/50 bg-rose-900/50 text-rose-100 hover:bg-rose-800/60'
                              : 'bg-rose-600 text-white hover:bg-rose-500'
                          }`}
                        >
                          {isActive ? 'Hedef Açık Denizde (Yenile)' : 'Kontratı Kabul Et'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'dock' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0d1c2d] p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-base font-bold text-amber-100">
                      <Wrench className="h-5 w-5 text-emerald-400" />
                      Liman Tamir İskelesi
                    </span>
                    <span className="font-mono-num text-sm font-bold text-emerald-300">
                      %{hpPct}
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className={`h-full transition-all ${
                        hpPct > 50 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                  <p className="mt-2.5 text-xs text-slate-300">
                    Gövde canı: <span className="font-mono-num text-white">{hudHp} / {hudMaxHp}</span>. Güvenli limanda hasarlı tahtalar hızla onarılır.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRepairShip}
                  disabled={!needsRepair}
                  className={`min-h-[44px] w-full rounded-lg text-xs font-bold transition-colors ${
                    needsRepair
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {needsRepair ? 'Gemiyi Hemen Onar (Ücretsiz)' : 'Gemi Tam Durumda'}
                </button>
              </div>

              <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-500/35 bg-[#121620] p-5">
                <div>
                  <span className="inline-flex items-center gap-2 font-display text-base font-bold text-amber-200">
                    <Ship className="h-5 w-5 text-amber-400" />
                    Kraliyet Tersanesi
                  </span>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                    Gemi gövdesi rengini, yelken armasını, baş heykelini özelleştir, toplarını yükselt veya müttefik korsan filosuna yeni gemi kat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenShipyard}
                  className="min-h-[44px] w-full rounded-lg bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Tersaneyi Aç
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
