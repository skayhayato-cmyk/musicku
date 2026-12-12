import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useUIStore } from '../../store/uiStore';
import {
  decodeHtmlEntities,
  cleanLyricLineText,
  getSongDisplayMeta,
  isGenericArtistLabel,
} from '../../lib/utils';
import { ProgressBar } from './ProgressBar';
import {
  ChevronDown,
  Play,
  Pause,
  Share2,
  MoreVertical,
  Languages,
  Mic2,
  RotateCcw,
  Search,
  Sliders,
  Copy,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LyricsViewProps {
  compact?: boolean;
  onClose?: () => void;
}

export const LyricsView: React.FC<LyricsViewProps> = ({
  compact = false,
  onClose,
}) => {
  const {
    currentSong,
    lyrics,
    isLoadingLyrics,
    currentTime,
    seekTo,
    isPlaying,
    togglePlay,
    fetchLyrics,
    setLyricsOpen,
  } = usePlayerStore();

  const { addToast } = useUIStore();

  const activeLineRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [isAutoScroll, setIsAutoScroll] = useState(true);
  const [userHasScrolled, setUserHasScrolled] = useState(false);
  const [syncOffset, setSyncOffset] = useState<number>(0);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [showOffsetControls, setShowOffsetControls] = useState(false);
  const [fontSize, setFontSize] = useState<'md' | 'lg' | 'xl'>('lg');
  const [isTranslateActive, setIsTranslateActive] = useState(false);

  const [isManualSearchOpen, setIsManualSearchOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualArtist, setManualArtist] = useState('');

  const syncedLines = lyrics?.syncedLyrics;
  const plainText = lyrics?.plainLyrics;

  const cleanedPlainText = useMemo(() => {
    if (!plainText) return '';
    let text = decodeHtmlEntities(plainText);
    text = text.replace(/\d*Embed\s*$/i, '').trim();
    text = text.replace(/\n{3,}/g, '\n\n');
    return text;
  }, [plainText]);

  const cleanedSyncedLines = useMemo(() => {
    if (!syncedLines || syncedLines.length === 0) return [];
    return syncedLines.map((line) => ({
      time: line.time,
      text: cleanLyricLineText(line.text),
    }));
  }, [syncedLines]);

  const effectiveTime = Math.max(0, currentTime + syncOffset);

  const activeIndex = useMemo(() => {
    if (!cleanedSyncedLines || cleanedSyncedLines.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < cleanedSyncedLines.length; i++) {
      if (effectiveTime >= cleanedSyncedLines[i].time) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [cleanedSyncedLines, effectiveTime]);

  const currentVideoId = currentSong?.videoId;

  const changeOffset = (next: number) => {
    const value = parseFloat(next.toFixed(1));
    setSyncOffset(value);
    if (!currentVideoId) return;
    try {
      if (value) localStorage.setItem(`vs_lyric_offset_${currentVideoId}`, String(value));
      else localStorage.removeItem(`vs_lyric_offset_${currentVideoId}`);
    } catch {}
  };

  useEffect(() => {
    let saved = 0;
    try {
      saved = Number(localStorage.getItem(`vs_lyric_offset_${currentVideoId}`)) || 0;
    } catch {}
    setSyncOffset(saved);
    setUserHasScrolled(false);
    setIsAutoScroll(true);
  }, [currentVideoId]);

  useEffect(() => {
    if (!isAutoScroll || userHasScrolled || activeIndex === -1) return;

    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, isAutoScroll, userHasScrolled, currentVideoId]);

  const handleUserScroll = useCallback(() => {
    if (!userHasScrolled) {
      setUserHasScrolled(true);
      setIsAutoScroll(false);
    }

    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
    }

    resumeTimerRef.current = setTimeout(() => {
      setUserHasScrolled(false);
      setIsAutoScroll(true);
      if (activeLineRef.current) {
        activeLineRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
    }, 4500);
  }, [userHasScrolled]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const handleResumeAutoScroll = () => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    setUserHasScrolled(false);
    setIsAutoScroll(true);
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  };

  const handleLineClick = (time: number) => {
    seekTo(Math.max(0, time - syncOffset));
    setUserHasScrolled(false);
    setIsAutoScroll(true);
  };

  const handleCopyLyrics = () => {
    const textToCopy =
      cleanedPlainText ||
      (cleanedSyncedLines.map((l) => l.text).join('\n') ?? '');

    if (textToCopy) {
      navigator.clipboard?.writeText(textToCopy);
      addToast('Lirik Disalin', 'Lirik berhasil disalin ke papan klip', 'success');
      setShowToolsMenu(false);
    }
  };

  const songMeta = getSongDisplayMeta(currentSong);

  const handleShareLyrics = () => {
    const activeText =
      activeIndex >= 0 && cleanedSyncedLines[activeIndex]
        ? `"${cleanedSyncedLines[activeIndex].text}" — ${songMeta.title} (${songMeta.artist})`
        : `${songMeta.title} - ${songMeta.artist}`;

    if (navigator.share) {
      navigator
        .share({
          title: songMeta.title || 'Lirik Lagu',
          text: activeText,
          url: window.location.href,
        })
        .catch(() => {});
    } else {
      navigator.clipboard?.writeText(activeText);
      addToast('Kutipan Lirik Disalin', activeText, 'success');
    }
  };

  const handleManualSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    setIsManualSearchOpen(false);
    fetchLyrics(manualTitle.trim(), manualArtist.trim(), true);
    addToast('Mencari Lirik...', `Mencari "${manualTitle}"`, 'info');
  };

  const isSynced = Boolean(cleanedSyncedLines && cleanedSyncedLines.length > 0);

  if (isLoadingLyrics) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[360px] text-white/75 space-y-4 px-6 text-center select-none bg-transparent">
        <div className="w-11 h-11 rounded-full border-2 border-white/20 border-t-sky-200 animate-spin" />
        <div>
          <p className="font-display text-lg font-bold text-white tracking-tight">
            Memuat Lirik...
          </p>
          <p className="text-xs text-white/55 mt-1">
            Menyelaraskan lirik untuk "{songMeta.title}" · {songMeta.artist}
          </p>
        </div>
      </div>
    );
  }

  if (!lyrics || (!cleanedSyncedLines.length && !cleanedPlainText)) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[360px] text-white/55 space-y-4 px-6 text-center select-none bg-transparent">
        <div className="w-16 h-16 rounded-3xl ios-glass flex items-center justify-center text-white/50">
          <Mic2 className="w-8 h-8 stroke-[1.5]" />
        </div>
        <div className="max-w-xs">
          <p className="font-display text-base font-bold text-white">Lirik Belum Tersedia</p>
          <p className="text-xs text-white/60 mt-1">
            Belum ada lirik yang cocok untuk "{songMeta.title}" · {songMeta.artist}
          </p>
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <button
            onClick={() => fetchLyrics(undefined, undefined, true)}
            className="flex items-center gap-2 px-4 min-h-[40px] rounded-full ios-pill text-xs font-semibold text-white transition-all active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
          <button
            onClick={() => {
              setManualTitle(songMeta.title);
              setManualArtist(isGenericArtistLabel(songMeta.artist) ? '' : songMeta.artist);
              setIsManualSearchOpen(true);
            }}
            className="flex items-center gap-2 px-4 min-h-[40px] rounded-full bg-white text-[#070a12] text-xs font-bold transition-all active:scale-95 shadow-md"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Cari Manual</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full flex flex-col min-h-0 w-full select-none bg-transparent text-white overflow-hidden">
      {/* 1. TOP HEADER */}
      {!compact && (
        <div className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-4 pb-3 border-b border-white/15 bg-[#050810]/65">
          <button
            onClick={() => {
              if (onClose) onClose();
              else setLyricsOpen(false);
            }}
            className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/90 hover:text-white transition-transform active:scale-90"
            title="Tutup Lirik"
          >
            <ChevronDown className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center text-center min-w-0 max-w-[65%]">
            <h2 className="font-display text-sm sm:text-base font-bold text-white tracking-tight truncate w-full">
              {songMeta.title}
            </h2>
            <p className="text-xs text-white/70 font-medium truncate w-full">
              {songMeta.artist}
            </p>
          </div>

          <button
            onClick={() => setShowToolsMenu(true)}
            className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/90 hover:text-white transition-transform active:scale-90"
            title="Pengaturan Lirik"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Calibration panel */}
      {showOffsetControls && (
        <div className="bg-[#080d1a]/75 border-b border-white/15 px-4 py-2.5 flex items-center justify-between text-xs text-white/85">
          <span className="text-[11px] text-white/65">Kalibrasi Waktu Lirik:</span>
          <div className="flex items-center gap-1.5 font-mono-tabular font-bold">
            <button
              onClick={() => changeOffset(syncOffset - 0.5)}
              className="px-2.5 py-1 rounded-full ios-pill"
            >
              -0.5s
            </button>
            <button
              onClick={() => changeOffset(0)}
              className="px-2.5 py-1 rounded-full bg-white text-[#070a12] text-[11px]"
            >
              Pas ({syncOffset > 0 ? `+${syncOffset}` : syncOffset}s)
            </button>
            <button
              onClick={() => changeOffset(syncOffset + 0.5)}
              className="px-2.5 py-1 rounded-full ios-pill"
            >
              +0.5s
            </button>
          </div>
        </div>
      )}

      {/* 2. SCROLLABLE LYRICS BODY */}
      <div
        ref={scrollContainerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        className="flex-1 overflow-y-auto px-5 sm:px-8 md:px-12 py-8 sm:py-12 space-y-5 sm:space-y-7 scroll-smooth text-left"
      >
        {isSynced ? (
          cleanedSyncedLines.map((line, idx) => {
            const isActive = idx === activeIndex;
            return (
              <div
                key={`${line.time}-${idx}`}
                ref={isActive ? activeLineRef : null}
                onClick={() => handleLineClick(line.time)}
                className={`cursor-pointer transition-all duration-200 py-1 select-none ${
                  isActive
                    ? fontSize === 'xl'
                      ? 'font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight drop-shadow-[0_2px_16px_rgba(125,211,252,0.3)]'
                      : fontSize === 'lg'
                      ? 'font-display text-xl sm:text-3xl font-extrabold text-white leading-tight drop-shadow-[0_2px_16px_rgba(125,211,252,0.3)]'
                      : 'font-display text-lg sm:text-2xl font-extrabold text-white leading-tight drop-shadow-[0_2px_16px_rgba(125,211,252,0.3)]'
                    : fontSize === 'xl'
                    ? 'font-display text-xl sm:text-3xl font-bold text-white/35 hover:text-white/70 leading-snug'
                    : fontSize === 'lg'
                    ? 'font-display text-lg sm:text-2xl font-bold text-white/35 hover:text-white/70 leading-snug'
                    : 'font-display text-base sm:text-xl font-bold text-white/35 hover:text-white/70 leading-snug'
                }`}
              >
                <span>{line.text}</span>
              </div>
            );
          })
        ) : (
          <div
            className={`whitespace-pre-line leading-relaxed font-semibold text-white/85 ${
              fontSize === 'xl'
                ? 'text-xl sm:text-2xl'
                : fontSize === 'lg'
                ? 'text-lg sm:text-xl'
                : 'text-base sm:text-lg'
            }`}
          >
            {cleanedPlainText}
          </div>
        )}

        <div className="h-44 sm:h-52" />
      </div>

      {/* Floating Resume Pill */}
      {userHasScrolled && isSynced && (
        <div className="absolute bottom-32 left-1/2 -translate-x-1/2 z-30">
          <button
            onClick={handleResumeAutoScroll}
            className="flex items-center gap-2 px-4 min-h-[38px] rounded-full bg-white text-[#070a12] text-xs font-bold shadow-2xl hover:scale-105 active:scale-95 transition-transform"
          >
            <Play className="w-3.5 h-3.5 fill-[#070a12]" />
            <span>Ikuti Musik</span>
          </button>
        </div>
      )}

      {/* 3. BOTTOM CONTROLS */}
      {!compact && (
        <div className="relative z-20 w-full px-5 sm:px-8 pt-3 pb-6 bg-gradient-to-t from-[#050810]/95 via-[#050810]/78 to-transparent flex flex-col gap-3">
          <div className="flex items-center justify-between w-full text-white/80 px-1">
            <button
              onClick={() => {
                setIsTranslateActive(!isTranslateActive);
                addToast(
                  !isTranslateActive ? 'Terjemahan Aktif' : 'Terjemahan Dimatikan',
                  'Mode tampilan lirik',
                  'info'
                );
              }}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors active:scale-90 ${
                isTranslateActive
                  ? 'bg-white/25 text-white'
                  : 'ios-pill text-white/75 hover:text-white'
              }`}
              title="Terjemahan Lirik"
            >
              <Languages className="w-5 h-5" />
            </button>

            <button
              onClick={handleShareLyrics}
              className="w-10 h-10 rounded-full ios-pill flex items-center justify-center hover:text-white text-white/75 transition-transform active:scale-90"
              title="Bagikan Lirik"
            >
              <Share2 className="w-5 h-5" />
            </button>

            <button
              onClick={() => setShowToolsMenu(true)}
              className="w-10 h-10 rounded-full ios-pill flex items-center justify-center hover:text-white text-white/75 transition-transform active:scale-90"
              title="Pengaturan Lainnya"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>

          <div className="w-full">
            <ProgressBar showTimers={true} timerPosition="bottom" />
          </div>

          <div className="flex items-center justify-center w-full pt-1">
            <button
              onClick={togglePlay}
              className="w-14 h-14 rounded-full bg-white text-[#070a12] shadow-lg shadow-white/25 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-[#070a12]" />
              ) : (
                <Play className="w-6 h-6 fill-[#070a12] ml-1" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* MODAL: TOOLS & OPTIONS */}
      <AnimatePresence>
        {showToolsMenu && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/68 flex items-end sm:items-center justify-center p-4"
            onClick={() => setShowToolsMenu(false)}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm ios-glass-sheet rounded-3xl p-5 text-white space-y-4"
            >
              <div className="flex items-center justify-between pb-2.5 border-b border-white/15">
                <span className="font-display font-bold text-sm">Pilihan Lirik</span>
                <button
                  onClick={() => setShowToolsMenu(false)}
                  className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="text-xs text-white/65 font-semibold block mb-2">
                  Ukuran Teks Lirik
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['md', 'lg', 'xl'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`py-2.5 rounded-2xl text-xs font-bold transition-all ${
                        fontSize === size
                          ? 'bg-white text-[#070a12]'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {size === 'md' ? 'Sedang' : size === 'lg' ? 'Besar' : 'Ekstra'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  onClick={() => {
                    setShowOffsetControls(!showOffsetControls);
                    setShowToolsMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-left transition-colors"
                >
                  <Sliders className="w-4 h-4 text-sky-200" />
                  <span>Kalibrasi Waktu Lirik (Sync Offset)</span>
                </button>

                <button
                  onClick={handleCopyLyrics}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-left transition-colors"
                >
                  <Copy className="w-4 h-4 text-sky-200" />
                  <span>Salin Semua Lirik</span>
                </button>

                <button
                  onClick={() => {
                    setShowToolsMenu(false);
                    setManualTitle(songMeta.title);
                    setManualArtist(isGenericArtistLabel(songMeta.artist) ? '' : songMeta.artist);
                    setIsManualSearchOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-left transition-colors"
                >
                  <Search className="w-4 h-4 text-sky-200" />
                  <span>Cari Lirik Manual</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL: MANUAL SEARCH */}
      <AnimatePresence>
        {isManualSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/68 flex items-center justify-center p-4"
            onClick={() => setIsManualSearchOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md ios-glass-sheet rounded-3xl p-6 text-left text-white"
            >
              <div className="flex items-center gap-2 mb-3 text-white">
                <Search className="w-5 h-5 text-sky-200" />
                <h3 className="font-display text-base font-bold">Cari Lirik Manual</h3>
              </div>
              <p className="text-xs text-white/65 mb-4">
                Ketik judul lagu dan nama artis untuk mencari lirik sinkron:
              </p>

              <form onSubmit={handleManualSearchSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-1">
                    Judul Lagu
                  </label>
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Contoh: Until You"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-white/[0.07] border border-white/15 text-white text-sm focus:outline-none focus:border-white/50"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-1">
                    Nama Artis
                  </label>
                  <input
                    type="text"
                    value={manualArtist}
                    onChange={(e) => setManualArtist(e.target.value)}
                    placeholder="Contoh: Shayne Ward"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-white/[0.07] border border-white/15 text-white text-sm focus:outline-none focus:border-white/50"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsManualSearchOpen(false)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-white/65 hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-full bg-white text-[#070a12] font-bold text-xs shadow-lg active:scale-95"
                  >
                    Temukan Lirik
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
