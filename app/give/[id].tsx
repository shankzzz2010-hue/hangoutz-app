import {
  aiPlanner,
  LEFT_OUT_WHY,
  MAX_PUBLIC_STOPS,
  MIN_PUBLIC_STOPS,
  publicWords,
  sameDay,
} from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  ChipGroup,
  errorMessage,
  ErrorState,
  LoadingCards,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@/components';
import { SharedPlanView } from '@/features/give/SharedPlanView';
import { usePublicPlanActions, usePublicPreview } from '@/lib/queries';
import { space } from '@/theme';

/** "Give someone a good day" (v4 section 8). Nothing is posted without this page. */
export default function Give() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { post, check } = usePublicPlanActions();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [vibe, setVibe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const words = { title, note, vibe };
  const preview = usePublicPreview(id);
  const p = preview.data;
  // Their words are shown as typed; everything else is the database's own copy.
  const shown = p && {
    ...p.plan,
    title: publicWords(title),
    note: publicWords(note),
    vibe,
  };
  const stops = p?.plan.stops.length ?? 0;
  const few = stops < MIN_PUBLIC_STOPS;
  const many = stops > MAX_PUBLIC_STOPS;

  async function go() {
    setBusy(true);
    setProblem(null);
    try {
      // What is on screen must be what goes up, so a plan changed meanwhile is looked at again.
      const now = await check(id, words);
      if (!sameDay(now.plan, shown)) {
        await preview.refetch();
        setProblem('Your plan changed since you opened this. Have another look, then share it.');
        return setBusy(false);
      }
      const r = await post(id, words);
      toast(
        r.status === 'review'
          ? 'Thank you. We read it first, then it goes up.'
          : r.liveNow
            ? 'It is up. Thank you.'
            : 'Thank you. It goes up once your day is over.',
      );
      router.replace({ pathname: '/plans', params: { tab: 'inspo' } });
    } catch (e) {
      setProblem(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Give someone a good day" fallback="/plans" />
      <Text tone="secondary">
        Share your plan so someone else can try it. We remove your name, friends, start point and
        date.
      </Text>
      {!p ? (
        preview.error ? (
          <ErrorState error={preview.error} onRetry={() => void preview.refetch()} />
        ) : (
          <LoadingCards count={2} />
        )
      ) : (
        <View style={styles.stack}>
          <Text variant="h3" accessibilityRole="header">
            This is exactly what everyone will see
          </Text>
          <Card variant="paper">
            <SharedPlanView plan={shown!} heading="h2" />
          </Card>
          {p.left_out.length ? (
            <View style={styles.tight}>
              <Text variant="bodyStrong">Left out</Text>
              {p.left_out.map((x, i) => (
                <Text key={i} variant="caption" tone="secondary">
                  {`${x.name}: ${LEFT_OUT_WHY[x.why]}`}
                </Text>
              ))}
            </View>
          ) : null}
          <Text variant="caption" tone="secondary">
            Also gone: your picture and username, your group, the way home, notes, messages, what
            you paid and the exact times. Changing your plan later does not change this copy.
          </Text>
          {few || many ? (
            <Text tone="accent">
              {few
                ? 'A shared plan needs at least two public places.'
                : `A shared plan holds up to ${MAX_PUBLIC_STOPS} stops.`}
            </Text>
          ) : (
            <>
              <TextField
                label="Give it a title (optional)"
                value={title}
                onChangeText={setTitle}
                maxLength={60}
                placeholder="Tiles, then a hawker lunch"
              />
              <TextField
                label="One tip (optional)"
                value={note}
                onChangeText={setNote}
                maxLength={200}
                multiline
                numberOfLines={2}
                placeholder="Go when it opens, it is quieter"
              />
              <Text variant="overline" tone="secondary">
                The mood (optional)
              </Text>
              <ChipGroup
                options={aiPlanner.VIBES.map((v) => ({ value: v.key, label: v.label }))}
                selected={vibe ? [vibe] : []}
                multiple={false}
                wrap
                accessibilityLabel="The mood"
                onChange={(v) => setVibe(v[0] ?? null)}
              />
              {problem ? (
                <Text tone="accent" accessibilityLiveRegion="polite">
                  {problem}
                </Text>
              ) : null}
              <Text variant="caption" tone="secondary">
                {p.read_first || shown!.title || shown!.note
                  ? 'Someone on our team reads this before it goes up. You can take it down any time.'
                  : 'You can take it down any time.'}
              </Text>
              <PillButton
                label="Share it"
                size="lg"
                variant="signal"
                loading={busy}
                disabled={busy}
                onPress={() => void go()}
              />
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md, marginTop: space.md },
  tight: { gap: 4 },
});
