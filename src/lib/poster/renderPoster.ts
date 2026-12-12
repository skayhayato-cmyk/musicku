import { createProjector, drawWarped, Point, projectOutline, tracePolygon } from './perspective';
import { CARD_HEIGHT, CARD_WIDTH, PosterCard } from './types';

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
}

export function getCardShape(card: PosterCard, width: number, height: number) {
  const cardWidth = card.size * width;
  const cardHeight = (cardWidth * CARD_HEIGHT) / CARD_WIDTH;
  const project = createProjector(
    cardWidth,
    cardHeight,
    [card.x * width, card.y * height],
    card.tiltX,
    card.tiltY,
    card.rotate
  );
  const radius = (56 / CARD_WIDTH) * cardWidth;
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
  const key = [scene.width, scene.height, scene.photoZoom, scene.photoShift].join();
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

/** A finished card with shadow and sparkle. It looks the same wherever the card is moved. */
function cardSprite(scene: PosterScene, card: PosterCard, texture: HTMLCanvasElement, outputScale: number) {
  const key = [scene.width, scene.height, card.size, card.tiltX, card.tiltY, card.rotate, card.theme, scene.sparkle].join();
  const byScale = cardSprites.get(texture) ?? new Map<number, Sprite>();
  cardSprites.set(texture, byScale);
  const known = byScale.get(outputScale);
  if (known?.key === key) return known;

  const centered = { ...card, x: 0, y: 0 };
  const { outline, cardWidth } = getCardShape(centered, scene.width, scene.height);
  const margin = cardWidth * 0.25;
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const left = Math.floor(Math.min(...xs) - margin);
  const top = Math.floor(Math.min(...ys) - margin);
  const canvas = known?.canvas ?? document.createElement('canvas');
  canvas.width = Math.ceil((Math.max(...xs) + margin - left) * outputScale);
  canvas.height = Math.ceil((Math.max(...ys) + margin - top) * outputScale);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(outputScale, 0, 0, outputScale, -left * outputScale, -top * outputScale);
  ctx.imageSmoothingQuality = 'high';
  drawCardLayer(ctx, scene, centered, texture);

  const sprite = { key, canvas, left, top };
  byScale.set(outputScale, sprite);
  return sprite;
}

function drawCardLayer(
  ctx: CanvasRenderingContext2D,
  scene: PosterScene,
  card: PosterCard,
  texture: HTMLCanvasElement
) {
  const { project, outline, cardWidth } = getCardShape(card, scene.width, scene.height);
  const scale = ctx.getTransform().a;

  // Side of the slab, peeking out on the far edge, with the drop shadow
  const depth = cardWidth * 0.022 * (card.tiltY >= 0 ? 1 : -1);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = cardWidth * 0.1 * scale;
  ctx.shadowOffsetY = cardWidth * 0.05 * scale;
  tracePolygon(ctx, outline, depth, Math.abs(depth) * 0.3);
  ctx.fillStyle = card.theme === 'glass' ? '#6d6f74' : '#46474c';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = card.theme === 'glass' ? 0.93 : 1;
  drawWarped(ctx, texture, project);
  ctx.restore();

  if (scene.sparkle) {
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
  const y = scene.height - icon - 48;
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

export function renderPoster(canvas: HTMLCanvasElement, scene: PosterScene, outputScale = 1) {
  const width = Math.round(scene.width * outputScale);
  const height = Math.round(scene.height * outputScale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  ctx.imageSmoothingQuality = 'high';

  if (scene.photo) {
    ctx.drawImage(photoLayer(scene.photo, scene, outputScale), 0, 0, scene.width, scene.height);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, scene.width, scene.height);
    gradient.addColorStop(0, '#1b2c4d');
    gradient.addColorStop(1, '#070a12');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, scene.width, scene.height);
  }

  const drawCards = (inFront: boolean) =>
    stackOrder(scene.cards)
      .filter((card) => card.inFront === inFront)
      .forEach((card) => {
        const sprite = cardSprite(scene, card, scene.textures[scene.cards.indexOf(card)], outputScale);
        ctx.drawImage(
          sprite.canvas,
          card.x * scene.width + sprite.left,
          card.y * scene.height + sprite.top,
          sprite.canvas.width / outputScale,
          sprite.canvas.height / outputScale
        );
      });

  drawCards(false);
  if (scene.cutout) {
    ctx.drawImage(photoLayer(scene.cutout, scene, outputScale), 0, 0, scene.width, scene.height);
  }
  drawCards(true);

  drawBrand(ctx, scene);
}
