/** What the live planner got wrong on 26 December 2026, kept so it stays fixed. Names are synthetic or public brands. */
import { describe, expect, it } from 'vitest';
import { candidateFromGoogle, forAdults, type GooglePlace } from './google.ts';
import { needsHints } from './hints.ts';
import { parseRules } from './parse.ts';
import { rank } from './rank.ts';
import { EMPTY_SOCIAL } from './reasons.ts';
import { searchTexts } from './retrieve.ts';
import { rememberRoutes } from './travel.ts';
import type { Candidate, Slot } from './types.ts';
import { matchWhat, withActivity } from './what.ts';
import { typeLabel } from './present.ts';

const NOW = new Date('2026-12-26T03:00:00Z');
const place = (name: string, types: string[], lat = 1.3, lng = 103.85): GooglePlace => ({
  id: `TEST${name.replace(/\W/g, '')}`,
  displayName: { text: name },
  formattedAddress: '1 Test Road, Singapore 180001',
  location: { latitude: lat, longitude: lng },
  types,
  primaryType: types[0]!,
});
const c = (name: string, types: string[], lat?: number, lng?: number): Candidate => ({
  ...candidateFromGoogle(place(name, types, lat, lng), NOW.toISOString())!,
  foundFor: 'bubble tea',
});
const slots = (t: string) => parseRules(t, NOW).slots.map((s) => withActivity(s));
const said = (t: string) =>
  slots(t).map((s) => s.dish ?? s.cuisine?.[0] ?? s.activity ?? s.title ?? s.mealType);

describe('a listing with no real address', () => {
  it('is never used: maps pin it in the forest in the middle of the island', () => {
    expect(
      candidateFromGoogle(place('TEST Warehouse', ['store'], 1.352083, 103.819836), 'x'),
    ).toBeNull();
    expect(candidateFromGoogle(place('TEST Shop', ['store'], 1.351, 103.8487), 'x')).not.toBeNull();
  });
});

describe('karaoke', () => {
  const slot = slots('karaoke')[0]!;
  it('shows family KTVs that the map files under bars, and still hides nightlife', () => {
    expect(forAdults(c('Teo Heng KTV Studio (Bugis)', ['bar', 'karaoke']))).toBe(false);
    expect(forAdults(c('TEST Happy Karaoke', ['bar', 'karaoke']))).toBe(false);
    for (const [n, t] of [
      ['TEST Karaoke Bar', ['bar', 'karaoke']],
      ['TEST KTV', ['bar', 'night_club']],
      ['TEST KTV Lounge', ['karaoke']],
      ['TEST Bistro', ['bar']],
    ] as Array<[string, string[]]>)
      expect(forAdults(c(n, t)), n).toBe(true);
  });
  it('is not a shop that sells the machine', () => {
    expect(matchWhat(c('TEST Home Karaoke System', ['electronics_store', 'store']), slot).ok).toBe(
      false,
    );
    expect(matchWhat(c('TEST Karaoke', ['karaoke']), slot).ok).toBe(true);
  });
});

describe('bubble tea', () => {
  const slot = slots('bubble tea')[0]!;
  it('is sold by tea shops, which the map does not call places to eat', () => {
    for (const n of ['KOI Thé (Junction 8)', 'LiHO TEA', 'Gong Cha', 'CHICHA San Chen'])
      expect(matchWhat(c(n, ['tea_store', 'food_store', 'store']), slot).ok, n).toBe(true);
  });
  it('comes before a restaurant with bubble tea in its name', () => {
    const got = rank(
      [
        c('TEST Fried Chicken | Bubble Tea', ['taiwanese_restaurant', 'restaurant']),
        c('KOI Thé', ['tea_store', 'store']),
      ],
      slot,
      parseRules('bubble tea', NOW),
      { people: [], near: null, placeAsked: false, isInside: () => true, social: EMPTY_SOCIAL },
    );
    expect(got[0]!.candidate.name).toBe('KOI Thé');
  });
});

it('a stop is called what they asked for', () => {
  expect(typeLabel(c('KOI Thé', ['tea_store']), slots('bubble tea')[0])).toBe('Bubble tea');
});

describe('the words given to a map', () => {
  it('say billiards for "pool", or it finds swimming pools', () => {
    expect(searchTexts(slots('pool')[0]!, '')[0]).toMatch(/billiards/);
  });
  it('need no help from a model for an activity we know', () => {
    expect(needsHints({ ...slots('pokemon cards')[0]! } as Slot)).toBe(false);
  });
});

describe('two things in one breath', () => {
  it('keeps every stop', () => {
    expect(said('museum + ramen + arcade in town')).toEqual(['museums', 'ramen', 'arcades']);
    expect(said('ice skating in Jurong and hotpot')).toEqual(['skating', 'hotpot']);
    expect(said('bowling, pool and beers')).toEqual(['bowling', 'pool_tables', 'Beers']);
    expect(said('east coast park cycling and seafood')).toEqual(['cycling', 'seafood']);
  });
  it('leaves names that hold an "and" alone', () => {
    expect(said('fish and chips')).toEqual(['fish and chips']);
    expect(slots('arts and crafts')).toHaveLength(1);
    expect(slots('rock and roll museum')).toHaveLength(1);
  });
  it('reads a barbecue place as somewhere to eat, and keeps where and who', () => {
    const r = parseRules('halal birthday dinner for 6 at a bbq place in Tampines, then karaoke somewhere near', NOW); // prettier-ignore
    expect(r.slots[0]).toMatchObject({
      kind: 'meal',
      dish: 'bbq',
      container: { name: 'Tampines' },
    });
    expect(withActivity(r.slots[1]!).activity).toBe('karaoke');
    expect(r).toMatchObject({ dietary: ['halal'], group: 6 });
  });
  it('calls a meal after a 7pm game dinner', () => {
    expect(parseRules('badminton at 7pm then prata after', NOW).slots[1]!.mealType).toBe('dinner');
  });
});

it('two that ask for the same route wait for one answer', async () => {
  let asked = 0;
  const leg = { fromId: '', toId: '', mode: 'public' as const, minutes: 9, km: 1, note: '', prov: { source: 'onemap' as const, sourceUrl: null, fetchedAt: '', status: 'verified' as const } }; // prettier-ignore
  const r = rememberRoutes(async () => {
    asked++;
    await new Promise((done) => setTimeout(done, 5));
    return leg;
  }, [])!;
  const a = { lat: 1.3, lng: 103.8 };
  const b = { lat: 1.31, lng: 103.81 };
  await Promise.all([r(a, b, 'public', '2026-12-26', '10:00'), r(a, b, 'public', '2026-12-26', '10:05')]); // prettier-ignore
  await r(a, b, 'public', '2026-12-26', '11:00');
  expect(asked).toBe(1);
});
