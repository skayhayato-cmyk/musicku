import React from 'react';
import { useUIStore } from '../../store/uiStore';
import { useLibraryStore } from '../../store/libraryStore';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import {
  Home,
  Search,
  Library,
  Plus,
  Heart,
  Music4,
  Radio,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { activePage, navigate, setCreatePlaylistOpen } = useUIStore();
  const { customPlaylists, likedSongs } = useLibraryStore();

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Your Library', icon: Library },
  ];

  return (
    <aside
      id="app-sidebar"
      className="hidden md:flex flex-col w-60 lg:w-64 ios-glass border-r border-white/10 h-full p-4 select-none shrink-0"
    >
      {/* Brand Logo: nexamusic (Spotify-inspired) */}
      <div
        onClick={() => navigate('home')}
        className="flex items-center gap-3 px-3 py-3 mb-4 cursor-pointer group"
      >
        <div className="w-10 h-10 rounded-2xl bg-black border border-[#1db954]/40 flex items-center justify-center text-[#1db954] shadow-lg shadow-[#1db954]/15 group-hover:scale-105 transition-transform overflow-hidden p-1.5">
          <img src="/icon.svg" alt="nexamusic logo" className="w-full h-full object-contain" />
        </div>
        <div>
          <span className="font-black text-lg text-white tracking-tight flex items-center gap-1.5">
            nexamusic
          </span>
          <span className="text-[10px] text-[#1db954] font-bold tracking-wider uppercase block -mt-0.5">
            PWA Streaming
          </span>
        </div>
      </div>

      {/* Main Navigation links */}
      <div className="space-y-1 mb-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id as any)}
              className={`w-full flex items-center gap-4 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'bg-white/15 text-white font-bold border border-white/20 shadow-sm'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-white' : ''}`} />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* In-App PWA Install Action */}
      <div className="mb-4">
        <PWAInstallButton variant="sidebar" />
      </div>

      {/* Library & Playlists Section */}
      <div className="flex-1 flex flex-col min-h-0 bg-white/[0.03] rounded-2xl p-3 border border-white/10 shadow-inner">
        {/* Playlists Header */}
        <div className="flex items-center justify-between px-2 py-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#b3b3b3] uppercase tracking-wider">
            <Radio className="w-3.5 h-3.5 text-white" />
            <span>Playlists</span>
          </div>
          <button
            onClick={() => setCreatePlaylistOpen(true)}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#b3b3b3] hover:text-white transition-colors"
            title="Create playlist"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Pinned: Liked Songs */}
        <div
          onClick={() => navigate('liked')}
          className={`flex items-center gap-3 p-2 rounded-xl cursor-pointer transition-colors group mb-1.5 ${
            activePage === 'liked' ? 'bg-white/10' : 'hover:bg-white/5'
          }`}
        >
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-zinc-700 via-zinc-800 to-black border border-white/15 flex items-center justify-center text-white shadow shrink-0">
            <Heart className="w-5 h-5 fill-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">Liked Songs</p>
            <p className="text-xs text-[#b3b3b3] truncate">
              {likedSongs.length} {likedSongs.length === 1 ? 'song' : 'songs'}
            </p>
          </div>
        </div>

        {/* User Playlists List (Scrollable) */}
        <div className="flex-1 overflow-y-auto space-y-0.5 pr-1 mt-1">
          {customPlaylists.map((playlist, idx) => (
            <div
              key={`sidebar-pl-${playlist.playlistId || 'pl'}-${idx}`}
              onClick={() =>
                navigate('playlist', {
                  type: 'playlist',
                  id: playlist.playlistId,
                  name: playlist.name,
                })
              }
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-white/5 transition-colors group"
            >
              <div className="w-8 h-8 rounded bg-[#282828] flex items-center justify-center shrink-0">
                <Music4 className="w-4 h-4 text-[#b3b3b3] group-hover:text-white transition-colors" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#b3b3b3] group-hover:text-white truncate transition-colors">
                  {playlist.name}
                </p>
                <p className="text-[10px] text-[#777777] truncate">
                  Playlist • {playlist.videos?.length || 0} tracks
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
