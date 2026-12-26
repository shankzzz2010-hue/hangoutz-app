import { describe, expect, it } from 'vitest';

import { PLACE_KINDS, suggestKind, themeOfKind } from './placeKinds.ts';

describe('place kinds', () => {
  it('suggest a kind from what a record says', () => {
    const k = (name: string, category = 'other', description = '') =>
      suggestKind({ name, category, description, tags: [] });
    expect(k('Old Airport Road Food Centre')).toBe('hawker');
    expect(k('Allotment Garden @ HortPark', 'outdoor')).toBe('allotment');
    expect(k('Sun Plaza Park', 'outdoor')).toBe('park');
    expect(k('Old Supreme Court')).toBe('historic');
    expect(k('Boulder Planet', 'sport', 'Bouldering gym')).toBe('climbing');
    expect(k('28 HongKong Street', 'other', 'Bar. Adults only.')).toBe('bar');
    expect(themeOfKind('climbing')).toBe('active');
    expect(themeOfKind('nope')).toBeNull();
  });
});
