'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { sb } from '@/supabase';

/** Email OTP, the same sign-in as the app. Only accounts in `admins` get past the gate. */
export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    const { error: e } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (e) return setError(e.message);
    setSent(true);
  }
  async function verify() {
    setBusy(true);
    setError(null);
    const { error: e } = await sb.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    });
    setBusy(false);
    if (e) return setError(e.message);
    router.replace('/');
  }

  return (
    <main className="narrow">
      <h1>Hangoutz admin</h1>
      <div className="card">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={sent}
        />
        {sent ? (
          <>
            <label htmlFor="code">6-digit code</label>
            <input
              id="code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <p>
              <button onClick={verify} disabled={busy || code.length !== 6}>
                Sign in
              </button>
            </p>
          </>
        ) : (
          <p>
            <button onClick={send} disabled={busy || !email.includes('@')}>
              Send code
            </button>
          </p>
        )}
        {error ? <p className="error">{error}</p> : null}
        <p className="muted">Use the email of an account you already made in the app.</p>
      </div>
    </main>
  );
}
