// GENERATED from packages/shared/src/aiplanner/rank.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * rank: orders one stop's candidates by Hangoutz's own scores (`../scores.ts`, ADR-063): 65% match
 * and 35% desirability when it is known, plus or minus up to 15 for this person and their friends.
 * Every candidate here already passed the hard rules.
 */
import { meets, needScore } from '../facilities.ts';
import { GOOD_MATCH } from '../scores.ts';
import { asksForPlain, plainness } from '../generic.ts';
import { headFirst } from '../trust.ts';
import { gradeFor } from './what.ts';
import { distinct, scoresFor, type AccuracyContext } from './accuracy.ts';
import { distanceKm } from './time.ts';
import type { Candidate, Requirements, Slot } from './types.ts';

/** The kinds a stop is remembered by: never its name. */
export const tasteTags = (c: Candidate): string[] =>
  [...new Set([...c.cuisine, c.category])]
    .map((t) => t.toLowerCase().replace(/[^a-z0-9_ -]/g, ''))
    .filter((t) => t.length > 1)
    .slice(0, 6);

function tasteOf(c: Candidate, taste?: Map<string, number>): number | null {
  if (!taste?.size) return null;
  const known = tasteTags(c).flatMap((t) => (taste.has(t) ? [taste.get(t)!] : []));
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

/** One "Not for me" says as much as three swaps. */
const HIDDEN_COUNTS = 3;

/** -1..1 per kind from kept, swapped, removed and hidden ones; quiet until there are three. */
export function tasteFrom(rows: Array<{ action: string; tags: string[] }>): Map<string, number> {
  const n = new Map<string, { up: number; all: number }>();
  for (const r of rows)
    for (const t of r.tags) {
      const x = n.get(t) ?? { up: 0, all: 0 };
      x.all += r.action === 'hidden' ? HIDDEN_COUNTS : 1;
      if (r.action === 'kept') x.up++;
      n.set(t, x);
    }
  return new Map([...n].filter(([, x]) => x.all >= 3).map(([t, x]) => [t, (2 * x.up) / x.all - 1]));
}

/**
 * Another part of the island costs a place its lead over one that is nearly as good next door, so a
 * day does not zigzag (ADR-071). It only orders: a far one still shows when nothing near fits.
 */
export const awayFromDay = (c: Candidate, day: { lat: number; lng: number } | null | undefined) =>
  day ? Math.min(45, Math.max(0, distanceKm(day, c) - 1.5) * 3) : 0;

export type Scored = { candidate: Candidate; score: number };

/**
 * How well a venue suits the occasion, when the person did not say: a sit-down place for lunch or
 * dinner rather than a fast-food counter or a coffee stand, unless they want it cheap or named it.
 */
export function occasion(c: Candidate, slot: Slot, req: Requirements): number {
  // Bubble tea comes from a tea shop before a restaurant that also pours it.
  if (slot.kind === 'meal' && slot.mealType === 'dessert' && !slot.venue)
    return /restaurant$/.test(c.tags?.[0] ?? '') && !/dessert/.test(c.tags![0]!) ? 0.3 : 1;
  if (slot.kind !== 'meal' || slot.dish || slot.venue) return 1;
  if (slot.mealType !== 'lunch' && slot.mealType !== 'dinner') return 1;
  const cap = req.budgetPerPerson?.max;
  const cheap = req.softPrefs.includes('cheap') || (cap != null && cap <= 15);
  const tags = c.tags ?? [];
  if (
    tags.some((t) =>
      /fast_food|hamburger|sandwich|food_stand|food_truck|bubble_tea|bakery|convenience/.test(t),
    )
  )
    return cheap ? 0.8 : 0.2;
  const brunch = slot.mealType === 'lunch' && slot.mealModifier === 'early';
  if (brunch) return c.category === 'cafe' ? 1 : 0.6;
  if (c.category === 'cafe') return slot.mealType === 'dinner' ? 0.4 : 0.8;
  if (c.category === 'food_court') return cheap ? 1 : 0.7;
  return 1;
}

/** What sort of place it is, for telling neighbours in a list apart. */
const sortOf = (c: Candidate) =>
  c.lane != null ? `lane${c.lane}` : (c.cuisine[0] ?? c.tags?.[0] ?? c.category);

/**
 * Variety: the best one stays first, and after it no two of the same sort sit side by side while a
 * different one nearly as good is waiting. Nothing is dropped; a place moves up a few spots at most.
 */
export function vary(list: readonly Scored[]): Scored[] {
  const left = [...list];
  const out: Scored[] = [];
  const last: string[] = [];
  while (left.length) {
    const ahead = left.slice(0, 8);
    const best = left[0]!.score;
    let i = ahead.findIndex((s) => best - s.score <= 15 && !last.includes(sortOf(s.candidate)));
    if (i < 0) i = 0;
    const [next] = left.splice(i, 1);
    out.push(next!);
    last.push(sortOf(next!.candidate));
    if (last.length > 2) last.shift();
  }
  return out;
}

/** Best first. Below 75 nothing is shown: fewer choices beat a list padded with near misses. */
export function rank(
  cs: Candidate[],
  slot: Slot,
  req: Requirements,
  ctx: Omit<AccuracyContext, 'inside' | 'order' | 'occasion' | 'taste'> & {
    isInside: (c: Candidate) => boolean;
    /** The neighbouring stop, when the day already has one. */
    byDay?: { lat: number; lng: number } | null;
    /** Where they set off from, when this is the first stop placed: the whole day follows it. */
    home?: { lat: number; lng: number } | null;
    /** Already been to or planned: settles near ties only. */
    seen?: Set<string>;
    /** Kinds this person keeps (above 0) or swaps out (below 0), from their own planner use. */
    taste?: Map<string, number>;
  },
): Scored[] {
  const asked = `${slot.title ?? ''} ${slot.venue ?? ''} ${slot.dish ?? ''}`;
  // Generic places wait behind the rest, unless one was asked for by name (ADR-114).
  const dull = (c: Candidate) =>
    !slot.venue &&
    !asksForPlain(asked) &&
    slot.kind !== 'movie' &&
    plainness(c.name, c.tags, asked) === 2;
  const all = cs
    .map((c): Scored => {
      // Within an activity: a place we can say why about, then its most interesting lanes.
      const lane = c.lane == null ? 0 : (c.pick ? 9 : 0) + Math.max(0, 4 - c.lane * 1.5);
      const scores = scoresFor(c, slot, req, {
        people: ctx.people,
        near: ctx.near,
        placeAsked: ctx.placeAsked,
        social: ctx.social,
        inside: ctx.isInside(c),
        ...(c.order != null ? { order: c.order } : {}),
        // In bad weather a sheltered place beats an open one.
        occasion: occasion(c, slot, req) * (req.rainy && c.category === 'park' ? 0.4 : 1),
        taste: tasteOf(c, ctx.taste),
      });
      // What their note asks for, and what is really known about it here (ADR-078).
      const met = slot.needs?.length
        ? meets({ ...c, free: c.cost ? c.cost.max === 0 : null }, slot.needs)
        : null;
      return {
        candidate: {
          ...c,
          scores,
          ...(met ? { met } : {}),
          trust: gradeFor(c, slot, req.dietary),
        },
        score:
          scores.final +
          (met ? needScore(met) : 0) -
          (ctx.seen?.has(c.id) ? 3 : 0) +
          lane -
          (dull(c) ? 30 : 0) -
          awayFromDay(c, ctx.byDay) -
          (ctx.home ? Math.min(20, Math.max(0, distanceKm(ctx.home, c) - 4) * 1.5) : 0),
      };
    })

    .filter((s) => !!s.candidate.similar || s.candidate.scores!.accuracy >= GOOD_MATCH)
    .sort(
      (a, b) =>
        Number(!!a.candidate.similar) - Number(!!b.candidate.similar) ||
        Number(!!a.candidate.unmet) - Number(!!b.candidate.unmet) ||
        b.score - a.score ||
        a.candidate.id.localeCompare(b.candidate.id),
    );
  // "Outdoors" rules out a place known to be indoors, while anything else is left to show.
  const against = (s: Scored) =>
    !!s.candidate.met?.some((m) => m.state === 'no' && /^(?:in|out)door$/.test(m.key));
  const right = all.filter((s) => !against(s));
  const pool = right.length ? right : all;
  if (slot.venue) return distinct(pool, true);
  // Every cinema counts: two of one chain show different films at different times.
  const first = slot.kind === 'movie' ? pool : distinct(pool);
  const heads = new Set(first);
  // A chain's other branches come after everything else, a few of each, so they never crowd it.
  const rest = pool.filter((s) => !heads.has(s));
  const list = [...(slot.cuisine?.length || slot.dish || slot.kind === 'movie' ? first : vary(first)), ...rest]; // prettier-ignore
  // What is only similar comes after every real one, a chain's other branches included.
  const real = list.filter((s) => !s.candidate.similar);
  return [
    ...headFirst(real, (s) => (dull(s.candidate) ? 0 : (s.candidate.trust ?? 0))),
    ...list.filter((s) => s.candidate.similar),
  ];
}
