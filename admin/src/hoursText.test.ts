import { describe, expect, it } from 'vitest';

import { hoursToText, textToHours } from './hoursText';

const blank = { mon: '', tue: '', wed: '', thu: '', fri: '', sat: '', sun: '' };

describe('opening hours text', () => {
  it('parses ranges, split shifts, closed days and past-midnight', () => {
    const r = textToHours({
      ...blank,
      mon: '8:00-22:00',
      tue: '11:00-14:30, 17:30–22:00',
      wed: 'Closed',
      fri: '18:00-02:00',
    });
    expect(r.error).toBeNull();
    expect(r.hours).toEqual({
      mon: [['08:00', '22:00']],
      tue: [
        ['11:00', '14:30'],
        ['17:30', '22:00'],
      ],
      wed: [],
      fri: [['18:00', '02:00']],
    });
  });
  it('round-trips', () => {
    const h = { mon: [['08:00', '22:00']] as [string, string][], sun: [] };
    expect(textToHours(hoursToText(h)).hours).toEqual(h);
  });
  it('treats all blank as unknown and reports bad input', () => {
    expect(textToHours(blank)).toEqual({ hours: null, error: null });
    expect(textToHours({ ...blank, sat: 'noon till late' }).error).toMatch(/SAT/);
  });
});
