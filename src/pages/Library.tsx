import React, { useState } from 'react';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useUIStore } from '../store/uiStore';
import { SongRow } from '../components/cards/SongRow';
import { PlaylistCard } from '../components/cards/PlaylistCard';
import { motion } from 'motion/react';
import { Heart, Plus, History, ListMusic, Play, Trash2 } from 'lucide-react';

export const Library: React.FC = () => {
  const [tab, setTab] = useState<'liked' | 'playlists' | 'history'>('liked');
  const { likedSongs, customPlaylists, history, clearHistory, deletePlaylist } = useLibraryStore();
  const { playSong } = usePlayerStore();
  const { setCreatePlaylistOpen, navigate, addToast } = useUIStore();

  const handlePlayAllLiked = () => {
    if (likedSongs.length > 0) {
      playSong(likedSongs[0], likedSongs);
    }
  };

  const tabs = [
    { id: 'liked', label: 'Lagu Disukai', count: likedSongs.length, icon: Heart },
    { id: 'playlists', label: 'Playlist', count: customPlaylists.length, icon: ListMusic },
    { id: 'history', label: 'Riwayat', count: history.length, icon: History },
  ];

  return (
    <div className="space-y-8 pb-24 md:pb-14">
      {/* Header Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center p-1 ios-glass rounded-full gap-0.5 overflow-x-auto scrollbar-none">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as any)}
                className={`relative z-10 flex items-center gap-2 px-4 min-h-[38px] rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap ios-btn-120 ${
                  isActive ? 'text-slate-950 font-bold' : 'text-white/75 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="library-tab-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.65 }}
                    className="absolute inset-0 rounded-full ios-pill-active -z-10"
                  />
                )}
                <Icon className={`w-4 h-4 ${isActive && t.id === 'liked' ? 'text-rose-500 fill-rose-500' : ''}`} />
                <span>{t.label}</span>
                <span className="font-mono-tabular text-[11px] opacity-75">
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {tab === 'playlists' && (
          <button
            onClick={() => setCreatePlaylistOpen(true)}
            className="flex items-center gap-1.5 px-4 min-h-[40px] bg-white hover:bg-white/90 text-[#070a12] font-bold text-xs rounded-full transition-all active:scale-95 shadow-lg shadow-white/15"
          >
            <Plus className="w-4 h-4" /> Playlist Baru
          </button>
        )}

        {tab === 'history' && history.length > 0 && (
          <button
            onClick={() => {
              clearHistory();
              addToast('Riwayat diputar dihapus', undefined, 'info');
            }}
            className="flex items-center gap-1.5 text-xs text-white/70 hover:text-white px-3.5 min-h-[38px] rounded-full ios-pill transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Hapus Riwayat
          </button>
        )}
      </div>

      {/* Tab 1: Liked Songs */}
      {tab === 'liked' && (
        <div className="space-y-6">
          {likedSongs.length > 0 ? (
            <>
              <div className="ios-glass flex flex-col sm:flex-row items-start sm:items-end gap-6 p-6 sm:p-8 rounded-3xl relative overflow-hidden">
                <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl bg-gradient-to-br from-sky-400/35 via-indigo-500/30 to-white/10 flex items-center justify-center text-white shadow-2xl shrink-0 border border-white/20">
                  <Heart className="w-16 h-16 fill-white text-white drop-shadow-md" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-sky-200/80">
                    Koleksi Pribadi
                  </span>
                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white mt-1 mb-2.5 tracking-tight">
                    Lagu Disukai
                  </h1>
                  <p className="text-sm text-white/75 mb-5 font-mono-tabular">
                    Favorit pribadi Anda · {likedSongs.length} lagu
                  </p>
                  <button
                    onClick={handlePlayAllLiked}
                    className="flex items-center gap-2 px-6 min-h-[44px] bg-white hover:bg-white/90 text-[#070a12] font-bold rounded-full shadow-lg shadow-white/20 transition-transform active:scale-95 text-sm"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" /> Putar Semua
                  </button>
                </div>
              </div>

              <div className="ios-glass p-2 rounded-3xl space-y-1">
                {likedSongs.map((song, i) => (
                  <SongRow
                    key={`liked-${song.videoId || 'song'}-${i}`}
                    song={song}
                    index={i}
                    playlistContext={likedSongs}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="ios-glass text-center py-20 rounded-3xl p-8">
              <div className="w-16 h-16 rounded-full bg-white/10 border border-white/15 flex items-center justify-center mx-auto mb-4 text-white/70">
                <Heart className="w-8 h-8" />
              </div>
              <h3 className="font-display text-xl font-bold text-white mb-2">
                Lagu yang disukai akan muncul di sini
              </h3>
              <p className="text-sm text-white/60 max-w-sm mx-auto mb-6">
                Simpan lagu dengan menekan ikon hati di mana pun saat mendengarkan musik.
              </p>
              <button
                onClick={() => navigate('search')}
                className="px-6 min-h-[42px] bg-white text-[#070a12] font-semibold rounded-full active:scale-95 transition-transform text-sm shadow-md shadow-white/10"
              >
                Cari Lagu Favorit
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Playlists */}
      {tab === 'playlists' && (
        <div>
          {customPlaylists.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {customPlaylists.map((playlist, i) => (
                <div key={`custom-playlist-${playlist.playlistId || 'pl'}-${i}`} className="relative group">
                  <PlaylistCard playlist={playlist} />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deletePlaylist(playlist.playlistId);
                      addToast('Playlist dihapus', playlist.name, 'info');
                    }}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full ios-pill text-white/80 hover:text-rose-300 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center"
                    title="Hapus playlist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="ios-glass rounded-3xl text-center py-20 text-white/60">
              <ListMusic className="w-12 h-12 mx-auto mb-3 opacity-45" />
              <h3 className="font-display text-lg font-bold text-white">Belum ada playlist</h3>
              <p className="text-sm text-white/60 mt-1 mb-5">
                Buat playlist pertama Anda untuk menyusun koleksi musik sendiri.
              </p>
              <button
                onClick={() => setCreatePlaylistOpen(true)}
                className="px-6 min-h-[42px] bg-white hover:bg-white/90 text-[#070a12] font-bold text-sm rounded-full shadow-md shadow-white/10 active:scale-95 transition-transform"
              >
                Buat Playlist
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Recently Played */}
      {tab === 'history' && (
        <div>
          {history.length > 0 ? (
            <div className="ios-glass p-2 rounded-3xl space-y-1">
              {history.map((song, i) => (
                <SongRow
                  key={`hist-${song.videoId}-${i}`}
                  song={song}
                  index={i}
                  playlistContext={history}
                />
              ))}
            </div>
          ) : (
            <div className="ios-glass rounded-3xl text-center py-20 text-white/60">
              <History className="w-12 h-12 mx-auto mb-3 opacity-45" />
              <h3 className="font-display text-lg font-bold text-white">Belum ada riwayat putar</h3>
              <p className="text-sm text-white/60 mt-1">
                Lagu yang Anda dengarkan akan tercatat otomatis di sini.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
