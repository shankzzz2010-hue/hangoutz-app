import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cardsOf, orderDeck, pageOf } from './deck.ts';
import { openPlacesFrom, rowsFromFile, type OpenPlacesFile } from './open.ts';
import { suggestKind } from '../placeKinds.ts';
import { generate } from './pipeline.ts';
import { candidateFromCatalogue, catalogueFilterFor, type CatalogueRow } from './sources.ts';
import type { CandidateQuery } from './retrieve.ts';
const NOW = new Date('2026-12-30T06:00:00+08:00');
const file = (n: string) =>
  rowsFromFile(
    JSON.parse(
      readFileSync(new URL(`../../../../public/${n}.json`, import.meta.url), 'utf8'),
    ) as OpenPlacesFile,
  );
const shut = new Set(
  readFileSync(new URL('../../../../data/curated/open-closed.tsv', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => l.split('\t'))
    .filter((c) => c[2] === 'closed' || c[2] === 'maybe')
    .map((c) => c[0]),
);
const rows = [...file('open-places'), ...file('open-places-rest')].filter((r) => !shut.has(r.id));
type Own = CatalogueRow & { price_band?: number };
const own = (
  JSON.parse(
    readFileSync(new URL('../../../../src/lib/backend/demoContent.json', import.meta.url), 'utf8'),
  ) as { places: Own[] }
).places
  .filter((p) => !/^(Snow City|Open Farm Community|NUS Baba House|Mandai Executive)/.test(p.name))
  .map((p) => ({
    ...p,
    cost_band: null,
    kind: p.kind ?? suggestKind(p as never),
  }));
const plain = (t: string) => t.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
const catalogue = async (q: CandidateQuery) => {
  const w = q.venue
    ? {
        column: 'name' as const,
        values: plain(q.venue).slice(0, 3),
        kinds: undefined,
        name: undefined,
      }
    : catalogueFilterFor(q.kind, q.title, q.text, q.activity);
  if (!w) return [];
  return own
    .filter((r) =>
      w.column === 'activity'
        ? w.values.includes(r.name) || (w.kinds ?? []).includes(r.kind ?? '')
        : w.column === 'name'
          ? w.values.every((v) => r.name.toLowerCase().includes(v))
          : w.values.includes(String(r[w.column])),
    )
    .filter((r) => !w.name || w.name.test(r.name))
    .flatMap((r) => candidateFromCatalogue(r, NOW.toISOString(), (x) => x) ?? []);
};
const Q =
  'trampoline|bowling|cafe|coffee|bubble tea|brunch|korean food|hawker food|bbq|gym|yoga|badminton|swimming|running|picnic|beach|museum|movie|library|bookstore|thrift shopping|temple|sneakers|karaoke|climbing'.split(
    '|',
  );
/** The first fifth of every list is the thing itself, and nearly all of it beyond doubt (ADR-097). */
it('leads with what was asked for, and is still long', async () => {
  let head = 0;
  let sure = 0;
  for (const what of Q) {
    let n = 0;
    const r = await generate(
      '',
      {
        now: NOW,
        geocode: async () => [],
        google: null,
        catalogue,
        open: openPlacesFrom(rows, NOW.toISOString()),
        osm: null,
        router: null,
        llm: null,
        showtimes: async () => ({ status: 'none' }),
        newId: () => `id${++n}`,
      } as never,
      { steps: [{ what }], date: '2026-12-30', start: null },
    ).catch((e) => ({ kind: String(e) }) as never);
    const s = r.kind === 'plan' ? r.plan.stops[0] : null;
    expect(s, what).toBeTruthy();
    const cs = orderDeck(cardsOf(s!), { from: [{ lat: 1.3521, lng: 103.8198 }] });
    const real = cs.filter((c) => !c.similar);
    const first = real.slice(0, Math.max(4, Math.ceil(pageOf(cs) * 0.2)));
    expect(first.filter((c) => !c.trust).length, what).toBeLessThanOrEqual(1);
    head += first.length;
    sure += first.filter((c) => c.trust === 2).length;
  }
  expect(sure / head).toBeGreaterThan(0.85);
}, 300000);
