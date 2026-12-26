import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, AvatarRing, BottomSheet, Plus, PressableScale, Text } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatChatTime } from '@/features/chats/time';
import type { PlanCard } from '@/lib/backend';
import { usePlanStories } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { layout, palette, space } from '@/theme';

import { PlanCardView } from './PlanCardView';
import { useSeenPlans } from './seenPlans';

const AV = 64;

/** One circle a person, newest plan first, unseen before seen. */
export function byPerson(list: readonly PlanCard[], seen: readonly string[]) {
  const people = new Map<string, PlanCard[]>();
  for (const p of list)
    if (!p.isMine) people.set(p.sender.id, [...(people.get(p.sender.id) ?? []), p]);
  return [...people.values()]
    .map((plans) => ({
      sender: plans[0]!.sender,
      plans,
      seen: plans.every((p) => seen.includes(p.planId)),
      close: plans[0]!.isClose,
    }))
    .sort(
      (a, b) =>
        Number(a.seen) - Number(b.seen) ||
        Number(b.close) - Number(a.close) ||
        b.plans[0]!.sentAt.localeCompare(a.plans[0]!.sentAt),
    );
}

/**
 * Plans friends sent out, as a row of rings (ADR-077): red for a friend, purplish red for someone on
 * your own close friends list. Tap one and the whole plan opens. Yours comes first.
 */
export function PlanStories() {
  const { profile } = useAuth();
  const stories = usePlanStories();
  const now = useNow();
  const seen = useSeenPlans((s) => s.ids);
  const see = useSeenPlans((s) => s.see);
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => stories.data ?? [], [stories.data]);
  const mine = list.filter((p) => p.isMine);
  const people = byPerson(list, seen);
  if (!profile) return null;

  const shown =
    open === profile.id ? mine : (people.find((p) => p.sender.id === open)?.plans ?? []);
  const show = (id: string, plans: readonly PlanCard[]) => {
    setOpen(id);
    plans.forEach((p) => see(p.planId));
  };
  const me = (
    <Avatar name={profile.displayName} url={profile.avatarUrl} seed={profile.id} size={AV} />
  );

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
        accessibilityLabel="Plans from friends"
      >
        <Story
          label={mine.length ? 'Your plan' : 'Ask friends'}
          says={mine.length ? 'Your plan. Opens it' : 'Ask your friends out'}
          onPress={() => (mine.length ? show(profile.id, mine) : router.push('/plan/new'))}
        >
          {mine.length ? (
            <AvatarRing size={AV} tone={mine[0]!.isClose ? 'close' : 'friend'}>
              {me}
            </AvatarRing>
          ) : (
            <View style={styles.plain}>
              {me}
              <View style={styles.plus}>
                <Plus size={16} color={palette.white} strokeWidth={3} />
              </View>
            </View>
          )}
        </Story>
        {people.map((p) => (
          <Story
            key={p.sender.id}
            label={p.sender.displayName.split(' ')[0]!}
            says={`${p.sender.displayName}${p.close ? ', close friend' : ''}: ${p.plans[0]!.body}${p.seen ? '. Seen' : ''}`}
            onPress={() => show(p.sender.id, p.plans)}
          >
            <AvatarRing size={AV} tone={p.seen ? 'seen' : p.close ? 'close' : 'friend'}>
              <Avatar
                name={p.sender.displayName}
                url={p.sender.avatarUrl}
                seed={p.sender.id}
                size={AV}
              />
            </AvatarRing>
          </Story>
        ))}
      </ScrollView>
      <BottomSheet
        visible={shown.length > 0}
        onClose={() => setOpen(null)}
        title={
          open === profile.id
            ? 'Your plan'
            : shown.length
              ? `${shown[0]!.sender.displayName.split(' ')[0]}’s ${shown.length > 1 ? 'plans' : 'plan'}`
              : 'Plan'
        }
      >
        {shown.map((p) => (
          <View key={p.planId} style={styles.one}>
            <Text variant="caption" tone="secondary">
              {`Sent ${formatChatTime(p.sentAt, now)}`}
            </Text>
            <PlanCardView plan={p} now={now} />
          </View>
        ))}
      </BottomSheet>
    </View>
  );
}

function Story({
  label,
  says,
  onPress,
  children,
}: {
  label: string;
  says: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={says}
      style={styles.story}
    >
      {children}
      <Text variant="caption" numberOfLines={1} align="center" style={styles.name}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -layout.screenPadding },
  row: { gap: space.sm, paddingHorizontal: layout.screenPadding, paddingVertical: space.xxs },
  story: { width: AV + 16, alignItems: 'center', gap: space.xxs },
  name: { width: '100%' },
  plain: { width: AV + 12, height: AV + 12, alignItems: 'center', justifyContent: 'center' },
  plus: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: palette.white,
    backgroundColor: palette.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  one: { gap: space.xs, marginBottom: space.md },
});
