import type { LucideIcon } from '@/components/icons';
import { View } from 'react-native';

import { radius } from '@/theme';

import { disc } from './glass';
import { isDarkSurface, useSurface } from './primitives/Surface';

type Props = {
  icon: LucideIcon;
  size?: number;
  /** Screen-reader label. Omit for purely decorative badges. */
  label?: string;
};

/** A small circle with a glyph: soft pink and red on light, red and white on dark (ADR-099). */
export function IconBadge({ icon: Icon, size = 32, label }: Props) {
  const look = disc(isDarkSurface(useSurface()));
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{
        width: size,
        height: size,
        borderRadius: radius.pill,
        backgroundColor: look.backgroundColor,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon color={look.icon} size={size * 0.5} strokeWidth={1.75} />
    </View>
  );
}
