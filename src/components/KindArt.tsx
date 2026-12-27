import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { LucideIcon } from './icons';
import { Sweep } from './Sweep';

/**
 * Stands where a photo would, and never pretends to be one: near black, one sweep of a calm colour,
 * and a clean drawing of what the place is. The same on every card, map and page.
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
  return (
    <View style={[styles.art, style]}>
      <Sweep color={hue} strength={0.75} />
      <View
        style={[
          styles.disc,
          { width: size * 1.7, height: size * 1.7, borderRadius: size, borderColor: `${hue}55`, backgroundColor: `${hue}1F` }, // prettier-ignore
        ]}
      >
        <Icon size={size} color="#FFFFFF" strokeWidth={1.5} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  art: {
    backgroundColor: '#121111',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  disc: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
