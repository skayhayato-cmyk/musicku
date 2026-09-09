import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { usePlayerStore } from '../store/playerStore';
import { api } from '../lib/api';
import { Album } from '../types';
import { getBestThumbnail, formatDetailedDuration } from '../lib/utils';
import { SongRow } from '../components/cards/SongRow';
import { HeroSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import { Play, Shuffle, Clock, Disc } from 'lucide-react';

export const AlbumDetail: React.FC = () => {
  const { activeItem, navigate } = useUIStore();
  const { playSong, toggleShuffle } = usePlayerStore();

  const [album, setAlbum] = useState<Album | null>(null);
  const [loading, setLoading] = useState(true);

  const albumId = activeItem?.id;

  useEffect(() => {
    if (!albumId) return;

    setLoading(true);
    api
      .getAlbum(albumId)
      .then((res) => {
        setAlbum(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Album load error:', err);
        setLoading(false);
      });
  }, [albumId]);

  if (loading) {
    return (
      <div className="space-y-6 pb-16">
        <HeroSkeleton />
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => (
            <SongRowSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (!album) {
    return (
      <div className="text-center py-20 text-white/50">
        <Disc className="w-12 h-12 mx-auto mb-3 opacity-40" />
        <h2 className="text-xl font-bold text-white">Album not found</h2>
      </div>
    );
  }

  const coverUrl = getBestThumbnail(album.thumbnails);
  const songs = album.songs || [];
  const totalDuration = songs.reduce((acc, s) => acc + (s.duration || 0), 0);

  const handlePlayAll = () => {
    if (songs.length > 0) {
      playSong(songs[0], songs);
    }
  };

  const handleShufflePlay = () => {
    if (songs.length > 0) {
      toggleShuffle();
      const randomIndex = Math.floor(Math.random() * songs.length);
      playSong(songs[randomIndex], songs);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Hero Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 p-6 sm:p-8 bg-gradient-to-b from-[#2a2a2a] via-[#161616] to-[#0a0a0a] rounded-3xl shadow-2xl border border-white/10 backdrop-blur-md">
        <div className="w-44 h-44 sm:w-56 sm:h-56 rounded-2xl overflow-hidden shadow-2xl shrink-0 bg-[#1c1c1c] border border-white/10">
          <img src={coverUrl} alt={album.name} className="w-full h-full object-cover" />
        </div>

        <div className="flex-1 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-white/70">
            Album
          </span>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white mt-1 mb-3 leading-tight">
            {album.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-white/70">
            {album.artist?.name && (
              <span
                onClick={() => {
                  if (album.artist?.artistId) {
                    navigate('artist', {
                      type: 'artist',
                      id: album.artist.artistId,
                      name: album.artist.name,
                    });
                  }
                }}
                className="font-bold text-white hover:underline cursor-pointer"
              >
                {album.artist.name}
              </span>
            )}
            {album.year && (
              <>
                <span>•</span>
                <span>{album.year}</span>
              </>
            )}
            <span>•</span>
            <span>{songs.length} songs</span>
            {totalDuration > 0 && (
              <>
                <span>•</span>
                <span>{formatDetailedDuration(totalDuration)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons Bar */}
      <div className="flex items-center gap-4 px-2">
        <button
          onClick={handlePlayAll}
          disabled={songs.length === 0}
          className="flex items-center gap-2 px-7 py-3 bg-white hover:bg-zinc-200 disabled:opacity-40 text-black font-bold rounded-full shadow-[0_4px_20px_rgba(255,255,255,0.25)] transition-all hover:scale-105 active:scale-95"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" /> Putar
        </button>

        <button
          onClick={handleShufflePlay}
          disabled={songs.length === 0}
          className="p-3 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors"
          title="Shuffle"
        >
          <Shuffle className="w-6 h-6" />
        </button>
      </div>

      {/* Track List */}
      <div>
        <div className="grid grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1fr_auto] items-center gap-4 px-4 py-2 border-b border-white/10 text-xs font-semibold text-[#b3b3b3] uppercase tracking-wider mb-2">
          <span className="w-6 text-center">#</span>
          <span>Title</span>
          <span className="w-12 text-right">
            <Clock className="w-4 h-4 inline" />
          </span>
        </div>

        <div className="space-y-1">
          {songs.map((song, i) => (
            <SongRow
              key={`${song.videoId}-${i}`}
              song={{ ...song, album: { name: album.name, albumId: album.albumId } }}
              index={i}
              playlistContext={songs}
              showAlbum={false}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
