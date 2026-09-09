import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { getBestThumbnail, formatTime } from '../../lib/utils';
import { X, Trash2, ArrowUp, ArrowDown, Music2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const QueueDrawer: React.FC = () => {
  const {
    isQueueOpen,
    setQueueOpen,
    currentSong,
    queue,
    queueIndex,
    playSong,
    removeFromQueue,
    reorderQueue,
    clearQueue,
  } = usePlayerStore();

  if (!isQueueOpen) return null;

  const upcomingQueue = queue.slice(queueIndex + 1);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 300 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 300 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="fixed top-0 right-0 bottom-24 w-80 md:w-96 bg-[#181818]/95 backdrop-blur-xl border-l border-white/10 z-40 p-5 flex flex-col shadow-2xl text-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Music2 className="w-5 h-5 text-white" />
            <h2 className="font-bold text-lg">Antrean Putar</h2>
          </div>
          <div className="flex items-center gap-2">
            {upcomingQueue.length > 0 && (
              <button
                onClick={clearQueue}
                className="text-xs text-[#b3b3b3] hover:text-white flex items-center gap-1 p-1.5 rounded hover:bg-white/5 transition-colors"
                title="Hapus antrean"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            )}
            <button
              onClick={() => setQueueOpen(false)}
              className="p-1 rounded-full text-[#b3b3b3] hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto pt-4 space-y-6 pr-1">
          {/* Now Playing section */}
          {currentSong && (
            <div>
              <span className="text-xs font-semibold text-[#b3b3b3] uppercase tracking-wider block mb-2">
                Sedang Diputar
              </span>
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.06] border border-white/20">
                <img
                  src={getBestThumbnail(currentSong.thumbnails)}
                  alt={currentSong.name}
                  className="w-12 h-12 rounded-lg object-cover bg-[#242424]"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm truncate text-white">
                    {currentSong.name}
                  </p>
                  <p className="text-xs text-[#b3b3b3] truncate mt-0.5">
                    {currentSong.artist?.name}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Up Next section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#b3b3b3] uppercase tracking-wider">
                Berikutnya ({upcomingQueue.length})
              </span>
            </div>

            {upcomingQueue.length === 0 ? (
              <p className="text-xs text-[#777777] italic py-4 text-center">
                Antrean kosong. Cari lagu untuk menambahkan ke antrean.
              </p>
            ) : (
              <div className="space-y-1.5">
                {upcomingQueue.map((song, idx) => {
                  const actualIndex = queueIndex + 1 + idx;
                  return (
                    <div
                      key={`${song.videoId}-${actualIndex}`}
                      className="group flex items-center justify-between p-2 rounded-lg hover:bg-white/[0.06] transition-colors"
                    >
                      <div
                        onClick={() => playSong(song)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                      >
                        <img
                          src={getBestThumbnail(song.thumbnails)}
                          alt={song.name}
                          className="w-9 h-9 rounded object-cover bg-[#242424] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-white truncate group-hover:text-zinc-200">
                            {song.name}
                          </p>
                          <p className="text-[11px] text-[#b3b3b3] truncate">
                            {song.artist?.name}
                          </p>
                        </div>
                      </div>

                      {/* Reorder & remove controls */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        {idx > 0 && (
                          <button
                            onClick={() => reorderQueue(actualIndex, actualIndex - 1)}
                            className="p-1 text-[#b3b3b3] hover:text-white hover:bg-white/10 rounded"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {idx < upcomingQueue.length - 1 && (
                          <button
                            onClick={() => reorderQueue(actualIndex, actualIndex + 1)}
                            className="p-1 text-[#b3b3b3] hover:text-white hover:bg-white/10 rounded"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => removeFromQueue(actualIndex)}
                          className="p-1 text-[#b3b3b3] hover:text-red-400 hover:bg-white/10 rounded"
                          title="Remove"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-[11px] font-mono text-[#777777] ml-2 group-hover:hidden">
                        {formatTime(song.duration || 0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
