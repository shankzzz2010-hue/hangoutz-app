import { CATEGORIES, PLACE_CATEGORIES, PLACE_KINDS, type RadarDraft } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Checkbox, ChipGroup, PillButton, Text, TextField, errorMessage } from '@/components';
import { CATEGORY_LABEL } from '@/components/categoryIcon';
import { placeArea } from '@/features/map/areas';
import { LocationField } from '@/features/plans/LocationField';
import type { StopLocation } from '@/lib/backend';
import { space } from '@/theme';

const PRICES = [
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
  { value: 'donation', label: 'Donation' },
  { value: 'varies', label: 'Varies' },
] as const;

type Words = Record<
  'name' | 'why' | 'description' | 'when_text' | 'starts_on' | 'ends_on' | 'opened_on' | 'price_text' | 'price_min' | 'price_max' | 'minimum_age' | 'source_url' | 'source_name', // prettier-ignore
  string
>;
const FIELDS: { key: keyof Words; label: string; hint?: string; max: number; lines?: number }[] = [
  { key: 'name', label: 'Name', max: 140 },
  { key: 'why', label: 'Why it is worth going', hint: 'One line, our own words.', max: 160 },
  { key: 'description', label: 'About it', hint: 'Our own words.', max: 2000, lines: 4 },
  { key: 'source_url', label: 'Official page', hint: 'Starts with https://', max: 500 },
  { key: 'source_name', label: 'Who runs it', max: 120 },
  {
    key: 'when_text',
    label: 'When, in words',
    hint: 'For weekly things: Saturdays, 9am',
    max: 120,
  },
  { key: 'starts_on', label: 'First day', hint: '2027-01-31', max: 10 },
  { key: 'ends_on', label: 'Last day', hint: '2027-02-28', max: 10 },
  { key: 'opened_on', label: 'Opened on', hint: 'Only if a page says so.', max: 10 },
  { key: 'price_min', label: 'Lowest price (S$)', max: 7 },
  { key: 'price_max', label: 'Highest price (S$)', max: 7 },
  { key: 'price_text', label: 'Price, in words', max: 120 },
  { key: 'minimum_age', label: 'Minimum age', max: 2 },
];
const NUMBERS: ReadonlySet<string> = new Set(['price_min', 'price_max', 'minimum_age']);
const DAYS: ReadonlySet<string> = new Set(['starts_on', 'ends_on', 'opened_on']);

export function EditDraft({
  draft: d,
  onSave,
  onCancel,
}: {
  draft: RadarDraft;
  onSave: (patch: Partial<RadarDraft>) => Promise<void>;
  onCancel: () => void;
}) {
  const [words, setWords] = useState(
    () => Object.fromEntries(FIELDS.map((f) => [f.key, String(d[f.key] ?? '')])) as Words,
  );
  const [target, setTarget] = useState(d.target);
  const [category, setCategory] = useState(d.category);
  const [kind, setKind] = useState(d.kind);
  const [price, setPrice] = useState(d.price_type);
  const [gem, setGem] = useState(d.hidden_gem);
  const [where, setWhere] = useState<StopLocation | null>(
    d.address || d.location_name
      ? {
          placeId: null,
          name: d.location_name ?? d.address!,
          address: d.address,
          lat: d.lat,
          lng: d.lng,
        }
      : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wrong = (k: keyof Words): string | null => {
    const v = words[k].trim();
    if (!v) return k === 'name' ? 'It needs a name' : null;
    if (NUMBERS.has(k)) return Number(v) >= 0 ? null : 'Numbers only';
    if (DAYS.has(k)) return /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? null : 'Write it like 2027-01-31'; // prettier-ignore
    if (k === 'source_url') return /^https:\/\/\S+\.\S+/.test(v) ? null : 'Start with https://';
    if (k === 'why') return v.length >= 10 ? null : 'A little more';
    return null;
  };

  async function save() {
    if (FIELDS.some((f) => wrong(f.key))) return setError('Check the highlighted fields');
    setBusy(true);
    setError(null);
    const area = where?.lat != null && where.lng != null ? placeArea(where.lat, where.lng) : null;
    const text = Object.fromEntries(
      FIELDS.map(({ key }) => {
        const v = words[key].trim();
        return [key, !v ? null : NUMBERS.has(key) ? Number(v) : v];
      }),
    );
    try {
      await onSave({
        ...text,
        target,
        category,
        kind,
        price_type: price,
        hidden_gem: gem,
        location_name: where?.name ?? null,
        address: where?.address ?? null,
        postal_code: where?.address?.match(/\b(\d{6})\b/)?.[1] ?? null,
        lat: where?.lat ?? null,
        lng: where?.lng ?? null,
        area: area?.area ?? null,
        region: area?.region ?? null,
      });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  const cats =
    target === 'place'
      ? PLACE_CATEGORIES.map((c) => ({ value: c as string, label: CATEGORY_LABEL[c] }))
      : CATEGORIES.map((c) => ({ value: c.key as string, label: c.label }));
  return (
    <View style={styles.stack}>
      <ChipGroup
        options={[
          { value: 'place', label: 'A place' },
          { value: 'event', label: 'Something that happens' },
        ]}
        selected={[target]}
        multiple={false}
        onChange={(v) => {
          if (!v[0]) return;
          setTarget(v[0] as RadarDraft['target']);
          setCategory(null);
        }}
        accessibilityLabel="What it is"
      />
      {FIELDS.map((f) => (
        <TextField
          key={f.key}
          label={f.label}
          hint={f.hint}
          value={words[f.key]}
          onChangeText={(v) => setWords((w) => ({ ...w, [f.key]: v }))}
          maxLength={f.max}
          multiline={!!f.lines}
          numberOfLines={f.lines}
          error={wrong(f.key)}
        />
      ))}
      <LocationField value={where} onChange={setWhere} label="Where it is" />
      <Text variant="bodyStrong">Price</Text>
      <ChipGroup
        options={PRICES}
        selected={price ? [price] : []}
        multiple={false}
        wrap
        onChange={(v) => setPrice(v[0] ?? null)}
        accessibilityLabel="Price"
      />
      <Text variant="bodyStrong">{target === 'place' ? 'What kind of place' : 'Category'}</Text>
      <ChipGroup
        options={cats}
        selected={category ? [category] : []}
        multiple={false}
        wrap
        onChange={(v) => setCategory(v[0] ?? null)}
        accessibilityLabel="Category"
      />
      {target === 'place' ? (
        <ChipGroup
          options={PLACE_KINDS.map((k) => ({ value: k.key as string, label: k.label }))}
          selected={kind ? [kind] : []}
          multiple={false}
          onChange={(v) => setKind(v[0] ?? null)}
          accessibilityLabel="Exact kind of place"
        />
      ) : null}
      <Checkbox label="Hidden gem: few people know it" checked={gem} onChange={setGem} />
      {error ? <Text tone="accent">{error}</Text> : null}
      <View style={styles.row}>
        <PillButton label="Save" variant="signal" loading={busy} onPress={() => void save()} />
        <PillButton label="Cancel" variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.xs },
});
