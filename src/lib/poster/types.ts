import { Song } from '../../types';

export type CardTheme = 'dark' | 'cover' | 'glass';
export type PosterRatio = '9:16' | '4:5' | '1:1';
export type PosterStyle = 'klasik' | 'lantai' | 'midnight' | 'polaroid';

export const POSTER_STYLES: Array<{ id: PosterStyle; label: string }> = [
  { id: 'klasik', label: 'Klasik 3D' },
  { id: 'lantai', label: 'Rebahan' },
  { id: 'midnight', label: 'Midnight Play' },
  { id: 'polaroid', label: 'Polaroid' },
];

export interface PosterCard {
  id: number;
  song: Song | null;
  /** Center of the card, as a fraction of the poster width and height */
  x: number;
  y: number;
  /** Card width as a fraction of the poster width */
  size: number;
  /** Degrees */
  tiltY: number;
  tiltX: number;
  rotate: number;
  /** Position in the song, 0 to 1 */
  progress: number;
  theme: CardTheme;
  /** Draw the card over the person instead of behind */
  inFront: boolean;
  /** Stacking order among the cards, higher is on top */
  layer: number;
}

export type CardLayout = Pick<PosterCard, 'x' | 'y' | 'size' | 'tiltY' | 'tiltX' | 'rotate'>;

export const CARD_WIDTH = 600;
export const CARD_HEIGHT = 960;
export const cardHeightOf = (style: PosterStyle) => (style === 'polaroid' ? 740 : CARD_HEIGHT);

export const POSTER_SIZES: Record<PosterRatio, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
};

const left = { tiltY: 24, tiltX: 0 };
const right = { tiltY: -24, tiltX: 0 };

const LAYOUTS: Record<number, CardLayout[]> = {
  1: [{ x: 0.27, y: 0.4, size: 0.44, rotate: -4, ...left }],
  2: [
    { x: 0.22, y: 0.45, size: 0.37, rotate: -3, ...left },
    { x: 0.78, y: 0.45, size: 0.37, rotate: 3, ...right },
  ],
  3: [
    { x: 0.22, y: 0.27, size: 0.34, rotate: -3, ...left },
    { x: 0.78, y: 0.27, size: 0.34, rotate: 3, ...right },
    { x: 0.22, y: 0.71, size: 0.34, rotate: 3, ...left },
  ],
  4: [
    { x: 0.22, y: 0.27, size: 0.34, rotate: -3, ...left },
    { x: 0.78, y: 0.27, size: 0.34, rotate: 3, ...right },
    { x: 0.22, y: 0.71, size: 0.34, rotate: 3, ...left },
    { x: 0.78, y: 0.71, size: 0.34, rotate: -3, ...right },
  ],
};

const place = (x: number, y: number, size: number, rotate: number, tiltY = 0): CardLayout => ({
  x,
  y,
  size,
  rotate,
  tiltY,
  tiltX: 0,
});

/** Cards lying around a sitting person. The first two are nearest to the camera. */
const FLOOR: Record<number, CardLayout[]> = {
  1: [place(0.27, 0.83, 0.46, 22)],
  2: [place(0.2, 0.82, 0.4, 24), place(0.8, 0.82, 0.4, -24)],
  3: [place(0.2, 0.83, 0.4, 24), place(0.8, 0.83, 0.4, -24), place(0.17, 0.6, 0.4, 40)],
  4: [
    place(0.2, 0.81, 0.37, 24),
    place(0.8, 0.81, 0.37, -24),
    place(0.16, 0.6, 0.4, 42),
    place(0.84, 0.6, 0.4, -42),
  ],
};

/** Big cards behind a centered person, under the title and above the player bar */
const MIDNIGHT: Record<number, CardLayout[]> = {
  1: [place(0.28, 0.5, 0.56, -7, 26)],
  2: [place(0.2, 0.49, 0.48, -8, 28), place(0.8, 0.49, 0.48, 8, -28)],
  3: [place(0.19, 0.4, 0.42, -9, 28), place(0.81, 0.4, 0.42, 9, -28), place(0.2, 0.66, 0.38, 7, 24)],
  4: [
    place(0.19, 0.39, 0.4, -9, 28),
    place(0.81, 0.39, 0.4, 9, -28),
    place(0.19, 0.66, 0.36, 7, 24),
    place(0.81, 0.66, 0.36, -7, -24),
  ],
};

const POLAROID: Record<number, CardLayout[]> = {
  1: [place(0.28, 0.28, 0.48, -9)],
  2: [place(0.25, 0.28, 0.42, -9), place(0.75, 0.56, 0.42, 8)],
  3: [place(0.25, 0.2, 0.38, -9), place(0.76, 0.3, 0.38, 8), place(0.23, 0.6, 0.38, 6)],
  4: [
    place(0.24, 0.19, 0.37, -9),
    place(0.76, 0.22, 0.37, 8),
    place(0.21, 0.57, 0.37, 7),
    place(0.79, 0.6, 0.37, -8),
  ],
};

/** Default placement, shrunk on shorter posters so two rows of cards still fit */
export function getCardLayout(
  count: number,
  index: number,
  ratio: PosterRatio,
  style: PosterStyle = 'klasik'
): CardLayout {
  const layout = { klasik: LAYOUTS, lantai: FLOOR, midnight: MIDNIGHT, polaroid: POLAROID }[style][
    count
  ][index];
  if (ratio === '9:16') return layout;
  if (style === 'klasik' && count < 3) {
    return ratio === '1:1' ? { ...layout, size: layout.size * 0.85 } : layout;
  }
  const scale = ratio === '4:5' ? 0.82 : 0.66;
  const y = style === 'klasik' ? (layout.y < 0.5 ? 0.26 : 0.73) : layout.y;
  return { ...layout, size: layout.size * scale, y };
}
