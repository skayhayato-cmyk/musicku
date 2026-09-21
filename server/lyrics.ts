// Server-side High Accuracy Lyrics Resolution Engine
// Resolves synchronized (.lrc) and plain lyrics for global, Western, Indonesian, and Asian tracks

import { Client as LrcLibClient } from 'lrclib-api';

const lrclibClient = new LrcLibClient();

export interface LyricsResolutionResult {
  plainLyrics: string | null;
  syncedLyrics: string | null;
  trackName?: string;
  artistName?: string;
  source: 'lrclib_exact' | 'lrclib_search' | 'netease' | 'jiosaavn' | 'genius' | 'lyrist' | 'ytmusic' | 'none';
}

/**
 * Clean YouTube titles, channel names, and artist tags to extract precise track and artist names
 */
export function cleanMetadata(rawTitle: string, rawArtist: string): {
  cleanTitle: string;
  cleanArtist: string;
  candidates: Array<{ title: string; artist: string }>;
} {
  let title = (rawTitle || '').trim();
  let artist = (rawArtist || '').trim();

  // Strip YouTube channel noise and suffixes
  artist = artist
    .replace(/\s*-\s*topic$/i, '')
    .replace(/vevo$/i, '')
    .replace(/\s*official(\s*artist\s*channel)?$/i, '')
    .replace(/\s*records$/i, '')
    .trim();

  // Check if title has "Artist - Title" format common in YouTube uploads
  let extractedArtist = '';
  let extractedTitle = title;
  if (title.includes(' - ')) {
    const parts = title.split(' - ');
    if (parts.length === 2) {
      extractedArtist = parts[0].trim();
      extractedTitle = parts[1].trim();
    }
  }

  // Regex to remove common video/audio suffixes
  const clutterRegex =
    /\b(official\s*(music\s*)?video|official\s*audio|official\s*lyric\s*video|lyric\s*video|lyrics|audio|mv|visualizer|remastered|remaster|hd|4k|video clip|clip officiel|video klip|full audio|hq|live|acoustic|karaoke version)\b/gi;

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
  const cleanArtist = sanitize(artist) || sanitize(extractedArtist) || artist;

  const candidates: Array<{ title: string; artist: string }> = [];

  // Candidate 1: Standard cleaned title & artist
  if (cleanTitle) {
    candidates.push({ title: cleanTitle, artist: cleanArtist });
  }

  // Candidate 2: If title was "Artist - Song", try extracted pair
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
 * Fetch lyrics from LRCLIB with exact match and multi-candidate fuzzy fallback
 */
export async function fetchLyricsFromLrcLib(
  title: string,
  artist: string,
  targetDuration?: number
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, candidates } = cleanMetadata(title, artist);

  const LRCLIB_USER_AGENT = 'NexaMusic/1.0 (lyrics lookup engine)';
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
        const status =
          (err as { response?: { status?: number }; status?: number })?.response?.status ??
          (err as { status?: number })?.status;
        if (status === 429) {
          rateLimited = true;
          break;
        }
      }
    }
  }

  if (rateLimited) return null;

  // Multi-candidate search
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

      const res = await lrclibFetch(searchUrl, 3500);
      if (res.status === 429) {
        rateLimited = true;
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
        const res = await lrclibFetch(searchUrl, 3500);
        if (res.status === 429) {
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
        // try next
      }
    }
  }

  return null;
}

/**
 * Score and rank LRCLIB search candidates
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

    // Synced lyrics prioritized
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
        score += 30;
      } else if (itemArtist.includes(normArtist) || normArtist.includes(itemArtist)) {
        score += 18;
      }
    }

    // Duration match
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
  duration?: number;
  artists?: Array<{ name: string }>;
}

/**
 * Synchronized and plain lyrics from NetEase Cloud Music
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
    const searchUrl = `https://music.163.com/api/search/get?type=1&s=${encodeURIComponent(
      query
    )}&limit=8&offset=0`;

    const searchRes = await neFetch(searchUrl, 3500);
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

      if (normArtist && sArtists.some((a) => a === normArtist)) score += 30;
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
    const lyricRes = await neFetch(lyricUrl, 3500);
    if (!lyricRes.ok) return null;

    const lyricData: { lrc?: { lyric?: string }; klyric?: { lyric?: string } } = await lyricRes.json();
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

/**
 * Fetch lyrics from JioSaavn Lyrics API
 */
export async function fetchLyricsFromJioSaavn(
  title: string,
  artist: string
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist } = cleanMetadata(title, artist);
  if (!cleanTitle) return null;

  try {
    const query = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
    const searchUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&n=5&p=1&q=${encodeURIComponent(
      query
    )}`;

    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      },
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const results = data.results || [];
    if (results.length === 0) return null;

    const normTitle = cleanTitle.toLowerCase();
    const normArtist = cleanArtist.toLowerCase();

    for (const song of results) {
      const songTitle = (song.title || song.song || '').toLowerCase();
      const songSingers = (song.singers || song.primary_artists || '').toLowerCase();

      // Ensure at least a decent match with the title
      if (!songTitle.includes(normTitle) && !normTitle.includes(songTitle)) {
        continue;
      }

      if (song.has_lyrics === 'true' && song.id) {
        const lyricUrl = `https://www.jiosaavn.com/api.php?__call=lyrics.getLyrics&_format=json&lyrics_id=${song.id}`;
        const lyricRes = await fetch(lyricUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(3000),
        });

        if (lyricRes.ok) {
          const lyricData = await lyricRes.json();
          if (lyricData?.lyrics) {
            // Clean HTML tags and decode entities
            const formattedLyrics = lyricData.lyrics
              .replace(/<br\s*[\/]?>/gi, '\n')
              .replace(/&amp;/g, '&')
              .replace(/&quot;/g, '"')
              .replace(/&#039;/g, "'")
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .trim();

            if (formattedLyrics.length > 20) {
              return {
                plainLyrics: formattedLyrics,
                syncedLyrics: null,
                trackName: song.title || cleanTitle,
                artistName: song.singers || song.primary_artists || cleanArtist,
                source: 'jiosaavn',
              };
            }
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Fetch lyrics from Lyrist or Lyrics.ovh API
 */
export async function fetchLyricsFromLyricsOvh(
  title: string,
  artist: string
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist } = cleanMetadata(title, artist);
  if (!cleanTitle || !cleanArtist) return null;

  try {
    // 1. Try Lyrist API
    const lyristUrl = `https://lyrist.vercel.app/api/${encodeURIComponent(cleanTitle)}/${encodeURIComponent(
      cleanArtist
    )}`;
    const lyristRes = await fetch(lyristUrl, { signal: AbortSignal.timeout(3000) });
    if (lyristRes.ok) {
      const data = await lyristRes.json();
      if (data?.lyrics && data.lyrics.trim().length > 20) {
        return {
          plainLyrics: data.lyrics.trim(),
          syncedLyrics: null,
          trackName: data.title || cleanTitle,
          artistName: data.artist || cleanArtist,
          source: 'lyrist',
        };
      }
    }
  } catch {
    // ignore
  }

  try {
    // 2. Try Lyrics.ovh API
    const ovhUrl = `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(
      cleanTitle
    )}`;
    const ovhRes = await fetch(ovhUrl, { signal: AbortSignal.timeout(3000) });
    if (ovhRes.ok) {
      const data = await ovhRes.json();
      if (data?.lyrics && data.lyrics.trim().length > 20) {
        return {
          plainLyrics: data.lyrics.trim(),
          syncedLyrics: null,
          trackName: cleanTitle,
          artistName: cleanArtist,
          source: 'lyrist',
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Fetch plain lyrics via Genius search+scrape API
 */
const NEXADEV_LYRIC_ENDPOINT = 'https://api.nexadev.my.id/api/lyric';
const NEXADEV_MATCH_THRESHOLD = 30;
const NEXADEV_STRONG_MATCH = 40;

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

  text = text.replace(/\d*Embed\s*$/i, '');
  return text.trim();
}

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
      const url = `${NEXADEV_LYRIC_ENDPOINT}?q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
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
      // try next
    }
  }

  if (!best || best.score < NEXADEV_MATCH_THRESHOLD) return null;

  try {
    const lyricUrl = `${NEXADEV_LYRIC_ENDPOINT}?q=${encodeURIComponent(best.item.url)}`;
    const lyricRes = await fetch(lyricUrl, { signal: AbortSignal.timeout(4000) });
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
