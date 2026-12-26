import { aiPlanner, clock12 } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import {
  Avatar,
  Bus,
  Car,
  ChipGroup,
  Footprints,
  PillButton,
  Text,
  TextField,
  TrainFront,
  type LucideIcon,
} from '@/components';
import { LegSteps } from '@/features/plans/RouteMap';
import { backend } from '@/lib/backend';
import { palette, radius, space, useTheme } from '@/theme';

import { isTown, type Other } from './draftStore';

type Pt = { lat: number; lng: number };
type Person = { key: string; name: string; area: string; at: Pt | null; index: number | null };

const iconOf = (leg: aiPlanner.Leg): LucideIcon => {
  const modes = (leg.segments ?? []).map((s) => s.mode);
  if (leg.mode === 'drive') return Car;
  if (leg.mode === 'walk') return Footprints;
  return modes.includes('mrt') ? TrainFront : Bus;
};
/** "MRT EW, then Bus 66", "Walk", "Car or taxi". */
const nameOf = (leg: aiPlanner.Leg): string => {
  if (leg.mode === 'drive') return 'Car or taxi';
  if (leg.mode === 'walk') return 'Walk';
  const rides = (leg.segments ?? []).filter((s) => s.mode !== 'walk');
  return rides.length
    ? rides
        .map((s) => `${s.mode === 'bus' ? 'Bus' : 'MRT'}${s.line ? ` ${s.line}` : ''}`)
        .join(', then ')
    : 'Bus or MRT';
};

const place = async (area: string): Promise<Pt | null> => {
  const at = await aiPlanner.resolveStart(
    area,
    async (q) =>
      (await backend.locations.search(q).catch(() => [])).map((h) => ({ ...h, postalCode: null })),
    new Date().toISOString(),
  );
  return at ? { lat: at.lat, lng: at.lng } : null;
};

/**
 * Everyone's way there (ADR-073): a box for each person with the routes they can choose from, and the
 * way home behind a tap. Worked out from the towns typed for this plan and kept in memory only: it is
 * not part of the plan that is saved or shared.
 */
export function EveryonesWay({
  plan,
  others,
  onArea,
}: {
  plan: aiPlanner.Plan;
  others: readonly Other[];
  onArea: (index: number, area: string) => void;
}) {
  const [way, setWay] = useState<'there' | 'home'>('there');
  const first = plan.stops[0];
  const last = plan.stops.at(-1);
  if (!first || !last || (!plan.start && !others.length)) return null;
  const people: Person[] = [
    ...(plan.start
      ? [
          {
            key: 'me',
            name: 'You',
            // A postal code is somebody's home: it is never written out.
            area: plan.start.label === 'Start' ? 'your start' : plan.start.label,
            at: { lat: plan.start.lat, lng: plan.start.lng },
            index: null,
          },
        ]
      : []),
    ...others.map((o, i) => ({
      key: `o${i}`,
      name: o.name.trim() || `Friend ${i + 1}`,
      area: o.area.trim(),
      at: null,
      index: i,
    })),
  ];
  return (
    <View style={styles.gap}>
      <View style={styles.head}>
        <Text variant="h2" accessibilityRole="header" style={styles.title}>
          {way === 'there' ? 'Everyone’s way there' : 'Everyone’s way home'}
        </Text>
        <ChipGroup
          options={[
            { value: 'there', label: 'There' },
            { value: 'home', label: 'Home' },
          ]}
          selected={[way]}
          multiple={false}
          accessibilityLabel="Which way"
          onChange={(v) => setWay(v[0] === 'home' ? 'home' : 'there')}
        />
      </View>
      <View style={styles.boxes}>
        {people.map((p) => (
          <PersonBox
            key={`${p.key}-${way}`}
            person={p}
            plan={plan}
            way={way}
            stop={way === 'there' ? first : last}
            onArea={p.index == null ? undefined : (a) => onArea(p.index!, a)}
          />
        ))}
      </View>
      <Text variant="caption" tone="secondary">
        Only you see this. It isn’t saved or shared with the plan.
      </Text>
    </View>
  );
}

function PersonBox({
  person: p,
  plan,
  way,
  stop,
  onArea,
}: {
  person: Person;
  plan: aiPlanner.Plan;
  way: 'there' | 'home';
  stop: aiPlanner.Stop;
  onArea?: ((area: string) => void) | undefined;
}) {
  const theme = useTheme();
  const [picked, setPicked] = useState(0);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const known = !!p.at || isTown(p.area);
  const c = stop.candidate;
  const q = useQuery({
    queryKey: ['way', plan.date, way, p.area, p.at, c.id, stop.start, stop.end],
    queryFn: async () => {
      const me = p.at ?? (await place(p.area));
      if (!me) return null;
      const there = { lat: c.lat, lng: c.lng };
      const [from, to] = way === 'there' ? [me, there] : [there, me];
      const now = new Date().toISOString();
      const guess = aiPlanner.straightLine(from, to, 'public', now);
      const leaveAt =
        way === 'there'
          ? aiPlanner.toHHMM(Math.max(0, aiPlanner.toMin(stop.start) - guess.minutes))
          : stop.end;
      const real = await backend.aiPlanner
        .ways(plan.date, { id: 'a', ...from, leaveAt }, { id: 'b', ...to, leaveAt })
        .catch(() => []);
      const legs: aiPlanner.Leg[] = real.length
        ? real
        : (['public', 'walk', 'drive'] as const)
            .map((m) => ({
              fromId: 'a',
              toId: 'b',
              ...aiPlanner.straightLine(from, to, m, now),
            }))
            .filter((l, i, all) => all.findIndex((x) => x.mode === l.mode) === i)
            .filter((l) => l.mode !== 'walk' || l.km <= 2.5);
      return { from, to, legs };
    },
    enabled: known,
    staleTime: Infinity,
    gcTime: 0,
  });
  const legs = q.data?.legs ?? [];
  const leg = legs[picked] ?? legs[0];
  const when = leg
    ? way === 'there'
      ? `Leave by ${clock12(aiPlanner.toHHMM(Math.max(0, aiPlanner.toMin(stop.start) - leg.minutes)))}`
      : `Home around ${clock12(aiPlanner.toHHMM(aiPlanner.toMin(stop.end) + leg.minutes))}`
    : null;
  return (
    <View
      style={[styles.box, { backgroundColor: theme.colors.raised, borderColor: theme.colors.line }]}
    >
      <View style={styles.who}>
        <Avatar name={p.name} size={36} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{p.name}</Text>
          <Text variant="caption" tone="secondary">
            {known
              ? way === 'there'
                ? `From ${p.area} to ${c.name}`
                : `From ${c.name} to ${p.area}`
              : 'No starting point yet'}
          </Text>
        </View>
      </View>
      {when ? <Text variant="h3">{when}</Text> : null}
      {!known ? (
        <View style={styles.tight}>
          <TextField
            label="Coming from"
            accessibilityLabel={`Where ${p.name} is coming from`}
            value={typed}
            onChangeText={setTyped}
            placeholder="Town or MRT station"
            maxLength={40}
            onSubmitEditing={() => isTown(typed) && onArea?.(typed.trim())}
          />
          <PillButton
            size="sm"
            variant="ink"
            label="Show routes"
            onPress={() => onArea?.(typed.trim())}
            disabled={!isTown(typed)}
            style={styles.start}
          />
        </View>
      ) : q.isPending ? (
        <ActivityIndicator color={theme.colors.onBackground} style={styles.start} />
      ) : !q.data ? (
        <Text tone="secondary">{`We couldn’t find “${p.area}” on the map.`}</Text>
      ) : (
        <View style={styles.tight} role="radiogroup" aria-label={`Routes for ${p.name}`}>
          {legs.map((l, i) => {
            const on = l === leg;
            const Icon = iconOf(l);
            return (
              <Pressable
                key={i}
                onPress={() => setPicked(i)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={`${nameOf(l)}, ${l.minutes} minutes`}
                style={[
                  styles.route,
                  { borderColor: on ? palette.signal : theme.colors.line },
                  on && styles.routeOn,
                ]}
              >
                <Icon size={18} color={theme.colors.onBackground} />
                <Text style={styles.flex} variant={on ? 'bodyStrong' : 'body'}>
                  {nameOf(l)}
                </Text>
                <Text variant="caption" style={styles.bold}>
                  {`${l.prov.status === 'verified' ? '' : 'about '}${l.minutes} min`}
                </Text>
              </Pressable>
            );
          })}
          {leg ? (
            <PillButton
              size="sm"
              variant="ghost"
              label={open ? 'Hide steps' : 'Show steps'}
              accessibilityLabel={`${open ? 'Hide' : 'Show'} steps for ${p.name}`}
              onPress={() => setOpen((v) => !v)}
              style={styles.start}
            />
          ) : null}
          {open && leg ? (
            <LegSteps
              leg={leg}
              ends={{ from: q.data.from, to: q.data.to }}
              source={leg.prov.source === 'onemap' ? 'Route from OneMap' : 'Our estimate'}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  tight: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  title: { flexGrow: 1, flexBasis: 230 },
  start: { alignSelf: 'flex-start' },
  bold: { fontWeight: '700' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  boxes: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'flex-start' },
  box: {
    flexGrow: 1,
    flexBasis: 280,
    maxWidth: 460,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.sm,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  route: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    minHeight: 44,
  },
  routeOn: { borderWidth: 2 },
});
