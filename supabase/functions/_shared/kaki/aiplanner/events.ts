// GENERATED from packages/shared/src/aiplanner/events.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Events already listed in Hangoutz, searched by what, where and date. Only listings whose dates
 * were checked count, and an event is offered only on a day it runs. No event is ever made up: with
 * no match the stop stays unfilled, and the plan says when a matching event does run.
 *
 * Checked 2026-12-23: the open data on data.gov.sg has past arts events and statistics, no list of
 * coming events, so nothing from there is used.
 */
import { ACTIVITY_BY_KEY } from '../activities.ts';
import { areaSearch } from './areas.ts';
import { resolvePoint, type Geocoder } from './resolve.ts';
import type { Candidate, Provenance, Slot } from './types.ts';

export type EventRow = {
  id: string;
  title: string;
  category: string;
  location_name: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  /** Singapore dates, YYYY-MM-DD. */
  starts_on: string | null;
  ends_on: string | null;
  starts_at: string | null;
  ends_at: string | null;
  price_type: string | null;
  price_min: number | null;
  price_max: number | null;
  external_information_url: string | null;
  source_url: string | null;
  verified_at: string | null;
};

const EVENT =
  /\b(events?|festivals?|parade|wonderland|exhibitions?|carnival|bazaar|fair|countdown|light[- ]?up|chingay|happenings?|what'?s on|(?:art|design|food|fashion|film|writers?) week)\b/i;
/** Words that say "an event" without saying which. */
const ANY =
  /^(events?|happenings?|what'?s?|whats|on|any|some|the|a|an|are|is|there|go|see|to|at|in|for|of|and|singapore|local|fun|cool|nice|special|upcoming|this|that|day|weekend)$/;

export const asksForEvent = (slot: Slot): boolean =>
  slot.kind === 'activity' && EVENT.test(`${slot.title ?? ''} ${slot.query ?? ''}`);
/** "An event" or "what's on", with nothing more to go by: a place is no answer to that. */
export const needsEvent = (slot: Slot): boolean =>
  slot.kind === 'activity' && /\b(events?|happenings?|what'?s on)\b/i.test(slot.title ?? '');

/** The words of a name, for asking whether a map result is really the place an event names. */
export const wordsOf = (s: string) =>
  s.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean); // prettier-ignore

/** Every word that says which event has to be in its title or category. */
export function eventMatches(row: { title: string; category: string }, slot: Slot): boolean {
  const asked = wordsOf(slot.venue ?? slot.query ?? slot.title ?? '').filter((w) => !ANY.test(w));
  const own = [...wordsOf(row.title), ...wordsOf(row.category)];
  if (!asked.length) return needsEvent(slot);
  // "Run" is something to do, not the Woodlands New Year Run: only a name says which event (ADR-082).
  const a = slot.activity ? ACTIVITY_BY_KEY.get(slot.activity) : null;
  if (a && !asksForEvent(slot) && new RegExp(`^(?:${a.words})$`).test(asked.join(' ')))
    return false;
  return asked.every((w) => own.some((o) => o === w || o === `${w}s` || `${o}s` === w));
}

const sg = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString();
const day = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); // prettier-ignore
const range = (a: string, b: string) => (a === b ? `on ${day(a)}` : `from ${day(a)} to ${day(b)}`);
/** One place that can go on a map, not "Venues across Singapore" or a list of towns. */
const onePlace = (name: string | null): name is string =>
  !!name && !/,|\band\b|&|venues|various|across|islandwide|online/i.test(name);

/** An event of ours at its place, on the days it runs. Never checked by us: its facts are estimates. */
export function candidateFromEvent(
  r: EventRow,
  { from, to }: { from: string; to: string },
  at: { lat: number; lng: number; address: string | null },
  fetchedAt: string,
): Candidate {
  const url = r.external_information_url ?? r.source_url;
  const prov: Provenance = { source: 'catalogue', sourceUrl: url, fetchedAt: r.verified_at ?? fetchedAt, status: r.verified_at ? 'verified' : 'estimated' }; // prettier-ignore
  // Midnight means the listing gives only a date.
  const clock = (iso: string | null) => (iso ? sg(iso).slice(11, 16) : '00:00');
  const opens = clock(r.starts_at);
  const closes = clock(r.ends_at);
  const price =
    r.price_type === 'free' ? [0, 0] : r.price_min != null ? [r.price_min, r.price_max] : null;
  return {
    id: `event:${r.id}`,
    provider: 'event',
    providerId: r.id,
    name: r.title,
    category: 'activity',
    lat: at.lat,
    lng: at.lng,
    address: r.location_name ?? at.address,
    cuisine: [],
    tags: [r.category],
    cuisineProv: null,
    mallId: null,
    containmentProv: null,
    cost: price ? { min: price[0]!, max: price[1] ?? null, prov } : null,
    // The first day's opening time may not be every day's, so it is an estimate.
    hours:
      opens !== '00:00'
        ? { open: opens, close: closes === '00:00' ? '23:59' : closes, prov: { ...prov, status: 'estimated' } } // prettier-ignore
        : null,
    rating: null,
    photoUrl: null,
    prov,
    attribution: null,
    event: { from, to, url, timeKnown: opens !== '00:00' },
  };
}

export type EventsFound = { candidates: Candidate[]; notes: string[] };

export async function eventsFor(
  slot: Slot,
  date: string,
  rows: readonly EventRow[],
  geocode: Geocoder,
  fetchedAt: string,
): Promise<EventsFound> {
  const out: EventsFound = { candidates: [], notes: [] };
  for (const r of rows) {
    const from = r.starts_on ?? (r.starts_at && sg(r.starts_at).slice(0, 10));
    if (!from || !r.verified_at || !eventMatches(r, slot)) continue;
    const to = r.ends_on ?? from;
    const named = !needsEvent(slot) || wordsOf(slot.query ?? '').some((w) => !ANY.test(w));
    if (date < from || date > to) {
      if (named && to >= fetchedAt.slice(0, 10))
        out.notes.push(`${r.title} runs ${range(from, to)}, not on the day of this plan.`);
      continue;
    }
    const url = r.external_information_url ?? r.source_url;
    let at = r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng, address: r.address } : null;
    if (!at && onePlace(r.location_name)) {
      // An official area's own middle first: a map search may answer with its car park or station.
      const need = wordsOf(r.location_name);
      const area = areaSearch(r.location_name);
      if (area) at = { lat: area.lat, lng: area.lng, address: null };
      const hit = area
        ? null
        : await resolvePoint(
            r.location_name,
            async (q) =>
              (await geocode(q)).filter((h) => need.every((w) => wordsOf(h.name).includes(w))),
            fetchedAt,
          ).catch(() => null);
      if (hit) at = { lat: hit.lat, lng: hit.lng, address: hit.address };
    }
    if (!at) {
      out.notes.push(
        `${r.title} is on that day${r.location_name ? ` (${r.location_name})` : ''}, but it has no single place to put on the map. See ${url ?? 'its listing in Hangoutz'}.`,
      );
      continue;
    }
    out.candidates.push(candidateFromEvent(r, { from, to }, at, fetchedAt));
  }
  return out;
}
