import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { layout, palette, radius, space } from '@/theme';

import { Check } from './icons';
import { Text } from './primitives/Text';
import { isDarkSurface, useSurface } from './primitives/Surface';

type Props = {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
};

/** Square checkbox with a full-width 44pt touch target. Red fill when checked. */
export function Checkbox({ checked, onChange, label }: Props) {
  const surface = useSurface();
  const dark = isDarkSurface(surface);
  // react-native-web ignores accessibilityState: give it real ARIA (Appendix A).
  const a11y =
    Platform.OS === 'web'
      ? { role: 'checkbox' as const, 'aria-checked': checked }
      : { accessibilityRole: 'checkbox' as const, accessibilityState: { checked } };
  return (
    <Pressable
      {...a11y}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={styles.row}
      hitSlop={4}
    >
      <View
        style={[
          styles.box,
          {
            backgroundColor: checked ? palette.signal : 'transparent',
            borderColor: checked ? palette.signal : dark ? palette.muted : palette.mutedInk,
          },
        ]}
      >
        {checked ? <Check size={16} color={palette.white} strokeWidth={3} /> : null}
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: layout.minTouch,
    paddingVertical: 6,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
});
