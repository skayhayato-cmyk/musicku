import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { api } from '../lib/api';
import { Playlist, Song } from '../types';
import { getBestThumbnail, formatDetailedDuration } from '../lib/utils';
import { SongRow } from '../components/cards/SongRow';
import { HeroSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import { Play, Shuffle, Clock, Music4, Trash2 } from 'lucide-react';

export const PlaylistDetail: React.FC = () => {
  const { activeItem, addToast } = useUIStore();
  const { customPlaylists, deletePlaylist } = useLibraryStore();
  const { playSong, toggleShuffle } = usePlayerStore();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);

  const playlistId = activeItem?.id;

  useEffect(() => {
    if (!playlistId) return;

    // Check if it's a local custom playlist
    if (playlistId.startsWith('custom-')) {
      const found = customPlaylists.find((p) => p.playlistId === playlistId);
      if (found) {
        setPlaylist(found);
        setSongs(found.videos || []);
        setLoading(false);
      }
      return;
    }

    // Otherwise fetch from YTMusic API
    setLoading(true);
    api
      .getPlaylist(playlistId)
      .then((res) => {
        setPlaylist(res.playlist);
        setSongs(res.videos || []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Playlist load error:', err);
        setLoading(false);
      });
  }, [playlistId, customPlaylists]);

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

  if (!playlist) {
    return (
      <div className="text-center py-20 text-white/50">
        <Music4 className="w-12 h-12 mx-auto mb-3 opacity-40" />
        <h2 className="text-xl font-bold text-white">Playlist not found</h2>
      </div>
    );
  }

  const coverUrl = getBestThumbnail(playlist.thumbnails);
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
          <img src={coverUrl} alt={playlist.name} className="w-full h-full object-cover" />
        </div>

        <div className="flex-1 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-white/70">
            {playlist.isCustom ? 'Custom Playlist' : 'Playlist'}
          </span>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white mt-1 mb-3 leading-tight">
            {playlist.name}
          </h1>
          {playlist.description && (
            <p className="text-xs sm:text-sm text-white/70 line-clamp-2 mb-3">
              {playlist.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/60">
            {playlist.artist?.name && (
              <>
                <span className="font-semibold text-white">{playlist.artist.name}</span>
                <span>•</span>
              </>
            )}
            <span>{songs.length} tracks</span>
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

      {/* Track List Header & Tracks */}
      <div>
        <div className="grid grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1fr_1fr_auto] items-center gap-4 px-4 py-2 border-b border-white/10 text-xs font-semibold text-[#b3b3b3] uppercase tracking-wider mb-2">
          <span className="w-6 text-center">#</span>
          <span>Title</span>
          <span className="hidden md:block">Album</span>
          <span className="w-12 text-right">
            <Clock className="w-4 h-4 inline" />
          </span>
        </div>

        {songs.length > 0 ? (
          <div className="space-y-1">
            {songs.map((song, i) => (
              <SongRow
                key={`${song.videoId}-${i}`}
                song={song}
                index={i}
                playlistContext={songs}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 text-[#b3b3b3]">
            <p className="text-sm">This playlist is currently empty.</p>
            <p className="text-xs mt-1">Search for tracks and add them with "Add to Playlist".</p>
          </div>
        )}
      </div>
    </div>
  );
};
