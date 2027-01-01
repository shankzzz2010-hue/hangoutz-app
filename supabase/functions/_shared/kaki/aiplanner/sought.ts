// GENERATED from packages/shared/src/aiplanner/sought.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * sought: a stop that is a thing ("cheesecake") or purely a feeling ("somewhere spooky"), proved for
 * a plan the way Explore and Sidequest prove it (wish.ts, moods.ts). Anything else is null here, and
 * keeps the planner's own rules.
 */
import { activityOf, mayLead } from '../activities.ts';
import { moodFit, moodIn, moodOf } from '../moods.ts';
import { heardAs } from './spelling.ts';
import { isOdd, wishOf } from '../wish.ts';
import { misplaced } from './misplaced.ts';
import type { Candidate, Slot } from './types.ts';
import { nameIn, readVibe, type VibeRead } from './vibe.ts';
import { proofFor } from './what.ts';

export type Sought = {
  /** A feeling, not a thing. */
  feeling?: true;
  /** What it was taken as, from our own tables: "Cheesecake". */
  label: string;
  /** Activities whose places are the next best thing. */
  like: readonly string[];
  /** A pattern that finds them by brand: basketball shoes at Foot Locker. */
  find?: string;
  /** 0 not it at all, up to 1 exactly it. */
  fit: (c: Pick<Candidate, 'name' | 'tags'>) => number;
  /** For a place that may be it, but does not say so. */
  unsure: (c: Pick<Candidate, 'name' | 'tags'>) => string;
};
/** At least this much is the thing itself; from `MAYBE` it is only possible, and says so. */
export const SURE = 0.8;
export const MAYBE = 0.4;

/** Brunch and supper are kept as a meal at an hour: the word itself is only in the activity. */
const wordsOf = (slot: Slot) =>
  slot.dish ??
  slot.query ??
  slot.title ??
  (slot.activity === 'supper' || (slot.activity === 'brunch' && slot.mealType === 'lunch')
    ? slot.activity
    : '');

/** Words around a feeling that ask for nothing by themselves. */
const AROUND = new Set('a an the to of and but or for with in at on by so be am is are it its i im me my we us our you want wanna need let some something somewhere anything anywhere place places spot spots thing things that this like go going do doing really very too just quite feel feels feeling mood vibe vibes day night date time today tonight now after before out around people think sit af exam exams work school long week weeks tiring busy touch grass hands lah leh lor bro pls please'.split(' ')); // prettier-ignore
/** A day to be planned is not a feeling, though "fun" is in it. */
const A_DAY =
  /\b(date night|plan|itinerary|day out|(things|something|stuff) to do|activit(y|ies))\b/;
/** Who is coming says who it is for, not what to do. */
const COMPANY = new Set(['social', 'family']);
/** The feeling, when that is all they said: "wild horses" are horses, and a real activity wins. */
export function feelingIn(text: string): VibeRead | null {
  const said = text.toLowerCase().replace(/[’`']/g, '').trim();
  const named = activityOf(said)?.activity.key;
  if (!said || A_DAY.test(said) || (named && !/^(exploring|quiet)$/.test(named))) return null;
  const r = readVibe(said);
  if (r.how !== 'feeling' || r.feels?.every((f) => COMPANY.has(f))) return null;
  // Every other word is part of the feeling too, or it says what they really want.
  const more = said.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !AROUND.has(w));
  // "Romantic but cheap" is two feelings; any other phrase vibe.ts takes for a name stays one.
  if (nameIn(said, r) && !more.every((w) => readVibe(w).how === 'feeling')) return null;
  const thing = (w: string) =>
    readVibe(w).how !== 'feeling' &&
    (!!activityOf(w) || !!wishOf(w)?.known || !!proofFor(w) || !!heardAs(w)?.sure);
  return more.some(thing) ? null : r;
}

/** "Cafe to study" is a cafe first, and a library when it has to be. */
const STUDY_CAFE = /^(?=.*\bcafe?s?\b)(?=.*\b(study|studying|work|working|mug|revise|read)\b)/;
const CAFES = moodOf([], ['cafes'])!;
const studyCafe: Sought = {
  label: 'Cafes to study in',
  like: ['cafes', 'studying'],
  fit: (c) => moodFit(CAFES, c.name, c.tags) ? 1 : /\blibrary\b/i.test(c.name) ? SURE : 0, // prettier-ignore
  unsure: () => 'somewhere to study',
};

function read(said: string, doing: boolean): Sought | null {
  if (doing && STUDY_CAFE.test(said.toLowerCase().replace(/é/g, 'e'))) return studyCafe;
  const wish = wishOf(said);
  // "Haunted places" are a feeling to Sidequest too (vibe.ts).
  if (wish?.known && !(doing && wish.label === 'Horror'))
    return {
      label: wish.label,
      like: wish.like,
      ...(wish.find ? { find: wish.find } : {}),
      fit: (c) => wish.fit(c.name, c.tags),
      unsure: () => `may have ${wish.label.toLowerCase()}`,
    };
  const r = doing ? feelingIn(said) : null;
  const mood = r && moodIn(r);
  if (!r || !mood) return null;
  return {
    feeling: true,
    label: r.took ?? said,
    like: r.activities,
    fit: (c) => moodFit(mood, c.name, c.tags)?.fit ?? 0,
    unsure: (c) => moodFit(mood, c.name, c.tags)?.label.toLowerCase() ?? '',
  };
}

const SEEN = new Map<string, Sought | null>();
export function soughtOf(slot: Slot): Sought | null {
  if ((slot.kind !== 'activity' && slot.kind !== 'meal') || slot.venue || slot.softWhat)
    return null;
  const said = wordsOf(slot);
  if (!said) return null;
  const key = `${slot.kind}|${said}`;
  let s = SEEN.get(key);
  if (s === undefined) {
    s = read(said, slot.kind === 'activity');
    if (SEEN.size > 500) SEEN.clear();
    SEEN.set(key, s);
  }
  return s;
}

/** From our own list or open data, which must prove what they are. Google knows its own kinds. */
export const isOwn = (c: Pick<Candidate, 'provider'>): boolean =>
  c.provider === 'catalogue' || c.provider === 'overture' || c.provider === 'osm';

/** How well one of our places is the thing they typed. Null when that is not ours to say. */
export function soughtFit(c: Candidate, slot: Slot): number | null {
  const s = soughtOf(slot);
  if (!s) return null;
  const fit = mayLead(c.name, c.tags) ? s.fit(c) : 0;
  return isOwn(c) || fit >= SURE ? fit : null;
}

/** Not somewhere to send anybody: filed as what it is not, shut for good, or pinned in the wrong place. */
export const isWrong = (c: Candidate): boolean =>
  isOwn(c) && (isOdd(c.name, c.tags) || misplaced({ ...c, openData: c.provider !== 'catalogue' }));
