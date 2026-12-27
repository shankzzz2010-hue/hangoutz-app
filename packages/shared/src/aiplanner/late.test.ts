import { describe, expect, it } from 'vitest';

import { endMinutes, runningStarts, toHHMM } from './time.ts';

describe('days that run past midnight', () => {
  it('reads an end before the start as the next morning', () => {
    expect(endMinutes('19:00', '02:00')).toBe(26 * 60);
    expect(endMinutes('19:00', '00:00')).toBe(24 * 60);
    expect(endMinutes('10:00', '18:00')).toBe(18 * 60);
    expect(endMinutes(null, '01:00')).toBe(25 * 60);
  });
  it('wraps the clock and keeps counting up', () => {
    expect(toHHMM(25 * 60 + 30)).toBe('01:30');
    expect(runningStarts([{ start: '21:00' }, { start: '23:10' }, { start: '00:45' }])).toEqual([1260, 1390, 1485]); // prettier-ignore
    // A stop that is simply out of order is not tomorrow.
    expect(runningStarts([{ start: '14:00' }, { start: '12:00' }])).toEqual([840, 720]);
  });
});
