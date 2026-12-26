import { StyleSheet, View } from 'react-native';

import { LoadingCards, QueryView, Screen, ScreenHeader } from '@/components';
import { CloseFriendsCard } from '@/features/plans/ask/CloseFriends';
import { FindFriends } from '@/features/friends/FindFriends';
import { FriendList, FriendNotes, Groups, Requests } from '@/features/friends/FriendsPanels';
import { useFriends } from '@/lib/queries';
import { space } from '@/theme';

/** Friends and groups (behind the people button on Chats, founder request 2026-12-18). */
export default function FriendsScreen() {
  const friends = useFriends();
  return (
    <Screen>
      <ScreenHeader title="Friends and groups" fallback="/community" />
      <View style={styles.stack}>
        <FriendNotes />
        <FindFriends />
        <QueryView query={friends} loading={<LoadingCards count={2} height={80} />}>
          {(o) => (
            <View style={styles.stack}>
              <Requests incoming={o.incoming} outgoing={o.outgoing} />
              <FriendList friends={o.friends} />
              <CloseFriendsCard />
            </View>
          )}
        </QueryView>
        <Groups />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: space.sm } });
