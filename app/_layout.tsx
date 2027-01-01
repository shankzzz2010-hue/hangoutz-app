import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { ConfirmHost, ToastProvider } from '@/components';
import { Crash, useFreshVersion } from '@/components/Crash';
import { FocusOnNavigate } from '@/components/FocusOnNavigate';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { MapSheet } from '@/features/map/MapSheet';
import { SiteSheet } from '@/features/site/SiteSheet';
import { queryClient } from '@/lib/queries';
import { isPublicPath } from '@/lib/routes';
import { initSentry } from '@/lib/sentry';
import { loadThemePreference, palette, useTheme } from '@/theme';
import { fontAssets } from '@/theme/fontAssets';
import { installWebStyles } from '@/theme/webStyles';

initSentry();
loadThemePreference();
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Any page that fails shows this instead of going blank. */
export { Crash as ErrorBoundary };

export default function RootLayout() {
  useFreshVersion();
  const [loaded, error] = useFonts(fontAssets);

  useEffect(() => {
    // On a font error we still continue: system fonts are an acceptable fallback.
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, error]);

  // Web paints at once with fallback fonts and swaps when they arrive (holding the first paint
  // for ~780 KB of fonts took the welcome screen past 12 s on a slow phone).
  if (!loaded && !error && Platform.OS !== 'web') return null;

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RootStack />
          <ConfirmHost />
          <MapSheet />
          <SiteSheet />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

/**
 * Who can see what is decided here, in one place (Stack.Protected). When a guard turns false
 * the router redirects to that status's home (`redirectTo`), so signing in or out needs no
 * manual redirects anywhere else.
 */
function RootStack() {
  const theme = useTheme();
  const { status } = useAuth();
  const pathname = usePathname();
  useEffect(() => installWebStyles(theme.dark), [theme.dark]);
  // Where a blocked route sends you, for each auth status.
  const home = status === 'ready' || status === 'guest' ? '/' : status === 'needsProfile' ? '/username' : '/welcome'; // prettier-ignore
  const inside = status === 'ready' || status === 'guest';

  if (status === 'loading' && !isPublicPath(pathname)) {
    return (
      <View style={[styles.loading, { backgroundColor: theme.colors.background }]}>
        <StatusBar style={theme.colors.statusBar} />
        <ActivityIndicator color={palette.signal} accessibilityLabel="Loading" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={theme.colors.statusBar} />
      <FocusOnNavigate />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
          // Swipe back from anywhere on the page, not only its edge (iOS).
          fullScreenGestureEnabled: true,
        }}
      >
        <Stack.Protected guard={status === 'signedOut' || status === 'guest'} redirectTo={home}>
          <Stack.Screen name="(auth)/welcome" />
          <Stack.Screen name="(auth)/sign-in" />
          <Stack.Screen name="(auth)/verify" />
        </Stack.Protected>

        <Stack.Protected guard={status === 'needsProfile'} redirectTo={home}>
          <Stack.Screen name="(auth)/username" />
        </Stack.Protected>

        {/* With an account or as a guest: exploring and planning (ADR-089). */}
        <Stack.Protected guard={inside} redirectTo={home}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding/interests" />
          <Stack.Screen name="discover" />
          <Stack.Screen name="explore" />
          <Stack.Screen name="places" />
          <Stack.Screen name="inspo/[id]" />
          <Stack.Screen name="organisation/index" />
          <Stack.Screen name="organisation/[id]" />
          <Stack.Screen name="organisations/index" />
          <Stack.Screen name="organisations/clubs/index" />
          <Stack.Screen name="organisations/clubs/[area]" />
          <Stack.Screen name="chain/[key]" />
          <Stack.Screen name="plan/generate" />
          <Stack.Screen name="plan/ai" />
          <Stack.Screen name="plan/sidequest" />
          {/* Swiping means yes and no here, so back is only from the edge. */}
          <Stack.Screen name="plan/pick" options={{ fullScreenGestureEnabled: false }} />
          <Stack.Screen name="plan/draft" />
          <Stack.Screen name="surprise" />
          <Stack.Screen name="join" />
        </Stack.Protected>

        {/* About a person and their friends: a guest is told what an account is for. */}
        <Stack.Protected
          guard={status === 'ready'}
          redirectTo={status === 'guest' ? '/join' : home}
        >
          <Stack.Screen name="onboarding/friends" />
          <Stack.Screen name="activity" />
          <Stack.Screen name="listing/new" />
          <Stack.Screen name="find" />
          <Stack.Screen name="give/[id]" />
          <Stack.Screen name="radar" />
          <Stack.Screen name="project/new" />
          <Stack.Screen name="project/[id]/manage" />
          <Stack.Screen name="organisation/new" />
          <Stack.Screen name="plan/new" />
          <Stack.Screen name="plan/edit" />
          <Stack.Screen name="plan/[id]" />
          <Stack.Screen name="plans/past" />
          <Stack.Screen name="plans/drafts" />
          <Stack.Screen name="friends" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="settings/blocked" />
          <Stack.Screen name="settings/privacy" />
          <Stack.Screen name="settings/interests" />
          <Stack.Screen name="settings/details" />
          <Stack.Screen name="settings/not-for-me" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="person/[id]" />
          <Stack.Screen name="saved" />
          <Stack.Screen name="collection/[id]" />
        </Stack.Protected>

        {/* Always reachable, signed in or not. Place and listing pages open for visitors from a
            shared link; anything personal on them asks the visitor to sign in. */}
        <Stack.Screen name="place/[id]" />
        <Stack.Screen name="listing/[id]" />
        <Stack.Screen name="p/[code]" />
        <Stack.Screen name="add/[username]" />
        <Stack.Screen name="stats" />
        <Stack.Screen name="legal/privacy" />
        <Stack.Screen name="legal/terms" />
        <Stack.Screen name="legal/contact" />
        <Stack.Screen name="legal/credits" />
        <Stack.Screen name="_design" />
        <Stack.Screen name="+not-found" />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
