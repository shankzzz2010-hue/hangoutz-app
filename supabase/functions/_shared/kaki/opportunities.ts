// GENERATED from packages/shared/src/opportunities.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The vocabulary of listings (spec v2, sections 2, 6, 7 and 8.4): what kinds of listing exist,
 * where they came from, how fresh they are, and what a person has done about one. Pure and
 * time-zone safe (Singapore time), so the app, the admin dashboard, edge functions and tests
 * all word things the same way.
 */

export const OPPORTUNITY_TYPES = [
  'event',
  'workshop',
  'volunteering',
  'project',
  'programme',
  'competition',
  'internship',
  'community',
  'place',
  'opportunity',
] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export const TYPE_LABELS: Record<OpportunityType, { one: string; many: string }> = {
  event: { one: 'Event', many: 'Events' },
  workshop: { one: 'Workshop', many: 'Workshops' },
  volunteering: { one: 'Volunteering', many: 'Volunteering' },
  project: { one: 'Project', many: 'Community projects' },
  programme: { one: 'Programme', many: 'Programmes' },
  competition: { one: 'Competition', many: 'Competitions' },
  internship: { one: 'Internship', many: 'Internships' },
  community: { one: 'Community', many: 'Communities' },
  place: { one: 'Place', many: 'Places & third spaces' },
  opportunity: { one: 'Opportunity', many: 'Other opportunities' },
};

/**
 * How a type is mainly organised in time, which decides what a card leads with:
 * a date (events), a deadline (programmes), a commitment (projects) or nothing (places).
 */
export type TypeShape = 'dated' | 'deadline' | 'ongoing' | 'open';
export const TYPE_SHAPE: Record<OpportunityType, TypeShape> = {
  event: 'dated',
  workshop: 'dated',
  volunteering: 'ongoing',
  project: 'ongoing',
  programme: 'deadline',
  competition: 'deadline',
  internship: 'deadline',
  community: 'open',
  place: 'open',
  opportunity: 'deadline',
};

/**
 * Listing categories. The database table `opportunity_categories` is seeded with exactly these
 * (migration 20261211000001); a shared test fails if the two drift apart.
 */
export const CATEGORIES = [
  { key: 'arts_culture', label: 'Arts and culture' },
  { key: 'community', label: 'Community and neighbourhood' },
  { key: 'social_impact', label: 'Social impact' },
  { key: 'environment', label: 'Environment and sustainability' },
  { key: 'education', label: 'Learning and education' },
  { key: 'career_skills', label: 'Careers and skills' },
  { key: 'tech_innovation', label: 'Technology and innovation' },
  { key: 'sports_fitness', label: 'Sports and fitness' },
  { key: 'outdoors', label: 'Outdoors and nature' },
  { key: 'health_wellbeing', label: 'Health and wellbeing' },
  { key: 'music_performance', label: 'Music and performance' },
  { key: 'food', label: 'Food' },
  { key: 'games_hobbies', label: 'Games and hobbies' },
  { key: 'study_spaces', label: 'Study and work spaces' },
  { key: 'other', label: 'Other' },
] as const;
export type CategoryKey = (typeof CATEGORIES)[number]['key'];
export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, c.label]),
) as Record<CategoryKey, string>;

export const COMMITMENT_TYPES = ['one_off', 'recurring', 'ongoing', 'flexible'] as const;
export type CommitmentType = (typeof COMMITMENT_TYPES)[number];

/** Where a listing came from (section 7.4). "Verified" is only ever shown for the first. */
export const SOURCE_TYPES = ['organiser', 'admin', 'community', 'external'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const SOURCE_LABELS: Record<SourceType, string> = {
  organiser: 'Verified organiser',
  admin: 'Added by the Hangoutz team',
  community: 'Shared by the community',
  external: 'From an external source',
};

/** How to credit a listing: "Verified organiser" only when its organisation really is verified. */
export function sourceLabel(t: SourceType, organiserVerified: boolean): string {
  if (t === 'organiser')
    return organiserVerified ? SOURCE_LABELS.organiser : 'Posted by the organiser';
  return SOURCE_LABELS[t];
}

/** Moderation state of a listing. Only `published` is visible to the public. */
export const LISTING_STATUSES = [
  'pending',
  'published',
  'rejected',
  'cancelled',
  'archived',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const PRICE_TYPES = ['free', 'paid', 'donation', 'varies'] as const;
export type PriceType = (typeof PRICE_TYPES)[number];

/**
 * What a person has done about a listing (section 6, My Activity). Ordered roughly by how far
 * along they are. Opening a registration link is recorded as `link_opened`, never as
 * `registered`: only the person can confirm they registered.
 */
export const PARTICIPATION_STATES = [
  'saved',
  'interested',
  'link_opened',
  'registered',
  'applied',
  'accepted',
  'completed',
] as const;
export type ParticipationState = (typeof PARTICIPATION_STATES)[number];
export const PARTICIPATION_LABELS: Record<ParticipationState, string> = {
  saved: 'Saved',
  interested: 'Interested',
  link_opened: 'Registration link opened',
  registered: 'Registration confirmed by you',
  applied: 'Application submitted',
  accepted: 'Accepted',
  completed: 'Completed',
};

/** States a person can pick themselves. `accepted` only when they record it explicitly. */
export function nextStates(state: ParticipationState | null): ParticipationState[] {
  switch (state) {
    case null:
      return ['saved', 'interested'];
    case 'saved':
      return ['interested', 'registered', 'applied'];
    case 'interested':
      return ['registered', 'applied'];
    case 'link_opened':
      return ['registered', 'applied', 'interested'];
    case 'registered':
      return ['completed'];
    case 'applied':
      return ['accepted', 'completed'];
    case 'accepted':
      return ['completed'];
    case 'completed':
      return [];
  }
}

/**
 * Hearts on listings (ADR-039) are the tracker's "interested" state, not a second store. A heart
 * is filled for "interested" and anything further along; "saved" alone is a bookmark, not a heart.
 */
export function listingHearted(state: ParticipationState | null): boolean {
  return state !== null && state !== 'saved';
}

/**
 * The tracker state a heart tap leads to, or 'keep' when the tap must not change it: un-hearting
 * never erases a registration, application or completion.
 */
export function heartTap(
  state: ParticipationState | null,
  next: boolean,
): 'interested' | null | 'keep' {
  if (next) return state === null || state === 'saved' ? 'interested' : 'keep';
  return state === 'interested' ? null : 'keep';
}

/** The fields the status logic needs. Dates are ISO strings or null. */
export type ListingTiming = {
  type: OpportunityType;
  status: ListingStatus;
  startsAt: string | null;
  endsAt: string | null;
  registrationOpensAt: string | null;
  registrationDeadline: string | null;
  verifiedAt: string | null;
  /** For things without one date: "Saturdays, 7.30am". */
  whenText?: string | null;
};

export type Freshness =
  | 'cancelled'
  | 'completed'
  | 'happening_now'
  | 'registration_not_open'
  | 'registration_closed'
  | 'closing_soon'
  | 'open'
  | 'upcoming'
  | 'always_open';

export type FreshnessTone = 'accent' | 'neutral' | 'muted' | 'good';

export type ListingFreshness = {
  state: Freshness;
  label: string;
  tone: FreshnessTone;
  /** Not verified within `staleDays` (section 8.4). Shown alongside the state, never instead. */
  needsVerification: boolean;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Deadlines inside this window show as "closing soon". */
export const CLOSING_SOON_MS = 3 * DAY;
/** Listings not verified for this long are flagged (configurable per call). */
export const STALE_AFTER_DAYS = 90;
/** An event with no end time counts as happening for this long after it starts. */
const DEFAULT_EVENT_LENGTH = 3 * HOUR;

const ms = (iso: string | null) => (iso ? Date.parse(iso) : null);

export function listingFreshness(
  l: ListingTiming,
  now: number,
  staleDays: number = STALE_AFTER_DAYS,
): ListingFreshness {
  const verified = ms(l.verifiedAt);
  const needsVerification = verified === null || now - verified > staleDays * DAY;
  const out = (state: Freshness, label: string, tone: FreshnessTone): ListingFreshness => ({
    state,
    label,
    tone,
    needsVerification,
  });

  if (l.status === 'cancelled') return out('cancelled', 'Cancelled', 'muted');
  const start = ms(l.startsAt);
  // Dated listings without an end are assumed to run a few hours; others only end when told.
  const end =
    ms(l.endsAt) ??
    (start !== null && TYPE_SHAPE[l.type] === 'dated' ? start + DEFAULT_EVENT_LENGTH : null);
  if (end !== null && end < now) return out('completed', 'Completed', 'muted');
  if (start !== null && end !== null && start <= now && now <= end)
    return out('happening_now', 'Happening now', 'accent');

  const opens = ms(l.registrationOpensAt);
  const deadline = ms(l.registrationDeadline);
  if (opens !== null && opens > now)
    return out('registration_not_open', `Registration opens ${shortDate(opens)}`, 'neutral');
  if (deadline !== null) {
    if (deadline < now) return out('registration_closed', 'Registration closed', 'muted');
    if (deadline - now <= CLOSING_SOON_MS)
      return out('closing_soon', deadlineLabel(l.registrationDeadline!, now), 'accent');
    return out('open', 'Open for registration', 'good');
  }
  if (start !== null && start > now) return out('upcoming', 'Upcoming', 'neutral');
  // A dated kind of listing with no dates at all (e.g. a yearly festival) is not "ongoing".
  if (TYPE_SHAPE[l.type] === 'dated' && start === null && end === null)
    return out('always_open', l.whenText ? 'Runs regularly' : 'Dates to be confirmed', 'neutral');
  return out('always_open', TYPE_SHAPE[l.type] === 'open' ? 'Open to all' : 'Ongoing', 'neutral');
}

/** Singapore calendar day number, for "today" / "tomorrow" maths. */
function sgDay(t: number): number {
  return Math.floor((t + 8 * HOUR) / DAY);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "12 Dec" in Singapore time. */
export function shortDate(t: number): string {
  const d = new Date(t + 8 * HOUR);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Sat 12 Dec" in Singapore time. */
export function dayDate(t: number): string {
  const d = new Date(t + 8 * HOUR);
  return `${WEEKDAYS[d.getUTCDay()]} ${shortDate(t)}`;
}

/** "11:59 PM" in Singapore time. */
export function clockTime(t: number): string {
  const d = new Date(t + 8 * HOUR);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Closes today, 11:59 PM", "Closes tomorrow", "Closes in 5 days", "Closes 3 Jan", "Closed 3 Dec". */
export function deadlineLabel(iso: string, now: number): string {
  const t = Date.parse(iso);
  if (t < now) return `Closed ${shortDate(t)}`;
  const days = sgDay(t) - sgDay(now);
  if (days === 0) return `Closes today, ${clockTime(t)}`;
  if (days === 1) return `Closes tomorrow, ${clockTime(t)}`;
  if (days <= 7) return `Closes in ${days} days`;
  return `Closes ${shortDate(t)}`;
}

/** "Free", "$12", "$10–$20", "From $15", "Pay what you can", "Price varies". */
export function priceLabel(
  type: PriceType | null,
  min: number | null,
  max: number | null,
): string | null {
  if (type === 'free') return 'Free';
  if (type === 'donation') return 'Pay what you can';
  if (type === 'varies') return 'Price varies';
  if (type !== 'paid') return null;
  const $ = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
  if (min !== null && max !== null && max > min) return `${$(min)}–${$(max)}`;
  if (min !== null) return max === null || max === min ? $(min) : `From ${$(min)}`;
  if (max !== null) return `Up to ${$(max)}`;
  return 'Paid';
}

/** "Ages 13–18", "18+", "Up to 25", or the organiser's own wording when there are no ages. */
export function eligibilityLabel(
  minAge: number | null,
  maxAge: number | null,
  description: string | null = null,
): string | null {
  if (minAge !== null && maxAge !== null) return `Ages ${minAge}–${maxAge}`;
  if (minAge !== null) return `${minAge}+`;
  if (maxAge !== null) return `Up to ${maxAge}`;
  return description?.trim() || null;
}

/** When a listing happens, in the form its type cares about. Null when there is nothing to say. */
export function whenLabel(l: ListingTiming, now: number): string | null {
  const start = ms(l.startsAt);
  const end = ms(l.endsAt);
  if (start !== null) {
    if (end !== null && sgDay(end) !== sgDay(start))
      return `${shortDate(start)} – ${shortDate(end)}`;
    // A whole day (00:00 to 23:59 Singapore time), e.g. a festival day: no clock time.
    if (end !== null && end - start >= DAY - 60_000) return dayDate(start);
    return `${dayDate(start)} · ${clockTime(start)}`;
  }
  if (l.registrationDeadline) return deadlineLabel(l.registrationDeadline, now);
  // Already on when we found it, and we were only told when it ends.
  if (end !== null) return `Until ${shortDate(end)}`;
  return l.whenText ?? null;
}

/** What a listing card needs. The detail page and the database carry more. */
export type OpportunitySummary = ListingTiming & {
  id: string;
  title: string;
  category: string;
  organiserName: string;
  sourceType: SourceType;
  /** True only when the organiser has actually been verified (spec section 14.15). */
  organiserVerified: boolean;
  locationName: string | null;
  area: string | null;
  nearestMrt: string | null;
  priceType: PriceType | null;
  priceMin: number | null;
  priceMax: number | null;
  minimumAge: number | null;
  maximumAge: number | null;
  eligibilityDescription: string | null;
  commitmentDescription: string | null;
  imageUrl: string | null;
  /** A 640px copy for cards (`thumbs/<image_path>`), when one is made; fall back to imageUrl. */
  imageThumbUrl?: string | null;
  imageCredit: string | null;
  /** The person who posted it added the picture, so it can be reported. */
  photoAdded?: boolean;
  /** The photo's Commons file page, linked from the credit. */
  imageSourceUrl: string | null;
  /** The photo shows the kind of event, not this one; the app labels it "Representative photo". */
  imageRepresentative?: boolean;
};

/** Extra fields a project card shows (spec section 2.3). */
export type ProjectSummary = OpportunitySummary & {
  mission: string | null;
  roles: readonly { title: string; openings: number | null }[];
  skills: readonly string[];
  recruiting: boolean;
};

/** What an organisation card shows (ADR-039). `openCount` null while unknown. */
export type OrganisationCardData = {
  id: string;
  name: string;
  /** Display label, e.g. "Community Club". */
  kind: string;
  verified: boolean;
  area: string | null;
  description?: string | null;
  logoUrl?: string | null;
  openCount: number | null;
};
