import { router } from 'expo-router';

import { confirm } from '@/lib/confirm';
import { useSignedIn } from '@/lib/queries';

/**
 * For actions on public pages (place and listing pages): runs the action for a signed-in
 * person, and asks a visitor to sign in instead. Nothing is saved for visitors.
 */
export function useRequireSignIn() {
  const signedIn = useSignedIn();
  return {
    signedIn,
    guard:
      <A extends unknown[], R>(what: string, fn: (...a: A) => R) =>
      (...a: A): R | undefined => {
        if (signedIn) return fn(...a);
        void confirm('Make a free account?', `You need one to ${what}. It takes a minute.`, {
          confirmLabel: 'Sign up',
        }).then((ok) => {
          if (ok) router.push('/sign-in');
        });
        return undefined;
      },
  };
}

/** Thrown to undo an optimistic tap (a heart) from a visitor; the sign-in prompt is showing. */
export class SignInNeeded extends Error {}

/** Heart button props for a visitor: the tap asks them to sign in and the heart stays empty. */
export function visitorHeart(ask: () => void) {
  return {
    onToggle: (): never => {
      ask();
      throw new SignInNeeded();
    },
    onError: () => undefined,
  };
}
