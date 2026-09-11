import { Song } from '../types';

type PlaybackListener = (state: {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isBuffering: boolean;
}) => void;

type EndListener = () => void;
type ErrorListener = (err: string) => void;

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

/**
 * Generate a valid 1-second 8kHz mono silent PCM WAV data URI.
 * This provides an active audio frame stream to the native HTMLAudioElement,
 * ensuring the mobile OS (Android/iOS) recognizes the PWA as an active media playback
 * session and does NOT suspend audio or kill lockscreen controls when minimized or screen is locked.
 */
function generateSilentWavDataUri(): string {
  const sampleRate = 8000;
  const numChannels = 1;
  const bitsPerSample = 8;
  const dataSize = 8000; // 1 second of silence
  const totalSize = 44 + dataSize;
  const u8 = new Uint8Array(totalSize);

  // "RIFF"
  u8[0] = 0x52; u8[1] = 0x49; u8[2] = 0x46; u8[3] = 0x46;
  const fileSize = totalSize - 8;
  u8[4] = fileSize & 0xff;
  u8[5] = (fileSize >> 8) & 0xff;
  u8[6] = (fileSize >> 16) & 0xff;
  u8[7] = (fileSize >> 24) & 0xff;

  // "WAVE"
  u8[8] = 0x57; u8[9] = 0x41; u8[10] = 0x56; u8[11] = 0x45;
  // "fmt "
  u8[12] = 0x66; u8[13] = 0x6d; u8[14] = 0x74; u8[15] = 0x20;
  // Subchunk1Size = 16
  u8[16] = 16; u8[17] = 0; u8[18] = 0; u8[19] = 0;
  // AudioFormat = 1 (PCM)
  u8[20] = 1; u8[21] = 0;
  // NumChannels = 1
  u8[22] = 1; u8[23] = 0;
  // SampleRate = 8000
  u8[24] = 0x40; u8[25] = 0x1f; u8[26] = 0; u8[27] = 0;
  // ByteRate = 8000
  u8[28] = 0x40; u8[29] = 0x1f; u8[30] = 0; u8[31] = 0;
  // BlockAlign = 1
  u8[32] = 1; u8[33] = 0;
  // BitsPerSample = 8
  u8[34] = 8; u8[35] = 0;
  // "data"
  u8[36] = 0x64; u8[37] = 0x61; u8[38] = 0x74; u8[39] = 0x61;
  // Subchunk2Size = 8000
  u8[40] = dataSize & 0xff;
  u8[41] = (dataSize >> 8) & 0xff;
  u8[42] = (dataSize >> 16) & 0xff;
  u8[43] = (dataSize >> 24) & 0xff;

  // 8-bit PCM silence is 128 (0x80)
  for (let i = 44; i < totalSize; i++) {
    u8[i] = 128;
  }

  let binary = '';
  for (let i = 0; i < totalSize; i++) {
    binary += String.fromCharCode(u8[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}

class AudioEngine {
  private ytPlayer: any = null;
  private isYTReady = false;
  private currentSong: Song | null = null;
  private listeners: Set<PlaybackListener> = new Set();
  private endListeners: Set<EndListener> = new Set();
  private errorListeners: Set<ErrorListener> = new Set();
  private ticker: NodeJS.Timeout | null = null;
  private targetVolume = 80;
  private targetMuted = false;
  private containerId = 'yt-hidden-audio-player';
  private audioCtx: AudioContext | null = null;
  private userIntentPlaying = false;
  private isManualPause = false;
  private wakeLockSentinel: any = null;
  private lastPositionStateUpdate = 0;
  private nativeAudio: HTMLAudioElement | null = null;
  private silentWavUri: string = '';
  private autoResumeTimers: number[] = [];
  private mediaSessionCallbacks: {
    onPlay?: () => void;
    onPause?: () => void;
    onNext?: () => void;
    onPrev?: () => void;
    onSeek?: (sec: number) => void;
  } | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.silentWavUri = generateSilentWavDataUri();
      } catch {
        // Fallback empty if btoa fails
      }
      this.initNativeAudio();
      this.initYouTubeAPI();
      this.setupVisibilityListener();
    }
  }

  /**
   * Singleton Native HTML5 Audio Element
   * Acts as the top-level Audio Anchor and primary MediaSession host for the OS.
   * Unlike cross-origin iframes, Android/iOS gives first-class media notifications,
   * background audio focus, and lockscreen controls to top-level HTMLAudioElements.
   */
  private initNativeAudio() {
    if (typeof document === 'undefined') return;

    if (!this.nativeAudio) {
      let el = document.getElementById('nexa-native-audio-anchor') as HTMLAudioElement;
      if (!el) {
        el = document.createElement('audio');
        el.id = 'nexa-native-audio-anchor';
        el.setAttribute('playsinline', 'true');
        el.setAttribute('webkit-playsinline', 'true');
        el.setAttribute('x-webkit-airplay', 'allow');
        el.preload = 'auto';
        el.loop = true;
        if (this.silentWavUri) {
          el.src = this.silentWavUri;
        }
        // Very low gain so it produces audio frames for the OS without audible noise
        el.volume = 0.001;
        el.style.position = 'fixed';
        el.style.width = '1px';
        el.style.height = '1px';
        el.style.opacity = '0.01';
        el.style.pointerEvents = 'none';
        el.style.zIndex = '-9999';
        document.body.appendChild(el);
      }
      this.nativeAudio = el;

      // Auto-recovery listeners on native audio element:
      // When audio is interrupted by WhatsApp notification, phone call, or transient focus loss
      this.nativeAudio.addEventListener('pause', () => {
        if (this.userIntentPlaying && !this.isManualPause) {
          this.scheduleAutoResume();
        }
      });

      this.nativeAudio.addEventListener('stalled', () => {
        if (this.userIntentPlaying && !this.isManualPause) {
          this.scheduleAutoResume();
        }
      });

      this.nativeAudio.addEventListener('suspend', () => {
        if (this.userIntentPlaying && !this.isManualPause && this.nativeAudio?.paused) {
          this.scheduleAutoResume();
        }
      });

      this.nativeAudio.addEventListener('ended', () => {
        // If native audio looped or ended, keep it looping
        if (this.userIntentPlaying && !this.isManualPause) {
          this.nativeAudio?.play().catch(() => {});
        }
      });
    }
  }

  private startNativeAudio() {
    this.initNativeAudio();
    if (this.nativeAudio) {
      try {
        if (this.nativeAudio.paused) {
          this.nativeAudio.play().catch(() => {});
        }
      } catch {
        // ignore
      }
    }
  }

  private pauseNativeAudio() {
    if (this.nativeAudio) {
      try {
        this.nativeAudio.pause();
      } catch {
        // ignore
      }
    }
  }

  /**
   * AudioContext oscillator carrier to help retain Android audio focus
   */
  private startCarrier() {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass && !this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  private stopCarrier() {
    try {
      if (this.audioCtx && this.audioCtx.state === 'running') {
        this.audioCtx.suspend().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  /**
   * Automatic Interruption Recovery:
   * When Android receives a notification sound (WhatsApp, Telegram, SMS, etc.)
   * or switches to background/screen lock, the system momentarily steals audio focus.
   * This scheduler attempts progressive recovery so playback continues without user intervention.
   */
  private scheduleAutoResume() {
    if (!this.userIntentPlaying || this.isManualPause) return;
    this.clearAutoResumeTimers();

    // Progressive retry ladder: 60ms, 250ms, 650ms, 1400ms, 2800ms
    const delays = [60, 250, 650, 1400, 2800];
    delays.forEach((delay) => {
      const timer = window.setTimeout(() => {
        if (this.userIntentPlaying && !this.isManualPause) {
          this.attemptRecovery();
        }
      }, delay);
      this.autoResumeTimers.push(timer);
    });
  }

  private clearAutoResumeTimers() {
    this.autoResumeTimers.forEach((t) => clearTimeout(t));
    this.autoResumeTimers = [];
  }

  private attemptRecovery() {
    if (!this.userIntentPlaying || this.isManualPause) return;

    // 1. Ensure native audio anchor is playing
    if (this.nativeAudio && this.nativeAudio.paused) {
      this.nativeAudio.play().catch(() => {});
    }

    // 2. Ensure YouTube player resumes
    if (this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
      try {
        const state = this.ytPlayer.getPlayerState();
        // If not playing (1) and not buffering (3)
        if (state !== 1 && state !== 3 && typeof this.ytPlayer.playVideo === 'function') {
          this.ytPlayer.playVideo();
        }
      } catch {
        // ignore
      }
    }

    // 3. Keep MediaSession active
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
    }

    this.startTicker();
  }

  /**
   * Visibility and App Lifecycle Audit:
   * CRITICAL: NEVER call pause() on visibilitychange, pagehide, blur, or freeze.
   * Instead, actively maintain and protect the playing state.
   */
  private setupVisibilityListener() {
    if (typeof document === 'undefined') return;

    const handleLifecycleCheck = () => {
      if (this.userIntentPlaying && !this.isManualPause) {
        this.startCarrier();
        this.startNativeAudio();
        this.requestWakeLock();
        this.attemptRecovery();
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // App went to background / screen turned off:
        // Do NOT pause! Ensure native audio anchor keeps the audio session alive in Android.
        if (this.userIntentPlaying && !this.isManualPause) {
          this.startNativeAudio();
          // Schedule check in case YouTube player paused due to iframe visibility check
          this.scheduleAutoResume();
        }
      } else {
        // User returned to foreground
        handleLifecycleCheck();
      }
    });

    window.addEventListener('focus', handleLifecycleCheck);
    window.addEventListener('pageshow', handleLifecycleCheck);

    // Audio focus recovery on window blur / freeze
    window.addEventListener('blur', () => {
      if (this.userIntentPlaying && !this.isManualPause) {
        this.scheduleAutoResume();
      }
    });

    if ('onfreeze' in document) {
      (document as any).addEventListener('resume', handleLifecycleCheck);
    }
  }

  private async requestWakeLock() {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        if (!this.wakeLockSentinel) {
          this.wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
          this.wakeLockSentinel.addEventListener('release', () => {
            this.wakeLockSentinel = null;
          });
        }
      } catch {
        // WakeLock request rejected or not supported on this device
      }
    }
  }

  private releaseWakeLock() {
    if (this.wakeLockSentinel) {
      try {
        this.wakeLockSentinel.release();
        this.wakeLockSentinel = null;
      } catch {
        // ignore
      }
    }
  }

  /**
   * Complete MediaSession API Implementation
   * Registers metadata (title, artist, album, multi-size artwork)
   * and action handlers (play, pause, previoustrack, nexttrack, seekto, seekforward, seekbackward, stop).
   */
  public updateMediaSession(
    song: Song,
    callbacks?: {
      onPlay?: () => void;
      onPause?: () => void;
      onNext?: () => void;
      onPrev?: () => void;
      onSeek?: (sec: number) => void;
    }
  ) {
    if (callbacks) {
      this.mediaSessionCallbacks = callbacks;
    }

    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    try {
      const coverUrl =
        song.thumbnails?.[song.thumbnails.length - 1]?.url ||
        song.thumbnails?.[0]?.url ||
        '/pwa-512x512.png';

      const artworkList: MediaImage[] = [
        { src: coverUrl, sizes: '96x96', type: 'image/jpeg' },
        { src: coverUrl, sizes: '128x128', type: 'image/jpeg' },
        { src: coverUrl, sizes: '192x192', type: 'image/jpeg' },
        { src: coverUrl, sizes: '256x256', type: 'image/jpeg' },
        { src: coverUrl, sizes: '384x384', type: 'image/jpeg' },
        { src: coverUrl, sizes: '512x512', type: 'image/jpeg' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      ];

      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.name,
        artist: song.artist?.name || 'NEXA MUSIC',
        album: song.album?.name || 'NEXA MUSIC',
        artwork: artworkList,
      });

      navigator.mediaSession.playbackState = this.userIntentPlaying ? 'playing' : 'paused';

      const cb = this.mediaSessionCallbacks;
      if (cb) {
        navigator.mediaSession.setActionHandler('play', () => {
          if (cb.onPlay) cb.onPlay();
          else this.resume();
        });

        navigator.mediaSession.setActionHandler('pause', () => {
          if (cb.onPause) cb.onPause();
          else this.pause();
        });

        navigator.mediaSession.setActionHandler('nexttrack', () => {
          cb.onNext?.();
        });

        navigator.mediaSession.setActionHandler('previoustrack', () => {
          cb.onPrev?.();
        });

        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime !== undefined) {
            if (cb.onSeek) cb.onSeek(details.seekTime);
            else this.seek(details.seekTime);
          }
        });

        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const skipTime = details?.seekOffset || 10;
          this.seek(Math.max(0, this.getCurrentTime() - skipTime));
        });

        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const skipTime = details?.seekOffset || 10;
          this.seek(Math.min(this.getDuration(), this.getCurrentTime() + skipTime));
        });

        navigator.mediaSession.setActionHandler('stop', () => {
          if (cb.onPause) cb.onPause();
          else this.pause();
        });
      }
    } catch (e) {
      console.warn('[AudioEngine] MediaSession setup warning:', e);
    }
  }

  private initYouTubeAPI() {
    if (typeof window === 'undefined') return;

    if (window.YT && window.YT.Player) {
      this.createPlayer();
      return;
    }

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      this.createPlayer();
    };

    if (!document.getElementById('yt-iframe-script')) {
      const tag = document.createElement('script');
      tag.id = 'yt-iframe-script';
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
    }
  }

  private createPlayer() {
    if (this.ytPlayer) return;

    let container = document.getElementById(this.containerId);
    if (!container) {
      container = document.createElement('div');
      container.id = this.containerId;
      // Position with valid layout geometry so mobile Chrome renders and does not freeze it,
      // but keep it subtle and unobtrusive behind interactive UI
      container.style.position = 'fixed';
      container.style.bottom = '0px';
      container.style.right = '0px';
      container.style.width = '200px';
      container.style.height = '120px';
      container.style.opacity = '0.01';
      container.style.pointerEvents = 'none';
      container.style.overflow = 'hidden';
      container.style.zIndex = '-10';
      document.body.appendChild(container);
    }

    try {
      this.ytPlayer = new window.YT.Player(this.containerId, {
        height: '120',
        width: '200',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            this.isYTReady = true;
            this.ytPlayer.setVolume(this.targetVolume);
            if (this.targetMuted) this.ytPlayer.mute();
            if (this.currentSong && this.userIntentPlaying) {
              this.ytPlayer.loadVideoById(this.currentSong.videoId);
            }
          },
          onStateChange: (event: { data: number }) => {
            // YT.PlayerState: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 video cued
            if (event.data === 0) {
              // Real track ended
              this.userIntentPlaying = false;
              this.isManualPause = true;
              this.stopCarrier();
              this.pauseNativeAudio();
              this.releaseWakeLock();
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'none';
              }
              this.notifyEnded();
            } else if (event.data === 1) {
              // Playing
              this.userIntentPlaying = true;
              this.isManualPause = false;
              this.clearAutoResumeTimers();
              this.startCarrier();
              this.startNativeAudio();
              this.requestWakeLock();
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'playing';
              }
              this.startTicker();
              this.notify();
            } else if (event.data === 2) {
              // Paused
              if (this.userIntentPlaying && !this.isManualPause) {
                // UNINTENDED PAUSE (e.g. WhatsApp notification chime, screen locked, OS backgrounding)
                // Do NOT set isPlaying = false! Keep MediaSession alive and trigger auto-resume!
                this.scheduleAutoResume();
              } else if (this.isManualPause) {
                // Manual user pause
                this.stopTicker();
                if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                  navigator.mediaSession.playbackState = 'paused';
                }
                this.notify();
              }
            } else if (event.data === 3) {
              // Buffering
              this.notify();
            }
          },
          onError: (event: { data: number }) => {
            console.warn('[AudioEngine] YT Player error code:', event.data);
            this.errorListeners.forEach((fn) => fn(`Player error: ${event.data}`));
          },
        },
      });
    } catch (e) {
      console.error('Failed to create YT.Player instance:', e);
    }
  }

  public playSong(song: Song) {
    this.currentSong = song;
    this.userIntentPlaying = true;
    this.isManualPause = false;
    this.clearAutoResumeTimers();
    this.startCarrier();
    this.startNativeAudio();
    this.requestWakeLock();

    if (this.isYTReady && this.ytPlayer && typeof this.ytPlayer.loadVideoById === 'function') {
      try {
        this.ytPlayer.loadVideoById(song.videoId);
        this.ytPlayer.playVideo();
        this.startTicker();
      } catch (err) {
        console.error('Error loading video:', err);
      }
    } else {
      this.initYouTubeAPI();
    }
  }

  public pause() {
    this.userIntentPlaying = false;
    this.isManualPause = true;
    this.clearAutoResumeTimers();
    this.stopCarrier();
    this.pauseNativeAudio();
    this.releaseWakeLock();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'paused';
    }

    if (this.ytPlayer && typeof this.ytPlayer.pauseVideo === 'function') {
      try {
        this.ytPlayer.pauseVideo();
        this.stopTicker();
        this.notify();
      } catch (err) {
        console.error('Pause error:', err);
      }
    }
  }

  public resume() {
    this.userIntentPlaying = true;
    this.isManualPause = false;
    this.clearAutoResumeTimers();
    this.startCarrier();
    this.startNativeAudio();
    this.requestWakeLock();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
    }

    if (this.ytPlayer && typeof this.ytPlayer.playVideo === 'function') {
      try {
        this.ytPlayer.playVideo();
        this.startTicker();
      } catch (err) {
        console.error('Resume error:', err);
      }
    }
  }

  public seek(seconds: number) {
    if (this.ytPlayer && typeof this.ytPlayer.seekTo === 'function') {
      try {
        this.ytPlayer.seekTo(seconds, true);
        this.notify();
      } catch (err) {
        console.error('Seek error:', err);
      }
    }
  }

  public setVolume(volume: number) {
    this.targetVolume = Math.max(0, Math.min(100, volume));
    if (this.ytPlayer && typeof this.ytPlayer.setVolume === 'function') {
      try {
        this.ytPlayer.setVolume(this.targetVolume);
      } catch {
        // ignore
      }
    }
  }

  public setMuted(muted: boolean) {
    this.targetMuted = muted;
    if (this.ytPlayer) {
      try {
        if (muted && typeof this.ytPlayer.mute === 'function') {
          this.ytPlayer.mute();
        } else if (!muted && typeof this.ytPlayer.unMute === 'function') {
          this.ytPlayer.unMute();
        }
      } catch {
        // ignore
      }
    }
  }

  public getCurrentTime(): number {
    if (this.ytPlayer && typeof this.ytPlayer.getCurrentTime === 'function') {
      try {
        return this.ytPlayer.getCurrentTime() || 0;
      } catch {
        return 0;
      }
    }
    return 0;
  }

  public getDuration(): number {
    if (this.ytPlayer && typeof this.ytPlayer.getDuration === 'function') {
      try {
        const d = this.ytPlayer.getDuration();
        if (d && d > 0) return d;
      } catch {
        // ignore
      }
    }
    return this.currentSong?.duration || 0;
  }

  public isPlayingState(): boolean {
    // If the user intended to play and did NOT pause manually,
    // consider it playing even during momentary transient interruptions/auto-resumes
    if (this.userIntentPlaying && !this.isManualPause) {
      return true;
    }
    if (this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
      try {
        return this.ytPlayer.getPlayerState() === 1; // 1 = playing
      } catch {
        return false;
      }
    }
    return false;
  }

  private startTicker() {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = setInterval(() => {
      this.notify();
    }, 100);
    this.notify();
  }

  private stopTicker() {
    if (this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }

  private notify() {
    const currentTime = this.getCurrentTime();
    const duration = this.getDuration();
    const isPlaying = this.isPlayingState();
    let isBuffering = false;

    if (this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
      try {
        isBuffering = this.ytPlayer.getPlayerState() === 3;
      } catch {
        // ignore
      }
    }

    // Sync native Android/iOS lockscreen position slider every 1000ms
    const now = Date.now();
    if (
      isPlaying &&
      duration > 0 &&
      typeof navigator !== 'undefined' &&
      'mediaSession' in navigator &&
      'setPositionState' in navigator.mediaSession
    ) {
      if (now - this.lastPositionStateUpdate > 1000) {
        this.lastPositionStateUpdate = now;
        try {
          navigator.mediaSession.setPositionState({
            duration: Math.max(duration, 1),
            playbackRate: 1,
            position: Math.min(Math.max(0, currentTime), duration),
          });
        } catch {
          // ignore
        }
      }
    }

    const state = { currentTime, duration, isPlaying, isBuffering };
    this.listeners.forEach((fn) => fn(state));
  }

  private notifyEnded() {
    this.stopTicker();
    this.endListeners.forEach((fn) => fn());
  }

  public subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public onEnded(listener: EndListener): () => void {
    this.endListeners.add(listener);
    return () => this.endListeners.delete(listener);
  }

  public onError(listener: ErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }
}

export const audioEngine = new AudioEngine();

