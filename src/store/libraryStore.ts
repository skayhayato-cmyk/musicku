import { create } from 'zustand';
import { Song, Playlist } from '../types';

interface LibraryState {
  likedSongs: Song[];
  customPlaylists: Playlist[];
  history: Song[];

  // Liked songs actions
  toggleLike: (song: Song) => boolean; // returns true if now liked
  isLiked: (videoId: string) => boolean;

  // Playlist actions
  createPlaylist: (name: string, description?: string) => Playlist;
  deletePlaylist: (playlistId: string) => void;
  renamePlaylist: (playlistId: string, name: string) => void;
  addSongToPlaylist: (playlistId: string, song: Song) => void;
  removeSongFromPlaylist: (playlistId: string, videoId: string) => void;

  // History actions
  addToHistory: (song: Song) => void;
  clearHistory: () => void;
}

const STORAGE_KEY_LIKED = 'vs_liked_songs';
const STORAGE_KEY_PLAYLISTS = 'vs_custom_playlists';
const STORAGE_KEY_HISTORY = 'vs_history';

function loadStored<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function saveStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Failed to save ${key} to localStorage:`, e);
  }
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  likedSongs: loadStored<Song[]>(STORAGE_KEY_LIKED, []),
  customPlaylists: loadStored<Playlist[]>(STORAGE_KEY_PLAYLISTS, [
    {
      playlistId: 'custom-favorites',
      name: 'My Vibe Playlist',
      description: 'Your favorite tracks in one place',
      isCustom: true,
      thumbnails: [
        {
          url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=400&q=80',
        },
      ],
      videoCount: 0,
      videos: [],
      createdAt: Date.now(),
    },
  ]),
  history: loadStored<Song[]>(STORAGE_KEY_HISTORY, []),

  isLiked: (videoId: string) => {
    return get().likedSongs.some((s) => s.videoId === videoId);
  },

  toggleLike: (song: Song) => {
    const { likedSongs } = get();
    const exists = likedSongs.some((s) => s.videoId === song.videoId);
    let updated: Song[];

    if (exists) {
      updated = likedSongs.filter((s) => s.videoId !== song.videoId);
    } else {
      updated = [song, ...likedSongs];
    }

    saveStored(STORAGE_KEY_LIKED, updated);
    set({ likedSongs: updated });
    return !exists;
  },

  createPlaylist: (name: string, description = '') => {
    const newPlaylist: Playlist = {
      playlistId: `custom-${Date.now()}`,
      name: name.trim() || 'My Playlist',
      description,
      isCustom: true,
      thumbnails: [
        {
          url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=400&q=80',
        },
      ],
      videoCount: 0,
      videos: [],
      createdAt: Date.now(),
    };

    const updated = [newPlaylist, ...get().customPlaylists];
    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
    return newPlaylist;
  },

  deletePlaylist: (playlistId: string) => {
    const updated = get().customPlaylists.filter((p) => p.playlistId !== playlistId);
    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
  },

  renamePlaylist: (playlistId: string, name: string) => {
    const updated = get().customPlaylists.map((p) =>
      p.playlistId === playlistId ? { ...p, name } : p
    );
    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
  },

  addSongToPlaylist: (playlistId: string, song: Song) => {
    const updated = get().customPlaylists.map((p) => {
      if (p.playlistId !== playlistId) return p;
      const currentVideos = p.videos || [];
      if (currentVideos.some((v) => v.videoId === song.videoId)) return p;
      const newVideos = [...currentVideos, song];

      // Update thumbnail to song's thumbnail if first song
      const newThumbs =
        song.thumbnails && song.thumbnails.length > 0 && currentVideos.length === 0
          ? song.thumbnails
          : p.thumbnails;

      return {
        ...p,
        videos: newVideos,
        videoCount: newVideos.length,
        thumbnails: newThumbs,
      };
    });

    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
  },

  removeSongFromPlaylist: (playlistId: string, videoId: string) => {
    const updated = get().customPlaylists.map((p) => {
      if (p.playlistId !== playlistId) return p;
      const currentVideos = p.videos || [];
      const newVideos = currentVideos.filter((v) => v.videoId !== videoId);
      return {
        ...p,
        videos: newVideos,
        videoCount: newVideos.length,
      };
    });

    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
  },

  addToHistory: (song: Song) => {
    const { history } = get();
    // Remove if already in history, prepend to start, max 50
    const filtered = history.filter((s) => s.videoId !== song.videoId);
    const updated = [song, ...filtered].slice(0, 50);
    saveStored(STORAGE_KEY_HISTORY, updated);
    set({ history: updated });
  },

  clearHistory: () => {
    saveStored(STORAGE_KEY_HISTORY, []);
    set({ history: [] });
  },
}));
