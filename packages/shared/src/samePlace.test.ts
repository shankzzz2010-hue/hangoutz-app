import { describe, expect, it } from 'vitest';

import { samePlace } from './samePlace.ts';

const at = (name: string, lat = 1.3, lng = 103.8) => ({ name, lat, lng });

describe('samePlace', () => {
  it.each([
    ["Han's Cafe", 'Hans Cafe'],
    ['Lao Si Chuan Restaurant', 'Lao Si Chuan'],
    ['MoMiJi Cafe', 'MoMiJi Cafe & Cake House'],
    ['Mensho', 'Mensho Restaurant'],
  ])('accepts %s as %s', (a, b) => expect(samePlace(at(a), at(b))).toBe(true));

  it.each([
    ['Lao Si Chuan Restaurant', 'Voyage Patisserie'],
    ['Cafe', 'Han Cafe'],
    ['Old Seng Choong', 'Seng Choong Motors'],
    ['Mensho', 'Mensho Tokyo Ramen'],
  ])('refuses %s for %s', (a, b) => expect(samePlace(at(a), at(b))).toBe(false));

  it('refuses the same name down the road', () =>
    expect(samePlace(at('Old Seng Choong'), at('Old Seng Choong', 1.301))).toBe(false));
});
