import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { getSongDisplayMeta } from '../../lib/utils';
import { Play, X } from 'lucide-react';

export const AutoplayBanner: React.FC = () => {
  const { isAutoplayBlocked, currentSong, resumeAutoplay, dismissAutoplayBanner } =
    usePlayerStore();

  if (!isAutoplayBlocked || !currentSong) return null;
  const meta = getSongDisplayMeta(currentSong);

  return (
    <div className="fixed bottom-32 md:bottom-28 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md ios-glass-sheet text-white px-4 py-3 rounded-3xl flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-full bg-sky-400/20 border border-sky-300/30 text-sky-200 flex items-center justify-center shrink-0">
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-sky-200 tracking-wider uppercase">
            Sesi Audio Tertunda
          </p>
          <p className="text-xs text-white/70 truncate">
            Klik Lanjutkan untuk memutar <span className="font-display font-bold text-white">{meta.title}</span> · {meta.artist}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={resumeAutoplay}
          className="px-3.5 min-h-[36px] bg-white hover:bg-white/90 text-[#070a12] text-xs font-bold rounded-full transition-all shadow-md active:scale-95"
        >
          Lanjutkan
        </button>
        <button
          onClick={dismissAutoplayBanner}
          className="w-8 h-8 rounded-full text-white/65 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center"
          aria-label="Tutup"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
