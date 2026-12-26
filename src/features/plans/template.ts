import type { FriendPlan } from '@/lib/backend';

/** The template a friend's plan gives: its catalogue stops in order, and its title. */
export function templateParams(plan: FriendPlan): { template: string; title: string } | null {
  const ids = plan.stops.map((s) => s.placeId).filter((id): id is string => !!id);
  return ids.length
    ? { template: ids.slice(0, 8).join(','), title: plan.title.slice(0, 60) }
    : null;
}
