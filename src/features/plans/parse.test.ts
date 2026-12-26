import { parsePlan } from './parse';

// Wed 16 Dec 2026, 3pm Singapore time.
const NOW = Date.parse('2026-12-16T07:00:00Z');
const PLACES = [
  { id: 'lps', name: 'Lau Pa Sat' },
  { id: 'cs', name: 'Clementi Stadium' },
  { id: 'c', name: 'Clementi' },
];
const sgClock = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(Date.parse(iso) + 8 * 3_600_000);
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

describe('parsePlan', () => {
  it('reads activity, place and day, guessing the usual time', () => {
    const p = parsePlan('Anyone free for supper at Lau Pa Sat this Friday?', PLACES, NOW);
    expect(p.activity).toBe('Supper');
    expect(p.place?.id).toBe('lps');
    expect(sgClock(p.startsAt)).toBe('Fri 18 22:00');
    expect(p.timeGuessed).toBe(true);
    expect(p.title).toBe('Supper at Lau Pa Sat');
    expect(p.spontaneous).toBe(false);
  });
  it('prefers the longest place name and reads "this evening"', () => {
    const p = parsePlan('Going to Clementi Stadium this evening', PLACES, NOW);
    expect(p.place?.id).toBe('cs');
    expect(sgClock(p.startsAt)).toBe('Wed 16 20:00');
    expect(p.spontaneous).toBe(true);
  });
  it('reads explicit times and tomorrow', () => {
    expect(sgClock(parsePlan('bowling tomorrow 7:30pm', PLACES, NOW).startsAt)).toBe(
      'Thu 17 19:30',
    );
    expect(sgClock(parsePlan('dinner next mon at 8', PLACES, NOW).startsAt)).toBe('Mon 28 20:00');
  });
  it('a time alone means today, or tomorrow if it has passed', () => {
    expect(sgClock(parsePlan('coffee 5pm', PLACES, NOW).startsAt)).toBe('Wed 16 17:00');
    expect(sgClock(parsePlan('breakfast 9am', PLACES, NOW).startsAt)).toBe('Thu 17 09:00');
  });
  it('leaves the time empty when none is given and tidies the title', () => {
    const p = parsePlan('Anyone keen for a sunset walk?', PLACES, NOW);
    expect(p.startsAt).toBeNull();
    expect(p.activity).toBeNull();
    expect(p.title).toBe('A sunset walk');
  });
});
