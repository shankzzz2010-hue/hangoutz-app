import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { retrieveForSlot } from './aiplanner/retrieve.ts';
import { hear, NO_ASK } from './ask.ts';
import { allDay, hoursNow, openAt, openFor, plannerHours, readHoursFile, readWeek, type HoursFile } from './placeHours.ts'; // prettier-ignore
import { isOpenAt } from './hours.ts';

const sg = (s: string) => new Date(`${s}:00+08:00`); // 2027-01-11 is a Monday.
const late = readWeek('1100-0200|1100-0200|-|1100-1500,1800-2200||1000-2400|0000-2400');

describe('hours we hold', () => {
  it('reads a week, and keeps closed apart from not known', () => {
    expect(late.wed).toEqual([]);
    expect(late.fri).toBeUndefined();
    expect(isOpenAt(late, sg('2027-01-12T01:30'))).toBe(true); // Monday night's, after midnight.
    expect(isOpenAt(late, sg('2027-01-15T12:00'))).toBeNull();
  });
  it('says it in one line', () => {
    expect(hoursNow(late, sg('2027-01-11T12:00'))).toBe('Open until 2am');
    expect(hoursNow(late, sg('2027-01-11T09:00'))).toBe('Opens at 11am');
    expect(hoursNow(late, sg('2027-01-13T12:00'))).toBe('Closed today');
    expect(hoursNow(late, sg('2027-01-14T16:00'))).toBe('Opens at 6pm');
    expect(hoursNow(late, sg('2027-01-14T23:00'))).toBe('Closed now');
    expect(hoursNow(late, sg('2027-01-16T23:30'))).toBe('Open now'); // Straight on into Sunday.
    expect(hoursNow(readWeek(Array(7).fill('0000-2400').join('|')), new Date())).toBe('Open 24 hours'); // prettier-ignore
    expect(hoursNow(null, new Date())).toBeNull();
  });
  it('answers "open now", "24 hours" and "at 3am"', () => {
    const always = readWeek(Array(7).fill('0000-2400').join('|'));
    expect([allDay(always), allDay(late), openFor(late, 'allday', new Date())]).toEqual([true, false, null]); // prettier-ignore
    expect(openFor(late, 60, sg('2027-01-11T20:00'))).toBe(true);
    expect(openFor(late, 180, sg('2027-01-11T20:00'))).toBe(false);
    expect(openFor(null, 'now', new Date())).toBeNull();
    const ask = (t: string) => hear(NO_ASK, t, '2027-01-11');
    expect(ask('24 hour food')).toMatchObject({ open: 'allday', want: 'food' });
    expect(ask('gym open 24/7')).toMatchObject({ open: 'allday', want: 'gym' });
    expect(ask('prata at 3am')).toMatchObject({ open: 180, want: 'prata' });
    expect(ask('supper at 1.30am')).toMatchObject({ open: 90, want: 'supper' });
    expect(ask('cafes open now')).toMatchObject({ open: 'now', want: 'cafes' });
    expect(ask('ramen that is still open')).toMatchObject({ open: 'now', want: 'ramen' });
    expect(ask('open mic').open).toBeUndefined();
    expect(ask('open air cinema').open).toBeUndefined();
  });
  it('does not take a holiday for an ordinary day', () => {
    const noon = sg('2027-05-17T12:00'); // Hari Raya Haji, a Monday.
    const week = readWeek(Array(7).fill('1000-2100').join('|'));
    expect([openAt(week, noon), hoursNow(week, noon)]).toEqual([null, 'Usually open until 9pm']);
    const shut = { ...week, ph: 'closed' as const };
    expect([openAt(shut, noon), hoursNow(shut, noon)]).toEqual([false, 'Closed today']);
    expect(openAt({ ...week, ph: 'usual' }, noon)).toBe(true);
    expect(openAt(readWeek(Array(7).fill('0000-2400').join('|')), noon)).toBe(true);
    const k = { source: 'osm' as const, on: '2026-05' };
    expect(plannerHours({ ...k, hours: week }, 1, '2027-05-17')).toBeNull();
    expect(plannerHours({ ...k, hours: shut }, 1, '2027-05-17')).toMatchObject({ open: '00:00', close: '00:00' }); // prettier-ignore
    expect(plannerHours({ ...k, hours: shut }, 2, '2027-05-18')).toMatchObject({ open: '10:00' });
  });
  it('gives the planner the day it asked about', () => {
    const k = { hours: late, source: 'osm' as const, on: '2026-05' };
    expect(plannerHours(k, 4)).toMatchObject({ open: '11:00', close: '15:00', more: [{ open: '18:00', close: '22:00' }], prov: { status: 'estimated' } }); // prettier-ignore
    expect(plannerHours(k, 3)).toMatchObject({ open: '00:00', close: '00:00' });
    expect(plannerHours(k, 5)).toBeNull();
    expect(plannerHours({ ...k, source: 'own_site' }, 0)).toMatchObject({ close: '23:59', prov: { status: 'verified' } }); // prettier-ignore
  });
  it('puts them on places found for a stop', async () => {
    const found = { id: 'overture:a', providerId: 'a', provider: 'overture', name: 'Noodle Bar', category: 'restaurant', lat: 1.3, lng: 103.85, tags: ['noodle_restaurant'], cuisine: [], hours: null, prov: { source: 'overture', sourceUrl: null, fetchedAt: null, status: 'verified' } }; // prettier-ignore
    const slot = { id: 's', kind: 'meal', mealType: 'dinner', title: 'noodles', dish: 'noodles', order: 0 }; // prettier-ignore
    const got = await retrieveForSlot(slot as never, null, { lat: 1.3, lng: 103.85 }, { google: null, catalogue: null, osm: null, open: async () => [found as never], fetchedAt: '', dow: 1, knownHours: async () => new Map([['a', { hours: late, source: 'osm', on: '2026-05' }]]) }); // prettier-ignore
    expect(got.inside[0]?.hours).toMatchObject({ open: '11:00', close: '02:00' });
  });
});

describe('the file on the website', () => {
  const file = JSON.parse(readFileSync(new URL('../../../public/open-hours.json', import.meta.url), 'utf8')) as HoursFile; // prettier-ignore
  const known = readHoursFile(file);
  it('holds real weeks for places of ours, and says where they came from', () => {
    expect(known.size).toBeGreaterThan(1400);
    expect(file.about).toContain('OpenStreetMap contributors');
    const ours = new Set(['open-places', 'open-places-rest'].flatMap((f) => (JSON.parse(readFileSync(new URL(`../../../public/${f}.json`, import.meta.url), 'utf8')).rows as [string][]).map((r) => r[0]))); // prettier-ignore
    expect([...known.keys()].filter((id) => !ours.has(id)).length).toBeLessThan(200);
    for (const w of file.weeks) {
      expect(w.split('|')).toHaveLength(7);
      for (const d of w.split('|')) expect(d).toMatch(/^(|-|(\d{4}-\d{4})(,\d{4}-\d{4})*)$/);
    }
  });
});
