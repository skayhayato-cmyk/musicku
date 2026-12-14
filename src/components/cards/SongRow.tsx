import React, { useState, useEffect, useRef } from 'react';
import { Song } from '../../types';
import { usePlayerStore } from '../../store/playerStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useUIStore } from '../../store/uiStore';
import { formatTime, getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
import { Play, Heart, MoreHorizontal, ListPlus, FolderPlus, Share2, Trash2 } from 'lucide-react';

interface SongRowProps {
  song: Song;
  index: number;
  playlistContext?: Song[];
  showAlbum?: boolean;
  onRemoveFromPlaylist?: (videoId: string) => void;
}

export const SongRow: React.FC<SongRowProps> = ({
  song,
  index,
  playlistContext,
  showAlbum = true,
  onRemoveFromPlaylist,
}) => {
  const { currentSong, isPlaying, playSong, togglePlay, addToQueue } = usePlayerStore();
  const { isLiked, toggleLike } = useLibraryStore();
  const { addToast, setSongToAddToPlaylist } = useUIStore();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isMenuOpen]);

  const isCurrent = currentSong?.videoId === song.videoId;
  const liked = isLiked(song.videoId);
  const coverUrl = getBestThumbnail(song.thumbnails, undefined, 160);
  const meta = getSongDisplayMeta(song);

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
      nowLiked ? 'Ditambahkan ke Lagu Disukai' : 'Dihapus dari Lagu Disukai',
      meta.title,
      'success'
    );
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMenuOpen(false);
    const link = `${window.location.origin}/#song-${song.videoId}`;
    navigator.clipboard?.writeText(link);
    addToast('Tautan disalin', 'Tautan lagu disalin ke papan klip', 'info');
  };

  return (
    <div
      onClick={handleRowClick}
      className={`group relative flex items-center gap-3 sm:gap-3.5 px-3 py-2.5 rounded-2xl hover:bg-white/[0.09] transition-colors cursor-pointer text-sm select-none ${
        isCurrent
          ? 'bg-white/[0.12] text-white border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
          : 'text-white/75 border border-transparent'
      }`}
    >
      {/* Index or Play / Equalizer */}
      <div className="w-6 flex items-center justify-center shrink-0">
        <span className={`text-xs font-mono-tabular text-white/45 group-hover:hidden ${isCurrent ? 'hidden' : 'block'}`}>
          {index + 1}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleRowClick();
          }}
          className={`group-hover:flex items-center justify-center text-white ${
            isCurrent ? 'flex text-sky-200' : 'hidden'
          }`}
          aria-label="Putar lagu"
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
          alt={meta.title}
          referrerPolicy="no-referrer"
          className="w-10 h-10 rounded-xl object-cover shrink-0 bg-white/10 border border-white/10"
          loading="lazy"
        />
        <div className="min-w-0 flex-1">
          <p
            className={`font-display font-bold text-sm tracking-tight truncate ${
              isCurrent ? 'text-sky-200' : 'text-white'
            }`}
            title={meta.title}
          >
            {meta.title}
          </p>
          <p className="text-xs font-medium text-white/70 truncate mt-0.5 group-hover:text-white/85" title={meta.artist}>
            {meta.artist}
          </p>
        </div>
      </div>

      {/* Album */}
      {showAlbum && (
        <div className="hidden md:block w-1/4 truncate text-xs text-white/55 group-hover:text-white/75">
          {meta.album || '—'}
        </div>
      )}

      {/* Like Button */}
      <button
        onClick={handleLike}
        className={`p-1.5 rounded-full transition-colors ${
          liked
            ? 'text-white'
            : 'text-white/35 md:text-transparent group-hover:text-white/50 hover:!text-white'
        }`}
        title={liked ? 'Hapus suka' : 'Suka'}
      >
        <Heart className={`w-4 h-4 ${liked ? 'fill-white' : ''}`} />
      </button>

      {/* Duration */}
      <div className="w-11 sm:w-12 text-right text-xs font-mono-tabular text-white/55 shrink-0">
        {formatTime(song.duration || 0)}
      </div>

      {/* More Options Menu */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsMenuOpen(!isMenuOpen);
          }}
          className="p-1.5 text-white/55 md:text-white/35 group-hover:text-white/75 hover:!text-white rounded-full hover:bg-white/10 transition-colors"
          title="Opsi lainnya"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-1 w-52 ios-glass-sheet rounded-2xl py-1.5 z-40 text-xs text-white"
          >
            <button
              onClick={() => {
                addToQueue(song);
                addToast('Ditambahkan ke antrean', meta.title, 'info');
                setIsMenuOpen(false);
              }}
              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
            >
              <ListPlus className="w-4 h-4 text-white/70" />
              <span>Tambahkan ke antrean</span>
            </button>
            <button
              onClick={() => {
                setSongToAddToPlaylist(song);
                setIsMenuOpen(false);
              }}
              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-white/70" />
              <span>Tambahkan ke playlist</span>
            </button>
            {onRemoveFromPlaylist && (
              <button
                onClick={() => {
                  onRemoveFromPlaylist(song.videoId);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left text-rose-200 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus dari playlist</span>
              </button>
            )}
            <button
              onClick={handleShare}
              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-white/10 text-left transition-colors"
            >
              <Share2 className="w-4 h-4 text-white/70" />
              <span>Bagikan lagu</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
