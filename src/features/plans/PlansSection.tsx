import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  ArrowRight,
  Avatar,
  CalendarDays,
  ChevronRight,
  Clock,
  EmptyState,
  LoadingCards,
  PillButton,
  PlaceImage,
  Plus,
  QueryView,
  Text,
  WandSparkles,
  Zap,
} from '@/components';
import { activityScore } from '@kaki/shared';
import { useAuth } from '@/features/auth/AuthProvider';
import { JoinCard } from '@/features/auth/JoinCard';
import { SharedInspo } from '@/features/give/SharedInspo';
import { Unfinished } from '@/features/planpage/Unfinished';
import { PlanStories } from './ask/PlanStories';
import { PHASE_LABEL, planDashboard, planPhase, type PlanPhase } from './lifecycle';
import { PLAN_IDEAS, type PlanIdea } from './inspo';
import type { Place, PlanListItem } from '@/lib/backend';
import { candidatesFromApp } from '@/lib/backend/plannerCandidates';
import { usePlaces, usePlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { palette, radius, space, useTheme } from '@/theme';

/**
 * Plans (founder request 2026-12-18). Only plans you are in. A plan someone else made is still
 * your plan, just "Hosted by" them. Two tabs: Current plans and Plan inspo; past plans sit
 * behind one button at the bottom. `current` is the short version for Home.
 */
export function PlansSection({
  scope = 'all',
  first = 'current',
}: {
  scope?: 'all' | 'current';
  first?: 'current' | 'inspo';
}) {
  const plans = usePlans();
  const now = useNow();
  const guest = useAuth().status === 'guest';
  const [tab, setTab] = useState<'current' | 'inspo'>(first);

  if (scope === 'current') {
    return (
      <View style={styles.stack}>
        <View style={styles.headRow}>
          <Text variant="h2" accessibilityRole="header" style={styles.grow}>
            Plans coming up
          </Text>
          <PillButton
            label="All plans"
            size="sm"
            variant="ghost"
            iconRight={ArrowRight}
            onPress={() => router.push('/plans')}
          />
        </View>
        <QueryView query={plans} loading={<LoadingCards count={2} />}>
          {(list) => {
            const live = currentOf(list, now);
            return live.length ? (
              <PlanGrid plans={live.slice(0, 4)} now={now} />
            ) : (
              <Text tone="secondary">Nothing planned yet. Start one above.</Text>
            );
          }}
        </QueryView>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.headRow}>
        <Text variant="h1" accessibilityRole="header" style={styles.grow}>
          Plans
        </Text>
        <PillButton
          label="New plan"
          variant="signal"
          size="sm"
          iconLeft={Plus}
          onPress={() => router.push(guest ? '/plan/ai' : '/plan/new')}
        />
      </View>
      <Tabs value={tab} onChange={setTab} />
      {tab === 'current' && guest ? (
        <>
          <Unfinished />
          <JoinCard
            title="Keep your plans"
            body="What you plan as a guest goes when you close this. With an account it stays, and friends can join in."
          />
        </>
      ) : tab === 'current' ? (
        <>
          <Unfinished />
          <PlanStories />
          <QueryView query={plans} loading={<LoadingCards count={3} />}>
            {(list) => {
              const live = currentOf(list, now);
              const past = planDashboard(list, now);
              const pastCount = past.past.length + past.archived.length;
              return (
                <View style={styles.stack}>
                  {live.length ? (
                    <PlanGrid plans={live} now={now} />
                  ) : (
                    <EmptyState
                      headline="Nothing planned {arrow} yet"
                      body="Start a plan, or pick one from Plan inspo."
                      actionLabel="Start a plan"
                      actionIcon={Zap}
                      onAction={() => router.push('/plan/new')}
                    />
                  )}
                  <AiTextCard />
                  <PastButton count={pastCount} />
                </View>
              );
            }}
          </QueryView>
        </>
      ) : (
        <Inspo />
      )}
    </View>
  );
}

/** Plans still to happen, waiting-on-you first. */
function currentOf(list: PlanListItem[], now: number): PlanListItem[] {
  const d = planDashboard(list, now);
  return [...d.invitations, ...d.decide, ...d.upcoming];
}

function Tabs({
  value,
  onChange,
}: {
  value: 'current' | 'inspo';
  onChange: (v: 'current' | 'inspo') => void;
}) {
  const theme = useTheme();
  const tabs = [
    { v: 'current' as const, label: 'Current plans' },
    { v: 'inspo' as const, label: 'Plan inspo' },
  ];
  return (
    <View style={[styles.tabs, { borderColor: theme.colors.line }]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.v === value;
        return (
          <Pressable
            key={t.v}
            onPress={() => onChange(t.v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            style={[styles.tab, on && { borderBottomColor: palette.signal }]}
          >
            <Text variant="h3" tone={on ? 'primary' : 'secondary'}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "Let's plan your day" (planner v1): type the day you want in your own words. */
function AiTextCard() {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/plan/ai')}
      accessibilityRole="button"
      accessibilityLabel="Let’s plan your day. Describe your day in your own words."
      style={({ pressed }) => [
        styles.ai,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.aiIcon}>
        <WandSparkles size={22} color={palette.white} />
      </View>
      <View style={styles.grow}>
        <Text variant="h3">Let’s plan your day</Text>
        <Text variant="caption" tone="secondary">
          Say what you want, however unusual. We search Google Maps and give you real choices for
          each stop.
        </Text>
      </View>
      <ArrowRight size={20} color={theme.colors.onBackground} />
    </Pressable>
  );
}

function PastButton({ count }: { count: number }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push('/plans/past')}
      accessibilityRole="button"
      accessibilityLabel={`Past plans, ${count}`}
      style={({ pressed }) => [
        styles.past,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        pressed && styles.pressed,
      ]}
    >
      <Clock size={18} color={theme.colors.onBackground} />
      <Text variant="body" style={styles.grow}>
        {`Past plans${count ? ` · ${count}` : ''}`}
      </Text>
      <ChevronRight size={18} color={theme.colors.onBackground} />
    </Pressable>
  );
}

const PILL: Partial<Record<PlanPhase, string>> = {
  confirmed: palette.success,
  open: palette.blushDeep,
  tentative: palette.blushDeep,
  needs_decision: palette.signalDeep,
};

function dateBadge(iso: string | null): string {
  if (!iso) return 'Date TBC';
  const d = new Date(Date.parse(iso) + 8 * 3600_000);
  const day = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getUTCDay()];
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][
    d.getUTCMonth()
  ];
  return `${day}, ${d.getUTCDate()} ${mon}`;
}

export function PlanGrid({ plans, now }: { plans: PlanListItem[]; now: number }) {
  const places = usePlaces();
  const byId = useMemo(() => new Map((places.data ?? []).map((p) => [p.id, p])), [places.data]);
  return (
    <View style={styles.grid}>
      {plans.map((p) => (
        <PlanTile
          key={p.id}
          plan={p}
          phase={planPhase(p, now)}
          cover={p.coverPlaceId ? byId.get(p.coverPlaceId) : undefined}
        />
      ))}
    </View>
  );
}

function PlanTile({
  plan,
  phase,
  cover,
}: {
  plan: PlanListItem;
  phase: PlanPhase;
  cover: Place | undefined;
}) {
  const theme = useTheme();
  const going = plan.yesCount;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
      accessibilityRole="link"
      accessibilityLabel={`${plan.title}, ${PHASE_LABEL[phase]}${plan.host ? `, hosted by ${plan.host.displayName}` : ''}. Open plan`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cover}>
        {cover ? (
          <PlaceImage place={cover} style={StyleSheet.absoluteFill} showLabel={false} />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.blank]}>
            <CalendarDays size={28} color={palette.muted} />
          </View>
        )}
        <View style={styles.badge}>
          <Text variant="caption" tone="white" style={styles.bold}>
            {dateBadge(plan.startsAt)}
          </Text>
        </View>
      </View>
      <View style={styles.tileBody}>
        <Text variant="h3" numberOfLines={1}>
          {plan.title}
        </Text>
        {plan.host ? (
          <View style={styles.hostRow}>
            <Avatar
              name={plan.host.displayName}
              url={plan.host.avatarUrl}
              seed={plan.host.id}
              size={18}
            />
            <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.grow}>
              {`Hosted by ${plan.host.displayName}`}
            </Text>
          </View>
        ) : null}
        <View style={styles.hostRow}>
          <Text variant="caption" tone="secondary" style={styles.grow}>
            {`${going} going`}
          </Text>
          <View style={[styles.pill, { backgroundColor: PILL[phase] ?? palette.blushDeep }]}>
            <Text variant="caption" tone={phase === 'needs_decision' ? 'white' : 'ink'}>
              {PHASE_LABEL[phase]}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function Inspo() {
  const places = usePlaces();
  const covers = useMemo(() => {
    const list = (places.data ?? []).filter((p) => p.photoUrl);
    const cands = candidatesFromApp(list, [], new Set(), new Map());
    const byId = new Map(list.map((p) => [p.id, p]));
    const used = new Set<string>();
    return new Map(
      PLAN_IDEAS.map((idea) => {
        const what = idea.activities[0]!.what;
        const best = cands
          .map((c) => ({ c, s: activityScore(c, what) }))
          .filter((x) => x.s > 0 && !used.has(x.c.id))
          .sort(
            (a, b) =>
              b.s - a.s ||
              Number(byId.get(a.c.id)?.photoRepresentative) -
                Number(byId.get(b.c.id)?.photoRepresentative) ||
              a.c.name.localeCompare(b.c.name),
          )[0];
        if (best) used.add(best.c.id);
        return [idea.id, best ? byId.get(best.c.id) : undefined] as const;
      }),
    );
  }, [places.data]);
  return (
    <View style={styles.stack}>
      <SharedInspo />
      <Text variant="h2" accessibilityRole="header">
        Ideas from Hangoutz
      </Text>
      <Text tone="secondary">
        Everyday plans we wrote to start from. Pick one and we fill in real places for it.
      </Text>
      <View style={styles.grid}>
        {PLAN_IDEAS.map((idea) => (
          <IdeaTile key={idea.id} idea={idea} cover={covers.get(idea.id)} />
        ))}
      </View>
    </View>
  );
}

function IdeaTile({ idea, cover }: { idea: PlanIdea; cover: Place | undefined }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/plan/ai', params: { idea: idea.id } })}
      accessibilityRole="button"
      accessibilityHint="Makes this plan"
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cover}>
        {cover ? (
          <PlaceImage place={cover} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.blank]}>
            <WandSparkles size={28} color={palette.muted} />
          </View>
        )}
      </View>
      <View style={styles.tileBody}>
        <Text variant="h3" numberOfLines={1}>
          {idea.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={2}>
          {idea.blurb}
        </Text>
        {cover ? (
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {`Photo: ${cover.name}`}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  grow: { flex: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { opacity: 0.88 },
  tabs: { flexDirection: 'row', gap: space.lg, borderBottomWidth: 1 },
  tab: {
    paddingVertical: space.xs,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    minHeight: 44,
    justifyContent: 'center',
  },
  ai: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  aiIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  past: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    minHeight: 52,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexGrow: 1,
    flexBasis: 160,
    maxWidth: 360,
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cover: { height: 120, backgroundColor: palette.blushDeep },
  blank: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: palette.signal,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  bold: { fontWeight: '700' },
  tileBody: { padding: space.sm, gap: 4 },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
