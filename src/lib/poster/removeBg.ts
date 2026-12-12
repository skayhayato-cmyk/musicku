/**
 * Background removal runs in the browser with @imgly/background-removal (AGPL-3.0).
 * The model is downloaded on first use and then cached by the browser.
 */
export async function removePhotoBackground(
  photo: ImageBitmap,
  highQuality: boolean,
  onProgress: (label: string) => void
): Promise<ImageBitmap> {
  const canvas = document.createElement('canvas');
  canvas.width = photo.width;
  canvas.height = photo.height;
  canvas.getContext('2d')!.drawImage(photo, 0, 0);
  const input = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Foto gagal dibaca'))), 'image/png')
  );

  onProgress('Menyiapkan…');
  const { removeBackground } = await import('@imgly/background-removal');
  const result = await removeBackground(input, {
    model: highQuality ? 'isnet_fp16' : 'isnet_quint8',
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      if (key.startsWith('fetch') && total) {
        onProgress(`Mengunduh model ${Math.round((current / total) * 100)}%`);
      } else if (key.startsWith('compute')) {
        onProgress('Memisahkan objek…');
      }
    },
  });
  return cleanEdges(await createImageBitmap(result));
}

/** Clears blobs far smaller than the main subject, such as stray bits of scenery */
function removeSpecks({ data, width, height }: ImageData, minShare = 0.03) {
  const labels = new Int32Array(width * height);
  const sizes = [0];
  const stack: number[] = [];
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] || !data[start * 4 + 3]) continue;
    const label = sizes.length;
    let size = 0;
    labels[start] = label;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % width;
      for (const next of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (next < 0 || next >= labels.length || labels[next] || !data[next * 4 + 3]) continue;
        labels[next] = label;
        stack.push(next);
      }
    }
    sizes.push(size);
  }
  const largest = sizes.reduce((max, size) => Math.max(max, size), 0);
  for (let p = 0; p < labels.length; p++) {
    if (labels[p] && sizes[labels[p]] < largest * minShare) data[p * 4 + 3] = 0;
  }
}

/** The small model leaves faint ghosts of the background; fade those out, keep soft edges */
async function cleanEdges(cutout: ImageBitmap): Promise<ImageBitmap> {
  const canvas = document.createElement('canvas');
  canvas.width = cutout.width;
  canvas.height = cutout.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(cutout, 0, 0);
  cutout.close();
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < image.data.length; i += 4) {
    const t = Math.min(1, Math.max(0, (image.data[i] - 80) / 140));
    image.data[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  removeSpecks(image);
  ctx.putImageData(image, 0, 0);
  return createImageBitmap(canvas);
}
