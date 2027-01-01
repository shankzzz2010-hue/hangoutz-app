import type { Ask } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { Checkbox, ChipGroup, Text } from '@/components';
import { space } from '@/theme';

const REACH: readonly { value: Ask['reach']; label: string }[] = [
  { value: 'close', label: 'Close by' },
  { value: 'auto', label: 'If it’s worth it' },
  { value: 'far', label: 'Anywhere' },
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
        wrap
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
  /** Left out where they already said where they set off from. */
  onNearMe?: (on: boolean) => void;
  locating?: boolean;
}) {
  const { ask, onChange } = props;
  const on = FEW.filter((f) => (f.value === 'open' ? ask.open === 'now' : f.value === 'cheap' ? ask.cheap : f.value === 'noMall' ? ask.noMall : ask.sky === f.value)).map((f) => f.value); // prettier-ignore
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        {props.onNearMe ? (
          <Checkbox
            checked={ask.me}
            onChange={props.onNearMe}
            label={props.locating ? 'Finding you…' : 'Near me'}
          />
        ) : null}
        <ChipGroup
          options={FEW}
          selected={on}
          wrap
          style={styles.flex}
          accessibilityLabel="Make it"
          onChange={(v) => {
            const sky = (['in', 'out'] as const).filter((s) => v.includes(s));
            // Indoors and outdoors cannot both be on: the one just tapped wins.
            onChange({ open: v.includes('open') ? 'now' : ask.open === 'now' ? null : ask.open, cheap: v.includes('cheap'), noMall: v.includes('noMall'), sky: sky.length > 1 ? sky.find((s) => s !== ask.sky)! : (sky[0] ?? null) }); // prettier-ignore
          }}
        />
      </View>
      <HowFar value={ask.reach} onChange={(reach) => onChange({ reach })} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  flex: { flexShrink: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md },
  far: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs },
});
