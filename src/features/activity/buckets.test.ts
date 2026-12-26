import { SAMPLE_LISTINGS } from '@kaki/shared';

import type { Listing, ListingActivity } from '@/lib/backend';
import { sampleToListing } from '@/lib/backend/demo';

import { allReminders, bucketActivity, nextStart, remindersFor } from './buckets';

// Tue 8 Dec 2026, 10:00 AM Singapore.
const NOW = Date.parse('2026-12-08T02:00:00Z');
const H = 3_600_000;
const iso = (t: number) => new Date(t).toISOString();
const base = sampleToListing(SAMPLE_LISTINGS[0]!, NOW);

function listing(id: string, over: Partial<Listing> = {}): Listing {
  return {
    ...base,
    id,
    title: `SAMPLE · ${id}`,
    status: 'published',
    startsAt: null,
    endsAt: null,
    registrationOpensAt: null,
    registrationDeadline: null,
    occurrences: [],
    ...over,
  };
}
function act(
  listingId: string,
  state: ListingActivity['state'],
  over: Partial<ListingActivity> = {},
) {
  return {
    listingId,
    state,
    reminders: true,
    calendarAdded: false,
    note: null,
    updatedAt: iso(NOW),
    ...over,
  } satisfies ListingActivity;
}
const mapOf = (...a: ListingActivity[]) => new Map(a.map((x) => [x.listingId, x]));

describe('bucketActivity', () => {
  const soon = listing('soon', {
    registrationDeadline: iso(NOW + 30 * H),
    startsAt: iso(NOW + 72 * H),
  });
  const later = listing('later', {
    registrationDeadline: iso(NOW + 200 * H),
    startsAt: iso(NOW + 300 * H),
  });
  const past = listing('past', { startsAt: iso(NOW - 72 * H), endsAt: iso(NOW - 70 * H) });
  const off = listing('off', { status: 'cancelled', registrationDeadline: iso(NOW + 10 * H) });
  const all = [soon, later, past, off];

  it('lists deadlines soonest first, only while still deciding', () => {
    const b = bucketActivity(all, mapOf(act('later', 'saved'), act('soon', 'interested')), NOW);
    expect(b.deadlines.map((t) => t.listing.id)).toEqual(['soon', 'later']);
    const committed = bucketActivity(all, mapOf(act('soon', 'registered')), NOW);
    expect(committed.deadlines).toEqual([]);
    expect(committed.going.map((t) => t.listing.id)).toEqual(['soon']);
  });

  it('asks about opened links instead of assuming a registration', () => {
    const b = bucketActivity(all, mapOf(act('soon', 'link_opened')), NOW);
    expect(b.unconfirmed.map((t) => t.listing.id)).toEqual(['soon']);
    expect(b.going).toEqual([]);
    expect(b.saved.map((t) => t.listing.id)).toEqual(['soon']);
  });

  it('asks "did you go?" for ended listings someone signed up for', () => {
    const b = bucketActivity(all, mapOf(act('past', 'registered'), act('later', 'completed')), NOW);
    expect(b.didYouGo.map((t) => t.listing.id)).toEqual(['past']);
    expect(b.completed.map((t) => t.listing.id)).toEqual(['later']);
    expect(b.upcoming).toEqual([]); // completed items don't show as upcoming
  });

  it('keeps cancelled listings out of deadlines and upcoming, and counts removed ones', () => {
    const b = bucketActivity(all, mapOf(act('off', 'saved'), act('gone', 'saved')), NOW);
    expect(b.deadlines).toEqual([]);
    expect(b.upcoming).toEqual([]);
    expect(b.saved.map((t) => t.listing.id)).toEqual(['off']);
    expect(b.missing).toBe(1);
  });

  it('upcoming uses the next uncancelled occurrence', () => {
    const series = listing('series', {
      startsAt: iso(NOW - 48 * H),
      occurrences: [
        { startsAt: iso(NOW + 10 * H), endsAt: null, note: null, cancelled: true },
        { startsAt: iso(NOW + 50 * H), endsAt: null, note: null, cancelled: false },
      ],
    });
    expect(nextStart(series, NOW)).toBe(NOW + 50 * H);
    const b = bucketActivity(
      [series, soon],
      mapOf(act('series', 'saved'), act('soon', 'saved')),
      NOW,
    );
    expect(b.upcoming.map((t) => t.listing.id)).toEqual(['series', 'soon']);
  });
});

describe('reminders', () => {
  const l = listing('l', {
    registrationDeadline: iso(NOW + 100 * H),
    startsAt: iso(NOW + 200 * H),
  });

  it('deadline reminders while deciding, a start reminder always', () => {
    const r = remindersFor({ listing: l, activity: act('l', 'saved') }, NOW);
    expect(r.map((x) => [x.key, x.at])).toEqual([
      ['l:deadline-2d', NOW + 52 * H],
      ['l:deadline-3h', NOW + 97 * H],
      ['l:start-1d', NOW + 176 * H],
    ]);
    const going = remindersFor({ listing: l, activity: act('l', 'registered') }, NOW);
    expect(going.map((x) => x.key)).toEqual(['l:start-1d']);
  });

  it('nothing in the past, when turned off, completed or cancelled', () => {
    const close = listing('c', { registrationDeadline: iso(NOW + 10 * H) });
    expect(
      remindersFor({ listing: close, activity: act('c', 'saved') }, NOW).map((x) => x.key),
    ).toEqual(['c:deadline-3h']);
    expect(
      remindersFor({ listing: l, activity: act('l', 'saved', { reminders: false }) }, NOW),
    ).toEqual([]);
    expect(remindersFor({ listing: l, activity: act('l', 'completed') }, NOW)).toEqual([]);
    const off = { ...l, status: 'cancelled' as const };
    expect(remindersFor({ listing: off, activity: act('l', 'saved') }, NOW)).toEqual([]);
  });

  it('allReminders is sorted soonest first', () => {
    const other = listing('o', { startsAt: iso(NOW + 30 * H) });
    const r = allReminders(
      [
        { listing: l, activity: act('l', 'saved') },
        { listing: other, activity: act('o', 'interested') },
      ],
      NOW,
    );
    expect(r[0]!.key).toBe('o:start-1d');
    expect([...r].sort((a, b) => a.at - b.at)).toEqual(r);
  });
});
