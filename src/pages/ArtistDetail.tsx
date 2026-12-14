import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { usePlayerStore } from '../store/playerStore';
import { api } from '../lib/api';
import { Artist, Song, Album } from '../types';
import { getBestThumbnail, shuffleArray } from '../lib/utils';
import { SongRow } from '../components/cards/SongRow';
import { AlbumCard } from '../components/cards/AlbumCard';
import { HeroSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import { Play, Shuffle, CheckCircle2, User } from 'lucide-react';

export const ArtistDetail: React.FC = () => {
  const { activeItem } = useUIStore();
  const { playSong } = usePlayerStore();
  const { addToast } = useUIStore();

  const [artist, setArtist] = useState<Artist | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [allSongs, setAllSongs] = useState<Song[] | null>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [shown, setShown] = useState(50);

  const artistId = activeItem?.id;

  useEffect(() => {
    if (!artistId) return;

    let stale = false;
    setLoading(true);
    setAllSongs(null);
    setLoadingAll(false);
    setShown(50);
    api
      .getArtist(artistId)
      .then((res) => {
        if (stale) return;
        setArtist(res.artist);
        setSongs(res.songs || []);
        setAlbums(res.albums || []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Artist load error:', err);
        if (!stale) {
          setArtist(null);
          setLoading(false);
        }
      });
    return () => {
      stale = true;
    };
  }, [artistId]);

  if (loading) {
    return (
      <div className="space-y-6 pb-20">
        <HeroSkeleton />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <SongRowSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="ios-glass rounded-3xl text-center py-20 text-white/50">
        <User className="w-12 h-12 mx-auto mb-3 opacity-40" />
        <h2 className="font-display text-xl font-bold text-white">Artist not found</h2>
      </div>
    );
  }

  const coverUrl = getBestThumbnail(artist.thumbnails, undefined, 1080);

  const handlePlayTopSongs = () => {
    if (songs.length > 0) {
      playSong(songs[0], songs);
    }
  };

  const loadAllSongs = async () => {
    if (!artistId || loadingAll) return;
    const id = artistId;
    setLoadingAll(true);
    try {
      const list = await api.getArtistSongs(id);
      if (useUIStore.getState().activeItem?.id !== id) return;
      setAllSongs(list);
    } catch {
      addToast('Gagal memuat semua lagu', 'Coba lagi sebentar', 'error');
    } finally {
      setLoadingAll(false);
    }
  };

  const handleShuffle = () => {
    const list: Song[] = allSongs?.length ? allSongs : songs;
    if (list.length === 0) return;
    const mixed = shuffleArray(list);
    playSong(mixed[0], mixed);
  };

  const full = albums.filter((a: any) => !a.isSingle);
  const singles = albums.filter((a: any) => a.isSingle);
  const releaseGrid = (title: string, list: Album[]) =>
    list.length > 0 && (
      <section>
        <h2 className="font-display text-xl font-bold text-white mb-3.5">{title}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {list.map((album, i) => (
            <AlbumCard key={`artist-album-${album.albumId || 'album'}-${i}`} album={album} />
          ))}
        </div>
      </section>
    );

  return (
    <div className="space-y-8 pb-24 md:pb-14">
      {/* Hero Header */}
      <div className="ios-glass relative h-60 sm:h-76 md:h-88 rounded-3xl flex items-end p-6 md:p-10 overflow-hidden">
        <img
          src={coverUrl}
          alt={artist.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070a12]/90 via-[#070a12]/45 to-transparent" />

        <div className="relative z-10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200 mb-2">
            <CheckCircle2 className="w-4 h-4 fill-sky-400 text-[#070a12]" />
            <span>Verified Artist</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-black text-white tracking-tight">
            {artist.name}
          </h1>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center gap-3">
        <button
          onClick={handlePlayTopSongs}
          disabled={songs.length === 0}
          className="flex items-center gap-2 px-7 min-h-[44px] bg-white hover:bg-white/90 disabled:opacity-40 text-[#070a12] font-bold rounded-full shadow-lg shadow-white/20 transition-all active:scale-95 text-sm"
        >
          <Play className="w-4 h-4 fill-current ml-0.5" /> Putar Populer
        </button>
        <button
          onClick={handleShuffle}
          disabled={songs.length === 0}
          className="w-11 h-11 rounded-full ios-pill flex items-center justify-center text-white/80 hover:text-white active:scale-95 disabled:opacity-40"
          title="Acak"
        >
          <Shuffle className="w-5 h-5" />
        </button>
      </div>

      {/* Popular tracks, or every song once asked for */}
      {songs.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-bold text-white mb-3.5">
            {allSongs ? `Semua Lagu (${allSongs.length})` : 'Lagu Populer'}
          </h2>
          <div className="ios-glass space-y-1 p-2 rounded-3xl">
            {(allSongs ? allSongs.slice(0, shown) : songs.slice(0, 10)).map((song, i) => (
              <SongRow
                key={`${song.videoId}-${i}`}
                song={song}
                index={i}
                playlistContext={allSongs || songs}
              />
            ))}
          </div>

          {!allSongs && (
            <button
              onClick={loadAllSongs}
              disabled={loadingAll}
              className="mt-3 w-full min-h-[44px] rounded-full ios-pill text-sm font-bold text-white disabled:opacity-60"
            >
              {loadingAll ? 'Mengumpulkan semua lagu…' : 'Lihat Semua Lagu'}
            </button>
          )}
          {allSongs && shown < allSongs.length && (
            <button
              onClick={() => setShown(shown + 50)}
              className="mt-3 w-full min-h-[44px] rounded-full ios-pill text-sm font-bold text-white"
            >
              Tampilkan lebih banyak
            </button>
          )}
        </section>
      )}

      {releaseGrid('Diskografi & Album', full)}
      {releaseGrid('Single & EP', singles)}
    </div>
  );
};
