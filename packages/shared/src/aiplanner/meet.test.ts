import { describe, expect, it } from 'vitest';

import { meetTags, middleOf, tripMinutes } from './meet.ts';
import { distanceKm } from './time.ts';
import { quickestWay } from './travel.ts';

const JURONG = { name: 'You', lat: 1.3331, lng: 103.7422 };
const TAMPINES = { name: 'Aisha', lat: 1.3546, lng: 103.9451 };
const WOODLANDS = { name: 'Ben', lat: 1.4369, lng: 103.7865 };
const HARBOUR = { name: 'Dan', lat: 1.2653, lng: 103.8221 };

describe('middleOf', () => {
  it('is halfway between two people', () => {
    const m = middleOf([JURONG, TAMPINES])!;
    expect(Math.abs(distanceKm(m, JURONG) - distanceKm(m, TAMPINES))).toBeLessThan(0.05);
  });
  it('has nobody further away than its circle, and nowhere does better', () => {
    const all = [JURONG, TAMPINES, WOODLANDS, HARBOUR];
    const m = middleOf(all)!;
    const far = (p: { lat: number; lng: number }) => Math.max(...all.map((a) => distanceKm(a, p)));
    expect(far(m)).toBeCloseTo(m.km, 1);
    for (let lat = 1.25; lat < 1.46; lat += 0.01)
      for (let lng = 103.7; lng < 104; lng += 0.01)
        expect(far({ lat, lng })).toBeGreaterThan(far(m) - 0.05);
  });
  it('needs two people, and copes with two in one town', () => {
    expect(middleOf([JURONG])).toBeNull();
    expect(middleOf([JURONG, JURONG])!.km).toBeCloseTo(0);
  });
});

describe('meetTags', () => {
  const cards = [
    { id: 'west', lat: 1.3339, lng: 103.7436 },
    { id: 'middle', lat: 1.3376, lng: 103.8393 },
    { id: 'east', lat: 1.3526, lng: 103.9447 },
  ];
  it('names one place for everyone and one for each person', () => {
    const t = meetTags(cards, [JURONG, TAMPINES, WOODLANDS]);
    expect(t.get('middle')?.text).toBe('Closest to all of you');
    // Two of the three live out west, so that one is the least travelling altogether.
    expect(t.get('west')?.text).toBe('Shortest trips in all');
    expect(t.get('east')?.text).toBe('Closest to Aisha');
  });
  it('says less when there is less to say', () => {
    expect(meetTags(cards, [JURONG]).get('west')?.text).toBe('Nearest to you');
    expect(meetTags(cards, []).size).toBe(0);
    expect(meetTags(cards.slice(0, 1), [JURONG, TAMPINES]).size).toBe(0);
  });
  it('counts a short hop as a walk', () => expect(tripMinutes(JURONG, cards[0]!)).toBeLessThan(6));
});

describe('quickestWay', () => {
  const it_ = (duration: number) => ({ duration, legs: [{ mode: 'SUBWAY', duration, legGeometry: { points: '_p~iF~ps|U_ulLnnqC' } }] }); // prettier-ignore
  const ask = (body: unknown) =>
    quickestWay(
      JURONG,
      TAMPINES,
      '2027-01-02',
      '12:00',
      () => Promise.resolve('t'),
      'now',
      () => Promise.resolve(new Response(JSON.stringify(body), { status: body ? 200 : 500 })),
    );
  it('takes the quickest of the choices', async () => {
    const leg = await ask({ plan: { itineraries: [it_(3600), it_(2400), it_(3000)] } });
    expect(leg.minutes).toBe(40);
    expect(leg.segments).toHaveLength(1);
  });
  it('is a labelled estimate, with no line, when nothing answers', async () => {
    const leg = await ask(null);
    expect(leg.prov.status).toBe('estimated');
    expect(leg.segments).toBeUndefined();
  });
});
