import {
  BUDGET_FILTERS,
  COST_BAND_LABELS,
  WEATHERS,
  WEATHER_LABELS,
  sheetFilterCount,
  type ExploreFilters,
  type ExploreType,
} from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, ChipGroup, PillButton, Text } from '@/components';
import { space } from '@/theme';

const TYPES: { value: ExploreType; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'place', label: 'Places' },
  { value: 'event', label: 'Events' },
];

/**
 * One Filters sheet: type, weather and budget. Everything is ANDed; single-choice chips clear when
 * tapped again. Friends and For you are tabs, not filters.
 */
export function ExploreFilterSheet({
  visible,
  onClose,
  filters,
  onChange,
  total,
}: {
  visible: boolean;
  onClose: () => void;
  filters: ExploreFilters;
  onChange: (next: ExploreFilters) => void;
  total: number | null;
}) {
  const set = (patch: Partial<ExploreFilters>) => onChange({ ...filters, ...patch });
  const active = sheetFilterCount(filters) + Number(filters.type !== 'all');
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filters">
      <View style={styles.body}>
        <Section title="Show">
          <ChipGroup
            options={TYPES}
            selected={[filters.type]}
            multiple={false}
            onChange={(v) => set({ type: v[0] ?? 'all' })}
            accessibilityLabel="Show places, events or both"
          />
        </Section>
        <Section title="Weather">
          <ChipGroup
            options={WEATHERS.map((w) => ({ value: w, label: WEATHER_LABELS[w] }))}
            selected={filters.weather ? [filters.weather] : []}
            multiple={false}
            onChange={(v) => set({ weather: v[0] ?? null })}
            accessibilityLabel="Weather"
          />
        </Section>
        <Section title="Budget per person">
          <ChipGroup
            options={BUDGET_FILTERS.map((b) => ({ value: b, label: COST_BAND_LABELS[b] }))}
            selected={filters.budget ? [filters.budget] : []}
            multiple={false}
            onChange={(v) => set({ budget: v[0] ?? null })}
            accessibilityLabel="Budget"
          />
        </Section>
        <View style={styles.footer}>
          {active > 0 ? (
            <PillButton
              label="Clear filters"
              variant="ghost"
              onPress={() => set({ type: 'all', weather: null, budget: null })}
            />
          ) : null}
          <PillButton
            label={
              total == null ? 'Show results' : `Show ${total} ${total === 1 ? 'result' : 'results'}`
            }
            onPress={onClose}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="secondary">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg, paddingBottom: space.md },
  section: { gap: space.xs },
  footer: { flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end', flexWrap: 'wrap' },
});
