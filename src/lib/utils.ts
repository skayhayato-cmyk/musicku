import { Thumbnail, SyncedLyricLine, Song } from '../types';
import defaultCoverImg from '../assets/images/liquid_glass_cover_1796860795173.jpg';

export const DEFAULT_COVER_IMAGE = defaultCoverImg;
export const DEFAULT_TRACK_TITLE = 'Lagu Tanpa Judul';
export const DEFAULT_ARTIST_LABEL = 'Artis Tidak Diketahui';

export function stripEmojis(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isGenericArtistLabel(name?: string | null): boolean {
  const clean = (name || '').trim();
  if (!clean) return true;
  return /^(unknown(\s+artist)?|artis(\s+tidak\s+diketahui)?|top\s+track|nexamusic|nexa\s+music|various\s+artists|artist)$/i.test(
    clean
  );
}

export function normalizeSong(raw: Partial<Song> & Record<string, any>): Song {
  let title = stripEmojis(decodeHtmlEntities(String(raw?.name || raw?.title || ''))) || DEFAULT_TRACK_TITLE;

  let rawArtistName = '';
  let artistId: string | undefined;

  if (Array.isArray(raw?.artists) && raw.artists.length > 0) {
    const names: string[] = [];
    for (const a of raw.artists) {
      const n = stripEmojis(decodeHtmlEntities(typeof a === 'object' ? a?.name || '' : String(a || '')));
      if (n && !isGenericArtistLabel(n) && !names.includes(n)) {
        names.push(n);
        if (!artistId && typeof a === 'object') {
          artistId = a?.artistId || a?.browseId;
        }
      }
    }
    rawArtistName = names.join(', ');
  } else if (typeof raw?.artists === 'string') {
    const n = stripEmojis(decodeHtmlEntities(raw.artists));
    if (n && !isGenericArtistLabel(n)) {
      rawArtistName = n;
    }
  }

  if (!rawArtistName && raw?.artist) {
    if (typeof raw.artist === 'object') {
      rawArtistName = stripEmojis(decodeHtmlEntities(raw.artist.name || ''));
      artistId = raw.artist.artistId || artistId;
    } else if (typeof raw.artist === 'string') {
      rawArtistName = stripEmojis(decodeHtmlEntities(raw.artist));
    }
  }

  if (isGenericArtistLabel(rawArtistName) && /\s+[-–—]\s+/.test(title)) {
    const parts = title.split(/\s+[-–—]\s+/);
    if (parts.length >= 2 && parts[0].trim() && parts.slice(1).join(' - ').trim()) {
      rawArtistName = parts[0].trim();
      title = parts.slice(1).join(' - ').trim();
    }
  }

  const finalArtistName = isGenericArtistLabel(rawArtistName)
    ? DEFAULT_ARTIST_LABEL
    : rawArtistName;

  const albumName = stripEmojis(decodeHtmlEntities(raw?.album?.name || ''));

  return {
    videoId: raw?.videoId || '',
    name: title,
    artist: {
      name: finalArtistName,
      ...(artistId ? { artistId } : {}),
    },
    ...(albumName
      ? {
          album: {
            name: albumName,
            ...(raw?.album?.albumId ? { albumId: raw.album.albumId } : {}),
          },
        }
      : {}),
    duration: typeof raw?.duration === 'number' ? raw.duration : 0,
    thumbnails:
      Array.isArray(raw?.thumbnails) && raw.thumbnails.length > 0
        ? raw.thumbnails
        : typeof raw?.thumbnail === 'string' && raw.thumbnail
        ? [{ url: raw.thumbnail, width: 544, height: 544 }]
        : [],
  };
}

export function getSongDisplayMeta(song?: Partial<Song> | null): {
  title: string;
  artist: string;
  album: string;
} {
  if (!song) {
    return {
      title: DEFAULT_TRACK_TITLE,
      artist: DEFAULT_ARTIST_LABEL,
      album: '',
    };
  }
  const normalized = normalizeSong(song as any);
  return {
    title: normalized.name,
    artist: normalized.artist.name,
    album: normalized.album?.name || '',
  };
}

export function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDetailedDuration(seconds: number): string {
  if (isNaN(seconds) || seconds <= 0) return '';
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours} hr ${mins} min`;
  }
  return `${mins} min ${secs} sec`;
}

/**
 * Google image servers resize on request. Search results only list 60-226px covers,
 * which look blurry on the player, so ask for the size we really show.
 */
export function hiResImage(url: string, size = 544): string {
  if (!/(googleusercontent|ggpht)\.com/.test(url)) return url;
  const box = /=w(\d+)-h(\d+)/.exec(url);
  if (box) {
    const scale = size / Math.max(Number(box[1]), Number(box[2]));
    if (scale <= 1) return url;
    return url.replace(box[0], `=w${Math.round(Number(box[1]) * scale)}-h${Math.round(Number(box[2]) * scale)}`);
  }
  const square = /=s(\d+)/.exec(url);
  return square && Number(square[1]) < size ? url.replace(square[0], `=s${size}`) : url;
}

export function getBestThumbnail(
  thumbnails?: Thumbnail[],
  fallback = defaultCoverImg,
  size = 544
): string {
  if (!thumbnails || thumbnails.length === 0) return fallback;
  // Pick largest thumbnail
  const sorted = [...thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0));
  return sorted[0]?.url ? hiResImage(sorted[0].url, size) : fallback;
}

export function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)));
}

export function cleanLyricLineText(rawText: string): string {
  if (!rawText) return '';
  let text = decodeHtmlEntities(rawText).trim();

  // Normalize instrumental indicators e.g. (Music), [Instrumental], //
  if (
    /^(\(|\[)?(music|instrumental|solo|interlude|outro|intro)?(\)|\])?$/i.test(text) ||
    text === '//' ||
    text === '♪'
  ) {
    return '♪ ♪ ♪';
  }

  // Remove redundant quotes wrapping the line
  if (text.startsWith('"') && text.endsWith('"') && text.length > 2) {
    text = text.slice(1, -1).trim();
  }

  return text;
}

export function parseLrc(lrcText: string): SyncedLyricLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];

  const lines = lrcText.split(/\r?\n/);
  const result: SyncedLyricLine[] = [];

  // Check for global offset tag [offset:+/-ms]
  let offsetSeconds = 0;
  for (const line of lines) {
    const offsetMatch = line.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
    if (offsetMatch) {
      const ms = parseInt(offsetMatch[1], 10);
      if (!isNaN(ms)) {
        offsetSeconds = ms / 1000;
      }
    }
  }

  // Regex matching one or multiple timestamps e.g. [01:23.45] or [01:23:45] or [01:23]
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{2,3}))?\]/g;

  for (const line of lines) {
    const trimmedLine = line.trim();
    // Skip header metadata tags like [ar:Artist], [ti:Title], [length:03:45]
    if (/^\[(ti|ar|al|by|offset|length|re|ve):/i.test(trimmedLine)) {
      continue;
    }

    const matches = Array.from(line.matchAll(tagRegex));
    if (matches.length === 0) continue;

    // Extract text after stripping all timestamp tags
    let rawText = line.replace(tagRegex, '').trim();

    // If text is empty or instrumental marker
    let text = cleanLyricLineText(rawText);

    for (const match of matches) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const fractionStr = match[3] || '0';
      // Normalize fraction to milliseconds
      const fractionMs = parseInt(fractionStr.padEnd(3, '0').slice(0, 3), 10);
      let totalSeconds = mins * 60 + secs + fractionMs / 1000 + offsetSeconds;
      if (totalSeconds < 0) totalSeconds = 0;

      // Filter out early credit tags disguised as lyrics
      if (
        totalSeconds < 4 &&
        /^(作词|作曲|编曲|制作人|Written by|Produced by|Composer|Lyrics by|QQ音乐|网易云音乐)/i.test(text)
      ) {
        continue;
      }

      // If text is empty, keep as instrumental break if reasonable
      if (!text) {
        text = '♪ ♪ ♪';
      }

      result.push({
        time: parseFloat(totalSeconds.toFixed(3)),
        text,
      });
    }
  }

  // Sort and remove duplicate consecutive empty or identical lines
  const sorted = result.sort((a, b) => a.time - b.time);
  const deduped: SyncedLyricLine[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(curr.time - prev.time) < 0.25 && curr.text === prev.text) {
      continue;
    }
    // Don't repeat consecutive instrumental placeholders
    if (prev && prev.text === '♪ ♪ ♪' && curr.text === '♪ ♪ ♪') {
      continue;
    }
    deduped.push(curr);
  }

  return deduped;
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
