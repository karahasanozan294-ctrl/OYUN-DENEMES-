import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed top-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/92 px-3 py-1.5 text-[11px] font-semibold text-amber-100 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 text-amber-300 shrink-0" />
      <span>Çevrimdışı Mod — Önbellekten oynanıyor</span>
    </div>
  );
};
