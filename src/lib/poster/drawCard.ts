import { getSongDisplayMeta } from '../utils';
import { CARD_HEIGHT, CARD_WIDTH, cardHeightOf, PosterCard, PosterStyle } from './types';

const FONT = '"Plus Jakarta Sans", "Manrope", sans-serif';

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** Average color of the cover, darkened so white text stays readable */
function coverColor(cover: CanvasImageSource): string {
  const sample = document.createElement('canvas');
  sample.width = sample.height = 8;
  const ctx = sample.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(cover, 0, 0, 8, 8);
  const { data } = ctx.getImageData(0, 0, 8, 8);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    sum[0] += data[i];
    sum[1] += data[i + 1];
    sum[2] += data[i + 2];
  }
  const [r, g, b] = sum.map((v) => Math.round((v / 64) * 0.45));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Draws the cover as a centered square, skipping the black bars of 4:3 video thumbnails */
function drawSquareCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number
) {
  const w = img.naturalWidth;
  let h = img.naturalHeight;
  let top = 0;
  if (/ytimg\.com/.test(decodeURIComponent(img.src)) && Math.abs(w / h - 4 / 3) < 0.02) {
    top = (h - (w * 9) / 16) / 2;
    h = (w * 9) / 16;
  }
  const side = Math.min(w, h);
  ctx.drawImage(img, (w - side) / 2, top + (h - side) / 2, side, side, x, y, size, size);
}

function triangle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y - h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.closePath();
  ctx.fill();
}

function speaker(ctx: CanvasRenderingContext2D, x: number, y: number, waves: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x + 8, y - 6);
  ctx.lineTo(x + 18, y - 15);
  ctx.lineTo(x + 18, y + 15);
  ctx.lineTo(x + 8, y + 6);
  ctx.lineTo(x, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 3;
  for (let i = 1; i <= waves; i++) {
    ctx.beginPath();
    ctx.arc(x + 18, y, i * 9, -0.8, 0.8);
    ctx.stroke();
  }
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, filled: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.roundRect(x, y - 4, width, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(x, y - 4, width * filled, 8, 4);
  ctx.fill();
}

/** Instant photo: thick bottom edge with the title written on it, and a strip of tape */
function drawPolaroid(card: PosterCard, cover: HTMLImageElement | null): HTMLCanvasElement {
  const height = cardHeightOf('polaroid');
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const meta = card.song ? getSongDisplayMeta(card.song) : null;
  const dark = card.theme === 'glass';
  const tinted = card.theme === 'cover' && cover;

  ctx.beginPath();
  ctx.roundRect(0, 0, CARD_WIDTH, height, 14);
  ctx.fillStyle = dark ? '#161618' : tinted ? coverColor(cover) : '#f7f4ee';
  ctx.fill();
  const ink = dark || tinted ? '#ffffff' : '#1d1b18';

  if (cover) {
    drawSquareCover(ctx, cover, 32, 32, 536);
  } else {
    ctx.fillStyle = '#b9b4aa';
    ctx.fillRect(32, 32, 536, 536);
    ctx.fillStyle = '#4b473f';
    ctx.font = `600 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Pilih lagu', CARD_WIDTH / 2, 312);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  ctx.font = `italic 800 46px ${FONT}`;
  ctx.fillText(fitText(ctx, meta?.title || 'Judul lagu', 530), CARD_WIDTH / 2, 638);
  ctx.globalAlpha = 0.68;
  ctx.font = `italic 600 30px ${FONT}`;
  ctx.fillText(fitText(ctx, meta?.artist || 'Nama artis', 530), CARD_WIDTH / 2, 686);
  ctx.globalAlpha = 1;

  ctx.translate(CARD_WIDTH / 2, 26);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(226,214,170,0.78)';
  ctx.fillRect(-92, -26, 184, 52);
  return canvas;
}

/** The flat music card; the poster warps it into 3D afterwards */
export function drawCard(
  card: PosterCard,
  cover: HTMLImageElement | null,
  style: PosterStyle
): HTMLCanvasElement {
  if (style === 'polaroid') return drawPolaroid(card, cover);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d')!;

  const meta = card.song ? getSongDisplayMeta(card.song) : null;
  const duration = card.song?.duration || 210;

  ctx.beginPath();
  ctx.roundRect(0, 0, CARD_WIDTH, CARD_HEIGHT, 56);
  if (card.theme === 'glass') ctx.fillStyle = '#8d8f94';
  else if (card.theme === 'cover' && cover) ctx.fillStyle = coverColor(cover);
  else ctx.fillStyle = '#242427';
  ctx.fill();

  const shine = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  shine.addColorStop(0, 'rgba(255,255,255,0.12)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0)');
  shine.addColorStop(1, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = shine;
  ctx.fill();

  // Cover art
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(36, 36, 528, 528, 36);
  ctx.clip();
  if (cover) {
    drawSquareCover(ctx, cover, 36, 36, 528);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(36, 36, 528, 528);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `600 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Pilih lagu', CARD_WIDTH / 2, 312);
  }
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Brand mark
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(40, 605);
  ctx.quadraticCurveTo(48, 588, 56, 603);
  ctx.quadraticCurveTo(62, 612, 70, 595);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = `600 25px ${FONT}`;
  ctx.fillText('nexamusic', 82, 608);

  // Title and artist
  ctx.fillStyle = '#fff';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText(fitText(ctx, meta?.title || 'Judul lagu', 440), 36, 668);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `600 32px ${FONT}`;
  ctx.fillText(fitText(ctx, meta?.artist || 'Nama artis', 440), 36, 715);

  // Heart
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(540, 682);
  ctx.bezierCurveTo(500, 658, 512, 630, 527, 636);
  ctx.bezierCurveTo(535, 638, 540, 646, 540, 650);
  ctx.bezierCurveTo(540, 646, 545, 638, 553, 636);
  ctx.bezierCurveTo(568, 630, 580, 658, 540, 682);
  ctx.stroke();

  // Progress
  bar(ctx, 36, 760, 528, card.progress);
  ctx.beginPath();
  ctx.arc(36 + 528 * card.progress, 760, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText(formatTime(duration * card.progress), 36, 802);
  ctx.textAlign = 'right';
  ctx.fillText(`-${formatTime(duration * (1 - card.progress))}`, 564, 802);

  // Controls: previous, pause, next
  ctx.fillStyle = '#fff';
  triangle(ctx, 140, 848, 34, 40);
  triangle(ctx, 172, 848, 34, 40);
  ctx.beginPath();
  ctx.roundRect(279, 825, 15, 46, 4);
  ctx.roundRect(306, 825, 15, 46, 4);
  ctx.fill();
  triangle(ctx, 460, 848, -34, 40);
  triangle(ctx, 428, 848, -34, 40);

  // Volume
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  speaker(ctx, 36, 914, 1);
  bar(ctx, 86, 914, 420, 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  speaker(ctx, 526, 914, 2);

  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, CARD_WIDTH - 3, CARD_HEIGHT - 3, 55);
  ctx.stroke();

  return canvas;
}
