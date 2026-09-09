import React, { useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import { useLibraryStore } from '../../store/libraryStore';
import { X, Plus, Music, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const CreatePlaylistModal: React.FC = () => {
  const { isCreatePlaylistOpen, setCreatePlaylistOpen, addToast, navigate } = useUIStore();
  const { createPlaylist } = useLibraryStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  if (!isCreatePlaylistOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const playlist = createPlaylist(name.trim(), description.trim());
    addToast('Playlist created', `"${playlist.name}" was added to your library.`, 'success');
    setName('');
    setDescription('');
    setCreatePlaylistOpen(false);
    navigate('playlist', { type: 'playlist', id: playlist.playlistId, name: playlist.name });
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.92, opacity: 0 }}
          className="bg-[#242424] border border-white/10 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative"
        >
          <button
            onClick={() => setCreatePlaylistOpen(false)}
            className="absolute top-4 right-4 text-[#b3b3b3] hover:text-white p-1 rounded-full hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center border border-white/15">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Buat Playlist Baru</h2>
              <p className="text-xs text-[#b3b3b3]">Susun lagu favorit ke dalam daftar putar pribadi</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#b3b3b3] uppercase tracking-wider mb-2">
                Nama Playlist
              </label>
              <input
                type="text"
                autoFocus
                placeholder="Contoh: Akustik Santai, Lagu Kerja"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#181818] border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:border-white transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#b3b3b3] uppercase tracking-wider mb-2">
                Deskripsi (Opsional)
              </label>
              <textarea
                rows={2}
                placeholder="Tuliskan deskripsi singkat playlist..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#181818] border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:border-white transition-colors resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCreatePlaylistOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#b3b3b3] hover:text-white transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="px-6 py-2.5 bg-white hover:bg-zinc-200 disabled:opacity-50 disabled:hover:bg-white text-black font-semibold text-sm rounded-full transition-all hover:scale-105 active:scale-95 shadow-md shadow-white/10"
              >
                Buat
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export const AddToPlaylistModal: React.FC = () => {
  const { songToAddToPlaylist, setSongToAddToPlaylist, addToast, setCreatePlaylistOpen } =
    useUIStore();
  const { customPlaylists, addSongToPlaylist } = useLibraryStore();

  if (!songToAddToPlaylist) return null;

  const handleSelect = (playlistId: string, playlistName: string) => {
    addSongToPlaylist(playlistId, songToAddToPlaylist);
    addToast('Added to playlist', `Saved to "${playlistName}"`, 'success');
    setSongToAddToPlaylist(null);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.92, opacity: 0 }}
          className="bg-[#242424] border border-white/10 rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative"
        >
          <button
            onClick={() => setSongToAddToPlaylist(null)}
            className="absolute top-4 right-4 text-[#b3b3b3] hover:text-white p-1 rounded-full hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <h2 className="text-xl font-bold mb-1">Add to Playlist</h2>
          <p className="text-xs text-[#b3b3b3] mb-4">
            Select a playlist for <span className="text-white font-medium">"{songToAddToPlaylist.name}"</span>
          </p>

          <div className="max-h-64 overflow-y-auto space-y-1 pr-1 mb-4">
            {customPlaylists.map((pl, idx) => {
              const alreadyContains = pl.videos?.some((v) => v.videoId === songToAddToPlaylist.videoId);
              return (
                <button
                  key={`modal-pl-${pl.playlistId || 'pl'}-${idx}`}
                  onClick={() => handleSelect(pl.playlistId, pl.name)}
                  className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-white/10 transition-colors text-left group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#282828] flex items-center justify-center shrink-0">
                      <Music className="w-5 h-5 text-[#b3b3b3] group-hover:text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate group-hover:text-white transition-colors">
                        {pl.name}
                      </p>
                      <p className="text-xs text-[#b3b3b3]">
                        {pl.videos?.length || 0} lagu
                      </p>
                    </div>
                  </div>
                  {alreadyContains && (
                    <span className="flex items-center gap-1 text-xs text-white font-medium">
                      <Check className="w-3.5 h-3.5 text-white" /> Ditambahkan
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            <button
              onClick={() => {
                setSongToAddToPlaylist(null);
                setCreatePlaylistOpen(true);
              }}
              className="text-xs font-semibold text-white hover:text-zinc-300 flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" /> Buat playlist baru
            </button>
            <button
              onClick={() => setSongToAddToPlaylist(null)}
              className="text-xs text-[#b3b3b3] hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors"
            >
              Batal
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
