import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail } from '../../lib/utils';
import { ProgressBar } from '../player/ProgressBar';
import { VolumeControl } from '../player/VolumeControl';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  ListMusic,
  Mic2,
  Maximize2,
  Disc3,
} from 'lucide-react';

export const PlayerBar: React.FC = () => {
  const {
    currentSong,
    isPlaying,
    togglePlay,
    nextSong,
    previousSong,
    isShuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeat,
    setNowPlayingOpen,
    isQueueOpen,
    setQueueOpen,
    isLyricsOpen,
    setLyricsOpen,
  } = usePlayerStore();

  const { isLiked, toggleLike } = useLibraryStore();
  const { addToast } = useUIStore();

  if (!currentSong) {
    return (
      <footer
        id="app-playerbar"
        className="hidden md:flex sticky bottom-0 z-40 ios-glass border-t border-white/10 px-6 py-3 items-center justify-between text-xs text-white/50 select-none shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] flex items-center justify-center text-white/40 border border-white/10">
            <Disc3 className="w-5 h-5 animate-rotate-slow" />
          </div>
          <div>
            <p className="font-semibold text-white/80">No track playing</p>
            <p className="text-[11px] text-white/40">Select any song to start streaming</p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-3">
          <VolumeControl />
        </div>
      </footer>
    );
  }

  const liked = isLiked(currentSong.videoId);
  const coverUrl = getBestThumbnail(currentSong.thumbnails);

  const handleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nowLiked = toggleLike(currentSong);
    addToast(
      nowLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs',
      currentSong.name,
      'success'
    );
  };

  const handleLyricsClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.innerWidth < 768) {
      setLyricsOpen(true);
      setNowPlayingOpen(true);
    } else {
      setLyricsOpen(!isLyricsOpen);
    }
  };

  return (
    <>
      {/* 1. Mobile Floating Liquid Capsule Player (Directly from Image 1) */}
      <div className="md:hidden fixed bottom-[4.25rem] left-0 right-0 z-30 px-3 pointer-events-none flex justify-center">
        <div
          id="app-mobile-floating-player"
          onClick={() => setNowPlayingOpen(true)}
          className="pointer-events-auto w-full max-w-sm ios-floating-player rounded-2xl p-2 sm:p-2.5 flex items-center justify-between gap-3 shadow-2xl border border-white/15 cursor-pointer relative overflow-hidden transition-transform active:scale-[0.99]"
        >
          {/* Track Cover & Info */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="relative shrink-0">
              <img
                src={coverUrl}
                alt={currentSong.name}
                className="w-11 h-11 rounded-xl object-cover bg-[#161a24] shadow-md border border-white/10"
                loading="lazy"
                decoding="async"
              />
              {isPlaying && (
                <span className="absolute bottom-1 right-1 flex items-end gap-0.5 bg-black/75 backdrop-blur-sm p-1 rounded-md">
                  <span className="w-0.5 bg-white rounded-full animate-equalizer-1" />
                  <span className="w-0.5 bg-white rounded-full animate-equalizer-2" />
                  <span className="w-0.5 bg-white rounded-full animate-equalizer-3" />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate leading-tight">
                {currentSong.name}
              </p>
              <p className="text-[10px] text-white/60 truncate mt-0.5">
                {currentSong.artist?.name}
              </p>
            </div>
          </div>

          {/* Mobile Right Controls: Like + Play */}
          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={handleLike}
              className="p-2 text-white/50 hover:text-white transition-transform active:scale-90"
              title="Like"
            >
              <Heart
                className={`w-4 h-4 ${
                  liked ? 'fill-white text-white' : 'text-white/60'
                }`}
              />
            </button>

            <button
              onClick={handleLyricsClick}
              className={`p-2 rounded-lg transition-colors ${
                isLyricsOpen ? 'text-white' : 'text-white/60 hover:text-white'
              }`}
              title="Lyrics"
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              onClick={togglePlay}
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-black" />
              ) : (
                <Play className="w-4 h-4 fill-black ml-0.5" />
              )}
            </button>
          </div>

          {/* Mini progress line at bottom of floating capsule */}
          <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-white/10">
            <ProgressBar showTimers={false} miniOnly={true} />
          </div>
        </div>
      </div>

      {/* 2. Tablet & Desktop Sticky Player Bar */}
      <footer
        id="app-playerbar"
        className="hidden md:flex sticky bottom-0 z-40 ios-glass border-t border-white/10 px-6 py-2.5 select-none shadow-2xl transition-all"
      >
        <div className="flex items-center justify-between gap-4 w-full">
          {/* Left: Track Information */}
          <div className="flex items-center gap-3 min-w-0 w-1/4 max-w-xs">
            <div
              onClick={() => setNowPlayingOpen(true)}
              className="relative group cursor-pointer shrink-0"
            >
              <img
                src={coverUrl}
                alt={currentSong.name}
                className="w-12 h-12 rounded-xl object-cover bg-[#161a24] shadow group-hover:opacity-85 transition-opacity border border-white/10"
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 rounded-xl flex items-center justify-center transition-opacity">
                <Maximize2 className="w-4 h-4 text-white" />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p
                onClick={() => setNowPlayingOpen(true)}
                className="text-sm font-bold text-white truncate cursor-pointer hover:underline"
                title={currentSong.name}
              >
                {currentSong.name}
              </p>
              <p className="text-xs text-white/60 truncate mt-0.5 hover:underline cursor-pointer">
                {currentSong.artist?.name}
              </p>
            </div>

            <button
              onClick={handleLike}
              className="p-1.5 transition-transform active:scale-90 shrink-0"
              title={liked ? 'Unlike' : 'Like'}
            >
              <Heart
                className={`w-4 h-4 ${
                  liked ? 'fill-white text-white' : 'text-white/50 hover:text-white'
                }`}
              />
            </button>
          </div>

          {/* Center: Playback Controls & Progress Bar */}
          <div className="flex flex-col items-center max-w-xl w-full flex-1">
            {/* Control Buttons */}
            <div className="flex items-center gap-5 sm:gap-6 mb-1">
              {/* Shuffle */}
              <button
                onClick={toggleShuffle}
                className={`p-1.5 transition-colors ${
                  isShuffle ? 'text-white' : 'text-white/50 hover:text-white'
                }`}
                title="Shuffle"
              >
                <Shuffle className="w-4 h-4" />
              </button>

              {/* Previous */}
              <button
                onClick={previousSong}
                className="text-white/80 hover:text-white transition-colors p-1 active:scale-95"
                title="Previous"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              {/* Play / Pause */}
              <button
                onClick={togglePlay}
                className="w-10 h-10 rounded-full bg-white hover:bg-white/90 text-black flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl shadow-white/10"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-black" />
                ) : (
                  <Play className="w-5 h-5 fill-black ml-0.5" />
                )}
              </button>

              {/* Next */}
              <button
                onClick={nextSong}
                className="text-white/80 hover:text-white transition-colors p-1 active:scale-95"
                title="Next"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>

              {/* Repeat */}
              <button
                onClick={cycleRepeat}
                className={`p-1.5 transition-colors ${
                  repeatMode !== 'off' ? 'text-white' : 'text-white/50 hover:text-white'
                }`}
                title={`Repeat: ${repeatMode}`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Progress Bar with scrubber */}
            <div className="w-full">
              <ProgressBar showTimers={true} />
            </div>
          </div>

          {/* Right: Auxiliary Controls (Lyrics, Queue, Volume, Fullscreen) */}
          <div className="flex items-center justify-end gap-2 md:gap-3 w-1/4 max-w-xs">
            {/* Lyrics Button */}
            <button
              onClick={handleLyricsClick}
              className={`p-2 rounded-xl transition-all ${
                isLyricsOpen
                  ? 'bg-white/20 text-white border border-white/30 shadow-[0_0_12px_rgba(255,255,255,0.2)]'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
              title="Lyrics Panel (L)"
            >
              <Mic2 className="w-4 h-4" />
            </button>

            {/* Queue Button */}
            <button
              onClick={() => setQueueOpen(!isQueueOpen)}
              className={`p-2 rounded-xl transition-all ${
                isQueueOpen
                  ? 'bg-white/20 text-white border border-white/30 shadow-[0_0_12px_rgba(255,255,255,0.2)]'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              }`}
              title="Queue (Q)"
            >
              <ListMusic className="w-4 h-4" />
            </button>

            {/* Volume Slider */}
            <div className="hidden lg:block">
              <VolumeControl />
            </div>

            {/* Fullscreen Expand Button */}
            <button
              onClick={() => setNowPlayingOpen(true)}
              className="p-2 text-white/60 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
              title="Now Playing Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
