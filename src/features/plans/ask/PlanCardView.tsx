import { priceBandLabel } from '@kaki/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  CalendarDays,
  Check,
  Clock,
  EasedGradient,
  MessageCircle,
  Pencil,
  PillButton,
  PlaceImage,
  SurfaceContext,
  Text,
  Users,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { PlanCard } from '@/lib/backend';
import { useChatActions, usePlaces, usePlanActions } from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';

import { formatTime } from '../time';
import { askWhen, audienceLabel, inLabel } from './askText';
import { SuggestSheet } from './SuggestSheet';

/**
 * A whole plan in one card (ADR-077): what it is, when, every stop in order, what it costs, how many
 * are in, and one tap to join. The same card in a chat and behind a friend's ring.
 */
export function PlanCardView({
  plan,
  now,
  chatId,
}: {
  plan: PlanCard;
  now: number;
  /** Set inside a chat: the answer goes through it, and there is no button to open it. */
  chatId?: string;
}) {
  const theme = useTheme();
  const toast = useToast();
  const places = usePlaces();
  const plans = usePlanActions();
  const chats = useChatActions();
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const yes = plan.myAnswer === 'yes';
  const stops = plan.stops.filter((s) => s.location);
  const cover = stops
    .map((s) => places.data?.find((p) => p.id === s.location?.placeId))
    .find((p) => p?.photoUrl);
  const timed = stops.length > 1 && stops.some((s) => s.startsAt);
  const money = plan.stops.reduce((n, s) => n + (s.cost ?? 0), 0);
  const over = !plan.open && plan.status !== 'locked';

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      const value = yes ? null : 'yes';
      if (chatId) await chats.answerPlan(chatId, plan.planId, value);
      else await plans.answerAsk(plan.planId, value);
      if (!yes) toast('You’re in. It’s in your plans now.');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function openChat() {
    try {
      const id = await chats.openPlan(plan.planId);
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  const open = () =>
    plan.canOpen
      ? router.push({ pathname: '/plan/[id]', params: { id: plan.planId } })
      : router.push({ pathname: '/p/[code]', params: { code: plan.shareCode } });

  return (
    <SurfaceContext value={theme.dark ? 'dark' : 'light'}>
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.raised, borderColor: theme.colors.line },
        ]}
      >
        <View style={styles.cover}>
          {cover ? (
            <PlaceImage place={cover} style={StyleSheet.absoluteFill} showLabel={false} />
          ) : (
            <LinearGradient
              colors={
                plan.isClose
                  ? [palette.ringCloseMid, palette.ringClose]
                  : [palette.signal, palette.signalDeep]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          <EasedGradient
            from="rgba(12,10,9,0)"
            to="rgba(12,10,9,0.86)"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.coverText}>
            <Text variant="h3" tone="white" numberOfLines={3}>
              {plan.body}
            </Text>
            <View style={styles.fact}>
              <CalendarDays size={16} color={palette.white} />
              <Text variant="caption" tone="white" style={styles.flex}>
                {askWhen(plan.startsAt, now)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          {stops.length ? (
            stops.map((s, i) => (
              <View key={s.id} style={styles.stop}>
                <View style={styles.rail}>
                  <View style={styles.dot}>
                    <Text variant="caption" tone="white" style={styles.n}>
                      {String(i + 1)}
                    </Text>
                  </View>
                  {i < stops.length - 1 ? (
                    <View style={[styles.line, { backgroundColor: theme.colors.line }]} />
                  ) : null}
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={2}>
                    {s.location!.name}
                  </Text>
                  <Text variant="caption" tone="secondary" numberOfLines={2}>
                    {[
                      timed && s.startsAt ? formatTime(new Date(s.startsAt)) : null,
                      s.minutes ? `${s.minutes} min` : null,
                      s.location!.address || null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {i < stops.length - 1 && s.travelMinutes ? (
                    <Text variant="caption" tone="secondary">
                      {`${s.travelMinutes} min to the next stop`}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <View style={styles.fact}>
              <Clock size={16} color={theme.colors.onBackgroundMuted} />
              <Text tone="secondary">Place to be decided together</Text>
            </View>
          )}

          <View style={[styles.foot, { borderColor: theme.colors.line }]}>
            <Users size={16} color={theme.colors.onBackgroundMuted} />
            <Text variant="caption" tone="secondary" style={styles.flex}>
              {[
                over ? 'This one is over' : plan.status === 'locked' ? 'Confirmed' : null,
                inLabel(plan),
                plan.budgetMax != null
                  ? `Budget ${priceBandLabel(plan.budgetMax)}`
                  : money
                    ? `About $${Math.round(money)} each`
                    : null,
                plan.isMine && plan.audience ? audienceLabel(plan.audience) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>

          <View style={styles.buttons}>
            {!plan.isMine && plan.open ? (
              <PillButton
                label={yes ? 'You’re in' : 'I’m in'}
                size="sm"
                variant={yes ? 'ink' : 'signal'}
                iconLeft={Check}
                loading={busy}
                accessibilityLabel={`${yes ? 'You’re in' : 'I’m in'}: ${plan.title}`}
                accessibilityHint={yes ? 'Tap again to take it back' : undefined}
                onPress={() => void toggle()}
              />
            ) : null}
            <PillButton
              label="Open plan"
              size="sm"
              variant="ghost"
              accessibilityLabel={`Open plan: ${plan.title}`}
              onPress={open}
            />
            {!plan.isMine && plan.open && plan.isMessage ? (
              <PillButton
                label="Suggest a change"
                size="sm"
                variant="ghost"
                iconLeft={Pencil}
                accessibilityLabel={`Suggest a change: ${plan.title}`}
                onPress={() => setSuggesting(true)}
              />
            ) : null}
            {!chatId && (yes || (plan.isMine && plan.inCount > 1)) ? (
              <PillButton
                label="Chat"
                size="sm"
                variant="ghost"
                iconLeft={MessageCircle}
                accessibilityLabel={`Chat about: ${plan.title}`}
                onPress={() => void openChat()}
              />
            ) : null}
          </View>
        </View>
      </View>
      <SuggestSheet ask={suggesting ? plan : null} now={now} onClose={() => setSuggesting(false)} />
    </SurfaceContext>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden', width: '100%' },
  cover: { minHeight: 132, justifyContent: 'flex-end' },
  coverText: { padding: space.md, gap: space.xxs },
  body: { padding: space.md, gap: space.sm },
  stop: { flexDirection: 'row', gap: space.sm },
  rail: { alignItems: 'center', width: 24 },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  n: { fontVariant: ['tabular-nums'] },
  line: { width: 2, flex: 1, minHeight: 12, marginTop: 4, marginBottom: -8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderTopWidth: 1,
    paddingTop: space.sm,
  },
  flex: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
