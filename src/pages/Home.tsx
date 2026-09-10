import React, { useEffect, useState, useCallback, useRef } from 'react';
import { api, HomeData } from '../lib/api';
import { useLibraryStore } from '../store/libraryStore';
import { usePlayerStore } from '../store/playerStore';
import { useUIStore } from '../store/uiStore';
import { getGreeting, getBestThumbnail } from '../lib/utils';
import { SongCard } from '../components/cards/SongCard';
import { PlaylistCard } from '../components/cards/PlaylistCard';
import { ArtistCard } from '../components/cards/ArtistCard';
import { CardSkeleton } from '../components/ui/Skeleton';
import { PWAInstallButton } from '../components/pwa/PWAInstallButton';
import {
  Play,
  Sparkles,
  Flame,
  Radio,
  Users,
  Heart,
  Bell,
  Plus,
  Check,
  MoreHorizontal,
  Disc3,
  TrendingUp,
  Shuffle,
  RefreshCw,
} from 'lucide-react';

// Fallback pool of high-quality tracks if offline or initial load
const CURATED_RANDOM_POOL = [
  {
    videoId: '3N_O4j-H984',
    name: 'Until You',
    duration: 248,
    artist: { name: 'Shayne Ward' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: 'kJQP7kiw5Fk',
    name: 'Despacito',
    duration: 228,
    artist: { name: 'Luis Fonsi ft. Daddy Yankee' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: 'JGwWNGJdvx8',
    name: 'Shape of You',
    duration: 233,
    artist: { name: 'Ed Sheeran' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: 'fJ9rUzIMcZQ',
    name: 'Bohemian Rhapsody',
    duration: 359,
    artist: { name: 'Queen' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: 'OPf0YbXqDm0',
    name: 'Uptown Funk',
    duration: 270,
    artist: { name: 'Mark Ronson ft. Bruno Mars' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: '09R8_2nJtjg',
    name: 'Sugar',
    duration: 235,
    artist: { name: 'Maroon 5' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1487180144351-b8472da7d491?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: 'hT_nvWreIhg',
    name: 'Counting Stars',
    duration: 257,
    artist: { name: 'OneRepublic' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=500&q=80', width: 500, height: 500 }],
  },
  {
    videoId: 'YQHsXMglC9A',
    name: 'Hello',
    duration: 295,
    artist: { name: 'Adele' },
    thumbnails: [{ url: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=500&q=80', width: 500, height: 500 }],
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

  // Load home data with optional dynamic randomization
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

      // Ensure trending songs are randomized
      const shuffled = {
        ...res,
        trendingSongs: shuffleArray(uniqueTrending),
      };
      setData(shuffled);
      setLoading(false);
      if (isRefresh) {
        setIsRotating(false);
        addToast('Lagu Rekomendasi Diacak!', 'Daftar lagu baru telah diperbarui', 'info');
      }
    } catch (err) {
      console.warn('Home data load notice (using curated pool):', err);
      // Fallback to local curated shuffle
      setData((prev) => ({
        homeSections: prev?.homeSections || [],
        trendingSongs: shuffleArray(CURATED_RANDOM_POOL),
        popularPlaylists: prev?.popularPlaylists || [],
        topArtists: prev?.topArtists || [],
      }));
      setLoading(false);
      setIsRotating(false);

      // If initial load failed during server spin-up, retry once quietly after 3 seconds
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

    // Continuous dynamic rotation: automatically refresh / shuffle recommendations periodically (every 45s)
    rotateTimerRef.current = setInterval(() => {
      // If user is actively viewing home, refresh the recommendations smoothly
      if (typeof document !== 'undefined' && !document.hidden) {
        loadHomeData(true);
      }
    }, 45000);

    return () => {
      if (rotateTimerRef.current) clearInterval(rotateTimerRef.current);
    };
  }, [loadHomeData]);

  const handleManualShuffle = () => {
    loadHomeData(true);
  };

  const greeting = getGreeting();

  // Featured Spotlight Release (inspired by Image 1: "New release from...")
  const spotlightSong = data?.trendingSongs?.[0] || null;
  const spotlightArtist = spotlightSong?.artist?.name || 'Featured Artist';

  return (
    <div className="space-y-8 pb-24 md:pb-16 select-none">
      {/* 1. iOS Top Filter Capsules (Directly inspired by Image 1) */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          {/* User mini profile bubble */}
          <button
            onClick={() => navigate('library')}
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-white to-zinc-400 p-[1.5px] shrink-0 active:scale-95 transition-transform"
            title="Your Library"
          >
            <div className="w-full h-full rounded-full bg-[#121212] flex items-center justify-center text-white text-xs font-bold">
              VS
            </div>
          </button>

          {/* Liquid filter pills: All, Music, Podcasts */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-95 ${
                selectedCategory === 'all'
                  ? 'ios-pill-active'
                  : 'ios-pill text-white/80 hover:text-white'
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setSelectedCategory('music')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-95 ${
                selectedCategory === 'music'
                  ? 'ios-pill-active'
                  : 'ios-pill text-white/80 hover:text-white'
              }`}
            >
              Musik
            </button>
            <button
              onClick={() => setSelectedCategory('podcasts')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-95 ${
                selectedCategory === 'podcasts'
                  ? 'ios-pill-active'
                  : 'ios-pill text-white/80 hover:text-white'
              }`}
            >
              Podcast
            </button>
          </div>
        </div>

        {/* Right side: Bell icon */}
        <button
          onClick={() => navigate('search')}
          className="w-9 h-9 rounded-full ios-pill flex items-center justify-center text-white/70 hover:text-white active:scale-95 transition-all"
          title="What's New"
        >
          <Bell className="w-4 h-4" />
        </button>
      </div>

      {/* PWA Install Banner */}
      <PWAInstallButton variant="banner" />

      {/* 2. Dynamic Greeting & 2-Column Quick Jump Grid (Spotify iOS Liquid Grid) */}
      <section>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-white" />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {greeting}
            </h1>
          </div>

          {/* Dynamic Randomizer Button ("Lagu nya random random gitu akan ganti terus") */}
          <button
            onClick={handleManualShuffle}
            disabled={isRotating}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full ios-glass border border-white/15 hover:border-white/30 text-xs font-semibold text-white/90 hover:text-white transition-all active:scale-95 shadow-md group"
            title="Acak Lagu Rekomendasi Sekarang"
          >
            <Shuffle className={`w-3.5 h-3.5 text-white ${isRotating ? 'animate-spin' : 'group-hover:rotate-180 transition-transform duration-300'}`} />
            <span>{isRotating ? 'Mengacak...' : 'Acak Lagu'}</span>
          </button>
        </div>

        {/* 2-Column Grid (Image 1 Style) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Card 1: Liked Songs special glass tile */}
          <div
            onClick={() => navigate('library')}
            className="group flex items-center ios-glass-card rounded-2xl overflow-hidden cursor-pointer shadow-md relative transition-all active:scale-[0.98] h-14 sm:h-16"
          >
            <div className="w-14 sm:w-16 h-full bg-gradient-to-br from-zinc-700 via-zinc-800 to-black border-r border-white/10 flex items-center justify-center shrink-0 shadow-inner">
              <Heart className="w-6 h-6 fill-white text-white drop-shadow" />
            </div>
            <div className="flex-1 px-3 min-w-0">
              <p className="font-bold text-xs sm:text-sm text-white truncate group-hover:text-zinc-200 transition-colors">
                Lagu Disukai
              </p>
              <p className="text-[11px] text-white/50 truncate flex items-center gap-1 mt-0.5">
                {likedSongs.length > 0 && (
                  <span className="flex items-end gap-0.5 h-3">
                    <span className="w-0.5 h-2 bg-white rounded-full animate-equalizer-1" />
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
              className="w-9 h-9 rounded-full bg-white text-black mr-2.5 shadow-lg shadow-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform scale-90 group-hover:scale-100 shrink-0"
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
                  className="h-14 sm:h-16 bg-white/[0.04] rounded-2xl animate-pulse"
                />
              ))
            : (data?.trendingSongs || []).slice(0, 7).map((song, idx) => {
                const isCurrentPlaying = currentSong?.videoId === song.videoId && isPlaying;
                return (
                  <div
                    key={`quick-${song.videoId || 'song'}-${idx}`}
                    onClick={() => playSong(song, data?.trendingSongs)}
                    className="group flex items-center ios-glass-card rounded-2xl overflow-hidden cursor-pointer shadow-md relative transition-all active:scale-[0.98] h-14 sm:h-16"
                  >
                    <img
                      src={getBestThumbnail(song.thumbnails)}
                      alt={song.name}
                      className="w-14 sm:w-16 h-full object-cover bg-[#1c1c1c] shrink-0"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="flex-1 px-3 min-w-0">
                      <p
                        className={`font-semibold text-xs sm:text-sm truncate transition-colors ${
                          isCurrentPlaying
                            ? 'text-white font-bold'
                            : 'text-white group-hover:text-zinc-200'
                        }`}
                      >
                        {song.name}
                      </p>
                      <p className="text-[11px] text-white/50 truncate mt-0.5">
                        {song.artist?.name || 'Top Track'}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        playSong(song, data?.trendingSongs);
                      }}
                      className="w-9 h-9 rounded-full bg-white text-black mr-2.5 shadow-lg shadow-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform scale-90 group-hover:scale-100 shrink-0"
                      title="Play"
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </button>
                  </div>
                );
              })}
        </div>
      </section>

      {/* 3. "New release from [Artist]" Spotlight Card (Directly from Image 1) */}
      {spotlightSong && (
        <section className="bg-gradient-to-b from-[#252525] via-[#161616] to-[#0d0d0d] p-4 sm:p-6 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden">
          {/* Artist Header Line */}
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-[#1c1c1c] overflow-hidden border border-white/15 shrink-0 shadow-md">
              <img
                src={getBestThumbnail(spotlightSong.thumbnails)}
                alt={spotlightArtist}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
            <div>
              <p className="text-xs text-white/50 font-medium">Rilis baru dari</p>
              <h3 className="text-base sm:text-lg font-bold text-white tracking-tight leading-tight">
                {spotlightArtist}
              </h3>
            </div>
          </div>

          {/* Spotlight Hero Card */}
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 bg-white/[0.04] p-3 sm:p-4 rounded-2xl border border-white/10">
            <div className="relative w-full sm:w-36 aspect-square rounded-xl overflow-hidden shadow-2xl shrink-0 group">
              <img
                src={getBestThumbnail(spotlightSong.thumbnails)}
                alt={spotlightSong.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                loading="lazy"
                decoding="async"
              />
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                <button
                  onClick={() => playSong(spotlightSong, data?.trendingSongs)}
                  className="w-12 h-12 rounded-full bg-white text-black shadow-xl shadow-white/20 flex items-center justify-center transform active:scale-90 transition-transform"
                >
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 w-full min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/30">
                  Single • Baru Dirilis
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white truncate">
                {spotlightSong.name}
              </h2>
              <p className="text-xs text-white/60 mt-1 line-clamp-2">
                Lagu unggulan dari {spotlightArtist}. Dengarkan sekarang dengan audio definisi tinggi dan lirik sinkron otomatis.
              </p>

              {/* Action row */}
              <div className="flex items-center gap-3 mt-4">
                <button
                  onClick={() => {
                    const isNowLiked = toggleLike(spotlightSong);
                    setSavedFeatured(isNowLiked);
                  }}
                  className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-90 ${
                    savedFeatured || isLiked(spotlightSong.videoId)
                      ? 'border-white text-white bg-white/20'
                      : 'border-white/20 text-white/70 hover:text-white hover:border-white/40'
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
                  className="px-6 py-2.5 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-xs flex items-center gap-2 shadow-lg shadow-white/20 transition-all active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Putar Lagu</span>
                </button>

                <button
                  onClick={() => {
                    setSearchQuery(spotlightArtist);
                    navigate('search');
                  }}
                  className="w-10 h-10 rounded-full border border-white/20 text-white/70 hover:text-white flex items-center justify-center transition-all active:scale-90"
                  title="Opsi Lainnya"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Recently Played Section (if user has history) */}
      {history.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <span>Recently Played</span>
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
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-white" />
            <h2 className="text-xl font-bold text-white tracking-tight">Lagu Tren Hari Ini</h2>
          </div>
          <button
            onClick={() => navigate('search')}
            className="text-xs font-semibold text-white/60 hover:text-white transition-colors"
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

      {/* 6. Featured Playlists */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-white" />
            <h2 className="text-xl font-bold text-white tracking-tight">Playlist Populer</h2>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {loading
            ? [...Array(6)].map((_, i) => <CardSkeleton key={`skeleton-playlist-${i}`} />)
            : (data?.popularPlaylists || []).slice(0, 6).map((playlist, idx) => (
                <PlaylistCard key={`playlist-${playlist.playlistId || playlist.browseId || 'pl'}-${idx}`} playlist={playlist} />
              ))}
        </div>
      </section>

      {/* 7. Top Global Artists */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-white" />
            <h2 className="text-xl font-bold text-white tracking-tight">Artis Teratas</h2>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {loading
            ? [...Array(6)].map((_, i) => <CardSkeleton key={`skeleton-artist-${i}`} />)
            : (data?.topArtists || []).slice(0, 6).map((artist, idx) => (
                <ArtistCard key={`artist-${artist.artistId || artist.browseId || 'artist'}-${idx}`} artist={artist} />
              ))}
        </div>
      </section>
    </div>
  );
};
