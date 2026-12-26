import type { OpeningHours } from '@kaki/shared';

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
type DayKey = (typeof DAY_KEYS)[number];

/**
 * Opening hours as one short line per day, easy for a non-technical editor:
 *   "08:00-22:00"   "11:00-14:30, 17:30-22:00"   "closed"   "" (unknown)
 * Ranges may run past midnight ("18:00-02:00").
 */
export function hoursToText(h: OpeningHours | null): Record<DayKey, string> {
  const out = {} as Record<DayKey, string>;
  for (const d of DAY_KEYS) {
    const ranges = h?.[d];
    out[d] =
      ranges === undefined
        ? ''
        : ranges.length === 0
          ? 'closed'
          : ranges.map(([a, b]) => `${a}-${b}`).join(', ');
  }
  return out;
}

const RANGE = /^(\d{1,2}):?(\d{2})\s*[-–]\s*(\d{1,2}):?(\d{2})$/;
const pad = (h: string, m: string) => `${h.padStart(2, '0')}:${m}`;

export function textToHours(t: Record<DayKey, string>): {
  hours: OpeningHours | null;
  error: string | null;
} {
  const hours: Record<string, [string, string][]> = {};
  for (const d of DAY_KEYS) {
    const v = (t[d] ?? '').trim().toLowerCase();
    if (!v) continue;
    if (v === 'closed') {
      hours[d] = [];
      continue;
    }
    const ranges: [string, string][] = [];
    for (const part of v.split(',')) {
      const m = RANGE.exec(part.trim());
      if (!m || Number(m[1]) > 24 || Number(m[3]) > 24 || Number(m[2]) > 59 || Number(m[4]) > 59) {
        return {
          hours: null,
          error: `${d.toUpperCase()}: "${part.trim()}" should look like 08:00-22:00`,
        };
      }
      ranges.push([pad(m[1]!, m[2]!), pad(m[3]!, m[4]!)]);
    }
    hours[d] = ranges;
  }
  return { hours: Object.keys(hours).length ? (hours as OpeningHours) : null, error: null };
}
