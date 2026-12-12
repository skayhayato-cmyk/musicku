import React from 'react';
import { useUIStore } from '../../store/uiStore';
import { useLibraryStore } from '../../store/libraryStore';
import { motion } from 'motion/react';
import {
  Home,
  Search,
  Library,
  Plus,
  Heart,
  Music4,
  Radio,
  ImagePlus,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { activePage, activeItem, navigate, setCreatePlaylistOpen } = useUIStore();
  const { customPlaylists, likedSongs } = useLibraryStore();

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'poster', label: 'Poster', icon: ImagePlus },
  ];

  return (
    <aside
      id="app-sidebar"
      className="hidden md:flex flex-col w-60 lg:w-64 ios-glass rounded-3xl h-full p-4 select-none shrink-0 relative z-10"
    >
      {/* Brand Logo */}
      <button
        type="button"
        onClick={() => navigate('home')}
        className="flex items-center px-2 py-2 mb-4 cursor-pointer group select-none text-left rounded-2xl hover:bg-white/[0.08] ios-btn-120"
        title="Beranda"
      >
        <img
          src="/logo-transparent.png"
          alt="nexamusic"
          referrerPolicy="no-referrer"
          className="h-9 w-auto max-w-[170px] object-contain drop-shadow-md group-hover:scale-[1.03] transition-transform duration-200"
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/logo.png';
          }}
        />
      </button>

      {/* Main Navigation */}
      <nav className="space-y-1.5 mb-5" aria-label="Primary">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id as any)}
              className={`relative z-10 w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-2xl text-sm font-semibold whitespace-nowrap ios-btn-120 ${
                isActive ? 'text-slate-950' : 'text-white/75 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-nav-pill"
                  transition={{ type: 'spring', stiffness: 500, damping: 36, mass: 0.7 }}
                  className="absolute inset-0 rounded-2xl ios-pill-active -z-10"
                />
              )}
              <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-slate-950' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Hairline divider */}
      <div className="h-px bg-white/10 mx-1 mb-4" />

      {/* Library & Playlists Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between px-2 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white/60 tracking-wide">
            <Radio className="w-3.5 h-3.5 text-sky-200" />
            <span>Playlists</span>
          </div>
          <button
            onClick={() => setCreatePlaylistOpen(true)}
            className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/80 hover:text-white active:scale-95"
            title="Buat playlist baru"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned: Liked Songs */}
        <button
          type="button"
          onClick={() => navigate('liked')}
          className={`w-full flex items-center gap-3 p-2 rounded-2xl cursor-pointer transition-all group mb-1.5 text-left ${
            activePage === 'liked'
              ? 'bg-white/16 border border-white/20 shadow-sm'
              : 'hover:bg-white/[0.07] border border-transparent'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-300/30 via-indigo-400/20 to-white/10 border border-white/25 flex items-center justify-center text-white shadow-inner shrink-0">
            <Heart className="w-4 h-4 fill-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">Lagu Disukai</p>
            <p className="text-xs text-white/55 truncate tabular-nums">
              {likedSongs.length} lagu
            </p>
          </div>
        </button>

        {/* User Playlists List (Scrollable) */}
        <div className="flex-1 overflow-y-auto space-y-1 pr-1 mt-1">
          {customPlaylists.map((playlist, idx) => {
            const isSelected = activePage === 'playlist' && activeItem?.id === playlist.playlistId;
            const thumb = playlist.videos?.[0]?.thumbnails?.[0]?.url;
            return (
              <button
                type="button"
                key={`sidebar-pl-${playlist.playlistId || 'pl'}-${idx}`}
                onClick={() =>
                  navigate('playlist', {
                    type: 'playlist',
                    id: playlist.playlistId,
                    name: playlist.name,
                  })
                }
                className={`w-full flex items-center gap-2.5 px-2 py-2 rounded-xl cursor-pointer transition-colors group text-left border ${
                  isSelected
                    ? 'bg-white/15 border-white/20'
                    : 'hover:bg-white/[0.07] border-transparent'
                }`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={playlist.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/15"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/10 flex items-center justify-center shrink-0">
                    <Music4 className="w-4 h-4 text-white/60 group-hover:text-white transition-colors" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold truncate transition-colors ${isSelected ? 'text-sky-200' : 'text-white/85 group-hover:text-white'}`}>
                    {playlist.name}
                  </p>
                  <p className="text-[11px] text-white/45 truncate tabular-nums">
                    Playlist · {playlist.videos?.length || 0} lagu
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
