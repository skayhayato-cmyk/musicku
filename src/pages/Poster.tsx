import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  ArrowDown,
  ArrowUp,
  Download,
  Eraser,
  ImagePlus,
  Loader2,
  Play,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { LivePhotoPanel } from '../components/poster/LivePhotoPanel';
import { SongPicker } from '../components/poster/SongPicker';
import { drawCard } from '../lib/poster/drawCard';
import { getCoverSrc, loadImage, preparePhoto } from '../lib/poster/images';
import { isInPolygon, Point } from '../lib/poster/perspective';
import { removePhotoBackground } from '../lib/poster/removeBg';
import { findFocus, getCardShape, PosterScene, renderPoster, stackOrder } from '../lib/poster/renderPoster';
import { LIVE_SECONDS } from '../lib/poster/livePhoto';
import {
  CardTheme,
  getCardLayout,
  POSTER_SIZES,
  POSTER_STYLES,
  PosterCard,
  PosterRatio,
} from '../lib/poster/types';
import { getSongDisplayMeta } from '../lib/utils';
import { usePlayerStore } from '../store/playerStore';
import { findNeighbour, usePosterStore } from '../store/posterStore';
import { useUIStore } from '../store/uiStore';

const PREVIEW_SCALE = 0.6;

const THEMES: Array<{ id: CardTheme; label: string }> = [
  { id: 'dark', label: 'Gelap' },
  { id: 'cover', label: 'Warna cover' },
  { id: 'glass', label: 'Abu' },
];

const POLAROID_LABELS: Record<CardTheme, string> = { dark: 'Putih', cover: 'Warna cover', glass: 'Hitam' };

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

const Slider: React.FC<SliderProps> = ({ label, value, min, max, step = 1, onChange }) => (
  <label className="flex items-center gap-3 text-xs font-semibold text-white/75">
    <span className="w-24 shrink-0">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="flex-1 min-w-0 accent-sky-300 h-6"
    />
  </label>
);

const chip = (active: boolean) =>
  `h-10 px-4 rounded-full text-sm font-semibold ios-btn-120 ${active ? 'ios-pill-active text-slate-950' : 'ios-pill text-white/80'}`;

export const Poster: React.FC = () => {
  const poster = usePosterStore();
  const { photo, cutout, photoZoom, photoShift, ratio, count, selected, sparkle, set, style, title, tagline } =
    poster;
  const addToast = useUIStore((s) => s.addToast);

  const cards = useMemo(() => poster.cards.slice(0, count), [poster.cards, count]);
  const card = cards[selected];
  const size = POSTER_SIZES[ratio];

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textureCache = useRef(new Map<string, HTMLCanvasElement>());
  // While a card is dragged its position lives here, so the page does not re-render every frame
  const drag = useRef<{ id: number; dx: number; dy: number; x: number; y: number } | null>(null);
  const frame = useRef(0);
  const latestScene = useRef<PosterScene | null>(null);

  const [assets, setAssets] = useState<{
    textures: HTMLCanvasElement[];
    logo: HTMLImageElement | null;
  }>({ textures: [], logo: null });
  const [bgStatus, setBgStatus] = useState('');
  const [highQuality, setHighQuality] = useState(false);
  const [isExporting, setExporting] = useState(false);

  // Card images are rebuilt only when their content changes, not while they move
  const textureKeys = cards
    .map((c) => [c.id, c.song?.videoId, c.progress, c.theme, style].join(':'))
    .join('|');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all(
        ['600 30px "Plus Jakarta Sans"', '800 46px "Plus Jakarta Sans"', 'italic 800 46px "Plus Jakarta Sans"'].map((f) =>
          document.fonts.load(f).catch(() => [])
        )
      );
      const textures = await Promise.all(
        cards.map(async (c) => {
          const key = [c.id, c.song?.videoId, c.progress, c.theme, style].join(':');
          const cached = textureCache.current.get(key);
          if (cached) return cached;
          const cover = c.song ? await loadImage(getCoverSrc(c.song)) : null;
          const texture = drawCard(c, cover, style);
          // A cover that failed to load is retried next time
          if (cover || !c.song) {
            if (textureCache.current.size > 60) textureCache.current.clear();
            textureCache.current.set(key, texture);
          }
          return texture;
        })
      );
      const logo = await loadImage('/apple-touch-icon.png');
      if (!cancelled) setAssets({ textures, logo });
    })();
    return () => {
      cancelled = true;
    };
  }, [textureKeys]);

  const scene: PosterScene | null =
    assets.textures.length === cards.length
      ? { ...size, photo, cutout, photoZoom, photoShift, cards, sparkle, style, title, tagline, ...assets }
      : null;

  latestScene.current = scene;

  // Live Photo playback on the preview. While it runs, the loop below owns the canvas.
  const playback = useRef<{ frame: number; releasedAt: number } | null>(null);
  const holdTimer = useRef<{ timer: number; x: number; y: number } | null>(null);
  const [isLive, setLive] = useState(false);

  const stopLive = () => {
    if (!playback.current) return;
    cancelAnimationFrame(playback.current.frame);
    playback.current = null;
    setLive(false);
  };

  /** Plays once from the badge, or keeps looping while the finger holds the picture */
  const playLive = (held: boolean) => {
    stopLive();
    const start = performance.now();
    const state = { frame: 0, releasedAt: 0 };
    playback.current = state;
    setLive(true);
    const tick = () => {
      const current = latestScene.current;
      if (!current || !canvasRef.current) return stopLive();
      const now = performance.now();
      const time = (now - start) / 1000;
      // After release the movement settles in a quarter second instead of jumping back
      const strength = state.releasedAt ? 1 - (now - state.releasedAt) / 250 : 1;
      if (strength <= 0 || (!held && time >= LIVE_SECONDS)) {
        playback.current = null;
        setLive(false);
        renderPoster(canvasRef.current, current, PREVIEW_SCALE);
        return;
      }
      renderPoster(canvasRef.current, current, PREVIEW_SCALE, {
        phase: (time % LIVE_SECONDS) / LIVE_SECONDS,
        strength,
        focus: findFocus(current),
      });
      state.frame = requestAnimationFrame(tick);
    };
    state.frame = requestAnimationFrame(tick);
  };

  const cancelHold = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current.timer);
    holdTimer.current = null;
  };

  const releaseHold = () => {
    cancelHold();
    if (playback.current && !playback.current.releasedAt) playback.current.releasedAt = performance.now();
  };

  /** Draws at most once per screen refresh, with the dragged card where the finger is */
  const requestDraw = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const current = latestScene.current;
      const moving = drag.current;
      if (!current || !canvasRef.current || playback.current) return;
      const shown = moving
        ? { ...current, draft: moving.id, cards: current.cards.map((c) => (c.id === moving.id ? { ...c, x: moving.x, y: moving.y } : c)) }
        : current;
      renderPoster(canvasRef.current, shown, PREVIEW_SCALE);
    });
  };

  useEffect(requestDraw);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      cancelHold();
      stopLive();
    },
    []
  );

  const toPoster = (clientX: number, clientY: number): Point => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [
      ((clientX - rect.left) / rect.width) * size.width,
      ((clientY - rect.top) / rect.height) * size.height,
    ];
  };

  // Topmost first
  const cardAt = (point: Point) =>
    stackOrder(cards)
      .reverse()
      .find((c) => isInPolygon(point, getCardShape(c, size.width, size.height, style).outline));

  // Touching a card must not scroll the page, swiping anywhere else on the poster still does
  const holdScroll = useRef<(e: TouchEvent) => void>(() => {});
  holdScroll.current = (e) => {
    const touch = e.touches[0];
    if (touch && cardAt(toPoster(touch.clientX, touch.clientY))) e.preventDefault();
  };
  useEffect(() => {
    const canvas = canvasRef.current!;
    const listener = (e: TouchEvent) => holdScroll.current(e);
    canvas.addEventListener('touchstart', listener, { passive: false });
    return () => canvas.removeEventListener('touchstart', listener);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const point = toPoster(e.clientX, e.clientY);
    const hit = cardAt(point);
    if (!hit) {
      // Press and hold anywhere outside the cards plays the Live Photo
      cancelHold();
      e.currentTarget.setPointerCapture(e.pointerId);
      const timer = window.setTimeout(() => {
        holdTimer.current = null;
        navigator.vibrate?.(12);
        playLive(true);
      }, 300);
      holdTimer.current = { timer, x: e.clientX, y: e.clientY };
      return;
    }
    stopLive();
    set({ selected: hit.id });
    drag.current = {
      id: hit.id,
      dx: hit.x - point[0] / size.width,
      dy: hit.y - point[1] / size.height,
      x: hit.x,
      y: hit.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const held = holdTimer.current;
    if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 10) cancelHold();
    if (!drag.current) return;
    const [x, y] = toPoster(e.clientX, e.clientY);
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    drag.current.x = clamp(x / size.width + drag.current.dx);
    drag.current.y = clamp(y / size.height + drag.current.dy);
    requestDraw();
  };

  const endDrag = () => {
    releaseHold();
    const moved = drag.current;
    drag.current = null;
    if (moved) poster.updateCard(moved.id, { x: moved.x, y: moved.y });
  };

  const playCard = () => {
    const songs = cards.flatMap((c) => (c.song ? [c.song] : []));
    if (card.song) usePlayerStore.getState().playSong(card.song, songs);
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      set({ photo: await preparePhoto(file), cutout: null, photoZoom: 1, photoShift: 0 });
    } catch {
      addToast('Foto gagal dibuka', 'Coba file JPG atau PNG', 'error');
    }
  };

  const handleRemoveBackground = async () => {
    if (!photo) return;
    try {
      const result = await removePhotoBackground(photo, highQuality, setBgStatus);
      // Ignore the result if the photo was swapped while processing
      if (usePosterStore.getState().photo === photo) set({ cutout: result });
    } catch (err) {
      console.error('[Poster] Background removal failed:', err);
      addToast('Hapus background gagal', 'Periksa koneksi lalu coba lagi', 'error');
    } finally {
      setBgStatus('');
    }
  };

  const exportPoster = async (share: boolean) => {
    if (!scene) return;
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      renderPoster(canvas, scene);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Canvas export returned nothing');
      const file = new File([blob], 'nexamusic-poster.png', { type: 'image/png' });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (err) {
      // Closing the share sheet is not an error
      if ((err as Error).name !== 'AbortError') {
        console.error('[Poster] Export failed:', err);
        addToast('Poster gagal disimpan', 'Coba sekali lagi', 'error');
      }
    } finally {
      setExporting(false);
    }
  };

  const update = (values: Partial<PosterCard>) => poster.updateCard(card.id, values);

  return (
    <div className="pb-40 md:pb-14 space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Poster Lagu</h1>
        <p className="text-sm text-white/55">Geser kartu langsung di gambar untuk memindahkannya.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] items-start">
        <div className="flex justify-center lg:sticky lg:top-0">
          <div className="relative w-fit max-w-full">
            <canvas
              ref={canvasRef}
              aria-label="Pratinjau poster"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onContextMenu={(e) => e.preventDefault()}
              className="block max-w-full max-h-[68vh] w-auto rounded-3xl border border-white/15 touch-pan-y select-none [-webkit-touch-callout:none]"
              style={{ aspectRatio: `${size.width} / ${size.height}` }}
            />
            <button
              type="button"
              onClick={() => playLive(false)}
              aria-label="Putar Foto Live"
              className={`absolute top-2 left-2 h-7 pl-2 pr-2.5 rounded-full backdrop-blur-md inline-flex items-center gap-1 text-[11px] font-bold tracking-wide ${isLive ? 'bg-yellow-300 text-slate-950' : 'bg-black/45 text-white'}`}
            >
              <Aperture className="w-3.5 h-3.5" /> LIVE
            </button>
          </div>
        </div>

        <div className="space-y-4 min-w-0">
          <section className="ios-glass rounded-3xl p-4 space-y-3">
            <h2 className="text-sm font-bold">Style poster</h2>
            <div className="grid grid-cols-2 gap-2">
              {POSTER_STYLES.map((s) => (
                <button key={s.id} type="button" onClick={() => poster.setStyle(s.id)} aria-pressed={style === s.id} className={chip(style === s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
            {style === 'midnight' && (
              <div className="space-y-2">
                {(
                  [
                    ['title', 'Judul besar', title, 28],
                    ['tagline', 'Tulisan bawah', tagline, 44],
                  ] as const
                ).map(([key, label, value, max]) => (
                  <label key={key} className="flex items-center gap-3 text-xs font-semibold text-white/75">
                    <span className="w-24 shrink-0">{label}</span>
                    <input
                      type="text"
                      value={value}
                      maxLength={max}
                      onChange={(e) => set({ [key]: e.target.value })}
                      className="flex-1 min-w-0 h-10 rounded-xl bg-white/10 border border-white/15 px-3 text-white"
                    />
                  </label>
                ))}
              </div>
            )}
            {style === 'lantai' && (
              <p className="text-xs text-white/55">
                Paling pas untuk foto orang duduk di lantai atau rumput, lalu hapus background-nya.
              </p>
            )}
          </section>

          <section className="ios-glass rounded-3xl p-4 space-y-3">
            <h2 className="text-sm font-bold">1. Foto</h2>
            <div className="flex flex-wrap gap-2">
              <label className={`${chip(false)} inline-flex items-center gap-2 cursor-pointer`}>
                <ImagePlus className="w-4 h-4" />
                {photo ? 'Ganti foto' : 'Pilih foto'}
                <input type="file" accept="image/*" onChange={handlePhoto} className="sr-only" />
              </label>
              <button
                type="button"
                onClick={handleRemoveBackground}
                disabled={!photo || Boolean(bgStatus) || Boolean(cutout)}
                className={`${chip(false)} inline-flex items-center gap-2 disabled:opacity-40`}
              >
                {bgStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eraser className="w-4 h-4" />}
                {bgStatus || (cutout ? 'Background terhapus' : 'Hapus background')}
              </button>
            </div>
            {photo && !cutout && (
              <>
                <label className="flex items-center gap-2 text-xs text-white/70">
                  <input
                    type="checkbox"
                    checked={highQuality}
                    onChange={(e) => setHighQuality(e.target.checked)}
                  />
                  Hasil lebih halus (unduhan model lebih besar)
                </label>
                <p className="text-xs text-white/55">
                  Hapus background supaya objek di foto tampil di depan kartu.
                </p>
              </>
            )}
            {photo && (
              <>
                <Slider label="Zoom foto" value={photoZoom} min={1} max={2} step={0.01} onChange={(v) => set({ photoZoom: v })} />
                <Slider label="Posisi foto" value={photoShift} min={-1} max={1} step={0.01} onChange={(v) => set({ photoShift: v })} />
              </>
            )}
          </section>

          <section className="ios-glass rounded-3xl p-4 space-y-3">
            <h2 className="text-sm font-bold">2. Kartu</h2>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-white/75 w-24">Jumlah</span>
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" onClick={() => poster.setLayout(n, ratio)} className={`${chip(count === n)} w-10 !px-0`}>
                  {n}
                </button>
              ))}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {cards.map((c) => (
                <button key={c.id} type="button" onClick={() => set({ selected: c.id })} className={`${chip(selected === c.id)} shrink-0 max-w-40 truncate`}>
                  {c.song ? getSongDisplayMeta(c.song).title : `Kartu ${c.id + 1}`}
                </button>
              ))}
            </div>

            <SongPicker key={card.id} onPick={(song) => poster.setSong(card.id, song)} />
            {card.song && (
              <button type="button" onClick={playCard} className={`${chip(false)} inline-flex items-center gap-2`}>
                <Play className="w-4 h-4 fill-current" /> Putar lagu kartu ini
              </button>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-white/75 w-24">Posisi</span>
              <button type="button" onClick={() => update({ inFront: true })} className={chip(card.inFront)}>
                Depan
              </button>
              <button type="button" onClick={() => update({ inFront: false })} className={chip(!card.inFront)}>
                Belakang
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-white/75 w-24">Tumpukan</span>
              <button type="button" disabled={!findNeighbour(cards, card, 1)} onClick={() => poster.moveLayer(card.id, 1)} className={`${chip(false)} inline-flex items-center gap-1.5 disabled:opacity-40`}>
                <ArrowUp className="w-4 h-4" /> Naik
              </button>
              <button type="button" disabled={!findNeighbour(cards, card, -1)} onClick={() => poster.moveLayer(card.id, -1)} className={`${chip(false)} inline-flex items-center gap-1.5 disabled:opacity-40`}>
                <ArrowDown className="w-4 h-4" /> Turun
              </button>
            </div>
            {!cutout && (
              <p className="text-xs text-white/55">
                Depan atau belakang objek baru kelihatan setelah background foto dihapus.
              </p>
            )}

            <Slider label="Ukuran" value={card.size} min={0.18} max={0.7} step={0.01} onChange={(v) => update({ size: v })} />
            {style !== 'lantai' && (
              <>
                <Slider label="Miring samping" value={card.tiltY} min={-45} max={45} onChange={(v) => update({ tiltY: v })} />
                <Slider label="Miring atas" value={card.tiltX} min={-35} max={35} onChange={(v) => update({ tiltX: v })} />
              </>
            )}
            <Slider
              label="Putar"
              value={card.rotate}
              min={style === 'lantai' ? -90 : -30}
              max={style === 'lantai' ? 90 : 30}
              onChange={(v) => update({ rotate: v })}
            />
            <Slider label="Menit lagu" value={card.progress} min={0} max={1} step={0.01} onChange={(v) => update({ progress: v })} />

            <div className="flex flex-wrap gap-2">
              {THEMES.map((theme) => (
                <button key={theme.id} type="button" onClick={() => update({ theme: theme.id })} className={chip(card.theme === theme.id)}>
                  {style === 'polaroid' ? POLAROID_LABELS[theme.id] : theme.label}
                </button>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => update(getCardLayout(count, card.id, ratio, style))}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200 py-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset posisi
              </button>
            </div>
          </section>

          <LivePhotoPanel
            scene={scene}
            selected={selected}
            version={[photo, cutout, photoZoom, photoShift, ratio, cards, sparkle, style, title, tagline]}
            onPreview={() => {
              canvasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              playLive(false);
            }}
          />

          <section className="ios-glass rounded-3xl p-4 space-y-3">
            <h2 className="text-sm font-bold">4. Simpan foto</h2>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(POSTER_SIZES) as PosterRatio[]).map((r) => (
                <button key={r} type="button" onClick={() => poster.setLayout(count, r)} className={chip(ratio === r)}>
                  {r}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-white/75">
              <input type="checkbox" checked={sparkle} onChange={(e) => set({ sparkle: e.target.checked })} />
              Efek kilau
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!scene || isExporting} onClick={() => exportPoster(false)} className={`${chip(true)} inline-flex items-center gap-2 disabled:opacity-50`}>
                {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Unduh PNG
              </button>
              <button type="button" disabled={!scene || isExporting} onClick={() => exportPoster(true)} className={`${chip(false)} inline-flex items-center gap-2 disabled:opacity-50`}>
                <Share2 className="w-4 h-4" /> Bagikan
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Poster;
