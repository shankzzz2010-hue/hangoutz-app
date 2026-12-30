import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { palette, useTheme } from '@/theme';

import type { LucideIcon } from './icons';
import { SurfaceContext } from './primitives/Surface';
import { Sweep } from './Sweep';

/**
 * Stands where a photo would, and never pretends to be one: a clean drawing of what the place is, in
 * red on pink paper, or on near black with one sweep of a calm colour in dark mode (ADR-099).
 */
export function KindArt({
  icon: Icon,
  hue,
  size = 40,
  style,
  children,
}: {
  icon: LucideIcon;
  hue: string;
  /** Of the icon. */
  size?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { dark } = useTheme();
  return (
    <SurfaceContext value={dark ? 'dark' : 'light'}>
      <View style={[styles.art, { backgroundColor: dark ? '#121111' : palette.blush }, style]}>
        <Sweep color={dark ? hue : palette.signal} strength={dark ? 0.75 : 0.24} />
        <View
          style={[
            { width: size * 1.7, height: size * 1.7, borderRadius: size },
            styles.disc,
            dark
              ? { borderColor: `${hue}55`, backgroundColor: `${hue}1F` }
              : { borderColor: 'transparent', backgroundColor: palette.petal },
          ]}
        >
          <Icon size={size} color={dark ? '#FFFFFF' : palette.signalText} strokeWidth={1.6} />
        </View>
        {children}
      </View>
    </SurfaceContext>
  );
}

const styles = StyleSheet.create({
  art: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  disc: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
