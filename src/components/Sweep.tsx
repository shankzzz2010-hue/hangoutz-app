import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { palette } from '@/theme';

/**
 * One curve of light across a card, brightest in the top corner and again at the foot (founder's
 * own picture, 2026-12-28). Decoration only: it sits behind the words and is quiet under them.
 */
export const Sweep = memo(function Sweep({
  color = palette.signal,
  strength = 1,
  corner = false,
}: {
  color?: string;
  strength?: number;
  /** Only the top corner, for a card full of things. */
  corner?: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`${id}t`} cx="100" cy="0" r="58" gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={color} stopOpacity={(corner ? 0.42 : 0.62) * strength} />
            <Stop offset={0.45} stopColor={color} stopOpacity={0.24 * strength} />
            <Stop offset={1} stopColor={color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}b`} cx="6" cy="102" r="62" gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={color} stopOpacity={0.42 * strength} />
            <Stop offset={1} stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {corner ? (
          <Path d="M100 0H58C74 2 80 20 86 34C90 26 95 20 100 17Z" fill={`url(#${id}t)`} />
        ) : (
          <>
            <Path d="M0 0H100V11C82 16 70 30 58 52C46 76 28 94 0 98Z" fill={`url(#${id}t)`} />
            <Path d="M0 0H100V11C82 16 70 30 58 52C46 76 28 94 0 98Z" fill={`url(#${id}b)`} />
          </>
        )}
      </Svg>
    </View>
  );
});
