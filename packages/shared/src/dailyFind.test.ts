import { expect, it } from 'vitest';

import { dailyFind, sgDay } from './dailyFind.ts';

const pool = Array.from({ length: 200 }, (_, i) => ({ id: `place-${i}` }));
it('is a different place every day, with none back within a month', () => {
  const year = Array.from({ length: 365 }, (_, i) => dailyFind(pool, 20_815 + i)!.id);
  year.forEach((id, i) => expect(year.slice(Math.max(0, i - 30), i)).not.toContain(id));
  expect(new Set(year).size).toBeGreaterThan(150);
});
it('is the same for everyone on a day, whatever order the list came in', () => {
  expect(dailyFind([...pool].reverse(), 20_900)).toEqual(dailyFind(pool, 20_900));
});
it('changes at midnight in Singapore', () => {
  const late = sgDay(Date.parse('2026-12-28T15:59:00Z'));
  expect(sgDay(Date.parse('2026-12-28T16:00:00Z'))).toBe(late + 1);
});
it('copes with few places, or none', () => {
  expect(dailyFind([], 1)).toBeNull();
  expect(dailyFind([{ id: 'a' }], 1)).toEqual({ id: 'a' });
  const two = [{ id: 'a' }, { id: 'b' }];
  expect(dailyFind(two, 20_820)!.id).not.toBe(dailyFind(two, 20_821)!.id);
});
