// GENERATED from packages/shared/src/aiplanner/validate.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * validate: deterministic checks on a finished plan. A hard slot that could not be filled makes the
 * plan `partial`; a failed hard rule on a stop that exists makes it `fail`. Never substitutes.
 */
import { clock12 } from '../context.ts';
import { inArea, outlinesOf } from './areas.ts';
import { matchDiet, matchWhat } from './what.ts';
import { mealWindow } from './schedule.ts';
import { runningStarts, toHHMM, toMin } from './time.ts';
import type { Check, OpenPeriod, Plan, Requirements, Slot, Verdict } from './types.ts';
import { MALLS } from './mallData.ts';
import { matchMall } from './resolve.ts';
import { whereAsked } from './narrate.ts';

const MEAL_HOURS: Record<string, [string, string]> = {
  breakfast: ['06:30', '11:00'],
  lunch: ['10:30', '15:00'],
  dinner: ['16:30', '22:30'],
  snack: ['09:00', '23:00'],
  dessert: ['10:00', '23:30'],
};

export function validatePlan(plan: Plan, req: Requirements): Verdict {
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, detail: string, status: Check['status'] = 'verified') =>
    checks.push({ id, ok, detail, status });
  const bySlot = new Map<string, Plan['stops'][number]>();
  for (const s of plan.stops) if (s.slotId) bySlot.set(s.slotId, s);
  const unfilledSlots: string[] = [];
  let hardFail = false;
  const starts = runningStarts(plan.stops);
  const at = (s: Plan['stops'][number]) => starts[plan.stops.indexOf(s)] ?? toMin(s.start);

  for (const slot of req.slots) {
    const stop = bySlot.get(slot.id);
    const label = slotLabel(slot);
    if (!stop) {
      if (
        slot.containerHardness === 'hard' ||
        slot.kind === 'movie' ||
        slot.kind === 'meal' ||
        slot.kind === 'fixed'
      )
        unfilledSlots.push(slot.id);
      add(`filled:${slot.id}`, false, `${label}: no venue found that meets every rule`, 'verified');
      continue;
    }
    const late = at(stop) >= 1440;
    // Hard container: the venue is a proven tenant of one of the named malls.
    if (slot.container?.kind === 'venue_set' && slot.containerHardness === 'hard') {
      const mallIds = slot.container.names
        .map((n) => matchMall(n, MALLS)?.id)
        .filter(Boolean) as string[];
      if (mallIds.length === slot.container.names.length) {
        const ok =
          !!stop.candidate.mallId &&
          mallIds.includes(stop.candidate.mallId) &&
          stop.candidate.containmentProv?.status === 'verified';
        if (!ok) hardFail = true;
        add(
          `container:${slot.id}`,
          ok,
          ok
            ? `${stop.candidate.name} is inside ${stop.where.replace(/^Inside /, '')} (${stop.candidate.containmentProv?.source})`
            : `${stop.candidate.name} is not proven to be inside ${slot.container.names.join(' or ')}`,
          ok ? 'verified' : 'unverified',
        );
      }
    }
    // Any other hard place: ours are re-checked against the official outline. Google's coordinates
    // never are (ADR-063): its search was limited to the area, and that is the proof.
    const box = slot.container;
    const mallsOnly =
      box?.kind === 'venue_set' && box.names.every((n) => matchMall(n, MALLS) !== null);
    if (box && !mallsOnly && slot.containerHardness === 'hard') {
      const names = box.kind === 'area' ? [box.name, ...(box.or ?? [])] : [];
      const official = names.length > 0 && names.every((n) => outlinesOf(n).length > 0);
      const ok =
        official && stop.candidate.provider !== 'google_places'
          ? names.some((n) => inArea(stop.candidate, n))
          : !!stop.candidate.whereProof;
      if (!ok) hardFail = true;
      add(
        `container:${slot.id}`,
        ok,
        ok
          ? `${stop.candidate.name} is ${stop.candidate.whereProof ?? `in ${names.join(' or ')}`}`
          : `${stop.candidate.name} is not proven to be${whereAsked(slot)}`,
        ok ? 'verified' : 'unverified',
      );
    }
    // WHAT: the venue's type, name or tags match what was asked. Never decided from distance.
    if (slot.kind !== 'rest' && slot.kind !== 'fixed') {
      const m = matchWhat(stop.candidate, slot, req.dietary);
      if (!m.ok) hardFail = true;
      add(
        `${slot.kind === 'meal' && slot.cuisine?.length ? 'cuisine' : 'what'}:${slot.id}`,
        m.ok,
        `${stop.candidate.name}: ${m.how || label}`,
        m.status,
      );
    }
    for (const d of slot.kind === 'meal' && !slot.dietWaived ? (req.dietary ?? []) : []) {
      const m = matchDiet(stop.candidate, d);
      if (!m.ok) hardFail = true;
      add(`diet:${d}:${slot.id}`, m.ok, `${stop.candidate.name}: ${m.how}`, m.status);
    }
    if (req.wheelchair) {
      const w = stop.candidate.wheelchair;
      if (w === false) hardFail = true;
      add(
        `access:${slot.id}`,
        w !== false,
        w
          ? `${stop.candidate.name} is listed as wheelchair accessible`
          : w === false
            ? `${stop.candidate.name} is listed as not wheelchair accessible`
            : `No source says whether ${stop.candidate.name} is step-free: check with them`,
        w ? 'verified' : 'unverified',
      );
    }
    if (slot.kind === 'meal' && slot.mealType) {
      const w = slot.mealModifier ? mealWindow(slot.mealType, slot.mealModifier) : null;
      const [lo, hi] = w ? [w.earliest, w.latest] : MEAL_HOURS[slot.mealType]!;
      // Supper after midnight is still supper.
      const supper = late && ['snack', 'dessert', 'dinner'].includes(slot.mealType);
      const ok = supper || (stop.start >= lo && stop.start <= hi);
      add(
        `mealtime:${slot.id}`,
        ok,
        ok
          ? `${slot.mealModifier ?? ''} ${slot.mealType} at ${stop.start}`.trim()
          : `${slot.mealType} at ${stop.start} is outside ${lo} to ${hi}`,
        'verified',
      );
      if (!ok) hardFail = true;
    }
    if (slot.time?.notBefore) {
      const ok = late || stop.start >= slot.time.notBefore;
      add(
        `notBefore:${slot.id}`,
        ok,
        `${label} starts ${stop.start}, asked for ${slot.time.notBefore} or later`,
      );
      if (!ok) hardFail = true;
    }
    if (slot.time?.target) {
      const gap = Math.abs(toMin(stop.start) - toMin(slot.time.target)) % 1380;
      const ok = gap <= 60;
      add(
        `target:${slot.id}`,
        ok,
        ok
          ? `${label} at ${stop.start}, close to the ${slot.time.target} you asked for`
          : `${label} is at ${stop.start}; you asked for about ${slot.time.target}`,
      );
      if (!ok) hardFail = true;
    }
    if (slot.time?.notAfter) {
      const ok = stop.start <= slot.time.notAfter;
      add(
        `notAfter:${slot.id}`,
        ok,
        `${label} starts ${stop.start}, asked for by ${slot.time.notAfter}`,
      );
      if (!ok) hardFail = true;
    }
    if (stop.movie) {
      const st = stop.movie.showtimes.status;
      add(
        `showtime:${slot.id}`,
        st !== 'none_found',
        st === 'verified'
          ? `Showtime from ${stop.movie.showtimes.sourceUrl}`
          : st === 'listed' && !stop.movie.enteredTime
            ? "Showtime listed on Showfind: confirm on the cinema's site"
            : stop.movie.enteredTime
              ? `Showtime ${stop.movie.enteredTime} entered by you`
              : 'Showtime not confirmed: check and book, then enter the time',
        stop.movie.enteredTime ? 'verified' : st === 'verified' ? 'verified' : 'unverified',
      );
    }
    if (stop.candidate.hours) {
      const h = stop.candidate.hours;
      // Closing at or after midnight ("11:00 to 02:00") covers the whole evening.
      const closed = h.open === h.close;
      const during = (x: OpenPeriod) =>
        x.close <= x.open
          ? stop.start >= x.open || stop.end <= x.close
          : stop.start >= x.open && stop.end <= x.close && stop.end > stop.start;
      const periods = [h, ...(h.more ?? [])];
      const ok = !closed && periods.some(during);
      const open = periods.map((x) => `${clock12(x.open)} to ${clock12(x.close)}`).join(' and ');
      if (!ok && h.prov.status === 'verified') hardFail = true;
      add(
        `hours:${stop.id}`,
        ok,
        ok
          ? `Open ${open}`
          : closed
            ? `${stop.candidate.name} looks closed that day.`
            : `${stop.candidate.name} is open ${open}, and this plan is there from ${clock12(stop.start)} to ${clock12(stop.end)}.`,
        h.prov.status,
      );
    }
  }

  // No two meals within 3 hours of each other, unless the user asked for both that close.
  const meals = plan.stops.filter(
    (s) =>
      s.kind === 'meal' &&
      !['snack', 'dessert'].includes(req.slots.find((x) => x.id === s.slotId)?.mealType ?? ''),
  );
  for (let i = 1; i < meals.length; i++) {
    const gap = at(meals[i]!) - at(meals[i - 1]!);
    add(`mealgap:${meals[i]!.id}`, gap >= 180, `${gap} minutes between meals`);
  }
  // Budget.
  if (req.budgetPerPerson && req.budgetPerPerson.max < 5000) {
    const known = plan.stops.filter((s) => s.candidate.cost);
    const total = known.reduce((n, s) => n + (s.candidate.cost!.min ?? 0), 0);
    const ok = total <= req.budgetPerPerson.max;
    const unknown = plan.stops.length - known.length;
    add(
      'budget',
      ok,
      `At least $${total} a person of $${req.budgetPerPerson.max}${unknown ? `; ${unknown} stop${unknown > 1 ? 's have' : ' has'} no price source` : ''}`,
      unknown ? 'unverified' : 'estimated',
    );
    if (!ok && req.budgetPerPerson.hard) hardFail = true;
  }
  // Day length.
  if (plan.stops.length) {
    const first =
      toMin(plan.stops[0]!.start) - (plan.legs[0]?.fromId === 'start' ? plan.legs[0]!.minutes : 0);
    const end = plan.stops[plan.stops.length - 1]!;
    const last = at(end) + end.durationMinutes;
    // Night owls: a finish they named themselves may be well past midnight.
    const ok = req.endTime ? last - first <= 20 * 60 : last - first <= 14 * 60 && last <= 24 * 60;
    add(
      'day_length',
      ok,
      `${Math.round(((last - first) / 60) * 10) / 10} hours from leaving to the last stop`,
    );
  }
  // The journey home, when the day runs late enough for the last trains to matter.
  const homeLeg = plan.legs.find((l) => l.toId === 'home');
  const lastStop = plan.stops.at(-1);
  if (homeLeg && lastStop) {
    const back = at(lastStop) + lastStop.durationMinutes + homeLeg.minutes;
    const ok = homeLeg.mode !== 'public' || back <= 23 * 60 + 45;
    add(
      'home',
      ok,
      ok
        ? `Home by about ${toHHMM(back)}`
        : `Home by about ${toHHMM(back % 1440)}: check the last train, or plan a ride`,
      homeLeg.prov.status,
    );
  }
  // Every travel leg has a source.
  add(
    'legs_sourced',
    plan.legs.every((l) => !!l.prov.source && !!l.note),
    `${plan.legs.length} legs, each with its source`,
    plan.legs.every((l) => l.prov.status === 'verified') ? 'verified' : 'estimated',
  );
  // No stop that nobody asked for.
  const extra = plan.stops.filter(
    (s) => !s.suggestion && (!s.slotId || !req.slots.some((x) => x.id === s.slotId)),
  );
  add(
    'no_unrequested_stop',
    extra.length === 0,
    extra.length
      ? `Unrequested: ${extra.map((s) => s.candidate.name).join(', ')}`
      : 'Every stop was asked for',
  );
  if (extra.length) hardFail = true;
  if (!req.openEnded && plan.stops.some((s) => s.suggestion)) {
    add('no_suggestions_when_specific', false, 'Suggested stops in a specific request');
    hardFail = true;
  }
  // No venue twice.
  const ids = plan.stops.map((s) => s.candidate.id);
  const dup = ids.length !== new Set(ids).size;
  add('no_duplicate_venue', !dup, dup ? 'A venue appears twice' : 'Every venue is different');
  if (dup) hardFail = true;
  // Every stop's facts carry a source.
  const unsourced = plan.stops.filter((s) => !s.candidate.prov.source);
  add(
    'facts_sourced',
    unsourced.length === 0,
    `${plan.stops.length - unsourced.length} of ${plan.stops.length} stops have a source`,
  );

  const failed = checks.filter((c) => !c.ok);
  const status: Verdict['status'] = hardFail
    ? 'fail'
    : unfilledSlots.length
      ? 'partial'
      : failed.length || checks.some((c) => c.status !== 'verified')
        ? 'pass_with_warnings'
        : 'pass';
  return { status, unfilledSlots, checks };
}

export function slotLabel(s: Slot): string {
  if (s.venue) return s.venue;
  if (s.kind === 'movie') return s.title ?? 'Movie';
  if (s.kind === 'meal') {
    const cuisine = s.cuisine?.map((c) => c[0]!.toUpperCase() + c.slice(1)).join(' or ');
    const meal = s.mealType ? `${s.mealModifier ? `${s.mealModifier} ` : ''}${s.mealType}` : 'meal';
    if (s.dish) return `${s.dish[0]!.toUpperCase()}${s.dish.slice(1)} ${meal}`;
    return cuisine ? `${cuisine} ${meal}` : meal[0]!.toUpperCase() + meal.slice(1);
  }
  return s.title ?? 'Stop';
}
