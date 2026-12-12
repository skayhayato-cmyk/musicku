import { Song } from '../../types';
import { getBestThumbnail } from '../utils';

const cache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  let pending = cache.get(src);
  if (!pending) {
    pending = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        cache.delete(src);
        resolve(null);
      };
      img.src = src;
    });
    cache.set(src, pending);
  }
  return pending;
}

/**
 * Cover art goes through our own server: an image from another origin without CORS
 * headers would block downloading the canvas.
 */
export function getCoverSrc(song: Song): string {
  let url = getBestThumbnail(song.thumbnails);
  if (!/^https?:/.test(url)) return url;
  url = url.replace(/=w\d+-h\d+/, '=w800-h800');
  return `/api/ytmusic/image?url=${encodeURIComponent(url)}`;
}

/** Reads the photo upright and keeps it small enough for phones */
export async function preparePhoto(file: File, maxSide = 1600): Promise<ImageBitmap> {
  const original = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = maxSide / Math.max(original.width, original.height);
  if (scale >= 1) return original;
  const resized = await createImageBitmap(original, {
    resizeWidth: Math.round(original.width * scale),
    resizeHeight: Math.round(original.height * scale),
    resizeQuality: 'high',
  });
  original.close();
  return resized;
}
