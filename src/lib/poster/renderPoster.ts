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

/** The photo and its cutout share this placement, so the person lines up with themselves */
function drawPhoto(ctx: CanvasRenderingContext2D, image: ImageBitmap, scene: PosterScene) {
  const scale = Math.max(scene.width / image.width, scene.height / image.height) * scene.photoZoom;
  const w = image.width * scale;
  const h = image.height * scale;
  const x = (scene.width - w) / 2;
  const y = (scene.height - h) / 2 + (scene.photoShift * (h - scene.height)) / 2;
  ctx.drawImage(image, x, y, w, h);
}

function drawCardLayer(ctx: CanvasRenderingContext2D, scene: PosterScene, index: number) {
  const card = scene.cards[index];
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
  drawWarped(ctx, scene.textures[index], project);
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
    drawPhoto(ctx, scene.photo, scene);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, scene.width, scene.height);
    gradient.addColorStop(0, '#1b2c4d');
    gradient.addColorStop(1, '#070a12');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, scene.width, scene.height);
  }

  scene.cards.forEach((card, i) => !card.inFront && drawCardLayer(ctx, scene, i));
  if (scene.cutout) drawPhoto(ctx, scene.cutout, scene);
  scene.cards.forEach((card, i) => card.inFront && drawCardLayer(ctx, scene, i));

  drawBrand(ctx, scene);
}
