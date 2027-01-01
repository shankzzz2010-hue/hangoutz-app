import { firstIssue, usernameSchema } from '@kaki/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  Check,
  CopyButton,
  PillButton,
  Search,
  Share2,
  Text,
  TextField,
  UserPlus,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { backend, type SearchResult } from '@/lib/backend';
import { useFriendActions } from '@/lib/queries';
import { shareUsername } from '@/lib/share';
import { space } from '@/theme';

import { PersonRow } from './PersonRow';

/** Exact-username search only: no stranger discovery (spec 9, minors). */
export function FindFriends() {
  const toast = useToast();
  const { profile } = useAuth();
  const actions = useFriendActions();
  const [q, setQ] = useState('');
  const [result, setResult] = useState<SearchResult | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function search() {
    const parsed = usernameSchema.safeParse(q.replace(/^@/, ''));
    if (!parsed.success) return setError(firstIssue(parsed.error));
    setError(null);
    setBusy(true);
    try {
      setResult(await backend.friends.search(parsed.data));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function add(r: SearchResult) {
    try {
      const relation = await actions.request(r.id);
      setResult({ ...r, relation });
      toast(relation === 'friends' ? `You and ${r.displayName} are friends` : 'Request sent');
    } catch (e) {
      toast(errorMessage(e));
    }
  }

  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3">Add a friend</Text>
      <TextField
        label="Their exact username"
        value={q}
        onChangeText={(t) => {
          setQ(t.toLowerCase().trim());
          setResult(undefined);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={search}
        error={error}
        placeholder="@username"
      />
      <View style={styles.row}>
        <PillButton label="Search" iconLeft={Search} onPress={search} loading={busy} size="sm" />
        {profile ? (
          <CopyButton
            label={`Share @${profile.username}`}
            variant="ghost"
            iconLeft={Share2}
            size="sm"
            copy={() => shareUsername(profile.username)}
          />
        ) : null}
      </View>
      {result === null ? (
        <Text tone="secondary">No one with that username. Usernames must match exactly.</Text>
      ) : result ? (
        <PersonRow person={result}>
          {result.relation === 'friends' ? (
            <Text variant="caption" tone="secondary">
              Friends
            </Text>
          ) : result.relation === 'requested' ? (
            <Text variant="caption" tone="secondary">
              Requested
            </Text>
          ) : result.relation === 'incoming' ? (
            <PillButton
              label="Accept"
              size="sm"
              iconLeft={Check}
              onPress={() => void add(result)}
            />
          ) : (
            <PillButton
              label="Add"
              size="sm"
              variant="signal"
              iconLeft={UserPlus}
              onPress={() => void add(result)}
            />
          )}
        </PersonRow>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' },
});
