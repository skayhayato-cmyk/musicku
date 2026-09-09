import React from 'react';
import { Song } from '../../types';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail } from '../../lib/utils';
import { Play, Pause, Heart, Plus, MoreVertical } from 'lucide-react';

interface SongCardProps {
  song: Song;
  playlistContext?: Song[];
}

export const SongCard: React.FC<SongCardProps> = ({ song, playlistContext }) => {
  const { currentSong, isPlaying, playSong, togglePlay } = usePlayerStore();
  const { isLiked, toggleLike } = useLibraryStore();
  const { addToast, setSongToAddToPlaylist } = useUIStore();

  const isCurrent = currentSong?.videoId === song.videoId;
  const liked = isLiked(song.videoId);
  const coverUrl = getBestThumbnail(song.thumbnails);

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCurrent) {
      togglePlay();
    } else {
      playSong(song, playlistContext);
    }
  };

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nowLiked = toggleLike(song);
    addToast(
      nowLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs',
      song.name,
      'success'
    );
  };

  return (
    <div
      onClick={handlePlayClick}
      className="group relative ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 bg-[#242424] shadow-md">
        <img
          src={coverUrl}
          alt={song.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
          decoding="async"
        />

        {/* Floating Play Button */}
        <button
          onClick={handlePlayClick}
          className={`absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full bg-white hover:bg-zinc-200 text-black shadow-xl shadow-white/20 flex items-center justify-center transition-all duration-300 hover:scale-110 active:scale-95 ${
            isCurrent
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
          aria-label={isCurrent && isPlaying ? 'Pause' : 'Play'}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>

        {/* Like badge in top-right */}
        <button
          onClick={handleLikeClick}
          className={`absolute top-2 right-2 p-1.5 rounded-full bg-black/50 backdrop-blur-sm transition-opacity ${
            liked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          } hover:scale-110`}
        >
          <Heart
            className={`w-4 h-4 ${
              liked ? 'fill-white text-white' : 'text-white/80 hover:text-white'
            }`}
          />
        </button>
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3
            className={`font-semibold text-sm truncate leading-tight ${
              isCurrent ? 'text-white font-bold' : 'text-white group-hover:text-white'
            }`}
            title={song.name}
          >
            {song.name}
          </h3>
          <p className="text-xs text-[#b3b3b3] truncate mt-1 hover:underline">
            {song.artist?.name || 'Unknown Artist'}
          </p>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            setSongToAddToPlaylist(song);
          }}
          className="opacity-0 group-hover:opacity-100 text-[#b3b3b3] hover:text-white p-1 transition-opacity shrink-0"
          title="Add to playlist"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
