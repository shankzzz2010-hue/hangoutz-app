import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet, PillButton, Text } from '@/components';
import { radius, space } from '@/theme';

import { closeSite, hostOf, openWindow, useSiteSheet } from './openSite';

/** An outside site inside Hangoutz. Its real address is always shown. */
export function SiteSheet() {
  const site = useSiteSheet((s) => s.site);
  // Going back leaves the page it was opened from, so it goes too.
  const at = usePathname();
  useEffect(() => closeSite, [at]);
  return (
    <BottomSheet visible={!!site} onClose={closeSite} title={site?.title ?? 'Website'}>
      {site ? <Page key={site.url} site={site} /> : null}
    </BottomSheet>
  );
}

function Page({ site }: { site: NonNullable<ReturnType<typeof useSiteSheet.getState>['site']> }) {
  const height = useWindowDimensions().height * 0.66;
  const host = hostOf(site.url);
  const out = () => {
    if (openWindow(site.url)) closeSite();
  };
  return (
    <View style={styles.gap}>
      {/* The address is the way out, should a page stay empty in here. */}
      <Text
        variant="caption"
        tone="secondary"
        accessibilityRole="link"
        accessibilityLabel={`${host}, opens in its own window`}
        onPress={out}
      >
        {host}
      </Text>
      {site.how === 'asking' ? (
        <Text tone="secondary">Opening {host}…</Text>
      ) : site.how === 'inside' ? (
        <View style={[styles.frame, { height }]}>
          {/* No allow-top-navigation: the site can never move Hangoutz itself somewhere else. */}
          <iframe
            src={site.url.replace(/^http:/i, 'https:')}
            title={`${site.title}, ${host}`}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
          />
        </View>
      ) : (
        // Only when the browser stopped the window from opening by itself.
        <PillButton
          label="Open website"
          size="sm"
          variant="signal"
          onPress={out}
          style={styles.start}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  frame: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  start: { alignSelf: 'flex-start' },
});
