import superjson from 'superjson';

import { getLobehubAppUrl } from '../lobehub/appUrl.js';
import { createLobehubSession } from '../lobehub/session.js';
import { WORKSPACE_ID } from '../lobehub/proxy.js';
import type { Actor } from './store.js';

/**
 * Who is asking and in which space: the signed-in LobeHub account behind the cookie, and (for `X-Workspace-Id`) only if that account
 * really belongs to the workspace, which LobeHub itself says. Anything else is no actor.
 */
export const resolveActorFromLobehub = async (request: Request, fetchImpl: typeof fetch = fetch, appUrl: string = getLobehubAppUrl()): Promise<Actor | null> => {
  const cookie = request.headers.get('cookie');
  if (!cookie) return null;
  let userId: string | undefined;
  try {
    userId = (await createLobehubSession({ appUrl, fetch: fetchImpl as never }).read(cookie)).user?.id;
  } catch {
    return null;
  }
  if (!userId) return null;
  // a picture tag cannot send headers, so a file link may name the workspace in the address instead
  const workspaceId = request.headers.get('x-workspace-id') ?? new URL(request.url).searchParams.get('ws');
  if (!workspaceId) return { userId, workspaceId: null };
  if (!WORKSPACE_ID.test(workspaceId)) return null;
  try {
    const res = await fetchImpl(new URL('/trpc/lambda/workspace.list?batch=1&input=%7B%7D', appUrl), { cache: 'no-store', headers: { accept: 'application/json', cookie }, redirect: 'manual' });
    const body = (await res.json()) as { result?: { data: never } }[];
    const list = superjson.deserialize(body[0].result!.data) as { id: string }[];
    return list.some((w) => w.id === workspaceId) ? { userId, workspaceId } : null;
  } catch {
    return null;
  }
};
