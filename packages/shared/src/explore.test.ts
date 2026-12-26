import { describe, expect, it } from 'vitest';

import {
  EMPTY_EXPLORE_FILTERS,
  exploreFeed,
  inferPlaceWeather,
  listingCostBand,
  matchesExplore,
  orderExplore,
  placeCostBand,
  placeTopic,
  runningLabel,
  toggle,
  topicCounts,
  type ExploreEntry,
} from './explore.ts';

const TODAY = '2026-12-18';
const place = (id: string, o: Partial<ExploreEntry> = {}): ExploreEntry => ({
  kind: 'place',
  id,
  title: `Place ${id}`,
  haystack: `place ${id} bedok`,
  topic: 'outdoors',
  weather: null,
  costBand: 'free',
  startsOn: null,
  endsOn: null,
  hasPhoto: true,
  ...o,
});
const event = (
  id: string,
  startsOn: string | null,
  o: Partial<ExploreEntry> = {},
): ExploreEntry => ({
  kind: 'event',
  id,
  title: `Event ${id}`,
  haystack: `event ${id} esplanade`,
  topic: 'music_performance',
  weather: 'indoor',
  costBand: 'under_10',
  startsOn,
  endsOn: startsOn,
  ...o,
  hasPhoto: true,
});

describe('filters', () => {
  it('ANDs filter kinds and ORs topics', () => {
    const f = {
      ...EMPTY_EXPLORE_FILTERS,
      topics: ['outdoors', 'food'] as const,
      budget: 'free' as const,
    };
    expect(matchesExplore(place('a'), { ...f, topics: [...f.topics] })).toBe(true);
    expect(
      matchesExplore(place('a', { costBand: 'under_10' }), { ...f, topics: [...f.topics] }),
    ).toBe(false);
    expect(matchesExplore(event('e', TODAY), { ...f, topics: [...f.topics] })).toBe(false);
  });
  it('null weather or cost hides an item only when that filter is on', () => {
    const p = place('a', { weather: null, costBand: null });
    expect(matchesExplore(p, EMPTY_EXPLORE_FILTERS)).toBe(true);
    expect(matchesExplore(p, { ...EMPTY_EXPLORE_FILTERS, weather: 'outdoor' })).toBe(false);
    expect(matchesExplore(p, { ...EMPTY_EXPLORE_FILTERS, budget: 'under_25' })).toBe(false);
  });
  it('budget includes everything cheaper', () => {
    const f = { ...EMPTY_EXPLORE_FILTERS, budget: 'under_25' as const };
    expect(matchesExplore(place('a', { costBand: 'free' }), f)).toBe(true);
    expect(matchesExplore(place('a', { costBand: 'under_25' }), f)).toBe(true);
    expect(matchesExplore(place('a', { costBand: 'over_25' }), f)).toBe(false);
  });
  it('type, query, friends and for-you', () => {
    expect(matchesExplore(event('e', TODAY), { ...EMPTY_EXPLORE_FILTERS, type: 'place' })).toBe(
      false,
    );
    expect(matchesExplore(place('a'), { ...EMPTY_EXPLORE_FILTERS, query: 'Bedok place' })).toBe(
      true,
    );
    expect(matchesExplore(place('a'), { ...EMPTY_EXPLORE_FILTERS, query: 'jurong' })).toBe(false);
    const ctx = { friendItems: new Set(['place:a']), forYouTopics: new Set(['outdoors'] as const) };
    expect(matchesExplore(place('a'), { ...EMPTY_EXPLORE_FILTERS, friends: true }, ctx)).toBe(true);
    expect(matchesExplore(place('b'), { ...EMPTY_EXPLORE_FILTERS, friends: true }, ctx)).toBe(
      false,
    );
    expect(matchesExplore(event('e', TODAY), { ...EMPTY_EXPLORE_FILTERS, forYou: true }, ctx)).toBe(
      false,
    );
  });
  it('single-select chips toggle off on re-tap', () => {
    expect(toggle(null, 'free')).toBe('free');
    expect(toggle('free', 'free')).toBe(null);
    expect(toggle('free', 'under_10')).toBe('under_10');
  });
});

describe('ordering', () => {
  it('dated events soonest first, one place after each, then places, then undated', () => {
    const out = orderExplore(
      [
        place('p1'),
        place('p2'),
        place('p3', { hasPhoto: false }),
        event('later', '2026-12-30'),
        event('tbc', null),
        event('soon', '2026-12-20'),
        event('running', '2026-12-01', { endsOn: '2027-01-03' }),
        event('over', '2026-12-01', { endsOn: '2026-12-10' }),
      ],
      TODAY,
    );
    expect(out.map((e) => e.id)).toEqual(['running', 'p1', 'soon', 'p2', 'later', 'p3', 'tbc']);
    expect(out.at(-1)!.section).toBe('tbc');
    expect(out[0]!.section).toBe('main');
  });
  it('never puts undated events first, even with no dated ones', () => {
    const out = orderExplore([event('tbc', null), place('p1')], TODAY);
    expect(out.map((e) => e.id)).toEqual(['p1', 'tbc']);
  });
  it('pages and counts', () => {
    const entries = [place('p1'), place('p2', { topic: 'food' }), event('e', TODAY)];
    const r = exploreFeed(entries, { ...EMPTY_EXPLORE_FILTERS, topics: ['food'] }, TODAY, {
      offset: 0,
      limit: 1,
    });
    expect(r.total).toBe(1);
    expect(r.items.map((i) => i.id)).toEqual(['p2']);
    expect(r.counts).toEqual({ outdoors: 1, food: 1, music_performance: 1 });
    expect(topicCounts(entries, { ...EMPTY_EXPLORE_FILTERS, type: 'place' }, TODAY)).toEqual({
      outdoors: 1,
      food: 1,
    });
  });
});

describe('labels and backfills', () => {
  it('running label only with real dates spanning today', () => {
    expect(runningLabel({ startsOn: '2026-12-01', endsOn: '2027-01-03' }, TODAY)).toBe(
      'Now · until 3 Jan',
    );
    expect(runningLabel({ startsOn: '2026-12-20', endsOn: '2027-01-03' }, TODAY)).toBe(null);
    expect(runningLabel({ startsOn: TODAY, endsOn: TODAY }, TODAY)).toBe(null);
    expect(runningLabel({ startsOn: null, endsOn: null }, TODAY)).toBe(null);
  });
  it('cost bands mirror the generated columns', () => {
    expect(placeCostBand(0)).toBe('free');
    expect(placeCostBand(1)).toBe('under_10');
    expect(placeCostBand(2)).toBe('under_25');
    expect(placeCostBand(4)).toBe('over_25');
    expect(listingCostBand({ priceType: 'free', priceMin: null, priceMax: null })).toBe('free');
    expect(listingCostBand({ priceType: 'paid', priceMin: 5, priceMax: 12 })).toBe('under_25');
    expect(listingCostBand({ priceType: 'varies', priceMin: null, priceMax: null })).toBe(null);
  });
  it('weather is inferred only where reliable', () => {
    expect(inferPlaceWeather({ indoor: true, kind: 'park' })).toBe('indoor');
    expect(inferPlaceWeather({ indoor: false, kind: 'hawker' })).toBe('sheltered');
    expect(inferPlaceWeather({ indoor: false, kind: 'park' })).toBe('outdoor');
    expect(inferPlaceWeather({ indoor: false, kind: 'cafe' })).toBe(null);
    expect(inferPlaceWeather({ indoor: false, kind: null })).toBe(null);
  });
  it('place topics', () => {
    expect(placeTopic('hawker')).toBe('food');
    expect(placeTopic('park')).toBe('outdoors');
    expect(placeTopic('library')).toBe('education');
    expect(placeTopic('mall')).toBe(null);
  });
});
