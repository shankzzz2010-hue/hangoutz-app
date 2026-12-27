import { aiPlanner, EXPLORE_TOPICS, needLabel, type ExploreFilters } from '@kaki/shared';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, ChipGroup, PillButton, Text } from '@/components';
import { space } from '@/theme';

import {
  countOf,
  DISTANCES,
  EXTRAS,
  FACILITY_KEYS,
  KINDS,
  NO_FILTERS,
  REGIONS,
  WALKS,
  WHENS,
  type MapFilters,
} from './mapFilters';

/** Every way to narrow the map, in one long sheet with the button always in reach at the end. */
export function MapFilterSheet(props: {
  visible: boolean;
  value: MapFilters;
  onChange: (f: MapFilters) => void;
  onClose: () => void;
  /** Filters that live with the list too: type, weather, budget. */
  onMore: () => void;
  total: number;
  views: readonly { key: string; label: string }[];
  view: string;
  onView: (v: string) => void;
  topics: ExploreFilters['topics'];
  onTopics: (t: ExploreFilters['topics']) => void;
  /** "you" or their town, when we know where to measure from. */
  nearWhat: string | null;
}) {
  const { value: f, onChange } = props;
  const set = (p: Partial<MapFilters>) => onChange({ ...f, ...p });
  const count = countOf(f);
  const one = (
    title: string,
    options: readonly { value: string; label: string }[],
    now: string | null,
    key: 'walk' | 'within' | 'when',
  ) => (
    <Section title={title}>
      <ChipGroup
        options={options}
        selected={now ? [now] : []}
        multiple={false}
        wrap
        accessibilityLabel={title}
        onChange={(v) => set({ [key]: v[0] ?? null })}
      />
    </Section>
  );
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title="Filter the map">
      <View style={styles.body}>
        <View style={styles.row}>
          <PillButton label={`Show ${props.total}`} variant="signal" onPress={props.onClose} />
          {count ? (
            <PillButton
              label={`Clear ${count}`}
              variant="ghost"
              onPress={() => onChange(NO_FILTERS)}
            />
          ) : null}
          <PillButton label="Budget, weather, events" variant="ghost" onPress={props.onMore} />
        </View>
        <Section title="Show me">
          <ChipGroup
            options={props.views.map((v) => ({ value: v.key, label: v.label }))}
            selected={[props.view]}
            multiple={false}
            wrap
            accessibilityLabel="Show me"
            onChange={(v) => props.onView(v[0] ?? 'home')}
          />
        </Section>
        <Section title="Topics">
          <ChipGroup
            options={EXPLORE_TOPICS.map((t) => ({ value: t.key, label: t.label }))}
            selected={props.topics as (typeof EXPLORE_TOPICS)[number]['key'][]}
            wrap
            accessibilityLabel="Topics"
            onChange={props.onTopics}
          />
        </Section>
        <Section title="Quick picks">
          <ChipGroup
            options={EXTRAS}
            selected={f.extras as (typeof EXTRAS)[number]['value'][]}
            wrap
            accessibilityLabel="Quick picks"
            onChange={(extras) => set({ extras })}
          />
        </Section>
        {KINDS.map((g) => {
          const mine = g.list.map((x) => x.key);
          return (
            <Section key={g.title} title={g.title}>
              <ChipGroup
                options={g.list.map((x) => ({ value: x.key, label: x.label }))}
                selected={f.kinds.filter((x) => mine.includes(x))}
                wrap
                accessibilityLabel={g.title}
                onChange={(v) =>
                  set({ kinds: [...f.kinds.filter((x) => !mine.includes(x)), ...v] })
                }
              />
            </Section>
          );
        })}
        {one('Walk from an MRT station', WALKS, f.walk, 'walk')}
        {props.nearWhat
          ? one(`Distance from ${props.nearWhat}`, DISTANCES, f.within, 'within')
          : null}
        <Section title="Close by (from NParks and OpenStreetMap)">
          <ChipGroup
            options={FACILITY_KEYS.map((x) => ({ value: x, label: needLabel(x) }))}
            selected={f.facilities as (typeof FACILITY_KEYS)[number][]}
            wrap
            accessibilityLabel="What is close by"
            onChange={(facilities) => set({ facilities })}
          />
        </Section>
        {one('Events that are on', WHENS, f.when, 'when')}
        <Section title="Part of Singapore">
          <ChipGroup
            options={REGIONS}
            selected={f.regions as (typeof REGIONS)[number]['value'][]}
            wrap
            accessibilityLabel="Part of Singapore"
            onChange={(regions) => set({ regions })}
          />
          <ChipGroup
            options={aiPlanner.HOME_AREAS.map((a) => ({ value: a as string, label: a }))}
            selected={f.towns}
            wrap
            accessibilityLabel="Town"
            onChange={(towns) => set({ towns })}
          />
        </Section>
        <PillButton label={`Show ${props.total}`} variant="signal" onPress={props.onClose} />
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
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
