/** Single place to rename the app. Also update app.json `name`/`slug` when renaming. */
export const APP_NAME = 'Hangoutz';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/**
 * Supabase is used when both public keys are set. Otherwise the app runs in demo mode on
 * built-in sample data, which needs no account and costs nothing.
 */
export const supabaseConfig = url && anonKey ? { url: url.replace(/\/$/, ''), anonKey } : null;

/** Public origin of the web vote page, e.g. https://hangoutz.expo.app (no trailing slash). */
export const PUBLIC_WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? '').replace(/\/$/, '');

/** Store links shown on the vote page after voting. Empty until the app is listed. */
export const STORE_LINKS = {
  ios: process.env.EXPO_PUBLIC_APP_STORE_URL ?? '',
  android: process.env.EXPO_PUBLIC_PLAY_STORE_URL ?? '',
};

/**
 * Digits in the sign-in code Supabase emails (Authentication -> Email -> OTP length). 6 unless the
 * project sends more; the free plan's default is 8 until a custom email sender is set up.
 */
export const AUTH_CODE_LENGTH = (() => {
  const n = Number(process.env.EXPO_PUBLIC_AUTH_CODE_LENGTH ?? '6');
  return Number.isInteger(n) && n >= 6 && n <= 10 ? n : 6;
})();

/**
 * Google OAuth web client ID (public by design: it appears in every Google sign-in URL). With it,
 * the website shows Google's own button, so Google says "Sign in to hangoutz.pages.dev" rather
 * than naming the Supabase project. Without it, Google sign-in falls back to the redirect flow.
 */
export const GOOGLE_CLIENT_ID = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '',
)
  ? process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID!
  : null;
