import { aiPlanner } from '@kaki/shared';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  CircleAlert,
  ListOrdered,
  Pencil,
  PillButton,
  Plus,
  RotateCcw,
  Screen,
  ScreenHeader,
  Share2,
  Shuffle,
  Text,
  TextField,
  Trash2,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { useGuest } from '@/features/auth/guestMode';
import { countVisit } from '@/features/stats/visits';
import { WithTabs } from '@/features/nav/WithTabs';
import { draftPage, toSavedPlan } from '@/features/planpage/draftPage';
import { useDraft } from '@/features/planpage/draftStore';
import { keep, useKeptStore } from '@/features/planpage/kept';
import { EveryonesWay } from '@/features/planpage/EveryonesWay';
import { dayMonth, PlanPage } from '@/features/planpage/PlanPage';
import { OrderSheet } from '@/features/planpage/Reorder';
import { StopSheet } from '@/features/planpage/StopSheet';
import { moveTicks } from '@/features/planpage/useTicks';
import { RouteMap } from '@/features/plans/RouteMap';
import { backend, type AiDraft } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { useGroups, usePlanActions } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { radius, space, useTheme } from '@/theme';

/**
 * The answer, on its own page. Asking lives on /plan/ai. It is kept under Plans from the start
 * (kept.ts, ADR-078); sharing or confirming makes it a real plan that others can see.
 */
export default function DraftScreen() {
  const draft = useDraft((s) => s.versions[s.at]);
  if (!draft) return <Redirect href="/plan/ai" />;
  return (
    <WithTabs>
      <Draft draft={draft} />
    </WithTabs>
  );
}

/** What was swapped, removed or kept shapes this person's next suggestions (kinds only). */
function learn(action: 'kept' | 'swapped' | 'removed', stops: aiPlanner.Stop[]) {
  for (const x of stops) {
    const tags = aiPlanner.tasteTags(x.candidate).slice(0, 6);
    if (tags.length) void backend.aiPlanner.feedback(action, tags).catch(() => undefined);
  }
}

function Draft({ draft }: { draft: AiDraft }) {
  const toast = useToast();
  const theme = useTheme();
  const { session, profile, status } = useAuth();
  useEffect(() => {
    if (status === 'guest') void countVisit('guest_plan');
  }, [status]);
  const spent = useGuest((s) => s.spent);
  const actions = usePlanActions();
  const groups = useGroups();
  const now = useNow();
  const st = useDraft();
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<{ id: string; mode: 'about' | 'swap' } | null>(null);
  const [changing, setChanging] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [addText, setAddText] = useState('');

  const { plan, verdict } = draft;
  const today = aiPlanner.sgDateOf(new Date(now));
  const missing = aiPlanner.missingMeals(plan);
  const page = useMemo(() => draftPage(draft, today), [draft, today]);
  const group = groups.data?.find((g) => g.id === st.groupId) ?? null;
  const others = (group?.members ?? []).filter((m) => m.id !== profile?.id);
  const typed = st.others.filter((o) => o.name.trim());
  const people = [
    ...(profile
      ? [{ id: profile.id, name: profile.displayName, avatarUrl: profile.avatarUrl }]
      : []),
    ...others.map((m) => ({ id: m.id, name: m.displayName, avatarUrl: m.avatarUrl ?? null })),
    ...typed.map((o, i) => ({ id: `typed-${i}`, name: o.name.trim(), avatarUrl: null })),
  ];
  const ticks = `draft-${plan.date}`;

  // Every change is kept as it happens, so leaving this page loses nothing.
  const { keptId, steps, startTime, endTime, budget, budgetFrom } = st;
  useEffect(() => {
    if (keptId && draft.plan.stops.length)
      useKeptStore
        .getState()
        .put(keep(keptId, draft, { steps, startTime, endTime, budget, budgetFrom }, true));
  }, [draft, keptId, steps, startTime, endTime, budget, budgetFrom]);

  async function remove() {
    const ok = await confirm('Delete this plan?', 'It can’t be brought back.', {
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    router.dismissTo('/plans');
    if (keptId) useKeptStore.getState().drop(keptId);
    st.clear();
  }

  async function work(f: () => Promise<void>) {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const edit = (op: aiPlanner.EditOp) =>
    work(async () => {
      const next = await backend.aiPlanner.edit(draft, op);
      st.change(next);
      if (op.op === 'swap' || op.op === 'remove') {
        const was = plan.stops.find((x) => x.id === op.stopId);
        if (was) learn(op.op === 'swap' ? 'swapped' : 'removed', [was]);
        setSheet(null);
      }
      if (op.op === 'add') setAddText('');
    });

  /** Saves what may be saved, then opens the plan: to share it, or already confirmed. */
  async function save(how: 'share' | 'confirm') {
    if (!session) {
      const yes = await confirm(
        'Keep this plan?',
        'Guests’ plans go when this is closed. Make a free account and it comes with you, to save and share.',
        { confirmLabel: 'Sign up' },
      );
      if (yes) router.push('/sign-in');
      return;
    }
    if (how === 'confirm') {
      const ok = await confirm(
        'Confirm this plan?',
        group
          ? `It’s saved as the final plan, and ${group.name} can see it.`
          : 'It’s saved as your final plan. You can still share it.',
        { confirmLabel: 'Confirm' },
      );
      if (!ok) return;
    }
    await work(async () => {
      const out = toSavedPlan(draft, group?.id ?? null);
      const made = await actions.create(out.plan);
      await backend.aiPlanner.saveSources(made.id, out.sources).catch(() => false);
      // Swiped picks were already learned from, yes and no.
      if (!st.swipes.length) learn('kept', plan.stops);
      await moveTicks(ticks, made.id);
      if (how === 'confirm') await actions.confirm(made.id);
      router.replace({
        pathname: '/plan/[id]',
        params: { id: made.id, ...(how === 'share' ? { share: '1' } : {}) },
      });
      if (keptId) useKeptStore.getState().drop(keptId);
      st.clear();
    });
  }

  const known = plan.stops.filter((s) => s.candidate.cost);
  const least = known.reduce((n, s) => n + s.candidate.cost!.min, 0);
  const when = [
    dayMonth(plan.date),
    aiPlanner.daySpan(plan.stops),
    known.length
      ? `from $${least} each${known.length < plan.stops.length ? ', where we know the price' : ''}`
      : 'prices not known yet',
  ]
    .filter(Boolean)
    .join(' · ');

  const open = sheet ? (plan.stops.find((s) => s.id === sheet.id) ?? null) : null;
  const failed = verdict.status === 'fail' ? verdict.checks.filter((c) => !c.ok) : [];

  return (
    <Screen>
      <ScreenHeader fallback="/plan/ai" />
      <PlanPage
        title={page.title}
        when={when}
        people={people}
        friends={others.length + typed.length}
        notice={
          plan.notes.length || failed.length ? (
            <View style={styles.tight}>
              {failed.length ? (
                <Text>{`Worth fixing: ${failed.map((c) => c.detail).join(' ')}`}</Text>
              ) : null}
              {plan.notes.map((n) => (
                <Text key={n} variant="caption" tone="secondary">
                  {n}
                </Text>
              ))}
            </View>
          ) : null
        }
        map={
          <RouteMap
            small
            stops={plan.stops.map((x) => ({
              id: x.id,
              name: x.candidate.name,
              lat: x.candidate.lat,
              lng: x.candidate.lng,
            }))}
            legs={plan.legs}
            start={plan.start}
            google={aiPlanner.hasGoogleContent(plan)}
          />
        }
        stops={page.stops}
        legs={page.legs}
        start={page.start}
        home={page.home}
        onStop={(id) => setSheet({ id, mode: 'about' })}
        stopHint="Opens details, prices and why it was picked"
        missing={plan.unfilled.map((card) => (
          <Missing
            key={card.slotId}
            card={card}
            busy={busy}
            onRelax={(candidateId) => edit({ op: 'relax', slotId: card.slotId, candidateId })}
          />
        ))}
        worth={page.worth}
        bring={page.bring}
        bringKey={ticks}
        actions={
          <View style={styles.tight}>
            <View style={styles.actions}>
              <PillButton
                label="Share plan"
                size="lg"
                variant="ghost"
                iconLeft={Share2}
                onPress={() => void save('share')}
                disabled={busy || !plan.stops.length}
                style={styles.share}
              />
              <PillButton
                label="Confirm plan"
                size="lg"
                variant="signal"
                iconLeft={Check}
                onPress={() => void save('confirm')}
                disabled={busy || !plan.stops.length}
                style={styles.confirm}
              />
            </View>
            <Text variant="caption" tone="secondary">
              {!session
                ? spent
                  ? 'That’s all the live searching a guest gets today, so this uses fewer places. A free account gets more, and keeps your plan.'
                  : 'This plan goes when you close Hangoutz. Make a free account to keep it.'
                : group
                  ? `Kept under Plans, for you only, on this device. Share or confirm it and ${group.name} can see it.`
                  : 'Kept under Plans, for you only, on this device. Share or confirm it to have it everywhere.'}
            </Text>
          </View>
        }
      >
        <View style={[styles.quiet, { borderColor: theme.colors.line }]}>
          {missing.map((meal) => (
            <View key={meal} style={styles.gapRow}>
              <Text style={styles.flex}>{`No ${meal} in this day yet.`}</Text>
              <PillButton
                size="sm"
                variant="signal"
                iconLeft={Plus}
                label={busy ? 'Adding…' : `Add ${meal}`}
                onPress={() =>
                  void edit({
                    op: 'add',
                    text: meal === 'lunch' ? 'lunch at 12:30pm' : 'dinner at 6:30pm',
                  })
                }
                disabled={busy}
              />
            </View>
          ))}
          <View style={styles.wrap}>
            {st.swipes.length ? (
              <PillButton
                size="sm"
                variant="ink"
                iconLeft={ArrowLeftRight}
                label="Change my picks"
                // Back to the picks just as they were left, swipes and all.
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan/pick'))}
                disabled={busy}
              />
            ) : (
              <PillButton
                size="sm"
                variant="ghost"
                iconLeft={Pencil}
                label="Change what I asked"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan/ai'))}
                disabled={busy}
              />
            )}
            {plan.stops.length > 1 ? (
              <PillButton
                size="sm"
                variant="ghost"
                iconLeft={ListOrdered}
                label="Change the order"
                onPress={() => setOrdering(true)}
                disabled={busy}
              />
            ) : null}
            <PillButton
              size="sm"
              variant="ghost"
              iconLeft={Shuffle}
              label={changing ? 'Done' : 'Edit times and stops'}
              onPress={() => setChanging((v) => !v)}
            />
            <PillButton
              size="sm"
              variant="ghost"
              iconLeft={Trash2}
              label="Delete"
              accessibilityLabel="Delete this plan"
              onPress={() => void remove()}
              disabled={busy}
            />
            {st.undo.length ? (
              <PillButton
                size="sm"
                variant="ghost"
                iconLeft={RotateCcw}
                label="Undo"
                onPress={st.back}
                disabled={busy}
              />
            ) : null}
          </View>
          {changing ? (
            <View style={styles.gap}>
              {plan.stops.map((s) => (
                <View key={s.id} style={[styles.line, { borderColor: theme.colors.line }]}>
                  <Text variant="bodyStrong" style={styles.name}>
                    {s.candidate.name}
                  </Text>
                  <View style={styles.wrap}>
                    <PillButton
                      size="sm"
                      variant="ghost"
                      iconLeft={ArrowLeftRight}
                      label="Swap"
                      accessibilityLabel={`Swap ${s.candidate.name}`}
                      onPress={() => setSheet({ id: s.id, mode: 'swap' })}
                      disabled={busy}
                    />
                    <PillButton
                      size="sm"
                      variant="ghost"
                      iconLeft={ArrowUp}
                      label="15 min earlier"
                      accessibilityLabel={`${s.candidate.name} 15 minutes earlier`}
                      onPress={() => void edit({ op: 'shift', stopId: s.id, minutes: -15 })}
                      disabled={busy}
                    />
                    <PillButton
                      size="sm"
                      variant="ghost"
                      iconLeft={ArrowDown}
                      label="15 min later"
                      accessibilityLabel={`${s.candidate.name} 15 minutes later`}
                      onPress={() => void edit({ op: 'shift', stopId: s.id, minutes: 15 })}
                      disabled={busy}
                    />
                    <PillButton
                      size="sm"
                      variant="ghost"
                      iconLeft={Trash2}
                      label="Remove"
                      accessibilityLabel={`Remove ${s.candidate.name}`}
                      onPress={() => void edit({ op: 'remove', stopId: s.id })}
                      disabled={busy}
                    />
                  </View>
                </View>
              ))}
              <View style={styles.wrap}>
                <PillButton
                  size="sm"
                  variant="ghost"
                  label="Cheaper"
                  onPress={() => void edit({ op: 'cheaper' })}
                  disabled={busy}
                />
                <PillButton
                  size="sm"
                  variant="ghost"
                  label="Less travel"
                  onPress={() => void edit({ op: 'less_travel' })}
                  disabled={busy}
                />
                <PillButton
                  size="sm"
                  variant="ghost"
                  label="Start 30 min later"
                  onPress={() => void edit({ op: 'late', minutes: 30 })}
                  disabled={busy}
                />
              </View>
              <View style={styles.add}>
                <View style={styles.flex}>
                  <TextField
                    label="Add a stop"
                    placeholder="Dessert at Westgate at 4pm"
                    value={addText}
                    onChangeText={setAddText}
                    maxLength={200}
                  />
                </View>
                <PillButton
                  size="sm"
                  label="Add"
                  accessibilityLabel="Add this stop"
                  onPress={() => void edit({ op: 'add', text: addText.trim() })}
                  disabled={busy || addText.trim().length < 3}
                />
              </View>
            </View>
          ) : null}
        </View>
        <EveryonesWay
          plan={plan}
          others={st.others}
          onArea={(i, area) =>
            st.ask({ others: st.others.map((o, n) => (n === i ? { ...o, area } : o)) })
          }
        />
      </PlanPage>
      {ordering ? (
        <OrderSheet
          items={plan.stops.map((s, i) => ({
            id: s.id,
            name: s.candidate.name,
            ...(page.stops[i] ? { type: page.stops[i].type } : {}),
          }))}
          onClose={() => setOrdering(false)}
          onDone={(ids) => {
            setOrdering(false);
            // One go for the whole order: times and routes are worked out once.
            void edit({
              op: 'choose',
              picks: ids.map((id) => ({
                stopId: id,
                candidateId: plan.stops.find((s) => s.id === id)!.candidate.id,
              })),
            });
          }}
        />
      ) : null}
      <StopSheet
        stop={open}
        mode={sheet?.mode ?? 'about'}
        busy={busy}
        onClose={() => setSheet(null)}
        onEdit={(op) => void edit(op)}
      />
    </Screen>
  );
}

/** A stop nothing could fill: said out loud, with the closest options and how they differ. */
function Missing(props: {
  card: aiPlanner.UnfilledCard;
  busy: boolean;
  onRelax: (candidateId: string) => void;
}) {
  const theme = useTheme();
  const { card } = props;
  return (
    <View style={[styles.missing, { borderColor: theme.colors.onBackgroundMuted }]}>
      <View style={styles.head}>
        <CircleAlert size={18} color={theme.colors.onBackground} />
        <Text variant="h3" style={styles.flex}>
          {card.title}
        </Text>
      </View>
      <Text tone="secondary">{card.message}</Text>
      {card.relaxOptions.map((c) => (
        <View key={c.id} style={styles.option}>
          <PillButton
            size="sm"
            variant="ghost"
            label={`Use ${c.name}`}
            accessibilityLabel={`Use ${c.name}: ${card.differs?.[c.id] ?? 'closest option'}`}
            onPress={() => props.onRelax(c.id)}
            disabled={props.busy}
          />
          {card.differs?.[c.id] ? (
            <Text variant="caption" tone="secondary">
              {card.differs[c.id]}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  tight: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  share: { flexGrow: 1, flexBasis: 140 },
  confirm: { flexGrow: 2, flexBasis: 160 },
  quiet: { borderTopWidth: 1, paddingTop: space.lg, gap: space.md },
  gapRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  line: { borderTopWidth: 1, paddingTop: space.sm, gap: space.xs },
  name: { flexShrink: 1 },
  add: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  option: { gap: 2, alignItems: 'flex-start' },
  missing: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.card,
    padding: space.md,
    gap: space.sm,
  },
});
