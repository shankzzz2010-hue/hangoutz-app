import { describe, expect, it } from 'vitest';
import { fixSpelling, readSearch } from './searchWords.ts';

const SAT = '2026-12-26';
describe('what a search means', () => {
  it('reads when', () => {
    expect(readSearch('things to do this weekend', SAT)).toMatchObject({
      rest: '',
      days: { from: '2026-12-26', to: '2026-12-27' },
    });
    expect(readSearch('concerts tonight', SAT)).toMatchObject({
      rest: 'concerts',
      days: { from: SAT, to: SAT },
    });
    expect(readSearch('this weekend', '2026-12-27').days).toEqual({ from: '2026-12-27', to: '2026-12-27' }); // prettier-ignore
    expect(readSearch('weekend', '2026-12-28').days).toEqual({ from: '2027-01-02', to: '2027-01-03' }); // prettier-ignore
  });
  it('reads rain, free and events', () => {
    expect(readSearch('rainy day', SAT)).toMatchObject({ rest: '', indoors: true });
    expect(readSearch('free things to do in tampines', SAT)).toMatchObject({ rest: 'tampines', free: true }); // prettier-ignore
    expect(readSearch("what's on", SAT)).toMatchObject({ rest: '', events: true });
  });
  it('leaves names and activities alone', () => {
    for (const q of ['lau pa sat', 'free diving', 'cafe hopping', 'things for the home'])
      expect(readSearch(q, SAT)).toEqual({ rest: q, days: null, free: false, indoors: false, events: false }); // prettier-ignore
  });
});

describe('spelling', () => {
  it('mends a slip and never a word it knows', () => {
    expect(fixSpelling('badmintn', [])).toBe('badminton');
    expect(fixSpelling('boweling', [])).toBe('bowling');
    expect(fixSpelling('tampnies', ['Tampines Round Market'])).toBe('tampines');
    expect(fixSpelling('badminton', [])).toBeNull();
    expect(fixSpelling('qwertyuiop', ['Tampines'])).toBeNull();
  });
});
