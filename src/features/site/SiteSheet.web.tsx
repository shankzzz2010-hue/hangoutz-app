import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet, ExternalLink, PillButton, Text } from '@/components';
import { openExternalUrl } from '@/lib/share';
import { radius, space } from '@/theme';

import { closeSite, hostOf, useSiteSheet, type Site } from './openSite';

/** Whether the site lets itself be shown here (functions/api/can-show.ts). No answer means no. */
async function canShow(url: string): Promise<boolean> {
  const r = await fetch(`/api/can-show?url=${encodeURIComponent(url)}`).catch(() => null);
  if (!r?.ok || !r.headers.get('content-type')?.includes('json')) return false;
  return ((await r.json()) as { ok?: boolean }).ok === true;
}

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

function Page({ site }: { site: Site }) {
  const height = useWindowDimensions().height * 0.62;
  const host = hostOf(site.url);
  // Shown here only as https; opened by themselves, exactly as the place wrote it.
  const safe = site.url.replace(/^http:/i, 'https:');
  const ask = useQuery({
    queryKey: ['can-show', safe],
    queryFn: () => canShow(safe),
    staleTime: Infinity,
    retry: false,
  });
  return (
    <View style={styles.gap}>
      <Text variant="caption" tone="secondary">
        {host}
      </Text>
      {ask.isPending ? (
        <Text tone="secondary">Opening {host}…</Text>
      ) : ask.data ? (
        <View style={[styles.frame, { height }]}>
          {/* No allow-top-navigation: the site can never move Hangoutz itself somewhere else. */}
          <iframe
            src={safe}
            title={`${site.title}, ${host}`}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
          />
        </View>
      ) : (
        <>
          <Text>{`${host} can’t be shown inside Hangoutz. It can open in a small window on top instead.`}</Text>
          <PillButton
            label="Open the small window"
            size="sm"
            variant="signal"
            onPress={() => {
              window.open(site.url, '_blank', 'popup,noopener,noreferrer,width=480,height=760');
              closeSite();
            }}
            style={styles.start}
          />
        </>
      )}
      <PillButton
        label="Open in a new tab"
        size="sm"
        variant="ghost"
        iconRight={ExternalLink}
        onPress={() => openExternalUrl(site.url)}
        style={styles.start}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  frame: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  start: { alignSelf: 'flex-start' },
});
