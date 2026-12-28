import { EXPLORE_TOPICS, interestTopics, type TopicKey } from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import {
  ArrowRight,
  Check,
  errorMessage,
  PageContainer,
  PillButton,
  PressableScale,
  Screen,
  ScreenHeader,
  Text,
  useToast,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useGuest } from '@/features/auth/guestMode';
import { onboardingFlag } from '@/features/auth/onboardingFlag';
import { InterestTiles } from '@/features/interests/InterestTiles';
import { useInterestCatalogue, useUpdateProfile } from '@/lib/queries';
import { palette, radius, space, useTheme } from '@/theme';

/**
 * Welcome, step 2 of 2 (ADR-084): one topic at a time, the same topics as Explore, and each one is
 * answered, by picking something or by saying it is not for them. `?edit=1` is the same page opened
 * from Profile, where every topic is open to change.
 */
export default function PickInterests() {
  const edit = useLocalSearchParams<{ edit?: string }>().edit === '1';
  const { profile: mine, status } = useAuth();
  const guest = useGuest();
  // A guest's picks are for this visit; with no age given, adult ones are left out.
  const profile = mine ?? (status === 'guest' ? { ...guest, ageBand: null } : null);
  const { colors } = useTheme();
  const toast = useToast();
  const update = useUpdateProfile();
  const list = useInterestCatalogue();
  const [picks, setPicks] = useState<{ keys: string[]; own: string[] } | null>(null);
  const [note, setNote] = useState('');
  const [at, setAt] = useState(0);
  const [none, setNone] = useState<ReadonlySet<TopicKey>>(new Set());
  if (!profile) return null;

  const keys = picks?.keys ?? profile.interests;
  const own = picks?.own ?? profile.customInterests;
  const topic = EXPLORE_TOPICS[at]!;
  const inTopic = (t: TopicKey) => keys.filter((k) => interestTopics(k).includes(t)).length;
  const here = inTopic(topic.key);
  const n = keys.length + own.length;
  const last = at === EXPLORE_TOPICS.length - 1;
  const answered = here > 0 || none.has(topic.key);
  const go = (i: number) => {
    setNote('');
    setAt(i);
  };

  function save() {
    if (!mine) {
      guest.setTastes({ interests: keys, customInterests: own });
      router.replace('/ideas');
      return;
    }
    update.mutate(
      { interests: keys, customInterests: own },
      {
        onSuccess: () => {
          void onboardingFlag.clear();
          if (edit && router.canGoBack()) router.back();
          else router.replace('/ideas');
        },
        onError: (e) => toast(errorMessage(e)),
      },
    );
  }

  return (
    <Screen scroll={false} bleed edges={['top', 'bottom']}>
      <PageContainer style={styles.head}>
        {edit ? (
          <ScreenHeader title="What do you like doing?" fallback="/profile" />
        ) : (
          <>
            <Text variant="overline" tone="secondary">
              {`What do you like? ${at + 1} of ${EXPLORE_TOPICS.length}`}
            </Text>
            <Text variant="h1" accessibilityRole="header">
              {topic.label}
            </Text>
          </>
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.steps}
          accessibilityRole="tablist"
        >
          {EXPLORE_TOPICS.map((t, i) => {
            const count = inTopic(t.key);
            const done = count > 0 || none.has(t.key);
            const on = i === at;
            // While signing up they come one by one; the ones already answered can be gone back to.
            const open = edit || i <= at || EXPLORE_TOPICS.slice(0, i).every((x) => inTopic(x.key) || none.has(x.key)); // prettier-ignore
            return (
              <PressableScale
                key={t.key}
                onPress={() => go(i)}
                disabled={!open}
                accessibilityRole="tab"
                accessibilityState={{ selected: on, disabled: !open }}
                aria-selected={on}
                accessibilityLabel={`${t.label}${count ? `, ${count} chosen` : ''}`}
                style={[
                  styles.step,
                  { backgroundColor: colors.raised, borderColor: colors.line },
                  on && { backgroundColor: palette.signal, borderColor: palette.signal },
                  !open && styles.later,
                ]}
              >
                {done && !on ? <Check size={14} color={colors.onBackground} /> : null}
                <Text variant="caption" tone={on ? 'white' : 'primary'}>
                  {count ? `${t.label} · ${count}` : t.label}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </PageContainer>
      {/* The list is read once first, so a tile never swaps under someone's finger. */}
      {list.isPending ? (
        <ActivityIndicator style={styles.wait} accessibilityLabel="Loading" />
      ) : (
        <InterestTiles
          topic={topic.key}
          selected={keys}
          custom={own}
          band={profile.ageBand}
          onChange={(k, o) => setPicks({ keys: k, own: o })}
          onNote={setNote}
        />
      )}
      <View
        style={[styles.bar, { backgroundColor: colors.background, borderTopColor: colors.line }]}
      >
        <PageContainer style={styles.barIn}>
          <View style={styles.under}>
            <Text
              variant="caption"
              tone="secondary"
              numberOfLines={1}
              accessibilityLiveRegion="polite"
              style={styles.note}
            >
              {note || 'You can change these any time.'}
            </Text>
            <Text
              variant="caption"
              tone="secondary"
              accessibilityRole="link"
              onPress={() => router.push('/legal/credits')}
              style={styles.credits}
            >
              Photo credits
            </Text>
          </View>
          <View style={styles.buttons}>
            {!edit && !here ? (
              <PillButton
                label={none.has(topic.key) ? 'Not for me: chosen' : 'Not for me'}
                variant="ghost"
                size="lg"
                accessibilityLabel={`${topic.label} is not for me`}
                onPress={() => {
                  setNone(new Set([...none, topic.key]));
                  if (!last) go(at + 1);
                }}
              />
            ) : null}
            <View style={styles.grow}>
              <PillButton
                label={
                  edit
                    ? n
                      ? `Save (${n})`
                      : 'Pick 1 or more'
                    : !answered
                      ? 'Pick 1 or more'
                      : !last
                        ? `Next: ${EXPLORE_TOPICS[at + 1]!.label}`
                        : n
                          ? `Done (${n})`
                          : 'Pick something in any topic'
                }
                iconRight={(edit ? n : answered && (!last || n)) ? ArrowRight : undefined}
                onPress={() => (edit || last ? save() : go(at + 1))}
                disabled={edit ? !n : !answered || (last && !n)}
                loading={update.isPending}
                fullWidth
                size="lg"
              />
            </View>
          </View>
        </PageContainer>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { paddingTop: space.md, paddingBottom: space.sm, gap: space.xs },
  steps: { gap: space.xs, paddingVertical: 4 },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  later: { opacity: 0.45 },
  buttons: { flexDirection: 'row', gap: space.sm },
  grow: { flex: 1 },
  wait: { flex: 1 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  under: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { flex: 1 },
  credits: { textDecorationLine: 'underline', paddingVertical: 4 },
  barIn: { paddingVertical: space.sm, gap: space.xs },
});
