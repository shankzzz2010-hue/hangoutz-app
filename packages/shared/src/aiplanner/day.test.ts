/** Release 2: rain changes the day, another version is a different day, chosen places all stay. */
import { describe, expect, it } from 'vitest';
import type { Forecast } from '../context.ts';
import { dayAround, NOTHING_ASKED } from './around.ts';
import { applyEdit, EditError } from './edit.ts';
import { fixtureGeocoder, fixtureGoogle, GOOGLE_PLACES_FIXTURE } from './fixtures.ts';
import type { GooglePlace } from './google.ts';
import { generate, type PlannerDeps, type PlanResult } from './pipeline.ts';
import type { Candidate } from './types.ts';
import { validatePlan } from './validate.ts';

const NOW = new Date('2026-12-18T02:00:00Z');
const place = (id: string, name: string, type: string, lat: number, lng: number): GooglePlace =>
  ({
    id,
    displayName: { text: name },
    formattedAddress: `${name}, East Coast, Singapore`,
    location: { latitude: lat, longitude: lng },
    primaryType: type,
    types: [type],
  }) as GooglePlace;
const EXTRA = [
  place('bch-1', 'TEST Palm Beach', 'beach', 1.3008, 103.912),
  place('bch-2', 'TEST Sunny Beach', 'beach', 1.3015, 103.915),
  place('mus-1', 'TEST Old Museum', 'museum', 1.303, 103.905),
  place('mus-2', 'TEST New Museum', 'museum', 1.304, 103.906),
  place('caf-1', 'TEST Thai Table', 'thai_restaurant', 1.3035, 103.907),
  place('caf-2', 'TEST Thai House', 'thai_restaurant', 1.3037, 103.909),
];
const wet = (text: string): Forecast => ({ text, wet: true, sourceUrl: 'https://x', fetchedAt: NOW.toISOString() }); // prettier-ignore

let n = 0;
let calls = 0;
const deps = (over: Partial<PlannerDeps> = {}): PlannerDeps => {
  const g = fixtureGoogle(NOW, { places: [...GOOGLE_PLACES_FIXTURE, ...EXTRA] });
  const client = {
    ...g.client,
    textSearch: ((...a: Parameters<typeof g.client.textSearch>) => {
      calls++;
      return g.client.textSearch(...a);
    }) as typeof g.client.textSearch,
  };
  return {
    now: NOW,
    geocode: fixtureGeocoder(),
    google: client,
    catalogue: null,
    osm: null,
    router: null,
    showtimes: null,
    llm: null,
    newId: () => `d${++n}`,
    ...over,
  };
};
const plan = async (text: string, over: Partial<PlannerDeps> = {}, around?: Candidate[]) =>
  (await generate(text, deps(over), { unattended: true, around })) as PlanResult;
const names = (r: { plan: PlanResult['plan'] }) => r.plan.stops.map((s) => s.candidate.name);

describe('rain changes the day', () => {
  const text = 'museum and beach tomorrow';
  it('leaves a dry day alone', async () => {
    const r = await plan(text);
    expect(r.plan.stops).toHaveLength(2);
    expect(r.plan.movedFor ?? null).toBeNull();
  });
  it('moves the outdoor stop out of the wet hours and says why', async () => {
    const r = await plan(text, { forecast: async () => wet('Afternoon thundery showers') });
    const beach = r.plan.stops.find((s) => /Beach/.test(s.candidate.name))!;
    expect(r.plan.stops).toHaveLength(2);
    expect(beach.end <= '12:30' || beach.start >= '18:00').toBe(true);
    expect(r.plan.movedFor).toMatch(/Showers are forecast in the afternoon, so we put TEST \w+ Beach at/);
    // Our own explanation is dropped once the person changes the day.
    const e = await applyEdit(r.plan, r.requirements, { op: 'remove', stopId: beach.id }, { router: null, now: NOW });
    expect(e.plan.movedFor ?? null).toBeNull();
  }); // prettier-ignore
  it('never breaks "then" or a time somebody gave', async () => {
    const f = { forecast: async () => wet('Afternoon thundery showers') };
    const then = await plan('museum then beach tomorrow', f);
    expect(names(then).map((x) => /Beach/.test(x))).toEqual([false, true]);
    const at = await plan('beach at 2pm tomorrow', f);
    expect(at.plan.stops[0]!.start).toBe('14:00');
    expect(at.plan.movedFor ?? null).toBeNull();
  });
});

describe('another version', () => {
  it('is a different day from places already found, and keeps what is locked', async () => {
    const r = await plan('museum then thai lunch then beach tomorrow');
    expect(r.plan.stops).toHaveLength(3);
    const first = names(r);
    const lock = [r.plan.stops[1]!.id];
    const before = calls;
    const e = await applyEdit(
      r.plan,
      r.requirements,
      { op: 'another', lock, seen: r.plan.stops.map((s) => s.candidate.id) },
      { router: null, now: NOW },
    );
    expect(calls).toBe(before); // no new Google search
    const second = names(e);
    expect(second[1]).toBe(first[1]);
    expect(second[0]).not.toBe(first[0]);
    expect(second[2]).not.toBe(first[2]);
    expect(second[0]).toMatch(/Museum/);
    expect(second[2]).toMatch(/Beach/);
  });
  it('does not call the same beach under a longer name a different day', async () => {
    const r = await plan('museum then beach tomorrow');
    const beach = r.plan.stops[1]!;
    const [other] = beach.alternatives!;
    const twin = { ...other!, id: 'google_places:twin', name: `${beach.candidate.name} Walk` };
    const stops = [r.plan.stops[0]!, { ...beach, alternatives: [twin, ...beach.alternatives!] }];
    const e = await applyEdit(
      { ...r.plan, stops },
      r.requirements,
      { op: 'another', lock: [], seen: stops.map((s) => s.candidate.id) },
      { router: null, now: NOW },
    );
    expect(names(e)[1]).not.toMatch(/Walk$/);
    expect(names(e)[1]).not.toBe(beach.candidate.name);
  });
  it('is open for dinner when it closes after lunch, and says plainly when it is not', async () => {
    const r = await plan('thai dinner tomorrow at 7pm');
    const stop = r.plan.stops[0]!;
    const check = (hours: object) => {
      const candidate = { ...stop.candidate, hours: { ...hours, prov: stop.candidate.prov } };
      const v = validatePlan(
        { ...r.plan, stops: [{ ...stop, candidate } as never] },
        r.requirements,
      );
      return v.checks.find((c) => c.id === `hours:${stop.id}`)!;
    };
    const lunch = { open: '11:00', close: '14:00' };
    expect(check({ ...lunch, more: [{ open: '18:00', close: '22:00' }] }).ok).toBe(true);
    expect(check(lunch)).toMatchObject({
      ok: false,
      detail: expect.stringMatching(/is open 11 am to 2 pm, and this plan is there from 7 pm/),
    });
    expect(check({ open: '23:59', close: '23:59' }).detail).toMatch(/looks closed that day/);
  });
  it('says so when nothing can change', async () => {
    const r = await plan('museum then beach tomorrow');
    const lock = r.plan.stops.map((s) => s.id);
    await expect(
      applyEdit(
        r.plan,
        r.requirements,
        { op: 'another', lock, seen: [] },
        { router: null, now: NOW },
      ),
    ).rejects.toThrow(EditError);
  });
});

describe('plan my day around these', () => {
  it('keeps every chosen place and fills only the gaps', async () => {
    const found = await plan('museum then beach tomorrow');
    const chosen = found.plan.stops.map((s) => s.candidate);
    const r = await plan('', {}, chosen);
    for (const c of chosen) expect(r.plan.stops.map((s) => s.candidate.id)).toContain(c.id);
    expect(r.plan.stops.length).toBeGreaterThanOrEqual(chosen.length);
    expect(r.verdict.checks.filter((c) => !c.ok)).toEqual([]);
  });
  it('adds what they asked for in words as well', async () => {
    const found = await plan('museum tomorrow');
    const r = await plan('thai dinner', {}, [found.plan.stops[0]!.candidate]);
    expect(names(r)).toContain(found.plan.stops[0]!.candidate.name);
    expect(names(r).some((x) => /Thai/.test(x))).toBe(true);
  });
  it('never uses a place twice', () => {
    const c = { id: 'x', name: 'TEST Bowl', category: 'activity', lat: 1.3, lng: 103.8, cuisine: [] } as unknown as Candidate; // prettier-ignore
    expect(dayAround([c, c], NOTHING_ASKED).fixed.size).toBe(1);
  });
});
