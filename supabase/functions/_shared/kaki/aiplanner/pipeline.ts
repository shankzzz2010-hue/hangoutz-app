// GENERATED from packages/shared/src/aiplanner/pipeline.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The planner pipeline: parse -> (one question, if essential) -> resolve -> retrieve -> rank ->
 * schedule -> validate -> narrate. Used by the plan-generate edge function and by demo mode, with
 * the same code. Dependencies are injected so tests and the benchmark run with zero keys.
 */
import type { KnownHours } from '../placeHours.ts';
import { withActivity } from './what.ts';
import { clock12, wetWindow, type PeopleSay } from '../context.ts';
import { dryArrangements, movedText, outdoors, wetMinutes } from './rain.ts';
import { areaCentre, fairMeetingPoint } from './areas.ts';
import { MALLS } from './mallData.ts';
import { placer } from './known.ts';
import type { LlmProvider, Usage } from './llm.ts';
import { readRequest, type Read } from './read.ts';
import { defaultDate, parseRules, questionFor } from './parse.ts';
import { rank } from './rank.ts';
import { withHints } from './hints.ts';
import { buildReasons, EMPTY_SOCIAL, type SocialContext } from './reasons.ts';
import {
  resolveContainer,
  resolvePoint,
  type Geocoder,
  type ResolvedContainer,
} from './resolve.ts';
import type { HiddenPlace } from './hidden.ts';
import { insideContainer, retrieveForSlot, type CandidateQuery } from './retrieve.ts';
import { dayAround, dayAsShared, NOTHING_ASKED, type SharedDay } from './around.ts';
import { requirementsFromSteps, withFrame, type DayFrame, type Step } from './steps.ts';
import { schedule, type Assignment } from './schedule.ts';
import { middleOf } from './meet.ts';
import { postalCode, resolveStart, splitStart } from './start.ts';
import { showtimesFor, type ShowtimeSource } from './sources.ts';
import type { GoogleClient } from './google.ts';
import { rememberRoutes, type Router } from './travel.ts';
import {
  candidateFromGoogle,
  forAdults,
  hoursOn,
  inSingapore,
  type GooglePlace,
} from './google.ts';
import { eventsFor, type EventRow } from './events.ts';
import { distanceKm, endMinutes, runningStarts, weekday, toMin } from './time.ts';
import type { Scored } from './rank.ts';
import { placeText, unfilledCard, whyFor } from './narrate.ts';
import { validatePlan } from './validate.ts';
import {
  applyEdit,
  assignmentsOf,
  EditError,
  KEPT_CHOICES,
  MOST_CHOICES,
  reschedule,
  type EditOp,
  type Req,
} from './edit.ts';
import {
  requirementsSchema,
  type Candidate,
  type MallRecord,
  type Plan,
  type Question,
  type Requirements,
  type Slot,
  type UnfilledCard,
  type Verdict,
} from './types.ts';

export type PlannerDeps = {
  now: Date;
  geocode: Geocoder;
  google: GoogleClient | null;
  catalogue: ((q: CandidateQuery) => Promise<Candidate[]>) | null;
  osm: ((q: CandidateQuery) => Promise<Candidate[]>) | null;
  /** Open places (Overture), kept in our own database. */
  open?: ((q: CandidateQuery) => Promise<Candidate[]>) | null;
  /** Opening hours we may keep, by place id (ADR-106). */
  knownHours?: (() => Promise<ReadonlyMap<string, KnownHours>>) | null;
  /** Every checked event listed in Hangoutz that has not ended. */
  events?: (() => Promise<EventRow[]>) | null;
  /** Approximate areas a group's members chose to share, for a fair meeting point. */
  groupAreas?: () => Promise<Array<{ area: string; people: number }>>;
  router: Router | null;
  showtimes: ShowtimeSource | null;
  llm: LlmProvider | null;
  /** The person's friends' names, removed from the text before a model sees it. */
  friends?: () => Promise<readonly string[]>;
  /** The official forecast for a date, or null when there is none yet. */
  forecast?: (date: string) => Promise<Plan['forecast']>;
  social?: SocialContext;
  /** Friends' hearts for one slot's candidates (server: the planner_friend_hearts RPC). */
  socialFor?: (pool: Candidate[], slot: Slot) => Promise<SocialContext>;
  seen?: Set<string>;
  /** What people who have been to these places answered, once enough agree. */
  peopleSay?: (pool: Candidate[]) => Promise<Map<string, PeopleSay[]>>;
  /** Is this person known to be an adult? Unknown counts as no: no bars or clubs. */
  adult?: () => Promise<boolean>;
  /** What this person said is not for them. */
  hidden?: () => Promise<readonly HiddenPlace[]>;
  /** What this person tends to keep or swap out, from their own planner use. */
  taste?: Map<string, number>;
  malls?: readonly MallRecord[];
  /** Deterministic ids in tests; random in production. */
  newId?: () => string;
};

const eventSource = (deps: PlannerDeps, date: string, fetchedAt: string) =>
  deps.events
    ? async (s: Slot) => eventsFor(s, date, await deps.events!(), placer(deps), fetchedAt)
    : null;

export type Kept = {
  stopId: string;
  voteIds: string[];
  candidateId?: string;
  enteredTime?: string | null;
};

export type PlanResult = {
  kind: 'plan';
  requirements: Requirements & { date: string };
  plan: Plan;
  verdict: Verdict;
  usage: Usage;
  parser: 'rules' | 'model';
  sourcesTried: string[];
};
export type QuestionResult = {
  kind: 'question';
  requirements: Requirements;
  question: Question;
  usage: Usage;
  parser: 'rules' | 'model';
};

/** The rules first; a model only for words they cannot read, and only when its answer checks out. */
export const parseRequest = async (text: string, deps: PlannerDeps): Promise<Read> => {
  const r = await readRequest(text, deps);
  return ORDERED.test(text) ? { ...r, req: { ...r.req, ordered: true } } : r;
};
/** "A, then B": the order is the person's own. */
const ORDERED =
  /\b(then|after(?:wards| that)?|before|followed by|(?:end|start|finish) (?:with|at|off)|finally|first)\b/i;

/** Who likes it, in numbers, for the reasons on its card. */
function withLikes(c: Candidate, s: SocialContext): Candidate {
  const ids = [c.id, c.catalogueId];
  const friends = new Set(s.hearts.filter((h) => ids.includes(h.candidateId)).map((h) => h.friendId)).size; // prettier-ignore
  const by = s.liked?.get(c.id) ?? (c.catalogueId ? s.liked?.get(c.catalogueId) : undefined);
  const people = by?.community ?? 0;
  return friends || people ? { ...c, likes: { friends, people } } : c;
}

let counter = 0;
const defaultId = () => `stop_${Date.now().toString(36)}_${(counter++).toString(36)}`;

/** Half an hour or so: near enough to home to be worth asking about before the whole island. */
const HOME_M = 7000;
/** Round the first stop, not the last one, so a little tighter than from stop to stop. */
const FANNED_M = 3500;
const MAX_CHOICES = 6;
/** Other good answers kept with each stop, for swaps and other versions. The page shows five. */
const SHOWN_CHOICES = KEPT_CHOICES;

/** One stop's shortlist: the chosen venue can be any of `ranked`, all of which meet every hard rule. */
type Shortlist = {
  slot: Slot & { suggestion?: boolean };
  ranked: Scored[];
  social: SocialContext;
  kept: Kept | undefined;
  locked: boolean;
};

/** Picks one venue per stop: the total of (dislike + travel) is smallest, no venue twice. */
function leastTravel(
  lists: Shortlist[],
  start: { lat: number; lng: number } | null,
  kmWeight: number,
): number[] {
  type Path = { cost: number; picks: number[]; ids: string[] };
  let paths: Array<Path & { at: Candidate | null }> = [{ cost: 0, picks: [], ids: [], at: null }];
  for (const l of lists) {
    const next: typeof paths = [];
    const options = l.locked ? l.ranked.slice(0, 1) : l.ranked.slice(0, MAX_CHOICES);
    options.forEach((o, i) => {
      const c = o.candidate;
      let best: (typeof paths)[number] | null = null;
      for (const p of paths) {
        if (p.ids.includes(c.id)) continue;
        const from = p.at ?? start;
        const cost =
          p.cost + (l.ranked[0]!.score - o.score) + (from ? distanceKm(from, c) * kmWeight : 0);
        if (!best || cost < best.cost)
          best = { cost, picks: [...p.picks, i], ids: [...p.ids, c.id], at: c };
      }
      if (best) next.push(best);
    });
    if (!next.length) return lists.map(() => 0);
    paths = next;
  }
  return paths.reduce((b, p) => (p.cost < b.cost ? p : b), paths[0]!).picks;
}

const cheapestPicks = (lists: Shortlist[]) =>
  lists.map((l) => {
    if (l.locked) return 0;
    let best = 0;
    l.ranked.slice(0, MAX_CHOICES).forEach((r, i) => {
      const a = r.candidate.cost?.min ?? Infinity;
      if (a < (l.ranked[best]!.candidate.cost?.min ?? Infinity)) best = i;
    });
    return best;
  });

/** Higher is better: hard rules first, then how well it reads as a day. */
export function planScore(plan: Plan, verdict: Verdict, matchScore: number): number {
  const failed = verdict.checks.filter((c) => !c.ok && !c.id.startsWith('filled:')).length;
  const travel = plan.legs.reduce((n, l) => n + l.minutes, 0);
  let idle = 0;
  const starts = runningStarts(plan.stops);
  plan.stops.forEach((s, i) => {
    const prev = plan.stops[i - 1];
    const leg = plan.legs.find((l) => l.toId === s.id);
    if (prev)
      idle += Math.max(
        0,
        starts[i]! - (starts[i - 1]! + prev.durationMinutes) - (leg?.minutes ?? 0) - 15,
      );
  });
  return (
    (verdict.status === 'fail' ? -1000 : 0) - failed * 15 + matchScore - travel * 0.4 - idle * 0.08
  );
}

/** A finalist's live hours, price and rating. Shown for this answer only; never stored. */
function withDetails(c: Candidate, p: GooglePlace, dow: number, fetchedAt: string): Candidate {
  const fresh = candidateFromGoogle(p, fetchedAt);
  const h = hoursOn(p, dow);
  const known = !!p.regularOpeningHours?.periods?.length;
  return {
    ...c,
    cost: fresh?.cost ?? c.cost,
    rating: fresh?.rating ?? c.rating,
    ...(fresh?.wheelchair != null ? { wheelchair: fresh.wheelchair } : {}),
    hours: h
      ? { ...h, prov: c.prov }
      : known
        ? // Hours are published and there are none that day: closed.
          { open: '23:59', close: '23:59', prov: c.prov }
        : c.hours,
  };
}

/** Dhoby Ghaut, where three MRT lines meet. */
const CITY = { lat: 1.299, lng: 103.8455 };

export async function generate(
  text: string,
  deps: PlannerDeps,
  opts: {
    date?: string;
    start?: string | null;
    unattended?: boolean;
    /** Places already chosen: every one is in the plan. */
    around?: Candidate[];
    /** A plan someone shared: its stops, in its order. */
    shared?: SharedDay;
    /** The day as rows, instead of a sentence. */
    steps?: readonly Step[];
    frame?: DayFrame;
    /** Towns or stations the others set off from. Used for this plan only. */
    others?: readonly string[];
  } = {},
): Promise<PlanResult | QuestionResult> {
  const said = splitStart(text, opts.start);
  const parsed = opts.steps?.length
    ? {
        req: requirementsFromSteps(opts.steps, deps.now, opts.frame, deps.malls ?? MALLS),
        parser: 'rules' as const,
        usage: { tokensIn: 0, tokensOut: 0 },
      }
    : said.text.trim()
      ? await parseRequest(said.text, deps)
      : { req: NOTHING_ASKED, parser: 'rules' as const, usage: { tokensIn: 0, tokensOut: 0 } };
  const req = {
    ...withFrame(parsed.req, opts.frame),
    ...(opts.date ? { date: opts.date } : {}),
  };
  const q = questionFor(req, deps.now);
  if (q && !opts.unattended)
    return {
      kind: 'question',
      requirements: req,
      question: q,
      usage: parsed.usage,
      parser: parsed.parser,
    };
  const result = await buildPlan(
    req,
    deps,
    undefined,
    said.start,
    opts.around ?? [],
    opts.shared,
    opts.others,
  );
  return { ...result, usage: parsed.usage, parser: parsed.parser };
}

/** Google's part of a shared plan is only ids, so each place is asked for again, for this person. */
async function lookUpShared(
  day: SharedDay,
  deps: PlannerDeps,
  notes: string[],
): Promise<SharedDay> {
  const adult = (await deps.adult?.().catch(() => false)) ?? false;
  const stops = await Promise.all(
    day.stops.map(async (s, i) => {
      if (!s.google) return s;
      const p = await deps.google?.details(s.google, `shared${i}`).catch(() => null);
      // A home has an address type and nothing else; a shared plan never leads to one.
      const home = p?.types?.some((t) => /^(street_address|premise|subpremise)$/.test(t));
      const c = p && !home ? candidateFromGoogle(p, deps.now.toISOString()) : null;
      return c && inSingapore(c) && (adult || !forAdults(c)) ? { ...s, candidate: c } : s;
    }),
  );
  const lost = stops.filter((s) => !s.candidate).length;
  if (lost)
    notes.push(
      `${lost === 1 ? 'One stop' : `${lost} stops`} could not be looked up just now, so ${lost === 1 ? 'it is' : 'they are'} left out. The shared plan still shows ${lost === 1 ? 'it' : 'them'}.`,
    );
  return { ...day, stops };
}

/** Retrieval, ranking, scheduling and validation for parsed requirements. */
export async function buildPlan(
  reqIn: Requirements,
  deps: PlannerDeps,
  keep: Map<string, Kept> = new Map(),
  /** Where they set off from, when given on its own. Used here, then dropped: never in the result. */
  from: string | null = null,
  /** Places the person chose already. Every one stays; only the gaps are searched for. */
  around: Candidate[] = [],
  /** A plan someone shared, instead: nothing is added, moved or swapped, only timed for them. */
  shared?: SharedDay,
  /** Where the others set off from: only to find somewhere fair. Never in the result. */
  others: readonly string[] = [],
): Promise<Omit<PlanResult, 'usage' | 'parser'>> {
  const malls = deps.malls ?? MALLS;
  const fetchedAt = deps.now.toISOString();
  const newId = deps.newId ?? defaultId;
  const notes: string[] = [];
  const dateAssumed = !reqIn.date;
  const theirs = shared ? dayAsShared(await lookUpShared(shared, deps, notes)) : null;
  const day =
    theirs ?? (around.length ? dayAround(around, reqIn) : { slots: reqIn.slots, fixed: new Map() });
  const fixed: Map<string, Candidate> = day.fixed;
  const req = {
    ...reqIn,
    slots: (day.slots as Array<Slot & { suggestion?: boolean }>).filter((s) => !s.suggestion),
    date: reqIn.date ?? defaultDate(deps.now),
    // Gaps we fill are suggestions, and are labelled as such.
    ...(around.length ? { openEnded: true } : {}),
    ...(theirs ? { openEnded: false, ordered: true } : {}),
    ...(theirs?.startTime ? { startTime: theirs.startTime } : {}),
  };
  if (from) delete req.start;
  if (dateAssumed)
    notes.push(`No date given, so this plan is for Saturday ${req.date}. Change it any time.`);
  const social = deps.social ?? EMPTY_SOCIAL;

  const leaving = from ?? req.start?.label ?? null;
  // None of these waits for another, so they are asked for together.
  const known = req.slots.map((s) => withActivity(s));
  const [start, forecast, hinted] = await Promise.all([
    leaving ? resolveStart(leaving, placer(deps), fetchedAt, malls) : null,
    deps.forecast?.(req.date).catch(() => null) ?? null,
    !around.length && !theirs && deps.google && !deps.google.blocked
      ? withHints(known, deps.llm)
      : null,
  ]);
  if (leaving && !start)
    notes.push(
      `Couldn't find ${postalCode(leaving) ? 'that postal code' : `"${leaving}"`} on OneMap, so travel from it isn't shown.`,
    );

  const containers = new Map<string, ResolvedContainer>();
  const resolveC = async (s: Slot) => {
    if (!s.container) return null;
    const key = JSON.stringify(s.container);
    if (!containers.has(key))
      containers.set(key, await resolveContainer(s.container, placer(deps), fetchedAt, malls));
    return containers.get(key)!;
  };

  /** Where a named place is, so the stops around it can be near it. */
  const venuePoint = async (s: Slot) =>
    s.venue && s.kind === 'activity'
      ? await resolvePoint(s.venue, placer(deps), fetchedAt, malls).catch(() => null)
      : null;

  const wet = wetWindow(forecast);
  // Open-ended requests ("plan a fun day"): propose up to two stops near the start, labelled suggestion.
  const slots: Array<Slot & { suggestion?: boolean }> =
    around.length || theirs ? [...day.slots] : (hinted?.slots ?? known);
  if (req.openEnded && slots.length === 0) {
    slots.push(
      {
        id: 'sg1',
        order: 0,
        kind: 'activity',
        title: req.rainy || wet ? 'Something indoors' : 'Something to do',
        ...(req.ideasAt ? { container: req.ideasAt } : {}),
        containerHardness: req.ideasAt ? 'hard' : 'soft',
        userRequested: true,
        suggestion: true,
      },
      {
        id: 'sg2',
        order: 1,
        kind: 'meal',
        mealType: 'lunch',
        ...(req.ideasAt ? { container: req.ideasAt } : {}),
        containerHardness: req.ideasAt ? 'hard' : 'soft',
        userRequested: true,
        suggestion: true,
      },
    );
    notes.push("You didn't name any stops, so these are suggestions. Swap or remove them freely.");
  }

  const theirPoints = (
    await Promise.all(
      others
        .slice(0, 11)
        .map((o) => resolveStart(o, placer(deps), fetchedAt, malls).catch(() => null)),
    )
  ).flatMap((p) => (p ? [{ lat: p.lat, lng: p.lng, people: 1 }] : []));
  const areas = (await deps.groupAreas?.().catch(() => [])) ?? [];
  const groupPoints = areas.flatMap((a) => {
    const c = areaCentre(a.area);
    return c ? [{ ...c, people: a.people }] : [];
  });
  const meet = start || theirPoints.length ? null : fairMeetingPoint(areas);
  if (meet)
    notes.push(
      `Fair place to meet: ${meet.name} MRT, worked out from the approximate areas people in this group chose to share.`,
    );
  const rankReq = forecast?.wet ? { ...req, rainy: true } : req;
  /** Where people come from: the start they typed, else the areas the group chose to share. */
  const otherPoints = [...theirPoints, ...groupPoints];
  const people = [
    ...(start
      ? [{ lat: start.lat, lng: start.lng, people: otherPoints.length ? 1 : (req.group ?? 1) }]
      : []),
    ...otherPoints,
  ];
  const [adult, hidden] = await Promise.all([
    deps.adult?.().catch(() => false) ?? false,
    deps.hidden?.() ?? [],
  ]);

  // 1. Shortlists: every venue on them meets every hard rule for its stop.
  const lists: Shortlist[] = [];
  const unfilled: UnfilledCard[] = [];
  const used = new Set<string>();
  const tried = new Set<string>();
  let prev: { lat: number; lng: number } | null = null;
  /** The middle of where everyone sets off from, when it is not just one person. */
  const middle =
    otherPoints.length && (start || theirPoints.length)
      ? // The same middle as the map draws: nobody's trip is longer than it has to be.
        (middleOf(people) ?? people[0]!)
      : null;
  const seen = deps.seen ?? new Set<string>();
  /** Stops whose place was only a preference and could not be met there. */
  const outside = new Set<string>();

  /**
   * Searches already on their way. A stop with a place of its own waits for nobody; one without
   * looks round the first stop found, so everything after it is asked for at once.
   */
  const early = new Map<string, ReturnType<typeof retrieveForSlot>>();
  const search = (
    slot: Slot & { suggestion?: boolean },
    rc: ResolvedContainer | null,
    near: { lat: number; lng: number },
    beside: boolean,
    besideM?: number,
  ) =>
    retrieveForSlot(
      slot,
      rc,
      near,
      {
        google: deps.google,
        catalogue: deps.catalogue,
        osm: deps.osm,
        open: deps.open ?? null,
        knownHours: deps.knownHours ?? null,
        events: slot.suggestion ? null : eventSource(deps, req.date, fetchedAt),
        fetchedAt,
        dow: weekday(req.date),
        date: req.date,
        beside,
        ...(besideM ? { besideM } : {}),
        adult,
        hidden,
      },
      req.dietary,
    );
  const begin = (id: string, going: ReturnType<typeof retrieveForSlot>) => {
    going.catch(() => undefined); // still thrown where it is awaited
    early.set(id, going);
  };
  await Promise.all(
    slots.map(async (s) => {
      if (fixed.has(s.id) || !s.container) return;
      const rc = await resolveC(s).catch(() => null);
      if (rc && !rc.maybeBrands.length) begin(s.id, search(s, rc, rc.malls[0] ?? rc.points[0] ?? CITY, false)); // prettier-ignore
    }),
  );
  let fanned = false;

  for (const slot of slots) {
    const chosen = fixed.get(slot.id);
    if (chosen) {
      const s = deps.socialFor ? await deps.socialFor([chosen], slot) : social;
      lists.push({
        slot,
        ranked: [{ candidate: chosen, score: 100 }],
        social: s,
        kept: undefined,
        locked: true,
      });
      used.add(chosen.id);
      prev = chosen;
      continue;
    }
    const rc = await resolveC(slot);
    // A brand has no single address, so not finding one is no news.
    const lost = rc?.unresolved.filter((u) => !deps.google || !rc.maybeBrands.includes(u)) ?? [];
    if (lost.length) notes.push(`Couldn't place "${lost.join('", "')}" on the map.`);
    // A stop with no place of its own: near the stop before, else near the next place named, so the
    // day stays in one part of the island; else between everyone, else near the start, else the city
    // centre, which every line reaches.
    let near = prev ?? rc?.malls[0] ?? rc?.points[0] ?? null;
    for (const later of near ? [] : slots.slice(slots.indexOf(slot) + 1)) {
      const at = await resolveC(later);
      near = fixed.get(later.id) ?? at?.malls[0] ?? at?.points[0] ?? (await venuePoint(later));
      if (near) break;
    }
    /** A stop of this day to stay close to, not just somewhere to look from. */
    const byDay = near;
    /** Where everyone sets off from. With no other stop to follow, the day starts round here. */
    const origin = middle ?? start ?? meet;
    const fromHome = !near && !rc && !!origin;
    near ??= origin ?? CITY;
    const got = await (early.get(slot.id) ??
      search(slot, rc, near, !!byDay || fromHome, fromHome ? HOME_M : undefined));
    got.sourcesTried.forEach((s) => tried.add(s));
    // From here on the stop is what we could read it as, so every later check agrees with it.
    if (got.reading) {
      Object.assign(slot, got.reading);
      // The request the page shows is another copy of it.
      req.slots = req.slots.map((s) => (s.id === slot.id ? { ...s, ...got.reading } : s));
    }
    notes.push(...got.notes.slice(0, 2));
    const hard = slot.containerHardness === 'hard';
    let pool = got.inside.filter((c) => !used.has(c.id));
    if (req.wheelchair) pool = pool.filter((c) => c.wheelchair !== false);
    if (!pool.length && !hard) {
      pool = got.relaxed.filter((c) => !used.has(c.id));
      if (pool.length && slot.container) outside.add(slot.id);
    }
    const slotSocial = deps.socialFor && pool.length ? await deps.socialFor(pool, slot) : social;
    const ranked = rank(pool, slot, rankReq, {
      people,
      near: prev ?? near,
      byDay:
        slot.container && !outside.has(slot.id) && (rc?.malls.length || rc?.points.length)
          ? null
          : byDay,
      placeAsked: !!slot.container && !outside.has(slot.id),
      isInside: (c) => insideContainer(c, rc),
      ...(fromHome ? { home: origin } : {}),
      social: slotSocial,
      seen,
      ...(deps.taste ? { taste: deps.taste } : {}),
    });
    const k = keep.get(slot.id);
    const i = k?.candidateId ? ranked.findIndex((r) => r.candidate.id === k.candidateId) : -1;
    if (i > 0) ranked.unshift(...ranked.splice(i, 1));
    if (!ranked.length) {
      if (slot.suggestion) continue;
      unfilled.push(
        unfilledCard(
          slot,
          got.relaxed,
          got.otherHere,
          slot.kind === 'meal' ? (req.dietary ?? []) : [],
          slot.time?.notBefore ?? slot.time?.target ?? null,
        ),
      );
      continue;
    }
    for (const r of ranked) r.candidate = withLikes(r.candidate, slotSocial);
    lists.push({ slot, ranked, social: slotSocial, kept: k, locked: i >= 0 });
    used.add(ranked[0]!.candidate.id);
    prev = ranked[0]!.candidate;
    // Our own data answers at once, so it can look round each stop in turn; only Google is waited for.
    if (!fanned && deps.google && !deps.google.blocked) {
      fanned = true;
      for (const later of slots.slice(slots.indexOf(slot) + 1))
        if (!early.has(later.id) && !fixed.has(later.id) && !later.container && !later.venue)
          begin(later.id, search(later, null, prev, true, FANNED_M));
    }
  }

  const said = await deps
    .peopleSay?.(lists.flatMap((l) => l.ranked.slice(0, MAX_CHOICES).map((r) => r.candidate)))
    .catch(() => null);
  if (said)
    for (const l of lists)
      for (const r of l.ranked) {
        const say = said.get(r.candidate.id);
        if (say?.length) r.candidate = { ...r.candidate, say };
      }

  const showtimes = new Map<string, Awaited<ReturnType<typeof showtimesFor>>>();
  const assign = async (picks: number[]): Promise<Assignment[]> => {
    const out: Assignment[] = [];
    for (const [n, l] of lists.entries()) {
      const c = l.ranked[picks[n] ?? 0]!.candidate;
      const mallName = c.mallId ? (malls.find((m) => m.id === c.mallId)?.name ?? null) : null;
      const practical =
        c.mallId && out.at(-1)?.candidate.mallId === c.mallId ? ['Same mall as the last stop'] : [];
      const taken = new Set(lists.map((x, j) => x.ranked[picks[j] ?? 0]!.candidate.id));
      const a: Assignment = {
        slot: l.slot,
        candidate: c,
        why: whyFor(c, l.slot, mallName),
        reasons: buildReasons(c, l.slot, req, l.social, practical),
        alternatives: l.ranked
          .map((r) => r.candidate)
          .filter((x) => !taken.has(x.id))
          .slice(0, SHOWN_CHOICES),
        ...(l.kept
          ? {
              stopId: l.kept.stopId,
              voteIds: l.kept.voteIds,
              enteredTime: l.kept.enteredTime ?? null,
            }
          : {}),
        ...(l.slot.suggestion ? { suggestion: true } : {}),
      };
      if (l.slot.kind === 'movie') {
        const key = `${c.id}|${l.slot.title ?? ''}`;
        if (!showtimes.has(key))
          showtimes.set(
            key,
            await showtimesFor(c, l.slot.title ?? 'film', req.date, deps.showtimes),
          );
        a.showtimes = showtimes.get(key)!;
      }
      out.push(a);
    }
    return out;
  };

  const end = req.end
    ? await resolvePoint(req.end.label, placer(deps), fetchedAt, malls).catch(() => null)
    : start;
  const home = end ? { label: end.label, lat: end.lat, lng: end.lng } : null;
  const googleBlocked = deps.google ? deps.google.blocked : 'no_key';
  const planId = newId();
  const ids = new Map<string, string>();
  const make = async (picks: number[], router: Router | null) => {
    const assignments = await assign(picks);
    const sched = await schedule(req, start, assignments, {
      router,
      fetchedAt,
      home,
      mallName: (id) => malls.find((m) => m.id === id)?.name ?? null,
      // The same stop keeps one id across the versions being compared.
      idFor: (a) => {
        if (!ids.has(a.slot.id)) ids.set(a.slot.id, newId());
        return ids.get(a.slot.id)!;
      },
    });
    const plan: Plan = {
      id: planId,
      date: req.date,
      dateAssumed,
      start: start
        ? { label: start.label, lat: start.lat, lng: start.lng, prov: start.prov }
        : null,
      home,
      stops: sched.stops,
      legs: sched.legs,
      unfilled,
      notes,
      coverage: !deps.google || googleBlocked ? 'limited' : 'full',
      forecast,
    };
    const verdict = validatePlan(plan, req);
    const matchScore = lists.reduce((n, l, i) => n + l.ranked[picks[i] ?? 0]!.score, 0);
    return { picks, plan, verdict, gaps: sched.gaps, score: planScore(plan, verdict, matchScore) };
  };

  // 2. At least two versions: the best match for each stop, and the least running about. A budget
  // adds the cheapest. They are compared on estimates, so only the winner uses the route service.
  const seenPicks = new Set<string>();
  const versions = [
    lists.map(() => 0),
    leastTravel(lists, start, 6),
    leastTravel(lists, start, 2),
    ...(req.budgetPerPerson && !req.budgetPerPerson.min ? [cheapestPicks(lists)] : []),
  ].filter((p) => {
    const k = p.join();
    if (
      seenPicks.has(k) ||
      new Set(p.map((x, i) => lists[i]!.ranked[x]!.candidate.id)).size < p.length
    )
      return false;
    seenPicks.add(k);
    return true;
  });
  const router = rememberRoutes(deps.router, []);
  const drafts: Array<Awaited<ReturnType<typeof make>>> = [];
  for (const p of versions.length ? versions : [lists.map(() => 0)])
    drafts.push(await make(p, null));
  drafts.sort((a, b) => b.score - a.score);
  /** Asks for every leg at once, at about the right hour, so the timetable below finds them ready. */
  const routed = (draft: Awaited<ReturnType<typeof make>>) => {
    const { stops, start: from, home: to } = draft.plan;
    const at = (c: Candidate) => ({ lat: c.lat, lng: c.lng, mallId: c.mallId });
    const points = [
      ...(from ? [{ p: { lat: from.lat, lng: from.lng, mallId: null }, leaves: stops[0]?.start }] : []),
      ...stops.map((x) => ({ p: at(x.candidate), leaves: x.end })),
      ...(to ? [{ p: { lat: to.lat, lng: to.lng, mallId: null }, leaves: undefined }] : []),
    ]; // prettier-ignore
    if (router)
      points.slice(1).forEach((x, i) => {
        void router(points[i]!.p, x.p, req.transport, req.date, points[i]!.leaves ?? '10:00').catch(() => null); // prettier-ignore
      });
    return make(draft.picks, router);
  };
  let best = await routed(drafts[0]!);

  // 3. Repair: check the finalists' real hours, then replace any stop that breaks a rule.
  const checked = new Set<string>();
  for (let round = 0; round < 3; round++) {
    let learned = false;
    for (const [n, l] of lists.entries()) {
      const r = l.ranked[best.picks[n] ?? 0]!;
      // A rated search already brought hours, rating and price.
      if (
        r.candidate.provider !== 'google_places' ||
        r.candidate.reviews != null ||
        r.candidate.hours ||
        checked.has(r.candidate.id)
      )
        continue;
      checked.add(r.candidate.id);
      const d = await deps.google?.details(r.candidate.providerId, l.slot.id);
      if (!d) continue;
      r.candidate = withDetails(r.candidate, d, weekday(req.date), fetchedAt);
      learned = true;
    }
    if (learned) best = await make(best.picks, router);
    const failed = best.verdict.checks.filter((c) => !c.ok);
    if (!failed.length) break;
    const over = failed.some((c) => c.id === 'budget');
    let fixed: typeof best | null = null;
    for (const [n, l] of lists.entries()) {
      const stop = best.plan.stops.find(
        (s) => s.slotId === l.slot.id || s.id === ids.get(l.slot.id),
      );
      const broken = failed.some(
        (c) => c.id === `hours:${stop?.id}` || c.id.endsWith(`:${l.slot.id}`),
      );
      if (l.locked || (!broken && !over)) continue;
      for (let i = 0; i < Math.min(MAX_CHOICES, l.ranked.length); i++) {
        const c = l.ranked[i]!.candidate;
        if (i === best.picks[n] || best.plan.stops.some((s) => s.candidate.id === c.id)) continue;
        const v = await make(
          best.picks.map((x, j) => (j === n ? i : x)),
          null,
        );
        if (v.score > (fixed ?? best).score) fixed = v;
      }
    }
    if (!fixed) break;
    best = await routed(fixed);
  }

  // 4. Rain: run the same day in another order, or at another hour, when that keeps it dry.
  const openLists = new Set(
    lists.flatMap((l, i) =>
      outdoors({ candidate: l.ranked[best.picks[i] ?? 0]!.candidate, title: l.slot.title ?? null })
        ? [i]
        : [],
    ),
  );
  if (wet && openLists.size) {
    const open = new Set([...openLists].map((i) => ids.get(lists[i]!.slot.id) ?? ''));
    const before = wetMinutes(best.plan, wet, open);
    if (before >= 30) {
      const was = [...lists];
      const picksWas = best.picks;
      let dry: { a: (typeof tries)[number]; v: typeof best; min: number } | null = null;
      const tries = dryArrangements(
        was.map((l) => l.slot),
        openLists,
        wet,
        !!req.ordered,
      );
      const arrange = (a: (typeof tries)[number]) => {
        lists.splice(
          0,
          lists.length,
          ...a.order.map((i) => {
            const l = was[i]!;
            const target = a.targets.get(i);
            return target ? { ...l, slot: { ...l.slot, time: { target } } } : l;
          }),
        );
        return a.order.map((i) => picksWas[i] ?? 0);
      };
      for (const a of tries) {
        const v = await make(arrange(a), null);
        const min = wetMinutes(v.plan, wet, open);
        const ends = v.plan.stops.at(-1)?.end ?? '00:00';
        if (v.verdict.status === 'fail' && best.verdict.status !== 'fail') continue;
        if (ends < '06:00' || min > before - 30) continue;
        if (!dry || min < dry.min || (min === dry.min && v.score > dry.v.score))
          dry = { a, v, min };
      }
      if (dry) {
        best = await make(arrange(dry.a), router);
        const at = new Map(lists.map((l, k) => [l.slot.id, { k, slot: l.slot }]));
        req.slots = req.slots
          .map((s) => {
            const n = at.get(s.id);
            return n ? { ...s, order: n.k, ...(n.slot.time ? { time: n.slot.time } : {}) } : s;
          })
          .sort((x, y) => x.order - y.order);
        best.plan.movedFor = movedText(best.plan, wet, open);
      } else lists.splice(0, lists.length, ...was);
    }
  }
  if (wet && req.openEnded && !openLists.size && !best.plan.movedFor && best.plan.stops.length)
    best.plan.movedFor = `Showers are forecast ${wet.words}, so we kept this day indoors. Bring an umbrella for the walks between.`;

  const { plan, verdict } = best;
  for (const l of lists) {
    const stop = plan.stops.find((s) => s.id === (l.kept?.stopId ?? ids.get(l.slot.id)));
    if (stop && outside.has(l.slot.id))
      notes.push(
        `${stop.candidate.name} is outside ${placeText(l.slot)}: nothing there matched, so this is the closest fit.`,
      );
  }
  const last = plan.stops.at(-1);
  if (
    req.endTime &&
    last &&
    runningStarts(plan.stops).at(-1)! + last.durationMinutes >
      endMinutes(req.startTime ?? plan.stops[0]!.start, req.endTime)
  )
    notes.push(
      `This runs to ${clock12(last.end)}, past the ${clock12(req.endTime)} you wanted. Start earlier or take a stop out.`,
    );
  for (const g of best.gaps) notes.push(`Free time ${clock12(g.from)} to ${clock12(g.to)}.`);
  if (plan.coverage === 'limited')
    notes.push(
      deps.google
        ? "Google Maps searches are used up for now, so some places come from open map data, which misses many. The full search is back after 4pm Singapore time, or next month if the month's searches are gone. Check opening hours before you go."
        : 'Google Maps search is off here, so these places come from open map data. Check opening hours before you go.',
    );
  return { kind: 'plan', requirements: req, plan, verdict, sourcesTried: [...tried] };
}

const MEAL_WORD =
  /\b(breakfast|brunch|lunch|dinner|supper|tea|dessert|snack|coffee|kopi|bubble tea|ice cream)\b/i;

/**
 * "Add a stop" in place: parses one stop from the user's words, searches for that stop only
 * (existing stops keep their venues, ids and votes) and re-times the day. An unfillable stop
 * becomes a "couldn't fill" card, never a substitute.
 */
export async function addStop(
  plan: Plan,
  req: Req,
  text: string,
  deps: PlannerDeps,
): Promise<{ plan: Plan; requirements: Req; verdict: Verdict }> {
  const malls = deps.malls ?? MALLS;
  const words = text.trim().slice(0, 200);
  if (words.length < 3)
    throw new EditError('Say what to add, like "dessert" or "a walk in a park".');
  if (plan.stops.length + plan.unfilled.length >= 10)
    throw new EditError('A day plan can have up to 10 stops.');
  const parsed = parseRules(words, deps.now, malls).slots;
  if (parsed.length === 0)
    throw new EditError(`Couldn't find a stop in "${words}". Try "dessert" or "a walk in a park".`);
  if (parsed.length > 1) throw new EditError('Add one stop at a time.');
  const n = req.slots.reduce((m, s) => Math.max(m, s.order), -1) + 1;
  const ids = new Set(req.slots.map((s) => s.id));
  let id = `add${n}`;
  for (let k = n; ids.has(id); k++) id = `add${k + 1}`;

  // Where it goes: by its time if the user gave one, otherwise last.
  const at = parsed[0]!.time?.target ?? parsed[0]!.time?.notBefore ?? null;
  const list = assignmentsOf(plan, req);
  let pos = list.length;
  if (at) {
    const i = plan.stops.findIndex((s) => s.start > at);
    if (i >= 0) pos = i;
  }
  const slot: Slot = withActivity({
    ...parsed[0]!,
    id,
    order: pos - 0.5,
    userRequested: true,
  });
  // "japanese" alone defaults to lunch in the parser; here the meal follows where it lands.
  if (slot.kind === 'meal' && !MEAL_WORD.test(words)) {
    const t = at ?? plan.stops[pos - 1]?.end ?? '12:00';
    slot.mealType =
      t < '11:00' ? 'breakfast' : t < '15:00' ? 'lunch' : t < '17:00' ? 'snack' : 'dinner';
  }
  const slots = [...req.slots, slot]
    .sort((a, b) => a.order - b.order)
    .map((s, i) => ({ ...s, order: i }));
  const placed0 = slots.find((s) => s.id === id)!;
  const placed =
    deps.google && !deps.google.blocked
      ? (await withHints([placed0], deps.llm)).slots[0]!
      : placed0;
  const extraDiet = parseRules(words, deps.now, malls).dietary ?? [];
  const dietary = [...new Set([...(req.dietary ?? []), ...extraDiet])];
  const nextReq: Req = { ...req, slots, ...(dietary.length ? { dietary } : {}) };

  const fetchedAt = deps.now.toISOString();
  const rc = placed.container
    ? await resolveContainer(placed.container, placer(deps), fetchedAt, malls)
    : null;
  const before = list[pos - 1]?.candidate ?? list[pos]?.candidate ?? null;
  const near = before ??
    rc?.malls[0] ??
    rc?.points[0] ??
    plan.start ?? { lat: 1.3521, lng: 103.8198 };
  const got = await retrieveForSlot(
    placed,
    rc,
    near,
    {
      google: deps.google,
      catalogue: deps.catalogue,
      osm: deps.osm,
      open: deps.open ?? null,
      knownHours: deps.knownHours ?? null,
      events: eventSource(deps, nextReq.date, fetchedAt),
      fetchedAt,
      dow: weekday(nextReq.date),
      date: nextReq.date,
      adult: (await deps.adult?.().catch(() => false)) ?? false,
      hidden: (await deps.hidden?.()) ?? [],
    },
    nextReq.dietary,
  );
  if (got.reading) Object.assign(placed, got.reading);
  const used = new Set(list.map((a) => a.candidate.id));
  let pool = got.inside.filter((c) => !used.has(c.id));
  let outside = false;
  if (!pool.length && placed.containerHardness !== 'hard') {
    pool = got.relaxed.filter((c) => !used.has(c.id));
    outside = pool.length > 0 && !!placed.container;
  }
  const social =
    deps.socialFor && pool.length
      ? await deps.socialFor(pool, placed)
      : (deps.social ?? EMPTY_SOCIAL);
  const ranked = rank(pool, placed, nextReq, {
    people: plan.start
      ? [{ lat: plan.start.lat, lng: plan.start.lng, people: nextReq.group ?? 1 }]
      : [],
    near,
    placeAsked: !!placed.container && !outside,
    isInside: (c) => insideContainer(c, rc),
    social,
    ...(deps.seen ? { seen: deps.seen } : {}),
    ...(deps.taste ? { taste: deps.taste } : {}),
  });
  const chosen = ranked[0];
  const relabeled = list.map((a) => ({
    ...a,
    slot: slots.find((s) => s.id === a.slot.id) ?? a.slot,
  }));
  let unfilled = plan.unfilled;
  const extra: string[] = got.notes.slice(0, 2);
  if (!chosen) {
    unfilled = [
      ...unfilled,
      unfilledCard(
        placed,
        got.relaxed,
        got.otherHere,
        placed.kind === 'meal' ? (nextReq.dietary ?? []) : [],
        placed.time?.notBefore ?? placed.time?.target ?? null,
      ),
    ];
  } else {
    const c = chosen.candidate;
    const mallName = c.mallId ? (malls.find((m) => m.id === c.mallId)?.name ?? null) : null;
    if (outside)
      extra.push(
        `${c.name} is outside ${placeText(placed)}: nothing there matched, so this is the closest fit.`,
      );
    const a: Assignment = {
      slot: placed,
      candidate: c,
      why: whyFor(c, placed, mallName),
      reasons: buildReasons(c, placed, nextReq, social, []),
      alternatives: ranked.slice(1, 1 + SHOWN_CHOICES).map((r) => r.candidate),
    };
    if (placed.kind === 'movie')
      a.showtimes = await showtimesFor(c, placed.title ?? 'film', req.date, deps.showtimes);
    relabeled.splice(pos, 0, a);
  }
  const out = await reschedule(
    { ...plan, notes: [...plan.notes, ...extra] },
    nextReq,
    relabeled,
    unfilled,
    { router: deps.router, now: deps.now },
  );
  return out;
}

/** More places for one stop, round where the day now is. The plan itself does not change. */
export async function moreChoices(
  plan: Plan,
  req: Req,
  stopId: string,
  near: { lat: number; lng: number },
  deps: PlannerDeps,
): Promise<{ plan: Plan; requirements: Req; verdict: Verdict }> {
  const stop = plan.stops.find((s) => s.id === stopId);
  const slot = req.slots.find((s) => s.id === stop?.slotId);
  if (!stop || !slot) throw new EditError('That stop is not in this plan.');
  const fetchedAt = deps.now.toISOString();
  const rc = slot.container
    ? await resolveContainer(slot.container, placer(deps), fetchedAt, deps.malls ?? MALLS)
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
      dow: weekday(req.date),
      date: req.date,
      beside: true,
      adult: (await deps.adult?.().catch(() => false)) ?? false,
      hidden: (await deps.hidden?.()) ?? [],
    },
    req.dietary,
  );
  const had = new Set(plan.stops.flatMap((s) => [s.candidate, ...s.alternatives]).map((c) => c.id));
  const fresh = rank(
    got.inside.filter((c) => !had.has(c.id)),
    slot,
    req,
    {
      people: [],
      near,
      byDay: rc ? null : near,
      placeAsked: !!slot.container,
      isInside: (c) => insideContainer(c, rc),
      social: deps.social ?? EMPTY_SOCIAL,
      ...(deps.taste ? { taste: deps.taste } : {}),
    },
  ).map((r) => r.candidate);
  const next: Plan = {
    ...plan,
    stops: plan.stops.map((s) =>
      s.id === stopId
        ? { ...s, alternatives: [...s.alternatives, ...fresh].slice(0, MOST_CHOICES) }
        : s,
    ),
  };
  return { plan: next, requirements: req, verdict: validatePlan(next, req) };
}

/** Every edit, including "add a stop", which needs the search dependencies. */
export function editPlan(
  plan: Plan,
  req: Req,
  edit: EditOp,
  deps: PlannerDeps,
): Promise<{ plan: Plan; requirements: Req; verdict: Verdict }> {
  if (edit.op === 'add') return addStop(plan, req, edit.text, deps);
  if (edit.op === 'more') return moreChoices(plan, req, edit.stopId, edit.near, deps);
  return applyEdit(plan, req, edit, {
    router: deps.router,
    now: deps.now,
    showtimes: deps.showtimes,
  });
}
