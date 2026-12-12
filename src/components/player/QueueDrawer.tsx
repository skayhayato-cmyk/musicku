import React from 'react';
import { usePlayerStore } from '../../store/playerStore';
import { getBestThumbnail, formatTime, getSongDisplayMeta } from '../../lib/utils';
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
        transition={{ type: 'spring', damping: 28, stiffness: 260 }}
        className="fixed top-3 right-3 bottom-28 w-[calc(100%-1.5rem)] sm:w-88 md:w-96 ios-glass-sheet rounded-3xl z-40 p-5 flex flex-col text-white"
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/15">
          <div className="flex items-center gap-2">
            <Music2 className="w-5 h-5 text-sky-200" />
            <h2 className="font-display font-bold text-lg">Antrean Putar</h2>
          </div>
          <div className="flex items-center gap-2">
            {upcomingQueue.length > 0 && (
              <button
                onClick={clearQueue}
                className="text-xs text-white/70 hover:text-white flex items-center gap-1 px-2.5 py-1.5 rounded-full ios-pill transition-colors"
                title="Hapus antrean"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            )}
            <button
              onClick={() => setQueueOpen(false)}
              className="w-9 h-9 rounded-full ios-pill flex items-center justify-center text-white/75 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pt-4 space-y-6 pr-1">
          {currentSong && (() => {
            const currentMeta = getSongDisplayMeta(currentSong);
            return (
              <div>
                <span className="text-[11px] font-semibold text-white/55 uppercase tracking-wider block mb-2">
                  Sedang Diputar
                </span>
                <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.08] border border-white/20">
                  <img
                    src={getBestThumbnail(currentSong.thumbnails)}
                    alt={currentMeta.title}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover bg-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-sm tracking-tight truncate text-white">
                      {currentMeta.title}
                    </p>
                    <p className="text-xs font-medium text-white/70 truncate mt-0.5">
                      {currentMeta.artist}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-white/55 uppercase tracking-wider font-mono-tabular">
                Berikutnya ({upcomingQueue.length})
              </span>
            </div>

            {upcomingQueue.length === 0 ? (
              <p className="text-xs text-white/50 py-6 text-center">
                Antrean kosong. Lagu terkait akan dimuat otomatis saat lagu ini berakhir.
              </p>
            ) : (
              <div className="space-y-1.5">
                {upcomingQueue.map((song, idx) => {
                  const actualIndex = queueIndex + 1 + idx;
                  const itemMeta = getSongDisplayMeta(song);
                  return (
                    <div
                      key={`${song.videoId}-${actualIndex}`}
                      className="group flex items-center justify-between p-2 rounded-2xl hover:bg-white/[0.08] transition-colors"
                    >
                      <div
                        onClick={() => playSong(song)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                      >
                        <img
                          src={getBestThumbnail(song.thumbnails)}
                          alt={itemMeta.title}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover bg-white/10 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-xs font-bold tracking-tight text-white truncate">
                            {itemMeta.title}
                          </p>
                          <p className="text-[11px] font-medium text-white/70 truncate">
                            {itemMeta.artist}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        {idx > 0 && (
                          <button
                            onClick={() => reorderQueue(actualIndex, actualIndex - 1)}
                            className="p-1 text-white/70 hover:text-white hover:bg-white/10 rounded-full"
                            title="Naikkan"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {idx < upcomingQueue.length - 1 && (
                          <button
                            onClick={() => reorderQueue(actualIndex, actualIndex + 1)}
                            className="p-1 text-white/70 hover:text-white hover:bg-white/10 rounded-full"
                            title="Turunkan"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => removeFromQueue(actualIndex)}
                          className="p-1 text-white/70 hover:text-rose-300 hover:bg-white/10 rounded-full"
                          title="Hapus"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-[11px] font-mono-tabular text-white/45 ml-2 group-hover:hidden">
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
