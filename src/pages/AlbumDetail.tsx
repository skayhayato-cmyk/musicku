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
      <div className="space-y-6 pb-20">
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
      <div className="ios-glass rounded-3xl text-center py-20 text-white/50">
        <Disc className="w-12 h-12 mx-auto mb-3 opacity-40" />
        <h2 className="font-display text-xl font-bold text-white">Album not found</h2>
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
    <div className="space-y-8 pb-24 md:pb-14">
      {/* Hero Header */}
      <div className="ios-glass flex flex-col sm:flex-row items-start sm:items-end gap-6 p-6 sm:p-8 rounded-3xl relative overflow-hidden">
        <img
          src={coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050810]/85 via-[#050810]/55 to-[#050810]/45 pointer-events-none" />

        <div className="relative z-10 w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden shadow-2xl shrink-0 bg-white/10 border border-white/20">
          <img
            src={coverUrl}
            alt={album.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="relative z-10 flex-1 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-widest text-sky-200/80">
            Album
          </span>
          <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white mt-1 mb-3 leading-tight">
            {album.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-white/75 font-mono-tabular">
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
                className="font-sans font-bold text-white hover:underline cursor-pointer"
              >
                {album.artist.name}
              </span>
            )}
            {album.year && (
              <>
                <span>·</span>
                <span>{album.year}</span>
              </>
            )}
            <span>·</span>
            <span>{songs.length} lagu</span>
            {totalDuration > 0 && (
              <>
                <span>·</span>
                <span>{formatDetailedDuration(totalDuration)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons Bar */}
      <div className="flex items-center gap-3 px-1">
        <button
          onClick={handlePlayAll}
          disabled={songs.length === 0}
          className="flex items-center gap-2 px-7 min-h-[44px] bg-white hover:bg-white/90 disabled:opacity-40 text-[#070a12] font-bold rounded-full shadow-lg shadow-white/20 transition-all active:scale-95 text-sm"
        >
          <Play className="w-4 h-4 fill-current ml-0.5" /> Putar
        </button>

        <button
          onClick={handleShufflePlay}
          disabled={songs.length === 0}
          className="w-11 h-11 rounded-full ios-pill flex items-center justify-center text-white/80 hover:text-white transition-colors active:scale-95"
          title="Acak"
        >
          <Shuffle className="w-5 h-5" />
        </button>
      </div>

      {/* Track List */}
      <div className="ios-glass rounded-3xl p-2 sm:p-3">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-4 py-2.5 border-b border-white/10 text-xs font-semibold text-white/55 uppercase tracking-wider mb-1">
          <span className="w-6 text-center">#</span>
          <span>Judul</span>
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
