import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { usePlayerStore } from '../store/playerStore';
import { api } from '../lib/api';
import { Artist, Song, Album } from '../types';
import { getBestThumbnail } from '../lib/utils';
import { SongRow } from '../components/cards/SongRow';
import { AlbumCard } from '../components/cards/AlbumCard';
import { HeroSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import { Play, CheckCircle2, User } from 'lucide-react';

export const ArtistDetail: React.FC = () => {
  const { activeItem } = useUIStore();
  const { playSong } = usePlayerStore();

  const [artist, setArtist] = useState<Artist | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);

  const artistId = activeItem?.id;

  useEffect(() => {
    if (!artistId) return;

    setLoading(true);
    api
      .getArtist(artistId)
      .then((res) => {
        setArtist(res.artist);
        setSongs(res.songs || []);
        setAlbums(res.albums || []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Artist load error:', err);
        setLoading(false);
      });
  }, [artistId]);

  if (loading) {
    return (
      <div className="space-y-6 pb-16">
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
      <div className="text-center py-20 text-white/50">
        <User className="w-12 h-12 mx-auto mb-3 opacity-40" />
        <h2 className="text-xl font-bold text-white">Artist not found</h2>
      </div>
    );
  }

  const coverUrl = getBestThumbnail(artist.thumbnails);

  const handlePlayTopSongs = () => {
    if (songs.length > 0) {
      playSong(songs[0], songs);
    }
  };

  return (
    <div className="space-y-10 pb-16">
      {/* Hero Header */}
      <div className="relative h-64 sm:h-80 md:h-96 -mx-4 md:-mx-8 -mt-3 flex items-end p-6 md:p-10 overflow-hidden shadow-2xl">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${coverUrl})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060606] via-[#0e0e0e]/70 to-transparent" />

        <div className="relative z-10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white/90 mb-2">
            <CheckCircle2 className="w-4 h-4 fill-white text-black" />
            <span>Verified Artist</span>
          </div>
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black text-white tracking-tight">
            {artist.name}
          </h1>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center gap-4">
        <button
          onClick={handlePlayTopSongs}
          disabled={songs.length === 0}
          className="flex items-center gap-2 px-7 py-3 bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-bold rounded-full shadow-[0_4px_20px_rgba(255,255,255,0.25)] transition-all hover:scale-105 active:scale-95"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" /> Putar Populer
        </button>
      </div>

      {/* Popular Tracks */}
      {songs.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-white mb-4">Popular Tracks</h2>
          <div className="space-y-1 bg-[#181818]/60 p-2 rounded-xl border border-white/5">
            {songs.slice(0, 10).map((song, i) => (
              <SongRow
                key={`${song.videoId}-${i}`}
                song={song}
                index={i}
                playlistContext={songs}
              />
            ))}
          </div>
        </section>
      )}

      {/* Discography / Albums */}
      {albums.length > 0 && (
        <section>
          <h2 className="text-xl font-bold text-white mb-4">Discography & Albums</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {albums.map((album, i) => (
              <AlbumCard key={`artist-album-${album.albumId || album.browseId || 'album'}-${i}`} album={album} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
