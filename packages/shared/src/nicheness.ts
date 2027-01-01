/**
 * nicheness: is this somewhere most people here have not been, and would want to go (ADR-109)? Explore
 * browses only such places. Two questions, and a place has to do well at both:
 *   unusual    how few people would already know it: never a landmark, a chain, or one of the forty
 *              stadiums; most for a kind of place there are only a handful of;
 *   worth it   a reason to go and proof it is real: a line somebody checked, its own photo, a sure
 *              listing, hearts. So an odd unit in an industrial block does not get in for being odd.
 * The score is their geometric mean: full marks for one cannot make up for nothing on the other.
 */
import { haversineMetres } from './geo.ts';
import { outletCount } from './chains.ts';
import { plainness } from './generic.ts';
import { brandKey, type DiscoverContext, type Judged } from './discover.ts';

/** Everybody has been, or has at least driven past. */
const KNOWN =
  /\b(jewel changi|gardens by the bay|flower dome|cloud forest|floral fantasy|supertree|ocbc skyway|marina (bay|barrage|square|reservoir)|merlion|singapore (zoo|flyer|river|sports hub|botanic|oceanarium|discovery centre|science)|science centre|night safari|river wonders|bird paradise|rainforest wild|universal studios|adventure cove|wild wild wet|sentosa|siloso|palawan beach|tanjong beach|skyline luge|madame tussauds|wings of time|national (museum|gallery|stadium|library|orchid)|artscience|asian civilisations|peranakan museum|esplanade|east coast park|west coast park|pasir ris park|bishan.ang mo kio|fort canning|macritchie|bukit timah (nature|hill)|botanic gardens|hortpark|labrador|jurong lake|punggol waterway|bedok reservoir|changi (beach|airport|museum)|pulau ubin|haji lane|arab street|chinatown|little india|kampong gelam|clarke quay|boat quay|robertson quay|haw par villa|sultan mosque|masjid sultan|buddha tooth|thian hock keng|sri mariamman|chijmes|capitol|victoria theatre|raffles hotel|fullerton|helix bridge|henderson waves|southern ridges|lau pa sat|maxwell|old airport road|newton food|tiong bahru market|gluttons bay|mustafa|orchard|bugis|vivocity|funan|suntec|civic district|istana|padang|kallang|cathay|golden village|shaw)\b/i; // prettier-ignore
/** Lovely, real and mostly empty: chosen by hand from our own places, for looking at and photographing. */
export const QUIET_BEAUTY =
  /^(berlayer creek|bukit chermin boardwalk|changi murals|changi point promenade|chek jawa|coney island park|gillman barracks|hampstead wetlands park|hindhede nature park|japanese cemetery park|johore battery|kranji marshes|kusu island|lower peirce reservoir park|lower seletar reservoir park|upper seletar reservoir park|upper peirce reservoir park|maghain aboth synagogue|hong san see temple|sembawang hot spring park|singapore botanic gardens learning forest|sungei buloh wetland reserve|windsor nature park|bukit timah railway station|joo chiat\/katong|fuk tak chi museum|kandis garden|dairy farm nature park|koon seng road.*|house of tan teng niah|sengkang floating wetland|kampong lorong buangkok|alkaff bridge|st john.s island|sisters. islands|lazarus island)$/i; // prettier-ignore
/** A kind there is one of in every town. */
const ORDINARY =
  /\b(stadium|swimming complex|sports? (centre|hall|complex)|community (club|centre)|food (centre|court|village)|market and food|hawker|makan place|shopping (centre|mall)|mall|plaza|playground|fitness corner|allotment|town (park|garden)|library|park connector|clubhouse|tennis|badminton|basketball|gym|fitness|clinic|hospital|school|polytechnic|university|hdb|block \d|blk)\b|\bpark$/i; // prettier-ignore
const CHAINS =
  /\b(anytime fitness|activesg|timezone|cow ?(play|boy)|kiztopia|superpark|manekineko|ten dollar club|teo heng|party world|k\.? ?star|starbucks|mcdonald|kfc|toast box|ya kun|popular|kinokuniya|times bookstore|miniso|daiso|don don donki|uniqlo|f45|pure fitness|fitness first|virgin active|gymm?boxx|true fitness|escape hunt|lifebrandz|cosplay|abc cooking)\b/i; // prettier-ignore
/** The ones on every poster, and every year. */
const BIG_EVENT =
  /\b(grand prix|horror nights|chingay|christmas (wonderland|light)|countdown|national day parade|ndp|i light|river hongbao|zoukout|spooktacular|great singapore sale|disney|marathon|women.?s run|light.?up|great street|lantern festival|food festival|night festival)\b/i; // prettier-ignore
/** Somebody's office or class, not somewhere to go. */
const NOT_A_PLACE =
  /\b(pte|ltd|llp|enterprises?|trading|suppl(y|ies|iers?)|services?|solutions|consult\w*|agency|logistics|holdings|international school|tuition|enrichment|childcare|preschool|training (centre|provider)|association|society|department|office|warehouse|wholesale|rental|repair)\b/i; // prettier-ignore

/** How few there are, and how surprised a friend would be, out of 100. Left out: ordinary. */
const KIND: Readonly<Record<string, number>> = {
  oddmuseum: 95, stars: 95, vinyl: 90, filmcam: 90, indiebooks: 90, comedy: 85, animalcafe: 85,
  pottery: 82, maker: 80, stage: 80, vintage: 80, bathhouse: 80, rarefood: 80, horse: 78, market: 78,
  tabletop: 76, minigolf: 75, gallery: 74, targets: 74, teahouse: 74, artjam: 70, racing: 70,
  lasertag: 66, vr: 66, water: 66, roaster: 64, cookclass: 62, escape: 62, collect: 60, skate: 58,
  climbing: 55, bounce: 50,
}; // prettier-ignore
const OURS: Readonly<Record<string, number>> = {
  historic: 72, landmark: 66, worship: 60, museum: 74, workshop: 82, climbing: 55, arcade: 55,
  escape_room: 62, vr: 66, attraction: 60, community_space: 74, garden: 58, cafe: 62, nature: 62,
}; // prettier-ignore

export type Nicheness = { unusual: number; worth: number; total: number };
/** At least this to be browsed. */
export const NICHE_ENOUGH = 58;

/** `outlets`: how many places share its name. */
export function nichenessOf(
  j: Judged,
  ctx: Pick<DiscoverContext, 'hearts' | 'popular'>,
  outlets = 1,
): Nicheness {
  // prettier-ignore
  const c = j.card;
  const none = { unusual: 0, worth: 0, total: 0 };
  const checked = !!(c.facts?.why && c.facts.whySource);
  const quiet = !c.openData && QUIET_BEAUTY.test(c.name);
  const gem = !!c.facts?.hiddenGem || quiet;
  // Something on for a few days is new to everybody.
  if (c.kind === 'event') {
    if (!gem && BIG_EVENT.test(c.name)) return none;
    // No date and no usual time: nobody can go to it yet.
    if (!c.startsOn && !c.whenText) return none;
    const unusual = gem ? 92 : checked ? 84 : 68;
    const worth = Math.min(100, 50 + (checked ? 25 : 0) + (c.photo === 2 ? 15 : 0) + (c.startsOn ? 10 : 0)); // prettier-ignore
    return { unusual, worth, total: Math.sqrt(unusual * worth) };
  }
  if (CHAINS.test(c.name) || (c.openData && (c.unsure || !c.sure || NOT_A_PLACE.test(c.name) || !/[a-z]{3}/i.test(c.name)))) return none; // prettier-ignore
  // Generic is never a find, however good its picture (ADR-114).
  if (!quiet && plainness(c.name, c.kinds ?? (c.placeKind ? [c.placeKind] : null)) === 2)
    return none;
  // "Hell's Museum at Haw Par Villa" is in somewhere famous and still a find: a gem is said by hand.
  if (!gem && (KNOWN.test(c.name) || (!checked && !c.niche && ORDINARY.test(c.name)))) return none;
  if (c.openData && ORDINARY.test(c.name) && !/museum|cafe|books|records/i.test(c.name))
    return none;
  const kind = c.niche ? (KIND[c.niche.key] ?? 0) : (OURS[c.placeKind ?? ''] ?? (checked ? 60 : 0));
  const unusual = Math.max(0, (gem ? Math.max(kind, 92) : checked ? Math.max(kind, 70) : kind) - (outlets > 1 ? 12 * Math.log2(outlets) : 0)); // prettier-ignore
  const hearts = ctx.hearts.get(c.key) ?? 0;
  const worth = Math.min(
    100,
    25 +
      (checked ? 35 : 0) +
      (gem ? 10 : 0) +
      (c.photo === 2 ? 25 : 0) +
      (c.niche ? c.niche.cool * 7 : 0) +
      (c.openData ? 5 : 15) +
      Math.min(15, hearts * 5) +
      (ctx.popular.has(c.key) ? 10 : 0),
  );
  return { unusual, worth, total: Math.sqrt(unusual * worth) };
}

const word = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && w !== 'singapore'); // prettier-ignore

/** The best of a themed row: highest first, and never more than three of one kind. */
export function bestOf<J extends Judged>(
  js: readonly J[],
  score: ReadonlyMap<string, number>,
  most: number,
): J[] {
  // prettier-ignore
  const n = new Map<string, number>();
  const kind = (j: J) => j.card.niche?.key ?? j.card.placeKind ?? 'event';
  const ranked = [...js].sort((a, b) => score.get(b.card.key)! + b.card.photo * 4 - score.get(a.card.key)! - a.card.photo * 4); // prettier-ignore
  const some = ranked.filter((j) => {
    const k = (n.get(kind(j)) ?? 0) + 1;
    n.set(kind(j), k);
    return k <= (kind(j) === 'event' ? 4 : 3);
  });
  return [...some, ...ranked.filter((j) => !some.includes(j))].slice(0, most);
}

/** Only what is worth finding, each with its score. The order given is kept. */
export function nicheOnes<J extends Judged>(
  all: readonly J[],
  ctx: Pick<DiscoverContext, 'hearts' | 'popular'>,
): { all: J[]; score: ReadonlyMap<string, number> } {
  const outlets = new Map<string, number>();
  for (const { card: c } of all)
    if (c.kind === 'place') outlets.set(brandKey(c.name), (outlets.get(brandKey(c.name)) ?? 0) + 1);
  const score = new Map(all.map((j) => [j.card.key, nichenessOf(j, ctx, Math.max(outlets.get(brandKey(j.card.name)) ?? 1, j.card.kind === 'place' ? outletCount(j.card.name) : 1)).total])); // prettier-ignore
  // "Laser Quest" and "HomeTeamNS Laser Quest" are one door: the better of the two.
  const kept: J[] = [];
  const good = all.filter((j) => score.get(j.card.key)! >= NICHE_ENOUGH);
  for (const j of [...good].sort((a, b) => score.get(b.card.key)! - score.get(a.card.key)!)) {
    const c = j.card;
    const twin = c.niche && c.lat != null && c.lng != null && kept.some((k) => k.card.niche?.key === c.niche!.key && k.card.lat != null && haversineMetres({ lat: k.card.lat, lng: k.card.lng! }, { lat: c.lat!, lng: c.lng! }) < 1000 && word(k.card.name).some((w) => word(c.name).includes(w))); // prettier-ignore
    if (!twin) kept.push(j);
  }
  const in_ = new Set(kept);
  return { all: good.filter((j) => in_.has(j)), score };
}
