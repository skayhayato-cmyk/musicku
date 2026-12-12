import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { usePlayerStore } from '../store/playerStore';
import { api, SearchResult } from '../lib/api';
import { getBestThumbnail, getSongDisplayMeta, DEFAULT_ARTIST_LABEL } from '../lib/utils';
import { SongCard } from '../components/cards/SongCard';
import { SongRow } from '../components/cards/SongRow';
import { AlbumCard } from '../components/cards/AlbumCard';
import { PlaylistCard } from '../components/cards/PlaylistCard';
import { ArtistCard } from '../components/cards/ArtistCard';
import { CardSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import { motion } from 'motion/react';
import {
  Music,
  Disc,
  Radio,
  Users,
  Gamepad2,
  Headphones,
  Play,
} from 'lucide-react';

const TRENDING_DISCOVER_TAGS = [
  { label: 'Top 50 Global', query: 'Top 50 Global Hits' },
  { label: 'Pop Rising', query: 'Pop Hits 2026' },
  { label: 'Hip-Hop & Rap', query: 'Hip Hop Rap Hits' },
  { label: 'Chill R&B', query: 'Chill R&B Vibes' },
  { label: 'Lo-Fi Beats', query: 'Lo-Fi Chill Beats' },
  { label: 'Dance & EDM', query: 'Dance Electronic Hits' },
  { label: 'Indie & Alt', query: 'Indie Rock Essentials' },
  { label: 'Morning Acoustic', query: 'Acoustic Coffee Morning' },
  { label: 'Workout Energy', query: 'Workout Gym Motivation' },
  { label: 'Deep Sleep', query: 'Deep Sleep Ambient Piano' },
];

const GENRE_CARDS = [
  {
    name: 'Top Hits & Viral',
    subtitle: 'Popular',
    tint: 'from-sky-500/25 via-indigo-500/15 to-white/[0.04]',
    query: 'Top Viral Hits',
    icon: Disc,
  },
  {
    name: 'Hip-Hop & Trap',
    subtitle: 'Trending',
    tint: 'from-indigo-500/25 via-slate-500/15 to-white/[0.04]',
    query: 'Hip Hop Trap Hits',
    icon: Radio,
  },
  {
    name: 'Global Pop',
    subtitle: 'Charts',
    tint: 'from-cyan-400/25 via-sky-500/15 to-white/[0.04]',
    query: 'Today Top Hits Pop',
    icon: Music,
  },
  {
    name: 'R&B & Soul',
    subtitle: 'Groove',
    tint: 'from-violet-500/25 via-indigo-500/15 to-white/[0.04]',
    query: 'R&B Soul Classics',
    icon: Music,
  },
  {
    name: 'Lo-Fi & Study',
    subtitle: 'Relax',
    tint: 'from-teal-400/25 via-sky-500/15 to-white/[0.04]',
    query: 'Lofi Hip Hop Study Beats',
    icon: Headphones,
  },
  {
    name: 'Electronic & Dance',
    subtitle: 'Club',
    tint: 'from-blue-500/25 via-cyan-500/15 to-white/[0.04]',
    query: 'EDM Dance Party Hits',
    icon: Disc,
  },
  {
    name: 'Indie & Alternative',
    subtitle: 'Vibes',
    tint: 'from-rose-400/20 via-indigo-500/15 to-white/[0.04]',
    query: 'Indie Rock Alternative',
    icon: Music,
  },
  {
    name: 'Rock Classics',
    subtitle: 'Energy',
    tint: 'from-amber-400/20 via-slate-500/15 to-white/[0.04]',
    query: 'Rock Classics and Anthems',
    icon: Disc,
  },
  {
    name: 'Acoustic & Folk',
    subtitle: 'Unplugged',
    tint: 'from-emerald-400/20 via-teal-500/15 to-white/[0.04]',
    query: 'Acoustic Folk Coffee',
    icon: Music,
  },
  {
    name: 'Gaming & Beats',
    subtitle: 'Focus',
    tint: 'from-purple-500/25 via-blue-500/15 to-white/[0.04]',
    query: 'Gaming Synthwave Beats',
    icon: Gamepad2,
  },
  {
    name: 'Workout Motivation',
    subtitle: 'Beast Mode',
    tint: 'from-orange-400/20 via-rose-500/15 to-white/[0.04]',
    query: 'Workout Gym Beast Mode Music',
    icon: Headphones,
  },
  {
    name: 'Deep Sleep & Chill',
    subtitle: 'Night',
    tint: 'from-slate-400/20 via-blue-500/15 to-white/[0.04]',
    query: 'Deep Sleep Ambient Sound',
    icon: Headphones,
  },
];

export const Search: React.FC = () => {
  const { searchQuery, setSearchQuery, navigate } = useUIStore();
  const { playSong } = usePlayerStore();
  const [filter, setFilter] = useState<'all' | 'songs' | 'artists' | 'albums' | 'playlists'>('all');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setResults(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(() => {
      api
        .search(searchQuery, filter)
        .then((res) => {
          setResults(res);
          setLoading(false);
        })
        .catch((err) => {
          console.error('Search error:', err);
          setLoading(false);
        });
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery, filter]);

  const filterButtons = [
    { id: 'all', label: 'All' },
    { id: 'songs', label: 'Songs', icon: Music },
    { id: 'artists', label: 'Artists', icon: Users },
    { id: 'albums', label: 'Albums', icon: Disc },
    { id: 'playlists', label: 'Playlists', icon: Radio },
  ];

  const handleTopResultClick = () => {
    const top = results?.topResult;
    if (!top) return;
    if (top.videoId) {
      playSong(top, results?.songs);
    } else if (top.artistId || top.type?.toLowerCase() === 'artist') {
      const id = top.artistId || top.browseId;
      if (id) navigate('artist', { type: 'artist', id, name: top.name });
    } else if (top.albumId || top.type?.toLowerCase() === 'album') {
      const id = top.albumId || top.browseId;
      if (id) navigate('album', { type: 'album', id, name: top.name });
    } else if (top.playlistId || top.type?.toLowerCase() === 'playlist') {
      const id = top.playlistId || top.browseId;
      if (id) navigate('playlist', { type: 'playlist', id, name: top.name });
    }
  };

  return (
    <div className="space-y-8 pb-24 md:pb-14">
      {/* iOS 120Hz Gliding Segmented Filter Capsule */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center p-1 ios-glass rounded-full gap-0.5">
          {filterButtons.map((btn) => {
            const isSelected = filter === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => setFilter(btn.id as any)}
                className={`relative z-10 px-4 min-h-[36px] rounded-full text-xs font-semibold whitespace-nowrap ios-btn-120 ${
                  isSelected ? 'text-slate-950 font-bold' : 'text-white/75 hover:text-white'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="search-filter-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.65 }}
                    className="absolute inset-0 rounded-full ios-pill-active -z-10"
                  />
                )}
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Browse Discovery when query is empty */}
      {!searchQuery.trim() && (
        <div className="space-y-8">
          <div className="ios-glass p-5 rounded-3xl relative overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="font-display text-base font-bold text-white tracking-tight">
                Pencarian Populer & Mood
              </h3>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-200/80">
                Sedang Tren
              </span>
            </div>
            <p className="text-xs text-white/60 mb-4">
              Jelajahi lagu viral, ketukan lo-fi, dan playlist pilihan:
            </p>
            <div className="flex flex-wrap gap-2">
              {TRENDING_DISCOVER_TAGS.map((tag) => (
                <button
                  key={tag.query}
                  onClick={() => setSearchQuery(tag.query)}
                  className="ios-pill ios-btn-120 px-3.5 min-h-[36px] rounded-full text-xs font-medium text-white/90 hover:text-white flex items-center gap-1.5"
                >
                  <span>{tag.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-4">
              <h2 className="font-display text-xl font-bold text-white tracking-tight">
                Jelajahi Genre & Tema
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {GENRE_CARDS.map((genre) => {
                const Icon = genre.icon;
                return (
                  <div
                    key={genre.name}
                    onClick={() => setSearchQuery(genre.query)}
                    className={`group relative h-36 rounded-3xl p-4 ios-glass-card bg-gradient-to-br ${genre.tint} cursor-pointer overflow-hidden transition-all duration-300 active:scale-95`}
                  >
                    <p className="text-[10px] uppercase font-bold tracking-widest text-white/60 mb-1">
                      {genre.subtitle}
                    </p>
                    <h3 className="font-display font-bold text-sm sm:text-base text-white leading-snug pr-2">
                      {genre.name}
                    </h3>

                    <div className="absolute -bottom-2 -right-2 w-16 h-16 rounded-2xl bg-white/[0.08] border border-white/10 rotate-12 flex items-center justify-center text-white/40 group-hover:scale-110 group-hover:text-white/70 transition-all">
                      <Icon className="w-7 h-7" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {[...Array(6)].map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <SongRowSkeleton key={i} />
            ))}
          </div>
        </div>
      )}

      {/* Search Results */}
      {!loading && results && (
        <div className="space-y-10">
          {results.songs.length > 0 && (filter === 'all' || filter === 'songs') && (
            <div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {results.topResult && (
                  <div className="lg:col-span-4">
                    <h3 className="font-display text-lg font-bold text-white mb-3">Top Result</h3>
                    <div
                      className="ios-glass-card p-5 rounded-3xl cursor-pointer group relative"
                      onClick={handleTopResultClick}
                    >
                      <div className="flex items-center gap-4">
                        <img
                          src={getBestThumbnail(results.topResult.thumbnails)}
                          alt={results.topResult.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-2xl object-cover bg-white/10 shadow-md group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-sky-200/80">
                            {results.topResult.type || 'Top Match'}
                          </p>
                          <h4 className="font-display text-lg font-bold text-white tracking-tight truncate mt-1">
                            {results.topResult.videoId
                              ? getSongDisplayMeta(results.topResult).title
                              : results.topResult.name}
                          </h4>
                          <p className="text-xs font-medium text-white/70 truncate mt-0.5">
                            {results.topResult.videoId
                              ? getSongDisplayMeta(results.topResult).artist
                              : results.topResult.artist?.name || DEFAULT_ARTIST_LABEL}
                          </p>
                        </div>
                        {results.topResult.videoId && (
                          <div className="w-10 h-10 rounded-full bg-white text-[#070a12] flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className={results.topResult ? 'lg:col-span-8' : 'lg:col-span-12'}>
                  <h3 className="font-display text-lg font-bold text-white mb-3">Songs</h3>
                  <div className="ios-glass rounded-3xl p-2 space-y-1">
                    {results.songs.slice(0, 6).map((song, i) => (
                      <SongRow
                        key={`search-song-row-${song.videoId || 'song'}-${i}`}
                        song={song}
                        index={i}
                        playlistContext={results.songs}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {filter === 'songs' && results.songs.length > 6 && (
                <div className="mt-8">
                  <h3 className="font-display text-lg font-bold text-white mb-4">More Songs</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    {results.songs.slice(6).map((song, i) => (
                      <SongCard
                        key={`search-more-song-${song.videoId || 'song'}-${i}`}
                        song={song}
                        playlistContext={results.songs}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {results.artists.length > 0 && (filter === 'all' || filter === 'artists') && (
            <div>
              <h3 className="font-display text-lg font-bold text-white mb-4">Artists</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.artists.slice(0, 6).map((artist, i) => (
                  <ArtistCard key={`search-artist-${artist.browseId || artist.artistId || 'artist'}-${i}`} artist={artist} />
                ))}
              </div>
            </div>
          )}

          {results.albums.length > 0 && (filter === 'all' || filter === 'albums') && (
            <div>
              <h3 className="font-display text-lg font-bold text-white mb-4">Albums</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.albums.slice(0, 6).map((album, i) => (
                  <AlbumCard key={`search-album-${album.browseId || album.albumId || 'album'}-${i}`} album={album} />
                ))}
              </div>
            </div>
          )}

          {results.playlists.length > 0 && (filter === 'all' || filter === 'playlists') && (
            <div>
              <h3 className="font-display text-lg font-bold text-white mb-4">Playlists</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.playlists.slice(0, 6).map((playlist, i) => (
                  <PlaylistCard key={`search-playlist-${playlist.browseId || playlist.playlistId || 'pl'}-${i}`} playlist={playlist} />
                ))}
              </div>
            </div>
          )}

          {results.songs.length === 0 &&
            results.artists.length === 0 &&
            results.albums.length === 0 &&
            results.playlists.length === 0 && (
              <div className="ios-glass rounded-3xl text-center py-20 text-white/50">
                <Music className="w-12 h-12 mx-auto mb-3 stroke-1 opacity-50" />
                <p className="text-base font-semibold text-white">No results found</p>
                <p className="text-xs text-white/50 mt-1">
                  Coba kata kunci lain seperti judul lagu, album, atau nama artis.
                </p>
              </div>
            )}
        </div>
      )}
    </div>
  );
};
