// GENERATED from packages/shared/src/aiplanner/what.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * what: does this venue match WHAT was asked for? Decided from the venue's type, name and tags, never
 * from how close it is. When only the search engine's own answer links the two ("laksa" and a stall
 * whose name does not say so), the match counts but is marked an estimate and the card says so.
 */
import {
  ACTIVITY_BY_KEY,
  activityOf,
  isSharp,
  laneFor,
  mayLead,
  saysPlainly,
  sharpOf,
  type LaneCard,
  type LaneMatch,
} from '../activities.ts';
import { moodKinds, provenAs } from '../moods.ts';
import { heardAs } from './spelling.ts';
import { nicheOf } from '../niches.ts';
import { PLACE_KIND_BY_KEY } from '../placeKinds.ts';
import { WESTERN_FAMILY } from './google.ts';
import { eventMatches, needsEvent } from './events.ts';
import { isOwn, soughtFit, soughtOf, SURE } from './sought.ts';
import type { Candidate, FactStatus, Slot } from './types.ts';

export type Match = { ok: boolean; status: FactStatus; how: string };
const NO = (how: string): Match => ({ ok: false, status: 'unverified', how });

export const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’`']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
/** Loose word equality: "games" and "game", "cafes" and "cafe", "noodles" and "noodle". */
const stem = (w: string) => (w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/s$/, '') : w);
const FILLER = new Set(['the', 'a', 'an', 'of', 'at', 'by', 'and', 'in', 'on', 'for', 'singapore']);
/**
 * Every meaningful word of the phrase appears in the text, or the words run together ("Art Science")
 * as whole words of it: "mala" is not "malaysian".
 */
export function phraseIn(phrase: string, text: string): boolean {
  const want = words(phrase)
    .filter((w) => !FILLER.has(w))
    .map(stem);
  if (!want.length) return false;
  const have = new Set(words(text).map(stem));
  if (want.every((w) => have.has(w))) return true;
  const joined = words(phrase).join('');
  const theirs = words(text);
  // Chinese and the like are written without spaces.
  if (!/^[\p{Script=Latin}\p{N}]+$/u.test(joined)) return theirs.join('').includes(joined);
  return theirs.some((_, i) => {
    let run = '';
    for (let j = i; j < theirs.length && run.length <= joined.length; j++)
      if (stem((run += theirs[j]!)) === stem(joined)) return true;
    return false;
  });
}

/** Words in a venue's own name that say what it serves. */
const NAME_CUISINE: Array<[RegExp, string]> = [
  [/\b(korean?|k-?bbq|bibimbap|seoul|busan|tteokbokki|jjigae)\b/, 'korean'],
  [
    /\b(japanese|sushi|ramen|izakaya|donburi|yakitori|yakiniku|tempura|tonkatsu|udon|soba|omakase)\b/,
    'japanese',
  ],
  [/\b(western|steaks?|steakhouse|burgers?|grill|bistro|fish (and|&) chips)\b/, 'western'],
  [/\b(italian|pizza|pizzeria|pasta|trattoria|osteria|ristorante)\b/, 'italian'],
  [
    /\b(chinese|dim sum|hot ?pot|steamboat|zi ?char|szechuan|sichuan|cantonese|teochew|hokkien|mala|la ?mian|xiao ?long ?bao|dumplings?)\b/,
    'chinese',
  ],
  [/\bthai\b/, 'thai'],
  [/\b(indian|prata|biryani|briyani|tandoor[i]?|naan|thosai|banana leaf)\b/, 'indian'],
  [/\b(malay|nasi lemak|nasi padang|mee rebus|satay)\b/, 'malay'],
  [/\b(vietnamese|pho|banh mi)\b/, 'vietnamese'],
  [/\b(mexican|tacos?|taqueria|burritos?)\b/, 'mexican'],
  [/\b(french|brasserie|creperie)\b/, 'french'],
  [/\b(indonesian|ayam penyet|nasi padang|bakso)\b/, 'indonesian'],
  [/\b(peranakan|nyonya|nonya)\b/, 'peranakan'],
  [/\b(turkish|lebanese|kebab|shawarma|middle eastern)\b/, 'middle_eastern'],
  [/\b(seafood|crab|fish ?head)\b/, 'seafood'],
  [/\b(vegetarian|vegan|plant-?based)\b/, 'vegetarian'],
];
export const cuisineInName = (name: string): string[] => {
  const n = name.toLowerCase();
  return NAME_CUISINE.filter(([re]) => re.test(n)).map(([, v]) => v);
};

const familyOf = (w: string) => (w === 'western' ? WESTERN_FAMILY : [w]);

export function matchCuisine(c: Candidate, wanted: string[] | undefined): Match {
  if (!wanted?.length) return { ok: true, status: 'verified', how: '' };
  for (const w of wanted) {
    if (w === 'hawker') {
      if (c.category === 'food_court')
        return { ok: true, status: 'verified', how: 'it is a hawker centre or food court' };
      continue;
    }
    const hit = c.cuisine.find((x) => familyOf(w).includes(x));
    if (hit)
      return {
        ok: true,
        status: c.cuisineProv?.status ?? 'estimated',
        how: `listed as ${hit.replace(/_/g, ' ')}`,
      };
  }
  const named = cuisineInName(c.name);
  // A venue whose own type says another cuisine is not overruled by a word in its name.
  if (!c.cuisine.length && wanted.some((w) => familyOf(w).some((x) => named.includes(x))))
    return { ok: true, status: 'estimated', how: 'its name says so' };
  return NO(`not known to serve ${wanted.join(' or ')} food`);
}

/**
 * Types, tags and name patterns that prove an activity. Data, so adding one needs no new code. The
 * same table tells the open places search what to look for.
 */
export type ActivityProof = {
  title: RegExp;
  types: string[];
  name?: RegExp;
  /** Open data must also be named like one: its types are not reliable here. */
  nameOnly?: boolean;
  /** So must our own catalogue, whose kind is wider than the request (a coast is not a beach). */
  ownToo?: boolean;
  /** A name that rules it out, unless Google itself files it under the kind asked for. */
  never?: RegExp;
};
export const ACTIVITY_PROOF: ActivityProof[] = [
  // "Things to do": anywhere people go for an outing, never a meal or a shop.
  {
    title: /^something indoors/,
    types: [
      'museum',
      'art_museum',
      'science_museum',
      'art_gallery',
      'library',
      'bowling_alley',
      'arcade',
      'indoor_playcenter',
      'escape_room',
      'rock_climbing_spot',
    ],
  },
  {
    title: /^something to do/,
    types: [
      'museum',
      'art_museum',
      'science_museum',
      'art_gallery',
      'park',
      'botanical_garden',
      'nature_reserve',
      'garden',
      'monument',
      'library',
    ],
  },
  { title: /bowling/, types: ['bowling_alley'], name: /\bbowl(ing)?\b|superbowl/ },
  {
    title: /karaoke|ktv/,
    types: ['karaoke', 'karaoke_venue'],
    name: /karaoke|\bktv\b/,
    // A shop that sells the machine is no night out.
    never: /home karaoke|system|equipment|speaker|rental|trading(?! (&|and) ktv)|supplies/,
  },
  {
    title: /arcade/,
    types: ['video_arcade', 'amusement_center', 'amusement_arcade', 'arcade'],
    name: /arcade|timezone|cow play|virtualand/,
  },
  {
    title: /escape room/,
    types: ['escape_game', 'escape_room'],
    name: /escape room|lost sg|xcape/,
  },
  {
    title: /museum/,
    types: [
      'museum',
      'history_museum',
      'art_museum',
      'science_museum',
      'childrens_museum',
      'contemporary_art_museum',
      'design_museum',
    ],
    name: /museum/,
  },
  { title: /gallery/, types: ['art_gallery', 'gallery', 'art_museum'], name: /gallery/ },
  // Open data files Phuket, army stores and an office tower ("South Beach") under beaches, so
  // outside Google only a beach that Singapore really has counts, by its name.
  {
    title: /beach/,
    types: ['beach'],
    name: /\b(changi|pasir ris|siloso|palawan|tanjong|sembawang|punggol|coney island|east ?coast|mamam) beach( park)?\b|\blazarus island\b|^(east coast|coney island) park$/,
    never: /club|house|food|@|police|\bbar\b|restaurant|\bmrt\b|hotel|resort|playground|garden/,
    nameOnly: true,
    ownToo: true,
  },
  {
    title: /cycling|bike|bicycle/,
    types: ['bicycle_rental', 'bike_rental', 'cycling_park', 'mountain_bike_trail'],
    name: /bike rental|bicycle rental|park connector|cycling/,
  },
  {
    title: /thrift|vintage|second.?hand|preloved/,
    types: ['second_hand_store', 'second_hand_clothing_store', 'antique_store'],
    name: /thrift|vintage|second ?hand|pre ?loved/,
  },
  { title: /book ?(shop|store)/, types: ['bookstore', 'book_store'], name: /\bbooks?\b/ },
  { title: /record|vinyl/, types: ['vinyl_record_store'], name: /\bvinyl|records\b/ },
  { title: /flea|night market/, types: ['flea_market', 'night_market'], name: /flea|night market/ },
  { title: /anime|manga|comic/, types: ['comic_books_store'], name: /anime|manga|comic|otaku/ },
  {
    title: /supermarket|grocer/,
    types: ['supermarket', 'grocery_store'],
    name: /fairprice|cold storage|sheng siong|supermarket|giant\b/,
  },
  { title: /\bnails?\b|manicure/, types: ['nail_salon'], name: /\bnails?\b|manicure/ },
  {
    title: /hair ?(cut|salon)|barber/,
    types: ['hair_salon', 'barber'],
    name: /\bhair|barber|salon/,
  },
  { title: /massage|reflexology/, types: ['massage'], name: /massage|reflexology/ },
  {
    title: /shopping/,
    types: ['shopping_mall', 'mall', 'market', 'department_store', 'clothing_store'],
  },
  {
    title: /swimming/,
    types: ['swimming_pool', 'water_park'],
    name: /swimming complex|aquatic|swimming pool/,
  },
  {
    title: /skating/,
    types: ['ice_skating_rink', 'ice_rink', 'roller_skating_rink'],
    name: /skat(e|ing)\b|\brink\b|ice world/,
  },
  {
    title: /board ?games?/,
    types: ['board_game', 'board_games'],
    name: /board ?games?|\btabletop\b|mind cafe|settlers cafe/,
  },
  {
    title: /climbing|bouldering/,
    types: ['climbing', 'rock_climbing_gym', 'rock_climbing_spot'],
    name: /climb|boulder/,
  },
  { title: /library/, types: ['library'], name: /library/ },
  {
    title:
      /picnic|(?<!(theme|amusement|water|adventure|trampoline|bounce|skate|dog|car|food) )\bpark\b|nature|hik(e|ing)|garden|walk/,
    types: [
      'park',
      'garden',
      'nature_reserve',
      'national_park',
      'hiking_area',
      'hiking_trail',
      'botanical_garden',
      'state_park',
    ],
    name: /\bpark\b|garden|reserve|reservoir|trail/,
  },
  {
    title: /playground|indoor play/,
    types: ['playground', 'indoor_playcenter'],
    name: /playground|\bplay (centre|center|gym)\b/,
  },
  // The data files pet-fish shops and pet farms under these types, so the name has to say it.
  {
    title: /zoo/,
    types: ['zoo', 'wildlife_park'],
    name: /\bzoo\b|safari|river wonders|bird paradise|wildlife/,
    nameOnly: true,
  },
  {
    title: /aquarium/,
    types: ['aquarium'],
    name: /s\.?e\.?a\.? aquarium|oceanarium|river wonders/,
    nameOnly: true,
  },
  {
    title: /theme park/,
    types: ['amusement_park'],
    name: /universal studios|theme park|wild wild wet/,
  },
  { title: /laser tag/, types: ['laser_tag'], name: /laser/ },
  { title: /mini ?golf/, types: ['miniature_golf_course'], name: /mini ?golf|putt|holey moley/ },
  { title: /golf/, types: ['golf_course', 'driving_range'], name: /golf|driving range/ },
  {
    title: /billiard|snooker|\bpool\b/,
    types: ['pool_billiards', 'pool_hall'],
    name: /billiard|snooker|cue/,
  },
  { title: /badminton/, types: ['badminton_court'], name: /badminton/ },
  { title: /tennis/, types: ['tennis_court'], name: /tennis/ },
  { title: /basketball/, types: ['basketball_court'], name: /basketball/ },
  {
    title: /kayak|paddle/,
    types: ['canoe_and_kayak_hire_service', 'paddleboarding_center'],
    name: /kayak|paddl/,
  },
  { title: /archery/, types: ['archery_range'], name: /archery/ },
  { title: /yoga/, types: ['yoga_studio'], name: /yoga/ },
  { title: /pilates/, types: ['pilates_studio'], name: /pilates/ },
  { title: /dance/, types: ['dance_studio'], name: /dance/ },
  {
    title: /theatre|theater|musical|play\b/,
    types: ['theatre_venue', 'performing_arts_venue', 'performing_arts_theater'],
    name: /theatre|esplanade/,
  },
  {
    title: /concert|live music|gig/,
    types: ['music_venue', 'concert_hall', 'stadium_arena'],
    name: /concert|esplanade/,
  },
  {
    title: /temple/,
    types: ['buddhist_place_of_worship', 'hindu_place_of_worship', 'hindu_temple'],
    name: /temple/,
  },
  { title: /onsen|\bspa\b/, types: ['public_bath_house', 'day_spa', 'spa'], name: /onsen|\bspa\b/ },
  { title: /pottery|ceramic/, types: [], name: /potter|ceramic|\bclay\b/ },
  { title: /cooking class/, types: ['cooking_school'], name: /cooking|culinary/ },
  { title: /study/, types: ['library'], name: /library|study/ },
  { title: /cat cafe|animal cafe/, types: ['animal_cafe'], name: /\bcats?\b|neko|\bdog/ },
  {
    title: /bubble tea|boba/,
    types: ['bubble_tea_shop', 'bubble_tea', 'tea_house', 'tea_store'],
    name: /bubble tea|boba|milk ?tea|\bkoi\b|gong ?cha|\bliho\b|chicha|chagee|each ?a ?cup|playmade|tiger sugar|the alley|heytea|milksha|xing ?fu ?tang|jenjudan|share ?tea|\bitea\b|whale tea|yi ?fang|mixue|r ?& ?b tea|partea|tea ?station/,
  },
  { title: /cafe|coffee/, types: ['cafe', 'coffee_shop'], name: /caf[eé]|coffee/ },
  {
    title: /dessert|ice cream/,
    types: [
      'dessert_shop',
      'ice_cream_shop',
      'dessert',
      'ice_cream',
      'gelato_shop',
      'frozen_yogurt_shop',
      'dessert_restaurant',
    ],
    name: /dessert|ice ?cream|gelato|bingsu|waffle|cake/,
  },
  {
    title: /workshop|craft/,
    types: ['art_studio', 'craft', 'art_school', 'cooking_school', 'artist_studio'],
    name: /workshop|studio|pottery|craft/,
  },
  {
    title: /workout|\bgym\b/,
    types: ['gym', 'fitness_center', 'fitness_centre'],
    name: /gym|fitness/,
  },
];
const oneProof = (t: string) => ACTIVITY_PROOF.find((p) => p.title.test(t));
/** "Archery or laser tag": either one is what was asked for. */
export function proofFor(title: string): ActivityProof | undefined {
  const t = title.toLowerCase();
  const parts = t.split(/\s+or\s+|\s*\/\s*/).map(oneProof);
  if (parts.length < 2 || parts.some((p) => !p)) return oneProof(t);
  const all = [...new Set(parts as ActivityProof[])];
  const names = all.flatMap((p) => (p.name ? [p.name.source] : []));
  return {
    title: new RegExp(all.map((p) => p.title.source).join('|')),
    types: all.flatMap((p) => p.types),
    ...(names.length ? { name: new RegExp(names.join('|')) } : {}),
    ...(all.some((p) => p.nameOnly) ? { nameOnly: true } : {}),
  };
}
/** Activities people do somewhere that also serves food. */
const EATS_TOO =
  /cafe|coffee|dessert|ice cream|board ?game|karaoke|ktv|bubble|boba|arcade|shopping|music|concert/;

const tagsOf = (c: Candidate) => (c.tags ?? []).map((t) => t.toLowerCase());
const CATEGORY_TAG: Partial<Record<Candidate['category'], string>> = {
  museum: 'museum',
  park: 'park',
  library: 'library',
  cafe: 'cafe',
  shopping: 'shopping_mall',
};

function matchActivity(c: Candidate, slot: Slot): Match {
  const title = (slot.title ?? '').toLowerCase();
  if (!title) return { ok: c.category !== 'cinema', status: 'verified', how: '' };
  const proof = proofFor(title);
  // "Poke Bowl" is not a bowling alley.
  if (proof && MEAL_CATEGORIES.includes(c.category) && !EATS_TOO.test(title))
    return NO(`a place to eat, not ${title}`);
  const tags = tagsOf(c);
  const cat = CATEGORY_TAG[c.category];
  if (proof) {
    const named = !!proof.name?.test(c.name.toLowerCase());
    const strict = c.provider === 'overture' || (proof.ownToo && c.provider !== 'google_places');
    if (strict && proof.nameOnly && (!named || proof.never?.test(c.name.toLowerCase())))
      return NO(`not listed as ${title}`);
    if (proof.types.some((t) => tags.includes(t) || t === cat))
      return { ok: true, status: c.prov.status, how: `listed as ${title}` };
    // Google knows its kinds; a hotel or a club named after a beach is still not one.
    if (named && !proof.never?.test(c.name.toLowerCase()))
      return { ok: true, status: 'estimated', how: 'its name says so' };
    if (c.foundFor && c.provider === 'catalogue')
      return { ok: true, status: 'verified', how: `Hangoutz lists it for ${title}` };
    return NO(`not listed as ${title}`);
  }
  return matchPhrase(c, title, slot.also);
}

const NOT_A_HANGOUT =
  /^(bank|atm|car repair|car dealer|gas station|doctor|dentist|hospital|lawyer|real estate agency|insurance agency|lodging|hotel|school|storage|plumber|electrician|funeral home|police|corporate office|parking)$/;

/** Words that fit too many venues to link one to a request: "trampoline park" is not any park. */
export const LOOSE_WORD =
  /^(park|place|shop|store|centre|center|class|club|indoor|outdoor|activity|singapore|watching|with|from|some|good|nice|arena|venue|experience|session)s?$/;

/**
 * A search engine always answers, even for "whale watching in Bishan". So its word counts only when
 * the venue's own name or type has something to do with the request. A place to eat may serve a
 * dish its name does not mention, unless we know what kind of shop sells it.
 */
export const KNOWN_FOOD =
  /\b(laksa|rice|noodles?|mee|bee hoon|kway|teh|satay|prata|b(?:ri|ir)yani|nasi|penyet|mian|mala|ramen|sushi|sashimi|udon|soba|donburi|don|katsu|curry|yakiniku|yakitori|teppanyaki|tonkatsu|shabu|sukiyaki|omakase|izakaya|pho|banh mi|tacos?|burritos?|burgers?|pizza|pasta|steaks?|ribs|dim sum|hot ?pot|steamboat|mookata|zi ?char|bao|dumplings?|gyoza|wonton|chicken|duck|pork|beef|lamb|fish|crab|prawns?|lobster|oysters?|seafood|bbq|barbecue|grill|porridge|congee|rojak|popiah|carrot cake|yong tau foo|tau huay|soya|bubble tea|boba|milk tea|tea|coffee|kopi|kaya|toast|ice cream|gelato|froyo|yogurt|waffles?|bingsu|chendol|cendol|kachang|croissants?|cakes?|pastr(?:y|ies)|tarts?|bakery|bread|bagels?|sandwich(?:es)?|salads?|soup|pancakes?|brunch|donuts?|doughnuts?|cookies|chocolate|matcha|acai|smoothies?|juice|dessert|snacks?|thosai|dosa|naan|kebabs?|shawarma|fries|eggs?|tapas|wings)\b/;

function linked(c: Candidate, phrase: string): boolean {
  const own = [c.name.toLowerCase(), ...tagsOf(c).map((t) => t.replace(/_/g, ' '))].join(' ');
  const proof = proofFor(phrase);
  if (proof)
    return (
      proof.types.some((t) => tagsOf(c).includes(t)) || !!proof.name?.test(c.name.toLowerCase())
    );
  // A food we know: any eating place the search returned for it is worth a check. A word nobody can
  // vouch for ("ethiopian", "michelin star", "surfing") needs the venue's own name or type, because
  // the search always returns something.
  if (MEAL_CATEGORIES.includes(c.category) && KNOWN_FOOD.test(phrase.toLowerCase())) return true;
  const theirs = own.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4);
  return phrase
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4 && !LOOSE_WORD.test(w))
    .some((w) => theirs.some((t) => t.startsWith(w) || w.startsWith(t)));
}

/** A dish, shop type or named venue in the person's own words. */
function matchPhrase(c: Candidate, phrase: string, also: readonly string[] = []): Match {
  if (phraseIn(phrase, c.name)) return { ok: true, status: c.prov.status, how: 'its name says so' };
  const tags = tagsOf(c).map((t) => t.replace(/_/g, ' '));
  if (
    tags.some(
      (t) => phraseIn(phrase, t) || (t.length > 3 && !LOOSE_WORD.test(t) && phraseIn(t, phrase)),
    )
  )
    return { ok: true, status: c.prov.status, how: `tagged ${phrase}` };
  // "KOI Thé" is bubble tea without saying so.
  if (KNOWN_FOOD.test(phrase.toLowerCase()) && proofFor(phrase)?.name?.test(c.name.toLowerCase()))
    return { ok: true, status: c.prov.status, how: 'known for it' };
  // "VR arena": the telling word is VR; "arena" fits a stadium too.
  const core = words(phrase).filter((w) => !LOOSE_WORD.test(w) && !FILLER.has(w));
  if (core.length && core.length < words(phrase).length && phraseIn(core.join(' '), c.name))
    return { ok: true, status: 'estimated', how: `its name says ${core.join(' ')}` };
  // Another name for the same kind of place, in the venue's own name or type ("virtual reality").
  const other = also.find(
    (a) => phraseIn(a, c.name) || tags.some((t) => phraseIn(a, t) && !LOOSE_WORD.test(t)),
  );
  if (other) return { ok: true, status: 'estimated', how: `its name or type says ${other}` };
  // The search engine's word counts only when the kind of venue makes sense for it.
  const sells =
    !/\b(shop|store|market)s?\b/.test(phrase) || tags.some((t) => /shop|store|market|mall/.test(t));
  if (
    c.foundFor?.toLowerCase() === phrase.toLowerCase() &&
    sells &&
    !tags.some((t) => NOT_A_HANGOUT.test(t)) &&
    linked(c, phrase)
  )
    return {
      ok: true,
      status: 'estimated',
      how: `the search returned it for "${phrase}"; worth a quick check`,
    };
  return NO(`nothing links it to "${phrase}"`);
}

const DIET: Record<string, { tags: RegExp; name: RegExp }> = {
  halal: { tags: /halal/, name: /halal|muslim|\bmalay\b|padang|penyet/ },
  vegetarian: { tags: /vegetarian|vegan/, name: /vegetarian|vegan|plant-?based/ },
  vegan: { tags: /vegan/, name: /vegan|plant-?based/ },
};
const MEAT =
  /\b(steaks?|steakhouse|beef|pork|chicken|duck|mutton|lamb|ribs|bbq|barbe[cq]ue|yakiniku|yakitori|seafood|fish|crab|prawns?|bak kut teh|char siew|satay|tonkotsu|burgers?)\b/i;
const NOT_FOR: Record<string, RegExp> = {
  halal:
    /\b(pork|pig|tonkotsu|tonkatsu|bak ?kut ?teh|bkt|char ?si(?:ew|u)|siu ?yuk|sio ?bak|bak ?kwa|lard|bacon|ham|lechon)\b|猪|豬|叉烧|叉燒|肉骨茶|豚/i,
  vegetarian: MEAT,
  vegan: MEAT,
};
/** Its own name says it cannot meet the need, and nothing in it says that it does. */
export const rulesOut = (c: Pick<Candidate, 'name'>, need: string): boolean =>
  !!NOT_FOR[need]?.test(c.name) && !DIET[need]?.tags.test(c.name.toLowerCase());

/** Dietary needs are hard: only what it is listed as, or its own name, which the card says to confirm. */
export function matchDiet(c: Candidate, need: string): Match {
  const d = DIET[need];
  if (!d) return NO(`${need} not known`);
  if (rulesOut(c, need)) return NO(`its name says it is not ${need}`);
  if (c.cuisine.some((x) => d.tags.test(x)) || tagsOf(c).some((t) => d.tags.test(t)))
    return { ok: true, status: c.prov.status, how: `listed as ${need}` };
  // That a search for "halal ramen" brought it back proves nothing: Google answers with any ramen.
  if (d.name.test(c.name.toLowerCase()))
    return { ok: true, status: 'estimated', how: `looks ${need}; confirm with the place` };
  // A hawker centre has many stalls; whether one is halal is worth checking, so it is not proof.
  return NO(`not known to be ${need}`);
}

/**
 * Cinemas that have shut, though old listings linger: Cathay Cineplexes (1 September 2025), The
 * Projector (August 2025), Filmgarde and Carnival, and two Golden Village halls: Tiong Bahru (29
 * March 2026) and Plaza Singapura (16 August 2026). Checked 2026-12-23.
 */
export function closedCinema(name: string, address: string | null): boolean {
  // The Omni-Theatre shows science films, not what is in cinemas.
  if (/cathay|the projector|filmgarde|carnival|omni.?theat/i.test(name)) return true;
  // A room rented to watch your own film shows no films of its own.
  if (
    /cozy ?place|private (cinema|theat|screen|movie)|movie (cafe|room|bar)|home (cinema|theat)/i.test(
      name,
    )
  )
    return true;
  return (
    /golden village|\bgv\b/i.test(name) &&
    /tiong bahru|plaza singapura|302 tiong|68 orchard|168732|238839/i.test(
      `${name} ${address ?? ''}`,
    )
  );
}

const MEAL_CATEGORIES = ['restaurant', 'food_court', 'cafe'];

const plainName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** What a map understands, when the everyday word means something else to it ("pool"). */
export const MAP_WORDS: Record<string, string> = {
  pool_tables: 'billiards snooker pool hall',
  karaoke: 'family karaoke KTV',
  transit: 'hop on hop off sightseeing bus',
  boats: 'river cruise boat ride',
};
/** A stop whose words are a whole activity ("bouldering") is answered by that activity's lanes. */
export function withActivity<S extends Slot>(slot: S): S {
  if (slot.kind !== 'activity' || slot.venue || slot.activity) return slot;
  const said = slot.query ?? slot.title ?? '';
  // "Play badminton" is badminton: only a verb was in the way. A real guess waits until the exact
  // words have been searched for (retrieve.ts).
  if (soughtOf(slot)?.feeling) return slot;
  const heard = heardAs(said);
  const known =
    activityOf(said) ??
    activityOf(slot.title ?? '') ??
    (heard?.sure ? { activity: heard.activity, where: null } : null);
  if (!known || known.where) return slot;
  const { key } = known.activity;
  return { ...slot, activity: key, ...(MAP_WORDS[key] ? { search: MAP_WORDS[key] } : {}) };
}

/** Which part of the activity a venue answers, by its own type or name, or as one of our picks. */
export function laneOf(c: Candidate, slot: Slot): LaneMatch | null {
  const a = slot.activity ? ACTIVITY_BY_KEY.get(slot.activity) : null;
  if (!a || c.event) return null;
  const openData = c.provider !== 'catalogue';
  const card: LaneCard = {
    kind: 'place',
    name: c.name,
    kinds: c.tags ?? [],
    openData,
    placeKind: openData ? null : (c.tags?.find((t) => PLACE_KIND_BY_KEY.has(t)) ?? null),
    niche: nicheOf({ name: c.name, kinds: c.tags ?? [], category: c.category }),
  };
  const m = laneFor(a, card);
  // A plan holds the thing asked for, never something close to it.
  const sharp = sharpOf(slot.query ?? slot.title ?? '');
  return m && !m.also && (!sharp || isSharp(card, m.why, sharp)) ? m : null;
}

/** The activity's neighbours: "crafts" for pottery. Null for the thing itself. */
export function similarLane(c: Candidate, slot: Slot, dish = false): string | null {
  const a = slot.activity ? ACTIVITY_BY_KEY.get(slot.activity) : null;
  if (!a || c.event || (!dish && laneOf(c, slot))) return null;
  const kinds = c.tags ?? [];
  const m = laneFor(a, { kind: 'place', name: c.name, kinds, openData: true, placeKind: null, niche: nicheOf({ name: c.name, kinds, category: c.category }) }); // prettier-ignore
  return m ? m.label.toLowerCase() : null;
}

const HAWKER =
  /food cent|hawker|market|food ?court|koufu|kopitiam|food republic|foodfare|food junction|food village|food opera|food dynasty/i;
const STALL = / [-–] .*food|stall\b|dumpling|hawker chan|killiney|cooked food$/i;
/** 2: exactly what was asked for, with a record nobody has a reason to doubt. 1: the thing itself (ADR-097). */
export function gradeFor(c: Candidate, slot: Slot, dietary: readonly string[] = []): 0 | 1 | 2 {
  if (c.similar) return 0;
  const lean = leans(c, slot);
  if (lean === false) return 0;
  const own = `${c.name} ${(c.tags ?? []).join(' ')}`;
  // Museums before commercial galleries, and bookshops before comic shops.
  if (slot.activity === 'museums' && isOwn(c) && !/museum/i.test(own) && !provenAs('museums', c.name, c.tags)) return 0; // prettier-ignore
  if (soughtOf(slot)?.label === 'Bookshops' && /comic|manga/i.test(c.name)) return 0;
  // Both halves of "rooftop bar" count as much as a place the describing words ask for.
  if ((lean || isTwofold(slot)) && isOwn(c)) {
    const m = matchWhat(c, slot, dietary);
    return !m.ok ? 0 : c.provider !== 'overture' || c.solid ? 2 : 1;
  }
  if (c.event || c.provider === 'google_places' || c.provider === 'fixture') return 2;
  if (!mayLead(c.name, c.tags ?? [])) return 0;
  const fit = soughtFit(c, slot);
  if (fit !== null) {
    const m = fit >= SURE ? matchWhat(c, slot, dietary) : null;
    // A library for "cafe to study" will do, after the cafes.
    return !m?.ok
      ? 0
      : fit < 0.9
        ? 1
        : c.provider !== 'overture' || (c.solid && m.status === 'verified')
          ? 2
          : 1;
  }
  const lane = slot.activity ? laneOf(c, slot) : null;
  if (slot.cuisine?.includes('hawker') && (!HAWKER.test(c.name) || STALL.test(c.name))) return 0;
  // The parser keeps brunch as an early lunch.
  const meal =
    slot.mealType === 'lunch' && slot.mealModifier === 'early' ? 'brunch' : slot.mealType;
  const said = slot.dish ?? slot.query ?? slot.title ?? (slot.cuisine?.length ? '' : meal) ?? '';
  const plain = saysPlainly(said, c.name, c.tags);
  if (plain === false) return 0;
  // Only next to the thing in our own table, but its name or kind says just what was typed.
  const beside = !!slot.activity && (!lane?.fair || lane.also);
  if (beside && !plain) return 0;
  const m = matchWhat(c, slot, dietary);
  if (!m.ok) return 0;
  const sure = c.provider !== 'overture' || (c.solid && m.status === 'verified');
  return sure && !beside && (lane?.strong ?? true) ? 2 : 1;
}

export function matchWhat(c: Candidate, slot: Slot, dietary: readonly string[] = []): Match {
  if (c.similar) return { ok: true, status: 'estimated', how: `similar: ${c.similar}` };
  if (c.event)
    return slot.kind === 'activity' &&
      eventMatches({ title: c.name, category: c.tags?.[0] ?? '' }, slot)
      ? { ok: true, status: 'verified', how: 'an event listed in Hangoutz for that day' }
      : NO('another event');
  if (needsEvent(slot)) return NO('a place, not an event with a date');
  if (slot.venue) {
    // "Cycling at East Coast Park" is not the McDonald's in it.
    if (
      slot.kind === 'activity' &&
      MEAL_CATEGORIES.includes(c.category) &&
      plainName(c.name) !== plainName(slot.venue)
    )
      return NO('a place to eat there');
    return phraseIn(slot.venue, c.name) || phraseIn(c.name, slot.venue)
      ? { ok: true, status: c.prov.status, how: 'the place you named' }
      : NO(`not ${slot.venue}`);
  }
  // A thing or a feeling our tables know: its own proof decides, never the activity it is close to.
  const fit = soughtFit(c, slot);
  const thing: Match | null =
    fit === null
      ? null
      : fit >= SURE
        ? { ok: true, status: c.prov.status, how: 'its name or type says so' }
        : NO(`not known for ${slot.dish ?? slot.query ?? slot.title ?? slot.activity}`);
  const half = halfOnly(c, slot);
  if (half !== null) return NO(`only half of it: ${half || 'neither'}`);
  if (isOwn(c) && isTwofold(slot))
    return dietOf(c, slot, dietary, { ok: true, status: c.prov.status, how: 'it is both' });
  if (thing && slot.kind === 'activity') return dietOf(c, slot, dietary, thing);
  if (slot.activity && !thing) {
    const m = laneOf(c, slot);
    if (m)
      return dietOf(c, slot, dietary, { ok: true, status: c.prov.status, how: m.label.toLowerCase() }); // prettier-ignore
    // Google's own kinds go further than our table; our lists and open data must prove it.
    if (c.provider !== 'google_places' && c.provider !== 'fixture')
      return NO(`not for ${slot.title ?? slot.activity}`);
  }
  if (slot.kind === 'movie')
    return c.category === 'cinema' && !closedCinema(c.name, c.address)
      ? { ok: true, status: c.prov.status, how: 'a cinema' }
      : NO('not a cinema');
  if (slot.kind === 'meal') {
    const sweet = slot.mealType === 'dessert' || slot.mealType === 'snack';
    if (
      !MEAL_CATEGORIES.includes(c.category) &&
      !(
        sweet &&
        tagsOf(c).some((t) =>
          /dessert|ice_cream|bakery|bubble|tea_|donut|chocolate|confectionery|candy|juice|pastry|cake|acai|frozen_yogurt/.test(
            t,
          ),
        )
      )
    )
      return NO('not a place to eat');
    const diets = (slot.dietWaived ? [] : dietary).map((d) => matchDiet(c, d));
    const bad = diets.find((d) => !d.ok);
    if (bad) return bad;
    const m = slot.softWhat
      ? ({ ok: true, status: 'verified', how: '' } as Match)
      : (thing ??
        (slot.dish
          ? matchDish(c, slot.dish, slot.also)
          : slot.cuisine?.length
            ? matchCuisine(c, slot.cuisine)
            : matchMealType(c, slot)));
    const weak = [m, ...diets].find((x) => x.ok && x.status !== 'verified');
    return m.ok && weak ? weak : m;
  }
  if (slot.kind === 'activity') return dietOf(c, slot, dietary, matchActivity(c, slot));
  return { ok: true, status: 'verified', how: '' };
}

const SWEET_SHOP =
  /^(tea_|bubble_tea|dessert|ice_cream|gelato|frozen_yogurt|candy|chocolate|confectionery|donut|juice|cake|patisserie|bakery|beverage)/;
const SERVES_MEALS =
  /(?<!^dessert_)restaurant$|^(cafe|coffee_shop|diner|bistro|food_court|hawker|eatery|gastropub|food_stand)/;
const FOOD_LANES = /^(brunch|hawker|supper|eating_out|desserts|bubble_tea|bakeries)$/;

const CHEAP =
  /food cent|hawker|market (and|&) food|food ?(court|hub|republic|junction|village|loft)|koufu|kopitiam|foodfare|kimly|coffee ?shop|eating house|\bstall\b|cooked food/i;
/** Is it the sort of place the describing words ask for? It only ever decides what comes first. */
export function leans(c: Candidate, slot: Slot): boolean | null {
  const on = (slot.lean ?? []).filter((l) => l !== 'quiet');
  if (slot.kind !== 'meal' || slot.venue || !on.length) return null;
  const kinds = moodKinds(c.name, c.tags);
  return on.some((l) =>
    l === 'cheap'
      ? c.category === 'food_court' || CHEAP.test(c.name) || !!c.tags?.includes('food_stand')
      : l === 'late'
        ? kinds.includes('supper') || kinds.includes('latefun')
        : kinds.includes('dinners') || !!c.tags?.includes('fine_dining_restaurant'),
  );
}

/** "Nap cafe", "rooftop bar": the two halves of it, when both say something. */
function halvesOf(slot: Slot): { which: string; head: 'cafe' | 'bar' } | null {
  if (slot.kind !== 'activity' || slot.venue) return null;
  const m = /^(.+?) (cafe|bar)s?$/.exec((slot.query ?? slot.title ?? '').toLowerCase().replace(/é/g, 'e')); // prettier-ignore
  if (!m || words(m[1]!).length > 2) return null;
  const head = m[2] as 'cafe' | 'bar';
  // "Cat cafe" and "board game cafe" are things of their own, with their own proof.
  if (slot.activity && !/^(cafes|coffee)$/.test(slot.activity) && !soughtOf(slot)) return null;
  return soughtOf(slot) || heardAs(m[1]!) ? { which: m[1]!, head } : null;
}
/** What one of our places is when it is only half of it: "cafe" for a nap cafe, and nothing when neither. */
export function halfOnly(c: Candidate, slot: Slot): string | null {
  const h = isOwn(c) ? halvesOf(slot) : null;
  if (!h) return null;
  const own = `${c.name} ${(c.tags ?? []).join(' ').replace(/_/g, ' ')}`.toLowerCase();
  const head = h.head === 'bar' ? /\b(bar|pub|lounge|brewery|cocktails?)\b/.test(own) : /caf[eé]|coffee/.test(own); // prettier-ignore
  const which = phraseIn(h.which, own) || (soughtFit(c, slot) ?? 0) >= SURE;
  if (!head && !which) return '';
  return head && which ? null : head ? h.head : `${h.which}, not a ${h.head}`;
}
export const isTwofold = (slot: Slot): boolean => !!halvesOf(slot);

/** A dietary need holds for anything eaten, though the words were read as an activity. */
function dietOf(c: Candidate, slot: Slot, dietary: readonly string[], m: Match): Match {
  if (!m.ok || !isEaten(slot) || slot.dietWaived) return m;
  const diets = dietary.map((d) => matchDiet(c, d));
  return diets.find((d) => !d.ok) ?? [m, ...diets].find((d) => d.status !== 'verified') ?? m;
}
export function isEaten(slot: Slot): boolean {
  return (
    slot.kind === 'meal' ||
    FOOD_LANES.test(slot.activity ?? '') ||
    KNOWN_FOOD.test((slot.query ?? slot.title ?? '').toLowerCase()) ||
    !!soughtOf(slot)?.like.some((k) => FOOD_LANES.test(k) && !soughtOf(slot)!.feeling)
  );
}

/** "Dessert" is a cafe, a dessert shop or a hawker centre, not any restaurant. */
function matchMealType(c: Candidate, slot: Slot): Match {
  if (slot.mealType !== 'dessert' && slot.mealType !== 'snack') {
    const proper = /^(lunch|dinner)$/.test(slot.mealType ?? '') && slot.mealModifier !== 'early';
    return proper && tagsOf(c).some((t) => SWEET_SHOP.test(t)) && !tagsOf(c).some((t) => SERVES_MEALS.test(t)) // prettier-ignore
      ? NO(`no place for ${slot.mealType}`)
      : { ok: true, status: 'verified', how: '' };
  }
  const sweet = ACTIVITY_PROOF.find((p) => p.title.test('dessert'))!;
  if (
    c.category === 'cafe' ||
    c.category === 'food_court' ||
    tagsOf(c).some((t) => sweet.types.includes(t))
  )
    return { ok: true, status: c.prov.status, how: `a place for ${slot.mealType}` };
  if (sweet.name!.test(c.name.toLowerCase()))
    return { ok: true, status: 'estimated', how: 'its name says so' };
  return NO(`not a ${slot.mealType} place`);
}

export function matchDish(c: Candidate, dish: string, also?: readonly string[]): Match {
  const m = matchPhrase(c, dish, also);
  if (
    /^korean bbq$/.test(dish) &&
    c.cuisine.includes('korean') &&
    /bbq|barbe[cq]ue|grill|charcoal|gogi|samgyup|galbi|\bmeat/i.test(c.name)
  )
    return { ok: true, status: 'estimated', how: 'a Korean place whose name says barbecue' };
  return m.ok ? m : NO(`not known to serve ${dish}`);
}

const PLAIN_QUALIFIER =
  /^(traditional|authentic|real|proper|good|nice|best|cheap|fun|new|big|small|famous|popular|local|session|class|game|games|playing|play|watch|visit|trip|time|place|spot|somewhere|something|dinner|lunch|breakfast|brunch|supper|snack|food|meal)s?$/;
/**
 * Words of the request that say WHICH kind and that nothing about the venue confirms: "balinese" for
 * a spa that is not called Balinese. The venue still counts; the card says what is not confirmed.
 */
export function qualifiersMissing(c: Candidate, slot: Slot): string[] {
  if (slot.kind !== 'activity' || slot.venue || (soughtFit(c, slot) ?? 0) >= SURE) return [];
  const title = (slot.query ?? slot.title ?? '').toLowerCase();
  const proof = proofFor(title);
  if (!proof) return [];
  const own = `${c.name} ${tagsOf(c).join(' ').replace(/_/g, ' ')}`;
  return words(title).filter(
    (w) =>
      w.length > 3 &&
      !FILLER.has(w) &&
      !PLAIN_QUALIFIER.test(w) &&
      !LOOSE_WORD.test(w) &&
      !proof.title.test(w) &&
      !proof.name?.test(w) &&
      !phraseIn(w, own) &&
      // "bali" for "balinese", "thai" for "thailand".
      !words(own).some((o) => o.length >= 4 && (w.startsWith(o) || o.startsWith(w))),
  );
}
