import { isWeekend, type ResponseValue } from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Archive,
  Ban,
  CalendarPlus,
  Check,
  Clock,
  Repeat,
  RotateCcw,
  Card,
  CircleCheck,
  Copy,
  Pencil,
  EmptyState,
  ErrorState,
  LoadingCards,
  MessageCircle,
  Navigation,
  Overline,
  PillButton,
  Screen,
  ScreenHeader,
  Share2,
  Text,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { WithTabs } from '@/features/nav/WithTabs';
import { useAuth } from '@/features/auth/AuthProvider';
import { GiveCard } from '@/features/give/GiveCard';
import { AfterVisit } from '@/features/planpage/AfterVisit';
import { SavedPlanPage } from '@/features/planpage/SavedPlanPage';
import { InOrOut } from '@/features/plans/InOrOut';
import { PlanRoles } from '@/features/plans/PlanRoles';
import { savedHangoutPeople, savedHangoutStops, sgDay } from '@/features/plans/savedHangout';
import { RateIt } from '@/features/places/Ratings';
import { ShareSheet } from '@/features/social/ShareSheet';
import { detailPhase, isLive, PHASE_EXPLAINER, PHASE_LABEL } from '@/features/plans/lifecycle';
import { PlanChart } from '@/features/plans/PlanChart';
import { planWhen } from '@/features/plans/time';
import { Timeline } from '@/features/plans/Timeline';
import { WhosIn } from '@/features/plans/WhosIn';
import type { PlaceRef, PlanDetail } from '@/lib/backend';
import { addToCalendar, CALENDAR_SAVED_MESSAGE } from '@/lib/calendar';
import { confirm } from '@/lib/confirm';
import {
  useChatActions,
  useFriends,
  useListings,
  usePlan,
  usePlanActions,
  usePlaces,
} from '@/lib/queries';
import { copyLink, openInMaps, planLink, planShareText } from '@/lib/share';
import { useNow } from '@/lib/useNow';
import { space } from '@/theme';

export default function PlanScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const plan = usePlan(id);
  return (
    <WithTabs>
      <Screen>
        {plan.isPending ? (
          <>
            <ScreenHeader fallback="/community" />
            <LoadingCards count={3} />
          </>
        ) : plan.error ? (
          <>
            <ScreenHeader fallback="/community" />
            <ErrorState error={plan.error} onRetry={() => void plan.refetch()} />
          </>
        ) : !plan.data ? (
          <>
            <ScreenHeader fallback="/community" />
            <EmptyState
              headline="Plan {arrow} not found"
              body="It may have been cancelled, or you are not invited."
            />
          </>
        ) : (
          <PlanBody plan={plan.data} />
        )}
      </Screen>
    </WithTabs>
  );
}

function PlanBody({ plan }: { plan: PlanDetail }) {
  const toast = useToast();
  const { profile } = useAuth();
  const actions = usePlanActions();
  const places = usePlaces();
  const chats = useChatActions();
  const friends = useFriends();
  const listings = useListings();
  const now = useNow();
  const hangoutStops = useMemo(
    () => savedHangoutStops(plan, places.data, listings.data),
    [plan, places.data, listings.data],
  );
  const hangoutPeople = useMemo(() => savedHangoutPeople(plan), [plan]);
  const [answering, setAnswering] = useState<ResponseValue | null>(null);
  // Opened straight after "Save and share" in the plan wizard (?share=1).
  const { share: shareParam } = useLocalSearchParams<{ share?: string }>();
  const [sharing, setSharing] = useState(shareParam === '1');

  const voting = plan.status === 'voting';
  const confirmed = plan.status === 'locked';
  const first = plan.stops[0] ?? null;
  const phase = detailPhase(plan, now);
  const live = isLive(phase);
  // Nobody to suggest it to yet: "Edit plan" is the way to change your own.
  const hostAlone = plan.isCreator && plan.members.length <= 1;
  const deciding = plan.kind === 'decide' && plan.choices.length > 0;
  const [busyChoice, setBusyChoice] = useState<string | null>(null);

  async function run(label: string, f: () => Promise<unknown>) {
    try {
      await f();
      if (label) toast(label);
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  async function voteChoice(choiceId: string, on: boolean) {
    setBusyChoice(choiceId);
    await run('', () => actions.voteChoice(plan.id, choiceId, on));
    setBusyChoice(null);
  }

  async function pickChoice(choiceId: string, label: string) {
    const ok = await confirm(
      `Go with ${label}?`,
      'It becomes the plan and the plan is confirmed.',
      {
        confirmLabel: 'Decide',
      },
    );
    if (ok)
      await run('Decided. Everyone sees the final plan.', () =>
        actions.pickChoice(plan.id, choiceId),
      );
  }

  function planAgain() {
    router.push({ pathname: '/plan/new', params: { from: plan.id } });
  }

  async function respond(value: ResponseValue) {
    setAnswering(value);
    try {
      await actions.respond(plan.id, value);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setAnswering(null);
    }
  }

  async function confirmPlan() {
    const ok = await confirm(
      'Confirm this plan?',
      'Answers and suggestions close, and everyone sees the final plan.',
      { confirmLabel: 'Confirm' },
    );
    if (!ok) return;
    try {
      await actions.confirm(plan.id);
      toast('Confirmed. See you there.');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  async function cancel() {
    const ok = await confirm('Cancel this plan?', 'The link stops taking answers.', {
      confirmLabel: 'Cancel plan',
      destructive: true,
    });
    if (!ok) return;
    actions.cancel(plan.id).catch((e: unknown) => toast(errorMessage(e)));
  }

  // The plan's chat: its organiser and the friends who said yes (a group's plan uses the group's).
  const canChat =
    plan.status !== 'cancelled' &&
    (plan.isCreator ||
      !!plan.groupName ||
      (plan.myResponse === 'yes' && !!friends.data?.friends.some((f) => f.id === plan.creatorId)));

  async function openChat() {
    try {
      const id = await chats.openPlan(plan.id);
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  function calendar() {
    if (!first?.startsAt) return;
    addToCalendar({
      title: plan.title,
      start: new Date(first.startsAt),
      location: [first.location.name.replace(/^SAMPLE · /, ''), first.location.address]
        .filter(Boolean)
        .join(', '),
    })
      .then((r) => r === 'saved' && toast(CALENDAR_SAVED_MESSAGE))
      .catch((e: unknown) => toast(errorMessage(e)));
  }

  const choices = () => (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {voting ? 'What are you up for?' : 'The options'}
      </Text>
      <Text variant="caption" tone="secondary">
        {voting
          ? plan.isCreator
            ? 'Pick as many as you like. When it’s clear, choose one to confirm the plan.'
            : 'Pick as many as you like. The organiser chooses one.'
          : 'The organiser chose one; it’s the plan below.'}
      </Text>
      {[...plan.choices]
        .sort((a, b) => b.votes - a.votes || a.position - b.position)
        .map((c) => (
          <View key={c.id} style={styles.choice}>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{c.label}</Text>
              <Text variant="caption" tone="secondary">
                {c.votes ? `Up for it: ${c.voterNames.join(', ')}` : 'Nobody yet'}
              </Text>
            </View>
            {voting ? (
              <PillButton
                label="I’m up for it"
                size="sm"
                variant={c.mine ? 'signal' : 'ghost'}
                iconLeft={c.mine ? Check : undefined}
                loading={busyChoice === c.id}
                selected={c.mine}
                accessibilityLabel={`I’m up for it: ${c.label}`}
                onPress={() => void voteChoice(c.id, !c.mine)}
              />
            ) : null}
            {voting && plan.isCreator ? (
              <PillButton
                label="Choose"
                size="sm"
                variant="ink"
                accessibilityLabel={`Choose ${c.label}`}
                onPress={() => void pickChoice(c.id, c.label)}
              />
            ) : null}
          </View>
        ))}
    </Card>
  );

  const today = sgDay(new Date(now).toISOString());
  const day = sgDay(first?.startsAt ?? plan.startsAt ?? plan.createdAt);
  const past = day < today && plan.status !== 'cancelled';
  // The choices come first while the group is still picking; after that the plan is the page.
  const showPlan = hangoutStops.length > 0 && !(deciding && voting);
  const canConfirm = plan.isCreator && live && voting && !deciding;
  const inPlan = !!profile && plan.members.some((m) => m.id === profile.id);

  const status = (
    <View style={styles.tight}>
      <Overline
        parts={[
          PHASE_LABEL[phase],
          plan.kind === 'spontaneous'
            ? 'Spontaneous'
            : plan.kind === 'decide'
              ? 'Group decision'
              : null,
          plan.isCreator ? 'Hosted by you' : `Hosted by ${plan.creatorName}`,
          plan.groupName,
        ].filter((x): x is string => !!x)}
      />
      <Text variant="caption" tone="secondary">
        {PHASE_EXPLAINER[phase]}
      </Text>
    </View>
  );

  // On your own there is nobody to tell whether you are in.
  const answer =
    live && !(hostAlone && plan.responses.length <= (plan.myResponse ? 1 : 0)) ? (
      <Card variant="paper">
        <InOrOut
          value={plan.myResponse}
          responses={plan.responses}
          onChange={(v) => void respond(v)}
          busy={answering}
        />
      </Card>
    ) : null;

  const visited = hangoutStops.flatMap((s): { name: string; place: PlaceRef }[] => {
    if (s.placeId) return [{ name: s.name, place: { placeId: s.placeId } }];
    return s.googlePlaceId ? [{ name: s.name, place: { googlePlaceId: s.googlePlaceId } }] : [];
  });

  const actionRow = (
    <View style={styles.gap}>
      {!plan.isCreator ? answer : null}
      {plan.status !== 'cancelled' ? (
        <View style={styles.actions}>
          <PillButton
            label="Share plan"
            size="lg"
            variant="ghost"
            iconLeft={Share2}
            onPress={() => setSharing(true)}
            style={styles.share}
          />
          {canChat ? (
            <PillButton
              label="Chat"
              size="lg"
              variant="ghost"
              iconLeft={MessageCircle}
              onPress={() => void openChat()}
              style={styles.share}
            />
          ) : null}
          {canConfirm ? (
            <PillButton
              label="Confirm plan"
              size="lg"
              variant="signal"
              iconLeft={CircleCheck}
              onPress={() => void confirmPlan()}
              style={styles.confirm}
            />
          ) : confirmed && live && first?.startsAt ? (
            <PillButton
              label="Add to calendar"
              size="lg"
              variant="signal"
              iconLeft={CalendarPlus}
              onPress={calendar}
              style={styles.confirm}
            />
          ) : null}
        </View>
      ) : null}
      <ShareSheet
        thing={
          sharing && plan.status !== 'cancelled'
            ? {
                title: plan.title,
                text: planShareText(plan.title),
                url: planLink(plan.shareCode),
                planId: plan.id,
                note: 'Anyone with the link can open this plan and answer, so send it only to people you would invite.',
              }
            : null
        }
        onClose={() => setSharing(false)}
      />
      {past && inPlan && visited.length ? (
        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3" accessibilityRole="header">
            How was it?
          </Text>
          {visited.map((v, i) => (
            <View key={i} style={styles.gap}>
              <RateIt name={v.name} place={v.place} />
              <AfterVisit name={v.name} place={v.place} weekend={isWeekend(day)} />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );

  const rest = (
    <>
      {plan.isCreator && plan.status !== 'cancelled' && (confirmed || past) ? (
        <GiveCard planId={plan.id} />
      ) : null}
      {plan.isCreator ? answer : null}

      {live ? (
        <PlanChart
          plan={{
            ...plan,
            yesTimes: plan.responses.filter((r) => r.value === 'yes').map((r) => r.at),
          }}
          now={now}
        />
      ) : null}

      <WhosIn plan={plan} />

      {plan.status !== 'cancelled' ? <PlanRoles plan={plan} /> : null}

      {live && !confirmed && !hostAlone ? (
        <>
          <Text variant="h3" accessibilityRole="header">
            Suggest a change
          </Text>
          <Timeline
            plan={plan}
            now={now}
            places={places.data}
            onSuggest={(d) => actions.suggest(plan.id, d)}
            onVote={(sid, agree) => actions.voteSuggestion(plan.id, sid, agree)}
          />
        </>
      ) : null}

      <View style={styles.wrap}>
        {plan.collab.canEdit && plan.collab.version !== null ? (
          <PillButton
            label="Edit plan"
            size="sm"
            variant="ink"
            iconLeft={Pencil}
            onPress={() => router.push({ pathname: '/plan/edit', params: { id: plan.id } })}
          />
        ) : null}
        {plan.isCreator && phase === 'needs_decision' ? (
          <>
            <PillButton
              label="2 more days"
              size="sm"
              variant="ghost"
              iconLeft={Clock}
              onPress={() =>
                void run('Deadline moved', () =>
                  actions.setDeadline(plan.id, new Date(now + 2 * 86_400_000).toISOString()),
                )
              }
            />
            <PillButton
              label="No deadline"
              size="sm"
              variant="ghost"
              onPress={() => void run('Deadline cleared', () => actions.setDeadline(plan.id, null))}
            />
          </>
        ) : null}
        {live && first?.location.lat != null && first.location.lng != null ? (
          <PillButton
            label="Open in Maps"
            size="sm"
            variant="ghost"
            iconLeft={Navigation}
            onPress={() =>
              openInMaps(first.location.name, first.location.lat!, first.location.lng!)
            }
          />
        ) : null}
        {plan.isCreator && live ? (
          <PillButton
            label="Copy link"
            size="sm"
            variant="ghost"
            iconLeft={Copy}
            onPress={() => void copyLink(planLink(plan.shareCode)).then(() => toast('Link copied'))}
          />
        ) : null}
        {!live || plan.isCreator ? (
          <PillButton
            label={live ? 'Plan a copy' : 'Plan it again'}
            size="sm"
            variant="ghost"
            iconLeft={Repeat}
            onPress={planAgain}
          />
        ) : null}
        {plan.isCreator && phase === 'archived' ? (
          <PillButton
            label="Bring back"
            size="sm"
            variant="ghost"
            iconLeft={RotateCcw}
            onPress={() => void run('Back in your plans', () => actions.archive(plan.id, false))}
          />
        ) : null}
        {plan.isCreator && (live || phase === 'lapsed') ? (
          <PillButton
            label="Archive"
            size="sm"
            variant="ghost"
            iconLeft={Archive}
            onPress={() => void run('Archived', () => actions.archive(plan.id, true))}
          />
        ) : null}
        {plan.isCreator && live ? (
          <PillButton
            label="Cancel plan"
            size="sm"
            variant="ghost"
            iconLeft={Ban}
            onPress={cancel}
          />
        ) : null}
        {!plan.isCreator ? (
          <PillButton
            label="Back to plans"
            size="sm"
            variant="ghost"
            onPress={() => router.replace('/plans')}
          />
        ) : null}
      </View>
    </>
  );

  if (!showPlan)
    return (
      <View style={styles.stack}>
        <ScreenHeader
          title={plan.title}
          overline={['Plan', ...planWhen(plan.startsAt)]}
          fallback="/plans"
        />
        {status}
        {deciding ? choices() : null}
        {actionRow}
        {rest}
      </View>
    );

  return (
    <View style={styles.stack}>
      <ScreenHeader fallback="/plans" />
      <SavedPlanPage
        planId={plan.id}
        title={plan.title}
        date={day}
        today={today}
        stops={hangoutStops}
        people={hangoutPeople}
        viewerIn={inPlan}
        notice={status}
        onOpenStop={(st) => {
          if (st.kind === 'event')
            router.push({ pathname: '/listing/[id]', params: { id: st.id } });
          else if (places.data?.some((p) => p.id === st.id))
            router.push({ pathname: '/place/[id]', params: { id: st.id } });
          else if (st.lat != null && st.lng != null) openInMaps(st.name, st.lat, st.lng);
        }}
        actions={actionRow}
      >
        {deciding ? choices() : null}
        {rest}
      </SavedPlanPage>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  gap: { gap: space.sm },
  tight: { gap: space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  share: { flexGrow: 1, flexBasis: 140 },
  confirm: { flexGrow: 2, flexBasis: 160 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
});
