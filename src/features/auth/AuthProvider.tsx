import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useToast } from '@/components';
import { backend, type Profile, type Session } from '@/lib/backend';
import { clearGuestToken, getGuestToken } from '@/lib/guest';
import { keys, setSignedIn } from '@/lib/queries';

import { countVisit } from '@/features/stats/visits';

import { useGuest } from './guestMode';

/** `guest`: looking round without an account (guestMode.ts). */
export type AuthStatus = 'loading' | 'signedOut' | 'guest' | 'needsProfile' | 'ready';

type AuthValue = {
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
};

const AuthContext = createContext<AuthValue>({ status: 'loading', session: null, profile: null });

export function useAuth(): AuthValue {
  return useContext(AuthContext);
}

/** Session + profile, and the routing status derived from them. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  const guest = useGuest((s) => s.on);
  useEffect(() => {
    let alive = true;
    useGuest.getState().start();
    backend.auth
      .getSession()
      .then((s) => alive && setSession(s))
      .catch(() => alive && setSession(null));
    const off = backend.auth.onChange((s) => {
      setSession(s);
      if (!s) qc.clear();
    });
    return () => {
      alive = false;
      off();
    };
  }, [qc]);

  const profileQuery = useQuery({
    queryKey: [...keys.profile, session?.userId],
    queryFn: backend.profiles.me,
    enabled: !!session,
  });

  const status: AuthStatus =
    session === undefined || (session && profileQuery.isPending)
      ? 'loading'
      : !session
        ? guest
          ? 'guest'
          : 'signedOut'
        : profileQuery.data
          ? 'ready'
          : 'needsProfile';

  // Personal queries (hearts, saves, friends) run only for a signed-in person.
  useEffect(() => setSignedIn(status === 'ready'), [status]);

  // An account ends the guest visit. Their unfinished plans come along (Unfinished.tsx).
  useEffect(() => {
    if (status === 'ready') useGuest.getState().leave();
  }, [status]);

  // Votes and hearts made as a guest on the web vote page follow you into your new account.
  useEffect(() => {
    if (status !== 'ready') return;
    let alive = true;
    void (async () => {
      const token = await getGuestToken(false);
      if (!token) return;
      try {
        const r = await backend.public.claimGuest(token);
        await clearGuestToken();
        if (!alive) return;
        if (r.plans || r.hearts) {
          toast(
            `Saved ${r.plans} plan vote${r.plans === 1 ? '' : 's'} and ${r.hearts} heart${r.hearts === 1 ? '' : 's'} from the web`,
          );
          void qc.invalidateQueries();
        }
      } catch {
        // Not fatal: the token stays and we try again next launch.
      }
    })();
    return () => {
      alive = false;
    };
  }, [status, qc, toast]);

  // One "active today" mark per Singapore day while signed in (ADR-053): on sign-in and
  // whenever the app comes back to the front. The server ignores repeats within a day.
  useEffect(() => {
    if (status !== 'ready') return;
    let last = '';
    const mark = () => {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });
      if (today === last) return;
      last = today;
      void backend.metrics.noteActive();
    };
    mark();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && mark());
    return () => sub.remove();
  }, [status]);

  // Browsers that opened Hangoutz, and those looking round as a guest: once a day each (ADR-090).
  useEffect(() => {
    const mark = () => {
      void countVisit('open');
      if (status === 'guest') void countVisit('guest');
    };
    mark();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && mark());
    return () => sub.remove();
  }, [status]);

  const value = useMemo(
    () => ({ status, session: session ?? null, profile: profileQuery.data ?? null }),
    [status, session, profileQuery.data],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** After creating or editing the profile, push it into the auth context's query. */
export function useSetProfile() {
  const qc = useQueryClient();
  const { session } = useAuth();
  return (p: Profile) => qc.setQueryData([...keys.profile, session?.userId], p);
}
