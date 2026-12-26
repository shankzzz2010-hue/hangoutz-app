import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PillButton, Text, useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import { backend, type PlaceRef } from '@/lib/backend';
import { space } from '@/theme';

/**
 * One quick tap after a visit (v4 section 7). The answer is private; others only ever see
 * "People say it's usually busy on weekends", and only once three people agree.
 */
export function AfterVisit({
  place,
  name,
  weekend,
}: {
  place: PlaceRef;
  name: string;
  weekend: boolean;
}) {
  const toast = useToast();
  const [said, setSaid] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  async function answer(yes: boolean) {
    setBusy(true);
    try {
      await backend.places.answerVisit({ ...place, question: 'crowded', answer: yes, weekend });
      setSaid(yes);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <Text variant="bodyStrong">{`Was ${name} crowded?`}</Text>
        <Text variant="caption" tone="secondary">
          {said === null
            ? 'Only counts are shown, once three people agree.'
            : 'Thanks, that helps the next person.'}
        </Text>
      </View>
      <View style={styles.taps}>
        {([true, false] as const).map((yes) => (
          <PillButton
            key={String(yes)}
            size="sm"
            variant={said === yes ? 'ink' : 'ghost'}
            selected={said === yes}
            label={yes ? 'Yes' : 'No'}
            accessibilityLabel={`${yes ? 'Yes' : 'No'}, ${name} was ${yes ? '' : 'not '}crowded`}
            onPress={() => void answer(yes)}
            disabled={busy}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 2 },
  taps: { flexDirection: 'row', gap: space.xs },
});
