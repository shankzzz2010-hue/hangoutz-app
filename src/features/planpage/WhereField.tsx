import { aiPlanner, MRT_STATIONS } from '@kaki/shared';
import { useRef } from 'react';
import { Platform, Pressable, StyleSheet, View, type TextInputProps } from 'react-native';

import { Text, TextField } from '@/components';
import { PLANNING_AREAS } from '@/features/map/planningAreas';
import { space } from '@/theme';

const cap = (s: string) => s.toLowerCase().replace(/(^|[\s-])[a-z]/g, (m) => m.toUpperCase());
/** Towns, stations, malls and the big parks: what people type into "Where". */
const NAMES = [
  ...new Set([
    ...PLANNING_AREAS.map((a) => cap(a.name)),
    ...MRT_STATIONS.map((s) => s.name),
    ...aiPlanner.MALLS.map((m) => m.name),
    'Jurong Lake Gardens',
    'East Coast Park',
    'Gardens by the Bay',
    'Botanic Gardens',
    'Bishan-Ang Mo Kio Park',
    'Fort Canning Park',
    'West Coast Park',
    'Marina Barrage',
    'Sentosa',
    'Holland Village',
    'Haji Lane',
    'Tiong Bahru',
  ]),
];
const TWICE_MS = 350;

type Props = {
  label: string;
  accessibilityLabel: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** What Tab, or a double tap, writes into the empty field. */
  fill: string;
  /** Finish what was typed with a real place name. */
  places?: boolean;
  maxLength: number;
  bare?: boolean;
};

/**
 * A field that finishes itself: Tab (or a double tap on a phone) writes what the grey text says, or
 * completes a place name that was started. Tab moves on as usual when there is nothing to finish.
 */
export function FillField(p: Props) {
  const last = useRef(0);
  const suggestion = p.value.trim()
    ? p.places
      ? aiPlanner.completeWhere(p.value, NAMES)
      : null
    : p.fill;
  const take = () => {
    if (!suggestion) return false;
    p.onChange(suggestion);
    return true;
  };
  // Once it is filled, the next Tab goes to the next field, so the keyboard is never stuck here.
  const onKeyPress: TextInputProps['onKeyPress'] = (e) => {
    const key = e.nativeEvent as { key: string; shiftKey?: boolean };
    if (Platform.OS === 'web' && key.key === 'Tab' && !key.shiftKey && take()) e.preventDefault();
  };
  return (
    <>
      <TextField
        label={p.label}
        accessibilityLabel={p.accessibilityLabel}
        value={p.value}
        onChangeText={p.onChange}
        maxLength={p.maxLength}
        placeholder={p.placeholder}
        bare={p.bare}
        onKeyPress={onKeyPress}
        onPressIn={() => {
          const now = Date.now();
          if (now - last.current < TWICE_MS) take();
          last.current = now;
        }}
      />
      {/* The line is always there, so the page never jumps under someone's finger. */}
      {p.places && (!p.bare || (p.value.trim() && suggestion)) ? (
        <View style={p.bare ? undefined : styles.line}>
          {p.value.trim() && suggestion ? (
            <Pressable
              onPress={take}
              accessibilityRole="button"
              accessibilityLabel={`Use ${suggestion}`}
              hitSlop={8}
              style={styles.hint}
            >
              <Text variant="caption" tone="secondary">
                {Platform.OS === 'web' ? `Tab for ${suggestion}` : `Tap for ${suggestion}`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: 22 },
  hint: { paddingTop: space.xxs, paddingBottom: space.xxs },
});
