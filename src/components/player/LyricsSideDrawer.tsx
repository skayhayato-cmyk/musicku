import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { getBestThumbnail } from '../../lib/utils';
import { LyricsView } from './LyricsView';
import { X, Maximize2, Disc } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const LyricsSideDrawer: React.FC = () => {
  const {
    isLyricsOpen,
    setLyricsOpen,
    isNowPlayingOpen,
    setNowPlayingOpen,
    currentSong,
  } = usePlayerStore();

  // If now playing fullscreen is open, the fullscreen NowPlaying handles lyrics
  if (!isLyricsOpen || isNowPlayingOpen || !currentSong) return null;

  const coverUrl = getBestThumbnail(currentSong.thumbnails);

  return (
    <AnimatePresence>
      <motion.aside
        id="app-lyrics-sidedrawer"
        initial={{ x: '100%', opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="fixed top-0 right-0 bottom-24 z-30 w-full sm:w-96 md:w-[420px] lg:w-[480px] bg-[#141414]/95 backdrop-blur-2xl border-l border-white/10 shadow-2xl flex flex-col text-white overflow-hidden"
      >
        {/* Dynamic ambient background glow */}
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20 blur-3xl pointer-events-none"
          style={{ backgroundImage: `url(${coverUrl})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-[#121212] pointer-events-none" />

        {/* Drawer Header */}
        <div className="relative z-10 flex items-center justify-between px-5 py-4 border-b border-white/10 bg-black/30 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={coverUrl}
              alt={currentSong.name}
              className="w-10 h-10 rounded-lg object-cover bg-[#242424] shadow shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate text-white">
                {currentSong.name}
              </h3>
              <p className="text-xs text-white/60 truncate">
                {currentSong.artist?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setLyricsOpen(false);
                setNowPlayingOpen(true);
              }}
              className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors"
              title="Expand to Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setLyricsOpen(false)}
              className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors"
              title="Close Lyrics Panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Lyrics Body */}
        <div className="relative z-10 flex-1 min-h-0 overflow-hidden">
          <LyricsView compact={true} />
        </div>
      </motion.aside>
    </AnimatePresence>
  );
};
