import { describe, expect, it } from 'vitest';

import type { PlaceCategory, PlaceTag, PriceBand } from './constants.ts';
import {
  relaxedMessage,
  scorePlace,
  suggestPlaces,
  WEIGHTS,
  type Candidate,
  type ScoringInput,
} from './scoring.ts';

const NOW = new Date('2026-12-07T04:00:00Z'); // 12:00 in Singapore

function place(id: string, over: Partial<Candidate> = {}): Candidate {
  return {
    id,
    category: 'cafe',
    area: 'Clementi',
    priceBand: 1,
    tags: [],
    status: 'active',
    walkMinutes: 12,
    openingHours: null,
    createdAt: '2025-01-01T00:00:00Z',
    ...over,
  };
}

function input(places: Candidate[], over: Partial<ScoringInput> = {}): ScoringInput {
  return {
    seed: 'plan-1',
    now: NOW,
    filters: { budgetMax: null, areas: [], tags: [], startsAt: null },
    places,
    creatorHearts: new Set(),
    creatorVisits: new Map(),
    friendHearts: new Map(),
    audienceSize: 0,
    ...over,
  };
}

const cats: PlaceCategory[] = ['cafe', 'hawker', 'outdoor', 'museum', 'sport', 'dessert', 'other'];
const many = (n: number, over: (i: number) => Partial<Candidate> = () => ({})) =>
  Array.from({ length: n }, (_, i) =>
    place(`p${String(i).padStart(2, '0')}`, { category: cats[i % cats.length], ...over(i) }),
  );

describe('scorePlace', () => {
  it('applies every weight from spec 7.3', () => {
    const p = place('a', {
      tags: ['supper', 'under_10'],
      walkMinutes: 5,
      createdAt: '2026-12-01T00:00:00Z',
    });
    const { score, breakdown } = scorePlace(
      p,
      input([p], {
        filters: { budgetMax: null, areas: [], tags: ['supper', 'free'], startsAt: null },
        creatorHearts: new Set(['a']),
        friendHearts: new Map([['a', ['f1', 'f2']]]),
        audienceSize: 4,
      }),
    );
    const expected =
      3.0 * 1 + 2.0 * (2 / 4) + 0.5 * 2 + 1.0 * 0.5 + 0.8 * 1 + 0.3 * 1 + breakdown.jitter;
    expect(score).toBeCloseTo(expected, 10);
    expect(breakdown).toMatchObject({
      creatorHearted: 1,
      friendsWhoHearted: 2,
      tagMatchRatio: 0.5,
      shortWalk: true,
      fresh: true,
      visitedRecently: false,
    });
  });

  it('caps social proof at 5 friends and guards a zero audience', () => {
    const p = place('a');
    const friends = Array.from({ length: 9 }, (_, i) => `f${i}`);
    const { breakdown, score } = scorePlace(
      p,
      input([p], { friendHearts: new Map([['a', friends]]), audienceSize: 0 }),
    );
    expect(score - breakdown.jitter).toBeCloseTo(2.0 * 9 + 0.5 * 5, 10);
  });

  it('penalises places visited in the last 60 days only', () => {
    const p = place('a');
    const recent = scorePlace(
      p,
      input([p], { creatorVisits: new Map([['a', '2026-11-20']]) }),
    ).breakdown;
    const old = scorePlace(
      p,
      input([p], { creatorVisits: new Map([['a', '2026-08-01']]) }),
    ).breakdown;
    expect(recent.visitedRecently).toBe(true);
    expect(old.visitedRecently).toBe(false);
  });

  it('keeps jitter deterministic and smaller than any real signal', () => {
    const p = place('a');
    const one = scorePlace(p, input([p])).breakdown.jitter;
    const two = scorePlace(p, input([p])).breakdown.jitter;
    expect(one).toBe(two);
    expect(one).toBeGreaterThanOrEqual(0);
    expect(one).toBeLessThan(WEIGHTS.jitterMax);
    expect(WEIGHTS.jitterMax).toBeLessThan(WEIGHTS.freshness);
  });
});

describe('suggestPlaces', () => {
  it('returns five places with no hearts and no friends', () => {
    const r = suggestPlaces(input(many(12)));
    expect(r.suggestions).toHaveLength(5);
    expect(r.relaxed).toEqual([]);
  });

  it('ranks the creator’s hearts and friends’ overlap first', () => {
    const places = many(10);
    const r = suggestPlaces(
      input(places, {
        creatorHearts: new Set(['p07']),
        friendHearts: new Map([['p03', ['f1', 'f2', 'f3']]]),
        audienceSize: 3,
      }),
    );
    expect(r.suggestions[0]!.placeId).toBe('p03'); // 2.0 + 1.5 = 3.5 beats 3.0
    expect(r.suggestions[1]!.placeId).toBe('p07');
  });

  it('allows at most two places from the same category', () => {
    const places = [
      ...Array.from({ length: 6 }, (_, i) => place(`h${i}`, { category: 'hawker' })),
      place('c1', { category: 'cafe' }),
      place('c2', { category: 'cafe' }),
      place('o1', { category: 'outdoor' }),
    ];
    const hearts = new Set(['h0', 'h1', 'h2', 'h3', 'h4', 'h5']);
    const r = suggestPlaces(input(places, { creatorHearts: hearts }));
    const counts = new Map<string, number>();
    for (const s of r.suggestions) {
      const c = places.find((p) => p.id === s.placeId)!.category;
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
    expect(r.suggestions).toHaveLength(5);
    expect(r.diversityRelaxed).toBe(false);
  });

  it('lifts the category cap only when there are not enough other places', () => {
    const places = Array.from({ length: 6 }, (_, i) => place(`h${i}`, { category: 'hawker' }));
    const r = suggestPlaces(input(places));
    expect(r.suggestions).toHaveLength(5);
    expect(r.diversityRelaxed).toBe(true);
  });

  it('applies hard filters: status, budget, area, tags, opening hours', () => {
    const closedAtNoon = {
      mon: [],
      tue: [],
      wed: [],
      thu: [],
      fri: [],
      sat: [],
      sun: [['18:00', '23:00']],
    } as const;
    const places = [
      place('ok1', { tags: ['supper'] as PlaceTag[], category: 'hawker' }),
      place('ok2', { tags: ['supper'] as PlaceTag[], category: 'cafe' }),
      place('ok3', { tags: ['supper'] as PlaceTag[], category: 'outdoor' }),
      place('hidden', { status: 'hidden', tags: ['supper'] }),
      place('pricey', { priceBand: 3 as PriceBand, tags: ['supper'] }),
      place('far', { area: 'Jurong East', tags: ['supper'] }),
      place('notag', { tags: [] }),
      place('shut', { tags: ['supper'], openingHours: closedAtNoon }),
    ];
    const r = suggestPlaces(
      input(places, {
        filters: {
          budgetMax: 2,
          areas: ['Clementi'],
          tags: ['supper'],
          startsAt: new Date('2026-12-06T04:00:00Z'), // Sunday 12:00 SGT
        },
      }),
    );
    expect(r.suggestions.map((s) => s.placeId).sort()).toEqual(['ok1', 'ok2', 'ok3']);
    expect(r.relaxed).toEqual([]);
  });

  it('relaxes area first, then tags, and says so', () => {
    const places = [
      place('a', { area: 'Clementi', tags: [] }),
      place('b', { area: 'Jurong East', tags: ['free'], category: 'outdoor' }),
      place('c', { area: 'Dover', tags: [], category: 'hawker' }),
      place('d', { area: 'Dover', tags: [], category: 'museum' }),
    ];
    const r = suggestPlaces(
      input(places, {
        filters: { budgetMax: null, areas: ['Clementi'], tags: ['free'], startsAt: null },
      }),
    );
    expect(r.relaxed).toEqual(['area', 'tags']);
    // Stage 1 (area relaxed, tags kept) outranks stage 2 (both relaxed).
    expect(r.suggestions[0]!.placeId).toBe('b');
    expect(r.suggestions[0]!.stage).toBe(1);
    expect(relaxedMessage(r)).toMatch(/areas and vibe tags/);
  });

  it('only reports relaxing filters the user actually set', () => {
    const r = suggestPlaces(input([place('a')]));
    expect(r.relaxed).toEqual([]);
    expect(relaxedMessage(r)).toBeNull();
  });

  it('never relaxes budget or opening hours', () => {
    const r = suggestPlaces(
      input([place('a', { priceBand: 4 }), place('b', { priceBand: 3 })], {
        filters: { budgetMax: 1, areas: [], tags: [], startsAt: null },
      }),
    );
    expect(r.suggestions).toEqual([]);
  });

  it('is deterministic for the same seed and varies across seeds on ties', () => {
    const places = many(20);
    const a = suggestPlaces(input(places, { seed: 'x' })).suggestions.map((s) => s.placeId);
    const b = suggestPlaces(input(places, { seed: 'x' })).suggestions.map((s) => s.placeId);
    expect(a).toEqual(b);
    const seeds = ['s1', 's2', 's3', 's4', 's5', 's6'].map((seed) =>
      suggestPlaces(input(places, { seed }))
        .suggestions.map((s) => s.placeId)
        .join(),
    );
    expect(new Set(seeds).size).toBeGreaterThan(1);
  });
});

describe('interests', () => {
  it('boosts places that fit the creator’s free-time interests', () => {
    const hawker = place('h', { category: 'hawker' });
    const museum = place('m', { category: 'museum' });
    const base = input([hawker, museum], { creatorInterests: ['hawker_hunting', 'supper'] });
    const h = scorePlace(hawker, base);
    const m = scorePlace(museum, base);
    expect(h.breakdown.interestFit).toBeCloseTo(1 / 3, 10);
    expect(m.breakdown.interestFit).toBe(0);
    expect(h.score - h.breakdown.jitter).toBeCloseTo(WEIGHTS.interestFit / 3, 10);
  });

  it('ignores unknown keys and caps the fit at 1', () => {
    const p = place('a', { category: 'sport' });
    const r = scorePlace(
      p,
      input([p], { creatorInterests: ['gym', 'climbing', 'badminton', 'football', 'nope'] }),
    );
    expect(r.breakdown.interestFit).toBe(1);
  });
});
