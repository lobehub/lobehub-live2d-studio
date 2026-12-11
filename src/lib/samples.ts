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
