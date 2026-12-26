import { chartNow, sinceNine, stepSeries, windowReadout } from './chart';

const H = 3_600_000;
const start = '2026-12-07T00:00:00Z';
const end = '2026-12-08T00:00:00Z';
const t = (h: number) => new Date(Date.parse(start) + h * H).toISOString();

describe('step chart', () => {
  it('starts at zero and steps up in straight lines, one step per answer', () => {
    const s = stepSeries([t(6), t(12)], start, end, Date.parse(t(18)));
    expect(s.points).toEqual([
      { x: 0, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0.25, y: 1 },
      { x: 0.5, y: 1 },
      { x: 0.5, y: 2 },
      { x: 0.75, y: 2 },
    ]);
    expect(s.total).toBe(2);
    expect(s.nowX).toBe(0.75);
  });

  it('stays flat at zero with no answers, and never runs past now', () => {
    const s = stepSeries([], start, end, Date.parse(t(3)));
    expect(s.points).toEqual([
      { x: 0, y: 0 },
      { x: 0.125, y: 0 },
    ]);
    expect(stepSeries([t(30)], start, end, Date.parse(t(5))).total).toBe(0);
  });

  it('defaults to a 24 hour window and clamps after it ends', () => {
    const s = stepSeries([t(1)], start, null, Date.parse(t(48)));
    expect(s.nowX).toBe(1);
    expect(s.points.at(-1)).toEqual({ x: 1, y: 1 });
  });

  it('reads out people and time left', () => {
    expect(windowReadout(3, end, Date.parse(t(6)))).toBe('3 going · 18h to the deadline');
    expect(windowReadout(1, end, Date.parse(t(25)))).toBe('1 going · Deadline passed');
  });

  it('counts answers since 09:00 Singapore time', () => {
    const now = Date.parse('2026-12-07T02:00:00Z'); // 10:00 SG
    expect(sinceNine(['2026-12-07T00:30:00Z', '2026-12-07T01:30:00Z'], now)).toBe(1);
  });
});

describe('chartNow', () => {
  const clock = Date.parse('2026-12-09T08:00:00Z');
  it('keeps the clock when every answer is older', () => {
    expect(chartNow(['2026-12-09T07:59:00Z'], clock)).toBe(clock);
  });
  it('moves up to an answer that arrived after the last clock tick, so it is drawn', () => {
    const times = ['2026-12-09T08:00:20Z', '2026-12-09T08:00:40Z'];
    const now = chartNow(times, clock);
    expect(now).toBe(Date.parse('2026-12-09T08:00:40Z'));
    expect(stepSeries(times, '2026-12-09T07:00:00Z', null, now).total).toBe(2);
  });
  it('ignores unreadable times', () => {
    expect(chartNow(['not a date'], clock)).toBe(clock);
  });
});
