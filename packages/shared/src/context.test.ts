import { describe, expect, it } from 'vitest';
import {
  agreed,
  clock12,
  goodNow,
  isOutdoors,
  peopleFacts,
  seasonOf,
  sunTimes,
  thingsToBring,
  wetWindow,
  worthKnowing,
  type ContextStop,
} from './context.ts';

const wet = { text: 'Afternoon thundery showers', wet: true, sourceUrl: 'u', fetchedAt: '2026-12-25T00:00:00Z' }; // prettier-ignore
const stop = (over: Partial<ContextStop>): ContextStop => ({
  id: 'a',
  name: 'TEST Beach',
  start: '18:00',
  end: '20:00',
  title: 'Beach',
  ...over,
});
const know = (stops: ContextStop[], over = {}) =>
  worthKnowing({ date: '2026-12-26', today: '2026-12-25', stops, ...over });

describe('context', () => {
  it('works out sunrise and sunset to within a few minutes', () => {
    // Compared with the astral library for every day of 2027 on 2026-12-25; these are its values.
    const near = (t: string, want: string) =>
      Math.abs(+t.slice(0, 2) * 60 + +t.slice(3) - (+want.slice(0, 2) * 60 + +want.slice(3)));
    expect(near(sunTimes('2026-12-26').set, '19:05')).toBeLessThanOrEqual(3);
    expect(near(sunTimes('2026-12-26').rise, '07:02')).toBeLessThanOrEqual(3);
    expect(near(sunTimes('2026-11-01').set, '18:50')).toBeLessThanOrEqual(3);
    expect(clock12('19:05')).toBe('7:05 pm');
    expect(clock12('12:00')).toBe('12 pm');
  });
  it('reads when the rain is', () => {
    expect(wetWindow(wet)).toMatchObject({ from: 720, to: 1080 });
    expect(wetWindow({ text: 'Thundery showers', wet: true })).toMatchObject({ from: 0, to: 1440 });
    expect(wetWindow({ text: 'Fair', wet: false })).toBeNull();
  });
  it('knows what is outdoors, from our record first', () => {
    expect(isOutdoors({ title: 'Beach' })).toBe(true);
    expect(isOutdoors({ name: 'Park Cafe', category: 'cafe' })).toBe(false);
    expect(isOutdoors({ title: 'Park', indoor: true })).toBe(false);
    expect(isOutdoors({ title: 'Car park arcade' })).toBe(false);
    expect(isOutdoors({ name: 'TEST Bowl', title: 'Bowling' })).toBe(false);
  });
  it('mentions sunset for a beach at 6 pm and not for a museum at noon', () => {
    const beach = know([stop({})]);
    expect(beach.find((f) => f.key === 'sun')!.text).toMatch(/Sunset is about 7:0\d pm.*TEST Beach/);
    expect(know([stop({ name: 'M', title: 'Museum', category: 'museum', start: '12:00', end: '14:00' })])).toEqual([]);
  }); // prettier-ignore
  it('shows at most three, each with a source and a day', () => {
    const f = know(
      [stop({}), stop({ id: 'b', name: 'B', title: 'Dinner', category: 'cafe', closes: '21:30', start: '20:15', end: '21:15' })],
      { forecast: { ...wet, text: 'Evening showers' }, date: '2026-12-25' },
    );
    expect(f).toHaveLength(3);
    for (const x of f) expect(x.sourceName && x.asOf && x.value).toBeTruthy();
    expect(f[0]!.key).toBe('weather');
  }); // prettier-ignore
  it('calls a season a season, never a forecast', () => {
    const f = know([stop({ start: '09:00', end: '10:30' })], { date: '2027-01-20' });
    expect(f[0]!.text).toMatch(/Too far off for a forecast.*Monsoon/);
    expect(know([stop({ start: '09:00', end: '10:30' })], { date: '2026-12-26' })[0]!.text).toMatch(
      /^We couldn’t load the forecast\. .*Monsoon/,
    );
    expect(seasonOf('2027-02-10').wet).toBe(false);
  });
  it('says what people say only once three agree, for that part of the week', () => {
    expect(agreed({ yes: 2, people: 2 })).toBeNull();
    expect(agreed({ yes: 3, people: 5 })).toBeNull();
    expect(agreed({ yes: 0, people: 3 })).toBe(false);
    const say = [{ question: 'crowded' as const, weekend: true, yes: 3, people: 4, asOf: '2026-12-20' }];
    expect(peopleFacts(say, '2026-12-26')[0]!.text).toBe('People say it’s usually busy on weekends');
    expect(peopleFacts(say, '2026-12-28')).toEqual([]);
  }); // prettier-ignore
  it('packs only what the plan needs', () => {
    const bring = (stops: ContextStop[], forecast: typeof wet | null = null) =>
      thingsToBring({ date: '2027-02-10', stops, forecast }).map((b) => b.key);
    expect(bring([stop({ title: 'Museum', name: 'M', category: 'museum' })])).toEqual([]);
    expect(bring([stop({ title: 'Museum', name: 'M', category: 'museum' })], wet)).toEqual(['umbrella']);
    expect(bring([stop({ title: 'Bowling', name: 'TEST Bowl' })])).toEqual(['socks']);
    expect(bring([stop({ start: '10:00', end: '12:00' })])).toEqual(['swim', 'water', 'sun']);
    expect(bring([stop({ kind: 'movie', title: 'Dune', name: 'C', category: 'cinema' })])).toEqual(['tickets']);
    // Eating at a beach club is not a swim.
    expect(bring([stop({ kind: 'meal', title: null, name: 'TEST Beach Club', category: 'restaurant' })])).toEqual([]);
  }); // prettier-ignore
  it('says when an outdoor place is at its best', () => {
    const at = (t: string) => new Date(`2026-12-26T${t}:00+08:00`);
    expect(goodNow({ title: 'Beach' }, at('17:30'))).toBe('Good now');
    expect(goodNow({ title: 'Beach' }, at('13:00'))).toBe('Best after 6 pm');
    expect(goodNow({ title: 'Beach' }, at('13:00'), wet)).toBeNull();
    expect(goodNow({ category: 'museum' }, at('17:30'))).toBeNull();
  });
});
