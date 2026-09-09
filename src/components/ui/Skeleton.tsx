import React from 'react';

export const CardSkeleton: React.FC = () => {
  return (
    <div className="bg-[#181818] p-4 rounded-xl flex flex-col gap-3 animate-pulse border border-white/5">
      <div className="w-full aspect-square bg-[#282828] rounded-lg" />
      <div className="h-4 bg-[#282828] rounded w-3/4 mt-1" />
      <div className="h-3 bg-[#282828] rounded w-1/2" />
    </div>
  );
};

export const SongRowSkeleton: React.FC = () => {
  return (
    <div className="flex items-center gap-4 px-4 py-3 rounded-lg animate-pulse">
      <div className="w-6 h-4 bg-[#282828] rounded" />
      <div className="w-12 h-12 bg-[#282828] rounded shrink-0" />
      <div className="flex-1 flex flex-col gap-2">
        <div className="h-4 bg-[#282828] rounded w-1/3" />
        <div className="h-3 bg-[#282828] rounded w-1/5" />
      </div>
      <div className="h-3 bg-[#282828] rounded w-16 hidden md:block" />
      <div className="h-3 bg-[#282828] rounded w-10" />
    </div>
  );
};

export const HeroSkeleton: React.FC = () => {
  return (
    <div className="flex flex-col sm:flex-row items-end gap-6 p-8 bg-gradient-to-b from-[#282828] to-[#121212] rounded-2xl animate-pulse">
      <div className="w-48 h-48 sm:w-56 sm:h-56 bg-[#333333] rounded-xl shrink-0 shadow-2xl" />
      <div className="flex-1 flex flex-col gap-4 w-full">
        <div className="h-4 bg-[#333333] rounded w-20" />
        <div className="h-10 bg-[#333333] rounded w-3/4" />
        <div className="h-4 bg-[#333333] rounded w-1/2" />
      </div>
    </div>
  );
};
