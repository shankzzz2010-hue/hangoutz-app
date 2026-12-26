import { useQueries } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChipGroup,
  EmptyState,
  PillButton,
  PressableScale,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
  Trash2,
  WandSparkles,
  X,
  errorMessage,
  useToast,
} from '@/components';
import {
  asCandidate,
  findItem,
  mapPin,
  nameOf,
  sharedDays,
  whyNot,
} from '@/features/drafts/around';
import { todaySg } from '@/features/explore/discoverCards';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { dayOptions } from '@/features/plans/time';
import { backend, type PlanDraft } from '@/lib/backend';
import { sgDate } from '@/lib/backend/exploreEntries';
import { confirm } from '@/lib/confirm';
import { useDraftActions, useDrafts, useListings, usePlaces } from '@/lib/queries';
import { space, useTheme } from '@/theme';

/** A few places kept together, for you alone, until they become a plan. */
export default function Drafts() {
  const drafts = useDrafts();
  return (
    <Screen>
      <ScreenHeader title="Drafts" overline={['Only you see these']} fallback="/plans" />
      <QueryView query={drafts}>
        {(list) =>
          list.length ? (
            <View style={styles.stack}>
              {list.map((d) => (
                <DraftCard key={d.id} draft={d} />
              ))}
            </View>
          ) : (
            <EmptyState
              headline="No drafts yet"
              body="Tap the calendar on anything in Explore to keep it for a plan."
              actionLabel="Open Explore"
              onAction={() => router.push('/ideas')}
            />
          )
        }
      </QueryView>
    </Screen>
  );
}

function DraftCard({ draft }: { draft: PlanDraft }) {
  const toast = useToast();
  const { colors } = useTheme();
  const places = usePlaces();
  const listings = useListings();
  const actions = useDraftActions();
  const { busy, question, make } = useMakePlan();
  const [today] = useState(todaySg);
  const [now] = useState(() => new Date());
  const [picked, setPicked] = useState<string | null>(null);
  const known = draft.items.map((i) => findItem(i, places.data, listings.data));
  // Events that name a venue but have no pin: the map is asked for the venue, never for a person.
  const asked = useQueries({
    queries: known.map((f) => {
      const name = f.listing?.locationName ?? '';
      return {
        queryKey: ['event-pin', name],
        queryFn: async () => mapPin(name, await backend.locations.search(name)),
        enabled: !!name && f.pin === undefined,
        staleTime: Infinity,
      };
    }),
  });
  const found = known.map((f, i) =>
    f.listing && f.pin === undefined ? { ...f, pin: asked[i]?.isError ? null : asked[i]?.data } : f,
  );
  const stuck = found.map((f) => whyNot(f, today));
  const span = sharedDays(found, today);
  const days = span
    ? dayOptions(now, 21)
        .map((d) => ({ value: sgDate(d.start), label: d.label }))
        .filter((d) => d.value >= span.from && (!span.to || d.value <= span.to))
    : [];
  // An event months away has its own first day, and no other to choose from here.
  const options = days.length || !span ? days : [{ value: span.from, label: span.from }];
  const date = options.find((d) => d.value === picked)?.value ?? options[0]?.value ?? null;
  const ready = places.data && listings.data && found.every((f) => f.place || f.pin !== undefined);
  const blocked = stuck.some(Boolean)
    ? 'Take out what cannot be planned yet, then make your day.'
    : !span
      ? 'These events are on different days. Take one out to plan the rest.'
      : null;
  const fail = (e: unknown) => toast(errorMessage(e));

  return (
    <Card variant="paper" contentStyle={styles.card}>
      {found.map((f, i) => (
        <View key={`${f.item.kind}:${f.item.id}`} style={styles.row}>
          <PressableScale
            style={styles.flex}
            accessibilityRole="button"
            onPress={() =>
              router.push(
                f.item.kind === 'place'
                  ? { pathname: '/place/[id]', params: { id: f.item.id } }
                  : { pathname: '/listing/[id]', params: { id: f.item.id } },
              )
            }
          >
            <Text variant="bodyStrong">{nameOf(f) ?? 'Not on Hangoutz any more'}</Text>
            {ready && stuck[i] ? (
              <Text variant="caption" tone="accent">
                {stuck[i]}
              </Text>
            ) : f.place ? (
              <Text variant="caption" tone="secondary">
                {f.place.area}
              </Text>
            ) : null}
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Take out ${nameOf(f) ?? 'this'}`}
            style={styles.x}
            onPress={() => void actions.set(draft.id, f.item, false).catch(fail)}
          >
            <X size={18} color={colors.onBackgroundMuted} />
          </PressableScale>
        </View>
      ))}
      {draft.items.length && ready ? (
        blocked ? (
          <Text variant="caption" tone="secondary">
            {blocked}
          </Text>
        ) : (
          <ChipGroup
            options={options}
            selected={date ? [date] : []}
            multiple={false}
            accessibilityLabel="Which day"
            onChange={(v) => v[0] && setPicked(v[0])}
          />
        )
      ) : null}
      {question ? <Text variant="caption">{question.text}</Text> : null}
      <View style={styles.actions}>
        <PillButton
          label={busy ? 'Planning your day…' : 'Plan my day around these'}
          variant="signal"
          iconLeft={WandSparkles}
          disabled={busy || !ready || !!blocked || !draft.items.length || !date}
          onPress={() => {
            const around = found.flatMap((f) => asCandidate(f, new Date().toISOString()) ?? []);
            if (date) void make({ around, date });
          }}
        />
        <PillButton
          label="Delete"
          accessibilityLabel="Delete this draft"
          variant="ghost"
          iconLeft={Trash2}
          onPress={() =>
            void confirm('Delete this draft?', 'The places stay in Explore.', {
              confirmLabel: 'Delete',
              destructive: true,
            }).then((yes) => (yes ? actions.remove(draft.id).catch(fail) : undefined))
          }
        />
      </View>
      <Text variant="caption" tone="secondary">
        Every one of these stays in the plan. We only fill the gaps.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  card: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
