/**
 * My Activity (spec v2 sections 5.2, 6 and 9): sorts the listings someone tracks into the groups
 * the dashboard shows, and works out which reminders each one should get. Pure functions, so
 * they are easy to test and run the same on every platform.
 */
import { listingFreshness, type ParticipationState } from '@kaki/shared';

import type { Listing, ListingActivity } from '@/lib/backend';

export type Tracked = { listing: Listing; activity: ListingActivity };

export type ActivityGroup = 'upcoming' | 'deadlines' | 'saved' | 'going' | 'completed';

export type ActivityBuckets = Record<ActivityGroup, Tracked[]> & {
  /** Opened the organiser's link but haven't said whether they registered. */
  unconfirmed: Tracked[];
  /** Registered or accepted, and the listing has ended: ask whether they went. */
  didYouGo: Tracked[];
  /** Tracked listings that are no longer published (removed or archived). */
  missing: number;
};

/** Still deciding: deadlines matter to these. */
const CONSIDERING: ParticipationState[] = ['saved', 'interested', 'link_opened'];
/** Committed: the start time matters, the deadline no longer does. */
const COMMITTED: ParticipationState[] = ['registered', 'applied', 'accepted'];

const ms = (iso: string | null) => (iso ? Date.parse(iso) : null);

/** When it next happens: the start, or the first future occurrence. */
export function nextStart(l: Listing, now: number): number | null {
  const times = [
    ms(l.startsAt),
    ...l.occurrences.filter((o) => !o.cancelled).map((o) => ms(o.startsAt)),
  ]
    .filter((t): t is number => t !== null && t > now)
    .sort((a, b) => a - b);
  return times[0] ?? null;
}

export function bucketActivity(
  listings: readonly Listing[],
  activity: ReadonlyMap<string, ListingActivity>,
  now: number,
): ActivityBuckets {
  const byId = new Map(listings.map((l) => [l.id, l]));
  const out: ActivityBuckets = {
    upcoming: [],
    deadlines: [],
    saved: [],
    going: [],
    completed: [],
    unconfirmed: [],
    didYouGo: [],
    missing: 0,
  };
  for (const a of activity.values()) {
    const listing = byId.get(a.listingId);
    if (!listing) {
      out.missing += 1;
      continue;
    }
    const t: Tracked = { listing, activity: a };
    const fresh = listingFreshness(listing, now).state;
    const ended = fresh === 'completed';
    const cancelled = fresh === 'cancelled';
    const deadline = ms(listing.registrationDeadline);
    const start = nextStart(listing, now);

    if (a.state === 'completed') {
      out.completed.push(t);
      continue;
    }
    if (CONSIDERING.includes(a.state)) {
      out.saved.push(t);
      if (a.state === 'link_opened' && !cancelled) out.unconfirmed.push(t);
      if (deadline !== null && deadline > now && !cancelled) out.deadlines.push(t);
    }
    if (COMMITTED.includes(a.state)) {
      if (ended) out.didYouGo.push(t);
      else out.going.push(t);
    }
    if (start !== null && !cancelled) out.upcoming.push(t);
  }
  const by = (key: (t: Tracked) => number | null) => (x: Tracked, y: Tracked) =>
    (key(x) ?? Infinity) - (key(y) ?? Infinity) || x.listing.title.localeCompare(y.listing.title);
  out.deadlines.sort(by((t) => ms(t.listing.registrationDeadline)));
  out.upcoming.sort(by((t) => nextStart(t.listing, now)));
  out.going.sort(by((t) => nextStart(t.listing, now)));
  out.saved.sort(by((t) => ms(t.listing.registrationDeadline) ?? nextStart(t.listing, now)));
  out.completed.sort((x, y) => y.activity.updatedAt.localeCompare(x.activity.updatedAt));
  return out;
}

export type Reminder = {
  /** Stable per listing and kind, so rescheduling replaces rather than duplicates. */
  key: string;
  listingId: string;
  at: number;
  title: string;
  body: string;
};

const HOUR = 3_600_000;

/**
 * Reminders for one tracked listing. Deadline reminders (two days and three hours before) only
 * while still deciding; a start reminder (a day before) once saved or committed. Nothing in the
 * past, nothing for cancelled or completed listings, nothing if the person turned reminders off.
 */
export function remindersFor({ listing: l, activity: a }: Tracked, now: number): Reminder[] {
  if (!a.reminders || a.state === 'completed') return [];
  const fresh = listingFreshness(l, now).state;
  if (fresh === 'cancelled' || fresh === 'completed') return [];
  const out: Reminder[] = [];
  const deadline = ms(l.registrationDeadline);
  if (deadline !== null && CONSIDERING.includes(a.state)) {
    out.push(
      {
        key: `${l.id}:deadline-2d`,
        listingId: l.id,
        at: deadline - 48 * HOUR,
        title: 'Registration closes in 2 days',
        body: l.title,
      },
      {
        key: `${l.id}:deadline-3h`,
        listingId: l.id,
        at: deadline - 3 * HOUR,
        title: 'Registration closes in 3 hours',
        body: l.title,
      },
    );
  }
  const start = nextStart(l, now);
  if (start !== null) {
    out.push({
      key: `${l.id}:start-1d`,
      listingId: l.id,
      at: start - 24 * HOUR,
      title: COMMITTED.includes(a.state) ? 'Tomorrow: you’re signed up' : 'Tomorrow',
      body: l.title,
    });
  }
  return out.filter((r) => r.at > now);
}

/** Every reminder across someone's tracker, soonest first. */
export function allReminders(tracked: readonly Tracked[], now: number): Reminder[] {
  return tracked.flatMap((t) => remindersFor(t, now)).sort((a, b) => a.at - b.at);
}
