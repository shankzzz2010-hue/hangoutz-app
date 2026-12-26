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
 * The founder's logo (2026-12-26): two friends reaching out to each other, which makes an H. Drawn
 * on the grid of his picture. `scripts/generate-icons.js` has the same shape for the app icons.
 */
export function LogoMark({ size = 40, onDark }: Omit<Props, 'wordmark'>) {
  const surface = useSurface();
  const dark = onDark ?? isDarkSurface(surface);
  const fg = dark ? palette.white : palette.ink;
  return (
    <Svg width={size} height={size} viewBox="360 352 533 533">
      <Circle cx={437} cy={422.5} r={70.5} fill={fg} />
      <Path
        d="M375 573A62 62 0 0 1 498 573V598H601A26 26 0 0 1 601 650H518A20 20 0 0 0 498 670V824A61.5 61.5 0 0 1 375 824Z"
        fill={fg}
      />
      <Circle cx={817} cy={422.5} r={70.5} fill={palette.signal} />
      <Path
        d="M879 573A62 62 0 0 0 756 573V598H653A26 26 0 0 0 653 650H736A20 20 0 0 1 756 670V824A61.5 61.5 0 0 0 879 824Z"
        fill={palette.signal}
      />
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
