import { planDashboard } from '@/features/plans/lifecycle';
import { useFriends, usePlans, useUnreadCount } from '@/lib/queries';
import { useNow } from '@/lib/useNow';

/** A number when how many matters, a dot when only that there is something. Both clear once dealt with. */
export type Badge = { count: number; dot?: boolean; says: string };

export function useBadges(): Partial<Record<string, Badge>> {
  const now = useNow();
  const plans = usePlans();
  const unread = useUnreadCount();
  const requests = useFriends().data?.incoming.length ?? 0;
  const invited = plans.data ? planDashboard(plans.data, now).invitations.length : 0;
  const out: Partial<Record<string, Badge>> = {};
  if (invited)
    out.plans = {
      count: invited,
      says: `${invited} ${invited === 1 ? 'invitation' : 'invitations'} to answer`,
    };
  if (unread) out.community = { count: unread, says: `${unread} unread` };
  else if (requests)
    out.community = {
      count: requests,
      dot: true,
      says: `${requests} friend ${requests === 1 ? 'request' : 'requests'}`,
    };
  return out;
}
