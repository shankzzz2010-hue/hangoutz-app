import { CATEGORY_ICON, CATEGORY_LABEL } from '@/components/categoryIcon';
import { MRT_STATIONS, PLACE_CATEGORIES, WEST_AREAS } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Autocomplete,
  Card,
  ChipGroup,
  PillButton,
  SlidersHorizontal,
  Text,
  TrainFront,
  X,
  type AutocompleteOption,
} from '@/components';
import type { Place } from '@/lib/backend';
import { space } from '@/theme';

import { activeFilterCount, useFilters, VIBES } from './filters';

const CATEGORY_OPTIONS = PLACE_CATEGORIES.filter((c) => c !== 'other').map((c) => ({
  value: c,
  label: CATEGORY_LABEL[c],
  icon: CATEGORY_ICON[c],
}));

/** Station name -> every code it has (interchanges have several, e.g. EW24 and NS1). */
const STATION_CODES = new Map<string, string[]>();
for (const st of MRT_STATIONS) {
  STATION_CODES.set(st.name, [...(STATION_CODES.get(st.name) ?? []), st.code]);
}
const CODE_TO_NAME = new Map(MRT_STATIONS.map((st) => [st.code, st.name]));

const mrtOption = (name: string): AutocompleteOption => ({
  value: `mrt:${name}`,
  label: `${name} MRT`,
  hint: (STATION_CODES.get(name) ?? []).join(' / '),
  icon: TrainFront,
});
const areaOption = (area: string): AutocompleteOption => ({
  value: `area:${area}`,
  label: area,
  hint: 'Area',
});

/** Quick filters always visible; category and a type-ahead "where" behind "More filters". */
export function FilterBar({ places }: { places: readonly Place[] }) {
  const filters = useFilters();
  const [open, setOpen] = useState(false);
  const active = activeFilterCount(filters);

  const areas = new Set<string>([...WEST_AREAS, ...places.map((p) => p.area)]);
  const whereOptions = [...[...areas].map(areaOption), ...[...STATION_CODES.keys()].map(mrtOption)];
  const selectedNames = [...new Set(filters.mrt.map((c) => CODE_TO_NAME.get(c) ?? c))];
  const extra = filters.categories.length + filters.areas.length + selectedNames.length;
  const whereSelected = [...filters.areas.map(areaOption), ...selectedNames.map(mrtOption)];

  function setWhere(next: AutocompleteOption[]) {
    filters.set({
      areas: next.filter((o) => o.value.startsWith('area:')).map((o) => o.value.slice(5)),
      mrt: next
        .filter((o) => o.value.startsWith('mrt:'))
        .flatMap((o) => STATION_CODES.get(o.value.slice(4)) ?? []),
    });
  }

  return (
    <View style={styles.wrap}>
      <ChipGroup
        options={VIBES}
        selected={filters.vibes}
        onChange={(vibes) => filters.set({ vibes })}
        bleed
        accessibilityLabel="Quick filters"
      />
      <View style={styles.actions}>
        <PillButton
          label={open ? 'Fewer filters' : extra ? `More filters (${extra})` : 'More filters'}
          size="sm"
          variant="ink"
          iconLeft={SlidersHorizontal}
          onPress={() => setOpen((o) => !o)}
        />
        {active ? (
          <PillButton
            label="Clear"
            size="sm"
            variant="ghost"
            iconLeft={X}
            onPress={filters.clear}
          />
        ) : null}
      </View>
      {open ? (
        <Card variant="paper" contentStyle={styles.panel}>
          <Text variant="overline" tone="secondary">
            Category
          </Text>
          <ChipGroup
            options={CATEGORY_OPTIONS}
            selected={filters.categories}
            onChange={(categories) => filters.set({ categories })}
            accessibilityLabel="Category"
          />
          <Autocomplete
            label="Area or MRT"
            placeholder="Type a little, e.g. clem or jur"
            options={whereOptions}
            selected={whereSelected}
            onChange={setWhere}
            multiple
            hint="Pick as many as you like. Places in any of them show up."
          />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, marginBottom: space.lg },
  actions: { flexDirection: 'row', gap: space.xs },
  panel: { gap: space.xs },
});
