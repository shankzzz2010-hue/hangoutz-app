import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { APP_NAME } from '@/lib/config';
import { palette } from '@/theme';

import { isDarkSurface, useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';

type Props = {
  size?: number;
  /** Show the wordmark next to the mark. */
  wordmark?: boolean;
  /** Force a colour scheme; defaults to the surface. */
  onDark?: boolean;
};

/**
 * Placeholder mark: two rounded strokes (two people's paths) curving in from below and
 * meeting at one point (the place). Swap this file to change the logo everywhere.
 */
export function LogoMark({ size = 40, onDark }: Omit<Props, 'wordmark'>) {
  const surface = useSurface();
  const dark = onDark ?? isDarkSurface(surface);
  const fg = dark ? palette.white : palette.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        d="M9 42 C 9 28, 15 20, 24 17"
        stroke={fg}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M39 42 C 39 28, 33 20, 24 17"
        stroke={palette.signal}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={24} cy={8} r={4.5} fill={palette.signal} />
    </Svg>
  );
}

export function Logo({ size = 40, wordmark = true, onDark }: Props) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={APP_NAME}
      style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.25 }}
    >
      <LogoMark size={size} onDark={onDark} />
      {wordmark ? (
        <Text
          variant="h1"
          tone={onDark === undefined ? 'primary' : onDark ? 'white' : 'ink'}
          style={{ fontSize: size * 0.8, lineHeight: size, letterSpacing: -size * 0.03 }}
          maxFontSizeMultiplier={1}
        >
          {APP_NAME}
        </Text>
      ) : null}
    </View>
  );
}
