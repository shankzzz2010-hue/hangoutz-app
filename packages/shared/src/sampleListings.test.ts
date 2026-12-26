import { describe, expect, it } from 'vitest';

import { INTERESTS } from './interests.ts';
import { CATEGORIES, listingFreshness, OPPORTUNITY_TYPES } from './opportunities.ts';
import { SAMPLE_LISTINGS, sampleTimes, sgDayAt } from './sampleListings.ts';

const NOW = Date.parse('2026-12-08T02:00:00Z'); // Tue 10:00 AM in Singapore
const interestKeys = new Set(INTERESTS.map((i) => i.key));

describe('SAMPLE_LISTINGS', () => {
  it('can never pass for real listings', () => {
    for (const s of SAMPLE_LISTINGS) {
      expect(s.title.startsWith('SAMPLE · '), s.slug).toBe(true);
      expect(s.organiserName, s.slug).toMatch(/^(Sample |SAMPLE · )/);
      expect(s.slug.startsWith('sample-'), s.slug).toBe(true);
      if (s.registrationUrl) expect(s.registrationUrl).toMatch(/^https:\/\/example\.org\//);
      // Never shown as a verified organiser.
      expect(['admin', 'community']).toContain(s.sourceType);
    }
  });

  it('have unique ids and slugs, and valid categories, tags and types', () => {
    expect(new Set(SAMPLE_LISTINGS.map((s) => s.id)).size).toBe(SAMPLE_LISTINGS.length);
    expect(new Set(SAMPLE_LISTINGS.map((s) => s.slug)).size).toBe(SAMPLE_LISTINGS.length);
    const cats = new Set<string>(CATEGORIES.map((c) => c.key));
    for (const s of SAMPLE_LISTINGS) {
      expect(cats.has(s.category), s.slug).toBe(true);
      for (const t of s.tags) expect(interestKeys.has(t), `${s.slug}: ${t}`).toBe(true);
      expect(s.description.length).toBeGreaterThanOrEqual(10);
    }
    // Every listing type is represented, so demo mode shows them all.
    expect(new Set(SAMPLE_LISTINGS.map((s) => s.type))).toEqual(
      new Set(OPPORTUNITY_TYPES.filter((t) => t !== 'opportunity')),
    );
  });

  it('give every sample project roles, and only projects', () => {
    for (const s of SAMPLE_LISTINGS) {
      expect(s.type === 'project', s.slug).toBe(s.project !== undefined);
      if (!s.project) continue;
      expect(s.project.roles.length).toBeGreaterThanOrEqual(1);
      expect(s.project.roles.length).toBeLessThanOrEqual(12);
      for (const r of s.project.roles) {
        expect(r.slots).toBeGreaterThanOrEqual(1);
        expect(r.skills.length).toBeLessThanOrEqual(10);
      }
    }
  });

  it('respect the database constraints', () => {
    for (const s of SAMPLE_LISTINGS) {
      const t = sampleTimes(s.timing, NOW);
      if (t.startsAt && t.endsAt) expect(t.endsAt >= t.startsAt, s.slug).toBe(true);
      if (t.registrationOpensAt && t.registrationDeadline)
        expect(t.registrationDeadline >= t.registrationOpensAt, s.slug).toBe(true);
      if (s.priceMin !== null && s.priceMax !== null)
        expect(s.priceMax).toBeGreaterThanOrEqual(s.priceMin);
      if (s.minimumAge !== null && s.maximumAge !== null)
        expect(s.maximumAge).toBeGreaterThanOrEqual(s.minimumAge);
      if (s.lat !== null) expect(s.lat).toBeGreaterThan(1.15);
    }
  });

  it('show a spread of freshness states', () => {
    const states = new Set(
      SAMPLE_LISTINGS.map(
        (s) =>
          listingFreshness(
            { ...s, ...sampleTimes(s.timing, NOW), status: s.status, verifiedAt: null },
            NOW,
          ).state,
      ),
    );
    for (const st of [
      'closing_soon',
      'open',
      'registration_not_open',
      'completed',
      'cancelled',
      'always_open',
    ])
      expect(states.has(st as never), st).toBe(true);
  });

  it('anchors offsets to Singapore days', () => {
    // 10:00 AM Singapore on 8 Dec is 02:00 UTC; tomorrow 7 PM Singapore is 11:00 UTC on 9 Dec.
    expect(new Date(sgDayAt(NOW, 1, 19)).toISOString()).toBe('2026-12-09T11:00:00.000Z');
    expect(new Date(sgDayAt(NOW, 0, 0)).toISOString()).toBe('2026-12-07T16:00:00.000Z');
  });
});
