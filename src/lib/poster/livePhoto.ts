import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { Song } from '../../types';
import { audioEngine } from '../audioEngine';
import { buildMotionPhoto } from './motionPhoto';
import { findFocus, PosterScene, renderPoster } from './renderPoster';

/** An iPhone Live Photo lasts three seconds: 1.5 before the shutter and 1.5 after */
export const LIVE_SECONDS = 3;

const FPS = 30;
/** The video is 720 pixels wide, the still photo keeps the full 1080 */
const VIDEO_SCALE = 2 / 3;

/** Galleries and TikTok expect H.264 with AAC. Opus is for browsers that cannot write AAC. */
const H264 = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'];
const AUDIO = [
  { codec: 'mp4a.40.2', container: 'aac' as const },
  { codec: 'opus', container: 'opus' as const },
];

export interface SongClip {
  buffer: AudioBuffer;
  /** Seconds into the song */
  offset: number;
}

export interface LiveResult {
  /** Motion Photo, null when this browser can only record a plain video */
  photo: File | null;
  video: File;
  hasSound: boolean;
}

export const canRecordVideo = () =>
  typeof VideoEncoder !== 'undefined' ||
  (typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype);

async function toClip(context: AudioContext, data: ArrayBuffer, progress: number): Promise<SongClip> {
  const buffer = await context.decodeAudioData(data);
  const offset = Math.max(0, Math.min(progress * buffer.duration, buffer.duration - LIVE_SECONDS));
  return { buffer, offset };
}

/**
 * The part of the song shown on the card. Returns null when the song has no audio that the
 * browser is allowed to read, which is the case for songs that only YouTube can play.
 */
export async function loadSongClip(
  context: AudioContext,
  song: Song,
  progress: number
): Promise<SongClip | null> {
  const url = await audioEngine.getDirectUrl(song, 12000);
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) return null;
    return await toClip(context, await response.arrayBuffer(), progress);
  } catch (err) {
    console.warn('[LivePhoto] Song audio is not readable:', err);
    return null;
  }
}

/** A song file picked from the phone, for songs without readable audio */
export async function loadFileClip(context: AudioContext, file: File, progress: number) {
  return toClip(context, await file.arrayBuffer(), progress);
}

interface RecordOptions {
  context: AudioContext | null;
  clip: SongClip | null;
  onProgress: (done: number) => void;
}

/** Stereo samples of the clip, faded in and out so the cut is not abrupt */
function clipSamples({ buffer, offset }: SongClip) {
  const rate = buffer.sampleRate;
  const start = Math.floor(offset * rate);
  const frames = Math.min(Math.round(LIVE_SECONDS * rate), buffer.length - start);
  const data = new Float32Array(frames * 2);
  for (let channel = 0; channel < 2; channel++) {
    const source = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1));
    for (let i = 0; i < frames; i++) {
      const fade = Math.min(1, i / (rate * 0.25), (frames - i) / (rate * 0.4));
      data[channel * frames + i] = source[start + i] * fade;
    }
  }
  return { data, frames, rate };
}

async function supportedAudio(rate: number) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const option of AUDIO) {
    const config = { codec: option.codec, sampleRate: rate, numberOfChannels: 2, bitrate: 128000 };
    const { supported } = await AudioEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (supported) return { config, container: option.container };
  }
  return null;
}

async function supportedVideo(width: number, height: number) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of H264) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: 5_000_000,
      framerate: FPS,
      avc: { format: 'avc' },
    };
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }));
    if (supported) return config;
  }
  return null;
}

/** Encodes frame by frame, so a slow phone takes longer but never drops a frame */
async function encodeVideo(
  draw: (time: number) => HTMLCanvasElement,
  { clip, onProgress }: RecordOptions
): Promise<Blob | null> {
  const first = draw(0);
  const videoConfig = await supportedVideo(first.width, first.height);
  const sound = clip ? await supportedAudio(clip.buffer.sampleRate) : null;
  if (!videoConfig || (clip && !sound)) return null;

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: first.width, height: first.height },
    audio: sound
      ? { codec: sound.container, numberOfChannels: 2, sampleRate: sound.config.sampleRate }
      : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let failure: Error | null = null;
  const fail = (err: Error) => (failure = err);

  const video = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: fail });
  video.configure(videoConfig);
  const total = LIVE_SECONDS * FPS;
  for (let i = 0; i < total && !failure; i++) {
    const frame = new VideoFrame(draw(i / FPS), { timestamp: (i * 1e6) / FPS, duration: 1e6 / FPS });
    video.encode(frame, { keyFrame: i % FPS === 0 });
    frame.close();
    onProgress(i / total);
    // Let the page breathe, and do not pile up frames on a slow encoder
    do await new Promise((resolve) => setTimeout(resolve, 0));
    while (video.encodeQueueSize > 4 && !failure);
  }
  await video.flush();
  video.close();

  if (sound && clip) {
    const audio = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: fail });
    audio.configure(sound.config);
    const { data, frames, rate } = clipSamples(clip);
    const samples = new AudioData({
      format: 'f32-planar',
      sampleRate: rate,
      numberOfFrames: frames,
      numberOfChannels: 2,
      timestamp: 0,
      data,
    });
    audio.encode(samples);
    samples.close();
    await audio.flush();
    audio.close();
  }

  if (failure) throw failure;
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

const RECORDER_TYPES = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

/** For browsers without the encoders above: records the canvas while it plays, in real time */
async function recordVideo(
  draw: (time: number) => HTMLCanvasElement,
  { context, clip, onProgress }: RecordOptions
): Promise<Blob> {
  const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error('No video format available');

  const stream = draw(0).captureStream(FPS);
  let source: AudioBufferSourceNode | null = null;
  if (context && clip) {
    const output = context.createMediaStreamDestination();
    source = context.createBufferSource();
    source.buffer = clip.buffer;
    source.connect(output);
    stream.addTrack(output.stream.getAudioTracks()[0]);
  }

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Recording failed'));
  });

  recorder.start();
  source?.start(0, clip!.offset, LIVE_SECONDS);
  try {
    await new Promise<void>((resolve, reject) => {
      const start = performance.now();
      const tick = () => {
        // A hidden page stops drawing and the video would freeze
        if (document.hidden) return reject(new Error('hidden'));
        const time = (performance.now() - start) / 1000;
        if (time >= LIVE_SECONDS) return resolve();
        draw(time);
        onProgress(time / LIVE_SECONDS);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  } finally {
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
  }
  return new Blob(chunks, { type: mimeType.split(';')[0] });
}

export async function createLivePhoto(scene: PosterScene, options: RecordOptions): Promise<LiveResult> {
  const canvas = document.createElement('canvas');
  const focus = findFocus(scene);
  const draw = (time: number) => {
    renderPoster(canvas, scene, VIDEO_SCALE, { phase: (time % LIVE_SECONDS) / LIVE_SECONDS, strength: 1, focus });
    return canvas;
  };

  const encoded = await encodeVideo(draw, options);
  const clip = encoded ?? (await recordVideo(draw, options));
  const isMp4 = clip.type === 'video/mp4';
  const video = new File([clip], `nexamusic-live.${isMp4 ? 'mp4' : 'webm'}`, { type: clip.type });

  // The still is the first frame of the video, at full size
  let photo: File | null = null;
  if (isMp4) {
    const still = document.createElement('canvas');
    renderPoster(still, scene);
    const jpeg = await new Promise<Blob | null>((resolve) => still.toBlob(resolve, 'image/jpeg', 0.92));
    if (jpeg) photo = await buildMotionPhoto(jpeg, video);
  }
  return { photo, video, hasSound: Boolean(options.clip) };
}
