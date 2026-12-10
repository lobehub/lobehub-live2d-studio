export interface LobehubUser {
  email: string | null;
  id: string;
  image: string | null;
  name: string | null;
}

interface Options {
  appUrl: string;
  fetch?: (input: URL, init?: RequestInit) => Promise<Response>;
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : null);

const toUser = (value: unknown): LobehubUser | null => {
  const { email, id, image, name } = (value ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || !id) return null;
  return { email: text(email), id, image: text(image), name: text(name) };
};

/** Reads and ends the LobeHub session behind the cookie the browser sent. Each result carries LobeHub's `Set-Cookie` headers. */
export const createLobehubSession = ({ appUrl, fetch = globalThis.fetch }: Options) => {
  // Server-to-server with the user's own cookie: calling as LobeHub's own origin keeps this app off LobeHub's trusted-origin list.
  const origin = new URL(appUrl).origin;

  const call = (path: string, cookie: string, method: 'GET' | 'POST') =>
    fetch(new URL(`/api/auth/${path}`, appUrl), {
      body: method === 'POST' ? '{}' : undefined,
      cache: 'no-store',
      headers: { accept: 'application/json', cookie, origin, ...(method === 'POST' && { 'content-type': 'application/json' }) },
      method,
      signal: AbortSignal.timeout(10_000),
    });

  const read = async (cookie: string | null) => {
    if (!cookie) return { setCookies: [] as string[], user: null as LobehubUser | null };
    const response = await call('get-session', cookie, 'GET');
    if (!response.ok) throw new Error(`LobeHub get-session returned ${response.status}`);
    const body = (await response.json()) as { needsRefresh?: boolean; user?: unknown } | null;
    const setCookies = response.headers.getSetCookie();
    // LobeHub slides the session only on a POST: without it, someone who only uses this app is signed out when the cookie runs out.
    if (body?.needsRefresh) {
      const refreshed = await call('get-session', cookie, 'POST');
      if (refreshed.ok) setCookies.push(...refreshed.headers.getSetCookie());
    }
    return { setCookies, user: toUser(body?.user) };
  };

  const signOut = async (cookie: string | null) => {
    if (!cookie) return { setCookies: [] as string[] };
    const response = await call('sign-out', cookie, 'POST');
    if (!response.ok) throw new Error(`LobeHub sign-out returned ${response.status}`);
    return { setCookies: response.headers.getSetCookie() };
  };

  return { read, signOut };
};
