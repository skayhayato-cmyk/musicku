import React, { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { api } from '../../lib/api';
import { getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
import { usePlayerStore } from '../../store/playerStore';
import { Song } from '../../types';

interface SongPickerProps {
  onPick: (song: Song) => void;
}

export const SongPicker: React.FC<SongPickerProps> = ({ onPick }) => {
  const currentSong = usePlayerStore((s) => s.currentSong);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Song[]>([]);
  const [status, setStatus] = useState('');
  const [isLoading, setLoading] = useState(false);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults([]);
      setStatus('');
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api.search(text, 'songs');
        if (cancelled) return;
        setResults(data.songs);
        setStatus(data.songs.length ? '' : 'Lagu tidak ditemukan');
      } catch {
        if (!cancelled) setStatus('Pencarian gagal, coba lagi');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const pick = (song: Song) => {
    onPick(song);
    setQuery('');
  };

  return (
    <div className="space-y-2">
      <label className="ios-pill rounded-full flex items-center gap-2 px-4 h-11">
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-white/70" />
        ) : (
          <Search className="w-4 h-4 text-white/70" />
        )}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari lagu atau artis"
          aria-label="Cari lagu"
          className="flex-1 min-w-0 bg-transparent outline-none text-sm placeholder:text-white/45"
        />
      </label>

      {currentSong && !query && (
        <button
          type="button"
          onClick={() => pick(currentSong)}
          className="text-xs font-semibold text-sky-200 px-2 py-1"
        >
          Pakai lagu yang sedang diputar
        </button>
      )}

      {status && <p className="text-xs text-white/55 px-2">{status}</p>}

      {query && results.length > 0 && !status && (
        <p className="text-xs text-white/55 px-2">{results.length} lagu dari YouTube Music</p>
      )}

      {results.length > 0 && query && (
        <ul className="max-h-80 overflow-y-auto space-y-1">
          {results.map((song) => {
            const meta = getSongDisplayMeta(song);
            return (
              <li key={song.videoId}>
                <button
                  type="button"
                  onClick={() => pick(song)}
                  className="w-full flex items-center gap-3 p-2 rounded-2xl text-left hover:bg-white/[0.08]"
                >
                  <img
                    src={getBestThumbnail(song.thumbnails)}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold truncate">{meta.title}</span>
                    <span className="block text-xs text-white/55 truncate">{meta.artist}</span>
                  </span>
                  {song.duration ? (
                    <span className="text-xs text-white/45 shrink-0">
                      {Math.floor(song.duration / 60)}:{String(song.duration % 60).padStart(2, '0')}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
