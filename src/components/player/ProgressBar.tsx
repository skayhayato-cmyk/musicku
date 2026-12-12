import React, { useRef, useState, useCallback } from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { formatTime } from '../../lib/utils';

interface ProgressBarProps {
  showTimers?: boolean;
  miniOnly?: boolean;
  timerPosition?: 'inline' | 'bottom';
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  showTimers = true,
  miniOnly = false,
  timerPosition = 'inline',
}) => {
  const { currentTime, duration, seekTo } = usePlayerStore();
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTime, setDragTime] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);

  const displayTime = isDragging ? dragTime : currentTime;
  const effectiveDuration = duration > 0 ? duration : 1;
  const percent = Math.min(100, Math.max(0, (displayTime / effectiveDuration) * 100));

  const getTimeFromClientX = useCallback(
    (clientX: number) => {
      if (!barRef.current) return 0;
      const rect = barRef.current.getBoundingClientRect();
      const pos = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const pct = pos / rect.width;
      return pct * effectiveDuration;
    },
    [effectiveDuration]
  );

  // Unified 120Hz Pointer Capture Handlers (Mouse, Touch, Apple Pencil / Trackpad)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsDragging(true);
    setDragTime(getTimeFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!barRef.current) return;
    if (isDragging) {
      setDragTime(getTimeFromClientX(e.clientX));
    } else {
      const rect = barRef.current.getBoundingClientRect();
      const pos = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      setHoverPercent((pos / rect.width) * 100);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const finalTime = getTimeFromClientX(e.clientX);
    setIsDragging(false);
    seekTo(finalTime);
  };

  const handlePointerCancel = () => {
    if (isDragging) {
      setIsDragging(false);
    }
  };

  const handlePointerLeave = () => {
    if (!isDragging) {
      setHoverPercent(null);
    }
  };

  if (miniOnly) {
    return (
      <div
        ref={barRef}
        onClick={(e) => {
          const newTime = getTimeFromClientX(e.clientX);
          seekTo(newTime);
        }}
        className="w-full h-full cursor-pointer relative bg-white/15"
      >
        <div
          className="h-full bg-gradient-to-r from-sky-100 via-white to-white transition-[width] duration-150 ease-linear"
          style={{ width: `${percent}%` }}
        />
      </div>
    );
  }

  const trackAndThumb = (
    <div
      ref={barRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      className="group relative flex-1 w-full h-7 flex items-center cursor-pointer touch-none select-none"
    >
      {/* Clear Liquid Glass Track */}
      <div
        className={`w-full rounded-full relative overflow-hidden bg-white/18 border border-white/22 shadow-[inset_0_1px_1px_rgba(0,0,0,0.25)] transition-[height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDragging ? 'h-2.5' : 'h-1.5 group-hover:h-2'
        }`}
      >
        {/* Instant 120Hz Fill when dragging, smooth linear interpolation during playback */}
        <div
          className={`h-full rounded-full bg-gradient-to-r from-sky-100 via-white to-white shadow-[0_0_12px_rgba(255,255,255,0.45)] ${
            isDragging ? 'transition-none' : 'transition-[width] duration-100 ease-linear'
          }`}
          style={{ width: `${percent}%` }}
        />

        {hoverPercent !== null && !isDragging && (
          <div
            className="absolute top-0 bottom-0 left-0 bg-white/25 rounded-full pointer-events-none"
            style={{ width: `${hoverPercent}%` }}
          />
        )}
      </div>

      {/* Refractive Crystal Thumb Pill */}
      <div
        className={`absolute w-4 h-4 rounded-full bg-white/95 border border-white shadow-[0_0_14px_rgba(255,255,255,0.9),inset_0_1px_0_#fff] -translate-x-1/2 pointer-events-none transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDragging
            ? 'scale-125 opacity-100'
            : 'scale-75 opacity-0 group-hover:scale-100 group-hover:opacity-100'
        }`}
        style={{ left: `${percent}%` }}
      />
    </div>
  );

  if (timerPosition === 'bottom') {
    return (
      <div className="w-full flex flex-col select-none touch-none">
        {trackAndThumb}
        {showTimers && (
          <div className="flex items-center justify-between w-full text-[11px] font-mono-tabular text-white/65 -mt-0.5 px-0.5">
            <span>{formatTime(displayTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 w-full select-none touch-none">
      {showTimers && (
        <span className="text-[11px] font-mono-tabular text-white/60 w-10 text-right shrink-0">
          {formatTime(displayTime)}
        </span>
      )}
      {trackAndThumb}
      {showTimers && (
        <span className="text-[11px] font-mono-tabular text-white/60 w-10 text-left shrink-0">
          {formatTime(duration)}
        </span>
      )}
    </div>
  );
};
