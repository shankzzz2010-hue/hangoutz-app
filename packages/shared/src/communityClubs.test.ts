import { describe, expect, it } from 'vitest';

import { COMMUNITY_CLUBS } from './communityClubs.ts';

describe('Community Clubs from People’s Association open data (ADR-040)', () => {
  it('has one record per club, with unique ids and slugs', () => {
    expect(COMMUNITY_CLUBS.length).toBeGreaterThan(100);
    expect(new Set(COMMUNITY_CLUBS.map((c) => c.id)).size).toBe(COMMUNITY_CLUBS.length);
    expect(new Set(COMMUNITY_CLUBS.map((c) => c.slug)).size).toBe(COMMUNITY_CLUBS.length);
    expect(new Set(COMMUNITY_CLUBS.map((c) => c.name)).size).toBe(COMMUNITY_CLUBS.length);
  });

  it('keeps only real Community Clubs, without dataset building-works markers', () => {
    for (const c of COMMUNITY_CLUBS) {
      expect(c.name).toMatch(/\bCC\b/);
      expect(c.name).not.toMatch(/SAMPLE|U\/C|Pend|Till|PAssion/i);
    }
  });

  it('places each in Singapore with a slug, address and only onePA links', () => {
    for (const c of COMMUNITY_CLUBS) {
      expect(c.slug).toMatch(/^cc-[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(c.lat).toBeGreaterThan(1.15);
      expect(c.lat).toBeLessThan(1.48);
      expect(c.lng).toBeGreaterThan(103.6);
      expect(c.lng).toBeLessThan(104.05);
      expect(c.planningArea).toBeTruthy();
      expect(c.address.length).toBeGreaterThan(5);
      if (c.postalCode) expect(c.postalCode).toMatch(/^\d{6}$/);
      if (c.websiteUrl) expect(c.websiteUrl).toMatch(/^https:\/\/www\.onepa\.gov\.sg\//);
    }
  });
});
