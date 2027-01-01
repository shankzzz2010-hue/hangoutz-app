// GENERATED from packages/shared/src/aiplanner/steps.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * steps: a day written as rows ("run · Jurong Lake Gardens", "McDonald's", "a movie", "Korean food").
 * Each row is read on its own, so one never swallows another, and the day runs in the order typed:
 * the first row is activity 1 (ADR-078). Nothing is added, dropped or swapped (ADR-071).
 */
import { MALLS } from './mallData.ts';
import { activityOf } from '../activities.ts';
import { readNotes } from '../facilities.ts';
import { matchMall } from './resolve.ts';
import { leanOf, parseRules, withoutParticles } from './parse.ts';
import { feelingIn } from './sought.ts';
import { proofFor } from './what.ts';
import { endMinutes, toHHMM } from './time.ts';
import type { MallRecord, MealType, Requirements, Slot } from './types.ts';

export type Step = {
  what: string;
  where?: string | null;
  /** "Outdoors, with showers": see facilities.ts. */
  note?: string | null;
};
export type DayFrame = {
  startTime?: string | null;
  endTime?: string | null;
  budget?: number | null;
  budgetFrom?: number | null;
  group?: number | null;
};
export const MAX_STEPS = 8;

/** Doing it there means the place itself: a run in a park is at the park, not at "a run shop". */
const AT_THE_PLACE =
  /^(?:(?:a|go(?: for)?(?: a)?|for a)\s+)?(run(?:ning)?|jog(?:ging)?|walk(?:ing)?|stroll|cycle|cycling|bike|picnic|hike|hiking|kite flying|sunset|sunrise|explore|visit|chill|hang ?out|photos?)\b(?:\s+(?:at|in|around|to|along))?\s*/i;
/** Food chains people name on their own. Any other name still works with "Where". */
const FOOD_CHAIN =
  /\b(mc ?donald'?s?|mac'?s|maccas|kfc|burger king|mos burger|subway|jollibee|popeyes|texas chicken|shake shack|five guys|carl'?s jr|wingstop|pizza hut|domino'?s|saizeriya|hai ?di ?lao|din tai fung|astons|collin'?s|swensen'?s|sushiro|genki sushi|sushi express|ichiran|ajisen|putien|crystal jade|paradise dynasty|jumbo|long john silver'?s|stuff'?d|nando'?s|marche|encik tan|old chang kee|ya kun|toast box)\b/i;
const SAID_MEAL = /\b(breakfast|brunch|lunch|dinner|supper|dessert|snack|tea)\b/i;
const OUTSIDE =
  /\b(run(ning)?|jog(ging)?|walk|hik(e|ing)|cycl(e|ing)|picnic|parks?|gardens?|beach|kayak\w*|nature|reservoir|farm|kite|stroll)\b/i;

/** Any one of these will do, so it is a kind of place and not a name. */
const GENERIC =
  /^(?:park|beach|garden|nature reserve|reservoir|mall|museum|cafe|library|trail|gym|market|hawker centre)$/i;
/** Eating words stay meals, so they land at mealtimes. */
const MEALS = new Set(['brunch', 'hawker', 'supper', 'eating_out', 'desserts', 'bubble_tea']);
const WHOLE_MEAL = /^(?:a |an |some )?(?:brunch|breakfast|suppers?|desserts?|bubble tea|boba)$/i;
const ON_FOOT = /^(run|running|jog|jogging|walk|walking|stroll|picnic|kite flying)$/i;

const named = (s: string) =>
  /^mac'?s$|^maccas$|^mc ?donald/i.test(s)
    ? 'McDonald’s'
    : s.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());

function slotsOf(step: Step, now: Date, malls: readonly MallRecord[]): Slot[] {
  const what = withoutParticles(step.what.trim().replace(/\s+/g, ' '));
  let where = withoutParticles(step.where?.trim().replace(/\s+/g, ' ') || '');
  if (feelingIn(what)) return parseRules(where ? `${what} at ${where}` : what, now, malls).slots;
  const act = AT_THE_PLACE.exec(what);
  const rest = act ? what.slice(act[0].length).trim() : '';
  const verb = act ? act[1]![0]!.toUpperCase() + act[1]!.slice(1).toLowerCase() : '';
  // "a walk in a park", "beach picnic": any park will do. "run jurong lake gardens": that one.
  const place = where || rest;
  const plain = place.replace(/^(?:a|an|the|any|some)\s+/i, '');
  // "Run" with no place: parks, tracks and gyms, wherever they are. A note narrows it.
  if (act && !place && /^(?:run|jog)/i.test(verb))
    return [
      {
        id: 'x',
        order: 0,
        kind: 'activity',
        title: 'Run',
        query: 'run',
        activity: 'running',
        containerHardness: 'soft',
        userRequested: true,
      },
    ];
  if (act && (GENERIC.test(plain) || (!place && ON_FOOT.test(verb)))) {
    const any = parseRules(plain || 'park', now, malls).slots[0];
    const said = `${verb} in a ${plain || 'park'}`;
    const doing = activityOf(verb)?.activity.key;
    if (any)
      return [
        {
          ...any,
          ...(proofFor(said) ? { title: said } : {}),
          ...(doing ? { activity: doing } : {}),
        },
      ];
  }
  const known = activityOf(what);
  if (act && plain && !(known && !where && !known.where)) {
    if (!where && plain.split(' ').length >= 2) where = plain;
    if (where) {
      const c = parseRules(`${act[1]} at ${where}`, now, malls).slots[0]?.container;
      // A town ("explore Chinatown") is an area to be in; a park or a landmark is the stop itself.
      if (!c || c.kind === 'venue_set' ? !matchMall(where, malls) : OUTSIDE.test(where))
        return [
          {
            id: 'x',
            order: 0,
            kind: 'activity',
            title: `${verb}${/^(visit|explore)$/i.test(verb) ? '' : ' at'} ${named(where)}`.slice(
              0,
              100,
            ),
            venue: named(where).slice(0, 80),
            query: where.slice(0, 80),
            containerHardness: 'soft',
            userRequested: true,
          },
        ];
      if (rest && where === plain) return parseRules(`${act[1]} at ${where}`, now, malls).slots;
    }
  }
  const chain = FOOD_CHAIN.exec(what);
  const by = /\b(?:near|around|in|at|@)\s+(.{3,60})$/i.exec(what)?.[1];
  if (chain && !where && by) where = by;
  if (chain && !SAID_MEAL.test(what)) {
    const brand = named(chain[1]!);
    const at = where ? parseRules(`dinner near ${where}`, now, malls).slots[0]?.container : null;
    return [
      {
        id: 'x',
        order: 0,
        kind: 'meal',
        title: brand,
        venue: brand,
        query: brand,
        ...(at ? { container: at } : {}),
        containerHardness: 'soft',
        userRequested: true,
      },
    ];
  }
  if (known?.where && !where) where = known.where;
  const read = parseRules(where && !known?.where ? `${what} at ${where}` : what, now, malls).slots;
  if (known?.activity.key === 'movies' && read[0]?.kind !== 'movie')
    return parseRules(where ? `a movie at ${where}` : 'a movie', now, malls).slots;
  // "Muay Thai" is not Thai food, and "coffee" is a stop of its own.
  if (known && !MEALS.has(known.activity.key) && read[0]?.kind !== 'movie') {
    const own = read.length === 1 && read[0]!.kind === 'activity' ? read[0]! : null;
    const at = where
      ? (own?.container ?? parseRules(`dinner at ${where}`, now, malls).slots[0]?.container)
      : undefined;
    return [
      {
        id: 'x',
        order: 0,
        kind: 'activity',
        title: own?.title ?? what[0]!.toUpperCase() + what.slice(1, 100),
        query: own?.query ?? what.slice(0, 80),
        activity: known.activity.key,
        ...(at ? { container: at } : {}),
        containerHardness: at ? (own?.containerHardness ?? 'hard') : 'soft',
        userRequested: true,
      },
    ];
  }
  // "Brunch" and "supper" are meals with places of their own; "bingsu" is that dish and no other.
  if (known && WHOLE_MEAL.test(what) && read.length === 1 && read[0]!.kind === 'meal')
    return [{ ...read[0]!, activity: known.activity.key }];
  if (known && /^(desserts|bubble_tea)$/.test(known.activity.key) && read[0]?.kind !== 'meal')
    return [
      {
        id: 'x',
        order: 0,
        kind: 'meal',
        mealType: 'dessert',
        dish: what.toLowerCase().slice(0, 60),
        containerHardness: 'soft',
        userRequested: true,
      },
    ];
  if (read.length) return read;
  return what.length < 2
    ? []
    : [
        {
          id: 'x',
          order: 0,
          kind: 'activity',
          title: what[0]!.toUpperCase() + what.slice(1, 100),
          query: what.slice(0, 80),
          containerHardness: 'soft',
          userRequested: true,
        },
      ];
}

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const at = (s: Slot) => s.time?.target ?? s.time?.notBefore ?? null;

/** When a meal said by name is eaten, to tell a slip ("dinner" typed above "lunch") from a wish. */
const MEAL_AT: Partial<Record<MealType, number>> = { breakfast: 540, lunch: 750, dinner: 1110 };

export function requirementsFromSteps(
  steps: readonly Step[],
  now: Date,
  frame: DayFrame = {},
  malls: readonly MallRecord[] = MALLS,
): Requirements {
  type Row = { slot: Slot; said: string; i: number };
  const typed: Row[] = steps
    .slice(0, MAX_STEPS)
    .flatMap((st) => {
      const { needs, extra } = readNotes(st.note);
      return slotsOf(st, now, malls).map((slot) => ({
        slot: {
          ...slot,
          ...(leanOf(st.what).length ? { lean: leanOf(st.what) } : {}),
          ...(needs.length ? { needs: needs.slice(0, 12) } : {}),
          ...(extra.length ? { extra } : {}),
        },
        said: `${st.what} ${st.where ?? ''}`,
      }));
    })
    .slice(0, MAX_STEPS)
    .map((r, i) => ({ ...r, i }));

  // The order they typed is the order of the day (ADR-078): activity 1 stays first. Only times they
  // named themselves can move a row, and only when those run backwards.
  const fixedAt = (r: Row): number | null => {
    const t = at(r.slot);
    if (t) return mins(t);
    return r.slot.kind === 'meal' && SAID_MEAL.test(r.said)
      ? (MEAL_AT[r.slot.mealType ?? 'snack'] ?? null)
      : null;
  };
  let last = -1;
  const keyed = typed.map((r) => ({ r, key: (last = fixedAt(r) ?? last) }));
  const rows = keyed.sort((a, b) => a.key - b.key || a.r.i - b.r.i).map((x) => x.r);

  // Meals nobody named a time for take the mealtimes left where they stand in the day.
  let from = frame.startTime ? mins(frame.startTime) : 10 * 60;
  const to = frame.endTime ? endMinutes(frame.startTime, frame.endTime) : 22 * 60;
  const light = (m?: MealType) => m === 'dessert' || m === 'snack';
  const isOpen = (r: Row) =>
    r.slot.kind === 'meal' && !light(r.slot.mealType) && !SAID_MEAL.test(r.said) && !at(r.slot);
  const open = rows.filter(isOpen);
  const taken = new Set(rows.filter((r) => !open.includes(r)).map((r) => r.slot.mealType));
  let left = (['breakfast', 'lunch', 'dinner'] as const).filter(
    (m) =>
      !taken.has(m) &&
      (m === 'lunch'
        ? from <= 13 * 60 + 30 && to >= 13 * 60
        : m === 'dinner'
          ? to >= 18 * 60 + 30
          : open.length > 2 && from <= 9 * 60 + 30),
  );
  rows.forEach((r, n) => {
    if (!open.includes(r)) return;
    const before = Math.max(-1, ...rows.slice(0, n).flatMap((x) => fixedAt(x) ?? []));
    const after = Math.min(1e4, ...rows.slice(n + 1).flatMap((x) => fixedAt(x) ?? []));
    const fits = left.filter((m) => MEAL_AT[m]! > before && MEAL_AT[m]! < after);
    // The last thing of the day is dinner; with more to do after it, the next meal of the day.
    const meal = n === rows.length - 1 && n > 0 ? fits.at(-1) : fits[0];
    const only = rows.length === 1 && fits.includes('dinner') ? 'dinner' : meal;
    r.slot = { ...r.slot, mealType: only ?? 'snack' };
    left = left.filter((m) => !only || MEAL_AT[m]! > MEAL_AT[only]!);
  });

  // With dinner and no lunch, a day nobody timed starts in the afternoon instead of leaving a hole.
  const dinner = rows.findIndex((r) => r.slot.mealType === 'dinner');
  const acts = rows.slice(0, Math.max(0, dinner)).filter((r) => r.slot.kind !== 'meal').length;
  const dinnerOnly =
    acts > 0 &&
    !rows.some((r) => ['breakfast', 'lunch'].includes(r.slot.mealType ?? '') || at(r.slot));
  if (!frame.startTime && dinnerOnly) from = Math.max(from, 18 * 60 - acts * 135);
  // "Halal Korean food", or "halal" in a note: it holds for every meal of the day.
  const dietary = [
    ...new Set(steps.flatMap((st) => parseRules(`dinner, ${st.what}, ${st.note ?? ''}`, now, malls).dietary ?? [])), // prettier-ignore
  ];
  const slots = rows.map((r, i) => {
    const { needs, extra, ...slot } = r.slot;
    // Already a rule for the whole day, so it is neither checked again nor searched for as words.
    const kept = needs?.filter((n) => n !== 'vegetarian' || !dietary.length);
    const words = extra?.filter(
      (e) => !/\b(?:halal|vegetarian|vegan)\b/.test(e) || !dietary.length,
    );
    return {
      ...slot,
      ...(kept?.length ? { needs: kept } : {}),
      ...(words?.length ? { extra: words } : {}),
      id: `s${i + 1}`,
      order: i,
    };
  });

  return withFrame(
    {
      transport: 'public',
      slots,
      softPrefs: [],
      missing: [],
      openEnded: slots.length === 0,
      rainy: false,
      ...(slots.length > 1 ? { ordered: true } : {}),
      ...(dietary.length ? { dietary } : {}),
    },
    from > 10 * 60 && !frame.startTime ? { ...frame, startTime: toHHMM(from) } : frame,
  );
}

/** Times, budget and headcount picked on the screen, over whatever the words said. */
export function withFrame(req: Requirements, frame: DayFrame = {}): Requirements {
  return {
    ...req,
    ...(frame.startTime ? { startTime: frame.startTime } : {}),
    ...(frame.endTime ? { endTime: frame.endTime } : {}),
    // "$100 and up" has no top: it only says a treat is welcome.
    ...(frame.budget == null && frame.budgetFrom
      ? { budgetPerPerson: { max: 5000, min: frame.budgetFrom, hard: false } }
      : {}),
    ...(frame.budget != null
      ? {
          budgetPerPerson: {
            max: frame.budget,
            hard: true,
            ...(frame.budgetFrom ? { min: frame.budgetFrom } : {}),
          },
        }
      : {}),
    ...(frame.group ? { group: Math.min(30, Math.max(1, frame.group)) } : {}),
  };
}
