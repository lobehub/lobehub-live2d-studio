/** One built-in character the studio can load. `base` is the folder holding its `manifest.json` and part PNGs. */
export interface SampleEntry {
  base: string;
  id: string;
  name: string;
  nameZh?: string;
  /** a small picture for the picker; resolved like `base` */
  thumb?: string;
}

const isString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/**
 * Reads a samples index (`{ "samples": [...] }`). Relative `base` / `thumb` paths are resolved against the index's own
 * address, so the same index works from the app's folder, from a CDN or from object storage. Entries without an id or a
 * base, or marked `"hidden": true`, are dropped, and duplicates keep the first.
 */
export function resolveSamples(json: unknown, indexUrl: string): SampleEntry[] {
  const list = (json as { samples?: unknown })?.samples;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: SampleEntry[] = [];
  for (const raw of list as Record<string, unknown>[]) {
    if (!raw || !isString(raw.id) || !isString(raw.base) || seen.has(raw.id) || raw.hidden === true) continue;
    seen.add(raw.id);
    const abs = (p: string) => new URL(p.endsWith('/') || p.includes('.') ? p : `${p}/`, indexUrl).toString();
    out.push({
      base: new URL(raw.base.endsWith('/') ? raw.base : `${raw.base}/`, indexUrl).toString(),
      id: raw.id,
      name: isString(raw.name) ? raw.name : raw.id,
      ...(isString(raw.nameZh) ? { nameZh: raw.nameZh } : {}),
      ...(isString(raw.thumb) ? { thumb: abs(raw.thumb) } : {}),
    });
  }
  return out;
}

/** Where the index lives: `VITE_SAMPLES_URL` (a CDN or storage address) when set, else the app's own `sample/index.json`. */
export const samplesIndexUrl = (): string => {
  const custom = import.meta.env.VITE_SAMPLES_URL as string | undefined;
  const raw = custom || `${import.meta.env.BASE_URL}sample/index.json`;
  return new URL(raw, typeof location === 'undefined' ? 'http://localhost/' : location.href).toString();
};

let cached: Promise<SampleEntry[]> | null = null;

/** The available samples. A failed or empty index falls back to the one bundled character so the studio always has a model. */
export function fetchSamples(): Promise<SampleEntry[]> {
  cached ??= (async () => {
    const url = samplesIndexUrl();
    try {
      const res = await fetch(url);
      if (res.ok) {
        const list = resolveSamples(await res.json(), url);
        if (list.length) return list;
      }
    } catch {
      // fall through to the bundled sample
    }
    const base = new URL(`${import.meta.env.BASE_URL}sample/claude/`, typeof location === 'undefined' ? 'http://localhost/' : location.href).toString();
    return [{ base, id: 'claude', name: 'Claude', nameZh: 'Claude' }];
  })();
  return cached;
}

/** the raw split a sample pack keeps (`split` in its manifest.json): the picture it came from and each layer as drawn */
export interface SampleSplit { layers: Map<string, File>; source: Blob; tierId: string }

/** Reads the split kept with a sample pack, or null when the pack has none (or it cannot be read: the sample still opens). */
export async function readSampleSplit(base: string, manifest: unknown): Promise<SampleSplit | null> {
  const split = (manifest as { split?: { layers?: { file: string; id: string }[]; source?: { file: string }; tier?: string } })?.split;
  if (!split?.source?.file || !Array.isArray(split.layers) || !split.layers.length) return null;
  const get = async (file: string): Promise<Blob> => {
    const res = await fetch(new URL(file, base).toString());
    if (!res.ok) throw new Error(`fetch ${file}: ${res.status}`);
    return res.blob();
  };
  try {
    const [source, files] = await Promise.all([get(split.source.file), Promise.all(split.layers.map(async (l) => [l.id, new File([await get(l.file)], `${l.id}.png`, { type: 'image/png' })] as const))]);
    return { layers: new Map(files), source, tierId: split.tier ?? 'standard' };
  } catch (e) {
    console.warn('[live2d-studio] the sample split could not be read', e);
    return null;
  }
}
