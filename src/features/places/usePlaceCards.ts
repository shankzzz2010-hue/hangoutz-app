import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { Place } from '@/lib/backend';
import { friendsFor, useFriendHearts, useMyHearts, useToggleHeart } from '@/lib/queries';

/**
 * Everything a PlaceCard needs, from the shared caches: whether I hearted it, which friends
 * did, the photo, and navigation. One hook per list rather than per card.
 */
export function usePlaceCards() {
  const router = useRouter();
  const toast = useToast();
  const hearts = useMyHearts();
  const friendHearts = useFriendHearts();
  const toggle = useToggleHeart();

  const cardProps = useCallback(
    (place: Place) => {
      const friends = friendsFor(friendHearts.data, place.id);
      return {
        place,
        friends: friends.slice(0, 3),
        friendsTotal: friends.length,
        hearted: hearts.data?.has(place.id) ?? false,
        onToggleHeart: (on: boolean) =>
          toggle(place.id, on).catch((e: unknown) => {
            toast(errorMessage(e));
            throw e;
          }),
        onPress: () => router.push({ pathname: '/place/[id]', params: { id: place.id } }),
      };
    },
    [friendHearts.data, hearts.data, toggle, toast, router],
  );

  return { cardProps, hearts: hearts.data, friendHearts: friendHearts.data };
}
