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

const DEFAULT_ARTIST_LABEL = 'Artis Tidak Diketahui';

function stripEmojisAndTrim(text: unknown): string {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGenericArtistName(name?: string): boolean {
  const clean = (name || '').trim();
  if (!clean) return true;
  return /^(unknown(\s+artist)?|artis(\s+tidak\s+diketahui)?|top\s+track|nexamusic|nexa\s+music|various\s+artists|artist)$/i.test(
    clean
  );
}

function extractArtistObj(
  item: any,
  fallbackArtist?: { name: string; artistId?: string }
): { name: string; artistId?: string } {
  let primaryId: string | undefined;
  const names: string[] = [];

  if (Array.isArray(item?.artists) && item.artists.length > 0) {
    for (const a of item.artists) {
      if (a && typeof a === 'object') {
        const cleanName = stripEmojisAndTrim(a.name);
        if (cleanName && !isGenericArtistName(cleanName) && !names.includes(cleanName)) {
          names.push(cleanName);
          if (!primaryId && (a.artistId || a.browseId)) {
            primaryId = a.artistId || a.browseId;
          }
        }
      } else if (typeof a === 'string') {
        const cleanName = stripEmojisAndTrim(a);
        if (cleanName && !isGenericArtistName(cleanName) && !names.includes(cleanName)) {
          names.push(cleanName);
        }
      }
    }
  } else if (typeof item?.artists === 'string') {
    const cleanName = stripEmojisAndTrim(item.artists);
    if (cleanName && !isGenericArtistName(cleanName)) {
      names.push(cleanName);
    }
  }

  if (names.length === 0 && item?.artist) {
    if (typeof item.artist === 'object') {
      const cleanName = stripEmojisAndTrim(item.artist.name);
      if (cleanName && !isGenericArtistName(cleanName)) {
        names.push(cleanName);
        primaryId = item.artist.artistId || item.artist.browseId;
      }
    } else if (typeof item.artist === 'string') {
      const cleanName = stripEmojisAndTrim(item.artist);
      if (cleanName && !isGenericArtistName(cleanName)) {
        names.push(cleanName);
      }
    }
  }

  if (names.length === 0 && typeof item?.author === 'string') {
    const cleanName = stripEmojisAndTrim(item.author).replace(/\s*-\s*Topic$/i, '').trim();
    if (cleanName && !isGenericArtistName(cleanName)) {
      names.push(cleanName);
    }
  }

  if (names.length === 0 && fallbackArtist?.name && !isGenericArtistName(fallbackArtist.name)) {
    return {
      name: stripEmojisAndTrim(fallbackArtist.name),
      artistId: fallbackArtist.artistId,
    };
  }

  return {
    name: names.length > 0 ? names.join(', ') : DEFAULT_ARTIST_LABEL,
    ...(primaryId ? { artistId: primaryId } : {}),
  };
}

function normalizeTrackMetadata(
  item: any,
  fallbackArtist?: { name: string; artistId?: string },
  fallbackAlbum?: { name: string; albumId?: string }
) {
  if (!item || typeof item !== 'object') return item;

  let title = stripEmojisAndTrim(item.name || item.title || '') || 'Lagu Tanpa Judul';
  let artist = extractArtistObj(item, fallbackArtist);

  // If title has "Artist - Title" format and artist is still unknown/generic, split them cleanly
  if (isGenericArtistName(artist.name) && /\s+[-–—]\s+/.test(title)) {
    const parts = title.split(/\s+[-–—]\s+/);
    if (parts.length >= 2 && parts[0].trim() && parts.slice(1).join(' - ').trim()) {
      artist = { name: parts[0].trim(), ...(artist.artistId ? { artistId: artist.artistId } : {}) };
      title = parts.slice(1).join(' - ').trim();
    }
  }

  const albumName = stripEmojisAndTrim(item.album?.name || fallbackAlbum?.name || '');
  const albumId = item.album?.albumId || fallbackAlbum?.albumId;

  const thumbnails =
    Array.isArray(item.thumbnails) && item.thumbnails.length > 0
      ? item.thumbnails
      : typeof item.thumbnail === 'string' && item.thumbnail
      ? [{ url: item.thumbnail, width: 544, height: 544 }]
      : [];

  return {
    ...item,
    videoId: item.videoId || '',
    name: title,
    artist,
    ...(albumName ? { album: { name: albumName, ...(albumId ? { albumId } : {}) } } : {}),
    duration: typeof item.duration === 'number' ? item.duration : 0,
    thumbnails,
  };
}

function normalizeCollectionMetadata(item: any) {
  if (!item || typeof item !== 'object') return item;
  const cleanName = stripEmojisAndTrim(item.name || item.title || '');
  const extractedArtist =
    item.artist || item.artists
      ? extractArtistObj(item)
      : undefined;
  const cleanThumbnails =
    Array.isArray(item.thumbnails) && item.thumbnails.length > 0
      ? item.thumbnails
      : typeof item.thumbnail === 'string' && item.thumbnail
      ? [{ url: item.thumbnail, width: 544, height: 544 }]
      : [];

  const copy: any = {
    ...item,
    ...(cleanName ? { name: cleanName } : {}),
    thumbnails: cleanThumbnails,
  };

  if (extractedArtist && !isGenericArtistName(extractedArtist.name)) {
    copy.artist = extractedArtist;
  } else {
    delete copy.artist;
  }

  return copy;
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

  const normalizedSections = (homeSections || []).map((section: any) => ({
    ...section,
    title: stripEmojisAndTrim(section?.title || ''),
    contents: Array.isArray(section?.contents)
      ? section.contents.map((c: any) =>
          c?.videoId ? normalizeTrackMetadata(c) : normalizeCollectionMetadata(c)
        )
      : [],
  }));

  const dedupedSongs = dedupeBy(
    shuffle([...trendingSongs1, ...trendingSongs2]).map((s: any) => normalizeTrackMetadata(s)),
    (s: any) => s?.videoId
  );

  const dedupedPlaylists = dedupeBy(
    shuffle(popularPlaylists).map((p: any) => normalizeCollectionMetadata(p)),
    (p: any) => p?.playlistId || p?.browseId
  );

  const dedupedArtists = dedupeBy(
    shuffle(topArtists).map((a: any) => normalizeCollectionMetadata(a)),
    (a: any) => a?.artistId || a?.browseId
  );

  const result = {
    homeSections: normalizedSections,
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
  const deduped = dedupeBy(
    shuffle(songs).map((s: any) => normalizeTrackMetadata(s)),
    (s: any) => s?.videoId
  );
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
    const songs = dedupeBy(
      rawSongs.map((s: any) => normalizeTrackMetadata(s)),
      (s: any) => s?.videoId
    );
    const result = { songs, artists: [], albums: [], playlists: [] };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  if (type === 'artists') {
    const rawArtists = await yt.searchArtists(query);
    const artists = dedupeBy(
      rawArtists.map((a: any) => normalizeCollectionMetadata(a)),
      (a: any) => a?.browseId || a?.artistId
    );
    const result = { songs: [], artists, albums: [], playlists: [] };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  if (type === 'albums') {
    const rawAlbums = await yt.searchAlbums(query);
    const albums = dedupeBy(
      rawAlbums.map((al: any) => normalizeCollectionMetadata(al)),
      (al: any) => al?.browseId || al?.albumId
    );
    const result = { songs: [], artists: [], albums, playlists: [] };
    setCached(cacheKey, result, 5 * 60 * 1000);
    return result;
  }

  if (type === 'playlists') {
    const rawPlaylists = await yt.searchPlaylists(query);
    const playlists = dedupeBy(
      rawPlaylists.map((p: any) => normalizeCollectionMetadata(p)),
      (p: any) => p?.browseId || p?.playlistId
    );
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

  const songs = dedupeBy(
    rawSongs.map((s: any) => normalizeTrackMetadata(s)),
    (s: any) => s?.videoId
  );
  const artists = dedupeBy(
    rawArtists.map((a: any) => normalizeCollectionMetadata(a)),
    (a: any) => a?.browseId || a?.artistId
  );
  const albums = dedupeBy(
    rawAlbums.map((al: any) => normalizeCollectionMetadata(al)),
    (al: any) => al?.browseId || al?.albumId
  );
  const playlists = dedupeBy(
    rawPlaylists.map((p: any) => normalizeCollectionMetadata(p)),
    (p: any) => p?.browseId || p?.playlistId
  );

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
    song = searchRes[0] || { videoId, name: 'Lagu Tanpa Judul', artist: { name: DEFAULT_ARTIST_LABEL } };
  }

  const normalized = normalizeTrackMetadata(song);
  setCached(cacheKey, normalized, 30 * 60 * 1000);
  return normalized;
}

export async function handleUpNext(videoId: string) {
  if (!videoId) return { songs: [] };

  const cacheKey = `upnext:${videoId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  let songs: any[] = [];

  try {
    const upNexts = await yt.getUpNexts(videoId);
    songs = (upNexts || [])
      .filter((item: any) => item?.videoId && item.videoId !== videoId)
      .map((item: any) => normalizeTrackMetadata(item));
  } catch {
    const fallback = await handleRandomSongs().catch(() => ({ songs: [] }));
    songs = fallback.songs || [];
  }

  const result = { songs: dedupeBy(songs, (s: any) => s?.videoId).slice(0, 15) };
  setCached(cacheKey, result, 15 * 60 * 1000);
  return result;
}

export async function handleAlbum(albumId: string) {
  const cacheKey = `album:${albumId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  const album: any = await yt.getAlbum(albumId);
  const normalizedAlbum = normalizeCollectionMetadata(album);
  const fallbackArtist = normalizedAlbum?.artist;
  const fallbackAlbumObj = normalizedAlbum?.name
    ? { name: normalizedAlbum.name, albumId: normalizedAlbum.albumId || albumId }
    : undefined;
  const normalizedSongs = Array.isArray(album?.songs)
    ? album.songs.map((s: any) => normalizeTrackMetadata(s, fallbackArtist, fallbackAlbumObj))
    : [];
  const finalAlbum = { ...normalizedAlbum, songs: normalizedSongs };
  setCached(cacheKey, finalAlbum, 30 * 60 * 1000);
  return finalAlbum;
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

  const normalizedArtist = artist ? normalizeCollectionMetadata(artist) : null;
  const fallbackArtist = normalizedArtist?.name
    ? { name: normalizedArtist.name, artistId: normalizedArtist.artistId || artistId }
    : undefined;
  const normalizedSongs = (songs || []).map((s: any) => normalizeTrackMetadata(s, fallbackArtist));
  const normalizedAlbums = (albums || []).map((al: any) => normalizeCollectionMetadata(al));

  const result = { artist: normalizedArtist, songs: normalizedSongs, albums: normalizedAlbums };
  setCached(cacheKey, result, 30 * 60 * 1000);
  return result;
}

export async function handlePlaylist(playlistId: string) {
  const cleanId = (playlistId || '').trim();
  if (!cleanId) return { playlist: null, videos: [] };

  const cacheKey = `playlist:${cleanId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const yt = await getYTMusic();
  const idVariants = cleanId.startsWith('VL')
    ? [cleanId, cleanId.slice(2)]
    : [cleanId, `VL${cleanId}`];

  let rawPlaylist: any = null;
  let rawVideos: any[] = [];

  for (const variant of idVariants) {
    const [pl, vids] = await Promise.all([
      yt.getPlaylist(variant).catch(() => null),
      yt.getPlaylistVideos(variant).catch(() => []),
    ]);
    if (pl && !rawPlaylist) rawPlaylist = pl;
    if (Array.isArray(vids) && vids.length > rawVideos.length) {
      rawVideos = vids;
    }
    if (rawPlaylist && rawVideos.length > 0) break;
  }

  // Fallback for album-style playlist IDs (OLAK / MPREb) if playlist endpoints returned empty
  if ((!rawPlaylist || rawVideos.length === 0) && (cleanId.startsWith('OLAK') || cleanId.startsWith('MPREb'))) {
    try {
      const album: any = await yt.getAlbum(cleanId).catch(() => null);
      if (album && Array.isArray(album.songs) && album.songs.length > 0) {
        rawPlaylist = rawPlaylist || {
          type: 'PLAYLIST',
          playlistId: cleanId,
          name: album.name,
          artist: album.artist,
          thumbnails: album.thumbnails,
        };
        rawVideos = album.songs;
      }
    } catch {
      // ignore
    }
  }

  const normalizedVideos = dedupeBy(
    (rawVideos || [])
      .filter((v: any) => v && v.videoId)
      .map((v: any) => normalizeTrackMetadata(v)),
    (v: any) => v.videoId
  );

  let normalizedPlaylist = rawPlaylist ? normalizeCollectionMetadata(rawPlaylist) : null;
  if (!normalizedPlaylist && normalizedVideos.length > 0) {
    normalizedPlaylist = {
      type: 'PLAYLIST',
      playlistId: cleanId,
      name: 'Playlist Pilihan',
      thumbnails: normalizedVideos[0]?.thumbnails || [],
      videoCount: normalizedVideos.length,
    };
  } else if (normalizedPlaylist) {
    normalizedPlaylist = {
      ...normalizedPlaylist,
      playlistId: normalizedPlaylist.playlistId || cleanId,
      videoCount: Math.max(normalizedVideos.length, normalizedPlaylist.videoCount || 0),
    };
  }

  const result = { playlist: normalizedPlaylist, videos: normalizedVideos };
  if (normalizedPlaylist || normalizedVideos.length > 0) {
    setCached(cacheKey, result, 30 * 60 * 1000);
  }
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

  // Cache key includes title/artist/duration so retries with better metadata never hit stale misses
  const queryKey = `${title.toLowerCase()}|${artist.toLowerCase()}|${durationParam || 0}`;
  const cacheKey = `lyrics:v2:${videoId}:${queryKey}`;

  if (!force) {
    const cached = getCached(cacheKey);
    if (cached) return cached;
  }

  try {
    const yt = await getYTMusic();
    const isValidYtId = Boolean(videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId));

    let songDuration = durationParam && durationParam > 0 ? durationParam : undefined;

    // Fetch missing metadata/duration AND YouTube Music's own exact lyrics in parallel
    const [songInfoResult, ytLyricsRaw] = await Promise.all([
      isValidYtId && (!title || !artist || !songDuration)
        ? yt
            .getSong(videoId)
            .catch(() => yt.getVideo(videoId).catch(() => null))
        : Promise.resolve(null),
      isValidYtId ? yt.getLyrics(videoId).catch(() => null) : Promise.resolve(null),
    ]);

    if (songInfoResult) {
      const normalizedInfo = normalizeTrackMetadata(songInfoResult);
      title = title || normalizedInfo.name || '';
      if (!artist && normalizedInfo.artist?.name && !isGenericArtistName(normalizedInfo.artist.name)) {
        artist = normalizedInfo.artist.name;
      }
      if (!songDuration && typeof songInfoResult.duration === 'number' && songInfoResult.duration > 0) {
        songDuration = songInfoResult.duration;
      }
    }

    let ytLyrics: string | null = null;
    if (Array.isArray(ytLyricsRaw) && ytLyricsRaw.length > 0) {
      ytLyrics = ytLyricsRaw.join('\n').trim();
    } else if (typeof ytLyricsRaw === 'string' && ytLyricsRaw.trim().length > 20) {
      ytLyrics = ytLyricsRaw.trim();
    }

    // 1. High-Priority: Synchronized lyrics (LRCLIB), verified against duration & YouTube ground-truth
    const lrclibResult = await fetchLyricsFromLrcLib(title, artist, songDuration, ytLyrics).catch(() => null);
    const lrclibHasSynced = !!(lrclibResult && lrclibResult.syncedLyrics && lrclibResult.syncedLyrics.trim().length > 20);

    // 2. High-Priority: Synchronized lyrics (NetEase) for Asian/Indonesian and catalog tracks
    let neteaseResult: LyricsResolutionResult | null = null;
    if (!lrclibHasSynced) {
      neteaseResult = await fetchLyricsFromNetEase(title, artist, songDuration, ytLyrics).catch(() => null);
    }
    const neteaseHasSynced = !!(neteaseResult && neteaseResult.syncedLyrics && neteaseResult.syncedLyrics.trim().length > 20);

    let best: LyricsResolutionResult | null = null;

    if (lrclibHasSynced && lrclibResult) {
      best = lrclibResult;
    } else if (neteaseHasSynced && neteaseResult) {
      best = neteaseResult;
    } else if (ytLyrics && ytLyrics.length > 20) {
      // Exact official lyrics from YouTube Music for this specific videoId take precedence over un-synced guesses
      best = {
        plainLyrics: ytLyrics,
        syncedLyrics: null,
        trackName: title,
        artistName: artist,
        source: 'ytmusic',
      };
    } else {
      // 3. Fallback plain lyrics from strictly verified external providers
      if (lrclibResult && lrclibResult.plainLyrics && lrclibResult.plainLyrics.trim().length > 20) {
        best = lrclibResult;
      } else {
        const jiosaavnResult = await fetchLyricsFromJioSaavn(title, artist).catch(() => null);
        if (jiosaavnResult && jiosaavnResult.plainLyrics && jiosaavnResult.plainLyrics.trim().length > 20) {
          best = jiosaavnResult;
        } else {
          const geniusResult = await fetchLyricsFromGenius(title, artist, ytLyrics).catch(() => null);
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

    const result = {
      plainLyrics: best?.plainLyrics || ytLyrics || null,
      syncedLyrics: best?.syncedLyrics || null,
      trackName: best?.trackName || title || null,
      artistName: best?.artistName || artist || null,
      source: best?.source || (ytLyrics ? 'ytmusic' : 'none'),
    };

    const ttl = result.source === 'none' ? 3 * 60 * 1000 : 24 * 60 * 60 * 1000;
    setCached(cacheKey, result, ttl);
    return result;
  } catch (err) {
    console.error('Error fetching lyrics:', err);
    return { plainLyrics: null, syncedLyrics: null, source: 'none' };
  }
}
