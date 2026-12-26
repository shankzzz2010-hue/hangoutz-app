import {
  combine,
  dayOptions,
  defaultTitle,
  formatDay,
  formatTime,
  planWhen,
  sgStartOfDay,
} from './time';

describe('plan time helpers (Singapore time)', () => {
  // 2026-12-12 is a Saturday. 06:00 UTC = 14:00 in Singapore.
  const sat2pm = new Date('2026-12-12T06:00:00Z');

  it('formats in Singapore time regardless of device zone', () => {
    expect(formatDay(sat2pm)).toBe('Sat 12 Dec');
    expect(formatTime(sat2pm)).toBe('2:00 PM');
    expect(planWhen(sat2pm.toISOString())).toEqual(['Sat 12 Dec', '2:00 PM']);
    expect(planWhen(null)).toEqual(['Date to be decided']);
  });

  it('finds Singapore midnight even late at night UTC', () => {
    // 20:00 UTC on the 11th is already 04:00 on the 12th in Singapore.
    expect(sgStartOfDay(new Date('2026-12-11T20:00:00Z')).toISOString()).toBe(
      '2026-12-11T16:00:00.000Z',
    );
  });

  it('labels today and tomorrow, then dates', () => {
    const days = dayOptions(new Date('2026-12-07T02:00:00Z'), 3);
    expect(days.map((d) => d.label)).toEqual(['Today', 'Tomorrow', 'Wed 9 Dec']);
  });

  it('combines a day and a slot', () => {
    const day = sgStartOfDay(sat2pm);
    expect(combine(day, '14:00').toISOString()).toBe(sat2pm.toISOString());
    expect(defaultTitle(combine(day, '21:30'))).toBe('Saturday supper');
    expect(defaultTitle(sat2pm)).toBe('Saturday hangout');
  });
});
