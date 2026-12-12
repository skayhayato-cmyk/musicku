import { Song } from '../../types';

export type CardTheme = 'dark' | 'cover' | 'glass';
export type PosterRatio = '9:16' | '4:5' | '1:1';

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

/** Default placement, shrunk on shorter posters so two rows of cards still fit */
export function getCardLayout(count: number, index: number, ratio: PosterRatio): CardLayout {
  const layout = LAYOUTS[count][index];
  if (ratio === '9:16' || count < 3) {
    return ratio === '1:1' ? { ...layout, size: layout.size * 0.85 } : layout;
  }
  const scale = ratio === '4:5' ? 0.82 : 0.66;
  return { ...layout, size: layout.size * scale, y: layout.y < 0.5 ? 0.26 : 0.73 };
}
