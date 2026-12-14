import {
  createFloorProjector,
  createProjector,
  drawWarped,
  Point,
  projectOutline,
  tracePolygon,
} from './perspective';
import { drawPlayerBar, drawTitle, gradePhoto } from './midnight';
import { CARD_WIDTH, cardHeightOf, PosterCard, PosterStyle } from './types';

export interface PosterScene {
  width: number;
  height: number;
  photo: ImageBitmap | null;
  cutout: ImageBitmap | null;
  photoZoom: number;
  /** Vertical position of the photo, -1 to 1 */
  photoShift: number;
  cards: PosterCard[];
  /** Flat card images, in the same order as the cards */
  textures: HTMLCanvasElement[];
  logo: HTMLImageElement | null;
  sparkle: boolean;
  style: PosterStyle;
  /** Texts of the Midnight Play style */
  title: string;
  tagline: string;
  /** Card being dragged: it is warped more roughly so the drag stays smooth */
  draft?: number;
}

export function getCardShape(card: PosterCard, width: number, height: number, style: PosterStyle) {
  const cardWidth = card.size * width;
  const cardHeight = (cardWidth * cardHeightOf(style)) / CARD_WIDTH;
  const center: Point = [card.x * width, card.y * height];
  const project =
    style === 'lantai'
      ? createFloorProjector(cardWidth, cardHeight, center, card.rotate, width, height)
      : createProjector(cardWidth, cardHeight, center, card.tiltX, card.tiltY, card.rotate);
  const radius = ((style === 'polaroid' ? 14 : 56) / CARD_WIDTH) * cardWidth;
  return { project, outline: projectOutline(project, cardWidth, cardHeight, radius), cardWidth };
}

/** Bottom to top: cards behind the person, then cards in front */
export function stackOrder(cards: PosterCard[]) {
  return [...cards].sort((a, b) => Number(a.inFront) - Number(b.inFront) || a.layer - b.layer);
}

/** The photo and its cutout share this placement, so the person lines up with themselves */
function drawPhoto(ctx: CanvasRenderingContext2D, image: ImageBitmap, scene: PosterScene) {
  const scale = Math.max(scene.width / image.width, scene.height / image.height) * scene.photoZoom;
  const w = image.width * scale;
  const h = image.height * scale;
  const x = (scene.width - w) / 2;
  const y = (scene.height - h) / 2 + (scene.photoShift * (h - scene.height)) / 2;
  ctx.drawImage(image, x, y, w, h);
}

// Dragging a card redraws the poster on every frame. Scaling the photo and warping a card are
// the slow parts, so both are drawn once and then only copied.
const photoLayers = new WeakMap<ImageBitmap, Map<number, { key: string; canvas: HTMLCanvasElement }>>();

function photoLayer(image: ImageBitmap, scene: PosterScene, outputScale: number) {
  const graded = scene.style === 'midnight';
  const key = [scene.width, scene.height, scene.photoZoom, scene.photoShift, graded].join();
  const byScale = photoLayers.get(image) ?? new Map();
  photoLayers.set(image, byScale);
  let layer = byScale.get(outputScale);
  if (layer?.key !== key) {
    const canvas = layer?.canvas ?? document.createElement('canvas');
    canvas.width = Math.round(scene.width * outputScale);
    canvas.height = Math.round(scene.height * outputScale);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    drawPhoto(ctx, image, scene);
    if (graded) gradePhoto(ctx, scene.width, scene.height, image === scene.cutout);
    layer = { key, canvas };
    byScale.set(outputScale, layer);
  }
  return layer!.canvas;
}

interface Sprite {
  key: string;
  canvas: HTMLCanvasElement;
  /** Top left corner, relative to the center of the card */
  left: number;
  top: number;
}

const cardSprites = new WeakMap<HTMLCanvasElement, Map<number, Sprite>>();

/** A finished card with shadow and sparkle. It is copied to its place on every redraw. */
function cardSprite(scene: PosterScene, card: PosterCard, texture: HTMLCanvasElement, outputScale: number) {
  const floor = scene.style === 'lantai';
  const soft = scene.style === 'midnight' && !card.inFront;
  const draft = floor && scene.draft === card.id;
  // On the floor the shape depends on where the card is, elsewhere it can simply be moved
  const key = [
    scene.width, scene.height, scene.style, card.size, card.tiltX, card.tiltY, card.rotate,
    card.theme, scene.sparkle, soft, draft, floor ? `${card.x},${card.y}` : '',
  ].join();
  const byScale = cardSprites.get(texture) ?? new Map<number, Sprite>();
  cardSprites.set(texture, byScale);
  const known = byScale.get(outputScale);
  if (known?.key === key) return known;

  const cx = card.x * scene.width;
  const cy = card.y * scene.height;
  const { outline, cardWidth } = getCardShape(card, scene.width, scene.height, scene.style);
  const margin = cardWidth * 0.25;
  const xs = outline.map(([x]) => x - cx);
  const ys = outline.map(([, y]) => y - cy);
  const left = Math.floor(Math.min(...xs) - margin);
  const top = Math.floor(Math.min(...ys) - margin);
  const canvas = known?.canvas ?? document.createElement('canvas');
  canvas.width = Math.ceil((Math.max(...xs) + margin - left) * outputScale);
  canvas.height = Math.ceil((Math.max(...ys) + margin - top) * outputScale);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(outputScale, 0, 0, outputScale, -(cx + left) * outputScale, -(cy + top) * outputScale);
  ctx.imageSmoothingQuality = 'high';
  drawCardLayer(ctx, scene, card, texture, draft);
  if (soft) soften(canvas);

  const sprite = { key, canvas, left, top };
  byScale.set(outputScale, sprite);
  return sprite;
}

/** Out of focus and a bit darker. Shrinking and enlarging works on every phone browser. */
function soften(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(canvas.width / 3));
  small.height = Math.max(1, Math.round(canvas.height / 3));
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(8,10,24,0.28)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
}

function drawCardLayer(
  ctx: CanvasRenderingContext2D,
  scene: PosterScene,
  card: PosterCard,
  texture: HTMLCanvasElement,
  draft: boolean
) {
  const { project, outline, cardWidth } = getCardShape(card, scene.width, scene.height, scene.style);
  const scale = ctx.getTransform().a;
  const floor = scene.style === 'lantai';
  const flat = scene.style === 'polaroid';

  // Side of the slab, peeking out on the far edge, with the drop shadow
  const depth = flat ? 0 : cardWidth * 0.022 * (card.tiltY >= 0 ? 1 : -1);
  ctx.save();
  ctx.shadowColor = floor ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = cardWidth * (floor ? 0.07 : 0.1) * scale;
  ctx.shadowOffsetY = cardWidth * (floor ? 0.035 : 0.05) * scale;
  tracePolygon(ctx, outline, floor ? 0 : depth, floor ? cardWidth * 0.018 : Math.abs(depth) * 0.3);
  ctx.fillStyle = flat ? '#cfc9bd' : card.theme === 'glass' ? '#6d6f74' : '#46474c';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = card.theme === 'glass' && !flat ? 0.93 : 1;
  drawWarped(ctx, texture, project, draft ? 4 : 10, draft ? 7 : 16);
  ctx.restore();

  if (scene.sparkle && !floor && !flat) {
    drawStar(ctx, project(0.97, 0.02), cardWidth * 0.11);
    drawStar(ctx, project(1.05, 0.11), cardWidth * 0.045);
  }
}

function drawStar(ctx: CanvasRenderingContext2D, [x, y]: Point, size: number) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(255,255,255,0.95)';
  ctx.shadowBlur = size * 0.6;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fill();
  ctx.restore();
}

function drawBrand(ctx: CanvasRenderingContext2D, scene: PosterScene) {
  const icon = 64;
  ctx.save();
  ctx.font = '800 46px "Plus Jakarta Sans", "Manrope", sans-serif';
  const textWidth = ctx.measureText('nexamusic').width;
  const x = (scene.width - icon - 18 - textWidth) / 2;
  // Midnight Play has its player bar at the bottom, so the mark moves to the top
  const y = scene.style === 'midnight' ? 34 : scene.height - icon - 48;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  if (scene.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, icon, icon, 16);
    ctx.clip();
    ctx.drawImage(scene.logo, x, y, icon, icon);
    ctx.restore();
  }
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText('nexamusic', x + icon + 18, y + icon / 2 + 2);
  ctx.restore();
}

/** Movement of the Live Photo. Each loop starts and ends on the still poster. */
export interface LiveMotion {
  /** 0 to 1 through one loop */
  phase: number;
  /** Fades the movement out after the finger is lifted */
  strength: number;
  /** Center of the person, the point the camera moves in on */
  focus: Point;
}

const focusCache = new WeakMap<ImageBitmap, { key: string; point: Point }>();

/** Where the cut out person is, so enlarging them still covers their copy in the background */
export function findFocus(scene: PosterScene): Point {
  const fallback: Point = [scene.width / 2, scene.height * 0.55];
  if (!scene.cutout) return fallback;
  const key = [scene.width, scene.height, scene.photoZoom, scene.photoShift].join();
  const known = focusCache.get(scene.cutout);
  if (known?.key === key) return known.point;

  const small = document.createElement('canvas');
  small.width = 54;
  small.height = Math.round((54 * scene.height) / scene.width);
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(small.width / scene.width, small.width / scene.width);
  drawPhoto(ctx, scene.cutout, scene);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  let total = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 3; i < data.length; i += 4) {
    const pixel = (i - 3) / 4;
    total += data[i];
    sumX += data[i] * (pixel % small.width);
    sumY += data[i] * Math.floor(pixel / small.width);
  }
  const scale = scene.width / small.width;
  const point: Point = total ? [(sumX / total) * scale, (sumY / total) * scale] : fallback;
  focusCache.set(scene.cutout, { key, point });
  return point;
}

/** Draws with a small zoom, shift and turn around the anchor */
function moved(
  ctx: CanvasRenderingContext2D,
  [x, y]: Point,
  zoom: number,
  dx: number,
  dy: number,
  turn: number,
  draw: () => void
) {
  ctx.save();
  ctx.translate(x + dx, y + dy);
  ctx.rotate(turn);
  ctx.scale(zoom, zoom);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

/** A soft band of light that crosses the picture once per loop */
function drawSweep(ctx: CanvasRenderingContext2D, scene: PosterScene, phase: number, amount: number) {
  const reach = scene.width + scene.height;
  const at = phase * reach * 1.4 - reach * 0.2;
  const band = scene.width * 0.45;
  const gradient = ctx.createLinearGradient((at - band) / 2, (at - band) / 2, (at + band) / 2, (at + band) / 2);
  gradient.addColorStop(0, 'rgba(255,236,210,0)');
  gradient.addColorStop(0.5, `rgba(255,236,210,${0.16 * amount})`);
  gradient.addColorStop(1, 'rgba(255,236,210,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, scene.width, scene.height);
  ctx.restore();
}

export function renderPoster(
  canvas: HTMLCanvasElement,
  scene: PosterScene,
  outputScale = 1,
  live?: LiveMotion
) {
  const width = Math.round(scene.width * outputScale);
  const height = Math.round(scene.height * outputScale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  ctx.imageSmoothingQuality = 'high';

  // All movement grows from zero and returns to zero, so the loop has no jump
  const ease = live ? Math.sin(Math.PI * live.phase) ** 2 * live.strength : 0;
  const turns = (count: number, offset = 0) => Math.sin(Math.PI * 2 * ((live?.phase ?? 0) * count + offset));
  const focus = live?.focus ?? [scene.width / 2, scene.height / 2];
  // A slight hand held shake
  const shakeX = turns(2) * 4 * ease;
  const shakeY = turns(3) * 3 * ease;

  const background = (draw: () => void) =>
    moved(ctx, focus, 1 + 0.05 * ease, shakeX - 8 * ease, shakeY, 0, draw);

  background(() => {
    if (scene.photo) {
      ctx.drawImage(photoLayer(scene.photo, scene, outputScale), 0, 0, scene.width, scene.height);
    } else {
      const gradient = ctx.createLinearGradient(0, 0, scene.width, scene.height);
      gradient.addColorStop(0, '#1b2c4d');
      gradient.addColorStop(1, '#070a12');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, scene.width, scene.height);
    }
  });

  const drawCards = (inFront: boolean) =>
    stackOrder(scene.cards)
      .filter((card) => card.inFront === inFront)
      .forEach((card) => {
        const sprite = cardSprite(scene, card, scene.textures[scene.cards.indexOf(card)], outputScale);
        const center: Point = [card.x * scene.width, card.y * scene.height];
        const draw = () =>
          ctx.drawImage(
            sprite.canvas,
            center[0] + sprite.left,
            center[1] + sprite.top,
            sprite.canvas.width / outputScale,
            sprite.canvas.height / outputScale
          );
        if (!ease) draw();
        // Cards on the floor stay on the floor, the others float on their own
        else if (scene.style === 'lantai') background(draw);
        else {
          const side = card.x < 0.5 ? -1 : 1;
          moved(
            ctx,
            center,
            1 + (inFront ? 0.035 : 0.012) * ease,
            shakeX + side * (inFront ? 14 : -9) * ease,
            shakeY + turns(1, card.id * 0.23) * 18 * ease,
            turns(1, card.id * 0.31 + 0.1) * 0.028 * ease,
            draw
          );
        }
      });

  drawCards(false);
  // The title sits over the blurred cards and behind the person, like on a magazine cover
  if (scene.style === 'midnight') {
    moved(ctx, [scene.width / 2, 0], 1 + 0.02 * ease, shakeX * 0.5, 0, 0, () => drawTitle(ctx, scene));
  }
  const cutout = scene.cutout;
  if (cutout) {
    // A little closer than the background, which gives the depth
    moved(ctx, focus, 1 + 0.078 * ease, shakeX - 12 * ease, shakeY - 3 * ease, 0, () =>
      ctx.drawImage(photoLayer(cutout, scene, outputScale), 0, 0, scene.width, scene.height)
    );
  }
  drawCards(true);
  if (live) drawSweep(ctx, scene, live.phase, ease);

  if (scene.style === 'midnight') drawPlayerBar(ctx, scene);
  drawBrand(ctx, scene);
}
