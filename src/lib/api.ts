import { Song, Artist, Album, Playlist, HomeSection, LyricsData } from '../types';
import { parseLrc, normalizeSong } from './utils';

export interface SearchResult {
  songs: Song[];
  artists: Artist[];
  albums: Album[];
  playlists: Playlist[];
  topResult?: any;
}

export interface HomeData {
  homeSections: HomeSection[];
  trendingSongs: Song[];
  popularPlaylists: Playlist[];
  topArtists: Artist[];
}

const upNextMemoryCache = new Map<string, { songs: Song[]; expireAt: number }>();

/**
 * Resilient JSON fetcher with content-type validation and retry logic for container warmup
 */
async function fetchJson<T>(url: string, retries = 2, delayMs = 600): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      });

      const contentType = res.headers.get('content-type') || '';

      // If server returned non-JSON (e.g. warmup HTML or proxy fallback), retry or fail cleanly
      if (!contentType.includes('application/json')) {
        const text = await res.text();
        if (attempt < retries && (res.status >= 500 || text.startsWith('<!') || text.startsWith('<html'))) {
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }
        throw new Error(`Invalid non-JSON response from ${url} (HTTP ${res.status})`);
      }

      if (!res.ok) {
        if (attempt < retries && res.status >= 500) {
          await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
          continue;
        }
        const errorBody = await res.json().catch(() => ({}));
        throw new Error(errorBody?.error || `Request failed with status ${res.status}`);
      }

      return (await res.json()) as T;
    } catch (err: any) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error(`Failed to fetch ${url}`);
}

export const api = {
  async getYTMusicStatus(): Promise<{ ok: boolean; initialized: boolean }> {
    try {
      return await fetchJson<{ ok: boolean; initialized: boolean }>('/api/ytmusic/status', 1, 300);
    } catch {
      return { ok: false, initialized: false };
    }
  },

  async getHome(refresh = false): Promise<HomeData> {
    const data = await fetchJson<HomeData>(`/api/ytmusic/home${refresh ? '?refresh=true' : ''}`);
    return {
      ...data,
      trendingSongs: (data.trendingSongs || []).map((s) => normalizeSong(s)),
    };
  },

  async getRandomSongs(): Promise<Song[]> {
    try {
      const data = await fetchJson<{ songs?: Song[] }>('/api/ytmusic/random-songs');
      return (data.songs || []).map((s) => normalizeSong(s));
    } catch {
      return [];
    }
  },

  async search(query: string, type = 'all'): Promise<SearchResult> {
    const data = await fetchJson<SearchResult>(
      `/api/ytmusic/search?q=${encodeURIComponent(query)}&type=${type}`
    );
    return {
      ...data,
      songs: (data.songs || []).map((s) => normalizeSong(s)),
      topResult: data.topResult?.videoId ? normalizeSong(data.topResult) : data.topResult,
    };
  },

  async getSuggestions(query: string): Promise<string[]> {
    if (!query.trim()) return [];
    try {
      const data = await fetchJson<{ suggestions?: string[] }>(
        `/api/ytmusic/suggestions?q=${encodeURIComponent(query)}`
      );
      return data.suggestions || [];
    } catch {
      return [];
    }
  },

  async getSong(videoId: string): Promise<Song> {
    const data = await fetchJson<Song>(`/api/ytmusic/song/${encodeURIComponent(videoId)}`);
    return normalizeSong(data);
  },

  async getUpNext(videoId: string): Promise<Song[]> {
    if (!videoId) return [];
    const cached = upNextMemoryCache.get(videoId);
    if (cached && Date.now() < cached.expireAt) {
      return cached.songs;
    }
    try {
      const data = await fetchJson<{ songs?: Song[] }>(
        `/api/ytmusic/up-next/${encodeURIComponent(videoId)}`,
        1,
        300
      );
      const songs = (data.songs || []).map((s) => normalizeSong(s));
      if (songs.length > 0) {
        upNextMemoryCache.set(videoId, { songs, expireAt: Date.now() + 5 * 60 * 1000 });
      }
      return songs;
    } catch {
      return [];
    }
  },

  async getArtist(artistId: string): Promise<{ artist: Artist; songs: Song[]; albums: Album[] }> {
    const data = await fetchJson<{ artist: Artist; songs: Song[]; albums: Album[] }>(
      `/api/ytmusic/artist/${encodeURIComponent(artistId)}`
    );
    return {
      ...data,
      songs: (data.songs || []).map((s) => normalizeSong(s)),
    };
  },

  async getArtistSongs(artistId: string): Promise<Song[]> {
    const data = await fetchJson<{ songs: Song[] }>(
      `/api/ytmusic/artist/${encodeURIComponent(artistId)}/songs`,
      0
    );
    return (data.songs || []).map((s) => normalizeSong(s));
  },

  async getAlbum(albumId: string): Promise<Album> {
    const data = await fetchJson<Album>(`/api/ytmusic/album/${encodeURIComponent(albumId)}`);
    return {
      ...data,
      songs: (data.songs || []).map((s) => normalizeSong(s)),
    };
  },

  async getPlaylist(playlistId: string): Promise<{ playlist: Playlist; videos: Song[] }> {
    const data = await fetchJson<{ playlist: Playlist; videos: Song[] }>(
      `/api/ytmusic/playlist/${encodeURIComponent(playlistId)}`
    );
    return {
      ...data,
      videos: (data.videos || []).map((s) => normalizeSong(s)),
    };
  },

  async getLyrics(
    videoId: string,
    title?: string,
    artist?: string,
    duration?: number,
    force?: boolean
  ): Promise<LyricsData> {
    try {
      let url = `/api/ytmusic/lyrics/${encodeURIComponent(videoId)}?title=${encodeURIComponent(
        title || ''
      )}&artist=${encodeURIComponent(artist || '')}`;
      if (duration && !isNaN(duration)) {
        url += `&duration=${Math.round(duration)}`;
      }
      if (force) {
        url += `&force=true`;
      }
      const data = await fetchJson<any>(url, 1, 300);

      let parsedSynced = null;
      if (typeof data.syncedLyrics === 'string') {
        parsedSynced = parseLrc(data.syncedLyrics);
      } else if (Array.isArray(data.syncedLyrics)) {
        parsedSynced = data.syncedLyrics;
      }

      return {
        plainLyrics: data.plainLyrics || null,
        syncedLyrics: parsedSynced,
      };
    } catch {
      return { plainLyrics: null, syncedLyrics: null };
    }
  },
};
