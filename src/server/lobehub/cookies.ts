/** Hands the `Set-Cookie` headers LobeHub answered with back to the browser, and keeps the answer out of every cache. */
export const withSetCookies = <T extends Response>(response: T, setCookies: string[]): T => {
  for (const cookie of setCookies) response.headers.append('set-cookie', cookie);
  response.headers.set('cache-control', 'no-store');
  return response;
};

/**
 * Cookie-authenticated writes must come from this app's own pages. Sibling `*.lobehub.com` sites are same-site, so
 * SameSite cookies alone do not stop them.
 */
export const isSameOriginRequest = (request: Request): boolean => {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site';
  return origin === new URL(request.url).origin;
};

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, status });
