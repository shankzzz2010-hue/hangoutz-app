import { aiPlanner, birthYearRange } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipGroup, PillButton, Text, TextField } from '@/components';
import type { Gender, MyBasics } from '@/lib/backend';
import { space } from '@/theme';

/** What is typed, before it is checked. */
export type BasicsDraft = { year: string; gender: Gender | null; homeArea: string | null };
export const EMPTY_BASICS: BasicsDraft = { year: '', gender: null, homeArea: null };

const GENDERS: { value: Gender; label: string }[] = [
  { value: 'woman', label: 'Woman' },
  { value: 'man', label: 'Man' },
  { value: 'another', label: 'Another' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];
const AREAS = aiPlanner.HOME_AREAS.map((a) => ({ value: a as string, label: a }));

export const BASICS_PROMISE =
  'Only you can see your birth year, gender and area. Change or delete them any time.';

/** The details to save, or what is wrong with the birth year. */
export function readBasics(d: BasicsDraft, yearRequired: boolean): MyBasics | string {
  const { min, max } = birthYearRange();
  const year = d.year.trim() ? Number(d.year) : null;
  if (year == null) {
    if (yearRequired) return 'Enter the year you were born';
  } else if (!Number.isInteger(year) || year < min) return 'Enter a real birth year, like 2008';
  else if (year > max) return 'You need to be 13 or older to use Hangoutz';
  return { birthYear: year, gender: d.gender, homeArea: d.homeArea };
}

/** Birth year, gender and area: on the first welcome screen, and later under Your details. */
export function BasicsForm({
  value,
  onChange,
  yearRequired,
  error,
}: {
  value: BasicsDraft;
  onChange: (next: BasicsDraft) => void;
  yearRequired: boolean;
  error?: string | null;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.form}>
      <TextField
        label={yearRequired ? 'Birth year' : 'Birth year (optional here)'}
        value={value.year}
        onChangeText={(t) => onChange({ ...value, year: t.replace(/\D/g, '').slice(0, 4) })}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={4}
        placeholder="e.g. 2008"
        error={error}
        hint={`${yearRequired ? 'Required, 13 and over' : '13 and over'}. Never shown to anyone.`}
      />
      <View style={styles.group}>
        <Text variant="caption" tone="secondary">
          Gender (optional)
        </Text>
        <ChipGroup
          options={GENDERS}
          selected={value.gender ? [value.gender] : []}
          multiple={false}
          wrap
          accessibilityLabel="Gender, optional"
          onChange={(v) => onChange({ ...value, gender: v[0] ?? null })}
        />
        <Text variant="caption" tone="secondary">
          Never shown, and never used to rank or limit suggestions.
        </Text>
      </View>
      <View style={styles.group}>
        <Text variant="caption" tone="secondary">
          Which part of Singapore? (optional)
        </Text>
        <View style={styles.row}>
          <PillButton
            label={value.homeArea ?? 'Pick a town'}
            accessibilityLabel={
              value.homeArea ? `${value.homeArea}, change town` : 'Pick a town, optional'
            }
            size="sm"
            variant="ghost"
            onPress={() => setPicking((p) => !p)}
          />
          {value.homeArea ? (
            <PillButton
              label="Remove"
              accessibilityLabel="Remove town"
              size="sm"
              variant="ghost"
              onPress={() => onChange({ ...value, homeArea: null })}
            />
          ) : null}
        </View>
        {picking ? (
          <ChipGroup
            options={AREAS}
            selected={value.homeArea ? [value.homeArea] : []}
            multiple={false}
            wrap
            accessibilityLabel="Town"
            onChange={(v) => {
              onChange({ ...value, homeArea: v[0] ?? null });
              setPicking(false);
            }}
          />
        ) : null}
        <Text variant="caption" tone="secondary">
          A town, never an address. Used for “Near you”.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  group: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
