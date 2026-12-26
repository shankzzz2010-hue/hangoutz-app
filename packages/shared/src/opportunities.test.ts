import { describe, expect, it } from 'vitest';

import {
  deadlineLabel,
  eligibilityLabel,
  listingFreshness,
  nextStates,
  priceLabel,
  whenLabel,
  type ListingTiming,
} from './opportunities.ts';

// Tue 8 Dec 2026, 10:00 AM in Singapore.
const NOW = Date.parse('2026-12-08T02:00:00Z');
const h = (n: number) => new Date(NOW + n * 3_600_000).toISOString();
const base: ListingTiming = {
  type: 'event',
  status: 'published',
  startsAt: null,
  endsAt: null,
  registrationOpensAt: null,
  registrationDeadline: null,
  verifiedAt: h(-24),
};

describe('listingFreshness', () => {
  it('an event with no dates says so, not "Ongoing"', () => {
    expect(listingFreshness(base, NOW).label).toBe('Dates to be confirmed');
    expect(listingFreshness({ ...base, type: 'volunteering' }, NOW).label).toBe('Ongoing');
  });
  it('cancelled wins over everything', () => {
    expect(listingFreshness({ ...base, status: 'cancelled', startsAt: h(5) }, NOW).state).toBe(
      'cancelled',
    );
  });
  it('a past event without an end is completed a few hours after it starts', () => {
    expect(listingFreshness({ ...base, startsAt: h(-2) }, NOW).state).toBe('happening_now');
    expect(listingFreshness({ ...base, startsAt: h(-4) }, NOW).state).toBe('completed');
  });
  it('a programme with a start but no end is not marked completed', () => {
    const p = { ...base, type: 'programme' as const, startsAt: h(-500) };
    expect(listingFreshness(p, NOW).state).toBe('always_open');
  });
  it('registration windows', () => {
    expect(listingFreshness({ ...base, registrationOpensAt: h(48) }, NOW).label).toBe(
      'Registration opens 10 Dec',
    );
    expect(listingFreshness({ ...base, registrationDeadline: h(-1) }, NOW).state).toBe(
      'registration_closed',
    );
    expect(listingFreshness({ ...base, registrationDeadline: h(30) }, NOW).state).toBe(
      'closing_soon',
    );
    expect(listingFreshness({ ...base, registrationDeadline: h(24 * 10) }, NOW).state).toBe('open');
  });
  it('places are simply open', () => {
    expect(listingFreshness({ ...base, type: 'place' }, NOW).label).toBe('Open to all');
  });
  it('flags listings not verified recently, without replacing their state', () => {
    const f = listingFreshness({ ...base, startsAt: h(48), verifiedAt: h(-24 * 100) }, NOW);
    expect(f.state).toBe('upcoming');
    expect(f.needsVerification).toBe(true);
    expect(listingFreshness({ ...base, verifiedAt: null }, NOW).needsVerification).toBe(true);
    expect(listingFreshness(base, NOW, 0.5).needsVerification).toBe(true);
  });
});

describe('labels', () => {
  it('deadlines in Singapore time', () => {
    expect(deadlineLabel('2026-12-08T15:59:00Z', NOW)).toBe('Closes today, 11:59 PM');
    expect(deadlineLabel('2026-12-08T16:30:00Z', NOW)).toBe('Closes tomorrow, 12:30 AM');
    expect(deadlineLabel(h(24 * 5), NOW)).toBe('Closes in 5 days');
    expect(deadlineLabel(h(24 * 30), NOW)).toBe('Closes 7 Jan');
    expect(deadlineLabel(h(-24 * 5), NOW)).toBe('Closed 3 Dec');
  });
  it('prices', () => {
    expect(priceLabel('free', null, null)).toBe('Free');
    expect(priceLabel('paid', 10, 20)).toBe('$10–$20');
    expect(priceLabel('paid', 12, 12)).toBe('$12');
    expect(priceLabel('paid', 7.5, null)).toBe('$7.50');
    expect(priceLabel('paid', null, 30)).toBe('Up to $30');
    expect(priceLabel('donation', null, null)).toBe('Pay what you can');
    expect(priceLabel(null, null, null)).toBeNull();
  });
  it('eligibility', () => {
    expect(eligibilityLabel(13, 18)).toBe('Ages 13–18');
    expect(eligibilityLabel(18, null)).toBe('18+');
    expect(eligibilityLabel(null, 25)).toBe('Up to 25');
    expect(eligibilityLabel(null, null, ' Singapore residents ')).toBe('Singapore residents');
    expect(eligibilityLabel(null, null)).toBeNull();
  });
  it('when', () => {
    expect(whenLabel({ ...base, startsAt: '2026-12-12T06:00:00Z' }, NOW)).toBe(
      'Sat 12 Dec · 2:00 PM',
    );
    expect(
      whenLabel({ ...base, startsAt: '2026-12-12T06:00:00Z', endsAt: '2026-12-14T06:00:00Z' }, NOW),
    ).toBe('12 Dec – 14 Dec');
    // A whole Singapore day shows the date only.
    expect(
      whenLabel({ ...base, startsAt: '2026-12-30T16:00:00Z', endsAt: '2026-12-31T15:59:00Z' }, NOW),
    ).toBe('Thu 31 Dec');
    expect(whenLabel({ ...base, registrationDeadline: h(24 * 5) }, NOW)).toBe('Closes in 5 days');
    expect(whenLabel(base, NOW)).toBeNull();
  });
});

describe('participation', () => {
  it('never jumps to registered or accepted without the person choosing it', () => {
    expect(nextStates(null)).toEqual(['saved', 'interested']);
    expect(nextStates('link_opened')).toContain('registered');
    expect(nextStates('saved')).not.toContain('accepted');
    expect(nextStates('completed')).toEqual([]);
  });
});
