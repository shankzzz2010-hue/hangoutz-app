'use client';
import type { Session } from '@supabase/supabase-js';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { configured, sb } from './supabase';

const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext);

/** Signed in AND listed in `admins`, or nothing renders. RLS enforces the same on the server. */
export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (!configured) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    sb.from('admins')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => setIsAdmin(!!data));
  }, [session]);

  useEffect(() => {
    if (session === null && path !== '/login') router.replace('/login');
  }, [session, path, router]);

  if (!configured) {
    return (
      <main className="narrow">
        <h1>Admin setup</h1>
        <p>
          Copy <code>admin/.env.example</code> to <code>admin/.env.local</code> and fill in your
          Supabase URL and anon key, then restart <code>pnpm admin</code>.
        </p>
      </main>
    );
  }
  if (path === '/login') return <>{children}</>;
  if (session === undefined || (session && isAdmin === undefined))
    return <main className="narrow">Loading…</main>;
  if (!session) return null;
  if (!isAdmin) {
    return (
      <main className="narrow">
        <h1>Not an admin</h1>
        <p>
          {session.user.email} is signed in but is not in the <code>admins</code> table. Ask the
          owner to run the SQL in docs/operations.md to add you.
        </p>
        <button onClick={() => sb.auth.signOut()}>Sign out</button>
      </main>
    );
  }
  return (
    <SessionContext.Provider value={session}>
      <nav className="nav">
        <strong>Hangoutz admin</strong>
        <Link href="/">Dashboard</Link>
        <Link href="/listings">Listings</Link>
        <Link href="/organisations">Organisations</Link>
        <Link href="/places">Places</Link>
        <Link href="/places/new">Add place</Link>
        <Link href="/import">Places CSV</Link>
        <Link href="/reports">Reports</Link>
        <a href="https://hangoutz.pages.dev/radar" target="_blank" rel="noreferrer">
          Weekly review
        </a>
        <span className="spacer" />
        <span className="muted">{session.user.email}</span>
        <button className="ghost" onClick={() => sb.auth.signOut()}>
          Sign out
        </button>
      </nav>
      <main>{children}</main>
    </SessionContext.Provider>
  );
}
