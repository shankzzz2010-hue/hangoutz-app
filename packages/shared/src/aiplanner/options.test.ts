import { describe, expect, it } from 'vitest';
import { fixtureGeocoder, fixtureGoogle } from './fixtures.ts';
import type { GooglePlace } from './google.ts';
import { findOptions, VIBES } from './options.ts';
import { parseRules } from './parse.ts';
import { generate, type PlannerDeps, type PlanResult } from './pipeline.ts';
import { dayTitle, legLine, typeLabel } from './present.ts';
import type { Candidate, Leg, Requirements, Slot } from './types.ts';
import { matchWhat } from './what.ts';

const NOW = new Date('2026-12-18T02:00:00Z');
const at = (id: string, name: string, type: string, lat: number, lng: number, more = {}) =>
  ({
    id,
    displayName: { text: name },
    formattedAddress: `1 ${name} Road, Singapore`,
    location: { latitude: lat, longitude: lng },
    primaryType: type,
    types: [type],
    ...more,
  }) as GooglePlace;
const BEACHES = [
  at('b1', 'TEST Far Beach', 'beach', 1.39, 103.99),
  at('b2', 'TEST East Beach', 'beach', 1.301, 103.912),
  at('b3', 'TEST East Beach Two', 'beach', 1.302, 103.913),
  at('b4', 'TEST South Beach', 'beach', 1.249, 103.83),
  at('b5', 'TEST North Beach', 'beach', 1.445, 103.73),
  at('x1', 'TEST Beach Road Kopi', 'cafe', 1.3, 103.86),
];
const deps = (places: GooglePlace[]): PlannerDeps => ({
  now: NOW,
  geocode: fixtureGeocoder(),
  google: fixtureGoogle(NOW, { places }).client,
  catalogue: null,
  osm: null,
  router: null,
  showtimes: null,
  llm: null,
});

describe('help me decide', () => {
  it('"I want a beach but don\'t know which": 3 to 5 real beaches, each with what is different', async () => {
    const r = await findOptions("I want a beach but don't know which", deps(BEACHES), { start: 'Toh Guan' }); // prettier-ignore
    expect(r.options.length).toBeGreaterThanOrEqual(3);
    expect(r.options.length).toBeLessThanOrEqual(5);
    for (const o of r.options) {
      expect(o.candidate.name).toMatch(/TEST \w+ Beach/);
      expect(o.facts.find((f) => f.label === 'Journey')!.value).toMatch(/^About \d+ min$/);
      expect(o.different.length).toBeGreaterThan(0);
    }
    // One of them, and only one, can be the shortest.
    expect(r.options.flatMap((o) => o.different).filter((d) => /^Shortest/.test(d)).length).toBeLessThanOrEqual(1);
    // Two beaches side by side are one choice, while there are others to show.
    expect(r.options.slice(0, 4).map((o) => o.candidate.name)).not.toEqual(
      expect.arrayContaining(['TEST East Beach', 'TEST East Beach Two']),
    );
    expect(JSON.stringify(r)).not.toMatch(/\d{6}/);
  }); // prettier-ignore
  it('knows a hotel or a club named after a beach is not one, in Google results too', async () => {
    const more = [
      at('h1', 'Siloso Beach Resort - Sentosa', 'hotel', 1.255, 103.812),
      at('h2', 'Tanjong Beach Club', 'bar', 1.243, 103.829),
    ];
    const r = await findOptions("I want a beach but don't know which", deps([...BEACHES, ...more])); // prettier-ignore
    expect(r.options.map((o) => o.candidate.name).join()).not.toMatch(/Resort|Club/);
    expect(r.asked).toBe('Beach');
  });
  it('never pads a short list, and says so', async () => {
    const r = await findOptions('beach', deps([BEACHES[1]!, BEACHES[5]!]));
    expect(r.options).toHaveLength(1);
    expect(r.note).toMatch(/Only one place fits/);
  });
  it('says "Not known" instead of a guessed price', async () => {
    const r = await findOptions('beach', deps([BEACHES[0]!, { ...BEACHES[1]!, priceLevel: 'PRICE_LEVEL_FREE' }, BEACHES[3]!])); // prettier-ignore
    const price = r.options.map((o) => o.facts.find((f) => f.label === 'Price')?.value);
    expect(price.filter((p) => p === 'Not known').length).toBe(2);
  });
  it('builds the day around the one chosen', async () => {
    const r = await findOptions('beach', deps(BEACHES));
    const chosen = r.options[1]!.candidate;
    const p = (await generate('', deps(BEACHES), { unattended: true, around: [chosen] })) as PlanResult; // prettier-ignore
    expect(p.plan.stops.map((s) => s.candidate.id)).toContain(chosen.id);
  });
  it('reads every vibe as things to do', () => {
    for (const v of VIBES) {
      const s = parseRules(v.text, NOW).slots;
      expect(s.length, v.key).toBe(v.text.split(',').length);
    }
  });
});

describe('the plan page’s words', () => {
  const req = (slots: unknown[]) => ({ date: '2026-12-26', slots }) as Requirements & { date: string }; // prettier-ignore
  const own = (lat: number, lng: number, provider = 'catalogue') => ({
    candidate: { provider, lat, lng } as Candidate,
  });
  it('names the day after the place asked for, else where our own records are', () => {
    const inBugis = { container: { kind: 'area', name: 'Bugis' } };
    expect(dayTitle(req([inBugis, {}]), [])).toBe('Saturday in Bugis');
    expect(dayTitle(req([{ container: { kind: 'area', name: 'The West' } }]), [])).toBe('Saturday in the West'); // prettier-ignore
    expect(dayTitle(req([]), [own(1.333, 103.742), own(1.3329, 103.7436)])).toBe('Saturday in the West'); // prettier-ignore
    expect(dayTitle(req([]), [own(1.333, 103.742), own(1.32, 103.93)])).toBe('Saturday out');
    // Google's coordinates are never tested against outlines.
    expect(dayTitle(req([]), [own(1.333, 103.742, 'google_places')])).toBe('Saturday out');
  });
  it('writes a journey as one slim line', () => {
    const leg = (over: Partial<Leg>) =>
      legLine({ mode: 'public', minutes: 18, note: '', prov: { status: 'verified' } as Leg['prov'], ...over }); // prettier-ignore
    const bus = { mode: 'bus' as const, line: '105', from: 'a', to: 'b', minutes: 9, path: null };
    const walk = {
      mode: 'walk' as const,
      line: null,
      from: null,
      to: null,
      minutes: 4,
      path: null,
    };
    expect(leg({ segments: [walk, bus, walk] })).toBe('Bus 105 · 18 min');
    expect(leg({ segments: [bus, { ...bus, mode: 'mrt', line: 'EW' }] })).toBe('Bus 105, then MRT EW · 18 min'); // prettier-ignore
    expect(leg({ prov: { status: 'estimated' } as Leg['prov'] })).toBe('Bus or MRT · about 18 min');
    expect(leg({ mode: 'walk', minutes: 5, note: 'Same mall, about 5 min walk' })).toBe('Same mall · 5 min'); // prettier-ignore
  });
  it('labels a stop in a word or two', () => {
    const c = { category: 'restaurant' } as Candidate;
    expect(typeLabel(c, { kind: 'meal', mealType: 'lunch', cuisine: ['korean'] } as never)).toBe('Korean lunch'); // prettier-ignore
    expect(typeLabel({ category: 'food_court' } as Candidate)).toBe('Hawker centre');
  });
});

describe('a beach is a real beach', () => {
  const slot = { id: 's', order: 0, kind: 'activity', title: 'beach', containerHardness: 'soft', userRequested: true } as Slot; // prettier-ignore
  const row = (name: string, provider: string, tags = ['land_feature', 'beach']) =>
    ({ id: name, provider, name, category: 'park', tags, cuisine: [], prov: { status: 'verified' } }) as unknown as Candidate; // prettier-ignore

  it('takes no office tower, army store, club or beach in another country from open data', () => {
    for (const name of [
      'South Beach, Singapore',
      'Beach Road Army Market',
      'Beach Road, Singapore',
      'Phuket Patong Beach',
      'Bintan, Indonesia',
      'KOKOMO Beach Club',
      'Demsey Hill Long Beach',
      'East Coast Park Pit E51',
      'Allotment Garden @ East Coast Park (Area A)',
    ])
      expect(matchWhat(row(name, 'overture'), slot).ok, name).toBe(false);
    for (const name of ['West Coast Park', 'Resorts World Sentosa', 'Kranji Beach'])
      expect(matchWhat(row(name, 'catalogue', ['coast']), slot).ok, name).toBe(false);
  });

  it('keeps the real ones', () => {
    for (const name of [
      'Changi Beach Park',
      'Palawan Beach , Sentosa',
      'Siloso Beach',
      'Tanjong Beach',
      'Pasir Ris Beach',
      'Lazarus Island',
      'East Coast Park',
    ])
      expect(matchWhat(row(name, 'overture'), slot).ok, name).toBe(true);
    expect(matchWhat(row('Changi Beach Park', 'catalogue', ['coast']), slot).ok).toBe(true);
  });
});
