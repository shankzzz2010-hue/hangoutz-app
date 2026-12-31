// GENERATED from packages/shared/src/guess.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * guess: what someone most likely means when their words are not an activity we list by name
 * (ADR-077). "Play badminton", "abseiling", "learn to make kaya" and "aquascaping" all land on the
 * closest thing we do know, so Explore and the planner answer with something near it instead of
 * nothing. A guess is always said out loud; it never replaces an exact answer.
 *
 * The words below are everyday ones people use for each activity. They are vocabulary, not places.
 */
import { ACTIVITIES, activityOf, ACTIVITY_BY_KEY, type Activity } from './activities.ts';

export type Guess = {
  activity: Activity;
  /** True when only a verb or a filler was in the way: "play badminton" is badminton. */
  sure: boolean;
  /** The part of what they said that decided it. */
  heard: string;
  /** Most of what they said is not explained by it: "studio ghibli" is not a music studio. */
  loose?: boolean;
  /** The word they were spelling, when it was a slip: "badmintn" is badminton. */
  meant?: string;
};

/** Other ways to say it, by activity. Whole words; `|` between them. */
const ALSO: Record<string, string> = {
  running: 'sprint(s|ing)?|fun run|charity run|night race|road race|relay',
  gym: 'muscles?|bulk(ing)?|kettle ?bells?|treadmill',
  strength: 'dead ?lifts?|bench press|squats|strong ?man',
  yoga: 'aerial yoga|yin|vinyasa|stretch(es)?',
  climbing: 'abseil(ing)?|belay(ing)?|climbing walls?|via ferrata|mountaineer(ing)?',
  boxing: 'spar(ring)?|punch(ing)?( bags?)?',
  martial_arts: 'jiu ?jitsu|jujitsu|wushu|samurai|ninjutsu',
  trampolines:
    'ropes? courses?|high ropes|ninja warrior courses?|obstacle courses?|indoor playgrounds?|pole fitness',
  targets: 'target shooting|air ?guns?|gun range|sling ?shots?|crossbow|knife throwing',
  racing:
    'kart(s|ing)?|race ?track|tamiya|mini 4wd|miniature racing|simulated racing|racing simulator',
  skating: 'surf ?skat(e|ing)|roller ?rink|ice rink|curling|roller ?blades?',
  snow: 'snow ?balls?|sled(ding)?|igloo',
  volleyball: 'disc golf|beach (football|games?|frisbee)',
  team_sports:
    'mini olympics|sports day|tug of war|three.?legged race|telematch|polo|rugby|lacrosse',
  golf: 'indoor golf|golf simulators?|putting',
  mini_golf: 'mystery golf|glow.?in.?the.?dark (mini )?golf',
  swimming: 'pools?|open.?water|laps|water polo|water slides?|lazy river',
  watersports:
    'windsurf(ing)?|cable ski(ing)?|wake ?park|indoor surfing|kite ?surf(ing)?|raft(ing)?|flyboard|paddle|mangrove kayak(ing)?|regatta',
  boats:
    'port|harbou?r|container ships?|ferries|batam|bintan|catamaran|luxury boat|cruise cent(re|er)|sailboat|maritime|lighthouses?',
  diving: 'coral|reef|underwater|scuba|marine parks?',
  fishing: 'fishing knots?|angling|rods?|crabbing|jetty|shore fishing',
  thrills:
    'rage rooms?|luge racing|smash(ing)?|extreme|bungy|giant swing|luge|drop tower|free ?fall|wind tunnel',
  theme_parks: 'theme park|amusement|carnivals?|fun ?fairs?|universal studios',
  wellness:
    'steam room|reflexology|foot massage|hot springs?|float(ation)? (tank|therapy)|couples.? massage|pamper(ing)?|facial massage',
  hiking:
    'trek|henderson waves|southern ridges|jungle|rain ?forest|ridges?|quarry|quarries|nature (reserve|park)s?|tree ?tops?|canopy',
  walks:
    'on foot|walk (from|across|around|through|along)|pavements?|back alleys?|lanes?|side streets?|neighbou?rhoods?|river ?side|waterfront|rail corridor|round island route|\\d+ ?km|steps',
  cycling:
    'tandem|folding bikes?|bicycles?|pedal|park connector network|adventure loop|penny farthing',
  beach:
    'sand ?castles?|sea ?shells?|shells|shore|coast(al)?|intertidal|tide ?pools?|sun ?bath(e|ing)|sun ?tan(ning)?',
  islands: 'st\\.? john.?s|lazarus|sisters.? islands?|kusu|ubin|lagoon',
  sunset:
    'golden hour|sea ?view|vantage|viewpoints?|roof ?top gardens?|observation deck|sky ?park|light trails|dusk|dawn|horizon|sky ?garden',
  stargazing: 'observatory|constellations?|moon|space|planets?|eclipse|meteor|night ?sky|milky way',
  picnic: 'pot ?luck|grill(ing)?|charcoal|outdoor (meal|lunch)|barbeque',
  kites: 'paper.?planes?|gliders?|boomerang',
  wildlife:
    'crocodiles?|monitor lizards?|bats?|monkeys?|macaques?|sea stars?|crabs|nocturnal|wild animals?|reptiles?|pandas?|bird paradise|wetlands?|biodiversity|native species|sanctuary',
  aquarium:
    'aquascap(e|ing)|koi|jellyfish|betta|freshwater fish|marine life|paludariums?|turtles?|tortoises?',
  gardens:
    'bonsai|kokedama|moss|succulents?|cactus|herbs?|micro ?greens|trees|botanic(al)?|flower dome|cloud forest|compost(ing)?|vermicompost(ing)?|horticulture|green ?house|medicinal plants|mushrooms?|native plants|balcony garden|ecosystem|isopods?',
  farms:
    'hydroponics?|aquaponics?|vegetables?|goats?|frog farm|urban farm(s|ing)?|harvest|bees?|bee ?keeping|honey|chickens?|farm ?stay',
  dogs: 'grooming|dog walker|puppies|rabbits?|hamsters?',
  geocaching: 'scavenger|clue hunt|citywide (game|bingo)|bingo|photo hunt|orienteering|city game',
  cafes: 'cafe|book cafe|plant.?filled cafe|rooftop cafe|hidden cafe|themed cafe|coffee ?shop',
  coffee: 'cupping|roast(ing)?|beans|pour ?over|cold brew|barista',
  tea: 'chinese tea|tea leaves|gongfu tea|afternoon tea|tea set|kombucha',
  bubble_tea: 'pearls|brown sugar milk',
  brunch: 'pancakes?|eggs benedict|kaya toast|dim ?sum',
  hawker:
    'kopitiam|prata|laksa|chicken rice|nasi (lemak|padang|briyani|biryani)|satay|char kway teow|rojak|bak kut teh|curry puffs?|popiah|mee (siam|rebus|goreng|pok)|hokkien mee|wanton mee|fish ?ball|zi ?char|food crawl|economy rice|cai ?png|roti|murtabak|carrot cake|oyster omelette|chilli crab|stalls?|heritage food|vending.?machine',
  desserts:
    'kueh|kuih|ice kachang|sweet shops?|donuts?|doughnuts?|macarons?|souffle|tiramisu|candy|sweet tooth|acai|froyo|frozen yogh?urt|mochi|tang ?yuan|egg tarts?',
  bakeries: 'loaf|bagels?|buns?|confectioner(y|ies)|patisserie',
  supper: '2 ?am|3 ?am|24.?hours? food|after midnight|night owl',
  markets:
    'pop.?up market|market stalls?|provision shops?|food truck|car ?boot sale|ramadan bazaar|geylang serai|christmas market',
  eating_out:
    'omakase|tasting menu|chef.?s (table|counter)|fine dining|buffet|steam ?boat|hot ?pot|k-?bbq|korean (food|bbq|restaurants?)|japanese food|sushi|ramen|pasta|pizza|steak|burgers?|seafood|vegetarian|vegan|halal|peranakan (food|meal)|private dining|supper clubs?|dine in the dark|complete darkness|speakeasy|degustation|cuisines?|mystery restaurant|progressive dinner|bistro|tapas|indian food|thai food|western food|mookata|mala',
  cooking:
    '(make|making|cook|fold|learn to make)( your own| my own)? (dumplings?|kaya|laksa|pasta|sushi|ramen|kueh|chocolate|ice cream|bread|cakes?|chilli crab|chicken rice|pizza)|chef|recipes?|dinner party|sushi.?making|kueh.?making|cook ?off|dessert.?making|bake ?off',
  pottery: 'kilns?|dragon kiln|mug painting|glaz(e|ing)|hand.?building|sculpt(ing|ure)?|terracotta',
  crafts:
    'from scratch|silver ?smith(ing)?|rings?|wallets?|glass ?blow(ing)?|stained glass|wax carving|wood ?carving|carpentry|furniture( restoration)?|upcycl(e|ing)|macram[eé]|mosaics?|paper ?making|book ?bind(ing)?|origami|scrap ?books?|bead(s|ing)|candles?|soap|resin|taxidermy|insect (framing|pinning)|fountain pen ink|time capsule|tufting|leather|perfume|tile painting|batik|card ?making|paludarium|terrariums?',
  yarn: 'punch needle|cross.?stitch(ing)?|weav(e|ing)|loom|quilt(ing)?|tailor(ing)?|textiles?|needle(work|point)?|felt(ing)?',
  art: 'water ?colou?r|acrylic|oil paint(ing)?|charcoal (sketch|draw)(ing)?|figure drawing|portraits?|graffiti workshop|ink painting|doodl(e|ing)|colou?ring|illustrat(e|ion|or)|canvas|paint and sip|blind art|canvas painting|community art',
  zines:
    'lino ?cut|screen ?print(ing)?|gyotaku|fish.?print(ing)?|cyanotype|letterpress|block print(ing)?|stamp carving|magazine',
  models:
    'lego building|tamiya cars?|model (trains?|ships?|aircraft|railway|cars?)|dioramas?|figurine painting|scale models?|ship in a bottle|slot cars?',
  photography:
    'interviews?|photograph(s|er|ing)?|photo ?shoots?|macro|long exposure|time.?lapse|pinhole|camera|cameras|polaroid|dark ?room|develop (your own )?film|film rolls?|short films?|documentar(y|ies)|stop.?motion|animation|video editing|colou?r grading|vlogs?|podcasts?|cinematic|film a|shoot a|fashion shoot',
  museums:
    'national museum|artscience|asian civilisations|museum of|intan|philatelic|science of|air force museum|heritage gallery|maritime gallery',
  galleries: 'national gallery|installation art|art (week|exhibition)|curator|sam at',
  heritage:
    'kampongs?|colonial|old (buildings?|shops|estates?|maps|railway|cemetery)|cemeter(y|ies)|monuments?|archives?|history (talk|walk)|railway station|boundary markers|traditional (trades?|shops?|crafts?)|barber|signboard|incense|chinese medicine|disappearing|hdb history|rattan|old.?school|shop ?houses|museum trail|civil defence',
  war_history:
    'battle ?box|war ?time|military|ford factory|kranji war|changi chapel|tunnels?|gun battery|soldiers?|japanese occupation',
  murals: 'wall art|public art|sculptures?|street signs|merlions?|statues?',
  architecture:
    'stair ?cases?|spiral stairs|bridges?|under ?pass(es)?|blocks?|industrial estates?|unusual (blocks?|toilets?|lifts?)|doors|letter ?boxes|facades?|skyscrapers?|playground designs?|overhead bridges?',
  worship: 'monks?|shrines?|pagoda|haw par villa|religious|thaipusam|meditation hall',
  thrifting:
    'flea|used (clothes|goods)|carousell|garage sale|retro shops?|salvation army|memorabilia|old toys|vintage (clothing|clothes|sneakers|cameras?|keyboards?)',
  shopping:
    'complex|stationery|fountain pens?|jewell?ery|home ?ware|furniture shop|hardware shop|design stores?|hobby (stores?|shops?)|mustafa|bugis street|sim lim|watches|fragrance|souvenirs?|camera equipment|outlet|plaza|orchard road|textile',
  beauty:
    'lashes|brows|spa facial|hair ?(colou?r|dye|cut)|barber ?shop|colou?r analysis|make.?over',
  exploring:
    'secret|mystery location|unknown|unfamiliar|adventures?|bucket ?list|challenge|discover(y)?|strange|unusual|quirky|lesser.?known|by accident|get lost|no.?phone|full day|island exploration|random (stop|street)|without (maps|a map|spending)|playgrounds?|oldest|ghost',
  quiet:
    'sit|bench|peaceful|silence|rest|nap|recharge|unwind|journal|people watch|do nothing|rain|watch the rain',
  transit:
    'interchanges?|terminals?|east.?coast line|circle line|north.?south line|stations?|public transport|aviation|aircraft|air ?planes?|flights?|flight simulators?|jewel changi|seletar airport|changi airport|vintage (bus|car|sidecar)|vespa',
  karaoke: 'mic|duets?|private room singing',
  live_music:
    'dj sets?|silent disco|raves?|symphony|chamber|recital|acoustic|indie music|local band|music bar|jazz bar|festival set|open.?air concert',
  theatre:
    'stage|experimental theatre|broadway|cultural (dance|performance)|chinese opera|wayang|symphony orchestra|classical concert|mentalis(t|m)|magic (tricks?|show)|juggling',
  comedy: 'open mic comedy|funny|laugh|roast',
  play_music:
    'erhu|guzheng|violin|ukulele|cello|flute|synthesi[sz]ers?|beat ?box(ing)?|sing(ing)? class|recording studio|music theory|bass|kpop band|a cappella',
  poetry:
    'poetry slam|haiku|creative writing|story ?telling|letters?|letter writing|post ?cards?|post ?crossing|author|literary|writers.? festival|love letters',
  vinyl: 'turntables?|lps?|albums?|old records',
  dance:
    'swing dancing|choreography|dance (social|studio|battle)|tango|contemporary|waltz|street ?dance',
  kpop: 'idols?|korean pop|photo ?cards?|light ?sticks?|fan ?meet',
  board_games:
    '(play|learn) bridge|jigsaw|puzzle|rubik|speed ?cub(e|ing)|rummi(kub)?|monopoly|sudoku|crosswords?|board game (tournament|convention)|bridge (club|game|cards)|contract bridge|poker face',
  games:
    'game show|general knowledge|quiz night|charades|party games|competition|bingo night|projection games',
  chess: 'chess tournament|play go|learn go|go board|checkmate|board of go',
  trading_cards:
    'magic: the gathering|card collecting|booster packs?|rare cards|cardistry|sports cards',
  dnd: 'war ?games?|dungeon master|campaign|larp',
  collecting: 'banknotes|old coins|medals|collect(ion|or|ing)?|autographs|enamel pins',
  escape_rooms: 'lock ?picking|puzzle rooms?|clues|whodunn?it|real escape|science escape',
  arcades:
    'claw|rhythm (arcade )?games?|crane games?|retro arcade|skee ?ball|air hockey|electronic darts',
  vr: 'augmented reality|ar games?|simulators?|immersive|metaverse|hologram',
  video_games:
    'e.?sports|gaming (tournament|convention)|mobile legends|minecraft|switch|steam deck|computer games|lan cafe',
  movies:
    'screenings?|outdoor (movies?|cinema|screening)|film festival|private cinema|open.?air cinema|popcorn',
  anime:
    'comic (con|convention|books?|shops?)|cosplay(er)?|manga cafe|figurines|otaku|toy (fair|shops?)|doujin',
  keyboards:
    'key ?caps|raspberry pi|circuits?|soldering|lego robotics|gadget shops?|audiophile|headphones',
  studying:
    'study|exams?|revise|assignments?|silent room|quiet room|libraries|every public library',
  reading:
    'novels?|literature|rare.?book|book fair|book donation|indie bookstores?|second.?hand books?',
  working: 'laptop|remote work|meeting room|hot ?desk',
  languages:
    'mandarin|cantonese|hokkien|malay|tamil|korean lessons?|japanese lessons?|french lessons?|spanish lessons?|hangul|conversational',
  talks:
    'open lecture|discussions?|dialogue|forums?|panel|debate (night|competition)|speech|public policy|history talk|curator talk|ted ?x?|toast ?masters|negotiation|leadership',
  science:
    'arduino|robots?|3d model(l?ing)?|laser cut(ting)?|makerspaces?|prototype|drone building|solar|engineering|capture.the.flag|cyber ?security|hacking|app development|web development|website|chatbots?|machine learning|ai tools|data analytics|statistics|marine engineering|energy|invent(ion|ing)|innovation|clock making|first aid|survival skills|discovery centre',
  careers:
    'start.?up (events?|networking)|business (case|plan)|pitch(ing)?|stock market|financial model(l?ing)?|investing|portfolio|resume|entrepreneurship|product design|design thinking|graphic design|ui ?ux',
  volunteering:
    'tutor|distribute|donat(e|ion)|soup kitchen|animal shelter|elder(ly|s)|nursing homes?|groceries|tree.?planting|restor(e|ation)|conservation|citizen science|surveys?|fund ?rais(er|ing)|acts of kindness|kindness|migrant workers?|blood drive|help (out )?at|teach (kids|children|someone)|homework cent(re|er)|clean the beach|community (garden|project|initiative)|inclusion|habitat',
  meet_people:
    'couples?|romantic|anniversary|proposal|blind date|new friends|ice ?breakers?|group chat meet|reunion|birthday',
  cat_cafes: 'cat|kittens?|dog cafe|bird cafe|bird.?themed cafe|otter cafe|animal petting',
  festivals:
    'national day|new year.?s eve|christmas|deepavali|hari raya|chinese new year|cny|mid.?autumn|lanterns?|chingay|i light|night festival|river hongbao|count ?down|convention|fair|art market|sneaker ?con|sustainability festival',
  kids: 'baby|babies|child|play ?dates?|story ?time|kid friendly|parents?|water play',
  camping: 'overnight|sleep ?over outdoors|bonfire|campfire|staycation',
  horses: 'saddle|stables?|equestrian',
  badminton: 'shuttle ?cocks?',
  pickleball: 'racket sports?|racquet sports?',
  tennis: 'racquetball',
  basketball: 'street ball|dunk',
  football: '5.?a.?side|kick ?about|penalty shoot ?out',
  gymnastics: 'cartwheels?|backflips?|handstands?|calisthenics',
  meditation: 'breathing|gong bath|crystal bowls|zen',
  bowling: 'cosmic bowling|strikes?|ten ?pin',
  pool_tables: 'cue|carom',
  darts: 'bullseye',
  watch_sport: 'premier league|world cup|grand prix|sports bar|big screen match|stadium',
  laser_tag: 'gel ?blasters?|foam guns',
  pokemon: 'pok[eé]mon.*',
  food_festivals: 'food truck festival|food fair',
  little_india: 'jasmine|garlands|indian sweets',
  chinatown: 'smith street|temple street',
  kampong_gelam: 'sultan mosque|kampong glam|carpets',
  katong: 'katong laksa|peranakan (tiles|houses?)',
  civic: 'esplanade|anderson bridge|cavenagh bridge|helix bridge|singapore river',
};

const PLAIN = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’`]/g, "'")
    .replace(/[^\p{L}\p{N}&':$.]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** What people put before the thing itself. */
const VERB =
  /^(?:(?:i|we) (?:want|wanna|would like|feel like|need)(?: to)?|let'?s|can we|to|play(?:ing)?|learn(?:ing)?(?: (?:how )?to| about)?|try(?:ing)?(?: out)?|visit(?:ing)?|explor(?:e|ing)|attend(?:ing)?|join(?:ing)?|take(?: up)?|taking|go(?:ing)?(?: on| for| to)?|have|having|do(?:ing)?|watch(?:ing)?|see|find|discover|browse|practi[sc]e|organi[sz]e|host|enter|compete in|participate in|experience|book|rent|get|hunt for|search for|shop for|look for|solve|build(?:ing)?|create|make|a|an|the|some|any|my|our|your own|own|beginner|traditional|unusual|good|nice|cool|fun|best|cheap|local|competitive|indoor|outdoor|live|public|private|group|giant|themed) /;
const END =
  / (?:in singapore|singapore|near me|nearby|spots?|places?|ideas?|today|tonight|tomorrow|with (?:my )?friends|together|sessions?|clubs?|groups?|class(?:es)?|lessons?|courses?|workshops?|experiences?|challenges?|competitions?|tournaments?|events?|games?|activit(?:y|ies)|where available|when open|for beginners)$/;

/** Said in too many requests to settle one alone. */
const WEAK =
  /^(food|games?|shops?|shopping|art|arts|music|walks?|walking|space|history|port|rest|sit|cat|tech|work|working|figures?|competition|challenge|adventures?|stations?|discover(y)?|unusual|oldest|collect(ion|or|ing)?|neighbou?rhoods?|blocks?|training|exercise|photograph(s|er|ing)?|events?|write|writing|read|reading|help|local|play|shows?|make something|things|views?|friends|couples?|adventure day|ice|sea|coast(al)?|stage|energy|nature (reserve|park)s?|plaza|steps|lanes?|doors|fair|albums?|letters?|bass|pools?|touch|slides|rides|box|race ?track|explor(e|ing)|secret|convention|birthday|study|cross|building|marina|browse|create|museum of|trees|horizon|terminals?)$/;

const TESTS: ReadonlyArray<{ a: Activity; re: RegExp; own: boolean }> = [
  ...ACTIVITIES.map((a) => ({ a, re: new RegExp(`\\b(?:${a.words})\\b`, 'g'), own: true })),
  ...Object.entries(ALSO).flatMap(([key, words]) => {
    const a = ACTIVITY_BY_KEY.get(key);
    return a ? [{ a, re: new RegExp(`\\b(?:${words})\\b`, 'g'), own: false }] : [];
  }),
];

/** Every plain word in the vocabulary, for typos: "badmington", "potery". */
const WORDS = new Map<string, string>();
for (const a of ACTIVITIES)
  for (const w of `${a.label.toLowerCase()} ${a.words}`.match(/[a-z]{5,}/g) ?? [])
    if (!WORDS.has(w) && !/^(class|classes|clubs?|places?|meets?|other|music)$/.test(w))
      WORDS.set(w, a.key);

/** How many letters are wrong, missing, extra or swapped. */
function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  return d[a.length]![b.length]!;
}

const LITTLE =
  /^(a|an|the|some|any|my|our|to|in|at|on|of|for|with|and|or|by|near|from|i|we|me|us|it|is|be|do|go|get|see|try|play|learn|make|take|have|find|visit|watch|build|join|ride|want|good|nice|cool|fun|best|new|old|place|places|class|classes|lesson|lessons|friends?|day|night|singapore|spots?|shops?|stores?|things?|something|somewhere)$/;
/** Words of theirs that say something and have nothing to do with the guess. */
function isLoose(q: string, heard: string): boolean {
  const had = new Set(heard.split(' '));
  const over = q.split(' ').filter((w) => w.length > 2 && !had.has(w) && !LITTLE.test(w) && !WORDS.has(w)); // prettier-ignore
  return over.join('').length > 0 && over.join('').length >= heard.replace(/ /g, '').length * 0.75;
}

/** Only a verb or a filler stands between the words and an activity we list. */
function withoutVerb(text: string): Guess | null {
  let q = PLAIN(text);
  for (let i = 0; i < 6 && q; i++) {
    const hit = activityOf(q);
    if (hit && !hit.where) return { activity: hit.activity, sure: true, heard: q };
    const next = q.replace(VERB, '');
    const cut = next === q ? q.replace(END, '') : next;
    if (cut === q) return null;
    q = cut;
  }
  return null;
}

/**
 * The best reading of the words: exact, then with the verb taken off, then by the most telling thing
 * said in them, then by spelling. Null only when nothing in it sounds like something to do.
 */
export function guessActivity(text: string): Guess | null {
  const q = PLAIN(text);
  if (q.length < 3) return null;
  const direct = activityOf(q);
  if (direct && !direct.where) return { activity: direct.activity, sure: true, heard: q };
  const bare = withoutVerb(q);
  if (bare) return bare;

  let best: { a: Activity; score: number; heard: string } | null = null;
  const total = new Map<string, number>();
  for (const { a, re, own } of TESTS) {
    for (const m of q.matchAll(re)) {
      const heard = m[0];
      if (!heard) continue;
      // Longer phrases tell more; the last thing named is usually the thing itself ("a cafe in a
      // bookstore" aside); words said about anything count for little.
      const tail = (m.index + heard.length) / q.length;
      const score =
        (WEAK.test(heard) ? 0.35 : 1) *
        (heard.length + 6 * (heard.split(' ').length - 1)) *
        (0.8 + 0.2 * tail) *
        (own ? 1 : 1.05);
      const sum = (total.get(a.key) ?? 0) * 0.5 + score;
      total.set(a.key, sum);
      if (!best || sum > best.score) best = { a, score: sum, heard };
    }
  }
  if (best && best.score >= 1)
    return { activity: best.a, sure: false, heard: best.heard, loose: isLoose(q, best.heard) };

  // Spelled a little wrong.
  let near: { key: string; off: number; heard: string; meant: string } | null = null;
  for (const w of q.split(' ')) {
    if (w.length < 5) continue;
    for (const [known, key] of WORDS) {
      if (Math.abs(known.length - w.length) > 2) continue;
      const off = slips(w, known);
      if (off <= (w.length > 6 ? 2 : 1) && (!near || off < near.off))
        near = { key, off, heard: w, meant: known };
    }
  }
  const a = near && ACTIVITY_BY_KEY.get(near.key);
  // "Potter" is one letter from "pottery", and Harry is nobody's typo: only a slip on its own, or among
  // words we know, is put right without asking.
  const loose = near ? isLoose(q, near.heard) : false;
  return a ? { activity: a, sure: near!.off === 1 && !loose, heard: near!.heard, meant: near!.meant, loose } : null; // prettier-ignore
}
