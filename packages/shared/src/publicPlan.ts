/**
 * Plans people share (ADR-069). The database builds the public copy (migration 20270103000001,
 * `_public_copy()`); these are its shape and its words. `publicCopy()` mirrors it for the demo: keep
 * the two in step.
 */
import type { SharedStop } from './aiplanner/around.ts';

export type PublicStop = {
  place_id?: string;
  listing_id?: string;
  google_place_id?: string;
  kind: SharedStop['kind'];
  minutes: number;
};
export type PublicBudget = 'free' | 'under_20' | '20_to_50' | 'over_50';
export type PublicDay = {
  title: string | null;
  note: string | null;
  vibe: string | null;
  time_of_day: 'morning' | 'afternoon' | 'evening' | 'any';
  half_hours: number;
  budget: PublicBudget | null;
  stops: PublicStop[];
};
export type SharedPlan = PublicDay & { id: string; hearted: boolean; mine: boolean };
export type LeftOut = { name: string; why: 'added' | 'one_day' | 'private' };
export type PublicPreview = { plan: PublicDay; left_out: LeftOut[]; read_first: boolean };
export type PublicPlanStatus = 'review' | 'live' | 'taken_down' | 'removed';
export const PUBLIC_REPORT_REASONS = [
  { value: 'personal_info', label: 'Shows something private' },
  { value: 'unsafe', label: 'Not safe' },
  { value: 'wrong', label: 'Wrong or closed' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
] as const;
export type PublicReportReason = (typeof PUBLIC_REPORT_REASONS)[number]['value'];
export const MIN_PUBLIC_STOPS = 2;
export const MAX_PUBLIC_STOPS = 8;

export const LEFT_OUT_WHY: Record<LeftOut['why'], string> = {
  private: 'It is a pin, and it could be someone’s home.',
  added: 'A member added it by address, so we cannot be sure it is a public place.',
  one_day: 'It happens on one date, which would give your date away.',
};
const BUDGET: Record<PublicBudget, string> = {
  free: 'Free',
  under_20: 'Up to $20 each',
  '20_to_50': '$20 to $50 each',
  over_50: 'Over $50 each',
};
const TIME = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: null } as const;
/** What a stop only Google lists is called here. Google's name for it is not ours to keep. */
export const STOP_WORD: Record<PublicStop['kind'], string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  food: 'Something to eat',
  movie: 'A film',
  activity: 'Something to do',
};

export function halfHoursText(n: number): string {
  if (n < 2) return 'About half an hour';
  const h = Math.floor(n / 2);
  const half = n % 2 ? ' and a half' : '';
  return `About ${h}${half} hour${h > 1 || half ? 's' : ''}`;
}

/** "Morning · About 3 and a half hours · Up to $20 each". A price nobody knows is left unsaid. */
export const publicFacts = (p: PublicDay): string =>
  [TIME[p.time_of_day], halfHoursText(p.half_hours), p.budget && BUDGET[p.budget]]
    .filter(Boolean)
    .join(' · ');

/** Someone's own words as they are kept: one space between words, or nothing. */
export const publicWords = (t: string): string | null => t.replace(/\s+/g, ' ').trim() || null;

/** The same public copy, whatever order its fields came back in. */
export function sameDay(a: PublicDay | undefined, b: PublicDay | undefined): boolean {
  const flatDay = (d?: PublicDay) =>
    d &&
    JSON.stringify([
      [d.title, d.note, d.vibe, d.time_of_day, d.half_hours, d.budget],
      d.stops.map((s) => [s.place_id, s.listing_id, s.google_place_id, s.kind, s.minutes]),
    ]);
  return !!a && flatDay(a) === flatDay(b);
}

/** Their own title, or the names of the stops. */
export function publicTitle(p: Pick<PublicDay, 'title'>, names: readonly string[]): string {
  if (p.title) return p.title;
  const [a, b, ...more] = names;
  if (!a || !b) return a ?? 'A day out';
  return more.length ? `${a}, ${b} and ${more.length} more` : `${a} and ${b}`;
}

export type RealStop = {
  name: string;
  placeId: string | null;
  /** Ours, and not one a member added by address. */
  placePublic: boolean;
  placeFood: boolean;
  listingId: string | null;
  /** Public, and on for two weeks or more. */
  listingLong: boolean;
  googlePlaceId: string | null;
  stopKind: string | null;
  startsAt: string | null;
  minutes: number | null;
  cost: number | null;
};

export function publicCopy(stops: readonly RealStop[]): {
  copy: Pick<PublicDay, 'stops' | 'time_of_day' | 'half_hours' | 'budget'>;
  left_out: LeftOut[];
} {
  const fate = (s: RealStop) => {
    if (s.placeId) return s.placePublic ? 'keep' : 'added';
    if (s.listingId) return s.listingLong ? 'keep' : 'one_day';
    return s.googlePlaceId ? 'keep' : 'private';
  };
  const kept = stops.filter((s) => fate(s) === 'keep');
  const clock = (iso: string) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(11, 16); // prettier-ignore
  const mins = (s: RealStop) => s.minutes ?? 60;
  const kindOf = (s: RealStop): PublicStop['kind'] => {
    if (s.stopKind === 'movie') return 'movie';
    if (s.stopKind !== 'meal' && !s.placeFood) return 'activity';
    const t = s.startsAt && clock(s.startsAt);
    if (!t) return 'food';
    if (t < '10:30') return 'breakfast';
    if (t <= '15:00') return 'lunch';
    return t >= '17:00' ? 'dinner' : 'food';
  };
  const first = kept.find((s) => s.startsAt);
  const t = first && clock(first.startsAt!);
  const timed = kept.length > 0 && kept.every((s) => s.startsAt);
  const span = timed
    ? Math.max(...kept.map((s) => Date.parse(s.startsAt!) / 60_000 + mins(s))) -
      Math.min(...kept.map((s) => Date.parse(s.startsAt!) / 60_000))
    : kept.reduce((n, s) => n + mins(s), 0);
  const cost = kept.reduce((n, s) => n + (s.cost ?? 0), 0);
  let budget: PublicBudget | null = null;
  if (kept.length && kept.every((s) => s.cost !== null)) {
    if (cost === 0) budget = 'free';
    else if (cost <= 20) budget = 'under_20';
    else budget = cost <= 50 ? '20_to_50' : 'over_50';
  }
  return {
    copy: {
      stops: kept.map((s) => ({
        ...(s.placeId
          ? { place_id: s.placeId }
          : s.listingId
            ? { listing_id: s.listingId }
            : { google_place_id: s.googlePlaceId! }),
        kind: kindOf(s),
        minutes: Math.min(720, Math.max(15, Math.round(mins(s) / 15) * 15)),
      })),
      time_of_day: !t ? 'any' : t < '12:00' ? 'morning' : t < '17:00' ? 'afternoon' : 'evening',
      half_hours: Math.min(48, Math.max(1, Math.round(span / 30))),
      budget,
    },
    left_out: stops.flatMap((s) => {
      const why = fate(s);
      return why === 'keep' ? [] : [{ name: s.name, why }];
    }),
  };
}

const flat = (t: string) =>
  ` ${t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
/** What is wrong with the words someone adds, or null. The database checks again. */
export function publicWordsProblem(text: string, names: readonly string[]): string | null {
  const t = text.trim();
  if (!t) return null;
  if (
    /(https?:|www\.|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]|(^|\s)@[a-z0-9_.]{3,}|(\d[ -]?){6,})/i.test(t)
  )
    return 'Leave out links, usernames, phone numbers and postal codes';
  const words = names.flatMap((n) => [n, n.split(' ')[0]!]).filter((n) => n.trim().length >= 3);
  return words.some((n) => flat(t).includes(flat(n))) ? 'Leave out names, yours too' : null;
}
