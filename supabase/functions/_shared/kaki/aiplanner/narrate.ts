// GENERATED from packages/shared/src/aiplanner/narrate.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * narrate: short human text per stop and for the plan, written only from validated data
 * (sources, statuses, times). No adjectives about food or vibes that no source gave us.
 */
import type { Candidate, Plan, Slot, UnfilledCard, Verdict } from './types.ts';
import { slotLabel } from './validate.ts';

const SOURCE_NAME: Record<string, string> = {
  google_places: 'Google Maps',
  mall_directory: 'OneMap',
  catalogue: 'Hangoutz',
  osm: 'OpenStreetMap',
  onemap: 'OneMap',
  fixture: 'test fixture',
  user: 'you',
  planner: 'the planner',
};

export const sourceName = (s: string) => SOURCE_NAME[s] ?? s;

export function whyFor(c: Candidate, slot: Slot | null, mallName: string | null): string {
  const bits: string[] = [];
  if (slot?.kind === 'meal' && slot.cuisine?.length && c.cuisine.length)
    bits.push(
      `${c.cuisine.map((x) => x[0]!.toUpperCase() + x.slice(1)).join(', ')} per ${sourceName(c.cuisineProv?.source ?? c.prov.source)}`,
    );
  if (c.event) bits.push('An event listed in Hangoutz, on that day');
  if (slot?.kind === 'movie') bits.push(`Cinema listed by ${sourceName(c.prov.source)}`);
  if (mallName && c.containmentProv)
    bits.push(
      `inside ${mallName} (${c.containmentProv.source === 'mall_directory' ? 'OneMap postal code' : 'address matches the mall'})`,
    );
  if (!mallName && c.whereProof) bits.push(c.whereProof);
  if (c.rating != null) bits.push(`rated ${c.rating.toFixed(1)} on ${sourceName(c.prov.source)}`);
  if (!bits.length) bits.push(`Found on ${sourceName(c.prov.source)}`);
  const s = bits.join(', ');
  return s[0]!.toUpperCase() + s.slice(1) + '.';
}

const list = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`;

/** The place the person asked for, in words: "Jem or Westgate", "near Bugis MRT", "on Haji Lane". */
export function placeText(slot: Slot): string | null {
  const c = slot.container;
  if (!c) return null;
  switch (c.kind) {
    case 'venue_set':
      return list(c.names);
    case 'area':
      return list([c.name, ...(c.or ?? [])]);
    case 'street':
      return c.name;
    case 'near':
      return `near ${c.name}`;
    case 'radius':
      return 'the area you picked';
  }
}
export function whereAsked(slot: Slot): string {
  const t = placeText(slot);
  if (!t) return '';
  if (slot.container?.kind === 'near') return ` ${t}`;
  return slot.container?.kind === 'street'
    ? ` on ${t}`
    : slot.container?.kind === 'venue_set'
      ? ` at ${t}`
      : ` in ${t}`;
}

export function unfilledCard(
  slot: Slot,
  relaxed: Candidate[],
  otherHere: Candidate[],
  dietary: readonly string[],
  at: string | null,
): UnfilledCard {
  const label = slotLabel(slot);
  const film = slot.kind === 'movie' && slot.title;
  const what = (film ? `cinema for ${label}` : label.toLowerCase())
    .replace(/ meal$/, ' restaurant')
    .replace(/^.*\b(?:what'?s on|what events).*$/, 'event')
    .replace(/\bevents$/, 'event');
  const when = at ? ` for ${at}` : '';
  const differs: Record<string, string> = {};
  for (const c of relaxed)
    differs[c.id] =
      `Right kind of place, but not${whereAsked(slot) || ' nearby'}: ${c.address ?? 'elsewhere'}`;
  for (const c of otherHere)
    differs[c.id] =
      dietary.length && c.category === 'food_court'
        ? `Right place, but ${dietary.join(' and ')} stalls aren't confirmed`
        : `Right place, but it isn't ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what} match`;
  const options = [...relaxed, ...otherHere];
  const diet = dietary.length && slot.kind === 'meal' ? `${dietary.join(' and ')} ` : '';
  const tail = options.length
    ? ` The closest ${options.length === 1 ? 'choice is' : 'choices are'} below, each marked with what differs.`
    : ' No close alternative was found either.';
  return {
    slotId: slot.id,
    title: `Couldn't fill: ${label}`,
    message: `Couldn't find ${/^[aeiou]/.test(diet + what) ? 'an' : 'a'} ${diet}${what}${whereAsked(slot)}${when} from the sources available.${tail}`,
    relaxOptions: options,
    differs,
  };
}

export function planSummary(plan: Plan, verdict: Verdict): string {
  const n = plan.stops.length;
  const first = plan.stops[0];
  const last = plan.stops[n - 1];
  const head = n
    ? `${n} stop${n > 1 ? 's' : ''}, ${first!.start} to ${last!.end}`
    : 'No stops could be filled yet';
  const tail =
    verdict.status === 'partial'
      ? `; ${verdict.unfilledSlots.length} part${verdict.unfilledSlots.length > 1 ? 's' : ''} still need${verdict.unfilledSlots.length > 1 ? '' : 's'} your call`
      : verdict.status === 'pass_with_warnings'
        ? '; some details are estimates, marked on each card'
        : '';
  return `${head}${tail}.`;
}
