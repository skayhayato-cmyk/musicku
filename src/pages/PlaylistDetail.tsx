import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { api } from '../lib/api';
import { Playlist, Song } from '../types';
import {
  getBestThumbnail,
  formatDetailedDuration,
  getSongDisplayMeta,
  shuffleArray,
} from '../lib/utils';
import { SongRow } from '../components/cards/SongRow';
import { HeroSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import {
  Play,
  Shuffle,
  Clock,
  Music4,
  Pencil,
  Plus,
  Trash2,
  ListPlus,
  BookmarkPlus,
  Search,
  Check,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const PlaylistDetail: React.FC = () => {
  const { activeItem, addToast, navigate } = useUIStore();
  const {
    customPlaylists,
    renamePlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
    deletePlaylist,
    createPlaylist,
  } = useLibraryStore();
  const { playSong, isShuffle, toggleShuffle, addToQueue } = usePlayerStore();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);

  // Custom playlist management modals
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  // Add songs modal inside custom playlist
  const [isAddSongsOpen, setIsAddSongsOpen] = useState(false);
  const [songQuery, setSongQuery] = useState('');
  const [songResults, setSongResults] = useState<Song[]>([]);
  const [searchingSongs, setSearchingSongs] = useState(false);

  const playlistId = activeItem?.id;

  useEffect(() => {
    if (!playlistId) {
      setLoading(false);
      return;
    }

    if (playlistId.startsWith('custom-')) {
      const found = customPlaylists.find((p) => p.playlistId === playlistId);
      if (found) {
        setPlaylist(found);
        setSongs(found.videos || []);
      } else {
        setPlaylist(null);
        setSongs([]);
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    api
      .getPlaylist(playlistId)
      .then((res) => {
        setPlaylist(res.playlist);
        setSongs(res.videos || []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Playlist load error:', err);
        setPlaylist(null);
        setSongs([]);
        setLoading(false);
      });
  }, [playlistId, customPlaylists]);

  useEffect(() => {
    if (!isAddSongsOpen) return;
    if (!songQuery.trim()) {
      setSearchingSongs(true);
      api
        .getRandomSongs()
        .then((res) => {
          setSongResults(res);
          setSearchingSongs(false);
        })
        .catch(() => setSearchingSongs(false));
      return;
    }

    setSearchingSongs(true);
    const timer = setTimeout(() => {
      api
        .search(songQuery.trim(), 'songs')
        .then((res) => {
          setSongResults(res.songs || []);
          setSearchingSongs(false);
        })
        .catch(() => setSearchingSongs(false));
    }, 260);

    return () => clearTimeout(timer);
  }, [isAddSongsOpen, songQuery]);

  if (loading) {
    return (
      <div className="space-y-6 pb-20">
        <HeroSkeleton />
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => (
            <SongRowSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="ios-glass rounded-3xl text-center py-20 px-6 text-white/60">
        <Music4 className="w-12 h-12 mx-auto mb-3 opacity-45" />
        <h2 className="font-display text-xl font-bold text-white">Playlist tidak ditemukan</h2>
        <p className="text-xs text-white/55 mt-1.5 mb-5">
          Daftar putar ini mungkin telah dihapus atau ID playlist tidak tersedia.
        </p>
        <button
          onClick={() => navigate('library')}
          className="px-5 min-h-[40px] rounded-full ios-pill text-xs font-semibold text-white hover:bg-white/20"
        >
          Kembali ke Koleksi
        </button>
      </div>
    );
  }

  const coverUrl = getBestThumbnail(playlist.thumbnails);
  const totalDuration = songs.reduce((acc, s) => acc + (s.duration || 0), 0);

  const handlePlayAll = () => {
    if (songs.length > 0) {
      playSong(songs[0], songs);
    }
  };

  const handleShufflePlay = () => {
    if (songs.length === 0) return;
    const shuffled = shuffleArray<Song>(songs);
    if (!isShuffle) {
      toggleShuffle();
    }
    playSong(shuffled[0], shuffled);
  };

  const handleAddAllToQueue = () => {
    if (songs.length === 0) return;
    for (const s of songs) {
      addToQueue(s);
    }
    addToast('Ditambahkan ke antrean', `${songs.length} lagu dari "${playlist.name}"`, 'success');
  };

  const handleSaveYTMusicPlaylist = () => {
    if (songs.length === 0) return;
    const saved = createPlaylist(
      playlist.name,
      playlist.artist?.name ? `Disimpan dari ${playlist.artist.name}` : 'Disimpan dari Playlist Populer',
      songs
    );
    addToast('Playlist disimpan', `"${saved.name}" tersimpan ke koleksi Anda`, 'success');
  };

  const handleOpenEdit = () => {
    setEditName(playlist.name);
    setEditDesc(playlist.description || '');
    setIsEditOpen(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    renamePlaylist(playlist.playlistId, editName.trim(), editDesc.trim());
    addToast('Playlist diperbarui', `"${editName.trim()}" disimpan`, 'success');
    setIsEditOpen(false);
  };

  const handleConfirmDelete = () => {
    const name = playlist.name;
    deletePlaylist(playlist.playlistId);
    setIsDeleteConfirmOpen(false);
    addToast('Playlist dihapus', `"${name}" telah dihapus`, 'info');
    navigate('library');
  };

  return (
    <div className="space-y-8 pb-24 md:pb-14">
      {/* Hero Header */}
      <div className="ios-glass flex flex-col sm:flex-row items-start sm:items-end gap-6 p-6 sm:p-8 rounded-3xl relative overflow-hidden">
        <img
          src={coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050810]/85 via-[#050810]/55 to-[#050810]/45 pointer-events-none" />

        <div className="relative z-10 w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden shadow-2xl shrink-0 bg-white/10 border border-white/20">
          <img
            src={coverUrl}
            alt={playlist.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="relative z-10 flex-1 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-widest text-sky-200/80">
            {playlist.isCustom ? 'Playlist Pribadi' : 'Playlist'}
          </span>
          <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold text-white mt-1 mb-3 leading-tight tracking-tight">
            {playlist.name}
          </h1>
          {playlist.description && (
            <p className="text-xs sm:text-sm text-white/75 line-clamp-2 mb-3">
              {playlist.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/65 font-mono-tabular">
            {playlist.artist?.name && (
              <>
                <span className="font-sans font-semibold text-white">{playlist.artist.name}</span>
                <span>·</span>
              </>
            )}
            <span>{songs.length} lagu</span>
            {totalDuration > 0 && (
              <>
                <span>·</span>
                <span>{formatDetailedDuration(totalDuration)}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons Bar */}
      <div className="flex flex-wrap items-center gap-2.5 px-1">
        <button
          onClick={handlePlayAll}
          disabled={songs.length === 0}
          className="flex items-center gap-2 px-7 min-h-[44px] bg-white hover:bg-white/90 disabled:opacity-40 text-[#070a12] font-bold rounded-full shadow-lg shadow-white/20 transition-all active:scale-95 text-sm"
        >
          <Play className="w-4 h-4 fill-current ml-0.5" /> Putar
        </button>

        <button
          onClick={handleShufflePlay}
          disabled={songs.length === 0}
          className={`w-11 h-11 rounded-full ios-pill flex items-center justify-center transition-colors active:scale-95 ${
            isShuffle ? 'text-sky-200 border-white/45' : 'text-white/80 hover:text-white'
          }`}
          title="Putar Acak"
        >
          <Shuffle className="w-5 h-5" />
        </button>

        <button
          onClick={handleAddAllToQueue}
          disabled={songs.length === 0}
          className="flex items-center gap-2 px-4 min-h-[42px] rounded-full ios-pill text-xs font-semibold text-white/85 hover:text-white disabled:opacity-40 transition-all active:scale-95"
          title="Tambahkan semua ke antrean"
        >
          <ListPlus className="w-4 h-4" />
          <span>Antrekan</span>
        </button>

        {playlist.isCustom ? (
          <>
            <button
              onClick={() => {
                setSongQuery('');
                setIsAddSongsOpen(true);
              }}
              className="flex items-center gap-1.5 px-4 min-h-[42px] rounded-full ios-pill text-xs font-semibold text-sky-200 hover:text-white transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Lagu</span>
            </button>

            <button
              onClick={handleOpenEdit}
              className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/80 hover:text-white transition-colors active:scale-95"
              title="Ubah Info Playlist"
            >
              <Pencil className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsDeleteConfirmOpen(true)}
              className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-rose-300 transition-colors active:scale-95"
              title="Hapus Playlist"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            onClick={handleSaveYTMusicPlaylist}
            disabled={songs.length === 0}
            className="flex items-center gap-1.5 px-4 min-h-[42px] rounded-full ios-pill text-xs font-semibold text-sky-200 hover:text-white disabled:opacity-40 transition-all active:scale-95"
            title="Salin playlist ke koleksi pribadi"
          >
            <BookmarkPlus className="w-4 h-4" />
            <span>Simpan Koleksi</span>
          </button>
        )}
      </div>

      {/* Track List */}
      <div className="ios-glass rounded-3xl p-2 sm:p-3">
        <div className="grid grid-cols-[auto_1fr_auto] md:grid-cols-[auto_1fr_1fr_auto] items-center gap-4 px-4 py-2.5 border-b border-white/10 text-xs font-semibold text-white/55 uppercase tracking-wider mb-1">
          <span className="w-6 text-center">#</span>
          <span>Judul</span>
          <span className="hidden md:block">Album</span>
          <span className="w-12 text-right">
            <Clock className="w-4 h-4 inline" />
          </span>
        </div>

        {songs.length > 0 ? (
          <div className="space-y-1">
            {songs.map((song, i) => (
              <SongRow
                key={`${song.videoId}-${i}`}
                song={song}
                index={i}
                playlistContext={songs}
                onRemoveFromPlaylist={
                  playlist.isCustom
                    ? (videoId) => {
                        removeSongFromPlaylist(playlist.playlistId, videoId);
                        addToast('Dihapus dari playlist', getSongDisplayMeta(song).title, 'info');
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 px-4 text-white/60">
            <Music4 className="w-10 h-10 mx-auto mb-3 opacity-45" />
            <p className="font-display text-base font-bold text-white">Playlist ini masih kosong</p>
            <p className="text-xs text-white/55 mt-1 mb-5">
              Tambahkan lagu favoritmu langsung dari pencarian atau menu lagu.
            </p>
            {playlist.isCustom && (
              <button
                onClick={() => {
                  setSongQuery('');
                  setIsAddSongsOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full bg-white text-[#070a12] font-bold text-xs shadow-lg shadow-white/15 active:scale-95 transition-transform"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Lagu Sekarang</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* MODAL: EDIT PLAYLIST */}
      <AnimatePresence>
        {isEditOpen && (
          <div
            onClick={() => setIsEditOpen(false)}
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
                onClick={() => setIsEditOpen(false)}
                className="absolute top-4 right-4 text-white/70 hover:text-white w-8 h-8 rounded-full ios-pill flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>

              <h2 className="font-display text-lg font-bold mb-4">Ubah Detail Playlist</h2>
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-1.5">
                    Nama Playlist
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    autoFocus
                    className="w-full bg-white/[0.07] border border-white/15 rounded-2xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/70 uppercase tracking-wider mb-1.5">
                    Deskripsi
                  </label>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Tambahkan deskripsi playlist..."
                    className="w-full bg-white/[0.07] border border-white/15 rounded-2xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-white/50 resize-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-white/65 hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={!editName.trim()}
                    className="px-5 min-h-[40px] rounded-full bg-white text-[#070a12] font-bold text-xs shadow-md active:scale-95 disabled:opacity-50"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: DELETE CONFIRM */}
      <AnimatePresence>
        {isDeleteConfirmOpen && (
          <div
            onClick={() => setIsDeleteConfirmOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/68"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="ios-glass-sheet rounded-3xl w-full max-w-sm p-6 text-white space-y-4"
            >
              <h2 className="font-display text-lg font-bold">Hapus Playlist?</h2>
              <p className="text-xs text-white/70 leading-relaxed">
                Playlist <span className="font-semibold text-white">"{playlist.name}"</span> akan dihapus dari koleksi pribadimu.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setIsDeleteConfirmOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-white/70 hover:text-white"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="px-5 min-h-[40px] rounded-full bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs active:scale-95"
                >
                  Hapus
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: ADD SONGS TO CUSTOM PLAYLIST */}
      <AnimatePresence>
        {isAddSongsOpen && (
          <div
            onClick={() => setIsAddSongsOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/68"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="ios-glass-sheet rounded-3xl w-full max-w-lg p-5 sm:p-6 text-white flex flex-col max-h-[82vh]"
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="font-display text-lg font-bold">Tambah Lagu ke Playlist</h2>
                  <p className="text-xs text-white/60">Cari judul lagu atau nama artis</p>
                </div>
                <button
                  onClick={() => setIsAddSongsOpen(false)}
                  className="w-8 h-8 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative mb-4">
                <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                  placeholder="Ketik judul lagu atau artis..."
                  autoFocus
                  className="w-full bg-white/[0.07] border border-white/15 rounded-2xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-white/40 focus:outline-none focus:border-white/50"
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {searchingSongs ? (
                  [...Array(5)].map((_, i) => <SongRowSkeleton key={i} />)
                ) : songResults.length === 0 ? (
                  <div className="text-center py-12 text-xs text-white/55">
                    Tidak ada lagu yang ditemukan untuk kata kunci tersebut.
                  </div>
                ) : (
                  songResults.map((song, idx) => {
                    const meta = getSongDisplayMeta(song);
                    const inPlaylist = songs.some((s) => s.videoId === song.videoId);
                    return (
                      <div
                        key={`add-song-${song.videoId}-${idx}`}
                        className="flex items-center justify-between gap-3 p-2 rounded-2xl hover:bg-white/[0.08] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <img
                            src={getBestThumbnail(song.thumbnails)}
                            alt={meta.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/10"
                          />
                          <div className="min-w-0">
                            <p className="font-display font-bold text-xs sm:text-sm text-white truncate">
                              {meta.title}
                            </p>
                            <p className="text-[11px] font-medium text-white/65 truncate">
                              {meta.artist}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            if (inPlaylist) {
                              removeSongFromPlaylist(playlist.playlistId, song.videoId);
                              addToast('Dihapus', `${meta.title} dihapus dari playlist`, 'info');
                            } else {
                              addSongToPlaylist(playlist.playlistId, song);
                              addToast('Ditambahkan', `${meta.title} masuk ke playlist`, 'success');
                            }
                          }}
                          className={`px-3.5 min-h-[34px] rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all active:scale-95 ${
                            inPlaylist
                              ? 'bg-white/20 text-sky-200 border border-white/25'
                              : 'bg-white text-[#070a12] shadow-md'
                          }`}
                        >
                          {inPlaylist ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Ada
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" /> Tambah
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
