import { StyleSheet } from 'react-native';

import {
  Card,
  EmptyState,
  LoadingCards,
  PillButton,
  QueryView,
  Screen,
  ScreenHeader,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { PersonRow } from '@/features/friends/PersonRow';
import { useBlocked, useFriendActions } from '@/lib/queries';
import { space } from '@/theme';

export default function Blocked() {
  const toast = useToast();
  const blocked = useBlocked();
  const actions = useFriendActions();
  return (
    <Screen>
      <ScreenHeader title="Blocked" overline={['Privacy']} fallback="/profile" />
      <QueryView query={blocked} loading={<LoadingCards count={2} height={64} />}>
        {(list) =>
          list.length ? (
            <Card variant="paper" contentStyle={styles.gap}>
              {list.map((p) => (
                <PersonRow key={p.id} person={p}>
                  <PillButton
                    label="Unblock"
                    size="sm"
                    variant="ghost"
                    onPress={() =>
                      actions
                        .unblock(p.id)
                        .then(() => toast(`${p.displayName} unblocked`))
                        .catch((e: unknown) => toast(errorMessage(e)))
                    }
                  />
                </PersonRow>
              ))}
            </Card>
          ) : (
            <EmptyState
              headline="No one {arrow} blocked"
              body="Blocked people cannot find you or see your hearts."
            />
          )
        }
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.sm } });
