// GENERATED from packages/shared/src/aiplanner/spelling.ts by scripts/sync-functions-shared.mjs. Do not edit.
/** spelling: the closest word to a slip. "Boling" is as near to "boxing" as to "bowling", and is bowling. */
import { ACTIVITIES, ACTIVITY_BY_KEY } from '../activities.ts';
import { guessActivity, type Guess } from '../guess.ts';
import { distance } from './read.ts';

const WORDS = new Map<string, string>();
for (const a of ACTIVITIES)
  for (const w of `${a.label.toLowerCase()} ${a.words}`.match(/[a-z]{5,}/g) ?? [])
    if (!WORDS.has(w)) WORDS.set(w, a.key);

/** Every letter typed is in the word, in the order it was typed. */
const inOrder = (typed: string, word: string) => {
  let i = 0;
  for (const l of word) if (l === typed[i]) i++;
  return i === typed.length;
};

/** What `guessActivity()` makes of it, with the closest spelling when a slip fits two words. */
export function heardAs(text: string): Guess | null {
  const g = guessActivity(text);
  if (!g?.meant) return g;
  const score = (w: string) => distance(g.heard, w) * 2 + (inOrder(g.heard, w) ? 0 : 1);
  let meant = g.meant;
  for (const w of WORDS.keys()) if (score(w) < score(meant)) meant = w;
  const activity = ACTIVITY_BY_KEY.get(WORDS.get(meant) ?? '');
  return activity && meant !== g.meant ? { ...g, activity, meant } : g;
}
