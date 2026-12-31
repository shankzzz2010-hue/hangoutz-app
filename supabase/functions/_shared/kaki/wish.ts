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
  'anime|\\bmanga\\b|otaku|aniplus|collectib|figurine|cosplay|comics? |comic books|toy station|agora hobby';
/** The first that fits is the one. `said` is whole words; `is`, `may` and `not` read "name | kinds". */
const THINGS: readonly Thing[] = [
  // What people type most and our activities only half know (ADR-103)
  { said: '(good |crispy |cheese )?(roti )?pratas?', label: 'Prata', like: 'supper hawker', is: '\\bprata' },
  { said: 'fish ?(and|&|n|n.)? ?chips', label: 'Fish & chips', like: 'eating_out', is: 'fish ?(and|&|n|.n.)? ?chips|fish and chips restaurant' },
  { said: '(high|afternoon) teas?', label: 'High tea', like: 'tea cafes', is: 'high tea|afternoon tea|tea ?rooms? (&|and) patisserie|twg tea (salon|garden)|tiffin room|patisserie[^|]*tea|tea salon|the marmalade|arteastiq|the landing point|atrium lounge|lobby lounge', not: 'bubble|hair' },
  { said: 'halal korean( food| bbq| barbecue| buffet| restaurants?)?|korean( bbq| food)? halal', label: 'Halal Korean food', like: 'eating_out', is: '^(?=[^|]*halal)(?=[^|]*korean)|^[^|]*seoul garden', may: 'halal' },
  { said: 'halal (japanese|chinese|western|thai|mexican|italian)( food| bbq| restaurants?)?', label: 'Halal food', like: 'eating_out', is: 'halal|seoul garden|\\| .*halal' },
  { said: 'halal( food| restaurants?| places?)?', label: 'Halal food', like: 'eating_out hawker', is: 'halal' },
  { said: '24 ?-?(h|hrs?|hours?)( food| restaurants?| eats| cafes?)?|(late ?-?night|midnight) (food|supper|eats|snacks)|food open (now|late)|supper( spots?| places?| food)?', label: 'Supper', like: 'supper', as: 'supper' },
  { said: 'perfumes?|fragrances?|colognes?', label: 'Perfume', strict: true, like: 'crafts', is: '^[^|]*(perfume|fragrance|parfum|jo malone|diptyque|le labo|maison 21g|byredo|sephora|scent by six|oo la lab)', not: 'foodstuff|bak kwa|beans|豆|wok|seafood|restaurant|hotel|hair|nail' },
  { said: 'nails?( salons?| art)?|manicures?|pedicures?|nail studios?', label: 'Nail salons', like: 'beauty', is: '^[^|]*(nails?\\b|manicure|nail ?(bar|art|studio|spa)|manicurious)', not: 'hardware|polish wholesale|thumbnail' },
  { said: '(cheap )?hair ?cuts?|hair ?(salons?|dressers?)|barbers?( shops?)?|perms?|hair dye|dye my hair', label: 'Hair', strict: true, like: 'beauty', is: '^[^|]*(\\bhair|barber|qb house|kcuts|ec house|jean yip|salon)', not: 'of the dog|nail|tea salon|spa\\b|loss|removal|transplant|supplies|art' },
  { said: '(foot |back |thai |body )?massages?|foot reflexology|reflexology', label: 'Massage', like: 'wellness', is: 'massage|reflexology|javanese|\\bspa\\b|my foot', not: 'chair|osim|pet|dog|hairdresser|nail|facial' },
  { said: '(electric |acoustic |bass )?guitars?( (shops?|stores?|strings?))?|ukuleles?|drums?( ?kits?| ?sets?)?|(music(al)? )?instruments?', label: 'Musical instruments', like: 'play_music', is: '^[^|]*(guitar|drum|percussion|ukulele|swee lee|davis|yamaha music|city music|luther music|accent musical|music store)|musical instrument', not: 'piano|hot ?pot|noodle|chicken|drumstick|repair|school of' },
  { said: 'pianos?|violins?', label: 'Pianos & strings', like: 'play_music', is: '^[^|]*(piano|violin|strings|yamaha music)|musical instrument', not: 'lounge|bar|noodle|chicken' },
  { said: 'fishing (rods?|gear|tackle|shops?|supplies|lures?)', label: 'Fishing tackle', like: 'fishing', is: 'tackle|anglers?|\\bfishing (gear|shop|supplies)' },
  { said: 'books?( ?shops?| ?stores?)?|novels?', label: 'Bookshops', like: 'reading', as: 'books' },
  { said: '(second ?-?hand|used|old|cheap) books?( ?shops?)?', label: 'Second-hand books', like: 'reading', is: '^[^|]*(evernew|thryft|used books?|second ?-?hand books?|bras basah complex|rent n read|ana book|knowledge book|book tree|sultana)', not: 'copy|print' },
  { said: 'comics?( ?books?)?( ?shops?)?', label: 'Comics', like: 'anime', is: '^[^|]*(comic|otaku house)', not: 'landscap' },
  { said: '(thrift(ed|ing)?|vintage|second ?-?hand|pre-?loved) (clothes|clothing|jeans|tees?|shirts?|levis|jackets?|fashion|stores?|shops?)|thrift(ing|s)?', label: 'Vintage & thrift', like: 'thrifting', as: 'thrift' },
  { said: 'night markets?|pasar ?malams?', label: 'Night markets', like: 'markets', is: 'night market|pasar malam|bazaa?r raya|sunset social market' },
  { said: 'flea markets?', label: 'Flea markets', strict: true, like: 'markets thrifting', is: 'flea|market gaia guni|retro factory|fajar market|make shift pasar|common rare market' },
  { said: '(bbq|barbecue|barbeque) ?(pits?|area|spots?)', label: 'Parks with BBQ pits', like: 'camping', is: '^[^|]*(east coast park|west coast park|pasir ris park|changi beach park|sembawang park|punggol park|bishan-ang mo kio park|labrador nature|bbq pits?)', not: '(@|allotment|therapeutic|playgarden|restaurant|station|connector|gocycling|cafe|fitness|jetty|cove)' },
  { said: 'crystals?|gem ?stones?|healing stones?', label: 'Crystals', like: 'crafts', is: '^[^|]*(crystalsx?\\b|gem crystals|gemstone|crystal moments|elestial)', not: 'jade|clouds|cube|tabernacle|kitchen|nail|cafe|palace|mountain|time|wok' },
  { said: '(space|astronomy|planets?|rockets?|nasa)( stuff| things?)?', label: 'Space', strict: true, like: 'stargazing science', is: 'observatory|science centre( singapore)?\\b|singapore science centre|rocket tower|planetarium', not: 'escape|annexe|restaurant' },
  { said: 'dinosaurs?|dinos?|jurassic|fossils?', label: 'Dinosaurs', strict: true, like: 'science museums', is: 'natural history museum|jurassic|dino-?soarin', not: 'cake|store|writes|food|restaurant' },
  { said: 'sun ?rises?( spots?| views?| points?)?', label: 'Sunrise', strict: true, like: 'beach', is: '^(?![^|]*(caf|allotment|restaurant|mall|playground))[^|]*\\b(changi (beach|point)|east coast park|bedok jetty|pasir ris (park|beach)|punggol (point|jetty|beach)|marina barrage|marina east)\\b' },
  { said: '((rooftop|sunset|sunrise|sky ?line|city|night|nice|good|best) )?(views?|lookouts?)( ?points?)?|rooftops?', label: 'Views', like: 'sunset', as: 'views' },
  { said: 'science( stuff| things?| experiments?)?', label: 'Science', like: 'science', as: 'science' },
  { said: 'planes?|aeroplanes?|airplanes?|plane ?spotting|aviation', label: 'Planes', strict: true, like: 'transit', is: 'aviation gallery|changi experience|jurassic mile|changi beach park|kallang airport|air force museum|changi point|viewing mall|airport boulevard viewing', not: 'station|hotel|pastamania|outlet|restaurant|cafe' },
  { said: 'trains?|train ?spotting|railways?|locomotives?', label: 'Trains', strict: true, like: 'transit', is: 'land transport gallery|railway|cable car museum|rail corridor|railways museum|mount faber and cable car|ktm railway', not: 'restaurant|cafe' },
  { said: 'ships?|ship ?spotting|navy|submarines?', label: 'Ships', strict: true, like: 'boats', is: 'maritime (gallery|experiential)|navy museum|marina south pier|labrador (jetty|nature)|raffles marina|sembawang park jetty|changi point promenade|west coast park$|keppel harbour', not: 'restaurant|station' },
  { said: '(volunteer(ing)?|help(ing)?)( out)?( (with|at|for))?( an?| the)? (animals?|dogs?|cats?|strays?)( shelters?| rescue)?|animal (shelters?|rescue)', label: 'Helping animals', strict: true, like: 'volunteering', is: 'acres wildlife|\\bspca\\b|\\bsosd\\b|cat welfare' },
  { said: 'volunteer(ing)?( (with|at) .{2,20})?|help (the )?(old|elderly|poor|sick|animals?|people|needy)( people| folks?)?|community service|via hours|charity', label: 'Volunteering', strict: true, like: 'volunteering', is: 'acres wildlife|\\bspca\\b|willing hearts|food ?bank|dignity kitchen|cat welfare|salvation army|new2u|ssvp', not: 'tennis|food ?court' },
  { said: '(free|outdoor|public) gyms?|calisthenics( park)?|pull ?up bars?|street workout', label: 'Free gyms', strict: true, like: 'gym', is: 'fitness corner|calisthenics|activesg gym|fitness park' },
  { said: 'photo ?booths?|self ?photo( studio)?|life ?4 ?cuts?|purikura', label: 'Photo booths', strict: true, like: 'photography', is: 'photo ?booth|photomatic|life ?4|4 ?cuts?|self.?photo|photoism|photogray', not: 'embassy|driving|passport' },
  { said: '(japanese |tonkotsu |good |halal )?ramen( bowls?| places?)?', label: 'Ramen', like: 'eating_out', is: '^[^|]*(\\bramen|menya|ajisen|ichiran|ippudo|keisuke|santouka|marutama|ikkousha|tsuta|hakata|takagi|sanpoutei|tonkotsu|kajiken|tsukemen|soba.{0,3}ya|noodle dining|afuri|mensho)' },
  { said: '(tarot|palm|psychic)( readings?| cards?)?|fortune ?tell(ing|ers?)?|feng ?shui|astrology|horoscopes?', label: 'Fortune telling', strict: true, like: 'meditation', is: '^[^|]*(tarot|fortune tell|feng ?shui|occult|numerolog|psychic|palmistry|astrolog)' },
  { said: '(smash|break|destroy)( things?| stuff| plates?| something)?|rage rooms?|smash rooms?', label: 'Smash things', like: 'boxing thrills', as: 'smash' },
  { said: 'cemeter(y|ies)|graves?|graveyards?|tombs?', label: 'Old graves', like: 'war_history', as: 'graves' },
  { said: 'coding|programming|hackathons?|3d print(ing|ers?)?', label: 'Coding & making', strict: true, like: 'science', is: 'makeit at|singapore science centre|\\bcoding\\b|makerspace|hackerspace', not: 'photo' },
  { said: 'ballet( shows?| class(es)?| lessons?)?', label: 'Ballet', strict: true, like: 'dance theatre', is: '^[^|]*\\bballet\\b' },
  { said: 'circus(es)?( shows?| arts)?', label: 'Circus', strict: true, like: 'theatre', is: '^(?![^|]*(newton|food|ice cream|whisk))[^|]*\\bcircus\\b' },
  { said: 'debat(e|ing)( clubs?| practice| society)?', label: 'Debate', like: 'board_games', is: '^[^|]*\\b(debate|debating|toastmasters)\\b' },
  { said: 'poker( night| games?| club)?', label: 'Poker', like: 'board_games', is: '^[^|]*\\bpoker\\b' },
  { said: 'robots?|robotics|drones?', label: 'Robots', strict: true, like: 'science', is: '^[^|]*(robotics? (lab|studio|academy|club)|drone|science centre( singapore)?$|makeit at|homeground robot)', may: 'singapore science centre|discovery centre', not: 'badminton|pop mart' },
  // To buy
  { said: '(football|soccer|futsal|basketball|sports?|liverpool|arsenal|chelsea|man ?u(td)?|manchester united|real madrid|barcelona) (jerseys?|kits?|boots?|merch|shirts?|cleats)|jerseys?', label: 'Sports jerseys & kit', like: 'team_sports', is: 'jersey|weston|liverpool fc|football|soccer|premier football', may: 'sportswear|sporting goods', not: 'museum|football gym|mandarin|cafe|\\bcage\\b|stadium|field|court|pitch|academy|club \\||screening|enfield|bar|golf|dive|fishing|bike|bicycle|badminton|tennis' },
  { said: '(badminton|tennis|squash|table tennis|ping ?pong|pickle ?ball) (rackets?|racquets?|bats?|paddles?|shoes|gear|strings?|stringing)|rackets?|racquets?|shuttlecocks?', label: 'Rackets & gear', like: 'badminton tennis', is: '(racket|racquet|badminton|tennis|yonex|victor|li ?ning|stringing)[^|]*\\|.*(store|goods)', may: 'sporting goods|sportswear', not: 'golf|dive|diving|fishing|bike|bicycle|surf|football|soccer|liverpool|yoga|skate' },
  { said: '(running|gym|sports?|hiking|trail) (shoes?|trainers?|sneakers?)', label: 'Running & sports shoes', like: 'running', is: '(running|runners?|asics|new balance|hoka|brooks|saucony|nike|adidas|puma|on store|under armour|royal sporting house|world of sports|decathlon|key power|jd sports|foot ?locker)[^|]*\\|.*(store|goods|shop)', may: 'sportswear|sporting goods', not: 'golf|dive|diving|fishing|bike|bicycle|surf|skate|badminton|racket|liverpool|kids' },
  { said: '(buy (a |my )?)?(bicycles?|bikes?|road bikes?|mountain bikes?|fixies?|bromptons?)( (shops?|stores?|repairs?|parts))?', label: 'Bicycles', like: 'cycling', is: '(bike|bicycle|cycles?|brompton|giant bicycles?|specialized)\\b[^|]*\\|.*(store|goods|rental)', may: 'bike rental', not: 'trail|park|cafe|restaurant|motor' },
  { said: '(skate ?boards?|long ?boards?)( (shops?|stores?|decks?))|skate shops?', label: 'Skate shops', like: 'skating', is: 'skate ?shop|skate store|longboard', may: 'skateboard' },
  { said: '(fountain )?pens?|stationery|stationary|notebooks?|planners?|journals? supplies|washi( tapes?)?|stickers?|card ?making supplies', label: 'Pens & stationery', like: 'crafts', is: '\\bpens?\\b|pen store|stationer|cards and stationery|overjoyed', may: 'popular book|art supplies', not: 'drink|think|pink|tattoo|print|pawn|penang' },
  { said: 'art (supplies|materials)|paint ?brush(es)?', label: 'Art supplies', like: 'art', is: 'art (friend|supplies|materials)|artist.? (supplies|materials)|overjoyed|straits art', may: 'arts crafts and hobby store' },
  { said: '(digital |film |vintage |old )?cameras?( (shops?|stores?|gear|lens(es)?))?|lens(es)?|film rolls?', label: 'Camera shops', like: 'photography', is: 'camera|photography store|cathay photo|film ?lab', not: 'cctv|security|surveillance' },
  { said: '(mechanical |gaming |custom )?keyboards?|gaming (mouse|chairs?|gear|pcs?)|pc parts|laptops?', label: 'Computers & gaming gear', strict: true, like: 'video_games', is: '^[^|]*(challenger|sim lim square|keyboard|computers?|laptop|gamepro|dynaquest|newstead|nubox|razer|harvey norman|courts|gain city|prism|dreamcore|aftershock|tk foto|bizgram|cybermind|pc themes)', not: 'food ?courts?|sports|tennis|badminton|basketball|training|school|learning|service|repair|music|courts? \\d' },
  { said: 'head ?phones?|earphones?|ear ?buds|speakers?|(mechanical )?keyboards?|laptops?|gaming (mouse|chairs?|gear|pcs?)|pc parts|electronics|phones?|(phone|laptop) repairs?', label: 'Electronics', like: 'video_games', is: 'electronics|challenger|audio|headphone|keyboard|laptop|computer|jaben|sim lim', not: 'mobile|foto|photo|shipmatic|domestic|appliance|best denki|restaurant|gym|piano' },
  { said: '(birthday |christmas |xmas |farewell |anniversary |cute )?(gifts?|presents?)( (shops?|ideas?|for .+))?|souvenirs?', label: 'Gifts', like: 'crafts collecting', is: 'gift shop|souvenir|\\bgifts?\\b[^|]*\\||^presents?\\b', may: 'toy store|flowers and gifts|stationery|chocolatier|home goods', not: 'corporate|door gifts?|premium|hamper|trading' },
  { said: 'flowers?|bouquets?|florists?|roses', label: 'Florists', like: 'gardens', is: '^[^|]*(florist|flower|floral|bouquet|blooms?\\b)|\\| .*\\bflorist\\b', not: `trading card|field|dome|crab|${FOOD_SHOP}|spa|clothing` },
  { said: '(house ?|indoor |potted )?plants?( (shops?|stores?))?|plant nurser(y|ies)|succulents?|bonsai', label: 'Plants', like: 'gardens', is: '\\b(plants?|nurser(y|ies)|succulents?|bonsai|terrariums?|garden cent(re|er)|florist & garden|farmart)\\b', not: `school|kids|child|based|power|water|treatment|juice|sugarcane|art gallery|${FOOD_SHOP}|clothing` },
  { said: 'costumes?|cosplay( (shops?|costumes?))?|halloween costumes?', label: 'Costumes', like: 'anime', is: 'costume|cosplay' },
  { said: 'jewell?ery|necklaces?|bracelets?|earrings?|couple rings?', label: 'Jewellery', like: 'crafts', is: 'jewel(?!s of| changi)|necklace|charms?\\b|silver' , not: 'changi airport|restaurant|pawn' },
  { said: 'watch(es)?( shops?)|watches', label: 'Watches', like: 'shopping', is: 'watch(es)?\\b|horolog|timepiece', not: 'watch tower|repair of' },
  { said: 'furniture|sofas?|home decor|home ?ware', label: 'Furniture & homeware', like: 'shopping', is: 'furniture|home decor|home goods|ikea|muji|castlery' },
  { said: 'fabrics?|sewing (supplies|machines?)|yarns?|beads?', label: 'Fabric & sewing', like: 'yarn', is: '(fabric|textile|sewing|yarn|spotlight|beads?)[^|]*\\|.*(store|shop)', may: 'fabric store', not: 'wellness|aesthetic|fashion|tailor' },
  { said: 'clothes|clothing|outfits?|dress(es)?|(baggy )?jeans|hoodies?|t-?shirts?|swim ?(wear|suits?)|uniqlo', label: 'Clothes', like: 'thrifting', is: 'clothing|apparel|uniqlo|h&m|cotton on|zara', not: 'uniform|tailor|bridal|kids|baby|wholesale|pte' },
  // To be a fan of
  { said: 'harry potter|hogwarts|wizards?( world)?', label: 'Harry Potter', like: 'escape_rooms reading anime', is: 'harry ?potter|hogwarts|wizarding' },
  { said: '(studio )?ghibli|totoro|spirited away|kiki.?s|miyazaki', label: 'Studio Ghibli', like: 'anime', is: 'ghibli|totoro|donguri republic' },
  { said: 'naruto|demon slayer|jujutsu kaisen|jjk|attack on titan|aot|spy x family|haikyu+|dragon ball|evangelion|hololive|chainsaw man|frieren|my hero academia|bleach|blue lock|(anime|one piece|manga) (figures?|figurines?|merch|stuff|shops?)|vtubers?|genshin( impact)?|honkai|hoyoverse|waifus?', label: 'Anime & figures', like: 'anime', may: ANIME_SHOP },
  { said: 'animations?|cartoons?|pixar|animated( films?| movies?)?|dreamworks', label: 'Animation', like: 'anime movies', is: 'animation|cartoon|pixar', may: ANIME_SHOP },
  { said: 'star ?wars|marvel|avengers|spider ?-?man|dc comics|batman|superhero(es)?|transformers|funko( pops?)?|action figures?|hot ?wheels|barbie|disney|frozen|stitch', label: 'Fan collectibles', like: 'anime', is: 'star ?wars|\\bmarvel\\b|avengers|superhero|spider ?man|disney|barbie|funko|action city|simply toys|action figure|hot ?wheels|transformers', may: `${ANIME_SHOP}|hot toys`, not: 'hotel|restaurant|cruise|walt disney company' },
  { said: 'labubu|pop ?mart|molly|sonny angels?|smiskis?|jelly ?cats?|(blind|mystery) ?box(es)?|gacha(pon)?', label: 'Blind boxes & art toys', like: 'anime', is: 'pop ?mart|popmart|52 ?toys|top ?toy|blind ?box|gacha|jelly ?cat|sonny angel|kikuya|action city|art toy' , not: 'summer pop' },
  { said: 'retro (games?|gaming|consoles?)|(video )?game (shops?|stores?)|minecraft|roblox|fortnite|valorant|league of legends|mobile legends|dota|nintendo( switch)?|(super )?mario( kart)?|zelda|playstation|ps5|xbox|steam deck', label: 'Video games', like: 'video_games', is: 'video game store|nintendo|playstation|gametrader|gamescore|qisahn|game ?martz?', may: '\\be-?sports|gaming (cafe|lounge|arena)|internet cafe', not: 'board game' },
  { said: `(${KPOP})( (merch|albums?|photo ?cards?))?|photo ?cards?|light ?sticks?|korean (stuff|merch)`, label: 'K-pop', like: 'kpop', is: '\\bk-?pop\\b', not: 'dance' },
  { said: 'taylor swift|olivia rodrigo|sabrina carpenter|billie eilish|the weeknd|drake|kanye|ed sheeran|beyonce|ariana grande|coldplay|bruno mars|arctic monkeys|harry styles|one direction|music merch', label: 'Music & records', like: 'vinyl live_music', may: 'vinyl|records?\\b|music and dvd|hmv|analog vault', not: 'school|piano|guitar|cristofori|lesson|academy' },
  { said: 'hello kitty|sanrio|kuromi|cinnamoroll|my melody', label: 'Sanrio', like: 'anime', is: 'sanrio|hello kitty|kuromi' },
  { said: 'pokemon( ?(cards?|tcg|go|cent(re|er)|gym|stuff|merch|plush(ies)?))?|pikachu', label: 'Pokémon', like: 'trading_cards', is: 'pokemon' },
  // To eat, when nobody files it
  { said: 'moon ?cakes?|pineapple tarts?|bak ?kwa|love letters|cny (goodies|snacks|cookies)', label: 'Festive bakes', like: 'bakeries', is: 'moon ?cake|pineapple tart|bak ?kwa|bee cheng hiang|lim chee guan|traditional (cakes?|biscuits?|pastr)' },
  // Food by where it is from, or what is in it: our lists know the kind of restaurant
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
const TABLE = THINGS.map((t) => ({
  ...t,
  re: new RegExp(`^(?:${t.said})$`),
  isRe: t.is ? new RegExp(t.is) : null,
  mayRe: t.may ? new RegExp(t.may) : null,
  notRe: t.not ? new RegExp(t.not) : null,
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
const NOT_A_PLACE = /^[^|]*\b(atm|mental arithmetic|copy services|landscaping|operating theatre|loading bay|swab|holding area)\b/i; // prettier-ignore
export const isOdd = (name: string, kinds: readonly string[] = []) => {
  const t = textOf(name, kinds);
  // Closed for good, with the notice on pub.gov.sg (31 July 2024) and littledayout.com (moved out in 2014).
  if (GONE.test(name)) return true;
  return ODD.test(t) || NOT_A_PLACE.test(t) || (ABROAD.test(name) && SIGHT.test(t.split('|')[1]!));
};
/** Here today, gone next month: possible, never the first to send somebody to. */
const PASSING = /pop ?-?up|road ?show|\bfair 20\d\d|limited time/;
const PLAIN_WORDS =
  /\b(singapore|sg|the|official|flagship|cent(re|er)|store|shop|cafe|studio|and|of|at|pte|ltd|\d+)\b/g;
const STOP = new Set('restaurant restaurants food place places shop shops store stores spot spots cuisine and the a of in with for my some good nice best cheap'.split(' ')); // prettier-ignore
const one = (w: string) => (w.length > 4 ? w.replace(/(?<=[sxz]|ch|sh)es$|(?<!s)s$/, '') : w);
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const GONE = /^(newater visitor cent|singapore coins and notes museum)/i;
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
  /^(era|arc|energy|view|views|night|day|days|hospital|people|animals?|stuff|things?|class|classes|set|sets|gear|room|rooms|house|houses|world|time|life|city|town|centre|center|club|group|party|trip|date|vibes?|mood|brother|sister|friends?|family|home|space|line|road|street|fun|cool|music|girl|boy|money|better|lungs|photos?|pictures?)$/;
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
