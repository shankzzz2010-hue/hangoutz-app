// GENERATED from packages/shared/src/aiplanner/options.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * options: "I want a beach but don't know which". Three to five real places side by side, each with
 * what is different about it. Every row is a fact from a source; what no source says reads "Not
 * known". Fewer than three are shown when fewer fit: the list is never padded.
 */
import { withActivity } from './what.ts';
import {
  clock12,
  isOutdoors,
  isWeekend,
  peopleFacts,
  wetWindow,
  type PeopleSay,
} from '../context.ts';
import { EDIT_NO_OPTIONS } from './edit.ts';
import { needsHints, withHints } from './hints.ts';
import { rank } from './rank.ts';
import { buildReasons, EMPTY_SOCIAL } from './reasons.ts';
import { insideContainer, retrieveForSlot } from './retrieve.ts';
import { resolveContainer } from './resolve.ts';
import { defaultDate } from './parse.ts';
import { parseRequest, type PlannerDeps } from './pipeline.ts';
import { closesAt, partOf, typeLabel } from './present.ts';
import { resolveStart, splitStart } from './start.ts';
import { distanceKm, weekday } from './time.ts';
import { straightLine } from './travel.ts';
import { MALLS } from './mallData.ts';
import { placer } from './known.ts';
import type { Candidate, Leg, Slot } from './types.ts';

/** The second tap: what should decide it. */
export const MATTERS = ['any', 'journey', 'cost', 'dry'] as const;
export type Matters = (typeof MATTERS)[number];
export const MATTERS_LABEL: Record<Matters, string> = {
  any: 'Surprise me',
  journey: 'Short journey',
  cost: 'Low cost',
  dry: 'Indoors',
};

/** Vibes, as the kinds of place that give them. Each reads like something a person would type. */
export const VIBES = [
  { key: 'water', label: 'By the water', text: 'beach, kayaking' },
  { key: 'arty', label: 'Arty', text: 'gallery, museum, pottery' },
  { key: 'active', label: 'Get moving', text: 'bouldering, bowling, badminton' },
  { key: 'cosy', label: 'Slow and cosy', text: 'coffee, library, spa' },
  { key: 'green', label: 'Green and quiet', text: 'nature walk, park' },
  { key: 'games', label: 'Games', text: 'arcade, escape room, board games' },
  { key: 'night', label: 'Night out', text: 'karaoke, night market' },
  { key: 'food', label: 'Just good food', text: 'hawker lunch, dessert' },
] as const;

export type OptionFact = { label: string; value: string; best: boolean };
export type PlaceOption = {
  candidate: Candidate;
  type: string;
  /** In plain words: what sets this one apart from the others. */
  different: string[];
  facts: OptionFact[];
};
export type OptionsResult = {
  kind: 'options';
  options: PlaceOption[];
  note: string | null;
  date: string;
  /** What we understood they want, in a word or two. */
  asked: string | null;
};

const NEAR_KM = 6;
/** The middle of the island, for a search that favours no side of it. */
const MIDDLE = { lat: 1.35, lng: 103.82 };
const MAX = 5;

type Row = {
  c: Candidate;
  slot: Slot;
  score: number;
  leg: Omit<Leg, 'fromId' | 'toId'> | null;
  friends: string[];
};

/** Spread out: different kinds first, then different parts of the island. */
export function pickDifferent<
  T extends { c: Pick<Candidate, 'id' | 'lat' | 'lng'>; slot: { id: string } },
>(rows: readonly T[], max = MAX): T[] {
  const out: T[] = [];
  const kinds = new Set(rows.map((r) => r.slot.id)).size;
  for (const [apart, perKind] of [
    [1.5, 1],
    [1.5, Math.ceil(max / kinds)],
    [0.3, max],
  ] as const)
    for (const r of rows) {
      if (out.length >= max) return out;
      if (out.includes(r) || out.some((o) => o.c.id === r.c.id || distanceKm(o.c, r.c) < apart))
        continue;
      if (out.filter((o) => o.slot.id === r.slot.id).length >= (kinds > 1 ? perKind : max))
        continue;
      out.push(r);
    }
  return out;
}

const price = (c: Candidate) =>
  !c.cost
    ? null
    : c.cost.max === 0
      ? 'Free'
      : c.cost.max == null
        ? `From $${c.cost.min}`
        : `$${c.cost.min} to $${c.cost.max}`;

/** Facts side by side, in the same order for all, and what is only true of one. */
export function compare(rows: readonly Row[], date: string): PlaceOption[] {
  const only = <T>(xs: readonly T[], i: number, yes: (x: T) => boolean) =>
    yes(xs[i]!) && xs.filter(yes).length === 1;
  const mins = rows.map((r) => r.leg?.minutes ?? null);
  const costs = rows.map((r) => r.c.cost?.min ?? null);
  const open = rows.map((r) => isOutdoors({ ...r.c, title: r.slot.title ?? null }));
  const closes = rows.map((r) => closesAt(r.c));
  const types = rows.map((r) => typeLabel(r.c, r.slot));
  const known = (xs: readonly unknown[]) => xs.some((x) => x != null);
  const least = (xs: readonly (number | null)[], i: number, by: number) => {
    const mine = xs[i];
    const rest = xs.filter((x, j): x is number => j !== i && x != null);
    return mine != null && rest.length > 0 && rest.every((x) => x - mine >= by);
  };
  const latest = [...closes].filter(Boolean).sort().at(-1);
  return rows.map((r, i) => {
    const people = peopleFacts(r.c.say ?? [], date);
    const facts: OptionFact[] = [];
    const add = (label: string, xs: readonly unknown[], value: string | null, best = false) => {
      if (known(xs)) facts.push({ label, value: value ?? 'Not known', best });
    };
    add(
      'Journey',
      mins,
      r.leg ? `${r.leg.prov.status === 'verified' ? '' : 'About '}${r.leg.minutes} min` : null,
      least(mins, i, 1),
    );
    add('Price', costs, price(r.c), least(costs, i, 1));
    add('Closes', closes, closes[i] ? clock12(closes[i]!) : null);
    facts.push({
      label: 'Setting',
      value: open[i]
        ? 'Outdoors'
        : r.c.indoor || r.c.category !== 'other'
          ? 'Indoors or sheltered'
          : 'Not known',
      best: false,
    });
    const different: string[] = [];
    if (r.friends.length) different.push(r.friends[0]!);
    if (least(mins, i, 5)) different.push(`Shortest journey, ${mins[i]} min`);
    if (least(costs, i, 1))
      different.push(costs[i] === 0 ? 'The only free one' : 'Lowest price we know of');
    if (rows.length > 1 && only(open, i, (x) => !x)) different.push('The only one indoors');
    if (rows.length > 1 && only(open, i, (x) => x)) different.push('The only one outdoors');
    if (latest && only(closes, i, (x) => x === latest) && closes.filter(Boolean).length > 1)
      different.push(`Open latest, until ${clock12(latest)}`);
    if (rows.length > 1 && new Set(types).size > 1 && only(types, i, (x) => x === types[i]))
      different.push(`The only ${types[i]!.toLowerCase()} here`);
    different.push(...people.map((p) => p.text));
    if (r.c.about) different.push(r.c.about);
    const far =
      mins[i] != null && mins.every((x, j) => j === i || (x != null && mins[i]! - x >= 10));
    if (far) different.push(`Furthest away, ${mins[i]} min`);
    const part = partOf(r.c);
    if (part && different.length < 3) different.push(part[0]!.toUpperCase() + part.slice(1));
    // A Google place's point may not be tested against our outlines, so its journey says where.
    if (!different.length && mins[i] != null)
      different.push(`About ${mins[i]} min from your start`);
    return { candidate: r.c, type: types[i]!, different: different.slice(0, 3), facts };
  });
}

export async function findOptions(
  text: string,
  deps: PlannerDeps,
  opts: { date?: string; start?: string | null; near?: boolean; matters?: Matters } = {},
): Promise<OptionsResult> {
  const said = splitStart(text, opts.start);
  const { req } = await parseRequest(said.text, deps);
  const date = opts.date ?? req.date ?? defaultDate(deps.now);
  const fetchedAt = deps.now.toISOString();
  const malls = deps.malls ?? MALLS;
  const at = said.start ?? req.start?.label ?? null;
  const start = at ? await resolveStart(at, placer(deps), fetchedAt, malls) : null;
  const notes: string[] = [];
  if (at && !start) notes.push('We couldn’t find your start, so journeys aren’t shown.');
  let slots = req.slots.slice(0, 3).map((s) => withActivity(s));
  if (!slots.length) throw EDIT_NO_OPTIONS();
  if (deps.google && !deps.google.blocked && slots.some(needsHints))
    slots = (await withHints(slots, deps.llm)).slots;
  const [forecast, adult, hidden] = await Promise.all([
    deps.forecast?.(date).catch(() => null) ?? null,
    deps.adult?.().catch(() => false) ?? false,
    deps.hidden?.() ?? [],
  ]);
  const wet = wetWindow(forecast);
  // Unless they asked for near, a long journey is something to compare, not a reason to hide a place.
  const people = start && opts.near ? [{ lat: start.lat, lng: start.lng, people: 1 }] : [];
  // Nearness counts only when they asked for it: the best beach may be across the island.
  const near = opts.near ? (start ?? { lat: 1.299, lng: 103.8455 }) : MIDDLE;
  const found = await Promise.all(
    slots.map(async (slot): Promise<Row[]> => {
      const rc = slot.container
        ? await resolveContainer(slot.container, placer(deps), fetchedAt, malls)
        : null;
      const got = await retrieveForSlot(
        slot,
        rc,
        near,
        {
          google: deps.google,
          catalogue: deps.catalogue,
          osm: deps.osm,
          open: deps.open ?? null,
          knownHours: deps.knownHours ?? null,
          events: null,
          fetchedAt,
          dow: weekday(date),
          date: date,
          islandWide: !opts.near,
          adult: adult === true,
          hidden,
        },
        req.dietary,
      );
      let pool = got.inside.length || slot.containerHardness === 'hard' ? got.inside : got.relaxed;
      if (req.budgetPerPerson?.hard)
        pool = pool.filter((c) => !c.cost || c.cost.min <= req.budgetPerPerson!.max);
      if (opts.matters === 'dry')
        pool = pool.filter((c) => !isOutdoors({ ...c, title: slot.title ?? null }));
      if (!pool.length) return [];
      const social = deps.socialFor
        ? await deps.socialFor(pool, slot)
        : (deps.social ?? EMPTY_SOCIAL);
      return rank(pool, slot, req, {
        people,
        near: opts.near ? near : null,
        placeAsked: !!slot.container,
        isInside: (c) => insideContainer(c, rc),
        social,
        ...(deps.taste ? { taste: deps.taste } : {}),
      }).map((s) => ({
        c: s.candidate,
        slot,
        score: s.score,
        leg: null,
        friends: buildReasons(s.candidate, slot, req, social, [])
          .filter((r) => /friend|group/.test(r.type))
          .map((r) => r.text),
      }));
    }),
  );
  let rows = found.flat().sort((a, b) => b.score - a.score);
  if (opts.near && start) {
    const close = rows.filter((r) => distanceKm(start, r.c) <= NEAR_KM);
    if (close.length) rows = close;
    else if (rows.length)
      notes.push('Nothing that fits is close to your start, so these are further out.');
  }
  if (opts.matters === 'cost') {
    const known = (r: Row) => r.c.cost?.min ?? Infinity;
    rows.sort((a, b) => known(a) - known(b) || b.score - a.score);
  }
  if (opts.matters === 'journey' && start)
    rows.sort((a, b) => distanceKm(start, a.c) - distanceKm(start, b.c));
  const picked = pickDifferent(rows);
  const say = await deps
    .peopleSay?.(picked.map((r) => r.c))
    .catch(() => new Map<string, PeopleSay[]>());
  await Promise.all(
    picked.map(async (r) => {
      const s = say?.get(r.c.id);
      if (s?.length) r.c = { ...r.c, say: s };
      if (!start) return;
      r.leg =
        (await deps.router?.(start, r.c, req.transport, date, '10:00').catch(() => null)) ??
        straightLine(start, r.c, req.transport, fetchedAt);
    }),
  );
  if (opts.matters === 'journey')
    picked.sort((a, b) => (a.leg?.minutes ?? 999) - (b.leg?.minutes ?? 999));
  if (wet && picked.some((r) => isOutdoors({ ...r.c, title: r.slot.title ?? null })))
    notes.push(
      `Showers are forecast ${wet.words}${isWeekend(date) ? ' that day' : ''}, so think twice about the outdoor ones.`,
    );
  if (picked.length && picked.length < 3)
    notes.push(
      picked.length === 1
        ? 'Only one place fits everything you said.'
        : 'Only two places fit everything you said.',
    );
  if (!picked.length)
    notes.push('Nothing we can check fits that. Try other words, or somewhere wider.');
  return {
    kind: 'options',
    options: compare(picked, date),
    note: notes.join(' ') || null,
    date,
    asked:
      slots
        .map((s) => s.title ?? s.query ?? '')
        .filter(Boolean)
        .join(', ') || null,
  };
}
