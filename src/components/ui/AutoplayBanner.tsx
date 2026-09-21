import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { Play, X } from 'lucide-react';

export const AutoplayBanner: React.FC = () => {
  const { isAutoplayBlocked, currentSong, resumeAutoplay, dismissAutoplayBanner } =
    usePlayerStore();

  if (!isAutoplayBlocked || !currentSong) return null;

  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md bg-zinc-900/95 border border-amber-500/40 text-white px-4 py-3 rounded-2xl shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-amber-300 tracking-wide uppercase">
            Sesi Audio Tertunda
          </p>
          <p className="text-xs text-zinc-300 truncate">
            Klik Lanjutkan untuk memutar <span className="font-medium text-white">{currentSong.name}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={resumeAutoplay}
          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold rounded-xl transition-all shadow-md active:scale-95"
        >
          Lanjutkan
        </button>
        <button
          onClick={dismissAutoplayBanner}
          className="p-1 text-zinc-400 hover:text-white transition-colors rounded-lg"
          aria-label="Tutup"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
