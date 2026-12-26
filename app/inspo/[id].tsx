import { PUBLIC_REPORT_REASONS, type SharedPlan } from '@kaki/shared';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChipGroup,
  EmptyState,
  errorMessage,
  Flag,
  HeartButton,
  LoadingCards,
  PillButton,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
  WandSparkles,
} from '@/components';
import { asCandidate, findItem } from '@/features/drafts/around';
import { SharedPlanView, useKnownStops } from '@/features/give/SharedPlanView';
import { useDraft } from '@/features/planpage/draftStore';
import { useMakePlan } from '@/features/planpage/useMakePlan';
import { dayOptions } from '@/features/plans/time';
import { sgDate } from '@/lib/backend/exploreEntries';
import { useListings, usePlaces, usePublicPlanActions, useSharedPlan } from '@/lib/queries';
import { space } from '@/theme';

/** One shared plan: heart it, use it, or report it. No comments, and never a word on whose it was. */
export default function Inspo() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const plan = useSharedPlan(id);
  return (
    <Screen>
      <ScreenHeader fallback="/plans" />
      <QueryView query={plan} loading={<LoadingCards count={2} />}>
        {(p) =>
          p ? (
            <Body plan={p} />
          ) : (
            <EmptyState
              headline="This plan is not up any more"
              body="The person who shared it may have taken it down."
            />
          )
        }
      </QueryView>
    </Screen>
  );
}

function Body({ plan }: { plan: SharedPlan }) {
  const toast = useToast();
  const actions = usePublicPlanActions();
  const [reporting, setReporting] = useState(false);
  const fail = (e: unknown) => toast(errorMessage(e));
  return (
    <View style={styles.stack}>
      <SharedPlanView plan={plan} />
      <View style={styles.row}>
        <HeartButton
          hearted={plan.hearted}
          subject="this plan"
          onToggle={(on) => actions.heart(plan.id, on)}
          onError={fail}
        />
        {plan.mine ? (
          <Text tone="secondary">This one is yours.</Text>
        ) : (
          <PillButton
            label="Report"
            accessibilityLabel="Report this plan"
            size="sm"
            variant="ghost"
            iconLeft={Flag}
            onPress={() => setReporting((r) => !r)}
          />
        )}
      </View>
      {reporting ? (
        <View style={styles.wrap}>
          {PUBLIC_REPORT_REASONS.map((r) => (
            <PillButton
              key={r.value}
              label={r.label}
              size="sm"
              variant="ink"
              onPress={() => {
                setReporting(false);
                actions
                  .report(plan.id, r.value)
                  .then(
                    () => toast('Thank you. We will look. They are not told who did it.'),
                    fail,
                  );
              }}
            />
          ))}
        </View>
      ) : null}
      <UseIt plan={plan} />
    </View>
  );
}

function UseIt({ plan }: { plan: SharedPlan }) {
  const actions = usePublicPlanActions();
  const places = usePlaces();
  const listings = useListings();
  const known = useKnownStops(plan.stops);
  const from = useDraft((s) => s.from);
  const ask = useDraft((s) => s.ask);
  const { busy, make } = useMakePlan();
  const [now] = useState(() => new Date());
  const days = dayOptions(now, 14).map((d) => ({ value: sgDate(d.start), label: d.label }));
  const [date, setDate] = useState(days[0]!.value);

  async function go() {
    const at = new Date().toISOString();
    const made = await make({
      date,
      shared: {
        timeOfDay: plan.time_of_day,
        stops: known.map(({ stop }) => {
          const item = stop.place_id
            ? ({ kind: 'place', id: stop.place_id } as const)
            : stop.listing_id
              ? ({ kind: 'event', id: stop.listing_id } as const)
              : null;
          const candidate = item && asCandidate(findItem(item, places.data, listings.data), at);
          return {
            kind: stop.kind,
            minutes: stop.minutes,
            ...(candidate ? { candidate } : {}),
            ...(stop.google_place_id ? { google: stop.google_place_id } : {}),
          };
        }),
      },
    });
    // The thank-you is a nicety: the plan is made whether or not it is counted.
    if (made) actions.used(plan.id).catch(() => undefined);
  }

  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Make it yours
      </Text>
      <ChipGroup
        options={days}
        selected={[date]}
        multiple={false}
        accessibilityLabel="Which day"
        onChange={(v) => v[0] && setDate(v[0])}
      />
      <TextField
        label="Where are you coming from? (optional)"
        value={from}
        onChangeText={(v) => ask({ from: v })}
        maxLength={60}
        placeholder="Town, MRT station or 6-digit postal code"
      />
      <Text variant="caption" tone="secondary">
        Used for this plan only, then forgotten. The person who shared it is never told who used it.
      </Text>
      <PillButton
        label={busy ? 'Making it yours…' : 'Use this plan'}
        variant="signal"
        size="lg"
        iconLeft={WandSparkles}
        disabled={busy || !places.data || !listings.data}
        onPress={() => void go()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
