// GENERATED from packages/shared/src/context.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Context: is this right for us, at that time? (ADR-064). Every fact has a value, a source and a
 * date. Sources, in order: an official page, something calculated (sunset, public holidays, the
 * forecast), people who have been, then the kind of place. Crowds, booking rules and prices are
 * never guessed. Pure functions, shared by the planner, the plan page and Explore.
 */

/** The 20 things that can help someone decide. */
export const CONTEXT_KEYS = [
  'sun',
  'day_or_night',
  'weekday_or_weekend',
  'weather',
  'crowd',
  'solo_or_group',
  'dates_or_friends',
  'indoor_or_outdoor',
  'free_or_paid',
  'short_or_long',
  'beginner_or_advanced',
  'walk_in_or_book',
  'festive',
  'photos_or_views',
  'relaxing_or_active',
  'family_or_adults',
  'alone_or_nearby',
  'time_of_day',
  'budget_or_premium',
  'quick_or_whole_outing',
] as const;
export type ContextKey = (typeof CONTEXT_KEYS)[number];

export type FactSource = 'official' | 'calculated' | 'people' | 'place_type';
export type Fact = {
  key: ContextKey;
  value: string;
  /** As a friend would say it. */
  text: string;
  source: FactSource;
  sourceName: string;
  sourceUrl: string | null;
  /** The day it was true or last checked, YYYY-MM-DD. */
  asOf: string;
};

const HOLIDAY_SOURCE = 'https://data.gov.sg/collections/691/view';
const CLIMATE_SOURCE = 'https://www.weather.gov.sg/climate-climate-of-singapore/';
const HOLIDAYS_CHECKED = '2026-12-25';
const CLIMATE_CHECKED = '2026-12-25';

/** Public holidays, Ministry of Manpower through data.gov.sg. Add a year when it is announced. */
export const PUBLIC_HOLIDAYS: Readonly<Record<string, string>> = {
  '2026-01-01': 'New Year’s Day',
  '2026-02-17': 'Chinese New Year',
  '2026-02-18': 'Chinese New Year',
  '2026-03-21': 'Hari Raya Puasa',
  '2026-04-03': 'Good Friday',
  '2026-05-01': 'Labour Day',
  '2026-05-27': 'Hari Raya Haji',
  '2026-05-31': 'Vesak Day',
  '2026-06-01': 'Vesak Day (observed)',
  '2026-08-09': 'National Day',
  '2026-08-10': 'National Day (observed)',
  '2026-11-08': 'Deepavali',
  '2026-11-09': 'Deepavali (observed)',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': 'New Year’s Day',
  '2027-02-06': 'Chinese New Year',
  '2027-02-07': 'Chinese New Year',
  '2027-02-08': 'Chinese New Year (observed)',
  '2027-03-10': 'Hari Raya Puasa',
  '2027-03-26': 'Good Friday',
  '2027-05-01': 'Labour Day',
  '2027-05-17': 'Hari Raya Haji',
  '2027-05-20': 'Vesak Day',
  '2027-08-09': 'National Day',
  '2027-10-28': 'Deepavali',
  '2027-12-25': 'Christmas Day',
};

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(Math.round(min) % 60)}`;
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** "19:05" as "7:05 pm". */
export function clock12(t: string): string {
  const h = Number(t.slice(0, 2));
  const m = t.slice(3, 5);
  return `${h % 12 || 12}${m === '00' ? '' : `:${m}`} ${h % 24 < 12 ? 'am' : 'pm'}`;
}

/** Sunrise and sunset in Singapore time, to about a minute (NOAA's general solar equations). */
export function sunTimes(
  date: string,
  lat = 1.3521,
  lng = 103.8198,
): { rise: string; set: string } {
  const start = Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`);
  const day = (Date.parse(`${date}T00:00:00Z`) - start) / 86_400_000;
  const g = ((2 * Math.PI) / 365) * day;
  const eq =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const rad = Math.PI / 180;
  const ha =
    Math.acos(
      Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) -
        Math.tan(lat * rad) * Math.tan(decl),
    ) / rad;
  const noon = 720 - 4 * lng - eq + 480;
  return { rise: hhmm(Math.round(noon - 4 * ha)), set: hhmm(Math.round(noon + 4 * ha)) };
}

/** What the season is usually like, for days no forecast reaches yet. Never called a forecast. */
export function seasonOf(date: string): { name: string; usually: string; wet: boolean } {
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  if (m === 12 || m === 1)
    return {
      name: 'the wet part of the Northeast Monsoon',
      usually: 'often rainy, sometimes for days at a time',
      wet: true,
    };
  if (m === 2 || (m === 3 && d <= 15))
    return {
      name: 'the dry part of the Northeast Monsoon',
      usually: 'usually drier and breezier',
      wet: false,
    };
  if (m >= 6 && m <= 9)
    return {
      name: 'the Southwest Monsoon',
      usually: 'usually showery, with short storms before midday now and then',
      wet: false,
    };
  return {
    name: 'the season between monsoons',
    usually: 'usually hot, with thunderstorms in the afternoon',
    wet: true,
  };
}

export type Forecast = { text: string; wet: boolean; sourceUrl: string; fetchedAt: string };

/** The part of the day a wet forecast names, in minutes. The whole day when it names none. */
export function wetWindow(f: Pick<Forecast, 'text' | 'wet'> | null | undefined): {
  from: number;
  to: number;
  words: string;
} | null {
  if (!f?.wet) return null;
  const t = f.text.toLowerCase();
  const has = (w: RegExp) => w.test(t);
  if (has(/late morning/)) return { from: 600, to: has(/afternoon/) ? 960 : 780, words: has(/afternoon/) ? 'from late morning into the afternoon' : 'in the late morning' }; // prettier-ignore
  if (has(/morning/) && has(/afternoon/)) return { from: 360, to: 1080, words: 'through the morning and afternoon' }; // prettier-ignore
  if (has(/late afternoon/)) return { from: 900, to: 1140, words: 'in the late afternoon' };
  if (has(/afternoon/) && has(/evening|night/)) return { from: 720, to: 1440, words: 'from the afternoon into the evening' }; // prettier-ignore
  if (has(/afternoon/)) return { from: 720, to: 1080, words: 'in the afternoon' };
  if (has(/morning/)) return { from: 360, to: 720, words: 'in the morning' };
  if (has(/evening|night/)) return { from: 1080, to: 1440, words: 'in the evening' };
  return { from: 0, to: 1440, words: 'during the day' };
}

const OUTSIDE =
  /\b(park|beach|nature|picnic|cycling|cycle|playground|zoo|walk|hike|hiking|trail|garden|gardens|reservoir|kayak\w*|sup|paddle\w*|island|farm|wetland|coast|outdoor|stargazing|campsite|camping|boardwalk|jetty|quarry|safari|stand[- ]up paddling)\b/i;
const INSIDE =
  /\b(indoor|cafe|café|museum|mall|library|cinema|restaurant|studio|arcade|car ?park)\b/i;

type Setting = {
  name?: string;
  title?: string | null;
  category?: string | null;
  tags?: readonly string[];
  indoor?: boolean | null;
};

/** From our own record when we have one, else from the kind of place. Null: cannot tell. */
function outdoors(p: Setting): boolean | null {
  if (p.indoor != null) return !p.indoor;
  if (p.category === 'park') return true;
  if (p.category && ['restaurant', 'cafe', 'cinema', 'shopping', 'library', 'museum'].includes(p.category)) return false; // prettier-ignore
  const words = [p.title ?? '', ...(p.tags ?? []).map((t) => t.replace(/_/g, ' '))].join(' ');
  if (INSIDE.test(words) || INSIDE.test(p.name ?? '')) return false;
  return OUTSIDE.test(words) || OUTSIDE.test(p.name ?? '') ? true : null;
}

export const isOutdoors = (p: Setting): boolean => outdoors(p) === true;

/** Answers from people who have been. Only ever counts, and only once three agree. */
export const PEOPLE_QUESTIONS = ['crowded', 'queue', 'booked'] as const;
export type PeopleQuestion = (typeof PEOPLE_QUESTIONS)[number];
export type PeopleSay = {
  question: PeopleQuestion;
  weekend: boolean;
  yes: number;
  people: number;
  /** The latest answer's day. */
  asOf: string;
};
export const PEOPLE_AGREE = 3;
export const QUEUE_MINUTES = 15;

/** Three people the same way, and at least twice as many as say otherwise. */
export function agreed(s: Pick<PeopleSay, 'yes' | 'people'>): boolean | null {
  const no = s.people - s.yes;
  if (s.yes >= PEOPLE_AGREE && s.yes >= no * 2) return true;
  if (no >= PEOPLE_AGREE && no >= s.yes * 2) return false;
  return null;
}

export const isWeekend = (date: string): boolean =>
  [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay()) || date in PUBLIC_HOLIDAYS;

export function peopleFacts(say: readonly PeopleSay[], date: string): Fact[] {
  const weekend = isWeekend(date);
  const when = weekend ? 'on weekends' : 'on weekdays';
  return say.flatMap((s): Fact[] => {
    if (s.weekend !== weekend) return [];
    const a = agreed(s);
    if (a === null) return [];
    const said = {
      crowded: ['crowd', a ? 'busy' : 'quiet', `People say it’s usually ${a ? 'busy' : 'quiet'} ${when}`], // prettier-ignore
      queue: ['crowd', a ? 'queue' : 'no queue', a ? `People say there’s usually a queue ${when}` : `People say you can walk straight in ${when}`], // prettier-ignore
      booked: ['walk_in_or_book', a ? 'book' : 'walk in', a ? 'People say to book ahead' : 'People say you can just walk in'], // prettier-ignore
    }[s.question] as [ContextKey, string, string];
    return [
      {
        key: said[0],
        value: said[1],
        text: said[2],
        source: 'people',
        sourceName: `${s.people} people who’ve been`,
        sourceUrl: null,
        asOf: s.asOf,
      },
    ];
  });
}

/** One stop, as context sees it. */
export type ContextStop = {
  id: string;
  name: string;
  start: string;
  end: string;
  kind?: string | null;
  title?: string | null;
  category?: string | null;
  tags?: readonly string[];
  indoor?: boolean | null;
  closes?: string | null;
  say?: readonly PeopleSay[];
};

type Ranked = Fact & { weight: number };

const names = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

/**
 * "Worth knowing": at most three facts, and only those that matter to this plan. Sunset matters to
 * a beach at 6 pm and says nothing about a museum at noon.
 */
export function worthKnowing(input: {
  date: string;
  today: string;
  stops: readonly ContextStop[];
  forecast?: Forecast | null;
  /** What the planner already changed because of the weather, in words. */
  movedFor?: string | null;
}): Fact[] {
  const { date, today, stops, forecast } = input;
  if (!stops.length) return [];
  const out: Ranked[] = [];
  const outside = stops.filter((s) => isOutdoors(s));
  const wet = wetWindow(forecast);
  if (forecast && wet) {
    const rained = outside.filter((s) => mins(s.start) < wet.to && mins(s.end) > wet.from);
    const text = input.movedFor
      ? input.movedFor
      : rained.length
        ? `Showers are forecast ${wet.words}, and ${names(rained.map((s) => s.name))} ${rained.length > 1 ? 'are' : 'is'} outdoors. Bring an umbrella and check the sky before you go.`
        : outside.length
          ? `Showers are forecast ${wet.words}. Your outdoor stop is outside those hours.`
          : stops.some((s) => outdoors(s) === null)
            ? `Showers are forecast ${wet.words}. Bring an umbrella for the way there.`
            : `Showers are forecast ${wet.words}. Your stops are indoors, so it’s only the walk between them.`;
    out.push({
      key: 'weather',
      value: forecast.text,
      text,
      source: 'official',
      sourceName: 'Meteorological Service Singapore',
      sourceUrl: forecast.sourceUrl,
      asOf: forecast.fetchedAt.slice(0, 10),
      weight: input.movedFor || rained.length ? 100 : 55,
    });
  }
  const daysAhead = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  if (!forecast && daysAhead > 0 && outside.length) {
    const s = seasonOf(date);
    out.push({
      key: 'weather',
      value: s.name,
      // Four days are forecast, so a near day without one means it did not load.
      text: `${daysAhead > 4 ? 'Too far off for a forecast.' : 'We couldn’t load the forecast.'} This is ${s.name}: ${s.usually}. ${daysAhead > 4 ? 'Look again a few days before.' : 'Check the sky before you go.'}`,
      source: 'official',
      sourceName: 'Meteorological Service Singapore, climate',
      sourceUrl: CLIMATE_SOURCE,
      asOf: CLIMATE_CHECKED,
      weight: 60,
    });
  }
  const sun = sunTimes(date);
  const set = mins(sun.set);
  const sunset = (text: string, weight: number) =>
    out.push({
      key: 'sun',
      value: sun.set,
      text,
      source: 'calculated',
      sourceName: 'Worked out from the date',
      sourceUrl: null,
      asOf: date,
      weight,
    });
  const at = outside.find((s) => mins(s.start) <= set && mins(s.end) >= set - 20);
  const before = outside.find((s) => mins(s.end) < set - 20 && mins(s.end) >= set - 90);
  const after = outside.find((s) => mins(s.start) > set);
  const about = `Sunset is about ${clock12(sun.set)}`;
  if (at) sunset(`${about}, so you’ll catch it at ${at.name}.`, 85);
  else if (after) sunset(`${about}, so it will be dark at ${after.name}.`, 80);
  else if (before)
    sunset(`${about}. Stay a little longer at ${before.name} and you’ll catch it.`, 75);
  const holiday = PUBLIC_HOLIDAYS[date];
  if (holiday)
    out.push({
      key: 'festive',
      value: holiday,
      text: `It’s ${holiday}, a public holiday. Hours can be different, so check before you go.`,
      source: 'official',
      sourceName: 'Ministry of Manpower, data.gov.sg',
      sourceUrl: HOLIDAY_SOURCE,
      asOf: HOLIDAYS_CHECKED,
      weight: 78,
    });
  for (const s of stops) {
    if (s.closes && s.closes > s.end && mins(s.closes) - mins(s.end) <= 45)
      out.push({
        key: 'time_of_day',
        value: s.closes,
        text: `${s.name} closes at ${clock12(s.closes)}, so don’t start late.`,
        source: 'official',
        sourceName: 'Its listed hours',
        sourceUrl: null,
        asOf: today,
        weight: 82,
      });
    for (const f of peopleFacts(s.say ?? [], date))
      out.push({
        ...f,
        text: `${s.name}: ${f.text[0]!.toLowerCase()}${f.text.slice(1)}${f.value === 'queue' ? `, so we left ${QUEUE_MINUTES} more minutes` : ''}.`,
        weight: f.value === 'quiet' || f.value === 'no queue' || f.value === 'walk in' ? 50 : 90,
      });
  }
  const noon = outside.find((s) => mins(s.start) < 15 * 60 && mins(s.end) > 12 * 60);
  if (noon && !wet)
    out.push({
      key: 'day_or_night',
      value: 'midday',
      text: `${noon.name} is outdoors in the middle of the day. Bring water and something for the sun.`,
      source: 'place_type',
      sourceName: 'An outdoor place at midday',
      sourceUrl: null,
      asOf: today,
      weight: 45,
    });
  return out
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map(({ weight: _, ...f }) => f);
}

export type BringItem = { key: string; label: string; why: string };

/** Only what this plan needs. Nothing generic, nothing guessed about a venue's rules. */
export function thingsToBring(input: {
  date: string;
  stops: readonly (ContextStop & { booked?: boolean; studentPrice?: boolean })[];
  forecast?: Forecast | null;
}): BringItem[] {
  const out = new Map<string, BringItem>();
  const add = (key: string, label: string, why: string) => {
    if (!out.has(key)) out.set(key, { key, label, why });
  };
  const outside = input.stops.filter((s) => isOutdoors(s));
  if (input.forecast?.wet) add('umbrella', 'Umbrella', 'Showers are forecast');
  else if (!input.forecast && outside.length && seasonOf(input.date).wet)
    add('umbrella', 'Umbrella', 'Often wet at this time of year');
  for (const s of input.stops) {
    const w =
      `${s.title ?? ''} ${s.name} ${(s.tags ?? []).join(' ').replace(/_/g, ' ')}`.toLowerCase();
    const has = (r: RegExp) => r.test(w);
    if (s.kind === 'movie') add('tickets', 'Movie tickets', s.name);
    else if (has(/\b(workshop|class|escape room|course)\b/) || s.booked)
      add('booking', 'Booking confirmation, if you booked', s.name);
    if (s.kind === 'meal') continue;
    if (has(/\b(bowling|climb\w*|boulder\w*|ice skat\w*|trampoline|indoor playground|roller)\b/))
      add('socks', 'Socks', s.name);
    if (has(/\bice skat\w*/)) add('warm', 'A jacket and gloves', s.name);
    if (has(/\b(swim\w*|water ?park|snorkel\w*|kayak\w*|paddle\w*|wakeboard\w*|surf\w*)\b/))
      add('swim', 'Swimwear and a towel', s.name);
    else if (has(/\bbeach\b/)) add('swim', 'Swimwear and a towel, if you’ll go in', s.name);
    if (has(/\b(hik\w*|trail|nature|reserve|walk)\b/)) add('shoes', 'Comfortable shoes', s.name);
    if (has(/\bpicnic\b/)) add('mat', 'A mat and a bag for rubbish', s.name);
    if (has(/\b(library|study)\b/)) add('study', 'Headphones and a charger', s.name);
    if (s.studentPrice) add('student', 'Student card', `${s.name} lists a student price`);
  }
  if (outside.some((s) => mins(s.start) < 17 * 60)) {
    add('water', 'Water', outside[0]!.name);
    if (!input.forecast?.wet) add('sun', 'Sunscreen or a cap', outside[0]!.name);
  }
  return [...out.values()].slice(0, 8);
}

/** Explore: a place's own best moment, when there is one to state. */
export function goodNow(
  p: Parameters<typeof isOutdoors>[0],
  now: Date,
  forecast?: Forecast | null,
): 'Good now' | 'Best after 6 pm' | null {
  if (!isOutdoors(p)) return null;
  const sg = new Date(now.getTime() + 8 * 3_600_000).toISOString();
  const t = Number(sg.slice(11, 13)) * 60 + Number(sg.slice(14, 16));
  const wet = wetWindow(forecast);
  if (wet && t >= wet.from && t < wet.to) return null;
  const set = mins(sunTimes(sg.slice(0, 10)).set);
  if (t >= 10 * 60 && t < 16 * 60) return 'Best after 6 pm';
  return (t >= 7 * 60 && t < 10 * 60) || (t >= 16 * 60 && t < set) ? 'Good now' : null;
}
