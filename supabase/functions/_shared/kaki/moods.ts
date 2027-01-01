// GENERATED from packages/shared/src/moods.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * moods: what each feeling really looks like in Singapore (ADR-103). A feeling used to become a few
 * activities, and an activity can hold anything near it: "spooky" came back with a record shop and a
 * hawker centre. Here a feeling is a list of kinds of place that give it, each with its own proof, and
 * how well it does so out of 1. A place that proves none of them is never shown for that feeling.
 */
import { nicheText } from './niches.ts';

type Kind = {
  /** Said on the card. */
  label: string;
  /** Read against the place's own name. */
  name?: RegExp;
  /** Read against the open data's types for it, with spaces. */
  kinds?: RegExp;
  not?: RegExp;
  /** Read only before an "@", a comma or a bracket: "Maxi-Cash (Tekka Centre)" is not Tekka. */
  head?: true;
  /** Open ground or a landmark: never the shop, stall or gym that has its name on the sign. */
  out?: true;
  /** Never when the open data files it as one of these: a chocolate shop called "The Dark Gallery". */
  nor?: RegExp;
};
const r = (s: string) => new RegExp(`\\b(?:${s})\\b`);
/** An office, a school, a cash machine, or somewhere in another country with our outline round it. */
const JUNK =
  /\b(pte|ltd|llp|holdings?|enterprises?|trading|agency|agencies|consult\w*|services?|suppl(y|ies|ier)|wholesale|distribut\w*|manufactur\w*|warehouse|office|hq|headquarters|school|kindergarten|childcare|child care|student care|tuition|mental arithmetic|enrichment|secondary|primary|preschool|polytechnic|lecture|clinic|hospital|atm|bank|carpark|car park|bus stop|loading bay|staging|association|federation|ministr(y|ies)|church|chapel|cell group|property|properties|condo|retailer|shipping|ammotastic|training centre|operating theatre|catering|phuket|bintan|batam|johor|legoland malaysia|disneyland|penang|osaka|japan|indonesia|malaysia|stuttgart|korea|paris|ontario|alwar|papua|suzuka|sepang|pyongyang|anfield|hollywood theat\w*|pantages|calamba|widarapayung|ketawang|grabag|alotau|odaesan|former singapore zoo|singapur garden|the marquee|threes a crowd|ta che kwong|landscaping|copy)\b/;
const EATS = /restaurant|eatery|noodle|fish ?ball|chicken rice|seafood|food court|bakmi|steamboat/;

const KINDS = {
  // Dark and strange
  hell: { out: true, label: 'Hell on show', name: r('hells museum|courts of hell|haw par villa') },
  graves: { out: true, label: 'Old graves', name: r('bukit brown|japanese cemetery|cemetery|tomb of'), not: r('peck san theng|maqam|keramat|columbarium|crematorium') }, // prettier-ignore
  bunkers: { out: true, label: 'Bunkers & forts', name: r('battlebox|battery|pill ?box|air raid shelter|casemates|gun emplacement|bunkers?|fort (siloso|serapong|pasir panjang|canning (command|battlebox|bunker))'), not: r('operated|rides?|power|battery (shop|centre|sales)|carousell|ev') }, // prettier-ignore
  wartime: { out: true, label: 'Wartime sites', name: r('(old|former) ford factory|sime road camp|massacre|surrender chamber|changi (chapel|museum)|kranji war|bukit chandu|surviving the japanese|johore battery|jurong-kranji|civilian war memorial|lim bo seng|war memorial') }, // prettier-ignore
  escape: { label: 'Escape rooms', name: r('escape (rooms?|@|artist)|lost sg|xcape|captivate'), kinds: /escape room/, not: r('fragment|escape hunt|freeing|vr|virtual') }, // prettier-ignore
  shooters: { label: 'VR worlds', name: r('zero latency|sandbox vr|headrock|overworld vr|hologate|vr (zone|world|room|club)|virtual (reality|room)|virtualand|virtual land') }, // prettier-ignore
  nightzoo: { label: 'Wild at night', name: r('night safari') },
  rides: { label: 'Big rides', name: r('universal studios') },
  wildwoods: { out: true, label: 'Deep woods', name: r('labrador nature|macritchie|central catchment|bukit timah nature reserve|windsor nature|thomson nature|rifle range nature|coney island( park)?|chek jawa|mandai t15|lower peirce|upper peirce'), not: r('hotel|swab|visitor|station|exit') }, // prettier-ignore
  oldstation: { out: true, label: 'Forgotten places', name: r('bukit timah railway station|kallang airport|kallang gasworks|seletar rocket tower|old yan kit|nicoll highway collapse|ktm railway tracks|thomson nature park|the new world gate') }, // prettier-ignore
  ruins: { out: true, label: 'Left standing', name: r('air raid shelter|pill ?box|labrador battery|fort serapong|old changi hospital'), not: r('operated|rides?') }, // prettier-ignore
  warstory: { out: true, label: 'Where the war is told', name: r('(old|former) ford factory|changi (chapel and )?museum|(reflections at )?bukit chandu|surrender chamber|battlebox|fort (siloso|canning command centre)'), not: r('station|hotel|cable car') }, // prettier-ignore
  occult: { label: 'Tarot & crystals', name: r('tarot|occult|witch\\w*|crystalsx|fortune tell\\w*|the wizards brew|kopi & spells'), not: r('nails|jade|cube|phra pirab') }, // prettier-ignore
  // Excitement
  thrills: { label: 'Thrills', name: r('hyperdrive|skyline luge|megazip|mega adventure|slingshot singapore|sky nets|sky ?helix|ifly|indoor skydiving|go ?-?karts?|karting|kf1|bungy|gx-?5|headrock|universal studios|slope car|trifecta'), not: r('club') }, // prettier-ignore
  waterparks: { label: 'Water parks', name: r('wild wild wet|adventure cove|splash-?n-?surf|jurong water park|hydrodash|port of lost wonder|oasis waterpark|aqua adventure') }, // prettier-ignore
  climb: { label: 'Climbing', name: r('boulder\\w*|climb\\w*|fit ?.? ?bloc|z-vertigo|outpost climbing|the rock school|adventure hq'), kinds: /rock climbing/, not: r('youth team|x sport') }, // prettier-ignore
  targets: { label: 'Aim at something', name: r('archery|axe (factor|throw\\w*)|paintball|gel ?blast\\w*|laser ?(tag|quest|ops|base)|laserops|air weapon|nerf'), not: r('academy of') }, // prettier-ignore
  water: { label: 'On the water', name: r('kayak\\w*|paddle lodge|water sports centre|wake ?(board\\w*|time|pirates|park)|ski 360|passion wave|sea sports|dragon ?boat|canoe\\w*|sail(ing)? centre|national sailing|constant wind'), kinds: /paddleboarding|canoe and kayak|rafting kayaking|wakeboard|surfing school/, not: r('cafe') }, // prettier-ignore
  dive: { label: 'Diving', name: r('div(e|ing|ers)|scuba|dive\\w*'), kinds: /diving center|scuba/, not: r('bar|equipment|diversified|commercial|subsea') }, // prettier-ignore
  stadiums: { label: 'Stadiums', name: r('(national|jalan besar|bishan|jurong (east|west)|clementi|hougang|yishun|tampines|toa payoh|bedok|choa chu kang|woodlands|serangoon|queenstown|our tampines hub) stadium|singapore indoor stadium|ocbc arena|singapore sports hub|national hockey stadium|the padang'), not: r('station|gym|badminton|restaurant|track|pool|store|running') }, // prettier-ignore
  kranji: { out: true, label: 'Out in Kranji', name: r('kranji (marshes|countryside.*|coastal.*)|sungei buloh wetland reserve|bollywood farms|jurong frog farm|hay dairies|neo tiew.*|lorong halus.*|coney island park|pulau ubin'), not: r('station|food|seafood|restaurant|visitor|observation|hide|campsite|temple|war') }, // prettier-ignore
  hikes: { out: true, label: 'Hikes', name: r('nature (park|reserve|trail)|tree ?top (walk|trail)|treetops trail|southern ridges|henderson waves|rail corridor|sungei buloh|mandai t15|dairy farm|macritchie|labrador nature|kranji marshes|coast-to-coast|heritage trees trail|jurassic mile|chek jawa|imbiah trail|venus loop'), not: r('playgarden|visitor|main hide|observation|hut|station|hotel|residences') }, // prettier-ignore
  islands: { out: true, label: 'Islands', name: r('pulau ubin|kusu|st\\.? johns? island|lazarus island|coney island park|sisters islands?'), not: r('(\\w+ )*temple|campsite|yatch|station|sea sports') }, // prettier-ignore
  skate: { label: 'Skating', name: r('skate ?parks?|kallang ice|finesse inline|rink at|united skates|roller ?(rink|skat\\w*)|ice ?skat\\w*'), kinds: /skating rink|skate park/, not: r('quarry|soccer|shelter|lounge|river green') }, // prettier-ignore
  jump: {
    label: 'Trampolines',
    name: r('trampoline\\w*|b?bounce(topia)?|katapult|zoom ?park|amped|super ?park'),
    not: EATS,
  },
  bikes: { label: 'Bikes', name: r('mountain bike|mtb trail|bike park|cyclist park|(bike|bicycle) rental|gocycling|bmx') }, // prettier-ignore
  // Out together
  karaoke: { label: 'Karaoke', name: r('karaoke|ktv|k ?box|manekineko|k\\.?star|party world|ten dollar club|10 dollar club'), not: r('system|equipment|kommune') }, // prettier-ignore
  bowling: { label: 'Bowling', name: r('(super ?|sonic |orchid |planet |west ?wood |kallang |forte |jforte |star|cathay |k )bowl(ing)?|bowling (is science|club|centre)|superbowl|bowling@cdans|mount faber safra bowling|jforte sportainment centre'), not: r('acai|noodle|poke|rice|american|raffles town|temasek club|nsrcc|spgg') }, // prettier-ignore
  arcade: { label: 'Arcades', name: r('timezone|arcade (1998|games?)|arcadia x|virtualand|cow play|zone x|funworld|play united|fat cat arcade|kiap kiap|the milky way|dr\\.? clawtopus|fun claw|claw surprize|clawgey|level up|caribbean sg|new world carnival|ofun kiko|omocha world|prize stage|game over gaming|me cafe & games|gamerz paradise'), not: r('ice cream|gym|cyber|dental') }, // prettier-ignore
  boardgames: { label: 'Board games', name: r('board ?games?|settlers cafe|king and the pawn|(the )?mind cafe|welcome to the dungeon|games (haven|at pi)|battle bunker|battle quarters|hammerhouse|sanctuary gaming|warhammer|gamersaurus|tableminis|chess'), not: r('at three|academy|federation') }, // prettier-ignore
  cardshops: { label: 'Card games', name: r('tcg|card lounge|trading card|cards n such|cards & hobbies|pokemon (cafe|center|centre)|grey ogre') }, // prettier-ignore
  pool: { label: 'Pool tables', name: r('billiards?|snooker|cue ?(sports?|guru)|cuesports|super cue|pool fusion|kings pool|empire billiards'), not: r('src|room') }, // prettier-ignore
  minigolf: {
    label: 'Silly golf',
    name: r('ultragolf|pixar putt|mystery golf|holey moley|mini ?-?golf|puttshack'),
  },
  esports: { label: 'Gaming cafés', name: r('wanyoo|gaming (cafe|cyber\\w*)|cyber ?cafe|bountie arena|versus city|good speed game') }, // prettier-ignore
  photobooth: { label: 'Photo booths', name: r('photo ?booths?|photomatic|life ?4 ?cuts?|4 ?cuts?|self.?photo|photoism|photogray|picky ?pic\\w*') }, // prettier-ignore
  // Let it out
  smash: { label: 'Smash things', name: r('fragment room|rage room|smash room|break room') },
  boxing: { label: 'Boxing', name: r('boxing|muay ?thai|ubx|kick ?boxing|spartans boxing|krav maga'), not: r('workshop|day|kids|equipment|shop') }, // prettier-ignore
  // Make something
  pottery: { label: 'Pottery', name: r('potter(y|s)|ceramics?|clay (cove|clay|studios?|people)|clayful|kiln|clayworks|sam mui kuang|thow kwang'), not: r('claypot|harry|teeth|dental|tiles?|vintage') }, // prettier-ignore
  makers: { label: 'Make something', name: r('art jam\\w*|tufting|crafune|candle making|miyo candle|terrarium\\w*|leathercraft|leather ?craft\\w*|cleathercrafts|perfume (workshop|making|bar)|maison 21g|epic workshops|silversmith\\w*|resin play|makeit at|craft atelier|bynd artisan|craftbeast|food playground|cookery magic|(baking|cooking) (class|studio|workshop)\\w*|paint(ing)? (studio|bar)|stpi creative workshop|m workshop|about you studio') }, // prettier-ignore
  artsupply: { label: 'Art supplies', name: r('art friend|artime|art corner|art lane|faber-castell|drawing etc|overjoyed|straits art') }, // prettier-ignore
  galleries: { label: 'Galleries', nor: /restaurant|eatery|store|shopping mall|chocolatier|art school|clinic|cafe/, name: r('gallery|galleries|contemporary arts?|art museum|gillman barracks|art space|stpi|objectifs|telok kurau studios|goodman arts centre|the substation|fost|taksu|art (seasons|porters|works|village|vision|space|etc)|opera gallery|sullivan|richard koh|ota fine arts|sundaram tagore'), not: r('ice cream|feng shui|picture|statue|optic\\w*|enterprise|carmelites|food|bathroom|kitchens?|fashion|living|lookout|muslim|supper|loft|curtains?|tiles?|audio|bridal|watch|batik|jewel\\w*|gems?|frames?|framing|furniture|lighting|carpets?|rugs?|wedding|flower|roof|green gallery|hotel|theatre|optical|hair|nails?|deli|dental|tattoo|toys?|beauty') }, // prettier-ignore
  murals: { out: true, label: 'Street art', name: r('murals?|haji lane|samsui woman with|les oiseaux|terra & ember|medleyalley|flap pix'), kinds: /street art/, not: r('swimming|malan|crafune|wonderfall|blueprint') }, // prettier-ignore
  // Quiet
  gardens: { out: true, label: 'Gardens', name: r('botanic gardens?|gardens by the bay|flower dome|cloud forest|floral fantasy|hortpark|orchid garden|jurong lake gardens|chinese garden|healing garden|butterfly garden|native plant centre|learning forest|spice garden'), not: r('gate|first|station|restaurant|allotment|playgarden|hotel|heritage museum|valuemax|centre for|mrt') }, // prettier-ignore
  calm: {
    out: true,
    label: 'Calm gardens',
    name: r('therapeutic garden|healing garden|wellness garden|bicentennial garden'),
  },
  parks: { out: true, label: 'Big parks', name: r('east coast park|west coast park|bishan-ang mo kio park|punggol waterway park|marina barrage|kallang riverside park|pasir ris (town )?park|sembawang park|bedok reservoir park|fort canning park|labrador park|lower seletar reservoir park|upper seletar reservoir park|macritchie reservoir park|jurong central park|admiralty park|punggol park|tiong bahru park|bidadari park|east coast beach|clementi woods park|woodlands waterfront park|changi beach park|yishun pond park|sengkang riverside park|telok blangah hill park|mount faber park|kent ridge park|west coast'), not: r('connector|station|exit|bbq|allotment|fitness|market|food|playgarden|wellness|raintree|playgrove|area [a-h]|pit|tower|hawker|plaza|condo|cc|club|office|residences|highway|cue|library|recreation|lagoon|castle|sandcastle|playground') }, // prettier-ignore
  water_side: { out: true, label: 'By the water', name: r('marina barrage|waterfront (park|promenade)|promenade|boardwalk|reservoir park|punggol waterway park|punggol (point|jetty)|sembawang park jetty|labrador jetty|woodlands jetty|marina south pier|clifford pier|merlion park|merlion walk|esplanade park|lakeside promenade|lakeside walkway|berlayer creek|kallang riverside|raffles landing|queen elizabeth walk|changi point coastal walk|jurong lake park|canopy walk|clarke quay|boat quay|robertson quay'), not: r('hotel|residences|condo|exit|station|hawker|restaurant|cafe|pub|bar|casino|theatre|k\\.star|cash studio|il clay') }, // prettier-ignore
  views: { out: true, label: 'Views', name: r('mount faber (park|lookout|and cable car)|henderson waves|pinnacle ?@ ?duxton|singapore flyer|sands skypark|marina bay sands|marina barrage|southern ridges|hindhede quarry lookout|chestnut tower|tiger sky tower|sentosa sky tower|cable car|faber point|the wave|national gallery singapore'), not: r('museum|station|hotel|restaurant|driving|shoppes?|casino|gold class') }, // prettier-ignore
  beaches: { out: true, label: 'Beaches', name: r('(siloso|palawan|tanjong|sentosa tanjong|changi|changi point|pasir ris|punggol|sembawang|east coast|west coast|kranji|sarimbun|coney island|lazarus|st john) (beach|coastal|point beach)( park)?|raintree cove|coastal playgrove|sentosa - siloso beach'), not: r('station|massacre|battle|marker|club|bridge|house|hawker|road|hotel|resort|station|villas') }, // prettier-ignore
  picnics: { out: true, label: 'Picnic spots', name: r('marina barrage|botanic gardens|fort canning park|east coast park|west coast park|bishan-ang mo kio park|labrador nature reserve|punggol waterway park|jurong lake gardens|bedok reservoir park|tiong bahru park|pasir ris town park|bidadari park|clementi woods park|kallang riverside park'), not: r('gate|station|connector|area|allotment|therapeutic|playgarden|raintree|playgrove|heritage|unesco|wellness|bus') }, // prettier-ignore
  libraries: { label: 'Libraries', name: r('(public|regional|community|national) library( building)?|library ?(@|at) ?(orchard|harbourfront|chinatown|westmall)|(bishan|bedok|tampines|clementi|sengkang|serangoon|sembawang|toa payoh|woodlands|yishun|jurong|pasir ris|bukit batok|cheng san|geylang east|punggol|ang mo kio|marine parade|queenstown|bukit panjang|choa chu kang|harbourfront) library|casual poet library|manjusri library|childrens biodiversity library'), not: r('makeit|supply|cafe|supreme') }, // prettier-ignore
  books: { label: 'Bookshops', name: r('books?|bookshop|bookstore|comics?|the moment|kinokuniya|bookbar|city book room|wardah books|littered with|epigram|bookaburra|thryft'), not: r('rock gifts|asia music|etton|christian|bible|praise|cru|pooja|pustaka agama|haji hashim|gospel|islamic|media|publish\\w*|education\\w*|text ?book|assessment|stamp|facebook|booking|xi an|haj|maha yu yi|buddhis\\w*|stationery|mama|convenience|press|institut\\w*|urban landscape|grassland|very good|baptist|catholic|methodist|elm tree|rent n read|elementary|learning|student|poly|popular|centre for') }, // prettier-ignore
  tea: { label: 'Tea houses', nor: /bubble tea/, name: r('tea chapter|twg tea (on the bay|salon)|arteastiq|yixing xuan|tea bone zen mind|huaxia tea house|kyo teahouse|limcha|inner ?teahouse|origin teahouse|tian fu tea room|singapore waterdrop tea house|waterdrop teahouse|kwong chen old tea house|yuan cha|tea room by ki-setsu|tea (appreciation|ceremony)|pek sin choon|silk tea bar|hvala|matcha'), not: r('bar$|hong kong|soup') }, // prettier-ignore
  cafes: { label: 'Cafés', name: r('cafe|coffee|roasters?|roastery|espresso|brew(s|ers)?|patisserie'), not: r('koi|honolulu|nunsaram|dessert|delifrance|hans|wang cafe|gajeong|cat street|kopi\\w*|coffee ?shop|coffeehouse|eating house|food ?(court|city|hub|place|centre|republic)|food|toast|killiney|starbucks|ya kun|coffee bean|mee|noodles?|chicken|chang cheng|kimly|s-?11|luckin|canteen|cafeteria|toastbox|toast box|nescafe|mccafe|indian|muslim|prata|briyani|nasi|makan|delights?|stall|cyber\\w*|gaming|lemak|hawker|eatery|kitchen|rice|soya|beverages?|drinks?|flash|vending|machines?|supermart|minimart|hospital|staff|\\d{3}|poke|coffeeshop|swab|internet|net|huggs|spinelli|mr coconut|bengawan|hainanese|heavenly wang|fun toast|coffee & toast|mr bean|old chang kee|western|seafood|ktv') }, // prettier-ignore
  spa: { label: 'Spas', name: r('spa|onsen|float(ation)?|head spa|sauna|foot reflexology|massage'), not: r('spac\\w*|pet|dog|hairdresser|medi\\w*|nails?|facialspa|415|supermarket|grooming|car|shoe|bag|aesthetic|chairs?|osim|sushi|vocational') }, // prettier-ignore
  still: { label: 'Sit still', name: r('kong meng san|buddhist library|meditation|buddha tooth relic|burmese buddhist|sakya muni|lian shan shuang lin|sound bath'), not: r('youth|bookstore') }, // prettier-ignore
  swim: { label: 'Swimming', name: r('swimming complex|activesg swim\\w*|aquatic centre|our tampines hub swim\\w*'), not: r('former|old yan kit|academy|lessons|specialised') }, // prettier-ignore
  // Sweet and kind
  cats: { label: 'Cat & animal cafés', name: r('the cat cafe|meomi|catmosphere|pawland|paws n pans|pet a cat|company of cats|cat museum|we are the furballs|dog cafe|neko no niwa|chow cute|wildflower studio|cat socrates'), kinds: /animal cafe/ }, // prettier-ignore
  animals: { label: 'Animals', name: r('singapore zoo|river wonders|bird paradise|rainforest wild (adventure|asia)|live turtle( (&|and) tortoise)? museum|gallop stable|jurong frog farm|hay dairies|bukit timah saddle club'), not: r('forest lodge|white tiger|station|west') }, // prettier-ignore
  fish: { label: 'Under the sea', name: r('singapore oceanarium|sea aquarium|s\\.?e\\.?a\\.? aquarium|open ocean|shipwreck tunnel') }, // prettier-ignore
  farms: { label: 'Farms', name: r('bollywood farms|jurong frog farm|hay dairies|kok fah|goat farm|quan fa|sky ?greens|nyee phoe|gardenasia|edible garden'), not: r('mart|supermarket|restaurant') }, // prettier-ignore
  eco: { out: true, label: 'Green Singapore', name: r('sustainable singapore gallery|marina barrage|recycle hill|tampines eco green|rumah tinggi eco park|jurong eco-?garden|bollywood farms|edible garden|sungei buloh wetland reserve|kranji marshes|hortpark|native plant centre|rail corridor|chek jawa'), not: r('visitor|gallery suite|water playground|rooftop|green roof|station|main hide|observation') }, // prettier-ignore
  reuse: { label: 'Second-hand', name: r('thrift\\w*|luckythrifty|vintage (tale|store)|vintagewknd|loop garms|refash|new2u|retro kulture|dustbunny|fleaparty|flea market|nee vintage|flea & trees|reloved|ssvp shop|the social space'), not: r('blk|luxury') }, // prettier-ignore
  prawning: {
    label: 'Prawning',
    name: r('prawn(ing| fishing)|fishing (pond|village)|fish @ bugis'),
    not: r('noodles?|mee'),
  },
  dessert: { label: 'Desserts', name: r('desserts?|gelat(o|eria)|ice ?-?creams?|bingsu|creamery|kakigori|waffles?|parfait|cake ?(shop|bar|studio)?|tarts?|creamier|scoops?|birds of paradise|udders|churro\\w*|souffle'), kinds: /dessert shop|ice cream shop|gelato|frozen yogurt/, not: r('blackball|nine fresh|chateraise|cold stone|swensens|yole|haagen|dunkin|krispy kreme|mister donut|llaollao|jollibean|level \\d|lot one|snacks|green bean|soya bean|carrot cake|rice cakes?|fish cake|radish|satay|noodles?|mee|chicken|7-?eleven|prawn|supplies|fruits?|juice|beancurd|bean curd|mr bean|wholesale|vending|popiah|kueh') }, // prettier-ignore
  bakeries: { label: 'Bakeries', name: r('boulangerie|patisserie|croissant\\w*|sourdough|bake(s|house|shop)|bakery|donuts?|doughnuts?'), kinds: /bakery|donut/, not: r('chateraise|dunkin|krispy kreme|mister donut|famous amos|hans|ingredients|equipment|supplies|noodle|pau|bun|kueh|breadtalk|prima|bengawan|four leaves|swee heng|chicken|confectionery|polar|old chang kee|crystal jade|bread ?box|duke|classes|studio') }, // prettier-ignore
  funnies: { label: 'Comedy', name: r('comedy|merry lion|improv'), kinds: /comedy club/ },
  films: { label: 'Cinemas', name: r('shaw theatres|golden village|gv (gold|grand|vivo|bedok|bishan|city|funan|jurong|paya|suntec|yishun|tampines|plaza|katong)\\w*|cathay cineplex\\w*|the projector|eaglewings cinematics|oldham theatre|filmgarde|carnival cinemas|we cinemas'), kinds: /movie theat/ }, // prettier-ignore
  // Culture
  museums: { label: 'Museums', name: r('national museum of singapore|peranakan museum|asian civilisations museum|artscience museum|national gallery singapore|singapore art museum|mint museum of toys|nus (museum|baba house)|lee kong chian natural history museum|red dot design museum|singapore city gallery|singapore maritime gallery|land transport gallery|singapore discovery centre|(republic of )?singapore (navy|air force) museum|army museum of singapore|police heritage centre|civil defence heritage gallery|singapore musical box museum|vintage camera museum|mas gallery|museum of ice cream|singapore railways museum|singapore coffee museum|the intan|fuk tak chi museum|changi aviation gallery|jcu museum of video and computer games|english football museum|singapore chinese opera museum|singapore cable car museum|images of singapore|national archives|sun yat sen nanyang memorial hall|singapore sports museum|tan swie hian museum|the private museum') }, // prettier-ignore
  heritage: { label: 'Heritage homes', name: r('heritage (centre|gallery)|chinatown heritage|malay heritage centre|indian heritage centre|eurasian heritage centre|peranakan museum|nus baba house|the intan|katong antique house|asian civilisations museum|fuk tak chi museum|national museum of singapore|sun yat sen|sbg heritage museum|kreta ayer heritage|nei xue tang|peranakan gallery|straits enclave|chinese cultural centre|chinese opera museum|geylang serai malay village'), not: r('moe|cdl green|wedding|conservation|coffee shop') }, // prettier-ignore
  quarters: { out: true, label: 'Old quarters', name: r('little india|chinatown( food street| street market)?|joo chiat/katong|kampong glam( park)?|tiong bahru (heritage trail|sit flats)|balestier faith.*|bras basah\\.bugis|civic district|haji lane|emerald hill|kreta ayer square|arab street|koon seng road|ann siang hill park|chijmes|capitol building|raffles hotel'), not: r('station|mrt|hotel singapore|museum|courtyard|point|complex|restaurant|chinatown (claypot|curry)|clinic|arcade') }, // prettier-ignore
  shrines: { out: true, label: 'Famous temples', name: r('thian hock keng|sri mariamman temple|sri veeramakaliamman|sri srinivasa perumal|sri senpaga|sultan mosque|masjid sultan|hajjah fatimah|jamae mosque|abdul gaffoor|buddha tooth relic|kong meng san|kwan im thong|hong san see|leong san see|sakya muni|lian shan shuang lin|burmese buddhist|central sikh temple|armenian church|st\\.? andrews cathedral|cathedral of the good shepherd|maghain aboth|loyang tua pek kong|tan si chong su|yueh hai ching|wak hai cheng|thekchen choling'), not: r('exit|school|kindergarten|student|bookstore|station') }, // prettier-ignore
  landmarks: { out: true, label: 'Landmarks', name: r('esplanade theatres on the bay|merlion park|marina bay sands|victoria theatre|old supreme court|padang|raffles landing site|merdeka bridge|pinnacle@duxton|clifford pier|custom house|national library building|dalhousie obelisk|istana park|tan kim seng fountain|tan yeok nee mansion|clock tower') }, // prettier-ignore
  c_indian: { label: 'Indian Singapore', head: true, name: r('little india|indian heritage centre|sri (\\w+ )+temple|tekka centre|sakya muni|veeramakaliamman|srinivasa perumal|mustafa centre|albert mall trishaw|indian settlers'), not: r('station|clinic|jewell\\w*') }, // prettier-ignore
  c_chinese: { label: 'Chinese Singapore', head: true, name: r('chinatown( (food street|heritage centre|complex|street market))?|buddha tooth relic.*|thian hock keng|kwan im thong.*|sun yat sen.*|chinese (garden|cultural centre|heritage centre|opera museum)|singapore chinese (cultural centre|opera museum).*|lian shan shuang lin.*|tea chapter|yixing xuan.*|fuk tak chi museum|kong meng san.*|loyang tua pek kong|yueh hai ching.*|haw par villa|maxwell food centre'), not: r('porridge|congee|beef|noodles?|food (stall|house)|station|clinic|curry|claypot|arcade') }, // prettier-ignore
  c_malay: { label: 'Malay Singapore', head: true, name: r('kampong glam( park)?|sultan mosque|masjid sultan|malay heritage centre|geylang serai market|haji lane|arab street|hajjah fatimah.*|wisma geylang serai|bukit timah kampong life trail|istana kampong.*'), not: r('cafe|mixue|western|signboard|cendol|rice|nasi|padang|crafune|50 haji|laksa|store|station|clinic|minimart') }, // prettier-ignore
  firstfolk: { out: true, label: 'Before the port', name: r('asian civilisations museum|national museum of singapore|fort canning park|pulau ubin'), not: r('station|shop|cafe|restaurant|campsite|seafood|temple|gong') }, // prettier-ignore
  c_peranakan: { label: 'Peranakan Singapore', head: true, name: r('joo chiat/katong|peranakan museum.*|katong antique house|nus baba house|the intan|peranakan (gallery|tiles gallery)|koon seng road|kim choo.*|true blue.*|emerald hill|chilli padi|straits enclave|kwong satay|328 katong laksa'), not: r('station') }, // prettier-ignore
  past: { label: 'Where history happened', head: true, name: r('national museum of singapore|asian civilisations museum|acm|peranakan museum|(malay|indian|eurasian|chinese) heritage centre|chinatown heritage centre|sun yat sen.*|(old|former) ford factory|fuk tak chi museum|singapore city gallery|national archives.*|nus baba house|the intan|images of singapore|surrender chamber|kreta ayer heritage gallery|reflections at bukit chandu|changi (chapel and )?museum|fort (siloso|canning (command centre|battlebox))|battlebox|raffles hotel( museum)?|armenian church|st\\.? andrews cathedral') }, // prettier-ignore
  myth: { label: 'Legends & folklore', name: r('(singapore )?chinese opera museum|asian civilisations museum|haw par villa|peranakan museum|indian heritage centre|malay heritage centre'), not: r('pearly|station|gallery level|restaurant') }, // prettier-ignore
  strong: { label: 'Gyms', name: r('crossfit|f45|barry\\w*|hyrox|calisthenics|gymm?boxx|activesg gym|anytime fitness|fitness first|virgin active|king of strength|\\w* ?strength'), not: r('kids|yoga|pilates|dance|supplies') }, // prettier-ignore
  greatdays: { head: true, nor: /restaurant|store|eatery|bakery|cafe|grocery|gift|temple|worship|playground|arcade/, label: 'Big days out', name: r('universal studios singapore|adventure cove waterpark|wild wild wet|singapore zoo|bird paradise|river wonders|night safari|gardens by the bay|singapore oceanarium|singapore flyer|artscience museum|science centre singapore|singapore science centre|jewel changi|(siloso|palawan|tanjong) beach|pulau ubin|hyperdrive|ultragolf|skyline luge.*|ifly.*|megazip.*|mega adventure|trick eye.*|madame tussauds.*|superpark singapore|kallang ice world|museum of ice cream.*'), not: r('station|restaurant|shop|cafe|carpark|lodge|entrance|former|surau') }, // prettier-ignore
  photogenic: { out: true, label: 'Good for photos', name: r('henderson waves|pinnacle@duxton|library ?@ ?orchard|library at orchard|clifford pier|koon seng road|haji lane|gillman barracks|marina barrage|(chinese|japanese) garden|fort canning (park|tree tunnel).*|jurong lake gardens|flower dome|cloud forest|old hill street police station|emerald hill|merlion park|esplanade park|lazarus island|coney island park'), not: r('station|restaurant|cafe|shop') }, // prettier-ignore
  empire: { out: true, label: 'Colonial landmarks', name: r('victoria theatre.*|old supreme court|national gallery singapore|padang|raffles landing site|clifford pier|custom house|the fullerton.*|capitol theatre|chijmes|fort canning park|istana (park|heritage gallery)|national museum of singapore|the arts house.*|old parliament.*|raffles hotel.*|st andrew.?s cathedral|armenian church.*|dalhousie obelisk|cavenagh bridge|anderson bridge|tan kim seng fountain'), not: r('leica|store|shop|station|restaurant|cafe|exit') }, // prettier-ignore
  grand: { out: true, label: 'Old and grand', name: r('singapore botanic gardens?|raffles hotel( singapore)?|goodwood park hotel|alkaff mansion|burkill hall|atbara|the american club|tan yeok nee mansion|emerald hill'), not: r('station|gate|bakery|shop|foot') }, // prettier-ignore
  faraway: { out: true, label: 'Feels far away', name: r('jewel changi airport|changi airport terminal \\d|chinese garden|japanese garden|geylang serai market|golden mile (complex|food centre)|peninsula plaza|city plaza|gardens by the bay|haw par villa'), not: r('station|cash|studio|bay east|clinic') }, // prettier-ignore
  oldworld: { label: 'Old cultures', head: true, name: r('asian civilisations museum|acm|peranakan museum.*|(malay|indian|eurasian|chinese) heritage centre|the intan|national museum of singapore|sun yat sen.*'), not: r('station|shop|cafe|restaurant') }, // prettier-ignore
  military: { label: 'Military museums', head: true, name: r('(republic of )?singapore (navy|air force) museum|army museum of singapore|singapore discovery centre|civil defence heritage gallery|police heritage centre') }, // prettier-ignore
  clothes: { label: 'Clothes & shoes', name: r('uniqlo|cotton on|h ?& ?m|pull ?& ?bear|zara|bershka|champion|carhartt|stussy|limited edt|foot ?locker|jd sports|converse|vans|monki|love bonito|pazzion|beyond the vines|new balance|nike|adidas|onitsuka tiger|the editors market|weekday|supreme|undefeated|sbtg|new era|dr\\.? martens|charles ?& ?keith'), not: r('bread|taiwan|xiaochi|cafe|vans? (rental|and)|nail|sushi|mini ?mart|kids|bishan sports') }, // prettier-ignore
  style: { label: 'Fashion streets', name: r('bugis street|haji lane|far east plaza|cineleisure|queensway shopping|scape|design orchard'), head: true, nor: /restaurant|eatery|beverage|chocolatier|jewel|grocery|gifts|workshop/, not: r('eco|mcdonalds|clinic|station|crafune|murals?') }, // prettier-ignore
  // Brains
  science: { label: 'Science', name: r('singapore science centre|science centre singapore|kidsstop|artscience museum|singapore discovery centre|galaxy cc|the observatory|natural history museum|(navy|air force|army) museum|aviation gallery|changi experience studio|land transport gallery|makeit at|singapore maritime gallery|centre for ethnobotany|sustainable singapore gallery|marina barrage|biodiversity library|video and computer games|singapore musical box'), not: r('water playground|annexe|escape @') }, // prettier-ignore
  models: { label: 'Models & hobbies', name: r('gundam|bricks play|bricks world|hobby (art|point|bounties)|hobbymate|agora hobby|ani mecha|swan model|miniature hobby|racecraft|lego|absolute comics|comics world|comic (city|grail)|g & b comics|otaku house|one piece mugiwara|aniplus|gashapon|animate') }, // prettier-ignore
  // Things from before
  vinyl: { label: 'Record shops', name: r('vinyl|hear records|records shop|record (shop|store|warehouse)|surface noise|analog vault|retrophonic|house of turntables|curated records|white label|rockstag|memory lane|cd plus|choice cuts|rpm by|for the record|retrocrates'), kinds: /vinyl record/, not: r('nails|flooring|sticker|recording|coffeeshop|floor') }, // prettier-ignore
  thrift: { label: 'Vintage & thrift', name: r('thrift\\w*|luckythrifty|vintage (tale|empire|store)|vintagewknd|loop garms|preloved|refash|new2u|retro factory|retro kulture|dustbunny|fleaparty|flea market|cartels vintage|nee vintage|un\\.wastelands|resurrack|jennifers vintage|flea & trees|reloved|function five|ssvp shop|the barn'), not: r('blk|luxury|swimwear|bakery') }, // prettier-ignore
  antiques: { label: 'Antiques', name: r('antiques?|tong mern sern|by my old school|past perfect collection|say tian hng|just anthony|katong antique|singapore musical box|vintage camera|mint museum of toys|treasure at home|bangku bangku'), not: r('noodle|restaurant') }, // prettier-ignore
  oldfood: { label: 'Old-school food', head: true, name: r('heap seng leong|tong ah|chin mee chin|keong saik bakery|dong po colonial|balmoral bakery|ya kun kaya toast @ far east|colbar|tiong shian|kwong satay|hock lam|chop wah on|old airport road food centre|maxwell (road hawker|food) centre|tekka centre$|dignity kitchen|chinatown complex|people.?s park (food|complex food)') }, // prettier-ignore
  hawker: { label: 'Hawker centres', head: true, nor: /coffee shop|cafeteria|cafe$/, name: r('hawker (centre|center)|food centre|market (and|&) (food|hawker)|lau pa sat|satay by the bay|makansutra|geylang serai market|timbre\\+'), not: r('cleaning|stall|store|#|kim san leng|broadway|kai xiang|4013|lc food|yi jia|lucky food|quality road') }, // prettier-ignore
  supper: { label: 'Known for supper', name: r('swee choon|al-azhar|al ameen|al-ameen|newton food centre|lau pa sat|chomp chomp food centre|spize|jalan kayu (the )?prata( cafe)?|(royal |crispy |roti )?prata (paradise|shop|house|corner|cafe|hut|alley|wala)|24 ?-?hrs? (indian|restaurant)|geylang lor\\w* .*|89\\.7 supper|satay by the bay|makansutra|mustafa cafe|ar-?rahman|supper|beach road scissor|geylang claypot|(founder|ng ah sio|rong ?cheng|hua xing|old street havelock) bak kut teh|frog porridge') , not: r('intimate|dirty|queue|frozen|hotel|online|air') }, // prettier-ignore
  latefun: { label: 'Mustafa', name: r('mustafa centre'), not: r('online|parking') },
  feasts: { label: 'Big feeds', name: r('buffet|korean bbq|k-?bbq|hot ?pot|steamboat|mookata|mala|yakiniku|seoul garden|haidilao|hai di lao|bbq'), kinds: /buffet restaurant/, not: r('wholesale|pit|supplies|xiang guo|equipment|area') }, // prettier-ignore
  burgers: { label: 'Burgers & pizza', name: r('burgers?|(go|s)?pizza(?!hut)\\w*|pizzeria|smash\\w*|tacos?|fried chicken|wings'), kinds: /burger restaurant/, not: r('cc|burger king|mcdonalds?|pizza hut|dominos?|canadian|halal burger stall|stall|badminton|kfc|jollibee') }, // prettier-ignore
  noodles: { label: 'Noodles & dumplings', name: r('ramen|udon|soba|dumplings?|xiao long bao|dim sum|la ?mian|pho|laksa|hokkien mee|wanton|wantan|ban ?mian|bak chor mee'), not: r('supply|manufactur\\w*|photo|phone') }, // prettier-ignore
  dinners: { label: 'Dinner somewhere nice', nor: /pizza|fast food/, kinds: /french restaurant|italian restaurant|spanish restaurant|tapas bar|bistro|portuguese|greek restaurant|contemporary/, not: r('gopizza|nandos|suki-?ya|collins|rojak|porridge|toa payoh \\d+|\\d{3} tampines|pizza\\w*|pezzo|dominos|swensens|kitchen|saizeriya|pastamania|pasta ?mania|express|kiosk|food court|canteen|sofra|stall|bar|pub|brewery|kopitiam|western|wine') }, // prettier-ignore
  brunch: { label: 'Brunch', name: r('brunch|all.day breakfast|wild honey|common man|tiong bahru bakery|ps\\.? ?cafe|pancakes?|sunday folks|forty hands'), kinds: /breakfast and brunch|pancake house/, not: r('warong|warung|nasi|kopi\\w*|toast|economic|bee hoon|mee|noodles?|kway|stall|chwee') }, // prettier-ignore
  // Out at night
  livemusic: { label: 'Live music', name: r('live ?house|jazz (club|bar)|shanghai jazz|south bridge jazz|blu jaz|esplanade - theatres|esplanade theatres|esplanade concert hall|timbre|victoria concert hall|capitol theatre|star theatre|neon lights'), not: r('cats|loading|stall|jazz dance') }, // prettier-ignore
  jazz: { label: 'Jazz', name: r('jazz (club|bar)|shanghai jazz|south bridge jazz|blu jaz|jazz loft'), kinds: /jazz and blues/, not: r('dance|cats') }, // prettier-ignore
  stage: { label: 'Theatre', name: r('victoria theatre( and concert hall)?|drama centre theatre|gateway theatre( black box)?|esplanade theatre( hall)?s?( on the bay)?|kc arts centre.*|capitol theatre|kreta ayer peoples theatre|sands theatre|the ngee ann kongsi theatre|singtel waterfront theatre|goodman arts centre black box|star theatre|wild rice|42 waterloo street|lee foundation theatre'), not: r('loading|library|bus') }, // prettier-ignore
  lights: { out: true, label: 'Lights after dark', name: r('spectra|garden rhapsody|gardens by the bay|marina bay sands|clarke quay|merlion park|singapore flyer|teamlab|henderson waves|helix bridge|hsbc rain vortex|jewel changi airport|esplanade theatres on the bay'), not: r('station|k\\.star|cash studio|il clay|store|cafe|restaurant|hotel|shaw|kiztopia|casino|driving|exit|clinic|flower|branch') }, // prettier-ignore
  stars: { out: true, label: 'Stargazing', name: r('galaxy cc|the observatory|science centre observatory|labrador nature reserve|upper seletar reservoir park|marina south pier|marina barrage|punggol point'), not: r('water playground') }, // prettier-ignore
  markets: { label: 'Markets', name: r('tekka centre|bugis street|chinatown street market|geylang serai market|market gaia guni|sunset social market|flea ?(party|market)|pasar malam|common rare market|mustafa centre|sungei road|fajar market place|somewhere@bugis|shiok shiok night market'), head: true, not: r('chicken|laksa|jewellery|cash|minimart|blk|carpark|online|hotel') }, // prettier-ignore
  festal: { out: true, label: 'Festive streets & lights', name: r('gardens by the bay|chinatown( street market)?|little india|geylang serai market|kampong glam( park)?|haji lane|clarke quay|jewel changi airport|esplanade theatres on the bay|marina bay sands|merlion park|universal studios singapore|kreta ayer square'), not: r('crafune|station|clinic|complex|claypot|curry|food street|cash studio|casino|home mural|heritage|fullerton|meeting|olympic|school|jurassic|cc|bay east') }, // prettier-ignore
  shopping: { label: 'Shops to dig through', nor: /restaurant|eatery|beverage|chocolatier|jewel|clothing|grocery|gifts|shoe/, name: r('bugis street|haji lane|far east plaza|cineleisure|queensway shopping|bugis junction|orchard cineleisure|scape|design orchard|sunshine plaza|peninsula plaza|bras basah complex|golden mile|mustafa centre|people.?s park complex|lucky plaza|sim lim square'), head: true, not: r('food|chicken|jolibee|jollibee|pinoy|nasi|beef|noodles?|#|clinic|station|escape room|trapped|money|dental|hotel|bank|salon|restaurant|cafe|#\\d') }, // prettier-ignore
  kidhood: { label: 'Straight out of childhood', name: r('dragon playground|mint museum of toys|video and computer games|my childhood place|by my old school|mama shop|biscuit king|the biscuit house|traditional ice cream uncle|nellys retro snacks|retrocade|uncles house of candy|kampong life trail') }, // prettier-ignore
  // Weird and only here
  oddities: { label: 'Only in Singapore', name: r('hells museum|mint museum of toys|museum of ice cream|live turtle (&|and) tortoise museum|singapore musical box museum|jurong frog farm|sembawang hot spring park|thow kwang|fragment room|cable car museum|vintage camera museum|video and computer games|singapore coffee museum|world of birdnest|haw par villa|pasir panjang machine-gun pillbox|pet a cat|cat museum|jcu museum|seletar rocket tower|kusu island|gillman barracks|ghost kakigori|harry potter|english football museum|albert mall trishaw|jurassic mile|little guilin|children.?s little museum|singapore railways museum|say tian hng|chinese opera museum|the cat cafe|burago|ultragolf|axe factor|pokemon (cafe|center|centre)|hydrodash|teamlab|museum of video'), not: r('lake') }, // prettier-ignore
  kitsch: { label: 'So odd it works', name: r('hells museum|museum of ice cream|mint museum of toys|haw par villa|video and computer games|cat museum|ghost kakigori|jurassic mile|harry potter|trick eye|madame tussauds|live turtle (&|and) tortoise museum|world of birdnest|english football museum|singapore coffee museum|cable car museum|vintage camera museum|pet a cat|pokemon cafe|retrocade'), not: r('station|shop|carpark') }, // prettier-ignore
  heathen: { out: true, label: 'Free to look round', name: r('national library building|fort canning park|gillman barracks|marina barrage|merlion park|botanic gardens|haw par villa|hells museum|labrador nature reserve|henderson waves|coney island park|sungei buloh wetland reserve|chek jawa|jurong lake gardens|singapore city gallery'), not: r('gate|station|visitor|heritage') }, // prettier-ignore
  halls: { label: 'Courts & halls', nor: /restaurant|eatery|grocery|food and drink|dessert/, name: r('badminton hall|(sports|tennis) (hall|centre|hub)|ocbc arena|our tampines hub|badminton (court|arena|academy)s?|table tennis|pickle\\w*|singapore badminton|tennis centre|squash|activesg sport\\w*|sport centre|futsal|the cage|kovan sports|kallang tennis'), not: r('driving|shop|swimming|pub|association|retail') }, // prettier-ignore
  runs: { out: true, label: 'Runs & rides', name: r('stadium|park connector|rail corridor|bedok reservoir park|macritchie reservoir park|east coast park|punggol waterway park|marina barrage|jurong lake gardens|lower seletar reservoir park|southern ridges|kallang riverside park|coastal park connector'), not: r('boxing|station|exit|restaurant|cafe|waterfront|mrt|therapeutic|allotment|area|food|area d|raintree|playgrove|water playground|roar|fitness|hotel') }, // prettier-ignore
  gyms: { label: 'Gyms & classes', name: r('crossfit|f45|barry\\w*|hyrox|parkour|calisthenics|gymm?boxx|activesg gym|k-?pop dance|o school|recognize|pole (studio|dance)|aerial\\w*'), not: r('supplies|ballet kids|kids') }, // prettier-ignore
  playgrounds: { out: true, label: 'Proper playgrounds', name: r('nature playgarden|jacob ballas|como adventure grove|coastal playgrove|adventure playwoods|marine cove|forest ramble|tiong bahru park|admiralty park|dragon playground|castle playground|youth olympic park|sembawang park') }, // prettier-ignore
} satisfies Record<string, Kind>;
export type MoodKind = keyof typeof KINDS;

/** What a feeling looks like: kinds of place, and how much of the feeling each gives, out of 1. */
const MOODS: Record<string, string> = {
  spooky: 'hell:1 escape:.8 nightzoo:.95 occult:.75 shooters:.5 bunkers:.5 oldstation:.5 films:.45',
  adventurous: 'thrills:1 water:1 climb:.95 targets:.95 hikes:.9 islands:.95 waterparks:.9 jump:.85 bikes:.9 skate:.8 dive:.75 escape:.8 shooters:.75 smash:.8 prawning:.6',
  chill: 'tea:1 gardens:1 water_side:1 parks:.95 books:.9 libraries:.9 cafes:.85 picnics:.95 beaches:.95 cats:.9 spa:.8 views:.9 vinyl:.75 still:.7 galleries:.7 calm:.7',
  bored: 'smash:1 thrills:1 escape:1 shooters:1 karaoke:.9 arcade:.95 targets:1 minigolf:1 skate:.95 jump:.95 bowling:.9 pottery:.9 makers:.95 oddities:1 climb:.9 boardgames:.9 water:.9 islands:.85 prawning:.95 cats:.9 waterparks:.9 thrift:.8 animals:.85 pool:.75 rides:.95 fish:.85',
  stressed: 'gardens:1 water_side:1 parks:.95 tea:.95 cats:1 pottery:.95 spa:.95 still:.9 calm:.9 swim:.85 beaches:.95 libraries:.75 makers:.85 fish:.85 hikes:.85 smash:.8 books:.8 picnics:.9',
  angry: 'smash:1 boxing:1 targets:.95 climb:.85 karaoke:.85 jump:.9 thrills:.9 shooters:.75 runs:.7 swim:.7 bowling:.75 skate:.7 water:.75',
  sad: 'cats:1 films:.9 karaoke:.85 animals:.95 fish:.95 funnies:.95 gardens:.85 pottery:.85 dessert:.85 bakeries:.65 arcade:.7 books:.7 tea:.7',
  romantic: 'views:1 gardens:1 water_side:1 pottery:.95 fish:1 dinners:.95 beaches:.9 picnics:.95 lights:1 livemusic:.85 stage:.85 galleries:.8 films:.6 minigolf:.8 cats:.75 museums:.55 photobooth:.8 parks:.6 cafes:.5',
  creative: 'pottery:1 makers:1 galleries:.85 murals:.95 artsupply:.85 museums:.6 photobooth:.55 thrift:.6 markets:.55 livemusic:.5 stage:.55 models:.55',
  nostalgic: 'vinyl:1 antiques:1 oldfood:1 thrift:.9 quarters:.9 oldstation:.75 bowling:.55 heritage:.7',
  oldmoney: 'empire:1 tea:1 grand:1 oldworld:.8 stage:.7 galleries:.6',
  abroad: 'quarters:1 oldworld:1 shrines:.85 faraway:1 dinners:.6 islands:.6',
  fancy: 'dinners:1 stage:1 empire:.95 galleries:.9 tea:.9 lights:.85 views:.85 oldworld:.7',
  chaotic: 'smash:1 karaoke:1 thrills:1 jump:1 targets:.95 funnies:1 shooters:.95 minigolf:.9 arcade:.95 rides:1 skate:.9 prawning:.85 waterparks:.95 escape:.9 photobooth:.8',
  nerdy: 'science:1 boardgames:1 escape:.9 cardshops:.95 models:.95 museums:.9 books:.85 shooters:.8 esports:.75 libraries:.75 bunkers:.7 stars:.65 military:.85',
  outdoorsy: 'hikes:1 parks:1 gardens:.95 islands:1 beaches:.95 water:.9 bikes:.95 farms:.85 water_side:.65 picnics:.9 runs:.7',
  sporty: 'climb:1 halls:.95 swim:.95 skate:.95 boxing:.95 bowling:.85 jump:.9 water:1 runs:.85 gyms:.85 targets:.85 bikes:.95 hikes:.85 pool:.6 minigolf:.6',
  hawkers: 'hawker:1 oldfood:.8',
  hungry: 'hawker:1 feasts:.95 noodles:.95 burgers:.9 supper:.9 oldfood:1 dinners:.8 brunch:.85 dessert:.5 bakeries:.45',
  broke: 'heathen:1 parks:.95 beaches:.95 libraries:.9 murals:.95 hikes:.95 galleries:.8 quarters:.9 shrines:.85 water_side:.95 views:.8 gardens:.9 hawker:.75 islands:.75 playgrounds:.7 landmarks:.75',
  social: 'karaoke:1 escape:1 bowling:1 boardgames:.95 targets:1 arcade:.95 shooters:.95 minigolf:.95 jump:.9 feasts:.85 pool:.9 thrills:.95 waterparks:.95 skate:.9 beaches:.8 smash:.95 photobooth:.85 prawning:.85 rides:.9 pottery:.75 climb:.85',
  cultural: 'quarters:1 heritage:1 shrines:1 oldworld:1 stage:.8 hawker:.6 empire:.75 murals:.6 tea:.75 galleries:.45 antiques:.5 museums:.75',
  family: 'animals:1 fish:1 gardens:1 science:.95 rides:.9 waterparks:.9 parks:.9 museums:.85 playgrounds:.85 views:.9 water_side:.85 farms:.95 beaches:.85 lights:.9 quarters:.8 bowling:.8 minigolf:.85 oddities:.75 dinners:.75 feasts:.8 picnics:.9',
  indian: 'c_indian:1',
  chinese: 'c_chinese:1 tea:.8',
  malay: 'c_malay:1',
  peranakan: 'c_peranakan:1',
  antique: 'antiques:1 thrift:.8 vinyl:.7 oldstation:.6 oldfood:.6',
  colonial: 'empire:1 grand:.95 past:.6',
  politics: 'empire:1 past:.7 oldworld:.5',
  indigenous: 'c_malay:1 firstfolk:1',
  peoples: 'oldworld:1 heritage:.95 quarters:.85 shrines:.8 museums:.6',
  childhood: 'kidhood:1 arcade:.95 playgrounds:.9 cardshops:.6 models:.6 bowling:.85 pool:.6 skate:.75',
  gentle: 'gardens:1 calm:1 libraries:.95 parks:.75 water_side:.9',
  holiday: 'greatdays:1 waterparks:.95 rides:.95 islands:.9 beaches:.9 fish:.95 animals:.95 lights:.75 thrills:.85 skate:.7',
  festive: 'festal:1 lights:.6',
  avant: 'galleries:1 murals:.7 livemusic:.4',
  multi: 'quarters:1 oldworld:1 heritage:.7',
  teamwork: 'escape:1 targets:.95 shooters:.9 climb:.85 bowling:.85 boardgames:.8 minigolf:.75 water:.8',
  reunion: 'feasts:1 hawker:.85 karaoke:.8 bowling:.8 picnics:.8 dinners:.85 boardgames:.6',
  suspense: 'escape:1 hell:.9 shooters:.7 films:.6 bunkers:.65',
  cottage: 'farms:1 gardens:1 pottery:.85 tea:.8 picnics:.8',
  parents: 'gardens:1 tea:.9 dinners:.95 museums:.85 heritage:.85 views:.9 stage:.75 lights:.85 fish:.8',
  gymbro: 'strong:1 boxing:.6 climb:.45',
  loud: 'smash:1 karaoke:1 rides:1 thrills:1 jump:.75 boxing:.7',
  nightrun: 'runs:1 water_side:.8',
  sibling: 'animals:1 waterparks:1 arcade:.95 bowling:.95 jump:.95 fish:.95 rides:.95 minigolf:.9 science:.9 skate:.85 playgrounds:.85 prawning:.8 climb:.8',
  nineties: 'vinyl:1 thrift:1 shopping:.9 cardshops:.8 bowling:.8 arcade:.75 models:.65 skate:.65',
  seasonal: 'festal:1 markets:.9 gardens:.6',
  maximal: 'c_peranakan:1 lights:.95 c_indian:.85 latefun:1 shopping:.8 quarters:.6',
  nap: 'libraries:1 calm:1 gardens:.95 parks:.8 films:.6',
  watchers: 'cafes:1 quarters:1 hawker:.9 empire:.8 shopping:.85 lights:.75',
  learner: 'science:1 museums:1 stars:.75 heritage:.75 makers:.55 libraries:.55',
  scholar: 'libraries:1 museums:.85 science:.9 books:.8',
  snaps: 'photogenic:1 murals:.95 lights:.85 empire:.75 gardens:.8 galleries:.6',
  green: 'eco:1 kranji:.8 reuse:.45',
  scented: 'gardens:1 bakeries:1 tea:.95 cafes:.85 farms:.6',
  reader: 'libraries:1 books:1 cafes:.85 tea:.85 gardens:.7',
  noir: 'jazz:1 livemusic:.7 films:.6 oldstation:.85 books:.75 antiques:.7 lights:.75 escape:.65 empire:.6 vinyl:.6',
  giddy: 'thrills:1 rides:1 waterparks:.95 jump:.95 arcade:.9 minigolf:.9 karaoke:.9 skate:.9 funnies:.9 photobooth:.85 cats:.85 dessert:.65',
  ambitious: 'climb:1 water:.9 hikes:.9 makers:.9 targets:.85 libraries:.75 science:.75',
  lepak: 'cafes:1 water_side:1 parks:.95 beaches:.95 hawker:.9 boardgames:.85 libraries:.8 tea:.8 arcade:.75 shopping:.7 burgers:.65',
  strolling: 'water_side:1 parks:1 runs:.9 gardens:.85 hikes:.6',
  thrill: 'thrills:1 rides:1 water:.95 climb:.95 targets:.9 jump:.9 dive:.6 smash:.7',
  mischief: 'smash:1 shooters:1 targets:1 escape:.9 karaoke:.8 photobooth:.85 minigolf:.85 funnies:.85 jump:.8 arcade:.7',
  unreal: 'shooters:1 escape:1 greatdays:.9 films:.9 lights:.85 fish:.8 science:.6',
  bucket: 'greatdays:1 landmarks:.95 views:.95 islands:.8 lights:.95 thrills:.8 quarters:.8',
  city: 'landmarks:1 views:1 quarters:1 lights:.95 empire:.9 shopping:.6 museums:.6',
  glam: 'lights:1 grand:1 views:1 empire:.95 stage:.95 dinners:.45 galleries:.6',
  selfcare: 'spa:1 gardens:.95 tea:.9 calm:.85 still:.7 cafes:.6 books:.6',
  stadium: 'stadiums:1 stage:.4',
  country: 'farms:1 kranji:1 islands:.7',
  calmfree: 'calm:1 wildwoods:.95 gardens:.8 kranji:.9',
  killtime: 'films:1 arcade:1 bowling:.95 shopping:.9 libraries:.85 cafes:.85 karaoke:.85 parks:.7 books:.8',
  visitors: 'greatdays:1 landmarks:1 quarters:1 views:.9 lights:.95 hawker:.45 oldworld:.7',
  elders: 'gardens:1 heritage:1 quarters:.8 fish:.85 feasts:.5 hawker:.6 museums:.85 lights:.6',
  inspire: 'galleries:1 museums:.95 books:.85 libraries:.85 views:.9 murals:.8 photogenic:.85',
  payday: 'dinners:1 shopping:.95 spa:.85 clothes:.75 feasts:.8 films:.6 thrills:.7',
  freegrand: 'empire:1 grand:1 views:.95 galleries:.85',
  ancient: 'hell:1 myth:1 quarters:.4',
  war: 'bunkers:1 wartime:1 military:.95 past:.6 graves:.6',
  scientific: 'science:1 stars:.8 libraries:.65 military:.6',
  fashion: 'style:1 clothes:.8 thrift:.8',
  fireworks: 'lights:1 views:.65',
  woods: 'wildwoods:1 hikes:.95 gardens:.6 parks:.6 islands:.8',
  odd: 'oddities:1 hell:1 smash:.85 occult:.85 antiques:.85 oldstation:.85 thrift:.8 cats:.8 vinyl:.75 prawning:.75 minigolf:.8 makers:.75 heathen:.5 murals:.65 models:.65 bunkers:.75',
  ironic: 'kitsch:.85 minigolf:.95 smash:.95 photobooth:1 funnies:1 karaoke:.8 cats:.7',
  surreal: 'hell:1 shooters:.95 lights:1 murals:.8 smash:.5',
  uplift: 'gardens:1 animals:1 cats:.95 fish:.95 views:.95 funnies:.85 picnics:.85 beaches:.85 livemusic:.7',
  allnight: 'supper:1 latefun:.95 karaoke:.6 lights:.4',
  forgotten: 'oldstation:1 ruins:1 bunkers:.6',
  darkpast: 'warstory:1 bunkers:.95 hell:.9 oldstation:.6',
  rainy: 'museums:1 films:.95 bowling:.95 arcade:.95 escape:.95 boardgames:1 karaoke:.95 climb:.9 pottery:.95 fish:1 makers:.95 books:.9 libraries:.9 cafes:.75 shooters:.95 galleries:.85 cats:.95 science:.95 dessert:.7 tea:.8 minigolf:.85 pool:.75 skate:.7',
  night: 'nightzoo:1 supper:1 karaoke:.95 lights:1 films:.85 livemusic:1 views:.85 latefun:.95 pool:.85 arcade:.7 dessert:.7 stars:.7 funnies:.9 water_side:.55 stage:.75 beaches:.55 feasts:.6',
}; // prettier-ignore

/** An activity, when it stands for a feeling and was not asked for by name: only its best places. */
const OF_ACTIVITY: Record<string, string> = {
  heritage: 'quarters heritage', worship: 'shrines', exploring: 'oddities quarters markets oldstation', museums: 'museums heritage', war_history: 'bunkers wartime', chinatown: 'shrines quarters', little_india: 'quarters shrines', kampong_gelam: 'quarters shrines', katong: 'quarters', civic: 'landmarks museums', architecture: 'landmarks quarters', galleries: 'galleries', murals: 'murals',
  pottery: 'pottery', crafts: 'makers', art: 'makers artsupply', photography: 'views murals lights photobooth', theatre: 'stage', comedy: 'funnies', live_music: 'livemusic', vinyl: 'vinyl', shopping: 'shopping thrift', thrifting: 'thrift antiques', collecting: 'models antiques cardshops', models: 'models', anime: 'models cardshops', trading_cards: 'cardshops',
  thrills: 'thrills rides', theme_parks: 'rides waterparks', climbing: 'climb', trampolines: 'jump', racing: 'thrills', poetry: 'books livemusic', book_clubs: 'books libraries', languages: 'libraries books', talks: 'libraries museums', play_music: 'livemusic', zines: 'books murals', yarn: 'makers', food_festivals: 'markets hawker', geocaching: 'hikes', festivals: 'markets lights', cooking: 'makers', meet_people: 'boardgames karaoke', careers: 'libraries', beauty: 'spa', watch_sport: 'halls runs', targets: 'targets', laser_tag: 'targets', watersports: 'water', swimming: 'swim', islands: 'islands', beach: 'beaches', boats: 'water_side water', hiking: 'hikes', walks: 'parks water_side', gardens: 'gardens', picnic: 'picnics', farms: 'farms', wildlife: 'animals hikes', aquarium: 'fish', kids: 'animals playgrounds science', cycling: 'bikes runs', running: 'runs', skating: 'skate', camping: 'hikes beaches', fishing: 'prawning',
  sunset: 'views water_side beaches', stargazing: 'stars', transit: 'views', kites: 'parks', escape_rooms: 'escape', board_games: 'boardgames', chess: 'boardgames', dnd: 'boardgames', games: 'arcade boardgames minigolf', video_games: 'esports arcade', arcades: 'arcade', vr: 'shooters', bowling: 'bowling', karaoke: 'karaoke', mini_golf: 'minigolf', pool_tables: 'pool', movies: 'films',
  science: 'science', reading: 'books libraries', studying: 'libraries cafes', quiet: 'calm gardens libraries water_side', tea: 'tea', cafes: 'cafes', coffee: 'cafes', cat_cafes: 'cats', dogs: 'cats animals', desserts: 'dessert', bakeries: 'bakeries', hawker: 'hawker', eating_out: 'dinners feasts noodles', brunch: 'brunch', supper: 'supper latefun', markets: 'markets', wellness: 'spa', meditation: 'still calm', yoga: 'still calm', boxing: 'boxing', gym: 'gyms', strength: 'gyms', volunteering: '', dance: 'gyms', badminton: 'halls', tennis: 'halls', table_tennis: 'halls', pickleball: 'halls', tai_chi: 'parks',
}; // prettier-ignore

/** Costs nothing by its nature, so it counts when money is short though nobody recorded a price. */
export const FREE_KINDS: ReadonlySet<MoodKind> = new Set(['heathen', 'parks', 'beaches', 'libraries', 'murals', 'hikes', 'oldstation', 'water_side', 'gardens', 'shrines', 'quarters', 'graves', 'landmarks', 'playgrounds', 'runs', 'picnics', 'calm', 'hawker', 'wildwoods']); // prettier-ignore

export const hasMood = (activity: string): boolean => activity in OF_ACTIVITY;

export type Mood = ReadonlyMap<MoodKind, number>;
const parse = (s: string): [MoodKind, number][] => s.split(' ').map((x) => { const [k, n] = x.split(':'); return [k as MoodKind, Number(n ?? 1)]; }); // prettier-ignore

/** Every kind a feeling uses exists, and nothing is written that no feeling uses. For the tests. */
export const MOOD_KEYS = Object.keys(MOODS);
export const kindsOfMood = (key: string): [MoodKind, number][] => parse(MOODS[key]!);
export const MOOD_KINDS = Object.keys(KINDS) as MoodKind[];
export const activityKinds = (): string[] =>
  Object.values(OF_ACTIVITY).flatMap((s) => s.split(' ').filter(Boolean));

/**
 * The kinds of place to show: from the feelings themselves when we know them, else from what the
 * feeling was turned into. Null when there is nothing to go on. Of the activities, the first ones
 * count for more, and one that has no list here is left for its own rules.
 */
export function moodOf(feelings: readonly string[], activities: readonly string[]): Mood | null {
  const known = feelings.filter((f) => f in MOODS);
  const out = new Map<MoodKind, number>();
  const put = (k: MoodKind, n: number) => out.set(k, Math.max(out.get(k) ?? 0, n));
  if (known.length) {
    // Short of money is about the price, and rain is about the roof: neither is a reason by itself.
    const moods = known.length > 1 ? known.filter((f) => f !== 'broke') : known;
    const lists = moods.map((f) => new Map(parse(MOODS[f]!)));
    const roof = moods.length > 1 && moods.includes('rainy') ? new Map(parse(MOODS['rainy']!)) : null; // prettier-ignore
    for (const l of lists)
      for (const [k, n] of l)
        if (!roof || roof.has(k)) put(k, lists.every((x) => x.has(k)) ? n : n * 0.8);
  } else
    activities.forEach((a, i) =>
      (OF_ACTIVITY[a]?.split(' ').filter(Boolean) ?? []).forEach((k, at) =>
        put(k as MoodKind, Math.max(0.5, 1 - i * 0.05 - at * 0.08)),
      ),
    );
  return out.size ? out : null;
}

const SHOP = /restaurant|store|shop|cafe|eatery|food|bakery|bar |gym|fitness|hotel|service|salon|studio|kiosk|market|beverage|caterer|rental/; // prettier-ignore
/** "McDonald's Bedok Reservoir Park" and "Small Batch @ Botanic Gardens" are not the park. */
const itself = (n: string) => n.split(/ @ | at |, | - | \(/)[0]!;
const is = (d: Kind, n: string, k: string) => {
  const own = d.out || d.head ? itself(n) : n;
  return (
    !!(d.name?.test(own) || d.kinds?.test(k)) &&
    !d.not?.test(n) &&
    !d.nor?.test(k) &&
    !(d.out && SHOP.test(k))
  );
};
const typesOf = (kinds: readonly string[]) => kinds.join(' ').replace(/_/g, ' ');
/** Every kind a place proves it is. */
export const moodKinds = (name: string, kinds: readonly string[] = []): MoodKind[] => {
  const n = nicheText(name);
  return JUNK.test(n) ? [] : MOOD_KINDS.filter((x) => is(KINDS[x], n, typesOf(kinds)));
};

const ORDER = new WeakMap<Mood, [MoodKind, number][]>();
/** How much of the feeling a place gives, 0 to 1, and as what. */
export function moodFit(
  mood: Mood,
  name: string,
  kinds: readonly string[] = [],
): { fit: number; kind: MoodKind; label: string } | null {
  // The best first, so the first it proves is the answer: this runs over every place we hold.
  const order = ORDER.get(mood) ?? [...mood].sort((a, b) => b[1] - a[1]);
  ORDER.set(mood, order);
  const n = nicheText(name);
  const k = typesOf(kinds);
  const hit = order.find(([x]) => is(KINDS[x], n, k));
  return hit && !JUNK.test(n) ? { fit: hit[1], kind: hit[0], label: KINDS[hit[0]].label } : null;
}
/**
 * The activities whose real places these lists know best. Asked for by name, the ones proven here come
 * first; anything our open data merely files under it waits behind them.
 */
const PROVEN: Readonly<Record<string, readonly MoodKind[]>> = {
  karaoke: ['karaoke'], bowling: ['bowling'], arcades: ['arcade'], escape_rooms: ['escape'], museums: ['museums', 'heritage', 'science', 'wartime', 'bunkers', 'hell'], galleries: ['galleries'], theatre: ['stage'], running: ['runs', 'hikes', 'parks'], live_music: ['livemusic'], movies: ['films'], beach: ['beaches', 'islands'], swimming: ['swim', 'waterparks'], climbing: ['climb'], boxing: ['boxing'], watersports: ['water'], vinyl: ['vinyl'], pool_tables: ['pool'], board_games: ['boardgames'], pottery: ['pottery'], worship: ['shrines'], hiking: ['hikes', 'wildwoods'], gardens: ['gardens'], vr: ['shooters'], murals: ['murals'], thrifting: ['thrift', 'antiques'],
}; // prettier-ignore
export const provenAs = (activity: string, name: string, kinds: readonly string[] = []): boolean | null =>
  activity in PROVEN ? moodKinds(name, kinds).some((k) => PROVEN[activity]!.includes(k)) : null; // prettier-ignore

/** Kinds where two on the same spot are one place under two names. */
const ONE_SPOT = new Set<MoodKind>(['hell', 'wartime', 'graves', 'bunkers', 'museums', 'heritage', 'gardens', 'parks', 'water_side', 'views', 'hikes', 'islands', 'science', 'landmarks', 'quarters', 'oldstation', 'lights', 'fish', 'wildwoods', 'beaches', 'picnics', 'heathen', 'stars', 'shrines', 'oddities', 'swim', 'libraries', 'hawker', 'rides', 'nightzoo', 'galleries', 'festal', 'eco', 'ruins', 'firstfolk', 'kitsch', 'kidhood', 'warstory']); // prettier-ignore
export const oneSpot = (kind: string): boolean => ONE_SPOT.has(kind as MoodKind);
/** The feeling in what was read, or null when it was not one. */
export const moodIn = (r: {
  how: string;
  feels?: readonly string[];
  activities: readonly string[];
}): Mood | null =>
  r.how === 'feeling' || r.how === 'ai' ? moodOf(r.feels ?? [], r.activities) : null;
