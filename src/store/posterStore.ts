import { create } from 'zustand';
import { getCardLayout, PosterCard, PosterRatio } from '../lib/poster/types';
import { Song } from '../types';

function createCard(id: number, count: number, ratio: PosterRatio): PosterCard {
  return {
    id,
    song: null,
    ...getCardLayout(count, id, ratio),
    progress: [0.42, 0.63, 0.55, 0.37][id],
    theme: 'dark',
    inFront: false,
  };
}

interface PosterState {
  photo: ImageBitmap | null;
  cutout: ImageBitmap | null;
  photoZoom: number;
  photoShift: number;
  ratio: PosterRatio;
  count: number;
  /** Always four, so songs survive changing the card count */
  cards: PosterCard[];
  selected: number;
  sparkle: boolean;
  set: (values: Partial<Omit<PosterState, 'set'>>) => void;
  updateCard: (id: number, values: Partial<PosterCard>) => void;
  setSong: (id: number, song: Song) => void;
  setLayout: (count: number, ratio: PosterRatio) => void;
}

export const usePosterStore = create<PosterState>((set) => ({
  photo: null,
  cutout: null,
  photoZoom: 1,
  photoShift: 0,
  ratio: '9:16',
  count: 4,
  cards: [0, 1, 2, 3].map((id) => createCard(id, 4, '9:16')),
  selected: 0,
  sparkle: true,
  set: (values) => set(values),
  updateCard: (id, values) =>
    set((state) => ({
      cards: state.cards.map((c) => (c.id === id ? { ...c, ...values } : c)),
    })),
  setSong: (id, song) =>
    set((state) => ({
      cards: state.cards.map((c) => (c.id === id ? { ...c, song } : c)),
    })),
  setLayout: (count, ratio) =>
    set((state) => ({
      count,
      ratio,
      selected: Math.min(state.selected, count - 1),
      cards: state.cards.map((c) =>
        c.id < count ? { ...c, ...getCardLayout(count, c.id, ratio) } : c
      ),
    })),
}));
