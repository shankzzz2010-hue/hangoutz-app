import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { openExternalUrl } from '@/lib/share';

export type Site = { url: string; title: string };
type Showing = Site & { how: 'asking' | 'inside' | 'blocked' };
export const useSiteSheet = create<{ site: Showing | null }>(() => ({ site: null }));
export const closeSite = () => useSiteSheet.setState({ site: null });

/**
 * One way out of Hangoutz on the web: a small window on top, which a phone shows as a page to come
 * back from (founder, 2027-01-02). False when the browser would not open it. The page opened never
 * gets hold of ours.
 */
export function openWindow(url: string): boolean {
  if (Platform.OS !== 'web') {
    openExternalUrl(url);
    return true;
  }
  const w = window.open('', '_blank', 'popup,width=520,height=780');
  if (!w) return false;
  w.opener = null;
  w.location.replace(url);
  return true;
}

const secure = (url: string) => url.replace(/^http:/i, 'https:');
const known = new Map<string, Promise<boolean>>();
const answers = new Map<string, boolean>();
/** Whether the site lets itself be shown here (functions/api/can-show.ts). No answer means no. */
export function canShow(url: string): Promise<boolean> {
  const key = secure(url);
  const had = known.get(key);
  if (had) return had;
  const asked = fetch(`/api/can-show?url=${encodeURIComponent(key)}`)
    .then(async (r) => {
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) return false;
      return ((await r.json()) as { ok?: boolean }).ok === true;
    })
    .catch(() => false)
    .then((ok) => {
      answers.set(key, ok);
      return ok;
    });
  known.set(key, asked);
  return asked;
}

/**
 * An outside page without leaving Hangoutz (ADR-093): in a sheet on the web, in the in-app browser
 * on a phone. A site that refuses opens in the small window by itself, with nothing to choose.
 * Not for signing in, booking or paying: those need the real address bar.
 */
export function openSite(url: string, title: string): void {
  if (Platform.OS !== 'web') return void WebBrowser.openBrowserAsync(url).catch(() => undefined);
  if (!/^https?:\/\//i.test(url)) return openExternalUrl(url);
  // Known already to refuse: straight to the window, while the tap still counts.
  if (answers.get(secure(url)) === false && openWindow(url)) return;
  useSiteSheet.setState({ site: { url, title, how: 'asking' } });
  void canShow(url).then((ok) => {
    const now = useSiteSheet.getState().site;
    // Closed, or something else opened, while we asked.
    if (now?.url !== url) return;
    if (ok) useSiteSheet.setState({ site: { ...now, how: 'inside' } });
    else if (openWindow(url)) closeSite();
    else useSiteSheet.setState({ site: { ...now, how: 'blocked' } });
  });
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};
