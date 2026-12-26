import { MAX_PLAN_STOPS } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Check, Pencil, PillButton, Plus, Text, Trash2, useToast, X } from '@/components';
import { isDarkSurface, useSurface } from '@/components/primitives/Surface';
import { errorMessage } from '@/components/QueryState';
import type {
  Place,
  PlanStop,
  PlanSuggestion,
  PlanTimeline,
  StopChange,
  StopDraft,
  SuggestionDraft,
} from '@/lib/backend';
import { palette, space } from '@/theme';

import { StopEditor } from './StopEditor';
import { changeLines, describeSuggestion, needed, shortTime, whenLabel } from './timeline';
import { formatDay } from './time';

type Props = {
  plan: PlanTimeline;
  now: number;
  places?: readonly Place[];
  onSuggest: (draft: SuggestionDraft) => Promise<unknown>;
  onVote: (suggestionId: string, agree: boolean) => Promise<unknown>;
};

type Editing = { stopId: string } | { add: true } | null;

/**
 * The plan as a shared document: stops top to bottom, with everyone's suggested changes shown
 * inline as tracked changes (old struck through, new highlighted). Anyone who answered can
 * suggest; once more than half of the people who answered agree, the change applies itself.
 */
export function Timeline({ plan, now, places, onSuggest, onVote }: Props) {
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const deadlinePassed = !!plan.voteDeadline && Date.parse(plan.voteDeadline) < now;
  const open = plan.status === 'voting' && !deadlinePassed;
  const answered = plan.myResponse !== null;
  const canAct = open && answered;
  const electorate = plan.responses.length;
  const need = needed(electorate);

  const openSgs = plan.suggestions.filter((s) => s.status === 'open');
  const history = plan.suggestions
    .filter((s) => s.status === 'applied' || s.status === 'rejected')
    .slice(-4)
    .reverse();
  const items = merge(
    plan.stops,
    openSgs.filter((s) => s.kind === 'add'),
  );
  const lastTime = plan.stops.at(-1)?.startsAt ?? plan.startsAt;
  const nextDefault = lastTime
    ? new Date(Date.parse(lastTime) + 2 * 3_600_000).toISOString()
    : null;

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    try {
      await fn();
      if (done) toast(done);
      setEditing(null);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  function suggestEdit(stop: PlanStop, draft: StopDraft) {
    const change = diff(stop, draft);
    if (!Object.keys(change).length) {
      toast('Nothing changed yet');
      return Promise.resolve();
    }
    return run(
      `edit:${stop.id}`,
      () => onSuggest({ kind: 'edit', stopId: stop.id, proposed: change }),
      'Suggested. It changes once most of you are up for it.',
    );
  }

  return (
    <Card variant="paper" contentStyle={styles.stack}>
      <View style={styles.head}>
        <Text variant="h3" accessibilityRole="header" style={styles.flex}>
          The plan
        </Text>
        {openSgs.length ? (
          <Text variant="caption" tone="accent">
            {`${openSgs.length} suggested change${openSgs.length === 1 ? '' : 's'}`}
          </Text>
        ) : null}
      </View>

      {items.map((item, i) =>
        item.type === 'stop' ? (
          <StopRow
            key={item.stop.id}
            stop={item.stop}
            first={i === 0}
            last={i === items.length - 1}
            showDay={dayChanges(items, i)}
            removing={openSgs.some((s) => s.kind === 'remove' && s.stopId === item.stop.id)}
          >
            {openSgs
              .filter((s) => s.stopId === item.stop.id)
              .map((s) => (
                <SuggestionBlock
                  key={s.id}
                  sg={s}
                  stop={item.stop}
                  electorate={electorate}
                  need={need}
                  canVote={canAct}
                  busy={busy === s.id}
                  onVote={(agree) => void run(s.id, () => onVote(s.id, agree))}
                />
              ))}
            {editing && 'stopId' in editing && editing.stopId === item.stop.id ? (
              <StopEditor
                title="Suggest a change"
                initial={{
                  startsAt: item.stop.startsAt,
                  location: item.stop.location,
                  note: item.stop.note,
                }}
                now={now}
                places={places}
                submitLabel="Suggest change"
                onSubmit={(d) => suggestEdit(item.stop, d)}
                onCancel={() => setEditing(null)}
                extra={
                  plan.stops.length > 1 ? (
                    <PillButton
                      label="Suggest removing this stop"
                      variant="ghost"
                      size="sm"
                      iconLeft={Trash2}
                      loading={busy === `rm:${item.stop.id}`}
                      onPress={() =>
                        void run(
                          `rm:${item.stop.id}`,
                          () => onSuggest({ kind: 'remove', stopId: item.stop.id }),
                          'Suggested removing it',
                        )
                      }
                      style={styles.start}
                    />
                  ) : null
                }
              />
            ) : canAct && !editing ? (
              <PillButton
                label="Suggest a change"
                variant="ghost"
                size="sm"
                iconLeft={Pencil}
                accessibilityLabel={`Suggest a change to ${item.stop.location.name}`}
                onPress={() => setEditing({ stopId: item.stop.id })}
                style={styles.start}
              />
            ) : null}
          </StopRow>
        ) : (
          <GhostRow key={item.sg.id} sg={item.sg} last={i === items.length - 1}>
            <SuggestionBlock
              sg={item.sg}
              stop={undefined}
              electorate={electorate}
              need={need}
              canVote={canAct}
              busy={busy === item.sg.id}
              onVote={(agree) => void run(item.sg.id, () => onVote(item.sg.id, agree))}
            />
          </GhostRow>
        ),
      )}

      {editing && 'add' in editing ? (
        <StopEditor
          title="Suggest a stop"
          initial={null}
          defaultStartsAt={nextDefault}
          now={now}
          places={places}
          submitLabel="Suggest stop"
          onSubmit={(d) =>
            run(
              'add',
              () => onSuggest({ kind: 'add', proposed: d }),
              'Suggested. It’s added once most of you are up for it.',
            )
          }
          onCancel={() => setEditing(null)}
        />
      ) : canAct && !editing && plan.stops.length < MAX_PLAN_STOPS ? (
        <PillButton
          label="Suggest a stop"
          variant="ink"
          size="sm"
          iconLeft={Plus}
          onPress={() => setEditing({ add: true })}
          style={styles.start}
        />
      ) : null}

      <Text variant="caption" tone="secondary">
        {!open
          ? plan.status === 'locked'
            ? 'Confirmed. Changes are closed.'
            : 'Suggestions have closed.'
          : !answered
            ? 'Say if you’re in or out, then you can suggest something else.'
            : electorate
              ? `A change sticks once ${need} of the ${electorate} who answered are up for it.`
              : 'Anyone who answers can suggest changes.'}
      </Text>

      {history.length ? (
        <View style={styles.history}>
          <Text variant="overline" tone="secondary">
            Recent changes
          </Text>
          {history.map((s) => (
            <Text key={s.id} variant="caption" tone="secondary">
              {`${s.status === 'applied' ? 'Changed' : 'Left as it was'}: ${describeSuggestion(s, plan.stops)}`}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

type Item = { type: 'stop'; stop: PlanStop } | { type: 'add'; sg: PlanSuggestion };

/** Stops in order, with suggested new stops slotted in by time (untimed ones last). */
function merge(stops: readonly PlanStop[], adds: readonly PlanSuggestion[]): Item[] {
  const out: Item[] = stops.map((stop) => ({ type: 'stop', stop }));
  for (const sg of adds) {
    const t = sg.proposed?.startsAt ? Date.parse(sg.proposed.startsAt) : Infinity;
    const at = out.findIndex((it) => {
      const s = it.type === 'stop' ? it.stop.startsAt : it.sg.proposed?.startsAt;
      return s != null && Date.parse(s) > t;
    });
    out.splice(at === -1 ? out.length : at, 0, { type: 'add', sg });
  }
  return out;
}

function timeOf(item: Item): string | null | undefined {
  return item.type === 'stop' ? item.stop.startsAt : item.sg.proposed?.startsAt;
}

/** Show the day on the first stop and whenever it changes. */
function dayChanges(items: Item[], i: number): boolean {
  const t = timeOf(items[i]!);
  if (!t) return false;
  for (let j = i - 1; j >= 0; j--) {
    const p = timeOf(items[j]!);
    if (p) return formatDay(new Date(p)) !== formatDay(new Date(t));
  }
  return true;
}

function sameLocation(a: StopDraft['location'], b: StopDraft['location']) {
  return a.name === b.name && a.placeId === b.placeId && a.lat === b.lat && a.lng === b.lng;
}

function diff(stop: PlanStop, d: StopDraft): StopChange {
  const c: StopChange = {};
  if (d.startsAt !== stop.startsAt) c.startsAt = d.startsAt;
  if (!sameLocation(d.location, stop.location)) c.location = d.location;
  if ((d.note ?? null) !== (stop.note ?? null)) c.note = d.note;
  return c;
}

function Rail({ first, last, ghost }: { first: boolean; last: boolean; ghost?: boolean }) {
  const dark = isDarkSurface(useSurface());
  const line = dark ? palette.lineDark : 'rgba(17,18,20,0.16)';
  return (
    <View style={styles.rail} aria-hidden>
      <View style={[styles.railLine, { backgroundColor: first ? 'transparent' : line }]} />
      <View
        style={[
          styles.dot,
          ghost
            ? { borderWidth: 2, borderColor: palette.signal, borderStyle: 'dashed' }
            : { backgroundColor: palette.signal },
        ]}
      />
      <View
        style={[styles.railLine, styles.flex, { backgroundColor: last ? 'transparent' : line }]}
      />
    </View>
  );
}

function StopRow({
  stop,
  first,
  last,
  showDay,
  removing,
  children,
}: {
  stop: PlanStop;
  first: boolean;
  last: boolean;
  showDay: boolean;
  removing: boolean;
  children?: React.ReactNode;
}) {
  const strike = removing ? styles.strike : null;
  const m = stop.meta;
  const where = [
    stop.location.address,
    m?.nearestMrtName
      ? `${m.nearestMrtName} MRT${m.walkMinutes ? ` · ${m.walkMinutes} min walk` : ''}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.item}>
      <Rail first={first} last={last} />
      <View style={[styles.flex, styles.body]}>
        <Text variant="overline" tone="accent" style={strike}>
          {showDay ? whenLabel(stop.startsAt) : shortTime(stop.startsAt)}
        </Text>
        <Text variant="h3" style={strike}>
          {stop.location.name}
        </Text>
        {where ? (
          <Text variant="caption" tone="secondary" style={strike}>
            {where}
          </Text>
        ) : null}
        {stop.note ? <Text style={strike}>{stop.note}</Text> : null}
        {children}
      </View>
    </View>
  );
}

function GhostRow({
  sg,
  last,
  children,
}: {
  sg: PlanSuggestion;
  last: boolean;
  children?: React.ReactNode;
}) {
  const p = sg.proposed;
  return (
    <View style={styles.item}>
      <Rail first={false} last={last} ghost />
      <View style={[styles.flex, styles.body]}>
        <Text variant="overline" tone="accent">
          {`Suggested · ${shortTime(p?.startsAt)}`}
        </Text>
        <Text variant="h3" tone="accent">
          {p?.location?.name ?? 'New stop'}
        </Text>
        {p?.location?.address ? (
          <Text variant="caption" tone="secondary">
            {p.location.address}
          </Text>
        ) : null}
        {p?.note ? <Text>{p.note}</Text> : null}
        {children}
      </View>
    </View>
  );
}

function SuggestionBlock({
  sg,
  stop,
  electorate,
  need,
  canVote,
  busy,
  onVote,
}: {
  sg: PlanSuggestion;
  stop: PlanStop | undefined;
  electorate: number;
  need: number;
  canVote: boolean;
  busy: boolean;
  onVote: (agree: boolean) => void;
}) {
  const dark = isDarkSurface(useSurface());
  const lines = sg.kind === 'edit' ? changeLines(sg.proposed ?? {}, stop) : [];
  const title =
    sg.kind === 'remove'
      ? `${sg.isMine ? 'You suggest' : `${sg.authorName} suggests`} skipping this stop`
      : sg.kind === 'add'
        ? `${sg.isMine ? 'You suggest' : `${sg.authorName} suggests`} adding this stop`
        : `${sg.isMine ? 'You suggest' : `${sg.authorName} suggests`}`;
  return (
    <View
      style={[
        styles.sg,
        { backgroundColor: dark ? palette.ink3 : palette.paper2, borderLeftColor: palette.signal },
      ]}
      accessibilityLabel={describeSuggestion(sg, stop ? [stop] : [])}
    >
      <Text variant="bodyStrong">{title}</Text>
      {lines.map((l) => (
        <View key={l.field} style={styles.change}>
          <Text variant="caption" tone="secondary" style={styles.field}>
            {l.field}
          </Text>
          <View style={styles.flex}>
            {l.from ? (
              <Text tone="secondary" style={styles.strike}>
                {l.from}
              </Text>
            ) : null}
            <Text variant="bodyStrong" tone="accent">
              {l.to ?? '(none)'}
            </Text>
          </View>
        </View>
      ))}
      {sg.note ? <Text variant="caption">{`“${sg.note}”`}</Text> : null}
      <Text variant="caption" tone="secondary">
        {`${sg.agree} up for it${sg.disagree ? `, ${sg.disagree} not` : ''}. ${need} needed.`}
      </Text>
      {canVote ? (
        <View style={styles.row}>
          <PillButton
            label="Let’s do it"
            size="sm"
            variant={sg.myVote === true ? 'signal' : 'ink'}
            iconLeft={Check}
            loading={busy}
            accessibilityLabel={sg.myVote === true ? 'Let’s do it (selected)' : 'Let’s do it'}
            onPress={() => sg.myVote !== true && onVote(true)}
          />
          <PillButton
            label="Not for me"
            size="sm"
            variant={sg.myVote === false ? 'ink' : 'ghost'}
            iconLeft={X}
            accessibilityLabel={sg.myVote === false ? 'Not for me (selected)' : 'Not for me'}
            onPress={() => sg.myVote !== false && onVote(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: { flexDirection: 'row', gap: space.sm },
  body: { gap: 4, paddingBottom: space.md },
  rail: { width: 16, alignItems: 'center' },
  railLine: { width: 2, minHeight: 6 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  strike: { textDecorationLine: 'line-through', opacity: 0.7 },
  sg: { gap: 6, borderRadius: 12, padding: space.sm, borderLeftWidth: 3, marginTop: space.xs },
  change: { flexDirection: 'row', gap: space.sm },
  field: { width: 40, paddingTop: 3 },
  history: { gap: 2 },
});
