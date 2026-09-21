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

  // Mouse Handlers (Desktop)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
    const newTime = getTimeFromClientX(e.clientX);
    setDragTime(newTime);

    const onMouseMove = (moveEvent: MouseEvent) => {
      setDragTime(getTimeFromClientX(moveEvent.clientX));
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      setIsDragging(false);
      const finalTime = getTimeFromClientX(upEvent.clientX);
      seekTo(finalTime);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Touch Handlers (Mobile & Tablet)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!e.touches[0]) return;
    setIsDragging(true);
    const newTime = getTimeFromClientX(e.touches[0].clientX);
    setDragTime(newTime);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging || !e.touches[0]) return;
    setDragTime(getTimeFromClientX(e.touches[0].clientX));
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    seekTo(dragTime);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!barRef.current) return;
    const rect = barRef.current.getBoundingClientRect();
    const pos = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    setHoverPercent((pos / rect.width) * 100);
  };

  const handleMouseLeave = () => {
    setHoverPercent(null);
  };

  // If miniOnly (for floating mobile capsule)
  if (miniOnly) {
    return (
      <div
        ref={barRef}
        onClick={(e) => {
          const newTime = getTimeFromClientX(e.clientX);
          seekTo(newTime);
        }}
        className="w-full h-full cursor-pointer relative bg-white/10"
      >
        <div
          className="h-full bg-gradient-to-r from-white via-zinc-200 to-white transition-all duration-75"
          style={{ width: `${percent}%` }}
        />
      </div>
    );
  }

  if (timerPosition === 'bottom') {
    return (
      <div className="w-full flex flex-col select-none touch-none">
        <div
          ref={barRef}
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="group relative w-full h-5 flex items-center cursor-pointer py-1"
        >
          {/* Track background */}
          <div className="w-full h-1 bg-white/20 group-hover:h-1.5 group-active:h-1.5 rounded-full relative transition-all duration-150 overflow-hidden">
            {/* Progress fill */}
            <div
              className="h-full bg-white group-hover:bg-zinc-200 rounded-full transition-all duration-75 relative"
              style={{ width: `${percent}%` }}
            />

            {/* Hover highlight preview */}
            {hoverPercent !== null && (
              <div
                className="absolute top-0 bottom-0 left-0 bg-white/30 rounded-full pointer-events-none"
                style={{ width: `${hoverPercent}%` }}
              />
            )}
          </div>

          {/* Draggable thumb handle */}
          <div
            className={`absolute w-3.5 h-3.5 bg-white rounded-full shadow-[0_0_10px_rgba(255,255,255,0.8)] transition-transform -translate-x-1/2 pointer-events-none ${
              isDragging ? 'scale-125 opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
            style={{ left: `${percent}%` }}
          />
        </div>

        {showTimers && (
          <div className="flex items-center justify-between w-full text-[11px] font-mono text-white/60 -mt-0.5 px-0.5">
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
        <span className="text-[11px] font-mono text-white/50 w-10 text-right shrink-0">
          {formatTime(displayTime)}
        </span>
      )}

      <div
        ref={barRef}
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="group relative flex-1 h-6 flex items-center cursor-pointer py-1"
      >
        {/* Track background */}
        <div className="w-full h-1 bg-white/20 group-hover:h-1.5 group-active:h-1.5 rounded-full relative transition-all duration-150 overflow-hidden">
          {/* Progress fill */}
          <div
            className="h-full bg-white group-hover:bg-zinc-200 rounded-full transition-all duration-75 relative"
            style={{ width: `${percent}%` }}
          />

          {/* Hover highlight preview */}
          {hoverPercent !== null && (
            <div
              className="absolute top-0 bottom-0 left-0 bg-white/30 rounded-full pointer-events-none"
              style={{ width: `${hoverPercent}%` }}
            />
          )}
        </div>

        {/* Draggable thumb handle (visible on hover, dragging, or touch) */}
        <div
          className={`absolute w-3.5 h-3.5 bg-white rounded-full shadow-[0_0_12px_rgba(255,255,255,0.9)] transition-transform -translate-x-1/2 pointer-events-none ${
            isDragging ? 'scale-125 opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
          style={{ left: `${percent}%` }}
        />
      </div>

      {showTimers && (
        <span className="text-[11px] font-mono text-white/50 w-10 text-left shrink-0">
          {formatTime(duration)}
        </span>
      )}
    </div>
  );
};
