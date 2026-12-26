import {
  CATEGORY_LABELS,
  PLACE_KIND_BY_KEY,
  priceBandLabel,
  radarBlocks,
  radarPriceBand,
  radarScore,
  sgDate,
  shortDate,
  type RadarDraft,
} from '@kaki/shared';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  Card,
  EmptyState,
  ErrorState,
  ExternalLink,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  errorMessage,
  useToast,
} from '@/components';
import { CATEGORY_LABEL } from '@/components/categoryIcon';
import { PlanChecks } from '@/features/give/PlanChecks';
import { Desk } from '@/features/radar/Desk';
import { ContactInbox } from '@/features/places/ContactInbox';
import { PhotoChecks } from '@/features/places/PhotoChecks';
import { EditDraft } from '@/features/radar/EditDraft';
import { useRadar, useRadarAllowed } from '@/lib/queries';
import { openExternalUrl } from '@/lib/share';
import { useNow } from '@/lib/useNow';
import { palette, radius, space } from '@/theme';

/** A careful look at one takes about this long, so ten minutes is about fifteen. */
const SECONDS_EACH = 40;
const FROM = { research: 'Our research', source: 'Official page', person: 'Someone found it' };

/**
 * The ten-minute weekly review (v4 section 3.6, ADR-068), made for a phone: one find at a time with
 * its facts and source, then Approve, Edit or Skip. The database refuses anyone who is not an admin.
 */
export default function RadarReview() {
  const allowed = useRadarAllowed();
  if (allowed.isPending) return <Screen>{<ActivityIndicator style={styles.wait} />}</Screen>;
  return (
    <Screen>
      <ScreenHeader title="Weekly review" fallback="/profile" />
      {allowed.data ? (
        <Review />
      ) : (
        <EmptyState
          headline="This is for the Hangoutz team"
          body="Found somewhere good? Tell us and we will check it."
          actionLabel="Found something new?"
          onAction={() => router.replace('/find')}
        />
      )}
    </Screen>
  );
}

function Review() {
  const toast = useToast();
  const radar = useRadar(true);
  const today = sgDate(new Date(useNow()).toISOString());
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [later, setLater] = useState<readonly string[]>([]);
  const queue = radar.queue.data ?? [];
  // "Later" goes to the back of this sitting only.
  const list = [...queue.filter((d) => !later.includes(d.id)), ...queue.filter((d) => later.includes(d.id))]; // prettier-ignore
  const d = list[0];
  const o = radar.overview.data;

  if (radar.queue.error) return <ErrorState error={radar.queue.error} onRetry={radar.queue.refetch} />; // prettier-ignore
  if (!radar.queue.data) return <ActivityIndicator style={styles.wait} />;

  async function act(what: Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await what;
      toast(done);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.stack}>
      <Text tone="secondary" accessibilityLiveRegion="polite">
        {[
          o
            ? `${o.this_week} of ${o.goal} good new ones this week (${o.last_week} last week).`
            : '',
          queue.length
            ? `${queue.length} waiting, about ${Math.max(1, Math.round((queue.length * SECONDS_EACH) / 60))} minutes. Ten minutes does about ${Math.round(600 / SECONDS_EACH)}.`
            : '',
        ].join(' ')}
      </Text>
      {d ? (
        <Card key={d.id} variant="paper" contentStyle={styles.gap}>
          {editing ? (
            <EditDraft
              draft={d}
              onCancel={() => setEditing(false)}
              onSave={async (patch) => {
                await radar.edit(d.id, patch);
                setEditing(false);
                toast('Saved');
              }}
            />
          ) : (
            <>
              <Facts d={d} today={today} />
              <View style={styles.row}>
                <PillButton
                  label="Approve"
                  variant="signal"
                  disabled={radarBlocks(d).length > 0}
                  loading={busy}
                  onPress={() => void act(radar.approve(d.id), `${d.name} is live`)}
                />
                <PillButton label="Edit" onPress={() => setEditing(true)} disabled={busy} />
                <PillButton
                  label="Skip"
                  variant="ghost"
                  disabled={busy}
                  onPress={() => void act(radar.skip(d.id), 'Skipped')}
                />
                {list.length > 1 ? (
                  <PillButton
                    label="Later"
                    variant="ghost"
                    disabled={busy}
                    onPress={() => setLater((l) => [...l.filter((x) => x !== d.id), d.id])}
                  />
                ) : null}
              </View>
            </>
          )}
        </Card>
      ) : (
        <EmptyState headline="All done" body="Nothing is waiting. See you next week." />
      )}
      <ContactInbox busy={busy} act={act} />
      <PhotoChecks busy={busy} act={act} />
      <PlanChecks busy={busy} act={act} />
      <Rechecks radar={radar} busy={busy} act={act} />
      {o ? <Desk overview={o} radar={radar} /> : null}
    </View>
  );
}

function Facts({ d, today }: { d: RadarDraft; today: string }) {
  const { score, reasons } = radarScore(d, today);
  const blocks = radarBlocks(d);
  const band = radarPriceBand(d);
  const when =
    d.when_text ??
    (d.starts_on && d.ends_on && d.ends_on !== d.starts_on
      ? `${shortDate(Date.parse(d.starts_on))} to ${shortDate(Date.parse(d.ends_on))}`
      : d.starts_on
        ? shortDate(Date.parse(d.starts_on))
        : d.ends_on
          ? `Until ${shortDate(Date.parse(d.ends_on))}`
          : null);
  const category =
    d.category &&
    (d.target === 'place'
      ? CATEGORY_LABEL[d.category as keyof typeof CATEGORY_LABEL]
      : CATEGORY_LABELS[d.category as keyof typeof CATEGORY_LABELS]);
  const facts: [string, string | null][] = [
    ['When', when],
    ['Where', [d.location_name, d.address, d.area].filter((x, i, a) => x && a.indexOf(x) === i).join(', ') || null], // prettier-ignore
    ['Price', d.price_text ?? (d.price_type === 'free' ? 'Free' : band != null ? priceBandLabel(band) : 'Not found. Check it.')], // prettier-ignore
    ['Ages', d.minimum_age ? `${d.minimum_age} and up` : null],
    ['Kind', [category, d.kind && PLACE_KIND_BY_KEY.get(d.kind)?.label].filter(Boolean).join(', ') || null], // prettier-ignore
    ['Opened', d.opened_on ? shortDate(Date.parse(d.opened_on)) : null],
    ['Adds to', d.place_name],
    ['Checked', d.checked_on ? shortDate(Date.parse(d.checked_on)) : 'Not yet'],
    ['Credit', d.credit_name],
  ];
  return (
    <>
      {d.photo_url ? (
        <View>
          <Image
            source={d.photo_url}
            style={styles.photo}
            contentFit="cover"
            accessibilityLabel={`Photo of ${d.name}`}
          />
          {d.photo_credit ? (
            <Text variant="caption" tone="secondary">
              {d.photo_credit}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={[styles.photo, styles.tile]}>
          <Text tone="white">{category ?? 'No photo yet'}</Text>
        </View>
      )}
      <Text variant="overline" tone="secondary">
        {[
          d.scout ? 'Scout' : FROM[d.origin],
          d.target === 'place' ? 'Place' : 'Event',
          d.hidden_gem ? 'Hidden gem' : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <Text variant="h2" accessibilityRole="header">
        {d.name}
      </Text>
      {d.why ? <Text variant="bodyStrong">{d.why}</Text> : null}
      {d.description ? <Text>{d.description}</Text> : null}
      {facts.map(([k, v]) =>
        v ? (
          <View key={k} style={styles.fact}>
            <Text variant="caption" tone="secondary" style={styles.key}>
              {k}
            </Text>
            <Text style={styles.flex}>{v}</Text>
          </View>
        ) : null,
      )}
      {d.source_url ? (
        <PillButton
          label={`Open the source${d.source_name ? `: ${d.source_name}` : ''}`}
          size="sm"
          variant="ghost"
          iconLeft={ExternalLink}
          style={styles.start}
          onPress={() => openExternalUrl(d.source_url!)}
        />
      ) : null}
      <Text variant="bodyStrong">{`Suggested score: ${score} out of 100`}</Text>
      {reasons.map((r) => (
        <Text key={r} variant="caption" tone="secondary">
          {r}
        </Text>
      ))}
      {blocks.length ? (
        <Text tone="accent">{`Before it can go live: ${blocks.join('. ')}.`}</Text>
      ) : null}
    </>
  );
}

function Rechecks({
  radar,
  busy,
  act,
}: {
  radar: ReturnType<typeof useRadar>;
  busy: boolean;
  act: (what: Promise<unknown>, done: string) => Promise<void>;
}) {
  const r = radar.rechecks.data;
  const x = r?.items[0];
  if (!x) return null;
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Is this still right?
      </Text>
      <Text variant="caption" tone="secondary">
        {`${r.total} not checked for 90 days. Last checked ${shortDate(Date.parse(x.checked))}.`}
      </Text>
      <Text variant="bodyStrong">{x.name}</Text>
      <Text tone="secondary">{x.address ?? x.area ?? ''}</Text>
      {x.source_url ? (
        <PillButton
          label="Open its page"
          size="sm"
          variant="ghost"
          iconLeft={ExternalLink}
          style={styles.start}
          onPress={() => openExternalUrl(x.source_url!)}
        />
      ) : null}
      <View style={styles.row}>
        <PillButton
          label="Still true"
          disabled={busy}
          onPress={() => void act(radar.recheck(x, true), 'Marked as checked today')}
        />
        <PillButton
          label="No longer true"
          variant="ghost"
          disabled={busy}
          onPress={() => void act(radar.recheck(x, false), 'Taken out of Explore')}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs },
  wait: { marginTop: space.xl },
  photo: { width: '100%', height: 200, borderRadius: radius.sm },
  tile: {
    height: 88,
    backgroundColor: palette.ink3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fact: { flexDirection: 'row', gap: space.sm },
  key: { width: 64, paddingTop: 2 },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
