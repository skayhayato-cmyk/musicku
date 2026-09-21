import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useUIStore } from '../../store/uiStore';
import { decodeHtmlEntities, cleanLyricLineText } from '../../lib/utils';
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
  Check,
  Type,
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

  // Manual search modal
  const [isManualSearchOpen, setIsManualSearchOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualArtist, setManualArtist] = useState('');

  const syncedLines = lyrics?.syncedLyrics;
  const plainText = lyrics?.plainLyrics;

  // Cleaned plain text
  const cleanedPlainText = useMemo(() => {
    if (!plainText) return '';
    let text = decodeHtmlEntities(plainText);
    text = text.replace(/\d*Embed\s*$/i, '').trim();
    text = text.replace(/\n{3,}/g, '\n\n');
    return text;
  }, [plainText]);

  // Cleaned synced lines (lightweight parsing once)
  const cleanedSyncedLines = useMemo(() => {
    if (!syncedLines || syncedLines.length === 0) return [];
    return syncedLines.map((line) => ({
      time: line.time,
      text: cleanLyricLineText(line.text),
    }));
  }, [syncedLines]);

  const effectiveTime = Math.max(0, currentTime + syncOffset);

  // Calculate active line index cleanly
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

  // Lightweight smooth scrolling to active line (NO requestAnimationFrame frame-loop)
  useEffect(() => {
    if (!isAutoScroll || userHasScrolled || activeIndex === -1) return;
    
    // Use standard native smooth scroll without JS computation lag
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, isAutoScroll, userHasScrolled]);

  // User manual scroll detection
  const handleUserScroll = useCallback(() => {
    if (!userHasScrolled) {
      setUserHasScrolled(true);
      setIsAutoScroll(false);
    }

    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
    }

    // Gracefully resume following music after 4.5s of no interaction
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

  const handleShareLyrics = () => {
    const activeText =
      activeIndex >= 0 && cleanedSyncedLines[activeIndex]
        ? `"${cleanedSyncedLines[activeIndex].text}" — ${currentSong?.name} (${currentSong?.artist?.name})`
        : `${currentSong?.name} - ${currentSong?.artist?.name}`;

    if (navigator.share) {
      navigator
        .share({
          title: currentSong?.name || 'Lirik Lagu',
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

  // Loading State
  if (isLoadingLyrics) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-white/70 space-y-4 px-6 text-center select-none bg-[#121212]">
        <div className="w-12 h-12 rounded-full border-2 border-white/20 border-t-white animate-spin" />
        <div>
          <p className="text-lg font-bold text-white tracking-tight">
            Memuat Lirik...
          </p>
          <p className="text-xs text-white/50 mt-1">
            Menyelaraskan lirik untuk "{currentSong?.name}"
          </p>
        </div>
      </div>
    );
  }

  // No Lyrics State
  if (!lyrics || (!cleanedSyncedLines.length && !cleanedPlainText)) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-white/50 space-y-4 px-6 text-center select-none bg-[#121212]">
        <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/40">
          <Mic2 className="w-8 h-8 stroke-[1.5]" />
        </div>
        <div className="max-w-xs">
          <p className="text-base font-bold text-white">Lirik Belum Tersedia</p>
          <p className="text-xs text-white/60 mt-1">
            Belum ada lirik yang cocok untuk lagu "{currentSong?.name}"
          </p>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <button
            onClick={() => fetchLyrics(undefined, undefined, true)}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
          <button
            onClick={() => {
              setManualTitle(currentSong?.name || '');
              setManualArtist(currentSong?.artist?.name || '');
              setIsManualSearchOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-xs font-bold transition-all active:scale-95 shadow-md"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Cari Manual</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full flex flex-col min-h-0 w-full select-none bg-[#121212] text-white overflow-hidden">
      {/* 1. TOP HEADER (Matches Screenshot 2: Down chevron on left, Title + Artist in center) */}
      {!compact && (
        <div className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-3 pb-2 border-b border-white/5 bg-[#121212]/90 backdrop-blur-md">
          <button
            onClick={() => {
              if (onClose) onClose();
              else setLyricsOpen(false);
            }}
            className="p-2 -ml-2 text-white/90 hover:text-white transition-transform active:scale-90"
            title="Tutup Lirik"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          <div className="flex flex-col items-center text-center min-w-0 max-w-[70%]">
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate w-full">
              {currentSong?.name}
            </h2>
            <p className="text-xs text-white/60 font-medium truncate w-full">
              {currentSong?.artist?.name || 'Artis'}
            </p>
          </div>

          <button
            onClick={() => setShowToolsMenu(true)}
            className="p-2 -mr-2 text-white/90 hover:text-white transition-transform active:scale-90"
            title="Pengaturan Lirik"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Calibration panel if open */}
      {showOffsetControls && (
        <div className="bg-[#1a1a1a] border-b border-white/10 px-4 py-2 flex items-center justify-between text-xs text-white/80">
          <span className="text-[11px] text-white/60">Kalibrasi Waktu Lirik:</span>
          <div className="flex items-center gap-1 font-mono font-bold">
            <button
              onClick={() => setSyncOffset((prev) => parseFloat((prev - 0.5).toFixed(1)))}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20"
            >
              -0.5s
            </button>
            <button
              onClick={() => setSyncOffset(0)}
              className="px-2 py-0.5 rounded bg-white text-black text-[11px]"
            >
              Pas (0s)
            </button>
            <button
              onClick={() => setSyncOffset((prev) => parseFloat((prev + 0.5).toFixed(1)))}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20"
            >
              +0.5s
            </button>
          </div>
        </div>
      )}

      {/* 2. MAIN SCROLLABLE LYRICS BODY (Clean, Lightweight, Zero Animation Lag) */}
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
                className={`cursor-pointer transition-colors duration-200 py-1 select-none ${
                  isActive
                    ? fontSize === 'xl'
                      ? 'text-2xl sm:text-4xl font-extrabold text-white leading-tight'
                      : fontSize === 'lg'
                      ? 'text-xl sm:text-3xl font-extrabold text-white leading-tight'
                      : 'text-lg sm:text-2xl font-extrabold text-white leading-tight'
                    : fontSize === 'xl'
                    ? 'text-xl sm:text-3xl font-bold text-white/35 hover:text-white/70 leading-snug'
                    : fontSize === 'lg'
                    ? 'text-lg sm:text-2xl font-bold text-white/35 hover:text-white/70 leading-snug'
                    : 'text-base sm:text-xl font-bold text-white/35 hover:text-white/70 leading-snug'
                }`}
              >
                <span>{line.text}</span>
              </div>
            );
          })
        ) : (
          <div
            className={`whitespace-pre-line leading-relaxed font-bold text-white/85 ${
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

        {/* Bottom spacer so lyrics don't hide behind controls */}
        <div className="h-44 sm:h-52" />
      </div>

      {/* Floating "Ikuti Musik" pill button when manually scrolled */}
      {userHasScrolled && isSynced && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-30">
          <button
            onClick={handleResumeAutoScroll}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-xs font-bold shadow-2xl hover:scale-105 active:scale-95 transition-transform"
          >
            <Play className="w-3.5 h-3.5 fill-black" />
            <span>Ikuti Musik</span>
          </button>
        </div>
      )}

      {/* 3. BOTTOM CONTROLS (Matches Screenshot 2: Translate / Share / More + Scrubber + Play Button) */}
      {!compact && (
        <div className="relative z-20 w-full px-5 sm:px-8 pt-3 pb-6 bg-gradient-to-t from-[#121212] via-[#121212]/95 to-transparent flex flex-col gap-3">
          {/* Utility row: Translate | Share | Options */}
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
              className={`p-2 rounded-full transition-colors active:scale-90 ${
                isTranslateActive
                  ? 'bg-white/25 text-white'
                  : 'hover:text-white text-white/70'
              }`}
              title="Terjemahan Lirik (文A)"
            >
              <Languages className="w-5 h-5" />
            </button>

            <button
              onClick={handleShareLyrics}
              className="p-2 rounded-full hover:text-white text-white/70 transition-transform active:scale-90"
              title="Bagikan Lirik"
            >
              <Share2 className="w-5 h-5" />
            </button>

            <button
              onClick={() => setShowToolsMenu(true)}
              className="p-2 rounded-full hover:text-white text-white/70 transition-transform active:scale-90"
              title="Pengaturan Lainnya"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>

          {/* Scrubber with bottom timestamps (0:07 / 4:18) */}
          <div className="w-full">
            <ProgressBar showTimers={true} timerPosition="bottom" />
          </div>

          {/* Big White Circular Play/Pause button centered at bottom */}
          <div className="flex items-center justify-center w-full pt-1">
            <button
              onClick={togglePlay}
              className="w-14 h-14 rounded-full bg-white text-black shadow-lg hover:scale-105 active:scale-95 transition-transform flex items-center justify-center"
              aria-label={isPlaying ? 'Jeda' : 'Putar'}
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-black" />
              ) : (
                <Play className="w-6 h-6 fill-black ml-1" />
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
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            onClick={() => setShowToolsMenu(false)}
          >
            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-[#1e1e1e] border border-white/15 rounded-3xl p-5 shadow-2xl text-white space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="font-bold text-sm">Pilihan Lirik</span>
                <button
                  onClick={() => setShowToolsMenu(false)}
                  className="p-1 text-white/60 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Font size choice */}
              <div>
                <label className="text-xs text-white/60 font-semibold block mb-2">
                  Ukuran Teks Lirik
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['md', 'lg', 'xl'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        fontSize === size
                          ? 'bg-white text-black'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {size === 'md' ? 'Sedang' : size === 'lg' ? 'Besar' : 'Ekstra'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action buttons */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={() => {
                    setShowOffsetControls(!showOffsetControls);
                    setShowToolsMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-left transition-colors"
                >
                  <Sliders className="w-4 h-4 text-white/70" />
                  <span>Kalibrasi Penyelarasan Waktu (Sync Offset)</span>
                </button>

                <button
                  onClick={handleCopyLyrics}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-left transition-colors"
                >
                  <Copy className="w-4 h-4 text-white/70" />
                  <span>Salin Semua Lirik</span>
                </button>

                <button
                  onClick={() => {
                    setShowToolsMenu(false);
                    setManualTitle(currentSong?.name || '');
                    setManualArtist(currentSong?.artist?.name || '');
                    setIsManualSearchOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-left transition-colors"
                >
                  <Search className="w-4 h-4 text-white/70" />
                  <span>Cari Lirik Lagu Lain / Manual</span>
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
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setIsManualSearchOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#1a1a1a] border border-white/15 rounded-3xl p-6 shadow-2xl text-left text-white"
            >
              <div className="flex items-center gap-2 mb-3 text-white">
                <Search className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold">Cari Lirik Manual</h3>
              </div>
              <p className="text-xs text-white/60 mb-4">
                Ketik judul lagu dan nama artis untuk mencari penanda waktu karaoke:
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white text-sm focus:outline-none focus:border-white"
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white text-sm focus:outline-none focus:border-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsManualSearchOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white/60 hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-white text-black font-bold text-xs shadow-lg active:scale-95"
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
