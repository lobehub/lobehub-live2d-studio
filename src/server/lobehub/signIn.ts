const isRelativePath = (value: string) => value.startsWith('/') && !value.startsWith('//') && !value.includes('\\');

/**
 * LobeHub's sign-in page only follows a same-site callback after a password sign-in, so the way back goes through
 * LobeHub's `/api/live2d-studio/return`, which only sends the browser to a path on this app's own origin.
 */
export const lobehubSignInUrl = (appUrl: string, returnTo: string | null): string => {
  const to = returnTo && isRelativePath(returnTo) ? returnTo : '/';
  const url = new URL('/signin', appUrl);
  url.searchParams.set('callbackUrl', `/api/live2d-studio/return?${new URLSearchParams({ to })}`);
  return url.toString();
};
