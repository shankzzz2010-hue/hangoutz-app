import type { LucideIcon } from '@/components/icons';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { layout, palette, radius } from '@/theme';

import { redGlow } from './glass';
import { PressableScale } from './primitives/PressableScale';
import { isDarkSurface, useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';

export type ChipOption<V extends string = string> = {
  value: V;
  label: string;
  icon?: LucideIcon;
};

type Props<V extends string> = {
  options: readonly ChipOption<V>[];
  selected: readonly V[];
  onChange: (next: V[]) => void;
  /** Allow several chips at once (filters). False = radio behaviour. Default true. */
  multiple?: boolean;
  /** Let the row scroll edge to edge past the 20px screen padding. */
  bleed?: boolean;
  /** Wrap onto several lines instead of scrolling sideways (long lists like interests). */
  wrap?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const CHIP_HEIGHT = 36;

/** Horizontal filter pills. Selected = ink fill; unselected = paper-2. */
export function ChipGroup<V extends string>({
  options,
  selected,
  onChange,
  multiple = true,
  bleed = false,
  wrap = false,
  accessibilityLabel,
  style,
}: Props<V>) {
  const onDark = isDarkSurface(useSurface());

  const toggle = (value: V) => {
    const isOn = selected.includes(value);
    if (multiple) onChange(isOn ? selected.filter((v) => v !== value) : [...selected, value]);
    else onChange(isOn ? [] : [value]);
  };

  const chips = options.map(({ value, label, icon: Icon }) => {
    const on = selected.includes(value);
    // What is on is red, everywhere; the state is also said to screen readers.
    const bg = on ? palette.signal : onDark ? palette.ink3 : palette.paper2;
    const fg = on || onDark ? palette.white : palette.ink;
    return (
      <PressableScale
        key={value}
        onPress={() => toggle(value)}
        hitSlop={(layout.minTouch - CHIP_HEIGHT) / 2}
        accessibilityRole={multiple ? 'checkbox' : 'radio'}
        accessibilityState={multiple ? { checked: on } : { selected: on }}
        aria-checked={on}
        accessibilityLabel={label}
        style={[
          styles.chip,
          {
            backgroundColor: bg,
            borderColor: on ? 'rgba(255,255,255,0.18)' : onDark ? palette.lineDark : 'transparent',
          },
          on && redGlow,
        ]}
      >
        {Icon ? <Icon size={15} color={fg} strokeWidth={1.75} /> : null}
        <Text variant="bodyStrong" style={[styles.label, { color: fg }]}>
          {label}
        </Text>
      </PressableScale>
    );
  });

  if (wrap) {
    return (
      <View
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={multiple ? undefined : 'radiogroup'}
        style={[styles.wrap, style]}
      >
        {chips}
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={multiple ? undefined : 'radiogroup'}
      style={[bleed && { marginHorizontal: -layout.screenPadding }, style]}
      contentContainerStyle={[styles.row, bleed && { paddingHorizontal: layout.screenPadding }]}
    >
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: CHIP_HEIGHT,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: { fontSize: 13, lineHeight: 18 },
});
