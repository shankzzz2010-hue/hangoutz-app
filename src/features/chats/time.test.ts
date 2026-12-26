import { formatChatTime } from './time';

// 2026-12-07 is a Monday. 12:00 in Singapore = 04:00 UTC.
const NOW = Date.parse('2026-12-07T04:00:00Z');

describe('formatChatTime', () => {
  it('shows the time for messages from today (Singapore)', () => {
    expect(formatChatTime('2026-12-07T01:30:00Z', NOW)).toBe('9:30 AM');
  });
  it('uses the Singapore day, not UTC', () => {
    // 23:30 UTC on the 6th is 7:30 AM on the 7th in Singapore: still today.
    expect(formatChatTime('2026-12-06T23:30:00Z', NOW)).toBe('7:30 AM');
  });
  it('shows the weekday within the last week', () => {
    expect(formatChatTime('2026-12-05T04:00:00Z', NOW)).toBe('Sat');
  });
  it('shows the date for older messages', () => {
    expect(formatChatTime('2026-11-20T04:00:00Z', NOW)).toBe('20 Nov');
  });
});
