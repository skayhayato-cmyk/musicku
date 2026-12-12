import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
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
        className="hidden md:flex sticky bottom-0 z-40 ios-glass rounded-3xl px-5 py-3 items-center justify-between text-xs text-white/60 select-none"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-white/[0.08] flex items-center justify-center text-white/50 border border-white/15">
            <Disc3 className="w-5 h-5 animate-rotate-slow" />
          </div>
          <div>
            <p className="font-semibold text-white/90">Belum ada lagu diputar</p>
            <p className="text-[11px] text-white/50">Pilih lagu apa saja untuk mulai mendengarkan</p>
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
  const meta = getSongDisplayMeta(currentSong);

  const handleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nowLiked = toggleLike(currentSong);
    addToast(
      nowLiked ? 'Ditambahkan ke Lagu Disukai' : 'Dihapus dari Lagu Disukai',
      meta.title,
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
      {/* Mobile Floating Liquid Glass Mini-Player */}
      <div className="md:hidden fixed bottom-[4.5rem] left-0 right-0 z-30 px-3 pointer-events-none flex justify-center">
        <div
          id="app-mobile-floating-player"
          onClick={() => setNowPlayingOpen(true)}
          className="pointer-events-auto w-full max-w-md ios-floating-player rounded-2xl p-2 flex items-center justify-between gap-2.5 cursor-pointer relative overflow-hidden transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="relative shrink-0">
              <img
                src={coverUrl}
                alt={meta.title}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover bg-white/10 shadow-md border border-white/15"
                loading="lazy"
                decoding="async"
              />
              {isPlaying && (
                <span className="absolute bottom-0.5 right-0.5 flex items-end gap-0.5 bg-black/75 p-1 rounded-md">
                  <span className="w-0.5 bg-white rounded-full animate-equalizer-1" />
                  <span className="w-0.5 bg-white rounded-full animate-equalizer-2" />
                  <span className="w-0.5 bg-white rounded-full animate-equalizer-3" />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-bold text-white tracking-tight truncate leading-tight" title={meta.title}>
                {meta.title}
              </p>
              <p className="text-[11px] font-medium text-white/70 truncate mt-0.5" title={meta.artist}>
                {meta.artist}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={handleLike}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white/70 hover:text-white ios-btn-120 rounded-full"
              title="Suka"
              aria-label="Like"
            >
              <Heart
                className={`w-4 h-4 ${liked ? 'fill-white text-white' : 'text-white/70'}`}
              />
            </button>

            <button
              onClick={handleLyricsClick}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full ios-btn-120 ${
                isLyricsOpen ? 'text-white bg-white/15' : 'text-white/70 hover:text-white'
              }`}
              title="Lirik"
              aria-label="Lyrics"
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              onClick={togglePlay}
              className="w-10 h-10 rounded-full ios-pill-active flex items-center justify-center ios-btn-120"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-slate-950 text-slate-950" />
              ) : (
                <Play className="w-4 h-4 fill-slate-950 text-slate-950 ml-0.5" />
              )}
            </button>
          </div>

          {/* Mini progress indicator */}
          <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10">
            <ProgressBar showTimers={false} miniOnly={true} />
          </div>
        </div>
      </div>

      {/* Tablet & Desktop Floating Clear Liquid Glass Player Bar */}
      <footer
        id="app-playerbar"
        className="hidden md:flex sticky bottom-0 z-40 ios-glass rounded-3xl px-5 py-2.5 select-none transition-all"
      >
        <div className="flex items-center justify-between gap-4 w-full">
          {/* Left: Track Info */}
          <div className="flex items-center gap-3 min-w-0 w-1/4 max-w-xs">
            <div
              onClick={() => setNowPlayingOpen(true)}
              className="relative group cursor-pointer shrink-0 ios-btn-120"
            >
              <img
                src={coverUrl}
                alt={meta.title}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-2xl object-cover bg-white/10 shadow-md group-hover:opacity-90 transition-opacity border border-white/25"
              />
              <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 rounded-2xl flex items-center justify-center transition-opacity">
                <Maximize2 className="w-4 h-4 text-white" />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p
                onClick={() => setNowPlayingOpen(true)}
                className="font-display text-sm font-bold text-white tracking-tight truncate cursor-pointer hover:underline"
                title={meta.title}
              >
                {meta.title}
              </p>
              <p className="text-xs font-medium text-white/70 truncate mt-0.5" title={meta.artist}>
                {meta.artist}
              </p>
            </div>

            <button
              onClick={handleLike}
              className="w-9 h-9 rounded-full hover:bg-white/12 flex items-center justify-center ios-btn-120 shrink-0"
              title={liked ? 'Hapus suka' : 'Suka'}
            >
              <Heart
                className={`w-4 h-4 ${
                  liked ? 'fill-white text-white' : 'text-white/60 hover:text-white'
                }`}
              />
            </button>
          </div>

          {/* Center: Playback Controls & Progress */}
          <div className="flex flex-col items-center max-w-xl w-full flex-1">
            <div className="flex items-center gap-5 sm:gap-6 mb-1">
              <button
                onClick={toggleShuffle}
                className={`p-1.5 rounded-full ios-btn-120 ${
                  isShuffle ? 'text-sky-200 bg-white/12' : 'text-white/60 hover:text-white'
                }`}
                title="Acak (Shuffle)"
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                onClick={previousSong}
                className="text-white/85 hover:text-white p-1.5 rounded-full hover:bg-white/10 ios-btn-120"
                title="Sebelumnya"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <button
                onClick={togglePlay}
                className="w-10 h-10 rounded-full ios-pill-active flex items-center justify-center hover:scale-105 ios-btn-120"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-slate-950 text-slate-950" />
                ) : (
                  <Play className="w-5 h-5 fill-slate-950 text-slate-950 ml-0.5" />
                )}
              </button>

              <button
                onClick={nextSong}
                className="text-white/85 hover:text-white p-1.5 rounded-full hover:bg-white/10 ios-btn-120"
                title="Berikutnya"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>

              <button
                onClick={cycleRepeat}
                className={`p-1.5 rounded-full ios-btn-120 ${
                  repeatMode !== 'off' ? 'text-sky-200 bg-white/12' : 'text-white/60 hover:text-white'
                }`}
                title={`Ulang: ${repeatMode}`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4" />
                ) : (
                  <Repeat className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="w-full">
              <ProgressBar showTimers={true} />
            </div>
          </div>

          {/* Right: Auxiliary Controls */}
          <div className="flex items-center justify-end gap-2 md:gap-2.5 w-1/4 max-w-xs">
            <button
              onClick={handleLyricsClick}
              className={`p-2 rounded-full transition-all ${
                isLyricsOpen
                  ? 'ios-pill-active'
                  : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Lirik (L)"
            >
              <Mic2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => setQueueOpen(!isQueueOpen)}
              className={`p-2 rounded-full transition-all ${
                isQueueOpen
                  ? 'ios-pill-active'
                  : 'text-white/65 hover:text-white hover:bg-white/10'
              }`}
              title="Antrean (Q)"
            >
              <ListMusic className="w-4 h-4" />
            </button>

            <div className="hidden lg:block">
              <VolumeControl />
            </div>

            <button
              onClick={() => setNowPlayingOpen(true)}
              className="p-2 text-white/65 hover:text-white hover:bg-white/10 rounded-full transition-colors"
              title="Layar Penuh"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
