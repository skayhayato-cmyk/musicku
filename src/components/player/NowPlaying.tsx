import React, { useState, useEffect, useMemo, useRef } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail, formatTime } from '../../lib/utils';
import { ProgressBar } from './ProgressBar';
import { VolumeControl } from './VolumeControl';
import { LyricsView } from './LyricsView';
import {
  ChevronDown,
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
  Volume2,
  VolumeX,
  Timer,
  Share2,
  MoreVertical,
  X,
  Plus,
  Check,
  Sparkles,
  Smartphone,
  Headphones,
  Maximize2,
  Palette,
  Music2,
  ChevronUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type PlayerTheme = 'obsidian' | 'silver_mist' | 'pure_noir';

export const NowPlaying: React.FC = () => {
  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    seekTo,
    volume,
    setVolume,
    toggleMute,
    isShuffle,
    repeatMode,
    isNowPlayingOpen,
    setNowPlayingOpen,
    togglePlay,
    nextSong,
    previousSong,
    toggleShuffle,
    cycleRepeat,
    queue,
    queueIndex,
    playSong,
    isLyricsOpen,
    setLyricsOpen,
    lyrics,
  } = usePlayerStore();

  const { isLiked, toggleLike } = useLibraryStore();
  const { addToast } = useUIStore();

  // Mode: 'player' (Default Spotify screen), 'lyrics' (full lyrics), 'queue' (queue view)
  const [viewMode, setViewMode] = useState<'player' | 'lyrics' | 'queue'>('player');

  // Theme: Black and white gradient themes
  const [theme, setTheme] = useState<PlayerTheme>(() => {
    const saved = localStorage.getItem('vs_player_theme') as PlayerTheme;
    if (saved === 'obsidian' || saved === 'silver_mist' || saved === 'pure_noir') {
      return saved;
    }
    return 'obsidian';
  });

  // Modal states
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [sleepTimerModalOpen, setSleepTimerModalOpen] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerRemaining, setSleepTimerRemaining] = useState<number | null>(null);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [backgroundTipModalOpen, setBackgroundTipModalOpen] = useState(false);
  const [activeDevice, setActiveDevice] = useState<'speaker' | 'airpods' | 'bluetooth'>('speaker');

  const sleepTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync lyrics view with player store
  useEffect(() => {
    if (isLyricsOpen) {
      setViewMode('lyrics');
    }
  }, [isLyricsOpen]);

  // Persist theme preference
  const handleSetTheme = (newTheme: PlayerTheme) => {
    setTheme(newTheme);
    localStorage.setItem('vs_player_theme', newTheme);
    addToast(
      newTheme === 'silver_mist'
        ? '⚪ Tema Silver Mist Aktif'
        : newTheme === 'pure_noir'
        ? '⬛ Tema Pure Noir Aktif'
        : '🌑 Tema Obsidian Noir Aktif',
      'Tema Pemutar Hitam Putih',
      'info'
    );
  };

  // Sleep Timer Handler
  const startSleepTimer = (minutes: number | 'end_of_track') => {
    if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);

    if (minutes === 'end_of_track') {
      setSleepTimerMinutes(999);
      setSleepTimerRemaining(Math.ceil(duration - currentTime));
      addToast('Timer Tidur Diatur', 'Musik akan mati di akhir lagu ini', 'info');
      setSleepTimerModalOpen(false);
      return;
    }

    const totalSeconds = minutes * 60;
    setSleepTimerMinutes(minutes);
    setSleepTimerRemaining(totalSeconds);
    addToast('Timer Tidur Diatur', `Musik akan mati dalam ${minutes} menit`, 'info');
    setSleepTimerModalOpen(false);

    let remaining = totalSeconds;
    sleepTimerRef.current = setInterval(() => {
      remaining -= 1;
      setSleepTimerRemaining(remaining);
      if (remaining <= 0) {
        if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
        usePlayerStore.getState().togglePlay();
        setSleepTimerMinutes(null);
        setSleepTimerRemaining(null);
        addToast('Timer Tidur', 'Pemutaran dihentikan otomatis', 'info');
      }
    }, 1000);
  };

  const cancelSleepTimer = () => {
    if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
    setSleepTimerMinutes(null);
    setSleepTimerRemaining(null);
    addToast('Timer Tidur Dibatalkan', '', 'info');
    setSleepTimerModalOpen(false);
  };

  // Find active line in synced lyrics for preview card
  const activeLyricText = useMemo(() => {
    if (!lyrics?.syncedLyrics || lyrics.syncedLyrics.length === 0) {
      return lyrics?.plainLyrics ? 'Buka untuk melihat lirik lengkap' : 'Lirik belum tersedia untuk lagu ini';
    }
    let found = lyrics.syncedLyrics[0].text;
    for (const item of lyrics.syncedLyrics) {
      if (currentTime >= item.time) {
        found = item.text;
      } else {
        break;
      }
    }
    return found || '...';
  }, [lyrics, currentTime]);

  if (!isNowPlayingOpen || !currentSong) return null;

  const liked = isLiked(currentSong.videoId);
  const coverUrl = getBestThumbnail(currentSong.thumbnails);
  const upcomingQueue = queue.slice(queueIndex + 1);

  // Black and White Gradient themes
  const getBackgroundStyle = () => {
    if (theme === 'silver_mist') {
      return {
        background:
          'linear-gradient(180deg, #383838 0%, #202020 30%, #0e0e0e 65%, #000000 100%)',
      };
    }
    if (theme === 'pure_noir') {
      return {
        background:
          'linear-gradient(180deg, #1a1a1a 0%, #0c0c0c 45%, #000000 100%)',
      };
    }
    // Default Obsidian
    return {
      background:
        'linear-gradient(180deg, #2a2a2a 0%, #151515 32%, #080808 68%, #000000 100%)',
    };
  };

  const copyShareLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    addToast('Tautan Disalin!', 'Bagikan lagu ini kepada temanmu', 'success');
  };

  return (
    <AnimatePresence>
      <motion.div
        id="app-nowplaying-modal"
        initial={{ opacity: 0, y: '100%' }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: '100%' }}
        transition={{ type: 'spring', damping: 32, stiffness: 280 }}
        style={getBackgroundStyle()}
        className="fixed inset-0 z-50 flex flex-col text-white overflow-hidden select-none"
      >
        {/* Luminous Monochrome Silver & White Ambient Aura */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[120%] h-80 pointer-events-none opacity-30 blur-3xl animate-ambient-breathe"
          style={{
            background:
              'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.05) 50%, transparent 80%)',
          }}
        />
        <div
          className="absolute top-44 left-1/2 -translate-x-1/2 w-[90%] h-64 pointer-events-none opacity-15 blur-2xl animate-ambient-1"
          style={{
            background:
              'radial-gradient(ellipse, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.03) 50%, transparent 80%)',
          }}
        />

        {/* 1. TOP HEADER NAVIGATION */}
        <div className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-3 pb-2 w-full max-w-md md:max-w-4xl lg:max-w-6xl mx-auto">
          {/* Back / Minimize Chevron button */}
          <button
            onClick={() => {
              if (viewMode !== 'player') {
                setViewMode('player');
              } else {
                setNowPlayingOpen(false);
              }
            }}
            className="p-2 -ml-2 text-white/90 hover:text-white transition-transform active:scale-90"
            title="Tutup Pemutar"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          {/* Center Context Header & Monochrome Indicator */}
          <div className="flex flex-col items-center text-center">
            <span className="text-[10px] sm:text-[11px] font-semibold text-white/70 uppercase tracking-wider">
              {viewMode === 'lyrics'
                ? 'Lirik Lagu'
                : viewMode === 'queue'
                ? 'Antrean Memutar'
                : 'Direkomendasikan untukmu'}
            </span>
            <button
              onClick={() => handleSetTheme(theme === 'obsidian' ? 'silver_mist' : theme === 'silver_mist' ? 'pure_noir' : 'obsidian')}
              className="flex items-center gap-1 mt-0.5 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-medium text-white/90 border border-white/15 transition-all active:scale-95"
              title="Ganti Tema Warna Hitam Putih"
            >
              <span className="inline-block w-2 h-2 rounded-full bg-white ring-1 ring-white/50" />
              <span>{theme === 'obsidian' ? 'Obsidian Noir' : theme === 'silver_mist' ? 'Silver Mist' : 'Pure Noir'}</span>
            </button>
          </div>

          {/* Right: More Options ⋮ */}
          <button
            onClick={() => setMoreMenuOpen(true)}
            className="p-2 -mr-2 text-white/90 hover:text-white transition-transform active:scale-90"
            title="Pilihan Lainnya"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>

        {/* MAIN BODY: VIEW SWITCHING */}
        <div className="relative z-10 flex-1 min-h-0 w-full max-w-md md:max-w-4xl lg:max-w-6xl mx-auto px-4 sm:px-6 md:px-8 flex flex-col justify-between overflow-hidden pb-4">
          {/* VIEW 1: SPOTIFY STANDARD NOW PLAYING SCREEN */}
          {viewMode === 'player' && (
            <>
              {/* 1A. HP / MOBILE SINGLE COLUMN VIEW (< md) */}
              <div className="md:hidden flex-1 flex flex-col justify-between py-2 min-h-0">
                {/* Central Album Artwork */}
                <div className="w-full flex items-center justify-center my-auto py-2">
                  <div className="w-full aspect-square max-w-[320px] sm:max-w-[340px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.85)] border border-white/20 relative group bg-[#161a24]">
                    <img
                      src={coverUrl}
                      alt={currentSong.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    {/* Subtle music badge indicator */}
                    <div className="absolute top-3 left-3 w-7 h-7 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white/80 border border-white/10">
                      <Music2 className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>

                {/* Song Information & Actions Row */}
                <div className="w-full flex items-center justify-between mb-4">
                  {/* Left: Song Title + Artist */}
                  <div className="min-w-0 flex-1 pr-3">
                    <h1 className="text-2xl font-black text-white tracking-tight leading-snug truncate">
                      {currentSong.name}
                    </h1>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="w-4 h-4 rounded-full bg-white/20 text-white flex items-center justify-center text-[9px] font-bold">
                        ♪
                      </span>
                      <p className="text-sm font-medium text-white/70 truncate">
                        {currentSong.artist?.name || 'nexamusic'}
                      </p>
                    </div>
                  </div>

                  {/* Right: Dismiss + Plus / Add to Library Buttons */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        addToast('Lagu disembunyikan', currentSong.name, 'info');
                        nextSong();
                      }}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors active:scale-90"
                      title="Lewati / Sembunyikan"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <button
                      onClick={() => {
                        const nowLiked = toggleLike(currentSong);
                        addToast(
                          nowLiked ? 'Ditambahkan ke Koleksi Kamu' : 'Dihapus dari Koleksi',
                          currentSong.name,
                          'success'
                        );
                      }}
                      className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
                        liked
                          ? 'border-white bg-white/25 text-white shadow-[0_0_12px_rgba(255,255,255,0.35)]'
                          : 'border-white/30 hover:border-white text-white hover:bg-white/10'
                      }`}
                      title={liked ? 'Tersimpan di Koleksi' : 'Tambah ke Koleksi'}
                    >
                      {liked ? <Check className="w-5 h-5 text-white stroke-[2.5]" /> : <Plus className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Scrubber / Progress Bar */}
                <div className="w-full mb-3">
                  <ProgressBar showTimers={true} />
                </div>

                {/* Primary Controls Row: Shuffle | Prev | BIG WHITE PLAY | Next | Timer */}
                <div className="flex items-center justify-between w-full px-1 mb-4">
                  <button
                    onClick={toggleShuffle}
                    className={`p-2 transition-colors active:scale-90 ${
                      isShuffle ? 'text-white' : 'text-white/50 hover:text-white'
                    }`}
                    title="Acak Lagu (Shuffle)"
                  >
                    <Shuffle className="w-6 h-6" />
                  </button>

                  <button
                    onClick={previousSong}
                    className="p-2 text-white/90 hover:text-white transition-transform active:scale-90"
                    title="Lagu Sebelumnya"
                  >
                    <SkipBack className="w-8 h-8 fill-current" />
                  </button>

                  <button
                    onClick={togglePlay}
                    className="w-16 h-16 rounded-full bg-white text-black shadow-[0_10px_35px_rgba(255,255,255,0.35)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
                    aria-label={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? (
                      <Pause className="w-8 h-8 fill-black" />
                    ) : (
                      <Play className="w-8 h-8 fill-black ml-1" />
                    )}
                  </button>

                  <button
                    onClick={nextSong}
                    className="p-2 text-white/90 hover:text-white transition-transform active:scale-90"
                    title="Lagu Berikutnya"
                  >
                    <SkipForward className="w-8 h-8 fill-current" />
                  </button>

                  <button
                    onClick={() => setSleepTimerModalOpen(true)}
                    className={`p-2 transition-colors active:scale-90 ${
                      sleepTimerMinutes ? 'text-white' : 'text-white/50 hover:text-white'
                    }`}
                    title="Timer Tidur (Sleep Timer)"
                  >
                    <Timer className="w-6 h-6" />
                  </button>
                </div>

                {/* Bottom Utilities Row: Speaker Route (Left) | Share + Queue (Right) */}
                <div className="flex items-center justify-between w-full pt-1 pb-2 text-xs text-white/70">
                  <button
                    onClick={() => setDeviceModalOpen(true)}
                    className="flex items-center gap-2 hover:text-white transition-colors active:scale-95"
                  >
                    {activeDevice === 'airpods' ? (
                      <Headphones className="w-4 h-4 text-white" />
                    ) : (
                      <Smartphone className="w-4 h-4 text-white" />
                    )}
                    <span className="font-semibold text-[11px] text-white/80">
                      {activeDevice === 'airpods' ? 'AirPods Pro' : 'Speaker Telepon'}
                    </span>
                  </button>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={copyShareLink}
                      className="p-1.5 hover:text-white transition-transform active:scale-90"
                      title="Bagikan Lagu"
                    >
                      <Share2 className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => setViewMode('queue')}
                      className="p-1.5 hover:text-white transition-transform active:scale-90"
                      title="Antrean Lagu"
                    >
                      <ListMusic className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Bottom Synced Lyrics Peek Card */}
                <div
                  onClick={() => setViewMode('lyrics')}
                  className="w-full bg-white/10 hover:bg-white/15 rounded-2xl p-3 sm:p-3.5 border border-white/15 backdrop-blur-md cursor-pointer transition-all active:scale-[0.98] shadow-lg flex items-center justify-between gap-3 mt-1 group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/70 uppercase tracking-wider mb-0.5">
                      <Mic2 className="w-3.5 h-3.5 text-white" />
                      <span>Pratinjau lirik</span>
                    </div>
                    <p className="text-xs font-semibold text-white truncate group-hover:text-zinc-200 transition-colors">
                      {activeLyricText}
                    </p>
                  </div>
                  <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 group-hover:text-white shrink-0">
                    <ChevronUp className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* 1B. TABLET & DESKTOP DUAL-PANE STUDIO LAYOUT (md: and above) */}
              <div className="hidden md:flex flex-1 min-h-0 gap-8 lg:gap-12 py-3 items-stretch">
                {/* Left Column: Cover, Title, Progress, Controls, Volume */}
                <div className="w-5/12 lg:w-4/12 flex flex-col justify-between py-2">
                  {/* Large Album Artwork */}
                  <div className="w-full aspect-square max-w-[320px] lg:max-w-[360px] mx-auto rounded-3xl overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.85)] border border-white/20 relative group bg-[#161a24]">
                    <img
                      src={coverUrl}
                      alt={currentSong.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 w-8 h-8 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white/90 border border-white/15">
                      <Music2 className="w-4 h-4" />
                    </div>
                  </div>

                  {/* Track Info */}
                  <div className="w-full flex items-center justify-between mt-4 mb-2">
                    <div className="min-w-0 flex-1 pr-3">
                      <h1 className="text-xl lg:text-2xl font-black text-white tracking-tight leading-tight truncate">
                        {currentSong.name}
                      </h1>
                      <p className="text-sm font-medium text-white/70 truncate mt-0.5">
                        {currentSong.artist?.name || 'nexamusic'}
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        const nowLiked = toggleLike(currentSong);
                        addToast(
                          nowLiked ? 'Ditambahkan ke Koleksi' : 'Dihapus dari Koleksi',
                          currentSong.name,
                          'success'
                        );
                      }}
                      className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
                        liked
                          ? 'border-white bg-white/25 text-white shadow-[0_0_12px_rgba(255,255,255,0.35)]'
                          : 'border-white/30 hover:border-white text-white hover:bg-white/10'
                      }`}
                      title={liked ? 'Tersimpan di Koleksi' : 'Tambah ke Koleksi'}
                    >
                      {liked ? <Check className="w-4 h-4 text-white stroke-[2.5]" /> : <Plus className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Scrubber */}
                  <div className="w-full mb-3">
                    <ProgressBar showTimers={true} />
                  </div>

                  {/* Playback Controls */}
                  <div className="flex items-center justify-between w-full px-2 mb-3">
                    <button
                      onClick={toggleShuffle}
                      className={`p-2 transition-colors active:scale-90 ${
                        isShuffle ? 'text-white' : 'text-white/50 hover:text-white'
                      }`}
                      title="Acak Lagu"
                    >
                      <Shuffle className="w-5 h-5" />
                    </button>

                    <button
                      onClick={previousSong}
                      className="p-2 text-white/90 hover:text-white transition-transform active:scale-90"
                      title="Lagu Sebelumnya"
                    >
                      <SkipBack className="w-7 h-7 fill-current" />
                    </button>

                    <button
                      onClick={togglePlay}
                      className="w-14 h-14 rounded-full bg-white text-black shadow-[0_10px_35px_rgba(255,255,255,0.35)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
                      aria-label={isPlaying ? 'Jeda' : 'Putar'}
                    >
                      {isPlaying ? (
                        <Pause className="w-7 h-7 fill-black" />
                      ) : (
                        <Play className="w-7 h-7 fill-black ml-1" />
                      )}
                    </button>

                    <button
                      onClick={nextSong}
                      className="p-2 text-white/90 hover:text-white transition-transform active:scale-90"
                      title="Lagu Berikutnya"
                    >
                      <SkipForward className="w-7 h-7 fill-current" />
                    </button>

                    <button
                      onClick={() => setSleepTimerModalOpen(true)}
                      className={`p-2 transition-colors active:scale-90 ${
                        sleepTimerMinutes ? 'text-white' : 'text-white/50 hover:text-white'
                      }`}
                      title="Timer Tidur"
                    >
                      <Timer className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Volume Slider & Device */}
                  <div className="flex items-center justify-between w-full pt-2 border-t border-white/10 text-xs text-white/70">
                    <button
                      onClick={() => setDeviceModalOpen(true)}
                      className="flex items-center gap-2 hover:text-white transition-colors"
                    >
                      {activeDevice === 'airpods' ? (
                        <Headphones className="w-4 h-4 text-white" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-white" />
                      )}
                      <span className="font-semibold text-xs text-white/80">
                        {activeDevice === 'airpods' ? 'AirPods Pro' : 'Speaker Telepon'}
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      <VolumeControl />
                      <button
                        onClick={copyShareLink}
                        className="p-1.5 hover:text-white transition-colors"
                        title="Bagikan Lagu"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setViewMode('queue')}
                        className="p-1.5 hover:text-white transition-colors"
                        title="Antrean Lagu"
                      >
                        <ListMusic className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Synced Lyrics Studio Pane */}
                <div className="w-7/12 lg:w-8/12 flex flex-col h-full bg-black/40 rounded-3xl border border-white/15 backdrop-blur-xl shadow-2xl overflow-hidden p-3">
                  <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 shrink-0">
                    <div className="flex items-center gap-2">
                      <Mic2 className="w-4 h-4 text-white" />
                      <span className="text-xs font-bold text-white tracking-wide">
                        Lirik Karaoke Tersinkron
                      </span>
                    </div>
                    <button
                      onClick={() => setViewMode('lyrics')}
                      className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white/90 font-medium transition-colors"
                      title="Buka Layar Penuh"
                    >
                      <Maximize2 className="w-3.5 h-3.5 inline mr-1" />
                      Layar Penuh
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <LyricsView alignCenterDefault={false} />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* VIEW 2: FULL LYRICS MODE */}
          {viewMode === 'lyrics' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="flex-1 flex flex-col min-h-0 bg-black/50 rounded-3xl border border-white/15 backdrop-blur-xl shadow-2xl overflow-hidden p-2 my-2"
            >
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                <span className="text-xs font-bold text-white/90 flex items-center gap-1.5">
                  <Mic2 className="w-4 h-4 text-white" />
                  <span>Lirik Karaoke Tersinkron</span>
                </span>
                <button
                  onClick={() => setViewMode('player')}
                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white font-medium"
                >
                  Kembali
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <LyricsView alignCenterDefault={true} />
              </div>
            </motion.div>
          )}

          {/* VIEW 3: QUEUE MODE */}
          {viewMode === 'queue' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="flex-1 flex flex-col min-h-0 bg-black/40 rounded-3xl border border-white/15 backdrop-blur-xl shadow-2xl p-4 my-2 overflow-hidden"
            >
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                <p className="text-xs font-bold text-white/80 uppercase tracking-wider">
                  Berikutnya ({upcomingQueue.length})
                </p>
                <button
                  onClick={() => setViewMode('player')}
                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white font-medium"
                >
                  Kembali
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {upcomingQueue.length === 0 ? (
                  <div className="text-center py-12 text-white/40">
                    <ListMusic className="w-10 h-10 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Antrean sedang kosong</p>
                    <p className="text-xs text-white/40">Pilih lagu untuk ditambahkan ke antrean</p>
                  </div>
                ) : (
                  upcomingQueue.map((song, idx) => (
                    <div
                      key={`${song.videoId}-${idx}`}
                      onClick={() => playSong(song)}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/10 cursor-pointer transition-colors"
                    >
                      <span className="w-5 text-center text-xs font-mono text-white/40">
                        {idx + 1}
                      </span>
                      <img
                        src={getBestThumbnail(song.thumbnails)}
                        alt={song.name}
                        className="w-10 h-10 rounded-lg object-cover bg-[#161a24]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate text-white">
                          {song.name}
                        </p>
                        <p className="text-[11px] text-white/60 truncate">
                          {song.artist?.name}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </div>

        {/* MODAL: MORE OPTIONS (⋮) */}
        <AnimatePresence>
          {moreMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
              onClick={() => setMoreMenuOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-[#181a24] rounded-3xl p-5 border border-white/15 shadow-2xl text-white space-y-4"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="font-bold text-sm">Pilihan Pemutar</span>
                  <button onClick={() => setMoreMenuOpen(false)} className="p-1 text-white/60 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Theme Selector: All Black & White Gradients */}
                <div>
                  <label className="text-xs text-white/60 font-semibold block mb-2">Tema Gradient Hitam & Putih</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => handleSetTheme('obsidian')}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        theme === 'obsidian'
                          ? 'border-white bg-white/20 text-white shadow-[0_0_15px_rgba(255,255,255,0.3)]'
                          : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-b from-[#3a3a3a] via-[#1c1c1c] to-[#000000] ring-1 ring-white/50" />
                      <span>Obsidian</span>
                    </button>
                    <button
                      onClick={() => handleSetTheme('silver_mist')}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        theme === 'silver_mist'
                          ? 'border-white bg-white/25 text-white shadow-[0_0_15px_rgba(255,255,255,0.4)]'
                          : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-b from-[#606060] via-[#2d2d2d] to-[#0a0a0a] ring-1 ring-white/60" />
                      <span>Silver Mist</span>
                    </button>
                    <button
                      onClick={() => handleSetTheme('pure_noir')}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        theme === 'pure_noir'
                          ? 'border-white bg-white/20 text-white shadow-[0_0_15px_rgba(255,255,255,0.3)]'
                          : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-b from-[#222222] via-[#0f0f0f] to-[#000000] border border-white/40" />
                      <span>Pure Noir</span>
                    </button>
                  </div>
                </div>

                {/* Quick actions */}
                <div className="space-y-1 pt-1">
                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSleepTimerModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 text-left text-sm font-medium"
                  >
                    <Timer className="w-5 h-5 text-white" />
                    <span>Timer Tidur</span>
                    {sleepTimerMinutes && (
                      <span className="ml-auto text-xs px-2 py-0.5 rounded-full bg-white/20 text-white font-semibold">
                        Aktif
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setViewMode('lyrics');
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 text-left text-sm font-medium"
                  >
                    <Mic2 className="w-5 h-5 text-white/80" />
                    <span>Lirik Lengkap</span>
                  </button>

                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      copyShareLink();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 text-left text-sm font-medium"
                  >
                    <Share2 className="w-5 h-5 text-white/80" />
                    <span>Bagikan Lagu</span>
                  </button>

                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setBackgroundTipModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/10 text-left text-sm font-medium border-t border-white/10 mt-1 pt-3"
                  >
                    <Smartphone className="w-5 h-5 text-emerald-400" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-white">Putar di Latar Belakang</span>
                      <span className="text-[11px] text-white/60">Panduan saat layar mati / keluar PWA</span>
                    </div>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: BACKGROUND PLAYBACK TIPS */}
        <AnimatePresence>
          {backgroundTipModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
              onClick={() => setBackgroundTipModalOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-gradient-to-b from-[#222222] to-[#101010] rounded-3xl p-5 border border-white/15 shadow-2xl text-white space-y-4"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-emerald-400" />
                    <span className="font-bold text-sm">Putar di Layar Kunci & Latar Belakang</span>
                  </div>
                  <button onClick={() => setBackgroundTipModalOpen(false)} className="p-1 text-white/60 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3 text-xs text-white/80 leading-relaxed">
                  <div className="p-3 bg-white/5 rounded-2xl border border-white/10 flex gap-3 items-start">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 font-bold text-xs mt-0.5">
                      1
                    </div>
                    <div>
                      <p className="font-semibold text-white">Tekan Play di Bar Notifikasi</p>
                      <p className="text-white/60 mt-0.5">
                        Di smartphone (Android & iOS), sistem otomatis menjeda media saat beralih aplikasi. Cukup tarik bar notifikasi HP Anda dan tekan tombol <strong>Play (▶)</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-white/5 rounded-2xl border border-white/10 flex gap-3 items-start">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 font-bold text-xs mt-0.5">
                      2
                    </div>
                    <div>
                      <p className="font-semibold text-white">Layar Kunci Tetap Berputar</p>
                      <p className="text-white/60 mt-0.5">
                        Setelah menekan Play dari notifikasi, lagu akan terus berputar meskipun layar HP dimatikan atau Anda membuka WhatsApp, Instagram, dll.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-white/5 rounded-2xl border border-white/10 flex gap-3 items-start">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 font-bold text-xs mt-0.5">
                      3
                    </div>
                    <div>
                      <p className="font-semibold text-white">Kontrol Penuh Media</p>
                      <p className="text-white/60 mt-0.5">
                        Anda dapat menjeda, melanjutkan, dan memutar lagu selanjutnya langsung dari layar kunci HP Anda.
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setBackgroundTipModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-white text-black font-semibold text-xs hover:bg-white/90 transition-colors"
                >
                  Mengerti
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: SLEEP TIMER */}
        <AnimatePresence>
          {sleepTimerModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
              onClick={() => setSleepTimerModalOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-gradient-to-b from-[#222222] to-[#101010] rounded-3xl p-5 border border-white/15 shadow-2xl text-white space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Timer className="w-5 h-5 text-white" />
                    <span className="font-bold text-sm">Timer Tidur</span>
                  </div>
                  <button onClick={() => setSleepTimerModalOpen(false)} className="p-1 text-white/60 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-white/60">
                  Pilih durasi untuk mematikan musik secara otomatis saat kamu tertidur:
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => startSleepTimer(mins)}
                      className={`p-3 rounded-xl border text-sm font-bold transition-all ${
                        sleepTimerMinutes === mins
                          ? 'border-white bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.4)]'
                          : 'border-white/10 bg-white/5 hover:bg-white/10 text-white'
                      }`}
                    >
                      {mins} Menit
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => startSleepTimer('end_of_track')}
                  className="w-full p-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm font-bold text-white text-center"
                >
                  Di Akhir Lagu Ini
                </button>

                {sleepTimerMinutes && (
                  <button
                    onClick={cancelSleepTimer}
                    className="w-full p-2.5 rounded-xl text-xs font-semibold text-zinc-300 hover:bg-white/10 text-center transition-colors"
                  >
                    Matikan Timer Tidur
                  </button>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: AUDIO OUTPUT DEVICE */}
        <AnimatePresence>
          {deviceModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
              onClick={() => setDeviceModalOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-gradient-to-b from-[#222222] to-[#101010] rounded-3xl p-5 border border-white/15 shadow-2xl text-white space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="font-bold text-sm">Hubungkan ke Perangkat</span>
                  <button onClick={() => setDeviceModalOpen(false)} className="p-1 text-white/60 hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-2">
                  <button
                    onClick={() => {
                      setActiveDevice('speaker');
                      setDeviceModalOpen(false);
                      addToast('Audio aktif di Speaker Telepon', '', 'info');
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                      activeDevice === 'speaker'
                        ? 'border-white bg-white/20 text-white shadow-[0_0_12px_rgba(255,255,255,0.3)]'
                        : 'border-white/10 bg-white/5 hover:bg-white/10 text-white'
                    }`}
                  >
                    <Smartphone className="w-5 h-5" />
                    <div className="text-left">
                      <p className="text-xs font-bold">Speaker Telepon</p>
                      <p className="text-[10px] text-white/50">Perangkat saat ini</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setActiveDevice('airpods');
                      setDeviceModalOpen(false);
                      addToast('Terhubung ke AirPods Pro', 'Lossless Audio 2.0', 'success');
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                      activeDevice === 'airpods'
                        ? 'border-white bg-white/20 text-white shadow-[0_0_12px_rgba(255,255,255,0.3)]'
                        : 'border-white/10 bg-white/5 hover:bg-white/10 text-white'
                    }`}
                  >
                    <Headphones className="w-5 h-5" />
                    <div className="text-left">
                      <p className="text-xs font-bold">AirPods Pro</p>
                      <p className="text-[10px] text-white/50">Bluetooth Audio</p>
                    </div>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AnimatePresence>
  );
};
