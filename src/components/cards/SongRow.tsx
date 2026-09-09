import React, { useState } from 'react';
import { Song } from '../../types';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { formatTime, getBestThumbnail } from '../../lib/utils';
import { Play, Pause, Heart, MoreHorizontal, ListPlus, FolderPlus, Share2 } from 'lucide-react';

interface SongRowProps {
  song: Song;
  index: number;
  playlistContext?: Song[];
  showAlbum?: boolean;
}

export const SongRow: React.FC<SongRowProps> = ({
  song,
  index,
  playlistContext,
  showAlbum = true,
}) => {
  const { currentSong, isPlaying, playSong, togglePlay, addToQueue } = usePlayerStore();
  const { isLiked, toggleLike } = useLibraryStore();
  const { addToast, setSongToAddToPlaylist } = useUIStore();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const isCurrent = currentSong?.videoId === song.videoId;
  const liked = isLiked(song.videoId);
  const coverUrl = getBestThumbnail(song.thumbnails);

  const handleRowClick = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      playSong(song, playlistContext);
    }
  };

  const handleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nowLiked = toggleLike(song);
    addToast(
      nowLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs',
      song.name,
      'success'
    );
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMenuOpen(false);
    const link = `${window.location.origin}/#song-${song.videoId}`;
    navigator.clipboard?.writeText(link);
    addToast('Link copied', 'Track link copied to clipboard', 'info');
  };

  return (
    <div
      onClick={handleRowClick}
      className={`group relative flex items-center gap-3.5 px-3 py-2.5 rounded-xl hover:bg-white/[0.08] transition-colors cursor-pointer text-sm select-none ${
        isCurrent ? 'bg-white/[0.08] text-white shadow-[0_0_15px_rgba(255,255,255,0.06)]' : 'text-white/70'
      }`}
    >
      {/* Index or Play / Soundwave */}
      <div className="w-6 flex items-center justify-center shrink-0">
        <span className={`text-xs font-mono group-hover:hidden ${isCurrent ? 'hidden' : 'block'}`}>
          {index + 1}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleRowClick();
          }}
          className={`group-hover:flex items-center justify-center text-white ${
            isCurrent ? 'flex text-white' : 'hidden'
          }`}
        >
          {isCurrent && isPlaying ? (
            <div className="flex items-end gap-0.5 h-3.5 w-3.5">
              <span className="w-1 bg-white h-full animate-equalizer-1 rounded-full" />
              <span className="w-1 bg-white h-2/3 animate-equalizer-2 rounded-full" />
              <span className="w-1 bg-white h-4/5 animate-equalizer-3 rounded-full" />
            </div>
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>
      </div>

      {/* Thumbnail + Title + Artist */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <img
          src={coverUrl}
          alt={song.name}
          className="w-10 h-10 rounded-lg object-cover shrink-0 bg-[#1e2230]"
          loading="lazy"
        />
        <div className="min-w-0 flex-1">
          <p
            className={`font-medium truncate ${
              isCurrent ? 'text-white font-bold' : 'text-white'
            }`}
          >
            {song.name}
          </p>
          <p className="text-xs text-white/50 truncate mt-0.5 group-hover:text-white/80">
            {song.artist?.name || 'Unknown Artist'}
          </p>
        </div>
      </div>

      {/* Album (hidden on smaller screens) */}
      {showAlbum && (
        <div className="hidden md:block w-1/4 truncate text-xs text-white/50 group-hover:text-white/80">
          {song.album?.name || '-'}
        </div>
      )}

      {/* Like Button */}
      <button
        onClick={handleLike}
        className={`p-1 transition-colors ${
          liked
            ? 'text-white'
            : 'text-transparent group-hover:text-white/40 hover:!text-white'
        }`}
        title={liked ? 'Unlike' : 'Like'}
      >
        <Heart className={`w-4 h-4 ${liked ? 'fill-white' : ''}`} />
      </button>

      {/* Duration */}
      <div className="w-12 text-right text-xs font-mono text-[#b3b3b3] shrink-0">
        {formatTime(song.duration || 0)}
      </div>

      {/* More Options Menu */}
      <div className="relative shrink-0">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsMenuOpen(!isMenuOpen);
          }}
          className="p-1 text-transparent group-hover:text-[#b3b3b3] hover:!text-white rounded transition-colors"
          title="More options"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-1 w-48 bg-[#282828] border border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs text-white backdrop-blur-md"
          >
            <button
              onClick={() => {
                addToQueue(song);
                addToast('Added to queue', song.name, 'info');
                setIsMenuOpen(false);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/10 text-left transition-colors"
            >
              <ListPlus className="w-4 h-4 text-[#b3b3b3]" />
              Add to queue
            </button>
            <button
              onClick={() => {
                setSongToAddToPlaylist(song);
                setIsMenuOpen(false);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/10 text-left transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-[#b3b3b3]" />
              Add to playlist
            </button>
            <button
              onClick={handleShare}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-white/10 text-left transition-colors"
            >
              <Share2 className="w-4 h-4 text-[#b3b3b3]" />
              Share track
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
