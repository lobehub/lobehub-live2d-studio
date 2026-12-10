import { createImageTopic, fetchGeneratedBlob, generateImage, uploadReference } from '../lib/lobehub.ts';
import type { PartManifest } from '../core/zip.ts';
import {
  CLOSEUPS,
  type CloseupGeom,
  type CloseupSpec,
  closeupGeom,
  closeupToModel,
  type CropId,
  expandRect,
  LAYER_PREFIX,
  LAYERS,
  nearestRatio,
  paddedSize,
  type Ratio,
  type Rect,
  type Tier,
  unionRect,
} from '../lib/splitPlan.ts';
import { blobToRaw, rawToCanvas } from './imageio.ts';
import { splitLocal } from './model.ts';
import type { RawImage } from '../core/types.ts';

export interface SplitProgress {
  done: number;
  /** layers being drawn right now */
  doing: string[];
  total: number;
}

/** Layers already drawn (kept between attempts, so a retry pays only for what is missing). */
export type LayerCache = Map<string, File>;

const MAX_REFERENCE_BYTES = 3.8 * 1024 * 1024;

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

/** A close-up of `rect` on a white canvas of `ratio`, enlarged to fit, ready to upload as a reference picture. */
async function cropCloseup(raw: RawImage, rect: Rect, ratio: Ratio): Promise<{ blob: Blob; geom: CloseupGeom }> {
  const geom = closeupGeom(rect, ratio);
  const c = document.createElement('canvas');
  c.width = geom.canvasW;
  c.height = geom.canvasH;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(rawToCanvas(raw), rect.x, rect.y, rect.w, rect.h, geom.ox, geom.oy, rect.w * geom.u, rect.h * geom.u);
  let blob = await toBlob(c, 'image/png');
  if (blob.size > MAX_REFERENCE_BYTES) blob = await toBlob(c, 'image/jpeg', 0.92);
  return { blob, geom };
}

/**
 * Splits a picture into rig layers with Nano Banana 3, on the signed-in account's credits. The model draws the hair, body and
 * arms as same-canvas transparent layers; with a close-up tier it also draws the face, eyes and mouth from enlarged crops of the
 * picture, otherwise those are cut from the picture itself. Returns the layer PNGs and a manifest for the layered import.
 */
export async function runNbSplit(opts: { cache: LayerCache; onProgress: (p: SplitProgress) => void; signal: AbortSignal; source: Blob; tier: Tier }): Promise<{ entries: { image: RawImage; name: string }[]; manifest: PartManifest }> {
  const { cache, onProgress, signal, source, tier } = opts;
  const total = tier.layers.length + tier.closeups.length;
  // `window.__splitTimes` records how long each stage took (milliseconds), for diagnosing a slow split
  const T0 = performance.now();
  const times: Record<string, number> = ((window as unknown as { __splitTimes?: Record<string, number> }).__splitTimes = {});
  const mark = (k: string) => (times[k] = Math.round(performance.now() - T0));
  const doing = new Set<string>();
  const report = () => onProgress({ doing: [...doing], done: [...tier.layers, ...tier.closeups].filter((id) => cache.has(id)).length, total });
  report();

  // everything that can fail without costing anything happens first
  const ref = await prepareReference(source);
  const raw = await blobToRaw(ref.blob, 2048);
  mark('prepare+decode');
  const local = splitLocal('source', raw);
  mark('splitLocal');
  const lay = local.layout;
  const rects = {
    eyes: expandRect(unionRect(lay.eyeL, lay.eyeR), 0.25, 1.2, raw.width, raw.height),
    face: expandRect(lay.face, 0.3, 0.3, raw.width, raw.height),
  };
  const cropRatio: Record<CropId, Ratio> = { eyes: '16:9', face: '3:4' };

  const missingLayers = tier.layers.filter((id) => !cache.has(id));
  const missingCloseups = tier.closeups.filter((id) => !cache.has(id));
  const needed = new Set<CropId>(missingCloseups.map((id) => CLOSEUPS[id].crop));
  const crops = new Map<CropId, { geom: CloseupGeom; url?: string }>();
  for (const id of ['face', 'eyes'] as CropId[]) {
    const { blob, geom } = await cropCloseup(raw, rects[id], cropRatio[id]);
    crops.set(id, { geom, ...(needed.has(id) ? { url: await uploadReference(blob, `closeup-${id}.${blob.type === 'image/png' ? 'png' : 'jpg'}`) } : {}) });
  }

  if (missingLayers.length || missingCloseups.length) {
    const url = missingLayers.length ? await uploadReference(ref.blob, ref.blob.type === 'image/png' ? 'live2d-source.png' : 'live2d-source.jpg') : '';
    const topicId = await createImageTopic();
    type Job = { aspectRatio: string; id: string; prompt: string; reference: string };
    const jobs: Job[] = [
      ...missingLayers.map((id) => ({ aspectRatio: ref.ratio, id, prompt: LAYER_PREFIX + LAYERS[id], reference: url })),
      ...missingCloseups.map((id) => ({ aspectRatio: cropRatio[CLOSEUPS[id].crop], id, prompt: LAYER_PREFIX + CLOSEUPS[id].prompt, reference: crops.get(CLOSEUPS[id].crop)!.url! })),
    ];
    await pool(jobs, 3, async (job) => {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      doing.add(job.id);
      report();
      try {
        const img = await generateImage({ aspectRatio: job.aspectRatio, imageUrls: [job.reference], prompt: job.prompt, resolution: '2K', topicId }, { signal });
        cache.set(job.id, new File([await fetchGeneratedBlob(img.url)], `${job.id}.png`, { type: 'image/png' }));
      } finally {
        doing.delete(job.id);
        report();
      }
    });
  }

  mark('generated');
  // decode every returned picture at the same time (the browser does it off the main thread), then do the pixel work one by one
  const baseFiles = tier.layers.map((id) => cache.get(id)!);
  const closeFiles = tier.closeups.map((id) => cache.get(id)!);
  const decoded = await Promise.all([...baseFiles, ...closeFiles].map((f) => createImageBitmap(f)));
  const bitmaps = new Map<string, ImageBitmap>([...tier.layers, ...tier.closeups].map((id, i) => [id, decoded[i]]));
  mark('decoded');
  // the model canvas is the size the model returned for the full-picture layers
  const aiW = bitmaps.get(tier.layers[0])!.width;
  const aiH = bitmaps.get(tier.layers[0])!.height;
  const k = aiW / raw.width;

  const parts: PlacedLayer[] = [];
  for (const id of tier.layers) {
    const placed = trimLayer(bitmaps.get(id)!);
    if (placed) parts.push({ ...placed, id });
  }
  mark('layers');
  // face, eyes, mouth: what the tier drew from close-ups, plus pieces cut from the picture itself where it drew none
  const axisX = lay.axisX * k;
  for (const id of tier.closeups) {
    const spec: CloseupSpec = CLOSEUPS[id];
    const placed = placeCloseup(bitmaps.get(id)!, crops.get(spec.crop)!.geom, k);
    if (!placed) continue;
    if (spec.split) {
      const [left, right] = cutAt(placed, axisX);
      if (left) parts.push({ ...left, id: `eye_l_${spec.split.role}` });
      if (right) parts.push({ ...right, id: `eye_r_${spec.split.role}` });
    } else {
      parts.push({ ...placed, id });
    }
  }
  const drawn = new Set(parts.map((p) => p.id as string));
  const eyesDrawn = tier.closeups.some((id) => id.startsWith('eye'));
  for (const id of ['face', 'eye_l', 'eye_r', 'mouth'] as const) {
    if (drawn.has(id) || (eyesDrawn && id.startsWith('eye'))) continue;
    const part = local.parts.find((p) => p.id === id);
    if (!part) continue;
    const w = Math.max(1, Math.round(part.image.width * k));
    const h = Math.max(1, Math.round(part.image.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(rawToCanvas(part.image), 0, 0, w, h);
    parts.push({ canvas: c, h, id, w, x: Math.round(part.x * k), y: Math.round(part.y * k) });
  }
  for (const bmp of bitmaps.values()) bmp.close();
  mark('placed');
  const manifest: PartManifest = {
    canvas: { height: aiH, width: aiW },
    format: 'lobehub-live2d-studio/parts@1',
    name: source instanceof File ? source.name.replace(/\.[^.]+$/, '') : 'ai-split',
    parts: parts.map((p) => ({ file: `${p.id}.png`, id: p.id, x: p.x, y: p.y, ...metaOf(p.id), ...(p.id === 'arm_l' || p.id === 'arm_r' ? { pivot: shoulder(p) } : {}) })),
  };
  // pixels go straight to the assembler: no PNG is written and read back
  const entries = parts.map((p) => ({ image: canvasToRaw(p.canvas), name: `${p.id}.png` }));
  mark('raw');
  return { entries, manifest };
}

/** A close-up layer the model returned, cropped to what is drawn and scaled to where it belongs on the model canvas. */
function placeCloseup(bmp: ImageBitmap, geom: CloseupGeom, k: number): Omit<PlacedLayer, 'id'> | null {
  const trimmed = trimLayer(bmp);
  if (!trimmed) return null;
  const q = bmp.width / geom.canvasW;
  const box = closeupToModel(geom, k, { h: trimmed.h, w: trimmed.w, x: trimmed.x, y: trimmed.y }, q);
  const w = Math.max(1, Math.round(box.w));
  const h = Math.max(1, Math.round(box.h));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(trimmed.canvas, 0, 0, w, h);
  return { canvas: c, h, w, x: Math.round(box.x), y: Math.round(box.y) };
}

/** Cuts a placed layer at a model-canvas column into the pieces on each side, each cropped to what it draws. */
function cutAt(p: Omit<PlacedLayer, 'id'>, column: number): [Omit<PlacedLayer, 'id'> | null, Omit<PlacedLayer, 'id'> | null] {
  const at = Math.min(p.w, Math.max(0, Math.round(column - p.x)));
  const piece = (sx: number, sw: number): Omit<PlacedLayer, 'id'> | null => {
    if (sw < 1) return null;
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = p.h;
    c.getContext('2d', { willReadFrequently: true })!.drawImage(p.canvas, sx, 0, sw, p.h, 0, 0, sw, p.h);
    const bmp = c;
    const t = trimCanvas(bmp);
    return t ? { canvas: t.canvas, h: t.h, w: t.w, x: p.x + sx + t.x, y: p.y + t.y } : null;
  };
  return [piece(0, at), piece(at, p.w - at)];
}

const canvasToRaw = (c: HTMLCanvasElement): RawImage => {
  const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);
  return { data: d.data, height: c.height, width: c.width };
};

interface PlacedLayer { canvas: HTMLCanvasElement; h: number; id: string; w: number; x: number; y: number }

type Meta = { group: string; name: string; nameZh: string; z: number };

/** z order, labels and group of each part, as the sample model declares them */
const BASE_META: Record<string, Meta> = {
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
const ROLE_ZH: Record<string, string> = { closed: '闭眼', highlight: '高光', iris: '虹膜', lashes: '睫毛', sclera: '眼白', smile: '笑眼', starry: '星星眼' };
const MOUTH_ZH: Record<string, string> = { mouth_a: '嘴 啊', mouth_i: '嘴 咿', mouth_o: '嘴 哦', mouth_open: '嘴 张开', mouth_smile: '嘴 微笑' };

const metaOf = (id: string): Meta => {
  const known = BASE_META[id];
  if (known) return known;
  const eye = /^eye_([lr])_(\w+)$/.exec(id);
  if (eye) {
    const role = eye[2];
    const spec = Object.values(CLOSEUPS).find((c) => (c as CloseupSpec).split?.role === role) as CloseupSpec | undefined;
    const side = eye[1] === 'l' ? '左' : '右';
    return { group: 'face', name: `${eye[1].toUpperCase()} eye ${role}`, nameZh: `${side}眼 ${ROLE_ZH[role] ?? role}`, z: spec?.split?.z ?? 10 };
  }
  return { group: 'face', name: id, nameZh: MOUTH_ZH[id] ?? id, z: 10 };
};

/** An arm swings about its shoulder: the top corner nearest the body. */
const shoulder = (p: PlacedLayer): [number, number] => {
  const inner = p.id === 'arm_l' ? p.x + p.w * 0.92 : p.x + p.w * 0.08;
  return [inner, p.y + p.h * 0.08];
};

/** Drops the model's faint stray pixels, then crops the layer to what is really drawn. Null when nothing is left. */
function trimLayer(bmp: ImageBitmap): Omit<PlacedLayer, 'id'> | null {
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, 0, 0);
  return trimCanvas(c);
}

function trimCanvas(c: HTMLCanvasElement): Omit<PlacedLayer, 'id'> | null {
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const img = g.getImageData(0, 0, c.width, c.height);
  // one 32-bit read per pixel; the alpha byte is the top one (little-endian RGBA)
  const px = new Uint32Array(img.data.buffer);
  const W = c.width;
  let x0 = W, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0, i = 0; y < c.height; y++) {
    for (let x = 0; x < W; x++, i++) {
      if (px[i] >>> 24 < NOISE_ALPHA) { px[i] = 0; continue; }
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  // only the drawn rectangle is copied across
  out.getContext('2d')!.putImageData(img, -x0, -y0, x0, y0, w, h);
  return { canvas: out, h, w, x: x0, y: y0 };
}

/** alpha below this is the model's faint noise, not drawing */
const NOISE_ALPHA = 24;
