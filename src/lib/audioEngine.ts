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
  private wakeLockSentinel: any = null;
  private lastPositionStateUpdate = 0;

  constructor() {
    this.initYouTubeAPI();
    this.setupVisibilityListener();
  }

  // AudioContext oscillator carrier to help retain Android audio focus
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

  // Handle Chrome mobile backgrounding, screen off (HP mati), and return to PWA
  private setupVisibilityListener() {
    if (typeof document === 'undefined') return;

    const handleReturnToForeground = () => {
      if (this.userIntentPlaying) {
        this.startCarrier();
        this.requestWakeLock();

        // Check if YouTube player was paused when app was in background
        if (this.ytPlayer && typeof this.ytPlayer.getPlayerState === 'function') {
          try {
            const state = this.ytPlayer.getPlayerState();
            // If paused (2) or cued (5) while user intended to play, resume smoothly
            if (state !== 1 && typeof this.ytPlayer.playVideo === 'function') {
              this.ytPlayer.playVideo();
            }
          } catch {
            // ignore
          }
        }

        this.startTicker();
        this.notify();
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        handleReturnToForeground();
      }
    });

    window.addEventListener('focus', () => {
      if (!document.hidden) {
        handleReturnToForeground();
      }
    });

    window.addEventListener('pageshow', () => {
      if (!document.hidden) {
        handleReturnToForeground();
      }
    });
  }

  private async requestWakeLock() {
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        this.wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
      } catch {
        // WakeLock request rejected or not supported
      }
    }
  }

  private releaseWakeLock() {
    if (this.wakeLockSentinel) {
      try {
        this.wakeLockSentinel.release();
        this.wakeLockSentinel = null;
      } catch {}
    }
  }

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
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    try {
      const coverUrl =
        song.thumbnails?.[song.thumbnails.length - 1]?.url ||
        song.thumbnails?.[0]?.url ||
        '';

      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.name,
        artist: song.artist?.name || 'nexamusic',
        album: song.album?.name || 'nexamusic',
        artwork: coverUrl
          ? [
              { src: coverUrl, sizes: '96x96', type: 'image/jpeg' },
              { src: coverUrl, sizes: '128x128', type: 'image/jpeg' },
              { src: coverUrl, sizes: '192x192', type: 'image/jpeg' },
              { src: coverUrl, sizes: '256x256', type: 'image/jpeg' },
              { src: coverUrl, sizes: '512x512', type: 'image/jpeg' },
            ]
          : [],
      });

      navigator.mediaSession.playbackState = 'playing';

      if (callbacks) {
        if (callbacks.onPlay) {
          navigator.mediaSession.setActionHandler('play', () => callbacks.onPlay?.());
        }
        if (callbacks.onPause) {
          navigator.mediaSession.setActionHandler('pause', () => callbacks.onPause?.());
        }
        if (callbacks.onNext) {
          navigator.mediaSession.setActionHandler('nexttrack', () => callbacks.onNext?.());
        }
        if (callbacks.onPrev) {
          navigator.mediaSession.setActionHandler('previoustrack', () => callbacks.onPrev?.());
        }
        if (callbacks.onSeek) {
          navigator.mediaSession.setActionHandler('seekto', (details) => {
            if (details.seekTime !== undefined) {
              callbacks.onSeek?.(details.seekTime);
            }
          });
        }
        navigator.mediaSession.setActionHandler('seekbackward', () => {
          this.seek(Math.max(0, this.getCurrentTime() - 10));
        });
        navigator.mediaSession.setActionHandler('seekforward', () => {
          this.seek(this.getCurrentTime() + 10);
        });
        navigator.mediaSession.setActionHandler('stop', () => {
          callbacks.onPause ? callbacks.onPause() : this.pause();
        });
      }
    } catch (e) {
      console.warn('MediaSession setup warning:', e);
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
      // Position offscreen with 160x90 and positive zIndex so Chrome treats media as active for lockscreen controls
      container.style.position = 'fixed';
      container.style.bottom = '80px';
      container.style.right = '4px';
      container.style.width = '160px';
      container.style.height = '90px';
      container.style.opacity = '0.05';
      container.style.pointerEvents = 'none';
      container.style.overflow = 'hidden';
      container.style.zIndex = '1';
      document.body.appendChild(container);
    }

    try {
      this.ytPlayer = new window.YT.Player(this.containerId, {
        height: '90',
        width: '160',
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
            if (this.currentSong) {
              this.ytPlayer.loadVideoById(this.currentSong.videoId);
            }
          },
          onStateChange: (event: { data: number }) => {
            // YT.PlayerState: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 video cued
            if (event.data === 0) {
              this.userIntentPlaying = false;
              this.stopCarrier();
              this.releaseWakeLock();
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'none';
              }
              this.notifyEnded();
            } else if (event.data === 1) {
              this.userIntentPlaying = true;
              this.startCarrier();
              this.requestWakeLock();
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'playing';
              }
              this.startTicker();
              this.notify();
            } else if (event.data === 2) {
              this.stopTicker();
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'paused';
              }
              this.notify();
            } else if (event.data === 3) {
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
    this.startCarrier();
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
      // API not ready yet; wait or re-init
      this.initYouTubeAPI();
    }
  }

  public pause() {
    this.userIntentPlaying = false;
    this.stopCarrier();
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
    this.startCarrier();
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
    }, 80);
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
