import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { ArrowLeft } from './icons';
import { Overline } from './Overline';
import { PillButton } from './PillButton';
import { Text } from './primitives/Text';

type Props = {
  title?: string;
  overline?: (string | null | undefined | false)[];
  /** Hide the back pill (e.g. a root screen). */
  back?: boolean;
  /** Where Back goes when there is no history (deep link straight into this screen). */
  fallback?: string;
  right?: ReactNode;
  /** Title beside Back, for pages where the content should start at the top. */
  inline?: boolean;
};

/** Back pill + optional overline and h1, for stack screens. */
export function ScreenHeader({
  title,
  overline,
  back = true,
  fallback = '/',
  right,
  inline,
}: Props) {
  const go = () => (router.canGoBack() ? router.back() : router.replace(fallback as never));
  if (inline && title)
    return (
      <View style={styles.inline}>
        <PillButton
          label=""
          accessibilityLabel="Back"
          size="sm"
          variant="ghost"
          iconLeft={ArrowLeft}
          onPress={go}
        />
        <Text variant="h1" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        {right}
      </View>
    );
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {back ? (
          <PillButton label="Back" size="sm" variant="ghost" iconLeft={ArrowLeft} onPress={go} />
        ) : (
          <View />
        )}
        {right}
      </View>
      {overline ? <Overline parts={overline} /> : null}
      {title ? (
        <Text variant="h1" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, marginBottom: space.lg },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
