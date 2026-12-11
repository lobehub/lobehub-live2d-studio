import { describe, expect, it } from 'vitest';

import { handleSamplesPublish, handleSamplesRead, SAMPLE_PATH, type SamplesStore } from '../src/server/samples/handlers.ts';

const memory = () => {
  const files = new Map<string, { bytes: ArrayBuffer; type: string }>();
  const store: SamplesStore = {
    async get(key) {
      const f = files.get(key);
      return f ? { body: new Response(f.bytes).body!, type: f.type } : null;
    },
    async put(key, bytes, type) { files.set(key, { bytes, type }); },
  };
  return { files, store };
};
const TOKEN = 't'.repeat(32);
const bundle: Record<string, string> = { 'a-b/manifest.json': JSON.stringify({ parts: [{ file: 'face.png' }] }), 'a-b/face.png': 'png', 'a-b/thumb.png': 'th', 'index.json': '{"samples":[]}' };
const fetchBundle = (async (u: string) => {
  const path = new URL(u).pathname.replace('/sample/', '');
  return path in bundle ? new Response(bundle[path]) : new Response('no', { status: 404 });
}) as unknown as typeof fetch;
const publish = (qs: string, token: string | undefined, store: SamplesStore | null, auth = `Bearer ${TOKEN}`) =>
  handleSamplesPublish(new Request(`https://studio.test/api/samples-publish?${qs}`, { headers: { authorization: auth }, method: 'POST' }), { fetchImpl: fetchBundle, store, token });

describe('samples paths', () => {
  it('accepts only index, manifests and pngs one folder deep', () => {
    for (const ok of ['index.json', 'moon-pianist/manifest.json', 'moon-pianist/eye_l_iris.png', 'claude/parts/arm_l.png', 'moon-pianist-ultra/split-arm_l.webp']) expect(SAMPLE_PATH.test(ok), ok).toBe(true);
    for (const bad of ['../x.png', 'a/b/c.png', 'a/parts/x/y.png', 'a/..png/x', 'a/secret.txt', 'U/face.png', '']) expect(SAMPLE_PATH.test(bad), bad).toBe(false);
  });
});

describe('publish and read', () => {
  it('refuses without the right token, and when no token is configured', async () => {
    const { store } = memory();
    expect((await publish('id=a-b', TOKEN, store, 'Bearer nope')).status).toBe(403);
    expect((await publish('id=a-b', undefined, store)).status).toBe(403);
    expect((await publish('id=a-b', 'short', store, 'Bearer short')).status).toBe(403);
  });
  it('copies a sample and its index, then serves them with cache headers', async () => {
    const { files, store } = memory();
    expect((await (await publish('id=a-b', TOKEN, store)).json()).ok).toBe(true);
    expect((await publish('index=1', TOKEN, store)).status).toBe(200);
    expect([...files.keys()].sort()).toEqual(['a-b/face.png', 'a-b/manifest.json', 'a-b/thumb.png', 'index.json']);
    const res = await handleSamplesRead(new Request('https://studio.test/api/samples?path=a-b/face.png'), store);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toContain('s-maxage');
    expect(await res.text()).toBe('png');
  });
  it('404s unknown or malformed paths and 501s without storage', async () => {
    const { store } = memory();
    expect((await handleSamplesRead(new Request('https://studio.test/api/samples?path=a-b/none.png'), store)).status).toBe(404);
    expect((await handleSamplesRead(new Request('https://studio.test/api/samples?path=../etc'), store)).status).toBe(404);
    expect((await handleSamplesRead(new Request('https://studio.test/api/samples?path=index.json'), null)).status).toBe(501);
  });
  it('rejects a manifest that names a file outside the sample folder', async () => {
    const { store } = memory();
    bundle['evil/manifest.json'] = JSON.stringify({ parts: [{ file: '../x.png' }] });
    expect((await publish('id=evil', TOKEN, store)).status).toBe(400);
  });
});
