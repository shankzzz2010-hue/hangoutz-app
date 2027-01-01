import { aiPlanner, hashString, stayFor } from '@kaki/shared';

import { asCandidate } from '@/features/drafts/around';
import type { Place } from '@/lib/backend';

/** How long people usually stay, until they change it on the plan. */
const STAY: Partial<Record<aiPlanner.CandidateCategory, number>> = {
  restaurant: 75,
  food_court: 60,
  cafe: 60,
  park: 75,
  library: 60,
  cinema: 135,
};

/** A place as a stop. One we hold only as open map data says so, and is saved with its own pin. */
export function spotCandidate(p: Place, now: string): aiPlanner.Candidate | null {
  const c = asCandidate({ item: { kind: 'place', id: p.id }, place: p }, now);
  if (!c || !p.openData) return c;
  return {
    ...c,
    id: `overture:${p.id}`,
    provider: 'overture',
    about: null,
    cost: null,
    tags: [...(p.openKinds ?? [])],
    prov: { source: 'overture', sourceUrl: p.website ?? 'https://overturemaps.org', fetchedAt: now, status: 'estimated' }, // prettier-ignore
    attribution: aiPlanner.OPEN_ATTRIBUTION,
  };
}

/** The day in the order of the sidequests: nothing added, nothing moved, there and back. */
export const asDay = (cs: readonly aiPlanner.Candidate[]): aiPlanner.SharedDay => ({
  timeOfDay: 'any',
  stops: cs.slice(0, aiPlanner.MAX_SHARED).map((candidate) => ({
    // Never a meal: a meal waits for its own hour, and here one thing simply follows another.
    kind: 'activity',
    minutes: stayFor(candidate.name, candidate.category) ?? STAY[candidate.category] ?? 60,
    candidate,
  })),
});

/** When to set off if they did not say: soon if it is today and still early enough, else 10am. */
export function setOffAt(date: string, now: number): string {
  const sg = new Date(now + 8 * 3_600_000);
  const m = Math.ceil((sg.getUTCHours() * 60 + sg.getUTCMinutes() + 20) / 15) * 15;
  const today = date === sg.toISOString().slice(0, 10);
  const at = today && m > 600 && m < 1380 ? m : 600;
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
}
export const seedOf = (...parts: (string | number)[]) => hashString(parts.join('/'));
