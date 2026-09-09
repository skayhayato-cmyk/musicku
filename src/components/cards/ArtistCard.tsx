import React from 'react';
import { Artist } from '../../types';
import { useUIStore } from '../../store/uiStore';
import { getBestThumbnail } from '../../lib/utils';
import { Play } from 'lucide-react';

interface ArtistCardProps {
  artist: Artist;
}

export const ArtistCard: React.FC<ArtistCardProps> = ({ artist }) => {
  const { navigate } = useUIStore();
  const coverUrl = getBestThumbnail(
    artist.thumbnails,
    'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=400&q=80'
  );

  const handleClick = () => {
    navigate('artist', { type: 'artist', id: artist.artistId, name: artist.name });
  };

  return (
    <div
      onClick={handleClick}
      className="group ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col items-center text-center active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-full overflow-hidden mb-2.5 bg-[#242424] shadow-lg">
        <img
          src={coverUrl}
          alt={artist.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
          decoding="async"
        />

        <button
          onClick={(e) => {
            e.stopPropagation();
            handleClick();
          }}
          className="absolute bottom-2 right-2 w-11 h-11 rounded-full bg-white hover:bg-zinc-200 text-black shadow-xl shadow-white/20 flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 hover:scale-110 active:scale-95"
          aria-label="View Artist"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>

      <h3 className="font-semibold text-sm text-white truncate w-full leading-tight group-hover:text-white" title={artist.name}>
        {artist.name}
      </h3>
      <p className="text-xs text-[#b3b3b3] mt-1">Artist</p>
    </div>
  );
};
