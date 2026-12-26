import { listingFreshness, type ListingTiming } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { palette } from '@/theme';

import { CircleAlert } from './icons';
import { Text } from './primitives/Text';
import { isDarkSurface, useSurface } from './primitives/Surface';

type Props = {
  listing: ListingTiming;
  now: number;
  /** Also show "Needs checking" when the listing has not been verified recently. */
  showVerification?: boolean;
};

/**
 * The listing's state in a few words (spec 8.4): "Closes in 2 days", "Registration closed",
 * "Happening now", "Cancelled"... Urgent states use the red accent; past ones are muted.
 */
export function DeadlineBadge({ listing, now, showVerification = false }: Props) {
  const dark = isDarkSurface(useSurface());
  const f = listingFreshness(listing, now);
  const bg =
    f.tone === 'accent'
      ? palette.signal
      : f.tone === 'good'
        ? dark
          ? palette.ink3
          : palette.paper2
        : dark
          ? palette.ink3
          : palette.paper2;
  const fg =
    f.tone === 'accent'
      ? palette.white
      : f.tone === 'good'
        ? dark
          ? palette.success
          : palette.successText
        : dark
          ? palette.white
          : palette.ink;
  return (
    <View style={styles.row}>
      <View style={[styles.pill, { backgroundColor: bg, opacity: f.tone === 'muted' ? 0.75 : 1 }]}>
        <Text variant="caption" style={{ color: fg }} numberOfLines={1}>
          {f.label}
        </Text>
      </View>
      {showVerification && f.needsVerification ? (
        <View
          style={styles.check}
          accessible
          accessibilityLabel="Details not checked recently. Confirm with the organiser."
        >
          <CircleAlert size={14} color={dark ? palette.muted : palette.mutedInk} />
          <Text variant="caption" tone="secondary">
            Needs checking
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
