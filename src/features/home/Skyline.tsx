import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const DAY = require('../../../assets/images/skyline.svg') as number;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const NIGHT = require('../../../assets/images/skyline-night.svg') as number;

/**
 * Marina Bay along the foot of Home's first screen (ADR-099). Our own drawing, made by
 * scripts/build-skyline.py: by day in light mode, with the lights on in dark (ADR-100).
 */
export function Skyline() {
  const { dark } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View
      style={[styles.box, { height: Math.min(520, Math.max(300, width * 0.27)) }]}
      pointerEvents="none"
      aria-hidden
    >
      <Image
        source={dark ? NIGHT : DAY}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="bottom"
        accessible={false}
        accessibilityLabel=""
      />
    </View>
  );
}

const styles = StyleSheet.create({ box: { width: '100%', overflow: 'hidden' } });
