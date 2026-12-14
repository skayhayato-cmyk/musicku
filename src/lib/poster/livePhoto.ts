import { Song } from '../../types';
import { audioEngine } from '../audioEngine';
import { findFocus, PosterScene, renderPoster } from './renderPoster';

/** An iPhone Live Photo lasts three seconds: 1.5 before the shutter and 1.5 after */
export const LIVE_SECONDS = 3;

/** 720 pixels wide: phones can encode this while drawing, 1080 drops frames */
const VIDEO_SCALE = 2 / 3;

const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export interface SongClip {
  buffer: AudioBuffer;
  /** Seconds into the song */
  offset: number;
}

export const canRecordVideo = () =>
  typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

/**
 * The part of the song shown on the card. Returns null when the song has no audio that the
 * browser is allowed to read, which is the case for songs that only YouTube can play.
 */
export async function loadSongClip(
  context: AudioContext,
  song: Song,
  progress: number,
  seconds: number
): Promise<SongClip | null> {
  const url = await audioEngine.getDirectUrl(song);
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) return null;
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    const offset = Math.max(0, Math.min(progress * buffer.duration, buffer.duration - seconds));
    return { buffer, offset };
  } catch (err) {
    console.warn('[LivePhoto] Song audio is not readable:', err);
    return null;
  }
}

interface RecordOptions {
  seconds: number;
  context: AudioContext | null;
  clip: SongClip | null;
  onProgress: (done: number) => void;
}

/** Plays the Live Photo once on a hidden canvas and records it, in real time */
export async function recordLivePhoto(
  scene: PosterScene,
  { seconds, context, clip, onProgress }: RecordOptions
): Promise<File> {
  const mimeType = VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error('No video format available');

  const canvas = document.createElement('canvas');
  const focus = findFocus(scene);
  const draw = (time: number) =>
    renderPoster(canvas, scene, VIDEO_SCALE, {
      phase: (time % LIVE_SECONDS) / LIVE_SECONDS,
      strength: 1,
      focus,
    });
  draw(0);

  const stream = canvas.captureStream(30);
  let source: AudioBufferSourceNode | null = null;
  if (context && clip) {
    const output = context.createMediaStreamDestination();
    const gain = context.createGain();
    const now = context.currentTime;
    // Fade in and out so the cut is not abrupt
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + 0.25);
    gain.gain.setValueAtTime(1, now + seconds - 0.4);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source = context.createBufferSource();
    source.buffer = clip.buffer;
    source.connect(gain).connect(output);
    stream.addTrack(output.stream.getAudioTracks()[0]);
  }

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Recording failed'));
  });

  recorder.start();
  source?.start(0, clip!.offset, seconds);

  try {
    await new Promise<void>((resolve, reject) => {
      const start = performance.now();
      const tick = () => {
        // A hidden page stops drawing and the video would freeze
        if (document.hidden) return reject(new Error('hidden'));
        const time = (performance.now() - start) / 1000;
        if (time >= seconds) return resolve();
        draw(time);
        onProgress(time / seconds);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    draw(0);
  } finally {
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
  }

  const type = mimeType.split(';')[0];
  return new File(chunks, `nexamusic-live.${type.endsWith('mp4') ? 'mp4' : 'webm'}`, { type });
}
