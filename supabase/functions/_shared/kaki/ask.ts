// GENERATED from packages/shared/src/ask.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * ask: a conversation with a few fixed controls (ADR-100). "Steak near Bugis", then "cheaper", then
 * "not in a mall": each thing said changes the same small set of switches, which are also on the page to
 * tap. What is left over is what they want, and a new wish replaces the one before it.
 */
import { areaCentre, stationNamed, TOWNS } from './aiplanner/areas.ts';
import type { Reach } from './near.ts';
import type { OpenWhen } from './placeHours.ts';
import { readSearch } from './searchWords.ts';

export type Ask = {
  /** What they want, in their words, without the parts below. */
  want: string;
  /** Close to where they are. The spot itself is never in here. */
  me: boolean;
  /** Close to somewhere they named. */
  near: { name: string; lat: number; lng: number } | null;
  cheap: boolean;
  /** Under a roof, in the open, or either. */
  sky: 'in' | 'out' | null;
  noMall: boolean;
  reach: Reach;
  /** Late at night: what says it never closes comes first. */
  late?: boolean;
  /** Open now, never shut, or open at this minute of the night. */
  open?: OpenWhen | null;
  days: { from: string; to: string } | null;
  /** Things with a date, not places. */
  events: boolean;
};
export const NO_ASK: Ask = {
  want: '',
  me: false,
  near: null,
  cheap: false,
  sky: null,
  noMall: false,
  reach: 'auto',
  days: null,
  events: false,
};

const SOFT =
  /\b(?:something|somewhere|anything|places?|ones?|options?|more|a bit|a little|much|way|make it|make them|show me|give me|can it be|but|only|just|instead|please|pls|also|and|with|that(?:'?s| is| are)?|it|them|is|be|not|too|the|a|an|to|i(?:'?d| would)?|want|prefer|okay|ok|actually|hmm+|now|nearby|there|then|what about|how about|less)\b/g;

const at = (name: string) => {
  const n = name.replace(/\b(mrt|station|area)\b/g, '').trim();
  const s = stationNamed(n);
  if (s) return { name: s.name, lat: s.lat, lng: s.lng };
  const town = TOWNS.find((t) => t.toLowerCase() === n || t.toLowerCase().split('/').includes(n));
  const c = areaCentre(town ?? n);
  return c ? { name: town ?? n.replace(/\b\p{L}/gu, (x) => x.toUpperCase()), ...c } : null;
};

/** One thing said, put on top of what was said before. */
export function hear(before: Ask, text: string, today: string): Ask {
  let q = ` ${text.toLowerCase().replace(/[’`]/g, "'").replace(/[,.!?;]+/g, ' ').replace(/\s+/g, ' ').trim()} `; // prettier-ignore
  const take = (re: RegExp) => {
    const had = re.test(q);
    q = q.replace(re, ' ');
    return had;
  };
  const next: Partial<Ask> = {};
  // How far, before "near" is read as a place.
  if (take(/\b(?:any ?where in singapore|(?:i|we)(?:'d| would| can|'ll)? (?:travel|go) (?:further|far|anywhere)|any distance|distance (?:doesn'?t|does not) matter|(?:don'?t|dont) (?:mind|care) (?:the )?(?:travel(?:ling)?|distance|how far)|further(?: away)?|worth the trip)\b/)) next.reach = 'far'; // prettier-ignore
  if (take(/\b(?:closer|nearer|not (?:so |too |that )?far|walking distance|walkable|within walking distance)\b/)) Object.assign(next, { reach: 'close' as const }, before.near ? {} : { me: true }); // prettier-ignore
  if (take(/\b(?:near(?:est)?(?: to)?|close(?:st)?(?: to| by)?|around|by) (?:me|here|us|my (?:house|place|home))\b|\bnearby\b|\bnear by\b|\bnearest\b|\bclosest\b/)) Object.assign(next, { me: true, near: null }); // prettier-ignore
  // "Near Bugis", "in Tampines": the longest name that is one.
  const place = /\b(?:near(?: to)?|around|close to|in|at|by) ((?:[a-z'/-]+ ?){1,4})/.exec(q);
  if (place) {
    const ws = place[1]!.trim().split(' ');
    for (let n = ws.length; n; n--) {
      const name = ws.slice(0, n).join(' ');
      const spot = name === 'singapore' ? null : at(name);
      if (!spot) continue;
      Object.assign(next, { near: spot, me: false });
      q = q.replace(place[0].replace(place[1]!, name), ' ');
      break;
    }
  }
  if (take(/\b(?:not (?:in )?(?:a |the )?(?:shopping )?malls?|no malls?|outside (?:of )?(?:a |the )?malls?|without (?:a )?malls?)\b/)) next.noMall = true; // prettier-ignore
  if (take(/\b(?:too expensive|cheap(?:er|est)?|budget(?:-friendly)?|affordable|broke(?! up)|no money|save money|student (?:price|budget)s?|under \$?(?:5|10|15))\b/)) next.cheap = true; // prettier-ignore
  if (take(/\b(?:outdoors?|outside|open air|al ?fresco|under the sky)\b/)) next.sky = 'out';
  // A free gym is a kind of place, not a cheaper gym.
  const freely = /\b(?:free|outdoor|public) (gyms?|air ?con|wi-?fi)\b/.exec(q);
  if (freely) next.cheap = freely[1]!.startsWith('gym') ? false : true;
  if (/\b(?:(?:1[12]|[1-5]) ?am|midnight|24 ?(?:h|hrs?|hours?)|late (?:at )?night|after midnight)\b/.test(q)) next.late = true; // prettier-ignore
  const night = /\b(1[12]|[1-5])(?:[:. ]([0-5]\d))? ?am\b/.exec(q);
  if (take(/\b(?:open |that (?:is |are )?(?:open )?)?(?:24 ?-?(?:h|hrs?|hours?)|24\/7|never clos(?:es?|ing))\b/)) next.open = 'allday';
  else if (night) {
    take(/\b(?:(?:open |still open )?(?:at|till|until|past|after|around) )?(?:1[12]|[1-5])(?:[:. ][0-5]\d)? ?am\b/);
    next.open = (Number(night[1]) % 12) * 60 + Number(night[2] ?? 0);
  }
  else if (/\b(?:after )?midnight\b/.test(q)) next.open = 0;
  else if (/\blate (?:at )?night\b/.test(q)) next.open = 23 * 60;
  else if (take(/\b(?:(?:that(?:'s| is| are)?|which (?:is|are)) )?(?:still |currently )?open(?:ed)? (?:right )?now\b|\b(?:that(?:'s| is| are)? )?(?:still|currently) open\b/)) next.open = 'now'; // prettier-ignore
  const s = freely ? { ...readSearch('', today), rest: q.trim() } : readSearch(q, today);
  if (s.indoors) next.sky = 'in';
  if (take(/\b(?:sheltered|air ?con(?:ditioned)?|under a roof)\b/)) next.sky = 'in';
  if (s.free) next.cheap = true;
  if (s.days) next.days = s.days;
  if (s.events) next.events = true;
  if (s.free || s.days || s.events || s.indoors) q = ` ${s.rest} `;
  // "Something cheaper" wants nothing new; "cheaper ramen" does.
  const left = q.replace(/\s+/g, ' ').trim();
  const said = Object.keys(next).length > 0;
  const bare = left.replace(SOFT, ' ').replace(/\s+/g, ' ').trim();
  const want = said ? (bare ? left.replace(/^(?:and|but|also|then|make it|show me|give me|what about|how about|actually) /, '').trim() : '') : left; // prettier-ignore
  if (!want) return { ...before, ...next };
  // Something new to look for: where they are stays, the rest was about the last thing.
  return before.want
    ? { ...NO_ASK, me: before.me, near: before.near, reach: before.reach, ...next, want }
    : { ...before, ...next, want };
}

export type Where = {
  name: string;
  address?: string | null;
  kinds?: readonly string[];
  indoor?: boolean | null;
  costBand?: string | null;
  openData?: boolean;
};
const MALL =
  /\b(mall|plaza|shopping cent(?:re|er)|jewel|ion orchard|nex|vivo ?city|funan|jem|westgate|imm|jurong point|junction 8|amk hub|bugis (?:junction|\+)|northpoint|causeway point|compass one|hougang 1|tampines (?:1|one)|century square|white sands|city square|313|orchard (?:central|gateway)|paragon|ngee ann city|takashimaya|wisma|plaza singapura|suntec|marina square|raffles city|clementi mall|lot (?:one|1)|west mall|waterway point|heartland mall|hillion|great world|tiong bahru plaza|bedok mall|parkway parade|kallang wave|city link|the seletar mall|rivervale|eastpoint|downtown east|cineleisure|the cathay|far east plaza|lucky plaza|velocity|zhongshan|united square|novena square|shoppes)\b/i;
export const inMall = (w: Where) => MALL.test(`${w.name} ${w.address ?? ''}`);
const OPEN_AIR =
  /^(park|beach|garden|botanical_garden|hiking_trail|recreational_trail_or_path|nature_reserve|national_park|playground|soccer_field|tennis_court|basketball_court|sport_field|skate_park|golf_course|lake|farm|lighthouse|pier|marina|monument|sculpture_statue|zoo|amusement_park|water_park)$/;
export const openAir = (w: Where) =>
  w.kinds?.length ? w.kinds.some((k) => OPEN_AIR.test(k)) : w.indoor === false;
/** What we know, or can fairly expect, to cost little. Null when nobody could say. */
export const isCheap = (w: Where): boolean | null => {
  if (w.costBand) return w.costBand === 'free' || w.costBand === 'under_10';
  const k = w.kinds ?? [];
  if (
    /astons|saizeriya|sushi express|sakae sushi|genki sushi|sushiro|itacho|umi ?sushi|maki-?san|hei sushi/i.test(
      w.name,
    )
  )
    return true;
  if (/hawker|food (?:cent|court)|kopitiam|coffee ?shop|eating house|koufu|market/i.test(w.name))
    return true;
  if (k.some((x) => /^(food_court|cafeteria|fast_food_restaurant|bakery|donut_shop|bubble_tea_shop|smoothie_juice_bar|sandwich_shop|library|park|beach|playground|garden|hiking_trail|thrift|second_hand_store|second_hand_clothing_store|flea_market|market)$/.test(x))) return true; // prettier-ignore
  if (k.some((x) => /^(steakhouse|french_restaurant|sushi_restaurant|spa|day_spa|jewelry_store|golf_course|seafood_restaurant|european_restaurant|bar_and_grill_restaurant)$/.test(x))) return false; // prettier-ignore
  return null;
};
/** Its own name says it never shuts. The only hours we can be sure of for most places. */
export const neverCloses = (name: string): boolean =>
  /\b24 ?-?(?:h|hrs?|hours?)\b|\b24\/7\b|\b24 ?hrs/i.test(name);
/** Does a place fit the switches that are on? */
export const fitsAsk = (w: Where, a: Ask): boolean =>
  (!a.noMall || !inMall(w)) &&
  (a.sky !== 'out' || openAir(w)) &&
  (a.sky !== 'in' || !openAir(w)) &&
  (!a.cheap || isCheap(w) !== false);
