import { create } from 'zustand';
import { Song, Playlist } from '../types';
import { DEFAULT_COVER_IMAGE, normalizeSong } from '../lib/utils';

interface LibraryState {
  likedSongs: Song[];
  customPlaylists: Playlist[];
  history: Song[];

  // Liked songs actions
  toggleLike: (song: Song) => boolean; // returns true if now liked
  isLiked: (videoId: string) => boolean;

  // Playlist actions
  createPlaylist: (name: string, description?: string, initialSongs?: Song[]) => Playlist;
  deletePlaylist: (playlistId: string) => void;
  renamePlaylist: (playlistId: string, name: string, description?: string) => void;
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

function pickPlaylistThumbnails(videos: Song[]) {
  for (const song of videos) {
    if (song.thumbnails && song.thumbnails.length > 0 && song.thumbnails[0]?.url) {
      return song.thumbnails;
    }
  }
  return [{ url: DEFAULT_COVER_IMAGE }];
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  likedSongs: loadStored<Song[]>(STORAGE_KEY_LIKED, []).map((s) => normalizeSong(s)),
  customPlaylists: loadStored<Playlist[]>(STORAGE_KEY_PLAYLISTS, [
    {
      playlistId: 'custom-favorites',
      name: 'Playlist Favoritku',
      description: 'Kumpulan lagu favoritmu di satu tempat',
      isCustom: true,
      thumbnails: [
        {
          url: DEFAULT_COVER_IMAGE,
        },
      ],
      videoCount: 0,
      videos: [],
      createdAt: Date.now(),
    },
  ]).map((pl) => {
    const cleanVideos = Array.isArray(pl.videos) ? pl.videos.map((s) => normalizeSong(s)) : [];
    return {
      ...pl,
      isCustom: true,
      videoCount: cleanVideos.length,
      videos: cleanVideos,
      thumbnails:
        pl.thumbnails && pl.thumbnails.length > 0 && pl.thumbnails[0]?.url !== DEFAULT_COVER_IMAGE
          ? pl.thumbnails
          : pickPlaylistThumbnails(cleanVideos),
    };
  }),
  history: loadStored<Song[]>(STORAGE_KEY_HISTORY, []).map((s) => normalizeSong(s)),

  isLiked: (videoId: string) => {
    return get().likedSongs.some((s) => s.videoId === videoId);
  },

  toggleLike: (song: Song) => {
    const cleanSong = normalizeSong(song);
    const { likedSongs } = get();
    const exists = likedSongs.some((s) => s.videoId === cleanSong.videoId);
    let updated: Song[];

    if (exists) {
      updated = likedSongs.filter((s) => s.videoId !== cleanSong.videoId);
    } else {
      updated = [cleanSong, ...likedSongs];
    }

    saveStored(STORAGE_KEY_LIKED, updated);
    set({ likedSongs: updated });
    return !exists;
  },

  createPlaylist: (name: string, description = '', initialSongs: Song[] = []) => {
    const cleanInitial = initialSongs.map((s) => normalizeSong(s));
    const newPlaylist: Playlist = {
      playlistId: `custom-${Date.now()}`,
      name: name.trim() || 'Playlist Baru',
      description: description.trim(),
      isCustom: true,
      thumbnails: pickPlaylistThumbnails(cleanInitial),
      videoCount: cleanInitial.length,
      videos: cleanInitial,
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

  renamePlaylist: (playlistId: string, name: string, description?: string) => {
    const updated = get().customPlaylists.map((p) =>
      p.playlistId === playlistId
        ? {
            ...p,
            name: name.trim() || p.name,
            description: description !== undefined ? description.trim() : p.description,
          }
        : p
    );
    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
  },

  addSongToPlaylist: (playlistId: string, song: Song) => {
    const cleanSong = normalizeSong(song);
    const updated = get().customPlaylists.map((p) => {
      if (p.playlistId !== playlistId) return p;
      const currentVideos = p.videos || [];
      if (currentVideos.some((v) => v.videoId === cleanSong.videoId)) return p;
      const newVideos = [...currentVideos, cleanSong];

      const hasDefaultCover =
        !p.thumbnails ||
        p.thumbnails.length === 0 ||
        p.thumbnails[0]?.url === DEFAULT_COVER_IMAGE;

      const newThumbs =
        cleanSong.thumbnails && cleanSong.thumbnails.length > 0 && (currentVideos.length === 0 || hasDefaultCover)
          ? cleanSong.thumbnails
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
        thumbnails: pickPlaylistThumbnails(newVideos),
      };
    });

    saveStored(STORAGE_KEY_PLAYLISTS, updated);
    set({ customPlaylists: updated });
  },

  addToHistory: (song: Song) => {
    const cleanSong = normalizeSong(song);
    const { history } = get();
    const filtered = history.filter((s) => s.videoId !== cleanSong.videoId);
    const updated = [cleanSong, ...filtered].slice(0, 50);
    saveStored(STORAGE_KEY_HISTORY, updated);
    set({ history: updated });
  },

  clearHistory: () => {
    saveStored(STORAGE_KEY_HISTORY, []);
    set({ history: [] });
  },
}));
