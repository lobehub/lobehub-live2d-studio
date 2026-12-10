import { createImageTopic, fetchGeneratedBlob, generateImage, uploadReference } from '../lib/lobehub.ts';
import type { PartManifest } from '../core/zip.ts';
import { LAYER_PREFIX, LAYERS, type LayerId, nearestRatio, paddedSize, type Tier } from '../lib/splitPlan.ts';
import { blobToRaw, canvasToPngBytes, rawToCanvas } from './imageio.ts';
import { splitLocal } from './model.ts';

export interface SplitProgress {
  done: number;
  /** layer being drawn right now */
  doing: LayerId[];
  total: number;
}

/** Layers already drawn (kept between attempts, so a retry pays only for what is missing). */
export type LayerCache = Map<LayerId, File>;

const MAX_REFERENCE_BYTES = 3.8 * 1024 * 1024;
/** The local split supplies the parts the image model draws poorly at full-picture scale. */
const LOCAL_PARTS = new Set(['face', 'eye_l', 'eye_r', 'mouth']);

const toBlob = (c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('encode failed'))), type, quality));

/** The picture on a white canvas of exactly a ratio the model takes, small enough to upload. */
export async function prepareReference(source: Blob): Promise<{ blob: Blob; height: number; ratio: ReturnType<typeof nearestRatio>; width: number }> {
  const bmp = await createImageBitmap(source);
  const ratio = nearestRatio(bmp.width, bmp.height);
  const { canvasH, canvasW, scale } = paddedSize(bmp.width, bmp.height, ratio);
  const c = document.createElement('canvas');
  c.width = canvasW;
  c.height = canvasH;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvasW, canvasH);
  const w = bmp.width * scale;
  const h = bmp.height * scale;
  g.drawImage(bmp, (canvasW - w) / 2, (canvasH - h) / 2, w, h);
  bmp.close();
  let blob = await toBlob(c, 'image/png');
  if (blob.size > MAX_REFERENCE_BYTES) blob = await toBlob(c, 'image/jpeg', 0.92);
  return { blob, height: canvasH, ratio, width: canvasW };
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const run = async () => {
    while (next < items.length) await work(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
}

/**
 * Splits a picture into rig layers with Nano Banana 3, on the signed-in account's credits: the model draws the hair, body and
 * arms as same-canvas transparent layers; the face, eyes and mouth are cut from the picture itself. Returns PNGs named for the
 * parts they are, ready for the layered import.
 */
export async function runNbSplit(opts: { cache: LayerCache; onProgress: (p: SplitProgress) => void; signal: AbortSignal; source: Blob; tier: Tier }): Promise<File[]> {
  const { cache, onProgress, signal, source, tier } = opts;
  const ref = await prepareReference(source);
  const missing = tier.layers.filter((id) => !cache.has(id));
  const doing = new Set<LayerId>();
  const report = () => onProgress({ doing: [...doing], done: tier.layers.filter((id) => cache.has(id)).length, total: tier.layers.length });
  onProgress({ doing: [], done: tier.layers.length - missing.length, total: tier.layers.length });

  if (missing.length) {
    const url = await uploadReference(ref.blob, ref.blob.type === 'image/png' ? 'live2d-source.png' : 'live2d-source.jpg');
    const topicId = await createImageTopic();
    await pool(missing, 3, async (id) => {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      doing.add(id);
      report();
      try {
        const img = await generateImage({ aspectRatio: ref.ratio, imageUrls: [url], prompt: LAYER_PREFIX + LAYERS[id], resolution: '2K', topicId }, { signal });
        cache.set(id, new File([await fetchGeneratedBlob(img.url)], `${id}.png`, { type: 'image/png' }));
      } finally {
        doing.delete(id);
        report();
      }
    });
  }

  // face, eyes and mouth: cut from the picture at full resolution, then placed on the model's canvas
  const first = cache.get(tier.layers[0])!;
  const bmp = await createImageBitmap(first);
  const aiW = bmp.width;
  const aiH = bmp.height;
  bmp.close();
  const raw = await blobToRaw(ref.blob, 2048);
  const local = splitLocal('source', raw);
  const k = aiW / raw.width;

  const parts: PlacedLayer[] = [];
  for (const id of tier.layers) {
    const placed = await trimLayer(cache.get(id)!);
    if (placed) parts.push({ ...placed, id });
  }
  for (const part of local.parts) {
    if (!LOCAL_PARTS.has(part.id)) continue;
    const w = Math.max(1, Math.round(part.image.width * k));
    const h = Math.max(1, Math.round(part.image.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(rawToCanvas(part.image), 0, 0, w, h);
    parts.push({ bytes: await canvasToPngBytes(c), h, id: part.id as LayerOrLocal, w, x: Math.round(part.x * k), y: Math.round(part.y * k) });
  }
  const manifest: PartManifest = {
    name: source instanceof File ? source.name.replace(/\.[^.]+$/, '') : 'ai-split',
    canvas: { height: aiH, width: aiW },
    format: 'lobehub-live2d-studio/parts@1',
    parts: parts.map((p) => ({ file: `${p.id}.png`, id: p.id, x: p.x, y: p.y, ...META[p.id], ...(p.id === 'arm_l' || p.id === 'arm_r' ? { pivot: shoulder(p) } : {}) })),
  };
  return [
    ...parts.map((p) => new File([p.bytes as BlobPart], `${p.id}.png`, { type: 'image/png' })),
    new File([JSON.stringify(manifest)], 'manifest.json', { type: 'application/json' }),
  ];
}

type LayerOrLocal = LayerId | 'face' | 'eye_l' | 'eye_r' | 'mouth';
interface PlacedLayer { bytes: Uint8Array; h: number; id: LayerOrLocal; w: number; x: number; y: number }

/** z order, labels and group of each part, as the sample model declares them */
const META: Record<LayerOrLocal, { group: string; name: string; nameZh: string; z: number }> = {
  arm_l: { group: 'body', name: 'Left Arm', nameZh: '左臂', z: 4.5 },
  arm_r: { group: 'body', name: 'Right Arm', nameZh: '右臂', z: 4.5 },
  back_hair: { group: 'hair', name: 'Back Hair', nameZh: '后发', z: 1 },
  body: { group: 'body', name: 'Body & Legs', nameZh: '身体与双腿', z: 3 },
  eye_l: { group: 'face', name: 'Left Eye', nameZh: '左眼', z: 9 },
  eye_r: { group: 'face', name: 'Right Eye', nameZh: '右眼', z: 9 },
  face: { group: 'head', name: 'Face Base', nameZh: '脸底', z: 7 },
  front_hair: { group: 'hair', name: 'Front Hair', nameZh: '前发', z: 11 },
  mouth: { group: 'face', name: 'Mouth', nameZh: '嘴', z: 9 },
};

/** An arm swings about its shoulder: the top corner nearest the body. */
const shoulder = (p: PlacedLayer): [number, number] => {
  const inner = p.id === 'arm_l' ? p.x + p.w * 0.92 : p.x + p.w * 0.08;
  return [inner, p.y + p.h * 0.08];
};

/** Drops the model's faint stray pixels, then crops the layer to what is really drawn. Null when nothing is left. */
async function trimLayer(file: File): Promise<Omit<PlacedLayer, 'id'> | null> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  bmp.close();
  const img = g.getImageData(0, 0, c.width, c.height);
  const { data } = img;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4 + 3;
      if (data[i] < NOISE_ALPHA) { data[i] = 0; continue; }
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  g.putImageData(img, 0, 0);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')!.drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return { bytes: await canvasToPngBytes(out), h, w, x: x0, y: y0 };
}

/** alpha below this is the model's faint noise, not drawing */
const NOISE_ALPHA = 24;
