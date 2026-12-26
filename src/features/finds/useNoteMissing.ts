import { useEffect } from 'react';

import { backend } from '@/lib/backend';

const told = new Set<string>();

/**
 * A search that found nothing goes on Radar's "missing" list: the words and a count, never who
 * typed them. Waits until typing has stopped, and says each thing once a visit.
 */
export function useNoteMissing(words: string | null): void {
  const w = words?.trim().toLowerCase() ?? '';
  useEffect(() => {
    if (w.length < 4 || told.has(w)) return;
    const t = setTimeout(() => {
      told.add(w);
      backend.finds.missing(w);
    }, 2_500);
    return () => clearTimeout(t);
  }, [w]);
}
