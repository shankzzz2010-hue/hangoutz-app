import { aiPlanner, moodFit, moodIn } from '@kaki/shared';

import type { OpenRow } from '@/lib/backend/openPlaces';

/**
 * Every open place that gives this feeling, from the file on the device (ADR-103). A search by
 * activity never finds the Ten Courts of Hell for "spooky"; reading them all does.
 */
export function moodRows(rows: readonly OpenRow[], read: aiPlanner.VibeRead): OpenRow[] {
  const mood = moodIn(read);
  if (!mood) return [];
  return rows.filter((r) => moodFit(mood, r.name, r.kinds) && aiPlanner.stillThere(r));
}
