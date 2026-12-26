import { SAMPLE_LISTINGS } from '@kaki/shared';

import { sampleToListing } from '@/lib/backend/demo';

import {
  activeFilterCount,
  applyListingFilters,
  closingSoon,
  EMPTY_FILTERS,
  fitsAgeBand,
  isClosed,
  sortForFeed,
  topAreas,
  whenWindow,
  type ListingFilters,
} from './filters';

// Tue 8 Dec 2026, 10:00 AM Singapore.
const NOW = Date.parse('2026-12-08T02:00:00Z');
const all = SAMPLE_LISTINGS.map((s) => sampleToListing(s, NOW));
const by = (slug: string) => all.find((l) => l.slug === slug)!;
const run = (f: Partial<ListingFilters>, band: 'teen' | 'adult' | null = null) =>
  applyListingFilters(all, { ...EMPTY_FILTERS, ...f }, NOW, band).map((l) => l.slug);

describe('listing filters', () => {
  it('hide completed and cancelled listings unless asked', () => {
    expect(run({})).not.toContain('sample-heritage-walk'); // ended 3 days ago
    expect(run({})).not.toContain('sample-cancelled-picnic');
    expect(run({ includeClosed: true })).toContain('sample-heritage-walk');
    expect(isClosed(by('sample-cancelled-picnic'), NOW)).toBe(true);
  });

  it('filter by type and category', () => {
    expect(run({ types: ['volunteering'] }).sort()).toEqual(
      ['sample-beach-clean-up', 'sample-coding-for-seniors', 'sample-weekend-tuition'].sort(),
    );
    expect(run({ categories: ['environment'] })).toEqual(['sample-beach-clean-up']);
  });

  it('search matches title, organiser, area, tags and skills, word by word', () => {
    expect(run({ query: 'beach' })).toEqual(['sample-beach-clean-up']);
    expect(run({ query: 'clementi games' })).toEqual(['sample-board-games-night']);
    expect(run({ query: 'figma' })).toEqual(['sample-design-internship']);
    expect(run({ query: 'board games' })).toContain('sample-board-games-night');
    expect(run({ query: 'zzz' })).toEqual([]);
  });

  it('price: free, and under $20 counts free, pay-what-you-can and cheap', () => {
    expect(run({ price: 'free' })).not.toContain('sample-screen-printing');
    expect(run({ price: 'p0_10' })).toContain('sample-open-mic');
    expect(run({ price: 'p0_10' })).not.toContain('sample-screen-printing');
  });

  it('dates: today, the coming weekend, the next 7 days; undated listings drop out', () => {
    expect(run({ when: 'today' })).toEqual(['sample-board-games-night']);
    const week = run({ when: 'week' });
    expect(week).toContain('sample-beach-clean-up'); // in 4 days
    expect(week).not.toContain('sample-weekend-tuition'); // ongoing, no date
    // Tue 8 Dec -> weekend is Sat 12 - Sun 13 Dec.
    const [from, to] = whenWindow('weekend', NOW)!;
    expect(new Date(from).toISOString()).toBe('2026-12-11T16:00:00.000Z');
    expect(new Date(to).toISOString()).toBe('2026-12-13T16:00:00.000Z');
    expect(run({ when: 'weekend' })).toEqual(['sample-beach-clean-up']); // Sat 12 Dec, 8 AM
  });

  it('age fit uses the listing limits and the viewer band only', () => {
    expect(fitsAgeBand(by('sample-design-internship'), 'teen')).toBe(false); // 18+
    expect(fitsAgeBand(by('sample-youth-leadership'), 'teen')).toBe(true); // 16-25
    expect(run({ fitsMyAge: true }, 'teen')).not.toContain('sample-design-internship');
    expect(run({ fitsMyAge: true }, null)).toContain('sample-design-internship');
  });

  it('areas and counts', () => {
    expect(run({ areas: ['Clementi'] })).toEqual(['sample-board-games-night']);
    expect(topAreas(all).length).toBeGreaterThan(5);
    expect(activeFilterCount({ ...EMPTY_FILTERS, types: ['event'], price: 'free' })).toBe(2);
  });

  it('feed order puts what needs attention first', () => {
    const order = sortForFeed(all, NOW).map((l) => l.slug);
    expect(order.indexOf('sample-screen-printing')).toBeLessThan(order.indexOf('sample-run-club'));
    expect(order.at(-1)).toBe('sample-cancelled-picnic');
    expect(closingSoon(by('sample-screen-printing'), NOW)).toBe(true);
  });
});
