import { expect, it } from 'vitest';
import { missingMeals } from './gaps.ts';
import type { Stop } from './types.ts';

const s = (kind: Stop['kind'], start: string, end: string, category = 'activity') =>
  ({ kind, start, end, candidate: { category } }) as Stop;
const gaps = (...stops: Stop[]) => missingMeals({ stops, unfilled: [] });

it('points out a day with no lunch or dinner in it', () => {
  expect(gaps(s('activity', '10:00', '11:30'), s('activity', '12:50', '16:15'), s('meal', '16:30', '17:15'))).toEqual(['lunch']); // prettier-ignore
  expect(gaps(s('activity', '10:00', '12:00'), s('meal', '12:30', '13:30'), s('activity', '14:00', '22:00'))).toEqual(['dinner']); // prettier-ignore
  expect(gaps(s('activity', '17:00', '18:30'), s('activity', '19:00', '00:30'))).toEqual([
    'dinner',
  ]);
});
it('stays quiet when they eat, or the day is short', () => {
  expect(gaps(s('activity', '10:00', '12:00'), s('meal', '12:30', '13:30'))).toEqual([]);
  expect(gaps(s('activity', '14:00', '16:00'), s('activity', '16:30', '17:30'))).toEqual([]);
  expect(gaps(s('activity', '10:00', '12:00'), s('activity', '12:30', '14:00', 'restaurant'))).toEqual([]); // prettier-ignore
  expect(gaps()).toEqual([]);
});
