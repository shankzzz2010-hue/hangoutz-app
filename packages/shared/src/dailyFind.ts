/**
 * Today's find on Home: a new place every day by itself, the same for everyone. The date chooses it,
 * so there is nothing to update, and no place comes back within REST days while there are enough.
 */
import { hashString } from './random.ts';

const REST = 45;
/** 28 December 2026. Every phone counts from the same day, so all of them agree on what came before. */
const FIRST = 20_815;
/** The day number in Singapore: it changes at midnight here, wherever the phone is. */
export const sgDay = (now: number): number => Math.floor((now + 8 * 3_600_000) / 86_400_000);

/** Each day every place draws a number from the date and its own id; the highest rested one wins. */
export function dailyFind<T extends { id: string }>(pool: readonly T[], day: number): T | null {
  if (!pool.length) return null;
  const rest = Math.min(REST, pool.length - 1);
  const recent: string[] = [];
  let pick: T = pool[0]!;
  for (let d = Math.min(FIRST, day); d <= day; d++) {
    let best = -1;
    for (const p of pool) {
      const n = hashString(`${d}/${p.id}`);
      if (n > best && !recent.includes(p.id)) {
        best = n;
        pick = p;
      }
    }
    recent.push(pick.id);
    if (recent.length > rest) recent.shift();
  }
  return pick;
}
