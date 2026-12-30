/** Swiping (ADR-073). The places are the real open data; the film pages are written here. */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  cardReasons,
  cardsOf,
  completeWhere,
  farFor,
  isNearTheRest,
  isSettled,
  needsMore,
  orderDeck,
  suits,
  WHY_CARDS,
} from './deck.ts';
import { applyEdit, EditError } from './edit.ts';
import { openPlacesFrom, rowsFromFile, type OpenPlacesFile } from './open.ts';
import { editPlan, generate, type PlannerDeps } from './pipeline.ts';
import { filmsNow } from './showfind.ts';
import { distanceKm } from './time.ts';
import { wayOptions } from './travel.ts';
import type { Candidate } from './types.ts';

const NOW = new Date('2026-12-26T06:00:00+08:00');
const rows = rowsFromFile(
  JSON.parse(
    readFileSync(new URL('../../../../public/open-places.json', import.meta.url), 'utf8'),
  ) as OpenPlacesFile,
);
const deps = (): PlannerDeps => {
  let n = 0;
  return {
    now: NOW,
    geocode: async (q) =>
      /jurong lake/i.test(q)
        ? [{ name: 'JURONG LAKE GARDENS', address: '104 Yuan Ching Rd', lat: 1.3385, lng: 103.7265, postalCode: '618665' }] // prettier-ignore
        : [],
    google: null,
    catalogue: null,
    open: openPlacesFrom(rows, NOW.toISOString()),
    osm: null,
    router: null,
    showtimes: async ({ title }) => ({
      status: 'listed',
      times: ['14:10', '16:30'],
      sourceUrl: 'https://example.com',
      fetchedAt: NOW.toISOString(),
      runtimeMinutes: title === 'Dune' ? 150 : null,
    }),
    llm: null,
    newId: () => `id${++n}`,
  };
};
const day = async () => {
  const r = await generate('', deps(), {
    steps: [
      { what: 'run', where: 'Jurong Lake Gardens' },
      { what: 'watch a movie' },
      { what: 'Korean food' },
    ],
    date: '2026-12-26',
    start: null,
  });
  if (r.kind !== 'plan') throw new Error('expected a plan');
  return r;
};
const c = (id: string, lat: number, lng: number, tags: string[] = []): Candidate =>
  ({ id, name: id, lat, lng, tags, cuisine: [], category: 'restaurant' }) as unknown as Candidate;

describe('the order of the cards', () => {
  it('puts what is near the last choice first, and keeps every card', () => {
    const cards = [c('far', 1.35, 103.95), c('near', 1.334, 103.742), c('mid', 1.34, 103.77)];
    const out = orderDeck(cards, { after: { lat: 1.333, lng: 103.743 } });
    expect(out.map((x) => x.id)).toEqual(['near', 'mid', 'far']);
  });
  it('sits between everyone when nothing is chosen yet, not next to one of them', () => {
    const jurong = { lat: 1.333, lng: 103.742 };
    const tampines = { lat: 1.353, lng: 103.944 };
    const cards = [c('at-one', 1.334, 103.743), c('middle', 1.34, 103.845)];
    expect(orderDeck(cards, { from: [jurong, tampines] })[0]!.id).toBe('middle');
  });
  it('leaves a place they asked for by name alone, however far', () => {
    const cards = [c('a', 1.35, 103.95), c('b', 1.334, 103.742)];
    expect(orderDeck(cards, { after: { lat: 1.333, lng: 103.743 }, placeAsked: true })[0]!.id).toBe('a'); // prettier-ignore
  });
  it('learns inside one sitting: two noes to barbecue bring the noodles up', () => {
    const at = [1.334, 103.742] as const;
    const no = [c('n1', ...at, ['korean_bbq']), c('n2', ...at, ['korean_bbq'])];
    const cards = [c('bbq', ...at, ['korean_bbq']), c('noodles', ...at, ['noodle_bar'])];
    expect(orderDeck(cards, {})[0]!.id).toBe('bbq');
    expect(orderDeck(cards, { no })[0]!.id).toBe('noodles');
  });
  it('counts what a friend likes, and says whom it suits', () => {
    const at = [1.334, 103.742] as const;
    const cards = [c('steak', ...at, ['steak_house']), c('ramen', ...at, ['ramen'])];
    const people = [{ likes: ['asian'] }];
    expect(orderDeck(cards, { people })[0]!.id).toBe('ramen');
    expect(suits(cards[1]!, people)).toEqual([0]);
    expect(suits(cards[0]!, people)).toEqual([]);
  });
  it('knows when to look again', () => {
    const after = { lat: 1.333, lng: 103.743 };
    expect(needsMore([], { after })).toBe(true);
    expect(needsMore([c('far', 1.35, 103.95)], { after })).toBe(true);
    expect(needsMore([c('near', 1.334, 103.742)], { after })).toBe(false);
  });
});

describe('finishing what was typed', () => {
  it('completes a place, and reads "near the rest" as no place', () => {
    const names = ['Jurong East', 'Jurong East Hall', 'Bugis'];
    expect(completeWhere('jurong e', names)).toBe('Jurong East');
    expect(completeWhere('Bugis', names)).toBeNull();
    expect(completeWhere('Jurong East', names)).toBeNull();
    expect(completeWhere('b', names)).toBeNull();
    expect(isNearTheRest('near the rest')).toBe(true);
    expect(isNearTheRest('Near the river')).toBe(false);
  });
});

describe('turning swipes into the day', () => {
  it('gives a real choice for every stop, all of them near the day', async () => {
    const { plan } = await day();
    for (const s of plan.stops.filter((x) => x.kind !== 'activity')) {
      expect(cardsOf(s).length).toBeGreaterThan(1);
      expect(distanceKm(plan.stops[0]!.candidate, s.candidate)).toBeLessThan(5);
    }
  });
  it('asks nothing about a place named exactly, and one card for one place', async () => {
    const d = await day();
    const park = d.plan.stops.find((s) => s.kind === 'activity');
    const film = d.plan.stops.find((s) => s.kind === 'movie');
    const slotOf = (s: typeof park) => d.requirements.slots.find((x) => x.id === s!.slotId) ?? null;
    expect(isSettled(park!, slotOf(park))).toBe(true);
    expect(isSettled(film!, slotOf(film))).toBe(false);
  });
  it('takes every pick at once, with the film and its session', async () => {
    const d = await day();
    const picks = d.plan.stops.map((s) => ({
      stopId: s.id,
      candidateId: (s.alternatives[0] ?? s.candidate).id,
      ...(s.kind === 'movie' ? { film: 'Dune' } : {}),
    }));
    const out = await applyEdit(d.plan, d.requirements, { op: 'choose', picks }, { ...deps() });
    expect(out.plan.stops.map((s) => s.candidate.id)).toEqual(picks.map((p) => p.candidateId));
    expect(out.plan.stops.map((s) => s.id)).toEqual(d.plan.stops.map((s) => s.id));
    const film = out.plan.stops.find((s) => s.kind === 'movie')!;
    expect(film.movie?.title).toBe('Dune');
    // The run was typed first, so the film is the session after it.
    expect(film.start).toBe('16:30');
  });
  it('refuses a place that was never on a card', async () => {
    const d = await day();
    const picks = [{ stopId: d.plan.stops[0]!.id, candidateId: 'made-up' }];
    await expect(
      applyEdit(d.plan, d.requirements, { op: 'choose', picks }, deps()),
    ).rejects.toThrow(EditError);
  });
  it('finds more cards near the last choice, without touching the plan', async () => {
    const d = await day();
    const s = d.plan.stops.at(-1)!;
    const near = { lat: 1.353, lng: 103.944 };
    // Everything here fits on one plan now, so start as if only the first few had been kept.
    s.alternatives = s.alternatives.filter((c) => distanceKm(near, c) > 5).slice(0, 3);
    const out = await editPlan(d.plan, d.requirements, { op: 'more', stopId: s.id, near }, deps());
    const now = out.plan.stops.at(-1)!;
    expect(now.candidate.id).toBe(s.candidate.id);
    const fresh = now.alternatives.slice(s.alternatives.length);
    expect(fresh.length).toBeGreaterThan(0);
    expect(distanceKm(near, fresh[0]!)).toBeLessThan(5);
  });
});

describe('what is on in cinemas', () => {
  const page = (slug: string, films: string[]) =>
    `<script>{"url":"https://www.showfind.app/en/sg/cinemas/${slug}/"}</script>
<a class="date-option selected" href="?date=2026-12-26">26</a>` +
    films
      .map(
        (f) => `<article class="movie-row"><h3>${f}</h3><span>120 min</span>
<a aria-label="${f}, 26 December 2026, 7:00 pm, book"><time dateTime="2026-12-26T11:00:00.000Z">7</time></a></article>`,
      )
      .join('');
  const run = async (fetchFn: typeof fetch) => {
    const kept = new Map<string, unknown>();
    const cache = {
      get: async (k: string) => kept.get(k) ?? null,
      set: async (k: string, v: unknown) => void kept.set(k, v),
    };
    const d = { fetchFn, cache, now: NOW, allow: async () => true };
    return { first: await filmsNow(d, '2026-12-26'), again: () => filmsNow(d, '2026-12-26') };
  };
  it('puts the programmes together, most widely shown first, and reads them once', async () => {
    let asked = 0;
    const { first, again } = await run((async (url: string) => {
      asked++;
      if (url.endsWith('robots.txt')) return new Response('User-agent: *\nAllow: /');
      const slug = /cinemas\/([^/]+)\//.exec(url)![1]!;
      return new Response(page(slug, slug.startsWith('gv') ? ['Dune', 'King'] : ['Dune']));
    }) as unknown as typeof fetch);
    expect(first!.films.map((f) => [f.title, f.cinemas])).toEqual([
      ['Dune', 5],
      ['King', 3],
    ]);
    const n = asked;
    await again();
    expect(asked).toBe(n);
  });
  it('says nothing when Showfind does not want us', async () => {
    const { first } = await run((async () => new Response('no', { status: 403 })) as typeof fetch);
    expect(first).toBeNull();
  });
});

describe('ways to get there', () => {
  it('offers different routes, walking when it is close, and a car', async () => {
    const ride = (route: string, sec: number) => ({
      duration: sec,
      legs: [{ mode: 'BUS', routeShortName: route, duration: sec, from: { name: 'A' }, to: { name: 'B' } }], // prettier-ignore
    });
    const f = (async (url: string) =>
      Response.json(
        /routeType=pt/.test(url)
          ? { plan: { itineraries: [ride('66', 900), ride('66', 960), ride('105', 1200)] } }
          : { route_summary: { total_time: 600 }, route_geometry: 'x' },
      )) as unknown as typeof fetch;
    const got = await wayOptions({ lat: 1.333, lng: 103.742 }, { lat: 1.345, lng: 103.75 }, '2026-12-26', '10:00', async () => 't', '', f); // prettier-ignore
    expect(got.map((l) => l.segments?.[0]?.line ?? l.mode)).toEqual(['66', '105', 'walk', 'drive']);
  });
});

describe('a broad list with reasons (ADR-079)', () => {
  const home = { lat: 1.3151, lng: 103.7654 }; // Clementi
  const plan = async (steps: { what: string; note?: string }[]) => {
    const r = await generate('', deps(), { steps, date: '2026-12-27' });
    if (r.kind !== 'plan') throw new Error('expected a plan');
    return r;
  };
  it('finds many different answers to "run": open air, tracks and gyms', async () => {
    const r = await plan([{ what: 'run' }]);
    const cards = orderDeck(cardsOf(r.plan.stops[0]!), { from: [home] });
    expect(cards.length).toBeGreaterThan(60);
    const lanes = new Set(cards.slice(0, 60).map((c) => c.lane));
    expect(lanes.size).toBeGreaterThanOrEqual(3);
    // No chain fills the first screen.
    expect(cards.slice(0, 10).filter((c) => /^Anytime/.test(c.name)).length).toBeLessThanOrEqual(1);
  });
  it('knows every open cinema for "movie"', async () => {
    const r = await plan([{ what: 'movie' }]);
    expect(cardsOf(r.plan.stops[0]!).length).toBeGreaterThan(18);
  });
  it('puts what the note asks for ahead of a shorter walk', async () => {
    const r = await plan([{ what: 'run', note: 'outdoors' }]);
    const cards = orderDeck(cardsOf(r.plan.stops[0]!), { from: [home] });
    expect(cards.slice(0, 6).every((c) => c.met?.[0]?.state !== 'no')).toBe(true);
  });
  it('always says how far the first ten are, nearest first of all, for one and for two', async () => {
    const r = await plan([{ what: 'korean food' }]);
    const both = [
      { name: 'You', ...home },
      { name: 'Ben', lat: 1.3, lng: 103.8 },
    ];
    for (const from of [both.slice(0, 1), both]) {
      const cards = orderDeck(cardsOf(r.plan.stops[0]!), { from });
      // The nearest of the ones beyond doubt: being right comes before being close (ADR-097).
      const nearest = cards
        .filter((c) => c.trust === 2)
        .reduce((a, b) => (farFor(b, from) < farFor(a, from) ? b : a));
      expect(cards.indexOf(nearest)).toBeLessThan(3);
      for (const c of cards.slice(0, WHY_CARDS)) {
        const why = cardReasons(c, { from, nearest: c === nearest });
        expect(why[0]!.key).toBe('near');
        expect(why[0]!.text).toMatch(/\d+ min/);
      }
      expect(cardReasons(nearest, { from, nearest: true })[0]!.text).toMatch(
        from.length === 1 ? /^Nearest to you/ : /^Nearest to both of you/,
      );
    }
  });
  it('keeps the order the activities were moved into', async () => {
    const d = await day();
    const ids = d.plan.stops.map((s) => s.id);
    const turned = [ids[1]!, ids[0]!, ...ids.slice(2)];
    const picks = turned.map((stopId) => ({
      stopId,
      candidateId: d.plan.stops.find((s) => s.id === stopId)!.candidate.id,
    }));
    const out = await applyEdit(d.plan, d.requirements, { op: 'choose', picks }, deps());
    expect(out.plan.stops.map((s) => s.id)).toEqual(turned);
  });
});
