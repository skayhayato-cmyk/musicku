import React, { useRef, useState, useCallback } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { Volume2, Volume1, VolumeX } from 'lucide-react';

export const VolumeControl: React.FC = () => {
  const { volume, isMuted, setVolume, toggleMute } = usePlayerStore();
  const [isDragging, setIsDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  const effectiveVolume = isMuted ? 0 : volume;

  const Icon =
    effectiveVolume === 0 || isMuted
      ? VolumeX
      : effectiveVolume < 50
      ? Volume1
      : Volume2;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const pos = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const pct = Math.round((pos / rect.width) * 100);
      setVolume(pct);
    },
    [setVolume]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    setIsDragging(false);
    updateFromClientX(e.clientX);
  };

  return (
    <div className="flex items-center gap-2 group select-none">
      <button
        onClick={toggleMute}
        className="ios-btn-120 text-white/75 hover:text-white p-1.5 rounded-full hover:bg-white/12"
        title={isMuted ? 'Unmute' : 'Mute'}
      >
        <Icon className="w-4 h-4" />
      </button>

      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setIsDragging(false)}
        className="w-20 md:w-24 h-6 flex items-center cursor-pointer touch-none relative"
        role="slider"
        aria-label="Volume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={effectiveVolume}
      >
        <div
          className={`w-full rounded-full overflow-hidden bg-white/18 border border-white/22 transition-[height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDragging ? 'h-2.5' : 'h-1.5 group-hover:h-2'
          }`}
        >
          <div
            className={`h-full rounded-full bg-gradient-to-r from-sky-100 to-white ${
              isDragging ? 'transition-none' : 'transition-[width] duration-100 ease-out'
            }`}
            style={{ width: `${effectiveVolume}%` }}
          />
        </div>

        <div
          className={`absolute w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.85)] -translate-x-1/2 pointer-events-none transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDragging ? 'scale-115 opacity-100' : 'scale-75 opacity-0 group-hover:scale-100 group-hover:opacity-100'
          }`}
          style={{ left: `${effectiveVolume}%` }}
        />
      </div>
    </div>
  );
};
