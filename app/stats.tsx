import { SKU_TIER, guardLimit, type Sku } from '@kaki/shared/src/aiplanner/google.ts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { Card, ErrorState, PillButton, ResponsiveGrid, Screen, Text } from '@/components';
import { DayBars } from '@/features/stats/DayBars';
import { backend, type AppStats } from '@/lib/backend';
import { space } from '@/theme';

/** The part after # never reaches a server or its logs; the browser keeps it to itself. */
const keyFromLink = () =>
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? new URLSearchParams(window.location.hash.slice(1)).get('k')
    : null;

/** What Google calls each kind of search, in words. */
const GOOGLE: Record<string, string> = {
  text_search_ids_only: 'Quick look-ups',
  text_search_pro: 'Searches for places',
  text_search_enterprise: 'Searches with hours and ratings',
  text_search_atmosphere: 'Searches that also ask what is there',
  place_details_pro: 'Place details',
  place_details_enterprise: 'Place details with hours',
  compute_routes_essentials: 'Routes',
};
const googleStop = (what: string) =>
  what in SKU_TIER ? ` of ${guardLimit(what as Sku).toLocaleString('en-SG')}` : '';

/**
 * Every number about Hangoutz on one private page (founder request 2026-12-26, ADR-077). It opens
 * with the key in its own link, or for a signed-in admin. Totals only: nobody can be picked out.
 */
export default function Stats() {
  const [key] = useState(keyFromLink);
  const q = useQuery({
    queryKey: ['app-stats'],
    queryFn: () => backend.stats(key),
    refetchInterval: 60_000,
    retry: 1,
  });
  return (
    <Screen>
      <View style={styles.page}>
        <View style={styles.head}>
          <View style={styles.flex}>
            <Text variant="h1" accessibilityRole="header">
              Hangoutz in numbers
            </Text>
            <Text variant="caption" tone="secondary">
              {q.data
                ? `Live. Updated ${new Date(q.data.at).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Singapore' })}. Totals only, never a person.`
                : 'Totals only, never a person.'}
            </Text>
          </View>
          <PillButton
            label="Refresh"
            size="sm"
            variant="ghost"
            loading={q.isFetching && !!q.data}
            onPress={() => void q.refetch()}
          />
        </View>
        {q.data ? (
          <Numbers s={q.data} />
        ) : q.error ? (
          <ErrorState
            error={
              new Error(
                'This page opens only with its private link. Check you have the whole link.',
              )
            }
            onRetry={() => void q.refetch()}
          />
        ) : (
          <ActivityIndicator style={styles.wait} />
        )}
      </View>
    </Screen>
  );
}

const share = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : 'none yet';

function Numbers({ s }: { s: AppStats }) {
  const [table, setTable] = useState(false);
  const of = (k: 'signups' | 'active' | 'plans') => s.days.map((d) => ({ day: d.day, n: d[k] }));
  const week = s.days.slice(-7).reduce((n, d) => n + d.signups, 0);
  const before = s.days.slice(-14, -7).reduce((n, d) => n + d.signups, 0);
  return (
    <>
      <Card variant="ink" contentStyle={styles.hero}>
        <Text tone="secondary">Accounts</Text>
        <Text variant="data" style={styles.big}>
          {s.accounts.toLocaleString('en-SG')}
        </Text>
        <Text>
          {`${week} new this week, ${before} the week before.`}
          {s.accounts ? ` ${s.signed_in_ever} have opened the app signed in.` : ''}
        </Text>
      </Card>

      <Group title="Are people using it?">
        <Tile n={s.active_today} label="Here today" />
        <Tile n={s.active_7} label="Here this week" />
        <Tile n={s.active_30} label="Here this month" />
        <Tile
          n={s.returning_7}
          label="Came back this week"
          note={`${share(s.returning_7, s.active_7)} of this week’s people had been here before`}
        />
      </Group>

      <View style={styles.charts}>
        <Card variant="paper" style={styles.chart}>
          <DayBars title="Sign-ups" days={of('signups')} unit="sign-up" />
        </Card>
        <Card variant="paper" style={styles.chart}>
          <DayBars title="People here" days={of('active')} unit="visit" />
        </Card>
        <Card variant="paper" style={styles.chart}>
          <DayBars title="Plans made" days={of('plans')} unit="plan" />
        </Card>
      </View>
      <PillButton
        label={table ? 'Hide the table' : 'Show every day as a table'}
        size="sm"
        variant="ghost"
        style={styles.start}
        onPress={() => setTable(!table)}
      />
      {table ? (
        <Card variant="paper" contentStyle={styles.table}>
          {[
            ['Day', 'Sign-ups', 'Here', 'Plans'],
            ...[...s.days]
              .reverse()
              .map((d) => [d.day, `${d.signups}`, `${d.active}`, `${d.plans}`]),
          ].map((r, i) => (
            <View key={r[0]} style={styles.tr}>
              {r.map((c, j) => (
                <Text
                  key={j}
                  variant={i ? 'body' : 'caption'}
                  tone={i ? undefined : 'secondary'}
                  style={[styles.td, j > 0 && styles.num]}
                >
                  {c}
                </Text>
              ))}
            </View>
          ))}
        </Card>
      ) : null}

      <Group title="Are they making plans?">
        <Tile n={s.plans} label="Plans" note={`${s.plans_7} this week`} />
        <Tile n={s.ai_plans} label="Planned with AI" note={`${s.ai_plans_7} this week`} />
        <Tile
          n={s.people_who_planned}
          label="People who planned"
          note={`${share(s.people_who_planned, s.accounts)} of accounts`}
        />
        <Tile n={s.yes_answers} label="“I’m in” answers" />
      </Group>
      <Group title="Are they together?">
        <Tile n={s.friendships} label="Friendships" />
        <Tile
          n={s.people_with_a_friend}
          label="People with a friend here"
          note={`${share(s.people_with_a_friend, s.accounts)} of accounts`}
        />
        <Tile n={s.groups} label="Groups" />
        <Tile n={s.messages_7} label="Messages this week" />
        <Tile n={s.hearts} label="Hearts" />
      </Group>
      <Group title="What is in it">
        <Tile n={s.places} label="Places we checked" note={`${s.places_with_photo} with a photo`} />
        <Tile n={s.open_places} label="Places from open data" />
        <Tile n={s.events} label="Events and listings" />
        <Tile n={s.community_photos} label="Photos people added" />
      </Group>
      <Group title="Waiting for you">
        <Tile n={s.waiting.photos} label="Photos to look at" />
        <Tile n={s.waiting.listings} label="Listings to review" />
      </Group>
      {s.google.length ? (
        <Card variant="paper" contentStyle={styles.table}>
          <Text variant="h3" accessibilityRole="header">
            Google searches used
          </Text>
          <Text variant="caption" tone="secondary">
            Used this month, out of where Hangoutz stops itself. That is below the free amount, so
            it never costs money.
          </Text>
          {s.google.map((g) => (
            <View key={`${g.month}${g.what}`} style={styles.tr}>
              <Text style={styles.wide}>{GOOGLE[g.what] ?? g.what.replace(/_/g, ' ')}</Text>
              <Text style={styles.td} tone="secondary">
                {g.month}
              </Text>
              <Text
                style={[styles.td, styles.num]}
              >{`${g.used.toLocaleString('en-SG')}${googleStop(g.what)}`}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="h2" accessibilityRole="header">
        {title}
      </Text>
      <ResponsiveGrid min={2} max={4}>
        {children}
      </ResponsiveGrid>
    </View>
  );
}

function Tile({ n, label, note }: { n: number; label: string; note?: string }) {
  return (
    <Card variant="paper" style={styles.flex} contentStyle={styles.tile}>
      <Text variant="data">{n.toLocaleString('en-SG')}</Text>
      <Text variant="bodyStrong">{label}</Text>
      {note ? (
        <Text variant="caption" tone="secondary">
          {note}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  flex: { flex: 1 },
  wait: { marginTop: space.huge },
  hero: { gap: space.xxs },
  big: { fontSize: 32, lineHeight: 38 },
  group: { gap: space.sm },
  tile: { gap: 2 },
  charts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chart: { flexGrow: 1, flexBasis: 280 },
  start: { alignSelf: 'flex-start' },
  table: { gap: space.xs },
  tr: { flexDirection: 'row', gap: space.sm },
  td: { flex: 1 },
  wide: { flex: 2 },
  num: { textAlign: 'right' },
});
