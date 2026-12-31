// GENERATED from packages/shared/src/aiplanner/themes.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * themes: every mood, look and idea on the founder's list of 600 (2026-12-31), and what to do about
 * each (ADR-102). Said on its own or inside a sentence, a theme means its line here, before anything
 * its letters happen to sound like: "cryptic" is not crying. The list itself is
 * fixtures/themes.txt, and a test holds every line of it to an answer.
 */
type Line = readonly [does: string, said: string];
const LINES: readonly Line[] = [
  // Culture and heritage
  ['heritage chinatown little_india kampong_gelam katong museums worship', 'cultural|multicultural|traditional|local culture|global culture|cultural exchange|cross-cultural|folklore|folkloric|anthropological|indigenous|authentic|past meets present'],
  ['museums heritage worship galleries', 'art history'],
  ['worship heritage kampong_gelam chinatown little_india', 'religious heritage'],
  ['chinatown worship tea heritage', 'chinese culture'],
  ['kampong_gelam heritage hawker museums', 'malay culture'],
  ['little_india worship heritage', 'indian culture'],
  ['civic architecture museums heritage', 'western culture|colonial|royalty|political history'],
  ['war_history museums heritage', 'military history|historical reenactment'],
  ['boats museums heritage beach', 'maritime history'],
  ['katong heritage museums', 'peranakan'],
  ['languages reading', 'linguistic|language learning'],
  ['reading', 'literary|bookish|classic literature|book discussions'],
  ['architecture civic heritage worship', 'architectural|architecture|old architecture'],
  // Art and making
  ['art galleries pottery crafts murals zines', 'artistic|creative|artsy|avant-garde|experimental|bohemian|illustrative|find inspiration|find your spark|inspirational'],
  ['crafts pottery yarn zines art', 'crafty|handmade|diy|diy culture|maker culture|skill-building|workshops|masterclasses|reclaimed|restoration|learning something new'],
  ['galleries architecture shopping cafes', 'design-led|curated|minimalist|monochrome'],
  ['pottery galleries murals', 'sculptural'],
  ['murals galleries zines', 'subculture'],
  ['movies theatre photography', 'film-inspired|satirical'],
  ['sunset architecture photography boats galleries', 'cinematic|dramatic|spectacular|blue hour'],
  ['theatre comedy live_music', 'theatrical|live performances|dance performances|cultural performances|immersive theatre|spectator'],
  ['theatre live_music museums', 'golden age|timeless|classic'],
  ['live_music play_music vinyl', 'musical|indie|jazz|street performances|underground'],
  ['poetry live_music comedy', 'poetry'],
  ['shopping thrifting', 'fashion-forward|fashion|streetwear|retail therapy'],
  // Adventure
  ['thrills climbing trampolines racing targets watersports', 'adventurous|thrilling|extreme|adrenaline|daring|fearless|high-energy|action-packed|wild|feel alive|stepping outside your comfort zone|challenge yourself|challenging|empowering|confidence-building|resilience|energetic|let loose'],
  ['exploring islands hiking markets murals', 'spontaneous|exploratory|expedition|uncharted|unexplored|discovery|wanderlust|globetrotter|travel-inspired|around the world|faraway feeling|exotic|backpacking|micro-adventure|try something new|fresh perspective|bucket list|first-timers|spontaneous discovery|serendipitous|surprising|unexpected|24-hour adventures|city adventures'],
  ['camping hiking climbing targets fishing', 'survival|rugged|outdoor adventure'],
  ['climbing badminton bowling pool_tables laser_tag targets', 'competitive|friendly rivalry|competitive sports'],
  ['exploring thrifting markets museums vinyl zines', 'offbeat|unconventional|unusual|quirky|obscure|underrated|niche|one-of-a-kind|weird|wonderful|absurd|surreal|oddities|curiosities|unpopular interests|obsession-worthy|hyper-specific|alternative|independent|random|ironic|camp|deep dives|rabbit holes|unfiltered'],
  ['watersports swimming beach boats', 'water adventure|summer vibes'],
  ['thrills', 'airborne'],
  ['racing thrills skating cycling', 'speed'],
  ['trampolines climbing thrills', 'obstacle course'],
  ['geocaching escape_rooms exploring', 'treasure hunt|quest'],
  ['cycling islands transit beach farms', 'road trip|road-tripping'],
  // Outside
  ['hiking gardens walks wildlife', 'nature|green|reconnect with nature|jungle|mountainous|mountain escape|forest'],
  ['walks gardens picnic beach', 'fresh air|evening stroll|carefree|slow down|be present|simple pleasures'],
  ['gardens farms', 'botanical|floral|gardening'],
  ['beach islands watersports aquarium', 'oceanic|coastal|beachy|seaside|island life|tropical|resort vibes'],
  ['farms islands hiking', 'countryside|farm life|village life|rustic|cottagecore'],
  ['walks picnic boats', 'riverside|lakeside'],
  ['sunset walks beach hiking', 'sunrise|dawn patrol|golden hour|twilight|scenic'],
  ['stargazing science', 'astronomical|astronomy|moonlit'],
  ['museums hiking science', 'geological'],
  ['volunteering farms gardens thrifting', 'eco-conscious|sustainable|environmental|eco-friendly|sustainable living'],
  // Looks and atmosphere
  ['cafes galleries photography sunset gardens', 'aesthetic|dreamy|ethereal|pastel|coquette|elevated everyday|little luxuries'],
  ['aquarium gardens theatre cat_cafes crafts', 'whimsical|magical'],
  ['worship museums tea escape_rooms', 'mystical|occult-inspired|witchy|hidden worlds'],
  ['cafes tea reading quiet board_games', 'cosy|comfort|homebody|introvert-friendly|solo|monsoon mood'],
  ['theme_parks markets shopping desserts', 'maximalist|carnival|festive|holiday|public holiday|school break|weekend|seasonal'],
  ['eating_out galleries civic boats tea', 'elegant|luxurious|glamorous|old money|bougie|splurge|aspirational'],
  ['cafes murals architecture coffee', 'industrial|urban lifestyle|backstreet'],
  ['thrifting vinyl collecting photography', 'vintage|retro|old-school|antique|analog'],
  ['vr arcades science games', 'futuristic|cyberpunk|retro-futurism|future-focused|technological|innovation'],
  ['arcades sunset markets karaoke', 'neon|neon nights|after dark'],
  ['architecture worship museums reading', 'gothic|dark academia'],
  ['reading museums cafes studying', 'light academia|academic|research|productive'],
  // People
  ['karaoke bowling escape_rooms board_games laser_tag arcades', "with friends|group bonding|boys' day out|teamwork|togetherness|collaborative|interactive|interactive entertainment|reunion|celebratory|party|make memories|playful|mischievous|feel-good|happy"],
  ['cafes crafts shopping desserts beauty', "girls' day out"],
  ['sunset pottery eating_out desserts gardens boats', 'date night|romantic|double date|couples'],
  ['kids wildlife aquarium museums picnic', 'family-friendly|sibling bonding'],
  ['meet_people board_games bowling', 'meet new people|social butterfly|community|reconnect|conversation starters'],
  ['careers talks', 'networking|entrepreneurial'],
  ['volunteering farms dogs cat_cafes', 'wholesome|heartwarming'],
  // Feelings
  ['quiet walks sunset cafes gardens', 'melancholic|bittersweet|sentimental|reflective|reflection|introspection|soul-searching|self-discovery|fearful|personal growth'],
  ['cat_cafes desserts gardens live_music', 'uplifting|comforting|celebrate yourself|treat yourself'],
  ['gym running climbing', 'motivated|motivation|athletic|high intensity|fitness challenges'],
  ['boxing thrills karaoke targets trampolines', 'cathartic'],
  ['pottery gardens wellness meditation quiet', 'therapeutic|self-care|reset|recharge|unwind|decompress|peaceful|slow living|mindful living|minimalist living|weekday escape|local escape|escape reality|staycation'],
  ['meditation yoga gardens tea', 'zen|mindful|mindfulness|mind-body|balance'],
  ['wellness beauty', 'pampering|wellness|recovery'],
  // Food
  ['eating_out tea', 'fine dining'],
  ['hawker eating_out food_festivals', 'foodie|savoury|comfort food|food adventure|international cuisine|world cuisines|must-try'],
  ['hawker markets', 'street food|local delicacies|hawker culture|budget eats'],
  ['markets hawker food_festivals', 'food markets'],
  ['desserts bakeries', 'sweet tooth|dessert crawl'],
  ['tea', 'tea culture'],
  ['coffee cafes', 'coffee culture'],
  ['cafes gardens cooking', 'healthy'],
  // Games
  ['video_games arcades vr', 'gaming|competitive gaming|internet culture|meme-worthy'],
  ['escape_rooms board_games', 'trivia|quiz night|puzzle-solving|problem-solving|cryptic'],
  ['escape_rooms board_games', 'mystery|detective|suspenseful|thriller|unsolved mysteries|true crime|midnight mysteries'],
  ['dnd board_games trading_cards vr', 'role-playing|fantasy'],
  ['science vr models movies', 'sci-fi'],
  ['collecting anime trading_cards models vinyl', "fandom|collectors|collectors' paradise"],
  ['board_games science trading_cards anime museums', 'nerdy|geeky|nerd culture'],
  ['vinyl thrifting', 'record collecting'],
  // Ideas
  ['science museums talks', 'intellectual|educational|curious|curious minds|scientific|mathematical|engineering|experimental science'],
  ['talks book_clubs reading museums', 'philosophical|economics|political|debate|psychological|current affairs|big ideas'],
  ['chess board_games', 'strategy'],
  // Remembering
  ['arcades thrifting heritage hawker collecting', 'nostalgic|throwback|childhood|school days|memory lane|90s|2000s|y2k'],
  ['heritage exploring war_history architecture', 'forgotten places|lost singapore|abandoned places|secret histories|urban exploration|dark tourism|forbidden'],
  ['board_games', 'traditional games'],
  // When
  ['supper karaoke arcades sunset', 'midnight|late night|night owl|all-nighter'],
  ['running walks brunch sunset', 'early morning'],
  ['festivals markets live_music', 'festivals|parades|light shows|projection art|pop-up events|global festivals|christmas|new year'],
  // Finding
  ['exploring murals markets heritage cafes', 'hidden gems|secret spots|off-the-beaten-path|neighbourhood|local|city break'],
  ['civic boats gardens chinatown', 'touristy|tourist in your own city'],
  ['galleries vr aquarium museums', 'immersive'],
  // Moving
  ['walks yoga tai_chi swimming', 'low intensity|stretching'],
  ['dance gym yoga', 'movement'],
  ['strength gym climbing', 'strength'],
  ['badminton tennis table_tennis pickleball', 'racket sports'],
  ['gym running walks cycling', 'outdoor fitness'],
  ['watch_sport', 'sports events'],
  // Spooky
  ['escape_rooms war_history heritage exploring', 'eerie|supernatural|paranormal|macabre|unsettling|urban legends|ghost stories|halloween|spooky season'],
  ['museums worship heritage', 'mythological|ancient civilisations|east asian|southeast asian'],
  ['murals', 'street art|graffiti'],
  ['comedy live_music', 'open mic|poetry slam'],
  ['live_music theatre', 'choir'],
  ['movies', 'film screenings|independent cinema|documentaries|old cinemas|cult classics'],
  ['sunset', 'fireworks'],
  ['galleries', 'contemporary art|classical art|gallery hopping|exhibitions|international art'],
  // How people really say it
  ['thrills theme_parks arcades trampolines karaoke', 'giddy'],
  ['live_music movies vinyl reading', 'noir'],
  ['climbing hiking watersports crafts studying', 'ambitious'],
  ['cafes walks beach hawker board_games', 'lepak|lepaking|lepak spot|lepak spots|place to lepak|places to lepak|somewhere to lepak|spot to lepak|hangout spot|hangout spots|hang out spot'],
  ['walks gardens sunset cafes', 'hot girl walk|hot girl walks|mental health walk|silly little walk'],
  ['boxing thrills karaoke targets', 'villain era|villain arc|revenge era'],
  ['sunset galleries civic photography boats', 'main character|main character energy|main character moment'],
  ['wellness gardens cafes yoga', 'clean girl|clean girl aesthetic|that girl|soft life'],
  ['gym climbing boxing running', 'gym bro|gym bro day|gains|get shredded'],
  ['little_india kampong_gelam chinatown gardens katong', 'overseas|feel overseas|like im overseas|another country|abroad'],
  ['islands hiking farms', 'ulu|no one goes|nobody goes|away from people|middle of nowhere|deserted'],
  ['arcades vr karaoke games', 'brainrot|brain rot|turn my brain off'],
  ['hawker supper eating_out', 'shiok|shiok food|sedap'],
  ['heritage war_history', 'old hospital|old changi hospital'],
  // Little money
  ['walks hiking heritage murals beach galleries markets', 'affordable|budget-friendly|free'],
]; // prettier-ignore

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[-\s]+/g, ' ')
    .trim();
const BY = new Map(LINES.flatMap(([does, said]) => said.split('|').map((s) => [plain(s), does.split(' ')] as const))); // prettier-ignore
/** Too ordinary to mean anything in the middle of a sentence. */
const ALONE =
  /^(free|local|green|speed|classic|camp|holiday|weekend|random|movement|balance|happy|research|comfort|party|community|strategy|festive|quest|solo|classic|political|indie|independent|wild|nature|dramatic|fashion|jazz|poetry|mystery|architecture|recovery|discovery|tropical|savoury|seasonal|authentic|challenging)$/;
const INSIDE = [...BY.keys()].filter((k) => !ALONE.test(k)).sort((a, b) => b.length - a.length);

/** The theme they named, as a whole or, when `inside`, somewhere in what they said. */
export function themeOf(
  text: string,
  inside = false,
): { does: readonly string[]; label: string } | null {
  const t = plain(text).replace(/^(?:something|somewhere|anything|a|an|some|feeling|i'?m|im|very|really|so|kinda|give me|i want) +/g, '').replace(/ (?:vibes?|mood|day|stuff|things?|energy|aesthetic|era)$/, ''); // prettier-ignore
  const whole = BY.get(plain(text)) ?? BY.get(t);
  const say = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
  if (whole) return { does: whole, label: say(BY.has(plain(text)) ? plain(text) : t) };
  if (!inside) return null;
  const k = INSIDE.find((x) => ` ${t} `.includes(` ${x} `));
  return k ? { does: BY.get(k)!, label: say(k) } : null;
}
