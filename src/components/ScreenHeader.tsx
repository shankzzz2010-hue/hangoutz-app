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
};

/** Back pill + optional overline and h1, for stack screens. */
export function ScreenHeader({ title, overline, back = true, fallback = '/', right }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {back ? (
          <PillButton
            label="Back"
            size="sm"
            variant="ghost"
            iconLeft={ArrowLeft}
            onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
          />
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
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
