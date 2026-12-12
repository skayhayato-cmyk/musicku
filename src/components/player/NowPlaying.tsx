import React, { useState, useEffect, useMemo, useRef } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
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
  ListMusic,
  Mic2,
  Timer,
  Share2,
  MoreVertical,
  X,
  Plus,
  Check,
  Smartphone,
  Headphones,
  Maximize2,
  Music2,
  ChevronUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type PlayerTheme = 'obsidian' | 'silver_mist' | 'pure_noir';

export const NowPlaying: React.FC = () => {
  const {
    currentSong,
    isPlaying,
    streamSource,
    currentTime,
    duration,
    isShuffle,
    isNowPlayingOpen,
    setNowPlayingOpen,
    togglePlay,
    nextSong,
    previousSong,
    toggleShuffle,
    queue,
    queueIndex,
    playSong,
    isLyricsOpen,
    lyrics,
    isLoadingLyrics,
  } = usePlayerStore();

  const { isLiked, toggleLike } = useLibraryStore();
  const { addToast } = useUIStore();

  const [viewMode, setViewMode] = useState<'player' | 'lyrics' | 'queue'>('player');

  const [theme, setTheme] = useState<PlayerTheme>(() => {
    const saved = localStorage.getItem('vs_player_theme') as PlayerTheme;
    if (saved === 'obsidian' || saved === 'silver_mist' || saved === 'pure_noir') {
      return saved;
    }
    return 'obsidian';
  });

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [sleepTimerModalOpen, setSleepTimerModalOpen] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [sleepTimerRemaining, setSleepTimerRemaining] = useState<number | null>(null);
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [backgroundTipModalOpen, setBackgroundTipModalOpen] = useState(false);
  const [activeDevice, setActiveDevice] = useState<'speaker' | 'airpods' | 'bluetooth'>('speaker');

  const sleepTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isLyricsOpen) {
      setViewMode('lyrics');
    }
  }, [isLyricsOpen]);

  useEffect(() => {
    return () => {
      if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
    };
  }, []);

  const handleSetTheme = (newTheme: PlayerTheme) => {
    setTheme(newTheme);
    localStorage.setItem('vs_player_theme', newTheme);
    addToast(
      newTheme === 'silver_mist'
        ? 'Frosted Ice Glass Aktif'
        : newTheme === 'pure_noir'
        ? 'Midnight Crystal Aktif'
        : 'Deep Sapphire Glass Aktif',
      'Tema iOS Liquid Glass',
      'info'
    );
  };

  const startSleepTimer = (minutes: number | 'end_of_track') => {
    if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);

    if (minutes === 'end_of_track') {
      setSleepTimerMinutes(999);
      setSleepTimerRemaining(Math.max(1, Math.ceil(duration - currentTime)));
      addToast('Timer Tidur Diatur', 'Musik akan berhenti di akhir lagu ini', 'info');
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
    addToast('Timer Tidur Dibatalkan', undefined, 'info');
    setSleepTimerModalOpen(false);
  };

  const activeLyricText = useMemo(() => {
    if (isLoadingLyrics) {
      return 'Memuat lirik lagu...';
    }
    if (!lyrics?.syncedLyrics || lyrics.syncedLyrics.length === 0) {
      return lyrics?.plainLyrics ? 'Buka untuk melihat lirik lengkap' : 'Lirik belum tersedia · Ketuk untuk cari';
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
  }, [lyrics, currentTime, isLoadingLyrics]);

  if (!isNowPlayingOpen || !currentSong) return null;

  const liked = isLiked(currentSong.videoId);
  const coverUrl = getBestThumbnail(currentSong.thumbnails);
  const songMeta = getSongDisplayMeta(currentSong);
  const upcomingQueue = queue.slice(queueIndex + 1);

  const getOverlayGradient = () => {
    if (theme === 'silver_mist') {
      return 'linear-gradient(180deg, rgba(255, 255, 255, 0.14) 0%, rgba(15, 23, 42, 0.42) 45%, rgba(5, 8, 16, 0.68) 100%)';
    }
    if (theme === 'pure_noir') {
      return 'linear-gradient(180deg, rgba(10, 14, 24, 0.48) 0%, rgba(5, 8, 16, 0.65) 55%, rgba(4, 6, 12, 0.80) 100%)';
    }
    return 'linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(10, 16, 30, 0.48) 45%, rgba(5, 8, 16, 0.72) 100%)';
  };

  const copyShareLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    addToast('Tautan Disalin', 'Bagikan lagu ini kepada temanmu', 'success');
  };

  return (
    <AnimatePresence>
      <motion.div
        id="app-nowplaying-modal"
        initial={{ opacity: 0, y: '100%' }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: '100%' }}
        transition={{ type: 'spring', damping: 32, stiffness: 280 }}
        className="fixed inset-0 z-50 flex flex-col text-white overflow-hidden select-none bg-[#050810]"
      >
        {/* Zero-Blur Crystal Artwork Backdrop with Balanced Contrast Veil */}
        <img
          src={coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: getOverlayGradient() }}
        />

        {/* Clear Optical Rim Specular Highlight */}
        <div
          className="absolute -top-16 left-1/2 -translate-x-1/2 w-[110%] h-56 pointer-events-none opacity-40"
          style={{
            background:
              'radial-gradient(ellipse at top, rgba(255, 255, 255, 0.20) 0%, rgba(186, 230, 253, 0.10) 45%, transparent 75%)',
          }}
        />

        {/* 1. TOP HEADER NAVIGATION */}
        {viewMode !== 'lyrics' && (
          <div className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-4 pb-2 w-full max-w-md md:max-w-4xl lg:max-w-6xl mx-auto">
            <button
              onClick={() => {
                if (viewMode !== 'player') {
                  setViewMode('player');
                } else {
                  setNowPlayingOpen(false);
                }
              }}
              className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/90 hover:text-white transition-transform active:scale-90"
              title="Tutup Pemutar"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center text-center min-w-0 max-w-[65%]">
              <span className="text-[10px] sm:text-[11px] font-medium text-white/65 tracking-wide uppercase">
                {viewMode === 'queue'
                  ? 'Antrean Memutar'
                  : streamSource?.startsWith('applecloud')
                  ? 'AppleCloud · Latar Belakang Aktif'
                  : streamSource === 'audius-mp3'
                  ? 'Cloud Stream · Latar Belakang Aktif'
                  : streamSource === 'ytmusic-iframe'
                  ? 'YouTube · Layar Harus Menyala'
                  : 'Sedang Diputar'}
              </span>
              <span className="font-display text-xs sm:text-sm font-bold text-white tracking-tight truncate w-full">
                {viewMode === 'queue'
                  ? `${upcomingQueue.length} Lagu Berikutnya`
                  : `${songMeta.title} · ${songMeta.artist}`}
              </span>
            </div>

            <button
              onClick={() => setMoreMenuOpen(true)}
              className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/90 hover:text-white transition-transform active:scale-90"
              title="Pilihan Lainnya"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* MAIN BODY */}
        <div
          className={`relative z-10 flex-1 min-h-0 w-full ${
            viewMode === 'lyrics'
              ? 'max-w-none p-0'
              : 'max-w-md md:max-w-4xl lg:max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pb-5'
          } flex flex-col justify-between overflow-hidden`}
        >
          {/* VIEW 1: PLAYER */}
          {viewMode === 'player' && (
            <>
              {/* 1A. MOBILE SINGLE COLUMN */}
              <div className="md:hidden flex-1 flex flex-col justify-between py-1 min-h-0">
                <div className="w-full flex items-center justify-center my-auto pt-1 pb-1">
                  <div className="w-full aspect-square max-w-[296px] sm:max-w-[330px] rounded-3xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)] border border-white/25 relative group bg-white/5">
                    <img
                      src={coverUrl}
                      alt={songMeta.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                </div>

                {/* Single line active lyric preview */}
                <div
                  onClick={() => setViewMode('lyrics')}
                  className="w-full text-center py-2 px-3 my-0.5 cursor-pointer group active:scale-98 transition-transform"
                  title="Klik untuk membuka lirik lengkap"
                >
                  <p className="text-sm font-bold text-white/95 tracking-tight leading-snug truncate">
                    {activeLyricText}
                  </p>
                </div>

                {/* Song Info + Actions */}
                <div className="w-full flex items-center justify-between mb-3">
                  <div className="min-w-0 flex-1 pr-3">
                    <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug truncate" title={songMeta.title}>
                      {songMeta.title}
                    </h1>
                    <p className="text-xs sm:text-sm font-medium text-white/70 truncate mt-0.5" title={songMeta.artist}>
                      {songMeta.artist}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        addToast('Lagu dilewati', songMeta.title, 'info');
                        nextSong();
                      }}
                      className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white transition-colors active:scale-90"
                      title="Lewati"
                    >
                      <X className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => {
                        const nowLiked = toggleLike(currentSong);
                        addToast(
                          nowLiked ? 'Ditambahkan ke Koleksi' : 'Dihapus dari Koleksi',
                          songMeta.title,
                          'success'
                        );
                      }}
                      className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
                        liked
                          ? 'border-white bg-white text-[#070a12] shadow-lg shadow-white/25'
                          : 'border-white/25 bg-white/10 text-white hover:border-white/50'
                      }`}
                      title={liked ? 'Tersimpan di Koleksi' : 'Tambah ke Koleksi'}
                    >
                      {liked ? <Check className="w-4 h-4 stroke-[3]" /> : <Plus className="w-4 h-4 stroke-[2.5]" />}
                    </button>
                  </div>
                </div>

                <div className="w-full mb-3">
                  <ProgressBar showTimers={true} timerPosition="bottom" />
                </div>

                {/* Primary Controls */}
                <div className="flex items-center justify-between w-full px-1 mb-3">
                  <button
                    onClick={toggleShuffle}
                    className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors active:scale-90 ${
                      isShuffle ? 'text-sky-300 bg-white/10' : 'text-white/55 hover:text-white'
                    }`}
                    title="Acak Lagu (Shuffle)"
                  >
                    <Shuffle className="w-5 h-5" />
                  </button>

                  <button
                    onClick={previousSong}
                    className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:text-white transition-transform active:scale-90"
                    title="Lagu Sebelumnya"
                  >
                    <SkipBack className="w-7 h-7 fill-white text-white" />
                  </button>

                  <button
                    onClick={togglePlay}
                    className="w-16 h-16 rounded-full bg-white text-[#070a12] shadow-[0_10px_35px_rgba(255,255,255,0.3)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
                    aria-label={isPlaying ? 'Jeda' : 'Putar'}
                  >
                    {isPlaying ? (
                      <Pause className="w-7 h-7 fill-[#070a12]" />
                    ) : (
                      <Play className="w-7 h-7 fill-[#070a12] ml-1" />
                    )}
                  </button>

                  <button
                    onClick={nextSong}
                    className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:text-white transition-transform active:scale-90"
                    title="Lagu Berikutnya"
                  >
                    <SkipForward className="w-7 h-7 fill-white text-white" />
                  </button>

                  <button
                    onClick={() => setSleepTimerModalOpen(true)}
                    className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors active:scale-90 ${
                      sleepTimerMinutes ? 'text-sky-300 bg-white/10' : 'text-white/55 hover:text-white'
                    }`}
                    title="Timer Tidur"
                  >
                    <Timer className="w-5 h-5" />
                  </button>
                </div>

                {/* Bottom Utilities Row */}
                <div className="flex items-center justify-between w-full pt-0.5 pb-2 text-xs text-white/75">
                  <button
                    onClick={() => setDeviceModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full ios-pill hover:text-white transition-colors active:scale-95"
                  >
                    {activeDevice === 'airpods' ? (
                      <Headphones className="w-3.5 h-3.5 text-sky-200" />
                    ) : (
                      <Smartphone className="w-3.5 h-3.5 text-sky-200" />
                    )}
                    <span className="font-semibold text-[11px]">
                      {activeDevice === 'airpods' ? 'AirPods Pro' : 'Speaker Telepon'}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={copyShareLink}
                      className="w-9 h-9 rounded-full ios-pill flex items-center justify-center hover:text-white transition-transform active:scale-90"
                      title="Bagikan Lagu"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setViewMode('queue')}
                      className="w-9 h-9 rounded-full ios-pill flex items-center justify-center hover:text-white transition-transform active:scale-90"
                      title="Antrean Lagu"
                    >
                      <ListMusic className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Bottom Synced Lyrics Peek Card */}
                <div
                  onClick={() => setViewMode('lyrics')}
                  className="w-full ios-glass-card rounded-2xl p-3.5 cursor-pointer flex items-center justify-between gap-3 mt-1 group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-sky-200/80 uppercase tracking-widest mb-0.5">
                      <Mic2 className="w-3 h-3" />
                      <span>Pratinjau Lirik</span>
                    </div>
                    <p className="text-xs font-semibold text-white truncate">
                      {activeLyricText}
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/75 group-hover:text-white shrink-0">
                    <ChevronUp className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* 1B. TABLET & DESKTOP DUAL-PANE STUDIO LAYOUT */}
              <div className="hidden md:flex flex-1 min-h-0 gap-8 lg:gap-12 py-3 items-stretch">
                <div className="w-5/12 lg:w-4/12 flex flex-col justify-between py-2">
                  <div className="w-full aspect-square max-w-[320px] lg:max-w-[350px] mx-auto rounded-3xl overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.65)] border border-white/25 relative group bg-white/5">
                    <img
                      src={coverUrl}
                      alt={songMeta.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 w-8 h-8 rounded-full ios-glass flex items-center justify-center text-white/90">
                      <Music2 className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="w-full flex items-center justify-between mt-4 mb-2">
                    <div className="min-w-0 flex-1 pr-3">
                      <h1 className="font-display text-xl lg:text-2xl font-bold text-white tracking-tight leading-tight truncate" title={songMeta.title}>
                        {songMeta.title}
                      </h1>
                      <p className="text-xs sm:text-sm font-medium text-white/70 truncate mt-0.5" title={songMeta.artist}>
                        {songMeta.artist}
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        const nowLiked = toggleLike(currentSong);
                        addToast(
                          nowLiked ? 'Ditambahkan ke Koleksi' : 'Dihapus dari Koleksi',
                          songMeta.title,
                          'success'
                        );
                      }}
                      className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
                        liked
                          ? 'border-white bg-white text-[#070a12] shadow-lg shadow-white/25'
                          : 'border-white/25 bg-white/10 hover:border-white/50 text-white'
                      }`}
                      title={liked ? 'Tersimpan di Koleksi' : 'Tambah ke Koleksi'}
                    >
                      {liked ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Plus className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="w-full mb-3">
                    <ProgressBar showTimers={true} timerPosition="bottom" />
                  </div>

                  <div className="flex items-center justify-between w-full px-2 mb-3">
                    <button
                      onClick={toggleShuffle}
                      className={`p-2 rounded-full transition-colors active:scale-90 ${
                        isShuffle ? 'text-sky-300 bg-white/10' : 'text-white/55 hover:text-white'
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
                      className="w-14 h-14 rounded-full bg-white text-[#070a12] shadow-[0_10px_35px_rgba(255,255,255,0.3)] hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
                      aria-label={isPlaying ? 'Jeda' : 'Putar'}
                    >
                      {isPlaying ? (
                        <Pause className="w-7 h-7 fill-[#070a12]" />
                      ) : (
                        <Play className="w-7 h-7 fill-[#070a12] ml-1" />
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
                      className={`p-2 rounded-full transition-colors active:scale-90 ${
                        sleepTimerMinutes ? 'text-sky-300 bg-white/10' : 'text-white/55 hover:text-white'
                      }`}
                      title="Timer Tidur"
                    >
                      <Timer className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between w-full pt-2 border-t border-white/15 text-xs text-white/75">
                    <button
                      onClick={() => setDeviceModalOpen(true)}
                      className="flex items-center gap-2 hover:text-white transition-colors"
                    >
                      {activeDevice === 'airpods' ? (
                        <Headphones className="w-4 h-4 text-sky-200" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-sky-200" />
                      )}
                      <span className="font-semibold text-xs">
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

                {/* Right Column: Live Synced Lyrics Glass Pane */}
                <div className="w-7/12 lg:w-8/12 flex flex-col h-full ios-glass rounded-3xl overflow-hidden p-3">
                  <div className="flex items-center justify-between px-3 py-2 border-b border-white/15 shrink-0">
                    <div className="flex items-center gap-2">
                      <Mic2 className="w-4 h-4 text-sky-200" />
                      <span className="font-display text-xs font-bold text-white tracking-wide">
                        Lirik Lagu
                      </span>
                    </div>
                    <button
                      onClick={() => setViewMode('lyrics')}
                      className="px-3 py-1.5 rounded-full ios-pill text-xs text-white/90 font-medium transition-colors"
                      title="Buka Layar Penuh"
                    >
                      <Maximize2 className="w-3.5 h-3.5 inline mr-1" />
                      Layar Penuh
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <LyricsView compact={true} />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* VIEW 2: FULL LYRICS */}
          {viewMode === 'lyrics' && (
            <div className="w-full h-full flex-1 flex flex-col min-h-0">
              <LyricsView onClose={() => setViewMode('player')} />
            </div>
          )}

          {/* VIEW 3: QUEUE */}
          {viewMode === 'queue' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="flex-1 flex flex-col min-h-0 ios-glass rounded-3xl p-4 my-2 overflow-hidden"
            >
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-white/15">
                <p className="text-xs font-bold text-white/80 uppercase tracking-wider font-mono-tabular">
                  Berikutnya ({upcomingQueue.length})
                </p>
                <button
                  onClick={() => setViewMode('player')}
                  className="px-3.5 py-1.5 rounded-full ios-pill text-xs text-white font-medium"
                >
                  Kembali
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {upcomingQueue.length === 0 ? (
                  <div className="text-center py-12 text-white/50">
                    <ListMusic className="w-10 h-10 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Antrean sedang kosong</p>
                    <p className="text-xs text-white/45 mt-1">
                      Lagu terkait akan dimuat otomatis saat lagu ini berakhir
                    </p>
                  </div>
                ) : (
                  upcomingQueue.map((song, idx) => {
                    const itemMeta = getSongDisplayMeta(song);
                    return (
                      <div
                        key={`${song.videoId}-${idx}`}
                        onClick={() => playSong(song)}
                        className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-white/10 cursor-pointer transition-colors"
                      >
                        <span className="w-5 text-center text-xs font-mono-tabular text-white/45">
                          {idx + 1}
                        </span>
                        <img
                          src={getBestThumbnail(song.thumbnails)}
                          alt={itemMeta.title}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover bg-white/10"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-xs font-bold tracking-tight truncate text-white">
                            {itemMeta.title}
                          </p>
                          <p className="text-[11px] font-medium text-white/70 truncate">
                            {itemMeta.artist}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </div>

        {/* MODAL: MORE OPTIONS */}
        <AnimatePresence>
          {moreMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/68 flex items-end sm:items-center justify-center p-4"
              onClick={() => setMoreMenuOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm ios-glass-sheet rounded-3xl p-5 text-white space-y-4"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-white/15">
                  <span className="font-display font-bold text-sm">Pilihan Pemutar</span>
                  <button
                    onClick={() => setMoreMenuOpen(false)}
                    className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="text-xs text-white/65 font-semibold block mb-2">
                    Suasana Liquid Glass
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => handleSetTheme('obsidian')}
                      className={`p-2.5 rounded-2xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        theme === 'obsidian'
                          ? 'border-white/70 bg-white/20 text-white'
                          : 'border-white/15 bg-white/[0.06] text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-sky-500/70 via-indigo-900 to-slate-950 ring-1 ring-white/50" />
                      <span>Sapphire</span>
                    </button>
                    <button
                      onClick={() => handleSetTheme('silver_mist')}
                      className={`p-2.5 rounded-2xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        theme === 'silver_mist'
                          ? 'border-white/70 bg-white/20 text-white'
                          : 'border-white/15 bg-white/[0.06] text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-sky-200/80 via-slate-500 to-slate-900 ring-1 ring-white/60" />
                      <span>Frost Ice</span>
                    </button>
                    <button
                      onClick={() => handleSetTheme('pure_noir')}
                      className={`p-2.5 rounded-2xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        theme === 'pure_noir'
                          ? 'border-white/70 bg-white/20 text-white'
                          : 'border-white/15 bg-white/[0.06] text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-slate-700 via-slate-900 to-black ring-1 ring-white/40" />
                      <span>Midnight</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSleepTimerModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-white/10 text-left text-sm font-medium"
                  >
                    <Timer className="w-5 h-5 text-sky-200" />
                    <span>Timer Tidur</span>
                    {sleepTimerRemaining !== null && (
                      <span className="ml-auto text-xs font-mono-tabular text-sky-200 font-semibold">
                        {Math.ceil(sleepTimerRemaining / 60)}m
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setViewMode('lyrics');
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-white/10 text-left text-sm font-medium"
                  >
                    <Mic2 className="w-5 h-5 text-white/80" />
                    <span>Lirik Lengkap</span>
                  </button>

                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      copyShareLink();
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-white/10 text-left text-sm font-medium"
                  >
                    <Share2 className="w-5 h-5 text-white/80" />
                    <span>Bagikan Lagu</span>
                  </button>

                  <button
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setBackgroundTipModalOpen(true);
                    }}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-white/10 text-left text-sm font-medium border-t border-white/15 mt-1 pt-3"
                  >
                    <Smartphone className="w-5 h-5 text-sky-300" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-white">Putar di Latar Belakang</span>
                      <span className="text-[11px] text-white/60">
                        Panduan audio & antrean otomatis saat layar mati
                      </span>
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
              className="fixed inset-0 z-50 bg-black/68 flex items-end sm:items-center justify-center p-4"
              onClick={() => setBackgroundTipModalOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm ios-glass-sheet rounded-3xl p-5 text-white space-y-4"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-white/15">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-sky-300" />
                    <span className="font-display font-bold text-sm">
                      Pemutaran Latar Belakang
                    </span>
                  </div>
                  <button
                    onClick={() => setBackgroundTipModalOpen(false)}
                    className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs text-white/80 leading-relaxed">
                  <div className="p-3 bg-white/[0.06] rounded-2xl border border-white/15 flex gap-3 items-start">
                    <div className="w-6 h-6 rounded-full bg-sky-400/20 text-sky-200 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5 font-mono-tabular">
                      1
                    </div>
                    <div>
                      <p className="font-semibold text-white">Streaming Audio Langsung</p>
                      <p className="text-white/65 mt-0.5">
                        Audio diputar lewat endpoint YTMusic API sehingga browser dapat menjaga sesi media tetap aktif di latar belakang.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-white/[0.06] rounded-2xl border border-white/15 flex gap-3 items-start">
                    <div className="w-6 h-6 rounded-full bg-sky-400/20 text-sky-200 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5 font-mono-tabular">
                      2
                    </div>
                    <div>
                      <p className="font-semibold text-white">Kontrol Layar Kunci</p>
                      <p className="text-white/65 mt-0.5">
                        Jika browser menjeda saat berpindah aplikasi, tekan tombol <strong>Play</strong> di bar notifikasi atau layar kunci untuk melanjutkan.
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-white/[0.06] rounded-2xl border border-white/15 flex gap-3 items-start">
                    <div className="w-6 h-6 rounded-full bg-sky-400/20 text-sky-200 flex items-center justify-center shrink-0 font-bold text-xs mt-0.5 font-mono-tabular">
                      3
                    </div>
                    <div>
                      <p className="font-semibold text-white">Antrean Up-Next Otomatis</p>
                      <p className="text-white/65 mt-0.5">
                        Saat lagu selesai di latar belakang, server YTMusic otomatis mengambil lagu berikutnya agar musik terus berlanjut.
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setBackgroundTipModalOpen(false)}
                  className="w-full min-h-[42px] rounded-full bg-white text-[#070a12] font-semibold text-xs hover:bg-white/90 transition-colors"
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
              className="fixed inset-0 z-50 bg-black/68 flex items-end sm:items-center justify-center p-4"
              onClick={() => setSleepTimerModalOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm ios-glass-sheet rounded-3xl p-5 text-white space-y-3"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-white/15">
                  <div className="flex items-center gap-2">
                    <Timer className="w-5 h-5 text-sky-200" />
                    <span className="font-display font-bold text-sm">Timer Tidur</span>
                  </div>
                  <button
                    onClick={() => setSleepTimerModalOpen(false)}
                    className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-white/65">
                  Pilih durasi untuk menghentikan musik secara otomatis:
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => startSleepTimer(mins)}
                      className={`p-3 rounded-2xl border text-sm font-bold transition-all font-mono-tabular ${
                        sleepTimerMinutes === mins
                          ? 'border-white bg-white text-[#070a12]'
                          : 'border-white/15 bg-white/[0.06] hover:bg-white/15 text-white'
                      }`}
                    >
                      {mins} Menit
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => startSleepTimer('end_of_track')}
                  className="w-full p-3 rounded-2xl border border-white/15 bg-white/[0.06] hover:bg-white/15 text-sm font-bold text-white text-center"
                >
                  Di Akhir Lagu Ini
                </button>

                {sleepTimerMinutes && (
                  <button
                    onClick={cancelSleepTimer}
                    className="w-full p-2.5 rounded-2xl text-xs font-semibold text-white/75 hover:bg-white/10 text-center transition-colors"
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
              className="fixed inset-0 z-50 bg-black/68 flex items-end sm:items-center justify-center p-4"
              onClick={() => setDeviceModalOpen(false)}
            >
              <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 50, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm ios-glass-sheet rounded-3xl p-5 text-white space-y-3"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-white/15">
                  <span className="font-display font-bold text-sm">Hubungkan ke Perangkat</span>
                  <button
                    onClick={() => setDeviceModalOpen(false)}
                    className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <button
                    onClick={() => {
                      setActiveDevice('speaker');
                      setDeviceModalOpen(false);
                      addToast('Audio aktif di Speaker Telepon', undefined, 'info');
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                      activeDevice === 'speaker'
                        ? 'border-white/70 bg-white/20 text-white'
                        : 'border-white/15 bg-white/[0.06] hover:bg-white/15 text-white'
                    }`}
                  >
                    <Smartphone className="w-5 h-5 text-sky-200" />
                    <div className="text-left">
                      <p className="text-xs font-bold">Speaker Telepon</p>
                      <p className="text-[10px] text-white/55">Perangkat saat ini</p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setActiveDevice('airpods');
                      setDeviceModalOpen(false);
                      addToast('Terhubung ke AirPods Pro', 'Audio Nirkabel', 'success');
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                      activeDevice === 'airpods'
                        ? 'border-white/70 bg-white/20 text-white'
                        : 'border-white/15 bg-white/[0.06] hover:bg-white/15 text-white'
                    }`}
                  >
                    <Headphones className="w-5 h-5 text-sky-200" />
                    <div className="text-left">
                      <p className="text-xs font-bold">AirPods Pro</p>
                      <p className="text-[10px] text-white/55">Bluetooth Audio</p>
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
