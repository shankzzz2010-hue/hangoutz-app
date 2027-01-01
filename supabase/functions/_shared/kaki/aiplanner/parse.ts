// GENERATED from packages/shared/src/aiplanner/parse.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * parse: text -> Requirements. The rule parser below is the free default and the fallback; a model
 * (llm.ts) may parse instead, and its answer is used only if it passes `requirementsSchema`.
 * Rules: a place the user names is a hard container; "preferably", "around", "somewhere like",
 * "near" make it soft. Never add a slot the user did not ask for.
 */
import { asksForEvent } from './events.ts';
import { MALLS } from './mallData.ts';
import {
  requirementsSchema,
  type Container,
  type Hardness,
  type MallRecord,
  type MealType,
  type Question,
  type Requirements,
  type Slot,
} from './types.ts';
import { addDays, DAY_NAMES, nextWeekday, sgDateOf, toHHMM } from './time.ts';
import { isAreaName, isStreetName, NEAR_M } from './areas.ts';
import { matchMall } from './resolve.ts';
import { phraseIn, proofFor } from './what.ts';
import { feelingIn } from './sought.ts';
import { wishOf } from '../wish.ts';
import { activityOf } from '../activities.ts';

/** Cuisine words -> the cuisine tag they mean. Only what the user typed; never guessed. */
const CUISINES: Array<[RegExp, string]> = [
  [/\bkorean|k-?bbq|bibimbap|kimchi\b/, 'korean'],
  [/\bjapanese|sushi|ramen|izakaya|donburi|omakase\b/, 'japanese'],
  [/\bwestern|steak|burgers?|grill\b/, 'western'],
  [/\bitalian|pizza|pasta\b/, 'italian'],
  [/\bchinese|dim sum|hot ?pot|zi ?char\b/, 'chinese'],
  [/\bthai\b/, 'thai'],
  [/\bindian|prata|biryani\b/, 'indian'],
  [/\bmalay|nasi lemak\b/, 'malay'],
  [/\bvietnamese|pho\b/, 'vietnamese'],
  [/\bmexican|tacos?\b/, 'mexican'],
  [/\bfrench\b/, 'french'],
  [/\bindonesian\b/, 'indonesian'],
  [/\bperanakan|nyonya\b/, 'peranakan'],
  [/\bmiddle eastern|turkish|lebanese\b/, 'middle_eastern'],
  [/\bseafood\b/, 'seafood'],
  [/\bhawker\b/, 'hawker'],
];

/** Dishes the person can name. The venue must be linked to the dish itself, not just its cuisine. */
const DISH =
  /\b(laksa|chicken rice|bak kut teh|char kway teow|chilli crab|satay|(?:roti )?prata|briyani|biryani|nasi lemak|nasi padang|ayam penyet|mee rebus|ban mian|mala|ramen|sushi|udon|yakiniku|tonkatsu|omakase|pho|banh mi|tacos?|burgers?|pizza|pasta|steaks?|dim sum|hot ?pot|steamboat|zi ?char|xiao ?long ?bao|dumplings?|korean fried chicken|fried chicken|korean bbq|k-?bbq|bibimbap|fish and chips|porridge|rojak|popiah|bubble tea|boba|ice cream|gelato|waffles?|bingsu|croissants?|cakes?)\b/;

const ACTIVITIES: Array<[RegExp, string]> = [
  [/\bbowling\b/, 'Bowling'],
  [/\bkaraoke|ktv\b/, 'Karaoke'],
  [/\barcade\b/, 'Arcade'],
  [/\bescape room\b/, 'Escape room'],
  [/\bmuseum\b/, 'Museum'],
  [/\b(art )?gallery\b/, 'Gallery'],
  [/\bbeach\b/, 'Beach'],
  [/\bcycl(e|ing)|bike\b/, 'Cycling'],
  [/\b(thrift|vintage|second.?hand|preloved)\b/, 'Thrift shopping'],
  [/\bshopping|shop around\b/, 'Shopping'],
  [/\bswim(ming)?\b/, 'Swimming'],
  [/\bice skating|skating\b/, 'Ice skating'],
  [/\bboard games?\b/, 'Board games'],
  [/\bbouldering|rock climbing|climbing\b/, 'Climbing'],
  [/\blibrary\b/, 'Library'],
  [/\bpicnic\b/, 'Picnic'],
  [/\bhike|hiking|nature walk|trail\b/, 'Nature walk'],
  [/\bpark\b/, 'Park'],
  [/\b(?:walk|stroll) (?:in|around|along|at|by) (?!\d)/, 'Walk'],
  [/\bplayground|play ?garden\b/, 'Playground'],
  [/\bzoo\b/, 'Zoo'],
  [/\baquarium\b/, 'Aquarium'],
  [/\bstudy|studying|revise\b/, 'Study session'],
  [/\bcafe hopping|cafe\b/, 'Cafe'],
  [/\bdessert|bubble tea|boba|ice cream\b/, 'Dessert'],
  [/\bpottery|workshop\b/, 'Workshop'],
  [/\bgym|workout\b/, 'Workout'],
  [/\bindoors? (?:activit\w+|things|stuff|fun)\b/, 'Something indoors'],
  [/\b(?:things|stuff|something) to do\b|\bactivit(?:y|ies)\b/, 'Something to do'],
];
const IDEA = /^Something /;

const FIXED = /\b(concert|gig|show|match|class|appointment|performance|recital|event)\b/;
/** The same with the word that says which: "light show", "yoga class". */
const FIXED_NAME = new RegExp(
  String.raw`(?:\b(?:light|laser|drone|magic|comedy|puppet|fashion|dance|piano|jazz|rock|orchestra|choir|football|soccer|basketball|badminton|tennis|yoga|pilates|cooking|baking|pottery|art|drama)\s+)?${FIXED.source}`,
);
const MOVIE =
  /\b(movie|film(?! (?:cameras?|rolls?|photo\w*|stock|develop\w*|processing|scan\w*|labs?)\b)|cinema|showing|(?<!health )screening|showtimes?)\b|\b(?:watch|catch)\b(?!\s+(?:the\s+)?(?:sunset|sunrise|fireworks|stars|birds|performance|concert|match|game|show|musical|play)\b)/;

/** Neighbourhoods people name that are neither an official area nor a station. */
const EXTRA_AREAS = new Set([
  'holland village',
  'dempsey',
  'dempsey hill',
  'joo chiat',
  'the city',
]);
const isArea = (n: string) => EXTRA_AREAS.has(n) || isAreaName(n);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const titleCase = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|[^a-z'’])([a-z])/gi, (_, a: string, b: string) => a + b.toUpperCase());

/** "1" -> 13:00 (an afternoon reading for 1 to 7 without am), "11am" -> 11:00, "7.30pm" -> 19:30. */
export function parseClock(raw: string): string | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/.exec(raw.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.replace(/\./g, '');
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  else if (ap === 'am' && h === 12) h = 0;
  else if (!ap && h >= 1 && h <= 7) h += 12;
  return toHHMM(h * 60 + min);
}

const CLOCK = String.raw`(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?)`;

function clauseTime(c: string): NonNullable<Slot['time']> | undefined {
  const t: NonNullable<Slot['time']> = {};
  const after = new RegExp(
    String.raw`\b(?:after|from|starting|not before)\s+${CLOCK}(?!\s*(?:people|pax|of us|friends|\$))`,
  ).exec(c);
  const before = new RegExp(String.raw`\b(?:before|by|until|till|no later than)\s+${CLOCK}`).exec(
    c,
  );
  const at = new RegExp(String.raw`\b(?:at|around|about|~)\s+${CLOCK}\b`).exec(c);
  const a = after && parseClock(after[1]!);
  const b = before && parseClock(before[1]!);
  const x = at && /\d/.test(at[1]!) && parseClock(at[1]!);
  if (a) t.notBefore = a;
  if (b) t.notAfter = b;
  if (x && !a) t.target = x;
  if (!a && !b && !x) {
    if (/\bmorning\b/.test(c)) t.target = '10:00';
    else if (/\bafternoon\b/.test(c)) t.target = '14:30';
    else if (/\b(evening|tonight|night)\b/.test(c)) t.target = '19:00';
  }
  return Object.keys(t).length ? t : undefined;
}

function mealOf(c: string): { mealType?: MealType; mealModifier?: 'early' | 'late' } {
  const early = /\bearly\s+(dinner|lunch|breakfast)\b/.test(c);
  const late = /\blate\s+(dinner|lunch|breakfast)\b/.test(c);
  const modifier = early ? ('early' as const) : late ? ('late' as const) : undefined;
  if (/\bbreakfast\b/.test(c)) return { mealType: 'breakfast', mealModifier: modifier };
  if (/\bbrunch\b/.test(c)) return { mealType: 'lunch', mealModifier: 'early' };
  if (/\blunch\b/.test(c)) return { mealType: 'lunch', mealModifier: modifier };
  if (/\bsupper\b/.test(c)) return { mealType: 'dinner', mealModifier: 'late' };
  if (/\bdinner\b/.test(c)) return { mealType: 'dinner', mealModifier: modifier };
  if (/\bdessert|bubble tea|boba|ice cream\b/.test(c)) return { mealType: 'dessert' };
  if (/\bsnack|tea break|high tea|coffee|kopi\b/.test(c)) return { mealType: 'snack' };
  return {};
}

const STOP_WORDS = String.raw`(?:with|for|after|before|then|showing|by\s+(?:\d|noon|then)|on|and\s+(?:find|watch|see|catch|go|get|grab|have|do|visit|play|eat)|from|to|and then|around\s+\d|at\s+\d|for\s+\$|under|which|that|where|if)`;

/** Real area names that are also ordinary words: only a preposition makes them a place. */
const BARE_AREA =
  /^(museum|newton|park|city|town|gardens?|east|west|north|south|central|downtown|market|river)$/;

/** Every mall, area or station named anywhere in the text, longest name first. */
export function placesIn(text: string, malls: readonly MallRecord[] = MALLS): string[] {
  const ws = text
    .toLowerCase()
    .replace(/[^a-z0-9@'+& ]+/g, ' , ')
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < ws.length; i++)
    for (let n = 4; n >= 1; n--) {
      const name = ws.slice(i, i + n).join(' ');
      const bare = BARE_AREA.test(name.replace(/^the /, ''));
      if (i + n > ws.length || name.length < 3 || name.includes(',') || bare) continue;
      if (!matchMall(name, malls) && !isArea(name)) continue;
      out.push(name);
      i += n - 1;
      break;
    }
  return [...new Set(out)];
}

const SOFTENER = /\b(preferably|ideally|maybe|perhaps|if possible)\b/;
const NEAR_WORD = /near|nearby|close to|next to|beside|around|walking distance|walk from/;

/** One or more named places as a container. `near` means a short walk from it, not inside it. */
function containerOf(
  names: string[],
  near: boolean,
  malls: readonly MallRecord[],
  asStreet = false,
): Container {
  const known = names.map((n) => matchMall(n, malls)?.name ?? null);
  const label = (n: string, i: number) => known[i] ?? titleCase(n);
  if (near && names.length === 1)
    return { kind: 'near', name: label(names[0]!, 0), meters: NEAR_M };
  if (known.every((n) => n !== null))
    return { kind: 'venue_set', names: [...new Set(known as string[])] };
  if (names.length === 1 && (asStreet || isStreetName(names[0]!)) && !isArea(names[0]!))
    return { kind: 'street', name: titleCase(names[0]!) };
  // Any area in the list makes the whole list areas; the resolver still treats a mall as a mall.
  if (names.some(isArea)) {
    const [first, ...rest] = names.map(label);
    return { kind: 'area', name: first!, ...(rest.length ? { or: rest.slice(0, 4) } : {}) };
  }
  // A named venue we do not know yet ("Solace Studios"): resolve finds it, or says it could not.
  return { kind: 'venue_set', names: names.map(label) };
}

/** Containers named in a clause: "in Jem/Westgate", "near Bugis MRT", "along Haji Lane". */
export function clauseContainer(
  c: string,
  malls: readonly MallRecord[] = MALLS,
): { container: Container; hardness: Hardness; text: string } | null {
  const re = new RegExp(
    String.raw`\b((?:preferably |ideally |maybe |perhaps |somewhere )?(?:in|at|inside|within walking distance of|walking distance (?:from|to)|a short walk from|within|around|near to|near|nearby|close to|next to|beside|along|on|like))\s+(?:the\s+)?([a-z0-9@'+&/ .-]+?)(?=\s+${STOP_WORDS}\b|[,.;!?]|$)`,
    'g',
  );
  for (const m of c.matchAll(re)) {
    let prep = m[1]!;
    let raw = m[2]!.trim();
    if (/^like$/.test(prep)) continue; // "I like..." is not a place
    if (/^on$/.test(prep) && !isStreetName(raw)) continue;
    // "dinner at 7pm in Punggol": the place comes after the time.
    const timeFirst = /^\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\s+(in|at|near|around)\s+(\D.+)$/.exec(
      raw,
    );
    if (timeFirst) {
      prep = timeFirst[1]!;
      raw = timeFirst[2]!;
    }
    // "at preferably Jem": the softener came after the preposition.
    const late =
      /^(preferably|ideally|somewhere like|maybe|perhaps)\s+(?:in\s+|at\s+|near\s+)?(.+)$/.exec(
        raw,
      );
    if (late) {
      prep = `${late[1]} ${prep}`;
      raw = late[2]!;
    }
    // "at a japanese place in jem" -> "jem"; "a hawker centre" alone is a description, not a place.
    const inner = /^(?:a|an|some|any)\b.*?\b(in|at|inside|near|along)\s+(?:the\s+)?(.+)$/.exec(raw);
    if (inner) {
      prep = inner[1]!;
      raw = inner[2]!;
    }
    // "Our Tampines Hub" is a name; "our place" is not.
    const ourName =
      /^our(?:\s+[a-z]+){2,}$/.test(raw) &&
      !/\b(place|time|house|home|school|office|usual)\b/.test(raw);
    // "at jem at 7pm", "in bugis by 3": the time is not part of the place's name.
    raw = raw
      .replace(/\s+(?:at|by|around|from|after|before|until|till)\s+\d.*$/, '')
      .replace(/\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b.*$/, '')
      .replace(/\s+(?:in|during|for) the (?:morning|afternoon|evening|night|day)\b.*$/, '')
      .replace(/\s+(?:today|tonight|tomorrow|tmr|this|next|please|if possible)\b.*$/, '')
      .trim();
    if (!inner && !ourName && /^(?:a|an|some|any|my|our|your|each|every)\b/.test(raw)) continue;
    if (
      /^(park|beach|cafe|museum|library|hawker( centre| center)?|food court|mall|restaurant|cinema|here|there|town centre|total|budget|general|particular)$/.test(
        raw,
      )
    )
      continue;
    if (!raw || /^\d/.test(raw)) continue; // "at 7pm"
    if (
      /^(the )?(morning|afternoon|evening|night|day|weekend|end|least|most|home|mall|same mall|noon|midnight|rain|between|(?:mon|tues|wednes|thurs|fri|satur|sun)day|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/.test(
        raw,
      )
    )
      continue;
    raw = raw.replace(/\b(area|side|neighbou?rhood)$/, '').trim();
    const soft = SOFTENER.test(prep) || /somewhere like/.test(prep);
    const names = raw
      .split(/\s*(?:\/|\bor\b|\band\b|,)\s*/)
      .map((n) => n.trim().replace(/^(?:near|in|at)\s+/, ''))
      .filter((n) => n.length >= 2 && !/^(a|an|the)$/.test(n))
      .slice(0, 5);
    if (names.length === 0) continue;
    const near = NEAR_WORD.test(prep);
    return {
      container: containerOf(names, near, malls, /along|^on$/.test(prep)),
      hardness: soft ? 'soft' : 'hard',
      text: m[0]!,
    };
  }
  // No preposition: "dinner bugis", "korean food jem". Only names we know, at the end.
  const tail = c
    .replace(/\s+(?:after|before|at|by|around|from|until|till)\s+\d.*$/, '')
    .replace(/[^a-z0-9@'+& /-]/g, ' ')
    .trim()
    .split(/\s+/);
  for (let n = Math.min(4, tail.length - 1); n >= 1; n--) {
    const name = tail.slice(-n).join(' ');
    if (name.length < 3 || BARE_AREA.test(name)) continue;
    if (matchMall(name, malls) || (isArea(name) && !/\b(park|beach|museum|zoo)$/.test(name)))
      return { container: containerOf([name], false, malls), hardness: 'hard', text: name };
  }
  return null;
}

const ADJECTIVE =
  /\b(nice|good|cheap|cheaper|chill|cosy|cozy|quiet|cute|fun|best|great|new|cool|affordable|casual|fancy|romantic|popular|famous|budget|little|small|big|quick|short|long|early|late|really|very|some|any|proper|decent|yummy|tasty|authentic|solid|light|heavy|simple|relaxed|relaxing|slow|sit-?down|filling|halal|vegetarian|vegan|wheelchair|accessible|friendly|atas|posh|classy|luxur(?:y|ious)|expensive|upscale)\b/g;
const NOISE = new Set(
  "anniversary celebrate celebrating celebration bored af sian take a an the to of and or for with in at on by my our we us i me you it is are be go going do doing day days out date time today tonight tomorrow tmr weekend week morning afternoon evening night noon friends friend family people pax person persons group plan plans planning make design create something anything somewhere place places thing things stuff food eat drinks home back start end leave meet meeting birthday budget total each per dollars bucks free nearby wanna house bored nothing something activity activities rain rainy raining weather indoors indoor outdoors outdoor singapore please want like love need would could can should lets let's then after before around about near nearby also just maybe preferably ideally perhaps possible if not no all everyone hour hours min mins minutes walk travel less more much take bring show monday tuesday wednesday thursday friday saturday sunday hang hangout outing trip suggest ideas idea surprise fun chill later there here one two three four five six seven eight nine ten spend under below within max maximum only public transport mrt bus bored what which how".split(
    ' ',
  ),
);
const LEAD =
  /^(?:(?:bored|(?:take|bring|show) (?:me|us)|i|we|let'?s|lets|i'?d|we'?d|i'?m|we'?re|can|could|please|would|want|wanna|like|love|need|to|then|and|also|maybe|preferably|ideally|perhaps|first|finally|next)\s+)*(?:(go(?:ing)?(?:\s+to)?|visit|find|get|have|eat|grab|try|check out|do|play|see|explore|browse|shop for|stop by|head to|drop by|hit|wander(?:\s+around)?|walk(?:\s+around)?|buy|look for|end (?:at|with)|finish (?:at|with)|start (?:at|with))\s+)?/;

/**
 * WHAT was asked for in the person's own words, after taking away the where, the time and filler:
 * "find a thrift shop in bugis" -> "thrift shop". Null when nothing specific is left.
 */
function ownWords(c: string, whereText: string | null): { phrase: string; asked: boolean } | null {
  let t = whereText ? c.replace(whereText, ' ') : c;
  const lead = LEAD.exec(t);
  t = t.slice(lead?.[0].length ?? 0);
  const article = /^(?:a|an|the|some|any)\s/.test(t);
  t = t
    .replace(/\b(?:after|before|from|by|at|around|until|till|about|starting)\s+\d.*$/, ' ')
    .replace(/\b(?:after|before)\s+(?:work|school|class|office|sunset|dark|that|this)\b.*$/, ' ')
    .replace(
      /\b(?:for|with)\s+(?:\d+|two|three|four|five|six|seven|eight|ten|my|our|the|a|friends|everyone|all|lunch|dinner)\b.*$/,
      ' ',
    )
    .replace(/(?:under|below|within|max)?\s*s?\$\s*\d+.*$/, ' ')
    .replace(
      /\b(?:on\s+)?(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b.*$/,
      ' ',
    )
    .replace(/\b(?:on|this|next)\s+(?:mon|tue|wed|thu|fri|sat|sun|week).*$/, ' ')
    .replace(/\b(?:in|during|for)\s+the\s+(?:morning|afternoon|evening|night|day)\b.*$/, ' ')
    .replace(ADJECTIVE, ' ')
    .replace(/[^a-z0-9'&+ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:a|an|the|some|to|for|of)\s+/, '')
    .replace(
      /^what(?:'s| is| are)? (?:the )?events?(?: are)?(?: on| there)?$|^what'?s on$/,
      'event',
    )
    .replace(
      /\s+(?:in|at|to|for|with|and|or|on|near|place|places|spot|spots|somewhere|nearby)$/,
      '',
    )
    .trim();
  const list = t.split(' ').filter(Boolean);
  if (!list.length || list.length > 6 || list.every((w) => NOISE.has(w) || /^\d+$/.test(w)))
    return null;
  return { phrase: t.slice(0, 60), asked: !!lead?.[1] || article || !!whereText };
}

/** Did the person write this phrase as a proper name ("ArtScience Museum")? */
function writtenAsName(phrase: string, original: string): boolean {
  const i = original.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').indexOf(phrase);
  if (i < 0) return false;
  const ws = original
    .replace(/\s+/g, ' ')
    .slice(i, i + phrase.length)
    .split(' ');
  const main = ws.filter((w) => !/^(by|the|of|and|at|on|in|a)$/i.test(w));
  return main.length >= 2 && main.every((w) => /^[A-Z0-9]/.test(w));
}

const MEAL_WORD =
  /^(?:breakfast|brunch|lunch|dinner|supper|meals?|food|makan|eats?|restaurants?|bite|celebration|party|hot|nearby)$/;

function movieTitle(c: string): string | undefined {
  const m =
    /\b(?:watch|see|catch|find|book)\s+(?:the\s+)?(?:new\s+)?(?:movie\s+|film\s+)?([a-z0-9:' -]+?)(?=\s+(?:showing|movie|film|screening|at|in|after|before|around|from|on|tickets?)\b|[,.;]|$)/.exec(
      c,
    ) ??
    /\b(?:movie|film)\s+(?:called\s+)?([a-z0-9:' -]+?)(?=\s+(?:showing|at|in|after|before|around|from|on)\b|[,.;]|$)/.exec(
      c,
    );
  const raw = m?.[1]?.trim();
  if (raw && /^(?:night|date|marathon|outing|time)\b/.test(raw)) return undefined;
  if (!raw || /^(a|an|the|some|any)?\s*(movie|film|show|something)?$/.test(raw)) return undefined;
  if (
    /^(there|after|at|in|before|around|from|on|tonight|today|tomorrow|with|and|then|near|later)\b/.test(
      raw,
    )
  )
    return undefined;
  return titleCase(raw);
}

/** Words that make "after ..." another stop: "after dinner", "after bowling". Not "after work". */
const STOP_NAME = new RegExp(
  [
    /\b(?:dinner|lunch|brunch|breakfast|supper|dessert|coffee|movie|film)\b/,
    ...ACTIVITIES.map(([re]) => re),
  ]
    .map((r) => r.source)
    .join('|'),
);

const FOOD_TOPICS = new Set(['hawker', 'supper', 'brunch', 'eating_out', 'desserts', 'bubble_tea']);
/**
 * "Ice skating in Jurong and hotpot", "bowling, pool and beers": two stops joined by "and". Only
 * when one half is an activity we know and the other is one too, or a food, or ends a list. "Arts
 * and crafts" and "Korean and Japanese food" stay whole.
 */
function unjoin(clause: string, inList: boolean): string[] {
  const m = /^(.+?)\s+(?:and|&)\s+(.+)$/.exec(clause);
  const whole = activityOf(clause);
  if (
    !m ||
    /^\d/.test(m[2]!) ||
    (whole && !whole.where) ||
    /\barts? (?:and|&) crafts?\b/.test(clause)
  )
    return [clause];
  if (DISH.exec(clause)?.[1]?.includes(' and ')) return [clause];
  const [a, b] = [m[1]!, m[2]!];
  const sides = [a, b].map((s) => {
    const act =
      activityOf(s)?.activity.key ??
      ACTIVITIES.find(([re, name]) => !IDEA.test(name) && re.test(s))?.[1] ??
      null;
    const food = DISH.test(s) || CUISINES.some(([re]) => re.test(s)) || !!mealOf(s).mealType;
    return { act: act && !FOOD_TOPICS.has(act) ? act : null, food: food || (!!act && FOOD_TOPICS.has(act)) }; // prettier-ignore
  });
  const [x, y] = sides as [(typeof sides)[0], (typeof sides)[0]];
  if (x.act && x.act === y.act) return [clause];
  const short = (s: string) => s.split(' ').length <= 2;
  const both = (x.act && (y.act || y.food)) || (y.act && x.food);
  const last = inList && ((x.act && short(b)) || (y.act && short(a)));
  return both || last ? [a, ...unjoin(b, inList)] : [clause];
}

function splitClauses(text: string): string[] {
  return (
    text
      .replace(/\s\+\s/g, ', ')
      .split(
        /\s*(?:[;.!?]\s+|,\s*(?:and\s+)?(?:then\s+)?|\b(?:and then|then|after that|afterwards|followed by|before that)\b|\band\s+(?=(?:find|watch|see|catch|go|get|grab|have|do|visit|play|end|finish|dinner|lunch|breakfast|brunch|supper|dessert|coffee|a\s|an\s|korean|japanese|western|italian|chinese|thai|indian|malay|hawker|ramen|pizza|sushi|bowling|karaoke|movie|film|bubble tea|boba|ice cream|gelato|museum|library|swimming|badminton|climbing|arcade|board games?|escape room|laser tag|supper|drinks|(?:the\s+)?(?:beach|park|zoo|aquarium|spa|picnic|cycling|kayaking|hike|hiking|shopping|gallery|bouldering|ice skating|roller skating|pottery|night market|flea market|nature walk)\b)\b))\s*/,
      )
      .map((s) => s.trim().replace(/^(and|also)\s+/, ''))
      .flatMap((s, _, all) => unjoin(s, all.length > 1))
      // "karaoke after a thai dinner": the dinner comes first.
      .flatMap((s, i, all) => {
        const m = /^(.+?)\s+after\s+(?!\d)(.+)$/.exec(s);
        const what = m && STOP_NAME.exec(m[2]!.split(' ').slice(0, 5).join(' '))?.[0];
        if (!m || (!what && !/^(?:a|an|the|some|our|my)\s/.test(m[2]!))) return [s];
        // "dinner after the movie", when the movie is already a stop, is not a second movie.
        const said = what && all.slice(0, i).some((x) => x.includes(what));
        return said ? [m[1]!] : [m[2]!, m[1]!];
      })
      .filter((s) => s.length > 1)
  );
}

function parseDate(t: string, today: string): string | undefined {
  if (/\b(today|tonight|later (?:at )?\d)/.test(t)) return today;
  if (/\bday after tomorrow\b/.test(t)) return addDays(today, 2);
  if (/\b(tomorrow|tmr|tmrw)\b/.test(t)) return addDays(today, 1);
  if (/\bnext weekend\b/.test(t)) return addDays(nextWeekday(today, 6, true), 7);
  if (/\bthis weekend|weekend\b/.test(t)) return nextWeekday(today, 6, true);
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
  if (iso) return iso[0];
  const year = Number(today.slice(0, 4));
  const pick = (mon: number, day: number) => {
    let d = `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (d < today) d = `${year + 1}${d.slice(4)}`;
    return d;
  };
  const dm = new RegExp(
    String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTHS.join('|')})[a-z]*\b`,
  ).exec(t);
  if (dm) return pick(MONTHS.indexOf(dm[2]!) + 1, Number(dm[1]));
  const md = new RegExp(
    String.raw`\b(${MONTHS.join('|')})[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b`,
  ).exec(t);
  if (md) return pick(MONTHS.indexOf(md[1]!) + 1, Number(md[2]));
  const slash = /\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/.exec(t);
  if (slash && Number(slash[2]) <= 12) return pick(Number(slash[2]), Number(slash[1]));
  const alone = /\bon the (\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
  if (alone && Number(alone[1]) >= 1 && Number(alone[1]) <= 31) {
    let d = today;
    while (Number(d.slice(8)) !== Number(alone[1])) d = addDays(d, 1);
    return d;
  }
  for (let i = 0; i < 7; i++) {
    const name = DAY_NAMES[i]!;
    const short = name.slice(0, 3);
    if (new RegExp(String.raw`\bnext\s+(${name}|${short})\b`).test(t)) return nextWeekday(today, i);
    if (new RegExp(String.raw`\b(this\s+)?(${name}|${short})\b`).test(t))
      return nextWeekday(today, i, true);
  }
  return undefined;
}

function parseGroup(t: string): number | undefined {
  const n = (s: string) =>
    ({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 })[s] ?? Number(s);
  const num = String.raw`(\d{1,2}|two|three|four|five|six|seven|eight|ten)`;
  const friends = new RegExp(
    String.raw`\bwith\s+${num}\s+(?:friends|others|people|mates|kids)\b`,
  ).exec(t);
  if (friends) return n(friends[1]!) + 1;
  const g =
    new RegExp(
      String.raw`\b(?:group of|party of|for)\s+${num}\b(?!\s*(?:hours?|hrs?|mins?|minutes|am|pm|\$|dollars|bucks))`,
    ).exec(t) ??
    new RegExp(String.raw`\b${num}\s+(?:of us|people|pax|persons|adults|friends)\b`).exec(t);
  if (g) return n(g[1]!);
  if (
    /\b(date|my (girlfriend|boyfriend|partner|wife|husband|gf|bf)|the two of us|couple)\b/.test(t)
  )
    return 2;
  if (/\b(solo|alone|by myself|just me)\b/.test(t)) return 1;
  return undefined;
}

function parseBudget(t: string, group: number | undefined): Requirements['budgetPerPerson'] {
  if (
    /\b(for free|free (?:things|stuff|activities|places|entry|only)|no money|zero budget|\$0\b|nothing paid)\b/.test(
      t,
    )
  )
    return { max: 0, hard: true };
  const m = /(?:\$|s\$|sgd\s?)(\d{1,4})|\b(\d{1,4})\s*(?:dollars|bucks|sgd)\b/.exec(t);
  if (!m) return undefined;
  let max = Number(m[1] ?? m[2]);
  if (
    /\b(total|in total|altogether|for (?:all|everyone|the group))\b/.test(t) &&
    group &&
    group > 1
  )
    max = Math.floor(max / group);
  const soft = /\b(around|about|roughly|ish|flexible)\b/.test(t);
  return { max, hard: !soft };
}

/** The day in plain words ("tomorrow", "saturday", "26 dec"), as the rules read it. */
export const parseDateWords = (words: string, today: string) =>
  parseDate(words.toLowerCase(), today);

/** Every kind of stop the rules know that these words name: "korean", "Bowling", "meal:lunch". */
export function knownWords(text: string): string[] {
  const t = text.toLowerCase();
  const meal = /\b(breakfast|brunch|lunch|dinner|supper)\b/.exec(t)?.[1];
  return [
    ...CUISINES.filter(([re]) => re.test(t)).map(([, v]) => v),
    ...(DISH.exec(t)?.[1] ? [`dish:${DISH.exec(t)![1]!}`] : []),
    ...ACTIVITIES.filter(([re, name]) => !IDEA.test(name) && re.test(t)).map(([, name]) => name),
    ...(/\b(movie|film|cinema)\b/.test(t) ? ['movie'] : []),
    ...(meal ? [`meal:${meal}`] : []),
  ];
}

/** The same over a whole request, piece by piece, so a second dish or meal is not missed. */
export const everyKnownWord = (text: string): string[] => [
  ...new Set(splitClauses(text.toLowerCase()).flatMap(knownWords)),
];

/** Only words like "somewhere", "something fun" and a place: no stop is named. */
export const isFiller = (text: string): boolean => {
  const c = text.toLowerCase();
  const where = clauseContainer(c)?.text;
  const left =
    (where ? c.replace(where, ' ') : c).replace(ADJECTIVE, ' ').match(/[a-z0-9']+/g) ?? [];
  return !knownWords(c).length && left.every((w) => NOISE.has(w) && !/^(food|eat)$/.test(w));
};

const CLOCK_WORDS =
  /\b(?:(?:at|by|after|before|from|around|about|until|till|between|and|to)\s+)?\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b|\b(?:at|by|after|before|from|around|until|till|between|and|to)\s+\d{1,2}(?:[:.]\d{2})?\b|(?:s?\$|sgd\s?)\d+|\b\d+\s*(?:dollars|bucks|pax|people|friends|of us|min\w*|hours?|hrs?)\b/g;
const PLAIN = new Set(
  "i'm we're i'd we'd i've don't isn't that's there's early late own two so when where who how with without somewhere nearby close next short walking distance along inside within want wants start starting from ending finish leaving showing screening tickets ticket class session shop shops shopping store centre center area mrt station lrt street road mall hawker food court spot spots nature play playing watch watching go going eat eating see grab catch old local quiet kids kid parents mum dad mom boyfriend girlfriend partner classmates colleagues celebrate celebration party hungry tired near by dates first last find get visit its it's out golden village shaw cathay filmgarde weather".split(
    ' ',
  ),
);

/** Words the rules did not use: a typo, slang, or a kind of stop or place they do not know. */
export function unreadWords(
  text: string,
  req: Requirements,
  malls: readonly MallRecord[] = MALLS,
): string[] {
  let t = ` ${text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9$@+&/:.' -]+/g, ' ')} `;
  t = t.replace(CLOCK_WORDS, ' ').replace(ADJECTIVE, ' ');
  // Places count as read only when they are real malls, areas, stations or streets.
  const placeWords = new Set<string>();
  const names = req.slots.flatMap((s) =>
    !s.container || s.container.kind === 'radius'
      ? []
      : s.container.kind === 'venue_set'
        ? s.container.names
        : [s.container.name, ...(('or' in s.container && s.container.or) || [])],
  );
  const ideas = req.ideasAt && 'name' in req.ideasAt ? [req.ideasAt.name] : [];
  for (const n of [...names, ...ideas, req.start?.label ?? '', req.end?.label ?? '']) {
    const mall = matchMall(n, malls);
    // A name we do not know still counts when it was written as one: "Maxwell Food Centre".
    if (
      !mall &&
      !isArea(n.toLowerCase()) &&
      !isStreetName(n) &&
      !writtenAsName(n.toLowerCase(), text)
    )
      continue;
    for (const w of [n, ...(mall?.aliases ?? [])]
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9]+/))
      placeWords.add(w);
  }
  // A venue written as a proper name is searched for as it stands.
  // "badminton woodlnds" is an activity and a word we do not know, not a name.
  const named = (v?: string) =>
    v &&
    (writtenAsName(v.toLowerCase(), text) ||
      !v
        .toLowerCase()
        .split(' ')
        .some((w) => proofFor(w)))
      ? v
      : '';
  for (const s of req.slots)
    for (const w of [named(s.venue), s.kind === 'movie' ? s.title : '']
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9]+/))
      placeWords.add(w);
  const known = [
    ...CUISINES.map(([re]) => re),
    DISH,
    ...ACTIVITIES.map(([re]) => re),
    MOVIE,
    FIXED,
    /\b(?:breakfast|brunch|lunch|dinner|supper|meals?|makan|eats?|restaurants?|bite|hot|bbq|soup|bar)\b/,
  ];
  for (const re of known) t = t.replace(new RegExp(re.source, 'g'), (m) => (m.trim() ? ' ' : m));
  return t
    .split(/[^a-z0-9']+/)
    .filter(
      (w) =>
        w.length > 1 &&
        !/^\d+$/.test(w) &&
        !NOISE.has(w) &&
        !PLAIN.has(w) &&
        !placeWords.has(w) &&
        !DAY_NAMES.some((d) => d === w || d.slice(0, 3) === w) &&
        !MONTHS.includes(w.slice(0, 3)) &&
        !proofFor(w),
    );
}

/** Everyday short forms with one meaning here. Free and certain, so they never need a model. */
const SHORT: Array<[RegExp, string]> = [
  [/\bamk\b(?!\s+hub)/g, 'ang mo kio'],
  [/\btpy\b/g, 'toa payoh'],
  [/\bcck\b/g, 'choa chu kang'],
  [/\becp\b/g, 'east coast park'],
  [/\bgbtb\b/g, 'gardens by the bay'],
  // "Town" here is the city centre, not a place called Town; it spills into Bugis and Orchard, so it is a wish.
  [/\bin town\b(?! (?:hall|centre|center|council))/g, 'preferably in city hall'],
  [/\bmbs\b/g, 'marina bay sands'],
  [/\bholland v\b/g, 'holland village'],
  [/\bcauseway pt\b/g, 'causeway point'],
  [/\bcityhall\b/g, 'city hall'],
  [/\bveg\b(?! out)/g, 'vegetarian'],
  [/\btues\b/g, 'tuesday'],
  [/\bthurs?\b/g, 'thursday'],
  [/\baft\b/g, 'after'],
  [/\bbef\b/g, 'before'],
  [/\bden\b/g, 'then'],
  [/\b(?:arnd|ard)\b/g, 'around'],
  [/\b(?:nr|nrby)\b/g, 'near'],
  [/\bnite\b/g, 'night'],
  [/\bbf(?:as)?t\b/g, 'breakfast'],
  [/\bbbt\b/g, 'bubble tea'],
  [/\bjap\b/g, 'japanese'],
  [/\bviet\b/g, 'vietnamese'],
  [/\bk-?bbq\b/g, 'korean bbq'],
  // Dates in Chinese: 12月27日, 27号.
  [/(\d{1,2})月(\d{1,2})[日号]/g, ' on $2/$1 '],
  [/(\d{1,2})[日号]/g, ' on the $1th '],
  [/\bfrens?\b/g, 'friends'],
  [/\bbday|bdae\b/g, 'birthday'],
  [/\bw\/?\s+(?=\d|my\b|friends\b)/g, 'with '],
  [/\bn\b/g, 'and'],
  [/\bwan\b/g, 'want'],
  // "at 1230", "sun 1230": a clock time without its dot.
  [
    /\b(at|after|before|by|from|around)\s+(1[0-2]|[1-9])([0-5]\d)(?!\d|\s*(?:people|pax))\b/g,
    '$1 $2:$3',
  ],
];
export const expandShort = (text: string) =>
  SHORT.reduce((t, [re, full]) => t.replace(re, full), withoutParticles(text));

/** Words that describe a meal or a cafe and change which places come first, never which ones fit. */
export function leanOf(text: string): NonNullable<Slot['lean']> {
  const t = text.toLowerCase();
  return [
    ...(/\b(cheap(er|est)?|budget|affordable|broke)\b/.test(t) ? ['cheap' as const] : []),
    ...(/\b(supper|late[- ]?night|midnight)\b/.test(t) ? ['late' as const] : []),
    ...(/\b(anniversary|atas|fancy|posh|classy|upscale|fine dining|romantic|special occasion)\b/.test(t) ? ['nice' as const] : []),
    ...(/\b(quiet|peaceful)\b/.test(t) ? ['quiet' as const] : []),
  ]; // prettier-ignore
}

/** "Bugis lah" is Bugis. Only at the end of what is said, so "lor mee" stays a dish. */
export const withoutParticles = (text: string) =>
  text
    .replace(
      /(?:\s+(?:lah|leh|lor|liao|sia|sial|meh|bro+|pls|plz|please))+(?=\s*(?:[,.;!?]|$))/gi,
      '',
    )
    .replace(/^(?:(?:bro+|eh|hey|chiong|shiok|sedap)\s+)+(?=\S)/i, '')
    // Praise is not a dish: "makan somewhere shiok".
    .replace(
      /\b(somewhere|something|anything|place)\s+(?:really\s+|damn\s+|super\s+)?(?:shiok|sedap|power|solid)\b/gi,
      '$1',
    );

/** "dinner in bugis 7pm" means "at 7pm". Ranges and times that already have their word are left alone. */
const BARE_CLOCK =
  /(^|[a-z)] |[,.;] ?)(?<!\b(?:at|by|after|before|around|about|from|till|until|to|and|or|between|past|since|start|starts|starting|end|ends|ending|opens?|closes?|latest|earliest|than|only|exactly|maybe|say|ish|approx|roughly|probably|near|the) )(\d{1,2}(?:[:.]\d{2})? ?(?:am|pm))\b(?! ?(?:-|–|to|till|until)\b)/g;

let seq = 0;
const slotId = () => `s${++seq}`;

/** "Dinner at 7, but before that a movie after 3": said first, done later. */
export function byTheClock(slots: Slot[]): void {
  const clock = (s: Slot) => {
    const v = s.time?.target ?? s.time?.notBefore;
    if (!v) return null;
    const m = Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
    return m < 300 ? m + 1440 : m; // after midnight is still that night
  };
  for (let n = 0; n < slots.length; n++)
    for (let i = 0; i < slots.length; i++) {
      const a = clock(slots[i]!);
      if (a == null) continue;
      // "After 5" can still follow a 6pm dinner; "after 3" said beside a 7pm one cannot.
      let j = -1;
      slots.forEach((s, k) => {
        const b = clock(s);
        if (k > i && b != null && a - b > (s.time?.target ? 0 : 180)) j = k;
      });
      if (j > i) slots.splice(j, 0, ...slots.splice(i, 1));
    }
  slots.forEach((s, k) => (s.order = k));
}

/** The rule parser. `now` is injected so tests and the benchmark are deterministic. */
export function parseRules(
  text: string,
  now: Date,
  malls: readonly MallRecord[] = MALLS,
): Requirements {
  seq = 0;
  const t = expandShort(
    text
      .toLowerCase()
      .replace(/[’`]/g, "'")
      // "at Astons specifically": how firm the wish is, not part of the name.
      .replace(
        /\b(?:specifically|exactly|only|and nothing else|please|pls)\b(?=\s*(?:[,.;!?]|$|and\b|then\b))/g,
        ' ',
      )
      .replace(/\s+/g, ' '),
  )
    .replace(BARE_CLOCK, '$1at $2')
    .trim();
  const today = sgDateOf(now);

  // Start: "from Toh Guan to ...", "starting at Bishan", "I'm in Clementi".
  let start: Requirements['start'];
  let startTime: string | undefined;
  const from =
    /\b(?:from|starting (?:at|from)|start (?:at|from)|leaving from|meet(?:ing)?(?: up)? (?:at|in)|i'?m (?:at|in)|we'?re (?:at|in))\s+([a-z0-9@' -]+?)(?=\s+(?:to|and|then|at|for|with|on|around|go)\b|[,.;]|$)/.exec(
      t,
    );
  if (from) {
    const v = from[1]!.trim();
    const clock = parseClock(v);
    if (clock) startTime = clock;
    else if (v.length >= 2 && !/^(home|here|my place)$/.test(v))
      start = { label: matchMall(v, malls)?.name ?? titleCase(v) };
  }
  if (!startTime) {
    const st = new RegExp(String.raw`\b(?:from|start(?:ing)? at|leave at)\s+${CLOCK}`).exec(t);
    const v = st && parseClock(st[1]!);
    if (v && /\d/.test(st![1]!)) startTime = v;
  }
  const endM =
    /\b(?:end(?:ing)? (?:at|in|near)|finish (?:at|in|near)|back (?:at|to))\s+([a-z0-9@' -]+?)(?=\s+(?:by|before|at \d)\b|[,.;]|$)/.exec(
      t,
    );
  const end =
    endM && !/^\d/.test(endM[1]!)
      ? { label: matchMall(endM[1]!, malls)?.name ?? titleCase(endM[1]!) }
      : undefined;

  const group = parseGroup(t);
  const budgetPerPerson = parseBudget(t, group);
  const transport: Requirements['transport'] =
    /\b(drive|driving|by car|my car|grab|taxi|cab)\b/.test(t)
      ? 'drive'
      : /\b(walk(?:ing)? only|on foot|walkable)\b/.test(t)
        ? 'walk'
        : 'public';
  const rainy = /\b(rain|rainy|raining|indoors?|wet weather|stormy)\b/.test(t);
  const softPrefs: string[] = [];
  if (/\bcheap|affordable|budget\b/.test(t)) softPrefs.push('cheap');
  if (/\bchill|relaxed|slow\b/.test(t)) softPrefs.push('relaxed');
  if (/\bless walking|not too much walking|minimal travel|near each other|close together\b/.test(t))
    softPrefs.push('less_travel');
  if (rainy) softPrefs.push('indoor');
  // Dietary needs are hard and hold for every meal, whichever part of the request says them.
  const dietary = (['halal', 'vegetarian', 'vegan'] as const).filter(
    (d) =>
      new RegExp(String.raw`\b${d}s?\b`).test(t) &&
      !new RegExp(String.raw`\b(?:not|non-?|no need(?: for)?)\s*${d}`).test(t),
  );
  if (/\bmuslim\b/.test(t) && !dietary.includes('halal')) dietary.push('halal');
  const wheelchair = /\b(wheelchair|step-?free|accessible|pram|stroller)\b/.test(t);

  const slots: Slot[] = [];
  /** Stops said to be "nearby" before any place was named, and the words each stop came from. */
  const nearNext = new Set<string>();
  const saidAs = new Map<string, string>();
  const clauses = splitClauses(t);
  /** Things named in a list that no rule knows ("VR arenas, a spa and dinner"). Never dropped. */
  const loose = (phrase: string) =>
    (clauses.length > 1 || clauses[0] === t) &&
    phrase.split(' ').length <= 5 &&
    !/^(hey|hi|hello|yo|ok|okay|hmm|thanks?|thank you|sup|bro)\b/.test(phrase) &&
    !isArea(phrase) &&
    !matchMall(phrase, malls) &&
    phrase
      .split(' ')
      .some(
        (w) => w.length > 1 && !NOISE.has(w) && !PLAIN.has(w) && !DAY_NAMES.some((d) => d === w),
      ) &&
    !/\b(is|are|was|be|have|has|had|will|would|don'?t|not|no|because|cos|since|so|but|if)\b/.test(
      phrase,
    );
  // "Want to scream and let out stress": one feeling, whatever small words it is made of.
  const mood = (said: string) => ({
    kind: 'activity' as const,
    title: (said[0]!.toUpperCase() + said.slice(1)).slice(0, 100),
    query: said.slice(0, 80),
  });
  // "Around people" is company, not a place.
  const at = clauseContainer(t, malls)?.text;
  const whole = (!at || /\b(?:people|others|friends|everyone)\b/.test(at)) && feelingIn(t);
  if (whole)
    slots.push({ id: slotId(), order: 0, ...mood(t), containerHardness: 'soft', userRequested: true }); // prettier-ignore
  for (const raw of whole ? [] : clauses) {
    // "start from Bishan": where the day starts, not a stop.
    if (
      from &&
      start &&
      raw.replace(/^(?:we are |i am |we're |i'm )?(?:coming |all )?from\s+/, '').trim() ===
        from[1]!.trim()
    )
      continue;
    if (from && start && /^(?:start(?:ing)?|leav(?:e|ing)|meet(?:ing)?)\b/.test(raw)) {
      if (raw.replace(/^\w+\s+(?:up\s+)?(?:from|at|in)\s+/, '').trim() === from[1]!.trim())
        continue;
    }
    // The start clause ("design me a day out from Toh Guan") is not a stop unless it also asks for one.
    const c = raw.replace(
      /^(?:design|plan|make|create|build)\s+(?:me\s+|us\s+)?(?:a\s+)?(?:fun\s+)?(?:day|day out|outing|afternoon|evening|night|itinerary|hangout)?\s*/,
      '',
    );
    const time = clauseTime(c);
    let where = clauseContainer(c, malls);
    // "dinner nearby": a short walk from the stop before it.
    const last = slots.at(-1)?.container;
    if (!where && last && /\b(nearby|close by|around there|near there)\b/.test(c)) {
      const name =
        last.kind === 'venue_set' ? last.names[0]! : last.kind === 'radius' ? null : last.name;
      if (name)
        where = {
          container: { kind: 'near', name, meters: NEAR_M },
          hardness: 'hard',
          text: 'nearby',
        };
    }
    // "an arcade at Jem, then a movie there": the same place, and just as firm.
    const beforeIt = slots.at(-1);
    if (
      !where &&
      last &&
      /(?<!\b(?:is|are|get|go|over|out|been) )\bthere\b(?! (?:is|are|was)\b)|\bsame (?:place|mall)\b/.test(
        c,
      )
    )
      // prettier-ignore
      where = { container: last, hardness: beforeIt!.containerHardness, text: 'there' };
    const softener = SOFTENER.exec(c);
    const dishOrCuisine = DISH.test(c) || CUISINES.some(([re]) => re.test(c));
    // "maybe dinner at Jem" softens the place; "ideally thai in Bishan" softens only the Thai.
    if (where && softener?.index === 0 && !dishOrCuisine) where = { ...where, hardness: 'soft' };
    const own = ownWords(c, where?.text ?? null);
    // "A bbq place" and "halal bbq" are somewhere to eat; "bbq" alone may be the pits by the beach.
    const grill =
      /\b(?:bbq|barbe[cq]ue)\b/.test(c) &&
      !/\bpits?\b/.test(c) &&
      (/\b(?:place|restaurant|buffet|eat|food|lunch|dinner|supper)\b/.test(c) ||
        dietary.length > 0);
    const dish = DISH.exec(c)?.[1] ?? (grill ? 'bbq' : undefined);
    const lean = leanOf(c);
    const base = {
      id: slotId(),
      order: slots.length,
      containerHardness: where?.hardness ?? ('soft' as Hardness),
      ...(where ? { container: where.container } : {}),
      ...(time ? { time } : {}),
      userRequested: true as const,
      ...(lean.length ? { lean } : {}),
    };
    if (!where && /\b(nearby|close by)\b/.test(c)) nearNext.add(base.id);
    saidAs.set(base.id, raw);
    const bare = (where ? c.replace(where.text, ' ') : c).replace(/\s+/g, ' ').trim();
    // Beside other stops, "we are tired" is how they are; "somewhere quiet" is a stop.
    if (
      (clauses.length === 1 ||
        /\b(?:some|any)(?:where|thing|place)\b|\b(?:place|spot)\b/.test(bare)) &&
      feelingIn(bare)
    ) {
      slots.push({ ...base, ...mood(bare) });
      continue;
    }
    const cuisine = [...new Set(CUISINES.filter(([re]) => re.test(c)).map(([, v]) => v))];
    const meal = mealOf(c);
    if (
      time?.notBefore &&
      time.notBefore >= '08:00' &&
      time.notBefore < '12:00' &&
      !/\b(am|morning|breakfast|brunch)\b|\d\s*a\.?m/.test(c) &&
      slots.some((o) => o.mealType === 'dinner') &&
      (MOVIE.test(c) || FIXED.test(c))
    ) {
      // "italian dinner, movie after 9": 9pm.
      const [h, m] = time.notBefore.split(':');
      time.notBefore = `${Number(h) + 12}:${m}`;
    }
    if (MOVIE.test(c) && !/\b(movie|film) (?:snack|night in)\b/.test(c)) {
      const title = movieTitle(c);
      slots.push({ ...base, kind: 'movie', ...(title ? { title } : {}) });
      continue;
    }
    if (FIXED.test(c) && time) {
      slots.push({ ...base, kind: 'fixed', title: titleCase(FIXED_NAME.exec(c)![0]) });
      continue;
    }
    if (
      cuisine.length ||
      dish ||
      meal.mealType ||
      /\b(eat|food|makan|restaurant|buffet|place to eat|bite)\b/.test(c)
    ) {
      const isDessert = meal.mealType === 'dessert' || meal.mealType === 'snack';
      const activity = ACTIVITIES.find(([re]) => re.test(c));
      if (!isDessert && activity && !cuisine.length && !dish && !meal.mealType) {
        slots.push({ ...base, kind: 'activity', title: activity[1] });
        continue;
      }
      // "ethiopian dinner", "hot soup": a kind of food outside the lists above is still what was
      // asked for, so the venue has to be linked to it.
      const other =
        !cuisine.length && !dish && !isDessert && own && !writtenAsName(own.phrase, text)
          ? own.phrase
              .split(' ')
              .filter((w) => !NOISE.has(w) && !MEAL_WORD.test(w) && !/^\W*\d/.test(w))
              .join(' ')
          : '';
      slots.push({
        ...base,
        kind: 'meal',
        ...(cuisine.length ? { cuisine } : {}),
        ...(dish || other ? { dish: (dish ?? other).replace(/^boba$/, 'bubble tea') } : {}),
        ...(softener &&
        !/^\s*(?:in|at|near|around)\b/.test(c.slice(softener.index + softener[0].length))
          ? { softWhat: true }
          : {}),
        ...(own && writtenAsName(own.phrase, text) && !cuisine.length && !dish && !meal.mealType
          ? { venue: titleCase(own.phrase) }
          : {}),
        ...(meal.mealType ? { mealType: meal.mealType } : {}),
        ...(meal.mealModifier ? { mealModifier: meal.mealModifier } : {}),
      });
      continue;
    }
    const activity = ACTIVITIES.find(([re]) => re.test(c));
    if (activity) {
      const more =
        own && own.phrase !== activity[1].toLowerCase() && !phraseIn(own.phrase, activity[1]);
      // "thrift shopping" says more than "Shopping" when the table knows both.
      const own2 = own && proofFor(own.phrase);
      const better = own2 && own2 !== proofFor(activity[1]) && !IDEA.test(activity[1]);
      slots.push({
        ...base,
        kind: 'activity',
        title: better ? titleCase(own.phrase) : activity[1],
        ...(more && writtenAsName(own.phrase, text) ? { venue: titleCase(own.phrase) } : {}),
        ...(more || (own && own.phrase !== activity[1].toLowerCase())
          ? { query: own!.phrase }
          : {}),
      });
      continue;
    }
    if (/\b(rest|chill out|relax|break|nap)\b/.test(c) && slots.length > 0) {
      slots.push({ ...base, kind: 'rest', title: 'Free time' });
      continue;
    }
    // Anything else they asked for, in their own words: "find a thrift shop in bugis".
    if (
      own &&
      (own.asked ||
        (!time && loose(own.phrase)) ||
        asksForEvent({ ...base, kind: 'activity', title: own.phrase }) ||
        (!time && !isArea(own.phrase) && proofFor(own.phrase))) &&
      !/^(?:i'?m|we'?re|i am|we are|there|it'?s|my|our|no |not |don'?t)\b/.test(c)
    ) {
      if (from && own.phrase.includes(from[1]!.trim())) continue;
      // "Cheap eats" is a thing of its own, and "eats" is not.
      const said = wishOf(bare)?.known && !wishOf(own.phrase)?.known ? bare : own.phrase;
      slots.push({
        ...base,
        kind: 'activity',
        title: titleCase(said),
        query: said,
        ...(writtenAsName(own.phrase, text) ? { venue: titleCase(own.phrase) } : {}),
      });
    } else if (own && (time || isArea(own.phrase) || matchMall(own.phrase, malls)) && !from) {
      // "gardens by the bay at 10am": a place with a time is a visit.
      slots.push({
        ...base,
        kind: 'activity',
        title: titleCase(own.phrase),
        venue: titleCase(own.phrase),
      });
    }
  }

  // "dinner, a movie and karaoke between 6pm and 7pm": said last, the window holds the whole
  // outing; said with one stop, only that stop.
  const window = new RegExp(String.raw`\bbetween\s+${CLOCK}\s+(?:and|to|-)\s+${CLOCK}`).exec(t);
  const opens = window && parseClock(window[1]!);
  const closes = window && parseClock(window[2]!);
  const timed = slots.findIndex((s) => /\bbetween\s+\d/.test(saidAs.get(s.id) ?? ''));
  if (opens && closes && opens < closes && timed >= 0)
    for (const s of timed === slots.length - 1 ? slots.filter((x) => !x.time) : [slots[timed]!])
      s.time = { ...s.time, notBefore: opens, notAfter: closes };

  // "a seafood dinner nearby, then a movie at VivoCity": near the next place named. "Lunch and a
  // museum near Bras Basah": the place most likely covers both, so it is preferred for the lunch.
  for (const s of slots) {
    if (s.container) continue;
    const next = slots.find((o) => o.order > s.order && o.container)?.container;
    if (!next) continue;
    if (nearNext.has(s.id) && next.kind !== 'radius') {
      const name = next.kind === 'venue_set' ? next.names[0]! : next.name;
      s.container = { kind: 'near', name, meters: NEAR_M };
      s.containerHardness = 'hard';
    } else if (t.includes(`${saidAs.get(s.id)} and `)) {
      s.container = next;
      s.containerHardness = 'soft';
    }
  }

  // "lunch and dinner at Jem, korean then western": bare cuisine clauses fill earlier meals in order.
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    if (s.kind !== 'meal' || s.mealType || !(s.cuisine || s.dish) || s.container || s.time)
      continue;
    const target = slots.find(
      (o) => o !== s && o.kind === 'meal' && !o.cuisine && !o.dish && o.order < s.order,
    );
    if (!target) continue;
    if (s.cuisine) target.cuisine = s.cuisine;
    if (s.dish) target.dish = s.dish;
    slots.splice(i, 1);
    i--;
  }
  slots.forEach((s, k) => (s.order = k));

  byTheClock(slots);

  // Meals with no type: the first is lunch, a later one dinner (a meal after a 3pm+ stop is dinner).
  let mealsSeen = 0;
  for (const s of slots) {
    if (s.kind !== 'meal') continue;
    if (!s.mealType) {
      const typedDinnerLater = slots.some((o) => o.order > s.order && o.mealType === 'dinner');
      // A stop before it that ends at 15:00 or later (a film from 1pm ends around 3:45pm).
      const prevLate = slots.some((o) => {
        const from = o.time?.notBefore ?? o.time?.target;
        if (o.order >= s.order || !from) return false;
        const [h, m] = from.split(':').map(Number) as [number, number];
        const length = o.kind === 'movie' ? 165 : o.kind === 'fixed' ? 120 : 0;
        return h * 60 + m + length >= 15 * 60;
      });
      const own = s.time?.target ?? s.time?.notBefore;
      s.mealType = own
        ? own < '10:30' ? 'breakfast' : own < '16:00' ? 'lunch' : 'dinner'
        : prevLate || (mealsSeen > 0 && !typedDinnerLater) ? 'dinner' : 'lunch'; // prettier-ignore
    }
    mealsSeen++;
  }
  // "a movie after 1 and korean lunch": a lunch with no time of its own goes before a stop that
  // cannot start until the afternoon.
  for (const s of [...slots]) {
    if (s.kind !== 'meal' || !(s.mealType === 'lunch' || s.mealType === 'breakfast') || s.time)
      continue;
    const blocker = slots.find(
      (o) => o.order < s.order && o.time?.notBefore && o.time.notBefore >= '13:00',
    );
    if (!blocker) continue;
    slots.splice(slots.indexOf(s), 1);
    slots.splice(slots.indexOf(blocker), 0, s);
    slots.forEach((x, k) => (x.order = k));
  }

  // A stop with no place of its own, between stops in the same malls, stays in that cluster (soft).
  // Malls only: a library after lunch at a hawker centre is near it, not inside it.
  for (const s of slots) {
    if (s.container) continue;
    const near = slots.find(
      (o) =>
        o.container?.kind === 'venue_set' &&
        o.container.names.every((n) => matchMall(n, malls)) &&
        Math.abs(o.order - s.order) === 1,
    );
    if (near?.container) {
      s.container = near.container;
      s.containerHardness = 'soft';
    }
  }

  const date = parseDate(t, today);
  const missing: Requirements['missing'] = [];
  if (!date) missing.push('date');
  if (!start) missing.push('start');
  if (!group) missing.push('group');
  // Only "things to do" and no stop of its own: open to ideas, in the place they named.
  const onlyIdeas = slots.every((s) => IDEA.test(s.title ?? '') && !feelingIn(s.query ?? ''));
  const ideasAt = onlyIdeas
    ? (slots[0]?.container ?? clauseContainer(t, malls)?.container)
    : undefined;
  if (onlyIdeas) slots.length = 0;
  const openEnded = slots.length === 0;

  return requirementsSchema.parse({
    ...(dietary.length ? { dietary } : {}),
    ...(wheelchair ? { wheelchair } : {}),
    ...(date ? { date } : {}),
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
    ...(startTime ? { startTime } : {}),
    ...(group ? { group } : {}),
    ...(budgetPerPerson ? { budgetPerPerson } : {}),
    transport,
    slots,
    softPrefs,
    missing,
    openEnded,
    ...(ideasAt ? { ideasAt } : {}),
    rainy,
  });
}

/**
 * The one question the planner may ask: the date, and only when a showtime or fixed time depends on
 * it. Run unattended, the caller uses `defaultDate` (next Saturday) and says so.
 */
export function questionFor(req: Requirements, now: Date): Question | null {
  if (req.date) return null;
  if (!req.slots.some((s) => s.kind === 'movie' || s.kind === 'fixed')) return null;
  const today = sgDateOf(now);
  const sat = nextWeekday(today, 6, true);
  return {
    field: 'date',
    text: 'Which date?',
    quickAnswers: [
      { label: 'Today', value: today },
      { label: 'Tomorrow', value: addDays(today, 1) },
      { label: 'This Saturday', value: sat },
      { label: 'Sunday', value: addDays(sat, 1) },
    ],
  };
}

/** Next Saturday (a week away when today is Saturday): the unattended default. */
export const defaultDate = (now: Date): string => nextWeekday(sgDateOf(now), 6);
