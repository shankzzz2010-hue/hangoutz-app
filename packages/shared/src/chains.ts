/**
 * chains: one business with several branches is one card (ADR-111). Which names are branches of the
 * same business, which of them is closest, and where the business goes in a list: after the places
 * there is only one of. `chains.json` says how many branches each has; `scripts/build-chains.mts`
 * writes it with the same rules, so a name means the same there and here.
 */
import COUNTS from './chains.json' with { type: 'json' };
import { plainLast, plainness, type Plainness } from './generic.ts';
import { haversineMetres } from './geo.ts';
import { MRT_STATIONS } from './mrtStations.ts';

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/ß/g, 'ss');
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g;

/**
 * GV is Golden Village, and Shaw on its own is Shaw Theatres, whoever wrote it down. Not the kiosk, the
 * church or Shaw's office buildings.
 */
export const properName = (name: string): string =>
  name
    .replace(/^gv\b(?! ?gold ?bites)(?=[^\u3040-\uffff]*$)/i, 'Golden Village')
    .replace(
      /^(?:cinema ?\d* )?shaw (?:theat(?:re|er)s?|cine(?:ma|plex)(?:es|s)?)\b/i,
      'Shaw Theatres',
    );
/** The same for what somebody types. */
export const properWords = (said: string): string =>
  said
    .replace(/\bgv\b/gi, 'golden village')
    .replace(
      /\bshaw\b(?! (?:house|plaza|cent|tower|foundation|leisure|library))(?: (?:theat(?:re|er)s?|cine(?:ma|plex)(?:es|s)?|movies?))?/gi,
      'shaw theatres',
    );

/** Two ways of writing one business, left to right. */
const SAME: Record<string, string> = Object.fromEntries(
  `ntucfairprice fairprice|fairpricefinest fairprice|fairpricextra fairprice|ntucfairpricefinest fairprice|ntucfairpricextra fairprice|fairpriceshop fairprice|goldenvillagegoldclass goldenvillage|lihotea liho|koithe koi|koicafe koi|koitheexpress koi|mcdonald mcdonalds|mcdonaldsandmccafe mcdonalds|luckin luckincoffee|popular popularbookstore|7eleven seveneleven|dintaifungrestaurant dintaifung|boostjuicebar boostjuice|boostjuicebars boostjuice|giantsupermarket giant|giantexpress giant|giantsuper giant|gianthypermarket giant|shengsiong shengsiongsupermarket|yakunfamilycafe yakunkayatoast|yakun yakunkayatoast|pepperlunchexpress pepperlunch|killiney killineykopitiam|hans hanscafe|toriqjapaneseyakitori toriq|saizeriyaristoranteecaffe saizeriya|tiffanyandco tiffanyandcompany|tcctheconnoisseurconcerto connoisseurconcerto|tcc connoisseurconcerto|fitnessfirstplatinum fitnessfirst|pizzahutdelivery pizzahut|ninefreshdessertstaiwan ninefresh|goldheartjewelry goldheart|cravetheoriginaladamrdnasilemakbyselerarasa cravenasilemak|coffeeclub ocoffeeclub|huggscoffee huggs|changchengmeewahcoffeeshop changchengmeewah|tenderbestmakciktuckshop tenderbest|cedelebakerycafe cedele|kookeeyongtowfoomee kookee|adidasoutlet adidas|pumaoutlet puma|canadian2for1pizza canadianpizza|fuleegroup fuleeseafood|teohengktv teohengktvstudio`
    .split('|')
    .map((p) => p.split(' ') as [string, string]),
);
/** Plain words many unrelated places share, kinds of public facility, and single big places. */
const PLAIN = new Set(
  `eat gym playground coffeeshop foodcourt foodcentre tenniscourt tenniscourts basketballcourt basketballcourts fitnesscorner fitnesscenter fitnesscentre fitnessroom swimmingpool pool carpark canteen staffcanteen cafe restaurant bakery minimart supermarket hawkercentre market wetmarket uobatm dbsatm ocbcatm posbatm atm library auditorium park garden communitygarden multipurposehall badmintoncourt badmintoncourts futsalcourt squashcourt field functionroom lounge lobbylounge lobby bar pub spa studio massage salon indianfood malayfood chinesefood seafood western westernfood vegetarian vegetarianfood healthyvegetarian drinks drinkstall chickenrice hainanesechickenrice hainanesecurryrice noodles ramen sushi pizza pastapizza kopi kopihouse dimsum porridge muslimfood indianmuslimfood thaifood japanesefood koreanfood indonesianfood fruits fruitjuice juicebar dessert desserts museum cinema theatre gallery artgallery home test office shop store singapore pavilion clubhouse cafeteria foodstall foodstalls foodplace economicrice economyrice mixedrice yongtaufoo fishballnoodles wantonmee wantonnoodle carrotcake prawnnoodle duckrice roastedmeat bakkutteh popiah rojak satay nasilemak nasipadang laksa lormee claypotrice skatepark streetsoccercourt hardcourt dancestudio viewingdeck lookout campsite beach bbqpit track stadium sportshall sportscentre pickleballcourt pickleballcourts hawker tuckshop halalfood buffet coffee coffeehouse tea bubbletea icecream snacks florist pharmacy clinic rooftop skygarden roofgarden pier jetty hall feast love hope fish sides silk value word nest arena toast deli makan boutique showroom one kids koreanbbq indoorsportshall kallangwatersportscentre uob ocbc dbs posb metro2 gourmet`.split(/\s+/), // prettier-ignore
);
const NEVER =
  /park connector|rail corridor|allotment garden|nature playgarden|therapeutic garden|playground|fitness corner|(?:tennis|basketball) court|community garden|swimming (?:pool|complex)|nature reserve|\batm\b|family centre|auditorium|\bchurch\b|\btemple\b|\bmosque\b|\bmasjid\b|\bentrance\b|car ?park|\bzoo\b|universal studios|river wonders|night safari|lake gardens|east coast (?:park|beach)|gardens by the bay|marina bay sands|resorts world|^sentosa|botanic gardens|national (?:stadium|gallery|museum)|sports hub|macritchie|^(?:nus|ntu|smu)\b|changi airport|fort canning|haw par villa|community (?:club|centre)|public library|hawker centre|food centre|block \d|^blk\b/i;

/** Malls and buildings people write straight after a name: "CHAGEE Raffles City Shopping Centre". */
const MALLS =
  '100am|313 somerset|313@somerset|aeon|alexandra retail|amk hub|ang mo kio hub|anchorpoint|aperia|bedok mall|bedok point|bugis junction|bugis plus|bugis street|buangkok square|bukit panjang plaza|bukit timah plaza|canberra plaza|causeway point|centrepoint|changi airport|changi city point|chinatown point|city square|clementi mall|compass one|cineleisure|djitsun|downtown east|duo galleria|east village|eastpoint|far east plaza|forum|fusionopolis|funan|great world|greenwich|guoco tower|harbourfront|heartland|heartbeat|hillion|hillv2|hougang 1|hougang mall|imm|ion orchard|ion|isetan|jcube|jem|jewel|junction 8|junction 10|jurong point|kallang wave|kinex|leisure park|leisurepark|liang court|limbang|lot 1|marina bay link|marina bay sands|marina one|marina square|millenia walk|mustafa|nex|ngee ann city|northpoint|novena square|oasis terraces|ocbc|one fullerton|one holland village|one raffles|orchard central|orchard gateway|our tampines hub|palais renaissance|paragon|parkway parade|paya lebar quarter|plq|plaza singapura|poiz|punggol plaza|raffles city|rail mall|rivervale mall|rivervale plaza|robinson|rochester|seletar mall|sembawang shopping|serangoon gardens|shaw house|shaw|siglap|sengkang grand|singpost|square 2|star vista|sun plaza|suntec|takashimaya|taka|tampines 1|tampines mall|tanglin mall|tangs|tekka|terminal 1|terminal 2|terminal 3|terminal 4|t1|t2|t3|t4|thomson plaza|tiong bahru plaza|toa payoh hub|hdb hub|triple one|united square|valley point|velocity|vivo|vivocity|waterway point|west coast plaza|west mall|westgate|westway|wheelock|white sands|wisma atria|wisma|woodleigh|yew tee point|yew tee square|zhongshan|clarke quay central|changi business park|one north|science park|mapletree|mbfc|cbd|nus|ntu|smu|sentosa|holland v|holland village|east coast|amoy street|amoy|telok ayer|tanjong katong|joo chiat|katong|jalan besar|kampong glam|haji lane|arab street|duxton|keong saik|club street|robertson quay|boat quay|river valley|upper thomson|sixth avenue|siglap|frankel|balestier|geylang|tras street|ann siang|bukit merah|bukit timah|jurong|marine parade|sengkang|punggol';
const phrase = (names: string[]) =>
  [...new Set(names.map((n) => plain(n).replace(/[^\p{L}\p{N} ]+/gu, '').replace(/ +/g, ' ').trim()))].filter((n) => n.length > 1).sort((a, b) => b.length - a.length).join('|'); // prettier-ignore
const LINK = 'mall|shopping|centre|center|city|plaza|hub|mrt|station|central|sg|hq|point|square'; // prettier-ignore
const SPOTS = phrase([...MALLS.split('|'), ...MRT_STATIONS.map((m) => m.name)]);
const TAIL = new RegExp(`^(?:(?:${LINK}) )*(?:${SPOTS})(?: (?:${SPOTS}|${LINK}))*$`, 'u');

/** "Jollibee (Waterway Point)", "GOPIZZA - Suntec City", "The Alley Funan": the part before the branch. */
const before = (name: string) => {
  const own =
    name
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .split(/\s[-–—|:]+\s|\s*[@|(]\s*|,|\s+at\s+|\s+by the\s/i)
      .find((s) => s.trim())
      ?.trim() ?? name;
  const words = own.split(/\s+/);
  const said = words.map((w) => plain(w).replace(/[^\p{L}\p{N}]+/gu, ''));
  for (let i = 1; i < words.length; i++) {
    const base = said.slice(0, i).join('').replace(/^the/, '');
    if (base.length < 3 || PLAIN.has(base)) continue;
    if (TAIL.test(said.slice(i).filter(Boolean).join(' '))) return words.slice(0, i).join(' ');
  }
  return own;
};

/** What two branches of one business have in common. Empty when the name says nothing. */
export function chainKey(written: string): string {
  const name = properName(written);
  if (NEVER.test(name)) return '';
  // The name of a mall or a neighbourhood is no business.
  if (
    TAIL.test(
      plain(name)
        .replace(/[^\p{L}\p{N} ]+/gu, '')
        .replace(/ +/g, ' ')
        .trim(),
    )
  )
    return '';
  const words = plain(before(name))
    .replace(/&/g, ' and ')
    .replace(/\b(?:singapore|pte|ltd|outlet|branch)\b/g, ' ')
    .replace(/['’`.·]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '');
  // A name in two scripts is one name.
  const latin = words.replace(CJK, ' ').replace(/\s+/g, ' ').trim();
  const k = (latin.replace(/[^a-z]/g, '').length >= 4 ? latin : words)
    .replace(/(?<=[a-z])singapore$/, '')
    .replace(/ /g, '');
  // "Clementi Mall Starbucks" and "Starbucks Reserve" are Starbucks: names nobody else may use.
  const own = SAME[k] ?? /starbucks|mcdonalds|anytimefitness/.exec(k)?.[0] ?? k;
  return own.length < 2 || PLAIN.has(own) ? '' : own;
}
/** How many branches we hold of the business with this name: 0 when there is only the one. */
export const outletCount = (name: string): number =>
  (COUNTS as unknown as Record<string, [number, string]>)[chainKey(name)]?.[0] ?? 0;
/** With five branches or fewer, each is shown by itself (founder, 2027-01-01). */
export const GROUP_OVER = 5;
/** How many branches one card stands for: 0 when each of them has its own. */
export const branchCount = (name: string): number => {
  const n = outletCount(name);
  return n > GROUP_OVER ? n : 0;
};
/** "Ya Kun Kaya Toast (West Mall)" is called "Ya Kun Kaya Toast". */
export const chainName = (name: string) =>
  (COUNTS as unknown as Record<string, [number, string]>)[chainKey(name)]?.[1] ?? ownName(name);
/** The same, from this name alone. */
export const ownName = (name: string) =>
  before(name).replace(/\s+(?:singapore|pte\.? ltd\.?)$/i, '') || name;
/** What sets one branch apart: "West Mall". Null when its name does not say. */
export function branchPart(name: string): string | null {
  const rest = name.slice(name.indexOf(before(name)) + before(name).length);
  return (
    rest
      .replace(/^[\s\-–—|:@(,]+|^\s*at\s+/gi, '')
      .replace(/[\s)\]]+$/, '')
      .trim() || null
  );
}

type Spot = { name: string; address?: string | null; lat: number; lng: number };
const postal = (a?: string | null) => /\b(\d{6})\b/.exec(a ?? '')?.[1] ?? '';
const unit = (a?: string | null) => {
  const m = /#\s*(\w+)\s*-\s*(\w+)/.exec(a ?? '');
  return m ? `${m[1]}-${m[2]}`.toUpperCase().replace(/^0+/, '') : '';
};
/** One branch written down twice. Two units in one mall are two. */
function sameBranch(a: Spot, b: Spot): boolean {
  const m = haversineMetres(a, b);
  // One town has one cinema of a chain: "GV Yishun" and "Golden Village Yishun", pinned a street apart.
  if (m < 1500 && /^(?:goldenvillage|shawtheatres)$/.test(chainKey(a.name))) {
    const [pa, pb] = [a, b].map((x) =>
      plain(branchPart(properName(x.name)) ?? '').replace(/ mall$/, ''),
    );
    if (pa && pa === pb) return true;
  }
  const [ua, ub] = [unit(a.address), unit(b.address)];
  if (ua && ub && ua !== ub && m < 400) return false;
  return m < 80 || (!!postal(a.address) && postal(a.address) === postal(b.address));
}
/** Every branch once: the first listed of two records of the same one, so pass the surest first. */
export function branchesOf<T extends Spot>(all: readonly T[]): T[] {
  const out: T[] = [];
  for (const p of all) if (!out.some((o) => sameBranch(o, p))) out.push(p);
  return out;
}
/** A business, not one place with two doors. */
export const isSpreadOut = (all: readonly Spot[]) =>
  all.length > 1 && all.some((p) => haversineMetres(all[0]!, p) > 300);

/** Did they type this business's own name ("ya kun")? Then it is what they want, and comes first. */
export function typedChain(said: string, key: string): boolean {
  const k = chainKey(said);
  return !!key && (k === key || (k.length >= 4 && key.startsWith(k)));
}

export type Grouped<T> = {
  item: T;
  key: string | null;
  branches: number;
  /** How generic it is: 2 is never a pick of ours (ADR-114). */
  plain: Plainness;
};
/**
 * One of each business, its closest branch, and everything generic last (founder, 2027-01-01 and 02). Nothing is lost: every branch is a tap away and on the map.
 */
export function oneEach<T>(
  list: readonly T[],
  o: {
    name: (t: T) => string | null;
    /** Metres from them, or from the middle. Null: not known, and the first listed stands for all. */
    metres: (t: T) => number | null;
    /** Where it is, so one branch written down twice is one card. */
    spot?: (t: T) => Spot | null;
    /** What they typed. */
    said?: string;
    /** What sort of place our records say it is. */
    kinds?: (t: T) => readonly string[] | null | undefined;
    /** Only similar to what was asked. */
    like?: (t: T) => boolean;
    /** The list keeps its order: no moving down. For a row that is a choice already. */
    stay?: boolean;
  },
): Grouped<T>[] {
  const best = new Map<string, { item: T; m: number | null }>();
  const keys = list.map((t) => {
    const name = o.name(t);
    const key = name && branchCount(name) > 1 ? chainKey(name) : null;
    if (!key) return null;
    const m = o.metres(t);
    const had = best.get(key);
    if (!had || (m != null && (had.m == null || m < had.m))) best.set(key, { item: t, m });
    return key;
  });
  const [first, rest]: Grouped<T>[][] = [[], []];
  const plain = (t: T) => {
    const name = o.name(t);
    return name ? plainness(name, o.kinds?.(t), o.said) : 0;
  };
  const seen = new Set<string>();
  const few = new Map<string, Spot[]>();
  list.forEach((t, i) => {
    const key = keys[i]!;
    const name = key ? null : o.name(t);
    const at = name && outletCount(name) > 1 ? o.spot?.(t) : null;
    if (at) {
      const k = chainKey(name!);
      const had = few.get(k) ?? [];
      if (had.some((x) => sameBranch(x, at))) return;
      few.set(k, [...had, at]);
    }
    if (!key) return void rest!.push({ item: t, key: null, branches: 1, plain: plain(t) });
    if (seen.has(key)) return;
    seen.add(key);
    const item = best.get(key)!.item;
    const g = { item, key, branches: branchCount(o.name(item)!), plain: 2 as const };
    if (o.said && typedChain(o.said, key)) first!.push(g);
    else rest!.push(g);
  });
  const like = (g: Grouped<T>) => o.like?.(g.item) ?? false;
  const sorted = o.stay ? rest! : plainLast(rest!, (g) => g.plain, { said: o.said ?? '', like });
  return [...first!, ...sorted];
}
