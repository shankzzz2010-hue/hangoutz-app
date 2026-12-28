import { useQueries } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Check, PillButton, Plus, Text, errorMessage, useToast } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireSignIn } from '@/features/auth/useRequireSignIn';
import { editableStops } from '@/features/plans/editStops';
import { planDashboard } from '@/features/plans/lifecycle';
import { formatDay } from '@/features/plans/time';
import {
  backend,
  MAX_DRAFT_ITEMS,
  type DraftItem,
  type PlanDraft,
  type PlanListItem,
} from '@/lib/backend';
import {
  keys,
  useDraftActions,
  useDrafts,
  useListings,
  usePlaces,
  usePlanActions,
  usePlans,
} from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme';

import { asStop, findItem, nameOf } from './around';

const has = (d: PlanDraft, i: DraftItem) => d.items.some((x) => x.kind === i.kind && x.id === i.id);

/** "Add to plan" on any card: a new draft, a draft you have, or a plan you can edit. */
export function AddToPlanSheet({ item, onClose }: { item: DraftItem | null; onClose: () => void }) {
  return (
    <BottomSheet visible={!!item} onClose={onClose} title="Add to plan">
      {item ? <Choices item={item} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Choices({ item, onClose }: { item: DraftItem; onClose: () => void }) {
  const toast = useToast();
  const now = useNow();
  const places = usePlaces();
  const listings = useListings();
  const drafts = useDrafts();
  const plans = usePlans();
  const actions = useDraftActions();
  const planActions = usePlanActions();
  const [busy, setBusy] = useState(false);
  const found = findItem(item, places.data, listings.data);
  const name = nameOf(found) ?? 'This';
  const board = plans.data ? planDashboard(plans.data, now) : null;
  const open = useEditablePlans(board ? [...board.decide, ...board.upcoming].slice(0, 12) : []);
  const full = (drafts.data?.length ?? 0) >= 20;

  async function run(what: () => Promise<unknown>, done: string, to?: () => void) {
    setBusy(true);
    try {
      await what();
      onClose();
      toast(done, to ? { action: { label: 'Open', onPress: to } } : undefined);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const openDrafts = () => router.push('/plans/drafts');

  async function intoPlan(id: string) {
    const plan = await backend.plans.get(id);
    if (!plan?.collab.canEdit || plan.collab.version === null)
      throw new Error('Only the organiser and people they let edit can change this plan.');
    const before = editableStops(plan);
    const stop = asStop(found, before);
    if (!stop) throw new Error('That is not there any more.');
    await planActions.saveItinerary(id, plan.collab.version, [...before, stop]);
  }

  return (
    <View style={styles.stack}>
      <Text tone="secondary">{name}</Text>
      <PillButton
        label="New draft"
        iconLeft={Plus}
        variant="signal"
        disabled={busy || full}
        onPress={() =>
          void run(
            () => actions.create(item),
            'Added to a new draft. Only you can see it',
            openDrafts,
          )
        }
      />
      {full ? (
        <Text variant="caption" tone="secondary">
          You have 20 drafts, the most there can be. Delete one to start another.
        </Text>
      ) : null}
      {drafts.data?.length ? (
        <View style={styles.group}>
          <Text variant="overline" tone="secondary">
            Your drafts
          </Text>
          {drafts.data.map((d) => {
            const names = d.items.flatMap(
              (i) => nameOf(findItem(i, places.data, listings.data)) ?? [],
            );
            const inIt = has(d, item);
            return (
              <PillButton
                key={d.id}
                label={names.join(', ') || 'Empty draft'}
                iconLeft={inIt ? Check : undefined}
                accessibilityHint={inIt ? 'Already in this draft' : undefined}
                variant="ghost"
                disabled={busy || inIt || d.items.length >= MAX_DRAFT_ITEMS}
                onPress={() =>
                  void run(() => actions.set(d.id, item, true), 'Added to your draft', openDrafts)
                }
              />
            );
          })}
        </View>
      ) : null}
      {open.length ? (
        <View style={styles.group}>
          <Text variant="overline" tone="secondary">
            Plans coming up
          </Text>
          {open.slice(0, 6).map((p) => (
            <PillButton
              key={p.id}
              label={p.startsAt ? `${p.title} · ${formatDay(new Date(p.startsAt))}` : p.title}
              variant="ghost"
              disabled={busy}
              onPress={() =>
                void run(
                  () => intoPlan(p.id),
                  `Added to ${p.title}, as the last stop`,
                  () => router.push({ pathname: '/plan/[id]', params: { id: p.id } }),
                )
              }
            />
          ))}
          <Text variant="caption" tone="secondary">
            Everyone in a plan sees what you add to it. Drafts stay yours.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Only plans this person may change: the plan itself says so, as the database will. */
function useEditablePlans(plans: readonly PlanListItem[]) {
  const details = useQueries({
    queries: plans.map((p) => ({
      queryKey: keys.plan(p.id),
      queryFn: () => backend.plans.get(p.id),
    })),
  });
  return plans.filter((_, i) => {
    const c = details[i]?.data?.collab;
    return !!c?.canEdit && c.version !== null;
  });
}

/** The sheet and the way to open it, for any screen with cards on it. */
export function useAddToPlan() {
  const { guard } = useRequireSignIn();
  const { status } = useAuth();
  const [item, setItem] = useState<DraftItem | null>(null);
  return {
    // A guest has no saved plans to add to: the planner starts one round this place.
    add: (i: DraftItem, name?: string) =>
      status === 'guest' && name
        ? router.push({ pathname: '/plan/ai', params: { idea: name } })
        : guard('make plans', () => setItem(i))(),
    sheet: <AddToPlanSheet item={item} onClose={() => setItem(null)} />,
  };
}

const styles = StyleSheet.create({
  stack: { gap: space.md, paddingBottom: space.md },
  group: { gap: space.xs },
});
