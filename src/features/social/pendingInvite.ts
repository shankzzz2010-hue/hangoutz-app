import { kv } from '@/lib/storage';

/**
 * An invite link opened while signed out: remembered on this device only, so after signing in
 * Home can offer "Send @name a friend request?". Opening a link never adds anyone by itself.
 */
const KEY = 'hangoutz.pendingInvite';

export const pendingInvite = {
  get: () => kv.get(KEY),
  set: (username: string) => kv.set(KEY, username.trim().toLowerCase().slice(0, 20)),
  clear: () => kv.remove(KEY),
};
