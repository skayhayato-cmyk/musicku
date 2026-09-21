// Framework-agnostic request handlers.
// These contain the actual business logic and are called from:
//  - server/routes/*.ts (Express, used by `npm run dev` / `npm start`)
//  - api/*.ts (Vercel serverless functions, used on Vercel deployments)
// Keeping the logic here means both environments always behave identically.

import { getYTMusic, getCached, setCached } from './ytmusic.js';
import {
  fetchLyricsFromLrcLib,
  fetchLyricsFromNetEase,
  fetchLyricsFromJioSaavn,
  fetchLyricsFromLyricsOvh,
  fetchLyricsFromGenius,
  LyricsResolutionResult,
} from './lyrics.js';

export const RANDOM_QUERIES = [
  'Top 50 Hits Indonesia',
  'Shayne Ward Until You',
  'Viral TikTok Hits 2026',
  'Pop Hits Internasional',
  'Acoustic Chill Hits',
  'Lagu Galau Indonesia Hits',
  'R&B Chill Vibes',
  '2000s Pop Classics Nostalgia',
  'Ed Sheeran Bruno Mars Coldplay',
  'Mahalini Tulus Bernadya Nadin',
  'Global Viral Top 50',
];

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function dedupeBy<T>(arr: T[], keyFn: (item: T) => any): T[] {
  const seen = new Set();
  return arr.filter((item) => {
    const key = keyFn(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function handleHome(isRefresh: boolean) {
  const cacheKey = isRefresh ? `home:sections:${Math.floor(Date.now() / 30000)}` : 'home:sections';
  const cached = getCached(cacheKey);
  if (cached && !isRefresh) return cached;

  const yt = await getYTMusic();

  const shuffledQueries = shuffle(RANDOM_QUERIES);
  const query1 = shuffledQueries[0] || 'Top 50 Hits';
  const query2 = shuffledQueries[1] || 'Viral Hits 2026';

  const [homeSections, trendingSongs1, trendingSongs2, popularPlaylists, topArtists] =
    await Promise.all([
      yt.getHomeSections().catch(() => []),
      yt.searchSongs(query1).catch(() => []),
      yt.searchSongs(query2).catch(() => []),
      yt.searchPlaylists('Top Hits 2026').catch(() => []),
      yt.searchArtists('Pop Artists').catch(() => []),
    ]);

  const dedupedSongs = dedupeBy(
    shuffle([...trendingSongs1, ...trendingSongs2]),
    (s: any) => s?.videoId
  );

  const dedupedPlaylists = dedupeBy(
    shuffle(popularPlaylists),
    (p: any) => p?.playlistId || p?.browseId
  );

  const dedupedArtists = dedupeBy(
    shuffle(topArtists),
    (a: any) => a?.artistId || a?.browseId
  );

  const result = {
    homeSections,
    trendingSongs: dedupedSongs.slice(0, 20),
    popularPlaylists: dedupedPlaylists.slice(0, 12),
    topArtists: dedupedArtists.slice(0, 10),
  };

  setCached(cacheKey, result, isRefresh ? 30 * 1000 : 3 * 60 * 1000);
  return result;
}

export async function handleRandomSongs() {
  const yt = await getYTMusic();
  const shuffledQueries = shuffle(RANDOM_QUERIES);
  const query = shuffledQueries[0] || 'Top Hits 2026';
  const songs = await yt.searchSongs(query).catch(() => []);
  const deduped = dedupeBy(shuffle(songs), (s: any) => s?.videoId);
  return { songs: deduped.slice(0, 15) };
}

export async function handleSuggestions(query: string) {
  if (!query) return { suggestions: [] };

  const cacheKey = `suggestions:${query.toLowerCase()}`;
  const cached = getCached<string[]>(cacheKey);
  if (cached) return { suggestions: cached };

  const yt = await getYTMusic();
  const suggestions = await yt.getSearchSuggestions(query);
  setCached(cacheKey, suggestions, 10 * 60 * 1000);
  return { suggestions };
}

export async function handleSearch(query: string, type: string) {
  if (!query) return { songs: [], artists: [], albums: [], playlists: [] };

  const cacheKey = `search:${type}:${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();

  if (type === 'songs') {
    const rawSongs = await yt.searchSongs(query);
    const songs = dedupeBy(rawSongs, (s: any) => s?.videoId);
    const result = { songs, artists: [], albums: [], playlists: [] };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  if (type === 'artists') {
    const rawArtists = await yt.searchArtists(query);
    const artists = dedupeBy(rawArtists, (a: any) => a?.browseId || a?.artistId);
    const result = { songs: [], artists, albums: [], playlists: [] };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  if (type === 'albums') {
    const rawAlbums = await yt.searchAlbums(query);
    const albums = dedupeBy(rawAlbums, (al: any) => al?.browseId || al?.albumId);
    const result = { songs: [], artists: [], albums, playlists: [] };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  if (type === 'playlists') {
    const rawPlaylists = await yt.searchPlaylists(query);
    const playlists = dedupeBy(rawPlaylists, (p: any) => p?.browseId || p?.playlistId);
    const result = { songs: [], artists: [], albums: [], playlists };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  const [rawSongs, rawArtists, rawAlbums, rawPlaylists] = await Promise.all([
    yt.searchSongs(query).catch(() => []),
    yt.searchArtists(query).catch(() => []),
    yt.searchAlbums(query).catch(() => []),
    yt.searchPlaylists(query).catch(() => []),
  ]);

  const songs = dedupeBy(rawSongs, (s: any) => s?.videoId);
  const artists = dedupeBy(rawArtists, (a: any) => a?.browseId || a?.artistId);
  const albums = dedupeBy(rawAlbums, (al: any) => al?.browseId || al?.albumId);
  const playlists = dedupeBy(rawPlaylists, (p: any) => p?.browseId || p?.playlistId);

  const result = { songs, artists, albums, playlists };
  setCached(cacheKey, result, 5 * 60 * 1000);
  return result;
}

export async function handleSong(videoId: string) {
  const cacheKey = `song:${videoId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  let song: any = null;
  try {
    song = await yt.getSong(videoId);
  } catch {
    const searchRes = await yt.searchSongs(videoId).catch(() => []);
    song = searchRes[0] || { videoId, name: 'Track', artist: { name: 'Unknown' } };
  }

  setCached(cacheKey, song, 30 * 60 * 1000);
  return song;
}

export async function handleAlbum(albumId: string) {
  const cacheKey = `album:${albumId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  const album = await yt.getAlbum(albumId);
  setCached(cacheKey, album, 30 * 60 * 1000);
  return album;
}

export async function handleArtist(artistId: string) {
  const cacheKey = `artist:${artistId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  const [artist, songs, albums] = await Promise.all([
    yt.getArtist(artistId).catch(() => null),
    yt.getArtistSongs(artistId).catch(() => []),
    yt.getArtistAlbums(artistId).catch(() => []),
  ]);

  const result = { artist, songs, albums };
  setCached(cacheKey, result, 30 * 60 * 1000);
  return result;
}

export async function handlePlaylist(playlistId: string) {
  const cacheKey = `playlist:${playlistId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  const [playlist, videos] = await Promise.all([
    yt.getPlaylist(playlistId).catch(() => null),
    yt.getPlaylistVideos(playlistId).catch(() => []),
  ]);

  const result = { playlist, videos };
  setCached(cacheKey, result, 30 * 60 * 1000);
  return result;
}

export async function handleLyrics(
  videoId: string,
  titleParam: string,
  artistParam: string,
  durationParam?: number,
  force = false
) {
  let title = (titleParam || '').trim();
  let artist = (artistParam || '').trim();

  // Cache key MUST include the title/artist query, not just videoId.
  // Otherwise a "Coba Lagi" retry or a corrected "Cari Lirik Manual" query
  // would just hit the previous (possibly failed) cached result and never
  // actually re-attempt the lookup with the new/better metadata.
  const queryKey = `${title.toLowerCase()}|${artist.toLowerCase()}`;
  const cacheKey = `lyrics:${videoId}:${queryKey}`;

  if (!force) {
    const cached = getCached(cacheKey);
    if (cached) return cached;
  }

  try {
    const yt = await getYTMusic();

    let songDuration = durationParam;
    if (!title || !artist) {
      try {
        const songInfo = await yt.getSong(videoId);
        if (songInfo) {
          title = title || songInfo.name || '';
          artist = artist || songInfo.artist?.name || '';
          if (!songDuration && typeof songInfo.duration === 'number') {
            songDuration = songInfo.duration;
          }
        }
      } catch {
        // ignore
      }
    }

    // 1. High-Priority: Synchronized lyrics (LRCLIB)
    const lrclibResult = await fetchLyricsFromLrcLib(title, artist, songDuration).catch(() => null);
    const lrclibHasSynced = !!(lrclibResult && lrclibResult.syncedLyrics && lrclibResult.syncedLyrics.trim().length > 20);

    // 2. High-Priority: Synchronized lyrics (NetEase) for Asian/Indonesian and catalog tracks
    let neteaseResult: LyricsResolutionResult | null = null;
    if (!lrclibHasSynced) {
      neteaseResult = await fetchLyricsFromNetEase(title, artist, songDuration).catch(() => null);
    }
    const neteaseHasSynced = !!(neteaseResult && neteaseResult.syncedLyrics && neteaseResult.syncedLyrics.trim().length > 20);

    let best: LyricsResolutionResult | null = null;

    if (lrclibHasSynced && lrclibResult) {
      best = lrclibResult;
    } else if (neteaseHasSynced && neteaseResult) {
      best = neteaseResult;
    } else {
      // 3. Check plain from LRCLIB, then JioSaavn, Genius, NetEase, LyricsOvh
      if (lrclibResult && lrclibResult.plainLyrics && lrclibResult.plainLyrics.trim().length > 20) {
        best = lrclibResult;
      } else {
        const jiosaavnResult = await fetchLyricsFromJioSaavn(title, artist).catch(() => null);
        if (jiosaavnResult && jiosaavnResult.plainLyrics && jiosaavnResult.plainLyrics.trim().length > 20) {
          best = jiosaavnResult;
        } else {
          const geniusResult = await fetchLyricsFromGenius(title, artist).catch(() => null);
          if (geniusResult && geniusResult.plainLyrics && geniusResult.plainLyrics.trim().length > 20) {
            best = geniusResult;
          } else if (neteaseResult && neteaseResult.plainLyrics && neteaseResult.plainLyrics.trim().length > 20) {
            best = neteaseResult;
          } else {
            const ovhResult = await fetchLyricsFromLyricsOvh(title, artist).catch(() => null);
            if (ovhResult && ovhResult.plainLyrics && ovhResult.plainLyrics.trim().length > 20) {
              best = ovhResult;
            }
          }
        }
      }
    }

    let ytLyrics: string | null = null;
    if (!best) {
      try {
        const raw = await yt.getLyrics(videoId);
        if (Array.isArray(raw)) {
          ytLyrics = raw.join('\n');
        } else if (typeof raw === 'string') {
          ytLyrics = raw;
        }
      } catch {
        // ignore
      }
    }

    const result = {
      plainLyrics: best?.plainLyrics || ytLyrics || null,
      syncedLyrics: best?.syncedLyrics || null,
      trackName: best?.trackName || title || null,
      artistName: best?.artistName || artist || null,
      source: best?.source || (ytLyrics ? 'ytmusic' : 'none'),
    };

    // Successful matches are cached for a full day (they won't change).
    // Failed lookups ("none") are cached only briefly so a transient
    // LRCLIB timeout/rate-limit doesn't permanently block this exact
    // query from ever being retried.
    const ttl = result.source === 'none' ? 5 * 60 * 1000 : 24 * 60 * 60 * 1000;
    setCached(cacheKey, result, ttl);
    return result;
  } catch (err) {
    console.error('Error fetching lyrics:', err);
    return { plainLyrics: null, syncedLyrics: null, source: 'none' };
  }
}
