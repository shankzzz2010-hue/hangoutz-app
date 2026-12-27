import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { palette, space } from '@/theme';

import { PillButton } from './PillButton';
import { Text } from './primitives/Text';
import { Logo } from './Logo';

/** The page asked for a piece of the site that a newer version has replaced. */
export const isOldVersion = (message: string) =>
  /loading (css )?(module|chunk)|dynamically imported module|importing a module script|requiring unknown module|unexpected token '<'/i.test(
    message,
  );
const ONCE = 'hangoutz.reloaded';
/** Loads the new version, at most once a minute so it can never go round in circles. */
export function reloadOnce(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    const last = Number(window.sessionStorage.getItem(ONCE) ?? 0);
    if (Date.now() - last < 60_000) return false;
    window.sessionStorage.setItem(ONCE, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Listens for pieces that fail to load outside a page's own drawing. */
export function useFreshVersion() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const heard = (e: PromiseRejectionEvent) => {
      const said = (e.reason as { message?: string } | null)?.message ?? String(e.reason);
      if (isOldVersion(said)) reloadOnce();
    };
    window.addEventListener('unhandledrejection', heard);
    return () => window.removeEventListener('unhandledrejection', heard);
  }, []);
}

/** Instead of a blank page: what happened, and the way back. What they typed is already saved. */
export function Crash({ error, retry }: { error: Error; retry: () => unknown }) {
  const old = isOldVersion(error.message ?? '');
  useEffect(() => {
    if (old) reloadOnce();
  }, [old]);
  return (
    <View style={styles.page} accessibilityRole="alert">
      <Logo size={56} />
      <Text variant="h1" tone="white" style={styles.middle}>
        {old ? 'Getting the new version…' : 'That page tripped over'}
      </Text>
      <Text tone="white" style={styles.middle}>
        {old
          ? 'Hangoutz was updated while you had it open.'
          : 'What you typed is saved. Try again, and it should be right where you left it.'}
      </Text>
      <View style={styles.row}>
        <PillButton variant="signal" label="Try again" onPress={() => void retry()} />
        {Platform.OS === 'web' ? (
          <PillButton
            variant="paper"
            label="Go home"
            onPress={() => window.location.assign('/home')}
          />
        ) : null}
      </View>
      {old ? null : (
        <Text variant="caption" tone="white" style={styles.said} numberOfLines={3}>
          {error.message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.lg,
    backgroundColor: palette.ink,
  },
  middle: { textAlign: 'center', maxWidth: 440 },
  row: { flexDirection: 'row', gap: space.xs },
  said: { textAlign: 'center', opacity: 0.7, maxWidth: 440 },
});
