import {
  CATEGORIES,
  OPPORTUNITY_TYPES,
  TYPE_LABELS,
  type CategoryKey,
  type OpportunityType,
  AgeBand,
} from '@kaki/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Checkbox, ChipGroup, PillButton, Text } from '@/components';
import { space } from '@/theme';

import {
  PRICE_LABELS,
  WHEN_LABELS,
  useListingFilters,
  type PriceFilter,
  type WhenFilter,
} from './filters';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Areas present in the listings, most common first. */
  areas: string[];
  /** The viewer's age band, if they gave a birth year. */
  ageBand: AgeBand | null;
  /** How many listings the current filters leave, for the "Show N" button. */
  resultCount: number;
};

const opts = <V extends string>(labels: Record<V, string>) =>
  (Object.keys(labels) as V[]).map((value) => ({ value, label: labels[value] }));

/** Every discovery filter in one sheet. Changes apply immediately; the button just closes it. */
export function FilterSheet({ visible, onClose, areas, ageBand, resultCount }: Props) {
  const f = useListingFilters();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filters">
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <Section title="Type">
          <ChipGroup
            wrap
            accessibilityLabel="Listing type"
            options={OPPORTUNITY_TYPES.filter((t) => t !== 'opportunity').map((t) => ({
              value: t,
              label: TYPE_LABELS[t].many,
            }))}
            selected={f.types}
            onChange={(types) => f.set({ types: types as OpportunityType[] })}
          />
        </Section>
        <Section title="When">
          <ChipGroup
            wrap
            multiple={false}
            accessibilityLabel="When"
            options={opts(WHEN_LABELS)}
            selected={[f.when]}
            onChange={([when]) => f.set({ when: (when ?? 'any') as WhenFilter })}
          />
        </Section>
        <Section title="Price">
          <ChipGroup
            wrap
            multiple={false}
            accessibilityLabel="Price"
            options={opts(PRICE_LABELS)}
            selected={[f.price]}
            onChange={([price]) => f.set({ price: (price ?? 'any') as PriceFilter })}
          />
        </Section>
        <Section title="Category">
          <ChipGroup
            wrap
            accessibilityLabel="Category"
            options={CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
            selected={f.categories}
            onChange={(categories) => f.set({ categories: categories as CategoryKey[] })}
          />
        </Section>
        {areas.length ? (
          <Section title="Area">
            <ChipGroup
              wrap
              accessibilityLabel="Area"
              options={areas.map((a) => ({ value: a, label: a }))}
              selected={f.areas}
              onChange={(next) => f.set({ areas: next })}
            />
          </Section>
        ) : null}
        <Section title="More">
          {ageBand ? (
            <Checkbox
              label={`Suitable for my age (${ageBand === 'teen' ? '13 to 17' : '18 and over'})`}
              checked={f.fitsMyAge}
              onChange={(fitsMyAge) => f.set({ fitsMyAge })}
            />
          ) : (
            <Text variant="caption" tone="secondary">
              Add your birth year in Profile to filter by age. Only your age band is ever used.
            </Text>
          )}
          <Checkbox
            label="Include closed, completed and cancelled"
            checked={f.includeClosed}
            onChange={(includeClosed) => f.set({ includeClosed })}
          />
        </Section>
      </ScrollView>
      <View style={styles.actions}>
        <PillButton label="Clear all" variant="ghost" onPress={f.clear} />
        <PillButton
          label={resultCount === 1 ? 'Show 1 listing' : `Show ${resultCount} listings`}
          variant="signal"
          onPress={onClose}
        />
      </View>
    </BottomSheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="bodyStrong" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 520 },
  body: { gap: space.lg, paddingBottom: space.md },
  section: { gap: space.sm },
  actions: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: space.sm },
});
