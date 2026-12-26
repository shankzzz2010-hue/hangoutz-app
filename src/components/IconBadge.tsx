import type { LucideIcon } from '@/components/icons';
import { View } from 'react-native';

import { palette, radius } from '@/theme';

type Props = {
  icon: LucideIcon;
  size?: number;
  /** Screen-reader label. Omit for purely decorative badges. */
  label?: string;
};

/** 32px red circle with a white glyph: category markers (section 5.4). */
export function IconBadge({ icon: Icon, size = 32, label }: Props) {
  return (
    <View
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{
        width: size,
        height: size,
        borderRadius: radius.pill,
        backgroundColor: palette.signal,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon color={palette.white} size={size * 0.5} strokeWidth={1.75} />
    </View>
  );
}
