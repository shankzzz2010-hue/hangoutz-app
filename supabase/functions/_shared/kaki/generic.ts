// GENERATED from packages/shared/src/generic.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * generic: is this the sort of place there is one of in every town (founder, 2027-01-02, ADR-114)?
 * "Our picks" is never one of these, and in every list they come last: hawker centres, food courts,
 * fast food, chains, ActiveSG and gym chains, stadiums, town parks, national libraries.
 */
import { outletCount, GROUP_OVER } from './chains.ts';

const KINDS = new Set([
  'hawker', 'food_court', 'fast_food_restaurant', 'cafeteria', 'library', 'park', 'playground',
  'fitness', 'stadium', 'stadium_arena', 'court', 'sport_court', 'pool', 'shopping_mall',
  'superstore', 'department_store', 'allotment', 'therapeutic',
]); // prettier-ignore
const FOOD =
  /\b(hawker|food ?(centre|center|court|village|street|junction|republic|fare|loft|opera|point)|market (and|&) (food|cooked)|(market|cooked food) centre|makan place|kopitiam|koufu|kimly|foodclique|eating[- ]house|coffee ?shop|canteen|mcdonald'?s?|burger king|kfc|subway|jollibee|popeyes|texas chicken|mos burger|pizza hut|domino'?s|long john silver'?s?|4fingers|starbucks|coffee bean|toast box|ya kun|fun toast|killiney|luckin|flash coffee|mr\.? coffee|old chang kee|swensen'?s|sakae sushi|sushi express|genki sushi|saizeriya|din tai fung|crystal jade|paradise dynasty|ajisen|yoshinoya|stuff'?d|liho|koi|gong cha|bing ?xue|mixue|chicha|heytea|chagee|tiger sugar|sharetea|playmade|each a cup)\b/i; // prettier-ignore
const SPORT =
  /\b(active ?sg|stadium|swimming (complex|pool)|sports? (centre|center|hall|complex|hub)|community (club|centre|center)|fitness (corner|station)|anytime fitness|24\/7 fitness|fitness 24\/7|dennis gym|ufit|zoom fitness|energy one|fitness first|virgin active|pure fitness|true fitness|gymm?boxx|snap fitness|the gym pod|f45|safra|clubhouse|street soccer|hard ?court|basketball court|(primary|secondary) school|condo(minium)?)\b/i; // prettier-ignore
const STUDY =
  /\b((public|regional|national|community) library|library ?@|national library board|nlb)\b/i;
const MALL =
  /\b(shopping (centre|center|mall)|plaza singapura|hypermarket|supermarket|fairprice|giant|sheng siong|7-eleven|cheers)\b|\bmall$/i; // prettier-ignore
const PARK =
  /\b(park|playground|playgrounds|town garden|park connector|interim park|allotment garden|therapeutic garden)\b(?!.*\b(cafe|bistro|restaurant|bar|kitchen)\b)$/i; // prettier-ignore

/** A plain gym is not the same as one that teaches something of its own. */
const OWN_GYM =
  /\b(crossfit|combat|box(ing)?|climb\w*|boulder\w*|muay|thai|mma|jiu|bjj|judo|strength|barbell|powerlifting|hyrox|pole|aerial|acro\w*|parkour|calisthenics|gymnastics?|fencing|ninja|dance|yoga|pilates|spin|cycle|ems)\b/i; // prettier-ignore
const SPORTY = /\b(sports?|fitness|exercise|work ?out|active|gym)\b/i;
const SHOPPING = /\b(shops?|shopping|stores?|buy|gear|rackets?|racquets?|shoes?|equipment)\b/i;

/** Out of doors there is often no choice but a park, so it is not held against one. */
const OUTSIDE =
  /\b(run|runs|running|jog|jogging|walk|walks|walking|hik\w*|trek\w*|trail\w*|cycl\w*|bik(e|es|ing)|stroll\w*|picnic\w*|outdoors?|outside|nature|parks?|gardens?|sunset|sunrise|kite\w*|bird\w*|greenery|dog|beach\w*|camp\w*|fishing|stargaz\w*|inline|roller\w*|photo\w*|fresh air)\b/i; // prettier-ignore
/** They asked for the ordinary thing by its name, and what was typed wins. */
const NAMED =
  /\b(hawker\w*|food courts?|kopitiam\w*|coffee ?shops?|fast food|librar(y|ies)|stadiums?|active ?sg|playgrounds?|community (clubs?|centres?)|(shopping )?malls?|swimming (pools?|complex\w*)|public (gym|pool)s?|fitness corners?|supermarkets?)\b/i; // prettier-ignore

/** 0 one of its own, 1 a small business with a few branches, 2 generic. */
export type Plainness = 0 | 1 | 2;

export function plainness(
  name: string,
  kinds: readonly string[] | null | undefined,
  said = '',
): Plainness {
  const outlets = outletCount(name);
  if (outlets > GROUP_OVER || FOOD.test(name) || SPORT.test(name) || STUDY.test(name) || MALL.test(name)) return 2; // prettier-ignore
  const park = PARK.test(name) || !!kinds?.some((k) => k === 'park' || k === 'playground');
  if (park) return OUTSIDE.test(said) ? 0 : 2;
  if (kinds?.some((k) => KINDS.has(k))) return 2;
  if (SPORTY.test(said) && kinds?.some((k) => k === 'reserve' || k === 'coast')) return 2;
  // Somewhere to buy a racket is not somewhere to play.
  if (said && kinds?.includes('sporting_goods_store') && !SHOPPING.test(said)) return 2;
  if (kinds?.includes('gym') && !OWN_GYM.test(name)) return 1;
  return outlets > 1 ? 1 : 0;
}

/** Was it the ordinary thing itself that they typed ("hawker centre", "library")? */
export const asksForPlain = (said: string) => NAMED.test(said);

/** With this many of its own, the generic ones wait behind even what is only similar. */
const CHOICE = 6;
/** Any list with the generic ones last, the order kept otherwise. */
export function plainLast<T>(
  list: readonly T[],
  plain: (t: T) => Plainness,
  o: { said?: string; like?: (t: T) => boolean } = {},
): T[] {
  const like = (t: T) => o.like?.(t) ?? false;
  if (o.said && asksForPlain(o.said)) {
    const it = (t: T) => plain(t) === 2 && !like(t);
    return [...list.filter(it), ...list.filter((t) => !it(t))];
  }
  const own = list.filter((t) => !like(t) && plain(t) < 2).length;
  // Swimming is mostly public pools: with no real choice, the thing itself still beats what is like it.
  const rank = (t: T) => {
    const p = plain(t);
    if (p < 2) return (like(t) ? 10 : 0) + p;
    return (like(t) ? 30 : own < CHOICE ? 5 : 20) + p;
  };
  const r = new Map(list.map((t) => [t, rank(t)]));
  return [...list].sort((a, b) => r.get(a)! - r.get(b)!);
}
