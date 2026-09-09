import React, { useEffect, useState } from 'react';
import { useUIStore } from '../store/uiStore';
import { api, SearchResult } from '../lib/api';
import { SongCard } from '../components/cards/SongCard';
import { SongRow } from '../components/cards/SongRow';
import { AlbumCard } from '../components/cards/AlbumCard';
import { PlaylistCard } from '../components/cards/PlaylistCard';
import { ArtistCard } from '../components/cards/ArtistCard';
import { CardSkeleton, SongRowSkeleton } from '../components/ui/Skeleton';
import {
  Search as SearchIcon,
  Music,
  Disc,
  Radio,
  Users,
  Sparkles,
  Flame,
  Tv,
  Gamepad2,
  Headphones,
} from 'lucide-react';

const TRENDING_DISCOVER_TAGS = [
  { label: '🔥 Top 50 Global', query: 'Top 50 Global Hits' },
  { label: '✨ Pop Rising', query: 'Pop Hits 2026' },
  { label: '⚡ Hip-Hop & Rap', query: 'Hip Hop Rap Hits' },
  { label: '🌊 Chill R&B', query: 'Chill R&B Vibes' },
  { label: '🎧 Lo-Fi Beats', query: 'Lo-Fi Chill Beats' },
  { label: '💥 Dance & EDM', query: 'Dance Electronic Hits' },
  { label: '🎸 Indie & Alt', query: 'Indie Rock Essentials' },
  { label: '☕ Morning Acoustic', query: 'Acoustic Coffee Morning' },
  { label: '💪 Workout Energy', query: 'Workout Gym Motivation' },
  { label: '🌙 Deep Sleep', query: 'Deep Sleep Ambient Piano' },
];

const GENRE_CARDS = [
  {
    name: 'Top Hits & Viral',
    badge: 'Popular',
    color: 'from-zinc-700 via-zinc-800 to-black',
    query: 'Top Viral Hits',
    icon: Flame,
  },
  {
    name: 'Hip-Hop & Trap',
    badge: 'Trending',
    color: 'from-zinc-800 via-neutral-900 to-black',
    query: 'Hip Hop Trap Hits',
    icon: Radio,
  },
  {
    name: 'Global Pop',
    badge: 'Billboard',
    color: 'from-stone-700 via-zinc-800 to-zinc-950',
    query: 'Today Top Hits Pop',
    icon: Sparkles,
  },
  {
    name: 'R&B & Soul',
    badge: 'Groove',
    color: 'from-neutral-700 via-zinc-850 to-black',
    query: 'R&B Soul Classics',
    icon: Music,
  },
  {
    name: 'Lo-Fi & Study',
    badge: 'Relax',
    color: 'from-zinc-600 via-zinc-800 to-neutral-950',
    query: 'Lofi Hip Hop Study Beats',
    icon: Headphones,
  },
  {
    name: 'Electronic & Dance',
    badge: 'Club',
    color: 'from-stone-800 via-neutral-900 to-black',
    query: 'EDM Dance Party Hits',
    icon: Disc,
  },
  {
    name: 'Indie & Alternative',
    badge: 'Vibes',
    color: 'from-zinc-700 via-zinc-800 to-black',
    query: 'Indie Rock Alternative',
    icon: Music,
  },
  {
    name: 'Rock Classics',
    badge: 'Energy',
    color: 'from-neutral-800 via-zinc-900 to-black',
    query: 'Rock Classics and Anthems',
    icon: Disc,
  },
  {
    name: 'Acoustic & Folk',
    badge: 'Unplugged',
    color: 'from-stone-700 via-zinc-800 to-zinc-950',
    query: 'Acoustic Folk Coffee',
    icon: Music,
  },
  {
    name: 'Gaming & Beats',
    badge: 'Focus',
    color: 'from-zinc-750 via-zinc-850 to-black',
    query: 'Gaming Synthwave Beats',
    icon: Gamepad2,
  },
  {
    name: 'Workout Motivation',
    badge: 'Beast Mode',
    color: 'from-stone-800 via-neutral-900 to-black',
    query: 'Workout Gym Beast Mode Music',
    icon: Flame,
  },
  {
    name: 'Deep Sleep & Chill',
    badge: 'Night',
    color: 'from-zinc-800 via-zinc-900 to-black',
    query: 'Deep Sleep Ambient Sound',
    icon: Headphones,
  },
];

export const Search: React.FC = () => {
  const { searchQuery, setSearchQuery } = useUIStore();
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

  return (
    <div className="space-y-8 pb-20">
      {/* iOS Segmented Filter Capsule */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <div className="flex items-center p-1 bg-white/[0.06] backdrop-blur-xl border border-white/10 rounded-full shadow-inner">
          {filterButtons.map((btn) => {
            const isSelected = filter === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => setFilter(btn.id as any)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 whitespace-nowrap active:scale-95 ${
                  isSelected
                    ? 'bg-white text-black shadow-md font-bold'
                    : 'text-white/70 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* When no search query: Anime Spotlight + Browse All Genres */}
      {!searchQuery.trim() && (
        <div className="space-y-8">
          {/* Quick Discovery Tags */}
          <div className="ios-glass p-5 rounded-3xl border border-white/10 shadow-xl relative overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold text-white tracking-tight">
                  Pencarian Populer & Mood
                </h3>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/20 text-white border border-white/30">
                Sedang Tren
              </span>
            </div>
            <p className="text-xs text-white/60 mb-3.5">
              Jelajahi lagu viral, ketukan santai lo-fi, dan playlist terpopuler:
            </p>
            <div className="flex flex-wrap gap-2">
              {TRENDING_DISCOVER_TAGS.map((tag) => (
                <button
                  key={tag.query}
                  onClick={() => setSearchQuery(tag.query)}
                  className="ios-pill px-3.5 py-1.5 rounded-full text-xs font-medium text-white/90 hover:text-white transition-all active:scale-95 flex items-center gap-1.5"
                >
                  <span>{tag.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Genre & Mood Cards Grid */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-5 h-5 text-white" />
              <h2 className="text-xl font-bold text-white tracking-tight">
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
                    className={`group relative h-36 rounded-2xl p-4 bg-gradient-to-br ${genre.color} cursor-pointer overflow-hidden shadow-lg transition-all duration-300 hover:scale-[1.03] active:scale-95 border border-white/10`}
                  >
                    <div className="flex items-start justify-between">
                      <h3 className="font-bold text-sm sm:text-base text-white leading-snug drop-shadow-sm pr-1">
                        {genre.name}
                      </h3>
                    </div>

                    <span className="inline-block mt-1 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-black/25 text-white/90 backdrop-blur-sm">
                      {genre.badge}
                    </span>

                    <div className="absolute -bottom-2 -right-2 w-16 h-16 rounded-2xl bg-black/20 rotate-12 flex items-center justify-center text-white/30 group-hover:scale-110 group-hover:text-white/50 transition-all">
                      <Icon className="w-8 h-8" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Loading Skeleton state */}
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

      {/* Search Results Display */}
      {!loading && results && (
        <div className="space-y-10">
          {/* Top Result + Songs Section */}
          {results.songs.length > 0 && (filter === 'all' || filter === 'songs') && (
            <div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Top Best Match Card */}
                {results.topResult && (
                  <div className="lg:col-span-4">
                    <h3 className="text-lg font-bold text-white mb-3">Top Result</h3>
                    <div
                      className="ios-glass-card p-5 rounded-3xl cursor-pointer group"
                      onClick={() => {
                        if (results.topResult?.type === 'song') {
                          // Play top song
                        }
                      }}
                    >
                      <div className="flex items-center gap-4">
                        <img
                          src={
                            results.topResult.thumbnails?.[results.topResult.thumbnails.length - 1]?.url || ''
                          }
                          alt={results.topResult.name}
                          className="w-20 h-20 rounded-2xl object-cover bg-[#242424] shadow-md group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/30">
                            {results.topResult.type}
                          </span>
                          <h4 className="text-lg font-bold text-white truncate mt-1 group-hover:text-zinc-200 transition-colors">
                            {results.topResult.name}
                          </h4>
                          <p className="text-xs text-white/60 truncate mt-0.5">
                            {results.topResult.artist?.name || 'Artist'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Song Rows */}
                <div className={results.topResult ? 'lg:col-span-8' : 'lg:col-span-12'}>
                  <h3 className="text-lg font-bold text-white mb-3">Songs</h3>
                  <div className="space-y-1">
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

              {/* Grid of more songs if filtering specifically by Songs */}
              {filter === 'songs' && results.songs.length > 6 && (
                <div className="mt-8">
                  <h3 className="text-lg font-bold text-white mb-4">More Songs</h3>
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

          {/* Artists Section */}
          {results.artists.length > 0 && (filter === 'all' || filter === 'artists') && (
            <div>
              <h3 className="text-lg font-bold text-white mb-4">Artists</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.artists.slice(0, 6).map((artist, i) => (
                  <ArtistCard key={`search-artist-${artist.browseId || artist.artistId || 'artist'}-${i}`} artist={artist} />
                ))}
              </div>
            </div>
          )}

          {/* Albums Section */}
          {results.albums.length > 0 && (filter === 'all' || filter === 'albums') && (
            <div>
              <h3 className="text-lg font-bold text-white mb-4">Albums</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.albums.slice(0, 6).map((album, i) => (
                  <AlbumCard key={`search-album-${album.browseId || album.albumId || 'album'}-${i}`} album={album} />
                ))}
              </div>
            </div>
          )}

          {/* Playlists Section */}
          {results.playlists.length > 0 && (filter === 'all' || filter === 'playlists') && (
            <div>
              <h3 className="text-lg font-bold text-white mb-4">Playlists</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {results.playlists.slice(0, 6).map((playlist, i) => (
                  <PlaylistCard key={`search-playlist-${playlist.browseId || playlist.playlistId || 'pl'}-${i}`} playlist={playlist} />
                ))}
              </div>
            </div>
          )}

          {/* Empty Results state */}
          {results.songs.length === 0 &&
            results.artists.length === 0 &&
            results.albums.length === 0 &&
            results.playlists.length === 0 && (
              <div className="text-center py-20 text-white/50">
                <Music className="w-12 h-12 mx-auto mb-3 stroke-1 opacity-50" />
                <p className="text-base font-semibold text-white">No results found</p>
                <p className="text-xs text-white/40 mt-1">
                  Try searching with different keywords like song titles, anime names, or artists.
                </p>
              </div>
            )}
        </div>
      )}
    </div>
  );
};
