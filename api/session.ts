import { getLobehubAppUrl } from '../src/server/lobehub/appUrl.js';
import { json, withSetCookies } from '../src/server/lobehub/cookies.js';
import { createLobehubSession } from '../src/server/lobehub/session.js';

export async function GET(request: Request): Promise<Response> {
  const appUrl = getLobehubAppUrl();
  try {
    const { setCookies, user } = await createLobehubSession({ appUrl }).read(request.headers.get('cookie'));
    return withSetCookies(json({ lobehubUrl: new URL(appUrl).origin, user }), setCookies);
  } catch (error) {
    console.warn('[live2d-studio] could not read the LobeHub session', error);
    return withSetCookies(json({ error: 'LobeHub is unavailable' }, 502), []);
  }
}
