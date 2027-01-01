// GENERATED from packages/shared/src/activities.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Activities: everything people say they want to do, and the different kinds of place that answer it
 * (ADR-072). Searching "cafe hopping" should never be twelve of one chain, so each activity has
 * lanes, most interesting first, and results take turns between them. A lane is proof: a venue is in
 * it by its own type, its own name, or because it is a place of ours named here with a true reason.
 *
 * Every interest belongs to an activity (tested), so what someone likes and what they type agree.
 */
import type { DiscoverCard } from './discover.ts';
import { INTERESTS, namedInterest } from './interests.ts';
import { nicheText, NOT_FOR_VISITORS } from './niches.ts';
import type { CategoryKey } from './opportunities.ts';

export type ActivityLane = {
  /** Its name pattern is proof enough: "cat cafe", "Siloso Beach". */
  plain?: true;
  /** What this lane is, in two or three words. */
  label: string;
  /** Niches (niches.ts) that belong here. */
  n?: string;
  /** Our own place kinds. */
  pk?: string;
  /** The open data's type labels. */
  k?: string;
  /** Words in the venue's own name. */
  name?: string;
  /** Words in an event's title. */
  ev?: string;
  /** Any listed event in this category that has a date. */
  evTopic?: string;
  /** Places of ours by exact name, each with why it suits this. Shown in this order. */
  picks?: readonly (readonly [name: string, why: string])[];
  not?: string;
  /** Leave out chains everyone knows. */
  indie?: boolean;
};
export type Activity = {
  key: string;
  label: string;
  topic: CategoryKey;
  /** What people type, as whole-phrase alternatives. */
  words: string;
  /** Interests that mean this. */
  i: readonly string[];
  lanes: readonly ActivityLane[];
  /** Lanes that are close but not the thing itself: shown in Explore, never put in a plan. */
  also?: readonly number[];
  /** Said out loud when we hold nothing exact, above the closest things we do hold. */
  gap?: string;
};

/** On every corner already: fine to search by name, never a find. */
const CHAIN =
  /\b(starbucks|toast ?box|ya ?kun|killiney|kopitiam|food ?republic|koufu|coffee bean|mc ?donalds|mccafe|kfc|burger king|subway|breadtalk|four leaves|bengawan solo|swensens?|old chang kee|fun toast|wang cafe|huggs|flash coffee|luckin|tim hortons|costa|cedele|delifrance|paris baguette|paul|han'?s|swee heng|prima deli|primadeli|famous amos|krispy kreme|dunkin|ben & jerrys|haagen|baskin|yole|llaollao|emicakes|chateraise|polar|mr bean|jollibean|koi|liho|gong ?cha|playmade|each a cup|sharetea|chicha|r&b tea|heytea|chagee|xin wang|tamjai|sakae|genki|sushi express|pizza hut|dominos|saizeriya|jacks place|astons|collins|crystal jade|din tai fung|paradise|putien|pepper lunch|yoshinoya|ajisen|mos burger|popular|times|kinokuniya|uniqlo|h&m|zara|cotton on|decathlon|timezone|anytime fitness|fitness first|activesg|true fitness|virgin active|gyms? ?box|cash converters|jd sports|foot ?locker|toys ?r ?us|spotlight|daiso|don don donki|nutrismart|nespresso|bacha coffee|tcc|dome|spinelli|joe & dough|the providore|stuffd|nam nam|hustle|fairprice|giant|cold storage|sheng siong|phoon huat|awfully chocolate|royce|godiva|lindt|sees candies)\b/;

const HILLS = [
  ['Mount Faber Park', 'Climb to the top, then a view over the harbour.'],
  ['Telok Blangah Hill Park', 'Hilly, leafy and joined to Henderson Waves.'],
] as const;
const FOREST = [
  ['MacRitchie Reservoir Park', 'Proper forest trails around the water. Mind the monkeys.'],
  ['Bukit Timah Nature Reserve', 'Singapore’s highest hill, and real rainforest on the way up.'],
  ['Chestnut Nature Park', 'Separate trails for hikers and mountain bikes.'],
  ['Windsor Nature Park', 'A quiet way into the Central Catchment forest.'],
  ['Thomson Nature Park', 'Walk through what is left of an old Hainanese village.'],
  ['Rifle Range Nature Park', 'Boardwalks past an old quarry.'],
  ['Dairy Farm Nature Park', 'Old quarry, forest and the Wallace trail.'],
  ['Central Catchment Nature Reserve', 'The biggest stretch of forest we have.'],
  ['Springleaf Nature Park', 'Small, by a stream, and next to very good prata.'],
] as const;
const WATERSIDE = [
  ['Marina Barrage', 'Skyline, sea wind and a big green roof.'],
  ['Punggol Waterway Park', 'Bridges and riverside paths the whole way.'],
  ['Changi Point Promenade', 'A boardwalk over the sea, quiet at sunset.'],
  ['Kallang Riverside Park', 'Flat and by the water, close to town.'],
  ['Bedok Reservoir Park', 'A full loop around the water.'],
  ['Lower Seletar Reservoir Park', 'Wide water and very few people.'],
  ['Upper Seletar Reservoir Park', 'The rocket-shaped lookout tower is here.'],
  ['Lower Peirce Reservoir Park', 'A short boardwalk through old forest.'],
  ['Berlayer Creek', 'A mangrove boardwalk most people walk straight past.'],
  ['Bukit Chermin Boardwalk', 'Over the sea, below old black-and-white houses.'],
] as const;
const COAST = [
  ['Changi Beach Park', 'Planes overhead and sand that is rarely full.'],
  ['East Coast Park', 'The long one: sand, bikes and food at both ends.'],
  ['Coney Island Park', 'Wild, sandy and hardly built on.'],
  ['Kusu Island', 'A ferry ride away, with lagoons and a temple.'],
  ['Pulau Ubin', 'A bumboat to what Singapore used to look like.'],
  ['Kranji Coastal Nature Park', 'Mangroves and mud, not towels.'],
  ['Raintree Cove @ East Coast Park', 'The shady corner of East Coast.'],
  ['Kranji Beach', 'A quiet shore facing Johor.'],
  ['Sarimbun Beach', 'Far, empty and full of history.'],
] as const;
const VIEWS = [
  ['Marina Barrage', 'Skyline, sea wind and a big green roof.'],
  ['Mount Faber Park', 'Climb to the top, then a view over the harbour.'],
  ['Henderson Waves', 'A wooden wave 36 metres above the road.'],
  ['Pinnacle@Duxton', 'A public block with a skybridge on the 50th floor.'],
  ['Marina Bay Sands', 'The big view, with the big price.'],
  ['Singapore Flyer', 'A slow wheel over the bay.'],
  ['Fort Canning Park', 'Green steps above the city, and that tree tunnel.'],
  ['Merlion Park', 'Touristy, and still good after dark.'],
] as const;
const QUIET = [
  ['Japanese Cemetery Park', 'One of the calmest corners in the city.'],
  ['Bukit Chermin Boardwalk', 'Over the sea, below old black-and-white houses.'],
  ['Hampstead Wetlands Park', 'A small pond hidden near Seletar Aerospace.'],
  ["Pearl's Hill City Park", 'A hill in Chinatown that nobody climbs.'],
  ['Kreta Ayer Square', 'Sit down and watch the chess players.'],
  ['Gillman Barracks', 'Old army blocks and green between galleries.'],
  ['Marina Barrage', 'Lie on the grass and watch the kites.'],
] as const;
const ODD_PLACES = [
  ['Hell’s Museum at Haw Par Villa', 'A whole museum about the afterlife.'],
  ['NEWater Visitor Centre', 'Find out how used water becomes drinking water.'],
  ['Sembawang Hot Spring Park', 'Cook an egg in a real hot spring.'],
  ['The Live Turtle and Tortoise Museum', 'Exactly what it says.'],
  ['MINT Museum of Toys', 'Floors of old toys.'],
  ['Singapore Musical Box Museum', 'Antique boxes that still play.'],
  ['Thow Kwang Pottery Jungle', 'A dragon kiln, still standing in Jurong.'],
  ['Kong Meng San Phor Kark See Monastery', 'The biggest Buddhist temple here.'],
  ['Pinnacle@Duxton', 'A public block with a skybridge on the 50th floor.'],
  ['The Fragment Room', 'Pay to smash things.'],
] as const;

const LIBRARY: ActivityLane = {
  label: 'Libraries',
  pk: 'library',
  k: 'library',
  not: 'court|dormitor|school|medical|law|cafe|coffee|tea|social|studio|institute|college|university|pte',
  picks: [
    ['Library@Orchard', 'All curved shelves, in the middle of Orchard.'],
    ['National Library Building', 'Floors of quiet, and long tables.'],
    ['Harbourfront Library', 'Study with the sea outside.'],
    ['MakeIT at Punggol Regional Library', '3D printers next to the books.'],
  ],
};
const QUIET_CAFE: ActivityLane = {
  label: 'Slow cafes',
  n: 'roaster|teahouse',
  picks: [
    ['BookBar at Tiong Bahru', 'Coffee between bookshelves.'],
    ['Foreword Coffee, Enabling Village', 'Good coffee, made by a team with disabilities.'],
  ],
  name: '\\b(book ?bar|book cafe)\\b',
};
const BOOKSHOPS: ActivityLane = {
  label: 'Independent bookshops',
  n: 'indiebooks',
  picks: [
    ['BookBar at Tiong Bahru', 'Coffee between bookshelves.'],
    ['City Book Room', 'Chinese books, upstairs and quiet.'],
    ['Wardah Books', 'Islamic books in a shophouse on Bussorah Street.'],
  ],
};
const MAKER_SPACE: ActivityLane = {
  label: 'Hands-on spaces',
  picks: [['MakeIT at Punggol Regional Library', '3D printers and tools you can learn to use.']],
  ev: 'repair kopitiam|tink|make-?fest|riso',
};
const NATURE: ActivityLane = {
  label: 'Forest trails',
  picks: FOREST,
  name: '\\bnature (park|reserve)\\b',
  pk: 'reserve',
};
const HAWKER: ActivityLane = {
  label: 'Hawker centres',
  picks: [
    ['Maxwell Food Centre', 'Chinatown’s busiest, and worth the queue.'],
    ['51 Old Airport Road Food Centre', 'The one people cross the island for.'],
    ['Tekka Centre', 'Indian food downstairs, a wet market beside it.'],
    ['Chomp Chomp Food Centre', 'Best after dark, with satay smoke.'],
    ['Amoy Street Food Centre', 'Old stalls and new ideas side by side.'],
    ['East Coast Lagoon Food Village', 'Satay a few steps from the beach.'],
    ['Tiong Bahru Market', 'Breakfast here, then walk the estate.'],
    ['Changi Village Hawker Centre', 'Nasi lemak, then the boardwalk.'],
    ['Dignity Kitchen', 'A food court that trains people with disabilities.'],
    ['Newton Food Centre', 'Lively late. Check prices first.'],
  ],
  pk: 'hawker',
};
const MARKETS: ActivityLane = {
  label: 'Night markets',
  n: 'market',
  ev: 'bazaar|street bazaar|pasar malam|night market|makers? market',
};
const COURTS = 'stadium|court';
const FIGHT: ActivityLane = { label: 'Boxing & Muay Thai', n: 'fight' };
const GRAPPLE: ActivityLane = { label: 'Jiu-jitsu & MMA', n: 'grappling' };
const CLIMB: ActivityLane = { label: 'Climbing', n: 'climbing', pk: 'climbing' };
const DANCE: ActivityLane = { label: 'Dance studios', n: 'dance' };
const STAGE: ActivityLane = {
  label: 'Small stages',
  n: 'stage',
  picks: [['Esplanade Theatres on the Bay', 'Free shows by the water most weeks.']],
};
const CLAY: ActivityLane = {
  label: 'Pottery',
  n: 'pottery',
  picks: [['Thow Kwang Pottery Jungle', 'A dragon kiln, still standing in Jurong.']],
};
const CRAFT: ActivityLane = {
  label: 'Make something',
  n: 'maker',
  picks: [
    ['Crafune Haji Lane', 'Make a bag or a rug in an afternoon.'],
    ['Maison 21G Duxton', 'Mix your own perfume and take it home.'],
  ],
};
const ART: ActivityLane = { label: 'Art jamming', n: 'artjam' };
const GALLERY: ActivityLane = {
  label: 'Small galleries',
  n: 'gallery',
  pk: 'gallery',
  picks: [
    ['STPI', 'Print and paper, by artists working there.'],
    ['Gillman Barracks', 'Old army blocks full of galleries.'],
    ['Objectifs', 'Photography and film in an old chapel.'],
  ],
  not: 'tattoo',
};
const ART_SHOW: ActivityLane = {
  label: 'On now',
  ev: 'print show|more than human|lost & found|crossings|southern brush|dunhuang|louvre|vietnamese art|memory palace|light to night|art week|design week|\\bi light|shipped|history gallery',
};
const VINTAGE: ActivityLane = { label: 'Vintage & thrift', n: 'vintage' };
const VINYL: ActivityLane = {
  label: 'Record shops',
  n: 'vinyl',
  picks: [['The Analog Vault', 'Records on the shelves and gigs between them.']],
  not: 'school|game|bookstore',
};
const COLLECT: ActivityLane = { label: 'Cards & figures', n: 'collect', not: 'bicycle' };
/** Shops where people sit down and play cards, not only buy them. */
const CARDS: ActivityLane = {
  label: 'Card shops',
  name: '\\b(grey ogre|games haven|dueller.?s? point|agora hobby|hobby point|tcg)\\b',
  not: 'pokemon',
};
const CHESS: ActivityLane = {
  label: 'Chess',
  ev: '\\bchess\\b',
  picks: [['Kreta Ayer Square', 'Sit down and watch the chess players.']],
};
const TABLETOP: ActivityLane = {
  label: 'Board games',
  n: 'tabletop',
  ev: 'dice & decks|dice and decks',
  picks: [['King and the Pawn', 'A board game cafe where someone teaches you the rules.']],
};
const ESCAPE: ActivityLane = {
  label: 'Escape rooms',
  n: 'escape',
  pk: 'escape_room',
  picks: [
    ['LOST SG', 'Get locked in and argue your way out.'],
    ['The Fragment Room', 'Pay to smash things.'],
  ],
};
const VR: ActivityLane = { label: 'VR', n: 'vr', pk: 'vr', name: '\\bzero latency\\b' };
const RACE: ActivityLane = {
  label: 'Karting',
  n: 'racing',
  picks: [['HyperDrive', 'Electric karts on three indoor levels.']],
};
const TARGETS: ActivityLane = {
  label: 'Axes & archery',
  n: 'targets',
  picks: [['Axe Factor Sentosa', 'Throw an axe at a wall, safely.']],
  ev: 'archery',
};
const LASER: ActivityLane = { label: 'Laser tag', n: 'lasertag' };
const ARCADE: ActivityLane = { label: 'Arcades', n: 'arcade' };
const BOWL: ActivityLane = {
  label: 'Bowling',
  k: 'bowling_alley',
  name: '\\bbowl(ing)?\\b',
  not: 'lawn|restaurant|poke|supplies|acai|first bowl|buddha|mini bowl|rice|soup|salad|noodle',
};
const POOL_TABLES: ActivityLane = {
  label: 'Pool halls',
  k: 'pool_billiards',
  name: '\\b(billiards?|snooker|cue ?sports?|cue guru)\\b',
};
const MINIGOLF: ActivityLane = {
  label: 'Mini golf',
  n: 'minigolf',
  picks: [['UltraGolf', 'Eighteen holes beside Palawan Beach.']],
};
const WATER: ActivityLane = {
  label: 'On the water',
  n: 'water',
  pk: 'water_sports',
  ev: 'kayak|dragon boat',
};
const SKATE: ActivityLane = {
  label: 'Skating',
  n: 'skate',
  picks: [['Somerset Skate Park', 'Free, central and busy after school.']],
};
const ANIMALS: ActivityLane = {
  label: 'Animals up close',
  picks: [
    ['Singapore Zoo', 'Go for the open enclosures and the orangutans.'],
    ['Night Safari', 'The same forest, after dark.'],
    ['River Wonders', 'Pandas and giant river fish.'],
    ['Rainforest Wild Adventure', 'A zoo you climb and scramble through.'],
    ['Jurong Frog Farm', 'A real working frog farm in Kranji.'],
    ['The Live Turtle and Tortoise Museum', 'Exactly what it says.'],
  ],
  n: 'horse',
  name: '\\bbird paradise\\b',
};
const MUSEUM: ActivityLane = {
  label: 'Odd little museums',
  n: 'oddmuseum',
  picks: [
    ['Hell’s Museum at Haw Par Villa', 'A whole museum about the afterlife.'],
    ['Singapore Musical Box Museum', 'Antique boxes that still play.'],
    ['MINT Museum of Toys', 'Floors of old toys.'],
    ['The Intan', 'A Peranakan home you visit by appointment.'],
    ['Fuk Tak Chi Museum', 'Tiny, free, and once a temple.'],
  ],
};
const BIG_MUSEUM: ActivityLane = {
  label: 'The big ones',
  picks: [
    ['National Gallery Singapore', 'Two old court buildings full of Southeast Asian art.'],
    ['ArtScience Museum', 'Shows that change, and rooms that glow.'],
    ['National Museum of Singapore', 'The whole story, under a glass dome.'],
    ['Asian Civilisations Museum', 'Shipwreck treasure by the river.'],
    ['Peranakan Museum', 'Beads, porcelain and very serious weddings.'],
    ['Red Dot Design Museum', 'Everyday things, designed very well.'],
  ],
};
const TRAILS: ActivityLane = {
  label: 'Heritage trails',
  picks: [
    ['Balestier Faith, Film and Food Trail', 'Old film studios, temples and tau sar piah.'],
    ['Bukit Timah Kampong Life Trail', 'Where the villages used to be.'],
    ['Tiong Bahru Heritage Trail', 'Art deco blocks and a very good market.'],
    ['Bukit Timah Railway Station', 'The old station on the Rail Corridor.'],
    ['Tiong Bahru SIT Flats', 'The curvy pre-war blocks.'],
  ],
  ev: 'heritage tour|heritagefest|twilight tour',
};
const WAR: ActivityLane = {
  label: 'War sites',
  picks: [
    ['Old Ford Factory', 'Where the British surrendered in 1942.'],
    ['Fort Siloso', 'Guns, tunnels and a walk in the treetops.'],
    ['Reflections at Bukit Chandu', 'The last stand of the Malay Regiment.'],
    ['Changi Museum', 'The prisoners’ story, told quietly.'],
    ['Labrador Nature Reserve', 'Old gun positions by the sea.'],
    ['Kranji War Memorial', 'Rows of white stone on a hill.'],
    ['Johore Battery', 'A replica of a very big gun.'],
    ['Fort Canning Command Centre', 'The underground bunker.'],
  ],
  name: '\\bbattlebox\\b',
};
const TEMPLE: ActivityLane = {
  label: 'Temples, mosques & churches',
  pk: 'worship',
  k: 'buddhist_place_of_worship|hindu_place_of_worship|muslim_place_of_worship|sikh_place_of_worship|christian_place_of_worship|jewish_place_of_worship|place_of_worship|temple|mosque',
  not: 'pte|ministr|office|school|kindergarten|childcare|student|association|society|service|cell group|bookstore|columbarium',
  picks: [
    ['Sultan Mosque', 'The golden dome over Arab Street.'],
    ['Sri Veeramakaliamman Temple', 'Every inch of the roof is carved.'],
    ['Buddha Tooth Relic Temple and Museum', 'Go up to the roof garden.'],
    ['Kong Meng San Phor Kark See Monastery', 'The biggest Buddhist temple here.'],
    ['Armenian Church', 'The oldest church in Singapore.'],
  ],
};
const DESSERT: ActivityLane = {
  label: 'Dessert houses',
  k: 'dessert_shop',
  name: '\\b(dessert|bingsu|souffl\\w*|mochi)\\b',
  not: 'ice cream|gelato|donut|catering',
  indie: true,
};
const ICE: ActivityLane = {
  label: 'Gelato & ice cream',
  k: 'gelato_shop|ice_cream_shop',
  indie: true,
};
const LOCAL_SWEET: ActivityLane = {
  label: 'Chendol, tau huay & kueh',
  name: '\\b(chendol|cendol|beancurd|tau huay|kuehs?|kuih\\w*|ice kachang|tang yuan)\\b',
  not: 'catering|bak kut',
  indie: true,
};
const CHOC: ActivityLane = { label: 'Chocolate', k: 'chocolatier', indie: true };
const BAKERY: ActivityLane = {
  label: 'Independent bakeries',
  k: 'bakery',
  name: '\\b(boulangerie|sourdough|baker|bakery|bakehouse|patisserie|croissants?)\\b',
  indie: true,
  not: 'pte|supplies|ingredient|muslim cater|factory|mckenzie|pizza',
};
const ODD_CAFE: ActivityLane = {
  label: 'Cafes with a twist',
  n: 'animalcafe',
  name: '\\b(wizards brew|kopi & spells|aniplus cafe|willow. bike|coze|super heroes cafe|book cafe|book bar|platform 1094|dog cafe|cat cafe|mel.?s drive-?in)',
  k: 'internet_cafe',
  picks: [
    ['BookBar at Tiong Bahru', 'Coffee between bookshelves.'],
    ['King and the Pawn', 'A board game cafe where someone teaches you the rules.'],
    ['Foreword Coffee, Enabling Village', 'Good coffee, made by a team with disabilities.'],
  ],
};
const ROAST: ActivityLane = { label: 'Coffee roasters', n: 'roaster', indie: true };
const TEA: ActivityLane = {
  label: 'Tea houses',
  n: 'teahouse',
  picks: [['Tea Chapter', 'Learn to brew it properly, on floor cushions.']],
  indie: true,
};
const SMALL_CAFE: ActivityLane = {
  label: 'Small cafes',
  k: 'coffee_shop|cafe',
  indie: true,
  not: 'kopitiam|toast|canteen|catering|express|kiosk|hong kong|office|workspace',
};
const CLASS_COOK: ActivityLane = {
  label: 'Cooking classes',
  n: 'cookclass',
  picks: [['Food Playground', 'Cook local dishes with home cooks.']],
};
const RARE: ActivityLane = { label: 'Food you rarely see here', n: 'rarefood' };
const PRATA: ActivityLane = { label: 'Prata', name: '\\bprata\\b' };
const PORRIDGE: ActivityLane = {
  label: 'Porridge & soup',
  name: '\\b(porridge|bak kut teh|supper)\\b',
};
const STEAM: ActivityLane = {
  label: 'Hotpot & grill',
  name: '\\b(hot ?pot|steamboat|mookata|bbq|yakiniku|yakitori|satay)\\b',
  indie: true,
};
const PARKRUN: ActivityLane = { label: 'Free group runs', ev: 'parkrun|marathon|\\brun\\b' };
const GYM_LANES: readonly ActivityLane[] = [
  // Asked for a gym, an ordinary gym is the first answer.
  {
    label: 'Gyms',
    k: 'gym',
    not: 'climb|boulder|yoga|pilates|danc|gymnastic|kids|junior|swim|physio|academy|school|muay|boxing|mma|jitsu|martial',
  },
  { label: 'CrossFit & HYROX', n: 'crossfit' },
  CLIMB,
  FIGHT,
  GRAPPLE,
  { label: 'Trampolines & aerial', n: 'bounce' },
  { label: 'Strength gyms', n: 'strength' },
  { label: 'Coached circuits', n: 'circuit' },
  { label: 'Pilates', n: 'reformer' },
  { label: 'Yoga', n: 'yoga' },
];
const GARDENS: ActivityLane = {
  label: 'Gardens',
  pk: 'garden',
  picks: [
    ['Singapore Botanic Gardens Learning Forest', 'Walk through the treetops for free.'],
    ['HortPark', 'Garden ideas, joined to the Southern Ridges.'],
    ['Singapore Botanic Gardens', 'Our UNESCO site, open from 5am.'],
    ['Gardens by the Bay', 'The Supertrees are free to walk under.'],
    ['National Orchid Garden', 'A thousand kinds of orchid.'],
    ['Bollywood Farms', 'A farm in Kranji where you can eat what grows.'],
  ],
  ev: 'botanic gardens|flower dome|garden festival|garden of wonder',
};
const FARMS: ActivityLane = {
  label: 'Farms',
  picks: [
    ['Bollywood Farms', 'A farm in Kranji where you can eat what grows.'],
    ['Jurong Frog Farm', 'A real working frog farm in Kranji.'],
    ['Native Plant Centre', 'Plants that belong here.'],
  ],
  name: '\\b(kampung admiralty farm|goat farm|farm ?stay|quail)\\b',
};
const GUIDED: ActivityLane = {
  label: 'Free guided walks',
  ev: 'guided walk|rainforest tour',
};
const SCIENCE: ActivityLane = {
  label: 'Science',
  n: 'stars',
  picks: [
    ['Singapore Science Centre', 'Press every button.'],
    ['MakeIT at Punggol Regional Library', '3D printers and tools you can learn to use.'],
    ['NEWater Visitor Centre', 'Find out how used water becomes drinking water.'],
  ],
  ev: 'science festival|stargazing|observatory|make-?fest|earthfest',
};
const LIVE: ActivityLane = { label: 'Comedy & jazz', n: 'comedy' };
const FESTIVALS: ActivityLane = {
  label: 'Festivals',
  ev: 'laneway|baybeats|zoukout|indie music|jazz festival|all things new|huayi|fringe',
};
const HELP: ActivityLane = {
  label: 'Lend a hand',
  ev: 'repair kopitiam|parkrun|earthfest|purple parade',
};
const SOCIAL: readonly ActivityLane[] = [TABLETOP, PARKRUN, CLASS_COOK, ESCAPE, CLAY];
const MUSIC_SHOPS: ActivityLane = {
  label: 'Instrument shops',
  k: 'musical_instrument_store',
  name: '\\b(guitar|drum shop|violin|piano|luthier)\\b',
};
const POOLS: ActivityLane = {
  label: 'Pools',
  pk: 'pool',
  k: 'swimming_pool',
  name: '\\bswimming complex\\b',
  not: 'chinese swimming club|branch|academy|lessons',
};
const SLIDES: ActivityLane = {
  label: 'Slides & splash',
  k: 'water_park',
  picks: [['Adventure Cove Waterpark', 'Slides, and snorkelling with fish.']],
  not: 'barrage|kidz',
};
const RUN_SPOTS: ActivityLane = {
  label: 'Good routes',
  picks: [
    ['East Coast Park', 'Flat, by the sea, and food at the end.'],
    ['MacRitchie Reservoir Park', 'Proper forest trails around the water. Mind the monkeys.'],
    ['Marina Barrage', 'Join the loop around the bay from here.'],
    ['Bukit Timah Railway Station', 'On the Rail Corridor: flat, green and no cars.'],
    ['Bedok Reservoir Park', 'A full loop around the water.'],
    ['Fort Canning Park', 'Short, central and full of steps. Good for hills.'],
    ['Punggol Waterway Park', 'Bridges and riverside paths the whole way.'],
    ['Jurong Lake Gardens', 'Lakeside paths and boardwalks.'],
    ['Bishan-Ang Mo Kio Park', 'Follow the river, with otters if you are lucky.'],
    ['Coney Island Park', 'Sandy, shady and wild.'],
    ['Mount Faber Park', 'If you want your legs to hate you.'],
    ['Kallang Riverside Park', 'Flat and by the water, close to town.'],
    ['Labrador Nature Reserve', 'Short, by the sea, good at sunset.'],
  ],
};
const TRACKS: ActivityLane = {
  label: 'Running tracks',
  pk: 'stadium',
  name: '\\bstadium\\b',
  not: 'skate|arena|gym|restaurant',
};

/** Somewhere near everyone: the connectors run through every town. */
const PATHS: ActivityLane = {
  label: 'Park connectors',
  name: '\\b(park connector|rail corridor|round island route|riverside walk|nature walk)\\b',
  plain: true,
};
/** "Run" means anywhere you can run: a park, a track or a treadmill (founder, 2026-12-26). */
const RUN_PARKS: ActivityLane = {
  label: 'Parks and paths',
  pk: 'park|coast|reserve',
  k: 'park|national_park|hiking_trail',
  name: '\\b(park connector|waterway|reservoir park)\\b',
  not: 'royal|restaurant|car ?park|playground|theme|water ?park|skate|dog run|fitness corner|allotment|business park|industrial',
};
const RUN_GYMS: ActivityLane = {
  label: 'Gyms with treadmills',
  k: 'gym|fitness_center|fitness_centre',
  name: '\\b(activesg gym|anytime fitness|fitness first|gymm?boxx|virgin active|snap fitness)\\b',
  not: 'yoga|pilates|boxing|climb|boulder|crossfit|muay|spin|dance|kids|gymnast|ems|barre|swim',
};

export const ACTIVITIES: readonly Activity[] = [
  // Sport and movement
  { key: 'running', label: 'Running', topic: 'sports_fitness', words: 'runs?|running|jog|jogs|jogging|running routes?|5k|10k|morning run|night run|run club|running clubs?|parkruns?|triathlons?|marathons?|half marathon|spartan( race)?|obstacle (course|race)s?', i: ['running', 'running_clubs'], also: [2], lanes: [PARKRUN, RUN_SPOTS, { label: 'Running shops', name: '\\brunning (company|lab|shop)\\b' }, TRACKS, RUN_PARKS, RUN_GYMS] },
  { key: 'trail_running', label: 'Trail running', topic: 'sports_fitness', words: 'trail runs?|trail running', i: ['trail_running'], also: [2], lanes: [{ label: 'Forest trails', picks: FOREST }, { label: 'Hills', picks: HILLS }, PARKRUN] },
  { key: 'gym', label: 'Gym', topic: 'sports_fitness', words: 'gyms?|work ?outs?|fitness|exercise|training|crossfit|hyrox|gymm?ing|working out|street work ?out', i: ['gym'], lanes: GYM_LANES },
  { key: 'strength', label: 'Strength training', topic: 'sports_fitness', words: 'lifting|weights|powerlifting|weight ?lifting', i: ['strength_training', 'personal_training'], also: [2], lanes: [{ label: 'Strength gyms', n: 'strength' }, { label: 'CrossFit & HYROX', n: 'crossfit' }, CLIMB, { label: 'Personal training', name: '\\bpersonal training\\b' }] },
  { key: 'hiit', label: 'HIIT & boot camps', topic: 'sports_fitness', words: 'hiit|boot ?camps?|f45|spin|spin class(es)?', i: ['hiit', 'boot_camps', 'spin'], also: [2], lanes: [{ label: 'Coached circuits', n: 'circuit' }, { label: 'CrossFit & HYROX', n: 'crossfit' }, FIGHT] },
  { key: 'yoga', label: 'Yoga', topic: 'sports_fitness', words: 'yoga|hot yoga|stretching', i: ['yoga'], also: [2], lanes: [{ label: 'Yoga studios', n: 'yoga' }, { label: 'Aerial', n: 'bounce', not: 'bounce|pole' }, { label: 'Pilates', n: 'reformer' }] },
  { key: 'pilates', label: 'Pilates & barre', topic: 'sports_fitness', words: 'pilates|reformer|barre', i: ['pilates', 'barre'], also: [1], lanes: [{ label: 'Pilates & barre', n: 'reformer' }, { label: 'Yoga', n: 'yoga' }, { label: 'Barre', name: '\\bbarre\\b' }] },
  { key: 'dance_fitness', label: 'Zumba & dance fitness', topic: 'sports_fitness', words: 'zumba|dance fitness', i: ['zumba'], also: [1], lanes: [{ label: 'Dance fitness', name: '\\b(zumba|dance fitness)\\b' }, DANCE] },
  { key: 'tai_chi', label: 'Tai chi & kung fu', topic: 'sports_fitness', words: 'tai ?chi|qi ?gong|kung ?fu|wushu', i: ['tai_chi'], also: [1], lanes: [{ label: 'Tai chi & kung fu', k: 'tai_chi_studio', name: '\\b(tai ?chi (studio|academy|school)|taiji|wushu|wing chun|qi ?gong|kung fu|kungfu)\\b', not: 'noodle|restaurant|tea|canteen|chicken|dim sum|fish|kitchen|huo guo' }, { label: 'Martial arts schools', k: 'martial_arts_club' }, { label: 'Calm parks to practise in', picks: [['Singapore Botanic Gardens', 'Our UNESCO site, open from 5am.'], ['Fort Canning Park', 'Green and quiet early in the morning.'], ['Bishan-Ang Mo Kio Park', 'Open lawns by the river.']] }] },
  { key: 'climbing', label: 'Climbing & bouldering', topic: 'sports_fitness', words: 'climb|climbs|climbing|boulder|bouldering|rock climbing|wall climbing', i: ['climbing', 'indoor_climbing', 'bouldering'], also: [1], lanes: [CLIMB, { label: 'Ropes & heights', picks: [['Mega Adventure', 'Ropes, a zip line and a free fall on Sentosa.'], ['Rainforest Wild Adventure', 'A zoo you climb and scramble through.']], name: '\\bforest adventure\\b' }] },
  { key: 'boxing', label: 'Boxing & Muay Thai', topic: 'sports_fitness', words: 'box|boxing|muay thai|kick ?boxing', i: ['boxing', 'muay_thai'], also: [1], lanes: [FIGHT, GRAPPLE] },
  { key: 'martial_arts', label: 'Martial arts', topic: 'sports_fitness', words: 'martial arts?|bjj|jiu.?jitsu|mma|judo|karate|taekwondo|silat|fencing|kendo|sword fighting|capoeira|self.?defen[cs]e|krav maga|wrestling|aikido', i: ['martial_arts', 'fencing'], lanes: [GRAPPLE, FIGHT, { label: 'Martial arts schools', k: 'martial_arts_club', name: '\\b(judo|karate|taekwondo|aikido|silat|kendo|fencing)\\b' }] },
  { key: 'trampolines', label: 'Trampolines & parkour', topic: 'sports_fitness', words: 'trampolines?|trampoline parks?|parkour|aerial( silks)?|pole dancing|ninja warrior|bouncy castles?|inflatables?', i: ['trampoline_parks', 'parkour'], also: [1], lanes: [{ label: 'Trampolines & aerial', n: 'bounce', name: '\\b(superpark|sky nets|bounc(e|ing|y))\\b' }, CLIMB] },
  { key: 'targets', label: 'Axe throwing & archery', topic: 'sports_fitness', words: 'axe ?throwing|axes|archery|shooting( range)?|paintball|airsoft', i: ['archery', 'axe_throwing'], also: [1], lanes: [TARGETS, LASER] },
  { key: 'racing', label: 'Karting & sim racing', topic: 'sports_fitness', words: 'go ?-?karts?|go ?-?karting|karting|sim racing|racing|f1|motorsport', i: ['go_karting', 'sim_racing', 'motorsport'], also: [1, 2], lanes: [{ ...RACE, ev: 'grand prix' }, { label: 'Downhill rides', name: '\\b(luge|slingshot)\\b' }, VR] },
  { key: 'skating', label: 'Skating', topic: 'sports_fitness', words: 'skat(e|es|ing)|ice ?skating|roller ?(skating|blading)|inline skating|skate ?boarding|skate ?parks?|long ?boarding|ice hockey', i: ['roller_skating', 'ice_skating', 'skateboarding'], also: [1], lanes: [{ label: 'Rinks & parks', not: 'quarry|soccer|fort rd|river green', k: 'skate_park|ice_skating_rink|skating_rink|roller_skating_rink', name: '\\b(ice world|skate ?park|rink|hirollers)\\b', picks: [['Somerset Skate Park', 'Free, central and busy after school.']] }, SKATE] },
  { key: 'snow', label: 'Snow & ice', topic: 'sports_fitness', words: 'snow|ski|skiing|snowboarding|ice', i: [], also: [1], lanes: [{ label: 'Snow & ice', picks: [['TRIFECTA Riders\' Lounge', 'Snow sports in the middle of town.']], name: '\\b(ice world|ski|snow city|snow ?(board|sport)\\w*)\\b', not: 'dance|gift|flower|ice cream|dessert|snow ice|restaurant|bingsu|cafe|beer|frosty|crab|fugu' }, { label: 'Ice baths', n: 'bathhouse' }] },
  { key: 'badminton', label: 'Badminton', topic: 'sports_fitness', words: 'badminton', i: ['badminton'], lanes: [{ label: 'Badminton halls', k: 'badminton_court', name: '\\bbadminton\\b', not: 'fernvale' }, { label: 'Sports halls', picks: [['OCBC Arena', 'Indoor courts at the Sports Hub.'], ['Hougang Sports Centre', 'Indoor courts and a stadium.'], ['Bukit Canberra', 'Courts, a pool and a hawker centre in one place.']] }] },
  { key: 'pickleball', label: 'Pickleball', topic: 'sports_fitness', words: 'pickle ?ball|padel', i: ['pickleball'], also: [1], lanes: [{ label: 'Pickleball & padel', name: '\\b(pickle ?ball|padel)\\b', ev: 'pickleball' }, { label: 'Tennis centres', k: 'tennis_court', name: '\\btennis (centre|hub|arena)\\b' }] },
  { key: 'tennis', label: 'Tennis & squash', topic: 'sports_fitness', words: 'tennis|squash', i: ['tennis', 'squash'], lanes: [{ label: 'Tennis courts', k: 'tennis_court|squash_court', name: '\\btennis\\b', not: 'table tennis' }] },
  { key: 'table_tennis', label: 'Table tennis', topic: 'sports_fitness', words: 'table tennis|ping ?pong', i: ['table_tennis'], lanes: [{ label: 'Table tennis', name: '\\b(table tennis|ping ?pong)\\b' }, { label: 'Sports halls', picks: [['OCBC Arena', 'Indoor halls at the Sports Hub.'], ['Hougang Sports Centre', 'Indoor halls and a stadium.'], ['Bukit Canberra', 'An indoor hall, a pool and a hawker centre in one place.']] }] },
  { key: 'basketball', label: 'Basketball', topic: 'sports_fitness', words: 'basketball|bball|hoops', i: ['basketball'], lanes: [{ label: 'Basketball courts', not: 'badminton', k: 'basketball_court', name: '\\bbasketball\\b' }, { label: 'Sports halls', picks: [['OCBC Arena', 'Indoor courts at the Sports Hub.'], ['Hougang Sports Centre', 'Indoor courts and a stadium.'], ['Bukit Canberra', 'Courts, a pool and a hawker centre in one place.']] }] },
  { key: 'football', label: 'Football & futsal', topic: 'sports_fitness', words: 'football|soccer|futsal|street soccer', i: ['football', 'futsal'], also: [1], lanes: [{ label: 'Futsal & pitches', k: 'soccer_field|sport_field|hockey_field', name: '\\b(futsal|football|soccer|kick ?off|the cage)\\b', not: 'bar|restaurant|pub' }, { label: 'Stadiums', pk: 'stadium', not: 'skate|arena', name: '\\bstadium\\b' }] },
  { key: 'volleyball', label: 'Volleyball & frisbee', topic: 'sports_fitness', words: 'volley ?ball|beach volley ?ball|ultimate|(ultimate )?frisbee|spike ?ball', i: ['volleyball', 'beach_volleyball', 'frisbee'], lanes: [{ label: 'Sand', picks: [['East Coast Park', 'Long, flat sand. Bring your own net or disc.'], ['Changi Beach Park', 'Quiet sand and plenty of space.']], name: '\\b(palawan|siloso|tanjong) beach\\b', not: 'suspension|station' }, { label: 'Big lawns', picks: [['Bishan-Ang Mo Kio Park', 'Open lawns by the river.'], ['West Coast Park', 'A huge field by the sea.'], ['Marina Barrage', 'The grass roof is made for it.']] }, { label: 'Sports halls', picks: [['OCBC Arena', 'Indoor courts at the Sports Hub.'], ['Hougang Sports Centre', 'Indoor courts and a stadium.']] }] },
  { key: 'team_sports', label: 'Netball, hockey & other team sports', topic: 'sports_fitness', words: 'team sports?|netball|floor ?ball|dodge ?ball|captain.?s? ball|tchoukball|hand ?ball|soft ?ball|base ?ball|(touch )?rugby|touch|(street |field )?hockey|cricket|kabaddi|sepak ?takraw|lacrosse', i: [], lanes: [{ label: 'Courts & halls', picks: [['OCBC Arena', 'Indoor courts at the Sports Hub.'], ['Hougang Sports Centre', 'Indoor courts and a stadium.']], name: '\\b(sports? hall|delta sport|netball)\\b' }, { label: 'Pitches', k: 'sport_field|hockey_field', name: '\\b(hockey village|rugby|cricket)\\b', not: 'bar|restaurant|pub|gym|brewing' }] },
  { key: 'gymnastics', label: 'Gymnastics', topic: 'sports_fitness', words: 'gymnastics?|cheer ?(leading)?|tumbling|calisthenics skills', i: [], lanes: [{ label: 'Gymnastics', name: '\\bgymnastics?\\b' }] },
  { key: 'meditation', label: 'Meditation', topic: 'sports_fitness', words: 'meditat(e|ion|ing)|mindful(ness)?|sound (baths?|healing)|breath ?work|retreats?', i: [], also: [1], lanes: [{ label: 'Meditation', name: '\\bmeditation\\b|\\bzen academy\\b|\\bsound (bath|heal)' }, { label: 'Yoga', name: '\\byoga\\b' }] },
  { key: 'bowling', label: 'Bowling', topic: 'games_hobbies', words: 'bowl|bowling|lawn bowls?|lawn bowling|petanque', i: ['bowling'], also: [1, 2], lanes: [BOWL, POOL_TABLES, ARCADE] },
  { key: 'pool_tables', label: 'Pool & snooker', topic: 'games_hobbies', words: 'pool|billiards?|snooker|8 ball', i: ['billiards'], also: [1, 2], lanes: [POOL_TABLES, BOWL, { label: 'Darts', name: '\\bdarts?\\b' }] },
  { key: 'darts', label: 'Darts', topic: 'games_hobbies', words: 'darts?', i: ['darts'], also: [1, 2], lanes: [{ label: 'Darts', name: '\\bdarts?\\b' }, POOL_TABLES, TARGETS] },
  { key: 'golf', label: 'Golf & driving range', topic: 'sports_fitness', words: 'golf|driving ranges?|golfing', i: ['driving_range'], also: [0], lanes: [MINIGOLF, { label: 'Driving ranges', k: 'driving_range', name: '\\b(driving range|golf range|indoor golf|golf simulator)\\b' }, { label: 'Courses', k: 'golf_course', pk: 'golf' }] },
  { key: 'mini_golf', label: 'Mini golf', topic: 'sports_fitness', words: 'mini ?-?golf|crazy golf|putt putt', i: ['mini_golf'], also: [1, 2], lanes: [MINIGOLF, BOWL, TARGETS] },
  { key: 'swimming', label: 'Swimming', topic: 'sports_fitness', words: 'swim|swims|swimming|(swimming |public )pools?|pool day|water ?parks?|slides|water polo|(synchroni[sz]ed|artistic) swimming|aqua(robics| fitness)', i: ['swimming'], lanes: [SLIDES, POOLS, { label: 'By the sea', picks: COAST.slice(0, 4) }] },
  { key: 'watersports', label: 'Kayaking & water sports', topic: 'sports_fitness', words: 'kayak|kayaks|kayaking|canoe|canoeing|sup|paddle ?boarding|stand.?up paddl(e|ing)|sailing|wake ?boarding|wake ?surfing|surfing|water ?sports?|dragon boat(ing)?|rowing|canoe polo|jet ?ski(ing)?|banana boat', i: ['kayaking', 'canoeing', 'dragon_boating', 'paddleboarding', 'sailing', 'wakeboarding'], lanes: [{ label: 'Guided paddles', ev: 'kayak|dragon boat' }, WATER, { label: 'Where to launch', picks: [['Kallang Water Sports Centre', 'Rent a kayak close to town.'], ['MacRitchie Reservoir Park', 'Kayaks on the reservoir.'], ['Lower Seletar Reservoir Park', 'Wide water and very few people.']] }] },
  { key: 'diving', label: 'Diving & snorkelling', topic: 'sports_fitness', words: 'dive|diving|scuba( diving)?|snorkel(l?ing)?|free ?diving', i: ['snorkelling', 'scuba'], also: [2], lanes: [{ label: 'Dive centres', k: 'scuba_diving_center|scuba_diving_instruction|diving_center|diving_instruction', name: '\\b(scuba|div(e|ers|ing)|freediv\\w*)\\b', not: 'dive bar|restaurant' }, { label: 'Try it in a pool', picks: [['Adventure Cove Waterpark', 'Snorkel over a made reef, with real fish.']] }, WATER] },
  { key: 'fishing', label: 'Fishing & prawning', topic: 'outdoors', words: 'fish|fishing|prawning|prawn', i: ['fishing'], lanes: [{ label: 'Prawning & fishing ponds', k: 'fishing|fishing_club|fishing_charter', name: '\\b(prawning|fishing (pond|village|spot|jetty)|longkang)\\b', not: 'fishing gear' }, { label: 'Jetties & ponds', picks: [['Pasir Ris Town Park', 'A fishing pond in the middle of the park.'], ['Bedok Reservoir Park', 'Fishing decks around the water.'], ['Lower Seletar Reservoir Park', 'A long fishing jetty.'], ['Woodlands Waterfront Park', 'A long jetty facing Johor.']] }] },
  { key: 'thrills', label: 'Thrills', topic: 'games_hobbies', words: 'thrills?|rage ?rooms?|smash ?rooms?|break(ing)? things|smash(ing)? things|adrenaline|adventures?|sky ?diving|indoor sky ?diving|bungee( jump(ing)?)?|zip ?lines?|zip ?lining|luge', i: ['indoor_skydiving'], lanes: [{ label: 'Heights & speed', name: '\\b(ifly|bungy|bungee|megazip|mega ?zip|luge|slingshot|skyhelix|sky nets|jomando|forest adventure)\\b', picks: [['The Fragment Room', 'Pay to smash things.'], ['Mega Adventure', 'Ropes, a zip line and a free fall on Sentosa.'], ['Universal Studios Singapore', 'Battlestar Galactica is the one to queue for.']] }, RACE, { label: 'Trampolines', n: 'bounce', not: 'pole|dance' }, VR, TARGETS] },
  { key: 'theme_parks', label: 'Theme parks', topic: 'games_hobbies', words: 'theme ?parks?|amusement parks?|rides|uss|roller ?coasters?', i: ['theme_parks'], also: [1], lanes: [{ label: 'Theme parks', picks: [['Universal Studios Singapore', 'Battlestar Galactica is the one to queue for.'], ['Adventure Cove Waterpark', 'Slides, and snorkelling with fish.'], ['Mega Adventure', 'Ropes, a zip line and a free fall on Sentosa.'], ['Rainforest Wild Adventure', 'A zoo you climb and scramble through.']], name: '\\b(luge|megazip|skyhelix|slingshot|wild wild wet)\\b', ev: 'horror nights|spooktacular' }, SLIDES] },
  { key: 'watch_sport', label: 'Watching live sport', topic: 'sports_fitness', words: 'watch(ing)? (live )?(sports?|football|soccer|a match|the match|f1)|live sports?|matches', i: ['watching_sport'], lanes: [{ label: 'Coming up', ev: 'grand prix|pickleball open|marathon|sports day' }, { label: 'Stadiums', pk: 'stadium', name: '\\bstadium\\b', not: 'skate' }] },
  { key: 'wellness', label: 'Spas & ice baths', topic: 'sports_fitness', words: 'hot springs?|spas?|massages?|saunas?|ice baths?|cold plunge|onsen|jjimjilbang|wellness|relax(ing)?|recovery', i: ['saunas', 'spas'], also: [3], lanes: [{ label: 'Onsen & ice baths', n: 'bathhouse' }, { label: 'Spas', k: 'spa|day_spa', name: '\\b(spa|massage)\\b', not: 'spaghetti|space|beauty school' }, { label: 'Hot springs', picks: [['Sembawang Hot Spring Park', 'Soak your feet for free, or cook an egg.']] }, { label: 'Hot yoga', name: '\\b(hot (yoga|wellness)|lava hot)\\b' }] },

  // Outdoors
  { key: 'hiking', label: 'Hiking', topic: 'outdoors', words: 'hik(e|es|ing)|trek(king)?|trails?|nature walks?|forest( walks?)?', i: ['hiking', 'guided_nature_walks'], lanes: [NATURE, GUIDED, { label: 'Ridges & coast', picks: [['Henderson Waves', 'A wooden wave 36 metres above the road.'], ...HILLS, ['Coney Island Park', 'Wild, sandy and hardly built on.'], ['Pulau Ubin', 'A bumboat to what Singapore used to look like.']] }, { label: 'Stories on foot', picks: [['Bukit Timah Railway Station', 'The old station on the Rail Corridor.'], ['Bukit Brown Cemetery', 'Overgrown tombs and a lot of history.'], ['Bukit Timah Kampong Life Trail', 'Where the villages used to be.']] }] },
  { key: 'walks', label: 'Walks', topic: 'outdoors', words: 'walks?|walking|a walk|stroll(ing)?|evening walk|night walk|park connectors?|boardwalks?|reservoirs?', i: ['park_connectors', 'reservoir_walks', 'mangroves'], lanes: [PATHS, { label: 'By the water', picks: WATERSIDE }, { label: 'Mangroves & marsh', picks: [['Sungei Buloh Wetland Reserve', 'Crocodiles, mudskippers and migratory birds.'], ['Chek Jawa', 'Six habitats on one boardwalk, on Pulau Ubin.'], ['Kranji Marshes', 'Freshwater marsh, best early.'], ['Hampstead Wetlands Park', 'A small pond hidden near Seletar Aerospace.']] }, TRAILS, { label: 'City walks', picks: [['Fort Canning Park', 'Green steps above the city, and that tree tunnel.'], ['Civic District', 'Old Singapore, all in one loop.'], ['Joo Chiat/Katong', 'Painted shophouses and good food.'], ['Singapore Botanic Gardens Learning Forest', 'Walk through the treetops for free.']] }] },
  { key: 'cycling', label: 'Cycling', topic: 'outdoors', words: 'cycl(e|es|ing)|bikes?|biking|bike rides?|night cycling|mountain biking|bmx|bicycle|bike rental|road (cycling|bikes?)|brompton|fixie', i: ['cycling', 'night_cycling', 'bmx'], also: [3, 4], lanes: [PATHS, { label: 'Good rides', ev: 'brompton', picks: [['East Coast Park', 'Flat, by the sea, and bikes for rent.'], ['Pulau Ubin', 'Rent a bike by the jetty and get lost.'], ['Coney Island Park', 'Sandy, shady and wild.'], ['Punggol Waterway Park', 'Joins up with Coney Island.'], ['Changi Beach Park', 'Quiet road, planes overhead.'], ['Jurong Lake Gardens', 'Loop the lake.'], ['Marina Barrage', 'Join the loop around the bay from here.']] }, { label: 'Mountain biking', k: 'mountain_bike_trail', picks: [['Chestnut Nature Park', 'Separate trails for hikers and mountain bikes.']] }, { label: 'Bike rental', k: 'bike_rental', name: '\\b(go ?cycling|bicycle hut|bike (rental|stop))\\b' }, { label: 'Bike cafes', name: '\\b(wheelers|willow. bike)\\b' }] },
  { key: 'beach', label: 'Beach', topic: 'outdoors', words: 'beach(es)?|a beach|beach day|the beach|sea|seaside|swim in the sea', i: ['beach'], also: [2], lanes: [{ label: 'Quiet sand', picks: COAST, pk: 'coast' }, { label: 'Sentosa', plain: true, k: 'beach', name: '\\b(palawan|siloso|tanjong) beach\\b', not: 'suspension|station|club|bar|villa|restaurant|surau|road|hotel|resort|by the beach' }, WATER] },
  { key: 'islands', label: 'Island day trips', topic: 'outdoors', words: 'islands?|island hopping|day trips?|ferry|pulau', i: ['island_trips'], lanes: [{ label: 'Islands', picks: [['Pulau Ubin', 'A bumboat to what Singapore used to look like.'], ['Kusu Island', 'A ferry ride away, with lagoons and a temple.'], ['Chek Jawa', 'Six habitats on one boardwalk, on Pulau Ubin.'], ['Coney Island Park', 'An island you can walk onto.'], ['Fort Siloso', 'Guns, tunnels and a walk in the treetops.']], name: '\\blazarus\\b' }, { label: 'Paddles', ev: 'ubin' }] },
  { key: 'sunset', label: 'Sunset & skyline', topic: 'outdoors', words: 'sunsets?|sunrises?|views?|sky ?line|nice views?|rooftops?|city lights|look ?outs?', i: ['sunrise_sunset', 'skyline_views'], lanes: [{ label: 'Views', picks: VIEWS }, { label: 'By the sea', picks: [['Changi Point Promenade', 'A boardwalk over the sea, quiet at sunset.'], ['Bukit Chermin Boardwalk', 'Over the sea, below old black-and-white houses.'], ['Labrador Nature Reserve', 'Short, by the sea, good at sunset.'], ['Changi Beach Park', 'The side for sunrise.'], ['Woodlands Waterfront Park', 'A long jetty facing Johor.']] }, { label: 'On the water', ev: 'cityscape|\\bi light' }] },
  { key: 'stargazing', label: 'Stargazing', topic: 'outdoors', words: 'stars?|star ?gazing|astronomy|telescopes?|planetarium', i: ['stargazing'], lanes: [{ label: 'Observatories', n: 'stars', ev: 'stargazing|observatory', picks: [['Singapore Science Centre', 'Its observatory opens to the public some evenings.']] }, { label: 'Darker spots', picks: [['Marina Barrage', 'Open sky, lights behind you.'], ['Changi Beach Park', 'Open sky over the sea.'], ['Pulau Ubin', 'About as dark as it gets here.']] }] },
  { key: 'bbq', label: 'Barbecue', topic: 'outdoors', words: 'bbqs?|barbecues?|barbeques?|bbq pits?|barbecue pits?|grilling', i: [], lanes: [{ label: 'Parks with pits to book', plain: true, name: '^(pasir ris park|sembawang park)$', picks: [['East Coast Park', '74 pits along the beach. Book one with NParks first.'], ['Pasir Ris Park', '65 pits by the sea. Book one with NParks first.'], ['Changi Beach Park', '20 pits by the sand. Book one with NParks first.'], ['West Coast Park', 'Pits near the sea. Book one with NParks first.'], ['Sembawang Park', '10 pits by the shore. Book one with NParks first.'], ['Labrador Nature Reserve', 'A few pits near the water. Book one with NParks first.']] }, { label: 'Grill it at the table', plain: true, name: '\\b(korean bbq|bbq (buffet|house|restaurant)|barbe[cq]ue (buffet|house|restaurant)|mookata|yakiniku|charcoal bbq)\\b', not: 'pte|catering|supplies|pit rental|wholesale' }] },
  { key: 'picnic', label: 'Picnic', topic: 'outdoors', words: 'picnics?|picnicking', i: ['picnics'], also: [2, 3], lanes: [{ label: 'Good grass', picks: [['Marina Barrage', 'The grass roof, with a skyline.'], ['Singapore Botanic Gardens', 'Shade, swans and lawns.'], ['Bishan-Ang Mo Kio Park', 'Open lawns by the river.'], ['Fort Canning Park', 'Slopes to sit on, right in town.'], ['Jurong Lake Gardens', 'Lakeside grass and a big playground.'], ['HortPark', 'Quiet lawns between gardens.'], ['West Coast Park', 'A huge field by the sea.'], ['East Coast Park', 'Sea breeze and barbecue pits.'], ['Changi Beach Park', 'Barbecue pits by the sand.']] }, { label: 'Parks', pk: 'park|garden|coast', not: 'fitness corner|allotment|playground|mscp' }, { label: 'Bakeries for the basket', ...{ k: BAKERY.k!, name: BAKERY.name!, indie: true, not: BAKERY.not! } }, GARDENS] },
  { key: 'kites', label: 'Kite flying', topic: 'outdoors', words: 'kites?|kite flying|fly a kite', i: ['kite_flying'], lanes: [{ label: 'Open sky', picks: [['Marina Barrage', 'The place for it. Go before sunset.'], ['West Coast Park', 'A huge field by the sea.'], ['East Coast Park', 'Steady wind off the sea.'], ['Punggol Waterway Park', 'Open grass by the water.']], ev: 'kite' }] },
  { key: 'camping', label: 'Camping', topic: 'outdoors', words: 'camp|camping|glamping|tents?', i: [], also: [1], lanes: [{ label: 'Campsites', picks: [['East Coast Park', 'Pitch a tent by the sea with an NParks permit.'], ['West Coast Park', 'Camp by the sea with an NParks permit.'], ['Pulau Ubin', 'The rustic one.']] }, { label: 'Beaches', picks: COAST.slice(0, 2) }] },
  { key: 'wildlife', label: 'Wildlife & birds', topic: 'outdoors', words: 'wild ?life|birds?|bird ?watching|birding|otters?|animals?|zoos?|safari|insects?|butterfl(y|ies)', i: ['birdwatching', 'wildlife', 'nature_photography'], lanes: [ANIMALS, { label: 'In the wild', picks: [['Sungei Buloh Wetland Reserve', 'Crocodiles, mudskippers and migratory birds.'], ['Kranji Marshes', 'Freshwater marsh, best early.'], ['Bishan-Ang Mo Kio Park', 'Follow the river, with otters if you are lucky.'], ['Tampines Eco Green', 'Grassland, dragonflies and few people.'], ['Chek Jawa', 'Six habitats on one boardwalk, on Pulau Ubin.'], ['Singapore Botanic Gardens Learning Forest', 'Walk through the treetops for free.']] }, GUIDED, { label: 'Butterflies', name: '\\bbutterfly\\b' }] },
  { key: 'aquarium', label: 'Aquariums', topic: 'outdoors', words: 'aquariums?|fish tanks?|oceanarium|sea ?life', i: ['aquariums'], also: [1], lanes: [{ label: 'Aquariums', picks: [['Singapore Oceanarium', 'The old S.E.A. Aquarium, grown much bigger.'], ['River Wonders', 'Pandas and giant river fish.']], name: '\\b(oceanarium|goldfish palace|ocean dome|flooded forest)\\b' }, { label: 'Turtles', picks: [['The Live Turtle and Tortoise Museum', 'Exactly what it says.']] }] },
  { key: 'gardens', label: 'Gardens & plants', topic: 'outdoors', words: 'gardens?|plants?|gardening|flowers?|botanic gardens?|orchids?|terrariums?|nurser(y|ies)|community gardens?', i: ['botanic_gardens', 'gardening', 'plants'], also: [2], lanes: [GARDENS, { label: 'Plant shops', name: '\\b(terrariums?|succulents?|nursery|orchid garden|garden cent(re|er))\\b', not: 'school|kids|childcare|hotel|national' }, FARMS, { label: 'Grow your own', pk: 'allotment' }] },
  { key: 'farms', label: 'Farm visits', topic: 'outdoors', words: 'farms?|farm visits?|kranji( countryside)?', i: ['farm_visits'], also: [1], lanes: [FARMS, { label: 'Around Kranji', picks: [['Sungei Buloh Wetland Reserve', 'Crocodiles, mudskippers and migratory birds.'], ['Kranji Marshes', 'Freshwater marsh, best early.'], ['Kranji War Memorial', 'Rows of white stone on a hill.']] }] },
  { key: 'dogs', label: 'Dog walks & pets', topic: 'outdoors', words: 'dogs?|dog ?walks?|dog walking|dog (runs?|parks?)|pets?|puppy', i: ['dog_walks', 'pets'], also: [1, 2], lanes: [{ label: 'Dog runs', k: 'dog_park', name: '\\bdog (run|track|park)\\b', picks: [['Bishan-Ang Mo Kio Park', 'Has a dog run, and a river to walk along.'], ['West Coast Park', 'Has a dog run by the sea.'], ['Tiong Bahru Park', 'A small, friendly neighbourhood park.'], ['East Coast Park', 'Long, breezy and dog-friendly on a leash.']] }, { label: 'Animal cafes', n: 'animalcafe' }, { label: 'Horses', n: 'horse' }] },
  { key: 'geocaching', label: 'Treasure hunts', topic: 'outdoors', words: 'geo ?caching|treasure hunts?|scavenger hunts?|amazing race', i: ['geocaching'], also: [2], lanes: [{ label: 'Hunts & escapes', ...{ n: 'escape', pk: 'escape_room', picks: ESCAPE.picks! } }, { label: 'Good places to hunt', picks: [['Fort Canning Park', 'Tunnels, gates and corners to hide things in.'], ['Civic District', 'Old Singapore, all in one loop.'], ['Pulau Ubin', 'A bumboat to what Singapore used to look like.'], ['Changi Murals', 'Find them all.']] }, TRAILS] },
  { key: 'horses', label: 'Horse riding', topic: 'sports_fitness', words: 'horses?|horse ?(back )?riding|pony|ponies|polo', i: [], lanes: [{ label: 'Stables', n: 'horse' }] },

  // Food and drink
  { key: 'cafes', label: 'Cafe hopping', topic: 'food', words: 'cafes?|cafe ?-?hopping|cafe ?-?hop|cafes? hopping|nice cafes?|aesthetic cafes?', i: ['cafe_hopping'], lanes: [ODD_CAFE, ROAST, TEA, BAKERY, ICE, SMALL_CAFE] },
  { key: 'coffee', label: 'Coffee', topic: 'food', words: 'coffee|speciality coffee|kopi|espresso|filter coffee|coffee brewing|latte art|barista( class)?|home brewing', i: ['specialty_coffee'], lanes: [ROAST, { label: 'Specialty coffee', name: '\\b(speciality|specialty) coffee|\\bbrew(s|ing|ers?)?\\b', indie: true, not: 'beer|brewery|brewerkz|bar' }, { label: 'Old-school kopi', name: '\\b(heap seng leong|chin mee chin|tong ah|ya hua|coffee ?shop)\\b' }, SMALL_CAFE] },
  { key: 'tea', label: 'Tea & matcha', topic: 'food', words: 'tea|matcha|tea tasting|high tea|afternoon tea|tea ?houses?|tea appreciation|tea ceremony', i: ['tea_tasting'], also: [2], lanes: [TEA, { label: 'Tea rooms', name: '\\b(high tea|afternoon tea|tea ?room)\\b', not: 'hong ?kong' }, { label: 'Bubble tea', k: 'bubble_tea_shop', indie: true }] },
  { key: 'bubble_tea', label: 'Bubble tea', topic: 'food', words: 'bubble tea|bub+[ae]?l+e? ?tea|boba|bbt|milk tea', i: ['bubble_tea'], also: [2], lanes: [{ label: 'Smaller bubble tea shops', k: 'bubble_tea_shop', indie: true, not: 'cafe|饭|肉|tea ?house' }, { label: 'The big names', k: 'bubble_tea_shop' }, TEA] },
  { key: 'brunch', label: 'Brunch', topic: 'food', words: 'brunch|breakfast|brekkie', i: ['brunch'], lanes: [{ label: 'Brunch places', k: 'breakfast_and_brunch_restaurant', name: '\\b(brunch|eggs?|pancakes?|bagels?)\\b', indie: true, not: 'noodle' }, ROAST, BAKERY, ODD_CAFE] },
  { key: 'hawker', label: 'Hawker food', topic: 'food', words: 'hawkers?|hawker (food|centres?|hopping|trails?|dinner|lunch)|cheap (eats|food)|local food|makan|street food', i: ['hawker_hunting', 'hawker_trails', 'cheap_eats', 'local_cuisine'], lanes: [HAWKER, { label: 'Food festivals', ev: 'food festival|hawker festival|bazaar' }, { label: 'Local favourites', name: '\\b(laksa|chicken rice|bak kut teh|satay|nasi lemak|carrot cake|hokkien mee|char kway teow|rojak|popiah)\\b', indie: true, not: 'catering' }, PRATA] },
  { key: 'desserts', label: 'Desserts', topic: 'food', words: 'desserts?|dessert ?hopping|sweets?|ice cream|gelato|bingsu|cakes?|tau ?huay?|bean ?curd|soya ?bean( curd)?|douhua|tang ?yuan|tang ?shui|ice kachang|chendol|chocolate|waffles?', i: ['desserts', 'dessert_hopping'], lanes: [LOCAL_SWEET, ICE, DESSERT, CHOC, BAKERY] },
  { key: 'bakeries', label: 'Bakeries', topic: 'food', words: 'baker(y|ies)|bread|croissants?|pastr(y|ies)|sourdough', i: ['bakeries'], lanes: [BAKERY, { label: 'Old-school confectioneries', name: '\\bconfectioner(y|ies)\\b', indie: true }, { label: 'Doughnuts & bagels', k: 'donut_shop|bagel_shop', indie: true }] },
  { key: 'supper', label: 'Supper', topic: 'food', words: 'suppers?|late ?-?night (food|supper|eats)|midnight food', i: ['supper'], lanes: [PRATA, { label: 'Hawker centres open late', picks: [['Chomp Chomp Food Centre', 'Best after dark, with satay smoke.'], ['Newton Food Centre', 'Lively late. Check prices first.'], ['Lau Pa Sat', 'Satay Street comes out at night.'], ['East Coast Lagoon Food Village', 'Satay a few steps from the beach.'], ['Changi Village Hawker Centre', 'Nasi lemak, then the boardwalk.']] }, PORRIDGE, STEAM, DESSERT] },
  { key: 'markets', label: 'Markets', topic: 'food', words: 'markets?|wet markets?|farmers.? markets?|flea markets?|night markets?|pasar malams?|bazaars?|craft (fairs?|markets?)', i: ['wet_markets', 'farmers_markets', 'flea_markets', 'craft_fairs'], also: [2], lanes: [MARKETS, { label: 'Wet markets', picks: [['Tekka Centre', 'Indian food downstairs, a wet market beside it.'], ['Tiong Bahru Market', 'Breakfast here, then walk the estate.'], ['Geylang Serai Market', 'Malay food and spices, all year.'], ['Chinatown Complex Market and Food Centre', 'The biggest one, all kinds of everything.'], ['Kebun Baru Market and Food Centre', 'A neighbourhood market with songbirds nearby.']], name: '\\bmarket and food centre\\b' }, VINTAGE] },
  { key: 'food_festivals', label: 'Food festivals', topic: 'food', words: 'food (festivals?|fairs?|events?)', i: ['food_festivals'], also: [1, 2], lanes: [{ label: 'Food festivals', ev: 'food festival|hawker festival|bazaar|cocktail festival' }, MARKETS, HAWKER] },
  { key: 'eating_out', label: 'New restaurants', topic: 'food', words: 'eat|eating|eating out|dinner|lunch|food|restaurants?|new restaurants?|group dinners?|date nights?|try new food|food ?-?(hunt|hunting|hopping|trails?)|foodie', i: ['trying_restaurants', 'group_dinners'], lanes: [RARE, STEAM, { label: 'Hawker centres', picks: HAWKER.picks! }, PRATA, { label: 'Eat among plants', picks: [['Open Farm Community', 'Eat next to the garden it came from.'], ['Bollywood Farms', 'A farm in Kranji where you can eat what grows.']] }, { label: 'Theme restaurants', k: 'theme_restaurant', indie: true, not: 'legendary' }] },
  { key: 'cooking', label: 'Cooking & baking classes', topic: 'food', words: 'cook|cooking|bake|baking|(cooking|baking) class(es)?', i: ['cooking', 'cooking_classes', 'baking'], also: [1], lanes: [CLASS_COOK, CRAFT] },

  // Making and art
  { key: 'pottery', label: 'Pottery', topic: 'arts_culture', words: 'pottery|ceramics?|clay|wheel throwing|pottery (class(es)?|painting|workshops?)', i: ['pottery', 'wheel_throwing', 'pottery_painting'], also: [1], lanes: [CLAY, CRAFT] },
  { key: 'crafts', label: 'Craft workshops', topic: 'arts_culture', words: 'crafts?|craft workshops?|workshops?|make something|diy|handmade|leather ?craft|jewell?ery( making)?|candle making|perfume( making)?|tufting|rug making|wood ?working|scrap ?booking|bookbinding|resin( art)?|soap making|terrarium making', i: ['crafts', 'diy_projects', 'leathercraft', 'jewellery', 'candles_perfume', 'upcycling', 'origami'], lanes: [CRAFT, CLAY, ART, CLASS_COOK, MAKER_SPACE] },
  { key: 'yarn', label: 'Sewing & crochet', topic: 'arts_culture', words: 'crochet|knitting|sewing|sew|yarn|embroidery|fabrics?', i: ['crochet_knitting', 'sewing'], also: [1, 2], lanes: [{ label: 'Yarn & fabric', k: 'fabric_store', name: '\\b(yarn|knit\\w*|crochet|sewing|batik|textiles?|craft ?assembly)\\b' }, CRAFT, MAKER_SPACE] },
  { key: 'art', label: 'Painting & drawing', topic: 'arts_culture', words: 'art|arts|paint|painting|draw|drawing|sketch(ing)?|art ?jam(ming)?|life drawing|calligraphy|chinese (brush )?painting|urban sketching', i: ['art', 'art_jamming', 'life_drawing', 'painting', 'calligraphy', 'chinese_brush'], also: [2, 3, 4], lanes: [ART, { label: 'Art schools', k: 'art_school', not: 'kids|children|tuition|dance' }, GALLERY, ART_SHOW, CLAY] },
  { key: 'zines', label: 'Zines & printmaking', topic: 'arts_culture', words: 'zines?|riso(graph)?|print ?making|print', i: ['zines'], also: [1], lanes: [{ label: 'Print', ev: 'riso|print show', picks: [['STPI', 'Print and paper, by artists working there.']], name: '\\b(riso|letterpress|print ?making)\\b' }, BOOKSHOPS] },
  { key: 'models', label: 'Model kits & LEGO', topic: 'games_hobbies', words: 'lego|bricks?|model (kits?|building)|gunpla|gundam|warhammer|miniatures?|model trains?|rc (cars?|planes?)|remote control cars?|drones?|dioramas?', i: ['model_building', 'building_bricks'], also: [2], lanes: [{ label: 'Model & hobby shops', k: 'hobby_shop', name: '\\b(hobby|gundam|gunpla|warhammer|games workshop|hammerhouse|models? kits?)\\b' }, { label: 'Bricks', name: '\\b(lego|bricks? world)\\b' }, COLLECT] },
  { key: 'photography', label: 'Photography', topic: 'arts_culture', words: 'photos?|photography|photo ?walks?|night photography|photo ?booths?|take (nice )?(photos|pictures)|instagram(mable)?( spots?)?|content( creation)?|film (photography|cameras?)|videography|film ?making|vlog(ging)?|podcast(ing|s)?', i: ['photography', 'film_photography', 'night_photography', 'photo_booths', 'content_creation'], also: [1], lanes: [{ label: 'Good to shoot', picks: [['Henderson Waves', 'A wooden wave 36 metres above the road.'], ['Pinnacle@Duxton', 'A public block with a skybridge on the 50th floor.'], ['Fort Canning Park', 'Green steps above the city, and that tree tunnel.'], ['Joo Chiat/Katong', 'Painted shophouses and good food.'], ['The Interlace', 'Blocks stacked like toy bricks.'], ['Changi Murals', 'Old Singapore on a wall.'], ['Library@Orchard', 'All curved shelves, in the middle of Orchard.'], ['Gardens by the Bay', 'The Supertrees are free to walk under.']] }, { label: 'Photo booths', name: '\\b(photo ?booths?|photomatic|life ?4 ?cuts?|4 ?cuts?|self.?photo|photoism|photogray|picky ?pic\\w*)\\b' }, { label: 'Cameras & film', n: 'filmcam', k: 'camera_and_photography_store|photography_museum', picks: [['Objectifs', 'Photography and film in an old chapel.']], not: 'enterprise|hospital' }, { label: 'On now', ev: 'photography|\\bi light|light to night' }, { label: 'After dark', picks: [['Marina Barrage', 'Skyline, sea wind and a big green roof.'], ['Merlion Park', 'Touristy, and still good after dark.'], ['Clifford Pier', 'Old pier, new skyline.']] }] },

  // Culture and exploring
  { key: 'museums', label: 'Museums', topic: 'arts_culture', words: 'museums?', i: ['museums'], lanes: [MUSEUM, BIG_MUSEUM, ART_SHOW, { label: 'More museums', pk: 'museum' }] },
  { key: 'galleries', label: 'Galleries & exhibitions', topic: 'arts_culture', words: 'galler(y|ies)|art galler(y|ies)|exhibitions?|art shows?|exhibits?', i: ['galleries', 'exhibitions'], lanes: [ART_SHOW, GALLERY, { label: 'The big ones', picks: [['National Gallery Singapore', 'Two old court buildings full of Southeast Asian art.'], ['ArtScience Museum', 'Shows that change, and rooms that glow.'], ['Institute of Contemporary Arts Singapore', 'Free shows inside LASALLE.'], ['NUS Museum', 'Free, and never crowded.']] }] },
  { key: 'heritage', label: 'Heritage walks', topic: 'arts_culture', words: 'heritage( walks?| trails?)?|history|old singapore|historical( places)?|walking tours?', i: ['heritage_walks'], lanes: [TRAILS, WAR, { label: 'Old corners', picks: [['Joo Chiat/Katong', 'Painted shophouses and good food.'], ['Katong Antique House', 'A Peranakan collector’s house. Call first.'], ['Civic District', 'Old Singapore, all in one loop.'], ['Japanese Cemetery Park', 'One of the calmest corners in the city.']] }] },
  { key: 'war_history', label: 'War history', topic: 'arts_culture', words: 'war( history)?|ww2|world war( 2| two)?|bunkers?|forts?', i: ['war_history'], lanes: [WAR, { label: 'War museums', name: '\\b(battlebox|air raid|naval base|civil defence)\\b' }] },
  { key: 'chinatown', label: 'Chinatown', topic: 'arts_culture', words: 'china ?town', i: ['chinatown'], lanes: [{ label: 'See', picks: [['Buddha Tooth Relic Temple and Museum', 'Go up to the roof garden.'], ['Sri Mariamman Temple', 'The oldest Hindu temple here.'], ['Chinatown Heritage Centre', 'How people lived, eight to a room.'], ['Pearl\'s Hill City Park', 'A hill in Chinatown that nobody climbs.'], ['Kreta Ayer Square', 'Sit down and watch the chess players.']] }, { label: 'Eat', picks: [['Maxwell Food Centre', 'Chinatown’s busiest, and worth the queue.'], ['Chinatown Food Street', 'Smith Street, under one long glass roof.'], ['Tea Chapter', 'Learn to brew it properly, on floor cushions.']], name: '\\bchinatown (complex|zhong|seafood)' }, { label: 'Shop & celebrate', ev: 'chinatown', name: '\\bchinatown\\b' }] },
  { key: 'little_india', label: 'Little India', topic: 'arts_culture', words: 'little india|serangoon road|tekka', i: ['little_india'], lanes: [{ label: 'See', picks: [['Little India', 'Go on a Sunday evening for the full thing.'], ['Sri Veeramakaliamman Temple', 'Every inch of the roof is carved.'], ['Indian Heritage Centre', 'Four floors behind a glowing glass wall.'], ['Sakya Muni Buddha Gaya Temple', 'A 15-metre Buddha and a thousand lights.']] }, { label: 'Eat', picks: [['Tekka Centre', 'Indian food downstairs, a wet market beside it.']], name: '\\b(banana leaf apolo|komala|little india)\\b', not: 'pawn' }, { label: 'Celebrate', ev: 'deepavali|pongal|thaipusam' }] },
  { key: 'kampong_gelam', label: 'Kampong Gelam', topic: 'arts_culture', words: 'kampong (gelam|glam)|haji lane|arab street|bugis', i: ['kampong_gelam'], lanes: [{ label: 'See', picks: [['Sultan Mosque', 'The golden dome over Arab Street.'], ['Malay Heritage Centre', 'The old palace. Check what is open.'], ['Hajjah Fatimah Mosque', 'The mosque with a leaning tower.'], ['Bras Basah.Bugis', 'Museums, old schools and street art.']] }, { label: 'Do', picks: [['Crafune Haji Lane', 'Make a bag or a rug in an afternoon.'], ['Wardah Books', 'Islamic books in a shophouse on Bussorah Street.']] }, { label: 'Eat & celebrate', ev: 'kampong glam', name: '\\b(arab street|haji lane|kampong gl?ea?m|kampong glam|zam zam|bussorah)\\b' }] },
  { key: 'katong', label: 'Katong & Joo Chiat', topic: 'arts_culture', words: 'katong|joo chiat|east coast road|peranakan( houses)?', i: ['katong'], lanes: [{ label: 'See', picks: [['Joo Chiat/Katong', 'Painted shophouses and good food.'], ['Katong Antique House', 'A Peranakan collector’s house. Call first.'], ['Sri Senpaga Vinayagar Temple', 'Golden roof, old roots.'], ['Peranakan Museum', 'Beads, porcelain and very serious weddings.']] }, { label: 'Eat', picks: [['Dunman Food Centre', 'Two floors of neighbourhood stalls.'], ['Haig Road Market and Cooked Food Centre', 'Putu piring next door.']], name: '\\b(katong|joo chiat)\\b.*\\b(laksa|cafe|bakery|confectionery|kitchen|restaurant|eating)\\b|\\blaksa\\b.*\\bkatong\\b|birds of paradise' }, { label: 'Do', name: '\\b(katong|joo chiat)\\b', not: 'pawn|clinic|dental|tuition|florist|flower' }] },
  { key: 'civic', label: 'Civic District', topic: 'arts_culture', words: 'civic district|city hall|padang', i: ['civic_district'], lanes: [{ label: 'See', picks: [['National Gallery Singapore', 'Two old court buildings full of Southeast Asian art.'], ['Asian Civilisations Museum', 'Shipwreck treasure by the river.'], ['Civic District', 'Old Singapore, all in one loop.'], ['Armenian Church', 'The oldest church in Singapore.'], ['Victoria Theatre', 'A clock tower with a concert hall inside.'], ['St Andrew\'s Cathedral', 'White walls in the middle of town.'], ['CHIJMES', 'An old convent, now full of tables.'], ['Raffles Hotel', 'Walk the courtyards. The peanuts are optional.']] }, { label: 'On now', ev: 'light to night|louvre|fringe' }] },
  { key: 'murals', label: 'Street art & murals', topic: 'arts_culture', words: 'murals?|street art|graffiti|public art', i: ['murals'], lanes: [{ label: 'Murals', picks: [['Changi Murals', 'Old Singapore on a wall.'], ['Joo Chiat/Katong', 'Walls worth turning a corner for.'], ['Little India', 'Bright walls down the side lanes.'], ['Bras Basah.Bugis', 'Museums, old schools and street art.'], ['Tiong Bahru SIT Flats', 'Murals between the curvy blocks.'], ['Gillman Barracks', 'Old army blocks full of galleries.']], name: '\\b(circle line art|murals?)\\b' }, { label: 'On now', ev: '\\bi light|light to night|night festival' }] },
  { key: 'architecture', label: 'Architecture', topic: 'arts_culture', words: 'architecture( walks?)?|buildings?|nice buildings?|hdb|shop ?houses?', i: ['architecture_walks'], lanes: [{ label: 'New', picks: [['The Interlace', 'Blocks stacked like toy bricks.'], ['Pinnacle@Duxton', 'A public block with a skybridge on the 50th floor.'], ['Henderson Waves', 'A wooden wave 36 metres above the road.'], ['Marina Barrage', 'Skyline, sea wind and a big green roof.'], ['Singapore City Gallery', 'The whole city as a model.'], ['Library@Orchard', 'All curved shelves, in the middle of Orchard.']] }, { label: 'Old', picks: [['Tiong Bahru SIT Flats', 'The curvy pre-war blocks.'], ['Capitol Building', 'Old cinema glamour.'], ['Joo Chiat/Katong', 'Painted shophouses and good food.'], ['Raffles Hotel', 'Walk the courtyards. The peanuts are optional.'], ['Kallang Airport', 'A round art deco terminal.'], ['CHIJMES', 'An old convent, now full of tables.']] }] },
  { key: 'worship', label: 'Temples & places of worship', topic: 'arts_culture', words: 'temples?|mosques?|church(es)?|places? of worship|faith|prayers?|monaster(y|ies)|temple visits?|religion|bible stud(y|ies)', i: ['worship', 'faith'], lanes: [TEMPLE, { label: 'Festivals', ev: 'vesak|thaipusam|nine emperor|hungry ghost|hari raya|pongal|festival of praise|qing ming' }] },
  { key: 'thrifting', label: 'Thrifting & vintage', topic: 'games_hobbies', words: 'thrift|thrifting|thrift ?(shopping|shops?|stores?)|vintage( shopping)?|second ?-?hand|pre-?loved|antiques?', i: ['thrifting', 'vintage'], also: [1, 2, 3], lanes: [VINTAGE, VINYL, { label: 'Old cameras', n: 'filmcam' }, MARKETS] },
  { key: 'shopping', label: 'Shopping', topic: 'games_hobbies', words: 'shop|shops|shopping|fashion|clothes|street ?wear|sneakers?|outfits?|window shopping|malls?', i: ['shopping', 'fashion', 'streetwear', 'sneakers'], lanes: [VINTAGE, { label: 'Skate & street', n: 'skate', name: '\\b(limited edt|leftfoot|street superior|actually|streetwear)\\b', not: 'ice|rink|park' }, COLLECT, VINYL, BOOKSHOPS, { label: 'Boutiques', k: 'fashion_boutique', indie: true }, { label: 'Malls worth a wander', name: '^(queensway shopping cent\\w+|far east plaza|golden mile complex|peninsula (plaza|shopping cent\\w+)|bras basah complex|sim lim square|funan( mall)?|jewel changi airport|the cathay|excelsior shopping cent\\w+|lucky plaza|city gate|textile centre)$' }, { label: 'Sneakers & shoes', k: 'shoe_store', name: '\\bsneakers?\\b' }] },
  { key: 'beauty', label: 'Beauty', topic: 'games_hobbies', words: 'nails?|nail art|manicures?|make ?-?up|skin ?care|beauty|facials?|hair ?cuts?|hair ?(salon|dresser)s?|perfumes?', i: ['nail_art', 'makeup', 'skincare'], lanes: [{ label: 'Perfume', picks: [['Maison 21G Duxton', 'Mix your own perfume and take it home.']], name: '\\b(perfume|fragrances?)\\b', not: 'wok|seafood|restaurant|hotel' }, { label: 'Beauty shops', k: 'cosmetics_and_fragrance_store|beauty_supply_store' }, { label: 'Spas', k: 'spa|day_spa' }], gap: 'We don’t list nail or make-up studios yet. These are the closest.' },
  { key: 'exploring', label: 'Hidden gems & wandering', topic: 'arts_culture', words: 'explor(e|ing)|wander(ing)?|hidden gems?|hidden places|city wandering|something (different|new|weird|fun)|weird( stuff| places)?|random|bored|adventure day|abandoned places|urban exploration|urbex|haunted( places)?|ghost (hunting|tours?)|spooky', i: ['hidden_gems', 'urban_exploring'], lanes: [{ label: 'Odd places', picks: ODD_PLACES }, { label: 'Quiet corners', picks: QUIET }, TRAILS, { label: 'Small shops', n: 'vinyl|vintage|indiebooks|filmcam', not: 'school|game' }] },
  { key: 'quiet', label: 'Doing nothing somewhere nice', topic: 'outdoors', words: 'nothing|chill(ing)?( ?out)?|quiet( places?)?|people ?-?watching|lepak|slack|somewhere (quiet|nice)|alone( time)?|solo( date)?', i: ['people_watching', 'doing_nothing', 'quiet_reading'], lanes: [{ label: 'Quiet corners', picks: QUIET }, QUIET_CAFE, BOOKSHOPS, { label: 'By the water', picks: WATERSIDE }, LIBRARY] },
  { key: 'boats', label: 'Boats & cruises', topic: 'outdoors', words: 'boats?|boat rides?|cruises?|(river|harbou?r|sunset|dinner|yacht) cruises?|yachts?|yacht(ing| rental| experience)?|bumboats?|kelongs?|ships?|ship spotting', i: [], lanes: [{ label: 'On the water', name: '\\b(river cruise|cruises?|yacht(s|ing)?|bumboat|duck ?tours?|water ?b|royal albatross|kelong|boat rental)\\b', not: 'travel|agency|bistro|cafe|scaled|seafood|restaurant' }, { label: 'Where boats leave from', picks: [['Clarke Quay', 'River boats leave from here.'], ['Changi Village', 'Bumboats to Pulau Ubin leave from the jetty.'], ['Pulau Ubin', 'The bumboat is half the fun.'], ['Kusu Island', 'A ferry ride away, with lagoons and a temple.']] }, { label: 'Watch the ships', picks: [['Marina Barrage', 'Ships waiting out at sea, from the roof.'], ['East Coast Park', 'A whole horizon of ships.'], ['Labrador Nature Reserve', 'Ships pass right below.']] }] },
  { key: 'transit', label: 'Train & bus rides', topic: 'arts_culture', words: 'trains?|mrt|bus(es)?|bus rides?|train rides?|train spotting|planes?|plane spotting|airport|(bus|train|mrt) (hopping|adventure|journey|trips?)|joy ?rides?|scenic (bus|train|ride)|double ?deckers?|cable cars?|sky ?train|monorail|side ?car(s| tours?| rides?)?', i: ['transit_rides'], lanes: [{ label: 'Rides you hop on', name: '\\b(hop.?on|big ?bus|fun ?vee|side ?cars?|open.?top)\\b|\\b(sightseeing|city) (bus|tours?)\\b|\\bbus (interchange|terminal)\\b|^(singapore )?cable car', not: 'travel agen|school' }, { label: 'For the ride', picks: [['Bukit Timah Railway Station', 'The old station on the Rail Corridor.'], ['Changi Beach Park', 'Planes come in right over the sand.'], ['Mount Faber and Cable Car', 'The scenic way to Sentosa.'], ['Kallang Airport', 'A round art deco terminal.'], ['Pulau Ubin', 'The bumboat is half the fun.'], ['Singapore Flyer', 'A slow wheel over the bay.']], name: '\\b(circle line art|changi experience|flight experience|platform 1094|mrt gallery)\\b' }] },

  // Music and shows
  { key: 'karaoke', label: 'Karaoke', topic: 'music_performance', words: 'karaoke|karoake|kareoke|karoke|ktv|k ?box|sing|singing', i: ['karaoke', 'singing_lessons'], also: [1], lanes: [{ label: 'Karaoke', n: 'karaoke', name: '\\b(karaoke|ktv)\\b', not: 'trading(?! (&|and) ktv)|system|home karaoke|equipment|speaker|rental|supplies' }, LIVE] },
  { key: 'live_music', label: 'Live music', topic: 'music_performance', words: 'gigs?|live (music|gigs?|bands?)|concerts?|music|bands?|music festivals?|jazz|busk(ing|ers?)|open mics?', i: ['live_music', 'jazz', 'busking', 'open_mics'], also: [4], lanes: [FESTIVALS, { label: 'Jazz', k: 'jazz_and_blues_venue', name: '\\bjazz\\b(?!.*dance)', not: 'dance|loft' }, STAGE, { label: 'Record shops with gigs', picks: [['The Analog Vault', 'Records on the shelves and gigs between them.']] }, VINYL] },
  { key: 'theatre', label: 'Theatre & musicals', topic: 'music_performance', words: 'theatres?|theaters?|plays?|musicals?|shows?|drama|performances?|classical( music| concerts?)?|orchestra|opera|ballet|magic shows?|circus|puppets?|puppetry', i: ['theatre', 'musicals', 'classical'], also: [3], lanes: [{ label: 'Coming up', evTopic: 'music_performance', ev: 'shakespeare|fringe|sifa|huayi|pesta raya|all things new|festival of arts' }, STAGE, { label: 'Grand halls', picks: [['Esplanade Theatres on the Bay', 'Free shows by the water most weeks.'], ['Victoria Theatre', 'A clock tower with a concert hall inside.'], ['Capitol Building', 'Old cinema glamour.']], name: '\\b(drama centre|star theatre|sands theatre|victoria concert)\\b' }, LIVE] },
  { key: 'comedy', label: 'Comedy & improv', topic: 'music_performance', words: 'comedy|stand.?up( comedy)?|improv|comedians?', i: ['comedy', 'improv'], also: [1, 2], lanes: [{ label: 'Comedy rooms', k: 'comedy_club', name: '\\b(comedy|improv)\\b' }, LIVE, STAGE] },
  { key: 'play_music', label: 'Playing music', topic: 'music_performance', words: 'guitars?|piano|drums?|jam|jamming( studios?)?|play(ing)? music|instruments?|(music|instrument|guitar|piano|singing) lessons?|band practice|dj|djing|music production|beat ?making|choir', i: ['playing_music', 'instrument_lessons', 'band_jamming'], also: [1], lanes: [MUSIC_SHOPS, VINYL, { label: 'Music schools', name: '\\b(music school|music academy|music studio|jamming)\\b', not: 'dance|art' }] },
  { key: 'poetry', label: 'Poetry & writing', topic: 'education', words: 'poetry|poems?|spoken word|writing|write|journal(l?ing)?', i: ['poetry', 'writing'], lanes: [{ label: 'Festivals', ev: 'writers festival|book street|children.s content' }, BOOKSHOPS, QUIET_CAFE, LIBRARY], gap: 'We don’t have open mics yet. These are good places to start one.' },
  { key: 'vinyl', label: 'Record shops', topic: 'music_performance', words: 'vinyls?|records?|record shops?|crate digging|cds?|record digging|cassettes?', i: ['vinyl'], also: [1, 2], lanes: [VINYL, VINTAGE, { label: 'Old cameras', n: 'filmcam' }] },
  { key: 'dance', label: 'Dance', topic: 'music_performance', words: 'danc(e|es|ing)|dance class(es)?|hip ?hop|salsa|bachata|ballroom|k-?pop dance|line danc(e|ing)|tiktok dance|breaking|break ?dancing|ballet class(es)?|tap dance', i: ['dance', 'kpop_dance', 'latin_dance'], also: [1], lanes: [DANCE, { label: 'Pole & aerial', n: 'bounce', not: 'bounce|parkour' }, { label: 'Dance fitness', name: '\\b(zumba|dance fitness)\\b' }] },
  { key: 'kpop', label: 'K-pop & K-culture', topic: 'music_performance', words: 'k-?pop|korean (stuff|culture)|k-?pop (events?|merch|albums?)', i: ['kpop', 'kpop_events'], also: [1, 2, 3, 4], lanes: [{ label: 'K-pop shops & cafes', name: '\\bk-?pop\\b' }, { label: 'Korean dessert cafes', name: '\\b(korean dessert|bingsu|nunsaram|oma spoon)\\b' }, DANCE, { label: 'Karaoke', n: 'karaoke' }, { label: 'Korean BBQ', name: '\\bkorean (bbq|barbecue|charcoal)\\b' }] },

  // Games and screens
  { key: 'board_games', label: 'Board games', topic: 'games_hobbies', words: 'board ?games?|board ?game cafes?|tabletop|puzzles?|catan|uno|jigsaws?( puzzles?)?|rubik.?s? cubes?|speed ?cubing|werewolf|mafia|social deduction|scrabble|board games? night', i: ['board_games'], also: [1, 2, 3], lanes: [TABLETOP, CARDS, CHESS, ESCAPE] },
  { key: 'games', label: 'Games', topic: 'games_hobbies', words: 'games?|play games|something to play|quiz(zes)?|quiz nights?|pub quiz|trivia( nights?)?|party games', i: [], lanes: [TABLETOP, ESCAPE, VR, LASER, RACE, TARGETS, { label: 'Gaming cafes', k: 'internet_cafe', name: '\\b(gaming|cyber ?cafe)\\b' }, BOWL, ARCADE] },
  { key: 'chess', label: 'Chess', topic: 'games_hobbies', words: 'chess|chess ?(clubs?|meet ?ups?|cafes?)|speed chess|blitz chess|xiangqi|chinese chess|wei ?qi|go club|baduk|othello|checkers', i: ['chess'], also: [1], lanes: [CHESS, TABLETOP] },
  { key: 'mahjong', label: 'Mahjong', topic: 'games_hobbies', words: 'mah ?-?jong+|mj', i: ['mahjong'], lanes: [TABLETOP], gap: 'We don’t have mahjong tables yet. Board game cafes are the closest thing.' },
  { key: 'pokemon', label: 'Pokémon', topic: 'games_hobbies', words: 'pokemon( ?(cards?|tcg|go|cent(re|er)|gym|stuff|merch))?|pikachu', i: [], also: [1, 2], lanes: [{ label: 'Pokémon', picks: [['Pokémon TCG Gym Deluxe', 'Card battles, beginner sessions and Mezastar machines.'], ['Pokémon Center SINGAPORE', 'The official shop, with its own space for game events.']] }, CARDS, COLLECT] },
  { key: 'trading_cards', label: 'Trading cards', topic: 'games_hobbies', words: '(trading )?card ?(games?|shops?)|trading cards?|tcg|magic( the gathering)?|mtg|yu ?-?gi ?-?oh|one piece( cards?| tcg)?|lorcana|riftbound|weiss schwarz', i: ['card_games'], also: [2], lanes: [CARDS, { label: 'Pokémon cards', picks: [['Pokémon TCG Gym Deluxe', 'Card battles, beginner sessions and Mezastar machines.']] }, COLLECT] },
  { key: 'dnd', label: 'Dungeons & Dragons', topic: 'games_hobbies', words: 'dnd|d&d|d & d|dungeons?( and| &) dragons?|rpgs?|ttrpgs?|role ?-?play(ing)?( games?)?|tabletop rpgs?', i: ['dnd'], also: [1, 2], lanes: [{ label: 'Play a session', ev: 'dungeons & dragons|dungeons and dragons' }, TABLETOP, CARDS] },
  { key: 'collecting', label: 'Stamps, coins & antiques', topic: 'games_hobbies', words: '(stamp|coin|note|card|toy) collecting|stamps?|coins?|collecting|philately|numismatics', i: [], also: [2], lanes: [{ label: 'Stamps & coins', name: '\\bstamp & coin\\b|\\bstamp and coin\\b' }, { label: 'Antiques', name: '\\bantiques?\\b' }, COLLECT] },
  { key: 'escape_rooms', label: 'Escape rooms', topic: 'games_hobbies', words: 'escape( rooms?)?|mystery( games?| rooms?)?|murder mystery|detective', i: ['escape_rooms'], also: [1, 2, 3, 4], lanes: [{ ...ESCAPE, ev: 'sherlock', not: 'fragment', picks: ESCAPE.picks!.slice(0, 1) }, { label: 'Smashing things', picks: ESCAPE.picks!.slice(1) }, { ...VR, not: 'escape' }, LASER, MINIGOLF] },
  { key: 'arcades', label: 'Arcades', topic: 'games_hobbies', words: 'arcades?|claw machines?|gacha(pon)?|bumper cars|pinball|dance machines?', i: ['arcades'], also: [1, 3], lanes: [{ label: 'Arcades', n: 'arcade', indie: true }, VR, { label: 'The big one', name: '\\btimezone\\b' }, BOWL] },
  { key: 'vr', label: 'VR', topic: 'games_hobbies', words: 'vr|virtual reality|vr arena', i: ['vr'], also: [1, 2], lanes: [VR, LASER, RACE] },
  { key: 'video_games', label: 'Video games & esports', topic: 'games_hobbies', words: 'video ?games?|lan( gaming)?|esports?|pc gaming|console( games?)?|playstation|xbox|nintendo|gaming|gamers?|gaming (cafes?|lounges?)|lan (cafes?|shops?|part(y|ies))|cyber ?cafes?|retro gam(es|ing)|minecraft|roblox|fifa|valorant|league of legends|lol|mobile legends|mlbb|dota|counter ?strike|cs2|genshin|fortnite|smash( bros)?|mario kart|ps5|switch|steam', i: ['video_games', 'gaming_lounges', 'esports', 'console_custom'], also: [1, 3], lanes: [{ label: 'Gaming cafes', k: 'internet_cafe', name: '\\b(gaming cafe|cyber ?cafe|esports?|lan shop|big o gaming)\\b', not: 'cuesports|good speed' }, VR, { label: 'Game shops', k: 'video_game_store', name: '\\b(qisahn|gamewerks|gamemartz|game ?(addict|academia))\\b' }, ARCADE] },
  { key: 'laser_tag', label: 'Laser tag', topic: 'games_hobbies', words: 'laser ?(tag|quest)|nerf', i: ['laser_tag'], also: [1, 2], lanes: [LASER, TARGETS, VR] },
  { key: 'movies', label: 'Movies', topic: 'arts_culture', words: 'movies?|cinemas?|films?|watch a movie|indie films?|movie night|movie marathons?|short films?|documentar(y|ies)', i: ['movies', 'indie_films'], lanes: [{ label: 'Independent cinema', picks: [['Oldham Theatre', 'Restored classics, run by the Asian Film Archive.'], ['Objectifs', 'Photography and film in an old chapel.']], ev: 'film festival|first films', name: '\\b(projector|filmgarde|anthology film)\\b' }, { label: 'Cinemas', k: 'movie_theater', pk: 'cinema', not: 'amphi|foundation' }] },
  { key: 'anime', label: 'Anime & collectibles', topic: 'games_hobbies', words: 'anime|manga|cosplay|figures?|figurines?|collectibles?|blind boxes?|pop ?mart|toys?|comics?|labubu', i: ['anime', 'collectibles'], lanes: [COLLECT, { label: 'Anime cafes', name: '\\baniplus\\b' }, { label: 'Toy history', picks: [['MINT Museum of Toys', 'Floors of old toys.']], ev: 'comic con' }, { label: 'Toy shops', k: 'toy_store', indie: true }] },
  { key: 'keyboards', label: 'Mechanical keyboards', topic: 'games_hobbies', words: '(mechanical )?keyboards?|gadgets?|tech|electronics', i: ['mechanical_keyboards'], lanes: [{ label: 'Tech malls', name: '^(sim lim (square|tower)|funan( mall)?)$' }, { label: 'Hobby shops', k: 'hobby_shop' }, MAKER_SPACE], gap: 'We don’t have keyboard shops yet. These are the closest.' },

  // Learning, working, helping
  { key: 'studying', label: 'Studying', topic: 'education', words: 'stud(y|ying)|study (spots?|places?|sessions?|cafes?)|librar(y|ies)|revision|mugging|homework|group study|study with me|study (group|date)s?', i: ['studying', 'library_study', 'cafe_study', 'group_study', 'exam_revision'], lanes: [LIBRARY, QUIET_CAFE, { label: 'Quiet and green', picks: [['HortPark', 'Quiet lawns between gardens.'], ['LASALLE College of the Arts', 'Sit in the glass canyon.']] }] },
  { key: 'reading', label: 'Books & reading', topic: 'education', words: 'read|reading|(second.?hand|used|pre-?loved|old|cheap) books?( ?(shops?|stores?))?|books?|book ?(shops?|stores?)|bookshop (hopping|browsing)', i: ['reading', 'bookstores'], lanes: [BOOKSHOPS, LIBRARY, QUIET_CAFE, { label: 'Festivals', ev: 'book street|writers' }] },
  { key: 'book_clubs', label: 'Book clubs', topic: 'education', words: 'book ?clubs?|silent book ?clubs?|reading (clubs?|groups?|part(y|ies))|silent reading', i: ['book_clubs'], also: [1, 2], lanes: [{ label: 'Clubs to join', ev: 'book clubs?' }, BOOKSHOPS, LIBRARY] },
  { key: 'working', label: 'Working from a cafe', topic: 'education', words: 'work|working|co-?working( spaces?)?|work from (a )?cafes?|wfh|laptop( friendly)?( cafes?)?', i: ['cafe_working', 'coworking', 'team_sessions'], lanes: [QUIET_CAFE, LIBRARY, SMALL_CAFE], gap: 'We don’t list coworking spaces yet. These have tables and quiet.' },
  { key: 'languages', label: 'Languages & culture', topic: 'education', words: 'languages?|language (exchange|class(es)?)|learn (korean|japanese|french|german|spanish|mandarin)|sign language|learn (malay|tamil|chinese|english|thai)', i: ['language_exchange', 'languages'], lanes: [{ label: 'Culture centres', k: 'cultural_center', name: '\\b(goethe|alliance fran|japan creative|british council|instituto|cultural centre)\\b', not: 'hwa chong|theatre|republic|universit|soka|como|the yards' }, { label: 'Libraries & bookshops', picks: [['City Book Room', 'Chinese books, upstairs and quiet.'], ['United Chinese Library', 'A small library with a big history.']], n: 'indiebooks' }] },
  { key: 'talks', label: 'Talks & lectures', topic: 'education', words: 'talks?|lectures?|seminars?|debates?|public (talks?|lectures?)|conferences?|philosophy|politics|current affairs|model un|mun|economics|toastmasters|public speaking', i: ['public_lectures', 'academic_talks', 'debate', 'industry_conferences'], lanes: [{ label: 'Festivals with talks', ev: 'writers festival|heritagefest|science festival|design week|art week|asian festival' }, { label: 'Where talks happen', picks: [['National Library Building', 'Talks most weeks, often free.'], ['National Gallery Singapore', 'Tours and talks with the shows.'], ['National Design Centre', 'Free shows and talks about design.'], ['National Museum of Singapore', 'The whole story, under a glass dome.']] }], gap: 'We don’t have single talks listed yet. These are where they happen.' },
  { key: 'science', label: 'Science & STEM', topic: 'education', words: 'science|science cent(re|er)s?|stem|experiments?|robots?|3d printing|coding|programming|makerspaces?|physics|chemistry|biology|maths?|electronics projects?|robotics', i: ['stem_workshops', 'science_centres', 'coding'], lanes: [SCIENCE, MAKER_SPACE] },
  { key: 'careers', label: 'Careers & start-ups', topic: 'education', words: 'networking|start-?ups?|careers?|career fairs?|hackathons?|entrepreneurs?(hip)?|internships?|invest(ing|ments?)?|finance|side hustles?', i: ['entrepreneurship', 'startup_networking', 'entrepreneur_meetups', 'professional_networking', 'career_fairs', 'cv_clinics', 'interview_coaching', 'entrepreneurship_workshops', 'hackathons'], lanes: [{ label: 'Tech & making', ev: 'tink|make-?fest|design week|science festival' }, MAKER_SPACE, { label: 'Places to work on it', ...{ pk: 'library', picks: LIBRARY.picks! } }], gap: 'Nothing on for this yet. Know one? Add it, and until then these are good places to work.' },
  { key: 'volunteering', label: 'Volunteering', topic: 'social_impact', words: 'volunteer(ing)?|help(ing)? out|give back|(beach|park) clean.?ups?|clean.?ups?|charity|community service|cip|blood donation|animal shelters?|mentoring|tutoring|tutoring kids|elderly( visits?| care)?|befriending|food distribution|recycling', i: ['volunteering', 'food_distribution', 'mentoring', 'tutoring', 'elderly_befriending', 'beach_cleanups', 'park_cleanups', 'animal_shelters', 'event_volunteering', 'blood_donation'], lanes: [HELP, { label: 'Places that do good', picks: [['Dignity Kitchen', 'A food court that trains people with disabilities.'], ['Foreword Coffee, Enabling Village', 'Good coffee, made by a team with disabilities.'], ['Kong Meng San Phor Kark See Monastery', 'Runs a lot of community work.']] }, { label: 'Beaches that need you', picks: [['East Coast Park', 'Bring gloves and a bag. There is always something to pick up.'], ['Changi Beach Park', 'The tide brings plenty in.']] }], gap: 'Few sign-ups listed here right now. Look under Organisations for groups that take volunteers.' },
  { key: 'meet_people', label: 'Meeting people', topic: 'community', words: 'dates?|first dates?|date ideas?|date spots?|friends|meet (new )?(people|friends)|meet ?ups?|speed ?-?friending|hobby meet ?ups?|hang ?outs?', i: ['first_dates', 'hobby_meetups', 'speed_friending'], lanes: SOCIAL },
  { key: 'cat_cafes', label: 'Animal cafes', topic: 'food', words: '(cat|dog|animal|pet) cafes?|cats?|raccoon cafe', i: ['cat_cafes'], also: [1, 2], lanes: [{ label: 'Animal cafes', plain: true, n: 'animalcafe', name: '\\b(cat cafe|neko no niwa|catopia|the cat cafe|dog cafe)\\b' }, ANIMALS, { label: 'Cat-themed shops', name: '\\bcat socrates\\b' }] },
  { key: 'festivals', label: 'Festivals & what’s on', topic: 'community', words: 'festivals?|events?|what.?s on|celebrations?|light ?ups?|fireworks|countdown|parades?', i: [], lanes: [{ label: 'On soon', ev: 'light to night|river hongbao|chingay|huayi|fringe|pongal|chinatown light|spring blossoms|all things new|laneway' }, FESTIVALS, ART_SHOW, { label: 'Later', ev: 'festival|fest\\b|parade|week' }] },
  { key: 'kids', label: 'Family days', topic: 'community', words: 'kids?|famil(y|ies)|family (day|time)|children|toddlers?|playgrounds?', i: [], lanes: [{ label: 'Playgrounds', picks: [['Jacob Ballas Children\'s Garden', 'A garden made only for children.'], ['Coastal PlayGrove @ East Coast Park', 'A play tower and water play by the sea.'], ['COMO Adventure Grove @ Singapore Botanic Gardens', 'Climb inside a banyan.'], ['Forest Ramble @ Jurong Lake Gardens', 'Climb, swing and glide like the animals.']], name: '\\bnature playgarden\\b' }, ANIMALS, SCIENCE, { label: 'Toys & trains', picks: [['MINT Museum of Toys', 'Floors of old toys.']] }] },
]; // prettier-ignore

// Matching ---------------------------------------------------------------------------------------------

const PLAIN = (s: string) =>
  nicheText(s)
    .replace(/[^\p{L}\p{N}&]+/gu, ' ')
    .trim();
const FILLER =
  /^(?:(?:i|we) (?:want|wanna|would like|feel like)(?: to)?|lets|can we|want to|wanna|go(?:ing)?(?: for| to)?(?: a| an| some)?|do(?:ing)?(?: some)?|try(?:ing)?(?: out)?|a|an|the|some|any|good|cool|fun|nice|best|visit) /;
const TAIL =
  / (?:in singapore|singapore|near me|nearby|spots?|places?|ideas|today|tonight|tomorrow|with friends|together|sessions?|clubs?|groups?|communit(?:y|ies)|class(?:es)?|lessons?|day)$/;

const BY_WORDS = ACTIVITIES.map((a) => ({
  a,
  re: new RegExp(`^(?:${a.words})$`),
  label: PLAIN(a.label),
}));
/** Newer interests, by the activity that comes closest. Only a proof of its own makes one exact. */
const ALSO_MEANS: Readonly<Record<string, string>> = {
  live_music: 'rock_indie hip_hop electronic_music big_concerts music_festivals mandopop jpop',
  theatre: 'choir traditional_performance',
  play_music: 'guitar piano drums music_production',
  dance: 'ballet',
  eating_out:
    'korean_food japanese_food chinese_food malay_food indian_food thai_food vietnamese_food italian_food western_food seafood hotpot buffets vegetarian halal_food fine_dining',
  tea: 'matcha',
  desserts: 'ice_cream chocolate',
  basketball: 'netball hockey',
  football: 'rugby',
  watch_sport: 'cricket',
  volleyball: 'softball',
  golf: 'golf',
  pickleball: 'padel',
  running: 'athletics triathlon',
  trampolines: 'gymnastics',
  strength: 'crossfit calisthenics',
  dance_fitness: 'pole_aerial',
  yoga: 'meditation',
  martial_arts: 'taekwondo',
  dogs: 'horse_riding',
  targets: 'airsoft',
  skating: 'snow_sports',
  watersports: 'surfing',
  beach: 'camping tide_pools',
  gardens: 'flowers',
  walks: 'long_walks',
  kids: 'playgrounds family_days',
  board_games: 'puzzles quiz_nights',
  models: 'drones_rc',
  anime: 'manga cosplay',
  arcades: 'claw_machines',
  racing: 'cars',
  aquarium: 'fish_keeping',
  zines: 'stationery',
  art: 'digital_art',
  galleries: 'graphic_design',
  murals: 'sculpture',
  crafts: 'flower_arranging printmaking glass_resin woodworking',
  movies: 'filmmaking',
  yarn: 'fashion_design',
  heritage: 'history',
  katong: 'peranakan',
  science: 'science_maths ai_robotics',
  stargazing: 'space_astronomy',
  talks: 'economics philosophy first_aid',
  careers: 'investing',
  festivals: 'cultural_festivals',
  meet_people: 'club_activities youth_groups',
  volunteering:
    'recycling climate_action tree_planting fundraising inclusion migrant_support youth_projects repair',
};
const BY_INTEREST = new Map(
  ACTIVITIES.flatMap((a) =>
    [...a.i, ...(ALSO_MEANS[a.key]?.split(' ') ?? [])].map((k) => [k, a] as const),
  ),
);
export const activityForInterest = (key: string): Activity | null => BY_INTEREST.get(key) ?? null;
export const ACTIVITY_BY_KEY: ReadonlyMap<string, Activity> = new Map(
  ACTIVITIES.map((a) => [a.key, a]),
);

function named(q: string): Activity | null {
  const hit = BY_WORDS.find((x) => x.label === q || x.re.test(q))?.a;
  if (hit || !q) return hit ?? null;
  const i = namedInterest(q);
  const a = i ? activityForInterest(i.key) : null;
  // "Laksa" is a dish somebody wants, not hawker food in general.
  return a?.key === 'hawker' || a?.key === 'eating_out' ? null : a;
}
/**
 * The activity someone typed, and the area if they gave one ("cafe hopping in tiong bahru"). Null
 * when the words are something else, like a place's name, so an ordinary search answers instead.
 */
export function activityOf(text: string): { activity: Activity; where: string | null } | null {
  let q = PLAIN(text);
  for (let i = 0; i < 4 && q; i++) {
    const hit = named(q);
    if (hit) return { activity: hit, where: null };
    const at = /^(.+?) (?:in|at|near|around|along) (?:the )?(.{3,})$/.exec(q);
    const there = at ? named(at[1]!.replace(FILLER, '')) : null;
    if (there && !/^(singapore|me)$/.test(at![2]!)) return { activity: there, where: at![2]! };
    const next = q.replace(FILLER, '').replace(TAIL, '');
    if (next === q) return null;
    q = next;
  }
  return null;
}

type Compiled = { lane: ActivityLane; index: number; also: boolean; n: Set<string>; pk: Set<string>; k: RegExp | null; name: RegExp | null; ev: RegExp | null; not: RegExp | null; picks: Map<string, { why: string; at: number }> }; // prettier-ignore
const compiled = new Map<string, Compiled[]>();
const list = (s?: string) => new Set(s ? s.split('|') : []);
function lanesOf(a: Activity): Compiled[] {
  let out = compiled.get(a.key);
  if (!out) {
    out = a.lanes.map((lane, index) => ({
      lane,
      index,
      also: !!a.also?.includes(index),
      n: list(lane.n),
      pk: list(lane.pk),
      k: lane.k ? new RegExp(`^(?:${lane.k})$`) : null,
      name: lane.name ? new RegExp(lane.name) : null,
      ev: lane.ev ? new RegExp(lane.ev) : null,
      not: lane.not ? new RegExp(lane.not) : null,
      picks: new Map((lane.picks ?? []).map(([n, why], at) => [PLAIN(n), { why, at }])),
    }));
    // The thing itself is looked for first, so a venue that is both counts as that.
    out.sort((x, y) => Number(x.also) - Number(y.also) || x.index - y.index);
    compiled.set(a.key, out);
  }
  return out;
}
const CLOSED_OFF = new RegExp(
  `${NOT_FOR_VISITORS}|\\b(hotel|resort|hostel|serviced|residences?|apartments?|condotel|academy pte|atms?|money ?changers?|pawn ?shops?)\\b`,
);

/**
 * Words that mean one exact thing inside a wider activity, and what proves it. "Archery" is never
 * answered by axes, nor "ice skating" by a skate park. Where the proof is the word itself, that is it.
 */
const SHARP: readonly (readonly [said: RegExp, proof?: RegExp])[] = [
  [/\bice ?skat/, /\bice (world|rink|skat)|ice_skating|^skating rink/],
  [/\b(rage|smash)/, /fragment room|rage|smash/], [/\bskate ?park/, /skate ?park|skate_park/], [/\bvr\b|virtual reality/, /\bvr\b|govr|virtual|hologate|headrock|zero latency/], [/\bprawn/], [/\bboulder|rock climb|climbing gym/, /climb|boulder|vertigo|onsight|outpost|t-hall/], [/\bmah ?jong/], [/\bterrarium/, /terrarium|succulent/],
  [/\b(vinyl|records?|record digging|crate digging)/, /vinyl|records?\b|disc house|analog vault|memphis|surface noise|for the record|jazz loft/],
  [/\b(second.?hand|used|pre-?loved|old|cheap) books?/, /second.?hand|evernew|thryft|book point|pre-?loved|used book|book treasure|bras basah/],
  [/\bclaw/, /claw|kiap/], [/\bsound (bath|heal)/, /sound (bath|heal)|singing bowl|gong/], [/\bbird/, /bird|wetland|marsh|bishan ?- ?ang mo kio|reservoir|botanic|nature (park|reserve)|kranji/],
  [/\bbaking (class|lesson|workshop|studio)/, /bak(e|ing)|sugarcraft|pastry|patisserie|abc cooking|creative culinaire|palate/],
  [/\b(roller|inline)/, /roller|inline|hirollers/],
  [/\bskate ?board|\blong ?board/, /skate ?park|skate_park|skate ?shop|longboard/],
  [/\barchery/], [/\baxe/], [/\bpaint ?ball/], [/\bshooting/, /shoot/],
  [/\bmuay ?thai/], [/\bkick ?boxing/, /kick ?boxing|muay thai/], [/\bbox(ing)?$/, /\bbox(ing|e[rd])\b|\bubx\b/],
  [/\bjudo/], [/\bkarate/], [/\btaekwondo/], [/\bsilat/], [/\bkendo/], [/\bfencing|sword/, /fencing|sword/],
  [/\bjiu.?jitsu|\bbjj/, /jiu.?jitsu|bjj/], [/\bmma/], [/\bwushu/], [/\bkung ?fu/, /kung ?fu|wing chun|wushu/],
  [/\bsquash/], [/\btable tennis|ping ?pong/, /table tennis|ping ?pong|indoor hall/], [/\btennis$/, /(?<!table )tennis/],
  [/\bfutsal/], [/\brugby/], [/\bhockey/], [/\bcricket/], [/\bpadel/], [/\bparkour/], [/\btrampolin/, /trampolin|bounc|superpark/],
  [/\bpole danc/, /\bpole\b/], [/\baerial/], [/\bcrossfit/], [/\bhyrox/], [/\bf45/], [/\bspin/, /\bspin|cycl/], [/\bbarre$/, /\bbarre\b/],
  [/\bsalsa/], [/\bbachata/], [/\bballroom/], [/\bhip ?hop/], [/\bk-?pop danc/, /k-?pop danc|df academy|legacy dance|\bo school|converge studio|danz ?people|recognize|\bev dance|beatfactory|dance factory|5th avenue|maddspace|sm universe/],
  [/\bkayak/, /kayak|paddle|water sports centre|sea ?sports/], [/\bcanoe/, /canoe|kayak|paddle|water sports centre/], [/\bsail/, /sail|constant wind|yacht/], [/\bwake/], [/\bsurf/, /surf|wave house|flowrider/], [/\bdragon ?boat/],
  [/\b(sup|paddle ?board)/, /\bsup\b|paddle/], [/\bsnorkel/, /snorkel|scuba|div/], [/\b(go ?-?)?kart/, /kart/], [/\bsim racing/, /\bsim|simulat/],
  [/\bluge/], [/\bzip ?lin/, /zip/], [/\bbung/, /bung/], [/\bsky ?div/, /ifly|sky ?div/], [/\bdriving range/, /range|golfx|citygolf|driving/],
  [/\bsauna/], [/\bonsen/], [/\bhot spring/], [/\b(ice baths?|cold plunge)/, /ice bath|cryo|plunge/], [/\bmassage/, /massage|\bspa\b|day_spa|tcm|reflexolog/],
  [/\bcat cafe/, /\bcat|neko/], [/\bdog cafe/, /what the pug|stray cafe|m[eé]nage|sun ray cafe|chow cute|snow pawttage|moshikomu|dog cafe/], [/\braccoon/], [/\bbutterfl/], [/\borchid/], [/\bzoo/, /\bzoo|safari|wild/],
  [/\b(tau ?huay?|douhua|bean ?curd|soya)/, /bean ?curd|soya|soy inc|tau ?hua|豆花/], [/\b(tang ?yuan|tang ?shui)/, /tang ?yuan|tang ?shui|糖水|ah chew|dessert soup|traditional/],
  [/\bmatcha/], [/\bgelato/], [/\bbingsu/, /bingsu|korean dessert/], [/\bchendol/, /c?hendol|cendol/], [/\bwaffle/], [/\bcroissant/], [/\bsourdough/], [/\bbagel/], [/\bchocolate/], [/\bice cream/, /ice.?cream|gelato/],
  [/\bleather/], [/\bcandle/, /candlescape|wickka|miyo candle|art werkx|scent supply|candle (making|studio|workshop)/], [/\bperfume/, /perfume|fragranc/], [/\btuft|rug mak/, /tuft|rug/], [/\bcrochet|knit/, /crochet|knit|yarn/], [/\bcalligraphy/],
  [/\bmagic the|\bmagic$|\bmtg|\byu ?gi|\bone piece/, /ogre|games haven|dueller|agora|hobby point/], [/\blawn bowl/], [/\bstamp|\bcoin/, /stamp/],
  [/\blego/, /lego|bricks/], [/\bgun(pla|dam)/, /gun(pla|dam)|hobby(?![ _](shop|store))|mecha/], [/\bwarhammer/, /warhammer|games workshop|hammerhouse/],
  [/\bjazz/], [/\b(comedy|stand.?up)/, /comedy|merry lion/], [/\bimprov/], [/\bopera/], [/\bballet/], [/\borchestra/],
  [/\bphoto ?booth/], [/\bguitar/, /guitar|luthier|music/], [/\bdrum/, /drum|music/], [/\bpiano/, /piano|music/],
  [/\blibrar/, /librar/], [/\bbeach/, /beach|raintree cove|coney island|east coast park|kusu|lazarus/],
  [/\bbook ?(shop|store)/, /book ?(shop|store|seller)|\bbooks\b|kinokuniya/],
  [/\bsneaker/, /sneaker|foot ?locker|limited edt|leftfoot|jd sports|\bkicks\b|onitsuka|new balance|\bvans\b|converse|adidas|\bnike|\bpuma\b|asics|skechers|\bhoka|reebok|\bfila\b|salomon|royal sporting|world of sports/],
  [/\bcomics?\b/, /comic/], [/\b(anime|manga)\b/, /anime|manga|otaku|aniplus|gundam|gunpla|comic|collectib|figur|cosplay|agora|hobby point|toy station/],
  [/\bart ?jam/, /art ?jam|jamming|\bpaint|splat|coze/], [/\bpaint(ing)?$/, /art ?jam|jamming|\bpaint(?!ball)|splat|coze/],
  [/\b(thrift|pre-?loved|second.?hand)/, /thrift|vintage|second[ _]hand[ _]clothing|pre-?loved|reloved|new2u|ssvp|salvation army|\bflea|cash converters/],
  [/\bvintage/, /thrift|vintage|second[ _-]?hand|pre-?loved|reloved|retro|antique|\bflea/],
  [/\btheat(re|er)s?\b/, /theat(re|er)|esplanade|playhouse|drama/],
  [/\bmosque/], [/\btemple/], [/\bchurch/, /church|cathedral/], [/\bbmx|mountain bik/, /mountain bik|bmx/], [/\bwar ?hammer/, /warhammer/],
]; // prettier-ignore
/**
 * May be shown, never in the first fifth (ADR-097): only for members, a school rather than somewhere
 * to drop in, or a name so bare that nobody could find it.
 */
const NEVER_FIRST =
  /\b(country club|sicc|keppel club|recreation club|american club|british club|hollandse club|town club|tanglin club|swimming club|temasek club|cricket club|polo club|src|scc|members? only|academy of fine arts|school of the arts|secondary|polytechnic|junior college|private|mscp|trishaw|manufacturer|ted baker|signapore|jorung|silosa|seloso|east cost|indonesia|malaysia|johor|batam|bintan)\b|^(the )?(skating rink|(tennis|basketball|badminton|futsal|squash)( courts?)?|stage|centre|center|playground|swimming pool|gym|pool|billiards? room|library|cafe|coffee ?shop|restaurant|park|museum|food court|food stalls?|bakery|food|temple|church|mosque|beach|building|shop|store)( singapore)?$/;
/** What a word brings in that is not what people mean by it. Read against the name and its kinds. */
const NOT_REALLY: Readonly<Record<string, RegExp>> = {
  video_games: /game store|\bvideo store/,
  gym: /children|leisure club|centre$|climb|boulder|yoga|pilates|reformer|danc|barre|muay|\bmma\b|jitsu|boxing|martial|aerial|\bpole\b|trampolin|bounc|gymnast|physio|therapy|movement|personal train|coach|\bcycl|\bspin/,
  running:
    /\bdog|\bgym|fitness|performance|studio|club\b|superpark|pororo|playground|monument|obelisk|merlion|green$|shop|mall|arts cent|cemetery|orchid|rooftop|mount faber/,
  beach: /south beach|long beach|pantai|castle|pavilion|exploration|eastcoa?st beach|by the beach/,
  theatre:
    /pangdemonium|institute|school|college|lecture|\blt\b|\blt\d|room|studio|operating|amphitheat|soundstage|theatrette|loading|auditorium|k203|academy|文化|艺术|藝|opera association|space singa|craft/,
  live_music:
    /cultural|community art|theatr|lecture|school|academy|studio|loft|auditorium|room|philharmonic|amphi|文化|藝|space singa|ballroom|k203|college|institute/,
  museums:
    /ibsy|notiongraph|holding cell|quintessential|wing$|segar|\brpc\b|spine hall|play den|casemates|222|theme park|conservation|wedding|untame|future makers/,
  arcades:
    /ben foods|sportsmenasia|singtel|badminton|shipping|bakery|\bgik gik|playstore|click\.com|\bddb\b|psa club|thong soon|sky lucks|mental arith/,
  markets:
    /food centre|pte|supplies|wholesale|durian trading|minimart|supermart|noodles?$|cockles|organic|redman/,
  swimming: /old yan kit|former|lessons|academy|school|floating platform|swimwear|equipment/,
  basketball: /badminton|store|shoes/,
  reading: /tea\b|coffee|copy|school|supply/,
  studying: /supply|supreme court|school|\bacs\b|scgs|nygh/,
  football: /hockey|beijing|rugby|baseball|softball|store|museum/,
  kayaking: /wake/,
  watersports: /restaurant|\bdiv(e|ing|ers)\b|scuba/,
  diving: /subsea|solutions|oceanic asia|equipment/,
  board_games: /escape @|scout/,
  trampolines: /kids|paradise/,
  wildlife: /fried|soon soon|kim soon/,
  crafts: /cooking|culinary|kitchen/,
  wellness: /hair|nail|brow|lash|shugar|wax|beauty|skin|facial/,
  galleries:
    /framing|frames|bathroom|kitchen|fashion|living|atm|muslim|hair|carpet|curtain|tiles?|enterprise|supper/,
  art: /framing|frames/,
};
/** Somewhere from the open data has to say it itself: any small green square is a "park". */
const MUST_SAY: Readonly<Record<string, RegExp>> = {
  beach:
    /\b(siloso|palawan|tanjong|changi|sembawang|pasir ris|punggol|sarimbun|kranji|lazarus|seletar) beach\b|raintree|coney|east coast park|kusu|lazarus|ubin|st john|sisters/,
  running:
    /reservoir|connector|waterway|stadium|track|corridor|trail|nature park|coast|riverside|lake|hill park|wetland|east coast|canning|linear|barrage|sports? cent|punggol|bishan|jurong lake|botanic|coney|faber|labrador|bidadari/,
};
export const mayLead = (name: string, kinds: readonly string[] = []): boolean =>
  /[a-z]/i.test(name) &&
  !NEVER_FIRST.test(nicheText(name)) &&
  !(kinds.includes('internet_cafe') && !kinds.some((k) => /arcade|gaming/.test(k)));

/**
 * Food and drink by one plain word: what the place's kinds or name must say, and what it must not,
 * to be among the first (ADR-097). "Brunch" is not every bakery; bubble tea is not bak kut teh.
 */
const PLAINLY: readonly (readonly [said: RegExp, must: RegExp, not?: RegExp])[] = [
  [/\blibrar/, /librar/, /coffee|tea|caf[eé]|restaurant|bar\b|cooking|toy/],
  [
    /^(cafes?|cafe ?hopping)$/,
    /^[^|]*(caf[eé]|coffee|roaster|espresso)|\|.*\bcafe\b/,
    /^[^|]*(coffee ?shop|coffee stall|eating house|food ?(court|city|loft|cent)|claypot|roast (meat|duck|goose)|noodle|chicken rice|kopitiam)|restaurant|gaming|play nation|cold drinks|bakery$|ice cream|书法/,
  ],
  [
    /^coffee ?shops?$/,
    /^[^|]*(caf[eé]|coffee|roaster|espresso|kopitiam|eating house)|\|.*\b(cafe|coffee shop)\b/,
    /restaurant|gaming|play nation|cold drinks|bakery$|ice cream|书法/,
  ],
  [
    /^coffee$/,
    /^[^|]*(coffee|koffee|roaster|espresso|kopi|barista|brew)|coffee roastery/,
    /restaurant|gaming|play nation|书法|nasi|\bmee\b|eating house|stall|miki|rice|noodle|kopitiam|prata|makan|seafood/,
  ],
  [
    /^brunch$/,
    /brunch|breakfast|pancake|\bcafe\b|café|coffee/,
    /ice cream|bubble|chicken|gaming|play nation|cold drinks/,
  ],
  [/bubble tea|\bboba/, /bubble tea|bubble_tea/, /bak kut|肉骨|coffee ?shop|milkbar|kopitiam/],
  [
    /^desserts?$/,
    /dessert|ice cream|ice_cream|gelato|bingsu|souffle|chendol|tau huay|tang shui|cake|patisserie/,
  ],
];
/** null: no such rule for these words. */
export function saysPlainly(
  said: string,
  name: string,
  kinds: readonly string[] = [],
): boolean | null {
  const rule = PLAINLY.find(([q]) => q.test(PLAIN(said)));
  const text = `${name.toLowerCase()} | ${kinds.join(' ').replace(/_/g, ' ')}`;
  return rule ? rule[1].test(text) && !rule[2]?.test(text) : null;
}
/** The exact thing asked for, if the words name one. */
export function sharpOf(text: string): RegExp | null {
  const q = PLAIN(text);
  // "Sewing & crochet" asks for either.
  if (/ (?:&|and|or) /.test(q)) return null;
  const hit = SHARP.find(([said]) => said.test(q));
  return hit ? (hit[1] ?? new RegExp(hit[0].source)) : null;
}
/** Filed as the thing by mistake: an inline rink is no ice, a nail bar no jazz. */
const NOT_SHARP: readonly (readonly [proof: string, name: RegExp])[] = [
  ['ice_skating', /inline|roller|punggol/],
  ['skate_park', /quarry|river green|soccer|fort rd/],
  ['boulder', /tennis|aquatic|nature reserve/],
  ['gun(pla|dam)', /toto|scout|philatelic|stamp|sewing|dino/],
  ['thrift', /fajar market/],
  ['jazz', /nail|beauty|danc/],
  ['wetland', /butterfl/],
  ['bounc', /kids|paradise/],
];
const mistaken = (sharp: RegExp, name: string) =>
  NOT_SHARP.some(([p, n]) => sharp.source.includes(p) && n.test(name.toLowerCase()));
export const isSharp = (c: LaneCard, why: string | null, sharp: RegExp) =>
  !mistaken(sharp, c.name) &&
  (sharp.test(nicheText(`${c.name} | ${why ?? ''}`)) ||
    !!c.kinds?.some((k) => sharp.test(k.replace(/_/g, ' ')) || sharp.test(k)));

export type LaneCard = Pick<
  DiscoverCard,
  'kind' | 'name' | 'niche' | 'placeKind' | 'kinds' | 'openData'
> &
  Partial<Pick<DiscoverCard, 'topic' | 'startsOn'>>;
export type LaneMatch = {
  /** Close, but not the thing itself. */
  also: boolean;
  lane: number;
  label: string;
  why: string | null;
  at: number;
  /** Its own type or our own pick says so, and not only a word in its name. */
  strong: boolean;
  /** As strong, but for a word it ought to say itself: a small park for a run. */
  fair: boolean;
};
const EATS =
  /noodle|fish ?ball|restaurant|eatery|bakery|kitchen|food_stand|fast_food|bubble tea|chicken rice/;
/** Which lane of the activity a card proves it is in. */
export function laneFor(a: Activity, c: LaneCard): LaneMatch | null {
  const text = nicheText(c.name);
  const own = PLAIN(c.name);
  for (const l of lanesOf(a)) {
    const hit = (why: string | null, at: number, proven = true): LaneMatch => {
      const nor = NOT_REALLY[a.key];
      const fair =
        proven &&
        mayLead(c.name, c.kinds ?? []) &&
        !nor?.test(`${text} | ${(c.kinds ?? []).join(' ').replace(/_/g, ' ')}`);
      const strong = fair && (MUST_SAY[a.key]?.test(text) ?? true);
      return { also: l.also, lane: l.index, label: l.lane.label, why, at, strong, fair };
    };
    if (c.kind === 'event') {
      if (l.ev?.test(text)) return hit(null, 100);
      if (l.lane.evTopic && c.startsOn && c.topic === l.lane.evTopic) return hit(null, 100);
      continue;
    }
    const pick = l.picks.get(own);
    if (pick) return hit(pick.why, pick.at);
    if (l.not?.test(text) || (l.lane.indie && CHAIN.test(text))) continue;
    if (c.niche && l.n.has(c.niche.key)) return hit(null, 100);
    if (!c.openData && c.placeKind && l.pk.has(c.placeKind)) return hit(null, 200);
    // A temple is somewhere to visit when a temple is what was asked for.
    if (c.openData && a.key !== 'worship' && CLOSED_OFF.test(text)) continue;
    if (l.k && c.kinds?.some((k) => l.k!.test(k))) return hit(null, 150);
    if (!l.name?.test(text)) continue;
    // "Bounce Teochew Fishball Noodles" is not somewhere to jump.
    const sporty = a.topic === 'sports_fitness' || a.key === 'bowling';
    if (sporty && EATS.test(`${text} ${c.kinds?.join(' ') ?? ''}`)) continue;
    return hit(null, 150, !!l.lane.plain);
  }
  return null;
}

/** What to ask the open data for: its types, and a pattern for names. */
export function activityQuery(a: Activity): {
  niches: string[];
  kinds: string[];
  pattern: string | null;
} {
  // The database searches name and types in one line of text, so "the whole name" becomes "a word".
  const names = a.lanes.flatMap((l) =>
    l.name ? [l.name.replace(/^\^/, '\\b').replace(/\$$/, '\\b')] : [],
  );
  return {
    niches: [...new Set(a.lanes.flatMap((l) => [...list(l.n)]))],
    kinds: [...new Set(a.lanes.flatMap((l) => (l.k ? l.k.split('|') : [])))],
    pattern: names.length ? `(${names.join('|')})` : null,
  };
}

/** Our own places this names, however the apostrophe was typed; and the kinds of ours that fit. */
export const pickNames = (a: Activity): string[] => [
  ...new Set(
    a.lanes.flatMap((l) =>
      (l.picks ?? []).flatMap(([n]) => [n, n.replace(/’/g, "'"), n.replace(/'/g, '’')]),
    ),
  ),
];
export const ownKinds = (a: Activity): string[] => [
  ...new Set(a.lanes.flatMap((l) => [...list(l.pk)])),
];

/** Interests with no activity: none, or the test fails. */
export const INTERESTS_WITHOUT_ACTIVITY = INTERESTS.filter((i) => !BY_INTEREST.has(i.key)).map(
  (i) => i.key,
);
