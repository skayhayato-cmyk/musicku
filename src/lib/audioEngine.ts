import { Song } from '../types';
import { getSongDisplayMeta, getBestThumbnail } from './utils';

type PlaybackListener = (state: {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isBuffering: boolean;
  streamSource?: string | null;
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
 * Generate a valid 1-second 44.1kHz 16-bit mono inaudible PCM WAV data URI.
 * Emits a 19.5kHz tone at low amplitude (250 / 32767).
 * This provides an active audio frame stream to the native HTMLAudioElement,
 * ensuring Android AudioTrack, AudioFlinger, and Chromium AudioSilenceDetector
 * recognize the PWA as an active, audible media playback session.
 * This prevents the OS from entering audio standby, killing the media notification,
 * or suspending playback when the app is minimized or the screen is turned off.
 */
function generateCarrierWavDataUri(): string {
  const sampleRate = 44100;
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = 44100; // 1 second
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = numSamples * blockAlign;
  const totalSize = 44 + dataSize;
  const u8 = new Uint8Array(totalSize);
  const view = new DataView(u8.buffer);

  // "RIFF"
  u8[0] = 0x52; u8[1] = 0x49; u8[2] = 0x46; u8[3] = 0x46;
  view.setUint32(4, totalSize - 8, true);
  // "WAVE"
  u8[8] = 0x57; u8[9] = 0x41; u8[10] = 0x56; u8[11] = 0x45;
  // "fmt "
  u8[12] = 0x66; u8[13] = 0x6d; u8[14] = 0x74; u8[15] = 0x20;
  view.setUint32(16, 16, true); // Subchunk1Size
  view.setUint16(20, 1, true);  // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  u8[36] = 0x64; u8[37] = 0x61; u8[38] = 0x74; u8[39] = 0x61;
  view.setUint32(40, dataSize, true);

  // 55Hz ultra-low continuous carrier inside passband (virtually silent on mobile speakers, keeps AudioFlinger & MediaSession active)
  const freq = 55;
  const amp = 900;
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(amp * Math.sin((2 * Math.PI * freq * i) / sampleRate));
    view.setInt16(44 + i * 2, sample, true);
  }

  let binary = '';
  const len = u8.byteLength;
  for (let i = 0; i < len; i++) {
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
  private carrierNode: OscillatorNode | null = null;
  private carrierGain: GainNode | null = null;
  private userIntentPlaying = false;
  private isManualPause = false;
  private wakeLockSentinel: any = null;
  private lastPositionStateUpdate = 0;
  private lastKnownTime = 0;
  private nativeAudio: HTMLAudioElement | null = null;
  private carrierWavUri: string = '';
  private isUsingNativeStream = false;
  private currentStreamSource: string | null = null;
  private preloadedIds: Set<string> = new Set();
  private playRequest = 0;
  private lookups = new Map<string, { data: Promise<any>; at: number }>();
  private autoResumeTimers: number[] = [];
  private autoResumeWatchdog: number | null = null;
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
        this.carrierWavUri = generateCarrierWavDataUri();
      } catch {
        // Fallback empty if btoa fails
      }
      this.initNativeAudio();
      this.initYouTubeAPI();
      this.setupVisibilityListener();
      this.setupNetworkListener();
    }
  }

  /**
   * Singleton Native HTML5 Audio Element
   * Acts as the top-level Audio Anchor and primary MediaSession host for Android.
   * Unlike cross-origin iframes, Android gives first-class foreground media notifications,
   * audio focus, and lockscreen controls to top-level HTMLAudioElements.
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
        el.src = this.carrierWavUri || '/api/carrier-audio.wav';
        el.volume = 0.25;
        el.style.position = 'fixed';
        el.style.width = '1px';
        el.style.height = '1px';
        el.style.opacity = '0.01';
        el.style.pointerEvents = 'none';
        el.style.zIndex = '-9999';
        document.body.appendChild(el);
      }
      this.nativeAudio = el;

      // Auto-recovery & playback listeners on native audio element:
      // Supports both direct stream playback (/api/audio-proxy) and background carrier anchor mode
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

      this.nativeAudio.addEventListener('timeupdate', () => {
        if (this.isUsingNativeStream && this.nativeAudio) {
          this.lastKnownTime = this.nativeAudio.currentTime;
          this.notify();
        }
      });

      this.nativeAudio.addEventListener('ended', () => {
        if (this.isUsingNativeStream) {
          // Keep carrier & MediaSession active across track transition so Android OS does not drop AudioFocus
          this.clearAutoResumeTimers();
          this.startCarrier();
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'playing';
          }
          this.notifyEnded();
        } else if (this.userIntentPlaying && !this.isManualPause) {
          // In carrier mode, seamlessly loop
          this.nativeAudio?.play().catch(() => {});
        }
      });

      this.nativeAudio.addEventListener('error', (e) => {
        if (this.isUsingNativeStream && this.currentSong) {
          console.warn('[AudioEngine] Native stream error, falling back to YouTube iframe engine:', e);
          this.lookups.delete(this.currentSong.videoId);
          this.fallbackToIframe(this.currentSong);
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
   * Web Audio API oscillator carrier to retain Android audio focus
   */
  private startCarrier() {
    // Real audio keeps the session alive by itself; the tone would only hum under the music
    if (this.isUsingNativeStream) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        if (!this.carrierNode && this.audioCtx) {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(55, this.audioCtx.currentTime);
          gain.gain.setValueAtTime(0.015, this.audioCtx.currentTime);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start();
          this.carrierNode = osc;
          this.carrierGain = gain;
        }
      }
    } catch {
      // ignore
    }
  }

  private stopCarrier() {
    try {
      if (this.carrierNode) {
        try { this.carrierNode.stop(); } catch {}
        try { this.carrierNode.disconnect(); } catch {}
        this.carrierNode = null;
      }
      if (this.carrierGain) {
        try { this.carrierGain.disconnect(); } catch {}
        this.carrierGain = null;
      }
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
   * This scheduler attempts progressive recovery and runs an active watchdog so playback continues.
   */
  private scheduleAutoResume() {
    if (!this.userIntentPlaying || this.isManualPause) return;
    this.clearAutoResumeTimers();

    // Fast progressive retry ladder: 50ms, 180ms, 450ms, 950ms, 2000ms
    const delays = [50, 180, 450, 950, 2000];
    delays.forEach((delay) => {
      const timer = window.setTimeout(() => {
        if (this.userIntentPlaying && !this.isManualPause) {
          this.attemptRecovery();
        }
      }, delay);
      this.autoResumeTimers.push(timer);
    });

    // Ongoing watchdog interval while unpaused but not yet in playing state
    if (!this.autoResumeWatchdog) {
      this.autoResumeWatchdog = window.setInterval(() => {
        if (!this.userIntentPlaying || this.isManualPause) {
          this.clearAutoResumeTimers();
          return;
        }
        // Direct audio that is running again needs no more nudging
        if (this.isUsingNativeStream && this.nativeAudio && !this.nativeAudio.paused) {
          this.clearAutoResumeTimers();
          return;
        }
        if (!this.isUsingNativeStream && this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
          try {
            const state = this.ytPlayer.getPlayerState();
            if (state === 1) {
              // Successfully playing! Stop watchdog
              if (this.autoResumeWatchdog) {
                clearInterval(this.autoResumeWatchdog);
                this.autoResumeWatchdog = null;
              }
              return;
            }
          } catch {}
        }
        this.attemptRecovery();
      }, 1800);
    }
  }

  private clearAutoResumeTimers() {
    this.autoResumeTimers.forEach((t) => clearTimeout(t));
    this.autoResumeTimers = [];
    if (this.autoResumeWatchdog) {
      clearInterval(this.autoResumeWatchdog);
      this.autoResumeWatchdog = null;
    }
  }

  private attemptRecovery() {
    if (!this.userIntentPlaying || this.isManualPause) return;

    // 1. Ensure native audio element is playing
    if (this.nativeAudio && this.nativeAudio.paused) {
      this.nativeAudio.play().catch(() => {});
    }

    // 2. Ensure carrier Web Audio is running
    this.startCarrier();

    // 3. If in iframe mode, ensure YouTube player resumes
    if (!this.isUsingNativeStream && this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
      try {
        const state = this.ytPlayer.getPlayerState();
        // If not playing (1) and not buffering (3)
        if (state !== 1 && state !== 3) {
          if ((state === 5 || state === -1) && this.currentSong) {
            const startSec = Math.floor(this.lastKnownTime || 0);
            this.ytPlayer.loadVideoById({
              videoId: this.currentSong.videoId,
              startSeconds: startSec,
            });
          }
          if (typeof this.ytPlayer.playVideo === 'function') {
            this.ytPlayer.playVideo();
          }
        }
      } catch {
        // ignore
      }
    }

    // 4. Keep MediaSession active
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
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.userIntentPlaying && !this.isManualPause) {
        this.startCarrier();
        this.startNativeAudio();
        this.requestWakeLock();
        this.attemptRecovery();
      }
    };

    // User gesture unlock listener: unlocks WebAudio & playback when opening website or clicking anywhere
    const handleUserGesture = () => {
      handleLifecycleCheck();
    };

    window.addEventListener('click', handleUserGesture, { passive: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true });
    window.addEventListener('pointerdown', handleUserGesture, { passive: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true });

    document.addEventListener('visibilitychange', () => {
      const isActuallyHidden = Boolean((document as any).__realHidden ?? document.hidden);
      if (isActuallyHidden) {
        // App went to background / screen turned off:
        // Keep native WAV carrier playing and re-assert MediaSession so Chrome notification stays alive.
        if (this.userIntentPlaying && !this.isManualPause) {
          this.startNativeAudio();
          this.startCarrier();
          if (this.currentSong) {
            this.updateMediaSession(this.currentSong);
          }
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

  private setupNetworkListener() {
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => {
      if (this.userIntentPlaying && !this.isManualPause) {
        this.scheduleAutoResume();
      }
    });
  }

  private async requestWakeLock() {
    // Only the YouTube player needs the screen on
    if (this.isUsingNativeStream) return;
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
      const coverUrl = getBestThumbnail(song.thumbnails, '/apple-touch-icon.png', 512);

      const artworkList: MediaImage[] = [
        { src: coverUrl, sizes: '96x96', type: 'image/jpeg' },
        { src: coverUrl, sizes: '128x128', type: 'image/jpeg' },
        { src: coverUrl, sizes: '192x192', type: 'image/jpeg' },
        { src: coverUrl, sizes: '256x256', type: 'image/jpeg' },
        { src: coverUrl, sizes: '384x384', type: 'image/jpeg' },
        { src: coverUrl, sizes: '512x512', type: 'image/jpeg' },
        { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      ];

      const meta = getSongDisplayMeta(song);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: meta.title,
        artist: meta.artist,
        album: meta.album || meta.artist,
        artwork: artworkList,
      });

      navigator.mediaSession.playbackState = this.userIntentPlaying ? 'playing' : 'paused';

      const cb = this.mediaSessionCallbacks;
      if (cb) {
        navigator.mediaSession.setActionHandler('play', () => {
          this.userIntentPlaying = true;
          this.isManualPause = false;
          this.requestWakeLock();
          this.startNativeAudio();
          this.startCarrier();
          if (this.isUsingNativeStream && this.nativeAudio) {
            this.nativeAudio.play().catch(() => {});
          } else if (this.ytPlayer && typeof this.ytPlayer.playVideo === 'function') {
            try {
              this.ytPlayer.playVideo();
            } catch {}
          }
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'playing';
          }
          this.startTicker();
          if (cb.onPlay) cb.onPlay();
          this.notify();
        });

        navigator.mediaSession.setActionHandler('pause', () => {
          this.userIntentPlaying = false;
          this.isManualPause = true;
          this.clearAutoResumeTimers();
          this.releaseWakeLock();
          this.pauseNativeAudio();
          this.stopCarrier();
          if (this.isUsingNativeStream && this.nativeAudio) {
            this.nativeAudio.pause();
          } else if (this.ytPlayer && typeof this.ytPlayer.pauseVideo === 'function') {
            try {
              this.ytPlayer.pauseVideo();
            } catch {}
          }
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'paused';
          }
          this.stopTicker();
          if (cb.onPause) cb.onPause();
          this.notify();
        });

        navigator.mediaSession.setActionHandler('nexttrack', () => {
          cb.onNext?.();
        });

        navigator.mediaSession.setActionHandler('previoustrack', () => {
          cb.onPrev?.();
        });

        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime !== undefined) {
            this.seek(details.seekTime);
            if (cb.onSeek) cb.onSeek(details.seekTime);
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
          this.pause();
          if (cb.onPause) cb.onPause();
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
      // Position with full viewport dimensions and pointer-events: none at lowest z-index.
      // Full viewport sizing prevents Chromium / Android from classifying the iframe
      // as an occluded or 0-pixel element and pausing the media pipeline in background.
      container.style.position = 'fixed';
      container.style.top = '0px';
      container.style.left = '0px';
      container.style.width = '100vw';
      container.style.height = '100vh';
      container.style.opacity = '0.0001';
      container.style.pointerEvents = 'none';
      container.style.overflow = 'hidden';
      container.style.zIndex = '-999999';
      document.body.appendChild(container);
    }

    try {
      this.ytPlayer = new window.YT.Player(this.containerId, {
        height: '100%',
        width: '100%',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
          widget_referrer: window.location.origin,
        },
        events: {
          onReady: () => {
            this.isYTReady = true;
            this.ytPlayer.setVolume(this.targetVolume);
            if (this.targetMuted) this.ytPlayer.mute();

            // Inject allow attributes for background media, autoplay, & picture-in-picture
            const iframe = document.querySelector(`#${this.containerId} iframe`) as HTMLIFrameElement;
            if (iframe) {
              iframe.setAttribute(
                'allow',
                'autoplay; encrypted-media; picture-in-picture; accelerometer; gyroscope; fullscreen'
              );
              iframe.setAttribute('playsinline', 'true');
              iframe.setAttribute('webkit-playsinline', 'true');
            }

            if (this.currentSong && this.userIntentPlaying) {
              this.ytPlayer.loadVideoById(this.currentSong.videoId);
            }
          },
          onStateChange: (event: { data: number }) => {
            // YT.PlayerState: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 video cued
            if (event.data === 0) {
              // Keep carrier & MediaSession active while advancing to next track in queue
              this.clearAutoResumeTimers();
              this.startCarrier();
              this.startNativeAudio();
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'playing';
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
              if (this.currentSong) {
                const activeSong = this.currentSong;
                this.updateMediaSession(activeSong);
                setTimeout(() => {
                  if (this.currentSong?.videoId === activeSong.videoId && this.userIntentPlaying) {
                    this.updateMediaSession(activeSong);
                  }
                }, 450);
              }
              this.startTicker();
              this.notify();
            } else if (event.data === 2) {
              // Paused by OS / iframe background throttling (not user manual pause)
              if (this.userIntentPlaying && !this.isManualPause) {
                // Keep native audio anchor & MediaSession 'playing' so Chrome Android does NOT drop the notification
                this.startNativeAudio();
                this.startCarrier();
                if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                  navigator.mediaSession.playbackState = 'playing';
                }
                if (this.currentSong) {
                  this.updateMediaSession(this.currentSong);
                }
                this.scheduleAutoResume();
                this.notify();
              } else if (this.isManualPause) {
                // Manual user pause
                this.clearAutoResumeTimers();
                this.stopCarrier();
                this.pauseNativeAudio();
                this.releaseWakeLock();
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

  /** Where to get the audio of a song. Kept for a while so a song change in the background is immediate. */
  private lookupStream(song: Song, timeoutMs = 3800): Promise<any> {
    const known = this.lookups.get(song.videoId);
    if (known && Date.now() - known.at < 10 * 60 * 1000) return known.data;

    const { title: songTitle, artist: songArtist } = getSongDisplayMeta(song);
    const durationParam = song.duration ? `&duration=${Math.round(song.duration)}` : '';
    const data = fetch(
      `/api/ytmusic/stream/${encodeURIComponent(song.videoId)}?title=${encodeURIComponent(songTitle)}&artist=${encodeURIComponent(songArtist)}${durationParam}`,
      { signal: AbortSignal.timeout(timeoutMs) }
    ).then((res) => (res.ok ? res.json() : null));

    if (this.lookups.size > 60) this.lookups.clear();
    this.lookups.set(song.videoId, { data, at: Date.now() });
    data.catch(() => this.lookups.delete(song.videoId));
    return data;
  }

  public async playSong(song: Song) {
    // Only the newest request may start audio; a slow lookup for a skipped song must not
    const request = ++this.playRequest;
    this.currentSong = song;
    this.userIntentPlaying = true;
    this.isManualPause = false;
    this.lastKnownTime = 0;
    this.clearAutoResumeTimers();
    this.startCarrier();
    this.requestWakeLock();
    this.updateMediaSession(song);

    // 1. Attempt to resolve direct audio stream from /api/ytmusic/stream and /api/audio-proxy
    try {
      const data = await this.lookupStream(song);
      if (request !== this.playRequest) return;
      const streamUrl = data?.proxyUrl || data?.streamUrl;
      if (data?.success && streamUrl) {
        const played = await this.playNativeStream(streamUrl, song, data.source || 'applecloud');
        if (played || request !== this.playRequest) {
          return;
        }
        // The link may have expired, ask again next time
        this.lookups.delete(song.videoId);
      }
    } catch (streamErr) {
      console.warn('[AudioEngine] Stream resolution warning:', streamErr);
    }

    // 2. Seamless fallback: YouTube Iframe player + 55Hz native carrier audio anchor
    if (request === this.playRequest) this.fallbackToIframe(song);
  }

  /** Plain audio link of the song, or null when only the YouTube player can play it */
  public async getDirectUrl(song: Song, timeoutMs?: number): Promise<string | null> {
    try {
      const data = await this.lookupStream(song, timeoutMs);
      return data?.success ? data.proxyUrl || data.streamUrl || null : null;
    } catch {
      return null;
    }
  }

  /** True when the song has a plain audio link, so it can play with the screen off */
  public async hasDirectAudio(song: Song): Promise<boolean> {
    return Boolean(await this.getDirectUrl(song));
  }

  /** Look up the next few songs early, so the choice is instant once the app is in the background */
  public warmUpcoming(songs: Song[]) {
    songs.forEach((song) => {
      if (song?.videoId) this.lookupStream(song).catch(() => {});
    });
  }

  public async preloadSong(song: Song) {
    if (!song?.videoId || this.preloadedIds.has(song.videoId)) return;
    if (this.preloadedIds.size > 60) {
      this.preloadedIds.clear();
    }
    this.preloadedIds.add(song.videoId);

    try {
      const data = await this.lookupStream(song);
      if (data?.success && data.proxyUrl) {
        // Warm first byte range into browser cache for near-instant gapless transition
        fetch(data.proxyUrl, {
          headers: { Range: 'bytes=0-32767' },
          signal: AbortSignal.timeout(4000),
        }).catch(() => {});
      }
    } catch {
      // Silent preload failure is safe to ignore
    }
  }

  private async playNativeStream(streamUrl: string, song: Song, source = 'applecloud'): Promise<boolean> {
    this.initNativeAudio();
    if (!this.nativeAudio) return false;

    try {
      // Pause YouTube player if active to prevent overlapping audio
      if (this.ytPlayer && typeof this.ytPlayer.pauseVideo === 'function') {
        try { this.ytPlayer.pauseVideo(); } catch {}
      }

      this.isUsingNativeStream = true;
      this.currentStreamSource = source;
      this.nativeAudio.loop = false;
      this.nativeAudio.src = streamUrl;
      this.nativeAudio.volume = this.targetVolume / 100;
      this.nativeAudio.muted = this.targetMuted;
      this.nativeAudio.currentTime = 0;

      await this.nativeAudio.play();

      this.stopCarrier();
      this.releaseWakeLock();
      this.startTicker();
      this.updateMediaSession(song);
      this.notify();
      return true;
    } catch (e: any) {
      if (e?.name === 'NotAllowedError') {
        console.warn('[AudioEngine] Autoplay blocked by browser policy:', e);
        if (typeof window !== 'undefined') {
          try {
            const { usePlayerStore } = await import('../store/playerStore');
            usePlayerStore.setState({ isAutoplayBlocked: true });
          } catch {}
        }
      }
      console.warn('[AudioEngine] Native stream play error, falling back to YouTube iframe:', e);
      this.isUsingNativeStream = false;
      this.currentStreamSource = null;
      return false;
    }
  }

  private fallbackToIframe(song: Song) {
    this.isUsingNativeStream = false;
    this.currentStreamSource = 'ytmusic-iframe';
    this.requestWakeLock();
    this.initNativeAudio();

    // Reset native audio anchor to valid 19.2kHz WAV carrier stream so Chrome keeps notification active
    if (this.nativeAudio) {
      try {
        const carrierSrc = this.carrierWavUri || '/api/carrier-audio.wav';
        if (this.nativeAudio.src !== carrierSrc && !this.nativeAudio.src.includes('/api/carrier-audio')) {
          this.nativeAudio.src = carrierSrc;
        }
        this.nativeAudio.loop = true;
        this.nativeAudio.muted = false;
        this.nativeAudio.volume = 0.25;
      } catch {}
    }

    this.startCarrier();
    this.startNativeAudio();
    this.updateMediaSession(song);

    if (this.isYTReady && this.ytPlayer && typeof this.ytPlayer.loadVideoById === 'function') {
      try {
        this.ytPlayer.loadVideoById(song.videoId);
        this.ytPlayer.playVideo();
        this.startTicker();
      } catch (err) {
        console.error('Error loading video in YT Player:', err);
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
    this.releaseWakeLock();

    if (this.isUsingNativeStream && this.nativeAudio) {
      try {
        this.nativeAudio.pause();
      } catch {}
    } else {
      this.pauseNativeAudio();
      if (this.ytPlayer && typeof this.ytPlayer.pauseVideo === 'function') {
        try {
          this.ytPlayer.pauseVideo();
        } catch (err) {
          console.error('Pause error:', err);
        }
      }
    }

    this.stopTicker();
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'paused';
    }
    this.notify();
  }

  public resume() {
    this.userIntentPlaying = true;
    this.isManualPause = false;
    this.clearAutoResumeTimers();
    this.startCarrier();
    this.requestWakeLock();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
    }

    if (this.isUsingNativeStream && this.nativeAudio) {
      try {
        this.nativeAudio.play().catch(() => {});
        this.startTicker();
        this.notify();
      } catch {}
    } else {
      this.startNativeAudio();
      if (this.ytPlayer && typeof this.ytPlayer.playVideo === 'function') {
        try {
          const state = this.ytPlayer.getPlayerState?.();
          if ((state === 5 || state === -1) && this.currentSong) {
            const startSec = Math.floor(this.lastKnownTime || 0);
            this.ytPlayer.loadVideoById({
              videoId: this.currentSong.videoId,
              startSeconds: startSec,
            });
          }
          this.ytPlayer.playVideo();
          this.startTicker();
        } catch (err) {
          console.error('Resume error:', err);
        }
      }
    }
  }

  public seek(seconds: number) {
    this.lastKnownTime = seconds;
    if (this.isUsingNativeStream && this.nativeAudio) {
      try {
        this.nativeAudio.currentTime = seconds;
        this.notify();
      } catch (e) {
        console.error('Native seek error:', e);
      }
    } else if (this.ytPlayer && typeof this.ytPlayer.seekTo === 'function') {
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
    if (this.isUsingNativeStream && this.nativeAudio) {
      this.nativeAudio.volume = this.targetVolume / 100;
    }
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
    if (this.isUsingNativeStream && this.nativeAudio) {
      this.nativeAudio.muted = muted;
    }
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
    if (this.isUsingNativeStream && this.nativeAudio) {
      const t = this.nativeAudio.currentTime;
      if (t && t > 0) {
        this.lastKnownTime = t;
        return t;
      }
    } else if (this.ytPlayer && typeof this.ytPlayer.getCurrentTime === 'function') {
      try {
        const t = this.ytPlayer.getCurrentTime();
        if (t && t > 0) {
          this.lastKnownTime = t;
          return t;
        }
      } catch {
        // ignore
      }
    }
    return this.lastKnownTime || 0;
  }

  public getDuration(): number {
    if (this.isUsingNativeStream && this.nativeAudio) {
      const d = this.nativeAudio.duration;
      if (d && d > 0 && !isNaN(d) && isFinite(d)) return d;
    } else if (this.ytPlayer && typeof this.ytPlayer.getDuration === 'function') {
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
    if (this.userIntentPlaying && !this.isManualPause) {
      return true;
    }
    if (this.isUsingNativeStream && this.nativeAudio) {
      return !this.nativeAudio.paused && !this.nativeAudio.ended;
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
      !isNaN(duration) &&
      isFinite(duration) &&
      currentTime >= 0 &&
      !isNaN(currentTime) &&
      isFinite(currentTime) &&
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

    const state = {
      currentTime,
      duration,
      isPlaying,
      isBuffering,
      streamSource: this.currentStreamSource,
    };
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

