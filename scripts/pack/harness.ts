/**
 * Browser side of scripts/pack/build.mjs: runs the studio's own split code (crop planning, local layout detection, assembly) so a
 * built-in sample is made exactly the way the app makes a split. No UI, no login: drawing layers happens in Node through `lh`.
 */
import { assembleSplit, prepareSplit, type SplitCtx } from '../../src/ui/nbSplit.ts';
import { rawToPngBytes } from '../../src/ui/imageio.ts';
import { CLOSEUPS, HAIR_BLOCKS, LAYER_PREFIX, LAYERS, layerResolution, type LayerId, ultraBodyPrompt, ultraFrontHairPrompt } from '../../src/lib/splitPlan.ts';

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const blobB64 = async (blob: Blob) => b64(new Uint8Array(await blob.arrayBuffer()));

let ctx: SplitCtx;
const w = window as unknown as Record<string, unknown>;

w.prep = async (src: string, layout?: Record<string, unknown> | null) => {
  ctx = await prepareSplit(new Blob([unb64(src)], { type: "image/png" }), (layout ?? undefined) as never);
  const crops: Record<string, unknown> = {};
  for (const [id, c] of ctx.crops) crops[id] = { b64: await blobB64(c.blob), type: c.blob.type, geom: c.geom };
  return { ref: { b64: await blobB64(ctx.ref.blob), type: ctx.ref.blob.type, width: ctx.ref.width, height: ctx.ref.height, ratio: ctx.ref.ratio }, crops, layout: ctx.local.layout };
};

/** every layer's full prompt, reference ('full' or a crop), aspect ratio and resolution */
w.plan = (full: string[], closeups: string[], ultra: string[] = []) => {
  const hair = new Map(HAIR_BLOCKS.map((b) => [b.id as string, b.prompt]));
  if (ultra.length) {
    hair.set('body', ultraBodyPrompt(ultra as LayerId[]));
    hair.set('front_hair', ultraFrontHairPrompt(ultra as LayerId[]));
    for (const id of ultra) if (!full.includes(id)) full = [...full, id];
  }
  const out: Record<string, unknown> = {};
  for (const id of full) out[id] = { prompt: LAYER_PREFIX + (hair.get(id) ?? LAYERS[id as keyof typeof LAYERS]), ref: 'full', aspect: ctx.ref.ratio, resolution: layerResolution(id) };
  for (const id of closeups) {
    const spec = CLOSEUPS[id as keyof typeof CLOSEUPS];
    out[id] = { prompt: LAYER_PREFIX + spec.prompt, ref: spec.crop, aspect: spec.crop === 'eyes' ? '16:9' : '3:4', resolution: layerResolution(id) };
  }
  return out;
};

w.assemble = async (name: string, ids: string[], files: Record<string, string>) => {
  const done = new Map<string, { file: File; version: number }>();
  for (const [id, s] of Object.entries(files)) done.set(id, { file: new File([unb64(s)], `${id}.png`, { type: 'image/png' }), version: 1 });
  const r = await assembleSplit(ctx, name, ids, done, new Map());
  const entries = [];
  for (const e of r.entries) entries.push({ name: e.name, b64: b64(await rawToPngBytes(e.image)) });
  return { manifest: r.manifest, entries, warnings: r.warnings };
};
w.ready = true;
