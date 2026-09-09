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
      className="group bg-[#181818] hover:bg-[#282828] p-3.5 rounded-xl transition-all duration-300 hover:shadow-2xl cursor-pointer flex flex-col border border-white/[0.04] hover:border-white/10"
    >
      <div className="relative w-full aspect-square rounded-lg overflow-hidden mb-3 bg-[#242424] shadow-md">
        <img
          src={coverUrl}
          alt={album.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        <button
          onClick={(e) => {
            e.stopPropagation();
            handleClick();
          }}
          className="absolute bottom-2.5 right-2.5 w-11 h-11 rounded-full bg-white hover:bg-zinc-200 text-black shadow-xl shadow-white/20 flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 hover:scale-110 active:scale-95"
          aria-label="Play Album"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>

      <h3 className="font-semibold text-sm text-white truncate leading-tight group-hover:text-white" title={album.name}>
        {album.name}
      </h3>
      <div className="flex items-center gap-1.5 mt-1 text-xs text-[#b3b3b3]">
        <Disc className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{album.artist?.name || 'Album'}</span>
        {album.year && <span>• {album.year}</span>}
      </div>
    </div>
  );
};
