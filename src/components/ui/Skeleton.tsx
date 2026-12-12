import React from 'react';

export const CardSkeleton: React.FC = () => {
  return (
    <div className="ios-glass p-3.5 rounded-3xl flex flex-col gap-3 animate-pulse">
      <div className="w-full aspect-square bg-white/10 rounded-2xl" />
      <div className="h-4 bg-white/10 rounded-full w-3/4 mt-1" />
      <div className="h-3 bg-white/10 rounded-full w-1/2" />
    </div>
  );
};

export const SongRowSkeleton: React.FC = () => {
  return (
    <div className="flex items-center gap-4 px-4 py-3 rounded-2xl animate-pulse">
      <div className="w-6 h-4 bg-white/10 rounded-full" />
      <div className="w-12 h-12 bg-white/10 rounded-xl shrink-0" />
      <div className="flex-1 flex flex-col gap-2">
        <div className="h-4 bg-white/10 rounded-full w-1/3" />
        <div className="h-3 bg-white/10 rounded-full w-1/5" />
      </div>
      <div className="h-3 bg-white/10 rounded-full w-16 hidden md:block" />
      <div className="h-3 bg-white/10 rounded-full w-10" />
    </div>
  );
};

export const HeroSkeleton: React.FC = () => {
  return (
    <div className="ios-glass flex flex-col sm:flex-row items-end gap-6 p-8 rounded-3xl animate-pulse">
      <div className="w-48 h-48 sm:w-56 sm:h-56 bg-white/10 rounded-2xl shrink-0 shadow-2xl" />
      <div className="flex-1 flex flex-col gap-4 w-full">
        <div className="h-4 bg-white/10 rounded-full w-20" />
        <div className="h-10 bg-white/10 rounded-full w-3/4" />
        <div className="h-4 bg-white/10 rounded-full w-1/2" />
      </div>
    </div>
  );
};
