import { describe, expect, it } from 'vitest';

import { readHowLong, sayMinutes } from './outings.ts';

describe('how long', () => {
  it.each([
    ['1h', 60], ['2 hours', 120], ['1.5h', 90], ['90 min', 90], ['45 mins', 45], ['2h30', 150], ['2h 15m', 135],
    ['an hour', 60], ['two hours', 120], ['1 and a half hours', 90], ['3', 180], ['90', 90], ['half day', 300],
    ['half a day', 300], ['full day', 480], ['the whole day', 480], ['till 6pm', 240], ['until 6', 240],
    ['till 1am', 660], ['about 2 hours', 120], ['half an hour', 30], ['afternoon', 300],
  ])('%s', (said, minutes) => {
    // They set off at 2pm.
    expect(readHowLong(said, 14 * 60)).toBe(minutes);
  }); // prettier-ignore
  it.each(['', 'soon', 'bananas', '5 min', '40h'])('does not make up a time for "%s"', (said) => {
    expect(readHowLong(said, 14 * 60)).toBeNull();
  });
  it('says it back plainly', () => {
    expect([45, 60, 150].map(sayMinutes)).toEqual(['45 min', '1 hour', '2 h 30 min']);
  });
});
