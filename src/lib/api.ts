import { Song, Artist, Album, Playlist, HomeSection, LyricsData } from '../types';
import { parseLrc } from './utils';

export interface SearchResult {
  songs: Song[];
  artists: Artist[];
  albums: Album[];
  playlists: Playlist[];
}

export interface HomeData {
  homeSections: HomeSection[];
  trendingSongs: Song[];
  popularPlaylists: Playlist[];
  topArtists: Artist[];
}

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
  async getHome(refresh = false): Promise<HomeData> {
    return fetchJson<HomeData>(`/api/home${refresh ? '?refresh=true' : ''}`);
  },

  async getRandomSongs(): Promise<Song[]> {
    try {
      const data = await fetchJson<{ songs?: Song[] }>('/api/random-songs');
      return data.songs || [];
    } catch {
      return [];
    }
  },

  async search(query: string, type = 'all'): Promise<SearchResult> {
    return fetchJson<SearchResult>(`/api/search?q=${encodeURIComponent(query)}&type=${type}`);
  },

  async getSuggestions(query: string): Promise<string[]> {
    if (!query.trim()) return [];
    try {
      const data = await fetchJson<{ suggestions?: string[] }>(`/api/suggestions?q=${encodeURIComponent(query)}`);
      return data.suggestions || [];
    } catch {
      return [];
    }
  },

  async getSong(videoId: string): Promise<Song> {
    return fetchJson<Song>(`/api/song/${videoId}`);
  },

  async getArtist(artistId: string): Promise<{ artist: Artist; songs: Song[]; albums: Album[] }> {
    return fetchJson<{ artist: Artist; songs: Song[]; albums: Album[] }>(`/api/artist/${artistId}`);
  },

  async getAlbum(albumId: string): Promise<Album> {
    return fetchJson<Album>(`/api/album/${albumId}`);
  },

  async getPlaylist(playlistId: string): Promise<{ playlist: Playlist; videos: Song[] }> {
    return fetchJson<{ playlist: Playlist; videos: Song[] }>(`/api/playlist/${playlistId}`);
  },

  async getLyrics(
    videoId: string,
    title?: string,
    artist?: string,
    duration?: number,
    force?: boolean
  ): Promise<LyricsData> {
    try {
      let url = `/api/lyrics/${videoId}?title=${encodeURIComponent(title || '')}&artist=${encodeURIComponent(
        artist || ''
      )}`;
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
