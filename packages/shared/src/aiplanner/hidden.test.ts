import { describe, expect, it } from 'vitest';

import { isHidden, type HiddenPlace } from './hidden.ts';
import { tasteFrom } from './rank.ts';
import { retrieveForSlot } from './retrieve.ts';
import type { Candidate, Slot } from './types.ts';

const at = { lat: 1.33, lng: 103.74 };
const cand = (id: string, name: string, more: Partial<Candidate> = {}) =>
  ({
    id,
    name,
    provider: 'catalogue',
    providerId: id,
    category: 'library',
    ...at,
    address: null,
    cuisine: [],
    foundFor: 'Library',
    prov: { source: 'catalogue', sourceUrl: null, fetchedAt: '', status: 'verified' },
    ...more,
  }) as Candidate;
const slot = (s: Partial<Slot> = {}): Slot => ({
  id: 's',
  order: 0,
  kind: 'activity',
  containerHardness: 'soft',
  userRequested: true,
  title: 'Library',
  ...s,
});
const one: HiddenPlace = { id: 'catalogue:a', name: 'Quiet Library', ...at };

describe('Not for me', () => {
  it('refuses the place itself, our copy of it, and the same place from Google', () => {
    expect(isHidden(cand('catalogue:a', 'x'), slot(), [one])).toBe(true);
    expect(
      isHidden(cand('google_places:1', 'x', { catalogueId: 'catalogue:a' }), slot(), [one]),
    ).toBe(true);
    expect(isHidden(cand('google_places:1', 'Quiet Library'), slot(), [one])).toBe(true);
    expect(isHidden(cand('google_places:2', 'Quiet Library', { lat: 1.4 }), slot(), [one])).toBe(
      false,
    );
  });
  it('lets someone ask for it by name', () => {
    expect(
      isHidden(cand('catalogue:a', 'Quiet Library'), slot({ venue: 'Quiet Library' }), [one]),
    ).toBe(false);
  });
  it('hides a whole kind, unless they ask for that kind', () => {
    const kind = [{ ...one, kind: 'Library' }];
    expect(isHidden(cand('catalogue:a', 'x'), slot({ title: 'somewhere calm' }), kind)).toBe(true);
    expect(isHidden(cand('catalogue:a', 'x'), slot(), kind)).toBe(false);
  });
  it('never comes back from a search', async () => {
    const got = await retrieveForSlot(slot(), null, at, {
      google: null,
      catalogue: async () => [
        cand('catalogue:a', 'Quiet Library'),
        cand('catalogue:b', 'Loud Library', { lat: 1.334 }),
      ],
      osm: null,
      fetchedAt: '',
      hidden: [one],
    });
    expect([...got.inside, ...got.relaxed, ...got.otherHere].map((c) => c.id)).toEqual([
      'catalogue:b',
    ]);
  });
  it('counts strongly against others like it, at once', () => {
    expect(tasteFrom([{ action: 'hidden', tags: ['library'] }]).get('library')).toBe(-1);
    expect(tasteFrom([{ action: 'swapped', tags: ['library'] }]).size).toBe(0);
  });
});
