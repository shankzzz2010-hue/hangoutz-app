/**
 * Routes anyone can open, signed in or not: the web vote page, legal text, the showcase, the
 * statistics page (which shows nothing without its key), and
 * place and listing pages (so shared links work for people without an account). `/listing/new` is
 * a form for signed-in people, not a listing: treated as public, a refresh there would be sent to
 * the welcome screen before the session had loaded.
 */
export function isPublicPath(path: string): boolean {
  if (path === '/listing/new') return false;
  return /^\/(p|legal|add|place|listing)\//.test(path) || path === '/_design' || path === '/stats';
}
