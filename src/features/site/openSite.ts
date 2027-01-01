import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { openExternalUrl } from '@/lib/share';

export type Site = { url: string; title: string };
export const useSiteSheet = create<{ site: Site | null }>(() => ({ site: null }));
export const closeSite = () => useSiteSheet.setState({ site: null });

/**
 * An outside page without leaving Hangoutz (ADR-093): in a sheet on the web, in the in-app browser
 * on a phone. Not for signing in, booking or paying: those need the real address bar.
 */
export function openSite(url: string, title: string): void {
  if (Platform.OS !== 'web') void WebBrowser.openBrowserAsync(url).catch(() => undefined);
  else if (/^https?:\/\//i.test(url)) useSiteSheet.setState({ site: { url, title } });
  else openExternalUrl(url);
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};
