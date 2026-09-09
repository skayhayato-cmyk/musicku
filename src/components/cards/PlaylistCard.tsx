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
  const coverUrl = getBestThumbnail(
    playlist.thumbnails,
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=400&q=80'
  );

  const handleClick = () => {
    navigate('playlist', { type: 'playlist', id: playlist.playlistId, name: playlist.name });
  };

  return (
    <div
      onClick={handleClick}
      className="group ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 bg-[#242424] shadow-md">
        <img
          src={coverUrl}
          alt={playlist.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
          decoding="async"
        />

        <button
          onClick={(e) => {
            e.stopPropagation();
            handleClick();
          }}
          className="absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full bg-white hover:bg-zinc-200 text-black shadow-xl shadow-white/20 flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 hover:scale-110 active:scale-95"
          aria-label="Play Playlist"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>

      <h3 className="font-semibold text-sm text-white truncate leading-tight group-hover:text-white" title={playlist.name}>
        {playlist.name}
      </h3>
      <div className="flex items-center gap-1.5 mt-1 text-xs text-[#b3b3b3]">
        <ListMusic className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">
          {playlist.description || (playlist.artist?.name ? `By ${playlist.artist.name}` : 'Playlist')}
        </span>
      </div>
    </div>
  );
};
