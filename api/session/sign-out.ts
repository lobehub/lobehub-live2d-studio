import { getLobehubAppUrl } from '../../src/server/lobehub/appUrl.js';
import { isSameOriginRequest, json, withSetCookies } from '../../src/server/lobehub/cookies.js';
import { createLobehubSession } from '../../src/server/lobehub/session.js';

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return json({ error: 'Cross-origin request refused' }, 403);
  try {
    const { setCookies } = await createLobehubSession({ appUrl: getLobehubAppUrl() }).signOut(request.headers.get('cookie'));
    return withSetCookies(json({ ok: true }), setCookies);
  } catch (error) {
    console.warn('[live2d-studio] could not sign out of LobeHub', error);
    return withSetCookies(json({ error: 'LobeHub is unavailable' }, 502), []);
  }
}
