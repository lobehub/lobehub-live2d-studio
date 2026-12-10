/**
 * Live2D Studio works in one space at a time: the person's own, or a LobeHub workspace they belong to. Like LobeHub's own pages
 * and Studio, the first path segment says which (`/acme/…`; none = personal), so a link or a sign-in return lands in the same
 * space. Every LobeHub call then carries `X-Workspace-Id`, and LobeHub scopes the history, files and billing to it.
 */

/** First path segments that are not workspace slugs. */
export const RESERVED_SEGMENTS = ['api', 'assets', 'sample'] as const;

export interface Workspace {
  avatar: string | null;
  /** Frozen by LobeHub: read-only, nothing new can be generated or charged. */
  frozen?: boolean | null;
  id: string;
  /** Billing inactive: the workspace is read-only for every member. */
  lockedOut: boolean;
  name: string;
  slug: string;
}

/** Why nothing new can be generated in this workspace, or null when it is usable. */
export const readOnlyReason = (w: Workspace | null | undefined): 'locked' | 'frozen' | null => (!w ? null : w.lockedOut ? 'locked' : w.frozen ? 'frozen' : null);

const segments = (pathname: string) => pathname.split('/').filter(Boolean);

/** The workspace slug in `pathname` (`/acme/x` → `acme`); null for the personal space. */
export const readWorkspaceSlug = (pathname: string): string | null => {
  const [first] = segments(pathname);
  if (!first || (RESERVED_SEGMENTS as readonly string[]).includes(first)) return null;
  try {
    return decodeURIComponent(first);
  } catch {
    return null;
  }
};

/** `pathname` without its workspace prefix. */
export const stripWorkspace = (pathname: string): string => {
  const rest = readWorkspaceSlug(pathname) ? segments(pathname).slice(1) : segments(pathname);
  return `/${rest.join('/')}`;
};

/** `path` inside `slug`'s space; null = personal. */
export const withWorkspace = (path: string, slug: string | null): string => (!slug ? path : path === '/' ? `/${encodeURIComponent(slug)}` : `/${encodeURIComponent(slug)}${path}`);

/** The page URL for `slug` (null = personal), keeping the rest of the URL. */
export const workspaceHref = (href: string, slug: string | null): string => {
  const url = new URL(href);
  url.pathname = withWorkspace(stripWorkspace(url.pathname), slug);
  return url.toString();
};

// ---- the space this page works in -------------------------------------------------------------------------------------

let activeWorkspaceId: string | null = null;
export const setActiveWorkspaceId = (id: string | null): void => { activeWorkspaceId = id; };
export const getActiveWorkspaceId = (): string | null => activeWorkspaceId;
export const getWorkspaceHeaders = (): Record<string, string> => (activeWorkspaceId ? { 'x-workspace-id': activeWorkspaceId } : {});

// ---- what the person last chose ---------------------------------------------------------------------------------------

const LAST_SPACE_KEY = 'live2d-studio:last-space';
const PERSONAL = 'personal';

const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** The slug of the workspace last used, or null when the last space was personal or unknown. */
export const readLastWorkspaceSlug = (): string | null => {
  const value = read(LAST_SPACE_KEY);
  return value && value !== PERSONAL ? value : null;
};

/** Remember the space in use: a workspace slug, or null for the personal space. */
export const rememberSpace = (slug: string | null): void => {
  try {
    window.localStorage.setItem(LAST_SPACE_KEY, slug ?? PERSONAL);
  } catch {
    // blocked storage: the choice is just not remembered
  }
};
