import { StyleSheet, View } from 'react-native';

import {
  Card,
  EmptyState,
  errorMessage,
  PillButton,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
  useToast,
} from '@/components';
import { useClearMutes, useHidden, useSetHidden } from '@/lib/queries';
import { space } from '@/theme';

const WHAT = { place: 'Place', event: 'Event', kind: 'Everything of this kind' } as const;

/** What someone said is not for them, with a way back. Nobody else can see this list. */
export default function NotForMe() {
  const hidden = useHidden();
  const setHidden = useSetHidden();
  const toast = useToast();
  const unmute = useClearMutes();
  return (
    <Screen>
      <ScreenHeader title="Not for me" overline={['Only you see this']} fallback="/profile" />
      <QueryView query={hidden}>
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              headline="Nothing hidden"
              body="Tap “Not for me” on any place or event and it never comes up again. You can undo it here."
            />
          ) : (
            <Card variant="paper" contentStyle={styles.list}>
              {list.map((h) => (
                <View key={`${h.type}:${h.id}`} style={styles.row}>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{h.name}</Text>
                    <Text variant="caption" tone="secondary">
                      {WHAT[h.type]}
                    </Text>
                  </View>
                  <PillButton
                    label="Show again"
                    accessibilityLabel={`Show again: ${h.name}`}
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      void setHidden(h, h.name, false).catch((e: unknown) => toast(errorMessage(e)))
                    }
                  />
                </View>
              ))}
            </Card>
          )
        }
      </QueryView>
      <PillButton
        label="Show comments you hid again"
        size="sm"
        variant="ghost"
        style={styles.start}
        onPress={() =>
          void unmute().then(
            (n) => toast(n ? 'You can see their comments again' : 'You have not hidden anyone'),
            (e: unknown) => toast(errorMessage(e)),
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start', marginTop: space.md },
  list: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
