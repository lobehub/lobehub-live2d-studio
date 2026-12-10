import { json } from './cookies.js';

/** Generated images live in LobeHub's own storage. Only those hosts may be fetched through us (no open proxy). */
export const isAllowedImageHost = (host: string): boolean =>
  host === 'lobehub.com' || host.endsWith('.lobehub.com') || host.endsWith('.r2.cloudflarestorage.com') || host.endsWith('.r2.dev');

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_REDIRECTS = 3;

/** `GET /api/image?url=…`: fetches a generated image server-side, so the browser can read its pixels without CORS. */
export const proxyImage = async (request: Request, fetchImpl: typeof fetch = fetch): Promise<Response> => {
  const raw = new URL(request.url).searchParams.get('url');
  let target: URL;
  try {
    target = new URL(raw ?? '');
  } catch {
    return json({ error: 'Invalid url' }, 400);
  }
  // LobeHub's `/f/<id>` file links answer with a redirect to signed storage. No cookie is sent, and every hop must pass the host rule again.
  let upstream: Response | undefined;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (target.protocol !== 'https:' || !isAllowedImageHost(target.hostname)) return json({ error: 'Host not allowed' }, 400);
    try {
      upstream = await fetchImpl(target, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      return json({ error: `Upstream fetch failed: ${(error as Error).message}` }, 502);
    }
    const location = upstream.status >= 300 && upstream.status < 400 ? upstream.headers.get('location') : null;
    if (!location) break;
    try {
      target = new URL(location, target);
    } catch {
      return json({ error: 'Invalid redirect' }, 502);
    }
  }
  if (!upstream) return json({ error: 'No response' }, 502);
  if (!upstream.ok) return json({ error: `Upstream returned ${upstream.status}` }, 502);
  const type = upstream.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) return json({ error: 'Not an image' }, 415);
  const bytes = await upstream.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return json({ error: 'Image too large' }, 413);
  return new Response(bytes, { headers: { 'cache-control': 'private, max-age=600', 'content-type': type } });
};
