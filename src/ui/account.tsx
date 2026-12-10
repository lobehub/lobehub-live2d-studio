import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { fetchSession, fetchWorkspaces, type LobehubUser, type SessionInfo, signOut } from '../lib/lobehub.ts';
import { readLastWorkspaceSlug, readOnlyReason, readWorkspaceSlug, rememberSpace, setActiveWorkspaceId, type Workspace, workspaceHref } from '../lib/workspace.ts';

export type SessionState = SessionInfo | null | 'loading' | 'down';

/** Where the page is working, once the address and the account's workspaces have been read. */
export type SpaceState =
  | { status: 'resolving' }
  | { status: 'ready'; workspace: Workspace | null }
  /** a workspace is in the address, but nobody is signed in to say whether they belong to it */
  | { status: 'signin' }
  /** the address names a workspace this account is not in (or that no longer exists) */
  | { status: 'missing' }
  /** LobeHub could not be reached, so the workspace in the address cannot be checked */
  | { status: 'unreachable' };

export interface Account {
  /** LobeHub answered 401: the session ended elsewhere, so show the signed-out state */
  expire: () => void;
  /** why nothing new can be generated here: a locked or frozen workspace */
  readOnly: 'locked' | 'frozen' | null;
  ready: boolean;
  session: SessionState;
  signOutNow: () => Promise<void>;
  space: SpaceState;
  /** go to another space (a workspace slug, or null for the personal one): the page reloads in it */
  switchSpace: (slug: string | null) => void;
  user: LobehubUser | null;
  /** the workspace list could not be read (the message), so only the personal space is offered */
  workspacesError: string;
  retryWorkspaces: () => void;
  workspaces: Workspace[];
}

const Ctx = createContext<Account | null>(null);

export const useAccount = (): Account => {
  const a = useContext(Ctx);
  if (!a) throw new Error('AccountProvider missing');
  return a;
};

/**
 * Knows who is signed in and which LobeHub workspace the address names, before anything is generated: every call the page makes
 * after that carries the workspace, so history, files and billing all follow it. The space is resolved while rendering, so
 * children's first requests already have it.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>('loading');
  const [workspaces, setWorkspaces] = useState<Workspace[] | null>(null);
  const [workspacesError, setWorkspacesError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [slug] = useState(() => (typeof window === 'undefined' ? null : readWorkspaceSlug(window.location.pathname)));
  const [remembered] = useState(() => (typeof window === 'undefined' || slug ? null : readLastWorkspaceSlug()));

  useEffect(() => {
    fetchSession().then(setSession, () => setSession('down'));
  }, []);
  const user = session && session !== 'loading' && session !== 'down' ? session.user : null;
  useEffect(() => {
    if (!user) return;
    // a failed list proves nothing about any workspace, so it is read as "none known" only for the personal space
    setWorkspacesError('');
    fetchWorkspaces().then(setWorkspaces, (e: Error) => { setWorkspaces(null); setWorkspacesError(e.message || 'failed'); });
  }, [user, attempt]);
  const retryWorkspaces = useCallback(() => setAttempt((n) => n + 1), []);

  const space = useMemo<SpaceState>(() => {
    if (session === 'loading') return slug || remembered ? { status: 'resolving' } : { status: 'ready', workspace: null };
    if (session === 'down') return slug ? { status: 'unreachable' } : { status: 'ready', workspace: null };
    if (!user) return slug ? { status: 'signin' } : { status: 'ready', workspace: null };
    if (workspaces === null) {
      // the list failed: a workspace in the address cannot be checked, but the personal space still works
      if (workspacesError) return slug ? { status: 'unreachable' } : { status: 'ready', workspace: null };
      return slug || remembered ? { status: 'resolving' } : { status: 'ready', workspace: null };
    }
    if (slug) {
      const w = workspaces.find((x) => x.slug === slug);
      return w ? { status: 'ready', workspace: w } : { status: 'missing' };
    }
    const back = remembered ? workspaces.find((x) => x.slug === remembered && !x.lockedOut) : undefined;
    return back ? { status: 'resolving' } : { status: 'ready', workspace: null };
  }, [session, slug, remembered, user, workspaces, workspacesError]);

  // set while rendering (not in an effect) so the children's first LobeHub calls already carry the workspace
  setActiveWorkspaceId(space.status === 'ready' ? (space.workspace?.id ?? null) : null);

  useEffect(() => {
    if (!remembered || workspaces === null) return;
    const back = workspaces.find((x) => x.slug === remembered && !x.lockedOut);
    // opening the studio with no workspace in the address returns to the one the person left; a gone one is forgotten
    if (back) window.location.replace(workspaceHref(window.location.href, back.slug));
    else rememberSpace(null);
  }, [remembered, workspaces]);
  useEffect(() => {
    if (space.status === 'ready') rememberSpace(space.workspace?.slug ?? null);
  }, [space]);

  const signOutNow = useCallback(async () => {
    await signOut();
    setSession({ lobehubUrl: '', user: null });
    setWorkspaces(null);
  }, []);
  const expire = useCallback(() => setSession({ lobehubUrl: '', user: null }), []);
  const switchSpace = useCallback((to: string | null) => {
    if (to === slug) return;
    // leaving for the personal space must stick: opening the studio bare returns to the last space
    rememberSpace(to);
    window.location.assign(workspaceHref(window.location.href, to));
  }, [slug]);

  const value = useMemo<Account>(
    () => ({
      expire,
      ready: space.status === 'ready',
      readOnly: space.status === 'ready' ? readOnlyReason(space.workspace) : null,
      session,
      signOutNow,
      space,
      switchSpace,
      retryWorkspaces,
      user,
      workspaces: workspaces ?? [],
      workspacesError,
    }),
    [expire, retryWorkspaces, session, signOutNow, space, switchSpace, user, workspaces, workspacesError],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
