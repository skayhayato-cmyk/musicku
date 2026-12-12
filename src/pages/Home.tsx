import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api, HomeData } from '../lib/api';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useUIStore } from '../store/uiStore';
import { getGreeting, getBestThumbnail, getSongDisplayMeta, DEFAULT_COVER_IMAGE } from '../lib/utils';
import { SongCard } from '../components/cards/SongCard';
import { PlaylistCard } from '../components/cards/PlaylistCard';
import { ArtistCard } from '../components/cards/ArtistCard';
import { CardSkeleton } from '../components/ui/Skeleton';
import { motion } from 'motion/react';
import {
  Play,
  Radio,
  Users,
  Heart,
  Search as SearchIcon,
  Plus,
  Check,
  MoreHorizontal,
  Shuffle,
} from 'lucide-react';

// Fallback pool of tracks if initial ytmusic request is still warming up
const CURATED_RANDOM_POOL = [
  {
    videoId: '3N_O4j-H984',
    name: 'Until You',
    duration: 248,
    artist: { name: 'Shayne Ward' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: 'kJQP7kiw5Fk',
    name: 'Despacito',
    duration: 228,
    artist: { name: 'Luis Fonsi ft. Daddy Yankee' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: 'JGwWNGJdvx8',
    name: 'Shape of You',
    duration: 233,
    artist: { name: 'Ed Sheeran' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: 'fJ9rUzIMcZQ',
    name: 'Bohemian Rhapsody',
    duration: 359,
    artist: { name: 'Queen' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: 'OPf0YbXqDm0',
    name: 'Uptown Funk',
    duration: 270,
    artist: { name: 'Mark Ronson ft. Bruno Mars' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: '09R8_2nJtjg',
    name: 'Sugar',
    duration: 235,
    artist: { name: 'Maroon 5' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: 'hT_nvWreIhg',
    name: 'Counting Stars',
    duration: 257,
    artist: { name: 'OneRepublic' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
  {
    videoId: 'YQHsXMglC9A',
    name: 'Hello',
    duration: 295,
    artist: { name: 'Adele' },
    thumbnails: [{ url: DEFAULT_COVER_IMAGE, width: 500, height: 500 }],
  },
];

function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const Home: React.FC = () => {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRotating, setIsRotating] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'music' | 'podcasts'>('all');
  const [savedFeatured, setSavedFeatured] = useState(false);

  const { history, likedSongs, toggleLike, isLiked } = useLibraryStore();
  const { playSong, currentSong, isPlaying } = usePlayerStore();
  const { navigate, setSearchQuery, addToast } = useUIStore();

  const rotateTimerRef = useRef<NodeJS.Timeout | null>(null);

  const loadHomeData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setIsRotating(true);
      const res = await api.getHome(isRefresh);

      const dedupeSongs = (arr: any[]) => {
        const seen = new Set();
        return (arr || []).filter((s) => {
          const id = s?.videoId;
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
      };

      const rawPool = res.trendingSongs?.length ? res.trendingSongs : CURATED_RANDOM_POOL;
      const uniqueTrending = dedupeSongs(rawPool);

      const shuffled = {
        ...res,
        trendingSongs: shuffleArray(uniqueTrending),
      };
      setData(shuffled);
      setLoading(false);
      if (isRefresh) {
        setIsRotating(false);
        addToast('Lagu Rekomendasi Diacak', 'Daftar lagu baru telah diperbarui', 'info');
      }
    } catch (err) {
      console.warn('Home data load notice (using curated pool):', err);
      setData((prev) => ({
        homeSections: prev?.homeSections || [],
        trendingSongs: shuffleArray(CURATED_RANDOM_POOL),
        popularPlaylists: prev?.popularPlaylists || [],
        topArtists: prev?.topArtists || [],
      }));
      setLoading(false);
      setIsRotating(false);

      if (!isRefresh) {
        setTimeout(() => {
          api.getHome(false).then((res) => {
            if (res && res.trendingSongs?.length) {
              setData(res);
            }
          }).catch(() => {});
        }, 3000);
      }
    }
  }, [addToast]);

  useEffect(() => {
    loadHomeData(false);

    rotateTimerRef.current = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadHomeData(true);
      }
    }, 3600000);

    return () => {
      if (rotateTimerRef.current) clearInterval(rotateTimerRef.current);
    };
  }, [loadHomeData]);

  const handleManualShuffle = () => {
    loadHomeData(true);
  };

  const greeting = getGreeting();
  const spotlightSong = data?.trendingSongs?.[0] || null;
  const spotlightMeta = spotlightSong ? getSongDisplayMeta(spotlightSong) : null;
  const spotlightArtist = spotlightMeta?.artist || 'Artis Pilihan';

  return (
    <div className="space-y-8 pb-24 md:pb-14 select-none">
      {/* 1. iOS Top Filter Capsules */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none">
          <button
            onClick={() => navigate('library')}
            className="w-10 h-10 rounded-full ios-pill p-[1.5px] shrink-0 active:scale-95 transition-transform flex items-center justify-center"
            title="Koleksi Anda"
          >
            <div className="w-full h-full rounded-full bg-gradient-to-br from-sky-400/25 via-indigo-400/20 to-white/10 flex items-center justify-center text-white text-xs font-bold tracking-tight">
              NX
            </div>
          </button>

          <div className="flex items-center p-1 rounded-full ios-glass gap-0.5">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'music', label: 'Musik' },
              { id: 'podcasts', label: 'Mix & Radio' },
            ].map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id as any)}
                  className={`relative z-10 px-4 min-h-[36px] rounded-full text-xs font-semibold whitespace-nowrap ios-btn-120 ${
                    isSelected ? 'text-slate-950 font-bold' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="home-category-pill"
                      transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.65 }}
                      className="absolute inset-0 rounded-full ios-pill-active -z-10"
                    />
                  )}
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          onClick={() => navigate('search')}
          className="w-10 h-10 rounded-full ios-pill flex items-center justify-center text-white/75 hover:text-white active:scale-95 transition-all shrink-0"
          title="Jelajahi Musik"
        >
          <SearchIcon className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Dynamic Greeting & Quick Jump Grid */}
      <section>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight truncate">
              {greeting}
            </h1>
          </div>

          <button
            onClick={handleManualShuffle}
            disabled={isRotating}
            className="flex items-center gap-2 px-4 min-h-[38px] rounded-full ios-pill text-xs font-semibold text-white/90 hover:text-white transition-all active:scale-95 group shrink-0"
            title="Acak Lagu Rekomendasi Sekarang"
          >
            <Shuffle
              className={`w-3.5 h-3.5 text-sky-200 ${
                isRotating ? 'animate-spin' : 'group-hover:rotate-180 transition-transform duration-300'
              }`}
            />
            <span>{isRotating ? 'Mengacak...' : 'Acak Lagu'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Card 1: Liked Songs Glass Tile */}
          <div
            onClick={() => navigate('library')}
            className="group flex items-center ios-glass-card rounded-2xl overflow-hidden cursor-pointer relative transition-all active:scale-[0.98] h-15 sm:h-16"
          >
            <div className="w-14 sm:w-16 h-full bg-gradient-to-br from-sky-400/35 via-indigo-500/30 to-white/10 border-r border-white/15 flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5 fill-white text-white drop-shadow" />
            </div>
            <div className="flex-1 px-3 min-w-0">
              <p className="font-semibold text-xs sm:text-sm text-white truncate">
                Lagu Disukai
              </p>
              <p className="text-[11px] text-white/60 truncate flex items-center gap-1.5 mt-0.5 font-mono-tabular">
                {likedSongs.length > 0 && (
                  <span className="flex items-end gap-0.5 h-3">
                    <span className="w-0.5 h-2 bg-sky-200 rounded-full animate-equalizer-1" />
                    <span className="w-0.5 h-3 bg-white rounded-full animate-equalizer-2" />
                  </span>
                )}
                <span>{likedSongs.length} lagu</span>
              </p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (likedSongs.length > 0) {
                  playSong(likedSongs[0], likedSongs);
                } else {
                  navigate('library');
                }
              }}
              className="w-9 h-9 rounded-full bg-white text-[#070a12] mr-2.5 shadow-lg shadow-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform scale-90 group-hover:scale-100 shrink-0"
              title="Putar Lagu Disukai"
            >
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </button>
          </div>

          {/* Remaining 7 Quick Jump Items */}
          {loading
            ? [...Array(7)].map((_, i) => (
                <div
                  key={`quick-skeleton-${i}`}
                  className="h-15 sm:h-16 bg-white/[0.06] rounded-2xl animate-pulse border border-white/10"
                />
              ))
            : (data?.trendingSongs || []).slice(0, 7).map((song, idx) => {
                const isCurrentPlaying = currentSong?.videoId === song.videoId && isPlaying;
                const songMeta = getSongDisplayMeta(song);
                return (
                  <div
                    key={`quick-${song.videoId || 'song'}-${idx}`}
                    onClick={() => playSong(song, data?.trendingSongs)}
                    className="group flex items-center ios-glass-card rounded-2xl overflow-hidden cursor-pointer relative transition-all active:scale-[0.98] h-15 sm:h-16"
                  >
                    <img
                      src={getBestThumbnail(song.thumbnails)}
                      alt={songMeta.title}
                      referrerPolicy="no-referrer"
                      className="w-14 sm:w-16 h-full object-cover bg-white/5 shrink-0"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="flex-1 px-3 min-w-0">
                      <p
                        className={`font-display font-bold text-xs sm:text-sm tracking-tight truncate transition-colors ${
                          isCurrentPlaying ? 'text-sky-200' : 'text-white'
                        }`}
                        title={songMeta.title}
                      >
                        {songMeta.title}
                      </p>
                      <p className="text-xs font-medium text-white/70 truncate mt-0.5" title={songMeta.artist}>
                        {songMeta.artist}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        playSong(song, data?.trendingSongs);
                      }}
                      className="w-9 h-9 rounded-full bg-white text-[#070a12] mr-2.5 shadow-lg shadow-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform scale-90 group-hover:scale-100 shrink-0"
                      title="Putar"
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </button>
                  </div>
                );
              })}
        </div>
      </section>

      {/* 3. Liquid Glass Spotlight Release */}
      {spotlightSong && (
        <section className="ios-glass p-4 sm:p-6 rounded-3xl relative overflow-hidden">
          <img
            src={getBestThumbnail(spotlightSong.thumbnails)}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-18 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050810]/85 via-[#050810]/55 to-[#050810]/45 pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-white/10 overflow-hidden border border-white/20 shrink-0 shadow-md">
                <img
                  src={getBestThumbnail(spotlightSong.thumbnails)}
                  alt={spotlightArtist}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-white/60 font-medium">Rilis pilihan untukmu</p>
                <h3 className="font-display text-base sm:text-lg font-bold text-white tracking-tight leading-tight truncate">
                  {spotlightArtist}
                </h3>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 ios-glass-card p-3.5 sm:p-4 rounded-2xl">
              <div className="relative w-full sm:w-36 aspect-square rounded-xl overflow-hidden shadow-2xl shrink-0 group">
                <img
                  src={getBestThumbnail(spotlightSong.thumbnails)}
                  alt={spotlightMeta?.title || spotlightSong.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                  <button
                    onClick={() => playSong(spotlightSong, data?.trendingSongs)}
                    className="w-12 h-12 rounded-full bg-white text-[#070a12] shadow-xl shadow-white/25 flex items-center justify-center transform active:scale-90 transition-transform"
                  >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 w-full min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-sky-200/90 mb-1">
                  Single · Rilis Baru
                </p>
                <h2 className="font-display text-lg sm:text-2xl font-bold text-white tracking-tight truncate">
                  {spotlightMeta?.title}
                </h2>
                <p className="text-xs font-medium text-white/70 truncate mt-0.5">
                  {spotlightArtist}
                </p>
                <p className="text-xs text-white/60 mt-1.5 line-clamp-2 leading-relaxed">
                  Lagu unggulan dari {spotlightArtist}. Dengarkan dengan audio definisi tinggi, antrean otomatis, dan lirik sinkron.
                </p>

                <div className="flex items-center gap-3 mt-4">
                  <button
                    onClick={() => {
                      const isNowLiked = toggleLike(spotlightSong);
                      setSavedFeatured(isNowLiked);
                    }}
                    className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
                      savedFeatured || isLiked(spotlightSong.videoId)
                        ? 'border-white/50 text-white bg-white/20'
                        : 'border-white/20 text-white/75 hover:text-white hover:border-white/40 bg-white/[0.06]'
                    }`}
                    title="Simpan ke Koleksi"
                  >
                    {savedFeatured || isLiked(spotlightSong.videoId) ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <Plus className="w-5 h-5" />
                    )}
                  </button>

                  <button
                    onClick={() => playSong(spotlightSong, data?.trendingSongs)}
                    className="px-6 min-h-[42px] rounded-full bg-white hover:bg-white/90 text-[#070a12] font-bold text-xs flex items-center gap-2 shadow-lg shadow-white/20 transition-all active:scale-95"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Putar Lagu</span>
                  </button>

                  <button
                    onClick={() => {
                      setSearchQuery(spotlightArtist);
                      navigate('search');
                    }}
                    className="w-10 h-10 rounded-full border border-white/20 bg-white/[0.06] text-white/75 hover:text-white flex items-center justify-center transition-all active:scale-90"
                    title="Cari artis ini"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Recently Played Section */}
      {selectedCategory === 'all' && history.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-display text-xl font-bold text-white tracking-tight">
              Baru Diputar
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {history.slice(0, 6).map((song, idx) => (
              <SongCard key={`history-${song.videoId || 'hist'}-${idx}`} song={song} playlistContext={history} />
            ))}
          </div>
        </section>
      )}

      {/* 5. New Releases & Trending Charts */}
      {(selectedCategory === 'all' || selectedCategory === 'music') && (
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-display text-xl font-bold text-white tracking-tight">
              Lagu Tren Hari Ini
            </h2>
            <button
              onClick={() => navigate('search')}
              className="text-xs font-semibold text-white/65 hover:text-white transition-colors"
            >
              Lihat semua
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {loading
              ? [...Array(6)].map((_, i) => <CardSkeleton key={`skeleton-trending-${i}`} />)
              : (data?.trendingSongs || []).slice(0, 12).map((song, idx) => (
                  <SongCard
                    key={`trending-${song.videoId || 'song'}-${idx}`}
                    song={song}
                    playlistContext={data?.trendingSongs}
                  />
                ))}
          </div>
        </section>
      )}

      {/* 6. Featured Playlists */}
      {(selectedCategory === 'all' || selectedCategory === 'podcasts') && (
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <Radio className="w-5 h-5 text-sky-200" />
              <h2 className="font-display text-xl font-bold text-white tracking-tight">
                Playlist Populer
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {loading
              ? [...Array(6)].map((_, i) => <CardSkeleton key={`skeleton-playlist-${i}`} />)
              : (data?.popularPlaylists || []).slice(0, 6).map((playlist, idx) => (
                  <PlaylistCard key={`playlist-${playlist.playlistId || (playlist as any).browseId || 'pl'}-${idx}`} playlist={playlist} />
                ))}
          </div>
        </section>
      )}

      {/* 6B. Curated YTMusic Home Mixes */}
      {(selectedCategory === 'all' || selectedCategory === 'podcasts') &&
        (data?.homeSections || [])
          .filter((sec) => Array.isArray(sec.contents) && sec.contents.some((c: any) => c?.playlistId))
          .slice(0, selectedCategory === 'podcasts' ? 3 : 1)
          .map((sec, secIdx) => {
            const mixPlaylists = (sec.contents || []).filter((c: any) => c?.playlistId).slice(0, 6);
            if (mixPlaylists.length === 0) return null;
            return (
              <section key={`home-mix-${secIdx}`}>
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="font-display text-xl font-bold text-white tracking-tight">
                    {sec.title || 'Mix Pilihan'}
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                  {mixPlaylists.map((pl: any, idx: number) => (
                    <PlaylistCard
                      key={`mix-pl-${pl.playlistId}-${idx}`}
                      playlist={{
                        playlistId: pl.playlistId,
                        name: pl.name || pl.title || 'Mix Pilihan',
                        artist: typeof pl.artist === 'object' ? pl.artist : pl.artist ? { name: pl.artist } : undefined,
                        thumbnails: pl.thumbnails || [],
                      }}
                    />
                  ))}
                </div>
              </section>
            );
          })}

      {/* 7. Top Global Artists */}
      {(selectedCategory === 'all' || selectedCategory === 'music') && (
        <section>
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-sky-200" />
              <h2 className="font-display text-xl font-bold text-white tracking-tight">
                Artis Teratas
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {loading
              ? [...Array(6)].map((_, i) => <CardSkeleton key={`skeleton-artist-${i}`} />)
              : (data?.topArtists || []).slice(0, 6).map((artist, idx) => (
                  <ArtistCard key={`artist-${artist.artistId || (artist as any).browseId || 'artist'}-${idx}`} artist={artist} />
                ))}
          </div>
        </section>
      )}
    </div>
  );
};
