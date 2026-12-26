import type { PlanListItem } from '@/lib/backend';

import { sgStartOfDay } from './time';

const DAY = 24 * 60 * 60 * 1000;

export type PlanBuckets = {
  /** Happening today (Singapore time). */
  today: PlanListItem[];
  /** Later, or no time agreed yet: soonest first, undated last. */
  upcoming: PlanListItem[];
  /** Before today: most recent first. */
  past: PlanListItem[];
};

/** Splits plans into past, present and future by their start, in Singapore days. */
export function bucketPlans(list: readonly PlanListItem[], now: number): PlanBuckets {
  const start = sgStartOfDay(new Date(now)).getTime();
  const end = start + DAY;
  const at = (p: PlanListItem) => (p.startsAt ? Date.parse(p.startsAt) : null);
  const out: PlanBuckets = { today: [], upcoming: [], past: [] };
  for (const p of list) {
    const t = at(p);
    if (t === null || t >= end) out.upcoming.push(p);
    else if (t >= start) out.today.push(p);
    else out.past.push(p);
  }
  const asc = (a: PlanListItem, b: PlanListItem) =>
    (at(a) ?? Infinity) - (at(b) ?? Infinity) || a.title.localeCompare(b.title);
  out.today.sort(asc);
  out.upcoming.sort(asc);
  out.past.sort((a, b) => (at(b) ?? 0) - (at(a) ?? 0));
  return out;
}

/** Plans that are still live: today's and upcoming (People shows these). */
export function currentPlans(list: readonly PlanListItem[], now: number): PlanListItem[] {
  const b = bucketPlans(list, now);
  return [...b.today, ...b.upcoming];
}
