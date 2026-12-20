import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          void install();
        }}
        className={
          compact
            ? 'flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-950/88 px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-bold text-emerald-100 hover:bg-emerald-900/90 transition-colors whitespace-nowrap'
            : 'flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600/90 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors'
        }
        title="Ana Ekrana Yükle (Tam Ekran Uygulama)"
      >
        <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Uygulamayı Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowIOSGuide(true);
          }}
          className={
            compact
              ? 'flex min-h-[38px] min-w-[38px] items-center justify-center gap-1 rounded-xl border border-emerald-400/45 bg-emerald-950/88 px-2 py-1 text-[11px] font-bold text-emerald-100 hover:bg-emerald-900/90 transition-colors whitespace-nowrap'
              : 'flex w-full min-h-[38px] items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-950/75 px-3 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-900/80 transition-colors'
          }
          title="iPhone / iPad Ana Ekrana Ekle"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>Yükle</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-amber-500/35 bg-[#081523] p-5 text-slate-100 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-amber-100">
                  Ana Ekrana Ekle
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300"
                  aria-label="Kapat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                1. Safari alt çubuğundaki <strong className="text-amber-200">Paylaş</strong> simgesine dokun.
                <br />
                2. Aşağı kaydırıp <strong className="text-amber-200">Ana Ekrana Ekle</strong> seçeneğini seç.
                <br />
                3. Oyun tam ekran uygulama olarak açılacaktır.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[40px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
