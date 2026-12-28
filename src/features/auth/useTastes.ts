import { useMemo } from 'react';

import { useAuth } from './AuthProvider';
import { useGuest } from './guestMode';

/** What this person likes: their profile's, or what a guest is trying out. Null when we know nothing. */
export function useTastes(): { interests: string[]; customInterests: string[] } | null {
  const { profile, status } = useAuth();
  const { interests, customInterests } = useGuest();
  return useMemo(
    () => (profile ? profile : status === 'guest' ? { interests, customInterests } : null),
    [profile, status, interests, customInterests],
  );
}
