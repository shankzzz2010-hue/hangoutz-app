// GENERATED from packages/shared/src/interests.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Interests: what people like going out to do. Picked on the welcome screens, editable on Profile.
 * The list is data (data/curated/interests.tsv, built by scripts/build-interests.mts): the app
 * carries a copy and reads `interest_catalogue` at run time, so a new one needs no app update.
 * Keys are stable (`profiles.interests` stores them): rename labels freely, never reuse a key.
 */
import type { PlaceCategory, PlaceTag } from './constants.ts';
import { z } from 'zod';

import { INTEREST_LIST } from './interestList.ts';
import { containsProfanity, PROFANITY_MESSAGE } from './profanity.ts';

export type Interest = {
  key: string;
  label: string;
  group: string;
  /** Other words that find it: "bball" finds Basketball. */
  aka: readonly string[];
  /** Tiles that slide in when it is picked. */
  related: readonly string[];
  /** Place kinds where it can happen. */
  kinds: readonly string[];
  /** The kinds among them that are always about it: a library is about reading, a mall is not. */
  sure: readonly string[];
  /** Words that, in a place's own name or description, prove it is about this. */
  proof: readonly string[];
  /** Shown to the adult age band only. */
  adultsOnly?: boolean;
  /** Its place among the first tiles, a varied two dozen. */
  first?: number;
  /** The older, broader place categories and tags, used by the first plan suggestions. */
  categories?: readonly PlaceCategory[];
  tags?: readonly PlaceTag[];
  /** File in the interest-images bucket; none means a coloured tile with an icon. */
  image?: string;
  credit?: string;
  source?: string;
};

export const INTERESTS: readonly Interest[] = INTEREST_LIST;
export const INTEREST_KEYS: readonly string[] = INTERESTS.map((i) => i.key);
/** Pick 1 or more. Fifty in all, typed ones included. Mirrored in the database. */
export const MIN_INTERESTS = 1;
export const MAX_INTERESTS = 50;

let current: readonly Interest[] = INTERESTS;
let byKey = new Map(current.map((i) => [i.key, i]));

/** What the app reads from the database replaces the bundled copy; keys it lacks stay known. */
export function setInterestCatalogue(rows: readonly Interest[]): void {
  if (!rows.length) return;
  const got = new Set(rows.map((r) => r.key));
  // One the app knows and the database does not have yet is still offered.
  current = [...rows, ...INTERESTS.filter((i) => !got.has(i.key))];
  byKey = new Map(current.map((i) => [i.key, i]));
}
export const interestCatalogue = (): readonly Interest[] => current;

export function interestByKey(key: string): Interest | undefined {
  return byKey.get(key);
}

/** Names of places, people's crafts and shows keep their capitals; "Pottery classes" does not. */
const PROPER =
  /^([A-Z][A-Z]|[A-Z]-|Chinatown|Little India|Kampong Gelam|Katong|Civic District|Botanic Gardens|Dungeons|Chinese|Muay|Zumba|Pilates)/;
/** An interest in the middle of a sentence. */
export function interestWords(key: string): string {
  const l = interestLabel(key);
  return PROPER.test(l) ? l : l[0]!.toLowerCase() + l.slice(1);
}

export function interestLabel(key: string): string {
  return byKey.get(key)?.label ?? key.replace(/_/g, ' ');
}

const forBand = (band: AgeBand | null) => (i: Interest) => !i.adultsOnly || band === 'adult';
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Search by label or other words: the start of the name first, then word starts, then anywhere. */
export function searchInterests(query: string, band: AgeBand | null = 'adult'): Interest[] {
  const q = norm(query);
  if (!q) return current.filter(forBand(band));
  const rank = (i: Interest): number => {
    const label = norm(i.label);
    const also = i.aka.map(norm);
    if (label === q) return 0;
    if (also.includes(q)) return 1;
    if (label.startsWith(q)) return 2;
    if (` ${label}`.includes(` ${q}`)) return 3;
    if (also.some((w) => ` ${w}`.includes(` ${q}`))) return 4;
    if (q.length > 2 && [label, ...also].some((w) => w.includes(q))) return 5;
    return 9;
  };
  return current
    .filter(forBand(band))
    .map((i) => [rank(i), i] as const)
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0])
    .map(([, i]) => i);
}

/** The interest a typed name already is, if any: "bball" is Basketball. */
export function namedInterest(text: string, band: AgeBand | null = 'adult'): Interest | null {
  const q = norm(text);
  const same = (w: string) => norm(w) === q || norm(w).replace(/s$/, '') === q.replace(/s$/, '');
  const pool = current.filter(forBand(band));
  return pool.find((i) => same(i.label)) ?? pool.find((i) => i.aka.some(same)) ?? null;
}

const FILLER = new Set(
  'and the for with fun club clubs class classes making watching playing going things new best'.split(
    ' ',
  ),
);
/** Interests a typed one is close to, by the words they share. None means it is only a search. */
export function linkedInterests(text: string, band: AgeBand | null = 'adult'): Interest[] {
  const stem = (w: string) => w.replace(/(ing|ers|er|ies|es|s)$/, '');
  const words = norm(text)
    .split(' ')
    .filter((w) => w.length > 2 && !FILLER.has(w))
    .map(stem);
  if (!words.length) return [];
  return current
    .filter(forBand(band))
    .map((i) => {
      const own = [i.label, ...i.aka].flatMap((w) => norm(w).split(' ')).map(stem);
      return [words.filter((w) => own.includes(w)).length, i] as const;
    })
    .filter(([n]) => n > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 4)
    .map(([, i]) => i);
}

/** Every tile in the order the grid shows them: the varied first ones, then a mix of the groups. */
export function tileOrder(band: AgeBand | null): string[] {
  const pool = current.filter(forBand(band));
  const first = pool.filter((i) => i.first).sort((a, b) => a.first! - b.first!);
  const groups = new Map<string, string[]>();
  for (const i of pool) if (!i.first) groups.set(i.group, [...(groups.get(i.group) ?? []), i.key]);
  const out = first.map((i) => i.key);
  for (let n = 0; [...groups.values()].some((g) => n < g.length); n++)
    for (const g of groups.values()) if (g[n]) out.push(g[n]!);
  return out;
}

/** Up to `n` tiles to slide in after `key`: its own related ones, then theirs. Never one on show. */
export function relatedTiles(
  key: string,
  shown: ReadonlySet<string>,
  n: number,
  band: AgeBand | null,
): string[] {
  const out: string[] = [];
  const seen = new Set([key]);
  let ring = [key];
  for (let depth = 0; depth < 3 && out.length < n; depth++) {
    const next: string[] = [];
    for (const k of ring)
      for (const r of byKey.get(k)?.related ?? []) {
        const i = byKey.get(r);
        if (seen.has(r) || !i || !forBand(band)(i)) continue;
        seen.add(r);
        next.push(r);
        if (!shown.has(r) && out.length < n) out.push(r);
      }
    ring = next;
  }
  return out;
}

/**
 * How well a place fits someone's interests, 0..1: the share of their interests that point at
 * this place's category or one of its tags, capped so three matches already count as full.
 */
export function interestFit(
  interests: readonly string[],
  place: { category: PlaceCategory; tags: readonly PlaceTag[]; kind?: string | null },
): number {
  let hits = 0;
  for (const key of interests) {
    const i = byKey.get(key);
    if (!i) continue;
    if (
      i.categories?.includes(place.category) ||
      i.tags?.some((t) => place.tags.includes(t)) ||
      (place.kind && i.sure.includes(place.kind))
    ) {
      hits++;
    }
  }
  return Math.min(1, hits / 3);
}

/** Interests two people (or a person and an event) have in common, in list order. */
export function sharedInterests(a: readonly string[], b: readonly string[]): string[] {
  const set = new Set(b);
  return [...byKey.keys()].filter((k) => a.includes(k) && set.has(k));
}

/**
 * Age bands for meeting new people. Only the band is ever used. 13-17 meet only 13-17 and
 * adults only adults. With just a birth year, anyone who could still be 17 is treated as a
 * teen, so no possibly-underage user is ever placed among adults.
 */
export type AgeBand = 'teen' | 'adult';
export const MIN_AGE = 13;

export function ageBand(birthYear: number, now: Date = new Date()): AgeBand {
  return now.getUTCFullYear() - birthYear >= 19 ? 'adult' : 'teen';
}

/** Valid birth years today: old enough to have turned 13, and not over 100. */
export function birthYearRange(now: Date = new Date()): { min: number; max: number } {
  const y = now.getUTCFullYear();
  return { min: y - 100, max: y - MIN_AGE };
}

/** Interests people type themselves ("Other"). Mirrors custom_interests_ok() in the database. */
export const MAX_CUSTOM_INTERESTS = 20;
export const customInterestSchema = z
  .string()
  .trim()
  .min(2, 'At least 2 characters')
  .max(30, 'Up to 30 characters')
  .refine((s) => !containsProfanity(s), PROFANITY_MESSAGE);
export const customInterestsSchema = z
  .array(customInterestSchema)
  .max(MAX_CUSTOM_INTERESTS, `Up to ${MAX_CUSTOM_INTERESTS} of your own`)
  .refine(
    (xs) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length,
    'You already added that one',
  );
