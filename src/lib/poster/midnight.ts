// The extra layers of the "Midnight Play" style: color grade, big title and player bar

import { getSongDisplayMeta } from '../utils';
import type { PosterScene } from './renderPoster';

const FONT = '"Plus Jakarta Sans", "Manrope", sans-serif';
const RED = '#ff3b4e';

/** Cool night colors. On the cutout only the person is tinted, the rest stays transparent. */
export function gradePhoto(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isCutout: boolean
) {
  ctx.save();
  if (isCutout) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(22,28,74,0.26)';
    ctx.fillRect(0, 0, width, height);
  } else {
    const tint = ctx.createLinearGradient(0, 0, 0, height);
    tint.addColorStop(0, '#36406e');
    tint.addColorStop(0.55, '#4a4a78');
    tint.addColorStop(1, '#4d2536');
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    const shade = ctx.createRadialGradient(width / 2, height / 2, width * 0.25, width / 2, height / 2, height * 0.7);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.65)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

function fittedFont(ctx: CanvasRenderingContext2D, text: string, size: number, maxWidth: number) {
  ctx.font = `800 ${size}px ${FONT}`;
  const wide = ctx.measureText(text).width;
  const fitted = wide > maxWidth ? (size * maxWidth) / wide : size;
  ctx.font = `800 ${fitted}px ${FONT}`;
  return fitted;
}

/** All words but the last in white, the last one in red with a crescent moon */
export function drawTitle(ctx: CanvasRenderingContext2D, scene: PosterScene) {
  const words = scene.title.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return;
  const accent = words.pop()!;
  const lines = words.length ? [words.join(' '), accent] : [accent];
  const base = Math.min(scene.width * 0.17, scene.height * 0.095);
  let y = Math.max(110, scene.height * 0.075);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  lines.forEach((line, i) => {
    const last = i === lines.length - 1;
    const px = fittedFont(ctx, line, base, scene.width * (last ? 0.7 : 0.86));
    ctx.fillStyle = last ? RED : '#fff';
    ctx.fillText(line, scene.width / 2, y);
    if (last) {
      drawMoon(ctx, scene.width / 2 + ctx.measureText(line).width / 2 + px * 0.34, y + px * 0.4, px * 0.22);
    }
    y += px * 1.02;
  });
  ctx.restore();
}

function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  // Outer circle minus a second circle shifted to the upper right
  ctx.arc(x, y, r, 0.35, Math.PI * 1.65);
  ctx.quadraticCurveTo(x - r * 0.25, y + r * 0.15, x + Math.cos(0.35) * r, y + Math.sin(0.35) * r);
  ctx.fill();
  ctx.restore();
}

export function drawPlayerBar(ctx: CanvasRenderingContext2D, scene: PosterScene) {
  const card = scene.cards.find((c) => c.song) || scene.cards[0];
  const meta = card?.song ? getSongDisplayMeta(card.song) : null;
  const margin = 56;
  const width = scene.width - margin * 2;
  const height = 196;
  const top = scene.height - height - 92;
  const middle = scene.width / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(14,16,32,0.72)';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(margin, top, width, height, 44);
  ctx.fill();
  ctx.stroke();

  const clip = (text: string, max: number) => {
    const chars = Array.from(text);
    if (ctx.measureText(text).width <= max) return text;
    while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > max) chars.pop();
    return `${chars.join('').trimEnd()}…`;
  };

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(clip(meta?.title || 'Judul lagu', width * 0.52), margin + 40, top + 66);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(clip(meta?.artist || 'Nama artis', width * 0.52), margin + 40, top + 104);

  // Previous, pause, next
  const cy = top + 76;
  const cx = margin + width - 150;
  ctx.fillStyle = '#fff';
  const triangle = (x: number, w: number) => {
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(x + w, cy - 16);
    ctx.lineTo(x + w, cy + 16);
    ctx.closePath();
    ctx.fill();
  };
  triangle(cx - 100, 24);
  triangle(cx + 100, -24);
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0e1020';
  ctx.fillRect(cx - 13, cy - 15, 9, 30);
  ctx.fillRect(cx + 4, cy - 15, 9, 30);

  // Progress
  const progress = card?.progress ?? 0.4;
  const barX = margin + 40;
  const barW = width - 80;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.roundRect(barX, top + 146, barW, 8, 4);
  ctx.fill();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.roundRect(barX, top + 146, barW * progress, 8, 4);
  ctx.arc(barX + barW * progress, top + 150, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `600 25px ${FONT}`;
  ctx.fillText(clip(scene.tagline.toUpperCase().split('').join(' '), width), middle, scene.height - 40);
  ctx.restore();
}
