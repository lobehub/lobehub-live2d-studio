const MAX_SIDE = 2048;
const MAX_BYTES = 3.8 * 1024 * 1024;

const toBlob = (c: HTMLCanvasElement, type: string, q?: number): Promise<Blob> =>
  new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('encode failed'))), type, q));

/** A picture the user chose, shrunk until it can be uploaded (the server takes about 4 MB): longest side at most 2048, JPEG if PNG is too big. */
export async function shrinkForUpload(file: Blob): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Only PNG, JPEG or WebP pictures can be used');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size <= MAX_BYTES) { bmp.close(); return file; }
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  let out = await toBlob(c, 'image/png');
  if (out.size > MAX_BYTES) out = await toBlob(c, 'image/jpeg', 0.9);
  if (out.size > MAX_BYTES) out = await toBlob(c, 'image/jpeg', 0.75);
  if (out.size > MAX_BYTES) throw new Error('The picture is too large to upload');
  return out;
}
