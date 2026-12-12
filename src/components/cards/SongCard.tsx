import React from 'react';
import { Song } from '../../types';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
import { Play, Pause, Heart, Plus } from 'lucide-react';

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
  const meta = getSongDisplayMeta(song);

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
      nowLiked ? 'Ditambahkan ke Lagu Disukai' : 'Dihapus dari Lagu Disukai',
      meta.title,
      'success'
    );
  };

  return (
    <div
      onClick={handlePlayClick}
      className="group relative ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 bg-white/[0.06] shadow-md border border-white/10">
        <img
          src={coverUrl}
          alt={meta.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
          decoding="async"
        />

        {/* Floating Liquid Play Button */}
        <button
          onClick={handlePlayClick}
          className={`absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full ios-pill-active flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 ${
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

        {/* Like button */}
        <button
          onClick={handleLikeClick}
          aria-label={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
          className={`absolute top-2 right-2 w-8 h-8 rounded-full ios-glass flex items-center justify-center transition-opacity ${
            liked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          } hover:scale-110`}
        >
          <Heart
            className={`w-4 h-4 ${
              liked ? 'fill-white text-white' : 'text-white/85 hover:text-white'
            }`}
          />
        </button>
      </div>

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3
            className={`font-display font-bold text-sm tracking-tight truncate leading-tight ${
              isCurrent ? 'text-sky-200' : 'text-white'
            }`}
            title={meta.title}
          >
            {meta.title}
          </h3>
          <p className="text-xs font-medium text-white/70 truncate mt-1" title={meta.artist}>
            {meta.artist}
          </p>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            setSongToAddToPlaylist(song);
          }}
          className="opacity-0 group-hover:opacity-100 text-white/60 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-all shrink-0"
          title="Tambahkan ke playlist"
          aria-label="Add to playlist"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
