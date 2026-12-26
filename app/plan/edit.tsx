import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ArrowDown,
  ArrowUp,
  Card,
  Minus,
  PageContainer,
  PillButton,
  Plus,
  RefreshCw,
  Screen,
  ScreenHeader,
  Text,
  Trash2,
  useToast,
} from '@/components';
import { errorMessage, QueryView } from '@/components/QueryState';
import { LocationField } from '@/features/plans/LocationField';
import { editableStops, moveStop, shiftTime } from '@/features/plans/editStops';
import { formatDay, formatTime } from '@/features/plans/time';
import type { EditableStop, PlanDetail, StopLocation } from '@/lib/backend';
import { useListings, usePlaces, usePlan, usePlanActions } from '@/lib/queries';
import { radius, space } from '@/theme';

/** Organisers, editors (and everyone, when the organiser allows it) change a saved plan. */
export default function EditPlan() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const plan = usePlan(id);
  return (
    <Screen bleed>
      <PageContainer style={styles.page}>
        <ScreenHeader title="Edit plan" fallback={id ? `/plan/${id}` : '/plans'} />
        <QueryView query={plan}>
          {(p) =>
            p?.collab.canEdit && p.collab.version !== null ? (
              <Editor key={`${p.id}:${p.collab.version}`} plan={p} />
            ) : (
              <Text tone="secondary">
                Only the organiser and people they let edit can change this plan. You can still
                suggest a change on the plan page.
              </Text>
            )
          }
        </QueryView>
      </PageContainer>
    </Screen>
  );
}

function Editor({ plan }: { plan: PlanDetail }) {
  const toast = useToast();
  const actions = usePlanActions();
  const places = usePlaces();
  const listings = useListings();
  const [stops, setStops] = useState(() => editableStops(plan));
  const [adding, setAdding] = useState<StopLocation | null>(null);
  const [busy, setBusy] = useState(false);

  // Alternatives are ids of places or listings the planner kept; only real ones are offered.
  const lookup = useMemo(() => {
    const m = new Map<string, { location: StopLocation; listingId: string | null }>();
    for (const p of places.data ?? [])
      m.set(p.id, {
        location: { placeId: p.id, name: p.name, address: p.address, lat: p.lat, lng: p.lng },
        listingId: null,
      });
    for (const l of listings.data ?? [])
      m.set(l.id, {
        location: { placeId: null, name: l.title, address: l.address, lat: l.lat, lng: l.lng },
        listingId: l.id,
      });
    return m;
  }, [places.data, listings.data]);

  const update = (i: number, patch: Partial<EditableStop>) =>
    setStops((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function swap(i: number) {
    const st = stops[i];
    if (!st) return;
    const nextId = st.alternatives.find((a) => lookup.has(a));
    const alt = nextId ? lookup.get(nextId) : undefined;
    if (!nextId || !alt) {
      toast('No other option saved for this stop.');
      return;
    }
    const current = st.listingId ?? st.location.placeId;
    update(i, {
      location: alt.location,
      listingId: alt.listingId,
      costPerPerson: null,
      costUnverified: true,
      origin: 'user',
      alternatives: [...st.alternatives.filter((a) => a !== nextId), ...(current ? [current] : [])],
    });
  }

  function add() {
    if (!adding) return;
    const last = stops.at(-1);
    const startsAt = last?.startsAt
      ? new Date(Date.parse(last.startsAt) + (last.durationMinutes ?? 60) * 60_000).toISOString()
      : null;
    setStops((s) => [
      ...s,
      {
        startsAt,
        location: adding,
        note: null,
        durationMinutes: 60,
        costPerPerson: null,
        costUnverified: true,
        alternatives: [],
        listingId: null,
        origin: 'user',
      },
    ]);
    setAdding(null);
  }

  async function save() {
    if (!stops.length) {
      toast('A plan needs at least one stop.');
      return;
    }
    setBusy(true);
    try {
      await actions.saveItinerary(plan.id, plan.collab.version ?? 1, stops);
      toast('Plan saved');
      router.replace({ pathname: '/plan/[id]', params: { id: plan.id } });
    } catch (e) {
      // A version clash reloads the plan, which remounts the editor with their version.
      toast(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <View style={styles.gap}>
      <Text tone="secondary">
        Changes save for everyone in the plan. Times are Singapore time; travel between stops is an
        estimate.
      </Text>
      {stops.map((st, i) => (
        <Card key={`${st.location.name}-${i}`} variant="paper" contentStyle={styles.gapSm}>
          <Text variant="h3">{st.location.name}</Text>
          {st.location.address ? (
            <Text variant="caption" tone="secondary">
              {st.location.address}
            </Text>
          ) : null}
          <View style={styles.row}>
            <PillButton
              label="15 min earlier"
              size="sm"
              variant="ghost"
              iconLeft={Minus}
              disabled={!st.startsAt}
              onPress={() => update(i, { startsAt: shiftTime(st.startsAt, -1) })}
            />
            <View style={styles.time}>
              <Text style={styles.bold}>
                {st.startsAt
                  ? `${formatDay(new Date(st.startsAt))} · ${formatTime(new Date(st.startsAt))}`
                  : 'No time yet'}
              </Text>
            </View>
            <PillButton
              label="15 min later"
              size="sm"
              variant="ghost"
              iconLeft={Plus}
              disabled={!st.startsAt}
              onPress={() => update(i, { startsAt: shiftTime(st.startsAt, 1) })}
            />
          </View>
          <View style={styles.row}>
            <PillButton
              label="Shorter"
              size="sm"
              variant="ghost"
              disabled={(st.durationMinutes ?? 60) <= 15}
              onPress={() =>
                update(i, { durationMinutes: Math.max(15, (st.durationMinutes ?? 60) - 15) })
              }
            />
            <Text>{`${st.durationMinutes ?? 60} min`}</Text>
            <PillButton
              label="Longer"
              size="sm"
              variant="ghost"
              disabled={(st.durationMinutes ?? 60) >= 600}
              onPress={() =>
                update(i, { durationMinutes: Math.min(600, (st.durationMinutes ?? 60) + 15) })
              }
            />
          </View>
          <View style={styles.row}>
            {st.alternatives.some((a) => lookup.has(a)) ? (
              <PillButton
                label="Swap"
                size="sm"
                variant="ghost"
                iconLeft={RefreshCw}
                onPress={() => swap(i)}
              />
            ) : null}
            <PillButton
              label="Earlier"
              size="sm"
              variant="ghost"
              iconLeft={ArrowUp}
              disabled={i === 0}
              onPress={() => setStops((s) => moveStop(s, i, -1))}
            />
            <PillButton
              label="Later"
              size="sm"
              variant="ghost"
              iconLeft={ArrowDown}
              disabled={i === stops.length - 1}
              onPress={() => setStops((s) => moveStop(s, i, 1))}
            />
            <PillButton
              label="Remove"
              size="sm"
              variant="ghost"
              iconLeft={Trash2}
              disabled={stops.length <= 1}
              onPress={() => setStops((s) => s.filter((_, j) => j !== i))}
            />
          </View>
        </Card>
      ))}

      <Card variant="paper" contentStyle={styles.gapSm}>
        <Text variant="h3">Add a stop</Text>
        <LocationField value={adding} onChange={setAdding} places={places.data ?? []} />
        <PillButton
          label="Add stop"
          size="sm"
          variant="ink"
          iconLeft={Plus}
          disabled={!adding || stops.length >= 12}
          onPress={add}
        />
      </Card>

      <View style={styles.row}>
        <PillButton
          label="Save changes"
          variant="signal"
          size="lg"
          loading={busy}
          disabled={busy}
          onPress={() => void save()}
        />
        <PillButton
          label="Undo changes"
          variant="ghost"
          size="lg"
          disabled={busy}
          onPress={() => setStops(editableStops(plan))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg, paddingBottom: space.huge },
  gap: { gap: space.md },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  time: { borderRadius: radius.pill, paddingHorizontal: space.sm },
  bold: { fontWeight: '700' },
});
