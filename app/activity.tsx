import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Bell,
  Bookmark,
  Card,
  ChevronRight,
  CircleCheck,
  EmptyState,
  ErrorState,
  LoadingCards,
  OpportunityCard,
  Overline,
  PillButton,
  PlaceMini,
  Screen,
  ScreenHeader,
  Text,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { bucketActivity, type ActivityGroup, type Tracked } from '@/features/activity/buckets';
import { usePlaceCards } from '@/features/places/usePlaceCards';
import { planWhen } from '@/features/plans/time';
import { useReminderPermission } from '@/features/reminders/useReminders';
import type { ChosenState } from '@/lib/backend';
import {
  useListings,
  useMyActivity,
  useMyVisits,
  usePlaces,
  usePlans,
  useTracker,
} from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { layout, palette, space, useTheme } from '@/theme';

const GROUPS: { key: ActivityGroup; label: string; empty: string }[] = [
  {
    key: 'upcoming',
    label: 'Upcoming',
    empty: 'Listings you track that have a date show here, soonest first.',
  },
  {
    key: 'deadlines',
    label: 'Deadlines',
    empty:
      'Registration and application deadlines for listings you save or are interested in show here, soonest first.',
  },
  {
    key: 'saved',
    label: 'Saved',
    empty: 'Save a listing or mark yourself interested to keep it here.',
  },
  {
    key: 'going',
    label: 'Registered',
    empty:
      'After you register or apply on the organiser’s form, mark it on the listing. Opening a link alone never counts as registering.',
  },
  {
    key: 'completed',
    label: 'Completed',
    empty: 'Things you’ve done show here once you mark them completed.',
  },
];

/**
 * The personal dashboard (spec v2 sections 5.2, 6 and 9): every listing someone tracks, grouped
 * by what needs doing, with questions for anything only they can confirm. Plans and saved places
 * stay underneath.
 */
export default function ActivityTab() {
  const now = useNow();
  const theme = useTheme();
  const listings = useListings();
  const activity = useMyActivity();
  const [group, setGroup] = useState<ActivityGroup>('upcoming');

  const buckets = useMemo(
    () =>
      listings.data && activity.data ? bucketActivity(listings.data, activity.data, now) : null,
    [listings.data, activity.data, now],
  );
  const pending = listings.isPending || activity.isPending;
  const error = listings.error ?? activity.error;
  const shown = buckets?.[group] ?? [];
  const current = GROUPS.find((g) => g.key === group)!;
  const tracking = activity.data?.size ?? 0;

  return (
    <Screen>
      <ScreenHeader title="My activity" fallback="/profile" />
      <View style={styles.stack}>
        {pending ? <LoadingCards count={2} height={140} /> : null}
        {error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              void listings.refetch();
              void activity.refetch();
            }}
          />
        ) : null}

        {buckets && tracking === 0 ? (
          <EmptyState
            headline="Nothing tracked yet"
            body="Save a listing, mark yourself interested, or record that you registered. Deadlines, dates and reminders then gather here."
            actionLabel="Open Explore"
            onAction={() => router.push('/ideas')}
          />
        ) : null}

        {buckets && tracking > 0 ? (
          <>
            <Questions unconfirmed={buckets.unconfirmed} didYouGo={buckets.didYouGo} />
            <RemindersCard />
            <View
              style={[styles.tabs, { borderBottomColor: theme.colors.line }]}
              accessibilityRole="tablist"
            >
              {GROUPS.map((g) => {
                const on = g.key === group;
                const n = buckets[g.key].length;
                return (
                  <Pressable
                    key={g.key}
                    onPress={() => setGroup(g.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    aria-selected={on}
                    accessibilityLabel={`${g.label}, ${n}`}
                    style={[styles.tab, on && { borderBottomColor: palette.signal }]}
                  >
                    <Text variant="bodyStrong" tone={on ? 'primary' : 'secondary'}>
                      {n ? `${g.label} ${n}` : g.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {shown.length ? (
              <View style={styles.list}>
                {shown.map((t) => (
                  <TrackedItem key={t.listing.id} t={t} now={now} />
                ))}
              </View>
            ) : (
              <Text variant="caption" tone="secondary">
                {current.empty}
              </Text>
            )}
            {buckets.missing ? (
              <Text variant="caption" tone="secondary">
                {buckets.missing === 1
                  ? '1 listing you tracked is no longer published.'
                  : `${buckets.missing} listings you tracked are no longer published.`}
              </Text>
            ) : null}
          </>
        ) : null}

        <PlansAndPlaces now={now} />
      </View>
    </Screen>
  );
}

/** One tracked listing: the card (tappable) and, beside it, the person's own note. */
function TrackedItem({ t, now }: { t: Tracked; now: number }) {
  const { listing: l, activity: a } = t;
  const extra = [
    a.calendarAdded ? 'In your calendar' : null,
    a.reminders ? null : 'Reminders off',
    a.note ? `Note: ${a.note}` : null,
  ].filter(Boolean);
  return (
    <View style={styles.item}>
      <OpportunityCard
        item={l}
        now={now}
        participation={a.state}
        onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
      />
      {extra.length ? (
        <Text variant="caption" tone="secondary" numberOfLines={2} style={styles.extra}>
          {extra.join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

/** Things only the person can confirm: whether they registered, and whether they went. */
function Questions({ unconfirmed, didYouGo }: { unconfirmed: Tracked[]; didYouGo: Tracked[] }) {
  const tracker = useTracker();
  const toast = useToast();
  if (!unconfirmed.length && !didYouGo.length) return null;
  const set = (id: string, s: ChosenState | null, done: string) =>
    void tracker.setState(id, s).then(
      () => toast(done),
      (e: unknown) => toast(errorMessage(e)),
    );
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Waiting on you
      </Text>
      {unconfirmed.map(({ listing: l }) => (
        <View key={l.id} style={styles.question}>
          <Text>{`You opened the registration link for ${l.title}. Did you register?`}</Text>
          <View style={styles.actions}>
            <PillButton
              label="Yes, I registered"
              size="sm"
              variant="signal"
              onPress={() => set(l.id, 'registered', 'Marked as registered')}
            />
            <PillButton
              label="I applied"
              size="sm"
              variant="ghost"
              onPress={() => set(l.id, 'applied', 'Marked as applied')}
            />
            <PillButton
              label="Not yet"
              size="sm"
              variant="ghost"
              onPress={() => set(l.id, 'interested', 'Kept as interested')}
            />
          </View>
        </View>
      ))}
      {didYouGo.map(({ listing: l }) => (
        <View key={l.id} style={styles.question}>
          <Text>{`${l.title} has finished. Did you take part?`}</Text>
          <View style={styles.actions}>
            <PillButton
              label="Yes, mark completed"
              size="sm"
              variant="signal"
              onPress={() => set(l.id, 'completed', 'Marked as completed')}
            />
            <PillButton
              label="I didn’t go"
              size="sm"
              variant="ghost"
              onPress={() => set(l.id, null, 'Removed from My Activity')}
            />
          </View>
        </View>
      ))}
    </Card>
  );
}

function RemindersCard() {
  const { supported, permission, enable } = useReminderPermission();
  const toast = useToast();
  const { dark } = useTheme();
  const body = !supported
    ? 'Deadline and start-time reminders work in the Hangoutz phone app. Here, use Add to calendar on a listing.'
    : permission === 'granted'
      ? 'On. You get a reminder two days and three hours before a deadline, and a day before things start. Turn them off per listing.'
      : permission === 'denied'
        ? 'Notifications are off for Hangoutz in your phone’s settings. Turn them on there to get reminders.'
        : 'Get a nudge before registration closes and the day before things start. Reminders are scheduled on this phone only.';
  return (
    <View style={styles.reminders}>
      <Bell size={18} color={dark ? palette.signalOnDark : palette.signalText} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">Reminders</Text>
        <Text variant="caption" tone="secondary">
          {body}
        </Text>
      </View>
      {supported && permission === 'undetermined' ? (
        <PillButton
          label="Turn on"
          size="sm"
          variant="ink"
          onPress={() =>
            void enable().then((p) =>
              toast(p === 'granted' ? 'Reminders on' : 'Reminders stay off'),
            )
          }
        />
      ) : null}
    </View>
  );
}

/** Group plans and saved places, from before listings existed; still part of your activity. */
function PlansAndPlaces({ now }: { now: number }) {
  const plans = usePlans();
  const places = usePlaces();
  const visits = useMyVisits();
  const { cardProps, hearts } = usePlaceCards();
  const upcoming = (plans.data ?? [])
    .filter((p) => p.status !== 'cancelled' && (!p.startsAt || Date.parse(p.startsAt) > now))
    .sort((a, b) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9'));
  const saved = (places.data ?? []).filter((p) => hearts?.has(p.id));
  const visited = visits.data?.size ?? 0;
  return (
    <>
      <View style={styles.section}>
        <Text variant="h3" accessibilityRole="header">
          Group plans
        </Text>
        {upcoming.length ? (
          upcoming.slice(0, 5).map((p) => (
            <Card
              key={p.id}
              variant="paper"
              onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })}
              accessibilityLabel={`${p.title}, ${planWhen(p.startsAt).join(' ')}. Open plan`}
              contentStyle={styles.row}
            >
              <View style={styles.flex}>
                <Overline parts={planWhen(p.startsAt)} />
                <Text variant="bodyStrong" numberOfLines={1}>
                  {p.title}
                </Text>
                <Text variant="caption" tone="secondary">
                  {p.status === 'locked'
                    ? 'Confirmed'
                    : p.myResponse
                      ? `You said ${p.myResponse}`
                      : 'Waiting for your answer'}
                </Text>
              </View>
              <ChevronRight size={18} color={palette.mutedInk} />
            </Card>
          ))
        ) : (
          <Text variant="caption" tone="secondary">
            Plans you’re part of show here, soonest first.
          </Text>
        )}
      </View>
      <View style={styles.section}>
        <View style={styles.row}>
          <Bookmark size={16} color={palette.mutedInk} />
          <Text variant="h3" accessibilityRole="header" style={styles.flex}>
            Saved places
          </Text>
          {visited ? (
            <View style={styles.row}>
              <CircleCheck size={14} color={palette.mutedInk} />
              <Text variant="caption" tone="secondary">{`${visited} visited`}</Text>
            </View>
          ) : null}
        </View>
        {saved.length ? (
          saved
            .slice(0, 5)
            .map((p) => (
              <PlaceMini
                key={p.id}
                {...cardProps(p)}
                onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id } })}
              />
            ))
        ) : (
          <Text variant="caption" tone="secondary">
            Tap the heart on a place to save it here.
          </Text>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg, maxWidth: 760, width: '100%', alignSelf: 'center' },
  section: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  gap: { gap: space.md },
  list: { gap: space.md },
  item: { gap: space.xs },
  extra: { marginLeft: space.xs },
  question: { gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  reminders: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  tabs: { flexDirection: 'row', columnGap: space.md, borderBottomWidth: 1, flexWrap: 'wrap' },
  tab: {
    paddingVertical: space.xs,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -1,
    minHeight: layout.minTouch,
    justifyContent: 'center',
  },
});
