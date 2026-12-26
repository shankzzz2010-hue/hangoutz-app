import { aiPlanner } from '@kaki/shared';
import { useMemo } from 'react';

import type { Person, Place } from '@/lib/backend';
import { useFriendHearts, usePlaces } from '@/lib/queries';

/** One heart can be a favour to someone else; two of a kind is a taste. */
const ENOUGH = 2;

/**
 * What each friend likes, from the hearts they chose to share with you (ADR-077). Nobody ticks boxes
 * for them, and a friend who shares nothing simply has nothing here.
 */
export function tastesFrom(
  hearts: ReadonlyMap<string, readonly Person[]>,
  places: readonly Place[],
): Map<string, string[]> {
  const byId = new Map(places.map((p) => [p.id, p]));
  const count = new Map<string, Map<string, number>>();
  for (const [id, people] of hearts) {
    const p = byId.get(id);
    if (!p) continue;
    const words = [p.kind, p.category, ...p.tags, p.name].join(' ').toLowerCase();
    const fits = aiPlanner.LIKES.filter((l) => l.fits.test(words)).map((l) => l.key);
    for (const who of people) {
      const m = count.get(who.id) ?? new Map<string, number>();
      for (const k of fits) m.set(k, (m.get(k) ?? 0) + 1);
      count.set(who.id, m);
    }
  }
  return new Map(
    [...count].map(([id, m]) => [id, [...m].filter(([, n]) => n >= ENOUGH).map(([k]) => k)]),
  );
}

export function useFriendTastes() {
  const hearts = useFriendHearts();
  const places = usePlaces();
  return useMemo(
    () => tastesFrom(hearts.data ?? new Map(), places.data ?? []),
    [hearts.data, places.data],
  );
}
