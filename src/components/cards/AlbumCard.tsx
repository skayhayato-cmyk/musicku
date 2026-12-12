import React from 'react';
import { Album } from '../../types';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail } from '../../lib/utils';
import { Disc, Play } from 'lucide-react';

interface AlbumCardProps {
  album: Album;
}

export const AlbumCard: React.FC<AlbumCardProps> = ({ album }) => {
  const { navigate } = useUIStore();
  const coverUrl = getBestThumbnail(album.thumbnails);

  const handleClick = () => {
    navigate('album', { type: 'album', id: album.albumId, name: album.name });
  };

  return (
    <div
      onClick={handleClick}
      className="group ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 bg-white/[0.06] shadow-md border border-white/10">
        <img
          src={coverUrl}
          alt={album.name}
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
          className="absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full ios-pill-active flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 hover:scale-110 active:scale-95"
          aria-label="Play Album"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>

      <h3 className="font-semibold text-sm text-white truncate leading-tight" title={album.name}>
        {album.name}
      </h3>
      <div className="flex items-center gap-1.5 mt-1 text-xs text-white/60">
        <Disc className="w-3.5 h-3.5 shrink-0 text-white/50" />
        <span className="truncate">{album.artist?.name || 'Album'}</span>
        {album.year && <span className="shrink-0 tabular-nums">· {album.year}</span>}
      </div>
    </div>
  );
};
