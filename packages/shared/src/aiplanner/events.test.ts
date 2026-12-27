import { describe, expect, it } from 'vitest';
import { eventMatches, eventsFor, type EventRow } from './events.ts';
import { generate } from './pipeline.ts';
import { matchWhat } from './what.ts';
import type { Slot } from './types.ts';

const row = (o: Partial<EventRow>): EventRow => ({
  id: 'e1', title: 'Christmas Wonderland at Gardens by the Bay', category: 'community', location_name: 'Gardens by the Bay',
  address: null, lat: null, lng: null, starts_on: '2026-11-27', ends_on: '2027-01-03', starts_at: '2026-11-27T10:30:00Z',
  ends_at: '2027-01-03T15:00:00Z', price_type: 'varies', price_min: null, price_max: null,
  external_information_url: 'https://gardensbythebay.com.sg/x', source_url: null, verified_at: '2026-12-09T00:00:00Z', ...o,
}); // prettier-ignore
const slot = (title: string): Slot => ({ id: 's1', order: 0, kind: 'activity', title, query: title.toLowerCase(), containerHardness: 'soft', userRequested: true }); // prettier-ignore
const geocode = async (q: string) =>
  /gardens by the bay/i.test(q)
    ? [{ name: 'GARDENS BY THE BAY', address: '18 Marina Gardens Drive', lat: 1.2816, lng: 103.8636, postalCode: '018953' }] // prettier-ignore
    : [{ name: 'SOMEWHERE ELSE', address: 'x', lat: 1.3, lng: 103.8, postalCode: null }];
const at = '2026-12-23T04:00:00Z';
const find = (title: string, date: string, ...rows: EventRow[]) => eventsFor(slot(title), date, rows, geocode, at); // prettier-ignore

describe('events listed in Hangoutz', () => {
  it('offers a checked event on a day it runs, with its page and first opening time', async () => {
    const r = await find('Christmas Event', '2026-12-28', row({}));
    expect(r.candidates[0]).toMatchObject({
      provider: 'event',
      cost: null,
      hours: { open: '18:30' },
      event: { to: '2027-01-03' },
    });
    expect(matchWhat(r.candidates[0]!, slot('Christmas Event')).ok).toBe(true);
  });
  it.each([
    ['another day', 'Christmas Event', '2027-01-10', {}],
    ['another event', 'Jazz Event', '2026-12-28', {}],
    ['unchecked dates', 'Christmas Event', '2026-12-28', { verified_at: null }],
    ['no date', 'Christmas Event', '2026-12-28', { starts_on: null, starts_at: null }],
    ['many places', 'Christmas Event', '2026-12-28', { location_name: 'Venues across Singapore' }],
    ['a place the map does not know', 'Christmas Event', '2026-12-28', { location_name: 'Big Field' }], // prettier-ignore
  ])('offers nothing for %s', async (_, title, date, o) =>
    expect((await find(title, date, row(o))).candidates).toEqual([]),
  );
  it('says when it does run, or that it has no single place', async () => {
    expect((await find('Christmas Event', '2027-01-03', row({ ends_on: '2027-01-01' }))).notes[0]).toContain('to 1 Jan 2027, not on the day'); // prettier-ignore
    expect((await find('Christmas Event', '2026-12-28', row({ location_name: 'Venues across Singapore' }))).notes[0]).toContain('no single place'); // prettier-ignore
  });
  it('a place is no answer to "an event"', async () => {
    const e = (await find('Christmas Event', '2026-12-28', row({}))).candidates[0]!;
    const { event: _, ...place } = e;
    expect(matchWhat({ ...place, name: 'The Christmas Event Space' }, slot('Christmas Event')).ok).toBe(false); // prettier-ignore
  });
  it('goes into a plan after it opens, and an unknown event stays unfilled', async () => {
    const deps = {
      now: new Date(at), geocode, google: null, catalogue: null, osm: null, router: null, showtimes: null, llm: null,
      events: async () => [row({})],
    }; // prettier-ignore
    const r = await generate('christmas wonderland on 28 dec', deps);
    if (r.kind !== 'plan') throw new Error('no plan');
    expect(r.plan.stops[0]!.candidate.name).toContain('Christmas Wonderland');
    expect(r.plan.stops[0]!.start >= '18:30').toBe(true);
    const there = await generate('any events at gardens by the bay on 28 dec evening', deps);
    expect(there.kind === 'plan' && there.plan.stops[0]?.candidate.provider).toBe('event');
    const none = await generate('a jazz event on 28 dec', deps);
    if (none.kind !== 'plan') throw new Error('no plan');
    expect(none.plan.stops).toEqual([]);
    expect(none.plan.unfilled).toHaveLength(1);
  });
});

it('takes "run" as a run, never as an event with Run in its name (ADR-082)', () => {
  const race = { title: 'Woodlands New Year Run 2027', category: 'sports_fitness' };
  const slot = (query: string, activity?: string) =>
    ({ id: 's1', order: 0, kind: 'activity', title: query, query, containerHardness: 'soft', userRequested: true, ...(activity ? { activity } : {}) }) as Slot; // prettier-ignore
  expect(eventMatches(race, slot('run', 'running'))).toBe(false);
  expect(eventMatches(race, slot('Woodlands run', 'running'))).toBe(true);
  expect(eventMatches({ title: 'Yoga in the Park', category: 'sports_fitness' }, slot('yoga', 'yoga'))).toBe(false); // prettier-ignore
});
