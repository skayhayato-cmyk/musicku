import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { liveMedia } from '../../lib/liveMedia';
import { useUIStore } from '../../store/uiStore';

const MAX_BYTES = 30 * 1024 * 1024;

interface Props {
  songId: string;
  coverUrl: string;
  title: string;
  playing: boolean;
  className?: string;
}

/** "Foto Live": the cover moves while the song plays, or shows the user's own photo or video */
export const LiveCover: React.FC<Props> = ({ songId, coverUrl, title, playing, className = '' }) => {
  const addToast = useUIStore((s) => s.addToast);
  const [live, setLive] = useState(() => localStorage.getItem('nm_live_cover') !== 'off');
  const [own, setOwn] = useState<{ url: string; video: boolean } | null>(null);
  const [version, setVersion] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let url = '';
    let stale = false;
    setOwn(null);
    liveMedia
      .get(songId)
      .then((blob) => {
        if (!blob || stale) return;
        url = URL.createObjectURL(blob);
        setOwn({ url, video: blob.type.startsWith('video/') });
      })
      .catch(() => {});
    return () => {
      stale = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [songId, version]);

  const moving = live && playing;

  useEffect(() => {
    const video = videoRef.current;
    // The player keeps a phone and a desktop layout; only the one on screen should decode video
    if (!video || video.offsetParent === null) return;
    // Muted, so it never competes with the music
    video.muted = true;
    if (moving) video.play().catch(() => {});
    else video.pause();
  }, [moving, own]);

  const toggle = () => {
    const next = !live;
    setLive(next);
    localStorage.setItem('nm_live_cover', next ? 'on' : 'off');
  };

  const pick = async (file?: File) => {
    if (!file) return;
    if (!/^(image|video)\//.test(file.type) || file.size > MAX_BYTES) {
      addToast('File tidak bisa dipakai', 'Pilih foto atau video di bawah 30 MB', 'error');
      return;
    }
    try {
      await liveMedia.set(songId, file);
      setVersion((v) => v + 1);
      setLive(true);
      localStorage.setItem('nm_live_cover', 'on');
    } catch {
      addToast('Gagal menyimpan', 'Penyimpanan browser penuh atau diblokir', 'error');
    }
  };

  const removeOwn = async () => {
    await liveMedia.remove(songId).catch(() => {});
    setVersion((v) => v + 1);
  };

  const chip =
    'h-8 rounded-full bg-black/45 backdrop-blur border border-white/20 flex items-center justify-center text-white active:scale-90 transition-transform';

  return (
    <div className={`relative ${className}`}>
      {live && (
        <img
          src={coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="nm-live-glow absolute inset-0 w-full h-full object-cover rounded-3xl pointer-events-none"
          style={{ animationPlayState: moving ? 'running' : 'paused' }}
        />
      )}
      <div className="relative w-full h-full rounded-3xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)] border border-white/25 bg-white/5">
        {own?.video ? (
          <video
            ref={videoRef}
            src={own.url}
            muted
            loop
            playsInline
            preload="auto"
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={own?.url || coverUrl}
            alt={title}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${live ? 'nm-live-drift' : ''}`}
            style={{ animationPlayState: moving ? 'running' : 'paused' }}
          />
        )}
        {live && !own?.video && (
          <span
            className="nm-live-sweep absolute inset-0 pointer-events-none"
            style={{ animationPlayState: moving ? 'running' : 'paused' }}
          />
        )}

        <button
          onClick={toggle}
          aria-pressed={live}
          title={live ? 'Matikan Foto Live' : 'Nyalakan Foto Live'}
          className={`${chip} absolute top-3 left-3 px-3 gap-1.5 text-[10px] font-bold tracking-widest`}
        >
          <span className={`w-2 h-2 rounded-full ${live ? 'bg-emerald-300' : 'bg-white/40'}`} />
          LIVE
        </button>

        <div className="absolute top-3 right-3 flex gap-2">
          {own && (
            <button onClick={removeOwn} title="Pakai cover asli" className={`${chip} w-8`}>
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => inputRef.current?.click()}
            title="Pakai foto atau video sendiri"
            className={`${chip} w-8`}
          >
            <ImagePlus className="w-4 h-4" />
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
};
