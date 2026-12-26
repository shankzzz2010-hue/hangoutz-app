// GENERATED from packages/shared/src/profanity.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The profanity filter (founder rule, 2026-12-08: no vulgarities anywhere). One list, used by the
 * app (zod schemas, so people see the problem before sending) and by the database (generated into
 * a migration by scripts/build-profanity-sql.mts, so nothing gets past the API either). Keep the
 * two in step: edit this file, then run `pnpm profanity:sql` and apply the new migration.
 *
 * How text is checked:
 * 1. Lower-cased, `*` dropped ("f*ck"), split into words. Plain numbers are ignored. In words with
 *    letters, look-alikes become letters (`@` a, `$` s, `0` o, `1` i, `3` e, `4` a, `5` s, `7` t,
 *    `!` i) and a letter repeated three or more times counts once ("fuuuck").
 * 2. Runs of three or more single-letter words are joined ("f u c k").
 * 3. A word is blocked if it is in WORDS, or contains anything in ROOTS. Short or ambiguous terms
 *    live in WORDS so "class", "Scunthorpe"-style names and "assess" are not caught.
 *
 * 4. ALLOWED_NAMES (real place names) are taken out first.
 *
 * Report forms deliberately skip the filter, so people can quote what they are reporting.
 */

/** Matched as whole words only. */
export const PROFANE_WORDS = [
  // English
  'ass',
  'arse',
  'asses',
  'bastard',
  'bastards',
  'bitch',
  'bitches',
  'bollocks',
  'boner',
  'cock',
  'cocks',
  'coon',
  'damnit',
  'dick',
  'dicks',
  'dildo',
  'fag',
  'fags',
  'fuk',
  'fck',
  'fcuk',
  'jizz',
  'kys',
  'milf',
  'nigga',
  'niggas',
  'porn',
  'prick',
  'pricks',
  'pussy',
  'retard',
  'retards',
  'shag',
  'slut',
  'sluts',
  'spastic',
  'stfu',
  'tit',
  'tits',
  'titty',
  'twat',
  'wank',
  'wanker',
  'whore',
  'whores',
  'wtf',
  // Singlish, Malay and Hokkien vulgarities (romanised)
  'cb',
  'ccb',
  'chee bye',
  'kns',
  'knn',
  'kanina',
  'lj',
  'nabei',
  'nbcb',
  'pky',
  'puki',
  'sohai',
] as const;

/** Matched anywhere inside a word. Only distinctive strings belong here. */
export const PROFANE_ROOTS = [
  'asshole',
  'bitch',
  'bullshit',
  'chibai',
  'cibai',
  'cheebye',
  'cocksucker',
  'cunt',
  'dickhead',
  'faggot',
  'fuck',
  'kaninabu',
  'kannina',
  'lanjiao',
  'lancau',
  'motherfuck',
  'nigger',
  'pukimak',
  'pornhub',
  'shit',
  'whorehouse',
] as const;

/**
 * Real Singapore names that contain a blocked word (the temple museum on Telok Ayer Street). They
 * are taken out before checking, so anything else in the same text is still checked.
 */
export const ALLOWED_NAMES = ['fuk tak chi'] as const;

const allowedNames = new RegExp(
  `\\b(?:${ALLOWED_NAMES.map((n) => n.replace(/ /g, '[^a-z0-9]+')).join('|')})\\b`,
  'gi',
);

const LOOKALIKES: Record<string, string> = {
  '@': 'a',
  $: 's',
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '!': 'i',
};

const wordSet = new Set<string>(PROFANE_WORDS.filter((w) => !w.includes(' ')));
const phrases = PROFANE_WORDS.filter((w) => w.includes(' '));

/** The words of `text` as the filter sees them (exported for tests and the SQL generator). */
export function profanityWords(text: string): string[] {
  // Look-alike digits count as letters only inside words that have letters ("sh1t"), never in
  // plain numbers (postal codes, phone numbers: "768455" must not read as "...ass").
  const raw = text
    .toLowerCase()
    .replace(/\*/g, '')
    .split(/[^a-z0-9@$!]+/)
    .filter((t) => /[a-z]/.test(t))
    .map((t) =>
      t
        .replace(/[@$013457!]/g, (c) => LOOKALIKES[c] ?? c)
        .replace(/[^a-z]/g, '')
        .replace(/([a-z])\1{2,}/g, '$1'),
    )
    .filter(Boolean);
  // Join runs of three or more single letters: "f u c k" -> "fuck".
  const words: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length >= 3) words.push(run.join(''));
    else words.push(...run);
    run = [];
  };
  for (const w of raw) {
    if (w.length === 1) run.push(w);
    else {
      flush();
      words.push(w);
    }
  }
  flush();
  return words;
}

/** True when `text` contains a word Hangoutz does not allow. */
export function containsProfanity(text: string | null | undefined): boolean {
  if (!text) return false;
  const words = profanityWords(text.replace(allowedNames, ' '));
  if (words.some((w) => wordSet.has(w) || PROFANE_ROOTS.some((r) => w.includes(r)))) return true;
  const joined = ` ${words.join(' ')} `;
  return phrases.some((p) => joined.includes(` ${p} `));
}

export const PROFANITY_MESSAGE = 'Please keep it clean: that has a word we do not allow';

/**
 * Ids and timestamps are written by the app, not by people, and their digits can decode to a
 * blocked word by chance ("T17" in a time, "c2b6" in an id). Only a whole value counts, so
 * nothing a person types around one is skipped.
 */
const MACHINE_VALUE =
  /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)$/i;

type Issue = { path: PropertyKey[]; message: string };

/**
 * Finds the first string inside a parsed value (object, array or string) that contains
 * profanity, with its path, for zod's superRefine.
 */
export function findProfanity(value: unknown, path: PropertyKey[] = []): Issue | null {
  if (typeof value === 'string')
    return !MACHINE_VALUE.test(value) && containsProfanity(value)
      ? { path, message: PROFANITY_MESSAGE }
      : null;
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) {
      const hit = findProfanity(v, [...path, i]);
      if (hit) return hit;
    }
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      // Web addresses are checked by URL rules, not here ("/cb/" in a path is not a word).
      if (/url$/i.test(k)) continue;
      const hit = findProfanity(v, [...path, k]);
      if (hit) return hit;
    }
  }
  return null;
}
