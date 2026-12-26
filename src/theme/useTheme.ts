import { useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { useThemePreference } from './preference';
import { makeTheme, type Theme } from './theme';

const light = makeTheme('light');
const dark = makeTheme('dark');

/**
 * Web pages are server-rendered (app.json web.output = "server"), and the server cannot know
 * the visitor's colour scheme. Rendering the real scheme on the first client pass would not
 * match the server HTML (React hydration error), so on web we render light first and switch
 * after mount. Native apps have no server render and use the scheme immediately.
 */
const noopSubscribe = () => () => undefined;

function useHydrated(): boolean {
  // Server snapshot = false (matches the server HTML); client snapshot = true. React swaps
  // them right after hydration, with no effect and no mismatch.
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => Platform.OS !== 'web',
  );
}

export function useTheme(): Theme {
  const system = useColorScheme();
  const preference = useThemePreference((s) => s.preference);
  const hydrated = useHydrated();
  if (!hydrated) return light;
  const scheme = preference === 'system' ? system : preference;
  return scheme === 'dark' ? dark : light;
}
