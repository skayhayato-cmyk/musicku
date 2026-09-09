import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { useUIStore } from '../../store/uiStore';
import { formatTime, decodeHtmlEntities, cleanLyricLineText } from '../../lib/utils';
import {
  Mic2,
  Sparkles,
  RotateCcw,
  Copy,
  AlignLeft,
  AlignCenter,
  Play,
  Search,
  Sliders,
  Check,
  Music,
  Clock,
  Compass,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LyricsViewProps {
  compact?: boolean;
  alignCenterDefault?: boolean;
}

type FontSizeOption = 'sm' | 'md' | 'lg' | 'xl';

export const LyricsView: React.FC<LyricsViewProps> = ({
  compact = false,
  alignCenterDefault = true,
}) => {
  const {
    currentSong,
    lyrics,
    isLoadingLyrics,
    currentTime,
    seekTo,
    isPlaying,
    fetchLyrics,
  } = usePlayerStore();
  const { addToast } = useUIStore();

  const activeLineRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const resumeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [fontSize, setFontSize] = useState<FontSizeOption>('md');
  const [isCentered, setIsCentered] = useState(alignCenterDefault);
  const [isAutoScroll, setIsAutoScroll] = useState(true);
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [userHasScrolled, setUserHasScrolled] = useState(false);
  const [syncOffset, setSyncOffset] = useState<number>(0); // manual user calibration offset in seconds
  const [showOffsetControls, setShowOffsetControls] = useState(false);

  // Manual search modal state
  const [isManualSearchOpen, setIsManualSearchOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualArtist, setManualArtist] = useState('');

  const syncedLines = lyrics?.syncedLyrics;
  const plainText = lyrics?.plainLyrics;

  // Cleaned plain text with normalized spacing and stanzas
  const cleanedPlainText = useMemo(() => {
    if (!plainText) return '';
    let text = decodeHtmlEntities(plainText);
    // Remove Genius artifacts if any leaked through
    text = text.replace(/\d*Embed\s*$/i, '').trim();
    // Normalize excessive multiple newlines to max 2
    text = text.replace(/\n{3,}/g, '\n\n');
    return text;
  }, [plainText]);

  // Cleaned synchronized lyrics
  const cleanedSyncedLines = useMemo(() => {
    if (!syncedLines || syncedLines.length === 0) return [];
    return syncedLines.map((line) => ({
      ...line,
      text: cleanLyricLineText(line.text),
    }));
  }, [syncedLines]);

  // Sync time adjusted by user fine-tuning offset
  const effectiveTime = Math.max(0, currentTime + syncOffset);

  // Identify active lyric line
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

  // Calculate line singing progress (0 to 100%)
  const activeLineProgress = useMemo(() => {
    if (activeIndex === -1 || !cleanedSyncedLines || !cleanedSyncedLines[activeIndex]) return 0;
    const currentLine = cleanedSyncedLines[activeIndex];
    const currentLineTime = currentLine.time;
    const nextLineTime = cleanedSyncedLines[activeIndex + 1]?.time || currentLineTime + 4.5;
    
    // Calculate realistic duration for singing this specific line
    const textLen = currentLine.text.length;
    const expectedSingDuration = Math.min(
      nextLineTime - currentLineTime,
      Math.max(1.8, textLen * 0.15 + 1.2)
    );

    const elapsedInLine = Math.max(0, effectiveTime - currentLineTime);
    return Math.min(100, (elapsedInLine / expectedSingDuration) * 100);
  }, [activeIndex, cleanedSyncedLines, effectiveTime]);

  // Smooth scroll container to active line with fluid cubic easing animation
  const scrollAnimationRef = useRef<number | null>(null);

  const scrollToActiveLine = useCallback((smooth = true) => {
    const container = scrollContainerRef.current;
    const el = activeLineRef.current;
    if (!container || !el) return;

    if (scrollAnimationRef.current) {
      cancelAnimationFrame(scrollAnimationRef.current);
      scrollAnimationRef.current = null;
    }

    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const currentScrollTop = container.scrollTop;
    const elRelativeTop = elRect.top - containerRect.top + currentScrollTop;
    // Optical focal center: ~38% from top for optimal reading ahead
    const focalOffset = container.clientHeight * 0.38;
    const targetScrollTop = Math.max(0, elRelativeTop - focalOffset + el.clientHeight / 2);

    if (!smooth) {
      container.scrollTop = targetScrollTop;
      return;
    }

    const start = container.scrollTop;
    const change = targetScrollTop - start;
    if (Math.abs(change) < 3) return;

    const duration = 480; // ms for ultra-smooth fluid drift
    const startTime = performance.now();

    // Smooth cubic bezier easing
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = easeOutCubic(progress);
      container.scrollTop = start + change * eased;

      if (progress < 1) {
        scrollAnimationRef.current = requestAnimationFrame(step);
      } else {
        scrollAnimationRef.current = null;
      }
    };

    scrollAnimationRef.current = requestAnimationFrame(step);
  }, []);

  // Smooth scroll effect triggered by activeIndex changes
  useEffect(() => {
    if (!isAutoScroll || userHasScrolled) return;
    const timeout = setTimeout(() => {
      scrollToActiveLine(true);
    }, 40);
    return () => clearTimeout(timeout);
  }, [activeIndex, isAutoScroll, userHasScrolled, scrollToActiveLine]);

  // Handle user manual scroll: pause auto-scroll and set a graceful 4.5s resume timer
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
      scrollToActiveLine(true);
    }, 4500);
  }, [userHasScrolled, scrollToActiveLine]);

  // Cleanup scroll resume timer
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  // Explicit resume button click
  const handleResumeAutoScroll = () => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    setUserHasScrolled(false);
    setIsAutoScroll(true);
    scrollToActiveLine(true);
  };

  // Jump to specific line on click
  const handleLineClick = (time: number) => {
    seekTo(Math.max(0, time - syncOffset));
    setUserHasScrolled(false);
    setIsAutoScroll(true);
  };

  const handleCopyLyrics = () => {
    if (!lyrics) return;
    const textToCopy =
      cleanedPlainText ||
      (cleanedSyncedLines.map((l) => l.text).join('\n') ?? '');

    if (textToCopy) {
      navigator.clipboard?.writeText(textToCopy);
      addToast('Lirik Disalin', 'Lirik lengkap telah disalin ke papan klip', 'info');
    }
  };

  const handleManualSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    setIsManualSearchOpen(false);
    fetchLyrics(manualTitle.trim(), manualArtist.trim(), true);
    addToast('Mencari Lirik...', `Mencari "${manualTitle}"`, 'info');
  };

  // Font size classes
  const getFontSizeClasses = (size: FontSizeOption, isActive: boolean) => {
    switch (size) {
      case 'sm':
        return isActive
          ? 'text-lg sm:text-xl md:text-2xl font-black'
          : 'text-sm sm:text-base md:text-lg font-medium';
      case 'md':
        return isActive
          ? 'text-xl sm:text-2xl md:text-3xl font-black'
          : 'text-base sm:text-lg md:text-xl font-medium';
      case 'lg':
        return isActive
          ? 'text-2xl sm:text-3xl md:text-4xl font-black'
          : 'text-lg sm:text-xl md:text-2xl font-semibold';
      case 'xl':
        return isActive
          ? 'text-3xl sm:text-4xl md:text-5xl font-black'
          : 'text-xl sm:text-2xl md:text-3xl font-semibold';
    }
  };

  // Loading State
  if (isLoadingLyrics) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-white/70 space-y-4 px-4 text-center select-none">
        <div className="relative">
          <div className="w-14 h-14 rounded-full border-2 border-white/20 border-t-white animate-spin" />
          <Sparkles className="w-6 h-6 text-white absolute inset-0 m-auto animate-pulse" />
        </div>
        <div>
          <p className="text-base sm:text-lg font-bold text-white tracking-tight">
            Menyelaraskan Lirik & Suara...
          </p>
          <p className="text-xs text-white/60 mt-1 max-w-xs mx-auto">
            Mencari penanda waktu sinkronisasi karaoke untuk "{currentSong?.name}"
          </p>
        </div>
      </div>
    );
  }

  // No Lyrics Found State
  if (!lyrics || (!cleanedSyncedLines.length && !cleanedPlainText)) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-white/50 space-y-4 px-6 text-center select-none">
        <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/40 shadow-inner">
          <Mic2 className="w-8 h-8 stroke-[1.5]" />
        </div>
        <div className="max-w-sm">
          <p className="text-base sm:text-lg font-bold text-white">
            Lirik Belum Tersedia
          </p>
          <p className="text-xs sm:text-sm text-white/60 mt-1">
            Judul "{currentSong?.name}" belum terhubung dengan tanda waktu otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            onClick={() => fetchLyrics(undefined, undefined, true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all active:scale-95"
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
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs font-bold transition-all active:scale-95 shadow-lg shadow-white/20"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Cari Lirik Manual</span>
          </button>
        </div>

        {/* Manual search modal */}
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
                className="w-full max-w-md bg-[#161616] border border-white/15 rounded-3xl p-6 shadow-2xl text-left"
              >
                <div className="flex items-center gap-2 mb-3 text-white">
                  <Search className="w-5 h-5 text-white" />
                  <h3 className="text-base font-bold">Cari Lirik Tersinkronisasi</h3>
                </div>
                <p className="text-xs text-white/60 mb-4">
                  Ketik judul lagu dan penyanyi tanpa teks "(Official Audio/Video)" untuk pencocokan audio terbaik:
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
                      placeholder="Contoh: Sialan"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white text-sm focus:outline-none focus:border-white"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-1">
                      Nama Penyanyi / Artis
                    </label>
                    <input
                      type="text"
                      value={manualArtist}
                      onChange={(e) => setManualArtist(e.target.value)}
                      placeholder="Contoh: Mahalini"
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
  }

  const isSynced = Boolean(cleanedSyncedLines && cleanedSyncedLines.length > 0);

  return (
    <div className="relative h-full flex flex-col min-h-0 w-full select-none">
      {/* Top Floating Glass Toolbar */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-black/60 backdrop-blur-xl border-b border-white/10 text-xs text-white/80 rounded-t-2xl">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Synced Badge */}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
              isSynced
                ? 'bg-white/20 text-white border border-white/30 shadow-[0_0_12px_rgba(255,255,255,0.18)]'
                : 'bg-white/10 text-white/70'
            }`}
          >
            <Mic2 className="w-3 h-3 text-white" />
            <span>{isSynced ? 'Karaoke Tersinkron' : 'Teks Biasa'}</span>
          </span>

          {/* Sync Offset Quick Fine-tune Button */}
          {isSynced && (
            <button
              onClick={() => setShowOffsetControls(!showOffsetControls)}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-all ${
                syncOffset !== 0
                  ? 'bg-white/25 text-white border border-white/40 shadow-sm'
                  : 'hover:bg-white/10 text-white/60'
              }`}
              title="Atur Penyelarasan Waktu Lirik dan Suara"
            >
              <Sliders className="w-3 h-3" />
              <span>
                {syncOffset !== 0
                  ? `${syncOffset > 0 ? '+' : ''}${syncOffset.toFixed(1)}s`
                  : 'Kalibrasi'}
              </span>
            </button>
          )}

          {/* Time indicator button */}
          {isSynced && (
            <button
              onClick={() => setShowTimestamps(!showTimestamps)}
              className={`px-2 py-1 rounded-lg text-[11px] transition-colors ${
                showTimestamps
                  ? 'bg-white/20 text-white font-semibold'
                  : 'hover:bg-white/10 text-white/60'
              }`}
              title={showTimestamps ? 'Sembunyikan Cap Waktu' : 'Tampilkan Cap Waktu'}
            >
              <span className="font-mono">{formatTime(effectiveTime)}</span>
            </button>
          )}
        </div>

        {/* Right Tools: Font Size, Alignment, Copy, Manual Search */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          {/* Font Size Selector */}
          <div className="flex items-center bg-white/5 rounded-lg p-0.5 border border-white/10">
            {(['sm', 'md', 'lg', 'xl'] as FontSizeOption[]).map((size) => (
              <button
                key={size}
                onClick={() => setFontSize(size)}
                className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded text-[10px] sm:text-[11px] font-bold uppercase transition-all ${
                  fontSize === size
                    ? 'bg-white text-black shadow'
                    : 'text-white/50 hover:text-white'
                }`}
                title={`Ukuran Teks: ${size.toUpperCase()}`}
              >
                {size}
              </button>
            ))}
          </div>

          {/* Alignment toggle */}
          <button
            onClick={() => setIsCentered(!isCentered)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors"
            title={isCentered ? 'Rata Kiri' : 'Rata Tengah'}
          >
            {isCentered ? (
              <AlignCenter className="w-3.5 h-3.5" />
            ) : (
              <AlignLeft className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Copy Lyrics */}
          <button
            onClick={handleCopyLyrics}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors"
            title="Salin Semua Lirik"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {/* Manual search button */}
          <button
            onClick={() => {
              setManualTitle(currentSong?.name || '');
              setManualArtist(currentSong?.artist?.name || '');
              setIsManualSearchOpen(true);
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors"
            title="Cari Lirik Lagu Lain / Spesifik"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sync Offset Quick Calibration Panel */}
      <AnimatePresence>
        {showOffsetControls && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-[#11131a] border-b border-white/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/90"
          >
            <div className="flex items-center gap-1.5 text-white/70 text-[11px]">
              <Compass className="w-3.5 h-3.5 text-white" />
              <span>Kalibrasi tracking lirik dengan suara (jika mendahului/terlambat):</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setSyncOffset((prev) => parseFloat((prev - 0.5).toFixed(1)))}
                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-mono font-bold"
                title="Perlambat lirik 0.5 detik"
              >
                -0.5s
              </button>
              <button
                onClick={() => setSyncOffset((prev) => parseFloat((prev - 0.2).toFixed(1)))}
                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-mono font-bold"
                title="Perlambat lirik 0.2 detik"
              >
                -0.2s
              </button>
              <button
                onClick={() => setSyncOffset(0)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  syncOffset === 0
                    ? 'bg-white text-black font-extrabold'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                Pas (0.0s)
              </button>
              <button
                onClick={() => setSyncOffset((prev) => parseFloat((prev + 0.2).toFixed(1)))}
                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-mono font-bold"
                title="Percepat lirik 0.2 detik"
              >
                +0.2s
              </button>
              <button
                onClick={() => setSyncOffset((prev) => parseFloat((prev + 0.5).toFixed(1)))}
                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs font-mono font-bold"
                title="Percepat lirik 0.5 detik"
              >
                +0.5s
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Scrollable Lyrics Body with Apple Music soft edge vignette mask */}
      <div
        ref={scrollContainerRef}
        onWheel={handleUserScroll}
        onTouchMove={handleUserScroll}
        style={{
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 8%, black 90%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 8%, black 90%, transparent 100%)',
        }}
        className={`flex-1 overflow-y-auto px-4 sm:px-8 md:px-12 py-10 sm:py-16 space-y-6 sm:space-y-8 scroll-smooth ${
          isCentered ? 'text-center' : 'text-left'
        }`}
      >
        {isSynced ? (
          cleanedSyncedLines.map((line, idx) => {
            const isActive = idx === activeIndex;
            const distance = Math.abs(idx - activeIndex);
            const isPassed = idx < activeIndex;
            const sizeClass = getFontSizeClasses(fontSize, isActive);
            const isInstrumental = line.text === '♪ ♪ ♪';

            // Calculate dynamic opacity and scale
            let lineOpacity = 'opacity-30';
            let lineScale = 0.98;
            if (isActive) {
              lineOpacity = 'opacity-100';
              lineScale = 1.04;
            } else if (distance === 1) {
              lineOpacity = 'opacity-65';
              lineScale = 1.0;
            } else if (distance === 2) {
              lineOpacity = 'opacity-45';
              lineScale = 0.99;
            }

            return (
              <motion.div
                key={`${line.time}-${idx}`}
                ref={isActive ? activeLineRef : null}
                onClick={() => handleLineClick(line.time)}
                animate={{
                  scale: lineScale,
                  opacity: isActive ? 1 : isPassed ? 0.45 : 0.6,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 260,
                  damping: 24,
                }}
                className={`group relative cursor-pointer py-2.5 sm:py-3 rounded-2xl px-4 -mx-4 transition-colors duration-200 hover:bg-white/[0.06] ${
                  isActive
                    ? 'bg-white/[0.05] shadow-[0_4px_30px_rgba(255,255,255,0.06)] border border-white/10'
                    : ''
                }`}
              >
                <div
                  className={`flex items-baseline gap-3 ${
                    isCentered ? 'justify-center' : 'justify-start'
                  }`}
                >
                  {/* Timestamp tag */}
                  {showTimestamps && (
                    <span
                      className={`font-mono text-[10px] sm:text-xs shrink-0 select-none transition-colors ${
                        isActive
                          ? 'text-white font-bold'
                          : 'text-white/30 group-hover:text-white/60'
                      }`}
                    >
                      {formatTime(line.time)}
                    </span>
                  )}

                  {/* Lyric text with continuous fluid karaoke glow illumination */}
                  <div className="relative inline-block max-w-3xl">
                    <p
                      className={`${sizeClass} tracking-tight leading-relaxed transition-all duration-300 select-none ${
                        isActive
                          ? 'font-black drop-shadow-[0_0_24px_rgba(255,255,255,0.65)]'
                          : isPassed
                          ? 'text-white/40 group-hover:text-white/75'
                          : 'text-white/30 group-hover:text-white/70'
                      } ${isInstrumental ? 'italic text-white/50 flex items-center gap-2 justify-center' : ''}`}
                      style={
                        isActive && isPlaying && !isInstrumental
                          ? {
                              backgroundImage: `linear-gradient(to right, #ffffff 0%, #ffffff ${activeLineProgress}%, rgba(255, 255, 255, 0.35) ${Math.min(
                                100,
                                activeLineProgress + 4
                              )}%, rgba(255, 255, 255, 0.35) 100%)`,
                              WebkitBackgroundClip: 'text',
                              WebkitTextFillColor: 'transparent',
                            }
                          : undefined
                      }
                    >
                      {isInstrumental && <Music className="w-4 h-4 inline animate-pulse" />}
                      <span>{line.text}</span>
                    </p>

                    {/* Active Karaoke Progress indicator */}
                    {isActive && isPlaying && !isInstrumental && (
                      <div className="h-1 w-full bg-white/10 rounded-full mt-2 overflow-hidden shadow-inner">
                        <div
                          className="h-full bg-gradient-to-r from-white via-zinc-200 to-white transition-all duration-150 ease-linear shadow-[0_0_10px_rgba(255,255,255,0.9)]"
                          style={{ width: `${activeLineProgress}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Active equalizer badge */}
                  {isActive && isPlaying && (
                    <span
                      className="inline-flex items-end gap-0.5 ml-2 shrink-0 h-4 self-center opacity-90"
                      title="Sedang Dinyanyikan"
                    >
                      <span className="w-1 bg-white rounded-full animate-equalizer-1" />
                      <span className="w-1 bg-white rounded-full animate-equalizer-2" />
                      <span className="w-1 bg-white rounded-full animate-equalizer-3" />
                    </span>
                  )}
                </div>
              </motion.div>
            );
          })
        ) : (
          <div
            className={`whitespace-pre-line leading-relaxed max-w-2xl mx-auto font-medium text-white/85 ${getFontSizeClasses(
              fontSize,
              false
            )}`}
          >
            {cleanedPlainText}
          </div>
        )}

        {/* Bottom padding spacer */}
        <div className="h-32 sm:h-44" />
      </div>

      {/* Floating "Ikuti Musik" pill button when user manually scrolls away */}
      <AnimatePresence>
        {userHasScrolled && isSynced && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30"
          >
            <button
              onClick={handleResumeAutoScroll}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-xs font-extrabold shadow-[0_8px_25px_rgba(255,255,255,0.35)] hover:scale-105 transition-all active:scale-95 border border-white/40"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Ikuti Musik</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Manual search modal */}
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
              className="w-full max-w-md bg-gradient-to-b from-[#222222] to-[#121212] border border-white/15 rounded-3xl p-6 shadow-2xl text-left"
            >
              <div className="flex items-center gap-2 mb-3 text-white">
                <Search className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold">Cari Lirik Spesifik</h3>
              </div>
              <p className="text-xs text-white/60 mb-4">
                Ketik judul lagu dan nama artis yang bersih untuk mencocokkan lirik karaoke otomatis:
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
                    placeholder="Contoh: Tak Segampang Itu"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white text-sm focus:outline-none focus:border-white"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-1">
                    Nama Penyanyi / Artis
                  </label>
                  <input
                    type="text"
                    value={manualArtist}
                    onChange={(e) => setManualArtist(e.target.value)}
                    placeholder="Contoh: Anggi Marito"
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
                    className="px-5 py-2 rounded-xl bg-white text-black font-bold text-xs shadow-lg active:scale-95 hover:bg-zinc-200 transition-colors"
                  >
                    Cari Sekarang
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
