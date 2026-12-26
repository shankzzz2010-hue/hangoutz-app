import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Avatar,
  Card,
  EmptyState,
  LoadingCards,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  UserPlus,
  useToast,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { useAuth } from '@/features/auth/AuthProvider';
import { pendingInvite } from '@/features/social/pendingInvite';
import { backend, type SearchResult } from '@/lib/backend';
import { useFriendActions } from '@/lib/queries';
import { space } from '@/theme';

/**
 * An invite link: hangoutz.pages.dev/add/<username> (ADR-051). It shows the name and photo the
 * person already shows anyone who types their exact username, and a button to send a friend
 * request. Nothing happens until they accept. Signed out, the username is remembered on this
 * device and offered again after signing in.
 */
export default function AddFriend() {
  const { username = '' } = useLocalSearchParams<{ username: string }>();
  const clean = username.trim().toLowerCase().replace(/^@/, '');
  const { status, profile } = useAuth();
  const signedIn = status === 'ready';

  useEffect(() => {
    if (status === 'signedOut' && /^[a-z0-9_]{3,20}$/.test(clean)) void pendingInvite.set(clean);
  }, [status, clean]);

  return (
    <Screen>
      <ScreenHeader title="Add a friend" fallback={signedIn ? '/home' : '/welcome'} />
      {status === 'loading' ? (
        <LoadingCards count={1} />
      ) : !signedIn ? (
        <Card variant="paper" contentStyle={styles.gap}>
          <Text variant="h3">{`@${clean} invited you to Hangoutz`}</Text>
          <Text tone="secondary">
            Sign in or create an account, and we’ll offer to send them a friend request. Nothing is
            shared until you both agree.
          </Text>
          <PillButton
            label="Sign in or join"
            variant="signal"
            onPress={() => router.replace('/welcome')}
            style={styles.start}
          />
        </Card>
      ) : profile?.username === clean ? (
        <EmptyState
          headline="That’s you {arrow}"
          body="Send this link to friends so they can add you."
          actionLabel="Go home"
          onAction={() => router.replace('/home')}
        />
      ) : (
        <Lookup username={clean} />
      )}
    </Screen>
  );
}

function Lookup({ username }: { username: string }) {
  const toast = useToast();
  const actions = useFriendActions();
  const [person, setPerson] = useState<SearchResult | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void pendingInvite.clear();
    backend.friends
      .search(username)
      .then((r) => live && setPerson(r))
      .catch(() => live && setPerson(null));
    return () => {
      live = false;
    };
  }, [username]);

  if (person === undefined) return <LoadingCards count={1} />;
  if (!person) {
    return (
      <EmptyState
        headline="No one {arrow} by that name"
        body="Check the link, or ask them for their username."
        actionLabel="Go home"
        onAction={() => router.replace('/home')}
      />
    );
  }

  async function send() {
    if (!person) return;
    setBusy(true);
    try {
      const r = await actions.request(person.id);
      setPerson({ ...person, relation: r });
      toast(r === 'friends' ? 'You’re now friends' : 'Request sent');
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <View style={styles.row}>
        <Avatar
          name={person.displayName}
          url={person.avatarUrl ?? null}
          seed={person.id}
          size={56}
        />
        <View style={styles.flex}>
          <Text variant="h3">{person.displayName}</Text>
          <Text tone="secondary">{`@${person.username}`}</Text>
        </View>
      </View>
      {person.relation === 'friends' ? (
        <Text>You’re already friends.</Text>
      ) : person.relation === 'requested' ? (
        <Text tone="secondary">Request sent. You’ll be friends when they accept.</Text>
      ) : (
        <>
          <Text tone="secondary">
            {person.relation === 'incoming'
              ? 'They already asked to be friends. Accept to see what you both want to do.'
              : 'Send a friend request. Once they accept, you see each other’s shared saves and can plan together.'}
          </Text>
          <PillButton
            label={person.relation === 'incoming' ? 'Accept' : 'Send friend request'}
            variant="signal"
            iconLeft={UserPlus}
            loading={busy}
            onPress={() => void send()}
            style={styles.start}
          />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
