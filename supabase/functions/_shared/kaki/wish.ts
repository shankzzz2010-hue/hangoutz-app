// GENERATED from packages/shared/src/wish.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * wish: the very thing somebody typed, and how well a place answers it (ADR-100). "Ramen", "football
 * jersey" and "harry potter" are not activities: they are a dish, something to buy and something to be a
 * fan of. Each place gets a match from 0 to 1 from its own name and kinds, and nothing else: never from
 * who is asking. When no place has any, the answer is that we know none, and what is like it says so.
 * The words here are vocabulary, not places. New things go in THINGS.
 */
import { moodKinds, type MoodKind } from './moods.ts';
import { activityOf } from './activities.ts';
import { nicheText } from './niches.ts';

export type Wish = {
  /** "Football jerseys": what we took it as. */
  label: string;
  /** Activities whose places are the next best thing. */
  like: readonly string[];
  /** 0 not it at all, up to 1 exactly it. */
  fit: (name: string, kinds?: readonly string[]) => number;
  /** Not the whole of it but the thing itself: any burger, when no halal one is known. */
  near?: (name: string, kinds?: readonly string[]) => number;
  /** From our own table, rather than the words as they stand. */
  known: boolean;
  /** A pattern to look places up by, wider than `fit`, which still has to say yes. */
  find?: string;
};

type Thing = {
  said: string;
  label: string;
  like: string;
  /** In the name, or in the kinds: beyond doubt. */
  is?: string;
  /** Most likely has it. */
  may?: string;
  not?: string;
  /** Proved the way a feeling proves it (`moods.ts`): the real bookshops, not whatever is filed as one. */
  as?: MoodKind;
  /** The word alone in a name proves nothing: "Social Space" is no planetarium. */
  strict?: true;
};
const FOOD_SHOP = 'restaurant|eatery|bakery|coffee|bubble tea';
const KPOP =
  'bts|blackpink|new ?jeans|twice|seventeen|stray kids|aespa|ive|le ?sserafim|enhypen|txt|nct|exo|red velvet|babymonster|illit|itzy';
const ANIME_SHOP =
  'anime|\\bmanga\\b|otaku|aniplus|figurine|cosplay|comics world|toy station|action city|simply toys';
/** The first that fits is the one. `said` is whole words; `is`, `may` and `not` read "name | kinds". */
const THINGS: readonly Thing[] = [
  // What people type most and our activities only half know (ADR-103)
  { said: '(good |crispy |cheese )?(roti )?pratas?', label: 'Prata', like: 'supper hawker', is: '\\bprata' },
  { said: 'fish ?(and|&|n|n.)? ?chips', label: 'Fish & chips', like: 'eating_out', is: 'fish ?(and|&|n|.n.)? ?chips|fish and chips restaurant' },
  { said: '(high|afternoon) teas?', label: 'High tea', like: 'tea cafes', is: 'high tea|afternoon tea|tea ?rooms? (&|and) patisserie|twg tea (salon|garden)|tiffin room|patisserie[^|]*tea|tea salon|the marmalade|arteastiq|the landing point|atrium lounge|lobby lounge', not: 'bubble|hair' },
  { said: 'halal korean( food| bbq| barbecue| buffet| restaurants?)?|korean( bbq| food)? halal', label: 'Halal Korean food', like: 'eating_out', is: '^(?=[^|]*halal)(?=[^|]*korean)|^[^|]*(seoul garden|captain kim|kimchi mama|ha-?jun|muk-?bang|jinjja|nene chicken|the hanok)', may: 'halal' },
  { said: 'brunch( places?| cafes?| spots?)?|breakfast( places?| spots?| cafes?)?', label: 'Brunch', strict: true, like: 'brunch cafes', is: '^[^|]*(brunch|breakfast|bagels?|eggs .n things|beyond pancakes|gram caf|belle-?ville|pancakes and friends|ottie pancakes|eggs n things|wild honey|\\bps\\.? ?cafe|tiong bahru bakery|french fold|entre-?nous|merci marcel|populus|five oars|symmetry|forty hands|baker (&|and) cook|bread (&|and) hearth)', may: 'breakfast and brunch', not: '[\\u4e00-\\u9fff]|warong|warung|breakfast club singapore|distributor|noodle|fried rice|chicken|bubble|gaming|煎粿|kopi|peanut|munchi|carrot cake|mr\\.? bean|granny|yean heng|aaa pancake|pancake king|sarah pancake|saybons|roaster|stall' },
  { said: '(burnt |basque |japanese )*(cheese ?cakes?)', label: 'Cheesecake', strict: true, like: 'desserts bakeries', is: 'cheese ?cake|^[^|]*(queic|paparch|cat (&|and) the fiddle|letao|basq (&|and) bean)' },
  { said: 'basket ?ball (shoes?|sneakers?|kicks)', label: 'Basketball shoes', strict: true, like: 'team_sports', is: '^[^|]*(foot ?locker|jd sports|limited edt|\\bnike|leftfoot|royal sporting house|under armour)', not: 'employee' },
  { said: '(birthday |christmas )?(gifts?|presents?) for (my |a |the )?(mum|mom|mother|grandma|ah ma|aunt(ie|y)?|wife|girlfriend|gf|teacher|sister)', label: 'Gifts for her', strict: true, like: 'crafts', is: '^[^|]*(florist|flower|floral|bouquet|blooms?\\b|poh heng|goldheart|sk jewel|taka jewel|lee hwa|pandora|swarovski|charles (&|and) keith|twg|jo malone|innisfree|l.?occitane|gift|bynd artisan|chocolat)', not: `trading card|\\bcards?\\b|field|dome|crab|spa|${FOOD_SHOP}|corporate|door gift|premium|hamper|wholesale|certificate` },
  { said: 'linguistics?|language (learning|class(es)?|schools?|lessons?|courses?)|learn(ing)? (korean|japanese|french|german|spanish|english|mandarin|a language)', label: 'Languages', strict: true, like: 'reading', is: '^[^|]*(alliance fran|goethe|british council|language (school|centre|lab)|berlitz)', not: 'olio|flower' },
  { said: 'choirs?|choral( music)?|chorales?', label: 'Choirs', strict: true, like: 'live_music', is: '\\bchoir|\\bchoral|^[^|]*the singing loft', may: '^[^|]*concert hall', not: 'dressing|voices of singapore$' },
  { said: 'immersive (theatre|shows?|experiences?)|murder myster(y|ies)', label: 'Immersive shows', strict: true, like: 'escape_rooms vr', is: '^[^|]*(immersive experience|hurstville|sherlock holmes)' },
  { said: '(traditional|old ?-?school|kampong|childhood) games?|five stones|weiqi|xiangqi|chinese chess', label: 'Traditional games', strict: true, like: 'chess', is: '^[^|]*(kreta ayer square|\\bchess\\b|weiqi|xiangqi)', may: '^[^|]*(mind cafe|settlers cafe|king and the pawn)' },
  { said: 'entrepreneur(ial|ship|s)?|start ?-?ups?|co-?working( spaces?)?|business( ideas?)?', label: 'Business & startups', strict: true, like: 'careers studying', is: '^[^|]*(just ?co\\b|co-?working|wework|national design centre|makeit at|block ?71|launchpad|national library building)' },
  { said: 'economics?|finance|current affairs', label: 'Economics', strict: true, like: 'talks', is: '^[^|]*(mas gallery|(coins?|money|banknotes?|banking) (museum|gallery))', may: '^(national library building|lee kong chian reference library)' },
  { said: '(minecraft|roblox|fortnite|valorant|league of legends|mobile legends|dota)( (merch|stuff|toys?))?', label: 'Gaming', like: 'video_games', may: 'video game store|\\be-?sports|gaming (cafe|lounge|arena)|internet cafe|cyber ?cafe|gamemartz|qisahn', not: 'tactical|retro|war games|archwizard|pte ltd|sdlc|soho' },
  { said: 'halal (japanese|chinese|western|thai|mexican|italian)( food| bbq| restaurants?)?', label: 'Halal food', like: 'eating_out', is: 'halal|seoul garden|\\| .*halal' },
  { said: 'halal( food| restaurants?| places?)?', label: 'Halal food', like: 'eating_out hawker', is: 'halal' },
  { said: '(late ?-?night|midnight) (food|supper|eats|snacks)|food open (now|late)|supper( spots?| places?| food)?', label: 'Supper', like: 'supper', as: 'supper' },
  { said: '(make (my |your )?(own )?)?perfume( ?-?making)?( (class(es)?|workshops?))|perfume ?-?making|make (my |your )?(own )?perfume', label: 'Perfume making', strict: true, like: 'crafts', is: '^[^|]*(maison 21g|oo la lab)' },
  { said: 'perfumes?|fragrances?|colognes?', label: 'Perfume', strict: true, like: 'crafts', is: '^[^|]*(perfume|fragrance|parfum|jo malone|diptyque|le labo|maison 21g|byredo|sephora|scent by six|oo la lab)', not: 'foodstuff|bak kwa|beans|豆|wok|seafood|restaurant|hotel|hair|nail' },
  { said: 'nails?( salons?| art)?|manicures?|pedicures?|nail studios?', label: 'Nail salons', like: 'beauty', is: '^[^|]*(nails?\\b|manicure|nail ?(bar|art|studio|spa)|manicurious)', not: 'hardware|polish wholesale|thumbnail' },
  { said: '(cheap )?hair ?cuts?|hair ?(salons?|dressers?)|barbers?( shops?)?|perms?|hair dye|dye my hair', label: 'Hair', strict: true, like: 'beauty', is: '^[^|]*(\\bhair|barber|qb house|kcuts|ec house|jean yip|salon)', not: 'of the dog|nail|tea salon|spa\\b|loss|removal|transplant|supplies|art' },
  { said: '(foot |back |thai |body )?massages?|foot reflexology|reflexology', label: 'Massage', like: 'wellness', is: 'massage|reflexolog|javanese|my foot|^[^|]*kenko', may: '\\bspa\\b|onsen|bathhouse|sauna|yunomori|hot spring', not: 'chair|osim|\\bpet\\b|dog|hairdresser|\\bnails?\\b|^[^|]*beaut[ey]|resort|\\| .*(restaurant|food)' },
  { said: '(electric |acoustic |bass )?guitars?( (shops?|stores?|strings?))?|ukuleles?|(music(al)? )?instruments?', label: 'Musical instruments', like: 'play_music', is: '^[^|]*(guitar|drum|percussion|ukulele|swee lee|davis|yamaha music|city music|luther music|accent musical|music store)|musical instrument', not: 'piano|hot ?pot|noodle|chicken|drumstick|repair|school of' },
  { said: 'pianos?|violins?', label: 'Pianos & strings', like: 'play_music', is: '^[^|]*(piano|violin|strings|yamaha music)|musical instrument', not: 'lounge|bar|noodle|chicken' },
  { said: 'fishing (rods?|gear|tackle|shops?|supplies|lures?)', label: 'Fishing tackle', like: 'fishing', is: 'tackle|anglers?|\\bfishing (gear|shop|supplies)' },
  { said: 'books?( ?shops?| ?stores?)?|novels?', label: 'Bookshops', like: 'reading', as: 'books', not: 'comics?' },
  { said: '(second ?-?hand|used|old|cheap) books?( ?shops?)?', label: 'Second-hand books', like: 'reading', is: '^[^|]*(evernew|thryft|used books?|second ?-?hand books?|bras basah complex|rent n read|ana book|knowledge book|book tree|sultana)', not: 'copy|print' },
  { said: 'comics?( ?books?)?( ?shops?)?', label: 'Comics', like: 'anime', is: '^[^|]*(comic|otaku house)', not: 'landscap' },
  { said: '(thrift(ed|ing)?|vintage|second ?-?hand|pre-?loved) (clothes|clothing|jeans|tees?|shirts?|levis|jackets?|fashion|stores?|shops?)|thrift(ing|s)?', label: 'Vintage & thrift', like: 'thrifting', as: 'thrift', not: 'antique|empire' },
  { said: 'night markets?|pasar ?malams?', label: 'Night markets', like: 'supper', is: 'shiok shiok night market|sunset social market|^(?![^|]*(pasar malam|baza+r|christmas))[^|]*\\| .*night market', may: '^[^|]*(pasar malam|baza+r raya)', not: 'make shift|taipei|korean' },
  { said: 'flea markets?', label: 'Flea markets', strict: true, like: 'markets thrifting', is: 'flea|market gaia guni|retro factory|fajar market|make shift pasar|common rare market' },
  { said: '(bbq|barbecue|barbeque) ?(pits?|area|spots?)', label: 'Parks with BBQ pits', like: 'camping', is: '^[^|]*(east coast park|west coast park|pasir ris park|changi beach park|sembawang park|punggol park|labrador nature|bbq pits?)', not: '(@|allotment|therapeutic|playgarden|restaurant|station|connector|gocycling|cafe|fitness|jetty|cove|tower|canal|castle|area [a-h]\\b|camping|grand lawn|hougang, singapore|breakwater|hotel|terminal)|land feature beach' },
  { said: 'crystals?|gem ?stones?|healing stones?', label: 'Crystals', strict: true, like: '', is: '^[^|]*(crystalsx?\\b|gem crystals|gemstone|crystal moments|elestial)', not: 'pau\\b|jade|clouds|cube|tabernacle|kitchen|nail|cafe|palace|mountain|time|wok' },
  { said: '(space|astronomy|planets?|rockets?|nasa)( stuff| things?)?', label: 'Space', strict: true, like: 'stargazing science', is: '^[^|]*(observatory|science centre( singapore)?\\b|planetarium)', not: 'marquee|escape|annexe|restaurant|earth observatory|labrador' },
  { said: 'dinosaurs?|dinos?|jurassic|fossils?', label: 'Dinosaurs', strict: true, like: 'science', is: 'natural history museum|jurassic|dino-?soarin', not: 'cake|store|writes|food|restaurant' },
  { said: 'sun ?rises?( spots?| views?| points?)?', label: 'Sunrise', strict: true, like: 'beach', is: '^(?![^|]*(caf|allotment|restaurant|mall|playground))[^|]*\\b(changi (beach|point)|east coast park|bedok jetty|pasir ris (park|beach)|punggol (point|jetty|beach)|marina barrage|marina east)\\b', not: 'massacre|marker|memorial' },
  { said: '((sunset|sunrise|sky ?line|city|night|nice|good|best) )?(views?|lookouts?)( ?points?)?', label: 'Views', like: 'sunset', as: 'views' },
  { said: 'planes?|aeroplanes?|airplanes?|plane ?spotting|aviation', label: 'Planes', strict: true, like: 'transit', is: 'aviation gallery|changi experience|jurassic mile|changi beach park|kallang airport|air force museum|changi point|viewing mall|airport boulevard viewing', not: 'station|hotel|pastamania|outlet|restaurant|cafe' },
  { said: 'trains?|train ?spotting|railways?|locomotives?', label: 'Trains', strict: true, like: 'transit', is: 'land transport gallery|railway|rail corridor|railways museum|ktm railway', not: 'restaurant|cafe' },
  { said: 'ships?|ship ?spotting|navy|submarines?', label: 'Ships', strict: true, like: 'boats', is: 'maritime (gallery|experiential)|navy museum|marina south pier|labrador (jetty|nature)|raffles marina|sembawang park jetty|changi point promenade|west coast park$|keppel harbour', not: 'restaurant|station' },
  { said: '(volunteer(ing)?|help(ing)?)( out)?( (with|at|for))?( an?| the)? (animals?|dogs?|cats?|strays?)( shelters?| rescue)?|animal (shelters?|rescue)', label: 'Helping animals', strict: true, like: 'cat_cafes wildlife', is: 'acres wildlife|\\bspca\\b|\\bsosd\\b|cat welfare' },
  { said: '(volunteer(ing)?|help(ing)?|visit(ing)?)( out)?( (with|at|for))?( the)? (old|elderly|seniors?|old folks|grandparents)( people| folks?| homes?)?', label: 'Helping seniors', strict: true, like: 'volunteering', is: '^[^|]*(eldercare|lions home|old folks|willing hearts)', may: '^[^|]*(dignity kitchen|ssvp|salvation army|new2u)', not: 'tennis|food ?court' },
  { said: 'volunteer(ing)?( (with|at) .{2,20})?|help (the )?(old|elderly|poor|sick|animals?|people|needy)( people| folks?)?|community service|via hours|charity', label: 'Volunteering', strict: true, like: 'volunteering', is: 'acres wildlife|\\bspca\\b|willing hearts|food ?bank|dignity kitchen|cat welfare', may: 'salvation army|new2u|ssvp', not: 'tennis|food ?court' },
  { said: '(free|outdoor|public) gyms?|calisthenics( park)?|pull ?up bars?|street workout', label: 'Free gyms', strict: true, like: 'gym', is: 'fitness corner|calisthenics|activesg gym|fitness park' },
  { said: 'photo ?booths?|self ?photo( studio)?|life ?4 ?cuts?|purikura', label: 'Photo booths', strict: true, like: 'photography', is: 'photo ?booth|photomatic|life ?4|4 ?cuts?|self.?photo|photoism|photogray', not: 'embassy|driving|passport' },
  { said: '(japanese |tonkotsu |good |halal )?ramen( bowls?| places?)?', label: 'Ramen', like: 'eating_out', is: '^[^|]*(\\bramen|menya|ajisen|ichiran|ippudo|keisuke|santouka|marutama|ikkousha|tsuta|hakata|takagi|sanpoutei|tonkotsu|kajiken|tsukemen|soba.{0,3}ya|noodle dining|afuri|mensho)' },
  { said: '(tarot|palm|psychic)( readings?| cards?)?|fortune ?tell(ing|ers?)?|feng ?shui|astrology|horoscopes?', label: 'Fortune telling', strict: true, like: 'collecting', is: '^[^|]*(tarot|fortune tell|feng ?shui gallery|occult|numerolog|psychic|palmistry|astrolog|kwan im thong hood cho temple$)', may: '^[^|]*(crystalsx\\b|gem crystals|crystal moments|elestial)', not: 'restaurant|\\| .*cafe' },
  { said: '(smash|break|destroy)( things?| stuff| plates?| something)?|rage rooms?|smash rooms?', label: 'Smash things', like: 'boxing thrills', as: 'smash' },
  { said: 'cemeter(y|ies)|graves?|graveyards?|tombs?', label: 'Old graves', like: 'war_history', as: 'graves' },
  { said: 'coding|programming|hackathons?|3d print(ing|ers?)?', label: 'Coding & making', strict: true, like: 'science', is: 'makeit at|singapore science centre|\\bcoding\\b|makerspace|hackerspace|^[^|]*(coding lab|code campus|saturday kids|nullspace|\\brobotics\\b|the lab (at|@))', not: 'photo' },
  { said: 'ballet( shows?| class(es)?| lessons?)?', label: 'Ballet', strict: true, like: 'dance theatre', is: '^[^|]*\\bballet\\b' },
  { said: 'circus(es)?( shows?| arts)?', label: 'Circus', strict: true, like: 'comedy theatre', is: '^(?![^|]*(newton|food|ice cream|whisk))[^|]*\\bcircus\\b' },
  { said: '(scented |soy |make )?candles?( ?-?making)?( (class(es)?|workshops?|studios?))?', label: 'Candle making', strict: true, like: 'crafts', is: '^[^|]*(candlescape|wickka|miyo candle|art werkx|scent supply|candle (making|studio|workshop))' },
  { said: '(dog|puppy|pug)( petting)? caf[eé]s?|caf[eé]s? with dogs', label: 'Dog cafes', strict: true, like: 'cat_cafes', is: '^[^|]*(what the pug|stray cafe|m[eé]nage cafe|sun ray cafe|chow cute|snow pawttage|moshikomu|dog cafe)' },
  { said: 'debat(e|ing)( clubs?| practice| society)?', label: 'Debate', strict: true, like: 'talks', not: 'museum|gallery|design centre', is: '^[^|]*\\b(debate|debating|toastmasters)\\b' },
  { said: 'poker( night| games?| club)?', label: 'Poker', like: 'board_games', is: '^[^|]*\\bpoker\\b' },
  { said: 'robots?|robotics|drones?', label: 'Robots', strict: true, like: 'science', is: '^[^|]*(robotics? (lab|studio|academy|club)|drone|science centre( singapore)?$|makeit at|homeground robot)', may: '^(?![^|]*(forest|pangolin))[^|]*(singapore science centre|discovery centre)', not: 'badminton|pop mart|escape' },
  // Found by 100 questions nobody had tried before (2027-01-01)
  { said: '(cheap|budget|affordable)( (eats|food|meals?|makan|lunch|dinner))( (under|below) \\$?\\d+)?|(food|eats|meals?) (under|below) \\$?\\d+', label: 'Cheap eats', like: 'hawker', as: 'hawker' },
  { said: 'poke( ?bowls?)?', label: 'Poke bowls', strict: true, like: 'eating_out', is: '^[^|]*\\bpok[eé] (theory|bowl|bar)|poke restaurant' },
  { said: 'a[cç]a[ií]( bowls?)?|smoothie bowls?', label: 'Acai', strict: true, like: 'desserts', is: '^[^|]*\\ba[cç]a[ií]\\b' },
  { said: '(tteok|topok|toppok|ddeok)\\w*|kimbap|gimbap|korean street food', label: 'Korean street food', strict: true, like: 'eating_out', is: '^[^|]*(topokki|tteok|kimbap|gimbap)', may: 'korean restaurant' },
  { said: 'dim ?sum( buffet)?|yum ?cha', label: 'Dim sum', strict: true, like: 'eating_out', is: '^[^|]*(dim ?sum|yum ?cha|dian xin|點心|点心|tim ho wan|swee choon)', may: 'dim sum restaurant' },
  { said: 'indian( food)?( buffet)?', label: 'Indian food', strict: true, like: 'eating_out little_india', is: 'indian restaurant' },
  { said: '(good |fresh |handmade )*pastas?', label: 'Pasta', strict: true, like: 'eating_out', is: '^[^|]*pasta|italian restaurant', not: 'pizza hut|domino' },
  { said: '(matcha|hojicha)( latte| drinks?| cafes?)?', label: 'Matcha & hojicha', strict: true, like: 'tea', is: '^[^|]*(matcha|hojicha|houjicha)' },
  { said: 'c?h?endol', label: 'Chendol', strict: true, like: 'desserts hawker', is: '^[^|]*\\b(chendol|cendol)' },
  { said: 'ice kac?h?ang|ais kacang', label: 'Ice kachang & chendol', strict: true, like: 'desserts hawker', is: '^[^|]*(c?h?endol|kac?h?ang|jin jin|annie.?s peanut|dessert (stall|soup))', not: 'distributor' },
  { said: 'crocs', label: 'Crocs', strict: true, like: 'shopping', is: '^[^|]*\\bcrocs\\b' },
  { said: '(gym|yoga|sports?|running|workout) (clothes|wear|leggings|outfits?|tops?|shorts)|active ?wear', label: 'Sportswear', strict: true, like: 'gym', is: '^[^|]*(lululemon|decathlon|under armour|nike|adidas|puma|royal sporting|vivre activewear)|sportswear store' },
  { said: '(couple |matching |promise |engagement )?rings?( for (couples?|us|her|him))?', label: 'Rings', strict: true, like: 'crafts', is: '^[^|]*(pandora|swarovski|goldheart|lee hwa|poh heng|sk jewel|taka jewel|love ?& ?co|lovisa|jewell?ery)' },
  { said: 'plush(ies?|toys?)?|soft ?toys?|stuffed (toys?|animals?)|teddy ?bears?', label: 'Plushies', strict: true, like: 'collecting', is: '^[^|]*(miniso|jelly ?cat|kiddy palace|toys ?.?r ?.?us|sanrio|pokemon center|build.a.bear|simply toys|action city|pop ?mart)' },
  { said: 'nail (polish|varnish|stickers?)|(face |sheet )?masks?|make ?up|cosmetics|skin ?care|lip ?(stick|gloss|tint)s?', label: 'Beauty shops', strict: true, like: 'beauty', is: '^[^|]*(sephora|watsons|guardian health|sasa\\b|innisfree|mac cosmetics|venus beauty|don don donki|the face shop|l.?occitane|clarins|kiehl)', may: 'cosmetics and fragrance' , not: 'jewel|supermarket' },
  { said: '(second ?-?hand|used|vintage|old) cameras?', label: 'Second-hand cameras', strict: true, like: 'photography', is: '^[^|]*(black market camera|the camera corner|riceball photography|film camera|vintage camera|peninsula plaza)', may: 'camera and photography store' },
  { said: '(nintendo )?switch( ?2)?( games?)?|(ps ?[45]|xbox|video) games?( shops?)?', label: 'Game shops', strict: true, like: 'video_games', is: '^[^|]*(flagship games|game ?martz|qisahn|toy or game|playe\\b|gamescore|light salt game)|video game store', not: 'light ?salt cafe' },
  { said: 'rubik.?s? cubes?|speed ?cubes?', label: 'Puzzles & toys', strict: true, like: 'board_games', is: '^[^|]*(cubewerkz|puzzletopia|jigsaw)', may: '\\btoy store' },
  { said: '(roller ?(skates?|blades?)|inline skates?|skates)', label: 'Skates', strict: true, like: 'skating', is: '^[^|]*(finesse inline|decks (&|and) scooters|skate shop|decathlon|hirollers)' },
  { said: '(graduation|teacher.?s? ?day|farewell|valentine.?s?( day)?|mother.?s? ?day|father.?s? ?day) (gifts?|presents?|flowers|surprise)', label: 'Gifts', strict: true, like: 'crafts', is: '^[^|]*(florist|flower|floral|bouquet|gifts?\\b|bynd artisan|typo\\b)', not: `trading card|field|dome|crab|spa|${FOOD_SHOP}|corporate|door gift|premium|hamper|wedding|pte ltd` },
  { said: '(model|toy) trains?|model ?(kits?|cars?|planes?|railways?)|die ?cast', label: 'Model shops', strict: true, like: 'models', is: '^[^|]*(hobby (bounties|art|point)|hobbymate|hobby supplies|swan model|m workshop|racecraft|ani mecha|miniature hobby|tomica)' },
  { said: 'dj(ing)?( class(es)?| lessons?| school)?|beat ?making|music production', label: 'DJ & music production', strict: true, like: 'play_music', is: '^[^|]*(\\bdj (school|academy)|e-?tracx|beat ?drums|music production)', not: 'bakery' },
  { said: 'mah ?jong( cafe| parlou?r| tables?)?', label: 'Mahjong', strict: true, like: 'board_games', is: '^[^|]*mah ?jong' },
  { said: 'water ?(slides?|parks?)|splash ?(zone|park)s?', label: 'Water parks', like: 'swimming theme_parks', as: 'waterparks' },
  { said: '(old ?-?school|vintage|dragon|retro|unique|cool|nature)? ?playgrounds?', label: 'Playgrounds', strict: true, like: 'kids', is: '^[^|]*(dragon playground|nature playgarden|jacob ballas|como adventure grove|coastal playgrove|marine cove|castle playground|tiong bahru park|admiralty park|sembawang park)', not: 'restaurant|cafe|station' },
  { said: '(gothic |old |beautiful |historic )?(church(es)?|cathedrals?)', label: 'Old churches', strict: true, like: 'architecture', is: '^[^|]*(st andrew.?s cathedral|cathedral of the good shepherd|chijmes$|armenian church|church of (st peter|our lady of lourdes|sts? peter|the nativity|saint teresa|st teresa)|novena church|telok ayer chinese methodist)' , not: 'childcare|kindergarten' },
  { said: 'peranakan (houses?|shop ?houses?|tiles?)|colou?rful (houses?|shop ?houses?)', label: 'Peranakan houses', strict: true, like: 'katong', is: '^[^|]*(koon seng|joo chiat/katong|katong antique house|the intan|nus baba house|emerald hill|peranakan (tiles|museum|gallery)|blair plain)' },
  { said: '(prettiest|pretty|beautiful|nicest|nice|cool) librar(y|ies)', label: 'Libraries worth seeing', strict: true, like: 'reading', is: '^[^|]*(library ?(@|at) ?(orchard|chinatown|esplanade|harbourfront)|punggol regional library|national library building|tampines regional library|library of botany)' },
  { said: '(photo(graphy)?|photo) walks?|places? to (take|shoot) (photos?|pictures?)', label: 'Photo spots', like: 'photography', as: 'views' },
  { said: 'sunsets? (by|at|over) the (sea|beach)|sea ?side sunsets?', label: 'Sunset by the sea', strict: true, like: 'sunset', is: '^[^|]*(changi point|west coast park|labrador|marina barrage|sembawang park|(siloso|tanjong|palawan) beach|punggol (point|jetty)|raffles marina|lazarus)', not: 'allotment|therapeutic|bbq|restaurant|station|bar|playgarden|surau|battery' },
  { said: 'yoga (by|at|on) the beach|beach yoga', label: 'Beach yoga', strict: true, like: 'yoga beach', is: '^[^|]*beach yoga' },
  { said: '(feeding|feed) (the )?(fish|kois?)|fish feeding|baby (long.?kang|animals?)|animals? (to )?(pet|feed|petting)|petting zoo', label: 'Feeding animals', strict: true, like: 'wildlife', is: '^[^|]*(jurong frog farm|river wonders|singapore zoo|gallop stable|live turtle|farmart|hay dairies|bollywood farms|qian hu)', not: 'restaurant|cafe|former|lodge|tiger' },
  { said: 'picnics? .*(view|sea|water|sunset).*', label: 'Picnic with a view', strict: true, like: 'picnic', is: '^[^|]*(marina barrage|fort canning park|east coast park|west coast park|punggol (waterway|point) park|mount faber park|labrador nature|jurong lake gardens|botanic gardens$)', not: 'water playground|allotment|bbq|station|exit|carpark|restaurant|gallery' },
  { said: '(taro|yam) (balls?|dessert)( dessert)?|grass jelly', label: 'Taro balls', strict: true, like: 'desserts', is: '^[^|]*(nine fresh|blackball|meet fresh)' },
  { said: 'egg tarts?', label: 'Egg tarts', strict: true, like: 'bakeries', is: '^[^|]*(egg tart|tai cheong|leung sang|tong heng)' },
  { said: 'japanese( (food|set|lunch|dinner|restaurants?|set lunch))?', label: 'Japanese food', like: 'eating_out', is: 'japanese restaurant|sushi restaurant', not: 'fishball|noodle house|beef noodle' },
  { said: '(wake ?)?surf(ing)?( (lessons?|class(es)?|spots?))?', label: 'Surfing & wakeboarding', strict: true, like: 'watersports', is: '^[^|]*(dreamwake|wake pirates|wake time|\\bski 360|\\bpassion wave)', not: 'skate|restaurant' },
  { said: 'swim ?(suits?|wear)|bikinis?|rash ?guards?', label: 'Swimwear', strict: true, like: 'shopping', is: '^[^|]*(decathlon|swimwear|speedo|billabong|rip curl|quiksilver)', not: 'square|hotel|futsal|sky ?park|restaurant|badminton|padel' },
  { said: '(hiking|trekking|walking) (boots?|shoes?)', label: 'Hiking shoes', strict: true, like: 'shopping', is: '^[^|]*(decathlon|the north face|outdoor life|campers.? corner|columbia|timberland|salomon|merrell)' },
  { said: 'pet (shops?|stores?|supplies)|dog (food|treats)|cat food', label: 'Pet shops', strict: true, like: 'dogs', is: '^[^|]*(pet lovers centre|pets? ?(station|shop|kingdom|mart|master)|kohepets)|pet store' },
  { said: '(taking |walk(ing)? )?(my )?dogs?( (walk(s|ing)?|runs?|parks?))|(my dog is|bring my dog).*|dog ?friendly (places?|parks?|cafes?)?', label: 'With a dog', strict: true, like: 'dogs', is: '^[^|]*(dog (run|park)|sun ray cafe|stray cafe|m[eé]nage cafe|bishan ?- ?ang mo kio park$|east coast park$|west coast park$)|dog park', not: 'makena|allotment|therapeutic' },
  { said: '(kids?|indoor|children.?s?) (indoor )?play ?(grounds?|areas?)|play ?gym', label: 'Indoor playgrounds', strict: true, like: 'kids trampolines', is: '^[^|]*(kidz amaze|superpark|amazonia|playtopia|pororo|smigy|waka waka|cool de sac|kiztopia|t-?play|bouncy|the better toy store play)' },
  { said: '(learn (how )?to swim|swim(ming)? (lessons?|class(es)?))', label: 'Swimming', strict: true, like: 'swimming', is: '^[^|]*(swimming complex|activesg swim|swim (school|academy))', not: 'old yan kit|former' },
  { said: '(river|harbou?r|boat|bumboat) (cruises?|rides?|tours?)|ferry( to an island)?|ferries', label: 'Boat rides', strict: true, like: '', is: '^[^|]*(river cruise|water ?b\\b|bumboat|clarke quay jetty|marina south pier|duck ?tours?|royal albatross|changi point ferry|(cruise|ferry) (centre|terminal)|singapore river explorer)' },
  { said: '(ferry|boat)( ride)? to (an |the )?islands?', label: 'Islands', like: 'islands', as: 'islands' },
  { said: '(big|giant|ferris|observation) wheels?', label: 'Big wheel', strict: true, like: 'sunset', is: '^[^|]*singapore flyer', not: 'station|carpark|store' },
  { said: '(viewing|observation|sky) (decks?|towers?|platforms?)|sky ?parks?', label: 'Viewing decks', strict: true, like: 'sunset', is: '^[^|]*(skypark observation|pinnacle@duxton|ion sky|mount faber|henderson waves|chestnut tower|jurong (lookout|hill)|national gallery singapore)', not: 'bar|restaurant|station' },
  { said: '(vegetable|veggie|fruit|frog|goat)? ?farms?|farm (visit|tour|stay)s?', label: 'Farms', strict: true, like: 'gardens', is: '^[^|]*(bollywood farms|jurong frog farm|hay dairies|kok fah|goat farm|quan fa|nyee phoe|edible garden city|gardenasia)', may: '^[^|]*(allotment garden|farmart|fazz urban farm)', not: 'closed' },
  { said: '(oldest|historic|old|heritage|famous) (buildings?|architecture|shop ?houses?)', label: 'Old buildings', like: 'architecture', as: 'empire' },
  { said: '(motor|car|kart) rac(es?|ing)', label: 'Racing', strict: true, like: 'racing', is: '^[^|]*(hyper ?drive|\\bkart(ing)?\\b|race ?track|grandstand|f1 pit)' },
  { said: 'snakes?|reptiles?|bats?', label: 'Wild things after dark', strict: true, like: 'wildlife', is: '^[^|]*(night safari|singapore zoo|river wonders|pasir ris park|sungei buloh wetland reserve)', not: 'allotment|therapeutic|playgarden|former|lodge|tiger|visitor|station|restaurant' },
  { said: '(art|arts|light|music|food|cultural) (festivals?|fairs?)', label: 'Festivals', like: 'festivals markets galleries', strict: true, is: '^[^|]*festival' },
  { said: 'dance (battles?|competitions?|shows?|performances?)', label: 'Dance shows', strict: true, like: 'dance theatre', is: '^[^|]*(\\bo school|recognize studio|danz ?people|esplanade theatre|victoria theatre|goodman arts)' },
  { said: 'umbrellas?|raincoats?', label: 'Everyday things', strict: true, like: 'shopping', is: '^[^|]*(daiso|miniso|don don donki|muji|mustafa|japan home|mr\\.? ?diy|cheers|7-eleven)' },
  { said: 'royalty|royal(s)?( history)?|kings and queens|sultans?', label: 'Royal Singapore', strict: true, like: 'heritage', is: '^[^|]*(istana (park|heritage)|malay heritage centre|fort canning park|sultan mosque|queen elizabeth walk|victoria theatre|raffles hotel$|gedung kuning)', not: 'station|restaurant|playground|signboard' },
  { said: 'community|community (clubs?|cent(re|er)s?|events?|spaces?)', label: 'Community spaces', strict: true, like: 'volunteering', is: '^[^|]*(our tampines hub|heartbeat ?@ ?bedok|one punggol|kampung admiralty|bukit canberra|enabling village|community (club|centre)|\\bcc$)', not: `${FOOD_SHOP}|cafe|grocery|store|food and drink|gym|observatory|allotment|therapeutic|court|academy` },
  { said: 'stretching|stretch( class(es)?| studio)?|flexibility', label: 'Stretching', strict: true, like: 'yoga', is: '^[^|]*(stretch|yoga|flexib)|yoga studio|pilates studio' },
  { said: 'airborne|fly(ing)?|sky high|up in the air', label: 'Up in the air', strict: true, like: 'thrills', is: '^[^|]*(ifly|mega ?zip|mega adventure|skyhelix|slingshot|sky nets|mount faber and cable car|singapore flyer$|bbounce|katapult|amped trampoline)' },
  { said: 'classical art|old masters?|fine art|art history', label: 'Classical art', strict: true, like: 'galleries', is: '^(national gallery singapore|asian civilisations museum|peranakan museum)', may: '^(national museum of singapore|singapore chinese cultural centre)', not: 'restaurant|shop|yan |odette|station' },
  { said: 'ancient (civili[sz]ations?|history|cultures?)|archaeology', label: 'Ancient civilisations', strict: true, like: 'museums', is: '^(asian civilisations museum|fort canning (park$|park \\||archaeo)|national museum of singapore)', may: '^(indian|malay) heritage centre', not: 'restaurant|station|playground' },
  { said: '(independent|indie|arthouse|alternative|foreign) (cinemas?|films?|movies?)|cult classics?|documentar(y|ies)|old cinemas?', label: 'Independent cinema', strict: true, like: 'movies', is: '^[^|]*(oldham theatre|objectifs|asian film archive|the projector|eaglewings cinematics)' },
  { said: 'e-?sports( cafe| arena| lounge)?|lan (shop|cafe|gaming)|internet cafes?|cyber ?cafes?', label: 'Esports & gaming cafes', strict: true, like: 'video_games', is: '^[^|]*(\\be-?sports|cyber ?cafe|battle ?net|colosseum)|internet cafe|gaming (cafe|lounge|arena)', not: 'cuesports|store' },
  { said: 'street ?wear|sneakerheads?', label: 'Streetwear', strict: true, like: 'thrifting', is: '^[^|]*(uniqlo|limited edt|stussy|carhartt|champion$|adidas|nike|\\bvans\\b|converse|new balance|foot ?locker|cotton on|h ?& ?m\\b|jd sports|function five|loop garms|bape|supreme)', not: 'employee|kids' },
  { said: '(old|abandoned|former) (changi )?hospitals?|haunted hospitals?|old changi hospital', label: 'Old hospitals', strict: true, like: '', is: '^[^|]*(old changi hospital|sgh museum)' },
  { said: 'ghost (tours?|walks?|hunt(ing)?)', label: 'Ghost tours', strict: true, like: 'escape_rooms', is: '^[^|]*(ghost tour|ghost walk)' },
  { said: '(creepy|scary|spooky|haunted) museums?', label: 'Creepy museums', strict: true, like: 'museums', is: '^[^|]*(hell.?s museum|ten courts of hell|haw par villa)', may: '^[^|]*(battlebox|musical box museum|vintage camera museum|video and computer games|museum of toys)', not: 'station|restaurant' },
  { said: '(weird|strange|odd|quirky) museums?', label: 'Strange museums', strict: true, like: 'museums', is: '^[^|]*(hell.?s museum|ten courts of hell|haw par villa|musical box museum|coffee museum|cat museum|video and computer games|museum of toys|vintage camera museum)', not: 'station' },
  { said: '(experimental )?science( stuff| things?| experiments?)?', label: 'Science', strict: true, like: 'science', is: '^[^|]*(science centre singapore|singapore science centre|kidsstop|artscience museum|singapore discovery centre|makeit at|lee kong chian natural history|the observatory|astronomical observatory)', not: 'escape|annexe|marquee|restaurant|playground' },
  { said: 'resorts?( vibes?)?|sentosa', label: 'Resort feel', strict: true, like: 'beach', is: '^[^|]*((siloso|palawan|tanjong) beach|the palawan|lazarus island|adventure cove|wild wild wet|ola beach|coastes)|^(downtown east|resorts world sentosa|sentosa) \\|', not: 'surau|station|carpark|mosque|suspension|\\| .*(store|shop|salon)' },
  { said: 'gardening|grow (plants|vegetables)|plant nurser(y|ies)', label: 'Gardening', strict: true, like: 'gardens', is: '^[^|]*(allotment garden|nursery|^hortpark$|garden cent(re|er)|native plant centre|edible garden|bollywood farms|tumbleweed plants)', not: 'school|kids|child|restaurant|event venue|cafe' },
  { said: '24 ?-?(h|hrs?|hours?)( food| restaurants?| eats| cafes?)?|open 24 ?-?(h|hrs?|hours?)', label: '24-hour food', strict: true, like: 'supper', is: '^[^|]*(\\b24 ?-?(h|hrs?|hours?)\\b|24/7 (cafe|food))', may: '^[^|]*(mcdonald|mustafa cafe|al ?-?mubin|al-?ameen|al-?azhar|srisun|prata)', not: 'fitness|gym|laundr|locksmith|clinic|florist|flower|blooms|balloon|sculpture|grocery|playground|\\bmart\\b' },
  { said: 'drums?( ?kits?| ?sets?| ?sticks?)?|percussion', label: 'Drums', strict: true, like: 'play_music', is: '^[^|]*(\\bdrums?\\b|percussion|yamaha music|swee lee|accent musical|city music|music paradise)', not: 'hot ?pot|noodle|chicken|drum school|cafe' },
  { said: 'manga( books?| shops?)?', label: 'Manga', strict: true, like: 'reading', is: '^[^|]*(kinokuniya|manga\\b|comics connection|comics world|otaku house|rent n read)' },
  { said: 'labubu|pop ?mart|molly|sonny angels?|smiskis?', label: 'Pop Mart & blind boxes', strict: true, like: 'collecting', is: '^[^|]*(pop ?mart|popmart)', may: '^[^|]*(action city|52 ?toys|kikuya|top ?toy|sonny angel)' },
  { said: '(film|analog(ue)?|disposable|polaroid|instax) (cameras?|rolls?|photography|developing)', label: 'Film cameras', strict: true, like: 'photography', is: '^[^|]*(film camera|camera corner|black market camera|riceball|triple d|whampoa colour|sgcamerastore|p&g photographic|alex photo|peninsula plaza|cathay photo|film lab|foto ?express)', not: 'museum' },
  { said: 'yarns?( shops?)?|knit(ting)?( class(es)?| supplies)?|crochet(ing)?( class(es)?| supplies)?|(knitting |merino )?wool( for \\w+)?|yarn for \\w+', label: 'Yarn', strict: true, like: '', is: '^[^|]*(\\byarn|spotlight|knit|crochet)', not: 'knitwear' },
  { said: 'sewing (class(es)?|lessons?|workshops?)|learn (how )?to sew|dress ?making', label: 'Sewing classes', strict: true, like: '', is: '^[^|]*(sewing (school|class|studio|lab)|sew into it|fashion (school|academy|makerspace)|dressmaking)' },
  { said: 'board ?games? cafes?', label: 'Board game cafes', strict: true, like: 'board_games', is: '^[^|]*(the mind cafe|king and the pawn|settlers cafe|play ?nation|play united|games @ pi)' },
  { said: 'rooftops?( (views?|gardens?|bars?|spots?|places?))?', label: 'Rooftops', strict: true, like: 'sunset', is: '^[^|]*(roof ?top|pinnacle@duxton|national gallery singapore$|skypark observation|marina barrage$|sky ?park$|skypark at|sky garden)', not: 'restaurant|\\bbar\\b|caf[eé]|coffee|\\bgym\\b|studio|futsal|arena|shop\\b|gold sky|art gallery|playground|car ?park|marina barrage gallery' },
  { said: '(birthday |anniversary |custom )?cakes?( shops?)?|cake (for|to) .+', label: 'Cakes', strict: true, like: 'desserts', is: '^[^|]*(\\bcakes?\\b|cake ?shop|patisserie|bengawan solo|prima ?deli|chateraise|emicakes|cat (&|and) the fiddle|lady m|four leaves|swee heng|pine garden|temptations|cedele)[^|]*\\|', not: 'fish|carrot|rice|radish|supplies|yam cake|pancake' },
  { said: '(wall |rock )?climbing (wall )?for (kids|children)|kids climbing', label: 'Climbing for children', strict: true, like: 'climbing', is: '^[^|]*(clip ?.?n climb|climb ?(central|up|@|asia)|boulder ?(planet|world|movement)|bff climb|kids climb)' },
  { said: 'roller ?coasters?|theme parks?|amusement parks?', label: 'Theme parks', strict: true, like: 'thrills', is: '^[^|]*(universal studios singapore|adventure cove|wild wild wet|skyline luge|hydrodash|slingshot)', not: 'restaurant|shop|store|station' },
  { said: 'monkeys?|macaques?|orang ?utans?|lions?|tigers?|elephants?|giraffes?|pandas?|owls?|parrots?|penguins?|wild animals', label: 'Animals', strict: true, like: 'wildlife', is: '^((the )?(singapore zoo|river wonders|night safari|bird paradise|rainforest wild (adventure|asia)|macritchie reservoir park|windsor nature park|bukit timah nature reserve)) \\|' },
  { said: '(somewhere |place |places |where )?(for )?(my |the )?dogs?( can)? ?(run|parks?|walk|runs)|dog ?(runs?|parks?)|bring my dog out', label: 'Dog runs & parks', strict: true, like: 'walks', is: '^[^|]*dog (run|park)|^(bishan-ang mo kio park|east coast park|west coast park|jurong lake gardens|tampines biking trail|sembawang park|punggol waterway park) \\|' },
  { said: 'railway bridges?|(old |iron )?bridges?', label: 'Bridges', strict: true, like: 'architecture', is: '^[^|]*(cavenagh bridge|anderson bridge|helix bridge|henderson waves|alexandra arch|lorong halus bridge|rail corridor|bukit timah (truss|railway)|jubilee bridge|elgin bridge|esplanade bridge|jewel bridge|kallang riverside)', not: 'market|temple|restaurant|cafe|station road' },
  { said: 'legos?( ?(sets?|stores?|shops?|bricks?))?|building bricks', label: 'LEGO', strict: true, like: 'model_kits', is: '^[^|]*(\\blego\\b|bricks? (shop|world|play)|mama.?s bricks|brick ?lane toys)', not: 'food|bar|mural' },
  { said: 'resin( art| workshops?| classes)?', label: 'Resin art', strict: true, like: '', is: '^[^|]*\\bresin\\b', may: '^[^|]*(art ?jam|coze|craft atelier|epic workshops)' },
  { said: 'leather( ?(crafts?|workshops?|class(es)?|working))?', label: 'Leathercraft', strict: true, like: 'crafts', is: '^[^|]*(leather ?craft|cleathercrafts|crafune|bynd artisan|leather (workshop|studio)|maketh project)' },
  { said: 'orchestras?|symphon(y|ies)|classical (music|concerts?)|chinese orchestra', label: 'Orchestra & classical', strict: true, like: 'theatre', is: '^[^|]*(victoria concert hall|esplanade concert hall|singapore symphony|singapore chinese orchestra|singapore conference hall|yong siew toh|esplanade.{0,4}theatres)', not: 'restaurant|cafe|lake' },
  { said: 'kaya ?toast( sets?)?|kopi and toast|(traditional |local )?breakfast sets?|toast', label: 'Kaya toast', strict: true, like: 'cafes', is: '^[^|]*(ya ?kun|toast ?box|kaya ?toast|killiney|heavenly wang|fun toast|good morning nanyang|chin mee chin|wang cafe|coffee ?hive|nanyang old coffee|tong ah|toast (hut|junction))', may: '^[^|]*(kopitiam|coffee ?shop|kopi\\b)' },
  { said: 'mexican( food| restaurants?)?|tacos?|burritos?|nachos', label: 'Mexican', strict: true, like: '', is: 'mexican restaurant|taco restaurant|^[^|]*(guzman|stuff.?d|\\btacos?\\b|burrito|taqueria|cantina|muchachos|baja fresh|chimichanga|super loco|lucha loco)' },
  { said: 'peranakan (food|restaurants?|dishes)|nyonya( food| kueh)?', label: 'Peranakan food', strict: true, like: '', is: '^[^|]*(peranakan|nyonya|nonya|baba|laksa|chilli padi|true blue|candlenut|national kitchen|straits enclave|godmama|the blue ginger|violet oon|kim choo|rumah bebe|guan hoe soon)[^|]*\\|.*(restaurant|food|cafe|eatery|bakery|stall)', not: 'museum|gallery' },
  { said: 'batting cages?|baseball|softball', label: 'Batting & baseball', strict: true, like: '', is: '^[^|]*(the cage baseball|batting)', may: '^[^|]*(baseball|softball)' },
  { said: 'musicals?|broadway', label: 'Musicals', strict: true, like: 'theatre', is: '^[^|]*(sands theatre|esplanade.{0,4}theatres|capitol theatre|the star theatre|victoria theatre|drama centre|klook|ngee ann kongsi theatre)', not: 'restaurant|station|library|cafe|gallery' },
  { said: 'jazz( (night|clubs?|bars?|music|cafes?))?', label: 'Jazz', strict: true, like: 'live_music', is: '^[^|]*(shanghai jazz|south bridge jazz|blu jaz|jazz (loft|club|bar)|night and day|maduro)|jazz and blues', not: 'dance|ballet' },
  { said: 'sheep|goats?|cows?|alpacas?|rabbits?|ponies|pony|feed(ing)? animals|(touch|pet|play with|cuddle|hold)( some| the| cute)? animals|petting zoos?', label: 'Animals to meet', strict: true, like: 'wildlife', is: '^[^|]*(hay dairies|jurong frog farm|gallop stable|animal resort|bollywood farms|singapore zoo$|kidzworld|live turtle|catopia|cat cafe|paws n pans|pet a cat|catmosphere|farm animal)', not: 'hot ?pot|steamboat|\\bbar\\b' },
  { said: 'insects?|bugs|spiders?|beetles?|butterfl(y|ies)( gardens?| park)?', label: 'Insects & butterflies', strict: true, like: 'wildlife', is: '^[^|]*(butterfly (garden|park|trail|lodge)|insect|entopia|natural history museum|butterfly habitat)' },
  { said: 'samurais?|ninjas?|katana|kendo', label: 'Japanese martial arts', strict: true, like: 'martial_arts', is: '^[^|]*(kendo|aikido|kobudo|ninjutsu|iaido|\\bjudo)|\\| .*(kendo|aikido)' },
  { said: '(old |antique |vintage )maps?|cartography', label: 'Old maps', strict: true, like: '', is: '^[^|]*(antiques of the orient|national library building|national archives|singapore city gallery)' },
  { said: '(beautiful |old |famous |historic )?temples?( with a story| to visit| with history)?', label: 'Temples', strict: true, like: '', as: 'shrines' },
  { said: 'kampongs?|kampungs?|village( life)?|old villages?', label: 'Kampong Singapore', strict: true, like: 'heritage', not: 'mixue|minimart|cafe|restaurant', is: '^[^|]*(kampong lorong buangkok|pulau ubin$|kampong glam( park| conservation.*)?$|kampong life trail|geylang serai market|malay heritage centre)' },
  { said: 'tree ?top (walks?|trails?)|canopy walks?|sky ?walks?|suspension bridges?', label: 'Treetop walks', strict: true, like: 'hiking', is: '^[^|]*(tree ?top (walk|trail)|canopy (walk|link)|forest walk|southern ridges|henderson waves|learning forest|suspension bridge|supertree|ocbc skyway|chek jawa)', not: 'restaurant|play|acrobranche|forest adventure' },
  { said: 'cliffs?( views?)?|quarr(y|ies)|rock formations?', label: 'Cliffs & quarries', strict: true, like: 'hiking', is: '^[^|]*(little guilin|quarry|labrador nature|dragon.?s teeth|sentosa cove cliff|bukit batok (town|nature) park)', not: 'restaurant|condo|car ?park|works|pte' },
  { said: 'retro (consoles?|video games?|games?)|game ?boys?|old (video )?games?', label: 'Retro games', strict: true, like: 'video_games', is: '^[^|]*(qisahn|retro ?(dna|cade|pixels?|game)|gamewerks|game ?martz|arcade 1998|toy or game)', may: '^[^|]*video and computer games' },
  { said: 'island (vibes?|life|hopping|getaway)|islands?|southern islands', label: 'Islands', strict: true, like: 'beach', is: '^((the )?(pulau ubin|lazarus island|kusu island|st\\.? john.?s island|sisters.? islands?( marine park)?|coney island( park)?|sentosa( island)?)) \\|' },
  { said: '(cooking |kitchen |chef.?s? )?(knife|knives)|cookware|kitchen ?ware|pots and pans|(water|thermos) ?bottles?|lunch ?box(es)?', label: 'Kitchen things', strict: true, like: 'shopping', not: 'restaurant|cafe|caf[eé]|noodle|eatery|food', is: '^[^|]*(toc |totts|kitchen (capers|warehouse)|tangs|ikea|daiso|howards|lau choy seng|sia huat|phoon huat|muji)', may: 'kitchen supply|home goods|department store' },
  { said: 'roti john', label: 'Roti John', strict: true, like: 'hawker', is: 'roti john' },
  { said: 'w[ao]n ?t[ao]n (mee|noodles?)', label: 'Wanton mee', strict: true, like: 'hawker', is: 'w[ao]n ?t[ao]n (mee|noodle)' },
  { said: 'soft ?serves?|fro ?yo|frozen yogh?urts?', label: 'Soft serve', strict: true, like: 'desserts', is: 'soft ?serve|yol[eé]\\b|llao|frozen yogurt', may: 'ice cream shop' },
  { said: 'hot (chocolates?|cocoa|choco)|chocolates?', label: 'Chocolate', like: 'cafes desserts', is: '^[^|]*(chocolat|cocoa|cacao)|chocolatier', not: 'noodle|restaurant' },
  { said: 'mango (sago|pomelo)( sago)?|chinese desserts?|sago|tang ?shui', label: 'Chinese desserts', strict: true, like: 'desserts', is: '^[^|]*(ah chew|dessert soup|mei heong yuen|mango|糖水|甜品|ji de chi|jin yu man tang|hong kong[^|]*dessert|chow ?zan)[^|]*\\|.*(dessert|cafe)' },
  { said: 'halal (bbq|barbecue|steamboat|hot ?pot|buffet)', label: 'Halal BBQ & hotpot', strict: true, like: 'eating_out', is: '^[^|]*(seoul garden|captain kim)', may: 'halal' },
  { said: '(swim(ming)? )?(goggles?|caps?)|sports? (gear|equipment|shops?)|yoga mats?', label: 'Sports shops', strict: true, like: 'swimming', is: '^[^|]*(decathlon|royal sporting|world of sports|swimwear|weston|key power|liang seng)', may: 'sporting goods store' },
  { said: '(camping|hiking|outdoor|trekking) (gear|equipment|supplies|shops?|stuff)|(buy a )?tents?( and .+)?|hammocks?|(hiking )?backpacks?', label: 'Outdoor gear', strict: true, like: 'camping', is: '^[^|]*(decathlon|outdoor life|campers.? corner|sea to summit|adventure 21)|outdoor store', not: 'bbq|storage|cookaburra' },
  { said: 'yu ?gi ?oh( cards?)?|(magic|mtg)( the gathering)?( cards?)|trading cards?|tcg|card shops?', label: 'Card shops', like: 'trading_cards', as: 'cardshops' },
  { said: '(jigsaw )?puzzles?', label: 'Puzzles', strict: true, like: 'board_games', is: '^[^|]*(jigsaw|puzzletopia)', may: '\\btoy store' },
  { said: 'water ?colou?rs?( paints?| paper| pads?)?|acrylics?( paints?)?|paints?|canvas(es)?|sketch ?books?', label: 'Art supplies', strict: true, like: 'art', is: '^[^|]*(art (friend|supplies|materials)|drawing etc|overjoyed|straits art)' },
  { said: '(tote |hand ?|school |sling )?bags?|wallets?|luggage', label: 'Bags', strict: true, like: 'shopping', is: '^[^|]*(charles (&|and) keith|beyond the vines|pedro\\b|bag creature|samsonite|crumpler|herschel|longchamp|kate spade)', may: 'fashion accessories store' },
  { said: 'sun ?glasses|spectacles|glasses|eye ?wear|contact lens(es)?', label: 'Glasses', strict: true, like: 'shopping', is: '^[^|]*(optical|optic|owndays|spectacle|eyewear|sunglass|zoff$)', not: 'fibre' },
  { said: '(prom|evening|dinner|bridesmaid|wedding|formal) (dress(es)?|gowns?|wear|attire)|(formal |wedding )?suits?( for .+)?|tuxedos?|blazers?', label: 'Formal wear', strict: true, like: 'shopping', is: '^[^|]*(suit factory|edit suits|suitsupply|benjamin barker|\\bbridal|gown rental|cyc\\b|love bonito)', not: 'cafe|bakery' },
  { said: '(phone|iphone|laptop) (cases?|covers?|accessor(y|ies)|chargers?)', label: 'Phone cases', strict: true, like: 'shopping', is: '^[^|]*(casetify|\\bip case|case logic|spigen|challenger)' },
  { said: 'baking (supplies|ingredients|tools|stuff)|cake (decorating|supplies)', label: 'Baking supplies', strict: true, like: 'cooking', is: '^[^|]*(phoon huat|red ?man\\b|bake king|kitchen capers|sun lik)' },
  { said: '(old |rare )?(coins?|stamps?|bank ?notes?)( collecting)?', label: 'Coins & stamps', strict: true, like: 'collecting', is: '^[^|]*(stamp (&|and) coin|book stamp|philatel|numismat)' },
  { said: 'magic( tricks?)?( shops?| shows?| supplies)?|magicians?', label: 'Magic', strict: true, like: 'comedy', is: '^[^|]*(magic (shop|house|tricks)|joker magic)' },
  { said: 'incense|joss ?(sticks?|paper)', label: 'Incense', strict: true, like: 'worship', is: '^[^|]*(incense|\\bjoss)' },
  { said: 'aquarium (fish|supplies|shops?)( to buy)?|pet fish|fish tanks?', label: 'Aquarium shops', strict: true, like: 'aquarium', is: '^[^|]*(big fish aquarium|fancy fish|the fish channel|aquarium (centre|shop)|aquatics)', not: 'swim|restaurant' },
  { said: 'flower arrang(ing|ement)( class(es)?)?|ikebana|floral (design|arrangement|class(es)?|workshops?)', label: 'Flower arranging', strict: true, like: 'crafts', is: '^[^|]*(floral (art|design)|ikebana|flower (school|studio))' },
  { said: 'wood ?work(ing)?( class(es)?| workshops?)?|carpentry', label: 'Woodworking', strict: true, like: 'crafts', is: '^[^|]*(wood ?work|carpentry)', not: 'bar|restaurant' },
  { said: 'batik( painting| making| class(es)?)?', label: 'Batik', strict: true, like: 'crafts', is: '^[^|]*batik' },
  { said: 'glass ?(blowing|art|making)( class(es)?)?|stained glass', label: 'Glass art', strict: true, like: 'crafts', is: '^[^|]*(art ?glass|glass (studio|blow|art))' },
  { said: 'book ?binding|leather ?(craft|work)(ing)?( class(es)?)?', label: 'Leather & bookbinding', strict: true, like: 'crafts', is: '^[^|]*leather', may: '^[^|]*bynd artisan', not: 'sofa|shoes' },
  { said: 'silver ?smith(ing)?( class(es)?)?|jewell?ery making|embroidery|origami|resin( art)?', label: 'That craft', strict: true, like: 'crafts', is: '^[^|]*(silver ?smith|embroider|origami|resin art)' },
  { said: 'salsa( danc(e|ing))?( class(es)?)?|bachata|latin danc(e|ing)|ballroom danc(e|ing)', label: 'Latin & ballroom dance', strict: true, like: 'dance', is: '^[^|]*(bachata|sbk|latin danc|ballroom danc|actfa|dancesport|salsa (club|dance|studio))' },
  { said: 'hip ?hop( danc(e|ing))?( class(es)?)?|street danc(e|ing)( class(es)?)?', label: 'Hip hop dance', strict: true, like: 'dance', is: '^[^|]*(hip ?hop|street dance|\\bo school|danz ?people|recognize studio|converge studio|step studio|legacy dance|df academy)' },
  { said: 'indian (classical )?danc(e|ing)|bharatana?tyam|bollywood danc(e|ing)', label: 'Indian dance', strict: true, like: 'dance', is: '^[^|]*(apsaras arts|gayathri dance|nrityalaya|dance bollywood|bharatana)', not: 'supermarket|bollywood farms|bollywood veggies' },
  { said: 'chinese operas?|wayang', label: 'Chinese opera', strict: true, like: 'theatre', is: '^[^|]*(opera (museum|people|institute|association)|zhen shan mei|chinese theatre circle)' },
  { said: 'gamelan|erhu|chinese orchestra|orchestras?|classical music|symphony', label: 'Classical & traditional music', strict: true, like: 'live_music', is: '^[^|]*(orchestra|symphony|concert hall|gamelan)', not: 'dressing' },
  { said: 'poetry( readings?| slams?| nights?)?|spoken word|open mics?', label: 'Poetry & open mic', strict: true, like: 'live_music reading', is: '^[^|]*(blu jaz|merry lion|lemon stand|open mic)', may: '^[^|]*(wardah books|book bar)' },
  { said: '(trivia|quiz)( nights?)?|pub quiz', label: 'Quiz nights', strict: true, like: 'board_games', is: '^[^|]*\\b(quiz|trivia)\\b' },
  { said: 'speed ?dating|singles (night|events?)|meet (new )?people|make (new )?friends', label: 'Meeting people', strict: true, like: 'board_games karaoke cafes', is: '^[^|]*(speed ?dating|singles club)' },
  { said: 'silent disco|clubbing|rave|night ?clubs?', label: 'Dancing at night', strict: true, like: 'live_music karaoke', is: '^[^|]*silent disco' },
  { said: 'film festivals?|(outdoor|open.?air) (cinema|movies?|screenings?)', label: 'Film festivals', strict: true, like: 'movies', is: '^[^|]*(oldham theatre|film festival|asian film archive)' },
  { said: 'otters?', label: 'Otters', strict: true, like: 'wildlife', is: '^[^|]*(bishan ?- ?ang mo kio park|kallang riverside park|sungei buloh wetland reserve|marina barrage|punggol waterway park|river wonders|pasir ris park)', not: 'allotment|therapeutic|playground|visitor|green roof|rooftop|restaurant|station' },
  { said: 'crocodiles?|crocs|monitor lizards?', label: 'Crocodiles', strict: true, like: 'wildlife', is: '^[^|]*(sungei buloh wetland reserve|singapore zoo|river wonders)', not: 'lodge|tiger|former|visitor|station|restaurant' },
  { said: 'mangroves?( walks?| swamps?)?', label: 'Mangroves', strict: true, like: 'hiking', is: '^[^|]*(sungei buloh wetland reserve|chek jawa|berlayer creek|pasir ris park)', not: 'allotment|therapeutic|playgarden|area 3|breakwater|yoga|playground|visitor|station' },
  { said: 'waterfalls?', label: 'Waterfalls', strict: true, like: 'gardens', is: '^[^|]*(rain vortex|cloud forest)', not: 'restaurant|ristorante' },
  { said: 'light ?houses?', label: 'Lighthouses', strict: true, like: 'boats', is: '^[^|]*(fort canning|raffles|bedok|johor straits|sultan shoal|horsburgh|pulau pisang) lighthouse' },
  { said: 'black (and|&|n) white (houses?|bungalows?)|colonial (houses?|bungalows?)', label: 'Black and white houses', strict: true, like: 'architecture', is: '^[^|]*(burkill hall|atbara|colbar|gillman barracks$|wessex|house no\\.? 1|beaulieu|inn at temasek|temasek (shophouse|house))' },
  { said: '(war ?time |ww2 |war |secret |underground )?(tunnels?|bunkers?)', label: 'Bunkers & tunnels', like: 'war_history', as: 'bunkers' },
  { said: 'art ?deco( buildings?| architecture)?', label: 'Art deco', strict: true, like: 'architecture', is: '^[^|]*(tiong bahru (heritage trail|sit flats|estate)|cathay building|capitol (building|theatre)|kallang airport|clifford pier|old kallang airport)' },
  { said: '(old|abandoned|disused|former) (railways?|train (tracks?|stations?))( tracks?| stations?)?', label: 'Old railway', strict: true, like: 'war_history', is: '^[^|]*(bukit timah railway|rail corridor|ktm railway|railways museum|tanjong pagar railway)', not: 'cafe|restaurant' },
  // To buy
  { said: '(football|soccer|futsal|basketball|sports?|liverpool|arsenal|chelsea|man ?u(td)?|manchester united|real madrid|barcelona) (jerseys?|kits?|boots?|merch|shirts?|cleats)|jerseys?', label: 'Sports jerseys & kit', like: 'team_sports', is: 'jersey|weston|liverpool fc|football|soccer|premier football', may: 'sportswear|sporting goods', not: 'museum|football gym|mandarin|cafe|\\bcage\\b|stadium|field|court|pitch|academy|club \\||screening|enfield|bar|golf|dive|fishing|bike|bicycle|badminton|tennis' },
  { said: '(table tennis|ping ?pong) (bats?|paddles?|rackets?|racquets?|rubbers?|gear)', label: 'Table tennis gear', strict: true, like: 'table_tennis', is: '^[^|]*(table tennis|ping ?pong)', may: 'sporting goods' },
  { said: '(badminton|tennis|squash|table tennis|ping ?pong|pickle ?ball) (rackets?|racquets?|bats?|paddles?|shoes|gear|strings?|stringing)|rackets?|racquets?|shuttlecocks?', label: 'Rackets & gear', like: 'badminton tennis', is: '(racket|racquet|badminton|tennis|yonex|victor\\b|li ?ning|stringing)[^|]*\\|.*(store|goods)', may: 'sporting goods|sportswear', not: 'table tennis|golf|dive|diving|fishing|bike|bicycle|surf|football|soccer|liverpool|yoga|skate' },
  { said: '(running|gym|sports?|hiking|trail) (shoes?|trainers?|sneakers?)', label: 'Running & sports shoes', like: 'running', is: '(running|runners?|asics|new balance|hoka|brooks|saucony|nike|adidas|puma|on store|under armour|royal sporting house|world of sports|decathlon|key power|jd sports|foot ?locker)[^|]*\\|.*(store|goods|shop)', may: 'sportswear|sporting goods', not: 'golf|dive|diving|fishing|bike|bicycle|surf|skate|badminton|racket|liverpool|kids' },
  { said: '(buy (a |my )?)?(bicycles?|bikes?|road bikes?|mountain bikes?|fixies?|bromptons?)( (shops?|stores?|repairs?|parts))?', label: 'Bicycles', like: 'cycling', is: '^(?![^|]*rent)[^|]*(bike|bicycle|cycles?|brompton|giant bicycles?|specialized)\\b[^|]*\\|.*(store|goods)', may: 'bike rental|bicycle hut|gocycling', not: 'trail|park|cafe|restaurant|motor' },
  { said: '(skate ?boards?|long ?boards?)( (shops?|stores?|decks?))|skate shops?', label: 'Skate shops', like: 'skating', is: 'skate ?shop|skate store|longboard', may: 'skateboard' },
  { said: '(fountain )?pens?|stationery|stationary|notebooks?|planners?|journals? supplies|washi( tapes?)?|stickers?|card ?making supplies', label: 'Pens & stationery', like: 'crafts', is: '\\bpens?\\b|pen store|stationer|cards and stationery|overjoyed', may: 'popular book|art supplies', not: 'drink|think|pink|tattoo|print|pawn|penang' },
  { said: 'art (supplies|materials)|paint ?brush(es)?', label: 'Art supplies', like: 'art', is: 'art (friend|supplies|materials)|artist.? (supplies|materials)|overjoyed|straits art', may: 'arts crafts and hobby store' },
  { said: '(digital |film |vintage |old )?cameras?( (shops?|stores?|gear|lens(es)?))?|lens(es)?|film rolls?', label: 'Camera shops', like: 'photography', is: 'camera|photography store|cathay photo|film ?lab', not: 'cctv|security|surveillance' },
  { said: '(mechanical |gaming |custom )?keyboards?|gaming (mouse|chairs?|gear|pcs?)|pc parts|laptops?', label: 'Computers & gaming gear', strict: true, like: 'video_games', is: '^[^|]*(challenger|sim lim square|keyboard|computers?|laptop|gamepro|dynaquest|newstead|nubox|razer|prism|dreamcore|aftershock|tk foto|bizgram|cybermind|pc themes)', not: 'food ?courts?|sports|tennis|badminton|basketball|training|school|learning|service|repair|music|courts? \\d' },
  { said: 'head ?phones?|earphones?|ear ?buds|speakers?|(mechanical )?keyboards?|laptops?|gaming (mouse|chairs?|gear|pcs?)|pc parts|electronics|phones?|(phone|laptop) repairs?', label: 'Electronics', like: 'video_games', is: 'electronics|challenger|audio|headphone|keyboard|laptop|computer|jaben|sim lim', not: 'mobile|foto|photo|shipmatic|domestic|appliance|best denki|restaurant|gym|piano' },
  { said: '(birthday |christmas |xmas |anniversary |farewell )?(gifts?|presents?) for (my |a |the )?(dad|father|boyfriend|bf|husband|brother|him|son|grandpa|ah gong|guy( friend)?)', label: 'Gifts for him', strict: true, like: 'collecting crafts', is: '^[^|]*(bynd artisan|gundam|hobby (art|point|bounties)|limited edt|leather ?craft|cleathercrafts|\\bfossil( singapore)? \\||g-?shock|swatch|\\btypo\\b|benjamin barker|lego (certified|store)|bricks world|razer ?store|montblanc|jd sports|foot ?locker)', not: 'employee|cafe|restaurant|recreational' },
  { said: '(birthday |christmas |xmas |farewell |anniversary |cute )?(gifts?|presents?)( (shops?|ideas?|for .+))?|souvenirs?', label: 'Gifts', like: 'crafts collecting', is: 'gift shop|souvenir|\\bgifts?\\b[^|]*\\||^presents?\\b', may: 'toy store|flowers and gifts|stationery|chocolatier|home goods', not: 'prints|diaper|skp|corporate|door gifts?|premium|hamper|trading|impress|aquaholic|edmaro' },
  { said: 'flowers?|bouquets?|florists?|roses', label: 'Florists', like: 'gardens', is: '^[^|]*(florist|flower|floral|bouquet|blooms?\\b)|\\| .*\\bflorist\\b', not: `trading card|field|dome|crab|${FOOD_SHOP}|spa|clothing` },
  { said: '(house ?|indoor |potted )?plants?( (shops?|stores?))?|plant nurser(y|ies)|succulents?|bonsai', label: 'Plants', like: 'gardens', is: '\\b(plants?|nurser(y|ies)|succulents?|bonsai|terrariums?|garden cent(re|er)|florist & garden)\\b', not: `prawn|native plant|school|kids|child|based|power|water|treatment|juice|sugarcane|art gallery|${FOOD_SHOP}|clothing` },
  { said: 'costumes?|cosplay( (shops?|costumes?))?|halloween costumes?', label: 'Costumes', like: 'anime', is: 'costume|cosplay' },
  { said: 'jewell?ery|necklaces?|bracelets?|earrings?|couple rings?', label: 'Jewellery', like: 'crafts', is: 'jewel(?!s of| changi)|necklace|charms?\\b|silver' , not: 'changi airport|restaurant|pawn' },
  { said: 'watch(es)?( shops?)|watches', label: 'Watches', like: 'shopping', is: 'watch(es)?\\b|horolog|timepiece', not: 'watch tower|repair of' },
  { said: 'furniture|sofas?|home decor|home ?ware', label: 'Furniture & homeware', like: 'shopping', is: 'furniture|home decor|home goods|ikea|muji|castlery' },
  { said: 'beads?', label: 'Beads', strict: true, like: 'yarn', is: '^[^|]*\\bbead[^|]*\\|.*(store|shop)' },
  { said: 'sewing (supplies|machines?|kits?)', label: 'Sewing supplies', strict: true, like: 'yarn', is: '^[^|]*(sewing machine|sew into it|spotlight|quilters)[^|]*\\|.*(store|shop)' },
  { said: 'fabrics?|cloth|textiles?', label: 'Fabric', strict: true, like: 'yarn', is: '\\|.*fabric store', not: 'wellness|aesthetic|fashion|tailor|label' },
  { said: 'clothes|clothing|outfits?|dress(es)?|(baggy )?jeans|hoodies?|sweaters?|jackets?|t-?shirts?|swim ?(wear|suits?)|uniqlo', label: 'Clothes', like: 'thrifting', is: 'clothing|apparel|uniqlo|h&m|cotton on|zara', not: 'kumon|learning|moms r us|jewel|jewellers|skechers|pandora|shoe|uniform|tailor|bridal|kids|baby|wholesale|pte' },
  // To be a fan of
  { said: 'harry potter|hogwarts|wizards?( world)?', label: 'Harry Potter', like: 'escape_rooms reading anime', is: 'harry ?potter|hogwarts|wizarding' },
  { said: '(studio )?ghibli|totoro|spirited away|kiki.?s|miyazaki', label: 'Studio Ghibli', like: 'anime', is: 'ghibli|totoro|donguri republic', may: '^[^|]*(otaku house|kinokuniya|comics world|aniplus|animate\\b|toy station)' },
  { said: 'naruto|demon slayer|jujutsu kaisen|jjk|attack on titan|aot|spy x family|haikyu+|dragon ball|evangelion|hololive|chainsaw man|frieren|my hero academia|bleach|blue lock|(anime|one piece|manga) (figures?|figurines?|merch|stuff|shops?)|vtubers?|genshin( impact)?|honkai|hoyoverse|waifus?', label: 'Anime & figures', like: 'anime', may: ANIME_SHOP },
  { said: 'animations?|cartoons?|pixar|animated( films?| movies?)?|dreamworks', label: 'Animation', like: 'anime movies', is: 'animation|cartoon|pixar', may: ANIME_SHOP },
  { said: 'star ?wars|marvel|avengers|spider ?-?man|dc comics|batman|superhero(es)?|transformers|funko( pops?)?|action figures?|hot ?wheels|barbie|disney|frozen|stitch', label: 'Fan collectibles', like: 'anime', is: 'star ?wars|\\bmarvel\\b|avengers|superhero|spider ?man|disney|barbie|funko|action city|simply toys|action figure|hot ?wheels|transformers', may: `${ANIME_SHOP}|hot toys`, not: 'hotel|restaurant|cruise|walt disney company' },
  { said: 'labubu|pop ?mart|molly|sonny angels?|smiskis?|jelly ?cats?|(blind|mystery) ?box(es)?|gacha(pon)?', label: 'Blind boxes & art toys', like: 'anime', is: 'pop ?mart|popmart|52 ?toys|top ?toy|blind ?box|gacha|jelly ?cat|sonny angel|kikuya|action city|art toy' , not: 'summer pop' },
  { said: 'retro (games?|gaming|consoles?)|(video )?game (shops?|stores?)|nintendo( switch)?|(super )?mario( kart)?|zelda|playstation|ps5|xbox|steam deck', label: 'Video games', like: 'video_games', is: 'video game store|nintendo|playstation|gametrader|gamescore|qisahn|game ?martz?', may: '\\be-?sports|gaming (cafe|lounge|arena)|internet cafe', not: 'board game' },
  { said: `(k-?pop|${KPOP}) (merch|albums?|cds?|photo ?cards?|light ?sticks?|shops?|stores?)|photo ?cards?|light ?sticks?`, label: 'K-pop shops', strict: true, like: '', is: '\\bk-?pop\\b', not: 'dance|cafe|restaurant' },
  { said: `(${KPOP})|korean (stuff|merch)`, label: 'K-pop', like: 'kpop', is: '\\bk-?pop\\b', not: 'dance|cafe|restaurant' },
  { said: 'taylor swift|olivia rodrigo|sabrina carpenter|billie eilish|the weeknd|drake|kanye|ed sheeran|beyonce|ariana grande|coldplay|bruno mars|arctic monkeys|harry styles|one direction|music merch', label: 'Music & records', like: 'vinyl live_music', may: 'vinyl|records?\\b|music and dvd|hmv|analog vault', not: 'school|piano|guitar|cristofori|lesson|academy' },
  { said: 'hello kitty|sanrio|kuromi|cinnamoroll|my melody', label: 'Sanrio', like: 'anime', is: 'sanrio|hello kitty|kuromi' },
  { said: 'pokemon( ?(cards?|tcg|go|cent(re|er)|gym|stuff|merch|plush(ies)?))?|pikachu', label: 'Pokémon', like: 'trading_cards', is: 'pokemon', may: '^[^|]*(goat tcg|agora hobby|games haven|flagship games|card ?(shop|house|kingdom)|tcg)', not: 'cafe' },
  // To eat, when nobody files it
  { said: 'moon ?cakes?|pineapple tarts?|bak ?kwa|love letters|cny (goodies|snacks|cookies)', label: 'Festive bakes', like: 'bakeries', is: 'moon ?cake|pineapple tart|bak ?kwa|bee cheng hiang|lim chee guan|traditional (cakes?|biscuits?|pastr)' },
  // Food by where it is from, or what is in it: our lists know the kind of restaurant
  { said: '(international|world|global) (cuisines?|food)|food from (around the world|other countries)', label: 'Food from around the world', strict: true, like: 'eating_out', is: '(french|italian|spanish|greek|mexican|korean|japanese|thai|vietnamese|turkish|lebanese|middle eastern|german|peruvian|brazilian|ethiopian|moroccan|burmese|filipino|nepalese) restaurant', not: 'jollibee|saizeriya|pastamania|yoshinoya|sukiya|pepper lunch|nandos|pizza|bubble|fast food|food court|\\d{3}|coffee ?shop|kopitiam|\\bcc\\b' },
  { said: 'european( food)?', label: 'European food', like: 'eating_out', is: 'european|french|italian|german|spanish|greek|swiss|british|portuguese' },
  { said: 'asian( food)?', label: 'Asian food', like: 'eating_out hawker', is: 'japanese|korean|thai|vietnamese|chinese|indonesian|taiwanese|filipino|burmese', may: 'asian' },
  { said: 'african( food)?', label: 'African food', like: 'eating_out', is: 'african|moroccan|ethiopian' },
  { said: 'middle eastern( food)?', label: 'Middle Eastern food', like: 'eating_out kampong_gelam', is: 'middle eastern|lebanese|turkish|persian|arabian|syrian|afghan', not: 'orthodox|jacobite|worship|church' },
  { said: 'latin american( food)?', label: 'Latin American food', like: 'eating_out', is: 'latin american|mexican|brazilian|peruvian|argentin|cuban|colombian|chilean' },
  { said: '(nordic|scandinavian)( food)?', label: 'Nordic food', like: 'cafes', is: 'scandinavian|nordic|swedish|danish|norw|finnish' },
  { said: 'mediterranean( food)?', label: 'Mediterranean food', like: 'eating_out', is: 'greek|turkish|lebanese|spanish|moroccan', may: 'mediterranean' },
  { said: 'japanese( ?-?inspired| culture)', label: 'Japanese things', like: 'anime', is: 'japan|donki|daiso|muji|izakaya|matcha', may: 'japanese' },
  { said: 'korean( ?-?inspired| culture)', label: 'Korean things', like: 'kpop', is: 'korea|k-?pop', may: 'korean' },
  { said: 'fusion( food)?', label: 'Fusion food', like: 'eating_out', is: 'fusion' },
  { said: 'spicy( food)?', label: 'Spicy food', like: 'eating_out hawker', is: 'mala\\b|spicy|sichuan|szechuan|hunan|tom yum|chilli', may: 'thai|korean' },
  { said: 'vegetarian( food)?', label: 'Vegetarian food', like: 'eating_out', is: 'vegetarian|vegan|素' },
  { said: 'vegan( food)?', label: 'Vegan food', like: 'eating_out', is: 'vegan' },
  { said: 'sea ?food', label: 'Seafood', like: 'hawker', is: 'seafood|crab|oyster|prawn' },
  // To do or sit in
  { said: '((quiet |nice |good |free )?(places?|spots?|cafes?|somewhere) to (study|work|mug|revise)( in)?|mugging spots?|(work|study)(-| )friendly.*)', label: 'Places to study', like: 'studying quiet', is: '\\blibrar(y|ies)\\b|library@|study (space|lounge|room|area|cafe|nook)|co-?working', not: 'toy|music library|bar|restaurant' },
  { said: '(horror|haunted|ghost)( houses?| tours?| stuff)?', label: 'Horror', like: 'escape_rooms war_history', is: 'haunted|horror|ghost', not: 'restaurant' },
  { said: 'planetariums?', label: 'Planetariums', like: 'stargazing', is: 'planetarium|omni-?theatre' },
]; // prettier-ignore
/**
 * These read "name | kinds", so a `$` is where the name ends, never the end of the text. A plain word
 * with one is the whole name: "chijmes$" is CHIJMES and not the seafood restaurant in it.
 */
const proof = (s: string) =>
  new RegExp(
    s
      .replace(/(^|[|(])([a-z][^|()$]*)\$/g, '$1(?<=^(?:the |singapore )?)$2(?= \\|)')
      .replace(/\$/g, '(?= \\|)'),
  );
/** The brands and words of a line without its conditions, for a search that knows only plain patterns. */
export function findable(t: { is?: string; may?: string }): string | undefined {
  const all = [t.is, t.may].filter(Boolean).join('|');
  if (!all) return undefined;
  let s = '';
  for (let i = 0; i < all.length; i++) {
    if (!/^\(\?<?[!=]/.test(all.slice(i, i + 4))) {
      s += all[i];
      continue;
    }
    // A condition, with whatever is inside it, goes.
    let depth = 0;
    do {
      if (all[i] === '\\') i++;
      else if (all[i] === '(') depth++;
      else if (all[i] === ')') depth--;
      if (depth) i++;
    } while (depth && i < all.length);
  }
  s = s
    .replace(/\[\^\|\]\*/g, '.*')
    .replace(/ ?\\\| ?/g, '')
    .replace(/[$^]/g, '')
    .replace(/\\b/g, '\\y')
    .replace(/(^|\||\()(?:\.\*)+/g, '$1')
    .replace(/(?:\.\*)+(?=$|\||\))/g, '');
  try {
    // One that would match everything finds nothing in particular.
    return new RegExp(s.replace(/\\y/g, '\\b')).test('') ? undefined : s;
  } catch {
    return undefined;
  }
}
const TABLE = THINGS.map((t) => ({
  ...t,
  re: new RegExp(`^(?:${t.said})$`),
  isRe: t.is ? proof(t.is) : null,
  mayRe: t.may ? proof(t.may) : null,
  notRe: t.not ? proof(t.not) : null,
}));

const LEAD =
  /^(?:(?:hey|hi|yo|bro|pls|please|ok|so|um+|can (?:you|u|we)|could (?:you|we)|help me|(?:i|we)(?:'?m|'?re| am| are)?(?: just| really| kinda| lowkey)?|let'?s|show(?: me)?|give(?: me)?|find(?: me)?|get(?: me)?|suggest|recommend(?: me)?|where(?: (?:can|do|to|should))?(?: i| we)?|what(?:'?s| is| are)?|which|any(?:where|thing)?|some(?:where|thing|place)?|places?|spots?|shops?|stores?|want|wanna|need|looking|look|craving|crave|feel(?:ing)? like|feeling|in the mood|dying|would like|buy(?:ing)?|purchase|sells?|selling|has|have|with|that|to|for|a|an|the|my|our|new|good|nice|best|cool|great|decent|cheap(?:est)?|fun|eat(?:ing)?|try|go(?:ing)?|do|see|visit|like|about|related|themed?) )+/;
const TRAIL =
  /(?: (?:in singapore|singapore|sg|near(?:by)?(?: me| here| us)?|around (?:me|here)|please|pls|bro|lah|leh|today|tonight|now|tomorrow|places?|spots?|related|themed?|stuff|things|ideas?|something|somewhere|to (?:buy|get|eat|try|do|go)))+$/;
const tidy = (s: string) =>
  nicheText(s)
    .replace(/[^\p{L}\p{N}&@ -]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** "Bro where can I buy a football jersey near me" is "football jersey". Never empty for real words. */
export function coreOf(text: string): string {
  const t = tidy(text);
  const cut = `${t} `.replace(LEAD, '').trim().replace(TRAIL, '').trim();
  return cut.length > 1 ? cut : t;
}

const textOf = (name: string, kinds: readonly string[]) =>
  `${nicheText(name)} | ${kinds.join(' ').replace(/_/g, ' ')}`;
/** Filed as something it is not: a wellness clinic as a fabric store, a pin somebody dropped for a game. */
const ODD =
  /\bpokemon gym - |poke ?stop|feet massager|singapore disneyland|\b(aesthetics?|wellness|clinic|dental|medical|pharmacy|insurance|property|logistics|recruitment)\b(?=[^|]*\|(?!.*(spa|wellness|beauty|cosmetics)))|\bcondo\b/;
/** A holiday photo's place, sitting on our map: "Phuket Patong Beach" in Tampines. */
const ABROAD =
  /\b(phuket|bintan|batam|maya bay|legoland malaysia|doraemon theme park|penang|osaka|indonesia|malaysia|stuttgart|odaesan|ontario|hollywood|pantages|widarapayung|ketawang|grabag|alotau|calamba|pyongyang|suzuka|sepang|silisedh|eiffel tower|red sea)\b/i;
const SIGHT = /beach|land feature|park|theatre|theater|museum|amusement|race track|monument|memorial|reserve|lake|water feature|aquarium/; // prettier-ignore
/** Not somewhere to go, whatever type it was given. */
const NOT_A_PLACE = /^[^|]*\b(atm|mental arithmetic|copy services|landscaping|subsea|oceanic asia pacific|global solutions|work station|operating theatre|loading bay|swab|holding area)\b/i; // prettier-ignore
export const isOdd = (name: string, kinds: readonly string[] = []) => {
  const t = textOf(name, kinds);
  // Closed for good, with the notice on pub.gov.sg (31 July 2024) and littledayout.com (moved out in 2014).
  if (
    GONE.test(name) ||
    /^(singapur garden|the marquee @|gym$|west coast$)|东海岸/i.test(name.trim())
  )
    return true;
  return ODD.test(t) || NOT_A_PLACE.test(t) || (ABROAD.test(name) && SIGHT.test(t.split('|')[1]!));
};
/** Here today, gone next month: possible, never the first to send somebody to. */
const PASSING = /pop ?-?up|road ?show|\bfair 20\d\d|limited time/;
const PLAIN_WORDS =
  /\b(singapore|sg|the|official|flagship|cent(re|er)|store|shop|cafe|studio|and|of|at|pte|ltd|\d+)\b/g;
const STOP = new Set('restaurant restaurants food place places shop shops store stores spot spots cuisine and the a of in with for my some good nice best cheap'.split(' ')); // prettier-ignore
const one = (w: string) => (w.length > 4 ? w.replace(/(?<=[sxz]|ch|sh)es$|(?<!s)s$/, '') : w);
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const GONE =
  /^(newater visitor cent|singapore coins and notes museum|the escape hunt experience|freeing ?sg|freeing sg)/i;
const SEEN = new Map<string, Wish | null>();
/** What they want, when it is a thing rather than an activity or a feeling. Null when it is neither. */
export function wishOf(text: string): Wish | null {
  const q = coreOf(text);
  const had = SEEN.get(q);
  if (had !== undefined) return had;
  const w = make(q, tidy(text));
  if (SEEN.size > 500) SEEN.clear();
  SEEN.set(q, w);
  return w;
}
function make(q: string, whole: string): Wish | null {
  if (q.length < 2 || /\d{4,}/.test(q)) return null;
  const t = TABLE.find((x) => x.re.test(q) || x.re.test(whole));
  if (t) {
    const own = words(q);
    return {
      label: t.label,
      like: t.like ? t.like.split(' ') : [],
      known: true,
      find: findable(t),
      fit: (name, kinds = []) => {
        const s = textOf(name, kinds);
        if (ODD.test(s) || t.notRe?.test(s)) return 0;
        const pass = PASSING.test(s) ? 0.6 : 1;
        // The very words are in its name: "Harrypotter Cafe".
        const n = s.split(' | ')[0]!;
        if (!t.strict && !t.as && own.length && own.every((w) => w.test(n))) return t.as && !moodKinds(name, kinds).includes(t.as) ? 0 : (t.isRe && !t.isRe.test(s) ? 0.8 : 1) * pass; // prettier-ignore
        if (t.as) return moodKinds(name, kinds).includes(t.as) ? 0.95 * pass : 0;
        return t.isRe?.test(s) ? 0.9 * pass : t.mayRe?.test(s) ? 0.55 * pass : 0;
      },
    };
  }
  // An activity we list has its own, better, table.
  if (activityOf(q)) return null;
  return literal(q);
}
const words = (q: string) =>
  q
    .split(/[^\p{L}\p{N}&]+/u)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(one(w))}(?:e?s)?(?![\\p{L}\\p{N}])`, 'u'));

const SAYS_NOTHING =
  /^(era|arc|energy|view|views|night|day|days|hospital|people|animals?|buildings?|tunnels?|dancing|dating|disco|reading|lessons?|supplies|case|cases|painting|gear|john|shop|shops|store|festival|clothes|cafe|cafes|gift|walk|walks|beach|slide|slides|games?|dollars|fish|movie|movies|stuff|things?|class|classes|set|sets|gear|room|rooms|house|houses|world|time|life|city|town|centre|center|club|group|party|trip|date|vibes?|mood|brother|sister|friends?|family|home|space|line|road|street|fun|cool|music|girl|boy|money|better|lungs|photos?|pictures?)$/;
/** Asked for by themselves these are not food, so a restaurant called "Crab Story" is no answer. */
const NOT_EATEN =
  /\b(stor(y|ies)|history|animals?|birds?|horses?|dogs?|cats?|dragons?|lions?|tigers?|bears?|wol(f|ves)|castles?|kings?|queens?|princess(es)?|knights?|pirates?|warriors?|magic|space|stars?|moon|sun|maps?|coins?|books?|music|art|dance|garden|forest|jungle|village|bridge|tower|church|mosque|train|ship|plane|cars?|robots?|ghosts?|angels?|heroes?|masks?|costumes?|puppets?|crowds?|inspiration|dream|adventure|treasure|secret|vintage)\b/;
const EATING =
  /restaurant|eatery|cafe|coffee|bakery|dessert|food|\bbar\b|pub|steakhouse|noodle|chicken|seafood/;
/** The words as they stand: in the name, or in what kind of place it is. */
export function literal(text: string): Wish | null {
  const q = coreOf(text);
  const ws = words(q);
  if (!ws.length || ws.length > 5) return null;
  const shop = /\b(shops?|stores?)$/.test(tidy(text));
  const last = q.split(' ').at(-1)!;
  // The last word says what it is: "korean tacos" are tacos. A "kit" or an "era" says nothing.
  const head = ws.length > 1 && last !== q && last.length > 3 && !SAYS_NOTHING.test(last) ? literal(last) : null; // prettier-ignore
  return {
    ...(head ? { near: head.fit } : {}),
    label: q.charAt(0).toUpperCase() + q.slice(1),
    like: [],
    known: false,
    fit: (name, kinds = []) => {
      const s = textOf(name, kinds);
      if (ODD.test(s)) return 0;
      const [n, k = ''] = s.split(' | ') as [string, string?];
      // Unless that is its whole name: "Crab Story" typed in full is Crab Story.
      if (ws.length < 3 && NOT_EATEN.test(q) && EATING.test(k) && coreOf(n) !== q) return 0;
      if (shop && k && !/store|shop|market/.test(k)) return 0;
      const pass = PASSING.test(s) ? 0.6 : 1;
      if (ws.every((w) => w.test(n))) {
        const rest = ws.reduce((x, w) => x.replace(new RegExp(`${w.source}`, 'gu'), ' '), n).replace(PLAIN_WORDS, ' ').replace(/[^\p{L}]+/gu, ''); // prettier-ignore
        return (rest ? 0.9 : 1) * pass;
      }
      return ws.every((w) => w.test(s)) ? 0.6 * pass : 0;
    },
  };
}
