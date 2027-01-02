import type { Ask } from '@kaki/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ChipGroup, PressableScale, Text, X } from '@/components';
import { layout, palette, radius, space } from '@/theme';

const REACH: readonly { value: Ask['reach']; label: string }[] = [
  { value: 'close', label: 'Close by' },
  { value: 'auto', label: 'If it’s worth it' },
  { value: 'far', label: 'Any distance' },
];
/** "How far would you go?", the same question on every page that asks it. */
export function HowFar(props: { value: Ask['reach']; onChange: (r: Ask['reach']) => void }) {
  return (
    <View style={styles.far}>
      <Text variant="caption" tone="secondary">
        How far?
      </Text>
      <ChipGroup
        options={REACH}
        selected={[props.value]}
        multiple={false}
        style={styles.flex}
        accessibilityLabel="How far would you go?"
        onChange={(v) => v[0] && props.onChange(v[0])}
      />
    </View>
  );
}

type Key = 'open' | 'cheap' | 'in' | 'out' | 'noMall';
const FEW: readonly { value: Key; label: string }[] = [
  { value: 'open', label: 'Open now' },
  { value: 'cheap', label: 'Cheaper' },
  { value: 'in', label: 'Indoors' },
  { value: 'out', label: 'Outdoors' },
  { value: 'noMall', label: 'Not in a mall' },
];
/** Every switch there is, always the same few, whatever was asked. Saying one does the same. */
export function Switches(props: {
  ask: Ask;
  onChange: (patch: Partial<Ask>) => void;
  /** What they typed, each a circle of its own in the same line: tapped, it is gone. */
  said?: readonly string[];
  onUnsay?: (i: number) => void;
}) {
  const { ask, onChange } = props;
  const on = FEW.filter((f) => (f.value === 'open' ? ask.open === 'now' : f.value === 'cheap' ? ask.cheap : f.value === 'noMall' ? ask.noMall : ask.sky === f.value)).map((f) => f.value); // prettier-ignore
  return (
    <View style={styles.box}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
      >
        {props.said?.map((s, i) => (
          <PressableScale
            key={`${i}/${s}`}
            onPress={() => props.onUnsay?.(i)}
            accessibilityRole="button"
            accessibilityLabel={`Take off ${s}`}
            hitSlop={4}
            style={styles.said}
          >
            <Text variant="bodyStrong" tone="white" numberOfLines={1} style={styles.word}>
              {s}
            </Text>
            <X size={14} color={palette.white} />
          </PressableScale>
        ))}
        <ChipGroup
          options={FEW}
          selected={on}
          wrap
          style={styles.line}
          accessibilityLabel="Make it"
          onChange={(v) => {
            const sky = (['in', 'out'] as const).filter((s) => v.includes(s));
            // Indoors and outdoors cannot both be on: the one just tapped wins.
            onChange({ open: v.includes('open') ? 'now' : ask.open === 'now' ? null : ask.open, cheap: v.includes('cheap'), noMall: v.includes('noMall'), sky: sky.length > 1 ? sky.find((s) => s !== ask.sky)! : (sky[0] ?? null) }); // prettier-ignore
          }}
        />
      </ScrollView>
      <HowFar value={ask.reach} onChange={(reach) => onChange({ reach })} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  bleed: { marginHorizontal: -layout.screenPadding },
  row: { alignItems: 'center', gap: space.xs, paddingHorizontal: layout.screenPadding },
  line: { flexWrap: 'nowrap' },
  said: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: palette.signalText,
  },
  word: { maxWidth: 220, fontSize: 13, lineHeight: 18 },
  far: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
