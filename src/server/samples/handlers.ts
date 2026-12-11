import { AwsClient } from 'aws4fetch';

/**
 * Built-in sample characters kept in the studio's own R2 bucket under `samples/`, apart from the private per-user objects (`u/`).
 * They are public by design: `GET /samples/<path>` (a rewrite onto `api/samples`) serves them through our own function, so no public
 * bucket address or CORS setup is needed and the app's own origin loads them. Publishing is one POST guarded by a bearer token.
 */
export interface SamplesStore {
  get(key: string): Promise<{ body: ReadableStream<Uint8Array>; type: string } | null>;
  put(key: string, bytes: ArrayBuffer, contentType: string): Promise<void>;
}

export const SAMPLE_PATH = /^(index\.json|[a-z0-9-]{1,40}\/(manifest\.json|(parts\/)?[A-Za-z0-9_.-]{1,80}\.(png|webp)))$/;
const MAX_BYTES = 8 * 1024 * 1024;

const typeOf = (path: string): string => (path.endsWith('.json') ? 'application/json' : path.endsWith('.webp') ? 'image/webp' : 'image/png');
const text = (body: string, status: number): Response => new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' }, status });

export const r2SamplesStore = (cfg: { accessKeyId: string; bucket: string; endpoint: string; secretAccessKey: string }): SamplesStore => {
  const client = new AwsClient({ accessKeyId: cfg.accessKeyId, region: 'auto', secretAccessKey: cfg.secretAccessKey, service: 's3' });
  const url = (key: string) => `${cfg.endpoint.replace(/\/+$/, '')}/${cfg.bucket}/samples/${key}`;
  return {
    async get(key) {
      const res = await client.fetch(url(key));
      if (res.status === 404) return null;
      if (!res.ok || !res.body) throw new Error(`R2 get failed (${res.status})`);
      return { body: res.body, type: res.headers.get('content-type') ?? typeOf(key) };
    },
    async put(key, bytes, contentType) {
      const res = await client.fetch(url(key), { body: bytes, headers: { 'content-type': contentType }, method: 'PUT' });
      if (!res.ok) throw new Error(`R2 put failed (${res.status})`);
    },
  };
};

export const getSamplesStore = (env: Record<string, string | undefined> = process.env): SamplesStore | null => {
  const { R2_ACCESS_KEY_ID: accessKeyId, R2_BUCKET: bucket, R2_ENDPOINT: endpoint, R2_SECRET_ACCESS_KEY: secretAccessKey } = env;
  return accessKeyId && bucket && endpoint && secretAccessKey ? r2SamplesStore({ accessKeyId, bucket, endpoint, secretAccessKey }) : null;
};

/** `GET /samples/<path>`: a sample file from the bucket, cached by the CDN (the index for minutes, the pictures for a day). */
export const handleSamplesRead = async (request: Request, store: SamplesStore | null): Promise<Response> => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);
  const path = new URL(request.url).searchParams.get('path') ?? '';
  if (!SAMPLE_PATH.test(path)) return text('Not found', 404);
  if (!store) return text('Samples storage is not configured', 501);
  const found = await store.get(path);
  if (!found) return text('Not found', 404);
  const index = path === 'index.json' || path.endsWith('/manifest.json');
  return new Response(request.method === 'HEAD' ? null : found.body, {
    headers: {
      'access-control-allow-origin': '*',
      'cache-control': index ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' : 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      'content-type': typeOf(path),
    },
  });
};

const sameToken = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

const json = (value: unknown, status = 200): Response => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' }, status });

/**
 * `POST /api/samples-publish?id=<sample>` copies one bundled sample (`/sample/<id>/…` of this very deployment) into the bucket;
 * `?index=1` copies the bundled `index.json`. Needs `Authorization: Bearer <SAMPLES_PUBLISH_TOKEN>`; without that variable it is off.
 */
export const handleSamplesPublish = async (request: Request, deps: { fetchImpl?: typeof fetch; store: SamplesStore | null; token: string | undefined }): Promise<Response> => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const given = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!deps.token || deps.token.length < 24 || !given || !sameToken(given, deps.token)) return json({ error: 'Not allowed' }, 403);
  if (!deps.store) return json({ error: 'R2 is not configured' }, 501);
  const fetchImpl = deps.fetchImpl ?? fetch;
  const origin = new URL(request.url).origin;
  const read = async (path: string): Promise<ArrayBuffer> => {
    const res = await fetchImpl(`${origin}/sample/${path}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_BYTES) throw new Error(`${path}: too large`);
    return bytes;
  };
  const params = new URL(request.url).searchParams;
  try {
    if (params.get('index') === '1') {
      const bytes = await read('index.json');
      await deps.store.put('index.json', bytes, 'application/json');
      return json({ ok: true, files: 1 });
    }
    const id = params.get('id') ?? '';
    if (!/^[a-z0-9-]{1,40}$/.test(id)) return json({ error: 'Invalid id' }, 400);
    const manifestBytes = await read(`${id}/manifest.json`);
    const manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as { parts?: { file?: string }[]; split?: { layers?: { file?: string }[]; source?: { file?: string } } };
    // the split kept with a pack (its source picture and each layer as drawn) travels with it, or the studio opens the sample without its split
    const splitFiles = [manifest.split?.source?.file, ...(manifest.split?.layers ?? []).map((l) => l.file)];
    const files = [...new Set([...(manifest.parts ?? []).map((p) => p.file), ...splitFiles, 'thumb.png'])].filter((f): f is string => typeof f === 'string');
    if (!files.every((f) => SAMPLE_PATH.test(`${id}/${f}`))) return json({ error: 'Unexpected file name in manifest' }, 400);
    let bytes = manifestBytes.byteLength;
    for (let i = 0; i < files.length; i += 6) {
      await Promise.all(files.slice(i, i + 6).map(async (f) => {
        const data = await read(`${id}/${f}`);
        bytes += data.byteLength;
        await deps.store!.put(`${id}/${f}`, data, typeOf(f));
      }));
    }
    await deps.store.put(`${id}/manifest.json`, manifestBytes, 'application/json'); // last, so a half copy is never listed
    return json({ ok: true, files: files.length + 1, bytes });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
};
