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
  const coverUrl = getBestThumbnail(artist.thumbnails);

  const handleClick = () => {
    navigate('artist', { type: 'artist', id: artist.artistId, name: artist.name });
  };

  return (
    <div
      onClick={handleClick}
      className="group ios-glass-card p-3 rounded-2xl cursor-pointer flex flex-col items-center text-center active:scale-[0.98]"
    >
      <div className="relative w-full aspect-square rounded-full overflow-hidden mb-2.5 bg-white/[0.06] shadow-lg border border-white/15">
        <img
          src={coverUrl}
          alt={artist.name}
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
          className="absolute bottom-2 right-2 w-11 h-11 rounded-full ios-pill-active flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 hover:scale-110 active:scale-95"
          aria-label="View Artist"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>

      <h3 className="font-semibold text-sm text-white truncate w-full leading-tight" title={artist.name}>
        {artist.name}
      </h3>
      <p className="text-xs text-white/55 mt-1">Artis</p>
    </div>
  );
};
