import { describe, expect, it } from 'vitest';

import { isoToLocal, localToIso, sgDateTime } from './listings';

describe('Singapore datetime inputs', () => {
  it('shows UTC instants in Singapore time and reads inputs back as Singapore time', () => {
    expect(isoToLocal('2026-12-20T01:30:00Z')).toBe('2026-12-20T09:30');
    expect(localToIso('2026-12-20T09:30')).toBe('2026-12-20T09:30:00+08:00');
    expect(Date.parse(localToIso(isoToLocal('2026-12-20T17:00:00Z'))!)).toBe(
      Date.parse('2026-12-20T17:00:00Z'),
    );
    expect(sgDateTime(null)).toBe('');
    expect(localToIso('')).toBeNull();
  });
});
