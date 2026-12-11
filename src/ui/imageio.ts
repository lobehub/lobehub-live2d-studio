import type { RawImage } from '@lobehub/live2d-runtime';

export const MAX_DIM = 1024;

export function rawToCanvas(img: RawImage): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const data = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  c.getContext('2d')!.putImageData(data, 0, 0);
  return c;
}

export function bitmapToRaw(bmp: ImageBitmap | HTMLImageElement, maxDim = MAX_DIM): RawImage {
  const w0 = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width;
  const h0 = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height;
  const k = Math.min(1, maxDim / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: d.data };
}

export async function blobToRaw(blob: Blob, maxDim = MAX_DIM): Promise<RawImage> {
  const bmp = await createImageBitmap(blob);
  const raw = bitmapToRaw(bmp, maxDim);
  bmp.close();
  return raw;
}

export async function urlToRaw(url: string, maxDim = MAX_DIM): Promise<RawImage> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url}: ${res.status}`);
  const blob = await res.blob();
  if (blob.type.includes('svg') || url.endsWith('.svg')) {
    const img = new Image();
    const obj = URL.createObjectURL(new Blob([await blob.arrayBuffer()], { type: 'image/svg+xml' }));
    await new Promise<void>((ok, bad) => {
      img.onload = () => ok();
      img.onerror = () => bad(new Error('svg decode failed'));
      img.src = obj;
    });
    const raw = bitmapToRaw(img, maxDim);
    URL.revokeObjectURL(obj);
    return raw;
  }
  return blobToRaw(blob, maxDim);
}

export function canvasToPngBytes(c: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((ok, bad) => {
    c.toBlob(async (b) => {
      if (!b) return bad(new Error('toBlob failed'));
      ok(new Uint8Array(await b.arrayBuffer()));
    }, 'image/png');
  });
}

export function rawToPngBytes(img: RawImage): Promise<Uint8Array> {
  return canvasToPngBytes(rawToCanvas(img));
}

export function downloadBytes(bytes: Uint8Array | string, name: string, mime: string): void {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
