// Server-side High Accuracy Lyrics Resolution Engine
// Resolves synchronized (.lrc) and plain lyrics for global, Western, Indonesian, and Asian tracks

import { Client as LrcLibClient } from 'lrclib-api';
import { isSameVersion } from './version.js';

const lrclibClient = new LrcLibClient();

export interface LyricsResolutionResult {
  plainLyrics: string | null;
  syncedLyrics: string | null;
  trackName?: string;
  artistName?: string;
  source: 'lrclib_exact' | 'lrclib_search' | 'netease' | 'jiosaavn' | 'genius' | 'lyrist' | 'ytmusic' | 'none';
}

function isSoundtrackOrGenericArtist(rawArtist: string): boolean {
  return /(original\s*(motion\s*picture\s*)?soundtrack|\bost\b|various\s*artists|compilation|top\s*track|artis\s*tidak\s*diketahui|unknown)/i.test(
    rawArtist || ''
  );
}

function normalizeForCompare(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&amp;/g, '&')
    .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWords(text: string, minLen = 2): string[] {
  return normalizeForCompare(text)
    .split(' ')
    .filter((w) => w.length >= minLen);
}

function computeTitleScore(targetTitle: string, candTitle: string): number {
  const normTarget = normalizeForCompare(targetTitle);
  const normCand = normalizeForCompare(candTitle);
  if (!normTarget || !normCand) return -1;

  if (normTarget === normCand) return 45;

  const targetWords = getWords(targetTitle, 1);
  const candWords = getWords(candTitle, 1);
  if (targetWords.length === 0 || candWords.length === 0) return -1;

  const matched = targetWords.filter((w) => candWords.includes(w));
  const ratioTarget = matched.length / targetWords.length;
  const ratioCand = matched.length / candWords.length;

  // Exact word-set containment with very high overlap
  if (ratioTarget === 1 && ratioCand >= 0.6) return 38;
  if (ratioTarget >= 0.8 && ratioCand >= 0.5) return 30;
  if ((normCand.includes(normTarget) || normTarget.includes(normCand)) && ratioTarget >= 0.75) {
    return 28;
  }

  return -1;
}

function computeArtistScore(targetArtist: string, candArtist: string): number {
  if (!targetArtist || isSoundtrackOrGenericArtist(targetArtist)) return 0;
  const normTarget = normalizeForCompare(targetArtist);
  const normCand = normalizeForCompare(candArtist);
  if (!normTarget || !normCand) return 0;

  if (normTarget === normCand) return 35;
  if (normCand.includes(normTarget) || normTarget.includes(normCand)) return 26;

  const targetWords = getWords(targetArtist, 2);
  const candWords = getWords(candArtist, 2);
  if (targetWords.length === 0 || candWords.length === 0) return 0;

  const overlap = targetWords.filter((w) => candWords.includes(w));
  if (overlap.length > 0) {
    return Math.round(24 * (overlap.length / targetWords.length));
  }
  return -25;
}

function hasVersionMismatch(rawTargetTitle: string, rawCandTitle: string): boolean {
  const modifiers = ['remix', 'acoustic', 'live', 'sped up', 'slowed', 'instrumental', 'karaoke', 'cover'];
  const t = (rawTargetTitle || '').toLowerCase();
  const c = (rawCandTitle || '').toLowerCase();
  for (const mod of modifiers) {
    const tHas = t.includes(mod);
    const cHas = c.includes(mod);
    if (cHas && !tHas) return true;
  }
  return false;
}

/**
 * Strip timestamp tags and compare significant words between external lyrics and ground-truth lyrics
 */
export function verifyLyricsOverlap(candidateLyrics: string, groundTruthLyrics: string): boolean {
  if (!candidateLyrics || !groundTruthLyrics) return true;
  const cleanText = (s: string) =>
    s
      .replace(/\[\d{1,2}:\d{2}(?:[.:]\d{2,3})?\]/g, ' ')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ');

  const gtWords = Array.from(
    new Set(
      cleanText(groundTruthLyrics)
        .split(/\s+/)
        .filter((w) => w.length >= 4)
    )
  );
  if (gtWords.length < 4) return true;

  const candSet = new Set(
    cleanText(candidateLyrics)
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );

  let hits = 0;
  for (const w of gtWords) {
    if (candSet.has(w)) hits++;
  }
  const ratio = hits / gtWords.length;
  return hits >= 4 || ratio >= 0.22;
}

/**
 * Clean YouTube titles, channel names, and artist tags to extract precise track and artist names
 */
export function cleanMetadata(rawTitle: string, rawArtist: string): {
  cleanTitle: string;
  cleanArtist: string;
  primaryArtist: string;
  isWeakArtist: boolean;
  candidates: Array<{ title: string; artist: string }>;
} {
  let title = (rawTitle || '').trim();
  let artist = (rawArtist || '').trim();
  const isWeakArtist = isSoundtrackOrGenericArtist(artist);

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
    /\b(official\s*(music\s*)?video|official\s*audio|official\s*lyric\s*video|lyric\s*video|lyrics|audio|mv|visualizer|remastered|remaster|hd|4k|video clip|clip officiel|video klip|full audio|hq|original\s*soundtrack|ost)\b/gi;

  const sanitize = (text: string): string => {
    return text
      .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, ' ')
      .replace(clutterRegex, ' ')
      .replace(/["'`]/g, '')
      .replace(/[|/\\#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const cleanTitle = sanitize(extractedTitle) || sanitize(title) || title;
  const cleanArtistRaw = isWeakArtist ? '' : sanitize(artist) || sanitize(extractedArtist) || artist;
  const primaryArtist = cleanArtistRaw
    .split(/\s*(?:,|&|\bx\b|\bft\.?\b|\bfeat\.?\b|\bfeaturing\b|\bwith\b)\s*/i)[0]
    ?.trim() || '';

  const candidates: Array<{ title: string; artist: string }> = [];
  const pushUnique = (t: string, a: string) => {
    if (!t) return;
    if (!candidates.some((c) => c.title.toLowerCase() === t.toLowerCase() && c.artist.toLowerCase() === a.toLowerCase())) {
      candidates.push({ title: t, artist: a });
    }
  };

  if (cleanArtistRaw) pushUnique(cleanTitle, cleanArtistRaw);
  if (primaryArtist && primaryArtist !== cleanArtistRaw) pushUnique(cleanTitle, primaryArtist);

  if (extractedArtist && extractedTitle) {
    const sTitle = sanitize(extractedTitle);
    const sArtist = sanitize(extractedArtist);
    if (sTitle && sArtist) pushUnique(sTitle, sArtist);
    if (sArtist && sTitle) pushUnique(sArtist, sTitle);
  }

  if (isWeakArtist || !cleanArtistRaw) {
    pushUnique(cleanTitle, '');
  }

  return {
    cleanTitle,
    cleanArtist: cleanArtistRaw,
    primaryArtist,
    isWeakArtist,
    candidates,
  };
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
 * Fetch lyrics from LRCLIB with exact match and strictly verified candidate fallback
 */
export async function fetchLyricsFromLrcLib(
  title: string,
  artist: string,
  targetDuration?: number,
  groundTruthLyrics?: string | null
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, isWeakArtist, candidates } = cleanMetadata(title, artist);
  if (!cleanTitle) return null;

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
  // Lyrics of the right song but another length: usable as text, not as timed lines
  let textOnly: LyricsResolutionResult | null = null;

  const verifyExternalCandidate = (
    itemTitle: string,
    itemArtist: string,
    itemDuration: number | undefined,
    lyricsBody: string | undefined
  ): boolean => {
    if (!lyricsBody || lyricsBody.trim().length < 20) return false;
    if (computeTitleScore(cleanTitle, itemTitle) < 0) return false;
    if (hasVersionMismatch(title, itemTitle)) return false;

    if (targetDuration && targetDuration > 0 && itemDuration && itemDuration > 0) {
      if (Math.abs(itemDuration - targetDuration) > 25) return false;
    }

    if (groundTruthLyrics && !verifyLyricsOverlap(lyricsBody, groundTruthLyrics)) {
      return false;
    }

    if (!groundTruthLyrics && !isWeakArtist && cleanArtist) {
      if (computeArtistScore(cleanArtist, itemArtist) < 0) return false;
    }

    return true;
  };

  // 1. Exact LRCLIB lookup when artist is known and non-weak
  for (const cand of candidates) {
    if (!cand.title || !cand.artist || rateLimited) continue;

    const attempts: Array<{ withDuration: boolean }> =
      targetDuration && targetDuration > 0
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
          const lyricsBody = data.syncedLyrics || data.plainLyrics;
          const ok = verifyExternalCandidate(
            data.trackName || data.name || cand.title,
            data.artistName || cand.artist,
            data.duration,
            lyricsBody
          );
          if (ok && !(data.syncedLyrics && isSameVersion(data.duration, targetDuration))) {
            textOnly ||= {
              plainLyrics: data.plainLyrics || toPlainLyrics(data.syncedLyrics),
              syncedLyrics: null,
              trackName: data.trackName || data.name || cand.title,
              artistName: data.artistName || cand.artist,
              source: 'lrclib_exact',
            };
          } else if (ok) {
            return {
              plainLyrics: data.plainLyrics || null,
              syncedLyrics: data.syncedLyrics || null,
              trackName: data.trackName || data.name || cand.title,
              artistName: data.artistName || cand.artist,
              source: 'lrclib_exact',
            };
          }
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

  if (rateLimited) return textOnly;

  // 2. Multi-candidate structured & fallback search with strict scoring threshold
  const structuredQueries: Array<{ track_name: string; artist_name?: string }> = [];
  for (const cand of candidates) {
    if (!cand.title) continue;
    const q = { track_name: cand.title, artist_name: cand.artist || undefined };
    if (!structuredQueries.some((s) => s.track_name === q.track_name && s.artist_name === q.artist_name)) {
      structuredQueries.push(q);
    }
  }
  // Ensure title-only search is attempted when we have duration or ground-truth lyrics to verify
  if ((targetDuration && targetDuration > 0) || groundTruthLyrics) {
    if (!structuredQueries.some((s) => s.track_name === cleanTitle && !s.artist_name)) {
      structuredQueries.push({ track_name: cleanTitle });
    }
  }

  for (const sq of structuredQueries) {
    if (rateLimited) break;
    try {
      let searchUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(sq.track_name)}`;
      if (sq.artist_name) searchUrl += `&artist_name=${encodeURIComponent(sq.artist_name)}`;

      const res = await lrclibFetch(searchUrl, 3800);
      if (res.status === 429) {
        rateLimited = true;
        break;
      }

      if (res.ok) {
        const items: LrcLibTrack[] = await res.json();
        if (Array.isArray(items) && items.length > 0) {
          const ranked = rankLyricsResults(
            items,
            title,
            cleanTitle,
            cleanArtist,
            isWeakArtist,
            targetDuration,
            groundTruthLyrics
          );
          if (ranked && !(ranked.syncedLyrics && isSameVersion(ranked.duration, targetDuration))) {
            textOnly ||= {
              plainLyrics: ranked.plainLyrics || toPlainLyrics(ranked.syncedLyrics),
              syncedLyrics: null,
              trackName: ranked.trackName || ranked.name || cleanTitle,
              artistName: ranked.artistName || cleanArtist,
              source: 'lrclib_search',
            };
          } else if (ranked) {
            return {
              plainLyrics: ranked.plainLyrics || null,
              syncedLyrics: ranked.syncedLyrics || null,
              trackName: ranked.trackName || ranked.name || cleanTitle,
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

  if (!rateLimited && ((cleanArtist && !isWeakArtist) || (targetDuration && targetDuration > 0) || groundTruthLyrics)) {
    const freeTextQueries: string[] = [];
    if (cleanTitle && cleanArtist) freeTextQueries.push(`${cleanTitle} ${cleanArtist}`);
    if ((targetDuration && targetDuration > 0) || groundTruthLyrics) freeTextQueries.push(cleanTitle);

    for (const query of freeTextQueries) {
      try {
        const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
        const res = await lrclibFetch(searchUrl, 3800);
        if (res.status === 429) break;

        if (res.ok) {
          const items: LrcLibTrack[] = await res.json();
          if (Array.isArray(items) && items.length > 0) {
            const ranked = rankLyricsResults(
              items,
              title,
              cleanTitle,
              cleanArtist,
              isWeakArtist,
              targetDuration,
              groundTruthLyrics
            );
            if (ranked && !(ranked.syncedLyrics && isSameVersion(ranked.duration, targetDuration))) {
              textOnly ||= {
                plainLyrics: ranked.plainLyrics || toPlainLyrics(ranked.syncedLyrics),
                syncedLyrics: null,
                trackName: ranked.trackName || ranked.name || cleanTitle,
                artistName: ranked.artistName || cleanArtist,
                source: 'lrclib_search',
              };
            } else if (ranked) {
              return {
                plainLyrics: ranked.plainLyrics || null,
                syncedLyrics: ranked.syncedLyrics || null,
                trackName: ranked.trackName || ranked.name || cleanTitle,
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

  return textOnly;
}

function toPlainLyrics(synced?: string | null): string | null {
  const text = (synced || '').replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s?/g, '').trim();
  return text || null;
}

/**
 * Strictly score and rank LRCLIB search candidates. Rejects unrelated titles/durations.
 */
function rankLyricsResults(
  items: LrcLibTrack[],
  rawTargetTitle: string,
  targetTitle: string,
  targetArtist: string,
  isWeakArtist: boolean,
  targetDuration?: number,
  groundTruthLyrics?: string | null
): LrcLibTrack | null {
  const scored: Array<{ item: LrcLibTrack; score: number }> = [];

  for (const item of items) {
    if (item.instrumental) continue;
    const lyricsBody = item.syncedLyrics || item.plainLyrics || '';
    if (lyricsBody.trim().length < 25) continue;

    const itemTitle = item.trackName || item.name || '';
    const itemArtist = item.artistName || '';

    const titleScore = computeTitleScore(targetTitle, itemTitle);
    if (titleScore < 0) continue; // Reject unrelated titles immediately
    if (hasVersionMismatch(rawTargetTitle, itemTitle)) continue;

    let durationScore = 0;
    if (targetDuration && targetDuration > 0 && item.duration && item.duration > 0) {
      const diff = Math.abs(item.duration - targetDuration);
      if (diff > 28) continue; // Reject wrong song length / remix mismatch
      if (diff <= 2) durationScore = 34;
      else if (diff <= 4) durationScore = 25;
      else if (diff <= 12) durationScore = 14;
      else durationScore = 2;
    }

    const artistScore = isWeakArtist ? 0 : computeArtistScore(targetArtist, itemArtist);

    // If ground-truth lyrics from yt.getLyrics exist, enforce content overlap
    let groundTruthScore = 0;
    if (groundTruthLyrics) {
      if (!verifyLyricsOverlap(lyricsBody, groundTruthLyrics)) {
        continue;
      }
      groundTruthScore = 30;
    } else if (!isWeakArtist && targetArtist && artistScore < 0) {
      // Without ground-truth confirmation, reject candidates where artist actively mismatches
      // unless title + duration match almost identically
      if (!(titleScore === 45 && durationScore >= 25)) {
        continue;
      }
    } else if ((isWeakArtist || !targetArtist) && !groundTruthLyrics) {
      // Weak artist without ground-truth requires tight duration match
      if (durationScore < 14) continue;
    }

    let formatScore = 0;
    if (item.syncedLyrics && item.syncedLyrics.length > 50 && isSameVersion(item.duration, targetDuration)) {
      formatScore = 22;
    } else if (item.plainLyrics) {
      formatScore = 8;
    }

    const totalScore = titleScore + artistScore + durationScore + groundTruthScore + formatScore;
    if (totalScore >= 52) {
      scored.push({ item, score: totalScore });
    }
  }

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
 * Synchronized and plain lyrics from NetEase Cloud Music with strict title/artist/duration validation
 */
export async function fetchLyricsFromNetEase(
  title: string,
  artist: string,
  targetDuration?: number,
  groundTruthLyrics?: string | null
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, isWeakArtist } = cleanMetadata(title, artist);
  if (!cleanTitle) return null;

  const neHeaders = {
    Referer: 'https://music.163.com',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  };
  const neFetch = (url: string, timeoutMs: number) =>
    fetch(url, { headers: neHeaders, signal: AbortSignal.timeout(timeoutMs) });

  try {
    const query = cleanArtist && !isWeakArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
    const searchUrl = `https://music.163.com/api/search/get?type=1&s=${encodeURIComponent(
      query
    )}&limit=8&offset=0`;

    const searchRes = await neFetch(searchUrl, 3500);
    if (!searchRes.ok) return null;

    const searchData: { result?: { songs?: NetEaseSong[] } } = await searchRes.json();
    const songs = searchData?.result?.songs || [];
    if (songs.length === 0) return null;

    const scored: Array<{ song: NetEaseSong; score: number }> = [];

    for (const s of songs) {
      const sTitle = s.name || '';
      const sArtistStr = (s.artists || []).map((a) => a.name || '').join(', ');

      const titleScore = computeTitleScore(cleanTitle, sTitle);
      if (titleScore < 0) continue;
      if (hasVersionMismatch(title, sTitle)) continue;

      if (!isSameVersion((s.duration || 0) / 1000, targetDuration)) continue;

      let durationScore = 0;
      if (targetDuration && targetDuration > 0 && s.duration && s.duration > 0) {
        const diff = Math.abs(s.duration / 1000 - targetDuration);
        if (diff > 28) continue;
        if (diff <= 5) durationScore = 25;
        else if (diff <= 14) durationScore = 12;
      }

      const artistScore = isWeakArtist ? 0 : computeArtistScore(cleanArtist, sArtistStr);
      if (!isWeakArtist && cleanArtist && artistScore < 0 && !(titleScore === 45 && durationScore >= 25)) {
        continue;
      }
      if ((isWeakArtist || !cleanArtist) && durationScore < 12 && !groundTruthLyrics) {
        continue;
      }

      const total = titleScore + artistScore + durationScore;
      if (total >= 45) {
        scored.push({ song: s, score: total });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    for (const candidate of scored.slice(0, 3)) {
      const best = candidate.song;
      if (!best?.id) continue;

      const lyricUrl = `https://music.163.com/api/song/lyric?id=${best.id}&lv=1&kv=1&tv=-1`;
      const lyricRes = await neFetch(lyricUrl, 3500);
      if (!lyricRes.ok) continue;

      const lyricData: { lrc?: { lyric?: string } } = await lyricRes.json();
      const lrc = lyricData?.lrc?.lyric;
      if (!lrc || lrc.trim().length < 25) continue;

      if (groundTruthLyrics && !verifyLyricsOverlap(lrc, groundTruthLyrics)) {
        continue;
      }

      return {
        plainLyrics: null,
        syncedLyrics: lrc,
        trackName: best.name || cleanTitle,
        artistName: (best.artists || []).map((a) => a.name).join(', ') || cleanArtist,
        source: 'netease',
      };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Fetch lyrics from JioSaavn Lyrics API with strict verification
 */
export async function fetchLyricsFromJioSaavn(
  title: string,
  artist: string
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, isWeakArtist } = cleanMetadata(title, artist);
  if (!cleanTitle || isWeakArtist || !cleanArtist) return null;

  try {
    const query = `${cleanTitle} ${cleanArtist}`.trim();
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

    for (const song of results) {
      const songTitle = song.title || song.song || '';
      const songSingers = song.singers || song.primary_artists || '';

      if (computeTitleScore(cleanTitle, songTitle) < 28) continue;
      if (computeArtistScore(cleanArtist, songSingers) < 12) continue;

      if (song.has_lyrics === 'true' && song.id) {
        const lyricUrl = `https://www.jiosaavn.com/api.php?__call=lyrics.getLyrics&_format=json&lyrics_id=${song.id}`;
        const lyricRes = await fetch(lyricUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(3000),
        });

        if (lyricRes.ok) {
          const lyricData = await lyricRes.json();
          if (lyricData?.lyrics) {
            const formattedLyrics = lyricData.lyrics
              .replace(/<br\s*[\/]?>/gi, '\n')
              .replace(/&amp;/g, '&')
              .replace(/&quot;/g, '"')
              .replace(/&#039;/g, "'")
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .trim();

            if (formattedLyrics.length > 25) {
              return {
                plainLyrics: formattedLyrics,
                syncedLyrics: null,
                trackName: songTitle || cleanTitle,
                artistName: songSingers || cleanArtist,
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
  const { cleanTitle, cleanArtist, isWeakArtist } = cleanMetadata(title, artist);
  if (!cleanTitle || !cleanArtist || isWeakArtist) return null;

  try {
    const lyristUrl = `https://lyrist.vercel.app/api/${encodeURIComponent(cleanTitle)}/${encodeURIComponent(
      cleanArtist
    )}`;
    const lyristRes = await fetch(lyristUrl, { signal: AbortSignal.timeout(3000) });
    if (lyristRes.ok) {
      const data = await lyristRes.json();
      if (data?.lyrics && data.lyrics.trim().length > 25) {
        const rTitle = data.title || cleanTitle;
        const rArtist = data.artist || cleanArtist;
        if (computeTitleScore(cleanTitle, rTitle) >= 28 && computeArtistScore(cleanArtist, rArtist) >= 0) {
          return {
            plainLyrics: data.lyrics.trim(),
            syncedLyrics: null,
            trackName: rTitle,
            artistName: rArtist,
            source: 'lyrist',
          };
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const ovhUrl = `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(
      cleanTitle
    )}`;
    const ovhRes = await fetch(ovhUrl, { signal: AbortSignal.timeout(3000) });
    if (ovhRes.ok) {
      const data = await ovhRes.json();
      if (data?.lyrics && data.lyrics.trim().length > 25) {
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
const NEXADEV_MATCH_THRESHOLD = 46;
const NEXADEV_STRONG_MATCH = 65;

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
  targetArtist: string,
  isWeakArtist: boolean
): number {
  const tScore = computeTitleScore(targetTitle, resultTitle);
  if (tScore < 0) return -1;
  const aScore = isWeakArtist ? 10 : computeArtistScore(targetArtist, resultArtist);
  if (!isWeakArtist && targetArtist && aScore < 0) return -1;
  return tScore + aScore;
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
  artist: string,
  groundTruthLyrics?: string | null
): Promise<LyricsResolutionResult | null> {
  const { cleanTitle, cleanArtist, isWeakArtist, candidates } = cleanMetadata(title, artist);
  if (!cleanTitle || (isWeakArtist && !groundTruthLyrics)) return null;

  const searchQueries = Array.from(
    new Set(
      [
        cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle,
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
        const score = scoreGeniusMatch(parsed.title, parsed.artist, cleanTitle, cleanArtist, isWeakArtist);
        if (score > 0 && (!best || score > best.score)) {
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
    if (!cleaned || cleaned.length < 25) return null;
    if (groundTruthLyrics && !verifyLyricsOverlap(cleaned, groundTruthLyrics)) return null;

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
