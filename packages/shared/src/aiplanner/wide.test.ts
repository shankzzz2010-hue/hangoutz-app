/** Describe your day offers what Explore holds, and a lot of it (ADR-095). */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { cardsOf } from './deck.ts';
import { fixtureGoogle } from './fixtures.ts';
import { openPlacesFrom, rowsFromFile, type OpenPlacesFile } from './open.ts';
import { generate, type PlannerDeps } from './pipeline.ts';
import { distanceKm } from './time.ts';

const NOW = new Date('2026-12-30T06:00:00+08:00');
const file = (n: string) => rowsFromFile(JSON.parse(readFileSync(new URL(`../../../../public/${n}.json`, import.meta.url), 'utf8')) as OpenPlacesFile); // prettier-ignore
const rows = [...file('open-places'), ...file('open-places-rest')];
const deps = (google: PlannerDeps['google']): PlannerDeps => {
  let n = 0;
  return { now: NOW, geocode: async () => [], google, catalogue: null, open: openPlacesFrom(rows, NOW.toISOString()), osm: null, router: null, llm: null, showtimes: null, newId: () => `id${++n}` } as PlannerDeps; // prettier-ignore
};
const titles: unknown[] = [];
const stop = async (what: string, google = false) => {
  const r = await generate('', deps(google ? fixtureGoogle(NOW, { places: [] }).client : null), { steps: [{ what }], date: '2026-12-30', start: null }); // prettier-ignore
  if (r.kind !== 'plan') throw new Error('expected a plan');
  titles.push(r.requirements.slots[0]?.title);
  return cardsOf(r.plan.stops[0]!);
};

describe('a wide choice', () => {
  it.each(['cafe', 'Korean food', 'dessert', 'gym'])('%s: over 100 places, in every part of Singapore', async (what) => {
    const cards = await stop(what);
    expect(cards.length).toBeGreaterThan(100);
    const far = Math.max(...cards.flatMap((a) => cards.map((b) => distanceKm(a, b))));
    expect(far).toBeGreaterThan(18);
  }); // prettier-ignore
  it('trampoline: every one there is', async () => {
    const names = (await stop('trampoline')).map((c) => c.name.toLowerCase());
    const all = rows.filter((r) => /trampoline park|superpark/i.test(r.name));
    expect(all.length).toBeGreaterThan(1);
    for (const r of all) expect(names).toContain(r.name.toLowerCase());
  });
  it.each([false, true])('a place by its name, whether or not Google knows it (%s)', async (google) => {
    for (const said of ['amped trampoline park', 'amped'])
      expect((await stop(said, google))[0]!.name).toMatch(/amped/i);
    expect(titles.slice(-2)).toEqual(['Amped Trampoline Park', 'Amped Trampoline Park']);
  }); // prettier-ignore
});
