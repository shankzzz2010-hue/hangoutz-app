// GENERATED from packages/shared/src/aiplanner/types.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * AI planner v1 (ADR-059): the shapes every module shares. The model only parses text into
 * `Requirements` and writes short explanations; everything else is plain TypeScript.
 * Every fact carries a `Provenance` with a status: verified, estimated or unverified.
 */
import { z } from 'zod';

import type { PeopleSay } from '../context.ts';
import { NEED_KEYS, type Amenities, type Met, type NeedKey } from '../facilities.ts';

export const FACT_STATUSES = ['verified', 'estimated', 'unverified'] as const;
export type FactStatus = (typeof FACT_STATUSES)[number];

export const SOURCES = [
  'google_places',
  'mall_directory',
  'catalogue',
  'osm',
  'overture',
  'onemap',
  'google_routes',
  'user',
  'planner',
  'fixture',
] as const;
export type SourceKind = (typeof SOURCES)[number];

export const provenanceSchema = z.object({
  source: z.enum(SOURCES),
  sourceUrl: z.string().max(500).nullable(),
  fetchedAt: z.string().max(40).nullable(),
  status: z.enum(FACT_STATUSES),
});
export type Provenance = z.infer<typeof provenanceSchema>;

export const hardnessSchema = z.enum(['hard', 'soft']);
export type Hardness = z.infer<typeof hardnessSchema>;

export const containerSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('venue_set'),
    names: z.array(z.string().min(1).max(80)).min(1).max(5),
  }),
  /** A neighbourhood, planning area, region or MRT station area: the place must be inside it. */
  z.object({
    kind: z.literal('area'),
    name: z.string().min(1).max(80),
    /** "Bugis or Chinatown": any one of them satisfies the rule. */
    or: z.array(z.string().min(1).max(80)).max(4).optional(),
  }),
  /** A road: the address must be on it. */
  z.object({ kind: z.literal('street'), name: z.string().min(1).max(80) }),
  /** "Near X": a short walk from X (an MRT station, mall, building or area). */
  z.object({
    kind: z.literal('near'),
    name: z.string().min(1).max(80),
    meters: z.number().int().min(50).max(5_000),
  }),
  z.object({
    kind: z.literal('radius'),
    lat: z.number(),
    lng: z.number(),
    meters: z.number().int().min(50).max(20_000),
  }),
]);
export type Container = z.infer<typeof containerSchema>;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const SLOT_KINDS = ['meal', 'movie', 'activity', 'rest', 'fixed'] as const;
export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const slotSchema = z.object({
  id: z.string().min(1).max(40),
  order: z.number().int().min(0).max(20),
  kind: z.enum(SLOT_KINDS),
  cuisine: z.array(z.string().min(2).max(30)).max(4).optional(),
  mealType: z.enum(MEAL_TYPES).optional(),
  /** "early dinner", "late lunch": narrows the default meal window. */
  mealModifier: z.enum(['early', 'late']).optional(),
  title: z.string().min(1).max(100).optional(),
  /** A dish the person named ("laksa"): the venue must be linked to it by name, tag or search. */
  dish: z.string().min(2).max(60).optional(),
  /** One named venue ("ArtScience Museum"): only that venue fits. */
  venue: z.string().min(2).max(80).optional(),
  /** "preferably thai": the cuisine or dish ranks a venue higher but is not required. */
  softWhat: z.boolean().optional(),
  /** They chose a place whose halal or vegetarian stalls aren't confirmed, knowing that. */
  dietWaived: z.boolean().optional(),
  /** The person's own extra words for this stop, used in the search text and to break ties. */
  query: z.string().min(2).max(80).optional(),
  /** Describing words that put some places first: a cheap dinner, supper, an anniversary, a quiet cafe. */
  lean: z
    .array(z.enum(['cheap', 'late', 'nice', 'quiet']))
    .max(4)
    .optional(),
  /** A better map search for it, and other names such places use (hints.ts). */
  search: z.string().min(2).max(80).optional(),
  also: z.array(z.string().min(2).max(40)).max(10).optional(),
  /** The activity this is (activities.ts), when the words are one: its lanes decide what fits. */
  activity: z.string().max(30).optional(),
  /** From their note: what can be checked about a place, and the words that only steer the search. */
  needs: z
    .array(z.enum(NEED_KEYS as [NeedKey, ...NeedKey[]]))
    .max(12)
    .optional(),
  extra: z.array(z.string().min(2).max(60)).max(3).optional(),
  container: containerSchema.optional(),
  containerHardness: hardnessSchema,
  /** How long someone else spent there, from a shared plan. */
  minutes: z.number().int().min(15).max(720).optional(),
  time: z
    .object({ notBefore: hhmm.optional(), notAfter: hhmm.optional(), target: hhmm.optional() })
    .optional(),
  /** Filler slots are never created: every slot comes from the user's words. */
  userRequested: z.literal(true),
});
export type Slot = z.infer<typeof slotSchema>;

const placeRef = z.object({
  label: z.string().min(1).max(80),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

export const requirementsSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  start: placeRef.optional(),
  end: placeRef.optional(),
  /** Earliest start of the day, if the user gave one ("from 11am"). */
  startTime: hhmm.optional(),
  /** When they want to be done, if they said. */
  endTime: hhmm.optional(),
  group: z.number().int().min(1).max(30).optional(),
  budgetPerPerson: z
    .object({
      max: z.number().min(0).max(5000),
      hard: z.boolean(),
      /** From this much: "$60 to $100" is not after the cheapest place. */
      min: z.number().min(0).max(5000).optional(),
    })
    .optional(),
  transport: z.enum(['public', 'walk', 'drive']),
  slots: z.array(slotSchema).max(8),
  /** Hard for every meal: halal, vegetarian, vegan. */
  dietary: z
    .array(z.enum(['halal', 'vegetarian', 'vegan']))
    .max(3)
    .optional(),
  /** Step-free access was asked for: checked where a source says, and flagged where none does. */
  wheelchair: z.boolean().optional(),
  softPrefs: z.array(z.string().max(40)).max(10),
  /** Only essential gaps. */
  missing: z.array(z.enum(['date', 'start', 'group'])),
  /** "Plan a fun day" with no stops named: the planner may propose stops, labelled suggestion. */
  openEnded: z.boolean(),
  /** "A, then B": the order of the stops is the person's own, so it stays. */
  ordered: z.boolean().optional(),
  /** Where those ideas should be, when the person said. */
  ideasAt: containerSchema.optional(),
  rainy: z.boolean(),
});
export type Requirements = z.infer<typeof requirementsSchema>;

/** A mall in the planner's directory (generated from OneMap, see scripts/build-mall-directory.mjs). */
export type MallRecord = {
  id: string;
  name: string;
  aliases: string[];
  street: string;
  postalCode: string;
  lat: number;
  lng: number;
  tenants: Array<{ name: string; category: string; lat: number; lng: number }>;
};

export type CandidateCategory =
  | 'restaurant'
  | 'cafe'
  | 'food_court'
  | 'cinema'
  | 'activity'
  | 'park'
  | 'museum'
  | 'shopping'
  | 'library'
  | 'other';

export type CostInfo = { min: number; max: number | null; prov: Provenance };
/** ADR-063. Hangoutz's own scores. Google's stars are never part of them. */
export type Scores = {
  /** Location accuracy, 0 to 100: does it match what was asked, where it was asked? */
  accuracy: number;
  /** Null: nobody told us (no start given, no place asked for). */
  accuracyParts: {
    query: number;
    geography: number | null;
    access: number | null;
    suitability: number;
    data: number;
  };
  /** Null when there is not enough to go on. */
  desirability: number | null;
  /** -15 to 15: what this person and their friends tend to like. */
  bonus: number;
  /** Whose taste moved it. */
  basis: Array<'you' | 'friends'>;
  final: number;
  /** What is not certain about the match, in words. */
  note: string | null;
};
export type OpenPeriod = { open: string; close: string };
export type Hours = OpenPeriod & {
  /** The day's other periods, when it closes in between (lunch, then dinner). */
  more?: OpenPeriod[];
  prov: Provenance;
};

/** A venue that might fill a slot, from any source. Google content is display-only, never stored. */
export type Candidate = {
  /** Stable id: `${provider}:${providerId}`. */
  id: string;
  provider:
    'google_places' | 'mall_directory' | 'catalogue' | 'osm' | 'overture' | 'event' | 'fixture';
  providerId: string;
  name: string;
  category: CandidateCategory;
  lat: number;
  lng: number;
  address: string | null;
  cuisine: string[];
  /** The source's own type labels and tags, for matching WHAT was asked. */
  tags?: string[];
  /** The source's own estimate, 0 to 1, that the place exists and is open. */
  confidence?: number;
  /** Open data only: its record is beyond doubt (trust.ts). */
  solid?: boolean;
  /** For this stop. 2: exactly the thing, open, and where we say. 1: the thing itself. 0: neither. */
  trust?: 0 | 1 | 2;
  /** Close to what they asked for, and what it is. Offered at the end, never chosen for them. */
  similar?: string;
  /** Dietary needs it is not known to meet. Only ever on a similar place, and its label says so. */
  unmet?: string[];
  /** The search words a source answered with this venue (weaker evidence than a type or name). */
  foundFor?: string;
  /** What proved this venue is WHERE the person asked ("inside Bugis", "on Haji Lane"). */
  whereProof?: string;
  /** Google only: the area its search was limited to when it returned this. */
  searchedIn?: string;
  /** Step-free access, when a source says so. */
  wheelchair?: boolean | null;
  /** Google's live answers about what is there. Shown, never stored. */
  amenities?: Amenities;
  /** Each thing in this person's note, and what is known about it here. */
  met?: Met[];
  /** Hearts on Hangoutz: friends coming or not, and everyone else. Counts, never names. */
  likes?: { friends: number; people: number };
  cuisineProv: Provenance | null;
  /** The mall this venue is proven to be inside, and how it was proven. */
  mallId: string | null;
  containmentProv: Provenance | null;
  cost: CostInfo | null;
  hours: Hours | null;
  rating: number | null;
  /** How many people gave that rating. */
  reviews?: number | null;
  /** Position in the search engine's own answer, 0 first. */
  order?: number;
  scores?: Scores;
  /** Our own catalogue's id for the same place, so friends' hearts count. */
  catalogueId?: string;
  /** Only a photo we may show (catalogue's licensed photos). Never Google's in stored data. */
  photoUrl: string | null;
  /** From our own record only: is it under a roof, and one line about it in our own words. */
  indoor?: boolean | null;
  about?: string | null;
  /** Which part of the activity it answers, and whether we named it for that. */
  lane?: number;
  pick?: boolean;
  /** What people who have been here answered (counts only). */
  say?: PeopleSay[];
  prov: Provenance;
  /** An event listed in Hangoutz: the days it runs and its own page. */
  event?: { from: string; to: string; url: string | null; timeKnown: boolean };
  /** Shown wherever Google data appears. */
  attribution: string | null;
  /**
   * A Google place that our open data also holds: our own copy, which may be stored with a plan
   * (Google's names and addresses may not).
   */
  ours?: {
    provider: 'overture' | 'catalogue';
    providerId: string;
    name: string;
    address: string | null;
    lat: number;
    lng: number;
    /** Our own price estimate, never Google's. */
    cost: CostInfo | null;
    website: string | null;
  };
};

/** 'listed': a listings site says so, the cinema's own page was not read. */
export type ShowtimeStatus = 'verified' | 'listed' | 'unverified' | 'none_found';
export type Showtimes = {
  status: ShowtimeStatus;
  times: string[];
  sourceUrl: string | null;
  fetchedAt: string | null;
  /** Hall type per time, when the source said ("14:10" -> "IMAX"). */
  halls?: Record<string, string>;
  runtimeMinutes: number | null;
};

export type ReasonType =
  | 'friend_hearted'
  | 'group_mutual'
  | 'friend_hearted_similar'
  | 'own_interest'
  | 'request_match'
  | 'practical';
export type Reason = { type: ReasonType; text: string; friendIds?: string[] };

export type Stop = {
  id: string;
  slotId: string | null;
  kind: Slot['kind'];
  suggestion: boolean;
  candidate: Candidate;
  /** Singapore time HH:MM. */
  start: string;
  end: string;
  durationMinutes: number;
  durationProv: Provenance;
  /** "Inside Jem", or the address. */
  where: string;
  why: string;
  reasons: Reason[];
  movie?: {
    title: string;
    earliestStart: string | null;
    bookingUrl: string;
    showtimes: Showtimes;
    /** A time the user typed in; never invented. */
    enteredTime: string | null;
    runtimeProv: Provenance;
  };
  /** Votes and suggestions attached to this stop; edits keep them. */
  voteIds: string[];
  /** Other ranked venues that meet the same rules, for Swap and Cheaper. */
  alternatives: Candidate[];
};

/** One part of a real route, from the routing service's own answer. Never drawn without a path. */
export type LegSegment = {
  mode: 'walk' | 'bus' | 'mrt' | 'drive';
  /** Bus number or MRT line. */
  line: string | null;
  from: string | null;
  to: string | null;
  minutes: number;
  /** Google encoded polyline from the routing service. */
  path: string | null;
};

export type Leg = {
  fromId: string;
  toId: string;
  mode: 'walk' | 'public' | 'drive';
  minutes: number;
  km: number;
  prov: Provenance;
  note: string;
  /** The routing service's own steps. Absent when no route came back: show pins only. */
  segments?: LegSegment[];
};

export type UnfilledCard = {
  slotId: string;
  title: string;
  message: string;
  /** Nearby options outside the hard rule; using one needs the user's tap. */
  relaxOptions: Candidate[];
  /** candidate id -> what differs from the request ("Korean, but in Westgate"). */
  differs?: Record<string, string>;
};

export type Check = { id: string; ok: boolean; detail: string; status: FactStatus };
export type Verdict = {
  status: 'pass' | 'pass_with_warnings' | 'partial' | 'fail';
  unfilledSlots: string[];
  checks: Check[];
};

export type Plan = {
  id: string;
  date: string;
  dateAssumed: boolean;
  start: { label: string; lat: number; lng: number; prov: Provenance } | null;
  /** Where the journey home goes: the end they named, else the start. */
  home?: { label: string; lat: number; lng: number } | null;
  stops: Stop[];
  legs: Leg[];
  unfilled: UnfilledCard[];
  notes: string[];
  /** 'limited' when Google was off or over quota, so results may be less complete. */
  coverage: 'full' | 'limited';
  /** What the forecast changed about this day, in words. */
  movedFor?: string | null;
  /** The official forecast for the day, when there is one (data.gov.sg, NEA). */
  forecast?: { text: string; wet: boolean; sourceUrl: string; fetchedAt: string } | null;
};

export type Question = {
  field: 'date';
  text: string;
  quickAnswers: Array<{ label: string; value: string }>;
};
