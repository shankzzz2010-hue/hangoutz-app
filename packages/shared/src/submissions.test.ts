import { describe, expect, it } from 'vitest';

import { listingSubmissionSchema, submissionSlug } from './schemas.ts';

const ok = {
  type: 'workshop',
  title: 'Screen printing basics',
  category: 'arts_culture',
  description: 'Learn to print your own tote bag. Materials provided.',
  organiserName: 'Print Collective',
  isOnline: false,
  locationName: 'Community studio',
  address: '1 Example Road',
  area: 'Rochor',
  lat: 1.3052,
  lng: 103.8556,
  startsAt: '2026-12-20T02:00:00.000Z',
  endsAt: '2026-12-20T05:00:00.000Z',
  registrationDeadline: null,
  priceType: 'paid',
  priceMin: 15,
  registrationUrl: 'https://example.org/signup',
  sourceUrl: '',
  minimumAge: null,
};
const issues = (v: object) =>
  listingSubmissionSchema
    .safeParse(v)
    .error?.issues.map((i) => `${i.path.join('.')}: ${i.message}`) ?? [];

describe('listingSubmissionSchema', () => {
  it('accepts a complete workshop and blanks optional links', () => {
    const r = listingSubmissionSchema.parse(ok);
    expect(r.sourceUrl).toBeNull();
    expect(r.title).toBe('Screen printing basics');
  });
  it('requires https links, a time, a location and a way to check it', () => {
    expect(issues({ ...ok, registrationUrl: 'http://x.org' })).toContain(
      'registrationUrl: Use a full link starting with https://',
    );
    expect(issues({ ...ok, registrationUrl: 'javascript:alert(1)' })).toHaveLength(1);
    expect(issues({ ...ok, startsAt: null })).toEqual(['startsAt: When is it?']);
    expect(issues({ ...ok, lat: null, lng: null, locationName: null })).toEqual([
      'locationName: Where is it?',
    ]);
    expect(issues({ ...ok, lat: null, lng: null, locationName: null, isOnline: true })).toEqual([]);
    expect(issues({ ...ok, registrationUrl: null })).toEqual([
      'sourceUrl: Add a link so people (and our reviewers) can check it',
    ]);
  });
  it('checks times, prices, places and titles', () => {
    expect(issues({ ...ok, endsAt: '2026-12-19T00:00:00.000Z' })).toEqual([
      'endsAt: Ends before it starts',
    ]);
    expect(issues({ ...ok, priceMin: null })).toEqual(['priceMin: How much?']);
    expect(issues({ ...ok, lat: 51.5, lng: -0.12 }).length).toBeGreaterThan(0); // not Singapore
    expect(issues({ ...ok, title: 'SAMPLE · Fake' })).toEqual(['title: That word is reserved']);
    expect(issues({ ...ok, type: 'place' }).length).toBe(1);
  });
});

describe('submissionSlug', () => {
  it('makes URL-safe slugs', () => {
    expect(submissionSlug('Screen Printing: Basics!', 'K3F9QA')).toBe(
      'screen-printing-basics-k3f9qa',
    );
    expect(submissionSlug('???', 'ab12')).toBe('listing-ab12');
    expect(submissionSlug('Café crawl', 'x1')).toBe('cafe-crawl-x1');
  });
});
