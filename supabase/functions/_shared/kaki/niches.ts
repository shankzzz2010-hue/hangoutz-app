// GENERATED from packages/shared/src/niches.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Niches: the odd, specific things people go out of their way for, picked out of 37,747 open-data
 * venues by their own type or name (ADR-071). A venue in no niche is never pushed at anyone: search
 * still finds it. The line says what the niche is, never that one venue is good: we do not know that.
 *
 * `scripts/build-niches-sql.mts` writes the same table as SQL (`open_niche()`), so keep the patterns
 * to what JavaScript and PostgreSQL both read. First match wins.
 */
import type { CategoryKey } from './opportunities.ts';

export type Niche = {
  key: string;
  label: string;
  topic: CategoryKey;
  /** The stored place kind a saved copy gets. */
  kind: string;
  /** Our category for a saved copy. */
  category:
    'sport' | 'workshop' | 'museum' | 'shopping' | 'cafe' | 'restaurant' | 'other' | 'outdoor';
  /** Interests it is always about. */
  interests: readonly string[];
  /** 3 most people have never tried it, 2 worth a trip, 1 good to know nearby. */
  cool: 1 | 2 | 3;
  line: string;
  /** The dataset's type labels that prove it. */
  kinds?: string;
  /** Words in the venue's own name that prove it. */
  name?: string;
  /** Only these groups of the dataset, when a name alone could mislead ("Boulder" is also a cafe). */
  only?: readonly string[];
  not?: string;
};

const GO = ['activity', 'museum'] as const;

export const NICHES: readonly Niche[] = [
  { key: 'crossfit', label: 'CrossFit & HYROX', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['gym', 'strength_training', 'hiit', 'boot_camps', 'personal_training'], cool: 3, line: 'Coached group workouts with barbells, sprints and a clock.', name: 'crossfit|hyrox', only: GO },
  { key: 'climbing', label: 'Climbing & bouldering', topic: 'sports_fitness', kind: 'climbing', category: 'sport', interests: ['climbing', 'indoor_climbing', 'bouldering', 'gym'], cool: 3, line: 'Climb your way up a wall. Beginners rent shoes and start easy.', kinds: 'rock_climbing_spot|rock_climbing_gym', name: '\\b(boulder(ing)?|climb(ing)?|climbers?)\\b', only: GO },
  { key: 'fight', label: 'Boxing & Muay Thai', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['boxing', 'muay_thai', 'martial_arts', 'gym'], cool: 3, line: 'Learn to hit pads properly, from the first jab.', kinds: 'boxing_class|boxing_gym|muay_thai_club', name: '\\b(boxing|muay thai|kickboxing)\\b', only: GO, not: 'kids|children' },
  { key: 'grappling', label: 'Jiu-jitsu, MMA & fencing', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['martial_arts', 'fencing', 'gym'], cool: 3, line: 'A sport that is half chess, half workout.', kinds: 'fencing_club|brazilian_jiu_jitsu_club', name: '\\b(jiu.?jitsu|bjj|mma|grappling|fencing|kendo|capoeira|krav maga|wrestling)\\b', only: GO, not: 'kids|children' },
  { key: 'bounce', label: 'Trampolines, parkour & aerial', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['trampoline_parks', 'parkour', 'gym'], cool: 3, line: 'Jump, swing or hang upside down for an hour.', kinds: 'aerial_fitness_center|trampoline_park', name: '\\b(b?bounce|trampoline|parkour|ninja warrior|aerial|trapeze|pole studio)\\b', only: GO },
  { key: 'targets', label: 'Axes, archery & shooting', topic: 'sports_fitness', kind: 'attraction', category: 'sport', interests: ['axe_throwing', 'archery'], cool: 3, line: 'Aim at something and feel far too pleased when you hit it.', not: 'gun club', kinds: 'archery_range|shooting_range|paintball', name: '\\b(axe|archery|airsoft|paintball|nerf)\\b', only: GO },
  { key: 'racing', label: 'Karting & sim racing', topic: 'sports_fitness', kind: 'attraction', category: 'sport', interests: ['go_karting', 'sim_racing', 'motorsport'], cool: 3, line: 'Race your friends, on a track or in a simulator.', kinds: 'go_kart_club|go_kart_track', name: '\\b(kart(ing)?|sim racing|simulator|racing world)\\b', only: GO },
  { key: 'skate', label: 'Skating', topic: 'sports_fitness', kind: 'attraction', category: 'sport', interests: ['skateboarding', 'ice_skating', 'roller_skating', 'streetwear'], cool: 3, line: 'Ramps, rinks and the shops skaters actually use.', kinds: 'skate_park|ice_skating_rink|roller_skating_rink|skate_store', name: '\\b(skate|skating|longboard)\\b' },
  { key: 'water', label: 'Diving, wake & surf', topic: 'sports_fitness', kind: 'water_sports', category: 'sport', interests: ['wakeboarding', 'scuba', 'snorkelling', 'paddleboarding', 'kayaking', 'canoeing', 'sailing'], cool: 3, line: 'Get on or under the water, with someone to teach you.', kinds: 'scuba_diving_center|scuba_diving_instruction|surfing_school|paddleboarding_center|canoe_and_kayak_hire_service|sailing_club|water_sports', name: '\\b(wake ?park|wakesurf(ing)?|dreamwake|kayak(ing)?|paddle club|sea ?sports?|water ?sports?|sailing|dragon ?boat|flowrider|wave house)\\b', only: [...GO, 'park'] },
  { key: 'horse', label: 'Horse riding', topic: 'sports_fitness', kind: 'attraction', category: 'sport', interests: ['horse_riding', 'wildlife', 'pets'], cool: 3, line: 'Yes, you can ride a horse in Singapore.', kinds: 'horse_riding|horseback_riding_service|equestrian_facility', only: GO },
  { key: 'strength', label: 'Strength gyms', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['strength_training', 'gym'], cool: 2, line: 'For people who like their gyms heavy and plain.', name: '\\b(barbell|powerlifting|strongman|strength|iron)\\b', only: GO, not: 'elderly|senior|golf' },
  { key: 'circuit', label: 'Coached circuits', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['hiit', 'boot_camps', 'gym', 'spin'], cool: 1, line: 'Short, sweaty classes where someone else does the planning.', kinds: 'boot_camp|cycling_class', name: '\\b(f45|functional training|barrys|orangetheory|hiit|spin studio|rhythm cycl)', only: GO },
  { key: 'reformer', label: 'Pilates & barre', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['pilates', 'barre'], cool: 1, line: 'Slow, controlled and much harder than it looks.', kinds: 'pilates_studio|barre_class', only: GO },
  { key: 'yoga', label: 'Yoga studios', topic: 'sports_fitness', kind: 'gym', category: 'sport', interests: ['yoga'], cool: 1, line: 'A studio class, from gentle to sweaty.', kinds: 'yoga_studio', only: GO },
  { key: 'minigolf', label: 'Mini golf', topic: 'sports_fitness', kind: 'attraction', category: 'sport', interests: ['mini_golf'], cool: 3, line: 'Small course, big rivalries.', kinds: 'miniature_golf_course', name: '\\b(mini ?golf|holey moley)\\b' },
  { key: 'bowling', label: 'Bowling, pool & darts', topic: 'games_hobbies', kind: 'arcade', category: 'sport', interests: ['bowling', 'billiards', 'darts'], cool: 1, line: 'An easy yes for any group.', kinds: 'bowling_alley|pool_billiards|darts', only: GO },

  { key: 'escape', label: 'Escape rooms', topic: 'games_hobbies', kind: 'escape_room', category: 'other', interests: ['escape_rooms'], cool: 3, line: 'Get locked in with your friends and argue your way out.', kinds: 'escape_room', name: '\\b(escape (room|hunt)|lost sg)\\b', only: GO },
  { key: 'vr', label: 'VR', topic: 'games_hobbies', kind: 'vr', category: 'other', interests: ['vr', 'video_games', 'gaming_lounges'], cool: 3, line: 'Put on a headset and walk around somewhere impossible.', name: '\\b(vr|govr|virtual reality|virtualand|flight experience|flight simulat(or|ion))\\b', only: GO },
  { key: 'lasertag', label: 'Laser tag', topic: 'games_hobbies', kind: 'attraction', category: 'sport', interests: ['laser_tag'], cool: 3, line: 'Run around in the dark hunting your friends.', kinds: 'laser_tag', name: '\\blaser (tag|quest)\\b', only: GO },
  { key: 'tabletop', label: 'Board games & tabletop', topic: 'games_hobbies', kind: 'arcade', category: 'other', interests: ['board_games', 'dnd', 'card_games', 'mahjong', 'chess'], cool: 3, line: 'Hundreds of games, and people who can teach you them.', kinds: 'board_game_cafe', name: '\\b(board ?games?|mind cafe|settlers cafe|warhammer|games workshop|dungeons|tabletop)\\b' },
  { key: 'collect', label: 'Cards, figures & model kits', topic: 'games_hobbies', kind: 'mall', category: 'shopping', interests: ['collectibles', 'card_games', 'model_building', 'building_bricks', 'anime'], cool: 2, line: 'A shop for people who know exactly what they are looking for.', kinds: 'comic_books_store', name: '\\b(tcg|trading cards?|pokemon|gundam|gunpla|figurines?|collectibles?|comics?|hobby|models? kits?|pop ?mart|bricks?)\\b', only: ['shopping', 'activity'] },
  { key: 'arcade', label: 'Arcades', topic: 'games_hobbies', kind: 'arcade', category: 'other', interests: ['arcades'], cool: 1, line: 'Claw machines, rhythm games and lost tokens.', kinds: 'arcade', only: GO, not: 'shopping|kids world' },
  { key: 'karaoke', label: 'Karaoke', topic: 'music_performance', kind: 'arcade', category: 'other', interests: ['karaoke'], cool: 1, line: 'A room, a mic and no judgement.', kinds: 'karaoke_venue', only: GO },

  { key: 'pottery', label: 'Pottery & ceramics', topic: 'arts_culture', kind: 'workshop', category: 'workshop', interests: ['pottery', 'wheel_throwing', 'pottery_painting', 'crafts'], cool: 3, line: 'Get your hands in clay and take home something wonky.', name: '\\b(pottery|ceramics?|clay)\\b', only: [...GO, 'shopping'] },
  { key: 'maker', label: 'Make something', topic: 'arts_culture', kind: 'workshop', category: 'workshop', interests: ['crafts', 'leathercraft', 'candles_perfume', 'jewellery', 'diy_projects', 'sewing', 'crochet_knitting', 'plants'], cool: 3, line: 'A place to learn a craft with your own hands.', name: '\\b(leather ?craft|candle making|perfume workshop|terrariums?|tufting|batik|woodwork(ing)?|silversmith|bookbinding|makers? ?space|craft (studio|workshop)|sewing (studio|school)|knit(ting)?|crochet|yarn)\\b', not: 'fashion|house|kebaya|tailor' },
  { key: 'artjam', label: 'Art jamming & studios', topic: 'arts_culture', kind: 'workshop', category: 'workshop', interests: ['art_jamming', 'painting', 'art', 'life_drawing', 'calligraphy'], cool: 2, line: 'Paint something. Talent is optional.', name: '\\b(art ?jam(ming)?|paint(ing)? studio|life drawing|calligraphy)\\b', not: 'kids|children|tuition' },
  { key: 'cookclass', label: 'Cooking & baking classes', topic: 'food', kind: 'workshop', category: 'workshop', interests: ['cooking_classes', 'cooking', 'baking'], cool: 2, line: 'Cook it yourself, then eat it.', kinds: 'cooking_school', name: '\\b(cooking (school|studio|class)|baking (school|studio)|culinary studio)\\b' },
  { key: 'gallery', label: 'Independent galleries', topic: 'arts_culture', kind: 'museum', category: 'museum', interests: ['galleries', 'art', 'exhibitions'], cool: 2, line: 'A small gallery you can usually just walk into.', kinds: 'art_gallery|contemporary_art_museum|photography_museum|design_museum' },
  { key: 'oddmuseum', label: 'Lesser-known museums', topic: 'arts_culture', kind: 'museum', category: 'museum', interests: ['museums', 'heritage_walks', 'exhibitions'], cool: 2, line: 'A museum about one very specific thing.', kinds: 'history_museum|community_museum|sports_museum|asian_art_museum|museum', only: ['museum'], not: 'national (museum|gallery)|artscience|art science|asian civili|science cent|singapore art museum|gift shop|tussauds|ice cream|conservation|building|kidsstop|discovery centre' },
  { key: 'dance', label: 'Dance studios', topic: 'music_performance', kind: 'workshop', category: 'workshop', interests: ['dance', 'kpop_dance', 'latin_dance'], cool: 1, line: 'Drop in, learn a routine, sweat a lot.', kinds: 'dance_studio', only: GO, not: 'ballet|kids|children' },
  { key: 'comedy', label: 'Comedy & jazz', topic: 'music_performance', kind: 'cinema', category: 'other', interests: ['comedy', 'jazz', 'live_music', 'improv'], cool: 3, line: 'A small room and somebody brave on stage.', kinds: 'comedy_club|jazz_and_blues_venue', name: '\\b(comedy|improv|jazz)\\b', only: GO },
  { key: 'stage', label: 'Small stages', topic: 'music_performance', kind: 'cinema', category: 'other', interests: ['live_music', 'theatre', 'musicals', 'classical'], cool: 1, line: 'Check what is on: it changes every week.', kinds: 'music_venue|theatre_venue|performing_arts_venue', only: GO, not: 'school|universit|church|studio|academy|conservator|acjc|hwa chong|\\bbar\\b|substage|cultural centre' },

  { key: 'vinyl', label: 'Record shops', topic: 'music_performance', kind: 'mall', category: 'shopping', interests: ['vinyl', 'playing_music', 'vintage'], cool: 3, line: 'Dig through crates until you find the one.', kinds: 'vinyl_record_store|music_and_dvd_store', name: '\\b(vinyl|records?)\\b', only: ['shopping'], not: 'school|game addict|music bookstore' },
  { key: 'vintage', label: 'Vintage & thrift', topic: 'games_hobbies', kind: 'mall', category: 'shopping', interests: ['thrifting', 'vintage', 'fashion', 'streetwear', 'shopping'], cool: 3, line: 'Second-hand, one of each, and gone tomorrow.', kinds: 'second_hand_clothing_store|second_hand_store|antique_store', name: '\\b(vintage|thrift|retro|preloved|pre-loved|second ?hand|flea)\\b', only: ['shopping'], not: 'furniture|gold|jewel|watch|cash converters|luxury' },
  { key: 'indiebooks', label: 'Independent bookshops', topic: 'education', kind: 'mall', category: 'shopping', interests: ['bookstores', 'reading', 'quiet_reading', 'zines'], cool: 2, line: 'The kind of bookshop you go in for five minutes and lose an hour.', kinds: 'bookstore', only: ['shopping'], not: 'popular|times|kinokuniya|christian|gospel|bible|church|school|assessment|stationery|news|sks|buddh|islam|wh ?smith|catholic|moleskine|gifts|jing si|faithworks|scalp|bookstore pte|warehouse' },
  { key: 'filmcam', label: 'Film & old cameras', topic: 'arts_culture', kind: 'mall', category: 'shopping', interests: ['film_photography', 'photography', 'photo_booths'], cool: 3, line: 'For anyone who still waits for photos to be developed.', name: '\\b(film (lab|camera|photo)|analog(ue)?|camera museum|photo ?booth|darkroom)\\b' },
  { key: 'market', label: 'Night & farmers’ markets', topic: 'food', kind: 'mall', category: 'shopping', interests: ['flea_markets', 'farmers_markets', 'food_festivals', 'craft_fairs'], cool: 3, line: 'Turn up hungry and walk slowly.', kinds: 'night_market|farmers_market|flea_market', only: ['shopping'], not: 'pte|supermarket|mart\\b|food cent|hawker' },

  { key: 'animalcafe', label: 'Animal cafes', topic: 'food', kind: 'cafe', category: 'cafe', interests: ['cat_cafes', 'pets', 'cafe_hopping'], cool: 3, line: 'Coffee with company that has four legs.', kinds: 'animal_cafe|cat_cafe', name: '\\b(cat cafe|dog cafe|cat museum|raccoon)\\b' },
  { key: 'bathhouse', label: 'Onsen, saunas & ice baths', topic: 'sports_fitness', kind: 'attraction', category: 'other', interests: ['saunas', 'spas', 'gym'], cool: 3, line: 'Very hot, then very cold, then very calm.', kinds: 'public_bath_house|sauna', name: '\\b(onsen|sauna|ice bath|cryo|float(ation)? (tank|lab|centre)|bathhouse)\\b', only: GO },
  { key: 'stars', label: 'Stargazing', topic: 'education', kind: 'attraction', category: 'other', interests: ['stargazing', 'science_centres'], cool: 3, line: 'Look at something that is not in Singapore.', name: '\\b(astronom\\w*|planetarium|stargazing)\\b', only: GO },
  { key: 'roaster', label: 'Coffee roasters', topic: 'food', kind: 'cafe', category: 'cafe', interests: ['specialty_coffee', 'cafe_hopping', 'cafe_working'], cool: 2, line: 'They roast their own beans and will happily tell you about it.', kinds: 'coffee_roastery', name: '\\b(roasters?|roastery|roasting)\\b', only: ['cafe', 'restaurant'], not: 'duck|goose|meat|pork|chicken|nut|starbucks|mall' },
  { key: 'teahouse', label: 'Tea houses & matcha', topic: 'food', kind: 'cafe', category: 'cafe', interests: ['tea_tasting', 'cafe_hopping'], cool: 2, line: 'Sit down for tea that is not in a plastic cup.', kinds: 'tea_room|tea_house', name: '\\b(tea ?(house|chapter|room)|matcha)\\b', only: ['cafe', 'restaurant'], not: 'bubble|boba|steakhouse|\\bkoi\\b|gong cha|liho|molly tea|milksha|chagee|each a cup|hong ?kong|old tea hut' },
  { key: 'rarefood', label: 'Food you rarely see here', topic: 'food', kind: 'restaurant', category: 'restaurant', interests: ['trying_restaurants', 'local_cuisine'], cool: 2, line: 'A cuisine with only a few tables in the whole country.', kinds: '(ethiopian|african|moroccan|egyptian|georgian|russian|ukrainian|polish|hungarian|austrian|german|scandinavian|swedish|danish|peruvian|brazilian|argentine|argentinian|cuban|caribbean|colombian|persian|iranian|afghan|afghani|uzbek|burmese|cambodian|laotian|nepalese|tibetan|sri_lankan|filipino|hawaiian|portuguese|greek|lebanese|turkish|himalayan|mongolian|syrian|israeli)_restaurant', only: ['restaurant', 'cafe'] },
]; // prettier-ignore

export const NICHE_BY_KEY: ReadonlyMap<string, Niche> = new Map(NICHES.map((n) => [n.key, n]));

/** Lower case, no apostrophes or accents: what the patterns are matched against. SQL does the same. */
const SEEN = new Map<string, string>();
/** Asked many times for the same names in one search, so it is worked out once for each. */
export const nicheText = (name: string): string => {
  const had = SEEN.get(name);
  if (had !== undefined) return had;
  const text = name
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  if (SEEN.size >= 60_000) SEEN.clear();
  SEEN.set(name, text);
  return text;
};

const COMPILED = NICHES.map((n) => ({
  n,
  kinds: n.kinds ? new RegExp(`^(${n.kinds})$`) : null,
  name: n.name ? new RegExp(n.name) : null,
  not: n.not ? new RegExp(n.not) : null,
}));

/** Venues that belong to a school, block or company are not somewhere to turn up. */
export const NOT_FOR_VISITORS =
  '\\b(pte|private limited|condo|condominium|staff|(primary|secondary|high|international) school|college|polytechnic|universit(y|ies)|nus|ntu|smu|preschool|kindergarten|childcare|enrichment|tuition|hdb|office|warehouse|federation|association|showroom|ltd|llp|wholesale|distributor|trading|church|temple|clinic|physio(therapy)?)\\b';
const CLOSED_OFF = new RegExp(NOT_FOR_VISITORS);

/** The niche a venue proves it is in, from its type labels and its own name; null for everything else. */
export function nicheOf(v: {
  name: string;
  kinds: readonly string[];
  category: string;
}): Niche | null {
  const text = nicheText(v.name);
  if (CLOSED_OFF.test(text)) return null;
  for (const { n, kinds, name, not } of COMPILED) {
    if (n.only && !n.only.includes(v.category)) continue;
    if (not?.test(text)) continue;
    if (kinds && v.kinds.some((k) => kinds.test(k))) return n;
    if (name?.test(text)) return n;
  }
  return null;
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const pg = (s: string) => lit(s.replace(/\\b/g, '\\y'));
/** The same table as a PostgreSQL function (scripts/build-niches-sql.mts). */
export function nicheSql(): string {
  const cases = NICHES.map((n) => {
    const proof = [
      n.kinds && `exists (select 1 from unnest(p_kinds) k where k ~ ${pg(`^(${n.kinds})$`)})`,
      n.name && `t ~ ${pg(n.name)}`,
    ].filter(Boolean);
    const only = n.only ? `p_category in (${n.only.map(lit).join(', ')}) and ` : '';
    const not = n.not ? `t !~ ${pg(n.not)} and ` : '';
    return `    when ${only}${not}(${proof.join(' or ')}) then ${lit(n.key)}`;
  });
  return `create or replace function public.open_niche(p_name text, p_kinds text[], p_category text)
returns text language sql immutable set search_path = public as $niche$
  select case
    when t ~ ${pg(NOT_FOR_VISITORS)} then null
${cases.join('\n')}
  end
  from (select regexp_replace(translate(lower(p_name), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc'), '[''’‘\`]', '', 'g') as t) x
$niche$;`;
}
