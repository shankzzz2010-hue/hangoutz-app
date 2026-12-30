import { aiPlanner, clock12, ORDER_NOTE } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Clock, ExternalLink, PillButton, Text, TextField } from '@/components';
import type { AiPageRef } from '@/lib/backend';
import { usePageFacts } from '@/lib/queries';
import { openSite } from '@/features/site/openSite';
import { openExternalUrl } from '@/lib/share';
import { space, useTheme } from '@/theme';

import { costOf } from './draftPage';
import { MetList } from './MetList';

const SOURCE_LABEL: Record<string, string> = {
  google_places: 'Google Maps',
  mall_directory: 'Mall directory (OneMap)',
  catalogue: 'Hangoutz places',
  osm: 'OpenStreetMap',
  overture: 'Overture Maps',
  onemap: 'OneMap',
  google_routes: 'Google Maps',
  user: 'You',
  fixture: 'Test data',
};
const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? 'Our estimate';
const STATUS: Record<string, string> = {
  verified: 'checked',
  estimated: 'an estimate',
  unverified: 'not checked',
};

const sg = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions) =>
  iso ? new Date(iso).toLocaleString('en-SG', { ...opts, timeZone: 'Asia/Singapore' }) : null;
const day = (iso: string) => sg(iso, { day: 'numeric', month: 'short' }) ?? '';
const clock = (iso: string | null | undefined) =>
  sg(iso, { hour: 'numeric', minute: '2-digit', hour12: true })?.toLowerCase() ?? 'just now';

/** Google's stars on their own, named as Google's: never part of a Hangoutz score (ADR-063). */
export const stars = (c: aiPlanner.Candidate) =>
  c.rating == null
    ? null
    : `Google Maps ★ ${c.rating.toFixed(1)}${c.reviews ? ` (${c.reviews.toLocaleString('en-SG')})` : ''}`;

function whyScore(s: aiPlanner.Scores): string {
  const p = s.accuracyParts;
  const part = (label: string, v: number | null) => (v == null ? [] : [`${label} ${v}`]);
  const match = [
    ...part('what you asked for', p.query),
    ...part('area', p.geography),
    ...part('journey', p.access),
    ...part('fits the plan', p.suitability),
    ...part('details known', p.data),
  ].join(', ');
  const from = [
    s.basis.includes('you') ? 'what you like' : '',
    s.basis.includes('friends') ? 'what your friends hearted' : '',
  ]
    .filter(Boolean)
    .join(' and ');
  const moved =
    from && s.bonus
      ? ` ${from[0]!.toUpperCase()}${from.slice(1)} moved it ${s.bonus > 0 ? 'up' : 'down'} by ${Math.abs(s.bonus)}.`
      : '';
  return `Match ${s.accuracy} out of 100: ${match}.${moved} Liked on Hangoutz: ${s.desirability == null ? 'not enough data yet' : `${s.desirability} out of 100`}.`;
}

/** How many other places a swap offers. The rest are kept for "Try another version". */
const SWAPS = 5;

/** Tap a stop: what we know, "Why this?", and for a swap, other places that fit. */
export function StopSheet(props: {
  stop: aiPlanner.Stop | null;
  mode: 'about' | 'swap';
  busy: boolean;
  onClose: () => void;
  onEdit: (op: aiPlanner.EditOp) => void;
}) {
  const { stop: s } = props;
  return (
    <BottomSheet visible={!!s} onClose={props.onClose} title={s?.candidate.name ?? 'Stop'}>
      {s ? (
        props.mode === 'swap' ? (
          <Swaps key={s.id} {...props} stop={s} />
        ) : (
          <About key={`${s.id}-${s.candidate.id}`} {...props} stop={s} />
        )
      ) : null}
    </BottomSheet>
  );
}

type Inner = {
  stop: aiPlanner.Stop;
  busy: boolean;
  onEdit: (op: aiPlanner.EditOp) => void;
};

function Swaps({ stop: s, busy, onEdit }: Inner) {
  const theme = useTheme();
  return (
    <View style={styles.gap}>
      <Text tone="secondary">
        {s.alternatives.length
          ? 'These fit what you asked for too.'
          : 'Nothing else we found fits this stop. Remove it, or change what you asked.'}
      </Text>
      {s.alternatives.slice(0, SWAPS).map((a) => (
        <View key={a.id} style={[styles.choice, { borderColor: theme.colors.line }]}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{a.name}</Text>
            <Text variant="caption" tone="secondary">
              {[
                costOf(a.cost),
                aiPlanner.whereSaid(a),
                stars(a),
                a.rating == null ? a.attribution : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <PillButton
            size="sm"
            variant="ghost"
            label="Choose"
            accessibilityLabel={`Choose ${a.name} instead`}
            onPress={() => onEdit({ op: 'swap', stopId: s.id, candidateId: a.id })}
            disabled={busy}
          />
        </View>
      ))}
    </View>
  );
}

function About({ stop: s, busy, onEdit }: Inner) {
  const c = s.candidate;
  const [why, setWhy] = useState(false);
  const page = usePageFacts();
  const facts = page.data;
  const site = c.event
    ? c.event.url
    : c.provider === 'google_places'
      ? c.ours?.website
      : c.prov.sourceUrl;
  const ref: AiPageRef | null =
    !site || site === 'https://overturemaps.org'
      ? null
      : c.event
        ? { kind: 'event', id: c.providerId }
        : c.provider === 'overture'
          ? { kind: 'place', id: c.providerId }
          : c.ours
            ? { kind: 'place', id: c.ours.providerId }
            : null;
  const price = costOf(c.cost);
  const where = aiPlanner.whereSaid(c);
  return (
    <View style={styles.gap}>
      <Text>
        {`${clock12(s.start)} to ${clock12(s.end)}${s.durationProv.status === 'verified' ? '' : '. How long you stay is our estimate'}.`}
      </Text>
      {where ? <Text tone="secondary">{where}</Text> : null}
      <Text tone="secondary">
        {price
          ? `${price} a person, ${STATUS[c.cost!.prov.status] ?? 'not checked'}.`
          : ['park', 'library'].includes(c.category)
            ? 'We have no price listed for it.'
            : 'We don’t know the price. Check before you go.'}
      </Text>
      {c.event ? (
        <Text tone="secondary">
          {`Runs ${day(c.event.from)}${c.event.to === c.event.from ? '' : ` to ${day(c.event.to)}`}. Dates checked ${day(c.prov.fetchedAt ?? c.event.from)}.${c.event.timeKnown ? '' : ' No opening time is listed, so check its page.'}`}
        </Text>
      ) : null}
      <MetList met={c.met} />
      {s.movie ? <Session stop={s} movie={s.movie} busy={busy} onEdit={onEdit} /> : null}

      {facts !== undefined ? (
        <View style={styles.tight} accessibilityLiveRegion="polite">
          <Text variant="caption" tone="secondary">
            {facts?.status === 'found'
              ? `On its website, read at ${clock(facts.checkedAt)}:`
              : facts?.status === 'nothing'
                ? 'Its page has no price, hours or facilities written on it. Check with them.'
                : facts?.status === 'not_allowed'
                  ? 'Its website doesn’t allow this, so nothing was read. Open it yourself to check.'
                  : 'Its website couldn’t be read just now. Open it yourself to check.'}
          </Text>
          {[
            ...new Set([
              ...(facts?.prices ?? []),
              ...(facts?.hours ?? []),
              ...(facts?.facilities ?? []),
            ]),
          ].map((q) => (
            <Text key={q}>{`“${q}”`}</Text>
          ))}
        </View>
      ) : null}

      <View style={styles.wrap}>
        <PillButton
          size="sm"
          variant="ghost"
          label={why ? 'Hide why' : 'Why this?'}
          onPress={() => setWhy((v) => !v)}
        />
        {ref && facts === undefined ? (
          <PillButton
            size="sm"
            variant="ghost"
            label={page.isPending ? 'Reading…' : 'Price and facilities on its website'}
            accessibilityLabel={`${page.isPending ? 'Reading…' : 'Price and facilities on its website'}: ${c.name}`}
            onPress={() => page.mutate(ref)}
            disabled={page.isPending}
          />
        ) : null}
        {(facts?.url ?? site ?? c.prov.sourceUrl) ? (
          <PillButton
            size="sm"
            variant="ghost"
            iconLeft={ExternalLink}
            label={site && ref ? 'Open its website' : 'Open its page'}
            accessibilityLabel={`${site && ref ? 'Open its website' : 'Open its page'}: ${c.name}`}
            onPress={() => openSite((facts?.url ?? site ?? c.prov.sourceUrl)!, c.name)}
          />
        ) : null}
      </View>
      {why ? (
        <View style={styles.tight}>
          <Text>{s.why}</Text>
          {s.reasons.map((r) => (
            <Text key={r.text}>{r.text}</Text>
          ))}
          {c.scores ? (
            <Text variant="caption" tone="secondary">
              {`${whyScore(c.scores)}${c.scores.note ? ` ${c.scores.note}` : ''}`}
            </Text>
          ) : null}
          <Text variant="caption" tone="secondary">
            {[
              `Found through ${sourceLabel(c.prov.source)}, ${STATUS[c.prov.status] ?? 'not checked'}.`,
              c.containmentProv
                ? `Inside the mall: ${STATUS[c.containmentProv.status] ?? 'not checked'}.`
                : null,
              stars(c) ? `${stars(c)}, not part of our score.` : null,
              ORDER_NOTE,
            ]
              .filter(Boolean)
              .join(' ')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Session({
  stop: s,
  movie,
  busy,
  onEdit,
}: Inner & { movie: NonNullable<aiPlanner.Stop['movie']> }) {
  const [typed, setTyped] = useState('');
  const { showtimes: t } = movie;
  const others = t.times.filter((x) => x !== s.start && x >= (movie.earliestStart ?? '00:00'));
  return (
    <View style={styles.gap}>
      <Text variant="bodyStrong">{movie.title}</Text>
      <Text tone="secondary">
        {movie.enteredTime
          ? t.times.includes(movie.enteredTime)
            ? `Your ${clock12(movie.enteredTime)} session is listed on Showfind, checked ${clock(t.fetchedAt)}. Confirm it on the cinema’s site.`
            : `You entered ${clock12(movie.enteredTime)}. We haven’t checked it.`
          : t.status === 'verified'
            ? `Read from the cinema’s page at ${clock(t.fetchedAt)}. Seats are not checked.`
            : t.status === 'listed'
              ? `The ${clock12(s.start)} session is listed on Showfind, checked ${clock(t.fetchedAt)}. Confirm it on the cinema’s site.`
              : t.status === 'none_found' && t.fetchedAt
                ? `Showfind lists no session that fits, checked ${clock(t.fetchedAt)}. The time here is a placeholder: look on the cinema’s site, then type your session.`
                : 'We couldn’t read the session times. The time here is a placeholder: look on the cinema’s site, then type your session.'}
      </Text>
      {others.length ? (
        <View style={styles.wrap}>
          {others.slice(0, 12).map((x) => (
            <PillButton
              key={x}
              size="sm"
              variant="ghost"
              label={clock12(x)}
              accessibilityLabel={`Use the ${clock12(x)} session`}
              onPress={() => onEdit({ op: 'set_showtime', stopId: s.id, time: x })}
              disabled={busy}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.wrap}>
        <PillButton
          size="sm"
          variant="ghost"
          iconLeft={ExternalLink}
          label="Book on the cinema’s site"
          onPress={() => openExternalUrl(movie.bookingUrl)}
        />
        {t.fetchedAt && t.status !== 'verified' && t.sourceUrl ? (
          <PillButton
            size="sm"
            variant="ghost"
            iconLeft={ExternalLink}
            label="See it on Showfind"
            onPress={() => openSite(t.sourceUrl!, 'Showfind')}
          />
        ) : null}
      </View>
      <View style={styles.typed}>
        <View style={styles.flex}>
          <TextField
            label="Your session (24-hour, like 14:30)"
            value={typed}
            onChangeText={setTyped}
            maxLength={5}
            inputMode="numeric"
          />
        </View>
        <PillButton
          size="sm"
          label="Use time"
          iconLeft={Clock}
          onPress={() => onEdit({ op: 'set_showtime', stopId: s.id, time: typed })}
          disabled={busy || !/^([01]\d|2[0-3]):[0-5]\d$/.test(typed)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  tight: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  typed: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderTopWidth: 1,
    paddingTop: space.sm,
  },
});
