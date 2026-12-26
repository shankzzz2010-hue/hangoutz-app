import { tonightMinutes, weekendDays } from '../timeline';
import { askWhen, audienceLabel, inLabel } from './askText';

// Thursday 24 December 2026, 3pm in Singapore.
const NOW = Date.parse('2026-12-24T07:00:00Z');
const sg = (d: string) => new Date(`${d}+08:00`).toISOString();

it('says when the way a friend would', () => {
  expect(askWhen(null, NOW)).toBe('Any time, not decided');
  expect(askWhen(sg('2026-12-24T19:00'), NOW)).toMatch(/^Tonight, 7/);
  expect(askWhen(sg('2026-12-24T16:00'), NOW)).toMatch(/^Today, 4/);
  expect(askWhen(sg('2026-12-25T15:00'), NOW)).toMatch(/^Tomorrow, 3/);
  expect(askWhen(sg('2026-12-27T15:00'), NOW)).toMatch(/27/);
});

it('tonight is seven, or soon when it is already later', () => {
  expect(tonightMinutes(NOW)).toBe(19 * 60);
  expect(tonightMinutes(Date.parse(sg('2026-12-24T20:10')))).toBe(21 * 60);
  // Never past midnight: that would be tomorrow.
  expect(tonightMinutes(Date.parse(sg('2026-12-24T23:20')))).toBe(23 * 60 + 45);
});

it('this weekend is Saturday and Sunday, or what is left of it', () => {
  const days = (iso: string) => weekendDays(Date.parse(iso)).map((d) => d.toISOString());
  expect(days(sg('2026-12-24T15:00'))).toEqual([sg('2026-12-26T00:00'), sg('2026-12-27T00:00')]);
  expect(days(sg('2026-12-26T09:00'))).toEqual([sg('2026-12-26T00:00'), sg('2026-12-27T00:00')]);
  expect(days(sg('2026-12-27T09:00'))).toEqual([sg('2026-12-27T00:00')]);
});

it('counts who is in without ever saying who, or who else was asked', () => {
  expect(inLabel({ inCount: 1, isMine: true })).toBe('No answers yet');
  expect(inLabel({ inCount: 2, isMine: true })).toBe('1 friend is in');
  expect(inLabel({ inCount: 1, isMine: false })).toBe('Be the first to say yes');
  expect(inLabel({ inCount: 3, isMine: false })).toBe('3 in so far');
  expect(audienceLabel('close')).toBe('Sent to close friends');
});
