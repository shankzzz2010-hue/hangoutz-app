import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PillButton } from '@/components';
import { errorMessage } from '@/components/QueryState';
import { backend } from '@/lib/backend';
import { GOOGLE_CLIENT_ID } from '@/lib/config';

/** The part of Google Identity Services we use (https://accounts.google.com/gsi/client). */
type Gsi = {
  accounts: {
    id: {
      initialize(o: {
        client_id: string;
        nonce: string;
        callback: (r: { credential: string }) => void;
        ux_mode: 'popup';
        use_fedcm_for_button?: boolean;
      }): void;
      renderButton(el: HTMLElement, o: Record<string, string | number>): void;
    };
  };
};

let loading: Promise<Gsi> | null = null;
function loadGsi(): Promise<Gsi> {
  const w = window as unknown as { google?: Gsi };
  if (w.google?.accounts?.id) return Promise.resolve(w.google);
  loading ??= new Promise<Gsi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (w.google?.accounts?.id ? resolve(w.google) : reject(new Error('no gsi')));
    s.onerror = () => reject(new Error('gsi blocked'));
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('gsi timeout')), 8000);
  }).catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Google's own "Continue with Google" button on the website. Google then names this site, not the
 * Supabase project, on its sign-in screen. The ID token goes to Supabase with a one-time nonce
 * (Google sees only its hash), so a token cannot be replayed. If Google's script cannot load, the
 * redirect flow is offered instead, so sign-in never disappears.
 */
export function GoogleButton({ onError }: { onError: (message: string) => void }) {
  const holder = useRef<ComponentRef<typeof View>>(null);
  const [fallback, setFallback] = useState(!GOOGLE_CLIENT_ID);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let live = true;
    const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
    void (async () => {
      try {
        const [gsi, hashed] = await Promise.all([loadGsi(), sha256Hex(raw)]);
        const el = holder.current as unknown as HTMLElement | null;
        if (!live || !el) return;
        gsi.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashed,
          ux_mode: 'popup',
          use_fedcm_for_button: true,
          callback: (r) => {
            backend.auth.signInWithGoogleIdToken(r.credential, raw).catch((e: unknown) => {
              onError(errorMessage(e));
            });
          },
        });
        gsi.accounts.id.renderButton(el, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'center',
          width: Math.min(360, Math.max(240, el.clientWidth || 320)),
        });
      } catch {
        if (live) setFallback(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [onError]);

  if (fallback)
    return (
      <PillButton
        label="Continue with Google"
        variant="ink"
        loading={busy}
        onPress={() => {
          setBusy(true);
          backend.auth.signInWithGoogle().catch((e: unknown) => {
            onError(errorMessage(e));
            setBusy(false);
          });
        }}
        fullWidth
        size="lg"
      />
    );
  return <View ref={holder} style={styles.holder} accessibilityLabel="Continue with Google" />;
}

const styles = StyleSheet.create({ holder: { minHeight: 44, alignItems: 'center' } });
