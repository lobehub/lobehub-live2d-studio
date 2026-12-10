import { getLobehubAppUrl } from '../../src/server/lobehub/appUrl.js';
import { lobehubSignInUrl } from '../../src/server/lobehub/signIn.js';

// `/api/session/sign-in?to=/` sends the browser to LobeHub's sign-in page, which brings it back afterwards.
export function GET(request: Request): Response {
  return Response.redirect(lobehubSignInUrl(getLobehubAppUrl(), new URL(request.url).searchParams.get('to')), 302);
}
