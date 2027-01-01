import { StyleSheet } from 'react-native';

import { ChevronRight, Compass, PressableScale, Text } from '@/components';
import { palette, radius, space, useTheme } from '@/theme';

/** The way in for "you do not have this yet": one slim line, first on Explore. */
export function FoundSomething({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Found something new? Tell us in a minute. We check it, then everyone can go."
      style={[styles.row, { borderColor: colors.line, backgroundColor: colors.raised }]}
    >
      <Compass size={16} color={palette.signal} />
      <Text variant="caption" numberOfLines={1} style={styles.text}>
        Found something new? Tell us
      </Text>
      <ChevronRight size={16} color={colors.onBackgroundMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 40,
    paddingHorizontal: space.sm,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  text: { flex: 1, fontWeight: '700' },
});
