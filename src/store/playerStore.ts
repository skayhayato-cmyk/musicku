import { create } from 'zustand';
import { Song, RepeatMode, LyricsData } from '../types';
import { audioEngine } from '../lib/audioEngine';
import { api } from '../lib/api';
import { shuffleArray } from '../lib/utils';
import { useLibraryStore } from './libraryStore';

interface PlayerState {
  currentSong: Song | null;
  isPlaying: boolean;
  isBuffering: boolean;
  isAutoplayBlocked: boolean;
  currentTime: number;
  duration: number;
  volume: number; // 0 - 100
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  queue: Song[];
  queueIndex: number;
  originalQueue: Song[];
  isNowPlayingOpen: boolean;
  isLyricsOpen: boolean;
  isQueueOpen: boolean;
  lyrics: LyricsData | null;
  isLoadingLyrics: boolean;

  // Actions
  playSong: (song: Song, queueList?: Song[]) => void;
  togglePlay: () => void;
  nextSong: () => void;
  previousSong: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (song: Song) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  setNowPlayingOpen: (open: boolean) => void;
  setLyricsOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  fetchLyrics: (customTitle?: string, customArtist?: string, force?: boolean) => Promise<void>;
  dismissAutoplayBanner: () => void;
  resumeAutoplay: () => void;
}

// Persist volume, repeat, and full player state in localStorage
const savedVolume = Number(localStorage.getItem('vs_volume') ?? 80);
const savedRepeat = (localStorage.getItem('vs_repeat') as RepeatMode) || 'off';
const savedShuffle = localStorage.getItem('vs_shuffle') === 'true';

const STORAGE_KEY = 'nexamusic_player_saved_state';

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        currentSong: p.currentSong || null,
        queue: Array.isArray(p.queue) ? p.queue : [],
        queueIndex: typeof p.queueIndex === 'number' ? p.queueIndex : -1,
        originalQueue: Array.isArray(p.originalQueue) ? p.originalQueue : (Array.isArray(p.queue) ? p.queue : []),
        currentTime: typeof p.currentTime === 'number' ? p.currentTime : 0,
        duration: p.currentSong?.duration || 0,
        volume: typeof p.volume === 'number' ? p.volume : (isNaN(savedVolume) ? 80 : savedVolume),
        repeatMode: p.repeatMode || savedRepeat,
        isShuffle: typeof p.isShuffle === 'boolean' ? p.isShuffle : savedShuffle,
      };
    }
  } catch {}
  return null;
}

let saveTimer: any = null;
function persistState(state: {
  currentSong: Song | null;
  queue: Song[];
  queueIndex: number;
  originalQueue: Song[];
  currentTime: number;
  volume: number;
  repeatMode: RepeatMode;
  isShuffle: boolean;
}) {
  if (typeof window === 'undefined') return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          currentSong: state.currentSong,
          queue: state.queue,
          queueIndex: state.queueIndex,
          originalQueue: state.originalQueue,
          currentTime: Math.floor(state.currentTime || 0),
          volume: state.volume,
          repeatMode: state.repeatMode,
          isShuffle: state.isShuffle,
        })
      );
    } catch {}
  }, 1000);
}

const restored = loadSavedState();

export const usePlayerStore = create<PlayerState>((set, get) => {
  // Sync with audioEngine events
  audioEngine.subscribe(({ currentTime, duration, isPlaying, isBuffering }) => {
    const state = get();
    set({
      currentTime,
      duration: duration > 0 ? duration : state.duration,
      isPlaying,
      isBuffering,
    });

    // Auto save playback progress periodically
    persistState({
      currentSong: state.currentSong,
      queue: state.queue,
      queueIndex: state.queueIndex,
      originalQueue: state.originalQueue,
      currentTime,
      volume: state.volume,
      repeatMode: state.repeatMode,
      isShuffle: state.isShuffle,
    });
  });

  audioEngine.onEnded(() => {
    const { repeatMode, nextSong, seekTo, isPlaying } = get();
    if (repeatMode === 'one') {
      seekTo(0);
      audioEngine.resume();
    } else {
      nextSong();
    }
  });

  let retryCount = 0;
  audioEngine.onError((err) => {
    console.warn('[PlayerStore] Audio playback error:', err);
    const { isPlaying, currentSong, nextSong } = get();
    if (isPlaying) {
      if (currentSong && retryCount < 2) {
        retryCount++;
        setTimeout(() => {
          audioEngine.playSong(currentSong);
        }, 1200);
      } else {
        retryCount = 0;
        setTimeout(() => {
          nextSong();
        }, 1000);
      }
    }
  });

  return {
    currentSong: restored?.currentSong || null,
    isPlaying: false,
    isBuffering: false,
    isAutoplayBlocked: false,
    currentTime: restored?.currentTime || 0,
    duration: restored?.duration || 0,
    volume: restored?.volume ?? (isNaN(savedVolume) ? 80 : savedVolume),
    isMuted: false,
    isShuffle: restored?.isShuffle ?? savedShuffle,
    repeatMode: restored?.repeatMode || savedRepeat,
    queue: restored?.queue || [],
    queueIndex: typeof restored?.queueIndex === 'number' ? restored.queueIndex : -1,
    originalQueue: restored?.originalQueue || restored?.queue || [],
    isNowPlayingOpen: false,
    isLyricsOpen: false,
    isQueueOpen: false,
    lyrics: null,
    isLoadingLyrics: false,

    dismissAutoplayBanner: () => set({ isAutoplayBlocked: false }),

    resumeAutoplay: () => {
      audioEngine.resume();
      set({ isAutoplayBlocked: false, isPlaying: true });
    },

    playSong: (song: Song, queueList?: Song[]) => {
      let finalQueue = get().queue;
      let currentIndex = -1;

      if (queueList && queueList.length > 0) {
        finalQueue = [...queueList];
        currentIndex = finalQueue.findIndex((s) => s.videoId === song.videoId);
        if (currentIndex === -1) {
          finalQueue.unshift(song);
          currentIndex = 0;
        }
      } else {
        // If not in current queue, add it
        const existingIdx = finalQueue.findIndex((s) => s.videoId === song.videoId);
        if (existingIdx !== -1) {
          currentIndex = existingIdx;
        } else {
          finalQueue = [...finalQueue, song];
          currentIndex = finalQueue.length - 1;
        }
      }

      set({
        currentSong: song,
        queue: finalQueue,
        originalQueue: queueList ? [...queueList] : get().originalQueue,
        queueIndex: currentIndex,
        currentTime: 0,
        duration: song.duration || 0,
        isPlaying: true,
        lyrics: null,
      });

      // Add to recently played history in libraryStore
      useLibraryStore.getState().addToHistory(song);

      // Play via audioEngine
      audioEngine.playSong(song);

      // Register MediaSession with lockscreen and notification callbacks
      audioEngine.updateMediaSession(song, {
        onPlay: () => {
          audioEngine.resume();
          set({ isPlaying: true });
        },
        onPause: () => {
          audioEngine.pause();
          set({ isPlaying: false });
        },
        onNext: () => get().nextSong(),
        onPrev: () => get().previousSong(),
        onSeek: (sec: number) => get().seekTo(sec),
      });

      // Fetch lyrics in background
      get().fetchLyrics();
    },

    togglePlay: () => {
      const { isPlaying, currentSong } = get();
      if (!currentSong) return;

      if (isPlaying) {
        audioEngine.pause();
        set({ isPlaying: false });
      } else {
        audioEngine.resume();
        set({ isPlaying: true });
      }
    },

    nextSong: () => {
      const { queue, queueIndex, repeatMode, playSong } = get();
      if (queue.length === 0) return;

      let nextIndex = queueIndex + 1;
      if (nextIndex >= queue.length) {
        if (repeatMode === 'all') {
          nextIndex = 0;
        } else {
          // Finished queue
          audioEngine.pause();
          set({ isPlaying: false });
          return;
        }
      }

      const nextTrack = queue[nextIndex];
      if (nextTrack) {
        playSong(nextTrack);
      }
    },

    previousSong: () => {
      const { queue, queueIndex, currentTime, seekTo, playSong } = get();
      // If played more than 3 seconds, restart current track
      if (currentTime > 3) {
        seekTo(0);
        return;
      }

      if (queue.length === 0) return;
      let prevIndex = queueIndex - 1;
      if (prevIndex < 0) {
        prevIndex = queue.length - 1;
      }

      const prevTrack = queue[prevIndex];
      if (prevTrack) {
        playSong(prevTrack);
      }
    },

    seekTo: (seconds: number) => {
      audioEngine.seek(seconds);
      set({ currentTime: seconds });
    },

    setVolume: (volume: number) => {
      const clamped = Math.max(0, Math.min(100, volume));
      audioEngine.setVolume(clamped);
      localStorage.setItem('vs_volume', String(clamped));
      set({ volume: clamped, isMuted: clamped === 0 });
    },

    toggleMute: () => {
      const { isMuted, volume } = get();
      const newMuted = !isMuted;
      audioEngine.setMuted(newMuted);
      set({ isMuted: newMuted });
    },

    toggleShuffle: () => {
      const { isShuffle, queue, currentSong, originalQueue } = get();
      const newShuffle = !isShuffle;
      localStorage.setItem('vs_shuffle', String(newShuffle));

      if (newShuffle) {
        // Shuffle queue keeping current song at index 0
        const others = queue.filter((s) => s.videoId !== currentSong?.videoId);
        const shuffled = shuffleArray(others);
        const newQueue = currentSong ? [currentSong, ...shuffled] : shuffled;
        set({
          isShuffle: true,
          queue: newQueue,
          queueIndex: currentSong ? 0 : -1,
        });
      } else {
        // Restore original order
        if (originalQueue.length > 0) {
          const origIdx = currentSong
            ? originalQueue.findIndex((s) => s.videoId === currentSong.videoId)
            : -1;
          set({
            isShuffle: false,
            queue: [...originalQueue],
            queueIndex: origIdx,
          });
        } else {
          set({ isShuffle: false });
        }
      }
    },

    cycleRepeat: () => {
      const { repeatMode } = get();
      const modes: RepeatMode[] = ['off', 'all', 'one'];
      const nextMode = modes[(modes.indexOf(repeatMode) + 1) % modes.length];
      localStorage.setItem('vs_repeat', nextMode);
      set({ repeatMode: nextMode });
    },

    addToQueue: (song: Song) => {
      const { queue } = get();
      set({ queue: [...queue, song] });
    },

    removeFromQueue: (index: number) => {
      const { queue, queueIndex } = get();
      const newQueue = [...queue];
      newQueue.splice(index, 1);
      let newIndex = queueIndex;
      if (index < queueIndex) {
        newIndex--;
      } else if (index === queueIndex && newQueue.length > 0) {
        newIndex = Math.min(queueIndex, newQueue.length - 1);
      }
      set({ queue: newQueue, queueIndex: newIndex });
    },

    reorderQueue: (fromIndex: number, toIndex: number) => {
      const { queue, queueIndex } = get();
      const newQueue = [...queue];
      const [moved] = newQueue.splice(fromIndex, 1);
      newQueue.splice(toIndex, 0, moved);

      // Adjust queueIndex if needed
      let newIndex = queueIndex;
      if (fromIndex === queueIndex) {
        newIndex = toIndex;
      } else if (fromIndex < queueIndex && toIndex >= queueIndex) {
        newIndex--;
      } else if (fromIndex > queueIndex && toIndex <= queueIndex) {
        newIndex++;
      }

      set({ queue: newQueue, queueIndex: newIndex });
    },

    clearQueue: () => {
      const { currentSong } = get();
      set({
        queue: currentSong ? [currentSong] : [],
        queueIndex: currentSong ? 0 : -1,
      });
    },

    setNowPlayingOpen: (open: boolean) => set({ isNowPlayingOpen: open }),
    setLyricsOpen: (open: boolean) => set({ isLyricsOpen: open }),
    setQueueOpen: (open: boolean) => set({ isQueueOpen: open }),

    fetchLyrics: async (customTitle?: string, customArtist?: string, force?: boolean) => {
      const { currentSong } = get();
      if (!currentSong) return;

      set({ isLoadingLyrics: true });
      try {
        const lyrics = await api.getLyrics(
          currentSong.videoId,
          customTitle || currentSong.name,
          customArtist || currentSong.artist?.name,
          currentSong.duration,
          force
        );
        set({ lyrics, isLoadingLyrics: false });
      } catch {
        set({ lyrics: null, isLoadingLyrics: false });
      }
    },
  };
});
