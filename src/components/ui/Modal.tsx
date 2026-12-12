import React, { useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import { useLibraryStore } from '../../store/libraryStore';
import { getBestThumbnail, getSongDisplayMeta } from '../../lib/utils';
import { X, Plus, Music, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const CreatePlaylistModal: React.FC = () => {
  const {
    isCreatePlaylistOpen,
    setCreatePlaylistOpen,
    pendingSongForNewPlaylist,
    addToast,
    navigate,
  } = useUIStore();
  const { createPlaylist } = useLibraryStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  if (!isCreatePlaylistOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const initialSongs = pendingSongForNewPlaylist ? [pendingSongForNewPlaylist] : [];
    const playlist = createPlaylist(name.trim(), description.trim(), initialSongs);
    addToast(
      'Playlist dibuat',
      initialSongs.length > 0
        ? `"${playlist.name}" dibuat dan lagu ditambahkan.`
        : `"${playlist.name}" ditambahkan ke koleksi Anda.`,
      'success'
    );
    setName('');
    setDescription('');
    setCreatePlaylistOpen(false);
    if (initialSongs.length === 0) {
      navigate('playlist', { type: 'playlist', id: playlist.playlistId, name: playlist.name });
    }
  };

  return (
    <AnimatePresence>
      <div
        onClick={() => setCreatePlaylistOpen(false)}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/68"
      >
        <motion.div
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.94, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="ios-glass-sheet rounded-3xl w-full max-w-md p-6 text-white relative"
        >
          <button
            onClick={() => setCreatePlaylistOpen(false)}
            className="absolute top-4 right-4 text-white/70 hover:text-white w-8 h-8 rounded-full ios-pill flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-white/10 text-sky-200 flex items-center justify-center border border-white/20">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold">Buat Playlist Baru</h2>
              <p className="text-xs text-white/60">
                {pendingSongForNewPlaylist
                  ? `Menyimpan "${getSongDisplayMeta(pendingSongForNewPlaylist).title}" ke playlist baru`
                  : 'Susun lagu favorit ke dalam daftar putar pribadi'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-2">
                Nama Playlist
              </label>
              <input
                type="text"
                autoFocus
                placeholder="Contoh: Akustik Santai, Lagu Kerja"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-white/[0.07] border border-white/15 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:border-white/50 transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-2">
                Deskripsi (Opsional)
              </label>
              <textarea
                rows={2}
                placeholder="Tuliskan deskripsi singkat playlist..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-white/[0.07] border border-white/15 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:border-white/50 transition-colors resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCreatePlaylistOpen(false)}
                className="px-4 py-2 text-sm font-medium text-white/65 hover:text-white transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="px-6 min-h-[42px] bg-white hover:bg-white/90 disabled:opacity-50 text-[#070a12] font-semibold text-sm rounded-full transition-all active:scale-95 shadow-md shadow-white/15"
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
  const { customPlaylists, addSongToPlaylist, removeSongFromPlaylist } = useLibraryStore();

  if (!songToAddToPlaylist) return null;

  const songMeta = getSongDisplayMeta(songToAddToPlaylist);

  const handleToggle = (playlistId: string, playlistName: string, alreadyContains: boolean) => {
    if (alreadyContains) {
      removeSongFromPlaylist(playlistId, songToAddToPlaylist.videoId);
      addToast('Dihapus dari playlist', `"${songMeta.title}" dihapus dari "${playlistName}"`, 'info');
    } else {
      addSongToPlaylist(playlistId, songToAddToPlaylist);
      addToast('Ditambahkan ke playlist', `Tersimpan ke "${playlistName}"`, 'success');
      setSongToAddToPlaylist(null);
    }
  };

  return (
    <AnimatePresence>
      <div
        onClick={() => setSongToAddToPlaylist(null)}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/68"
      >
        <motion.div
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.94, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="ios-glass-sheet rounded-3xl w-full max-w-md p-6 text-white relative"
        >
          <button
            onClick={() => setSongToAddToPlaylist(null)}
            className="absolute top-4 right-4 text-white/70 hover:text-white w-8 h-8 rounded-full ios-pill flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <h2 className="font-display text-xl font-bold mb-1">Tambah ke Playlist</h2>
          <p className="text-xs text-white/60 mb-4 truncate pr-8">
            Pilih playlist untuk <span className="text-white font-medium">"{songMeta.title}"</span> · {songMeta.artist}
          </p>

          <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1 mb-4">
            {customPlaylists.length === 0 ? (
              <div className="py-8 text-center text-xs text-white/55">
                Belum ada playlist pribadi. Buat satu sekarang.
              </div>
            ) : (
              customPlaylists.map((pl, idx) => {
                const alreadyContains = Boolean(
                  pl.videos?.some((v) => v.videoId === songToAddToPlaylist.videoId)
                );
                const cover = pl.videos?.[0]?.thumbnails?.length
                  ? getBestThumbnail(pl.videos[0].thumbnails)
                  : null;
                return (
                  <button
                    key={`modal-pl-${pl.playlistId || 'pl'}-${idx}`}
                    onClick={() => handleToggle(pl.playlistId, pl.name, alreadyContains)}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-white/10 transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {cover ? (
                        <img
                          src={cover}
                          alt={pl.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/15"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                          <Music className="w-5 h-5 text-white/70 group-hover:text-white" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate text-white">{pl.name}</p>
                        <p className="text-xs text-white/55 font-mono-tabular">
                          {pl.videos?.length || 0} lagu
                        </p>
                      </div>
                    </div>
                    {alreadyContains && (
                      <span className="flex items-center gap-1 text-xs text-sky-200 font-semibold shrink-0 px-2.5 py-1 rounded-full bg-white/10 border border-white/15">
                        <Check className="w-3.5 h-3.5" /> Ada
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-white/15 flex items-center justify-between">
            <button
              onClick={() => {
                const songRef = songToAddToPlaylist;
                setSongToAddToPlaylist(null);
                setCreatePlaylistOpen(true, songRef);
              }}
              className="text-xs font-semibold text-sky-200 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" /> Buat playlist baru
            </button>
            <button
              onClick={() => setSongToAddToPlaylist(null)}
              className="text-xs text-white/70 hover:text-white px-3 py-1.5 rounded-full hover:bg-white/10 transition-colors"
            >
              Batal
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
