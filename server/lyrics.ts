// Server-side High Accuracy Lyrics Resolution Engine
// Resolves synchronized (.lrc) and plain lyrics for global and Indonesian tracks

import { Client as LrcLibClient } from 'lrclib-api';

// Shared lrclib-api client used for exact-match lookups (/api/get equivalent).
// The fuzzy multi-candidate search fallback below still talks to LRCLIB's
// /api/search endpoint directly, since that isn't exposed by the package.
const lrclibClient = new LrcLibClient();

export interface LyricsResolutionResult {
  plainLyrics: string | null;
  syncedLyrics: string | null;
  trackName?: string;
  artistName?: string;
  source: 'genius' | 'lrclib_exact' | 'lrclib_search' | 'netease' | 'ytmusic' | 'none';
}

/**
 * Clean YouTube video titles and channel names to extract accurate track and artist names
 */
export function cleanMetadata(rawTitle: string, rawArtist: string): {
  cleanTitle: string;
  cleanArtist: string;
  candidates: Array<{ title: string; artist: string }>;
} {
  let title = (rawTitle || '').trim();
  let artist = (rawArtist || '').trim();

  // Strip YouTube "- Topic" channel suffix
  artist = artist.replace(/\s*-\s*topic$/i, '').trim();

  // Check if title has "Artist - Title" format (common on YouTube)
  let extractedArtist = '';
  let extractedTitle = title;
  if (title.includes(' - ')) {
    const parts = title.split(' - ');
    if (parts.length === 2) {
      extractedArtist = parts[0].trim();
      extractedTitle = parts[1].trim();
    }
  }

  // Regex to remove common YouTube title clutter
  const clutterRegex =
    /\b(official\s*(music\s*)?video|official\s*audio|official\s*lyric\s*video|lyric\s*video|lyrics|audio|mv|visualizer|remastered|hd|4k|video clip|clip officiel|video klip)\b/gi;

  const sanitize = (text: string): string => {
    return text
      .replace(clutterRegex, '')
      .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, '') // remove anything inside parentheses/brackets e.g. (Official Audio), [MV]
      .replace(/["'`]/g, '')
      .replace(/[|/\\#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const cleanTitle = sanitize(extractedTitle) || sanitize(title) || title;
  const cleanArtist = sanitize(extractedArtist) || sanitize(artist) || artist;

  const candidates: Array<{ title: string; artist: string }> = [];

  // Candidate 1: Standard cleaned title & artist
  if (cleanTitle) {
    candidates.push({ title: cleanTitle, artist: cleanArtist });
  }

  // Candidate 2: If title was "Artist - Song", also try extracted pair
  if (extractedArtist && extractedTitle) {
    const sTitle = sanitize(extractedTitle);
    const sArtist = sanitize(extractedArtist);
    if (sTitle && (sTitle !== cleanTitle || sArtist !== cleanArtist)) {
      candidates.push({ title: sTitle, artist: sArtist });
    }
  }

  // Candidate 3: Inverted "Title - Artist"
  if (extractedArtist && extractedTitle) {
    const sTitle = sanitize(extractedArtist);
    const sArtist = sanitize(extractedTitle);
    if (sTitle) {
      candidates.push({ title: sTitle, artist: sArtist });
    }
  }

  return { cleanTitle, cleanArtist, candidates };
}

interface LrcLibTrack {
  id: number;
  name?: string;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string;
  syncedLyrics?: string;
}

/**
 * Fetch lyrics from LRCLIB with multi-step fallback & fuzzy ranking
 */
export async function fetchLyricsFromLrcLib(
  title: string,
  artist: string,
  targetDuration?: number
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, candidates } = cleanMetadata(title, artist);

  const LRCLIB_USER_AGENT = 'NexaMusic/1.0 (self-hosted lyrics lookup)';
  const lrclibFetch = (url: string, timeoutMs: number) =>
    fetch(url, {
      headers: {
        'User-Agent': LRCLIB_USER_AGENT,
        'Lrclib-Client': LRCLIB_USER_AGENT,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

  let rateLimited = false;

  for (const cand of candidates) {
    if (!cand.title || rateLimited) continue;

    const attempts: Array<{ withDuration: boolean }> = targetDuration
      ? [{ withDuration: true }, { withDuration: false }]
      : [{ withDuration: false }];

    for (const attempt of attempts) {
      try {
        const query: { track_name: string; artist_name: string; duration?: number } = {
          track_name: cand.title,
          artist_name: cand.artist,
        };
        if (attempt.withDuration && targetDuration) {
          query.duration = Math.round(targetDuration);
        }

        // lrclib-api's Client wraps LRCLIB's /api/get exact-match lookup.
        const data: LrcLibTrack | null | undefined = await lrclibClient.findLyrics(query);

        if (data && (data.syncedLyrics || data.plainLyrics)) {
          return {
            plainLyrics: data.plainLyrics || null,
            syncedLyrics: data.syncedLyrics || null,
            trackName: data.trackName || cand.title,
            artistName: data.artistName || cand.artist,
            source: 'lrclib_exact',
          };
        }
      } catch (err: unknown) {
        const status = (err as { response?: { status?: number }; status?: number })?.response?.status
          ?? (err as { status?: number })?.status;
        if (status === 429) {
          rateLimited = true;
          console.warn('[LRCLIB] Rate limited (get) via lrclib-api client');
          break;
        }
        // not found / network / timeout error, try next attempt/candidate
      }
    }
  }

  if (rateLimited) return null;

  const structuredQueries: Array<{ track_name: string; artist_name?: string }> = [];
  for (const cand of candidates) {
    if (!cand.title) continue;
    const q = { track_name: cand.title, artist_name: cand.artist || undefined };
    if (!structuredQueries.some((s) => s.track_name === q.track_name && s.artist_name === q.artist_name)) {
      structuredQueries.push(q);
    }
  }

  const freeTextQueries: string[] = [];
  if (cleanTitle && cleanArtist) freeTextQueries.push(`${cleanTitle} ${cleanArtist}`);
  if (cleanTitle) freeTextQueries.push(cleanTitle);

  for (const sq of structuredQueries) {
    if (rateLimited) break;
    try {
      let searchUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(sq.track_name)}`;
      if (sq.artist_name) searchUrl += `&artist_name=${encodeURIComponent(sq.artist_name)}`;

      const res = await lrclibFetch(searchUrl, 4000);

      if (res.status === 429) {
        rateLimited = true;
        console.warn(`[LRCLIB] Rate limited (search), retry-after=${res.headers.get('Retry-After') || '?'}s`);
        break;
      }

      if (res.ok) {
        const items: LrcLibTrack[] = await res.json();
        if (Array.isArray(items) && items.length > 0) {
          const ranked = rankLyricsResults(items, cleanTitle, cleanArtist, targetDuration);
          if (ranked && (ranked.syncedLyrics || ranked.plainLyrics)) {
            return {
              plainLyrics: ranked.plainLyrics || null,
              syncedLyrics: ranked.syncedLyrics || null,
              trackName: ranked.trackName || cleanTitle,
              artistName: ranked.artistName || cleanArtist,
              source: 'lrclib_search',
            };
          }
        }
      }
    } catch {
      // try next query
    }
  }

  if (!rateLimited) {
    for (const query of freeTextQueries) {
      try {
        const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
        const res = await lrclibFetch(searchUrl, 4000);

        if (res.status === 429) {
          console.warn(`[LRCLIB] Rate limited (free-text search), retry-after=${res.headers.get('Retry-After') || '?'}s`);
          break;
        }

        if (res.ok) {
          const items: LrcLibTrack[] = await res.json();
          if (Array.isArray(items) && items.length > 0) {
            const ranked = rankLyricsResults(items, cleanTitle, cleanArtist, targetDuration);
            if (ranked && (ranked.syncedLyrics || ranked.plainLyrics)) {
              return {
                plainLyrics: ranked.plainLyrics || null,
                syncedLyrics: ranked.syncedLyrics || null,
                trackName: ranked.trackName || cleanTitle,
                artistName: ranked.artistName || cleanArtist,
                source: 'lrclib_search',
              };
            }
          }
        }
      } catch {
        // give up; caller falls back to ytmusic native lyrics
      }
    }
  }

  return null;
}

/**
 * Score and pick the best lyrics candidate
 */
function rankLyricsResults(
  items: LrcLibTrack[],
  targetTitle: string,
  targetArtist: string,
  targetDuration?: number
): LrcLibTrack | null {
  const normTitle = targetTitle.toLowerCase();
  const normArtist = targetArtist.toLowerCase();

  const scored = items.map((item) => {
    let score = 0;
    const itemTitle = (item.trackName || item.name || '').toLowerCase();
    const itemArtist = (item.artistName || '').toLowerCase();

    // Synced lyrics are overwhelmingly preferred
    if (item.syncedLyrics && item.syncedLyrics.length > 50) {
      score += 50;
    } else if (item.plainLyrics) {
      score += 15;
    }

    // Title match
    if (itemTitle === normTitle) {
      score += 35;
    } else if (itemTitle.includes(normTitle) || normTitle.includes(itemTitle)) {
      score += 20;
    }

    // Artist match
    if (normArtist && itemArtist) {
      if (itemArtist === normArtist) {
        score += 25;
      } else if (itemArtist.includes(normArtist) || normArtist.includes(itemArtist)) {
        score += 15;
      }
    }

    // Duration match (within 12 seconds is very likely the exact recording)
    if (targetDuration && item.duration) {
      const diff = Math.abs(item.duration - targetDuration);
      if (diff <= 5) score += 20;
      else if (diff <= 15) score += 10;
      else if (diff > 45) score -= 15;
    }

    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.item || null;
}

interface NetEaseSong {
  id: number;
  name: string;
  duration?: number; // ms
  artists?: Array<{ name: string }>;
}

/**
 * Fallback lyrics source: NetEase Cloud Music.
 *
 * LRCLIB's database skews heavily Western/English. NetEase's catalog and
 * synced-lyric (.lrc) database is much deeper for Asian/Indonesian pop,
 * so it's tried next when LRCLIB comes back empty. Uses NetEase's public
 * legacy JSON endpoints (no auth needed) — the same technique widely used
 * by open-source projects like Binaryify/NeteaseCloudMusicApi.
 */
export async function fetchLyricsFromNetEase(
  title: string,
  artist: string,
  targetDuration?: number
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist } = cleanMetadata(title, artist);
  if (!cleanTitle) return null;

  const neHeaders = {
    Referer: 'https://music.163.com',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  };
  const neFetch = (url: string, timeoutMs: number) =>
    fetch(url, { headers: neHeaders, signal: AbortSignal.timeout(timeoutMs) });

  try {
    const query = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
    // Note: the `/api/search/get/web` variant now returns AES-encrypted
    // anti-bot payloads. The legacy `/api/search/get` endpoint (no `/web`)
    // still returns plain JSON.
    const searchUrl = `https://music.163.com/api/search/get?type=1&s=${encodeURIComponent(
      query
    )}&limit=8&offset=0`;

    const searchRes = await neFetch(searchUrl, 4000);
    if (!searchRes.ok) return null;

    const searchData: { result?: { songs?: NetEaseSong[] } } = await searchRes.json();
    const songs = searchData?.result?.songs || [];
    if (songs.length === 0) return null;

    const normTitle = cleanTitle.toLowerCase();
    const normArtist = cleanArtist.toLowerCase();

    const scored = songs.map((s) => {
      let score = 0;
      const sTitle = (s.name || '').toLowerCase();
      const sArtists = (s.artists || []).map((a) => (a.name || '').toLowerCase());

      if (sTitle === normTitle) score += 35;
      else if (sTitle.includes(normTitle) || normTitle.includes(sTitle)) score += 20;

      if (normArtist && sArtists.some((a) => a === normArtist)) score += 25;
      else if (normArtist && sArtists.some((a) => a.includes(normArtist) || normArtist.includes(a)))
        score += 15;

      if (targetDuration && s.duration) {
        const diff = Math.abs(s.duration / 1000 - targetDuration);
        if (diff <= 5) score += 20;
        else if (diff <= 15) score += 10;
        else if (diff > 45) score -= 15;
      }

      return { song: s, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0]?.song;
    if (!best?.id) return null;

    const lyricUrl = `https://music.163.com/api/song/lyric?id=${best.id}&lv=1&kv=1&tv=-1`;
    const lyricRes = await neFetch(lyricUrl, 4000);
    if (!lyricRes.ok) return null;

    const lyricData: { lrc?: { lyric?: string } } = await lyricRes.json();
    const lrc = lyricData?.lrc?.lyric;
    if (!lrc || lrc.trim().length < 20) return null;

    return {
      plainLyrics: null,
      syncedLyrics: lrc,
      trackName: best.name || cleanTitle,
      artistName: (best.artists || []).map((a) => a.name).join(', ') || cleanArtist,
      source: 'netease',
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// NexaDev Genius lyrics source
//
// Two-step API hosted at api.nexadev.my.id:
//   1) GET /api/lyric?q=<search text>        -> list of { title, url } Genius hits
//   2) GET /api/lyric?q=<url-encoded genius url> -> { title, lyric } full page scrape
//
// This only returns plain (unsynced) text scraped from Genius, so it never
// sets syncedLyrics. It's tried first (see handleLyrics in handlers.ts); the
// LRCLIB/NetEase pipeline above remains as a fallback for songs Genius can't
// match confidently or for when synced lyrics matter more than coverage.
// ---------------------------------------------------------------------------

const NEXADEV_LYRIC_ENDPOINT = 'https://api.nexadev.my.id/api/lyric';
const NEXADEV_MATCH_THRESHOLD = 30; // minimum score to accept a search hit as "the song"
const NEXADEV_STRONG_MATCH = 40; // score at which we stop trying further search queries

interface NexaDevSearchItem {
  title: string;
  url: string;
}

interface NexaDevSearchResponse {
  status?: boolean;
  data?: NexaDevSearchItem[];
}

interface NexaDevLyricResponse {
  status?: boolean;
  data?: {
    title?: string;
    lyric?: string;
  };
}

function nexaDevFetch(q: string, timeoutMs: number) {
  const url = `${NEXADEV_LYRIC_ENDPOINT}?q=${encodeURIComponent(q)}`;
  return fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
}

// Genius result titles come back combined as "<Song Title> by <Artist(s)>".
function parseGeniusResultTitle(combined: string): { title: string; artist: string } {
  const idx = combined.indexOf(' by ');
  if (idx === -1) return { title: combined.trim(), artist: '' };
  return {
    title: combined.slice(0, idx).trim(),
    artist: combined.slice(idx + 4).trim(),
  };
}

function scoreGeniusMatch(
  resultTitle: string,
  resultArtist: string,
  targetTitle: string,
  targetArtist: string
): number {
  let score = 0;
  const rt = resultTitle.toLowerCase();
  const ra = resultArtist.toLowerCase();
  const tt = targetTitle.toLowerCase();
  const ta = targetArtist.toLowerCase();

  if (tt && rt === tt) score += 40;
  else if (tt && (rt.includes(tt) || tt.includes(rt))) score += 22;

  if (ta && ra) {
    if (ra === ta) score += 30;
    else if (ra.includes(ta) || ta.includes(ra)) score += 16;
  }

  return score;
}

// Genius pages get scraped into one long run-on string, e.g.:
//   "79 ContributorsTranslationsTürkçeItaliano<Title> Lyrics<description>… Read More <actual lyrics>"
// The real lyrics start right after the last "Read More" (song-description
// blurb), or — for songs with no blurb — right after the "<Title> Lyrics"
// marker near the start.
function cleanGeniusLyricText(raw: string): string {
  if (!raw) return '';
  let text = raw;

  const readMoreIdx = text.lastIndexOf('Read More');
  if (readMoreIdx !== -1) {
    text = text.slice(readMoreIdx + 'Read More'.length);
  } else {
    const lyricsMarker = text.indexOf('Lyrics');
    if (lyricsMarker !== -1 && lyricsMarker < 500) {
      text = text.slice(lyricsMarker + 'Lyrics'.length);
    }
  }

  // Strip the trailing Genius embed-widget id artifact, e.g. "...alone30Embed"
  text = text.replace(/\d*Embed\s*$/i, '');

  return text.trim();
}

/**
 * Fetch plain lyrics via the NexaDev Genius search+scrape API.
 */
export async function fetchLyricsFromGenius(
  title: string,
  artist: string
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, candidates } = cleanMetadata(title, artist);
  if (!cleanTitle) return null;

  const searchQueries = Array.from(
    new Set(
      [
        cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle,
        cleanTitle,
        ...candidates.map((c) => (c.artist ? `${c.title} ${c.artist}` : c.title)),
      ].filter(Boolean)
    )
  ).slice(0, 3);

  let best: { item: NexaDevSearchItem; score: number } | null = null;

  for (const q of searchQueries) {
    try {
      const res = await nexaDevFetch(q, 4000);
      if (!res.ok) continue;

      const json: NexaDevSearchResponse = await res.json();
      const items = Array.isArray(json?.data) ? json.data : [];

      for (const item of items) {
        if (!item?.title || !item?.url) continue;
        const parsed = parseGeniusResultTitle(item.title);
        const score = scoreGeniusMatch(parsed.title, parsed.artist, cleanTitle, cleanArtist);
        if (!best || score > best.score) {
          best = { item, score };
        }
      }

      if (best && best.score >= NEXADEV_STRONG_MATCH) break;
    } catch {
      // network/timeout error, try next query
    }
  }

  if (!best || best.score < NEXADEV_MATCH_THRESHOLD) return null;

  try {
    const lyricRes = await nexaDevFetch(best.item.url, 5000);
    if (!lyricRes.ok) return null;

    const lyricJson: NexaDevLyricResponse = await lyricRes.json();
    if (!lyricJson?.status || !lyricJson?.data?.lyric) return null;

    const cleaned = cleanGeniusLyricText(lyricJson.data.lyric);
    if (!cleaned || cleaned.length < 20) return null;

    const parsedBest = parseGeniusResultTitle(best.item.title);

    return {
      plainLyrics: cleaned,
      syncedLyrics: null,
      trackName: lyricJson.data.title || parsedBest.title || cleanTitle,
      artistName: parsedBest.artist || cleanArtist,
      source: 'genius',
    };
  } catch {
    return null;
  }
}
