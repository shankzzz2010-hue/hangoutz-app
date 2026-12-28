import { aiPlanner } from '@kaki/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { ArrowRight, PillButton, PressableScale, Text, Trash2, useToast } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { confirm } from '@/lib/confirm';
import { radius, space, useTheme } from '@/theme';

import { useDraft } from './draftStore';
import { asSharedDay, GUEST_KEY, useKeptStore, type KeptPlan } from './kept';
import { dayMonth } from './PlanPage';
import { useMakePlan } from './useMakePlan';

/** This account's unfinished plans, newest first. */
function useKept(): KeptPlan[] {
  const { session } = useAuth();
  const load = useKeptStore((s) => s.load);
  const key = `hangoutz.unfinished.v1.${session?.userId ?? 'guest'}`;
  useEffect(() => void load(key), [load, key]);
  return useKeptStore((s) => (s.key === key ? s.list : NONE));
}
const NONE: KeptPlan[] = [];

/** Plans made but not shared or confirmed yet, to carry on with (ADR-078). */
export function Unfinished({ limit }: { limit?: number }) {
  const kept = useKept();
  const drop = useKeptStore((s) => s.drop);
  const key = useKeptStore((s) => s.key);
  const theme = useTheme();
  const toast = useToast();
  const { busy, make } = useMakePlan();
  const list = limit ? kept.slice(0, limit) : kept;
  if (!list.length) return null;

  const open = (k: KeptPlan) => {
    const draft = useDraft.getState();
    // Still here from a moment ago: exactly as it was left, likes and all.
    if (draft.resume(k.id)) {
      router.push(k.stops.length ? '/plan/draft' : '/plan/pick');
      return;
    }
    draft.ask({
      steps: k.steps.length ? k.steps : [{ what: '', where: '' }],
      date: k.date,
      startTime: k.startTime,
      endTime: k.endTime,
      budget: k.budget,
    });
    if (k.stops.length)
      void make({ shared: asSharedDay(k), date: k.date, keptId: k.id, begins: k.begins });
    else {
      // Nothing was picked yet, so it is asked again: the rows are as they were typed.
      void make({ date: k.date, keptId: k.id }).then((ok) => {
        const day = ok ? useDraft.getState().versions[0] : null;
        if (!day || !k.likes) return;
        useDraft.getState().swipe(
          day.plan.stops.flatMap((s, i) => {
            const here = new Set(aiPlanner.cardsOf(s).map((c) => c.id));
            return (k.likes![i] ?? [])
              .filter((id) => here.has(id))
              .map((candidateId) => ({ stopId: s.id, candidateId, yes: true }));
          }),
        );
      });
      toast('Finding your places again…');
    }
  };

  return (
    <View style={styles.wrap}>
      <Text variant="overline" tone="secondary">
        {limit ? 'Carry on with' : 'Not finished yet'}
      </Text>
      {list.map((k) => {
        const what = k.stops.length
          ? k.stops.map((s) => s.label)
          : k.steps.map((s) => s.what).filter(Boolean);
        return (
          <View
            key={k.id}
            style={[
              styles.card,
              { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
            ]}
          >
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Open ${k.title}, ${dayMonth(k.date)}`}
              onPress={() => open(k)}
              disabled={busy}
              style={styles.flex}
            >
              <Text variant="bodyStrong">{k.title}</Text>
              <Text variant="caption" tone="secondary" numberOfLines={2}>
                {`${dayMonth(k.date)} · ${what.join(', ')}`}
              </Text>
            </PressableScale>
            <PillButton
              size="sm"
              variant="ink"
              iconRight={ArrowRight}
              label={busy ? 'Opening…' : 'Open'}
              accessibilityLabel={`Carry on with ${k.title}`}
              onPress={() => open(k)}
              disabled={busy}
            />
            {limit ? null : (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`Delete ${k.title}`}
                style={styles.x}
                onPress={() =>
                  void confirm('Delete this plan?', 'It can’t be brought back.', {
                    confirmLabel: 'Delete',
                    destructive: true,
                  }).then((yes) => {
                    if (!yes) return;
                    if (useDraft.getState().keptId === k.id) useDraft.getState().clear();
                    drop(k.id);
                  })
                }
              >
                <Trash2 size={18} color={theme.colors.onBackgroundMuted} />
              </PressableScale>
            )}
          </View>
        );
      })}
      {limit ? null : (
        <Text variant="caption" tone="secondary">
          {key === GUEST_KEY
            ? 'These go when you close Hangoutz. Make a free account to keep them.'
            : 'Only you see these, on this device. Share or confirm one to make it a real plan.'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
  },
  x: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
