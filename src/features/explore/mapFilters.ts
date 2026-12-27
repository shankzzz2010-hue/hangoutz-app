import { aiPlanner, meets, MRT_STATIONS, nearestStation, type NeedKey } from '@kaki/shared';

import { placeArea } from '@/features/map/areas';

import type { ExploreJudged } from './find';
import OPEN_KINDS from './openKinds.json';

/**
 * The map's own filters (ADR-083). In one group any of the choices will do; the groups all have to
 * hold. Each one is answered from what we hold about a place, and a place nobody has recorded
 * something about is left out of that filter rather than guessed at.
 */
type Kind = { key: string; label: string; own?: RegExp; open?: RegExp; name?: RegExp };
const k = (key: string, label: string, own?: RegExp, open?: RegExp, name?: RegExp): Kind => ({ key, label, ...(own ? { own } : {}), ...(open ? { open } : {}), ...(name ? { name } : {}) }); // prettier-ignore

export const KINDS: readonly { title: string; list: readonly Kind[] }[] = [
  {
    title: 'Food and drink',
    list: [
      k('cafe', 'Cafes', /^cafe$/, /^(cafe|coffee_shop|coffee_roastery|tea_room|hong_kong_style_cafe)$/),
      k('hawker', 'Hawker centres', /^hawker$/, /^food_court$/, /\b(hawker|food centre|kopitiam)\b/i),
      k('restaurant', 'Restaurants', /^restaurant$/, /restaurant$/),
      k('fast', 'Fast food', undefined, /^(fast_food_restaurant|burger_restaurant|sandwich_shop)$/),
      k('bakery', 'Bakeries', undefined, /^(bakery|donut_shop|bagel_shop|macaron_shop)$/, /\bbaker(y|s)\b/i),
      k('dessert', 'Desserts & ice cream', /^dessert$/, /^(dessert_shop|ice_cream_shop|gelato_shop|candy_store|chocolatier|cupcake_shop|frozen_yogurt_shop|indian_sweets_shop|japanese_confectionery_shop)$/),
      k('bubble', 'Bubble tea & juice', undefined, /^(bubble_tea_shop|smoothie_juice_bar)$/),
      k('buffet', 'Buffets', undefined, /^buffet_restaurant$/, /\bbuffet\b/i),
      k('brunch', 'Breakfast & brunch', undefined, /^breakfast_and_brunch_restaurant$/, /\bbrunch\b/i),
    ],
  },
  {
    title: 'Cuisine',
    list: [
      k('korean', 'Korean', undefined, /^korean/),
      k('japanese', 'Japanese', undefined, /^(japanese|sushi|ramen|izakaya)/),
      k('chinese', 'Chinese', undefined, /^(chinese|dim_sum|taiwanese)/),
      k('local', 'Singaporean', undefined, /^singaporean/),
      k('malay', 'Malay & Indonesian', undefined, /^(malaysian|indonesian)/),
      k('indian', 'Indian', undefined, /^(indian|south_asian)/),
      k('thai', 'Thai', undefined, /^thai/),
      k('vietnamese', 'Vietnamese', undefined, /^vietnamese/),
      k('filipino', 'Filipino', undefined, /^filipino/),
      k('italian', 'Italian & pizza', undefined, /^(italian|pizza)/),
      k('western', 'Western', undefined, /^(american|north_american|steakhouse|burger|bar_and_grill|european|western_european)/),
      k('french', 'French & Spanish', undefined, /^(french|spanish|iberian|tapas)/),
      k('mexican', 'Mexican', undefined, /^(mexican|latin_american|texmex)/),
      k('mideast', 'Middle Eastern & Turkish', undefined, /^(middle_eastern|turkish|lebanese|arabian|persian|doner)/),
      k('seafood', 'Seafood', undefined, /^seafood/),
      k('vegetarian', 'Vegetarian', undefined, /^(vegetarian|vegan)/, /\bveg(etarian|an)\b/i),
      k('halal', 'Halal', undefined, /^halal/, /\bhalal\b/i),
    ],
  },
  {
    title: 'Things to do',
    list: [
      k('arcade', 'Arcades & bowling', /^arcade$/, /^(arcade|bowling_alley|gaming_venue|pool_billiards|laser_tag)$/),
      k('escape', 'Escape rooms & VR', /^(escape_room|vr)$/, /^escape_room$/, /\b(escape|vr)\b/i),
      k('karaoke', 'Karaoke', undefined, /^karaoke/, /\b(karaoke|ktv)\b/i),
      k('cinema', 'Cinemas', /^cinema$/, /^movie_theater$/),
      k('workshop', 'Workshops & craft', /^workshop$/, /^(arts_and_crafts_space|art_school|cooking_school)$/),
      k('attraction', 'Big attractions', /^attraction$/, /^(amusement|animal_attraction|zoo|aquarium|water_park|observatory|science_attraction)/),
      k('kids', 'Kids’ play', /^(kids_play|playground)$/, /^(playground|indoor_playcenter)$/),
      k('stage', 'Theatre & live music', undefined, /^(theatre_venue|performing_arts_venue|music_venue|comedy_club|jazz_and_blues_venue|auditorium)$/),
      k('spa', 'Spas', undefined, /^(spa|day_spa)$/, /\bspa\b/i),
    ],
  },
  {
    title: 'Sport',
    list: [
      k('gym', 'Gyms', /^gym$/, /^(gym|fitness_studio|boot_camp|cycling_class)$/),
      k('pool', 'Swimming', /^pool$/, /^swimming_pool$/, /\bswim/i),
      k('climb', 'Climbing', /^climbing$/, /^rock_climbing_spot$/),
      k('courts', 'Courts & halls', /^(court|stadium)$/, /(_court|stadium|stadium_arena|sport_field|soccer_field|hockey_field)$/),
      k('yoga', 'Yoga & Pilates', undefined, /^(yoga_studio|pilates_studio)$/),
      k('dance', 'Dance', undefined, /^dance_studio$/),
      k('fight', 'Boxing & martial arts', undefined, /^(martial_arts_club|boxing_class|boxing_gym|muay_thai_club|tai_chi_studio|fencing_club)$/),
      k('corner', 'Fitness corners', /^fitness$/),
      k('water_sports', 'Water sports', /^water_sports$/, /^(water_sport|canoe_and_kayak_hire_service|paddleboarding_center|scuba|diving|surfing|marina)/, /\b(kayak|sail|wakeboard|surf|dive|diving)/i),
      k('golf', 'Golf', /^golf$/, /^(golf_course|driving_range|miniature_golf_course)$/),
    ],
  },
  {
    title: 'Outdoors and culture',
    list: [
      k('park', 'Parks', /^(park|therapeutic|allotment)$/, /^park$/),
      k('garden', 'Gardens', /^(garden|therapeutic|allotment)$/, /^(garden|botanical_garden)$/),
      k('trail', 'Nature & trails', /^reserve$/, /^(nature_reserve|hiking_trail|recreational_trail_or_path|wildlife_sanctuary)$/),
      k('coast', 'Beaches & islands', /^coast$/, /^beach$/),
      k('museum', 'Museums', /^museum$/, /museum$/),
      k('gallery', 'Galleries', undefined, /^art_gallery$/, /\bgaller(y|ies)\b/i),
      k('historic', 'Historic sites', /^historic$/, /^(monument|memorial_site|historic_site)$/),
      k('landmark', 'Landmarks & streets', /^landmark$/, /^cultural_center$/),
      k('worship', 'Places of worship', /^worship$/, /place_of_worship$/),
    ],
  },
  {
    title: 'Study and shop',
    list: [
      k('library', 'Libraries', /^library$/, /^library$/),
      k('study', 'Study spots', /^study$/),
      k('space', 'Free public spaces', /^community_space$/),
      k('mall', 'Malls & markets', /^mall$/, /^(shopping_mall|department_store|market|night_market|farmers_market)$/),
      k('books', 'Books & hobbies', undefined, /^(bookstore|hobby_shop|toy_store|toys_and_games_store|comic_books_store|arts_crafts_and_hobby_store|musical_instrument|music_and_dvd_store|video_game_store)/),
      k('clothes', 'Clothes & thrift', undefined, /(clothing_store|fashion|second_hand_store|shoe_store|sportswear)/),
      k('gifts', 'Gifts & flowers', undefined, /^(gift_shop|florist|flowers_and_gifts_store|souvenir_store|cards_and_stationery_store)$/),
    ],
  },
]; // prettier-ignore
const KIND_BY_KEY = new Map(KINDS.flatMap((g) => g.list.map((x) => [x.key, x] as const)));

export const REGIONS = [
  { value: 'central', label: 'Central' },
  { value: 'north', label: 'North' },
  { value: 'north-east', label: 'North-east' },
  { value: 'east', label: 'East' },
  { value: 'west', label: 'West' },
] as const;
export const WALKS = [
  { value: '5', label: 'Within 5 min' },
  { value: '10', label: 'Within 10 min' },
  { value: '15', label: 'Within 15 min' },
] as const;
export const DISTANCES = [
  { value: '1', label: 'Within 1 km' },
  { value: '3', label: 'Within 3 km' },
  { value: '5', label: 'Within 5 km' },
  { value: '10', label: 'Within 10 km' },
] as const;
/** What is mapped close by (NParks and OpenStreetMap points), or on the record. */
export const FACILITY_KEYS = ['toilet', 'shower', 'water', 'shelter', 'parking', 'playground', 'bbq', 'track', 'fitness', 'court', 'bikes', 'dogs'] as const satisfies readonly NeedKey[]; // prettier-ignore
export const WHENS = [
  { value: 'today', label: 'On today' },
  { value: 'weekend', label: 'This weekend' },
  { value: 'week', label: 'In the next 7 days' },
  { value: 'month', label: 'In the next 30 days' },
] as const;
export const EXTRAS = [
  { value: 'friends', label: 'Friends like it' },
  { value: 'hearted', label: 'I like it' },
  { value: 'gem', label: 'Worth finding' },
  { value: 'photo', label: 'Has a photo' },
  { value: 'website', label: 'Has a website' },
  { value: 'free', label: 'Free' },
  { value: 'indoors', label: 'Indoors' },
  { value: 'outdoors', label: 'Outdoors' },
] as const;

export type MapFilters = {
  kinds: string[];
  regions: string[];
  towns: string[];
  walk: string | null;
  within: string | null;
  facilities: NeedKey[];
  when: string | null;
  extras: string[];
};
export const NO_FILTERS: MapFilters = {
  kinds: [],
  regions: [],
  towns: [],
  walk: null,
  within: null,
  facilities: [],
  when: null,
  extras: [],
};
export const countOf = (f: MapFilters) =>
  f.kinds.length + f.regions.length + f.towns.length + f.facilities.length + f.extras.length + Number(!!f.walk) + Number(!!f.within) + Number(!!f.when); // prettier-ignore

/** What the open data calls them: the names to ask the database for. */
export const openNames = (keys: readonly string[]) =>
  keys
    .flatMap((k) => {
      const open = KIND_BY_KEY.get(k)?.open;
      return open ? OPEN_KINDS.filter((x) => open.test(x)) : [];
    })
    .filter((x, i, all) => all.indexOf(x) === i);

type Card = ExploreJudged['card'];
export function isKind(c: Card, key: string): boolean {
  const want = KIND_BY_KEY.get(key);
  if (!want || c.kind !== 'place') return false;
  return (
    (!!c.placeKind && !!want.own?.test(c.placeKind)) ||
    (!!want.open && !!c.kinds?.some((x) => want.open!.test(x))) ||
    !!want.name?.test(c.name)
  );
}

const areas = new Map<string, ReturnType<typeof placeArea>>();
const areaOf = (c: Card) => {
  if (!areas.has(c.key)) areas.set(c.key, placeArea(c.lat!, c.lng!));
  return areas.get(c.key) ?? null;
};
/** An event is on in the days asked for. One with no date yet never is. */
function isOn(c: Card, when: string, today: string): boolean {
  if (!c.startsOn) return false;
  const dow = aiPlanner.weekday(today);
  const [from, to] =
    when === 'today'
      ? [today, today]
      : when === 'weekend'
        ? // On a Sunday the weekend is today.
          [dow === 0 ? today : aiPlanner.addDays(today, 6 - dow), aiPlanner.addDays(today, dow === 0 ? 0 : 7 - dow)] // prettier-ignore
        : [today, aiPlanner.addDays(today, when === 'week' ? 6 : 29)];
  return c.startsOn <= to! && (c.endsOn ?? c.startsOn) >= from!;
}

export function passes(
  j: ExploreJudged,
  f: MapFilters,
  you: {
    today: string;
    near: { lat: number; lng: number } | null;
    friends: ReadonlyMap<string, unknown>;
    hearts: ReadonlySet<string>;
  },
): boolean {
  const c = j.card;
  if (c.lat == null || c.lng == null) return false;
  if (f.when && !isOn(c, f.when, you.today)) return false;
  if (f.kinds.length && !f.kinds.some((x) => isKind(c, x))) return false;
  if (f.regions.length || f.towns.length) {
    const a = areaOf(c);
    if (!a || !(f.regions.includes(a.region) || f.towns.includes(a.area))) return false;
  }
  const at = { lat: c.lat, lng: c.lng };
  if (f.within && (!you.near || aiPlanner.distanceKm(you.near, at) > Number(f.within)))
    return false;
  if (f.walk) {
    const s = nearestStation(at, MRT_STATIONS);
    if (!s || (s.metres * 1.3) / 80 > Number(f.walk)) return false;
  }
  const place = c.item.kind === 'place' ? c.item.place : null;
  const known = {
    ...at,
    name: c.name,
    category: place?.category === 'outdoor' ? 'park' : (place?.category ?? 'activity'),
    tags: c.kinds ?? [],
    indoor: place && !c.openData ? place.indoor : null,
  };
  if (f.facilities.length) {
    // Every one of them, unlike the kinds: a run needs the shower and the water.
    if (!meets(known, f.facilities).every((m) => m.state === 'yes' || m.state === 'near'))
      return false;
  }
  const inside = () => meets(known, ['indoor'])[0]!.state;
  return f.extras.every((x) => {
    if (x === 'friends') return you.friends.has(c.key);
    if (x === 'hearted') return !!place && you.hearts.has(place.id);
    if (x === 'gem') return j.tier === 0;
    if (x === 'photo') return c.photo === 2;
    if (x === 'website') return !!c.link;
    if (x === 'free') return c.costBand === 'free';
    if (x === 'indoors') return inside() === 'yes';
    return inside() === 'no';
  });
}
