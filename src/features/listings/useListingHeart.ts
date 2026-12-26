import { heartTap, listingHearted } from '@kaki/shared';

import { useToast } from '@/components';
import { errorMessage } from '@/components/QueryState';
import type { Listing } from '@/lib/backend';
import { useMyActivity, useTracker } from '@/lib/queries';

/**
 * Heart props for a listing card or page (ADR-039). A heart is the "interested" tracker state, so
 * it shows in My Activity and, under your privacy setting, to friends, like any interest.
 */
export function useListingHeart() {
  const activity = useMyActivity();
  const tracker = useTracker();
  const toast = useToast();
  return (l: Pick<Listing, 'id' | 'title' | 'status'>) => {
    const state = activity.data?.get(l.id)?.state ?? null;
    return {
      hearted: listingHearted(state),
      subject: l.title,
      onToggle: async (next: boolean) => {
        const to = heartTap(state, next);
        if (to === 'keep') {
          toast('Your status is further along. Change it on the listing.');
          throw new Error('kept');
        }
        await tracker.setState(l.id, to);
        if (to === 'interested') toast('Hearted: added to My Activity as interested');
      },
      onError: (e: unknown) => {
        if (!(e instanceof Error && e.message === 'kept')) toast(errorMessage(e));
      },
    };
  };
}
