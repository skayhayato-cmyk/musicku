import React, { useEffect, useState } from 'react';
import { Aperture, Download, Loader2, Music, Play, Share2 } from 'lucide-react';
import { audioEngine } from '../../lib/audioEngine';
import { canRecordVideo, createLivePhoto, LiveResult, loadFileClip, loadSongClip } from '../../lib/poster/livePhoto';
import { PosterScene } from '../../lib/poster/renderPoster';
import { getSongDisplayMeta } from '../../lib/utils';
import { useUIStore } from '../../store/uiStore';

interface Props {
  scene: PosterScene | null;
  /** Card whose song is used as the sound */
  selected: number;
  /** Changes whenever the poster changes, which makes an earlier result outdated */
  version: unknown[];
  onPreview: () => void;
}

const chip = (active: boolean) =>
  `h-10 px-4 rounded-full text-sm font-semibold ios-btn-120 inline-flex items-center gap-2 disabled:opacity-50 ${active ? 'ios-pill-active text-slate-950' : 'ios-pill text-white/80'}`;

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

const download = (file: File) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

export const LivePhotoPanel: React.FC<Props> = ({ scene, selected, version, onPreview }) => {
  const addToast = useUIStore((s) => s.addToast);
  const [withSound, setWithSound] = useState(true);
  const [ownAudio, setOwnAudio] = useState<File | null>(null);
  const [songAudio, setSongAudio] = useState<'checking' | 'ok' | 'none'>('checking');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<(LiveResult & { url: string }) | null>(null);

  const songCard = scene?.cards[selected]?.song ? scene.cards[selected] : scene?.cards.find((c) => c.song);
  const song = songCard?.song;

  // Say up front whether this song can be heard in the result
  useEffect(() => {
    let cancelled = false;
    setSongAudio('checking');
    if (song) {
      audioEngine.getDirectUrl(song, 12000).then((url) => !cancelled && setSongAudio(url ? 'ok' : 'none'));
    }
    return () => {
      cancelled = true;
    };
  }, [song?.videoId]);

  useEffect(() => setResult(null), [...version, withSound, ownAudio, songCard?.id]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result]
  );

  const make = async () => {
    if (!scene) return;
    if (!canRecordVideo()) {
      addToast('Browser belum bisa merekam', 'Buka di Chrome atau Safari terbaru', 'error');
      return;
    }
    // Must be created during the tap, browsers block audio that starts later
    const context = withSound && (ownAudio || song) ? new AudioContext() : null;
    setResult(null);
    try {
      await context?.resume();
      let clip = null;
      if (context) {
        setStatus('Mengambil suara lagu…');
        const progress = songCard?.progress ?? 0;
        clip = ownAudio
          ? await loadFileClip(context, ownAudio, progress).catch(() => null)
          : await loadSongClip(context, song!, progress);
        if (!clip) addToast('Hasilnya tanpa suara', 'Suara lagu ini tidak bisa diambil', 'info');
      }
      setStatus('Membuat 0%');
      const made = await createLivePhoto(scene, {
        context,
        clip,
        onProgress: (done) => setStatus(`Membuat ${Math.round(done * 100)}%`),
      });
      setResult({ ...made, url: URL.createObjectURL(made.video) });
    } catch (err) {
      console.error('[LivePhoto] Failed:', err);
      const hidden = (err as Error).message === 'hidden';
      addToast('Foto Live gagal dibuat', hidden ? 'Biarkan halaman terbuka' : 'Coba sekali lagi', 'error');
    } finally {
      context?.close().catch(() => {});
      setStatus('');
    }
  };

  const share = async () => {
    if (!result) return;
    if (!navigator.canShare?.({ files: [result.video] })) return download(result.video);
    try {
      await navigator.share({ files: [result.video] });
    } catch (err) {
      // Closing the share sheet is not an error
      if ((err as Error).name !== 'AbortError') download(result.video);
    }
  };

  const soundNote = ownAudio
    ? `Suara dari file: ${ownAudio.name}`
    : !song
      ? 'Pilih lagu di kartu dulu, atau pakai file lagu dari HP.'
      : songAudio === 'checking'
        ? 'Mengecek suara lagu…'
        : songAudio === 'ok'
          ? `Suara tersedia: ${getSongDisplayMeta(song).title}`
          : `"${getSongDisplayMeta(song).title}" cuma ada di YouTube, suaranya tidak bisa diambil. Pakai file lagu dari HP.`;

  return (
    <section className="ios-glass rounded-3xl p-4 space-y-3">
      <h2 className="text-sm font-bold">3. Foto Live</h2>
      <p className="text-xs text-white/55">
        Jadi foto yang bergerak untuk diunggah ke TikTok. Tekan dan tahan poster untuk mencoba gerakannya.
      </p>
      <button type="button" onClick={onPreview} disabled={!scene} className={chip(false)}>
        <Play className="w-4 h-4 fill-current" /> Lihat gerakannya
      </button>

      <label className="flex items-center gap-2 text-xs text-white/75">
        <input type="checkbox" checked={withSound} onChange={(e) => setWithSound(e.target.checked)} />
        Pakai suara
      </label>
      {withSound && (
        <div className="space-y-2">
          <p className={`text-xs ${!ownAudio && songAudio === 'none' ? 'text-amber-300' : 'text-white/55'}`}>{soundNote}</p>
          <div className="flex flex-wrap gap-2">
            <label className={`${chip(false)} cursor-pointer`}>
              <Music className="w-4 h-4" />
              {ownAudio ? 'Ganti file lagu' : 'File lagu dari HP'}
              <input
                type="file"
                accept="audio/*"
                className="sr-only"
                onChange={(e) => {
                  setOwnAudio(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
            </label>
            {ownAudio && (
              <button type="button" onClick={() => setOwnAudio(null)} className={chip(false)}>
                Pakai lagu kartu
              </button>
            )}
          </div>
        </div>
      )}

      <button type="button" onClick={make} disabled={!scene || Boolean(status)} className={chip(true)}>
        {status ? <Loader2 className="w-4 h-4 animate-spin" /> : <Aperture className="w-4 h-4" />}
        {status || 'Buat Foto Live'}
      </button>

      {result && (
        <div className="space-y-2">
          <video src={result.url} controls autoPlay loop playsInline className="w-full max-h-96 rounded-2xl bg-black" />
          {!result.hasSound && <p className="text-xs text-amber-300">Hasil ini tanpa suara.</p>}
          <div className="flex flex-wrap gap-2">
            {result.photo && !isApple() && (
              <button type="button" onClick={() => download(result.photo!)} className={chip(true)}>
                <Download className="w-4 h-4" /> Unduh Foto Live
              </button>
            )}
            <button type="button" onClick={() => download(result.video)} className={chip(false)}>
              <Download className="w-4 h-4" /> Unduh video
            </button>
            <button type="button" onClick={share} className={chip(false)}>
              <Share2 className="w-4 h-4" /> Bagikan video
            </button>
          </div>
          {isApple() ? (
            <p className="text-xs text-white/55">
              iPhone tidak mengizinkan web membuat Live Photo. Unduh videonya, ubah jadi Live Photo pakai aplikasi
              seperti intoLive, lalu unggah ke TikTok.
            </p>
          ) : result.photo ? (
            <ol className="text-xs text-white/70 list-decimal pl-4 space-y-1">
              <li>Tekan Unduh Foto Live.</li>
              <li>Buka TikTok, tekan +, lalu pilih dari galeri.</li>
              <li>Pilih fotonya. Kalau ada label LIVE, langsung posting.</li>
              <li>Jangan lewat tombol Bagikan, gerakannya bisa hilang.</li>
            </ol>
          ) : (
            <p className="text-xs text-white/55">
              Browser ini cuma bisa membuat video. Untuk Foto Live, buka di Chrome terbaru.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
