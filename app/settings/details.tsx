import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  errorMessage,
  PillButton,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
  useToast,
} from '@/components';
import { useSetProfile } from '@/features/auth/AuthProvider';
import {
  BASICS_PROMISE,
  BasicsForm,
  EMPTY_BASICS,
  readBasics,
  type BasicsDraft,
} from '@/features/profile/BasicsForm';
import { backend, type MyBasicsStored } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { keys, queryClient, useMyBasics } from '@/lib/queries';
import { space } from '@/theme';

/** Birth year, gender and area: only their owner reads, changes or deletes them. */
export default function YourDetails() {
  const basics = useMyBasics();
  return (
    <Screen>
      <ScreenHeader title="Your details" overline={['Only you see these']} fallback="/profile" />
      <QueryView query={basics}>{(stored) => <Form stored={stored} />}</QueryView>
    </Screen>
  );
}

function Form({ stored }: { stored: MyBasicsStored | null }) {
  const toast = useToast();
  const setProfile = useSetProfile();
  const [draft, setDraft] = useState<BasicsDraft>({
    year: stored?.birthYear ? String(stored.birthYear) : '',
    gender: stored?.gender ?? null,
    homeArea: stored?.homeArea ?? null,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(d: BasicsDraft, done: string) {
    const next = readBasics(d, false);
    if (typeof next === 'string') return setError(next);
    setBusy(true);
    try {
      setProfile(await backend.profiles.setBasics(next));
      await queryClient.invalidateQueries({ queryKey: keys.basics });
      setDraft(d);
      toast(done);
      if (d !== EMPTY_BASICS && router.canGoBack()) router.back();
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="paper" contentStyle={styles.card}>
      <BasicsForm
        value={draft}
        onChange={(d) => {
          setDraft(d);
          setError(null);
        }}
        yearRequired={false}
        error={error}
      />
      <Text variant="caption" tone="secondary">
        {`${BASICS_PROMISE} Without a birth year we treat you as under 18, so adults-only places and interests are hidden.`}
      </Text>
      {stored?.under18Until ? (
        <Text variant="caption" tone="secondary">
          {`You told us you were under 18. To keep that protection from being switched off, we keep one thing even if you change or delete your birth year: that it lasts until ${stored.under18Until}. It goes when you delete your account.`}
        </Text>
      ) : null}
      <View style={styles.row}>
        <PillButton
          label="Save"
          variant="signal"
          loading={busy}
          onPress={() => void save(draft, 'Saved')}
        />
        <PillButton
          label="Delete all three"
          variant="ghost"
          disabled={busy}
          onPress={() =>
            void (async () => {
              if (
                await confirm(
                  'Delete your details?',
                  'Your birth year, gender and area are erased straight away.',
                  { confirmLabel: 'Delete', destructive: true },
                )
              )
                await save(EMPTY_BASICS, 'Deleted');
            })()
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
