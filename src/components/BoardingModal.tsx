import React, { useEffect, useState } from 'react';
import { Anchor, Coins, Crosshair, Flame, Swords, Wrench } from 'lucide-react';

export interface BoardingTargetInfo {
  id: number;
  name: string;
  shipClass: string;
  hpPct: number;
  canRecruit: boolean;
}

export type BoardingRewardChoice = 'repair' | 'gold' | 'recruit';

interface BoardingModalProps {
  target: BoardingTargetInfo;
  onPlaySwivel: () => void;
  onPlayExplosion: () => void;
  onPlayCharge: () => void;
  onComplete: (choice: BoardingRewardChoice) => void;
  onCancel: () => void;
}

/**
 * Interactive AC Black Flag-style Boarding Deck Battle Mini-Game.
 * Dark/gold pirate theme: tug-of-war progress bar between Player Crew vs Enemy Crew
 * with timed Swivel Shot, Powder Barrel Detonation, and Captain Charge actions,
 * followed by Repair / Plunder Gold / Recruit to Fleet reward selection!
 */
export const BoardingModal: React.FC<BoardingModalProps> = ({
  target,
  onPlaySwivel,
  onPlayExplosion,
  onPlayCharge,
  onComplete,
  onCancel,
}) => {
  // 0 = enemy wins, 100 = player wins; starts slightly in player's favor since enemy is crippled
  const [balance, setBalance] = useState(42);
  const [swivelCd, setSwivelCd] = useState(0);
  const [barrelCd, setBarrelCd] = useState(0);
  const [chargeCd, setChargeCd] = useState(0);
  const [phase, setPhase] = useState<'fighting' | 'won'>('fighting');
  const [statusLog, setStatusLog] = useState('Kanca halatları atıldı! Güverteyi temizle!');

  useEffect(() => {
    if (phase !== 'fighting') return;
    const timer = window.setInterval(() => {
      setSwivelCd((v) => Math.max(0, v - 0.1));
      setBarrelCd((v) => Math.max(0, v - 0.1));
      setChargeCd((v) => Math.max(0, v - 0.1));
      // Enemy crew steadily pushes back gently
      setBalance((b) => Math.max(8, b - 0.55));
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (balance >= 100 && phase === 'fighting') {
      setPhase('won');
      setStatusLog(`${target.name} ele geçirildi! Ganimetini seç!`);
    }
  }, [balance, phase, target.name]);

  const handleAction = (kind: 'swivel' | 'barrel' | 'charge') => {
    if (phase !== 'fighting') return;
    if (kind === 'swivel' && swivelCd <= 0.05) {
      setSwivelCd(2.8);
      setBalance((b) => Math.min(100, b + 20));
      setStatusLog('Döner Top güvertedeki düşman topçularını dağıttı! (+20%)');
      onPlaySwivel();
    } else if (kind === 'barrel' && barrelCd <= 0.05) {
      setBarrelCd(4.5);
      setBalance((b) => Math.min(100, b + 32));
      setStatusLog('Barut fıçısı infilak etti! Düşman tayfası panikledi! (+32%)');
      onPlayExplosion();
    } else if (kind === 'charge' && chargeCd <= 0.05) {
      setChargeCd(2.1);
      setBalance((b) => Math.min(100, b + 16));
      setStatusLog('Kaptan Hücumu! Tayfa ileri atıldı! (+16%)');
      onPlayCharge();
    }
  };

  const goldPrize =
    target.shipClass === 'galleon' ? 950 : target.shipClass === 'frigate' ? 750 : 580;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040911]/82 p-3 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border-2 border-amber-500/55 bg-[#091420]/96 p-4 sm:p-5 text-slate-100 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-amber-500/25 pb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-950/50 text-amber-300">
              <Swords className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-amber-100 truncate">
                Borda Çatışması · {target.name}
              </h2>
              <p className="text-[11px] text-amber-300/90 font-semibold truncate">{statusLog}</p>
            </div>
          </div>
          {phase === 'fighting' && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-300 hover:text-white shrink-0"
            >
              Ayrıl
            </button>
          )}
        </div>

        {/* Crew vs Enemy Tug-of-War Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-emerald-300">Mürettebatımız</span>
            <span className="font-mono-num text-amber-200">%{Math.round(balance)}</span>
            <span className="text-rose-300">Düşman Tayfası</span>
          </div>
          <div className="h-4 w-full overflow-hidden rounded-full border border-amber-500/40 bg-rose-950/90 p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-amber-300 transition-all duration-150"
              style={{ width: `${Math.max(4, Math.min(100, balance))}%` }}
            />
          </div>
        </div>

        {phase === 'fighting' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={swivelCd > 0.05}
              onClick={() => handleAction('swivel')}
              className={`relative overflow-hidden flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition-transform active:scale-95 ${
                swivelCd <= 0.05
                  ? 'border-amber-400/80 bg-[#1c1308] text-amber-100 hover:bg-[#2a1d0c]'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Crosshair className="h-5 w-5 text-amber-300" />
              <span className="text-xs font-bold">Döner Top Atışı</span>
              <span className="font-mono-num text-[10px] text-emerald-300">
                {swivelCd > 0.05 ? `${swivelCd.toFixed(1)}s` : '+20% Baskı'}
              </span>
            </button>

            <button
              type="button"
              disabled={barrelCd > 0.05}
              onClick={() => handleAction('barrel')}
              className={`relative overflow-hidden flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition-transform active:scale-95 ${
                barrelCd <= 0.05
                  ? 'border-rose-400/85 bg-[#230b0f] text-rose-100 hover:bg-[#331016]'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Flame className="h-5 w-5 text-orange-400" />
              <span className="text-xs font-bold">Barut Fıçısı</span>
              <span className="font-mono-num text-[10px] text-amber-300">
                {barrelCd > 0.05 ? `${barrelCd.toFixed(1)}s` : '+32% Patlama'}
              </span>
            </button>

            <button
              type="button"
              disabled={chargeCd > 0.05}
              onClick={() => handleAction('charge')}
              className={`relative overflow-hidden flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition-transform active:scale-95 ${
                chargeCd <= 0.05
                  ? 'border-cyan-400/80 bg-[#081d29] text-cyan-100 hover:bg-[#0d2c3e]'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Swords className="h-5 w-5 text-cyan-300" />
              <span className="text-xs font-bold">Kaptan Hücumu</span>
              <span className="font-mono-num text-[10px] text-sky-300">
                {chargeCd > 0.05 ? `${chargeCd.toFixed(1)}s` : '+16% Taarruz'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="text-center text-xs font-bold uppercase tracking-wider text-amber-300">
              Zafer! Ödülünü Seç
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onComplete('repair')}
                className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border border-emerald-400/75 bg-emerald-950/65 p-2.5 text-emerald-100 hover:bg-emerald-900/70 transition-transform active:scale-95"
              >
                <Wrench className="h-5 w-5 text-emerald-300" />
                <span className="text-xs font-bold">Gemiyi Tamir Et</span>
                <span className="text-[10px] font-mono-num text-emerald-200">+%55 Gövde & Cephane</span>
              </button>

              <button
                type="button"
                onClick={() => onComplete('gold')}
                className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border border-amber-400/80 bg-amber-950/65 p-2.5 text-amber-100 hover:bg-amber-900/70 transition-transform active:scale-95"
              >
                <Coins className="h-5 w-5 text-amber-300" />
                <span className="text-xs font-bold">Altın Yağmala</span>
                <span className="text-[10px] font-mono-num text-amber-200">+{goldPrize} Altın</span>
              </button>

              <button
                type="button"
                onClick={() => onComplete('recruit')}
                className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border border-cyan-400/80 bg-cyan-950/65 p-2.5 text-cyan-100 hover:bg-cyan-900/70 transition-transform active:scale-95"
              >
                <Anchor className="h-5 w-5 text-cyan-300" />
                <span className="text-xs font-bold">
                  {target.canRecruit ? 'Filoya Kat' : 'Yağmala (+400)'}
                </span>
                <span className="text-[10px] text-cyan-200">
                  {target.canRecruit ? 'Müttefik Eskort' : 'Filo Dolu (3/3)'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
