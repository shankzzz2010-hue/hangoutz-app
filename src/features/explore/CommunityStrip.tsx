import { ScrollView, StyleSheet, View } from 'react-native';

import { openSite } from '@/features/site/openSite';
import { PressableScale, Text } from '@/components';
import { ExternalLink } from '@/components/icons';
import type { CommunityEvent } from '@/lib/backend';
import { radius, space, useTheme } from '@/theme';

const ONEPA = 'https://www.onepa.gov.sg/events';

function when(iso: string | null): string {
  if (!iso) return 'Date to be confirmed';
  return new Date(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Singapore',
  });
}

/**
 * A small, low-key strip after the sixth card: events from OnePA and Community Clubs that an
 * admin has added (never scraped). Hidden when there are none; sample rows only with the dev flag.
 */
export function CommunityStrip({ events }: { events: readonly CommunityEvent[] }) {
  const { colors } = useTheme();
  if (events.length === 0) return null;
  return (
    <View style={[styles.box, { borderColor: colors.line }]}>
      <View style={styles.head}>
        <Text variant="caption" style={styles.bold}>
          Near you from OnePA and your CC
        </Text>
        <PressableScale
          onPress={() => openSite(ONEPA, 'onePA')}
          accessibilityRole="link"
          accessibilityLabel="See all on onepa.gov.sg"
          style={styles.link}
        >
          <Text variant="caption" tone="accent">
            See all
          </Text>
          <ExternalLink size={12} color={colors.onBackgroundMuted} />
        </PressableScale>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {events.slice(0, 3).map((e) => (
          <PressableScale
            key={e.id}
            onPress={() => openSite(e.url ?? ONEPA, 'onePA')}
            accessibilityRole="link"
            accessibilityLabel={`${e.title}, ${when(e.startsAt)}${e.venue ? `, ${e.venue}` : ''}`}
            style={[styles.tile, { backgroundColor: colors.raised }]}
          >
            <Text variant="caption" style={styles.bold} numberOfLines={2}>
              {e.title}
            </Text>
            <Text variant="caption" tone="accent" numberOfLines={1}>
              {when(e.startsAt)}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {e.venue ?? ' '}
            </Text>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.sm,
    gap: space.xs,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 },
  row: { gap: space.xs },
  tile: { width: 200, borderRadius: radius.sm, padding: space.sm, gap: 2 },
  bold: { fontWeight: '700' },
});
