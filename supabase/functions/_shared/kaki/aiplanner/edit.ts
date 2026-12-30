// GENERATED from packages/shared/src/aiplanner/edit.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * edit: one-tap changes that re-run scheduling and validation without new retrieval. Untouched
 * stops keep their ids, order and votes. Swaps only use venues that already met the slot's rules
 * (the stop's `alternatives`); a relaxed option needs `relax`, which is the user's explicit tap.
 */
import { clock12 } from '../context.ts';
import { schedule, type Assignment } from './schedule.ts';
import { distanceKm, toHHMM, toMin } from './time.ts';
import { validatePlan } from './validate.ts';
import { whyFor } from './narrate.ts';
import { MALLS } from './mallData.ts';
import { matchWhat } from './what.ts';
import { rememberRoutes, type Router } from './travel.ts';
import { showtimesFor, type ShowtimeSource } from './sources.ts';
import type { Candidate, Plan, Requirements, Slot, Verdict } from './types.ts';

export type EditOp =
  | { op: 'swap'; stopId: string; candidateId?: string }
  | { op: 'remove'; stopId: string }
  | { op: 'move'; stopId: string; by: -1 | 1 }
  | { op: 'shift'; stopId: string; minutes: number }
  | { op: 'late'; minutes: number }
  | { op: 'cheaper' }
  | { op: 'less_travel' }
  | { op: 'set_showtime'; stopId: string; time: string }
  | { op: 'relax'; slotId: string; candidateId: string }
  /** "Try another version": every stop that is not locked becomes a place not shown before. */
  | { op: 'another'; lock: string[]; seen: string[] }
  /** Every stop as the person swiped it, all at once. A film named for a movie stop goes with it. */
  | { op: 'choose'; picks: Array<{ stopId: string; candidateId: string; film?: string }> }
  /** More cards for one stop, round the last place chosen. Needs a search. */
  | { op: 'more'; stopId: string; near: { lat: number; lng: number } }
  /** Needs a search, so it runs through `editPlan` (pipeline.ts), not `applyEdit`. */
  | { op: 'add'; text: string };

export class EditError extends Error {}

export type Req = Requirements & { date: string };

export function assignmentsOf(plan: Plan, req: Req): Assignment[] {
  return plan.stops.map((s) => {
    const slot: Slot =
      req.slots.find((x) => x.id === s.slotId) ??
      ({
        id: s.id,
        order: 99,
        kind: s.kind,
        containerHardness: 'soft',
        userRequested: true,
      } as Slot);
    return {
      slot,
      candidate: s.candidate,
      why: s.why,
      reasons: s.reasons,
      stopId: s.id,
      voteIds: s.voteIds,
      alternatives: s.alternatives,
      suggestion: s.suggestion,
      ...(s.movie ? { showtimes: s.movie.showtimes, enteredTime: s.movie.enteredTime } : {}),
    };
  });
}

/** Other good places kept with each stop, so changing one's mind costs no new search. */
export const KEPT_CHOICES = 149;
/** And after "Find more places", which must have room to add some. */
export const MOST_CHOICES = 299;

const plainName = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const kinds = (c: Candidate) => new Set([c.category, ...c.cuisine, ...(c.tags ?? [])]);

/**
 * A truly different day from places already found: for each stop that is not locked, one nobody has
 * seen yet, unlike the one it replaces, and all of them close together. Costs no search.
 */
function anotherDay(list: Assignment[], lock: Set<string>, seen: Set<string>): Assignment[] {
  type Path = { cost: number; picks: Array<Candidate | null>; at: Candidate | null };
  let paths: Path[] = [{ cost: 0, picks: [], at: null }];
  for (const a of list) {
    const now = a.candidate;
    const free = !lock.has(a.stopId ?? '');
    const all = free ? (a.alternatives ?? []).filter((c) => c.id !== now.id) : [];
    // "Siloso Beach Walk" after "Siloso Beach" is the same outing under another name.
    const shown = [now, ...all.filter((c) => seen.has(c.id))].map((c) => plainName(c.name));
    const twin = (c: Candidate) => {
      const n = plainName(c.name);
      return shown.some((x) => n.startsWith(`${x} `) || x.startsWith(`${n} `));
    };
    const fresh = free ? all.filter((c) => !seen.has(c.id) && !twin(c)) : [];
    // Every one shown already: the ones shown longest ago come round again.
    const order = [...seen];
    const when = (c: Candidate) => (seen.has(c.id) ? order.indexOf(c.id) : Infinity);
    const from = fresh.length
      ? fresh
      : [...all].sort((x, y) => (when(x) === when(y) ? 0 : when(x) - when(y))).slice(0, 2);
    const was = kinds(now);
    const options: Array<{ c: Candidate | null; cost: number }> = from.length
      ? from.slice(0, 8).map((c, i) => {
          const same = [...kinds(c)].filter((k) => was.has(k)).length / Math.max(1, was.size);
          return { c, cost: i * 1.5 + same * 6 };
        })
      : [{ c: null, cost: 0 }];
    paths = options
      .map(({ c, cost }): Path | null => {
        const here = c ?? now;
        const ok = paths.filter((p) => !p.picks.some((x) => x?.id === here.id));
        if (!ok.length) return null;
        const km = (p: Path) => (p.at ? distanceKm(p.at, here) * 2 : 0);
        const best = ok.reduce((x, y) => (y.cost + km(y) < x.cost + km(x) ? y : x));
        return { cost: best.cost + km(best) + cost, picks: [...best.picks, c], at: here };
      })
      .filter((p): p is Path => p !== null);
    if (!paths.length) return list;
  }
  const best = paths.reduce((x, y) => (y.cost < x.cost ? y : x));
  return list.map((a, i) => (best.picks[i] ? swapIn(a, best.picks[i]!) : a));
}

function swapIn(a: Assignment, next: Candidate): Assignment {
  const mall = next.mallId ? (MALLS.find((m) => m.id === next.mallId)?.name ?? null) : null;
  // Another cinema has its own sessions: the old ones never carry over.
  const { showtimes: _old, enteredTime: _typed, ...rest } = a;
  return {
    ...rest,
    candidate: next,
    why: whyFor(next, a.slot, mall),
    reasons: a.reasons.filter((r) => r.type === 'request_match'),
    alternatives: [a.candidate, ...(a.alternatives ?? []).filter((c) => c.id !== next.id)].slice(
      0,
      KEPT_CHOICES,
    ),
  };
}

export async function applyEdit(
  plan: Plan,
  reqIn: Req,
  edit: EditOp,
  deps: { router: Router | null; now: Date; showtimes?: ShowtimeSource | null },
): Promise<{ plan: Plan; requirements: Req; verdict: Verdict }> {
  let req: Req = {
    ...reqIn,
    slots: reqIn.slots.map((s) => ({ ...s, ...(s.time ? { time: { ...s.time } } : {}) })),
  };
  let list = assignmentsOf(plan, req);
  let unfilled = plan.unfilled;
  const idx = (stopId: string) => {
    const i = list.findIndex((a) => a.stopId === stopId);
    if (i < 0) throw new EditError('That stop is not in this plan.');
    return i;
  };

  switch (edit.op) {
    case 'swap': {
      const i = idx(edit.stopId);
      const a = list[i]!;
      const next = edit.candidateId
        ? a.alternatives?.find((c) => c.id === edit.candidateId)
        : a.alternatives?.[0];
      if (!next) throw new EditError("No other venue meets this stop's rules yet.");
      list[i] = swapIn(a, next);
      break;
    }
    case 'remove': {
      const i = idx(edit.stopId);
      const slotId = list[i]!.slot.id;
      list.splice(i, 1);
      req = { ...req, slots: req.slots.filter((s) => s.id !== slotId) };
      break;
    }
    case 'move': {
      const i = idx(edit.stopId);
      const j = i + edit.by;
      if (j < 0 || j >= list.length) throw new EditError('It is already at that end.');
      [list[i], list[j]] = [list[j]!, list[i]!];
      const order = new Map(list.map((a, k) => [a.slot.id, k]));
      req = {
        ...req,
        slots: req.slots
          .map((s) => ({ ...s, order: order.get(s.id) ?? s.order }))
          .sort((x, y) => x.order - y.order),
      };
      // Moving a stop drops its old fixed target; the scheduler finds a new time.
      list = list.map((a) =>
        a.stopId === edit.stopId
          ? {
              ...a,
              slot: {
                ...a.slot,
                time: { ...(a.slot.time?.notBefore ? { notBefore: a.slot.time.notBefore } : {}) },
              },
            }
          : a,
      );
      break;
    }
    case 'shift': {
      const i = idx(edit.stopId);
      const stop = plan.stops.find((s) => s.id === edit.stopId)!;
      const t = toHHMM(toMin(stop.start) + edit.minutes);
      const a = list[i]!;
      const time = { ...a.slot.time, target: t, ...(edit.minutes > 0 ? { notBefore: t } : {}) };
      if (edit.minutes < 0 && time.notBefore && time.notBefore > t) {
        if (a.slot.kind === 'movie')
          throw new EditError(
            `You asked for ${a.slot.title ?? 'the film'} from ${time.notBefore}.`,
          );
        delete time.notBefore;
      }
      list[i] = { ...a, slot: { ...a.slot, time } };
      req = { ...req, slots: req.slots.map((s) => (s.id === a.slot.id ? { ...s, time } : s)) };
      break;
    }
    case 'late': {
      // "We're 30 minutes late": push the day's start, keep every stop and vote.
      const first = plan.stops[0];
      const leg0 = plan.legs.find((l) => l.fromId === 'start');
      const leave = first ? toMin(first.start) - (leg0?.minutes ?? 0) : toMin('10:00');
      req = { ...req, startTime: toHHMM(leave + edit.minutes) };
      break;
    }
    case 'cheaper': {
      const priced = list
        .map((a, i) => ({ a, i, min: a.candidate.cost?.min ?? null }))
        .filter((x) => x.min != null)
        .sort((x, y) => y.min! - x.min!);
      const target = priced.find((x) =>
        (x.a.alternatives ?? []).some((c) => c.cost && c.cost.min < x.min!),
      );
      if (!target)
        throw new EditError('No cheaper option with a price source meets the same rules.');
      const cheapest = [...target.a.alternatives!]
        .filter((c) => c.cost && c.cost.min < target.min!)
        .sort((x, y) => x.cost!.min - y.cost!.min)[0]!;
      list[target.i] = swapIn(target.a, cheapest);
      break;
    }
    case 'less_travel': {
      // Distance suggests the swaps; the real journey times decide. Nearer can still be a longer trip.
      const travel = (p: Plan) => p.legs.reduce((n, l) => n + l.minutes, 0);
      const flat = (l: Assignment[]) =>
        l.slice(1).reduce((n, a, k) => n + distanceKm(l[k]!.candidate, a.candidate), 0);
      const options = list
        .flatMap((a, i) =>
          (a.alternatives ?? []).map((c) => list.map((x, k) => (k === i ? swapIn(a, c) : x))),
        )
        .filter((l) => flat(l) < flat(list))
        .sort((x, y) => flat(x) - flat(y))
        .slice(0, 3);
      const tried = await Promise.all(options.map((l) => reschedule(plan, req, l, unfilled, deps)));
      const best = tried
        .filter((r) => r.verdict.status !== 'fail' && travel(r.plan) < travel(plan))
        .sort((x, y) => travel(x.plan) - travel(y.plan))[0];
      if (!best) throw new EditError('This is already the least travel these stops allow.');
      return best;
    }
    case 'set_showtime': {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(edit.time))
        throw new EditError('Use a time like 13:40.');
      const i = idx(edit.stopId);
      const a = list[i]!;
      if (a.slot.kind !== 'movie') throw new EditError('Only a movie stop has a showtime.');
      if (a.slot.time?.notBefore && edit.time < a.slot.time.notBefore)
        throw new EditError(`That is before ${a.slot.time.notBefore}, the earliest you asked for.`);
      list[i] = { ...a, enteredTime: edit.time };
      break;
    }
    case 'another': {
      const next = anotherDay(list, new Set(edit.lock), new Set(edit.seen));
      if (next.every((a, i) => a.candidate.id === list[i]!.candidate.id))
        throw new EditError(
          list.every((a) => edit.lock.includes(a.stopId ?? ''))
            ? 'Every stop is locked. Unlock one to see another version.'
            : 'These are the only places that fit what you asked. Try changing what you asked for.',
        );
      list = next;
      break;
    }
    case 'choose': {
      for (const p of edit.picks) {
        const i = idx(p.stopId);
        const a = list[i]!;
        const next =
          a.candidate.id === p.candidateId
            ? a.candidate
            : a.alternatives?.find((c) => c.id === p.candidateId);
        if (!next) throw new EditError('One of those places is no longer on offer. Swipe again.');
        let b = next === a.candidate ? a : swapIn(a, next);
        if (p.film && a.slot.kind === 'movie' && p.film !== a.slot.title) {
          const slot = { ...a.slot, title: p.film };
          const { showtimes: _old, enteredTime: _typed, ...rest } = b;
          b = { ...rest, slot };
          req = { ...req, slots: req.slots.map((s) => (s.id === slot.id ? slot : s)) };
        }
        list[i] = b;
      }
      // The day runs in the order the picks come in, so moving an activity sticks.
      const place = new Map(edit.picks.map((p, n) => [p.stopId, n]));
      if (edit.picks.length === list.length) {
        const was = list.map((a) => a.stopId);
        list.sort((x, y) => place.get(x.stopId ?? '')! - place.get(y.stopId ?? '')!);
        const order = new Map(list.map((a, n) => [a.slot.id, n]));
        req = {
          ...req,
          slots: req.slots
            .map((s) => ({ ...s, order: order.get(s.id) ?? s.order }))
            .sort((x, y) => x.order - y.order),
        };
        // One that moved finds a new time; "not before" still holds, as for a single move.
        list = list.map((a, n) =>
          was[n] === a.stopId || !a.slot.time
            ? a
            : {
                ...a,
                slot: {
                  ...a.slot,
                  time: a.slot.time.notBefore ? { notBefore: a.slot.time.notBefore } : {},
                },
              },
        );
      }
      if (new Set(list.map((a) => a.candidate.id)).size < list.length)
        throw new EditError(
          'The same place is in twice. Go back and pick another for one of them.',
        );
      break;
    }
    case 'more':
    case 'add':
      throw new EditError('That needs a search. Try again in a moment.');
    case 'relax': {
      // The user tapped a nearby option on an unfilled card: they chose to relax the rule.
      const card = plan.unfilled.find((u) => u.slotId === edit.slotId);
      const c = card?.relaxOptions.find((x) => x.id === edit.candidateId);
      const slot = req.slots.find((s) => s.id === edit.slotId);
      if (!card || !c || !slot) throw new EditError('That option is no longer available.');
      const relaxedSlot: Slot = { ...slot, containerHardness: 'soft' };
      if (!matchWhat(c, relaxedSlot, req.dietary).ok) {
        // They chose something else in the right place: that part of the request is dropped.
        delete relaxedSlot.cuisine;
        delete relaxedSlot.dish;
        delete relaxedSlot.venue;
        if (slot.kind === 'activity') delete relaxedSlot.title;
        if (!matchWhat(c, relaxedSlot, req.dietary).ok) relaxedSlot.dietWaived = true;
      }
      req = { ...req, slots: req.slots.map((s) => (s.id === slot.id ? relaxedSlot : s)) };
      const a: Assignment = {
        slot: relaxedSlot,
        candidate: c,
        why: `${whyFor(c, relaxedSlot, null)} You chose this instead: ${card.differs?.[c.id] ?? 'it is outside the place you asked for'}.`,
        reasons: [],
        alternatives: [],
      };
      const at = list.findIndex((x) => x.slot.order > slot.order);
      if (at < 0) list.push(a);
      else list.splice(at, 0, a);
      unfilled = plan.unfilled.filter((u) => u.slotId !== edit.slotId);
      break;
    }
  }

  for (const a of list)
    if (a.slot.kind === 'movie' && !a.showtimes)
      a.showtimes = await showtimesFor(
        a.candidate,
        a.slot.title ?? 'film',
        req.date,
        deps.showtimes ?? null,
      );
  return reschedule(plan, req, list, unfilled, deps);
}

/** Re-times the stops (same ids and votes), keeps free-time notes current and re-validates. */
export async function reschedule(
  plan: Plan,
  req: Req,
  list: Assignment[],
  unfilled: Plan['unfilled'],
  deps: { router: Router | null; now: Date },
): Promise<{ plan: Plan; requirements: Req; verdict: Verdict }> {
  // Legs between the same two places are reused, so only the ones that changed are routed again.
  const at = new Map(plan.stops.map((s) => [s.id, s.candidate]));
  const point = (id: string) => (id === 'start' ? plan.start : id === 'home' ? home : at.get(id));
  const home = plan.home ?? null;
  const known = plan.legs.flatMap((leg) => {
    const from = point(leg.fromId);
    const to = point(leg.toId);
    return from && to ? [{ from, to, leg }] : [];
  });
  const sched = await schedule(req, plan.start, list, {
    router: rememberRoutes(deps.router, known),
    home,
    fetchedAt: deps.now.toISOString(),
    mallName: (id) => MALLS.find((m) => m.id === id)?.name ?? null,
    idFor: (_a, i) => `${plan.id}_e${Date.now().toString(36)}${i}`,
  });
  const notes = plan.notes.filter((n) => !n.startsWith('Free time'));
  for (const g of sched.gaps) notes.push(`Free time ${clock12(g.from)} to ${clock12(g.to)}.`);
  const next: Plan = { ...plan, stops: sched.stops, legs: sched.legs, unfilled, notes };
  // What we said about the weather holds only while the same places are at the same times.
  const same = (a: Plan, b: Plan) =>
    a.stops.map((s) => s.candidate.id + s.start).join() ===
    b.stops.map((s) => s.candidate.id + s.start).join();
  if (next.movedFor && !same(plan, next)) next.movedFor = null;
  return { plan: next, requirements: req, verdict: validatePlan(next, req) };
}

export const EDIT_NO_OPTIONS = () =>
  new EditError('Say one thing you feel like, such as "a beach" or "pottery".');
