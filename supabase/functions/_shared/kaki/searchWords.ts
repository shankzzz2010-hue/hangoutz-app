// GENERATED from packages/shared/src/searchWords.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * What an Explore search means before any name is looked up (ADR-074): "free things to do this
 * weekend", "rainy day" and "badmintn" are ordinary ways to ask, and none of them is in a name.
 */
import { ACTIVITIES } from './activities.ts';

export type SearchWords = {
  /** What is left to look for, or '' when the rest said it all. */
  rest: string;
  /** Singapore dates, both included: only things on in between. */
  days: { from: string; to: string } | null;
  free: boolean;
  indoors: boolean;
  /** "Events", "what's on": things with a date, not places. */
  events: boolean;
};

const plus = (d: string, n: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const FILLER =
  /\b(?:(?:fun |cool |nice )?(?:things|stuff|something|anything|places|somewhere) to (?:do|go|see|visit)|(?:things|stuff|something|somewhere) (?:fun|cool|nice)|ideas?|activities|activity|in singapore|singapore|for a|on a|a|the|on|for|during|when it'?s|when it)\b/g;

export function readSearch(query: string, today: string): SearchWords {
  let q = ` ${query.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim()} `;
  const take = (re: RegExp) => {
    const had = re.test(q);
    q = q.replace(re, ' ');
    return had;
  };
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const saturday = dow === 0 ? plus(today, -1) : plus(today, 6 - dow);
  let days: SearchWords['days'] = null;
  if (take(/\bnext weekend\b/)) days = { from: plus(saturday, 7), to: plus(saturday, 8) };
  else if (take(/\b(?:this |the )?weekends?\b/))
    days = { from: saturday < today ? today : saturday, to: plus(saturday, 1) };
  else if (take(/\b(?:today|tonight|now|right now)\b/)) days = { from: today, to: today };
  else if (take(/\b(?:tomorrow|tmr)\b/)) days = { from: plus(today, 1), to: plus(today, 1) };
  else if (take(/\bthis week\b/)) days = { from: today, to: plus(today, dow === 0 ? 0 : 7 - dow) };
  const indoors = take(/\b(?:rainy ?days?|rain(?:ing|y|s)?|wet weather|indoors?|aircon)\b/);
  const free = take(/\b(?:for free|free entry|free)\b(?! ?(?:diving|dive|running|weights?))/);
  const events = take(/\b(?:what'?s on|whats on|events?|happenings?)\b/);
  const any = !!days || indoors || free || events;
  const rest = (any ? q.replace(FILLER, ' ') : q)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(any ? /^(?:in|at|near|around)\s+/ : /^$/, '');
  return { rest, days, free, indoors, events };
}

/** One slip apart: a letter missing, extra, wrong, or two swapped. */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let two: number[] = [];
  let one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j]! + 1, row[j - 1]! + 1, one[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, two[j - 2]! + 1);
      row.push(v);
    }
    two = one;
    one = row;
  }
  return one[b.length]!;
}

const wordsOf = (s: string) => s.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
const COMMON = new Set(ACTIVITIES.flatMap((a) => wordsOf(`${a.label} ${a.words.replace(/[^a-z]+/gi, ' ')}`))); // prettier-ignore

/**
 * "Badmintn" to "badminton": each word nothing here knows becomes the nearest one that is. Null when
 * every word is known already or nothing is close. The caller says what it searched for instead.
 */
export function fixSpelling(query: string, names: Iterable<string>): string | null {
  const known = new Map<string, number>();
  for (const n of names) for (const w of wordsOf(n)) known.set(w, (known.get(w) ?? 0) + 1);
  for (const w of COMMON) known.set(w, (known.get(w) ?? 0) + 1000);
  let changed = false;
  const out = query.trim().split(/\s+/).map((word) => {
    const w = word.toLowerCase();
    if (w.length < 5 || known.has(w)) return word;
    const max = w.length >= 8 ? 2 : 1;
    let best: { w: string; d: number; n: number } | null = null;
    for (const [k, n] of known) {
      const d = slips(w, k, max);
      if (d <= max && (!best || d < best.d || (d === best.d && n > best.n))) best = { w: k, d, n };
    }
    if (!best) return word;
    changed = true;
    return best.w;
  }); // prettier-ignore
  return changed ? out.join(' ') : null;
}
