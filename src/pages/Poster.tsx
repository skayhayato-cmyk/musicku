import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eraser, ImagePlus, Loader2, RotateCcw, Share2 } from 'lucide-react';
import { SongPicker } from '../components/poster/SongPicker';
import { drawCard } from '../lib/poster/drawCard';
import { getCoverSrc, loadImage, preparePhoto } from '../lib/poster/images';
import { isInPolygon, Point } from '../lib/poster/perspective';
import { removePhotoBackground } from '../lib/poster/removeBg';
import { getCardShape, PosterScene, renderPoster } from '../lib/poster/renderPoster';
import { CardTheme, getCardLayout, POSTER_SIZES, PosterCard, PosterRatio } from '../lib/poster/types';
import { getSongDisplayMeta } from '../lib/utils';
import { usePosterStore } from '../store/posterStore';
import { useUIStore } from '../store/uiStore';

const PREVIEW_SCALE = 0.6;

const THEMES: Array<{ id: CardTheme; label: string }> = [
  { id: 'dark', label: 'Gelap' },
  { id: 'cover', label: 'Warna cover' },
  { id: 'glass', label: 'Abu' },
];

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
  const { photo, cutout, photoZoom, photoShift, ratio, count, selected, sparkle, set } = poster;
  const addToast = useUIStore((s) => s.addToast);

  const cards = useMemo(() => poster.cards.slice(0, count), [poster.cards, count]);
  const card = cards[selected];
  const size = POSTER_SIZES[ratio];

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textureCache = useRef(new Map<string, HTMLCanvasElement>());
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  const [assets, setAssets] = useState<{
    textures: HTMLCanvasElement[];
    logo: HTMLImageElement | null;
  }>({ textures: [], logo: null });
  const [bgStatus, setBgStatus] = useState('');
  const [highQuality, setHighQuality] = useState(false);
  const [isExporting, setExporting] = useState(false);

  // Card images are rebuilt only when their content changes, not while they move
  const textureKeys = cards
    .map((c) => [c.id, c.song?.videoId, c.progress, c.theme].join(':'))
    .join('|');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all(
        ['600 30px "Plus Jakarta Sans"', '800 46px "Plus Jakarta Sans"'].map((f) =>
          document.fonts.load(f).catch(() => [])
        )
      );
      const textures = await Promise.all(
        cards.map(async (c) => {
          const key = [c.id, c.song?.videoId, c.progress, c.theme].join(':');
          const cached = textureCache.current.get(key);
          if (cached) return cached;
          const cover = c.song ? await loadImage(getCoverSrc(c.song)) : null;
          const texture = drawCard(c, cover);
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
      ? { ...size, photo, cutout, photoZoom, photoShift, cards, sparkle, ...assets }
      : null;

  useEffect(() => {
    if (!scene || !canvasRef.current) return;
    const frame = requestAnimationFrame(() =>
      renderPoster(canvasRef.current!, scene, PREVIEW_SCALE)
    );
    return () => cancelAnimationFrame(frame);
  });

  const toPoster = (e: React.PointerEvent): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * size.width,
      ((e.clientY - rect.top) / rect.height) * size.height,
    ];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const point = toPoster(e);
    // Topmost first: cards in front are drawn last
    const hit = [...cards]
      .sort((a, b) => Number(a.inFront) - Number(b.inFront))
      .reverse()
      .find((c) => isInPolygon(point, getCardShape(c, size.width, size.height).outline));
    if (!hit) return;
    set({ selected: hit.id });
    drag.current = {
      id: hit.id,
      dx: hit.x - point[0] / size.width,
      dy: hit.y - point[1] / size.height,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const [x, y] = toPoster(e);
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    poster.updateCard(drag.current.id, {
      x: clamp(x / size.width + drag.current.dx),
      y: clamp(y / size.height + drag.current.dy),
    });
  };

  const endDrag = () => {
    drag.current = null;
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
          <canvas
            ref={canvasRef}
            aria-label="Pratinjau poster"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="max-w-full max-h-[68vh] w-auto rounded-3xl border border-white/15 touch-none select-none"
            style={{ aspectRatio: `${size.width} / ${size.height}` }}
          />
        </div>

        <div className="space-y-4 min-w-0">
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

            <Slider label="Ukuran" value={card.size} min={0.18} max={0.7} step={0.01} onChange={(v) => update({ size: v })} />
            <Slider label="Miring samping" value={card.tiltY} min={-45} max={45} onChange={(v) => update({ tiltY: v })} />
            <Slider label="Miring atas" value={card.tiltX} min={-35} max={35} onChange={(v) => update({ tiltX: v })} />
            <Slider label="Putar" value={card.rotate} min={-30} max={30} onChange={(v) => update({ rotate: v })} />
            <Slider label="Menit lagu" value={card.progress} min={0} max={1} step={0.01} onChange={(v) => update({ progress: v })} />

            <div className="flex flex-wrap gap-2">
              {THEMES.map((theme) => (
                <button key={theme.id} type="button" onClick={() => update({ theme: theme.id })} className={chip(card.theme === theme.id)}>
                  {theme.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-white/75">
                <input type="checkbox" checked={card.inFront} onChange={(e) => update({ inFront: e.target.checked })} />
                Taruh di depan objek
              </label>
              <button
                type="button"
                onClick={() => update(getCardLayout(count, card.id, ratio))}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200 py-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset posisi
              </button>
            </div>
          </section>

          <section className="ios-glass rounded-3xl p-4 space-y-3">
            <h2 className="text-sm font-bold">3. Simpan</h2>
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
