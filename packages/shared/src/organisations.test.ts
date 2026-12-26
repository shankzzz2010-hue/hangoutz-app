import { describe, expect, it } from 'vitest';

import {
  groupLinksByListing,
  ORGANISATION_RELATIONS,
  organisationInitials,
  RELATION_GROUPS,
  SAMPLE_ORGANISATION_LINKS,
  SAMPLE_ORGANISATIONS,
} from './organisations.ts';
import { SAMPLE_LISTINGS } from './sampleListings.ts';

describe('sample organisations', () => {
  it('are always labelled and never pretend to be the real organisation', () => {
    for (const o of SAMPLE_ORGANISATIONS) {
      expect(o.name.startsWith('SAMPLE · ')).toBe(true);
      expect(o.slug.startsWith('sample-')).toBe(true);
      expect(o.description).toMatch(/not run by, affiliated with or endorsed by/);
    }
  });
  it('put every community club in a planning area, and allow several per area', () => {
    const clubs = SAMPLE_ORGANISATIONS.filter((o) => o.kind === 'community_club');
    expect(clubs.every((c) => c.planningArea)).toBe(true);
    expect(clubs.filter((c) => c.planningArea === 'Bukit Batok').length).toBeGreaterThan(1);
  });
  it('link only to sample listings and sample organisations, once each', () => {
    const keys = SAMPLE_ORGANISATION_LINKS.map(
      (l) => `${l.listingSlug}|${l.organisationId}|${l.relation}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of SAMPLE_ORGANISATION_LINKS) {
      expect(SAMPLE_LISTINGS.some((s) => s.slug === l.listingSlug)).toBe(true);
      expect(SAMPLE_ORGANISATIONS.some((o) => o.id === l.organisationId)).toBe(true);
    }
  });
  it('name a sample listing organiser only where its organiser name says so', () => {
    for (const l of SAMPLE_ORGANISATION_LINKS.filter((x) => x.relation === 'organiser')) {
      const listing = SAMPLE_LISTINGS.find((s) => s.slug === l.listingSlug)!;
      const o = SAMPLE_ORGANISATIONS.find((x) => x.id === l.organisationId)!;
      expect(listing.organiserName).toBe(o.name);
    }
  });
  it('show one listing with several organisations without duplicating it', () => {
    const clean = SAMPLE_ORGANISATION_LINKS.filter(
      (l) => l.listingSlug === 'sample-beach-clean-up',
    );
    expect(clean.map((l) => l.relation).sort()).toEqual(['promoted_by', 'supported_by']);
    expect(SAMPLE_LISTINGS.filter((s) => s.slug === 'sample-beach-clean-up')).toHaveLength(1);
  });
});

describe('groupLinksByListing', () => {
  it('lists each listing once, strongest relation first', () => {
    const g = groupLinksByListing([
      { listingId: 'a', relation: 'promoted_by', confirmed: true },
      { listingId: 'b', relation: 'partner', confirmed: true },
      { listingId: 'a', relation: 'organiser', confirmed: true },
      { listingId: 'a', relation: 'organiser', confirmed: true },
    ]);
    expect(g).toHaveLength(2);
    expect(g.find((x) => x.listingId === 'a')!.relations.map((r) => r.relation)).toEqual([
      'organiser',
      'promoted_by',
    ]);
  });
  it('page sections cover every relation exactly once', () => {
    const all = RELATION_GROUPS.flatMap((g) => g.relations).sort();
    expect(all).toEqual([...ORGANISATION_RELATIONS].sort());
  });
});

describe('organisationInitials', () => {
  it('drops the sample label and small words', () => {
    expect(organisationInitials('SAMPLE · Youth Corps Singapore')).toBe('YC');
    expect(organisationInitials('National Council of Social Service')).toBe('NC');
    expect(organisationInitials('EduHopeSG')).toBe('E');
  });
});

import { heartTap, listingHearted } from './opportunities.ts';

describe('listing hearts', () => {
  it('are the interested state, not a separate store', () => {
    expect(listingHearted(null)).toBe(false);
    expect(listingHearted('saved')).toBe(false);
    expect(listingHearted('interested')).toBe(true);
    expect(listingHearted('registered')).toBe(true);
    expect(heartTap(null, true)).toBe('interested');
    expect(heartTap('saved', true)).toBe('interested');
    expect(heartTap('interested', false)).toBeNull();
  });
  it('never erase a registration or application', () => {
    expect(heartTap('registered', false)).toBe('keep');
    expect(heartTap('applied', false)).toBe('keep');
    expect(heartTap('completed', true)).toBe('keep');
  });
});
