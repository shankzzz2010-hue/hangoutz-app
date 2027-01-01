// GENERATED from packages/shared/src/aiplanner/retrieve.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * retrieve: candidates for one slot inside its container (ADR-062). Order of sources:
 *   1. Google Places finds the places: any request, in the person's own words, all of Singapore.
 *      While it answers, our own lists add no venue. They only recognise the ones Google found, so
 *      friends' hearts count and a saved plan can keep a name we are allowed to store.
 *   2. Mall directory tenants: proof a venue is inside a named mall (cinemas today).
 *   3. Open places, the Hangoutz catalogue, OpenStreetMap: only when Google cannot be asked.
 * Candidates outside a hard container are returned separately as `relaxed`, so the UI can offer
 * them with a tap. They are never used silently.
 */
import { plannerHours, type KnownHours } from '../placeHours.ts';
import type { Box } from './areas.ts';
import { addressInMall, type ResolvedContainer } from './resolve.ts';
import { type GoogleClient, candidateFromGoogle, forAdults, inSingapore } from './google.ts';
import { needsEvent, type EventsFound } from './events.ts';
import { isHidden, type HiddenPlace } from './hidden.ts';
import { isWrong, MAYBE, soughtFit, soughtOf, type Sought } from './sought.ts';
import { allCinemas, tenantCandidates } from './sources.ts';
import { distanceKm } from './time.ts';
import type { Candidate, MallRecord, Slot } from './types.ts';
import {
  KNOWN_FOOD,
  halfOnly,
  isEaten,
  isTwofold,
  laneOf,
  matchDiet,
  rulesOut,
  MAP_WORDS,
  matchCuisine,
  matchWhat,
  phraseIn,
  similarLane,
  words as wordsOf,
} from './what.ts';
import { ACTIVITY_BY_KEY, activityOf, sharpOf } from '../activities.ts';
import { searchNotes, wantsAmenities } from '../facilities.ts';
import { heardAs } from './spelling.ts';

export type CandidateQuery = {
  lat: number;
  lng: number;
  radiusM: number;
  kind: Slot['kind'];
  cuisine?: string[];
  title?: string;
  /** A dish, named venue or the person's own words, for sources that can search names. */
  text?: string;
  dish?: string;
  venue?: string;
  dietary?: readonly string[];
  /** The whole activity, not only the exact word: vinyl and thrift shops for "sneakers". */
  loose?: true;
  /** Dessert or a snack rather than a meal. */
  sweet?: boolean;
  /** An activity we know (activities.ts): its own kinds, names and picks. */
  activity?: string;
  /** A thing or a feeling our tables know, with what is close to it. */
  sought?: Sought;
  /** The malls asked for, so a source with building outlines can prove a venue is inside one. */
  malls?: readonly MallRecord[];
  /** Describing words that want some places fetched as well (types.ts). */
  lean?: Slot['lean'];
  /** Everything whose address says this. */
  street?: string;
  /** How many to bring back at most, when more than the usual 80 are wanted. */
  limit?: number;
};

export type RetrieveSources = {
  google: GoogleClient | null;
  /** Hangoutz catalogue (public places), already mapped to candidates. */
  catalogue: ((q: CandidateQuery) => Promise<Candidate[]>) | null;
  osm: ((q: CandidateQuery) => Promise<Candidate[]>) | null;
  /** Open places (Overture): kept in our own database, so no limit applies. */
  open?: ((q: CandidateQuery) => Promise<Candidate[]>) | null;
  /** Events listed in Hangoutz that run on the day of the plan. */
  events?: ((slot: Slot) => Promise<EventsFound>) | null;
  fetchedAt: string;
  /** Day of the plan (0 Sunday), for opening hours. */
  dow?: number;
  /** The date itself: a public holiday keeps its own hours. */
  date?: string;
  /** Hours we may keep, by place id (ADR-106). None when the file could not be read. */
  knownHours?: (() => Promise<ReadonlyMap<string, KnownHours>>) | null;
  /** Comparing places: look across the whole island, not round one point. */
  islandWide?: boolean;
  /** `near` is another stop of the same day, or where they set off from: look round it first. */
  beside?: boolean;
  /** How far round it, in metres. */
  besideM?: number;
  /** The person is known to be an adult: bars and the like may be shown. */
  adult?: boolean;
  /** What this person said is not for them. */
  hidden?: readonly HiddenPlace[];
};

export type Retrieved = {
  inside: Candidate[];
  /** Right WHAT, but somewhere else. */
  relaxed: Candidate[];
  /** Right WHERE, but something else. */
  otherHere: Candidate[];
  /** What Google gave for a diet nothing says they meet. Never offered without saying so. */
  asked?: Candidate[];
  sourcesTried: string[];
  /** Google answered, so it alone chose what is here. */
  fromGoogle: boolean;
  /** About events: when one runs instead, or one with no single place. */
  notes: string[];
  /** The closest thing we know, when the exact words found nothing. The stop is read this way now. */
  reading?: Pick<Slot, 'activity' | 'search' | 'query' | 'venue' | 'title'>;
};

/** Does the candidate serve the cuisine the user asked for? Western covers its usual family. */
export const cuisineMatches = (c: Candidate, wanted: string[] | undefined): boolean =>
  matchCuisine(c, wanted).ok;

/** Marks containment: proven by the mall directory, or by the venue's address naming the mall. */
export function proveContainment(c: Candidate, malls: readonly MallRecord[]): Candidate {
  if (c.mallId) return c;
  for (const m of malls) {
    if (addressInMall(c.address, m))
      return {
        ...c,
        mallId: m.id,
        containmentProv: { ...c.prov, status: c.prov.source === 'osm' ? 'estimated' : 'verified' },
      };
  }
  return c;
}

export function insideContainer(c: Candidate, rc: ResolvedContainer | null): boolean {
  if (!rc) return true;
  if (rc.malls.some((m) => m.id === c.mallId) && c.containmentProv?.status === 'verified')
    return true;
  return rc.proves(c) !== null;
}

/**
 * What to type into a place search. A note ("outdoors, with showers") is part of the person's own
 * words, so it leads; the same search without it comes second, for when it was too much to ask.
 */
export function searchTexts(slot: Slot, where: string, dietary: readonly string[] = []): string[] {
  const plain = plainTexts(slot, where, dietary);
  const { before, after } = searchNotes({ needs: slot.needs ?? [], extra: slot.extra ?? [] });
  if ((!before && !after) || slot.venue || slot.kind === 'movie') return plain;
  const at = `${where ? ` ${where}` : ''} Singapore`;
  const first = plain[0]!.endsWith(at) ? plain[0]!.slice(0, -at.length) : plain[0]!;
  return [[before, first, after].filter(Boolean).join(' ') + at, ...plain];
}

function plainTexts(slot: Slot, where: string, dietary: readonly string[]): string[] {
  const at = where ? ` ${where}` : '';
  const diet = dietary.length ? `${dietary.join(' ')} ` : '';
  if (slot.venue) return [`${slot.venue}${at} Singapore`];
  if (slot.kind === 'movie') return [`cinema${at} Singapore`];
  if (slot.kind === 'meal') {
    const kind =
      slot.mealType === 'dessert' ? 'dessert' : slot.cuisine?.length ? 'restaurant' : 'restaurant';
    if (slot.dish)
      return [
        `${diet}${slot.search ?? slot.dish}${at} Singapore`,
        `${diet}${slot.dish}${slot.search ? '' : ' stall'}${at}`,
      ];
    // "Thai or Japanese" is one search each: a single query for both finds neither well.
    if (slot.cuisine?.length)
      return slot.cuisine.map((c) =>
        c === 'hawker'
          ? `${diet}hawker centre food court${at} Singapore`
          : `${diet}${c.replace(/_/g, ' ')} ${kind}${at} Singapore`,
      );
    return [`${diet}${slot.query ?? kind}${at} Singapore`];
  }
  const own = slot.query ?? slot.title ?? 'things to do';
  // An activity we know carries the words a map needs: "pool" alone finds swimming pools.
  if (slot.activity && slot.search)
    return [`${slot.search}${at} Singapore`, `${own}${at} Singapore`];
  return [
    `${own}${at} Singapore`,
    ...(slot.search && slot.search.toLowerCase() !== own.toLowerCase()
      ? [`${slot.search}${at} Singapore`]
      : []),
  ];
}

/** Close enough to a stop of the same day to go on to without crossing the island. */
const BESIDE_M = 4500;
const WIDER_M = 8000;
const ISLAND_M = 25_000;
/** A query for any place to eat: the wording of the request taken out. */
const PLAIN = {
  cuisine: undefined,
  dish: undefined,
  text: undefined,
  sweet: undefined,
  dietary: undefined,
};

const dedupe = (cs: Candidate[]) => {
  const seen = new Set<string>();
  return cs.filter((c) => {
    const k = `${c.name.toLowerCase()}|${c.lat.toFixed(4)}|${c.lng.toFixed(4)}`;
    if (seen.has(k) || seen.has(c.id)) return false;
    seen.add(k);
    seen.add(c.id);
    return true;
  });
};

const plainName = (n: string) =>
  n
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\bgv\b/g, 'golden village')
    .replace(/\b(the|singapore|pte|ltd|public)\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * One venue known to two sources becomes one candidate, under our own catalogue's id: hearts,
 * photos and plans hang off that id. The open data's kinds and cuisines are added to it.
 * A Google place we also hold keeps Google's live facts and carries our storable copy (`ours`).
 */
export function mergeSamePlace(all: Candidate[]): Candidate[] {
  const same = (a: Candidate, b: Candidate) =>
    plainName(a.name) === plainName(b.name) && distanceKm(a, b) <= 0.25;
  const google = all.filter((c) => c.provider === 'google_places');
  const inCatalogue = (g: Candidate) => all.some((o) => o.provider === 'catalogue' && same(o, g));
  const twinned = new Set<string>();
  const cs = google.length
    ? all
        .filter((c) => c.provider !== 'google_places' || !inCatalogue(c))
        .map((c): Candidate => {
          if (c.provider !== 'google_places') return c;
          const o = all.find((x) => x.provider === 'overture' && same(x, c));
          if (!o) return c;
          twinned.add(o.id);
          const { providerId, name, address, lat, lng, cost } = o;
          const website = o.prov.sourceUrl;
          return {
            ...c,
            ours: { provider: 'overture', providerId, name, address, lat, lng, cost, website },
          };
        })
        .filter((c) => !twinned.has(c.id))
    : all;
  const ours = cs.filter((c) => c.provider === 'catalogue');
  if (!ours.length) return cs;
  const extra = new Map<string, Candidate[]>();
  const rest = cs.filter((c) => {
    if (c.provider !== 'overture') return true;
    const twin = ours.find((o) => same(o, c));
    if (twin) extra.set(twin.id, [...(extra.get(twin.id) ?? []), c]);
    return !twin;
  });
  return rest.map((c) => {
    const more = extra.get(c.id);
    if (!more) return c;
    return {
      ...c,
      tags: [...new Set([...(c.tags ?? []), ...more.flatMap((m) => m.tags ?? [])])],
      cuisine: [...new Set([...c.cuisine, ...more.flatMap((m) => m.cuisine)])],
    };
  });
}

/** Which of Google's answers do we also know? Finds nothing new: it only adds our own ids and copy. */
export function recogniseOurs(google: Candidate[], known: Candidate[]): Candidate[] {
  const same = (a: Candidate, b: Candidate) =>
    distanceKm(a, b) <= 0.25 &&
    (plainName(a.name) === plainName(b.name) ||
      (distanceKm(a, b) <= 0.08 && (phraseIn(a.name, b.name) || phraseIn(b.name, a.name))));
  return google.map((c) => {
    const cat = known.find((o) => o.provider === 'catalogue' && same(o, c));
    const open = known.find((o) => o.provider === 'overture' && same(o, c));
    const o = cat ?? open;
    if (!o) return c;
    return {
      ...c,
      ...(cat ? { catalogueId: cat.id } : {}),
      photoUrl: cat?.photoUrl ?? null,
      ours: {
        provider: cat ? 'catalogue' : 'overture',
        providerId: o.providerId,
        name: o.name,
        address: o.address,
        lat: o.lat,
        lng: o.lng,
        cost: o.cost,
        website: open?.prov.sourceUrl ?? null,
      },
    };
  });
}

const startsWithName = (name: string, brand: string) =>
  ` ${wordsOf(name).join(' ')} `.startsWith(` ${wordsOf(brand).join(' ')} `);

async function retrieveExact(
  slot: Slot,
  rc: ResolvedContainer | null,
  near: { lat: number; lng: number },
  src: RetrieveSources,
  dietary: readonly string[] = [],
): Promise<Retrieved> {
  const tried: string[] = [];
  const found: Candidate[] = [];
  const centres: Array<{ lat: number; lng: number; label: string; box?: Box }> = rc
    ? [
        ...rc.malls.map((m) => ({ lat: m.lat, lng: m.lng, label: m.name })),
        ...rc.points.map((p) => ({
          lat: p.lat,
          lng: p.lng,
          label: p.label,
          ...(p.box ? { box: p.box } : {}),
        })),
      ]
    : [{ ...near, label: '' }];
  const radius = slot.venue && !rc ? 25_000 : rc ? Math.max(200, rc.radiusM) : 3000;
  const words = slot.venue ?? slot.dish ?? slot.query ?? slot.title;
  const sought = soughtOf(slot);
  const malls = rc?.malls ?? [];
  const brand = rc?.maybeBrands[0];
  const gone = (c: Candidate) => isHidden(c, slot, src.hidden ?? []);
  const fits = (c: Candidate) => !gone(c) && matchWhat(c, slot, dietary).ok;

  // 1. Mall directory: cinemas and libraries are proven tenants, read from the directory.
  const tenants = malls.flatMap((m) => tenantCandidates(m, src.fetchedAt));
  if (slot.kind === 'movie' || /library|study/i.test(slot.title ?? '')) {
    tried.push('mall_directory');
    found.push(...tenants.filter(fits));
  }
  const events = (slot.kind === 'activity' && (await src.events?.(slot).catch(() => null))) || {
    candidates: [],
    notes: [],
  };
  if (src.events && slot.kind === 'activity') tried.push('catalogue');
  found.push(...events.candidates);
  // A place is no answer to "an event", nor to a listed event that is on, or on another day.
  const placeless = needsEvent(slot) || events.candidates.length + events.notes.length > 0;
  // 2. Google Places, in the person's own words. With a place that must hold, only inside it.
  // Without one, all of Singapore is in play and nearer answers come first.
  let answered = false;
  const kindOfPlace = rc?.container.kind;
  const area = kindOfPlace === 'area' || kindOfPlace === 'near' || kindOfPlace === 'radius';
  const strict = !!rc && (slot.containerHardness === 'hard' || area) && !rc.maybeBrands.length;
  const label = [dietary.join(' '), words].filter(Boolean).join(' ');
  const ask = async (
    text: string,
    at: { lat: number; lng: number; label: string; box?: Box },
    limit: 'only' | 'prefer',
    within?: number,
  ) => {
    const m =
      within ??
      (limit === 'only' ? radius : src.islandWide && !rc ? ISLAND_M : Math.max(radius, 3000));
    const places = await src.google!.textSearch(
      text,
      at,
      m,
      slot.id,
      limit,
      wantsAmenities(slot.needs),
    );
    if (places === null) return false;
    answered = true;
    tried.push('google_places');
    places.forEach((p, order) => {
      const c = candidateFromGoogle(p, src.fetchedAt, 'google_places', src.dow);
      if (c && inSingapore(c) && (src.adult || !forAdults(c)))
        found.push({
          ...c,
          order,
          foundFor: label,
          ...(limit === 'only' && area && !within ? { searchedIn: at.label } : {}),
        });
    });
    return true;
  };
  const googleTurn =
    !!src.google &&
    !placeless &&
    slot.kind !== 'rest' &&
    slot.kind !== 'fixed' &&
    !(slot.kind === 'movie' && found.length > 0);
  const any = centres[0] ?? { ...near, label: '' };
  if (googleTurn) {
    const texts = centres.map((c) => ({ c, texts: searchTexts(slot, c.label, dietary) }));
    // A brand ("dinner at Astons") has outlets, not one address: look around where they will be.
    if (brand)
      texts.splice(0, texts.length, {
        c: { ...near, label: brand },
        texts: [`${brand} Singapore`],
      });
    // "McDonald's Singapore" brings any twenty outlets of a whole island, and the day follows the
    // first one across it. So beside another stop, that neighbourhood is asked on its own first.
    const beside =
      src.beside && (!rc || brand)
        ? await ask(texts[0]!.texts[0]!, { ...near, label: '' }, 'only', src.besideM ?? BESIDE_M)
        : false;
    // One lone answer is no choice at all, so then the rest of the island is asked too.
    const nextDoor = () =>
      beside &&
      dedupe(found).filter((c) => c.provider === 'google_places' && fits(c)).length >=
        (slot.venue ? 1 : 3);
    const queue = [0, 1, 2]
      .flatMap((i) => texts.map(({ c, texts: t }) => (t[i] ? { c, text: t[i]! } : null)))
      .filter((x): x is NonNullable<typeof x> => x !== null);
    for (const [i, { c: centre, text }] of (nextDoor() ? [] : queue.slice(0, 2)).entries()) {
      // A second wording is only worth a call when the first found too little to choose from.
      if (i > 0 && centres.length < 2 && !slot.cuisine?.length) {
        const enough = dedupe(found).filter((c) => c.provider === 'google_places' && fits(c));
        if (enough.length >= 3) break;
      }
      if (!(await ask(text, centre, strict ? 'only' : 'prefer'))) break;
    }
  }
  // 3. Free sources: the Hangoutz catalogue, then OpenStreetMap.
  const query = (centre: { lat: number; lng: number }, radiusM: number): CandidateQuery => ({
    lat: centre.lat,
    lng: centre.lng,
    radiusM,
    limit: 160,
    kind: slot.kind,
    ...(slot.cuisine ? { cuisine: slot.cuisine } : {}),
    ...(slot.title ? { title: slot.title } : {}),
    ...(words ? { text: words } : {}),
    ...(malls.length ? { malls } : {}),
    ...(slot.activity ? { activity: slot.activity } : {}),
    ...(sought ? { sought } : {}),
    ...(slot.lean ? { lean: slot.lean } : {}),
    ...(slot.dish ? { dish: slot.dish } : {}),
    ...(slot.venue ? { venue: slot.venue } : {}),
    ...(dietary.length && isEaten(slot) ? { dietary } : {}),
    ...(slot.mealType === 'dessert' ? { sweet: true } : {}),
  });
  const fromCatalogue = async (q: CandidateQuery) =>
    ((await src.catalogue?.(q).catch(() => [])) ?? []).map((c) => ({
      ...c,
      ...(slot.title ? { foundFor: slot.title } : {}),
    }));
  /** Google's own answers, recognised where we know them. */
  const googleOnly = async (cs: Candidate[]): Promise<Candidate[]> => {
    const theirs = dedupe(cs.filter((c) => c.provider === 'google_places'));
    // Look up the likeliest few by name and position, so a saved plan can keep our own copy.
    const top = theirs.filter(fits).slice(0, 8);
    const known = (
      await Promise.all(
        top.flatMap((c) => {
          const q: CandidateQuery = {
            lat: c.lat,
            lng: c.lng,
            radiusM: 250,
            kind: slot.kind === 'meal' ? 'meal' : 'activity',
            title: c.name,
            text: c.name,
            venue: c.name.split(/\s+[@|(–-]/)[0]!.trim(),
          };
          return [src.open, src.catalogue].map(
            (f) => f?.(q).catch(() => [] as Candidate[]) ?? Promise.resolve([] as Candidate[]),
          );
        }),
      )
    ).flat();
    return recogniseOurs(theirs, known);
  };
  if (answered) {
    const inPlace = (c: Candidate) => insideContainer(proveContainment(c, malls), rc);
    const hit = () =>
      found.some((c) => c.provider === 'google_places' && fits(c) && (!rc || inPlace(c)));
    // Nothing there: the same thing anywhere in Singapore, to offer as "right thing, another place".
    if (rc && !hit() && slot.kind !== 'movie')
      await ask(searchTexts({ ...slot }, '', dietary)[0]!, any, 'prefer');
  }
  for (const centre of placeless || answered ? [] : centres.slice(0, 4)) {
    const q = query(centre, Math.max(radius, 400));
    if (src.open) {
      tried.push('overture');
      found.push(...(await src.open(q).catch(() => [])));
    }
    if (src.catalogue) {
      tried.push('catalogue');
      found.push(...(await fromCatalogue(q)));
    }
    if (src.osm && slot.kind !== 'movie' && slot.kind !== 'rest' && slot.kind !== 'fixed') {
      tried.push('osm');
      found.push(...(await src.osm(q).catch(() => [])));
    }
  }

  // The same for a brand without Google: its outlets by name, from open data. Never the neighbours.
  if (brand && !answered && !placeless) {
    const q = { ...query(near, 25_000), venue: brand, text: brand };
    if (src.open) {
      tried.push('overture');
      found.push(...(await src.open(q).catch(() => [])));
    }
    if (src.catalogue) {
      tried.push('catalogue');
      found.push(...(await fromCatalogue(q)));
    }
  }

  // Google knows every park. Which one suits a run, and why, is ours to say: a named pick joins its
  // answers (ADR-072). Nothing else from our lists does.
  if (answered && slot.activity && !placeless)
    for (const centre of centres.slice(0, 2))
      found.push(
        ...(await fromCatalogue(query(centre, rc ? Math.max(radius, 400) : WIDER_M))).filter(
          (c) => !!laneOf(c, slot)?.why,
        ),
      );
  const prove = (cs: Candidate[]) =>
    (answered ? dedupe(cs) : mergeSamePlace(dedupe(cs)))
      .map((c) => proveContainment(c, malls))
      .map((c) => {
        const mall = malls.find((m) => m.id === c.mallId);
        const proof = mall ? `inside ${mall.name}` : rc?.proves(c);
        return proof ? { ...c, whereProof: proof } : c;
      });
  // Nothing of that kind close by: look wider, to use when no place was insisted on, or to offer
  // as "right thing, another place" when one was.
  if (answered) {
    const theirs = await googleOnly(found);
    // Listed events and proven cinema or library tenants stay: Google was not asked for those.
    const kept = found.filter((c) => ['event', 'mall_directory', 'catalogue'].includes(c.provider));
    found.splice(0, found.length, ...kept, ...theirs);
  }
  const good = prove(found).filter(fits);
  /** Too few to compare or to make a different day from, with no place insisted on: look wider. */
  // A dish, a cuisine or a diet is worth the trip too; with a place insisted on, elsewhere is only offered.
  const particular = !!(slot.dish || slot.cuisine?.length || dietary.length);
  const few = () => {
    if (slot.kind !== 'activity' && !(slot.kind === 'meal' && particular)) return false;
    const n = prove(found).filter(fits).length;
    return rc ? n === 0 : n < 3;
  };
  if (
    !answered &&
    !placeless &&
    (!good.some((c) => insideContainer(c, rc)) || few()) &&
    centres[0] &&
    slot.kind !== 'movie'
  ) {
    const wide = query(centres[0], WIDER_M);
    if (slot.kind === 'activity') found.push(...(await fromCatalogue(wide)));
    if (src.open) found.push(...(await src.open(wide).catch(() => [])));
    // What else is right here, to offer as "right place, something else".
    if (src.open && slot.kind === 'meal' && rc)
      found.push(...(await src.open({ ...query(centres[0], radius), ...PLAIN }).catch(() => [])));
    // Singapore has only so many beaches: still too few means the whole island.
    if (few()) {
      const island = query(centres[0], ISLAND_M);
      found.push(...(await fromCatalogue(island)));
      if (src.open) found.push(...(await src.open(island).catch(() => [])));
    }
  }

  const all = prove(found).map((c) => {
    const m = laneOf(c, slot);
    return m ? { ...c, lane: m.lane, ...(m.why ? { about: m.why, pick: true } : {}) } : c;
  });
  const fitting = all.filter(fits);
  let inside = fitting.filter((c) => insideContainer(c, rc));
  if (brand) {
    // Venues that carry the name settle it: "Burnt Ends", not whoever shares its building.
    const named = inside.filter((c) => phraseIn(brand, c.name));
    const strong = named.filter((c) => startsWithName(c.name, brand));
    if (strong.length) inside = strong;
    else if (named.length && !rc!.points.length && !malls.length) inside = named;
  }
  let relaxed = fitting.filter((c) => !insideContainer(c, rc));
  const from = centres[0] ?? near;
  const byDistance = (a: Candidate, b: Candidate) => distanceKm(a, from) - distanceKm(b, from);
  // Movie with no cinema in the container: the nearest proven cinemas elsewhere, for the relax card.
  if (slot.kind === 'movie' && inside.length === 0)
    relaxed = allCinemas(src.fetchedAt)
      .filter((c) => !gone(c))
      .sort(byDistance);
  const plain: Slot = {
    id: slot.id,
    order: 0,
    kind: slot.kind,
    containerHardness: 'soft',
    userRequested: true,
  };
  const otherHere = inside.length
    ? []
    : all.filter(
        (c) =>
          insideContainer(c, rc) &&
          !gone(c) &&
          !fits(c) &&
          !(isEaten(slot) && dietary.some((d) => rulesOut(c, d))) &&
          (slot.kind === 'meal' || !isEaten(slot) || dietary.every((d) => matchDiet(c, d).ok)) &&
          // Something else here is never offered when it would break a dietary need, except a hawker
          // centre that fits otherwise: its stalls vary, and the option says that is not confirmed.
          (matchWhat(c, plain, dietary).ok ||
            (c.category === 'food_court' && matchWhat(c, slot, []).ok)),
      );
  const diets = isEaten(slot) && !slot.dietWaived ? dietary : [];
  const asked = diets.length
    ? all.filter(
        (c) =>
          c.provider === 'google_places' &&
          insideContainer(c, rc) &&
          !gone(c) &&
          !diets.some((d) => rulesOut(c, d)) &&
          !diets.every((d) => matchDiet(c, d).ok) &&
          matchWhat(c, slot, []).ok,
      )
    : [];
  return {
    inside,
    ...(asked.length ? { asked: asked.sort(byDistance) } : {}),
    relaxed: relaxed.sort(byDistance).slice(0, 3),
    otherHere: otherHere.sort(byDistance).slice(0, 2),
    sourcesTried: [...new Set(tried)],
    fromGoogle: answered,
    notes: events.notes,
  };
}

/** Enough to fill the screen five times over: people asked to see everything (ADR-079). */
export const BROAD = 200;
/** With fewer real answers than this, similar places fill the list up to it (ADR-097). */
const ENOUGH = 120;
/** The most the database gives for one question, and how many of the list are simply the nearest. */
const PAGE = 200;
const NEAREST = 100;
/** The middle of each part of Singapore, so a long list is not one neighbourhood. */
const PARTS = [
  { lat: 1.434, lng: 103.787 },
  { lat: 1.381, lng: 103.893 },
  { lat: 1.345, lng: 103.945 },
  { lat: 1.338, lng: 103.742 },
  { lat: 1.351, lng: 103.848 },
  { lat: 1.29, lng: 103.848 },
  { lat: 1.304, lng: 103.905 },
  { lat: 1.302, lng: 103.79 },
];

/**
 * Fills the list out with every other place that answers the stop, from our own places and the open
 * data: nearest first, then the whole island. It costs no search. Google's answers stay ahead of
 * them, and a place both know is shown once, as Google's.
 */
async function broaden(
  got: Retrieved,
  slot: Slot,
  rc: ResolvedContainer | null,
  near: { lat: number; lng: number },
  src: RetrieveSources,
  dietary: readonly string[],
): Promise<Retrieved> {
  // Google may answer with nothing that fits ("run" near a stadium): then ours are all there is.
  const diets = isEaten(slot) && !slot.dietWaived ? dietary : [];
  const wish = [...diets, slot.dish ?? slot.query ?? slot.title ?? ''].join(' ');
  // "Bingsu" is a dish, and other desserts are still like it.
  const sought = soughtOf(slot);
  const own = slot.activity ?? (slot.dish ? activityOf(slot.dish)?.activity.key : undefined);
  const kins = [...new Set([...(own ? [own] : []), ...(sought?.like ?? [])])];
  const kin = kins[0];
  // Nobody known to have the dish and meet the diet: places that do meet it, each saying so.
  const safeDish = diets.length > 0 && (!!slot.dish || !!sought);
  const exactly =
    !slot.venue &&
    (safeDish ||
      (!!kin && (!slot.activity || !!sought || isTwofold(slot) || !!sharpOf(wish)))); // prettier-ignore
  // An exact thing we hold none of ("sauna"): what is like it, and each one says so.
  if (!got.inside.length && !got.fromGoogle && !(exactly && !rc && !got.relaxed.length)) return got;
  // They named the place and Google does not know it: ours may (ADR-095).
  if (slot.venue ? got.inside.length > 0 || !!rc : false) return got;
  if (got.notes.length || slot.kind === 'rest' || slot.kind === 'fixed') return got;
  if (rc?.maybeBrands.length || needsEvent(slot)) return got;
  // Our own nearest hundred and fifty are one neighbourhood: keep the nearest, then look wider.
  if (got.inside.length >= BROAD) {
    if (got.fromGoogle || rc) return got;
    got = { ...got, inside: got.inside.slice(0, NEAREST) };
  }
  const malls = rc?.malls ?? [];
  const at = rc?.malls[0] ?? rc?.points[0] ?? near;
  const words = slot.dish ?? slot.query ?? slot.title;
  const ask = (
    radiusM: number,
    round: { lat: number; lng: number } = at,
    limit = PAGE,
  ): CandidateQuery => ({
    // prettier-ignore
    lat: round.lat,
    lng: round.lng,
    radiusM,
    limit,
    ...(slot.venue ? { venue: slot.venue } : {}),
    kind: slot.kind,
    ...(slot.cuisine ? { cuisine: slot.cuisine } : {}),
    ...(slot.title ? { title: slot.title } : {}),
    ...(words ? { text: words } : {}),
    ...(malls.length ? { malls } : {}),
    ...(slot.activity ? { activity: slot.activity } : {}),
    ...(sought ? { sought } : {}),
    ...(slot.lean ? { lean: slot.lean } : {}),
    ...(slot.dish ? { dish: slot.dish } : {}),
    ...(dietary.length && isEaten(slot) ? { dietary } : {}),
    ...(slot.mealType === 'dessert' ? { sweet: true } : {}),
  });
  const radii = rc ? [Math.max(400, rc.radiusM)] : [WIDER_M, ISLAND_M];
  const look = async (qs: CandidateQuery[], from = [src.open, src.catalogue]) =>
    (
      await Promise.all(
        qs.flatMap((q) =>
          from.map(
            (f) => f?.(q).catch(() => [] as Candidate[]) ?? Promise.resolve([] as Candidate[]),
          ),
        ),
      )
    ).flat();
  const found = await look(radii.map((m) => ask(m)));
  // So many that one neighbourhood fills the page: some from every other part of Singapore as well.
  if (!rc && found.length >= PAGE)
    found.push(
      ...(await look(
        PARTS.map((p) => ask(5000, p, 40)),
        sought ? [src.open] : undefined,
      )),
    );
  const all = slot.kind === 'movie' ? [...found, ...allCinemas(src.fetchedAt)] : found;
  const same = (a: Candidate, b: Candidate) =>
    distanceKm(a, b) <= 0.3 &&
    (plainName(a.name) === plainName(b.name) ||
      phraseIn(a.name, b.name) ||
      phraseIn(b.name, a.name));
  const extra: Candidate[] = [];
  const cards = mergeSamePlace(dedupe(all))
    .map((c) => proveContainment(c, malls))
    .filter(
      (c) =>
        !isHidden(c, slot, src.hidden ?? []) &&
        (src.adult || !forAdults(c)) &&
        matchWhat(c, slot, dietary).ok &&
        insideContainer(c, rc),
    )
    .sort((a, b) => distanceKm(a, at) - distanceKm(b, at));
  // The nearest first, then every part in turn, so a long list is a wide one.
  const parts = new Map<number, Candidate[]>();
  for (const c of cards.slice(NEAREST)) {
    const i = PARTS.reduce((best, p, n) => (distanceKm(c, p) < distanceKm(c, PARTS[best]!) ? n : best), 0); // prettier-ignore
    parts.set(i, [...(parts.get(i) ?? []), c]);
  }
  const turns = Array.from({ length: Math.max(0, ...[...parts.values()].map((p) => p.length)) }, (_, i) => [...parts.values()].flatMap((p) => p[i] ?? [])).flat(); // prettier-ignore
  for (const c of [...cards.slice(0, NEAREST), ...turns]) {
    if (got.inside.length + extra.length >= BROAD) break;
    if (got.inside.some((x) => x.id === c.id || same(x, c)) || extra.some((x) => same(x, c)))
      continue;
    const m = laneOf(c, slot);
    extra.push(m ? { ...c, lane: m.lane, ...(m.why ? { about: m.why, pick: true } : {}) } : c);
  }
  // Fewer than a good long look: what is close to it as well, and called that.
  const have = got.inside.length + extra.length;
  const as = (activity: string): Slot => ({ ...slot, kind: 'activity', activity, cuisine: undefined, dish: undefined }); // prettier-ignore
  const like: Slot = kin && !slot.activity ? as(kin) : slot;
  /** What it is instead: it may be the thing and does not say so, or it is only near it. */
  const alike = (c: Candidate): string | null => {
    const half = halfOnly(c, slot);
    if (half) return half;
    if (!sought) return similarLane(c, like, !slot.activity);
    if ((soughtFit(c, slot) ?? 0) >= MAYBE) return sought.unsure(c);
    return kins.reduce<string | null>((l, k) => l ?? similarLane(c, as(k), true), null);
  };
  const wide =
    have < ENOUGH && exactly
      ? await look([
          { ...ask(radii.at(-1)!), kind: like.kind, activity: kin, dish: undefined, sweet: undefined, limit: 400, loose: true }, // prettier-ignore
        ])
      : [];
  const meets = (c: Candidate) => diets.every((d) => matchDiet(c, d).ok);
  /** Listed as halal, or only looks it: a name is no proof, so then it says to check. */
  const known = (c: Candidate) =>
    diets.every((d) => matchDiet(c, d).how.startsWith('listed'))
      ? diets.join(' ')
      : `looks ${diets.join(' ')}, check first`;
  /** What it is, or that it meets the diet though with another dish. */
  const nextBest = (c: Candidate): string | null =>
    diets.some((d) => rulesOut(c, d))
      ? null
      : (alike(c) ?? (safeDish && /restaurant|cafe|food_court/.test(c.category) && meets(c) ? `${known(c)}, with another dish` : null)); // prettier-ignore
  const close =
    have < ENOUGH && (kin || sought || safeDish) && (have || exactly)
      ? mergeSamePlace(dedupe([...all, ...wide])).flatMap((c) => {
          const similar = !isHidden(c, slot, src.hidden ?? []) && (src.adult || !forAdults(c)) && insideContainer(proveContainment(c, malls), rc) ? nextBest(c) : null; // prettier-ignore
          return similar && ![...got.inside, ...extra].some((x) => x.id === c.id || same(x, c)) ? [{ ...c, similar }] : []; // prettier-ignore
        })
      : [];
  // The most alike first: bookshops before tea houses, when it was second-hand books they wanted.
  const lanes = kins.flatMap(
    (k) => ACTIVITY_BY_KEY.get(k)?.lanes.map((l) => l.label.toLowerCase()) ?? [],
  );
  const apart = (c: Candidate) => distanceKm(c, at) + Math.max(0, lanes.indexOf(c.similar ?? '')) * 3; // prettier-ignore
  // Only as far down the lanes as it takes to have a good look.
  const kinds = lanes.filter((_, i) => close.filter((c) => lanes.indexOf(c.similar ?? '') < i).length < 25); // prettier-ignore
  const nigh = close.filter((c) => !lanes.includes(c.similar ?? '') || kinds.includes(c.similar!));
  // A diet is never dropped: places known to meet it first, and the others say that they are not.
  const safe = nigh.filter(meets);
  const other = have || safe.length ? nigh.filter((c) => !meets(c)) : [];
  const near1 = (a: Candidate, b: Candidate) => apart(a) - apart(b);
  const unsure = other.sort(near1).map((c) => {
    const unmet = diets.filter((d) => !matchDiet(c, d).ok);
    return { ...c, unmet, similar: `${c.similar}, not known to be ${unmet.join(' or ')}` };
  });
  extra.push(...[...safe.sort(near1), ...unsure].slice(0, have ? ENOUGH - have : 60));
  if (!extra.length) return got;
  const notes = have ? got.notes : [`We don’t know any place for “${wish}” yet, so these are the closest thing to it.`]; // prettier-ignore
  return { ...got, notes, inside: [...got.inside, ...extra] };
}

/**
 * "Amped trampoline park" is one place and not a kind of park (ADR-095): when their words are a
 * name we hold, and only one to three places have it, that is what they asked for.
 */
const KIND_WORDS =
  /\b(cafes?|class(es)?|parks?|gyms?|studios?|shops?|stores?|markets?|museums?|rooms?|clubs?|bars?|schools?|cent(re|er)s?|games?|music|food|temples?|courts?)\b/i;
async function namedPlace(
  slot: Slot,
  src: RetrieveSources,
): Promise<{ venue: string; title: string; activity: undefined } | null> {
  const said = slot.query?.trim() ?? '';
  const want = wordsOf(said);
  if (slot.venue || slot.dish || slot.cuisine?.length || needsEvent(slot)) return null;
  if ((slot.kind !== 'activity' && slot.kind !== 'meal') || said.length < 4 || want.length > 7) return null; // prettier-ignore
  if (slot.activity && want.length < 2) return null;
  const rows = (
    await Promise.all(
      [src.open, src.catalogue].map(
        (f) =>
          f?.({ lat: 1.3521, lng: 103.8198, radiusM: ISLAND_M, kind: 'activity', venue: said, text: said, title: said, limit: 40 }).catch(() => [] as Candidate[]) ?? [], // prettier-ignore
      ),
    )
  ).flat();
  const names = new Map(
    rows
      .filter((c) => {
        const own = new Set(wordsOf(c.name));
        return want.every((w) => own.has(w)) && (src.adult || !forAdults(c));
      })
      .map((c) => [plainName(c.name), c.name]),
  );
  if (!names.size || names.size > 3) return null;
  const title = [...names.values()].sort((a, b) => a.length - b.length)[0]!.slice(0, 80);
  // Words for a kind of thing count as a name only where a name begins with them, and words that are
  // an activity all by themselves only where they are the whole of it ("Night Safari").
  if (slot.activity && !plainName(title).startsWith(plainName(said))) return null;
  if (
    (activityOf(said) || soughtOf(slot) || KNOWN_FOOD.test(said.toLowerCase())) &&
    (plainName(title) !== plainName(said) || KIND_WORDS.test(said))
  )
    return null;
  return { venue: title, title, activity: undefined };
}

/** What to look for when the words themselves found nothing: the closest activity we know. */
export function closestReading(
  slot: Slot,
): (NonNullable<Retrieved['reading']> & { label: string }) | null {
  // A feeling is never put right as if it were a slip: "scream" is not "cream".
  if (slot.kind !== 'activity' || slot.venue || soughtOf(slot)?.feeling) return null;
  const said = slot.query ?? slot.title ?? '';
  // "Kendo" with no kendo about: other martial arts are the next best thing.
  const own = slot.activity && sharpOf(said) ? ACTIVITY_BY_KEY.get(slot.activity) : null;
  const heard = slot.activity ? null : heardAs(said);
  // Sure of it already means it was looked for that way the first time.
  const a = own ?? (heard?.sure ? null : heard?.activity);
  if (!a) return null;
  const label = a.label.toLowerCase();
  return { activity: a.key, search: MAP_WORDS[a.key] ?? label, query: label, label: a.label };
}

/** The same sources without the records known to be wrong. Our own list is also asked for what is like it. */
function trusted(src: RetrieveSources): RetrieveSources {
  type Find = RetrieveSources['catalogue'];
  const timed = async (cs: Candidate[]): Promise<Candidate[]> => {
    const known = src.dow == null ? null : await src.knownHours?.().catch(() => null);
    return known
      ? cs.map((c) => {
          const k = c.hours ? undefined : known.get(c.providerId);
          return k ? { ...c, hours: plannerHours(k, src.dow!, src.date) } : c;
        })
      : cs;
  };
  const right = (f: Find | undefined): Find =>
    f ? (q) => f(q).then((cs) => timed(cs.filter((c) => !isWrong(c)))) : null;
  const own = right(src.catalogue);
  return {
    ...src,
    open: right(src.open),
    osm: right(src.osm),
    catalogue:
      own &&
      (async (q) => {
        const like = (q.sought?.like ?? []).filter((k) => k !== q.activity);
        const all = await Promise.all([q, ...like.map((k) => ({ ...q, activity: k }))].map(own));
        return all.flat();
      }),
  };
}

/**
 * The exact words first, always. When they find nothing at all, the closest activity we know is
 * looked for instead, and the plan says so in a line of its own (ADR-077).
 */
export async function retrieveForSlot(
  slot: Slot,
  rc: ResolvedContainer | null,
  near: { lat: number; lng: number },
  from: RetrieveSources,
  dietary: readonly string[] = [],
): Promise<Retrieved> {
  const src = trusted(from);
  const got = withAsked(await retrieveAny(slot, rc, near, src, dietary), dietary);
  // Nothing of it nearby: said plainly, with how far the nearest is.
  if (slot.lean?.includes('quiet') && (slot.kind === 'meal' || /cafe|coffee/i.test(`${slot.activity} ${slot.title}`))) // prettier-ignore
    got.notes = [...got.notes, 'We can’t tell how quiet a place is, so look at a few photos or call first.']; // prettier-ignore
  const real = got.inside.filter((c) => !c.similar);
  const km = real.length ? Math.min(...real.map((c) => distanceKm(near, c))) : 0;
  if (rc || slot.kind !== 'meal' || !src.beside || km <= FAR_KM) return got;
  const what = slot.dish ?? slot.cuisine?.map((c) => c.replace(/_/g, ' ')).join(' or ') ?? 'one';
  const asked = [...(slot.dietWaived ? [] : dietary), what].join(' ');
  return { ...got, notes: [...got.notes, `The nearest ${asked} we know of is about ${Math.round(km)} km away.`] }; // prettier-ignore
}

/** Further than this is a trip across the island, and worth saying. */
const FAR_KM = 8;
/** Places that meet the diet, then the ones nobody can vouch for, each saying so. */
function withAsked(got: Retrieved, dietary: readonly string[]): Retrieved {
  const had = new Set(got.inside.map((c) => c.id));
  const more = (got.asked ?? []).filter((c) => !had.has(c.id)).slice(0, 20);
  if (!more.length) return got;
  const need = dietary.join(' or ');
  return {
    ...got,
    inside: [...got.inside, ...more.map((c) => ({ ...c, unmet: [...dietary], similar: `not known to be ${need}` }))],
    notes: [...got.notes, `Places that say they are ${need} come first. Nothing says the others are, so ask before you eat there.`],
  }; // prettier-ignore
}
async function retrieveAny(
  slot: Slot,
  rc: ResolvedContainer | null,
  near: { lat: number; lng: number },
  src: RetrieveSources,
  dietary: readonly string[],
): Promise<Retrieved> {
  const called = await namedPlace(slot, src);
  if (called) {
    const got = await retrieveAny({ ...slot, ...called }, rc, near, src, dietary);
    if (got.inside.length || got.relaxed.length) return { ...got, reading: called };
  }
  const got = await broaden(
    await retrieveExact(slot, rc, near, src, dietary),
    slot,
    rc,
    near,
    src,
    dietary,
  );
  if (got.inside.length || got.relaxed.length || got.notes.length || needsEvent(slot)) return got;
  const close = closestReading(slot);
  if (!close) return got;
  const { label, ...reading } = close;
  const again = await retrieveExact(
    { ...slot, ...reading },
    rc,
    near,
    { ...src, events: null },
    dietary,
  );
  if (!again.inside.length && !again.relaxed.length) return got;
  return {
    ...again,
    sourcesTried: [...new Set([...got.sourcesTried, ...again.sourcesTried])],
    notes: [
      `We found nothing for “${slot.title ?? slot.query}”, so this is the closest we know: ${label}.`,
    ],
    reading,
  };
}
