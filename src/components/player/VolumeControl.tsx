import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { Volume2, Volume1, VolumeX } from 'lucide-react';

export const VolumeControl: React.FC = () => {
  const { volume, isMuted, setVolume, toggleMute } = usePlayerStore();

  const effectiveVolume = isMuted ? 0 : volume;

  const Icon =
    effectiveVolume === 0 || isMuted
      ? VolumeX
      : effectiveVolume < 50
      ? Volume1
      : Volume2;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setVolume(Number(e.target.value));
  };

  return (
    <div className="flex items-center gap-2 group">
      <button
        onClick={toggleMute}
        className="text-[#b3b3b3] hover:text-white transition-colors p-1"
        title={isMuted ? 'Unmute' : 'Mute'}
      >
        <Icon className="w-4 h-4" />
      </button>

      <div className="w-20 md:w-24 relative flex items-center">
        <input
          type="range"
          min="0"
          max="100"
          value={effectiveVolume}
          onChange={handleChange}
          className="w-full h-1 bg-white/20 rounded-full appearance-none cursor-pointer accent-white hover:accent-zinc-200 transition-all"
        />
      </div>
    </div>
  );
};
