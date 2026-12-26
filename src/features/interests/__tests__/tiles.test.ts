import { INTERESTS } from '@kaki/shared';

import type { Place } from '@/lib/backend';

import { firstTiles, moreTiles, OWN, putFirst, slideIn } from '../tileGrid';

const unique = (o: readonly string[]) => new Set(o).size === o.length;

describe('interest tiles', () => {
  it.each([3, 4, 5, 6])('slide in as whole rows of %i, so nothing seen changes column', (cols) => {
    const order = firstTiles([], cols, 'teen');
    expect(order.length).toBeGreaterThanOrEqual(24);
    expect(order.length % cols).toBe(0);
    const at = order.indexOf('studying');
    expect(at).toBeGreaterThanOrEqual(0);
    const next = slideIn(order, 'studying', cols, 'teen');
    expect(next.added.length).toBeGreaterThanOrEqual(4);
    expect(next.added.length).toBeLessThanOrEqual(6);
    expect(next.added.length % cols).toBe(0);
    expect(unique(next.order)).toBe(true);
    order.forEach((k, i) => expect(next.order.indexOf(k) % cols).toBe(i % cols));
    // Right after it: the first new tile starts the very next row.
    expect(next.order.indexOf(next.added[0]!)).toBe((Math.floor(at / cols) + 1) * cols);
  });

  it('keeps going from tile to tile without repeating any', () => {
    let order = firstTiles([], 3, 'adult');
    for (let i = 0; i < 40; i++) {
      const pick = order[(i * 7) % order.length]!;
      order = slideIn(order, pick, 3, 'adult').order;
      expect(unique(order)).toBe(true);
    }
    for (let i = 0; i < 30; i++) order = moreTiles(order, 9, 3, 'adult');
    expect(new Set(order)).toEqual(new Set(INTERESTS.map((x) => x.key)));
  });

  it('puts what someone typed at the top, next to what is close to it', () => {
    const order = putFirst(firstTiles([], 3, 'teen'), `${OWN}mechanical keyboards`, 3, 'teen');
    expect(order[0]).toBe(`${OWN}mechanical keyboards`);
    expect(unique(order)).toBe(true);
    expect(order.length % 3).toBe(0);
  });
});
