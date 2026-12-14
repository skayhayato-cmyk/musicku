import React, { useEffect, useState } from 'react';
import { Download, Loader2, Play, Share2, Video } from 'lucide-react';
import { canRecordVideo, loadSongClip, LIVE_SECONDS, recordLivePhoto } from '../../lib/poster/livePhoto';
import { PosterScene } from '../../lib/poster/renderPoster';
import { getSongDisplayMeta } from '../../lib/utils';
import { useUIStore } from '../../store/uiStore';

interface Props {
  scene: PosterScene | null;
  /** Card whose song is used as the sound */
  selected: number;
  /** Changes whenever the poster changes, which makes an earlier video outdated */
  version: unknown[];
  onPreview: () => void;
}

const chip = (active: boolean) =>
  `h-10 px-4 rounded-full text-sm font-semibold ios-btn-120 inline-flex items-center gap-2 disabled:opacity-50 ${active ? 'ios-pill-active text-slate-950' : 'ios-pill text-white/80'}`;

export const LivePhotoPanel: React.FC<Props> = ({ scene, selected, version, onPreview }) => {
  const addToast = useUIStore((s) => s.addToast);
  const [seconds, setSeconds] = useState(LIVE_SECONDS);
  const [withSound, setWithSound] = useState(true);
  const [status, setStatus] = useState('');
  const [video, setVideo] = useState<{ file: File; url: string } | null>(null);

  const songCard = scene?.cards[selected]?.song ? scene.cards[selected] : scene?.cards.find((c) => c.song);

  useEffect(() => setVideo(null), [...version, seconds, withSound, songCard?.id]);
  useEffect(
    () => () => {
      if (video) URL.revokeObjectURL(video.url);
    },
    [video]
  );

  const make = async () => {
    if (!scene) return;
    if (!canRecordVideo()) {
      addToast('Browser belum bisa merekam', 'Buka di Chrome atau Safari terbaru', 'error');
      return;
    }
    // Must be created during the tap, browsers block audio that starts later
    const context = withSound && songCard?.song ? new AudioContext() : null;
    setVideo(null);
    try {
      await context?.resume();
      let clip = null;
      if (context && songCard?.song) {
        setStatus('Mengambil suara lagu…');
        clip = await loadSongClip(context, songCard.song, songCard.progress, seconds);
        if (!clip) addToast('Video tanpa suara', 'Lagu ini tidak bisa diambil suaranya', 'info');
      }
      setStatus('Merekam 0%');
      const file = await recordLivePhoto(scene, {
        seconds,
        context,
        clip,
        onProgress: (done) => setStatus(`Merekam ${Math.round(done * 100)}%`),
      });
      setVideo({ file, url: URL.createObjectURL(file) });
    } catch (err) {
      console.error('[LivePhoto] Failed:', err);
      const hidden = (err as Error).message === 'hidden';
      addToast('Video gagal dibuat', hidden ? 'Biarkan halaman terbuka saat merekam' : 'Coba sekali lagi', 'error');
    } finally {
      context?.close().catch(() => {});
      setStatus('');
    }
  };

  const save = () => {
    if (!video) return;
    const link = document.createElement('a');
    link.href = video.url;
    link.download = video.file.name;
    link.click();
  };

  const share = async () => {
    if (!video) return;
    if (!navigator.canShare?.({ files: [video.file] })) return save();
    try {
      await navigator.share({ files: [video.file] });
    } catch (err) {
      // Closing the share sheet is not an error
      if ((err as Error).name !== 'AbortError') save();
    }
  };

  return (
    <section className="ios-glass rounded-3xl p-4 space-y-3">
      <h2 className="text-sm font-bold">3. Foto Live</h2>
      <p className="text-xs text-white/55">
        Tekan dan tahan gambar poster untuk memutarnya, seperti Live Photo di iPhone.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onPreview} disabled={!scene} className={chip(false)}>
          <Play className="w-4 h-4 fill-current" /> Lihat gerakannya
        </button>
        {[LIVE_SECONDS, LIVE_SECONDS * 3].map((n) => (
          <button key={n} type="button" onClick={() => setSeconds(n)} aria-pressed={seconds === n} className={chip(seconds === n)}>
            {n} detik
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs text-white/75">
        <input type="checkbox" checked={withSound} onChange={(e) => setWithSound(e.target.checked)} />
        <span className="min-w-0 truncate">
          Pakai suara lagu{songCard?.song ? `: ${getSongDisplayMeta(songCard.song).title}` : ''}
        </span>
      </label>
      <button type="button" onClick={make} disabled={!scene || Boolean(status)} className={chip(true)}>
        {status ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
        {status || 'Buat video Live'}
      </button>
      {video && (
        <div className="space-y-2">
          <video src={video.url} controls autoPlay loop playsInline className="w-full max-h-96 rounded-2xl bg-black" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} className={chip(true)}>
              <Download className="w-4 h-4" /> Unduh video
            </button>
            <button type="button" onClick={share} className={chip(false)}>
              <Share2 className="w-4 h-4" /> Bagikan
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
