import React from 'react';
import { Playlist } from '../../types';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail } from '../../lib/utils';
import { ListMusic, Play } from 'lucide-react';

interface PlaylistCardProps {
  playlist: Playlist;
}

export const PlaylistCard: React.FC<PlaylistCardProps> = ({ playlist }) => {
  const { navigate } = useUIStore();
  const coverUrl = getBestThumbnail(playlist.thumbnails);
  const resolvedId = playlist.playlistId || (playlist as any).browseId || '';

  const handleClick = () => {
    if (!resolvedId) return;
    navigate('playlist', { type: 'playlist', id: resolvedId, name: playlist.name });
  };

  const trackCount =
    typeof playlist.videoCount === 'number' && playlist.videoCount > 0
      ? playlist.videoCount
      : Array.isArray(playlist.videos) && playlist.videos.length > 0
      ? playlist.videos.length
      : 0;

  const subtitle = playlist.description?.trim()
    ? playlist.description.trim()
    : playlist.isCustom
    ? `${trackCount} lagu`
    : playlist.artist?.name?.trim()
    ? `Oleh ${playlist.artist.name.trim()}`
    : trackCount > 0
    ? `${trackCount} lagu`
    : 'Playlist';

  return (
    <div
      onClick={handleClick}
      className="group ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 bg-white/[0.06] shadow-md border border-white/10">
        <img
          src={coverUrl}
          alt={playlist.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
          decoding="async"
        />

        <button
          onClick={(e) => {
            e.stopPropagation();
            handleClick();
          }}
          className="absolute bottom-2.5 right-2.5 w-10 h-10 sm:w-11 sm:h-11 rounded-full ios-pill-active flex items-center justify-center opacity-90 sm:opacity-0 sm:translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 hover:scale-110 active:scale-95"
          aria-label="Putar Playlist"
        >
          <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current ml-0.5" />
        </button>
      </div>

      <h3 className="font-display font-bold text-sm text-white truncate leading-tight tracking-tight" title={playlist.name}>
        {playlist.name}
      </h3>
      <div className="flex items-center gap-1.5 mt-1 text-xs text-white/60">
        <ListMusic className="w-3.5 h-3.5 shrink-0 text-white/50" />
        <span className="truncate">{subtitle}</span>
      </div>
    </div>
  );
};
