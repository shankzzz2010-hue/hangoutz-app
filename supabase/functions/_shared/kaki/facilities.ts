// GENERATED from packages/shared/src/facilities.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * facilities: what a person noted about an activity ("outdoors, showers, free parking") and what is
 * known about a place (ADR-078). Three kinds of proof, each said as what it is:
 *   - the place's own facts: Google's live answers, our own record, its price
 *   - a facility mapped close by: NParks and OpenStreetMap points, with the distance
 *   - nothing: then it says so. A missing record is never read as "no showers here".
 * Words we hold no facts for ("quiet", "nice view") still go into the search, and are said to be
 * unchecked. No model reads any of this.
 */
import { FACILITY_POINTS } from './facilityPoints.ts';

export type FacilityKind = keyof typeof FACILITY_POINTS;
/** What Google answers about a place, live. Shown, never stored. */
export type Amenities = {
  restroom?: boolean;
  outdoorSeating?: boolean;
  allowsDogs?: boolean;
  goodForChildren?: boolean;
  goodForGroups?: boolean;
  liveMusic?: boolean;
  reservable?: boolean;
  servesVegetarianFood?: boolean;
  parking?: 'free' | 'paid' | 'some';
};
type Ask = {
  label: string;
  words: RegExp;
  /** Mapped points that answer it. */
  near?: FacilityKind;
  /** The Google answer that settles it. */
  google?: keyof Amenities;
  /** It decides which kind of place to look for, so it goes into the search too. */
  search?: string;
};
const ASKS = {
  outdoor: { label: 'Outdoors', words: /\b(?:out ?doors?|outside|open[- ]air|al ?fresco)\b/, search: 'outdoor' },
  indoor: { label: 'Indoors', words: /\b(?:in ?doors?|inside|sheltered from rain)\b/, search: 'indoor' },
  aircon: { label: 'Air-con', words: /\b(?:air ?-?con(?:ditioned|ditioning)?|a\/c)\b/, search: 'air-conditioned' },
  shower: { label: 'Showers', words: /\bshowers?\b/, near: 'shower', search: 'with showers' },
  toilet: { label: 'Toilets', words: /\b(?:toilets?|rest ?rooms?|bathrooms?|wash ?rooms?|loos?)\b/, near: 'toilet', google: 'restroom' },
  water: { label: 'Drinking water', words: /\b(?:water ?(?:points?|coolers?|fountains?|refills?)|drinking (?:water|fountains?)|refill)\b/, near: 'water' },
  shelter: { label: 'Shelter', words: /\b(?:shelters?|sheltered|shade|shady|shaded|pavilions?)\b/, near: 'shelter' },
  track: { label: 'Running track', words: /\b(?:(?:running|jogging|athletics?|400 ?m) ?tracks?|tracks?)\b/, near: 'track', search: 'running track' },
  fitness: { label: 'Exercise corner', words: /\b(?:fitness (?:corners?|areas?|stations?)|exercise (?:corners?|machines?|equipment)|pull ?-?up bars?|calisthenics)\b/, near: 'fitness' },
  playground: { label: 'Playground', words: /\bplay ?grounds?\b/, near: 'playground' },
  bbq: { label: 'BBQ pits', words: /\b(?:bbq|barbe[cq]ue)(?: pits?)?\b/, near: 'bbq' },
  court: { label: 'Courts', words: /\b(?:basketball |badminton |multi ?-?purpose |street ?soccer )?courts?\b/, near: 'court' },
  bikes: { label: 'Bicycle rental', words: /\b(?:bicycle|bike) (?:rentals?|hire)\b|\brent (?:a )?(?:bikes?|bicycles?)\b/, near: 'bikes' },
  parking: { label: 'Parking', words: /\b(?:car ?-?parks?|parking)\b/, near: 'parking', google: 'parking' },
  dogs: { label: 'Dogs welcome', words: /\b(?:dogs?|pets?)(?: ?-?friendly| allowed| welcome| ok)?\b/, near: 'dogs', google: 'allowsDogs', search: 'dog friendly' },
  wheelchair: { label: 'Step-free', words: /\b(?:wheel ?chairs?|step ?-?free|barrier ?-?free|prams?|strollers?|accessible)(?: ?-?(?:friendly|accessible|access))?\b/ },
  free: { label: 'Free', words: /\bfree\b(?! ?(?:parking|wi-?fi|refill|flow))/, search: 'free' },
  kids: { label: 'Good for children', words: /\b(?:kids?|child(?:ren)?|family|families|toddlers?)(?: ?-?friendly)?\b/, google: 'goodForChildren', search: 'family friendly' },
  groups: { label: 'Good for groups', words: /\b(?:big |large )?groups?(?: ?-?friendly)?\b/, google: 'goodForGroups' },
  outdoor_seating: { label: 'Outdoor seats', words: /\b(?:out ?door|outside|al ?fresco) (?:seat(?:s|ing)?|tables?|dining)\b/, google: 'outdoorSeating', search: 'outdoor seating' },
  music: { label: 'Live music', words: /\blive (?:music|bands?)\b/, google: 'liveMusic', search: 'live music' },
  vegetarian: { label: 'Vegetarian food', words: /\b(?:vegetarian|vegan|veg)(?: ?-?friendly| options?| food)?\b/, google: 'servesVegetarianFood', search: 'vegetarian' },
  booking: { label: 'Can be booked', words: /\b(?:reservations?|reservable|can (?:book|reserve)|bookable)\b/, google: 'reservable' },
  wifi: { label: 'Wi-Fi', words: /\bwi-?fi\b/, search: 'wifi' },
  plugs: { label: 'Power sockets', words: /\b(?:plugs?|power (?:points?|sockets?|plugs?)|sockets?|charging points?)\b/, search: 'power sockets' },
  lockers: { label: 'Lockers', words: /\blockers?\b/, search: 'lockers' },
} satisfies Record<string, Ask>; // prettier-ignore
export type NeedKey = keyof typeof ASKS;
export const NEED_KEYS = Object.keys(ASKS) as NeedKey[];
const ask = (k: NeedKey): Ask => ASKS[k];
export const needLabel = (k: NeedKey) => ask(k).label;

export type Notes = {
  /** Things we may be able to check. */
  needs: NeedKey[];
  /** The rest of their words, a phrase each. They steer the search and cannot be checked. */
  extra: string[];
};

/** Never asked for: "no dogs", "not indoors". The words are taken out, so they cannot be matched. */
const NEGATED =
  /\b(?:no|not|without|avoid|don'?t want|isn'?t|not too)\s+(?:any\s+|too\s+|a\s+)?([\w-]+)/gi;
const FILLER =
  /\b(?:i|i'?d|we|it|its|it'?s|to|be|but|and|or|with|has|have|having|want(?:s|ed)?|need(?:s|ed)?|like|would|should|must|please|pls|got|get|there|are|is|the|a|an|some|any|good|nice|also|etc|ideally|prefer(?:ably)?|maybe|really|place|somewhere|that|which|for|of|in|at|near|nearby|facilities|facility|ok|if|possible)\b/g;
const MAX_NOTE = 160;

export function readNotes(raw: string | null | undefined): Notes {
  let text = (raw ?? '').slice(0, MAX_NOTE).toLowerCase().replace(/[’‘]/g, "'");
  const against = new Set<NeedKey>();
  text = text.replace(NEGATED, (all: string, word: string) => {
    const hit = NEED_KEYS.find((k) => ask(k).words.test(word));
    if (hit) against.add(hit);
    return hit ? ' ' : /crowd|busy|noisy|loud|expensive|pricey/.test(word) ? `, ${all}, ` : ' ';
  });
  const needs = new Set<NeedKey>();
  // Longer meanings first: "outdoor seating" is seats outside, not an outdoor place.
  for (const k of ['outdoor_seating', ...NEED_KEYS] as NeedKey[]) {
    const re = new RegExp(ask(k).words.source, 'g');
    if (!re.test(text)) continue;
    needs.add(k);
    text = text.replace(new RegExp(ask(k).words.source, 'g'), ', ');
  }
  // Not indoors means outdoors, and the other way round.
  if (against.has('indoor')) needs.add('outdoor');
  if (against.has('outdoor')) needs.add('indoor');
  if (needs.has('outdoor') && needs.has('indoor') && !against.size) {
    // "Indoor or outdoor" asks for neither.
    needs.delete('outdoor');
    needs.delete('indoor');
  }
  const extra = text
    .split(/[,.;:!?\n/&+()]+| and | but /)
    .map((p) => p.replace(FILLER, ' ').replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ').trim())
    // Long numbers are phone numbers and postal codes: never something to search for.
    .filter((p) => p.length > 2 && p.split(' ').length <= 6 && !/\d{4}/.test(p))
    .slice(0, 3); // prettier-ignore
  return { needs: NEED_KEYS.filter((k) => needs.has(k)), extra: [...new Set(extra)] };
}

/** The words that go into the search with the activity itself. */
export const searchNotes = (n: Notes): { before: string; after: string } => {
  const words = n.needs.flatMap((k) => ask(k).search ?? []);
  const before = words.filter((w) => /^(?:outdoor|indoor|air-conditioned|dog friendly|family friendly|vegetarian|free)$/.test(w)); // prettier-ignore
  const after = [
    ...words.filter((w) => !before.includes(w)),
    ...n.extra.filter((e) => !/^(?:no|not|without|avoid)\b/.test(e)),
  ];
  return { before: before.slice(0, 2).join(' '), after: after.slice(0, 2).join(' ') };
};

/** Whether Google's fuller answer is worth asking for: only when a note needs it. */
export const wantsAmenities = (needs: readonly NeedKey[] = []) =>
  needs.some((k) => !!ask(k).google);

const decode = (s: string) => {
  const out: Array<{ lat: number; lng: number }> = [];
  for (let i = 0; i < s.length; i += 6)
    out.push({
      lat: 1.15 + parseInt(s.slice(i, i + 3), 36) / 1e4,
      lng: 103.6 + parseInt(s.slice(i + 3, i + 6), 36) / 1e4,
    });
  return out;
};
const cache = new Map<FacilityKind, Array<{ lat: number; lng: number }>>();
const pointsOf = (k: FacilityKind) => {
  if (!cache.has(k)) cache.set(k, decode(FACILITY_POINTS[k]));
  return cache.get(k)!;
};
/** Metres to the closest mapped one. */
export function nearestFacility(k: FacilityKind, at: { lat: number; lng: number }): number {
  let best = Infinity;
  for (const p of pointsOf(k)) {
    const d = Math.hypot(p.lat - at.lat, p.lng - at.lng) * 111_195;
    if (d < best) best = d;
  }
  return best;
}
/** Far enough to walk to within a park, or from a building. */
const IN_PARK = 600;
const BY_BUILDING = 250;

export type NeedState = 'yes' | 'near' | 'no' | 'unknown';
export type Met = { key: NeedKey; label: string; state: NeedState; text: string };
export type Known = {
  lat: number;
  lng: number;
  name?: string;
  category: string;
  tags?: readonly string[];
  indoor?: boolean | null;
  wheelchair?: boolean | null;
  free?: boolean | null;
  amenities?: Amenities;
};

const OPEN_AIR = /^(?:park|national_park|beach|garden|botanical_garden|hiking_area|nature_reserve|nature_preserve|playground|dog_park|athletic_field|campground|picnic_ground|marina|state_park|city_park|lake|farm|trail)$/; // prettier-ignore
const ROOFED = /^(?:gym|fitness_center|fitness_studio|boxing_gym|dance_studio|shopping_mall|movie_theater|museum|library|bowling_alley|art_gallery|restaurant|cafe|spa|karaoke|video_arcade|indoor_playground|yoga_studio|department_store|food_court|supermarket|book_store|coffee_shop|bakery)$/; // prettier-ignore

/** Under a roof, in the open, or not known. Never a guess from a name. */
export function underRoof(c: Known): boolean | null {
  if (c.indoor != null) return c.indoor;
  // The broad types say nothing about a roof; the one after them does.
  const tags = (c.tags ?? []).filter((t) => !/^(sport_or_fitness_facility|stadium_arena)$/.test(t));
  const first = tags[0] ?? c.category;
  if (/stadium$/.test(first)) return /\bindoor\b/i.test(c.name ?? '') ? null : false;
  if (OPEN_AIR.test(first) || c.category === 'park') return false;
  return ROOFED.test(first) || c.category === 'cinema' || c.category === 'museum' ? true : null;
}

const about = (m: number) => (m < 50 ? 'right there' : `about ${Math.round(m / 50) * 50} m away`);

/** Each thing they asked for, and what is really known about it at this place. */
export function meets(c: Known, needs: readonly NeedKey[]): Met[] {
  return needs.map((key): Met => {
    const a = ask(key);
    const label = a.label;
    const say = (state: NeedState, text: string): Met => ({ key, label, state, text });
    if (key === 'outdoor' || key === 'indoor') {
      const roof = underRoof(c);
      if (roof == null) return say('unknown', `${label}: not known`);
      return roof === (key === 'indoor')
        ? say('yes', label)
        : say('no', roof ? 'Indoors, not outdoors' : 'Outdoors, not indoors');
    }
    if (key === 'free')
      return c.free == null
        ? say('unknown', 'Free or not: not known')
        : c.free
          ? say('yes', 'Free to enter')
          : say('no', 'Not free');
    if (key === 'wheelchair')
      return c.wheelchair == null
        ? say('unknown', 'Step-free: not known')
        : c.wheelchair
          ? say('yes', 'Step-free entrance')
          : say('no', 'No step-free entrance listed');
    const said = a.google ? c.amenities?.[a.google] : undefined;
    if (key === 'parking' && said)
      return say('yes', said === 'free' ? 'Free parking' : said === 'paid' ? 'Paid parking' : 'Parking there'); // prettier-ignore
    if (said === true) return say('yes', label);
    if (a.near) {
      const m = nearestFacility(a.near, c);
      if (m <= (underRoof(c) === false ? IN_PARK : BY_BUILDING))
        return say('near', `${label} ${about(m)}`);
    }
    if (said === false) return say('no', `${label}: no, says Google`);
    return say('unknown', `${label}: not listed, so check first`);
  });
}

/** Orders places by how much of the note is met. A clear "no" costs more than not knowing. */
export const needScore = (met: readonly Met[]) =>
  met.reduce((n, m) => n + (m.state === 'yes' ? 7 : m.state === 'near' ? 5 : m.state === 'no' ? -14 : 0), 0); // prettier-ignore
