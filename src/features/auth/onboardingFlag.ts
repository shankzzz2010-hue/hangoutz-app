import { kv } from '@/lib/storage';

/**
 * Set when a profile is first created, cleared when onboarding is finished or skipped.
 * Home checks it and opens onboarding: the router cannot navigate there directly
 * at creation time because the guard only opens once the new profile is in the auth state.
 */
const KEY = 'kaki.onboarding.pending';
export const onboardingFlag = {
  set: () => kv.set(KEY, '1'),
  clear: () => kv.remove(KEY),
  isSet: async () => (await kv.get(KEY)) === '1',
};
