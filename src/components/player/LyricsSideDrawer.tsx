import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
import { LyricsView } from './LyricsView';
import { X, Maximize2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const LyricsSideDrawer: React.FC = () => {
  const {
    isLyricsOpen,
    setLyricsOpen,
    isNowPlayingOpen,
    setNowPlayingOpen,
    currentSong,
  } = usePlayerStore();

  if (!isLyricsOpen || isNowPlayingOpen || !currentSong) return null;

  const coverUrl = getBestThumbnail(currentSong.thumbnails);
  const meta = getSongDisplayMeta(currentSong);

  return (
    <AnimatePresence>
      <motion.aside
        id="app-lyrics-sidedrawer"
        initial={{ x: '100%', opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="fixed top-3 right-3 bottom-28 z-30 w-[calc(100%-1.5rem)] sm:w-96 md:w-[420px] lg:w-[460px] ios-glass-sheet rounded-3xl flex flex-col text-white overflow-hidden"
      >
        <img
          src={coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="absolute inset-0 bg-[#050810]/72 pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between px-5 py-4 border-b border-white/15 bg-white/[0.04]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={coverUrl}
              alt={meta.title}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover bg-white/10 shadow shrink-0 border border-white/15"
            />
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold tracking-tight truncate text-white" title={meta.title}>
                {meta.title}
              </h3>
              <p className="text-xs font-medium text-white/70 truncate" title={meta.artist}>
                {meta.artist}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setLyricsOpen(false);
                setNowPlayingOpen(true);
              }}
              className="w-9 h-9 rounded-full ios-pill flex items-center justify-center text-white/75 hover:text-white transition-colors"
              title="Buka Layar Penuh"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setLyricsOpen(false)}
              className="w-9 h-9 rounded-full ios-pill flex items-center justify-center text-white/75 hover:text-white transition-colors"
              title="Tutup Lirik"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
          <LyricsView compact={true} />
        </div>
      </motion.aside>
    </AnimatePresence>
  );
};
