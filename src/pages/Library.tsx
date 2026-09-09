import React, { useState } from 'react';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useUIStore } from '../store/uiStore';
import { SongRow } from '../components/cards/SongRow';
import { PlaylistCard } from '../components/cards/PlaylistCard';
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
    { id: 'liked', label: 'Liked Songs', count: likedSongs.length, icon: Heart },
    { id: 'playlists', label: 'Playlists', count: customPlaylists.length, icon: ListMusic },
    { id: 'history', label: 'Recently Played', count: history.length, icon: History },
  ];

  return (
    <div className="space-y-8 pb-16">
      {/* Header Tabs */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-2 sm:gap-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            const isActive = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-black font-bold shadow-md'
                    : 'bg-white/5 hover:bg-white/10 text-white/80'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive && t.id === 'liked' ? 'text-red-500 fill-red-500' : ''}`} />
                <span>{t.label}</span>
                <span className={`text-xs px-1.5 py-0.2 rounded-full ${isActive ? 'bg-black/10' : 'bg-white/10'}`}>
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {tab === 'playlists' && (
          <button
            onClick={() => setCreatePlaylistOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-zinc-200 text-black font-bold text-xs rounded-full transition-all hover:scale-105 shadow-md shadow-white/10"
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
            className="flex items-center gap-1.5 text-xs text-[#b3b3b3] hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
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
              {/* Liked Songs Hero Banner */}
              <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 p-6 sm:p-8 bg-gradient-to-br from-zinc-700 via-zinc-900 to-black rounded-2xl shadow-xl border border-white/10">
                <div className="w-40 h-40 sm:w-48 sm:h-48 rounded-xl bg-gradient-to-br from-zinc-600 via-zinc-800 to-black flex items-center justify-center text-white shadow-2xl shrink-0 border border-white/20">
                  <Heart className="w-20 h-20 fill-white text-white drop-shadow-md" />
                </div>
                <div className="flex-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                    Daftar Putar
                  </span>
                  <h1 className="text-3xl sm:text-5xl font-black text-white mt-1 mb-3">
                    Lagu Disukai
                  </h1>
                  <p className="text-sm text-white/80 mb-4">
                    Koleksi lagu favorit pribadi Anda • {likedSongs.length} lagu
                  </p>
                  <button
                    onClick={handlePlayAllLiked}
                    className="flex items-center gap-2 px-6 py-3 bg-white hover:bg-zinc-200 text-black font-bold rounded-full shadow-lg shadow-white/20 transition-transform hover:scale-105 active:scale-95"
                  >
                    <Play className="w-5 h-5 fill-current ml-0.5" /> Putar Semua
                  </button>
                </div>
              </div>

              {/* Track list */}
              <div className="bg-[#181818]/60 p-2 rounded-xl border border-white/5">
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
            <div className="text-center py-20 bg-[#181818]/40 rounded-2xl border border-white/5 p-8">
              <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4 text-[#b3b3b3]">
                <Heart className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Lagu yang disukai akan muncul di sini</h3>
              <p className="text-sm text-[#b3b3b3] max-w-sm mx-auto mb-6">
                Simpan lagu dengan menekan ikon hati di mana pun saat mendengarkan musik.
              </p>
              <button
                onClick={() => navigate('search')}
                className="px-6 py-2.5 bg-white text-black font-semibold rounded-full hover:scale-105 transition-transform text-sm shadow-md shadow-white/10"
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
                      if (confirm(`Hapus playlist "${playlist.name}"?`)) {
                        deletePlaylist(playlist.playlistId);
                        addToast('Playlist dihapus', playlist.name, 'info');
                      }
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white/70 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Hapus playlist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-20 text-white/50">
              <ListMusic className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <h3 className="text-lg font-bold text-white">Belum ada playlist</h3>
              <p className="text-sm text-[#b3b3b3] mt-1 mb-4">
                Buat playlist pertama Anda untuk membuat koleksi musik sendiri.
              </p>
              <button
                onClick={() => setCreatePlaylistOpen(true)}
                className="px-5 py-2 bg-white hover:bg-zinc-200 text-black font-bold text-sm rounded-full shadow-md shadow-white/10"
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
            <div className="bg-[#181818]/60 p-2 rounded-xl border border-white/5">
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
            <div className="text-center py-20 text-white/50">
              <History className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <h3 className="text-lg font-bold text-white">No listening history</h3>
              <p className="text-sm text-[#b3b3b3] mt-1">
                Songs you stream will be recorded here automatically.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
