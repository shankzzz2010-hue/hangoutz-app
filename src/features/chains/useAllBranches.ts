import { useMemo } from 'react';

import type { ExploreJudged } from '@/features/explore/useExplore';
import type { Place } from '@/lib/backend';

import { useBranches, type At } from './chainIndex';

const NONE: ExploreJudged[] = [];
export const nameOf = (j: ExploreJudged) =>
  j.card.kind === 'place' && !j.card.name.startsWith('SAMPLE') ? j.card.name : null;

/** For a map: every branch of the businesses a list shows one of (ADR-111). */
export function useAllBranches(
  keys: readonly string[],
  at: At,
  on: boolean,
  known: readonly ExploreJudged[],
  judge: (found: readonly Place[], chosen?: boolean) => ExploreJudged[],
): ExploreJudged[] {
  const { branches } = useBranches(keys, at, on);
  return useMemo(() => {
    if (!branches.size) return NONE;
    const had = new Map(known.map((j) => [j.card.key, j]));
    const all = [...branches.values()].flat();
    const fresh = judge(all.filter((p) => !had.has(`place:${p.id}`)), true); // prettier-ignore
    return [...all.flatMap((p) => had.get(`place:${p.id}`) ?? []), ...fresh];
  }, [branches, known, judge]);
}
