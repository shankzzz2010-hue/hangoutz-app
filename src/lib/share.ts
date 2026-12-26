import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';

import { APP_NAME, PUBLIC_WEB_URL } from './config';

/**
 * Links that open without an account. On web without a configured host we use the current origin,
 * so local and preview builds share working links.
 */
export const planLink = (shareCode: string) => appLink(`/p/${shareCode}`);
export const listingLink = (id: string) => appLink(`/listing/${id}`);
export const placeLink = (id: string) => appLink(`/place/${id}`);

function appLink(path: string): string {
  if (PUBLIC_WEB_URL) return `${PUBLIC_WEB_URL}${path}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined')
    return `${window.location.origin}${path}`;
  return Linking.createURL(path);
}

/** The place, event or plan a message links to, when the link is one of ours. */
export function linkedScreen(body: string): `/${string}` | null {
  const base = appLink('/').replace(/\/$/, '');
  for (const word of body.split(/\s+/)) {
    const path = word.startsWith(`${base}/`) ? word.slice(base.length) : '';
    if (/^\/(place|listing|p)\/[\w-]+$/.test(path)) return path as `/${string}`;
  }
  return null;
}

/** Native share sheet (WhatsApp, Telegram...) on phones; Web Share API or copy on web. */
export async function shareLink(
  title: string,
  text: string,
  url: string,
): Promise<'shared' | 'copied' | 'dismissed'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.share) {
      try {
        await nav.share({ title, text, url });
        return 'shared';
      } catch {
        return 'dismissed';
      }
    }
    await Clipboard.setStringAsync(url);
    return 'copied';
  }
  const r = await Share.share({ message: `${text}: ${url}`, url, title });
  return r.action === Share.dismissedAction ? 'dismissed' : 'shared';
}

export function sharePlan(
  title: string,
  shareCode: string,
): Promise<'shared' | 'copied' | 'dismissed'> {
  return shareLink(title, planShareText(title), planLink(shareCode));
}

/** WhatsApp's documented share link: opens the app (or WhatsApp Web) with the text filled in. */
export function whatsappShareUrl(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
}

/** Telegram's documented share link: the person picks the chat in Telegram. */
export function telegramShareUrl(text: string, url: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
}

export function planShareText(title: string): string {
  return `Are you in for "${title}"?`;
}

export const copyLink = (url: string) => Clipboard.setStringAsync(url);

/** The page that lets someone send you a friend request (it never adds anyone by itself). */
export const inviteLink = (username: string) => appLink(`/add/${encodeURIComponent(username)}`);

/** Share your invite link through the share sheet (WhatsApp, Telegram...) or copy it. */
export function shareInvite(username: string): Promise<'shared' | 'copied' | 'dismissed'> {
  return shareLink(
    `Add me on ${APP_NAME}`,
    `Add me on ${APP_NAME} so we can see what we both want to do and plan it: @${username}`,
    inviteLink(username),
  );
}

export async function shareUsername(username: string): Promise<void> {
  const message = `${APP_NAME} me: @${username}`;
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.share) {
      await nav.share({ text: message }).catch(() => undefined);
      return;
    }
    await Clipboard.setStringAsync(message);
    return;
  }
  await Share.share({ message });
}

/** Apple Maps on iOS, Google Maps elsewhere, both by coordinates (no API key needed). */
export function openInMaps(name: string, lat: number, lng: number): void {
  const q = encodeURIComponent(name.replace(/^SAMPLE · /, ''));
  const url =
    Platform.OS === 'ios'
      ? `https://maps.apple.com/?q=${q}&ll=${lat},${lng}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  openExternalUrl(url);
}

/**
 * A Google Maps search link for a free-text query, kept to Singapore. Opens Google Maps itself:
 * no API key, no cost, and nothing from Google is fetched or stored by us (spec 11.1).
 */
export function googleMapsSearchUrl(query: string): string {
  const q = query.trim();
  const scoped = /singapore/i.test(q) ? q : `${q} Singapore`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(scoped)}`;
}

/** One exact Google Maps place. `label` is only shown if Google no longer knows the id. */
export function googlePlaceUrl(placeId: string, label: string): string {
  return `${googleMapsSearchUrl(label)}&query_place_id=${encodeURIComponent(placeId)}`;
}

/** Opens an outside page; on web in a new tab so Hangoutz stays open behind it. */
export function openExternalUrl(url: string): void {
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener,noreferrer');
  else void Linking.openURL(url);
}

export function openGoogleMapsSearch(query: string): void {
  openExternalUrl(googleMapsSearchUrl(query));
}
