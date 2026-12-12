import { create } from 'zustand';
import { ActivePage, ToastMessage, Song } from '../types';

interface NavigationEntry {
  page: ActivePage;
  item?: { type: 'album' | 'artist' | 'playlist'; id: string; name?: string };
}

interface UIState {
  activePage: ActivePage;
  activeItem: { type: 'album' | 'artist' | 'playlist'; id: string; name?: string } | null;
  historyStack: NavigationEntry[];
  historyIndex: number;
  searchQuery: string;
  toasts: ToastMessage[];
  isCreatePlaylistOpen: boolean;
  songToAddToPlaylist: Song | null;
  pendingSongForNewPlaylist: Song | null;

  // Actions
  navigate: (
    page: ActivePage,
    item?: { type: 'album' | 'artist' | 'playlist'; id: string; name?: string }
  ) => void;
  goBack: () => void;
  goForward: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  setSearchQuery: (query: string) => void;
  addToast: (title: string, description?: string, type?: 'success' | 'info' | 'error') => void;
  removeToast: (id: string) => void;
  setCreatePlaylistOpen: (open: boolean, pendingSong?: Song | null) => void;
  setSongToAddToPlaylist: (song: Song | null) => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  activePage: 'home',
  activeItem: null,
  historyStack: [{ page: 'home' }],
  historyIndex: 0,
  searchQuery: '',
  toasts: [],
  isCreatePlaylistOpen: false,
  songToAddToPlaylist: null,
  pendingSongForNewPlaylist: null,

  navigate: (page, item) => {
    const { historyStack, historyIndex } = get();
    const newStack = historyStack.slice(0, historyIndex + 1);
    newStack.push({ page, item });

    set({
      activePage: page,
      activeItem: item || null,
      historyStack: newStack,
      historyIndex: newStack.length - 1,
    });
  },

  goBack: () => {
    const { historyIndex, historyStack } = get();
    if (historyIndex > 0) {
      const prev = historyStack[historyIndex - 1];
      set({
        historyIndex: historyIndex - 1,
        activePage: prev.page,
        activeItem: prev.item || null,
      });
    }
  },

  goForward: () => {
    const { historyIndex, historyStack } = get();
    if (historyIndex < historyStack.length - 1) {
      const next = historyStack[historyIndex + 1];
      set({
        historyIndex: historyIndex + 1,
        activePage: next.page,
        activeItem: next.item || null,
      });
    }
  },

  canGoBack: () => get().historyIndex > 0,
  canGoForward: () => get().historyIndex < get().historyStack.length - 1,

  setSearchQuery: (query: string) => set({ searchQuery: query }),

  addToast: (title: string, description?: string, type = 'info') => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    const newToast: ToastMessage = { id, title, description, type };
    set((state) => ({ toasts: [...state.toasts, newToast] }));

    setTimeout(() => {
      get().removeToast(id);
    }, 3200);
  },

  removeToast: (id: string) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },

  setCreatePlaylistOpen: (open: boolean, pendingSong?: Song | null) =>
    set({
      isCreatePlaylistOpen: open,
      pendingSongForNewPlaylist: open ? pendingSong || null : null,
    }),
  setSongToAddToPlaylist: (song: Song | null) => set({ songToAddToPlaylist: song }),
}));
