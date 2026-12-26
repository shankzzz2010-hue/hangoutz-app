import * as Crypto from 'expo-crypto';

import { generateGuestToken } from '@kaki/shared';

import { kv } from './storage';

const TOKEN_KEY = 'kaki.guest.token';
const NAME_KEY = 'kaki.guest.name';

/**
 * A guest's browser identity for the no-login vote page: a random token kept in
 * localStorage. The server only ever stores its SHA-256, and claim-guest moves the votes to
 * a real account after sign-up.
 */
export async function getGuestToken(create = true): Promise<string | null> {
  const existing = await kv.get(TOKEN_KEY);
  if (existing || !create) return existing;
  const token = generateGuestToken((a) => Crypto.getRandomValues(a));
  await kv.set(TOKEN_KEY, token);
  return token;
}

export async function clearGuestToken(): Promise<void> {
  await kv.remove(TOKEN_KEY);
}

export async function getGuestName(): Promise<string> {
  return (await kv.get(NAME_KEY)) ?? '';
}

export async function setGuestName(name: string): Promise<void> {
  await kv.set(NAME_KEY, name.trim());
}
