// GENERATED from packages/shared/src/aiplanner/gaps.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * A day that runs through lunch or dinner with nothing to eat in it. Only pointed out, with a button
 * to add one: a stop nobody asked for is never put in.
 */
import type { Plan } from './types.ts';

export type MissingMeal = 'lunch' | 'dinner';
const WINDOWS: ReadonlyArray<{
  meal: MissingMeal;
  from: string;
  to: string;
  eatenBy: [string, string];
}> = [
  { meal: 'lunch', from: '11:30', to: '14:00', eatenBy: ['10:30', '15:00'] },
  { meal: 'dinner', from: '18:00', to: '20:30', eatenBy: ['17:00', '21:30'] },
];

export function missingMeals(plan: Pick<Plan, 'stops' | 'unfilled'>): MissingMeal[] {
  const first = plan.stops[0];
  const last = plan.stops.at(-1);
  if (!first || !last || plan.stops.length < 2) return [];
  // Past midnight reads as "00:30": the day ran through dinner all the same.
  const end = last.end < first.start ? '23:59' : last.end;
  return WINDOWS.filter(
    (w) =>
      first.start <= w.from &&
      end >= w.to &&
      !plan.stops.some(
        (s) =>
          (s.kind === 'meal' || /^(restaurant|food_court)$/.test(s.candidate.category)) &&
          s.start >= w.eatenBy[0] &&
          s.start <= w.eatenBy[1],
      ),
  ).map((w) => w.meal);
}
