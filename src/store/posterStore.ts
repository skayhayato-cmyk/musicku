import { create } from 'zustand';
import { getCardLayout, PosterCard, PosterRatio, PosterStyle } from '../lib/poster/types';
import { Song } from '../types';

function createCard(id: number, count: number, ratio: PosterRatio): PosterCard {
  return {
    id,
    song: null,
    ...getCardLayout(count, id, ratio),
    progress: [0.42, 0.63, 0.55, 0.37][id],
    theme: 'dark',
    inFront: false,
    layer: id,
  };
}

export function findNeighbour(cards: PosterCard[], card: PosterCard, direction: 1 | -1) {
  return cards
    .filter((c) => c.inFront === card.inFront && (c.layer - card.layer) * direction > 0)
    .sort((a, b) => (a.layer - b.layer) * direction)[0];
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
  /** Swap places with the next card above (1) or below (-1) on the same side of the person */
  moveLayer: (id: number, direction: 1 | -1) => void;
  setLayout: (count: number, ratio: PosterRatio) => void;
  style: PosterStyle;
  title: string;
  tagline: string;
  /** Changing the style moves the cards to where that style wants them */
  setStyle: (style: PosterStyle) => void;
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
  moveLayer: (id, direction) =>
    set((state) => {
      const card = state.cards[id];
      const other = findNeighbour(state.cards.slice(0, state.count), card, direction);
      if (!other) return {};
      return {
        cards: state.cards.map((c) =>
          c.id === id ? { ...c, layer: other.layer } : c.id === other.id ? { ...c, layer: card.layer } : c
        ),
      };
    }),
  setLayout: (count, ratio) =>
    set((state) => ({
      count,
      ratio,
      selected: Math.min(state.selected, count - 1),
      cards: state.cards.map((c) =>
        c.id < count ? { ...c, ...getCardLayout(count, c.id, ratio, state.style) } : c
      ),
    })),
  style: 'klasik',
  title: 'Midnight Play',
  tagline: 'Personal playlist • Late night mood',
  setStyle: (style) =>
    set((state) => ({
      style,
      // On the floor the two nearest cards lie in front of the person
      cards: state.cards.map((c) => ({
        ...c,
        ...(c.id < state.count ? getCardLayout(state.count, c.id, state.ratio, style) : {}),
        inFront: style === 'lantai' && c.id < 2,
      })),
    })),
}));
